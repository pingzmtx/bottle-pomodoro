/*
 * 函数索引（TOC）：reviewGradeMeta/fontScaleMeta/normFontScale/ebIntervalDays/ebStageName/ebReview/ebIsDue/ebIsGraduated/ebGraduateReason/ebRestoreState/dateStrToDate/addDaysStr（+33 更多）
 */
// @layer: L0
/* ============================================================
 * pure_core_plan.js · 由 pure_core.js 第 1743–2406 行拆出（纯移动，不改逻辑）
 * 职责：复习 / 字号 / 重复周期 / 预计番茄 / 子任务 / 备忘 / 时间块几何
 * ============================================================ */
/* ===== 艾宾浩斯遗忘曲线复习（间隔分级参考 Anki/SM-2 的成熟度阶梯）=====
 * 复习对象是「一天」：以日期为一张记忆卡，记录掌握级别 → 决定下次复习日。
 * 级别 0..EBBINGHAUS_INTERVALS.length（等于长度 = 已记牢毕业，不再排期）。
 * 只做纯运算，读写的 appData 字段由数据层负责。 */
const EBBINGHAUS_INTERVALS = [1, 2, 4, 7, 15, 30, 60];
const EBBINGHAUS_GRADUATED = EBBINGHAUS_INTERVALS.length;
/* 三档自评：遗忘（回炉）/ 熟练（进一级）/ 记牢（跳一级）。
   icon 只是这三个键的固定字形，和 label 一样属于**元信息** —— 放在这里，
   视图层就不必再维护一份 key→图标 的映射（两份映射迟早会对不上）。 */
const REVIEW_GRADES = [
  /* 「斩掉」= 百词斩那种一票毕业：直接顶到毕业级，next 落 null，以后不再排期。
     它不是"记得更牢"，是"这条别再出来了"，所以 delta 用比剩余级差更大的值，
     由 ebReview 夹到毕业级；视图层据此给一条独立文案（见 gradeReview）。
     排在首位：自评按钮按本数组顺序渲染，用户「斩」落在最左。 */
  { key: 'mastered', label: '斩掉', icon: '✂️', delta: 99, hint: '不再复习，直接毕业' },
  { key: 'forget', label: '遗忘', icon: '↻', delta: 0, hint: '重新从明天算起' },
  { key: 'ok', label: '熟练', icon: '→', delta: 1, hint: '进入下一级间隔' },
  { key: 'solid', label: '记牢', icon: '✓', delta: 2, hint: '跳一级，更快拉长间隔' }
];
const REVIEW_GRADE_MASTERED = 'mastered';
function reviewGradeMeta(k) {
  for (let i = 0; i < REVIEW_GRADES.length; i++) if (REVIEW_GRADES[i].key === k) return REVIEW_GRADES[i];
  return null;
}

/* ===== 全站字号缩放（设置页「字号大小」）=====
 * 参照 iOS「文字大小」/ 微信「字体大小」的档位思路：给用户 4 个够用的档，
 * 而不是一根 0.5~3.0 的滑杆（档少反而好选，也不会把布局撑坏）。
 * 单一事实源放在这里：CSS 侧读 --fs-scale，JS 侧读本表，两边不会各写一套数字。 */
const FONT_SCALE_STEPS = [
  { key: 'std', label: '标准', factor: 1, note: '默认' },
  { key: 'large', label: '大字', factor: 1.15, note: '比默认大 15%' },
  { key: 'xlarge', label: '特大', factor: 1.3, note: '比默认大 30%' },
  { key: 'elder', label: '老年', factor: 1.5, note: '最大档，适合视力不佳' }
];
const FONT_SCALE_MIN = 0.85;
const FONT_SCALE_MAX = 1.6;
function fontScaleMeta(key) {
  for (let i = 0; i < FONT_SCALE_STEPS.length; i++) if (FONT_SCALE_STEPS[i].key === key) return FONT_SCALE_STEPS[i];
  return FONT_SCALE_STEPS[0];
}
/* 容错：老数据 / 手改过的值经这里归一，永远落在 [MIN, MAX] 且有限。 */
function normFontScale(v) {
  const n = Number(v);
  if (!isFinite(n)) return 1;
  return Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, n));
}
/* 级别 → 间隔天数；已毕业返回 0 */
function ebIntervalDays(level) {
  const lv = Math.max(0, Math.min(EBBINGHAUS_GRADUATED, Math.round(level || 0)));
  return lv >= EBBINGHAUS_GRADUATED ? 0 : EBBINGHAUS_INTERVALS[lv];
}
/* 级别 → 中文阶段名 */
function ebStageName(level) {
  const lv = Math.max(0, Math.min(EBBINGHAUS_GRADUATED, Math.round(level || 0)));
  if (lv <= 0) return '初学';
  if (lv >= EBBINGHAUS_GRADUATED) return '记牢';
  return '第' + lv + '级';
}
/* 自评 → 新状态。遗忘回 0 级；熟练 +1；记牢 +2；不超过毕业级别。
 * 返回 { level, last, next }（next 为 'YYYY-MM-DD'；毕业则 next = null）。 */
