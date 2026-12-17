// @layer: L1
/* ===== 模块: ui_goal_phase.js | 职责: 训练阶段（开始下一阶段 / 清空 / 结束 / 编辑 / 历史）| 分组: ui =====
 * 为什么单独一个文件：阶段写的是 appData.lifePhases（不是 lifeGoals），派生量（第几天 /
 * 已打几天 / 是否走完 / 影响算式）全部走 goal_phases.js 的纯函数，这里只做「收输入 + 出撤销」。
 * 撤销一律 12 秒：showToast 是队列，前面可能排着「已保存」的 3.4s。
 * 不写 confirm/alert：删除、清空、结束都是「立即生效 + toast 可点回」。
 * 函数索引（TOC）：lifePhaseById/lifePhaseOfGoal/lifePhaseActiveOf/lifePhaseToday/lifePhaseNoOf/lifePhaseUnitOf/lifePhaseRefresh/lifePhaseArmUndo/lifePhaseUndoNow/openLifePhaseModal/closeLifePhaseModal/_phShell（+36 更多）
 * ============================================================ */
const LIFE_UNDO_MS = 12000;
const LIFE_PHASE_WEEK_CN = ['', '一', '二', '三', '四', '五', '六', '日'];

/* sheet 的上层状态（不进 appData）：当前三态与被编辑的草稿 */
let _phUi = null;
let _phEdit = null;
let _phUndo = null;
let _phUndoTimer = null;
let _phHistOpen = Object.create(null);

function lifePhaseById(id) {
  if (id === null || id === undefined) return null;
  const all = (typeof lifePhasesAll === 'function') ? lifePhasesAll() : ((appData.lifePhases) || []);
  for (let i = 0; i < all.length; i++) if (all[i] && idEq(all[i].id, id)) return all[i];
  return null;
}
function lifePhaseOfGoal(goalId) {
  if (typeof lifePhasesOf === 'function') return lifePhasesOf(goalId);
  const all = (typeof lifePhasesAll === 'function') ? lifePhasesAll() : ((appData.lifePhases) || []);
  return all.filter(function (p) { return p && idEq(p.goalId, goalId); })
    .sort(function (a, b) { return (Number(a.no) || 0) - (Number(b.no) || 0); });
}
function lifePhaseActiveOf(goalId) {
  const list = lifePhaseOfGoal(goalId);
  for (let i = 0; i < list.length; i++) if (list[i] && list[i].status === 'active') return list[i];
  return null;
}
function lifePhaseToday() { return getTodayStr(); }
function lifePhaseNoOf(list) {
  let n = 0;
  (list || []).forEach(function (p) { n = Math.max(n, Number(p && p.no) || 0); });
  return n + 1;
}
function lifePhaseUnitOf(list) {
  const hit = (list || []).some(function (p) { return p && p.mode === 'weekly'; });
  return hit ? '个计划项' : '天';
}
/* 阶段改动后要重画的三处宿主：详情 sheet / 目标卡 / 今日训练块 */
function lifePhaseRefresh() {
  try { if (typeof renderLifeGoalDetail === 'function') renderLifeGoalDetail(); } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_phase:detail'); }
  try { if (typeof renderLifeGoals === 'function') renderLifeGoals(); } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_phase:list'); }
  try { if (typeof renderPlanTrainingToday === 'function') renderPlanTrainingToday(); } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_phase:train'); }
}

/* ---------- 撤销（12s） ---------- */
function lifePhaseArmUndo(u, msg) {
  if (_phUndoTimer) { clearTimeout(_phUndoTimer); _phUndoTimer = null; }
  _phUndo = u;
  showToast(msg + ' · 点此撤销', false, lifePhaseUndoNow);
  _phUndoTimer = setTimeout(function () { _phUndo = null; _phUndoTimer = null; }, LIFE_UNDO_MS);
}
function lifePhaseUndoNow() {
  const u = _phUndo;
  if (!u) { showToast('已经生效了'); return; }
  if (_phUndoTimer) { clearTimeout(_phUndoTimer); _phUndoTimer = null; }
  _phUndo = null;
  if (u.kind === 'delete') {
    if (!Array.isArray(appData.lifePhases)) appData.lifePhases = [];
    appData.lifePhases.splice(Math.min(Math.max(0, u.idx), appData.lifePhases.length), 0, u.phase);
  } else if (u.kind === 'next') {
    const arr = appData.lifePhases || [];
    const i = arr.findIndex(function (p) { return p && idEq(p.id, u.newId); });
    if (i >= 0) arr.splice(i, 1);
    if (u.old) {
      const op = lifePhaseById(u.old.id);
      if (op) { op.status = u.old.status; op.closedReason = u.old.closedReason; op.endedAt = u.old.endedAt; touchRecord(op); }
    }
  } else if (u.kind === 'goalNew') {
    /* 导入为新目标之后的撤销：整条目标 + 它的阶段一起摘掉（不留孤儿阶段） */
    const arr = appData.lifePhases || [];
    for (let i = arr.length - 1; i >= 0; i--) if (arr[i] && idEq(arr[i].goalId, u.goalId)) arr.splice(i, 1);
    const goals = appData.lifeGoals || [];
    const gi = goals.findIndex(function (x) { return x && idEq(x.id, u.goalId); });
    if (gi >= 0) goals.splice(gi, 1);
    if (Array.isArray(appData.lifeGoalOrder) && u.goalUid) {
      const oi = appData.lifeGoalOrder.indexOf(u.goalUid);
      if (oi >= 0) appData.lifeGoalOrder.splice(oi, 1);
    }
  } else if (u.kind === 'train') {
    const tp = lifePhaseById(u.id);
    if (tp && tp.log) {
      if (u.prev) tp.log[u.date] = u.prev; else delete tp.log[u.date];
      touchRecord(tp);
    }
  } else {
    const p = lifePhaseById(u.id);
    if (p && u.kind === 'clear') {
      p.days = u.snap.days; p.log = u.snap.log; p.lastSettledDate = u.snap.lastSettledDate;
      touchRecord(p);
    } else if (p && (u.kind === 'end' || u.kind === 'reopen')) {
      p.status = u.prev.status; p.closedReason = u.prev.closedReason; p.endedAt = u.prev.endedAt;
      if (u.prev.startDate !== undefined) p.startDate = u.prev.startDate;
      if (u.prev.lastSettledDate !== undefined) p.lastSettledDate = u.prev.lastSettledDate;
      touchRecord(p);
    }
  }
  saveData();
  lifePhaseRefresh();
  showToast('已撤销');
}

