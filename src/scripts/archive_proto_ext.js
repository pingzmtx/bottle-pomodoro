/*
 * 函数索引（TOC）：arcExtKind/arcKindMeta/arcIsExt/arcIsStar/arcStarGlyphs/arcStarText/arcViewsFor/arcDefaultChart/arcHabitById/arcHabitName/arcHabitState/arcHabitDates（+32 更多）
 */
// @layer: L1
/* ============================================================
 * 01fD · 档案扩展（工程实现）：新增 kind / view 元数据 + 加载期桥 + 关联习惯派生读取
 * 依据 docs/current/档案扩展-架构设计-20261220.md：
 *   · 不改 archive_proto_core.js（799 行已到上限）：新 kind / view 用 Object.assign 桥进
 *     KINDS / VIEWS / VIEW_HINT，VIEW_ORDER.push('timeline','pie')；
 *   · 关联习惯的打卡不物化进 db.records，读时由 arcRecsOf(pid) 派生，写只经 UIFX.toggleHabit；
 *   · habitCache 只由 archive_data.js 的 archiveSnapshotHabit 写；
 *   · 本文件属引擎层（archive_proto_* 统一口径），不调 UI 文件函数、不写 appData 任何域。
 * ============================================================ */
'use strict';
/* ---------- 新 kind / 新 view 元数据 ---------- */
const ARC_KIND_EXT = {
  checkin: { tpl: '打卡', icon: 'check', color: '#2F9E6E', unit: '天', agg: 'sum', freq: 'day', chart: 'calendar',
    desc: '每天点一下，记录有没有做到', examples: '早睡、喝水、读书',
    presets: [['早睡打卡', '天', '健康'], ['喝水打卡', '天', '健康'], ['读书打卡', '天', '学习']] },
  text: { tpl: '文字', icon: 'pen', color: '#5B6CE0', unit: '', agg: 'last', freq: 'day', chart: 'timeline',
    desc: '随手记下想法、摘抄或一段日记，一天可以记多条', examples: '读书摘抄、今日随记、灵感碎片',
    presets: [['读书摘抄', '', '学习'], ['今日随记', '', '生活'], ['灵感碎片', '', '创作']] },
  choice: { tpl: '单选', icon: 'list', color: '#D98A1F', unit: '', agg: 'last', freq: 'day', chart: 'pie',
    desc: '每次从固定选项里选一个，看各选项占比', examples: '咖啡类型、午餐吃什么、出行方式',
    presets: [['咖啡类型', '', '饮食', [], ['拿铁', '美式', '手冲', '不喝']],
      ['午餐类型', '', '饮食', [], ['米饭', '面条', '轻食', '外卖']]] },
  checklist: { tpl: '清单', icon: 'check', color: '#0E8A9E', unit: '', agg: 'sum', freq: 'day', chart: 'calendar',
    desc: '每天勾选完成的事项，看完成率与密度', examples: '今日习惯清单、出门清单、复盘清单',
    presets: [['今日习惯清单', '', '生活', [], ['早起', '喝水', '运动', '早睡']],
      ['出门清单', '', '生活', [], ['钥匙', '耳机', '钱包', '雨伞']]] },
  event: { tpl: '事件', icon: 'award', color: '#8B5CF6', unit: '', agg: 'last', freq: 'year', chart: 'timeline',
    desc: '记下值得纪念的里程碑与事件', examples: '读完一本书、第一次旅行、拿到证书',
    presets: [['读完一本书', '', '成长'], ['里程碑事件', '', '成长'], ['旅行记录', '', '生活']] }
};
const ARC_VIEW_EXT = {
  timeline: { name: '时间线', how: '按时间看记录' },
  pie: { name: '环形', how: '看各项占比' }
};
const ARC_HINT_EXT = {
  timeline: '按时间倒序排成一条线；长文会折叠 3 行，点「展开全文」可看完整内容',
  pie: '每个扇区是一个选项的占比；中间数字是总条数，下方排行看具体次数'
};
Object.assign(KINDS, ARC_KIND_EXT);
Object.assign(VIEWS, ARC_VIEW_EXT);
Object.assign(VIEW_HINT, ARC_HINT_EXT);
VIEW_ORDER.push('timeline', 'pie');

/* ---------- kind / view 判定 ---------- */
function arcExtKind(k) { return Object.prototype.hasOwnProperty.call(ARC_KIND_EXT, k); }
function arcKindMeta(k) { return KINDS[k] || null; }
function arcIsExt(p) { return !!(p && arcExtKind(p.kind)); }
function arcIsStar(p) { return !!(p && p.kind === 'score' && p.rateMode === 'stars'); }
/* 五星展示：★★★☆☆ · 3 星（值仍存 1–5 的 nums，不改数据格式） */
function arcStarGlyphs(v) { const n = Math.max(0, Math.min(5, Math.round(Number(v) || 0))); return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n); }
function arcStarText(v) { return arcStarGlyphs(v) + ' · ' + Math.max(0, Math.min(5, Math.round(Number(v) || 0))) + ' 星'; }
/* 某个档案可用的图表/视图（旧 6 型保持原 5 种） */
function arcViewsFor(p) {
  const k = p && p.kind;
  if (k === 'checkin') return ['calendar', 'bar', 'gauge'];
  if (k === 'text' || k === 'event') return ['timeline'];
  if (k === 'choice') return ['pie', 'bar'];
  if (k === 'checklist') return ['calendar', 'bar'];
  return ['line', 'bar', 'calendar', 'hist', 'gauge'];
}
function arcDefaultChart(kind) {
  const k = KINDS[kind];
  const list = arcViewsFor({ kind: kind });
  if (k && k.chart && list.indexOf(k.chart) > -1) return k.chart;
  return list[0] || 'line';
}

