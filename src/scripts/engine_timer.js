// @layer: L1
/* ===== 耦合契约 E3（只读注释，不改运行逻辑）=====
 * 计时核心：对外=timerState 相关 API 与跨天处理。
 * 红线：计时进行中禁止塞打扰 UI；跨天/回拨逻辑只许小步修+回归。 */
/* ==================== 模块: 02-timer.js | 职责: 计时层——番茄钟引擎、打断、休息、音效、通知 | 分组: timer ==================== */

/* ============================================================
 * 【模块说明】本文件说明供「番茄钟合成器」识别展示，改功能时请同步更新
 * 文件名：02-timer.js
 * 分组：timer
 * 职责：计时层——番茄钟引擎、打断、休息、音效、通知 ｜症状：计时不走 · 暂停继续乱 · 休息不开始
 * 功能：
 *   - 番茄钟主体：toggleTimer / startPomodoro / onTimerComplete / finishPomodoro / resetToIdle / 自然完成待结算持久化（pendingFinish 恢复弹窗，防关页丢番茄）
 *   - 倒计时引擎：startTimerLoop / stopTimerLoop / 时间校准 / 模糊计时 / 快照保存恢复
 *   - 打断系统：interruptPomodoro / resumeFromInterrupt / 打断分类与容忍
 *   - 休息系统：短休/长休/微休（startBreak / checkLongBreakTrigger / 微休息调度）
 *   - 休息骰子：BD_REST_ACTIVITIES 活动池 / bdRoll 随机推荐
 *   - 番茄掉落动效与通知：showTomatoDropAnimation / notify / WakeLock 保持亮屏（playSound 定义在 04-ui.js，本模块只负责调用）
 *   - 沉浸式专注：开始专注抽角色卡入口（startPomodoro 拆分）、短休触发章节过渡页、冒险期抑制长休
 *   - 白帽游戏化：心流推荐时长应用 / 疲劳检测提示 / 可变休息时长 / 休息冷知识 / 结束仪式鼓励语
 * 函数索引（TOC）：__replaceApplyTimerModeUI/toggleTimer/strategyOfFreeType/timerStrategy/isFreeMode/toggleFreeMode/switchTimerMode/applyTimerModeUI/resolveFreeLink/refillTimerInputs/toggleFreeTimer/finishFreeTimer（+11 更多）
 * ============================================================ */

/* 跨模块函数替换的唯一入口（01g 用它包一层同步 UI） */
function __replaceApplyTimerModeUI(fn) { applyTimerModeUI = fn; }
function toggleTimer() {
  /* ★ 0.7 修（用户报：「计划卡起正计时后，主页暂停/结束点了没反应」的兜底口）：
     正常切模式不会走到这里，但凡 timerState 已经是自由专注、按钮却还绑在本函数上
     （快照恢复、外部直接调、或某条入口漏了同步），下面 mode === 'idle' 的判断就会
     直接落空 —— 用户点下去静悄悄什么都不发生，看起来就是"按钮坏了"。
     与其默默 return，不如转发给自由专注的同名动作（它就是暂停/继续）。 */
  if (timerState.mode === 'free') {
    toggleFreeTimer();
    return;
  }
  if (timerState.mode === 'idle') {
    UIFX.showCountdown321(function () {
      startPomodoro();
    });
  }
}
/* ===== 计时模式：自由专注（正计时） =====
   入口是计时页的「⏱ 自由专注」小按钮，点一次切到正计时、再点回番茄钟。
   正计时按「25 分钟 = 1 个完整🍅」折算（与 50/90 分钟难度档位同一口径）：
   整番茄结算 → 写 records（日历/统计/海报可见）+ addTreePoints（树积分=成长 + 金币=货币 同时到账）；
   不足 25 分钟 → 不写统计，给少量鼓励金币。不触发段位/扭蛋/下注/成就（避免污染番茄钟主流程）。 */
let timerMode = 'pomodoro'; /* pomodoro/stopwatch（不持久化，刷新回番茄钟） */

/* ================= 计时模式策略表 =================
   设计出处：Super Productivity 的 `focus-mode-strategies.ts` ——
   每种计时模式实现同一组「问什么答什么」，链路只查表，不再到处 `if (是不是流式)`。
   收益：① 改某个模式的行为只动它那一个对象，不会漏改别处；
        ② 加第四种模式 = 加一个对象，链路一行不动；
        ③ 「两个分支其实一样」这类死代码一眼可见（一个对象只写一份）。

   ★ 三个模式键由现有两个字段组合而来，**不动数据模型**
     （`timerMode` / `freeType` 照旧存储；快照、恢复、导入导出全不受影响）：
       timerMode='pomodoro'                     → pomodoro
       timerMode='free' + freeType='stopwatch'  → stopwatch
       timerMode='free' + freeType='flowtime'   → flowtime
   ★ 本表**只收编已有分支的判定**，算法一个字符没改 —— 行为逐字节等价。
     每个字段都能指回一处真实判定（见各行注释），不是凭空设计的抽象。 */
