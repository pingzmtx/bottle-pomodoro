# 瓶子专注 · Android 宿主（历史快照目录）

> ⚠️ **本目录 `android/` 是早期 0.2.5 的静态快照**（versionCode 11、23 个 Kotlin 文件、`assets/web` 21 个文件），只作历史参考与结构对照，**不是当前发布工程**。
>
> **当前在维护、用来出包的是 1.x 工程**：工作副本 `/workspace/bottle-android`（versionCode 143 / `2026.12.23.1`，`app/src/main/java` 下 64 个 `.kt`，`assets/web` 35 个文件）。它不在本仓库内；网页产物从本仓库的 `public/` 同步过去（见下方「同步网页产物」）。

原生壳的定位没有变：把 `public/index.html` 这个页面原样装进 Android App，**界面一像素不改**。计时逻辑、数据、界面全在网页里，原生不复制任何一份账本。原生只做四件事：**承载网页**、**补回 WebView 缺失的能力**、**用系统闹钟保证到点会响**、**把计时搬到通知栏 / 悬浮小窗 / 应用锁**。

---

## 目录（本快照）

```
android/
├── app/
│   ├── build.gradle.kts        构建配置 + syncWeb / verifyWebAssets 任务
│   └── src/main/
│       ├── AndroidManifest.xml 7 条权限（无 INTERNET）+ 无障碍服务 + 前台服务
│       ├── assets/web/         网页产物快照（21 个文件，随 APK 打进）
│       ├── java/im/bottle/focus/
│       │   ├── MainActivity.kt       入口、生命周期、返回键、权限门队列
│       │   ├── WebAppHost.kt         WebView 配置、origin 拦截、桥与 shim 安装
│       │   ├── Bridge.kt             JS ⇄ 原生 命令分发（全部只读或纯动作）
│       │   ├── Shim.kt               注入网页的 JS（Notification / WakeLock / 返回键 / 导出 / 设置入口）
│       │   ├── FileExchange.kt       导入（系统文件选择器）与导出（分块落盘）
│       │   ├── TimerWatch.kt         读 timerState，排 / 撤系统闹钟，驱动通知与小窗
│       │   ├── ArmRules.kt           排闹钟的纯规则层（可离线跑表）
│       │   ├── SessionKey.kt         「这一场」的粘性标识（暂停继续不换场）
│       │   ├── Notifications.kt      倒计时 / 正计时通知、到点提醒、通知 action
│       │   ├── TimerService.kt       前台服务：只为让进程不进 freezer，零计时逻辑
│       │   ├── FloatingBubble.kt     桌面悬浮小窗（Chronometer + 任务名）
│       │   ├── GuardService.kt       无障碍服务：识别前台应用，命中黑名单就拦
│       │   ├── GuardOverlay.kt       拦截遮罩（全屏，三条出口）
│       │   ├── Guard.kt              应用锁的 I/O 适配（白名单、镜像、残留修复）
│       │   ├── GuardRules.kt         应用锁的纯判定层（可离线跑表）
│       │   ├── LockGuard.kt          屏幕固定「深度锁机」与出口
│       │   ├── AppSettingsActivity.kt 原生设置页
│       │   ├── GuardAppsActivity.kt   应用多选页（搜索 + 已选优先）
│       │   ├── SettingsUi.kt          设置页行工厂（纯 framework View）
│       │   ├── HostActionReceiver.kt  通知按钮的接收器
│       │   ├── AlarmReceiver.kt       闹钟到点
│       │   ├── BootReceiver.kt        开机 / 授权变更后恢复
│       │   ├── App.kt                 Application：建渠道、清拦截残留
│       │   └── State.kt               常量与持久化
│       └── res/                图标、主题（含 values-night）、布局、无障碍配置、快捷方式
├── verify.sh                   一致性检查（静态 + 产物 + 跑表）
├── app/tools/                  离线验证脚本（真页面注入、规则跑表、会话键真值表）
└── README.md
```

1.x 工程在此基础上新增了训练系统、档案系统、远程更新（`update.json` 拉取 + APK 下载安装）等宿主能力，文件数从 23 增至 64；网页侧功能仍在 `src/`，宿主只跟着补能力。

---

## 构建本快照（仅参考）

**依赖**：JDK 17+、Android SDK platform 34 / build-tools 34.0.0、**Gradle 8.9**（AGP 8.7.3 不接受 Gradle 9）。

先让 Gradle 找到 SDK：在 `android/local.properties` 写 `sdk.dir=/你的/Android/sdk`，或设环境变量 `ANDROID_HOME`。

```bash
# 1) 生成网页产物（在仓库根，产出 public/）
python3 tools/build.py

# 2) 同步进 App
cd android
gradle :app:syncWeb

# 3) 打包
gradle :app:assembleRelease
# → app/build/outputs/apk/release/app-release.apk
```

`preBuild` 会自动跑 `verifyWebAssets`：`assets/web` 与 `public/` 逐字节比对，**不一致直接构建失败**，避免"拷漏一个文件 → 白屏"。

---

## 同步网页产物到 1.x 工程（实际发版用）

```bash
# 仓库根：构建 → 落根目录发布层
cd /workspace/gh-repo
python3 tools/build.py
python3 tools/promote.py --apply

# 把 public/ 整份 cp 到 1.x 工程的网页源目录
rsync -a --delete public/ /workspace/web-src/public/

# 1.x 工程打包（两次分开跑；必须用 /opt/gradle-8.9/bin/gradle）
cd /workspace/bottle-android
/opt/gradle-8.9/bin/gradle :app:syncWeb --offline
/opt/gradle-8.9/bin/gradle :app:assembleRelease --offline
```

