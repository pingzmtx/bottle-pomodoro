/*
 * 函数索引（TOC）：setTodoPomoQuick/renderAddTodoPomoQuick/setAddTodoPomo/syncAddTodoPomoQuick/_todoFocusLive/_focusClockText/_focusLiveText/_focusMenuPresets/_focusMenuHtml/_focusMenuAnchor/_focusMenuPlace/closeFocusMenu（+11 更多）
 */
// @layer: L1
/* ============================================================
 * ui_todo_focus.js · 由 ui_todo.js 第 2266–2682 行连续段拆出（纯移动，不改逻辑）
 * 职责：快捷番茄 / 行内🍅开始菜单 / 专注启动与收尾联动
 * ============================================================ */
/* 番茄快捷按钮：点一下把预计番茄数设为 n，并即时重画 */
function setTodoPomoQuick(id, v) {
  const t = (appData.todos || []).find((x) => String(x.id) === String(id));
  if (!t) return;
  t.pomodoros = Math.max(0, Math.round((Number(v) || 0) * 2) / 2);
  saveData();
  renderTodos();
}
/* ===== 新增弹窗「预计🍅」快捷档=====
 * 需求：以前是选，不想每次去点数字键盘敲 1.5。
 * 档位与展开后编辑面板那排 chip 保持一致（同一个数组，避免两处数字对不上）。
 * ★ 只写 input.value 再走一遍「改值后该做的事」——不另存一份状态：
 *   保存时读的还是 addTodoPomodoros.value，多一份状态就多一处可能不同步。 */
const ADD_TODO_POMO_STEPS = [0.5, 1, 1.5, 2, 3, 4];
function renderAddTodoPomoQuick() {
  const box = document.getElementById('addTodoPomoQuick');
  if (!box) return;
  box.innerHTML =
    ADD_TODO_POMO_STEPS.map(function (n) {
      return '<span class="tf-chip add-pomo-quick-chip" data-v="' + n + '" role="button" tabindex="0" ' +
        'onclick="setAddTodoPomo(' + n + ')" title="预计 ' + n + ' 个番茄">' + n + '</span>';
    }).join('') +
    '<span class="tf-chip add-pomo-quick-chip add-pomo-quick-clear" data-v="clear" role="button" tabindex="0" ' +
    'onclick="setAddTodoPomo(null)" title="不设预计番茄">清空</span>';
  syncAddTodoPomoQuick();
}
function setAddTodoPomo(n) {
  const el = document.getElementById('addTodoPomodoros');
  if (!el) return;
  el.value = (n === null || n === undefined || n === '') ? '' : String(n);
  syncAddTodoPomoQuick();
}
/* 只切高亮，不动值 —— input 的 oninput 也调它（手敲 2.0 时 2🍅 那颗要亮起来） */
function syncAddTodoPomoQuick() {
  const box = document.getElementById('addTodoPomoQuick');
  const el = document.getElementById('addTodoPomodoros');
  if (!box || !el) return;
  const cur = el.value === '' ? null : Number(el.value);
  [].slice.call(box.querySelectorAll('.add-pomo-quick-chip')).forEach(function (c) {
    const v = c.getAttribute('data-v');
    let on = false;
    if (v === 'clear') on = (cur === null || isNaN(cur));
    else on = (cur !== null && !isNaN(cur) && Math.abs(cur - Number(v)) < 1e-9);
    if (on) c.classList.add('on'); else c.classList.remove('on');
  });
}
window.renderAddTodoPomoQuick = renderAddTodoPomoQuick;
window.setAddTodoPomo = setAddTodoPomo;
window.syncAddTodoPomoQuick = syncAddTodoPomoQuick;
/* ==========================================================================
 * 【段七之二】计划卡一键开专注（0.6.36 改版）
 * 「🍅 开始」按钮在 .tf-actions 里（👁 左边），点开才选模式：番茄 / 正计时 / 倒计时，
 * 倒计时再选 15 / 25 / 45 / 60 / 自定义（1–180）。
 *   · 番茄   → startPomodoroCore({todoId, workDuration: settings.workDuration})
 *   · 正计时 → toggleFreeTimer({todoId, freeType:'stopwatch'})
 *   · 倒计时 → toggleFreeTimer({todoId, freeType:'flowtime', minutes:n})
 * ★ 为什么不再是三个平铺 chip：用户 0.6.36 原话「我不是让你放在那，我是让你放在那个设置，
 *   还有个小眼睛的左边那个番茄，开始计时按钮，你点一下，然后它就会让你选那个模式」——
 *   平铺 chip 占掉了卡片中间最显眼的一行，却在折叠态/编辑态都不该出现，读起来像两排标签。
 *   收进按钮之后：卡片上只有**一个**入口，模式是点开之后的第二件事。
 * 三条口径（都靠 02 引擎里的**可选参数**落地，不传参时行为逐字节不变）：
 *   ① **不写 select.value 再还原**：写 DOM 再还原，任何一处抛异常都会把用户当前的
 *      选择永久改掉（污染下一轮）；todoId 直接当参数传进内核。
 *   ② 倒计时走 flowtime 而**不是**番茄时长：它要 1–180 任意值，而 workDuration 只有档位；
 *      minutes 只影响本次的 totalDuration / endAt / 文案，**绝不写 settings.flowDuration**
 *      （那是设置页 4 档的用户设置）。
 *   ③ 正计时 / 倒计时只累加「已用时长 + 段记录」，**不累加番茄数** ——
 *      与网页现有自由专注口径一致，不新造一套。
 * 触控一律走 data-act（内联 onclick 只准降），样式只用令牌（见 13_plan.css 的 .tf-fmenu）。
 * ========================================================================== */

