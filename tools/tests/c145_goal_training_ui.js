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
  ok('A1 0 阶段卡片是方案 A 整卡（白卡 lg-card--a）', !!c0 && c0.className.indexOf('lg-card--a') >= 0, c0 ? c0.className : '');
  ok('A2 0 阶段不再显示「待衡量」', t0.indexOf('待衡量') < 0, t0.slice(0, 80));
  ok('A3 0 阶段有「还没开始训练」+「＋ 开始第一阶段」', t0.indexOf('还没开始训练') >= 0 && t0.indexOf('开始第一阶段') >= 0, t0.slice(0, 120));
  ok('A5 0 阶段可直接开始第一阶段', !!c0 && !!c0.querySelector('.lg-card--a [data-act="openLifePhaseModal"]'), c0 ? String(c0.innerHTML).slice(-200) : '');
  ok('A6 卡内按钮截断冒泡（点按钮不弹详情）', !!c0 && !!c0.querySelector('[data-act="openLifePhaseModal"][data-stop="1"]') && c0.getAttribute('data-act') === 'openLifeGoalDetail', '');
  ok('A4 卡片标题用 h4.lg-ca-title 显示目标名', !!c0 && !!c0.querySelector('.lg-ca-title') && t0.indexOf('C145 零阶段目标') >= 0, t0.slice(0, 80));

  /* —— B 有阶段卡片：阶段框 + 不重复阶段名 —— */
  var c1 = cardOf(g1.id);
  var t1 = c1 ? String(c1.textContent || '') : '';
  ok('B1 卡片顶部写「训练中 · 阶段 1」', t1.indexOf('训练中 · 阶段 1') >= 0, t1.slice(0, 120));
  ok('B2 卡片有累计行（累计 0/1 天）', t1.indexOf('累计 0/1 天') >= 0, t1.slice(0, 160));
  ok('B3 不会出现「阶段 1 · 阶段 1」重复', t1.indexOf('阶段 1 · 阶段 1') < 0, t1.slice(0, 120));
  ok('B4 卡片有进度条 + 百分比 + 全程入口', !!c1 && !!c1.querySelector('.lg-ca-bar')
    && t1.indexOf('已打 0 天') >= 0 && t1.indexOf('0%') >= 0 && t1.indexOf('全程 1 天') >= 0, t1.slice(0, 200));
  ok('B5 卡片有「全程」进入训练页（不再套编辑弹层）', !!c1 && !!c1.querySelector('.lg-card--a [data-act="openLifePhasePage"]'), '');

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
  ok('E3 目标卡渲染出今天的紧凑任务行', html.indexOf('lg-ca-task') >= 0 && html.indexOf('第 1 天') >= 0, html.slice(0, 160));
  ok('E4 四种任务都有类型小字（阅读/书写/专注/链接）', ['阅读', '书写', '专注', '链接'].every(function (s) { return html.indexOf(s) >= 0; })
    && html.indexOf('lg-ca-tmeta') >= 0, html.slice(0, 200));
  ok('E5 任务行不再出现「必做」噪音', html.indexOf('必做') < 0, '');
  ok('E6 圆形勾选框直接写 log（data-act=lifeTrainToggle）', html.indexOf('data-act="lifeTrainToggle"') >= 0 && html.indexOf('lg-ca-check') >= 0, '');
  ok('E7 阅读任务点标题打开正文页', html.indexOf('data-act="openLifeTrainRead"') >= 0, '');
  ok('E8 专注任务小字显示「专注 · 30 分钟」', html.indexOf('专注 · 30 分钟') >= 0, '');
  ok('E9 链接任务自动补 https 且带 target/rel', html.indexOf('href="https://example.com/post"') >= 0
    && html.indexOf('target="_blank"') >= 0 && html.indexOf('rel="noopener noreferrer"') >= 0, '');
  if (typeof lifeTrainCardToggle === 'function') lifeTrainCardToggle(p1.id, today, 'tk_write');
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  var cWr = cardOf(g1.id);
  var htmlWr = cWr ? String(cWr.innerHTML || '') : '';
  ok('E10 书写任务点标题原地展开输入框（带 data-input/data-change 自动存）', htmlWr.indexOf('data-input="lifeTrainBuffer"') >= 0 && htmlWr.indexOf('data-change="lifeTrainAnswer"') >= 0, htmlWr.slice(0, 200));
  if (typeof lifeTrainCardToggle === 'function') lifeTrainCardToggle(p1.id, today, 'tk_write');
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  cNow = cardOf(g1.id);
  ok('E11 「完成今天」不再因必做未勾而禁用（对齐设计稿）', !!cNow && !cNow.querySelector('.lg-ca-btn[disabled]') && html.indexOf('还差') < 0, '');
  ok('E12 卡片不再重复写「累计」（只出现一次）', String(cNow ? cNow.textContent : '').split('累计 0/1 天').length - 1 === 1,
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
  ok('F1 按周训练区显示累计次数与每周频率', htmlW.indexOf('每周 7 次') >= 0
    && /已打卡 1 次 · 累计 1\/\d+ 次/.test(htmlW), htmlW.slice(0, 220));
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
    && restTxt.indexOf('lg-ca-task') < 0 && !cRest.querySelector('.lg-ca-task'), restTxt.slice(0, 200));

  /* —— G 休息额度（不按星期固定）：漏练自动抵扣 + 开始弹层只填天数/休息天数 —— */
  pw.status = 'closed'; pw.closedReason = 'stopped'; pw.endedAt = today;
  var restDaysList = [];
  for (var dI = 1; dI <= 22; dI++) restDaysList.push({ day: dI, title: '第 ' + dI + ' 天', tasks: [{ id: 'rs' + dI, type: 'write', title: '写', required: true }] });
  var yday = addDaysStr(today, -1);
  var prLog = {};
  prLog[yday] = { day: null, checks: {}, answers: {}, doneAt: 0, status: 'rest' };
  var pr = {
    id: 'p_c145_r', uid: 'ph_c145_r', goalId: g1.id, no: 3, name: '阶段 3 · 休息额度',
    mode: 'sequence', totalDays: 22, graceDays: 7, weekdays: [], restWeekdays: [],
    days: restDaysList, status: 'active', closedReason: null, startDate: today, endedAt: null,
    lastSettledDate: today, log: prLog, createdAt: 1, updatedAt: 1
  };
  appData.lifePhases.push(pr);
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  var cR = cardOf(g1.id);
  var rTxt = cR ? String(cR.textContent || '') : '';
  ok('G1 漏练记休息后今天照常出任务，底部写「休息 1/7 天」', rTxt.indexOf('休息 1/7 天') >= 0
    && !!cR.querySelector('.lg-ca-task'), rTxt.slice(0, 200));
  ok('G2 阶段 22 天：卡片有累计行与全程 22 天入口', /累计 0\/\d+ 天/.test(rTxt) && rTxt.indexOf('全程 22 天') >= 0, rTxt.slice(0, 200));

  if (typeof openLifePhaseModal === 'function') {
    openLifePhaseModal('next', g1.id, null);
    var mb = document.getElementById('lifePhaseBody');
    var mTxt = mb ? String(mb.textContent || '') : '';
    ok('G3 开始阶段弹层有「休息天数」和实时训练/休息天数（30 天练 23 天、休 7 天）', mTxt.indexOf('休息天数') >= 0
      && mTxt.indexOf('30 天里练 23 天 · 休息 7 天') >= 0, mTxt.slice(0, 240));
    ok('G4 开始阶段弹层不再出现「内容套数」「推进方式」「每周休息日」', mTxt.indexOf('内容套数') < 0
      && mTxt.indexOf('推进方式') < 0 && mTxt.indexOf('每周休息日') < 0, mTxt.slice(0, 200));
    ok('G5 开始阶段只保留 空白 / 复制上一阶段，不再有导入 JSON', !mb.querySelector('[data-args*="import"]')
      && mTxt.indexOf('导入 JSON') < 0 && mTxt.indexOf('填入示例') < 0, mTxt.slice(0, 200));
    if (typeof closeLifePhaseModal === 'function') closeLifePhaseModal();
  }

  /* —— H 方案 A 训练页：一层到底、每行可展开、管理面板 —— */
  var g2 = mkGoal('g_c145_page', 'C145 训练页目标（临时）');
  var pDays = [];
  for (var pdI = 1; pdI <= 6; pdI++) pDays.push({ day: pdI, title: '第 ' + pdI + ' 课', tasks: [{ id: 'pt' + pdI, type: 'text', title: '读第 ' + pdI + ' 课', text: '正文', required: true }] });
  var pg2 = {
    id: 'p_c145_page', uid: 'ph_c145_page', goalId: g2.id, no: 1, name: '阶段 1 · 训练页',
    mode: 'sequence', totalDays: 6, graceDays: 2, weekdays: [], restWeekdays: [], days: pDays,
    status: 'active', closedReason: null, startDate: today, endedAt: null, lastSettledDate: today,
    log: {}, createdAt: 1, updatedAt: 1
  };
  appData.lifePhases.push(pg2);
  if (typeof openLifePhasePage === 'function') openLifePhasePage(g2.id, false);
  var ppb = document.getElementById('lifePhasePageBody');
  var ppTxt = ppb ? String(ppb.textContent || '') : '';
  ok('H1 训练页渲染阶段概览 + 全程 6 天列表', !!ppb && /全程 6 天/.test(ppTxt) && ppb.querySelectorAll('.lg-pp-day').length === 6, ppTxt.slice(0, 160));
  ok('H2 今天那一行默认展开并显示任务', !!ppb && ppb.querySelector('.lg-pp-day.today.open') && ppTxt.indexOf('读第 1 课') >= 0, ppTxt.slice(0, 200));
  ok('H3 管理面板默认收起', !!ppb && !ppb.querySelector('.lg-pp-manage'), '');
  if (typeof lifePhasePageManage === 'function') lifePhasePageManage();
  var ppb2 = document.getElementById('lifePhasePageBody');
  ok('H4 点「管理」展开管理项（编辑/批量/下一阶段/结束/导出）', !!ppb2 && !!ppb2.querySelector('.lg-pp-manage')
    && String(ppb2.textContent).indexOf('学习') < 0 && String(ppb2.textContent).indexOf('批量管理') >= 0
    && String(ppb2.textContent).indexOf('导出训练计划 JSON') >= 0, ppb2 ? String(ppb2.textContent).slice(0, 200) : '');
  if (typeof lifePhasePageDay === 'function') lifePhasePageDay(2);
  var ppb3 = document.getElementById('lifePhasePageBody');
  ok('H5 点其他天原地展开任务，不弹第二层', !!ppb3 && ppb3.querySelectorAll('.lg-pp-day.open').length === 1
    && String(ppb3.textContent || '').indexOf('读第 3 课') >= 0, ppb3 ? String(ppb3.textContent).slice(0, 200) : '');
  if (typeof closeLifePhasePage === 'function') closeLifePhasePage();

  /* —— I 编辑弹层：批量添加（选范围 + # 编号）/ 复制某天 / 多选删除 —— */
  if (typeof openLifePhaseEdit === 'function') openLifePhaseEdit(pg2.id);
  ok('I1 编辑弹层打开且有批量添加入口', !!document.getElementById('lifePhaseEditBody')
    && !!document.querySelector('[data-act="lifePhaseEditBatchToggle"]'), '');
  if (typeof lifePhaseEditBatchToggle === 'function') lifePhaseEditBatchToggle();
  if (typeof lifePhaseEditBatchType === 'function') lifePhaseEditBatchType('text');
  if (typeof lifePhaseEditBatchField === 'function') lifePhaseEditBatchField('title', '看网课第 # 节');
  /* R9：按重复规则选天（interval 从第 2 天起每隔 1 天 = 中间空 1 天 → 命中第 2、4、6 天） */
  if (typeof lifePhaseEditBatchRuleMode === 'function') lifePhaseEditBatchRuleMode('interval');
  if (typeof lifePhaseEditBatchRuleFrom === 'function') lifePhaseEditBatchRuleFrom(2);
  if (typeof lifePhaseEditBatchRuleIv === 'function') lifePhaseEditBatchRuleIv(1);
  if (typeof lifePhaseEditBatchNum === 'function') lifePhaseEditBatchNum('startNo', 1);
  var iBody = document.getElementById('lifePhaseEditBody');
  ok('I2a 规则实时预览：将写入第 2、4、6 天（共 3 天）', !!iBody && String(iBody.textContent || '').indexOf('将写入第 2、4、6 天（共 3 天）') >= 0,
    iBody ? String(iBody.textContent).slice(0, 200) : '');
  if (typeof lifePhaseEditBatchApply === 'function') lifePhaseEditBatchApply();
  var bDays = (_phEdit && _phEdit.days) || [];
  ok('I2 批量按规则写入第 2、4、6 天，标题按 # 递增', bDays.length === 6
    && bDays[0].tasks.length === 1 && bDays[1].tasks.length === 2 && bDays[2].tasks.length === 1 && bDays[3].tasks.length === 2
    && bDays[4].tasks.length === 1 && bDays[5].tasks.length === 2
    && bDays[1].tasks[1].title === '看网课第 1 节' && bDays[3].tasks[1].title === '看网课第 2 节' && bDays[5].tasks[1].title === '看网课第 3 节',
    JSON.stringify(bDays.map(function (d) { return d.tasks.map(function (x) { return x.title; }); })));
  if (typeof lifePhaseEditBatchToggle === 'function') lifePhaseEditBatchToggle();
  if (typeof lifePhaseEditBatchMode === 'function') lifePhaseEditBatchMode('copy');
  if (typeof lifePhaseEditBatchNum === 'function') lifePhaseEditBatchNum('srcDay', 3);
  /* 复制目标：interval 从第 5 天起每隔 6 天 → 6 天里只命中第 5 天 */
  if (typeof lifePhaseEditBatchRuleMode === 'function') lifePhaseEditBatchRuleMode('interval');
  if (typeof lifePhaseEditBatchRuleFrom === 'function') lifePhaseEditBatchRuleFrom(5);
  if (typeof lifePhaseEditBatchRuleIv === 'function') lifePhaseEditBatchRuleIv(6);
  if (typeof lifePhaseEditBatchApply === 'function') lifePhaseEditBatchApply();
  var cDays = (_phEdit && _phEdit.days) || [];
  ok('I3 复制第 3 天到第 5 天（只复制 1 条）', cDays[4].tasks.length === 2
    && cDays[4].tasks[1].title === '读第 3 课' && cDays[5].tasks.length === 2,
    JSON.stringify(cDays.map(function (d) { return d.tasks.length; })));
  var iBodyPre = document.getElementById('lifePhaseEditBody');
  ok('I4a 工具按钮是「批量删除任务」（不是删天）', !!iBodyPre
    && String(iBodyPre.textContent || '').indexOf('批量删除任务') >= 0
    && String(iBodyPre.textContent || '').indexOf('批量删除天数') < 0, '');
  if (typeof lifePhaseEditSelectToggle === 'function') lifePhaseEditSelectToggle();
  var iBodySel = document.getElementById('lifePhaseEditBody');
  ok('I4b 进入任务多选：展开所有天、每条任务一个勾选行（可全选）', !!iBodySel
    && iBodySel.querySelectorAll('.lg-ph-tsel').length === (cDays.reduce(function (n, d) { return n + d.tasks.length; }, 0))
    && String(iBodySel.textContent || '').indexOf('已选 0 条任务') >= 0
    && String(iBodySel.textContent || '').indexOf('全选') >= 0,
    iBodySel ? String(iBodySel.textContent || '').slice(0, 120) : '');
  if (typeof lifePhaseEditSelTask === 'function') {
    lifePhaseEditSelTask(1, 0); lifePhaseEditSelTask(1, 1);
    lifePhaseEditSelTask(5, 0); lifePhaseEditSelTask(5, 1);
    lifePhaseEditSelTask(3, 1); lifePhaseEditSelTask(3, 1); /* 点两下 = 取消勾选 */
  }
  ok('I4c 跨天勾 4 条任务（第 2 天 2 条 + 第 6 天 2 条），再点一下可取消',
    String((document.getElementById('lifePhaseEditBody') || {}).textContent || '').indexOf('已选 4 条任务') >= 0,
    String((document.getElementById('lifePhaseEditBody') || {}).textContent || '').slice(0, 120));
  if (typeof lifePhaseEditDeleteSelected === 'function') lifePhaseEditDeleteSelected();
  var dDays = (_phEdit && _phEdit.days) || [];
  ok('I4 多选删除 4 条任务：天数仍是 6 天，第 2、6 天变 0 项、第 4 天剩 2 项（未保存前阶段未动）',
    dDays.length === 6 && dDays[1].tasks.length === 0 && dDays[3].tasks.length === 2 && dDays[5].tasks.length === 0
    && appData.lifePhases.filter(function (x) { return x.id === pg2.id; })[0].days[1].tasks.length === 1,
    JSON.stringify(dDays.map(function (d) { return d.tasks.length; })));
  if (typeof lifePhaseEditSelAll === 'function') { lifePhaseEditSelAll(); lifePhaseEditSelAll(); }
  ok('I4d 全选后反选回空（已选 0 条任务）；确认不删天',
    (_phEdit && Object.keys(_phEdit.sel || {}).length === 0) && dDays.length === 6, '');
  if (typeof lifePhaseSaveEdit === 'function') lifePhaseSaveEdit();
  var savedP = appData.lifePhases.filter(function (x) { return x.id === pg2.id; })[0] || {};
  var savedTaskN = (savedP.days || []).reduce(function (n, d) { return n + ((d && d.tasks) || []).length; }, 0);
  ok('I5 保存后：仍 6 天、总任务从 10 变 6（删了 4 条任务）',
    (savedP.days || []).length === 6 && savedP.totalDays === 6 && savedTaskN === 6 && savedP.days[1].tasks.length === 0,
    JSON.stringify([savedP.totalDays, savedTaskN]));
  if (typeof closeLifePhaseEditModal === 'function') closeLifePhaseEditModal();

  /* —— J 习惯目标只记累计次数，没有「应打 N 次」和百分比 —— */
  var hb = { id: 'h_c145', name: '喝水', freqPerWeek: 7 };
  appData.habits = appData.habits || [];
  appData.habits.push(hb);
  if (!appData.habitLogs) appData.habitLogs = {};
  appData.habitLogs.h_c145 = [today, today, (function () { return addDaysStr(today, -1); })()];
  var gh = { id: 'g_c145_habit', uid: 'lg_g_c145_habit', title: 'C145 习惯目标（临时）', progressSource: 'habit',
    habitId: 'h_c145', horizon: 'year', status: 'active', startDate: '2026-01-01', targetDate: today.slice(0, 4) + '-12-31', milestones: [] };
  appData.lifeGoals.push(gh); appData.lifeGoalOrder.push(gh.uid);
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  var hc = cardOf(gh.id);
  var hcTxt = hc ? String(hc.textContent || '') : '';
  ok('J1 习惯卡只显示累计次数（同一天重复只算一次）', hcTxt.indexOf('累计打卡') >= 0 && hcTxt.indexOf('2') >= 0
    && hcTxt.indexOf('本周') >= 0, hcTxt.slice(0, 160));
  ok('J2 习惯卡没有百分比和「要打几次」', !hc.querySelector('.lg-pct') && hcTxt.indexOf('%') < 0
    && hcTxt.indexOf('应打') < 0 && hcTxt.indexOf('待衡量') < 0, hcTxt.slice(0, 160));
  ok('J3 习惯卡不出现「不用定目标次数」废话标签', hcTxt.indexOf('不用定目标次数') < 0
    && !hc.querySelector('.lg-habitcard-tag'), hcTxt.slice(0, 160));

  /* —— K 阶段切换 / 复训 / 不限时开关 / 休息额度用完的处理 —— */
  var g3 = mkGoal('g_c145_switch', 'C145 阶段切换目标（临时）');
  function kLog(n, startOffset) {
    var o = {};
    for (var i = 0; i < n; i++) o[addDaysStr(today, -(startOffset || 0) - n + i)] = { day: i + 1, checks: {}, answers: {}, doneAt: 1, status: 'done' };
    return o;
  }
  function kDaysN(n) {
    var arr = [];
    for (var i = 1; i <= n; i++) arr.push({ day: i, title: '训练第 ' + i + ' 天', tasks: [{ id: 'kt' + i, type: 'text', title: '读第 ' + i + ' 节', text: '正文', required: true }] });
    return arr;
  }
  var kp1 = {
    id: 'p_c145_k1', uid: 'ph_k1', goalId: g3.id, no: 1, name: '阶段 1', mode: 'sequence',
    totalDays: 3, graceDays: 0, pace: 'quota', weekdays: [], restWeekdays: [], days: kDaysN(3),
    status: 'completed', closedReason: null, startDate: '2026-11-01', endedAt: '2026-11-03',
    lastSettledDate: '2026-11-03', log: kLog(3, 40), createdAt: 1, updatedAt: 1
  };
  appData.lifePhases.push(kp1);
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  var c3 = cardOf(g3.id);
  var t3 = c3 ? String(c3.textContent || '') : '';
  ok('K1 阶段完成后卡片显示「已完成」+「复训这个阶段」，不再退回「还没开始训练」',
    t3.indexOf('已完成') >= 0 && t3.indexOf('复训这个阶段') >= 0 && t3.indexOf('还没开始训练') < 0
    && !!c3.querySelector('[data-act="lifePhaseRetrain"]'), t3.slice(0, 200));

  /* 训练页：有阶段切换条；查看旧阶段；复训 */
  if (typeof openLifePhasePage === 'function') openLifePhasePage(g3.id, false);
  var kp1Body = document.getElementById('lifePhasePageBody');
  var kp1Txt = kp1Body ? String(kp1Body.textContent || '') : '';
  ok('K2 训练页底部有「复训这个阶段」', !!document.getElementById('lifePhasePageFoot')
    && String(document.getElementById('lifePhasePageFoot').textContent || '').indexOf('复训这个阶段') >= 0
    && kp1Txt.indexOf('这个阶段已完成') >= 0, kp1Txt.slice(0, 200));
  if (typeof closeLifePhasePage === 'function') closeLifePhasePage();

  /* 休息额度用完停下的阶段：卡片 + 训练页横幅 */
  var kp2 = {
    id: 'p_c145_k2', uid: 'ph_k2', goalId: g3.id, no: 2, name: '阶段 2', mode: 'sequence',
    totalDays: 5, graceDays: 1, pace: 'quota', weekdays: [], restWeekdays: [], days: kDaysN(5),
    status: 'closed', closedReason: 'failed', startDate: '2026-12-01', endedAt: addDaysStr(today, -1),
    lastSettledDate: addDaysStr(today, -1), log: kLog(1, 2), createdAt: 1, updatedAt: 1
  };
  appData.lifePhases.push(kp2);
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  var c3b = cardOf(g3.id);
  var t3b = c3b ? String(c3b.textContent || '') : '';
  ok('K3 额度用完的阶段卡片写「休息额度用完了」+「继续这个阶段」',
    t3b.indexOf('休息额度用完了') >= 0 && t3b.indexOf('继续这个阶段') >= 0 && !!c3b.querySelector('[data-act="lifePhaseResume"]'), t3b.slice(0, 200));
  if (typeof openLifePhasePage === 'function') openLifePhasePage(g3.id, false);
  var kp2Body = document.getElementById('lifePhasePageBody');
  var kp2Txt = kp2Body ? String(kp2Body.textContent || '') : '';
  ok('K4 训练页对停下的阶段给横幅：接着练（保留打卡）/ 从头重来（清空打卡）',
    !!kp2Body && kp2Txt.indexOf('休息额度用完了') >= 0 && kp2Txt.indexOf('接着练') >= 0
    && kp2Txt.indexOf('从头重来') >= 0 && !!kp2Body.querySelector('.lg-pp-banner'), kp2Txt.slice(0, 240));
  if (typeof closeLifePhasePage === 'function') closeLifePhasePage();

  /* 再来一个进行中的阶段：切换条 + 查看旧阶段 + 切回去 */
  var kp3 = {
    id: 'p_c145_k3', uid: 'ph_k3', goalId: g3.id, no: 3, name: '阶段 3', mode: 'sequence',
    totalDays: 3, graceDays: 0, pace: 'quota', weekdays: [], restWeekdays: [], days: kDaysN(3),
    status: 'active', closedReason: null, startDate: today, endedAt: null,
    lastSettledDate: today, log: {}, createdAt: 1, updatedAt: 1
  };
  appData.lifePhases.push(kp3);
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  if (typeof openLifePhasePage === 'function') openLifePhasePage(g3.id, false);
  var kp3Body = document.getElementById('lifePhasePageBody');
  var chips = kp3Body ? kp3Body.querySelectorAll('.lg-pp-phchip') : [];
  ok('K5 训练页有阶段切换条（3 个阶段都在，进行中的带 live 标）', chips.length === 3
    && !!kp3Body.querySelector('.lg-pp-phchip.live'), chips.length);
  if (typeof lifePhasePageSelect === 'function') lifePhasePageSelect(kp1.id);
  var kp4Body = document.getElementById('lifePhasePageBody');
  var kp4Txt = kp4Body ? String(kp4Body.textContent || '') : '';
  ok('K6 点旧阶段 chip 就能回看那个阶段（不封存），并提示切过来会先暂停当前阶段',
    kp4Txt.indexOf('阶段 1 · 完成') >= 0 && kp4Txt.indexOf('现在在练的是') >= 0
    && !!kp4Body.querySelector('.lg-pp-switchnote'), kp4Txt.slice(0, 220));
  if (typeof lifePhasePageSwitch === 'function') lifePhasePageSwitch(kp1.id, 1);
  var kp1Now = appData.lifePhases.filter(function (x) { return x.id === kp1.id; })[0] || {};
  var kp3Now = appData.lifePhases.filter(function (x) { return x.id === kp3.id; })[0] || {};
  ok('K7 复训已完成阶段：清空打卡重新 active，原来的进行中阶段被暂停',
    kp1Now.status === 'active' && Object.keys(kp1Now.log || {}).length === 0 && kp1Now.startDate === today
    && kp3Now.status === 'closed' && kp3Now.closedReason === 'stopped', JSON.stringify([kp1Now.status, kp1Now.startDate, kp3Now.status]));

  /* 继续停下的阶段：保留已有打卡 */
  if (typeof lifePhasePageSelect === 'function') lifePhasePageSelect(kp2.id);
  if (typeof lifePhasePageSwitch === 'function') lifePhasePageSwitch(kp2.id, 0);
  var kp2Now = appData.lifePhases.filter(function (x) { return x.id === kp2.id; })[0] || {};
  var kp1Now2 = appData.lifePhases.filter(function (x) { return x.id === kp1.id; })[0] || {};
  ok('K8 接着练停下的阶段：打卡保留（1 天）、状态回 active，刚才的阶段暂停',
    kp2Now.status === 'active' && kp2Now.closedReason === null && Object.keys(kp2Now.log || {}).length === 1
    && kp2Now.lastSettledDate === addDaysStr(today, -1) && kp1Now2.status === 'closed',
    JSON.stringify([kp2Now.status, Object.keys(kp2Now.log || {}).length, kp1Now2.status]));
  if (typeof closeLifePhasePage === 'function') closeLifePhasePage();

  /* 编辑页：阶段节奏开关（不限时）+ 保存 */
  if (typeof openLifePhaseEdit === 'function') openLifePhaseEdit(kp2.id);
  if (typeof lifePhaseEditToggleSet === 'function') lifePhaseEditToggleSet();
  var edBody = document.getElementById('lifePhaseEditBody');
  var edTxt = edBody ? String(edBody.textContent || '') : '';
  ok('K9 编辑设置里有「阶段节奏」开关（按休息额度 / 不限时 · 无挑战周期）',
    edTxt.indexOf('阶段节奏') >= 0 && edTxt.indexOf('不限时 · 无挑战周期') >= 0, edTxt.slice(0, 200));
  ok('K9b 编辑设置里没有「推进方式 / 按周循环 / 内容套数」', edTxt.indexOf('推进方式') < 0
    && edTxt.indexOf('按周循环') < 0 && edTxt.indexOf('内容套数') < 0, edTxt.slice(0, 240));
  if (typeof lifePhaseEditPace === 'function') lifePhaseEditPace('free');
  var edTxt2 = String((document.getElementById('lifePhaseEditBody') || {}).textContent || '');
  ok('K10 切到不限时后隐藏「休息天数」，显示不设挑战周期说明',
    edTxt2.indexOf('休息天数') < 0 && edTxt2.indexOf('不设挑战周期') >= 0, edTxt2.slice(0, 200));
  if (typeof lifePhaseSaveEdit === 'function') lifePhaseSaveEdit();
  var kp2Saved = appData.lifePhases.filter(function (x) { return x.id === kp2.id; })[0] || {};
  ok('K11 保存后阶段 pace=free（不限时）', kp2Saved.pace === 'free', kp2Saved.pace);
  if (typeof closeLifePhaseEditModal === 'function') closeLifePhaseEditModal();
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  var c3c = cardOf(g3.id);
  ok('K12 不限时阶段卡片标「不限时」', !!c3c && String(c3c.textContent || '').indexOf('不限时') >= 0,
    c3c ? String(c3c.textContent || '').slice(0, 120) : '');

  /* 开始阶段弹层：不限时开关 → 创建 30 天 free 阶段（不扣休息额度） */
  if (typeof openLifePhaseModal === 'function') openLifePhaseModal('next', g3.id, null);
  var smBody = document.getElementById('lifePhaseBody');
  var smTxt = smBody ? String(smBody.textContent || '') : '';
  ok('K15 开始阶段弹层有「不限时 · 无挑战周期」开关', !!smBody && smTxt.indexOf('阶段节奏') >= 0
    && smTxt.indexOf('不限时 · 无挑战周期') >= 0 && smTxt.indexOf('休息天数') >= 0, smTxt.slice(0, 220));
  if (typeof lifePhaseStartPace === 'function') lifePhaseStartPace('free');
  var smTxt2 = String((document.getElementById('lifePhaseBody') || {}).textContent || '');
  ok('K16 选不限时：隐藏休息天数、只按 30 天内容算', smTxt2.indexOf('休息天数') < 0
    && smTxt2.indexOf('不设挑战周期') >= 0 && smTxt2.indexOf('30 天') >= 0, smTxt2.slice(0, 220));
  var smFoot = String((document.getElementById('lifePhaseFoot') || {}).textContent || '');
  ok('K16b 创建弹层有「创建后」二选一，默认先保存草稿（不显示押金挑战，按钮=保存草稿）',
    smTxt2.indexOf('创建后') >= 0 && smTxt2.indexOf('先保存，填完再开始') >= 0 && smTxt2.indexOf('金币挑战') < 0
    && smFoot.indexOf('保存草稿') >= 0, smTxt2.slice(-160) + ' / ' + smFoot);
  if (typeof lifePhaseStartNext === 'function') lifePhaseStartNext();
  var kNew = appData.lifePhases.filter(function (x) { return x && x.goalId === g3.id && x.no === 4; })[0] || {};
  ok('K17 默认保存草稿：30 天不限时骨架、不计进度、不开始 D1、不扣押金',
    kNew.pace === 'free' && kNew.totalDays === 30 && (kNew.days || []).length === 30 && kNew.graceDays === 0
    && kNew.status === 'draft' && !kNew.startDate && !kNew.deposit,
    JSON.stringify([kNew.pace, kNew.totalDays, kNew.graceDays, kNew.status, kNew.startDate]));
  /* 先把正在进行的旧阶段停下，草稿才能开始（同一目标只允许一个进行中） */
  appData.lifePhases.forEach(function (x) { if (x && x.goalId === g3.id && x.status === 'active') { x.status = 'closed'; x.closedReason = 'stopped'; x.endedAt = today; } });
  if (typeof lifePhaseActivate === 'function') lifePhaseActivate(kNew.id);
  var stBody = String((document.getElementById('lifePhaseBody') || {}).textContent || '');
  var stTitle = String((document.getElementById('lifePhaseTitle') || {}).textContent || '');
  ok('K17b 点「开始这一阶段」先弹确认（天数/内容填充数/押金挑战）',
    stTitle.indexOf('开始这个阶段') >= 0 && stBody.indexOf('已填内容') >= 0 && stBody.indexOf('金币挑战') >= 0,
    stTitle + ' / ' + stBody.slice(0, 200));
  if (typeof lifePhaseActivateConfirm === 'function') lifePhaseActivateConfirm();
  ok('K17c 确认后才开始：status=active、startDate=今天',
    kNew.status === 'active' && kNew.startDate === today && kNew.lastSettledDate === addDaysStr(today, -1),
    JSON.stringify([kNew.status, kNew.startDate, kNew.lastSettledDate]));

  /* 打完最后一天 → 自动标阶段完成；撤销能退回 active */
  var kpDone = {
    id: 'p_c145_kdone', uid: 'ph_kdone', goalId: g3.id, no: 5, name: '阶段 5', mode: 'sequence',
    totalDays: 1, graceDays: 0, pace: 'quota', weekdays: [], restWeekdays: [], days: kDaysN(1),
    status: 'active', closedReason: null, startDate: today, endedAt: null,
    lastSettledDate: today, log: {}, createdAt: 1, updatedAt: 1
  };
  appData.lifePhases.forEach(function (x) { if (x && x.goalId === g3.id && x.status === 'active') { x.status = 'closed'; x.closedReason = 'stopped'; } });
  appData.lifePhases.push(kpDone);
  if (typeof lifeTrainConfirmDone === 'function') lifeTrainConfirmDone(g3.id, kpDone.id, today);
  var kdNow = appData.lifePhases.filter(function (x) { return x.id === kpDone.id; })[0] || {};
  ok('K13 打完最后一天：阶段自动标 completed，endAt=今天', kdNow.status === 'completed' && kdNow.endedAt === today, kdNow.status);
  if (typeof lifePhaseUndoNow === 'function') lifePhaseUndoNow();
  var kdBack = appData.lifePhases.filter(function (x) { return x.id === kpDone.id; })[0] || {};
  ok('K14 撤销完成今天：阶段状态退回 active', kdBack.status === 'active' && kdBack.endedAt === null, kdBack.status);
  if (typeof closeLifePhaseModal === 'function') closeLifePhaseModal();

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
