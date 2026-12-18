// @layer: L0
/* ===== 模块: goal_batch_days.js | 职责: 训练阶段批量添加「按重复规则选天」（纯函数） | 分组: plan =====
 * 为什么单独一个文件：阶段编辑的批量面板要按「每天 / 工作日 / 每周几 / 每隔 N 天」选出一批
 * 训练日序号。规则运算只有 pure_core 一份（normTodoRepeat / todoRepeatMatchesNorm），这里不重写。
 * 第 k 天（1 起）按阶段开始日 anchorDate + (k-1) 天映射成假想日期，再拿去判命中。
 * 已知取舍：漏练会占休息额度、不占序号，后续序号相对真实星期会顺延（面板有浅色提示）。
 * 函数索引（TOC）：_bdAdd/lifeBatchPickDays
 * ============================================================ */
function _bdAdd(ds, n) {
  if (typeof addDaysStr === 'function') return addDaysStr(ds, n);
  return '';
}
/* rule 同待办重复规则（normTodoRepeat 口径）；返回命中的训练日序号（升序，1..totalDays） */
function lifeBatchPickDays(rule, totalDays, anchorDate) {
  var n = Math.min(3650, Math.max(0, Math.round(Number(totalDays) || 0)));
  if (!n) return [];
  if (typeof normTodoRepeat !== 'function' || typeof todoRepeatMatchesNorm !== 'function') return [];
  var rr = normTodoRepeat(rule);
  if (!rr) return [];
  var anchor = String(anchorDate || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(anchor)) return [];
  /* interval 没有锚点时 todoRepeatMatchesNorm 会把每个 ds 当锚点（diff=0 → 恒命中），必须补上 */
  if (rr.mode === 'interval' && !rr.anchor) rr.anchor = anchor;
  var out = [];
  for (var k = 1; k <= n; k++) {
    var ds = _bdAdd(anchor, k - 1);
    if (ds && todoRepeatMatchesNorm(rr, ds)) out.push(k);
  }
  return out;
}
(function (g) {
  var api = { lifeBatchPickDays: lifeBatchPickDays };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  g.TFBatchDays = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