const TIMER_STRATEGIES = {
  pomodoro: {
    key: 'pomodoro', label: '番茄钟', free: false, clsSuffix: '',
    countsDown: true,               /* 计时方向：往下数（tick 的倒计时分支） */
    freezesRemainingOnPause: false, /* 暂停时是否冻结「那一刻的剩余」 */
    resumesFromRemaining: false,    /* 继续时是否用 pausedRemaining 重设 endAt */
    supportsTimeAdjust: false,      /* ±5 分钟调节是否有意义 */
    ringFromRemaining: true,        /* 进度环由「剩余 / 总时长」推 */
    elapsedIsRemaining: false,      /* 小圆点的「已用秒数」是不是就存在 remaining 里 */
    settleWord: '番茄'
  },
  stopwatch: {
    key: 'stopwatch', label: '正计时', free: true, clsSuffix: 'free-stopwatch',
    countsDown: false,              /* 从 0 累计往上走，没有"到点" */
    freezesRemainingOnPause: false,
    resumesFromRemaining: false,
    supportsTimeAdjust: false,      /* 从 0 累计，不存在「剩余时长」概念（v5.7.6 起直接拒绝） */
    ringFromRemaining: false,       /* 进度环恒 0 */
    elapsedIsRemaining: true,       /* remaining 里存的就是「已跑秒数」 */
    settleWord: '正计时'
  },
  flowtime: {
    key: 'flowtime', label: '流式', free: true, clsSuffix: 'free-flowtime',
    countsDown: true,               /* 定长倒计时，到点弹「要不要继续」 */
    freezesRemainingOnPause: true,  /* 暂停要把那一刻的剩余记进 pausedRemaining */
    resumesFromRemaining: true,     /* 继续时用它重设 endAt，不把暂停时长算进去 */
    supportsTimeAdjust: true,
    ringFromRemaining: true,
    elapsedIsRemaining: false,
    settleWord: '流式计时'
  }
};
/** 自由子模式（stopwatch / flowtime）的策略 —— 旧代码里 `freeType === 'flowtime' ? … : …` 的等价取法。
    上下文**已确定是自由模式**时用这个（如 tick 内部）；要组合判定用 timerStrategy()。 */
function strategyOfFreeType(ft) {
  return ft === 'flowtime' ? TIMER_STRATEGIES.flowtime : TIMER_STRATEGIES.stopwatch;
}
/** 当前模式的策略（timerMode + freeType 组合判定；读不到就按番茄钟兜底，与旧默认值一致）。 */
function timerStrategy() {
  if (timerMode === 'pomodoro') return TIMER_STRATEGIES.pomodoro;
  return strategyOfFreeType(timerState && timerState.freeType);
}
/** 「是不是自由专注（正计时/流式）」—— 取代散落的 `timerMode !== 'pomodoro'`。 */
function isFreeMode() {
  return timerMode !== 'pomodoro';
}
/* 当前"开着"的实际时段属于哪个任务 —— 收段时不能信 timerState.linkedTodoId：
   打断/休息/重置都可能先把 mode 与 linkedTodoId 清掉，那样这一段就永远开着，
   网格里会画出一条一直长到现在的假色块。谁开的段，由它自己记着。 */
let _tbOpenSegTodoId = null;
/* ★ 收段用的「已知真实结束时刻」：自然到点时由 onTimerComplete 塞进来。
   为什么不能靠 closeTodoActualSeg 自己取 Date.now()：tick 会被后台/锁屏节流 ——
   5:18 开始、5:43 到点，人 6:01 才回到 App，tick 那一刻才触发 onTimerComplete，
   于是记录按 endAt 写 5:43（对），段落却按"现在"收到 6:01（错）：
   计划卡「✅ 5:18~6:01」、日程色块撑成 43 分钟，而日志卡写着 25 分钟 —— 三个页面各说一套。
   谁开的段谁记着，哪一刻真的结束也由知道的那一刻传进来。 */
let _tbSegEndAt = 0;
let _lastSnapshotAt = 0; /* 上次快照落盘时间戳（tick 内 15s 节流重写快照用） */
let _dotLastDeg = 0;     /* 小圆点上一帧角度（度）。用于判断该平滑过渡还是瞬间归位——
                            只有正常 +6°/秒 才过渡；重开会话/后台跳变一律瞬间归位，免长弧倒扫。 */
