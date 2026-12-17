// @layer: L1
/* ===== 模块: ui_goal_card.js | 职责: 目标卡片上的训练外显（口径尾标 / 训练区：阶段摘要 + 今日任务 + 完成今天）| 分组: ui =====
 * 为什么单独一个文件：ui_lifegoal.js 已到行数红线，卡片里与「训练」有关的两块
 * （元信息尾标、训练区）单独成文件，卡片只留一行调用；读的数字一律来自
 * goal_progress 的 plan 分支与 goal_phases 的派生量，不在这里另算百分比。
 * 为什么训练区外层挂 data-act="__noop" data-stop="1"：整张卡片本身就是「点开详情」的
 * 按钮，任务勾选 / 输入 / 链接 / 编辑都在卡片里面 —— 不就地截断冒泡，点一下就会
 * 顺带弹出详情 sheet。
 * 函数索引（TOC）：lifeGoalCardPlanInfo/lifeGoalCardMetaTail/lifeGoalCardPlanHtml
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
  if (o.needMeasure) {
    return '<span class="lg-need" title="点开目标，设一个衡量方式（里程碑 / 数值 / 习惯），才有进度可看">待衡量</span>';
  }
  return '';
}

/* 训练区（卡中卡）：阶段摘要 + 今日任务 + 完成今天 / 编辑训练内容。
   0 阶段 / 草稿 / 非训练日 / 已走完各有自己的状态，不能只剩一个空壳。 */
