/*
 * 函数索引（TOC）：restorePendingFreeSettle/dropStaleFreeSnapshot/restoreFreeSnapshot/restorePausedFocusSnapshot/continueInterruptedFocus/islandPause/restoreTimerSnapshot/startPomodoroCore/startTimerLoop/triggerMidCheck/stopTimerLoop
 */
// @layer: L1
/* ============================================================
 * engine_timer_lifecycle.js · 由 engine_timer.js 第 745–1441 行连续段拆出（纯移动，不改逻辑）
 * 职责：快照恢复 / 番茄主循环 startPomodoroCore / 计时循环与校准 / 防熄屏
 * ============================================================ */
/* 恢复自由专注快照：正计时把「关闭期间又过去的时间」补回 startTime，
   让 tick 的累计公式自然续上；流式按绝对 endAt 续上；
   关闭期间已到点则停在原地，弹回结算弹窗让用户自己选怎么记这一笔。 */
/* ===== 自由专注快照的两道门（见 restoreFreeSnapshot 开头的说明） ===== */
/* 8 小时：正常的自由专注再长也长不过这个数；超过就是"App 被回收 / 人早就走了"的断头会话。
   故意取宽：宁可让用户偶尔手动点一下结束，也不要在真的连续专注时把人家丢掉。 */
const FREE_SNAP_STALE_MS = 8 * 3600 * 1000;

/* 门①：上次已经点过「结束」，只是没来得及选「怎么记」→ 恢复成待结算弹窗，不自己跑。 */
function restorePendingFreeSettle(snap, now) {
  const pf = appData && appData.pendingFreeSettle;
  if (!pf || !(Number(pf.secs) > 0)) return false;
  if (now - (Number(pf.at) || 0) > FREE_SNAP_STALE_MS) {
    appData.pendingFreeSettle = null;
    try { saveDataNow(); } catch (e) { if (window.__silent) window.__silent(e, '01c:pfSettleExpire'); }
    return false;
  }
  timerMode = 'free';
  applyTimerModeUI();
  const _st = strategyOfFreeType(pf.freeType || (snap && snap.freeType));
  appData.timerSnapshot = null; /* 待结算态不该再带着"在跑"的快照 */
  Object.assign(timerState, {
    mode: 'free',
    freeType: _st.key,
    running: false,
    endAt: 0,
    startTime: 0,
    remaining: 0,
    totalDuration: 0,
    pausedElapsed: Number(pf.secs) || 0,
    pausedRemaining: 0,
    taskName: pf.taskName || (snap && snap.taskName) || '',
    note: pf.note || (snap && snap.note) || '',
    linkedTodoId: pf.linkedTodoId == null ? null : pf.linkedTodoId
  });
  window._freeType = _st.key;
  try { UIFX.syncFreeTypeUI(); } catch (e) { if (window.__silent) window.__silent(e, '01c:pfSettleUI'); }
  const bS = document.getElementById('btnStart');
  if (bS) { bS.disabled = true; }
  const bF = document.getElementById('btnFinish');
  if (bF) {
    bF.disabled = false;
    bF.innerHTML = '<span>⏹ 结束</span><span class="btn-sub">finish</span>';
    bF.onclick = function () { finishFreeTimer(); };
  }
  updateTimerDisplay();
  UIFX.toast('⏱️ 上次的自由专注已经结束，请选择怎么记这一笔');
  openFreeSettle(Number(pf.secs) || 0);
  return true;
}

/* 门②：快照太久远 = 断头会话。丢掉，并按快照时刻把那段实际计时收掉
   （不收的话日程表上那条会一直显示"进行中"，越长越长）。 */
function dropStaleFreeSnapshot(snap) {
  const _tid = snap && snap.linkedTodoId;
  const _endAt = Number(snap && (snap.savedAt || snap.startTime)) || Date.now();
  appData.timerSnapshot = null;
  appData.pendingFreeSettle = null;
  try {
    if (_tid != null && typeof closeTodoActualSeg === 'function') closeTodoActualSeg(_tid, _endAt);
  } catch (e) { if (window.__silent) window.__silent(e, '01c:dropStaleFreeSnapshot'); }
  try { saveDataNow(); } catch (e) { if (window.__silent) window.__silent(e, '01c:dropStaleFreeSnapshot2'); }
  timerMode = 'free';
  applyTimerModeUI();
  try { resetFreeUI(); } catch (e) { if (window.__silent) window.__silent(e, '01c:dropStaleFreeSnapshot3'); }
  UIFX.toast('⏱️ 上次有一段自由专注没正常结束，这次不接着算');
}

