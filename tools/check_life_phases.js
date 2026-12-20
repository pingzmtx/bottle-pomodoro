#!/usr/bin/env node
/* ============================================================================
 * check_life_phases.js —— 训练阶段纯函数单测（不启浏览器）
 *
 * 跑法：node tools/check_life_phases.js
 * 退出码 0 = 全过；1 = 有失败（verify.py 直接看退出码）
 * 覆盖：派生量 / 状态机 / plan 求和（seq·weekly·draft·closed）/ 结算幂等 /
 *       改天数 / 下一阶段 / 清空 / 迁移归一（幂等·脏值·孤儿）/ 导入校验。
 * ========================================================================== */
'use strict';

const path = require('path');
const FM = require('./filemap');
const SCRIPTS = path.join(__dirname, '..', 'src', 'scripts');
const PC = require(path.join(SCRIPTS, FM.path('pure_core')));

/* pure_core 在浏览器是全局（slot 9）；Node 单测里挂到 globalThis，
   让 goal_phases.js 走「先调全局实现」那条真路径（缺的函数它自己有兜底）。 */
['isoWeekday', 'addDaysStr', 'daysBetweenStr', 'daysInMonth', 'normTodoRepeat',
  'todoRepeatMatchesNorm', 'todoRepeatLabel', 'getTodayStr', 'asArray', 'dateStrToDate'
].forEach(function (k) { if (PC[k] !== undefined) global[k] = PC[k]; });

const G = require(path.join(SCRIPTS, FM.path('goal_progress')));
const P = require(path.join(SCRIPTS, FM.path('goal_phases')));
const T = require(path.join(SCRIPTS, FM.path('training_tasks')));
/* 文档校验已按 800 行上限拆到 goal_phase_doc.js：Node 侧合并回 P */
const D = require(path.join(SCRIPTS, FM.path('goal_phase_doc')));
P.lifePhaseDocValidate = P.lifePhaseDocValidate || D.lifePhaseDocValidate;
/* goal_progress 的 plan 分支按全局名找 goal_phases（浏览器同槽可见）。
   ★ 故意不挂 lifePhasesAll：用例 26 要验证取不到时降级不炸。 */
global.lifePhasePlanSums = P.lifePhasePlanSums;

/* ---- 极简断言（与 check_life_goal_progress.js 同款） ---- */
let pass = 0;
const fails = [];
function eq(name, got, want, note) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ✓ ' + name); return; }
  fails.push(name);
  console.log('  ✗ ' + name + '   期望 ' + JSON.stringify(want) + '  实际 ' + JSON.stringify(got)
    + (note ? '   （' + note + '）' : ''));
}

/* ---- 夹具 ---- */
function mkDays(n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push({ day: i + 1, title: '', tasks: [] });
  return out;
}
/* 有内容的天（有标题）：不会命中「空白日跨天自动完成」，用来测漏练休息额度 */
function withContent(days) {
  return (days || []).map(function (d) { return Object.assign({}, d, { title: '练' + (Number(d && d.day) || 0) }); });
}
function logWith(startDate, doneCount, restCount) {
  const log = {};
  let dayNo = 1;
  for (let i = 0; i < doneCount; i++) {
    log[PC.addDaysStr(startDate, i)] = { day: dayNo++, checks: {}, answers: {}, doneAt: 0, status: 'done' };
  }
  for (let j = 0; j < (restCount || 0); j++) {
    log[PC.addDaysStr(startDate, doneCount + j)] = { day: null, checks: {}, answers: {}, doneAt: 0, status: 'rest' };
  }
  return log;
}
function mkPhase(o) {
  const opt = o || {};
  const base = {
    id: 'p1', uid: 'ph_p1', goalId: 'g1', no: 1, name: '阶段 1', mode: 'sequence',
    totalDays: 30, graceDays: 2, weekdays: [], days: mkDays(Number(opt.totalDays) || 30),
    status: 'active', closedReason: null, startDate: '2026-01-05', endedAt: null,
    lastSettledDate: null, log: {}, createdAt: 0, updatedAt: 0
  };
  return Object.assign(base, opt);
}
function mkGoal(o) {
  return Object.assign({
    id: 'g1', progressSource: 'plan', horizon: 'year',
    startDate: '2026-01-05', targetDate: '2026-03-31', status: 'active'
  }, o || {});
}
const TODAY = '2026-03-31';

console.log('\n【plan 进度（goal_progress.plan）】');
const p12 = mkPhase({ totalDays: 30, log: logWith('2026-01-05', 12) });
const r1 = G.lifeGoalProgress(mkGoal(), { today: TODAY, phases: [p12] });
eq('1. seq 单阶段 12/30 → 40%', r1.pct, 40);
eq('1. seq 单阶段 doneDays/plannedDays', [r1.doneDays, r1.plannedDays], [12, 30]);

const p2a = mkPhase({ id: 'p1', uid: 'ph_p1', no: 1, status: 'completed', totalDays: 30, log: logWith('2026-01-05', 30) });
const p2b = mkPhase({ id: 'p2', uid: 'ph_p2', no: 2, status: 'active', totalDays: 30, log: logWith('2026-02-05', 3) });
const r2 = G.lifeGoalProgress(mkGoal(), { today: TODAY, phases: [p2a, p2b] });
eq('2. 30/30 + 3/30 → 55%（33/60）', r2.pct, 55);
eq('2. currentPhase 是进行中的阶段 2', r2.currentPhase.no, 2);

