/*
 * 函数索引（TOC）：normExtraBlocks/todoBlocksOf/todoSortAnchor/dayPlanNormAll/todoDayPlanNormAll/todoDayPlanOn/todoExtraBlocksOn/todoBlockDates/todoFirstBlockDate/todoHistSchedDate/todoHasAnyBlock/tbBlockObjsOf（+13 更多）
 */
// @layer: L0
/* ============================================================
 * pure_core_schedule.js · 由 pure_core.js 第 2407–3079 行拆出（纯移动，不改逻辑）
 * 职责：排期段 / dayPlan / 提醒 / 排期快照
 * ============================================================ */
/* ===== 排期段（唯一数据形状）=====
 * t.blocks = [{ start: 'YYYY-MM-DD HH:MM', end: 'YYYY-MM-DD HH:MM' }, ...]
 *   · **所有段平等**，没有主段/另排之分；
 *   · 提醒是独立字段 t.remindAt，只负责"到点响"，不参与画块；
 *   · 段的身份 = (任务, start)，不引入新 id，删除按 start 字符串定位；
 *   · 日期不单独存，一律取 start 的前 10 位（与快照按日归档同一口径）。
 * 约束（写入期校验在 01d 的 todoAddBlock）：
 *   同日、end > start、≥10 分钟（一格）、同任务内不重叠、每任务 ≤24 段。
 * 旧名 normExtraBlocks 保留为别名，调用点逐步替换。 */
const TODO_EXTRA_MAX = 24;
const TODO_EXTRA_MIN_MIN = 10;
/* 任意输入 → 干净的额外段数组（升序、去重、截断）。
   非法项**静默丢弃**而不是抛：脏数据只该少画一个块，不该让整张网格挂掉。 */
function normExtraBlocks(arr) {
  const out = [];
  if (!Array.isArray(arr)) return out;
  const seen = {};
  for (let i = 0; i < arr.length; i++) {
    const b = arr[i];
    if (!b || typeof b !== 'object') continue;
    /* 先做**严格的日期形状校验**再做 normDT：Date 会把 2026-13-01 静默进位成
       、把 2026-02-30 进位成 03-02 —— 脏数据不该被"修好"后画到另一天。
       六条约束合成一个 ok 判断（而不是六个 early-return）：少一层分支，
       也避免"哪条没过"在阅读时被拆散。 */
    const sdRaw = String(b.start == null ? '' : b.start).trim().slice(0, 10);
    const edRaw = String(b.end == null ? '' : b.end).trim().slice(0, 10);
    const s = normDT(b.start);
    const e = normDT(b.end);
    const sm = tbHHMMToMin(s);
    const em = tbHHMMToMin(e);
    const ok = !!s && !!e && sm != null && em != null
      && /^\d{4}-\d{2}-\d{2}$/.test(sdRaw) && /^\d{4}-\d{2}-\d{2}$/.test(edRaw)
      && s.slice(0, 10) === sdRaw && e.slice(0, 10) === edRaw  /* 被进位过 → 丢弃 */
      && sdRaw === edRaw                                       /* 同日：跨午夜不支持 */
      && e > s                                                 /* 同格式字符串比较安全 */
      && em - sm >= TODO_EXTRA_MIN_MIN;                        /* 不足一格不画 */
    if (!ok) continue;
    if (seen[s]) continue;                          /* 同一开始时刻只留一条 */
    seen[s] = 1;
    out.push({ start: s, end: e });
  }
  out.sort(function (a, b) { return a.start < b.start ? -1 : (a.start > b.start ? 1 : 0); });
  return out.length > TODO_EXTRA_MAX ? out.slice(0, TODO_EXTRA_MAX) : out;
}
/* ===== 一条计划的全部排期段（唯一取数入口）=====
 * 新写法读 t.blocks；没有这个字段时，从旧字段合成（remindAt+estEnd 一段 + extraBlocks），
 * 只读、不写回 —— 老存档打开即用，不会因为升级丢掉已经排好的时间。 */
function todoBlocksOf(t, settings) {
  if (!t || typeof t !== 'object') return [];
  /* ★ 空数组要继续往下走（2026-11-06）。新建计划一律写 blocks: []，
     以前这里看到「是数组」就直接返回，于是 remindAt 上排的那段永远不会被算出来 ——
     日程表上看得见提醒时刻、列表却说这条没排期（掉进「📌 未排期」）。 */
  if (Array.isArray(t.blocks) && t.blocks.length) return normExtraBlocks(t.blocks);
  const out = [];
  const s0 = normDT(t.remindAt);
  if (s0) {
    let e0 = normDT(t.estEnd);
    if (!e0) {
      const mins = todoEstDurationMin(todoEstPomos(t), settings);
      if (mins > 0) e0 = addMinutesToLocal(s0, mins);
    }
    if (e0 && e0 > s0) out.push({ start: s0, end: e0 });
  }
  normExtraBlocks(t.extraBlocks).forEach(function (b) { out.push(b); });
  return normExtraBlocks(out);
}
/* ===== 排序锚点：「接下来那一段」=====
 * 「按计划时间」排序时，一条有多段的计划该拿哪一段去比？
 * 每过一段，就按下一段的开始时间排。
 * 规则：取**第一个还没结束**的段（正在进行中的也算它）；全部已结束 → 取最后一段的起点。
 *   前者让任务随着时间推进自然下移；后者保证「全过的」仍按时间先后排，且天然排在未来的前面。
 * 只读、不改数据。返回 { start, end }；没有段 → 空串（排序时按空值垫底）。 */