/* ---------- 习惯联动（只读 appData.habits / habitLogs / habitSkips） ---------- */
function arcHabitById(hid) {
  if (hid == null || hid === '') return null;
  const hs = (typeof appData !== 'undefined' && appData && Array.isArray(appData.habits)) ? appData.habits : [];
  for (let i = 0; i < hs.length; i++) { if (hs[i] && String(hs[i].id) === String(hid)) return hs[i]; }
  return null;
}
function arcHabitName(p) { const h = arcHabitById(p && p.habitId); return h ? (h.name || '') : ''; }
/* 关联态：'ok' 有效 / 'missing' 习惯已删（只读快照） / 'none' 独立打卡 */
function arcHabitState(p) {
  if (!p || p.kind !== 'checkin' || p.habitId == null || p.habitId === '') return 'none';
  return arcHabitById(p.habitId) ? 'ok' : 'missing';
}
function arcHabitDates(p) {
  if (!p) return [];
  const st = arcHabitState(p);
  if (st === 'ok') {
    const arr = (typeof appData !== 'undefined' && appData && appData.habitLogs) ? appData.habitLogs[p.habitId] : null;
    if (!Array.isArray(arr)) return [];
    const out = [];
    arr.forEach(d => { const s = String(d).slice(0, 10); if (s && out.indexOf(s) < 0) out.push(s); });
    return out;
  }
  if (st === 'missing' && p.habitCache && Array.isArray(p.habitCache.dates)) {
    return p.habitCache.dates.map(d => String(d).slice(0, 10)).filter(Boolean);
  }
  return [];
}
function arcSkipSet(hid) {
  const out = new Set();
  if (hid == null || hid === '') return out;
  const sk = (typeof appData !== 'undefined' && appData && appData.habitSkips) ? appData.habitSkips[hid] : null;
  if (Array.isArray(sk)) sk.forEach(d => out.add(String(d).slice(0, 10)));
  return out;
}
function arcOpts(p) { return (p && Array.isArray(p.opts)) ? p.opts : []; }
function arcOptName(p, id) {
  const os = arcOpts(p);
  for (let i = 0; i < os.length; i++) { if (String(os[i].id) === String(id)) return os[i].name || ''; }
  return '已删除选项';
}
function arcOptColor(p, id) {
  const os = arcOpts(p);
  for (let i = 0; i < os.length; i++) { if (String(os[i].id) === String(id)) return PALETTE[i % PALETTE.length]; }
  return arcC('#B9B2A9', '#6D6979');
}

/* ---------- 派生记录：只在返回数组里存在，绝不写回 db.records ---------- */
function arcRecsOf(pid) {
  const p = pf(pid);
  if (!p) return db.records.filter(r => r.pid === pid).sort((a, b) => a.date < b.date ? -1 : (a.date > b.date ? 1 : 0));
  if (p.kind !== 'checkin') return db.records.filter(r => r.pid === pid).sort((a, b) => a.date < b.date ? -1 : (a.date > b.date ? 1 : 0));
  const st = arcHabitState(p);
  if (st === 'ok' || st === 'missing') {
    const dimId = dimsOf(p)[0].id;
    const dates = arcHabitDates(p).slice().sort();
    return dates.map(d => { const vals = {}; vals[dimId] = 1; return { id: 'h:' + pid + ':' + d, pid: pid, date: d, vals: vals, note: '', __derived: 1 }; });
  }
  return db.records.filter(r => r.pid === pid).sort((a, b) => a.date < b.date ? -1 : (a.date > b.date ? 1 : 0));
}

/* ---------- 关联打卡写入：唯一写入口是 UIFX.toggleHabit（ui_habit），随后快照 ---------- */
let ARC_HABIT_BUSY = false;
function arcHabitToggle(pid, date, force) {
  const p = pf(pid);
  if (!p || p.kind !== 'checkin') return false;
  const st = arcHabitState(p);
  if (st === 'missing') { toast('关联的习惯已删除，已转只读快照'); return false; }
  if (st !== 'ok') return false;
  const ds = date || todayStr();
  if (ds > todayStr()) { toast('不能打卡未来日期'); return false; }
  if (ARC_HABIT_BUSY) return false;
  ARC_HABIT_BUSY = true;
  try {
    UIFX.toggleHabit(p.habitId, ds);
    if (typeof archiveSnapshotHabit === 'function') archiveSnapshotHabit(pid);
  } catch (e) {
    ARC_HABIT_BUSY = false;
    if (window.__silent) window.__silent(e, 'archive:habitToggle');
    return false;
  }
  ARC_HABIT_BUSY = false;
  if (!force) render(false);
  return true;
}
/* 进入档案页后为所有关联中的 checkin 档案刷新快照（调用点为 archive_data 的唯一写入口） */
function arcSnapshotHabits() {
  if (typeof archiveSnapshotHabit !== 'function') return;
  (db.profiles || []).forEach(p => {
    if (p.kind === 'checkin' && p.habitId != null && p.habitId !== '') archiveSnapshotHabit(p.id);
  });
}