function restoreFreeSnapshot(snap, now) {
  /* ===== 两个有效性门 =====
     需求：「我选着选择计划，突然就变成计时界面，说我在计时洗漱 —— 可我早就结束了、
     还在日志里把那条记录删了，数据像回滚了一样」。
     自由专注（正计时）的恢复是**无条件 running**：只要快照还在，一段早就结束的计时就会被重新拉起来，
     日程表上那条实际段也跟着"进行中"地继续长。所以进来先过两道门：
       ① 用户已经点过「结束」（pendingFreeSettle）→ 恢复成待结算，重弹结算窗，不自己跑；
       ② 快照太旧（> FREE_SNAP_STALE_MS）→ 断头会话，丢弃并把那段实际计时按快照时刻收掉。 */
  if (restorePendingFreeSettle(snap, now)) return;
  const _age = now - (Number(snap.savedAt) || Number(snap.startTime) || 0);
  if (_age > FREE_SNAP_STALE_MS) { dropStaleFreeSnapshot(snap); return; }
  /* ★ 恢复时 timerMode 必须一起还原：只还原 timerState 的话，
     刷新 / 重开后 timerMode 仍是默认 'pomodoro' —— 界面按番茄钟画、
     开始按钮接的也是番茄钟的 toggleTimer，点「暂停」没反应。 */
  timerMode = 'free';
  applyTimerModeUI();
  /* 恢复现场同样「按模式取策略」：流式按绝对 endAt 续、把剩余冻进 pausedRemaining；
     正计时只续已跑秒数。isFlow 保留为语义别名，真源是策略表。 */
  const _rStrat = strategyOfFreeType(snap.freeType);
  const isFlow = _rStrat.key === 'flowtime';
  /* ★ 暂停中恢复：只还原成「暂停」，不替用户跑起来。
     正计时剩余 = 已跑秒数（暂停期间没在跑）；流式用暂停那一刻的剩余。 */
  if (snap.paused) {
    const left = isFlow ? snap.pausedRemaining || snap.remaining || 0 : snap.remaining || 0;
    Object.assign(timerState, {
      mode: 'free',
      freeType: _rStrat.key,
      running: false,
      endAt: 0,
      remaining: left,
      totalDuration: snap.totalDuration || 0,
      startTime: snap.startTime || now,
      pausedElapsed: snap.pausedElapsed || 0,
      pausedRemaining: _rStrat.freezesRemainingOnPause ? left : snap.pausedRemaining || 0,
      taskName: snap.taskName || '',
      note: snap.note || '',
    });
    window._freeType = _rStrat.key;
    UIFX.syncFreeTypeUI();
    const bS = document.getElementById('btnStart');
    if (bS) {
      bS.disabled = false;
      bS.innerHTML = '<span>▶ 继续</span><span class="btn-sub">resume</span>';
      bS.onclick = function () { toggleFreeTimer(); };
    }
    const bF = document.getElementById('btnFinish');
    if (bF) {
      bF.disabled = false;
      bF.innerHTML = '<span>⏹ 结束</span><span class="btn-sub">finish</span>';
      bF.onclick = function () { finishFreeTimer(); };
    }
    try { updateFreeInfo(); } catch (e) { if (window.__silent) window.__silent(e, '01c:freeInfoRestore'); }
    updateTimerDisplay();
    UIFX.toast('⏸️ 已恢复（上次是暂停中，点「继续」接着走）', true);
    return;
  }
  if (isFlow && snap.endAt) {
    const leftSec = Math.floor((snap.endAt - now) / 1000);
    if (leftSec <= 0) {
      const done = snap.totalDuration || snap.pausedElapsed || 0;
      Object.assign(timerState, {
        mode: 'free', freeType: 'flowtime', running: false, remaining: 0, endAt: 0,
        totalDuration: snap.totalDuration || 0, startTime: snap.startTime || now,
        pausedElapsed: done, taskName: snap.taskName || '', note: snap.note || '',
        effectiveSeconds: done
      });
      clearTimerSnapshot();
      try { UIFX.showFlowtimeDone(); } catch (e) { if (window.__silent) window.__silent(e, '01c:flowtimeDone'); }
      return;
    }
    Object.assign(timerState, {
      mode: 'free', freeType: 'flowtime', running: true,
      endAt: snap.endAt, remaining: leftSec, totalDuration: snap.totalDuration || 0,
      startTime: snap.startTime || now, pausedElapsed: snap.pausedElapsed || 0,
      taskName: snap.taskName || '', note: snap.note || ''
    });
  } else {
    const gap = Math.max(0, Math.floor((now - (snap.savedAt || now)) / 1000));
    Object.assign(timerState, {
      mode: 'free', freeType: 'stopwatch', running: true, endAt: 0,
      remaining: (snap.remaining || 0) + gap, totalDuration: snap.totalDuration || 0,
      startTime: (snap.startTime || now) - gap, pausedElapsed: snap.pausedElapsed || 0,
      taskName: snap.taskName || '', note: snap.note || ''
    });
  }
  window._freeType = _rStrat.key;
  UIFX.syncFreeTypeUI();
  refillTimerInputs();
  const bS = document.getElementById('btnStart');
  if (bS) { bS.disabled = false; bS.innerHTML = '<span>暂停</span><span class="btn-sub">pause</span>'; }
  const bF = document.getElementById('btnFinish');
  if (bF) {
    bF.disabled = false;
    bF.innerHTML = '<span>⏹ 结束</span><span class="btn-sub">finish</span>';
    bF.onclick = function () { finishFreeTimer(); };
  }
  startTimerLoop();
  /* ★ 0.6.20：恢复快照必须重排微休息。
     快照里**不存** microNextAt（它是个绝对时刻，存了跨重启也没有意义），
     恢复时它恒为 0，而本函数以前不重排 → 整场正计时 `checkMicroBreak` 一进门就
     `if (!timerState.microNextAt) return`，微休息一次都不会响。
     这正好命中「长时间正计时」的真实用法：App 被系统回收 → 重开 → 自动续上 →
     用户以为在计时，其实提示链路已经断了。 */
  scheduleNextMicroBreak();
  try { updateFreeInfo(); } catch (e) { if (window.__silent) window.__silent(e, '01c:freeInfoResume'); }
  updateTimerDisplay();
  requestWakeLock();
  UIFX.toast(isFlow ? '⏱️ 已接着刚才的流式专注' : '⏱️ 已接着刚才的自由专注计时', true);
}

