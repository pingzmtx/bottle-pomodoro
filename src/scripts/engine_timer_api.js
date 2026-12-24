/*
 * 函数索引（TOC）：showTomatoDropAnimation/notify/notifyCancel/__replace_startPomodoroCore/__replace_onTimerComplete/__replace_interruptPomodoro/__replace_finishPomodoro/__replace_resetToIdle/__replace_startBreak/__replace_updateTimerDisplay/_islandSec/_islandBusy（+6 更多）
 */
// @layer: L1
/* ============================================================
 * engine_timer_api.js · 由 engine_timer.js 第 2795–3037 行连续段拆出（纯移动，不改逻辑）
 * 职责：完成掉落动画 / 通知 / 灵动岛命令桥 / 兼容替换入口
 * ============================================================ */
let _soundMuteUntil = 0; /* 恢复计时后的静音窗口：避免刷新/打开页面后突然响 */
/* 番茄完成掉落动画：从屏幕顶部掉落多个番茄emoji */

function showTomatoDropAnimation() {
  const layer = document.getElementById('tomatoDropLayer');
  if (!layer) return;
  const emojis = ['🍅', '🍅', '🍅', '🍅', '🌿', '✨'];
  for (let i = 0; i < 8; i++) {
    const el = document.createElement('div');
    el.className = 'tomato-drop';
    el.textContent = emojis[i % emojis.length];
    el.style.left = Math.random() * 90 + 5 + '%';
    el.style.animationDelay = Math.random() * 0.3 + 's';
    el.style.fontSize = 24 + Math.random() * 16 + 'px';
    layer.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 1800);
  }
  /* 计时器圆圈脉冲 */
  const circle = document.getElementById('timerCircle');
  if (circle) {
    circle.classList.add('timer-celebrate');
    setTimeout(() => circle.classList.remove('timer-celebrate'), 700);
  }
}
function notify(title, body, opts) {
  if (!appData.settings.notify) return;
  opts = opts || {};
  /* Notification API 缺失时也别直接退出：Service Worker 的 showNotification 仍可用 */
  var hasApi = ('Notification' in window) && typeof Notification !== 'undefined';
  if (hasApi && Notification.permission !== 'granted') return;
  /* ★ 2026-10-23：安卓 Chrome 上 `new Notification()` 永远抛
     "Illegal constructor. Use ServiceWorkerRegistration.showNotification() instead."
     —— 也就是说安卓上系统通知从来没弹出过，只是被 catch 吞了。
     有 ServiceWorker 就先走 showNotification（安卓/桌面都支持），不行再退回构造器。 */
  /* ★ tag 必须按类型分开：原来全部写死 tag:'bottle-pomodoro'，浏览器按 tag 去重，
     后到的通知会把前一条直接顶掉。番茄结束和任务提醒撞在一起时用户只看到一条，
     另一条等于没发。现在每个 kind 一个 tag —— 同一类才互相替换（微休息连响两次
     应该合并成一条），不同类型是两件事，应该并存。 */
  var kind = opts.kind || 'misc';
  var tag = opts.tag || 'pomo-' + kind;
  var payload = {
    body: body,
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    tag: tag,
    renotify: true,
    data: { kind: kind, ts: Date.now() }
  };
  /* requireInteraction：桌面 Chrome 上让通知停住不自动消失。
     安卓上这个字段被忽略（由系统自己管），所以只对桌面有意义，不会影响手机。 */
  if (opts.sticky) payload.requireInteraction = true;
  /* quiet：更新用（同 tag 反复改写的那条，比如「专注还剩 12:34」）——
     不能每次都响一遍，否则通知栏每 5 秒震一下，比不定时提醒还烦。
     renotify:false 让系统按「同一通知内容变化」处理，不重新提醒。 */
  if (opts.quiet) {
    payload.renotify = false;
    payload.silent = true;
  }
  var sw = navigator.serviceWorker;
  if (sw && sw.ready && typeof sw.ready.then === 'function') {
    sw.ready
      .then(function (reg) {
        if (reg && typeof reg.showNotification === 'function') {
          return reg.showNotification(title, payload);
        }
        throw new Error('no showNotification');
      })
      .catch(function () {
        try { new Notification(title, { body: body, tag: tag }); } catch (e) { if (window.__silent) window.__silent(e, '01c:notify'); }
      });
    return;
  }
  try {
    new Notification(title, { body: body });
  } catch (e) { if (window.__silent) window.__silent(e, '01c:notify'); }
}