const p3a = mkPhase({ id: 'p1', uid: 'ph_p1', no: 1, status: 'completed', totalDays: 30, log: logWith('2026-01-05', 30) });
const p3b = mkPhase({ id: 'p2', uid: 'ph_p2', no: 2, status: 'draft', totalDays: 30, startDate: null, log: {} });
const r3 = G.lifeGoalProgress(mkGoal(), { today: TODAY, phases: [p3a, p3b] });
eq('3. draft 不进分母 → 30/30 = 100%', r3.pct, 100);
eq('3. draft 阶段不计入 plannedDays', r3.plannedDays, 30);

const p4 = mkPhase({ status: 'closed', closedReason: 'stopped', totalDays: 30, log: logWith('2026-01-05', 12) });
eq('4. closed 12/30 → 40%（不粉饰）', G.lifeGoalProgress(mkGoal(), { today: TODAY, phases: [p4] }).pct, 40);

const p5a = mkPhase({ id: 'p1', uid: 'ph_p1', no: 1, status: 'closed', closedReason: 'failed', totalDays: 30, log: logWith('2026-01-05', 5) });
const p5b = mkPhase({ id: 'p2', uid: 'ph_p2', no: 2, status: 'active', totalDays: 30, log: {} });
eq('5. failed 5/30 + active 0/30 → 8%（5/60）', G.lifeGoalProgress(mkGoal(), { today: TODAY, phases: [p5a, p5b] }).pct, 8);

eq('6. 1/3 → 33%', G.lifeGoalProgress(mkGoal(), { today: TODAY, phases: [mkPhase({ totalDays: 3, log: logWith('2026-01-05', 1) })] }).pct, 33);

const p7 = mkPhase({ totalDays: 200, days: mkDays(200), log: logWith('2026-01-05', 199) });
eq('7. 199/200 → 99%（先判满再压 99）', G.lifeGoalProgress(mkGoal(), { today: TODAY, phases: [p7] }).pct, 99);

const p8 = mkPhase({ totalDays: 200, days: mkDays(200), log: logWith('2026-01-05', 200) });
eq('8. 200/200 → 100%', G.lifeGoalProgress(mkGoal(), { today: TODAY, phases: [p8] }).pct, 100);

eq('9. 无阶段 → 未测量（不是 0%）', G.lifeGoalProgress(mkGoal(), { today: TODAY, phases: [] }), { pct: null, measured: false, source: 'plan' });

const p10 = mkPhase({ status: 'draft', totalDays: 30, startDate: null, log: {} });
eq('10. 只有 1 个 draft → 未测量', G.lifeGoalProgress(mkGoal(), { today: TODAY, phases: [p10] }), { pct: null, measured: false, source: 'plan' });

const p11 = mkPhase({ totalDays: 30, log: logWith('2026-01-05', 8, 2) });
eq('11. 8 done + 2 rest → 27%（rest 不进分母）', G.lifeGoalProgress(mkGoal(), { today: TODAY, phases: [p11] }).pct, 27);
eq('11. lifePhaseRestDays 计 2 天', P.lifePhaseRestDays(p11), 2);

console.log('\n【跨天结算 settlePlan】');
const p12b = mkPhase({ totalDays: 30, graceDays: 0, startDate: '2026-01-05', days: withContent(mkDays(30)), log: logWith('2026-01-05', 1) });
const s12 = P.lifePhaseSettlePlan(p12b, '2026-01-07');
eq('12. rest 用尽 → events 是 failed', s12.events[0] && s12.events[0].type, 'failed');
eq('12. patch 转 closed/failed', [s12.patch.status, s12.patch.closedReason], ['closed', 'failed']);
eq('12. 入参 log 未被改动', Object.keys(p12b.log).length, 1);
const p12c = Object.assign({}, p12b, s12.patch);
eq('12. failed 后 plannedDays 仍 30', P.lifePhasePlanSums(mkGoal(), [p12c], { today: '2026-01-07' }).plannedDays, 30);

console.log('\n【weekly 与混合】');
const wkLog20 = logWith('2026-01-05', 20);
const pwk = mkPhase({
  id: 'pw', uid: 'ph_pw', no: 2, mode: 'weekly', totalDays: 5, weekdays: [1, 3, 5],
  startDate: '2026-01-05', graceDays: 0, log: wkLog20
});
const sums13 = P.lifePhasePlanSums(mkGoal(), [pwk], { today: TODAY });
eq('13. weekly 2026-01-05→03-31 [1,3,5] → plannedDays 37', sums13.plannedDays, 37);
eq('13. weekly 20/37 → 54%', G.lifeGoalProgress(mkGoal(), { today: TODAY, phases: [pwk] }).pct, 54);

const pwk0 = mkPhase({
  id: 'pw0', uid: 'ph_pw0', no: 1, mode: 'weekly', totalDays: 5, weekdays: [1, 3, 5],
  startDate: '2026-01-05', graceDays: 0, log: {}
});
const r14 = G.lifeGoalProgress(mkGoal(), { today: TODAY, phases: [pwk0] });
eq('14. weekly done 0 → measured:true', r14.measured, true);
eq('14. weekly done 0 → pct 0（有分母就是真 0）', r14.pct, 0);

const seq30 = mkPhase({ id: 'pseq', uid: 'ph_pseq', no: 1, status: 'completed', totalDays: 30, log: logWith('2026-01-05', 30) });
const sums15 = P.lifePhasePlanSums(mkGoal(), [seq30, pwk], { today: TODAY });
const r15 = G.lifeGoalProgress(mkGoal(), { today: TODAY, phases: [seq30, pwk] });
eq('15. 混合 30/30 + 20/37 → 75%（50/67）', r15.pct, 75);
eq('15. detail[1].planned 是 weekly 的 37', sums15.detail[1].planned, 37);

