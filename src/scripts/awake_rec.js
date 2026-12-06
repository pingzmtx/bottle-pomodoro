// @layer: L2
/* ============================================================
 * 0.8 · R1「清醒模式」—— 记账员交账的那一段（pull 模型的网页侧）
 * 职责：调 `awake.takeRecord` → 把 (秒数, 结束时刻) 落成一条 type='awake' 记录 → saveData()
 * 症状：清醒计时做了一整场，记录页里一条都没有 · 同一条清醒记录落了两遍 ·
 *       "专注分钟"被清醒时长顶高（口径污染，见 R-11）
 * 函数索引（TOC）：awakeIsReady/awakeBridgeCall/awakeSecLimit/awakeAppendOnce/awakeRequestLogRefresh/awakeTake/awakeWrapRenderLogs/awakeOnVisible/awakeBindHooks/awakeBoot
 *
 * ── 为什么是网页来拉，而不是原生推（arch §1.1 D-4）──────────────────────
 *
 * 原生推给网页只有一条路：`evaluateJavascript`（= 再开一条像 `IslandCmd` 那样的反向
 * 通道 + 一套超时降级）。而这条数据本来就是「**网页的账本，原生只是记账员**」：
 * 时长与结束时刻写在 prefs 里，等网页下次打开时自己来取。
 *
 * 好处：少一条通道、少一套降级；**天然幂等**（原生取走即清，第二次调到的是 0）；
 * App 被杀也不丢（PRD §4.1 本来就要求"下次打开 App 时落库"）。
 * 代价：记录出现的时刻推迟到下次打开 App —— 这是产品口径，不是缺陷。
 *
 * ── 三条不许改的口径 ─────────────────────────────────────────────
 *
 * ① **只落时长，不落目的、不落包名**：回包只有 `sec` / `at` 两个数。记录里的
 *    `taskName` 是常量「清醒计时」，不是用户填的那句话 —— 那句话连一个 prefs 键
 *    都没有（`State.kt` 里刻意不存在对应键名），这里自然也无从泄露（PRD A7 ① / A8 ②）。
 * ② **0 秒不落库**：一条 0 秒的记录没有任何意义，而"有没有记录"这件事不能表达成
 *    "回包缺失"——那样超时与"真的没有"就分不清了。原生恒定回 `{sec:0, at:0}`。
 * ③ **落库前必须等数据真的读回来**：`appData` 在 `loadData()` 完成前是空壳，
 *    这会儿 append 会被随后的 loadData 整份覆盖掉（用户看到"记录没了"），
 *    而 `saveData()` 在这个窗口里也会被守卫 1 挡成 `not-ready`。
 *
 * ── 挂几个钩子，为什么是这三个 ──────────────────────────────────
 *
 * `onPageReady`（页面就绪）、`renderLogs`（进记录页）、`visibilitychange`（回前台）。
 * 前两个是 arch 点名的；第三个是**必需的补充**：用户在目标 App 里点了岛上的 ■ 结算，
 * 然后回到瓶子专注 —— 页面根本没重载，App 也不会替我们重画记录页。只挂前两个的话，
 * 那笔账要等到用户下次主动点开记录页才出现，而"今日专注"卡片这会儿还是旧数
 * （用户会以为没记上）。三个钩子都幂等（取走即清），多挂不会多落一条。
 * ============================================================ */

/** 一次醒着的时长上限（秒）= 8 小时，与 `GuardRules.MAX_SESSION_AGE_MS` 同一个数。 */
var AWAKE_SEC_LIMIT = 8 * 60 * 60;

/** 记录里的类型标签。**常量**，不是用户填的目的（见头注释口径 ①）。 */
var AWAKE_TASK_NAME = '清醒计时';

/** 桥等多久算失败。这条命令是纯 prefs 读，正常是毫秒级；等不到就当"这场没有账"。 */
var AWAKE_TIMEOUT_MS = 1500;

/** 一次 take 还没回来 → 不再发第二条（三个钩子可能在同一帧里连着触发）。 */
var AWAKE_TAKING = false;

/** `renderLogs` 已被包过（脚本执行期与 DOMContentLoaded 各试一次，只许成功一次）。 */
var AWAKE_LOG_WRAPPED = false;

/** 正在"因为刚落了一条记录而重画"——期间不再发起 take，防自激。 */
var AWAKE_IN_REFRESH = false;

/**
 * 数据是否已经真的读回来了。
 *
 * `_dataLoaded` 是 `engine_data.js` 模块作用域的 `let`（不挂在 window 上），
 * 所以只能这样探：跨模块引用同一个模块作用域时名字是可解析的，取不到就是 undefined。
 * `sync_p2p.js` 用的是同一种探法（那里也有注释说明为什么要这么写）。
 */
function awakeIsReady() {
  if (typeof _dataLoaded === 'undefined') return false;
  return _dataLoaded === true;
}

