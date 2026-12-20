// @layer: L1
/* ============================================================
 * 01eU · 日记页 D1+「纸页手账」（2026-12 · 按设计原型 .jr-*）
 * 职责：日记页整页编排（日期页眉 / 倒数日展开 / 统计条 / 每日复盘编号纸页 /
 *       今日日记模块 / 感恩日记 / 今日反馈 2×2 / 保存条）
 * 归位：2026-12 自 ui_addrecord.js 拆出（原文件已 771 行，新加纸页结构会顶破 800 行红线）
 * 函数索引（TOC）：diaryRevProgHtml/diaryUpdateReviewProg/diarySheetHtml/diaryGratitudeHtml/diaryFeedbackHtml/diaryMastHtml/diaryCountdownHtml/buildDiaryForm/diaryReviewInput/diaryOpenCountdown/diarySaveNow/renderDiarySingle
 *               diarySheetHtml/diaryMastHtml/diaryCountdownHtml/buildDiaryForm/renderDiarySingle
 * ============================================================ */

/* 每日复盘 4 栏进度点：01 今天进步 / 02 今天不足 / 03 明天改进 / 04 该停止 */
function diaryRevProgHtml(n) {
  let dots = '';
  for (let i = 0; i < 4; i++) dots += '<i' + (i < n ? ' class="on"' : '') + '></i>';
  return dots + '<em>' + n + ' / 4 已填</em>';
}
function diaryUpdateReviewProg(prefix, date) {
  const el = document.getElementById(prefix + '_prog_' + date);
  if (!el) return;
  const ids = ['_rp_', '_rs_', '_ri_', '_rst_'];
  let n = 0;
  for (let i = 0; i < 4; i++) {
    const f = document.getElementById(prefix + ids[i] + date);
    if (f && String(f.value || '').trim()) n++;
  }
  el.innerHTML = diaryRevProgHtml(n);
}
/* 每日复盘：干净 4 栏编号纸页（01–04），不带折叠的「其他记录」 */
function diarySheetHtml(prefix, date, d) {
  const r = d.review || {};
  const n = ['progress', 'shortcomings', 'improvements', 'stop'].filter(function (k) {
    return String(r[k] || '').trim();
  }).length;
  const inAttr = 'data-input="diaryReviewInput" data-input-args=\'' + JSON.stringify([prefix, date, '@this']) + '\'';
  return (
    '<div class="jr-sheet">' +
    '<div class="jr-sh"><h3>每日复盘</h3><span class="jr-prog" id="' + prefix + '_prog_' + date + '">' + diaryRevProgHtml(n) + '</span></div>' +
    '<div class="jr-field diary-field"><div class="jr-lab"><i>01</i><span>今天进步</span></div>' +
    '<div class="jr-write"><textarea id="' + prefix + '_rp_' + date + '" placeholder="写一件做成的、哪怕很小的事" ' + inAttr + '>' + escapeHtml(r.progress || '') + '</textarea></div></div>' +
    '<div class="jr-field diary-field"><div class="jr-lab"><i>02</i><span>今天不足</span></div>' +
    '<div class="jr-write"><textarea id="' + prefix + '_rs_' + date + '" placeholder="今天卡在哪、被打断了几次" ' + inAttr + '>' + escapeHtml(r.shortcomings || '') + '</textarea></div></div>' +
    '<div class="jr-field diary-field"><div class="jr-lab"><i>03</i><span>明天改进</span></div>' +
    '<div class="jr-write"><textarea id="' + prefix + '_ri_' + date + '" placeholder="明天只改一件" ' + inAttr + '>' + escapeHtml(r.improvements || '') + '</textarea></div></div>' +
    '<div class="jr-field diary-field"><div class="jr-lab"><i>04</i><span>该停止</span></div>' +
    '<div class="jr-write stop"><input type="text" id="' + prefix + '_rst_' + date + '" maxlength="120" placeholder="今天最该戒掉的一件事（可选）" ' + inAttr + ' value="' + escapeHtml(r.stop || '') + '"></div></div>' +
    '</div>'
  );
}
/* 感恩日记：一张暖纸卡，三行「序号圆 + 横线输入」 */
function diaryGratitudeHtml(prefix, date, d) {
  const g = (d.gratitude && Array.isArray(d.gratitude.items)) ? d.gratitude.items : [];
  let rows = '';
  for (let gi = 0; gi < 3; gi++) {
    rows +=
      '<div class="jr-gline gratitude-row"><i>' + (gi + 1) + '</i>' +
      '<input type="text" id="' + prefix + '_gr_' + gi + '_' + date + '" maxlength="200"' +
      ' placeholder="写第 ' + (gi + 1) + ' 件…" value="' + escapeHtml(g[gi] || '') + '"' +
      ' data-input="scheduleDiaryAutoSave" data-input-args=\'' + JSON.stringify([date]) + '\'></div>';
  }
  return (
    '<div class="jr-grat">' +
    '<div class="jr-gh"><h4>🙏 感恩日记</h4><span>今天有哪几件小事值得感谢</span></div>' +
    rows + '</div>'
  );
}
/* 今日反馈：2×2 摘要格（时间可改 + 睡眠/精神 1–10 格） */
function diaryFeedbackHtml(prefix, date, d) {
  const fb = d.feedback || {};
  const sb = [];
  if (fb.sleepTime) sb.push('睡 ' + escapeHtml(fb.sleepTime));
  if (fb.wakeTime) sb.push('醒 ' + escapeHtml(fb.wakeTime));
  const mb = [];
  if (fb.sleepQuality) mb.push('睡眠 ' + escapeHtml(String(fb.sleepQuality)));
  if (fb.mentalState) mb.push('精神 ' + escapeHtml(String(fb.mentalState)));
  const sum = (sb.length ? sb.join(' · ') : '') + (sb.length && mb.length ? '<br>' : '') + (mb.length ? mb.join(' · ') : '');
  const chAttr = 'data-change="scheduleDiaryAutoSave" data-change-args=\'' + JSON.stringify([date]) + '\'';
  return (
    '<div class="jr-fb">' +
    '<div class="jr-fbh diary-fold-head open"><h4>😴 今日反馈</h4><span>' + (sum || '还没填') + '</span></div>' +
    '<div class="jr-fbg">' +
    '<div class="jr-fbcell"><label>昨晚入睡</label><div class="jr-fbctl">' +
    '<select id="' + prefix + '_fsd_' + date + '" ' + chAttr + '><option value="prev"' + ((fb.sleepDay || 'prev') === 'prev' ? ' selected' : '') + '>昨晚</option><option value="today"' + (fb.sleepDay === 'today' ? ' selected' : '') + '>今天凌晨</option></select>' +
    '<input type="time" id="' + prefix + '_fs_' + date + '" value="' + escapeHtml(fb.sleepTime || '') + '" ' + chAttr + '></div></div>' +
    '<div class="jr-fbcell"><label>起床时间</label><input type="time" class="jr-fbtime" id="' + prefix + '_fw_' + date + '" value="' + escapeHtml(fb.wakeTime || '') + '" ' + chAttr + '></div>' +
    '<div class="jr-fbcell"><label>睡眠质量 <b id="' + prefix + '_fq_' + date + '_label"></b></label><div class="grid-picker" id="' + prefix + '_fq_' + date + '_grid"></div></div>' +
    '<div class="jr-fbcell"><label>精神状态 <b id="' + prefix + '_fe_' + date + '_label"></b></label><div class="grid-picker" id="' + prefix + '_fe_' + date + '_grid"></div></div>' +
    '</div>' +
    '<div class="jr-fbsub">昨晚 23:30 睡选「昨晚」；拖到凌晨 1 点才睡选「今天凌晨」</div>' +
    '</div>'
  );
}
/* 页眉：2026 · 12 月 / 大号宋体日数 / 周几 + 今天签 / 右侧「选择日期」 */
function diaryMastHtml(date) {
  const isToday = date === getTodayStr();
  const dt = new Date(date + 'T00:00:00');
  const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][dt.getDay()] || '';
  const ym = date.slice(0, 4) + ' · ' + Number(date.slice(5, 7)) + ' 月';
  const day = String(Number(date.slice(8, 10)));
  return (
    '<div class="jr-mast"><div>' +
    '<div class="jr-eyebrow">' + ym + '</div>' +
    '<div class="jr-day"><b>' + day + '</b><div><span>' + wd + '</span>' + (isToday ? '<small>今天</small>' : '') + '</div></div>' +
    '</div><button type="button" class="jr-datebtn" data-act="openCalendarModal">选择日期</button></div>'
  );
}
/* 倒数日折叠条：最近一条（或「全部 N 个」）→ 点开列全部 → 管理全部倒数日 */
function diaryCountdownHtml(date) {
  const sorted = [...appData.countdowns].sort(_cdSort);
  if (!sorted.length) return '';
  const pins = sorted.filter(_isPinned);
  const nearest = pins.length ? pins[0] : null;
  const title = nearest ? escapeHtml(nearest.title) : '';
  const days = nearest ? getDaysUntil(nearest.date) : 0;
  const head = nearest
    ? (days === 0
      ? '📌 今天就是「' + title + '」！'
      : escapeHtml(nearest.icon || '📌') + ' 距离「' + title + '」还有 <b>' + days + '</b> 天')
    : '📌 倒数日';
  const rows = sorted.map(function (c) {
    const cd = getDaysUntil(c.date);
    const ct = cd === 0 ? '今天就是「' + escapeHtml(c.title) + '」！' : '还有 ' + cd + ' 天';
    return '<div class="jr-cdrow' + (_isPinned(c) ? ' pin' : '') + '" data-act="diaryOpenCountdown" data-act-args=\'' + JSON.stringify([c.id]) + '\' data-stop="1"><span>' +
      escapeHtml(c.icon || '📌') + ' ' + escapeHtml(c.title) + '</span><b>' + ct + '</b></div>';
  }).join('');
  return (
    '<div class="jr-cdwrap">' +
    '<div class="jr-cdhead" data-act="toggleDiaryCountdown">' + head + '<span class="jr-cdnum">全部 ' + sorted.length + ' 个 ▾</span></div>' +
    '<div id="diaryCountdownDropdown" class="jr-cdlist" style="display:none;">' + rows +
    '<div class="jr-cdmore" data-act="openPlanCountdowns">管理全部倒数日（' + sorted.length + ' 个）›</div></div></div>'
  );
}
function buildDiaryForm(date, prefix) {
  const d = ensureDiary(date);
  const countdownHtml = diaryCountdownHtml(date);
  const yd = new Date(date + 'T00:00:00');
  yd.setDate(yd.getDate() - 1);
  const yds = getDateStr(yd);
  const yesterdayImprove = ((appData.diaries[yds] && appData.diaries[yds].review && appData.diaries[yds].review.improvements) || '');
  const yesterdayHtml = yesterdayImprove
    ? '<div class="jr-yest"><b>📌 昨日待改进</b><p>' + escapeHtml(yesterdayImprove) + '</p></div>'
    : '';
  return (
    countdownHtml +
    '<div id="diarySummarySlot" class="jr-summarybox"></div>' +
    yesterdayHtml +
    diarySheetHtml(prefix, date, d) +
    diaryTodayModuleHtml(prefix, date) +
    diaryGratitudeHtml(prefix, date, d) +
    diaryFeedbackHtml(prefix, date, d) +
    '<div class="jr-save"><span>✓ 改动会自动保存</span><button type="button" class="jr-savebtn" data-act="diarySaveNow" data-act-args=\'' + JSON.stringify([date]) + '\'>💾 立即保存</button></div>'
  );
}
/* 声明式事件处理（原内联 oninput/onclick 的等价入口，走 delegate 的 data-input / data-act） */
function diaryReviewInput(prefix, date, el) {
  scheduleDiaryAutoSave(date);
  if (el && el.tagName === 'TEXTAREA') diaryAutoGrow(el);
  diaryUpdateReviewProg(prefix, date);
}
function diaryOpenCountdown(id) {
  openCountdownDetail(id);
  const dd = document.getElementById('diaryCountdownDropdown');
  if (dd) dd.style.display = 'none';
}
function diarySaveNow(date) {
  forceSaveDiary(date);
  showToast('✅保存成功');
}
function renderDiarySingle() {
  const view = document.getElementById('diarySingleView');
  const mast = document.getElementById('diaryMastBox');
  const today = getTodayStr();
  if (!currentDiaryDate) __set_currentDiaryDate(today);
  try {
    if (typeof renderLogReviewBar === 'function') renderLogReviewBar();
  } catch (e) { if (window.__silent) window.__silent(e, '01e:reviewBar'); }
  if (mast) mast.innerHTML = diaryMastHtml(currentDiaryDate);
  if (!view) return;
  view.innerHTML = buildDiaryForm(currentDiaryDate, 'single');
  /* 总结容器常驻在模板里（日志页首屏即可读），渲染日记时挪进倒数日下方的槽位；
     重画 diarySingleView 会连同旧槽位里的容器一起清掉，所以找不到就重建一个再挂回槽位 */
  const sumSlot = document.getElementById('diarySummarySlot');
  let sumBox = document.getElementById('diarySummaryBox');
  if (!sumBox) {
    sumBox = document.createElement('div');
    sumBox.id = 'diarySummaryBox';
    sumBox.className = 'jr-summarybox';
  }
  if (sumSlot) sumSlot.appendChild(sumBox);
  renderDailyFocusSummary(currentDiaryDate);
  initDiaryGrids('single', currentDiaryDate);
  diaryAutoGrowAll('single', currentDiaryDate);
  diaryUpdateReviewProg('single', currentDiaryDate);
  /* 传记区块与形状修复（biographies 被旧同步层摊平成对象时由 bioListRef 就地修回数组） */
  try { if (typeof renderBioSection === 'function') renderBioSection(); } catch (e) { if (window.__silent) window.__silent(e, '01e:renderBioSection'); }
  /* 感受/反馈的摘要文字由 forceSaveDiary 后重画整页时刷新 */
}
