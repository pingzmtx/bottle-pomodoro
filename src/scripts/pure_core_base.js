/*
 * 函数索引（TOC）：getTodayStr/todoEyesOff/setHour12/clockHour12/_p2/fmtHM/fmtTime/fmtClockHM/fmtStampHM/calcPomos/isLogRecord/isAwakeRecord（+42 更多）
 */
// @layer: L0
/* ============================================================
 * pure_core_base.js · 由 pure_core.js 第 16–60, 209–904 行拆出（纯移动，不改逻辑）
 * 职责：日期/魔法常量 / 时间与番茄折算 / 日志合并 / id 与计划时间 / 四象限
 * ============================================================ */
function getTodayStr() {
  const d = new Date();
  const offset = d.getTimezoneOffset() * 60000;
  const localD = new Date(d.getTime() - offset);
  return localD.toISOString().split('T')[0];
}
/* 「这条计划今天先不看」：eyesOff 记的是那天本身（YYYY-MM-DD），不是时间戳、也不是布尔。
 * 为什么用日期而不是"隐藏开关 + 明天清空"：
 *   ① 不需要任何定时任务或"打开时先清理"的逻辑 —— 字符串不再相等，第二天自然回来；
 *   ② 翻到别的日子看（列表支持切日期）能给出正确结果，而不是"全局藏起来了"；
 *   ③ 存储只有一个日期串，不会随天数增长。
 * 语义边界：只管**看**，不碰数据 —— 不加完成记录、不改下次到期、不影响连续天数。
 * 与 hideDone / hideRepOff 的区别：那两个是全局开关（藏一整类），这个是针对单条。 */
function todoEyesOff(t, day) {
  if (!t || !t.eyesOff) return false;
  const want = String(day || getTodayStr()).slice(0, 10);
  return String(t.eyesOff).slice(0, 10) === want;
}
/* ===== 魔法数字常量 =====
 * 折算基准口径：1 个完整番茄 = 25 分钟有效专注（1500 秒）。
 * 红线：POMO_BASE_SECONDS 是「统计/成就/段位折算基准」，禁止改为读取用户自定义
 * 专注时长（settings.workDuration，可被用户调成非 25 分钟）——一旦跟随用户设置，
 * 历史按 25 分钟基准折算的口径全部断裂，见《劣质代码深度检查报告》附录 B 红线。
 * POMO_DEFAULT_MINUTES 与基准值相同但语义独立：它是「专注时长默认设置」（用户可改），
 * 仅用于各处的"默认/兜底"初始化，不参与折算。
 * MIN_FULL_MINUTES：完成弹窗「完整🍅」**可选**下限（01d finishTypePlanText 与 01c 完成
 * 选项 UI 的 15 分钟判定统一走它）。⚠️ 它只是「能不能选完整🍅」的线，
 * **不是默认选中的线**——默认线见下。
 *
 * 🍅 完整/半个 的默认口径：
 *   有效专注 **满 25 分钟（POMO_BASE_SECONDS）→ 默认「完整🍅」**；
 *   **不足 25 分钟 → 一律默认「半个🍅」（0.5）**，想记完整可在完成弹窗里自行选择
 *   （≥15 分钟即可选，选了就按 1 个起算，见 calcPomos）。
 *   理由：15 分钟档之类的短时段本来就跑不到 25 分钟，不该被默认当成完整番茄。 */
const POMO_BASE_SECONDS = 1500;
const POMO_DEFAULT_MINUTES = 25;
const MIN_FULL_MINUTES = 15;
const DAY_MS = 86400000;   /* 一天的毫秒数（日期跨天/区间计算通用） */
/* (已废弃) 「九成即完整🍅」= 25×0.9 = 22.5 分钟。曾用作完成弹窗**默认选中**
   「完整🍅」的判定线，于是 22.5~24.99 分钟的整番茄被记成 0.5 —— 文案说「完整」、
   账上给半个，自相矛盾（22.5~24.99 分钟的整番茄会被记成 0.5）。
   现行口径：不足 25 分钟默认「半个🍅」，完整由用户自选。此常量**不再参与任何判定**，
   仅保留定义以免外部脚本/旧测试读到 undefined。 */
const POMO_ALMOST_FULL_MINUTES = 22.5;
const COIN_EVERY_MINUTES = 15;       /* (补) 专注分钟 → 金币：每满 15 分钟 1 金币（与完整🍅门槛值相同但语义独立） */
/* ⏱ 时分显示的唯一入口（只用于「给人看」的文本）。
   默认 12 小时制（1–12，**不带「上午/下午」前缀**）；设置里关掉「12 小时制」则用 24 小时制。
   ⚠️ 存储、输入框、CSV/备份导出一律保持 24 小时制 —— 只有这里管显示。 */
