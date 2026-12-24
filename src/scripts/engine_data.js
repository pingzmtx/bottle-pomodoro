// @layer: L1
/* ===== 耦合契约 E3（只读注释，不改运行逻辑）=====
 * 数据层：被依赖≈226。对外=数据默认/读写/备份/迁移/日期工具。
 * 红线：新增 appData 字段必须同步补默认值并登记《AI交接作战手册》§3.4；
 * 勿在业务模块里直接改 key 结构绕过本层默认/迁移。 */
/* ==================== 模块: 01-data.js | 职责: 数据层——存储键、默认设置、数据结构、保存/读取、备份 | 分组: data ==================== */

/* ============================================================
 * 【模块说明】本文件说明供「番茄钟合成器」识别展示，改功能时请同步更新
 * 文件名：01-data.js
 * 分组：data
 * 职责：数据层——存储键、默认设置、数据结构、保存/读取、备份 ｜症状：设置保存不了 · 数据读回来是空的
 * 功能：
 *   - 存储键与默认设置：STORAGE_KEY、defaultSettings、WEEKLY_BADGES/RANK_TIERS 常量
 *   - 数据结构工厂：createDefaultAppData、全局状态 appData / timerState
 *   - 数据读写：IndexedDB + localStorage 双写，loadData / saveData / saveDataNow
 *   - 备份与恢复：导出/导入/自动备份/恢复/清空数据
 *   - 数据健康：数值防御 sanitizeNumericSettings、sanitizeTreeData、runDataHealthCheck
 *   - 沉浸式专注：immersiveFocus 冒险存档字段与老数据兼容（剧本库/随机剧本已迁移至 06-immersive.js）
 *   - 白帽优化：极简模式/难度档位（档位=时长：简单10/中等25/沉浸式50/大师90分钟）/休息仪式/人机排行榜 的数据字段、词库池与 BOT 玩家配置
 * 函数索引（TOC）：__set__saveCtx/_dataScale/healAppArrays/bioListRef/sanitizeNumericSettings/volumeBonusShould/createDefaultAppData
 * ============================================================ */

const STORAGE_KEY = 'tomato_focus_v3'; const DIARY_TAG_DEFAULTS = ['#专注', '#日常', '#学习', '#运动', '#小确幸']; /* 日记标签库初始候选（日记页「＋ 标签」可管理） */
/* 备份文件格式版本：数据结构变更时 +1，导入时兼容旧版本 */
const DATA_VERSION = '4.0';
/* ===== 导出结构 schema 版本（独立于数据版本号）
 * exportData 每次写当前 EXPORT_SCHEMA_VERSION；导入方校验：
 * 更高 schema = 更新版本导出（字段结构可能不兼容）→ 拒绝并提示先升级（防静默错位）；
 * 缺失或更小 = 旧格式 → 走字段级兜底 + warns（既有兼容策略）。 */
const EXPORT_SCHEMA_VERSION = 1;
/* 自动备份：导入/清空数据前，把当前数据自动存一份，可随时恢复 */
const AUTO_BACKUP_KEY = STORAGE_KEY + '_auto_backup';
/* ===== 写入戳（守卫 3 用）：记录"最后一次写盘属于哪个窗口、什么时间" =====
   与主数据分开存，体积只有几十字节，可以每次写盘顺手更新、每次写盘前顺手读。 */
const WRITE_STAMP_KEY = STORAGE_KEY + '_stamp';
/* 本窗口的身份：每次页面载入换一个（同一个 html 开两个窗口 = 两个身份） */
const _INSTANCE_ID = 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
/* 本窗口"知道的"存储版本时间戳：载入时取读到的 t，每次成功写盘后更新成自己写下的 t */
let _lastWriteT = -1;
/* 读到"别人写过更新的数据"只提示一次 */
let _staleWarned = false;
/* 「另一个窗口写过盘」触发的重载是否已挂起（等页面回到可见再刷，见 _guardStaleWrite） */
let _staleReloadPending = false;
/* 用例用：直接读写"本窗口已知的存储时间戳"（`let` 不在 window 上，用例够不着） */
window.__staleHooks = {
  get t() { return _lastWriteT; },
  set t(v) { _lastWriteT = v; },
  get id() { return _INSTANCE_ID; }
};
/* 清除数据流程标志：清除期间禁止任何保存写回，防止旧数据被防抖定时器重新写入导致清除"失效" */
let _dataClearing = false;
/* 本次写盘的来源上下文：只有 'sync'（P2P 会话的提交点）会放行「守卫 2 的同步删除例外」。
   ★ 只允许 sync.js / sync_p2p.js 置位，UI 路径永不设它 —— 否则用户的一次误清空
     就能拿到那条例外，把全部数据写成空。 */
