// @layer: L0
/* ============================================================================
 * goal_phases.js —— 训练阶段的纯函数层（派生 / 状态机 / 排期适配 / plan 求和 / 导入校验）
 *
 * 为什么单独一个文件：阶段派生量与 plan 进度公式要在卡片、详情、导入、同步
 *   六处得出同一个数；各拼一份必然分叉。这里只放不碰 DOM / 存储的纯函数，
 *   Node 可直测（tools/check_life_phases.js）。
 * 日期与重复规则一律调 00_pure_core（isoWeekday/addDaysStr/daysBetweenStr/
 *   isDateStrOk/normTodoRepeat/todoRepeatMatchesNorm），不写第二份。
 * 函数索引（TOC）：_phArr/_phDateOk/_phAdd/_phIsoW/_phNormWeekly/_phCapPct/_phLog/_phCountStatus/_phWeekdaysOf/_phCloneTask/_phCloneDays/lifePhasesAll（+27 更多）
 * ========================================================================== */
var PHASE_STATUS = ['draft', 'active', 'completed', 'closed'];
var PHASE_NAME_MAX = 40;
var PHASE_DOC_TASK_TYPES = ['text', 'write', 'focus', 'link'];
var PHASE_DOC_SOURCES = ['milestone', 'measure', 'manual', 'habit', 'plan'];
var PHASE_DOC_MAX_ERRORS = 10;
var PHASE_DOC_MAX_PHASES = 20;
var PHASE_DOC_MAX_DAYS = 365;
var PHASE_DOC_MAX_TASKS = 2000;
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
  if (p.status === 'closed') return ['reopen', 'edit', 'next', 'clearContent', 'delete'];
  if (p.status === 'completed') return ['edit', 'next', 'clearContent', 'delete'];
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
/* 纯函数不改入参；lastSettledDate 是幂等游标（同一天重跑不重复记 rest/failed）；
   循环上限 800 天：几个月没开 App 也不能空转到卡页面。 */