function ebReview(state, gradeKey, today) {
  const st = state && typeof state === 'object' ? state : {};
  const cur = Math.max(0, Math.min(EBBINGHAUS_GRADUATED, Math.round(st.level || 0)));
  const g = reviewGradeMeta(gradeKey);
  let lv;
  if (!g || g.key === 'forget') lv = 0;
  else lv = Math.min(EBBINGHAUS_GRADUATED, cur + g.delta);
  const interval = ebIntervalDays(lv);
  return {
    level: lv,
    last: today,
    next: interval > 0 ? addDaysStr(today, interval) : null
  };
}
/* 该日期今天是否需要复习：没排期过（新卡）= 该复习；next 为空（已毕业）= 不复习 */
function ebIsDue(state, today) {
  if (!state || typeof state !== 'object') return true;
  if (!state.next) return false;
  return String(state.next) <= today;
}
/* 「已毕业 / 已斩掉」= next 为空（不再排期）。
   两种毕业（自评「记牢」到顶、或直接「斩掉」）在数据上是同一个状态，
   视图层也只需要「它还会不会再出现」这一个事实，所以不再多存一个来源字段。 */
function ebIsGraduated(state) {
  return !!state && typeof state === 'object' && !state.next;
}
/* 毕业原因：'mastered' = 主动「斩掉」；'solid-top' = 自评「记牢」累计到顶。
   为什么要分开：这两种毕业在玩法上一个"我不再需要它"、一个"我完全掌握了"，
   设置页混在一起列会让人分不清自己斩过哪些。
   老数据没有 reason 字段 —— 一律按 solid-top 兜底（斩掉是后加的强语义动作），
   免得把当年练到顶的日子误报成"我亲手斩掉的"。 */
function ebGraduateReason(state) {
  if (!ebIsGraduated(state)) return null;
  return state.reason === 'mastered' ? 'mastered' : 'solid-top';
}
/* 恢复被斩掉的一天：放回「今天就该复习」的队列，级别退回初学。
   参数是当天日期串（而不是内部读时钟），保持本层可测、无副作用。 */
function ebRestoreState(today) {
  return { level: 0, last: null, next: today };
}
/* ===== 计划「重复周期」（重复任务）=====
 * 一条任务挂一条「重复规则」，每到规则命中的日子就自动回到「未完成」，
 * 而不是每天手删再加一遍。这里只放**纯规则运算**，不碰 appData / DOM。
 *
 * 规则字段（落盘，normalize 后会丢掉多余字段）：
 *   mode      'daily' | 'weekdays' | 'weekly' | 'monthly' | 'interval'
 *   weekdays  [1..7]（周一=1 … 周日=7；weekly 用）
 *   dom       0..31（每月几号；0 = 每月最后一天，遇短月取当月最后一天，如 31 → 2 月取 28/29）
 *   interval  N（每隔 N 天；interval 用）
 *   anchor    'YYYY-MM-DD'（interval 的起算锚点，不设则按首次创建日）
 *   until     'YYYY-MM-DD'（重复到哪天为止；null = 一直重复。过期的规则自动降级为一次性）
 *   subsMode  'reset' | 'clear'（第二天子任务：重置为未完成 / 直接清空）
 *   last      'YYYY-MM-DD'（最近一次已生成的日期，幂等闸门）
 *   next      'YYYY-MM-DD'（下一次重置日；缓存，永远可由规则+last 重算）
 * 「next 未到就什么都不做」= 同一天把 checkNewDay 跑一百遍也只重置一次。 */
const REPEAT_WEEK_CN = ['一', '二', '三', '四', '五', '六', '日'];
const REPEAT_MODES = ['daily', 'weekdays', 'weekly', 'monthly', 'interval'];
/* 'YYYY-MM-DD' → 本地 Date（当天 00:00）；非法返回 null（不抛） */
function dateStrToDate(ds) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ds || ''));
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return isNaN(d.getTime()) ? null : d;
}
/* 'YYYY-MM-DD' 加减天数；非法输入返回 '' */
function addDaysStr(ds, n) {
  const d = dateStrToDate(ds);
  if (!d) return '';
  d.setDate(d.getDate() + (parseInt(n, 10) || 0));
  return getDateStr(d);
}
/* b - a（天）；任一非法返回 0 */
function daysBetweenStr(a, b) {
  const da = dateStrToDate(a),
    db = dateStrToDate(b);
  if (!da || !db) return 0;
  return Math.round((db.getTime() - da.getTime()) / DAY_MS);
}
/* 某年某月（m: 1-12）的天数 */
function daysInMonth(y, m) {
  return new Date(y, m, 0).getDate();
}
/* ISO 星期：周一=1 … 周日=7（JS 的 getDay() 周日=0，最容易在周计划上差一天） */
function isoWeekday(ds) {
  const d = dateStrToDate(ds);
  if (!d) return 0;
  const w = d.getDay();
  return w === 0 ? 7 : w;
}
/* 严格的日期串校验：光「Date 造得出对象」不够 —— new Date(2026, 12, 99) 会悄悄滚成 2029 年，
   脏数据必须当场判死，不能让它变成一条永远命中的重复规则 */
