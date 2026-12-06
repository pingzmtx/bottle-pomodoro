// @layer: L1
/* ===== 耦合契约（只读注释，不改运行逻辑）=====
 * 音效与动效层：对外 = playSound / sfxPreload / updateSfxVolume / showFocusQuote / popEl / shakeEl / fxVal / fxNumPop / fxVibrate。
 * 被依赖多（01c 计时、01d 结算、01e 各处、01f 沉浸）：全部**顶层函数声明**，跨 script 全局可见。
 * 红线：这些名字是全局契约，改名会让所有调用点一起失效；
 *       本文件必须排在 engine_ui.js **之后**加载（见 src/manifest.json 的槽 1 files）。 */
/* ==================== 模块: 04eH-ui-fx.js | 职责: 音效与动效（声音文件 + DOM 特效） | 分组: ui ==================== */

/* ============================================================
 * 【模块说明】本文件说明供「番茄钟合成器」识别展示，改功能时请同步更新
 * 文件名：04eH-ui-fx.js（源文件 ui_fx.js）
 * 分组：ui
 * 职责：音效（播放 sfx/*.wav 打包音频，**不含任何合成器**）+ 焦点语录 + 轻量 DOM 动效
 *   ｜症状：没声音 · 音效卡住 · 焦点语录不出来
 *   · 只搬「顶层函数声明 + 它们的私有常量」，**不搬任何顶层立即执行语句** ——
 *     因此跨 script 的加载顺序只影响「谁先定义」，不影响「谁能看见谁」。
 *   · 搬迁做过自动化安全检查：段内引用的标识符**全部自包含**，没有一处依赖
 *     01e 里未随之搬走的顶层变量（漏搬会以 TDZ/undefined 的形式在运行时炸）。
 *   · 回退方式：把本文件内容粘回 01e、并删掉 manifest 里的这一行即可。
 * 函数索引（TOC）：_sfxWarn/_sfxAudio/sfxPreload/ensureSfxResumed/_sfxPlay/playSound/showFocusQuote/popEl/shakeEl/updateSfxVolume/fxNumPop/fxVibrate（+1 更多）
 * ============================================================ */

/* =====   UI/动效/声音层（原创实现，未抄袭任何具体音色/动画/插画/文案） ===== */
/* ===== 音效：播放打包好的 wav 文件，不再用 WebAudio 合成 =====
 * 0.6.36 用户原话：「彻底移除，在APP端移除那个合成音……全部换成开源的那些音频」。
 * 于是本来在这里的 `createOscillator()` 合成器**整段删掉**了（不是留着不用、也不是
 * 加个开关默认关）—— 12 个 tone 各自对应 sfx/ 下一个 wav，源文件见 web-src/sfx/，
 * 构建时原样拷到产物根 sfx/ 并进 SW 预缓存（tools/build.py）。
 *
 * 为什么换掉合成音（不是口味问题）：
 *   · 合成音依赖 AudioContext：需要用户手势解锁、切后台会被挂起、部分安卓 WebView
 *     干脆不出声 —— 用户听到的就是「这个 App 没有声音」；
 *   · 打包 wav 走 HTMLAudioElement，与「用户自定义上传的音色」是同一条链路
 *     （enh571 的 _playCustom 先试自定义，失败再落到这里），行为一致、可预测。
 *
 * 三条不变的口径：
 *   ① 静音总闸 appData.settings.sound / 开关 sfxEnabled === false —— 一律最先判；
 *   ② 音量只读 appData.settings.sfxVolume，NaN 兜底 0.55，clamp 到 [0,1]；
 *   ③ 冷却只拦高频轻音（tap / nearEnd），关键反馈（start/finish/reward/…）不被吞。
 * 一条新增的口径：
 *   ④ 文件缺失/被浏览器拒绝一律**静默**（不进 __errRep、不弹 toast），console.warn 只一次；
 *      少一个 wav 绝不能让整条播放链路抛异常（否则 finish 时刻的结算逻辑会被带崩）。
 */
