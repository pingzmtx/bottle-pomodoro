// @layer: L1
/* ============================================================
 * 01eM · 统计「📊 分析」页 · 🧠 情绪与身心 面板（2026-12）
 * 职责：把日记的 diary.mood / diary.tags / diary.entries + 今日反馈 + 原有身心数据
 *       （睡眠/精神/电量/愉悦）汇成：月度概览 · 近 14 天趋势 · 年度心情日历 ·
 *       自动发现 · 今日反馈月均 · 标签 Top
 * 症状：情绪汇总要另开一个 tab · 没填的日子被补 0 拉低均值 · 空数据显示 0 / NaN / --%
 * 归位：不新增 tab（📊 分析 二级导航原样），扩的是 #moodBox 里原来的「身心状态趋势」
 * 口径：**没填的日子留空，不补 0**；只用已经填过的东西，不多加一项
 * 函数索引（TOC）：moodPickerToggle/moodPickYearShift/moodPickMonth/moodPickToday/moodStreakDays/moodMonthKey/moodDayList/moodOfDate/moodAggMonth/moodSeriesDays/moodChartSvg/moodYearRows（+8 更多）
 * ============================================================ */

/* 面板当前看的月份偏移：0 = 本月，-1 = 上月。只改这一处状态，渲染一律从它推。 */
let moodMonthOffset = 0;

