/*
 * 函数索引（TOC）：coinTxTypeLabel/coinTxNewId/coinTxMake/coinLedgerSum/coinLedgerDiff/coinTxUndoable/coinLedgerTrim/coinDurBase/coinStreakMult/coinEarnFinal
 */
// @layer: L0
/* ============================================================
 * pure_core_coin.js · 由 pure_core.js 第 62–208 行拆出（纯移动，不改逻辑）
 * 职责：金币账本与收益乘数链
 * ============================================================ */
/* ===== 金币账本（纯函数层） =====
   @see ARCHITECTURE-DECISIONS.md #5（金币 = 余额 + 流水）
   设计出处：HabitTrove 的货币模型 = **余额 + 流水**（{ balance, transactions[] }）。
   只存余额的货币**无法撤销、无法审计** —— 算错一次就永远说不清「这金币哪来的」。
   本项目：余额唯一真相仍是树对象的 coins 字段（一切既有读取路径不动），
   `coinLog` 是**加性旁路账本**，只为审计 / 撤销 / 对账服务，老存档没有它照常跑。
   本层不碰 appData 与 DOM，浏览器与 Node 同一份实现，直接可测（tools/tests/unit_pure.js）。
   ⚠️ 记账入口在 01d3（coinEarn / coinSpend），本层只做计算 —— 这就是「薄服务 + 纯函数下沉」。 */

/** 流水类型 → 中文标签（UI 与导出共用一份，不许各处手写字符串）。 */
const COIN_TX_TYPES = {
  opening: '期初结转',
  gift: '系统奖励',
  exchange: '周番茄兑换',
  daily: '每日任务',
  mystery: '神秘任务',
  fortune: '运势补偿',
  duration: '专注时长',
  mustdo: '必做三件事',
  signin: '每日签到',
  shop: '商店消费',
  prop: '道具卡',
  skin: '皮肤/壁纸',
  gacha: '抽奖',
  redeem: '奖励兑换',
  undo: '撤销回滚',
  migrate: '数据迁移',
  misc: '其他',
  goal: '目标奖励',
  train: '训练挑战'
};
function coinTxTypeLabel(type) {
  return COIN_TX_TYPES[String(type)] || String(type || '其他');
}
/* 流水 id 生成：时间戳 + 进程内自增序号（同毫秒多条也不会撞）。
   不用随机数 —— 便于测试复现；导入的旧流水带原 id，与本序列基本不会重号。 */
let __coinTxSeq = 0;
function coinTxNewId(now) {
  __coinTxSeq = (__coinTxSeq + 1) % 100000;
  return 'c' + String(Number(now) || Date.now()) + '-' + __coinTxSeq;
}
/** 造一条流水条目。amount 收入为正、支出为负。
    `after` = 记账后的余额（running balance）：余额一旦对不上，
    能从「哪一笔的 after 与下一笔推算对不上」直接定位。 */
function coinTxMake(o) {
  o = o || {};
  const at = Number(o.at) || Date.now();
  return {
    id: String(o.id != null ? o.id : coinTxNewId(at)),
    at: at,
    amount: Math.round(Number(o.amount) || 0),
    type: String(o.type || 'misc'),
    reason: String(o.reason || ''),
    after: Math.round(Number(o.after) || 0),
    undoOf: o.undoOf != null ? String(o.undoOf) : '',
    meta: o.meta && typeof o.meta === 'object' ? o.meta : null
  };
}
/** 账本累计（Σamount）。空值/非数组 → 0。 */
function coinLedgerSum(txs) {
  if (!Array.isArray(txs)) return 0;
  let s = 0;
  for (let i = 0; i < txs.length; i++) {
    s += Math.round(Number(txs[i] && txs[i].amount) || 0);
  }
  return s;
}
/** 对账：余额 − Σ流水 = 差额。0 = 平账（期初结转那笔就是让这个恒为 0）。 */
function coinLedgerDiff(txs, balance) {
  return Math.round((Number(balance) || 0) - coinLedgerSum(txs));
}
/** 这笔流水能不能撤：
    ① 撤销流水自身不能再撤；② 同一笔不能撤两次；③ 期初结转是基准不能撤；
    ④ 金额为 0 无意义。 */