let _sfxLastPlay = 0;
const SFX_COOLDOWN_MS = 60;
/* 别名：调用方历史遗留的三种名字，统一映射到已有音色 */
const SFX_ALIAS = { focusEnd: 'finish', breakEnd: 'reward' }; /* nearEnd 不再借用 tap：它有专属音色 */
/* 关键反馈：不进冷却，避免同一瞬间连发时被前一个音吞掉
   （番茄结束时会同时触发 finish / completeFull / reward） */
const SFX_IMPORTANT = {
  start: 1,
  finish: 1,
  reward: 1,
  error: 1,
  microStart: 1,
  microEnd: 1,
  breakStart: 1,
  taskDone: 1,
  habitDone: 1,
  completeFull: 1,
  nearEnd: 1
};
/* tone → wav 文件名。**逐一列全**（不用 tone + '.wav' 硬拼）：
   这份表就是"内置音色有哪些"的唯一定义，漏一个 tone 时静态检查能直接看出来。
   文件位于产物根 sfx/ 下（源：web-src/sfx/）。 */
const SFX_FILES = {
  start: 'start.wav',
  finish: 'finish.wav',
  reward: 'reward.wav',
  breakStart: 'breakStart.wav',
  nearEnd: 'nearEnd.wav',
  microStart: 'microStart.wav',
  microEnd: 'microEnd.wav',
  taskDone: 'taskDone.wav',
  habitDone: 'habitDone.wav',
  completeFull: 'completeFull.wav',
  error: 'error.wav',
  tap: 'tap.wav'
};
/* 相对路径：站点入口是 "./"，产物根下有 sfx/ —— 与 icons/ fonts/ 同级。 */
const SFX_BASE = 'sfx/';
/* tone → <audio>（复用同一个元素：每次 new Audio 会让快速连发时叠出一堆解码器） */
let _sfxPool = {};
let _sfxPreloaded = false;
let _sfxWarned = false;
/* 单个 tone 的失败只记一次，避免 1 秒 1 次的滴答把控制台刷满 */
let _sfxBadTone = {};

/* 静默告警：整个音效层只允许 warn 一次（用户看不到，排错时能看到）。 */
function _sfxWarn(msg) {
  if (_sfxWarned) return;
  _sfxWarned = true;
  try { console.warn('[sfx] ' + msg); } catch (e) { if (window.__silent) window.__silent(e, '01e:_sfxWarn'); }
}
/* 取（并按需创建）某个 tone 的 audio 元素。失败返回 null —— 调用方一律静默。 */
function _sfxAudio(tone) {
  if (!tone) return null;
  const hit = _sfxPool[tone];
  if (hit) return hit;
  if (_sfxBadTone[tone]) return null;
  try {
    if (typeof Audio !== 'function') { _sfxWarn('当前环境没有 Audio'); return null; }
    const a = new Audio();
    a.preload = 'auto';
    a.src = SFX_BASE + (SFX_FILES[tone] || (tone + '.wav'));
    /* 加载/解码失败：标记这个 tone 不再重试，整层只 warn 一次（静默兜底）。 */
    a.addEventListener('error', function () {
      _sfxBadTone[tone] = 1;
      _sfxWarn('音频加载失败：' + SFX_BASE + (SFX_FILES[tone] || (tone + '.wav')));
    });
    _sfxPool[tone] = a;
    return a;
  } catch (e) {
    _sfxBadTone[tone] = 1;
    _sfxWarn('音频初始化失败：' + tone);
    return null;
  }
}
/* 预热：把 12 个 wav 一次性 load() 进 HTTP 缓存 & 解码队列。
 * ★ 只在**首次用户手势之后**（playSound 或 ensureSfxResumed）调用，绝不在页面加载时跑：
 *   首页并发拉 12 个音频会跟字体/脚本抢带宽，首个按钮点下去反而更慢。 */
