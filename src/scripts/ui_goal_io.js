// @layer: L1
/* ===== 模块: ui_goal_io.js | 职责: 训练计划的 AI 提示词 / 粘贴导入（三落点）/ 导出 | 分组: ui =====
 * 为什么单独一个文件：导入导出是「外部文本 ↔ appData」的边界层，校验全在
 * goal_phases.js 的 lifePhaseDocValidate（纯函数，Node 可测），这里只做壳：
 * 贴进来 → 校验摘要 → 选落点 → 落库 + 撤销。可整块 revert 而不影响阶段功能。
 * 函数索引（TOC）：lifePhaseIoPromptText/lifePhaseIoCopy/openLifePhaseIo/closeLifePhaseIo/lifePhaseIoText/lifePhaseIoAll/lifePhaseIoPick/renderLifePhaseIo/lifePhaseIoFillPrompt/lifePhaseIoCheck/lifePhaseIoSubmit/lifePhaseIoMakeDoc（+1 更多）
 * ============================================================ */
let _phIo = null;   /* { goalId, text, res, showAll, dest, phaseId, mode } */

function lifePhaseIoPromptText(goalTitle) {
  return '请把下面的训练计划写成**一个** JSON 代码块，格式固定为：\n'
    + '{"format":"bottle-training","version":2,\n'
    + ' "goal":{"title":"目标名","why":"为什么","horizon":"year|month|someday","progressSource":"plan","targetDate":"YYYY-MM-DD"},\n'
    + ' "phases":[{"name":"阶段 1","mode":"sequence|weekly","totalDays":30,"graceDays":2,"weekdays":[1,3,5],\n'
    + '   "days":[{"day":1,"title":"这一天的标题","tasks":[{"type":"text|write|focus|link","title":"做什么","text":"","minutes":25,"url":"","required":true}]}]}]}\n'
    + '五条纪律：\n'
    + '1) 只输出一个 json 块，前后不要写解释（我会整段粘贴解析）；\n'
    + '2) 不许编造我没说过的要求：没说的一律留空或删掉；\n'
    + '3) days 的条数必须等于 totalDays，每天都要有 day 序号；\n'
    + '4) 没有正文内容的条目不要造正文：要链接就给 link + url，要写字就给 write；\n'
    + '5) 换阶段/换内容用 phases 承载（一个阶段一项），不要写成新的目标。\n'
    + (goalTitle ? ('目标名就用：' + goalTitle) : '');
}
/* 复制失败时不弹 alert：把文本选中，用户长按复制（手机上比"请手动复制"这句话有用） */
function lifePhaseIoCopy(text, hint) {
  const raw = String(text == null ? '' : text);
  const pick = function () {
    /* 剪贴板不可用（老 WebView / 非安全上下文）：把文本放进同一个文本框并选中，
       用户长按复制 —— 比弹一句「请手动复制」有用 */
    const ta = document.getElementById('lgIoText');
    if (ta) {
      try {
        ta.value = raw;
        if (_phIo) _phIo.text = raw;
        ta.focus(); ta.select();
      } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_io:select'); }
    }
    showToast(hint || '已经选中，长按复制');
  };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(raw).then(function () { showToast('已复制'); }, pick);
      return;
    }
  } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_io:clip'); }
  pick();
}
function openLifePhaseIo(goalId, mode) {
  _phIo = { goalId: goalId || '', text: '', res: null, showAll: false, dest: 'new', phaseId: '', mode: String(mode || 'import') };
  if (goalId) {
    const list = (typeof lifePhaseOfGoal === 'function') ? lifePhaseOfGoal(goalId) : [];
    if (list.length) { _phIo.dest = 'phase'; _phIo.phaseId = String(list[list.length - 1].id); }
  }
  renderLifePhaseIo();
  showModal('lifePhaseIoModal');
}
function closeLifePhaseIo() {
  closeModal('lifePhaseIoModal');
  _phIo = null;
  const b = document.getElementById('lifePhaseIoBody');
  if (b) b.innerHTML = '';
  const f = document.getElementById('lifePhaseIoFoot');
  if (f) f.innerHTML = '';
}
function lifePhaseIoText(val) { if (!_phIo) return; _phIo.text = String(val == null ? '' : val); }
function lifePhaseIoAll() { if (!_phIo) return; _phIo.showAll = !_phIo.showAll; renderLifePhaseIo(); }
function lifePhaseIoPick(kind, val) {
  if (!_phIo) return;
  if (kind === 'dest') { _phIo.dest = String(val || 'new'); renderLifePhaseIo(); return; }
  if (kind === 'phase') { _phIo.phaseId = String(val || ''); renderLifePhaseIo(); }
}
function renderLifePhaseIo() {
  const box = document.getElementById('lifePhaseIoBody');
  if (!box || !_phIo) return;
  const foot = document.getElementById('lifePhaseIoFoot');
  const titleEl = document.getElementById('lifePhaseIoTitle');
  const boxEl = document.getElementById('lifePhaseIoBox');
  const keepScroll = boxEl ? boxEl.scrollTop : 0;
  const u = _phIo;
  const g = u.goalId ? lifeGoalById(u.goalId) : null;
  if (titleEl) titleEl.textContent = '训练计划导入导出';

  let h = '<div class="lg-form">';
  h += '<div class="lg-row"><span class="lg-row-k">给 AI 的提示词</span>'
    + '<button class="lg-mini" data-act="lifePhaseIoFillPrompt">取提示词</button></div>';
  h += '<div class="lg-help">复制提示词 → 发给 AI → 把它给的 json 整段贴到下面的框里。</div>';
  h += '<div class="lg-row lg-row--block"><span class="lg-row-k">粘贴 JSON</span>'
    + '<textarea class="lg-row-in lg-row-in--area" id="lgIoText" rows="6" placeholder=\'{"format":"bottle-training","version":2,...}\''
    + ' data-input="lifePhaseIoText" data-input-args=\'["@value"]\'>' + escapeHtml(u.text || '') + '</textarea></div>';
  h += '<div class="lg-row"><span class="lg-row-k">校验</span>'
    + '<button class="lg-mini" data-act="lifePhaseIoCheck">校验这份内容</button></div>';
  h += '</div>';

  if (u.res) {
    if (u.res.ok) {
      const s = u.res.summary || {};
      h += '<div class="lg-io-ok">可以导入：' + (Number(s.phaseCount) || 0) + ' 个阶段 · '
        + (Number(s.dayCount) || 0) + ' 天 · ' + (Number(s.taskCount) || 0) + ' 个任务'
        + (s.mode === 'weekly' ? ' · 按周循环' : (s.mode === 'mixed' ? ' · 混合' : ' · 按天')) + '</div>';
      const wn = (u.res.warnings || []).length;
      if (wn) h += '<div class="lg-help">有 ' + wn + ' 处小修正（不影响导入）。</div>';
      h += '<div class="lg-form">';
      h += '<div class="lg-row"><span class="lg-row-k">放到哪</span>'
        + '<div class="lg-seg-group">'
        + '<button class="lg-seg-item' + (u.dest === 'new' ? ' on' : '') + '" data-act="lifePhaseIoPick" data-args=\'["dest","new"]\'>新目标</button>'
        + (g ? '<button class="lg-seg-item' + (u.dest === 'phase' ? ' on' : '') + '" data-act="lifePhaseIoPick" data-args=\'["dest","phase"]\'>「' + escapeHtml(String(g.title || '').slice(0, 8)) + '」的新阶段</button>' : '')
        + (g ? '<button class="lg-seg-item' + (u.dest === 'replace' ? ' on' : '') + '" data-act="lifePhaseIoPick" data-args=\'["dest","replace"]\'>替换某阶段内容</button>' : '')
        + '</div></div>';
      if (g && (u.dest === 'phase' || u.dest === 'replace')) {
        const list = (typeof lifePhaseOfGoal === 'function') ? lifePhaseOfGoal(g.id) : [];
        if (list.length) {
          h += '<div class="lg-row"><span class="lg-row-k">哪个阶段</span><div class="lg-dt-acts">';
          list.forEach(function (p) {
            const on = String(u.phaseId) === String(p.id);
            h += '<button class="lg-btn' + (on ? ' primary' : '') + '" data-act="lifePhaseIoPick" data-args=\''
              + JSON.stringify(['phase', p.id]) + '\'>' + escapeHtml(lifePhaseTitle(p)) + '</button>';
          });
          h += '</div></div>';
        } else {
          h += '<div class="lg-help">这个目标还没有阶段，先选「新目标」或给它开一个阶段。</div>';
        }
      }
      h += '</div>';
    } else {
      const errs = u.res.errors || [];
      h += '<div class="lg-io-bad">还不能导入（共 ' + (Number(u.res.errorTotal) || errs.length) + ' 处）：</div>';
      errs.forEach(function (e) {
        h += '<div class="lg-io-err"><span class="lg-io-p">' + escapeHtml(e.path || '整份') + '</span> '
          + escapeHtml(e.message || '') + (e.hint ? (' <span class="lg-io-h">' + escapeHtml(e.hint) + '</span>') : '') + '</div>';
      });
      if (u.res.truncated) {
        const more = (Number(u.res.errorTotal) || 0) - errs.length;
        h += '<div class="lg-help">另有 ' + Math.max(0, more) + ' 条没列出来。'
          + '<button class="lg-linkbtn" data-act="lifePhaseIoAll">' + (u.showAll ? '收起来' : '展开全部') + '</button></div>';
        if (u.showAll) {
          (u.res.allErrors || []).slice(errs.length).forEach(function (e) {
            h += '<div class="lg-io-err"><span class="lg-io-p">' + escapeHtml(e.path || '整份') + '</span> '
              + escapeHtml(e.message || '') + '</div>';
          });
        }
      }
      h += '<div class="lg-help">这份错误清单可以直接粘回给 AI 让它改。</div>';
    }
  }

  h += '<div class="lg-form lg-form--foot"><div class="lg-row"><span class="lg-row-k">导出</span>'
    + '<div class="lg-dt-acts">'
    + (g ? '<button class="lg-mini" data-act="lifePhaseIoExport" data-args=\'' + JSON.stringify(['goal', g.id]) + '\'>导出目标（v2）</button>' : '')
    + (g ? '<button class="lg-mini" data-act="lifePhaseIoExport" data-args=\'' + JSON.stringify(['phase', g.id]) + '\'>导出当前阶段</button>' : '')
    + '</div></div>'
    + '<div class="lg-help">导出的 JSON 既能自己留底，也能贴给 AI 让它接着补下一阶段。</div></div>';

  box.innerHTML = h;
  if (foot) {
    let f = '<button class="lg-btn" data-act="closeLifePhaseIo">关闭</button>';
    if (u.res && u.res.ok) f += '<button class="lg-btn primary" data-act="lifePhaseIoSubmit">导入</button>';
    foot.innerHTML = f;
  }
  if (boxEl && keepScroll) boxEl.scrollTop = keepScroll;
}
function lifePhaseIoFillPrompt() {
  if (!_phIo) return;
  const g = _phIo.goalId ? lifeGoalById(_phIo.goalId) : null;
  lifePhaseIoCopy(lifePhaseIoPromptText(g ? String(g.title || '') : ''), '提示词已选中，长按复制');
}
function lifePhaseIoCheck() {
  if (!_phIo) return;
  const ta = document.getElementById('lgIoText');
  if (ta) _phIo.text = String(ta.value || '');
  const res = (typeof lifePhaseDocValidate === 'function') ? lifePhaseDocValidate(String(_phIo.text || '')) : null;
  _phIo.res = res || { ok: false, errors: [{ path: '', message: '校验器不可用' }], allErrors: [], errorTotal: 1, truncated: false };
  _phIo.showAll = false;
  renderLifePhaseIo();
}
/* 导入落点：新目标 / 该目标的新阶段 / 替换某阶段内容（都带撤销） */
function lifePhaseIoSubmit() {
  if (!_phIo || !_phIo.res || !_phIo.res.ok) return;
  const u = _phIo;
  const norm = u.res.normalized || {};
  const phases = norm.phases || [];
  if (!phases.length) { showToast('这份内容里没有阶段'); return; }
  const today = getTodayStr();
  if (u.dest === 'new') {
    const gn = norm.goal || {};
    const areas = appData.lifeAreas || [];
    const areaId = (gn.areaId && areas.some(function (a) { return a && a.id === gn.areaId; })) ? gn.areaId : ((areas[0] && areas[0].id) || 'area_health');
    const goal = {
      id: newUid('lgi'), uid: newUid('lg'), createdAt: new Date().toISOString(), updatedAt: Date.now(),
      title: String(gn.title || '训练目标').slice(0, 60), why: String(gn.why || ''), areaId: areaId,
      horizon: gn.horizon || 'year', status: 'active', startDate: today,
      targetDate: (gn.horizon === 'someday') ? (gn.targetDate || null) : (gn.targetDate || (today.slice(0, 4) + '-12-31')),
      progressSource: gn.progressSource || 'plan', milestones: gn.milestones || [],
      measure: gn.measure || { items: [] }, habitId: null, habitTarget: null, manualPct: 0, parentId: null, checkpoints: []
    };
    lifeGoalsOf().push(goal);
    if (!Array.isArray(appData.lifeGoalOrder)) appData.lifeGoalOrder = [];
    appData.lifeGoalOrder.push(goal.uid);
    if (!Array.isArray(appData.lifePhases)) appData.lifePhases = [];
    const made = [];
    phases.forEach(function (np, i) {
      const p = {
        id: 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + i,
        uid: newUid('ph'), goalId: goal.id, no: i + 1, name: np.name || ('阶段 ' + (i + 1)),
        mode: np.mode === 'weekly' ? 'weekly' : 'sequence', totalDays: Number(np.totalDays) || (np.days || []).length || 1,
        graceDays: Math.max(0, Number(np.graceDays) || 0), weekdays: np.weekdays || [],
        days: JSON.parse(JSON.stringify(np.days || [])), status: (i === 0) ? 'active' : 'draft',
        closedReason: null, startDate: (i === 0) ? today : null, endedAt: null,
        lastSettledDate: (i === 0) ? addDaysStr(today, -1) : null, log: {},
        createdAt: Date.now(), updatedAt: Date.now()
      };
      appData.lifePhases.push(p);
      touchRecord(p);
      made.push(p);
    });
    touchRecord(goal);
    saveData();
    closeLifePhaseIo();
    if (typeof lifePhaseRefresh === 'function') lifePhaseRefresh();
    if (typeof openLifeGoalDetail === 'function') openLifeGoalDetail(goal.id);
    if (typeof lifePhaseArmUndo === 'function') {
      lifePhaseArmUndo({ kind: 'goalNew', goalId: goal.id, goalUid: goal.uid }, '已导入为新目标');
    }
    showToast('已导入为新目标（' + made.length + ' 个阶段）');
    return;
  }
  const g = lifeGoalById(u.goalId);
  if (!g) return;
  if (u.dest === 'phase') {
    const np = phases[0];
    const res = (typeof lifePhaseNextPlan === 'function') ? lifePhaseNextPlan(g, lifePhaseOfGoal(g.id), {
      source: 'import', days: np.days, weekdays: np.weekdays || [], mode: np.mode,
      name: np.name || ('阶段 ' + lifePhaseNoOf(lifePhaseOfGoal(g.id))), graceDays: np.graceDays || 0,
      totalDays: np.totalDays, today: today
    }) : null;
    if (!res || !res.phase) return;
    const ph = res.phase;
    ph.id = 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    ph.uid = newUid('ph');
    ph.createdAt = Date.now(); ph.updatedAt = Date.now();
    let oldBackup = null;
    const old = (res.patchOld && res.patchOld.id) ? lifePhaseById(res.patchOld.id) : null;
    if (old) {
      oldBackup = { id: old.id, status: old.status, closedReason: old.closedReason, endedAt: old.endedAt };
      old.status = res.patchOld.status; old.closedReason = res.patchOld.closedReason; old.endedAt = res.patchOld.endedAt;
      touchRecord(old);
    }
    appData.lifePhases.push(ph);
    touchRecord(ph);
    saveData();
    closeLifePhaseIo();
    if (typeof lifePhaseRefresh === 'function') lifePhaseRefresh();
    if (typeof lifePhaseArmUndo === 'function') {
      lifePhaseArmUndo({ kind: 'next', newId: ph.id, old: oldBackup }, '已导入为新阶段「' + lifePhaseTitle(ph) + '」');
    }
    return;
  }
  /* 替换某个阶段的内容：只换内容（days / 模式 / 天数 / 星期 / 宽限），不动 status 与 log 以外的字段 */
  const p = lifePhaseById(u.phaseId);
  if (!p) { showToast('先选一个阶段'); return; }
  const np = phases[0];
  const snap = {
    days: JSON.parse(JSON.stringify(p.days || [])), mode: p.mode, totalDays: p.totalDays,
    weekdays: (p.weekdays || []).slice(), graceDays: p.graceDays, name: p.name
  };
  p.days = JSON.parse(JSON.stringify(np.days || []));
  p.totalDays = Number(np.totalDays) || p.days.length || 1;
  p.mode = np.mode === 'weekly' ? 'weekly' : 'sequence';
  p.weekdays = p.mode === 'weekly' ? (np.weekdays || []).slice() : [];
  p.graceDays = p.mode === 'weekly' ? 0 : Math.max(0, Number(np.graceDays) || 0);
  touchRecord(p);
  saveData();
  closeLifePhaseIo();
  if (typeof lifePhaseRefresh === 'function') lifePhaseRefresh();
  if (typeof lifePhaseArmUndo === 'function') {
    lifePhaseArmUndo({ kind: 'end', id: p.id, prev: { status: p.status, closedReason: p.closedReason, endedAt: p.endedAt } }, '已替换「' + lifePhaseTitle(p) + '」的内容');
  }
}
/* 导出：v2 文档（目标 + 全部阶段）或单阶段（v1 形态，能被自己再导回来） */
function lifePhaseIoMakeDoc(goalId, onlyPhaseId) {
  const g = lifeGoalById(goalId);
  if (!g) return null;
  const list = (typeof lifePhaseOfGoal === 'function') ? lifePhaseOfGoal(goalId) : [];
  const pick = onlyPhaseId ? list.filter(function (p) { return p && idEq(p.id, onlyPhaseId); }) : list;
  const slim = function (p) {
    return {
      name: String(p.name || ''), mode: p.mode === 'weekly' ? 'weekly' : 'sequence',
      totalDays: Number(p.totalDays) || 0, graceDays: Number(p.graceDays) || 0,
      weekdays: (p.weekdays || []).slice(),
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
    const doc = { format: 'bottle-training', version: 1, title: String(g.title || ''), why: String(g.why || ''),
      kind: one.mode === 'weekly' ? 'weekly' : 'sequence', totalDays: Number(one.totalDays) || 0,
      graceDays: Number(one.graceDays) || 0, days: slim(one).days };
    if (one.mode === 'weekly') doc.schedule = { weekdays: (one.weekdays || []).slice() };
    return doc;
  }
  return {
    format: 'bottle-training', version: 2,
    goal: { title: String(g.title || ''), why: String(g.why || ''), areaId: g.areaId || '',
      horizon: g.horizon || 'year', progressSource: g.progressSource || 'plan',
      targetDate: String(g.targetDate || '').slice(0, 10), milestones: [] },
    phases: pick.map(slim)
  };
}
function lifePhaseIoExport(kind, goalId) {
  if (!_phIo) return;
  const k = String(kind || 'goal');
  let doc = null;
  if (k === 'phase') {
    const p = lifePhaseById(_phIo.phaseId) || ((typeof lifePhaseOfGoal === 'function' && lifePhaseOfGoal(goalId) || []).slice(-1)[0] || null);
    if (!p) { showToast('这个目标还没有阶段'); return; }
    doc = lifePhaseIoMakeDoc(goalId, p.id);
  } else {
    doc = lifePhaseIoMakeDoc(goalId, null);
  }
  if (!doc) { showToast('没有可导出的内容'); return; }
  _phIo.text = JSON.stringify(doc, null, 2);
  renderLifePhaseIo();
  const ta = document.getElementById('lgIoText');
  if (ta && ta.select) { try { ta.select(); } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_io:select2'); } }
  showToast('已导出，长按复制');
}
