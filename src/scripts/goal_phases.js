// @layer: L0
/* ============================================================================
 * goal_phases.js —— 训练阶段的纯函数层（派生 / 状态机 / 排期适配 / plan 求和 / 导入校验）
 *
 * 为什么单独一个文件：阶段派生量与 plan 进度公式要在卡片、详情、导入、同步
 *   六处得出同一个数；各拼一份必然分叉。这里只放不碰 DOM / 存储的纯函数，
 *   Node 可直测（tools/check_life_phases.js）。
 * 日期与重复规则一律调 00_pure_core（isoWeekday/addDaysStr/daysBetweenStr/
 *   isDateStrOk/normTodoRepeat/todoRepeatMatchesNorm），不写第二份。
 * 函数索引（TOC）：_phArr/_phDateOk/_phAdd/_phIsoW/_phNormWeekly/_phRestQuota/_phRestLeft/lifePhasePace/lifePhaseRestWeekdays/_phCapPct/_phLog/_phCountStatus（+32 更多）
 * ========================================================================== */
var PHASE_STATUS = ['draft', 'active', 'completed', 'closed'];
var PHASE_NAME_MAX = 40;
var PHASE_DOC_TASK_TYPES = ['text', 'write', 'focus', 'link'];
/* 内部兜底：单测只 require 本文件时取不到 00_pure_core 的同名函数；
   浏览器/正式构建里全局一定存在，走第一条路（与 goal_progress.js 同款宽容度）。 */
function _phArr(v) {
  return typeof asArray === 'function' ? asArray(v) : (Array.isArray(v) ? v : []);
}
function _phDateOk(ds) {
  if (typeof isDateStrOk === 'function') return isDateStrOk(ds);
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ds == null ? '' : ds));
  if (!m) return false;
  var mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1) return false;
  return d <= (typeof daysInMonth === 'function' ? daysInMonth(Number(m[1]), mo) : 31);
}
function _phAdd(ds, n) {
  if (typeof addDaysStr === 'function') return addDaysStr(ds, n);
  var t = Date.parse(String(ds || '') + 'T00:00:00Z');
  if (!isFinite(t)) return '';
  return new Date(t + (Number(n) || 0) * 86400000).toISOString().slice(0, 10);
}
function _phIsoW(ds) {
  if (typeof isoWeekday === 'function') return isoWeekday(ds);
  var t = Date.parse(String(ds || '') + 'T00:00:00Z');
  if (!isFinite(t)) return 0;
  var w = new Date(t).getUTCDay();
  return w === 0 ? 7 : w;
}
function _phNormWeekly(list) {
  if (typeof normTodoRepeat === 'function') {
    var rr = normTodoRepeat({ mode: 'weekly', weekdays: list });
    return rr && rr.weekdays ? rr.weekdays : [];
  }
  var out = [];
  (Array.isArray(list) ? list : []).forEach(function (v) {
    var n = parseInt(v, 10);
    if (n >= 1 && n <= 7 && out.indexOf(n) < 0) out.push(n);
  });
  return out.sort(function (a, b) { return a - b; });
}
/* 休息模型（2026-12 改）：不再按星期几固定休息。阶段有 totalDays 天内容 + graceDays 天休息额度；
   每天都可以练，哪天没完成，结算时自动把那天记成 rest 并扣 1 天额度。
   旧数据里的 restWeekdays 一律忽略并清空（lifePhaseHealAll 负责迁移）。 */