let __H12 = true;                       /* 纯函数本文件内的唯一开关，由 setHour12() 从设置同步（不读 appData，保持本文件纯净） */
function setHour12(v) { __H12 = v !== false; return __H12; }
function clockHour12() { return __H12; }
function _p2(n) { n = String(n); return n.length >= 2 ? n : '0' + n; }
function fmtHM(h, m) {
  h = Number(h); m = Number(m);
  if (!isFinite(h) || !isFinite(m)) return '';
  if (!clockHour12()) return _p2(h) + ':' + _p2(m);
  /* 12 小时制：只保留 1–12 的钟点，**不印「上午/下午」前缀**。
     ⚠️ 这是**已知且刻意保留的取舍**：去掉前缀后 "7:31" 分不出是上午还是下午，
        0 点与 12 点也都显示 "12:xx"。用户明确要这个写法，不是漏改；
        要消除歧义只有切到 24 小时制（设置里的「12 小时制」开关）。
     小时不补零，与块内时段、日程轴同一写法（见 fmtTime / tbHourLabel）。 */
  let h12 = h % 12; if (h12 === 0) h12 = 12;
  return h12 + ':' + _p2(m);
}
function fmtTime(d) {
  return fmtHM(d.getHours(), d.getMinutes());
}
/* 把尾部带 "HH:MM" 的字符串（'14:00' 或 'YYYY-MM-DD HH:MM'）按当前时制转成显示文本 */
function fmtClockHM(v) {
  const s = String(v == null ? '' : v);
  const m = s.match(/(\d{1,2}):(\d{2})\s*$/);
  if (!m) return s;
  return fmtHM(+m[1], +m[2]);
}
/* 时间戳 → 本地 "9:05"（用于计划卡「实际开始/实际完成」这类快照展示） */
function fmtStampHM(ms) {
  if (!ms) return '';
  return fmtTime(new Date(ms));
}
/* 把时间戳/Date 转成本地 YYYY-MM-DD */function getDateStr(v) {
  let d = v instanceof Date ? v : new Date(v);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
/* 🍅 番茄折算（按 **用户在完成弹窗里选的类型** 算，不是按自动判定）：
   完整🍅 → 至少 1 个，超出部分按 时长/25 加（25min=1、37.5min=1.5、50min=2）；
   半个🍅 → 固定 0.5（简单档 10 分钟=半个 0.5）；未完成 → 0。
   ⚠️ 完整🍅 记 ≥1：选了「完整🍅」就是「跑完了一个整番茄」，账上必须是 1 个起，
   否则出现「完整🍅 ×0.5」的自相矛盾账。
   谁会被默认选成完整🍅 由 01c 完成弹窗决定（有效专注满 25 分钟才默认完整）。 */
function calcPomos(effSec, type) {
  if (type === 'incomplete') return 0;
  /* 「仅记录」不折算番茄（不是专注，不该进任何番茄账） */
  if (type === 'log') return 0;
  if (type === 'half') return 0.5;
  const sec = Math.max(0, effSec || 0);
  /* ×2/2 = 0.5 粒度：折算结果按半档递增（25min=1、37.5min=1.5、50min=2…） */
  const units = Math.floor((sec / POMO_BASE_SECONDS) * 2) / 2;
  /* **完整🍅 就是 1 个起，多出来的分钟数才往上加**：
     达「完整🍅」下限（MIN_FULL_MINUTES 15 分钟——也正是完成弹窗开放该选项的线）
     就至少记 1 个，更长才涨（25min=1、37.5min=1.5、50min=2）。
     原先一律 floor ⇒ 15~24.99 分钟（含「跑满 25 分钟但被打断几十秒」的，
     因为 effectiveSeconds = elapsed - totalInterruptSeconds）只记 0.5，
     与弹窗**默认选中「完整🍅」**的文案自相矛盾（整番茄会被记成 0.5）。
     15 分钟以下 UI 本就不给选「完整🍅」；那条路径（数据导入等）保留 0.5 兜底。 */
  if (sec >= MIN_FULL_MINUTES * 60) return Math.max(1, units);
  return Math.max(0.5, units);
}
/* 「仅记录」（type:'log'）：用户补记的非专注事项（例：去配眼镜）。
   只留在日志时间线里（可看、可编辑、可筛选），不折算番茄，也不进
   专注效率 / 专注时长 / 时长分布 / 最专注时段 / 段位积分 / 成就 / 番茄树 / 金币 / 连击。
   判断一律走本函数，别在别处手写 r.type === 'log'。 */
function isLogRecord(r) { return !!r && r.type === 'log'; }
/* 「清醒计时」（type:'awake'，0.8 新增）：原生侧记账、网页侧落库的一段"我在用某个 App"。
   **独立口径**（PRD §8-Q3 选 A、arch 风险 R-11）：不算番茄、不进专注分钟 / 专注效率 /
   平均专注时长 / 段位积分 / 成就 / 金币 / 连击，只作为记录留在时间线里可看可删。
   不加这条的话，"刷了 2 小时短视频"会被算进用户看了半年的「平均专注时长」——
   指标一变脸，他会先怀疑数据坏了，而不是去翻是哪条记录。
   判断一律走本函数，别在别处手写 r.type === 'awake'。 */
function isAwakeRecord(r) { return !!r && r.type === 'awake'; }
/* 计入「专注时长」的秒数 —— 未完成（incomplete）不计。
   未完成的语义就是「这一段没有产出专注成果」：番茄账上记 0，时长却照收，
   于是账本自相矛盾 —— 1 个完整🍅（25 分）+ 1 条 15 分未完成，页面写「专注 40 分钟」，
   而番茄只有 1 个（用户 2026-11-29 报的正是这一条）。
   记录本身仍保留 effectiveSeconds：日志里那条还写着「未完成 · 15 分钟」，
   他看得见自己坐过多久；这里只统一**汇总口径**（统计/日记/目标/成就/段位积分）。
   判断一律走本函数，别在各处手写 r.type === 'incomplete'。
   清醒计时同理（独立口径，见 isAwakeRecord）：它记的是"这段时间在某个 App 上"，
   不是"这段时间在专注"，混进专注时长就是把两件事加到一张账上。 */
function focusSeconds(r) {
  if (!r) return 0;
  if (isLogRecord(r) || r.type === 'incomplete') return 0;
  if (isAwakeRecord(r)) return 0;
  return Number(r.effectiveSeconds) || 0;
}
/* ===== 金币抽奖额度（唯一口径）=====
   额度**由 records 现算**：每 perDraw 个折算番茄换 1 次抽奖机会。
   为什么不存 lotteryCount 计数器：计数器是「发放瞬间写死」的，删掉/改掉记录都不会回收，
   于是「补记一条 → 删掉」即可无限刷次数。
   改成派生后，删记录 → 番茄总额回落 → 可用次数自动消失，天然对账。
   pomos 口径与发放端一致：发放端用 Math.round(折算番茄)，这里同样 round。 */
function lotteryQuotaOf(records, perDraw) {
  const per = Number(perDraw) > 0 ? Number(perDraw) : 2;
  let quota = 0;
  const list = records || [];
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    if (!r || typeof r !== 'object') continue;
    /* 走 getPomos 统一口径：不直接读 .pomos，老记录缺该字段时也能按类型折算 */
    const p = getPomos(r);
    if (!(p > 0)) continue; /* log / incomplete / interrupted 折算为 0 */
    quota += Math.round(p);
  }
  return Math.floor(quota / per);
}
/* 可用次数 = 额度 − 已抽掉数（used 单调递增，只增不减：删记录不退次数）。 */
function lotteryAvailFrom(records, used, perDraw) {
  const q = lotteryQuotaOf(records, perDraw);
  const u = Number(used) > 0 ? Math.floor(Number(used)) : 0;
  return Math.max(0, q - u);
}
/* ===== 树龄（陪伴天数）· 长线主轴 =====
   为什么要它：积分驱动的成长线（9 阶 → 年轮）取决于用户强度，
   1~4 年就会走完，之后十几年没有新节点。而「陪伴了多久」是不随强度缩水的
   确定性长线——**纯纪念与展示，不发任何奖励**（不给奖励，就不会长出新的可刷点）。 */