/* ---------- 三态 sheet：下一个阶段 / 清空 / 结束（+ 今日训练的完成确认） ---------- */
function openLifePhaseModal(kind, goalId, phaseId) {
  const g = lifeGoalById(goalId);
  if (!g) return;
  const ph = phaseId ? lifePhaseById(phaseId) : null;
  const list = lifePhaseOfGoal(g.id);
  const av = lifePhaseActiveOf(g.id);
  _phUi = {
    kind: String(kind || 'next'), goalId: g.id, phaseId: ph ? ph.id : null,
    src: ph ? 'copy' : 'blank', mode: 'sequence', name: '',
    totalDays: 30, graceDays: 2, weekdays: [1, 3, 5], importText: '',
    clearReset: false, endKind: 'closed', dayNo: 1
  };
  if (_phUi.kind === 'next') {
    _phUi.name = '阶段 ' + lifePhaseNoOf(list);
    _phUi.graceDays = ph ? Math.max(0, Number(ph.graceDays) || 0) : 2;
  }
  if (_phUi.kind === 'end' && ph) {
    _phUi.endKind = (typeof lifePhaseExhausted === 'function' && lifePhaseExhausted(ph)) ? 'completed' : 'closed';
  }
  if (_phUi.kind === 'train') {
    const p = ph || av;
    const entry = (p && p.log) ? p.log[lifePhaseToday()] : null;
    _phUi.dayNo = (entry && Number(entry.day)) || (p && typeof lifePhaseCurrentDayNo === 'function' ? lifePhaseCurrentDayNo(p) : 1);
  }
  renderLifePhaseModal();
  showModal('lifePhaseModal');
}
function closeLifePhaseModal() {
  closeModal('lifePhaseModal');
  _phUi = null;
  const b = document.getElementById('lifePhaseBody');
  if (b) b.innerHTML = '';
  const f = document.getElementById('lifePhaseFoot');
  if (f) f.innerHTML = '';
}
/* 分段控件（与目标表单同一套写法：灰底槽 + 浮起片） */
function _phShell(items, cur, act) {
  let r = '<div class="lg-seg-group">';
  (items || []).forEach(function (it) {
    const on = String(cur) === String(it.k);
    r += '<button class="lg-seg-item' + (on ? ' on' : '') + '"'
      + ' data-act="' + act + '" data-args=\'' + JSON.stringify([it.k]) + '\'>'
      + escapeHtml(it.label) + '</button>';
  });
  return r + '</div>';
}
function renderLifePhaseModal() {
  const box = document.getElementById('lifePhaseBody');
  if (!box || !_phUi) return;
  const foot = document.getElementById('lifePhaseFoot');
  const titleEl = document.getElementById('lifePhaseTitle');
  const boxEl = document.getElementById('lifePhaseBox');
  const keepScroll = boxEl ? boxEl.scrollTop : 0;
  const u = _phUi;
  const g = lifeGoalById(u.goalId);
  if (!g) return;
  const list = lifePhaseOfGoal(g.id);
  const ph = u.phaseId ? lifePhaseById(u.phaseId) : null;
  const today = lifePhaseToday();
  let h = '';
  let f = '';

  if (u.kind === 'next') {
    if (titleEl) titleEl.textContent = '开始下一阶段';
    h += '<div class="lg-form">';
    h += '<div class="lg-row"><span class="lg-row-k">内容来源</span>'
      + _phShell([
        { k: 'blank', label: '空白' },
        { k: 'copy', label: '复制上一阶段' },
        { k: 'import', label: '导入 JSON' }
      ], u.src, 'lifePhaseStartPick') + '</div>';
    h += '<div class="lg-row lg-row--block"><span class="lg-row-k">阶段名</span>'
      + '<input class="lg-row-in" maxlength="40" placeholder="例如：阶段 2 · 每天 20 分钟" value="' + escapeHtml(u.name || '') + '"'
      + ' data-input="lifePhaseStartName" data-input-args=\'["@value"]\'></div>';
    if (u.src === 'copy') {
      const srcPhase = (ph || lifePhaseActiveOf(g.id) || list[list.length - 1] || null);
      h += '<div class="lg-help lg-help--pad">'
        + (srcPhase ? ('复制「' + escapeHtml(lifePhaseTitle(srcPhase)) + '」的每天标题与任务（不带打卡记录）') : '还没有可复制的阶段，会按空白处理')
        + '</div>';
    } else if (u.src === 'import') {
      h += '<div class="lg-row lg-row--block"><span class="lg-row-k">粘贴 JSON（只取第一个阶段）</span>'
        + '<textarea class="lg-row-in lg-row-in--area" rows="4" placeholder=\'{"format":"bottle-training","version":2,...}\''
        + ' data-input="lifePhaseStartImport" data-input-args=\'["@value"]\'>' + escapeHtml(u.importText || '') + '</textarea></div>';
    } else {
      h += '<div class="lg-row"><span class="lg-row-k">推进方式</span>'
        + _phShell([
          { k: 'sequence', label: '按天' },
          { k: 'weekly', label: '按周循环' }
        ], u.mode, 'lifePhaseStartMode') + '</div>';
      if (u.mode === 'weekly') {
        h += '<div class="lg-row"><span class="lg-row-k">哪几天</span><div class="lg-ph-wds">';
        [1, 2, 3, 4, 5, 6, 7].forEach(function (d) {
          const on = (u.weekdays || []).indexOf(d) >= 0;
          h += '<button class="lg-ph-wd' + (on ? ' on' : '') + '" data-act="lifePhaseStartWeekday" data-args=\'' + JSON.stringify([d]) + '\'>'
            + LIFE_PHASE_WEEK_CN[d] + '</button>';
        });
        h += '</div></div>';
      } else {
        h += '<div class="lg-row"><span class="lg-row-k">多少天</span>'
          + '<input class="lg-row-v" type="number" inputmode="numeric" min="1" max="365" value="' + (Number(u.totalDays) || 30) + '"'
          + ' data-change="lifePhaseStartDays" data-change-args=\'["@value"]\'></div>';
        h += '<div class="lg-row"><span class="lg-row-k">宽限天数</span>'
          + '<input class="lg-row-v" type="number" inputmode="numeric" min="0" max="30" value="' + (Number(u.graceDays) || 0) + '"'
          + ' data-change="lifePhaseStartGrace" data-change-args=\'["@value"]\'></div>';
        h += '<div class="lg-help lg-help--pad">漏一天先用宽限顶上；宽限用完再漏一天，这个阶段会自动停在这里（已打的卡仍计入进度）。</div>';
      }
    }
    h += '</div>';
    /* 影响预告：走 lifePhaseNextPlan 的 formula，不在这里另算一份 */
    if (typeof lifePhaseNextPlan === 'function') {
      let res = null;
      try {
        const probe = { source: (u.src === 'copy') ? 'copy' : 'blank', name: u.name, mode: u.mode,
          totalDays: Number(u.totalDays) || 30, graceDays: Number(u.graceDays) || 0,
          weekdays: (u.weekdays || []).slice(), today: today };
        if (probe.source === 'copy') { const av = lifePhaseActiveOf(g.id); if (av) probe.fromPhaseId = av.id; }
        res = lifePhaseNextPlan(g, list, probe);
      } catch (e) { res = null; if (window.__silent) window.__silent(e, 'ui_goal_phase:formula'); }
      if (res && res.formula && res.formula.text) {
        h += '<div class="lg-ph-formula">' + escapeHtml(res.formula.text) + '</div>';
      }
    }
    f += '<button class="lg-btn" data-act="closeLifePhaseModal">取消</button>';
    f += '<button class="lg-btn primary" data-act="lifePhaseStartNext">开始</button>';
  } else if (u.kind === 'clear') {
    if (titleEl) titleEl.textContent = '清空阶段内容';
    if (!ph) { closeLifePhaseModal(); return; }
    h += '<div class="lg-help lg-help--pad">清空的是「' + escapeHtml(lifePhaseTitle(ph)) + '」的每天标题与任务。</div>';
    h += '<div class="lg-form">';
    h += '<div class="lg-row"><span class="lg-row-k">清到什么程度</span>'
      + _phShell([
        { k: '0', label: '只清内容' },
        { k: '1', label: '连打卡一起清' }
      ], u.clearReset ? '1' : '0', 'lifePhaseClearPick') + '</div>';
    h += '<div class="lg-help lg-help--pad">'
      + (u.clearReset
        ? '打卡记录也会清掉：进度条会退回 0，已打的 ' + lifePhaseDoneDays(ph) + ' 天不再计入。'
        : '保留骨架：天数和打卡记录都不动，只把每天写的任务清空。')
      + '</div></div>';
    f += '<button class="lg-btn" data-act="closeLifePhaseModal">取消</button>';
    f += '<button class="lg-btn primary" data-act="lifePhaseClearDo">清空</button>';
  } else if (u.kind === 'end') {
    if (titleEl) titleEl.textContent = '结束这个阶段';
    if (!ph) { closeLifePhaseModal(); return; }
    const ex = (typeof lifePhaseExhausted === 'function') && lifePhaseExhausted(ph);
    h += '<div class="lg-help lg-help--pad">「' + escapeHtml(lifePhaseTitle(ph)) + '」已打 ' + lifePhaseDoneDays(ph)
      + ' 天 / 共 ' + (Number(ph.totalDays) || 0) + ' 天。</div>';
    h += '<div class="lg-form">';
    h += '<div class="lg-row"><span class="lg-row-k">怎么结束</span>'
      + _phShell([
        { k: 'completed', label: '做完了' },
        { k: 'closed', label: '先停在这里' }
      ], u.endKind, 'lifePhaseEndPick') + '</div>';
    h += '<div class="lg-help lg-help--pad">'
      + (u.endKind === 'completed'
        ? (ex ? '这个阶段已经走完，标为「完成」。' : '还没走完全部天数：标「完成」要先打完剩下的天，先停在这里吧。')
        : '标为「停在这里」：已打的卡仍留在进度分母里，以后还能点「继续这个阶段」。')
      + '</div></div>';
    f += '<button class="lg-btn" data-act="closeLifePhaseModal">取消</button>';
    f += '<button class="lg-btn primary" data-act="lifePhaseEndDo"' + ((u.endKind === 'completed' && !ex) ? ' disabled' : '') + '>确定</button>';
  } else if (u.kind === 'train') {
    if (titleEl) titleEl.textContent = '完成今天';
    const p = ph || lifePhaseActiveOf(g.id);
    if (!p) { closeLifePhaseModal(); return; }
    const dayNo = Number(u.dayNo) || lifePhaseCurrentDayNo(p);
    h += '<div class="lg-ph-confirm">第 ' + dayNo + ' 天完成，明天第 ' + (dayNo + 1) + ' 天。</div>';
    h += '<div class="lg-help lg-help--pad">今天之后可以随时在「阶段编辑」里改内容；点错的话 12 秒内还能点 toast 撤销。</div>';
    f += '<button class="lg-btn" data-act="closeLifePhaseModal">取消</button>';
    f += '<button class="lg-btn primary" data-act="lifeTrainConfirmDone" data-args=\'' + JSON.stringify([g.id, p.id, today]) + '\'>完成今天</button>';
  }
  box.innerHTML = h;
  if (foot) foot.innerHTML = f;
  if (boxEl && keepScroll) boxEl.scrollTop = keepScroll;
}

