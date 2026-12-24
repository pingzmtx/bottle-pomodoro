/*
 * 函数索引（TOC）：habitCatOf/normHabitCatName/normHabitCats/habitCatGroups/habitSubsOf/normHabitSubText/normHabitSubDate/normHabitSubTime/normHabitHM/hmToMin/minToHM/normHabitBlock（+11 更多）
 */
// @layer: L0
/* ============================================================
 * pure_core_habit_sub.js · 由 pure_core.js 第 1514–1742 行拆出（纯移动，不改逻辑）
 * 职责：习惯分类与子计划
 * ============================================================ */
/* ===== 习惯分类（展开的文件夹）=====
 * 分类只是一层「标签」：习惯本身仍是一条，分类表独立存放。
 * 删除分类**不删习惯**，只把成员退回「未分类」—— 避免"删个文件夹连习惯一起没了"。
 * 未分类用空串作哨兵：和"没设分类"同义，不必再造一个 'none' 常量。 */
const HABIT_CAT_UNGROUPED = '';
const HABIT_CAT_NAME_MAX = 12;
function habitCatOf(h) {
  return h && h.catId ? String(h.catId) : HABIT_CAT_UNGROUPED;
}
function normHabitCatName(s) {
  return String(s == null ? '' : s).trim().slice(0, HABIT_CAT_NAME_MAX);
}
/* 去空名 / 去重名 / 裁剪长度；id 缺失的丢弃（分类必须有 id 才能挂成员） */
function normHabitCats(list) {
  const out = [];
  const seen = {};
  (Array.isArray(list) ? list : []).forEach(function (c) {
    if (!c || c.id === undefined || c.id === null) return;
    const id = String(c.id);
    const name = normHabitCatName(c.name);
    if (!id || !name || seen[id]) return;
    seen[id] = 1;
    out.push({ id: c.id, name: name });
  });
  return out;
}
/* habits → 文件夹分组。顺序 = cats 声明顺序，未分类永远殿后（它是兜底，不该插中间）。
 * 不丢习惯：挂到已不存在的 catId 上时自动归入未分类。 */
function habitCatGroups(habits, cats) {
  const cs = normHabitCats(cats);
  const byId = {};
  const groups = cs.map(function (c) {
    const g = { id: String(c.id), name: c.name, items: [] };
    byId[g.id] = g;
    return g;
  });
  const rest = { id: HABIT_CAT_UNGROUPED, name: '未分类', items: [] };
  (Array.isArray(habits) ? habits : []).forEach(function (h) {
    if (!h) return;
    const cid = habitCatOf(h);
    if (cid && byId[cid]) byId[cid].items.push(h);
    else rest.items.push(h);
  });
  if (rest.items.length) groups.push(rest);
  return groups;
}
/* ===== 习惯的「子计划」（2026-11-04）=====
 * 一个习惯可以拆成几步（例：跑步 = 热身 / 5 公里 / 拉伸），每步可以**排期**：
 *   date 为空 → 跟随习惯，习惯哪天该做，这天它就在（「每次都要做的一步」）
 *   date 有值 → 只在那个日期出现（「这周五的这一步」）
 * ★ 子计划只是清单，**不改习惯的打卡口径**：习惯那天算不算完成，仍只看 habitLogs。
 *   否则「3 个子计划勾了 2 个」会让连续天数开始抖，用户读不懂。
 * doneOn 存日期而不是 bool：勾掉是"哪天的这一下"，跨天后未排期步骤自动回未完成，
 * 排期过的步骤保留它那天的完成状态（它是那一天的账）。 */
const HABIT_SUB_TEXT_MAX = 24;
function habitSubsOf(h) {
  if (!h || !Array.isArray(h.subs)) return [];
  return h.subs.filter(function (s) {
    return s && typeof s === 'object' && String(s.text == null ? '' : s.text).trim();
  });
}
function normHabitSubText(s) {
  return String(s == null ? '' : s).trim().slice(0, HABIT_SUB_TEXT_MAX);
}
/* 'YYYY-MM-DD' 才认；其它一律当"没排期"，别把脏字符串带进判定 */
function normHabitSubDate(d) {
  const s = String(d == null ? '' : d).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}