/**
 * 发一条桥命令并等它的 payload（带自己的超时）。
 *
 * 解析结果只有两种：payload 对象，或 null（超时 / 无桥 / 回包不是对象）。
 * **不抛、不 reject** —— 调用点在页面就绪与渲染路径上，一个未捕获的 rejection
 * 会把后面的渲染全带掉（每个桥调用点各写一份，刻意不互相依赖：
 * 功能各自能单独删掉）。
 */
function awakeBridgeCall(cmd, timeoutMs) {
  return new Promise(function (resolve) {
    var br = window.__bottleBridge;
    if (!br || typeof br.call !== 'function') {
      resolve(null);
      return;
    }
    var settled = false;
    var done = function (v) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(v);
    };
    var timer = setTimeout(function () {
      done(null);
    }, timeoutMs);
    var p;
    try {
      p = br.call(cmd, {});
    } catch (e) {
      if (window.__silent) window.__silent(e, 'awake_rec:call');
      done(null);
      return;
    }
    if (!p || typeof p.then !== 'function') {
      done(null);
      return;
    }
    p.then(
      function (r) {
        done(r && typeof r === 'object' ? r : null);
      },
      function () {
        done(null);
      }
    );
  });
}

/**
 * 把回包里的秒数收进合法区间。
 *
 * 正常值 1..28800。越界不丢（丢了就是用户的账凭空少了），只夹到边界 ——
 * 但异常值必须留痕：能被看出来才有机会查第二次，静默夹掉等于把 bug 藏起来。
 */
function awakeSecLimit(sec) {
  var s = Math.round(Number(sec) || 0);
  if (!(s > 0)) return 0;
  if (s > AWAKE_SEC_LIMIT) {
    if (window.__silent) window.__silent(new Error('awake sec out of range: ' + s), 'awake_rec:sec');
    return AWAKE_SEC_LIMIT;
  }
  return s;
}

/**
 * 落一条清醒记录。返回 true = 真的写进去了。
 *
 * 去重：**同一结束时刻**的清醒记录只留一条。原生是"取走即清"的，正常不会重复；
 * 但双窗口（本项目支持同时开两个页面）在同一毫秒里各取一次是可能的，
 * 而一条重复记录会在记录页里明晃晃地多出一行 —— 用 endTime 判重最便宜也够用
 * （清醒计时的结束时刻是 wall clock 毫秒，两次结算撞在同一毫秒只可能是同一条）。
 */
function awakeAppendOnce(sec, at) {
  var s = awakeSecLimit(sec);
  var end = Math.round(Number(at) || 0);
  if (!(s > 0) || !(end > 0)) return false;
  if (!appData || !Array.isArray(appData.records)) return false;

  for (var i = 0; i < appData.records.length; i++) {
    var old = appData.records[i];
    if (old && old.type === 'awake' && Math.round(Number(old.endTime) || 0) === end) return false;
  }

  var start = end - s * 1000;
  if (start < 0) start = 0;
  var uid = typeof newUid === 'function' ? newUid('rec') : 'rec' + end.toString(36) + Math.floor(Math.random() * 1000);

  appData.records.push({
    id: end,
    uid: uid,
    updatedAt: end,
    /* 与既有记录同构：type 决定日志里的类型标签与统计口径。
       'awake' 在 RECORD_TYPE_LABELS 里有中文名「清醒计时」，
       在 focusSeconds 里返回 0（独立口径：不计番茄、不混进专注分钟）。 */
    type: 'awake',
    taskName: AWAKE_TASK_NAME,
    note: '',
    startTime: start,
    endTime: end,
    effectiveSeconds: s,
    /* 清醒计时不是番茄：一个都不记。这条是 PRD A8 ③ 与 arch R-11 的落点。 */
    pomos: 0,
    interruptions: [],
    totalInterruptSeconds: 0,
    startEnergy: null,
    startMood: null,
    energy: null,
    mood: null,
    /* 计划关联全空：清醒计时不属于任何计划（也不允许用户事后挂上去 ——
       挂上去就等于把"我在用某个 App"写进了计划账本）。 */
    expectedPomodoros: null,
    actualPomodoros: null,
    todoId: null,
    tag: null,
    quad: null,
    subTitle: null,
    subId: null,
    planTitle: null,
    planSubs: null
  });

  /* 段落索引缓存失效（定义在 01d，用 typeof 防守：本文件可能先于它被求值）。 */
  if (typeof tbInvalidateSegIndex === 'function') tbInvalidateSegIndex();
  saveData();
  return true;
}

