// @layer: L1
/* ===== 模块: ui_goal_phase_page.js | 职责: 训练页（方案 A：一层到底，天列表铺开，管理收进 ⋯）| 分组: ui =====
 * 从目标卡「全程 N 天 ›」或「⋯」进来：阶段概览 + 每天做什么（点某天原地展开），
 * 不再「详情 → 训练弹层 → 日详情」套三层。进度/派生量全走 goal_phases 的纯函数。
 * 函数索引（TOC）：_phPageCur/openLifePhasePage/closeLifePhasePage/_phpNextLine/_phpDayRow/renderLifePhasePage/lifePhasePageDay/lifePhasePageManage/lifePhasePageEdit/lifePhasePageBatch/lifePhasePageNext/lifePhasePageEnd（+5 更多）
 * ============================================================ */
let _phPage = null;

function _phPageCur(goalId) {
  const list = (typeof lifePhaseOfGoal === 'function') ? lifePhaseOfGoal(goalId) : [];
  const active = list.filter(function (p) { return p && p.status === 'active'; })[0] || null;
  const draft = list.filter(function (p) { return p && p.status === 'draft'; })[0] || null;
  return { list: list, active: active, draft: draft, cur: active || draft || list[list.length - 1] || null };
}
function openLifePhasePage(goalId, manage) {
  const g = lifeGoalById(goalId);
  if (!g) return;
  const box = _phPageCur(goalId);
  let openDay = -1;
  if (box.active) {
    const slot = (typeof lifeTrainDayOf === 'function') ? lifeTrainDayOf(box.active, lifePhaseToday()) : null;
    openDay = slot ? Math.max(0, (Number(slot.dayNo) || 1) - 1) : 0;
  } else if (box.cur) {
    openDay = 0;
  }
  _phPage = { goalId: g.id, openDay: openDay, manage: !!manage };
  renderLifePhasePage();
  showModal('lifePhasePageModal');
}
function closeLifePhasePage() {
  closeModal('lifePhasePageModal');
  _phPage = null;
  const b = document.getElementById('lifePhasePageBody');
  if (b) b.innerHTML = '';
  const f = document.getElementById('lifePhasePageFoot');
  if (f) f.innerHTML = '';
}
function _phpNextLine(p, today) {
  if (!p || typeof lifePhaseSlotOn !== 'function') return '';
  const cn = ['', '一', '二', '三', '四', '五', '六', '日'];
  for (let k = 1; k <= 14; k++) {
    const ds = addDaysStr(today, k);
    const sl = lifePhaseSlotOn(p, ds);
    if (!sl || sl.kind !== 'day' || !sl.dayNo) continue;
    const days = Array.isArray(p.days) ? p.days : [];
    const d = (p.mode === 'weekly') ? days[(sl.dayNo - 1) % Math.max(1, days.length)] : days[sl.dayNo - 1];
    const t = (d && String(d.title || '').trim()) || '';
    const wd = cn[isoWeekday(ds)] || '';
    if (!t) continue;
    return '下一次：周' + wd + ' · ' + t;
  }
  return '';
}
function _phpDayRow(p, i, day, opts) {
  const o = opts || {};
  const tks = (day && Array.isArray(day.tasks)) ? day.tasks : [];
  const open = Number(_phPage.openDay) === i;
  const title = String((day && day.title) || '').trim() || (tks.length ? (String(tks[0].title || '') || ('第 ' + (i + 1) + ' 天')) : '还没写内容');
  let h = '<div class="lg-pp-day' + (open ? ' open' : '') + (o.today ? ' today' : '') + '">';
  h += '<button class="lg-pp-dayrow" data-act="lifePhasePageDay" data-args=\'' + JSON.stringify([i]) + '\''
    + ' aria-expanded="' + (open ? 'true' : 'false') + '">'
    + '<span class="lg-pp-no">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</span>'
    + '<span class="lg-pp-t">' + escapeHtml(title) + '</span>'
    + (o.today ? '<span class="lg-pp-now">今天</span>' : (o.done ? '<span class="lg-pp-ok">✓</span>' : ''))
    + '</button>';
  if (open) {
    h += '<div class="lg-pp-daybody">';
    if (!tks.length) {
      h += '<div class="lg-pp-empty">这一天还没加任务，去「编辑训练内容」加几条。</div>';
    } else if (o.interactive) {
      const entry = (p.log && p.log[o.dateKey]) ? p.log[o.dateKey]
        : { day: o.dayNo, checks: {}, answers: {}, doneAt: 0, status: 'open' };
      const g = lifeGoalById(p.goalId);
      tks.forEach(function (t, idx) {
        h += lifeTrainTaskRow(g, p, o.dateKey, { checks: entry.checks || {}, answers: entry.answers || {} }, t, idx);
      });
    } else {
      tks.forEach(function (t) {
        const ty = ['text', 'write', 'focus', 'link'].indexOf(String(t && t.type)) >= 0 ? String(t.type) : 'text';
        const tl = (t && t.title) || (typeof lifeTrainTypeLabel === 'function' ? lifeTrainTypeLabel(ty) : '');
        h += '<div class="lg-pp-task"><span class="lg-pp-task-ty">'
          + escapeHtml((typeof lifeTrainTypeLabel === 'function') ? lifeTrainTypeLabel(ty) : ty) + '</span>'
          + '<span class="lg-pp-task-t">' + escapeHtml(String(tl || '')) + '</span></div>';
      });
    }
    h += '</div>';
  }
  h += '</div>';
  return h;
}
function renderLifePhasePage() {
  const box = document.getElementById('lifePhasePageBody');
  if (!box || !_phPage) return;
  const foot = document.getElementById('lifePhasePageFoot');
  const titleEl = document.getElementById('lifePhasePageTitle');
  const boxEl = document.getElementById('lifePhasePageBox');
  const keepScroll = boxEl ? boxEl.scrollTop : 0;
  const g = lifeGoalById(_phPage.goalId);
  if (!g) { closeLifePhasePage(); return; }
  const cur = _phPageCur(g.id);
  const p = cur.cur;
  if (titleEl) titleEl.textContent = String(g.title || '训练');
  const today = lifePhaseToday();
  let h = '';
  let f = '';

  if (!p) {
    h += '<div class="lg-empty-card"><div class="lg-empty-t">还没有训练阶段</div>'
      + '<div class="lg-empty-d">建一个 30 天阶段，排好每天做什么，就能按打卡算进度。</div>'
      + '<div class="lg-dt-acts"><button class="lg-btn primary" data-act="openLifePhaseModal" data-args=\''
      + JSON.stringify(['next', g.id, null]) + '\'>＋ 开始第一阶段</button></div></div>';
    box.innerHTML = h;
    if (foot) foot.innerHTML = '<button class="lg-btn" data-act="closeLifePhasePage">关闭</button>';
    return;
  }

  const isWeekly = p.mode === 'weekly';
  const total = Math.max(1, Number(p.totalDays) || (Array.isArray(p.days) ? p.days.length : 1));
  const doneAll = (typeof lifePhaseDoneDays === 'function') ? lifePhaseDoneDays(p) : 0;
  const sums = (typeof lifePhasePlanSums === 'function') ? lifePhasePlanSums(g, lifePhasesAll(), { today: today }) : null;
  const cumDone = (sums && sums.doneDays !== undefined) ? sums.doneDays : doneAll;
  const cumPlan = (sums && sums.plannedDays !== undefined) ? sums.plannedDays : total;
  const pct = cumPlan > 0 ? Math.round((cumDone / cumPlan) * 100) : 0;
  const restDays = (typeof lifePhaseRestWeekdays === 'function') ? lifePhaseRestWeekdays(p) : [];
  const cn = ['', '一', '二', '三', '四', '五', '六', '日'];
  const restNote = isWeekly
    ? ('每周 ' + (Array.isArray(p.weekdays) ? p.weekdays.length : 0) + ' 次')
    : (restDays.length ? ('周' + restDays.map(function (k) { return cn[k] || ''; }).join('、') + ' 休息') : '每天都练');
  const slot = (p.status === 'active') ? ((typeof lifeTrainDayOf === 'function') ? lifeTrainDayOf(p, today) : null) : null;
  const curNo = slot ? slot.dayNo : (typeof lifePhaseCurrentDayNo === 'function' ? lifePhaseCurrentDayNo(p) : 1);
  const phaseName = (typeof lifeTrainPhaseLabel === 'function') ? lifeTrainPhaseLabel(p) : lifePhaseTitle(p);
  const badge = p.status === 'active' ? '进行中' : (p.status === 'draft' ? '草稿' : (p.status === 'completed' ? '完成' : '停在这里'));

  h += '<div class="lg-pp-hero">';
  h += '<div class="lg-pp-hero-top">'
    + '<div class="lg-pp-hero-day">' + (curNo < 10 ? '0' : '') + curNo + '<small>/ ' + total + '</small></div>'
    + '<div class="lg-pp-hero-side"><b>' + pct + '%</b>已打 ' + doneAll + ' ' + (isWeekly ? '次' : '天') + '<br>' + escapeHtml(restNote) + '</div>'
    + '</div>';
  h += '<div class="lg-cplan-bar lg-pp-bar"><i style="width:' + pct + '%"></i></div>';
  h += '<div class="lg-pp-phrow"><span>' + escapeHtml(phaseName) + ' · ' + escapeHtml(badge) + '</span>'
    + (p.status === 'active' ? ('<button class="lg-cplan-link" data-act="lifePhasePageEdit">编辑 ›</button>') : '') + '</div>';
  const nxt = (p.status === 'active') ? _phpNextLine(p, today) : '';
  if (nxt) h += '<div class="lg-pp-next">' + escapeHtml(nxt) + '</div>';
  h += '</div>';

  if (_phPage.manage) {
    const opts = [];
    opts.push(['lifePhasePageEdit', '编辑训练内容', '改标题 / 每天的任务']);
    opts.push(['lifePhasePageBatch', '批量管理', '多选删除天数、批量添加']);
    if (p.status === 'active') {
      opts.push(['lifePhasePageNext', '开始下一阶段', '空白 / 复制上一阶段']);
      opts.push(['lifePhasePageEnd', '结束这个阶段', '做完 / 先停在这里']);
      opts.push(['lifePhasePageClear', '清空内容', '只清任务或连打卡一起清']);
    }
    opts.push(['lifePhasePageExport', '导出训练计划 JSON', '复制出来留底或给 AI 看']);
    if (p.status !== 'active') opts.push(['lifePhasePageDelete', '删除这个阶段', '']);
    h += '<div class="lg-pp-manage"><div class="lg-pm-h">训练管理</div>';
    opts.forEach(function (it) {
      h += '<button class="lg-pp-mopt' + (it[0] === 'lifePhasePageDelete' ? ' danger' : '') + '" data-act="' + it[0] + '">'
        + '<span class="lg-pp-mopt-t">' + escapeHtml(it[1]) + '</span>'
        + (it[2] ? '<span class="lg-pp-mopt-d">' + escapeHtml(it[2]) + '</span>' : '')
        + '<span class="lg-pp-mopt-x">›</span></button>';
    });
    h += '</div>';
  }

  h += '<div class="lg-pp-listhead"><h5>全程 ' + total + ' ' + (isWeekly ? '项' : '天') + '</h5>'
    + '<button class="lg-cplan-link" data-act="lifePhasePageManage">' + (_phPage.manage ? '收起管理' : '管理 ›') + '</button></div>';
  if (p.status === 'draft') h += '<div class="lg-pp-note">草稿还没开始：点下面「开始这一阶段」后才会按天推进。</div>';
  if (p.status === 'closed' || p.status === 'completed') h += '<div class="lg-pp-note">这个阶段已经结束，打卡记录保留在进度里。</div>';

  const days = Array.isArray(p.days) ? p.days : [];
  const doneMap = {};
  Object.keys(p.log || {}).forEach(function (k) {
    const e = p.log[k];
    if (e && e.status === 'done' && Number(e.day) > 0) doneMap[Number(e.day)] = true;
  });
  h += '<div class="lg-pp-days">';
  for (let i = 0; i < days.length; i++) {
    const isToday = !!(slot && Number(slot.dayNo) === i + 1);
    h += _phpDayRow(p, i, days[i], {
      today: isToday,
      done: !!(p.status === 'active' ? doneMap[i + 1] : doneMap[i + 1]),
      interactive: isToday && p.status === 'active',
      dateKey: today, dayNo: i + 1
    });
  }
  h += '</div>';

  box.innerHTML = h;
  if (foot) {
    let ff = '<button class="lg-btn" data-act="closeLifePhasePage">返回</button>';
    if (p.status === 'active') {
      if (slot) {
        const entry = (p.log && p.log[today]) ? p.log[today] : null;
        if (entry && entry.status === 'done') ff += '<span class="lg-pp-done">今天已完成</span>';
        else ff += '<button class="lg-btn primary" data-act="lifeTrainCompleteDay" data-args=\''
          + JSON.stringify([g.id, p.id]) + '\'>完成今天</button>';
      }
    } else if (p.status === 'draft') {
      ff += '<button class="lg-btn primary" data-act="lifePhasePageActivate">开始这一阶段</button>';
    } else if (p.status === 'closed') {
      ff += '<button class="lg-btn primary" data-act="lifePhasePageReopen">继续这个阶段</button>';
    } else {
      ff += '<button class="lg-btn primary" data-act="lifePhasePageNext">开始下一阶段</button>';
    }
    foot.innerHTML = ff;
  }
  if (boxEl && keepScroll) boxEl.scrollTop = keepScroll;
}
function lifePhasePageDay(i) {
  if (!_phPage) return;
  const idx = Number(i);
  _phPage.openDay = (Number(_phPage.openDay) === idx) ? -1 : idx;
  renderLifePhasePage();
}
function lifePhasePageManage() {
  if (!_phPage) return;
  _phPage.manage = !_phPage.manage;
  renderLifePhasePage();
}
function lifePhasePageEdit() {
  if (!_phPage) return;
  const p = _phPageCur(_phPage.goalId).cur;
  const id = p ? p.id : null;
  closeLifePhasePage();
  if (id && typeof openLifePhaseEdit === 'function') openLifePhaseEdit(id);
}
function lifePhasePageBatch() {
  if (!_phPage) return;
  const p = _phPageCur(_phPage.goalId).cur;
  const id = p ? p.id : null;
  closeLifePhasePage();
  if (!id || typeof openLifePhaseEdit !== 'function') return;
  openLifePhaseEdit(id);
  if (_phEdit) { _phEdit.selectMode = true; renderLifePhaseEditModal(); }
}
function lifePhasePageNext() {
  if (!_phPage) return;
  const gid = _phPage.goalId;
  closeLifePhasePage();
  if (typeof openLifePhaseModal === 'function') openLifePhaseModal('next', gid, null);
}
function lifePhasePageEnd() {
  if (!_phPage) return;
  const p = _phPageCur(_phPage.goalId).cur;
  const gid = _phPage.goalId;
  const id = p ? p.id : null;
  closeLifePhasePage();
  if (id && typeof openLifePhaseModal === 'function') openLifePhaseModal('end', gid, id);
}
function lifePhasePageClear() {
  if (!_phPage) return;
  const p = _phPageCur(_phPage.goalId).cur;
  const gid = _phPage.goalId;
  const id = p ? p.id : null;
  closeLifePhasePage();
  if (id && typeof openLifePhaseModal === 'function') openLifePhaseModal('clear', gid, id);
}
function lifePhasePageReopen() {
  if (!_phPage) return;
  const p = _phPageCur(_phPage.goalId).cur;
  if (p && typeof lifePhaseReopen === 'function') lifePhaseReopen(p.id);
  renderLifePhasePage();
}
function lifePhasePageActivate() {
  if (!_phPage) return;
  const p = _phPageCur(_phPage.goalId).cur;
  if (p && typeof lifePhaseActivate === 'function') lifePhaseActivate(p.id);
  renderLifePhasePage();
}
function lifePhasePageDelete() {
  if (!_phPage) return;
  const p = _phPageCur(_phPage.goalId).cur;
  if (!p) return;
  closeLifePhasePage();
  if (typeof lifePhaseDelete === 'function') lifePhaseDelete(p.id);
}
function lifePhasePageExport() {
  if (!_phPage) return;
  const doc = (typeof lifePhaseIoMakeDoc === 'function') ? lifePhaseIoMakeDoc(_phPage.goalId, null) : null;
  if (!doc) { showToast('没有可导出的内容'); return; }
  const txt = JSON.stringify(doc, null, 2);
  if (typeof lifePhaseIoCopy === 'function') lifePhaseIoCopy(txt, '训练计划 JSON 已复制');
  else showToast('没有可导出的内容');
}
