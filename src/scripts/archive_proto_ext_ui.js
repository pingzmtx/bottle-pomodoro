/*
 * 函数索引（TOC）：arcExtAct/arcExtCheckinClick/arcCheckinDateClick/arcCheckinMonth/arcDetachHabit/arcCheckinMenu/arcCheckinSheet/arcExtSheet/arcExtOpenSheet/arcTextSheet/arcStarsSheet/arcChoiceSheet（+18 更多）
 */
// @layer: L1
/* ============================================================
 * 01fE · 档案扩展 UI（2026-12-20）：新类型卡片 / 详情 / 录入弹层 / 时间线 / 环形与密度图 / 卡片与分类管理
 * 依据 docs/current/档案扩展-架构设计-20261220.md §5：
 *   · 本文件是 UI 层（文件名含 ui）：可调用引擎函数；引擎侧调用本文件一律走 UIFX 门面；
 *   · 顶层只有函数声明（加载期零语句、零新边）；
 *   · 不写 appData.archive：改 db.* 后统一 save()（→ archiveCommit）；
 *   · 关联习惯写入只经 arcHabitToggle → UIFX.toggleHabit。
 * ============================================================ */

/* ================= 事件分派（boot 委托 → 这里） ================= */
function arcExtAct(act, el) {
  const id = (el && el.dataset) ? el.dataset.id : '';
  const p = id ? pf(id) : (S.pid ? pf(S.pid) : null);
  if (act === 'ck') { if (p) arcExtCheckinClick(p); return true; }
  if (act === 'ckd') { if (p) arcCheckinDateClick(p, el.dataset.d); return true; }
  if (act === 'ckconv') { if (p) arcDetachHabit(p); return true; }
  if (act === 'ckm') { if (p) arcCheckinMonth(p, Number(el.dataset.n) || 1); return true; }
  if (act === 'cardmenu') { if (p) arcCardMenu(p); return true; }
  if (act === 'deltlrec') { arcDeleteExtRecord(el.dataset.id); return true; }
  if (act === 'tlmore') { arcToggleClamp(el); return true; }
  if (act === 'optadd' || act === 'optdel' || act === 'optup' || act === 'optdn') { arcOptAct(act, el); return true; }
  if (act === 'habpick') { syncDraft(); S.draft.habitId = el.dataset.hid || ''; render(false); return true; }
  if (act === 'ratemode') { syncDraft(); S.draft.rateMode = el.dataset.k === 'stars' ? 'stars' : ''; render(false); return true; }
  return false;
}

