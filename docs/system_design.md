# 瓶子专注 PWA · 增量架构设计（统计空白修复 + 档案内嵌）

> 架构师：高见远（Bob）｜面向工程师的实现设计，不含代码。源码真源仅 `src/`，`public/` 与 `index.html` 由 `tools/build.py` 生成，禁止手改。

## Part A · 系统设计

### 1. 实现方案（关键判断）

**需求1 根因（已核对源码，非"折叠导致零宽"单一原因）**
- `ui_summary.js:662` 的 `renderStats()` 会在统计页不可见时被调用：`ui_view.js:140` 切到 tree/rank/ach、`engine_data.js:2231` 导入后 `_refreshDataViews()`、`engine_init.js:52/508`。此时 `#monStatBox/#yrStatBox` 隐藏 → `ui_echarts.js:104 ecSize()` 因 `clientWidth===0` 返回 false → `ecLineArea()` 返回 false → `ui_stats_month.js:35/185` 把**手写 SVG 写进同一个 DOM 节点**。
- 若此前该节点已 init 过 ECharts，`EC_MAP[key]` 仍持有旧实例；其 canvas 被 `el.innerHTML=` 抹掉但实例未 dispose。下次可见时 `ecChart()` 判据 `!c.isDisposed() && c.getDom()===el` 成立 → 直接复用**画布已被摘除的僵尸实例** → `setOption` 画到游离 canvas → 容器整块空白；又因 `_ec===true` 不再写兜底。这正解释"标题/按钮/摘要在、只有图空白"。
- 叠加问题：`ensureBlockAnalysis()`（`ui_stats.js:36`）注入的 `an-monthly/an-yearly` 展开只显示分析文字，不重画图表；`toggleDarkMode()`（`ui_view.js:655`）不重绘统计页，主题色陈旧；`ecSize()` 写入的 inline height 在隐藏→可见切换时可能仍为 0。

**修复策略（桥接层收口 + 脏实例回收 + 可见性重绘）**
- L0 `ui_echarts.js` 新增 `ecDrop(key)`（dispose + 删 `EC_MAP[key]`）、`ecPaintArea(key, el, labels, data, color, opt, fallbackFn)`：隐藏/失败时先 `ecDrop` 再调 L1 传入的兜底回调（**回调传参，L0 不静态依赖 L1 的 `buildAreaChartSvg`**，不破坏层级）；`ecChart()` 增加"DOM 内无 canvas 视为失效 → 重建"守卫。
- L1 `ui_stats_month.js` 把两处 8 行 try/catch 换成一行 `ecPaintArea(...)`，新增 `refreshStatCharts()`（仅在 `el.offsetParent` 非 null 时重画）。
- 新文件 `ui_stats_chart_fix.js`（L1）：用 document 点击委托监听 `.block-an-btn`（展开后 rAF 重绘）、`MutationObserver(body.class)` 监听 dark-mode、`resize` 防抖后重绘 → **不改基线内的 `ui_stats.js`（374/374）和仅余 5 行余量的 `ui_view.js`（795/800）**。
- 体积棘轮：`ui_stats_month.js` 706/800（替换后净减行）、`ui_echarts.js` 311/800；新文件 120–800 行；`engine_data.js` 2923/2923 **禁止增行**（档案默认值走惰性初始化，不改 `createDefaultAppData()`）。