const goal16 = mkGoal({ horizon: 'someday', targetDate: '' });
eq('16. someday 无 targetDate → lifeGoalWindow 为 null', P.lifeGoalWindow(goal16, TODAY), null);
const pwk16 = mkPhase({ id: 'pw16', uid: 'ph_pw16', no: 1, mode: 'weekly', totalDays: 5, weekdays: [1, 3, 5], startDate: '2026-01-05', graceDays: 0, log: {} });
eq('16. weekly + someday 无窗口 → measured:false', G.lifeGoalProgress(goal16, { today: TODAY, phases: [pwk16] }).measured, false);

console.log('\n【改天数 / 下一阶段 / 清空】');
const rz17 = P.lifePhaseResizeDays(p12, 8);
eq('17. 缩到 8 天（已打卡 12）→ DAYS_BELOW_DONE', [rz17.ok, rz17.code], [false, 'DAYS_BELOW_DONE']);
eq('17. 返回里没有 status 字段（不给「缩天数即完成」留口）', Object.prototype.hasOwnProperty.call(rz17, 'status'), false);

const p18 = mkPhase({ totalDays: 10, days: mkDays(10), log: { '2026-01-10': { day: 8, checks: {}, answers: {}, doneAt: 0, status: 'done' } } });
const rz18 = P.lifePhaseResizeDays(p18, 6);
eq('18. 缩到含打卡的天 → DAYS_HAVE_LOG', rz18.code, 'DAYS_HAVE_LOG');

const p19 = mkPhase({ id: 'p1', uid: 'ph_p1', no: 1, totalDays: 30, log: logWith('2026-01-05', 12) });
const np19 = P.lifePhaseNextPlan(mkGoal(), [p19], { source: 'blank', today: '2026-02-01' });
eq('19. 旧 active → closed/stopped', [np19.patchOld.status, np19.patchOld.closedReason], ['closed', 'stopped']);
eq('19. 新阶段 active 且 no=2', [np19.phase.status, np19.phase.no], ['active', 2]);
eq('19. formula.before 40', np19.formula.before, 40);
eq('19. formula.after 20', np19.formula.after, 20);
eq('19. formula.text 含累计算式', np19.formula.text.indexOf('累计 12/60 天 = 20%') >= 0, true);

const p20 = mkPhase({ id: 'p1', uid: 'ph_p1', no: 1, status: 'active', totalDays: 30, log: logWith('2026-01-05', 30) });
const np20 = P.lifePhaseNextPlan(mkGoal(), [p20], { source: 'blank', today: '2026-02-01' });
eq('20. 已走完 30/30 → completed', np20.patchOld.status, 'completed');
eq('20. completed 不带 closedReason', np20.patchOld.closedReason, null);
eq('20. formula.before 100', np20.formula.before, 100);

const daysWithTasks = mkDays(30).map(function (d) {
  return { day: d.day, title: '有任务', tasks: [{ id: 't1', type: 'text', title: '读', text: 'x', prompt: '', minutes: 0, url: '', required: true }] };
});
const p21 = mkPhase({ totalDays: 30, days: daysWithTasks, log: logWith('2026-01-05', 12) });
const cl21 = P.lifePhaseClearPlan(p21, { resetProgress: true });
eq('21. clear 统计 clearedDone 12', cl21.summary.clearedDone, 12);
eq('21. reset 时 log 清空', cl21.patch.log, {});
eq('21. days 留骨架 30 天、tasks 全空', [cl21.patch.days.length, cl21.patch.days.every(function (d) { return d.tasks.length === 0; })], [30, true]);
eq('21. patch 不含 totalDays（天数不变）', Object.prototype.hasOwnProperty.call(cl21.patch, 'totalDays'), false);
eq('21. 入参 days 未被改动', p21.days[0].tasks.length, 1);

console.log('\n【迁移归一 lifePhaseHealAll】');
const d22 = {
  lifeGoals: [{ id: 'g1' }],
  lifePhases: [
    { id: 'pa', goalId: 'g1', no: 1, status: 'weird', mode: 'sequence', totalDays: 5, days: [{ day: 1 }, { day: 2 }], log: {} },
    { id: 'pb', goalId: 'g1', no: 2, status: 'active', mode: 'sequence', totalDays: 3, days: mkDays(3), log: {}, startDate: '2026-01-05' },
    { id: 'pc', goalId: 'g1', no: 3, status: 'active', mode: 'sequence', totalDays: 3, days: mkDays(3), log: {}, startDate: '2026-01-05' }
  ]
};
const h22a = P.lifePhaseHealAll(d22);
eq('22. 脏 status 纠正为 closed', d22.lifePhases[0].status, 'closed');
eq('22. days 长度≠totalDays → 回写 totalDays=2', d22.lifePhases[0].totalDays, 2);
eq('22. 多 active 留 no 最大的，其余 closed/stopped',
  [d22.lifePhases[1].status, d22.lifePhases[1].closedReason, d22.lifePhases[2].status], ['closed', 'stopped', 'active']);
eq('22. 第一遍确有修复', h22a.fixed.length > 0, true);
const h22b = P.lifePhaseHealAll(d22);
eq('22. 第二遍幂等（fixed 为空）', h22b.fixed, []);

const d23 = {
  lifeGoals: [],
  lifePhases: '{"0":{"id":"p1","goalId":"g1","status":"draft"},"1":{"id":"p2","goalId":"g1","status":"draft"}}'
};
P.lifePhaseHealAll(d23);
eq('23. 二次编码字符串转成数组', Array.isArray(d23.lifePhases), true);
eq('23. 摊平对象里的条目一条不丢', d23.lifePhases.map(function (p) { return p.id; }), ['p1', 'p2']);

