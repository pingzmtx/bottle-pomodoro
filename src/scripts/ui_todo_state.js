/*
 * 函数索引（TOC）：todoStallDays/todoRowSig/todoRepeatSig/renderTodosRows/scheduleTodoAutoSave/forceSaveTodoDetail/liveTagPreview/refreshTodoTitleBadges/refreshTodoSelect/onSelectTodoPlan/tbBlockRemove/tbDayPlanClear（+3 更多）
 */
// @layer: L1
/* ============================================================
 * ui_todo_state.js · 由 ui_todo.js 第 2683–3227 行连续段拆出（纯移动，不改逻辑）
 * 职责：行级签名 / 增量渲染 / 自动保存与标题徽章 / 日期入口与启动钩子
 * ============================================================ */

/* 「⏳ 搁置 N 天」的天数（仅展示层，纯函数）：只有这条计划**自己**的记录（todoId 命中）
   才算数，最近一次专注距今 ≥2 天才显示。返回 0 = 不显示。
   ★ 渲染与签名共用它：搁置是从记录推出来的，记录变了它就该变；
     若只算在渲染里、不进口签名，最后一条旧记录补挂上 todoId 时行不会重绘，
     界面上就永远留着「没有搁置」的旧样子（数据对了、界面是旧的 —— 这类 bug 以前栽过）。 */
function todoStallDays(t, lastTs, todayKey) {
  if (!t || t.done || !t.title) return 0;
  if (!lastTs) return 0;
  const dLast = getDateStr(new Date(Number(lastTs)));
  const days = Math.round((new Date(todayKey + 'T00:00:00') - new Date(dLast + 'T00:00:00')) / DAY_MS);
  return days >= 2 ? days : 0;
}
/* 行级签名（决定"该行是否需要重建"）。含所有会影响该行 DOM 的字段。
   dateStr = 正在看的这一天：卡片上的「✅ N 段 · 共 X 分」按它取段（见 tbTodoSegList）。
   lastTs = 这条计划自己最近一次专注的开始时刻（没有就传 undefined）。 */
