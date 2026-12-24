/*
 * 函数索引（TOC）：lwwPick/_tiePick/_canon/mergeRemoteRecords/mergeKeyedMap/mergeSetMap/mergeTombstoneLists/push/outboxMerge
 */
// @layer: L0
/* ============================================================
 * pure_core_sync.js · 由 pure_core.js 第 3342–3841 行拆出（纯移动，不改逻辑）
 * 职责：同步合并规则 / 映射集合合并 / 双模导出（__pure）
 * ============================================================ */
/* ===== 同步合并规则（纯函数，2026-10-23）=====================================
 * 为什么放在纯函数层：这是唯一「接后端时最容易写错、又最难在浏览器里复现」的一段逻辑。
 * 放在这里 = Node 单测可覆盖 = 不会等上线才发现「删除被复活 / 旧值覆盖新值」。
 *
 * 三条规则，按优先级：
 *   ① 墓碑优先：只要 uid 在墓碑里，就判删除 —— 用户点过删除，之后任何更新都不该让它复活；
 *   ② 记录级 LWW：updatedAt 大的赢（相等时保留本地，避免无意义的抖动）；
 *   ③ 未知形状不合并：缺 uid 的远端记录直接丢弃（服务端不该产生这种数据，
 *      真出现了说明协议错位，宁可少一条也不要把脏数据灌进本地）。
 * ========================================================================= */

/* 单条比较：'local' | 'remote' | 'same'
   local/remote 任一方缺失时，另一方直接胜（新增 / 删除后的残留）。
   skewMs（可选第 3 参）：`skewMs = 我的时钟域 − 对方的时钟域`（符号写死，不许第二种解释）。
   于是 `remote.updatedAt + skewMs` = 「对方那条记录的时刻，在我的时间轴上」。
   ★ 与 sinceInPeerDomain 的 offset **方向相反、不可互换**：把「我域的水位」搬到对端域用加 offset，
     把「对端的记录」搬到我的域用减 offset。缺省 0 时行为与两参版本逐字相同。 */
function lwwPick(localRec, remoteRec, skewMs) {
  var hasL = !!(localRec && typeof localRec === 'object');
  var hasR = !!(remoteRec && typeof remoteRec === 'object');
  if (!hasL && !hasR) return 'same';
  if (!hasL) return 'remote';
  if (!hasR) return 'local';
  var tl = Math.floor(Number(localRec.updatedAt) || 0);
  var tr = Math.floor(Number(remoteRec.updatedAt) || 0) + Math.floor(Number(skewMs) || 0);
  if (tl === tr) return _tiePick(localRec, remoteRec);   /* 平局：内容决胜，两端必然一致 */
  return tr > tl ? 'remote' : 'local';
}

/* 平局判定：对「稳定序列化后的整条记录」做字典序比较，取更大的那条。
   为什么必须确定：两端各算一次，若规则含随机/时钟/对象键序，就会各留各的 → 永久分歧。
   触发概率极低（同毫秒 + 同一 uid 且两端都改），但一旦触发不处理就是「指纹永远不等」
   —— 指纹只含 uid:updatedAt，这种分歧它看不见。 */
function _tiePick(localRec, remoteRec) {
  var a = _canon(localRec), b = _canon(remoteRec);
  if (a === b) return 'same';
  return b > a ? 'remote' : 'local';
}

/* 稳定序列化（只用于比较，不用于存储）。
   ★ 必须递归：todos[].subs / reminds 是数组（元素是对象），旧实现用 String(o[k])
     会把整个数组压成 "[object Object]" → 「只有子任务不同」的两条记录 _canon 相等
     → 判 'same' → 两端各留各的 → 永久分歧，而指纹（只含 uid:updatedAt）永远发现不了。
   ★ 类型标记：null→'z'、undefined→'u'（两者在 JSON 里不可区分，但在 _canon 里必须不同，
     canon-type-tags 用例就是这么断言的）；数字归一（1 与 1.0 不能算出两个串）；
     字符串带长度前缀（'a|b' 与 'a'+'|b' 不能撞车）；对象键排序（键序无关）。 */
