/*
 * 函数索引（TOC）：untombstone/_ensureContract/migrateDataContract/_objSigOf/__objSigSnapshot/__touchObjStamps/__objTs/__set__objSynced/saveData/saveDataNow/waitSaveQueue/_staleOtherInstance（+15 更多）
 */
// @layer: L1
/* ============================================================
 * engine_data_save.js · 由 engine_data.js 第 1456–2238 行连续段拆出（纯移动，不改逻辑）
 * 职责：数据契约迁移 / 脏检测签名 / saveData 落盘 / 备份校验与恢复
 * ============================================================ */

/* 撤销删除时摘掉墓碑：留着的话下一次同步合并会把刚恢复的记录当成已删清掉。 */
function untombstone(uid) {
  if (!uid || !Array.isArray(appData.tombstones)) return false;
  var before = appData.tombstones.length;
  appData.tombstones = appData.tombstones.filter(function (t) { return !(t && idEq(t.uid, uid)); });
  return appData.tombstones.length !== before;
}

/* 给一条老记录补契约字段。uid 必须是**确定性**的：同一条记录重复迁移得到同一个 uid，
   否则每次加载都会变，同步时会被当成新记录。 */
function _ensureContract(o, prefix, seen) {
  if (!o || typeof o !== 'object') return false;
  var changed = false;
  if (!o.uid) {
    /* 确定性派生：同一条记录每次迁移得到同一个 uid（否则同步会当成新记录反复创建）。
       ★ 但 id 本身**不保证唯一**（补记用 Date.now()+rand(1000)，同毫秒有 1/1000 概率撞），
         撞了的 legacy uid 会让两条不同记录在合并时被当成一条 —— 丢数据且无报错。
         所以这里按「首次出现占原名，后续加序号」去重：同一份数据重复迁移仍然稳定。 */
    var base = prefix + '_' + String(o.id != null ? o.id : 'x') + '_legacy_' + _deviceTag();
    var uid = base, n = 1;
    while (seen && seen[uid]) { n++; uid = base + '_' + n; }
    if (seen) seen[uid] = 1;
    o.uid = uid;
    changed = true;
  } else if (seen) {
    seen[String(o.uid)] = 1;
  }
  if (typeof o.updatedAt !== 'number' || !isFinite(o.updatedAt)) {
    /* 老记录没有编辑时间：退到「这条记录自己的时间」，比 0 更接近事实，
       也让「编辑过」和「没编辑过」在同步里有区分度。 */
    var t = Number(o.endTime || o.startTime || o.ts || 0);
    if (!t && o.createdAt) t = Date.parse(o.createdAt) || 0;
    o.updatedAt = t || 0;
    changed = true;
  }
  return changed;
}