function todoRowSig(t, dateStr, lastTs) {
  return (
    t.id +
    '\u0001' + t.title +
    '\u0001' + (t.done ? 1 : 0) +
    /* 完成时间进签名：卡片上显示「完成于 xx:xx」，不进签名的话改完成时间卡片不重绘 */
    '\u0001' + (t.doneAt || 0) +
    '\u0001' + (t.pomodoros || 0) +
    '\u0001' + (t.actualPomodoros || 0) +
    '\u0001' + (t.timeSpent || 0) +
    '\u0001' + (expandedTodos[t.id] ? 1 : 0) +
    '\u0001' + (editingTodos[t.id] ? 1 : 0) +
    /* 跳过本次：是"行要不要重画"的真状态（勾变「已跳过」、按钮隐形），必须进签名——
       next/last 不进签名是因为它们天天自己走；skippedDate 只在用户表了态时才动，不会造成白白重建 */
    '\u0001' + (t.skippedDate || '') +
    /* 眼睛（今天先不看）：按钮的实心态/aria-pressed 与 title 都由它决定，
       不进签名 → 取消后按钮一直是实心、看不出已经取消。 */
    '\u0001' + (t.eyesOff || '') +
    '\u0001' + (t.deadline || '') +
    '\u0001' + (t.remindAt || '') +
    '\u0001' + (t.reminded ? 1 : 0) +
    /* 0.8（R3）：系统日历/闹钟的"写到哪儿去了"必须进签名 —— 两者都只改计划对象
       上的一个字段（calEventId / alarmAt），点完按钮如果不进签名，行按"没变化"
       复用旧节点，表现就是"点了按钮界面一点反应都没有"（本签名栽过的同一个坑：
       actualSegs / 搁置天数 / tag）。 */
    '\u0001' + (t.calEventId || 0) +
    '\u0001' + (t.alarmAt || '') +
    '\u0001' + todoEstEnd(t, appData.settings) +
    /* 手动态（estEndManual）也进签名：结束值相同、标记不同时，
       行上的标签/输入框属性会变（见 renderTodoRowHtml 的预计结束一栏） */
    '\u0001' + (t.estEndManual ? 1 : 0) +
    /* 实际时段：卡片上那段「✅ …」（_actualT）就是由它算出来的（见上面的 _actRange），
       所以它一变，行 DOM 的内容就变，**必须**进签名。
       漏掉的后果实测过：只改 actualSegs 而 timeSpent 等字段没动 → 签名不变 →
       本行按"未变化"复用旧节点 → 界面上一直显示改之前的实际时段（数据里已是新的）。 */
    '\u0001' + tbTodoSegList(t, dateStr).map(s => (s && s.s ? s.s : 0) + '-' + (s && s.e ? s.e : 0) + '-' + (s && s.authMs ? s.authMs : 0)).join(',') +
    /* 搁置天数同理：它由「这条计划自己的记录」推出，记录变了天数是会变的。
       不进签名 → 补挂 todoId / 删掉最后一条记录后，行走"未变化"分支复用旧节点，
       界面上一直挂着旧天数（甚至旧记录删光了还显示搁置）。 */
    '\u0001' + todoStallDays(t, lastTs, getTodayStr()) +
    '\u0001' + (t.tag || '') +
    /* 四象限（quad）**不进**签名：改象限走 setTodoQuad 的局部刷新（徽章 + chips 就地更新）。
       进了签名反而有害——saveData 之后的任何一次 renderTodos 都会因它判定「行变了」而整行重建，
       表现就是「点一下象限，列表闪一下」。注意 tag 必须在签名里：标签没有局部刷新入口
       （只有编辑面板保存时整行重画），漏掉就是"改了标签颜色不变"。 */
    '\u0001' + String(t.detail || '') +
    '\u0001' + (t.subs ? t.subs.map(s => (s && typeof s === 'object') ? ((s.done ? 1 : 0) + ':' + (s.title || '')) : '-').join(',') : '') +
    '\u0001' + (t.skippedDate || '') +
    /* 眼睛（今天先不看）：按钮实心态 / aria-pressed / title 都由它派生，
       不进签名 → 取消后行不重建，按钮永远是实心（点了没反应）。 */
    '\u0001' + (t.eyesOff || '') +
    /* 只进「规则本身」：next/last 每天都会变，进了签名会让行在跨天时白白重建（丢输入焦点） */
    '\u0001' + todoRepeatSig(t.repeat) +
    /* ★ 按天单独排期（dayPlan）必须进签名 —— 「那个单日的添加了怎么不显示呀」。
       它只改 t.dayPlan，上面每一项都不动 → 本行判"没变化"→ 复用旧节点 →
       数据里已经排好了，界面上还写着「还没有哪一天单独排过」、卡片排期区也没变。
       这正是本签名反复踩的那个坑（actualSegs / 搁置天数 都是同一个教训）：
       **凡是屏幕上能看见的，都得进签名。** */
    '\u0001' + Object.keys(todoDayPlanNormAll(t)).sort().map(function (d) {
      return d + '=' + todoDayPlanNormAll(t)[d].map(function (s) {
        return s.start + '~' + s.end;
      }).join(',');
    }).join(';') +
    /* ★ 当前专注挂在哪条计划 / 什么模式 / 在不在跑（0.6.36 起仍是同一口径）。
       「🍅 开始」按钮会随它变成「● 番茄中 · 剩 24:58 · 查看」，
       这是**屏幕上看得见的**变化；不进口令，行就永远复用旧节点
       —— 也就是"数据对了、界面是旧的"（本签名栽过的同一个坑：actualSegs / 搁置天数）。
       （0.6.36 删掉了 _focusCountdownOpen 那一项：模式选择浮层不在行的 DOM 里。） */
    '\u0001' + ((typeof timerState !== 'undefined' && timerState && timerState.linkedTodoId != null)
      ? String(timerState.linkedTodoId) : '') +
    '\u0001' + ((typeof timerState !== 'undefined' && timerState) ? String(timerState.mode || '') : '') +
    '\u0001' + ((typeof timerState !== 'undefined' && timerState && timerState.running) ? 1 : 0)
  );
}
/* 重复规则里「影响长什么样」的那部分（不含 last/next 这类会自己走的字段） */
function todoRepeatSig(r) {
  const rr = normTodoRepeat(r);
  if (!rr) return '';
  return rr.mode + '|' + (rr.weekdays ? rr.weekdays.join(',') : '') + '|' + (rr.dom === 0 ? 'last' : rr.dom || '') + '|' + (rr.interval || '') + '|' + (rr.anchor || '') + '|' + (rr.until || '') + '|' + (rr.subsMode || '');
}
/* 把行数组应用到列表容器——只重建签名变化的行，其余节点原地复用。
 * 顺序变化时通过 appendChild 移动节点（复用 DOM，不重建）。 */
