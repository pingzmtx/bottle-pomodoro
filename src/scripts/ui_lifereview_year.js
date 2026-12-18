// @layer: L1
/* ===== 模块: ui_lifereview_year.js | 职责: 年复盘六屏（关键词寄语 / 目标结局 / 记录 / 时间线 / KISS / 下一年）| 分组: ui =====
 * 年复盘 total=8：step0 选周期，step1..6 六屏，step7 汇总（ui_lifereview.js 分发）。
 * 关键词与寄语直接读写 lifeYearTheme / lifeYearNotes（即时保存，和年计划同一份数据）。
 * 目标结局走唯一写入口 lifeGoalSetVerdict（可点、可撤销）。
 * 函数索引（TOC）：rvYearMetaInput/rvYearTimelineHtml/rvJumpLogFilter/rvJumpDiary/rvJumpLog/rvGoalVerdict/rvGoalUndo/rvGoNextYearPlan/rvYearStepHtml
 * ============================================================ */
function rvYearMetaInput(k, v) {
  const d = _rv.draft;
  if (!d) return;
  const y = String(d.period || '').slice(0, 4);
  if (!/^\d{4}$/.test(y)) return;
  if (k === 'theme') {
    if (!appData.lifeYearTheme) appData.lifeYearTheme = {};
    const t = String(v || '').trim();
    if (!t) delete appData.lifeYearTheme[y]; else appData.lifeYearTheme[y] = t;
  } else {
    if (!appData.lifeYearNotes) appData.lifeYearNotes = {};
    const t = String(v == null ? '' : v);
    if (!t.trim()) delete appData.lifeYearNotes[y]; else appData.lifeYearNotes[y] = t;
  }
  if (typeof saveData === 'function') saveData();
}

function rvYearTimelineHtml(d) {
  const y = String(d.period || '').slice(0, 4);
  const TFRecall = window.TFRecall;
  let built = [];
  try { built = TFRecall ? TFRecall.lifeRecallBuild(_rvRecallData(), 'year', y) : []; } catch (e) { built = []; }
  const byMonth = {};
  (built || []).forEach(function (c) {
    const m = String(c.day || '').slice(5, 7);
    if (m) byMonth[m] = (byMonth[m] || 0) + 1;
  });
  /* 有月复盘的月份也算（哪怕那天没记录） */
  (appData.reviews || []).forEach(function (r) {
    if (!r || r.cadence !== 'month') return;
    const p = String(r.period || '');
    if (p.slice(0, 4) === y) byMonth[p.slice(5, 7)] = byMonth[p.slice(5, 7)] || 0;
  });
  const ms = Object.keys(byMonth).sort();
  if (!ms.length) return '<div class="rv-help">这一年没有可回看的月份。</div>';
  let h = '<div class="rec-tl">';
  ms.forEach(function (m) {
    const ym = y + '-' + m;
    h += '<div class="rec-tl-row"><span class="rec-tl-m">' + Number(m) + ' 月</span>'
      + '<span class="rec-tl-n">' + (byMonth[m] ? byMonth[m] + ' 天有记录' : '写了月复盘') + '</span>'
      + '<button class="rec-tl-go" data-act="rvJumpDiary" data-args=\'' + JSON.stringify([ym]) + '\'>日记 ›</button>'
      + '<button class="rec-tl-go" data-act="rvJumpLog" data-args=\'' + JSON.stringify([ym]) + '\'>日志 ›</button></div>';
  });
  h += '</div>';
  return h;
}
/* 跳到日志页「🍅 日志」并按月筛选（focus 标签） */
function rvJumpLogFilter(ym) {
  const ds = /^\d{4}-\d{2}$/.test(String(ym || '')) ? String(ym) : getTodayStr().slice(0, 7);
  closeModal('lifeReviewModal');
  if (typeof switchView === 'function') switchView('log');
  setTimeout(function () {
    try {
      if (typeof switchLogTab === 'function') switchLogTab('focus');
      if (typeof pickLogDate === 'function') pickLogDate(ds);
      window.scrollTo(0, 0);
    } catch (e) { window.scrollTo(0, 0); }
  }, 60);
}
function rvJumpDiary(ym) {
  if (typeof rvJumpToLog === 'function') rvJumpToLog(ym);
}
function rvJumpLog(ym) { rvJumpLogFilter(ym); }

function rvGoalVerdict(gid, verdict) {
  if (typeof lifeGoalSetVerdict !== 'function') return;
  const r = lifeGoalSetVerdict(gid, String(verdict || ''), { from: 'review' });
  if (!r || !r.ok) return;
  saveData();
  if (typeof renderLifeReview === 'function') renderLifeReview();
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  const g = lifeGoalById(gid);
  showToast('结局已记下 · 点此撤销', false, function () {
    if (typeof lifeGoalUndoVerdict === 'function') {
      lifeGoalUndoVerdict(gid, r.prev);
      saveData();
      if (typeof renderLifeReview === 'function') renderLifeReview();
      if (typeof renderLifeGoals === 'function') renderLifeGoals();
      showToast('已撤销');
    }
  });
}

function rvGoalUndo(gid) { /* 兼容占位：撤销由 toast 回调处理 */ }

function rvGoNextYearPlan(year) {
  closeModal('lifeReviewModal');
  _rv.mode = 'list';
  _rv.draft = null;
  if (typeof renderLifeReview === 'function') renderLifeReview();
  if (typeof openLifeGrid === 'function') openLifeGrid();
  if (typeof lifeGridPickYear === 'function') lifeGridPickYear(String(year));
}