function isDateStrOk(ds) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ds == null ? '' : ds));
  if (!m) return false;
  const y = +m[1],
    mo = +m[2],
    d = +m[3];
  if (mo < 1 || mo > 12) return false;
  return d >= 1 && d <= daysInMonth(y, mo);
}
/* 规则规范化：不合法一律返回 null（调用方据此当作「不重复」） */
function normTodoRepeat(r) {
  if (!r || typeof r !== 'object') return null;
  const mode = String(r.mode || '');
  if (REPEAT_MODES.indexOf(mode) < 0) return null;
  const out = { mode: mode, last: r.last || null, next: r.next || null };
  /* 重复到哪天为止：只认合法日期串，否则当没设 */
  const until = isDateStrOk(r.until) ? String(r.until) : null;
  if (until) out.until = until;
  /* 第二天子任务怎么办（三档）：
     reset = 全部回到未完成（清单不动，勾选清零，默认）；
     clearDone = 只删已完成的，未完成的留着（进度继承）；
     clear = 子任务整条清掉，第二天从空清单重新列。 */
  out.subsMode = (r.subsMode === 'clear' || r.subsMode === 'clearDone') ? r.subsMode : 'reset';
  if (mode === 'weekly') {
    const wd = [];
    (Array.isArray(r.weekdays) ? r.weekdays : []).forEach(function (v) {
      const n = parseInt(v, 10);
      if (n >= 1 && n <= 7 && wd.indexOf(n) < 0) wd.push(n);
    });
    if (!wd.length) return null; /* 「每周」但一天都没选 = 没有意义，当不重复 */
    out.weekdays = wd.sort(function (a, b) { return a - b; });
  } else if (mode === 'monthly') {
    /* 0 = 每月最后一天，1..31 = 指定日 */
    const dom = parseInt(r.dom, 10);
    if (!(dom >= 0 && dom <= 31)) return null;
    out.dom = dom;
  } else if (mode === 'interval') {
    const iv = parseInt(r.interval, 10);
    if (!(iv >= 1 && iv <= 365)) return null;
    out.interval = iv;
    out.anchor = r.anchor || null;
  }
  return out;
}
/* 这条规则今天命中吗 */
function todoRepeatMatches(r, ds) {
  const rr = normTodoRepeat(r);
  if (!rr) return false;
  return todoRepeatMatchesNorm(rr, ds);
}
/* 与 todoRepeatMatches 同义，但要求调用方已经归一化好规则 ——
   供"一天一天往前数"的循环用（习惯的连续数 / 应做日统计）。那里每次
   重新 normTodoRepeat 一个对象是纯浪费：50 个习惯渲染一次要多花一倍时间（实测）。 */
function todoRepeatMatchesNorm(rr, ds) {
  if (!rr) return false;
  /* 有截止日：过了就不再命中（重复到某天为止） */
  if (rr.until && daysBetweenStr(rr.until, ds) > 0) return false;
  if (rr.mode === 'daily') return true;
  if (rr.mode === 'weekdays') {
    const w = isoWeekday(ds);
    return w >= 1 && w <= 5;
  }
  if (rr.mode === 'weekly') return rr.weekdays.indexOf(isoWeekday(ds)) >= 0;
  if (rr.mode === 'monthly') {
    const d = dateStrToDate(ds);
    if (!d) return false;
    const last = daysInMonth(d.getFullYear(), d.getMonth() + 1);
    /* dom=0 = 每月最后一天；短月收口：选了 31 号，2 月就落在当月最后一天，而不是整月跳过 */
    return d.getDate() === (rr.dom === 0 ? last : Math.min(rr.dom, last));
  }
  if (rr.mode === 'interval') {
    const a = rr.anchor || ds, diff = daysBetweenStr(a, ds);
    return diff >= 0 && diff % (rr.interval + 1) === 0;   /* 每隔 N 天 = 空 N 天 → 命中差 N+1 天 */
  }
  return false;
}
/* 这条计划在 ds 这一天「生效」吗 —— 也就是「该不该在这一天的日程网格上占一个预计块」。
   两个来源合并，缺一个就会出现「今天有块、明天以后就没了」：
     ① 排期日就是这一天：一次性计划，也是重复计划的首日（排期日 = 提醒/开始时间的日期部分）；
     ② 重复规则命中这一天：每天 / 工作日 / 每周…（规则运算只有 todoRepeatMatches 一份，这里不另写一套）。
   另外补一条下界：**早于排期日的日子一律不算**。
     因为 daily 之类的规则本身不看起始日 —— 少了这条，「下周一才开始、每天重复」的计划
     会在今天以前的日子也画出块来。
   ⚠️ 只做判定，**绝不改数据**：日程网格是渲染层，某一天的块由规则**算出**；
     不往存档的计划数组里塞「未来那几天」的副本（那会污染存档、导出的数据也会凭空变多）。
   参数：startDs 由调用方给（它本来就要用 tbStartDateOf 算），避免这里反向依赖设置层。 */
