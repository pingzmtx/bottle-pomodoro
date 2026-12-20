// @layer: L1
/* ============================================================
 * 01fA · 档案数据层（2026-12-19）
 * 真源只有一个：appData.archive = {profiles, records, settings}。
 * 首次进入档案页若库为空则放入少量可删除的示例档案（examplesSeeded 标记只执行一次）；
 * 不做长期假数据注入，也不从原型 localStorage 自动灌数据。惰性初始化走 ensureArchiveData()，
 * 所以 engine_data.js 一行都不用改（文件已满行）；导出/导入沿用 backup_zip.js 的
 * 「遍历 appData 全键」与 normalizeBackupData 的「未知顶层键整块覆盖」，零改动。
 * 旧原型 localStorage['bottle_archive_v4'] 只在空库时一次性迁移，旧 key 不删除。
 * 层级：L1，只用 saveData（同层）+ 浏览器 API。
 * 函数索引（TOC）：ensureArchiveData/archiveLoad/archiveSave/archiveMigrateLegacy/archiveCommit/arSeedDate/archiveSeedExamplesIfEmpty/addRec/archiveUpsertProfile/archiveDeleteProfile/archiveUpsertRecord/archiveDeleteRecords（+35 更多）
 * ============================================================ */

var AR_LEGACY_KEY = 'bottle_archive_v4';
var AR_DEF_SET = { weekStart: 1, decimals: 1, goalFeedback: true, seedDemo: false, examplesSeeded: false };

/* 数据类型模板：只给名称/单位/汇总方式示例，不绑定图表（图表由用户自己选）。 */
var AR_KINDS = {
  count: { tpl: '计数', icon: 'hash', color: '#D98A1F', unit: '次', agg: 'sum', freq: 'day',
    desc: '做完一次记一笔，可以按天 / 周加总', examples: '刷题数、喝水、步数',
    presets: [['刷题数', '题', '学习'], ['喝水', '杯', '健康'], ['步数', '步', '健康']] },
  measure: { tpl: '测量', icon: 'ruler', color: '#2F9E6E', unit: '', agg: 'avg', freq: 'day',
    desc: '会上下浮动的数值，适合持续测量', examples: '体重、心率、体脂率',
    presets: [['体重', 'kg', '健康'], ['静息心率', '次/分', '健康'], ['体脂率', '%', '健康']] },
  score: { tpl: '评分', icon: 'star', color: '#E8553A', unit: '分', agg: 'avg', freq: 'month',
    desc: '给考试、成长或一次表现打分', examples: '成绩、成长分数',
    presets: [['成绩', '分', '学习', ['语文', '数学', '英语']], ['年度成长分数', '分', '成长']] },
  duration: { tpl: '时长', icon: 'clock', color: '#E0526B', unit: '分钟', agg: 'sum', freq: 'week',
    desc: '花了多少时间，按周期加总', examples: '运动量、专注时长、睡眠',
    presets: [['运动量', '分钟', '健康'], ['专注时长', '分钟', '学习']] },
  progress: { tpl: '进度', icon: 'target', color: '#5B6CE0', unit: '%', agg: 'last', freq: 'month',
    desc: '0–100 的完成度，可以配目标看进度', examples: '年度目标进度、项目进度',
    presets: [['年度目标进度', '%', '成长'], ['项目进度', '%', '工作']] },
  mood: { tpl: '状态', icon: 'smile', color: '#8B5CF6', unit: '分', agg: 'avg', freq: 'day',
    desc: '每天的心情、精力这类状态分', examples: '心情、精力、专注度',
    presets: [['心情', '分', '情绪'], ['精力', '分', '健康']] }
};

var AR_VIEWS = {
  line: { name: '折线', how: '看趋势变化' },
  bar: { name: '柱状', how: '看每期合计' },
  calendar: { name: '日历', how: '看打卡密度' },
  hist: { name: '分布', how: '看数值区间' },
  gauge: { name: '仪表', how: '看目标进度' }
};
var AR_VIEW_ORDER = ['line', 'bar', 'calendar', 'hist', 'gauge'];
var AR_PALETTE = ['#E8553A', '#5B6CE0', '#2F9E6E', '#D98A1F', '#8B5CF6', '#E0526B', '#0E8A9E', '#6B7280'];