function toggleFreeMode() {
  /* 专注进行中不允许切到自由专注（避免误触丢番茄） */
  if (timerMode === 'pomodoro' && timerState && timerState.mode === 'focus' && timerState.running) {
    UIFX.toast('⏳ 当前番茄专注进行中，先完成或结束后再切自由专注');
    return;
  }
  switchTimerMode(timerMode === 'pomodoro' ? 'stopwatch' : 'pomodoro');
}
function switchTimerMode(m) {
  if (timerMode === m) return;
  timerMode = m;
  if (timerState.mode === 'focus' && timerState.running) {
    stopTimerLoop();
    releaseWakeLock();
    UIFX.toast('已放弃当前番茄，切换为自由专注');
  }
  resetFreeUI();
  applyTimerModeUI();
  UIFX.syncFlowDurUI();
  updateFreeInfo();
  UIFX.playSound('tap');
}
function applyTimerModeUI() {
  const isFree = isFreeMode();
  const fi = document.getElementById('freeInfo');
  if (fi) fi.style.display = isFree ? 'block' : 'none';
  /* 本轮读数 / 结束本轮：交给 updateRoundStats 按「这一轮有没有东西」决定
     —— 直接在这里写 display 会把空态判断盖掉（它俩都在切模式时跑）。
     自由专注没有「轮」的概念，额外强制藏掉。 */
  UIFX.updateRoundStats();
  if (isFree) {
    const rslF = document.getElementById('roundStatsLine');
    if (rslF) rslF.style.display = 'none';
    const siF = document.getElementById('sessionInfo');
    if (siF) siF.style.display = 'none';
  }
  /* 自由专注也要能填任务名/备注、能记录。
     原先这里把整个 .current-todo-section 藏掉 → 自由专注时没有任何输入口，
     记录里永远只有写死的「自由专注」。现改为只藏番茄专属的部件：
       · 任务难度（选填）—— 它是给番茄定时长的，自由专注有自己的一轮时长
       · 心流时长建议 —— 同上
     ★ **选择计划（下拉）不再隐藏**。原来注释写「自由专注不挂计划任务」，
       可那样一来正计时/流式记的那笔账永远挂不到计划上：日程表画不出实际块，
       计划卡的「已用」也不涨 —— 用户看到的就只是「正计时里选不了任务」。
       下拉只是"这笔账记给谁"，与"用哪种计时"无关，两个模式应该一样。
     任务名称／备注／当前状态照常显示，并在结算弹窗确认后落库。 */
  const tcs = document.querySelector('.current-todo-section');
  if (tcs) tcs.style.display = '';
  const freeHide = ['difficultySection', 'durationSuggestion'];
  freeHide.forEach(function (id) {
    const el = document.getElementById(id);
    if (el) el.style.display = isFree ? 'none' : '';
  });
  const tgs = document.getElementById('timerGhostBox');
  if (tgs) tgs.style.display = isFree ? 'none' : '';
  const trs = document.getElementById('timerRankStrip');
  if (trs) trs.style.display = isFree ? 'none' : '';
  /* 自由专注入口按钮：低调常驻（不依赖设置），自由模式显示「回番茄钟」+ 高亮 */
  const fmb = document.getElementById('freeModeBtn');
  if (fmb) {
    fmb.textContent = isFree ? '🍅 回番茄钟' : '⏱ 自由专注';
    fmb.classList.toggle('on', isFree);
  }
  UIFX.syncFlowDurUI();
  const bStart = document.getElementById('btnStart');
  const bFinish = document.getElementById('btnFinish');
  const bInterrupt = document.getElementById('btnInterrupt');
  if (isFree) {
    bStart.disabled = false;
    bStart.innerHTML = '<span>开始</span><span class="btn-sub">start</span>';
    bStart.onclick = function () {
      toggleFreeTimer();
    };
    bFinish.disabled = true;
    bFinish.innerHTML = '<span>⏹ 停止</span><span class="btn-sub">finish</span>';
    bFinish.onclick = function () {
      finishFreeTimer();
    };
    if (bInterrupt) bInterrupt.style.display = 'none';
    document.getElementById('timerLabel').textContent = '正计时';
    document.getElementById('timerTodo').textContent = '';
    const tpi = document.getElementById('timerPomodoroInfo');
    if (tpi) tpi.textContent = '';
    timerState.remaining = 0;
    timerState.totalDuration = 0;
    timerState.pausedElapsed = 0;
    timerState.pausedRemaining = 0;
    updateTimerDisplay();
  } else {
    if (bInterrupt) bInterrupt.style.display = '';
    bStart.disabled = false;
    bStart.innerHTML = '<span>开始</span><span class="btn-sub">start</span>';
    bStart.onclick = function () {
      toggleTimer();
    };
    bFinish.disabled = true;
    bFinish.innerHTML = '<span>结束番茄</span><span class="btn-sub">finish</span>';
    bFinish.onclick = function () {
      finishPomodoro();
    };
    bInterrupt.disabled = true;
    bInterrupt.innerHTML = '<span>打断</span><span class="btn-sub">break</span>';
    bInterrupt.onclick = interruptPomodoro;
    document.getElementById('timerLabel').textContent = '准备开始';
    document.getElementById('timerTodo').textContent = '';
    const tpi = document.getElementById('timerPomodoroInfo');
    if (tpi) tpi.textContent = '';
    timerState.remaining = appData.settings.workDuration * 60;
    timerState.totalDuration = appData.settings.workDuration * 60;
    updateTimerDisplay();
  }
  /* 计划下拉两个模式都要是最新的：自由专注现在也能选计划（见上方注释） */
  UIFX.refreshTodoSelect();
}
/* 从输入区读「这一轮要绑哪个计划」：下拉里的纯数字才算 todo id（habit_/mustdo_ 前缀不算），
   没选下拉时再按「名字唯一命中未完成计划」兜一次。番茄钟与自由专注共用同一套口径。
   opts.todoId（0.7 · R4）：计划卡「一键开专注」显式传进来的 id —— 见文件末尾
   todoFocusStart 的说明（**不写** select.value，免得一次异常把用户当前选择永久改掉）。 */
function resolveFreeLink(opts) {
  const _o = opts || {};
  const nameEl = document.getElementById('currentTodoInput');
  const name = nameEl && nameEl.value ? nameEl.value.trim() : '';
  const selEl = document.getElementById('currentTodoSelect');
  const raw = selEl && selEl.value ? String(selEl.value) : '';
  let id = /^\d+$/.test(raw) ? parseInt(raw, 10) : null;
  let linked = id ? (appData.todos || []).find(x => idEq(x.id, id)) : null;
  /* 下拉里残留的是已删除计划的 id 时绑不到实体 —— 不能把这个 id 传出去，
     否则后面开实际段会挂到一个不存在的计划上（色块画不出来、日志也归不了档）。 */
  if (id && !linked) id = null;
  if (!id && name) {
    const hits = (appData.todos || []).filter(x => !x.done && String(x.title || '').trim() === name);
    if (hits.length === 1) { id = hits[0].id; linked = hits[0]; }
  }
  /* 显式 id 优先于 DOM 结果：不传 opts 时上面两段一个字节都没变。
     传了但这条计划已经不存在（刚被删）→ 退回上面的结果，绝不绑到空气上。 */
  if (_o.todoId != null && String(_o.todoId) !== '') {
    const _want = parseInt(String(_o.todoId), 10);
    const _hit = Number.isFinite(_want) ? (appData.todos || []).find(x => idEq(x.id, _want)) : null;
    if (_hit) { id = _hit.id; linked = _hit; }
  }
  return { id: linked ? id : null, linked: linked || null, name: name };
}
/* 恢复现场时把会话里的名字/备注回填到输入框：DOM 是重新渲染的，值是空的。
   不回填的话用户会以为自己填的名字丢了，结算时也确实会退化成「正计时 N 分钟」。 */
