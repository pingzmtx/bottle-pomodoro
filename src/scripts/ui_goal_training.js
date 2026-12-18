// @layer: L1
/* ===== 模块: ui_goal_training.js | 职责: 目标卡训练区的任务行 + 任务类型（阅读页 / 链接 / 专注 / 书写）+ 完成今天 | 分组: ui =====
 * 为什么不再有独立训练块：训练内容只在目标卡里外显（见 ui_goal_card.js 的 lifeGoalCardPlanHtml），
 * 计划页首屏不插任何训练区，这里只保留宿主无关的任务行渲染与打卡动作。
 * 任务行不写 todos —— 它是目标下的阶段内容，塞进 todos 会污染日历 / 时间块 / 统计口径；
 * 「专注」只做跳转，不代用户开计时器。renderPlanTrainingToday 是空实现，只为旧调用点不报错。
 * 函数索引（TOC）：lifeTrainDayOf/lifeTrainEntry/lifeTrainFlushAnswers/lifeTrainTaskBody/lifeTrainTaskRow/renderPlanTrainingToday/lifeTrainRefresh/lifeTrainBuffer/lifeTrainAnswer/lifeTrainToggle/lifeTrainCompleteDay/lifeTrainConfirmDone（+7 更多）
 * ============================================================ */
let _lifeTrainAns = Object.create(null);   /* phaseId|taskId → 未落盘的书写文本（输入中不写 appData） */
let _lifeRead = null;                      /* 阅读页状态：{ phaseId, dateKey, taskId, dayNo } */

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
/* 任务行下半块：四种类型各自的入口（阅读页 / 链接 / 专注 / 书写），没配内容时给一句去哪补 */
function lifeTrainTaskBody(p, dateKey, tid, t, ty) {
  if (ty === 'focus') {
    const mins = Math.max(1, Math.round(Number(t.minutes) || 25));
    return '<button class="lg-mini lg-tr-go" data-act="lifeTrainGoFocus">开始 ' + mins + ' 分钟</button>';
  }
  if (ty === 'link') {
    const href = (typeof lifeTrainUrlHref === 'function') ? lifeTrainUrlHref(t.url) : '';
    if (!href) return '<div class="lg-tr-hint">链接还没填好，去阶段编辑里补上</div>';
    const host = (typeof lifeTrainUrlHost === 'function') ? lifeTrainUrlHost(t.url) : '';
    return '<a class="lg-mini lg-tr-link" href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">打开链接</a>'
      + (host ? '<span class="lg-tr-host">' + escapeHtml(host) + '</span>' : '');
  }
  if (ty === 'write') {
    const pending = _lifeTrainAns[String(p.id) + '|' + tid];
    const val = (pending !== undefined) ? pending : ((p.log && p.log[dateKey] && p.log[dateKey].answers && p.log[dateKey].answers[tid]) || '');
    const last = (typeof lifeTrainLastAnswer === 'function') ? lifeTrainLastAnswer(p, tid, dateKey) : null;
    let h = '<textarea class="lg-row-in lg-row-in--area lg-tr-write" rows="2" placeholder="'
      + escapeHtml(String(t.prompt || '写两句（会自动存）')) + '"'
      + ' data-input="lifeTrainBuffer" data-input-args=\'' + JSON.stringify([p.id, tid, '@value']) + '\''
      + ' data-change="lifeTrainAnswer" data-change-args=\'' + JSON.stringify([p.id, dateKey, tid, '@value']) + '\'>'
      + escapeHtml(String(val || '')) + '</textarea>';
    if (last) {
      h += '<details class="lg-tr-last"><summary>上次写的（' + escapeHtml(last.date) + '）</summary>'
        + '<div class="lg-tr-lasttx">' + escapeHtml(last.text) + '</div></details>';
    }
    return h;
  }
  const body = String(t.text || '').trim();
  if (!body) return '<div class="lg-tr-hint">这条没有正文，去阶段编辑里补上或直接勾选</div>';
  return '<button class="lg-mini" data-act="openLifeTrainRead" data-args=\''
    + JSON.stringify([p.id, dateKey, tid]) + '\'>开始阅读</button>';
}
function lifeTrainTaskRow(g, p, dateKey, entry, t, idx) {
  if (!t || typeof t !== 'object') return '';
  const tid = String(t.id || ('t' + idx));
  const ty = ['text', 'write', 'focus', 'link'].indexOf(String(t.type)) >= 0 ? String(t.type) : 'text';
  const checked = !!entry.checks[tid];
  const title = t.title || (ty === 'focus' ? ('专注 ' + (Number(t.minutes) || 25) + ' 分钟') : '（未命名）');
  let h = '<div class="lg-tr-task' + (checked ? ' done' : '') + '">';
  h += '<button class="lg-tr-check" data-act="lifeTrainToggle" data-args=\''
    + JSON.stringify([p.id, dateKey, tid, checked ? '' : '1']) + '\''
    + ' data-stop="1" aria-label="' + escapeHtml((checked ? '取消 ' : '勾上 ') + title) + '">'
    + '<span class="lg-tick' + (checked ? ' on' : '') + '"></span></button>';
  h += '<div class="lg-tr-main">';
  h += '<div class="lg-tr-hd"><span class="lg-tr-ty">' + escapeHtml((typeof lifeTrainTypeLabel === 'function') ? lifeTrainTypeLabel(ty) : ty)
    + '</span><span class="lg-tr-t">' + escapeHtml(title) + '</span>'
    + ((t.required === false) ? '' : '<span class="lg-tr-req">必做</span>') + '</div>';
  h += '<div class="lg-tr-bd">' + lifeTrainTaskBody(p, dateKey, tid, t, ty) + '</div>';
  h += '</div></div>';
  return h;
}
/* 训练内容只在目标卡里外显（ui_goal_card.js 的 lifeGoalCardPlanHtml）：
   计划页不再渲染任何训练块，这里保留空实现只为旧调用点不报错。 */