function coinTxUndoable(txs, id) {
  if (!Array.isArray(txs) || id == null) return false;
  const sid = String(id);
  let hit = null;
  for (let i = 0; i < txs.length; i++) {
    if (String(txs[i] && txs[i].id) === sid) { hit = txs[i]; break; }
  }
  if (!hit || hit.undoOf) return false;
  if (hit.type === 'opening' || !Number(hit.amount)) return false;
  for (let j = 0; j < txs.length; j++) {
    if (String(txs[j] && txs[j].undoOf) === sid) return false;   /* 已撤过 */
  }
  return true;
}
/** 裁剪账本：只保留最近 max 条（返回新数组，不动原数组；max<=0 = 不裁）。
    裁剪只影响「能翻查到多久以前」，**余额不受任何影响**（余额是独立字段）。 */
function coinLedgerTrim(txs, max) {
  if (!Array.isArray(txs)) return [];
  const n = Math.floor(Number(max) || 0);
  if (n <= 0 || txs.length <= n) return txs.slice();
  return txs.slice(txs.length - n);
}

/* ===== 金币收益乘数链（纯函数层） =====
   @see ARCHITECTURE-DECISIONS.md #6（收益走乘数链，参数集中）
   设计出处：Level-Up-Life 的 calculateFinalXP —— 收益不写死成"一张奖励表 + 一串 if"，
   而是一条**乘数链**：final = round(base × streakMult × buffMult)，每项独立可调。
   好处三条：
     ① 新增一类加成 = 链上再加一个乘数项，既有分支一行不动；
     ② 调平衡只改 COIN_EARN_TUNING 一处（默认值的**单一出处**）；
     ③ 公式纯函数化 → 每个乘数与边界都能单测（tools/tests/unit_pure.js）。
   ★ 默认参数与改版前**数值等价**（STREAK_STEP = 0 即关闭连续加成），不动既有经济平衡：
     改版前是 24/48/86 分钟 → 1/3/6 金币，取最高档不叠加。 */
const COIN_EARN_TUNING = {
  /* 时长档位：从上往下第一个命中的 min 生效（= 取最高档、不叠加，与旧实现一致） */
  DUR_TIERS: [
    { min: 86, coins: 6 },
    { min: 48, coins: 3 },
    { min: 24, coins: 1 }
  ],
  STREAK_STEP: 0,      /* 连续天数每 1 天的加成（0.05 = 每天 +5%）。默认 0 = 与现状等价 */
  STREAK_CAP: 0.5,     /* 连续加成封顶（+50%，别让老玩家收益失控） */
  STREAK_MIN_DAYS: 3   /* 连续天数达到多少才起步 */
};
/** 时长档位基础金币（多数值 × 分钟数 → 取最高档）。 */
function coinDurBase(minutes, tiers) {
  const m = Number(minutes) || 0;
  const list = Array.isArray(tiers) && tiers.length ? tiers : COIN_EARN_TUNING.DUR_TIERS;
  for (let i = 0; i < list.length; i++) {
    if (m >= list[i].min) return list[i].coins;
  }
  return 0;
}
/** 连续加成乘数（×1 起，封顶）。step=0 → 恒为 1（关闭态，与旧数值等价）。 */
function coinStreakMult(days, step, cap, minDays) {
  const d = Math.max(0, Math.floor(Number(days) || 0));
  const s = step == null ? COIN_EARN_TUNING.STREAK_STEP : Number(step) || 0;
  if (!s) return 1;
  const mn = minDays == null ? COIN_EARN_TUNING.STREAK_MIN_DAYS : Number(minDays) || 0;
  if (d < mn) return 1;
  const c = cap == null ? COIN_EARN_TUNING.STREAK_CAP : Number(cap) || 0;
  return 1 + Math.min(s * (d - mn + 1), c);
}
/** 专注时长收益（乘数链入口）。o = { minutes, streakDays, buffMult, ...覆盖项 } */
function coinEarnFinal(o) {
  o = o || {};
  const base = coinDurBase(o.minutes, o.tiers);
  if (base <= 0) return 0;
  const mult =
    coinStreakMult(o.streakDays, o.streakStep, o.streakCap, o.streakMinDays) *
    Math.max(0, Number(o.buffMult) || 1);
  return Math.max(0, Math.round(base * mult));
}