function refillTimerInputs() {
  const nEl = document.getElementById('currentTodoInput');
  if (nEl && !nEl.value && timerState.taskName && timerState.taskName !== '自由专注') nEl.value = timerState.taskName;
  const oEl = document.getElementById('currentTodoNote');
  if (oEl && !oEl.value && timerState.note) oEl.value = timerState.note;
}
/* 正计时开始/暂停（秒表：暂停累计 pausedElapsed，继续重设 startTime）
   opts（0.7 · R4，全部可省；不传时行为与原先逐字节一致）：
     todoId    —— 显式指定关联计划（计划卡一键开专注），透传给 resolveFreeLink
     freeType  —— 'stopwatch' / 'flowtime'：本次用哪种内核，不写 window._freeType
     minutes   —— 仅 flowtime：本次的分钟数（1–180）。只影响 totalDuration / endAt / 文案，
                  **绝不写 settings.flowDuration**（那是设置页 4 档的用户选择） */
function toggleFreeTimer(opts) {
  const _fo = opts || {};
  if (timerState.mode !== 'free') {
    const _ftWant = (_fo.freeType === 'stopwatch' || _fo.freeType === 'flowtime') ? _fo.freeType : '';
    const ft = _ftWant || (typeof window._freeType !== 'undefined' ? window._freeType : 'stopwatch');
    /* ★ 0.7 修（用户报：「在计划页起的正计时，回主页点暂停、结束都没反应」）：
       计划卡是直连进来的，没经过计时页的模式胶囊，于是 timerMode 一直停在
       'pomodoro' —— applyTimerModeUI 从来没跑过，btnStart / btnFinish 还绑在
       toggleTimer / finishPomodoro 上头。而这两个函数一看 timerState.mode 不是
       'idle' / 'focus' 就直接 return，点下去毫无反应，看着就是"按钮死了"。
       这里先走一次正规的模式切换（它就是胶囊点下去走的那条路：停掉旧番茄、
       重置 UI、把两个按钮重新绑到 toggleFreeTimer / finishFreeTimer），
       再建计时状态。放在建状态之前，是因为它内部的 resetFreeUI 会把 timerState
       打回 idle —— 必须在"造新状态"之前做完，不能事后补。 */
    if (timerMode !== ft) switchTimerMode(ft);
    /* 自由专注也读用户填的任务名／备注／当前状态（与番茄同一套输入区） */
    const _fNoteEl = document.getElementById('currentTodoNote');
    const _fNote = _fNoteEl && _fNoteEl.value ? _fNoteEl.value.trim() : '';
    const _fSe = UIFX.getGridValue('startEnergyPicker');
    const _fSm = UIFX.getGridValue('startMoodPicker');
    /* 关联计划：与番茄钟同一套口径 —— 绑上之后 startTimerLoop 会给它开实际时段，
       结算时记录也带上 todoId/tag/quad，日程表和计划卡的「已用」立刻就能对上。
       opts.todoId 由计划卡传入时直接用它（不读下拉、也不写下拉）。 */
    const _fLink = resolveFreeLink(_fo);
    const _fName = _fLink.name;
    const _fLinked = _fLink.linked;
    const _fSelId = _fLink.id;
    const _fState = {
      taskName: _fLinked ? _fLinked.title : (_fName || '自由专注'),
      note: _fNote,
      startEnergy: _fSe || null,
      startMood: _fSm || null,
      linkedTodoId: _fSelId
    };
    if (strategyOfFreeType(ft).countsDown) {
      /* Flowtime 流式倒计时：时长由玩家自己选（档位=任务难度四档，记住上次选择）。
         opts.minutes 给了就用它（计划卡倒计时 1–180 任意值），否则仍走用户设置里的档位。 */
      const _wantMin = Math.round(Number(_fo.minutes) || 0);
      const base = (_wantMin > 0 ? Math.max(1, Math.min(180, _wantMin)) : UIFX.getFlowDuration());
      const dur = base * 60;
      timerState = createTimerState({
        mode: 'free',
        freeType: 'flowtime',
        running: true,
        remaining: dur,
        totalDuration: dur,
        startTime: Date.now(),
        lastTickTime: Date.now(),
        pausedElapsed: 0,
        pausedRemaining: 0,
        endAt: Date.now() + dur * 1000
      });
      document.getElementById('timerLabel').textContent = '流式 ' + base + ' 分钟（到点可选继续）';
    } else {
      timerState = createTimerState({
        mode: 'free',
        freeType: 'stopwatch',
        running: true,
        remaining: 0,
        totalDuration: 0,
        startTime: Date.now(),
        lastTickTime: Date.now(),
        pausedElapsed: 0,
        pausedRemaining: 0
      });
      document.getElementById('timerLabel').textContent = '正计时中';
    }
    Object.assign(timerState, _fState);
    document.getElementById('timerTodo').textContent = _fState.taskName === '自由专注' ? '' : _fState.taskName;
    /* 选了计划：子任务卡与高亮跟番茄钟一致，边做边勾同样可用 */
    UIFX.renderTimerSubs();
    try { UIFX.applyCurrentTaskHighlight(); } catch (e) { if (window.__silent) window.__silent(e, '01c:toggleFreeTimer'); }
    const bS = document.getElementById('btnStart');
    bS.innerHTML = '<span>⏸ 暂停</span><span class="btn-sub">pause</span>';
    /* 绑定点再钉一次：上面的 switchTimerMode 在 timerMode 本来就等于 ft 时会提前
       return（applyTimerModeUI 也就不跑）。正常情况这里写的是同一对函数，重复绑
       没有副作用；异常情况（绑定被别的分支改过）这就是最后一道保险。 */
    bS.onclick = function () { toggleFreeTimer(); };
    const bF = document.getElementById('btnFinish');
    bF.disabled = false;
    bF.onclick = function () { finishFreeTimer(); };
    /* 与番茄钟一致：一开始就落一次快照。
       不能只靠 15s 心跳 —— 切到后台时 JS 定时器会被冻结、心跳根本不跑，
       自由专注就永远没写进磁盘，页面被回收/重载回来就全没了。 */
    saveTimerSnapshot();
    UIFX.playSound('start'); window.__bottleBubble && window.__bottleBubble.notify({ type: 'start', title: timerState.taskName || '专注' });
    UIFX.showFocusQuote('start');
    startTimerLoop();
    scheduleNextMicroBreak();
    updateTimerDisplay();
    requestWakeLock();
    return;
  }
  if (timerState.running) {
    timerState.running = false;
    /* 累计已专注秒数（stopwatch 和 flowtime 都用 pausedElapsed，结算基于真实时间） */
    timerState.pausedElapsed =
      (timerState.pausedElapsed || 0) + Math.max(0, Math.floor((Date.now() - timerState.startTime) / 1000));
    if (strategyOfFreeType(timerState.freeType).freezesRemainingOnPause) {
      timerState.pausedRemaining = timerState.remaining;
    }
    stopTimerLoop();
    const bS = document.getElementById('btnStart');
    bS.innerHTML = '<span>▶ 继续</span><span class="btn-sub">resume</span>';
    UIFX.playSound('tap');
    /* 暂停状态立刻落盘：否则暂停中刷新会丢（快照只认 running） */
    saveTimerSnapshot();
  } else {
    /* 暂停期间可能改选了别的计划：继续时按新的绑定走。
       旧任务的段在暂停那一刻已由 stopTimerLoop 收口，这里只换会话上的绑定字段，
       恢复后 startTimerLoop 会给新任务开一段 —— 时间归属不会串到旧任务头上。
       只认「下拉里选了具体计划」：下拉为空（比如它对应的 option 被渲染过滤掉了）
       不代表用户想解绑，保持原绑定更安全。 */
    const _rLink = resolveFreeLink();
    const _oldId = timerState.linkedTodoId == null ? '' : String(timerState.linkedTodoId);
    const _newId = _rLink.linked ? String(_rLink.linked.id) : '';
    if (_newId && _newId !== _oldId) {
      timerState.linkedTodoId = _rLink.linked.id;
      timerState.taskName = _rLink.linked.title || '自由专注';
      timerState.tag = _rLink.linked.tag || null;
      timerState.quad = _rLink.linked.quad || null;
      const te = document.getElementById('timerTodo');
      if (te) te.textContent = timerState.taskName === '自由专注' ? '' : timerState.taskName;
      /* 换了计划，子任务卡与高亮跟着换（否则边做边勾的还是旧计划的子任务） */
      UIFX.renderTimerSubs();
      try { UIFX.applyCurrentTaskHighlight(); } catch (e) { if (window.__silent) window.__silent(e, '01c:toggleFreeTimer:relink'); }
    }
    timerState.startTime = Date.now();
    timerState.running = true;
    if (strategyOfFreeType(timerState.freeType).resumesFromRemaining && timerState.pausedRemaining > 0) {
      timerState.endAt = Date.now() + timerState.pausedRemaining * 1000;
    }
    const bS = document.getElementById('btnStart');
    bS.innerHTML = '<span>⏸ 暂停</span><span class="btn-sub">pause</span>';
    UIFX.playSound('start'); window.__bottleBubble && window.__bottleBubble.notify({ type: 'start', title: timerState.taskName || '专注' });
    startTimerLoop();
    resumeMicroSchedule();
    requestWakeLock();
    saveTimerSnapshot();
  }
}
/* 正计时停止并结算 */
function finishFreeTimer() {
  if (timerState.mode !== 'free') return;
  /* 微休息正开着时点「结束」：先正常收掉微休息，别留下悬空的浮层 */
  if (timerState.microActive) skipMicroBreak();
  /* 已用时长一律基于真实累计（pausedElapsed 累计 + 当前段）算，
     不用 totalDuration - remaining：后者会被时长调整带偏。
     ★ 这里原本是 `if (freeType === 'flowtime') { … } else { 同一段 … }` —— 两个分支
     逐字符相同，是历史上两种模式算法统一后留下的死分支（谁也不敢删，因为看不出为什么分开）。
     保留一份，行为逐字节等价。 */
  const secs =
    (timerState.pausedElapsed || 0) +
    (timerState.running ? Math.max(0, Math.floor((Date.now() - timerState.startTime) / 1000)) : 0);
  /* ★ 「我早就结束这段洗漱了、连日志里的记录都删了，它却又跳回计时页说我在计时洗漱」。
     成因：结算弹窗开着时**计时还在跑**（本函数不停表），此刻若页面被系统回收，
     快照里就是一段"活的"计时 —— 重载后 restoreFreeSnapshot 无条件 running，这段就复活了。
     落一个「已点结束、等人选怎么记」的标记：下次进来重弹结算窗，绝不自己接着跑。 */
  try {
    appData.pendingFreeSettle = {
      secs: secs,
      at: Date.now(),
      freeType: timerState.freeType || null,
      taskName: timerState.taskName || '',
      note: timerState.note || '',
      linkedTodoId: timerState.linkedTodoId == null ? null : timerState.linkedTodoId
    };
    saveDataNow();
  } catch (e) { if (window.__silent) window.__silent(e, '01c:finishFreeTimer'); }
  openFreeSettle(secs);
}
let freeSettleSecs = null;
let freeSettleNote = ''; /* 自由专注结算备注预填 */

