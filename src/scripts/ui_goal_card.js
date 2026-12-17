// @layer: L1
/* ===== 模块: ui_goal_card.js | 职责: 目标卡片上的训练信息（口径尾标 / 阶段框 / 阶段摘要）| 分组: ui =====
 * 为什么单独一个文件：ui_lifegoal.js 已到行数红线，卡片里与「训练」有关的三块
 * （元信息尾标、进度辅助行、阶段框）单独成文件，卡片只留一行调用；读的数字一律来自
 * goal_progress 的 plan 分支与 goal_phases 的派生量，不在这里另算百分比。
 * 函数索引（TOC）：lifeGoalCardPlanInfo/lifeGoalCardMetaTail/lifeGoalCardPlanHtml
 * ============================================================ */
function lifeGoalCardPlanInfo(g, ctx, TF, prog) {
  const list = (typeof lifePhaseOfGoal === 'function') ? lifePhaseOfGoal(g.id) : [];
  const active = list.filter(function (p) { return p && p.status === 'active'; })[0] || null;
  const draft = list.filter(function (p) { return p && p.status === 'draft'; })[0] || null;
  const counted = list.some(function (p) { return p && p.status !== 'draft'; });
  return {
    list: list, active: active, draft: draft, counted: counted,
    done: (prog && prog.doneDays !== undefined) ? prog.doneDays : null,
    planned: (prog && prog.plannedDays !== undefined) ? prog.plannedDays : null
  };
}

/* 元信息行尾标：非训练口径保持「待衡量」；训练口径换成「训练进度」，还没开始就写「待开始训练」 */
function lifeGoalCardMetaTail(g, ctx, TF, prog, opts) {
  const o = opts || {};
  if (g.progressSource === 'plan') {
    const info = lifeGoalCardPlanInfo(g, ctx, TF, prog);
    let h = '<span class="lg-need">训练进度</span>';
    if (!info.active && !info.counted) h += '<span class="lg-need">待开始训练</span>';
    return h;
  }
  if (o.needMeasure) {
    return '<span class="lg-need" title="点开目标，设一个衡量方式（里程碑 / 数值 / 习惯），才有进度可看">待衡量</span>';
  }
  return '';
}

/* Demo 式阶段框：整行两行字 + 右侧 ›。整卡本来就能点进详情，这里不再挂第二个动作（避免嵌套点击） */
function lifeGoalCardPlanHtml(g, ctx, TF, prog) {
  const info = lifeGoalCardPlanInfo(g, ctx, TF, prog);
  const label = (typeof lifeTrainPhaseLabel === 'function')
    ? lifeTrainPhaseLabel : function (p) { return '阶段 ' + (Number(p && p.no) || 1); };
  if (!info.active && !info.draft) {
    return '<div class="lg-phbox lg-phbox--off">'
      + '<span class="lg-phbox-main"><span class="lg-phbox-t">还没开始训练</span>'
      + '<span class="lg-phbox-s">点开开始第一阶段</span></span>'
      + '<span class="lg-phbox-x" aria-hidden="true">›</span></div>';
  }
  const p = info.active || info.draft;
  const isDraft = !info.active;
  let line = '';
  if (isDraft) {
    line = '草稿还没开始';
  } else if (p.mode === 'weekly') {
    const wd = (Array.isArray(p.weekdays) ? p.weekdays.length : 0);
    const done = (typeof lifePhaseDoneDays === 'function') ? lifePhaseDoneDays(p) : 0;
    line = '每周 ' + wd + ' 次 · 已打卡 ' + done + ' 次';
  } else {
    const total = Math.max(1, Number(p.totalDays) || 1);
    const cur = (typeof lifePhaseCurrentDayNo === 'function') ? Math.min(total, lifePhaseCurrentDayNo(p)) : 1;
    line = '第 ' + cur + '/' + total + ' 天';
    if (info.done !== null && info.planned !== null) line += ' · 累计 ' + info.done + '/' + info.planned + ' 天';
  }
  return '<div class="lg-phbox' + (isDraft ? ' lg-phbox--off' : '') + '">'
    + '<span class="lg-phbox-main">'
    + '<span class="lg-phbox-t">' + escapeHtml(label(p)) + '</span>'
    + '<span class="lg-phbox-s">' + escapeHtml(line) + '</span></span>'
    + '<span class="lg-phbox-x" aria-hidden="true">›</span></div>';
}
