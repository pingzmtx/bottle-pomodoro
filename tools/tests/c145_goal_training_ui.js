/* C145 —— 训练目标卡片 / 详情空状态 / 今日训练块（类型标签、阅读页正文、链接放行规则）

   v4 训练功能接进正式页之后，用户反馈「功能做的不行」的几处：
     A 0 阶段是空壳卡：只有标题 + 领域 + 「待衡量」 → 要「待开始训练」+ 阶段框「还没开始训练」；
     B 有阶段要 Demo 式阶段框：阶段名一行、第 x/y 天 + 累计一行（不能出现「阶段 2 · 阶段 2」）；
     C 详情 0 阶段不再三重空话，只给一个空状态卡 + 「开始第一阶段」；
     D 「怎么算进度」默认折叠，点开才出五格分段；
     E 今日训练任务要分类型（阅读/书写/专注/链接），阅读任务能打开正文页，链接只放行 http/https；
     F 按周循环显示「本周 x 次 · 累计 y 次」。

   ★ 用固定日期造 log 再按 same key 断言，不依赖真实今天是几号（today 由 getTodayStr() 给）。
*/
(function () {
  var R = [];
  function ok(name, cond, detail) {
    R.push([name, !!cond, detail === undefined ? '' : String(detail)]);
  }
  var today = getTodayStr();
  var bakPhases = JSON.parse(JSON.stringify(appData.lifePhases || []));
  var bakGoals = JSON.parse(JSON.stringify(appData.lifeGoals || []));
  var bakOrder = (appData.lifeGoalOrder || []).slice();
  if (!Array.isArray(appData.lifePhases)) appData.lifePhases = [];
  if (!Array.isArray(appData.lifeGoalOrder)) appData.lifeGoalOrder = [];

  function mkGoal(id, title) {
    var g = {
      id: id, uid: 'lg_' + id, title: title, progressSource: 'plan', horizon: 'year',
      status: 'active', startDate: '2026-01-01', targetDate: today.slice(0, 4) + '-12-31',
      milestones: [{ id: 'ms1', text: '记一条', done: false }], areaId: 'area_growth'
    };
    appData.lifeGoals.push(g);
    appData.lifeGoalOrder.push(g.uid);
    return g;
  }
  var g0 = mkGoal('g_c145_zero', 'C145 零阶段目标（临时）');
  var g1 = mkGoal('g_c145_one', 'C145 有阶段目标（临时）');

  var days = [{
    day: 1, title: '第 1 天 · 起步',
    tasks: [
      { id: 'tk_read', type: 'text', title: '读一段', text: '# 小标题\n\n- 一条\n- 两条\n\n> 引用一句\n\n正文 <b>不该被当成标签</b>', required: true },
      { id: 'tk_write', type: 'write', title: '写两句', text: '', prompt: '今天卡在哪？', minutes: 0, url: '', required: true },
      { id: 'tk_focus', type: 'focus', title: '专注做题', minutes: 30, required: true },
      { id: 'tk_link', type: 'link', title: '看文章', url: 'example.com/post', required: false }
    ]
  }];
  var p1 = {
    id: 'p_c145_1', uid: 'ph_c145_1', goalId: g1.id, no: 1, name: '阶段 1',
    mode: 'sequence', totalDays: 1, graceDays: 2, weekdays: [], days: days,
    status: 'active', closedReason: null, startDate: today, endedAt: null,
    lastSettledDate: today, log: {}, createdAt: 1, updatedAt: 1
  };
  appData.lifePhases.push(p1);

  if (typeof renderLifeGoals === 'function') renderLifeGoals();

  function cardOf(goalId) {
    var list = document.getElementById('lifeGoalsList');
    if (!list) return null;
    var cards = list.querySelectorAll('.lg-card');
    for (var i = 0; i < cards.length; i++) {
      if (String(cards[i].getAttribute('data-uid') || '') === ('lg_' + goalId)) return cards[i];
    }
    return null;
  }

  /* —— A 0 阶段卡片 —— */
  var c0 = cardOf(g0.id);
  var t0 = c0 ? String(c0.textContent || '') : '';
  ok('A1 0 阶段卡片显示「待开始训练」', t0.indexOf('待开始训练') >= 0, t0.slice(0, 80));
  ok('A2 0 阶段不再显示「待衡量」', t0.indexOf('待衡量') < 0, t0.slice(0, 80));
  ok('A3 0 阶段有训练区「还没开始训练」+「＋ 开始第一阶段」', t0.indexOf('还没开始训练') >= 0 && t0.indexOf('开始第一阶段') >= 0, t0.slice(0, 120));
  ok('A5 0 阶段训练区可直接开始第一阶段（不先进详情）', !!c0 && !!c0.querySelector('.lg-cplan [data-act="openLifePhaseModal"]'), c0 ? String(c0.innerHTML).slice(-200) : '');
  ok('A6 训练区外层截断冒泡（不能点任务就开详情）', !!c0 && !!c0.querySelector('.lg-cplan[data-stop="1"]'), '');
  ok('A4 0 阶段 meta 有「训练进度」', t0.indexOf('训练进度') >= 0, t0.slice(0, 80));

  /* —— B 有阶段卡片：阶段框 + 不重复阶段名 —— */
  var c1 = cardOf(g1.id);
  var t1 = c1 ? String(c1.textContent || '') : '';
  ok('B1 卡片有阶段框（阶段名 + 第 1/1 天）', t1.indexOf('阶段 1') >= 0 && /第 1\/1 天/.test(t1), t1.slice(0, 120));
  ok('B2 卡片有累计行（累计 0/1 天）', t1.indexOf('累计 0/1 天') >= 0, t1.slice(0, 160));
  ok('B3 不会出现「阶段 1 · 阶段 1」重复', t1.indexOf('阶段 1 · 阶段 1') < 0, t1.slice(0, 120));
  ok('B4 卡片有训练区（阶段摘要 + 查看计划）', !!c1 && !!c1.querySelector('.lg-cplan')
    && t1.indexOf('已打 0 天') >= 0 && t1.indexOf('查看计划') >= 0, t1.slice(0, 200));
  ok('B5 训练区有编辑训练内容入口', !!c1 && !!c1.querySelector('.lg-cplan [data-act="openLifePhaseEdit"]'), '');

  /* —— C 详情 0 阶段：一个空状态卡，不堆三重空话 —— */
  if (typeof openLifeGoalDetail === 'function') openLifeGoalDetail(g0.id);
  var d0 = document.getElementById('lgDetailBody');
  var dt0 = d0 ? String(d0.textContent || '') : '';
  ok('C1 0 阶段详情有「还没有训练阶段」', dt0.indexOf('还没有训练阶段') >= 0, dt0.slice(0, 120));
  ok('C2 0 阶段详情不再写「还没有可算的进度」', dt0.indexOf('还没有可算的进度') < 0, dt0.slice(0, 120));
  ok('C3 0 阶段详情不再写「草稿不计入」', dt0.indexOf('草稿不计入') < 0, dt0.slice(0, 160));
  ok('C4 空状态有「开始第一阶段」按钮', !!d0 && !!d0.querySelector('[data-act="openLifePhaseModal"]'), '');
  if (typeof closeLifeGoalDetail === 'function') closeLifeGoalDetail();

  /* —— D 详情有阶段：累计只出现一次；口径折叠默认收起 —— */
  if (typeof openLifeGoalDetail === 'function') openLifeGoalDetail(g1.id);
  var d1 = document.getElementById('lgDetailBody');
  var dt1 = d1 ? String(d1.textContent || '') : '';
  ok('D1 有阶段详情有「累计 0/1 天」', dt1.indexOf('累计 0/1 天') >= 0, dt1.slice(0, 160));
  ok('D2 累计行只出现一次（不重复第二行）', dt1.split('累计 0/1 天').length - 1 === 1, dt1.split('累计 0/1 天').length - 1);
  ok('D3 口径五格默认折叠（展开前没有 5 个分段项）', !d1 || d1.querySelectorAll('.lg-seg-item').length === 0,
    d1 ? d1.querySelectorAll('.lg-seg-item').length : 'no body');
  ok('D4 折叠行写着当前口径', dt1.indexOf('怎么算进度') >= 0 && dt1.indexOf('训练进度') >= 0, dt1.slice(0, 100));
  if (typeof lifeGoalDetailToggleSrc === 'function') lifeGoalDetailToggleSrc();
  ok('D5 点开后出现五格分段', !!d1 && d1.querySelectorAll('.lg-seg-item').length === 5,
    d1 ? d1.querySelectorAll('.lg-seg-item').length : 'no body');
  ok('D6 计划类也有里程碑区（标注只记着）', dt1.indexOf('里程碑') >= 0 && dt1.indexOf('只记着，不计入进度') >= 0, dt1.slice(0, 200));
  if (typeof lifeGoalDetailToggleSrc === 'function') lifeGoalDetailToggleSrc();
  if (typeof closeLifeGoalDetail === 'function') closeLifeGoalDetail();

  /* —— E 计划页不再渲染训练块；训练内容外显在目标卡里 —— */
  ok('E1 计划页不再有训练容器', !document.getElementById('planTrainingToday') && !document.getElementById('lifeTrainingToday'), '');
  var planView = document.getElementById('planTodoView');
  ok('E2 计划页文本里不出现训练目标', !planView || String(planView.textContent || '').indexOf('C145 有阶段目标') < 0, '');
  var cNow = cardOf(g1.id);
  var html = cNow ? String(cNow.innerHTML || '') : '';
  ok('E3 目标卡的训练区渲染出今天', html.indexOf('lg-cplan') >= 0 && html.indexOf('第 1/1 天') >= 0, html.slice(0, 160));
  ok('E4 四种任务都有类型标签', ['阅读', '书写', '专注', '链接'].every(function (s) { return html.indexOf('lg-tr-ty">' + s) >= 0; }), html.slice(0, 200));
  ok('E5 必做标记只在必做项上', html.split('lg-tr-req').length - 1 === 3, html.split('lg-tr-req').length - 1);
  ok('E6 勾选框直接写 log（data-act=lifeTrainToggle）', html.indexOf('data-act="lifeTrainToggle"') >= 0, '');
  ok('E7 阅读任务有「开始阅读」入口', html.indexOf('data-act="openLifeTrainRead"') >= 0, '');
  ok('E8 专注任务显示「开始 30 分钟」', html.indexOf('开始 30 分钟') >= 0, '');
  ok('E9 链接任务自动补 https 且带 target/rel', html.indexOf('href="https://example.com/post"') >= 0
    && html.indexOf('target="_blank"') >= 0 && html.indexOf('rel="noopener noreferrer"') >= 0, '');
  ok('E10 书写框带 data-input/data-change（自动存）', html.indexOf('data-input="lifeTrainBuffer"') >= 0 && html.indexOf('data-change="lifeTrainAnswer"') >= 0, '');
  ok('E11 必做没全勾时「完成今天」是禁用的', html.indexOf('disabled') >= 0, '');
  ok('E12 卡片不再重复写「累计」（由训练区承担）', String(cNow ? cNow.textContent : '').split('累计 0/1 天').length - 1 === 1,
    String(cNow ? cNow.textContent : '').slice(0, 160));

  var bridge = document.createElement('div');
  bridge.innerHTML = '<div id="lgReadBody"></div><div id="lgReadFoot"></div><h3 id="lgReadTitle"></h3><div id="lifeReadBox"></div>';
  document.body.appendChild(bridge);
  var readRes = null;
  if (typeof openLifeTrainRead === 'function') {
    openLifeTrainRead(p1.id, today, 'tk_read');
    var rb = document.getElementById('lgReadBody');
    readRes = rb ? String(rb.innerHTML || '') : '';
  }
  ok('E13 阅读页按块渲染（标题/列表/引用/段落）', !!readRes && readRes.indexOf('lg-read-h') >= 0
    && readRes.indexOf('lg-read-ul') >= 0 && readRes.indexOf('lg-read-quote') >= 0 && readRes.indexOf('lg-read-p') >= 0,
    String(readRes || '').slice(0, 120));
  ok('E14 阅读页正文里的尖括号被转义', !!readRes && readRes.indexOf('&lt;b&gt;') >= 0 && readRes.indexOf('<b>不该') < 0, String(readRes || '').slice(0, 160));
  if (typeof closeLifeTrainRead === 'function') closeLifeTrainRead();
  bridge.parentNode.removeChild(bridge);

  /* —— F 按周循环：卡片训练区显示「每周 N 次 · 本周已打卡 k 次」+ 非训练日休息 —— */
  var pw = {
    id: 'p_c145_w', uid: 'ph_c145_w', goalId: g1.id, no: 2, name: '每周一三五',
    mode: 'weekly', totalDays: 3, graceDays: 0, weekdays: [1, 2, 3, 4, 5, 6, 7],
    days: [{ day: 1, title: '', tasks: [{ id: 'wt', type: 'write', title: '写', required: true }] }],
    status: 'active', closedReason: null, startDate: today, endedAt: null,
    lastSettledDate: today, log: {}, createdAt: 1, updatedAt: 1
  };
  var log = {};
  log[today] = { day: 1, checks: {}, answers: {}, doneAt: 1, status: 'done' };
  pw.log = log;
  p1.status = 'closed'; p1.closedReason = 'stopped'; p1.endedAt = today;
  appData.lifePhases.push(pw);
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  var cW = cardOf(g1.id);
  var htmlW = cW ? String(cW.textContent || '') : '';
  ok('F1 按周训练区显示「每周 7 次 · 本周已打卡 1 次」与累计', htmlW.indexOf('每周 7 次 · 本周已打卡 1 次') >= 0
    && htmlW.indexOf('已打卡 1 次 · 累计 1/') >= 0, htmlW.slice(0, 220));
  ok('F2 按周阶段标题用的是「阶段 2 · 每周一三五」', htmlW.indexOf('阶段 2 · 每周一三五') >= 0, htmlW.slice(0, 160));

  /* 非训练日（今天不在 weekdays 里）→ 卡片只给一条「今天休息」 */
  var jsDay = ((new Date(today + 'T00:00:00').getDay() + 6) % 7) + 1;
  var otherDay = jsDay === 7 ? 1 : jsDay + 1;
  pw.weekdays = [otherDay];
  pw.log = {};
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  var cRest = cardOf(g1.id);
  var restTxt = cRest ? String(cRest.textContent || '') : '';
  ok('F3 weekly 非训练日显示「今天休息」且不出任务', restTxt.indexOf('今天休息') >= 0
    && restTxt.indexOf('lg-tr-task') < 0 && !cRest.querySelector('.lg-tr-task'), restTxt.slice(0, 200));

  /* —— G 按周休息日（sequence restWeekdays）：休息日卡片文案 + 开始弹层去掉「内容套数」 —— */
  pw.status = 'closed'; pw.closedReason = 'stopped'; pw.endedAt = today;
  var restDaysList = [];
  for (var dI = 1; dI <= 22; dI++) restDaysList.push({ day: dI, title: '第 ' + dI + ' 天', tasks: [{ id: 'rs' + dI, type: 'write', title: '写', required: true }] });
  var pr = {
    id: 'p_c145_r', uid: 'ph_c145_r', goalId: g1.id, no: 3, name: '阶段 3 · 按周休息',
    mode: 'sequence', totalDays: 22, graceDays: 2, weekdays: [], restWeekdays: [jsDay],
    days: restDaysList, status: 'active', closedReason: null, startDate: today, endedAt: null,
    lastSettledDate: today, log: {}, createdAt: 1, updatedAt: 1
  };
  appData.lifePhases.push(pr);
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  var cR = cardOf(g1.id);
  var rTxt = cR ? String(cR.textContent || '') : '';
  ok('G1 今天落在每周休息日：卡片写「今天休息 · 每周X休息」且不出任务', rTxt.indexOf('今天休息') >= 0
    && rTxt.indexOf('休息') >= 0 && !cR.querySelector('.lg-tr-task'), rTxt.slice(0, 200));
  ok('G2 全天 22 天训练进度显示第 1/22 天', rTxt.indexOf('1/22') >= 0 || rTxt.indexOf('/22 天') >= 0, rTxt.slice(0, 200));

  if (typeof openLifePhaseModal === 'function') {
    openLifePhaseModal('next', g1.id, null);
    var mb = document.getElementById('lifePhaseBody');
    var mTxt = mb ? String(mb.textContent || '') : '';
    ok('G3 开始阶段弹层有「每周休息日」和实时训练/休息天数', mTxt.indexOf('每周休息日') >= 0
      && /天里训练 \d+ 天 · 休息 \d+ 天/.test(mTxt), mTxt.slice(0, 200));
    ok('G4 开始阶段弹层不再出现「内容套数」和「按周循环」切换', mTxt.indexOf('内容套数') < 0
      && mTxt.indexOf('推进方式') < 0, mTxt.slice(0, 200));
    var pickImp = mb ? mb.querySelector('[data-act="lifePhaseStartPick"][data-args*="import"]') : null;
    if (pickImp) pickImp.click();
    var mb2 = document.getElementById('lifePhaseBody');
    var sampleBtn = mb2 ? mb2.querySelector('[data-act="lifePhaseStartSample"]') : null;
    ok('G5 导入 JSON 有「填入示例」', !!sampleBtn, mb2 ? String(mb2.textContent).slice(0, 160) : '');
    if (sampleBtn) sampleBtn.click();
    var ta = document.getElementById('lgPhStartImport');
    var sampleTxt = ta ? String(ta.value || '') : '';
    var sp = null, vres = null;
    try { sp = JSON.parse(sampleTxt); } catch (e) { sp = null; }
    try { vres = (typeof lifePhaseDocValidate === 'function') ? lifePhaseDocValidate(sampleTxt) : null; } catch (e2) { vres = null; }
    ok('G6 示例是合法 bottle-training v2 JSON 且能过校验', !!sp && !!vres && vres.ok === true
      && sampleTxt.indexOf('"restWeekdays"') >= 0 && sampleTxt.indexOf('"days"') >= 0, sampleTxt.slice(0, 80));
    if (typeof closeLifePhaseModal === 'function') closeLifePhaseModal();
  }

  /* —— 收尾：恢复 appData —— */
  appData.lifePhases = bakPhases;
  appData.lifeGoals = bakGoals;
  appData.lifeGoalOrder = bakOrder;
  if (typeof closeLifeGoalDetail === 'function') closeLifeGoalDetail();
  if (typeof saveData === 'function') saveData();
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  ok('Z1 已还原 lifePhases / lifeGoals',
    JSON.stringify(appData.lifePhases) === JSON.stringify(bakPhases)
    && JSON.stringify(appData.lifeGoals) === JSON.stringify(bakGoals));

  return JSON.stringify(R);
})();