/* 收掉某一类通知（「专注中」那条常驻的用完必须撤，否则会一直挂在通知栏里）。
   Web 没有撤回接口，只能按 tag 查出来手动 close。 */
function notifyCancel(kind) {
  if (!navigator.serviceWorker || !navigator.serviceWorker.ready) return;
  navigator.serviceWorker.ready
    .then(function (reg) {
      if (!reg || typeof reg.getNotifications !== 'function') return null;
      return reg.getNotifications({ tag: 'pomo-' + kind });
    })
    .then(function (list) {
      if (!list) return;
      list.forEach(function (n) {
        try { n.close(); } catch (e) { if (window.__silent) window.__silent(e, '01c:notifyCancel'); }
      });
    })
    .catch(function (e) { if (window.__silent) window.__silent(e, '01c:notifyFallback'); });
}

/* __replace_startPomodoro__ */

/* __replace_startPomodoroCore__ */
/* 跨模块替换入口：ESM 的 import 绑定只读，外部只能通过它换实现 */
function __replace_startPomodoroCore(fn) { startPomodoroCore = fn; }

/* __replace_onTimerComplete__ */
/* 跨模块替换入口：ESM 的 import 绑定只读，外部只能通过它换实现 */
function __replace_onTimerComplete(fn) { onTimerComplete = fn; }

/* __replace_interruptPomodoro__ */
/* 跨模块替换入口：ESM 的 import 绑定只读，外部只能通过它换实现 */
function __replace_interruptPomodoro(fn) { interruptPomodoro = fn; }

/* __replace_finishPomodoro__ */
/* 跨模块替换入口：ESM 的 import 绑定只读，外部只能通过它换实现 */
function __replace_finishPomodoro(fn) { finishPomodoro = fn; }

/* __replace_resetToIdle__ */
/* 跨模块替换入口：ESM 的 import 绑定只读，外部只能通过它换实现 */
function __replace_resetToIdle(fn) { resetToIdle = fn; }

/* __replace_startBreak__ */
/* 跨模块替换入口：ESM 的 import 绑定只读，外部只能通过它换实现 */
function __replace_startBreak(fn) { startBreak = fn; }

/* __replace_updateTimerDisplay__ */
/* 跨模块替换入口：ESM 的 import 绑定只读，外部只能通过它换实现 */
function __replace_updateTimerDisplay(fn) { updateTimerDisplay = fn; }

/* ============================================================
 * 灵动岛（安卓小窗）命令通道 · 网页侧唯一入口（0.7 · R3）
 * ------------------------------------------------------------
 * 协议：**纯 ASCII 单行** `code|state|sec`，例如 `ok|paused|1420`。
 *   不用 JSON —— `evaluateJavascript` 回调回来的是**已经 JSON 编码过**的字符串
 *   （带引号 + 转义），再解析一次是本轮最容易「静默失败」的一步；
 *   `split('|')` 三个字段逐字可断言，也能原样显示在设置页的自检行里。
 *
 * 合法返回（码表与 IslandCmd.kt 一一对应，改这里必须同步那边）：
 *   ok|paused|1420    命令执行了，现在处于暂停态，剩 1420 秒
 *   ok|running|1418   命令执行了，现在在跑，剩 1418 秒
 *   idle|-|0          网页在待机：没有可暂停 / 结束的场次
 *   busy|focus|1420   网页拒绝：正在别的流程里（结算 / 打断 / 微休息 / 321 倒计时）
 *   no_web|-|0        页面没跑起来 / 没有 appData（原生守卫也会给这个）
 *
 * 四个命令：
 *   state  只读对账，不改任何状态
 *   pause  focus → islandPause()；free → toggleFreeTimer()（都是「暂停 = 打断」口径）
 *   resume focus → continueInterruptedFocus()；free → toggleFreeTimer()
 *   finish switchView('timer') + focus → finishPomodoro() / free → finishFreeTimer()
 *          两者都弹既有的 #finishModal，**不新造 hash 路由**（少一个会失配的东西）
 *   ★ pause / resume 是幂等的：已经在目标状态时也回 ok —— 小窗按钮被连点两下
 *     不该变成「一次成功一次报错」。
 *   ★ finish 作用于暂停态时，先把暂停这一段补进 totalInterruptSeconds 再放行
 *     （finishPomodoro 有 running 守卫）—— 否则「暂停后就结束」会让暂停时长白算成专注。
 * ============================================================ */