/* ================= 首页卡片 ================= */
function arcExtCheckinClick(p) {
  const dimId = dimsOf(p)[0].id;
  const t = todayStr();
  const hit = recsOf(p.id).some(r => r.date === t && rv(r, dimId) != null);
  if (hit) { arcCheckinMenu(p); return; }
  const st = arcHabitState(p);
  if (st === 'missing') { toast('关联的习惯已删除，点开详情可转为独立打卡'); return; }
  if (st === 'ok') { arcHabitToggle(p.id, t); return; }
  const vals = {}; vals[dimId] = 1;
  db.records.push({ id: uid(), pid: p.id, date: t, vals: vals, note: '' });
  save(); render(false); toast('已打卡');
}
function arcCheckinDateClick(p, date) {
  if (!date) return;
  const today = todayStr();
  if (date > today) { toast('不能改还没到的日期'); return; }
  const st = arcHabitState(p);
  if (st === 'missing') { toast('已转快照，不可修改'); return; }
  if (st === 'ok') { arcHabitToggle(p.id, date); return; }
  const dimId = dimsOf(p)[0].id;
  const hit = db.records.find(r => r.pid === p.id && r.date === date && rv(r, dimId) != null);
  if (hit) {
    db.records = db.records.filter(r => r.id !== hit.id);
    save(); render(false); toast('已取消 ' + shortYMD(date));
    return;
  }
  const vals = {}; vals[dimId] = 1;
  db.records.push({ id: uid(), pid: p.id, date: date, vals: vals, note: '' });
  save(); render(false); toast('已补打卡 ' + shortYMD(date));
}
function arcCheckinMonth(p, n) {
  const today = todayStr();
  const cur = (S.ckm && /^\d{4}-\d{2}$/.test(S.ckm)) ? S.ckm : today.slice(0, 7);
  let y = Number(cur.slice(0, 4)), m = Number(cur.slice(5, 7)) + n;
  while (m < 1) { m += 12; y--; }
  while (m > 12) { m -= 12; y++; }
  S.ckm = y + '-' + pad(m);
  render(false);
}
function arcDetachHabit(p) {
  if (!p || p.kind !== 'checkin') return;
  if (arcHabitState(p) !== 'missing') { toast('关联的习惯还在，不需要转换'); return; }
  let added = 0;
  if (typeof archiveConvertHabitToRecords === 'function') added = archiveConvertHabitToRecords(p.id);
  render(false);
  toast('已转为独立打卡' + (added ? ' · 转入 ' + added + ' 条' : ''));
}
function arcCheckinMenu(p) {
  const st = arcHabitState(p);
  const today = todayStr();
  openSheet('<div class="sheet-mask"><div class="sheet">' +
    '<div class="grab"></div>' +
    '<div class="sheet-h"><span class="sheet-ic" style="background:' + arcRgba(p.color, .1) + ';color:' + p.color + '">' + ic('check', 20) + '</span>' +
    '<div class="sh-t"><b>今日已打卡</b><span>' + esc(p.name) + ' · ' + shortYMD(today) + '</span></div>' +
    '<button class="icon-btn ghost sm" data-x aria-label="关闭">' + ic('close', 16, 2.2) + '</button></div>' +
    '<div class="menu">' +
      '<button id="ckUndo">' + ic('close', 19) + '取消今日打卡</button>' +
      (st === 'ok' ? '' : '<button id="ckNote">' + ic('edit', 19) + '加备注</button>') +
    '</div></div></div>');
  const layer = $('#arcSheetLayer');
  layer.querySelectorAll('[data-x]').forEach(b => b.onclick = closeSheet);
  layer.querySelector('.sheet-mask').onclick = e => { if (e.target.classList.contains('sheet-mask')) closeSheet(); };
  layer.querySelector('#ckUndo').onclick = () => {
    closeSheet();
    if (st === 'ok') { arcHabitToggle(p.id, today); return; }
    const dimId = dimsOf(p)[0].id;
    db.records = db.records.filter(r => !(r.pid === p.id && r.date === today && rv(r, dimId) != null));
    save(); render(false); toast('已取消今日打卡');
  };
  const nb = layer.querySelector('#ckNote');
  if (nb) nb.onclick = () => {
    closeSheet();
    setTimeout(() => {
      const dimId = dimsOf(p)[0].id;
      const r = db.records.find(x => x.pid === p.id && x.date === today && rv(x, dimId) != null);
      openRecordSheet(p.id, r || null, { date: today });
    }, 260);
  };
}
function arcCheckinSheet(p, rec, opts) {
  const st = arcHabitState(p);
  if (st === 'missing') {
    openSheet('<div class="sheet-mask"><div class="sheet"><div class="grab"></div>' +
      '<div class="sheet-h"><span class="sheet-ic" style="background:' + arcRgba(p.color, .1) + ';color:' + p.color + '">' + ic(p.icon, 20) + '</span>' +
      '<div class="sh-t"><b>' + esc(p.name) + '</b><span>关联的习惯已删除 · 只读快照</span></div>' +
      '<button class="icon-btn ghost sm" data-x aria-label="关闭">' + ic('close', 16, 2.2) + '</button></div>' +
      '<div class="ext-banner"><span>关联的习惯已删除，以下为删除前最后一次同步的打卡记录</span><button class="btn" data-arc="ckconv">转为独立打卡</button></div>' +
      '</div></div>');
    const l = $('#arcSheetLayer');
    l.querySelectorAll('[data-x]').forEach(b => b.onclick = closeSheet);
    l.querySelector('.sheet-mask').onclick = e => { if (e.target.classList.contains('sheet-mask')) closeSheet(); };
    return;
  }
  const initDate = rec ? rec.date : ((opts && opts.date) ? opts.date : todayStr());
  const yest = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return ymd(d); })();
  const isOk = st === 'ok';
  openSheet('<div class="sheet-mask"><div class="sheet"><div class="grab"></div>' +
    '<div class="sheet-h"><span class="sheet-ic" style="background:' + arcRgba(p.color, .1) + ';color:' + p.color + '">' + ic(p.icon, 20) + '</span>' +
    '<div class="sh-t"><b>' + (isOk ? '习惯打卡' : '打卡') + '</b><span>' + esc(p.name) + ' · ' + (isOk ? '关联习惯 · ' + esc(arcHabitName(p)) : '独立打卡') + '</span></div>' +
    '<button class="icon-btn ghost sm" data-x aria-label="关闭">' + ic('close', 16, 2.2) + '</button></div>' +
    '<div class="qdate">' +
      '<button data-qd="' + todayStr() + '">今天</button>' +
      '<button data-qd="' + yest + '">昨天</button>' +
      '<label class="dinput">' + ic('calendar', 15) + '<input type="date" id="rDate" max="' + todayStr() + '" value="' + initDate + '"></label>' +
    '</div>' +
    '<div id="ckState" class="today-mini" hidden></div>' +
    (isOk ? '' : '<input id="rNote" class="txt" placeholder="备注（可选）" value="' + esc(rec ? (rec.note || '') : '') + '">') +
    '<button class="btn primary block" id="ckGo">打卡</button>' +
    (rec && !isOk ? '<button class="btn text danger block" id="ckDel">删除这条记录</button>' : '') +
  '</div></div>');
  const layer = $('#arcSheetLayer');
  const dateEl = layer.querySelector('#rDate');
  const goBtn = layer.querySelector('#ckGo');
  const stateEl = layer.querySelector('#ckState');
  const noteEl = layer.querySelector('#rNote');
  const isDone = d => recsOf(p.id).some(r => r.date === d && rv(r, dimsOf(p)[0].id) != null);
  const sync = () => {
    const d = dateEl.value || todayStr();
    const done = isDone(d);
    layer.querySelectorAll('[data-qd]').forEach(b => b.classList.toggle('on', b.dataset.qd === d));
    goBtn.textContent = done ? '取消这天的打卡' : '打卡';
    stateEl.hidden = !done;
    stateEl.textContent = done ? '这天已经打卡了，再点一次会取消' : '';
  };
  sync();
  layer.querySelectorAll('[data-qd]').forEach(b => b.onclick = () => { dateEl.value = b.dataset.qd; sync(); });
  dateEl.onchange = sync;
  layer.querySelectorAll('[data-x]').forEach(b => b.onclick = closeSheet);
  layer.querySelector('.sheet-mask').onclick = e => { if (e.target.classList.contains('sheet-mask')) closeSheet(); };
  goBtn.onclick = () => {
    const d = dateEl.value || todayStr();
    if (d > todayStr()) { toast('不能记还没到的日期'); return; }
    closeSheet();
    if (isOk) { arcHabitToggle(p.id, d); return; }
    const dimId = dimsOf(p)[0].id;
    const hit = db.records.find(r => r.pid === p.id && r.date === d && rv(r, dimId) != null);
    if (hit) {
      db.records = db.records.filter(r => r.id !== hit.id);
      save(); render(false); toast('已取消打卡');
      return;
    }
    const vals = {}; vals[dimId] = 1;
    const note = noteEl ? noteEl.value.trim() : '';
    db.records.push({ id: uid(), pid: p.id, date: d, vals: vals, note: note });
    save(); render(false); toast('已打卡');
  };
  const del = layer.querySelector('#ckDel');
  if (del) del.onclick = () => confirmDialog('删除这条记录？', '删除后无法恢复。', () => {
    db.records = db.records.filter(x => x.id !== rec.id);
    save(); closeSheet(); render(false); toast('已删除');
  }, true);
}

