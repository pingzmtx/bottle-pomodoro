// @layer: L1
/* ===== 模块: ui_lifereview_year.js | 职责: 年复盘专屏（这一年 / 目标结局 / 回看 / KISS / 下一年）| 分组: ui =====
 * 年复盘：step0 选周期，step1 这一年（旧版恢复：关键词寄语写回 + 满意度 + 12 月高光 + 教训），
 * step2 目标与结局，step3 回看（记录聚合 + 日记/日志跳转合一），step4..3+N 各领域，
 * step(4+N) KISS，step(5+N) 下一年，最后一步汇总（ui_lifereview.js 分发）。
 * 关键词与寄语直接读写 lifeYearTheme / lifeYearNotes（即时保存，和年计划同一份数据）。
 * 目标结局走唯一写入口 lifeGoalSetVerdict（可点、可撤销）。
 * 函数索引（TOC）：rvYearMetaInput/rvYearRecallHtml/rvJumpLogFilter/rvJumpDiary/rvJumpLog/rvGoalVerdict/rvGoalUndo/rvGoNextYearPlan/rvYearStepHtml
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

/* 回看：记录聚合 + 时间线合一。
   按月列出（只列有记录或写过月复盘的月份），点月份展开当月按天记录卡，
   右侧「日记 › / 日志 ›」直接跳当时的页面 —— 不再分成两屏。 */
