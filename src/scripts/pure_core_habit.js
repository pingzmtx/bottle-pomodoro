/*
 * 函数索引（TOC）：habitRepeatOf/habitIsQuota/weekStartStr/habitSkipSet/habitHiddenOn/normHabitSkips/habitQuotaDueOn/habitDueOn/habitIntervalPlan/_habitDueFast/habitSkippedOn/_habitCreatedOf（+13 更多）
 */
// @layer: L0
/* ============================================================
 * pure_core_habit.js · 由 pure_core.js 第 905–1513 行拆出（纯移动，不改逻辑）
 * 职责：习惯统计与成长点
 * ============================================================ */
/* ===== 习惯统计（纯计算；视图层只管画）=====
 * 数据模型向后兼容，旧习惯没这些字段时按默认值处理：
 *   h.repeat       节奏规则（与计划页 todo.repeat 同构；缺省 = 每天）
 *   h.freqPerWeek  老口径目标频次（次/周，1..7；只在没有 repeat 时生效）
 *   h.createdAt    创建日 'YYYY-MM-DD'（缺省时视为"一直都在"，不虚增分母）
 * 「习惯强度」只取最近 HABIT_WINDOW_DAYS 天的达标率，不做 Loop 那种指数平滑 ——
 * 平滑窗口需要额外参数，对手机端小屏反而难解释。
 *
 * ★ 2026-10-30 习惯「节奏」升级（口径全部收在这一段，别处不许再算一遍）：
 *   数据：h.repeat 与 todo.repeat 同构，直接复用 normTodoRepeat / todoRepeatMatches。
 *         **没有 repeat 字段 = 每天**，所以老存档零迁移、行为与升级前逐项一致。
 *   口径：有 repeat → 「该不该做」由 habitDueOn 决定，freqPerWeek 一律不再参与统计
 *         （值原样留着不删，免得丢信息；但两套口径绝不叠加）。
 *         没有 repeat → 退回 freqPerWeek 老公式（天数 × N/7）。
 *   连续天数：规则型习惯改为**按命中日连续** —— 规则不命中的日子（比如「每周一三五」
 *         的周二）压根不参与判断，既不加分也不算断链；该做而没做的那天才算断。
 *         所以文案是「连续 N 次」而不是「连续 N 天」（见 habitStreakUnit）。
 *   达标率：分子也只数「应做日」的打卡（非应做日的补卡不进分子，否则 30 天里天天补卡
 *         也能刷到 100%）。分母 = 窗口内的命中日数。
 */
const HABIT_WINDOW_DAYS = 30;
const HABIT_FREQ_DEFAULT = 7;
/* 习惯的节奏规则（归一化后的副本）；没有规则 / 规则非法 → null（= 每天）
 * interval 的锚点优先取规则自带，其次取创建日：缺锚点时 todoRepeatMatches 会把
 * 「每隔 N 天」当成每天都命中（diff 恒为 0），那是静默的错，宁可按创建日锚死。 */
function habitRepeatOf(h) {
  if (!h || !h.repeat) return null;
  const rr = normTodoRepeat(h.repeat);
  if (!rr) return null;
  if (rr.mode === 'interval' && !rr.anchor) {
    const created = h.createdAt ? String(h.createdAt).slice(0, 10) : '';
    if (isDateStrOk(created)) return Object.assign({}, rr, { anchor: created });
  }
  return rr;
}
/* 「配额型」= 没有日历规则、但给自己定了每周不到 7 次的目标（freqPerWeek < 7）。
 * 这种习惯的正确问法不是「今天该不该做」，而是「这周还差几次」——
 * 参考 Loop / OpenHabitTracker 的额度模型（见 习惯项目调研.md §4②）。
 * 判据收在这里一处：判定、统计、文案三边都问它，才不会各说各的。 */
