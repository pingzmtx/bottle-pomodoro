// @layer: L2
/* ============================================================
 * 0.8 · R3「系统闹钟与日历」—— 桥这一侧（计划卡上那两个按钮的全部逻辑）
 * 职责：能力探测缓存 / 字段取舍（calPayLoad、alarmPayLoad）/ 两个按钮的三态 /
 *       cal.write 的 pending 轮询 / 删计划时顺带删日程
 * 症状：按钮点了没反应 · 改期后日历里多一条 · 授权了按钮还是灰 · 计划删了日程还在
 * 函数索引（TOC）：planSysBridge/planSysParseCap/planSysCap/planSysKey/planSysNow/calPayLoad/calDayPlans/calDayIds/planSysDayIdList/alarmPayLoad/planSysTodo/planSysAlarmBtn（+19 更多）
 *
 * ── 三条不许改的口径 ─────────────────────────────────────────
 *
 * ① **闹钟只建一次**：系统不提供查/改/删的接口，所以"加过没有"只能靠
 *    `t.alarmAt === t.remindAt` 这个自记的事实判断（改提醒时间 → 两者不等 → 按钮回到可点）。
 * ② **日历靠 eventId 去重**：`t.calEventId` 随计划一起落盘；原生那边两级去重
 *    （先按 id、查不到再按标题+开始时刻），所以重装/手删都不会产生第二条（C-13/C-14）。
 * ③ **能力探测只问一次**：`sys.cap` 的结果缓存在内存里（不落盘），页面重载才重问。
 *    写死一份"支持列表"一定有一天会骗人（用户可能没有时钟 App、可能拒绝过权限）。
 *
 * ── 「已写进日历」不许只看 eventId（0.9 修的假状态）─────────────
 *
 * `t.calEventId > 0` 只说明"我们曾经写进去过一条"，不说明它还在。用户在系统日历里
 * 把那条删掉之后 id 还留着，按钮就永远显示「已写进日历」—— 用户的反馈原话是
 * 「我都把它删了，它还是显示已写入日历」。现在 [`planSysVerifyWritten`] 拿
 * `cal.exists` 回系统里**挨条核对**，确认没了才清零，按钮自己回到「📅 写进日历」。
 *
 * 三种"查不到"必须分开处理（细节见原生 `PlanBridge` 头注释）：
 * **只有 `ok|0` 清零**；`err|no_cal`、`err|no_perm`、桥不可用、异常 → **一律不清零**。
 * 权限被撤销不代表事件没了；`err|no_cal`（未选日历 / 换过日历 / 老壳）更不代表 ——
 * 清了 `calEventId` 而旧事件仍躺在系统日历里，用户再点一次「写进日历」，
 * 原生按新的 `CALENDAR_ID` 查不到旧的那条，就会**新建一条重复日程**。
 * 宁可显示旧状态，也不能把一个有效事件标成未写入。
 *
 * ── 循环计划写成一条重复日程（0.9 修的"只写今天"）───────────────
 *
 * `calPayLoad` 只把 `t.repeat` **原样**带给原生，RRULE 的生成在原生 `PlanRules.rruleOf`
 * 一处（`FREQ=WEEKLY;BYDAY=…` / `FREQ=MONTHLY;BYMONTHDAY=…` / `;UNTIL=…Z`）。
 * 前端**不拼 RRULE 字符串**：两份规则实现一定会分叉，而分叉的表现就是
 * "App 里说每周一三五，日历里落在别的天"。
 *
 * ── 单日覆盖跟着一起走（0.9 修的"日历比 App 慢半天"）─────────────
 *
 * App 的排期有两层：`t.blocks` 是**模板**（每天默认那一套），`t.dayPlan[d]` 是
 * **某天单独一套**（点 📌 上的 × 就删掉覆盖、回到模板）。日历必须一模一样，
 * 而不是"按天展开未来 N 天"（用户明确拒绝"每天一条"）：
 *
 * ```
 * 模板          → 一条重复日程（DTSTART + RRULE）
 * 某天改过      → 那天进 EXDATE（模板那次不显示）+ 一条单次事件（改后的时间）
 * 点 × 恢复模板 → 那天从 EXDATE 和单次事件里一起消失，模板那次自然回来
 * ```
 *
 * 网页只带两样东西（换算全在原生 `PlanRules.exdateOf`）：`dayPlans`（`t.dayPlan`
 * 里今天及未来的项）与 `dayIds`（上次回包给的例外事件 id）。原生先删 `dayIds` 里的
 * 旧事件、再按 `dayPlans` 写新的，回 `ok|<主事件 id>|<新 dayIds JSON>`。
 * 写入口之后会调 [planSysAutoSync]，但它**只跟随已有 `calEventId` 的计划**。
 *
 * ── `err|pending` 是唯一"再问一次就有结果"的回包 ──────────────
 *
 * 桥是同步的（一次 call 立即回包），而权限框/选日历框是异步的。原生的答复是
 * 「我正弹着框」→ `err|pending`。这里据此**每 1.2 秒重问一次 `cal.write`**，
 * 最多问 25 次（≈30 秒）：用户授权并选完日历之后，下一次重问就会真的写进去。
 * 这不是轮询服务器，问的是本机 prefs，代价可以忽略；换来的好处是
 * **用户点一次按钮 + 授权 + 选日历，按钮自己就变成「已写进日历」**（C-8 要的样子）。
 * ============================================================ */

/** `sys.cap` 的结果：`{alarm, calendar, ready}`。`ready=false` = 还没问回来。 */
var PLAN_CAP = null;

/** 探测只发一次（页面重载才会重发）。 */
var PLAN_CAP_TASK = null;

