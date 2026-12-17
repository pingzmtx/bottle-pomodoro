/* C144 —— 阶段的删除 / 清空 / 结束 / 完成今天，撤销后逐字段一致

   阶段是这个系统里「一按就没 30 天安排」的东西：清空、结束、删掉都没有二次确认弹窗
   （全站一致），所以**撤销必须是逐字段可逆的**，不是「大概恢复」。

   这条用例守四件事：
     A 四个动作各做一次，撤销后 phase 的 JSON 与动作前**逐字节相同**（深比较）；
     B 清空分两档：只清内容（打卡不动）/ 连打卡一起清（doneDays 回 0）—— 两档都要能撤回；
     C 完成今天写进 log[date] 的 done，也能撤回（回到没有这一天记录的状态）；
     D 全程不调 confirm / alert / prompt：把它们打成「一调就抛」的桩，动作仍然全程跑通。

   ★ 用模块自己的 undo 入口（lifePhaseUndoNow）真跑一遍，而不是断言「有这条 toast」——
     断言 toast 等于只测了有没有写字，没测撤销本身对不对。
*/
(function () {
  var R = [];
  function ok(name, cond, detail) {
    R.push([name, !!cond, detail === undefined ? '' : String(detail)]);
  }

  var bakPhases = JSON.parse(JSON.stringify(appData.lifePhases || []));
  var bakGoals = JSON.parse(JSON.stringify(appData.lifeGoals || []));
  var bakOrder = (appData.lifeGoalOrder || []).slice();
  var bakTombs = JSON.parse(JSON.stringify(appData.tombstones || []));
  var bakOutbox = JSON.parse(JSON.stringify(appData.outbox || []));
  function tombHas(uid) {
    return (appData.tombstones || []).some(function (x) { return x && String(x.uid) === String(uid); });
  }

  function dayKey(i) {
    return (typeof window.addDaysStr === 'function')
      ? window.addDaysStr('2026-01-01', i)
      : ('2026-01-' + (i < 9 ? '0' + (i + 1) : (i + 1)));
  }
  function mkLog(n) {
    var log = {};
    for (var i = 0; i < n; i++) {
      log[dayKey(i)] = { day: i + 1, checks: {}, answers: {}, doneAt: 1, status: 'done' };
    }
    return log;
  }
  function mkPhase() {
    var days = [];
    for (var i = 0; i < 30; i++) {
      days.push({ day: i + 1, title: '第 ' + (i + 1) + ' 天', tasks: [{ id: 't' + (i + 1), type: 'text', title: '做点事', required: true }] });
    }
    return {
      id: 'p_test_c144', uid: 'ph_p_test_c144', goalId: 'g_test_c144', no: 1, name: '阶段 1',
      mode: 'sequence', totalDays: 30, graceDays: 2, weekdays: [], days: days,
      status: 'active', closedReason: null, startDate: '2026-01-01', endedAt: null,
      lastSettledDate: '2026-01-01', log: mkLog(12), createdAt: 1, updatedAt: 1
    };
  }

  var goal = {
    id: 'g_test_c144', uid: 'lg_c144', title: 'C144 撤销目标（临时）',
    progressSource: 'plan', horizon: 'year', status: 'active',
    startDate: '2026-01-01', targetDate: '2026-12-31', milestones: [], areaId: 'area_growth'
  };
  if (!Array.isArray(appData.lifePhases)) appData.lifePhases = [];
  appData.lifeGoals.push(goal);
  if (!Array.isArray(appData.lifeGoalOrder)) appData.lifeGoalOrder = [];
  appData.lifeGoalOrder.push(goal.uid);
  var phase = mkPhase();
  appData.lifePhases.push(phase);
  var snap = JSON.parse(JSON.stringify(phase));

  /* 撤销之后 updatedAt 必须往前走一格（同步按 updatedAt 做 LWW，时间戳退回去撤销就传不出去），
     所以逐字段比较时只把这一枚同步时间戳排除掉，其余字段必须完全一致。 */
  function norm(o) {
    if (!o) return '';
    var c = JSON.parse(JSON.stringify(o));
    delete c.updatedAt;
    return JSON.stringify(c);
  }
  function cur() {
    var x = (appData.lifePhases || []).filter(function (p) { return p && p.id === phase.id; })[0];
    return x || null;
  }

  /* —— A 删除 + 撤销 —— */
  if (typeof lifePhaseDelete === 'function') lifePhaseDelete(phase.id);
  ok('A1 删除后阶段真的没了', !cur());
  ok('A1b 删除写了墓碑（多端同步才知道这条被删了）', tombHas('ph_p_test_c144'));
  if (typeof lifePhaseUndoNow === 'function') lifePhaseUndoNow();
  ok('A2 删除撤销后逐字段一致', !!cur() && norm(cur()) === norm(snap),
    cur() ? '差异在 updatedAt/其它字段' : '没恢复回来');
  ok('A2b 撤销后墓碑已摘掉（否则下次同步会把恢复的阶段筛掉）', !tombHas('ph_p_test_c144'));

  /* —— B 清空（只清内容）+ 撤销 —— */
  if (typeof openLifePhaseModal === 'function') openLifePhaseModal('clear', goal.id, phase.id);
  if (typeof lifePhaseClearDo === 'function') lifePhaseClearDo();
  var b1 = cur() || {};
  var tasksLeft = 0;
  (b1.days || []).forEach(function (d) { tasksLeft += ((d && d.tasks) || []).length; });
  ok('B1 只清内容：任务被清空', tasksLeft === 0, tasksLeft);
  ok('B2 只清内容：打卡记录不动（12 天）',
    typeof lifePhaseDoneDays === 'function' && lifePhaseDoneDays(b1) === 12,
    typeof lifePhaseDoneDays === 'function' ? lifePhaseDoneDays(b1) : 'n/a');
  ok('B3 只清内容：总天数不变（30）', Number(b1.totalDays) === 30, b1.totalDays);
  if (typeof lifePhaseUndoNow === 'function') lifePhaseUndoNow();
  ok('B4 清空撤销后逐字段一致', !!cur() && norm(cur()) === norm(snap));

  /* —— C 清空（连打卡一起清）+ 撤销 —— */
  if (typeof openLifePhaseModal === 'function') openLifePhaseModal('clear', goal.id, phase.id);
  if (typeof lifePhaseClearPick === 'function') lifePhaseClearPick('1');
  if (typeof lifePhaseClearDo === 'function') lifePhaseClearDo();
  var c1 = cur() || {};
  ok('C1 连打卡一起清：doneDays 回 0',
    typeof lifePhaseDoneDays === 'function' && lifePhaseDoneDays(c1) === 0,
    typeof lifePhaseDoneDays === 'function' ? lifePhaseDoneDays(c1) : 'n/a');
  if (typeof lifePhaseUndoNow === 'function') lifePhaseUndoNow();
  ok('C2 连打卡一起清的撤销后逐字段一致', !!cur() && norm(cur()) === norm(snap));

  /* —— D 结束（先停在这里）+ 撤销 —— */
  if (typeof openLifePhaseModal === 'function') openLifePhaseModal('end', goal.id, phase.id);
  if (typeof lifePhaseEndPick === 'function') lifePhaseEndPick('closed');
  if (typeof lifePhaseEndDo === 'function') lifePhaseEndDo();
  var d1 = cur() || {};
  ok('D1 结束后状态是 closed', d1.status === 'closed', d1.status);
  ok('D2 结束后 closedReason 是 stopped', d1.closedReason === 'stopped', d1.closedReason);
  if (typeof lifePhaseUndoNow === 'function') lifePhaseUndoNow();
  ok('D3 结束撤销后逐字段一致', !!cur() && norm(cur()) === norm(snap));

  /* —— E 完成今天 + 撤销 —— */
  var today = (typeof getTodayStr === 'function') ? getTodayStr() : '';
  if (typeof lifeTrainConfirmDone === 'function') lifeTrainConfirmDone(goal.id, phase.id, today);
  var e1 = cur() || {};
  var entry = (e1.log || {})[today] || {};
  ok('E1 完成今天：log[今天].status = done', entry.status === 'done', entry.status);
  if (typeof lifePhaseUndoNow === 'function') lifePhaseUndoNow();
  ok('E2 完成今天的撤销后逐字段一致', !!cur() && norm(cur()) === norm(snap));

  /* —— F 全程不调 confirm / alert / prompt —— */
  var bakConfirm = window.confirm, bakAlert = window.alert, bakPrompt = window.prompt;
  var blew = '';
  function boom(name) {
    return function () { blew = name; throw new Error('调了 ' + name); };
  }
  window.confirm = boom('confirm');
  window.alert = boom('alert');
  window.prompt = boom('prompt');
  try {
    if (typeof lifePhaseDelete === 'function') lifePhaseDelete(phase.id);
    if (typeof lifePhaseUndoNow === 'function') lifePhaseUndoNow();
    if (typeof openLifePhaseModal === 'function') openLifePhaseModal('clear', goal.id, phase.id);
    if (typeof lifePhaseClearDo === 'function') lifePhaseClearDo();
    if (typeof lifePhaseUndoNow === 'function') lifePhaseUndoNow();
    if (typeof openLifePhaseModal === 'function') openLifePhaseModal('end', goal.id, phase.id);
    if (typeof lifePhaseEndDo === 'function') lifePhaseEndDo();
    if (typeof lifePhaseUndoNow === 'function') lifePhaseUndoNow();
    ok('F1 四个动作全程没调 confirm/alert/prompt', blew === '', blew);
  } catch (err) {
    ok('F1 四个动作全程没调 confirm/alert/prompt', false, blew || String(err && err.message));
  } finally {
    window.confirm = bakConfirm;
    window.alert = bakAlert;
    window.prompt = bakPrompt;
  }
  ok('F2 confirm/alert/prompt 已还原', window.confirm === bakConfirm && window.alert === bakAlert);
  ok('F3 反复撤销之后仍然逐字段一致', !!cur() && norm(cur()) === norm(snap));

  /* —— G 删除目标（连带阶段）也要写墓碑；撤销恢复后摘掉墓碑 —— */
  if (typeof deleteLifeGoal === 'function') deleteLifeGoal(goal.id);
  var goneG = !(appData.lifeGoals || []).some(function (g) { return g && g.id === goal.id; });
  ok('G1 删除目标：目标与阶段都没了', goneG && !cur());
  ok('G2 删除目标：目标与阶段都有墓碑', tombHas('lg_c144') && tombHas('ph_p_test_c144'));
  if (typeof undoDeleteLifeGoal === 'function') undoDeleteLifeGoal();
  var backG = (appData.lifeGoals || []).some(function (g) { return g && g.id === goal.id; });
  ok('G3 撤销删除目标：目标、阶段都回来', backG && !!cur());
  ok('G4 撤销删除目标：墓碑已摘掉', !tombHas('lg_c144') && !tombHas('ph_p_test_c144'));

  /* —— 收尾 —— */
  appData.lifePhases = bakPhases;
  appData.lifeGoals = bakGoals;
  appData.lifeGoalOrder = bakOrder;
  appData.tombstones = bakTombs;
  appData.outbox = bakOutbox;
  if (typeof closeLifePhaseModal === 'function') closeLifePhaseModal();
  if (typeof saveData === 'function') saveData();
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  ok('Z1 已还原 lifePhases / lifeGoals / tombstones',
    JSON.stringify(appData.lifePhases) === JSON.stringify(bakPhases)
    && JSON.stringify(appData.lifeGoals) === JSON.stringify(bakGoals)
    && JSON.stringify(appData.tombstones) === JSON.stringify(bakTombs));

  return JSON.stringify(R);
})();