/* 已经排队、等结算收口之后要开的那个入口（见 _focusEndThenStart） */
let _focusPendingStart = null;
let _focusPendingIv = null;

/* 当前这条计划是不是「正在专注的那一条」。返回 {live, mine, running, mode, sec}。
   live = 有一轮专注（含暂停态）挂着；mine = 挂着的那一轮就绑在这条计划上。 */
function _todoFocusLive(id) {
  const ts = (typeof timerState !== 'undefined' && timerState) ? timerState : null;
  const live = !!ts && (ts.mode === 'focus' || ts.mode === 'free');
  const mine = live && ts.linkedTodoId != null && String(ts.linkedTodoId) === String(id);
  return {
    live: live,
    mine: !!mine,
    running: live && !!ts.running,
    mode: live ? String(ts.mode) : '',
    sec: live ? Math.max(0, Math.round(Number(ts.remaining) || 0)) : 0
  };
}

/* 秒 → 表盘式 mm:ss（≥1 小时带小时位）。
   不复用 fmtDurationText：那个是"说人话"（「25 分钟」），这里要的是跳动的数字。 */
function _focusClockText(sec) {
  const s0 = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s0 / 3600);
  const pad = function (n) { return (n < 10 ? '0' : '') + n; };
  return (h > 0 ? h + ':' : '') + pad(Math.floor((s0 % 3600) / 60)) + ':' + pad(s0 % 60);
}

/* 「进行中」那一小段文字：跑着的说模式 + 剩余，暂停的说已暂停 */
function _focusLiveText(live) {
  if (!live.mine) return '';
  if (!live.running) return '⏸ 已暂停 · 剩 ' + _focusClockText(live.sec);
  const ts = (typeof timerState !== 'undefined' && timerState) ? timerState : null;
  const stopwatch = live.mode === 'free' && ts && ts.freeType === 'stopwatch';
  const word = live.mode === 'focus' ? '番茄中' : (stopwatch ? '正计时' : '倒计时');
  return '● ' + word + ' · ' + (stopwatch ? '已用 ' : '剩 ') + _focusClockText(live.sec);
}

