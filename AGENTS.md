# AGENTS.md — 番茄专注项目 · AI 协作宪法（v1 · 硬约束）

> **🚪 入口先看这里**：仓库根的 [`如何构建与验证.md`](如何构建与验证.md) 是**流程手册**（改码、构建、验证、发版、协作推送、部署排错），
> 本文件是**技术宪法**（代码怎么组织、哪些坑不能踩）。两份一起读。
>
> 任何 AI 进入本项目、开始任何改动前，必须先读完本文件并遵守。
> 用户是 B 站 up「瓶子满天星」，产品是**番茄钟 PWA**：`src/`（148 个 JS + 29 个模板片段）是唯一真源，
> `tools/build.py` 产出 `public/`（35 个文件：ES 模块 `assets/{app,base,core,engine}.js` + 事件委托），
> `tools/promote.py --apply` 再把 `public/` 同步到仓库根（`index.html` / `assets/` / `sw.js`… = GitHub Pages 发布层）。
> 单文件 `index.html` 已停用，只剩 `build.py --single` 现场生成的本地预览态。安卓宿主在 `bottle-android/`（当前发布工程，1.x / 64 个 Kotlin 文件）；
> 仓库内 `android/` 只是早期 0.2.5 快照。**当前版本 2026.12.24.1（versionCode 147）**，数字以 `docs/FACTS.md`（`tools/docs_facts.py --write` 生成）为准。
> 分数基线：十维 ≈7.9/10 —— **自评口径，无来源文档**（《十维复检报告-v2.md》无实物，已登记于 `docs/README.md`；外部十维复评实测为 **7.5**）。
> **本项目的一切改动都不允许让分数倒退**，但前提是基线本身被校准过——引用已失效的报告不算校准。

---

## 🚀 日常只记这一条（先读这张卡，再往下看）

**改完代码，按顺序跑这两条就够：**

```bash
python3 tools/verify.py --fast          # ① 静态自检：41 段全静态，约 5 秒
python3 tools/run_smoke.py --affected   # ② 浏览器冒烟：只跑「本次改动相关」的用例
```

> 🚨 **第 ③ 步不能省：交付前必须自我审查（§3.5）** —— 改了代码**不审 = 没改完**。
> 一句话版：**动手前问"这个值要在几种环境里成立"（主题×深浅是 6×2，不是一个默认值），
> 审完拿实测数字说话，修完 bug 做反证。** 上一轮跳过这步，三个 bug 全是自己引进的。

| 你改了什么 | ② 会跑多少条 | 大概多久 |
|---|---|---|
| 某个功能模块（`src/scripts/<模块>.js`） | core 15 + 相关几条~十几条 | 20~40 秒 |
| 样式 / 界面（`src/template/` 下的片段） | core 15 + 显示类 | ~40 秒 |
| 公共层：`pure_core.js` / `manifest.json` / `build.py` / `run_smoke.py` | **全量（当前 138 条，以工具输出为准）** | ~90 秒 |

**耗时与用例总数无关** —— 工具读 `git diff` 自己挑（原理见 §2 第 2 条）。**只有这三种情况才需要全量**
（`python3 tools/verify.py --e2e`，2~3 分钟）：**① 发版前 ② 改了构建/测试基础设施 ③ 动了 `pure_core.js`** ——
这三处是真的"一改塌一片"，其余都不必。

> **术语人话版**（别人问"跑全量单元了吗 / 冒烟了吗"时对得上号）：
> - **全绿链** = 41 段自动检查串成一条：语法 / 构建一致性 / 层依赖 / 文件大小 / DOM id 对账 / 番茄口径 / 纯函数单测（1109 断言）/ 空 catch …（**全是静态的，合计几秒**）
> - **smoke（冒烟）= 138 条**"真浏览器里点一下看结果"的用例，抓的是**页面还能不能用**
> - **e2e = 7 条**核心动线（启动番茄→结算、导出→清空→导入…），每条约 10 秒，最慢，**发版前才跑**
> - **门禁** = 挂在 git 提交/构建上的硬检查，过不了就**提交不上去**（不靠人记得跑）

> ⚠️ **改样式/界面请注意**：`src/template.html` 现在是**产物**，真源是 `src/template/` 下的 29 个片段
> （拆分原因：它原来是 7843 行、**63% 是 CSS**，任何样式改动都命中"全局文件"→ 逼出全量回归）。
> **改哪个视图/哪块样式就动哪个片段**，改完照常 `python3 tools/build.py` 即可。

---

## ⚠️ 开工前：给用户的「开工指令模板」（复制这段发给任何新 AI）

> 你是「番茄专注」PWA 的维护者。开始前必读 仓库根的 AGENTS.md（禁止跳过，含红线索引与命令表）、README.md 与 如何构建与验证.md（流程）。
> 遵守其中全部硬约束与工作流；任何代码改动都必须在 src/ 下完成。
> **日常自检只跑两条**（见文首「日常只记这一条」）：`python3 tools/verify.py --fast` + `python3 tools/run_smoke.py --affected`（按改动自动选测）。
> **只有发版 / 改构建与测试基础设施 / 动 `pure_core.js` 才跑全量**：`python3 tools/verify.py --e2e`；发布前加 `--strict`（有段没跑即非零退出）。
> ⚠️ **看 `verified` 字段，不要只看 `status`**：`status:pass` 只表示"跑了的都过了"，smoke/e2e 跳过时它照样是 pass。
> **接手第一步先跑「浏览器能力三连自检」**（AGENTS §2.8-12）：别假定"本机起不来浏览器"——**能跑就必须跑真 smoke/e2e**，跳过等于最大的网没张开。
> 先给我「改动方案 + 影响范围」，我确认后再动手；每轮用可验证结果说话，不假装完成。

---

## 0. 三条最高铁律（违反 = 事故）

1. **src/ 是唯一真源。禁止直接改 public/ 与仓库根发布层（`index.html` / `assets/` / `sw.js` 等）**（`public/` 会被 `build.py` 覆盖；根发布层由 `promote.py --apply` 从 `public/` 同步，`check_public_sync.py` 与 pre-commit 会拦漂移）。
2. **按改动范围跑，别一律全量**（需求原话：「我修一个 bug 凭什么要跑一遍所有用例」）。
   **日常默认 = `--affected`（兜底层 core ∪ 本次改动命中模块的 feature），而且是工具自己挑，不靠人记得加**
   —— 靠记性的默认值等于没有默认值，最后一定退化成「一律全量」：
   | 场景 | 动作 | 耗时 |
   |---|---|---|
   | 改完代码（日常） | `sh tools/smoke_via_browser.sh start` ← **不带参数就是 `--affected`** | 十几秒~1min |
   | 纯逻辑/文案、想秒级自检 | `python3 tools/verify.py --fast` | ~1s |
   | 只想跑兜底层 | `sh tools/smoke_via_browser.sh start --tier core` | 几十秒 |
   | 发版 / 大改 / 动公共函数 | 全量（`--all`，或 `verify.py --e2e`），**交子代理跑、只回收结论** | 2~4min |

   **为什么它不会随用例变多而变慢**：
   - 归属**不靠手写映射表**。每条用例自己在 `@case("...", tier=, owner=)` 里声明归属，
     `tools/affected_cases.py` 解析它 —— 新加用例 = 自动进选择集，**不需要谁回头补表**。
     老版本那张手写「文件→用例」表就是漏登记的源头：新功能加了用例没人补表，
     推不出相关用例 → 不完整的集合不敢用 → 只能全量。归属跟着用例走，漏不掉。
   - 门禁 `tools/check_case_meta.py`（挂 verify 链 + pre-commit）：`owner` 漏写/拼错 = 这条用例
     **永远选不中 = 假绿**（不报错、只是悄悄少跑），所以拦提交；同时卡 **core 层 ≤ 15 条**
     ——core 是「每改什么都跑」的固定成本，它涨就等于日常变贵。
   - 门禁 `tools/check_case_fragility.py`（挂 verify 链，段名 `casefix`）：拦「断言抄实现现值」。
     存量 19 处只减不增，新增当场指名到行。详见 §3.6。
   - 日常成本 = `core 条数 + 本次改动命中的模块数`，**与用例总数无关**；总数只影响发版那一次全量。
     用例从 49 → 100 条，改一个统计模块照样只跑十几条。
   - `--only` **支持子串 + 逗号多选**：`--only C37`、`--only C32,C37`。
   - `--new-only` = 只看「有没有被我改坏」，历史已知失败不啰嗦。
   - **「反向验证」（故意造错看断言报不报）每个修复做一次就够**，别每次改都全套重来。
