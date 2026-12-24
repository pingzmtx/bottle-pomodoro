# 🏗 ARCHITECTURE.md · 瓶子专注架构总览

> 更新时间：**2026-12-24**（按当前 148 个源文件 / 29 个模板片段 / 9 个槽位更新）。
> 目标：**只读本文档 + `src/`，15 分钟内讲清架构**（评审 / 接手第一站）。
> 代码事实以 `src/` 为唯一真源；文档若与代码冲突，以代码为准并顺手修本文档。
> 数字以 `docs/FACTS.md`（`python3 tools/docs_facts.py --write` 自动生成）与工具实时输出为准。
> 配套：`python3 tools/dep_report.py --map <关键词>` 定位函数 · `docs/AI_SCAFFOLD.md` 新增功能模板 · `AGENTS.md` 硬约束 · `docs/AI_SCAFFOLD.md`「加一个新的数据域」。

---

## 1. 总览

- **产品**：「瓶子专注」——番茄钟（Pomodoro）+ 游戏化专注管理；网页版 PWA 与 Android 壳共用同一套 `src/`。
- **技术栈**：原生 HTML / CSS / JS（ES 模块），无框架、无后端、无外部 CDN；数据存本地（IndexedDB 主存 + localStorage 镜像）。
- **源码规模**：`src/scripts/` 148 个 JS 文件（约 8.2 万行）、`src/template/` 29 个 HTML/CSS/字体片段（+ `_order.json`）；`src/template.html` 是片段拼出的**产物**。
- **构建产物**：`public/`（35 个文件）→ `tools/promote.py --apply` 同步到仓库根目录，GitHub Pages 直接发布根目录。
- **Android**：Gradle 工程 `:app:syncWeb` 把 `public/` 打进 `assets/web/`，`:app:assembleRelease` 出 APK；App 内检查更新读取线上 `update.json`。

---

## 2. 构建与加载

### 2.1 模板与脚本槽

- **模板真源**：`src/template/` 下 29 个片段（+ `_order.json`），按 `_order.json` 顺序拼接成 `src/template.html`。
  - 结构片段：`00_head.html`、`20_shell.html`、`21_view_timer.html`、`22_view_plan.html`、`23_view_log.html`、`24_view_stats.html`、`24b_view_archive.html`、`25_view_settings.html`、`30_overlays.html`、`31_modals.html`、`32_worry.html`、`40_slots_a.html`、`41_slots_b.html`
  - 样式片段：`10_tokens.css`、`01_fonts.css`、`01b_font_title.css`、`01b_font_wenkai.css`、`11_layout_timer.css`、`12_components.css`、`13_plan.css`、`14_log_stats.css`、`15_tree.css`、`16_timeblock.css`、`17_rank_team.css`、`18_settings.css`、`19_immersive.css`、`19_worry.css`、`1A_dark_misc.css`、`50_journey.css`
- **脚本真源**：`src/scripts/*.js`，由 `src/manifest.json` 的 **9 个槽**决定打包与执行顺序：

| 槽 | 内容 | 说明 |
|---|---|---|
| 9 | `pure_core.js` | 最先执行（被所有人调用；单独打包为 `core` 模块） |
| 1 | 104 个文件 | 引擎 + 界面 + 档案 + 同步等主干（同一槽内 `files[]` 顺序 = 执行顺序） |
| 2~7 | 各 1 个 | `enh571`、`enh572`、`enh573`、`journey_渐进解锁`、`errRep_错误监控`、`uiFold_折叠记忆` |
| 8 | 7 个文件 | `component_registry`、`a11y_无障碍`、`默认态收敛`、`hash路由`、`确认弹窗`、`store通知`、`theme_主题引擎` |

- **产物映射**：`tools/build.py` 把脚本按依赖与槽位打包为 `public/assets/{core,base,engine,app}.js` 四个 ES 模块（`app.js` 为入口），模板中的 `<style>` 合并为 `assets/style.<hash>.css`。`public/index.html` 以 `<script type="module" src="assets/app.js">` 加载入口。
- **槽位标记**：模板中 `<!--@@__JSS_{n}__@@-->`；新增脚本槽需同时改 `src/template/40_slots_a.html`（或 `41_slots_b.html`）+ `src/manifest.json`，再跑 `python3 tools/build.py --lint` 校验一致。
- **`build.py --single`**：可选生成自包含单文件 `index.html`（仅本地预览/分发，**不是**发布物）。

### 2.2 发布物