/* 把这次自由专注计入「自由专注」统计（今日累计/条数/历史，最多留 200 条） */
function bumpFreeStats(secs, taskName) {
  const ff = appData.freeFocus = appData.freeFocus || { today: null, minutes: 0, count: 0, history: [] };
  /* ★ 取「今天」必须用 getTodayStr()（本地时区），与读取端口径一致。
     用 UTC 口径会让凌晨 0–8 点做完的自由专注算进前一天，「今日」恒为 0。 */
  const today = getTodayStr();
  if (ff.today !== today) { ff.today = today; ff.minutes = 0; ff.count = 0; }
  const mins = Math.max(0, Math.round((Number(secs) || 0) / 60));
  ff.minutes = (ff.minutes || 0) + mins;
  ff.count = (ff.count || 0) + 1;
  if (!Array.isArray(ff.history)) ff.history = [];
  ff.history.push({ date: today, minutes: mins, ts: Date.now() , taskName: taskName || ''});
  if (ff.history.length > 200) ff.history = ff.history.slice(-200);
  saveData();
  updateFreeInfo();
}

/* 自由专注结算入口：弹窗，但不定死计时（取消还能继续专注） */
function openFreeSettle(secs) {
  freeSettleSecs = Math.max(0, Math.floor(Number(secs) || 0));
  /* 太短不记：沿用旧规则（<10 秒），否则日志里会冒出「0 分钟」的垃圾条 */
  if (freeSettleSecs < 10) {
    UIFX.toast('太短了，专注 10 秒以上才计入哦');
    resetFreeUI();
    return;
  }
  /* 不足 1 分钟按秒说，别把 45 秒写成「0 分钟」 */
  const _ffDur = (freeSettleSecs < 60) ? (freeSettleSecs + ' 秒') : Math.floor(freeSettleSecs / 60) + ' 分钟';
  /* 备注预填：自由专注没有别的输入机会，先替用户写一句能认出这笔的话（可改） */
  const _ffTni = document.getElementById('currentTodoInput');
  const _ffTno = document.getElementById('currentTodoNote');
  /* ★ 输入框可能已经被清空（页面重载 / 换视图重建 DOM / 锁屏后恢复），
     但用户当时填的名字和备注已经记在会话里 —— 不能因为输入框空了就把标题退回
     「正计时 N 分钟」，那等于用户白填。输入框有值仍以输入框为准（用户可能刚改过）。 */
  const _ffSessName = timerState && timerState.taskName && timerState.taskName !== '自由专注'
    ? String(timerState.taskName).trim() : '';
  const _ffTyped = ((_ffTni && _ffTni.value) || '').trim() || (timerState && !timerState.linkedTodoId ? _ffSessName : '');
  const _ffMemo = ((_ffTno && _ffTno.value) || '').trim()
    || (timerState && timerState.note ? String(timerState.note).trim() : '');
  /* 备注沿用计时页「备注」输入；空则退回「正计时 N 分钟」 */
  freeSettleNote =
    _ffMemo || (strategyOfFreeType(timerState && timerState.freeType).settleWord + ' ' + _ffDur);
  /* 绑了计划时名字以计划为准：输入框里可能还留着上一次的旧名字，
     不能用它去覆盖记录标题（会跟 planTitle 打架，日志里同一条记录两个名字）。 */
  if (timerState && !timerState.linkedTodoId) timerState.taskName = _ffTyped || freeSettleNote;
  timerState.pendingFinish = { source: 'free', secs: freeSettleSecs, at: Date.now(), taskName: _ffTyped || freeSettleNote, note: freeSettleNote };
  /* ★ 正计时不跑番茄倒计时时钟，tick 的 free 分支只更新 remaining，**effectiveSeconds 一直是 0**。
     不在这里对齐，showFinishModal 就会拿 0 去折算：选项写成「完整🍅 ×0.5」、完整🍅 还被
     15 分钟门槛灰掉 —— 用户实测「正计时 45 分钟，只给我记 0.5」，而真按 45 分钟算该是 1.5。
     弹窗里所有折算（选项文字 / 门槛 / 默认选中 / 折算提示）一律以这次的真实时长为口径。 */
  timerState.effectiveSeconds = freeSettleSecs;
  showFinishModal('free');
  tuneFreeSettleModal();
}