function todoSortAnchor(t, settings, nowDT) {
  const now = normDT(nowDT) || '';
  /* 今天被单独排过 → 按覆盖段排（用户刚把今天挪到 19:00，排序还得按 21:00 就自相矛盾）。
     其它情况仍按模板。 */
  const _ov = now ? todoDayPlanOn(t, now.slice(0, 10)) : [];
  const blocks = _ov.length ? _ov : todoBlocksOf(t, settings);
  if (!blocks.length) return { start: '', end: '' };
  if (now) {
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const en = normDT(b.end) || normDT(b.start);
      if (!en || en > now) return { start: b.start, end: b.end };
    }
  }
  const last = blocks[blocks.length - 1];
  return { start: last.start, end: last.end };
}
/* ===== 重复计划的「按天单独排期」（dayPlan）=====
 * 真实需求：「每天」的重复计划只有**一套**排期模板，
 * 21:00 那条每天都是 21:00；哪天想改成早上，只能改模板 → 之后天天都变。
 * 于是加一层「某天单独一套」：t.dayPlan = { 'YYYY-MM-DD': [ {start,end}, … ] }
 *
 * 三条硬规则（写在这里，因为它们是这条数据结构的全部语义）：
 *  1. **只对查那一天生效**：tbBlocksOf 一看到这天有覆盖就整组替换模板（不是叠加）——
 *     「今天改成 19:00」= 今天只有 19:00，模板那条 21:00 不该还留在屏幕上。
 *  2. **过去的日子不受影响**：历史块读的是排期快照（todoSchedLog），已冻结；
 *     覆盖只改「今天及以后」，所以改哪天都不会动到前几天。
 *  3. **日切时清掉过期的覆盖**：昨天那套覆盖留着只会让 dayPlan 无限长大；
 *     清除之前 resetTodoOccurrence 已经先冻结了快照，块不会丢。
 *
 * 段存完整 datetime（与 t.blocks 同一形状）→ 直接复用 normExtraBlocks 的全部校验，
 * 不另立一套「只有钟点」的格式。键是日期，段必须落在同一个键日子里（跨天不支持）。
 * 一天最多 24 段、整个 dayPlan 最多 TODO_DAYPLAN_MAX_DAYS 天 —— 脏数据只该少画块，不该卡页面。 */
const TODO_DAYPLAN_MAX_DAYS = 60;
/* 任意输入 → { 'YYYY-MM-DD': [已清洗段] }，只保留有段的日期，按日期升序。
   ★ 2026-11-09 起计划与习惯共用这一份（习惯的 h.dayPlan 同形状）：
     同一个「单日覆盖」概念只允许有一处清洗口径，否则迟早两边对脏数据的耐心不一样。 */
function dayPlanNormAll(src, maxDays) {
  const out = {};
  if (!src || typeof src !== 'object' || Array.isArray(src)) return out;
  const cap = (Number(maxDays) > 0) ? Number(maxDays) : TODO_DAYPLAN_MAX_DAYS;
  const keys = Object.keys(src).sort();
  let days = 0;
  for (let i = 0; i < keys.length; i++) {
    const ds = String(keys[i] || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ds)) continue;
    /* 形状对不等于日子存在：'2026-13-01' 过得了正则 → 用"能不能原样往返"做真值校验 */
    const _dt = new Date(ds + 'T00:00:00');
    if (isNaN(_dt.getTime()) || getDateStr(_dt) !== ds) continue;
    const segs = normExtraBlocks(src[keys[i]]).filter(function (b) {
      return b.start.slice(0, 10) === ds;
    });
    if (!segs.length) continue;
    if (++days > cap) break;
    out[ds] = segs;
  }
  return out;
}
function todoDayPlanNormAll(t) {
  if (!t || typeof t !== 'object' || !t.dayPlan || typeof t.dayPlan !== 'object') return {};
  return dayPlanNormAll(t.dayPlan, TODO_DAYPLAN_MAX_DAYS);
}
/* 这一天有没有「单独排期」。返回该日的段（已清洗升序）；没有就空数组。 */
function todoDayPlanOn(t, dateStr) {
  const ds = String(dateStr == null ? '' : dateStr).slice(0, 10);
  if (!ds) return [];
  const all = todoDayPlanNormAll(t);
  return all[ds] || [];
}
/* 某一天生效的额外段（已清洗、已排序） */
function todoExtraBlocksOn(t, dateStr) {
  const ds = String(dateStr == null ? '' : dateStr).slice(0, 10);
  if (!t || !ds) return [];
  return normExtraBlocks(t.extraBlocks).filter(function (b) { return b.start.slice(0, 10) === ds; });
}
/* 这条计划**有块**的所有日期（主段日期 ∪ 额外段日期），升序。
   重复计划的「主段日期」仍只取初始排期日 —— 与 todoOccursOn 的 startDs 同口径。 */