/* ---------- 打卡统计：连续天数（跳过日不断链）/ 本月 X/Y / 完成率 ---------- */
function arcCheckinStats(p) {
  const st = arcHabitState(p);
  const dimId = dimsOf(p)[0].id;
  const dates = new Set();
  recsOf(p.id).forEach(r => { if (r.date && rv(r, dimId) != null) dates.add(r.date); });
  const skips = st === 'ok' ? arcSkipSet(p.habitId) : new Set();
  const now = new Date();
  const today = todayStr();
  const cur = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let d = new Date(cur);
  if (!dates.has(today)) d.setDate(d.getDate() - 1);
  let streak = 0, guard = 0;
  while (guard++ < 3660) {
    const k = ymd(d);
    if (dates.has(k)) streak++;
    else if (skips.has(k)) { /* 跳过日：不计完成、不断连续 */ }
    else break;
    d.setDate(d.getDate() - 1);
  }
  const ym = today.slice(0, 7);
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  let monthDone = 0, monthDue = 0;
  for (let i = 1; i <= daysInMonth; i++) {
    const k = ym + '-' + pad(i);
    const done = dates.has(k);
    if (done) monthDone++;
    if (k <= today && (!skips.has(k) || done)) monthDue++;
  }
  return {
    streak: streak, monthDone: monthDone, monthDue: monthDue,
    rate: monthDue ? Math.round(monthDone / monthDue * 100) : 0,
    todayDone: dates.has(today), total: dates.size, dates: dates, skips: skips
  };
}

/* ---------- CSV「内容」列与派生行展开 ---------- */
function arcRecordContent(p, r) {
  if (!p || !r) return '';
  const d = (r && r.data) ? r.data : {};
  if (p.kind === 'text' || p.kind === 'event') return d.text ? String(d.text) : '';
  if (p.kind === 'choice') return d.optionId != null ? arcOptName(p, d.optionId) : '';
  if (p.kind === 'checklist') {
    const ids = Array.isArray(d.optionIds) ? d.optionIds : [];
    return ids.map(id => arcOptName(p, id)).filter(Boolean).join(' / ');
  }
  if (p.kind === 'checkin') return (p.habitId != null && p.habitId !== '') ? '打卡（习惯）' : '';
  return '';
}
/* 导出前把关联打卡的派生行补进列表；已在列表里的派生行原样保留（不重复补），
   存储的关联态旧记录不导出（与展示/统计口径一致：关联态只看习惯）。 */
function arcCsvExpand(records, scopePid) {
  const list = Array.isArray(records) ? records : [];
  const out = [];
  const hasDerived = {};
  list.forEach(r => {
    const p = pf(r.pid);
    if (p && p.kind === 'checkin' && arcHabitState(p) !== 'none') {
      if (r.__derived) { out.push(r); hasDerived[p.id] = 1; }
      return;
    }
    out.push(r);
  });
  const isFull = list === db.records;
  const scope = (scopePid == null ? '' : String(scopePid));
  db.profiles.forEach(p => {
    if (p.kind !== 'checkin' || arcHabitState(p) === 'none') return;
    if (scope && String(p.id) !== scope) return;
    if (hasDerived[p.id]) return;
    const has = list.some(r => r.pid === p.id);
    if (!isFull && !scope && !has) return;
    arcRecsOf(p.id).forEach(r => out.push(r));
  });
  return out;
}
function arcTagList(p) {
  const seen = [];
  recsOf(p.id).forEach(r => {
    const ts = (r.data && Array.isArray(r.data.tags)) ? r.data.tags : [];
    ts.forEach(t => { const s = String(t || '').trim(); if (s && seen.indexOf(s) < 0) seen.push(s); });
  });
  return seen;
}
function arcMonthCount(p, ym) {
  const key = ym || todayStr().slice(0, 7);
  return recsOf(p.id).filter(r => String(r.date || '').slice(0, 7) === key).length;
}
function arcChoiceCounts(p) {
  const os = arcOpts(p);
  const counts = {};
  os.forEach(o => { counts[String(o.id)] = 0; });
  let total = 0, del = 0;
  recsOf(p.id).forEach(r => {
    if (!r.data || r.data.optionId == null) return;
    total++;
    const k = String(r.data.optionId);
    if (Object.prototype.hasOwnProperty.call(counts, k)) counts[k]++;
    else del++;
  });
  const rows = os.map(o => ({ id: o.id, name: o.name || '', count: counts[String(o.id)] || 0, deleted: false }));
  if (del > 0) rows.push({ id: '__deleted', name: '已删除选项', count: del, deleted: true });
  rows.sort((a, b) => b.count - a.count || (a.deleted ? 1 : (b.deleted ? -1 : 0)));
  return { rows: rows, total: total };
}

/* ---------- 管理：按分类分组（首页 / 排序弹层共用） ---------- */
function arcSortGroups(list) {
  const map = new Map();
  (list || []).forEach(p => {
    const k = p.cat || '其他';
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(p);
  });
  return Array.from(map.entries()).map(pair => ({ cat: pair[0], items: pair[1] }));
}

