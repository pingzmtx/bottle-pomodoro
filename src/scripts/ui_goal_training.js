// @layer: L1
/* ===== 模块: ui_goal_training.js | 职责: 今日训练块（计划 tab + 目标 tab 两个宿主）+ 完成今天 | 分组: ui =====
 * 为什么两个宿主一份渲染：计划 tab 的「今日计划」与目标 tab 是同一批阶段数据，
 * 各写一份必然分叉（谁先改谁生效）。任务行不写 todos —— 它是目标下的阶段内容，
 * 塞进 todos 会污染日历 / 时间块 / 统计口径；「专注」只做跳转，不代用户开计时器。
 * 没有 active 阶段时 innerHTML 留空（CSS :empty 隐藏），页面高度逐像素不变。
 * 函数索引（TOC）：lifeTrainDayOf/lifeTrainEntry/lifeTrainFlushAnswers/lifeTrainTaskRow/lifeTrainingHtml/renderLifeTrainingBlock/renderPlanTrainingToday/lifeTrainRefresh/lifeTrainBuffer/lifeTrainAnswer/lifeTrainToggle/lifeTrainCompleteDay（+2 更多）
 * ============================================================ */
let _lifeTrainAns = Object.create(null);   /* phaseId|taskId → 未落盘的书写文本（输入中不写 appData） */