/* 全量补齐（加载与导入共用）。幂等：跑多少次结果都一样。 */
function migrateDataContract() {
  if (!appData) return 0;
  _deviceTag();
  var n = 0;
  if (!Array.isArray(appData.tombstones)) appData.tombstones = [];
  if (!Array.isArray(appData.outbox)) appData.outbox = [];
  /* 同步自身状态的两个新键：老存档里没有 → 补空对象（形状兜底用 if !== 对象，
     不用 `??`：备份里写成 null / 数组时也能纠正回来）。 */
  if (!appData.syncPeers || typeof appData.syncPeers !== 'object' || Array.isArray(appData.syncPeers)) appData.syncPeers = {};
  if (!appData.mustDosAt || typeof appData.mustDosAt !== 'object' || Array.isArray(appData.mustDosAt)) appData.mustDosAt = {};
  /* seen 是全局去重表：不同集合的前缀不同，本来不会互相撞；
     共用一张表还能顺手挡住「导入两份数据导致前缀相同」的情况。 */
  var seen = Object.create(null);   /* uid 来自备份，用户可控：避免 __proto__ 键 */
  (appData.records || []).forEach(function (r) { if (_ensureContract(r, 'rec', seen)) n++; });
  /* ===== 修历史：起点与时长对不上的记录（2026-10-29）=====
     正计时 / 自由专注的 startTime 曾经存的是「最后一次继续」的时刻，而 effectiveSeconds
     是累计专注时长 —— 一次 31 分钟的专注会落成 21:40~21:49（8 分钟），日志自相矛盾。
     新记录已经在 savePomodoroRecord 里按「结束 − 累计时长」写对了，这里补旧的。
     动手条件很保守：时长比区间**多出 15 秒以上**才改（正常番茄的误差在 1 秒内，不会被误伤）；
     改完区间正好等于时长，所以幂等 —— 下次再跑判据不成立。
     ★ 不要试图恢复「真实的墙钟起点」：暂停时长没有单独记录，推不回来；
       能保证的只是「区间长度 == 专注时长」这一条自洽的口径。 */
  (appData.records || []).forEach(function (r) {
    var eff = Number(r.effectiveSeconds) || 0;
    var st = Number(r.startTime) || 0;
    var en = Number(r.endTime) || 0;
    if (eff <= 0 || st <= 0 || en <= st) return;
    if (en - st + 15000 < eff * 1000) {
      r.startTime = Math.max(0, en - eff * 1000);
      r.updatedAt = r.updatedAt || en;
      /* uid 不能变（它是同步主键，改了就成"另一端的新记录"）；这里只动时间戳。 */
      n++;
    }
  });
  (appData.todos || []).forEach(function (t) {
    if (_ensureContract(t, 'todo', seen)) n++;
    (t.subs || []).forEach(function (sb) { if (_ensureContract(sb, 'sub', seen)) n++; });
  });
  /* 眼睛（t.eyesOff = 点它那天的日期串）过期就删掉：它是「今天先不看」的一次性记号，
     第二天起不再被任何判断读到（todoEyesOff 比的是当天日期），留着只是每个计划多 10 字节。
     同一条约束：只留会再被读到的字段。 */
  (appData.todos || []).forEach(function (t) {
    if (!t || !t.eyesOff) return;
    if (String(t.eyesOff).slice(0, 10) < getTodayStr()) { delete t.eyesOff; n++; }
  });
  (appData.habits || []).forEach(function (h) { if (_ensureContract(h, 'habit', seen)) n++; });
  /* 习惯的子计划（2026-11-04）：从同步/导入进来的 subs 可能是脏的
     （空名、没 id、日期写成 '2026/11/4'、time 带秒）—— 统一过一遍 normHabitSubs。
     只在**确有变化**时写回，避免每次启动都 n++ 触发「数据已修正」提示。 */
  (appData.habits || []).forEach(function (h) {
    if (!h || h.subs === undefined) return;
    if (!Array.isArray(h.subs)) { delete h.subs; n++; return; }
    const norm = normHabitSubs(h.subs);
    const before = JSON.stringify(h.subs);
    if (JSON.stringify(norm) !== before) {
      if (norm.length) h.subs = norm; else delete h.subs;
      n++;
    }
  });
  (appData.memos || []).forEach(function (m) { if (_ensureContract(m, 'memo', seen)) n++; });
  /* 倒计时 / 计划提醒同样是可变记录：同步时也要能唯一标识与判先后 */
  (appData.countdowns || []).forEach(function (c) { if (_ensureContract(c, 'cd', seen)) n++; });
  (appData.todos || []).forEach(function (t) {
    (t.reminds || []).forEach(function (r) { if (_ensureContract(r, 'remind', seen)) n++; });
  });
  /* ===== 人生目标（2026-10 新增）=====
     ① 形状兜底必须用 if (!Array.isArray(x))，不能用 `??` ——
        全仓既有写法都是这一套，而且 `Object.assign(默认, 导入的)` 是浅合并，
        备份里 `lifeGoals: null` 会盖掉默认的 `[]`，之后 `lifeGoals.length` 直接 TypeError。
     ② 补 uid / updatedAt：同步与删除墓碑（tombstones）都靠它们认「同一条」，
        漏了会出现"改了目标但另一端当新记录"。
     前缀用 lg / rv：_kindOfUid 取第一个 `_` 之前的部分，同步池的键名必须与之相同。 */
  if (!Array.isArray(appData.lifeAreas)) appData.lifeAreas = [];
  if (!Array.isArray(appData.lifeGoals)) appData.lifeGoals = [];
  if (!Array.isArray(appData.lifePhases)) appData.lifePhases = [];
  if (!Array.isArray(appData.lifeGoalOrder)) appData.lifeGoalOrder = [];
  if (!Array.isArray(appData.reviews)) appData.reviews = [];
  if (!Array.isArray(appData.weekFocus)) appData.weekFocus = [];
  appData.lifeAreas.forEach(function (a) { if (_ensureContract(a, 'area', seen)) n++; });
  appData.lifeGoals.forEach(function (g) { if (_ensureContract(g, 'lg', seen)) n++; });
  /* 阶段表（v4.0）：同步池/合并器按 ph 前缀认它，缺 uid 会被 mergeRemoteRecords
     当新记录丢弃。形状兜底在 lifePhaseHealAll（__dataMig 4.0 步），这里只补契约。 */
  appData.lifePhases.forEach(function (p) { if (_ensureContract(p, 'ph', seen)) n++; });
  /* ★ 年度目标的「开始」曾经写死成当年 1 月 1 日（不管用户哪天建）。
     于是 10 月才立的目标一上来就「时间已过 82% · 落后」，弹窗里还带
     3/6/9 三个自己根本不在场的季度检查点，永远确认不了、永远显示 0/4。
     只修一种：开始日 = 当年 1 月 1 日，但这条目标是 1 月 8 日之后才建的。
     那是默认值填的，不是用户填的。真从年初开始做（1 月初就建了）或者
     自己改过开始日的，一律不动；改过的打 startFixed 标记，不再看第二眼。 */
  appData.lifeGoals.forEach(function (g) {
    if (!g || g.startFixed) return;
    if ((g.horizon || 'year') !== 'year') return;
    if (!/^\d{4}-01-01$/.test(String(g.startDate || ''))) return;
    var ca = Number(g.createdAt ? Date.parse(g.createdAt) : 0);
    if (!ca) return;
    var cd = new Date(ca);
    var y = cd.getFullYear();
    if (y + '-01-01' !== g.startDate) return;
    var created = y + '-' + ('0' + (cd.getMonth() + 1)).slice(-2) + '-' + ('0' + cd.getDate()).slice(-2);
    if (created <= g.startDate) return;
    if (ca - new Date(y + '-01-01T00:00:00').getTime() < 7 * 86400000) return;
    g.startDate = created;
    g.startFixed = 1;
    n++;
  });

  appData.reviews.forEach(function (r) { if (_ensureContract(r, 'rv', seen)) n++; });
  /* 周重点也要 uid：同步池按 wf_ 前缀认它（01b3 的 pool），
     没有 uid 的老数据会在第一次合并时被丢掉。 */
  appData.weekFocus.forEach(function (w) { if (_ensureContract(w, 'wf', seen)) n++; });
  /* ===== 同步口径补齐的四类（2026-11 多端同步）=====
     这四类都是**用户自己敲的文本**，按 §3.2.1 的裁决必须进同步；
     没有 uid 就会被 mergeRemoteRecords 的「缺 uid 丢弃」规则静默跳过
     —— 表现是「同步完成，但目标分区/习惯分类/奖励/愿望一条都没过来」。
     前缀必须与 _kindOfUid 切出来的完全一致：area / hcat / reward / wish。 */
  if (!Array.isArray(appData.habitCats)) appData.habitCats = [];
  if (!Array.isArray(appData.selfRewards)) appData.selfRewards = [];
  appData.habitCats.forEach(function (c) { if (_ensureContract(c, 'hcat', seen)) n++; });
  appData.selfRewards.forEach(function (w) { if (_ensureContract(w, 'reward', seen)) n++; });
  /* wishes 是懒创建键（ui_lifewish.js 第一次写入才建）：这里**不替它建**，
     只在它已经是数组时补 uid —— 否则新存档会凭空多出一个顶层键，
     「新装后 Object.keys(appData).length === 48」这条迁移断言就不成立了。 */
  if (Array.isArray(appData.wishes)) appData.wishes.forEach(function (w) { if (_ensureContract(w, 'wish', seen)) n++; });
  /* diaries：{日期: {…}}，key 就是日期串（跨设备天然一致），
     每天补 uid(=diary_<date>) + updatedAt（缺失时取 0：确定性、幂等，
     不用 Date.now() —— 否则每次启动都改一遍戳，会把对端更新的那天压回去）。 */
  if (appData.diaries && typeof appData.diaries === 'object' && !Array.isArray(appData.diaries)) {
    Object.keys(appData.diaries).forEach(function (date) {
      var d = appData.diaries[date];
      if (!d || typeof d !== 'object' || Array.isArray(d)) return;
      if (d.uid !== 'diary_' + date) { d.uid = 'diary_' + date; n++; }
      if (typeof d.updatedAt !== 'number' || !isFinite(d.updatedAt)) { d.updatedAt = 0; n++; }
    });
  }
  /* 排序表里可能残留已删目标的 uid：只保留仍然存在的，否则拖拽下标会错位。
     ★ 比的是 **uid**，不是 id —— lifeGoalOrder 里存的一直是 uid
       （lifeGoalSorted 的 rank 用 order.indexOf(g.uid)）。这里原来写成 g.id === id，
       于是每次启动都把整张排序表静默清空；因为一期的顺序恰好和 createdAt 顺序
       一致（rank 全是 9999 时退回按创建时间排），所以一直没人发现。
       同时兼容 uid 和 id：早期数据/手改备份里可能混着 id。 */
  appData.lifeGoalOrder = appData.lifeGoalOrder.filter(function (key) {
    return appData.lifeGoals.some(function (g) {
      return g && (idEq(g.uid, key) || idEq(g.id, key));
    });
  });
  return n;
}