function habitIsQuota(h) {
  return !habitRepeatOf(h) && habitFreqPerWeek(h) < 7;
}
/* 所在周的周一（周一为一周之始，与 isoWeekday 的 1..7 对齐） */
function weekStartStr(ds) {
  return addDaysStr(ds, -(isoWeekday(ds) - 1));
}
/* 跳过日的集合 { 'YYYY-MM-DD': true }
 * 只来自存档里的跳过长表（按习惯 id 存日期，Loop 的 `-` 语义 = 提前声明的休息日）。
 * 跳过日的语义 —— **这天既不欠账也不破链**：分母少一次、连续数直接跨过去、也不进「今天该做」。
 *
 * ★ 2026-11-04：h.skipOn（眼睛按钮）**不再算跳过日**。
 *   用户原话：「假如今天没完成，我就想不看了，把眼睛一关闭 —— 那个跳过，为什么它会保留连续的天数呢」。
 *   眼睛只是「今天这张卡收起来」，不等于"这天我请假了"：没做就是没做，
 *   连续数该断就断、达标率该扣就扣。今天还没过完所以不影响今天的连续数，
 *   过了零点还没打卡，第二天就会看到断链 —— 这才是老实话。
 *   旧存档里的 skipOn 原本是"跳过"凭据，现在按同一个字面意思读成"藏起来"，不迁移、不报错。 */
function habitSkipSet(h, skipDates) {
  const set = {};
  /* 脏输入不许崩：传对象/字符串进来最多是"没有跳过"，不能抛错（视图层传 null 是常态） */
  (Array.isArray(skipDates) ? skipDates : []).forEach(function (d) {
    const s = String(d == null ? '' : d).slice(0, 10);
    if (isDateStrOk(s)) set[s] = true;
  });
  void h;
  return set;
}
/* 这一天是不是被眼睛收起来了（h.skipOn 只在当天有效，次日自动失效）。
 * 只影响「今天该做 / 今天不用做」这两处列表，不进分母、不保护连续数。 */
function habitHiddenOn(h, ds) {
  const s = String(ds == null ? '' : ds).slice(0, 10);
  if (!isDateStrOk(s)) return false;
  const hid = h && h.skipOn ? String(h.skipOn).slice(0, 10) : '';
  return !!hid && hid === s;
}
/* 跳过日表归一化：{ habitId: ['YYYY-MM-DD', ...] }
 * 脏值（非数组 / 非日期串 / 重复 / 空表）一律丢掉 —— 一个坏 key 会让每次渲染都跑无意义的正则。
 * 抽成纯函数是为了能单测：原来这段 inline 在 loadData() 里，用例根本调不到。 */
function normHabitSkips(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  Object.keys(raw).forEach(function (k) {
    const v = raw[k];
    if (!Array.isArray(v)) return;
    const arr = [];
    v.forEach(function (d) {
      const s = String(d == null ? '' : d).slice(0, 10);
      if (isDateStrOk(s) && arr.indexOf(s) < 0) arr.push(s);
    });
    if (arr.length) { arr.sort(); out[k] = arr; }
  });
  return out;
}
/* 配额型：本周（周一起）已经打够 N 次 → 今天不再出现；没打够 → 今天该做。
 * 「做满 N 次就收工」比「每天都摆在那儿」诚实得多：前者能兑现，后者只能制造欠账感。 */
function habitQuotaDueOn(h, ds, logDates) {
  const s = String(ds == null ? '' : ds).slice(0, 10);
  const n = habitFreqPerWeek(h);
  const start = weekStartStr(s);
  const set = {};
  (logDates || []).forEach(function (d) { set[String(d).slice(0, 10)] = true; });
  let done = 0;
  let cur = start;
  for (let i = 0; i < 7 && cur && cur <= s; i++) {
    if (set[cur]) done++;
    cur = addDaysStr(cur, 1);
  }
  return done < n;
}
/* 这一天「该做这个习惯」吗
 *   repeat 规则 → 命中日才算该做；
 *   配额型（每周 N 次）→ 本周额度没用完才算该做；
 *   其余（每天）→ 恒 true。
 * 早于创建日的日子一律不算该做：刚建的习惯不该背建之前的历史欠账。
 * 跳过日一律不算该做 —— 一处豁免，分母/连续数/列表三处同时生效。 */