function todoOccursOn(t, ds, startDs) {
  if (!t || !ds) return false;
  const s = String(ds).slice(0, 10);
  const sd = startDs == null ? '' : String(startDs).slice(0, 10);
  const isRep = !!normTodoRepeat(t.repeat);
  /* 不重复：只在排期日当天生效 */
  if (!isRep) return !!sd && sd === s;
  /* 重复计划：**任何一天都要过规则这一关，包括排期首日**。
     旧的「首日恒生效」让一段挂在周三、规则是「每周日」的计划在周三画出块 ——
     用户看到的正是「我排的是每周日，它却出现在不是周日的日程表上」。
     首日对重复计划只是**模板的锚点**（钟点从这儿读），不是一次真实的发生。 */
  if (sd && s < sd) return false;              /* 规则还没开始的日子不画 */
  return todoRepeatMatches(t.repeat, s);
}
/* 下一个命中日：includeSelf=true 含 fromDs 当天，否则从次日算起。
   找不到（参数非法）返回 null；循环上限 3660 天 = 10 年，绝不空转到卡页面。 */
function nextTodoRepeatDate(r, fromDs, includeSelf) {
  let rr = normTodoRepeat(r);
  if (!rr) return null;
  if (rr.mode === 'interval' && !rr.anchor) rr = Object.assign({}, rr, { anchor: fromDs });
  const start = includeSelf ? fromDs : addDaysStr(fromDs, 1);
  if (!start) return null;
  let cur = start;
  for (let i = 0; i < 3660; i++) {
    if (todoRepeatMatches(rr, cur)) return cur;
    cur = addDaysStr(cur, 1);
    if (!cur) return null;
  }
  return null;
}
/* 规则是不是已经走到头了（设了截止日且今天已经在截止日之后）——
   调用方据此把「重复计划」降级成普通一次性计划，绝不留一条永远不触发的空转规则。 */
function todoRepeatExpired(r, ds) {
  const rr = normTodoRepeat(r);
  if (!rr || !rr.until) return false;
  return daysBetweenStr(rr.until, ds) > 0;
}
/* 给人看的规则文案（列表徽标 / 编辑面板同一句） */
function todoRepeatLabel(r) {
  const rr = normTodoRepeat(r);
  if (!rr) return '';
  let s = '';
  if (rr.mode === 'daily') s = '每天';
  else if (rr.mode === 'weekdays') s = '工作日';
  else if (rr.mode === 'weekly') s = '每周' + rr.weekdays.map(function (n) { return REPEAT_WEEK_CN[n - 1]; }).join('、');
  else if (rr.mode === 'monthly') s = rr.dom === 0 ? '每月末' : '每月' + rr.dom + '日';
  else s = '隔' + rr.interval + '天';
  if (rr.until) s += ' 至 ' + rr.until;
  return s;
}
/* ===== 预计番茄口径（唯一真相：只看任务本身）=====
 * `todoSubPomos` 已删（10-17）：子任务不参与预计 —— 子任务只是拆解用的展示清单，
 * 填的番茄数既不显示、也不计入总数。删掉它是为了**让口径没有第二条路**：
 * 只要那个函数还在，就总有人能顺手把子任务重新加回预计里。
 * 数据字段 subs[].pomodoros 保留不删（老存档可能还有值），只是不再被任何地方读取。 */
function todoEstPomos(t) {
  if (!t) return 0;
  const own = Number(t.pomodoros);
  return isFinite(own) && own > 0 ? Math.round(own * 2) / 2 : 0;
}
/* ===== 子任务进度（纯函数）=====
 * 只读 subs，不碰 DOM。**先过滤脏项再计数**：老存档里可能混入 null / 字符串
 * （splice 出错、手改存档都会留下），把它们算进 total 就会出现
 * 「界面上只有 1 行、进度却写 1/2」这种对不上的数字。
 * done 认严格真值；没有有效子任务时 total=0、pct=0（调用方据此不渲染进度条）。 */
function todoValidSubs(t) {
  const subs = t && Array.isArray(t.subs) ? t.subs : [];
  const out = [];
  for (let i = 0; i < subs.length; i++) {
    const x = subs[i];
    if (x && typeof x === 'object') out.push(x);
  }
  return out;
}
function todoSubProgress(t) {
  const subs = todoValidSubs(t);
  let done = 0;
  for (let i = 0; i < subs.length; i++) {
    if (subs[i].done) done++;
  }
  const total = subs.length;
  return { done: done, total: total, pct: total ? Math.round((done * 100) / total) : 0 };
}
/* ===== 排期快照读取（纯函数）=====
 * 写入器是 todoSchedSnapshotOf（从活对象生成快照），这里是**读取器**：
 * 给「某一天的快照数组」和 id，取回那一条。数组结构属于 01b 的存储层，
 * UI 不该自己手写 todoSchedLog[date] 的遍历。 */