function renderTodosRows(list, rows) {
  const _sig = window.__todoRowSig || (window.__todoRowSig = {});
  /* 先按 id 建现有节点索引 */
  const _existing = {};
  for (let i = 0; i < list.children.length; i++) {
    const c = list.children[i];
    const id = c.getAttribute && c.getAttribute('data-id');
    if (id) _existing[id] = c;
  }
  /* 先清掉「不是任务行」的遗留子节点（空状态提示、分隔线等无 data-id 的节点）。
   * 为什么必须清：列表从空 → 有数据时走的是本函数（renderTodos 只在 todos 为空时
   * 直接 innerHTML 塞空状态并 return）。空状态 <div class="empty-state"> 没有 data-id，
   * 既进不了 _existing，也进不了下面「移除已不存在的行」的循环 → 会永久留在列表底部，
   * 出现「明明有计划，下面还写着『还没有计划任务』」。 */
  for (let i = list.children.length - 1; i >= 0; i--) {
    const _c = list.children[i];
    if (!_c.getAttribute || !_c.getAttribute('data-id')) list.removeChild(_c);
  }
  /* 把行数组应用到列表容器——只重建签名变化的行，其余节点原地复用。
   * 关键：不能无条件 appendChild（对已在文档中的节点 = 移动，会触发 blur，
   * 导致"展开输入框正在输入时渲染 → 失焦"）。只有**位置不对**的节点才移动。 */
  list.__todoRowOrder = rows.map(r => String(r.id)); /* 记录目标顺序，供下次比对 */
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const key = String(r.id);
    let node = _existing[key];
    if (node && _sig[key] === r.sig) {
      /* 签名未变 → 复用原节点（连同输入框状态/焦点一起保留） */
      delete _existing[key];
    } else {
      /* 新建或重建该行 */
      const tmp = document.createElement('div');
      tmp.innerHTML = r.html;
      const fresh = tmp.firstElementChild;
      if (node && node.parentNode === list) list.replaceChild(fresh, node);
      node = fresh;
      delete _existing[key];
    }
    _sig[key] = r.sig;
    /* 仅当该节点当前所在位置与目标位置不符时才移动（避免无谓的 DOM 移动 → blur） */
    const cur = list.children[i];
    if (cur !== node) {
      if (node.parentNode === list) list.insertBefore(node, cur || null);
      else list.insertBefore(node, cur || null);
    }
  }
  /* 移除已不存在的行 */
  for (const k in _existing) {
    if (Object.prototype.hasOwnProperty.call(_existing, k)) {
      try { list.removeChild(_existing[k]); } catch (e) { if (window.__silent) window.__silent(e, '01e:renderTodosRows'); }
      delete _sig[k];
    }
  }
}
function scheduleTodoAutoSave(id) {
  if (todoAutoSaveTimers[id]) clearTimeout(todoAutoSaveTimers[id]);
  todoAutoSaveTimers[id] = setTimeout(() => {
    forceSaveTodoDetail(id, true);
    showAutoSaveHint();
  }, 5000);
}

/* ── 预计结束实时联动 ──────────────────────────────────────────────
 * 番茄数 或 提醒(开始)时间 变化 → 立即重算「预计结束」输入框。
 * 自动态：算出值、置灰（用户改不了，因为它本来就是推导出来的）。
 * 离开自动态：把上一次**自动算出来**的值清掉——那不是用户填的，
 *            留着就会变成"没有开始时间却有结束时间"的幽灵值。
 * 唯一实现，两个入口（新建弹窗 / 计划编辑面板）都走这里。
 * 注意：番茄数以**输入框当前值**为准，空 = 0。这里绝不能回落到
 * t.pomodoros——那样用户把番茄数清空后，结束框会赖在不可编辑状态。 */