2b. **发布/大改前才要求全绿**：`tools/build.py --lint` → `tools/build.py` → `tools/promote.py --apply` → `tools/run_smoke.py`（全绿、0 JS 异常）→ `node tools/tests/unit_pure.js`。一键链 = `tools/verify.py --e2e`（41 段 + `e2e`/`perf`/`viewport` = 44 段，段表以 `gen_verify_chain.py` 生成与运行输出为准）。
3. **不引入新屎山**：新全局名先 grep；新纯函数进 `pure_core_*.js` 对应分片（入口 `pure_core.js`）；新 UI 组件走 `registerComponent()`；不带 `try/catch` 吞异常裸奔。

## 0.5 红线索引（动代码前 1 分钟过一遍；引用不复制，完整规则见 §1/§2 与 `docs/references/ARCHITECTURE.md` §5）

| 红线 | 一句话 |
|---|---|
| 只动 src | `public/`、仓库根发布层与 `src/template.html` 都是构建**产物**，改 `src/` 后 `build.py` + `promote.py --apply` 生成 |
| 00 禁 DOM/存储 | 纯函数孤岛只放纯函数（`--lint` 守卫拦截违规） |
| 01c 计时红线 | 计时进行中不塞打扰 UI；`natural` 完成的结算窗不可取消；跨天/回拨只许小步修+回归 |
| POMO 基准口径 | 25 分钟=1🍅，折算只经 `pure_core.calcPomos`，禁止别处复制第二份 |
| 等价验证 | 拆结构前后跑 `dep_report.py` + `rs_capture.py`；每批 R- 段头 + 独立 commit；失败 `git reset --hard` 回退 |
| 不反向依赖 | 01 系不调 02~08；增强模块只走文件头「对外白名单」 |
| 新玩法开新文件 | 默认新建 `NN_主题.js`（AGENTS §1.5），禁止塞进 01e/01d 大文件当"加段" |
| 环境断言 | 「本机跑不了 X」是**先测出来**的，别把上一台机器的观察当通用事实（§2.8-12；先跑三连自检再决定跳不跳） |
| 改完必自审 | 交付前必须过 §3.5「三问」；**没审 = 没改完**，结论要带实测数字，修 bug 要做反证 |
| 断言只量性质 | 断言里不许抄实现现值（`=== '#A8A6AE'`、自造 `function rgba`、本地抄主题数组）；阈值/清单/测量都在 `tools/tests/_contract.js`（§3.6，门禁 `casefix`） |

## 1. 架构宪法（按文件/模块）

| 区域 | 文件 | AI 权限 |
|---|---|---|
| 纯函数 | `pure_core*.js` | **只允许纯函数**（不碰 DOM/appData/存储）；`--lint` 守卫会拦截违规 |
| 核心引擎 | `engine_prelude` … `engine_init` | 能改，但**必须**：先给方案→回归先跑基线→小步改→全绿 |
| 增强模块 | `02/03/04/05/06/07/08` | 能改；保持"整段可回退"注释 |
| 结构重灾区 | journey 解锁、统计折叠、年度热力图 | **只允许小步修复 + 当轮回归**；禁止借机重构 |
| 模板片段（**真源**） | `src/template/` 下的 29 个片段 + `_order.json` | 改样式/界面动这里；片段按视图/领域切，改哪块动哪块 |
| 模板清单 | `src/manifest.json` | 增删 `<script>` 槽才动；顺序=执行顺序 |
| 模板产物 | `src/template.html` | **禁止手改**（由片段拼装；`build.py --check` 会拦漂移） |
| 产物 | `public/`（35 文件：index.html + `assets/{app,base,core,engine}.js` + `style.<hash>.css` + vendor + sw.js…）与仓库根发布层 | **禁止手改**（构建产物） |

新增 `<script>` 槽的规范步骤：① 写新 `src/scripts/NN_*.js` ② 在 `src/template/40_slots_a.html`（或 `41_slots_b.html`）正确位置插标记 `<!--@@__JSS_N__@@-->` ③ `manifest.json` slots 追加 `{slot:N,file,...}` ④ `python3 tools/build.py --lint`（会校验三者一致）。

### 1.5 扩容纪律（新代码放哪？——禁止往大文件里无限塞）

| 改动性质 | 放哪 |
|---|---|
| 修 bug / 小改既有功能的内部逻辑 | 进该功能所属的既有模块文件 |
| **新玩法 / 新页面块 / 新独立功能** | **默认新建独立文件** `NN_主题.js`，按上方"新增槽规范步骤"登记，禁止塞进引擎段或增强模块里当"加段" |
| 新纯函数 | 进 `pure_core_*.js` 对应分片（9 个文件同属 L0，守卫自动拦） |
| 新 UI 组件 | 走 `registerComponent()`（槽 8），组件自带样式/挂载/联动，不必为此开新文件 |
| 新数据键/新设置项 | 跟随所属功能模块，别散落 |

容量参考（prettier 后行数）：01e≈4.0k / 01d≈5.8k / 01f≈3.5k——那是拆分前的历史文件，现已按渲染域拆成多个子文件。**全仓最大源文件 2,434 行（`engine_init.js`，以 `docs/FACTS.md` 为准）**。历史大文件只允许小修，禁止再塞新玩法；独立模块文件若接近或超过 3000 行，应拆成"主文件 + 子文件"或按子功能另开文件并登记进同一槽的 files[] 或新槽——拆完必须回归全绿 + `--check` 逐字节一致。

> 判断口诀：**这是"改旧"还是"加新"？加新 = 默认新文件。**系统本身不拦你（你拦得住自己才叫制度）。

### 1.6 改文件名 / 改加载顺序（阶段 3 之后的新规矩）

**加载顺序只有一处真源：`src/manifest.json` 的 slots。** 文件名里的序号**不承担任何职责**。

2026-11-17（阶段 6）起，71 个源文件已经把序号前缀**摘掉**了：`ui_tree.js` → `ui_tree.js`。所以现在**文件名 == 语义键**，正常情况下 `FM.path('ui_tree')` 就是 `'ui_tree.js'`。

前缀规则仍然在（`filemap.key_of` 会剥掉 `^[0-9][0-9A-Za-z]{0,3}_`），因为两类地方还需要它：① 万一有人加回前缀（历史分支、临时实验），键不变；② 判断「这次改名是不是换身份」就靠它。

工具、基线、分组表一律写键，运行期用 `tools/filemap.py` 查真名：

| 场景 | 代码里怎么写 |
|---|---|
| Python 工具/基线要真名 | `from filemap import FM`；`FM.path('ui_tree')` → `'ui_tree.js'`；`FM.key('ui_tree.js')` → `'ui_tree'` |
| 要「认领键」（owner 等） | `owner_of(path)`：basename 去前缀去 `.js`，允许非 manifest 文件（`src/template.html`） |
| Node 工具 | `const FM = require('./filemap'); FM.path('pure_core')` |
| **不许** | 任何地方再写 `ui_tree.js` 全名（自检：`python3 tools/filemap.py --check`） |

改名怎么做、预期是什么：

| 改名类型 | 要动的文件 | 预期 |
|---|---|---|
| **保键改名**（`ui_memo.js` → `ui_memo.js`，或 `ui_memo.js` → 任意前缀 + `ui_memo.js`） | **只有 `manifest.json` 一行** | 全绿，产物 4 个 chunk 哈希逐字节不变 |
| 改键改名（`ui_memo` → `memo_note`） | 还要改 owner / 数据写权 / 空 catch / innerHTML 签名（+ 若在 `group_split.GROUPS` 里，那张表也要改） | **至少**红「登记过这个键」的段；`size` / `tomato` 这类按新键缺基线也会红（工具会把它们列成「顺带还要动」） |
| 只改顺序 | 只调 manifest 里 `files[]` 的位置 | 全绿；`tlorder` 管顶层初始化顺序，越界会红 |

验收不靠"数硬编码剩几处"，靠**真的改一次**：