function todoBlockDates(t, settings) {
  if (!t) return [];
  const set = {};
  const out = [];
  const add = function (ds) {
    if (ds && !set[ds]) { set[ds] = 1; out.push(ds); }
  };
  if (t._hist && Array.isArray(t._histBlocks)) {
    t._histBlocks.forEach(function (b) { add(String(b.rawStart || '').slice(0, 10)); });
    out.sort();
    return out;
  }
  todoBlocksOf(t, settings).forEach(function (b) { add(b.start.slice(0, 10)); });
  /* 单独排期的那几天也算「有块的日子」：清掉模板之后只剩覆盖的日子，
     不加这一行 → 那天画得出块、却进不了列表/冻结不了快照。 */
  const _dp = todoDayPlanNormAll(t);
  Object.keys(_dp).forEach(function (ds) { add(ds); });
  out.sort();
  return out;
}

function todoFirstBlockDate(t) {
  const ds = todoBlockDates(t);
  return ds.length ? ds[0] : '';
}
/* 这条计划**历史上**排过期的最后一天（只查排期快照，不看当前块）。
   为什么需要它：一次性计划的段过了日子会被 clearStaleOneOffSchedule 清掉
   （remindAt 清空、blocks 清空），活对象上再也算不出「它曾经排在昨天」。
   列表分组若只看活对象，就会把一条**明明白白排过昨天**的任务归进
   「📌 未排期（没设开始时间，不随日期变）」—— 事实是设过，只是那天过去了。
   快照是这件事的唯一残留（保留 3 年，见 TODO_SCHED_LOG_KEEP_DAYS）。
   参数 log 由调用方传排期快照表，纯函数不自取存档。
   返回 YYYY-MM-DD；从没排过 → ''。 */
function todoHistSchedDate(t, log) {
  if (!t || t.id == null || !log || typeof log !== 'object') return '';
  const key = String(t.id);
  let best = '';
  const keys = Object.keys(log);
  for (let i = 0; i < keys.length; i++) {
    const ds = String(keys[i]).slice(0, 10);
    if (ds.length !== 10) continue;
    const arr = log[keys[i]];
    if (!Array.isArray(arr)) continue;
    if (ds > best && todoSchedSnapshotOn(arr, key)) best = ds;
  }
  return best;
}
/* 这条计划在 ds 这天有没有块（网格取数口径） */
function todoHasAnyBlock(t, ds, startDs) {
  if (!t) return false;
  return todoOccursOn(t, ds, startDs) || todoExtraBlocksOn(t, ds).length > 0
    || todoDayPlanOn(t, ds).length > 0;
}
/* 一条计划在某天的**全部**块（主段 + 额外段）。日程网格的唯一取数入口。
   返回契约（单位必须分清，混用必现位置错乱）：
     startMin / endMin  当天分钟数（0–1440），喂 tbPaperLayout
     rawStart / rawEnd  完整 datetime 串，给快照、文案、缓存
     deadline           分钟数（不是 "HH:MM"），额外段恒 null
     estPomos / actPomos 额外段恒 0（番茄数是工作量，不随时间安排变）
   ★ 历史伪任务（_hist）走冻结分支：快照是「那天该画成什么样已经定死了」，
     不能再经过 normExtraBlocks —— 否则今天的规则会改写历史。 */
/* 段（完整 datetime）→ 网格要的块对象。tbBlocksOf 的两个分支共用这一处，
   避免「模板一套字段、覆盖一套字段」漏掉 deadline/estPomos 之类的键。 */
function tbBlockObjsOf(t, segs, ds) {
  const out = [];
  (segs || []).forEach(function (b) {
    const sm = tbHHMMToMin(b.start);
    const em = tbHHMMToMin(b.end);
    if (sm == null || em == null) return;
    out.push({
      startMin: sm,
      endMin: em,
      /* rawStart/rawEnd 的日期必须是**这一天**（ds）：重复任务的段挂在首日，
         拿首日当 rawStart 会让快照/缓存按日期读时错位。 */
      rawStart: b.start.slice(0, 10) + ' ' + b.start.slice(11, 16),
      rawEnd: b.end.slice(0, 10) + ' ' + b.end.slice(11, 16),
      /* 所有段平等：这里恒为 false，渲染层不再画虚线区分 */
      isExtra: false,
      key: String(t.id) + '|' + ds + '|' + sm,
      order: sm,
      title: String(t.title == null ? '' : t.title),
      tag: String(t.tag == null ? '' : t.tag),
      quad: normQuad(t.quad),
      deadline: tbHHMMToMin(t.deadline),
      estPomos: todoEstPomos(t),
      actPomos: Number(t.actualPomodoros) || 0,
      done: !!t.done
    });
  });
  /* 排序按**完整时间**（rawStart 含日期）：跨天多段的先后由日期决定，
     只比 startMin 会让「明天 08:00」排在「今天 20:00」前面。 */
  out.sort(function (a, b) {
    return (a.rawStart + '|' + a.key) < (b.rawStart + '|' + b.key) ? -1 : 1;
  });
  return out;
}