/** 同一时刻只处理一条写入（连点两下不该开两条写入流程）。 */
var PLAN_CAL_BUSY = false;

/** pending 时重问的间隔 / 次数上限（≈30 秒，覆盖"看权限框 + 挑日历"的正常耗时）。 */
var PLAN_POLL_MS = 1200;
var PLAN_POLL_MAX = 25;

/**
 * 自动跟随时的 pending 上限：**故意比用户点按钮时小得多**。用户点按钮是在等；
 * 自动跟随他根本没在看，挂 30 秒轮询还会把 `PLAN_CAL_BUSY` 一直占着，之后所有写入
 * （包括用户自己点按钮）都被静默丢掉。3 次（≈3.6 秒）够覆盖"正好在选日历"那一瞬。
 */
var PLAN_AUTO_POLL_MAX = 3;

/** `dayPlans` 最多带多少天（与原生 `PlanBridge.MAX_DAY_PLANS`、`TODO_DAYPLAN_MAX_DAYS` 同数）。 */
var PLAN_DAY_MAX = 60;

/** 写进日历的备注（与 `PlanRules.CAL_DESC` 同一句，C140 用例把两边钉在一起）。 */
var PLAN_CAL_DESC = '瓶子专注 · 计划';

/** 核对"已写进日历"的节流间隔：渲染很频繁，不能让每次 repaint 都去打桥。 */
var PLAN_VERIFY_MS = 15000;

/** 上次核对时刻（0 = 从没核对过；`force=true` 绕过它）。 */
var PLAN_VERIFY_LAST = 0;

/** 正在进行的核对（同一时刻只跑一轮，连切两次前台不该跑两遍）。 */
var PLAN_VERIFY_TASK = null;

/** 渲染后延后多久核对（`planSysRepaint` 之后的那一次）。 */
var PLAN_VERIFY_DEBOUNCE_MS = 2000;

/** 上面那条延时的句柄（新的渲染把旧的顶掉，典型 debounce）。 */
var PLAN_VERIFY_TIMER = null;

/**
 * 发一条桥命令，等它的 `line`（拿不到就 null）。
 *
 * 与清醒记录桥各写一份、**刻意不互相依赖**：这两个功能要能各自整块删掉。
 * 不抛、不 reject —— 调用点都在渲染 / 点击路径上，一个未捕获的 rejection 会把
 * 后面的渲染全带掉。
 */
function planSysBridge(cmd, payload) {
  return new Promise(function (resolve) {
    var br = window.__bottleBridge;
    if (!br || typeof br.call !== 'function') { resolve(null); return; }
    var p;
    try {
      p = br.call(cmd, payload || {});
    } catch (e) {
      if (window.__silent) window.__silent(e, 'plan_sys:call');
      resolve(null);
      return;
    }
    if (!p || typeof p.then !== 'function') { resolve(null); return; }
    p.then(
      function (r) { resolve(r && typeof r.line === 'string' ? r.line : null); },
      function () { resolve(null); }
    );
  });
}

/** `cap|1|0` → `{alarm:1, calendar:0, ready:true}`；解不出 → 全 0 且 ready=false。 */
function planSysParseCap(line) {
  if (!line || line.indexOf('cap|') !== 0) return null;
  var p = line.split('|');
  if (p.length < 3) return null;
  return { alarm: p[1] === '1' ? 1 : 0, calendar: p[2] === '1' ? 1 : 0, ready: true };
}

/**
 * 能力探测（内存缓存；`force=true` 强制重问）。
 *
 * 什么时候需要重问：一次 `err|no_perm` / `err|no_cal` 之后 —— 权限与"有没有可写日历"
 * 都可能刚刚变了（用户去系统设置授了权、加了日历账户），不重问的话按钮会一直灰着。
 */
function planSysCap(force) {
  if (!force && PLAN_CAP && PLAN_CAP.ready) return Promise.resolve(PLAN_CAP);
  if (PLAN_CAP_TASK) return PLAN_CAP_TASK;
  PLAN_CAP_TASK = planSysBridge('sys.cap', {}).then(function (line) {
    PLAN_CAP_TASK = null;
    var cap = planSysParseCap(line);
    // 拿不到（无桥 / 老版本 / 超时）→ 两个能力都当没有：宁可不显示按钮，
    // 也不摆一个点了没反应的假按钮（PRD C5①）。
    PLAN_CAP = cap || { alarm: 0, calendar: 0, ready: true };
    return PLAN_CAP;
  });
  return PLAN_CAP_TASK;
}

/** `YYYY-MM-DD HH:MM` / `YYYY-MM-DDTHH:MM` → 统一的比较键（空格形式，15/16 位都收）。 */
function planSysKey(s) {
  var n = (typeof normDT === 'function') ? normDT(s) : String(s == null ? '' : s).trim().replace('T', ' ');
  return n ? n.slice(0, 16) : '';
}

/** 现在（与 [planSysKey] 同一种形状，可以直接字符串比大小）。 */
function planSysNow() {
  var d = new Date();
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0') + ' ' +
    String(d.getHours()).padStart(2, '0') + ':' +
    String(d.getMinutes()).padStart(2, '0');
}

