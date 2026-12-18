// @layer: L1
/* ===== 模块: ui_lifereview_recall.js | 职责: 月/年复盘「这段时间的记录」聚合块（按天串卡：日记 / 专注 / 完成计划 / 备忘）| 分组: ui =====
 * 只读、实时聚合（不落库、不存快照）；默认折叠；只列有记录的天；倒序。
 * 月复盘直接按天列；年复盘先按月（只列有记录的月）点开再看按天。
 * 数据计算全走 TFRecall.lifeRecallBuild / lifeRecallMonths（L0），这里只画。
 * 函数索引（TOC）：_rvRecallData/_rvRecallDayHtml/lifeRecallBlockHtml/rvRecallMonth/rvRecallJump
 * ============================================================ */
let _rvRecallMonth = '';   /* 年复盘里展开的月份（'12'）；空 = 不展开 */

function _rvRecallData() {
  return {
    diaries: appData.diaries || {},
    records: appData.records || [],
    todos: appData.todos || [],
    todoDoneLog: appData.todoDoneLog || {},
    memos: appData.memos || [],
    today: getTodayStr()
  };
}
function _rvRecallDayHtml(c) {
  const ds = String(c.day || '');
  const dt = new Date(ds + 'T00:00:00');
  const wcn = (typeof cnWeekdayOf === 'function') ? cnWeekdayOf(ds)
    : ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][isNaN(dt.getTime()) ? 0 : dt.getDay()];
  let h = '<div class="rec-day">';
  h += '<button class="rec-day-h" data-act="rvRecallJump" data-args=\'' + JSON.stringify([ds]) + '\'>'
    + Number(ds.slice(5, 7)) + '/' + Number(ds.slice(8, 10)) + ' ' + wcn + '<span class="rec-day-go">日记 ›</span></button>';
  (c.diary || []).forEach(function (r) {
    h += '<div class="rec-row"><span class="rec-k">日记</span><span class="rec-v">'
      + escapeHtml((r.label ? r.label + '：' : '') + (r.text || '')) + '</span></div>';
  });
  if (c.focus && (c.focus.minutes || c.focus.pomo)) {
    const bits = [];
    if (c.focus.minutes) bits.push(c.focus.minutes + ' 分钟');
    if (c.focus.pomo) bits.push(c.focus.pomo + ' 个番茄');
    if (c.focus.tasks && c.focus.tasks.length) bits.push(c.focus.tasks.slice(0, 2).join('、'));
    h += '<div class="rec-row"><span class="rec-k">专注</span><span class="rec-v">' + escapeHtml(bits.join(' · ')) + '</span></div>';
  }
  if (c.doneTodos && c.doneTodos.length) {
    h += '<div class="rec-row"><span class="rec-k">完成</span><span class="rec-v">'
      + escapeHtml(c.doneTodos.slice(0, 4).join(' / ')) + (c.doneTodos.length > 4 ? (' 等 ' + c.doneTodos.length + ' 项') : '') + '</span></div>';
  }
  if (c.memos && c.memos.length) {
    h += '<div class="rec-row"><span class="rec-k">备忘</span><span class="rec-v">'
      + escapeHtml(c.memos.slice(0, 3).join(' / ')) + (c.memos.length > 3 ? ' …' : '') + '</span></div>';
  }
  h += '</div>';
  return h;
}
/* cadence: 'month' | 'year'（周/其它返回空串） */
function lifeRecallBlockHtml(cadence, period) {
  const TFRecall = window.TFRecall;
  if (!TFRecall || typeof TFRecall.lifeRecallBuild !== 'function') return '';
  if (cadence !== 'month' && cadence !== 'year') return '';
  let built = [];
  try { built = TFRecall.lifeRecallBuild(_rvRecallData(), cadence, String(period || '')); } catch (e) { built = []; }
  const days = built.length;
  let h = '<details class="rec-block"' + (cadence === 'year' && _rvRecallMonth ? ' open' : '') + '>';
  h += '<summary>这段时间的记录 · ' + days + ' 天</summary>';
  if (!days) {
    h += '<div class="rec-empty">这段时间没有日记、专注、完成计划或备忘。</div>';
  } else if (cadence === 'year') {
    const months = TFRecall.lifeRecallMonths(built);
    h += '<div class="rec-months">';
    months.forEach(function (m) {
      const on = _rvRecallMonth === m.month;
      h += '<button class="rec-month' + (on ? ' on' : '') + '" data-act="rvRecallMonth" data-args=\''
        + JSON.stringify([m.month]) + '\'>' + Number(m.month) + ' 月 · ' + m.days + ' 天</button>';
    });
    h += '</div>';
    if (_rvRecallMonth) {
      built.forEach(function (c) {
        if (String(c.day || '').slice(5, 7) === _rvRecallMonth) h += _rvRecallDayHtml(c);
      });
    }
  } else {
    built.forEach(function (c) { h += _rvRecallDayHtml(c); });
  }
  h += '</details>';
  return h;
}
function rvRecallMonth(m) {
  const mm = String(m || '');
  _rvRecallMonth = (_rvRecallMonth === mm) ? '' : mm;
  renderLifeReview();
}
function rvRecallJump(day) {
  const ds = String(day || '');
  if (typeof rvJumpToLog === 'function') rvJumpToLog(ds);
}