function lifePhaseStartPick(v) { if (!_phUi) return; _phUi.src = String(v || 'blank'); renderLifePhaseModal(); }
function lifePhaseStartMode(v) { if (!_phUi) return; _phUi.mode = (String(v) === 'weekly') ? 'weekly' : 'sequence'; renderLifePhaseModal(); }
function lifePhaseStartName(v) { if (!_phUi) return; _phUi.name = String(v == null ? '' : v); }
function lifePhaseStartDays(v) { if (!_phUi) return; _phUi.totalDays = Math.min(365, Math.max(1, Math.round(Number(v) || 30))); renderLifePhaseModal(); }
function lifePhaseStartGrace(v) { if (!_phUi) return; _phUi.graceDays = Math.min(30, Math.max(0, Math.round(Number(v) || 0))); renderLifePhaseModal(); }
function lifePhaseStartWeekday(dayNo) {
  if (!_phUi) return;
  const d = Math.round(Number(dayNo) || 0);
  if (d < 1 || d > 7) return;
  const arr = (_phUi.weekdays || []).slice();
  const i = arr.indexOf(d);
  if (i >= 0) arr.splice(i, 1); else arr.push(d);
  arr.sort(function (a, b) { return a - b; });
  _phUi.weekdays = arr;
  renderLifePhaseModal();
}
function lifePhaseStartImport(v) { if (!_phUi) return; _phUi.importText = String(v == null ? '' : v); }