function _canon(o) {
  if (o === null) return 'z';
  if (o === undefined) return 'u';
  var t = typeof o;
  if (t === 'number') return 'n' + String(Number(o));
  if (t === 'boolean') return 'b' + (o ? '1' : '0');
  if (t === 'string') return 's' + o.length + ':' + o;
  if (Array.isArray(o)) {
    var av = [];
    for (var i = 0; i < o.length; i++) av.push(_canon(o[i]));
    return '[' + av.join(',') + ']';
  }
  var ks = [];
  for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ks.push(k);
  ks.sort();
  var out = [];
  for (var j = 0; j < ks.length; j++) out.push(ks[j].length + ':' + ks[j] + '=' + _canon(o[ks[j]]));
  return '{' + out.join('\u0001') + '}';
}

/* 把远端一批记录并进本地列表。返回 { list, added, updated, skipped }。
   ★ 不修改入参（纯函数）：调用方拿到新数组再替换 appData 里的字段，
     这样「合并失败」永远不会把本地数据搞成半截状态。
   opts（可选第 4 参）：{ skewMs }。skewMs 原样透传给 lwwPick，
   存下来的仍是胜者的**原始对象（原始 updatedAt）** —— 绝不写回校正后的值，
   否则两端对同一条记录存了两个不同的 updatedAt，指纹永远对不上。 */
function mergeRemoteRecords(localList, remoteList, tombstones, opts) {
  var skewMs = Math.floor(Number((opts && opts.skewMs) || 0)) || 0;
  var locals = Array.isArray(localList) ? localList : [];
  var remotes = Array.isArray(remoteList) ? remoteList : [];
  var tombs = Array.isArray(tombstones) ? tombstones : [];

  /* ★ 字典一律 Object.create(null)：uid 来自远端/备份，是**用户可控输入**。
     用普通 {} 时 uid="__proto__" 会命中 Object.prototype 那条链：
       - tombOf["__proto__"] 永远 !== undefined → 该记录被判"已删除"，静默丢弃；
       - byUid["__proto__"] 拿到 Object.prototype → 把**原型对象**当成一条记录塞进结果；
       - mergeTombstoneLists 里更直接：读 .deletedAt 抛 TypeError，整次同步失败。
     项目里 deepSanitize 早就在防原型污染，这里不能成为新的缺口。
     （实证见 C115：四条断言分别对应上面三种表现。） */
  var tombOf = Object.create(null);
  tombs.forEach(function (t) {
    if (t && t.uid) tombOf[String(t.uid)] = Number(t.deletedAt) || 0;
  });

  var byUid = Object.create(null);
  var order = [];
  var kept = [];                       /* 无 uid 的本地记录：原样保留，不参与合并 */
  locals.forEach(function (r) {
    if (!r) return;
    if (!r.uid) { kept.push(r); return; }
    var k = String(r.uid);
    /* ★ 同 uid 只在 order 里占一次位：否则输出两份**同一个对象引用**，
       界面上同一条记录显示两次，而且改一处两处都变。 */
    if (!byUid[k]) { byUid[k] = r; order.push(k); }
  });

  var added = 0, updated = 0, skipped = 0;
  remotes.forEach(function (r) {
    if (!r || !r.uid) { skipped++; return; }           /* 缺 uid：协议错位，丢弃 */
    var k = String(r.uid);
    /* ① 墓碑优先：删过的，任何远端更新都不接 */
    if (tombOf[k] !== undefined) { skipped++; return; }
    var cur = byUid[k];
    if (!cur) { byUid[k] = r; order.push(k); added++; return; }
    /* ② 记录级 LWW（skewMs 缺省 0 → 与三参老调用逐字相同） */
    if (lwwPick(cur, r, skewMs) === 'remote') { byUid[k] = r; updated++; }
    else skipped++;
  });

  var out = [];
  order.forEach(function (k) {
    var rec = byUid[k];
    if (!rec) return;
    /* ① 本地这条若已被墓碑标记，也要移除（另一端删的，这边得跟着删） */
    if (tombOf[String(rec.uid)] !== undefined) return;
    out.push(rec);
  });
  /* ★ 无 uid 的本地老记录必须原样留在结果里：
     本函数不该假设「调用方一定已经迁移过」。丢一条就是丢一条用户数据，
     而它只会出现在「迁移之前就被同步触发」的窄窗口里 —— 越难复现越不能赌。 */
  return { list: kept.concat(out), added: added, updated: updated, skipped: skipped };
}

