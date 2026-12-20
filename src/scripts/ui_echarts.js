// @layer: L0
/* ============================================================
 * 01eN · 统计图表 ECharts 桥（2026-12-19）
 * 层级说明：本文件只依赖外部库 window.echarts 与浏览器 API，不依赖项目内任何模块，
 *           定位为底层绘图工具（与 time_util.js 等 L0 同级），故可被上层任意调用。
 * 职责：把统计页「更多数据分析」折叠区里手写的 SVG/色块图，改用 ECharts（Apache-2.0）
 *       渲染。库本体在 assets/vendor/echarts.min.js（5.5.1，含 zrender），挂 window.echarts。
 * 症状：原手写图无法交互（无 tooltip / 无缩放 / 深浅色靠 CSS 变量硬切）
 * 归位：只接管"画法"，数据源与统计口径一律沿用原函数（getStatsCache / monthStats / yearStats 等），
 *       本文件不重新计算任何业务数字。
 * 口径：echarts 不可用 → 回落原手写（调用方保留原 innerHTML 作为兜底）；容器宽高为 0（折叠未展开）
 *       → 跳过本次，等展开后 renderStats 重画时再画。
 * 函数索引（TOC）：ecOK/ecVar/ecTheme/ecSyncSize/ecChart/ecDrop/ecPaintArea/ecBase/ecSize/ecLineArea/ecBar/ecHeatmap（+5 更多）
 * ============================================================ */

/* ECharts 是否就绪（vendor 未加载 / 老浏览器 → 调用方走手写兜底） */
function ecOK() {
  return typeof window !== 'undefined' && !!window.echarts && typeof window.echarts.init === 'function';
}

/* 读 CSS 变量真实色值（ECharts canvas 不认 var(--x)）。fallback 保证取不到也有大致色。 */
function ecVar(name, fallback) {
  try {
    var v = getComputedStyle(document.body).getPropertyValue(name);
    return (v && v.trim()) || fallback;
  } catch (e) {
    return fallback;
  }
}

/* 一套主题色：深浅色各读一次，切主题后 renderStats 重绘会重新取值。 */
function ecTheme() {
  var dark = document.body && document.body.classList.contains('dark-mode');
  return {
    dark: !!dark,
    text: ecVar('--text-light', dark ? '#A79E93' : '#6B635A'),
    grid: ecVar('--c-grid', dark ? '#2A2438' : '#F2EEE8'),
    axis: ecVar('--hairline', dark ? '#3A3448' : '#EAE4DB'),
    tipBg: dark ? '#231F1B' : '#231F1B',
    primary: ecVar('--primary', '#8B5CF6'),
    primaryInk: ecVar('--primary-ink', '#6D4AFF'),
    green: ecVar('--green', dark ? '#5FC88F' : '#3EA372'),
    yellow: ecVar('--yellow', dark ? '#F0B429' : '#E5A100'),
    red: ecVar('--red', dark ? '#F05252' : '#E53935'),
    energy: ecVar('--c-energy', dark ? '#FF8A50' : '#F5843C'),
    card: ecVar('--card', dark ? '#241F2E' : '#FFFFFF'),
    surface0: dark ? '#f4f1ec' : '#f4f1ec',
    heat: dark
      ? ['rgba(255,255,255,0.07)', '#4a3b2e', '#7a5230', '#c96a2b', '#ff8c42']
      : ['#f4f1ec', '#ffe4c4', '#ffc178', '#ff9640', '#e8620f']
  };
}

/* 实例表：key 稳定 → 同一容器复用实例；容器被替换（DOM 节点变了）→ 重建。 */
var EC_MAP = {};
/* 实例与容器尺寸对齐：init 可能发生在容器仍 0 高时（折叠区刚展开），此时 canvas
   位图高 0、toDataURL 只有 6 字节＝整块空白。宽高都要比，且复用分支也必须调用。 */