/* ================= 录入弹层：文字 / 星级 / 单选 / 清单 / 事件 ================= */
function arcExtSheet(p, rec, opts) {
  if (!p) return false;
  opts = opts || {};
  if (p.kind === 'checkin') { arcCheckinSheet(p, rec, opts); return true; }
  if (p.kind === 'text') { arcTextSheet(p, rec, opts); return true; }
  if (p.kind === 'choice') { arcChoiceSheet(p, rec, opts); return true; }
  if (p.kind === 'checklist') { arcChecklistSheet(p, rec, opts); return true; }
  if (p.kind === 'event') { arcEventSheet(p, rec, opts); return true; }
  if (arcIsStar(p)) { arcStarsSheet(p, rec, opts); return true; }
  return false;
}
function arcExtOpenSheet(html) { openSheet(html); return $('#arcSheetLayer'); }
function arcTextSheet(p, rec, opts) {
  const editing = !!rec;
  const date0 = editing ? rec.date : ((opts && opts.date) ? opts.date : todayStr());
  const tags = (rec && rec.data && Array.isArray(rec.data.tags)) ? rec.data.tags.slice() : [];
  const text0 = (rec && rec.data) ? (rec.data.text || '') : '';
  const layer = arcExtOpenSheet(arcSheetWrap(
    arcSheetHead(p, editing ? '编辑文字' : '记一条', esc(p.name) + ' · 一天可以记多条') +
    '<textarea id="tText" class="ext-ta" placeholder="写点什么…" maxlength="2000">' + esc(text0) + '</textarea>' +
    arcDateRow(date0) +
    '<div class="fld"><span>标签 <i>可选，点选或回车添加</i></span>' + arcTagPickHtml(p, tags) + '</div>' +
    '<button class="btn primary block" id="tSave">' + (editing ? '保存修改' : '保存') + '</button>' +
    (editing ? '<button class="btn text danger block" id="tDel">删除这条记录</button>' : '') +
    '<div style="height:8px"></div>'));
  arcSheetBindClose(layer);
  const ta = layer.querySelector('#tText');
  const saveBtn = layer.querySelector('#tSave');
  const dateEl = arcBindDate(layer);
  const syncBtn = () => { saveBtn.disabled = !String(ta.value || '').trim(); };
  ta.addEventListener('input', syncBtn); syncBtn();
  arcBindTagPick(layer, tags);
  saveBtn.onclick = () => {
    const text = String(ta.value || '').trim();
    if (!text) { toast('写点什么再保存'); ta.focus(); return; }
    const date = dateEl.value || todayStr();
    if (date > todayStr()) { toast('不能记还没到的日期'); return; }
    const clean = tags.map(t => String(t).trim()).filter((t, i, arr) => t && arr.indexOf(t) === i);
    let ymN = 0;
    if (editing) {
      rec.data = { text: text, tags: clean }; rec.date = date;
      save(); closeSheet(); render(false); toast('已更新');
    } else {
      db.records.push({ id: uid(), pid: p.id, date: date, vals: {}, data: { text: text, tags: clean }, note: '' });
      save();
      ymN = arcMonthCount(p, date.slice(0, 7));
      closeSheet();
      if (S.view === 'detail' && S.pid === p.id) render(false); else nav({ view: 'detail', pid: p.id });
      toast('已记下 · 本月第 ' + ymN + ' 条');
    }
  };
  const del = layer.querySelector('#tDel');
  if (del) del.onclick = () => confirmDialog('删除这条记录？', '删除后无法恢复。', () => {
    db.records = db.records.filter(x => x.id !== rec.id);
    save(); closeSheet(); render(false); toast('已删除');
  }, true);
  setTimeout(() => { ta.focus(); }, 320);
}
function arcStarsSheet(p, rec, opts) {
  const dim = dimsOf(p)[0];
  const date0 = rec ? rec.date : ((opts && opts.date) ? opts.date : todayStr());
  let val = rec ? rv(rec, dim.id) : null;
  const layer = arcExtOpenSheet(arcSheetWrap(
    arcSheetHead(p, rec ? '编辑评分' : '记一次评分', esc(p.name) + ' · 五星评分') +
    '<div class="star-row" id="starRow">' + [1, 2, 3, 4, 5].map(n => '<button class="star-btn" data-v="' + n + '" aria-label="' + n + ' 星">' + ic('star', 26, 1.8) + '</button>').join('') + '</div>' +
    '<div class="star-txt" id="starTxt">点星星评分</div>' +
    arcDateRow(date0) +
    '<input id="rNote" class="txt" placeholder="备注（可选）" value="' + esc(rec ? (rec.note || '') : '') + '">' +
    '<button class="btn primary block" id="sSave">' + (rec ? '保存修改' : '保存') + '</button>' +
    (rec ? '<button class="btn text danger block" id="sDel">删除这条记录</button>' : '') +
    '<div style="height:8px"></div>'));
  arcSheetBindClose(layer);
  const dateEl = arcBindDate(layer);
  const txt = layer.querySelector('#starTxt');
  const sync = () => {
    layer.querySelectorAll('.star-btn').forEach(b => b.classList.toggle('on', Number(b.dataset.v) <= (val || 0)));
    txt.textContent = val ? (val + ' 星') : '点星星评分';
  };
  layer.querySelectorAll('.star-btn').forEach(b => b.onclick = () => { val = Number(b.dataset.v); sync(); });
  sync();
  layer.querySelector('#sSave').onclick = () => {
    if (!(val >= 1 && val <= 5)) { toast('点一颗星星再保存'); return; }
    const date = dateEl.value || todayStr();
    if (date > todayStr()) { toast('不能记还没到的日期'); return; }
    const note = layer.querySelector('#rNote').value.trim();
    const v = Math.round(val);
    if (rec) {
      rec.vals = Object.assign({}, rec.vals, {}); rec.vals[dim.id] = v; rec.date = date; rec.note = note;
      save(); closeSheet(); render(false); toast('已更新');
    } else {
      const hit = recsOf(p.id).find(r => r.date === date && rv(r, dim.id) != null);
      if (hit) { hit.vals[dim.id] = v; if (note) hit.note = note; toast('已更新 ' + shortYMD(date) + ' 的评分'); }
      else { const vals = {}; vals[dim.id] = v; db.records.push({ id: uid(), pid: p.id, date: date, vals: vals, note: note }); toast('已记下 · ' + v + ' 星'); }
      save(); closeSheet(); render(false);
    }
  };
  const del = layer.querySelector('#sDel');
  if (del) del.onclick = () => confirmDialog('删除这条记录？', '删除后无法恢复。', () => {
    db.records = db.records.filter(x => x.id !== rec.id);
    save(); closeSheet(); render(false); toast('已删除');
  }, true);
}
function arcChoiceSheet(p, rec, opts) {
  const os = arcOpts(p);
  if (!os.length) { toast('请先在编辑档案里配置选项'); return; }
  const date0 = rec ? rec.date : ((opts && opts.date) ? opts.date : todayStr());
  const exist = rec || recsOf(p.id).find(r => r.date === date0 && r.data && r.data.optionId != null);
  let pick = exist && exist.data ? exist.data.optionId : null;
  const layer = arcExtOpenSheet(arcSheetWrap(
    arcSheetHead(p, rec ? '编辑选择' : '选一个', esc(p.name) + ' · 一天一条，同日再记会覆盖') +
    '<div class="opt-grid" id="optGrid">' + os.map(o => '<button class="opt-chip' + (String(pick) === String(o.id) ? ' on' : '') + '" data-oid="' + esc(String(o.id)) + '">' + esc(o.name) + '</button>').join('') + '</div>' +
    arcDateRow(date0) +
    '<button class="btn primary block" id="oSave">保存</button>' +
    (exist ? '<button class="btn text danger block" id="oDel">删除这一天的记录</button>' : '') +
    '<div style="height:8px"></div>'));
  arcSheetBindClose(layer);
  const dateEl = arcBindDate(layer);
  layer.querySelectorAll('.opt-chip').forEach(b => b.onclick = () => {
    pick = b.dataset.oid;
    layer.querySelectorAll('.opt-chip').forEach(x => x.classList.toggle('on', x === b));
  });
  layer.querySelector('#oSave').onclick = () => {
    if (pick == null) { toast('先选一个选项'); return; }
    const date = dateEl.value || todayStr();
    if (date > todayStr()) { toast('不能记还没到的日期'); return; }
    if (rec) {
      rec.data = Object.assign({}, rec.data, { optionId: pick }); rec.date = date;
      save(); closeSheet(); render(false); toast('已更新');
    } else {
      const hit = recsOf(p.id).find(r => r.date === date);
      if (hit) { hit.data = Object.assign({}, hit.data, { optionId: pick }); toast('已覆盖 ' + shortYMD(date) + ' 的选择'); }
      else { db.records.push({ id: uid(), pid: p.id, date: date, vals: {}, data: { optionId: pick }, note: '' }); toast('已记下'); }
      save(); closeSheet(); render(false);
    }
  };
  const del = layer.querySelector('#oDel');
  if (del) del.onclick = () => confirmDialog('删除这一天的选择？', '删除后无法恢复。', () => {
    db.records = db.records.filter(x => x.id !== exist.id);
    save(); closeSheet(); render(false); toast('已删除');
  }, true);
}
function arcChecklistSheet(p, rec, opts) {
  const os = arcOpts(p);
  if (!os.length) { toast('请先在编辑档案里配置选项'); return; }
  const date0 = rec ? rec.date : ((opts && opts.date) ? opts.date : todayStr());
  const exist = rec || recsOf(p.id).find(r => r.date === date0 && r.data && Array.isArray(r.data.optionIds));
  const ids0 = exist && exist.data ? exist.data.optionIds.map(String) : [];
  const sel = new Set(os.filter(o => ids0.indexOf(String(o.id)) > -1).map(o => String(o.id)));
  const layer = arcExtOpenSheet(arcSheetWrap(
    arcSheetHead(p, rec ? '编辑清单' : '勾选完成项', esc(p.name) + ' · 一天一条，同日再记会覆盖') +
    '<div class="ck-list" id="ckList">' + os.map(o => {
      const on = sel.has(String(o.id));
      return '<button class="ck-row' + (on ? ' on' : '') + '" data-oid="' + esc(String(o.id)) + '">' +
        '<span class="ck-box">' + (on ? ic('check', 13, 3) : '') + '</span><span>' + esc(o.name) + '</span></button>';
    }).join('') + '</div>' +
    '<div class="ck-count">已选 <b id="ckN">' + sel.size + '</b>/<span id="ckM">' + os.length + '</span></div>' +
    arcDateRow(date0) +
    '<button class="btn primary block" id="cSave">保存</button>' +
    (exist ? '<button class="btn text danger block" id="cDel">删除这一天的记录</button>' : '') +
    '<div style="height:8px"></div>'));
  arcSheetBindClose(layer);
  const dateEl = arcBindDate(layer);
  const ckN = layer.querySelector('#ckN');
  layer.querySelectorAll('.ck-row').forEach(b => b.onclick = () => {
    const id = b.dataset.oid;
    if (sel.has(id)) sel.delete(id); else sel.add(id);
    const on = sel.has(id);
    b.classList.toggle('on', on);
    b.querySelector('.ck-box').innerHTML = on ? ic('check', 13, 3) : '';
    ckN.textContent = String(sel.size);
  });
  layer.querySelector('#cSave').onclick = () => {
    const date = dateEl.value || todayStr();
    if (date > todayStr()) { toast('不能记还没到的日期'); return; }
    const arr = os.map(o => String(o.id)).filter(id => sel.has(id));
    if (rec) {
      rec.data = Object.assign({}, rec.data, { optionIds: arr }); rec.date = date;
      save(); closeSheet(); render(false); toast('已更新');
    } else {
      const hit = recsOf(p.id).find(r => r.date === date);
      if (hit) { hit.data = Object.assign({}, hit.data, { optionIds: arr }); toast('已覆盖 ' + shortYMD(date) + ' 的清单'); }
      else { db.records.push({ id: uid(), pid: p.id, date: date, vals: {}, data: { optionIds: arr }, note: '' }); toast('已记下 ' + arr.length + '/' + os.length); }
      save(); closeSheet(); render(false);
    }
  };
  const del = layer.querySelector('#cDel');
  if (del) del.onclick = () => confirmDialog('删除这一天的清单？', '删除后无法恢复。', () => {
    db.records = db.records.filter(x => x.id !== exist.id);
    save(); closeSheet(); render(false); toast('已删除');
  }, true);
}
function arcEventSheet(p, rec, opts) {
  const editing = !!rec;
  const date0 = editing ? rec.date : ((opts && opts.date) ? opts.date : todayStr());
  const full = (rec && rec.data) ? (rec.data.text || '') : '';
  const lines = full.split('\n');
  const title0 = lines[0] || '';
  const memo0 = lines.slice(1).join('\n');
  const tags = (rec && rec.data && Array.isArray(rec.data.tags)) ? rec.data.tags.slice() : [];
  const layer = arcExtOpenSheet(arcSheetWrap(
    arcSheetHead(p, editing ? '编辑事件' : '记一个里程碑', esc(p.name) + ' · 事件与里程碑') +
    '<input id="evTitle" class="txt" maxlength="40" placeholder="发生了什么？（必填，≤40 字）" value="' + esc(title0) + '">' +
    '<textarea id="evMemo" class="ext-ta" maxlength="500" placeholder="一句感想（可选）">' + esc(memo0) + '</textarea>' +
    arcDateRow(date0) +
    '<div class="fld"><span>标签 <i>可选</i></span>' + arcTagPickHtml(p, tags) + '</div>' +
    '<button class="btn primary block" id="eSave">' + (editing ? '保存修改' : '保存') + '</button>' +
    (editing ? '<button class="btn text danger block" id="eDel">删除这条记录</button>' : '') +
    '<div style="height:8px"></div>'));
  arcSheetBindClose(layer);
  const dateEl = arcBindDate(layer);
  arcBindTagPick(layer, tags);
  const titleEl = layer.querySelector('#evTitle');
  layer.querySelector('#eSave').onclick = () => {
    const title = String(titleEl.value || '').trim().slice(0, 40);
    if (!title) { toast('标题必填，写一句发生了什么'); titleEl.focus(); return; }
    const date = dateEl.value || todayStr();
    if (date > todayStr()) { toast('不能记还没到的日期'); return; }
    const memo = String(layer.querySelector('#evMemo').value || '').trim();
    const text = memo ? (title + '\n' + memo) : title;
    const clean = tags.map(t => String(t).trim()).filter((t, i, arr) => t && arr.indexOf(t) === i);
    if (editing) {
      rec.data = { text: text, tags: clean }; rec.date = date;
      save(); closeSheet(); render(false); toast('已更新');
    } else {
      db.records.push({ id: uid(), pid: p.id, date: date, vals: {}, data: { text: text, tags: clean }, note: '' });
      save(); closeSheet();
      if (S.view === 'detail' && S.pid === p.id) render(false); else nav({ view: 'detail', pid: p.id });
      toast('已记下这枚里程碑');
    }
  };
  const del = layer.querySelector('#eDel');
  if (del) del.onclick = () => confirmDialog('删除这条记录？', '删除后无法恢复。', () => {
    db.records = db.records.filter(x => x.id !== rec.id);
    save(); closeSheet(); render(false); toast('已删除');
  }, true);
  setTimeout(() => { titleEl.focus(); }, 320);
}

