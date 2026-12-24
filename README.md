# 瓶子专注 · Bottle Pomodoro

> 「瓶子专注」是一款**游戏化专注产品**：番茄钟是入口，番茄树养成是本体——你专注的时间，会变成一棵真实生长的树。
> 网页版（PWA）与 Android 版共用同一套前端源码。

- 线上地址：https://pingzmtx.github.io/bottle-pomodoro/
- 最新安装包：GitHub Releases（当前 **2026.12.24.1** / versionCode **147**）
- 当前形态：**原生 HTML/CSS/JS 的 ES 模块应用**（无框架、无构建依赖、无外部 CDN），不是单文件页面

---

## 🤖 给 AI / Agent 的开工卡（人类可跳过，但别删这段）

**你若是一个刚接手这个仓库的 AI，先做这四件事：**

1. 读 **[`AGENTS.md`](AGENTS.md)**（技术宪法、红线、命令表）和 **[`如何构建与验证.md`](如何构建与验证.md)**（改码、构建、验证、发版、协作推送、部署排错）。
2. 验证基线：
   ```bash
   python3 tools/build.py --check     # public/ 能由 src/ 逐字节重建
   python3 tools/verify.py --fast     # 静态验证链（当前 41 段，约 1 分钟）
   ```
   当前数字以 [`docs/FACTS.md`](docs/FACTS.md)（自动生成）和工具输出为准，别信任何写死在文档里的旧数字。
3. 干活：**只改 `src/`**；改完重建并验证。网页一键上线 `sh 上线.sh "feat(范围): 一句话"`；安卓打包与 GitHub Release 见 [`如何构建与验证.md`](如何构建与验证.md) 的发版章节。
4. 接手第一站：`docs/references/ARCHITECTURE.md`（架构总览）→ `docs/AI_SCAFFOLD.md`（加新功能 / 新数据域模板）。

**本仓库是公开的**：不要放内部方案文档、商业策略或任何用户数据。

**绝对不许：** 手改根目录产物（`index.html` / `assets/` / `config.js` / `sw.js` / `manifest.webmanifest` / `icons/` / `fonts/` / `sfx/`）；为了让门禁变绿去改门禁用例；在未开 PR 的情况下动数据层与构建器。

**红线文件**（必须开 `wb-*` 分支发 PR，不许直推 main）：`src/scripts/engine_data.js`、任何版本迁移代码、`tools/build.py`、`tools/verify.py`、`src/manifest.json`、`.github/`。

> 推送需要具备仓库写权限的 GitHub token（Contents: Read and write）；token 绝不进仓库。

---

## 它是什么

游戏化专注应用，包含网页版与 Android 壳（WebView 承载同一份 `public/` 产物，原生补齐通知栏计时、到点闹钟、悬浮小窗、应用锁等能力）。数据全部留在本地（IndexedDB 主存 + localStorage 镜像），无账号、无后端、无外发。

### 功能全景（当前）

- **专注计时**：番茄钟、正计时、休息、打断记录、严格模式、沉浸式专注（剧本 / 冒险）、白噪音与自定义歌单、灵动岛 / 悬浮小窗（Android）
- **计划与习惯**：待办 / 子任务、习惯打卡、时间块日程、倒数日、备忘录、提醒、系统日历
- **记录与复盘**：专注日志、日记（心情 / 标签 / 条目）、月复盘 / 年复盘 / 领域复盘、人生目标（年 / 月 / 愿望清单）
- **目标与训练**：目标进度与“怎么算”口径、目标详情、阶段训练、今日训练前置、训练任务（阅读 / 链接 / 专注 / 书写）、阶段批量添加与多选删任务、押金与复训、训练计划 JSON 导入导出
- **档案系统**：统计 → 档案（Shadow DOM 隔离的 v7 原型）。多分项记录、目标细进度条、打卡 / 习惯联动 / 纯文字 / 五星评分 / 单选标签 / 清单 / 事件，内置 5 份示例档案，随导入导出与多端同步
- **统计与成长**：热力图、月度 / 年度报表、趋势、情绪与身心、ECharts 更多分析、番茄树（9 阶段、树种、夜森林）、段位（11 档、拿星明细与完整升星途径、超额分段递减）、周挑战 / 赌注 / 爆发 / 扭蛋 / 组队 / 机器人、金币商店、成就、成长之旅
- **其他**：交流论坛、烦恼瓶、远程检查更新与更新公告（`update.json`）、P2P 多端同步、ZIP 备份导入导出、错误监控