/* ===== 「🍅 开始」的模式选择层（0.6.36）=====
 * 卡片上只留一个按钮（.tf-actions 里、👁 左边），模式是点开之后的第二件事。
 *   step 'kind'    → 番茄 / 正计时 / 倒计时
 *   step 'minutes' → 15 / 25 / 45 / 60 / 自定义（1–180）
 * 为什么不用 rsConfirm 家族：它只有「确定 / 取消」两颗按钮，塞不下三选一 + 五档时长，
 * 用它得连开两层弹窗（选完模式再选时长），点两下才开跑，比平铺 chip 更烦。
 * 为什么也不引第三方：面板就是一个 <div> + 现成的 data-act 委托（delegate 挂在 document 上，
 * 动态插入的节点同样生效），零依赖、零新组件。
 * ★ 面板 append 到 body，不在任务行的 DOM 里：行重绘（每秒都可能发生）不会把它冲掉，
 *   所以 _focusMenuId / _focusMenuStep **不进** todoRowSig —— 它不改变任何一行的长相。 */
let _focusMenuId = '';
let _focusMenuStep = 'kind';
let _focusMenuEl = null;
let _focusMenuOff = null; /* 打开期间挂上的 document 级监听（关闭时逐个注销） */

/* 倒计时四档：与设置页「倒计时」4 档同值，再多一个自定义。 */
function _focusMenuPresets() {
  return [15, 25, 45, 60];
}

/* 面板内容。文案全是常量，唯一的变量是番茄时长（settings.workDuration）。 */
function _focusMenuHtml() {
  const _pomoMin = Math.max(1, Math.round(Number(appData.settings.workDuration) || 25));
  if (_focusMenuStep === 'minutes') {
    const _btns = _focusMenuPresets().map(function (n) {
      return `<button type="button" class="tf-fmenu-btn tf-fmenu-btn--num" data-act="todoFocusPick"` +
        ` data-act-args='["flowtime",${n}]' data-stop="1"` +
        ` title="倒计时 ${n} 分钟，点完立刻开始">${n}<i>分</i></button>`;
    }).join('');
    return `<div class="tf-fmenu-head">倒计时多久？</div>
      <div class="tf-fmenu-grid">${_btns}</div>
      <div class="tf-fmenu-foot">
        <button type="button" class="tf-fmenu-btn tf-fmenu-btn--wide" data-act="todoFocusPickCustom" data-stop="1" title="自己填分钟数（1–180）">自定义时长…</button>
        <button type="button" class="tf-fmenu-back" data-act="todoFocusMenuStep" data-act-args='["kind"]' data-stop="1" title="回到模式选择">‹ 返回</button>
      </div>`;
  }
  return `<div class="tf-fmenu-head">开始一轮专注</div>
    <div class="tf-fmenu-list">
      <button type="button" class="tf-fmenu-btn" data-act="todoFocusPick" data-act-args='["pomodoro",0]' data-stop="1" title="用设置里的番茄时长（${_pomoMin} 分钟）直接开始"><span class="tf-fmenu-ico">🍅</span><span class="tf-fmenu-txt">番茄</span><i>${_pomoMin} 分</i></button>
      <button type="button" class="tf-fmenu-btn" data-act="todoFocusPick" data-act-args='["stopwatch",0]' data-stop="1" title="想坐多久坐多久，结束再记"><span class="tf-fmenu-ico">⏱</span><span class="tf-fmenu-txt">正计时</span><i>不限</i></button>
      <button type="button" class="tf-fmenu-btn" data-act="todoFocusMenuStep" data-act-args='["minutes"]' data-stop="1" title="倒计时：选一个时长"><span class="tf-fmenu-ico">⏳</span><span class="tf-fmenu-txt">倒计时</span><i>选时长 ›</i></button>
    </div>`;
}

/* 找到这条计划的「🍅 开始」按钮（面板贴在它上方）。
   ★ 不用属性选择器拼 id：id 可能是任意字符串，拼进 CSS 选择器要转义，容易整段抛错。 */
function _focusMenuAnchor(id) {
  const items = document.querySelectorAll('.todo-item');
  for (let i = 0; i < items.length; i++) {
    if (String(items[i].getAttribute('data-id')) !== String(id)) continue;
    return items[i].querySelector('.tf-begin') || items[i];
  }
  return null;
}