const d24 = {
  lifeGoals: [{ id: 'g1' }],
  lifePhases: [{
    id: 'p9', uid: 'ph_p9', goalId: 'g_missing', no: 1, name: '孤儿', status: 'draft',
    mode: 'sequence', totalDays: 1, graceDays: 0, weekdays: [], days: mkDays(1), log: {},
    closedReason: null, startDate: null, endedAt: null, lastSettledDate: null, createdAt: 0, updatedAt: 0
  }]
};
P.lifePhaseHealAll(d24);
eq('24. 孤儿阶段不删', d24.lifePhases.length, 1);
eq('24. 孤儿阶段标 orphan:1', d24.lifePhases[0].orphan, 1);

console.log('\n【适配器 / 降级 / 幂等游标】');
const ad25 = P.lifePhaseHabitAdapter({
  mode: 'weekly', weekdays: [1, 3, 5], startDate: '2026-01-05', endDate: '2026-03-31',
  log: logWith('2026-01-05', 20)
});
eq('25. habitAdapter weekly → {done:20, planned:37}', ad25, { done: 20, planned: 37 });

eq('26. 全局没有 lifePhasesAll（前提）', typeof global.lifePhasesAll, 'undefined');
eq('26. ctx 无 phases → plan 降级未测量，不炸',
  G.lifeGoalProgress({ progressSource: 'plan' }, { today: '2026-02-01' }), { pct: null, measured: false, source: 'plan' });

const p27 = mkPhase({ id: 'p27', uid: 'ph_p27', totalDays: 10, graceDays: 5, startDate: '2026-01-05', days: withContent(mkDays(10)), log: logWith('2026-01-05', 2) });
const s27a = P.lifePhaseSettlePlan(p27, '2026-01-08');
eq('27. 第一次补记 1 天 rest', s27a.events, [{ type: 'rest', date: '2026-01-07' }]);
const p27b = Object.assign({}, p27, s27a.patch);
const s27b = P.lifePhaseSettlePlan(p27b, '2026-01-08');
eq('27. 同一 dateKey 重跑 events 空（游标幂等）', s27b.events, []);

console.log('\n【导入校验 lifePhaseDocValidate】');
const v1 = P.lifePhaseDocValidate({
  format: 'bottle-training', version: 1, title: '每天读 10 页', totalDays: 2, graceDays: 1,
  days: [
    { day: 1, title: '开始', tasks: [{ type: 'text', title: '读前言', text: '正文…' }] },
    { day: 2, title: '继续', tasks: [{ type: 'focus', title: '专注读', minutes: 25 }] }
  ]
});
eq('28. v1 文档通过', v1.ok, true);
eq('28. v1 视为单阶段、计数正确', [v1.summary.phaseCount, v1.summary.dayCount, v1.summary.taskCount], [1, 2, 2]);
eq('28. v1 目标标题回填', v1.normalized.goal.title, '每天读 10 页');

const docV2 = {
  format: 'bottle-training', version: 2,
  goal: { title: '练习', why: '想写得好', targetDate: '2026-06-30' },
  phases: [
    { name: '阶段 1', mode: 'sequence', graceDays: 2, days: [{ day: 1, title: '', tasks: [{ type: 'write', title: '写一段', prompt: '今天卡在哪？' }] }] },
    { name: '阶段 2', mode: 'weekly', weekdays: [1, 1, 3], days: [{ day: 1, title: '', tasks: [] }] }
  ]
};
const v2 = P.lifePhaseDocValidate('```json\n' + JSON.stringify(docV2) + '\n```');
eq('29. 剥 ```json 围栏 + v2 通过', [v2.ok, v2.summary.phaseCount, v2.summary.mode], [true, 2, 'mixed']);
eq('29. 重复星期去重升序为 [1,3]', v2.normalized.phases[1].weekdays, [1, 3]);
eq('29. 重复星期给 WEEKDAYS_FIXED 警告', v2.warnings.some(function (w) { return w.code === 'WEEKDAYS_FIXED'; }), true);

const badMin = P.lifePhaseDocValidate({
  format: 'bottle-training', version: 2, goal: { title: 'g' },
  phases: [{ name: 'p', days: [{ day: 1, title: '', tasks: [{ type: 'focus', title: '专注', minutes: 999 }] }] }]
});
eq('30. minutes 越界报错（带完整路径）', [badMin.ok, badMin.errors[0].path, badMin.errors[0].code],
  [false, 'phases[0].days[0].tasks[0].minutes', 'BAD_MINUTES']);

const badUrl = P.lifePhaseDocValidate({
  format: 'bottle-training', version: 2, goal: { title: 'g' },
  phases: [{ name: 'p', days: [{ day: 1, title: '', tasks: [{ type: 'link', title: '链接', url: 'ftp://x' }] }] }]
});
eq('31. url 非 http 报错', [badUrl.ok, badUrl.errors[0].path, badUrl.errors[0].code],
  [false, 'phases[0].days[0].tasks[0].url', 'BAD_URL']);

const many = { format: 'bottle-training', version: 2, goal: { title: 'g' }, phases: [] };
for (let i = 0; i < 21; i++) many.phases.push({ name: '阶段 ' + (i + 1), days: [{ day: 1, title: '', tasks: [] }] });
const vMany = P.lifePhaseDocValidate(many);
eq('32. 超 20 阶段报 TOO_MANY_PHASES', [vMany.ok, vMany.errors[0].code], [false, 'TOO_MANY_PHASES']);

const badFmt = P.lifePhaseDocValidate({ format: 'x', version: 2, phases: [] });
eq('33. format 不对报 BAD_FORMAT', [badFmt.ok, badFmt.errors[0].code], [false, 'BAD_FORMAT']);