/* ===== 对象块同步（settings / tree / …）=====
 * 为什么需要这一层：同步协议原本只覆盖 16 个「记录集合」（records / todos / …），
 * 而 appData 里还有一批**整块对象**（主题配色在 settings.theme、成长树在 tree、
 * 排行在 rankSystem …）。它们不在任何集合里 → 一台换了「玫瑰松」主题，另一台
 * 同步完还是「番茄」；树养到 7 级，另一台还是 1 级。用户的原话是
 * 「你根本就没有同步全部的数据 … 你看导入导出，那不都是全部数据吗」。
 *
 * 设计：
 *   · P2P_OBJECT_KEYS = 需要跨端一致的对象清单（**唯一真相**，sync_p2p.js 直接引用）；
 *   · 每端在**真正落盘前**比较内容指纹（_canon，键序稳定），变了才写 metaAt[k]=now；
 *   · 同步按 metaAt 做整块 LWW，远端更新则整块覆盖（顶层浅合并保留本地独有键）；
 *   · 应用远端后调 __set__objSynced(k, 换算到本机域的远端戳)：把内容指纹对齐、
 *     时间戳落成远端值 —— 否则下一次落盘会把它当成本地新改动，再推回去，两端无限来回。
 * 排除在外的（P2P_LOCAL_ONLY，见 sync_p2p.js）：纯设备级 UI 状态 / 同步自身状态 /
 * 墓碑（单独通道）/ mustDosAt（随 mustDos 走）/ outbox（本地队列）。 */
var P2P_OBJECT_KEYS = [
  'settings',          /* 主题、深色、时长、音效、通知 …… 用户最直观能看出「没同步」的一类 */
  'tree',              /* 成长树：物种、等级、金币、装饰、图鉴 —— 换机继续养 */
  'round', 'groupStates',
  'sortPrefs', 'weeklyBadges', 'rankSystem',
  'unlockedAchievements', 'pendingAchRewards', 'signIn', 'freeFocus',
  'teamSystem', 'immersiveFocus', 'botLeaderboard',
  'lifeGoalOrder', 'lifeYearNotes', 'lifeYearTheme',
  'mustDoRewarded', 'todoDoneLog', 'todoSchedLog',
  'biographies', 'bioTriggered', 'bioBackfillDone',
  'reviewStages', 'usedTags', 'diaryTags', 'lifeYearReward', 'archive'
];
var _objSig = Object.create(null);
var _objSigReady = false;
function _objSigOf(k) {
  try { return _canon(appData[k] === undefined ? null : appData[k]); } catch (e) { return ''; }
}
/* 载入完成后调用一次：把当前内容记为基线，避免「刚启动就被当成改过」→ 把旧值推给对端 */
function __objSigSnapshot() {
  for (var i = 0; i < P2P_OBJECT_KEYS.length; i++) _objSig[P2P_OBJECT_KEYS[i]] = _objSigOf(P2P_OBJECT_KEYS[i]);
  _objSigReady = true;
}
/* 每次真正落盘前调用：内容真变了才打戳（打戳本身也随这次落盘写下去） */
function __touchObjStamps() {
  if (!_objSigReady) return;
  if (!appData.metaAt || typeof appData.metaAt !== 'object' || Array.isArray(appData.metaAt)) appData.metaAt = {};
  var now = Date.now();
  for (var i = 0; i < P2P_OBJECT_KEYS.length; i++) {
    var k = P2P_OBJECT_KEYS[i];
    var sig = _objSigOf(k);
    if (_objSig[k] !== sig) {
      _objSig[k] = sig;
      appData.metaAt[k] = now;
    }
  }
}
function __objTs(k) { return Number((appData.metaAt || {})[k]) || 0; }
/* 同步应用远端对象后调用：基线对齐 + 戳落成远端值（已是本机时钟域），不再触发打戳 */
function __set__objSynced(k, ts) {
  if (P2P_OBJECT_KEYS.indexOf(String(k)) < 0) return;
  _objSig[k] = _objSigOf(k);
  var t = Number(ts) || 0;
  if (t > 0) {
    if (!appData.metaAt || typeof appData.metaAt !== 'object' || Array.isArray(appData.metaAt)) appData.metaAt = {};
    appData.metaAt[k] = t;
  }
}

