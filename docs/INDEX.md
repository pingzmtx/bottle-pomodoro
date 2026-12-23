# 文档索引（公开仓库内的工程文档）

本目录只放**改代码时真正需要**的文档：架构、规范、数据层、设计、部署、功能方案。
内部方案讨论、路线图、审计报告、历史设计稿不在这里（留在项目所有者本地）。

## 先读这两份

| 文档 | 讲什么 |
|---|---|
| [`WORKBUDDY.md`](../WORKBUDDY.md) | **协作流程**：谁能改哪、怎么上线、什么必须走 PR |
| [`AGENTS.md`](../AGENTS.md) | **技术宪法**：代码怎么组织、哪些坑不能踩、命令表 |

## 动代码前按需查

| 文档 | 什么时候看 |
|---|---|
| [`references/ARCHITECTURE.md`](references/ARCHITECTURE.md) | 想知道模块怎么分层、脚本怎么加载、数据怎么流动（**2026-12-23 已按当前 118 模块刷新**） |
| [`current/数据领域地图与扩展指南-20261014.md`](current/数据领域地图与扩展指南-20261014.md) | **要动数据结构 / 加版本迁移**（必看，碰错会毁用户数据；域数量以 `tools/data_ownership.py --report` 为准，当前 75 个域） |
| [`current/AI_SCAFFOLD.md`](current/AI_SCAFFOLD.md) | 要加一个新功能模块，按它的六步走 |
| [`references/协作代码规范.md`](references/协作代码规范.md) | 写代码前对一下命名、分层、注释约定 |
| [`references/设计令牌.md`](references/设计令牌.md) | 要改配色、间距、圆角、字号 |
| [`references/视觉质感.md`](references/视觉质感.md) | 要调动画、光影、材质 |
| [`DESIGN.md`](DESIGN.md) | 设计系统总纲（比设计令牌更完整） |
| [`../ARCHITECTURE-DECISIONS.md`](../ARCHITECTURE-DECISIONS.md) | 想推翻现有做法前，先看这些决定当初为什么这么定 |
| [`current/档案扩展-增量PRD-20261220.md`](current/档案扩展-增量PRD-20261220.md)、[`current/档案扩展-架构设计-20261220.md`](current/档案扩展-架构设计-20261220.md)、[`current/档案扩展-QA报告-20261220.md`](current/档案扩展-QA报告-20261220.md) | 档案系统（统计 → 档案）的需求、架构与验收记录 |
| [`部署说明.md`](部署说明.md) | 搞不清「构建产物怎么变成线上页面」时看 |
| [`项目现状交底.md`](项目现状交底.md) | 快速了解当前项目全貌与雷区（**2026-12-23 已刷新**） |
| [`FACTS.md`](FACTS.md) | 自动生成的硬事实表（文件数 / 用例数 / 门禁段数 / 体积），数字以此为准 |
| [`../如何构建与验证.md`](../如何构建与验证.md) | 构建、验证、安卓打包、发版完整流程 |
| [`references/FILEMAP-20261117.md`](references/FILEMAP-20261117.md) | 历史文件前缀对照（旧文档里的 `01eC_ui_todo.js` 等短号 → 现名） |
| [`system_design.md`](system_design.md)、[`class-diagram.mermaid`](class-diagram.mermaid)、[`sequence-diagram.mermaid`](sequence-diagram.mermaid) | 2026-12 档案扩展/目标体系相关的概览图（与 `current/档案扩展-*` 配套） |
| [`../android/README.md`](../android/README.md) | 安卓宿主：仓库内 `android/` 是 0.2.5 快照说明，当前 1.x 发布工程（`/workspace/bottle-android`）与构建同步命令 |
| [`ci-pipeline.yml`](ci-pipeline.yml) | 可选：GitHub Actions 工作流配置草稿（仓库默认用本地门禁） |

## 怎么跑

最短路径（详见仓库根的 [`如何构建与验证.md`](../如何构建与验证.md)）：

```bash
python3 tools/build.py
python3 tools/promote.py --apply
python3 tools/verify.py --fast
```

上线（构建 → 落地 → 门禁 → 提交 → 推送，任一步失败就停）：

```bash
sh 上线.sh "feat(范围): 一句话"
```

刷新事实表（改了源码/用例后）：

```bash
python3 tools/docs_facts.py --write
```