function lifeTrainDayOf(p, dateKey) {
  if (!p || typeof p !== 'object') return null;
  const slot = (typeof lifePhaseSlotOn === 'function') ? lifePhaseSlotOn(p, dateKey) : null;
  if (!slot || slot.kind !== 'day') return null;
  const days = Array.isArray(p.days) ? p.days : [];
  if (!days.length) return { dayNo: Number(slot.dayNo) || 1, day: null };
  const raw = Number(slot.dayNo) || 1;
  const idx = (p.mode === 'weekly') ? ((raw - 1) % days.length) : (raw - 1);
  const day = days[Math.max(0, Math.min(days.length - 1, idx))] || null;
  return { dayNo: raw, day: day };
}
function lifeTrainEntry(p, dateKey) {
  if (!p.log || typeof p.log !== 'object' || Array.isArray(p.log)) p.log = {};
  const k = String(dateKey || '');
  let e = p.log[k];
  if (!e || typeof e !== 'object' || Array.isArray(e)) { e = { day: null, checks: {}, answers: {}, doneAt: 0, status: 'open' }; p.log[k] = e; }
  if (!e.checks || typeof e.checks !== 'object') e.checks = {};
  if (!e.answers || typeof e.answers !== 'object') e.answers = {};
  return e;
}
function lifeTrainFlushAnswers(p, dateKey) {
  const keys = Object.keys(_lifeTrainAns);
  if (!keys.length) return;
  const e = lifeTrainEntry(p, dateKey);
  keys.forEach(function (k) {
    const parts = String(k).split('|');
    if (parts[0] !== String(p.id)) return;
    e.answers[parts[1]] = String(_lifeTrainAns[k] == null ? '' : _lifeTrainAns[k]);
    delete _lifeTrainAns[k];
  });
}
function lifeTrainTaskRow(g, p, dateKey, entry, t, idx) {
  if (!t || typeof t !== 'object') return '';
  const tid = String(t.id || ('t' + idx));
  const ty = ['text', 'write', 'focus', 'link'].indexOf(String(t.type)) >= 0 ? String(t.type) : 'text';
  const checked = !!entry.checks[tid];
  const reqMark = (t.required === false) ? '' : ' <span class="lg-tr-req">必做</span>';
  let h = '<div class="lg-tr-task' + (checked ? ' done' : '') + '" data-act="lifeTrainToggle" data-args=\''
    + JSON.stringify([p.id, dateKey, tid, checked ? '' : '1']) + '\'>';
  h += '<span class="lg-tick' + (checked ? ' on' : '') + '"></span>';
  h += '<span class="lg-tr-t">' + escapeHtml(t.title || (ty === 'focus' ? ('专注 ' + (Number(t.minutes) || 25) + ' 分钟') : '（未命名）')) + reqMark + '</span>';
  if (ty === 'focus') {
    h += '<button class="lg-mini" data-act="lifeTrainGoFocus" data-stop="1">去专注</button>';
  }
  h += '</div>';
  if (ty === 'write') {
    const pending = _lifeTrainAns[String(p.id) + '|' + tid];
    const val = (pending !== undefined) ? pending : (entry.answers[tid] || '');
    h += '<textarea class="lg-row-in lg-row-in--area lg-tr-write" rows="2" placeholder="写两句（会自动存）"'
      + ' data-input="lifeTrainBuffer" data-input-args=\'' + JSON.stringify([p.id, tid, '@value']) + '\''
      + ' data-change="lifeTrainAnswer" data-change-args=\'' + JSON.stringify([p.id, dateKey, tid, '@value']) + '\'>'
      + escapeHtml(String(val || '')) + '</textarea>';
  }
  if (ty === 'link' && t.url) {
    h += '<div class="lg-tr-url">' + escapeHtml(String(t.url)) + '</div>';
  }
  return h;
}
function lifeTrainingHtml() {
  if (typeof lifePhaseSlotOn !== 'function' || typeof lifePhasesAll !== 'function') return '';
  const today = getTodayStr();
  const goals = (typeof lifeGoalsOf === 'function') ? lifeGoalsOf() : (appData.lifeGoals || []);
  let h = '';
  goals.forEach(function (g) {
    if (!g || (g.status || 'active') !== 'active') return;
    const list = (typeof lifePhasesOf === 'function') ? lifePhasesOf(g.id) : [];
    const p = list.filter(function (x) { return x && x.status === 'active'; })[0];
    if (!p) return;
    const info = lifeTrainDayOf(p, today);
    if (!info) return;                         /* 按周循环的非训练日 / 已走完：这块不出现，也不扣值 */
    const dateKey = today;
    const entry = (p.log && p.log[dateKey]) ? p.log[dateKey] : { day: info.dayNo, checks: {}, answers: {}, doneAt: 0, status: 'open' };
    const checks = (entry.checks && typeof entry.checks === 'object') ? entry.checks : {};
    const doneToday = entry.status === 'done';
    const tasks = (info.day && Array.isArray(info.day.tasks)) ? info.day.tasks : [];
    const total = Math.max(1, Number(p.totalDays) || 1);
    h += '<div class="lg-tr-group">';
    h += '<div class="lg-tr-head"><span class="lg-tr-gt">' + escapeHtml(g.title || '目标') + '</span>'
      + '<span class="lg-tr-ph">' + escapeHtml(lifePhaseTitle(p)) + ' · 第 ' + Math.min(info.dayNo, total) + '/' + total + ' 天</span></div>';
    if (info.day && info.day.title) h += '<div class="lg-tr-dayt">' + escapeHtml(info.day.title) + '</div>';
    if (!tasks.length) {
      h += '<div class="lg-help lg-help--pad">这一天还没有任务。到目标详情里「编辑阶段」加几条，或直接点「完成今天」。</div>';
    } else {
      tasks.forEach(function (t, i) { h += lifeTrainTaskRow(g, p, dateKey, { checks: checks, answers: entry.answers || {} }, t, i); });
    }
    if (doneToday) {
      h += '<div class="lg-tr-done">今天已完成 · 第 ' + (Number(entry.day) || info.dayNo) + ' 天</div>';
    } else {
      const need = tasks.filter(function (t) { return t && t.required !== false; });
      const allDone = need.every(function (t) { return !!checks[String(t.id || '')]; });
      h += '<div class="lg-tr-foot"><button class="lg-btn primary" data-act="lifeTrainCompleteDay" data-args=\''
        + JSON.stringify([g.id, p.id]) + '\'' + (allDone ? '' : ' disabled') + '>完成今天</button>'
        + (allDone ? '' : '<span class="lg-help">必做都勾上就能完成今天</span>')
        + '</div>';
    }
    h += '</div>';
  });
  return h;
}
function renderLifeTrainingBlock(host) {
  let el = null;
  try { el = (typeof host === 'string') ? document.getElementById(host) : host; } catch (e) { el = null; }
  if (!el) return;
  const html = lifeTrainingHtml();
  if (!html) { if (el.innerHTML !== '') el.innerHTML = ''; return; }
  el.innerHTML = html;
}
function renderPlanTrainingToday() {
  const host = document.getElementById('planTrainingToday');
  if (!host) return;
  renderLifeTrainingBlock(host);
}
function lifeTrainRefresh() {
  try { renderPlanTrainingToday(); } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_training:plan'); }
  try { renderLifeTrainingBlock('lifeTrainingToday'); } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_training:goal'); }
  try { if (typeof renderLifeGoalDetail === 'function') renderLifeGoalDetail(); } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_training:detail'); }
}
function lifeTrainBuffer(phaseId, taskId, val) {
  _lifeTrainAns[String(phaseId) + '|' + String(taskId)] = String(val == null ? '' : val);
}
function lifeTrainAnswer(phaseId, dateKey, taskId, val) {
  const p = lifePhaseById(phaseId);
  if (!p) return;
  const e = lifeTrainEntry(p, dateKey);
  e.answers[String(taskId)] = String(val == null ? '' : val);
  delete _lifeTrainAns[String(phaseId) + '|' + String(taskId)];
  touchRecord(p);
  saveData();
}
function lifeTrainToggle(phaseId, dateKey, taskId, flag) {
  const p = lifePhaseById(phaseId);
  if (!p) return;
  const date = String(dateKey || getTodayStr());
  lifeTrainFlushAnswers(p, date);
  const e = lifeTrainEntry(p, date);
  const info = lifeTrainDayOf(p, date);
  if (info && !e.day) e.day = info.dayNo;
  e.checks[String(taskId)] = (flag === true || String(flag) === '1' || String(flag) === 'true');
  touchRecord(p);
  saveData();
  lifeTrainRefresh();
}
function lifeTrainCompleteDay(goalId, phaseId) {
  const g = lifeGoalById(goalId);
  const p = lifePhaseById(phaseId);
  if (!g || !p) return;
  if (typeof openLifePhaseModal === 'function') openLifePhaseModal('train', g.id, p.id);
}
function lifeTrainConfirmDone(goalId, phaseId, dateKey) {
  const g = lifeGoalById(goalId);
  const p = lifePhaseById(phaseId);
  if (!g || !p) return;
  const date = String(dateKey || getTodayStr());
  const info = lifeTrainDayOf(p, date);
  const dayNo = info ? info.dayNo : (typeof lifePhaseCurrentDayNo === 'function' ? lifePhaseCurrentDayNo(p) : 1);
  const prev = (p.log && p.log[date]) ? JSON.parse(JSON.stringify(p.log[date])) : null;
  lifeTrainFlushAnswers(p, date);
  const e = lifeTrainEntry(p, date);
  e.day = dayNo;
  e.doneAt = Date.now();
  e.status = 'done';
  touchRecord(p);
  saveData();
  if (typeof closeLifePhaseModal === 'function') closeLifePhaseModal();
  lifeTrainRefresh();
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  if (typeof lifePhaseArmUndo === 'function') {
    lifePhaseArmUndo({ kind: 'train', id: p.id, date: date, prev: prev }, '第 ' + dayNo + ' 天完成');
  } else {
    showToast('第 ' + dayNo + ' 天完成');
  }
}
function lifeTrainGoFocus() {
  if (typeof switchView === 'function') switchView('timer');
}