```
public/ (35 个文件，gitignore)
├── index.html                 壳 + CSP + config.js + 模块入口
├── config.js                  运行期配置
├── assets/
│   ├── app.js / base.js / core.js / engine.js   4 个 ES 模块
│   ├── style.<hash>.css       全部样式合并
│   └── vendor/{echarts.min.js, jszip.min.js}    第三方库（不进 manifest）
├── vendor/…
├── sw.js                      Service Worker（BUILD_ID = index.html+assets+sfx 的 sha256 前 12 位）
├── manifest.webmanifest
├── icons/ fonts/ sfx/
```

`python3 tools/promote.py --apply` 把 `public/` 整体同步到仓库根目录（并删除旧残骸）；`python3 tools/build.py --check` 校验 `public/` 可由 `src/` 逐字节重建。

---

> **2026-12-24 大文件拆分**：`ui_misc`、`ui_todo`、`engine_timer`、`engine_data`、`engine_immersive` 五个超大文件已按职责拆为 `*_*.js` 子文件（纯移动、不改逻辑，加载顺序仍在原位置；`group_split.py` 已同步 engine 分组）。`pure_core.js`（原 3841 行）已于第二轮拆为 8 个 L0 分片（`pure_core_base/coin/habit/habit_sub/plan/schedule/growth/sync`），`pure_core.js` 变为聚合装载入口（浏览器侧空壳、Node 侧 `require` 时按序拼装）；`core` 模块由 `group_split.py` 统一产出。

## 3. 五层结构（依赖只允许向下，`tools/w6_layer.py` 硬门禁）

> 层级唯一来源：每个源文件头的 `// @layer: Lx`。数字越大 = 越靠上层；下层反向依赖上层 = FAIL。
> 当前分布：**L0 16 / L1 113 / L2 11 / L3 4 / L4 4 = 148**。

| 层 | 定位 | 允许依赖 | 主要成员 |
|---|---|---|---|
| **L0** | 纯函数 / 纯计算层 | 无 | `pure_core`（含 8 个 `pure_core_*` 分片）、`time_util`、`goal_phases`、`goal_progress`、`goal_recall`、`goal_batch_days`、`goal_phase_doc`、`ui_echarts`（图表装配） |
| **L1** | 核心引擎 + 界面 + 业务域 | L0、同层 | `engine_*`（数据/计时/结算/排期/树/段位/统计/沉浸/训练/bootstrap）、`ui_*`（页面与弹窗）、`archive_*`（档案）、`training_tasks`、`achievements`、`backup_zip`、`storage`、`dom_util`、`delegate`、`a11y` 之外的工具等（共 113 个） |
| **L2** | 增强 / 同步 / 主题 | L0、L1（只走白名单） | `enh571_自律增强`、`enh572_性能打磨`、`enh573_统计缓存`、`journey_渐进解锁`、`sync`、`sync_p2p`、`sync_p2p_payload`、`theme_主题引擎`、`plan_sys`、`awake_rec` |
| **L3** | 横切基础设施 | L0 | `component_registry`、`a11y_无障碍`、`errRep_错误监控`、`uiFold_折叠记忆` |
| **L4** | 胶水层 | L0~L3 | `hash路由`、`store通知`、`确认弹窗`、`默认态收敛` |

---

## 4. 模块职责地图（按业务域）

### 4.1 核心引擎（L1）

