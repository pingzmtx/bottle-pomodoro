// @layer: L1
/* ===== 耦合契约（只读注释，不改运行逻辑）=====
 * 计划 / 待办层：新增弹窗（重复周期 + 四象限 + 子步骤）、完成流水、勾选 / 展开 / 排序 / ｜症状：待办加不上 · 勾选不生效 · 子任务展不开
 * 子任务、列表渲染（renderTodos / renderTodoRowHtml / renderTodosRows）与行级更新。
 * 全部为**顶层函数声明**，跨 script 全局可见；本文件必须排在 engine_ui.js
 * **之后**加载（见 src/manifest.json 槽 1（slots[0].files）的 files 顺序）。
 * 依赖方向：本文件 → 01e（前向，安全）。用到的 01e 顶层绑定只有两个，且都在 01e 里
 *   **先于本文件加载**，运行期一定已初始化：
 *     · 01e 的 `let _todoSig`（待办列表渲染签名）
 *     · 01e 的 `const SUB_CB_SVG`（子任务勾选框图形；01e 的 renderTimerSubs 也在用，
 *       故留在 01e，避免反向依赖）
 *   反向不成立：01e **不**依赖本文件的任何东西。
 * 周计划新增（对 01eA 的**软依赖**，不破坏上述方向）：
 *   · 归日判定唯一真相在 01eA（window.tbTodoSplitForDate / tbAnchorDateStr），
 *     本文件只 typeof 守卫后转发，缺省退化为旧行为——01eC 不重造归日逻辑。
 *   · 网格渲染完成广播（window.tbOnGridAfterRender）在 01eA，本文件在
 *     DOMContentLoaded 时订阅之，每次网格重画后刷一次列表（带重入守卫）；
 *     01eA 加载在本文件**之后**（同在 manifest 槽 1 的 files 列表里，排位更靠后），
 *     故订阅必须等 DOMContentLoaded，不能在本文件执行时立刻挂。
 *     为什么不包装 tbPickDate 等入口：01eA 内部有本地调用（📅 日历选日期），
 *     包装外部引用覆盖不到——广播由渲染方自己发，本地/外部路径全覆盖。 */
/* ==================== 模块: 04eC-ui-todo.js | 职责: 计划/待办的增删改查与列表渲染 | 分组: ui ==================== */

/* ============================================================
 * 【模块说明】本文件说明供「番茄钟合成器」识别展示，改功能时请同步更新
 * 文件名：04eC-ui-todo.js（源文件 ui_todo.js）
 * 分组：ui
 * 职责：待办/计划 —— 新增弹窗、重复周期与四象限控件、完成流水、勾选与展开、
 *       排序与手动移动、子任务、行级签名渲染与快捷修改。
 *   · 只搬「顶层 function 声明」，**不搬任何顶层立即执行语句、不搬任何顶层变量** ——
 *     因此跨 script 的加载顺序只影响「谁先定义」，不影响「谁能看见谁」。
 *   · 段内引用的非函数标识符，除上面契约里写明的
 *     `_todoSig` / `SUB_CB_SVG` 外**全部自包含**。
 *   · 回退方式：把本文件内容按段粘回 01e（第一段插在 `_subValSafe` 处、第二段插在
 *     `renderTodos` 处），并删掉 src/manifest.json 里本文件那一行。
 * 函数索引（TOC）：_todoSplit/_todoViewGroups/_subValSafe/removeNewTodoSubRow/addNewTodoSubRow/collectNewTodoSubs/_readAddTodoDraft/_applyAddTodoDraft/renderAddTodoExtraChips/syncAddBlockInputs/syncAddBlockGhost/onAddBlockInputChange（+22 更多）
 * ============================================================ */

/* 周计划：列表当前跟着哪一天渲染（与 01eA 的网格锚定日期同一值）。
   进 renderTodos 的脏检查签名——**只改日期、数据没变**时也要重渲，
   否则切日期后列表还是上一天那批（脏检查命中早退）。 */
let _todoViewDs = '';

/* 「⏮ 之前没完成的」分组折叠态（周计划看未来日期时的降噪）：
   规划未来时，之前布置的任务铁定未完成，全列出来只是噪音——默认折叠。
   默认态随查看日期：今天展开、非今天折叠；用户手点过题头后**当次保留**
   （_carryFoldDs 记下这个态是针对哪一天的，切到别的日期再按默认走）。
   同样进脏检查：只翻折、数据没变也要重渲。 */
let _carryFolded = false;
let _carryFoldDs = '';
let _carryFoldLast = -1; /* 上次渲染时的折叠态（-1 = 从未渲染过） */

/* 周计划取数：归日判定只有 01eA 一个真相（tbTodoSplitForDate，与网格画块同口径），
   这里只做「转发 + 缺省兜底」——01eC 不许自己重造一套归日逻辑。
   缺省（01eA 未加载 / 单文件测试环境）退化为「全量算当天」= 旧行为：
   看今天、全部显示、无分组，保证任何加载顺序下列表都不会空掉。 */
function _todoSplit() {
  if (typeof window.tbTodoSplitForDate === 'function') {
    try {
      return window.tbTodoSplitForDate();
    } catch (e) { if (window.__silent) window.__silent(e, '01e:_todoSplit'); }
  }
  return { date: getTodayStr(), day: (appData.todos || []).slice(), carry: [], undated: [], future: [] };
}
/* 被「眼睛」藏起来的周期任务数（今天不做的那批）。渲染层用它决定底部要不要提示。 */
let _todoRepOffCount = 0;
let _todoRepOffCache = [];
/* 眼睛（单条「今天先不看」）藏起来的：条数 + id→日期映射，供列表底部"恢复"提示用 */
let _todoEyeOffCount = 0;
let _todoEyeOffDays = {};
/* 被收起的条目清单（id + 标题）：条目一藏就没了卡片，逐条取消只能从底部回执点 */
let _todoEyeOffList = [];
/* 底部回执是否已展开成逐条清单：>1 条时默认折叠（一条按钮不该占一整行） */
let _todoEyeHintOpen = false;
let _todoDoneHidden = 0;