function lifePhaseStartNext() {
  if (!_phUi) return;
  const u = _phUi;
  const g = lifeGoalById(u.goalId);
  if (!g) return;
  const phases = lifePhaseOfGoal(g.id);
  const today = lifePhaseToday();
  if (u.src === 'blank' && u.mode === 'weekly' && !(u.weekdays || []).length) {
    showToast('按周循环至少选一天'); return;
  }
  const input = {
    source: (u.src === 'copy') ? 'copy' : 'blank', name: String(u.name || '').trim(),
    mode: u.mode, totalDays: Number(u.totalDays) || 30, graceDays: Number(u.graceDays) || 0,
    weekdays: (u.weekdays || []).slice(), today: today
  };
  if (u.src === 'copy') { const av = lifePhaseActiveOf(g.id); if (av) input.fromPhaseId = av.id; }
  if (u.src === 'import') {
    const r = (typeof lifePhaseDocValidate === 'function') ? lifePhaseDocValidate(String(u.importText || '')) : null;
    if (!r || !r.ok || !r.normalized || !(r.normalized.phases || []).length) {
      const e0 = (r && r.errors && r.errors[0]) ? r.errors[0] : null;
      showToast(e0 ? ((e0.path ? e0.path + '：' : '') + e0.message) : '这段 JSON 还不是可用的训练计划');
      return;
    }
    const np = r.normalized.phases[0];
    input.source = 'import';
    input.days = np.days; input.mode = np.mode; input.totalDays = np.totalDays;
    input.weekdays = np.weekdays || []; input.graceDays = np.graceDays || 0;
    if (!input.name) input.name = np.name || '';
  }
  const res = (typeof lifePhaseNextPlan === 'function') ? lifePhaseNextPlan(g, phases, input) : null;
  if (!res || !res.phase) return;
  const ph = res.phase;
  ph.id = 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  ph.uid = newUid('ph');
  ph.createdAt = Date.now(); ph.updatedAt = Date.now();
  if (!Array.isArray(appData.lifePhases)) appData.lifePhases = [];
  let oldBackup = null;
  const old = (res.patchOld && res.patchOld.id) ? lifePhaseById(res.patchOld.id) : null;
  if (old) {
    oldBackup = { id: old.id, status: old.status, closedReason: old.closedReason, endedAt: old.endedAt };
    old.status = res.patchOld.status;
    old.closedReason = res.patchOld.closedReason;
    old.endedAt = res.patchOld.endedAt;
    touchRecord(old);
  }
  appData.lifePhases.push(ph);
  touchRecord(ph);
  saveData();
  closeLifePhaseModal();
  lifePhaseRefresh();
  lifePhaseArmUndo({ kind: 'next', newId: ph.id, old: oldBackup }, '已开始「' + (lifePhaseTitle(ph)) + '」');
}

function lifePhaseClearPick(v) { if (!_phUi) return; _phUi.clearReset = String(v) === '1'; renderLifePhaseModal(); }
function lifePhaseClearDo() {
  if (!_phUi) return;
  const p = lifePhaseById(_phUi.phaseId);
  if (!p) return;
  if (typeof lifePhaseClearPlan !== 'function') return;
  const snap = {
    days: JSON.parse(JSON.stringify(Array.isArray(p.days) ? p.days : [])),
    log: JSON.parse(JSON.stringify(p.log || {})),
    lastSettledDate: p.lastSettledDate || null
  };
  const res = lifePhaseClearPlan(p, { resetProgress: !!_phUi.clearReset, today: lifePhaseToday() });
  p.days = res.patch.days;
  if (res.patch.log) p.log = res.patch.log;
  if (res.patch.lastSettledDate !== undefined) p.lastSettledDate = res.patch.lastSettledDate;
  touchRecord(p);
  saveData();
  closeLifePhaseModal();
  lifePhaseRefresh();
  lifePhaseArmUndo({ kind: 'clear', id: p.id, snap: snap }, '已清空阶段内容');
}