function todoSchedSnapshotOn(dayScheds, id) {
  if (!Array.isArray(dayScheds) || id == null) return null;
  const key = String(id);
  for (let i = 0; i < dayScheds.length; i++) {
    const x = dayScheds[i];
    if (x && String(x.id) === key) return x;
  }
  return null;
}
/* ===== 排期清单（纯函数）=====
 * 把「主段 + 另排段」摊成一张按时间排序的表，供展开态渲染与「复制排期」共用。
 * ★ 口径必须与日程表一致：主段只认 remindAt 起点（只有 estEnd 的脏数据画不出块），
 *   另排段走 normExtraBlocks（同日、≥10 分钟、去重）。这样截图上写的时间，
 *   和网格里看到的块是同一份事实，不会出现"图上有一块、文字里没有"。
 *
 * 参数（v1.2 加）：
 *   viewDate  — 正在看哪一天（计划页日期条的锚定日）；缺省取 today。
 *   dayScheds — 那一天的快照数组（由调用方从存档里取出），历史日优先读它。
 *   today     — 由调用方传入，纯函数不自己读系统日期，单测才能固定。
 *
 * 返回 [{ date, start, end, endDate, nextDay, main, snap }]
 *   date/endDate 是 YYYY-MM-DD，start/end 是**分钟数**（排序与格式化解耦）。
 */
function todoScheduleLines(t, viewDate, settings, dayScheds, today) {
  if (!t || typeof t !== 'object') return [];
  const d10 = function (x) {
    const v = String(x == null ? '' : x).slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
  };
  const vd = d10(viewDate);
  const td = d10(today) || vd;
  const rows = [];
  let fromSnap = false;

  /* 历史日优先快照：那天的段可能已被日切从活对象上清掉，
     只有快照还留着"当时几点做"。快照存在时不再叠加当前段。 */
  if (vd && td && vd < td) {
    const snap = todoSchedSnapshotOn(dayScheds, t.id);
    if (snap) {
      fromSnap = true;
      (Array.isArray(snap.blocks) ? snap.blocks : []).forEach(function (b) {
        if (!b || typeof b !== 'object') return;
        const st = String(b.start == null ? '' : b.start).trim();
        const en = String(b.end == null ? '' : b.end).trim();
        const sd = d10(st);
        const sm = tbHHMMToMin(st);
        const em = tbHHMMToMin(en);
        if (!sd || sm == null || em == null) return;
        rows.push({ date: sd, start: sm, end: em, endDate: d10(en) || sd, snap: true });
      });
      if (!rows.length) {
        const rs = String(snap.remindAt == null ? '' : snap.remindAt).trim();
        const re = String(snap.estEnd == null ? '' : snap.estEnd).trim();
        const sd = d10(rs);
        const sm = tbHHMMToMin(rs);
        if (sd && sm != null) {
          const em = tbHHMMToMin(re);
          rows.push({ date: sd, start: sm, end: em == null ? sm : em, endDate: d10(re) || sd, snap: true });
        }
      }
    }
  }

  if (!fromSnap) {
    /* 重复任务：先由 tbBlocksOf 把**整套段**平移到查看日（重复 = 同一份安排再来一次）；
       一次性任务：直接列**全部段**（多段排期允许排在不同的天，只列查看日那天的段
       会让"明天那段"整块消失 —— 「不同的隔天排期这都不一样」）。
       两条来源之后走**同一个**循环：段的日期一律取段自己，跨天段各自归各自那天。

    ★ 「重复的，刨开那个单日排期，为什么它还会精确到日呢？这会让人产生误解」
      —— 重复任务的模板段，日期是**平移算出来的**（每天都会再来一次），写死某一天就是假精度。
      所以行上带来源标记，渲染层据此决定写不写日期：
        rep   = 重复规则的默认排期 → 日期无意义，改写成规则文案（每天 / 每周一、三）
        fixed = 按天覆盖（dayPlan）→ 日期**是真的**，只有这一天，必须写清楚
      一次性任务的段不带 rep（日期是用户自己排的，必须写）。
      快照行（历史天）也不带：那一天做过什么，是真实历史。 */
    const _isRep = !!(vd && normTodoRepeat(t.repeat));
    const _isFixed = _isRep && todoDayPlanOn(t, vd).length > 0;
    const src = _isRep
      ? tbBlocksOf(t, settings, vd).map(function (b) { return { start: b.rawStart, end: b.rawEnd }; })
      : todoBlocksOf(t, settings);
    src.forEach(function (b) {
      const sd = d10(b.start) || vd;
      rows.push({
        date: sd,
        start: tbHHMMToMin(b.start),
        end: tbHHMMToMin(b.end),
        endDate: d10(b.end) || sd,
        snap: false,
        rep: _isRep && !_isFixed,
        fixed: _isFixed
      });
    });
  }

  rows.sort(function (a, b) {
    const ka = a.date + '#' + (a.start < 1000 ? '0' : '') + (a.start < 100 ? '0' : '') + (a.start < 10 ? '0' : '') + a.start;
    const kb = b.date + '#' + (b.start < 1000 ? '0' : '') + (b.start < 100 ? '0' : '') + (b.start < 10 ? '0' : '') + b.start;
    return ka < kb ? -1 : (ka > kb ? 1 : 0);
  });
  const seen = {};
  const out = [];
  rows.forEach(function (r) {
    const k = r.date + '#' + r.start;
    if (seen[k]) return;
    seen[k] = 1;
    r.nextDay = r.endDate > r.date;
    out.push(r);
  });
  return out;
}
/* ===== 计划页「备忘」留言板（纯规则；不碰 DOM/appData/存储）=====
 * 形态对标微信「文件传输助手」：单侧气泡、只追加、按时间正序。
 * 保留期从**写入时刻**起算：到期后按设置里的保留策略「提醒我删」或「自动删」，策略在设置里选。
 * 这里只算「哪些过期、还剩几天」，不删任何东西 —— 删是视图层的决定。 */
