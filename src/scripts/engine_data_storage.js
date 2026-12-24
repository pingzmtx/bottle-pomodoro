/*
 * 函数索引（TOC）：createTimerState/idbGetDb/idbSet/idbGet/_w55Retry/idbWrite/ensureTreeExtras/applyCompanionDefaultGuard/migrateLegacyUiPrefs/_read/_drop/__setTodoToDeleteId（+7 更多）
 */
// @layer: L1
/* ============================================================
 * engine_data_storage.js · 由 engine_data.js 第 667–1455 行连续段拆出（纯移动，不改逻辑）
 * 职责：timerState 工厂 / IndexedDB 读写 / loadData / 旧偏好迁移 / 墓碑
 * ============================================================ */
/* 计时状态工厂：唯一一份字段定义，startFocus/重置/恢复共用。
   初始定义与「开始专注」各手写一份 20+ 字段的话，加字段时极易漏同步
   （沉浸式新增的 liveEventShown/difficulty/lastSettledType 就曾漏在初始定义里）。 */
function createTimerState(over) {
  const s = {
    mode: 'idle',
    running: false,
    remaining: POMO_DEFAULT_MINUTES * 60,
    totalDuration: POMO_DEFAULT_MINUTES * 60,
    interval: null,
    startTime: 0,
    lastTickTime: 0,
    endAt: 0,
    pausedRemaining: 0,
    pausedElapsed: 0,
    _selId: null,
    taskName: '',
    note: '',
    linkedTodoId: null,
    /* 当前正在做的那条子任务（子任务 id，可空）：只影响记录上写哪条子计划 */
    curSubId: null,
    interruptions: [],
    currentInterruptStart: 0,
    totalInterruptSeconds: 0,
    effectiveSeconds: 0,
    microNextAt: 0,
    microActive: false,
    /* 「连续跳过」计数：原本不在默认字段里，靠 undefined || 0 兜着，
       每轮新番茄因为整个对象重建而自动归零 —— 行为对，但看不出是故意的。
       写进默认值，谁读代码都能一眼知道「这是按场次重置的」。 */
    microSkipStreak: 0,
    microIv: null,
    calibrateIv: null,
    startEnergy: null,
    startMood: null,
    check50: false,
    check75: false,
    last60vibrate: false,
    interruptIv: null,
    interruptQuotaExceeded: false,
    liveEventShown: false,
    difficulty: null,
    lastSettledType: null
  };
  if (over) Object.assign(s, over);
  return s;
}
let timerState = createTimerState();
let editingRecordId = null,
  currentLogTab = 'focus',
  audioCtx = null;
let diaryViewMode = 'single',
  currentDiaryDate = '',
  calendarYear = 0,
  calendarMonth = 0;
let diaryAutoSaveTimers = {},
  todoAutoSaveTimers = {},
  expandedTodos = {},
  editingTodos = {};
let _wakeLock = null;
let todoToDeleteId = null;
let immersionClickCount = 0,
  immersionClickTimer = null;
/* ===== IndexedDB 大容量存储（替代 localStorage 的 5MB 上限） =====
   双写策略：主存 IndexedDB（可用磁盘一半，几 GB），镜像写 localStorage（失败忽略，作快速兜底与旧数据兼容）。 */
const IDB_NAME = 'tomato_focus_db';
const IDB_STORE = 'kv';
let _idbDb = null,
  _idbOpening = null,
  _saveQueue = Promise.resolve();
function idbGetDb() {
  if (_idbDb) return Promise.resolve(_idbDb);
  if (_idbOpening) return _idbOpening;
  _idbOpening = new Promise(function (res, rej) {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = function () {
        _idbDb = req.result;
        _idbOpening = null;
        res(_idbDb);
      };
      req.onerror = function () {
        _idbOpening = null;
        rej(req.error);
      };
    } catch (e) {
      _idbOpening = null;
      rej(e);
    }
  });
  return _idbOpening;
}
function idbSet(key, val) {
  return idbGetDb().then(function (db) {
    return new Promise(function (res, rej) {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(val, key);
      tx.oncomplete = function () {
        res();
      };
      tx.onerror = function () {
        rej(tx.error);
      };
    });
  });
}
function idbGet(key) {
  return idbGetDb().then(function (db) {
    return new Promise(function (res, rej) {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const rq = tx.objectStore(IDB_STORE).get(key);
      rq.onsuccess = function () {
        res(rq.result);
      };
      rq.onerror = function () {
        rej(rq.error);
      };
    });
  });
}
/* 落盘失败重试（轻量版，不做"离线操作队列"那种过度设计）：
 * 现状链路 = localStorage 同步镜像 + IndexedDB 异步主存。镜像已能兜底，
 * 但 idbWrite 若把失败吞成空 catch，IDB 写失败时既无感知、也无补救 ——
 * 一旦镜像也爆配额，两份皆失。
 * 所以：失败 → 记内存待重试（保留最后一份 payload）+ 计数；
 *       在 visibilitychange / 下轮写入时自动重试，成功则清空。
 * 设计约束：绝不抛错、绝不阻塞主流程；重试仅保最后一份（最新即最全）。 */