/* 定位：默认贴按钮上方；上方放不下就落到下方，左右夹在视口内（12px 安全边）。
   fixed 定位 + 量完高度再显示，避免先闪一下再跳位。 */
function _focusMenuPlace(el) {
  const anchor = _focusMenuAnchor(_focusMenuId);
  if (!el || !anchor || typeof anchor.getBoundingClientRect !== 'function') return;
  const r = anchor.getBoundingClientRect();
  const vw = window.innerWidth || 390;
  const vh = window.innerHeight || 844;
  const w = Math.min(300, vw - 24);
  el.style.width = w + 'px';
  el.style.visibility = 'hidden';
  el.style.left = '12px';
  el.style.top = '12px';
  const h = el.offsetHeight || 170;
  let top = r.top - h - 8;
  if (top < 8) top = r.bottom + 8;
  if (top + h > vh - 8) top = Math.max(8, vh - h - 8);
  let left = r.left + r.width / 2 - w / 2;
  if (left < 12) left = 12;
  if (left + w > vw - 12) left = vw - w - 12;
  el.style.top = Math.round(top) + 'px';
  el.style.left = Math.round(left) + 'px';
  el.style.visibility = '';
}

/* 关闭：节点 + 监听一起收（幂等，重复调用不报错）。 */
function closeFocusMenu() {
  const off = _focusMenuOff;
  if (off) {
    try {
      document.removeEventListener('pointerdown', off.down, true);
      document.removeEventListener('keydown', off.key, true);
      window.removeEventListener('resize', off.close);
      window.removeEventListener('scroll', off.close, true);
    } catch (e) { if (window.__silent) window.__silent(e, '01e:closeFocusMenu'); }
    _focusMenuOff = null;
  }
  if (_focusMenuEl && _focusMenuEl.parentNode) _focusMenuEl.parentNode.removeChild(_focusMenuEl);
  _focusMenuEl = null;
  _focusMenuId = '';
  _focusMenuStep = 'kind';
}

/* 重画面板（首次调用时建节点 + 挂监听）。 */
function _renderFocusMenu() {
  const t = _todoById(_focusMenuId);
  if (!t) { closeFocusMenu(); return; }
  if (!_focusMenuEl) {
    if (typeof document === 'undefined' || !document.body) return;
    const el = document.createElement('div');
    el.className = 'tf-fmenu';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', '开始一轮专注');
    _focusMenuEl = el;
    document.body.appendChild(el);
    /* 点外部关闭：capture 阶段先看一眼 —— 比冒泡更早，不会被行里的 stopPropagation 吃掉；
       点「🍅 开始」自己不算外部（它负责"再点一次收起"，先关后开会闪一下）。 */
    const down = function (ev) {
      if (!_focusMenuEl) return;
      const n = ev.target;
      if (n && _focusMenuEl.contains(n)) return;
      if (n && n.closest && n.closest('.tf-begin')) return;
      closeFocusMenu();
    };
    const key = function (ev) {
      if (ev && (ev.key === 'Escape' || ev.key === 'Esc')) closeFocusMenu();
    };
    const dismiss = function () { closeFocusMenu(); };
    _focusMenuOff = { down: down, key: key, close: dismiss };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('keydown', key, true);
    window.addEventListener('resize', dismiss);
    /* 滚动就关：贴在固定坐标上的浮层跟着滚动会飘到别处，关了比飘着好 */
    window.addEventListener('scroll', dismiss, true);
  }
  _focusMenuEl.innerHTML = _focusMenuHtml();
  _focusMenuPlace(_focusMenuEl);
}

/* 打开模式选择。data-act="todoFocusMenu" 的落点（按钮 = .tf-actions 里 👁 左边那个）。 */
function todoFocusMenu(id) {
  const t = _todoById(id);
  if (!t) { showToast('这条计划已经不在了'); return; }
  if (t.done) { showToast('这条计划已完成，先取消勾选再开专注'); return; }
  /* 同一颗按钮再点一次 = 收起（原地切换，不闪） */
  if (_focusMenuEl && String(_focusMenuId) === String(id)) { closeFocusMenu(); return; }
  closeFocusMenu();
  _focusMenuId = String(id);
  _focusMenuStep = 'kind';
  _renderFocusMenu();
}