function _phRestQuota(p) {
  if (!p || typeof p !== 'object' || p.mode === 'weekly') return 0;
  return Math.min(365, Math.max(0, Math.round(Number(p.graceDays) || 0)));
}
function _phRestLeft(p) {
  return Math.max(0, _phRestQuota(p) - lifePhaseRestDays(p));
}
/* 阶段节奏（2026-12 加）：quota = 按休息额度（漏练抵扣、额度用完会停）；free = 不限时（哪天有空就练，打完内容才算完成） */
function lifePhasePace(p) {
  return (p && p.pace === 'free') ? 'free' : 'quota';
}
/* 兼容旧调用点：周休已废弃，恒为空数组 */
function lifePhaseRestWeekdays(p) { return []; }
/* 百分比收敛：先判是否真的满，再压到 99（顺序反了会把 99.5 舍成 100） */
function _phCapPct(raw) {
  if (!isFinite(raw)) return null;
  if (raw >= 100) return 100;
  return Math.min(99, Math.max(0, Math.round(raw)));
}
function _phLog(p) {
  return (p && p.log && typeof p.log === 'object' && !Array.isArray(p.log)) ? p.log : {};
}
function _phCountStatus(log, status) {
  var n = 0;
  Object.keys(log).forEach(function (k) { if (log[k] && log[k].status === status) n += 1; });
  return n;
}
function _phWeekdaysOf(p) {
  var rr = lifePhaseWeeklyRepeat(p);
  return rr ? rr.weekdays : [];
}
function _phCloneTask(t) {
  var s = t && typeof t === 'object' ? t : {};
  return { id: String(s.id == null ? '' : s.id),
    type: PHASE_DOC_TASK_TYPES.indexOf(s.type) >= 0 ? s.type : 'text',
    title: String(s.title == null ? '' : s.title), text: String(s.text == null ? '' : s.text),
    prompt: String(s.prompt == null ? '' : s.prompt), minutes: Number(s.minutes) || 0,
    url: String(s.url == null ? '' : s.url), required: s.required === undefined ? true : !!s.required };
}
function _phCloneDays(days) {
  return (Array.isArray(days) ? days : []).map(function (d, i) {
    var s = d && typeof d === 'object' ? d : {};
    return { day: i + 1, title: String(s.title == null ? '' : s.title),
      tasks: (Array.isArray(s.tasks) ? s.tasks : []).map(_phCloneTask) };
  });
}
/* ===== 表读取与派生量（doneDays/currentDayNo/exhausted 不存，全部现算） ===== */
function lifePhasesAll() {
  var d = null;
  try { if (typeof appData !== 'undefined' && appData) d = appData; } catch (e) { d = null; }
  return (d && Array.isArray(d.lifePhases)) ? d.lifePhases : [];
}
function lifePhasesOf(goalId, phases) {
  var list = _phArr((phases === undefined || phases === null) ? lifePhasesAll() : phases);
  var want = String(goalId == null ? '' : goalId);
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var p = list[i];
    if (!p || typeof p !== 'object' || Array.isArray(p)) continue;
    if (String(p.goalId == null ? '' : p.goalId) !== want) continue;
    out.push(p);
  }
  return out.sort(function (a, b) { return (Number(a.no) || 0) - (Number(b.no) || 0); });
}
function lifePhaseDoneDays(p) { return _phCountStatus(_phLog(p), 'done'); }
function lifePhaseRestDays(p) { return _phCountStatus(_phLog(p), 'rest'); }
function lifePhaseCurrentDayNo(p) {
  var total = Math.max(0, Number(p && p.totalDays) || 0);
  return Math.min(total, lifePhaseDoneDays(p) + 1);
}
function lifePhaseExhausted(p) {
  if (!p || p.mode === 'weekly') return false;
  var total = Number(p.totalDays) || 0;
  return total > 0 && lifePhaseDoneDays(p) >= total;
}
/* 适配点：阶段 → normTodoRepeat 认的 weekly 规则；非 weekly / 没选星期 → null */
function lifePhaseWeeklyRepeat(p) {
  if (!p || typeof p !== 'object' || p.mode !== 'weekly') return null;
  var raw = Array.isArray(p.weekdays) ? p.weekdays
    : (p.schedule && Array.isArray(p.schedule.weekdays) ? p.schedule.weekdays : []);
  var wd = _phNormWeekly(raw);
  return wd.length ? { mode: 'weekly', weekdays: wd } : null;
}
/* 某天在这个阶段里是「第几天」还是休息日 */
function lifePhaseSlotOn(p, dateKey) {
  if (!p || typeof p !== 'object' || !_phDateOk(dateKey)) return { kind: 'off' };
  var entry = _phLog(p)[dateKey];
  if (entry && entry.day) return { kind: 'day', dayNo: Number(entry.day) || 1 };
  if (p.mode === 'weekly') {
    var rr = lifePhaseWeeklyRepeat(p);
    if (!rr) return { kind: 'off' };
    var hit = typeof todoRepeatMatchesNorm === 'function'
      ? todoRepeatMatchesNorm(rr, dateKey) : rr.weekdays.indexOf(_phIsoW(dateKey)) >= 0;
    if (!hit) return { kind: 'off' };
    var idx = rr.weekdays.indexOf(_phIsoW(dateKey));
    var sets = Math.max(1, (Array.isArray(p.days) && p.days.length) || Number(p.totalDays) || 1);
    return { kind: 'day', dayNo: (idx % sets) + 1 };
  }
  if (p.status && p.status !== 'active') return { kind: 'off' };
  /* 每天都可以练：第几天 = 已完成天数 + 1（漏掉的日子会在结算里记 rest，不占天数） */
  var total = Math.max(1, Number(p.totalDays) || 1);
  var done = lifePhaseDoneDays(p);
  return done >= total ? { kind: 'off' } : { kind: 'day', dayNo: Math.min(total, done + 1) };
}
/* 整段（含两端）命中天数；循环上限 4000 天（≈11 年），绝不空转 */
function lifePhaseExpectedHits(weekdays, startKey, endKey) {
  var ws = _phNormWeekly(weekdays);
  if (!ws.length) return 0;
  var s = String(startKey == null ? '' : startKey);
  var e = String(endKey == null ? '' : endKey);
  if (!_phDateOk(s) || !_phDateOk(e) || e < s) return 0;
  var n = 0, d = s, guard = 0;
  while (d && d <= e && guard < 4000) {
    if (ws.indexOf(_phIsoW(d)) >= 0) n += 1;
    d = _phAdd(d, 1);
    guard += 1;
  }
  return n;
}
/* 目标区间 [startDate 或 今天, targetDate]；someday 且没截止日 → null（没有分母） */
function lifeGoalWindow(goal, today) {
  if (!goal || typeof goal !== 'object') return null;
  var horizon = goal.horizon || 'year';
  var start = String(goal.startDate || today || '').slice(0, 10);
  if (!_phDateOk(start)) return null;
  var end = String(goal.targetDate || '').slice(0, 10);
  if (!end) {
    if (horizon === 'someday') return null;
    if (horizon === 'month') {
      var y = Number(start.slice(0, 4)), mo = Number(start.slice(5, 7));
      var last = typeof daysInMonth === 'function' ? daysInMonth(y, mo) : 31;
      end = start.slice(0, 7) + '-' + (last < 10 ? '0' : '') + last;
    } else end = start.slice(0, 4) + '-12-31';
  }
  return { start: start, end: end };
}
/* 单阶段对 plan 的贡献：draft 两边都不进；rest 只数 status==='done'，不进分母 */
function lifePhaseContribution(p, goal, ctx) {
  if (!p || typeof p !== 'object' || p.status === 'draft') return { done: 0, planned: 0 };
  var done = lifePhaseDoneDays(p);
  if (p.mode === 'weekly') {
    var win = lifeGoalWindow(goal, ctx && ctx.today);
    if (!win || !win.end) return { done: done, planned: 0 };
    var sd = String(p.startDate || '').slice(0, 10);
    var start = (sd && sd > win.start) ? sd : win.start;
    return { done: done, planned: lifePhaseExpectedHits(_phWeekdaysOf(p), start, win.end) };
  }
  return { done: done, planned: Math.max(0, Number(p.totalDays) || 0) };
}
/* plan 分子/分母唯一求和点：Σ 非 draft 的 done / planned，current = 当前 active 行 */
function lifePhasePlanSums(goal, phases, ctx) {
  var gid = goal && goal.id;
  var list = _phArr(phases).filter(function (p) {
    return p && typeof p === 'object' && p.goalId === gid && p.status !== 'draft';
  }).sort(function (a, b) { return (Number(a.no) || 0) - (Number(b.no) || 0); });
  var doneDays = 0, plannedDays = 0, current = null;
  var detail = list.map(function (p) {
    var c = lifePhaseContribution(p, goal, ctx);
    doneDays += c.done;
    plannedDays += c.planned;
    var row = { id: p.id, no: p.no, status: p.status, mode: p.mode, done: c.done, planned: c.planned,
      pct: c.planned > 0 ? _phCapPct((c.done / c.planned) * 100) : null };
    if (p.status === 'active' && !current) current = row;
    return row;
  });
  return { doneDays: doneDays, plannedDays: plannedDays, detail: detail, current: current };
}
/* ===== 状态机（只判定不改数据） ===== */
function lifePhaseAllowedActions(p, goal, ctx) {
  if (!p) return [];
  if (!goal || (goal.status || 'active') !== 'active') return ['delete'];
  if (p.status === 'draft') return ['start', 'edit', 'delete'];
  if (p.status === 'active') {
    var acts = ['edit', 'next', 'close', 'clearContent', 'clearAll', 'delete'];
    if (lifePhaseExhausted(p)) acts.unshift('complete');
    return acts;
  }
  if (p.status === 'closed') return ['reopen', 'switch', 'edit', 'next', 'clearContent', 'delete'];
  if (p.status === 'completed') return ['switch', 'edit', 'next', 'clearContent', 'delete'];
  return [];
}
function lifePhaseCanAct(p, goal, action, ctx) {
  if (!p || !goal) return { ok: false, code: 'NO_PHASE', message: '找不到这个阶段' };
  if (PHASE_STATUS.indexOf(p.status) < 0) return { ok: false, code: 'BAD_STATUS', message: '阶段状态不认识' };
  if (action !== 'delete' && (goal.status || 'active') !== 'active') return { ok: false, code: 'GOAL_SETTLED', message: '这个目标已经了结了，先恢复它' };
  var hasActive = !!(ctx && ctx.activePhaseId && ctx.activePhaseId !== p.id);
  if (action === 'start') {
    if (p.status !== 'draft') return { ok: false, code: 'NOT_DRAFT', message: '只有草稿阶段可以直接开始' };
    if (hasActive) return { ok: false, code: 'HAS_ACTIVE', message: '这个目标里已经有一个进行中的阶段，先把它结束' };
    return { ok: true };
  }
  if (action === 'complete') {
    if (p.status !== 'active') return { ok: false, code: 'NOT_ACTIVE', message: '只有进行中的阶段才能标为完成' };
    if (!lifePhaseExhausted(p)) return { ok: false, code: 'NOT_EXHAUSTED', message: '还没走完全部天数。想提前收尾请用「先停在这里」' };
    return { ok: true };
  }
  if (action === 'close') {
    return p.status === 'active' ? { ok: true } : { ok: false, code: 'NOT_ACTIVE', message: '只有进行中的阶段才能结束' };
  }
  if (action === 'reopen') {
    if (p.status !== 'closed') return { ok: false, code: 'NOT_CLOSED', message: '只有停下来的阶段才能继续' };
    if (hasActive) return { ok: false, code: 'HAS_ACTIVE', message: '这个目标里已经有一个进行中的阶段，先把它结束' };
    return { ok: true };
  }
  if (action === 'switch') {
    if (p.status === 'active') return { ok: false, code: 'ALREADY_ACTIVE', message: '这个阶段已经在进行了' };
    return { ok: true };
  }
  if (action === 'next') {
    if (p.status === 'draft') return { ok: false, code: 'DRAFT_OPEN', message: '先把草稿阶段开始或删掉，再开下一阶段' };
    if ((goal.status || 'active') !== 'active') return { ok: false, code: 'GOAL_SETTLED', message: '这个目标已经了结了，先恢复它' };
    return { ok: true };
  }
  if (lifePhaseAllowedActions(p, goal, ctx).indexOf(action) < 0) return { ok: false, code: 'NOT_ALLOWED', message: '当前状态做不了这个动作' };
  return { ok: true };
}
/* 改天数只出 patch（totalDays + days），**永不返回 status** —— 不留「缩天数即完成」的口 */
function lifePhaseResizeDays(p, newTotal) {
  if (!p) return { ok: false, code: 'NO_PHASE', message: '找不到这个阶段' };
  var n = Number(newTotal);
  if (!Number.isInteger(n) || n < 1) return { ok: false, code: 'BAD_TOTAL', message: '天数要是 1 到 365 之间的整数' };
  if (n > 365) return { ok: false, code: 'TOTAL_TOO_LARGE', message: '天数最多 365 天，超过就拆成两个阶段' };
  var cur = Math.max(0, Number(p.totalDays) || (Array.isArray(p.days) ? p.days.length : 0));
  var done = lifePhaseDoneDays(p);
  if (n < done) return { ok: false, code: 'DAYS_BELOW_DONE', message: '已打卡 ' + done + ' 天，天数不能小于 ' + done + '；想提前收尾请用「结束本阶段」' };
  var days = _phCloneDays(p.days);
  if (n < cur) {
    var log = _phLog(p);
    var hasLog = Object.keys(log).some(function (date) {
      var e = log[date];
      return e && e.status === 'done' && Number(e.day) > n;
    });
    if (hasLog) return { ok: false, code: 'DAYS_HAVE_LOG', message: '第 ' + n + ' 天之后已经有打卡记录，先清空那几天再缩天数' };
    while (days.length > n) days.pop();
  } else if (n > cur) {
    while (days.length < n) days.push({ day: days.length + 1, title: '', tasks: [] });
  }
  return { ok: true, patch: { totalDays: n, days: days } };
}
/* ===== 跨天结算 / 下一阶段 / 清空 ===== */
/* 这一天有没有训练内容：没标题、也没任务 = 空白日（建骨架时还没填的日子）。
   空白日跨天自动算完成，不扣休息额度、不算漏练 —— 今天没内容就不用打卡，第二天自动跨到下一天。 */
