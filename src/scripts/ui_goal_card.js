// @layer: L1
/* ===== 模块: ui_goal_card.js | 职责: 目标卡片上的训练外显 + 习惯累计次数块 | 分组: ui =====
 * 方案 A（今日聚焦）：卡片只回答「今天做什么」——阶段一行、进度条一行、今天任务、底部两个按钮。
 * 读的数字一律来自 goal_progress 与 goal_phases 的派生量，不在这里另算百分比。
 * 为什么训练区外层挂 data-act="__noop" data-stop="1"：整张卡片本身就是「点开详情」的
 * 按钮，任务勾选 / 输入 / 链接 / 编辑都在卡片里 —— 不就地截断冒泡，点一下就会顺带弹详情。
 * 函数索引（TOC）：lifeGoalCardPlanInfo/lifeGoalCardMetaTail/lifeHabitCountHtml/_lgCardRestNames/lifeGoalCardPlanHtml
 * ============================================================ */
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
  if (g.progressSource === 'plan') {
    const info = lifeGoalCardPlanInfo(g, ctx, TF, prog);
    let h = '<span class="lg-need">训练进度</span>';
    if (!info.active && !info.counted) h += '<span class="lg-need">待开始训练</span>';
    return h;
  }
  if (g.progressSource === 'habit') return '';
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
    + '<div class="lg-habitcard-h"><span>累计打卡</span><span class="lg-habitcard-tag">不用定目标次数</span></div>'
    + '<div class="lg-habitcard-b"><span class="lg-habitcard-n">' + n + '<small>次</small></span>'
    + '<span class="lg-habitcard-s">本周 ' + wk + ' 次</span></div></div>';
}

function _lgCardRestNames(rest) {
  const cn = ['', '一', '二', '三', '四', '五', '六', '日'];
  return rest.map(function (k) { return cn[k] || ''; }).join('、');
}

/* 训练区（卡中卡）：阶段 + 进度 + 今天任务 + 完成今天 / 全程。
   0 阶段 / 草稿 / 非训练日 / 已走完各有自己的状态，不能只剩一个空壳。 */
