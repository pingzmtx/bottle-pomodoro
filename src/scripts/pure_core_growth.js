/*
 * 函数索引（TOC）：forestTreeLevelOf/forestTreeOf/forestTreesPerRecord/forestFromRecords/forestMilestones/diaryMoodLevel/diaryMoodEmoji/diaryMoodText/clipText/diaryFieldAt/diaryListText/diaryEntriesText（+2 更多）
 */
// @layer: L0
/* ============================================================
 * pure_core_growth.js · 由 pure_core.js 第 3080–3341 行拆出（纯移动，不改逻辑）
 * 职责：森林长期养成 / 日记字段表
 * ============================================================ */
/* ===== 森林 · 长期养成（纯规则）=====
 * 借鉴 Forest：让人上瘾的不是「一棵树长到底」，而是**每次专注成功都往林子里多种一棵** ——
 * 单棵树迟早满级，林子才会一直扩张。
 *
 * 树的账（只此一份口径，视图层不许自己再数一遍）：
 *   ① **只有「有番茄」的记录才种树**（完整🍅 / 半个🍅）。仅记录不是专注、未完成没做成，
 *      都不该在林子里留下痕迹；按分钟数折算更糟 —— 那会把「挂着计时器发呆」种成大树。
 *   ② **一条记录 = 一次专注**，体格按这条记录的**真实时长**分档（见 FOREST_TREE_LEVELS）；
 *      超过 60 分钟的场次按 floor(分钟/30) 一次收 2~4 棵（见 forestTreesPerRecord）——
 *      「连着坐了 90 分钟」和「做了三个番茄」在林子里本来就该长得不一样。
 *   ③ 一天 = 一片地：按天分组只为「看得见日子」，不参与计数。
 * 数据从 records 推导（不新增存储），导出/导入天然带上。 */
/* 树种表：**这一次专注的真实时长**决定种出什么（借鉴 Forest「20 分钟以内长不出树」）。
 * 为什么不再按番茄数分档：番茄数只说得清「做了几个」，说不出「连续坐了多久」。
 * 数组必须按 atMin 升序写，取最高命中项。
 * ★ level 是**下标**，视图层（01eN）按它挑形状 —— 加档位必须同时加形状，否则会画成前一档。 */
const FOREST_TREE_LEVELS = [
  { atMin: 0, label: '幼苗', icon: '🌿', hint: '不到 10 分钟' },
  { atMin: 10, label: '灌木', icon: '🌱', hint: '10 分钟以上' },
  { atMin: 25, label: '成树', icon: '🌳', hint: '25 分钟以上' },
  { atMin: 60, label: '大树', icon: '🌲', hint: '60 分钟以上' }
];
/* 一条记录最多收几棵树：Forest 是 60-89 分钟 2 棵 / 90-119 分钟 3 棵，
 * 这里按 floor(分钟/30) 推并封顶 4 —— 再长也不该堆成一片，那样反倒看不出"这是一次专注"。 */
const FOREST_TREES_MAX = 4;
const FOREST_MILESTONES = [
  { trees: 10, label: '萌芽林' },
  { trees: 50, label: '小树林' },
  { trees: 100, label: '半亩林' },
  { trees: 365, label: '一年之林' },
  { trees: 1000, label: '郁郁葱葱' },
  { trees: 3000, label: '一片森林' }
];
/* 森林面板「最近 N 天小树」的窗口长度（视图层不写死这个数） */
const FOREST_RECENT_DAYS = 14;
/* 森林面板里一天最多竖着画几个树图标，多出来的折成「+N」（视图层不写死这个数） */
const FOREST_ICONS_PER_DAY = 6;
/* 一次专注的**分钟数** → 树的等级**下标**（0=幼苗 / 1=灌木 / 2=成树 / 3=大树）。
   视图层靠它决定画多大的树；单独给一个函数，免得渲染处去反查 emoji。 */