/**
 * **日历写入的载荷（唯一取舍处）**：主段优先，没有主段就用提醒时刻；两个都没有 → null。
 *
 * 与原生的分工：这里只决定"有哪些东西"，归一化（+30 分钟兜底、空标题、脏时间）
 * 全在 `PlanRules.map()` 里做 —— 两边各写一份归一化必然分叉，而分叉的表现是
 * "按钮说能写、写进去的却是 0 分钟事件"。
 *
 * ## 单日覆盖（`t.dayPlan`）怎么带走
 *
 * `blockStart` / `blockEnd` / `repeat` = 模板首段 + 循环规则（主事件 `DTSTART + RRULE`）；
 * `dayPlans` = 覆盖日 + 那天的段 → 该日进 `EXDATE` + 每段一条单次事件；
 * `dayIds` = 上次回包给的例外事件 id（原生先删旧的，再写新的）。
 *
 * `dayPlans` 用 `todoDayPlanNormAll` 取（**不自己遍历 `t.dayPlan`**）：那份清洗口径
 * 同时服务计划/习惯与日程表渲染，抄一份就迟早出现"日历里那天有、屏幕上没有"。
 * 这里只多做它不做的一件事：**滤掉过去的日子**。
 */
function calPayLoad(t) {
  if (!t || typeof t !== 'object') return null;
  var blocks = (typeof todoBlocksOf === 'function') ? todoBlocksOf(t, appData.settings) : [];
  var b0 = (blocks && blocks.length) ? blocks[0] : null;
  var start = planSysKey(b0 ? b0.start : '') || planSysKey(t.remindAt);
  if (!start) return null;
  return {
    title: String(t.title == null ? '' : t.title).trim(),
    desc: PLAN_CAL_DESC,
    blockStart: b0 ? String(b0.start || '') : '',
    blockEnd: b0 ? String(b0.end || '') : '',
    remindAt: String(t.remindAt || ''),
    /* 循环规则**原样**带走（不在这里拼 RRULE，归一化归原生）；null = 一次性事件 */
    repeat: t.repeat || null,
    /* 某天单独一套 → 例外日（见上面那张表） */
    dayPlans: calDayPlans(t),
    dayIds: calDayIds(t)
  };
}

/**
 * `t.dayPlan` → `[{date, blocks:[{start,end}]}]`（今天及未来 / 日期升序 / ≤60 天）。
 * 升序截断 = 先保最近的 60 天（`EXDATE` 与例外事件按日期一一对应，取哪 60 天决定
 * 哪些覆盖能落进日历），与"这周先改两天"的用法一致。
 */
function calDayPlans(t) {
  if (!t || typeof t !== 'object') return [];
  if (typeof todoDayPlanNormAll !== 'function') return [];
  var all = todoDayPlanNormAll(t);
  var today = planSysNow().slice(0, 10);
  var dates = Object.keys(all).sort();
  var out = [];
  for (var i = 0; i < dates.length; i++) {
    if (out.length >= PLAN_DAY_MAX) break;
    var ds = String(dates[i] || '').slice(0, 10);
    if (ds < today) continue;                    /* 过去的日子不写（已经过去了） */
    var segs = all[ds];
    if (!segs || !segs.length) continue;
    var bs = [];
    for (var j = 0; j < segs.length; j++) {
      var b = segs[j];
      if (!b) continue;
      /* 段内字段**原样**带走（归一化归原生 PlanRules.map，与 blockStart 同一条口径） */
      bs.push({ start: String(b.start == null ? '' : b.start), end: String(b.end == null ? '' : b.end) });
    }
    if (!bs.length) continue;
    out.push({ date: ds, blocks: bs });
  }
  return out;
}

/** `t.calDayIds` → 原样对象（脏值一律当"没有"：原生只认 `{date:[id…]}`）。 */
function calDayIds(t) {
  var v = t && t.calDayIds;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  return v;
}

/** `t.calDayIds` 里所有例外事件 id（扁平；删计划时一起交给原生）。 */
function planSysDayIdList(t) {
  var o = calDayIds(t);
  var keys = Object.keys(o);
  var out = [];
  for (var i = 0; i < keys.length; i++) {
    var v = o[keys[i]];
    if (Array.isArray(v)) {
      for (var j = 0; j < v.length; j++) {
        var n = Number(v[j]);
        if (n > 0) out.push(n);
      }
    } else {
      var one = Number(v);
      if (one > 0) out.push(one);
    }
  }
  return out;
}

/**
 * **闹钟的载荷**：提醒时刻 → 时/分 + 标签。没有提醒 / 解不出 → null。
 *
 * `at` 是归一化后的时刻串，用来跟 `t.alarmAt` 比"加过没有"（口径 ①）。
 */
function alarmPayLoad(t) {
  if (!t || !t.remindAt) return null;
  var at = planSysKey(t.remindAt);
  var m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(at);
  if (!m) return null;
  var hour = Number(m[4]);
  var minute = Number(m[5]);
  if (!(hour >= 0 && hour <= 23) || !(minute >= 0 && minute <= 59)) return null;
  return {
    hour: hour,
    minute: minute,
    at: at,
    label: String(t.title == null ? '' : t.title).trim()
  };
}

/** 按 id 取计划（跨类型 id 用 idEq 配对，与全站一致）。 */
function planSysTodo(id) {
  var list = (appData && appData.todos) || [];
  var eq = (typeof idEq === 'function') ? idEq : null;
  for (var i = 0; i < list.length; i++) {
    var x = list[i];
    if (!x) continue;
    if (eq ? eq(x.id, id) : x.id === id) return x;
  }
  return null;
}

/**
 * 「⏰ 加到手机闹钟」按钮的 HTML（渲染在计划卡的提醒行里）。
 *
 * 三条状态：
 * - 不渲染：设备上没有时钟 App（C5①），或这条计划根本没有提醒时刻；
 * - 置灰：提醒时刻已经过去（C1②，点了会提示"先设一个未来的提醒");
 * - 「已加到闹钟」：`t.alarmAt` 与当前提醒时刻相等（C1⑤，再点只提示去时钟 App 改/删）。
 */