function saveData() {
  if (_dataClearing) return;
  if (_saveTimer) return;
  _saveTimer = setTimeout(() => {
    _saveTimer = null;
    _saveDataImmediate();
  }, 300);
}
function saveDataNow() {
  if (_dataClearing) return 'clearing';
  /* 兜底失效段落索引（定义在 01d，本文件先于它加载 → 用 typeof 防守）：
     任何一次落盘都当作"记录可能变过"，宁可重建一次也别让界面读到陈旧段落。 */
  if (typeof tbInvalidateSegIndex === 'function') tbInvalidateSegIndex();
  if (_saveTimer) {
    clearTimeout(_saveTimer);
    _saveTimer = null;
  }
  /* 返回值 = 这次写盘的结果。既有调用方全都忽略它 → 行为与改动前完全一致；
     只有同步的提交点会读它（§9.5 第 3 步）。 */
  return _saveDataImmediate();
}
/* 等「IDB 写入队列」兑现 —— 提交点唯一能用来证明「数据真的落了」的手段。
   idbWrite 是 fire-and-forget + 失败入队重试（_w55Pending），所以 saveDataNow() 返回时
   IDB 可能还在队列里；进程此刻被杀 = 一次基线整份丢，而水位已经提交了。
   ★ 永不 reject、永不抛错：超时返回 false，上层据此降级成 'idb-pending'（仍算提交成功）。 */
function waitSaveQueue(timeoutMs) {
  var ms = Number(timeoutMs);
  if (!isFinite(ms) || ms < 0) ms = 0;
  var p = (_saveQueue || Promise.resolve()).then(function () { return !_w55Pending; });
  /* Promise.race 里的超时定时器必须 unref 不掉（浏览器没有 unref）：这里用 0ms 兜底
     保证 ms=0 时立刻返回 false，而不是等一个永不来的事件。 */
  return Promise.race([
    p,
    new Promise(function (res) { setTimeout(function () { res(false); }, ms); })
  ]);
}
/* ===== 守卫 3：另一个窗口写过盘 → 本窗口的内存是旧的，绝不覆盖 =====
   实测丢失：App 和浏览器里打开的同一份 html 各持一份内存。早上那个从昨晚
   20:02 起就没再重载过的窗口醒过来跑日切，一份 20:02 的旧数据把 22:57 的数据整份盖掉
   （记录 63→60、数学排期、深色模式、英语完成全没了）。
   判据：存储旁的 WRITE_STAMP_KEY 记着"最后一次写盘是谁、什么时候"。
   若它不是本窗口写的、且时间晚于本窗口载入的时间 → 别人写过更新的数据。
   处置：本次写盘直接作废 + 提示 + 重载（重载后拿到的就是存储里的新数据，不会循环）。 */