function tbBlocksOf(t, settings, dateStr) {
  if (!t) return [];
  if (t._hist && Array.isArray(t._histBlocks)) return t._histBlocks.slice();
  const ds = String(dateStr == null ? '' : dateStr).slice(0, 10);
  if (!ds) return [];
  /* ★ 按天覆盖优先于一切模板：「今天改成 19:00」就是今天只有 19:00，
     模板那条 21:00 不能还留在屏幕上 —— 所以这里是**整组替换**，不是叠加。
     放在 dayPlan 归一之后、todoBlocksOf 之前：没有模板段、只有覆盖的日子也要能画。
     历史伪任务走上面的 _hist 分支，永远不受今天的 dayPlan 影响。 */
  const _ov = todoDayPlanOn(t, ds);
  if (_ov.length) return tbBlockObjsOf(t, _ov, ds);
  const all = todoBlocksOf(t, settings);
  if (!all.length) return [];
  const baseDate = all[0].start.slice(0, 10);
  /* 段画在哪一天：
     · 段自己的日期 → 照原样画；
     · 重复任务的其它命中日 → **整套段**平移到那天。
       重复就是"同一份安排再来一次"：几段一起搬。
       只搬第一段会让第二段停在首日，用户看到的就是"第二天少了一段"。 */
  const isRep = !!normTodoRepeat(t.repeat);
  /* 重复计划：这一天必须是规则命中的日子（首日同样要过规则，见 todoOccursOn）。
     否则「每周日」的计划会在它被创建的那一天（可能是周三）画出一块。 */
  if (isRep && !todoOccursOn(t, ds, baseDate)) return [];
  /* ★ 非重复任务的段可以排在**不同的天**（多段排期允许跨天）。
     以前这里对 baseDate === ds 的情况把 `all` 全量返回，并且 rawStart 一律写成 ds
     → 「今天 20:00 + 明天 08:00」会被画成今天两块（明天那块被冒领成今天的 8:00），
     折叠行的日期也对不上（需求：「不同的隔天排期这都不一样」）。
     现在：非重复只取**自己的日期 = ds** 的段；重复任务仍把整套段平移到 ds（保持相对天偏移）。 */
  /* 平移量：重复任务**总是**按「查看日 − 首日」平移（同日时 shift=0，也走同一条路径）。
     一次性任务不平移，只认段自己的日期。 */
  const shift = isRep ? daysBetweenStr(baseDate, ds) : -1;
  /* 先算出「这一天该有的段」（已按平移量搬到 ds 那天），再交给 tbBlockObjsOf 统一映射。
     以前映射逻辑内联在这里，和覆盖分支各写一遍字段 —— 漏掉 deadline / estPomos
     这种"模板有、覆盖没有"的差异时，只会在某个界面上表现成空白，很难追。 */
  const segs = [];
  all.forEach(function (b) {
    const bd0 = String(b.start).slice(0, 10);
    if (shift < 0 && bd0 !== ds) return;
    /* bd0 已由 todoBlocksOf 归一（合法日期），平移不会失败，无需再兜底判空 */
    const bd = shift > 0 ? addDaysStr(bd0, shift) : bd0;
    segs.push({ start: bd + ' ' + b.start.slice(11, 16), end: bd + ' ' + b.end.slice(11, 16) });
  });
  return tbBlockObjsOf(t, segs, ds);
}
/* ===== 每段排期各自提醒=====
 * 原来只认 t.remindAt 一个时刻、t.reminded 一个布尔 —— 一条计划排了多段
 * （8:20–9:00 和 9:20–9:40）也只会在第一段起点响一次，第二段永远沉默。
 *
 * 这里把「当天该响的每一段」摊平成一列，一段一个 key，各自确认：
 *   { ack, key, at, hhmm, startMin, endMin, idx, n, extra }
 *     ack  —— 落进 t.remindAcked 的那个键（日期|起始分钟），确认就写它
 *     key  —— 提醒队列里的任务 id（`<id>` 主段、`<id>#<hhmm>` 其它段）
 *     at   —— 'YYYY-MM-DD HH:MM'，到点判据用它做字符串比较
 *     idx/n—— 第几段 / 共几段，只用于文案（只有 1 段时不提"第几段"）
 * 有排期就按排期走；**没排期但手设了提醒**的仍按 remindAt 响一次（老用法不能废）。
 */