let _w55Pending = null; /* 最近一次写失败的 payload（最新即最全，无需队列） */
let _w55Fails = 0;
let _w55RetryTimer = null;
function _w55Retry() {
  if (!_w55Pending) return;
  const payload = _w55Pending;
  _w55Pending = null; /* 先取走，失败时下面的 catch 会重新放回 */
  _saveQueue = _saveQueue.then(function () {
    return idbSet(STORAGE_KEY, payload).catch(function (e) {
      _w55Pending = payload; /* 仍失败 → 放回，等下次机会 */
      _w55Fails++;
      if (window.__errRep && window.__errRep.silent) window.__errRep.silent(e, 'idbRetry');
    });
  });
}
/* 串行化写入，保证顺序；失败不再静默，转入重试通道（localStorage 镜像仍可用） */
function idbWrite(json) {
  if (!window.indexedDB) return;
  _saveQueue = _saveQueue.then(function () {
    return idbSet(STORAGE_KEY, json).catch(function (e) {
      /* 写失败 → 暂存内存并安排重试（原实现此处静默吞掉） */
      _w55Pending = json;
      _w55Fails++;
      if (window.__errRep && window.__errRep.silent) window.__errRep.silent(e, 'idbWrite');
      if (!_w55RetryTimer) {
        _w55RetryTimer = setTimeout(function () {
          _w55RetryTimer = null;
          _w55Retry();
        }, 3000);
      }
    });
  });
}
/* 切回前台 / 网络恢复时补一次重试（用户回到页面往往意味着可以再试） */
try {
  if (!window.__saveRetryHooked) {
    window.__saveRetryHooked = true;
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && _w55Pending) _w55Retry();
    });
    window.addEventListener('online', function () {
      if (_w55Pending) _w55Retry();
    });
  }
} catch (e) { if (window.__silent) window.__silent(e, '01b:idbWrite'); }
function ensureTreeExtras() {
  /* 种树功能字段迁移：旧数据没有新字段时补默认值
     @see ARCHITECTURE-DECISIONS.md #8（新字段 optional + 运行时默认值，不升 schema 版本） */
  if (!appData.tree.species) appData.tree.species = 'tomato';
  if (!appData.tree.unlockedSpecies || !Array.isArray(appData.tree.unlockedSpecies))
    appData.tree.unlockedSpecies = ['tomato'];
  if (!appData.tree.lastHarvestDate) appData.tree.lastHarvestDate = null;
  if (typeof appData.tree.fruitCount !== 'number') appData.tree.fruitCount = 0;
  if (typeof appData.tree.totalFruitsHarvested !== 'number') appData.tree.totalFruitsHarvested = 0;
  if (!appData.tree.milestones || !Array.isArray(appData.tree.milestones)) appData.tree.milestones = [];
  if (typeof appData.tree.peakPoints !== 'number') appData.tree.peakPoints = appData.tree.points || 0;
  if (!appData.tree.fruitAlbum || !Array.isArray(appData.tree.fruitAlbum)) appData.tree.fruitAlbum = [];
  if (typeof appData.tree.waterStreak !== 'number') appData.tree.waterStreak = 0;
  if (typeof appData.tree.dewBadges !== 'number') appData.tree.dewBadges = 0;
  if (typeof appData.tree.lastEternalStarAt !== 'number') appData.tree.lastEternalStarAt = 0;
  if (typeof appData.tree.coins !== 'number' || isNaN(appData.tree.coins))
    appData.tree.coins = Math.floor(appData.tree.points || 0); /* coin-write-allow: 首次建字段（迁移初始化，非变动） */
  /* 金币账本（余额 + 流水）· 加性字段：老存档没有它照常跑，这里只保证类型正确。
     「期初结转」（把既有余额记成第一笔流水，使 Σ流水 ≡ 余额）由 01d3 的
     coinLedgerEnsure 在首次记账/开面板时懒做 —— 那会儿 01d3 已加载完，
     而本文件执行时它还没到，不能在这里调。 */
  if (!Array.isArray(appData.tree.coinLog)) appData.tree.coinLog = [];
  if (!appData.tree.decorations || !Array.isArray(appData.tree.decorations)) appData.tree.decorations = [];
  if (!appData.tree.scenes || !Array.isArray(appData.tree.scenes)) appData.tree.scenes = ['garden'];
  if (!appData.tree.activeDecorations || !Array.isArray(appData.tree.activeDecorations))
    appData.tree.activeDecorations = [];
  if (!appData.tree.activeScene) appData.tree.activeScene = 'garden';
  if (!appData.tree.dailyTasks || !appData.tree.dailyTasks.date) appData.tree.dailyTasks = { date: null, rewarded: [] };
  if (typeof appData.tree.showTimerTree !== 'boolean') appData.tree.showTimerTree = false;
  if (typeof appData.tree.timerTreeSpecies !== 'string' || !TREE_SPECIES[appData.tree.timerTreeSpecies])
    appData.tree.timerTreeSpecies = '';
  if (typeof appData.tree.waterProtectUntil !== 'number') appData.tree.waterProtectUntil = 0;
  if (typeof appData.tree.streakProtectUntil !== 'number') appData.tree.streakProtectUntil = 0;
  if (!Array.isArray(appData.tree.streakHistory)) appData.tree.streakHistory = [];
  if (typeof appData.tree.usedWaterRecoveries !== 'number') appData.tree.usedWaterRecoveries = 0;
  if (typeof appData.tree.usedStreakRecoveries !== 'number') appData.tree.usedStreakRecoveries = 0;
  if (!Array.isArray(appData.tree.streakProtectedDates)) appData.tree.streakProtectedDates = [];
  if (!Array.isArray(appData.tree.waterProtectedDates)) appData.tree.waterProtectedDates = [];
  if (typeof appData.tree.weekTomatoSpent !== 'number') appData.tree.weekTomatoSpent = 0;
  if (typeof appData.tree.weekCoinExchanged !== 'number') appData.tree.weekCoinExchanged = 0;
  if (typeof appData.tree.weekCoinExchangedWeek === 'undefined') appData.tree.weekCoinExchangedWeek = '';
  if (!appData.tree.inventory)
    appData.tree.inventory = { waterProtect: 0, streakProtect: 0, waterRecover: 0, streakRecover: 0, renameCard: 0 };
  if (typeof appData.tree.inventory.renameCard !== 'number') appData.tree.inventory.renameCard = 0;
  if (typeof appData.tree.inventory.reviveStone !== 'number') appData.tree.inventory.reviveStone = 0;
  if (typeof appData.tree.activeWaterProtect === 'undefined') appData.tree.activeWaterProtect = null;
  if (typeof appData.tree.activeStreakProtect === 'undefined') appData.tree.activeStreakProtect = null;
  if (typeof appData.tree.timerTreePos === 'undefined') appData.tree.timerTreePos = null;
  if (!appData.tree.speciesPoints) appData.tree.speciesPoints = {};
  if (!Array.isArray(appData.tree.plantedSpecies)) appData.tree.plantedSpecies = ['tomato'];
  if (!appData.tree.speciesLastActive) appData.tree.speciesLastActive = {};
  /* 树种图鉴：按树种分别收集 9 阶段；旧数据 fruitAlbum 视为番茄树的收集 */
  if (!appData.tree.speciesAlbum) appData.tree.speciesAlbum = {};
  if (!appData.tree.treeLifeLog) appData.tree.treeLifeLog = { planted: {}, maxed: {}, stars: [] };
  /* 光环特效 / 天气 / 摆件：老数据补默认字段 */
  if (!Array.isArray(appData.tree.auras)) appData.tree.auras = [];
  if (!appData.tree.auraExpires) appData.tree.auraExpires = {};
  if (typeof appData.tree.activeAura === 'undefined') appData.tree.activeAura = null;
  if (!Array.isArray(appData.tree.weather)) appData.tree.weather = [];
  if (!appData.tree.weatherExpires) appData.tree.weatherExpires = {};
  if (typeof appData.tree.activeWeather === 'undefined') appData.tree.activeWeather = null;
  if (!Array.isArray(appData.tree.props)) appData.tree.props = [];
  if (!appData.tree.propExpires) appData.tree.propExpires = {};
  if (!Array.isArray(appData.tree.activeProps)) appData.tree.activeProps = [];
  if (typeof appData.tree.fortuneToday === 'undefined') appData.tree.fortuneToday = null;
  if (typeof appData.tree.fortuneCount !== 'number') appData.tree.fortuneCount = 0;
  if (typeof appData.tree.lastFeedDate === 'undefined') appData.tree.lastFeedDate = null;
  if (typeof appData.tree.lotBoost !== 'number') appData.tree.lotBoost = 1;
  /* 自定义皮肤（上传类）：老数据补默认字段 */
  if (!appData.tree.customTreeBg || typeof appData.tree.customTreeBg !== 'object')
    appData.tree.customTreeBg = { data: '', expires: 0, blur: 0, opacity: 1, updatedAt: 0 };
  if (!appData.tree.customWallpaper || typeof appData.tree.customWallpaper !== 'object')
    appData.tree.customWallpaper = { data: '', expires: 0, blur: 8, opacity: 0.55, updatedAt: 0 };
  if (typeof appData.tree.customTreeBg.blur !== 'number') appData.tree.customTreeBg.blur = 0;
  if (typeof appData.tree.customTreeBg.opacity !== 'number') appData.tree.customTreeBg.opacity = 1;
  if (typeof appData.tree.customWallpaper.blur !== 'number') appData.tree.customWallpaper.blur = 8;
  if (typeof appData.tree.customWallpaper.opacity !== 'number') appData.tree.customWallpaper.opacity = 0.55;
  if (typeof appData.tree.treebgPurchaseCount !== 'number') appData.tree.treebgPurchaseCount = 0;
  if (typeof appData.tree.wallpaperPurchaseCount !== 'number') appData.tree.wallpaperPurchaseCount = 0;
  if (typeof appData.tree.dailyGrowBoost !== 'number') appData.tree.dailyGrowBoost = 1;
  if (typeof appData.tree.chestCount !== 'number') appData.tree.chestCount = 0;
  if (typeof appData.tree.name === 'undefined') appData.tree.name = '';
  if (!appData.tree.treeNames) appData.tree.treeNames = {};
  /* 旧全局树名 → 归属当前树种（后续每棵树可单独起名） */
  if (appData.tree.name && !appData.tree.treeNames[appData.tree.species || 'tomato'])
    appData.tree.treeNames[appData.tree.species || 'tomato'] = appData.tree.name;
  if (!appData.tree.speciesAlbum.tomato && appData.tree.fruitAlbum && appData.tree.fruitAlbum.length)
    appData.tree.speciesAlbum.tomato = appData.tree.fruitAlbum;
  if (typeof appData.tree.dead !== 'boolean') appData.tree.dead = false;
  if (!appData.tree.deadDate) appData.tree.deadDate = null;
  if (typeof appData.tree.lotteryCount !== 'number') appData.tree.lotteryCount = 0;
  /* 林地：封树成林留下的每一代。一棵树（永恒树心）封存后记一条，
     它是比「第 N 重」更实在的超长线收藏（见 01d3 sealCurrentTree）。 */
  if (!Array.isArray(appData.tree.grove)) appData.tree.grove = [];
  if (typeof appData.tree.lastTouchBonusDate === 'undefined') appData.tree.lastTouchBonusDate = null;
  if (!appData.tree.mysteryTasks) appData.tree.mysteryTasks = { date: null, tasks: [] };
  if (!appData.tree.speciesAlbumClaimed) appData.tree.speciesAlbumClaimed = {};
  if (appData.tree.weekTomatoSpentWeek === undefined) appData.tree.weekTomatoSpentWeek = null;
  /* 迁移：当前积分存入对应树种（如果树种积分为0但树有积分，同步） */
  let _curSp = appData.tree.species || 'tomato';
  if (
    typeof appData.tree.speciesPoints[_curSp] !== 'number' ||
    (appData.tree.speciesPoints[_curSp] === 0 && (appData.tree.points || 0) > 0)
  )
    appData.tree.speciesPoints[_curSp] = appData.tree.points || 0;
  /* 限时商店迁移：老数据已有装饰/场景但没有到期时间 → 给 7 天宽限。
     ★ 只给一次（__leaseBackfilled 守卫）：原实现「只要 decorExpires 为空就按 now 重算」，
       于是一份旧备份反复导入就能无限续期（每次导入都白送 7 天）。 */
  if (!appData.tree.decorExpires) appData.tree.decorExpires = {};
  if (!appData.tree.sceneExpires) appData.tree.sceneExpires = {};
  if (!appData.tree.__leaseBackfilled) {
    appData.tree.__leaseBackfilled = true;
    if (Object.keys(appData.tree.decorExpires).length === 0 && (appData.tree.decorations || []).length > 0) {
      (appData.tree.decorations || []).forEach(function (id) {
        appData.tree.decorExpires[id] = Date.now() + 7 * DAY_MS;
      });
    }
    if (Object.keys(appData.tree.sceneExpires).length === 0 && (appData.tree.scenes || []).length > 1) {
      (appData.tree.scenes || []).forEach(function (id) {
        if (id !== 'garden') appData.tree.sceneExpires[id] = Date.now() + 7 * DAY_MS;
      });
    }
  }
  /* 抽奖次数派生化后的存量迁移（定义在 01d3，那里有 LOT_PER_DRAW 常量） */
  if (typeof migrateLotteryUsed === 'function') migrateLotteryUsed();
}
/* [瓶子专注 · 作者 瓶子满天星 · ©2026 · MIT] */
/* 陪伴语音默认值守卫（2026-10-25 决策，2c9fd8c）：默认值从 true 改成 false 之后，
   老存档里那个 companion:true 不是用户选的，是旧默认塞给他的 —— 没被主动改过
   （companionTouched !== true）就压回 false；用户自己开过的不会被按回去。
   ★ 抽成具名函数只为让 smoke 验「真实守卫」而不是复制一份判断（C109 A3/A4）。
     行为与原内联两行完全一致：启动载入（loadData）这条路仍然只走这一处口径。
     （导入 / 恢复备份那条路本来就没过这个守卫 —— 那是既有行为，本次不动。） */