function normHabitSubTime(t) {
  const s = String(t == null ? '' : t).slice(0, 5);
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : '';
}
/* ---------- 习惯自己的时段（2026-11-04）----------
 * 用户原话：「为什么这个排期不能在表格上选，而且只有子计划才能排期」。
 * 原来只有子计划能挂日期，习惯本身只有「哪天做」（repeat），没有「几点做」，
 * 日程表上也就画不出它的位置。现在习惯多一个 timeBlocks：
 *   [{ start:'07:30', end:'08:00' }]  —— 命中的日子（habitDueOn 为真）每天重复。
 * 不跟 todo 的 blocks 混用：那是按日期展开的实例，习惯这条是"规则时段"。 */
const HABIT_BLOCK_MAX = 4;
function normHabitHM(v) {
  const s = String(v == null ? '' : v).slice(0, 5);
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : '';
}
function hmToMin(v) {
  const s = normHabitHM(v);
  if (!s) return null;
  return Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
}
function minToHM(m) {
  const n = Math.round(Number(m));
  if (!isFinite(n) || n < 0) return '';
  const mm = Math.min(n, 23 * 60 + 59);
  return String(Math.floor(mm / 60)).padStart(2, '0') + ':' + String(mm % 60).padStart(2, '0');
}
function normHabitBlock(b) {
  if (!b || typeof b !== 'object') return null;
  const a = hmToMin(b.start), z = hmToMin(b.end);
  if (a == null || z == null || z <= a) return null;
  return { start: normHabitHM(b.start), end: normHabitHM(b.end) };
}
/* 归一 + 去重 + 按开始时间排。空/非法项直接丢，不报错（存档里可能有半截数据）。 */
function normHabitBlocks(list) {
  const out = [], seen = {};
  (Array.isArray(list) ? list : []).forEach(function (b) {
    const n = normHabitBlock(b);
    if (!n) return;
    const k = n.start + '-' + n.end;
    if (seen[k]) return;
    seen[k] = 1;
    out.push(n);
  });
  out.sort(function (a, b) { return hmToMin(a.start) - hmToMin(b.start); });
  return out.slice(0, HABIT_BLOCK_MAX);
}
function habitBlocksOf(h) {
  return h ? normHabitBlocks(h.timeBlocks) : [];
}
/* ---------- 习惯的「单独某天」（2026-11-09）----------
 * 计划有 t.dayPlan（某天单独一套），习惯之前只有「每天重复的时段」，
 * 想改一天的作息没处说 —— 用户原话：「计划不是可以支持给单独哪天排期吗？习惯不支持，复用一下」。
 * 所以照抄同一形状：h.dayPlan = { 'YYYY-MM-DD': [{ start:'YYYY-MM-DD HH:MM', end:'…' }] }。
 * 语义也照抄，只有一条：**这天有覆盖 → 整组替换规则时段；删掉那天 → 回到规则时段**。
 * 段存完整 datetime（与 t.dayPlan 一致）→ 直接复用 normExtraBlocks 的校验，不另立格式。 */
const HABIT_DAYPLAN_MAX_DAYS = 60;
function habitDayPlanNormAll(h) {
  if (!h || typeof h !== 'object' || !h.dayPlan || typeof h.dayPlan !== 'object') return {};
  return dayPlanNormAll(h.dayPlan, HABIT_DAYPLAN_MAX_DAYS);
}
/* 这一天单独排了几段（已清洗升序）；没排过就空数组 */
function habitDayPlanOn(h, ds) {
  const d = String(ds == null ? '' : ds).slice(0, 10);
  if (!d) return [];
  return habitDayPlanNormAll(h)[d] || [];
}
/* 这天要画哪几段：
   ① 那天单独排过 → 就按那天的（覆盖规则时段，也不问「今天该不该做」—— 用户手排的那天就是这天要做）
   ② 没单独排 → 规则时段，且只在命中日画
   返回的仍是 { start:'HH:MM', end:'HH:MM' }，调用方（网格）不用区分来源。 */