function todoRemindSlots(t, settings, dateStr) {
  const ds = String(dateStr == null ? '' : dateStr).slice(0, 10);
  if (!t || !/^\d{4}-\d{2}-\d{2}$/.test(ds)) return [];
  if (t.done) return [];
  const acked = (t.remindAcked && typeof t.remindAcked === 'object' && !Array.isArray(t.remindAcked)) ? t.remindAcked : {};
  const blocks = tbBlocksOf(t, settings, ds) || [];
  const out = [];
  const seen = {};
  const idStr = String(t.id);
  blocks.forEach(function (b) {
    if (!b) return;
    const sm = Number(b.startMin);
    if (!isFinite(sm)) return;
    const hhmm = tbMinToHHMM(sm);
    if (seen[hhmm]) return; /* 同一起点只响一次（主段与额外段重合时别重复） */
    seen[hhmm] = 1;
    const ack = ds + '|' + sm;
    out.push({
      ack: ack,
      key: out.length === 0 ? idStr : idStr + '#' + hhmm,
      at: ds + ' ' + hhmm,
      hhmm: hhmm,
      startMin: sm,
      endMin: Number(b.endMin),
      extra: !!b.isExtra,
      acked: !!acked[ack]
    });
  });
  /* 没排期、只有提醒时刻：按 remindAt 单独一条（ack 用 remindAt 的时分，避免与日切冲突） */
  if (!out.length) {
    const ra = String(t.remindAt == null ? '' : t.remindAt);
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(ra) && ra.slice(0, 10) === ds) {
      const sm = tbHHMMToMin(ra.slice(11, 16));
      const ack = ds + '|' + sm;
      out.push({ ack: ack, key: idStr, at: ra, hhmm: ra.slice(11, 16), startMin: sm, endMin: sm, extra: false, acked: !!acked[ack] });
    }
  }
  const n = out.length;
  out.forEach(function (s, i) {
    s.idx = i + 1;
    s.n = n;
  });
  return out;
}
/* 这一段的提醒是否已经确认过。
   t.reminded 是旧版的"整条计划已提醒"布尔：只对**第一段**生效，用来平滑迁移
   （老存档里 reminded=true 的计划不该在新版里再被催一次）。 */
function todoRemindSlotAcked(t, slot) {
  if (!slot) return true;
  if (slot.acked) return true;
  if (t && t.reminded && slot.idx === 1) return true;
  return false;
}

/* 这一天的「主块」key：有主段就用主段，否则用最早的额外段；空数组返回 ''。
   唯一用途 = 让实际段（tbActualOf）对同一条计划只取一次，避免 N 块画 N 份。 */
function tbPrimaryBlockKey(blocks) {
  if (!blocks || !blocks.length) return '';
  for (let i = 0; i < blocks.length; i++) if (!blocks[i].isExtra) return blocks[i].key;
  return blocks[0].key;
}

/* ===== 计划「排期快照」：历史那天的预计块不能依赖一个会被删掉的对象 =====
 * 用户报：一次性计划勾完成后，次日 checkNewDay 会把它从活动计划列表
 * 里删掉（列表只装当前任务）；而日程表的**预计块**是从 todos 现算的 ——
 * 于是回看那一天只剩 records 画出实际块，预计块凭空消失，看着像"计划从没存在过"。
 *
 * 两件事必须分开：
 *   · 「实际做了多久、几点到几点」是记录（records）的事实 —— 记录永不删；
 *   · 「本来几点该做、做到几点」是计划在那一天的事实 —— 冻结成快照，跟着那一天走。
 * 所以计划**脱离活动列表的那一刻**（勾完成 / 排期被清回未排期）写一份快照进
 * 排期快照表 todoSchedLog[某天]，日程表渲染时按它补画预计块。
 * ★ 快照只读：伪任务不参与任何写回，也不会出现在计划列表里（列表只读活动计划表）。 */
const TODO_SCHED_LOG_MAX_PER_DAY = 200; /* 一天最多留多少条排期快照，防脏数据把存档撑爆 */
/* 快照保留天数：只留最近 3 年。
   快照只为「回看某天当时怎么排的」服务，实际专注记录仍在 records 里（永久保留）。
   按天无限攒会让存档每年涨 1–2MB，最终拖慢保存、撞 localStorage 配额。 */
const TODO_SCHED_LOG_KEEP_DAYS = 1095;
/* 按日期裁掉过期快照：返回 { log, changed }。
   changed=false 时原样返回入参（不复制，避免每次启动都重建整个表）；
   changed=true 时返回新对象，调用方整体替换即可。
   非日期键一律丢弃 —— 它们永远不会被任何一天查到，只会占空间。 */
function pruneTodoSchedLog(log, today) {
  const src = (log && typeof log === 'object' && !Array.isArray(log)) ? log : {};
  const t = String(today == null ? '' : today).slice(0, 10);
  /* 两道校验合成一次：日期不合法 / 算不出截止日 → 原样返回（fail-open，不误删） */
  const cutoff = /^\d{4}-\d{2}-\d{2}$/.test(t) ? addDaysStr(t, -TODO_SCHED_LOG_KEEP_DAYS) : '';
  if (!cutoff) return { log: src, changed: false };
  const out = {};
  let changed = false;
  Object.keys(src).forEach(function (k) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(k) && k >= cutoff) out[k] = src[k];
    else changed = true;
  });
  return { log: changed ? out : src, changed: changed };
}
/* 只取**主段**的日期（remindAt，缺则 estEnd）；没有任何主段返回 ''。
   ⚠️ 多段计划请用 todoBlockDates / todoFirstBlockDate —— 这个函数看不见 extraBlocks，
      拿它判断「这条计划排在哪天」会漏掉"只有另排段"的日子。
      名字里保留 Main 就是为了让这层局限在使用处一眼可见。 */