APK 校验（包名、版本号、签名）：

```bash
/opt/android-sdk/build-tools/34.0.0/aapt2 dump badging <apk> | head -3
/opt/android-sdk/build-tools/34.0.0/apksigner verify --print-certs <apk> | head -3
```

版本号改动点在 `bottle-android/app/build.gradle.kts` 的 `versionCode` / `versionName`，必须与网页侧、`update.json` 四处同步（见 `如何构建与验证.md` §5）。

---

## 三条不能动的约束

1. **origin 必须永远是 `https://appassets.androidplatform.net/`**
   WebView 的 localStorage / IndexedDB 按 origin 隔离。换 origin = 用户全部数据消失。`State.kt` 里一个常量派生到 AssetLoader、桥的 `allowedOriginRules`、shim 注入域，三处不允许出现字面量。

2. **桥不能写网页状态**
   `Bridge.kt` 的命令全部只读（`timer.report`）或纯动作（通知、常亮、文件、开设置页）。没有任何一条能写 `timerState` / `localStorage`。导入走的是网页自己的 `validateBackup → applyBackupData`，原生一个字节都不碰数据。

3. **0.2.5 快照不声明 INTERNET 权限**（网页资源全部 `WebViewAssetLoader` 本地拦截，拦截漏了会立刻 `ERR_ACCESS_DENIED`，故障可见而不是静默白屏）。
   ⚠️ **1.x 已变化**：0.5.0 起因白噪音在线取音频声明了 `INTERNET`（只做 GET，无账号、无上报），另加 `PACKAGE_USAGE_STATS`（无障碍被关后的备用检测）与 `READ/WRITE_CALENDAR`（单向写入系统日程，不读回）。以 `/workspace/bottle-android/app/src/main/AndroidManifest.xml` 实际声明为准。

---

## 能力一览（0.2.5 快照时代）

| 能力 | 实现 |
|---|---|
| 到点响铃 + 震动 | `AlarmManager.setAlarmClock`，锁屏 / 杀进程后仍准点；不可用时降级 `setAndAllowWhileIdle` |
| 通知栏倒计时 | `setUsesChronometer(true)` + `setChronometerCountDown(true)`，秒数由 SystemUI 自己走 |
| 通知栏正计时 | 同上但 `setChronometerCountDown(false)`，`setWhen(startTime)` |
| 后台保活 | `TimerService`（前台服务）持有常驻通知，让进程不进 cached-freezer |
| 悬浮小窗 | `TYPE_APPLICATION_OVERLAY` + 系统 `Chronometer`；显示当前任务名 + 剩余时间；可拖动、吸附、点击回 App、长按隐藏 |
| 应用锁 | `AccessibilityService` 监听前台包名 → 命中黑名单盖全屏遮罩并回桌面；只判包名、`canRetrieveWindowContent=false` |
| 深度锁机（可选） | `startLockTask()` 屏幕固定；默认关 |
| 原生设置页 | 桌面长按图标 →「应用设置」；含应用锁总开关 / 应用多选 / 小窗 / 通知 action / 关于 |
| 返回键 | 拦截后走网页语义阶梯（关弹窗 → 回上一页 → 2 秒内再按才退） |
| 导入 / 导出 | 导入走 SAF，导出分块落盘；CSV 保留 UTF-8 BOM |
| 屏幕常亮 | `screen.wake` → `keepScreenOn`，不申请 `WAKE_LOCK` |
| 后台恢复 | 进程被杀后重开，网页按 `endAt` 自愈；原生按粘性会话键恢复通知 / 小窗 / 锁机状态 |

## 已知限制

- **debug 证书签名**：自用可装，上架需换正式签名；换签名必须先卸载，本地数据会清空（先导出备份）。
- **应用锁需要无障碍权限**：国产 ROM 入口路径不同，服务被系统静默关闭后回 App 会提示一次。
- **白噪音仍可能被掐**：`TimerService` 保的是计时与上报，不是音频流。要锁屏持续播放需 `mediaPlayback` 类型的前台服务。
- **网页升级不自动生效**：网页改了要重新跑 `build.py` + `syncWeb` + 重新打包（或走远程更新发版，见 `如何构建与验证.md` §5）。

## 调试

```bash
adb logcat -s BottleWatch BottleAlarm BottleBridge BottleFile BottleBubble BottleLock BottleGuard BottleApp
```

debug 包支持 `chrome://inspect`（`BuildConfig.DEBUG` 下开启 `setWebContentsDebuggingEnabled`）。

## 版本

- **本目录快照**：`0.2.5` / versionCode 11（23 个 `.kt`，`assets/web` 21 文件），包名 `im.bottle.focus`，minSdk 26，targetSdk 34。
- **当前发布工程（1.x，`/workspace/bottle-android`）**：`2026.12.23.1` / versionCode 143（64 个 `.kt`，`assets/web` 35 文件）。
- 权限（0.2.5 快照）：7 条——通知、震动、精确闹钟、开机、悬浮窗、前台服务、前台服务(specialUse)；**没有 INTERNET**，没有存储权限，没有无障碍的 `uses-permission`（无障碍是 `<service>` 声明）。1.x 权限清单以 1.x 工程 Manifest 为准。