/* 图标路径（复用原型的线性图标集，渲染成 inline SVG）。 */
var AR_ICONS = {
  plus: 'M12 5v14M5 12h14', back: 'M15 18l-6-6 6-6', close: 'M6 6l12 12M18 6L6 18',
  dots: 'M5 12h.01M12 12h.01M19 12h.01', check: 'M5 12.5l4.2 4.2L19 7',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.9L12 3.5z',
  heart: 'M12 20.2s-7.2-4.4-7.2-9.6A4.1 4.1 0 0112 7.4a4.1 4.1 0 017.2 3.2c0 5.2-7.2 9.6-7.2 9.6z',
  book: 'M12 6.2C9.8 4.7 7 4 4 4v14c3 0 5.8.7 8 2.2 2.2-1.5 5-2.2 8-2.2V4c-3 0-5.8.7-8 2.2zM12 6.2v14',
  pen: 'M4 20h4L19.5 8.5l-4-4L4 16v4zM14 6l4 4',
  flame: 'M12 3c1.2 3 4.5 4.5 4.5 8.5a4.5 4.5 0 01-9 0c0-1.8.8-3 1.5-4 0 1.8 1 3 2 3 0-3-1-5 1-7.5z',
  smile: 'M12 21a9 9 0 100-18 9 9 0 000 18zM8.5 14s1.3 2 3.5 2 3.5-2 3.5-2M9 9.5h.01M15 9.5h.01',
  award: 'M12 14a5 5 0 100-10 5 5 0 000 10zM8.5 13.5L7 21l5-2.5L17 21l-1.5-7.5',
  sparkles: 'M12 3l1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7L12 3zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z',
  chart: 'M3 17l5.5-5.5 4 4L21 7M21 7h-5M21 7v5',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16.2 16.2L21 21',
  trash: 'M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5',
  edit: 'M4 20h4L19.5 8.5l-4-4L4 16v4z',
  download: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14',
  calendar: 'M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1zM4 10h16M8 3v4M16 3v4',
  hash: 'M6 9h12M6 15h12M10 4L8 20M16 4l-2 16',
  ruler: 'M4 15.5L15.5 4 20 8.5 8.5 20 4 15.5zM8 14l1.5 1.5M11 11l1.5 1.5M14 8l1.5 1.5',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7.5V12l3.2 2',
  target: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16.5a4.5 4.5 0 100-9 4.5 4.5 0 000 9zM12 13.2a1.2 1.2 0 100-2.4 1.2 1.2 0 000 2.4z',
  bar: 'M5 20V11M12 20V5M19 20v-6',
  hist: 'M4 20h16M6 20v-6h3v6M9 20V8h3v12M12 20v-9h3v9M15 20V5h3v15',
  gauge: 'M4 16a8 8 0 0116 0M12 14l4.2-3.4',
  down: 'M6 9.2l6 6 6-6'
};

/* ---------- 默认结构（惰性，不改 engine_data.js） ---------- */
function ensureArchiveData() {
  if (!appData || typeof appData !== 'object') return null;
  var a = appData.archive;
  if (!a || typeof a !== 'object' || Array.isArray(a)) {
    a = { profiles: [], records: [], settings: Object.assign({}, AR_DEF_SET) };
    appData.archive = a;
    /* 惰性建的空档案不是本地改动：对齐同步基线（戳 0），否则首次落盘会打上 now，
       多端同步时用空库盖掉对端的档案。 */
    if (typeof __set__objSynced === 'function') __set__objSynced('archive', 0);
  }
  if (!Array.isArray(a.profiles)) a.profiles = [];
  if (!Array.isArray(a.records)) a.records = [];
  if (!a.settings || typeof a.settings !== 'object' || Array.isArray(a.settings)) a.settings = {};
  a.settings = Object.assign({}, AR_DEF_SET, a.settings);
  return a;
}