function lifePhaseEndPick(v) { if (!_phUi) return; _phUi.endKind = (String(v) === 'completed') ? 'completed' : 'closed'; renderLifePhaseModal(); }
function lifePhaseEndDo() {
  if (!_phUi) return;
  const p = lifePhaseById(_phUi.phaseId);
  if (!p) return;
  const wantCompleted = (_phUi.endKind === 'completed');
  const g = lifeGoalById(p.goalId);
  const can = (typeof lifePhaseCanAct === 'function')
    ? lifePhaseCanAct(p, g, wantCompleted ? 'complete' : 'close', { today: lifePhaseToday() })
    : { ok: true };
  if (!can.ok) { showToast(can.message || '现在不能结束这个阶段'); return; }
  const prev = { status: p.status, closedReason: p.closedReason, endedAt: p.endedAt };
  p.status = wantCompleted ? 'completed' : 'closed';
  p.closedReason = wantCompleted ? null : 'stopped';
  p.endedAt = lifePhaseToday();
  touchRecord(p);
  saveData();
  closeLifePhaseModal();
  lifePhaseRefresh();
  lifePhaseArmUndo({ kind: 'end', id: p.id, prev: prev }, wantCompleted ? '阶段已完成' : '阶段先停在这里');
}

/* 草稿阶段直接开始（详情里草稿卡的「开始这一阶段」）：状态机判过才写 */
function lifePhaseActivate(phaseId) {
  const p = lifePhaseById(phaseId);
  if (!p) return;
  const g = lifeGoalById(p.goalId);
  const av = lifePhaseActiveOf(p.goalId);
  const can = (typeof lifePhaseCanAct === 'function')
    ? lifePhaseCanAct(p, g, 'start', { today: lifePhaseToday(), activePhaseId: av ? av.id : null })
    : { ok: true };
  if (!can.ok) { showToast(can.message || '现在不能开始这个阶段'); return; }
  const today = lifePhaseToday();
  const prev = { status: p.status, closedReason: p.closedReason, endedAt: p.endedAt, startDate: p.startDate, lastSettledDate: p.lastSettledDate };
  p.status = 'active';
  p.closedReason = null;
  p.endedAt = null;
  p.startDate = p.startDate || today;
  p.lastSettledDate = addDaysStr(today, -1);
  touchRecord(p);
  saveData();
  lifePhaseRefresh();
  lifePhaseArmUndo({ kind: 'reopen', id: p.id, prev: prev }, '已开始「' + lifePhaseTitle(p) + '」');
}

function lifePhaseReopen(phaseId) {
  const p = lifePhaseById(phaseId);
  if (!p) return;
  const g = lifeGoalById(p.goalId);
  const av = lifePhaseActiveOf(p.goalId);
  const can = (typeof lifePhaseCanAct === 'function')
    ? lifePhaseCanAct(p, g, 'reopen', { today: lifePhaseToday(), activePhaseId: av ? av.id : null })
    : { ok: true };
  if (!can.ok) { showToast(can.message || '现在不能继续这个阶段'); return; }
  const today = lifePhaseToday();
  const prev = { status: p.status, closedReason: p.closedReason, endedAt: p.endedAt, startDate: p.startDate, lastSettledDate: p.lastSettledDate };
  p.status = 'active';
  p.closedReason = null;
  p.endedAt = null;
  if (!p.startDate) p.startDate = today;
  if (!p.lastSettledDate) p.lastSettledDate = addDaysStr(today, -1);
  touchRecord(p);
  saveData();
  lifePhaseRefresh();
  lifePhaseArmUndo({ kind: 'reopen', id: p.id, prev: prev }, '继续「' + lifePhaseTitle(p) + '」');
}

function lifePhaseDelete(phaseId) {
  const p = lifePhaseById(phaseId);
  if (!p) return;
  if (!Array.isArray(appData.lifePhases)) return;
  const idx = appData.lifePhases.findIndex(function (x) { return x && idEq(x.id, p.id); });
  if (idx < 0) return;
  appData.lifePhases.splice(idx, 1);
  if (_phEdit && idEq(_phEdit.id, p.id)) closeLifePhaseEditModal();
  saveData();
  lifePhaseRefresh();
  lifePhaseArmUndo({ kind: 'delete', phase: p, idx: idx }, '阶段已删除');
}