let _saveCtx = null;
/* 写 `_saveCtx` 的唯一入口（只给同步侧用）。
   ★ 为什么不能直接赋值：构建产物是 **ES 模块**，跨文件引用走 import，而 import 绑定
     只读 —— 在 sync.js / sync_p2p.js 里写 `_saveCtx = 'sync'` 会在运行时抛
     「Assignment to constant variable」（tools/check_implicit_globals.js 会拦）。
     所以置位/复位一律走这个函数；读仍然是直接读（读只读绑定完全合法）。
   ★ 返回值给调用方顺手取旧值：`var prev = __set__saveCtx('sync')`。 */
function __set__saveCtx(v) {
  var prev = _saveCtx;
  _saveCtx = v;
  return prev;
}
/* ★ 数据是否已从存储读回来。
   页面刚打开时 appData 还是 createDefaultAppData() 的空壳，而 loadData() 是异步的。
   若在这个窗口内触发 saveDataNow()（beforeunload / pagehide / freeze 都会，
   手机上切 app、锁屏、内存回收更是高频），就把空壳写进了存储 ——
   随后 loadData 读到的正是这份空数据，用户看到「全部数据没了」。
   实测复现：抢在 loadData 完成前调 saveDataNow()，存储里 todos/records 双双归零。 */
let _dataLoaded = false;
/* 上一份「非空」数据的规模（关键数组条目数之和），用于空写守卫 */
let _lastNonEmptyScale = 0;
/* 用户内容容器的条目总数：用来判断「这次要写的是不是一份空数据」。
   ★ 这里只能列**用户自己产生的内容**，不能把 settings / tree / rankSystem 这类
   结构对象算进来 —— 那些随时都非空，守卫就永远不触发、等于没有。
   反过来，漏列一类容器同样致命：用户只剩这一类数据时 scale 会被算成 0，
   空写守卫把正常保存拦成「检测到数据被清空」。wishes（愿望清单）就漏过：
   全删光只剩愿望时，愿望保存不进去。新增内容容器时**必须同步这张表**。 */
function _dataScale(d) {
  if (!d || typeof d !== 'object') return 0;
  let n = 0;
  const arrs = [
    'todos', 'records', 'memos', 'selfRewards', 'biographies',
    'lifeGoals', 'lifePhases', 'weekFocus', 'reviews', 'wishes',
    'habits', 'countdowns', 'unlockedAchievements'
  ];
  for (let i = 0; i < arrs.length; i++) {
    const v = d[arrs[i]];
    if (Array.isArray(v)) n += v.length;
  }
  const maps = ['diaries', 'habitLogs', 'reviewStages', 'todoDoneLog', 'todoSchedLog'];
  for (let j = 0; j < maps.length; j++) {
    const v = d[maps[j]];
    if (v && typeof v === 'object' && !Array.isArray(v)) n += Object.keys(v).length;
  }
  /* mustDos 是 { 日期: [条目] }，按内层条目数算 —— 按外层键数会把某天全删光
     留下的空数组也当成内容，虚高到守卫失灵。 */
  if (d.mustDos && typeof d.mustDos === 'object') {
    Object.keys(d.mustDos).forEach(function (k) {
      const v = d.mustDos[k];
      if (Array.isArray(v)) n += v.length;
    });
  }
  return n;
}
/* 内容型数组的「形状修复」：加载 / 导入两个入口各过一遍，**只改形状，不删条目**。
   为什么必须有：读取端到处写 `appData.biographies || []`，而对象是 truthy ——
   兜底不生效，紧接着 `.map` / `.includes` / `.length` 就炸。
   用户 2026-11-29 报的「点日记整页空白」就是这个：renderBioSection 里 list.map
   TypeError。根在 0.6.18 及更早的同步层把数组摊平成 {"0":…,"1":…}
   （sync.js 0.6.19 才修好合并逻辑），但**摊平后的老数据已经落盘**，
   加载期的 `if (!x)` 判不出对象，于是永远修不回来。
   修过会记一笔 window.__shapeRepair + console.warn，错误报告 meta.shape 里能查到。 */