/* 按本次真实时长调整弹窗：文案 + 可选项 + 默认选中 */
function tuneFreeSettleModal() {
  const secs = freeSettleSecs || 0;
  const mins = Math.max(1, Math.round(secs / 60));
  const _durText = (secs < 60) ? (secs + ' 秒') : (mins + ' 分钟');
  const $ = (id) => document.getElementById(id);
  const tEl = $('finishModalTitle'); if (tEl) tEl.textContent = '记录这 ' + _durText;
  const info = $('finishInfo'); if (info) info.textContent = '本次自由专注 ' + _durText;
  const wrap = $('finishTypeWrap'); if (wrap) wrap.style.display = '';
  const sel = $('finishType');
  if (!sel) return;
  const allow = { log: true, incomplete: true, half: mins >= 5, full: mins >= 15 };
  for (let i = 0; i < sel.options.length; i++) {
    const o = sel.options[i];
    if (!o.value) continue;
    o.disabled = !allow[o.value];
  }
  const want = (mins >= 25) ? 'full' : ((mins >= 15) ? 'half' : 'log');
  sel.value = allow[want] ? want : 'log';
  /* ★ 选项文字由 showFinishModal 按当时的 effectiveSeconds 写死，本函数只改 disabled/选中，
     以前于是出现「已解禁『完整🍅』、文字却还是 ×0.5」。这里按真实时长重写一遍，
     保证「选什么得多少」和实际落库的 calcPomos(freeSettleSecs, type) 完全一致。 */
  const _f = calcPomos(secs, 'full');
  const optFull = sel.querySelector('option[value="full"]');
  if (optFull) optFull.textContent = '完整🍅 ×' + _f;
  const hint = $('finishTypeHint');
  if (hint) {
    hint.textContent = allow.full ? '按实际时长算：完整🍅 ×' + _f + '，也可选半个 / 未完成 / 仅记录'
      : (allow.half ? '不满一个番茄也能记：可选半个🍅 / 未完成 / 仅记录'
        : '时间较短：可选「未完成」或「仅记录」，不加番茄数');
    /* 文案基线必须无条件重设：此刻 dataset.base 还留着上一个番茄弹窗的话，
       不覆盖就会在「选仅记录 → 再选回来」时把番茄的文案翻出来 */
    hint.dataset.base = hint.textContent;
  }
  if (info) info.dataset.base = info.textContent;
  /* 备注预填（用户改过的内容不动） */
  const noteEl = $('finishNote');
  if (noteEl && !noteEl.value.trim()) noteEl.value = freeSettleNote;
  try { onFinishTypeChange(); } catch (e) { if (window.__silent) window.__silent(e, '01c:finishOnOpen'); }
}