```bash
# 阶段 6 之后，"保键改名"= 加前缀（键不变）；这才是当前的验收口径
python3 tools/rename_drill.py --key ui_memo --to ui_memo.js          # 全链 ~90s，必须 rc=0
python3 tools/rename_drill.py --key ui_memo --to ui_memo.js --fast   # 只要静态段 ~40s

# "换身份"改名：看它会要求你重登哪些表（rc=4 = 设计内红，不是故障）
python3 tools/rename_drill.py --key ui_memo --to memo_note.js
```

退出码要分清，**别在 CI 里把 rc=4 当失败**：

| rc | 含义 | 该怎么办 |
|---|---|---|
| 0 | 保键改名全绿 | 这就是验收口径，收工 |
| 1 | 真断链（保键却红）/ 换键却「该红未红」 | 前者贴红段定位；后者说明某段登记表失明了 |
| 3 | 环境问题（不是 git 仓库 / clone 失败 / 该键在 `group_split.GROUPS` 里） | 按提示先补那张表 |
| 4 | **设计内红**：换键改名，且红的正是登记过它的段 | 不是故障；去把那些表按新键重登 |

「登记过它的段」由 `expected_red()` 按实况派生（owner 表 / 空 catch 基线 / 数据写权 / innerHTML 签名 / 分层关键字是否变化），不是写死的四段——否则没登记的键会被误报成"失明"。

**阶段 6 之后这个工具的用法变了**（别以为它没用了）：文件名已经等于键，"保键改名"只剩
「加回前缀」一种形态（`ui_memo.js` → `01e9_ui_memo.js`）。它现在验的两件事是：
① `FM.key` 去前缀 / `FM.path` 解析对**任意前缀**都兼容（防「某工具拿键直接拼 `.js`」的回退）；
② `--to <新键>.js` 时，红的段必须**恰好**是 `expected_red()` 派生出来的那几段 —— 少一段就是登记表失明。
真正会长期起作用的其实是 ②。

两处**仍然**和文件名耦合，改名前必须知道：
1. **引擎/UI 分层**靠文件名关键字判（`engine_ui_ast.js` 的 `isUI`：含 `ui|view|component|a11y` 算 UI）。把 UI 文件改成 `memo_note.js` 会被当成引擎层 → `eubound` 红。这不是 bug，是"名字里的语义真的变了"。
2. **层级（L0/L1/L2…）**靠文件头 `// @layer:` 判（`w6_layer.py`），与文件名无关，但改文件时别把那一行弄丢。

## 2. 防退化规则（维持 9 分的制度）

1. **回归是安全网不是可选**：改前跑一次基线确认绿；改后必须全绿。暴露产品 bug 先修产品；只有用例写错才改用例。
2. **每模块保留"整段可回退"**：模块头注释写清职责/何时可删；不把逻辑散到多处副本（历史上 updateTitle×2、热力图×2 的教训）。
3. **纯函数单源**：日期/折算/格式化类一律进 `pure_core.js` 并补 `tools/tests/unit_pure.js` 用例；禁止在别处复制第二份。
4. **UI 联动登记**：新组件用 `registerComponent`（样式/挂载/极简隐藏/折叠记忆自动获得）；**禁止手写**极简 CSS 黑名单或自研折叠。
5. **用户数据红线**：成就/段位/赛季永不清；删数据必须先导出/归档；计时进行中不塞打扰 UI。
6. **老浏览器**：默认 ES5/低 ES6；不新增全量 var→const 之类破坏兼容的"风格化"改动。
7. **禁止新增 localStorage 键**（散键已全部收编）：设备 UI 态（折叠/引导/歌单/剧情/角标/公告等）一律进 `appData.uiPrefs.*`，持久化走 saveData 单通道；`localStorage` 仅保留 01b 数据层四个键（主键/自动备份/归档/导入剧本）。新增功能落地见 `docs/AI_SCAFFOLD.md`。
8. **耦合契约（降耦不牵一发动全身）**：改 src 前先读该文件头「E3 耦合契约」注释与 README「模块耦合契约」节；加/改跨模块调用后跑 `python3 tools/dep_report.py` 对比基线（`--md` 按需生成 `模块依赖报告.generated.md`，看过即弃），「被依赖 Top / 总调用边」显著推高须在改动说明注明理由；禁止复制第二份同名实现。层依赖方向由 `tools/w6_layer.py` 硬门禁强制。
9. **设计尺度只走变量**：字号 `--fs-*`、圆角 `--radius-*`、间距 `--sp-*` 三套档位定义在 `src/template/10_tokens.css` 的 `:root`；**CSS 与 JS 内联样式一律引用变量，写死字面量会被 `lint()` 拦下**。档位表与豁免规则见 `docs/references/设计令牌.md`；确实需要新值 = 先加档位变量，不准就地写数。
   **颜色：历史上刻意不收，2026-11-14 起改为分阶段收**。旧理由（字面量 649 种 vs 变量 30 个，属"缺词汇"而非"漂移"，机器区分不了同色差下的不同性质）在人工编写阶段成立；写 CSS 的换成 agent 之后，"人逐处判断"这一环不存在，豁免等于无防线。新口径：**棘轮门禁已上线**（`tools/check_css_tokens.py` + `src/css_token_baseline.json`，按文件冻结 hex 与数字型 rgba，只准降不准升），新增裸色值一律红灯，例外须写进改动说明并给出令牌候选。词汇补齐（P1 中性令牌 / P2 场景色板）按批推进，每批替换后同步下调基线。**改配色前仍先跑 `tools/w6_color.py`**（它是报告工具，看语义漂移）。
   **字重/阴影同样走令牌**：`--fw-regular|medium|semibold|bold`、`--shadow-sm|md|lg|xl`。字重不再写字面量；阴影禁用 `Npx Npx 0` 硬偏移形式（模拟纸而非光），深色模式必须另给一套黑色高透明度值。
   五条可量判据（字重直方图 / 边框宽度统一 / 无硬投影 / 行高具体值 / 一屏一个填充按钮）与核对命令见 `docs/references/视觉质感.md`。**"看起来很简陋"不是审美问题，是这五个量的问题**——先量再改，别去调颜色。
10. **门禁上膛，不靠记性**：本环境 `Documents` 挂载点**剥执行位**（`chmod +x` 无效、`./脚本.sh` 报 Permission denied），所以 `.git/hooks/` 里的钩子会被 git **静默忽略**。钩子正本在 `tools/githooks/`，由 `tools/install_hooks.py` 装到 `/var/minis/shared/pomo-hooks` 并把 `core.hooksPath` 指过去。
    - **接手/换机器第一件事**：`python3 tools/install_hooks.py`（幂等）；`--check` 可查膛；全绿链的 `gate` 段会盯着它，没上膛就在链里显形，不会静默变绿。
    - 钩子拦两条：①**改了 `src/` 却没提交 `public/`**（没重建 / 重建了忘 add）②**产物陈旧**（按 src 重合成 ≠ 盘上 `public/`）——外加原有 lint/unit/callgraph 快档。
    - ★ 通用规矩：**"下次记得要做 X" 写成教训 = 迟早再犯一次。**缺的那一步要么做成机器门禁，要么别指望。
11. **「改 X 后记得跑」的工具 = 没守**：凡**纯静态、确定性、够快（<2s）**的检查，一律挂进 `verify.py` 链，不要只写在本文档当提醒。

    下面这段列表**由脚本从 `tools/verify.py` 现场生成**，不要手改（手写必过期：2026-11-14 查出这里漏了 `callgraph` 与 `csstok` 两段，同日同一份文档还留着复现不出的「359 处硬编码」）。改完链就跑 `python3 tools/gen_verify_chain.py --write`；它同时是 `docchain` 段，文档与代码不一致会红灯。

<!-- verify-chain:begin 由 tools/gen_verify_chain.py 从 verify.py 生成，勿手改 -->
已挂链 41 段（`python3 tools/verify.py --fast` 依次跑）：`gate` / `filemap` / `lint` / `build` / `check` / `pubsync` / `callgraph` / `tlorder` / `eubound` / `layer` / `toc` / `docchain` / `size` / `ids` / `tomato` / `coin` / `domain` / `bundle` / `implicit` / `actargs` / `act` / `calcspace` / `dup` / `a11y` / `cov` / `casemeta` / `contract` / `casefix` / `unit` / `syncunit` / `plancal` / `catch` / `promise` / `modals` / `theme` / `csstok` / `derived` / `repeat` / `scopedup` / `lifeGoal` / `lifePhase`