function applyCompanionDefaultGuard(settings) {
  if (!settings || typeof settings !== 'object') return settings;
  if (settings.companionTouched !== true) settings.companion = false;
  return settings;
}
async function loadData() {
  let parsed = null,
    bestT = -1,
    legacyParsed = null;
  let _sawRaw = false; /* 存储里「有 key」的标记（解析成功与否都算），用于区分「全新用户」与「读失败」 */
  /* 双源读取（localStorage 镜像 + IndexedDB 主存），按写入时间戳取较新的一份 */
  if (window.indexedDB) {
    try {
      const raw = await idbGet(STORAGE_KEY);
      if (raw) {
        _sawRaw = true;
        const obj = JSON.parse(raw);
        const t = obj && obj.d ? obj.t : 0;
        if (t > bestT) {
          bestT = t;
          parsed = obj && obj.d ? JSON.parse(obj.d) : obj;
        }
      }
    } catch (e) { if (window.__silent) window.__silent(e, '01b:loadData'); }
  }
  try {
    const raw = TFStorage.read(STORAGE_KEY);
    if (raw) {
      _sawRaw = true;
      const obj = JSON.parse(raw);
      if (obj && !obj.d) {
        legacyParsed = obj;
      }
      const t = obj && obj.d ? obj.t : 0;
      if (t > bestT) {
        bestT = t;
        parsed = obj && obj.d ? JSON.parse(obj.d) : obj;
      }
    }
  } catch (e) { if (window.__silent) window.__silent(e, '01b:loadData'); }
  /* 兜底：localStorage 若是旧格式（无 t/d 包装）且数据非空，而选中源恰好是空数据 → 优先旧数据（兼容跨版本过渡） */
  if (
    parsed &&
    legacyParsed &&
    legacyParsed.records &&
    legacyParsed.records.length > 0 &&
    (!parsed.records || parsed.records.length === 0)
  ) {
    parsed = legacyParsed;
  }
  try {
    if (parsed) {
/* 合并进默认结构前，先保留「文件自带的原始版本号」，供 __dataMig 版本迁移链判断。
   直接盖成当前版本会丢失升级轨迹。 */
      let _fromVer = String(parsed.version || parsed.dataVersion || '0');
      /* 迁移完成后打上当前版本号（仅作数据标记，兼容性靠「缺什么补什么」兜底，不依赖版本号） */
      parsed.version = DATA_VERSION;
      /* ★ 与导入路径（:1476）对称地过一遍 deepSanitize（P2-5）：
         主存储同样是"用户可写"的地方 —— file:// 下所有本地页面共享同一 origin，
         任一本地 HTML 都能把含 __proto__ 的 JSON 写进 tomato_focus_v3。
         Object.assign 会把 __proto__ 当普通 key 赋值、进而污染 Object.prototype，
         让后面所有「缺什么补什么」的兜底判断失真。纯核心层早就实现了净化，只是加载路径没接。 */
      appData = Object.assign(createDefaultAppData(), deepSanitize(parsed));
      /* 形状修复必须在版本迁移链与字段级兜底之前：后面那些 `if(!x) x=[]` 的兜底
         对「对象」不生效，先修形状才能保证后面每一步拿到的是真数组。 */
      healAppArrays(appData);
      appData.settings = Object.assign({}, defaultSettings, appData.settings || {});
      ensureRoundShape();
      /* 时长守卫：只有用户主动改过单番茄时长(touched=true)才保留，否则一律默认25（清除历史残留如90/20） */ if (
        appData.settings.workDurationTouched !== true
      )
        appData.settings.workDuration = POMO_DEFAULT_MINUTES;
      /* 陪伴语音守卫（2026-10-25）：默认值从 true 改成 false 了，但老用户存的
         companion:true 会被 Object.assign 覆盖回 true —— 那个 true 不是他自己选的，
         是旧默认塞给他的。所以没被主动改过时就强制关掉。
         ★ 必须有 companionTouched：否则以后用户自己打开陪伴，下次加载又被重置回 false。
         ★ 判断本体在 applyCompanionDefaultGuard（同名函数的注释里有理由）。 */
      applyCompanionDefaultGuard(appData.settings);
/* 结构合并后、字段级兜底前，执行「命名化版本迁移链」（幂等；字段级 if(typeof…) 兜底保留为最终防线）。
   迁移记录写入 appData.__migration，可查每次加载 / 导入的升级轨迹。 */
      if (window.__dataMig && _fromVer !== DATA_VERSION) {
        try {
          window.__dataMig.run(appData, _fromVer, 'load');
        } catch (_me) {
          console.error('[dataMig] load 迁移失败', _me);
        }
      }
/* 星星恒为整数：修正旧数据/异常产生的小数星（超额星按 1 点=1 星向下取整，半个番茄不产生 0.5 星） */
      if (!Number.isInteger(appData.rankSystem.stars))
        appData.rankSystem.stars = Math.floor(appData.rankSystem.stars || 0);
      /* —— 上瘾机制字段（+）：必做3件事 / 传记 / 扭蛋 / 轻松模式 / 免费保护卡 —— */
      if (!appData.mustDos) appData.mustDos = {};
      /* v2：必做卡片 UI 状态（放大视图 / 区块折叠 / 单卡展开）持久化 */
      if (!appData.mustDoUI) appData.mustDoUI = { collapse: {}, open: {} };
      if (!appData.mustDoRewarded) appData.mustDoRewarded = {};
      if (!appData.todoDoneLog || typeof appData.todoDoneLog !== 'object') appData.todoDoneLog = {};
      /* v3：计划排期快照（历史预计块），老存档补空表 */
      if (!appData.todoSchedLog || typeof appData.todoSchedLog !== 'object' || Array.isArray(appData.todoSchedLog)) appData.todoSchedLog = {};
      /* 习惯分类：老数据补默认 + 清洗（去空名/去重名），并保证 habitCatOpen 是对象 */
      appData.habitCats = normHabitCats(appData.habitCats);
      if (!appData.habitCatOpen || typeof appData.habitCatOpen !== 'object') appData.habitCatOpen = {};
      /* 习惯跳过日（2026-10-30）：老存档补空表，脏值交给 normHabitSkips 清（可单测） */
      appData.habitSkips = normHabitSkips(appData.habitSkips);
      if (!appData.biographies) appData.biographies = [];
      if (!appData.bioTriggered) appData.bioTriggered = {};
      if (appData.bioBackfillDone === undefined) appData.bioBackfillDone = false;
      /* 成就领取 + 每日签到 + 自我奖励：老数据补默认 */
      if (!Array.isArray(appData.pendingAchRewards)) appData.pendingAchRewards = [];
      if (!appData.signIn) appData.signIn = { lastDate: null, totalDays: 0 };
      if (typeof appData.signIn.totalDays !== 'number' || isNaN(appData.signIn.totalDays)) appData.signIn.totalDays = 0;
      /* 音效：老数据补默认（开 + 0.55，见 DEFAULT_SETTINGS.sfxVolume）；只在非数字/NaN 时补 */
      if (typeof appData.settings.sfxEnabled !== 'boolean') appData.settings.sfxEnabled = true;
      if (typeof appData.settings.sfxVolume !== 'number' || isNaN(appData.settings.sfxVolume))
        appData.settings.sfxVolume = 0.55;
      if (!Array.isArray(appData.selfRewards)) appData.selfRewards = [];
      /* 自由专注（正计时/倒计时）：老数据补默认（轻量历史，不污染番茄统计口径） */
      if (!appData.freeFocus) appData.freeFocus = { today: null, minutes: 0, count: 0, history: [] };
      if (!Array.isArray(appData.freeFocus.history)) appData.freeFocus.history = [];
      if (typeof appData.freeFocus.minutes !== 'number' || isNaN(appData.freeFocus.minutes))
        appData.freeFocus.minutes = 0;
      if (typeof appData.freeFocus.count !== 'number' || isNaN(appData.freeFocus.count)) appData.freeFocus.count = 0;
      if (appData.rankSystem.easyModeUntil == null) appData.rankSystem.easyModeUntil = null;
      if (appData.rankSystem.easyModeBonusUsed == null) appData.rankSystem.easyModeBonusUsed = false;
      if (appData.rankSystem.extraWeekTomatoes == null) appData.rankSystem.extraWeekTomatoes = 0;
      if (!appData.rankSystem.gachaNext) appData.rankSystem.gachaNext = 3;
      if (!appData.tree.nextFreeProtectAt) appData.tree.nextFreeProtectAt = 7;
      (appData.todos || []).forEach(function (_t) {
        if (!_t.subs) _t.subs = [];
        /* 重复周期：只在真有这个字段时兜底（老数据没有就不加，避免无谓地改存档形状）。
           规则不完整（缺 weekdays / 非法 mode）就整条降级为 null —— 宁可少一条规则，
           也不要留一条「永远不触发」或「天天乱触发」的坏规则。 */
        if (_t.repeat) {
          const _rr = normTodoRepeat(_t.repeat);
          _t.repeat = _rr;
          if (_rr && !_rr.next) {
            _rr.last = _rr.last || getTodayStr();
            _rr.next = nextTodoRepeatDate(_rr, getTodayStr(), false);
          }
        }
      });
      /* ===== 数据契约（2026-10-23）：uid / updatedAt / tombstones =====
         接后端时不用改业务代码，前提是现在就补齐三件事：
           ① 每条可变记录有全局唯一 uid（同步主键，多端不撞车）；
           ② 每条记录有 updatedAt（记录级 LWW 判冲突，不靠「谁后写」猜）；
           ③ 删除留墓碑（否则服务端不知道「这条被删了」，下次拉取把它复活）。
         ★ 不改现有数值 id：id 仍被 200+ 处引用（idArg / idEq / 排序 / URL 参数）。
           uid 是并列字段，老数据按「prefix + id + legacy」确定性补齐（幂等，重跑不变）。 */
      migrateDataContract();
      /* —— 段位系统：周番茄消耗 / 重掷 / 连胜 / 周挑战 / 下注 / 闲置扣星 —— */
      if (!appData.rankSystem.spentTomatoes) appData.rankSystem.spentTomatoes = {};
      if (!appData.rankSystem.reroll) appData.rankSystem.reroll = { date: null, count: 0, spent: 0 };
      if (!appData.rankSystem.streak) appData.rankSystem.streak = { count: 0, lastDate: null, claimDate: null };
      if (!appData.rankSystem.weeklyChallenge) appData.rankSystem.weeklyChallenge = { weekStart: null, items: [] };
      if (!appData.rankSystem.betWinDates) appData.rankSystem.betWinDates = [];
      if (!appData.rankSystem.lastIdlePenaltyDate) appData.rankSystem.lastIdlePenaltyDate = null;
      /* —— 组队：段位星延迟扣除 —— */
      if (appData.teamSystem.pendingRankStarDeduction === undefined) {
        appData.teamSystem.pendingRankStarDeduction = 0;
        appData.teamSystem.pendingRankStarDeductionDate = null;
      }
      /* 沉浸式专注：老数据补默认存档（含随机剧本 script 缓存字段）；剧本不存在（版本变更）则视为无冒险进行中 */ if (
        !appData.immersiveFocus
      )
        appData.immersiveFocus = createDefaultAppData().immersiveFocus;
      if (typeof appData.immersiveFocus.fixedChance !== 'number') appData.immersiveFocus.fixedChance = 0.4;
      if (!Array.isArray(appData.immersiveFocus.recentFixed)) appData.immersiveFocus.recentFixed = [];
      if (!Array.isArray(appData.immersiveFocus.recentRandom)) appData.immersiveFocus.recentRandom = [];
      if (!Array.isArray(appData.immersiveFocus.events)) appData.immersiveFocus.events = [];
      if (!Array.isArray(appData.immersiveFocus.items)) appData.immersiveFocus.items = [];
      if (!Array.isArray(appData.immersiveFocus.unlockedAchievements)) appData.immersiveFocus.unlockedAchievements = [];
      if (typeof appData.immersiveFocus.active !== 'boolean') appData.immersiveFocus.active = false;
      if (typeof appData.immersiveFocus.consecutiveFails !== 'number') appData.immersiveFocus.consecutiveFails = 0;
      if (typeof appData.immersiveFocus.script === 'undefined') appData.immersiveFocus.script = null;
      if (appData.immersiveFocus.active && appData.immersiveFocus.scriptId) {
        let _hasRndScript = !!(
          appData.immersiveFocus.script && appData.immersiveFocus.script.id === appData.immersiveFocus.scriptId
        );
        let _hasFixedScript = (UIFX.get('IMMERSIVE_SCRIPTS') || []).some(function (s) {
          return s.id === appData.immersiveFocus.scriptId;
        });
        if (!_hasRndScript && !_hasFixedScript) {
          appData.immersiveFocus.active = false;
          appData.immersiveFocus.scriptId = null;
          appData.immersiveFocus.script = null;
          appData.immersiveFocus.ended = true;
        }
      }
      /* 人机排行榜：老数据补默认 */ if (!appData.botLeaderboard) appData.botLeaderboard = { lastDate: null, bots: [] };
      if (!Array.isArray(appData.usedTags)) appData.usedTags = []; if (!Array.isArray(appData.diaryTags)) appData.diaryTags = DIARY_TAG_DEFAULTS.slice();
      if (!Array.isArray(appData.botLeaderboard.bots)) appData.botLeaderboard.bots = [];
      if (typeof appData.botLeaderboard.chaseMode === 'undefined') {
        appData.botLeaderboard.chaseMode = false;
        appData.botLeaderboard.chaseLostStreak = 0;
        appData.botLeaderboard.chaseLostDate = null;
      }
      ensureTreeExtras(); /* tree 扩展字段迁移（loadData 与导入共用） */
      /* 把读到的数据（含时间戳）镜像写入 IndexedDB，完成旧数据迁移 */
      if (window.indexedDB) idbWrite(JSON.stringify({ t: Date.now(), d: JSON.stringify(appData) }));
    } else {
      appData.settings = Object.assign({}, defaultSettings);
    }
  } catch (e) {
    console.error('加载失败', e);
    appData.settings = Object.assign({}, defaultSettings);
  }
  sanitizeNumericSettings();
  /* ===== 收编后首次加载时，把历史散键值一次性搬进 appData.uiPrefs 并删旧键（幂等） ===== */
  try {
    migrateLegacyUiPrefs();
  } catch (_me) {
    console.error('[uiPrefs] 迁移失败', _me);
  }
  /* ★ 放行写盘的判据：
     ① 读到数据（parsed 非空）→ 放行；
     ② 存储里根本没有 key（真·全新用户）→ 放行；
     ③ 有 key 却读不出来（JSON 解析失败 / IndexedDB 异常）→ **不放行**。
        此时 appData 是空壳，放行就会把用户的数据抹成空 ——
        「暂时存不上」远好过「把原数据覆盖掉」，该修的是存储，不是覆盖它。 */
  _dataLoaded = !!parsed || !_sawRaw;
  /* 记住"载入时存储的版本时间戳"：之后若发现存储里的时间戳比它更新、且不是本窗口写的，
     就说明另一个窗口在我们之后写过盘，本窗口的内存已经过期（守卫 3）。 */
  if (bestT > 0) _lastWriteT = bestT;
  _lastNonEmptyScale = _dataScale(appData);
  /* 对象块同步：把「载入后的内容」定为基线（此前所有默认值/迁移都不算用户改动） */
  try { __objSigSnapshot(); } catch (_os) { if (window.__silent) window.__silent(_os, '01b:objSig'); }
  if (!_dataLoaded) {
    try {
      if (window.__errRep) window.__errRep.warn('load', '存储中有数据但读取失败，已暂停写盘以保护原数据');
    } catch (_e1) { if (window.__silent) window.__silent(_e1, '01b:loadData'); }
    try {
      UIFX.toast('⚠️ 数据读取异常，已暂停保存以保护原数据。请先导出备份或刷新重试');
    } catch (_e2) { if (window.__silent) window.__silent(_e2, '01b:loadData'); }
  }
}
/* ===== 历史散键 → appData.uiPrefs 一次性搬迁 =====
 * 老版本把同一状态分别存在 localStorage 副键（折叠/引导/歌单/剧情/角标/公告/旅程），
 * 收编后统一只认 appData.uiPrefs 与 appData.journey（主存储单真相）。
 * 本函数幂等：旧键不存在（已搬迁/全新用户）即 no-op。搬迁后立刻 removeItem，不留副本。
 * 注：AR_KEY / AUTO_BACKUP_KEY / IMPORTED_SCRIPTS_KEY 属大内容/独立副本，故意不搬。 */