function habitDueOn(h, ds, skips, logDates) {
  const s = String(ds == null ? '' : ds).slice(0, 10);
  if (!isDateStrOk(s)) return false;
  /* 容错：调用方直接塞数组时就地归一化，免得漏转一次就静默失效 */
  if (Array.isArray(skips)) skips = habitSkipSet(null, skips);
  if (skips && skips[s]) return false;
  /* 眼睛收起来的今天：不进「今天该做」，也不进「今天不用做」的该做判定之外的东西。
     注意它不保护连续数（见 habitSkipSet 的说明）。 */
  if (habitHiddenOn(h, s)) return false;
  const created = h && h.createdAt ? String(h.createdAt).slice(0, 10) : '';
  if (isDateStrOk(created) && s < created) return false;
  if (habitIsQuota(h)) return habitQuotaDueOn(h, s, logDates);
  const rr = habitRepeatOf(h);
  if (!rr) return true;
  /* 间隔型：有打卡记录 → 按真实打卡间隔推（见 habitIntervalPlan）；
     还没打过卡 → 沿用「锚点=创建日」的老口径，这样新建的习惯当天就显示该做。 */
  if (rr.mode === 'interval' && Array.isArray(logDates) && logDates.length) {
    return !!habitIntervalPlan(logDates, rr.interval, skips, s).due[s];
  }
  return todoRepeatMatches(rr, s);
}
/* 间隔型（每隔 N 天）的自适应「该做日」网格 —— 2026-11-08 新增。
 * ★ 为什么不能沿用 todoRepeatMatches 的锚点网格：间隔式没有真正的日历锚点，
 *   用户「每隔 3 天」实际打卡日往往和锚点差一天，锚点网格就会把他每一次打卡
 *   都判成「不是该做日」、把他没打卡的日子全判成「该做但没做」——
 *   实测：规律打 23 次，月历全红、达标 0%、成长点 0。
 * 口径：以真实打卡日推进。任一打卡日都是"该做日"；两次打卡之间的空档
 *   超过 N 天时，从上一个打卡日 +N 起每 N 天算一个漏点，最多算到 +N*BREAK
 *   （更久 = 断更，不再继续累积欠账，与 habitGrowthPoints 的断更重置保持一致）。
 * 返回 { due: {日期:true}, miss: {日期:true} }，纯函数、只依赖入参。
 * upto：只推到这一天为止（月历翻到旧月份时不必推到现在）。 */
function habitIntervalPlan(logDates, interval, skipDates, upto) {
  const n = Math.max(1, parseInt(interval, 10) || 1) + 1;
  const skips = skipDates || {};
  const ds = (logDates || [])
    .map(function (x) { return String(x == null ? '' : x).slice(0, 10); })
    .filter(function (x) { return isDateStrOk(x); })
    .sort();
  const due = {}, miss = {};
  if (!ds.length) return { due: due, miss: miss };
  const end = isDateStrOk(String(upto || '').slice(0, 10))
    ? String(upto).slice(0, 10) : ds[ds.length - 1];
  due[ds[0]] = true;
  for (let i = 1; i < ds.length; i++) {
    const prev = ds[i - 1], cur = ds[i];
    due[cur] = true;
    const gap = daysBetweenStr(prev, cur);
    if (gap <= n) continue;
    /* 空档太长：标漏点，但最多到 prev + n*BREAK（再往后算断更，不累积） */
    for (let k = 1; k <= HABIT_GP_BREAK && k * n < gap; k++) {
      const m = addDaysStr(prev, k * n);
      if (m < cur && !skips[m] && !due[m]) miss[m] = true;
    }
  }
  /* 最后一次打卡之后的空档：今天还没过完，所以只标 < end 的日子 */
  const last = ds[ds.length - 1];
  if (last < end) {
    for (let k = 1; k <= HABIT_GP_BREAK; k++) {
      const m = addDaysStr(last, k * n);
      if (m < end && !skips[m] && !due[m]) miss[m] = true;
    }
  }
  return { due: due, miss: miss };
}
/* habitDueOn 的"循环内"版本（语义由 tools/check_repeat_consistency.js 逐日对拍守住）：
 * rr/created/skips 在循环外算好传进来，省掉每天三次重复归一化。配额型不进这里。 */
function _habitDueFast(s, rr, skips, created) {
  if (!isDateStrOk(s)) return false; /* 与 habitDueOn 对齐：非法日（如平年 2/29）两边都判 false */
  if (skips && skips[s]) return false;
  if (created && s < created) return false;
  if (!rr) return true;
  return todoRepeatMatchesNorm(rr, s);
}
/* 这一天是不是被用户「跳过」了（眼睛层逐条 + 长期跳过记录）。
 * 与规则无关：规则说不该做 = 压根不用看；跳过说今天不欠这一笔 = 藏起来但随时能放回。
 * 注意语义升级（2026-10-30）：以前只是一条"今天先不看"的 UI 开关，
 * 现在它同时是「这天不破链、不进分母」的凭据 —— 见 habitSkipSet。 */