function lifePhaseSettlePlan(p, todayKeyStr) {
  if (!p || p.status !== 'active' || p.mode === 'weekly') return { events: [], patch: {} };
  if (!p.startDate || !todayKeyStr) return { events: [], patch: {} };
  var startCursor = p.lastSettledDate || _phAdd(p.startDate, -1);
  var d = _phAdd(startCursor, 1);
  var cursor = startCursor;
  var log = Object.assign({}, _phLog(p));
  var events = [];
  var restLeft = Math.max(0, Number(p.graceDays) || 0) - lifePhaseRestDays(p);
  var patch = {};
  var guard = 0;
  while (d && d < todayKeyStr && guard < 800) {
    var e = log[d];
    if (e && e.status === 'done') { cursor = d; d = _phAdd(d, 1); guard += 1; continue; }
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
/* 下一阶段开始前给用户看的那句「进度怎么变」 */
function _phNextFormula(goal, oldActive, before, after, unit, today) {
  if (!goal || goal.progressSource !== 'plan') return { text: '你的进度由数值 / 里程碑 / 手动 / 打卡决定，不受阶段影响', before: null, after: null };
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
  if (source === 'copy' && sourcePhase) {
    mode = sourcePhase.mode === 'weekly' ? 'weekly' : 'sequence';
    weekdays = _phWeekdaysOf(sourcePhase);
    days = _phCloneDays(sourcePhase.days);
  } else if (source === 'import' && Array.isArray(opt.days)) {
    weekdays = _phNormWeekly(opt.weekdays);
    days = _phCloneDays(opt.days);
  }
  if (!days.length) {
    var total = Math.min(365, Math.max(1, Math.round(Number(opt.totalDays) || 30)));
    for (var k = 1; k <= total; k++) days.push({ day: k, title: '', tasks: [] });
  }
  var phase = {
    id: opt.id || '', uid: opt.uid || '', goalId: goal && goal.id, no: maxNo + 1,
    name: opt.name || ('阶段 ' + (maxNo + 1)), mode: mode, totalDays: days.length,
    graceDays: mode === 'weekly' ? 0 : Math.min(30, Math.max(0, Math.round(Number(opt.graceDays) || 0))),
    weekdays: mode === 'weekly' ? weekdays : [], days: days, status: 'active', closedReason: null,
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
      var gd = Number(p.graceDays);
      if (!isFinite(gd)) gd = 0;
      gd = Math.min(30, Math.max(0, Math.round(gd)));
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
/* ===== 导入校验 lifePhaseDocValidate =====
 * format:"bottle-training"、version:1|2（v1 视为单阶段）；入参可为 JSON 字符串
 * （自动剥 ```json 围栏）。错误带路径，最多展示 10 条 + 总数。 */
function _phDocMilestones(list, path, api) {
  if (list === undefined) return [];
  if (!Array.isArray(list)) {
    api.err(path, 'BAD_MILESTONES', 'milestones 要是数组', '写成 "milestones": [ { "text": "读完前 3 本" } ]');
    return [];
  }
  var out = [];
  list.forEach(function (m, i) {
    if (typeof m === 'string') { if (m.trim()) out.push({ text: m.trim() }); return; }
    if (!m || typeof m !== 'object' || Array.isArray(m)) {
      api.err(path + '[' + i + ']', 'BAD_MILESTONE', '这条里程碑不是对象也不是文字');
      return;
    }
    out.push({ text: String(m.text || '').trim() });
  });
  return out;
}
function _phDocTask(t, q, api) {
  var empty = { id: '', type: 'text', title: '', text: '', prompt: '', minutes: 0, url: '', required: true };
  if (!t || typeof t !== 'object' || Array.isArray(t)) {
    api.err(q, 'BAD_TASK', '这条任务不是对象', '检查这一天是否有空的占位对象');
    return empty;
  }
  var type = PHASE_DOC_TASK_TYPES.indexOf(t.type) >= 0 ? t.type : 'text';
  if (PHASE_DOC_TASK_TYPES.indexOf(t.type) < 0) {
    api.err(q + '.type', 'BAD_TYPE', '任务类型只能是 text / write / focus / link', '按内容选：阅读 text、书写 write、专注 focus、链接 link');
  }
  var title = String(t.title || '').trim();
  if (!title) api.err(q + '.title', 'EMPTY_TITLE', '这条任务没有标题', '给任务写个标题，比如「专注 25 分钟」');
  if (t.required !== undefined && typeof t.required !== 'boolean') {
    api.warn(q + '.required', 'REQUIRED_FIXED', 'required 只收 true/false，已改成 true');
  }
  var text = '', prompt = '', url = '', minutes = 0;
  if (type === 'text') {
    text = String(t.text || '').trim();
    if (!text) api.err(q + '.text', 'EMPTY_TEXT', '阅读任务没有正文', '要么补上正文，要么改成 link 或 write');
    else if (text.length > 4000) api.err(q + '.text', 'TEXT_TOO_LONG', '正文超过 4000 字', '把长文留在原文里，这里只放要点');
  }
  if (type === 'write') {
    prompt = String(t.prompt || '').trim();
    if (!prompt) api.err(q + '.prompt', 'EMPTY_PROMPT', '书写任务没有提示问题', '写一句具体的问题，比如「今天卡在哪？」');
  }
  if (type === 'link') {
    url = String(t.url || '').trim();
    if (!/^https?:\/\//i.test(url)) api.err(q + '.url', 'BAD_URL', '链接要以 http:// 或 https:// 开头', '只写真实存在的链接');
  }
  if (type === 'focus') {
    var m = (t.minutes === null || t.minutes === undefined || t.minutes === '') ? null : Number(t.minutes);
    if (m === null || !isFinite(m) || !Number.isInteger(m) || m < 1 || m > 180) {
      api.err(q + '.minutes', 'BAD_MINUTES', '专注分钟要写 1 到 180 的整数', '比如 25');
    } else minutes = m;
  }
  return { id: typeof t.id === 'string' ? t.id : '', type: type, title: title, text: text,
    prompt: prompt, minutes: minutes, url: url, required: t.required === undefined ? true : !!t.required };
}
function _phDocDay(d, i, q, api, counts) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) {
    api.err(q, 'BAD_DAY', '这一天的内容不是对象', '写成 { "day": ' + (i + 1) + ', "title": "", "tasks": [] }');
    return { day: i + 1, title: '', tasks: [] };
  }
  if (Number(d.day) !== i + 1) api.warn(q + '.day', 'DAY_FIXED', 'day 要从 1 开始连续编号，已改成 ' + (i + 1));
  var title = '';
  if (typeof d.title === 'string') title = d.title.trim();
  else if (d.title !== undefined) api.warn(q + '.title', 'TITLE_FIXED', '这一天的标题不是字符串，已清空');
  if (!Array.isArray(d.tasks)) {
    api.err(q + '.tasks', 'BAD_TASKS', 'tasks 要是数组', '没有任务就写 "tasks": []');
    return { day: i + 1, title: title, tasks: [] };
  }
  var tasks = d.tasks.map(function (t, j) {
    counts.taskCount += 1;
    if (counts.taskCount > PHASE_DOC_MAX_TASKS && !counts.taskReported) {
      counts.taskReported = true;
      api.err('', 'TOO_MANY_TASKS', '任务超过 ' + PHASE_DOC_MAX_TASKS + ' 条，太多了', '拆成几个文件分批导入');
    }
    return _phDocTask(t, q + '.tasks[' + j + ']', api);
  });
  return { day: i + 1, title: title, tasks: tasks };
}
function _phDocPhase(raw, index, prefix, api, counts) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    api.err(prefix, 'BAD_PHASE', '阶段不是对象', '检查 phases[' + index + '] 的写法');
    return { name: '阶段 ' + (index + 1), mode: 'sequence', totalDays: 1, graceDays: 0, weekdays: [],
      days: [{ day: 1, title: '', tasks: [] }] };
  }
  var mode = 'sequence';
  if (raw.mode === undefined || raw.mode === 'sequence') mode = 'sequence';
  else if (raw.mode === 'weekly') mode = 'weekly';
  else api.err(prefix + '.mode', 'BAD_MODE', 'mode 只能是 "sequence" 或 "weekly"', '按天推进写 "sequence"，按周循环写 "weekly"');
  var weekdays = [];
  if (mode === 'weekly') {
    var schedule = raw.schedule && typeof raw.schedule === 'object' ? raw.schedule : null;
    var list = raw.weekdays !== undefined ? raw.weekdays : (schedule ? schedule.weekdays : undefined);
    var wpath = raw.weekdays !== undefined ? prefix + '.weekdays' : prefix + '.schedule.weekdays';
    if (!Array.isArray(list) || !list.length) {
      api.err(wpath, 'NO_WEEKDAYS', '按周循环要给 weekdays（1=周一 … 7=周日）', '比如 "weekdays": [1, 3, 5]');
    } else {
      weekdays = _phNormWeekly(list);
      var bad = list.filter(function (v) { var n = Number(v); return !(Number.isInteger(n) && n >= 1 && n <= 7); });
      if (bad.length) api.warn(wpath, 'WEEKDAYS_FIXED', '星期里有超出 1~7 的值，已经去掉：' + bad.join('、'));
      else if (weekdays.length !== list.length) api.warn(wpath, 'WEEKDAYS_FIXED', '星期有重复，已经去重并排好序');
      if (!weekdays.length) api.err(wpath, 'NO_WEEKDAYS', 'weekdays 里没有 1~7 的值', '比如 [1, 3, 5]');
    }
  }
  var graceDays = (raw.graceDays === null || raw.graceDays === undefined || raw.graceDays === '') ? 0 : Number(raw.graceDays);
  if (!isFinite(graceDays)) graceDays = 0;
  if (!Number.isInteger(graceDays) || graceDays < 0 || graceDays > 30) {
    var gf = Math.min(30, Math.max(0, Math.round(graceDays)));
    api.warn(prefix + '.graceDays', 'GRACE_FIXED', '宽限天数只收 0~30，已经改成 ' + gf);
    graceDays = gf;
  }
  var name = String(raw.name || ('阶段 ' + (index + 1))).trim() || ('阶段 ' + (index + 1));
  if (name.length > PHASE_NAME_MAX) {
    name = name.slice(0, PHASE_NAME_MAX);
    api.warn(prefix + '.name', 'NAME_TOO_LONG', '阶段名超过 ' + PHASE_NAME_MAX + ' 个字，已经截断');
  }
  if (!Array.isArray(raw.days) || !raw.days.length) {
    api.err(prefix + '.days', 'EMPTY_DAYS', '这个阶段里一天内容都没有', 'days 至少写 1 天');
    return { name: name, mode: mode, totalDays: 1, graceDays: graceDays,
      weekdays: mode === 'weekly' ? weekdays : [], days: [] };
  }
  if (raw.days.length > PHASE_DOC_MAX_DAYS) {
    api.err(prefix + '.days', 'TOO_MANY_DAYS', '一个阶段最多 ' + PHASE_DOC_MAX_DAYS + ' 天', '拆成两个阶段');
  }
  var days = raw.days.map(function (d, i) { return _phDocDay(d, i, prefix + '.days[' + i + ']', api, counts); });
  counts.dayCount += days.length;
  var totalDays = (raw.totalDays === null || raw.totalDays === undefined || raw.totalDays === '') ? days.length : Number(raw.totalDays);
  if (!isFinite(totalDays)) totalDays = days.length;
  if (totalDays !== days.length) {
    api.warn(prefix + '.totalDays', 'TOTAL_DAYS_FIXED', 'totalDays 和 days 的条数对不上，已经改成 ' + days.length);
    totalDays = days.length;
  }
  if (totalDays < 1) {
    api.err(prefix + '.totalDays', 'BAD_TOTALDAYS', 'totalDays 至少是 1', '写 days 的条数');
    totalDays = Math.max(1, days.length);
  }
  return { name: name, mode: mode, totalDays: totalDays,
    graceDays: mode === 'weekly' ? 0 : graceDays,
    weekdays: mode === 'weekly' ? weekdays : [], days: days };
}
function lifePhaseDocValidate(doc) {
  var errors = [];
  var warnings = [];
  var counts = { dayCount: 0, taskCount: 0, taskReported: false };
  var api = {
    err: function (path, code, message, hint) {
      errors.push({ path: path, code: code, message: message, hint: hint || '' });
    },
    warn: function (path, code, message) { warnings.push({ path: path, code: code, message: message }); }
  };
  var finish = function (normalized, summary) {
    return {
      ok: errors.length === 0,
      errors: errors.slice(0, PHASE_DOC_MAX_ERRORS),
      allErrors: errors,
      errorTotal: errors.length,
      truncated: errors.length > PHASE_DOC_MAX_ERRORS,
      warnings: warnings, summary: summary, normalized: normalized
    };
  };
  var emptySummary = { goalCount: 0, phaseCount: 0, dayCount: 0, taskCount: 0, mode: 'sequence' };
  var src = doc;
  if (typeof src === 'string') {
    var text = src.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    var parsed = null;
    try { parsed = JSON.parse(text); } catch (first) {
      var i0 = text.indexOf('{'), j0 = text.lastIndexOf('}');
      if (i0 >= 0 && j0 > i0) { try { parsed = JSON.parse(text.slice(i0, j0 + 1)); } catch (second) { parsed = null; } }
      if (parsed === null) {
        api.err('', 'BAD_JSON', '不是合法 JSON：' + first.message, '只贴 JSON 本体，前后的解释文字删掉');
        return finish(null, emptySummary);
      }
    }
    src = parsed;
  }
  if (!src || typeof src !== 'object' || Array.isArray(src)) {
    api.err('', 'NOT_OBJECT', '文件内容不是 JSON 对象', '只要 JSON 本体，前后的解释文字不要一起贴');
    return finish(null, emptySummary);
  }
  if (src.format !== 'bottle-training') {
    api.err('format', 'BAD_FORMAT', 'format 要是 "bottle-training"', '把文件第一行的 format 改成 "bottle-training"');
  }
  var version = Number(src.version);
  if (version !== 1 && version !== 2) {
    api.err('version', 'BAD_VERSION', 'version 只支持 1 或 2', '新文件写 2，老文件写 1');
  }
  var goalNorm = null;
  var phaseRaws = [];
  var emptyGoal = function () {
    return { title: '', why: '', areaId: '', horizon: 'year', progressSource: 'plan',
      milestones: [], measure: { items: [] }, targetDate: '' };
  };
  if (version === 1) {
    goalNorm = { title: String(src.title || '').trim(), why: String(src.why || ''), areaId: '', horizon: 'year',
      progressSource: 'plan', milestones: _phDocMilestones(src.milestones, 'milestones', api),
      measure: { items: [] }, targetDate: '' };
    if (!goalNorm.title) api.err('title', 'EMPTY_TITLE', '这份计划没有标题', '在顶层写 "title": "训练主题"');
    if (src.kind !== undefined && src.kind !== 'sequence' && src.kind !== 'weekly') {
      api.err('kind', 'BAD_MODE', 'kind 只能是 "sequence" 或 "weekly"', '按天推进写 "sequence"，按周循环写 "weekly"');
    }
    phaseRaws.push({
      raw: { name: goalNorm.title || '阶段 1', mode: src.kind === 'weekly' ? 'weekly' : 'sequence',
        totalDays: src.totalDays, graceDays: src.graceDays, schedule: src.schedule, days: src.days },
      prefix: ''
    });
  } else if (version === 2) {
    var rawGoal = src.goal;
    if (rawGoal === undefined) goalNorm = emptyGoal();
    else if (!rawGoal || typeof rawGoal !== 'object' || Array.isArray(rawGoal)) {
      api.err('goal', 'BAD_GOAL', 'goal 块不是对象', '写成 "goal": { "title": "目标名" }');
      goalNorm = emptyGoal();
    } else {
      var source = PHASE_DOC_SOURCES.indexOf(rawGoal.progressSource) >= 0 ? rawGoal.progressSource : 'plan';
      if (rawGoal.progressSource !== undefined && PHASE_DOC_SOURCES.indexOf(rawGoal.progressSource) < 0) {
        api.err('goal.progressSource', 'BAD_SOURCE', 'progressSource 只能是 milestone / measure / manual / habit / plan', '训练计划用 "plan"');
      }
      var horizon = rawGoal.horizon || 'year';
      if (['year', 'month', 'someday'].indexOf(horizon) < 0) {
        api.warn('goal.horizon', 'HORIZON_FIXED', 'horizon 只收 year / month / someday，已改成 year');
        horizon = 'year';
      }
      goalNorm = { title: String(rawGoal.title || '').trim(), why: String(rawGoal.why || ''),
        areaId: String(rawGoal.areaId || ''), horizon: horizon, progressSource: source,
        milestones: _phDocMilestones(rawGoal.milestones, 'goal.milestones', api),
        measure: rawGoal.measure && typeof rawGoal.measure === 'object' ? rawGoal.measure : { items: [] },
        targetDate: String(rawGoal.targetDate || '').slice(0, 10) };
      if (!goalNorm.title) api.err('goal.title', 'EMPTY_TITLE', '目标没有标题', '写 "goal": { "title": "目标名" }');
    }
    if (!Array.isArray(src.phases) || !src.phases.length) {
      api.err('phases', 'NO_PHASES', '版本 2 要用 phases 数组装阶段', '写成 "phases": [ { "name": "阶段 1", "days": [...] } ]');
    } else {
      if (src.phases.length > PHASE_DOC_MAX_PHASES) {
        api.err('phases', 'TOO_MANY_PHASES', '阶段最多 ' + PHASE_DOC_MAX_PHASES + ' 个', '把不用的阶段合进同一阶段');
      }
      src.phases.forEach(function (raw, i) { phaseRaws.push({ raw: raw, prefix: 'phases[' + i + ']' }); });
    }
  }
  var phases = phaseRaws.map(function (item, i) { return _phDocPhase(item.raw, i, item.prefix, api, counts); });
  if (phases.some(function (ph) { return ph.mode === 'weekly'; }) && goalNorm && goalNorm.horizon === 'someday' && !goalNorm.targetDate) {
    api.err('goal', 'PLAN_WEEKLY_NEEDS_WINDOW', '按周循环的阶段要有个截止日期才算得出进度', '给 goal 写 targetDate，或者把阶段改成按天推进');
  }
  var modes = [];
  phases.forEach(function (ph) { if (modes.indexOf(ph.mode) < 0) modes.push(ph.mode); });
  return finish({ goal: goalNorm, phases: phases }, {
    goalCount: goalNorm ? 1 : 0,
    phaseCount: phases.length,
    dayCount: counts.dayCount,
    taskCount: counts.taskCount,
    mode: modes.length === 1 ? modes[0] : (modes.length > 1 ? 'mixed' : 'sequence')
  });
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
    lifePhaseTitle: lifePhaseTitle, lifePhaseDocValidate: lifePhaseDocValidate
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  g.TFPhase = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