function forestTreeLevelOf(minutes) {
  const p = Number(minutes);
  if (!isFinite(p)) return 0;
  let idx = 0;
  for (let i = 0; i < FOREST_TREE_LEVELS.length; i++) if (p >= FOREST_TREE_LEVELS[i].atMin) idx = i;
  return idx;
}
/* 一次专注的分钟数 → 这棵树长什么样（永远返回一项，非 null） */
function forestTreeOf(minutes) {
  const p = Number(minutes);
  let hit = FOREST_TREE_LEVELS[0];
  if (!isFinite(p)) return hit;
  for (let i = 0; i < FOREST_TREE_LEVELS.length; i++) if (p >= FOREST_TREE_LEVELS[i].atMin) hit = FOREST_TREE_LEVELS[i];
  return hit;
}
/* 一次专注的分钟数 → 这条记录在林子里种下几棵树。
 * 不足 60 分钟只种 1 棵（哪怕它长成了大树）：一次专注就是「做出了一件事」；
 * 超过 60 分钟才有"一次坐太久，等于连做了几轮"的意思，才多给 —— 见 FOREST_TREES_MAX 的注释。 */
function forestTreesPerRecord(minutes) {
  const m = Number(minutes);
  if (!isFinite(m) || m < 60) return 1;
  return Math.min(FOREST_TREES_MAX, Math.floor(m / 30));
}
/* 专注记录 → 森林：每天一片地、地里有若干棵树，按日期升序。
   返回 [{ date, trees, pomoSum, minutes, icons:[图标…] }]，icons 按当天专注发生的先后排。
   ★ 聚合字段叫 pomoSum 而不是 pomos：`X.pomos` 这个写法被番茄门禁保留给
     「记录上的原始字段」（读它必须过 getPomos 兜底），聚合结果换个名字，两者不会混。 */
function forestFromRecords(records) {
  if (!Array.isArray(records)) return [];
  /* 先把「树」挑出来、排好序，再按天归片：records 的数组顺序并无保证
     （补记、导入都会打乱），直接按数组顺序 push 会让「今天第几棵」跟着数据顺序漂。 */
  const trees = [];
  records.forEach(function (r) {
    if (!r || r.startTime == null || !isPomodoroRecord(r)) return;
    const ts = Number(r.startTime);
    if (!isFinite(ts)) return;
    const sec = Number(r.effectiveSeconds) > 0
      ? Number(r.effectiveSeconds)
      : Math.max(0, Number(r.endTime) - ts) / 1000;
    const pomo = getPomos(r); /* ★ 唯一读路径：老记录没有 pomos 字段也能算对 */
    const mins = isFinite(sec) && sec > 0 ? sec / 60 : 0;
    /* 没有时长字段的记录（极老的导出、手改过的数据）按「1 个番茄 ≈ 25 分钟」折算，
       否则它会在林子里长成一株 0 分钟的幼苗 —— 明明做过，却比只做了 5 分钟还小。 */
    const effMin = mins > 0 ? mins : pomo * 25;
    const count = forestTreesPerRecord(effMin);
    trees.push({
      ts: ts,
      date: getDateStr(ts),
      pomo: pomo,
      icon: forestTreeOf(effMin).icon,
      level: forestTreeLevelOf(effMin),
      mins: mins,
      count: count
    });
  });
  trees.sort(function (a, b) { return a.ts - b.ts; });
  const byDay = {};
  const order = [];
  trees.forEach(function (t) {
    if (!byDay[t.date]) {
      byDay[t.date] = { date: t.date, trees: 0, pomoSum: 0, minutes: 0, icons: [], levels: [] };
      order.push(t.date);
    }
    const d = byDay[t.date];
    /* 棵树可能 >1（长场次）：各级数组按棵数补齐，视图层仍可按 icons/levels 一一对应地画 */
    for (let i = 0; i < t.count; i++) {
      d.trees += 1;
      d.icons.push(t.icon);
      d.levels.push(t.level);
    }
    d.pomoSum += t.pomo;
    d.minutes += t.mins;
  });
  return order
    .map(function (k) {
      const d = byDay[k];
      return {
        date: d.date,
        trees: d.trees,
        pomoSum: Math.round(d.pomoSum * 2) / 2, /* 半档对齐：写 1.5，不写 1.4999999 */
        minutes: Math.round(d.minutes),
        icons: d.icons,
        levels: d.levels /* 与 icons 一一对应的等级下标，供视图层画不同大小的树 */
      };
    })
    .sort(function (a, b) {
      return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    });
}
/* 已解锁的里程碑（按树数）；返回 [{...milestone, unlocked:boolean}]，保证顺序稳定 */
function forestMilestones(treeCount) {
  const n = Number(treeCount) || 0;
  return FOREST_MILESTONES.map(function (m) {
    return { trees: m.trees, label: m.label, unlocked: n >= m.trees };
  });
}
/* ============================================================
 * 日记 → 「一条日记里有什么」的字段表（总览/传记共用）
 * ============================================================
 * 为什么要有这张表：总览原把手写的 4 行 review + 1 行 feedback 焊在渲染函数里，日记后来加
 * 「🙏 感恩日记」总览就不知道 —— **字段清单散在渲染函数里，就是「新字段静默不显示」的成因**。
 * 现在只在这张表登记一次（未登记的走兜底）；纯函数，不碰 DOM/appData/存储。
 * 返回 { rows:[{label,text}], feedback, extra }：rows 登记字段｜feedback 反馈一行｜extra 未登记
 */