const TREE_AGE_TIERS = [
  { days: 100, name: '百日之木', icon: '🌱' },
  { days: 365, name: '一岁', icon: '🎂' },
  { days: 730, name: '两岁', icon: '🌿' },
  { days: 1095, name: '三载', icon: '🌳' },
  { days: 1825, name: '五载同行', icon: '🌲' },
  { days: 2555, name: '七年之木', icon: '🎋' },
  { days: 3650, name: '十年之树', icon: '🏔️' },
  { days: 5475, name: '十五载', icon: '⭐' },
  { days: 7300, name: '廿年古木', icon: '🌌' },
  { days: 10950, name: '三十载', icon: '🪐' }
];
/* 'YYYY-MM-DD' → 本地 0 点时间戳（不认格式返回 null，调用方兜 0） */
function dateStrToTs(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
  if (!m) return null;
  const t = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
  return isNaN(t) ? null : t;
}
function treeAgeDays(plantedStr, todayStr) {
  const a = dateStrToTs(plantedStr),
    b = dateStrToTs(todayStr);
  if (a === null || b === null) return 0;
  return Math.max(0, Math.round((b - a) / DAY_MS));
}
/* 完整周年数：按日历算（先比月、月同再比日），闰年不会漂 */
function treeAgeYears(plantedStr, todayStr) {
  const m1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(plantedStr || ''));
  const m2 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(todayStr || ''));
  if (!m1 || !m2) return 0;
  let y = Number(m2[1]) - Number(m1[1]);
  /* 先比月；月相同再比日（月差为 0 时才轮到日差） */
  const rest = Number(m2[2]) - Number(m1[2]) || Number(m2[3]) - Number(m1[3]);
  if (rest < 0) y -= 1;
  return Math.max(0, y);
}
/* 按天数反查档位定义（履历墙用 days 存，展示时要回查名字与图标） */
function treeAgeTierByDays(days) {
  const d = Math.floor(Number(days) || 0);
  for (let i = 0; i < TREE_AGE_TIERS.length; i++) if (TREE_AGE_TIERS[i].days === d) return TREE_AGE_TIERS[i];
  return null;
}
/* 日期加年（2/29 落到平年的 2/28；Date 会自动进位到 3/1，这里拉回来） */
function addYearsToDate(dateStr, n) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
  if (!m) return null;
  const mo = Number(m[2]),
    d = Number(m[3]);
  const dt = new Date(Number(m[1]) + (Number(n) || 0), mo - 1, d);
  if (isNaN(dt.getTime())) return null;
  if (dt.getMonth() !== mo - 1) dt.setDate(0);
  return getDateStr(dt);
}
/* 一段日期区间 [from, to) 的专注结账：番茄数 / 活跃天数 / 分钟数。
   年度回顾用它算「这一年」——只认记录，不引入任何新账本。 */
function rangeStatsFrom(records, fromStr, toStr) {
  const out = { pomos: 0, days: 0, minutes: 0 };
  const from = dateStrToTs(fromStr),
    to = dateStrToTs(toStr);
  if (from === null || to === null || to <= from) return out;
  const daySet = {};
  const list = records || [];
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    if (!r || isLogRecord(r)) continue; /* 仅记录不算专注 */
    const t = Number(r.startTime);
    if (!(t >= from && t < to)) continue;
    out.pomos += getPomos(r);
    out.minutes += focusSeconds(r) / 60;
    daySet[getDateStr(t)] = 1;
  }
  out.days = Object.keys(daySet).length;
  out.pomos = Math.round(out.pomos * 10) / 10;
  out.minutes = Math.round(out.minutes);
  return out;
}
/* 当前树龄档 + 下一档（供树面板显示进度用） */
function treeAgeTierOf(days) {
  const d = Math.max(0, Math.floor(Number(days) || 0));
  let cur = null,
    next = null;
  for (let i = 0; i < TREE_AGE_TIERS.length; i++) {
    if (d >= TREE_AGE_TIERS[i].days) cur = TREE_AGE_TIERS[i];
    else {
      next = TREE_AGE_TIERS[i];
      break;
    }
  }
  return { cur: cur, next: next, days: d };
}
/* 「有番茄」的记录（完整🍅 / 半个🍅）—— 与「仅记录」相对的另一半。
   森林（种树）与日志页「只看番茄」筛选**共用这一条口径**，不许各自再数一遍：
   未完成（incomplete）虽不是「仅记录」，但同样没产出番茄，不算数。 */