/* ---------- 新建 / 编辑保存（5 种新 kind） ---------- */
function arcFieldNum(v) {
  const n = parseFloat(String(v == null ? '' : v).replace(',', '.'));
  return (isNaN(n) || n <= 0) ? null : Math.round(Math.abs(n) * 100) / 100;
}
function arcHabitPickHtml(d, editId) {
  const cur = (d && d.habitId != null) ? String(d.habitId) : '';
  const habits = (typeof appData !== 'undefined' && appData && Array.isArray(appData.habits)) ? appData.habits : [];
  const chips = habits.map(h => {
    const linked = db.profiles.find(x => x.id !== editId && x.kind === 'checkin' && x.habitId != null && String(x.habitId) === String(h.id));
    const on = cur === String(h.id);
    return '<button class="chip ' + (on ? 'on' : '') + '" data-arc="habpick" data-hid="' + esc(String(h.id)) + '"' + (linked && !on ? ' disabled' : '') + '>' +
      esc(h.name || '习惯') + (linked && !on ? '（已被「' + esc(linked.name) + '」关联）' : '') + '</button>';
  }).join('');
  return '<div class="fld"><span>数据来源 <i>独立打卡或关联一个已有习惯</i></span>' +
    '<div class="chips wrap" id="habPick">' +
      '<button class="chip ' + (!cur ? 'on' : '') + '" data-arc="habpick" data-hid="">独立打卡</button>' + chips +
    '</div><em class="hint">关联后与习惯模块共用同一份打卡记录、双向同步；一个习惯只能被一份档案关联' +
      (habits.length ? '' : '（还没有习惯，可先去习惯页建一个）') + '</em></div>';
}
function arcOptsBlock(d) {
  const os = (d && Array.isArray(d.opts)) ? d.opts : [];
  const rows = os.length ? '<div class="dim-edit">' + os.map((o, i) =>
    '<span class="de-row opt-row">' +
      '<i class="opt-no">' + (i + 1) + '</i>' +
      '<input class="de-name" data-on="' + i + '" value="' + esc(o.name || '') + '" placeholder="选项名" maxlength="12">' +
      '<button class="de-x" data-arc="optup" data-i="' + i + '" aria-label="上移" ' + (i === 0 ? 'disabled' : '') + '>↑</button>' +
      '<button class="de-x" data-arc="optdn" data-i="' + i + '" aria-label="下移" ' + (i === os.length - 1 ? 'disabled' : '') + '>↓</button>' +
      '<button class="de-x" data-arc="optdel" data-i="' + i + '" aria-label="删除选项">' + ic('close', 13, 2.5) + '</button>' +
    '</span>').join('') + '</div>' : '';
  return '<div class="fld"><span>选项 <i>至少 1 个；改名不会丢历史记录</i></span>' + rows +
    '<div class="dim-add"><input id="optIn" class="txt" placeholder="如 拿铁，填好点添加" maxlength="12"><button data-arc="optadd">添加</button></div>' +
    '<em class="hint">点 ↑ ↓ 调顺序；删除选项后，旧记录会保留并显示为「已删除选项」</em></div>';
}
function arcSaveExtProfile(d, editId, base) {
  const kind = d && d.kind;
  if (!arcExtKind(kind)) return false;
  const name = String(d.name || '').trim();
  if (!name) { toast('先给档案起个名字'); const elN = $('#cName'); if (elN) elN.focus(); return true; }
  const editing = !!editId;
  const old = editing ? pf(editId) : null;
  if (editing && !old) { S.editId = null; nav({ view: 'home' }); return true; }
  let opts = [];
  if (kind === 'choice' || kind === 'checklist') {
    const seen = new Set();
    opts = (d.opts || []).map(o => ({ id: (o && o.id) || uid(), name: String((o && o.name) || '').trim() }))
      .filter(o => o.name && (!seen.has(o.name) && (seen.add(o.name), true)));
    if (!opts.length) { toast('至少添加 1 个选项'); return true; }
  }
  let habitId = '';
  if (kind === 'checkin') {
    habitId = (d.habitId == null) ? '' : String(d.habitId);
    if (habitId !== '') {
      const h = arcHabitById(habitId);
      if (!h) { toast('选择的习惯已不存在'); return true; }
      const dup = db.profiles.some(x => x.id !== editId && x.kind === 'checkin' && x.habitId != null && String(x.habitId) === habitId);
      if (dup) { toast('这个习惯已被另一份档案关联'); return true; }
      habitId = h.id;
    }
  }
  if (!editing && db.profiles.some(x => x.name === name)) {
    toast('已经有同名档案了，换个名字吧'); const elN = $('#cName'); if (elN) elN.focus(); return true;
  }
  const k = KINDS[kind] || KINDS.measure;
  const allowed = arcViewsFor({ kind: kind });
  const chart = allowed.indexOf(d.chart) > -1 ? d.chart : arcDefaultChart(kind);
  const fields = Object.assign({}, base || {}, {
    name: name, unit: (d.unit || '').trim(), cat: (d.cat || '').trim() || '其他',
    color: d.color || k.color, freq: d.freq || k.freq, chart: chart,
    desc: (d.desc || '').trim(), allowNegative: false
  });
  let dims = [];
  if (kind === 'checkin') {
    const oldDim = editing ? dimsOf(old)[0] : null;
    const tgt = arcFieldNum(d.target);
    dims = [{ id: (oldDim && oldDim.id) ? oldDim.id : uid(), name: '', unit: (oldDim && oldDim.unit) || undefined,
      target: tgt, tdir: (oldDim && oldDim.tdir) || undefined }];
  }
  if (editing) {
    Object.assign(old, fields);
    old.kind = kind;
    old.icon = d.icon || old.icon;
    old.agg = d.agg || old.agg;
    old.dims = dims;
    if (kind === 'choice' || kind === 'checklist') old.opts = opts;
    if (kind === 'checkin') {
      const prev = (old.habitId == null) ? '' : String(old.habitId);
      const next = (habitId == null) ? '' : String(habitId);
      if (prev !== next) {
        if (next !== '') { old.habitId = habitId; delete old.habitCache; }
        else if (typeof archiveHabitUnlink === 'function') archiveHabitUnlink(old.id);
        else { delete old.habitId; delete old.habitCache; }
      }
    }
    S.editId = null; S.draft = null; S.dimSel = null; S.dimOne = null; S.gran = null;
    save();
    if (kind === 'checkin' && old.habitId != null && typeof archiveSnapshotHabit === 'function') archiveSnapshotHabit(old.id);
    toast('已保存'); nav({ view: 'detail', pid: old.id });
    return true;
  }
  const np = Object.assign({ id: uid(), kind: kind, icon: d.icon || k.icon, agg: d.agg || k.agg, createdAt: todayStr() }, fields, { dims: dims });
  if (kind === 'choice' || kind === 'checklist') np.opts = opts;
  if (kind === 'checkin' && habitId !== '') np.habitId = habitId;
  db.profiles.push(np);
  save();
  S.draft = null; S.step = 1; S.statSel = null; S.dimSel = null; S.dimOne = null; S.overlay = []; S.gran = null;
  if (kind === 'checkin' && np.habitId != null && typeof archiveSnapshotHabit === 'function') archiveSnapshotHabit(np.id);
  nav({ view: 'detail', pid: np.id });
  if (kind === 'checkin') { toast('档案已创建，回首页点按钮就能打卡'); return true; }
  toast('档案已创建，记下第一笔吧');
  openRecordSheet(np.id, null, { first: true });
  return true;
}