/* ★ 番茄钟「暂停 / 打断」态恢复：与自由专注对称 —— 暂停就是暂停，恢复回来仍要点「继续」才走。
   恢复时若不看 paused、无条件 running:true，暂停就会被吞、计时自己接着跑；
   若关闭期间已过点，还会自动结算成一颗完整番茄。 */
function restorePausedFocusSnapshot(snap, now) {
  const left = Math.max(0, Math.round(snap.pausedRemaining || snap.remaining || 0));
  Object.assign(timerState, snap, {
    running: false,
    remaining: left,
    pausedRemaining: left,
    endAt: 0,
    currentInterruptStart: now, /* 本次暂停从恢复这一刻起算 */
    interval: null,
    microActive: false,
    microStartedAt: 0,
    microNextAt: 0,
    microIv: null,
    calibrateIv: null,
    interruptIv: null,
    breakRemindIv: null
  });
  timerState.mode = 'focus';
  _soundMuteUntil = Date.now() + 3000;
  if (left <= 120) timerState.last60vibrate = true;
  const bS = document.getElementById('btnStart');
  if (bS) {
    bS.disabled = false;
    bS.innerHTML = '<span>▶ 继续</span><span class="btn-sub">resume</span>';
    bS.onclick = continueInterruptedFocus;
  }
  const bF = document.getElementById('btnFinish');
  if (bF) bF.disabled = false;
  const bI = document.getElementById('btnInterrupt');
  if (bI) bI.disabled = true;
  const lbl = document.getElementById('timerLabel');
  if (lbl) lbl.textContent = '已暂停';
  updateTimerDisplay();
  try { saveTimerSnapshot(); } catch (e) { if (window.__silent) window.__silent(e, '01c:restorePausedFocusSnapshot'); }
  UIFX.toast('⏸️ 上次的番茄是中途暂停的，点「继续」接着走（剩 ' + Math.ceil(left / 60) + ' 分钟）');
}

/* 「继续」按钮：从暂停处接着走（暂停时长计入打断，不算专注） */
function continueInterruptedFocus() {
  if (timerState.mode !== 'focus' || timerState.running) return;
  const pausedSec = Math.max(0, Math.floor((Date.now() - (timerState.currentInterruptStart || Date.now())) / 1000));
  if (pausedSec > 0) timerState.totalInterruptSeconds = (timerState.totalInterruptSeconds || 0) + pausedSec;
  timerState.currentInterruptStart = 0;
  const left = Math.max(1, Math.round(timerState.pausedRemaining || timerState.remaining || 0));
  timerState.remaining = left;
  timerState.pausedRemaining = 0;
  timerState.endAt = Date.now() + left * 1000;
  timerState.running = true;
  const bS = document.getElementById('btnStart');
  if (bS) { bS.disabled = true; bS.onclick = toggleTimer; }
  const bI = document.getElementById('btnInterrupt');
  if (bI) { bI.disabled = !!timerState.interruptQuotaExceeded; bI.onclick = interruptPomodoro; }
  const lbl = document.getElementById('timerLabel');
  if (lbl) lbl.textContent = '专注中';
  _soundMuteUntil = Date.now() + 1500;
  startTimerLoop();
  resumeMicroSchedule();
  requestWakeLock();
  updateTimerDisplay();
}

/* ===== 小窗（灵动岛）暂停：复用「暂停 = 打断」的既有口径，但**不弹**打断弹窗 =====
   与 interruptPomodoro 的唯一差别：不开 #interruptModal、也不起打断倒计时轮询。
   其余逐条对齐 —— 把此刻的剩余冻进 pausedRemaining、记下暂停起点。
   起点必须记（currentInterruptStart）：continueInterruptedFocus 会把这段补进
   totalInterruptSeconds，所以「暂停白送专注时长」不会复活。
   返回 true = 真的停住了。 */
function islandPause() {
  if (!timerState || timerState.mode !== 'focus' || !timerState.running) return false;
  timerState.running = false;
  timerState.pausedRemaining = timerState.remaining;
  timerState.currentInterruptStart = Date.now();
  stopTimerLoop();
  releaseWakeLock();
  saveTimerSnapshot();
  const bS = document.getElementById('btnStart');
  if (bS) {
    bS.disabled = false;
    bS.innerHTML = '<span>▶ 继续</span><span class="btn-sub">resume</span>';
    bS.onclick = continueInterruptedFocus;
  }
  const lbl = document.getElementById('timerLabel');
  if (lbl) lbl.textContent = '已暂停';
  updateTimerDisplay();
  return true;
}