function isPomodoroRecord(r) { return getPomos(r) > 0; }
/* 记录类型的中文名：CSV 导出的表头全是中文，值也应该是中文（'log' 这种英文枚举读不懂） */
const RECORD_TYPE_LABELS = {
  full: '完整',
  half: '半个',
  incomplete: '未完成',
  log: '仅记录',
  awake: '清醒计时',
};
function typeLabel(t) { return RECORD_TYPE_LABELS[t] || (t == null ? '' : String(t)); }
/* CSV 单元格转义：换行折叠成空格（Excel 里单元格内换行会把行切乱）；
   含逗号或双引号的用双引号整体包住，内部引号翻倍。 */
function csvCell(v) {
  let s = v === null || v === undefined ? '' : String(v);
  s = s.replace(/[\r\n]+/g, ' ');
  /* ★ 公式注入防护（P2-25）：以 = + - @ 或制表符开头的单元格，Excel/WPS 打开会当公式求值
     （`=HYPERLINK(...)`、`=cmd|...` 一类）。前置一个单引号是最通用的"当文本"标记，
     导出文件在表格软件里显示时不带这个引号。 */
  if (/^[=+\-@\t]/.test(s)) s = "'" + s;
  /* ⚠️ 这里**刻意不用**带引号的字符类正则：tools/check_tomato_single_source.py 的
     strip_comments() 是个"够用的小状态机"（自带注释说明它不解析正则字面量），
     正则里出现引号会让它误判成"字符串开始"，于是**本文件此后的块注释全部不再被剥离** ——
     结果把别处注释里提到的字段名当成真代码报错。
     用 indexOf / split-join 表达同一件事，对状态机安全。 */
  if (s.indexOf(',') >= 0 || s.indexOf('"') >= 0) {
    s = '"' + s.split('"').join('""') + '"';
  }
  return s;
}
/* 子计划快照 → 一行文本，如「✓看周计划 ○制定计划」。
   planSubs 是 [{t:步骤名, d:是否完成}] 结构，直接 String() 只会得到 [object Object]。 */
function planSubsText(subs) {
  if (!Array.isArray(subs) || !subs.length) return '';
  return subs
    .map(function (s) {
      return (s && s.d ? '✓' : '○') + String((s && s.t) || '未命名');
    })
    .join(' ');
}
/* ===== 专注记录 → CSV 表格（**唯一定义处**）=====
   此前有两份各自维护的实现：设置页「手动导出全部记录」17 列、
   「记录清理前自动备份」14 列 —— 同一份数据两个结构，连「折算番茄」的算法都不同
   （一处走 getPomos 折算、一处直接读原始 pomos）。这份表统一两者，两边都取用，
   以后给 records 加字段只改这里一处。
   纯函数（不碰 DOM / 不碰存储），浏览器与 Node 单测共用同一份实现。
   返回 { head:[...], lines:[...] }；调用方自己拼 BOM、换行、文件名与落盘。
   兼容老记录：字段缺失一律输出空串，不报错、也不会串位。 */