/* ================= 详情页 ================= */
function arcExtDetail(sc, p) {
  if (!p) return;
  if (p.kind === 'checkin') return arcCheckinDetail(sc, p);
  if (p.kind === 'text') return arcTextDetail(sc, p);
  if (p.kind === 'event') return arcEventDetail(sc, p);
  if (p.kind === 'choice') return arcChoiceDetail(sc, p);
  if (p.kind === 'checklist') return arcChecklistDetail(sc, p);
  return arcTextDetail(sc, p);
}
function arcTopbar(p) {
  return '<header class="topbar">' +
    '<button class="icon-btn ghost" data-arc="back" aria-label="返回">' + ic('back', 20, 2.1) + '</button>' +
    '<div class="tb-title">' + esc(p.name) + '</div>' +
    '<button class="icon-btn ghost" data-arc="menu" aria-label="更多">' + ic('dots', 20, 2.6) + '</button></header>';
}
function arcCheckinDetail(sc, p) {
  const st = arcHabitState(p);
  if (st === 'ok' && typeof archiveSnapshotHabit === 'function') archiveSnapshotHabit(p.id);
  const stats = arcCheckinStats(p);
  const chart = ['calendar', 'bar', 'gauge'].indexOf(p.chart) > -1 ? p.chart : 'calendar';
  const srcTxt = st === 'ok' ? ('关联习惯 · ' + esc(arcHabitName(p)) + '，与习惯模块同一份打卡记录') : (st === 'missing' ? '关联的习惯已删除 · 只读快照' : '独立打卡');
  const banner = st === 'missing'
    ? '<div class="ext-banner"><span>关联的习惯已删除，以下为删除前最后一次同步的打卡记录</span><button class="btn" data-arc="ckconv">转为独立打卡</button></div>'
    : '';
  const chips = [['calendar', '日历'], ['bar', '柱状'], ['gauge', '仪表']].map(v =>
    '<button class="' + (chart === v[0] ? 'on' : '') + '" data-arc="chart" data-v="' + v[0] + '">' + v[1] + '</button>').join('');
  sc.innerHTML = '<div class="page">' + arcTopbar(p) + banner +
    '<section class="hero">' +
      '<div class="hero-val" style="color:' + p.color + '">' + stats.streak + '<small>天连续</small></div>' +
      '<div class="hero-meta"><span class="ext-src">' + srcTxt + '</span>' +
        (stats.todayDone ? '<em class="ext-ok">今日已打卡</em>' : '<em class="ext-todo">今日还没打卡</em>') + '</div>' +
      '<div class="ext-kpis">' +
        '<div class="ek"><span>本月已打</span><b>' + stats.monthDone + '<small>/' + stats.monthDue + ' 天</small></b></div>' +
        '<div class="ek"><span>本月完成率</span><b>' + stats.rate + '<small>%</small></b></div>' +
        '<div class="ek"><span>累计打卡</span><b>' + stats.total + '<small>天</small></b></div>' +
      '</div>' +
      '<div class="ext-prog"><i style="width:' + stats.rate + '%;background:' + p.color + '"></i></div>' +
    '</section>' +
    '<section class="card">' +
      '<div class="row between"><b class="card-t">打卡记录</b><div class="mini-seg ck-seg">' + chips + '</div></div>' +
      (chart === 'calendar' ? arcCheckinCalendar(p) : '<div id="mainChart" class="main-chart" style="height:220px"></div><em class="cv-hint">' + (chart === 'bar' ? '按天汇总的打卡柱状图；点柱子可看当天明细' : '按当前周期目标对照的仪表盘') + '</em>') +
    '</section>' +
    '<div style="height:24px"></div></div>';
  const el = $('#mainChart');
  if (el) {
    const dim = dimsOf(p)[0];
    if (chart === 'bar') renderChart(el, 'main', barOption(p, [{ p: p, dim: dim, name: p.name, color: p.color, unit: '', target: null }], p.freq || 'day', ''));
    else renderChart(el, 'main', gaugeOption(p, dim));
  }
}
function arcCheckinCalendar(p) {
  const today = todayStr();
  const cur = (S.ckm && /^\d{4}-\d{2}$/.test(S.ckm)) ? S.ckm : today.slice(0, 7);
  const y = Number(cur.slice(0, 4)), m = Number(cur.slice(5, 7));
  const st = arcHabitState(p);
  const dimId = dimsOf(p)[0].id;
  const dates = new Set();
  recsOf(p.id).forEach(r => { if (r.date && rv(r, dimId) != null) dates.add(r.date); });
  const skips = st === 'ok' ? arcSkipSet(p.habitId) : new Set();
  const first = new Date(y, m - 1, 1);
  const daysInMonth = new Date(y, m, 0).getDate();
  const off = weekStartOff(first.getDay());
  const labels = settings().weekStart === 0 ? ['日', '一', '二', '三', '四', '五', '六'] : ['一', '二', '三', '四', '五', '六', '日'];
  let cells = '';
  for (let i = 0; i < off; i++) cells += '<span class="ck-day pad"></span>';
  for (let d = 1; d <= daysInMonth; d++) {
    const k = cur + '-' + pad(d);
    const done = dates.has(k);
    const skip = skips.has(k) && !done;
    const fut = k > today;
    const cls = 'ck-day' + (done ? ' done' : '') + (skip ? ' skip' : '') + (k === today ? ' today' : '') + (fut ? ' fut' : '');
    cells += '<button class="' + cls + '"' + (fut ? ' disabled' : '') + ' data-arc="ckd" data-d="' + k + '"' +
      (done ? ' style="background:' + p.color + ';border-color:' + p.color + '"' : '') + '>' + d + '</button>';
  }
  return '<div class="ck-cal">' +
    '<div class="ck-head">' +
      '<button class="ck-nav" data-arc="ckm" data-n="-1" aria-label="上个月">' + ic('back', 15, 2.3) + '</button>' +
      '<b>' + y + ' 年 ' + m + ' 月</b>' +
      '<button class="ck-nav next" data-arc="ckm" data-n="1" aria-label="下个月">' + ic('back', 15, 2.3) + '</button>' +
    '</div>' +
    '<div class="ck-week">' + labels.map(l => '<span>' + l + '</span>').join('') + '</div>' +
    '<div class="ck-grid">' + cells + '</div>' +
    '<div class="ck-legend"><span><i class="lg" style="background:' + p.color + '"></i>已打卡</span>' +
      (st === 'ok' ? '<span><i class="lg skip"></i>跳过（不计完成）</span>' : '') +
      '<span><i class="lg fut"></i>未来不可点</span></div>' +
  '</div>';
}
function arcTextDetail(sc, p) {
  const all = recsOf(p.id).filter(r => r.data && r.data.text);
  const ym = todayStr().slice(0, 7);
  const monthN = all.filter(r => String(r.date).slice(0, 7) === ym).length;
  const tags = arcTagList(p);
  sc.innerHTML = '<div class="page">' + arcTopbar(p) +
    '<section class="hero"><div class="hero-val" style="color:' + p.color + '">' + all.length + '<small>条</small></div>' +
    '<div class="hero-meta">本月 ' + monthN + ' 条 · 随手记下想法与摘抄</div></section>' +
    '<div class="search tl-search">' + ic('search', 18) + '<input id="tlq" placeholder="搜索正文或标签"></div>' +
    (tags.length ? '<div class="chips scroll tl-tags-bar" id="tlTags">' + tags.map(t => '<button class="chip" data-tag="' + esc(t) + '">' + esc(t) + '</button>').join('') + '</div>' : '') +
    '<div id="tlList"></div><div style="height:88px"></div></div>';
  const listEl = $('#tlList');
  const inp = $('#tlq');
  const draw = (q) => {
    const kw = String(q || '').trim().toLowerCase();
    const items = all.filter(r => {
      if (!kw) return true;
      const txt = String((r.data && r.data.text) || '').toLowerCase();
      const tg = ((r.data && r.data.tags) || []).join(' ').toLowerCase();
      return txt.indexOf(kw) > -1 || tg.indexOf(kw) > -1;
    });
    listEl.innerHTML = items.length ? arcTimelineHtml(p, items, 'month')
      : '<div class="empty-card" style="border-style:solid"><b>' + (kw ? '没有找到相关记录' : '还没有文字记录') + '</b><span>' + (kw ? '换个关键词，或搜标签' : '点右下角「记一笔」，写点什么') + '</span></div>';
  };
  draw('');
  if (inp) inp.addEventListener('input', () => draw(inp.value));
  const tagBar = $('#tlTags');
  if (tagBar) tagBar.querySelectorAll('[data-tag]').forEach(b => b.onclick = () => {
    if (inp) { inp.value = b.dataset.tag; draw(inp.value); }
  });
}
function arcEventDetail(sc, p) {
  const all = recsOf(p.id).filter(r => r.data && r.data.text);
  const last = all.slice().sort((a, b) => a.date < b.date ? 1 : -1)[0];
  const tags = arcTagList(p);
  sc.innerHTML = '<div class="page">' + arcTopbar(p) +
    '<section class="hero"><div class="hero-val" style="color:' + p.color + '">' + all.length + '<small>件</small></div>' +
    '<div class="hero-meta">' + (last ? ('最近一件：' + esc(String(last.data.text).split('\n')[0]) + ' · ' + last.date) : '还没有里程碑，点右下角记一个') + '</div></section>' +
    (tags.length ? '<div class="chips scroll tl-tags-bar">' + tags.map(t => '<span class="chip">' + esc(t) + '</span>').join('') + '</div>' : '') +
    '<div id="tlList">' + arcTimelineHtml(p, all, 'year') + '</div>' +
    '<div style="height:88px"></div></div>';
}
function arcChoiceDetail(sc, p) {
  const cc = arcChoiceCounts(p);
  const os = arcOpts(p);
  const chart = ['pie', 'bar'].indexOf(p.chart) > -1 ? p.chart : 'pie';
  const recs = recsOf(p.id).filter(r => r.data && r.data.optionId != null);
  const last = recs[recs.length - 1];
  const lastTxt = last ? arcOptName(p, last.data.optionId) : '还没记';
  sc.innerHTML = '<div class="page">' + arcTopbar(p) +
    '<section class="hero"><div class="hero-val" style="color:' + p.color + '">' + cc.total + '<small>条</small></div>' +
    '<div class="hero-meta">最近选择：<b>' + esc(lastTxt) + '</b> · ' + esc(p.cat || '其他') + '</div></section>' +
    '<section class="card"><div class="row between"><b class="card-t">选项占比</b><div class="mini-seg ck-seg">' +
      [['pie', '环形'], ['bar', '柱状']].map(v => '<button class="' + (chart === v[0] ? 'on' : '') + '" data-arc="chart" data-v="' + v[0] + '">' + v[1] + '</button>').join('') +
    '</div></div>' +
      (os.length ? '<div id="mainChart" class="main-chart" style="height:236px"></div>'
        : '<div class="chart-empty" style="height:160px"><em>还没有配置选项<br>点右上角 ⋯ 编辑档案，添加选项</em></div>') +
    '</section>' +
    (cc.total ? '<div class="list-h"><b>选项排行</b><span>合计 ' + cc.total + ' 条</span></div><div class="rank-list">' + arcChoiceRankHtml(p, cc) + '</div>' : '') +
    '<div style="height:24px"></div></div>';
  const el = $('#mainChart');
  if (el && os.length) renderChart(el, 'main', chart === 'bar' ? arcChoiceBarOption(p) : arcPieOption(p));
}
function arcChecklistStreak(recs) {
  const ds = new Set();
  recs.forEach(r => { if (r.date && r.data && Array.isArray(r.data.optionIds) && r.data.optionIds.length) ds.add(r.date); });
  const now = new Date();
  const today = todayStr();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!ds.has(today)) d.setDate(d.getDate() - 1);
  let n = 0, guard = 0;
  while (guard++ < 3660 && ds.has(ymd(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function arcChecklistDetail(sc, p) {
  const os = arcOpts(p);
  const recs = recsOf(p.id).filter(r => r.data && Array.isArray(r.data.optionIds));
  const latest = recs.slice().sort((a, b) => a.date < b.date ? 1 : -1)[0];
  const chart = ['calendar', 'bar'].indexOf(p.chart) > -1 ? p.chart : 'calendar';
  const doneDays = recs.filter(r => r.data.optionIds.length > 0).length;
  const streak = arcChecklistStreak(recs);
  const from30 = rangeFrom('d30');
  const recent = recs.filter(r => r.date >= from30 && r.data.optionIds.length > 0);
  const denom = recent.length || 1;
  const lastIds = latest ? latest.data.optionIds.map(String) : [];
  const rows = os.map((o, i) => {
    const cnt = recent.filter(r => r.data.optionIds.map(String).indexOf(String(o.id)) > -1).length;
    const pct = Math.round(cnt / denom * 100);
    return '<div class="rank-row"><div class="rank-top"><b>' + esc(o.name) + '</b><span>' + cnt + ' 次 · ' + pct + '%</span></div>' +
      '<div class="rank-bar"><i style="width:' + Math.max(cnt ? 4 : 0, pct) + '%;background:' + PALETTE[i % PALETTE.length] + '"></i></div></div>';
  }).join('');
  sc.innerHTML = '<div class="page">' + arcTopbar(p) +
    '<section class="hero"><div class="hero-val" style="color:' + p.color + '">' + streak + '<small>天连续</small></div>' +
    '<div class="hero-meta">累计有效日 ' + doneDays + ' 天 · ' +
      (latest ? ('最近 ' + shortYMD(latest.date) + ' · ' + lastIds.length + '/' + os.length + ' 项') : '还没有记录') + '</div></section>' +
    '<section class="card"><div class="row between"><b class="card-t">完成密度</b><div class="mini-seg ck-seg">' +
      [['calendar', '日历'], ['bar', '柱状']].map(v => '<button class="' + (chart === v[0] ? 'on' : '') + '" data-arc="chart" data-v="' + v[0] + '">' + v[1] + '</button>').join('') +
    '</div></div>' +
      (os.length ? '<div id="mainChart" class="main-chart" style="height:236px"></div>'
        : '<div class="chart-empty" style="height:160px"><em>还没有配置选项<br>点右上角 ⋯ 编辑档案，添加选项</em></div>') +
    '</section>' +
    (os.length ? '<div class="list-h"><b>各项完成率</b><span>近 30 天</span></div><div class="rank-list">' + (rows || '<div class="rank-row"><div class="rank-top"><em>近 30 天还没有记录</em></div></div>') + '</div>' : '') +
    '<div style="height:24px"></div></div>';
  const el = $('#mainChart');
  if (el && os.length) renderChart(el, 'main', chart === 'bar' ? arcChecklistBarOption(p) : arcDensityOption(p));
}

/* ================= 图表 option ================= */
function arcToggleClamp(el) {
  const item = el.closest('.tl-item');
  const t = item ? item.querySelector('.tl-text') : null;
  if (!t) return;
  t.classList.toggle('open');
  el.textContent = t.classList.contains('open') ? '收起' : '展开全文';
}
function arcDeleteExtRecord(rid) {
  const r = db.records.find(x => x.id === rid);
  if (!r) return;
  confirmDialog('删除这条记录？', '删除后无法恢复。', () => {
    db.records = db.records.filter(x => x.id !== rid);
    save(); render(false); toast('已删除');
  }, true);
}
function arcOptAct(act, el) {
  if (!S.draft) return;
  syncDraft();
  const os = S.draft.opts || (S.draft.opts = []);
  if (act === 'optadd') {
    const inp = $('#optIn');
    const nm = inp ? String(inp.value || '').trim().slice(0, 12) : '';
    if (!nm) { toast('先写下选项名称，比如 拿铁'); if (inp) inp.focus(); return; }
    if (os.some(o => o.name === nm)) { toast('已经有「' + nm + '」了'); return; }
    os.push({ id: uid(), name: nm });
    render(false);
    setTimeout(() => { const i2 = $('#optIn'); if (i2) i2.focus(); }, 60);
    return;
  }
  const i = Number(el.dataset.i);
  if (!(i >= 0 && i < os.length)) return;
  if (act === 'optdel') os.splice(i, 1);
  else if (act === 'optup' && i > 0) { const t = os[i - 1]; os[i - 1] = os[i]; os[i] = t; }
  else if (act === 'optdn' && i < os.length - 1) { const t = os[i + 1]; os[i + 1] = os[i]; os[i] = t; }
  render(false);
}

/* ================= 卡片菜单 / 分类管理 ================= */
function arcMoveSibling(p, delta) {
  const arr = sortProfiles(db.profiles.filter(x => !x.archivedAt && (x.cat || '其他') === (p.cat || '其他')));
  const i = arr.findIndex(x => x.id === p.id), j = i + delta;
  if (i < 0 || j < 0 || j >= arr.length) return;
  const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
  arr.forEach((x, k) => { x.order = k; });
  save();
}
function arcCardMenu(p) {
  const arr = sortProfiles(db.profiles.filter(x => !x.archivedAt && (x.cat || '其他') === (p.cat || '其他')));
  const idx = arr.findIndex(x => x.id === p.id);
  const canUp = idx > 0, canDn = idx > -1 && idx < arr.length - 1;
  openSheet(arcSheetWrap(
    arcSheetHead(p, p.name, esc(p.cat || '其他') + ' · ' + (p.pin ? '已置顶' : '未置顶')) +
    '<div class="menu">' +
      '<button data-cmk="pin">' + ic('star', 19) + (p.pin ? '取消置顶' : '置顶') + '</button>' +
      '<button data-cmk="up"' + (canUp ? '' : ' disabled') + '>' + ic('down', 19).replace('<svg', '<svg style="transform:rotate(180deg)"') + '上移</button>' +
      '<button data-cmk="down"' + (canDn ? '' : ' disabled') + '>' + ic('down', 19) + '下移</button>' +
      '<button data-cmk="cat">' + ic('edit', 19) + '编辑分类</button>' +
      '<button data-cmk="arch">' + ic('list', 19) + (p.archivedAt ? '恢复追踪' : '归档（停止追踪）') + '</button>' +
      '<button data-cmk="del" class="danger">' + ic('trash', 19) + '删除档案</button>' +
    '</div>'));
  const layer = $('#arcSheetLayer');
  arcSheetBindClose(layer);
  layer.querySelectorAll('[data-cmk]').forEach(b => b.onclick = () => {
    const k = b.dataset.cmk;
    if (k === 'pin') { p.pin = !p.pin; save(); closeSheet(); render(false); toast(p.pin ? '已置顶' : '已取消置顶'); return; }
    if (k === 'up' || k === 'down') { arcMoveSibling(p, k === 'up' ? -1 : 1); closeSheet(); render(false); toast('已调整顺序'); return; }
    if (k === 'cat') { arcEditCatSheet(p); return; }
    if (k === 'arch') {
      if (p.archivedAt) { p.archivedAt = null; save(); closeSheet(); render(false); toast('已恢复追踪'); return; }
      confirmDialog('归档「' + p.name + '」？', '归档后它不再出现在首页、今日快捷记录、目标达成和对比里；历史记录全部保留，可随时在首页底部「已归档」恢复。', () => {
        p.archivedAt = todayStr(); save(); closeSheet(); nav({ view: 'home', pid: null, cat: 'all' }); toast('已归档，可在首页底部恢复');
      });
      return;
    }
    if (k === 'del') {
      confirmDialog('删除「' + p.name + '」？', '会同时删除它的记录，无法恢复。建议先导出 CSV 备份。', () => {
        db.profiles = db.profiles.filter(x => x.id !== p.id);
        db.records = db.records.filter(r => r.pid !== p.id);
        S.statSel = null; save(); closeSheet(); nav({ view: 'home', pid: null, cat: 'all' }); toast('档案已删除');
      }, true);
    }
  });
}
function arcEditCatSheet(p) {
  openSheet(arcSheetWrap(
    arcSheetHead(p, '编辑分类', esc(p.name) + ' · 分类名可自由填') +
    '<div class="fld"><span>分类</span><input id="catEdit" class="txt" maxlength="10" value="' + esc(p.cat || '') + '" placeholder="如 学习 / 健康 / 其他"></div>' +
    '<button class="btn primary block" id="catSave">保存</button><div style="height:8px"></div>'));
  const layer = $('#arcSheetLayer');
  arcSheetBindClose(layer);
  layer.querySelector('#catSave').onclick = () => {
    const v = String(layer.querySelector('#catEdit').value || '').trim().slice(0, 10);
    p.cat = v || '';
    save(); closeSheet(); render(false); toast('分类已更新');
  };
  const inp = layer.querySelector('#catEdit');
  setTimeout(() => { if (inp) inp.focus(); }, 260);
}
function openCatSheet() {
  const map = new Map();
  db.profiles.forEach(p => { const k = p.cat || '其他'; map.set(k, (map.get(k) || 0) + 1); });
  const keys = Array.from(map.keys());
  const rows = keys.map(k => '<div class="cat-row" data-cat="' + esc(k) + '">' +
    '<input class="cat-in" maxlength="10" value="' + esc(k) + '">' +
    '<em>' + map.get(k) + ' 份</em>' +
    '<button data-ck="save">改名</button>' +
    '<button class="danger" data-ck="del">删除</button></div>').join('');
  openSheet(arcSheetWrap(
    '<div class="grab"></div><div class="sheet-h"><span class="sheet-ic" style="background:var(--arc-muted-2);color:var(--ink2)">' + ic('list', 20) + '</span>' +
    '<div class="sh-t"><b>管理分类</b><span>改名成已有分类名 = 合并；删除只把档案归入「其他」</span></div>' +
    '<button class="icon-btn ghost sm" data-x aria-label="关闭">' + ic('close', 16, 2.2) + '</button></div>' +
    (keys.length ? '<div class="cat-list">' + rows + '</div>' : '<div class="day-none" style="margin:6px 0 12px">还没有可管理的分类</div>') +
    '<button class="btn primary block" data-x>完成</button><div style="height:8px"></div>'));
  const layer = $('#arcSheetLayer');
  arcSheetBindClose(layer);
  layer.querySelectorAll('.cat-row').forEach(row => {
    const oldKey = row.dataset.cat;
    const inp = row.querySelector('.cat-in');
    row.querySelector('[data-ck="save"]').onclick = () => {
      const nv = String(inp.value || '').trim().slice(0, 10);
      if (!nv) { toast('分类名不能为空'); inp.focus(); return; }
      if (nv === oldKey) { toast('分类名没有变化'); return; }
      db.profiles.forEach(p => { if ((p.cat || '其他') === oldKey) p.cat = nv; });
      save(); render(false); openCatSheet(); toast('已改名 / 合并到「' + nv + '」');
    };
    row.querySelector('[data-ck="del"]').onclick = () => {
      db.profiles.forEach(p => { if ((p.cat || '其他') === oldKey) p.cat = ''; });
      save(); render(false); openCatSheet(); toast('已删除分类「' + oldKey + '」，档案归入「其他」');
    };
  });
}