function restoreTimerSnapshot() {
  const snap = appData.timerSnapshot;
  if (!snap || !snap.mode) return;
  const now = Date.now();
  /* 自由专注也要活过刷新（原先这里只认番茄钟快照） */
  if (snap.mode === 'free') { restoreFreeSnapshot(snap, now); return; }
  if (snap.mode !== 'focus' || !snap.endAt) return;
  /* ★ 陈旧门（P2-3）：8 小时以上的 focus 快照 = 断头会话（关机过夜、页面被丢弃）。
     此时若按 endAt 结算，会把"根本没在专注的时间"算成番茄；若用户在关页期间回拨了时钟，
     remainSec 还会被放大成几小时。一律不结算、不续跑，清快照回待命。
     （阈值与自由专注的 FREE_SNAP_STALE_MS 共用口径，见 :666。） */
  const _snapSavedAt = Number(snap.savedAt) || 0;
  if (_snapSavedAt > 0 && now - _snapSavedAt > FREE_SNAP_STALE_MS) {
    appData.timerSnapshot = null;
    saveDataNow();
    resetToIdle();
    UIFX.toast('⏱️ 上次的番茄已经很久没动静，这次不接着算');
    return;
  }
  /* ★ 离开时正开着「打断」弹窗（P2-9）：那段时间是打断、不是专注。
     快照里存了 currentInterruptStart，恢复时把这段补进 totalInterruptSeconds，
     并把 endAt 同样后移 —— 否则被杀进程期间墙钟时间会被当成专注流逝。 */
  if (Number(snap.currentInterruptStart) > 0) {
    const _itGap = Math.max(0, Math.floor((now - Number(snap.currentInterruptStart)) / 1000));
    if (_itGap > 0) {
      snap.totalInterruptSeconds = (Number(snap.totalInterruptSeconds) || 0) + _itGap;
      if (snap.endAt) snap.endAt = Number(snap.endAt) + _itGap * 1000;
    }
    snap.currentInterruptStart = 0;
  }
  /* ★ 上次是「打断 / 暂停」中离开的：只还原成暂停，绝不自动续跑、也绝不自动结算 */
  if (snap.paused) { restorePausedFocusSnapshot(snap, now); return; }
  /* ★ 后台暂停跨进程恢复（P1-5）：切后台时 bgPause 只停 tick、running 仍 true，
     进程被杀后重开，这条快照会按「在跑」恢复且 endAt 不加回后台时长 ——
     后台 30 分钟被当成专注流逝，25 分钟的番茄直接归零自动结算，与「后台不计时」相反。
     快照里带了 _bgPausedAt（切后台那一刻），就把这段补回 endAt。
     （同会话返回前台的补偿在 01g 的 visibilitychange 里，那条路不需要这里。） */
  if (Number(snap._bgPausedAt) > 0) {
    const _bgGap = Math.max(0, Math.floor((now - Number(snap._bgPausedAt)) / 1000));
    if (_bgGap > 0) snap.endAt = Number(snap.endAt) + _bgGap * 1000;
    snap._bgPausedAt = 0;
  }
  const remainSec = Math.floor((snap.endAt - now) / 1000);
  if (remainSec <= 0) {
    /* 页面关闭 / 刷新期间番茄已超时 → 按快照自动结算，不丢弃。
       结算规则：按关闭时已完成的「实际有效专注时长」折算番茄数（做满 25 分钟=1🍅、
       做 12 分钟=0.5🍅，见 calcPomos），不虚报时长；
       有效时长不足总时长一半视为未开始，不计入。 */
    try {
      const _total = snap.totalDuration || POMO_DEFAULT_MINUTES * 60;
      const _done = Math.max(0, snap.effectiveSeconds || 0);
      if (_done >= _total * 0.5) {
        Object.assign(timerState, snap, {
          running: false,
          remaining: 0,
          endAt: 0,
          microActive: false,
    microStartedAt: 0,
          microIv: null,
          calibrateIv: null,
          interruptIv: null,
          breakRemindIv: null
        });
        timerState.effectiveSeconds = Math.min(_done, _total);
        timerState.mode = 'focus';
        /* ★ 这条路径同样是「番茄早就到点了，人是后来才回来的」：结束时刻 = 快照里排定的 endAt。
           不传的话记录会写成恢复 App 的时刻（与关页期间补触发同源的那个错）。 */
        timerState.finishEndedAt = Number(snap.endAt) || 0;
        savePomodoroRecord('full');
        UIFX.toast(
          '⏱️ 上次的番茄已自动结算：专注 ' +
            Math.floor(timerState.effectiveSeconds / 60) +
            ' 分钟，+' +
            calcPomos(timerState.effectiveSeconds, 'full') +
            '🍅'
        );
      } else {
        UIFX.toast('⏱️ 上次的番茄专注时间过短，未计入');
        /* ★ 不计入也要把段落收掉：App 被杀时那段是"开着"的，不收回来的话
           它永远显示「进行中」、日程色块一路长到今天，而这次专注其实没有记录。 */
        if (snap.linkedTodoId) closeTodoActualSeg(snap.linkedTodoId, Number(snap.endAt) || 0);
      }
      appData.timerSnapshot = null;
      saveDataNow();
      resetToIdle();
    } catch (e) {
      /* ★ 不许「空吞 + 清快照」（P1-4）。这条是「番茄早到点了、人后来才回来」的自动结算：
         savePomodoroRecord 一旦抛错（结算元素缺失 / 脏数据下 find 异常），
         原实现清掉快照、不写记录、不报错 —— 用户专注了一整颗番茄，数据凭空消失，
         事后连"曾经有过这颗番茄"都查不到。这同时违反「数据不许丢」与「不许空吞」两条规约。

         现在：① 快照原样留着（下次启动还能再结算一次，把可恢复的留着）；
               ② 走 __silent 上报（错误面板能看见）；
               ③ 明确告诉用户"没写进去"，给出可执行的下一步。
         宁可下次启动再弹一次同样的提示，也不把"暂时存不上"变成"永久没有"。 */
      /* 上报与提示放在同一个 try 里：两条都失败也只有一个 catch，
         且块内必须有语句（空 catch 棘轮会记一笔，见 tools/empty_catch_audit.py）。 */
      try {
        if (window.__silent) window.__silent(e, '01c:autoSettle');
        UIFX.toast('⚠️ 上次的番茄自动结算失败，记录没写进去。可到日志页手动补记，或下次打开再试');
      } catch (_e1) {
        console.warn('[autoSettle] 上报/提示失败（数据快照已保留）', _e1);
      }
    }
    return;
  }
  Object.assign(timerState, snap, {
    running: true,
    interval: null,
    pausedRemaining: 0,
    remaining: remainSec,
    microActive: false,
    microStartedAt: 0,
    microNextAt: 0,
    microIv: null,
    calibrateIv: null,
    interruptIv: null,
    breakRemindIv: null
  });
  timerState.mode = 'focus';
  /* 恢复后 3 秒内不响任何提示音（防止刷新/打开页面后突然响） */
  _soundMuteUntil = Date.now() + 3000;
  /* 剩余不足 2 分钟：跳过「快结束」提醒，避免静音窗口一过又突然响 */
  if (remainSec <= 120) timerState.last60vibrate = true;
  const btnS = document.getElementById('btnStart');
  if (btnS) btnS.disabled = true;
  const btnF = document.getElementById('btnFinish');
  if (btnF) btnF.disabled = false;
  const btnI = document.getElementById('btnInterrupt');
  if (btnI) {
    btnI.disabled = !!snap.interruptQuotaExceeded;
    btnI.innerHTML = '<span>打断</span><span class="btn-sub">break</span>';
    btnI.onclick = interruptPomodoro;
  }
  const lbl = document.getElementById('timerLabel');
  if (lbl) lbl.textContent = '专注中';
  const td = document.getElementById('timerTodo');
  if (td) td.textContent = timerState.taskName || '未命名任务';
  /* 快照里没恢复关联计划 → 刷新后子任务卡不显示、结算也记不到那条计划上 */
  timerState.linkedTodoId = (snap.linkedTodoId != null) ? snap.linkedTodoId : null;
  timerState.curSubId = (snap.curSubId != null) ? snap.curSubId : null;
  /* 恢复后立刻重画子任务卡（切走/刷新回来才看得见） */
  UIFX.renderTimerSubs();
  refillTimerInputs();
  startTimerLoop();
  /* 同 restoreFreeSnapshot：番茄恢复也要重排，否则「App 被杀后重开」的那一轮
     从第一秒起就没有微休息（快照不存 microNextAt）。 */
  scheduleNextMicroBreak();
  updateTimerDisplay();
  requestWakeLock();
  UIFX.toast('⏱️ 已恢复上次专注（还剩 ' + Math.max(1, Math.ceil(remainSec / 60)) + ' 分钟）', true);
}
/* 开一轮番茄。
   opts（0.7 · R4，全部可省；不传时与原先逐字节等价）：
     todoId       —— 显式关联计划（计划卡一键开专注）。不给才读下拉 / 名字兜底。
     workDuration —— 显式时长（分钟）。给了就**跳过**心流自适应与轻松模式二次折算：
                     「点一下就开」的时长必须可预期，不能因近 7 天数据变成别的分钟数。 */
