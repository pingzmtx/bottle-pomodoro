// @layer: L2
/* ============================================================
 * sync.js · 离线变更队列 + 同步适配器（2026-10-23） ｜症状：离线改动同步不上去 · 同步重复
 * ============================================================
 * 目标：**后端还没写，但同步这条链先跑通、先被测住。**
 *
 * 为什么先做队列而不是先做接口层：
 *   接后端时最痛的不是「怎么发请求」，是「离线期间改的东西怎么不丢、怎么不重复、
 *   怎么在冲突时不覆盖用户刚改的内容」。这三件事全在客户端，现在就能做完、能测。
 *   服务端只要实现 SyncAdapter 的两个方法（push / pull），其余代码一行不改。
 *
 * 组成：
 *   appData.outbox     变更队列 [{uid, kind, op, at}]，同 uid 合并、超限裁旧
 *   SyncAdapter        适配器接口，默认 noop（不发任何请求）
 *   syncNow()          推一次 + 拉一次 + 合并
 *   applyRemoteBatch() 合并远端数据（墓碑优先 + 记录级 LWW，规则在 00_pure_core）
 *
 * 三条不变量（C113 守）：
 *   ① 队列永不含重复 uid（同一记录只保留最后一次变更）
 *   ② push 失败时队列**不清空**（宁可重推，不能丢）
 *   ③ 只有 ack 里明确确认的 uid 才出队（不做「全清」，防止服务端半成功时丢变更）
 * 函数索引（TOC）：_unionArr/_outboxCap/_kindOfUid/enqueueChange/outboxAck/setSyncAdapter/_syncCursor/_setSyncCursor/_parentTodoOfChild/syncPayload/applyRemoteBatch/syncNow
 * ============================================================ */
/* 数组型对象块的并集：按内容指纹去重，**再按指纹排序**。
   为什么必须排序：并集是「本地在前、远端追加」，A 得到 [a,b,c]、B 得到 [b,c,a] ——
   _canon 对数组是有序比较，两端内容相同却被判成「没对上」，就会永远卡在这条差异上。
   排序后同样的集合必然得到同样的数组，一步收敛。
   只用于「累积型」集合（成就 / 标签 / 待领奖励）：丢一条就再也拿不回来。
   顺序型数组（lifeGoalOrder）不用它：并集会把用户删掉的目标复活。 */
function _unionArr(local, remote) {
  const bag = new Map();
  const add = function (it) {
    let k;
    try { k = (typeof _canon === 'function') ? _canon(it) : JSON.stringify(it); } catch (e) { k = String(it); }
    if (!bag.has(k)) bag.set(k, it);
  };
  (Array.isArray(local) ? local : []).forEach(add);
  (Array.isArray(remote) ? remote : []).forEach(add);
  return Array.from(bag.keys()).sort().map(function (k) { return bag.get(k); });
}

const OUTBOX_MAX = 2000;              /* 启用同步时的队列上限（编辑风暴也够撑） */
const OUTBOX_MAX_IDLE = 200;          /* 未启用同步时只留最近 200 条：
                                         它此时只是"最近改过什么"的日志，留 2000 条等于
                                         每次 saveData 多序列化 ~120KB（localStorage 是同步 API）。 */

/* 当前该用哪个上限：适配器真的能推 或 有配对设备（/台数未知）时才放开到 2000。
   ★ 为什么「未知」也放开：pairedCount 来自原生回包（sync.info）。页面刚重载、
     回包还没到时它是 -1 —— 若此时按 200 算，用户一次大扫除改 300 条，
     最早的 100 条变更被静默裁掉（下一次只能靠指纹+全量补差捞回来）。
     裁掉的是**变更记录**而不是数据，所以宁可乐观留多。 */
function _outboxCap() {
  const ad = window.SyncAdapter;
  if (ad && ad.enabled !== false && ad.name !== 'noop') return OUTBOX_MAX;
  const bs = window.BottleSync;
  if (bs && typeof bs.paired === 'function') {
    const n = Number(bs.paired());
    if (!isFinite(n)) return OUTBOX_MAX;
    if (n === -1 || n > 0) return OUTBOX_MAX;
  }
  return OUTBOX_MAX_IDLE;
}
const SYNC_CURSOR_KEY = 'tomato_sync_cursor';