function ecSyncSize(c, el) {
  try {
    var cw = c.getWidth(), chNow = c.getHeight();
    var ew = el.clientWidth, eh = el.clientHeight;
    if (!cw || !chNow || (ew && Math.abs(cw - ew) > 2) || (eh && Math.abs(chNow - eh) > 2)) c.resize();
  } catch (e) { if (window.__silent) window.__silent(e, 'echarts:resize'); }
}
function ecChart(key, el) {
  if (!el) return null;
  var c = EC_MAP[key];
  /* canvas 守卫：innerHTML 覆盖兜底 SVG 会摘掉 zrender 的 canvas，但 DOM 节点上的
     _echarts_instance_ 标记还在 → getInstanceByDom 仍返回旧实例。若直接复用就是
     「画布已被摘除的僵尸实例」，setOption 画到游离 canvas，容器整块空白。
     以「容器内是否真的还有 canvas」作为实例有效性的必要条件。 */
  var hasCanvas = !!(el.querySelector && el.querySelector('canvas'));
  if (c && !c.isDisposed() && c.getDom() === el && hasCanvas) { ecSyncSize(c, el); return c; }
  if (c) {
    try { c.dispose(); } catch (e) { if (window.__silent) window.__silent(e, 'echarts:dispose'); }
    delete EC_MAP[key];
  }
  try {
    c = window.echarts.getInstanceByDom(el);
    /* 同样防御 getInstanceByDom 从 DOM 标记捞回的僵尸实例 */
    if (c && !hasCanvas) {
      try { c.dispose(); } catch (e) { if (window.__silent) window.__silent(e, 'echarts:zombie'); }
      c = null;
    }
    if (!c) {
      /* 容器可能残留手写兜底 HTML（折叠未展开时画的），清空后再 init，避免叠加 */
      el.innerHTML = '';
      c = window.echarts.init(el);
    }
    EC_MAP[key] = c;
    /* 容器宽度可能变化（折叠展开 / overflow-x 布局）：实例与容器不一致时 resize。
       首次 init 后 ECharts 会异步量宽，这里同步兜一次，避免 canvas 停在 100px。 */
    ecSyncSize(c, el);
    return c;
  } catch (e) {
    return null;
  }
}

/* 回收一个实例并清表：容器被 innerHTML 覆盖前必须先调它，
   否则 zombie 实例会在下次可见时复用，画布空白。 */
function ecDrop(key) {
  if (!key) return;
  var c = EC_MAP[key];
  if (c) {
    try { c.dispose(); } catch (e) { if (window.__silent) window.__silent(e, 'echarts:drop'); }
    delete EC_MAP[key];
  }
}

/* 面积折线的「桥接收口」：可见就画 ECharts，隐藏/失败就 ecDrop 后回调手写 SVG。
   fallbackFn 由上层传入（L0 不静态依赖 L1 的 buildAreaChartSvg，层级不被抬高）。 */
function ecPaintArea(key, el, labels, data, color, opt, fallbackFn) {
  var ok = false;
  try {
    if (typeof ecLineArea === 'function') ok = ecLineArea(key, el, labels, data, color, opt);
  } catch (e) { if (window.__silent) window.__silent(e, 'echarts:paintArea'); }
  if (ok) return true;
  ecDrop(key);
  if (typeof fallbackFn === 'function') {
    try { fallbackFn(); } catch (e) { if (window.__silent) window.__silent(e, 'echarts:fallback'); }
  }
  return false;
}

/* 统一 option 底座：无边框、紧凑网格、深色 tooltip。 */
function ecBase(T, opt) {
  var o = {
    animationDuration: 420,
    backgroundColor: 'transparent',
    textStyle: { color: T.text, fontFamily: 'inherit' },
    grid: { left: opt.left || 34, right: opt.right || 12, top: opt.top || 18, bottom: opt.bottom || 26, containLabel: false },
    tooltip: {
      trigger: opt.tip || 'axis',
      backgroundColor: T.tipBg,
      borderWidth: 0,
      padding: [8, 11],
      textStyle: { color: '#fff', fontSize: 12 },
      confine: true
    }
  };
  return o;
}

/* 确保容器有可画尺寸：手写 SVG 靠 height:auto 撑高，ECharts 需要显式高度。
   容器高为 0 时补一个默认高度（各调用点按图形类型给合理值）。返回是否可画。 */
function ecSize(el, defH) {
  if (!el || !el.clientWidth) return false;
  if (!el.clientHeight) el.style.height = (defH || 170) + 'px';
  return !!(el.clientWidth && el.clientHeight);
}

/* 面积折线（月度/年度专注统计）。data=数值数组，labels=X 轴标签，color=线色。 */
function ecLineArea(key, el, labels, data, color, opt) {
  if (!ecOK() || !el) return false;
  if (!ecSize(el, 192)) return false;
  opt = opt || {};
  var T = ecTheme();
  var c = ecChart(key, el);
  if (!c) return false;
  var grad = new window.echarts.graphic.LinearGradient(0, 0, 0, 1, [
    { offset: 0, color: (color || T.primary) + '66' },
    { offset: 1, color: (color || T.primary) + '05' }
  ]);
  var o = ecBase(T, { left: opt.left || 40, right: 10, top: 16, bottom: 26 });
  o.xAxis = {
    type: 'category', data: labels, boundaryGap: false,
    axisLine: { lineStyle: { color: T.axis } }, axisTick: { show: false },
    axisLabel: { color: T.text, fontSize: 10, interval: opt.labelInterval != null ? opt.labelInterval : 'auto', hideOverlap: true }
  };
  o.yAxis = {
    type: 'value', min: 0,
    splitLine: { lineStyle: { color: T.grid, type: 'dashed' } },
    axisLabel: { color: T.text, fontSize: 10 }
  };
  o.series = [{
    type: 'line', data: data, smooth: 0.35, symbol: 'circle', symbolSize: 5,
    showSymbol: data.length <= 16,
    lineStyle: { width: 2.4, color: color || T.primary },
    itemStyle: { color: color || T.primary },
    areaStyle: { color: grad },
    emphasis: { focus: 'series' }
  }];
  c.setOption(o, true);
  return true;
}

