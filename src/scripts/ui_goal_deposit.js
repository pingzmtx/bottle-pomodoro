// @layer: L1
/* ===== 模块: ui_goal_deposit.js | 职责: 训练阶段金币押金（入场 100 · 完成返 150/105 · 失败/放弃退 50）| 分组: ui =====
 * 规则：有挑战周期 span≥30 且训练日≥21 → 完成返 150，其余（含不限时）返 105；失败/放弃/切走退 50。
 * 开押时快照档位（reward/needDays/spanDays）之后不再随改天数漂移；押金期间锁天数。
 * 结算幂等（state 从 held 变 returned/refunded 只发生一次），全部走 coinEarn/coinSpend。
 * 函数索引（TOC）：lifePhaseDepositPlanOf/_lgDepLastTx/lifePhaseDepositChoiceHtml/lifePhaseStartDeposit/lifePhaseDepositOnStart/lifePhaseDepositSettle/lifePhaseDepositUndoSettle/lifePhaseDepositRollbackStart/lifePhaseDepositTagHtml
 * ============================================================ */
function lifePhaseDepositPlanOf(p) {
  if (typeof lifePhaseDepositPlan === 'function') return lifePhaseDepositPlan(p);
  const totalDays = Math.max(1, Number(p && p.totalDays) || 1);
  const graceDays = Math.max(0, Number(p && p.graceDays) || 0);
  const isFree = (typeof lifePhasePace === 'function' ? lifePhasePace(p) : (p && p.pace)) === 'free';
  const spanDays = isFree ? totalDays : (totalDays + graceDays);
  return { fee: 100, refund: 50, reward: (spanDays >= 30 && totalDays >= 21) ? 150 : 105, spanDays: spanDays, trainDays: totalDays, needDays: totalDays };
}
function _lgDepLastTx() {
  const log = (appData.tree && Array.isArray(appData.tree.coinLog)) ? appData.tree.coinLog : null;
  if (!log || !log.length) return null;
  const t = log[log.length - 1];
  return (t && t.id) ? t.id : null;
}
function lifePhaseDepositChoiceHtml(pace, spanDays, restDays) {
  const isFree = pace === 'free';
  const trainDays = isFree ? Math.max(1, spanDays) : Math.max(1, spanDays - Math.max(0, restDays || 0));
  const plan = lifePhaseDepositPlanOf({ totalDays: trainDays, graceDays: isFree ? 0 : Math.max(0, restDays || 0), pace: isFree ? 'free' : 'quota' });
  const coins = (appData.tree && Number(appData.tree.coins)) || 0;
  const can = coins >= plan.fee;
  let h = '<div class="lg-pm-card lg-pm-dep">';
  h += '<div class="lg-pm-lab">金币挑战（可选）</div>';
  h += '<button class="lg-pm-depbtn' + (_phUi && _phUi.deposit ? ' on' : '') + '" data-act="lifePhaseStartDeposit" data-args=\'' + JSON.stringify([(!_phUi || !_phUi.deposit) ? '1' : '']) + '\''
    + (can ? '' : ' disabled') + '>'
    + (_phUi && _phUi.deposit ? '✓ 押 100 🪙 参加挑战' : '押 100 🪙 参加挑战') + '</button>';
  h += '<div class="lg-pm-hint">押 100 🪙 · 完成返 ' + plan.reward + ' 🪙 · 失败或中途放弃退 50 🪙</div>';
  if (!can) h += '<div class="lg-pm-hint">金币不足 100（当前 ' + coins + ' 🪙），可以先不押金开始</div>';
  h += '</div>';
  return h;
}
function lifePhaseStartDeposit(v) {
  if (!_phUi) return;
  _phUi.deposit = !!v;
  renderLifePhaseModal();
}
/* 开始押金：扣 100 成功才挂 deposit（金币不足返回 false，按不押金处理） */
function lifePhaseDepositOnStart(p) {
  if (!p) return false;
  if (!appData.tree || (Number(appData.tree.coins) || 0) < 100) return false;
  if (typeof coinSpend !== 'function') return false;
  const plan = lifePhaseDepositPlanOf(p);
  if (!coinSpend(plan.fee, 'train', '训练押金：' + lifePhaseTitle(p), { phaseId: p.id })) return false;
  p.deposit = {
    paid: plan.fee, paidAt: Date.now(), txId: _lgDepLastTx(), state: 'held',
    reward: plan.reward, needDays: plan.needDays, spanDays: plan.spanDays, trainDays: plan.trainDays,
    settleAt: 0, settleTxId: null, settleAmount: 0
  };
  return true;
}
/* 唯一结算出口：done 且打满 needDays → 返 reward；其它一律退 50。幂等。 */
function lifePhaseDepositSettle(phaseId, outcome) {
  const p = lifePhaseById(phaseId);
  if (!p || !p.deposit || p.deposit.state !== 'held') return null;
  const d = p.deposit;
  const done = (outcome === 'done' && (typeof lifePhaseDoneDays === 'function' ? lifePhaseDoneDays(p) : 0) >= d.needDays);
  const amt = done ? d.reward : 50;
  if (typeof coinEarn === 'function') coinEarn(amt, 'train', (done ? '训练完成返金币：' : '训练押金退回：') + lifePhaseTitle(p), { phaseId: p.id });
  d.state = done ? 'returned' : 'refunded';
  d.settleAt = Date.now();
  d.settleTxId = _lgDepLastTx();
  d.settleAmount = amt;
  if (typeof touchRecord === 'function') touchRecord(p);
  if (typeof saveData === 'function') saveData();
  if (typeof showToast === 'function') showToast(done ? ('训练完成，返还 ' + amt + ' 🪙') : ('押金退回 ' + amt + ' 🪙'));
  return d;
}
/* 撤销一次结算：coinUndo 失败（余额不够）→ 返回 false，调用方应整步拒绝撤销 */
function lifePhaseDepositUndoSettle(phaseId, prevDep, settleTxId) {
  if (settleTxId && typeof coinUndo === 'function') {
    if (!coinUndo(settleTxId)) { if (typeof showToast === 'function') showToast('金币不够，撤销不了这一步'); return false; }
  }
  const p = lifePhaseById(phaseId);
  if (!p) return false;
  if (prevDep) p.deposit = JSON.parse(JSON.stringify(prevDep)); else delete p.deposit;
  if (typeof touchRecord === 'function') touchRecord(p);
  if (typeof saveData === 'function') saveData();
  return true;
}
/* 撤销「开始并押金」：把刚扣的 100 退回（coinUndo 入账流水）并删掉 deposit */
function lifePhaseDepositRollbackStart(phaseId) {
  const p = lifePhaseById(phaseId);
  if (!p || !p.deposit || p.deposit.state !== 'held') { if (p) delete p.deposit; return true; }
  if (p.deposit.txId && typeof coinUndo === 'function') {
    if (!coinUndo(p.deposit.txId)) { if (typeof showToast === 'function') showToast('金币不够，撤销不了这一步'); return false; }
  }
  delete p.deposit;
  return true;
}
function lifePhaseDepositTagHtml(p) {
  if (!p || !p.deposit) return '';
  const d = p.deposit;
  if (d.state === 'held') return '<span class="lg-dep-tag">已押 100 🪙 · 完成返 ' + (Number(d.reward) || 105) + ' 🪙</span>';
  if (d.state === 'returned') return '<span class="lg-dep-tag done">押金已返 ' + (Number(d.settleAmount) || d.reward) + ' 🪙</span>';
  return '<span class="lg-dep-tag">押金已退 ' + (Number(d.settleAmount) || 50) + ' 🪙</span>';
}