/* 从 uid 前缀推 kind（rec_/todo_/habit_/memo_/sub_/cd_/remind_）。
   好处：touchRecord 不用改签名，任何地方打戳都自动带上正确的类型。 */
function _kindOfUid(uid) {
  const s = String(uid || '');
  const i = s.indexOf('_');
  return i > 0 ? s.slice(0, i) : 'record';
}

/* 入队。合并规则走纯函数 outboxMerge（与单测同一份实现，不另写一遍）。 */
function enqueueChange(uid, kind, op) {
  if (!uid) return;
  if (!Array.isArray(appData.outbox)) appData.outbox = [];
  appData.outbox = outboxMerge(appData.outbox, uid, kind || _kindOfUid(uid), op || 'upsert', Date.now(), _outboxCap());
}

/* 出队：只移除服务端明确 ack 的 uid。
   ★ 不做「推送成功就全清」——服务端返回 200 但只落了一半时，全清就等于丢变更。 */
function outboxAck(uids) {
  if (!Array.isArray(uids) || !uids.length) return 0;
  if (!Array.isArray(appData.outbox)) { appData.outbox = []; return 0; }
  const ack = Object.create(null);   /* uid 来自服务端：避免 __proto__ 键让出队失效 */
  uids.forEach(function (u) { if (u) ack[String(u)] = 1; });
  const before = appData.outbox.length;
  appData.outbox = appData.outbox.filter(function (c) { return c && !ack[String(c.uid)]; });
  return before - appData.outbox.length;
}

/* ---- 适配器接口 ----------------------------------------------------------
 * 服务端接入时实现这两个方法即可，业务代码零改动：
 *   push({ changes, records, tombstones, cursor }) → Promise<{ ack: [uid], cursor }>
 *   pull(cursor)                                   → Promise<{ records, todos, tombstones, cursor }>
 * 默认 noop：ack 为空 → 队列不清空 → 下次上线继续推（不丢）。
 */
window.SyncAdapter = {
  name: 'noop',
  enabled: false,
  push: function () { return Promise.resolve({ ack: [], cursor: null }); },
  pull: function (cursor) { return Promise.resolve({ records: [], todos: [], tombstones: [], cursor: cursor }); }
};

function setSyncAdapter(adapter) {
  if (!adapter || typeof adapter.push !== 'function' || typeof adapter.pull !== 'function') {
    throw new Error('[sync] 适配器必须实现 push() 与 pull()');
  }
  window.SyncAdapter = adapter;
  appData.settings = appData.settings || {};
  appData.settings.syncEnabled = adapter.enabled !== false;
  return adapter;
}

function _syncCursor() {
  try { return JSON.parse(TFStorage.read(SYNC_CURSOR_KEY) || 'null'); } catch (e) { return null; }
}
function _setSyncCursor(c) {
  try { TFStorage.write(SYNC_CURSOR_KEY, JSON.stringify(c)); } catch (e) {
    /* 存不下只是下次多拉一点，不影响正确性；但仍要上报，否则配额满了用户永远查不到 */
    if (window.__silent) window.__silent(e, '01b3:cursor');
  }
}

/* 子任务 / 提醒是**嵌套**在待办里的（todos[].subs / todos[].reminds），
   它们自己不是顶层集合。推的时候必须换成「父待办的完整快照」——
   否则 changes 里有这个 uid、payload 里却没有数据，服务端只能静默忽略，
   表现为「子任务改了但另一台设备永远看不到」。 */
function _parentTodoOfChild(uid) {
  const list = appData.todos || [];
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (!t) continue;
    const kids = (t.subs || []).concat(t.reminds || []);
    for (let j = 0; j < kids.length; j++) {
      if (kids[j] && idEq(kids[j].uid, uid)) return t;
    }
  }
  return null;
}

/* 组装本次要推的东西：队列里每条 → 对应集合里的当前快照。
   已删除的记录在本地已经不存在了，只推墓碑（服务端据此删）。 */