/* 柱状（完成质量堆叠 / 时长分布 / 每周节奏）。cats=X 轴，series=[{name,data,color}]。 */
function ecBar(key, el, cats, series, opt) {
  if (!ecOK() || !el) return false;
  if (!ecSize(el, 170)) return false;
  opt = opt || {};
  var T = ecTheme();
  var c = ecChart(key, el);
  if (!c) return false;
  var o = ecBase(T, { left: opt.left || 30, right: 8, top: opt.top || 16, bottom: 26, tip: 'axis' });
  o.xAxis = {
    type: 'category', data: cats,
    axisLine: { lineStyle: { color: T.axis } }, axisTick: { show: false },
    axisLabel: { color: T.text, fontSize: 10, interval: 0, hideOverlap: true }
  };
  o.yAxis = {
    type: 'value', min: 0,
    splitLine: { lineStyle: { color: T.grid, type: 'dashed' } },
    axisLabel: { color: T.text, fontSize: 10 }
  };
  o.series = series.map(function (s) {
    var bar = {
      name: s.name, type: 'bar', data: s.data,
      barMaxWidth: opt.barMaxWidth || 22,
      itemStyle: { color: s.color, borderRadius: [4, 4, 0, 0] },
      emphasis: { itemStyle: { opacity: 0.82 } }
    };
    if (s.stack) bar.stack = s.stack;
    return bar;
  });
  if (series.length > 1) {
    o.legend = { top: 0, right: 0, icon: 'circle', itemWidth: 8, itemHeight: 8, itemGap: 10, textStyle: { color: T.text, fontSize: 10 } };
    o.grid.top = 30;
  }
  c.setOption(o, true);
  return true;
}

/* 热力图（时段分布 / 年度日历）。data=[[xIdx,yIdx,val],...]，xLabels/yLabels=轴标签。 */
function ecHeatmap(key, el, xLabels, yLabels, data, opt) {
  if (!ecOK() || !el) return false;
  if (!ecSize(el, 240)) return false;
  opt = opt || {};
  var T = ecTheme();
  var c = ecChart(key, el);
  if (!c) return false;
  var max = 0;
  data.forEach(function (d) { if (d[2] > max) max = d[2]; });
  var o = ecBase(T, { left: opt.left || 30, right: 10, top: 8, bottom: 24, tip: 'item' });
  o.tooltip.formatter = function (p) {
    var v = p.value;
    return (yLabels[v[1]] || '') + ' · ' + (xLabels[v[0]] || '') + '<br/><b>' + (v[2] || 0) + ' 个</b>';
  };
  o.xAxis = {
    type: 'category', data: xLabels,
    axisLine: { show: false }, axisTick: { show: false },
    axisLabel: { color: T.text, fontSize: 9, interval: 0, hideOverlap: true }
  };
  o.yAxis = {
    type: 'category', data: yLabels,
    axisLine: { show: false }, axisTick: { show: false },
    axisLabel: { color: T.text, fontSize: 9 }
  };
  o.visualMap = {
    min: 0, max: max || 1, calculable: false, show: false,
    inRange: { color: T.heat }
  };
  o.series = [{
    type: 'heatmap', data: data, progressive: 0,
    itemStyle: { borderColor: ecVar('--card', T.card), borderWidth: 1, borderRadius: 2 },
    emphasis: { itemStyle: { shadowBlur: 6, shadowColor: 'rgba(0,0,0,.3)' } }
  }];
  c.setOption(o, true);
  return true;
}