function planSysAlarmBtn(t) {
  if (!PLAN_CAP || !PLAN_CAP.ready || !PLAN_CAP.alarm) return '';
  var pay = alarmPayLoad(t);
  if (!pay) return '';
  var added = planSysKey(t.alarmAt) === pay.at;
  var future = pay.at > planSysNow();
  var off = !added && !future;
  var title = added
    ? '系统闹钟只能新建，请到时钟 App 里改/删'
    : (future ? '把这个提醒加进系统时钟（时/分和标题已预填）' : '先设一个未来的提醒时间');
  var label = added ? '⏰ 已加到闹钟' : '⏰ 加到手机闹钟';
  return '<button class="btn-small tf-sys tf-sys-alarm' + (off ? ' is-off' : '') +
    (added ? ' is-done' : '') + '" onclick="event.stopPropagation();planSysAlarm(' + idArg(t.id) +
    ')" title="' + escapeHtml(title) + '" aria-label="加到手机闹钟">' + label + '</button>';
}

/**
 * 「📅 写进日历」按钮的 HTML（渲染在 `.tf-actions` 里）。
 *
 * 不渲染：能力还没探测回来（无壳 / 首帧）。
 *
 * 四条状态：写入过（`t.calEventId > 0`）/ 需权限且被拒（C-7，重进 App 仍灰）/
 * 没有可写的日历 / 没排期（C-6）。四者都置灰但**原因不同**，原因写在 `title` 里。
 */
function planSysCalBtn(t) {
  var cap = PLAN_CAP;
  /* 能力未知（还没有壳 / 探测还没回来）→ **不渲染**。
     与闹钟那颗同一条规矩：宁可晚 1 帧出现，也不摆一个点了没人接的按钮。
     注意这里只挡"未知"：`cap.calendar===0`（设备上真没有可写日历）仍要渲染成置灰态，
     因为那颗灰按钮的文字/原因是用户唯一能看到的指路牌（"去系统日历里加一个账户"）。 */
  if (!cap || !cap.ready) return '';
  var pay = calPayLoad(t);
  var denied = !!(appData && appData.settings && appData.settings.planCalDenied);
  var written = !!(t && t.calEventId && Number(t.calEventId) > 0);
  var noCal = !cap.calendar;
  var off = !pay || denied || noCal;
  var title = !pay
    ? '先给这条计划排个时间（或设一个提醒），才能写进日历'
    : (denied
      ? '需要日历权限：到「设置 → 闹钟与日历」里授权后重试'
      : (noCal
        ? '这台设备上没有可写的日历（去系统日历里加一个账户）'
        : (written ? '再点一次会更新日历里的同一条日程' : '把这个时段写进系统日历')));
  var label = written ? '📅 已写进日历' : '📅 写进日历';
  return '<button class="btn-small tf-sys tf-sys-cal' + (off ? ' is-off' : '') +
    (written ? ' is-done' : '') + '" onclick="event.stopPropagation();planSysCal(' + idArg(t.id) +
    ')" title="' + escapeHtml(title) + '" aria-label="写进日历">' + label + '</button>';
}

/**
 * 弹一句提示（走 UIFX 门面）。
 *
 * 为什么必须绕一层：`showToast` 是 UI 能力，非 UI 文件裸调会被 eubound 判红
 * （与 `awake_rec.js` 同一条规矩）。绕门面的额外好处是**没有 UI 时静默降级** ——
 * 日历/闹钟这些"出站"动作不该因为弹不出 toast 就整条失败。
 */
function planSysToast(msg) {
  var f = window.UIFX;
  if (f && typeof f.showToast === 'function') f.showToast(msg);
}

/** 重画计划列表（同样绕 UIFX：拿不到就什么都不做，下次渲染自然会画对）。 */
function planSysRepaint(why) {
  var f = window.UIFX;
  if (!f || typeof f.renderTodos !== 'function') return;
  try { f.renderTodos(); } catch (e) { if (window.__silent) window.__silent(e, why); }
  /* 画完 2 秒再核对一遍"已写进日历"是否还成立（用户可能刚在系统日历里删掉）。
     debounce 而不是立刻打桥：`renderTodos` 在滚动/勾选时会被频繁调用。 */
  planSysVerifyNudge();
}