const badTasks = [];
for (let i = 0; i < 12; i++) badTasks.push({ type: 'nope', title: '' });
const manyErr = P.lifePhaseDocValidate({
  format: 'bottle-training', version: 2, goal: { title: 'g' },
  phases: [{ name: 'p', days: [{ day: 1, tasks: badTasks }] }]
});
eq('34. 超过 10 条错误只展示 10 条 + 总数 36', [manyErr.errors.length, manyErr.errorTotal, manyErr.truncated], [10, 36, true]);

/* ---- 训练任务纯函数（training_tasks.js）：类型名 / 链接归一 / 阅读分块 / 上次答案 / 本周次数 / 阶段名 ---- */
eq('35. 类型名：text=阅读 write=书写 focus=专注 link=链接', [T.lifeTrainTypeLabel('text'), T.lifeTrainTypeLabel('write'), T.lifeTrainTypeLabel('focus'), T.lifeTrainTypeLabel('link')], ['阅读', '书写', '专注', '链接']);
eq('36. 未知类型兜底成阅读', T.lifeTrainTypeLabel('nope'), '阅读');
eq('37. 链接：带协议原样，裸域名补 https', [T.lifeTrainUrlHref('https://a.com/x'), T.lifeTrainUrlHref('example.com/p')], ['https://a.com/x', 'https://example.com/p']);
eq('38. 链接：javascript/data/ftp 一律不放行', [T.lifeTrainUrlHref('javascript:alert(1)'), T.lifeTrainUrlHref('data:text/html,x'), T.lifeTrainUrlHref('ftp://x')], ['', '', '']);
eq('39. 链接：空值给空串', [T.lifeTrainUrlHref(''), T.lifeTrainUrlHref(null)], ['', '']);
eq('40. 链接域名', [T.lifeTrainUrlHost('https://Example.com/a?b=1'), T.lifeTrainUrlHost('x')], ['example.com', 'x']);

const rb = T.lifeTrainReadBlocks('# 标题\n\n- 一\n- 二\n\n> 引用一行\n\n普通段落\n第二行');
eq('41. 阅读分块顺序 h/ul/quote/p', rb.map(function (b) { return b.type; }), ['h', 'ul', 'quote', 'p']);
eq('42. 标题去掉井号', rb[0].lines, ['标题']);
eq('43. 列表去掉 - 前缀', rb[1].lines, ['一', '二']);
eq('44. 引用去掉 > 前缀', rb[2].lines, ['引用一行']);
eq('45. 段落保留换行', rb[3].lines, ['普通段落', '第二行']);
eq('46. 空正文不给块', T.lifeTrainReadBlocks('   '), []);
eq('47. 正文里的尖括号原样保留（转义由视图层做）', T.lifeTrainReadBlocks('<script>alert(1)</script>')[0].lines, ['<script>alert(1)</script>']);

const ph = { log: {
  '2026-03-01': { status: 'done', answers: { t1: '第一次' } },
  '2026-03-03': { status: 'done', answers: { t1: '   ' } },
  '2026-03-05': { status: 'open', answers: { t1: '最近一次' } }
} };
eq('48. 上次答案：跳过空白，取早于今天的最近一条', T.lifeTrainLastAnswer(ph, 't1', '2026-03-06'), { date: '2026-03-05', text: '最近一次' });
eq('49. 上次答案：只看早于给定日期的', T.lifeTrainLastAnswer(ph, 't1', '2026-03-04'), { date: '2026-03-01', text: '第一次' });
eq('50. 上次答案：没有就 null', T.lifeTrainLastAnswer(ph, 't2', '2026-03-06'), null);

const wph = { log: {
  '2026-03-01': { status: 'done' }, '2026-03-02': { status: 'done' }, '2026-03-04': { status: 'done' },
  '2026-03-05': { status: 'open' }, '2026-03-09': { status: 'done' }
} };
/* 2026-03-04 是周三：本周 = 03-02(一) → 03-04 */
eq('51. 本周已打卡只数本周一到现在且 status=done', T.lifeTrainWeekDone(wph, '2026-03-04'), 2);
eq('52. 周日仍按本周一起算（03-02→03-08）', T.lifeTrainWeekDone(wph, '2026-03-08'), 2);
eq('53. 下周一不把上周算进来', T.lifeTrainWeekDone(wph, '2026-03-09'), 1);
eq('54. 非法日期给 0', T.lifeTrainWeekDone(wph, ''), 0);

eq('55. 阶段名：没名字给「阶段 N」', T.lifeTrainPhaseLabel({ no: 2, name: '' }), '阶段 2');
eq('56. 阶段名：名字就是「阶段 N」不重复', T.lifeTrainPhaseLabel({ no: 2, name: '阶段 2' }), '阶段 2');
eq('57. 阶段名：自定名字拼成「阶段 2 · 每天 25 分钟」', T.lifeTrainPhaseLabel({ no: 2, name: '每天 25 分钟' }), '阶段 2 · 每天 25 分钟');
eq('58. 阶段名：名字自带「阶段 」前缀不再拼', T.lifeTrainPhaseLabel({ no: 2, name: '阶段 2 · 每天 25 分钟' }), '阶段 2 · 每天 25 分钟');
eq('59. 阶段名：没有对象给「阶段」', T.lifeTrainPhaseLabel(null), '阶段');