| 文件 | 职责 |
|---|---|
| `engine_prelude.js` | 全局预置：轮询门控 `__ivGov`、迁移表 `__dataMig` 等基础设施 |
| `engine_data.js` | **数据层**：存储键、默认 `appData`、`loadData/saveData/saveDataNow`、版本迁移链、导出导入/清空/备份、`data_ownership` 对应写入口 |
| `engine_timer.js` | **计时引擎**：番茄 / 正计时 / 打断 / 休息 / 结算窗（`finishModal`）、计时状态 `timerState` |
| `engine_day_rollover.js` | 换日 `checkNewDay`、排期快照、赛季推进、番茄完成结算（`calcExcessStars` 超额分段递减）、掉星/晋级 |
| `engine_features.js` | 业务中枢：番茄结算联动、成就/周徽章、段位核心、树养成等 |
| `engine_rank_schedule.js` | 段位星统一记账、日结、重复计划复位与跳过、排期写入口 |
| `engine_tree_rank.js` | 番茄树阶段推进、退化复活、宝箱/扭蛋/装饰抽取、树种解锁、段位核心与赛季锚点 |
| `engine_tree_shop.js` | 树商店 / 金币经济（`coinEarn` / `coinSpend`） |
| `engine_team.js` | 组队系统 |
| `engine_rank_bot.js` | 机器人段位 / 人机排行榜 |
| `engine_stats.js` | 统计计算与缓存链 |
| `engine_task_exchange.js` | 番茄换任务、重掷、押注档位、周挑战进度、番茄点数 |
| `engine_plan_analysis.js` | 待办/习惯排序、智能关怀、幽灵对比、生长阶段、连续天数、记录↔奖励对账 |
| `engine_record_link.js` | 保存番茄记录 `savePomodoroRecord`、记录↔待办归属、分段索引缓存、时长归属 |
| `engine_immersive.js` | 沉浸式专注：剧本内容库、随机剧本、冒险状态机、界面渲染 |
| `engine_util.js` | 引擎通用小工具 |
| `engine_ui.js` | 界面渲染总入口：`switchView`、弹窗、图表、`escapeHtml` 等 |
| `engine_init.js` | 启动编排：`init()` = 加载数据 → 全量渲染 → 引导 → `__bootDone` |
| `achievements.js` | 成就定义表 |
| `storage.js` / `backup_zip.js` / `time_util.js` / `dom_util.js` / `delegate.js` | 存储封装、ZIP 备份、时间工具、DOM 工具、事件委托 |
| `ui_view.js` / `ui_facade.js` / `ui_ux.js` / `ui_fx.js` / `ui_embedded.js` | 视图切换、门面与对外接口、UX 细节、音效动效、内嵌页 |

### 4.2 界面与功能模块（L1）

| 业务域 | 文件 |
|---|---|
| 计时与面板 | `ui_timerpanel.js`、`ui_tbcreate.js`、`ui_timeblock.js`、`ui_remind.js`、`ui_audio.js`、`ui_remind`、`ui_immersive_poster.js` |
| 计划 / 待办 / 习惯 | `ui_todo.js`、`ui_todo_card.js`、`ui_habit.js`、`ui_addrecord.js` |
| 目标 / 训练 | `ui_lifegoal.js`、`ui_lifecycle.js`、`ui_lifecycle_grid.js`、`ui_goal_card.js`、`ui_goal_detail.js`、`ui_goal_training.js`、`ui_goal_phase.js`、`ui_goal_phase_edit.js`、`ui_goal_phase_page.js`、`ui_goal_deposit.js`、`ui_goal_io.js`、`ui_goal_sources.js`、`ui_goal_verdict.js`、`training_tasks.js` |
| 日志 / 日记 / 复盘 | `ui_log.js`、`ui_diary.js`、`ui_diary_page.js`、`ui_diary_today.js`、`ui_mood.js`、`ui_biography.js`、`ui_biocal_map.js`、`ui_lifereview*.js`（主屏 / 领域 / 预览 / 聚合 / 续写 / 年度） |
| 统计 | `ui_stats.js`、`ui_stats_month.js`、`ui_stats_chart_fix.js`、`ui_summary.js`、`ui_echarts.js`、`ui_misc.js` |
| 游戏化 | `ui_rank.js`、`ui_rank_a.js`、`ui_tree.js`、`ui_tree_growth.js`、`ui_forest.js`、`ui_team.js`、`ui_poster.js`、`ui_skin.js` |
| 档案系统（统计 → 档案） | `archive_data.js`（数据与类型定义）、`archive_proto_core.js`（Shadow DOM 核心 / 数据读写）、`archive_proto_charts.js`（详情与图表）、`archive_proto_home.js`（列表/新建/编辑）、`archive_proto_ext.js` + `archive_proto_ext_ui.js`（打卡/习惯联动/纯文字/五星/标签/清单/事件）、`archive_proto_boot.js`（挂载）、`archive_proto_style.js`（内嵌 CSS） |
| 其他 | `ui_forum.js`（交流论坛）、`ui_worry.js`（烦恼瓶）、`ui_remote_update.js`（远程检查更新 + 公告）、`ui_script_import.js`（沉浸式剧本导入）、`ui_memo.js`（备忘）、`ui_fold` 之外的折叠适配等 |

### 4.3 增强 / 同步 / 主题（L2）