`--e2e` 再追加 3 段：`e2e` / `perf` / `viewport`
<!-- verify-chain:end -->
    - 本轮据此把 **`id_audit.py`（DOM id 对账）**从"改 id 后跑"升为链上 `ids` 段——它抓的正是"改完 id 忘了同步 → 一跑就 null"这类手滑。
12. **注释只写代码本身，不写"谁要求的、什么时候改的"**：讲清「这段做什么 / 为什么这么做（技术原因）」就够了。
    - **不写**：用户反馈原话（"用户说…""需求：…"）、日期、变更史（"原为 X，现改为 Y""拆分第 N 刀"）、任务编号、署名、情绪化评价。
    - **要写**：技术原因（为什么不用另一种写法）、契约（依赖方向 / 加载顺序）、口径（字段含义 / 边界值）、回退方式。
    - 理由：过程记录属于**交接文档**；写进代码会随代码一起腐烂（"用户"是谁、日期早已失效），还挤占真正该解释的技术细节。
      **代码注释的读者是下一个维护者，不是项目经理。**
    - **判定标准**：需要浏览器/CDP 的（`rs_viewport`/`rs_facade`/`bench`/`session_audit`/`full_patrol`）**能否本机跑取决于沙箱**——先跑第 12 条的三连自检：起得来就直接跑，起不来才靠**有屏幕的机器补跑**或目视复核；**启发式误报高**的（`scan_undeclared` 2198 处、`innerhtml_scan`）只做**不阻断告警**，不当门禁。
    - ⚡ **例外已解除**：`rs_viewport` 起不来时，可加 `--via browser` 走**真机浏览器桥**在本机跑通（见 §2.11），不必再有屏机器；**但无头能跑就先跑无头**（桥要人工导航且不产 PNG）。
    - **挂门禁前必做反向验证**：故意造一个错，确认它真能 FAIL，再挂——否则你只是加了段永不失败的代码。
12. **「本机能不能跑浏览器」是先测出来的，不是假定的** —— 无头 chromium 的可用性**随沙箱而变**，不存在"本项目跑不了浏览器"这种通用事实：

    | 沙箱类型 | 判定线索 | 无头 chromium | 实测出处 |
    |---|---|---|---|
    | Android PRoot | `/dev/shm` 建不了、SwANGLE/Vulkan 初始化失败 | ❌ 起不来 → 走真机桥 | 历史实测 |
    | 完整 Linux / Docker 容器 | `/dev/shm` 可写（`df -h /dev/shm` 有容量） | ✅ 能跑，默认走无头 CDP | smoke **715/0** + e2e **77/0**，真跑非 SKIP |

    ⚠️ **本文件最容易传播的错误，就是把「上一台机器的观察」写成「本项目的通用事实」。**
    凡"本机能不能做 X"的断言，一律**先自检、再下结论**。接手第一件事跑这个三连：

    ```bash
    chromium --version                              # ① 有没有（官方/通用镜像多已内置）
    touch /dev/shm/_probe && rm -f /dev/shm/_probe  # ② /dev/shm 能不能写 ← PRoot 的命门
    python3 tools/run_smoke.py --only C01; echo $?  # ③ 真跑一条：0=能跑，3=SKIP（本机无浏览器）
    ```

    - **③ 返回 0 → 走默认无头 CDP 通道，别绕桥**（真实渲染、能出 PNG、无需人工导航）。
    - **③ 返回 3 → 才改用真机桥**：复用 `tools/smoke_bridge.py`——真机浏览器当执行器，桥负责出题与收结果。
    - 需要浏览器渲染的检查（布局溢出/遮挡/小点击/像素走查）**"能跑却跳过" = 白白丢掉唯一能抓"点击/渲染/状态"回归的网**。
    - **同源教训**：`gate` 段失败也可能是**环境差异而非项目缺陷**——`install_hooks.py` 依赖 `.git` 与 `/var/minis/shared`（原开发的 Android 挂载点），交付 zip 里没有 `.git` 时它必然失败。判性质再决定要不要当缺陷修。
    - **已接通（仅 ③ 返回 3 的机器需要）**：`tools/rs_viewport.py --via browser`。用法：
      1. `python3 -u tools/rs_viewport.py --via browser --port 8793 --widths 320,375 --views timer,stats`
      2. 把浏览器导航到 `http://127.0.0.1:8793/`（页面自动接入）
      3. 跑完看 `docs/archive/视口走查/report.json`
    - **与原 CDP 通道的语义对齐**：桥的 `eval()` = CDP 的 `js()`；`set_viewport()` = `Emulation.setDeviceMetricsOverride`；`reset_storage()` = 每档新开的干净浏览器。**检测用例一个字不改。**
    - **唯一差异**：桥没有 `Page.captureScreenshot` → `--via browser` **不产出 PNG**。断言全靠 JS 量测，不受影响；要图就走无头版。
    - ⚠️ **血泪**：`BridgeServer` 要的是**本地文件路径**，不是 `file://` URL（传 URL 进去它去 `open('file:///…')` → Errno 2，页面永远白屏）。同理 `pkill -f 'xxx'` 会**匹配到自己那条命令行**把 shell 杀掉——用 `pkill -f 'xx[x]'` 括号技巧规避。
    - **反向验证过**：往页面注入一个 480px 宽元素，320 档报 `hOverflow=160`（=480−320），精确命中。

13. **改动边界：不许静默改，但必须主动提** —— 三条线划清（细则见接力手册 §4.3）：

    | 档 | 什么情形 | 该做什么 |
    |---|---|---|
    | **A · 直接改** | 明显错误且零风险：错别字、与代码不符的注释、语法错、一跑就 null 的笔误 | **直接改**，但要在改动说明里写明「顺手改了 X，理由是 Y」 |
    | **B · 先提后改**（**最常走**） | 有设计取舍：更好的实现、体验优化、重构、性能改进 | **先提四要素方案**（发现了什么 / 更好在哪 / 影响面 / 回退方式）→ 等用户点头 → 再改 |
    | **C · 只记录** | 超出本轮范围，或会碰核心（`pure_core` 与 `01c` 计时） | 写进建议清单，**不动代码**，交用户排期 |

    > ⚠️ **别把「禁止顺手改」读成「不许有想法」。** 禁的是**改了不说**（用户回退不了），**不是**"发现更好方向"。
    > 反过来同样成立：**看到问题憋着不说，比说错更糟**——它把好方案一起埋了。
    > 提建议要具体到可执行（"发现/建议/影响面/回退"四要素），且**一轮不超过 3 条**，别拿建议刷屏。

## 2.9 工具命令表（与 tools/ 一一对应）

> **分档看这里**（`tools/` 脚本不少，但日常只用得到前两条）：
> - **🚀 日常必跑**：`verify.py --fast` + `run_smoke.py --affected`（见文首「日常只记这一条」）。**其余都不必每次跑。**
> - **🔧 按需跑**（下表「何时用」一列已写明触发条件）：改布局跑 `rs_viewport.py`、动配色跑 `w6_color.py`、重构删功能跑 `w6_deadcode.py`…
> - **⛓ 已挂链**（不用手跑，全绿链/门禁自动带着）：标注「**已挂链**」「**已挂 lint**」的那些。
> - **📦 已归档**：`tools/_archive/`（4 个零引用脚本，附归档原因见该目录 README）。