/* ========== 以下为 ext_ui 迁入的纯构建/图表 option 函数（引擎层，便于跨文件复用） ========== */
function arcExtCard(p) {
  const more = '<button class="pc-more" data-arc="cardmenu" data-id="' + p.id + '" aria-label="卡片菜单">' + ic('dots', 16, 2.4) + '</button>';
  const icon = '<span class="pc-ic" style="background:' + arcRgba(p.color, .1) + ';color:' + p.color + '">' + ic(p.icon, 21) + '</span>';
  const cat = esc(p.cat || '其他');
  let body = '', right = '', foot = '';
  if (p.kind === 'checkin') {
    const st = arcHabitState(p);
    const stats = arcCheckinStats(p);
    const src = st === 'ok' ? ('关联习惯 · ' + esc(arcHabitName(p))) : (st === 'missing' ? '关联习惯已删除 · 快照' : '独立打卡');
    right = '<button class="ck-btn ' + (stats.todayDone ? 'on' : '') + '" data-arc="ck" data-id="' + p.id + '" aria-label="今日打卡">' + ic(stats.todayDone ? 'check' : 'plus', 20, 2.6) + '</button>';
    body = '<div class="ext-line"><b>连续 ' + stats.streak + ' 天</b><span>本月 ' + stats.monthDone + '/' + stats.monthDue + ' 天 · ' + stats.rate + '%</span></div>' +
      '<div class="ext-prog"><i style="width:' + stats.rate + '%;background:' + p.color + '"></i></div>';
    foot = '<span>' + src + '</span><span>' + stats.total + ' 天记录</span>';
  } else if (p.kind === 'text') {
    const recs = recsOf(p.id).filter(r => r.data && r.data.text);
    const last = recs[recs.length - 1];
    const ym = todayStr().slice(0, 7);
    const line0 = last ? String(last.data.text).split('\n')[0] : '';
    body = last
      ? '<div class="ext-quote">' + esc(line0.length > 56 ? line0.slice(0, 56) + '…' : line0) + '</div>' +
        ((last.data.tags && last.data.tags.length) ? '<div class="ext-tags">' + last.data.tags.slice(0, 3).map(t => '<span class="ext-tag">' + esc(t) + '</span>').join('') + '</div>' : '')
      : '<div class="pc-empty">还没有文字记录 · 点下方记一条</div>';
    body += '<div class="ext-actions"><button class="ext-add" data-arc="qrec" data-id="' + p.id + '">' + ic('plus', 14, 2.4) + ' 记一条</button></div>';
    foot = '<span>累计 ' + recs.length + ' 条</span><span>本月 ' + recs.filter(r => r.date.slice(0, 7) === ym).length + ' 条</span>';
  } else if (p.kind === 'choice') {
    const cc = arcChoiceCounts(p);
    const recs = recsOf(p.id).filter(r => r.data && r.data.optionId != null);
    const last = recs[recs.length - 1];
    if (!arcOpts(p).length) body = '<div class="pc-empty">请先配置选项</div>';
    else {
      const from = rangeFrom('d30');
      const map = {};
      let tot30 = 0;
      recs.forEach(r => { if (r.date >= from) { const k = String(r.data.optionId); map[k] = (map[k] || 0) + 1; tot30++; } });
      let top = null;
      Object.keys(map).forEach(k => { if (top === null || map[k] > map[top]) top = k; });
      body = '<div class="ext-line"><b>' + (last ? esc(arcOptName(p, last.data.optionId)) : '还没选过') + '</b>' +
        '<span>' + (top !== null ? ('近 30 天 Top1 ' + esc(arcOptName(p, top)) + ' ' + Math.round(map[top] / tot30 * 100) + '%') : '近 30 天还没有记录') + '</span></div>';
    }
    foot = '<span>累计 ' + cc.total + ' 条</span><span>' + (last ? '最近 ' + last.date : '—') + '</span>';
  } else if (p.kind === 'checklist') {
    const os = arcOpts(p);
    const recs = recsOf(p.id).filter(r => r.data && Array.isArray(r.data.optionIds));
    const last = recs[recs.length - 1];
    if (!os.length) body = '<div class="pc-empty">请先配置选项</div>';
    else {
      const ids = last ? last.data.optionIds.map(String) : [];
      const done = os.filter(o => ids.indexOf(String(o.id)) > -1);
      body = '<div class="ext-line"><b>' + done.length + '/' + os.length + '</b><span>' + (last ? shortYMD(last.date) : '今天还没记') + '</span></div>' +
        '<div class="ext-prog"><i style="width:' + Math.round(done.length / os.length * 100) + '%;background:' + p.color + '"></i></div>' +
        (done.length ? '<div class="ext-tags">' + done.slice(0, 6).map(o => '<span class="ext-tag on">' + esc(o.name) + '</span>').join('') + '</div>' : '');
    }
    foot = '<span>累计 ' + recs.length + ' 天</span><span>' + (last ? '最近 ' + shortYMD(last.date) : '—') + '</span>';
  } else if (p.kind === 'event') {
    const recs = recsOf(p.id).filter(r => r.data && r.data.text);
    const last = recs[recs.length - 1];
    const title = last ? String(last.data.text).split('\n')[0] : '';
    body = last
      ? '<div class="ext-quote"><b>' + esc(title) + '</b><span>' + last.date + '</span></div>' +
        ((last.data.tags && last.data.tags.length) ? '<div class="ext-tags">' + last.data.tags.slice(0, 3).map(t => '<span class="ext-tag">' + esc(t) + '</span>').join('') + '</div>' : '')
      : '<div class="pc-empty">还没有里程碑 · 点下方记一个</div>';
    body += '<div class="ext-actions"><button class="ext-add" data-arc="qrec" data-id="' + p.id + '">' + ic('plus', 14, 2.4) + ' 记一个里程碑</button></div>';
    foot = '<span>累计 ' + recs.length + ' 件</span><span>' + (last ? '最近 ' + last.date : '—') + '</span>';
  }
  return '<article class="pcard pext" data-arc="open" data-id="' + p.id + '">' +
    '<div class="pc-top">' + icon + '<div class="pc-name"><b>' + esc(p.name) + '</b><span>' + cat + '</span></div>' + right + more + '</div>' +
    '<div class="pc-body">' + body + '</div>' +
    '<div class="pc-foot">' + foot + '</div></article>';
}

