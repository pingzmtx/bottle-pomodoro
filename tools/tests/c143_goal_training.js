/* C143 —— 训练阶段的进度口径（plan）

   v4 的目标可以「用阶段推进」：进度 = Σ 已打卡天数 ÷ Σ 计划天数（goal_phases.js 求和）。
   这条用例守的不是公式本身（纯函数有 68 条单测），而是**接进正式页之后的四件事**：

     A 有 active 阶段时 lifeGoalProgress 走 plan：33/60 → 55%，分母是 60 不是 30；
     B draft 阶段不进分母（还没开始的阶段不该把百分比摊薄）；
     C 卡片和详情显示同一个百分比 —— 两处各算一次才是最容易分叉的地方（都走 lifeGoalProgress）；
     D 开下一阶段之后进度不清零（分子 33 不动，分母 +30 → 37%）；
     E 阶段走完只把阶段标 completed，**目标状态仍是 active**（不替用户宣布达成）。

   ★ 不调演示用的模拟过天：日期用固定的 log key，today 由 getTodayStr() 给。
   ★ 自己把 appData 恢复原样（这条用例造了目标 + 阶段，后面还有 100 多条用例）。
*/
(function () {
  var R = [];
  function ok(name, cond, detail) {
    R.push([name, !!cond, detail === undefined ? '' : String(detail)]);
  }

  var TFG = window.TFGoal, TFP = window.TFPhase;
  if (!TFG || !TFP) {
    ok('A0 TFGoal / TFPhase 都在', false, 'TFGoal=' + !!TFG + ' TFPhase=' + !!TFP);
    return JSON.stringify(R);
  }
  var bakPhases = JSON.parse(JSON.stringify(appData.lifePhases || []));
  var bakGoals = JSON.parse(JSON.stringify(appData.lifeGoals || []));
  var bakOrder = (appData.lifeGoalOrder || []).slice();

  function dayKey(i) {
    return (typeof window.addDaysStr === 'function')
      ? window.addDaysStr('2026-01-01', i)
      : ('2026-01-' + (i < 9 ? '0' + (i + 1) : (i + 1)));
  }
  function mkLog(n, status) {
    var log = {};
    for (var i = 0; i < n; i++) {
      log[dayKey(i)] = { day: i + 1, checks: {}, answers: {}, doneAt: 1, status: status || 'done' };
    }
    return log;
  }
  function mkPhase(id, no, status, total, doneN) {
    var days = [];
    for (var i = 0; i < total; i++) {
      days.push({ day: i + 1, title: '第 ' + (i + 1) + ' 天', tasks: [{ id: 't' + (i + 1), type: 'text', title: '做点事', required: true }] });
    }
    return {
      id: id, uid: 'ph_' + id, goalId: 'g_test_c143', no: no, name: '阶段 ' + no,
      mode: 'sequence', totalDays: total, graceDays: 2, weekdays: [], days: days,
      status: status, closedReason: status === 'closed' ? 'stopped' : null,
      startDate: status === 'draft' ? null : '2026-01-01',
      endedAt: status === 'active' ? null : '2026-02-01',
      lastSettledDate: '2026-01-01', log: mkLog(doneN),
      createdAt: 1, updatedAt: 1
    };
  }

  var goal = {
    id: 'g_test_c143', uid: 'lg_c143', title: 'C143 训练目标（临时）',
    progressSource: 'plan', horizon: 'year', status: 'active',
    startDate: '2026-01-01', targetDate: '2026-12-31', milestones: [], areaId: 'area_growth'
  };
  if (!Array.isArray(appData.lifePhases)) appData.lifePhases = [];
  appData.lifeGoals.push(goal);
  if (!Array.isArray(appData.lifeGoalOrder)) appData.lifeGoalOrder = [];
  appData.lifeGoalOrder.push(goal.uid);
  appData.lifePhases.push(mkPhase('p_c143_1', 1, 'completed', 30, 30));
  appData.lifePhases.push(mkPhase('p_c143_2', 2, 'active', 30,3));

  var ctx = { today: '2026-06-01', habits: [], habitLogs: {} };

  /* —— A 33/60 → 55% —— */
  var prog = TFG.lifeGoalProgress(goal, ctx);
  ok('A1 33/60 → 55%', prog.pct === 55, prog.pct);
  ok('A2 走的是 plan 分支', prog.source === 'plan', prog.source);
  ok('A3 分母是两段之和 60', prog.plannedDays === 60, prog.plannedDays);
  ok('A4 分子是两段之和 33', prog.doneDays === 33, prog.doneDays);

  /* —— B draft 不进分母 —— */
  appData.lifePhases.push(mkPhase('p_c143_3', 3, 'draft', 30, 0));
  var progB = TFG.lifeGoalProgress(goal, ctx);
  ok('B1 draft 不进分母（仍 60）', progB.plannedDays === 60, progB.plannedDays);
  ok('B2 draft 不进分子（仍 33）', progB.doneDays === 33, progB.doneDays);

  /* —— C 卡片 / 详情同源 —— */
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  var card = null;
  var list = document.getElementById('lifeGoalsList');
  if (list) {
    var cards = list.querySelectorAll('.lg-card');
    for (var ci = 0; ci < cards.length; ci++) {
      if (String(cards[ci].textContent || '').indexOf('C143 训练目标') >= 0) { card = cards[ci]; break; }
    }
  }
  var cardTxt = card ? String((card.querySelector('.lg-pct') || {}).textContent || '') : '';
  ok('C1 卡片上显示 55%', cardTxt.indexOf('55%') >= 0, cardTxt || (card ? '无 .lg-pct' : '找不到卡片'));
  ok('C2 卡片有阶段行（阶段 2）与累计行（累计 33/60 天）', !!card && /阶段 2/.test(String(card.textContent || ''))
    && String(card.textContent || '').indexOf('累计 33/60 天') >= 0,
    card ? String(card.textContent || '').slice(0, 160) : '');
  if (typeof openLifeGoalDetail === 'function') openLifeGoalDetail(goal.id);
  var dBody = document.getElementById('lgDetailBody');
  var dTxt = dBody ? String((dBody.querySelector('.lg-pct') || {}).textContent || '') : '';
  ok('C3 详情里也是 55%（同一个函数同进参）', dTxt.indexOf('55%') >= 0, dTxt);
  ok('C4 详情有算式行（累计 33/60 天）', !!dBody && String(dBody.textContent || '').indexOf('累计 33/60 天') >= 0,
    dBody ? String(dBody.textContent || '').slice(0, 120) : '');
  if (typeof closeLifeGoalDetail === 'function') closeLifeGoalDetail();

  /* —— D 开下一阶段不清零 —— */
  var nextRes = TFP.lifePhaseNextPlan(goal, appData.lifePhases, {
    source: 'blank', name: '阶段 4', totalDays: 30, today: '2026-06-01'
  });
  if (nextRes && nextRes.phase) {
    var np = nextRes.phase;
    np.id = 'p_c143_4'; np.uid = 'ph_p_c143_4';
    if (nextRes.patchOld) {
      var oldP = appData.lifePhases.filter(function (x) { return x && x.id === nextRes.patchOld.id; })[0];
      if (oldP) {
        oldP.status = nextRes.patchOld.status;
        oldP.closedReason = nextRes.patchOld.closedReason;
        oldP.endedAt = nextRes.patchOld.endedAt;
      }
    }
    appData.lifePhases.push(np);
  }
  var progD = TFG.lifeGoalProgress(goal, ctx);
  ok('D1 开下一阶段后分子不清零（仍 33）', progD.doneDays === 33, progD.doneDays);
  ok('D2 分母加上新阶段（60 + 30 = 90）', progD.plannedDays === 90, progD.plannedDays);
  ok('D3 33/90 → 37%', progD.pct === 37, progD.pct);

  /* —— E 阶段走完不会把目标标达成 —— */
  var pDone = mkPhase('p_c143_5', 5, 'active', 30, 30);
  pDone.goalId = goal.id;
  appData.lifePhases.push(pDone);
  var beforeStatus = goal.status;
  if (typeof openLifePhaseModal === 'function') {
    openLifePhaseModal('end', goal.id, pDone.id);
    if (typeof lifePhaseEndPick === 'function') lifePhaseEndPick('completed');
    if (typeof lifePhaseEndDo === 'function') lifePhaseEndDo();
  }
  var pAfter = appData.lifePhases.filter(function (x) { return x && x.id === pDone.id; })[0] || {};
  ok('E1 走完的阶段标 completed', pAfter.status === 'completed', pAfter.status);
  ok('E2 目标状态仍是 active（不替用户宣布达成）', goal.status === beforeStatus && goal.status === 'active', goal.status);
  if (typeof lifePhaseUndoNow === 'function') lifePhaseUndoNow();

  /* —— 收尾：把 appData 恢复原样 —— */
  appData.lifePhases = bakPhases;
  appData.lifeGoals = bakGoals;
  appData.lifeGoalOrder = bakOrder;
  if (typeof closeLifePhaseModal === 'function') closeLifePhaseModal();
  if (typeof saveData === 'function') saveData();
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  ok('Z1 已还原 lifePhases / lifeGoals', JSON.stringify(appData.lifePhases) === JSON.stringify(bakPhases)
    && JSON.stringify(appData.lifeGoals) === JSON.stringify(bakGoals));

  return JSON.stringify(R);
})();