function archiveLoad() { return ensureArchiveData(); }
function archiveSave() { if (typeof saveData === 'function') saveData(); }

/* 旧原型数据一次性迁移：仅当 appData.archive 为空库且旧 key 存在且结构合法。
   旧 key 故意不删除（用户可自行回退），migratedFromLegacy 标记避免重复迁移。 */
function archiveMigrateLegacy() {
  var a = ensureArchiveData();
  if (!a || a.settings.migratedFromLegacy) return;
  if (a.profiles.length || a.records.length) return;
  var raw = null;
  try { raw = localStorage.getItem(AR_LEGACY_KEY); }
  catch (e) { if (window.__silent) window.__silent(e, 'archive:legacyRead'); }
  if (!raw) return;
  var d = null;
  try { d = JSON.parse(raw); }
  catch (e) { if (window.__silent) window.__silent(e, 'archive:legacyParse'); }
  if (!d || !Array.isArray(d.profiles)) return;
  a.profiles = d.profiles.slice();
  a.records = Array.isArray(d.records) ? d.records.slice() : [];
  a.settings = Object.assign({}, AR_DEF_SET, d.settings || {}, { migratedFromLegacy: true, seedDemo: false });
  archiveSave();
}

/* 原型适配层的整库提交入口：外部只把改好的 {profiles,records,settings} 交回来，
   由本 owner 统一写回 archive 域并落盘（数据域写权只留在这里）。 */
function archiveCommit(next) {
  var a = ensureArchiveData();
  if (!a || !next) return;
  a.profiles = Array.isArray(next.profiles) ? next.profiles.slice() : [];
  a.records = Array.isArray(next.records) ? next.records.slice() : [];
  a.settings = Object.assign({}, AR_DEF_SET, next.settings || {});
  archiveSave();
}

/* ---------- 首次进入示例（只在真正空库且从未播种时执行） ----------
 * 用户要求：进来不要什么都没有，先给几个可玩的例子。
 * 示例是普通档案/记录，用户可以编辑、单删或「清空全部档案」；清空后 examplesSeeded=true
 * 仍然保留，不会下次打开又冒出来。播种后把同步基线对齐到 0：示例不算本地「新改动」，
 * 避免新设备还没同步时用示例盖掉对端更早/更完整的真实档案；用户之后一改就会正常打戳同步。 */