function lifeGoalCardPlanHtml(g, ctx, TF, prog) {
  const today = (ctx && ctx.today) || getTodayStr();
  const info = lifeGoalCardPlanInfo(g, ctx, TF, prog);
  const label = (typeof lifeTrainPhaseLabel === 'function')
    ? lifeTrainPhaseLabel : function (p) { return '阶段 ' + (Number(p && p.no) || 1); };
  const esc = escapeHtml;
  const goalIdArg = JSON.stringify([g.id]);

  /* 目标不在做（达成/暂停/放下）：不给今日任务，只给一句状态说明 */
  const st = String(g.status || 'active');
  if (st !== 'active') {
    const note = (st === 'achieved') ? '已达成 · 打卡记录保留'
      : (st === 'paused') ? '暂停中 · 恢复后接着按天打卡' : '已放下 · 打卡记录保留';
    return '<div class="lg-cplan lg-cplan--off" data-act="__noop" data-stop="1">'
      + '<div class="lg-cplan-note">' + esc(note) + '</div></div>';
  }

  /* 0 阶段：直接给「＋ 开始第一阶段」，不用先进详情 */
  if (!info.active && !info.draft) {
    return '<div class="lg-cplan lg-cplan--off" data-act="__noop" data-stop="1">'
      + '<div class="lg-cplan-hd"><span class="lg-cplan-phase">还没开始训练</span></div>'
      + '<div class="lg-cplan-note">按天或按周排一套内容，开始后按打卡算进度。</div>'
      + '<div class="lg-cplan-foot"><button class="lg-btn primary" data-act="openLifePhaseModal" data-args=\''
      + JSON.stringify(['next', g.id, null]) + '\' data-stop="1">＋ 开始第一阶段</button></div></div>';
  }

  /* 只有草稿：不显示今日任务，给「开始这一阶段」+「编辑训练内容」 */
  if (!info.active && info.draft) {
    const dr = info.draft;
    return '<div class="lg-cplan lg-cplan--off" data-act="__noop" data-stop="1">'
      + '<div class="lg-cplan-hd"><span class="lg-cplan-main"><span class="lg-cplan-phase">' + esc(label(dr))
      + '</span><span class="lg-cplan-day">草稿还没开始</span></span>'
      + '<button class="lg-cplan-link" data-act="openLifeGoalDetail" data-args=\'' + goalIdArg + '\' data-stop="1">查看计划 ›</button></div>'
      + '<div class="lg-cplan-note">草稿不计入进度：开始之后才会算进百分比。</div>'
      + '<div class="lg-cplan-foot">'
      + '<button class="lg-btn primary" data-act="lifePhaseActivate" data-args=\'' + JSON.stringify([dr.id]) + '\' data-stop="1">开始这一阶段</button>'
      + '<button class="lg-btn" data-act="openLifePhaseEdit" data-args=\'' + JSON.stringify([dr.id]) + '\' data-stop="1">编辑训练内容</button>'
      + '</div></div>';
  }

  /* 有 active 阶段：阶段摘要 + 今日任务 */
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
  const dayLine = isWeekly
    ? ('每周 ' + wdN + ' 次 · 本周已打卡 ' + wkDone + ' 次')
    : ('第 ' + Math.min(dayNo, total) + '/' + total + ' 天');
  const statLine = isWeekly
    ? ('已打卡 ' + doneAll + ' 次 · 累计 ' + cumDone + '/' + cumPlan + ' 次')
    : ('已打 ' + doneAll + ' 天 · 累计 ' + cumDone + '/' + cumPlan + ' 天');

  let h = '<div class="lg-cplan' + (slot ? '' : ' lg-cplan--off') + '" data-act="__noop" data-stop="1">';
  h += '<div class="lg-cplan-hd">'
    + '<span class="lg-cplan-main"><span class="lg-cplan-phase">' + esc(label(p)) + '</span>'
    + '<span class="lg-cplan-day">' + esc(dayLine) + '</span></span>'
    + '<button class="lg-cplan-link" data-act="openLifeGoalDetail" data-args=\'' + goalIdArg + '\' data-stop="1">查看计划 ›</button>'
    + '</div>';
  h += '<div class="lg-cplan-sub">' + esc(statLine) + '</div>';

  const editBtn = '<button class="lg-btn" data-act="openLifePhaseEdit" data-args=\''
    + JSON.stringify([p.id]) + '\' data-stop="1">编辑训练内容</button>';

  if (!slot) {
    /* 按周循环的非训练日 / 按天阶段已走完 */
    if (isWeekly) {
      h += '<div class="lg-cplan-rest">今天休息 · 本周已打卡 ' + wkDone + ' 次</div>';
      h += '<div class="lg-cplan-foot">' + editBtn + '</div>';
    } else if (typeof lifePhaseExhausted === 'function' && lifePhaseExhausted(p)) {
      h += '<div class="lg-cplan-rest">本阶段 ' + total + ' 天已走完</div>';
      h += '<div class="lg-cplan-foot">'
        + '<button class="lg-btn primary" data-act="openLifePhaseModal" data-args=\''
        + JSON.stringify(['next', g.id, null]) + '\' data-stop="1">开下一阶段</button>' + editBtn + '</div>';
    } else {
      const slRest = (typeof lifePhaseSlotOn === 'function') ? lifePhaseSlotOn(p, today) : null;
      const restDays = (typeof lifePhaseRestWeekdays === 'function') ? lifePhaseRestWeekdays(p) : [];
      if (slRest && slRest.rest) {
        const cn = ['', '一', '二', '三', '四', '五', '六', '日'];
        const names = restDays.map(function (k) { return cn[k] || ''; }).join('、');
        h += '<div class="lg-cplan-rest">今天休息 · 每周' + esc(names) + '休息</div>';
      } else {
        h += '<div class="lg-cplan-rest">今天不在训练日里</div>';
      }
      h += '<div class="lg-cplan-foot">' + editBtn + '</div>';
    }
    h += '</div>';
    return h;
  }

  const dateKey = today;
  const entry = (p.log && p.log[dateKey]) ? p.log[dateKey] : { day: slot.dayNo, checks: {}, answers: {}, doneAt: 0, status: 'open' };
  const checks = (entry.checks && typeof entry.checks === 'object') ? entry.checks : {};
  const doneToday = entry.status === 'done';
  const tasks = (slot.day && Array.isArray(slot.day.tasks)) ? slot.day.tasks : [];

  if (slot.day && slot.day.title) h += '<div class="lg-cplan-dayt">' + esc(slot.day.title) + '</div>';
  if (!tasks.length) {
    h += '<div class="lg-cplan-note">这一天还没有任务，点「编辑训练内容」加几条，或直接点「完成今天」。</div>';
  } else {
    tasks.forEach(function (t, i) {
      h += lifeTrainTaskRow(g, p, dateKey, { checks: checks, answers: entry.answers || {} }, t, i);
    });
  }

  if (doneToday) {
    h += '<div class="lg-cplan-foot"><span class="lg-cplan-done">今天已完成 · 第 '
      + (Number(entry.day) || slot.dayNo) + ' 天</span>' + editBtn + '</div>';
  } else {
    const need = tasks.filter(function (t) { return t && t.required !== false; });
    const left = need.filter(function (t) { return !checks[String(t.id || '')]; }).length;
    h += '<div class="lg-cplan-foot">'
      + '<button class="lg-btn primary" data-act="lifeTrainCompleteDay" data-args=\''
      + JSON.stringify([g.id, p.id]) + '\'' + (left ? ' disabled' : '') + ' data-stop="1">完成今天</button>'
      + (left ? '<span class="lg-cplan-left">还差 ' + left + ' 项必做</span>' : '')
      + editBtn + '</div>';
  }
  h += '</div>';
  return h;
}
