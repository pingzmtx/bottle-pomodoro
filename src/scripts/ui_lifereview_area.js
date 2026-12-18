// @layer: L1
/* ===== 模块: ui_lifereview_area.js | 职责: 复盘领域屏的「这个领域的目标」清单（名字 + 进度/已达成）| 分组: ui =====
 * 只读展示：给领域复盘屏顶部一块醒目的目标清单。原来只有一句「N 个目标」，
 * 不显示目标名，用户看不出自己在复盘哪几件事。
 * 函数索引（TOC）：rvAreaGoalsHtml
 * ============================================================ */
function rvAreaGoalsHtml(aid) {
  const goals = (typeof lifeGoalsOf === 'function' ? lifeGoalsOf() : (appData.lifeGoals || [])).filter(function (g) {
    return g && g.areaId === aid && (!g.status || g.status === 'active' || g.status === 'achieved');
  });
  if (!goals.length) return '';
  let h = '<div class="rv-ag">';
  h += '<div class="rv-ag-h">这个领域的目标 · ' + goals.length + ' 个</div>';
  goals.forEach(function (g) {
    const done = g.status === 'achieved';
    let pct = null;
    try {
      const p = (window.TFGoal && window.TFGoal.lifeGoalProgress)
        ? window.TFGoal.lifeGoalProgress(g, (typeof rvCtx === 'function' ? rvCtx() : {})) : null;
      if (p && p.measured && p.pct !== null && p.pct !== undefined) pct = Math.round(p.pct);
    } catch (e) { pct = null; }
    h += '<div class="rv-ag-item">'
      + '<span class="rv-ag-name">' + escapeHtml(String(g.title || '未命名目标')) + '</span>'
      + '<span class="rv-ag-p' + (done ? ' done' : '') + '">'
      + (done ? '已达成 ✓' : (pct !== null ? pct + '%' : '进行中')) + '</span>'
      + '</div>';
  });
  h += '</div>';
  return h;
}