function lifeGoalCardPlanHtml(g, ctx, TF, prog) {
  const today = (ctx && ctx.today) || getTodayStr();
  const info = lifeGoalCardPlanInfo(g, ctx, TF, prog);
  const label = (typeof lifeTrainPhaseLabel === 'function')
    ? lifeTrainPhaseLabel : function (p) { return '阶段 ' + (Number(p && p.no) || 1); };
  const esc = escapeHtml;
  const goalIdArg = JSON.stringify([g.id]);

  const st = String(g.status || 'active');
  if (st !== 'active') {
    const note = (st === 'achieved') ? '已达成 · 打卡记录保留'
      : (st === 'paused') ? '暂停中 · 恢复后接着按天打卡' : '已放下 · 打卡记录保留';
    return '<div class="lg-cplan lg-cplan--off" data-act="__noop" data-stop="1">'
      + '<div class="lg-cplan-note">' + esc(note) + '</div></div>';
  }

  if (!info.active && !info.draft) {
    return '<div class="lg-cplan lg-cplan--off" data-act="__noop" data-stop="1">'
      + '<div class="lg-cplan-hd"><span class="lg-cplan-phase">还没开始训练</span></div>'
      + '<div class="lg-cplan-note">建一套 30 天的内容，开始后每天做什么就显示在这里。</div>'
      + '<div class="lg-cplan-foot"><button class="lg-btn primary" data-act="openLifePhaseModal" data-args=\''
      + JSON.stringify(['next', g.id, null]) + '\' data-stop="1">＋ 开始第一阶段</button></div></div>';
  }

  if (!info.active && info.draft) {
    const dr = info.draft;
    return '<div class="lg-cplan lg-cplan--off" data-act="__noop" data-stop="1">'
      + '<div class="lg-cplan-hd"><span class="lg-cplan-main"><span class="lg-cplan-phase">' + esc(label(dr))
      + '</span><span class="lg-cplan-day">草稿还没开始</span></span></div>'
      + '<div class="lg-cplan-note">草稿不计入进度：开始之后才会算进百分比。</div>'
      + '<div class="lg-cplan-foot">'
      + '<button class="lg-btn primary" data-act="lifePhaseActivate" data-args=\'' + JSON.stringify([dr.id]) + '\' data-stop="1">开始这一阶段</button>'
      + '<button class="lg-btn" data-act="openLifePhaseEdit" data-args=\'' + JSON.stringify([dr.id]) + '\' data-stop="1">编辑训练内容</button>'
      + '</div></div>';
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
  const dayNo = slot ? slot.dayNo : ((typeof lifePhaseCurrentDayNo === 'function') ? lifePhaseCurrentDayNo(p) : 1);
  const pct = (prog && prog.pct !== null && prog.pct !== undefined)
    ? prog.pct : (cumPlan > 0 ? Math.round((cumDone / cumPlan) * 100) : 0);
  const restDays = (typeof lifePhaseRestWeekdays === 'function') ? lifePhaseRestWeekdays(p) : [];
  const restNote = isWeekly
    ? ('每周 ' + wdN + ' 次')
    : (restDays.length ? ('每周' + _lgCardRestNames(restDays) + '休息') : '每天训练');

  let h = '<div class="lg-cplan' + (slot ? '' : ' lg-cplan--off') + '" data-act="__noop" data-stop="1">';
  h += '<div class="lg-cplan-top">'
    + '<div class="lg-cplan-kick">训练中 · ' + esc(label(p)) + ' · 第 ' + Math.min(dayNo, total) + '/' + total + ' 天</div>'
    + '<button class="lg-cplan-more" data-act="openLifePhasePage" data-args=\'' + JSON.stringify([g.id, true]) + '\' data-stop="1" aria-label="训练管理">⋯</button>'
    + '</div>';
  h += '<div class="lg-cplan-prog"><span>'
    + esc(isWeekly ? ('已打卡 ' + doneAll + ' 次 · 累计 ' + cumDone + '/' + cumPlan + ' 次') : ('已打 ' + doneAll + ' 天 · 累计 ' + cumDone + '/' + cumPlan + ' 天'))
    + '</span></div>';

  const viewBtn = '<button class="lg-btn" data-act="openLifePhasePage" data-args=\'' + JSON.stringify([g.id])
    + '\' data-stop="1">全程 ' + total + ' 天 ›</button>';

  if (!slot) {
    if (isWeekly) {
      h += '<div class="lg-cplan-rest">今天休息 · 本周已打卡 ' + wkDone + ' 次</div>';
      h += '<div class="lg-cplan-foot"><span class="lg-cplan-meta">' + esc(restNote) + '</span>' + viewBtn + '</div>';
    } else if (typeof lifePhaseExhausted === 'function' && lifePhaseExhausted(p)) {
      h += '<div class="lg-cplan-rest">本阶段 ' + total + ' 天已走完</div>';
      h += '<div class="lg-cplan-foot">'
        + '<button class="lg-btn primary" data-act="openLifePhaseModal" data-args=\''
        + JSON.stringify(['next', g.id, null]) + '\' data-stop="1">开下一阶段</button>' + viewBtn + '</div>';
    } else {
      const slRest = (typeof lifePhaseSlotOn === 'function') ? lifePhaseSlotOn(p, today) : null;
      if (slRest && slRest.rest) {
        h += '<div class="lg-cplan-rest">今天休息 · 每周' + esc(_lgCardRestNames(restDays)) + '休息</div>';
      } else {
        h += '<div class="lg-cplan-rest">今天不在训练日里</div>';
      }
      h += '<div class="lg-cplan-foot"><span class="lg-cplan-meta">' + esc(restNote) + '</span>' + viewBtn + '</div>';
    }
    h += '</div>';
    return h;
  }

  const dateKey = today;
  const entry = (p.log && p.log[dateKey]) ? p.log[dateKey] : { day: slot.dayNo, checks: {}, answers: {}, doneAt: 0, status: 'open' };
  const checks = (entry.checks && typeof entry.checks === 'object') ? entry.checks : {};
  const doneToday = entry.status === 'done';
  const tasks = (slot.day && Array.isArray(slot.day.tasks)) ? slot.day.tasks : [];
  const dt = new Date(today + 'T00:00:00');
  const wcn = ['日', '一', '二', '三', '四', '五', '六'];
  const todayLabel = '今天 · ' + ((dt && !isNaN(dt.getTime())) ? ((dt.getMonth() + 1) + '月' + dt.getDate() + '日 周' + wcn[dt.getDay()]) : today);

  h += '<div class="lg-cplan-today">';
  h += '<div class="lg-cplan-todayh"><span>' + esc(todayLabel) + '</span><span>第 ' + slot.dayNo + ' 天</span></div>';
  if (slot.day && slot.day.title) h += '<div class="lg-cplan-dayt">' + esc(slot.day.title) + '</div>';
  if (!tasks.length) {
    h += '<div class="lg-cplan-note">这一天还没有任务，点「⋯ → 编辑训练内容」加几条，或直接点「完成今天」。</div>';
  } else {
    tasks.forEach(function (t, i) {
      h += lifeTrainTaskRow(g, p, dateKey, { checks: checks, answers: entry.answers || {} }, t, i);
    });
  }
  h += '</div>';

  if (doneToday) {
    h += '<div class="lg-cplan-foot"><span class="lg-cplan-done">今天已完成</span>'
      + '<span class="lg-cplan-meta">' + esc(restNote) + '</span>'
      + '<button class="lg-cplan-link" data-act="openLifePhasePage" data-args=\'' + JSON.stringify([g.id]) + '\' data-stop="1">全程 ' + total + ' 天 ›</button></div>';
  } else {
    const need = tasks.filter(function (t) { return t && t.required !== false; });
    const left = need.filter(function (t) { return !checks[String(t.id || '')]; }).length;
    h += '<div class="lg-cplan-foot">'
      + '<span class="lg-cplan-meta">' + esc(restNote) + '</span>'
      + (left ? '<span class="lg-cplan-left">还差 ' + left + ' 项必做</span>' : '')
      + '<button class="lg-btn primary" data-act="lifeTrainCompleteDay" data-args=\''
      + JSON.stringify([g.id, p.id]) + '\'' + (left ? ' disabled' : '') + ' data-stop="1">完成今天</button>'
      + viewBtn + '</div>';
  }
  h += '</div>';
  return h;
}