function resetFreeUI() {
  stopTimerLoop();
  releaseWakeLock();
  clearTimerSnapshot(); /* 自由专注收尾：清掉计时快照，免得刷新后又被"复活" */
  /* 待结算标记同理：收尾了就不再欠一次结算 */
  if (appData && appData.pendingFreeSettle) { appData.pendingFreeSettle = null; saveDataNow(); }
  timerState = createTimerState({ mode: 'idle', running: false, remaining: 0, totalDuration: 0 });
  const bS = document.getElementById('btnStart');
  if (bS) {
    bS.disabled = false;
    bS.innerHTML = '<span>开始</span><span class="btn-sub">start</span>';
    bS.onclick = function () {
      toggleFreeTimer();
    };
  }
  const bF = document.getElementById('btnFinish');
  if (bF) {
    bF.disabled = true;
    bF.innerHTML = '<span>⏹ 停止</span><span class="btn-sub">finish</span>';
  }
  const bI = document.getElementById('btnInterrupt');
  if (bI) bI.style.display = 'none';
  const lbl = document.getElementById('timerLabel');
  if (lbl) lbl.textContent = '正计时';
  const td = document.getElementById('timerTodo');
  if (td) td.textContent = '';
  updateTimerDisplay();
}
/* 今日自由专注分钟数显示 */
function updateFreeInfo() {
  const fi = document.getElementById('freeInfo');
  if (!fi) return;
  const ff = appData.freeFocus;
  if (!ff) return;
  const today = getTodayStr();
  const mins = ff.today === today ? ff.minutes || 0 : 0;
  const el = document.getElementById('freeTodayMin');
  if (el) el.textContent = mins;
}
/* 自由专注入口按钮同步（切换模式时调用，恒显示，只切文案与高亮） */
function applyFreeModeBtn() {
  const fmb = document.getElementById('freeModeBtn');
  if (!fmb) return;
  const isFree = isFreeMode();
  fmb.textContent = isFree ? '🍅 回番茄钟' : '⏱ 自由专注';
  fmb.classList.toggle('on', isFree);
}
/* ===== 沉浸式专注入口 =====
   开启沉浸式专注后，点「开始」不再直接计时：无冒险进行中 → 随机抽角色卡全屏展示，
   用户点「进入冒险」才真正开始（startPomodoroCore）；冒险进行中则直接开始下一章。 */