function _staleOtherInstance() {
  let st = null;
  try {
    st = JSON.parse(TFStorage.read(WRITE_STAMP_KEY) || 'null');
  } catch (e) {
    st = null;
  }
  if (!st || !st.id || st.id === _INSTANCE_ID) return 0;
  const t = Number(st.t) || 0;
  if (!(t > _lastWriteT + 1000)) return 0;
  return t;
}
function _guardStaleWrite() {
  const t = _staleOtherInstance();
  if (!t) return false;
  if (!_staleWarned) {
    _staleWarned = true;
    try {
      if (window.__errRep)
        window.__errRep.warn('save', '检测到另一个窗口写入了更新的数据（' + new Date(t).toISOString() + '），本窗口停止覆盖并重新载入');
    } catch (e) { if (window.__silent) window.__silent(e, '01b:_guardStaleWrite'); }
    try {
      UIFX.toast('⚠️ 另一个窗口有更新的数据，正在重新载入，以免覆盖它');
    } catch (e2) { if (window.__silent) window.__silent(e2, '01b:_guardStaleWrite'); }
  }
  /* 交回控制权再重载：让当前调用栈里的 UI 收尾，避免半途跳走。
     用例页要断言"这次写盘被挡下了"，不能真的重载 → 给测试留一个开关。 */
  if (window.__staleNoReload) return true;
  /* ★ 2026-10-28：页面在后台时不立刻重载。
     后台重载的观感正是用户报的那句「我一会没看，进去就自己刷一下」——
     切回来的头一帧是重新解析中的半截页面，人看到的是闪一下再重来。
     数据安全不依赖这次重载（写盘已经在本函数里被拦下了），所以挂起到「真的可见」再刷：
     用户回到前台的第一眼已经是完整页面。 */
  const _doReload = function () {
    try {
      location.reload();
    } catch (e) { if (window.__silent) window.__silent(e, '01b:_guardStaleWrite'); }
  };
  if (document.hidden) {
    if (!_staleReloadPending) {
      _staleReloadPending = true;
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) return;
        setTimeout(_doReload, 300);
      });
    }
    return true;
  }
  setTimeout(_doReload, 600);
  return true;
}
function _saveDataImmediate() {
  /* 返回值的唯一用途是「同步的提交点」：saveDataNow() 把它原样交给 sync_p2p.js，
     只有 'ok'/'quota'/'idb-pending' 才算「这次真落了盘」。UI 路径忽略返回值，行为不变。
     5 个提前 return 各带一个状态名，末尾 'ok' —— 一共 6 个出口，一个都不能是裸 return
     （裸 return → undefined → 上层把一次正常写盘判成失败，水位回滚）。 */
  if (_dataClearing) return 'clearing';
  /* 守卫 1（根因修复）：数据还没从存储读回来，绝不写盘 —— 否则写的是空壳。
     这条同时保护防抖路径与 saveDataNow()，且不受调用来源影响。 */
  if (!_dataLoaded) return 'not-ready';
  /* 对象块（settings / tree / …）的内容指纹比对：真变了才打戳。
     必须在 JSON.stringify(appData) 之前 —— 戳要跟着这一次落盘一起写下去。 */
  try { __touchObjStamps(); } catch (e) { if (window.__silent) window.__silent(e, '01b:objStamp'); }
  try {
    appData.__fingerprint = 'bottle-pomodoro-fingerprint-2026';
  } catch (e) { if (window.__silent) window.__silent(e, '01b:_saveDataImmediate'); }
  let json = '';
  try {
    json = JSON.stringify(appData);
  } catch (e) {
    /* 序列化失败（循环引用 / 超深结构等）：镜像与 IndexedDB 都不会写，本次保存彻底丢失。
       绝不能静默——否则用户以为存上了，实际每次操作都在丢。留痕 + 首次提示导出。 */
    if (!_jsonFailWarned) {
      _jsonFailWarned = true;
      try {
        if (window.__errRep) window.__errRep.warn('save', '数据序列化失败，本次未保存：' + ((e && e.message) || e));
      } catch (e2) { if (window.__silent) window.__silent(e2, '01b:_saveDataImmediate'); }
      try {
        UIFX.toast('⚠️ 数据保存失败，请尽快导出备份');
      } catch (e2) { if (window.__silent) window.__silent(e2, '01b:_saveDataImmediate'); }
    }
    return 'json-fail';
  }
  if (json) {
    /* 守卫 2（兜底）：把「本该有数据」的存储写成全空，几乎必然是异常（竞态、误操作、
       外部清空了存储）。唯一的合法清空路径是设置页的「清除所有数据」——
       那条路会先置 _dataClearing 并在上面直接 return，走不到这里。
       阈值取 3：删最后 1~2 条时放行（用户确实可能清空到只剩一两条），
       而「几十上百条一次归零」一律拦下。宁可让用户删不掉，也不能让他丢掉全部。
       ★ 唯一的例外（同步删除）：另一端把记录删光了 → 本端 records 归零也是**正确结果**。
         只放行 _saveCtx==='sync' 是不安全的（同步逻辑一旦有 bug 就会把本地数据写成空），
         所以还要求 _tombGrew：消失的每一条都必须有一条删除凭据（墓碑数 ≥ 清空前的规模）。
         本地误清空不写墓碑，永远不满足这一条。 */
    if (_dataScale(appData) === 0 && _lastNonEmptyScale >= 3) {
      const _tombGrew = (Array.isArray(appData.tombstones) ? appData.tombstones.length : 0) >= _lastNonEmptyScale;
      if (!(_saveCtx === 'sync' && _tombGrew)) {
        if (!_emptyWriteBlocked) {
          _emptyWriteBlocked = true;
          try {
            if (window.__errRep) window.__errRep.warn('save', '检测到数据被清空，已阻止写入（防误删）。当前规模基线 ' + _lastNonEmptyScale);
          } catch (e2) { if (window.__silent) window.__silent(e2, '01b:_saveDataImmediate'); }
          try {
            UIFX.toast('⚠️ 检测到数据被清空，已阻止保存以免丢失。若确实要清空，请用设置页的「清除所有数据」');
          } catch (e2) { if (window.__silent) window.__silent(e2, '01b:_saveDataImmediate'); }
        }
        return 'empty-blocked';
      }
      /* 放行时记一条诊断：同步删除是「对端权威」，不该被误当成本地异常 */
      try {
        if (window.__errRep) window.__errRep.warn('sync', 'empty-write-allowed tombs=' + (appData.tombstones || []).length + ' base=' + _lastNonEmptyScale);
      } catch (e2) { if (window.__silent) window.__silent(e2, '01b:_saveDataImmediate'); }
    }
    const _writeT = Date.now();
    const payload = JSON.stringify({ t: _writeT, d: json });
    /* 守卫 3：另一个窗口在我们之后写过盘 → 本窗口内存是旧的，这次写盘作废 */
    if (_guardStaleWrite()) return 'stale';
    /* 镜像写失败（多半是配额爆满）在下面的 catch 里置位；出口状态用 'quota'。
       ★ 不能直接在 catch 里 return：那样会跳过 idbWrite，而 IDB 才是数据真源。 */
    let _mirrorFailed = false;
    try {
      TFStorage.write(STORAGE_KEY, payload);
      /* 写盘成功才更新写入戳：镜子写失败时戳也停在旧值，别让别的窗口误以为我们成功了 */
      try {
        TFStorage.write(WRITE_STAMP_KEY, JSON.stringify({ id: _INSTANCE_ID, t: _writeT }));
      } catch (_eStamp) { if (window.__silent) window.__silent(_eStamp, '01b:_saveDataImmediate'); }
      _lastWriteT = _writeT;
    } catch (e) {
      /* 镜像写失败（多半是配额爆满）：保留上一次成功的镜像作为冷备份，绝不删除——
       删除会造成「local 无镜像 + IndexedDB 异步尚未落盘」的极端窗口下两份数据皆失。 */
      _mirrorFailed = true;
      if (!_lsMirrorWarned) {
        _lsMirrorWarned = true;
        console.warn('[存储] localStorage 镜像写入失败：保留旧镜像兜底，数据以 IndexedDB 为准');
        try {
          if (window.__errRep) window.__errRep.warn('storage', 'localStorage 镜像写入失败：保留旧镜像兜底，数据以 IndexedDB 为准');
        } catch (e2) { if (window.__silent) window.__silent(e2, '01b:_saveDataImmediate'); }
      }
    }
    idbWrite(payload);
    const _sc = _dataScale(appData);
    if (_sc > 0) _lastNonEmptyScale = _sc;
    checkStorageUsage(json);
    /* 'quota' 在同步口径里**算提交成功**（数据以 IndexedDB 为准）：
       镜像失败只影响冷备份，不影响这次数据落不落盘。 */
    return _mirrorFailed ? 'quota' : 'ok';
  }
  checkStorageUsage(json);
  return 'ok';
}
/* ===== 容量监控 + 旧记录精简（数据量保险，IndexedDB 容量已大幅提升） ===== */
let _lastStorageWarn = 0;
/* 大数单位化：>=1千 用「千」，>=1万 用「万」，>=1亿 用「亿」（避免大数挤压版式） */
function fmtUnitLarge(n) {
  n = Number(n);
  if (isNaN(n)) n = 0;
  n = Math.round(n);
  if (n >= 100000000) {
    let v = n / 100000000;
    return (v >= 10 ? v.toFixed(0) : v.toFixed(1)) + '亿';
  }
  if (n >= 10000) {
    let v = n / 10000;
    let s = (v >= 10 ? v.toFixed(0) : v.toFixed(1)).replace(/\.0$/, '');
    return s + '万';
  }
  if (n >= 1000) {
    let v = n / 1000;
    let s = (v >= 10 ? v.toFixed(0) : v.toFixed(1)).replace(/\.0$/, '');
    return s + '千';
  }
  return String(n);
}
function formatBytes(b) {
  if (b < 1024) return b + ' B';
  if (b < 1024 * 1024) return Math.round(b / 1024) + ' KB';
  return (b / 1024 / 1024).toFixed(2) + ' MB';
}
function checkStorageUsage(json) {
  if (Date.now() - _lastStorageWarn < 60000) return;
  try {
    const bytes = new Blob([json || '']).size;
    if (bytes > 30 * 1024 * 1024) {
      _lastStorageWarn = Date.now();
      UIFX.toast('📦 数据量已达 ' + formatBytes(bytes) + '，建议导出备份');
    } else if (bytes > 3 * 1024 * 1024) {
      _lastStorageWarn = Date.now();
      UIFX.toast('📦 数据量已达 ' + formatBytes(bytes) + '，可定期导出备份');
    }
  } catch (e) { if (window.__silent) window.__silent(e, '01b:checkStorageUsage'); }
}
/* 备份导出（ZIP + 自动分片）已迁到 backup_zip.js：格式与 I/O 归它，
   写 appData 的副作用（lastExportDate / 备份提醒）仍留在本层 _backupMarkExported。 */