function renderPlanTrainingToday() {}
function lifeTrainRefresh() {
  try { if (typeof renderLifeGoals === 'function') renderLifeGoals(); } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_training:list'); }
  try { if (typeof renderLifePhasePage === 'function' && typeof _phPage !== 'undefined' && _phPage) renderLifePhasePage(); } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_training:page'); }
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
  const phasePrev = { status: p.status, closedReason: p.closedReason, endedAt: p.endedAt };
  lifeTrainFlushAnswers(p, date);
  const e = lifeTrainEntry(p, date);
  e.day = dayNo;
  e.doneAt = Date.now();
  e.status = 'done';
  /* 打完最后一天 → 这个阶段就算完成（不再挂在「走完但没标完成」的状态上） */
  let phaseDone = false;
  if (p.mode !== 'weekly' && typeof lifePhaseExhausted === 'function' && lifePhaseExhausted(p)) {
    phaseDone = true;
    p.status = 'completed';
    p.closedReason = null;
    p.endedAt = date;
  }
  touchRecord(p);
  saveData();
  let depPrev = null, depSettleTx = null;
  if (phaseDone && p.deposit && p.deposit.state === 'held' && typeof lifePhaseDepositSettle === 'function') {
    depPrev = JSON.parse(JSON.stringify(p.deposit));
    lifePhaseDepositSettle(p.id, 'done');
    depSettleTx = p.deposit.settleTxId || null;
  }
  if (typeof closeLifePhaseModal === 'function') closeLifePhaseModal();
  lifeTrainRefresh();
  const doneMsg = phaseDone ? ('阶段完成 · 共 ' + (Number(p.totalDays) || 0) + ' 天') : ('第 ' + dayNo + ' 天完成');
  if (typeof lifePhaseArmUndo === 'function') {
    lifePhaseArmUndo({ kind: 'train', id: p.id, date: date, prev: prev, phasePrev: phaseDone ? phasePrev : null,
      depPrev: depPrev, depSettleTx: depSettleTx }, doneMsg);
  } else {
    showToast(doneMsg);
  }
}
function lifeTrainGoFocus() {
  if (typeof switchView === 'function') switchView('timer');
}