/* [瓶子专注 · 作者 瓶子满天星 · ©2026 · MIT] */
function startPomodoro() {
  if (appData.settings.immersiveFocus) {
    const st = appData.immersiveFocus;
    if (st && !st.active) {
      const script = UIFX.immersivePickRandomScript();
      if (script) {
        UIFX.setPendingImmersiveScript(script);
        UIFX.showImmersiveCard(script);
        return;
      }
    }
  }
  startPomodoroCore();
}
/* ===== 计时持久化：刷新后自动恢复专注倒计时 ===== */
function saveTimerSnapshot() {
  if (typeof timerState === 'undefined') return;
  /* 自由专注（正计时 / 流式）与番茄钟走同一套快照机制，刷新 / 切走再回来能续上。
     暂停中（paused）也要落盘：只存 running 的话，暂停时刷新照样丢。 */
  if (timerState.mode === 'free') {
    const _freeAlive = !!timerState.running || !!timerState.startTime
      || (timerState.pausedElapsed || 0) > 0 || (timerState.pausedRemaining || 0) > 0;
    if (!_freeAlive) return;
    appData.timerSnapshot = {
      mode: 'free',
      savedAt: Date.now(),
      freeType: timerState.freeType,
      endAt: timerState.endAt,
      totalDuration: timerState.totalDuration,
      startTime: timerState.startTime,
      pausedElapsed: timerState.pausedElapsed || 0,
      pausedRemaining: timerState.pausedRemaining || 0,
      paused: !timerState.running,
      remaining: timerState.remaining || 0,
      taskName: timerState.taskName,
      note: timerState.note,
      startEnergy: timerState.startEnergy,
      startMood: timerState.startMood
    };
    saveDataNow();
    return;
  }
  if (timerState.mode !== 'focus') return;
  appData.timerSnapshot = {
    mode: 'focus',
    /* ★ 落盘时刻（P2-3）：focus 快照原来没有时间戳，无法判断"这条是刚写的还是三天前的"。
       关页期间用户回拨系统时钟 → now 变小 → 剩余时间被整体放大，白送专注时长。
       有了 savedAt 就能在恢复时先过陈旧门（见 restoreTimerSnapshot）。 */
    savedAt: Date.now(),
    endAt: timerState.endAt,
    totalDuration: timerState.totalDuration,
    taskName: timerState.taskName,
    note: timerState.note,
    linkedTodoId: timerState.linkedTodoId,
    curSubId: timerState.curSubId,
    startTime: timerState.startTime,
    startEnergy: timerState.startEnergy,
    startMood: timerState.startMood,
    /* ★ 暂停 / 打断态也要落盘，并记下 paused。
       只存 running 的话，恢复时会无条件 running:true —— 暂停被吞掉、计时自己接着跑，
       过点还会自动结算成整颗番茄。 */
    paused: !timerState.running,
    /* ★ 后台暂停的起点也要落盘（P1-5）：bgPause 只停了 tick、running 仍是 true，
       所以 paused 记不出来。进程在后台被杀后重开，靠这个字段把「后台这段时间」补回去，
       否则后台 30 分钟会被当成专注流逝（25 分钟的番茄直接归零自动结算）。 */
    _bgPausedAt: Number(timerState._bgPausedAt) || 0,
    remaining: timerState.remaining || 0,
    pausedRemaining: timerState.pausedRemaining || 0,
    interruptions: timerState.interruptions,
    currentInterruptStart: timerState.currentInterruptStart,
    totalInterruptSeconds: timerState.totalInterruptSeconds,
    effectiveSeconds: timerState.effectiveSeconds,
    check50: timerState.check50,
    check75: timerState.check75,
    last60vibrate: timerState.last60vibrate,
    interruptQuotaExceeded: timerState.interruptQuotaExceeded
  };
  saveDataNow();
}
function clearTimerSnapshot() {
  if (appData.timerSnapshot) {
    appData.timerSnapshot = null;
    saveDataNow();
  }
}
/* ★ 切走（页面被隐藏/卸载）时立刻补落一次快照：
   手机切到别的 App 后 WebView 会冻结 JS 定时器，等不到 15s 心跳，
   此时若进程被回收，磁盘上就是上一次（可能十几秒前）的状态。
   正计时靠 startTime、流式靠 endAt，写一次就够恢复。 */
function saveRunningSnapshotNow() {
  try {
    if (typeof timerState === 'undefined' || !timerState || !timerState.running) return;
    if (timerState.mode !== 'free' && timerState.mode !== 'focus') return;
    saveTimerSnapshot();
  } catch (e) {
    if (window.__silent) window.__silent(e, '01c:snapshot-hidden');
  }
}
document.addEventListener('visibilitychange', function () {
  if (document.hidden) { saveRunningSnapshotNow(); return; }
  /* 回前台立刻对账：隐藏期间 tick 被冻住，已超时的微休息不等下一个 tick 直接静默结算 */
  if (timerState.microActive && _microOverdue()) { settleMicroBreak(); return; }
  /* ★ 0.6.2：隐藏期间**到点该发生的那一次**只有原生知道答案（它有没有替我响）。
     先挂对账锁问一句，回执回来再决定弹不弹；1.5 秒没回执就自己按老规则处理，
     绝不能让锁卡住整条微休息链路。 */
  if (timerState.microNextAt && Date.now() >= timerState.microNextAt) {
    _microReconciling = true;
    try { window.__bottleMicro && window.__bottleMicro.claim(timerState.microNextAt); }
    catch (e) { _microReconciling = false; }
    setTimeout(function () {
      if (_microReconciling) { _microReconciling = false; checkMicroBreak(); }
    }, 1500);
  }
});
window.addEventListener('pagehide', saveRunningSnapshotNow);
/* 恢复未结算的完成弹窗（Bug4）：页面重开后补弹，确认后番茄与冒险结算不丢 */
function restorePendingFinish() {
  const pf = appData.pendingFinish;
  if (!pf) return;
  /* ★ 这里**不能**把 pendingFinish 清掉。旧写法先清空+落盘、再弹结算窗 →
     弹窗弹出后如果又被杀掉（后台回收、用户随手划掉），这颗番茄就彻底没了：
     快照早在完成时就清了、待结算也刚被清、记录还没写 —— 与「防关页丢番茄」的本意正好相反。
     结清的责任交给真正结束这个流程的地方：confirmFinish（用户选了类型）负责清；
     closeFinishModal 对自然完成是拒绝关闭的，所以它不会误清。
     代价只是「没结算就再打开」会再弹一次窗 —— 正是想要的行为。 */
  if (timerState.mode === 'focus' && timerState.running) return;
  timerState.mode = 'focus';
  timerState.running = false;
  timerState.remaining = 0;
  timerState.endAt = 0;
  timerState.totalDuration = pf.totalDuration || POMO_DEFAULT_MINUTES * 60;
  timerState.effectiveSeconds = pf.effectiveSeconds || timerState.totalDuration;
  timerState.taskName = pf.taskName || '';
  timerState.note = pf.note || '';
  timerState.linkedTodoId = pf.linkedTodoId || null;
  timerState.curSubId = pf.curSubId || null;
  timerState.startTime = pf.startTime || Date.now();
  /* ★ 自然完成的结束时刻随待结算一起回来了：此时 timerState.endAt 已被清零，
     结算落库要靠它，否则记录又被拉长到「这次打开 App 的时刻」。 */
  timerState.finishEndedAt = Number(pf.endedAt) || 0;
  timerState.startEnergy = pf.startEnergy || null;
  timerState.startMood = pf.startMood || null;
  timerState.interruptQuotaExceeded = !!pf.interruptQuotaExceeded;
  showFinishModal('natural');
}