/**
 * 挨条核对「已写进日历」的那些计划：系统里那条事件**还在不在**。
 *
 * ## 为什么需要它（0.9 修的假状态）
 *
 * 按钮此前只凭 `t.calEventId > 0` 判断，而那个 id 是我们自己记的账 —— 用户在系统日历里
 * 把事件删掉之后账还留着，按钮永远显示「📅 已写进日历」。用户的原话："我都把它删了，
 * 它还是显示已写入日历。" 现在以**系统里那条事件还在不在**为准（`cal.exists`）。
 *
 * ## 三种"查不到"必须区别对待
 *
 * | 回包 | 清零？ | 为什么 |
 * |---|---|---|
 * | `ok|0` | ✅ | 查过库，那条在**整个系统日历**里确实没了 —— 连带把 `t.calDayIds` 里的例外日事件删掉再销账 |
 * | `err|no_cal` | ❌ | 未选日历 / 换过日历（老壳才可能回）—— 旧事件可能还在，清了重写会重复 |
 * | `err|no_perm` | ❌ | 权限被撤销 ≠ 事件没了；再授权就能看到 |
 * | `null`（无桥 / 老壳 / 异常） | ❌ | 不知道就**不动账**，宁可显示旧状态 |
 *
 * 后三行是同一条原则：把"不知道"当"没有"，用户那条**好好躺在日历里**的计划
 * 会被标成未写入，他再点一次按钮就是日历里多一条重复日程 —— 修一个假状态换来一堆
 * 重复日程，比原来的 bug 更糟。`err|no_cal` 尤其危险：它恰好出现在"用户刚点了
 * 忘记日历选择 / 换了日历"的时候，而那一刻旧事件一条都没少。
 *
 * ## 零点击自愈
 *
 * 清零之后 `planSysCalBtn` 的 `written` 自然变 false，按钮自己回到「📅 写进日历」，
 * 不需要用户"再点一次才刷新"。
 *
 * ## 销账必须**成对**（0.9.1 修的 P1）
 *
 * 主事件没了不等于"日历里干净了"：单日改期写出去的是**独立的一次性事件**（没有
 * `ORIGINAL_ID` 关系，Provider 不会连带删），所以只把 `t.calEventId = 0` 会留下一个
 * 孤零零的改期事件 —— 计划卡说"没写过日历"，用户日历里却躺着一条说不清来历的日程。
 * 因此判定"主事件没了"时：**先按 `t.calDayIds` 删例外日事件，再把两个字段一起清掉**；
 * 删不掉（没权限 / 日历被删）也照样清账，否则按钮会永远显示"已写入"却点不开。
 * 失败只走 `__silent`，不弹 toast —— 用户这一刻什么都没操作，弹框他也不知道该干什么。
 *
 * ## 触发点（三处，都不需要用户点按钮）
 *
 * 1. `planSysBoot` 能力探测成功后一次（一进页面就是正确状态）；
 * 2. `visibilitychange` 回到前台时一次 —— 用户去系统日历删完再切回来，正好命中；
 * 3. `planSysRepaint` 之后 debounce 2 秒一次（页面内的增删改之后）。
 *    这条不 `force`，靠 [PLAN_VERIFY_MS] 把频率压在 15 秒一次。
 *
 * @param {boolean} force 绕过 15 秒节流（回前台 / 启动这种"值得立刻查一次"的时机）
 * @returns {Promise<number>} 被清零的条数（调用点忽略它；用例靠它断言，别删）
 */
function planSysVerifyWritten(force) {
  if (PLAN_VERIFY_TASK) return PLAN_VERIFY_TASK;
  var now = Date.now();
  if (!force && (now - PLAN_VERIFY_LAST) < PLAN_VERIFY_MS) return Promise.resolve(0);
  PLAN_VERIFY_LAST = now;

  var list = (appData && appData.todos) || [];
  var items = [];
  for (var i = 0; i < list.length; i++) {
    var t = list[i];
    if (!t) continue;
    var eid = Number(t.calEventId);
    if (eid > 0) items.push({ t: t, id: eid });
  }
  /* 一条都没写过 → 不打桥（绝大多数用户是这个状态，别为它发一轮命令） */
  if (!items.length) { PLAN_VERIFY_TASK = null; return Promise.resolve(0); }

  /** 销账：主 id 与例外日 id **一起**清（见上面「销账必须成对」）。 */
  function wipe(t) {
    t.calEventId = 0;
    /* delete 而不是留 `{}`：空对象会让 `calPayLoad` 以为"有账要带"，
       而同步路径又要逐层判空 —— 没有的东西就不该存在。 */
    delete t.calDayIds;
  }

  /**
   * 主事件已经没了 → 先删掉它留下的例外日事件，再销账。
   *
   * 例外日事件是**独立的一次性事件**（不是主事件的实例行），主事件被用户在系统日历里
   * 删掉时它们不会跟着消失；不删就是用户日历里几个"幽灵改期"。
   * 删除失败（`err|no_perm` / 没日历 / 老壳不认识）**也照样销账**：主事件都没了，
   * 继续显示"已写入"只会让用户以为还能点开它。失败只记账，不弹 toast。
   */
  function dropDayEvents(t, id) {
    if (!planSysDayIdList(t).length) { wipe(t); return Promise.resolve(); }
    return planSysBridge('cal.delete', { eventId: id, dayIds: calDayIds(t) }).then(function (line) {
      if (!line || line.indexOf('ok|') !== 0) {
        if (window.__silent) {
          window.__silent(new Error('plan_sys:dayIds not deleted: ' + line), 'planSysVerifyWritten:dayIds');
        }
      }
      wipe(t);
    }, function (e) {
      if (window.__silent) window.__silent(e, 'planSysVerifyWritten:dayIds');
      wipe(t);
    });
  }

  /* 逐条串行：桥是同步的，但 Promise 链串起来才能保证"一次只问一条"，
     而且回包顺序与清零顺序一致（排查日志时不用猜哪条是哪条）。 */
  var chain = Promise.resolve(0);
  items.forEach(function (it) {
    chain = chain.then(function (cleared) {
      return planSysBridge('cal.exists', { eventId: it.id }).then(function (line) {
        /* 只有 `ok|0`（原生查过库、整个系统日历里确实没有）才清零。
           `err|no_cal` 也**不清**：它意味着"没选日历 / 换过日历 / 老壳不认识"，
           而那一刻旧事件很可能还躺在系统日历里 —— 清了 `calEventId` 再点「写进日历」，
           原生按新的 CALENDAR_ID 查不到旧的那条，就会新建一条**重复日程**。
           `err|no_perm`、桥不可用、异常同理（"不知道"≠"没有"）。 */
        var gone = (line === 'ok|0');
        /* 再比一次 id：这一轮问的过程中用户可能已经重点了一次按钮
           （`t.calEventId` 换成了新的一条），那就不许把新的那条清掉。 */
        if (gone && Number(it.t.calEventId) === it.id) {
          return dropDayEvents(it.t, it.id).then(function () { return cleared + 1; });
        }
        return cleared;
      });
    });
  });

  PLAN_VERIFY_TASK = chain.then(function (cleared) {
    PLAN_VERIFY_TASK = null;
    if (cleared > 0) {
      try { saveData(); } catch (e) { if (window.__silent) window.__silent(e, 'plan_sys:verifySave'); }
      planSysRepaint('plan_sys:verify');
    }
    return cleared;
  }, function (e) {
    // 任何异常都不清零、不落盘（"不知道"≠"没有"）
    PLAN_VERIFY_TASK = null;
    if (window.__silent) window.__silent(e, 'plan_sys:verify');
    return 0;
  });
  return PLAN_VERIFY_TASK;
}