/* ---- 休息额度：不按星期固定，漏练自动抵扣（30 天里设 7 天休息 = 练 23 天） ---- */
const gRest = { id: 'g_rest', title: '跑步', progressSource: 'plan', horizon: 'year', startDate: '2026-12-17', targetDate: '2027-12-31' };
const resRest = P.lifePhaseNextPlan(gRest, [], { source: 'blank', name: '阶段 1', mode: 'sequence', totalDays: 23, graceDays: 7, today: '2026-12-17' });
eq('60. 空白骨架：totalDays 是训练天数，休息额度存 graceDays', [resRest.phase.totalDays, resRest.phase.days.length, resRest.phase.graceDays, resRest.phase.restWeekdays], [23, 23, 7, []]);
eq('61. 影响预告给真实算式 0/23 天', resRest.formula.text.indexOf('0/23 天 = 0%') >= 0, true);
const pRest = resRest.phase;
const pRestC = Object.assign({}, pRest, { days: withContent(pRest.days) }); /* 有内容的天：测漏练休息额度 */
eq('62. 没打卡时每天都是第 1 天（不按日历跳）', [P.lifePhaseSlotOn(pRest, '2026-12-17'), P.lifePhaseSlotOn(pRest, '2026-12-21')], [{ kind: 'day', dayNo: 1 }, { kind: 'day', dayNo: 1 }]);
const pDone1 = Object.assign({}, pRest, { log: { '2026-12-17': { day: 1, status: 'done', checks: {}, answers: {} } } });
eq('63. 打完第 1 天，周六 12-19 照样是第 2 天（周六也能练）', P.lifePhaseSlotOn(pDone1, '2026-12-19'), { kind: 'day', dayNo: 2 });
eq('64. 旧 restWeekdays 字段一律忽略', P.lifePhaseRestWeekdays({ mode: 'sequence', restWeekdays: [6, 7] }), []);
const pSettle = Object.assign({}, pRestC, { graceDays: 1, log: {}, lastSettledDate: '2026-12-17' });
const stA = P.lifePhaseSettlePlan(pSettle, '2026-12-20');
eq('65. 漏练自动算休息：先用 1 天额度，再漏一天判停', [stA.events, stA.patch.status], [[{ type: 'rest', date: '2026-12-18' }, { type: 'failed', date: '2026-12-19' }], 'closed']);
const pSettleOk = Object.assign({}, pRestC, { graceDays: 3, log: {}, lastSettledDate: '2026-12-17' });
const stB = P.lifePhaseSettlePlan(pSettleOk, '2026-12-20');
eq('66. 3 天额度：两天漏练都记 rest、不关闭', [stB.events.length, stB.patch.status], [2, undefined]);
eq('67. 记 rest 后仍停在第 1 天（休息不占内容天数）', P.lifePhaseSlotOn(Object.assign({}, pSettleOk, { log: stB.patch.log }), '2026-12-20'), { kind: 'day', dayNo: 1 });
const pShort = Object.assign({}, pRest, { totalDays: 2, days: pRest.days.slice(0, 2), log: { '2026-12-17': { day: 1, status: 'done' }, '2026-12-18': { day: 2, status: 'done' } } });
eq('68. 训练天数走完 → off', P.lifePhaseSlotOn(pShort, '2026-12-19'), { kind: 'off' });
const dRest = { lifePhases: [
  { id: 'a', goalId: 'g1', no: 1, mode: 'sequence', status: 'active', name: 'x', restWeekdays: [6, 7] },
  { id: 'b', goalId: 'g1', no: 2, mode: 'weekly', status: 'closed', name: 'y', weekdays: [1], restWeekdays: [6] }
], lifeGoals: [{ id: 'g1' }] };
P.lifePhaseHealAll(dRest);
eq('69. 旧数据迁移：周休字段统一清空', [dRest.lifePhases[0].restWeekdays, dRest.lifePhases[1].restWeekdays], [[], []]);
const fixed2 = P.lifePhaseHealAll(dRest).fixed;
eq('70. 归一幂等：第二遍不再动 restWeekdays', fixed2.filter(function (x) { return x.indexOf('restWeekdays') >= 0; }).length, 0);
const vRest = P.lifePhaseDocValidate({
  format: 'bottle-training', version: 2, goal: { title: 'g' },
  phases: [{ name: 'p', graceDays: 7, restWeekdays: [6, 7], days: [{ day: 1, tasks: [{ type: 'focus', title: '跑', minutes: 10 }] }] }]
});
eq('71. 导入文档：restWeekdays 被忽略并给警告，graceDays 收下', [vRest.ok, vRest.normalized.phases[0].restWeekdays, vRest.normalized.phases[0].graceDays, vRest.warnings.some(function (w) { return w.code === 'REST_IGNORED'; })], [true, [], 7, true]);


/* ---- 批量任务标题与删除天数 ---- */
eq('74. 批量标题：# 按天递增', P.lifePhaseBatchTitles('看网课第 # 节', 1, 1, 3), ['看网课第 1 节', '看网课第 2 节', '看网课第 3 节']);
eq('75. 批量标题：不含 # 时原样重复', P.lifePhaseBatchTitles('深蹲 4 组', 1, 1, 3), ['深蹲 4 组', '深蹲 4 组', '深蹲 4 组']);
eq('76. 批量标题：支持自定义起始编号', P.lifePhaseBatchTitles('第 # 课', 5, 1, 2), ['第 5 课', '第 6 课']);
const rmP = { days: [{ day: 1, title: 'a', tasks: [] }, { day: 2, title: 'b', tasks: [] }, { day: 3, title: 'c', tasks: [] }, { day: 4, title: 'd', tasks: [] }],
  log: { '2026-01-01': { day: 1, status: 'done' }, '2026-01-02': { day: 2, status: 'done' }, '2026-01-04': { day: 4, status: 'done' } } };
