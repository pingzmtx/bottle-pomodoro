// @layer: L1
/* ===== 模块: ui_lifereview_peek.js | 职责: 复盘内嵌预览（日记 / 日志就在复盘弹窗里看，不跳页、不丢草稿）| 分组: ui =====
 * 原来复盘里的「打开日记 › / 日记 › / 日志 ›」是关掉复盘弹窗、切到日志页再筛日期，
 * 回来还得靠恢复条接草稿（而且真机上跳转常不到位）。现在改成在 #lifeReviewModalBox 里
 * 盖一层全屏预览：当前这一步的字原样留着，看完点「‹ 返回复盘」就回去继续写。
 * 只读、实时取 appData.diaries / appData.records / appData.todoDoneLog / appData.memos。
 * 范围 range：'YYYY'（年 → 12 个月入口）/ 'YYYY-MM'（整月）/ 'YYYY-MM-DD'（某天）。
 * 函数索引（TOC）：_rvPeekPad/_rvPeekNorm/_rvPeekTitle/_rvPeekDayLabel/rvPeekOpen/rvPeekClose/rvPeekReset/rvPeekKind/rvPeekShift/rvPeekWholeMonth/rvPeekPickMonth/_rvPeekNavHtml（+9 更多）
 * ============================================================ */
let _rvPeek = { open: false, kind: 'diary', range: '' };

function _rvPeekPad(n) { return (n < 10 ? '0' : '') + n; }
function _rvPeekNorm(range) {
  const r = String(range || '').trim();
  if (/^\d{4}(-\d{2}(-\d{2})?)?$/.test(r)) return r;
  return (typeof getTodayStr === 'function') ? getTodayStr() : '';
}
function _rvPeekTitle() {
  const r = String(_rvPeek.range || '');
  const y = r.slice(0, 4);
  const m = r.length >= 7 ? Number(r.slice(5, 7)) : 0;
  const dd = r.length >= 10 ? Number(r.slice(8, 10)) : 0;
  const span = r.length === 4 ? (y + ' 年')
    : (r.length === 7 ? (y + ' 年 ' + m + ' 月') : (y + ' 年 ' + m + ' 月 ' + dd + ' 日'));
  return (_rvPeek.kind === 'log' ? '🍅 日志' : '📔 日记') + ' · ' + span;
}
function _rvPeekDayLabel(ds) {
  const wcn = (typeof cnWeekdayOf === 'function') ? cnWeekdayOf(ds) : '';
  return Number(ds.slice(5, 7)) + ' 月 ' + Number(ds.slice(8, 10)) + ' 日' + (wcn ? ' ' + wcn : '');
}

/* ---------- 打开 / 关闭 / 切换 ---------- */
function rvPeekOpen(kind, range) {
  _rvPeek = { open: true, kind: kind === 'log' ? 'log' : 'diary', range: _rvPeekNorm(range) };
  renderLifeReviewPeek();
}
function rvPeekClose() {
  _rvPeek.open = false;
  renderLifeReviewPeek();
}
function rvPeekReset() {
  _rvPeek.open = false;
  renderLifeReviewPeek();
}
function rvPeekKind(kind) {
  const k = (kind === 'log' || kind === 'diary') ? kind : (_rvPeek.kind === 'log' ? 'diary' : 'log');
  _rvPeek.kind = k;
  renderLifeReviewPeek();
}
function rvPeekShift(delta) {
  const r = String(_rvPeek.range || '');
  const d = Number(delta) || 0;
  if (!r || !d) return;
  if (r.length === 4) {
    _rvPeek.range = String(Number(r) + d);
  } else if (r.length === 7) {
    const dt = new Date(Number(r.slice(0, 4)), Number(r.slice(5, 7)) - 1 + d, 1);
    _rvPeek.range = dt.getFullYear() + '-' + _rvPeekPad(dt.getMonth() + 1);
  } else if (r.length === 10) {
    const dt = new Date(Number(r.slice(0, 4)), Number(r.slice(5, 7)) - 1, Number(r.slice(8, 10)) + d);
    _rvPeek.range = dt.getFullYear() + '-' + _rvPeekPad(dt.getMonth() + 1) + '-' + _rvPeekPad(dt.getDate());
  }
  renderLifeReviewPeek();
}
function rvPeekWholeMonth() {
  if (String(_rvPeek.range || '').length === 10) { _rvPeek.range = _rvPeek.range.slice(0, 7); renderLifeReviewPeek(); }
}
function rvPeekPickMonth(m) {
  const mm = String(m || '');
  if (!/^\d{2}$/.test(mm)) return;
  const y = String(_rvPeek.range || '').slice(0, 4);
  _rvPeek.range = y + '-' + mm;
  renderLifeReviewPeek();
}