/* 月份选择面板（原型右上「2026 年 12 月 ▾」展开）：开关 + 当前浏览的年份 */
let moodPickerOpen = false;
let moodPickYear = null;
function moodPickerToggle() {
  moodPickerOpen = !moodPickerOpen;
  if (moodPickerOpen) moodPickYear = moodMonthKey(moodMonthOffset).y;
  renderMoodPanel();
}
function moodPickYearShift(delta) {
  if (moodPickYear == null) moodPickYear = moodMonthKey(moodMonthOffset).y;
  moodPickYear = Number(moodPickYear) + (Number(delta) || 0);
  renderMoodPanel();
}
function moodPickMonth(month) {
  const now = new Date();
  const y = moodPickYear == null ? now.getFullYear() : Number(moodPickYear);
  moodMonthOffset = (y - now.getFullYear()) * 12 + (Number(month) - 1 - now.getMonth());
  moodPickerOpen = false;
  renderMoodPanel();
}
function moodPickToday() {
  moodMonthOffset = 0;
  moodPickerOpen = false;
  renderMoodPanel();
}
/* 连续记录 N 天：从今天（今天没记就从昨天）往前连续「有心情」的天数；断了即停 */
function moodStreakDays() {
  let n = 0;
  const d = new Date();
  if (!moodOfDate(getDateStr(d))) d.setDate(d.getDate() - 1);
  for (let i = 0; i < 400; i++) {
    if (!moodOfDate(getDateStr(d))) break;
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/* 月份键（{ y, m, ym }）：m 为 1..12，ym 为 'YYYY-MM' */
function moodMonthKey(offset) {
  const now = new Date();
  const base = new Date(now.getFullYear(), now.getMonth() + (Number(offset) || 0), 1);
  const y = base.getFullYear();
  const m = base.getMonth() + 1;
  return { y: y, m: m, ym: y + '-' + String(m).padStart(2, '0') };
}
/* 某月的所有日期键（'YYYY-MM-DD'，按日序） */
function moodDayList(ym) {
  const y = Number(String(ym).slice(0, 4));
  const m = Number(String(ym).slice(5, 7));
  const n = new Date(y, m, 0).getDate();
  const out = [];
  for (let d = 1; d <= n; d++) out.push(ym + '-' + String(d).padStart(2, '0'));
  return out;
}
/* 一天的日记 → 当日心情档位（0 = 没记）。读法容错：老日记没有 mood 这个键。 */
function moodOfDate(ds) {
  const d = (appData.diaries || {})[ds];
  return d ? diaryMoodLevel(d.mood) : 0;
}

/* 月度聚合（纯读）：只统计「填过的日子」——分母是已记天数，不是自然日天数。
   没填的不补 0，所以 avg 不会因为「这几天没记」被拉低。 */
function moodAggMonth(ym) {
  const days = moodDayList(ym);
  const dist = [0, 0, 0, 0, 0];
  let sum = 0;
  let count = 0;
  let fbCount = 0;
  for (let i = 0; i < days.length; i++) {
    const ds = days[i];
    const lv = moodOfDate(ds);
    if (lv) {
      dist[lv - 1]++;
      sum += lv;
      count++;
    }
    const d = (appData.diaries || {})[ds];
    const fb = (d && d.feedback) || {};
    if (fb.sleepTime || fb.wakeTime || fb.sleepQuality || fb.mentalState) fbCount++;
  }
  return {
    ym: ym,
    days: days,
    dist: dist,
    count: count,
    fbCount: fbCount,
    avg: count ? Math.round((sum / count) * 10) / 10 : null
  };
}

/* 近 N 天序列（默认 14）：心情 + 原有睡眠/精神/电量/愉悦。
   电量/愉悦取 getStatsCache().byDate（统计层唯一口径，不在这里再算一遍记录聚合）。 */
function moodSeriesDays(n) {
  const len = Number(n) > 0 ? Number(n) : 14;
  const SC = typeof getStatsCache === 'function' ? getStatsCache() : null;
  const byDate = (SC && SC.byDate) || {};
  const out = [];
  const today = new Date();
  for (let i = len - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const ds = getDateStr(d);
    const dy = (appData.diaries || {})[ds];
    const fb = (dy && dy.feedback) || {};
    const b = byDate[ds] || null;
    out.push({
      date: ds,
      label: d.getMonth() + 1 + '/' + d.getDate(),
      mood: dy ? diaryMoodLevel(dy.mood) || null : null,
      sleep: fb.sleepQuality ? parseInt(fb.sleepQuality, 10) || null : null,
      mental: fb.mentalState ? parseInt(fb.mentalState, 10) || null : null,
      energy: b && b.energyN ? Math.round(b.energySum / b.energyN) : null,
      pleasure: b && b.moodN ? Math.round(b.moodSum / b.moodN) : null
    });
  }
  return out;
}

/* 折线 SVG：心情 1–5 与 睡眠/精神/电量/愉悦 1–10 叠在同一条时间轴上。
   断点不连线（没记就是没记，不插值）—— 补 0 会把折线拉到底，看着像「那天很糟」。 */
function moodChartSvg(series) {
  const W = 322;
  const H = 132;
  const L = 18;
  const R = 316;
  const TOP = 10;
  const BOT = 106;
  const n = series.length;
  const xAt = function (i) { return L + (i * (R - L)) / Math.max(1, n - 1); };
  const yAt = function (v, max) { return BOT - ((v - 1) / (max - 1)) * (BOT - TOP); };
  let s = `<svg class="mo-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="近 ${n} 天心情与身心趋势">`;
  for (let g = 0; g < 5; g++) {
    const y = TOP + (g * (BOT - TOP)) / 4;
    s += `<line x1="${L}" y1="${y.toFixed(1)}" x2="${R}" y2="${y.toFixed(1)}" stroke="var(--mo-grid)" stroke-width="1"/>`;
  }
  const lines = [
    { key: 'sleep', max: 10, color: 'var(--mo-sleep)', w: 1.6, dash: '4 3' },
    { key: 'mental', max: 10, color: 'var(--mo-mental)', w: 1.6, dash: '4 3' },
    { key: 'energy', max: 10, color: 'var(--mo-energy)', w: 1.6, dash: '2 3' },
    { key: 'pleasure', max: 10, color: 'var(--mo-pleasure)', w: 1.6, dash: '' },
    { key: 'mood', max: 5, color: 'var(--mo-mood)', w: 2.2, dash: '' }
  ];
  lines.forEach(function (ln) {
    let run = [];
    const flush = function () {
      if (run.length > 1) {
        /* 属性用字符串拼接、不嵌套模板：构建期的压缩会把嵌套模板里的**前导空格**吃掉，
           拼出来会变成 `round"stroke-dasharray=…`（属性粘在一起 = SVG 画不出来）。 */
        s +=
          '<polyline fill="none" stroke="' + ln.color + '" stroke-width="' + ln.w +
          '" stroke-linejoin="round" stroke-linecap="round"' +
          (ln.dash ? ' stroke-dasharray="' + ln.dash + '"' : '') +
          ' points="' + run.join(' ') + '"/>';
      }
      run = [];
    };
    for (let i = 0; i < n; i++) {
      const v = series[i][ln.key];
      if (v == null || v < 1 || v > ln.max) { flush(); continue; }
      const pt = xAt(i).toFixed(1) + ',' + yAt(v, ln.max).toFixed(1);
      run.push(pt);
      s += `<circle cx="${xAt(i).toFixed(1)}" cy="${yAt(v, ln.max).toFixed(1)}" r="${ln.key === 'mood' ? 2.4 : 2}" fill="${ln.color}"/>`;
    }
    flush();
  });
  const ticks = [0, Math.floor((n - 1) / 3), Math.floor(((n - 1) * 2) / 3), n - 1];
  ticks.forEach(function (i, k) {
    if (!series[i]) return;
    const anchor = k === 0 ? 'start' : k === ticks.length - 1 ? 'end' : 'middle';
    s += `<text x="${xAt(i).toFixed(1)}" y="${H - 6}" font-size="8" fill="var(--text-light)" text-anchor="${anchor}">${series[i].label}</text>`;
  });
  s += '</svg>';
  return s;
}

/* 年度心情日历：12 行 × 每天一格（颜色 5 档 + 未记留灰）。没到 / 没记的格子留空底色。 */
function moodYearRows(year) {
  const rows = [];
  for (let m = 1; m <= 12; m++) {
    const ym = year + '-' + String(m).padStart(2, '0');
    const days = moodDayList(ym);
    const cells = [];
    let sum = 0;
    let count = 0;
    for (let i = 0; i < days.length; i++) {
      const lv = moodOfDate(days[i]);
      if (lv) { sum += lv; count++; }
      cells.push(lv);
    }
    rows.push({ m: m, cells: cells, avg: count ? Math.round((sum / count) * 10) / 10 : null });
  }
  return rows;
}

/* 今日反馈月均：入睡 / 起床按「时分」求均值（入睡跨零点按次日算，不然 23:30 和 00:30 会平均成中午） */
function moodFeedbackAvg(ym) {
  const days = moodDayList(ym);
  const sleep = [];
  const wake = [];
  const sq = [];
  const ms = [];
  for (let i = 0; i < days.length; i++) {
    const d = (appData.diaries || {})[days[i]];
    const fb = (d && d.feedback) || {};
    if (fb.sleepTime) {
      const v = moodClockMinutes(fb.sleepTime);
      if (v != null) sleep.push(v < 720 ? v + 1440 : v);
    }
    if (fb.wakeTime) {
      const v = moodClockMinutes(fb.wakeTime);
      if (v != null) wake.push(v);
    }
    if (fb.sleepQuality) sq.push(Number(fb.sleepQuality) || 0);
    if (fb.mentalState) ms.push(Number(fb.mentalState) || 0);
  }
  const avgNum = function (a) {
    if (!a.length) return null;
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i];
    return Math.round((s / a.length) * 10) / 10;
  };
  const sleepAvg = avgNum(sleep);
  return {
    count: Math.max(sleep.length, wake.length, sq.length, ms.length),
    sleep: sleepAvg == null ? null : moodClockText(sleepAvg % 1440),
    wake: wake.length ? moodClockText(avgNum(wake)) : null,
    sleepQuality: avgNum(sq),
    mentalState: avgNum(ms)
  };
}
/* 'HH:MM' → 分钟数（认不出 → null） */
function moodClockMinutes(s) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(s == null ? '' : s));
  if (!m) return null;
  return Math.min(23, Number(m[1]) || 0) * 60 + Math.min(59, Number(m[2]) || 0);
}
/* 分钟数 → 'HH:MM'（四舍五入到分钟） */
function moodClockText(minutes) {
  const t = ((Math.round(Number(minutes) || 0) % 1440) + 1440) % 1440;
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
}