function syncPayload() {
  const box = Array.isArray(appData.outbox) ? appData.outbox : [];
  /* 键名必须和 _kindOfUid 切出来的前缀一致：`lg_xxx` → 'lg'、`rv_xxx` → 'rv'。
     写成 'lifeGoal' / 'review' 永远命中不到，下面 `if (!pool) return;` 会静默丢弃。 */
  const byKind = {
    record: [], todo: [], habit: [], memo: [], cd: [], lg: [], ph: [], rv: [],
    /* 2026-11 多端同步补齐的 5 类。漏一个的症状不是报错，而是「按另一种记录发出去」
       （下面没有回落分支了，所以现在是「静默不发」）：
         wf     → 周重点（旧代码把它塞进 records，对端会多出一条假专注记录）
         area   → 人生目标的分区       hcat → 习惯分类
         reward → 自定义奖励           wish → 愿望清单 */
    wf: [], area: [], hcat: [], reward: [], wish: []
  };
  const seen = { todo: Object.create(null) };
  const changes = [];

  const takeTodo = function (t) {
    if (!t || !t.uid) return;
    const k = String(t.uid);
    if (seen.todo[k]) return;
    seen.todo[k] = 1;
    byKind.todo.push(t);
  };

  box.forEach(function (c) {
    if (!c || !c.uid) return;
    changes.push({ uid: String(c.uid), kind: c.kind, op: c.op, at: c.at });
    if (c.op === 'delete') return;                     /* 删除只靠墓碑，不带快照 */
    const k = c.kind || 'record';

    /* 嵌套集合：转成父待办快照 */
    if (k === 'sub' || k === 'remind') { takeTodo(_parentTodoOfChild(c.uid)); return; }

    const pool = k === 'record' ? appData.records
      : k === 'todo' ? appData.todos
        : k === 'habit' ? appData.habits
          : k === 'memo' ? appData.memos
            : k === 'cd' ? appData.countdowns
              : k === 'lg' ? appData.lifeGoals
                : k === 'ph' ? appData.lifePhases
                : k === 'rv' ? appData.reviews
                  : k === 'wf' ? appData.weekFocus
                    : k === 'area' ? appData.lifeAreas
                      : k === 'hcat' ? appData.habitCats
                        : k === 'reward' ? appData.selfRewards
                          : k === 'wish' ? appData.wishes
                            : null;
    /* ★ 未知 kind 一律不发：旧版这里是 `(byKind[k] || byKind.record)`，
       于是 area_xxx 这种没登记的集合会被当成**专注记录**发给对端
       （多一条假记录，两端一致、无报错、指纹也看不出来）。 */
    if (!pool || !byKind[k]) return;
    for (let i = 0; i < pool.length; i++) {
      if (idEq(pool[i] && pool[i].uid, c.uid)) {
        if (k === 'todo') takeTodo(pool[i]);
        else byKind[k].push(pool[i]);
        break;
      }
    }
  });

  return {
    changes: changes,
    records: byKind.record,
    todos: byKind.todo,
    habits: byKind.habit,
    memos: byKind.memo,
    countdowns: byKind.cd,
    lifeGoals: byKind.lg,
    lifePhases: byKind.ph,
    reviews: byKind.rv,
    weekFocus: byKind.wf,
    lifeAreas: byKind.area,
    habitCats: byKind.hcat,
    selfRewards: byKind.reward,
    wishes: byKind.wish,
    /* 墓碑不再整表带：P2P 走会话快照（sync_p2p 的 _p2pTombBatch），
       整表带上会让 42 批基线多传 5.9MB。字段保留（空数组）以兼容未来的后端适配器，
       那边仍可按需自己填。 */
    tombstones: [],
    cursor: _syncCursor()
  };
}