/* ---------- 阶段编辑（名称 / 模式 / 天数 / 周循环 / 宽限 + 按天折叠的任务） ---------- */
function openLifePhaseEdit(phaseId) {
  const p = lifePhaseById(phaseId);
  if (!p) return;
  const days = JSON.parse(JSON.stringify(Array.isArray(p.days) ? p.days : []));
  let total = Math.max(1, Number(p.totalDays) || days.length || 1);
  while (days.length < total) days.push({ day: days.length + 1, title: '', tasks: [] });
  if (days.length > total) days.length = total;
  _phEdit = {
    id: p.id, name: String(p.name || ''), mode: p.mode === 'weekly' ? 'weekly' : 'sequence',
    totalDays: total, graceDays: Math.max(0, Number(p.graceDays) || 0),
    weekdays: (Array.isArray(p.weekdays) ? p.weekdays : []).slice(),
    days: days, openDay: days.length ? 0 : -1
  };
  renderLifePhaseEditModal();
  showModal('lifePhaseEditModal');
}
function closeLifePhaseEditModal() {
  closeModal('lifePhaseEditModal');
  _phEdit = null;
  const b = document.getElementById('lifePhaseEditBody');
  if (b) b.innerHTML = '';
  const f = document.getElementById('lifePhaseEditFoot');
  if (f) f.innerHTML = '';
}
function _phEditTaskHtml(i, j, t) {
  const ty = String((t && t.type) || 'text');
  let h = '<div class="lg-ph-task">';
  h += '<div class="lg-ph-task-top">'
    + '<span class="lg-ph-ty">' + escapeHtml((typeof lifeTrainTypeLabel === 'function') ? lifeTrainTypeLabel(ty) : '阅读') + '</span>'
    + '<input class="lg-row-in lg-ph-tin" maxlength="60" placeholder="这条做什么" value="' + escapeHtml((t && t.title) || '') + '"'
    + ' data-input="lifePhaseTaskField" data-input-args=\'' + JSON.stringify([i, j, 'title', '@value']) + '\'>'
    + '<button class="lg-x" data-act="lifePhaseDelTask" data-args=\'' + JSON.stringify([i, j]) + '\' title="删除这条">×</button></div>';
  if (ty === 'write') {
    h += '<textarea class="lg-row-in lg-row-in--area" rows="2" placeholder="书写提示（显示在输入框里，可留空）"'
      + ' data-input="lifePhaseTaskField" data-input-args=\'' + JSON.stringify([i, j, 'prompt', '@value']) + '\'>'
      + escapeHtml((t && t.prompt) || '') + '</textarea>';
  } else if (ty === 'text') {
    /* 阅读任务的正文：今日训练里「开始阅读」打开的就是它（空一行分一段，支持 # 标题 / - 列表 / > 引用） */
    h += '<textarea class="lg-row-in lg-row-in--area" rows="3" placeholder="要读的正文（空一行分一段，支持 # 标题 / - 列表 / > 引用）"'
      + ' data-input="lifePhaseTaskField" data-input-args=\'' + JSON.stringify([i, j, 'text', '@value']) + '\'>'
      + escapeHtml((t && t.text) || '') + '</textarea>';
  } else if (ty === 'focus') {
    h += '<div class="lg-ph-task-focus"><span>专注</span>'
      + '<input class="lg-row-in lg-ph-tmin" type="number" inputmode="numeric" min="5" max="180" value="' + (Number(t && t.minutes) || 25) + '"'
      + ' data-change="lifePhaseTaskField" data-change-args=\'' + JSON.stringify([i, j, 'minutes', '@value']) + '\'>'
      + '<span>分钟</span></div>';
  } else if (ty === 'link') {
    h += '<input class="lg-row-in" placeholder="https://…" value="' + escapeHtml((t && t.url) || '') + '"'
      + ' data-input="lifePhaseTaskField" data-input-args=\'' + JSON.stringify([i, j, 'url', '@value']) + '\'>';
  }
  h += '<label class="lg-ph-req"><input type="checkbox"' + ((t && t.required === false) ? '' : ' checked')
    + ' data-change="lifePhaseTaskReq" data-change-args=\'' + JSON.stringify([i, j, '@checked']) + '\'> 必做（不勾也能过今天）</label>';
  h += '</div>';
  return h;
}
function renderLifePhaseEditModal() {
  const box = document.getElementById('lifePhaseEditBody');
  if (!box || !_phEdit) return;
  const foot = document.getElementById('lifePhaseEditFoot');
  const boxEl = document.getElementById('lifePhaseEditBox');
  const keepScroll = boxEl ? boxEl.scrollTop : 0;
  const d = _phEdit;
  let h = '<div class="lg-form">';
  h += '<div class="lg-row lg-row--block"><span class="lg-row-k">阶段名</span>'
    + '<input class="lg-row-in" maxlength="40" value="' + escapeHtml(d.name || '') + '"'
    + ' data-input="lifePhaseEditName" data-input-args=\'["@value"]\'></div>';
  h += '<div class="lg-row"><span class="lg-row-k">推进方式</span>'
    + _phShell([{ k: 'sequence', label: '按天' }, { k: 'weekly', label: '按周循环' }], d.mode, 'lifePhaseEditMode') + '</div>';
  if (d.mode === 'weekly') {
    h += '<div class="lg-row"><span class="lg-row-k">哪几天</span><div class="lg-ph-wds">';
    [1, 2, 3, 4, 5, 6, 7].forEach(function (k) {
      const on = (d.weekdays || []).indexOf(k) >= 0;
      h += '<button class="lg-ph-wd' + (on ? ' on' : '') + '" data-act="lifePhaseEditWeekday" data-args=\'' + JSON.stringify([k]) + '\'>'
        + LIFE_PHASE_WEEK_CN[k] + '</button>';
    });
    h += '</div></div>';
    h += '<div class="lg-help lg-help--pad">按周循环时「天数」是内容套数（不进进度分母），实际进度按目标区间里命中几个当天算。</div>';
  } else {
    h += '<div class="lg-row"><span class="lg-row-k">多少天</span>'
      + '<input class="lg-row-v" type="number" inputmode="numeric" min="1" max="365" value="' + (Number(d.totalDays) || 1) + '"'
      + ' data-change="lifePhaseEditDays" data-change-args=\'["@value"]\'></div>';
    h += '<div class="lg-row"><span class="lg-row-k">宽限天数</span>'
      + '<input class="lg-row-v" type="number" inputmode="numeric" min="0" max="30" value="' + (Number(d.graceDays) || 0) + '"'
      + ' data-input="lifePhaseEditGrace" data-input-args=\'["@value"]\'></div>';
  }
  h += '<div class="lg-row"><span class="lg-row-k">批量</span><div class="lg-ph-batch">'
    + '<button class="lg-mini" data-act="lifePhaseAddTaskAll" data-args=\'["focus"]\'>给所有天 +专注 25 分钟</button>'
    + '<button class="lg-mini" data-act="lifePhaseAddTaskAll" data-args=\'["text"]\'>+阅读</button>'
    + '<button class="lg-mini" data-act="lifePhaseAddTaskAll" data-args=\'["write"]\'>+书写</button>'
    + '<button class="lg-mini" data-act="lifePhaseAddTaskAll" data-args=\'["link"]\'>+链接</button>'
    + '</div></div>';
  let _tkAll = 0;
  (d.days || []).forEach(function (day) { _tkAll += ((day && Array.isArray(day.tasks)) ? day.tasks.length : 0); });
  h += '<div class="lg-help lg-help--pad">共 ' + (d.days || []).length + ' 天 · ' + _tkAll + ' 项任务</div>';
  h += '</div>';
  h += '<div class="lg-ph-days">';
  (d.days || []).forEach(function (day, i) {
    const open = (Number(d.openDay) === i);
    const tks = (day && Array.isArray(day.tasks)) ? day.tasks : [];
    h += '<div class="lg-ph-day' + (open ? ' open' : '') + '">';
    h += '<button class="lg-ph-dayhead" data-act="lifePhaseEditDayToggle" data-args=\'' + JSON.stringify([i]) + '\'>'
      + '<span class="lg-ph-dayno">第 ' + (i + 1) + ' 天</span>'
      + '<span class="lg-ph-dayt">' + ((day && day.title) ? ('· ' + escapeHtml(day.title)) : '') + '</span>'
      + '<span class="lg-ph-dayn">' + (tks.length ? ('· ' + tks.length + ' 项') : '') + '</span></button>';
    if (open) {
      h += '<div class="lg-ph-daybody">';
      h += '<input class="lg-row-in" maxlength="60" placeholder="这一天的标题（可留空）" value="' + escapeHtml((day && day.title) || '') + '"'
        + ' data-input="lifePhaseEditDayTitle" data-input-args=\'' + JSON.stringify([i, '@value']) + '\'>';
      tks.forEach(function (t, j) { h += _phEditTaskHtml(i, j, t); });
      h += '<div class="lg-ph-addrow">';
      [['text', '＋ 文本'], ['write', '＋ 书写'], ['focus', '＋ 专注'], ['link', '＋ 链接']].forEach(function (it) {
        h += '<button class="lg-mini" data-act="lifePhaseAddTask" data-args=\'' + JSON.stringify([i, it[0]]) + '\'>'
          + escapeHtml(it[1]) + '</button>';
      });
      h += '</div></div>';
    }
    h += '</div>';
  });
  h += '</div>';
  box.innerHTML = h;
  if (foot) {
    foot.innerHTML = '<button class="lg-btn danger" data-act="lifePhaseDelete" data-args=\'' + JSON.stringify([d.id]) + '\'>删除阶段</button>'
      + '<button class="lg-btn" data-act="closeLifePhaseEditModal">取消</button>'
      + '<button class="lg-btn primary" data-act="lifePhaseSaveEdit">保存</button>';
  }
  if (boxEl && keepScroll) boxEl.scrollTop = keepScroll;
}
function lifePhaseEditName(v) { if (!_phEdit) return; _phEdit.name = String(v == null ? '' : v); }
function lifePhaseEditMode(v) { if (!_phEdit) return; _phEdit.mode = (String(v) === 'weekly') ? 'weekly' : 'sequence'; renderLifePhaseEditModal(); }
function lifePhaseEditDays(v) {
  if (!_phEdit) return;
  const p = lifePhaseById(_phEdit.id);
  const n = Math.round(Number(v) || 0);
  if (!p) return;
  /* 用草稿当探针跑纯函数：天数下限 / 「后面有打卡」这两条判定只此一处 */
  const probe = Object.assign({}, p, { days: _phEdit.days, totalDays: _phEdit.totalDays });
  const res = (typeof lifePhaseResizeDays === 'function')
    ? lifePhaseResizeDays(probe, n) : { ok: false, message: '现在改不了天数' };
  if (!res.ok) { showToast(res.message || '这个天数不行'); renderLifePhaseEditModal(); return; }
  _phEdit.totalDays = res.patch.totalDays;
  _phEdit.days = res.patch.days;
  if (Number(_phEdit.openDay) >= _phEdit.days.length) _phEdit.openDay = -1;
  renderLifePhaseEditModal();
}
function lifePhaseEditGrace(v) { if (!_phEdit) return; _phEdit.graceDays = Math.min(30, Math.max(0, Math.round(Number(v) || 0))); }
function lifePhaseEditWeekday(dayNo) {
  if (!_phEdit) return;
  const k = Math.round(Number(dayNo) || 0);
  if (k < 1 || k > 7) return;
  const arr = (_phEdit.weekdays || []).slice();
  const i = arr.indexOf(k);
  if (i >= 0) arr.splice(i, 1); else arr.push(k);
  arr.sort(function (a, b) { return a - b; });
  _phEdit.weekdays = arr;
  renderLifePhaseEditModal();
}
function lifePhaseEditDayToggle(i) {
  if (!_phEdit) return;
  const idx = Number(i) || 0;
  _phEdit.openDay = (Number(_phEdit.openDay) === idx) ? -1 : idx;
  renderLifePhaseEditModal();
}
function lifePhaseEditDayTitle(i, v) {
  if (!_phEdit) return;
  const day = _phEdit.days[Number(i)];
  if (!day) return;
  day.title = String(v == null ? '' : v);
}
/* 新增任务的默认标题：空标题会显示成「（未命名）」，先给一句能改的占位 */
function _phDefaultTaskTitle(ty) {
  if (ty === 'write') return '写两句';
  if (ty === 'focus') return '专注 25 分钟';
  if (ty === 'link') return '看一条链接';
  return '读一段';
}
function lifePhaseAddTask(i, type) {
  if (!_phEdit) return;
  const day = _phEdit.days[Number(i)];
  if (!day) return;
  if (!Array.isArray(day.tasks)) day.tasks = [];
  const ty = ['text', 'write', 'focus', 'link'].indexOf(String(type)) >= 0 ? String(type) : 'text';
  day.tasks.push({
    id: 't_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    type: ty, title: _phDefaultTaskTitle(ty), text: '', prompt: '',
    minutes: ty === 'focus' ? 25 : 0, url: '', required: true
  });
  _phEdit.openDay = Number(i);
  renderLifePhaseEditModal();
}
function lifePhaseDelTask(i, j) {
  if (!_phEdit) return;
  const day = _phEdit.days[Number(i)];
  if (!day || !Array.isArray(day.tasks)) return;
  day.tasks.splice(Number(j), 1);
  renderLifePhaseEditModal();
}
function lifePhaseTaskField(i, j, key, v) {
  if (!_phEdit) return;
  const day = _phEdit.days[Number(i)];
  const t = day && day.tasks ? day.tasks[Number(j)] : null;
  if (!t) return;
  const k = String(key || '');
  if (k === 'minutes') t.minutes = Math.min(180, Math.max(5, Math.round(Number(v) || 25)));
  else if (k === 'required') t.required = !!v;
  else t[k] = String(v == null ? '' : v);
}
function lifePhaseTaskReq(i, j, checked) {
  if (!_phEdit) return;
  const day = _phEdit.days[Number(i)];
  const t = day && day.tasks ? day.tasks[Number(j)] : null;
  if (!t) return;
  t.required = !!checked;
}
function lifePhaseAddTaskAll(type) {
  if (!_phEdit) return;
  const ty = ['text', 'write', 'focus', 'link'].indexOf(String(type)) >= 0 ? String(type) : 'focus';
  (_phEdit.days || []).forEach(function (day) {
    if (!day) return;
    if (!Array.isArray(day.tasks)) day.tasks = [];
    day.tasks.push({
      id: 't_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      type: ty, title: _phDefaultTaskTitle(ty), text: '', prompt: '',
      minutes: ty === 'focus' ? 25 : 0, url: '', required: true
    });
  });
  renderLifePhaseEditModal();
  showToast('已给 ' + (_phEdit.days || []).length + ' 天各加一条');
}
function lifePhaseSaveEdit() {
  if (!_phEdit) return;
  const p = lifePhaseById(_phEdit.id);
  if (!p) { closeLifePhaseEditModal(); return; }
  const d = _phEdit;
  const days = (d.days || []).map(function (day, i) {
    return {
      day: i + 1,
      title: String((day && day.title) || ''),
      tasks: (day && Array.isArray(day.tasks) ? day.tasks : []).filter(function (t) {
        return t && typeof t === 'object';
      }).map(function (t) {
        return {
          id: t.id || ('t_' + i + '_' + Math.random().toString(36).slice(2, 6)),
          type: ['text', 'write', 'focus', 'link'].indexOf(String(t.type)) >= 0 ? t.type : 'text',
          title: String(t.title || ''), text: String(t.text || ''), prompt: String(t.prompt || ''),
          minutes: Math.min(180, Math.max(0, Math.round(Number(t.minutes) || 0))),
          url: String(t.url || ''), required: t.required !== false
        };
      })
    };
  });
  const maxLen = (typeof PHASE_NAME_MAX === 'number') ? PHASE_NAME_MAX : 40;
  p.name = String(d.name || '').trim().slice(0, maxLen) || lifePhaseTitle(p);
  p.mode = d.mode === 'weekly' ? 'weekly' : 'sequence';
  p.weekdays = p.mode === 'weekly' ? (d.weekdays || []).slice().sort(function (a, b) { return a - b; }) : [];
  p.graceDays = p.mode === 'weekly' ? 0 : Math.min(30, Math.max(0, Number(d.graceDays) || 0));
  p.totalDays = days.length;
  p.days = days;
  touchRecord(p);
  saveData();
  closeLifePhaseEditModal();
  lifePhaseRefresh();
  showToast('阶段已保存');
}