function todoMainDateOf(t) {
  if (!t || typeof t !== 'object') return '';
  /* planDate 优先：它是用户「这天要做这条」的明确归属（不带提醒、不带排期块）。
     ★ 2026-11-06 加：在日程表某天点＋新建，不该靠 remindAt 表达归属 ——
       那样卡片上会凭空出现一个闹钟，而用户要的只是「那天能看到」。 */
  const p = String(t.planDate == null ? '' : t.planDate).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(p)) return p;
  const a = normDT(t.remindAt), b = normDT(t.estEnd);
  const ds = (a && a.slice(0, 10)) || (b && b.slice(0, 10)) || '';
  return /^\d{4}-\d{2}-\d{2}$/.test(ds) ? ds : '';
}
/* 一条计划在 dateStr 那天的排期快照；那天没有任何块返回 null。
 * ★ 判据是「有没有块」，不是「有没有 remindAt」—— 只有额外段的日子也必须能冻结，
 *   否则计划一被删，那天的段就跟着消失。 */
function todoSchedSnapshotOf(t, dateStr, settings) {
  if (!t || typeof t !== 'object') return null;
  const ds = String(dateStr || todoMainDateOf(t) || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ds)) return null;
  /* 光有形状不算日期：'2026-13-01' 也过得了正则。用"能不能原样往返"做真值校验，
     否则快照会挂在一个根本不存在的日子上（月历/网格永远查不到它 = 静默丢失）。 */
  const _dt = new Date(ds + 'T00:00:00');
  if (isNaN(_dt.getTime()) || getDateStr(_dt) !== ds) return null;
  /* 冻结「那天画出来的块」：直接存绘制结果，不存 extraBlocks 让读回时二次展开。
     这样即使原始段后来被删、清洗规则后来改了，历史那天也不会变。
     ★ 判据把「有额外段」也算作有排期：「只有额外段」的计划（没有 remindAt/estEnd）
       同样必须能冻结，否则计划一被删，那天的段就跟着消失
*/
  const blocks = tbBlocksOf(t, settings, ds);
  /* ★ 判据要同时认三样东西：提醒/预计结束、额外段、以及**显式排过的模板段**。
     以前不认第三种 —— 于是「只设了 blocks、没设提醒」的重复计划一整天都冻不下来，
     历史上那天的预计块就永久丢了（C96 的 C1 抓到的真缺陷）。
     用 todoBlocksOf（不依赖 settings 推算）而不是上面的 blocks：settings 缺省时
     blocks 会因为算不出预计时长而为空，那会把"有提醒但没设置"的情况误判成没块。 */
  if (!normDT(t.remindAt) && !normDT(t.estEnd) && !normExtraBlocks(t.extraBlocks).length
    && !todoDayPlanOn(t, ds).length && !todoBlocksOf(t, {}).length) return null;
  return {
    id: t.id,
    date: ds,
    title: t.title == null ? '' : String(t.title),
    quad: normQuad(t.quad),
    tag: t.tag == null ? '' : String(t.tag),
    /* 时间字段**原样冻结**：不做"平移到今天"，它就是那一天的样子 */
    remindAt: normDT(t.remindAt) || '',
    estEnd: normDT(t.estEnd) || '',
    estEndManual: !!t.estEndManual,
    deadline: t.deadline || null,
    pomodoros: Number(t.pomodoros) || 0,
    tbColor: t.tbColor || '',
    actPomos: Number(t.actualPomodoros) || 0,
    doneAt: Number(t.doneAt) || 0,
    blocks: blocks.map(function (b) {
      return { start: b.rawStart, end: b.rawEnd };
    })
  };
}
/* 快照 → 日程表能直接画的「伪任务」。字段沿用真任务的形状，tbBlockOf/配色原样复用。
 * 标 _hist:1 让视图知道它只是历史（点击不该跳计划卡、也不该被写回）。
 * _histBlocks = 冻结的块，tbBlocksOf 首个分支直通返回；旧快照没有 blocks 字段时留空，
 * 走回 tbBlockOf 的单段兼容路径（行为与改版前一致）。 */
function todoSchedPseudoTodo(snap) {
  if (!snap || !snap.id || snap.id === 0) return null;
  const hb = [];
  if (Array.isArray(snap.blocks)) {
    snap.blocks.forEach(function (b) {
      if (!b) return;
      const s = String(b.start || '');
      const e = String(b.end || '');
      const sm = tbHHMMToMin(s);
      const em = tbHHMMToMin(e);
      if (sm == null || em == null) return;
      hb.push({
        startMin: sm,
        endMin: em,
        rawStart: s,
        rawEnd: e,
        isExtra: !!b.isExtra,
        key: 'hist|' + s,
        order: sm,
        title: snap.title == null ? '' : String(snap.title),
        tag: snap.tag == null ? '' : String(snap.tag),
        quad: normQuad(snap.quad),
        deadline: tbHHMMToMin(snap.deadline),
        estPomos: b.isExtra ? 0 : (Number(snap.pomodoros) || 0),
        actPomos: b.isExtra ? 0 : (Number(snap.actPomos) || 0),
        done: true
      });
    });
  }
  return {
    id: snap.id,
    title: snap.title || '',
    quad: snap.quad || null,
    tag: snap.tag || '',
    remindAt: snap.remindAt || '',
    estEnd: snap.estEnd || '',
    estEndManual: !!snap.estEndManual,
    deadline: snap.deadline || null,
    pomodoros: Number(snap.pomodoros) || 0,
    tbColor: snap.tbColor || '',
    actualPomodoros: Number(snap.actPomos) || 0,
    done: true,
    doneAt: Number(snap.doneAt) || 0,
    _hist: 1,
    _histBlocks: hb.length ? hb : null
  };
}
/* 某一天的快照 → 伪任务列表。
 * liveIds：当前仍在活动计划列表里的 id 集合 —— 计划还在列表里时**以活对象为准**
 * （用户改过时间就该显示改后的），快照只在"这条计划已经不在了"时补位。
 * 同一天同一 id 只补一次（后写的覆盖先写的，见 01d 的 pushTodoSchedSnapshot）。 */