function healAppArrays(app) {
  if (!app || typeof app !== 'object') return [];
  const fields = ['todos', 'records', 'memos', 'selfRewards', 'biographies', 'wishes',
    'lifeGoals', 'lifePhases', 'weekFocus', 'reviews', 'habits', 'countdowns', 'habitCats',
    'unlockedAchievements', 'pendingAchRewards', 'usedTags', 'diaryTags', 'lifeGoalOrder'];
  const fixed = [];
  for (let i = 0; i < fields.length; i++) {
    const k = fields[i];
    let v = app[k];
    if (Array.isArray(v)) continue;
    /* 备份被二次 JSON 编码成 "[{…}]" 的老档：先还原一层再归形状。
       JSON.parse 只许出现在这里（pure_core 是零依赖纯函数层，解析属于数据层的事）。 */
    let tag = typeof v;
    if (typeof v === 'string') {
      const s = v.trim();
      tag = '字符串';
      v = s ? (function () { try { return JSON.parse(s); } catch (e) { return null; } })() : null;
    }
    const arr = asArray(v);
    app[k] = arr;
    /* 缺字段（undefined/null/空串）是正常的老存档，不算修复，只补空数组 */
    if (v === undefined || v === null || v === '') continue;
    fixed.push(k + '(' + (tag === 'object' ? Object.keys(v).length + '键' : tag) + '→' + arr.length + '条)');
  }
  if (fixed.length) {
    try {
      window.__shapeRepair = (window.__shapeRepair || []).concat([{ at: new Date().toISOString(), fixed: fixed }]);
      console.warn('[shape] 数组字段形状修复：' + fixed.join(' '));
    } catch (e) { if (window.__silent) window.__silent(e, '01b:healAppArrays'); }
  }
  return fixed;
}
/* 传记列表的**唯一读写入口**：形状坏了就地修好（对象→数组，条目一条不丢），
   再返回同一个引用 —— 调用方可以放心 `.unshift/.filter/.map`。
   为什么不让各 UI 自己写 `appData.biographies = asArray(...)`：那会新增越界写入，
   归属登记（data_ownership.json）会拦；写入口只留在这里，其他人只是"借引用"。 */