function arSeedDate(offset) {
  var d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - offset);
  return arYmd(d);
}
function archiveSeedExamplesIfEmpty() {
  var a = ensureArchiveData();
  if (!a || a.settings.examplesSeeded) return false;
  if (a.profiles.length || a.records.length) return false;

  var profiles = [], records = [];
  function addRec(id, pid, date, vals, note) {
    records.push({ id: id, pid: pid, date: date, vals: vals, note: note || '' });
  }

  /* 1) 运动量：时长型、柱状、每日目标 30 分钟 */
  var sp = {
    id: 'ex_sport', kind: 'duration', icon: 'flame', agg: 'sum', createdAt: arSeedDate(29),
    name: '示例 · 运动量', unit: '分钟', cat: '示例', color: '#E0526B', freq: 'day', chart: 'bar',
    desc: '每天运动了多少分钟，按周加总看趋势', allowNegative: false,
    dims: [{ id: 'ex_sport_d', name: '', unit: '分钟', target: 30, tdir: 'ge' }]
  };
  profiles.push(sp);
  var sportVals = [38, 45, 32, 52, 28, 41, 36, 55, 34, 47, 30, 42, 39, 50, 33, 44, 27, 48, 35, 43, 31, 46, 40, 54, 29, 37, 49, 36, 33, 45];
  for (var i = 29; i >= 0; i--) {
    if (i === 17 || i === 8) continue;
    var sv = sportVals[29 - i];
    if (i === 0) sv = 42;
    addRec('ex_sport_r' + i, sp.id, arSeedDate(i), { ex_sport_d: sv }, i === 0 ? '晨跑 + 拉伸' : (sv >= 50 ? '户外长跑' : '日常训练'));
  }

  /* 2) 体重：测量型、折线、目标不超过 65 kg */
  var wp = {
    id: 'ex_weight', kind: 'measure', icon: 'ruler', agg: 'avg', createdAt: arSeedDate(34),
    name: '示例 · 体重', unit: 'kg', cat: '示例', color: '#2F9E6E', freq: 'day', chart: 'line',
    desc: '每隔一两天测一次，观察变化趋势', allowNegative: false,
    dims: [{ id: 'ex_weight_d', name: '', unit: 'kg', target: 65, tdir: 'le' }]
  };
  profiles.push(wp);
  var wave = [0, 0.2, -0.15, 0.1, -0.2, 0.15, -0.05, 0.25, -0.1, 0.05, -0.2, 0.1, -0.15, 0.2, 0, 0.1, -0.1, 0.05];
  for (var j = 0; j < 18; j++) {
    var off = 34 - j * 2;
    var wv = Math.round((70.4 - j * 0.24 + wave[j]) * 10) / 10;
    if (off === 0) wv = 66.2;
    addRec('ex_weight_r' + j, wp.id, arSeedDate(off), { ex_weight_d: wv }, j === 0 ? '开始记录' : (j % 4 === 0 ? '空腹称重' : ''));
  }

  /* 3) 读书：计数型、折线、每日目标 20 页 */
  var rp = {
    id: 'ex_read', kind: 'count', icon: 'book', agg: 'sum', createdAt: arSeedDate(20),
    name: '示例 · 读书', unit: '页', cat: '示例', color: '#D98A1F', freq: 'day', chart: 'line',
    desc: '每天读了多少页，按天累计', allowNegative: false,
    dims: [{ id: 'ex_read_d', name: '', unit: '页', target: 20, tdir: 'ge' }]
  };
  profiles.push(rp);
  for (var k = 20; k >= 0; k--) {
    if (k === 13 || k === 6) continue;
    var rv0 = 12 + ((k * 5 + 3) % 22);
    if (k === 0) rv0 = 26;
    addRec('ex_read_r' + k, rp.id, arSeedDate(k), { ex_read_d: rv0 }, k === 0 ? '睡前读了半小时' : '');
  }

  /* 4) 心情：状态型、分布图、每天 1–10 分 */
  var mp = {
    id: 'ex_mood', kind: 'mood', icon: 'smile', agg: 'avg', createdAt: arSeedDate(20),
    name: '示例 · 心情', unit: '分', cat: '示例', color: '#8B5CF6', freq: 'day', chart: 'hist',
    desc: '记录每天的状态分，看看分布', allowNegative: false,
    dims: [{ id: 'ex_mood_d', name: '', unit: '分', target: null }]
  };
  profiles.push(mp);
  for (var m = 20; m >= 0; m--) {
    if (m === 11 || m === 4) continue;
    var mv = 6 + ((m * 3 + 1) % 4);
    if (m === 0) mv = 8;
    addRec('ex_mood_r' + m, mp.id, arSeedDate(m), { ex_mood_d: mv }, '');
  }

  /* 5) 月考成绩：评分型 + 多分项，展示分项对比与合计表 */
  var ep = {
    id: 'ex_exam', kind: 'score', icon: 'award', agg: 'avg', createdAt: arSeedDate(120),
    name: '示例 · 月考成绩', unit: '分', cat: '示例', color: '#5B6CE0', freq: 'month', chart: 'line',
    desc: '多分项成绩，可对比语文 / 数学 / 英语走势', allowNegative: false,
    dims: [
      { id: 'ex_exam_cn', name: '语文', unit: '分', target: null },
      { id: 'ex_exam_math', name: '数学', unit: '分', target: null },
      { id: 'ex_exam_en', name: '英语', unit: '分', target: null }
    ]
  };
  profiles.push(ep);
  var examOff = [120, 90, 60, 30, 0];
  var examCn = [82, 85, 88, 90, 92], examMath = [76, 81, 84, 88, 93], examEn = [80, 83, 86, 85, 89];
  for (var e = 0; e < examOff.length; e++) {
    addRec('ex_exam_r' + e, ep.id, arSeedDate(examOff[e]),
      { ex_exam_cn: examCn[e], ex_exam_math: examMath[e], ex_exam_en: examEn[e] }, e === examOff.length - 1 ? '最近一次月考' : '');
  }

  archiveCommit({
    profiles: profiles,
    records: records,
    settings: Object.assign({}, a.settings, { examplesSeeded: true })
  });
  try { if (typeof __set__objSynced === 'function') __set__objSynced('archive', 0); }
  catch (e) { if (window.__silent) window.__silent(e, 'archive:seedSync'); }
  return true;
}