| 目的 | 命令 | 何时用 |
|---|---|---|
| 一键全绿链（含 E2E，拆结构每批基线） | `python3 tools/verify.py --e2e` | 改结构/UI 后必跑 |
| 快档（41 段静态：lint/build/check/pubsync/eubound/layer/size…） | `python3 tools/verify.py --fast` | 改前快速自检 / pre-commit 兜底 |
| 结构化输出 | `python3 tools/verify.py --json` | AI 解析后决定是否提交 |
| 改前影响面反查 | `python3 tools/dep_report.py --impact <函数名>` | 动任何被依赖函数之前 |
| 函数/模块定位 | `python3 tools/dep_report.py --map <关键词>` | 不知改哪个文件 |
| 症状词定位（**用户说法 → 文件**） | `python3 tools/where.py "热力图" [--list] [--json]` | 只记得用户怎么描述、不知道函数名时；读文件头的「症状/职责/标题/说明」，权重 4/3/2/1 |
| 文件名映射自检（**已挂链 filemap**） | `python3 tools/filemap.py --check` / `--list` / `--path ui_tree` / `--key ui_tree.js` | 语义键唯一 + manifest 与磁盘双向一致；写工具时查真名 |
| **改名演练**（阶段 3 验收口径） | `python3 tools/rename_drill.py --key ui_memo [--fast] [--to memo_note.js]` | 想改文件名之前/之后；保键改名应全绿（只动 manifest 一行），否则说明还有工具在用全名 |
| 依赖基线刷新 | `python3 tools/dep_report.py --md` | 跨模块调用变更后 |
| DOM id 对账（**已挂链**） | `python3 tools/id_audit.py` | 改 DOM id 后；`--json` 结构化。静态确定性 <1s，抓「JS 引用了不存在的 id」这类一跑就 null 的错 |
| git 门禁上膛 / 查膛（**已挂链 gate 段**） | `python3 tools/install_hooks.py`（装）/ `--check`（查） | 新 clone / 换机器 / **接手第一件事**；见 §2.10 |
| 渲染等价采集 | `python3 tools/rs_capture.py` | 拆分/重构前后 innerHTML 逐字节 + 截图像素 |
| 多档视口走查 | `python3 tools/rs_viewport.py [--widths 320,375] [--views timer,stats]` | 改布局/CSS/响应式后；5 档×5 视图 25 渲染，检测横向溢出/越界/遮挡/小点击/截断 |
| innerHTML 注入扫描 | `python3 tools/innerhtml_scan.py`（已挂 lint，`--audit` 单跑） | 新增含用户数据的模板拼接后；基线 `src/innerhtml_baseline.json` |
| 门面像素基线 | `python3 tools/rs_facade.py` | 改商店/海报门面样式后；产出 12 张 PNG（3 场景×2 主题×2 门面） |
| 性能基线 | `python3 tools/bench.py [--throttle 6]` | 改动首屏/渲染热路径后；冷启 / 视图切换 / 统计页 8000 条 |
| 长会话体检 | `python3 tools/session_audit.py [--rounds 60]` | 改动定时器/监听器/视图切换后；判据 interval 净增 ≤5 且错误 0 |
| 层依赖方向检查（**已挂链 / 已挂 lint**） | `python3 tools/w6_layer.py [--brief] [--list] [--json]` | 改任何跨文件调用后；硬违例（下层反向依赖上层）= FAIL。层级唯一来源是文件头 `// @layer:`，中央表已删 |
| 引擎→UI 边界（**已挂链 eubound / 已挂 lint**） | `python3 tools/check_engine_ui_boundary.py [-v] [--update]` | 改引擎调用前；裸调 UI = FAIL；`UIFX.xxx` 必须在白名单（Proxy 只静默 undefined）；改写 UI 实现数量按 `patch_count` 棘轮只准降 |
| 产物同步（**已挂 pre-commit 闸门 3 / 3b**） | `python3 tools/check_public_sync.py [--staged] [-v]` | 提交前；工作区口径证明 promote 跑过，`--staged` 证明「要提交的那份 = 构建产物」 |
| 死代码扫描 | `python3 tools/w6_deadcode.py` | 重构删功能后；四口径零引用才报，误报率低但**删前仍须人工确认** |
| 文件级 TOC 生成（**已挂链**） | `python3 tools/w6_toc.py [--check]` | 增删顶层函数后；`--check` 在链里做一致性门禁 |
| **增量体检（每轮都跑）** | `python3 tools/audit_diff.py [--strict]` / 发版后 `--set-base` | **审「这次改了什么」，不审全库**。成本恒定，与仓库大小无关。抓设计尺度字面量 / 魔法时长 / 手写 window 挂载 / 新增 innerHTML / 重名函数 —— 这些是 lint 与 win_whitelist 的空档 |
| **重构热点定位** | `python3 tools/hotspots.py [--days 30]` | 决定「下一刀切哪」；风险分 = 改动次数 × 体积。**只处理第 1 名**，拆完重跑看排名 |
| 单文件规模红线（**已挂链**） | `python3 tools/w6_size.py [--json]` | 往大文件（尤其 01d）加代码后；**>6000 行 FAIL / >5800 行 WARN**|
| 颜色审计（**已接 lint 告警**） | `python3 tools/w6_color.py [--json]` | 动配色前；列字面量规模、与变量精确同值的处、近似对（疑似笔误）。**只报数不改动**，理由见设计令牌.md §5 |
| 单条用例本机跑（**别用真机桥**） | `python3 tools/tests/mk_runner.py c31` / `-f 断言文件.js`，跑完 `--clean` | 排查单个用例 / 改 bug 后复现；生成 `tools/tests/_tmp_run.html`，浏览器直开即可，见 §2.13 |
| 「可回退」注释清理 | `python3 tools/w6_clean_fallback.py [--dry-run]` | 重构收尾期一次性；带安全自查，业务语义词自动豁免 |

> 设计尺度（字号 / 圆角 / 间距）已收敛为有限档位并由 `lint()` 守门，**改样式前先读 `docs/references/设计令牌.md`**：档位表、豁免项、以及"要加新档位该改哪两处"。

> 架构第一站：**`docs/references/ARCHITECTURE.md`**（依赖方向 / 模块职责 / 五层结构 / 加载顺序 / 5 个已踩过的坑 / 验证命令）。

> 提交纪律：改前 `git status` 干净 → 改 src → 全绿链 → 单独 commit。**pre-commit 已上膛**（§2.10），会自动拦「改了 src 没重建产物 / 产物陈旧 / lint·unit·callgraph 挂」——所以门禁不是靠你记得跑，是**漏了就直接提交不上去**。

## 3. AI 工作流协议（每轮必须走的 8 步）

| 步 | 动作 | 谁 |
|---|---|---|
| 1 | 读 AGENTS.md + README.md + 相关模块头注释；**跑 §2.8-12 环境三连自检**（确认本机浏览器能力，别假定） | AI |
| 2 | 人类说明目标（bug/新功能/改动点） | 你 |
| 3 | AI 定位影响范围（哪些 src 文件，是否碰引擎核心） | AI |
| 4 | AI 给「改动方案」一句话 + 验证方式 | AI |
| 5 | 你确认（方案/范围/是否动核心） | 你 |
| 6 | AI 备份→改动（只动 src） | AI |
| 7 | AI 跑：`python3 tools/verify.py --fast` + **按改动选跑冒烟** `python3 tools/run_smoke.py --affected`（自动 core ∪ 相关，耗时与用例总数无关；工具判 FULL 时才全量，且**全量交子代理跑、只回收结论**） | AI |
| 7.5 | **AI 自我代码审查（§3.5，硬约束）**：过「三问」+ 逐个看 diff 里的值在哪些环境成立；审出的问题当场修完再往下 | AI |
| 8 | 你验收（真机或截图），验收过才交付 | 你 |

## 3.5 自我审查（Self-Review）— 每次改完代码、交付前必做（硬约束）

> **由来**：2026-10-18 需求「自我做代码审查了吗」。当场审出 **3 个自己上一轮引入的 bug**，
> 其中 2 个真坏：把**浅色主题 `tokyo` 当成深色**（导致浅色下灰块被画暗）；固定深色值 `#45444E`
> 在 **nord 深色下块/纸只有 1.05:1**——等于灰块消失。第三次是兜底档漏了深色变体。
> 三次事故同一个病根：**改的时候只想着"这一次"，没问"这个值要在几种环境里成立"。**

### 必做 A：三问（每个改动点都要回答，答案写进交付说明）

1. **这个值 / 这个判断，在哪些环境里必须成立？** 动手前列全维度：
   主题 × 深浅（**6×2**）、有存档 / 空存档、老存档缺字段、跨天 / 跨午夜、
   有 / 无 `color-mix`（老 WebView）、视口宽度（320 与 390 结果不同）。
   **只按默认主题验 = 必漏**（上一轮就是这么漏掉 nord 与 tokyo 的）。