/* ===== 映射集合（{key: 值}）的合并：日记 / 必做 / 打卡 / 跳过 =====
 * 为什么单独两条：mergeRemoteRecords 吃的是数组 + uid，而 diaries / mustDos 是
 * {日期: …}、habitLogs / habitSkips 是 {习惯key: [日期]} —— 按 key 不按 uid，
 * 塞进 mergeRemoteRecords 会被「缺 uid 丢弃」整批静默丢掉（100% 用户会撞上）。
 *
 * ① 按日期 key，逐日 LWW（diaries / mustDos）
 *    uidOf(k)  → 该 key 对应的 uid（'diary_'+date / 'must_'+date），用于查墓碑
 *    tsOf(v,k) → 该条目的时间戳（diary 取自身 updatedAt；mustDos 取「必做时间戳旁表」那一天的读数）
 *    tombSet   → Object.create(null)，键是 uid，必须与 mergeRemoteRecords 里那份
 *                tombOf 是**同一份推导**（各建一份就会「记录集合删了、日记没删」）
 * ② 集合并集（habitLogs / habitSkips）：打卡只有「有/没有」，天然 CRDT，不需要 LWW。
 *    并集天然幂等：跑两次 changed === 0。
 * 两条都返回 { map, changed }，都**不改入参**。
 * ========================================================================== */
function mergeKeyedMap(localMap, remoteMap, uidOf, tsOf, tombSet) {
  var out = Object.create(null), k;
  var src = localMap && typeof localMap === 'object' ? localMap : {};
  for (k in src) if (Object.prototype.hasOwnProperty.call(src, k)) out[k] = src[k];
  if (!remoteMap || typeof remoteMap !== 'object') return { map: out, changed: 0 };
  /* 两个取值的钩子都做防御：少传一个不该让整次合并抛错（远端数据进来时
     「抛一次」= 这一批全丢，比「按 0 时间戳合并」糟得多）。 */
  var _ts = typeof tsOf === 'function' ? tsOf : function () { return 0; };
  var changed = 0;
  for (k in remoteMap) {
    if (!Object.prototype.hasOwnProperty.call(remoteMap, k)) continue;
    var r = remoteMap[k];
    if (!r) continue;
    var _uid = typeof uidOf === 'function' ? String(uidOf(k)) : '';
    if (tombSet && _uid && tombSet[_uid]) {            /* 对端删过这一天 → 本地也删掉 */
      if (out[k] !== undefined) { delete out[k]; changed++; }
      continue;
    }
    var cur = out[k];
    if (!cur) { out[k] = r; changed++; continue; }
    var tr = _ts(r, k) || 0, tc = _ts(cur, k) || 0;
    if (tr > tc) { out[k] = r; changed++; continue; }
    /* 0.6.14：平局（最常见的是两端都没 updatedAt，都是 0）按内容确定性决胜。
       旧实现在平局时保留本地 → 两端各留各的：界面显示「同步完成」，同一天的
       日记/必做内容却不一样，而指纹只含 key:时间，永远发现不了。
       规则与 mergeRemoteRecords 的 _tiePick 一致：稳定序列化后取字典序更大的。 */
    if (tr === tc && typeof _canon === 'function' && _canon(r) > _canon(cur)) {
      out[k] = r; changed++;
    }
  }
  return { map: out, changed: changed };
}

/* 集合并集：字符串数组按「前 10 位日期」归一后去重、升序。
   为什么归一：两端可能一个存 'YYYY-MM-DD'、一个存完整 ISO 串；不归一会同一天算两条。 */
function mergeSetMap(localMap, remoteMap) {
  var out = Object.create(null), k;
  var src = localMap && typeof localMap === 'object' ? localMap : {};
  for (k in src) {
    if (!Object.prototype.hasOwnProperty.call(src, k)) continue;
    out[k] = Array.isArray(src[k]) ? src[k].slice() : [];
  }
  if (!remoteMap || typeof remoteMap !== 'object') return { map: out, changed: 0 };
  var changed = 0;
  for (k in remoteMap) {
    if (!Object.prototype.hasOwnProperty.call(remoteMap, k)) continue;
    var rv = Array.isArray(remoteMap[k]) ? remoteMap[k] : [];
    var lv = Array.isArray(out[k]) ? out[k] : (out[k] = []);
    var set = Object.create(null);
    lv.forEach(function (d) { set[String(d).slice(0, 10)] = 1; });
    for (var i = 0; i < rv.length; i++) {
      var d = String(rv[i]).slice(0, 10);
      if (!set[d]) { set[d] = 1; lv.push(d); changed++; }
    }
    if (lv.length) { lv.sort(); out[k] = lv; }
  }
  return { map: out, changed: changed };
}