function sfxPreload() {
  if (_sfxPreloaded) return;
  _sfxPreloaded = true;
  for (const tone in SFX_FILES) {
    if (!Object.prototype.hasOwnProperty.call(SFX_FILES, tone)) continue;
    const a = _sfxAudio(tone);
    if (!a) continue;
    try { a.load(); } catch (e) { if (window.__silent) window.__silent(e, '01e:sfxPreload'); }
  }
}
/* 首次用户手势解锁（engine_init 的 pointerdown 回调，once）：
 * 现在没有 AudioContext 要 resume 了，这个入口只负责"趁手势把音效预热上"。
 * 名字保留 —— 它是对外契约（engine_init 与 e2e 都按这个名字找）。 */
function ensureSfxResumed() {
  sfxPreload();
}
/* 真正发声：音量/静音已在 playSound 里判过。任何失败都不抛。 */
function _sfxPlay(tone, vol) {
  const a = _sfxAudio(tone);
  if (!a) return;
  try {
    a.volume = vol;
    try { a.currentTime = 0; } catch (e) { if (window.__silent) window.__silent(e, '01e:_sfxPlay'); }
    const p = a.play();
    /* 自动播放策略拒绝（首次手势前/静音策略）→ 静默。用户听不到，但不该有报错。 */
    if (p && typeof p.catch === 'function') {
      p.catch(function () { _sfxWarn('播放被拒绝：' + tone); });
    }
  } catch (e) {
    _sfxWarn('播放失败：' + tone);
  }
}
function playSound(type) {
  if (!appData || !appData.settings) return;
  if (appData.settings.sound) return; /* v5.7.6 全局静音：一键全静（含提示音/滴答/语音） */
  if (appData.settings.sfxEnabled === false) return;
  /* 先归一化别名，冷却/分支都以 _t 为准 */
  const _t = typeof SFX_ALIAS === 'object' && SFX_ALIAS && SFX_ALIAS[type] ? SFX_ALIAS[type] : type;
  const now = Date.now();
  /* 冷却只拦高频轻音（点击音 / 临近结束提示）；开始·完成·休息·打卡·扭蛋等关键反馈不受冷却吞掉 */
  if (!SFX_IMPORTANT[_t] && now - _sfxLastPlay < SFX_COOLDOWN_MS) return;
  _sfxLastPlay = now;
  let vol = Number(appData.settings.sfxVolume);
  if (!isFinite(vol)) vol = 0.55; /* 音量被写成 NaN 会让整条链路抛错被 catch 吞掉 => 全部静默，这里兜底。
                                     0.55 = 新用户默认音量（2026-11：用户反馈 0.3 下「微休息听不见」）；
                                     与 engine_data 的 DEFAULT_SETTINGS.sfxVolume、原生 Bridge/Sfx 兜底同值。 */
  vol = Math.max(0, Math.min(1, vol));
  if (vol <= 0) return;
  if (!SFX_FILES[_t]) return; /* 未知 tone：静默（历史遗留调用不该发出莫名其妙的音） */
  /* 第一次播放顺手把全部音效预热上：这一次可能略有延迟，之后全是内存里的解码缓存。
     不 await、不阻塞本次播放 —— 顺序上先预热再播，第 2 次起就是瞬时。 */
  sfxPreload();
  _sfxPlay(_t, vol);
}
/* 计时器引言：简短中文，随机抽取 */
const FOCUS_QUOTES_START = [
  '🍅 此刻，你在这里。',
  '深呼吸。开始就好。',
  '专注是给自己最好的礼物。',
  '时间会奖励坐下来的人。',
  '放下手机，世界是你的。',
  '你不需要更多时间，只需要这一段。',
  '这一颗番茄，只属于眼前的事。',
  '一个开始，就赢了一半。',
  '静下来，慢就是快。',
  '慢慢来，比较快。'
];
const FOCUS_QUOTES_FINISH = [
  '🎉 你做到了。',
  '又一颗番茄落地。',
  '这一段专注，是你的。',
  '好状态会越滚越大。',
  '继续，节奏已经在了。',
  '身体的疲惫会过去，今天的成果留下了。',
  '你又一次选择了认真。',
  '给明天的自己留个好开头。'
];
function showFocusQuote(kind) {
  const arr = kind === 'finish' ? FOCUS_QUOTES_FINISH : FOCUS_QUOTES_START;
  const text = arr[Math.floor(Math.random() * arr.length)];
  const el = document.createElement('div');
  el.className = 'focus-quote';
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(function () {
    if (el.parentNode) el.parentNode.removeChild(el);
  }, 3800);
}
function popEl(el) {
  if (!el) return;
  el.classList.remove('btn-pop');
  void el.offsetWidth;
  el.classList.add('btn-pop');
  setTimeout(function () {
    el.classList.remove('btn-pop');
  }, 460);
}
function shakeEl(el) {
  if (!el) return;
  el.classList.remove('toast-shake');
  void el.offsetWidth;
  el.classList.add('toast-shake');
  setTimeout(function () {
    el.classList.remove('toast-shake');
  }, 460);
}
/* 音效音量滑条：实时更新 + 即时试音 */
/* ★ 2026-10-23：_lastSfxVol 原来靠隐式全局（单文件非严格模式能跑），切 ES 模块后
   模块是严格模式，`_lastSfxVol = vol` 直接抛 ReferenceError，一拖滑条就报错。
   改成模块内变量。检查工具：tools/check_implicit_globals.js（已接入 verify）。 */