/* 登记顺序 = 总览上的显示顺序。clip 是「这一栏最多显示几个字」。 */
const DIARY_FIELD_SPEC = [
  { key: 'plan', label: '📝 今日计划', clip: 60 },
  { key: 'review.progress', label: '进步', clip: 50 },
  { key: 'review.shortcomings', label: '不足', clip: 50 },
  { key: 'review.improvements', label: '改进', clip: 50 },
  { key: 'review.other', label: '其他', clip: 50 },
  { key: 'gratitude.items', label: '🙏 感恩', clip: 40, list: true },
  /* 📔 今日日记（2026-12 独立模块）：entries 是 { t, text } 对象数组、mood 是 1~5 档数字 —— 直走 String()/diaryListText 会吐 [object Object] 与 "mood: 4" */
  { key: 'entries', label: '📔 今日日记', clip: 60, entries: true },
  { key: 'tags', label: '🏷️ 标签', clip: 40, list: true }
];
/* 这些顶层键**不算「没登记的新字段」**：不是给人看的正文，或已由 rows / feedback 表达过了。
   ★ uid/updatedAt（2026-11 多端同步元数据）必须登记，否则兜底会把它们当正文、总览多出「uid: diary_…」两行；mood/tags/entries 同理（已在 rows 里）。 */
