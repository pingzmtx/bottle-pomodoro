/*
 * 函数索引（TOC）：releaseWakeLock/wakeLockActive/updateTimerDisplay/toggleFuzzyTimer/updateFuzzyToggleUI/onTimerComplete/categorizeInterrupt/pickInterrupt/interruptPomodoro/updateInterruptCountdown/resumeFromInterrupt/finishPomodoro（+10 更多）
 */
// @layer: L1
/* ============================================================
 * engine_timer_flow.js · 由 engine_timer.js 第 1442–2150 行连续段拆出（纯移动，不改逻辑）
 * 职责：计时显示与模糊 / 完成结算 / 打断与继续 / 休息切换
 * ============================================================ */
/* 锁屏常亮：番茄运行时保持屏幕不熄灭，结束/暂停时释放 */
async function requestWakeLock() {
  if (!('wakeLock' in navigator)) return;
  try {
    if (_wakeLock) {
      try {
        await _wakeLock.release();
      } catch (e) { if (window.__silent) window.__silent(e, '01c:requestWakeLock'); }
    }
    _wakeLock = await navigator.wakeLock.request('screen');
    _wakeLock.addEventListener('release', () => {
      _wakeLock = null;
    });
  } catch (e) {
    _wakeLock = null;
  }
}
function releaseWakeLock() {
  if (_wakeLock) {
    try {
      _wakeLock.release();
    } catch (e) { if (window.__silent) window.__silent(e, '01c:releaseWakeLock'); }
  }
  _wakeLock = null;
}
/* 对外只读查询：常亮策略的持有方（增强层）靠它判断要不要再补一次请求，
   不必去读本模块的私有变量 —— 私有状态只在这里读写。 */