function _phDayBlank(day) {
  if (!day || typeof day !== 'object') return false;
  if (String(day.title == null ? '' : day.title).trim()) return false;
  var tasks = Array.isArray(day.tasks) ? day.tasks : [];
  for (var i = 0; i < tasks.length; i++) if (tasks[i]) return false;
  return true;
}
/* 纯函数不改入参；lastSettledDate 是幂等游标（同一天重跑不重复记 rest/failed/auto）；
   循环上限 800 天：几个月没开 App 也不能空转到卡页面。
   规则：
     · 空白内容日（没标题没任务）→ 跨天自动记 done，跨到下一天（不扣休息额度）
     · 有内容但没打卡 → quota 用休息额度抵（rest），额度用完判停（failed）；free 不记也不停
     · 自动走完最后一天 / 内容已全部走完仍挂 active → 自动标 completed
   返回事件类型：auto（空白日自动完成）/ complete（阶段自动完成）/ rest / failed。 */
function lifePhaseSettlePlan(p, todayKeyStr) {
  if (!p || p.status !== 'active' || p.mode === 'weekly') return { events: [], patch: {} };
  if (!p.startDate || !todayKeyStr) return { events: [], patch: {} };
  if (lifePhaseExhausted(p)) {
    return { events: [{ type: 'complete', date: todayKeyStr }],
      patch: { status: 'completed', closedReason: null, endedAt: todayKeyStr } };
  }
  var isFree = lifePhasePace(p) === 'free';
  var startCursor = p.lastSettledDate || _phAdd(p.startDate, -1);
  var d = _phAdd(startCursor, 1);
  var cursor = startCursor;
  var log = Object.assign({}, _phLog(p));
  var events = [];
  var restLeft = Math.max(0, Number(p.graceDays) || 0) - lifePhaseRestDays(p);
  var patch = {};
  var guard = 0;
  var days = Array.isArray(p.days) ? p.days : [];
  var total = Math.max(0, Math.round(Number(p.totalDays) || 0)) || days.length;
  var doneN = 0;
  Object.keys(log).forEach(function (k) { if (log[k] && log[k].status === 'done') doneN += 1; });
  while (d && d < todayKeyStr && guard < 800) {
    var e = log[d];
    if (e && e.status === 'done') { cursor = d; d = _phAdd(d, 1); guard += 1; continue; }
    /* 空白日：今天没内容 → 过了这天自动算完成，跨到下一天 */
    var dayNo = doneN + 1;
    if (dayNo <= total && _phDayBlank(days[dayNo - 1])) {
      log[d] = { day: dayNo, checks: {}, answers: {}, doneAt: 0, status: 'done' };
      doneN = dayNo;
      events.push({ type: 'auto', date: d, day: dayNo });
      cursor = d;
      if (doneN >= total) {
        patch.status = 'completed'; patch.closedReason = null; patch.endedAt = d;
        events.push({ type: 'complete', date: d });
        break;
      }
      d = _phAdd(d, 1); guard += 1;
      continue;
    }
    if (isFree) { cursor = d; d = _phAdd(d, 1); guard += 1; continue; }
    if (restLeft > 0) {
      restLeft -= 1;
      log[d] = { day: null, checks: {}, answers: {}, doneAt: 0, status: 'rest' };
      events.push({ type: 'rest', date: d });
      cursor = d; d = _phAdd(d, 1); guard += 1;
      continue;
    }
    events.push({ type: 'failed', date: d });
    patch.status = 'closed'; patch.closedReason = 'failed'; patch.endedAt = d;
    cursor = d;
    break;
  }
  if (!events.length) return { events: [], patch: {} };
  patch.log = log;
  patch.lastSettledDate = cursor;
  return { events: events, patch: patch };
}
/* 每日结算入口（checkNewDay 调；Node 可直测）：只处理 active 的 sequence 阶段；
   free（不限时）阶段只做空白日自动完成/收尾，不记休息、不判停；返回本次真的动了数据的阶段概要。 */