const DIARY_NON_TEXT_KEYS = ['plan', 'planSnapshot', 'review', 'feedback', 'gratitude', 'uid', 'updatedAt', 'mood', 'tags', 'entries'];
/* 反馈栏的字段顺序与中文名（压成一行显示） */
const DIARY_FEEDBACK_SPEC = [
  { key: 'sleepTime', label: '睡' }, { key: 'wakeTime', label: '醒' },
  { key: 'sleepQuality', label: '睡眠' }, { key: 'mentalState', label: '精神' }
];
/* 心情 5 档（1 低落 … 5 开心）：emoji + 中文名只登记这一份 —— 日记页选心情、总览摘要、📊 分析页「🧠 情绪与身心」都读它。非法/缺省 → 0（没记，不补默认值）。 */
const DIARY_MOOD_EMOJI = ['', '😞', '😕', '😐', '🙂', '🤩'], DIARY_MOOD_WORD = ['', '低落', '有点累', '平静', '不错', '开心'];
function diaryMoodLevel(v) { const n = Math.round(Number(v) || 0); return n >= 1 && n <= 5 ? n : 0; }
function diaryMoodEmoji(v) { const n = diaryMoodLevel(v); return n ? DIARY_MOOD_EMOJI[n] : ''; }
function diaryMoodText(v) { const n = diaryMoodLevel(v); return n ? DIARY_MOOD_EMOJI[n] + ' ' + DIARY_MOOD_WORD[n] : ''; }
/* 截断：超长补省略号。中文按「字」算，不按字节 —— 这里只做显示，不参与统计。 */
function clipText(s, n) {
  const t = String(s == null ? '' : s);
  return !n || t.length <= n ? t : t.slice(0, n) + '…';
}
/* 按 'a.b' 取嵌套值，任一层缺失都返回 undefined（不抛） */
function diaryFieldAt(obj, path) {
  const parts = String(path || '').split('.');
  let v = obj;
  for (let i = 0; i < parts.length; i++) { if (v == null || typeof v !== 'object') return undefined; v = v[parts[i]]; }
  return v;
}
/* 数组 → 一行短句（逐条 trim 丢空，各自截断后用 · 连起来）。元素是对象（entries）取它的 text —— 不许吐 [object Object] */
function diaryListText(arr, clip) {
  if (!Array.isArray(arr)) return '';
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    const el = arr[i], t = String(el && typeof el === 'object' ? (el.text == null ? '' : el.text) : el == null ? '' : el).trim();
    if (t) out.push(clipText(t.replace(/\s*\n+\s*/g, ' '), clip));
  }
  return out.join(' · ');
}
/* 今日日记压成一行：N 条 · 🙂 不错 · 08:12 早读有点困…（什么都没记 → ''，不占行） */
function diaryEntriesText(arr, mood, clip) {
  const list = Array.isArray(arr) ? arr : [], bits = list.length ? [list.length + ' 条'] : [];
  const mt = diaryMoodText(mood); if (mt) bits.push(mt);
  const f0 = list.length ? list[0] : null, ft = f0 && typeof f0 === 'object' ? String(f0.text == null ? '' : f0.text).trim() : '';
  if (ft) bits.push(clipText((f0.t ? f0.t + ' ' : '') + ft.replace(/\s*\n+\s*/g, ' '), clip));
  return bits.join(' · ');
}
function diaryOverviewParts(d) {
  const entry = d && typeof d === 'object' ? d : {};
  const rows = [];
  for (let i = 0; i < DIARY_FIELD_SPEC.length; i++) {
    const f = DIARY_FIELD_SPEC[i];
    const raw = diaryFieldAt(entry, f.key);
    let text = '';
    if (f.entries) {
      text = diaryEntriesText(raw, entry.mood, f.clip);
    } else if (f.list) {
      text = diaryListText(raw, f.clip);
    } else {
      const s = String(raw == null ? '' : raw).trim();
      /* 多行正文压成一行：总览是「扫一眼」的地方，不是读日记的地方 */
      if (s) text = clipText(s.replace(/\s*\n+\s*/g, ' · '), f.clip);
    }
    if (text) rows.push({ label: f.label, text: text });
  }
  /* 今日反馈：只拼填过的项 */
  const fb = entry.feedback && typeof entry.feedback === 'object' ? entry.feedback : {};
  const bits = [];
  for (let i = 0; i < DIARY_FEEDBACK_SPEC.length; i++) {
    const f = DIARY_FEEDBACK_SPEC[i];
    const v = fb[f.key];
    const s = String(v == null ? '' : v).trim();
    if (s) bits.push(f.label + ' ' + clipText(s, 12));
  }
  const feedback = bits.length ? (fb.sleepDay === 'today' ? '🌙 ' : '😴 ') + bits.join(' · ') : '';
  /* 兜底：未登记的顶层字段。字符串/数组原样短显示，对象只报条数 ——
     目的不是排版好看，是「有东西就说有东西」，绝不再静默吞掉。 */
  const extra = [];
  const keys = Object.keys(entry);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (DIARY_NON_TEXT_KEYS.indexOf(k) >= 0) continue;
    const v = entry[k];
    if (v == null) continue;
    let text = '';
    if (typeof v === 'string') {
      const s = v.trim();
      if (s) text = clipText(s.replace(/\s*\n+\s*/g, ' · '), 40);
    } else if (Array.isArray(v)) {
      text = diaryListText(v, 20);
    } else if (typeof v === 'object') {
      const inner = Object.keys(v).length;
      if (inner) text = '（' + inner + ' 项）';
    } else {
      text = clipText(String(v), 20);
    }
    if (text) extra.push({ label: k, text: text });
  }
  return { rows: rows, feedback: feedback, extra: extra };
}
/* 双模导出 */
/* 记录级全局唯一 ID（数据契约，2026-10-23）。
   为什么不用 Date.now() 当唯一键：多端同时创建会撞车，同步时两条不同记录被当成同一条。
   形状：<prefix>_<时间base36>_<随机6位>[_<设备短码>]，对 UI 不透明，只做标识、不参与展示与排序。
   ★ 不替换现有数值 id：id 仍被 200+ 处引用（idArg / idEq / 排序 / URL 参数），
     只加并列字段，风险最小、收益一样。 */
function newUid(prefix) {
  var tag = (typeof window !== 'undefined' && window.__deviceTag) || '';
  return String(prefix || 'x') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8) + (tag ? '_' + tag : '');
}
