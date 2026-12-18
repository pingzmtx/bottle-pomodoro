// @layer: L1
/* ===== 模块: ui_goal_card.js | 职责: 训练目标卡（方案 A 今日聚焦）+ 习惯累计次数块 | 分组: ui =====
 * 方案 A（对齐设计稿 ①）：整张卡就是一张白卡——顶部阶段行 + 目标名 + ⋯，进度条 + 百分比，
 * 内嵌米色「今天」卡（紧凑任务行：圆勾 + 标题 + 一行小字），底部一行（休息说明 / 完成今天 / 全程）。
 * 读的数字一律来自 goal_progress 与 goal_phases 的派生量，不在这里另算百分比。
 * 卡片本身就是「点开详情」的按钮，所以内部可点区域（勾选 / 标题 / 输入 / ⋯）都带 data-stop。
 * 函数索引（TOC）：lifeGoalCardPlanInfo/lifeGoalCardMetaTail/lifeHabitCountHtml/_lgCardRestNames/_lgCardRestNote/lifeTrainCardMeta/lifeTrainCardTaskRow/lifeTrainCardToggle/_lgPlanCardWrap/lifeGoalPlanCardHtml
 * ============================================================ */
let _lgCardTaskOpen = Object.create(null);   /* phaseId|date|taskId → 书写框展开 */

function lifeGoalCardPlanInfo(g, ctx, TF, prog) {
  const list = (typeof lifePhaseOfGoal === 'function') ? lifePhaseOfGoal(g.id) : [];
  const active = list.filter(function (p) { return p && p.status === 'active'; })[0] || null;
  const draft = list.filter(function (p) { return p && p.status === 'draft'; })[0] || null;
  const counted = list.some(function (p) { return p && p.status !== 'draft'; });
  return {
    list: list, active: active, draft: draft, counted: counted,
    done: (prog && prog.doneDays !== undefined) ? prog.doneDays : null,
    planned: (prog && prog.plannedDays !== undefined) ? prog.plannedDays : null
  };
}

/* 元信息行尾标：非训练口径保持「待衡量」；训练口径换成「训练进度」，还没开始就写「待开始训练」 */
function lifeGoalCardMetaTail(g, ctx, TF, prog, opts) {
  const o = opts || {};
  if ((TF && TF.lifeGoalHasSource) ? TF.lifeGoalHasSource(g, 'plan') : g.progressSource === 'plan') {
    const info = lifeGoalCardPlanInfo(g, ctx, TF, prog);
    let h = '<span class="lg-need">训练进度</span>';
    if (!info.active && !info.counted) h += '<span class="lg-need">待开始训练</span>';
    return h;
  }
  if ((TF && TF.lifeGoalHasSource) ? TF.lifeGoalHasSource(g, 'habit') : g.progressSource === 'habit') return '';
  if (o.needMeasure) {
    return '<span class="lg-need" title="点开目标，设一个衡量方式（里程碑 / 数值 / 习惯），才有进度可看">待衡量</span>';
  }
  return '';
}

/* 习惯目标卡：只记累计打卡次数（不再有「应打 N 次」和百分比） */
function lifeHabitCountHtml(prog) {
  const n = (prog && prog.doneAll !== undefined && prog.doneAll !== null) ? prog.doneAll : 0;
  const wk = (prog && prog.weekCount !== undefined && prog.weekCount !== null) ? prog.weekCount : 0;
  return '<div class="lg-habitcard" data-act="__noop" data-stop="1">'
    + '<div class="lg-habitcard-h"><span>累计打卡</span></div>'
    + '<div class="lg-habitcard-b"><span class="lg-habitcard-n">' + n + '<small>次</small></span>'
    + '<span class="lg-habitcard-s">本周 ' + wk + ' 次</span></div></div>';
}

function _lgCardRestNames(rest) {
  const cn = ['', '一', '二', '三', '四', '五', '六', '日'];
  return rest.map(function (k) { return cn[k] || ''; }).join('、');
}

/* 卡片底部左侧的休息说明：按周循环写每周频次；按天阶段写休息额度（漏练自动抵扣） */
function _lgCardRestNote(p, isWeekly) {
  if (isWeekly) return '每周 ' + (Array.isArray(p.weekdays) ? p.weekdays.length : 0) + ' 次';
  if (typeof lifePhasePace === 'function' && lifePhasePace(p) === 'free') return '不限时';
  const quota = Math.max(0, Math.round(Number(p.graceDays) || 0));
  if (!quota) return '每天都练';
  const used = (typeof lifePhaseRestDays === 'function') ? lifePhaseRestDays(p) : 0;
  return '休息 ' + used + '/' + quota + ' 天';
}