function lifePhaseSettleAll(d, today) {
  var box = d || (typeof appData !== 'undefined' ? appData : null);
  if (!box || !Array.isArray(box.lifePhases)) return [];
  var todayKey = String(today || '').slice(0, 10);
  if (!_phDateOk(todayKey)) return [];
  var changed = [];
  box.lifePhases.forEach(function (p) {
    if (!p || typeof p !== 'object' || p.status !== 'active' || p.mode === 'weekly') return;
    var res = lifePhaseSettlePlan(p, todayKey);
    if (!res || !res.events || !res.events.length) return;
    if (res.patch.log) p.log = res.patch.log;
    if (res.patch.lastSettledDate !== undefined) p.lastSettledDate = res.patch.lastSettledDate;
    if (res.patch.status) p.status = res.patch.status;
    if (res.patch.closedReason !== undefined) p.closedReason = res.patch.closedReason;
    if (res.patch.endedAt !== undefined) p.endedAt = res.patch.endedAt;
    changed.push({ id: p.id, goalId: p.goalId, name: p.name, status: p.status, closedReason: p.closedReason, events: res.events });
  });
  return changed;
}
/* 切换训练阶段（纯函数）：让 target 成为唯一 active，原来 active 的那个暂停（closed）或走完（completed）。
   - target 已完成 / 已走完，或 opts.restart → 复训：清空 log，从第 1 天重来
   - target 是停下来的（closed / failed）→ 接着原进度继续，不追溯停下来的那段日期
   返回 null = 找不到，或本来就在进行中且没要求 restart */