function todoSchedPseudoTodos(dayScheds, liveIds) {
  const arr = Array.isArray(dayScheds) ? dayScheds : [];
  const live = liveIds || {};
  const out = [], seen = {};
  for (let i = arr.length - 1; i >= 0; i--) {  /* 倒序：同 id 后者优先 */
    const s = arr[i];
    if (!s) continue;
    const k = String(s.id);
    if (seen[k]) continue;
    if (live[k]) continue;
    seen[k] = 1;
    const t = todoSchedPseudoTodo(s);
    if (t) out.push(t);
  }
  return out;
}
/* 把「区间」与「时长」分开：块画在哪由区间定，块有多长由记录的权威时长定。
 * ★ 这条是从 super-productivity 学来的、之前没落地的那一半：
 *    sp 的 timeSpentOnDay 是一个**独立的数字**（task.reducer.ts 每秒 += duration），
 *    worklog 的 {s,e} 只是"大概从几点干到几点"的**参考范围** —— 所以它敢在 reducer 里
 *    随手写 e: Date.now()，因为区间歪了时长一点不受影响。
 *    我们此前凡是"共 X 分"都等于 Σ(段.e − 段.s)，区间一歪（迟到结算、App 被杀后收口）
 *    时长立刻跟着歪 —— 43 分就是这么来的。
 *
 * 入参 segs: [{ start, end, recId, authMs }]（坐标系无所谓，只要 start/end 同单位；
 *            authMs 是毫秒，内部按比例折算，与 start/end 的单位无关）。
 * 返回：新数组，不修改入参。缺 recId / 缺 authMs 的段原样返回（进行中会话就属于这种，
 *      它还没落库，"正在做"只能按区间画）。
 * 同一条记录拆成多段时按各段跨度占比分配 —— 只有相对比例有意义。 */
function tbAuthScaleSegs(segs) {
  const src = Array.isArray(segs) ? segs : [];
  const out = src.map(function (sg) {
    if (!sg) return sg;
    const span0 = Number(sg.end) - Number(sg.start);
    return {
      start: sg.start, end: sg.end, recId: sg.recId, authMs: sg.authMs || 0,
      /* 有些调用方只给 start/end，minutes 由这里补 —— 出口永远带 minutes，调用方不必各算一遍 */
      minutes: sg.minutes != null ? sg.minutes : span0
    };
  });
  const acc = Object.create(null);
  out.forEach(function (sg) {
    if (!sg || sg.recId == null || !(sg.authMs > 0)) return;
    const k = 'r' + sg.recId;
    if (!acc[k]) acc[k] = { total: 0, authMin: sg.authMs / 60000 };
    acc[k].total += (Number(sg.end) - Number(sg.start));
  });
  out.forEach(function (sg) {
    if (!sg || sg.recId == null) return;
    const a = acc['r' + sg.recId];
    if (!a || !(a.total > 0) || !(a.authMin > 0)) return;
    /* ★ 块的**长度不得超过真实区间**（只缩不长）。
       正计时暂停时会把 startTime 重设为此刻，effectiveSeconds 却是**累计**的：
       21:40:54 开始、21:49:11 结束（真实 8 分钟）的那条记录，有效时长是 1907 秒
       （31 分钟）—— 那是「今天累计专注 31 分钟」，不是「这一段占了 31 分钟」。
       旧写法按比例把块从起点往右拉长，于是 8 分钟的块被画到 22:12，直接画进未来，
       用户看到「现在才 21:55，日程表怎么到 10 点多了」。
       单位注意：本文件坐标系是**距 00:00 的分钟数**（不是毫秒）。 */
    const realSpan = Number(sg.start) >= 0 ? Number(sg.end) - Number(sg.start) : 0;
    const want = realSpan * (a.authMin / a.total);
    /* 只缩不长：块的长度以权威时长为准，但**不许超过真实区间** */
    const span = Math.min(realSpan, want);
    sg.end = Number(sg.start) + span;
    sg.minutes = span;
  });
  return out;
}