const rmR = P.lifePhaseRemoveDays(rmP, [1, 2]);
eq('77. 删除第 2、3 天：留下天数重排为 2 天', [rmR.totalDays, rmR.days.map(function (d) { return d.title; }), rmR.days.map(function (d) { return d.day; })], [2, ['a', 'd'], [1, 2]]);
eq('78. 删除天对应的打卡一起清掉，其余 day 前移', [Object.keys(rmR.log).sort(), rmR.log['2026-01-01'].day, rmR.log['2026-01-04'].day], [['2026-01-01', '2026-01-04'], 1, 2]);
/* ---- 阶段节奏（不限时）/ 每日结算入口 / 切换与复训 ---- */
const npFree = P.lifePhaseNextPlan(gRest, [], { source: 'blank', name: '阶段 1', mode: 'sequence', totalDays: 30, graceDays: 0, pace: 'free', today: '2026-12-17' });
eq('79. 新阶段可设「不限时」pace=free，默认仍是 quota', [npFree.phase.pace, resRest.phase.pace], ['free', 'quota']);
const pFree = Object.assign({}, npFree.phase, { graceDays: 0, days: withContent(npFree.phase.days), lastSettledDate: '2026-12-17' });
const stFree = P.lifePhaseSettlePlan(pFree, '2026-12-25');
eq('80. 不限时阶段漏练不记休息、不判停', [stFree.events.length, stFree.patch.status], [0, undefined]);
const pExh = Object.assign({}, pShort, { lastSettledDate: '2026-12-18' });
const stExh = P.lifePhaseSettlePlan(pExh, '2026-12-25');
eq('81. 内容已打完仍 active → 跨天自动标 completed（不再挂着）', [stExh.events.length, stExh.events[0].type, stExh.patch.status], [1, 'complete', 'completed']);

/* ---- 空白日（没标题没任务）：跨天自动算完成、不扣休息额度、自动跨到下一天 ---- */
const bp1 = { id: 'bp', goalId: 'g', no: 1, mode: 'sequence', status: 'active', name: '空白', totalDays: 30, graceDays: 7, pace: 'quota',
  startDate: '2026-12-17', lastSettledDate: '2026-12-16', log: {}, days: mkDays(30) };
const bs1 = P.lifePhaseSettlePlan(bp1, '2026-12-18');
eq('82a. 空白日跨天自动算完成（不扣休息额度）', [bs1.events, bs1.patch.log['2026-12-17'].status, bs1.patch.log['2026-12-17'].day, bs1.patch.status],
  [[{ type: 'auto', date: '2026-12-17', day: 1 }], 'done', 1, undefined]);
const bp1b = Object.assign({}, bp1, bs1.patch);
eq('82b. 自动完成后跨到第 2 天', P.lifePhaseSlotOn(bp1b, '2026-12-18'), { kind: 'day', dayNo: 2 });
const bp2 = Object.assign({}, bp1, { totalDays: 2, days: mkDays(2) });
const bs2 = P.lifePhaseSettlePlan(bp2, '2026-12-19');
eq('82c. 空白日走完最后一天 → 阶段自动 completed', [bs2.patch.status, bs2.events.map(function (e) { return e.type; })], ['completed', ['auto', 'auto', 'complete']]);
const bp3 = Object.assign({}, bp1, { totalDays: 3, days: [mkDays(1)[0], { day: 2, title: '有内容的一天', tasks: [] }, { day: 3, title: '有内容', tasks: [] }], graceDays: 1 });
const bs3 = P.lifePhaseSettlePlan(bp3, '2026-12-19');
eq('82d. 空白日自动完成 + 有内容漏练照常记 rest', [bs3.events.map(function (e) { return e.type; }), bs3.patch.log['2026-12-17'].status, bs3.patch.log['2026-12-18'].status], [['auto', 'rest'], 'done', 'rest']);
const bp4 = Object.assign({}, pRest, { id: 'bp4', graceDays: 1, log: {}, lastSettledDate: '2026-12-17' });
const bs4 = P.lifePhaseSettlePlan(bp4, '2026-12-20');
eq('82e. 空白骨架（30 天空白）漏练不再记 rest / 判停，而是自动完成', [bs4.events.map(function (e) { return e.type; }), bs4.patch.status], [['auto', 'auto'], undefined]);

const dData = { lifePhases: [
  Object.assign({}, pRestC, { id: 'pa', graceDays: 1, log: {}, lastSettledDate: '2026-12-17' }),
  Object.assign({}, pFree, { id: 'pb', lastSettledDate: '2026-12-17' })
] };
const chAll = P.lifePhaseSettleAll(dData, '2026-12-20');
eq('82f. 每日结算：quota 有内容阶段 2 天漏练 → 1 天休息 + 判停 closed/failed；free 有内容不产生事件',
  [chAll.length, dData.lifePhases[0].status, dData.lifePhases[0].closedReason, chAll[0].events.length, dData.lifePhases[1].log],
  [1, 'closed', 'failed', 2, {}]);

const listSw = [
  { id: 'a', goalId: 'g', no: 1, status: 'active', startDate: '2026-12-01', log: { '2026-12-01': { day: 1, status: 'done' } }, days: [{ day: 1, tasks: [] }], totalDays: 1, mode: 'sequence' },
  { id: 'b', goalId: 'g', no: 2, status: 'closed', closedReason: 'stopped', endedAt: '2026-12-10', startDate: '2026-12-05', lastSettledDate: '2026-12-09', log: { '2026-12-05': { day: 1, status: 'done' } }, days: [{ day: 1, tasks: [] }], totalDays: 3, mode: 'sequence' }
];
const sw1 = P.lifePhaseSwitchPlan(listSw, 'b', '2026-12-20');
eq('83. 切到停下的阶段：目标恢复 active、旧 active 暂停、结算从昨天起算',
  [sw1.restart, sw1.patchTarget.status, sw1.patchTarget.log, sw1.patchTarget.lastSettledDate, sw1.patchOld.status, sw1.patchOld.closedReason, sw1.patchOld.endedAt],
  [false, 'active', undefined, '2026-12-19', 'completed', null, '2026-12-20']);