function migrateLegacyUiPrefs() {
  let u = appData.uiPrefs;
  if (!u || typeof u !== 'object') {
    u = appData.uiPrefs = createDefaultAppData().uiPrefs;
  }
  function _read(k) {
    try {
      return TFStorage.read(k);
    } catch (e) {
      return null;
    }
  }
  function _drop(k) {
    try {
      TFStorage.remove(k);
    } catch (e) { if (window.__silent) window.__silent(e, '01b:_drop'); }
  }
  /* 1) 折叠记忆：{key: open} 原样搬入 foldPrefs */
  let _fold = _read('tomato_ui_fold_v1');
  if (_fold) {
    try {
      let _fo = JSON.parse(_fold);
      if (_fo && typeof _fo === 'object' && !Array.isArray(_fo)) {
        for (let _k in _fo) if (Object.prototype.hasOwnProperty.call(_fo, _k)) u.foldPrefs[_k] = _fo[_k];
      }
    } catch (e) { if (window.__silent) window.__silent(e, '01b:_drop'); }
    _drop('tomato_ui_fold_v1');
  }
  /* 2) 新手指引完成 */
  if (_read('tomato_guide_done') === '1') {
    u.guideDone = true;
    _drop('tomato_guide_done');
  }
  /* 3) 我的歌单 tracks */
  let _mypl = _read('bottle_mypl_tracks');
  if (_mypl) {
    try {
      let _mt = JSON.parse(_mypl);
      if (Array.isArray(_mt)) u.myplTracks = _mt;
    } catch (e) { if (window.__silent) window.__silent(e, '01b:_drop'); }
    _drop('bottle_mypl_tracks');
  }
  /* 4) 沉浸剧情最近主题 */
  let _story = _read('tomato_im_recent_themes');
  if (_story) {
    try {
      let _st = JSON.parse(_story);
      if (Array.isArray(_st)) u.storyRecent = _st;
    } catch (e) { if (window.__silent) window.__silent(e, '01b:_drop'); }
    _drop('tomato_im_recent_themes');
  }
  /* 5) M1 错误角标关闭 */
  if (_read('tomato_errbadge_off') === '1') {
    u.errBadgeOff = true;
    _drop('tomato_errbadge_off');
  }
  /* 6) 更新公告已读（ANN_VER='1'，语义=已读本版公告） */
  if (_read('tomato_jy_ann') === '1') {
    u.annSeen = true;
    _drop('tomato_jy_ann');
  }
  /* 7) 旅程状态兜底：主存储缺失时才认旧 JKEY（正常情况下主存储已是真相，此分支只防极端老档） */
  if (!appData.journey) {
    let _jraw = _read('tomato_journey_v1');
    if (_jraw) {
      try {
        let _j = JSON.parse(_jraw);
        if (_j && typeof _j.enabled === 'boolean') appData.journey = _j;
      } catch (e) { if (window.__silent) window.__silent(e, '01b:_drop'); }
    }
  }
  _drop('tomato_journey_v1');
  if (u.foldPrefs && typeof u.foldPrefs !== 'object') u.foldPrefs = {};
}
/* 防抖包装：300ms 内多次调用合并为一次，减少全量序列化 + 双写开销 */
let _saveTimer = null;
let _lsMirrorWarned = false;
let _jsonFailWarned = false;
/* 空写告警只提示一次，避免刷屏 */
let _emptyWriteBlocked = false;
/* [瓶子专注 · 作者 瓶子满天星 · ©2026 · MIT] */
/* 跨模块可变绑定的唯一写入口（ESM 的 import 绑定只读，外部不能直接赋值） */
function __setTodoToDeleteId(v) { todoToDeleteId = v; }