function habitSkippedOn(h, ds, skipDates) {
  const s = String(ds == null ? '' : ds).slice(0, 10);
  if (!isDateStrOk(s)) return false;
  return !!habitSkipSet(h, skipDates)[s] || habitHiddenOn(h, s);
}
/* createdAt 归一化一次就够：合法才返回，否则空串。
 * 循环里（连续数每天一次、最多 700 次）不该反复跑正则 —— 这是渲染耗时的大头之一。 */
function _habitCreatedOf(h) {
  const c = h && h.createdAt ? String(h.createdAt).slice(0, 10) : '';
  return isDateStrOk(c) ? c : '';
}
/* 连续数的单位：规则型 = 「应做日做到了几次」；配额型 = 「连续达标几周」；每天 = 天 */function habitStreakUnit(h) {
  if (habitIsQuota(h)) return '周';
  return habitRepeatOf(h) ? '次' : '天';
}
/* 给人看的节奏文案（无规则且每天 = 每天；配额型 = 每周 N 次）
 * 这条文案和详情里的「目标频次」曾经同屏矛盾（一个说"每天"、一个说"每周 3 次"），
 * 根因是 freqPerWeek 只进了分母没进判定 —— 现在它进判定，文案也跟着认它。 */
function habitRepeatLabel(h) {
  const rr = habitRepeatOf(h);
  if (rr) return todoRepeatLabel(rr);
  if (habitIsQuota(h)) return '每周 ' + habitFreqPerWeek(h) + ' 次';
  return '每天';
}
/* 任意输入 → 合法周频次（1..7 取整）；认不出按每天 */
function habitFreqPerWeek(h) {
  const n = h && h.freqPerWeek;
  if (typeof n === 'number' && isFinite(n) && n >= 1 && n <= 7) return Math.round(n);
  return HABIT_FREQ_DEFAULT;
}
/* 最近 days 天的日期串（含 today，倒序：今天在最前） */
function recentDateStrs(today, days) {
  const out = [];
  for (let i = 0; i < days; i++) out.push(addDaysStr(today, -i));
  return out;
}
/* 窗口内"应打卡次数"：
 *   规则型习惯 = 窗口内命中日数（下界同时受 createdAt 约束）；
 *   配额/每天型 = 天数 × 周频次 / 7，四舍五入但至少 1（保持升级前公式，一行不改）。
 * createdAt 之后才开始计分（老习惯没 createdAt 则整窗都算）。
 * 跳过日从分母里扣掉：跳过 = 用户明确说过这天不算，不该在月末找他要这一笔。 */
function habitExpectedIn(h, today, days, skipDates, logDates) {
  const n = days || HABIT_WINDOW_DAYS;
  const created = _habitCreatedOf(h);
  const first = addDaysStr(today, -(n - 1));
  const skips = habitSkipSet(h, skipDates);
  const rr = habitRepeatOf(h);
  /* 间隔型：分母 = 窗口内的「该做点」（打卡日 + 漏点），见 habitIntervalPlan */
  if (rr && rr.mode === 'interval') {
    const plan = habitIntervalPlan(logDates, rr.interval, skips, today);
    const from = first > (created || first) ? first : (created || first);
    let due = 0;
    Object.keys(plan.due).forEach(function (d) { if (d >= from && d <= today) due++; });
    Object.keys(plan.miss).forEach(function (d) { if (d >= from && d <= today && !plan.due[d]) due++; });
    return due;
  }
  if (rr) {
    /* 规则型：逐日数命中。起点 = max(窗口首日, 创建日)；创建日缺失则整窗都数。 */
    let start = first;
    if (created) {
      if (created > today) return 0;
      if (created > first) start = created;
    }
    let due = 0;
    let cur = start;
    /* created 已在上面算进 start，这里传 '' 免得每天再比一次（口径不变） */
    for (let i = 0; i < n && cur && cur <= today; i++) {
      if (_habitDueFast(cur, rr, skips, '')) due++;
      cur = addDaysStr(cur, 1);
    }
    return due;
  }
  const fps = habitFreqPerWeek(h);
  let d = n;
  if (created) {
    if (created > today) d = 0;
    else if (created > first) d = daysBetweenStr(created, today) + 1;
  }
  if (d <= 0) return 0;
  /* 扣掉窗口内的跳过日（只在 createdAt 之后的才扣） */
  let sk = 0;
  recentDateStrs(today, n).forEach(function (x) {
    if (created && x < created) return;
    if (skips[x]) sk++;
  });
  d = Math.max(0, d - sk);
  if (d <= 0) return 0;
  if (fps >= 7) return d;
  return Math.max(1, Math.round((d * fps) / 7));
}
/* 配额型：连续达标的周数。本周还没打满时从上周往前数（本周还有机会，不算断） */
function habitQuotaWeekStreak(set, today, h) {
  const n = habitFreqPerWeek(h);
  const cntWeek = function (start) {
    let c = 0;
    for (let i = 0; i < 7; i++) if (set[addDaysStr(start, i)]) c++;
    return c;
  };
  let ws = weekStartStr(today);
  let weeks = cntWeek(ws) >= n ? 1 : 0;
  ws = addDaysStr(ws, -7);
  /* 上限 260 周（5 年）：纯函数不许空转 */
  for (let i = 0; i < 260; i++) {
    if (cntWeek(ws) < n) break;
    weeks++;
    ws = addDaysStr(ws, -7);
  }
  return weeks;
}
/* 连续打卡数（从今天/昨天往前数；今天还没打不算断链）：
 *   每天型   → 自然日连续，口径与升级前一致（跳过日跨过去，不破链）；
 *   规则型   → 只在命中日上数：不命中的日子跳过，命中却没打的那天（今天除外）才算断；
 *   配额型   → 数「连续达标的周数」，见 habitQuotaWeekStreak。 */