function recordsCsvTable(recs) {
  const head = [
    '日期',
    '开始时间',
    '结束时间',
    '有效时长(分)',
    '折算番茄',
    '类型',
    '难度',
    '任务',
    '备注',
    '打断次数',
    '累计打断(秒)',
    '开始精力',
    '开始心情',
    '结束精力',
    '结束心情',
    '预计番茄',
    '实际番茄',
    /* ↓ 计划关联快照。前 17 列的顺序与取值不动 —— 外部表格可能已依赖列序；
       新列只在**末尾追加**，老记录取不到值就留空。 */
    '计划',
    '子任务',
    '标签',
    '四象限',
    '子计划进度',
    '计划ID'
  ];
  const list = Array.isArray(recs) ? recs : [];
  const lines = [head.join(',')];
  for (let i = 0; i < list.length; i++) {
    const r = list[i] || {};
    const sd = new Date(r.startTime || 0);
    const ed = new Date(r.endTime || r.startTime || 0);
    const hm = function (d) {
      return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    };
    const qm = r.quad ? quadMeta(r.quad) : null;
    lines.push(
      [
        getDateStr(sd),
        hm(sd),
        hm(ed),
        Math.round((Number(r.effectiveSeconds) || 0) / 60),
        fmtTomatoNum(getPomos(r)), /* 走「唯一读路径」，兼容无 pomos 的老记录 */
        typeLabel(r.type),
        r.difficulty || '',
        r.taskName || '',
        r.note || '',
        (r.interruptions && r.interruptions.length) || 0,
        Math.round(Number(r.totalInterruptSeconds) || 0),
        r.startEnergy || '',
        r.startMood || '',
        r.energy || '',
        r.mood || '',
        r.expectedPomodoros == null ? '' : r.expectedPomodoros,
        r.actualPomodoros == null ? '' : r.actualPomodoros,
        /* —— 以下为计划关联快照，老记录没有这些字段 —— */
        r.planTitle || '',
        r.subTitle || '',
        r.tag || '',
        qm ? qm.label : r.quad ? String(r.quad) : '',
        planSubsText(r.planSubs),
        r.todoId == null ? '' : r.todoId
      ]
        .map(csvCell)
        .join(',')
    );
  }
  return { head: head, lines: lines };
}
/* 读取记录折算番茄数（兼容历史记录无 pomos 字段） */
function pomosOf(r) {
  /* 「这条记录算几分」的唯一读路径：getPomos 与 getEffectiveFull（有效番茄折算）都从这里取。
     两处各写一份 full/half 映射的话，加类型或改分值就得改两遍，必然分叉。 */
  if (!r) return 0;
  if (r.pomos !== undefined && r.pomos !== null) return Number(r.pomos) || 0;
  return r.type === 'full' ? 1 : r.type === 'half' ? 0.5 : 0;
}
function getPomos(r) {
  return pomosOf(r);
}
/* 番茄点数显示：整数不带小数，小数保留 1 位 */
function fmtTomatoNum(n) {
  n = Math.max(0, n || 0);
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
/* 大数番茄：整数部分加千分位（12338 → '12,338'）。只用于**展示**，算术一律用原始数值。
   ★ 为什么不用「万」：累计卡是 `之前 + 今天 = 累计` 的一行账，压缩到万 →
     「1.23万 + 8 = 1.23万」两边相等，看起来像算错了。千分位保住个位，
     加号右侧永远能看出今天涨了多少；位数多了靠降字号解决（见 .ppc-num 的档位）。 */
function fmtPomoGrouped(n) {
  n = Math.max(0, Number(n) || 0);
  const s = fmtTomatoNum(n);
  const dot = s.indexOf('.');
  const int = dot < 0 ? s : s.slice(0, dot);
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (dot < 0 ? '' : s.slice(dot));
}
/* 时长单位自适应：满 60 分钟用「小时」（1 位小数，整数不带 .0），不到 1 小时仍用「分钟」。
   目的：长年累计的分钟数会撑出 6~8 位长数字（排不下、也没人读得懂），换算成小时后位数砍到 1/60。
   返回 {num: 显示用字符串, unit: '小时'|'分钟'}。 */
function fmtMinUnit(min) {
  min = Math.max(0, Math.round(Number(min) || 0));
  if (min < 60) return { num: String(min), unit: '分钟' };
  const h = Math.round(min / 6) / 10; /* = min/60，保留 1 位小数 */
  return { num: Number.isInteger(h) ? String(h) : h.toFixed(1), unit: '小时' };
}
/* 🍅 → 时间（分钟）：番茄账折出来的「专注时长」唯一口径（4🍅 = 100 分钟）。
   一律用 POMO_BASE_SECONDS 换算，禁止别处写死 25 —— 改基准时这里跟着变。
   ⚠️ 这是「番茄账换出来的时间」，与「记录的实际计时时长」是两个口径，展示时勿混。 */
function pomosToMinutes(p) {
  const n = Math.max(0, Number(p) || 0);
  return Math.round((n * POMO_BASE_SECONDS) / 60);
}
/* 深度净化外部数据（导入备份/剧本 JSON.parse 结果）。
   JSON.parse 产生的 __proto__ 是【自有数据属性】，经 Object.assign/展开合并时
   会走 [[Set]] 语义触发目标对象的 __proto__ setter → 原型被替换（原型污染），
   之后所有「读不存在键」的兜底逻辑都会读到污染值。
   对策：递归剔除 __proto__/constructor/prototype 三个危险键；返回新对象，不改入参。 */
function deepSanitize(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) {
    const a = [];
    for (let i = 0; i < v.length; i++) a.push(deepSanitize(v[i]));
    return a;
  }
  const o = {};
  for (const k in v) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    if (Object.prototype.hasOwnProperty.call(v, k)) o[k] = deepSanitize(v[k]);
  }
  return o;
}
/* 「本该是数组」的字段强行归一成数组 —— 只修形状，不丢条目。
   症状（用户 2026-11-29 报「点日记整页空白」）：传记字段变成了
   {"0":{…},"1":{…}} 这样的对象，而读取端写的是 `list = 该字段 || []` ——
   对象是 truthy，兜底不生效，下一行 `.map(...)` 直接 TypeError: list.map is not a function。
   来源是 0.6.18 及更早的同步层：数组被 Object.assign 按 key 摊平（见 sync.js 0.6.19 注释）。
   合并逻辑修好了，**已经摊平的老数据还留在盘上**，而加载期 `if (!该字段)` 的兜底
   判不出对象，于是永远修不回来 —— 只能靠这里。
   只管形状：数组原样（同一引用）；普通对象按 key 取值拼回数组（数字键按数值升序，
   其余按原顺序跟在后面）；其余一律 []。
   为什么不直接给 []：对象里装的是用户真写过的传记/成就/标签，丢形状不等于丢内容。
   ★ 字符串形态（备份被二次 JSON 编码成 "[{…}]"）这里**故意不解析**：
     本文件是零依赖纯函数层，JSON.parse 会被层级检查判成"依赖引擎的 parse"。
     那一段放在 engine_data 的 healAppArrays 里做（那里本来就允许 parse）。 */
