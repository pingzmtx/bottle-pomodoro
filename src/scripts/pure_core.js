/*
 * 函数索引（TOC）：（本文件无顶层函数，仅常量/IIFE）
 */
// @layer: L0
/* ============================================================
 * pure_core.js · 纯函数核心（M4d）｜入口 + Node 聚合装载
 * ============================================================
 * 只放「不碰 DOM / appData / 存储」的纯函数，浏览器与 Node 共用同一份：
 *   - 浏览器：core 模块由 pure_core.js + pure_core_*.js 一起拼成，顶层 function
 *     声明即全局可用；本文件在浏览器只是个空壳。
 *   - Node：  require() 本文件时，把同目录 pure_core_*.js 依次装进同一作用域后
 *     返回统一 exports（.default 同引用），与浏览器共享同一份实现。
 *
 * 拆分（2026-12-24）：原 3841 行按职责拆成 base/coin/habit/habit_sub/plan/
 * schedule/growth/sync 八个同层文件（纯移动、不改逻辑）。新增纯函数时放进对应
 * 文件 + tests/unit_pure.js 补用例；`__pure` 导出表在 pure_core_sync.js 末尾。
 * @see ARCHITECTURE-DECISIONS.md #2（番茄单一口径）#5（金币账本）#6（收益乘数链）#7（依赖方向单向）
 * ES5/ES6 保守语法（雷区：老浏览器）。
 * ============================================================ */
(function () {
  if (typeof module === 'undefined' || !module.exports || typeof require !== 'function') return;
  var fs = require('fs');
  var path = require('path');
  var files = [
    'pure_core_base.js',
    'pure_core_coin.js',
    'pure_core_habit.js',
    'pure_core_habit_sub.js',
    'pure_core_plan.js',
    'pure_core_schedule.js',
    'pure_core_growth.js',
    'pure_core_sync.js'
  ];
  var src = files.map(function (f) {
    return fs.readFileSync(path.join(__dirname, f), 'utf8');
  }).join('\n;\n');
  var mod = { exports: {} };
  require('vm').runInThisContext(
    '(function (module, exports, __filename, __dirname) {\n' + src + '\n})',
    { filename: path.join(__dirname, 'pure_core.bundle.js') }
  ).call(mod.exports, mod, mod.exports, __filename, __dirname);
  module.exports = mod.exports;
})();