/* 墓碑并集（与 01b 的 mergeTombstones 同语义，纯函数版供单测与同步层共用）：
   同 uid 保留更晚的 deletedAt，按时间裁到 max 条。 */
function mergeTombstoneLists(a, b, max) {
  var cap = Number(max) > 0 ? Number(max) : 2000;
  var idx = Object.create(null), out = [];
  function push(x) {
    if (!x || !x.uid) return;
    var k = String(x.uid);
    var t = Number(x.deletedAt) || 0;
    if (idx[k] === undefined) { idx[k] = out.length; out.push({ uid: k, kind: x.kind || 'record', deletedAt: t }); }
    else if (t > out[idx[k]].deletedAt) {
      out[idx[k]].deletedAt = t;
      if (x.kind) out[idx[k]].kind = x.kind;
    }
  }
  (Array.isArray(a) ? a : []).forEach(push);
  (Array.isArray(b) ? b : []).forEach(push);
  if (out.length > cap) {
    out.sort(function (x, y) { return x.deletedAt - y.deletedAt; });
    out = out.slice(-cap);
  }
  return out;
}
/* 变更队列的合并/裁剪（纯函数）：同 uid 只留最后一次，超过 cap 裁最旧。
   why 合并而不是全部保留：一次编辑会连打多次 touch（自动保存 5 秒一次），
   不合并的话队列里十条有九条是同一条记录的中间态，推上去只是浪费。 */
function outboxMerge(list, uid, kind, op, at, cap) {
  var arr = Array.isArray(list) ? list.slice() : [];
  var limit = Number(cap) > 0 ? Number(cap) : 2000;
  var hit = -1;
  for (var i = 0; i < arr.length; i++) {
    if (arr[i] && idEq(arr[i].uid, uid)) { hit = i; break; }
  }
  var rec = { uid: String(uid), kind: kind || 'record', op: op || 'upsert', at: Number(at) || 0 };
  if (hit >= 0) arr.splice(hit, 1);
  arr.push(rec);
  if (arr.length > limit) arr = arr.slice(-limit);
  return arr;
}

