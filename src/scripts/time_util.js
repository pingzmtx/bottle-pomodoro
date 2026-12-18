// @layer: L0
/* ===== 模块: time_util.js | 职责: 中文星期等轻量日期文本（纯函数，无 DOM） | 分组: util =====
 * 为什么单独一个文件：本周重点头部的「今天 12/18 周五」、复盘时间线等都要同一份星期文案，
 * 不让每个渲染处各写一张 ['日','一',…] 表。日期串一律 YYYY-MM-DD，非法（含 2 月 31 日这种
 * 会滚到下个月的）返回 ''。
 * 函数索引（TOC）：cnWeekdayOf
 * ============================================================ */
function cnWeekdayOf(ds) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ds || '').slice(0, 10));
  if (!m) return '';
  const y = Number(m[1]), mo = Number(m[2]), dd = Number(m[3]);
  const d = new Date(y, mo - 1, dd);
  if (isNaN(d.getTime()) || d.getFullYear() !== y || d.getMonth() !== mo - 1 || d.getDate() !== dd) return '';
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()] || '';
}
(function (g) {
  var api = { cnWeekdayOf: cnWeekdayOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  g.TFTimeUtil = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