| 文件 | 职责 |
|---|---|
| `enh571_自律增强.js` | 沉浸音频、自定义音频、统计卡注入、定点休息提醒（整段可回退的包装式注入） |
| `enh572_性能打磨.js` | 自动深浅色、每日目标、屏幕常亮、CSV 导出、快捷键 |
| `enh573_统计缓存.js` | 统计缓存包装 + 空闲预热 |
| `journey_渐进解锁.js` | 成长之旅：解锁闸口包装（未解锁不推进）+ 归档 + 公告 |
| `sync.js` / `sync_p2p.js` / `sync_p2p_payload.js` | 多端同步（含 P2P 传输、墓碑、负载切片） |
| `theme_主题引擎.js` | 主题与深浅色切换（6 主题 × 明暗；CSS 变量是唯一真相源） |
| `plan_sys.js` | 计划系统辅助（能力探测 / 字段取舍 / 按钮三态） |
| `awake_rec.js` | 屏幕常亮/清醒记录 |

### 4.4 横切与胶水（L3 / L4）

`component_registry.js`（`registerComponent`）、`a11y_无障碍.js`、`errRep_错误监控.js`（`window.onerror` / `unhandledrejection` + 现场导出）、`uiFold_折叠记忆.js`、`hash路由.js`（`VIEWS = ['timer','plan','log','stats','settings']`）、`store通知.js`、`确认弹窗.js`、`默认态收敛.js`。

### 4.5 模板片段要点

- `10_tokens.css`：字号 / 圆角 / 间距 / 颜色等设计令牌（所有样式与内联样式走变量）。
- `24_view_stats.html`：统计页（含 5 个子标签：数据 / 种树 / 段位 / 成就 / 排行榜）与「升星途径」规则文案。
- `24b_view_archive.html`：档案子页宿主（`#arcPortalHost` / Shadow DOM）。
- `25_view_settings.html`：设置页，包括版本号 `#aboutVersion`、检查更新、更新公告入口。
- `31_modals.html`：全局弹窗（含 `#starDetailBody` 拿星明细）。

---

## 5. 数据流

### 5.1 启动

```
loadData()（IndexedDB 主存 → localStorage 镜像 → 默认值/迁移）
  → engine_init.init()
      → 渲染各视图（renderTodos / renderLogs / renderStats / renderRankSystem / archive boot …）
      → 注册全局事件（delegate 事件委托 / 快捷键 / 轮询门控）
      → __bootDone
```

### 5.2 一次番茄结算

```
开始 → startPomodoro → timerState{mode, endAt, paused…}
到点 → onTimerComplete → pendingFinish 落盘（防关页丢） → showFinishModal('natural')
确认 → confirmFinish
   → savePomodoroRecord(type)                         ← 引擎结算入口
       ├─ calcPomos 折算（25 分钟 = 1🍅）
       ├─ records.push；树/金币/经验
       ├─ onPomodoroCompleteRank → calcExcessStars（超额分段递减）+ 爆发/连胜/赌注…
       ├─ 成就 / 周挑战 / 组队 / 成长之旅 / 统计缓存失效
       └─ saveData()（防抖双写：IndexedDB + localStorage）
   → 结算摘要 / 自动短休（自然完成）
```

### 5.3 持久化与同步

- `appData` 为唯一内存树；`saveData()` / `saveDataNow()` 是唯一落盘通道（IDB 主存 + localStorage 镜像，带时间戳取新）。
- 设备 UI 态一律放 `appData.uiPrefs.*`，禁止新增散落的 localStorage 键。
- `src/data_ownership.json` 为每个一级数据域登记 `owner` 与 `writers`（当前 `appData` **75 个域**，`python3 tools/data_ownership.py --report` 可查）。
- 导出 `exportData()` 覆盖全部业务子树；导入走 `validateBackup` → 深度净化 → 应用；多端同步走 `sync.js` / `sync_p2p.js`。
- 新增/修改数据域前必读 `docs/AI_SCAFFOLD.md`「加一个新的数据域」与 `src/data_ownership.json`。

---

## 6. 新功能放哪（速查）

| 改动 | 放哪 |
|---|---|
| 修既有功能的内部逻辑 | 该功能所属源文件 |
| 新玩法 / 新页面块 / 新独立功能 | 新建 `src/scripts/<语义名>.js`，登记 `manifest.json` 槽 1 的 `files[]`（或新槽）与 `@layer`，跑 `python3 tools/build.py --lint` |
| 新纯计算/日期/折算 | `pure_core.js` 或对应 L0 纯计算文件 + 补单测（`tools/tests/unit_pure.js` / `check_life_*.js`） |
| 新 UI 组件 | `registerComponent()`（`component_registry.js`） |
| 新数据字段 | `engine_data.js` 的 `createDefaultAppData()` + 归一化/迁移；登记 `src/data_ownership.json` |
| 新样式/页面 | `src/template/` 对应片段（按 `_order.json` 拼接，**别手改 `src/template.html`**） |
| 新设置项 | 跟随所属功能模块；设备偏好进 `uiPrefs` |
| 新接口对外暴露 | 遵守模块头「耦合契约 / 对外白名单」，必要时更新 `src/window_whitelist.json` 与 TOC（`python3 tools/w6_toc.py`） |