/** 渲染之后延后核对（debounce；不 force，节流在 [planSysVerifyWritten] 里）。 */
function planSysVerifyNudge() {
  if (PLAN_VERIFY_TIMER) clearTimeout(PLAN_VERIFY_TIMER);
  PLAN_VERIFY_TIMER = setTimeout(function () {
    PLAN_VERIFY_TIMER = null;
    planSysVerifyWritten(false);
  }, PLAN_VERIFY_DEBOUNCE_MS);
}

/**
 * 回到前台：**用户去系统日历删完再切回来**的那一下。
 *
 * `force=true` 绕过节流 —— 这正是用户反馈的场景，晚 15 秒才更新等于没修。
 * 代价是"频繁切前后台会多打几次本机查询"，可接受（一次一条 `_ID` 查询）。
 */
function planSysOnVisible() {
  if (document.visibilityState && document.visibilityState !== 'visible') return;
  planSysVerifyWritten(true);
}

/**
 * 记「日历权限被拒过」这枚开关（C-7：重进 App 按钮仍灰）。
 *
 * 写的是 `settings.planCalDenied`（T01 就落好的键），落盘走 `saveData()`。
 * 为什么**不**走 `UIFX.saveSettings()`：那个函数会从设置页 DOM 上读 36 个控件再写回，
 * 而调用这里时用户多半正停在计划页 —— 设置页的输入框要么不存在、要么是上次渲染的旧值，
 * 一次"写进日历"就可能顺手把设置改回旧样。这里只改一个键，没有理由去碰那 36 个。
 * 只用内存改 + 落盘：不 save 的话杀进程再进来这枚标记就没了，按钮会重新变成可点。
 */
function planSysSetDenied(v) {
  if (appData && appData.settings) appData.settings.planCalDenied = !!v;
  try {
    if (typeof saveData === 'function') saveData();
  } catch (e) { if (window.__silent) window.__silent(e, 'plan_sys:setDeniedSave'); }
}