const swSelf = P.lifePhaseSwitchPlan(listSw, 'a', '2026-12-20');
eq('84. 已经在进行的阶段再切一次 → null', swSelf, null);
eq('85. 旧 active 已走完（1/1 天）被切换 → 标 completed 而不是 stopped', [sw1.patchOld.status, sw1.patchOld.closedReason], ['completed', null]);

const listRe = [
  { id: 'a', goalId: 'g', no: 1, status: 'active', startDate: '2026-12-01', log: {}, days: [{ day: 1, tasks: [] }], totalDays: 5, mode: 'sequence' },
  { id: 'c', goalId: 'g', no: 2, status: 'completed', endedAt: '2026-11-30', startDate: '2026-11-01', log: { '2026-11-01': { day: 1, status: 'done' }, '2026-11-02': { day: 2, status: 'done' } }, days: [{ day: 1, tasks: [] }, { day: 2, tasks: [] }], totalDays: 2, mode: 'sequence' }
];
const sw2 = P.lifePhaseSwitchPlan(listRe, 'c', '2026-12-20');
eq('86. 复训已完成阶段：清空打卡、从第 1 天重来、旧 active 暂停',
  [sw2.restart, sw2.patchTarget.status, sw2.patchTarget.log, sw2.patchTarget.startDate, sw2.patchTarget.lastSettledDate, sw2.patchOld.status],
  [true, 'active', {}, '2026-12-20', '2026-12-19', 'closed']);
const sw3 = P.lifePhaseSwitchPlan(listRe, 'a', '2026-12-20', { restart: true });
eq('87. 进行中的阶段强制重新开始：同一条清空 log，不影响别的阶段',
  [sw3.restart, sw3.patchTarget.id, sw3.patchTarget.log, sw3.patchTarget.startDate, sw3.patchOld], [true, 'a', {}, '2026-12-20', null]);

const dHealPace = { lifePhases: [
  { id: 'old', goalId: 'g1', no: 1, status: 'active', mode: 'sequence', name: '旧', days: [{ day: 1, tasks: [] }], log: {} },
  { id: 'new', goalId: 'g1', no: 2, status: 'active', mode: 'sequence', name: '新', pace: 'quota', days: [{ day: 1, tasks: [] }], log: {} }
], lifeGoals: [{ id: 'g1' }] };
P.lifePhaseHealAll(dHealPace);
eq('88. 旧数据没有 pace → 迁移为 free（行为不变）；显式 quota 保留',
  [dHealPace.lifePhases[0].pace, dHealPace.lifePhases[1].pace], ['free', 'quota']);
eq('89. completed 阶段允许 switch（复训）', P.lifePhaseAllowedActions({ status: 'completed' }, { status: 'active' }).indexOf('switch') >= 0, true);

/* ---- R9：批量添加按重复规则选天（goal_batch_days 复用 pure_core 的 normTodoRepeat/todoRepeatMatchesNorm） ---- */
const B = require(path.join(SCRIPTS, FM.path('goal_batch_days')));
eq('90. 每天 → 全部天', B.lifeBatchPickDays({ mode: 'daily' }, 5, '2026-12-14'), [1, 2, 3, 4, 5]);
eq('91. 每周日（开始日 2026-12-14 周一）→ 第 7、14、21、28 天',
  B.lifeBatchPickDays({ mode: 'weekly', weekdays: [7] }, 30, '2026-12-14'), [7, 14, 21, 28]);
eq('92. 工作日 → 跳过周末',
  B.lifeBatchPickDays({ mode: 'weekdays' }, 10, '2026-12-14'), [1, 2, 3, 4, 5, 8, 9, 10]);
eq('93. 每隔 7 天、从第 7 天起（anchor=第 7 天日期）→ 第 7、15、23 天（中间空 7 天）',
  B.lifeBatchPickDays({ mode: 'interval', interval: 7, anchor: '2026-12-20' }, 30, '2026-12-14'), [7, 15, 23]);
eq('93b. 每隔 2 天（从第 1 天起）→ 第 1、4、7、10 天，不是 1、3、5 天',
  B.lifeBatchPickDays({ mode: 'interval', interval: 2, anchor: '2026-12-14' }, 10, '2026-12-14'), [1, 4, 7, 10]);
eq('93c. 每隔 1 天（从第 1 天起）→ 第 1、3、5 天（隔一天一次）',
  B.lifeBatchPickDays({ mode: 'interval', interval: 1, anchor: '2026-12-14' }, 5, '2026-12-14'), [1, 3, 5]);
eq('94. 每周但一天没勾 → 空', B.lifeBatchPickDays({ mode: 'weekly', weekdays: [] }, 30, '2026-12-14'), []);
eq('95. 非法规则 / 非法锚点 / 0 天 → 空',
  [B.lifeBatchPickDays(null, 30, '2026-12-14'), B.lifeBatchPickDays({ mode: 'daily' }, 30, 'bad'), B.lifeBatchPickDays({ mode: 'daily' }, 0, '2026-12-14')],
  [[], [], []]);
eq('96. 总天数不足一个周期：每周日 30 天里只命中 4 次；6 天=0 次',
  [B.lifeBatchPickDays({ mode: 'weekly', weekdays: [7] }, 6, '2026-12-14').length, B.lifeBatchPickDays({ mode: 'weekly', weekdays: [7] }, 7, '2026-12-14')],
  [0, [7]]);

/* ---- 汇总 ---- */
console.log('\n' + (fails.length ? '✗ 失败 ' + fails.length + ' 条：' + fails.join(' / ') : '✓ 全部 ' + pass + ' 条通过'));
process.exit(fails.length ? 1 : 0);