/* 小窗要显示的秒数：与计时页同一个数（在跑 = remaining，暂停 = 冻结值） */
function _islandSec() {
  if (!timerState) return 0;
  const _raw = timerState.running
    ? timerState.remaining
    : (timerState.pausedRemaining || timerState.remaining || 0);
  return Math.max(0, Math.round(Number(_raw) || 0));
}

/* 现在是不是「别的流程里」：这几种状态下强行暂停 / 结束，会让浮层与计时对不上
   （结算窗还挂着旧秒数、打断额度按 0 记、微休息浮层悬空），所以一律回 busy。 */
function _islandBusy() {
  if (!timerState) return false;
  if (timerState.microActive) return true;
  const _ids = ['finishModal', 'interruptModal'];
  for (let i = 0; i < _ids.length; i++) {
    const el = document.getElementById(_ids[i]);
    if (el && el.classList && el.classList.contains('show')) return true;
  }
  return !!document.querySelector('.countdown-overlay');
}

function _islandStateStr() {
  if (!timerState || (timerState.mode !== 'focus' && timerState.mode !== 'free')) return 'idle|-|0';
  return 'ok|' + (timerState.running ? 'running' : 'paused') + '|' + _islandSec();
}

/* 忙碌时回给原生的 state 字段：用模式词（focus / free），与 `busy|focus|1420` 一致 */
function _islandBusyStr() {
  const _m = timerState && timerState.mode === 'free' ? 'free' : 'focus';
  return 'busy|' + _m + '|' + _islandSec();
}

function _islandPauseCmd() {
  if (!timerState || (timerState.mode !== 'focus' && timerState.mode !== 'free')) return 'idle|-|0';
  if (_islandBusy()) return _islandBusyStr();
  if (timerState.mode === 'focus') {
    if (timerState.running) islandPause();
    return 'ok|paused|' + _islandSec();
  }
  if (timerState.running) toggleFreeTimer();
  return 'ok|paused|' + _islandSec();
}

function _islandResumeCmd() {
  if (!timerState || (timerState.mode !== 'focus' && timerState.mode !== 'free')) return 'idle|-|0';
  if (_islandBusy()) return _islandBusyStr();
  if (timerState.mode === 'focus') {
    if (!timerState.running) continueInterruptedFocus();
    return 'ok|running|' + _islandSec();
  }
  if (!timerState.running) toggleFreeTimer();
  return 'ok|running|' + _islandSec();
}

function _islandFinishCmd() {
  if (!timerState || (timerState.mode !== 'focus' && timerState.mode !== 'free')) return 'idle|-|0';
  if (_islandBusy()) return _islandBusyStr();
  /* 先把计时页切到前台：结算弹窗是全局的，但用户从通知栏点回来时要看到那一页 */
  try { window.switchView('timer'); } catch (e) { if (window.__silent) window.__silent(e, '01c:islandFinish'); }
  if (timerState.mode === 'focus') {
    if (!timerState.running) {
      /* 暂停态点 ■：先把暂停这段计入打断（与 continueInterruptedFocus 同口径），
         再让 finishPomodoro 的 running 守卫放行。 */
      const _pausedSec = Math.max(0, Math.floor((Date.now() - (timerState.currentInterruptStart || Date.now())) / 1000));
      if (_pausedSec > 0) timerState.totalInterruptSeconds = (timerState.totalInterruptSeconds || 0) + _pausedSec;
      timerState.currentInterruptStart = 0;
      timerState.running = true;
    }
    finishPomodoro();
  } else {
    finishFreeTimer();
  }
  /* 结束之后这一轮不再"在跑"，剩 0：state 用 paused（等用户在结算窗里定怎么记） */
  return 'ok|paused|0';
}

/* 原生唯一入口：`(window.__islandCmd?window.__islandCmd('pause'):'no_web')`
   —— 页面还在加载时守卫返回 no_web，不会抛 ReferenceError。 */
function islandCmd(cmd) {
  const c = String(cmd == null ? '' : cmd).trim().toLowerCase();
  if (!appData || !appData.settings || !timerState) return 'no_web|-|0';
  if (c === 'pause') return _islandPauseCmd();
  if (c === 'resume') return _islandResumeCmd();
  if (c === 'finish') return _islandFinishCmd();
  /* state 与任何不认识的命令：一律只读，不改状态（native 侧也把未知命令降级成 state） */
  return _islandStateStr();
}
window.__islandCmd = islandCmd;