function lifePhaseSwitchPlan(phases, targetId, today, opts) {
  var list = _phArr(phases);
  var target = null, active = null;
  for (var i = 0; i < list.length; i++) {
    var p = list[i];
    if (p && typeof p === 'object' && String(p.id) === String(targetId)) target = p;
  }
  if (!target) return null;
  var force = !!(opts && opts.restart);
  if (target.status === 'active' && !force) return null;
  for (var j = 0; j < list.length; j++) {
    var q = list[j];
    if (q && typeof q === 'object' && q.goalId === target.goalId && q.status === 'active' && q.id !== target.id) { active = q; break; }
  }
  var restart = force || target.status === 'completed' || lifePhaseExhausted(target);
  var day = String(today || '').slice(0, 10);
  var patchTarget = { id: target.id, status: 'active', closedReason: null, endedAt: null };
  if (restart) {
    patchTarget.log = {};
    patchTarget.startDate = _phDateOk(day) ? day : (target.startDate || null);
    patchTarget.lastSettledDate = _phDateOk(day) ? _phAdd(day, -1) : (target.lastSettledDate || null);
  } else {
    if (!target.startDate && _phDateOk(day)) patchTarget.startDate = day;
    patchTarget.lastSettledDate = _phDateOk(day) ? _phAdd(day, -1) : (target.lastSettledDate || null);
  }
  var patchOld = null;
  if (active) {
    var ex = lifePhaseExhausted(active);
    patchOld = { id: active.id, status: ex ? 'completed' : 'closed',
      closedReason: ex ? null : 'stopped', endedAt: _phDateOk(day) ? day : null };
  }
  return { targetId: target.id, restart: restart, patchTarget: patchTarget, patchOld: patchOld };
}
/* 下一阶段开始前给用户看的那句「进度怎么变」 */
function _phNextFormula(goal, oldActive, before, after, unit, today) {
  var _isPlan = goal && ((typeof TFGoal !== 'undefined' && TFGoal.lifeGoalHasSource) ? TFGoal.lifeGoalHasSource(goal, 'plan') : goal.progressSource === 'plan');
  if (!_isPlan) return { text: '你的进度由数值 / 里程碑 / 手动 / 打卡决定，不受阶段影响', before: null, after: null };
  if (!after.plannedDays) return { text: '这个阶段还进不了主进度：按周循环要先给目标写截止日期', before: null, after: null };
  var beforePct = before.plannedDays > 0 ? _phCapPct((before.doneDays / before.plannedDays) * 100) : null;
  var afterPct = _phCapPct((after.doneDays / after.plannedDays) * 100);
  var keep = '';
  if (oldActive) {
    var oldc = lifePhaseContribution(oldActive, goal, { today: today });
    keep = '（' + (oldActive.name || '上一阶段') + ' 的 ' + oldc.planned + ' ' + unit + '仍计入）';
  }
  return { text: '开始后主进度：累计 ' + after.doneDays + '/' + after.plannedDays + ' ' + unit + ' = ' + afterPct + '%' + keep, before: beforePct, after: afterPct };
}
/* 新开 active 阶段；旧 active 转 closed/stopped（走完才 completed）；
   副本/导入只取内容骨架（days / weekdays），不带 log / 状态 */
