// @layer: L1
/* ============================================================
 * 01eT · 日记「📔 今日日记」模块（2026-12 · D1+ 纸页手账）
 * 职责：日记数据层新字段（mood / tags / entries）的归一与「有没有内容」判据、
 *       今日日记模块的渲染与就地写入（心情 5 档 / 话题标签 / 时间戳条目）
 * 症状：只写心情的那天被当成空日记清掉 · 日记条目存进去变 [object Object] ·
 *       点心情没反应 · 倒数日没有「管理全部」入口
 * 归位：2026-12 由 ui_addrecord.js 的日记域按「今日日记」拆出（不塞进 784 行的原文件）
 * 函数索引（TOC）：diaryTodayTag/diaryTodayTime/diaryTodayNow/diaryTodayEnsure/diaryHasContent/diaryTodayStore/diaryTagLib/diaryTodayTagsHtml/diaryTodayFlowHtml/diaryTodayModuleHtml/diaryTodayRepaint/diaryTodayPaintMood（+14 更多）
 * ============================================================ */

/* 标签候选库住在 appData.diaryTags（初始值 = engine_data 的 DIARY_TAG_DEFAULTS），
   今日的选中标签仍存在 diary.tags；两者分离：删候选库不影响历史日记已打的标签。 */
const DIARY_TAG_MAX = 12;
const DIARY_TAG_LIB_MAX = 30;
const DIARY_ENTRY_MAX = 500;
let _diaryTagCtx = null;   /* 「＋ 标签」弹窗当前编辑的 { prefix, date } */