/* ---------- 阅读页（全屏 sheet）：#/##/### 标题、- 列表、> 引用、普通段落 ---------- */
function lifeTrainReadHtml(task) {
  const blocks = (typeof lifeTrainReadBlocks === 'function') ? lifeTrainReadBlocks(task && task.text) : [];
  if (!blocks.length) {
    return '<div class="lg-empty-card"><div class="lg-empty-t">这一段还没填正文</div>'
      + '<div class="lg-empty-d">去阶段编辑里把这节要读的内容贴上，或者回到今日直接勾选。</div></div>';
  }
  let h = '<article class="lg-read-body">';
  blocks.forEach(function (b) {
    if (b.type === 'ul') {
      h += '<ul class="lg-read-ul">';
      b.lines.forEach(function (l) { h += '<li>' + escapeHtml(l) + '</li>'; });
      h += '</ul>';
    } else if (b.type === 'quote') {
      h += '<blockquote class="lg-read-quote">'
        + b.lines.map(function (l) { return escapeHtml(l); }).join('<br>') + '</blockquote>';
    } else if (b.type === 'h') {
      h += '<div class="lg-read-h">' + escapeHtml(b.lines[0]) + '</div>';
    } else {
      h += '<p class="lg-read-p">' + b.lines.map(function (l) { return escapeHtml(l); }).join('<br>') + '</p>';
    }
  });
  h += '</article>';
  return h;
}
function _lifeTrainHit(phaseId, dateKey, taskId) {
  const p = lifePhaseById(phaseId);
  if (!p) return null;
  const info = lifeTrainDayOf(p, dateKey);
  const tasks = (info && info.day && Array.isArray(info.day.tasks)) ? info.day.tasks : [];
  const task = tasks.filter(function (t) { return t && String(t.id) === String(taskId); })[0] || null;
  return { p: p, info: info, task: task };
}
function openLifeTrainRead(phaseId, dateKey, taskId) {
  const hit = _lifeTrainHit(phaseId, dateKey, taskId);
  if (!hit || !hit.task) return;
  _lifeRead = { phaseId: hit.p.id, dateKey: String(dateKey || getTodayStr()), taskId: String(taskId), dayNo: (hit.info ? hit.info.dayNo : 1) };
  renderLifeTrainRead();
  showModal('lifeReadModal');
}
function closeLifeTrainRead() {
  closeModal('lifeReadModal');
  _lifeRead = null;
  const b = document.getElementById('lgReadBody');
  if (b) b.innerHTML = '';
  const f = document.getElementById('lgReadFoot');
  if (f) f.innerHTML = '';
}
function renderLifeTrainRead() {
  const box = document.getElementById('lgReadBody');
  if (!box || !_lifeRead) return;
  const foot = document.getElementById('lgReadFoot');
  const titleEl = document.getElementById('lgReadTitle');
  const boxEl = document.getElementById('lifeReadBox');
  const keepScroll = boxEl ? boxEl.scrollTop : 0;
  const hit = _lifeTrainHit(_lifeRead.phaseId, _lifeRead.dateKey, _lifeRead.taskId);
  if (!hit || !hit.task) { closeLifeTrainRead(); return; }
  const g = lifeGoalById(hit.p.goalId);
  const entry = (hit.p.log && hit.p.log[_lifeRead.dateKey]) ? hit.p.log[_lifeRead.dateKey] : null;
  const checked = !!(entry && entry.checks && entry.checks[_lifeRead.taskId]);
  const label = (typeof lifeTrainPhaseLabel === 'function') ? lifeTrainPhaseLabel(hit.p) : lifePhaseTitle(hit.p);
  const meta = [g ? String(g.title || '') : '', label, '第 ' + (Number(_lifeRead.dayNo) || 1) + ' 天'].filter(Boolean).join(' · ');
  if (titleEl) titleEl.textContent = String(hit.task.title || '阅读');
  let h = '<div class="lg-read-meta">' + escapeHtml(meta) + '</div>';
  if (hit.info && hit.info.day && hit.info.day.title) {
    h += '<div class="lg-read-day">' + escapeHtml(hit.info.day.title) + '</div>';
  }
  if (hit.task.title) h += '<div class="lg-read-title">' + escapeHtml(hit.task.title) + '</div>';
  h += lifeTrainReadHtml(hit.task);
  box.innerHTML = h;
  if (foot) {
    foot.innerHTML = (checked
      ? '<span class="lg-read-ok">今天已勾上</span>'
      : '<button class="lg-btn primary" data-act="lifeTrainReadDone" data-args=\''
        + JSON.stringify([_lifeRead.phaseId, _lifeRead.dateKey, _lifeRead.taskId]) + '\'>读完了，勾上</button>')
      + '<button class="lg-btn" data-act="closeLifeTrainRead">回到今日</button>';
  }
  if (boxEl && keepScroll) boxEl.scrollTop = keepScroll;
}
function lifeTrainReadDone(phaseId, dateKey, taskId) {
  const p = lifePhaseById(phaseId);
  if (!p) return;
  const date = String(dateKey || getTodayStr());
  lifeTrainFlushAnswers(p, date);
  const e = lifeTrainEntry(p, date);
  const info = lifeTrainDayOf(p, date);
  if (info && !e.day) e.day = info.dayNo;
  e.checks[String(taskId)] = true;
  touchRecord(p);
  saveData();
  closeLifeTrainRead();
  lifeTrainRefresh();
  showToast('读完了，已勾上');
}