function forceSaveTodoDetail(id, skipRender) {
  if (todoAutoSaveTimers[id]) {
    clearTimeout(todoAutoSaveTimers[id]);
    todoAutoSaveTimers[id] = null;
  }
  const t = appData.todos.find(x => idEq(x.id, id));
  if (!t) return;
  const titleEl = document.getElementById('todo_title_' + id);
  const detailEl = document.getElementById('todo_detail_' + id);
  const pomoEl = document.getElementById('todo_pomo_' + id);
  const tagEl = document.getElementById('todo_tag_' + id);
  const dlEl = document.getElementById('todo_deadline_' + id);
  const rmEl = document.getElementById('todo_remind_' + id);
  /* 标题是必填：输入框被清空时不写回，保留原标题 */
  if (titleEl) {
    const v = titleEl.value.trim();
    if (v) t.title = v.slice(0, 40);
  }
  if (detailEl) t.detail = detailEl.value;
  if (pomoEl) {
    const v = pomoEl.value;
    t.pomodoros = v ? parseFloat(v) : null;
  }
  if (tagEl) t.tag = tagEl.value.trim().slice(0, 12);
  if (dlEl) t.deadline = dlEl.value || null;
  /* 重复周期：控件在就按控件读（applyTodoRepeat 里保留 last、重算 next，幂等） */
  if (document.getElementById(repeatElId('todo_' + id + '_', 'Mode'))) {
    applyTodoRepeat(t, readRepeatUI('todo_' + id + '_'));
  }
  if (rmEl) {
    t.remindAt = normDT(rmEl.value) || null;
    t.reminded = false;
  }
  const eeEl = document.getElementById('todo_est_end_' + id);
  if (eeEl) {
    /* 自动推算态不落盘手填值（每次都能重算）；手填态只存合法值——
       半截输入（用户还在打字）既不落盘也不覆盖已存的值，避免把输入框洗掉。
       ★ userSet = 用户动过「预计结束」这一栏（手改 / 日程表点两格预填）：此时这一栏**归用户所有**，
         不能再被「有番茄数 + 有提醒时间」的自动判定清掉 —— 否则编辑面板里手改的结束时间，
         点「完成」一保存就被打回自动值（实测 bug）。 */
    const userSet = eeEl.dataset.userSet === '1';
    if (!userSet && todoEstAuto(t, appData.settings)) {
      t.estEnd = null;
      delete t.estEndManual;
    } else {
      const v = normDT(eeEl.value);
      if (v) { t.estEnd = v; t.estEndManual = true; }
      else if (!eeEl.value) { t.estEnd = null; delete t.estEndManual; }
    }
  }
  touchRecord(t);   /* 数据契约：编辑即刷新 updatedAt（同步判冲突用） */
  saveData();
  /* 0.9 日历跟随：改过提醒/重复/排期后让系统日历跟上（只对**已写过日历**的计划生效，
     判据在 planSysAutoSync 内部）。`typeof` 守卫：plan_sys 在 L2、本文件在 L1。 */
  if (typeof planSysAutoSync === 'function') {
    try { planSysAutoSync(id); } catch (e) { if (window.__silent) window.__silent(e, '01e:calFollow'); }
  }
  if (!skipRender) {
    renderTodos();
    refreshTodoSelect();
  } else {
    refreshTodoTitleBadges(t);
  }
}
/* 局部刷新标题栏徽章（标签 + 象限）：自动保存（skipRender）时数据已落盘但行不重画，
   标题栏徽章会停留在旧值。这里只更新徽章、不重建整行，避免打断输入焦点/闪烁。 */
/* 编辑面板里改标签时的即时预览（用户 10-15：标签颜色跟四象限一样"不变"）。
   真因是标签走 scheduleTodoAutoSave 的 5 秒防抖，改完要等 5 秒行上徽章才变色，
   而四象限是点一下就变 —— 体验不一致，看着就像坏了。
   这里先按输入框当前值把徽章刷出来，落盘仍然交给原来的 5 秒防抖。 */