/* 面板里「倒计时 ›」换到时长那一屏；「‹ 返回」换回模式屏。 */
function todoFocusMenuStep(step) {
  _focusMenuStep = String(step) === 'minutes' ? 'minutes' : 'kind';
  _renderFocusMenu();
}

/* 选完模式/时长：先收面板，再开跑。
   顺序不能反：开跑会触发 renderTodos（按钮要变成「● 番茄中 · 剩 …」），
   面板留着就会贴着一个已经换了形态的按钮。 */
function todoFocusPick(kind, minutes) {
  const id = _focusMenuId;
  closeFocusMenu();
  if (!id) return;
  todoFocusStart(id, String(kind || 'pomodoro'), Math.round(Number(minutes) || 0));
}

/* 自定义时长：面板里那一颗 → 走应用内输入框（与设置页/老 chip 同一个入口）。 */
function todoFocusPickCustom() {
  const id = _focusMenuId;
  closeFocusMenu();
  if (!id) return;
  todoFocusCustom(id);
}

/* 自定义分钟数：走应用内统一输入框（原生 prompt 在手机上排版和主题都失控），1–180 校验 */
function todoFocusCustom(id) {
  const _ask = function (v) {
    if (v == null) return;
    const n = Math.round(Number(String(v).trim()));
    if (!Number.isFinite(n) || n < 1 || n > 180) { showToast('写 1–180 之间的分钟数'); return; }
    todoFocusStart(id, 'flowtime', n);
  };
  try {
    if (typeof window.rsPrompt === 'function') {
      window.rsPrompt('倒计时多少分钟？（1–180）', { value: '30', placeholder: '分钟' }).then(_ask);
      return;
    }
    _ask(window.prompt('倒计时多少分钟？（1–180）', '30'));
  } catch (e) {
    if (window.__silent) window.__silent(e, '01e:todoFocusCustom');
  }
}

/* 「查看」：只跳计时页，不重开、不覆盖 */
function todoFocusView() {
  try { window.switchView('timer'); } catch (e) { if (window.__silent) window.__silent(e, '01e:todoFocusView'); }
}

/* 点三个 chip 之一 → 真开一轮。
   已有专注在跑（含暂停态）时先问一句，取消则**一个字节不改**。 */
function todoFocusStart(id, kind, minutes) {
  const t = _todoById(id);
  if (!t) { showToast('这条计划已经不在了'); return; }
  if (t.done) { showToast('这条计划已完成，先取消勾选再开专注'); return; }
  const req = {
    id: t.id,
    kind: String(kind || 'pomodoro'),
    minutes: Math.max(0, Math.round(Number(minutes) || 0))
  };
  const me = _todoFocusLive(t.id);
  /* 点的是正在跑的那条：直接去计时页看，既不重开也不覆盖 */
  if (me.mine && me.running) { todoFocusView(); return; }
  const other = _todoFocusLive('__none__');
  if (!other.live) { _focusRunStart(req); return; }
  const _go = function (okv) {
    if (!okv) return;                       /* 取消：一个字节都不改 */
    _focusEndThenStart(req);
  };
  try {
    if (typeof window.rsConfirm === 'function') {
      window.rsConfirm('结束当前专注并开始这个？', { danger: true }).then(_go);
      return;
    }
    _go(window.confirm('结束当前专注并开始这个？'));
  } catch (e) {
    if (window.__silent) window.__silent(e, '01e:todoFocusStart');
  }
}

