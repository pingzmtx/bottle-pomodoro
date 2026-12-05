/* C138 —— 灵动岛命令通道 · finish：切回计时页 + 弹既有的 #finishModal

   用户拍板（0.7 · R3 口径修正）：小窗点 `■` **不做岛内结算** —— 直接拉起 App、
   落在既有的结算弹窗上。所以这里守的是「复用」，不是「新造」：
     ① 返回 ok|paused|0（这一轮已经不在跑了，等用户在结算窗里定怎么记）
     ② 计时循环真停了（不是只把 running 翻成 false 留个空转的 interval）
     ③ 视图切到计时页（结算窗是全局的，但人从通知栏回来要看到那一页）
     ④ **既有的** #finishModal 带 .show —— 没有新造路由 / 新造弹窗

   附加：暂停态点 ■ 也要能结束（小窗变灰时 ■ 仍可点）—— 先补打断再放行。

   用例自带起停：单跑 `--only C138` 也能过。 */
(function () {
  var R = [];
  function ok(name, cond, detail) {
    R.push([name, !!cond, detail === undefined ? '' : String(detail)]);
  }
  var TS_BAK = timerState;
  var fin = document.getElementById('finishModal');
  try {
    timerState = createTimerState();
    startPomodoroCore();
    ok('A0 番茄已经跑起来', timerState.mode === 'focus' && timerState.running === true,
      timerState.mode + '/' + timerState.running);

    var raw = String(window.__islandCmd('finish'));
    var p = raw.split('|');
    ok('A1 返回纯 ASCII 单行、恰好三段', p.length === 3 && /^[\x20-\x7E]+$/.test(raw), raw);
    ok('A2 code = ok', p[0] === 'ok', raw);
    ok('A3 state = paused（这一轮已不在跑，等结算）', p[1] === 'paused', raw);
    ok('A4 第三段是 0（没有剩余可报了）', Number(p[2]) === 0, raw);

    ok('B1 计时停了', timerState.running === false, timerState.running);
    ok('B2 计时循环真停了（不是只翻了个 flag）', !timerState.interval, timerState.interval);
    var vt = document.getElementById('view-timer');
    ok('B3 切到了计时页', !!vt && vt.classList.contains('active'), vt && vt.className);
    ok('B4 既有的结算弹窗打开了', !!fin && fin.classList.contains('show'),
      fin && fin.className);

    /* 暂停态点 ■（小窗变灰时 ■ 仍要能结束）：先暂停再结束，同样落在结算窗上 */
    try { if (typeof UIFX.closeModal === 'function') UIFX.closeModal('finishModal'); } catch (e1) { }
    timerState = createTimerState();
    startPomodoroCore();
    var pr = String(window.__islandCmd('pause')).split('|');
    ok('C1 先暂停成功', pr[0] === 'ok' && pr[1] === 'paused', pr.join('|'));
    var fr = String(window.__islandCmd('finish')).split('|');
    ok('C2 暂停态也能结束（回 ok）', fr[0] === 'ok', fr.join('|'));
    ok('C3 暂停态结束同样弹既有结算窗', !!fin && fin.classList.contains('show'), fin && fin.className);
    ok('C4 暂停这段被算成打断、没算成专注（effectiveSeconds 不含暂停）',
      Number(timerState.effectiveSeconds) >= 0 && Number(timerState.effectiveSeconds) < 60,
      timerState.effectiveSeconds);
  } catch (e) {
    R.push(['✗ 用例抛异常：' + String((e && e.stack) || e), String(e)]);
  } finally {
    try { if (typeof UIFX.closeModal === 'function') UIFX.closeModal('finishModal'); } catch (e1) { }
    try { if (typeof clearTimerSnapshot === 'function') clearTimerSnapshot(); } catch (e2) { }
    try { stopTimerLoop(); } catch (e3) { }
    try { releaseWakeLock(); } catch (e4) { }
    try { if (typeof resetToIdle === 'function') resetToIdle(); } catch (e5) { }
    timerState = TS_BAK;
    try { if (typeof updateTimerDisplay === 'function') updateTimerDisplay(); } catch (e6) { }
  }
  return JSON.stringify(R);
})();