const MEMO_RETENTION_OPTIONS = [
  { key: '1m', label: '1 个月', days: 30, hint: '30 天前的备忘会被清出' },
  { key: '1y', label: '1 年', days: 365, hint: '整整一年的备忘都留着（默认）' },
  { key: 'forever', label: '永久保留', days: 0, hint: '不清理，数据会一直长大' }
];
const MEMO_RETENTION_DEFAULT = '1y';
const MEMO_TEXT_MAX = 500; /* 单条上限：防止一次粘贴几十 KB 把列表撑爆 */
/* 保留期元信息；认不出的键回落到默认档（保证永远返回一个可用对象） */
function memoRetentionMeta(key) {
  const s = key == null ? '' : String(key);
  for (let i = 0; i < MEMO_RETENTION_OPTIONS.length; i++) if (MEMO_RETENTION_OPTIONS[i].key === s) return MEMO_RETENTION_OPTIONS[i];
  for (let j = 0; j < MEMO_RETENTION_OPTIONS.length; j++) if (MEMO_RETENTION_OPTIONS[j].key === MEMO_RETENTION_DEFAULT) return MEMO_RETENTION_OPTIONS[j];
  return null;
}
/* 归一化单条备忘：脏值返回 null（调用方直接跳过）；文本裁剪到上限；时间戳必须有限正数 */
function normMemo(m) {
  if (!m || typeof m !== 'object') return null;
  const ts = Number(m.ts);
  if (!isFinite(ts) || ts <= 0) return null;
  const text = String(m.text == null ? '' : m.text).trim();
  if (!text) return null;
  /* ★ id 必须过字符集白名单（P1-3）：它会被拼进 onclick 的 JS 字符串参数
     （`replyMemo('<id>')`），备份导入是用户可控通道 ——
     一个 `a','+alert(1)+'` 的 id 就是存储型 XSS（file:// 下同源放大）。
     非法 id 不丢整条（丢数据比脏 id 更糟），改用 ts 派生一个确定性 id：
     纯函数里不能引入 Date.now/Math.random，否则单测就不确定了。
     replyTo 同理，指向脏 id 的引用直接丢弃（它只会渲染成找不到父的普通气泡）。 */
  const _rawId = m.id == null ? '' : String(m.id);
  const _safeId = /^[A-Za-z0-9_-]{1,64}$/.test(_rawId) ? _rawId : 'm' + Math.round(ts).toString(36);
  const _o = { id: _safeId, text: text.slice(0, MEMO_TEXT_MAX), ts: Math.round(ts) };
  /* 引用回复：用可选父指针表达 A→B→A 的来回。
     **加新字段、不改老字段** —— 老数据没有 replyTo 就是普通气泡，零迁移。
     自引用（replyTo === 自己 id）无意义，直接丢弃，避免渲染成死循环。 */
  if (m.replyTo != null && String(m.replyTo) !== '') {
    const _rt = String(m.replyTo);
    /* 同上：父指针也过白名单，脏值直接丢弃（渲染成普通气泡，不炸也不注入） */
    if (_rt !== _o.id && /^[A-Za-z0-9_-]{1,64}$/.test(_rt)) _o.replyTo = _rt;
  }
  /* 对话方向：'other' = 左栏（对面说的）；缺省即右栏（我说的）。
     镜像 IM 的常规布局（自己靠右、对方靠左）。
     **只存非默认值** —— 老数据没有 side 就是右栏，与升级前的观感完全一致，零迁移。 */
  if (m.side === 'other') _o.side = 'other';
  /* 数据契约字段**原样透传**：本函数会重建对象，不透传等于每条备忘一发出去
     就把 uid / updatedAt 洗掉，同步时被当成新记录反复创建。 */
  if (m.uid) _o.uid = String(m.uid).slice(0, 80);
  if (typeof m.updatedAt === 'number' && isFinite(m.updatedAt)) _o.updatedAt = m.updatedAt;
  return _o;
}
/* 归一化整个留言板：过滤脏值 + 按时间正序（同一毫秒按 id 兜底，排序稳定） */
function normMemoList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  list.forEach(function (m) {
    const n = normMemo(m);
    if (n) out.push(n);
  });
  out.sort(function (a, b) {
    return a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
  return out;
}
/* 按保留期切分 → { keep, expired }（永久档全部归 keep）。nowMs 由调用方传入，保证可测 */
function memoSplitByRetention(list, nowMs, key) {
  const meta = memoRetentionMeta(key);
  const arr = normMemoList(list);
  if (!meta || !meta.days) return { keep: arr, expired: [] };
  const now = isFinite(Number(nowMs)) ? Number(nowMs) : 0;
  const cutoff = now - meta.days * DAY_MS;
  const keep = [];
  const expired = [];
  arr.forEach(function (m) {
    (m.ts < cutoff ? expired : keep).push(m);
  });
  return { keep: keep, expired: expired };
}
/* 距离过期还剩几天（用于「还有 N 天」提示）；永久档或无有效值返回 -1 */
function memoDaysLeft(m, nowMs, key) {
  const meta = memoRetentionMeta(key);
  if (!meta || !meta.days || !m) return -1;
  return Math.ceil((Number(m.ts) + meta.days * DAY_MS - Number(nowMs || 0)) / DAY_MS);
}
/* ===== 时间块计划板（纯几何/布局；不碰 DOM/appData）=====
 * 三个概念严格分开（这是这个功能的核心，别做成普通日历）：
 *   planned  计划块 —— 由计划「提醒时间(=开始) → 预计结束」得到
 *   actual   实际块 —— 由专注记录按 todoId 关联得到，**可能多段**（暂停/中断/多个番茄）
 *   deadline 截止   —— 只做「小旗子」标记，不画成块
 * 视图层负责颜色与像素，这里只算「分钟数 / 多轨布局 / 吸附」。 */
const TB_SLOT_MIN = 30;             /* 吸附粒度：一格 30 分钟（15 分钟粒度对小屏太碎） */
const TB_DAY_MINUTES = 1440;        /* 一天 24h，纵向时间轴的总长度 */
/* 历史常量，**保留只为不破坏已导出的名字**（可能被外部/测试引用）：绘图链已不再引用它。
 * 它原本的理由是"再短的块也给 15 分钟高度，否则点不到"——但那张网格是**只读**的
 * （不提供点按排期、拖拽改时长），"点不到"不成立；真实代价是 1 秒的专注被画成 15 分钟。 */
const TB_MIN_SPAN_MIN = 15;
/* 绘图用的最小可见高度（分钟）：1 分钟 ≈ 3px 的一条细线 —— 有记录就一定画得出来，
 * 但**不夸大时长**。具体的"最少占几行人眼才看得见"归绘图层（01eA）判，
 * L0 只给这个语义正确的下限，别在纯计算层偷偷把短段撑长。 */
const TB_DRAW_MIN_MIN = 1;
const TB_MAX_LANES = 3;             /* 同一时刻最多并排 3 列，再多挤成一列（小屏现实约束） */
/* —— 网格版式（照用户纸质表，不是自造）：横向 = 时间，每小时 2 列（预计/实际）；
 *    纵向 = 一小时内的 10 分钟格，6 行 = 60 分钟；一「带」= 9 小时，上下两带拼成 06–23。
 *    （2026-11-04：原来两带是 07–14 / 15–22。用户要「上半部分加一个 6 点、下半部分加一个 11 点」，
 *      即早上提前到 06:00、晚上延到 23:00，两带各 9 小时 → 18 列。）
 *    一列自上而下 = 这一小时从 :00 到 :50 的 10 分钟格（不是「一列 = 一小时」）。*/
const TB_GRID_SLOT_MIN = 10;                 /* 每小格 10 分钟 */
const TB_GRID_ROWS = 60 / TB_GRID_SLOT_MIN;  /* 6 行 */
const TB_GRID_BANDS = [[6, 14], [15, 23]];   /* [起, 止] 闭区间，各 9 小时 → 18 列 */
const TB_GRID_LANES = ['plan', 'actual'];    /* 每小时两列：左=预计，右=实际 */
/* 分钟数 → 网格坐标 {band, hour, slot}；不在 06–23 内返回 null */
function tbGridCellOf(min) {
  const v = Number(min);
  if (!isFinite(v)) return null;
  const h = Math.floor(v / 60);
  const slot = Math.floor((v % 60) / TB_GRID_SLOT_MIN);
  for (let b = 0; b < TB_GRID_BANDS.length; b++) {
    const lo = TB_GRID_BANDS[b][0], hi = TB_GRID_BANDS[b][1];
    if (h >= lo && h <= hi) return { band: b, hour: h, hourIdx: h - lo, slot: slot };
  }
  return null;
}
/* 网格坐标 → 分钟数（会话内可越界，靠调用方夹取） */
function tbGridMinOf(band, hourIdx, slot) {
  const lo = TB_GRID_BANDS[band] ? TB_GRID_BANDS[band][0] : 0;
  return (lo + hourIdx) * 60 + slot * TB_GRID_SLOT_MIN;
}
/* 网格里可落笔的最小/最大分钟（06:00 ~ 23:59 的下一格） */
function tbGridRange() {
  return { min: TB_GRID_BANDS[0][0] * 60, max: (TB_GRID_BANDS[1][1] + 1) * 60 };
}
/* 分钟区间 → 它覆盖的单元格列表（跨小时自动断开，带外丢弃） */
function tbGridCellsOf(startMin, endMin) {
  const out = [];
  const r = tbGridRange();
  let s = Math.max(r.min, Math.round(startMin / TB_GRID_SLOT_MIN) * TB_GRID_SLOT_MIN);
  let e = Math.min(r.max, Math.round(endMin / TB_GRID_SLOT_MIN) * TB_GRID_SLOT_MIN);
  for (let m = s; m < e; m += TB_GRID_SLOT_MIN) {
    const c = tbGridCellOf(m);
    if (c) out.push(c);
  }
  return out;
}
/* 两个单元格是否同一列（用于把多格合成一条连续的块） */
function tbGridSameCol(a, b) {
  return !!a && !!b && a.band === b.band && a.hourIdx === b.hourIdx;
}
/* "HH:MM" 或 "YYYY-MM-DD HH:MM" → 当天分钟数（0..1439）；认不出返回 null */
function tbHHMMToMin(s) {
  const m = String(s == null ? '' : s).match(/(\d{1,2}):(\d{2})\s*$/);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (!isFinite(h) || !isFinite(mi) || h > 23 || mi > 59) return null;
  return h * 60 + mi;
}
/* 分钟数 → "HH:MM"（超出一天的部分取模，负数也安全） */
function tbMinToHHMM(min) {
  let v = Math.round(Number(min));
  if (!isFinite(v)) return '';
  v = ((v % TB_DAY_MINUTES) + TB_DAY_MINUTES) % TB_DAY_MINUTES;
  const h = Math.floor(v / 60);
  const m = v % 60;
  return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
}
/* 分钟数 → 「给人看的」时刻文本（跟随设置里的 12/24 小时制，走 fmtHM 这个唯一入口）。
   ⚠️ 只用于**显示**。存储、输入框、备份导出仍一律用 tbMinToHHMM（恒 24 小时制），
   两者不能互换 —— 一旦把显示口径写进 remindAt/estEnd，用户关掉 12 小时制时数据就坏了。
   拆成两个函数的原因：日程表原先把 tbMinToHHMM 直接印在标题上，同一个时刻
   在计划卡显示「9:00」（跟随设置）、在日程表显示「09:00」（恒 24 小时制、补零），两处对不上。 */
function tbMinLabel(min) {
  const v = Math.round(Number(min));
  if (!isFinite(v)) return '';
  const w = ((v % TB_DAY_MINUTES) + TB_DAY_MINUTES) % TB_DAY_MINUTES;
  return fmtHM(Math.floor(w / 60), w % 60);
}
/* 网格轴上的钟点标签：跟随 12/24 小时制，且**只到小时**
   （fmtHM 会带上分钟，而轴上每小时只占一列，放不下）。
   与块内时间共用同一个时钟口径，避免"轴写 21、块里写 9"这种自相矛盾。
   12 小时制下**不印「上午/下午」前缀**，与 fmtHM 同一取舍（见那里的说明）。 */
function tbHourLabel(h) {
  const v = Math.round(Number(h));
  if (!isFinite(v)) return '';
  if (!clockHour12()) return (v < 10 ? '0' : '') + v;
  let h12 = v % 12;
  if (h12 === 0) h12 = 12;
  return String(h12);
}
/* 吸附到最近格子并限幅在 [0, TB_DAY_MINUTES] */
function tbSnapMin(min, slotMin) {
  const slot = Number(slotMin) > 0 ? Number(slotMin) : TB_SLOT_MIN;
  let v = Number(min);
  if (!isFinite(v)) return 0;
  v = Math.round(v / slot) * slot;
  if (v < 0) v = 0;
  if (v > TB_DAY_MINUTES) v = TB_DAY_MINUTES;
  return Math.round(v);
}
/* 一天分成多少格 */
function tbSlotCount(slotMin) {
  const slot = Number(slotMin) > 0 ? Number(slotMin) : TB_SLOT_MIN;
  return Math.round(TB_DAY_MINUTES / slot);
}
/* 计划卡 → 计划块（只算数值；start/end/deadline 都是「当天分钟数」，null = 没设） */
function tbBlockOf(t, settings) {
  if (!t) return null;
  const info = todoEstInfo(t, settings);
  const start = tbHHMMToMin(info.start);
  let end = tbHHMMToMin(info.end);
  /* 预计结束早于开始（跨天/脏数据）→ 至少给一格，避免画成负高度 */
  if (start != null && (end == null || end <= start)) end = Math.min(TB_DAY_MINUTES, start + TB_SLOT_MIN);
  return {
    id: t.id,
    title: String(t.title == null ? '' : t.title),
    tag: String(t.tag == null ? '' : t.tag),
    quad: normQuad(t.quad),
    start: start,
    end: end,
    deadline: tbHHMMToMin(t.deadline),
    startDate: info.start ? String(info.start).slice(0, 10) : '',
    estPomos: todoEstPomos(t),
    actPomos: Number(t.actualPomodoros) || 0,
    done: !!t.done,
    actualStart: Number(t.actualStart) || 0,
    doneAt: Number(t.doneAt) || 0
  };
}