/* ================= 打卡：卡片一键 / 月历点选 / 小菜单 / 降级 ================= */

function arcDateRow(initDate) {
  const yest = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return ymd(d); })();
  return '<div class="qdate">' +
    '<button data-qd="' + todayStr() + '">今天</button>' +
    '<button data-qd="' + yest + '">昨天</button>' +
    '<label class="dinput">' + ic('calendar', 15) + '<input type="date" id="rDate" max="' + todayStr() + '" value="' + initDate + '"></label></div>';
}

function arcBindDate(layer, onChange) {
  const dateEl = layer.querySelector('#rDate');
  const sync = () => {
    if (!dateEl) return;
    layer.querySelectorAll('[data-qd]').forEach(b => b.classList.toggle('on', b.dataset.qd === dateEl.value));
    if (onChange) onChange(dateEl.value || todayStr());
  };
  sync();
  layer.querySelectorAll('[data-qd]').forEach(b => b.onclick = () => { if (dateEl) { dateEl.value = b.dataset.qd; sync(); } });
  if (dateEl) dateEl.onchange = sync;
  return dateEl;
}

function arcTagPickHtml(p, tags) {
  const cand = arcTagList(p);
  tags.forEach(t => { if (cand.indexOf(t) < 0) cand.push(t); });
  return '<div class="tagpick" id="tagPick">' +
    cand.map(t => '<button class="tag-chip ' + (tags.indexOf(t) > -1 ? 'on' : '') + '" data-tag="' + esc(t) + '">' + esc(t) + '</button>').join('') +
    '</div><div class="dim-add"><input id="tagIn" class="txt" placeholder="输入标签后回车添加，如 读书" maxlength="8"><button id="tagAdd">添加</button></div>';
}

function arcBindTagPick(layer, tags) {
  const wrap = layer.querySelector('#tagPick');
  const sync = () => { if (wrap) wrap.querySelectorAll('[data-tag]').forEach(b => b.classList.toggle('on', tags.indexOf(b.dataset.tag) > -1)); };
  const bindChip = (b) => {
    b.onclick = () => {
      const t = b.dataset.tag;
      const i = tags.indexOf(t);
      if (i > -1) tags.splice(i, 1);
      else if (tags.length < 8) tags.push(t);
      else toast('最多 8 个标签');
      sync();
    };
  };
  if (wrap) wrap.querySelectorAll('[data-tag]').forEach(bindChip);
  const addTag = (raw) => {
    const t = String(raw || '').trim().slice(0, 8);
    if (!t) return;
    if (tags.indexOf(t) > -1) return;
    if (tags.length >= 8) { toast('最多 8 个标签'); return; }
    tags.push(t);
    if (wrap) {
      const b = document.createElement('button');
      b.className = 'tag-chip on'; b.dataset.tag = t; b.textContent = t;
      bindChip(b); wrap.appendChild(b);
    }
  };
  const inp = layer.querySelector('#tagIn');
  const btn = layer.querySelector('#tagAdd');
  if (inp) inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addTag(inp.value); inp.value = ''; } });
  if (btn) btn.onclick = () => { if (inp) { addTag(inp.value); inp.value = ''; } };
}