/* ---------- 导航条 ---------- */
function _rvPeekNavHtml() {
  const r = String(_rvPeek.range || '');
  const prev = r.length === 4 ? '‹ 上一年' : (r.length === 7 ? '‹ 上一月' : '‹ 前一天');
  const next = r.length === 4 ? '下一年 ›' : (r.length === 7 ? '下一月 ›' : '后一天 ›');
  let h = '<div class="rv-peek-nav-in">';
  h += '<button class="rv-peek-nb" data-act="rvPeekShift" data-args=\'[-1]\'>' + prev + '</button>';
  if (r.length === 10) h += '<button class="rv-peek-nb" data-act="rvPeekWholeMonth">看整月</button>';
  h += '<button class="rv-peek-nb" data-act="rvPeekShift" data-args=\'[1]\'>' + next + '</button>';
  h += '</div>';
  return h;
}

/* ---------- 年视图：先选月份（12 格，带条数） ---------- */
function _rvPeekYearHtml(kind) {
  const y = String(_rvPeek.range || '').slice(0, 4);
  const counts = {};
  if (kind === 'log') {
    (appData.records || []).forEach(function (r) {
      const ds = (r && r.startTime) ? getDateStr(r.startTime) : '';
      if (ds.slice(0, 4) === y) { const m = ds.slice(5, 7); counts[m] = (counts[m] || 0) + 1; }
    });
  } else {
    Object.keys(appData.diaries || {}).forEach(function (k) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && k.slice(0, 4) === y && appData.diaries[k]) {
        const m = k.slice(5, 7); counts[m] = (counts[m] || 0) + 1;
      }
    });
  }
  let h = '<div class="rv-peek-months">';
  for (let m = 1; m <= 12; m++) {
    const k = (m < 10 ? '0' : '') + m;
    const n = counts[k] || 0;
    h += '<button class="rv-peek-mb" data-act="rvPeekPickMonth" data-args=\'' + JSON.stringify([k]) + '\'>'
      + m + ' 月<span class="rv-peek-mn">' + (n ? (n + (kind === 'log' ? ' 条' : ' 天')) : '—') + '</span></button>';
  }
  h += '</div>';
  return h;
}