/* ===== 数据契约工具（2026-10-23）=============================================
 * 三项能力，服务于「将来接后端不用改业务代码」：
 *   newUid / 设备码   —— 记录级同步主键
 *   touchRecord      —— 记录级更新时间（LWW 判冲突的依据）
 *   tombstone        —— 删除墓碑（让服务端知道「这条被删了」，否则同步会复活）
 * 兼容策略：老数据没有这些字段，migrateDataContract() 按确定性规则补齐（幂等）。
 * ========================================================================== */
const TOMBSTONE_MAX = 2000;          /* 墓碑上限：超过按时间裁旧，避免无限增长 */
const DEVICE_TAG_KEY = 'tomato_device_tag';

/* 设备短码：同一个人两台设备同时创建记录时，把 uid 撞车概率再压一档。
   只用于 uid 后缀，不参与任何业务判断；取不到就退化成空串（uid 仍然唯一）。 */
function _deviceTag() {
  try {
    var v = TFStorage.read(DEVICE_TAG_KEY);
    if (!v || v.length < 3) {
      v = Math.random().toString(36).slice(2, 6);
      TFStorage.write(DEVICE_TAG_KEY, v);
    }
    /* 模块作用域下 window.__deviceTag 不会被 newUid 里的 typeof window 直接读到，
       所以显式挂上；普通 script 下这行等价于全局赋值，行为不变。 */
    window.__deviceTag = v;
    return v;
  } catch (e) {
    return '';
  }
}