/* ---------- CRUD（全部经 appData.archive + saveData 单通道落盘） ---------- */
function archiveUpsertProfile(p) {
  var a = ensureArchiveData();
  if (!a || !p || !p.id) return;
  var i = -1;
  a.profiles.forEach(function (x, k) { if (x.id === p.id) i = k; });
  if (i < 0) a.profiles.push(p); else a.profiles[i] = p;
  archiveSave();
}

function archiveDeleteProfile(id) {
  var a = ensureArchiveData();
  if (!a) return;
  a.profiles = a.profiles.filter(function (p) { return p.id !== id; });
  a.records = a.records.filter(function (r) { return r.pid !== id; });
  archiveSave();
}

function archiveUpsertRecord(r) {
  var a = ensureArchiveData();
  if (!a || !r || !r.id) return;
  var i = -1;
  a.records.forEach(function (x, k) { if (x.id === r.id) i = k; });
  if (i < 0) a.records.push(r); else a.records[i] = r;
  archiveSave();
}

function archiveDeleteRecords(ids) {
  var a = ensureArchiveData();
  if (!a) return;
  var set = {};
  (ids || []).forEach(function (id) { set[id] = 1; });
  a.records = a.records.filter(function (r) { return !set[r.id]; });
  archiveSave();
}

/* ---------- 通用小工具 ---------- */
function arUid() { return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); }
function arEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function arPad(n) { return String(n).padStart(2, '0'); }
function arYmd(d) { return d.getFullYear() + '-' + arPad(d.getMonth() + 1) + '-' + arPad(d.getDate()); }
function arToday() { return arYmd(new Date()); }
function arIcon(name, size, sw) {
  size = size || 20; sw = sw || 1.9;
  var d = String(AR_ICONS[name] || '').split('M').filter(Boolean).map(function (x) { return '<path d="M' + x + '"/>'; }).join('');
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
}
function arRgba(hex, a) {
  var h = String(hex || '#999').replace('#', '');
  if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
  var n = parseInt(h, 16);
  if (isNaN(n)) return 'rgba(153,153,153,' + a + ')';
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}
function arSettings() { var a = ensureArchiveData(); return a ? a.settings : Object.assign({}, AR_DEF_SET); }
function arFv(v) {
  if (v == null || isNaN(v)) return '—';
  var d = arSettings().decimals, p = Math.pow(10, d), r = Math.round(v * p) / p;
  if (Math.abs(r - Math.round(r)) < 1e-9) return String(Math.round(r));
  return r.toFixed(d);
}

