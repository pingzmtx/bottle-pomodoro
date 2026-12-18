// @layer: L1
/* ===== 模块: ui_goal_io.js | 职责: 训练计划 JSON 导出与复制（导入入口已移除）| 分组: ui =====
 * 用户明确不再粘贴 JSON：开始阶段只剩「空白 / 复制上一阶段」。导出仍保留，
 * 在训练页「⋯ → 导出训练计划 JSON」把当前目标所有阶段复制出来留底或给 AI 看。
 * 函数索引（TOC）：lifePhaseIoCopy/lifePhaseIoMakeDoc
 * ============================================================ */
function lifePhaseIoCopy(text, hint) {
  const raw = String(text == null ? '' : text);
  const fallback = function () {
    try {
      const ta = document.createElement('textarea');
      ta.value = raw;
      ta.setAttribute('readonly', 'readonly');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_io:exec'); }
      document.body.removeChild(ta);
    } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_io:fallback'); }
    showToast(hint || '已复制');
  };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(raw).then(function () { showToast(hint || '已复制'); }, fallback);
      return;
    }
  } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_io:clip'); }
  fallback();
}
/* 导出：v2 文档（目标 + 全部阶段）或单阶段（v1 形态） */
function lifePhaseIoMakeDoc(goalId, onlyPhaseId) {
  const g = lifeGoalById(goalId);
  if (!g) return null;
  const list = (typeof lifePhaseOfGoal === 'function') ? lifePhaseOfGoal(goalId) : [];
  const pick = onlyPhaseId ? list.filter(function (p) { return p && idEq(p.id, onlyPhaseId); }) : list;
  const slim = function (p) {
    return {
      name: String(p.name || ''), mode: p.mode === 'weekly' ? 'weekly' : 'sequence',
      totalDays: Number(p.totalDays) || 0, graceDays: Number(p.graceDays) || 0,
      pace: (typeof lifePhasePace === 'function') ? lifePhasePace(p) : 'quota',
      weekdays: (p.weekdays || []).slice(), restWeekdays: (p.restWeekdays || []).slice(),
      days: (p.days || []).map(function (d, i) {
        return {
          day: i + 1, title: String((d && d.title) || ''),
          tasks: ((d && d.tasks) || []).map(function (t) {
            return {
              id: t.id, type: t.type, title: String(t.title || ''), text: String(t.text || ''),
              minutes: Number(t.minutes) || 0, url: String(t.url || ''), required: t.required !== false
            };
          })
        };
      })
    };
  };
  if (onlyPhaseId) {
    const one = pick[0];
    if (!one) return null;
    const doc = {
      format: 'bottle-training', version: 1, title: String(g.title || ''), why: String(g.why || ''),
      kind: one.mode === 'weekly' ? 'weekly' : 'sequence', totalDays: Number(one.totalDays) || 0,
      graceDays: Number(one.graceDays) || 0, restWeekdays: (one.restWeekdays || []).slice(), days: slim(one).days
    };
    if (one.mode === 'weekly') doc.schedule = { weekdays: (one.weekdays || []).slice() };
    return doc;
  }
  return {
    format: 'bottle-training', version: 2,
    goal: {
      title: String(g.title || ''), why: String(g.why || ''), areaId: g.areaId || '',
      horizon: g.horizon || 'year', progressSource: g.progressSource || 'plan',
      progressSources: (Array.isArray(g.progressSources) && g.progressSources.length) ? g.progressSources.slice() : [g.progressSource || 'plan'],
      targetDate: String(g.targetDate || '').slice(0, 10), milestones: []
    },
    phases: pick.map(slim)
  };
}