完整步骤见 `docs/AI_SCAFFOLD.md`。

---

## 7. 发版链路（网页 + Android + 远程更新）

- **版本号**：日期制 `YYYY.MM.DD.N`（当前 `2026.12.24.1` / versionCode `147`）。
- **四处同步**：`src/scripts/ui_remote_update.js`（`APP_RELEASE_VERSION`）、`src/template/25_view_settings.html`（`#aboutVersion`）、`update.json`（`versionCode`/`versionName`/`apkUrl`/`releaseUrl`/`changelog`/`announcements`）、安卓 `app/build.gradle.kts`（`versionCode`/`versionName`）。
- **网页**：`python3 tools/build.py` → `python3 tools/promote.py --apply` → `verify.py --fast` → 推送 `main` → Pages 自动重建。
- **Android**：同步 `public/` 到安卓工程 web 源 → `gradle :app:syncWeb --offline` → `gradle :app:assembleRelease --offline` → 复制/重命名 APK。
- **GitHub Release**：创建 tag `v<版本>` 的 Release，上传 `bottle-focus-<版本>.apk`（名字必须与 `update.json` 的 `apkUrl` 一致）。
- **App 内更新/公告**：`ui_remote_update.js` 读取线上 `update.json`（Pages 主源，jsDelivr 兜底），比较日期版本号并弹窗；公告按 `announcements[].id` 记录已读。

---

## 8. 踩过的坑（保留仍有效的）

1. **具名函数表达式陷阱**：`(function foo(){ setTimeout(foo, 800) })()` 中 `foo` 只在函数作用域内可见，外部调用会抛 `ReferenceError` 并静默中断后续语句。用函数声明或顶层 `var` 占位。
2. **`appendChild` 已挂载节点 = 移动 + 失焦**：对已在 DOM 的节点无条件 `appendChild` 会移动并触发 `blur`，输入框丢焦点。只在位置不符时用 `insertBefore`。
3. **无头浏览器 500px 最小宽度**：直接设 320 档会假绿，需 CDP `Emulation.setDeviceMetricsOverride` 并回读 `innerWidth`。
4. **`Page.navigate` 销毁执行上下文**：之后需重新 `Runtime.enable`。
5. **默认值不能写进用户偏好**：只登记标记、不落盘，否则吞掉用户手动展开/关闭偏好。
6. **批量改注释是高危操作**：删掉注释闭合符会让后续代码被吸进注释，`build.py --lint` 逐文件 `node --check` 兜底。
7. **ES 模块必须走 http**：`file://` 直接打开根 `index.html` 无法加载模块；本地预览用 `http.server` 或 `build.py --single`。
8. **WebView origin 固定为 `https://appassets.androidplatform.net/`**：换 origin 等于用户本地数据全空。

---

## 9. 验证与健康度

```bash
python3 tools/build.py --check      # public/ 与 src/ 重建结果逐字节一致
python3 tools/verify.py --fast      # 41 段静态验证链（约 1 分钟）
python3 tools/verify.py --e2e       # 追加 e2e / perf / viewport 等段（44 段）
python3 tools/run_smoke.py --affected
```

- 验证链段清单以 `AGENTS.md` 中由 `tools/gen_verify_chain.py` 生成的列表为准（当前 41 段）。
- 当前快照（2026-12-24，`docs/FACTS.md`）：148 源文件 / 3008 顶层函数 / 138 条冒烟注册用例 / 1109 条 unit 断言 / 7 条 e2e / 空 catch 9 / 最大源文件 `engine_init.js` 2434 行 / `public/` 未压缩约 7.07 MB。
- 专项工具：`tools/w6_layer.py`（分层）、`w6_toc.py`（函数索引）、`w6_size.py`（行数）、`dep_report.py`（影响面）、`id_audit.py`（DOM id）、`check_theme_tokens.py` / `check_css_tokens.py`（令牌）、`rs_viewport.py`（视口走查）、`bench.py`（性能）、`session_audit.py`（长会话）等，详见 `AGENTS.md` §2.9 命令表。