/* 打更新戳：记录的「最后一次就地修改」时间。
   为什么不用 endTime：编辑一条三个月前的记录，endTime 还是三个月前，
   同步时会被判定为「服务端更新」而被覆盖 —— 用户改的内容凭空消失。 */
function touchRecord(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  obj.updatedAt = Date.now();
  /* 顺手入队（01b3_sync）：编辑 → 待推送。没有这一步，「离线改了但没联网」
     的记录上线后不会被发现 —— 全量比对既慢又可能把本地新值当成旧值。 */
  if (obj.uid && typeof enqueueChange === 'function') enqueueChange(obj.uid, _kindOfUid(obj.uid), 'upsert');
  return obj;
}

/* 子结构（todos[].subs / todos[].reminds / habits[].subs）改动的唯一写入口。
   ★ 为什么必须打在父上：子结构不是顶层集合，同步只认父的 uid+updatedAt；
     子任务改了自己有戳也没用 —— 报文里发的是「父待办快照」。
   ★ 为什么必须入队：没有 outbox 条目，PUSH 方向根本不会带上这条父待办。
   ★ 为什么不能只打戳不入队：父戳变了但没入队 = 本次同步不发它；
     等下一条无关记录把它带出去时，父戳已经比对方的旧，合并按 LWW 判 local 胜，
     对端永远收不到子任务 —— 这就是「连发起方都丢」那一类。
   childUid 只用于诊断日志（哪个子任务引起的），不参与任何判断。 */