/* 间隔型的连续次数：从最后一次打卡往前数，相邻打卡间隔 ≤ N 天就连上。
 * 今天还没到「上次 + N」时不减连续（今天还有机会），与每天型的口径一致。 */
function _habitIntervalStreak(logDates, interval, today) {
  const n = Math.max(1, parseInt(interval, 10) || 1) + 1;
  const t = String(today == null ? '' : today).slice(0, 10);
  const ds = (logDates || [])
    .map(function (x) { return String(x == null ? '' : x).slice(0, 10); })
    .filter(function (x) { return isDateStrOk(x) && x <= t; })
    .sort();
  if (!ds.length) return 0;
  let cnt = 1;
  for (let i = ds.length - 1; i > 0; i--) {
    if (daysBetweenStr(ds[i - 1], ds[i]) > n) break;
    cnt++;
  }
  /* 最近一次已经超期到「再也补不回来」（> N*BREAK）→ 这段算断更 */
  if (daysBetweenStr(ds[ds.length - 1], t) > n * HABIT_GP_BREAK) return 0;
  return cnt;
}
function habitCurrentStreak(logDates, today, h, skipDates) {
  const set = {};
  (logDates || []).forEach(function (d) { set[String(d).slice(0, 10)] = true; });
  const skips = habitSkipSet(h, skipDates);
  if (habitIsQuota(h)) return habitQuotaWeekStreak(set, today, h);
  /* 间隔型：从最近一次打卡往前数，相邻间隔 ≤ N 就算连上（不是"每天都得有"） */
  const rrI = habitRepeatOf(h);
  if (rrI && rrI.mode === 'interval') return _habitIntervalStreak(logDates, rrI.interval, today);

  const created = _habitCreatedOf(h);
  const rr = habitRepeatOf(h);
  let cursor = today;
  let n = 0;
  /* 上限 3660 次（10 年）：纯函数不许空转，脏数据也不能把页面卡死 */
  for (let i = 0; i < 3660; i++) {
    if (!cursor) break;
    if (created && cursor < created) break;   /* 建之前没有欠账 */
    if (skips[cursor]) { cursor = addDaysStr(cursor, -1); continue; }  /* 跳过日：跨过去 */
    /* 规则不命中的日子不参与（每天型的 rr 为 null，_habitDueFast 恒 true） */
    if (!_habitDueFast(cursor, rr, skips, '')) { cursor = addDaysStr(cursor, -1); continue; }
    if (set[cursor]) { n++; cursor = addDaysStr(cursor, -1); continue; }
    if (cursor === today) {
      /* 今天还有机会（今天没打不算断 —— 这正是用户要的：
         「点一下眼睛就是今天先不看，第二天还没打勾才断连续天数」）。
         ★ 眼睛在这里**一个字都不许改**：藏卡和没打卡的统计口径必须完全一样，
           否则用户看到的是"点一下就归零"这种莫名其妙的惩罚。 */
      cursor = addDaysStr(cursor, -1);
      continue;
    }
    break;
  }
  return n;
}
/* 配额型：历史最长连续达标周数 */
function habitQuotaBestWeeks(set, arr, h) {
  const n = habitFreqPerWeek(h);
  if (!arr.length) return 0;
  let ws = weekStartStr(arr[0]);
  const lastWeek = weekStartStr(arr[arr.length - 1]);
  let best = 0, cur = 0;
  for (let i = 0; i < 600 && ws && ws <= lastWeek; i++) {
    let c = 0;
    for (let j = 0; j < 7; j++) if (set[addDaysStr(ws, j)]) c++;
    cur = c >= n ? cur + 1 : 0;
    if (cur > best) best = cur;
    ws = addDaysStr(ws, 7);
  }
  return best;
}
/* prev 与 d 之间是不是只隔着跳过日（是则两者仍算"连着"） */
function _habitOnlySkippedBetween(prev, d, skips) {
  let cur = addDaysStr(prev, 1);
  let guard = 0;
  while (cur && cur < d && guard < 4000) {
    if (!skips[cur]) return false;
    cur = addDaysStr(cur, 1);
    guard++;
  }
  return true;
}
/* 历史最长连续数（每天型 = 自然日；规则型 = 命中日；配额型 = 达标周）*/
function habitBestStreak(logDates, h, skipDates) {
  const arr = (logDates || []).map(function (d) { return String(d).slice(0, 10); })
    .filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d); })
    .sort();
  const skips = habitSkipSet(h, skipDates);
  const set = {};
  arr.forEach(function (d) { set[d] = true; });
  if (habitIsQuota(h)) return habitQuotaBestWeeks(set, arr, h);
  const rr = habitRepeatOf(h);
  /* 间隔型：最长 = 相邻间隔都 ≤ N 的最长一段（与 habitCurrentStreak 同一口径） */
  if (rr && rr.mode === 'interval') {
    const n = Math.max(1, parseInt(rr.interval, 10) || 1) + 1;
    let best = arr.length ? 1 : 0, run = 1;
    for (let i = 1; i < arr.length; i++) {
      run = daysBetweenStr(arr[i - 1], arr[i]) <= n ? run + 1 : 1;
      if (run > best) best = run;
    }
    return best;
  }
  if (!rr) {
    /* 每天型：相邻两次打卡之间只隔跳过日 → 仍算连着 */
    let best = 0, cur = 0, prev = null;
    arr.forEach(function (d) {
      cur = (prev && _habitOnlySkippedBetween(prev, d, skips)) ? cur + 1 : 1;
      if (cur > best) best = cur;
      prev = d;
    });
    return best;
  }
  if (!arr.length) return 0;
  /* 从第一次打卡的命中日走到最后一次：命中日打了 +1，命中日没打归零，不命中/跳过的跨过去
     created 也传进去：历史最长本来就只在已有打卡的区间内走，这里保持一致 */
  const created = _habitCreatedOf(h);
  let best = 0, cur = 0;
  let cursor = arr[0];
  for (let i = 0; i < 3660 && cursor && cursor <= arr[arr.length - 1]; i++) {
    if (skips[cursor]) { cursor = addDaysStr(cursor, 1); continue; }
    if (_habitDueFast(cursor, rr, skips, created)) {
      if (set[cursor]) { cur++; if (cur > best) best = cur; } else cur = 0;
    }
    cursor = addDaysStr(cursor, 1);
  }
  return best;
}
/* 窗口统计：done 实打 / expected 应打 / rate 达标率 0..1 / cur·best 连续数
 * weekDone·weekTarget 只在配额型有意义（本周打了几个 / 目标几个）。
 * 规则型的 done 只数「应做日」的打卡；跳过日两边都不算。 */
