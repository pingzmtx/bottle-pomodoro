// @layer: L1
/* ===== 模块: ui_goal_verdict.js | 职责: 目标结局唯一写入口 lifeGoalSetVerdict（收尾面板 / 编辑保存 / 复盘结局共用）| 分组: ui =====
 * 为什么收敛：status/achievedAt/doneAt/droppedAt/settledAt/lastReviewedAt 原先散在
 * lifeEvalDecide / settleLifeGoal / lifeGoalSave 三处，字段口径已经不一致（复盘会写 achievedAt，收尾不写）。
 * 现在四处都调这一个函数，谁能改什么一清二楚；调用方负责 saveData / 刷新 / 撤销提示。
 * verdict: active | achieved | dropped | keep | nextyear
 * opts: { from: 'eval'|'review'|'edit'|'settle', period: 'YYYY'（nextyear 用）, today: 'YYYY-MM-DD' }
 * 函数索引（TOC）：lifeGoalSetVerdict/lifeGoalUndoVerdict/lifeYearRewardHtml/lifeClaimYearReward
 * ============================================================ */
function lifeGoalSetVerdict(gid, verdict, opts) {
  const g = lifeGoalById(gid);
  if (!g) return { ok: false };
  const o = opts || {};
  const today = String(o.today || getTodayStr()).slice(0, 10);
  const TF = window.TFGoal;
  const prev = {
    status: g.status || 'active', settledAt: g.settledAt || 0, achievedAt: g.achievedAt || null,
    doneAt: g.doneAt || null, droppedAt: g.droppedAt || null, lastReviewedAt: g.lastReviewedAt || null,
    targetDate: g.targetDate || null, checkpoints: Array.isArray(g.checkpoints) ? JSON.parse(JSON.stringify(g.checkpoints)) : null
  };
  const v = String(verdict || '');
  if (v === 'achieved') {
    g.status = 'achieved';
    g.achievedAt = today;
    g.doneAt = today;
    g.settledAt = Date.now();
  } else if (v === 'dropped') {
    g.status = 'dropped';
    g.droppedAt = today;
    g.settledAt = Date.now();
    (appData.todos || []).forEach(function (t) { if (t && typeof idEq === 'function' ? idEq(t.lifeGoalId, g.id) : t.lifeGoalId === g.id) t.lifeGoalId = null; });
  } else if (v === 'keep') {
    const td = String(g.targetDate || '');
    let y = Number(td.slice(0, 4)), m = Number(td.slice(5, 7));
    if (!y || !m) { y = Number(today.slice(0, 4)); m = Number(today.slice(5, 7)) + 1; }
    else { m += 1; }
    if (m > 12) { m = 1; y += 1; }
    const dim = TF && TF.daysInMonth ? TF.daysInMonth(y, m) : 28;
    g.targetDate = y + '-' + (m < 10 ? '0' : '') + m + '-' + dim;
    g.status = 'active';
  } else if (v === 'nextyear') {
    const y = Number(o.period || today.slice(0, 4)) + 1;
    g.targetDate = y + '-12-31';
    g.status = 'active';
    g.checkpoints = [];
  } else {
    g.status = 'active';
    g.settledAt = 0;
  }
  if (o.from === 'review' || o.from === 'eval') g.lastReviewedAt = today;
  g.updatedAt = Date.now();
  return { ok: true, prev: prev };
}
function lifeGoalUndoVerdict(gid, prev) {
  const g = lifeGoalById(gid);
  if (!g || !prev) return false;
  ['status', 'settledAt', 'achievedAt', 'doneAt', 'droppedAt', 'lastReviewedAt', 'targetDate', 'checkpoints']
    .forEach(function (k) { if (prev[k] !== undefined && prev[k] !== null) g[k] = prev[k]; else if (k === 'checkpoints' && prev[k] === null) delete g.checkpoints; });
  g.updatedAt = Date.now();
  return true;
}

/* 年度全部目标完成 → 目标页头部一条「领取 100 🪙」（唯一入口；不自动发，每年一次，不提供撤销） */
function lifeYearRewardHtml() {
  const year = getTodayStr().slice(0, 4);
  const rec = (appData.lifeYearReward || {})[year];
  if (rec) return '<div class="lg-yreward done">今年目标全部完成 · 已领取 100 🪙</div>';
  const TF = window.TFGoal;
  if (!TF || typeof TF.lifeYearAllDone !== 'function') return '';
  if (!TF.lifeYearAllDone(appData, year, getTodayStr())) return '';
  return '<div class="lg-yreward"><button class="lg-yreward-btn" data-act="lifeClaimYearReward">今年目标全部完成 · 领取 100 🪙</button></div>';
}
function lifeClaimYearReward() {
  const year = getTodayStr().slice(0, 4);
  const TF = window.TFGoal;
  if (!TF || typeof TF.lifeYearAllDone !== 'function') return;
  if ((appData.lifeYearReward || {})[year]) return;
  const doClaim = function () {
    if (!TF.lifeYearAllDone(appData, year, getTodayStr())) return;
    if ((appData.lifeYearReward || {})[year]) return;
    if (typeof coinEarn !== 'function') return;
    const tx = coinEarn(100, 'goal', '今年目标全部完成 · ' + year, { year: year });
    if (!appData.lifeYearReward) appData.lifeYearReward = {};
    appData.lifeYearReward[year] = { at: Date.now(), txId: tx && tx.id ? tx.id : null };
    saveData();
    if (typeof renderLifeGoals === 'function') renderLifeGoals();
    showToast('已领取 100 🪙');
  };
  if (typeof rsConfirm === 'function') {
    rsConfirm('确认今年所有目标都完成了吗？\n领取后今年不再重复发放。', { title: '领取 100 🪙', okText: '确认领取' })
      .then(function (ok) { if (ok) doClaim(); });
  } else doClaim();
}