/* 合并远端一批数据。规则全部在纯函数层（mergeRemoteRecords / mergeKeyedMap / mergeSetMap /
   mergeTombstoneLists）：墓碑优先 → 记录级 LWW → 缺 uid 丢弃。这里只负责
   「落到 appData 上 + 保存 + 刷界面」。
   opts（第 2 参，可选）：{ skewMs, deferSave, deferRender, saveCtx }
     · skewMs     = 我的时钟域 − 对方的时钟域，透传给 mergeRemoteRecords（§10.2）
     · deferSave  = true 时不调 saveData()（分块同步每块都存一次 20MB 会卡死）
     · deferRender= true 时不重绘（会话内一次都不渲染，commit 时统一一次）
     · saveCtx    = 'sync' 时把 _saveCtx 置位，仅供「空写守卫的同步删除例外」
   ★ 三个开关互相独立；三个都缺省 = 与改动前逐字相同的行为。 */
function applyRemoteBatch(batch, opts) {
  if (!batch || typeof batch !== 'object') {
    return { records: 0, todos: 0, habits: 0, memos: 0, countdowns: 0, tombs: 0 };
  }
  const o = opts || {};
  const _saveCtxPrev = (typeof __set__saveCtx === 'function') ? _saveCtx : null;
  if (o.saveCtx === 'sync' && typeof __set__saveCtx === 'function') __set__saveCtx('sync');
  try {
    const tombs = mergeTombstoneLists(appData.tombstones, batch.tombstones, TOMBSTONE_MAX);
    const mopts = { skewMs: Number(o.skewMs) || 0 };
    /* ① 13 个数组集合：同一个合并器，逐个落地（漏一个 = 那一类永远同步不过来） */
    const r = mergeRemoteRecords(appData.records, batch.records, tombs, mopts);
    const t = mergeRemoteRecords(appData.todos, batch.todos, tombs, mopts);
    const h = mergeRemoteRecords(appData.habits, batch.habits, tombs, mopts);
    const m = mergeRemoteRecords(appData.memos, batch.memos, tombs, mopts);
    const c = mergeRemoteRecords(appData.countdowns, batch.countdowns, tombs, mopts);
    const lg = mergeRemoteRecords(appData.lifeGoals, batch.lifeGoals, tombs, mopts);
    const ph = mergeRemoteRecords(appData.lifePhases, batch.lifePhases, tombs, mopts);
    const rv = mergeRemoteRecords(appData.reviews, batch.reviews, tombs, mopts);
    const wf = mergeRemoteRecords(appData.weekFocus, batch.weekFocus, tombs, mopts);
    const ar = mergeRemoteRecords(appData.lifeAreas, batch.lifeAreas, tombs, mopts);
    const hc = mergeRemoteRecords(appData.habitCats, batch.habitCats, tombs, mopts);
    const sr = mergeRemoteRecords(appData.selfRewards, batch.selfRewards, tombs, mopts);
    const wi = mergeRemoteRecords(appData.wishes, batch.wishes, tombs, mopts);

    appData.tombstones = tombs;
    appData.records = r.list;
    appData.todos = t.list;
    appData.habits = h.list;
    appData.memos = m.list;
    appData.countdowns = c.list;
    appData.lifeGoals = lg.list;
    appData.lifePhases = ph.list;
    appData.reviews = rv.list;
    appData.weekFocus = wf.list;
    appData.lifeAreas = ar.list;
    appData.habitCats = hc.list;
    appData.selfRewards = sr.list;
    if (Array.isArray(appData.wishes) || Array.isArray(batch.wishes)) appData.wishes = wi.list;

    /* ② 4 个映射集合。tombSet 必须与 mergeRemoteRecords 里那份 tombOf 同一份推导
       （各建一份一旦不同步，就会出现「记录集合删了、日记没删」的对不齐）。 */
    const tombSet = Object.create(null);
    tombs.forEach(function (x) { if (x && x.uid) tombSet[String(x.uid)] = 1; });

    if (!appData.mustDos || typeof appData.mustDos !== 'object' || Array.isArray(appData.mustDos)) appData.mustDos = {};
    if (!appData.mustDosAt || typeof appData.mustDosAt !== 'object' || Array.isArray(appData.mustDosAt)) appData.mustDosAt = {};
    if (!appData.diaries || typeof appData.diaries !== 'object' || Array.isArray(appData.diaries)) appData.diaries = {};

    /* mustDosAt 取两者的较大值：否则「本机改过一次」会被对端的旧时间戳盖回去 */
    if (batch.mustDosAt && typeof batch.mustDosAt === 'object' && !Array.isArray(batch.mustDosAt)) {
      Object.keys(batch.mustDosAt).forEach(function (k) {
        const remoteT = Number(batch.mustDosAt[k]) || 0;
        const localT = Number(appData.mustDosAt[k]) || 0;
        if (remoteT > localT) appData.mustDosAt[k] = remoteT;
      });
    }
    const dy = mergeKeyedMap(appData.diaries, batch.diaries,
      function (k) { return 'diary_' + k; },
      function (v) { return (v && Number(v.updatedAt)) || 0; }, tombSet);
    const md = mergeKeyedMap(appData.mustDos, batch.mustDos,
      function (k) { return 'must_' + k; },
      function (v, k) { return Number(appData.mustDosAt[k]) || 0; }, tombSet);
    appData.diaries = dy.map;
    appData.mustDos = md.map;

    /* ③ 对象块（0.6.17）：settings / tree / 成就 / 排行 … 整块 LWW。
       为什么必须有：主题（settings.theme）和成长树（tree）过去完全不在同步范围里，
       用户在 A 换成「玫瑰松」，B 同步十次还是「番茄」—— 这不是「没对上」，
       是压根没传。判据用 metaAt 旁表（落盘前由 __touchObjStamps 打戳）。
       ★ 应用后必须调 __set__objSynced：把内容指纹对齐、戳落成远端值；
         否则下一次落盘会把刚合并的内容当成本地新改动，再推回去，两端无限乒乓。 */
    let objApplied = 0, objSkipped = 0;
    const objs = (batch.objects && typeof batch.objects === 'object') ? batch.objects : null;
    if (objs) {
      const objKeys = (typeof P2P_OBJECT_KEYS !== 'undefined' && P2P_OBJECT_KEYS) ? P2P_OBJECT_KEYS : [];
      const skew = Number(o.skewMs) || 0;
      for (let oi = 0; oi < objKeys.length; oi++) {
        const key = objKeys[oi];
        if (!Object.prototype.hasOwnProperty.call(objs, key)) continue;
        const item = objs[key];
        const rv = item && item.v;
        /* ★ 0.6.19：非对象也要收。
           以前只有一句 `typeof rv !== 'object'` 就跳过 —— 于是：
             · bioBackfillDone（布尔）永远不会落地 → 真机上同步完永远挂着
               「没对上的：人物志回填」；
             · lifeGoalOrder / unlockedAchievements / usedTags / biographies /
               pendingAchRewards（数组）虽然 typeof 是 object，但会掉进下面的
               Object.assign 浅合并 → 数组被摊成 {"0":..,"1":..} 的怪对象，
               比不同步更糟（`.includes()` / `.length` 全废）。
           现在按类型分三路：数组整体替换（累积型并集）、对象浅合并、原值直接赋值。 */
        if (rv === undefined || rv === null) { objSkipped++; continue; }
        const rts = (Number(item.ts) || 0) + skew;      /* 远端戳 → 本机时钟域 */
        const lts = (typeof __objTs === 'function') ? __objTs(key) : 0;
        const local = appData[key];

        /* 「做过就是做过」的标记：true 不能被 false 盖回去。
           bioBackfillDone = 历史人物志补记跑过没有（只跑一次；被 false 覆盖后
           下次启动会重跑一遍，凭空多出重复的人物志条目）。
           这类标记不参与 LWW，也不受「发起方优先」影响，直接 OR。 */
        if (key === 'bioBackfillDone') {
          const nv = (local === true) || (rv === true);
          if (nv === (local === true)) { objSkipped++; continue; }
          appData[key] = nv;
          if (typeof __set__objSynced === 'function') __set__objSynced(key, 1);
          objApplied++;
          continue;
        }

        /* 内容已经一样：不写盘、不计应用数。放在最前面，是为了让「平局也应用」
           的规则不会变成每轮都改一遍同样的值（写盘 + 触发保存风暴）。 */
        let sameContent = false;
        try {
          sameContent = (typeof _canon === 'function') && _canon(local === undefined ? null : local) === _canon(rv);
        } catch (eSame) { sameContent = false; }
        if (sameContent) { objSkipped++; continue; }

        /* 老数据没有 metaAt（0/0）：谁新谁旧无从而知。规则取「发起方赢」——
           发起方是用户刚点同步的那台，通常就是他刚改过设置的那台；
           `dir==='pull'` 是发起方在拉别人的数据 → 不覆盖本地；
           `dir==='push'` 是应答方收到发起方的推送 → 应用。
           没有这条，两台都是 0 戳时会互相覆盖，谁最后到达谁赢 —— 用户看到的
           就是「有时候主题对了，有时候又变回番茄」。 */
        if (!rts && !lts && String(o.dir || '') === 'pull') { objSkipped++; continue; }
        /* 0.6.19：`<=` 改成 `<`。两端戳**完全相等**（同一次操作 / 时钟精度到秒）时，
           以前两边都判「远端不更新」→ 谁都不动手，内容永远差一条，
           界面就一直挂着「没对上的：××」。平局也应用，配合上面的 sameContent，
           第二趟就必然收敛（不会来回写）。 */
        if (rts > 0 && rts < lts) { objSkipped++; continue; }

        let merged;
        if (Array.isArray(rv)) {
          /* 累积型集合（成就 / 标签 / 待领奖励）取并集：丢一条就再也拿不回来；
             顺序型（lifeGoalOrder）整体替换：并集会把用户删掉的目标复活。 */
          if (key === 'unlockedAchievements' || key === 'usedTags' || key === 'pendingAchRewards') {
            merged = _unionArr(local, rv);
          } else {
            merged = rv.slice();
          }
        } else if (typeof rv === 'object') {
          /* 顶层浅合并：远端是「那个时刻的完整状态」，但旧版本可能缺新字段 → 保留本地独有的键 */
          merged = Object.assign({}, (local && typeof local === 'object' && !Array.isArray(local)) ? local : {}, rv);
          /* tree 的壁纸/树背景 base64 在发送侧被剥空 → 保留本机原图，别被空串覆盖 */
          if (key === 'tree') {
            ['customWallpaper', 'customTreeBg'].forEach(function (f) {
              const r = merged[f];
              const l = appData.tree && appData.tree[f];
              if (r && r._stripped) {
                merged[f] = Object.assign({}, r, { data: (l && l.data) || '' });
                delete merged[f]._stripped;
              }
            });
          }
        } else {
          merged = rv;          /* 布尔 / 数字 / 字符串 */
        }
        appData[key] = merged;
        /* 戳落成 1（而不是 Date.now()）表示「这份内容来自同步、不是本地新改动」：
           用 now 会让应答方摇身变成权威，下一轮把同样的内容再推回去 —— 内容不变，
           但每轮都要写一遍盘。1 只是「比 0 新一点」，足以阻止重复覆盖。 */
        if (typeof __set__objSynced === 'function') __set__objSynced(key, rts > 0 ? rts : 1);
        objApplied++;
      }
    }

    /* 打卡 / 跳过：key 在负载里是习惯 uid，本机是 h.id —— 换 key 的活儿由
       sync_p2p 的 _p2pApplyHabitMap 统一负责（它还要处理「习惯还没到」的缓冲）。
       网页侧没有它时（例如只有 sync.js 的单测）退回并集，不静默丢数据。 */
    let hl = 0, hs = 0;
    if (typeof _p2pApplyHabitMap === 'function' && (batch.habitLogs || batch.habitSkips)) {
      hl = _p2pApplyHabitMap(batch.habitLogs, batch.habitSkips);
      hs = 0;
    } else {
      const l1 = mergeSetMap(appData.habitLogs, batch.habitLogs);
      const l2 = mergeSetMap(appData.habitSkips, batch.habitSkips);
      appData.habitLogs = l1.map;
      appData.habitSkips = l2.map;
      hl = l1.changed;
      hs = l2.changed;
    }

    const changed = r.added + r.updated + t.added + t.updated
      + h.added + h.updated + m.added + m.updated + c.added + c.updated
      + lg.added + lg.updated + rv.added + rv.updated + wf.added + wf.updated
      + ph.added + ph.updated
      + ar.added + ar.updated + hc.added + hc.updated + sr.added + sr.updated + wi.added + wi.updated
      + dy.changed + md.changed + hl + hs + objApplied;
    if (changed || (batch.tombstones && batch.tombstones.length)) {
      if (!o.deferSave) saveData();
      if (!o.deferRender) {
        try {
          invalidateStatsCache();
          if (typeof UIFX.renderTodos === 'function') UIFX.renderTodos();
          if (typeof UIFX.renderLogs === 'function') UIFX.renderLogs();
          if (typeof UIFX.updateTodayStats === 'function') UIFX.updateTodayStats();
          if (typeof UIFX.renderHabits === 'function') UIFX.renderHabits();
        } catch (e) { if (window.__silent) window.__silent(e, '01b3:render'); }
      }
    }
    return {
      records: r.added + r.updated, todos: t.added + t.updated,
      habits: h.added + h.updated, memos: m.added + m.updated, countdowns: c.added + c.updated,
      lifeGoals: lg.added + lg.updated, lifePhases: ph.added + ph.updated,
      reviews: rv.added + rv.updated, weekFocus: wf.added + wf.updated,
      lifeAreas: ar.added + ar.updated, habitCats: hc.added + hc.updated,
      selfRewards: sr.added + sr.updated, wishes: wi.added + wi.updated,
      diaries: dy.changed, mustDos: md.changed, habitMaps: hl + hs,
      tombs: tombs.length,
      /* objects：整块对象（settings/tree/…）本次真正落地的个数。原生按「非 skipped/tombs
         的键」求和 → 界面会显示「收下 1 条」，比 0 更诚实。 */
      objects: objApplied,
      skipped: r.skipped + t.skipped + h.skipped + m.skipped + c.skipped + lg.skipped + ph.skipped + rv.skipped
        + wf.skipped + ar.skipped + hc.skipped + sr.skipped + wi.skipped + objSkipped
    };
  } finally {
    /* _saveCtx 只在这一小段里是 'sync'：绝不外溢到 UI 路径（否则一次误清空能拿到例外） */
    if (o.saveCtx === 'sync' && typeof __set__saveCtx === 'function') __set__saveCtx(_saveCtxPrev);
  }
}