/* 三分组各自按当前排序偏好排好（manual = 组内保持数组序）。
   返回 [day, carry, undated]；三者扁平拼接即**屏幕可见顺序**——
   moveTodo 的手动换位、renderTodos 的建行都基于它，两边永远不会对不上。 */
function _todoViewGroups() {
  const _s = _todoSplit();
  /* 「隐藏今天已完成」：过滤发生在**分组之后、排序之前**，而且只在视图层 ——
     不动数据、不动归日、不影响网格与统计。moveTodo 也走这里，
     所以隐藏后上移/下移只跟屏幕上看得见的邻居换位。 */
  const _hide = !!getSortPrefs().todos.hideDone;
  const _today = getTodayStr();
  /* 已完成的「过去的事」不再占今天的计划页：昨天那条排期已经过完，
     做没做由日志 / 之前没完成的说明，留着只是噪声。
     日切本来会删掉一次性任务、重复任务会复位，所以这里兜的是「窗口跨了午夜、
     日切还没跑」的那一小段；判据只看排期日，没有排期的完成项照常显示。
     ⚠️ 这条规则与 c78「完成不该让计划消失」的边界（2026-10-21 记）：
       c78 保的是「数据不丢、勾错能撤销」，不是「已完成且已过期的项必须占着今天的列表」。
       两者冲突时以本规则为准（c103 G1/G2/G3 是专门锁这条的一组）；
       c78 那边改成「隐藏 ≠ 丢失：数据仍在 carry 组，取消勾选立刻回来」。 */
  const _isPastDone = function (t) {
    if (!t || !t.done) return false;
    if (normTodoRepeat(t.repeat)) return false;
    const ds = todoBlockDates(t, appData.settings);
    if (!ds.length) return false;
    return String(ds[ds.length - 1]) < _today;
  };
  _todoDoneHidden = 0;
  const _keep = function (list) {
    const arr = (list || []).filter(function (t) { return !_isPastDone(t); });
    /* ★ 右侧那个眼睛（hideDone）是**总闸**：它没开，列表就按原样全显示，
       单条点了眼睛也只是打个标记，不生效。这是用户 2026-10-27 明确要的口径 ——
       「开关没开着，就算点了也还会显示；开关打开之后，点过的一并隐藏」。
       所以两处是一个体系，不是两套互不相干的过滤。 */
    if (!_hide) return arr;
    return arr.filter(function (t) { return !t || (!t.done && !todoEyesOff(t, _viewDs)); });
  };
  /* 「每周日才做的事，周三列出来干什么」：眼睛打开时，**今天不发生的周期任务**一并收起。
     判据三条缺一不可：
       ① 是重复计划；② 今天不是规则命中的日子；③ 今天没有单独按天排过的段。
       ③ 是边界：按天覆盖过 = 「这次特意挪到今天做」，必须留着（否则改完就找不着了）。
     已经完成的不动（那归 hideDone 管）；查看日不是今天时同样按查看日算 ——
     翻到周日那天，这条就正常出现。 */
  const _viewDs = (function () {
    const v = typeof window.tbAnchorDateStr === 'function' ? window.tbAnchorDateStr() : '';
    return v || getTodayStr();
  })();
  const _repOffView = function (t) {
    if (!t || t.done) return false;
    if (!normTodoRepeat(t.repeat)) return false;
    if (todoRepeatMatches(t.repeat, _viewDs)) return false;
    return tbBlocksOf(t, appData.settings, _viewDs).length === 0;
  };
  _todoRepOffCount = 0; /* 供列表底部提示用：眼睛藏着几条，得说出来，不然像"数据没了" */
  const _keep2 = function (list) {
    const arr = _keep(list);
    if (!_hide) return arr;
    /* 不在这里累加计数：_keep2 在 return 里被调用一次、_hiddenRep 又走一遍，
       两边都加会写出「2 条」而只藏了 1 条。条数统一由 _hiddenRep.length 给。 */
    return arr.filter(function (t) { return !_repOffView(t); });
  };
  /* 已完成的也数一下：开关 toast 要说清"藏了什么、几条"，不能光换个图标 */
  _todoDoneHidden = _hide ? (_s.day || []).concat(_s.undated || [], _s.carry || []).filter(function (t) {
    return t && t.done && !_isPastDone(t);
  }).length : 0;
  /* 按 id 去重：同一条任务可能同时落在 day / undated 两个篮子里（重复计划没排期就是），
     不去重的话回执会写「2 条」而屏幕上只少了一条。 */
  const _seenRep = {};
  const _hiddenRep = (_hide ? (_s.day || []).concat(_s.undated || [], _s.carry || []) : []).filter(function (t) {
    if (!_repOffView(t)) return false;
    const k = String(t.id);
    if (_seenRep[k]) return false;
    _seenRep[k] = 1;
    return true;
  });
  _todoRepOffCount = _hiddenRep.length;
  _todoRepOffCache = _hiddenRep.map(function (t) { return String(t.id); });
  /* 「今天先不看」的标记条数：**不管总闸开没开都数** —— 闸关着时它用来告诉用户
     「标记还在，打开眼睛仍会收起」，是开关回执的一部分。
     实际藏了几条由渲染处判 `_sp.hideDone`。同样按 id 去重。 */
  const _seenEye = {};
  const _eyesOff = (_s.day || []).concat(_s.undated || [], _s.carry || [], (_s.future || [])).filter(function (t) {
    if (!t || !todoEyesOff(t, _viewDs)) return false;
    /* 已完成的不归这条管（那是上面 hideDone 的账），否则同一条会被数两次、回执说多了 */
    if (t.done) return false;
    const k = String(t.id);
    if (_seenEye[k]) return false;
    _seenEye[k] = 1;
    return true;
  });
  _todoEyeOffCount = _eyesOff.length;
  _todoEyeOffDays = {};
  /* 存标题不只是为了画回执：条目被收起后卡片就没了，用户再想"点一下眼睛取消"
     只能从这里点 —— 所以回执必须是可逐条放回的，不能只有"全部放回"。 */
  _todoEyeOffList = _eyesOff.map(function (t) {
    _todoEyeOffDays[String(t.id)] = String(t.eyesOff).slice(0, 10);
    return { id: String(t.id), title: String(t.title || '这条计划') };
  });
  /* 「之后的安排」也要过眼睛：以前这组完全不受 hideDone 影响，
     点了眼睛也藏不掉（用户 2026-11-06 反馈「我用那个眼睛我看不见」）。
     只过「已完成 + 单条眼睛」这两道，不过 _repOffView —— 这组存在的意义
     就是让够不着的计划有个家，把重复计划再藏一遍等于把它藏两次。 */
  const _keepFuture = function (list) {
    const arr = list || [];
    if (!_hide) return arr;
    return arr.filter(function (t) { return !t || (!t.done && !todoEyesOff(t, _viewDs)); });
  };
  return [sortTodos(_keep2(_s.day)), sortTodos(_keep2(_s.carry)), sortTodos(_keep2(_s.undated)), sortTodos(_keepFuture(_s.future))];
}
/* ===== 新增计划时直接建子任务（可不填；回车快速加下一行） ===== */
function _subValSafe(s) {
  /* ★ 不在本文件维护第二套转义（P2-14）：这一套只转 4 个字符、漏单引号，
     正是「同仓多套转义、行为递减」的典型 —— 谁在 onclick 里用了它就出事。
     统一委托给 escapeHtml（engine_ui.js:926，5 字符含 &#39;）。
     保留函数名与调用点：单文件测试环境里 escapeHtml 可能没加载，退回最小转义。 */
  if (typeof escapeHtml === 'function') return escapeHtml(s == null ? '' : s);
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
function removeNewTodoSubRow(el) {
  /* 新增计划弹窗里子任务行的 ✕。
     ★ 必须是具名全局函数、元素用 this 传进来（2026-11-05）：
     原来写的是内联 `this.parentNode.remove()`，被 00_delegate 当成 a.b.c 路径接管成
     `data-act="this.parentNode.remove"`，而 resolve() 从 window 起走 → 永远取不到 →
     属性被摘掉、点了没反应。委托只认「窗口上的函数 + 字面实参」，宿主对象方法它管不了。 */
  const row = el && el.parentNode;
  if (row && row.parentNode) row.parentNode.removeChild(row);
}
function addNewTodoSubRow(v) {
  const box = document.getElementById('addTodoSubsBox');
  if (!box) return;
  const row = document.createElement('div');
  row.className = 'newsub-row';
  row.style.cssText = 'display:flex;align-items:center;gap:var(--sp-6);';
  row.innerHTML =
    '<span style="color:var(--text-light);font-size:var(--fs-note);flex-shrink:0;">·</span>' +
    '<input type="text" class="newsub-inp" value="' +
    _subValSafe(v) +
    '" placeholder="子任务内容…" style="flex:1;min-width:0;padding:var(--sp-8) var(--sp-10);font-size:var(--fs-body);border:1px solid var(--border);border-radius:var(--radius);background:var(--bg);color:var(--text);" data-keydown="addNewTodoSubRow" data-keys="Enter">' +
    '<span onclick="removeNewTodoSubRow(this)" style="cursor:pointer;color:var(--text-light);font-size:var(--fs-body);padding:var(--sp-4) var(--sp-8);flex-shrink:0;line-height:1;" title="删除这行">✕</span>';
  box.appendChild(row);
  const inp = row.querySelector('input');
  if (inp) inp.focus();
}

function collectNewTodoSubs() {
  const box = document.getElementById('addTodoSubsBox');
  if (!box) return [];
  const out = [];
  box.querySelectorAll('.newsub-row').forEach(function (row, i) {
    const inp = row.querySelector('input.newsub-inp');
    if (!inp) return;
    const v = (inp.value || '').trim();
    if (!v) return;
    /* 子任务不再有「预计🍅」输入（用户 10-15 要求），新建的子任务一律不填 pomodoros。
       历史数据里已有的字段保留不动，只是不再参与显示与合计。 */
    out.push({
      id: Date.now() + i * 7 + Math.floor(Math.random() * 97),
      uid: newUid('sub'),
      updatedAt: Date.now(),
      title: v,
      done: false,
      pomodoros: null
    });
  });
  return out;
}
/* ===== 新增计划弹窗：草稿里的「另排时段」 =====
 * 为什么是"草稿暂存"而不是弹窗里直接点格子：弹窗一开，遮罩就把网格盖住了。
 * 流程：读表单 → 关弹窗 → 进选段模式 → 每点两格只往草稿里加 → 完成后重开弹窗回填。
 * 草稿只在内存里，刷新即丢（用户本来也没保存，丢了是预期）。 */
var _addBlockDraft = [];
/* 读当前表单（与 confirmAddTodo 同一批 DOM 字段）。只用于暂存，不参与落盘口径。 */
function _readAddTodoDraft() {
  const val = function (id) {
    const el = document.getElementById(id);
    return el ? el.value : '';
  };
  const rm = val('addTodoRemind');
  const pz = val('addTodoPomodoros');
  return {
    title: val('addTodoTitle'),
    detail: val('addTodoDetail'),
    tag: val('addTodoTag'),
    deadline: val('addTodoDeadline'),
    remindAt: rm,
    pomodoros: pz,
    quad: readAddTodoQuad(),
    repeat: readRepeatUI('addTodo'),
    subs: collectNewTodoSubs(),
    blocks: normExtraBlocks(_addBlockDraft),
    ext: (typeof addTodoExtRead === 'function') ? addTodoExtRead() : null
  };
}
function _applyAddTodoDraft(d) {
  if (!d) return;
  const set = function (id, v) {
    const el = document.getElementById(id);
    if (el) el.value = v == null ? '' : v;
  };
  set('addTodoTitle', d.title);
  set('addTodoDetail', d.detail);
  set('addTodoTag', d.tag);
  set('addTodoDeadline', d.deadline);
  set('addTodoRemind', d.remindAt);
  set('addTodoPomodoros', d.pomodoros);
  setAddTodoQuad(d.quad);
  const rp = document.getElementById('addTodoRepeatBox');
  if (rp) rp.innerHTML = repeatUIHtml('addTodo', d.repeat || null);
  const sb = document.getElementById('addTodoSubsBox');
  if (sb) {
    sb.innerHTML = '';
    (d.subs || []).forEach(function (s) { addNewTodoSubRow(s && s.title); });
  }
  _addBlockDraft = normExtraBlocks(d.blocks);
  renderAddTodoExtraChips();
  if (typeof addTodoExtApply === 'function') addTodoExtApply(d.ext);
}
/* 弹窗里「已排的段」清单：用户从网格回来后，必须能看见自己刚排了几段、分别是几点。
   没有这块，他只能凭记忆点「确定」——那和没做这个功能差不多。
   ★ 弹窗里恢复「开始 → 结束」两个框，喂的也是这份草稿的第 1 段 ——
   一条计划只有一份排期数据，框和清单必须同源，否则又是两个真相。 */
function renderAddTodoExtraChips() {
  const box = document.getElementById('addTodoExtraChips');
  if (!box) return;
  const list = normExtraBlocks(_addBlockDraft);
  _addBlockDraft = list;
  syncAddBlockInputs(list);
  if (!list.length) {
    /* 空着就整块不占高度（CSS :empty 也不显示）—— 说明文字已经收进旁边的「?」，
       不再常驻一行"还没有另排时段"。 */
    box.innerHTML = '';
    return;
  }
  box.innerHTML = list.map(function (b, i) {
    /* 完整年月日：排期可能落在不同的天，弹窗里必须分清是哪一天
*/
    return '<span class="tf-chip tf-chip--extra" title="' + escapeHtml(b.start) + ' – ' + escapeHtml(b.end) + '">' +
      escapeHtml(b.start.slice(0, 10)) + ' ' + escapeHtml(b.start.slice(11)) + '–' + escapeHtml(b.end.slice(11)) +
      (i === 0 ? '<span class="tf-chip-tag">第1段</span>' : '') +
      '<b class="tf-chip-x" role="button" tabindex="0" aria-label="删除这一段" title="删除这一段" ' +
      'data-act="tbRemoveDraftExtraBlock" data-act-args=\'[' + escapeHtml(JSON.stringify(b.start)) + ']\' data-stop="1">×</b></span>';
  }).join('');
  /* 排期变了 → 弹窗里的「手机闹钟」默认候选（排期开始）跟着刷新 */
  if (typeof renderAddTodoAlarmList === 'function') renderAddTodoAlarmList();
}
/* 草稿第 1 段 ↔ 弹窗里那两个 datetime-local 框的双向同步。
   单向会出事：从网格排完段回来，框里必须显示这段；用户在框里改，清单也得跟着变。 */
function syncAddBlockInputs(list) {
  const s = document.getElementById('addTodoBlockStart');
  const e = document.getElementById('addTodoBlockEnd');
  if (!s || !e) return;
  const b = (list || normExtraBlocks(_addBlockDraft))[0];
  const sv = b ? String(b.start).replace(' ', 'T') : '';
  const ev = b ? String(b.end).replace(' ', 'T') : '';
  if (document.activeElement !== s) s.value = sv;
  if (document.activeElement !== e) e.value = ev;
  syncAddBlockGhost();
}
/* 空框提示层：有值就藏、没值就露。
   ★ 纯 CSS 做不到 —— datetime-local 不响应 :placeholder-shown，改 .value 也不改属性，
     只能用类。任何改动框值的地方（同步、用户改）都要调一次。 */
function syncAddBlockGhost() {
  ['addTodoBlockStart', 'addTodoBlockEnd'].forEach(function (id) {
    const el = document.getElementById(id);
    if (!el || !el.parentNode || !el.parentNode.classList) return;
    el.parentNode.classList.toggle('has-value', !!el.value);
  });
}
/* 用户在两个框里改时间 → 改写草稿第 1 段（没段就新建一段）。
   校验与 todoAddBlock 同一套：同日、≥10 分钟、不重叠。 */
function onAddBlockInputChange() {
  _onAddBlockInputChangeCore();
  /* 不论走哪条分支（含早退的校验失败），框里的值都可能被改写 → 提示层必须跟着刷 */
  syncAddBlockGhost();
}
function _onAddBlockInputChangeCore() {
  const sEl = document.getElementById('addTodoBlockStart');
  const eEl = document.getElementById('addTodoBlockEnd');
  if (!sEl || !eEl) return;
  const s = normDT(sEl.value);
  let e = normDT(eEl.value);
  if (!s && !e) {
    /* 两个都清空 = 不要第 1 段了（其余段保留，会整体上移一位） */
    _addBlockDraft = normExtraBlocks(_addBlockDraft).slice(1);
    renderAddTodoExtraChips();
    return;
  }
  if (!s) return;
  if (!e) {
    /* 只填了开始：按预计🍅 推一个结束（每个 25 分），没填就默认半小时 */
    const pEl = document.getElementById('addTodoPomodoros');
    const n = pEl && parseFloat(pEl.value) > 0 ? parseFloat(pEl.value) : 1.2;
    const mins = Math.max(TODO_EXTRA_MIN_MIN, Math.round(n * 25));
    e = tbAddMinutesDT(s, mins);
    eEl.value = e.replace(' ', 'T');
  }
  if (e <= s) {
    showToast('结束要比开始晚');
    syncAddBlockInputs();
    return;
  }
  const rest = normExtraBlocks(_addBlockDraft).slice(1);
  const hit = normExtraBlocks([{ start: s, end: e }].concat(rest));
  if (!hit.length) {
    showToast('这段时间排不了，换一段试试');
    syncAddBlockInputs();
    return;
  }
  _addBlockDraft = normExtraBlocks([{ start: s, end: e }].concat(rest));
  renderAddTodoExtraChips();
}
/* datetime 字符串加分钟（纯字符串运算，不依赖时区对象） */
function tbAddMinutesDT(dt, mins) {
  const s = normDT(dt);
  if (!s) return '';
  const ds = s.slice(0, 10);
  const m = tbHHMMToMin(s);
  if (m == null) return s;
  const t = m + Math.round(mins);
  if (t >= TB_DAY_MINUTES) return ds + ' ' + tbMinToHHMM(TB_DAY_MINUTES);
  return ds + ' ' + tbMinToHHMM(t);
}
/* 草稿里加一段：校验口径与 todoAddBlock 一致（同日 / ≥10 分钟 / 不重叠 / ≤24 段）。
   草稿只在内存里，落盘在「确定」那一步统一写 t.blocks。 */
function tbAddDraftExtraBlock(dateStr, loMin, hiMin) {
  const d = _readAddTodoDraft();
  const ds = String(dateStr == null ? '' : dateStr).slice(0, 10);
  const lo = Math.round(Number(loMin));
  const hi = Math.round(Number(hiMin));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ds) || !isFinite(lo) || !isFinite(hi) || hi <= lo) {
    return { ok: false, reason: 'badTime', count: _addBlockDraft.length };
  }
  if (hi - lo < TODO_EXTRA_MIN_MIN) return { ok: false, reason: 'tooShort', count: _addBlockDraft.length };
  if (lo < 0 || hi > TB_DAY_MINUTES) return { ok: false, reason: 'crossDay', count: _addBlockDraft.length };
  const start = ds + ' ' + tbMinToHHMM(lo);
  const end = ds + ' ' + tbMinToHHMM(hi);
  if (!normDT(start) || !normDT(end)) return { ok: false, reason: 'badTime', count: _addBlockDraft.length };
  const cur = normExtraBlocks(_addBlockDraft);
  if (cur.length >= TODO_EXTRA_MAX) return { ok: false, reason: 'limit', count: cur.length };
  for (let i = 0; i < cur.length; i++) {
    if (cur[i].start === start) return { ok: false, reason: 'dup', count: cur.length };
  }
  for (let j = 0; j < cur.length; j++) {
    const bs = tbHHMMToMin(cur[j].start);
    const be = tbHHMMToMin(cur[j].end);
    if (bs != null && be != null && lo < be && bs < hi) {
      return {
        ok: false, reason: 'overlap', count: cur.length,
        hitStart: tbMinToHHMM(bs), hitEnd: tbMinToHHMM(be), hitExtra: true
      };
    }
  }
  _addBlockDraft = normExtraBlocks(cur.concat([{ start: start, end: end }]));
  renderAddTodoExtraChips();
  return { ok: true, reason: '', count: _addBlockDraft.length, start: start, end: end };
}
function tbRemoveDraftExtraBlock(startStr) {
  const key = normDT(startStr);
  const cur = normExtraBlocks(_addBlockDraft);
  const next = cur.filter(function (b) { return b.start !== key; });
  if (next.length === cur.length) return false;
  _addBlockDraft = next;
  renderAddTodoExtraChips();
  return true;
}
function tbOpenAddTodoWithDraft(d) {
  openAddTodoModal(d);
}
function tbDraftExtraBlocks() {
  return normExtraBlocks(_addBlockDraft);
}
/* 「?」= 展开 / 收起说明，**不是** toast。
 * toast 会自己消失，用户还没看完就没了；说明是"用户主动要看"的内容，
 * 什么时候收起必须由用户决定（再点一次 ?，或关掉弹窗）。 */