2. **改了接口 / 字段 / 类名，引用点都同步了吗？** 用 `rg` 找调用方，不靠记忆；
   改了 `src/` 必跑 `build.py --check`；改了纯函数必看 `P` 导出与 `windows` 白名单。
3. **判定条件变了吗？** 若改了某函数返回什么、某元素什么时候出现，
   逐条检查有没有断言的前提被推翻（**"改了 X 之后，引用 X 的断言还成立吗"**）。

### 必做 B：没跑过的不算审过

审完必须拿**证据**说话，不许"我看了一遍，没问题"：

- 涉及配色/样式：**真机或内置浏览器实测色值**，把对比度数字贴出来（不许只贴一张"看着挺清楚"的截图）。
- 涉及交互：真点一遍，或跑对应用例。
- 修完 bug：**做反证** —— 把修复临时退回去，确认断言/现象会变红，再还原。
  没有变红的反证 = 这个断言没有牙齿。

### 必做 C：断言红了先分类，别顺手改断言

| 类型 | 症状 | 正确做法 |
|---|---|---|
| ① **契约红**（真 bug） | 改完实现，断言抓到行为确实不对 | 修实现 |
| ② **实现钉红** | 断言写死了"当前实现的具体值"（`=== '#A8A6AE'`、魔数 px） | 改成量**性质**（对比度≥4.5、图例与色块同色）；值必须写死时收进 `_contract.js` |
| ③ **环境红** | 真实存档里已有历史灰块 / 视口 320 换行 | 改成**基线差**（量"有没有多出来"）、**固定视口**，改一次以后再也不会红 |
| ④ **规范红** | 产品口径真的变了（如删掉子任务番茄） | 改 `_contract.js` 里的**阈值一处**，不是逐条手改 |

**判据**：一条断言如果每次改实现都要手动修 → 它写错了，不是实现错了。
`python3 tools/check_case_fragility.py` 就是专门拦这类写法的门禁（见 §3.6）。

### 必做 D：跑增量体检（不是全库体检）

```bash
python3 tools/audit_diff.py          # 审「这次改了什么」，成本恒定
```

> **由来**：2026-10-25 用户问「会不会又变屎山」。当时 22 项门禁全绿，
> 但这一轮新增的代码里仍有 4 处手写 `window` 挂载（`gen_bridge` 已自动生成）
> 和 1 处 `lineHeight='1.6'` 硬编码 —— **门禁全绿 ≠ 新代码干净**。
> 根因：既有门禁查的是"仓库现状"（颜色、白名单、TOC），
> 而"这一轮新写的东西有没有犯老毛病"没人查。

**为什么不做全库审**：全库审是本项目 2026-10 那轮**一次性迁移**做的事，
它随行数增长而变慢，最终会慢到没人跑，然后一切退回原样。
常规维护只能是增量的 —— 待审范围 = `git diff 基线..HEAD`，与仓库多大无关。

**发版后**：`python3 tools/audit_diff.py --set-base`，把已审过的点记为基线。

**报出来的项怎么办**：逐条判断是否正当例外。正当的（如测试钩子、必要的
`innerHTML` 且内容已转义）**在代码里加一行注释说明理由**，别只在聊天里解释 ——
解释会随上下文压缩消失，注释不会。

### 必做 E：重构只按热点排队，不按感觉

```bash
python3 tools/hotspots.py        # 风险分 = 改动次数 × 体积
```

**每轮只处理第 1 名，拆完重跑看排名是否变化。** 别开"全面重构"——
那是一次性迁移的形态，不是日常维护的形态。
体量大但一年不动的大文件（冷文件）优先级低：它的成本是**一次性**的，
热文件的成本是**每次进去都要重新理解一遍**。

## 3.6 断言只量「性质」，不抄「实现现值」（2026-10-19 建制）

> **由来**：改一次灰块配色 → C81 十几条断言里 3 条变红，还得逐条查是"真坏"还是"抄了旧值"。
> 需求原话：「你每次改一个东西，这些断言都会失败。我感觉这是不合理的。那以后还有那么多，
> 那以后每次这断言都有问题，你都要一个一个修吗？你自己想个办法。」
> **答案：不让断言去抄现值。** 把"阈值 / 环境清单 / 测量原语"收敛成**唯一一份契约**。

**`tools/tests/_contract.js`** —— 用例公共契约，注入后是全局 `TC`：

| 成员 | 作用 | 加东西时改哪 |
|---|---|---|
| `TC.THEMES` / `TC.MODES` | 主题与深浅清单（当前 6 主题 × 2） | **加第 7 个主题只改这一行** |
| `TC.TH` | 阈值：`AA=4.5`、`AA_LARGE=3`、`BLOCK_MIN/MAX`、`INK_MAX`、`HUE_TOL` | 口径变了只改这一处 |
| `TC.parse` / `hex2rgb` / `alphaOf` | 颜色解析（**含 `color(srgb …)`** —— `color-mix()` 的结果就是这个格式，不认它必出 NaN 假红） | — |
| `TC.contrast` / `lum` / `elRatio` | 对比度（自动按文档底色 `flatten` 半透明） | — |
| `TC.withThemes(fn, before)` | 遍历 6×2 并**自动还原**主题/深浅 | — |
| `TC.enterPlan()` | **搭现场**：切到日程视图 + 按"真值"展开 + 重画；返回还原函数 | 换页面结构时只改这里 |
| `TC.paperEl()` / `blockEl()` | 取日程纸 / 灰块，**顺带检查"量得到"**（视图隐藏或折叠 → 抛人话，不给 `''` 让上层算 NaN） | — |
| `TC.css()` / `hue()` / `hueDiff()` | 取样式 / 色相 / 色相差 | — |

**★ 环境坑也必须收进契约，不许每个用例各搭一遍**（2026-10-19 全量冒烟实测）：
全新存档启动时活动视图是 **`view-timer`**、`appData.settings.tbGridFolded` 为 `undefined`
（=折叠）→ 直接量 `.tb-paper` 得到 `rgba(0,0,0,0)`，再算出 12.84 这种莫名其妙的数。
我第一版 `forceUnfold()` **只摘了 class**，`renderTimeBlockGrid()` 立刻按真值又折回去 ——
所以要动 `appData.settings.tbGridFolded = false` 这条**真值**，并 `switchView('plan')`。
这类问题只该修一次：修在契约里，全部用例受益；修在用例里 = 下次换个用例再踩一遍。

**两条跑法自动注入，不需要在用例里写 `require`**：
`run_smoke.py` 的 `_case_js()` 和 `local_batch.py` 都会把契约拼在用例正文之前 ——
所以**浏览器直跑单个用例时也有 `TC`**。

**断言红了先分类，别条件反射去改断言** —— 四类红见 §3.5-C（本文不重复，避免两份口径漂移）。
一句话判据：**是我改的实现没达到它，还是它抄了我改之前那个现值？** 说不清就先做反证。

**禁止（门禁会红）**：
- 用例里自造 `function rgba / toRgb / lum / contrast / ratio / elRatio` —— 各写一份 = 各带一个 bug；
- 断言写死颜色 / px 做等值比较：`bg === '#A8A6AE'`、`h === '150px'`；
- 本地再抄一份主题数组（`['','nord','tokyo',…]`）。

```bash
python3 tools/check_case_fragility.py          # 现状：19 处存量，只减不增
python3 tools/check_case_fragility.py --list   # 逐条列出来（想迁移时看这个）
python3 tools/check_case_fragility.py --write  # 迁移减少了才更新基线
```
已挂进 `verify.py --fast`（段名 `casefix`）。**新增的违规会当场指名到行**，
老的 19 处是历史账，谁路过谁顺手迁，不要求一次清空（一次改 19 处 = 又一次大范围动刀）。

## 4. 常见任务 SOP