---

## 30 秒上手

| 你想 | 你做 |
|---|---|
| 使用产品 | 打开 https://pingzmtx.github.io/bottle-pomodoro/ ，或安装 GitHub Releases 里的 APK |
| 本地预览 | `python3 tools/build.py && python3 -m http.server 8080 --directory public`（ES 模块必须走 http；要双击打开可 `python3 tools/build.py --single` 生成单文件预览版） |
| 验证仓库健康 | `python3 tools/verify.py --fast`（静态门禁）；发版前 `python3 tools/verify.py --e2e`（叠加 e2e 与冒烟） |
| 确认产物与源码一致 | `python3 tools/build.py --check` |
| 网页上线 | `sh 上线.sh "feat(范围): 一句话"`（构建 → 落地根目录 → 门禁 → 提交 → 推送） |
| 发安卓版 | 见 [`如何构建与验证.md`](如何构建与验证.md) 的发版章节 |

---

## 架构速览

**五层分层**（数字越大越靠上层，依赖只允许向下，`tools/w6_layer.py` 硬门禁；层级唯一来源是每个源文件头的 `// @layer: Lx`）：

| 层 | 数量 | 内容 |
|---|---|---|
| **L0 纯函数层** | 8 | `pure_core`（日期 / 折算 / 格式化）、`time_util`、目标计算 `goal_phases / goal_progress / goal_recall / goal_batch_days / goal_phase_doc`、`ui_echarts`（图表装配，无业务状态） |
| **L1 核心引擎与界面** | 94 | 引擎：`engine_*`（数据、计时、结算、排期、树、段位、统计、沉浸、训练、初始化）；界面：`ui_*`（页面与弹窗）；档案：`archive_*`（data / proto_core / proto_charts / proto_home / proto_ext / proto_ext_ui / proto_boot / proto_style） |
| **L2 增强与同步** | 11 | `enh571~573`、`journey_渐进解锁`、`sync / sync_p2p / sync_p2p_payload`、`theme_主题引擎`、`plan_sys`、`plan_sys_alarm`（多闹钟/自定义时间）、`awake_rec` |
| **L3 横切基础** | 4 | `component_registry`、`a11y_无障碍`、`errRep_错误监控`、`uiFold_折叠记忆` |
| **L4 胶水层** | 4 | `hash路由`、`store通知`、`确认弹窗`、`默认态收敛` |

**构建链**：

```
src/scripts/*.js (148 个)  +  src/template/ 片段 (29 个)  +  src/manifest.json (9 个槽)
        │  python3 tools/build.py
        ▼
public/  (35 个文件：index.html + assets/{app,base,core,engine}.js + style.<hash>.css
          + vendor/echarts.min.js + config.js + sw.js + manifest.webmanifest + icons/ fonts/ sfx/)
        │  python3 tools/promote.py --apply
        ▼
仓库根目录（GitHub Pages 直接发布这一层）
```

- **源码事实**（`docs/FACTS.md` 自动生成，2026-12-24 快照）：**148** 个 JS 源文件、**3008** 个顶层函数、**138** 条冒烟注册用例、**1109** 条纯函数单测断言、**41** 段验证链（加 `--e2e` 为 44 段）、**7** 条 e2e 动线、`public/` 未压缩约 **7.07 MB**、最大源文件 `engine_init.js`（2434 行）。
- **Android**：Gradle 工程用 `:app:syncWeb` 同步 `public/`，`:app:assembleRelease` 打包；App 内「检查更新 / 更新公告」读取线上 `update.json`。
- **版本号**：**日期制** `YYYY.MM.DD.N`（`2026.12.23.1` = 2026-12-23 的第 1 个版本），发版时四处同步（详见 `如何构建与验证.md`）。

---

## 目录导览