/* ===== 数据备份与恢复（安全加固） ===== */
/* 自动备份：导入/清除数据前，把当前数据存一份（含时间），供误操作兜底恢复（低频操作，不卡顿） */
function saveAutoBackup() {
  try {
    TFStorage.write(AUTO_BACKUP_KEY, JSON.stringify({ time: new Date().toISOString(), data: appData }));
    return true;
  } catch (e) {
    /* 绝不静默：兜底失效必须留痕（角标/可导出），否则用户以为备过份、直到误操作才发现没有 */
    try {
      if (window.__errRep) window.__errRep.warn('autobackup', '自动备份写入失败：' + ((e && e.message) || e));
    } catch (e2) { if (window.__silent) window.__silent(e2, '01b:saveAutoBackup'); }
    return false;
  }
}
/* 自动备份失败时的统一处置（导入 / 清除 / 恢复自动备份 三处共用）。
   这三处都是「先备份当前数据、再覆盖它」的破坏性操作，备份失败意味着没有退路。
   返回 Promise<true|false>：true = 继续（用户已确认知晓风险）；false = 中止本次操作。
   正常情况（备份成功）直接 resolve(true)，不打扰用户。 */
function _autoBackupGuard(action) {
  if (saveAutoBackup()) return Promise.resolve(true);
  const _msg =
    '⚠️ 自动备份失败（多半是存储空间不足，或浏览器禁用了本地存储）。\n\n' +
    action + '之后，当前数据将无法找回。\n' +
    '建议先取消，回设置页点「导出全部数据（JSON）」手动存一份。\n\n' +
    '确定仍要继续吗？';
  if (typeof window.rsConfirm === 'function')
    return window.rsConfirm(_msg, { title: '无法自动备份', okText: '仍要继续', danger: true });
  return Promise.resolve(confirm(_msg));
}
/* 校验备份文件结构是否合法，防止导错文件 / 旧版本导致数据损坏。
   返回 {ok, reason, warns[]}：importData / 恢复自动备份 用 reason 给出具体失败原因；
   warns 收集可修复的旧格式提示（结构性缺失不阻断，字段级兜底会补齐）。 */
function validateBackup(data) {
  const warns = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, reason: '不是备份对象', warns };
  /* 更高 exportSchema 的备份可能含当前版本不认识的结构 → 拒绝并提示升级，防静默错位 */
  if (data.exportSchema !== undefined && Number(data.exportSchema) > EXPORT_SCHEMA_VERSION)
    return {
      ok: false,
      reason:
        '该备份由更新版本导出（schema ' +
        data.exportSchema +
        ' > 当前 ' +
        EXPORT_SCHEMA_VERSION +
        '），请先升级应用再导入',
      warns
    };
  if (!Array.isArray(data.records))
    return {
      ok: false,
      reason:
        '缺少 records 记录数组。\n' +
        '这个文件的顶层字段是：' +
        (Object.keys(data || {}).slice(0, 15).join('、') || '（空文件）') +
        '\n\n多半是选错了文件 —— 请选「导出全部数据」生成的那个 .json。',
      warns
    };
  if (!data.settings || typeof data.settings !== 'object' || Array.isArray(data.settings))
    return { ok: false, reason: '缺少 settings 设置对象', warns };
  if (data.todos !== undefined && !Array.isArray(data.todos)) return { ok: false, reason: 'todos 结构异常', warns };
  if (data.habits !== undefined && !Array.isArray(data.habits)) return { ok: false, reason: 'habits 结构异常', warns };
  if (data.diaries !== undefined && (typeof data.diaries !== 'object' || Array.isArray(data.diaries)))
    return { ok: false, reason: 'diaries 结构异常', warns };
  if (!data.version && !data.dataVersion) {
    warns.push('缺少版本号（按最早版本兼容导入）');
  }
  if (!data.tree) {
    warns.push('缺少 tree 字段（按默认树初始化）');
  }
  if (!data.rankSystem) {
    warns.push('缺少 rankSystem 字段（按默认段位初始化）');
  }
  if (data.biographies === undefined) {
    warns.push('备份不含传记字段（旧版本导出，传记为空）');
  }
  try {
    for (let i = 0; i < data.records.length; i++) {
      const r = data.records[i];
      if (!r || typeof r !== 'object') return { ok: false, reason: '第 ' + (i + 1) + ' 条记录损坏', warns };
      if (r.type !== 'full' && r.type !== 'half' && r.type !== 'incomplete' && r.type !== 'log') {
        /* 新版本可能加了本版还不认识的类型（例：'log' 对老版本就是未知）。
           直接拒绝导入的后果是「装旧版的人拿到新版备份直接卡住」。
           所以放行 + 记警告，真正落库时由 normalizeBackupData 归一成「仅记录」（只记时间，不算番茄）：
           宁可少算番茄，也不让用户的数据进不来。 */
        if (warns.length < 20) warns.push('第 ' + (i + 1) + ' 条记录类型不认识(' + r.type + ')，将按「仅记录」导入');
      }
      if (!(r.startTime > 0)) warns.push('第 ' + (i + 1) + ' 条记录缺少时间戳');
      if (!(Number(r.pomos) > 0)) {
        /* 半个/空记录允许 0.5/0，不阻断 */ if (r.pomos !== 0 && r.pomos !== 0.5)
          warns.push('第 ' + (i + 1) + ' 条记录 pomos 异常');
      }
    }
  } catch (e) {
    return { ok: false, reason: '记录遍历异常', warns };
  }
  return { ok: true, reason: '', warns };
}
/* 本轮统计的形状兜底：老数据里 round 是「完整/半个/未完成」三个自增计数器，
   与记录各算各的（删日志不改数）。新版只保留「本轮起点 startTs」，计数由
   记录现算（computeRoundStats）——两者是同一件事，只能有一个来源。
   升级时起点定在今天 0 点，避免把历史记录全算进本轮。 */
