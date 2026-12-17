// @layer: L1
/* ===== 模块: ui_goal_training.js | 职责: 今日训练块（计划 tab + 目标 tab 两个宿主）+ 任务类型（阅读页 / 链接 / 专注 / 书写）+ 完成今天 | 分组: ui =====
 * 为什么两个宿主一份渲染：计划 tab 的「今日计划」与目标 tab 是同一批阶段数据，
 * 各写一份必然分叉（谁先改谁生效）。任务行不写 todos —— 它是目标下的阶段内容，
 * 塞进 todos 会污染日历 / 时间块 / 统计口径；「专注」只做跳转，不代用户开计时器。
 * 没有 active 阶段时 innerHTML 留空（CSS :empty 隐藏），页面高度逐像素不变。
 * 函数索引（TOC）：lifeTrainDayOf/lifeTrainEntry/lifeTrainFlushAnswers/lifeTrainTaskBody/lifeTrainTaskRow/lifeTrainGuideHtml/lifeTrainingHtml/renderLifeTrainingBlock/renderPlanTrainingToday/lifeTrainRefresh/lifeTrainBuffer/lifeTrainAnswer（+10 更多）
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
    + ' aria-label="' + escapeHtml((checked ? '取消 ' : '勾上 ') + title) + '">'
    + '<span class="lg-tick' + (checked ? ' on' : '') + '"></span></button>';
  h += '<div class="lg-tr-main">';
  h += '<div class="lg-tr-hd"><span class="lg-tr-ty">' + escapeHtml((typeof lifeTrainTypeLabel === 'function') ? lifeTrainTypeLabel(ty) : ty)
    + '</span><span class="lg-tr-t">' + escapeHtml(title) + '</span>'
    + ((t.required === false) ? '' : '<span class="lg-tr-req">必做</span>') + '</div>';
  h += '<div class="lg-tr-bd">' + lifeTrainTaskBody(p, dateKey, tid, t, ty) + '</div>';
  h += '</div></div>';
  return h;
}
/* 无 active 阶段的训练目标：轻量引导卡，不能因为「还没开始」就彻底消失让人找不到 */
function lifeTrainGuideHtml(g, draft) {
  let h = '<div class="lg-tr-group lg-tr-group--guide">';
  h += '<div class="lg-tr-head">'
    + '<button class="lg-tr-headbtn" data-act="openLifeGoalDetail" data-args=\'' + JSON.stringify([g.id]) + '\'>'
    + '<span class="lg-tr-gt">' + escapeHtml(g.title || '目标') + '</span>'
    + '<span class="lg-tr-ph">' + escapeHtml(draft
      ? ((typeof lifeTrainPhaseLabel === 'function' ? lifeTrainPhaseLabel(draft) : '阶段 1') + ' · 草稿还没开始')
      : '还没开始训练') + '</span>'
    + '</button><span class="lg-tr-x" aria-hidden="true">›</span></div>';
  h += '<div class="lg-tr-foot">';
  if (draft) {
    h += '<button class="lg-btn primary" data-act="lifePhaseActivate" data-args=\'' + JSON.stringify([draft.id]) + '\'>开始这一阶段</button>';
  } else {
    h += '<button class="lg-btn primary" data-act="openLifePhaseModal" data-args=\'' + JSON.stringify(['next', g.id, null]) + '\'>开始第一阶段</button>';
  }
  h += '</div></div>';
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
    /* 训练口径但还没开始任何阶段：给一张引导卡（草稿直接「开始这一阶段」） */
    if (!p) {
      if (g.progressSource === 'plan') {
        const draft = list.filter(function (x) { return x && x.status === 'draft'; })[0] || null;
        h += lifeTrainGuideHtml(g, draft);
      }
      return;
    }
    const info = lifeTrainDayOf(p, today);
    const isWeekly = p.mode === 'weekly';
    if (!info) {
      /* 按周循环的非训练日：只留安静一行，不出现任务也不扣值 */
      if (isWeekly) {
        h += '<div class="lg-tr-rest"><span class="lg-tr-gt">' + escapeHtml(g.title || '目标') + '</span>'
          + '<span class="lg-tr-ph">今天休息</span></div>';
      } else if (typeof lifePhaseExhausted === 'function' && lifePhaseExhausted(p)) {
        /* 按天阶段已走完但还没结束：给一条明路，别让今日块突然消失 */
        h += '<div class="lg-tr-group"><div class="lg-tr-head">'
          + '<button class="lg-tr-headbtn" data-act="openLifeGoalDetail" data-args=\'' + JSON.stringify([g.id]) + '\'>'
          + '<span class="lg-tr-gt">' + escapeHtml(g.title || '目标') + '</span>'
          + '<span class="lg-tr-ph">' + escapeHtml((typeof lifeTrainPhaseLabel === 'function') ? lifeTrainPhaseLabel(p) : lifePhaseTitle(p))
          + ' · 已走完</span></button><span class="lg-tr-x" aria-hidden="true">›</span></div>'
          + '<div class="lg-tr-foot"><button class="lg-btn primary" data-act="openLifePhaseModal" data-args=\''
          + JSON.stringify(['next', g.id, null]) + '\'>开下一阶段</button>'
          + '<button class="lg-btn" data-act="openLifeGoalDetail" data-args=\'' + JSON.stringify([g.id]) + '\'>查看全部计划</button></div></div>';
      }
      return;
    }
    const dateKey = today;
    const entry = (p.log && p.log[dateKey]) ? p.log[dateKey] : { day: info.dayNo, checks: {}, answers: {}, doneAt: 0, status: 'open' };
    const checks = (entry.checks && typeof entry.checks === 'object') ? entry.checks : {};
    const doneToday = entry.status === 'done';
    const tasks = (info.day && Array.isArray(info.day.tasks)) ? info.day.tasks : [];
    const total = Math.max(1, Number(p.totalDays) || 1);
    const label = (typeof lifeTrainPhaseLabel === 'function') ? lifeTrainPhaseLabel(p) : lifePhaseTitle(p);
    const doneAll = (typeof lifePhaseDoneDays === 'function') ? lifePhaseDoneDays(p) : 0;
    const wkDone = (typeof lifeTrainWeekDone === 'function') ? lifeTrainWeekDone(p, today) : 0;
    const sums = (typeof lifePhasePlanSums === 'function')
      ? lifePhasePlanSums(g, lifePhasesAll(), { today: today }) : null;
    const cumDone = (sums && sums.doneDays !== undefined) ? sums.doneDays : doneAll;
    const cumPlan = (sums && sums.plannedDays !== undefined) ? sums.plannedDays : total;
    const wdN = Array.isArray(p.weekdays) ? p.weekdays.length : 0;
    const dayLine = isWeekly
      ? ('每周 ' + wdN + ' 次 · 本周已打卡 ' + wkDone + ' 次')
      : ('第 ' + Math.min(info.dayNo, total) + '/' + total + ' 天');
    const statLine = isWeekly
      ? ('已打卡 ' + doneAll + ' 次 · 累计 ' + cumDone + '/' + cumPlan + ' 次')
      : ('已打 ' + doneAll + ' 天 · 累计 ' + cumDone + '/' + cumPlan + ' 天');
    const detailBtn = '<button class="lg-btn" data-act="openLifeGoalDetail" data-args=\''
      + JSON.stringify([g.id]) + '\'>查看全部计划</button>';
    h += '<div class="lg-tr-group">';
    h += '<div class="lg-tr-head">'
      + '<button class="lg-tr-headbtn" data-act="openLifeGoalDetail" data-args=\'' + JSON.stringify([g.id]) + '\'>'
      + '<span class="lg-tr-gt">' + escapeHtml(g.title || '目标') + '</span>'
      + '<span class="lg-tr-ph">' + escapeHtml(label) + ' · ' + escapeHtml(dayLine) + '</span>'
      + '</button><span class="lg-tr-x" aria-hidden="true">›</span></div>';
    h += '<div class="lg-tr-sub">' + escapeHtml(statLine) + '</div>';
    if (info.day && info.day.title) h += '<div class="lg-tr-dayt">' + escapeHtml(info.day.title) + '</div>';
    if (!tasks.length) {
      h += '<div class="lg-help lg-help--pad">这一天还没有任务。到目标详情里「编辑阶段」加几条，或直接点「完成今天」。</div>';
    } else {
      tasks.forEach(function (t, i) { h += lifeTrainTaskRow(g, p, dateKey, { checks: checks, answers: entry.answers || {} }, t, i); });
    }
    if (doneToday) {
      h += '<div class="lg-tr-foot"><span class="lg-tr-done">今天已完成 · 第 ' + (Number(entry.day) || info.dayNo) + ' 天</span>'
        + detailBtn + '</div>';
    } else {
      const need = tasks.filter(function (t) { return t && t.required !== false; });
      const left = need.filter(function (t) { return !checks[String(t.id || '')]; }).length;
      h += '<div class="lg-tr-foot"><button class="lg-btn primary" data-act="lifeTrainCompleteDay" data-args=\''
        + JSON.stringify([g.id, p.id]) + '\'' + (left ? ' disabled' : '') + '>完成今天</button>'
        + (left ? '<span class="lg-tr-left">还差 ' + left + ' 项必做</span>' : '')
        + detailBtn + '</div>';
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
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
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
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  showToast('读完了，已勾上');
}