function bioListRef() {
  if (!Array.isArray(appData.biographies)) appData.biographies = asArray(appData.biographies);
  return appData.biographies;
}
const defaultSettings = {
  workDuration: POMO_DEFAULT_MINUTES,
  shortBreak: 5,
  longBreak: 20,
  longInterval: 4,
  longBreakForce: false,
  bufferTime: 30,
  interruptTolerance: 5,
  microBreak: true,
  microMode: 'random',
  microInterval: 5,
  microMin: 3,
  microMax: 5,
  microDuration: 10,
  microMinGap: 2,
  sound: false,
  nearEndSound: true,
  notify: true,
  /* 专注中在通知栏挂一条「还剩 12:34」的常驻通知（安卓锁屏不用解锁就能看进度）。
     独立开关是因为它和「到点提醒」是两种东西：有人想要提醒但嫌通知栏里一直有条东西。 */
  notifyLive: true,
  fuzzyTimer: false,
  darkMode: false,
  theme: 'default',   /* 主题配色 id（'default' = 项目原配色）；与 darkMode 正交 */
  immersiveFocus: false,
  minimalMode: false,
  adaptiveSuggest: true,
  difficulty: 'medium',
  difficultyTouched: false,
  sfxEnabled: true,
  /* ★ 2026-11（0.2.6/P0-3）：默认 1.0 → 0.55（"微休息听不见"；口径 = vol × 系数，
     峰值最高的 finish 也只有 0.35×0.55≈0.19，离削波很远。只影响新用户，老值不动）。 */
  sfxVolume: 0.55,
  flowDuration: 50,
  /* 全站字号缩放倍率（1 = 标准）；档位定义见 00_pure_core 的 FONT_SCALE_STEPS */
  fontScale: 1,
  hour12: true,  /* 时间显示用 12 小时制（1–12，不带「上午/下午」前缀）；false → 24 小时制 */
  /* 回顾页「只显示有番茄的记录」：产品级设置项，默认关（= 全部记录都参与回顾）。
     显式写在这里是为了让导出/导入、`Object.assign(defaults, saved)` 这类兜底有明确语义；
     真实用户值由 ui_log.js 的 setReviewPomodoroOnly 写入。 */
  reviewPomodoroOnly: false,
  /* 左右滑动切换视图（边缘 34px 内不接管，给浏览器自己的前进/后退手势）。
     false → 完全关掉，只能用底部导航切。 */
  swipeNav: true
};
/* ===== 数值设置防御：防止 localStorage 损坏导致 workDuration 等变成 NaN ===== */
function sanitizeNumericSettings() {
  const s = appData.settings;
  if (!s) return;
  const numFields = [
    'workDuration',
    'shortBreak',
    'longBreak',
    'longInterval',
    'bufferTime',
    'interruptTolerance',
    'microInterval',
    'microMin',
    'microMax',
    'microDuration',
    'microMinGap'
  ];
  numFields.forEach(function (k) {
    if (typeof s[k] !== 'number' || isNaN(s[k]) || s[k] < 0) {
      s[k] = defaultSettings[k];
    }
  });
  if (s.workDuration < 1) s.workDuration = POMO_DEFAULT_MINUTES;
}
const WEEKLY_BADGES = [
  {
    id: 'bronze',
    icon: '🥉',
    name: '初试锋芒',
    goal: 5,
    desc: '本周5个🍅',
    avg: '0.7',
    positioning: '入门',
    color: '#CD7F32',
    bg: '#FDF2E9'
  },
  {
    id: 'silver',
    icon: '🥈',
    name: '小有所成',
    goal: 10,
    desc: '本周10个🍅',
    avg: '1.4',
    positioning: '养成习惯',
    color: '#999',
    bg: '#F5F5F5'
  },
  {
    id: 'gold',
    icon: '🥇',
    name: '渐入佳境',
    goal: 18,
    desc: '本周18个🍅',
    avg: '2.6',
    positioning: '稳定用户',
    color: '#D4A017',
    bg: '#FFFDE7'
  },
  {
    id: 'platinum',
    icon: '💎',
    name: '持之以恒',
    goal: 28,
    desc: '本周28个🍅',
    avg: '4',
    positioning: '进阶',
    color: '#5B9BD5',
    bg: '#E3F2FD'
  },
  {
    id: 'diamond',
    icon: '💠',
    name: '心无旁骛',
    goal: 40,
    desc: '本周40个🍅',
    avg: '',
    positioning: '高手',
    color: '#4FC3F7',
    bg: '#E0F7FA'
  },
  {
    id: 'star',
    icon: '⭐',
    name: '炉火纯青',
    goal: 55,
    desc: '本周55个🍅',
    avg: '7.9',
    positioning: '专注者',
    color: '#E91E63',
    bg: '#FCE4EC'
  },
  {
    id: 'king',
    icon: '🔥',
    name: '登峰造极',
    goal: 70,
    desc: '本周70个🍅',
    avg: '10',
    positioning: '强者',
    color: '#9B59B6',
    bg: '#F5EEF8',
    habitReq: 'king',
    habitReqDesc: '本周至少5天·每天≥1项打卡'
  },
  {
    id: 'glory',
    icon: '👑',
    name: '独孤求败',
    goal: 90,
    desc: '本周90个🍅',
    avg: '12.9',
    positioning: '极限',
    color: '#FF6B4A',
    bg: '#FFF3E0',
    glow: true,
    habitReq: 'glory',
    habitReqDesc: '一周内习惯打卡 ≥3 次'
  }
];
/* ===== 段位系统常量 ===== */
const RANK_TIERS = [
  /* 段位阶梯（校准）：11 档 + starBase「N 星」显示；王者~荣耀间插入过渡段位；
   荣耀 1000（仿真：12🍅 约83天、16🍅 约67天、20🍅 约59天到，8~10🍅 止步王者系） */
  { name: '青铜', min: 0, max: 30, color: '#CD7F32', bg: '#FDF2E9', icon: '🥉', promotion: false },
  { name: '白银', min: 30, max: 80, color: '#999', bg: '#F5F5F5', icon: '🥈', promotion: false },
  { name: '黄金', min: 80, max: 160, color: '#D4A017', bg: '#FFFDE7', icon: '🥇', promotion: false },
  { name: '铂金', min: 160, max: 280, color: '#5B9BD5', bg: '#E3F2FD', icon: '💎', promotion: false },
  { name: '钻石', min: 280, max: 400, color: '#4FC3F7', bg: '#E0F7FA', icon: '💠', promotion: false },
  { name: '星耀', min: 400, max: 500, color: '#E91E63', bg: '#FCE4EC', icon: '⭐', promotion: false },
  { name: '王者', min: 500, max: 620, color: '#9B59B6', bg: '#F5EEF8', icon: '🔥', promotion: true, starBase: 500 },
  {
    name: '无双王者',
    min: 620,
    max: 760,
    color: '#8E44AD',
    bg: '#F4ECF7',
    icon: '⚔️',
    promotion: false,
    starBase: 500
  },
  {
    name: '荣耀王者',
    min: 760,
    max: 900,
    color: '#C2185B',
    bg: '#FCE4EC',
    icon: '🌟',
    promotion: false,
    starBase: 500
  },
  {
    name: '荣耀',
    min: 1000,
    max: 1200,
    color: '#FF6B4A',
    bg: '#FFF3E0',
    icon: '👑',
    promotion: false,
    glow: true,
    starBase: 1000
  },
  {
    name: '传奇荣耀',
    min: 1200,
    max: 99999,
    color: '#D4AF37',
    bg: '#FFF8E1',
    icon: '🏆',
    promotion: false,
    glow: true,
    starBase: 1000
  }
];