/**
 * 落库成功之后请 UI 重画一次记录页。
 *
 * ## 为什么走 `UIFX` 而不是直接 `renderLogs()`
 *
 * 本文件是 **L2 桥/胶水层**，不是 UI 层：`tools/verify.py` 的「引擎→UI 边界」会把
 * 裸调 `renderLogs()` 直接判红（门面的存在就是为了拦这一手）。所以：
 *
 * ```
 * 桥层 → UIFX.renderLogs() → ui_log.js 的实现
 * ```
 *
 * 顺带说明它**可能什么都不做**：`UIFX` 的 Proxy 是 `registry[k] || window[k]`，
 * 而 0.8 之前没有任何文件调过 `UIFX.bind({...})`，模块构建下 `window.renderLogs`
 * 也不存在 —— 于是 `UIFX.renderLogs()` 会静默返回 undefined（**既有现象**，不是本文件
 * 引入的；`ui_view.js` 切到日志页走的是模块内直调，所以记录页本身一直是好的）。
 *
 * 也就是说：这里重画成功 = 用户当场看见；这里没生效 = 记录仍在 `appData.records` 里，
 * `renderLogs` 的脏检查（签名含 `records.length`）会让**下一次**渲染把它画出来。
 * 账已经落了，界面迟早会显示 —— 两条路都不会丢记录。
 */
function awakeRequestLogRefresh() {
  if (AWAKE_IN_REFRESH) return;
  var fx = window.UIFX;
  if (!fx || typeof fx.renderLogs !== 'function') return;
  AWAKE_IN_REFRESH = true;
  try {
    fx.renderLogs();
  } catch (e) {
    if (window.__silent) window.__silent(e, 'awake_rec:refresh');
  } finally {
    AWAKE_IN_REFRESH = false;
  }
}

/**
 * 取走一笔待落库的清醒记录（幂等：没有就是没有）。
 *
 * @return {Promise<boolean>} true = 这次真的落了一条
 */
function awakeTake() {
  if (AWAKE_TAKING) return Promise.resolve(false);
  /* 数据还没读回来：**绝不能 append**（见头注释口径 ③）。
     此时返回 false 而不是排队 —— 三个钩子里总有一个在数据就绪之后触发。 */
  if (!awakeIsReady()) return Promise.resolve(false);

  AWAKE_TAKING = true;
  return awakeBridgeCall('awake.takeRecord', AWAKE_TIMEOUT_MS)
    .then(function (r) {
      AWAKE_TAKING = false;
      if (!r) return false;
      var appended = false;
      try {
        appended = awakeAppendOnce(r.sec, r.at);
      } catch (e) {
        if (window.__silent) window.__silent(e, 'awake_rec:append');
        return false;
      }
      if (appended) awakeRequestLogRefresh();
      return appended;
    })
    .catch(function () {
      /* 理论上到不了（awakeBridgeCall 从不 reject），但 Promise 链上留一个兜底
         比让一次异常冒到全局更安全：这条链没有任何 UI 在等它。 */
      AWAKE_TAKING = false;
      return false;
    });
}

/**
 * 包一层 `renderLogs`：进记录页时顺手把账收了。
 *
 * 为什么包而不是在 `ui_log.js` 里加一行调用：`ui_log.js` 是 0.6 就在的文件，
 * 被 100+ 处依赖；清醒记录这件事必须能**整块删掉**（PRD 里这是 P1 功能），
 * 包在调用点上就等于把删除成本摊到别人的文件里。包一层的话，删掉本文件即还原。
 */
function awakeWrapRenderLogs() {
  if (AWAKE_LOG_WRAPPED) return;
  if (typeof renderLogs !== 'function') return;
  var orig = renderLogs;
  if (orig.__awakeWrapped) {
    AWAKE_LOG_WRAPPED = true;
    return;
  }
  var wrapped = function () {
    var out = orig.apply(this, arguments);
    /* 渲染之后再去拉：本次拉到的记录留到"下一次"渲染出现是不行的 ——
       所以 awakeTake 成功后会自己再画一次（awakeRequestLogRefresh）。
       放在渲染之后而不是之前，是因为渲染先跑完用户才看得见这一帧，
       不会出现"列表空了一帧再填上"的闪动。 */
    if (!AWAKE_IN_REFRESH) awakeTake();
    return out;
  };
  wrapped.__awakeWrapped = true;
  renderLogs = wrapped;
  AWAKE_LOG_WRAPPED = true;
}

/** 回前台也收一次账（用户在目标 App 里点了 ■ 之后回到这里，页面并没有重载）。 */
function awakeOnVisible() {
  if (document.visibilityState && document.visibilityState !== 'visible') return;
  awakeTake();
}

/** 把三个钩子挂上（幂等：重复调用不会重复注册监听）。 */
function awakeBindHooks() {
  awakeWrapRenderLogs();
  if (!awakeBindHooks.__bound) {
    awakeBindHooks.__bound = true;
    try {
      document.addEventListener('visibilitychange', awakeOnVisible);
    } catch (e) {
      if (window.__silent) window.__silent(e, 'awake_rec:bindVisible');
    }
  }
}

/** 页面就绪：先挂钩子，再收一次账（数据可能还没回来 → 那次会自己 no-op）。 */
function awakeBoot() {
  awakeBindHooks();
  awakeTake();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', awakeBoot);
} else {
  awakeBoot();
}

/* 本地复核 / QA 用的手动入口（§5.3 已登记，B 会写进 window_whitelist.json）。 */
window.__awakeTake = function () {
  return awakeTake();
};