/* 标签归一：去空白、补 # 前缀、截到 12 字。脏值 → ''（不写空标签进存档） */
function diaryTodayTag(v) {
  const s = String(v == null ? '' : v).replace(/\s+/g, '').replace(/^#+/, '');
  return s ? '#' + s.slice(0, DIARY_TAG_MAX) : '';
}
/* 时间归一成 HH:MM（条目只做显示与排序，不做时区运算）；认不出的 → '' */
function diaryTodayTime(v) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(v == null ? '' : v));
  if (!m) return '';
  const h = Math.min(23, Number(m[1]) || 0);
  const mi = Math.min(59, Number(m[2]) || 0);
  return String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0');
}
/* 现在几点（HH:MM）：新条目的默认时间戳 */
function diaryTodayNow() {
  const d = new Date();
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

/* 新字段归一（幂等）。由 ui_addrecord 的 ensureDiary 调用 —— 老日记没有这三个键，
   不补空壳也能跑（读的时候一律容错），补上之后「这条日记是哪一版写的」不必再靠字段存在与否去猜。
   ★ entries 形状固定 { t:'HH:MM', text:'...' }：老数据/导入数据里若是裸字符串，救成一条无时间戳条目，不丢字。 */
function diaryTodayEnsure(d) {
  if (!d || typeof d !== 'object') return d;
  d.mood = diaryMoodLevel(d.mood);
  if (!Array.isArray(d.tags)) d.tags = [];
  if (!Array.isArray(d.entries)) d.entries = [];
  const out = [];
  for (let i = 0; i < d.entries.length; i++) {
    const e = d.entries[i];
    if (!e) continue;
    const rawText = typeof e === 'string' ? e : e.text;
    const text = String(rawText == null ? '' : rawText).trim().slice(0, DIARY_ENTRY_MAX);
    if (!text) continue;
    out.push({ t: typeof e === 'string' ? '' : diaryTodayTime(e.t), text: text });
  }
  d.entries = out;
  const tg = [];
  for (let i = 0; i < d.tags.length; i++) {
    const t = diaryTodayTag(d.tags[i]);
    if (t && tg.indexOf(t) < 0 && tg.length < DIARY_TAG_MAX) tg.push(t);
  }
  d.tags = tg;
  return d;
}

/* 「这条日记算不算有内容」的**唯一**判据：清理空日记（cleanupEmptyDiaries）与保存（forceSaveDiary）
   都调它 —— 两处各写一份 hasContent 正是「只写心情的日子被清掉」的成因。
   只写心情 / 只打标签 / 只写一条日记，都算有内容；四个都空才删并留墓碑。 */
function diaryHasContent(d) {
  if (!d || typeof d !== 'object') return false;
  const r = d.review || {};
  const fb = d.feedback || {};
  if (d.plan || r.progress || r.shortcomings || r.improvements || r.stop || r.other) return true;
  if (d.gratitude && Array.isArray(d.gratitude.items) && d.gratitude.items.length) return true;
  if (fb.sleepTime || fb.wakeTime || fb.sleepQuality || fb.mentalState) return true;
  if (diaryMoodLevel(d.mood)) return true;
  if (Array.isArray(d.tags) && d.tags.length) return true;
  if (Array.isArray(d.entries) && d.entries.length) return true;
  return false;
}

/* 取「真的会存进 appData.diaries 的那份对象」：ensureDiary 在没写过这天时返回的是临时对象，
   先点心情再保存会丢 —— 所以写入前先落到 appData.diaries 上（留不留由内容判据决定）。 */
function diaryTodayStore(date) {
  if (!appData.diaries[date]) appData.diaries[date] = ensureDiary(date);
  return diaryTodayEnsure(appData.diaries[date]);
}

/* 日记标签库：归一 + 去重（appData.diaryTags；非数组时用默认候选初始化）。
   删除候选后不会再被默认列表补回来 —— 只有空数组才表示用户清过库。 */
function diaryTagLib() {
  if (!Array.isArray(appData.diaryTags)) appData.diaryTags = DIARY_TAG_DEFAULTS.slice();
  const out = [];
  for (let i = 0; i < appData.diaryTags.length; i++) {
    const t = diaryTodayTag(appData.diaryTags[i]);
    if (t && out.indexOf(t) < 0 && out.length < DIARY_TAG_LIB_MAX) out.push(t);
  }
  appData.diaryTags = out;
  return out;
}

/* 标签行：标签库 ∪ 今日已选（历史标签不在库里也看得见），选中态 on；
   点一下 toggle；末尾虚线「＋ 标签」打开管理弹窗（新增 / 删除 / 恢复默认）。 */
function diaryTodayTagsHtml(prefix, date, d) {
  const all = diaryTagLib().slice();
  for (let i = 0; i < d.tags.length; i++) if (all.indexOf(d.tags[i]) < 0) all.push(d.tags[i]);
  let h = all
    .map(function (t) {
      const on = d.tags.indexOf(t) >= 0;
      return `<span class="jr-tag${on ? ' on' : ''}" data-act="diaryTodayToggleTag" data-act-args="${escapeHtml(JSON.stringify([prefix, date, t]))}">${escapeHtml(t)}</span>`;
    })
    .join('');
  h += `<span class="jr-tag add" data-act="openDiaryTagModal" data-act-args="${escapeHtml(JSON.stringify([prefix, date]))}">＋ 标签</span>`;
  return h;
}

/* 条目流：时间 + 竖轨 + 正文（✕ 删一条）。没条目时给一句引导，不留空白。 */
function diaryTodayFlowHtml(prefix, date, d) {
  if (!d.entries.length) return '<div class="jr-empty">还没记。点「＋ 记一笔」写下此刻的想法。</div>';
  let h = '';
  for (let i = 0; i < d.entries.length; i++) {
    const e = d.entries[i];
    h +=
      `<div class="jr-item"><span class="jr-time">${escapeHtml(e.t || '--:--')}</span><span class="jr-rail"></span>` +
      `<div class="jr-txt"><button type="button" class="jr-del" data-act="diaryTodayDelEntry" data-act-args="${escapeHtml(JSON.stringify([prefix, date, i]))}" title="删除这条">✕</button>${escapeHtml(e.text)}</div></div>`;
  }
  return h;
}

/* 独立的「📔 今日日记」模块（D1+）：5 档心情 / 话题标签 / 时间戳条目 / 往期入口。
   旧「其他记录」（review.other）**不再有输入框**（不新写、不迁移、不清空、不双写），
   只在模块底部只读显示 —— 老数据照旧看得见，也不会和新的今日日记并排出现两条。 */
function diaryTodayModuleHtml(prefix, date) {
  const d = diaryTodayEnsure(ensureDiary(date));
  let moodHtml = '';
  for (let i = 1; i <= 5; i++) {
    moodHtml +=
      `<button type="button" class="jr-mood${d.mood === i ? ' on' : ''}" id="${prefix}_jrm_${date}_${i}"` +
      ` data-act="diaryTodaySetMood" data-act-args="${escapeHtml(JSON.stringify([prefix, date, i]))}"><em>${DIARY_MOOD_EMOJI[i]}</em>${DIARY_MOOD_WORD[i]}</button>`;
  }
  const old = String((d.review && d.review.other) || '').trim();
  const oldHtml = old
    ? `<div class="jr-old"><b>历史其他记录</b><span>（旧版「其他记录」只读保留，不迁移不清空）</span><p>${escapeHtml(old)}</p></div>`
    : '';
  const md = date.slice(5).replace('-', '/');
  return (
    `<div class="jr-diary" id="${prefix}_jr_${date}">` +
    `<div class="jr-dh"><h3>📔 今日日记 <span id="${prefix}_jrcnt_${date}">${d.entries.length} 条 · ${md}</span></h3>` +
    `<button type="button" class="jr-writebtn" data-act="diaryTodayFocusInput" data-act-args="${escapeHtml(JSON.stringify([prefix, date]))}">＋ 写一条</button></div>` +
    `<div class="jr-moodrow"><span class="jr-moodlab">今天心情</span><div class="jr-moods">${moodHtml}</div></div>` +
    `<div class="jr-tagrow" id="${prefix}_jrtags_${date}">${diaryTodayTagsHtml(prefix, date, d)}</div>` +
    `<div class="jr-flow" id="${prefix}_jrflow_${date}">${diaryTodayFlowHtml(prefix, date, d)}</div>` +
    `<div class="jr-input"><input type="time" class="jr-t" id="${prefix}_jrt_${date}" value="${diaryTodayNow()}">` +
    `<textarea class="jr-x" id="${prefix}_jrx_${date}" maxlength="${DIARY_ENTRY_MAX}" placeholder="此刻想记点什么？心情、杂事、突然的想法…" data-input="diaryAutoGrow" data-input-args='["@this"]' ></textarea>` +
    `<button type="button" class="jr-addbtn" data-act="diaryTodayAddEntry" data-act-args="${escapeHtml(JSON.stringify([prefix, date]))}">＋ 记一笔</button></div>` +
    `<div class="jr-more"><span>📚 往期日记</span><b data-act="openCalendarModal">共 ${diaryTodayCount()} 篇 · 查看 ›</b></div>` +
    oldHtml +
    `</div>`
  );
}

/* 局部重画：只刷「条数 / 标签 / 条目」三个容器 + 心情按钮选中态。
   **不整块 innerHTML 重刷** —— 输入框里刚打的字、复盘 textarea 的内容都不许丢。 */
function diaryTodayRepaint(prefix, date) {
  const d = diaryTodayEnsure(ensureDiary(date));
  const cnt = document.getElementById(prefix + '_jrcnt_' + date);
  if (cnt) cnt.textContent = d.entries.length + ' 条 · ' + date.slice(5).replace('-', '/');
  const tags = document.getElementById(prefix + '_jrtags_' + date);
  if (tags) tags.innerHTML = diaryTodayTagsHtml(prefix, date, d);
  const flow = document.getElementById(prefix + '_jrflow_' + date);
  if (flow) flow.innerHTML = diaryTodayFlowHtml(prefix, date, d);
  diaryTodayPaintMood(prefix, date, d.mood);
}

/* 心情选中态（5 档只高亮一个；0 = 没记，全不亮） */
function diaryTodayPaintMood(prefix, date, mood) {
  for (let i = 1; i <= 5; i++) {
    const b = document.getElementById(prefix + '_jrm_' + date + '_' + i);
    if (b) b.classList.toggle('on', mood === i);
  }
}

/* 点心情：写 diary.mood（再点同一档 = 取消，不强制每天必须选）→ 局部重画 → 触发自动保存链路 */
function diaryTodaySetMood(prefix, date, v) {
  const d = diaryTodayStore(date);
  const lv = diaryMoodLevel(v);
  d.mood = d.mood === lv ? 0 : lv;
  diaryTodayPaintMood(prefix, date, d.mood);
  forceSaveDiary(date);
}

/* 点标签：选中 / 取消（自定义标签取消后即从行里消失 —— 删除就这一条路，不再造第二个按钮） */
function diaryTodayToggleTag(prefix, date, tag) {
  const d = diaryTodayStore(date);
  const t = diaryTodayTag(tag);
  if (!t) return;
  const at = d.tags.indexOf(t);
  if (at >= 0) d.tags.splice(at, 1);
  else if (d.tags.length < DIARY_TAG_MAX) d.tags.push(t);
  diaryTodayRepaint(prefix, date);
  forceSaveDiary(date);
}

/* ===== 日记标签管理弹窗（「＋ 标签」入口） ===== */
function openDiaryTagModal(prefix, date) {
  _diaryTagCtx = { prefix: prefix, date: date };
  const inp = document.getElementById('diaryTagNewInput');
  if (inp) inp.value = '';
  if (typeof UIFX !== 'undefined' && UIFX.showModal) UIFX.showModal('diaryTagModal');
  renderDiaryTagModal();
}
function renderDiaryTagModal() {
  const box = document.getElementById('diaryTagModalList');
  if (!box || !_diaryTagCtx) return;
  const lib = diaryTagLib();
  if (!lib.length) {
    box.innerHTML = '<div class="jr-tagm-empty">标签库是空的：在上面输入一个新标签，或点下方「恢复默认」。</div>';
    return;
  }
  const d = ensureDiary(_diaryTagCtx.date);
  const sel = Array.isArray(d.tags) ? d.tags : [];
  box.innerHTML = lib
    .map(function (t) {
      const on = sel.indexOf(t) >= 0;
      const pick = escapeHtml(JSON.stringify([_diaryTagCtx.prefix, _diaryTagCtx.date, t]));
      const del = escapeHtml(JSON.stringify([t]));
      return (
        '<span class="jr-tag' + (on ? ' on' : '') + '">' +
        '<span class="jr-tag-pick" data-act="diaryTagModalToggle" data-act-args="' + pick + '">' + escapeHtml(t) + '</span>' +
        '<span class="jr-tag-del" data-act="diaryTagModalDelete" data-act-args="' + del + '" title="从标签库删除">✕</span>' +
        '</span>'
      );
    })
    .join('');
}
function diaryTagModalToggle(prefix, date, tag) {
  diaryTodayToggleTag(prefix, date, tag);
  renderDiaryTagModal();
}
/* 弹窗内新增：进标签库 + 同时选中今天；重名只选中不重复添加 */
function diaryTagModalAdd() {
  if (!_diaryTagCtx) return;
  const inp = document.getElementById('diaryTagNewInput');
  const t = diaryTodayTag(inp && inp.value);
  if (!t) {
    if (typeof showToast === 'function') showToast('标签不能为空（最多 12 字）');
    if (inp && inp.focus) inp.focus();
    return;
  }
  const lib = diaryTagLib();
  if (lib.indexOf(t) < 0) {
    if (lib.length >= DIARY_TAG_LIB_MAX) {
      if (typeof showToast === 'function') showToast('标签库最多 ' + DIARY_TAG_LIB_MAX + ' 个');
      return;
    }
    lib.push(t);
    appData.diaryTags = lib;
    if (typeof saveData === 'function') saveData();
  }
  const d = diaryTodayStore(_diaryTagCtx.date);
  if (d.tags.indexOf(t) < 0 && d.tags.length < DIARY_TAG_MAX) d.tags.push(t);
  if (inp) inp.value = '';
  diaryTodayRepaint(_diaryTagCtx.prefix, _diaryTagCtx.date);
  renderDiaryTagModal();
  forceSaveDiary(_diaryTagCtx.date);
  if (typeof showToast === 'function') showToast('已选中「' + t + '」');
}
/* 从标签库删除：只影响候选，今天/历史日记里已经打过的标签保留 */
function diaryTagModalDelete(tag) {
  const t = diaryTodayTag(tag);
  const lib = diaryTagLib();
  const i = lib.indexOf(t);
  if (i < 0) return;
  lib.splice(i, 1);
  appData.diaryTags = lib;
  if (typeof saveData === 'function') saveData();
  renderDiaryTagModal();
  if (_diaryTagCtx) diaryTodayRepaint(_diaryTagCtx.prefix, _diaryTagCtx.date);
  if (typeof showToast === 'function') showToast('已从标签库移除「' + t + '」');
}
/* 恢复默认候选：只补缺失的默认标签，不删用户自己加的 */
function diaryTagRestoreDefaults() {
  const lib = diaryTagLib();
  let added = 0;
  DIARY_TAG_DEFAULTS.forEach(function (x) {
    const t = diaryTodayTag(x);
    if (t && lib.indexOf(t) < 0 && lib.length < DIARY_TAG_LIB_MAX) {
      lib.push(t);
      added++;
    }
  });
  if (added) {
    appData.diaryTags = lib;
    if (typeof saveData === 'function') saveData();
  }
  renderDiaryTagModal();
  if (typeof showToast === 'function') showToast(added ? '已恢复默认标签（新增 ' + added + ' 个）' : '默认标签都在');
}

/* 记一笔：时间取输入框（空则用当前 HH:MM），正文必填；进 diary.entries 后按时间排序 */
function diaryTodayAddEntry(prefix, date) {
  const ta = document.getElementById(prefix + '_jrx_' + date);
  const ti = document.getElementById(prefix + '_jrt_' + date);
  const text = String((ta && ta.value) || '').trim().slice(0, DIARY_ENTRY_MAX);
  if (!text) {
    if (typeof showToast === 'function') showToast('先写点什么，再记一笔');
    if (ta && ta.focus) ta.focus();
    return;
  }
  const d = diaryTodayStore(date);
  d.entries.push({ t: diaryTodayTime(ti && ti.value) || diaryTodayNow(), text: text });
  d.entries.sort(function (a, b) { return String(a.t || '').localeCompare(String(b.t || '')); });
  if (ta) ta.value = '';
  diaryTodayRepaint(prefix, date);
  forceSaveDiary(date);
}

/* 删一条条目（按当前列表下标）：删完重画，条目全删光也不会连带删掉这天的其它内容 */
function diaryTodayDelEntry(prefix, date, idx) {
  const d = diaryTodayStore(date);
  const i = Number(idx);
  if (!(i >= 0 && i < d.entries.length)) return;
  d.entries.splice(i, 1);
  diaryTodayRepaint(prefix, date);
  forceSaveDiary(date);
}

/* 「＋ 写一条」：把光标送到随手记输入框（不重画页面，键盘不会弹两次） */
function diaryTodayFocusInput(prefix, date) {
  const ta = document.getElementById(prefix + '_jrx_' + date);
  if (ta && ta.focus) ta.focus();
}

/* 这天的日记里「有内容的天数」（模块底部「往期日记 · 共 N 篇」用） */
function diaryTodayCount() {
  const ds = appData.diaries || {};
  let n = 0;
  Object.keys(ds).forEach(function (k) {
    if (diaryHasContent(ds[k])) n++;
  });
  return n;
}

/* 日记全文（日历搜索用）：把复盘 / 标签 / 条目正文都算进去 ——
   只搜 4 栏复盘的话，只写了今日日记的那天在搜索里等于不存在。 */
function diarySearchText(d) {
  if (!d || typeof d !== 'object') return '';
  const r = d.review || {};
  const bits = [d.plan, r.progress, r.shortcomings, r.improvements, r.stop, r.other];
  if (Array.isArray(d.tags)) bits.push(d.tags.join(' '));
  if (Array.isArray(d.entries)) {
    for (let i = 0; i < d.entries.length; i++) if (d.entries[i]) bits.push(d.entries[i].text);
  }
  return bits.filter(Boolean).join(' ');
}

/* 倒数日「管理全部倒数日」：跳计划页 → 倒数日专区（复用现有 switchView + switchPlanTab，
   不新造一套入口；倒数日从日志页搬去计划页之后，这里是它唯一的跨页跳转）。 */
function openPlanCountdowns() {
  if (typeof switchView === 'function') switchView('plan');
  if (typeof switchPlanTab === 'function') switchPlanTab('countdown');
  const v = document.getElementById('view-plan');
  if (v && v.scrollIntoView) {
    try { v.scrollIntoView({ block: 'start' }); } catch (e) { if (window.__silent) window.__silent(e, '01eT:openPlanCountdowns'); }
  }
}