function rvYearRecallHtml(d) {
  const y = String(d.period || '').slice(0, 4);
  const TFRecall = window.TFRecall;
  let built = [];
  try { built = TFRecall ? TFRecall.lifeRecallBuild(_rvRecallData(), 'year', y) : []; } catch (e) { built = []; }
  const byMonth = {};
  (built || []).forEach(function (c) {
    const m = String(c.day || '').slice(5, 7);
    if (!m) return;
    if (!byMonth[m]) byMonth[m] = [];
    byMonth[m].push(c);
  });
  /* 有月复盘的月份也算（哪怕那月没留下记录） */
  (appData.reviews || []).forEach(function (r) {
    if (!r || r.cadence !== 'month') return;
    const p = String(r.period || '');
    if (p.slice(0, 4) !== y) return;
    const m = p.slice(5, 7);
    if (m && !byMonth[m]) byMonth[m] = [];
  });
  const ms = Object.keys(byMonth).sort();
  if (!ms.length) return '<div class="rv-help">这一年没有可回看的月份。</div>';
  let h = '<div class="rec-tl">';
  ms.forEach(function (m) {
    const ym = y + '-' + m;
    const days = byMonth[m] || [];
    const on = _rvRecallMonth === m;
    h += '<div class="rec-tl-row">'
      + '<button class="rec-tl-open" data-act="rvRecallMonth" data-args=\'' + JSON.stringify([m]) + '\'>'
      + '<span class="rec-tl-m">' + Number(m) + ' 月</span>'
      + '<span class="rec-tl-n">' + (days.length ? (days.length + ' 天有记录') : '写了月复盘') + '</span>'
      + '<span class="rec-tl-caret">' + (on ? '▾' : '▸') + '</span>'
      + '</button>'
      + '<button class="rec-tl-go" data-act="rvJumpDiary" data-args=\'' + JSON.stringify([ym]) + '\'>日记 ›</button>'
      + '<button class="rec-tl-go" data-act="rvJumpLog" data-args=\'' + JSON.stringify([ym]) + '\'>日志 ›</button>'
      + '</div>';
    if (on && days.length) {
      h += '<div class="rec-tl-days">';
      days.forEach(function (c) { h += _rvRecallDayHtml(c); });
      h += '</div>';
    }
  });
  h += '</div>';
  return h;
}
/* 跳到日志页「🍅 日志」并按月筛选（focus 标签） */
function rvJumpLogFilter(ym) {
  const ds = /^\d{4}-\d{2}$/.test(String(ym || '')) ? String(ym) : getTodayStr().slice(0, 7);
  if (typeof stashLifeReviewDraft === 'function') stashLifeReviewDraft();
  closeModal('lifeReviewModal');
  if (typeof switchView === 'function') switchView('log');
  setTimeout(function () {
    try {
      if (typeof switchLogTab === 'function') switchLogTab('focus');
      if (typeof pickLogDate === 'function') pickLogDate(ds);
      if (typeof renderLifeReviewResumeBar === 'function') renderLifeReviewResumeBar();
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
  /* 不丢草稿：看完九宫格还能从恢复条 / 复盘入口回到刚才那一步 */
  if (typeof stashLifeReviewDraft === 'function') stashLifeReviewDraft();
  closeModal('lifeReviewModal');
  if (typeof openLifeGrid === 'function') openLifeGrid();
  if (typeof lifeGridPickYear === 'function') lifeGridPickYear(String(year));
  if (typeof renderLifeReviewResumeBar === 'function') renderLifeReviewResumeBar();
}

/* 年复盘专屏（由 ui_lifereview.js 分发；领域屏仍走通用分支） */
function rvYearStepHtml(d) {
  const y = String(d.period || '').slice(0, 4);
  const step = _rv.step;
  const N = _rv.areaIds.length;
  let h = '<div class="rv-step">';
  if (step === 1) {
    /* 这一年：旧版原样（满意度 / 12 个月记得住的一件事 / 教训）+ 顶部关键词寄语写回。
       ★ 手账的年复盘不是「把 12 个月加起来」，是回头挑出还记得的那几件事。
         每个月一个空行，想不起来就留空；一个字都不预填。 */
    const yr = d.year || {};
    const hs = yr.highlights || {};
    const sat = (yr.sat === 0 || yr.sat) ? Number(yr.sat) : null;
    const theme = (appData.lifeYearTheme || {})[y] || '';
    const note = (appData.lifeYearNotes || {})[y] || '';
    h += '<div class="rv-q">' + escapeHtml(y) + ' 年的关键词与寄语</div>';
    h += '<div class="rv-meta">和年计划是同一份数据，改这里就等于改年计划</div>';
    h += '<input class="rv-input" type="text" maxlength="24" placeholder="一个词，比如「收窄」"'
      + ' value="' + escapeHtml(theme) + '" data-input="rvYearMetaInput" data-input-args=\'["theme","@value"]\'>';
    h += '<div class="rv-q" style="margin-top:var(--sp-12)">写给这一年的寄语</div>';
    h += '<textarea class="rv-input" rows="3" maxlength="200" placeholder="想不出来就空着"'
      + ' data-input="rvYearMetaInput" data-input-args=\'["note","@value"]\'>' + escapeHtml(note) + '</textarea>';
    h += '<div class="rv-q" style="margin-top:var(--sp-16)">' + escapeHtml(y) + ' 这一年</div>';
    h += '<div class="rv-meta">这一年的整体感觉，10 分是最满意</div>';
    h += '<div class="rv-sat">';
    for (let i = 0; i <= 10; i++) {
      h += '<button class="rv-sat-b' + (sat === i ? ' on' : '') + '" data-act="rvSetYear"'
        + ' data-args=\'' + JSON.stringify(['sat', i]) + '\'>' + i + '</button>';
    }
    h += '</div>';
    h += '<div class="rv-q" style="margin-top:var(--sp-16)">每个月记得住的一件事</div>';
    h += rvLogGoNote('想不起来就翻翻日记 —— 这一年干了什么、写了什么，都在那儿。', '');
    const MN = ['1 月', '2 月', '3 月', '4 月', '5 月', '6 月',
      '7 月', '8 月', '9 月', '10 月', '11 月', '12 月'];
    h += '<div class="rv-months">';
    for (let m = 1; m <= 12; m++) {
      h += '<div class="rv-mrow"><span class="rv-mk">' + MN[m - 1] + '</span>'
        + '<input class="rv-input rv-mv" type="text" maxlength="80" data-input="rvSetHighlight"'
        + ' data-input-args=\'["' + m + '","@value"]\''
        + ' value="' + escapeHtml(hs[m] || '') + '" placeholder=""></div>';
    }
    h += '</div>';
    h += '<div class="rv-q" style="margin-top:var(--sp-16)">这一年最深刻的一个教训</div>';
    h += '<textarea class="rv-input" rows="3" maxlength="500" data-input="rvSetField"'
      + ' data-input-args=\'["year.lesson","@value"]\''
      + ' placeholder="不必总结，写那句让你停了一下的话">' + escapeHtml(yr.lesson || '') + '</textarea>';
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
    h += '<div class="rv-meta">只列有记录或写过月复盘的月份；点月份看每天的记录，右侧可跳当时的日记或日志</div>';
    h += rvYearRecallHtml(d);
    h += '</div>';
    return h;
  }
  if (step === 4 + N) {
    if (!d.year) d.year = { sat: null, highlights: {}, lesson: '' };
    if (!d.year.kiss || typeof d.year.kiss !== 'object') d.year.kiss = { keep: '', improve: '', start: '', stop: '' };
    h += '<div class="rv-q">KISS · 保留 / 改进 / 开始 / 停止</div>';
    h += '<div class="rv-meta">先当草稿写，不填完也能保存</div>';
    h += rvKissEditHtml(d.year.kiss, 'rvSetField', 'year.kiss.');
    h += '</div>';
    return h;
  }
  /* step 5+N：下一年计划 */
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