/* ---------- 阶段历史（详情里的折叠列表，只读回看） ---------- */
function lifePhaseHistoryHtml(goalId) {
  const list = lifePhaseOfGoal(goalId).filter(function (p) {
    return p && p.status !== 'active' && p.status !== 'draft';
  });
  if (!list.length) return '';
  const open = !!_phHistOpen[goalId];
  let h = '<div class="lg-ph-hist">';
  h += '<button class="lg-ph-histbtn" data-act="lifePhaseToggleHistory" data-args=\'' + JSON.stringify([goalId]) + '\'>'
    + (open ? '收起阶段历史' : ('阶段历史（' + list.length + '）')) + '</button>';
  if (open) {
    list.forEach(function (p) {
      const done = lifePhaseDoneDays(p);
      const total = p.mode === 'weekly' ? (p.totalDays || 0) + ' 套' : (Number(p.totalDays) || 0) + ' 天';
      h += '<div class="lg-ph-histrow">';
      h += '<div class="lg-ph-histh">' + escapeHtml(lifePhaseTitle(p))
        + '<span class="lg-ph-histb">' + escapeHtml(p.status === 'completed' ? '完成' : (p.status === 'closed' ? '停在这里' : p.status)) + '</span></div>';
      h += '<div class="lg-ph-histm">' + escapeHtml(String(p.startDate || '').slice(0, 10) || '—')
        + (p.endedAt ? ' → ' + escapeHtml(String(p.endedAt).slice(0, 10)) : '')
        + ' · 打了 ' + done + ' 天 · ' + escapeHtml(total) + '</div>';
      const keys = Object.keys(p.log || {}).sort();
      keys.forEach(function (k) {
        const e = p.log[k] || {};
        if (e.status !== 'done') return;
        const dayTitle = (Array.isArray(p.days) && p.days[(Number(e.day) || 1) - 1]) ? String(p.days[(Number(e.day) || 1) - 1].title || '') : '';
        h += '<div class="lg-ph-histd">' + escapeHtml(k) + ' · 第 ' + (Number(e.day) || 1) + ' 天'
          + (dayTitle ? ' · ' + escapeHtml(dayTitle) : '') + '</div>';
      });
      h += '</div>';
    });
  }
  h += '</div>';
  return h;
}
function lifePhaseToggleHistory(goalId) {
  if (_phHistOpen[goalId]) delete _phHistOpen[goalId];
  else _phHistOpen[goalId] = true;
  if (typeof renderLifeGoalDetail === 'function') renderLifeGoalDetail();
}