function startPomodoroCore(opts) {
  const _po = opts || {};
  /* ★ 0.7 修（与 toggleFreeTimer 那条是**镜像**问题）：
     从计划卡直接开「🍅 番茄」时，timerMode 可能还停在自由专注（stopwatch/flowtime），
     于是计时页穿的是自由专注的皮：打断按钮被藏起来、结束按钮绑在 finishFreeTimer 上。
     番茄一跑起来点「结束番茄」→ finishFreeTimer 第一行 `mode !== 'free'` 直接 return，
     又是一个"按钮点了没反应"。先走一次正规模式切换，把皮和绑定都换回番茄钟。 */
  if (timerMode !== 'pomodoro') switchTimerMode('pomodoro');
  checkBufferReset();
  /* ★ 进入专注时把已经挂着的提醒窗关掉：否则它会整轮遮着计时界面
     （提醒不丢，队列还在，专注结束 remindFocusFlush 会补弹）。 */
  try { UIFX.closeModal('remindModal'); } catch (e) { if (window.__silent) window.__silent(e, '01c:startPomodoroCore'); }
  /* 沉浸式连续性：上一章间隔超过 bufferTime 未继续 → 冒险自动解锁坏结局（普通番茄不受影响） */
  try {
    UIFX.immersiveCheckStale();
  } catch (e) { if (window.__silent) window.__silent(e, '01c:startPomodoroCore'); }
  if (timerState.interruptIv) {
    clearInterval(timerState.interruptIv);
    timerState.interruptIv = null;
  }
  /* 关联计划：选了计划名称就以该计划名为任务名（不再需要手动命名）
     value 可能为 habit_x / mustdo_x 等非 todo 前缀 → 不当作 todo id（不累加任务进度） */
  const selEl = document.getElementById('currentTodoSelect');
  const selRaw = selEl && selEl.value ? String(selEl.value) : '';
  let selId = /^\d+$/.test(selRaw) ? parseInt(selRaw, 10) : null;
  /* 手敲任务名（下拉没选）：若名字与某条未完成计划的标题完全相同且唯一——也认作选中它。
     否则这一路永远不会出现子任务卡，用户会以为子任务卡时有时无。 */
  if (!selId) {
    const _inp = document.getElementById('currentTodoInput');
    const _tn = _inp && _inp.value ? _inp.value.trim() : '';
    if (_tn) {
      const _hits = (appData.todos || []).filter(x => !x.done && String(x.title || '').trim() === _tn);
      if (_hits.length === 1) selId = _hits[0].id;
    }
  }
  /* 显式 id（计划卡一键开专注）压过上面两条：卡片上点的那一条才是指定对象。
     不传 opts 时这里整段不执行，行为与原先一致。 */
  if (_po.todoId != null && String(_po.todoId) !== '') {
    const _want = parseInt(String(_po.todoId), 10);
    const _hit = Number.isFinite(_want) ? (appData.todos || []).find(x => idEq(x.id, _want)) : null;
    if (_hit) selId = _hit.id;
  }
  const linkedTodo = selId ? appData.todos.find(x => idEq(x.id, selId)) : null;
  const note = document.getElementById('currentTodoNote').value.trim();
  let name;
  if (linkedTodo) {
    /* 计时页备注只属于这一次专注：不写回计划备注（detail 只在计划卡「设置」里改） */
    name = linkedTodo.title;
  } else {
    name = document.getElementById('currentTodoInput').value.trim() || '未命名任务';
  }
  const se = UIFX.getGridValue('startEnergyPicker');
  const sm = UIFX.getGridValue('startMoodPicker');
  /* 心流自适应：仅当用户从未手动选过难度档/时长时才用推荐时长接管；手动选过后以用户选择为准（推荐降级为提示条，见 renderDurationSuggestion） */
  let wd;
  let _wdAuto = false;
  /* ★ 显式时长（0.7 · R4 计划卡「番茄」）：给了就照它开，**不**再走下面两段折算。
     理由见函数头：卡上点一下要的就是设置里的那个分钟数，不能被近 7 天数据或关怀模式改掉。
     不传 workDuration 时整段 else 分支与原先逐字节相同。 */
  const _wdWant = Math.round(Number(_po.workDuration) || 0);
  if (_wdWant > 0) {
    wd = _wdWant;
  } else if (appData.settings.adaptiveSuggest && appData.settings.difficultyTouched !== true) {
    /* 心流自适应接管：仅当用户从未手动选过难度档/时长时，本轮按近7天表现推荐 */
    wd = getRecommendedWorkDuration();
    if (wd !== appData.settings.workDuration) _wdAuto = true; /* 与用户设置不同 → 需要明确告知 */
  } else {
    wd = appData.settings.workDuration;
  }
  /* 接管透明化：自动改时长时弹提示说明原因 + 如何固定自己的时长 */
  if (_wdAuto) {
    try {
      UIFX.toast(
        wd < appData.settings.workDuration
          ? '🧭 心流自适应：近7天你打断偏多，本轮先用 ' +
              wd +
              ' 分钟找回状态。想固定时长：点一下表盘下的难度档，或在设置里关掉「自适应建议」'
          : '🧭 状态不错！近7天完成度高，本轮自动用 ' + wd + ' 分钟。想固定时长：点一下难度档即可',
        true
      );
    } catch (e) { if (window.__silent) window.__silent(e, '01c:startPomodoroCore'); }
  }
  /* 轻松模式（关怀）：番茄时长自动减半，最低 10 分钟。
     与 renderDifficultyPicker 共用同一折算函数，UI 档位卡上已显示减半后的实际时长，
     这里再补一条明示 toast，保证「显示 = 实际」不再有歧义。
     ★ 显式时长（_wdWant>0）时不折算：见上方注释。 */
  if (!_wdWant && isEasyModeActive() && wd > 10) {
    const _wdBefore = wd;
    wd = Math.max(10, Math.round(wd / 2));
    if (wd !== _wdBefore) {
      try {
        UIFX.toast('🌙 轻松模式生效：本轮 ' + _wdBefore + ' 分钟 → 实际 ' + wd + ' 分钟', true);
      } catch (e) { if (window.__silent) window.__silent(e, '01c:startPomodoroCore'); }
    }
  }
  /* 疲劳检测：开始前如有认知疲劳信号（中断/未完成偏多）主动提示休息或缩短时长 */
  const _fatigueAdvice = checkFatigueAdvice();
  if (_fatigueAdvice) UIFX.toast(_fatigueAdvice, true);
  timerState = createTimerState({
    mode: 'focus',
    running: true,
    remaining: wd * 60,
    totalDuration: wd * 60,
    startTime: Date.now(),
    lastTickTime: Date.now(),
    endAt: Date.now() + wd * 60 * 1000,
    taskName: name,
    note: note,
    linkedTodoId: selId,
    curSubId: null,
    startEnergy: se || null,
    startMood: sm || null,
    difficulty: getDifficultyByDuration(wd)
  });
  document.getElementById('btnStart').disabled = true;
  document.getElementById('btnFinish').disabled = false;
  document.getElementById('btnInterrupt').disabled = false;
  /* 每次开始番茄都强制把按钮重置为「打断」状态，防止上一轮休息自然结束后按钮残留「跳过休息」导致误操作 */
  document.getElementById('btnInterrupt').innerHTML = '<span>打断</span><span class="btn-sub">break</span>';
  document.getElementById('btnInterrupt').onclick = interruptPomodoro;
  document.getElementById('timerLabel').textContent = '专注中';
  document.getElementById('timerTodo').textContent = name;
  if (timerState.breakRemindIv) {
    clearInterval(timerState.breakRemindIv);
    timerState.breakRemindIv = null;
  }
  startTimerLoop();
  scheduleNextMicroBreak();
  updateTimerDisplay();
  requestWakeLock();
  saveTimerSnapshot();
  stampTodoActualStart(timerState.linkedTodoId); /* 需求⑩：第一次给这个任务开番茄 = 实际开始时间 */
  _lastSnapshotAt = Date.now(); /* 与启动快照同步，避免 tick 立即重复落盘 */
  hideBreakDice();
  UIFX.renderTimerSubs(); /* + 音效：开始专注时"低嘟"音 + 屏幕中央滑入一条短引言（3 秒后淡出） */
  UIFX.playSound('start'); window.__bottleBubble && window.__bottleBubble.notify({ type: 'start', title: timerState.taskName || '专注' });
  UIFX.showFocusQuote('start');
}
function startTimerLoop() {
  /* 幂等守卫——重复调用先清旧句柄，防双 interval 双倍 tick（此前靠人肉先 stop 再 start） */
  stopTimerLoop();
  /* ★ 实际时段（多段）：**所有**"计时跑起来了"的路都汇到这里 —— 新开一轮、
     暂停后继续、打断后恢复、从快照恢复。所以开段的钩子挂在这儿，不用去十几个
     `running = true` 的赋值点各插一遍（那种写法必漏，本项目已栽过三次）。 */
  if ((timerState.mode === 'focus' || timerState.mode === 'free') && timerState.linkedTodoId) {
    openTodoActualSeg(timerState.linkedTodoId);
    _tbOpenSegTodoId = timerState.linkedTodoId;
  }
  /* lastTickTime 原为只写不读的僵尸字段（微休息用的是 microNextAt，与此无关），
     现复用为「上次采样时刻」，供下面的时钟跳变护栏判断。每次启动重置，避免暂停期的陈旧值。 */
  timerState.lastTickTime = Date.now();
  /* 小圆点相位基准也每次启动重置，避免跨会话的陈旧角度触发长弧倒扫。 */
  _dotLastDeg = 0;
  /* 时序核心 · 专注倒计时主基准（endAt 校准；有 clear，__ivGov 无 clear 语义不适用） */
  timerState.interval = setInterval(() => {
    if (!timerState.running || timerState.microActive) return;
    const now = Date.now();
    /* 时钟跳变护栏：系统时间被**往回**改（改表 / NTP 校正）时 endAt 基准失真，
       剩余时间会凭空变多、白送专注时长。正常 tick 间隔永远为正，故只拦往回跳，
       用同一负偏移重新锚定 endAt，剩余时间原样不受影响。
       向前跳无法与「后台被系统节流」区分（Android 挂后台时 tick 会长时间不来），
       不猜——那种情况下的流逝时间本来就是真流逝。 */
    if (timerState.lastTickTime && now - timerState.lastTickTime < -2000) {
      timerState.endAt += now - timerState.lastTickTime;
    }
    timerState.lastTickTime = now;
    timerState.remaining = Math.max(0, Math.floor((timerState.endAt - now) / 1000));
    /* 通知栏倒计时：每秒的 tick 是最自然的刷新点，内部再按 5 秒节流 */
    try { _maybeLiveNotify(); } catch (e) { if (window.__silent) window.__silent(e, '01c:_maybeLiveNotify'); }
    if (timerState.mode === 'free') {
      /* 自由专注：正计时累计 / 流式倒计时 —— 看策略表，别再直接问 freeType */
      if (strategyOfFreeType(timerState.freeType).countsDown) {
        timerState.remaining = Math.max(0, Math.floor((timerState.endAt - Date.now()) / 1000));
        if (timerState.remaining <= 0) {
          timerState.remaining = 0;
          updateTimerDisplay();
          stopTimerLoop();
          releaseWakeLock();
          UIFX.showFlowtimeDone();
          return;
        }
        if (now - _lastSnapshotAt >= 15000) { _lastSnapshotAt = now; saveTimerSnapshot(); }
        updateTimerDisplay();
        /* 自由专注也要能在专注中途弹微休息（原先这两个分支直接 return，
           连 tick 末尾的 checkMicroBreak() 都走不到） */
        checkMicroBreak();
        return;
      }
      /* 正计时：累计已跑秒数，仅显示；结算只在手动停止时（无自动归零） */
      timerState.remaining =
        (timerState.pausedElapsed || 0) + Math.max(0, Math.floor((Date.now() - timerState.startTime) / 1000));
      if (now - _lastSnapshotAt >= 15000) { _lastSnapshotAt = now; saveTimerSnapshot(); }
      updateTimerDisplay();
      checkMicroBreak();
      return;
    }
    if (timerState.mode === 'focus') {
      const elapsed = timerState.totalDuration - timerState.remaining;
      /* tick 中按结算同口径（elapsed - totalInterruptSeconds）实时累计有效时长，并每 15s 重写快照。
         只在启动时保存一次的话 effectiveSeconds 恒为 0，「超时自动按快照结算」就形同虚设。
         15s 粒度下恢复判定误差最多 15 秒，对 ≥50% 计入阈值影响可忽略。 */
      timerState.effectiveSeconds = Math.max(0, elapsed - timerState.totalInterruptSeconds);
      if (now - _lastSnapshotAt >= 15000) {
        _lastSnapshotAt = now;
        saveTimerSnapshot();
      }
      const pct = timerState.totalDuration > 0 ? elapsed / timerState.totalDuration : 0;
      if (!timerState.check50 && pct >= 0.5) {
        timerState.check50 = true;
        triggerMidCheck('还在专注吗？');
      }
      if (!timerState.check75 && pct >= 0.75) {
        timerState.check75 = true;
        triggerMidCheck('保持节奏');
      }
      if (!timerState.last60vibrate && timerState.remaining <= 60 && timerState.remaining > 0) {
        timerState.last60vibrate = true;
        if (appData.settings.nearEndSound !== false) UIFX.playSound('nearEnd');
        if (navigator.vibrate) navigator.vibrate(200);
      }
      /* 沉浸式专注：倒计时进度实时驱动剧情（场景文案切换 + 中途紧急事件） */ if (
        appData.settings.immersiveFocus &&
        UIFX.immersiveIsActive()
      ) {
        UIFX.updateImmersiveScene(pct);
        UIFX.checkImmersiveLiveEvent(pct);
      }
    }
    if (timerState.remaining <= 0) {
      timerState.remaining = 0;
      onTimerComplete();
      return;
    }
    updateTimerDisplay();
    checkMicroBreak();
  }, 1000);
}
/* 专注过半的文字提醒：只改文字，不发声（避免专注中途乱响） */
function triggerMidCheck(text) {
  const label = document.getElementById('timerLabel');
  const old = label.textContent;
  label.textContent = text;
  label.style.color = 'var(--yellow-dark)';
  label.style.fontWeight = '700';
  setTimeout(() => {
    label.textContent = old;
    label.style.color = '';
    label.style.fontWeight = '';
  }, 3000);
}
function stopTimerLoop() {
  /* 计时停了 → 通知栏那条常驻倒计时也一起收掉。
     放在这里而不是各个 finish/pause 分支，理由同上：所有"计时停了"的路都汇到这一个点。 */
  try { _clearLiveNotify(); } catch (e) { if (window.__silent) window.__silent(e, '01c:stopTimerLoop'); }
  /* ★ 实际时段（多段）：**所有**"计时停了"的路都汇到这里 —— 暂停、打断、到点、
     换任务、退出、休息、重置。所以收段的钩子挂在 stopTimerLoop 这一个点上。
     （名单靠 _tbOpenSegTodoId 而不是 timerState.linkedTodoId：见它的定义处。） */
  if (_tbOpenSegTodoId) {
    /* 有「已知真实结束时刻」就按它收（自然到点），否则按此刻（暂停/打断/换任务/退出） */
    closeTodoActualSeg(_tbOpenSegTodoId, _tbSegEndAt || 0);
    _tbSegEndAt = 0;
    _tbOpenSegTodoId = null;
  }
  if (timerState.interval) {
    clearInterval(timerState.interval);
    timerState.interval = null;
  }
  if (timerState.calibrateIv) {
    clearInterval(timerState.calibrateIv);
    timerState.calibrateIv = null;
  }
}