**🐛 报 bug**：告诉我"现象 + 在哪个页面/版本 + 是否必现 + 大概什么时候开始"→ 我按第 3 节流程修。我会先尝试用回归/探针复现，再定位到 src 文件，小步修，跑全绿。
**✨ 加功能**：一句话需求即可 → 我给方案（放哪个模块、是否新组件/新玩法、联动登记点）+ 需要你拍板的点 → 实现 + 全绿。
**🎨 改 UI/文案**：说明改哪里 → 改 src（文案类还要你确认用词）→ 全绿。
**📦 发版本（交付给观众）**：见 `如何构建与验证.md` §5（发版）与 §7（协作与提交）。要点：① **版本号四处同步**（`src/scripts/ui_remote_update.js` 的 `APP_RELEASE_VERSION`、`src/template/25_view_settings.html` 的 `#aboutVersion`、根 `update.json`（versionCode/versionName/apkUrl/releaseUrl/publishedAt/changelog/announcements）、`bottle-android/app/build.gradle.kts` 的 versionCode/versionName）② `python3 tools/build.py` → `python3 tools/promote.py --apply` → `python3 tools/verify.py --fast`（发版前 `--e2e`）③ 网页：提交并推送 `main`，GitHub Pages 自动发布 ④ 安卓：`syncWeb --offline` → `assembleRelease --offline`，在 GitHub 建对应 tag 的 Release 并上传 `bottle-focus-<版本>.apk` ⑤ 照 `如何构建与验证.md` §8 人工清单点一遍。
**♻️ 新 AI 接手**：先读本文件（§0.5 红线索引、§2.9 命令表）+ README.md + `如何构建与验证.md`（改代码→构建→验证→发版→协作/部署）+ `docs/references/ARCHITECTURE.md`（架构总览）+ `docs/AI_SCAFFOLD.md`（新增功能 / 新数据域模板）；数字以 `docs/FACTS.md` 为唯一口径。文档只维护这几份（口径见 README「文档地图与维护口径」），日常改动不必追着改一摞文档。

## 5. 交付门槛（不满足不交付）

- `python3 tools/build.py --lint`：9 槽 / 121 文件一致 + 逐文件 `node --check` 语法 0 错 ✓
- `python3 tools/build.py --check`：src 与 index 逐字节一致 ✓
- **§3.5 自我审查已做**：三问有答案、有实测数字、修 bug 有反证（交付说明里写明）✓
- `python3 tools/verify.py --e2e`：**全段**全绿（lint/build/check/layer/toc/size/ids/unit/catch/promise/**casefix**/e2e/smoke）
  —— **段数以实际输出为准**，本文件不再写死条数（写死过一次就旧了三次）。
  - **e2e / smoke 需真无头浏览器，但"本机有没有"必须先测**（§2.8 第 12 条的**三连自检**）。
    **只有自检确认起不来时**（如 Android PRoot：`/dev/shm` 建不了 + SwANGLE/Vulkan 初始化失败），二者才以**退出码 3 = SKIP**结束；链本身仍判"跑了的都过了"，但会**逐条打印跳过原因**，且汇总行明确标出"未完全验证"、JSON 里 `verified:false`——不当成"已验证"。此时须在真机浏览器目视复核，或换能跑 Chrome 的机器补跑。
    ⚠️ **反面教训**：曾把"PRoot 起不来"当成通用事实、写进本文件当结论 → 后来在**能跑的环境**里也默认跳过 smoke/e2e，`verified:false` 一直挂着，**最大的那张网始终没张开**。**先自检，再决定跳不跳。**
  - **e2e 不加 `--e2e` 时会被标为"未运行"**（以前它连"跳过"都不打印、整段从链里消失，汇总却照样全绿——这是本链最大的信任漏洞）。e2e 是唯一能抓"点击/渲染/状态"类回归的网，别让它缺席。
  - **仅当自检 ③ 返回 3（确认起不来）时**，smoke 才改走真机浏览器桥（见 `tools/smoke_bridge.py`）：
    ```
    sh tools/smoke_via_browser.sh start   # 沙箱起桥；把内置浏览器导航到打印的地址
    sh tools/smoke_via_browser.sh tail    # 看进度
    sh tools/smoke_via_browser.sh stop
    ```
    原理：页面轮询取命令 → 页内 `eval` → POST 回传；`js()` 语义与 CDP 版一致，**断言一行不改**（条数不写死，以运行输出为准，见 §5）。已知限制见 `docs/references/ARCHITECTURE.md` 与 `如何构建与验证.md` §6。
  - **★ 首选：单用例排查不必起桥，内置浏览器直接开本地文件**
    ```
    python3 -m http.server 8812 --directory public   # 模块页必须走 http，file:// 打不开
    browser_use navigate   http://127.0.0.1:8812/index.html?v=<唯一串>
    browser_use execute_js <把用例正文翻成一段 JS 丢进页面跑，自建 check 收集器>
    ```
    同一份 C29 两条路径实测对比：

    | 路径 | 单次耗时 | 依赖 |
    |---|---|---|
    | 桥（`smoke_via_browser.sh` + :8790 + 页面轮询） | 40~90s，且要人工导航 | 起 HTTP 服务 + WebSocket |
    | **minis:// 直开本地文件 + `execute_js`**| **~5s**| 无 |

    - `file://` 会被 WebKit 拦（实测标题变「网页无法打开」），**必须走 `minis://mounts/...`**。
    - **内置浏览器会缓存 minis:// 页面** → 改完产物必须带唯一 query 重载，否则跑的是旧代码。
    - 用例正文在 `tools/run_smoke.py`；翻译时 `js(x)` → 直接写 `x`，`check(c,n)` → 自建收集器。
    - **分工**：全量批量回归用桥（省事、结果落文件）；**单个用例排查/修 bug 用直开**（快一个数量级）。
    - ⚠️ 踩过：反向验证时把 `src/` 退回旧版，**smoke 的 `_guard_stale()` 顺势把 `public/` 从旧 src 重建了**；之后还原 src 却忘了重建产物 → 浏览器跑的是旧代码，误判修复无效。**手工动过 `src/` 之后，任何浏览器验证前先 `python3 tools/build.py --check`。**

### 2.13 直开本机跑用例：`tools/tests/mk_runner.py`

手工「把用例正文抄一段 JS 丢进 execute_js」有两个坑：抄漂（改完源忘了改抄件）、超长断言塞不进单次调用。
`mk_runner.py` 直接把 `run_smoke.py` 里的 `@case`（或 `tools/tests/*.js`）**原样内联**进产物副本：

```
python3 tools/tests/mk_runner.py c31        # 跑 run_smoke.py 的 C31
python3 tools/tests/mk_runner.py -f tools/tests/c32_log_merge.js
# 浏览器直开 tools/tests/_tmp_run.html?v=<唯一串>，读 window.__CASERESULT（JSON 数组）
python3 tools/tests/mk_runner.py --clean    # 用完删掉
```

它替你在页面上做了三件必须做的事，**别在别处再手搓一遍**：

1. **断持久化**：把 `_saveDataImmediate` / `idbWrite` 换成记账桩（`window.__writes`）——
   测试记录**一个字都不会写进用户存档**。
2. **掐跨窗口同步**：`05_journey` 的 `setupCrossTabSync()` 在 `visibilitychange` 时按"记录条数不一致"
   从存档**全量重载** `appData`，会把用例刚注入的假数据冲回真实存档；表现是"断言跑着跑着数据自己变回去了"。
   生成页在**第一个真实 `<script>` 之前**注入一段把 `visibilitychange` 监听吞掉的脚本（`window.__blockedVT` 计数）。
   —— 注意产物头部有大段 HTML 注释，里面的示例代码也含 `<script>` 字样，**必须跳过注释再找**。
3. **探针**：`window.__TL` 每 100ms 记一次记录条数，用来抓"谁在用例跑完后又动了 `appData`"。

⚠️ **同时只开一个页面**。每个页面都是独立的 `appData`，跑完都会往同一份 localStorage 写，
多开一个标签就会互相覆盖——曾因此把测试数据写进真实存档（已清理，教训在此）。
- `python3 tools/w6_size.py`：**无文件 >6000 行**（新增红线门禁，见该文件头部说明）✓
- `python3 tools/run_smoke.py`：全绿、0 JS 异常 ✓（**条数别抄在这里**——用例常有增删，抄进文档必然过期；以运行输出的汇总行为准）
  - **已知失败基线**：`tools/smoke_baseline.json` 记录「历史遗留、已定位归属」的失败项（键 = `用例名 :: 断言`）。
    输出自动分栏：`已知失败 N（与基线一致，不算回归）/ ★新增失败 M`。
    - 改完只想确认「有没有被我改坏」→ 加 `--new-only`（无新增失败即退出 0）。**不必再靠 `git stash` 取基线逐条比对。**
    - 真修好了某条已知失败 → `--update-baseline` 收缩它。
    - ⚠️ 基线 ≠ 跳过失败的开关：**默认退出码依然严格**（有 FAIL 就 1）。往基线里塞新条目 = 自己给自己发假绿，禁止。