**需求2-4 落地**
- `appData.archive = {profiles:[], records:[], settings:{weekStart:1,decimals:1,goalFeedback:true,seedDemo:false}}`，由 `ensureArchiveData()` 惰性补默认值（兼容老档/导入后缺失）。**删除 `seed()` 及 8 条假数据调用**，默认空库；保留"新建示例档案"按钮（仅用户主动点击才生成）。
- 导出：`backup_zip.js:281 _backupCollectBackup()` 遍历 appData 全键 → `archive` 自动进 ZIP，零改动。导入：`engine_data.js:2068 normalizeBackupData()` 用 `Object.assign(defaults, data)`、`:2412` 未知顶层键整块覆盖 → `archive` **已被保留**，无需改数据层；导入后 `ensureArchiveData()` 补形即可。旧原型 `localStorage['bottle_archive_v4']` 一次性迁移到 `appData.archive`（标记 `migratedFromLegacy`）。
- 原型拆解：删内联 ECharts 1.1MB（复用 `assets/vendor/echarts.min.js` + `ui_echarts.js` 的 `ecLineArea/ecBar/ecHeatmap`）、删自有 `localStorage` 层与"数据与备份"面板、删 `seed()` 假数据、`charts` Map 改为复用 `EC_MAP` 键名前缀 `archive:`。CSS 变量从原型 `--bg/#F1EEE9/--brand/#E8553A` 映射到 App `--bg/--card/--primary/--primary-ink/--text`，用 `body[data-theme]` 同一套，不另建主题。事件从原型 DOM0 监听统一改 `data-act` + 顶层函数（过 `check_act_targets.py`）；`handleAction` 按域拆成若干顶层函数。
- 分文件（全部新建、单文件 ≤800 行）：`src/scripts/archive_data.js`(L1 数据/CRUD/迁移)、`archive_charts.js`(L1 仅调用 L0 桥)、`archive_home_ui.js` / `archive_detail_ui.js` / `archive_records_ui.js`(L1 三屏)、`ui_stats_chart_fix.js`(L1)；模板 `src/template/19_archive.css`、`24b_view_archive.html`；`manifest.json` slot1 插在 `ui_echarts.js` 之后、`engine_init.js` 之前（新文件彼此按 data→charts→ui→fix 顺序）；`_order.json` 在 `24_view_stats.html` 后插入两个片段。

### 2. 文件清单（相对 src/ 或 tools/）

| 文件 | 动作 | 层级/说明 |
|---|---|---|
| `scripts/ui_echarts.js` | 改 | L0；+`ecDrop`/`ecPaintArea`，`ecChart` 加 canvas 守卫 |
| `scripts/ui_stats_month.js` | 改 | L1；两处调用改 `ecPaintArea`，+`refreshStatCharts` |
| `scripts/ui_stats_chart_fix.js` | 增 | L1；可见性/主题/折叠区重绘钩子 |
| `scripts/archive_data.js` | 增 | L1；appData.archive、CRUD、旧档迁移 |
| `scripts/archive_charts.js` | 增 | L1；复用 ec* 桥 |
| `scripts/archive_home_ui.js` / `archive_detail_ui.js` / `archive_records_ui.js` | 增 | L1；原型三屏 |
| `template/24_view_stats.html` | 改 | 第 5 项改 `📁 档案` + `data-act="openArchive"`；新增 `#statsArchiveView` 容器 |
| `template/24b_view_archive.html` / `19_archive.css` | 增 | 档案 DOM 与作用域样式 |
| `template/_order.json` / `manifest.json` | 改 | 登记新片段/新脚本 |
| `tools/size_baseline.json` | 不改 | 新文件不登记；基线内文件净减行 |

### 3. 数据结构与接口（classDiagram）

见 `docs/class-diagram.mermaid`。核心：`ArchiveStore`（薄封装，真源是 `appData.archive`）、`ArchiveProfile`、`ArchiveRecord`、`ArchiveSettings`、`EchartsBridge`（`ecDrop/ecPaintArea/ecChart`）、`ArchiveCharts`、`ArchiveUI`（三屏 + `openArchive`）、`StatsChartRepair`。关系：`ArchiveStore` 组合 profiles/records/settings；`ArchiveUI` 依赖 `ArchiveStore` 与 `ArchiveCharts`；`ArchiveCharts` 依赖 `EchartsBridge`；`StatsChartRepair` 调用 `renderMonthlyStat/renderYearlyStat`。

### 4. 调用流程（sequenceDiagram）

见 `docs/sequence-diagram.mermaid`，覆盖：切到档案 tab → ensureArchiveData → render → 图表；新建档案/记录 → saveData → 导出 ZIP → 导入合并 → 恢复；空卡修复的隐藏渲染/展开重绘/主题切换三条路径。

### 5. 不确定项与假设

- 旧 `bottle_archive_v4` 是否仍有真实用户数据未知：按"存在且 appData.archive 为空才迁移、不清除旧 key"保守处理。
- 原型 3029 行中约 2400 行业务 JS，按三屏拆分后每文件可能逼近 800 行；若超限，再按"创建/详情编辑"二次拆分，产物 sha256 必须不变（纯移动）。
- 用户是否希望"档案"作为统计页第 5 个二级 tab（而非独立 view）按原话"入口改成档案"理解为 tab，保留其余四个 tab 不变。