const SUB_RANKS = ['Ⅲ', 'Ⅱ', 'Ⅰ'];
const SEASON_MONTHS = 3;
/* 当日高产奖励：看的是「当天真实完成的完整🍅 总数」，不是相对任务的超额。
   > 16 个就额外 +1⭐，每天只发一次。
   两个「不受」：① 不受每日 6 星上限管；② 不受换任务重置影响（换任务清的是超额进度，
   清不掉真实总数，所以这颗星换几次任务也不会被清掉、也不会重复发）。 */
const DAILY_VOLUME_BONUS_AT = 16;
function volumeBonusShould() {
  /* 半个番茄按 0.5 计入当日总点数，更公平地触发高产奖励 */
  return countTomatoPoints(getTodayStr()) > DAILY_VOLUME_BONUS_AT ? 1 : 0;
}
/* ===== 默认数据结构工厂：全局唯一来源，消除多处重复定义 ===== */
function createDefaultAppData() {
  return {
    __fingerprint: 'bottle-pomodoro-fingerprint-2026' /* 数据隐藏指纹（开源标记） */,
    __bottle_author: 'bottle-pomodoro-2026' /* 作者隐藏字段 */,
    /* 注：历史上这里还有个 `dataVersion: '3.8'` 字段 —— 全仓没有任何逻辑读它
       （几处 `dataVersion` 读取都只是为了兼容「只有 dataVersion 的老备份」），
       留着只会让每个新导出的备份都带上一个没人用的版本号 → 已删。 */
    settings: {},
    /* 输入过的标签（补全用）。老版本只在 loadData 里兜底补一个 []，
       没有默认值 → 导出里有、新建账号里没有；现在收进默认结构，也让对象块同步能覆盖它。 */
    usedTags: [], diaryTags: DIARY_TAG_DEFAULTS.slice(), /* 日记标签库（「＋ 标签」可管理；与任务 usedTags 分开） */
    todos: [],
    mustDos: {},
    mustDoUI: { collapse: {}, open: {} },
    mustDoRewarded: {},
    /* 待办「完成流水」：日期 → [{id,title,ts}]。每日总结的「完成任务」数读它，
       待办列表每天被清空也不影响回看历史某天勾了几项 */
    todoDoneLog: {},
    /* 计划「排期快照」：日期 → [{id,title,remindAt,estEnd,pomodoros,...}]。
       计划被勾完成（次日删除）或排期被清回未排期后，日程表那天的**预计块**还得画得出来
       —— 见 00_pure_core 的 todoSchedSnapshotOf 注释。只读，永不写回计划。 */
    todoSchedLog: {},
    biographies: [],
    bioTriggered: {},
    bioBackfillDone: false,
    /* 烦恼瓶（0.6.35）：{ balls: [{rot,dx,dy}], sealed: [{n,t}], sound }。
       ★ 只存纸团的三个视觉参数，**从不存用户写的文字** —— 这不是省空间，
       是产品承诺（「文字不会被保存，只剩下一颗纸团」）。往这里加 text /
       content / note 字段，等于把它变成第二个日记，也等于毁掉「写下来没有
       负担」这件事。要留档请用日记，别改这里。 */
    worryBottle: { balls: [], sealed: [], sound: true },
    habits: [],
    habitLogs: {},
    /* 跳过日：{ habitId: ['YYYY-MM-DD', ...] }，Loop 的 `-` 语义 ——
       这天既不加分也不减分、不算破链，用于「出门在外做不了」。
       与 habitLogs 分开存：跳过不是打卡，混进日志会让"打了几个"虚高。 */
    habitSkips: {},
    /* 习惯分类（展开的文件夹）：{id,name} 列表，习惯侧只存 catId。
       删除分类只把成员退回未分类，永不连带删习惯。 */
    habitCats: [],
    /* 文件夹展开状态：{catId: true}；缺省=收起（未分类始终展开，不记状态） */
    habitCatOpen: {},
/* 计划页「备忘」留言板：与微信传输助手同构的条状记录。
   元素 = { id, text, ts, done }；保留期/自动删除开关在 settings.memoRetention / memoAutoDelete。
   随主键持久化（saveData 单通道），导出全部数据时一并带走。 */
    memos: [],
    /* 艾宾浩斯复习排期：{ 'YYYY-MM-DD': { level, last, next } }，键 = 被复习的那一天 */
    reviewStages: {},
    records: [],
    /* 删除墓碑：{ uid, kind, deletedAt }。记录被删时写一条，导出/同步一并带走。
       没有它，多端同步会把已删记录重新拉回来（服务端只看到「这边少了一条」）。 */
    tombstones: [],
    /* 离线变更队列：{uid, kind, op:'upsert'|'delete', at}。接后端后由 01b3_sync 推送；
       没接后端时它只是一份"最近改过什么"的日志（有上限，不会无限长）。 */
    outbox: [],
    /* 同步自身状态（不参与同步，每端各存各的，§3.2.1 的 C 表）：
       syncPeers = { [对端 did]: {watermark, offset, lastAt, tombLossy} }，水位永远是本机时钟域；
       mustDosAt = { 'YYYY-MM-DD': ms }，必做清单按日 LWW 的时间戳旁表。
       ★ 必须在这里给默认值：缺了它，`appData.syncPeers[p]` 第一次读就抛 TypeError，
         而这条路径只在「用户点了同步」时走到 —— 最晚发现、最难查。 */
    syncPeers: {},
    mustDosAt: {},
    /* 对象块同步的时间戳旁表：{ 集合名: ms }。
       主题设置、成长树这类「整块对象」没有逐记录 updatedAt，又必须跨端一致 ——
       于是由 _saveDataImmediate 在落盘前比较内容指纹，真变了才打一次戳，
       同步侧按这个戳做整块 LWW。★ 本身不参与同步（每端各记各的）。 */
    metaAt: {},
    diaries: {},
    /* ===== 设备级 UI 状态收编单状态树 =====
     * 目标：消灭「同一状态存两份」与散键各自落盘，统一随主键持久化（saveData 单通道）。
     * 原独立键：tomato_ui_fold_v1 / tomato_guide_done / bottle_mypl_tracks /
     *          tomato_im_recent_themes / tomato_errbadge_off / tomato_jy_ann。
     * 迁移：loadData 尾部 migrateLegacyUiPrefs() 一次性搬入并删旧键（幂等）。 */
    uiPrefs: {
      guideDone: false, /* 新手指引是否完成（曾用 tomato_guide_done='1'） */
      myplTracks: [], /* 我的歌单 tracks（曾用 bottle_mypl_tracks） */
      storyRecent: [], /* 沉浸剧情最近使用主题 ×3（曾用 tomato_im_recent_themes） */
      errBadgeOff: false, /* M1 错误角标关闭（曾用 tomato_errbadge_off='1'） */
      annSeen: false, /* 版本更新公告已读（曾用 tomato_jy_ann=ANN_VER） */
      foldPrefs: {} /* 折叠记忆 {key: open}（曾用 tomato_ui_fold_v1） */
    },
    tree: {
      points: 0,
      harvests: [],
      lastActiveDate: null,
      lastHabitBonusDate: null,
      species: 'tomato',
      unlockedSpecies: ['tomato'],
      lastHarvestDate: null,
      fruitCount: 0,
      totalFruitsHarvested: 0,
      milestones: [],
      peakPoints: 0,
      fruitAlbum: [],
      name: '',
      speciesAlbum: {},
      treeNames: {},
      lotteryCount: 0,
      lastTouchBonusDate: null,
      mysteryTasks: { date: null, tasks: [] },
      speciesAlbumClaimed: {},
      lastWaterDate: null,
      waterStreak: 0,
      dewBadges: 0,
      lastEternalStarAt: 0,
      coins: 0,
      decorations: [],
      decorExpires: {},
      scenes: ['garden'],
      sceneExpires: {},
      activeDecorations: [],
      activeScene: 'garden',
      dailyTasks: { date: null, rewarded: [] },
      showTimerTree: false,
      timerTreeSpecies: '',
      waterProtectUntil: 0,
      streakProtectUntil: 0,
      streakHistory: [],
      usedWaterRecoveries: 0,
      usedStreakRecoveries: 0,
      streakProtectedDates: [],
      waterProtectedDates: [],
      weekTomatoSpent: 0,
      weekTomatoSpentWeek: null,
      inventory: {
        waterProtect: 0,
        streakProtect: 0,
        waterRecover: 0,
        streakRecover: 0,
        renameCard: 0,
        reviveStone: 0
      },
      nextFreeProtectAt: 7,
      activeWaterProtect: null,
      activeStreakProtect: null,
      timerTreePos: null,
      speciesPoints: {},
      plantedSpecies: ['tomato'],
      treeLifeLog: { planted: {}, maxed: {}, stars: [] },
      gachaLog: [],
      speciesLastActive: {},
      dead: false,
      deadDate: null,
      auras: [],
      auraExpires: {},
      activeAura: null,
      weather: [],
      weatherExpires: {},
      activeWeather: null,
      props: [],
      propExpires: {},
      activeProps: [],
      fortuneToday: null,
      fortuneCount: 0,
      lastFeedDate: null,
      lotBoost: 1,
      dailyGrowBoost: 1,
      chestCount: 0,
      customTreeBg: { data: '', expires: 0, blur: 0, opacity: 1, updatedAt: 0 },
      customWallpaper: { data: '', expires: 0, blur: 8, opacity: 0.55, updatedAt: 0 },
      treebgPurchaseCount: 0,
      wallpaperPurchaseCount: 0
    },
    round: { startTs: 0 },
    groupStates: {},
    countdowns: [],
    sortPrefs: { todos: { by: 'manual', dir: 'desc' }, habits: { by: 'manual', dir: 'asc' } },
    weeklyBadges: { processedWeeks: [], cumulative: {}, lastAchievedWeek: {} },
    rankSystem: {
      stars: 0,
      seasonNumber: 0,
      seasonStartDate: null,
      dailyTask: {
        date: null,
        target: 3,
        starsGainedToday: 0,
        settled: false,
        overCompleted: false,
        underCompleted: false
      },
      starProtection: 0,
      pendingStarLoss: 0,
      pendingStarLossDate: null,
      consecutiveOver: 0,
      consecutiveUnder: 0,
      consecutiveActiveDays: 0,
      lastActiveDate: null,
      streak: { count: 0, lastDate: null, claimDate: null },
      lastIdlePenaltyDate: null,
      weeklyChallenge: { weekStart: null, items: [] },
      betWinDates: [],
      dailyStarHistory: [],
      history: { maxStarsCareer: 0, maxRankNameCareer: null, seasons: [] },
      extraWeekTomatoes: 0,
      gachaNext: 3,
      easyModeUntil: null,
      easyModeBonusUsed: false,
      hasReachedGlory: false,
      hasReachedKing: false,
      rankFeedback: [],
      spentTomatoes: {},
      reroll: { date: null, count: 0, spent: 0 },
      lastSeasonDecoration: null
    },
    unlockedAchievements: [],
    /* 成就解锁后可手动领取金币奖励（pendingAchRewards=待领取成就 id） */
    pendingAchRewards: [],
    signIn: { lastDate: null, totalDays: 0 } /* 每日签到：今天签到日期 + 累计签到天数 */,
    selfRewards: [] /* 自我奖励愿望清单 {id,name,emoji,price,claimed} */,
    freeFocus: { today: null, minutes: 0, count: 0, history: [] } /* 自由专注（正计时）轻量记录，不污染番茄统计 */,
    teamSystem: {
      stars: 0,
      today: {
        date: null,
        startCode: null,
        partnerJoined: false,
        myEndCode: null,
        myCompleted: null,
        partnerEndCode: null,
        partnerCompleted: null,
        settled: false,
        settlementResult: null
      },
      history: [],
      pendingRankStarDeduction: 0,
      pendingRankStarDeductionDate: null
    },
    immersiveFocus: {
      active: false,
      scriptId: null,
      chapter: 0,
      events: [],
      consecutiveFails: 0,
      badEnding: false,
      ended: false,
      startedAt: 0,
      focusSeconds: 0,
      fear: 0,
      items: [],
      ending: null,
      unlockedAchievements: [],
      script: null,
      fixedChance: 0.4,
      recentFixed: [],
      recentRandom: []
    },
    botLeaderboard: { lastDate: null, bots: [], chaseMode: false, chaseLostStreak: 0, chaseLostDate: null },

    /* ===== 人生目标（2026-10 新增）=====
       ★ 字段名一律 life 前缀：项目里 `goal` 已被「当日番茄目标数」占用
         （renderGoalCard / claimGoalCoin / 周挑战阈值），两个 goal 混在一起
         会让人分不清「今天做几个番茄」和「今年要干什么」。
       四个集合都是"只在目标页出现"的轻量结构，不参与日历/时间块/统计计算，
       所以加它们不影响任何既有功能。 */
    lifeAreas: [],       /* [{ id:'area_health', name:'健康', emoji:'💪', order:0 }] */
    lifeGoals: [],       /* 见下方注释，字段以 00b_goal_progress 的读取为准 */
    /* 训练阶段 [{ id, uid:'ph_…', goalId, no, name, mode, totalDays, graceDays, weekdays,
       days:[{day,title,tasks}], status, closedReason, startDate, endedAt, lastSettledDate,
       log:{date:{day,checks,answers,doneAt,status}}, createdAt, updatedAt }]
       派生量（doneDays/currentDayNo/exhausted）不存，由 goal_phases.js 现算。 */
    lifePhases: [],
    lifeGoalOrder: [],   /* uid 数组，排序单独存：筛选态拖拽时只合并可见项 */
    /* 年初寄语：{ '2026': '一句话' }。手账九宫格最底下那几行手写。
       ★ 不塞进 reviews：寄语是**年初**写的期望，复盘是**年末**写的回看，
         同一个字段会互相覆盖 —— 年底写复盘时把年初那句话冲掉，就是丢了原件。 */
    lifeYearNotes: {},
    /* 年度关键词 { 'YYYY': '收窄' }。和 lifeYearNotes 分开存：
       关键词是一行字（写在一年的最上面，决定这一年的姿态），
       寄语是一段话（写在一年的最下面，写给年尾的自己看）。
       合成一个字段的话，想改其中一样就得重写另一样。 */
    lifeYearTheme: {},
    reviews: [],         /* 复盘快照 [{ id, period:'2026-W43', createdAt, snapshot:{}, note, nextStep }] */
    weekFocus: [],       /* 本周重点 [{ weekKey:'2026-W43', lifeGoalId, text, done }] */
    /* ★ lifeMonthPlan 撤了（旧版「月计划」）：月份一格一句在手机上填不满、
       也从不回看。老数据若还留在存档里，读的时候没人碰它，不影响。 */
  };
}
let appData = createDefaultAppData();