/* ---------- 日记：一天一张卡，全文显示（不截断） ---------- */
function _rvPeekDiaryRows(d) {
  const out = [];
  const o = (d && typeof d === 'object') ? d : {};
  const r = (o.review && typeof o.review === 'object') ? o.review : {};
  const put = function (k, v) {
    const s = String(v == null ? '' : v).trim();
    if (s) out.push({ k: k, v: s });
  };
  put('今日计划', o.plan);
  put('进步', r.progress);
  put('不足', r.shortcomings);
  put('改进', r.improvements);
  put('该停止', r.stop);
  put('其他', r.other);
  const gi = (o.gratitude && Array.isArray(o.gratitude.items) ? o.gratitude.items : [])
    .map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean);
  if (gi.length) out.push({ k: '感恩', v: gi.join('\n') });
  const fb = (o.feedback && typeof o.feedback === 'object') ? o.feedback : {};
  const bits = [];
  const st = String(fb.sleepTime == null ? '' : fb.sleepTime).trim();
  const wk = String(fb.wakeTime == null ? '' : fb.wakeTime).trim();
  if (st || wk) bits.push('😴 ' + (st || '—') + ' 睡 / ' + (wk || '—') + ' 起');
  if (String(fb.sleepQuality || '').trim()) bits.push('睡眠 ' + String(fb.sleepQuality).trim());
  if (String(fb.mentalState || '').trim()) bits.push('精神 ' + String(fb.mentalState).trim());
  if (bits.length) out.push({ k: '状态', v: bits.join(' · ') });
  /* 📔 今日日记（2026-12）：心情 / 标签 / 时间戳条目 —— 显式成行，
     否则兜底分支会把 entries（对象数组）印成 [object Object]、把 mood（数字）整个吞掉。 */
  const mt = diaryMoodText(o.mood);
  if (mt) out.push({ k: '心情', v: mt });
  const tg = (Array.isArray(o.tags) ? o.tags : [])
    .map(function (x) { return diaryTodayTag(x); }).filter(Boolean);
  if (tg.length) out.push({ k: '标签', v: tg.join(' ') });
  const en = (Array.isArray(o.entries) ? o.entries : [])
    .map(function (x) {
      const t = String((x && x.text) || '').trim();
      return t ? ((x.t ? String(x.t) + ' ' : '') + t) : '';
    }).filter(Boolean);
  if (en.length) out.push({ k: '今日日记', v: en.join('\n') });
  /* 兜底：表外的新字段也显示，不静默吞掉 */
  const skip = ['plan', 'review', 'gratitude', 'feedback', 'planSnapshot', 'uid', 'updatedAt', 'mood', 'tags', 'entries'];
  Object.keys(o).forEach(function (k) {
    if (skip.indexOf(k) >= 0) return;
    const v = o[k];
    let t = '';
    if (typeof v === 'string') t = v.trim();
    else if (Array.isArray(v)) t = v.map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean).join('\n');
    if (t) out.push({ k: k, v: t });
  });
  return out;
}
function _rvPeekDayFacts(ds) {
  const TFRecall = window.TFRecall;
  if (!TFRecall || typeof TFRecall.lifeDayFacts !== 'function') return null;
  try {
    return TFRecall.lifeDayFacts(appData.records || [], appData.todos || [], ds,
      { todoDoneLog: appData.todoDoneLog, memos: appData.memos, today: getTodayStr() });
  } catch (e) { return null; }
}
function _rvPeekDiaryDayHtml(ds, d) {
  const rows = _rvPeekDiaryRows(d);
  const facts = _rvPeekDayFacts(ds);
  let h = '<div class="rv-peek-day"><div class="rv-peek-dd"><span>' + _rvPeekDayLabel(ds) + '</span></div>';
  rows.forEach(function (r) {
    h += '<div class="rv-peek-row"><span class="rv-peek-k">' + escapeHtml(r.k) + '</span>'
      + '<span class="rv-peek-v">' + escapeHtml(r.v) + '</span></div>';
  });
  if (facts) {
    const bits = [];
    if (facts.minutes) bits.push('专注 ' + facts.minutes + ' 分钟');
    if (facts.pomo) bits.push(facts.pomo + ' 个番茄');
    if (facts.tasks && facts.tasks.length) bits.push(facts.tasks.slice(0, 3).join('、') + (facts.tasks.length > 3 ? ' 等' : ''));
    if (facts.doneTodos && facts.doneTodos.length) bits.push('完成 ' + facts.doneTodos.length + ' 项');
    if (facts.memos && facts.memos.length) bits.push('备忘 ' + facts.memos.length + ' 条');
    if (bits.length) h += '<div class="rv-peek-focus">' + escapeHtml(bits.join(' · ')) + '</div>';
  }
  h += '</div>';
  return h;
}
function _rvPeekDiaryHtml() {
  if (String(_rvPeek.range || '').length === 4) return _rvPeekYearHtml('diary');
  const range = String(_rvPeek.range || '');
  const diaries = appData.diaries || {};
  const days = Object.keys(diaries).filter(function (k) {
    return /^\d{4}-\d{2}-\d{2}$/.test(k) && k.indexOf(range) === 0 && diaries[k];
  }).sort().reverse();
  let h = '';
  days.forEach(function (ds) { h += _rvPeekDiaryDayHtml(ds, diaries[ds]); });
  if (!h) {
    h = '<div class="rv-peek-empty">这段时间没写日记。<br>想看看干了什么，点右上角「看日志 ›」。</div>';
  }
  return h;
}