function arcSheetHead(p, title, sub) {
  return '<div class="grab"></div><div class="sheet-h"><span class="sheet-ic" style="background:' + arcRgba(p.color, .1) + ';color:' + p.color + '">' + ic(p.icon, 20) + '</span>' +
    '<div class="sh-t"><b>' + esc(title) + '</b><span>' + sub + '</span></div>' +
    '<button class="icon-btn ghost sm" data-x aria-label="关闭">' + ic('close', 16, 2.2) + '</button></div>';
}

function arcSheetWrap(inner) { return '<div class="sheet-mask"><div class="sheet">' + inner + '</div></div>'; }

function arcSheetBindClose(layer) {
  layer.querySelectorAll('[data-x]').forEach(b => b.onclick = closeSheet);
  const mask = layer.querySelector('.sheet-mask');
  if (mask) mask.onclick = e => { if (e.target.classList.contains('sheet-mask')) closeSheet(); };
}

function arcTimelineHtml(p, items, mode) {
  const ev = p.kind === 'event';
  if (!items || !items.length) return '<div class="empty-card" style="border-style:solid"><b>还没有记录</b><span>点右下角「记一笔」开始</span></div>';
  const sorted = items.slice().sort((a, b) => a.date < b.date ? 1 : (a.date > b.date ? -1 : 0));
  const groups = [];
  const idx = {};
  sorted.forEach(r => {
    const key = mode === 'year' ? String(r.date).slice(0, 4) : String(r.date).slice(0, 7);
    if (!(key in idx)) { idx[key] = groups.length; groups.push({ key: key, rows: [] }); }
    groups[idx[key]].rows.push(r);
  });
  return groups.map(g => {
    const label = mode === 'year' ? (g.key + ' 年') : (g.key.slice(0, 4) + ' 年 ' + Number(g.key.slice(5, 7)) + ' 月');
    const rows = g.rows.map(r => {
      const text = String((r.data && r.data.text) || '');
      const lines = text.split('\n');
      const title = lines[0] || '';
      const rest = lines.slice(1).join('\n');
      const tags = (r.data && Array.isArray(r.data.tags)) ? r.data.tags : [];
      const long = text.length > 90 || lines.length > 3;
      let main;
      if (ev) main = '<div class="tl-text">' + esc(title) + (rest ? '\n' + esc(rest) : '') + '</div>';
      else main = '<div class="tl-text' + (long ? ' clamp' : '') + '">' + esc(text) + '</div>' +
        (long ? '<button class="tl-more" data-arc="tlmore">展开全文</button>' : '');
      return '<div class="tl-item' + (ev ? ' ev' : '') + '">' +
        (ev ? '<span class="tl-medal">' + ic('award', 13, 2.2) + '</span>' : '') +
        '<div class="tl-d"><b>' + shortYMD(r.date) + '</b><span>' + esc(r.date) + '</span></div>' +
        main +
        (tags.length ? '<div class="ext-tags">' + tags.map(t => '<span class="ext-tag">' + esc(t) + '</span>').join('') + '</div>' : '') +
        '<div class="tl-acts">' +
          '<button data-arc="editrec" data-id="' + r.id + '">' + ic('edit', 12, 2.3) + '编辑</button>' +
          '<button class="danger" data-arc="deltlrec" data-id="' + r.id + '">' + ic('trash', 12, 2.3) + '删除</button>' +
        '</div></div>';
    }).join('');
    return '<div class="tl-group"><div class="tl-gh"><b>' + label + '</b><span>' + g.rows.length + ' 条</span></div><div class="tl-list">' + rows + '</div></div>';
  }).join('');
}

function arcChoiceRankHtml(p, cc) {
  const total = cc.total || 1;
  const rows = cc.rows.map(r => {
    const pct = Math.round(r.count / total * 100);
    const col = r.deleted ? arcC('#B9B2A9', '#6D6979') : arcOptColor(p, r.id);
    return '<div class="rank-row"><div class="rank-top"><b>' + esc(r.name) + '</b><span>' + r.count + ' 次 · ' + pct + '%</span></div>' +
      '<div class="rank-bar"><i style="width:' + Math.max(r.count ? 4 : 0, pct) + '%;background:' + col + '"></i></div></div>';
  }).join('');
  return rows || '<div class="rank-row"><div class="rank-top"><em>还没有选择记录</em></div></div>';
}

function arcPieOption(p) {
  const cc = arcChoiceCounts(p);
  const slices = cc.rows.filter(r => !r.deleted && r.count > 0).map(r => ({ name: r.name, value: r.count, itemStyle: { color: arcOptColor(p, r.id) } }));
  const total = cc.total;
  return {
    tooltip: Object.assign({ trigger: 'item', formatter: function (pr) { return esc(pr.name) + ' · ' + pr.value + ' 条（' + (total ? Math.round(pr.value / total * 100) : 0) + '%）'; } }, TIPBASE),
    title: { text: String(total), subtext: '条记录', left: 'center', top: '33%',
      textStyle: { fontSize: 24, fontWeight: 800, color: arcC('#1E1B18', '#F1EDE8'), fontFamily: 'inherit' },
      subtextStyle: { fontSize: 10.5, color: arcC('#9A9187', '#9A96AA') }, itemGap: 2 },
    series: [{ type: 'pie', radius: ['56%', '78%'], center: ['50%', '43%'], avoidLabelOverlap: true,
      itemStyle: { borderColor: arcC('#fff', '#252A40'), borderWidth: 3, borderRadius: 5 },
      label: { show: false }, labelLine: { show: false }, data: slices }],
    legend: { bottom: 2, left: 'center', icon: 'circle', itemWidth: 8, itemHeight: 8, itemGap: 12, type: 'scroll', textStyle: { color: arcC('#6B635A', '#B3AEC2'), fontSize: 11 } }
  };
}