/* 真正开一轮：todoId / 时长全部走参数（不碰下拉、不碰用户设置） */
function _focusRunStart(req) {
  closeFocusMenu(); /* 双保险：任何一条路径开跑，浮层都收干净（不留一个贴在旧按钮上的面板） */
  let okv = true;
  try {
    if (req.kind === 'pomodoro') {
      startPomodoroCore({ todoId: req.id, workDuration: appData.settings.workDuration });
    } else if (req.kind === 'stopwatch') {
      toggleFreeTimer({ todoId: req.id, freeType: 'stopwatch' });
    } else {
      toggleFreeTimer({ todoId: req.id, freeType: 'flowtime', minutes: req.minutes });
    }
  } catch (e) {
    okv = false;
    if (window.__silent) window.__silent(e, '01e:focusRunStart');
  }
  renderTodos();
  if (!okv) { showToast('没开起来，再点一次试试'); return false; }
  const sec = req.kind === 'pomodoro'
    ? Math.round(Number(appData.settings.workDuration) || 0) * 60
    : (req.kind === 'flowtime' ? req.minutes * 60 : 0);
  showToast(sec > 0 ? '已开始 · ' + _focusClockText(sec) : '已开始 · 正计时');
  return true;
}

/* 「结束当前专注并开始这个」的第二半。
   先按**现成口径**结束（弹 #finishModal 让用户决定这一轮怎么记 —— 这个项目的
   「结束」一直是这个意思，绕开它直接 resetToIdle 会静默丢掉这一轮的番茄），
   结算完成（resetToIdle 把 mode 归 idle）之后，再真正开新的。
   ★ 必须先结算再开：那笔记录是在**确定键**那一刻从 timerState 上取的
     （effectiveSeconds / linkedTodoId / startTime），先开新的一轮会把老记录写歪。
   ★ 用一个自取消的有界轮询等结算收口，不去 hook 别的模块内部（那才是真耦合）：
     结算窗还开着 → 继续等；窗关了且 mode 已归 idle → 开；窗关了但没归 idle
     （用户放弃结算 / 结算后进了休息）→ 放弃排队，一个字节不改。 */
function _focusEndThenStart(req) {
  _focusPendingStart = req;
  if (_focusPendingIv) { clearInterval(_focusPendingIv); _focusPendingIv = null; }
  try { window.switchView('timer'); } catch (e) { if (window.__silent) window.__silent(e, '01e:focusEndThenStart'); }
  try {
    if (timerState.mode === 'focus') {
      /* 暂停态也要能结束：先按「继续」把暂停这段补进打断，再走结束（同 islandCmd 的口径） */
      if (!timerState.running) continueInterruptedFocus();
      finishPomodoro();
    } else if (!timerState.running) {
      toggleFreeTimer();
      finishFreeTimer();
    } else {
      finishFreeTimer();
    }
  } catch (e) {
    if (window.__silent) window.__silent(e, '01e:focusEndThenStart');
    _focusDropPending('');
    return;
  }
  let left = 300; /* 400ms × 300 ≈ 2 分钟上限：过了就放弃排队，绝不留一个空转的 interval */
  _focusPendingIv = setInterval(function () {
    const fin = document.getElementById('finishModal');
    const open = !!(fin && fin.classList && fin.classList.contains('show'));
    if (open) {
      if (--left < 0) _focusDropPending('还没结算完，这次先不开新的');
      return;
    }
    /* 结算收口之后旧的一轮会变成 idle 或直接进休息（savePomodoroRecord 末尾会按
       惯例开一段短休）。**两种都算旧的一轮已经结束** —— 用户刚确认过"开始这个"，
       那就按他说的开：新的一轮会把那段自动休息顶掉（他选的是继续专注，不是休息）。
       只认「旧的 focus/free 还在」这一种才放弃（= 他在结算窗里点了取消/关掉）。 */
    if (timerState && (timerState.mode === 'focus' || timerState.mode === 'free')) {
      _focusDropPending('这一轮还没结算完，这次先不开新的');
      return;
    }
    const want = _focusPendingStart;
    _focusDropPending('');
    if (want) _focusRunStart(want);
  }, 400);
}

/* 收掉排队（msg 非空时顺带说一句为什么没开成） */
function _focusDropPending(msg) {
  if (_focusPendingIv) { clearInterval(_focusPendingIv); _focusPendingIv = null; }
  _focusPendingStart = null;
  if (msg) showToast(msg);
}