function tbToggleAddExtraHelp(el) {
  const box = document.getElementById('addTodoExtraHelp');
  if (!box) return;
  const on = box.style.display === 'none' || !box.style.display;
  box.style.display = on ? 'block' : 'none';
  if (el) {
    el.setAttribute('aria-expanded', on ? 'true' : 'false');
    if (on) el.classList.add('is-on');
    else el.classList.remove('is-on');
  }
}
window.tbToggleAddExtraHelp = tbToggleAddExtraHelp;
function openAddTodoModal(draft) {
  document.getElementById('addTodoTitle').value = '';
  document.getElementById('addTodoDetail').value = '';
  document.getElementById('addTodoPomodoros').value = '';
  /* 预计🍅 的快捷档：和展开后编辑面板里那排 chip 是**同一组数**（0.5/1/1.5/2/3/4）。
     新建计划时最常填的就是这几个数，逼人点手机数字键盘敲「1.5」是没道理的。
     生成一次即可 —— chips 不随值变化重建，只切 on 状态。 */
  renderAddTodoPomoQuick();
  const _tg = document.getElementById('addTodoTag');
  if (_tg) _tg.value = '';
  const _dl = document.getElementById('addTodoDeadline');
  if (_dl) _dl.value = '';
  const _rm = document.getElementById('addTodoRemind');
  if (_rm) {
    /* ★ 不预填提醒时间（2026-11-06）。原来在非今天新建时会把「那天的当前钟点」
       填进提醒框，于是用户卡片上凭空出现一个闹钟 —— 他要的是「那天能看到这条计划」，
       不是「那天几点提醒我」。提醒是用户自己按需设的东西，不替他决定。
       至于归属哪天，走 planDate（见 confirmAddTodo）。 */
    _rm.value = '';
  }
  const _sb = document.getElementById('addTodoSubsBox');
  if (_sb) _sb.innerHTML = '';
  /* 每次正常打开都从空草稿开始；带 draft 重开时在下面回填（顺序不能反：
     先清空，才能保证"取消后再打开"不会把上一轮的段带进来）。 */
  _addBlockDraft = [];
  /* 说明面板每次打开都收起（它属于"这次想看才看"的内容，不该跨次常驻） */
  const _ah = document.getElementById('addTodoExtraHelp');
  if (_ah) _ah.style.display = 'none';
  const _ahb = document.getElementById('addTodoExtraHelpBtn');
  if (_ahb) { _ahb.setAttribute('aria-expanded', 'false'); _ahb.classList.remove('is-on'); }
  const _rp = document.getElementById('addTodoRepeatBox');
  if (_rp) _rp.innerHTML = repeatUIHtml('addTodo', null); /* 每次打开回到「不重复」 */
  renderAddTodoQuad(); /* 四象限回到「不限」 */
  /* 后来补进弹窗的三块（日历/手机闹钟/人生目标）一起回到初始态（要在 draft 回填之前） */
  if (typeof addTodoExtReset === 'function') addTodoExtReset();
  /* 从选段模式回来：把标题/标签/象限/番茄/重复/子任务/排期段原样填回去。 */
  if (draft) _applyAddTodoDraft(draft);
  syncAddTodoPomoQuick();
  renderAddTodoExtraChips();
  showModal('addTodoModal');
  setTimeout(() => document.getElementById('addTodoTitle').focus(), 100);
  try {
    renderUsedTagsRow();
  } catch (e) { if (window.__silent) window.__silent(e, '01e:openAddTodoModal'); }
}
/* ===== 计划「重复周期」控件（新增弹窗 + 行内编辑面板共用同一份）=====
 * 规则运算全在 pure_core.js（纯函数）；这里只管界面读写。
 * 元素 id 一律由 repeatElId(prefix, part) 拼出，读写两侧同一来源，避免各写一半对不上。
 *   prefix = 'addTodo'        → 新增弹窗
 *   prefix = 'todo_<id>_'     → 该任务行内编辑面板
 * 各分支的显示状态在 HTML 生成时就算好（renderTodoRowHtml 是纯拼串、不能带副作用），
 * syncRepeatUI 只在用户改下拉时负责现场切换。 */