/* 「计划外专注」：当天**归属不上任何计划**的专注记录 → 当日时间段（多段）。
 * 每段 { start, end, minutes, pomos, title }，坐标系与日程网格一致（当天第几分钟）。
 *
 * 为什么要有它：记录没挂计划（早期记录根本没有 todoId），只是"没排进计划"，
 * 不代表没做过 —— 网格的实际列必须把这段时间画出来，否则用户在日程页看不到自己真正做过的事。
 *
 * 归日口径与日志列表一致：只认 startTime 所在的**那一天**（跨天记录不在当天重复出现）。
 * 归属判定只看 **todoId**：能对上已知计划（knownIds）→ 属于那条计划，不算计划外。
 * ★ 不再有"记录没 todoId 但名字与计划标题相同 → 认领"这条口径：名字不是身份。
 *   老记录里能认亲的在启动时由 01d 的 migrateRecordOwnership 一次性补挂 todoId，
 *   补不上的就是**真的计划外**，应当在网格上显示成灰块（以前按名字猜，猜错就给
 *   几天前同名的自由专注补一个灰块、盖住新计划的彩色块）。
 * ★ type === 'log' / 'full' 与"是否计划外"**无关**：有 log 挂了计划，也有 full 没挂。
 *   一律只看 todoId 能不能落到某条计划上。
 * 纯函数：不读 appData，记录与计划都从参数进来（便于单测）。 */
function tbUnplannedSegments(records, dateStr, knownIds) {
  if (!Array.isArray(records) || !dateStr) return [];
  const want = String(dateStr).slice(0, 10);
  const known = {};
  (Array.isArray(knownIds) ? knownIds : []).forEach(function (id) {
    if (id != null) known[String(id)] = true;
  });
  const out = [];
  records.forEach(function (r) {
    if (!r || r.startTime == null) return;
    if (r.todoId != null && known[String(r.todoId)]) return;        /* 挂了计划 */
    const stMs = tbRecMs(r.startTime);
    if (isNaN(stMs)) return;
    const st = new Date(stMs);
    if (getDateStr(st) !== want) return;
    const s = st.getHours() * 60 + st.getMinutes() + st.getSeconds() / 60;
    const enMs = tbRecMs(r.endTime);
    const sec = isNaN(enMs) ? 0 : enMs - stMs;
    /* 时长口径与计划实际块一致：**权威值 effectiveSeconds 优先**，缺它才用结束−开始反推。
       灰块和彩色块是同一段时间的两种画法，换算口径不一样就会一块高一块矮。
       ★ 顺序不能倒：区间是会被收口/裁切的东西，拿它当尺子，
         结算晚了块就长出来一截 —— 与计划卡「43 分」是同一个病。 */
    const mins = Number(r.effectiveSeconds) > 0 ? Number(r.effectiveSeconds) / 60
      : sec > 0 ? sec / 60000 : TB_DRAW_MIN_MIN;
    let e = s + Math.max(TB_DRAW_MIN_MIN, mins);
    if (e > TB_DAY_MINUTES) e = TB_DAY_MINUTES;
    out.push({
      start: s, end: e, minutes: Math.max(TB_DRAW_MIN_MIN, e - s),
      pomos: Number(r.pomos) || 0, title: String(r.taskName || '')
    });
  });
  return out;
}
/* 记录的 startTime/endTime 历史上存过两种写法：毫秒时间戳（数字）与 ISO 字符串。
 * 旧代码只按 Number() 解，ISO 串会得到 NaN 被整条丢掉 —— 网格「实际」列
 * 对那批记录永远空着，就是这里。两种都认。 */
function tbRecMs(v) {
  if (v == null || v === '') return NaN;
  const n = Number(v);
  if (!isNaN(n)) return n;
  const d = new Date(String(v));
  return isNaN(d.getTime()) ? NaN : d.getTime();
}
/* 同一时刻重叠的块分轨：贪心占用「最早的可用列」。
 * 输入元素需带 { start, end }；返回新数组，元素追加 lane（0 起）与 lanes（同时刻最大列数）。 */
function tbAssignLanes(items) {
  const arr = (Array.isArray(items) ? items : []).filter(function (x) {
    return x && isFinite(Number(x.start)) && isFinite(Number(x.end));
  });
  arr.sort(function (a, b) {
    return a.start - b.start || a.end - b.end;
  });
  const laneEnds = [];
  const placed = arr.map(function (x) {
    let lane = -1;
    for (let i = 0; i < laneEnds.length && i < TB_MAX_LANES; i++) {
      if (laneEnds[i] <= x.start) { lane = i; break; }
    }
    if (lane < 0) {
      if (laneEnds.length < TB_MAX_LANES) lane = laneEnds.length;
      else lane = TB_MAX_LANES - 1; /* 超上限：挤在最后一列（视图层会做半透明叠加提示） */
    }
    laneEnds[lane] = x.end;
    const o = {};
    for (const k in x) if (Object.prototype.hasOwnProperty.call(x, k)) o[k] = x[k];
    o.lane = lane;
    return o;
  });
  /* lanes = 实际用到的列数（至少 1），供视图层算列宽 */
  let used = 1;
  placed.forEach(function (p) {
    if (p.lane + 1 > used) used = p.lane + 1;
  });
  placed.forEach(function (p) {
    p.lanes = used;
  });
  return placed;
}