function touchParentOfSub(parent, childUid) {
  if (!parent || typeof parent !== 'object') return parent;
  parent.updatedAt = Date.now();
  if (parent.uid && typeof enqueueChange === 'function') {
    enqueueChange(parent.uid, _kindOfUid(parent.uid), 'upsert');
  }
  return parent;
}

/* 必做清单的「这一天最后一次改」时间戳。mustDos 是 {日期: [条目]} 的映射，
   条目里没有时间戳，按日 LWW 只能靠这张旁表（mustDosAt）。
   ★ 这里**不入队**：出队由调用点自己的 enqueueChange('must_'+date,'mustdos','upsert') 负责，
     一个函数一件事 —— 两处都入队会让一次修改产生两条 outbox 记录。 */
function _touchMustDos(date) {
  if (!date) return 0;
  if (!appData.mustDosAt || typeof appData.mustDosAt !== 'object' || Array.isArray(appData.mustDosAt)) {
    appData.mustDosAt = {};
  }
  appData.mustDosAt[String(date)] = Date.now();
  return appData.mustDosAt[String(date)];
}

/* 墓碑裁剪：**先裁谁都不需要的**，不是一律按时间裁。
   为什么（第二轮评审 P1-8）：墓碑是「我跟对端说我删过这条」的唯一凭据。
   按时间裁 → 一台时钟快的设备（或一次批量删除）会把另一台设备还没收到的凭据挤掉，
   那一端于是永远不知道这条被删了 → 记录复活，而且**指纹看不出来**（墓碑不参与 equal）。
   规则（三档，写死）：
     ① 需要的 = 至少有一个已配对 peer 的 watermark 还没越过它（wm < deletedAt）；
     ② 不需要的（所有 peer 都越过了）先裁，裁多少都安全 —— 没人还要听这条消息；
     ③ 裁完仍超 TOMBSTONE_MAX：**一个需要的也不裁**（宁可暂时超上限，也不制造永久丢删除）；
        只有超过硬上限（4×）才回落成按时间裁 + 标记 tombLossy（给 UI 一个提示出口）。
   ★ 时钟域：watermark 是本机域、deletedAt 是本机写墓碑时的读数，同域直接比大小；
     从对端合并来的墓碑 deletedAt 属于对端域（§11.4 的已知混域问题，本轮不换算）。 */
