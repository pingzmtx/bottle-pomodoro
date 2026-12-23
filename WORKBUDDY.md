# Workbuddy 协作协议（单仓库版 · 2026-12-23 更新）

> 仓库就是唯一的真相。你在仓库里改完推上去，线上约 1 分钟内自己更新。
> 网页版与 Android 版共用 `src/`；发安卓包还要走 Release 与 `update.json`（见 `如何构建与验证.md`）。

## 0. 一句话

```sh
git clone https://github.com/pingzmtx/bottle-pomodoro.git
cd bottle-pomodoro
# 改 src/ …
sh 上线.sh "feat(plan): 你要做的事一句话"
```

`上线.sh` 固定五步：**构建 → 落地根目录 → 门禁 → 提交 → 推送**（任一步挂掉就停，不会把半成品推上线）。
**安卓版/新版本发布**另见 `如何构建与验证.md` §5（版本号四处同步 → 打 APK → Release 上传 APK）。

> 这个仓库是**公开**的，所以线上 JS 是压缩产物，但 `src/` 是可读源码——不用刻意折腾混淆，
> 但**不要把内部方案文档、商业策略、用户数据往这里放**。

## 1. 仓库长什么样

```
bottle-pomodoro/
├── src/                真源：118 个 JS 模块（src/scripts/）+ 29 个模板/样式片段（src/template/）
├── tools/              构建（build.py）、验证（verify.py）、测试与专项工具（107 个条目）
├── web/                构建所需的静态素材（manifest 等），**别删**
├── sfx/                内置提示音源文件
├── public/             构建中间产物（已 gitignore，不要提交）
├── index.html assets/ config.js sw.js manifest.webmanifest icons/ fonts/ sfx/
│                       ← 根目录这层是已落地的发布产物，GitHub Pages 原样发布它，**永远不要手改**
├── update.json         远程更新清单与公告（App 内检查更新 / 更新公告）
├── android/            Android 壳工程（早期快照；当前发布工程已演进到 1.x）
├── docs/               工程文档（入口 docs/INDEX.md）
├── 上线.sh             网页一键上线
├── AGENTS.md           技术宪法（红线、命令表、模块地图）
└── 如何构建与验证.md    构建 / 验证 / 安卓打包 / 发版全流程
```

- 线上 = `main` 分支根目录，**push 即上线**（Pages 约 1 分钟重建）
- 根目录产物由 `tools/build.py` + `tools/promote.py --apply` 生成，改 `src/` 才是改代码
- 当前版本：`2026.12.23.1`（versionCode 143）；版本号是日期制 `YYYY.MM.DD.N`

## 2. 什么时候直推，什么时候必须开 PR

| 改了什么 | 怎么做 |
|---|---|
| 文案、配色、间距、单个交互、样式微调（在 `src/template/`、`src/scripts/` 的对应模块内） | 直接 `sh 上线.sh "…"` |
| 新增功能（只动 `src/scripts/`、`src/template/`，登记好 `manifest.json`） | 直接上，提交信息写清范围 |
| **数据层 / 版本迁移**（`engine_data.js`、存储结构、导入导出、同步） | **必须开 PR**：`git checkout -b wb-xxx && … && git push -u origin wb-xxx` |
| **构建器 / 门禁**（`tools/build.py`、`tools/verify.py`、`src/manifest.json`） | **必须开 PR** |
| `web/`、`LICENSE`、`.github/`、依赖 | 先问，不要自己动 |
| 安卓工程、`update.json`、版本号与 Release | 按 `如何构建与验证.md` §5 的发版流程走，不要只改网页版本号 |

PR 描述写：**改了什么 / 为什么 / 跑了哪两条命令 / 改前改后的数字**。人工过一遍再合，合入后再跑一次 `上线.sh`。

> 为什么数据层要这么小心：用户的打卡记录、成长点、树、档案都存在本地浏览器里，
> 一次错误的迁移会让他们**永久丢数据且无法找回**。这是这个项目唯一不可逆的地方。

## 3. 三条硬规矩

1. **门禁不过不许推**。`python3 tools/verify.py --fast` 必须 41 段全过（输出会写明通过/跳过段数）。
   `smoke/e2e` 要真浏览器，跑不了就在交付说明里**明说跳过了**，不能写成「通过」。
2. **不许手改根目录产物**。改了会被下一次构建冲掉，而且线上会短暂不一致。
3. **不许为了「让门禁变绿」去改门禁用例**，那是删报警器。

## 4. 提交信息

`<类型>(<范围>): <一句话>`

- 类型：`feat` / `fix` / `style` / `perf` / `refactor` / `test` / `docs` / `chore` / `release`
- 范围：`plan` `log` `stats` `habit` `settings` `pomo` `tree` `rank` `goal` `phase` `archive` `remote` `build` …
- 例：`fix(rank): 超额完成加星恢复分段递减（2026.12.23.1 / 143）`

一次提交只做一件事。改视觉的提交必须带**改前/改后实测数字**（字重分布、边框计数、某处 computed style），拿不出数字就等于没验证。

## 5. 凭据

推送与创建 Release 需要一个有仓库写权限的 GitHub token（`Contents: Read and write`，创建 Release 需 `Contents` 写权限）。

- token 只放在本机安全位置，**绝不写入仓库、不打印到日志**；
- 只读的 GitHub 连接器/集成令牌无法推送（GitHub 返回 `403 Resource not accessible by integration`）；
- 没有 `workflow` 权限的 token 不能推送 `.github/workflows/`（会是伪装的 404），需要改 CI 时告诉人处理。

## 6. 回滚

线上是静态站，回滚 = 再推一次。

```sh
git log --oneline -10
git revert <坏掉的提交 SHA>     # 生成一个反向提交
sh 上线.sh "revert: 回滚 xxx"   # 约 1 分钟后线上恢复
```

急着止血：人这边可以直接把 `main` 指针退到上一个提交；Android 版把上一版 APK 重新挂到 Release。

## 7. 交付说明（PR 或聊天里都要给）

1. 改了哪些文件（`git diff --stat`）
2. 跑了哪两条命令，输出结尾是什么
3. 改前 / 改后的数字（视觉类必给）
4. 有没有你**没验证**的部分（诚实说，别包装成绿）

## 8. 别踩的坑

- `public/` 与根目录产物是产物，`src/` 是真源；改完 `src/` 忘了重建 → 线上还是旧的（`上线.sh` 第一步就是构建）
- 事件委托：HTML 里不写 `onclick`，用 `data-act="函数名"`
- 跨模块状态只能读，写要走对应 `__set__xxx()` / 数据域 owner
- 数据要加字段必须走默认值/版本迁移链，并在 `src/data_ownership.json` 登记
- **站点路径不许动**（`localStorage` 按域名隔离，换地址 = 用户数据全空）
- `web/` 目录删了构建会直接崩
- 版本号要四处同步：`ui_remote_update.js`、`25_view_settings.html`、`update.json`、安卓 `build.gradle.kts`
- 文档中的数字以 `docs/FACTS.md` 与工具输出为准；发现文档过期就顺手修