function lifePhaseNextPlan(goal, phases, input) {
  var opt = input || {};
  var today = opt.today || '';
  var all = _phArr(phases);
  var list = all.filter(function (p) { return p && typeof p === 'object' && p.goalId === (goal && goal.id); });
  var oldActive = null;
  for (var i = 0; i < list.length; i++) if (list[i].status === 'active') { oldActive = list[i]; break; }
  var maxNo = 0;
  list.forEach(function (p) { maxNo = Math.max(maxNo, Number(p.no) || 0); });
  var sourcePhase = null;
  if (opt.fromPhaseId) {
    for (var j = 0; j < list.length; j++) if (list[j].id === opt.fromPhaseId) { sourcePhase = list[j]; break; }
  } else if (oldActive) sourcePhase = oldActive;
  else sourcePhase = list.slice().sort(function (a, b) { return (Number(b.no) || 0) - (Number(a.no) || 0); })[0] || null;
  var source = opt.source || 'blank';
  var mode = opt.mode === 'weekly' ? 'weekly' : 'sequence';
  var weekdays = [];
  var days = [];
  var pace = (opt.pace === 'free' || opt.pace === 'quota')
    ? opt.pace : ((source === 'copy' && sourcePhase) ? lifePhasePace(sourcePhase) : 'quota');
  if (source === 'copy' && sourcePhase) {
    /* 复制阶段一律落到按天：按周循环已从界面移除，老阶段只读保留 */
    days = _phCloneDays(sourcePhase.days);
  } else if (source === 'import' && Array.isArray(opt.days)) {
    weekdays = _phNormWeekly(opt.weekdays);
    days = _phCloneDays(opt.days);
  }
  if (!days.length) {
    /* totalDays 就是内容/训练天数（休息额度走 graceDays，漏练自动抵扣，不预扣天数） */
    var total = Math.min(365, Math.max(1, Math.round(Number(opt.totalDays) || 30)));
    for (var k = 1; k <= total; k++) days.push({ day: k, title: '', tasks: [] });
  }
  var phase = {
    id: opt.id || '', uid: opt.uid || '', goalId: goal && goal.id, no: maxNo + 1,
    name: opt.name || ('阶段 ' + (maxNo + 1)), mode: mode, totalDays: days.length,
    graceDays: mode === 'weekly' ? 0 : Math.min(365, Math.max(0, Math.round(Number(opt.graceDays) || 0))),
    weekdays: mode === 'weekly' ? weekdays : [], restWeekdays: [], pace: mode === 'weekly' ? 'quota' : pace,
    days: days, status: 'active', closedReason: null,
    startDate: today || null, endedAt: null, lastSettledDate: today ? _phAdd(today, -1) : null,
    log: {}, createdAt: 0, updatedAt: 0
  };
  var exhausted = oldActive ? lifePhaseExhausted(oldActive) : false;
  var patchOld = oldActive ? { id: oldActive.id, status: exhausted ? 'completed' : 'closed',
    closedReason: exhausted ? null : 'stopped', endedAt: today || null } : null;
  var before = lifePhasePlanSums(goal, all, { today: today });
  var projected = all.map(function (p) {
    return (patchOld && p.id === patchOld.id) ? Object.assign({}, p, patchOld) : p;
  }).concat([phase]);
  var after = lifePhasePlanSums(goal, projected, { today: today });
  var unit = projected.some(function (p) { return p && p.mode === 'weekly' && p.status !== 'draft'; }) ? '个计划项' : '天';
  return { phase: phase, patchOld: patchOld, formula: _phNextFormula(goal, oldActive, before, after, unit, today) };
}
/* 清空内容：默认只留空骨架，resetProgress 才连 log 一起清；clearedDone 给撤销提示用 */
function lifePhaseClearPlan(p, opts) {
  if (!p) return { patch: {}, summary: { days: 0, clearedDone: 0 } };
  var reset = !!(opts && opts.resetProgress);
  var src = Array.isArray(p.days) ? p.days : []; var count = Math.max(src.length, Math.max(0, Number(p.totalDays) || 0));
  var days = [];
  for (var i = 0; i < count; i++) days.push({ day: i + 1, title: '', tasks: [] });
  var patch = { days: days };
  if (reset) {
    patch.log = {};
    patch.lastSettledDate = (opts && opts.today) ? _phAdd(opts.today, -1) : (p.lastSettledDate || null);
  }
  return { patch: patch, summary: { days: days.length, clearedDone: lifePhaseDoneDays(p) } };
}
/* 批量添加任务：标题模板里的 # 按天替换成编号（start 起、每天 step、共 count 条） */
function lifePhaseBatchTitles(tpl, start, step, count) {
  var raw = String(tpl == null ? '' : tpl);
  var s = Math.round(Number(start) || 0);
  var st = Math.round(Number(step) || 0);
  var n = Math.max(0, Math.round(Number(count) || 0));
  var out = [];
  for (var i = 0; i < n; i++) out.push(raw.replace(/#/g, String(s + st * i)));
  return out;
}
/* 一次删掉若干天（0 基下标）：留下的天重新编号，log 里落在被删天的记录一起清掉、
   其余记录的 day 跟着前移 —— 不跟着移会出现「第 5 天打完了，可第 5 天已经是另一课」。 */
function lifePhaseRemoveDays(p, indexes) {
  var days = Array.isArray(p && p.days) ? p.days : [];
  var kill = {};
  (Array.isArray(indexes) ? indexes : []).forEach(function (i) {
    var n = Math.round(Number(i));
    if (n >= 0 && n < days.length) kill[n] = true;
  });
  var kept = [];
  var map = {};
  days.forEach(function (d, i) {
    if (kill[i]) return;
    map[i + 1] = kept.length + 1;
    kept.push(d);
  });
  var oldLog = (p && p.log && typeof p.log === 'object') ? p.log : {};
  var log = {};
  Object.keys(oldLog).forEach(function (k) {
    var e = oldLog[k];
    if (!e || typeof e !== 'object') return;
    var dn = Number(e.day) || 0;
    if (dn > 0 && kill[dn - 1]) return;
    var ne = JSON.parse(JSON.stringify(e));
    if (dn > 0 && map[dn]) ne.day = map[dn];
    log[k] = ne;
  });
  kept.forEach(function (d, i) { if (d && typeof d === 'object') d.day = i + 1; });
  return { days: kept, log: log, totalDays: kept.length, removed: days.length - kept.length };
}
/* 卡面与表单共用的那句算式（plan 段，禁止两处各拼一份） */
function lifePhaseProgressText(goal, phases, ctx) {
  if (!goal || typeof goal !== 'object') return '';
  var list = (phases === undefined || phases === null) ? lifePhasesAll() : phases;
  var sums = lifePhasePlanSums(goal, list, ctx);
  if (!sums.plannedDays) return '还没有算进度的阶段（草稿不计入）';
  var unit = sums.detail.some(function (d) { return d.mode === 'weekly'; }) ? '个计划项' : '天';
  var pct = _phCapPct((sums.doneDays / sums.plannedDays) * 100);
  return '累计 ' + sums.doneDays + '/' + sums.plannedDays + ' ' + unit + (pct === null ? '' : ' · ' + pct + '%');
}
/* 可打卡对象 → {done, planned}：给导入换口径与「这一阶段打了几个卡」用 */
function lifePhaseHabitAdapter(p) {
  if (!p || typeof p !== 'object') return { done: 0, planned: 0 };
  var done = lifePhaseDoneDays(p);
  if (p.mode === 'weekly') {
    var end = String(p.endDate || p.endedAt || p.startDate || '').slice(0, 10);
    return { done: done, planned: lifePhaseExpectedHits(_phWeekdaysOf(p), String(p.startDate || '').slice(0, 10), end) };
  }
  return { done: done, planned: Math.max(0, Number(p.totalDays) || 0) };
}
/* 展示名：缺 name 给「阶段 N」，超长按 PHASE_NAME_MAX 截断 */
function lifePhaseTitle(p, idx) {
  var name = (p && typeof p === 'object' && typeof p.name === 'string') ? p.name.trim() : '';
  if (name) return name.length > PHASE_NAME_MAX ? name.slice(0, PHASE_NAME_MAX) : name;
  return '阶段 ' + (Number(p && p.no) || Number(idx) || 1);
}
/* ===== 迁移归一 lifePhaseHealAll（幂等：只做加法与纠正，第二遍 fixed 必为空） =====
 * 1) 形状：lifePhases 不是数组 → asArray（含二次编码的 JSON 字符串）
 * 2) 字段：补 id/uid/goalId/name/no/mode/weekdays/graceDays/days/log/时间戳
 * 3) 孤儿：goalId 不在 lifeGoals 里 → 标 orphan:1，不删
 * 4) 多 active：同 goalId 只留 no 最大的，其余 closed/stopped
 * 5) progressSource==='plan' 且 0 非 draft 阶段：不改数据（measured:false 如实） */
function lifePhaseHealAll(d) {
  var fixed = [];
  if (!d || typeof d !== 'object') return { fixed: fixed };
  try {
    var raw = d.lifePhases;
    if (!Array.isArray(raw)) {
      var src = raw;
      if (typeof raw === 'string') { try { src = JSON.parse(raw); } catch (e) { src = null; } }
      var conv = typeof asArray === 'function' ? asArray(src) : (Array.isArray(src) ? src : []);
      d.lifePhases = Array.isArray(conv) ? conv : [];
      fixed.push('lifePhases');
    }
    var list = d.lifePhases;
    var goals = Array.isArray(d.lifeGoals) ? d.lifeGoals : null;
    var known = {};
    if (goals) goals.forEach(function (g) { if (g && g.id != null) known[String(g.id)] = 1; });
    var i, j;
    for (i = 0; i < list.length; i++) {
      var p = list[i];
      if (!p || typeof p !== 'object' || Array.isArray(p)) continue;
      var tag = 'phases[' + i + ']';
      if (!p.id) { p.id = 'p' + (i + 1); fixed.push(tag + '.id'); }
      if (!p.uid) { p.uid = 'ph_' + String(p.id); fixed.push(tag + '.uid'); }
      if (typeof p.goalId !== 'string') { p.goalId = String(p.goalId == null ? '' : p.goalId); fixed.push(tag + '.goalId'); }
      var no = Number(p.no);
      if (!isFinite(no) || no < 1 || Math.floor(no) !== no) { p.no = i + 1; fixed.push(tag + '.no'); }
      if (typeof p.name !== 'string' || !p.name.trim()) { p.name = '阶段 ' + p.no; fixed.push(tag + '.name'); }
      if (p.name.length > PHASE_NAME_MAX) { p.name = p.name.slice(0, PHASE_NAME_MAX); fixed.push(tag + '.name'); }
      var mode = p.mode === 'weekly' ? 'weekly' : 'sequence';
      if (p.mode !== mode) { p.mode = mode; fixed.push(tag + '.mode'); }
      var wdRaw = Array.isArray(p.weekdays) ? p.weekdays
        : (p.schedule && Array.isArray(p.schedule.weekdays) ? p.schedule.weekdays : []);
      var wantWd = mode === 'weekly' ? _phNormWeekly(wdRaw) : [];
      if (JSON.stringify(p.weekdays) !== JSON.stringify(wantWd)) { p.weekdays = wantWd; fixed.push(tag + '.weekdays'); }
      /* 周休（restWeekdays）已废弃：统一清空，休息额度只认 graceDays */
      if (!Array.isArray(p.restWeekdays) || p.restWeekdays.length) {
        p.restWeekdays = [];
        fixed.push(tag + '.restWeekdays');
      }
      /* 旧数据没有 pace：旧逻辑没真的按天结算失败过，默认「不限时」迁移，行为不变；
         想要挑战周期去阶段设置里切回「按休息额度」 */
      if (p.pace !== 'free' && p.pace !== 'quota') { p.pace = 'free'; fixed.push(tag + '.pace'); }
      var gd = Number(p.graceDays);
      if (!isFinite(gd)) gd = 0;
      gd = Math.min(365, Math.max(0, Math.round(gd)));
      if (mode === 'weekly') gd = 0;
      if (p.graceDays !== gd) { p.graceDays = gd; fixed.push(tag + '.graceDays'); }
      var totalIn = Number(p.totalDays);
      if (!isFinite(totalIn) || totalIn < 0) totalIn = 0;
      if (!Array.isArray(p.days)) {
        p.days = [];
        for (j = 0; j < Math.max(1, Math.round(totalIn)); j++) p.days.push({ day: j + 1, title: '', tasks: [] });
        fixed.push(tag + '.days');
      }
      var days = p.days;
      for (j = 0; j < days.length; j++) {
        var dd = days[j];
        if (!dd || typeof dd !== 'object' || Array.isArray(dd)) {
          days[j] = { day: j + 1, title: '', tasks: [] };
          fixed.push(tag + '.days[' + j + ']');
          continue;
        }
        if (dd.day !== j + 1) { dd.day = j + 1; fixed.push(tag + '.days[' + j + '].day'); }
        if (typeof dd.title !== 'string') { dd.title = String(dd.title == null ? '' : dd.title); fixed.push(tag + '.days[' + j + '].title'); }
        if (!Array.isArray(dd.tasks)) { dd.tasks = []; fixed.push(tag + '.days[' + j + '].tasks'); }
      }
      if (!days.length) { days.push({ day: 1, title: '', tasks: [] }); fixed.push(tag + '.days'); }
      if (p.totalDays !== days.length) { p.totalDays = days.length; fixed.push(tag + '.totalDays'); }
      if (!p.log || typeof p.log !== 'object' || Array.isArray(p.log)) { p.log = {}; fixed.push(tag + '.log'); }
      Object.keys(p.log).forEach(function (key) {
        if (!_phDateOk(key)) { delete p.log[key]; fixed.push(tag + '.log[' + key + ']'); }
      });
      if (PHASE_STATUS.indexOf(p.status) < 0) { p.status = 'closed'; fixed.push(tag + '.status'); }
      var reasons = ['stopped', 'ended', 'failed'];
      if (p.closedReason !== null && reasons.indexOf(p.closedReason) < 0) {
        p.closedReason = p.status === 'closed' ? 'stopped' : null;
        fixed.push(tag + '.closedReason');
      }
      if (p.status === 'draft') {
        if (p.startDate !== null) { p.startDate = null; fixed.push(tag + '.startDate'); }
        if (Object.keys(_phLog(p)).length) { p.log = {}; fixed.push(tag + '.log'); }
      } else if (typeof p.startDate !== 'string') {
        p.startDate = String(p.startDate == null ? '' : p.startDate);
        fixed.push(tag + '.startDate');
      }
      if (p.endedAt === undefined) { p.endedAt = null; fixed.push(tag + '.endedAt'); }
      if (p.lastSettledDate === undefined) { p.lastSettledDate = null; fixed.push(tag + '.lastSettledDate'); }
      if (typeof p.createdAt !== 'number' || !isFinite(p.createdAt)) { p.createdAt = 0; fixed.push(tag + '.createdAt'); }
      if (typeof p.updatedAt !== 'number' || !isFinite(p.updatedAt)) { p.updatedAt = 0; fixed.push(tag + '.updatedAt'); }
      if (goals) {
        if (!known[String(p.goalId)]) {
          if (p.orphan !== 1) { p.orphan = 1; fixed.push(tag + '.orphan'); }
        } else if (p.orphan !== undefined) { delete p.orphan; fixed.push(tag + '.orphan'); }
      }
    }
    /* 同一目标多个 active：保留 no 最大的那个，其余降级 */
    var act = {};
    for (i = 0; i < list.length; i++) {
      var q = list[i];
      if (!q || typeof q !== 'object' || q.status !== 'active') continue;
      var gk = String(q.goalId == null ? '' : q.goalId);
      var prev = act[gk];
      if (!prev) { act[gk] = q; continue; }
      var demote = (Number(q.no) || 0) > (Number(prev.no) || 0) ? prev : q;
      if (demote === prev) act[gk] = q;
      demote.status = 'closed';
      demote.closedReason = 'stopped';
      fixed.push('active:' + String(demote.id));
    }
  } catch (e) {
    if (!Array.isArray(d.lifePhases)) d.lifePhases = [];
    fixed.push('heal:error');
  }
  return { fixed: fixed };
}
/* 训练押金档位（开押时快照）：总跨度=练+休（不限时=总天数）；≥30 天且训练日≥21 返 150，其余 105；失败/放弃退 50
   （30 天整也算挑战档：建「30 天 · 休 7 天」时存 totalDays=23 + graceDays=7，跨度 30 → 150） */
function lifePhaseDepositPlan(p) {
  var totalDays = Math.max(1, Number(p && p.totalDays) || 1);
  var graceDays = Math.max(0, Number(p && p.graceDays) || 0);
  var isFree = lifePhasePace(p) === 'free';
  var spanDays = isFree ? totalDays : (totalDays + graceDays);
  return { fee: 100, refund: 50, reward: (spanDays >= 30 && totalDays >= 21) ? 150 : 105,
    spanDays: spanDays, trainDays: totalDays, needDays: totalDays };
}
/* 双通道导出：浏览器 window.TFPhase，Node 单测 require（同 goal_progress.js） */
(function (g) {
  var api = {
    lifePhasesAll: lifePhasesAll, lifePhasesOf: lifePhasesOf, lifePhaseHealAll: lifePhaseHealAll,
    lifePhaseDoneDays: lifePhaseDoneDays, lifePhaseRestDays: lifePhaseRestDays,
    lifePhaseCurrentDayNo: lifePhaseCurrentDayNo, lifePhaseExhausted: lifePhaseExhausted,
    lifePhaseWeeklyRepeat: lifePhaseWeeklyRepeat, lifePhaseSlotOn: lifePhaseSlotOn,
    lifePhaseExpectedHits: lifePhaseExpectedHits, lifeGoalWindow: lifeGoalWindow,
    lifePhaseContribution: lifePhaseContribution, lifePhasePlanSums: lifePhasePlanSums,
    lifePhaseAllowedActions: lifePhaseAllowedActions, lifePhaseCanAct: lifePhaseCanAct,
    lifePhaseResizeDays: lifePhaseResizeDays, lifePhaseSettlePlan: lifePhaseSettlePlan,
    lifePhaseNextPlan: lifePhaseNextPlan, lifePhaseClearPlan: lifePhaseClearPlan,
    lifePhaseProgressText: lifePhaseProgressText, lifePhaseHabitAdapter: lifePhaseHabitAdapter,
    lifePhaseTitle: lifePhaseTitle,
    lifePhaseRestWeekdays: lifePhaseRestWeekdays,
    lifePhasePace: lifePhasePace, lifePhaseSettleAll: lifePhaseSettleAll, lifePhaseSwitchPlan: lifePhaseSwitchPlan,
    lifePhaseBatchTitles: lifePhaseBatchTitles, lifePhaseRemoveDays: lifePhaseRemoveDays, lifePhaseDepositPlan: lifePhaseDepositPlan,
    _docInternals: { taskTypes: PHASE_DOC_TASK_TYPES, nameMax: PHASE_NAME_MAX, normWeekly: _phNormWeekly }
  };
  if (typeof lifePhaseDocValidate === 'function') api.lifePhaseDocValidate = lifePhaseDocValidate;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  g.TFPhase = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
