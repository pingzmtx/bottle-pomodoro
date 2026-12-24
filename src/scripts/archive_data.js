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
 * 函数索引（TOC）：ensureArchiveData/archiveLoad/archiveSave/archiveMigrateLegacy/archiveCommit/arSeedDate/archiveSeedExamplesIfEmpty/addRec/archiveUpsertProfile/archiveDeleteProfile/archiveUpsertRecord/archiveDeleteRecords（+9 更多）
 * ============================================================ */

var AR_LEGACY_KEY = 'bottle_archive_v4';
var AR_DEF_SET = { weekStart: 1, decimals: 1, goalFeedback: true, seedDemo: false, examplesSeeded: false };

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
function arPad(n) { return String(n).padStart(2, '0'); }
function arYmd(d) { return d.getFullYear() + '-' + arPad(d.getMonth() + 1) + '-' + arPad(d.getDate()); }
function arToday() { return arYmd(new Date()); }

/* ---------- 数据读取 helper ---------- */
function arProfile(id) {
  var a = ensureArchiveData();
  if (!a) return null;
  var hit = null;
  a.profiles.forEach(function (p) { if (p.id === id) hit = p; });
  return hit;
}
function arDimsOf(p) { return (p && p.dims && p.dims.length) ? p.dims : [{ id: '_d', name: '', target: null }]; }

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