function asArray(v) {
  if (Array.isArray(v)) return v;
  if (!v || typeof v !== 'object') return [];
  const num = [], other = [];
  Object.keys(v).forEach(function (k) { (/^\d+$/.test(k) ? num : other).push(k); });
  num.sort(function (a, b) { return Number(a) - Number(b); });
  return num.concat(other).map(function (k) { return v[k]; });
}
/* ===== 日志相邻记录合并（纯函数 · 只服务展示层）=====
 * 场景一：同一件任务连着做了两段（满 25 分钟结算后紧接着又开一轮），
 *         日志里是一行一条，读起来看不出「这其实是一整段」。
 * 场景二：补记时手滑把同一段时间记了两遍，列表里出现一条一模一样的幽灵记录。
 * 本函数只做「展示分组」，**一条记录都不碰、不改任何统计口径**：
 *   ① 去重：相邻且同任务名 + 同类型 + 起止时间都在 LOG_DUP_TOLERANCE_SEC 内
 *      → 判为同一段，只留先出现的那条（dropped 记原始多出来的条数，供界面标注）。
 *   ② 合并：相邻且同任务名 + 同一「类别」，且后一条开始 - 前一条结束 ≤ LOG_MERGE_GAP_SECONDS
 *      → 归为一组，时长与番茄数累加。
 *      **间隔可以是负数（轻微重叠）**：补记只填到分钟，前一段结束在 16:42:10、
 *      后一段从 16:42:00 起，天然重叠十几秒；旧写法要求 gap>=0 会把同一件事拆成两行。
 *      重叠容忍上限 LOG_MERGE_OVERLAP_TOL_SEC，超过就视为两件独立的事，不合并。
 *      类别只看「是不是补记（仅记录）」：同一件任务先跑完一个完整番茄、接着又补个半个 / 未完成，
 *      本来就是一整段；要求 type 完全相同会让它硬生生断成两行。
 *      混合类别时置 g.mixedTypes=true，交给渲染层在组头把各段的结算结果列清楚。
 * 「待补填」（pending）的记录一律不参与合并：它的起止时间还没确认。
 * 入参 records 是渲染顺序（startTime 降序）；返回同样降序的分组数组。 */
const LOG_MERGE_GAP_SECONDS = 30 * 60;
const LOG_MERGE_OVERLAP_TOL_SEC = 120;
const LOG_DUP_TOLERANCE_SEC = 60;
/* 合并只看粗粒度类别：专注类（完整/半个/未完成/打断）互相可续，补记(仅记录)单独一类。 */
function logMergeKind(type) {
  return type === 'log' ? 'log' : 'focus';
}
function mergeLogRecords(records) {
  const list = (records || [])
    .slice()
    .sort(function (a, b) { return (a.startTime || 0) - (b.startTime || 0); });
  const pomosOf = function (r) {
    if (typeof r.pomos === 'number') return r.pomos;
    return calcPomos(r.effectiveSeconds || 0, r.type);
  };
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    const name = r.taskName || '';
    const g = out.length ? out[out.length - 1] : null;
    if (g && !r.pending && !g.pending && g.taskName === name && logMergeKind(g.type) === logMergeKind(r.type)) {
      const last = g.segments[g.segments.length - 1];
      const dup =
        Math.abs((r.startTime || 0) - (last.startTime || 0)) <= LOG_DUP_TOLERANCE_SEC * 1000 &&
        Math.abs((r.endTime || 0) - (last.endTime || 0)) <= LOG_DUP_TOLERANCE_SEC * 1000;
      if (dup) {
        g.dropped++;
        continue;
      }
      /* 用整组的「最晚结束」而不是上一段的结束：段可能参差不齐，
         拿上一段比会把已经覆盖过去的时间当成空档。 */
      const gap = ((r.startTime || 0) - g.endTime) / 1000;
      /* gap 为负 = 两段在时间上重叠：补记只填到分钟，前一段 16:42:10 结束、
         后一段 16:42:00 开始，天然重叠十几秒 —— 那是同一件事写成两条，不是两件事。
         超过 LOG_MERGE_OVERLAP_TOL_SEC 的重叠才判为独立，不合并。 */
      if (gap <= LOG_MERGE_GAP_SECONDS && gap >= -LOG_MERGE_OVERLAP_TOL_SEC) {
        if (r.type !== g.type) g.mixedTypes = true;
        g.segments.push(r);
        g.endTime = Math.max(g.endTime, r.endTime || 0);
        g.effectiveSeconds += r.effectiveSeconds || 0;
        g.pomos += pomosOf(r);
        g.interruptCount += (r.interruptions && r.interruptions.length) || 0;
        continue;
      }
    }
    out.push({
      taskName: name,
      type: r.type,
      startTime: r.startTime || 0,
      endTime: r.endTime || 0,
      effectiveSeconds: r.effectiveSeconds || 0,
      pomos: pomosOf(r),
      segments: [r],
      dropped: 0,
      /* 组内出现不同结算结果（如 完整+半个）时置位：渲染层据此把各段结果列出来 */
      mixedTypes: false,
      interruptCount: (r.interruptions && r.interruptions.length) || 0,
      pending: !!r.pending
    });
  }
  out.sort(function (a, b) { return b.startTime - a.startTime; });
  return out;
}
/* ===== 「本轮」统计（纯函数 · 唯一真相是记录本身）=====
 * 「本轮：完整🍅 x｜半个🍅 y｜未完成 z」不能用 round 里三个自增数字：
 * 那样会和记录各算各的 —— 删掉日志、把类型改掉、导入备份之后数字不会跟着变
 * （出现「未完成 4」而列表里只剩 1 条这种对不上的情况）。
 * 数字与记录是同一件事，就必须只有一个来源：一律由记录现算，删 / 改 / 导入天然同步。
 * 本轮起点 startTs：长休息、结束本轮、间隔太久(TIMER_BUFFER) 时刷新，
 * 只保留 startTs 之后的记录。 */