function repeatElId(prefix, part) { return prefix + 'Repeat' + part; }
/* 内联 handler 里的字符串参数一律走 idArg()（纯函数区已有，见 pure_core.js 注释） */
/* 输出风格对齐 .tf-row + .tf-input（编辑面板里和"标签/最晚完成日"同一视觉） */
/* ===== 计划「四象限」控件（新增弹窗 / 行内编辑 共用同一份标记）=====
 * 分类常量与排序权重在 pure_core.js（TODO_QUADS / normQuad / quadRank），这里只管渲染与读写。
 * clickExpr 形如 "setTodoQuad(123," —— 后面补上 'q1') 就是完整 onclick，
 * 于是「弹窗里点一下就重画 chip」和「行内点一下直接写 appData」能共用同一份生成逻辑。 */
function quadChipsHtml(quad, clickExpr) {
  const cur = normQuad(quad);
  let h = '<div class="quad-chips">';
  for (let i = 0; i < TODO_QUADS.length; i++) {
    const q = TODO_QUADS[i];
    h += '<span class="quad-chip quad-chip--' + q.key + (cur === q.key ? ' on' : '') +
      '" title="' + escapeHtml(q.label) + '：' + escapeHtml(q.hint) + '" onclick="' + clickExpr + '\'' + q.key + '\')">' + q.short + '</span>';
  }
  h += '<span class="quad-chip quad-chip--none' + (cur ? '' : ' on') + '" title="不分类" onclick="' + clickExpr + '\'\')">不限</span>';
  return h + '</div>';
}
/* 行内编辑面板：直接落到 appData 并重画列表 */
function setTodoQuad(id, k) {
  const t = appData.todos.find(function (x) { return x.id === id; });
  if (!t) return;
  t.quad = normQuad(k);
  saveData();
  /* 只局部刷新标题栏徽章 + 展开面板里的象限 chips 高亮，不整行重画：
     避免点象限时列表整行重建造成的闪烁与展开面板抖动 */
  refreshTodoTitleBadges(t);
  const row = document.querySelector('[data-id="' + String(t.id).replace(/"/g, '\\"') + '"]');
  if (row) {
    const chips = row.querySelector('.quad-chips');
    if (chips) {
      /* 就地改高亮，绝不替换节点：outerHTML 替换会重建整块 chips，
         展开面板里就会闪一下（用户 10-15 反馈） */
      const cur = normQuad(t.quad);
      const kids = chips.children;
      for (let i = 0; i < kids.length; i++) {
        const c = kids[i];
        if (!c.classList || !c.classList.contains('quad-chip')) continue;
        let key = '';
        for (let j = 0; j < c.classList.length; j++) {
          const cn = c.classList[j];
          if (cn.indexOf('quad-chip--') === 0) { key = cn.slice(11); break; }
        }
        const on = key === 'none' ? !cur : (key === cur);
        if (on) c.classList.add('on'); else c.classList.remove('on');
      }
    }
  }
}
/* 新增弹窗：控件尚未对应任何数据，暂存在容器 dataset 上（不新增全局临时变量） */
function setAddTodoQuad(k) {
  const box = document.getElementById('addTodoQuadBox');
  if (!box) return;
  const q = normQuad(k);
  box.dataset.quad = q || '';
  box.innerHTML = quadChipsHtml(q, 'setAddTodoQuad(');
}
function renderAddTodoQuad() {
  const box = document.getElementById('addTodoQuadBox');
  if (!box) return;
  box.dataset.quad = '';
  box.innerHTML = quadChipsHtml(null, 'setAddTodoQuad(');
}
function readAddTodoQuad() {
  const box = document.getElementById('addTodoQuadBox');
  return box ? normQuad(box.dataset.quad) : null;
}
/* 任务行上的象限小标（未分类不显示） */
function quadBadgeHtml(t) {
  const q = quadMeta(t && t.quad);
  if (!q) return '';
  return '<span class="quad-badge quad-chip--' + q.key + '" title="' + escapeHtml(q.label) + '">' + q.short + '</span>';
}
/* 标签徽章按文本稳定配色：同一标签永远同色，不同标签尽量不同色。
   返回内联 style（半透明底 + 实色字/边），复用任务色板（window.tbTagColorOfText）。 */
function tagColorStyle(tag) {
  if (!tag) return '';
  const hex = (typeof window.tbTagColorOfText === 'function') ? window.tbTagColorOfText(tag) : '';
  if (!hex) return '';
  return 'color:' + hex + ';border-color:' + hex + '55;background:' + hex + '1f';
}
function repeatUIHtml(prefix, r, id, opts) {
  const o = opts || {};
  const rr = normTodoRepeat(r);
  const mode = rr ? rr.mode : 'none';
  const wd = (rr && rr.weekdays) || [];
  const dom = rr && typeof rr.dom === 'number' ? rr.dom : 1;
  const iv = (rr && rr.interval) || 2;
  const show = function (m) { return mode === m ? '' : 'none'; };
  const opt = function (v, t) { return '<option value="' + v + '"' + (mode === v ? ' selected' : '') + '>' + t + '</option>'; };
  /* 行内面板带 id（改一下就地保存）；新增弹窗不带（保存走"确定"按钮） */
  const ida = id === undefined || id === null ? '' : ', ' + idArg(id);
  const onchg = 'onchange="onRepeatModeChange(' + idArg(prefix) + ida + ')"';
  let h = '<select class="tf-input" id="' + repeatElId(prefix, 'Mode') + '" ' + onchg + '>';
  h += opt('none', o.noneLabel || '不重复');
  /* 习惯弹窗传 opts.noDaily：习惯的「不设规则」本身就是每天，
     再摆一个「每天」选项等于同一件事两个选项，选哪个都对、看着像 bug */
  if (!o.noDaily) h += opt('daily', '每天');
  h += opt('weekdays', '工作日（周一~周五）');
  h += opt('weekly', '每周');
  h += opt('monthly', '每月');
  h += opt('interval', '每隔 N 天');
  h += '</select>';
  /* 面板：统一「标签在上 / 控件在下 / 灰字说明垫底」三行式。
     之前是左标签 + 右控件 + 同行灰字，控件宽度随内容伸缩，说明被挤成省略号，看着乱。 */
  /* 习惯默认档是「每天（默认）」（mode=none），那一档的面板如果按"不重复"收起来，
     用户就永远看不到「第二天子计划」三档 —— 而习惯恰恰是最需要它的一类。
     所以习惯传 opts.alwaysExtra：面板常开，里面只露「重复到哪天」「第二天子计划」两行。 */
  h += '<div class="repeat-extra" id="' + repeatElId(prefix, 'Extra') + '"' + (o.alwaysExtra ? ' data-always="1"' : '') + ' style="display:' + ((o.alwaysExtra || mode !== 'none') ? '' : 'none') + ';">';
  /* 每周：点星期几（多选，可点掉） */
  h += '<div class="repeat-field" id="' + repeatElId(prefix, 'Weekdays') + '" style="display:' + show('weekly') + ';">';
  h += '<span class="repeat-label">星期</span><div class="repeat-wds">';
  for (let i = 0; i < REPEAT_WEEK_CN.length; i++) {
    const w = i + 1;
    h += '<span class="repeat-wd' + (wd.indexOf(w) >= 0 ? ' on' : '') + '" data-wd="' + w + '" onclick="onRepeatWdToggle(' + idArg(prefix) + ',' + w + ida + ')">' + REPEAT_WEEK_CN[i] + '</span>';
  }
  h += '</div></div>';
  /* 每月：几号（可选「最后一天」；31 号在小月自动落到月末） */
  h += '<div class="repeat-field" id="' + repeatElId(prefix, 'DomWrap') + '" style="display:' + show('monthly') + ';">';
  h += '<span class="repeat-label">每月几号</span><select class="tf-input" id="' + repeatElId(prefix, 'Dom') + '" ' + onchg + '>';
  h += '<option value="0"' + (dom === 0 ? ' selected' : '') + '>最后一天</option>';
  for (let d = 1; d <= 31; d++) h += '<option value="' + d + '"' + (d === dom ? ' selected' : '') + '>' + d + ' 号</option>';
  h += '</select><span class="repeat-hint">选「最后一天」＝每月末；选 31 号遇小月自动落到月末</span></div>';
  /* 每隔 N 天：数字 + 单位同一行读成一句话 */
  h += '<div class="repeat-field" id="' + repeatElId(prefix, 'IvWrap') + '" style="display:' + show('interval') + ';">';
  h += '<span class="repeat-label">每隔</span><div class="repeat-inline"><input class="tf-input tf-input--num" id="' + repeatElId(prefix, 'Iv') + '" max="365" min="1" type="number" value="' + iv + '" ' + onchg + '><span class="repeat-unit">天</span></div>';
  h += '<span class="repeat-hint">从提醒那天算起，中间空这么多天，再回到未完成（隔 2 天 = 每 3 天一次）</span></div>';
  /* 重复到哪天为止：不填 = 一直重复 */
  h += '<div class="repeat-field" id="' + repeatElId(prefix, 'UntilWrap') + '">';
  h += '<span class="repeat-label">重复到哪天</span><input type="date" class="tf-input" id="' + repeatElId(prefix, 'Until') + '" value="' + ((rr && rr.until) || '') + '" ' + onchg + '>';
  h += '<span class="repeat-hint">不填 = 一直重复下去</span></div>';
  /* 第二天子任务怎么办：默认「自动重置为未完成」—— 用户 10-19 要的就是这条：
     今天勾掉的子任务，第二天整条计划回到未完成时，子任务也一起回到未勾，只需重新打勾。
     ★ 习惯编辑弹窗复用同一份控件（2026-11-05）：习惯也有子计划了，三档一模一样照搬；
       只有称呼不同（任务叫「子任务」、习惯叫「子计划」），文案走 opts 传，不另写一套控件。 */
  if (!o.noSubs) {
    const _subsLabel = o.subsLabel || '下次重复时，子任务';
    const _subsHint = o.subsHint || '三档的区别：全部重置 = 重新打勾；只留未完成 = 做过的删掉、没做的继续；清空 = 第二天从零列';
    const _subsFoot = o.subsFoot || '到期自动回到未完成，不用每天手动加一条';
    h += '<div class="repeat-field" id="' + repeatElId(prefix, 'SubsWrap') + '">';
    h += '<span class="repeat-label">' + _subsLabel + '</span><select class="tf-input" id="' + repeatElId(prefix, 'Subs') + '" ' + onchg + '>';
    /* 三档（需求的第三档）：
       reset     —— 全部回到未完成（清单不动，勾选清零）
       clearDone —— 只删已完成的，未完成的留着（进度继承，做完的不用再做）
       clear     —— 整条清空，第二天从空清单重新列 */
    h += '<option value="reset"' + ((rr && (rr.subsMode === 'clear' || rr.subsMode === 'clearDone')) ? '' : ' selected') + '>全部回到未完成（清单不动）</option>';
    h += '<option value="clearDone"' + (rr && rr.subsMode === 'clearDone' ? ' selected' : '') + '>清除已完成的，只留未完成</option>';
    h += '<option value="clear"' + (rr && rr.subsMode === 'clear' ? ' selected' : '') + '>整条清空，重新列</option>';
    h += '</select><span class="repeat-hint">' + _subsHint + '</span></div>';
    h += '<div class="repeat-foot">' + _subsFoot + '</div>';
  } else {
    h += '<div class="repeat-foot">按节奏自动出现在今天该做的清单里；不做的日子不占屏，收在「今天不用做」</div>';
  }
  h += '</div>';
  return h;
}
/* 下拉切档：只切显示，不碰数据（数据在保存时读） */
function syncRepeatUI(prefix) {
  const sel = document.getElementById(repeatElId(prefix, 'Mode'));
  const ex = document.getElementById(repeatElId(prefix, 'Extra'));
  if (!sel || !ex) return;
  const m = sel.value;
  /* data-always=1：习惯这种「不选节奏 = 每天」的场景，面板常开（否则三档看不见） */
  ex.style.display = (m === 'none' && ex.getAttribute('data-always') !== '1') ? 'none' : '';
  const show = function (part, on) {
    const el = document.getElementById(repeatElId(prefix, part));
    if (el) el.style.display = on ? '' : 'none';
  };
  show('Weekdays', m === 'weekly');
  show('DomWrap', m === 'monthly');
  show('IvWrap', m === 'interval');
  if (m === 'weekly') {
    /* 切到「每周」默认勾上今天：一次点选的活儿，别让人先点星期 */
    const box = document.getElementById(repeatElId(prefix, 'Weekdays'));
    if (box && !box.querySelector('.repeat-wd.on')) {
      const t = box.querySelector('.repeat-wd[data-wd="' + isoWeekday(getTodayStr()) + '"]');
      if (t) t.classList.add('on');
    }
  }
}
function toggleRepeatWd(prefix, wd) {
  const box = document.getElementById(repeatElId(prefix, 'Weekdays'));
  if (!box) return;
  const el = box.querySelector('.repeat-wd[data-wd="' + wd + '"]');
  if (el) el.classList.toggle('on');
}
/* 控件改动 → 就地保存（只存不重画）：skipRender=true 才不会把用户刚点的控件整块换掉。
 * 徽标要等下一次自然重画才更新，这点延迟换"点一下不丢焦点"是值的。 */
function onRepeatModeChange(prefix, id) {
  syncRepeatUI(prefix);
  if (id === undefined || id === null) return;
  forceSaveTodoDetail(id, true);
}
function onRepeatWdToggle(prefix, wd, id) {
  toggleRepeatWd(prefix, wd);
  if (id === undefined || id === null) return;
  forceSaveTodoDetail(id, true);
}
/* 读控件 → 规则对象；'不重复' 返回 null（= 一次性任务） */
function readRepeatUI(prefix) {
  const sel = document.getElementById(repeatElId(prefix, 'Mode'));
  if (!sel || sel.value === 'none') return null;
  const today = getTodayStr();
  const r = { mode: sel.value };
  if (sel.value === 'weekly') {
    const wds = [];
    const box = document.getElementById(repeatElId(prefix, 'Weekdays'));
    if (box) {
      Array.prototype.forEach.call(box.querySelectorAll('.repeat-wd.on'), function (el) {
        const n = parseInt(el.getAttribute('data-wd'), 10);
        if (n >= 1 && n <= 7) wds.push(n);
      });
    }
    if (!wds.length) wds.push(isoWeekday(today)); /* 一天都没勾 = 按今天算，别让用户白填 */
    r.weekdays = wds;
  } else if (sel.value === 'monthly') {
    const el = document.getElementById(repeatElId(prefix, 'Dom'));
    const d = el ? parseInt(el.value, 10) : 0;
    /* 0 = 每月最后一天（合法档位，不是"没填"） */
    r.dom = d >= 0 && d <= 31 ? d : dateStrToDate(today).getDate();
  } else if (sel.value === 'interval') {
    const el = document.getElementById(repeatElId(prefix, 'Iv'));
    const n = el ? parseInt(el.value, 10) : 2;
    r.interval = Math.min(365, Math.max(1, isNaN(n) ? 2 : n));
  }
  const un = document.getElementById(repeatElId(prefix, 'Until'));
  if (un && isDateStrOk(un.value)) r.until = un.value; /* 空/半截输入 = 一直重复 */
  const sb = document.getElementById(repeatElId(prefix, 'Subs'));
  if (sb) r.subsMode = (sb.value === 'clear' || sb.value === 'clearDone') ? sb.value : 'reset';
  return normTodoRepeat(r);
}