/* 任务一行小字：类型 · 时长/题数/域名 */
function lifeTrainCardMeta(t, ty) {
  if (ty === 'focus') return '专注 · ' + Math.max(1, Math.round(Number(t.minutes) || 25)) + ' 分钟';
  if (ty === 'write') return '书写 · 1 题';
  if (ty === 'link') {
    const host = (typeof lifeTrainUrlHost === 'function') ? lifeTrainUrlHost(t.url) : '';
    return host ? ('链接 · ' + host) : '链接';
  }
  const body = String(t.text || '').trim();
  if (body) return '阅读 · 约 ' + Math.max(1, Math.round(body.length / 240)) + ' 分钟';
  return '阅读';
}

/* 紧凑任务行：圆勾 + 标题（点了看/写/跳）+ 一行小字；书写任务点标题原地展开输入框 */
function lifeTrainCardTaskRow(g, p, dateKey, entry, t, idx) {
  if (!t || typeof t !== 'object') return '';
  const tid = String(t.id || ('t' + idx));
  const ty = ['text', 'write', 'focus', 'link'].indexOf(String(t.type)) >= 0 ? String(t.type) : 'text';
  const checked = !!entry.checks[tid];
  const title = t.title || (ty === 'focus' ? ('专注 ' + (Number(t.minutes) || 25) + ' 分钟') : '（未命名）');
  const key = String(p.id) + '|' + String(dateKey) + '|' + tid;
  const open = !!_lgCardTaskOpen[key];
  const tEsc = escapeHtml(title);
  let h = '<div class="lg-ca-task' + (checked ? ' done' : '') + '">';
  h += '<button class="lg-ca-check' + (checked ? ' on' : '') + '" data-act="lifeTrainToggle" data-args=\''
    + JSON.stringify([p.id, dateKey, tid, checked ? '' : '1']) + '\' data-stop="1" aria-label="'
    + escapeHtml((checked ? '取消 ' : '勾上 ') + title) + '"><span>✓</span></button>';
  h += '<div class="lg-ca-tx">';
  if (ty === 'link') {
    const href = (typeof lifeTrainUrlHref === 'function') ? lifeTrainUrlHref(t.url) : '';
    h += href
      ? '<a class="lg-ca-ttitle" href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer" data-stop="1">' + tEsc + '</a>'
      : '<span class="lg-ca-ttitle">' + tEsc + '</span>';
  } else if (ty === 'focus') {
    h += '<button class="lg-ca-ttitle" data-act="lifeTrainGoFocus" data-stop="1">' + tEsc + '</button>';
  } else if (ty === 'write') {
    h += '<button class="lg-ca-ttitle" data-act="lifeTrainCardToggle" data-args=\''
      + JSON.stringify([p.id, dateKey, tid]) + '\' data-stop="1">' + tEsc + '</button>';
  } else {
    h += '<button class="lg-ca-ttitle" data-act="openLifeTrainRead" data-args=\''
      + JSON.stringify([p.id, dateKey, tid]) + '\' data-stop="1">' + tEsc + '</button>';
  }
  h += '<small class="lg-ca-tmeta">' + escapeHtml(lifeTrainCardMeta(t, ty)) + '</small>';
  if (ty === 'write' && open) {
    const pending = (typeof _lifeTrainAns !== 'undefined') ? _lifeTrainAns[String(p.id) + '|' + tid] : undefined;
    const val = (pending !== undefined) ? pending : ((entry.answers && entry.answers[tid]) || '');
    h += '<textarea class="lg-row-in lg-row-in--area lg-ca-write" rows="2" placeholder="'
      + escapeHtml(String(t.prompt || '写两句（会自动存）')) + '"'
      + ' data-input="lifeTrainBuffer" data-input-args=\'' + JSON.stringify([p.id, tid, '@value']) + '\''
      + ' data-change="lifeTrainAnswer" data-change-args=\'' + JSON.stringify([p.id, dateKey, tid, '@value']) + '\''
      + ' data-stop="1">' + escapeHtml(String(val || '')) + '</textarea>';
  }
  h += '</div></div>';
  return h;
}
function lifeTrainCardToggle(phaseId, dateKey, taskId) {
  const key = String(phaseId) + '|' + String(dateKey) + '|' + String(taskId);
  if (_lgCardTaskOpen[key]) delete _lgCardTaskOpen[key];
  else _lgCardTaskOpen[key] = true;
  if (typeof lifeTrainRefresh === 'function') lifeTrainRefresh();
}