function ensureRoundShape() {
  if (!appData.round || typeof appData.round.startTs !== 'number') {
    let t0 = 0;
    try {
      t0 = new Date(getTodayStr() + 'T00:00:00').getTime();
    } catch (e) {
      t0 = 0;
    }
    appData.round = { startTs: isFinite(t0) ? t0 : 0 };
  }
}
/* 兼容层：老调用点继续用布尔返回值 */
function isValidBackup(data) {
  return validateBackup(data).ok;
}
/* 把备份数据合并进 appData（含全部默认值兜底） */
function normalizeBackupData(data) {
  const defaults = createDefaultAppData();
  /* 租期宽限只认「本机是否已经给过」：标记从导入前的数据继承下来，
     否则反复导入同一份旧备份，每次都会因 decorExpires 为空而重新按 now 算 7 天（无限续期）。 */
  const _hadLeaseFlag = !!(appData && appData.tree && appData.tree.__leaseBackfilled);
  /* 数据契约：appData 会被整个覆盖，本机墓碑必须先留住，否则「本机删过的」记录
     在导入后失去删除凭证，下次同步又被服务端推回来。 */
  const _localTombs = (appData && Array.isArray(appData.tombstones)) ? appData.tombstones : [];
/* 导入 / 恢复前保留文件自带的原始版本号，供 __dataMig 执行版本迁移链（丢失则按最早版本处理） */
  const _impFromVer = String((data && (data.version || data.dataVersion)) || '0');
  /* 合并前深度净化——备份 JSON 的 __proto__ 自有属性经 Object.assign 会触发原型污染 */
  appData = Object.assign(defaults, deepSanitize(data));
  appData.version = DATA_VERSION;
  /* 导入的备份同样可能是「数组被摊平成对象」的旧档（见 healAppArrays 注释），先修形状 */
  healAppArrays(appData);
  /* 数据契约：墓碑取并集 + 给备份里的老记录补 uid / updatedAt（幂等） */
  appData.tombstones = mergeTombstones(_localTombs, appData.tombstones);
  migrateDataContract();
  ensureRoundShape();
  /* 写回「本机已给过宽限」的标记（必须在下面 ensureTreeExtras() 之前） */
  if (_hadLeaseFlag && appData.tree) appData.tree.__leaseBackfilled = true;
/* 未知记录类型一律归一成「仅记录」：新版可能加了本版还不认识的类型，
   拒绝导入会让用户的备份进不来。宁可少算番茄，也不丢数据。
   （只认四个合法值；其余一律 type='log' + pomos=0，见 isLogRecord） */
  if (Array.isArray(appData.records)) {
    for (const _r of appData.records) {
      if (!_r || typeof _r !== 'object') continue;
      if (_r.type !== 'full' && _r.type !== 'half' && _r.type !== 'incomplete' && _r.type !== 'log') {
        _r.__origType = _r.type;
        _r.type = 'log';
        _r.pomos = 0;
      }
    }
  }
  if (!appData.tree)
    appData.tree = {
      points: 0,
      harvests: [],
      lastActiveDate: null,
      lastHabitBonusDate: null,
      species: 'tomato',
      unlockedSpecies: ['tomato'],
      lastHarvestDate: null,
      fruitCount: 0,
      totalFruitsHarvested: 0,
      milestones: [],
      peakPoints: 0
    };
  if (!appData.tree.lastActiveDate) appData.tree.lastActiveDate = null;
  if (!appData.tree.lastHabitBonusDate) appData.tree.lastHabitBonusDate = null;
  /* tree 其余扩展字段兜底（species/coins/decorExpires/sceneExpires 含 7 天宽限回填等）
     已与 ensureTreeExtras() 收敛为单一实现，统一由本函数末尾的 ensureTreeExtras() 调用补齐，
     不再在此重复维护一份（两处曾逐字重复 30+ 行，新增字段容易只改一处造成导入/启动口径分叉）。 */
  if (!appData.weeklyBadges) appData.weeklyBadges = { processedWeeks: [], cumulative: {}, lastAchievedWeek: {} };
  if (!appData.rankSystem) appData.rankSystem = defaults.rankSystem;
  if (!appData.rankSystem.spentTomatoes) appData.rankSystem.spentTomatoes = {};
  if (!appData.rankSystem.reroll) appData.rankSystem.reroll = { date: null, count: 0, spent: 0 };
  if (!appData.rankSystem.streak) appData.rankSystem.streak = { count: 0, lastDate: null, claimDate: null };
  if (!appData.rankSystem.weeklyChallenge) appData.rankSystem.weeklyChallenge = { weekStart: null, items: [] };
  if (!appData.rankSystem.betWinDates) appData.rankSystem.betWinDates = [];
  if (!appData.rankSystem.lastIdlePenaltyDate) appData.rankSystem.lastIdlePenaltyDate = null;
  if (!appData.unlockedAchievements) appData.unlockedAchievements = [];
  /* 倒数日字段级兜底：pinned（是否显示在计划页）/ note（备注）是后加的，
     老数据与老备份里没有这两个字段。不补的话渲染读到 undefined，勾选状态和备注都会飘；
     排序还要拿 id 当"添加时间"，id 缺失时归 0 排到最后，避免比较出 NaN。 */
  if (!Array.isArray(appData.countdowns)) appData.countdowns = [];
  for (const _cd of appData.countdowns) {
    if (!_cd || typeof _cd !== 'object') continue;
    if (_cd.pinned === undefined) _cd.pinned = 0;
    if (_cd.note === undefined) _cd.note = '';
    if (_cd.id === undefined || _cd.id === null) _cd.id = 0;
  }
  if (!appData.teamSystem)
    appData.teamSystem = {
      stars: 0,
      today: {
        date: null,
        startCode: null,
        partnerJoined: false,
        myEndCode: null,
        myCompleted: null,
        partnerEndCode: null,
        partnerCompleted: null,
        settled: false,
        settlementResult: null
      },
      history: [],
      pendingRankStarDeduction: 0,
      pendingRankStarDeductionDate: null
    };
  if (!appData.immersiveFocus)
    appData.immersiveFocus = Object.assign({}, createDefaultAppData().immersiveFocus, data.immersiveFocus || {});
  if (!Array.isArray(appData.immersiveFocus.events)) appData.immersiveFocus.events = [];
  if (!Array.isArray(appData.immersiveFocus.items)) appData.immersiveFocus.items = [];
  if (!Array.isArray(appData.immersiveFocus.unlockedAchievements)) appData.immersiveFocus.unlockedAchievements = [];
  if (typeof appData.immersiveFocus.script === 'undefined') appData.immersiveFocus.script = null;
  if (!appData.botLeaderboard) appData.botLeaderboard = { lastDate: null, bots: [] };
  if (!Array.isArray(appData.botLeaderboard.bots)) appData.botLeaderboard.bots = [];
  if (typeof appData.botLeaderboard.chaseMode === 'undefined') {
    appData.botLeaderboard.chaseMode = false;
    appData.botLeaderboard.chaseLostStreak = 0;
    appData.botLeaderboard.chaseLostDate = null;
  }
  ensureTreeExtras(); /* 导入补全 tree 扩展字段（含 inventory），兼容旧版本导出 */
  /* 传记字段兜底（旧备份无此字段；Object.assign 已带入默认 []，这里防脏数据） */
  if (!Array.isArray(appData.biographies)) appData.biographies = [];
  if (!appData.bioTriggered || typeof appData.bioTriggered !== 'object') appData.bioTriggered = {};
  if (appData.bioBackfillDone === undefined) appData.bioBackfillDone = false;
  appData.settings = Object.assign({}, defaultSettings, appData.settings || {});
/* 导入 / 恢复数据同样走版本迁移链（幂等），并留下迁移审计记录 */
  if (window.__dataMig && _impFromVer !== DATA_VERSION) {
    try {
      window.__dataMig.run(appData, _impFromVer, 'import');
    } catch (_me) {
      console.error('[dataMig] import 迁移失败', _me);
    }
  }
}
/* 导入不该让已经买下的限时装饰/场景提前失效：租期取「导入前」与「备份内」的较大值 */
function keepLongerLease(keep) {
  const tr = appData.tree;
  if (!tr || !keep) return;
  const applyTo = function (target, src) {
    if (!target || !src) return;
    Object.keys(src).forEach(function (id) {
      const oldVal = Number(src[id]) || 0;
      if (oldVal > (Number(target[id]) || 0)) target[id] = oldVal;
    });
  };
  applyTo(tr.decorExpires, keep.decor);
  applyTo(tr.sceneExpires, keep.scene);
}
/* 抽奖的「已抽次数」是只增账本：导入时取「导入前」与「备份内」的较大值。
   备份相当于时间机器，不保护的话「导出 → 抽完 → 导入」就能反复抽。
   只护这一个字段：金币、记录、计划、成就等**照常回档** —— 用户本来就该能恢复旧数据。 */