function habitStats(h, logDates, today, days, skipDates) {
  const n = days || HABIT_WINDOW_DAYS;
  const win = recentDateStrs(today, n);
  const set = {};
  (logDates || []).forEach(function (d) { set[String(d).slice(0, 10)] = true; });
  const skips = habitSkipSet(h, skipDates);
  const rr = habitRepeatOf(h);
  const created = _habitCreatedOf(h);
  let done = 0;
  win.forEach(function (d) {
    if (!set[d]) return;
    /* 间隔型：每一次打卡都算数（本就没有固定该做日，见 habitIntervalPlan） */
    if (rr && rr.mode === 'interval') { if (!skips[d]) done++; return; }
    /* 规则型：非应做日的补卡不进分子（配额/每天型保持升级前的口径，只看跳过日） */
    if (rr) { if (!_habitDueFast(d, rr, skips, created)) return; }
    else if (skips[d]) return;
    done++;
  });
  const expected = habitExpectedIn(h, today, n, skipDates, logDates);
  const quota = habitIsQuota(h);
  let weekDone = 0;
  if (quota) {
    const ws = weekStartStr(today);
    for (let i = 0; i < 7; i++) {
      const x = addDaysStr(ws, i);
      if (x > today) break;
      if (set[x] && !skips[x]) weekDone++;
    }
  }
  return {
    done: done,
    expected: expected,
    rate: expected > 0 ? Math.min(1, done / expected) : 0,
    cur: habitCurrentStreak(logDates, today, h, skipDates),
    best: habitBestStreak(logDates, h, skipDates),
    quota: quota,
    weekDone: weekDone,
    weekTarget: quota ? habitFreqPerWeek(h) : 0
  };
}
/* ===== 习惯成长点（2026-11-08 重写：纯函数、按记录重算）=====
 * 老实现是 01d 的 degradeHabits()，两个问题让「间隔式」习惯的成长点恒为 0：
 *   ① 只按「最后一次打卡日 → 今天」的自然日间隔扣分，**完全不看 h.repeat**：
 *      每周一/三/五/日的习惯，周二、周四本来不该做，照样算欠账；
 *      每隔 N 天的习惯更惨，几乎天天都在"欠账"。
 *   ② 没有「今天已结算」的锚点 —— 每次打开 App 都把同一个缺口再扣一遍
 *      （树的退化有 lastActiveDate 做锚，习惯这边没有）。
 *      一次打卡 +1、打开一次扣 5 点，于是点数永远是 0。
 * 现在改成按打卡记录重算的纯函数：
 *   加分：每个打卡日 +1；该做日连续命中（中间"不该做"的日子不算断链）再 +1。
 *   扣分：只在「该做却没做」的过去日子上扣，每次固定 -1（原先递增 2/3/4…
 *         会把稀疏习惯永久压到 0 —— 打一次 +1、漏两次 -5，越坚持越像坏了）；
 *         跳过日、不该做的日子一律不扣；今天还没过完，不扣今天。
 *   起点：第一次打卡那天。建了习惯还没开始做的日子不算欠账。
 *   断更重置：连续漏做 HABIT_GP_BREAK（3）个「该做日」= 这段作废、从下一个该做日重新计分。
 *     不是永久背债 —— 用户实测「按节奏做了几个月还是 0」正是永久累计扣分造成的；
 *     断更重置之后，只有"最近这一段"决定分数，跟直觉一致。
 *   配额型（每周 N 次）：按整周结算 —— 过去的某一周没做满才扣，本周不扣。
 * 纯函数 = 幂等：打开几次都是同一个数，也能在 Node 里直接单测。
 * 参数：skipDates 就是存档里的跳过长表（调用方传 habitSkipsOf(h)）。 */