function wakeLockActive() { return !!_wakeLock; }
function updateTimerDisplay() {
  if (
    isNaN(timerState.remaining) ||
    timerState.remaining === null ||
    timerState.remaining === undefined ||
    timerState.remaining < 0
  ) {
    const wd =
      appData.settings &&
      appData.settings.workDuration &&
      !isNaN(appData.settings.workDuration) &&
      appData.settings.workDuration > 0
        ? appData.settings.workDuration
        : 25;
    timerState.remaining = wd * 60;
    timerState.totalDuration = wd * 60;
  }
  if (isNaN(timerState.totalDuration) || timerState.totalDuration <= 0) {
    timerState.totalDuration = timerState.remaining;
  }
  const m = Math.floor(timerState.remaining / 60);
  const s = timerState.remaining % 60;
  let timeStr;
  if (appData.settings.fuzzyTimer && timerState.mode === 'focus' && timerState.remaining > 60) {
    if (timerState.remaining >= 20 * 60) timeStr = '20多分钟';
    else if (timerState.remaining >= 15 * 60) timeStr = '15分钟多';
    else if (timerState.remaining >= 10 * 60) timeStr = '10分钟多';
    else if (timerState.remaining >= 5 * 60) timeStr = '几分钟';
    else timeStr = '快结束了';
  } else {
    timeStr = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }
  document.getElementById('timerTime').textContent = timeStr;
  /* 进度：只有「有总时长且按剩余推」的模式才画（正计时没有总时长概念 → 恒 0）。
     旧写法是三层嵌套三元（free ? (flowtime ? … : 0) : …），两种模式各写一遍同一个公式；
     现在问一次策略表即可。 */
  const _pStrat =
    timerState.mode === 'free' ? strategyOfFreeType(timerState.freeType) : TIMER_STRATEGIES.pomodoro;
  const pct =
    _pStrat.ringFromRemaining && timerState.totalDuration > 0
      ? (1 - timerState.remaining / timerState.totalDuration) * 100
      : 0;
  document.getElementById('timerProgress').style.transform = 'scaleY(' + pct / 100 + ')';
  /* SVG 进度环：周长 2π×105 ≈ 659.73，offset=周长×(1-进度) */ const _ring = document.getElementById('timerRingFill');
  if (_ring) {
    const _C = 2 * Math.PI * 105;
    if (!_ring.getAttribute('stroke-dasharray')) _ring.style.strokeDasharray = _C;
    const _off = !_pStrat.ringFromRemaining ? 0 : Math.max(0, Math.min(_C, _C * (1 - pct / 100)));
    _ring.style.strokeDashoffset = _off.toFixed(1);
  }
  /* 公转小圆点：相位锁到「已用秒数」，与计时器同源。
     用**已用**而非剩余秒数，正计时 / 倒计时两个方向都会顺时针走。
     ⚠️ 角度**故意不取模**，别改成 `(_elapsed % 60) * 6`：
     CSS 过渡对 rotate() 按**角度数值线性插值** —— 354deg → 0deg 会沿**长弧倒退 354°**，
     看上去就是「转完一圈又倒回正上方再转一圈」。
     正确做法：角度只增不减，每 tick +6°，一分钟正好整圈、下分钟自然接着转。
     角度多大都无所谓（25 分钟才 9000deg，CSS 随便吃）。 */
  const _dotWrap = document.querySelector('.timer-circle-wrap');
  if (_dotWrap) {
    const _elapsed = _pStrat.elapsedIsRemaining
      ? Math.max(0, timerState.remaining)                                   /* 正计时：remaining 即已跑秒数 */
      : Math.max(0, (timerState.totalDuration || 0) - timerState.remaining); /* 倒计时/流式 */
    const _deg = _elapsed * 6;
    const _delta = _deg - _dotLastDeg;
    /* 只有「正常走一秒」（+6°，容差到 12° 防零星补偿）才做平滑过渡；
       其余情况（重开会话归 0、后台挂起后时间跳变）一律**瞬间归位** ——
       否则又是同一条老路：沿长弧倒扫一大圈，看着像故障。 */
    _dotWrap.style.setProperty('--dot-dur', _delta > 0 && _delta <= 12 ? '.95s' : '0s');
    _dotWrap.style.setProperty('--dot-rot', _deg.toFixed(1) + 'deg');
    _dotLastDeg = _deg;
  }
  /* 表盘模式类：控制环颜色/呼吸 */ const _tc = document.getElementById('timerCircle');
  if (_tc) {
    const _cls = [
      'mode-break',
      'mode-long',
      'mode-free',
      'free-flowtime',
      'free-stopwatch',
      'is-running',
      'is-paused',
      'is-idle'
    ];
    _cls.forEach(function (c) {
      _tc.classList.remove(c);
    });
    const _modeClass =
      timerState.mode === 'short'
        ? 'mode-break'
        : timerState.mode === 'long'
          ? 'mode-long'
          : timerState.mode === 'free'
            ? 'mode-free'
            : '';
    if (_modeClass) _tc.classList.add(_modeClass);
    if (timerState.mode === 'free') _tc.classList.add(strategyOfFreeType(timerState.freeType).clsSuffix);
    _tc.classList.add(timerState.running ? 'is-running' : 'is-paused');
    if (timerState.mode === 'idle') _tc.classList.add('is-idle');
    _tc._modeClasses = true;
  }
  /* ===== 数字/圆环刷新后【同帧】通知滴答钩子。
   * 02 模块注册 window.__onTimerFrame；滴答与秒数显示同源触发，
   * 根治此前"滴答声与走秒错位/卡一会响一下"（双 1s interval 相位不齐所致）。 */
  if (typeof window.__onTimerFrame === 'function') {
    try {
      window.__onTimerFrame(timerState);
    } catch (e) { if (window.__silent) window.__silent(e, '01c-onTimerFrame'); }
  }
}
function toggleFuzzyTimer() {
  appData.settings.fuzzyTimer = !appData.settings.fuzzyTimer;
  saveData();
  updateFuzzyToggleUI();
  updateTimerDisplay();
}
function updateFuzzyToggleUI() {
  const el = document.getElementById('fuzzyToggle');
  if (el) el.classList.toggle('active', appData.settings.fuzzyTimer);
}
function onTimerComplete() {
  /* ★ 自然完成的「结束时刻」= 倒计时归零那一刻（= 排定的 timerState.endAt），
     **不是**用户点「结算」那一刻。它下面几行就会被清零，所以先抓住。
     用户完全可能在番茄完成后几十分钟才回来结算（关页 / 后台回收 / 就是忘了点），
     旧写法在落库时用 Date.now() 当 endTime，记录被拉成「开始 → 结算时刻」：
     日志卡的组头与组时长自相矛盾、日程网格色块一路撑到结算时刻（实测差 1h32m）。
     注意 endAt 在暂停/恢复时会被重算成绝对时刻，所以它跨冻结依然准确。 */
  const _naturalEndAt = Number(timerState.endAt) || Date.now();
  /* ★ 顺带把「收段的时刻」也钉在归零那一刻：stopTimerLoop 里收段用的是 Date.now()，
     而 tick 可能被后台节流几十分钟才跑起来 —— 那段时间会白白算进这一段。 */
  _tbSegEndAt = _naturalEndAt;
  stopTimerLoop();
  releaseWakeLock();
  timerState.running = false;
  timerState.remaining = 0;
  timerState.endAt = 0;
  let im = document.getElementById('immersionMode');
  if (im && im.classList.contains('show')) {
    im.classList.remove('show');
    UIFX.clearImmersionTimer();
  }
  updateTimerDisplay();
  if (timerState.mode === 'focus') {
    // 仅在专注结束时响，休息结束走下面的 breakEnd，避免两种声音叠在一起
    UIFX.playSound('focusEnd'); window.__bottleBubble && window.__bottleBubble.notify({ type: 'finish' });
    UIFX.showFocusQuote('finish');
    if (navigator.vibrate) navigator.vibrate(200);
    notify('番茄结束', '专注时间到！', { kind: 'pomo-end', sticky: true });
    timerState.effectiveSeconds = timerState.totalDuration;
    clearTimerSnapshot();
    /* 自然完成的番茄持久化「待结算」：关页面/后台回收后回来可恢复结算窗，记录不丢（Bug4） */
    appData.pendingFinish = {
      mode: 'natural',
      effectiveSeconds: timerState.effectiveSeconds,
      totalDuration: timerState.totalDuration,
      taskName: timerState.taskName || '',
      note: timerState.note || '',
      linkedTodoId: timerState.linkedTodoId || null,
      curSubId: timerState.curSubId || null,
      startTime: timerState.startTime || Date.now(),
      /* ★ 归零那一刻（见函数头）：结算时用它当记录的 endTime，而不是结算时刻 */
      endedAt: _naturalEndAt,
      startEnergy: timerState.startEnergy || null,
      startMood: timerState.startMood || null,
      interruptQuotaExceeded: !!timerState.interruptQuotaExceeded
    };
    saveDataNow();
    showFinishModal('natural');
  } else {
    UIFX.playSound('breakEnd'); window.__bottleBubble && window.__bottleBubble.notify({ type: 'breakEnd' });
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    notify('休息结束', '该继续专注了！', { kind: 'break-end', sticky: true });
    UIFX.hideImmersiveTransition(); /* 沉浸式专注：休息结束收起章节过渡页与环境音 */
    hideBreakDice();
    UIFX.showBreakEndRitual(); /* 峰终定律·结束仪式：温和提示音 + 鼓励语，带着正面情绪进入下一个番茄 */
    stopTimerLoop();
    timerState.running = false;
    timerState.mode = 'idle';
    /* 按钮/表盘按**当前计时模式**复位（free 下是 00:00「正计时」、番茄钟下是 25:00「准备开始」）。
       这里原来手写的是番茄钟那一套：自由专注结算后进的休息结束后，表盘停在休息剩余、
       按钮却仍是上一轮的接法 —— 与 resetToIdle 同源的漏配对，交给同一个出口画。 */
    applyTimerModeUI();
    /* 休息结束的提示文案最后盖上去（两种模式都要说"该继续了"） */
    document.getElementById('timerLabel').textContent = '⏰ 休息结束，该继续了！';
    if (timerState.breakRemindIv) clearInterval(timerState.breakRemindIv);
    // 休息结束后提示一次，之后只在用户切回页面时再提示，不再每30秒轮播打扰
    UIFX.toast('⏰ 休息结束啦，回来继续吧！');
    timerState.breakRemindShown = false;
    /* 受控轮询 · 休息结束提示（自带 document.hidden 守卫；有 clear） */
    timerState.breakRemindIv = setInterval(() => {
      if (document.hidden) {
        timerState.breakRemindShown = false;
      } else if (!timerState.breakRemindShown) {
        timerState.breakRemindShown = true;
        UIFX.toast('⏰ 休息结束啦，回来继续吧！');
      }
    }, 15000);
  }
}
/* 打断原因分类（分析时按类归并，避免「其他」霸榜） */
const INTERRUPT_CATEGORIES = [
  {
    key: 'phone',
    label: '📱 刷手机',
    keys: ['刷手机', '看手机', '手机', '刷', '抖音', '短视频', '微博', '小红书', '淘宝', '视频', '游戏', '小说']
  },
  {
    key: 'msg',
    label: '💬 回消息',
    keys: ['回消息', '消息', '微信', 'qq', '信息', '回复', '回信', '电话', '来电', '接电话', '邮件']
  },
  {
    key: 'people',
    label: '👥 别人找我',
    keys: [
      '别人找我',
      '别人',
      '找我',
      '同事',
      '老板',
      '家人',
      '妈妈',
      '爸爸',
      '老婆',
      '老公',
      '孩子',
      '客户',
      '领导',
      '同学'
    ]
  },
  { key: 'notice', label: '🔔 通知打扰', keys: ['通知', '提醒', '弹窗', '推送', '铃声', '叮'] },
  { key: 'toilet', label: '🚽 上厕所', keys: ['上厕所', '厕所', '洗手间', '尿急', '小便', '大便', '拉', '尿'] },
  { key: 'drink', label: '💧 喝水', keys: ['喝水', '倒水', '水杯', '口渴'] },
  { key: 'food', label: '🍚 吃东西', keys: ['吃东西', '吃', '饭', '零食', '水果', '泡面', '外卖', '下午茶', '点心'] },
  { key: 'distract', label: '💭 走神发呆', keys: ['走神', '发呆', '想', '神游', '分心', '思绪'] },
  { key: 'tired', label: '😴 困了休息', keys: ['困', '累', '睡', '休息', '闭眼', '眯'] },
  { key: 'house', label: '🏠 家务琐事', keys: ['家务', '扫地', '洗碗', '快递', '取快递', '收衣服', '做饭', '晾'] },
  { key: 'work', label: '💼 临时事务', keys: ['工作', '开会', '会议', '处理', '切换', '临时', '急事', '任务', '事务'] }
];
/* 打断原因归类：优先精确匹配已知类别，其次关键词匹配，最后归「其他」 */
function categorizeInterrupt(reason) {
  const r = (reason || '').trim();
  if (!r) return '📝 其他';
  for (let i = 0; i < INTERRUPT_CATEGORIES.length; i++) {
    const c = INTERRUPT_CATEGORIES[i];
    if (r === c.label || r.indexOf(c.label.slice(2)) >= 0) return c.label;
  }
  for (let i = 0; i < INTERRUPT_CATEGORIES.length; i++) {
    const c = INTERRUPT_CATEGORIES[i];
    for (let j = 0; j < c.keys.length; j++) {
      if (r.indexOf(c.keys[j]) >= 0) return c.label;
    }
  }
  return '📝 其他';
}
function pickInterrupt(val) {
  const el = document.getElementById('interruptReason');
  el.value = val;
  if (!val) {
    el.focus();
    UIFX.toast('📝 写一句具体原因，统计时会归入对应分类');
  } else el.focus();
}
function interruptPomodoro() {
  if (timerState.mode !== 'focus' || !timerState.running) return;
  if (timerState.interruptQuotaExceeded) {
    UIFX.toast('打断额度已用完，无法再打断');
    return;
  }
  timerState.running = false;
  timerState.pausedRemaining = timerState.remaining;
  timerState.currentInterruptStart = Date.now();
  document.getElementById('interruptReason').value = '';
  updateInterruptCountdown();
  UIFX.updateImmersiveInterruptHint();
  UIFX.showModal('interruptModal');
  if (timerState.interruptIv) clearInterval(timerState.interruptIv);
  /* 受控轮询 · 打断弹窗倒计时 1s（有 clear） */
  timerState.interruptIv = setInterval(updateInterruptCountdown, 1000);
}
function updateInterruptCountdown() {
  /* ★ DOM 守卫（P2-6）：这是每秒被调一次的轮询函数。弹窗被切走 / 重建期间
     #interruptInfo 可能不存在，原来的 el.textContent 会每秒抛一次 TypeError，
     错误面板被刷屏、后面的样式分支也全跳过。 */
  const el = document.getElementById('interruptInfo');
  if (!el) {
    if (timerState.interruptIv) { clearInterval(timerState.interruptIv); timerState.interruptIv = null; }
    return;
  }
  const tol = Number((appData.settings && appData.settings.interruptTolerance) || 0) * 60;
  const used = timerState.totalInterruptSeconds + Math.floor((Date.now() - timerState.currentInterruptStart) / 1000);
  const remaining = Math.max(0, tol - used);
  const min = Math.floor(remaining / 60);
  const sec = remaining % 60;
  el.textContent = '剩余打断额度：' + min + '分' + sec + '秒';
  if (remaining > 180) {
    el.style.color = '';
    el.style.fontWeight = '';
    el.style.fontSize = '';
  } else if (remaining > 60) {
    el.style.color = 'var(--yellow-dark)';
    el.style.fontWeight = '700';
  } else {
    el.style.color = '#C0392B';
    el.style.fontWeight = '700';
    el.style.fontSize = '15px';
  }
  if (remaining <= 0) {
    if (timerState.interruptIv) {
      clearInterval(timerState.interruptIv);
      timerState.interruptIv = null;
    }
    const reason = document.getElementById('interruptReason').value.trim();
    /* 钳制 duration：超时后只计剩余额度，多出的时间不算打断，避免 effectiveSeconds 异常 */ const remainingQuota =
      Math.max(0, tol - timerState.totalInterruptSeconds);
    const duration = remainingQuota;
    timerState.totalInterruptSeconds += duration;
    timerState.interruptions.push({ reason: reason, duration: duration, startTime: timerState.currentInterruptStart });
    UIFX.closeModal('interruptModal');
    timerState.interruptQuotaExceeded = true;
    document.getElementById('btnInterrupt').disabled = true;
    timerState.endAt = Date.now() + timerState.pausedRemaining * 1000;
    timerState.running = true;
    UIFX.toast('⚠️ 打断额度已用完，无法继续暂停计时');
  }
}
function resumeFromInterrupt() {
  if (timerState.interruptIv) {
    clearInterval(timerState.interruptIv);
    timerState.interruptIv = null;
  }
  const reason = document.getElementById('interruptReason').value.trim();
  const duration = Math.floor((Date.now() - timerState.currentInterruptStart) / 1000);
  timerState.totalInterruptSeconds += duration;
  timerState.interruptions.push({ reason: reason, duration: duration, startTime: timerState.currentInterruptStart });
  UIFX.closeModal('interruptModal');
  const tol = appData.settings.interruptTolerance * 60;
  if (timerState.totalInterruptSeconds > tol) {
    timerState.interruptQuotaExceeded = true;
    document.getElementById('btnInterrupt').disabled = true;
    timerState.endAt = Date.now() + timerState.pausedRemaining * 1000;
    timerState.running = true;
    UIFX.toast('⚠️ 打断额度已用完，无法继续暂停计时');
    return;
  }
  timerState.endAt = Date.now() + timerState.pausedRemaining * 1000;
  timerState.running = true;
  resumeMicroSchedule();
  UIFX.toast('已记录打断，继续加油');
}
function finishPomodoro() {
  if (timerState.mode !== 'focus' || !timerState.running) return;
  /* 微休息正开着时点「结束」：先正常结束微休息（弹窗关闭+结束音照响），避免定时器残留到点突然响 */
  if (timerState.microActive) skipMicroBreak();
  stopTimerLoop();
  releaseWakeLock();
  timerState.running = false;
  timerState.pausedRemaining = timerState.remaining;
  clearTimerSnapshot();
  const elapsed = Math.floor((Date.now() - timerState.startTime) / 1000);
  timerState.effectiveSeconds = Math.max(0, elapsed - timerState.totalInterruptSeconds);
  /* 防负值：打断累计不会超过墙钟时间，仍留兜底 */ showFinishModal('manual');
    try {
      const _sel = document.getElementById('finishType');
      if (_sel && !_sel.value) _sel.value = 'full';
      onFinishTypeChange();
    } catch (e) { if (window.__silent) window.__silent(e, '01c:finishTypeDefault'); }
}
function showFinishModal(source) {
  timerState.finishSource = source;
  document.getElementById('finishNote').value = timerState.note || '';
  document.getElementById('finishType').value = '';
  /* 展示「实际专注 X 分 Y 秒」，不再只给整分（此前 22.5 分钟会被写成「有效专注时长：22 分钟」，
     与设置里的 25 分钟档位看起来对不上，用户误以为计时出错）。这里展示的是**计时结果**，
     与「默认记完整还是半个」（满 25 分钟才默认完整，见本函数末尾的默认选中规则）是两回事。 */
  const _secTotal = Math.max(0, Math.floor(timerState.effectiveSeconds || 0));
  const _em = Math.floor(_secTotal / 60);
  const _es = _secTotal % 60;
  const _planMin = Math.round((timerState.totalDuration || _secTotal) / 60);
  const _lossSec = Math.max(0, (timerState.totalDuration || _secTotal) - _secTotal);
  const _durTxt = _em + ' 分' + _es + ' 秒';
  document.getElementById('finishInfo').textContent =
    '实际专注 ' +
    _durTxt +
    (timerState.finishSource === 'natural'
      ? '（计划 ' + _planMin + ' 分钟，已自然完成）'
      : _lossSec > 0
        ? '（计划 ' + _planMin + ' 分钟，中途被打断约 ' + Math.ceil(_lossSec / 60) + ' 分钟）'
        : '') +
    ' · 按完整番茄折算 ≈ ' +
    calcPomos(timerState.effectiveSeconds, 'full') +
    ' 个🍅（25分钟=1）';
  /* 🍅 按有效专注时长开放选项：完整≥15 分钟可选、半个≥5 分钟可选、未完成始终可选（自评）；
     默认选中规则——**满 25 分钟才默认「完整🍅」，不足 25 分钟一律默认「半个🍅」**，
     想记完整自行选（选了就按 1 个起算）。15 分钟档这类短时段跑不到 25 分钟，不该被默认当完整番茄。 */
  const sel = document.getElementById('finishType');
  const optFull = sel.querySelector('option[value="full"]');
  const optHalf = sel.querySelector('option[value="half"]');
  const optInc = sel.querySelector('option[value="incomplete"]');
  const optLog = sel.querySelector('option[value="log"]');
  const sec = timerState.effectiveSeconds || 0;
  const quotaExceeded = !!timerState.interruptQuotaExceeded;
  const hint = document.getElementById('finishTypeHint');
  const wrap = document.getElementById('finishTypeWrap');
  const showWrap = function (show) {
    if (wrap) wrap.style.display = show ? '' : 'none';
  };
  /* 选项文本显示实际收益 */
  const _f = calcPomos(sec, 'full');
  optFull.textContent = '完整🍅 ×' + _f;
  optHalf.textContent = '半个🍅 ×0.5';
  optInc.textContent = '未完成 ×0';
  /* 「仅记录」任何时候都能选：它压根不是番茄，没有时长门槛 */
  if (optLog) optLog.textContent = '仅记录（只记时间，不算番茄）';
  optFull.disabled = sec < MIN_FULL_MINUTES * 60;
  optHalf.disabled = sec < 5 * 60;
  optInc.disabled = false;
  if (optLog) optLog.disabled = false;
  const onlyOne = optFull.disabled && optHalf.disabled && !quotaExceeded;
  if (quotaExceeded) {
    sel.value = 'half';
    showWrap(true);
    hint.textContent =
      '⚠️ 本次打断较多，建议「半个🍅」或「未完成」（不强制）；完整🍅仍可选，按实际专注折算 ' + _f + ' 个';
  } else if (sec >= POMO_BASE_SECONDS) {
    sel.value = 'full';
    showWrap(true);
    hint.textContent = '专注满 25 分钟，默认「完整🍅 ×' + _f + '」；也可自评半个或未完成';
  } else if (sec >= MIN_FULL_MINUTES * 60) {
    /* 不足 25 分钟：默认「半个🍅」，完整🍅自选 */
    sel.value = 'half';
    showWrap(true);
    hint.textContent =
      '专注不足 25 分钟，默认「半个🍅 ×0.5」；想记「完整🍅」（' + _f + ' 个）可自行选择';
  } else if (sec >= 5 * 60) {
    sel.value = 'half';
    showWrap(true);
    hint.textContent = '专注不足 15 分钟，默认「半个🍅」；未完成也可自评';
  } else {
    /* 不足 5 分钟：默认「未完成」，但**不再把类型选择器整个藏掉** ——
       只做了 3 分钟就去配眼镜、单纯想记下这段时间的情况，本来就要选「仅记录」；
       藏起来只剩默认值，等于逼用户把它记成一次失败的专注。
       完整/半个仍受时长门槛限制（灰掉），可选的只有「未完成」和「仅记录」。 */
    sel.value = 'incomplete';
    showWrap(true);
    hint.textContent = '专注不足 5 分钟，默认按「未完成」；只想记下这段时间，可选「仅记录」';
  }
  UIFX.renderGridPicker('finishEnergyPicker', timerState.startEnergy, 'green');
  UIFX.renderGridPicker('finishMoodPicker', timerState.startMood, 'yellow');
  /* 每次开窗都从「没动过」开始：上次结算补勾的标记不能漏给下一次
     （漏了就会让下一次记录的 planSubs 全部不截断，把更晚完成的步骤也算进去）。 */
  timerState.settleSubsEdited = false;
  try {
    if (typeof renderFinishSubs === 'function') UIFX.renderFinishSubs();
  } catch (e) { if (window.__silent) window.__silent(e, '01c:renderFinishSubs'); }
  /* 把默认提示记下来：选「仅记录」时换成大白话，选回来要能还原 */
  if (hint) hint.dataset.base = hint.textContent;
  const _fi = document.getElementById('finishInfo');
  if (_fi) _fi.dataset.base = _fi.textContent;
  UIFX.showModal('finishModal');
}
/* 结算类型切换：「仅记录」要把「折算 N 个🍅」这类话换成实话，
   否则界面上会出现「选了仅记录、却写着折算 1 个🍅」的自相矛盾 */
