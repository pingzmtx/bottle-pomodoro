// @layer: L1
/* ============================================================
 * 01eV · 统计卡片图表可见性修复钩子（2026-12-19）
 * 职责：不改基线内的 ui_stats.js / ui_view.js，用外挂钩子补三条重绘路径——
 *       ①「数据分析」折叠区展开 ②切回「📊 分析」tab ③深浅色切换 / 视口 resize。
 * 根因：统计页隐藏时 renderStats 仍会跑，图表容器 clientWidth=0 → 手写 SVG 覆盖
 *       ECharts canvas，而实例未 dispose → 下次可见复用僵尸实例 → 只空白。
 *       修复本体在 ui_echarts.js 的 ecDrop/ecPaintArea + ui_stats_month.js 的
 *       refreshStatCharts()，本文件只负责「在对的时机调它」。
 * 层级：L1；只调用 L0 桥（ecDrop）与同层 ui_stats_month.js（refreshStatCharts）。
 * 函数索引（TOC）：statFixStatsVisible/statFixCardVisible/statFixRepaint/onBlockToggle/onStatsTabClick/onThemeChange/onResize/statFixInstall
 * ============================================================ */

/* 统计页是否真的可见：view-stats 是 display:none 时不必重画。 */
function statFixStatsVisible() {
  if (typeof document === 'undefined') return false;
  var v = document.getElementById('view-stats');
  if (!v) return false;
  var st = window.getComputedStyle ? window.getComputedStyle(v) : null;
  return st ? st.display !== 'none' : v.offsetParent !== null;
}

/* 卡片容器是否可见：offsetParent 为 null 表示处于 display:none 子树。
   修复后隐藏期间不再写 SVG，所以这里只需判断、不负责兜底。 */
function statFixCardVisible(id) {
  var el = document.getElementById(id);
  return !!(el && el.offsetParent !== null);
}

/* 统一重绘入口：防重入 + 仅在可见时重画两张卡，避免隐藏期反复写兜底 SVG。 */
function statFixRepaint() {
  if (!statFixStatsVisible()) return;
  if (typeof refreshStatCharts !== 'function') return;
  try {
    if (statFixCardVisible('monStatBox') || statFixCardVisible('yrStatBox')) refreshStatCharts();
  } catch (e) { if (window.__silent) window.__silent(e, 'statfix:repaint'); }
}

/* 路径①：「数据分析」折叠区展开后，布局在下一帧才稳定，用 rAF 二次等待后重画。 */
function onBlockToggle(e) {
  var t = e && e.target;
  if (!t || !t.closest) return;
  /* 两条折叠路径都要接：ui_stats.js 的「💡 数据分析」小按钮(.block-an-btn)，
     以及 journey 的「📊 查看更多数据分析」大折叠区(.jy-more-btn) —— 后者才是
     月度/年度图真正被收纳的地方，漏掉它会导致展开后图表 canvas 停在 0 高。 */
  var btn = t.closest('.block-an-btn, .jy-more-btn');
  if (!btn) return;
  if (typeof requestAnimationFrame !== 'function') { statFixRepaint(); return; }
  requestAnimationFrame(function () {
    requestAnimationFrame(function () { statFixRepaint(); });
  });
}

/* 路径②：切回「📊 分析」tab。switchStatsSubTab 自身会 renderStats，
   这里再补一次 refreshStatCharts，确保隐藏期间被覆盖的容器重建成 ECharts。 */
function onStatsTabClick(e) {
  var t = e && e.target;
  if (!t || !t.closest) return;
  var nav = t.closest('#statsSubNav .stats-nav-item');
  if (!nav) return;
  /* 档案是第 5 个二级 tab，基线 switchStatsSubTab 只管四个 view，
     所以切到其它 tab 时由这里负责把档案 view 收起来。 */
  if (nav.getAttribute('data-act') !== 'openArchive') {
    var host = document.getElementById('statsArchiveView');
    if (host) host.style.display = 'none';
  }
  if (nav.getAttribute('data-tab') !== 'data') return;
  if (typeof requestAnimationFrame !== 'function') { statFixRepaint(); return; }
  requestAnimationFrame(function () { statFixRepaint(); });
}

/* 路径③a：深浅色切换。body.class 变化由 MutationObserver 捕获，
   ECharts 主题色是在绘制时读 CSS 变量的，所以切主题后必须重画。 */
var _statFixDark = null;
function onThemeChange() {
  if (typeof document === 'undefined' || !document.body) return;
  var dark = document.body.classList.contains('dark-mode');
  if (_statFixDark === null) { _statFixDark = dark; return; }
  if (_statFixDark === dark) return;
  _statFixDark = dark;
  statFixRepaint();
}

/* 路径③b：窗口 resize（旋屏 / 分屏 / 冒烟切宽度）后重画，
   与 ui_echarts.js 内的实例 resize 防抖互补：那里只 resize 存活实例，
   这里负责把「隐藏期画的兜底 SVG」替换回真正的 ECharts。 */
var _statFixResizeTimer = null;
function onResize() {
  if (_statFixResizeTimer) clearTimeout(_statFixResizeTimer);
  _statFixResizeTimer = setTimeout(function () {
    _statFixResizeTimer = null;
    statFixRepaint();
  }, 180);
}

/* 安装钩子：幂等，重复加载（热更新）不会挂第二份监听。 */
var _statFixInstalled = false;
function statFixInstall() {
  if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  if (_statFixInstalled) return;
  _statFixInstalled = true;
  if (typeof document.body !== 'undefined' && document.body) onThemeChange();
  document.addEventListener('click', function (e) {
    onBlockToggle(e);
    onStatsTabClick(e);
  }, false);
  if (typeof window.addEventListener === 'function') window.addEventListener('resize', onResize, false);
  if (typeof MutationObserver === 'function' && document.body) {
    var mo = new MutationObserver(function () { onThemeChange(); });
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
}

/* 脚本在 DOM 之后加载（manifest slot1），但仍兜一层 ready 判断，避免极早执行。 */
if (typeof document !== 'undefined' && document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', statFixInstall, { once: true });
} else {
  statFixInstall();
}