(function (g) {
  let api = {
    clipText: clipText,
    diaryFieldAt: diaryFieldAt,
    diaryOverviewParts: diaryOverviewParts,
    DIARY_FIELD_SPEC: DIARY_FIELD_SPEC,
    getTodayStr: getTodayStr,
    fmtTime: fmtTime,
    getDateStr: getDateStr,
    calcPomos: calcPomos,
    todoEstDurationMin: todoEstDurationMin,
    parseLocalDT: parseLocalDT,
    addMinutesToLocal: addMinutesToLocal,
    normDT: normDT,
    dtToInput: dtToInput,
    todoEstAuto: todoEstAuto,
    todoEstInfo: todoEstInfo,
    todoEstEnd: todoEstEnd,
    todoPomosForMinutes: todoPomosForMinutes,
    /* 计划重复周期（纯规则运算，见文件上方注释块） */
    dateStrToDate: dateStrToDate,
    addDaysStr: addDaysStr,
    daysBetweenStr: daysBetweenStr,
    daysInMonth: daysInMonth,
    isoWeekday: isoWeekday,
    normTodoRepeat: normTodoRepeat,
    todoRepeatMatches: todoRepeatMatches,
    todoRepeatMatchesNorm: todoRepeatMatchesNorm,
    todoOccursOn: todoOccursOn,
    nextTodoRepeatDate: nextTodoRepeatDate,
    todoRepeatExpired: todoRepeatExpired,
    todoRepeatLabel: todoRepeatLabel,
    todoEstPomos: todoEstPomos,
    todoBlocksOf: todoBlocksOf,
    todoValidSubs: todoValidSubs,
    todoSubProgress: todoSubProgress,
    todoSchedSnapshotOn: todoSchedSnapshotOn,
    todoScheduleLines: todoScheduleLines,
    /* 计划页「备忘」留言板（保留期规则） */
    MEMO_RETENTION_OPTIONS: MEMO_RETENTION_OPTIONS,
    MEMO_RETENTION_DEFAULT: MEMO_RETENTION_DEFAULT,
    MEMO_TEXT_MAX: MEMO_TEXT_MAX,
    memoRetentionMeta: memoRetentionMeta,
    normMemo: normMemo,
    normMemoList: normMemoList,
    memoSplitByRetention: memoSplitByRetention,
    memoDaysLeft: memoDaysLeft,
    /* 时间块计划板（几何/多轨布局） */
    TB_SLOT_MIN: TB_SLOT_MIN,
    TB_DAY_MINUTES: TB_DAY_MINUTES,
    TB_MIN_SPAN_MIN: TB_MIN_SPAN_MIN,
    TB_DRAW_MIN_MIN: TB_DRAW_MIN_MIN,
    TB_MAX_LANES: TB_MAX_LANES,
    TB_GRID_SLOT_MIN: TB_GRID_SLOT_MIN,
    TB_GRID_ROWS: TB_GRID_ROWS,
    TB_GRID_BANDS: TB_GRID_BANDS,
    TB_GRID_LANES: TB_GRID_LANES,
    tbGridCellOf: tbGridCellOf,
    tbGridMinOf: tbGridMinOf,
    tbGridRange: tbGridRange,
    tbGridCellsOf: tbGridCellsOf,
    tbGridSameCol: tbGridSameCol,
    tbHHMMToMin: tbHHMMToMin,
    tbMinToHHMM: tbMinToHHMM,
    tbHourLabel: tbHourLabel,
    tbSnapMin: tbSnapMin,
    tbSlotCount: tbSlotCount,
    tbBlockOf: tbBlockOf,
    /* 多段排期：额外段 + 一条计划 N 个块的唯一取数口径 */
    TODO_EXTRA_MAX: TODO_EXTRA_MAX,
    TODO_EXTRA_MIN_MIN: TODO_EXTRA_MIN_MIN,
    normExtraBlocks: normExtraBlocks,
    todoExtraBlocksOn: todoExtraBlocksOn,
    todoBlockDates: todoBlockDates,
    todoFirstBlockDate: todoFirstBlockDate,
    todoHistSchedDate: todoHistSchedDate,
    todoHasAnyBlock: todoHasAnyBlock,
    /* 重复计划的「按天单独排期」 */
    TODO_DAYPLAN_MAX_DAYS: TODO_DAYPLAN_MAX_DAYS,
    HABIT_DAYPLAN_MAX_DAYS: HABIT_DAYPLAN_MAX_DAYS,
    dayPlanNormAll: dayPlanNormAll,
    todoDayPlanNormAll: todoDayPlanNormAll,
    todoDayPlanOn: todoDayPlanOn,
    tbBlocksOf: tbBlocksOf,
    tbPrimaryBlockKey: tbPrimaryBlockKey,
    TODO_SCHED_LOG_MAX_PER_DAY: TODO_SCHED_LOG_MAX_PER_DAY,
    TODO_SCHED_LOG_KEEP_DAYS: TODO_SCHED_LOG_KEEP_DAYS,
    pruneTodoSchedLog: pruneTodoSchedLog,
    todoMainDateOf: todoMainDateOf,
    todoSchedSnapshotOf: todoSchedSnapshotOf,
    todoSchedPseudoTodo: todoSchedPseudoTodo,
    todoSchedPseudoTodos: todoSchedPseudoTodos,
    tbUnplannedSegments: tbUnplannedSegments,
    tbAuthScaleSegs: tbAuthScaleSegs,
    tbAssignLanes: tbAssignLanes,
    /* 森林（长期养成） */
    FOREST_TREE_LEVELS: FOREST_TREE_LEVELS,
    FOREST_MILESTONES: FOREST_MILESTONES,
    FOREST_RECENT_DAYS: FOREST_RECENT_DAYS,
    FOREST_ICONS_PER_DAY: FOREST_ICONS_PER_DAY,
    forestTreeOf: forestTreeOf,
    forestTreeLevelOf: forestTreeLevelOf,
    forestTreesPerRecord: forestTreesPerRecord,
    FOREST_TREES_MAX: FOREST_TREES_MAX,
    forestFromRecords: forestFromRecords,
    forestMilestones: forestMilestones,
    /* 四象限：分类常量 + 归一化 + 排序权重 */
    TODO_QUADS: TODO_QUADS,
    normQuad: normQuad,
    quadMeta: quadMeta,
    quadRank: quadRank,
    /* 习惯统计 */
    HABIT_WINDOW_DAYS: HABIT_WINDOW_DAYS,
    HABIT_FREQ_DEFAULT: HABIT_FREQ_DEFAULT,
    habitFreqPerWeek: habitFreqPerWeek,
    habitRepeatOf: habitRepeatOf,
    habitDueOn: habitDueOn,
    _habitDueFast: _habitDueFast, /* 仅供 check_repeat_consistency 对拍，业务勿调 */
    habitIntervalPlan: habitIntervalPlan,
    habitIsQuota: habitIsQuota,
    habitQuotaDueOn: habitQuotaDueOn,
    habitSkipSet: habitSkipSet,
    normHabitSkips: normHabitSkips,
    weekStartStr: weekStartStr,
    habitSkippedOn: habitSkippedOn,
    habitHiddenOn: habitHiddenOn,
    habitStreakUnit: habitStreakUnit,
    habitRepeatLabel: habitRepeatLabel,
    habitExpectedIn: habitExpectedIn,
    habitCurrentStreak: habitCurrentStreak,
    habitBestStreak: habitBestStreak,
    habitStats: habitStats,
    habitGrowthPoints: habitGrowthPoints,
    recentDateStrs: recentDateStrs,
    /* 艾宾浩斯复习 */
    EBBINGHAUS_INTERVALS: EBBINGHAUS_INTERVALS,
    EBBINGHAUS_GRADUATED: EBBINGHAUS_GRADUATED,
    REVIEW_GRADES: REVIEW_GRADES,
    reviewGradeMeta: reviewGradeMeta,
    ebIntervalDays: ebIntervalDays,
    ebStageName: ebStageName,
    ebReview: ebReview,
    ebIsDue: ebIsDue,
    ebIsGraduated: ebIsGraduated,
    ebGraduateReason: ebGraduateReason,
    ebRestoreState: ebRestoreState,
    REPEAT_WEEK_CN: REPEAT_WEEK_CN,
    getPomos: getPomos,
    isLogRecord: isLogRecord,
    isAwakeRecord: isAwakeRecord,
    focusSeconds: focusSeconds,
    asArray: asArray,
    lotteryQuotaOf: lotteryQuotaOf,
    lotteryAvailFrom: lotteryAvailFrom,
    TREE_AGE_TIERS: TREE_AGE_TIERS,
    dateStrToTs: dateStrToTs,
    treeAgeDays: treeAgeDays,
    treeAgeYears: treeAgeYears,
    treeAgeTierOf: treeAgeTierOf,
    treeAgeTierByDays: treeAgeTierByDays,
    addYearsToDate: addYearsToDate,
    rangeStatsFrom: rangeStatsFrom,
    isPomodoroRecord: isPomodoroRecord,
    typeLabel: typeLabel,
    /* CSV 表格（记录 → 表头 + 行，唯一定义处） */
    csvCell: csvCell,
    planSubsText: planSubsText,
    recordsCsvTable: recordsCsvTable,
    computeRoundStats: computeRoundStats,
    mergeLogRecords: mergeLogRecords,
    fmtTomatoNum: fmtTomatoNum,
    pomosToMinutes: pomosToMinutes,
    fmtHM: fmtHM,
    fmtClockHM: fmtClockHM,
    clockHour12: clockHour12,
    setHour12: setHour12,
    deepSanitize: deepSanitize,
    /* id 工具：内联 handler 安全嵌入 + 跨类型 id 容错比较 */
    idArg: idArg,
    idEq: idEq,
    findSubById: findSubById,
    /* 常量一并导出：未来给 calcPomos 补单测时用常量表达期望值，禁止写死 1500 */
    POMO_BASE_SECONDS: POMO_BASE_SECONDS,
    FONT_SCALE_STEPS: FONT_SCALE_STEPS,
    FONT_SCALE_MIN: FONT_SCALE_MIN,
    FONT_SCALE_MAX: FONT_SCALE_MAX,
    fontScaleMeta: fontScaleMeta,
    normFontScale: normFontScale,
    /* 习惯分类（展开的文件夹）+ 计划子任务快照 */
    HABIT_CAT_UNGROUPED: HABIT_CAT_UNGROUPED,
    HABIT_CAT_NAME_MAX: HABIT_CAT_NAME_MAX,
    habitCatOf: habitCatOf,
    normHabitCatName: normHabitCatName,
    normHabitCats: normHabitCats,
    habitCatGroups: habitCatGroups,
    HABIT_SUB_TEXT_MAX: HABIT_SUB_TEXT_MAX,
    habitSubsOf: habitSubsOf,
    normHabitSubText: normHabitSubText,
    normHabitSubDate: normHabitSubDate,
    normHabitSubTime: normHabitSubTime,
    normHabitSubs: normHabitSubs,
    normHabitBlocks: normHabitBlocks,
    habitBlocksOf: habitBlocksOf,
    habitBlocksOn: habitBlocksOn,
    habitDayPlanNormAll: habitDayPlanNormAll,
    habitDayPlanOn: habitDayPlanOn,
    hmToMin: hmToMin,
    minToHM: minToHM,
    normHabitHM: normHabitHM,
    habitSubsOn: habitSubsOn,
    habitSubsDoneOn: habitSubsDoneOn,
    PLAN_SUB_SNAPSHOT_MAX: PLAN_SUB_SNAPSHOT_MAX,
    LOG_PLAN_SUB_SHOW_MAX: LOG_PLAN_SUB_SHOW_MAX,
    snapshotPlanSubs: snapshotPlanSubs,
    planSubsSummaryText: planSubsSummaryText,
    REVIEW_GRADE_MASTERED: REVIEW_GRADE_MASTERED,
    LOG_MERGE_GAP_SECONDS: LOG_MERGE_GAP_SECONDS,
    LOG_MERGE_OVERLAP_TOL_SEC: LOG_MERGE_OVERLAP_TOL_SEC,
    LOG_DUP_TOLERANCE_SEC: LOG_DUP_TOLERANCE_SEC,
    POMO_DEFAULT_MINUTES: POMO_DEFAULT_MINUTES,
    MIN_FULL_MINUTES: MIN_FULL_MINUTES,
    DAY_MS: DAY_MS,
    POMO_ALMOST_FULL_MINUTES: POMO_ALMOST_FULL_MINUTES,
    COIN_EVERY_MINUTES: COIN_EVERY_MINUTES,
    /* 金币账本（余额 + 流水）纯函数 —— 记账入口在 01d3 的 coinEarn/coinSpend */
    COIN_TX_TYPES: COIN_TX_TYPES,
    coinTxTypeLabel: coinTxTypeLabel,
    coinTxNewId: coinTxNewId,
    coinTxMake: coinTxMake,
    coinLedgerSum: coinLedgerSum,
    coinLedgerDiff: coinLedgerDiff,
    coinTxUndoable: coinTxUndoable,
    coinLedgerTrim: coinLedgerTrim,
    /* 金币收益乘数链（时长档位 × 连续加成 × buff） */
    COIN_EARN_TUNING: COIN_EARN_TUNING,
    coinDurBase: coinDurBase,
    coinStreakMult: coinStreakMult,
    coinEarnFinal: coinEarnFinal,
    /* 数据契约：全局唯一 ID 生成 */
    newUid: newUid,
    /* 同步合并（纯函数，Node 可测） */
    lwwPick: lwwPick,
    mergeRemoteRecords: mergeRemoteRecords,
    mergeTombstoneLists: mergeTombstoneLists,
    outboxMerge: outboxMerge,
    /* 映射集合合并 + 平局/稳定序列化（同步与单测共用同一份实现） */
    mergeKeyedMap: mergeKeyedMap,
    mergeSetMap: mergeSetMap,
    _canon: _canon,
    _tiePick: _tiePick,
    DIARY_NON_TEXT_KEYS: DIARY_NON_TEXT_KEYS,
    diaryMoodLevel: diaryMoodLevel, diaryMoodEmoji: diaryMoodEmoji, diaryMoodText: diaryMoodText, diaryEntriesText: diaryEntriesText, diaryListText: diaryListText
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  g.__pure = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