let _lastSfxVol = null;
function updateSfxVolume(v) {
  const vol = parseFloat(v);
  if (!isFinite(vol)) return;
  appData.settings.sfxVolume = vol;
  const _lb = document.getElementById('sfxVolLabel');
  if (_lb) _lb.textContent = Math.round(vol * 100) + '%';
  /* undefined → 首帧用默认 0.8，避免一打开设置页就试响 */
  if (_lastSfxVol === null) _lastSfxVol = (vol > 0 ? vol : 0.8);
  /* 拖动时试播一下（不重复：仅当值变化超过 0.05） */
  if (Math.abs(vol - _lastSfxVol) >= 0.05 && vol > 0) {
    _lastSfxVol = vol;
    setTimeout(function () {
      playSound('tap');
    }, 10);
  }
}

function fxNumPop(el) {
  /* 数字跳动：给数值元素触发一次"放大-回落"（播放完自动移除 class，防 display 残留） */
  if (!el) return;
  el.classList.remove('fx-pop');
  void el.offsetWidth;
  el.classList.add('fx-pop');
  if (!el.__fxEv) {
    el.__fxEv = true;
    el.addEventListener('animationend', function (ev) {
      if (ev && ev.animationName === 'fx-pop') el.classList.remove('fx-pop');
    });
  }
}
function fxVibrate(ms) {
  /* 触感反馈：仅安卓 Chrome/部分 WebView 支持短暂震动；iOS 自动忽略；失败静默。 */
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms || 30);
    }
  } catch (e) { if (window.__silent) window.__silent(e, '01e:fxVibrate'); }
}
function fxVal(el, v, pre, suf) {
  /* 数字助手：只在数值真正变化时写值并弹一下（防每帧重渲染误弹）；
     元素当前不可见（display:none 视图）时只记值不弹，避免动画残留/切页后补闪。
     pre/suf 为可选前后缀（如 '今日 ' 与 ' 🍅'）。纯展示，不碰数据。 */
  if (!el) return;
  const key = el.getAttribute('data-fx');
  const cur = String(v);
  const t = (pre || '') + cur + (suf || '');
  const visible = !!(el.offsetWidth || el.offsetHeight || (el.getClientRects && el.getClientRects().length));
  if (key === cur) {
    if (el.textContent !== t) el.textContent = t;
    return;
  }
  el.setAttribute('data-fx', cur);
  el.textContent = t;
  if (visible) fxNumPop(el);
}