function liveTagPreview(id, val) {
  const t = appData.todos.find(x => idEq(x.id, id));
  if (!t) return;
  refreshTodoTitleBadges(t, String(val == null ? '' : val).trim().slice(0, 8));
}

function refreshTodoTitleBadges(t, tagOverride) {
  if (!t) return;
  const row = document.querySelector('.todo-item[data-id="' + String(t.id).replace(/"/g, '\\"') + '"]');
  if (!row) return;
  const tr = row.querySelector('.todo-title-row');
  if (!tr) return;
  const textEl = row.querySelector('.todo-text');
  const mainEl = row.querySelector('.p1-main') || tr;
  /* 标签徽章（P4 分类描边签）：tagOverride 是「编辑面板里边打字边预览」的临时值，不写数据 */
  const tagVal = tagOverride === undefined ? t.tag : tagOverride;
  let tagEl = row.querySelector('.todo-tag');
  if (tagVal) {
    if (!tagEl) {
      tagEl = document.createElement('span');
      tagEl.className = 'todo-tag p1-cat';
      if (textEl) textEl.parentNode.insertBefore(tagEl, textEl);
      else mainEl.insertBefore(tagEl, mainEl.firstChild);
    }
    if (tagEl.textContent !== tagVal) tagEl.textContent = tagVal;
    tagEl.style.cssText = (typeof todoTagCatStyle === 'function') ? todoTagCatStyle(tagVal) : tagColorStyle(tagVal);
  } else if (tagEl) {
    tagEl.remove();
  }
  /* 象限徽章：P4 起住在警示/徽章行（.p1-badges），就地改 class/title/文本，绝不替换节点 */
  let badgeRow = row.querySelector('.p1-badges');
  const oldQuad = row.querySelector('.quad-badge');
  const q = (t.quad && typeof quadMeta === 'function') ? quadMeta(t.quad) : null;
  if (q) {
    if (oldQuad) {
      const wantCls = 'quad-badge quad-chip--' + q.key;
      if (oldQuad.className !== wantCls) oldQuad.className = wantCls;
      if (oldQuad.title !== q.label) oldQuad.title = q.label;
      if (oldQuad.textContent !== q.short) oldQuad.textContent = q.short;
    } else {
      if (!badgeRow) {
        badgeRow = document.createElement('div');
        badgeRow.className = 'p1-badges';
        tr.parentNode.insertBefore(badgeRow, tr.nextSibling);
      }
      badgeRow.insertAdjacentHTML('afterbegin', quadBadgeHtml(t));
    }
  } else if (oldQuad) {
    oldQuad.remove();
  }
}
function refreshTodoSelect() {
  const sel = document.getElementById('currentTodoSelect');
  if (!sel) return;
  const currentVal = sel.value;
  let h = '<option value="">— 手动输入任务 —</option>';
  /* ===== 按板块分组渲染计时目标 =====
   * 计划(todos) / 今日必做 / 明日必做 / 习惯 各自独立分组 */
  const _todos = appData.todos.filter(t => !t.done);
  if (_todos.length) {
    h += '<optgroup label="📋 计划">';
    h += _todos
      .map(t => {
        const pomoText = formatPomodoros(t.pomodoros);
        const actual = t.actualPomodoros || 0;
        let label = escapeHtml(t.title);
        const tags = [];
        if (pomoText) tags.push(pomoText);
        if (actual > 0) tags.push('用' + formatPomodoros(actual));
        if (tags.length) label += ' (' + tags.join(' / ') + ')';
        return `<option value="${t.id}">${label}</option>`;
      })
      .join('');
    h += '</optgroup>';
  }
/* ===== 今日必做 + 明日必做 都可立即可选 =====
 * 只显示明日必做的话，当天设的必做无法立刻计时。 */
  const today = getTodayStr();
  const mdToday = (appData.mustDos && appData.mustDos[today]) || [];
  if (mdToday.length) {
    h += '<optgroup label="📌 今日必做">';
    mdToday.forEach(function (it) {
      /* 字段是 title（saveMustDos 存的就是 title），别读成空串；兼容旧数据的 text */
      h += `<option value="mustdoT_${it.id}">📌 ${escapeHtml(it.title || it.text || '')}${it.done ? ' ✅' : ''}</option>`;
    });
    h += '</optgroup>';
  }
  /* 明日必做任务 */
  const tm = getMustDoTomorrowStr();
  const mds = (appData.mustDos && appData.mustDos[tm]) || [];
  if (mds.length) {
    h += '<optgroup label="📌 明日必做">';
    mds.forEach(function (it) {
      h += `<option value="mustdo_${it.id}">📌 ${escapeHtml(it.title || it.text || '')}</option>`;
    });
    h += '</optgroup>';
  }
  /* ===== 计时目标支持绑定习惯 =====
   * 习惯仅作为本次计时目标（record.taskName 归属习惯名），
   * 不消耗任务进度、不自动打卡（打卡保持手动 toggleHabit）。 */
  const _hbList = appData.habits || [];
  if (_hbList.length) {
    h += '<optgroup label="🌱 习惯">';
    _hbList.forEach(function (it) {
      h += `<option value="habit_${it.id}">🌱 ${escapeHtml(it.name || '')}</option>`;
    });
    h += '</optgroup>';
  }
  sel.innerHTML = h;
  sel.value = currentVal;
}
function onSelectTodoPlan(todoId) {
  if (typeof timerState !== 'undefined') {
    /* 习惯/必做前缀值原样保存，仅纯数字作为 todo id */
    const _sv = todoId ? String(todoId) : '';
    timerState._selId = _sv ? (/^\d+$/.test(_sv) ? parseInt(_sv, 10) : _sv) : null;
    setTimeout(applyCurrentTaskHighlight, 10);
    /* 选完就立刻把该计划的子任务摆出来，不必等按下「开始」——见 timerLinkedTodo 注释 */
    renderTimerSubs();
  }
  if (!todoId) {
    document.getElementById('currentTodoInput').value = '';
    document.getElementById('currentTodoNote').value = '';
    const pi = document.getElementById('timerPomodoroInfo');
    if (pi) pi.textContent = '';
    return;
  }
  /* 明日必做 */ if (String(todoId).indexOf('mustdo_') === 0) {
    let _mdId = parseInt(String(todoId).replace('mustdo_', ''), 10);
    let _tm = getMustDoTomorrowStr();
    let _mds = (appData.mustDos && appData.mustDos[_tm]) || [];
    let _mt = _mds.find(function (x) {
      return x.id === _mdId;
    });
    if (_mt) {
      document.getElementById('currentTodoInput').value = _mt.text;
      document.getElementById('currentTodoNote').value = '';
      let _pi2 = document.getElementById('timerPomodoroInfo');
      if (_pi2) _pi2.textContent = '📌 明日必做计划';
    }
    return;
  }
  /* 今日必做 / 习惯作为计时目标（不进 todo 进度、不打卡） */
  if (String(todoId).indexOf('mustdoT_') === 0) {
    let _tmdId = parseInt(String(todoId).replace('mustdoT_', ''), 10);
    let _tmds = (appData.mustDos && appData.mustDos[getTodayStr()]) || [];
    let _tmt = _tmds.find(function (x) {
      return x.id === _tmdId;
    });
    if (_tmt) {
      document.getElementById('currentTodoInput').value = _tmt.text || '';
      document.getElementById('currentTodoNote').value = '';
      let _tp = document.getElementById('timerPomodoroInfo');
      if (_tp) _tp.textContent = '📌 今日必做';
    }
    return;
  }
  if (String(todoId).indexOf('habit_') === 0) {
    let _hhId = parseInt(String(todoId).replace('habit_', ''), 10);
    let _hh = (appData.habits || []).find(function (x) {
      return x.id === _hhId;
    });
    if (_hh) {
      document.getElementById('currentTodoInput').value = _hh.name || '';
      document.getElementById('currentTodoNote').value = '';
      let _hp = document.getElementById('timerPomodoroInfo');
      if (_hp) _hp.textContent = '🌱 习惯计时';
    }
    return;
  }
  const t = appData.todos.find(x => x.id === parseInt(todoId));
  if (t) {
    document.getElementById('currentTodoInput').value = t.title;
    document.getElementById('currentTodoNote').value = t.detail || '';
    const pi = document.getElementById('timerPomodoroInfo');
    if (pi) {
      const pomoText = formatPomodoros(t.pomodoros);
      const actual = t.actualPomodoros || 0;
      const parts = [];
      if (pomoText) parts.push('预计 ' + pomoText);
      if (actual > 0) parts.push('已用 ' + formatPomodoros(actual));
      pi.textContent = parts.join(' · ');
      if (parts.length > 0 && actual > 0) pi.style.color = 'var(--green)';
      else if (parts.length > 0) pi.style.color = 'var(--primary)';
    }
  }
}

/* ==================================================================
 * 【段七】周计划：列表跟着网格渲染走（渲染完成广播订阅）
 *   网格每次重画（切日期 / 翻周 / 回今天 / 折叠切换 / 日历选日期 / 数据变化）
 *   → 01eA 在 renderTimeBlockGrid 末尾广播 → 这里订阅之，刷一次列表。
 *   列表要跟着变，但 01eA **不许反向依赖 01eC**（依赖图无环）——
 *   广播是 01eA 提供的只读出口，依赖方向不变（仍是 01eC → 01eA）。
 *   ★ 重入守卫：renderTodos 自己会调 renderTimeBlockGrid（段二：网格跟着列表数据走），
 *     那一次渲染又会触发广播——没有守卫就是无限递归。
 *   ★ 为什么不再包装 window.tbPickDate 等三个入口：01eA 内部有**本地**调用
 *     （📅 日历选日期走本地 tbPickDate），包装外部引用覆盖不到它，列表会不刷新；
 *     广播由渲染方自己发，本地/外部路径全覆盖。
 *   加载顺序：01eC 先于 01eA 执行（同在 manifest 槽 1 的 files 列表里，01eC 排位更靠前），
 *   所以订阅走 DOMContentLoaded——那时 01eA 的广播 API 必然已导出。
 * ================================================================== */
/* ===== 删除一个排期段 =====
 * 所有段平等：点哪段的 × 就删哪段。
 * 没有"主段删掉会连带取消提醒"这回事了 —— 提醒在另一个字段里，与段无关。
 * 按 start 字符串定位（不用下标：下标依赖"渲染顺序 == 数组顺序"这条隐式约定）。 */
function tbBlockRemove(id, startStr) {
  const t = (appData.todos || []).find((x) => x && String(x.id) === String(id));
  if (!t) { showToast('找不到这条计划'); return; }
  if (!todoRemoveBlock(id, startStr)) { showToast('这段已经不存在了'); return; }
  renderTodos();
  if (typeof window.renderTimeBlockGrid === 'function') window.renderTimeBlockGrid();
  showToast('已删除这段排期');
}
/* 删除某一天的单独排期 → 那天回到模板 */
function tbDayPlanClear(id, ds) {
  const t = (appData.todos || []).find((x) => x && String(x.id) === String(id));
  if (!t) { showToast('找不到这条计划'); return; }
  if (!todoDayPlanClear(id, ds)) { showToast('这天本来就没有单独排期'); return; }
  renderTodos();
  if (typeof window.renderTimeBlockGrid === 'function') window.renderTimeBlockGrid();
  showToast('已恢复 ' + String(ds).slice(5) + ' 的默认排期');
}
/* 面板上的「排到这天」：读三个框 → 落盘 → 重画。只碰这一天。 */
/* 只有**一个**入口（「我搞不懂那个追加那一天那个按钮和替换这一段想干啥？
   我添加了不应该自动就替换那一天吗」）—— 两个按钮是让用户替程序做选择，本来就是设计错误。
   真实语义只有一条：**把这段时间排到这天**。
     · 这天还没单独排过 → 这天整体换成这段时间（模板那天让位），也就是他说的"自动替换那一天"；
     · 这天已经排过 → 再补一段（不重叠就收，重叠才报错）。
   "整组替换"本来就是 dayPlan 的存储语义（那天只要有覆盖，模板整组不参与），
   所以根本不存在"替换 vs 追加"的二选一。 */
function tbDayPlanApply(id) {
  const dEl = document.getElementById('todo_dp_date_' + id);
  const sEl = document.getElementById('todo_dp_start_' + id);
  const eEl = document.getElementById('todo_dp_end_' + id);
  if (!dEl || !sEl || !eEl) return;
  const ds = String(dEl.value || '').slice(0, 10);
  const sm = tbHHMMToMin(sEl.value);
  const em = tbHHMMToMin(eEl.value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ds)) { showToast('先选是哪一天'); return; }
  if (sm == null || em == null) { showToast('起止时间要填完整'); return; }
  if (em <= sm) { showToast('结束要比开始晚'); return; }
  if (em - sm < TODO_EXTRA_MIN_MIN) { showToast('一段至少 ' + TODO_EXTRA_MIN_MIN + ' 分钟'); return; }
  /* ★ 一个按钮 = 「这天就按这个时间来」。「我添加了不应该自动就替换那一天吗」
     —— 对，所以这里**整天替换**：那天已有的段先清掉，再写这一段。
     想给同一天再排一段，用上面「排期」行的「＋ 加一段排期」（那是模板，各天通用）；
     真要某天两段的情况极少数，不为它保留一个看不懂的开关。 */
  const r = todoDayPlanSet(id, ds, [{
    start: ds + ' ' + tbMinToHHMM(sm),
    end: ds + ' ' + tbMinToHHMM(em)
  }]);
  if (!r || !r.ok) {
    showToast(!r ? '没存上' : (r.reason === 'short' ? '一段至少 10 分钟' : '时间不合法，没存上'));
    return;
  }
  renderTodos();
  if (typeof window.renderTimeBlockGrid === 'function') window.renderTimeBlockGrid();
  showToast(ds.slice(5) + ' 这天改成 ' + tbMinToHHMM(sm) + '–' + tbMinToHHMM(em) + '（其余日子照旧）');
}
/* 内联 onclick 在全局作用域求值 → 必须显式挂 window */
window.todoBlockRemove = tbBlockRemove;
window.tbDayPlanClear = tbDayPlanClear;
window.tbDayPlanApply = tbDayPlanApply;

var _todoListInHook = false;
function hookTbDateEntries() {
  if (typeof window.tbOnGridAfterRender !== 'function') return;
  window.tbOnGridAfterRender(function () {
    if (_todoListInHook) return; /* 自己引发的网格重渲，不回头再刷列表 */
    _todoListInHook = true;
    try {
      renderTodos();
    } catch (e) { if (window.__silent) window.__silent(e, '01e:hookTbDateEntries'); }
    _todoListInHook = false;
  });
}
/* 启动：loading 中 → 等 DOMContentLoaded（01eA 此时已执行完，广播 API 已导出）；
   已过 loading（测试/异步装配场景）→ 立即挂。 */

function _bootTodoWeekView() {
  try {
    hookTbDateEntries();
  } catch (e) { if (window.__silent) window.__silent(e, '01e:_bootTodoWeekView'); }
  /* 弹窗里「开始 → 结束」两个框：只在用户改的时候回写草稿。
     用 change 而不是 input —— input 每敲一个数字都会触发，datetime-local 中途值不完整，
     会一边报「结束要比开始晚」一边打断输入。 */
  const _bs = document.getElementById('addTodoBlockStart');
  const _be = document.getElementById('addTodoBlockEnd');
  if (_bs) _bs.addEventListener('change', onAddBlockInputChange);
  if (_be) _be.addEventListener('change', onAddBlockInputChange);
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', _bootTodoWeekView);
} else {
  _bootTodoWeekView();
}

/* 事件委托（2026-10-23）：原内联 onfocus 的「有选中计划就清空、否则全选」行为。
 * 内联写法已移除（模块化前置），这里保留同一语义，this = 输入框。 */
window.todoInputFocus = function () {
  var sel = document.getElementById('currentTodoSelect');
  if (!sel) return;
  if (sel.value) {
    sel.value = '';
    this.value = '';
  } else if (this.select) this.select();
};