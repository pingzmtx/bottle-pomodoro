// @layer: L1
/* ===== 模块: ui_goal_phase.js | 职责: 训练阶段（开始下一阶段 / 清空 / 结束 / 编辑 / 历史）| 分组: ui =====
 * 为什么单独一个文件：阶段写的是 appData.lifePhases（不是 lifeGoals），派生量（第几天 /
 * 已打几天 / 是否走完 / 影响算式）全部走 goal_phases.js 的纯函数，这里只做「收输入 + 出撤销」。
 * 撤销一律 12 秒：showToast 是队列，前面可能排着「已保存」的 3.4s。
 * 不写 confirm/alert：删除、清空、结束都是「立即生效 + toast 可点回」。
 * 函数索引（TOC）：lifePhaseById/lifePhaseOfGoal/lifePhaseActiveOf/lifePhaseToday/lifePhaseNoOf/lifePhaseUnitOf/lifePhaseRefresh/lifePhaseArmUndo/lifePhaseUndoNow/openLifePhaseModal/closeLifePhaseModal/_phShell（+26 更多）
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
/* 阶段改动后要重画的两处宿主：详情 sheet / 目标卡（训练内容外显在目标卡里） */
function lifePhaseRefresh() {
  try { if (typeof renderLifeGoalDetail === 'function') renderLifeGoalDetail(); } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_phase:detail'); }
  try { if (typeof renderLifePhasePage === 'function' && _phPage) renderLifePhasePage(); } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_phase:page'); }
  try { if (typeof renderLifeGoals === 'function') renderLifeGoals(); } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_phase:list'); }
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
    const oldDep = u.phase && u.phase.deposit ? JSON.parse(JSON.stringify(u.phase.deposit)) : null;
    appData.lifePhases.splice(Math.min(Math.max(0, u.idx), appData.lifePhases.length), 0, u.phase);
    if (typeof untombstone === 'function') untombstone(u.phase.uid);
    if (typeof touchRecord === 'function') touchRecord(u.phase);
    if (u.depPrev && typeof lifePhaseDepositUndoSettle === 'function') {
      if (!lifePhaseDepositUndoSettle(u.phase.id, u.depPrev, u.depSettleTx || null)) { showToast('金币不够，撤销不了这一步'); return; }
    }
  } else if (u.kind === 'next') {
    const arr = appData.lifePhases || [];
    const i = arr.findIndex(function (p) { return p && idEq(p.id, u.newId); });
    if (i >= 0) {
      if (typeof lifePhaseDepositRollbackStart === 'function') { if (!lifePhaseDepositRollbackStart(u.newId)) { showToast('金币不够，撤销不了这一步'); return; } }
      arr.splice(i, 1);
    }
    if (u.old) {
      const op = lifePhaseById(u.old.id);
      if (op) {
        if (u.oldDepPrev && typeof lifePhaseDepositUndoSettle === 'function') {
          if (!lifePhaseDepositUndoSettle(op.id, u.oldDepPrev, u.oldSettleTx)) { showToast('金币不够，撤销不了这一步'); return; }
        }
        op.status = u.old.status; op.closedReason = u.old.closedReason; op.endedAt = u.old.endedAt; touchRecord(op);
      }
    }
  } else if (u.kind === 'goalNew') {
    /* 导入为新目标之后的撤销：整条目标 + 它的阶段一起摘掉（不留孤儿阶段）；同样补墓碑 */
    const arr = appData.lifePhases || [];
    for (let i = arr.length - 1; i >= 0; i--) {
      if (arr[i] && idEq(arr[i].goalId, u.goalId)) {
        if (arr[i].uid && typeof tombstone === 'function') tombstone(arr[i].uid, 'ph');
        arr.splice(i, 1);
      }
    }
    const goals = appData.lifeGoals || [];
    const gi = goals.findIndex(function (x) { return x && idEq(x.id, u.goalId); });
    if (gi >= 0) {
      if (goals[gi].uid && typeof tombstone === 'function') tombstone(goals[gi].uid, 'lg');
      goals.splice(gi, 1);
    }
    if (Array.isArray(appData.lifeGoalOrder) && u.goalUid) {
      const oi = appData.lifeGoalOrder.indexOf(u.goalUid);
      if (oi >= 0) appData.lifeGoalOrder.splice(oi, 1);
    }
  } else if (u.kind === 'train') {
    const tp = lifePhaseById(u.id);
    if (tp) {
      if (tp.log) {
        if (u.prev) tp.log[u.date] = u.prev; else delete tp.log[u.date];
      }
      if (u.phasePrev) {
        tp.status = u.phasePrev.status;
        tp.closedReason = u.phasePrev.closedReason;
        tp.endedAt = u.phasePrev.endedAt;
      }
      if (u.depPrev && typeof lifePhaseDepositUndoSettle === 'function') {
        if (!lifePhaseDepositUndoSettle(tp.id, u.depPrev, u.depSettleTx || null)) { showToast('金币不够，撤销不了这一步'); return; }
      }
      touchRecord(tp);
    }
  } else if (u.kind === 'switch') {
    const tp = lifePhaseById(u.target.id);
    if (tp) {
      tp.status = u.target.status; tp.closedReason = u.target.closedReason; tp.endedAt = u.target.endedAt;
      tp.startDate = u.target.startDate; tp.lastSettledDate = u.target.lastSettledDate;
      tp.log = u.target.log;
      touchRecord(tp);
    }
    if (u.old) {
      const op = lifePhaseById(u.old.id);
      if (op) {
        if (u.old.depPrev && typeof lifePhaseDepositUndoSettle === 'function') {
          if (!lifePhaseDepositUndoSettle(op.id, u.old.depPrev, u.old.depSettleTx || null)) { showToast('金币不够，撤销不了这一步'); return; }
        }
        op.status = u.old.status; op.closedReason = u.old.closedReason; op.endedAt = u.old.endedAt;
        touchRecord(op);
      }
    }
  } else {
    const p = lifePhaseById(u.id);
    if (p && u.kind === 'clear') {
      p.days = u.snap.days; p.log = u.snap.log; p.lastSettledDate = u.snap.lastSettledDate;
      touchRecord(p);
    } else if (p && u.kind === 'start') {
      if (u.hadDep && typeof lifePhaseDepositRollbackStart === 'function') {
        if (!lifePhaseDepositRollbackStart(p.id)) { showToast('金币不够，撤销不了这一步'); return; }
      }
      p.status = u.prev.status; p.closedReason = u.prev.closedReason; p.endedAt = u.prev.endedAt;
      if (u.prev.startDate !== undefined) p.startDate = u.prev.startDate;
      if (u.prev.lastSettledDate !== undefined) p.lastSettledDate = u.prev.lastSettledDate;
      touchRecord(p);
    } else if (p && (u.kind === 'end' || u.kind === 'reopen')) {
      if (u.prev && u.prev.depPrev && typeof lifePhaseDepositUndoSettle === 'function') {
        if (!lifePhaseDepositUndoSettle(p.id, u.prev.depPrev, u.prev.depSettleTx || null)) { showToast('金币不够，撤销不了这一步'); return; }
      }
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
    src: ph ? 'copy' : 'blank', name: '',
    totalDays: 30, graceDays: 7, pace: 'quota',
    clearReset: false, endKind: 'closed', dayNo: 1, deposit: false, startNow: false
  };
  if (_phUi.kind === 'next') {
    _phUi.name = '阶段 ' + lifePhaseNoOf(list);
    _phUi.totalDays = ph ? Math.max(1, Number(ph.totalDays) || 30) : 30;
    _phUi.graceDays = ph ? Math.max(0, Number(ph.graceDays) || 0) : 7;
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
    const no = (typeof lifePhaseNoOf === 'function') ? lifePhaseNoOf(list) : 1;
    if (titleEl) titleEl.textContent = (no <= 1) ? '开始第一阶段' : '开始下一阶段';
    const hasPrev = list.length > 0;
    const spanDays = Math.min(365, Math.max(1, Math.round(Number(u.totalDays) || 30)));
    const srcCards = [
      { k: 'blank', t: '空白', d: '建 ' + spanDays + ' 天骨架' },
      { k: 'copy', t: '复制上一阶段', d: hasPrev ? '照抄结构，清空打卡' : '还没有上一阶段' }
    ];
    h += '<div class="lg-pm-sec"><div class="lg-pm-h">内容从哪来</div><div class="lg-pm-src">';
    srcCards.forEach(function (c) {
      const on = (u.src || 'blank') === c.k;
      h += '<button class="lg-pm-srcbtn' + (on ? ' on' : '') + '" data-act="lifePhaseStartPick" data-args=\''
        + JSON.stringify([c.k]) + '\' aria-pressed="' + (on ? 'true' : 'false') + '">'
        + '<span class="lg-pm-srct">' + escapeHtml(c.t) + '</span>'
        + '<span class="lg-pm-srcd">' + escapeHtml(c.d) + '</span></button>';
    });
    h += '</div></div>';

    h += '<div class="lg-pm-card">';
    h += '<label class="lg-pm-lab" for="lgPhStartName">阶段名'
      + '<span class="lg-pm-cnt" id="lgPhStartNameCnt">' + String(u.name || '').length + '/40</span></label>';
    h += '<input class="lg-pm-in" id="lgPhStartName" maxlength="40" placeholder="例如：阶段 1 · 每天 20 分钟" value="' + escapeHtml(u.name || '') + '"'
      + ' data-input="lifePhaseStartName" data-input-args=\'["@value"]\'>';
    h += '<div class="lg-pm-lab lg-pm-lab--mt">阶段节奏</div>'
      + _phShell([
        { k: 'quota', label: '按休息额度' },
        { k: 'free', label: '不限时 · 无挑战周期' }
      ], (u.pace === 'free') ? 'free' : 'quota', 'lifePhaseStartPace');
    if (u.src === 'copy') {
      const srcPhase = lifePhaseActiveOf(g.id)
        || list.slice().sort(function (a, b) { return (Number(b.no) || 0) - (Number(a.no) || 0); })[0] || null;
      h += '<div class="lg-pm-hint">' + (srcPhase
        ? ('照抄「' + escapeHtml(lifePhaseTitle(srcPhase)) + '」的每天标题与任务；打卡与答案留在历史里')
        : '还没有可复制的阶段，会按空白处理') + '</div>';
    } else if (u.pace === 'free') {
      h += '<div class="lg-pm-grid2">'
        + '<div class="lg-pm-box"><span class="lg-pm-lab">这个阶段多少天</span>'
        + '<div class="lg-pm-step"><button class="lg-pm-stepbtn" data-act="lifePhaseStartDaysStep" data-args=\'[-5]\' aria-label="少 5 天">−</button>'
        + '<input class="lg-pm-num" type="number" inputmode="numeric" min="1" max="365" value="' + spanDays + '"'
        + ' data-change="lifePhaseStartDays" data-change-args=\'["@value"]\'>'
        + '<button class="lg-pm-stepbtn" data-act="lifePhaseStartDaysStep" data-args=\'[5]\' aria-label="多 5 天">＋</button></div>'
        + '<span class="lg-pm-hint">1–365 天内容</span></div></div>';
      h += '<div class="lg-pm-hint lg-pm-restsum">' + escapeHtml(
        '不限时：不设挑战周期，哪天有空就练，打完这 ' + spanDays + ' 天内容就自动算完成，漏练不会停下。'
      ) + '</div>';
    } else {
      const restDays = Math.min(spanDays - 1, Math.max(0, Math.round(Number(u.graceDays) || 0)));
      const trainDays = Math.max(1, spanDays - restDays);
      h += '<div class="lg-pm-grid2">'
        + '<div class="lg-pm-box"><span class="lg-pm-lab">这个阶段多少天</span>'
        + '<div class="lg-pm-step"><button class="lg-pm-stepbtn" data-act="lifePhaseStartDaysStep" data-args=\'[-5]\' aria-label="少 5 天">−</button>'
        + '<input class="lg-pm-num" type="number" inputmode="numeric" min="1" max="365" value="' + spanDays + '"'
        + ' data-change="lifePhaseStartDays" data-change-args=\'["@value"]\'>'
        + '<button class="lg-pm-stepbtn" data-act="lifePhaseStartDaysStep" data-args=\'[5]\' aria-label="多 5 天">＋</button></div>'
        + '<span class="lg-pm-hint">含休息日，1–365 天</span></div>'
        + '<div class="lg-pm-box"><span class="lg-pm-lab">休息天数</span>'
        + '<div class="lg-pm-step"><button class="lg-pm-stepbtn" data-act="lifePhaseStartGraceStep" data-args=\'[-1]\' aria-label="少 1 天">−</button>'
        + '<input class="lg-pm-num" type="number" inputmode="numeric" min="0" max="' + Math.max(0, spanDays - 1) + '" value="' + restDays + '"'
        + ' data-change="lifePhaseStartGrace" data-change-args=\'["@value"]\'>'
        + '<button class="lg-pm-stepbtn" data-act="lifePhaseStartGraceStep" data-args=\'[1]\' aria-label="多 1 天">＋</button></div>'
        + '<span class="lg-pm-hint">哪天没练自动抵扣</span></div>'
        + '</div>';
      h += '<div class="lg-pm-hint lg-pm-restsum">' + escapeHtml(
        spanDays + ' 天里练 ' + trainDays + ' 天 · 休息 ' + restDays + ' 天（哪天没练就自动算休息，周六也能练）'
      ) + '</div>';
      h += '<div class="lg-pm-hint">休息额度用完后再漏一天，这个阶段会自动停在这里（已打的卡仍计入进度）。</div>';
    }
    h += '</div>';
    /* 先准备、再开始：默认存草稿（不计进度、不扣押金、D1 不启动），填完内容后在卡片上点「开始这一阶段」；
       想现在就开始的切到「立即开始」，押金挑战跟原来一样在这时选。 */
    h += '<div class="lg-pm-card"><div class="lg-pm-lab">创建后</div>'
      + _phShell([
        { k: '0', label: '先保存，填完再开始' },
        { k: '1', label: '立即开始（今天 = D1）' }
      ], u.startNow ? '1' : '0', 'lifePhaseStartNow')
      + '<div class="lg-pm-hint">' + (u.startNow
        ? '创建后今天就是第 1 天，立刻开始按天打卡。'
        : '先存成草稿：不计进度、不扣押金、不开始 D1。先把这 ' + spanDays + ' 天内容填完，准备好了再点「开始这一阶段」交押金开始。')
      + '</div></div>';
    if (u.startNow && typeof lifePhaseDepositChoiceHtml === 'function') {
      h += lifePhaseDepositChoiceHtml((u.pace === 'free') ? 'free' : 'quota', spanDays, (u.pace === 'free') ? 0 : Math.min(spanDays - 1, Math.max(0, Math.round(Number(u.graceDays) || 0))));
    }

    /* 影响预告：走 lifePhaseNextPlan 的 formula，不在这里另算一份 */
    if (typeof lifePhaseNextPlan === 'function') {
      let res = null;
      try {
        const restP = (u.pace === 'free') ? 0 : Math.min(spanDays - 1, Math.max(0, Math.round(Number(u.graceDays) || 0)));
        const probe = { source: (u.src === 'copy') ? 'copy' : 'blank', name: u.name, mode: 'sequence',
          totalDays: Math.max(1, spanDays - restP), graceDays: restP, pace: (u.pace === 'free') ? 'free' : 'quota',
          weekdays: [], today: today };
        if (probe.source === 'copy') { const av = lifePhaseActiveOf(g.id); if (av) probe.fromPhaseId = av.id; }
        res = lifePhaseNextPlan(g, list, probe);
      } catch (e) { res = null; if (window.__silent) window.__silent(e, 'ui_goal_phase:formula'); }
      if (res && res.formula && res.formula.text) {
        h += '<div class="lg-pm-preview"><span class="lg-pm-h">影响预告</span>'
          + '<div class="lg-pm-prevt">' + escapeHtml(res.formula.text) + '</div></div>';
      }
    }
    f += '<button class="lg-btn" data-act="closeLifePhaseModal">取消</button>';
    f += '<button class="lg-btn primary" data-act="lifePhaseStartNext">' + (u.startNow ? '开始' : '保存草稿') + '</button>';
  } else if (u.kind === 'start') {
    if (titleEl) titleEl.textContent = '开始这个阶段';
    if (!ph) { closeLifePhaseModal(); return; }
    const isFreeS = (typeof lifePhasePace === 'function' ? lifePhasePace(ph) : 'quota') === 'free';
    const spanS = isFreeS ? (Number(ph.totalDays) || 1) : ((Number(ph.totalDays) || 1) + (Number(ph.graceDays) || 0));
    const restS = isFreeS ? 0 : (Number(ph.graceDays) || 0);
    const daysS = Array.isArray(ph.days) ? ph.days : [];
    const filledS = daysS.filter(function (d) { return d && (String(d.title || '').trim() || (Array.isArray(d.tasks) && d.tasks.length)); }).length;
    h += '<div class="lg-pm-card"><div class="lg-pm-lab">' + escapeHtml(lifePhaseTitle(ph)) + '</div>'
      + '<div class="lg-pm-hint">共 ' + spanS + ' 天' + (isFreeS ? '（不限时）' : (' · 练 ' + (Number(ph.totalDays) || 1) + ' 天 · 休 ' + restS + ' 天'))
      + ' · 已填内容 ' + filledS + '/' + Math.max(1, daysS.length) + ' 天</div>'
      + '<div class="lg-pm-hint">开始后今天就是第 1 天。空白日（没标题也没任务）跨天自动算完成；有内容的日子漏练会扣休息额度。</div></div>';
    if (typeof lifePhaseDepositChoiceHtml === 'function') {
      h += lifePhaseDepositChoiceHtml(isFreeS ? 'free' : 'quota', spanS, restS);
    }
    f += '<button class="lg-btn" data-act="closeLifePhaseModal">取消</button>';
    f += '<button class="lg-btn primary" data-act="lifePhaseActivateConfirm">开始</button>';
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
function lifePhaseStartPace(v) { if (!_phUi) return; _phUi.pace = (String(v) === 'free') ? 'free' : 'quota'; renderLifePhaseModal(); }
function lifePhaseStartNow(v) { if (!_phUi) return; _phUi.startNow = String(v) === '1'; renderLifePhaseModal(); }
function lifePhaseStartName(v) {
  if (!_phUi) return;
  _phUi.name = String(v == null ? '' : v);
  const c = document.getElementById('lgPhStartNameCnt');
  if (c) c.textContent = _phUi.name.length + '/40';
}
function lifePhaseStartDaysStep(delta) {
  if (!_phUi) return;
  _phUi.totalDays = Math.min(365, Math.max(1, Math.round((Number(_phUi.totalDays) || 30) + (Number(delta) || 0))));
  renderLifePhaseModal();
}
function lifePhaseStartGraceStep(delta) {
  if (!_phUi) return;
  const maxRest = Math.max(0, Math.min(365, Math.round(Number(_phUi.totalDays) || 30) - 1));
  _phUi.graceDays = Math.min(maxRest, Math.max(0, Math.round((Number(_phUi.graceDays) || 0) + (Number(delta) || 0))));
  renderLifePhaseModal();
}
function lifePhaseStartDays(v) {
  if (!_phUi) return;
  _phUi.totalDays = Math.min(365, Math.max(1, Math.round(Number(v) || 30)));
  _phUi.graceDays = Math.min(Math.max(0, _phUi.totalDays - 1), Math.max(0, Math.round(Number(_phUi.graceDays) || 0)));
  renderLifePhaseModal();
}
function lifePhaseStartGrace(v) {
  if (!_phUi) return;
  const maxRest = Math.max(0, Math.min(365, Math.round(Number(_phUi.totalDays) || 30) - 1));
  _phUi.graceDays = Math.min(maxRest, Math.max(0, Math.round(Number(v) || 0)));
  renderLifePhaseModal();
}
function lifePhaseStartNext() {
  if (!_phUi) return;
  const u = _phUi;
  const g = lifeGoalById(u.goalId);
  if (!g) return;
  const phases = lifePhaseOfGoal(g.id);
  const today = lifePhaseToday();
  const spanDays = Math.min(365, Math.max(1, Math.round(Number(u.totalDays) || 30)));
  const isFree = (u.pace === 'free');
  const restDays = isFree ? 0 : Math.min(spanDays - 1, Math.max(0, Math.round(Number(u.graceDays) || 0)));
  const trainDays = isFree ? spanDays : Math.max(1, spanDays - restDays);
  if (u.src === 'blank' && trainDays < 1) { showToast('至少要留一天训练'); return; }
  const input = {
    source: (u.src === 'copy') ? 'copy' : 'blank', name: String(u.name || '').trim(),
    mode: 'sequence', totalDays: trainDays, graceDays: restDays,
    pace: isFree ? 'free' : 'quota',
    weekdays: [], today: today
  };
  if (u.src === 'copy') { const av = lifePhaseActiveOf(g.id); if (av) input.fromPhaseId = av.id; }
  const res = (typeof lifePhaseNextPlan === 'function') ? lifePhaseNextPlan(g, phases, input) : null;
  if (!res || !res.phase) return;
  const ph = res.phase;
  ph.id = 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  ph.uid = newUid('ph');
  ph.createdAt = Date.now(); ph.updatedAt = Date.now();
  if (!Array.isArray(appData.lifePhases)) appData.lifePhases = [];
  if (!u.startNow) {
    /* 先保存草稿：不计进度、不扣押金、不开始 D1；旧 active 原样不动 */
    ph.status = 'draft';
    ph.startDate = null;
    ph.lastSettledDate = null;
    ph.log = {};
    appData.lifePhases.push(ph);
    touchRecord(ph);
    saveData();
    closeLifePhaseModal();
    lifePhaseRefresh();
    lifePhaseArmUndo({ kind: 'next', newId: ph.id, old: null, oldDepPrev: null, oldSettleTx: null },
      '已保存为草稿：填完内容后再点「开始这一阶段」');
    return;
  }
  let oldBackup = null, oldDepPrev = null, oldSettleTx = null;
  const old = (res.patchOld && res.patchOld.id) ? lifePhaseById(res.patchOld.id) : null;
  if (old) {
    oldBackup = { id: old.id, status: old.status, closedReason: old.closedReason, endedAt: old.endedAt };
    old.status = res.patchOld.status;
    old.closedReason = res.patchOld.closedReason;
    old.endedAt = res.patchOld.endedAt;
    touchRecord(old);
    if (old.deposit && old.deposit.state === 'held' && typeof lifePhaseDepositSettle === 'function') {
      oldDepPrev = JSON.parse(JSON.stringify(old.deposit));
      lifePhaseDepositSettle(old.id, old.status === 'completed' ? 'done' : 'quit');
      oldSettleTx = old.deposit.settleTxId || null;
    }
  }
  appData.lifePhases.push(ph);
  touchRecord(ph);
  let depOk = false;
  if (u.deposit === true && typeof lifePhaseDepositOnStart === 'function') depOk = lifePhaseDepositOnStart(ph);
  saveData();
  closeLifePhaseModal();
  lifePhaseRefresh();
  lifePhaseArmUndo({ kind: 'next', newId: ph.id, old: oldBackup, oldDepPrev: oldDepPrev, oldSettleTx: oldSettleTx }, '已开始「' + (lifePhaseTitle(ph)) + '」' + (depOk ? ' · 已押 100 🪙' : ''));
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
  const prev = { status: p.status, closedReason: p.closedReason, endedAt: p.endedAt,
    depPrev: (p.deposit ? JSON.parse(JSON.stringify(p.deposit)) : null), depSettleTx: null };
  p.status = wantCompleted ? 'completed' : 'closed';
  p.closedReason = wantCompleted ? null : 'stopped';
  p.endedAt = lifePhaseToday();
  touchRecord(p);
  if (p.deposit && p.deposit.state === 'held' && typeof lifePhaseDepositSettle === 'function') {
    lifePhaseDepositSettle(p.id, wantCompleted ? 'done' : 'quit');
    prev.depSettleTx = p.deposit.settleTxId || null;
  }
  saveData();
  closeLifePhaseModal();
  lifePhaseRefresh();
  lifePhaseArmUndo({ kind: 'end', id: p.id, prev: prev }, wantCompleted ? '阶段已完成' : '阶段先停在这里');
}

/* 草稿阶段直接开始（详情里草稿卡的「开始这一阶段」）：状态机判过才写 */
/* 草稿卡「开始这一阶段」：先弹确认 sheet（看内容填了多少、选押金挑战），点「开始」才真的开始 */
function lifePhaseActivate(phaseId) {
  const p = lifePhaseById(phaseId);
  if (!p) return;
  const g = lifeGoalById(p.goalId);
  if (!g) return;
  const av = lifePhaseActiveOf(p.goalId);
  if (av && av.id !== p.id) { showToast('「' + lifePhaseTitle(av) + '」还在进行中，先把它结束再开始这个阶段'); return; }
  openLifePhaseModal('start', g.id, p.id);
}
function lifePhaseActivateConfirm() {
  if (!_phUi) return;
  const p = lifePhaseById(_phUi.phaseId);
  if (!p) return;
  const g = lifeGoalById(p.goalId);
  const av = lifePhaseActiveOf(p.goalId);
  if (av && av.id !== p.id) { showToast('「' + lifePhaseTitle(av) + '」还在进行中，先把它结束再开始这个阶段'); return; }
  const can = (typeof lifePhaseCanAct === 'function')
    ? lifePhaseCanAct(p, g, 'start', { today: lifePhaseToday(), activePhaseId: av ? av.id : null })
    : { ok: true };
  if (!can.ok) { showToast(can.message || '现在不能开始这个阶段'); return; }
  const today = lifePhaseToday();
  const prev = { status: p.status, closedReason: p.closedReason, endedAt: p.endedAt, startDate: p.startDate, lastSettledDate: p.lastSettledDate };
  const wantDep = _phUi.deposit === true;
  p.status = 'active';
  p.closedReason = null;
  p.endedAt = null;
  p.startDate = today;
  p.lastSettledDate = addDaysStr(today, -1);
  if (!p.log || typeof p.log !== 'object') p.log = {};
  touchRecord(p);
  let depOk = false;
  if (wantDep && typeof lifePhaseDepositOnStart === 'function') depOk = lifePhaseDepositOnStart(p);
  saveData();
  closeLifePhaseModal();
  lifePhaseRefresh();
  lifePhaseArmUndo({ kind: 'start', id: p.id, prev: prev, hadDep: depOk },
    '已开始「' + lifePhaseTitle(p) + '」' + (depOk ? ' · 已押 100 🪙' : ''));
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
  p.lastSettledDate = addDaysStr(today, -1);
  touchRecord(p);
  saveData();
  lifePhaseRefresh();
  lifePhaseArmUndo({ kind: 'reopen', id: p.id, prev: prev }, '继续「' + lifePhaseTitle(p) + '」');
}

/* 切换 / 复训当前训练阶段：另一个阶段先暂停，target 变成唯一 active；
   target 已完成/已走完或者 restart=true 时清空 log 从第 1 天重来。 */
function lifePhaseSwitchTo(phaseId, opts) {
  const p = lifePhaseById(phaseId);
  if (!p) return;
  const g = lifeGoalById(p.goalId);
  if (!g) return;
  if ((g.status || 'active') !== 'active') { showToast('这个目标已经了结了，先恢复它'); return; }
  const o = opts || {};
  if (p.status === 'active' && !o.restart) { showToast('这个阶段正在训练中'); return; }
  const today = lifePhaseToday();
  const all = lifePhaseOfGoal(p.goalId);
  const plan = (typeof lifePhaseSwitchPlan === 'function') ? lifePhaseSwitchPlan(all, p.id, today, { restart: !!o.restart }) : null;
  if (!plan) { showToast('现在不能切换到这个阶段'); return; }
  const old = plan.patchOld ? lifePhaseById(plan.patchOld.id) : null;
  const prevOld = old ? { id: old.id, status: old.status, closedReason: old.closedReason, endedAt: old.endedAt,
    depPrev: (old.deposit ? JSON.parse(JSON.stringify(old.deposit)) : null) } : null;
  const prevTarget = { id: p.id, status: p.status, closedReason: p.closedReason, endedAt: p.endedAt,
    startDate: p.startDate, lastSettledDate: p.lastSettledDate,
    log: JSON.parse(JSON.stringify(p.log || {})) };
  if (old) {
    old.status = plan.patchOld.status;
    old.closedReason = plan.patchOld.closedReason;
    old.endedAt = plan.patchOld.endedAt;
    touchRecord(old);
    if (old.deposit && old.deposit.state === 'held' && typeof lifePhaseDepositSettle === 'function') {
      lifePhaseDepositSettle(old.id, old.status === 'completed' ? 'done' : 'quit');
      prevOld.depSettleTx = old.deposit.settleTxId || null;
    }
  }
  p.status = plan.patchTarget.status;
  p.closedReason = plan.patchTarget.closedReason;
  p.endedAt = plan.patchTarget.endedAt;
  if (plan.patchTarget.startDate !== undefined) p.startDate = plan.patchTarget.startDate;
  if (plan.patchTarget.lastSettledDate !== undefined) p.lastSettledDate = plan.patchTarget.lastSettledDate;
  if (plan.patchTarget.log !== undefined) p.log = plan.patchTarget.log;
  touchRecord(p);
  saveData();
  lifePhaseRefresh();
  const msg = plan.restart ? ('已重新开始「' + lifePhaseTitle(p) + '」') : ('已切换到「' + lifePhaseTitle(p) + '」');
  lifePhaseArmUndo({ kind: 'switch', target: prevTarget, old: prevOld }, msg);
}
function lifePhaseResume(phaseId) { lifePhaseSwitchTo(phaseId, { restart: false }); }
function lifePhaseRetrain(phaseId) { lifePhaseSwitchTo(phaseId, { restart: true }); }

function lifePhaseDelete(phaseId) {
  const p = lifePhaseById(phaseId);
  if (!p) return;
  if (!Array.isArray(appData.lifePhases)) return;
  const idx = appData.lifePhases.findIndex(function (x) { return x && idEq(x.id, p.id); });
  if (idx < 0) return;
  let depPrev = (p.deposit ? JSON.parse(JSON.stringify(p.deposit)) : null), depSettleTx = null;
  if (p.deposit && p.deposit.state === 'held' && typeof lifePhaseDepositSettle === 'function') {
    lifePhaseDepositSettle(p.id, 'quit');
    depSettleTx = p.deposit.settleTxId || null;
  }
  appData.lifePhases.splice(idx, 1);
  if (p.uid && typeof tombstone === 'function') tombstone(p.uid, 'ph');
  if (_phEdit && idEq(_phEdit.id, p.id)) closeLifePhaseEditModal();
  saveData();
  lifePhaseRefresh();
  lifePhaseArmUndo({ kind: 'delete', phase: p, idx: idx, depPrev: depPrev, depSettleTx: depSettleTx }, '阶段已删除');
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
    id: p.id, name: String(p.name || ''), mode: 'sequence',
    totalDays: total, graceDays: Math.max(0, Number(p.graceDays) || 0),
    pace: (typeof lifePhasePace === 'function') ? lifePhasePace(p) : 'quota',
    startDate: String(p.startDate || '').slice(0, 10),
    days: days, openDay: days.length ? 0 : -1,
    setOpen: false, page: 0, showAll: false,
    selectMode: false, sel: {},
    batchOpen: false,
    batch: { mode: 'new', type: 'focus', title: '', text: '', prompt: '', minutes: 25, url: '', required: true,
      rule: { mode: 'daily', weekdays: [], interval: 2 }, ruleFrom: 1, startNo: 1, step: 1, srcDay: 1 }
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
  if (p.deposit && p.deposit.state === 'held') {
    const daysN = (d.days || []).length;
    const paceNew = (d.pace === 'free') ? 'free' : 'quota';
    if (daysN !== (Number(p.totalDays) || 0) || Math.round(Number(d.graceDays) || 0) !== (Number(p.graceDays) || 0)
        || paceNew !== (typeof lifePhasePace === 'function' ? lifePhasePace(p) : 'quota')) {
      showToast('押金期间不能改天数或节奏');
      return;
    }
  }
  p.name = String(d.name || '').trim().slice(0, maxLen) || lifePhaseTitle(p);
  p.mode = 'sequence';
  p.weekdays = [];
  p.restWeekdays = [];
  p.pace = (d.pace === 'free') ? 'free' : 'quota';
  p.graceDays = Math.min(365, Math.max(0, Math.round(Number(d.graceDays) || 0)));
  p.totalDays = days.length;
  p.days = days;
  if (d.logPatch) p.log = d.logPatch;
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