var HABIT_GP_BREAK = 3;   /* 连续漏做几个「该做日」= 断更（重新开始计分），不是永久背债 */
function habitGrowthPoints(h, logDates, today, skipDates) {
  const t = String(today == null ? '' : today).slice(0, 10);
  if (!isDateStrOk(t)) { return 0; }
  const set = {};
  const dates = [];
  (logDates || []).forEach(function (d) {
    const s = String(d == null ? '' : d).slice(0, 10);
    if (!isDateStrOk(s) || set[s]) return;
    set[s] = true;
    dates.push(s);
  });
  dates.sort();
  const firstLog = dates.length ? dates[0] : '';
  const created = _habitCreatedOf(h);
  /* 起点取「第一次打卡那天」：建了习惯还没开始的那些日子属于"还没开始"，不是欠账 */
  const start = firstLog;
  if (!start || start > t) { return 0; }
  const skips = habitSkipSet(h, skipDates);
  /* 一个「计分段」= 从重新开始那天到断更那天。断更就丢掉之前的账，从头算 ——
     否则一个坚持了一年的习惯会因为「三个月前断过两周」被永久压在 0 分上。 */
  function settle(gain, pen) { return Math.max(0, gain - pen); }

  if (habitIsQuota(h)) {
    /* 配额型（每周 N 次）：按整周结算。缺 1 次 -1、做满整周再 +1。 */
    const target = Math.max(1, habitFreqPerWeek(h));
    const tws = weekStartStr(t);
    let gain = 0, pen = 0, missWeeks = 0;
    dates.forEach(function (d) { if (d <= t) gain++; });
    let ws = weekStartStr(start);
    let guard = 0;
    while (ws < tws && guard < 600) {
      guard++;
      let done = 0;
      for (let i = 0; i < 7; i++) {
        const d = addDaysStr(ws, i);
        if (d < start || d > t) continue;
        if (skips[d]) continue;
        if (set[d]) done++;
      }
      const missing = target - done;
      if (missing > 0) {
        pen += missing;
        missWeeks++;
        /* 空着好几周 = 断更，重新开始（含本批打卡收益一起重来，避免"断更前的加练"抬着分） */
        if (missWeeks >= HABIT_GP_BREAK) { gain = 0; pen = 0; }
      } else {
        missWeeks = 0;
        gain += 1;
      }
      ws = addDaysStr(ws, 7);
    }
    return settle(gain, pen);
  }

  const rr = habitRepeatOf(h);
  /* 间隔型（每隔 N 天）单独一档：它没有"固定该做日"，
     用锚点网格判定的话，用户哪天差一天打卡就整批被判成漏做（实测：规律打 23 次只得 1 分）。
     改成按**相邻两次打卡的间隔**结算，这才是"间隔式"的本义。 */
  if (rr && rr.mode === 'interval') {
    const n = Math.max(1, parseInt(rr.interval, 10) || 1) + 1;
    let gain = 0;
    let prev = '';
    dates.forEach(function (d) {
      if (d > t) return;
      if (!prev) { prev = d; gain = 1; return; }
      const gap = daysBetweenStr(prev, d);
      /* 断更太久：这段作废，从这次重新算（只有这一次 +1） */
      if (gap > n * HABIT_GP_BREAK) { gain = 1; }
      /* 没在该做的日子做 = 欠一次（−1），这次补上算打了一次卡（+1），且不给连击 → 净 0。
         ★ 不给「迟到分」：用户的原话「我迟到了，我就是没做」—— 迟到不是成绩，只是把账补平。 */
      else if (gap > n) { /* 净 0，连击断掉 */ }
      else { gain += 2; }                                  /* 做到 +1，连着上一次做到再 +1 */
      prev = d;
    });
    return gain;
  }

  let gain = 0, pen = 0, missRun = 0, chain = false;
  /* active=false = 还没「重新开始」：断更之后的空白日子不扣分，等到下一次打卡才重新计分。
     否则断更后继续空着的每一天都在加重欠账，人一回来看见的还是 0 —— 就是这次要修的病。 */
  let active = false;
  let cur = start;
  let guard = 0;
  /* 上限 3660 天（10 年）：纯函数不许空转，脏数据也不能把页面卡死 */
  while (cur && cur <= t && guard < 3660) {
    guard++;
    const done = !!set[cur];
    const skipped = !!skips[cur];
    const due = !skipped && _habitDueFast(cur, rr, skips, created || '');
    /* 不该做的日子也打了卡：额外做的，+1（不加连击，也不改漏做计数） */
    if (!due && done) gain += 1;
    /* 请假（跳过）= 不欠账也不破链：连击位与漏做计数都不动 */
    if (due) {
      if (!active) {
        /* 断更后的空白：不欠账，等下一次打卡重新开始 */
        /* 重新开始：这一天算「做了一次」，所以连击位直接点亮，下一个该做日就能吃连击 */
        if (done) { active = true; gain = 0; pen = 0; gain += 1; chain = true; missRun = 0; }
      } else if (done) {
        /* 打一次 +1；紧接着上一个该做日也做到，再 +1 */
        gain += 1;
        if (chain) gain += 1;
        chain = true;
        missRun = 0;
      } else if (cur === t) { /* 今天还没过完：不扣、也不算漏 */ }
      else {
        pen += 1;
        missRun++;
        chain = false;
        /* 连漏 3 个该做日 = 断更：这一段作废，从下一次打卡重新开始 */
        if (missRun >= HABIT_GP_BREAK) { gain = 0; pen = 0; active = false; }
      }
    }
    cur = addDaysStr(cur, 1);
  }
  return settle(gain, pen);
}