function arcChoiceBarOption(p) {
  const cc = arcChoiceCounts(p);
  const rows = cc.rows;
  return {
    animationDuration: 420,
    grid: { left: 36, right: 12, top: 16, bottom: 46 },
    tooltip: Object.assign({ trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: arcC('rgba(30,27,24,.04)', 'rgba(255,255,255,.05)') } },
      formatter: function (ps) { const r = rows[ps[0].dataIndex]; return esc(r ? r.name : '') + ' · ' + ps[0].value + ' 条'; } }, TIPBASE),
    xAxis: { type: 'category', data: rows.map(r => r.name), axisLine: { lineStyle: { color: arcC('#EAE4DB', '#383C56') } }, axisTick: { show: false },
      axisLabel: { color: arcC('#A79E93', '#9A96AA'), fontSize: 10, interval: 0, rotate: rows.length > 4 ? 28 : 0 } },
    yAxis: { type: 'value', minInterval: 1, splitLine: { lineStyle: { color: arcC('#F2EEE8', '#2C3047') } }, axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { color: arcC('#A79E93', '#9A96AA'), fontSize: 10.5 } },
    series: [{ type: 'bar', barMaxWidth: 28, barCategoryGap: '26%',
      data: rows.map(r => ({ value: r.count, itemStyle: { color: r.deleted ? arcC('#B9B2A9', '#6D6979') : arcOptColor(p, r.id), borderRadius: [5, 5, 0, 0] } })) }]
  };
}

function arcDensityOption(p) {
  const os = arcOpts(p);
  const maxV = Math.max(1, os.length);
  const map = new Map();
  recsOf(p.id).forEach(r => {
    const ids = (r.data && Array.isArray(r.data.optionIds)) ? r.data.optionIds : [];
    if (ids.length) map.set(r.date, Math.min(ids.length, maxV));
  });
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = weekStartOff(today.getDay());
  const end = new Date(today); end.setDate(end.getDate() + (6 - dow));
  const start = new Date(today); start.setDate(start.getDate() - dow - 25 * 7);
  const data = [];
  let maxSeen = 0;
  const d = new Date(start);
  while (d <= end) {
    const k = ymd(d);
    const v = map.has(k) ? map.get(k) : 0;
    if (v > maxSeen) maxSeen = v;
    data.push([k, v]);
    d.setDate(d.getDate() + 1);
  }
  const col = p.color;
  const months = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
  return {
    animationDuration: 420,
    tooltip: Object.assign({ formatter: function (pr) {
      const v = pr.value ? pr.value[1] : 0;
      return '<div style="font-size:11px;opacity:.62">' + (pr.value ? pr.value[0] : '') + '</div>' + v + ' / ' + maxV + ' 项';
    } }, TIPBASE),
    visualMap: { show: false, type: 'continuous', min: 0, max: Math.max(1, maxSeen, maxV), dimension: 1, seriesIndex: 0,
      inRange: { color: [arcC('#F2ECE5', '#24283D'), arcRgba(col, .38), col] } },
    calendar: {
      range: [ymd(start), ymd(end)], orient: 'horizontal', top: 'middle', left: 'center', cellSize: 13,
      splitLine: { show: false }, itemStyle: { color: arcC('#FAF6F1', '#1F2337'), borderWidth: 0 },
      yearLabel: { show: false },
      monthLabel: { nameMap: months, color: arcC('#A79E93', '#9A96AA'), fontSize: 9.5, margin: 5 },
      dayLabel: { show: false }
    },
    series: [{ type: 'heatmap', coordinateSystem: 'calendar', data: data,
      itemStyle: { borderColor: arcC('#fff', '#1F2337'), borderWidth: 2, borderRadius: 3 } }]
  };
}

function arcChecklistBarOption(p) {
  const os = arcOpts(p);
  const m = Math.max(1, os.length);
  const recs = recsOf(p.id).filter(r => r.data && Array.isArray(r.data.optionIds)).slice(-14);
  const days = recs.map(r => r.date);
  const vals = recs.map(r => r.data.optionIds.length);
  return {
    animationDuration: 420,
    grid: { left: 32, right: 12, top: 16, bottom: 40 },
    tooltip: Object.assign({ trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: arcC('rgba(30,27,24,.04)', 'rgba(255,255,255,.05)') } },
      formatter: function (ps) { const i = ps[0].dataIndex; return esc(days[i] || '') + ' · ' + vals[i] + '/' + m + ' 项'; } }, TIPBASE),
    xAxis: { type: 'category', data: days.map(d => d.slice(5).replace('-', '/')), axisLine: { lineStyle: { color: arcC('#EAE4DB', '#383C56') } }, axisTick: { show: false },
      axisLabel: { color: arcC('#A79E93', '#9A96AA'), fontSize: 9.5, interval: 0, rotate: days.length > 8 ? 32 : 0 } },
    yAxis: { type: 'value', min: 0, max: m, minInterval: 1, splitLine: { lineStyle: { color: arcC('#F2EEE8', '#2C3047') } }, axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { color: arcC('#A79E93', '#9A96AA'), fontSize: 10.5 } },
    series: [{ type: 'bar', barMaxWidth: 18, barCategoryGap: '24%',
      data: vals.map(v => ({ value: v, itemStyle: { color: v > 0 ? p.color : arcC('#E6E0D8', '#343850'), borderRadius: [4, 4, 0, 0] } })) }]
  };
}

/* ================= 列表小动作 / 选项编辑器动作 ================= */