function computeRoundStats(records, startTs) {
  const st = { full: 0, half: 0, incomplete: 0, lastFullEndTime: 0 };
  const from = Number(startTs) || 0;
  const list = records || [];
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    if (!r || isLogRecord(r)) continue; /* 仅记录不是专注，不进本轮 */
    if ((Number(r.startTime) || 0) < from) continue;
    if (r.type === 'full') {
      st.full++;
      const e = Number(r.endTime) || 0;
      if (e > st.lastFullEndTime) st.lastFullEndTime = e;
    } else if (r.type === 'half') {
      st.half++;
    } else if (r.type === 'incomplete') {
      st.incomplete++;
    }
  }
  return st;
}
/* ===== id 工具（内联 handler 安全嵌入 + 跨类型 id 容错比较）=====
 * 背景：记录/待办/习惯的 id 正常是 Date.now() 数字，但**备份文件与导入**
 * （01b applyBackupData / importData）会原样照搬外部 JSON，id 可能是字符串。
 * 两处后果：① 内联 handler 裸拼 `${x.id}` → 浏览器把 `rec_abc` 当变量名解析
 * （ReferenceError，菜单/删除按钮点了没反应）；② `x.id === id` 严格比较
 * 在 number vs "1759…" 时恒不相等 → 删除**静默失效**（不报错、删不掉）。
 * 修法：内联 handler 一律用 idArg() 安全嵌入；id 比较一律用 idEq() 容错。 */

/* 把 id 安全嵌进内联 handler 的 JS 字面量：数字原样返回，
 * 其余按「单引号字符串字面量」转义（先 & < 再引号，避免二次转义）。 */
function idArg(v) {
  if (typeof v === 'number' && isFinite(v)) return String(v);
  return "'" + String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/'/g, "\\'")
    .replace(/"/g, '&quot;') + "'";
}
/* id 容错比较：先严格相等，再字符串化兜底（跨类型 id 也能配对）。 */
function idEq(a, b) {
  if (a === b) return true;
  if (a === null || a === undefined || b === null || b === undefined) return false;
  return String(a) === String(b);
}
/* 在子任务数组里按 id 取一条；id 为空或找不到都返回 null。
   计时页「正在做哪条子任务」与记录回填共用，避免各写一遍 for 循环。 */
function findSubById(subs, id) {
  if (!subs || !subs.length || id === null || id === undefined || id === '') return null;
  for (let i = 0; i < subs.length; i++) if (idEq(subs[i] && subs[i].id, id)) return subs[i];
  return null;
}
/* ===== 计划「时间」纯函数：提醒=开始(remindAt) / 预计结束(estEnd) =====
 * 口径：把 N 个番茄排成时间线，专注与休息交替，据预计开始推出预计结束。
 *   [专注, 休息, 专注, 休息, ...]；第 i 段休息后是否长休＝ i 是否 longInterval 的整数倍
 *   （与 01c checkLongBreakTrigger 的口径一致：每完成 longInterval 个完整番茄后长休）。
 *   半个番茄（0.5 之类）排在最后，只占半个专注时长，后面不再接休息。
 * 时长一律读用户真实设置（workDuration/shortBreak/longBreak/longInterval），
 * 不写死 25 分钟——用户改专注时长，预计结束要跟着变。 */
function todoEstDurationMin(pomodoros, settings) {
  const pRaw = Number(pomodoros);
  if (!isFinite(pRaw) || pRaw <= 0) return 0;
  /* ★ 上限 999：用 for 循环逐个累加休息时，在计划框 / 新建弹窗里粘一个天文数字（比如 1e9）
     会把页面卡死。现在用公式一步算出，并在入口钳制上限，双保险。 */
  const p = Math.min(pRaw, 999);
  const s = settings || {};
  const wd = Number(s.workDuration) > 0 ? Number(s.workDuration) : POMO_DEFAULT_MINUTES;
  const sb = Number(s.shortBreak) >= 0 ? Number(s.shortBreak) : 5;
  const lb = Number(s.longBreak) >= 0 ? Number(s.longBreak) : 20;
  const iv = Math.max(1, Math.floor(Number(s.longInterval)) || 4);
  const fulls = Math.floor(p + 1e-9);   /* 整番茄个数（浮点误差兜底） */
  const frac = p - fulls;               /* 末尾零头（0.5 之类） */
  let mins = p * wd;                    /* 专注总时长（含零头） */
  /* 整番茄之间的休息（共 fulls-1 段，其中每 iv 番茄后为长休）——用公式一步算，不再 for 循环 */
  if (fulls > 1) {
    const gaps = fulls - 1;
    const longs = Math.floor(gaps / iv);
    mins += longs * lb + (gaps - longs) * sb;
  }
  /* 零头番茄之前的那段休息（第 fulls 个整番茄之后） */
  if (frac > 0 && fulls >= 1) mins += (fulls % iv === 0) ? lb : sb;
  return Math.round(mins);
}
/* "YYYY-MM-DD HH:MM" / "YYYY-MM-DDTHH:MM" → 本地 Date（非法返回 null） */
function parseLocalDT(s) {
  if (!s) return null;
  const m = String(s).trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), 0, 0);
  return isNaN(d.getTime()) ? null : d;
}
/* 本地时间加分钟，回 "YYYY-MM-DD HH:MM"（跨天/跨月自动进位；非法输入返回 ''） */
function addMinutesToLocal(dtStr, mins) {
  const d = parseLocalDT(dtStr);
  if (!d || !isFinite(Number(mins))) return '';
  d.setMinutes(d.getMinutes() + Math.round(Number(mins)));
  /* ★ 越界保护：分钟数过大时 Date 超出可表示范围，getFullYear() 全是 NaN，
     会吐出 "NaN-NaN-NaN NaN:NaN" 这种脏值直接显示在计划行上（normDT 的“脏值一律空串”约定被绕过）。 */
  if (isNaN(d.getTime())) return '';
  const out = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' + _hm24(d);
  return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(out) ? out : '';
}
/* 内部：24 小时制 "HH:MM" —— **专供生成落盘/比较用的数据串**。
   ★ 不要在这里用 fmtTime()：fmtTime 受「12 小时制」显示开关影响，
     一旦开关打开，normDT/addMinutesToLocal 会吐出 "2026-10-11 下午2:00" 这种脏串（数据损坏）。 */
