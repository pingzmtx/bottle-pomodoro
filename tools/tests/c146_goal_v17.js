/* C146 —— 1.7 目标体系升级（R1–R9）的渲染与纯逻辑冒烟

   只做「能跑通 + 关键文案/口径在」的窄断言，详细口径由 node 单测
   （check_life_phases.js 的 lifeBatchPickDays、unit_pure 的 cnWeekdayOf）钉住。
     A R1 本周重点头部「今天 M/D 周X」
     B R2 记录聚合（只列有记录的天、倒序、partial 不计、备忘归天）+ 记录块可渲染
     C R3 年复盘：这一年（旧版恢复）/ 目标结局 / 回看合一 / KISS / 下一年 都能渲染
     D R4 下一年九宫格可查看/可新增（lifeGridFutureHtml）
     E R8 进度口径多选归一（manual 互斥 / 旧值回退）
     F R6 年度全部目标了结判定
     G R7 押金档位文案（≥30 天且 ≥21 训练日 → 150，否则 105）
   ★ 不写 appData，不改状态；_rv.step 临时改完恢复。
*/
(function () {
  var R = [];
  function ok(name, cond, detail) {
    R.push([name, !!cond, detail === undefined ? '' : String(detail)]);
  }

  /* R1 本周重点旁「今天」 */
  try {
    var today = getTodayStr();
    var wk = (typeof cnWeekdayOf === 'function') ? cnWeekdayOf(today) : '';
    var wHtml = (typeof renderLifeWeekHtml === 'function') ? renderLifeWeekHtml() : '';
    var md = Number(today.slice(5, 7)) + '/' + Number(today.slice(8, 10));
    ok('R1 本周重点头部显示「今天 M/D 周X」', !!wk && wHtml.indexOf('lw-today') >= 0 && wHtml.indexOf('今天 ' + md + ' ' + wk) >= 0,
      (wHtml || '').slice(0, 160));
  } catch (e) { ok('R1 本周重点头部显示「今天 M/D 周X」', false, String(e)); }

  /* R2 记录聚合纯函数 */
  try {
    var TFRecall = window.TFRecall || (window.TFGoal && TFGoal.lifeRecallBuild ? TFGoal : null);
    var rec = {
      diaries: { '2026-05-03': { review: { progress: '复习了数学' } } },
      records: [{ startTime: new Date(2026, 4, 2, 10, 0, 0).getTime(), effectiveSeconds: 1500, type: 'full', pomos: 1, taskName: '读书' }],
      todoDoneLog: { '2026-05-01': [{ title: '交作业', partial: false }, { title: '半截', partial: true }] },
      memos: [{ text: '买牛奶', ts: new Date(2026, 4, 1, 9, 0, 0).getTime() }],
      todos: [], today: '2026-05-09'
    };
    var built = (TFRecall && typeof TFRecall.lifeRecallBuild === 'function')
      ? TFRecall.lifeRecallBuild(rec, 'month', '2026-05') : [];
    ok('R2 只列有记录的天、倒序、partial 不计、备忘归天', built.length === 3
      && built[0].day === '2026-05-03' && built[1].day === '2026-05-02' && built[2].day === '2026-05-01'
      && built[1].focus.minutes === 25 && built[1].focus.pomo === 1
      && built[2].doneTodos.length === 1 && built[2].doneTodos[0] === '交作业'
      && built[2].memos.length === 1 && built[2].memos[0] === '买牛奶'
      && built[0].diary.length >= 1,
      JSON.stringify(built).slice(0, 300));
    var cb = (typeof lifeRecallBlockHtml === 'function') ? lifeRecallBlockHtml('month', '2026-05') : '';
    ok('R2 月复盘记录块是可折叠 details', cb.indexOf('<details class="rec-block"') >= 0
      && cb.indexOf('这段时间的记录 · ') >= 0 && cb.indexOf('</details>') >= 0, String(cb).slice(0, 140));
  } catch (e) { ok('R2 记录聚合', false, String(e)); }

  /* R3 年复盘：选周期 + 这一年 + 目标结局 + 回看 + N 领域 + KISS + 下一年 + 汇总 */
  try {
    var N = (_rv.areaIds || []).length;
    var total = (typeof _rvTotal === 'function') ? _rvTotal({ cadence: 'year' }) : -1;
    ok('R3 年复盘总步数 = 领域数 + 6（最后一页直接保存，没有汇总页）', total === N + 6, total + ' / N=' + N);
    var bakStep = _rv.step;
    var seen = {};
    [1, 2, 3, 4 + N, 5 + N].forEach(function (st) {
      _rv.step = st;
      try {
        var h = rvYearStepHtml({ period: '2026', year: { kiss: {} } });
        seen[st] = (typeof h === 'string' && h.indexOf('<div class="rv-step">') >= 0) ? h : '';
      } catch (e1) { seen[st] = ''; }
    });
    _rv.step = bakStep;
    ok('R3 年复盘：这一年（旧版恢复）+ 目标结局 + 回看合一 + KISS + 下一年',
      !!seen[1] && seen[1].indexOf('关键词与寄语') >= 0 && seen[1].indexOf('rv-sat-b') >= 0
      && seen[1].indexOf('每个月记得住的一件事') >= 0 && seen[1].indexOf('最深刻的一个教训') >= 0
      && !!seen[2] && seen[2].indexOf('目标与结局') >= 0
      && !!seen[3] && seen[3].indexOf('留下了什么') >= 0 && seen[3].indexOf('rec-block') < 0
      && (seen[3].indexOf('rec-tl') >= 0 || seen[3].indexOf('没有可回看的月份') >= 0)
      && String(rvYearRecallHtml).indexOf('rvJumpDiary') >= 0 && String(rvYearRecallHtml).indexOf('rvJumpLog') >= 0
      && String(rvYearRecallHtml).indexOf('_rvRecallDayHtml') >= 0
      && !!seen[4 + N] && seen[4 + N].indexOf('KISS') >= 0
      && !!seen[5 + N] && seen[5 + N].indexOf('2027') >= 0,
      [1, 2, 3, 4 + N, 5 + N].map(function (i) { return (seen[i] || '').length; }).join(','));
    ok('R3 回看不再拆成两屏（无独立时间线渲染函数）', typeof rvYearTimelineHtml === 'undefined');
    ok('R3 领域目标清单有渲染入口（rvAreaGoalsHtml）', typeof rvAreaGoalsHtml === 'function'
      && String(rvAreaGoalsHtml).indexOf('rv-ag') >= 0);
    ok('R3 复盘「日记 › / 日志 ›」改为弹窗内预览（不关窗、不跳日志页）',
      String(rvJumpToLog).indexOf("rvPeekOpen('diary'") >= 0
      && String(rvJumpLogFilter).indexOf("rvPeekOpen('log'") >= 0
      && String(rvOpenLogRange).indexOf("rvPeekOpen('log'") >= 0
      && String(rvJumpToLog).indexOf('switchView') < 0
      && String(rvJumpLogFilter).indexOf('closeModal') < 0);
    ok('R3 传记「看整月」与总览月份筛选入口在', typeof bioCalMonth === 'function'
      && typeof changeOverviewDiaryMonth === 'function' && typeof toggleOverviewAllJump === 'function'
      && !!document.getElementById('overviewAllJump') && !!document.getElementById('ovAllJumpBtn')
      && !document.getElementById('overviewMonthSel'));
  } catch (e) { ok('R3 年复盘屏', false, String(e)); }

  /* R4 下一年九宫格可看可加 */
  try {
    var fy = String(Number(getTodayStr().slice(0, 4)) + 1);
    var fh = (typeof lifeGridFutureHtml === 'function') ? lifeGridFutureHtml(fy) : '';
    ok('R4 下一年九宫格：关键词/寄语可编辑 + 未开始文案', fh.indexOf(fy + ' 年的关键词') >= 0
      && fh.indexOf('lgridThemeIn') >= 0 && fh.indexOf('data-input="lifeGridNote"') >= 0
      && fh.indexOf(fy + ' 年 · 还没开始') >= 0, String(fh).slice(0, 160));
  } catch (e) { ok('R4 下一年九宫格', false, String(e)); }

  /* R8 进度口径多选归一 */
  try {
    var TFG = window.TFGoal;
    var s1 = TFG.lifeGoalSources({ progressSources: ['milestone', 'habit'] });
    var s2 = TFG.lifeGoalSources({ progressSources: ['milestone', 'manual'] });
    var s3 = TFG.lifeGoalSources({ progressSource: 'plan' });
    var s4 = TFG.lifeGoalSources({ progressSources: ['measure', 'measure', 'bad'] });
    ok('R8 多选保留多项 / manual 互斥 / 旧单值回退', JSON.stringify(s1) === '["milestone","habit"]'
      && JSON.stringify(s2) === '["manual"]' && JSON.stringify(s3) === '["plan"]'
      && JSON.stringify(s4) === '["measure"]',
      JSON.stringify([s1, s2, s3, s4]));
    ok('R8 lifeGoalHasSource 与归一结果一致', TFG.lifeGoalHasSource({ progressSources: ['milestone', 'habit'] }, 'habit') === true
      && TFG.lifeGoalHasSource({ progressSources: ['milestone', 'habit'] }, 'plan') === false);
  } catch (e) { ok('R8 多选口径', false, String(e)); }

  /* R6 年度目标全部了结判定 */
  try {
    var TFG2 = window.TFGoal;
    var y = getTodayStr().slice(0, 4);
    var done = { lifeGoals: [{ horizon: 'year', status: 'achieved', startDate: y + '-01-01' }] };
    var half = { lifeGoals: [{ horizon: 'year', status: 'achieved', startDate: y + '-01-01' }, { horizon: 'year', status: 'active', startDate: y + '-01-01' }] };
    var none = { lifeGoals: [] };
    ok('R6 全部年度目标了结（无 active 且至少 1 件做成）才可领奖',
      TFG2.lifeYearAllDone(done, y, getTodayStr()) === true
      && TFG2.lifeYearAllDone(half, y, getTodayStr()) === false
      && TFG2.lifeYearAllDone(none, y, getTodayStr()) === false);
  } catch (e) { ok('R6 年度奖励判定', false, String(e)); }

  /* R7 押金档位文案 */
  try {
    /* 30 天整（含 7 天休息 = 练 23 天）也是挑战档 → 150；29 天没有休息 → 105 */
    var h150 = (typeof lifePhaseDepositChoiceHtml === 'function') ? lifePhaseDepositChoiceHtml('quota', 30, 7) : '';
    var h105 = (typeof lifePhaseDepositChoiceHtml === 'function') ? lifePhaseDepositChoiceHtml('quota', 29, 0) : '';
    ok('R7 押金：总跨度 ≥30 且训练日 ≥21 返 150（30 天整也算），其余返 105',
      h150.indexOf('完成返 150') >= 0 && h150.indexOf('押 100 🪙') >= 0
      && h105.indexOf('完成返 105') >= 0 && h105.indexOf('失败或中途放弃退 50') >= 0
      && lifePhaseDepositPlan({ totalDays: 23, graceDays: 7, pace: 'quota' }).reward === 150,
      String(h150).slice(0, 120));
  } catch (e) { ok('R7 押金文案', false, String(e)); }

  /* 总览「全部日记」月份筛选 = cal-jump 面板（年 ‹ › + 12 个月 + 全部），不是下拉框 */
  try {
    overviewMonthFilter = '';
    overviewAllJumpOpen = false;
    overviewAllJumpYear = Number(getTodayStr().slice(0, 4));
    toggleOverviewAllJump();
    var jbox = document.getElementById('overviewAllJump');
    ok('总览月份筛选：点开 cal-jump 面板（年 + 1..12 月 + 全部）',
      !!jbox && jbox.style.display === 'block' && jbox.innerHTML.indexOf('cal-jump-line') >= 0
      && jbox.innerHTML.indexOf('overviewAllPickMonth(1)') >= 0 && jbox.innerHTML.indexOf('overviewAllPickMonth(12)') >= 0
      && jbox.innerHTML.indexOf('overviewAllPickAll()') >= 0 && jbox.innerHTML.indexOf('上年') >= 0,
      jbox ? jbox.innerHTML.slice(0, 140) : 'no-box');
    overviewAllPickMonth(10);
    ok('总览月份筛选：选 10 月后筛选值 = YYYY-10，按钮文案跟着变，面板收起',
      overviewMonthFilter === (overviewAllJumpYear + '-10') && overviewAllJumpOpen === false
      && document.getElementById('ovAllJumpLbl').textContent === (overviewAllJumpYear + '年10月')
      && document.getElementById('overviewAllJump').style.display === 'none',
      overviewMonthFilter + ' / ' + document.getElementById('ovAllJumpLbl').textContent);
    overviewAllPickAll();
    ok('总览月份筛选：点「全部」回到全部月份', overviewMonthFilter === ''
      && document.getElementById('ovAllJumpLbl').textContent === '全部月份');
  } catch (e) { ok('总览月份筛选（cal-jump）', false, String(e)); }

  /* 复盘编辑态跳去看日记/日志：草稿保留，底部恢复条可回原步骤继续写 */
  try {
    _rv.mode = 'edit';
    _rv.step = 1;
    _rv.draft = { cadence: 'year', period: getTodayStr().slice(0, 4), focus: '写到一半的草稿', notes: {}, snapshot: {} };
    _rv.stash = false;
    stashLifeReviewDraft();
    var rbar = document.getElementById('rvResumeBar');
    ok('复盘草稿暂存：底部出现「继续写」恢复条并带步数',
      !!rbar && rbar.classList.contains('show')
      && String(document.getElementById('rvResumeText').textContent).indexOf('还没保存') >= 0
      && String(document.getElementById('rvResumeText').textContent).indexOf('第 2/') >= 0,
      rbar ? String(document.getElementById('rvResumeText').textContent) : 'no-bar');
    closeModal('lifeReviewModal');
    resumeLifeReview();
    ok('复盘草稿恢复：点恢复条回原步骤，草稿字还在、恢复条收起',
      _rv.mode === 'edit' && _rv.step === 1 && _rv.draft && _rv.draft.focus === '写到一半的草稿'
      && _rv.stash === false && document.getElementById('lifeReviewModal').classList.contains('show')
      && !document.getElementById('rvResumeBar').classList.contains('show'),
      _rv.step + ' / ' + (_rv.draft && _rv.draft.focus));
    closeModal('lifeReviewModal');
    stashLifeReviewDraft();
    openLifeReview();
    ok('复盘草稿恢复：从目标页再点复盘入口也回到原步骤（不从头写）',
      _rv.mode === 'edit' && _rv.step === 1 && _rv.draft && _rv.draft.focus === '写到一半的草稿'
      && document.getElementById('lifeReviewModal').classList.contains('show'));
  } catch (e) { ok('复盘草稿暂存恢复', false, String(e)); }
  try {
    closeModal('lifeReviewModal');
    _rv.mode = 'list'; _rv.draft = null; _rv.step = 0; _rv.stash = false;
    renderLifeReview();
    renderLifeReviewResumeBar();
  } catch (e2) {}

  /* 复盘内嵌预览：日记 / 日志在当前弹窗里看、可换月换天换视图、可返回 */
  try {
    var pk = document.getElementById('rvPeek');
    rvPeekOpen('diary', '2026-10');
    var pt1 = document.getElementById('rvPeekTitle').textContent;
    rvPeekOpen('log', '2026-10-12');
    var pt2 = document.getElementById('rvPeekTitle').textContent;
    rvPeekWholeMonth();
    var pt3 = document.getElementById('rvPeekTitle').textContent;
    rvPeekShift(-1);
    var pt4 = document.getElementById('rvPeekTitle').textContent;
    rvPeekKind();
    var pt5 = document.getElementById('rvPeekTitle').textContent;
    var shown = pk.style.display === 'flex' && String(document.getElementById('rvPeekBody').innerHTML).length > 0;
    rvPeekClose();
    ok('复盘内嵌预览：日记/日志盖在复盘弹窗里，能看整月/换月/切视图/返回',
      !!pk && pt1.indexOf('📔 日记') >= 0 && pt2.indexOf('🍅 日志') >= 0
      && pt2.indexOf('10 月 12 日') >= 0 && pt3.indexOf('10 月') >= 0
      && pt4.indexOf('9 月') >= 0 && pt5.indexOf('📔 日记') >= 0
      && shown && pk.style.display === 'none' && pk.classList.contains('show') === false,
      [pt1, pt2, pt3, pt4, pt5].join(' | '));
  } catch (e) { ok('复盘内嵌预览', false, String(e)); }
  try { _rv.mode = 'list'; _rv.draft = null; _rv.step = 0; _rv.stash = false; renderLifeReview(); renderLifeReviewResumeBar(); } catch (e3) {}

  return JSON.stringify(R);
})();