/* 年复盘第 1..6 屏（由 ui_lifereview.js 分发） */
function rvYearStepHtml(d) {
  const y = String(d.period || '').slice(0, 4);
  const step = _rv.step;
  let h = '<div class="rv-step">';
  if (step === 1) {
    const theme = (appData.lifeYearTheme || {})[y] || '';
    const note = (appData.lifeYearNotes || {})[y] || '';
    h += '<div class="rv-q">' + escapeHtml(y) + ' 年的关键词与寄语</div>';
    h += '<div class="rv-meta">和年计划是同一份数据，改这里就等于改年计划</div>';
    h += '<input class="rv-input" type="text" maxlength="24" placeholder="一个词，比如「收窄」"'
      + ' value="' + escapeHtml(theme) + '" data-input="rvYearMetaInput" data-input-args=\'["theme","@value"]\'>';
    h += '<div class="rv-q" style="margin-top:var(--sp-12)">写给这一年的寄语</div>';
    h += '<textarea class="rv-input" rows="3" maxlength="200" placeholder="想不出来就空着"'
      + ' data-input="rvYearMetaInput" data-input-args=\'["note","@value"]\'>' + escapeHtml(note) + '</textarea>';
    h += '</div>';
    return h;
  }
  if (step === 2) {
    const goals = (typeof lifeGoalsOf === 'function' ? lifeGoalsOf() : []).filter(function (g) {
      return g && (g.horizon || 'year') === 'year' && lifeGoalCycleKey(g) === y;
    });
    h += '<div class="rv-q">' + escapeHtml(y) + ' 年的目标与结局</div>';
    if (!goals.length) {
      h += '<div class="rv-help">这一年没有年度目标。</div>';
    } else {
      h += '<div class="rv-goals">';
      goals.forEach(function (g) {
        const st = g.status || 'active';
        h += '<div class="rv-goal' + (st === 'achieved' ? ' done' : '') + '">';
        h += '<div class="rv-goal-t">' + escapeHtml(String(g.title || '')) + '</div>';
        h += '<div class="rv-goal-b">'
          + '<button class="rv-vbtn' + (st === 'achieved' ? ' on' : '') + '" data-act="rvGoalVerdict" data-args=\''
          + JSON.stringify([g.id, 'achieved']) + '\'>做成了</button>'
          + '<button class="rv-vbtn' + (st === 'dropped' ? ' on' : '') + '" data-act="rvGoalVerdict" data-args=\''
          + JSON.stringify([g.id, 'dropped']) + '\'>放下了</button>'
          + '<button class="rv-vbtn' + (st === 'active' ? ' on' : '') + '" data-act="rvGoalVerdict" data-args=\''
          + JSON.stringify([g.id, 'active']) + '\'>还在做</button>'
          + '</div></div>';
      });
      h += '</div>';
    }
    h += '</div>';
    return h;
  }
  if (step === 3) {
    h += '<div class="rv-q">' + escapeHtml(y) + ' 年留下了什么</div>';
    h += (typeof lifeRecallBlockHtml === 'function') ? lifeRecallBlockHtml('year', d.period) : '';
    h += '</div>';
    return h;
  }
  if (step === 4) {
    h += '<div class="rv-q">时间线回看</div>';
    h += '<div class="rv-meta">挑一个月，回看当时的日记或专注日志</div>';
    h += rvYearTimelineHtml(d);
    h += '</div>';
    return h;
  }
  if (step === 5) {
    if (!d.year) d.year = { sat: null, highlights: {}, lesson: '' };
    if (!d.year.kiss || typeof d.year.kiss !== 'object') d.year.kiss = { keep: '', improve: '', start: '', stop: '' };
    h += '<div class="rv-q">KISS · 保留 / 改进 / 开始 / 停止</div>';
    h += '<div class="rv-meta">先当草稿写，不填完也能保存</div>';
    h += rvKissEditHtml(d.year.kiss, 'rvSetField', 'year.kiss.');
    h += '</div>';
    return h;
  }
  /* step 6：下一年计划 */
  const ny = String(Number(y) + 1);
  const nth = (appData.lifeYearTheme || {})[ny] || '';
  const nnote = (appData.lifeYearNotes || {})[ny] || '';
  const nGoals = (typeof lifeGoalsOf === 'function' ? lifeGoalsOf() : []).filter(function (g) {
    return g && lifeGoalCycleKey(g) === ny;
  }).length;
  h += '<div class="rv-q">' + escapeHtml(ny) + ' 年的计划</div>';
  if (nth || nnote || nGoals) {
    h += '<div class="rv-sum"><div class="rv-sum-v">关键词：' + escapeHtml(nth || '（还没写）') + '</div>'
      + '<div class="rv-sum-v">寄语：' + escapeHtml(nnote || '（还没写）') + '</div>'
      + '<div class="rv-sum-v">已写 ' + nGoals + ' 个年度目标</div></div>';
  } else {
    h += '<div class="rv-help">明年还是一片空白。复盘完，紧接着把明年想做的事写下来。</div>';
  }
  h += '<div class="rv-actions"><button class="rv-btn primary" data-act="rvGoNextYearPlan" data-args=\''
    + JSON.stringify([ny]) + '\'>去写 ' + escapeHtml(ny) + ' 年计划 ›</button></div>';
  h += '</div>';
  return h;
}