function habitBlocksOn(h, ds, skips, logDates) {
  if (!h) return [];
  const ov = habitDayPlanOn(h, ds);
  if (ov.length) {
    return ov.map(function (b) {
      return { start: String(b.start).slice(11, 16), end: String(b.end).slice(11, 16) };
    });
  }
  if (!habitDueOn(h, ds, skips, logDates)) return [];
  return habitBlocksOf(h);
}
function normHabitSubs(list) {
  const out = [];
  (Array.isArray(list) ? list : []).forEach(function (s) {
    if (!s || typeof s !== 'object') return;
    const text = normHabitSubText(s.text);
    if (!text) return;
    out.push({
      id: s.id == null ? 'hs' + out.length : s.id,
      text: text,
      date: normHabitSubDate(s.date),
      time: normHabitSubTime(s.time),
      doneOn: normHabitSubDate(s.doneOn)
    });
  });
  return out;
}
/* 某一天该出现的子计划 = 全部子计划（2026-11-06）。
   ★ 原来带排期的只在那一天出现，第二天没做完就整个消失 —— 用户的理解是
     「子计划就是一张清单，没勾就一直在这儿」，和计划卡的子任务完全一致。
     那个日期字段被当成了期限，实际上没有任何意义（他也没在用它做「只在那天做」）。
     现在一律不看 date：没勾的就显示，勾了当天算完成，次日自动回到未完成。
     存档里的 s.date 保留不动，只是不再参与任何判定。 */
function habitSubsOn(h, ds) {
  return habitSubsSort(habitSubsOf(h));
}
/* 子计划的展示顺序：有时间的按时间排前面，没时间的排后面（"定时的事先做"）。
 * 抽成公共函数是因为卡片和详情要用**同一个顺序** —— 两边差别只在"取哪些"
 * （卡片只取今天有份的、详情取全部），顺序本身不该有两份实现。
 * 之前详情直接用 habitSubsOf 的原序，于是同一批步骤在卡片上按 7:10 / 22:40 排、
 * 点进详情变成 22:40 / 洗漱 / 7:10，用户会以为详情里的排序坏了。 */
function habitSubsSort(list) {
  return (Array.isArray(list) ? list.slice() : []).sort(function (a, b) {
    const ta = normHabitSubTime(a.time), tb = normHabitSubTime(b.time);
    if (ta && tb) return ta < tb ? -1 : ta > tb ? 1 : 0;
    if (ta) return -1;
    if (tb) return 1;
    return 0;
  });
}
function habitSubsDoneOn(h, ds, list) {
  const d = normHabitSubDate(ds);
  return (list || habitSubsOn(h, ds)).filter(function (s) {
    return normHabitSubDate(s.doneOn) === d;
  }).length;
}
/* 记录里的「计划子任务快照」上限：日志卡只画前几步，多了折成「等 N 步」 */
const PLAN_SUB_SNAPSHOT_MAX = 12;
const LOG_PLAN_SUB_SHOW_MAX = 6;
/* 专注记录 / 完成流水都存**快照**而非引用：计划日后改了子任务，历史日志不该被改写。
   ★ （快照口径：记录应该是快照，"今天下午几点几点只显示我那时完成了多少"）：
   cutoffMs 给定时按**子任务自己的完成时刻**过滤 —— 这一条记录只认「这条记录结束前
   已经勾掉的步骤」，之后才勾的在后面的记录里体现，绝不倒灌回前面那条。
   老数据没有 doneAt（10-18 之前勾的没法追溯），此时退回 !!done，不做假判断。 */
function snapshotPlanSubs(todo, cutoffMs) {
  if (!todo || !Array.isArray(todo.subs) || !todo.subs.length) return null;
  const hasCut = typeof cutoffMs === 'number' && isFinite(cutoffMs) && cutoffMs > 0;
  return todo.subs.slice(0, PLAN_SUB_SNAPSHOT_MAX).map(function (s) {
    let d = !!(s && s.done);
    if (hasCut && d) {
      const at = s && Number(s.doneAt);
      if (at > 0 && at > cutoffMs) d = false;
    }
    return { t: String((s && s.title) || ''), d: d };
  });
}
/* 快照 → 一行紧凑文本，如「3/5 步 · 背单词 · 写卷子 …」；无快照返回 '' */
function planSubsSummaryText(subs, max) {
  if (!Array.isArray(subs) || !subs.length) return '';
  const cap = max || LOG_PLAN_SUB_SHOW_MAX;
  let done = 0;
  subs.forEach(function (s) { if (s && s.d) done++; });
  const titles = subs.slice(0, cap).map(function (s) {
    return (s && s.t ? s.t : '未命名');
  });
  let txt = done + '/' + subs.length + ' 步 · ' + titles.join(' · ');
  if (subs.length > cap) txt += ' 等 ' + subs.length + ' 步';
  return txt;
}