/* ---------- 数据读取 helper ---------- */
function arProfile(id) {
  var a = ensureArchiveData();
  if (!a) return null;
  var hit = null;
  a.profiles.forEach(function (p) { if (p.id === id) hit = p; });
  return hit;
}
function arSortProfiles(list) {
  return list.slice().sort(function (a, b) {
    var pa = a.pin ? 1 : 0, pb = b.pin ? 1 : 0;
    if (pa !== pb) return pb - pa;
    var oa = a.order == null ? 1e9 : a.order, ob = b.order == null ? 1e9 : b.order;
    if (oa !== ob) return oa - ob;
    return a.createdAt < b.createdAt ? -1 : (a.createdAt > b.createdAt ? 1 : 0);
  });
}
function arRecsOf(pid) {
  var a = ensureArchiveData();
  if (!a) return [];
  return a.records.filter(function (r) { return r.pid === pid; })
    .sort(function (a2, b2) { return a2.date < b2.date ? -1 : (a2.date > b2.date ? 1 : 0); });
}
function arDimsOf(p) { return (p && p.dims && p.dims.length) ? p.dims : [{ id: '_d', name: '', target: null }]; }
function arDimColor(p, i) {
  var ds = arDimsOf(p);
  if (ds.length <= 1) return p.color;
  if (i === 0) return p.color;
  var rest = AR_PALETTE.filter(function (c) { return c !== p.color; });
  return rest[(i - 1) % rest.length];
}
function arRV(r, dimId) {
  var v = r && r.vals ? r.vals[dimId] : null;
  return (v == null || isNaN(v)) ? null : v;
}
function arDimRecs(p, dim) {
  return arRecsOf(p.id).filter(function (r) { return arRV(r, dim.id) != null; });
}
function arDUnit(p, d) { return ((d && d.unit) || (p && p.unit) || ''); }
function arAggregate(vals, how) {
  if (!vals.length) return null;
  if (how === 'sum') return vals.reduce(function (a, b) { return a + b; }, 0);
  if (how === 'max') return Math.max.apply(null, vals);
  if (how === 'min') return Math.min.apply(null, vals);
  if (how === 'last') return vals[vals.length - 1];
  return vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
}
function arDimStats(p, dim) {
  var rs = arDimRecs(p, dim);
  if (!rs.length) return null;
  var vals = rs.map(function (r) { return arRV(r, dim.id); });
  var last = rs[rs.length - 1], prev = rs[rs.length - 2];
  return {
    n: rs.length, latest: arRV(last, dim.id), latestDate: last.date,
    delta: prev ? arRV(last, dim.id) - arRV(prev, dim.id) : null,
    avg: vals.reduce(function (a, b) { return a + b; }, 0) / vals.length,
    max: Math.max.apply(null, vals), min: Math.min.apply(null, vals)
  };
}
function arWeekStartOff(dow) { return arSettings().weekStart === 0 ? dow % 7 : (dow + 6) % 7; }
function arBucketKey(date, gran) {
  var seg = date.split('-').map(Number), y = seg[0], m = seg[1], d = seg[2];
  if (gran === 'day') return date;
  if (gran === 'month') return y + '-' + arPad(m);
  if (gran === 'year') return String(y);
  var dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - arWeekStartOff(dt.getUTCDay()));
  return 'W:' + dt.toISOString().slice(0, 10);
}
function arBucketLabel(key, gran) {
  if (gran === 'day') return key.slice(5).replace('-', '/');
  if (gran === 'month') return key.slice(2).replace('-', '/');
  if (gran === 'year') return key;
  var d = new Date(key.slice(2) + 'T00:00:00Z'), e = new Date(d);
  e.setUTCDate(e.getUTCDate() + 6);
  return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + '–' + (e.getUTCMonth() + 1) + '/' + e.getUTCDate();
}
function arDimSeries(p, dim, gran, from) {
  var map = {};
  arDimRecs(p, dim).forEach(function (r) {
    if (from && r.date < from) return;
    var k = arBucketKey(r.date, gran);
    if (!map[k]) map[k] = [];
    map[k].push(arRV(r, dim.id));
  });
  var keys = Object.keys(map).sort();
  return { keys: keys, values: keys.map(function (k) { return arAggregate(map[k], p.agg); }) };
}
function arSeriesKeys(per) {
  var out = [];
  per.forEach(function (x) { x.keys.forEach(function (k) { if (out.indexOf(k) < 0) out.push(k); }); });
  return out.sort();
}
function arFillKeys(specs, gran, from) {
  var mn = null, mx = null;
  specs.forEach(function (s) {
    var dims = s.combo || [s.dim];
    dims.forEach(function (d) {
      if (!d) return;
      arDimRecs(s.p, d).forEach(function (r) {
        if (from && r.date < from) return;
        if (!mn || r.date < mn) mn = r.date;
        if (!mx || r.date > mx) mx = r.date;
      });
    });
  });
  if (!mn) return [];
  var out = [];
  if (gran === 'day') {
    var d = new Date(mn + 'T00:00:00'), e = new Date(mx + 'T00:00:00'), guard = 0;
    while (d <= e && guard < 900) { out.push(arYmd(d)); d.setDate(d.getDate() + 1); guard++; }
  } else if (gran === 'week') {
    var dw = new Date(arBucketKey(mn, 'week').slice(2) + 'T00:00:00Z'), ew = new Date(mx + 'T00:00:00Z'), gw = 0;
    while (dw <= ew && gw < 300) { out.push('W:' + dw.toISOString().slice(0, 10)); dw.setUTCDate(dw.getUTCDate() + 7); gw++; }
  } else if (gran === 'month') {
    var y = Number(mn.slice(0, 4)), m = Number(mn.slice(5, 7)), ey = Number(mx.slice(0, 4)), em = Number(mx.slice(5, 7));
    while ((y < ey || (y === ey && m <= em)) && out.length < 120) { out.push(y + '-' + arPad(m)); m++; if (m > 12) { m = 1; y++; } }
  } else {
    for (var yy = Number(mn.slice(0, 4)); yy <= Number(mx.slice(0, 4)) && out.length < 40; yy++) out.push(String(yy));
  }
  return out;
}
function arHistBins(vals) {
  var rs = vals.slice().sort(function (a, b) { return a - b; });
  if (!rs.length) return { labels: [], counts: [] };
  var mn = rs[0], mx = rs[rs.length - 1];
  if (mx === mn) return { labels: ['全部 ' + arFv(mn)], counts: [rs.length] };
  var bins = Math.min(8, Math.max(3, Math.round(Math.sqrt(rs.length))));
  var w = (mx - mn) / bins, counts = new Array(bins).fill(0), labels = [];
  for (var i = 0; i < bins; i++) labels.push(arFv(mn + i * w) + '–' + arFv(i === bins - 1 ? mx : mn + (i + 1) * w));
  rs.forEach(function (v) { var k = Math.floor((v - mn) / w); if (k >= bins) k = bins - 1; if (k < 0) k = 0; counts[k]++; });
  return { labels: labels, counts: counts };
}
function arStreakDays() {
  var a = ensureArchiveData();
  if (!a) return 0;
  var set = {};
  a.records.forEach(function (r) { set[r.date] = 1; });
  var keys = Object.keys(set);
  if (!keys.length) return 0;
  var d = new Date();
  if (!set[arYmd(d)]) d.setDate(d.getDate() - 1);
  var n = 0;
  while (set[arYmd(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function arRecordedToday(p) {
  var t = arToday();
  return arRecsOf(p.id).some(function (r) {
    return r.date === t && arDimsOf(p).some(function (d) { return arRV(r, d.id) != null; });
  });
}
function arPeriodName(k) { return { day: '每天', week: '每周', month: '每月', year: '每年' }[k] || '每天'; }
function arGoalPeriod(p) { return p.tperiod || p.freq || 'day'; }
/* 目标判定：ge=达到 / le=不超过 / cnt=每期记够天数。目标字段保留兼容原型的 dims[].target/tdir。 */
function arGoalProgress(p, dim) {
  var t = dim.target;
  if (t == null || isNaN(t) || !t) return null;
  var dir = dim.tdir || 'ge', period = arGoalPeriod(p), key = arBucketKey(arToday(), period);
  var rs = arDimRecs(p, dim).filter(function (r) { return arBucketKey(r.date, period) === key; });
  if (dir === 'cnt') {
    var days = {};
    rs.forEach(function (r) { days[r.date] = 1; });
    var n = Object.keys(days).length;
    return { dir: dir, period: period, t: t, cur: n, pct: Math.round(Math.min(1, n / t) * 100), reached: n >= t };
  }
  if (!rs.length) return { dir: dir, period: period, t: t, cur: null, pct: 0, reached: false };
  var cur = arAggregate(rs.map(function (r) { return arRV(r, dim.id); }), p.agg);
  if (dir === 'le') {
    var hit = cur <= t;
    return { dir: dir, period: period, t: t, cur: cur, pct: hit ? 100 : Math.max(0, Math.round(t / cur * 100)), reached: hit };
  }
  return { dir: dir, period: period, t: t, cur: cur, pct: Math.max(0, Math.min(100, Math.round(cur / t * 100))), reached: cur >= t };
}
function arRangeFrom(k) {
  var days = { d7: 6, d30: 29, d90: 89 }[k];
  if (!days) return '';
  var d = new Date(); d.setDate(d.getDate() - days);
  return arYmd(d);
}

/* ---------- 档案扩展（2026-12-20）：关联习惯快照 / 解除关联 / 转为独立打卡（唯一写 archive 域） ---------- */
/* 把关联习惯当前的打卡日期写进 profile.habitCache（只存日期副本；习惯被删后作为只读降级来源）。
   返回是否真的写入/变更；习惯不存在或未关联时不动任何字段、不落盘。 */
function archiveSnapshotHabit(pid) {
  var a = ensureArchiveData();
  if (!a) return false;
  var p = arProfile(pid);
  if (!p || p.kind !== 'checkin' || p.habitId == null || p.habitId === '') return false;
  var habits = (typeof appData !== 'undefined' && appData && Array.isArray(appData.habits)) ? appData.habits : [];
  var hid = String(p.habitId);
  var exists = habits.some(function (h) { return h && String(h.id) === hid; });
  if (!exists) return false;
  var raw = (appData.habitLogs && Array.isArray(appData.habitLogs[p.habitId])) ? appData.habitLogs[p.habitId] : [];
  var dates = [];
  raw.forEach(function (d) {
    var s = String(d).slice(0, 10);
    if (s && dates.indexOf(s) < 0) dates.push(s);
  });
  dates.sort();
  var prev = p.habitCache;
  if (prev && prev.at === arToday() && Array.isArray(prev.dates) && prev.dates.join(',') === dates.join(',')) return false;
  p.habitCache = { dates: dates, at: arToday() };
  archiveSave();
  return true;
}
/* 解除关联（保留已有独立记录，只清 habitId / habitCache）。用于编辑档案把数据来源改回独立打卡。 */
function archiveHabitUnlink(pid) {
  var a = ensureArchiveData();
  if (!a) return false;
  var p = arProfile(pid);
  if (!p) return false;
  var changed = false;
  if (p.habitId != null) { delete p.habitId; changed = true; }
  if (p.habitCache != null) { delete p.habitCache; changed = true; }
  if (changed) archiveSave();
  return changed;
}
/* 降级转换：把 habitCache.dates 逐日展开成独立打卡记录（同日已有则跳过），清空关联字段后落盘。 */
function archiveConvertHabitToRecords(pid) {
  var a = ensureArchiveData();
  if (!a) return 0;
  var p = arProfile(pid);
  if (!p || p.kind !== 'checkin') return 0;
  var dates = (p.habitCache && Array.isArray(p.habitCache.dates)) ? p.habitCache.dates.slice() : [];
  var dims = arDimsOf(p);
  var dimId = dims[0].id;
  var existing = {};
  a.records.forEach(function (r) { if (r.pid === pid && r.date) existing[r.date] = 1; });
  var added = 0;
  dates.forEach(function (d) {
    var ds = String(d).slice(0, 10);
    if (!ds || existing[ds]) return;
    var vals = {}; vals[dimId] = 1;
    a.records.push({ id: 'cv_' + arUid(), pid: pid, date: ds, vals: vals, note: '' });
    existing[ds] = 1; added++;
  });
  delete p.habitId;
  delete p.habitCache;
  archiveSave();
  return added;
}