function _lgPlanCardWrap(g, inner) {
  const cls = 'lg-card lg-card--a' + (_lgSortMode ? ' sorting' : '')
    + ((_lgFocusId && idEq(g.id, _lgFocusId)) ? ' focus' : '');
  return '<div class="' + cls + '" data-uid="' + escapeHtml(String(g.uid || g.id || '')) + '"'
    + (_lgSortMode ? '' : ' data-act="openLifeGoalDetail" data-args=\'' + JSON.stringify([g.id]) + '\'')
    + '>' + inner
    + (_lgSortMode ? '<span class="lg-sort-handle" title="按住拖动排序"><i></i><i></i><i></i></span>' : '')
    + '</div>';
}

/* 训练目标整卡（方案 A）：状态 / 无阶段 / 草稿 / 进行中 都在这里分支，返回完整 .lg-card */
function lifeGoalPlanCardHtml(g, ctx, TF, prog) {
  const today = (ctx && ctx.today) || getTodayStr();
  const info = lifeGoalCardPlanInfo(g, ctx, TF, prog);
  const esc = escapeHtml;
  const title = esc(g.title || '（未命名）');
  const more = '<button class="lg-ca-more" data-act="openLifePhasePage" data-args=\''
    + JSON.stringify([g.id, true]) + '\' data-stop="1" aria-label="训练管理">⋯</button>';
  const viewLink = function (total, unit) {
    return '<button class="lg-ca-link" data-act="openLifePhasePage" data-args=\''
      + JSON.stringify([g.id]) + '\' data-stop="1">全程 ' + total + ' ' + unit + ' ›</button>';
  };
  const st = String(g.status || 'active');

  if (st !== 'active') {
    const note = (st === 'achieved') ? '已达成 · 打卡记录保留'
      : (st === 'paused') ? '暂停中 · 恢复后接着按天打卡' : '已放下 · 打卡记录保留';
    return _lgPlanCardWrap(g, '<div class="lg-ca-top"><div class="lg-ca-head">'
      + '<div class="lg-ca-kick">训练计划</div>'
      + '<h4 class="lg-ca-title">' + title + '</h4></div></div>'
      + '<div class="lg-ca-note">' + esc(note) + '</div>');
  }

  const hasHist = info.list.some(function (x) { return x && x.status !== 'draft'; });
  if (!info.active && !info.draft && !hasHist) {
    return _lgPlanCardWrap(g, '<div class="lg-ca-top"><div class="lg-ca-head">'
      + '<div class="lg-ca-kick">还没开始训练</div>'
      + '<h4 class="lg-ca-title">' + title + '</h4></div></div>'
      + '<div class="lg-ca-note">建一套 30 天的内容，开始后每天做什么就显示在这里。</div>'
      + '<div class="lg-ca-foot"><span class="lg-ca-meta"></span>'
      + '<button class="lg-ca-btn" data-act="openLifePhaseModal" data-args=\''
      + JSON.stringify(['next', g.id, null]) + '\' data-stop="1">＋ 开始第一阶段</button></div>');
  }

  if (!info.active && info.draft) {
    const dr = info.draft;
    const label = (typeof lifeTrainPhaseLabel === 'function')
      ? lifeTrainPhaseLabel : function (p) { return '阶段 ' + (Number(p && p.no) || 1); };
    return _lgPlanCardWrap(g, '<div class="lg-ca-top"><div class="lg-ca-head">'
      + '<div class="lg-ca-kick">' + esc(label(dr)) + ' · 草稿还没开始</div>'
      + '<h4 class="lg-ca-title">' + title + '</h4></div>' + more + '</div>'
      + '<div class="lg-ca-note">草稿不计入进度：开始之后才会算进百分比。</div>'
      + '<div class="lg-ca-foot"><span class="lg-ca-meta"></span>'
      + '<button class="lg-ca-btn" data-act="lifePhaseActivate" data-args=\''
      + JSON.stringify([dr.id]) + '\' data-stop="1">开始这一阶段</button>'
      + '<button class="lg-ca-link" data-act="openLifePhaseEdit" data-args=\''
      + JSON.stringify([dr.id]) + '\' data-stop="1">编辑训练内容 ›</button></div>');
  }

  /* 没有进行中的阶段，但有历史阶段（完成 / 停在这里 / 额度用完停下）：不能显示成「还没开始训练」 */
  if (!info.active && !info.draft) {
    const last = info.list.slice().reverse().filter(function (x) { return x && x.status !== 'draft'; })[0];
    if (last) {
      const doneN = (typeof lifePhaseDoneDays === 'function') ? lifePhaseDoneDays(last) : 0;
      const totalN = Math.max(1, Number(last.totalDays) || 1);
      const failed = last.status === 'closed' && last.closedReason === 'failed';
      const exhausted = last.status === 'completed'
        || (typeof lifePhaseExhausted === 'function' && lifePhaseExhausted(last));
      const labelL = (typeof lifeTrainPhaseLabel === 'function')
        ? lifeTrainPhaseLabel(last) : lifePhaseTitle(last);
      let noteLine;
      if (failed) {
        noteLine = '停在 ' + (String(last.endedAt || '').slice(0, 10) || '某天') + ' · 休息额度用完了'
          + ' · 已打 ' + doneN + '/' + totalN + ' 天';
      } else if (exhausted) {
        noteLine = '已完成 · 共 ' + totalN + ' 天 · 已打 ' + doneN + '/' + totalN + ' 天';
      } else if (last.status === 'closed') {
        noteLine = '先停在这里 · 已打 ' + doneN + '/' + totalN + ' 天';
      } else {
        noteLine = '草稿';
      }
      let acts = '';
      if (failed || (!exhausted && last.status === 'closed')) {
        acts += '<button class="lg-ca-btn" data-act="lifePhaseResume" data-args=\''
          + JSON.stringify([last.id]) + '\' data-stop="1">继续这个阶段</button>'
          + '<button class="lg-ca-link" data-act="openLifePhaseModal" data-args=\''
          + JSON.stringify(['next', g.id, null]) + '\' data-stop="1">开下一阶段 ›</button>';
      } else if (exhausted) {
        acts += '<button class="lg-ca-btn" data-act="lifePhaseRetrain" data-args=\''
          + JSON.stringify([last.id]) + '\' data-stop="1">复训这个阶段</button>'
          + '<button class="lg-ca-link" data-act="openLifePhaseModal" data-args=\''
          + JSON.stringify(['next', g.id, null]) + '\' data-stop="1">开下一阶段 ›</button>';
      }
      return _lgPlanCardWrap(g, '<div class="lg-ca-top"><div class="lg-ca-head">'
        + '<div class="lg-ca-kick">' + esc(labelL) + '</div>'
        + '<h4 class="lg-ca-title">' + title + '</h4></div>' + more + '</div>'
        + '<div class="lg-ca-today lg-ca-today--rest"><div class="lg-ca-rest">' + esc(noteLine) + '</div>'
        + '<div class="lg-ca-foot"><span class="lg-ca-meta">' + esc(last.status === 'closed' || exhausted ? '阶段记录都保留着' : '') + '</span>'
        + acts + '</div></div>');
    }
  }

  const p = info.active;
  const isWeekly = p.mode === 'weekly';
  const total = Math.max(1, Number(p.totalDays) || 1);
  const doneAll = (typeof lifePhaseDoneDays === 'function') ? lifePhaseDoneDays(p) : 0;
  const sums = (typeof lifePhasePlanSums === 'function')
    ? lifePhasePlanSums(g, lifePhasesAll(), { today: today }) : null;
  const cumDone = (sums && sums.doneDays !== undefined) ? sums.doneDays : doneAll;
  const cumPlan = (sums && sums.plannedDays !== undefined) ? sums.plannedDays : total;
  const wdN = Array.isArray(p.weekdays) ? p.weekdays.length : 0;
  const wkDone = (typeof lifeTrainWeekDone === 'function') ? lifeTrainWeekDone(p, today) : 0;
  const slot = (typeof lifeTrainDayOf === 'function') ? lifeTrainDayOf(p, today) : null;
  const pct = (prog && prog.pct !== null && prog.pct !== undefined)
    ? prog.pct : (cumPlan > 0 ? Math.round((cumDone / cumPlan) * 100) : 0);
  const restNote = _lgCardRestNote(p, isWeekly);
  const label = (typeof lifeTrainPhaseLabel === 'function')
    ? lifeTrainPhaseLabel : function (x) { return '阶段 ' + (Number(x && x.no) || 1); };
  const unit = isWeekly ? '次' : '天';

  let h = '';
  const paceTag = isWeekly ? (' · 每周 ' + wdN + ' 次')
    : ((typeof lifePhasePace === 'function' && lifePhasePace(p) === 'free') ? ' · 不限时' : '');
  h += '<div class="lg-ca-top"><div class="lg-ca-head">'
    + '<div class="lg-ca-kick">'
    + esc('训练中 · ' + label(p) + paceTag)
    + '</div>'
    + '<h4 class="lg-ca-title">' + title + '</h4></div>'
    + more + '</div>';
  h += '<div class="lg-ca-prog"><div class="lg-ca-bar"><i style="width:' + pct + '%"></i></div>'
    + '<div class="lg-ca-progrow"><span>'
    + esc(isWeekly
      ? ('已打卡 ' + doneAll + ' 次 · 累计 ' + cumDone + '/' + cumPlan + ' 次')
      : ('已打 ' + doneAll + ' 天 · 累计 ' + cumDone + '/' + cumPlan + ' 天'))
    + '</span><span class="lg-pct">' + pct + '%</span></div></div>';

  if (!slot) {
    let msg;
    if (isWeekly) msg = '今天休息 · 本周已打卡 ' + wkDone + ' 次';
    else if (typeof lifePhaseExhausted === 'function' && lifePhaseExhausted(p)) msg = '本阶段 ' + total + ' 天已走完';
    else msg = '今天不在训练日里';
    h += '<div class="lg-ca-today lg-ca-today--rest"><div class="lg-ca-rest">' + esc(msg) + '</div>';
    if (!isWeekly && typeof lifePhaseExhausted === 'function' && lifePhaseExhausted(p)) {
      h += '<div class="lg-ca-foot"><span class="lg-ca-meta">' + esc(restNote) + '</span>'
        + '<button class="lg-ca-btn" data-act="openLifePhaseModal" data-args=\''
        + JSON.stringify(['next', g.id, null]) + '\' data-stop="1">开下一阶段</button>'
        + viewLink(total, unit) + '</div>';
    } else {
      h += '<div class="lg-ca-foot"><span class="lg-ca-meta">' + esc(restNote) + '</span>'
        + viewLink(total, unit) + '</div>';
    }
    h += '</div>';
    return _lgPlanCardWrap(g, h);
  }

  const dateKey = today;
  const entry = (p.log && p.log[dateKey]) ? p.log[dateKey] : { day: slot.dayNo, checks: {}, answers: {}, doneAt: 0, status: 'open' };
  const checks = (entry.checks && typeof entry.checks === 'object') ? entry.checks : {};
  const doneToday = entry.status === 'done';
  const tasks = (slot.day && Array.isArray(slot.day.tasks)) ? slot.day.tasks : [];
  const dt = new Date(today + 'T00:00:00');
  const wcn = ['日', '一', '二', '三', '四', '五', '六'];
  const todayLabel = '今天 · ' + ((dt && !isNaN(dt.getTime())) ? ((dt.getMonth() + 1) + '月' + dt.getDate() + '日 周' + wcn[dt.getDay()]) : today);

  h += '<div class="lg-ca-today">';
  h += '<div class="lg-ca-todayh"><span>' + esc(todayLabel) + '</span><span>第 ' + slot.dayNo + ' 天</span></div>';
  if (slot.day && slot.day.title) h += '<div class="lg-ca-dayt">' + esc(slot.day.title) + '</div>';
  if (!tasks.length) {
    h += '<div class="lg-ca-note">这一天还没有任务，点右上角 ⋯ 进训练管理加几条，或直接点「完成今天」。</div>';
  } else {
    tasks.forEach(function (t, i) {
      h += lifeTrainCardTaskRow(g, p, dateKey, { checks: checks, answers: entry.answers || {} }, t, i);
    });
  }
  h += '</div>';

  if (doneToday) {
    h += '<div class="lg-ca-foot"><span class="lg-ca-done">今天已完成</span>'
      + '<span class="lg-ca-meta">' + esc(restNote) + '</span>'
      + viewLink(total, unit) + '</div>';
  } else {
    h += '<div class="lg-ca-foot"><span class="lg-ca-meta">' + esc(restNote) + '</span>'
      + '<button class="lg-ca-btn" data-act="lifeTrainCompleteDay" data-args=\''
      + JSON.stringify([g.id, p.id]) + '\' data-stop="1">完成今天</button>'
      + viewLink(total, unit) + '</div>';
  }
  return _lgPlanCardWrap(g, h);
}