function _hm24(d) {
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
/* 归一化时间串 → "YYYY-MM-DD HH:MM"（接受 T 或空格分隔；非法/空 一律 ''）。
   落盘、比较、显示统一走这里，界面上就不会再出现半截的脏值。 */
function normDT(s) {
  const d = parseLocalDT(s);
  if (!d) return '';
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' + _hm24(d);
}
/* "YYYY-MM-DD HH:MM" → <input type=datetime-local> 需要的 "YYYY-MM-DDTHH:MM" */
function dtToInput(s) {
  const n = normDT(s);
  return n ? n.replace(' ', 'T') : '';
}
/* 计划时间模型（唯一真相）：提醒时间 = 预计开始时间，两者本就是一个字段。
 *   auto  —— 是否「自动推算」态：有预计番茄数 且 有开始(提醒)时间 且 **用户没指定过结束**
 *   start —— 预计开始（= 提醒时间，已归一化）
 *   end   —— 预计结束：auto 时由番茄时长推算，否则取用户手填的 estEnd
 *   manual—— 结束时间是用户指定的（estEndManual）：哪怕有开始 + 番茄数也不自动算，
 *            免得「日程表点两格定的时段 / 手改的结束时间」被反算顶掉（用户实测过的 bug）。
 * 未标 manual 时（老数据一律如此）**优先自动推算**，用户手填的 estEnd 不参与显示、也不该落盘。 */
function todoEstAuto(t, settings) {
  /* 与 todoEstInfo 同源，避免「自动态」的判定在两处各写一遍后走偏 */
  return todoEstInfo(t, settings).auto;
}
/* 「预计时段」= 排期里的第一段。
 * 之后不再有「提醒 + 预计番茄自动推算结束」这回事：
 * 提醒是提醒，排期是排期，段的起止由用户自己画。
 * auto 恒为 false —— 保留字段只为不炸旧调用点（UI 里那些"自动推算"文案要一并删掉）。 */
function todoEstInfo(t, settings) {
  const b = todoBlocksOf(t, settings)[0];
  if (!b) return { auto: false, start: '', end: '', mins: 0, manual: true };
  const sm = tbHHMMToMin(b.start);
  const em = tbHHMMToMin(b.end);
  return {
    auto: false,
    start: b.start,
    end: b.end,
    mins: (sm != null && em != null && em > sm) ? em - sm : 0,
    manual: true
  };
}
/* 只要预计结束时间（大多数调用点用这个） */
function todoEstEnd(t, settings) {
  return todoEstInfo(t, settings).end;
}
/* 时长 → 预计番茄数：todoEstDurationMin 的反函数。取**不超过**该时长的最大番茄数（0.5 粒度），
   使「提醒时间 + 这些番茄排出来的时长」不会越过后一个时刻。
   不做除法：番茄时长不是固定值 —— 时间线里夹着短休/长休（见 todoEstDurationMin），
   直接除会算出一个结束时间越界的番茄数。
   返回 0 表示该时长排不下最小的半个番茄，调用方自行决定怎么落位。 */
function todoPomosForMinutes(mins, settings) {
  const m = Number(mins);
  if (!isFinite(m) || m <= 0) return 0;
  let best = 0;
  /* 上限 999 与 todoEstDurationMin 的入口钳制对齐，避免这里空转 */
  for (let p = 0.5; p <= 999; p += 0.5) {
    if (todoEstDurationMin(p, settings) <= m) best = p;
    else break;
  }
  return best;
}
/* ===== 计划「四象限」（重要/紧急 二维分类）=====
 * 只放分类本身（键 / 中文名 / 排序序 / 处理建议），不放任何 DOM 或配色 —— 配色属于视图层。
 * 排序序 = 数组下标，所以「按四象限排序」永远是 q1→q4，未分类垫底。 */
const TODO_QUADS = [
  { key: 'q1', label: '重要又紧急', short: '重要紧急', hint: '马上做' },
  { key: 'q2', label: '重要不紧急', short: '重要不急', hint: '排期做' },
  { key: 'q3', label: '紧急不重要', short: '紧急次要', hint: '尽快做' },
  { key: 'q4', label: '不重要不紧急', short: '例行杂事', hint: '有空做' }
];
/* 任意输入 → 合法象限键；认不出（含空、旧数据、脏串）一律 null = 未分类 */
function normQuad(v) {
  const s = v === null || v === undefined ? '' : String(v).trim().toLowerCase();
  for (let i = 0; i < TODO_QUADS.length; i++) if (TODO_QUADS[i].key === s) return s;
  return null;
}
/* 象限元信息；未分类返回 null（调用方自己决定怎么显示） */
function quadMeta(v) {
  const k = normQuad(v);
  if (!k) return null;
  for (let i = 0; i < TODO_QUADS.length; i++) if (TODO_QUADS[i].key === k) return TODO_QUADS[i];
  return null;
}
/* 排序权重：q1..q4 = 0..3，未分类 = 4（永远最后） */
function quadRank(v) {
  const k = normQuad(v);
  if (!k) return TODO_QUADS.length;
  for (let i = 0; i < TODO_QUADS.length; i++) if (TODO_QUADS[i].key === k) return i;
  return TODO_QUADS.length;
}