/* 同步一次：推 → ack 出队 → 拉 → 合并 → 存游标。
   ★ 任何一步失败都不清空队列（服务端没确认 ≠ 已送达）。
   ★ 并发保护：同一时刻只跑一次（定时器 + 手动触发的常见冲突）。 */
let _syncing = false;
function syncNow(opts) {
  const o = opts || {};
  if (_syncing) return Promise.resolve({ skipped: 'busy' });
  const ad = window.SyncAdapter;
  if (!ad || ad.enabled === false) return Promise.resolve({ skipped: 'disabled' });
  _syncing = true;
  const payload = syncPayload();
  if (!o.force && !payload.changes.length && !payload.cursor) {
    _syncing = false;
    return Promise.resolve({ skipped: 'empty' });
  }
  return Promise.resolve()
    .then(function () { return ad.push(payload); })
    .then(function (res) {
      const r = res || {};
      const acked = outboxAck(r.ack || []);
      return Promise.resolve()
        .then(function () { return ad.pull(r.cursor !== undefined ? r.cursor : payload.cursor); })
        .then(function (batch) {
          const applied = applyRemoteBatch(batch || {});
          if (batch && batch.cursor !== undefined) _setSyncCursor(batch.cursor);
          /* ★ 出队必须落盘：applyRemoteBatch 只在「拉到了变化」时才 saveData，
             服务端回「没有新数据」时出队只改了内存 → 重启后已送达的变更又回到队列，
             队列越滚越大、每次都重推一遍。 */
          if (acked > 0) saveData();
          _syncing = false;
          return { pushed: payload.changes.length, acked: acked, applied: applied };
        });
    })
    .catch(function (e) {
      _syncing = false;
      /* 失败保留队列：下次上线重推（幂等由服务端按 uid+updatedAt 保证） */
      if (window.__silent) window.__silent(e, '01b3:syncNow');
      return { error: String((e && e.message) || e), queued: (appData.outbox || []).length };
    });
}