function onFinishTypeChange() {
  const sel = document.getElementById('finishType');
  if (!sel) return;
  const isLog = sel.value === 'log';
  const hint = document.getElementById('finishTypeHint');
  if (hint) {
    if (hint.dataset.base === undefined) hint.dataset.base = hint.textContent;
    hint.textContent = isLog
      ? '仅记录：只把这段时间记进日志（不算番茄、不影响专注效率、不发金币）'
      : hint.dataset.base;
  }
  const info = document.getElementById('finishInfo');
  if (info) {
    if (info.dataset.base === undefined) info.dataset.base = info.textContent;
    if (isLog) {
      /* 自由专注不走番茄时钟：effectiveSeconds 是 0，取本次真实结算时长，否则弹窗写着「0 分钟」 */
      const _logSecs = (timerState.finishSource === 'free' && freeSettleSecs)
        ? freeSettleSecs : (timerState.effectiveSeconds || 0);
      info.textContent =
        '实际时长 ' + ((_logSecs < 60) ? (_logSecs + ' 秒') : (Math.floor(_logSecs / 60) + ' 分钟'))
        + ' · 本条不计入番茄与专注效率';
    } else if (info.dataset.base !== undefined) {
      info.textContent = info.dataset.base;
    }
  }
}
function closeFinishModal() {
  /* 自由专注：取消 = 不记这笔，专注继续 */
  if (timerState.finishSource === 'free') {
    UIFX.closeModal('finishModal');
    timerState.pendingFinish = null;
    freeSettleSecs = null;
    /* 取消 = 这笔不落库，专注继续 → 「已点结束」的标记也要撤掉 */
    appData.pendingFreeSettle = null;
    saveDataNow();
    UIFX.toast('⏱️ 已取消，专注继续');
    return;
  }
  /* 自然完成（倒计时走完）：番茄已完成，点取消/点外面都不允许丢弃 → 强制完成结算 */
  if (timerState.finishSource === 'natural') {
    UIFX.toast('🍅 番茄已完成，请选择类型完成结算', true);
    return;
  }
  UIFX.closeModal('finishModal');
  appData.pendingFinish = null;
  saveDataNow();
  /* 手动点「结束」后取消 → 回到专注继续计时，不丢进度（自然完成没有取消的意义） */
  if (timerState.mode === 'focus' && timerState.finishSource === 'manual' && (timerState.pausedRemaining || 0) > 0) {
    timerState.running = true;
    timerState.endAt = Date.now() + timerState.pausedRemaining * 1000;
    startTimerLoop();
    resumeMicroSchedule();
    UIFX.toast('⏱️ 已取消结束，继续专注');
  } else {
    resetToIdle();
  }
}
function confirmFinish() {
  /* ★ 重入保护（P2-8）：极端双击 / 回车连发会让同一次结算走两遍 ——
     第二遍时 pendingFinish 已被清空，但 timerState 还带着上一轮的剩余量，
     结果是同一次专注落两条记录（番茄数、统计都翻倍）。
     用一次性闸门：进来先置位，落库同步完成后再释放（本函数无 await，同步安全）。 */
  if (window.__confirmFinishBusy) return;
  window.__confirmFinishBusy = true;
  try {
    return _confirmFinishInner();
  } finally {
    window.__confirmFinishBusy = false;
  }
}
function _confirmFinishInner() {
  const type = document.getElementById('finishType').value;
  if (!type) {
    UIFX.toast('请先选择番茄类型');
    return;
  }
  /* 先取出自由专注的待结算信息（下面会清掉） */
  var _pf = appData.pendingFinish || (typeof timerState !== 'undefined' && timerState.pendingFinish) || null;
  var _wasFree = !!(_pf && _pf.source === 'free');
  var _freeSecs = _wasFree ? (Number(_pf.secs) || 0) : 0;
  /* ★ 自然完成的结束时刻从待结算里取回来交给落库（见 onTimerComplete / restorePendingFinish）。
     手动提前结束、自由专注、补记都没有这个值 → 落库退回 Date.now()，口径不变。 */
  timerState.finishEndedAt = Number(_pf && _pf.endedAt) || 0;
  UIFX.closeModal('finishModal');
  appData.pendingFinish = null;
  /* 自由专注的「已点结束、待结算」标记到此为止（见 finishFreeTimer / restorePendingFreeSettle） */
  appData.pendingFreeSettle = null;
  savePomodoroRecord(type);
  resetToIdle();
  /* 自由专注结束也按实际专注时长进休息，和番茄钟一致；
     「仅记录」只留痕不打断节奏，不进休息 */
  var _isLogOnly = (type === 'log' || type === 'note');
  /* 「仅记录 / 备注」：番茄钟与自由专注同一个口径 —— 只留痕、不打断节奏，
     必须在这里拦住 01d 的兜底自动休息（过去只写在 _wasFree 分支里 → 番茄钟选「仅记录」照进休息） */
  if (_isLogOnly) timerState.__noAutoBreak = true;
  if (_wasFree) {
    if (!_isLogOnly && _freeSecs >= 5 * 60) {
      /* 休息时长按实际专注时长分级（30 分钟 → 短休 5 分，50 分钟 → 短休 10 分） */
      timerState.__noAutoBreak = false;
      timerState.totalDuration = _freeSecs;
      startBreak('short');
    } else {
      /* 短时段 / 仅记录：只留痕不打断，且要拦住 01d 的兜底自动休息 */
      timerState.__noAutoBreak = true;
    }
  }
}
function resetToIdle() {
  if (timerState.interruptIv) {
    clearInterval(timerState.interruptIv);
    timerState.interruptIv = null;
  }
  if (timerState.microIv) {
    clearInterval(timerState.microIv);
    timerState.microIv = null;
  }
  /* 补登记休息结束提醒定时器——此前仅 startPomodoroCore 清理，
     休息结束后不再开新番茄则 15s interval 永久空转，且 hidden 置位致幽灵 toast */
  if (timerState.breakRemindIv) {
    clearInterval(timerState.breakRemindIv);
    timerState.breakRemindIv = null;
  }
  stopTimerLoop();
  releaseWakeLock();
  clearTimerSnapshot();
  UIFX.hideImmersiveTransition();
  timerState.mode = 'idle';
  timerState.running = false;
  timerState.endAt = 0;
  timerState.pausedRemaining = 0;
  timerState.microActive = false;
  timerState.microNextAt = 0;
  UIFX.renderGridPicker('startEnergyPicker', null, 'green');
  UIFX.renderGridPicker('startMoodPicker', null, 'yellow');
  /* ★ 待命态一律交给 applyTimerModeUI 画 —— 它本来就按 timerMode 分两套：
     按钮文案 / onclick / 表盘归零 / 「打断」显隐 / 番茄专属区显隐 / 刷新计划下拉。
     ★ 为什么不能在这里手写一份：本函数不只在番茄钟里跑 ——
       自由专注结算确认（confirmFinish）与休息结束（exitBreak）也走这里。
       旧写法手写的正是**番茄钟那一套**：`timerMode` 明明还是 stopwatch，
       界面却被刷成「25:00 / 准备开始」，且**没重设开始按钮**，上一轮的「⏸ 暂停」
       留在原地 → 用户点「暂停」反而进了 toggleFreeTimer 的开始分支，正计时才跑起来
       。
     ★ 手写第二份 = 迟早漏配对一个 —— 上一份就是这么来的。 */
  applyTimerModeUI();
  UIFX.renderImmersiveProgress();
  UIFX.updateRoundStats();
  hideBreakDice();
  const _tsb = document.getElementById('timerSubsBox');
  if (_tsb) _tsb.style.display = 'none';
}
function startBreak(mode) {
  /* 守卫：正在专注中（running）不允许切休息。
     完成番茄后的自动休息（300ms 定时器）可能撞上用户刚点下的新番茄，必须放弃，避免打断专注。 */
  if (timerState.mode === 'focus' && timerState.running) return;
  clearTimerSnapshot();
  timerState.mode = mode === 'long' ? 'longBreak' : 'shortBreak';
  timerState.running = true;
  /* 休息时长按专注时长分级（不同分钟数配不同休息，见 getBreakByDuration）：
     简单≤15min→短休3/长休10 · 中等16-35→短休5/长休20 · 沉浸式36-65→短休10/长休30 · 大师>65→短休15/长休40
     关闭自适应时用设置值（默认 5/20） */
  let dur;
  if (mode === 'long') {
    dur = appData.settings.adaptiveSuggest ? getBreakByDuration(true) : appData.settings.longBreak;
  } else {
    dur = appData.settings.adaptiveSuggest ? getBreakByDuration(false) : appData.settings.shortBreak;
  }
  timerState.remaining = dur * 60;
  timerState.totalDuration = dur * 60;
  timerState.startTime = Date.now();
  timerState.endAt = Date.now() + dur * 60 * 1000;
  timerState.pausedRemaining = 0;
  timerState.totalInterruptSeconds = 0;
  timerState.interruptions = [];
  timerState.check50 = false;
  timerState.check75 = false;
  timerState.last60vibrate = false;
  timerState.microNextAt = 0;
  timerState.microActive = false;
  document.getElementById('timerLabel').textContent = mode === 'long' ? '长休息' : '短休息';
  document.getElementById('timerTodo').textContent = '';
  document.getElementById('btnStart').disabled = true;
  document.getElementById('btnFinish').disabled = true;
  /* ★ 0.6.2：自由专注结束后进休息，这里的按钮是给「跳过休息」用的，
     但 applyTimerModeUI() 在 free 模式里把 btnInterrupt 设成了 display:none
     （因为正计时运行中不需要「打断」这个动作），而 resetToIdle() 先于本函数执行，
     没人再把它放出来 —— 结果就是正计时的 5 分钟休息没有任何跳过出口。
     休息是独立状态，与 timerMode 无关，这里必须显式恢复可见。 */
  document.getElementById('btnInterrupt').style.display = '';
  document.getElementById('btnInterrupt').disabled = false;
  document.getElementById('btnInterrupt').innerHTML = '<span>跳过休息</span><span class="btn-sub">skip</span>';
  document.getElementById('btnInterrupt').onclick = skipBreak;
  UIFX.playSound('breakStart'); window.__bottleBubble && window.__bottleBubble.notify({ type: 'breakStart', title: '休息开始 · ' + dur + ' 分钟', eventMs: dur * 60 * 1000 });
  startTimerLoop();
  updateTimerDisplay();
  showBreakDice();
  /* 峰终定律·峰值设计：休息时展示一条冷知识（轻量文字，大脑转换），关闭自适应则跳过 */
  if (mode !== 'long' && appData.settings.adaptiveSuggest) UIFX.showRestFact();
  /* 沉浸式专注：短休开始且冒险进行中 → 全屏展示章节过渡页（可点击跳过） */
  if (mode !== 'long' && appData.settings.immersiveFocus && UIFX.immersiveIsActive()) {
    UIFX.showImmersiveTransition();
  }
}
function skipBreak() {
  stopTimerLoop();
  timerState.running = false;
  exitBreak();
}
function startLongBreakFromModal() {
  if (timerState.mode === 'focus' && timerState.running) {
    stopTimerLoop();
    timerState.running = false;
  }
  startBreak('long');
}
function exitBreak() {
  stopTimerLoop();
  resetToIdle();
}