## Part B · 任务分解

### 6. 依赖包
无新增第三方包。复用 `assets/vendor/echarts.min.js@5.5.1`、`JSZip`（`backup_zip.js` 已用）。

### 7. 有序任务列表（≤5）

**T01 骨架接线与入口改造** ｜ P0
- 文件：`manifest.json`、`template/_order.json`、`template/24_view_stats.html`、`template/24b_view_archive.html`、`template/19_archive.css`
- 关键：第 5 项 `<div data-act="openArchive">📁 档案</div>`；`#statsArchiveView` 容器；片段/脚本登记（顺序 data→charts→ui→fix）。
- 验收：`build.py --lint` 通过；`check_act_targets.py` 有 `openArchive` 顶层声明（T04 提供）。

**T02 月度/年度空白修复** ｜ P0，独立于 T01
- 文件：`scripts/ui_echarts.js`、`scripts/ui_stats_month.js`、`scripts/ui_stats_chart_fix.js`、`manifest.json`
- 关键：`ecDrop`/`ecPaintArea`/canvas 守卫；`refreshStatCharts()`；折叠展开/主题/切回 data 三条重绘路径。
- 验收：可见→隐藏→可见、切月/切年、深浅色切换后两图均非空；`w6_size.py`/`w6_layer.py`/`w6_toc.py --check` 绿。

**T03 档案数据层** ｜ P0，依赖 T01
- 文件：`scripts/archive_data.js`、`engine_data.js`（仅验证不改行）、`backup_zip.js`（仅验证）
- 关键：`ensureArchiveData()`、`archiveLoad/Save()`、CRUD、旧 key 迁移、去 `seed()` 默认调用。
- 验收：空库默认；导出 ZIP 内含 `archive`；导入旧档/新档后 `archive` 不丢；`saveData()` 走统一节流落盘。

**T04 档案 UI/图表内嵌** ｜ P0，依赖 T01、T03
- 文件：`archive_charts.js`、`archive_home_ui.js`、`archive_detail_ui.js`、`archive_records_ui.js`、`24b_view_archive.html`、`19_archive.css`
- 关键：`openArchive()` 隐藏四 view 并显示档案 view；三 tab（档案/统计/记录）；复用 ec* 桥；删原型内联 ECharts/备份面板/假数据/DOM0 事件。
- 验收：第 5 tab 可进可退；切到其他 tab 后档案 view 隐藏；深浅色/小屏无溢出；无假数据。

**T05 门禁、同步与发版** ｜ P1，依赖 T02、T04
- 文件：`tools/size_baseline.json`（如需 bump 仅降不升）、`public/`、`index.html`、`/workspace/web-src/public`、Android `gradle :app:syncWeb --offline` + `assembleRelease --offline`
- 验收：`build.py` / `verify.py --fast`(27) / `empty_catch_audit.py` / `w6_toc.py --check` / `w6_size.py` / `w6_layer.py` / `check_act_targets.py` 全绿；APK versionCode 129 / 1.8.1。

### 8. 共享约定
- 所有顶层函数写进文件头 TOC（`python3 tools/w6_toc.py` 生成，勿手写）。
- 新文件首行必须有 `// @layer: L1`（L0 桥只能是 `ui_echarts.js`/`archive_charts.js` 中不碰 appData 的纯封装）；下层不得调上层。
- 兜底 catch 必须 `if (window.__silent) window.__silent(e, 'tag')`，禁止空 catch。
- 图表 key 前缀 `archive:` / `monStatBox` / `yrStatBox` 稳定；任何 `el.innerHTML=` 覆盖图表容器前必须先 `ecDrop(key)`。
- 所有新 data-act 必须有同名顶层函数；档案数据只经 `appData.archive` + `saveData()`，不另开 localStorage。

### 9. 任务依赖图
```mermaid
graph LR
  T01 --> T03
  T01 --> T04
  T03 --> T04
  T02 --> T05
  T04 --> T05
```