/** 等一会儿（pending 轮询用；不引入任何调度器）。 */
function planSysSleep(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

/**
 * 收起一次写入流程（成功/失败/放弃都要走这里，否则按钮永远卡在"正在写"）。
 * 顺序：先清 busy 再重画 —— 反过来新按钮会带着旧的 busy 状态。
 *
 * @param {boolean} quiet 自动跟随那一档：**不弹 toast、不重画**（用户可能正在编辑面板里
 *        打字，`renderTodos()` 会重建整行、把输入焦点和光标一起丢掉）。
 */
function planSysCalDone(t, ok, msg, quiet) {
  PLAN_CAL_BUSY = false;
  if (!quiet) {
    if (msg) planSysToast(msg);
    if (t) {
      // 只重画这一条：整页重画会丢输入焦点（用户可能正在改另一条计划的备注）
      planSysRepaint('plan_sys:calDone');
    }
    if (!ok) {
      // 失败后重问一次能力：权限/日历状态可能刚变过，按钮的灰态要跟着变
      planSysCap(true);
    }
  }
}

/**
 * 解析 `cal.write` 的 `ok` 回包：`ok|<mainId>`（老壳）或 `ok|<mainId>|<dayIdsJson>`。
 * 按**前两个** `|` 切：第三段是 JSON，"按位置切"不该依赖"JSON 里恰好没有 `|`"。
 *
 * @returns {{ok:boolean, mainId:number, dayIds:Object|null}} `dayIds=null` = 没有第三段
 *          （老壳 / 没覆盖过），调用方据此**不动** `t.calDayIds`。
 */
function planSysParseCalOk(line) {
  if (!line || line.indexOf('ok|') !== 0) return null;
  var i1 = line.indexOf('|');
  var i2 = line.indexOf('|', i1 + 1);
  var head = i2 < 0 ? line.slice(i1 + 1) : line.slice(i1 + 1, i2);
  var rest = i2 < 0 ? '' : line.slice(i2 + 1);
  var mainId = Number(head) || 0;
  var dayIds = null;
  if (rest) {
    try {
      var o = JSON.parse(rest);
      if (o && typeof o === 'object' && !Array.isArray(o)) dayIds = o;
    } catch (e) {
      // 解析不了 = 当作"没有第三段"（宁可下次同步重建，也不要把账记错）
      if (window.__silent) window.__silent(e, 'plan_sys:dayIds');
    }
  }
  return { ok: true, mainId: mainId, dayIds: dayIds };
}

/**
 * 「📅 写进日历」（onclick 落点）。`silent=true` 是自动跟随时走的静默档。
 *
 * 一次写入 = 主事件（模板 + RRULE + EXDATE）+ 全部例外日事件。原生按"先删旧例外、
 * 再写新例外"的顺序做，网页只要把上一次的 `t.calDayIds` 带回去 —— 它不知道也
 * 不需要知道哪条事件该死。
 */
function planSysCal(id, silent) {
  var t = planSysTodo(id);
  var quiet = !!silent;
  if (!t) return Promise.resolve(false);
  var pay = calPayLoad(t);
  if (!pay) { if (!quiet) planSysToast('先给这条计划排个时间'); return Promise.resolve(false); }
  if (PLAN_CAL_BUSY) return Promise.resolve(false);
  PLAN_CAL_BUSY = true;

  var pollMax = quiet ? PLAN_AUTO_POLL_MAX : PLAN_POLL_MAX;
  var tries = 0;
  function attempt() {
    return planSysBridge('cal.write', {
      eventId: Number(t.calEventId) > 0 ? Number(t.calEventId) : 0,
      title: pay.title,
      desc: pay.desc,
      blockStart: pay.blockStart,
      blockEnd: pay.blockEnd,
      remindAt: pay.remindAt,
      /* 循环计划 → 一条重复日程（RRULE 由原生 `PlanRules.rruleOf` 生成）。
         不带这个字段 = 老行为（一次性），所以老壳收到也照旧能写。 */
      repeat: pay.repeat,
      /* 某天单独一套 → 例外日（EXDATE + 单次事件）。老壳忽略这两个字段，
         表现回到"模板照旧"，不会写坏东西。 */
      dayPlans: pay.dayPlans,
      dayIds: pay.dayIds
    }).then(function (line) {
      if (!line) { planSysCalDone(t, false, '日历没有响应，稍后再试', quiet); return false; }
      var r = planSysParseCalOk(line);
      if (r && r.ok) {
        if (r.mainId > 0) t.calEventId = r.mainId;
        /* 第三段没有（老壳）→ **不动** t.calDayIds：清掉它等于丢掉"哪几条例外事件
           是我们写的"这份账，下次同步会再写一遍、旧的那批就成了孤儿。 */
        if (r.dayIds) {
          if (Object.keys(r.dayIds).length) t.calDayIds = r.dayIds;
          else delete t.calDayIds;
        }
        planSysSetDenied(false);
        try { saveData(); } catch (e) { if (window.__silent) window.__silent(e, 'plan_sys:calSave'); }
        planSysCalDone(t, true, '已写进日历', quiet);
        return true;
      }
      if (line === 'err|pending') {
        // 原生正弹着权限框/日历列表：等它关，再问一次（这就是"点一次就成"的实现）
        tries++;
        if (tries >= pollMax) {
          planSysCalDone(t, false, '还没选好日历，稍后再点一次', quiet);
          return false;
        }
        return planSysSleep(PLAN_POLL_MS).then(attempt);
      }
      if (line === 'err|no_perm') {
        planSysSetDenied(true);
        try { saveData(); } catch (e) { if (window.__silent) window.__silent(e, 'plan_sys:calSave'); }
        planSysCalDone(t, false, '需要日历权限', quiet);
        return false;
      }
      if (line === 'err|no_cal') {
        planSysCalDone(t, false, '写不进去：去设置里重选一个日历', quiet);
        return false;
      }
      planSysCalDone(t, false, '这个时间写不进日历，检查一下开始/结束时间', quiet);
      return false;
    });
  }
  return attempt();
}

/**
 * **自动跟随**：已经写进过日历的计划，App 里改了排期/提醒/覆盖，日历跟着改
 * （"App 什么逻辑，日历什么逻辑"—— 不该让用户每次都回去点一遍「写进日历」）。
 *
 * ## 三条闸门（少一条就会变成"所有计划自动写日历"）
 *
 * 1. **`t.calEventId > 0`**：没写过的一律不自动写。用户从没同意过让这条计划出现在
 *    系统日历里，替他把全部计划写进去是冒犯（也会把日历刷满）。
 * 2. **`PLAN_CAP.calendar`**：设备上确实有可写日历（探测结果在内存里）。
 * 3. **`PLAN_CAL_BUSY`**：已有一次写入在跑 → 直接放弃。这不是节流，是防重入；
 *    被丢掉的那一次不用补 —— 下一次改动会带**最新的**完整状态再同步一遍。
 *
 * 失败一律**静默**：只记 `__silent`，不弹 toast、不重画（用户可能正在打字）。
 *
 * @returns {Promise<boolean>} 真的同步成功 → true（用例靠它断言"没写过就不发桥调用"）
 */
function planSysAutoSync(id) {
  var t = planSysTodo(id);
  if (!t) return Promise.resolve(false);
  if (!(Number(t.calEventId) > 0)) return Promise.resolve(false);
  if (!PLAN_CAP || !PLAN_CAP.ready || !PLAN_CAP.calendar) return Promise.resolve(false);
  if (PLAN_CAL_BUSY) return Promise.resolve(false);
  return planSysCal(id, true).then(function (ok) {
    if (!ok && window.__silent) {
      window.__silent(new Error('plan_sys:autoSync failed'), 'planSysAutoSync:' + String(id));
    }
    return !!ok;
  }, function (e) {
    if (window.__silent) window.__silent(e, 'planSysAutoSync:' + String(id));
    return false;
  });
}

/** 「⏰ 加到手机闹钟」（onclick 落点）。 */
function planSysAlarm(id) {
  var t = planSysTodo(id);
  if (!t) return Promise.resolve(false);
  var pay = alarmPayLoad(t);
  if (!pay) { planSysToast('先设一个未来的提醒时间'); return Promise.resolve(false); }
  if (planSysKey(t.alarmAt) === pay.at) {
    planSysToast('系统闹钟只能新建，请到时钟 App 里改/删');
    return Promise.resolve(false);
  }
  if (!(pay.at > planSysNow())) {
    planSysToast('先设一个未来的提醒时间');
    return Promise.resolve(false);
  }
  return planSysBridge('alarm.set', { hour: pay.hour, minute: pay.minute, label: pay.label })
    .then(function (line) {
      if (!line) { planSysToast('打不开时钟'); return false; }
      if (line.indexOf('ok|') === 0) {
        /* 记下"这一刻加过"：系统闹钟没有查/改/删接口，这是我们唯一能避免
           连点建出五条闹钟的办法（口径 ①）。 */
        t.alarmAt = pay.at;
        saveData();
        planSysRepaint('plan_sys:alarmSet');
        /* 刻意**不说**"设置成功"：`EXTRA_SKIP_UI=false` 拉起的系统界面，
           用户可能在里面按了取消，而我们收不到回调（见 AlarmIntent 类注释）。 */
        planSysToast('已打开系统时钟，保存后由系统设定');
        return true;
      }
      if (line === 'err|no_clock') {
        planSysToast('这台设备没有能新建闹钟的时钟应用');
        planSysCap(true);
        return false;
      }
      planSysToast('闹钟没有打开，稍后再试');
      return false;
    });
}

/**
 * 删一条计划时顺带删掉它的日历日程（C3② / C-11）。确认在 `ui_todo.js` 的删除弹窗里
 * （「同时删掉日历日程」那一行由 [planSysDeleteHint] 渲染），这里只负责真的删。
 *
 * `dayIds` 必须一起送：单日覆盖是**独立的单次事件**，只删主事件的话"某天改成 08:00"
 * 那几条会留在系统日历里 —— 计划都没了，用户看到的是几条说不清来历的幽灵日程。
 * 同理，**触发条件**不能只看 `calEventId > 0`：主事件被用户删掉之后只剩 `dayIds` 的
 * 计划也必须走这条路（判据在调用点与 [planSysDeleteHint] 里，两处故意同款）。
 *
 * 销账时两个字段**成对**清（`calEventId = 0` + `delete calDayIds`）：只清主 id 会留下
 * 一份指向已删事件的账，下次「写进日历」会把这些 id 原样带回去删，白打一轮桥。
 */
function planSysCalDelete(t) {
  if (!t) return Promise.resolve(false);
  var eid = Number(t.calEventId) > 0 ? Number(t.calEventId) : 0;
  var dayIds = calDayIds(t);
  if (!eid && !planSysDayIdList(t).length) return Promise.resolve(false);
  return planSysBridge('cal.delete', { eventId: eid, dayIds: dayIds }).then(function (line) {
    if (line && line.indexOf('ok|') === 0) {
      t.calEventId = 0;
      delete t.calDayIds;
      return true;
    }
    // 删不掉（日历没了 / 没权限）也不该拦住"删计划"这个动作本身
    return false;
  });
}

/**
 * 删除确认弹窗里那一行「同时删掉日历里的日程？」（C3②）。
 *
 * 为什么插 DOM 而不是改模板：`31_modals.html` 不在本任务的改动清单里，而这一行
 * 只在一个条件下出现（有计划写过日历）。插进去 / 摘掉都在本文件里，删掉本文件即还原。
 *
 * @return true = 插了一行（调用方据此读勾选状态）
 */
function planSysDeleteHint(t) {
  var modal = document.getElementById('deleteConfirmModal');
  if (!modal) return false;
  var old = document.getElementById('planDelCalRow');
  if (old && old.parentNode) old.parentNode.removeChild(old);
  if (!t) return false;
  if (!(Number(t.calEventId) > 0) && !planSysDayIdList(t).length) return false;
  var box = modal.querySelector('.modal-buttons');
  if (!box || !box.parentNode) return false;
  var row = document.createElement('label');
  row.id = 'planDelCalRow';
  row.setAttribute('style',
    'display:flex;align-items:center;gap:var(--sp-8);margin:0 0 var(--sp-14);' +
    'font-size:var(--fs-title);color:var(--text-light);line-height:1.5;cursor:pointer');
  var chk = document.createElement('input');
  chk.type = 'checkbox';
  chk.id = 'planDelCalChk';
  chk.checked = true;
  chk.setAttribute('style', 'width:18px;height:18px;flex-shrink:0');
  var txt = document.createElement('span');
  txt.textContent = '同时删掉日历里的这条日程';
  row.appendChild(chk);
  row.appendChild(txt);
  box.parentNode.insertBefore(row, box);
  return true;
}

/**
 * 启动：探测一次能力，回来之后重画列表（按钮的显隐由它决定）。
 *
 * 为什么不等用户点开计划卡再问：`sys.cap` 是一次本机查询（毫秒级），
 * 而"按钮在卡片展开后才出现"会让用户看到一次明显的跳变。开机问一次最省心。
 */
function planSysBoot() {
  planSysCap(false).then(function (cap) {
    if (!cap || !cap.ready) return;
    if (cap.alarm || cap.calendar) {
      planSysRepaint('plan_sys:boot');
    }
    /* 有日历能力就核对一次：上一次运行里被用户在系统日历删掉的那些事件，
       一进页面就该显示成「📅 写进日历」，而不是等他再点一次才发现。 */
    if (cap.calendar) planSysVerifyWritten(false);
  });
}

/* 回到前台核对一次（用户在系统日历里删完事件、切回 App 的最短路径）。 */
document.addEventListener('visibilitychange', planSysOnVisible);

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', planSysBoot);
} else {
  planSysBoot();
}

/* §5.3 的对外句柄（B 会写进 window_whitelist.json）。 */
window.__planSys = {
  cap: function (force) { return planSysCap(!!force); },
  alarmAddTo: function (id) { return planSysAlarm(id); },
  calWriteTo: function (id) { return planSysCal(id); },
  calDeleteFor: function (id) { return planSysCalDelete(planSysTodo(id)); }
};