function keepMonotonicLottery(keepUsed) {
  const tr = appData.tree;
  if (!tr) return;
  const used = Number(keepUsed) || 0;
  if (used > (Number(tr.lotteryUsed) || 0)) tr.lotteryUsed = used;
  syncLotteryCount();
}
/* 应用备份数据并刷新全部界面 */
function applyBackupData(data, successMsg) {
  const _keepLease = {
    decor: Object.assign({}, (appData.tree && appData.tree.decorExpires) || {}),
    scene: Object.assign({}, (appData.tree && appData.tree.sceneExpires) || {})
  };
  const _keepUsed = (appData.tree && appData.tree.lotteryUsed) || 0;
  normalizeBackupData(data);
  keepLongerLease(_keepLease);
  keepMonotonicLottery(_keepUsed);
  saveData();
  _refreshDataViews(successMsg || '✅ 数据已应用');
}
/* 数据变更后的统一刷新：覆盖式还原（applyBackupData）与合并式导入（_backupFinishMerge）
   共用这一份实现 —— 两处各写一遍必然漂移，而漂移的表现是「导入后某一页不刷新」。 */
function _refreshDataViews(successMsg) {
  UIFX.applySettingsToUI();
  UIFX.applyGroupStates();
  UIFX.renderTodos();
  UIFX.renderHabits();
  UIFX.renderLogs();
  UIFX.renderStats();
  UIFX.updateRoundStats();
  UIFX.updateTodayStats();
  UIFX.refreshTodoSelect();
  if (appData.settings.darkMode) document.body.classList.add('dark-mode');
  else document.body.classList.remove('dark-mode');
  UIFX.updateChromeTheme();
  /* 0.3.1 修补：上面这行才真正把 dark-mode 改成备份里的模式，
     而更上面的 applySettingsToUI 已经先按**旧**模式上报过一次底色
     （它只加不减，且上报发生在这次增删之前）→ 不补这一下，还原成深色后
     杀进程重进仍会白闪。复用主题引擎里那份唯一实现（主题引擎不存在时静默跳过）。 */
  try {
    if (window.themeEngine && typeof themeEngine.reportTint === 'function') themeEngine.reportTint();
  } catch (e) { if (window.__silent) window.__silent(e, '0E:applyBackupData:tint'); }
  updateAutoBackupInfo();
  if (successMsg) UIFX.toast(successMsg);
}