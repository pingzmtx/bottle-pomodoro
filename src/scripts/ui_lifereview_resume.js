// @layer: L1
/* ===== 模块: ui_lifereview_resume.js | 职责: 复盘草稿跳走后的暂存与「继续写」恢复条 | 分组: ui =====
 * 在复盘编辑态写了一半，点「打开日记 › / 日记 › / 日志 ›」去看记录（或去写下一年九宫格）时，
 * 复盘弹窗只会被 closeModal 关掉 —— 草稿 _rv.draft 不能跟着没。这里负责：
 *   ① stashLifeReviewDraft()：跳走前打上 stash 标记并亮出底部固定恢复条；
 *   ② resumeLifeReview()：点恢复条（或目标页再点复盘入口）直接回到原来那一步，字还在；
 *   ③ 保存 / 主动关闭丢掉 / 重新开始写一份时才清掉 stash。
 * 函数索引（TOC）：rvDraftPending/stashLifeReviewDraft/clearLifeReviewStash/renderLifeReviewResumeBar/resumeLifeReview
 * ============================================================ */
function rvDraftPending() {
  return !!(typeof _rv !== 'undefined' && _rv && _rv.mode === 'edit'
    && _rv.draft && typeof rvDraftHasContent === 'function' && rvDraftHasContent());
}
function stashLifeReviewDraft() {
  if (typeof _rv !== 'undefined' && _rv && rvDraftPending()) {
    _rv.stash = true;
    renderLifeReviewResumeBar();
  }
}
function clearLifeReviewStash() {
  if (typeof _rv !== 'undefined' && _rv) _rv.stash = false;
  renderLifeReviewResumeBar();
}
function renderLifeReviewResumeBar() {
  const bar = document.getElementById('rvResumeBar');
  if (!bar) return;
  const show = !!(typeof _rv !== 'undefined' && _rv && _rv.stash && rvDraftPending());
  if (bar.classList) bar.classList.toggle('show', show);
  if (!show) return;
  const txt = document.getElementById('rvResumeText');
  if (txt) {
    const d = _rv.draft || {};
    const kind = d.cadence === 'year' ? '年' : (d.cadence === 'month' ? '月' : '周');
    const tot = (typeof _rvTotal === 'function') ? _rvTotal(d) : 0;
    txt.textContent = (d.period ? d.period + ' ' : '') + kind + '复盘 · 第 ' + (_rv.step + 1) + '/' + tot + ' 步还没保存';
  }
}
function resumeLifeReview() {
  if (!rvDraftPending()) { clearLifeReviewStash(); return; }
  if (typeof _rv !== 'undefined' && _rv) _rv.stash = false;
  if (typeof renderLifeReview === 'function') renderLifeReview();
  if (typeof showModal === 'function') showModal('lifeReviewModal');
  renderLifeReviewResumeBar();
}