const TOMBSTONE_HARD_MAX = TOMBSTONE_MAX * 4;
function _pruneTombstones() {
  var list = appData.tombstones;
  if (!Array.isArray(list) || list.length <= TOMBSTONE_MAX) return;
  var peers = (appData.syncPeers && typeof appData.syncPeers === 'object') ? appData.syncPeers : {};
  var wms = [];
  Object.keys(peers).forEach(function (k) {
    var p = peers[k];
    if (p && typeof p === 'object') wms.push(Number(p.watermark) || 0);
  });
  var needed = [], unneeded = [];
  for (var i = 0; i < list.length; i++) {
    var t = list[i];
    if (!t) continue;
    var d = Number(t.deletedAt) || 0;
    var stillNeeded = wms.some(function (w) { return w < d; });
    (stillNeeded ? needed : unneeded).push(t);
  }
  /* 没有配对设备时「谁都不需要」，但备份回灌仍然要靠墓碑挡住已删记录
     → 这一档必须保持改动前的行为（按时间保留最新 TOMBSTONE_MAX 条），
       否则用户一次大扫除后的下一次启动会把墓碑清空，旧备份一导入就复活。 */
  var out;
  if (!wms.length) {
    out = list.slice();
    out.sort(function (a, b) { return (a.deletedAt || 0) - (b.deletedAt || 0); });
    out = out.slice(-TOMBSTONE_MAX);
  } else {
    out = needed;                               /* ② 不需要的（所有 peer 都越过了）先裁掉 */
  }
  if (out.length > TOMBSTONE_HARD_MAX) {
    /* 硬上限兜底：说明有 peer 长期不同步。按时间裁，并把「丢删除」这件事记在案。 */
    out.sort(function (a, b) { return (a.deletedAt || 0) - (b.deletedAt || 0); });
    out = out.slice(-TOMBSTONE_MAX);
    try {
      if (window.__errRep) window.__errRep.warn('sync', 'tombs hard-trim n=' + list.length + ' keep=' + out.length);
    } catch (e) { if (window.__silent) window.__silent(e, '01b:tombstone'); }
  }
  appData.tombstones = out;
}

/* 写墓碑。同一条重复删除只更新时间，不重复追加（幂等：重复导入同一份备份不会膨胀）。 */
function tombstone(uid, kind) {
  if (!uid) return;
  if (!Array.isArray(appData.tombstones)) appData.tombstones = [];
  var now = Date.now();
  var hit = null;
  for (var i = 0; i < appData.tombstones.length; i++) {
    if (idEq(appData.tombstones[i] && appData.tombstones[i].uid, uid)) { hit = appData.tombstones[i]; break; }
  }
  if (hit) hit.deletedAt = now;
  else appData.tombstones.push({ uid: String(uid), kind: kind || 'record', deletedAt: now });
  /* 删除同样入队：服务端要知道「这条没了」，而不是「这边少一条」。 */
  if (typeof enqueueChange === 'function') enqueueChange(uid, kind || _kindOfUid(uid), 'delete');
  _pruneTombstones();
}

/* 墓碑并集：同 uid 保留更晚的 deletedAt。导入/合并时用 ——
   取并集而不是覆盖，否则「本机删过、备份里还在」的记录会被当成新增重新上传。 */
function mergeTombstones(a, b) {
  var map = {};
  var out = [];
  var push = function (x) {
    if (!x || !x.uid) return;
    var k = String(x.uid);
    var t = Number(x.deletedAt) || 0;
    if (map[k] === undefined) { map[k] = out.length; out.push({ uid: k, kind: x.kind || 'record', deletedAt: t }); }
    else if (t > out[map[k]].deletedAt) { out[map[k]].deletedAt = t; if (x.kind) out[map[k]].kind = x.kind; }
  };
  (Array.isArray(a) ? a : []).forEach(push);
  (Array.isArray(b) ? b : []).forEach(push);
  if (out.length > TOMBSTONE_MAX) {
    out.sort(function (x, y) { return x.deletedAt - y.deletedAt; });
    out = out.slice(-TOMBSTONE_MAX);
  }
  return out;
}