- **写用例的两条硬规矩**（都是被假失败咬出来的）：
  1. **禁止硬编码日期**：C32 曾写死 `new Date(2026,9,8,…)`，到了 10-09 跑「今日统计」就假失败。
     一律 `var d=new Date(); d.setHours(h,m,0,0)`。
  2. **禁止「行数 >= N」这类依赖库里真实数据的断言**：C32 的 `.timeline-dur >= 4` 就是——数据干净时只有 3 行。
     断言要按**意图**写（每条顶层日志行都显示时长 + 至少有一条是未合并的单条），不要按当时看到的具体数字写。
- `node tools/tests/unit_pure.js`：**全 PASS / FAIL 0**（当前 1109 条断言，以输出为准）✓
- 无未登记的全局新增 / 无跳过验证就交付
- **必须附「人话版改动说明」**：表格式列出 改了哪个源文件 / 改了什么 / 用户打开能感觉到啥 / 跑过哪些验证——禁止只丢一句"改好了"（用户不看代码，靠这份说明验收）
- **异地协作时交付 = 完整最新项目包**（zip 或整目录，含最新 public/ + src + 被改到的工具），**禁止只回传一两个文件**让用户自己拼

### 5.1 外部代码导入的验收（**必做，不可跳过**）

**背景**：本项目会整包发给外部 AI 优化后再回传。回传包的说明**写得再好也不能采信**——
说明是主张，diff 才是事实。曾发生过"说明只写了自己经手的几件事、实则叠了 47 个提交"的情况。

**验收四步**（缺一不可）：

1. **环境另起**：把回传包解压到**独立目录**，先在其上跑 `tools/verify.py --e2e` + `build.py --check`，
   不与工作副本混在一起验（混在一起就分不清是谁的问题）。
2. **token 级等价校验**：`node tools/verify_silent.js <基线目录> <新目录>`
   —— 把两边源码 token 化、剥注释、再把 `__silent` 注入整段抠掉，逐文件比 token 流。
   机械改造（如空 catch 批量接线、注释清洗）**必须逐 token 完全一致**；
   任何不一致都要**逐条定位并归属到某条已声明的改动**，归不上的就是隐性改动，逐个查清再放行。
3. **主张抽样实证**：说明里声称的安全修复/门禁，**必须实地确认代码存在**（`rg` 找函数名/关键常量），
   不接受"它说加了"。
4. **外联扫描**：`rg` 扫 `fetch(`/`XMLHttpRequest`/`sendBeacon`/`WebSocket`/外域 URL，
   确认没有新增外部回传（本应用应**零外联**，唯一例外是用户自己的网易云音乐外链）。

**合并纪律**：
- **合并前先建备份分支**（`git branch -f backup/pre-import-<日期> HEAD`），内容以回传包为准、
  **`.git` 绝不动**——外部包常按"约定"删掉 `.git` 或含自己的 `.git`，直接覆盖会**断掉历史**。
- 用脚本并入（参考 `/var/minis/workspace/adopt.py`：按相对路径覆盖 + 删除回传包中已不存在的文件，
  跳过 `.git`），**不要**直接 `cp -r` 或解压覆盖。
- 合并后**在工作副本上再跑一次** `verify.py --e2e` —— 在别人包里跑过不等于在你这份上跑过。
- 回退：`git reset --hard backup/pre-import-<日期>`。

## 6. 与用户沟通协议

- 全程中文；先给结论再展开；数字说话（断言数/耗时/文件），不空口"改好了"。
- 用户会打断、语气直：别辩解，直接改。
- 需要用户拍板（产品审美/数据取舍）时给**字母选项**让他选，别替他做产品决定。
- 没做完的事如实写"未完成+原因+下一步"，不假装全绿。

## 7. 省 Token 纪律（2026-10-08 增补 · 硬约束）

**背景**：本项目单日会话实测 **1.03 亿 token / 1,325 次请求**，日均花费 ¥11.79（月 ¥354）。
平台 CSV 与官方定价互相验证（误差 0.07%），成本结构为：

| 项 | token 量占比 | **成本占比** |
|---|---|---|
| 重发已缓存上下文 | 95.3% | 21% |
| **新增内容** | 3.9% | **42%** |
| **生成本轮输出** | 0.9% | **37%** |

**结论：省钱 = 减少「请求数 × 每轮新增量」。**

### 五条硬纪律（改任何代码、跑任何命令前先过一遍）

1. **一轮回复发多个工具调用** —— 每多一次调用 = 一次完整 API 请求 = 上下文重发一遍。
   几条命令之间没有依赖，就**合并成一条**。今天 693 次调用里绝大多数是「一次一条命令」。
2. **改 + 建 + 验写成一个脚本，一次跑完** —— 别拆成「改文件→build→verify→看结果」四轮。
3. **禁整读** —— 不许 `cat` 大文件、不许 `file_read` 整个 `public/assets/app.js`（1.2MB，一次几十万 token）。
   一律 `rg -n '关键字' file | head -30` 定位。
4. **工具单次输出 < 2000 字符** —— 更大就写文件，回复里只说路径和结论。
   断言一律走**一次 `execute_js` 返回 JSON**，不要截图（**图像 token 计入新增内容，全额计费**）。
5. **不复述工具结果** —— 工具输出已在上下文，再讲一遍白花 37% 那档的钱。
6. **全量冒烟不要自己跑** —— 它是唯一吃几万 token 输出的一步。规则：
   - 日常**不要手挑用例**：`sh tools/smoke_via_browser.sh start`（不带参数 = `--affected`，
     自动 core ∪ 本次改动命中模块），通常十几条、十几秒~1min；
   - 想先看它挑了什么、为什么挑：`python3 tools/affected_cases.py`（纯打印，不跑测试，+`--cmd` 给现成命令）；
   - 它判 **FULL** 或本条改动确实跨模块时：**`subagent_task` 交给子代理跑全量**（`--all`），
     要求它「只回 PASS/FAIL 汇总 + 失败项名 + 是否与已知基线相同」，
     几万字符留在子代理上下文里，父会话只收一行结论；
   - 跑完全量再用 `git stash` 取基线比对是**回归判定的标准动作**（见 §5 教训），也交子代理做。
7. **明显变化必须自检审查（用户明确要求）** —— 只要本条改动涉及「状态机 / 持久化快照 / 渲染时机 /
   权限与过期 / 统计口径 / 门禁本身」中的任一，改动落地后**必须**做一次自检审查，二选一：
   - 起 1~2 路子代理只读审查（任务里写明：只读、不改文件、不跑 build，逐条给「位置 + 触发 + 后果 + 修法」）；
   - 或自己对 `git diff` 逐 hunk 走一遍「单向写 / 该重画的没重画 / 字段集不对称 / 枚举不全」四问。
   **子代理给的是线索不是结论**：每条必须自己读码复核（历史上约一半 findings 是读了旧快照或误报），
   复核后再修，并在提交信息里写明「根因 + 驳回项」。
   **注意**：审查产出应写进 `docs/` 或对话结论里，别每次重发大段报告。

### 目标
每条用户消息的请求数：**现状约 20 次 → 目标 3~5 次**。
复查方式：DeepSeek 平台 CSV（`/api/v0/usage/export?month=10&year=2026`），基线 2026-10-08 = 请求 1,260 / 未命中 3.11M / 输出 0.65M / ¥9.79。

### 不做的事（已确认）
- 不降 `contextLimitTokens`（128000 保持）—— 降了聊几次就压缩，丢细节更糟
- 不关思考等级（保持 `low`）
- 不靠"换会话"省钱 —— 实测恒为 0%（锯齿模型）
- 不压记忆日志 —— 在地板里占 ~5K，影响 <5%

**完整报告**：`/var/minis/workspace/token_report_2026-10-08.md`
**执行方案**：`/var/minis/workspace/plan_token_2026-10-08.md`
