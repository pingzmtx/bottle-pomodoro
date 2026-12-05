/* C136 —— 灵动岛命令通道 · pause：回 ok|paused|秒数 且计时真的停住

   0.7 / R3「小窗 → 网页」是全新的一段基建，而它唯一的验收手段是**点一下有没有反应**
   （用户不看 ADB 日志）。所以协议本身必须先被逐字钉住，写原生才有意义：
     ① 返回串是纯 ASCII 单行 `code|state|sec` —— 不是 JSON（evaluateJavascript 回来
        的本来就是编码过的字符串，二次解析是最容易静默失败的一步）
     ② pause 之后网页自己的状态必须跟着变（running=false / 剩余冻进 pausedRemaining /
        暂停起点记下来），否则小窗显示「已暂停」而网页还在走
     ③ **不弹打断弹窗**：小窗暂停不该把人从别的 App 拽回打断流程
     ④ state 是只读对账口令，不许改状态；pause 幂等（连点两下不该一次成功一次报错）

   用例自带起停：单跑 `--only C136` 也能过。 */
(function () {
  var R = [];
  function ok(name, cond, detail) {
    R.push([name, !!cond, detail === undefined ? '' : String(detail)]);
  }
  var TS_BAK = timerState;
  try {
    /* 走真实的开始入口起一轮番茄（不手搓 timerState：要验的就是真实链路） */
    timerState = createTimerState();
    startPomodoroCore();
    ok('A0 番茄已经跑起来', timerState.mode === 'focus' && timerState.running === true,
      timerState.mode + '/' + timerState.running);
    ok('A1 命令通道挂在 window 上', typeof window.__islandCmd === 'function',
      typeof window.__islandCmd);

    var raw = String(window.__islandCmd('pause'));
    var p = raw.split('|');
    ok('A2 返回纯 ASCII 单行、恰好三段', p.length === 3 && /^[\x20-\x7E]+$/.test(raw), raw);
    ok('A3 code = ok', p[0] === 'ok', raw);
    ok('A4 state = paused', p[1] === 'paused', raw);
    ok('A5 第三段是当前剩余秒数（正数）', Number(p[2]) > 0, raw);

    ok('B1 网页的计时真的停住了（不是只回了句 ok）', timerState.running === false, timerState.running);
    ok('B2 剩余冻进 pausedRemaining', Math.round(Number(timerState.pausedRemaining) || 0) > 0,
      timerState.pausedRemaining);
    ok('B3 暂停起点记下来了（继续时才算得清这段是打断）',
      Number(timerState.currentInterruptStart) > 0, timerState.currentInterruptStart);
    var im = document.getElementById('interruptModal');
    ok('B4 没弹打断弹窗', !(im && im.classList.contains('show')));
    var bS = document.getElementById('btnStart');
    ok('B5 按钮切成「继续」并指向 continueInterruptedFocus',
      !!bS && /继续/.test(String(bS.textContent || '')) && bS.onclick === continueInterruptedFocus,
      bS && bS.textContent);

    /* state 只读对账：两次调用结果必须一模一样，且不改任何状态 */
    var s1 = String(window.__islandCmd('state'));
    var sp = s1.split('|');
    ok('C1 state 报 paused', sp[0] === 'ok' && sp[1] === 'paused', s1);
    ok('C2 state 是只读的（连问两次结果相同、状态没动）',
      String(window.__islandCmd('state')) === s1 && timerState.running === false, s1);

    /* 幂等：已经在暂停，再按一次也不该报错（小窗按钮被连点两下是常态） */
    var again = String(window.__islandCmd('pause')).split('|');
    ok('C3 重复 pause 仍回 ok|paused', again[0] === 'ok' && again[1] === 'paused', again.join('|'));
  } catch (e) {
    R.push(['✗ 用例抛异常：' + String((e && e.stack) || e), false]);
  } finally {
    try { if (typeof clearTimerSnapshot === 'function') clearTimerSnapshot(); } catch (e1) { }
    try { stopTimerLoop(); } catch (e2) { }
    try { releaseWakeLock(); } catch (e3) { }
    timerState = TS_BAK;
    try { if (typeof updateTimerDisplay === 'function') updateTimerDisplay(); } catch (e4) { }
  }
  return JSON.stringify(R);
})();
