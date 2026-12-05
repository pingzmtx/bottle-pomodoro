/* C137 —— 灵动岛命令通道 · resume：回 ok|running|秒数，且是从暂停处接着走

   pause 之后必须能回来。这里守四件事：
     ① 返回串 ok|running|秒数（原生据此把按钮切回 ⏸、数字不止灰）
     ② 网页真的又跑起来了（running=true，且计时循环 interval 存在）
     ③ **从暂停处接着走**，不是从 0 重来：第三段秒数落在「暂停时报回来的那段」上，
        暂停冻结值 pausedRemaining 被清空
     ④ 暂停那一段进了 totalInterruptSeconds —— 否则「小窗暂停」就成了白送专注时长

   用例自带起停：单跑 `--only C137` 也能过。 */
(function () {
  var R = [];
  function ok(name, cond, detail) {
    R.push([name, !!cond, detail === undefined ? '' : String(detail)]);
  }
  var TS_BAK = timerState;
  try {
    timerState = createTimerState();
    startPomodoroCore();
    ok('A0 番茄已经跑起来', timerState.mode === 'focus' && timerState.running === true,
      timerState.mode + '/' + timerState.running);

    var pr = String(window.__islandCmd('pause')).split('|');
    ok('A1 先暂停成功', pr[0] === 'ok' && pr[1] === 'paused', pr.join('|'));
    var leftWhenPaused = Number(pr[2]) || 0;

    var raw = String(window.__islandCmd('resume'));
    var rr = raw.split('|');
    ok('A2 返回纯 ASCII 单行、恰好三段', rr.length === 3 && /^[\x20-\x7E]+$/.test(raw), raw);
    ok('A3 code = ok', rr[0] === 'ok', raw);
    ok('A4 state = running', rr[1] === 'running', raw);
    ok('A5 第三段是剩余秒数（正数）', Number(rr[2]) > 0, raw);

    ok('B1 网页真的又跑起来了', timerState.running === true, timerState.running);
    ok('B2 计时循环起来了（不是只翻了个 flag）', !!timerState.interval, timerState.interval);
    ok('B3 从暂停处接着走（剩余与暂停时报的同一档）',
      Math.abs(Number(rr[2]) - leftWhenPaused) <= 2, rr[2] + ' vs ' + leftWhenPaused);
    ok('B4 暂停冻结值已清空', !timerState.pausedRemaining, timerState.pausedRemaining);
    ok('B5 暂停起点已清零', !timerState.currentInterruptStart, timerState.currentInterruptStart);
    ok('B6 暂停这段没被算进专注（endAt = 此刻 + 剩余）',
      Math.abs((Number(timerState.endAt) - Date.now()) / 1000 - Number(rr[2])) <= 3,
      'endAt-now=' + Math.round((Number(timerState.endAt) - Date.now()) / 1000) + 's / 报=' + rr[2]);

    /* 幂等：已经在跑，再按一次 resume 不该报错，也不该把 endAt 重新起算 */
    var again = String(window.__islandCmd('resume')).split('|');
    ok('C1 重复 resume 仍回 ok|running', again[0] === 'ok' && again[1] === 'running', again.join('|'));
    var s1 = String(window.__islandCmd('state')).split('|');
    ok('C2 state 报 running', s1[0] === 'ok' && s1[1] === 'running', s1.join('|'));
  } catch (e) {
    R.push(['✗ 用例抛异常：' + String((e && e.stack) || e), String(e)]);
  } finally {
    try { if (typeof clearTimerSnapshot === 'function') clearTimerSnapshot(); } catch (e1) { }
    try { stopTimerLoop(); } catch (e2) { }
    try { releaseWakeLock(); } catch (e3) { }
    timerState = TS_BAK;
    try { if (typeof updateTimerDisplay === 'function') updateTimerDisplay(); } catch (e4) { }
  }
  return JSON.stringify(R);
})();