| 路径 | 内容 |
|---|---|
| `index.html`、`assets/`、`config.js`、`sw.js`、`manifest.webmanifest`、`icons/`、`fonts/`、`sfx/` | **根目录发布产物**（GitHub Pages 发布目录，由 `build` + `promote` 生成，勿手改） |
| `src/scripts/` | **148 个 JS 源文件**（真源） |
| `src/template/` | **29 个模板 / 样式片段**（真源，按 `_order.json` 拼接） |
| `src/template.html` | 片段拼出的模板产物（勿手改） |
| `src/manifest.json` | 9 个脚本槽声明（加载顺序唯一真源） |
| `src/*.json` | 基线与登记数据（`data_ownership.json`、`css_token_baseline.json` 等） |
| `tools/` | 构建、验证、测试、分析工具（107 个条目） |
| `docs/` | 文档：架构（`references/ARCHITECTURE.md`）、新增功能模板（`AI_SCAFFOLD.md`）、事实表（`FACTS.md`）、规范与设计参考 |
| `android/` | 仓库内的 Android 壳工程（早期版本快照；当前发布工程已演进至 1.x，详见 `android/README.md`） |
| `web/` | PWA 静态素材 |
| `update.json` | 远程更新清单与公告（App 内「检查更新 / 更新公告」的数据源） |
| `上线.sh` | 网页一键上线（构建 → 落地 → 门禁 → 提交 → 推送） |
| `AGENTS.md` | 给 AI 的技术宪法（红线、命令表、模块地图） |
| `如何构建与验证.md` | 构建、验证、安卓打包、发版完整流程 |

---

## 文档地图与维护口径（只维护这 8 份）

历史的一次性方案、PRD、调研、快照已清理，git 历史里都查得到，不在仓库里长期维护。

| 文档 | 何时需要改 |
|---|---|
| `README.md`（本文件） | 产品定位、功能全景、目录结构、版本号入口变化时 |
| `AGENTS.md` | 只改硬约束 / 红线 / 命令表（「已挂链」块由工具生成） |
| `如何构建与验证.md` | 只改构建、验证、发版、协作、部署流程（含上线后人工清单） |
| `docs/references/ARCHITECTURE.md` | 只改架构（分层、模块归属、数据流）时 |
| `docs/AI_SCAFFOLD.md` | 加新功能、加新数据域的模板步骤变化时 |
| `docs/references/{协作代码规范,设计令牌,视觉质感}.md`、`DESIGN.md`、`ARCHITECTURE-DECISIONS.md` | 极少改；只在定新规范/新决策时追加 |
| `docs/FACTS.md` | **不手改**，`python3 tools/docs_facts.py --write` 自动生成 |
| `CREDITS.md`、`android/README.md` | 依赖/致谢变化、安卓工程变化时 |

**日常修复 / 新功能不需要同时改一圈文档**：代码、版本号四处、`update.json` 与用户更新日志照常走；文档只在「入口、流程、架构」真的变了才动，且对上表里最多动 1~2 份。

---

## 工程纪律（这个仓库认真在哪）

- **验证链有牙齿**：`tools/verify.py` 串起 41 段静态检查——语法、构建一致性、根目录产物落地、分层依赖、函数索引、文件规模、DOM id、主题与颜色令牌、事件参数、断言契约、空 catch 棘轮等；发版前叠加 e2e 与冒烟。
- **架构规约有门禁**：`w6_layer.py` 分层方向、`w6_toc.py` 文件头函数索引、`w6_size.py` 文件规模红线、`check_css_tokens.py` / `check_theme_tokens.py` 设计令牌棘轮、`check_case_meta.py` / `check_case_fragility.py` 用例质量。
- **安全防线**：CSP、导入备份深度净化、用户文本全链路 `escapeHtml`、空 catch 只减不增。
- **协作契约**：每个模块头有职责 / 红线 / 白名单；`src/data_ownership.json` 登记每个数据域的 owner 与写者；`AGENTS.md` 是维护宪章。
- **文档可自查**：数字来自 `docs/FACTS.md` 自动统计，不靠手写。

---

## 项目主人速查

| 你要做的事 | 怎么做 |
|---|---|
| 日常看效果 | 打开线上地址；改完代码推送后约 1 分钟自动生效 |
| 发一个新版本给用户 | 按 `如何构建与验证.md` 的发版章节：改版本号 → 构建 → 验证 → 打 APK → 推送 GitHub → 创建 Release 上传 APK |
| 不知道代码在哪 | 先把需求丢给 AI，并让它先读 `AGENTS.md` |
| 出问题想回滚 | `git revert <坏提交>` 后再推一次即可；APK 重新发布上一版的文件 |

---

## 许可

MIT · 作者 瓶子满天星 · ©2026