/* 最常出现的标签 Top（按「出现天数」计，不按次数 —— 一天打了 5 个标签也只算这天一次） */
function moodTopTags(ym) {
  const days = moodDayList(ym);
  const cnt = {};
  for (let i = 0; i < days.length; i++) {
    const d = (appData.diaries || {})[days[i]];
    const tags = (d && Array.isArray(d.tags) && d.tags) || [];
    for (let j = 0; j < tags.length; j++) {
      const t = diaryTodayTag(tags[j]);
      if (t) cnt[t] = (cnt[t] || 0) + 1;
    }
  }
  const out = Object.keys(cnt).map(function (k) { return { tag: k, n: cnt[k] }; });
  out.sort(function (a, b) { return b.n - a.n || a.tag.localeCompare(b.tag); });
  return out.slice(0, 5);
}

/* 自动发现：只用「已经填过」的东西算，样本不足就说样本不足（不硬给结论）。 */
function moodFindings(ym, agg) {
  const out = [];
  const days = agg.days;
  const bucket = { hi: [], lo: [] }; /* 睡够 / 没睡够 两组的心情 */
  const mentalHi = [];
  const mentalLo = [];
  const lowMoodDays = [];
  for (let i = 0; i < days.length; i++) {
    const d = (appData.diaries || {})[days[i]];
    if (!d) continue;
    const lv = diaryMoodLevel(d.mood);
    const fb = d.feedback || {};
    const sq = Number(fb.sleepQuality) || 0;
    const ms = Number(fb.mentalState) || 0;
    if (lv) {
      if (sq >= 7) bucket.hi.push(lv);
      else if (sq > 0 && sq <= 6) bucket.lo.push(lv);
      if (lv <= 2) lowMoodDays.push({ sq: sq, ms: ms });
    }
    if (ms >= 8 && lv) mentalHi.push(lv);
    if (ms > 0 && ms <= 5 && lv) mentalLo.push(lv);
  }
  const avgOf = function (a) {
    if (!a.length) return null;
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i];
    return Math.round((s / a.length) * 10) / 10;
  };
  if (bucket.hi.length >= 3 && bucket.lo.length >= 3) {
    const a = avgOf(bucket.hi);
    const b = avgOf(bucket.lo);
    const gap = Math.round((a - b) * 10) / 10;
    if (gap !== 0) {
      out.push({
        icon: '😴',
        html: `睡眠质量 ≥7 的 ${bucket.hi.length} 天，心情平均 <b>${a}</b>；≤6 的 ${bucket.lo.length} 天是 <b>${b}</b>（差 ${gap > 0 ? '+' : ''}${gap} 档）`
      });
    }
  }
  if (mentalHi.length >= 3 && mentalLo.length >= 3) {
    const a = avgOf(mentalHi);
    const b = avgOf(mentalLo);
    out.push({
      icon: '🧠',
      html: `精神 ≥8 的 ${mentalHi.length} 天，心情平均 <b>${a}</b>；≤5 的 ${mentalLo.length} 天是 <b>${b}</b>`
    });
  }
  const tags = moodTopTags(ym);
  if (tags.length) {
    const top = tags[0];
    const withTag = [];
    const without = [];
    for (let i = 0; i < days.length; i++) {
      const d = (appData.diaries || {})[days[i]];
      if (!d) continue;
      const lv = diaryMoodLevel(d.mood);
      if (!lv) continue;
      const has = Array.isArray(d.tags) && d.tags.indexOf(top.tag) >= 0;
      (has ? withTag : without).push(lv);
    }
    if (withTag.length >= 3 && without.length >= 3) {
      out.push({
        icon: '🏷️',
        html: `带 <b>${escapeHtml(top.tag)}</b> 的 ${withTag.length} 天，心情平均 <b>${avgOf(withTag)}</b>；其余 ${without.length} 天是 <b>${avgOf(without)}</b>`
      });
    }
  }
  if (lowMoodDays.length >= 2) {
    const poor = lowMoodDays.filter(function (x) { return x.sq > 0 && x.sq <= 6; }).length;
    if (poor) {
      out.push({
        icon: '📉',
        html: `心情最低的 ${lowMoodDays.length} 天里，有 <b>${poor}</b> 天睡眠质量 ≤6`
      });
    }
  }
  /* 月内前后半段对比（只看有记录的周，样本 ≥4 天） */
  const half = Math.ceil(days.length / 2);
  const first = [];
  const second = [];
  for (let i = 0; i < days.length; i++) {
    const lv = moodOfDate(days[i]);
    if (!lv) continue;
    (i < half ? first : second).push(lv);
  }
  if (first.length >= 3 && second.length >= 3) {
    const a = avgOf(first);
    const b = avgOf(second);
    if (a !== b) {
      out.push({
        icon: b > a ? '📈' : '📉',
        html: `本月前半段心情 <b>${a}</b>，后半段 <b>${b}</b>（${b > a ? '在回升' : '略回落'}）`
      });
    }
  }
  return out;
}