/* ---------- 日志：专注流水按天分组（时间 / 任务 / 时长），附完成与备忘 ---------- */
function _rvPeekRecMin(r) {
  if (!r || r.type === 'incomplete' || r.type === 'log') return 0;
  const sec = Number(r.effectiveSeconds) || 0;
  return sec > 0 ? Math.max(1, Math.round(sec / 60)) : 0;
}
function _rvPeekLogDayHtml(ds, list) {
  const facts = _rvPeekDayFacts(ds);
  let h = '<div class="rv-peek-day"><div class="rv-peek-dd"><span>' + _rvPeekDayLabel(ds) + '</span>';
  if (facts && (facts.minutes || facts.pomo)) {
    const bits = [];
    if (facts.minutes) bits.push(facts.minutes + ' 分钟');
    if (facts.pomo) bits.push(facts.pomo + ' 个番茄');
    h += '<span class="rv-peek-dm">' + bits.join(' · ') + '</span>';
  }
  h += '</div>';
  list.forEach(function (r) {
    const t = r.startTime ? fmtTime(new Date(r.startTime)) : '';
    const name = String(r.taskName == null ? '' : r.taskName).trim() || '专注';
    const mins = _rvPeekRecMin(r);
    const tail = r.type === 'incomplete' ? '未完成' : (mins ? mins + ' 分钟' : '');
    h += '<div class="rv-peek-rec"><span class="rv-peek-rt">' + escapeHtml(t) + '</span>'
      + '<span class="rv-peek-rn">' + escapeHtml(name)
      + (r.note ? ' <span class="rv-peek-note">' + escapeHtml(String(r.note).trim()) + '</span>' : '')
      + '</span><span class="rv-peek-rm">' + escapeHtml(tail) + '</span></div>';
  });
  if (facts && facts.doneTodos && facts.doneTodos.length) {
    h += '<div class="rv-peek-row"><span class="rv-peek-k">完成</span><span class="rv-peek-v">'
      + escapeHtml(facts.doneTodos.join(' / ')) + '</span></div>';
  }
  if (facts && facts.memos && facts.memos.length) {
    h += '<div class="rv-peek-row"><span class="rv-peek-k">备忘</span><span class="rv-peek-v">'
      + escapeHtml(facts.memos.join(' / ')) + '</span></div>';
  }
  h += '</div>';
  return h;
}
function _rvPeekLogHtml() {
  if (String(_rvPeek.range || '').length === 4) return _rvPeekYearHtml('log');
  const range = String(_rvPeek.range || '');
  let recs = (appData.records || []).filter(function (r) {
    return r && r.startTime && getDateStr(r.startTime).indexOf(range) === 0;
  }).sort(function (a, b) { return b.startTime - a.startTime; });
  if (!recs.length) return '<div class="rv-peek-empty">这段时间没有专注记录。<br>换个范围，或点右上角「看日记 ›」。</div>';
  let cut = false;
  if (recs.length > 300) { recs = recs.slice(0, 300); cut = true; }
  const byDay = {}, order = [];
  recs.forEach(function (r) {
    const ds = getDateStr(r.startTime);
    if (!byDay[ds]) { byDay[ds] = []; order.push(ds); }
    byDay[ds].push(r);
  });
  let h = '';
  order.forEach(function (ds) { h += _rvPeekLogDayHtml(ds, byDay[ds]); });
  if (cut) h += '<div class="rv-peek-empty">这段记录太多，只显示最近的 300 条 —— 按月看更清楚。</div>';
  return h;
}

/* ---------- 渲染 ---------- */
function renderLifeReviewPeek() {
  const box = document.getElementById('rvPeek');
  if (!box) return;
  if (!_rvPeek.open) {
    if (box.classList) box.classList.remove('show');
    box.style.display = 'none';
    return;
  }
  box.style.display = 'flex';
  if (box.classList) box.classList.add('show');
  if (!box.firstChild) {
    box.innerHTML = '<div class="rv-peek-hd">'
      + '<button class="rv-peek-back" data-act="rvPeekClose">‹ 返回复盘</button>'
      + '<span class="rv-peek-tt" id="rvPeekTitle"></span>'
      + '<button class="rv-peek-kind" id="rvPeekKind" data-act="rvPeekKind">看日志 ›</button>'
      + '</div><div class="rv-peek-nav" id="rvPeekNav"></div><div class="rv-peek-body" id="rvPeekBody"></div>';
  }
  const title = document.getElementById('rvPeekTitle');
  if (title) title.textContent = _rvPeekTitle();
  const kindBtn = document.getElementById('rvPeekKind');
  if (kindBtn) kindBtn.textContent = (_rvPeek.kind === 'log' ? '看日记 ›' : '看日志 ›');
  const nav = document.getElementById('rvPeekNav');
  if (nav) nav.innerHTML = _rvPeekNavHtml();
  const body = document.getElementById('rvPeekBody');
  if (body) {
    body.innerHTML = (_rvPeek.kind === 'log') ? _rvPeekLogHtml() : _rvPeekDiaryHtml();
    body.scrollTop = 0;
  }
}

window.rvPeekOpen = rvPeekOpen;
window.rvPeekClose = rvPeekClose;
window.rvPeekReset = rvPeekReset;
window.rvPeekKind = rvPeekKind;
window.rvPeekShift = rvPeekShift;
window.rvPeekWholeMonth = rvPeekWholeMonth;
window.rvPeekPickMonth = rvPeekPickMonth;