/* 上分趋势折线（带段位参考线）。points=[{label,val}]，marks=[{y,name}]。 */
function ecTrendLine(key, el, labels, values, marks, color) {
  if (!ecOK() || !el) return false;
  if (!ecSize(el, 180)) return false;
  var T = ecTheme();
  var c = ecChart(key, el);
  if (!c) return false;
  var o = ecBase(T, { left: 40, right: 12, top: 16, bottom: 26 });
  o.xAxis = {
    type: 'category', data: labels, boundaryGap: false,
    axisLine: { lineStyle: { color: T.axis } }, axisTick: { show: false },
    axisLabel: { color: T.text, fontSize: 10, hideOverlap: true }
  };
  o.yAxis = {
    type: 'value', min: 0,
    splitLine: { lineStyle: { color: T.grid, type: 'dashed' } },
    axisLabel: { color: T.text, fontSize: 10 }
  };
  var ser = {
    type: 'line', data: values, smooth: 0.2, symbol: 'circle', symbolSize: 5,
    showSymbol: values.length <= 20,
    lineStyle: { width: 2.4, color: color || '#FF8A50' },
    itemStyle: { color: color || '#FF8A50' }
  };
  if (marks && marks.length) {
    ser.markLine = {
      silent: true, symbol: 'none',
      lineStyle: { color: T.text, type: 'dashed', width: 1, opacity: 0.5 },
      label: { color: T.text, fontSize: 9, position: 'insideEndTop' },
      data: marks.map(function (m) { return { yAxis: m.y, name: m.name }; })
    };
  }
  o.series = [ser];
  c.setOption(o, true);
  return true;
}

/* ===== 统计页专用包装（把各图表的数据装配收在桥接层，UI 文件只留一行调用）=====
   每个返回 true=已用 ECharts 画好 / false=调用方走手写兜底。内部已含 try/catch 与尺寸判断。 */
function ecQuality(SC, el) {
  try {
    if (!ecOK()) return false;
    return ecBar('qualityChart', el, SC.day7.map(function (d) { return d.label.replace(/^(\d+\/)/, '$1'); }), [
      { name: '完整', data: SC.day7.map(function (d) { return d.full; }), color: ecVar('--green', '#3EA372'), stack: 'q' },
      { name: '半个', data: SC.day7.map(function (d) { return d.half; }), color: ecVar('--yellow', '#E5A100'), stack: 'q' },
      { name: '未完成', data: SC.day7.map(function (d) { return d.inc; }), color: ecVar('--red', '#E53935'), stack: 'q' }
    ], { barMaxWidth: 26 });
  } catch (e) { if (window.__silent) window.__silent(e, 'echarts:quality'); return false; }
}
function ecDur(SC, el) {
  try {
    if (!ecOK()) return false;
    return ecBar('durChart', el, ['<15分', '15-25分', '25-35分', '35+分'],
      [{ name: '次数', data: SC.durBuckets.slice(), color: ecVar('--c-energy', '#F5843C') }], { barMaxWidth: 38 });
  } catch (e) { if (window.__silent) window.__silent(e, 'echarts:dur'); return false; }
}
function ecWeek8(SC, el) {
  try {
    if (!ecOK()) return false;
    return ecBar('week8Chart', el, SC.week8.map(function (w) { return w.label.replace(/^(\d+\/)/, '$1'); }),
      [{ name: '完整番茄', data: SC.week8.map(function (w) { return w.full; }), color: ecVar('--primary', '#8B5CF6') }], { barMaxWidth: 22 });
  } catch (e) { if (window.__silent) window.__silent(e, 'echarts:week8'); return false; }
}
function ecRankTrend(elHost, headerHtml, points, tiers, minVal, maxVal, fallbackSvg) {
  try {
    if (!ecOK() || typeof ecChart !== 'function') return false;
    elHost.innerHTML = headerHtml + '<div id="rankTrendEc" style="width:100%;height:180px;"></div>';
    const ok = ecTrendLine('rankTrendBox', document.getElementById('rankTrendEc'),
      points.map(function (p) { return p.label; }), points.map(function (p) { return p.val; }),
      tiers.filter(function (t) { return t.s > minVal && t.s < maxVal; }).map(function (t) { return { y: t.s, name: t.n }; }), '#FF6B4A');
    if (!ok) elHost.innerHTML = headerHtml + fallbackSvg;
    return ok;
  } catch (e) { if (window.__silent) window.__silent(e, 'echarts:rankTrend'); return false; }
}

/* 视口变化（旋屏 / 分屏 / 冒烟切宽度）时 resize 所有活跃图表，避免 canvas 停在旧宽度撑破小屏。
   防抖 120ms：resize 事件在拖拽窗口时高频触发，不该每次都重排 8 张图。 */
(function () {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  var _t = null;
  window.addEventListener('resize', function () {
    if (_t) clearTimeout(_t);
    _t = setTimeout(function () {
      Object.keys(EC_MAP).forEach(function (k) {
        var c = EC_MAP[k];
        var el = c && !c.isDisposed() && c.getDom && c.getDom();
        if (!el) return;
        try { c.resize(); } catch (e) { if (window.__silent) window.__silent(e, 'echarts:winResize'); }
      });
    }, 120);
  });
})();