/* 月份切换（‹ 上月 / 下月 › / 回到本月）：只改偏移 + 重画面板 */
function moodShiftMonth(delta) {
  moodMonthOffset = Number(delta) || 0;
  renderMoodPanel();
}
/* 空态里的入口：跳日记页（不新造跳转，复用 switchView + switchLogTab） */
function moodGoDiary() {
  if (typeof switchView === 'function') switchView('log');
  if (typeof switchLogTab === 'function') switchLogTab('diary');
}

/* 面板渲染（#moodPanel，挂在 #moodBox 里原有「身心状态趋势」下面 —— 不新增 tab）。
   ★ 空数据一律给一句人话，不输出 0 / NaN / --%：没记就是没记，不是「心情 0 分」。 */
function renderMoodPanel() {
  const host = document.getElementById('moodPanel');
  if (!host) return;
  const key = moodMonthKey(moodMonthOffset);
  const agg = moodAggMonth(key.ym);
  const series = moodSeriesDays(14);
  const hasSeries = series.some(function (s) {
    return s.mood != null || s.sleep != null || s.mental != null || s.energy != null || s.pleasure != null;
  });
  let h = '';
  /* 板块头（位于「查看更多数据分析」折叠区内）：🧠 情绪与身心 + 右上月份（点开选任意月份 / 年份） */
  h +=
    '<div class="mo-top"><b>🧠 情绪与身心</b>' +
    '<button type="button" class="mo-range" data-act="moodPickerToggle" aria-expanded="' + (moodPickerOpen ? 'true' : 'false') + '">' +
    key.y + ' 年 ' + key.m + ' 月 ▾</button></div>';
  if (moodPickerOpen) {
    const py = moodPickYear == null ? key.y : moodPickYear;
    let cells = '';
    for (let m = 1; m <= 12; m++) {
      const on = py === key.y && m === key.m;
      cells +=
        '<button type="button" class="mo-pbtn' + (on ? ' on' : '') + '" data-act="moodPickMonth" data-act-args="[' + m + ']">' + m + ' 月</button>';
    }
    h +=
      '<div class="mo-pick"><div class="mo-pick-head">' +
      '<button type="button" class="mo-pbtn" data-act="moodPickYearShift" data-act-args=\'[-1]\' aria-label="上一年">‹</button>' +
      '<b>' + py + ' 年</b>' +
      '<button type="button" class="mo-pbtn" data-act="moodPickYearShift" data-act-args=\'[1]\' aria-label="下一年">›</button>' +
      '<button type="button" class="mo-pbtn now" data-act="moodPickToday">回到本月</button>' +
      '</div><div class="mo-pick-grid">' + cells + '</div></div>';
  }
  h +=
    '<div class="mo-sub">本月已记心情 ' + agg.count + ' 天 · 今日反馈 ' + agg.fbCount +
    ' 天 · 只统计填过的日子</div>';

  /* ① 月度概览：平均心情 + 比上月 / 连续记录 + 5 档分布条 */
  if (agg.count) {
    const maxN = Math.max.apply(null, agg.dist);
    let bars = '';
    for (let lv = 5; lv >= 1; lv--) {
      const n = agg.dist[lv - 1];
      const pct = maxN ? Math.round((n / maxN) * 100) : 0;
      bars +=
        '<div class="mo-bar"><em>' + DIARY_MOOD_EMOJI[lv] + '</em>' +
        '<div class="track"><i style="width:' + pct + '%"></i></div><b>' + n + '</b></div>';
    }
    const prevKey = moodMonthKey(moodMonthOffset - 1);
    const prev = moodAggMonth(prevKey.ym);
    const streak = moodStreakDays();
    let cmp = '';
    if (prev.avg != null) {
      const diff = Math.round((agg.avg - prev.avg) * 10) / 10;
      cmp += '比 ' + prevKey.m + ' 月 <i>' + (diff > 0 ? '+' : '') + diff + '</i>';
    }
    if (streak > 0) cmp += (cmp ? '<br>' : '') + '连续记录 <i>' + streak + '</i> 天';
    h +=
      '<div class="mo-hero"><div class="mo-hero-l"><div class="mo-k">' + key.m + ' 月平均心情</div>' +
      '<div class="mo-big"><em>' + diaryMoodEmoji(Math.round(agg.avg)) + '</em><b>' + agg.avg + '</b><small>/ 5</small></div>' +
      (cmp ? '<span class="mo-cmp">' + cmp + '</span>' : '') + '</div>' +
      '<div class="mo-bars">' + bars + '</div></div>';
  } else {
    h +=
      '<div class="mo-empty">这个月还没有记录心情。<b data-act="moodGoDiary">去日记页记一条 ›</b></div>';
  }

  /* ② 近 14 天：心情 1–5 + 原有睡眠/精神/电量/愉悦（1–10）同图 */
  if (hasSeries) {
    const moodVals = series.filter(function (s) { return s.mood != null; });
    const hi = moodVals.slice().sort(function (a, b) { return b.mood - a.mood; })[0];
    const lo = moodVals.slice().sort(function (a, b) { return a.mood - b.mood; })[0];
    const note = moodVals.length
      ? '📈 ' + hi.label + ' 心情最高（' + hi.mood + ' 档）' +
        (lo && lo !== hi ? '，' + lo.label + ' 最低（' + lo.mood + ' 档）' : '') +
        '；原有睡眠 / 精神 / 电量 / 愉悦折线照旧保留，只是多叠一条心情线，同一条时间轴一眼对上。'
      : '近 14 天还没记过心情；下面几条是原有的睡眠 / 精神 / 电量 / 愉悦。';
    h +=
      '<div class="mo-card"><div class="mo-ch"><h4>心情 × 身心 · 近 14 天</h4>' +
      '<span class="mo-lg"><i class="p"></i>心情 1-5 <i class="s"></i>睡眠 <i class="g"></i>精神 <em>+ 电量 / 愉悦</em></span></div>' +
      /* ECharts（Apache-2.0）：近14天心情×身心折线；下面 innerHTML 后画，失败则回落 moodChartSvg */
      '<div id="moodEcChart" style="width:100%;height:150px;"></div>' +
      '<div class="mo-chartnote">' + note + '</div></div>';
  } else {
    h +=
      '<div class="mo-card"><div class="mo-ch"><h4>心情 × 身心 · 近 14 天</h4></div>' +
      '<div class="mo-empty">近 14 天还没有可画的数据（记一次心情或填一次今日反馈就会出来）。</div></div>';
  }

  /* ③ 年度心情日历：12 行 × 每天一格，颜色 5 档 + 未记留灰 */
  const rows = moodYearRows(key.y);
  const yearHas = rows.some(function (r) { return r.avg != null; });
  if (yearHas) {
    let yh = '';
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      let cells = '';
      for (let j = 0; j < r.cells.length; j++) {
        const lv = r.cells[j];
        cells += lv ? '<i class="m' + lv + '"></i>' : '<i></i>';
      }
      yh +=
        '<div class="mo-yrow"><span>' + r.m + '月</span><div class="days">' + cells + '</div><em>' +
        (r.avg == null ? '' : r.avg) + '</em></div>';
    }
    const best = rows.filter(function (r) { return r.avg != null; }).sort(function (a, b) { return b.avg - a.avg; });
    const top = best[0];
    const low = best[best.length - 1];
    const note = best.length > 1
      ? '🌷 ' + top.m + ' 月心情最好（' + top.avg + '） · 🌧️ ' + low.m + ' 月最低（' + low.avg + '）'
      : '目前只有 ' + top.m + ' 月有记录（' + top.avg + '）';
    h +=
      '<div class="mo-card"><div class="mo-ch"><h4>🗓️ 年度心情日历</h4><span>' + key.y + ' · 每小格 = 一天</span></div>' +
      '<div class="mo-year">' + yh + '</div>' +
      '<div class="mo-legend"><span><i class="m1"></i>低落</span><span><i class="m2"></i>有点累</span><span><i class="m3"></i>平静</span>' +
      '<span><i class="m4"></i>不错</span><span><i class="m5"></i>开心</span><span><i></i>未到 / 没记</span></div>' +
      '<div class="mo-yearnote">' + note + '</div></div>';
  } else {
    h +=
      '<div class="mo-card"><div class="mo-ch"><h4>🗓️ 年度心情日历</h4><span>' + key.y + '</span></div>' +
      '<div class="mo-empty">这一年还没有心情记录，日历等第一条心情之后才画。</div></div>';
  }

  /* ④ 自动发现 */
  const finds = moodFindings(key.ym, agg);
  h += '<div class="mo-card"><div class="mo-ch"><h4>🔍 从数据里看到的</h4><span>本月 ' + agg.count + ' 条心情 + ' + agg.fbCount + ' 条反馈</span></div>';
  if (finds.length) {
    h += finds.map(function (f) { return '<div class="mo-ii"><span>' + f.icon + '</span><p>' + f.html + '</p></div>'; }).join('');
  } else {
    h += '<div class="mo-empty">样本还不够：同一类（睡够 / 没睡够、精神高 / 低、带某标签）各记满 3 天才会给结论 —— 先记几天，这里自己会长出来。</div>';
  }
  h += '</div>';

  /* ⑤ 今日反馈月均 */
  const fb = moodFeedbackAvg(key.ym);
  if (fb.count) {
    const cell = function (label, v) {
      return '<div><label>' + label + '</label><b>' + (v == null ? '—' : v) + '</b></div>';
    };
    let note = '';
    if (fb.mentalState != null) {
      const hiDays = [];
      const loDays = [];
      const days = agg.days;
      for (let i = 0; i < days.length; i++) {
        const d = (appData.diaries || {})[days[i]];
        if (!d) continue;
        const lv = diaryMoodLevel(d.mood);
        const ms = Number((d.feedback || {}).mentalState) || 0;
        if (!lv) continue;
        if (ms >= 8) hiDays.push(lv);
        else if (ms > 0 && ms <= 5) loDays.push(lv);
      }
      const avgOf = function (a) {
        if (!a.length) return null;
        let s = 0;
        for (let j = 0; j < a.length; j++) s += a[j];
        return Math.round((s / a.length) * 10) / 10;
      };
      if (hiDays.length && loDays.length) {
        note = '精神 ≥ 8 的 ' + hiDays.length + ' 天，心情平均 ' + avgOf(hiDays) + '；精神 ≤ 5 的 ' + loDays.length + ' 天，心情平均 ' + avgOf(loDays) + '。';
      }
    }
    h +=
      '<div class="mo-card"><div class="mo-ch"><h4>💤 今日反馈 · 本月平均</h4><span>' + fb.count + ' 天</span></div>' +
      '<div class="mo-fbgrid">' + cell('昨晚入睡', fb.sleep) + cell('起床时间', fb.wake) +
      cell('睡眠质量', fb.sleepQuality) + cell('精神状态', fb.mentalState) + '</div>' +
      (note ? '<div class="mo-fbnote">' + note + '</div>' : '') +
      '</div>';
  } else {
    h +=
      '<div class="mo-card"><div class="mo-ch"><h4>💤 今日反馈 · 本月平均</h4></div>' +
      '<div class="mo-empty">本月还没填过今日反馈（睡 / 醒 / 睡眠质量 / 精神状态）。</div></div>';
  }

  /* ⑥ 最常出现的标签 Top */
  const tags = moodTopTags(key.ym);
  h += '<div class="mo-card"><div class="mo-ch"><h4>🏷️ 最常出现的标签</h4><span>本月</span></div>';
  if (tags.length) {
    const maxN = tags[0].n || 1;
    h +=
      '<div class="mo-tagrow2">' +
      tags
        .map(function (t) {
          const pct = Math.round((t.n / maxN) * 100);
          return '<div class="mo-tg"><span>' + escapeHtml(t.tag) + '</span><i><b style="width:' + pct + '%"></b></i><em>' + t.n + '</em></div>';
        })
        .join('') +
      '</div>';
  } else {
    h += '<div class="mo-empty">本月还没有打过话题标签（在日记页「📔 今日日记」里点一个就有了）。</div>';
  }
  h += '</div>';

  h +=
    '<div class="mo-foot">口径：没填的日子不补 0；改某天日记后汇总自动重算。点右上角「' + key.y + ' 年 ' + key.m +
    ' 月 ▾」可切任意月份 / 全年。</div>';
  host.innerHTML = h;
  /* ECharts（Apache-2.0）：近14天心情×身心折线渲染。失败/折叠未展开 → 回落手写 moodChartSvg。
     5 条线：心情(1-5) / 睡眠 / 精神 / 电量 / 愉悦(1-10)，断点不连线（没记就是没记）。 */
  if (hasSeries && typeof ecChart === 'function') {
    try {
      const _mEl = document.getElementById('moodEcChart');
      let _mOk = false;
      if (_mEl) {
        const T = ecTheme();
        const _c = ecChart('moodEcChart', _mEl);
        if (_c) {
          const _mlines = [
            ['睡眠', 'sleep', 10, ecVar('--mo-sleep', T.text), 'dashed'],
            ['精神', 'mental', 10, ecVar('--mo-mental', T.green), 'dashed'],
            ['电量', 'energy', 10, ecVar('--mo-energy', T.energy), 'dotted'],
            ['愉悦', 'pleasure', 10, ecVar('--mo-pleasure', T.primary), 'solid'],
            ['心情', 'mood', 5, ecVar('--mo-mood', '#FF6B8A'), 'solid']
          ];
          _c.setOption({
            animationDuration: 420, backgroundColor: 'transparent', textStyle: { color: T.text },
            grid: { left: 26, right: 12, top: 12, bottom: 24 },
            tooltip: { trigger: 'axis', backgroundColor: T.tipBg, borderWidth: 0, textStyle: { color: '#fff', fontSize: 12 }, confine: true },
            xAxis: { type: 'category', data: series.map(function (s) { return s.label; }), boundaryGap: false,
              axisLine: { lineStyle: { color: T.axis } }, axisTick: { show: false }, axisLabel: { color: T.text, fontSize: 9, hideOverlap: true } },
            yAxis: { type: 'value', min: 1, max: 10, splitLine: { lineStyle: { color: T.grid, type: 'dashed' } }, axisLabel: { color: T.text, fontSize: 9 } },
            series: _mlines.map(function (ln) {
              return {
                name: ln[0], type: 'line', data: series.map(function (s) { return s[ln[1]] != null ? s[ln[1]] : null; }),
                smooth: 0.25, symbol: 'circle', symbolSize: 4, connectNulls: false,
                lineStyle: { width: ln[0] === '心情' ? 2.6 : 1.6, color: ln[3], type: ln[4] },
                itemStyle: { color: ln[3] }
              };
            })
          }, true);
          _mOk = true;
        }
      }
      if (!_mOk) {
        const _fb = document.getElementById('moodEcChart');
        if (_fb) _fb.outerHTML = moodChartSvg(series);
      }
    } catch (e) { if (window.__silent) window.__silent(e, 'echarts:mood'); }
  }
}
