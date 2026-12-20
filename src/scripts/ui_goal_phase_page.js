// @layer: L1
/* ===== 模块: ui_goal_phase_page.js | 职责: 训练页（方案 A：一层到底，天列表铺开，管理收进 ⋯）| 分组: ui =====
 * 从目标卡「全程 N 天 ›」或「⋯」进来：阶段概览 + 每天做什么（点某天原地展开），
 * 不再「详情 → 训练弹层 → 日详情」套三层。进度/派生量全走 goal_phases 的纯函数。
 * 支持查看任意阶段（阶段切换条）、继续停下的阶段、复训已完成阶段；失败/停下的阶段给处理入口。
 * 函数索引（TOC）：_phPageCur/_phPageShown/_phPageFocus/openLifePhasePage/closeLifePhasePage/_phpNextLine/_phpDayRow/_phpStatusText/renderLifePhasePage/lifePhasePageDay/lifePhasePageSelect/lifePhasePageManage（+11 更多）
 * ============================================================ */
let _phPage = null;

function _phPageCur(goalId) {
  const list = (typeof lifePhaseOfGoal === 'function') ? lifePhaseOfGoal(goalId) : [];
  const active = list.filter(function (p) { return p && p.status === 'active'; })[0] || null;
  const draft = list.filter(function (p) { return p && p.status === 'draft'; })[0] || null;
  return { list: list, active: active, draft: draft, cur: active || draft || list[list.length - 1] || null };
}
/* 当前页面上显示的是哪一个阶段：优先 viewId，找不到回落到 cur */
function _phPageShown() {
  if (!_phPage) return null;
  const box = _phPageCur(_phPage.goalId);
  if (_phPage.viewId) {
    const hit = box.list.filter(function (x) { return x && idEq(x.id, _phPage.viewId); })[0];
    if (hit) return hit;
  }
  return box.cur;
}
function _phPageFocus(p) {
  if (!_phPage) return;
  _phPage.viewId = p ? p.id : null;
  const today = lifePhaseToday();
  const slot = (p && p.status === 'active' && typeof lifeTrainDayOf === 'function') ? lifeTrainDayOf(p, today) : null;
  _phPage.openDay = slot ? Math.max(0, (Number(slot.dayNo) || 1) - 1) : 0;
}
function openLifePhasePage(goalId, manage, viewId) {
  const g = lifeGoalById(goalId);
  if (!g) return;
  const box = _phPageCur(goalId);
  let target = box.cur;
  if (viewId) {
    const hit = box.list.filter(function (x) { return x && idEq(x.id, viewId); })[0];
    if (hit) target = hit;
  }
  _phPage = { goalId: g.id, viewId: target ? target.id : null, openDay: 0, manage: !!manage };
  _phPageFocus(target);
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
function _phpStatusText(p) {
  if (!p) return '';
  if (p.status === 'active') return '进行中';
  if (p.status === 'draft') return '草稿';
  if (p.status === 'completed') return '完成';
  if (p.status === 'closed' && p.closedReason === 'failed') return '停了';
  return '停在这里';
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
  const p = _phPageShown();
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
  const isActive = p.status === 'active';
  const isFailed = p.status === 'closed' && p.closedReason === 'failed';
  const goalOpen = (g.status || 'active') === 'active';
  const another = cur.active && !idEq(cur.active.id, p.id) ? cur.active : null;
  const total = Math.max(1, Number(p.totalDays) || (Array.isArray(p.days) ? p.days.length : 1));
  const doneAll = (typeof lifePhaseDoneDays === 'function') ? lifePhaseDoneDays(p) : 0;
  const sums = (typeof lifePhasePlanSums === 'function') ? lifePhasePlanSums(g, lifePhasesAll(), { today: today }) : null;
  const cumDone = (sums && sums.doneDays !== undefined) ? sums.doneDays : doneAll;
  const cumPlan = (sums && sums.plannedDays !== undefined) ? sums.plannedDays : total;
  const pct = cumPlan > 0 ? Math.round((cumDone / cumPlan) * 100) : 0;
  const restQuota = Math.max(0, Math.round(Number(p.graceDays) || 0));
  const restUsed = (typeof lifePhaseRestDays === 'function') ? lifePhaseRestDays(p) : 0;
  const isFree = (typeof lifePhasePace === 'function') && lifePhasePace(p) === 'free';
  const restNote = isWeekly
    ? ('每周 ' + (Array.isArray(p.weekdays) ? p.weekdays.length : 0) + ' 次')
    : (isFree ? '不限时（无挑战周期）' : (restQuota ? ('已休 ' + restUsed + '/' + restQuota + ' 天') : '每天都练'));
  const slot = isActive ? ((typeof lifeTrainDayOf === 'function') ? lifeTrainDayOf(p, today) : null) : null;
  const curNo = slot ? slot.dayNo : (typeof lifePhaseCurrentDayNo === 'function' ? lifePhaseCurrentDayNo(p) : 1);
  const phaseName = (typeof lifeTrainPhaseLabel === 'function') ? lifeTrainPhaseLabel(p) : lifePhaseTitle(p);
  const badge = _phpStatusText(p);

  h += '<div class="lg-pp-hero">';
  h += '<div class="lg-pp-hero-top">'
    + '<div class="lg-pp-hero-day">' + (curNo < 10 ? '0' : '') + curNo + '<small>/ ' + total + '</small></div>'
    + '<div class="lg-pp-hero-side"><b>' + pct + '%</b>已打 ' + doneAll + ' ' + (isWeekly ? '次' : '天') + '<br>' + escapeHtml(restNote) + '</div>'
    + '</div>';
  h += '<div class="lg-cplan-bar lg-pp-bar"><i style="width:' + pct + '%"></i></div>';
  h += '<div class="lg-pp-phrow"><span>' + escapeHtml(phaseName) + ' · ' + escapeHtml(badge) + '</span>'
    + (isActive && goalOpen ? ('<button class="lg-cplan-link" data-act="lifePhasePageEdit">编辑 ›</button>') : '') + '</div>';
  /* 押金可见性：押过金的阶段显示「已押 100🪙 / 已返 / 已退」，并就近给金币明细入口 */
  const depTag = (typeof lifePhaseDepositTagHtml === 'function') ? lifePhaseDepositTagHtml(p) : '';
  if (depTag) h += '<div class="lg-pp-dep">' + depTag
    + '<button class="lg-cplan-link" data-act="openCoinLedger">📒 金币明细</button></div>';
  const nxt = isActive ? _phpNextLine(p, today) : '';
  if (nxt) h += '<div class="lg-pp-next">' + escapeHtml(nxt) + '</div>';
  h += '</div>';

  /* 阶段切换条：所有阶段都在，点一下就看那个阶段，不封存、能回去 */
  if (cur.list.length > 1) {
    h += '<div class="lg-pp-phases">';
    cur.list.forEach(function (x) {
      if (!x) return;
      const on = idEq(x.id, p.id);
      h += '<button class="lg-pp-phchip' + (on ? ' on' : '') + (x.status === 'active' ? ' live' : '')
        + '" data-act="lifePhasePageSelect" data-args=\'' + JSON.stringify([x.id]) + '\''
        + ' aria-pressed="' + (on ? 'true' : 'false') + '">'
        + '<span class="lg-pp-phno">阶段 ' + (Number(x.no) || 1) + '</span>'
        + '<span class="lg-pp-phst">' + escapeHtml(_phpStatusText(x)) + '</span></button>';
    });
    h += '</div>';
  }
  if (another && goalOpen) {
    h += '<div class="lg-pp-switchnote">现在在练的是「' + escapeHtml(lifePhaseTitle(another))
      + '」。把下面这个阶段切过来时，会先把当前阶段暂停。</div>';
  }
  if (isFailed && goalOpen) {
    h += '<div class="lg-pp-banner">'
      + '<b>这个阶段停在 ' + escapeHtml(String(p.endedAt || '').slice(0, 10) || '停下的那天') + '：休息额度用完了</b>'
      + '<span>已打的 ' + doneAll + ' 天留在进度里。可以接着练（从第 ' + curNo + ' 天继续），也可以清空打卡从头再来。</span>'
      + '<div class="lg-pp-banner-acts">'
      + '<button class="lg-btn primary" data-act="lifePhasePageSwitch" data-args=\''
      + JSON.stringify([p.id]) + '\'>接着练（保留打卡）</button>'
      + '<button class="lg-btn" data-act="lifePhasePageSwitch" data-args=\''
      + JSON.stringify([p.id, 1]) + '\'>从头重来（清空打卡）</button>'
      + '</div></div>';
  }

  if (_phPage.manage) {
    const opts = [];
    opts.push(['lifePhasePageEdit', '编辑训练内容', '改标题 / 每天的任务']);
    opts.push(['lifePhasePageBatch', '批量管理', '批量添加任务、勾选删除任务']);
    if (goalOpen) opts.push(['lifePhasePageNext', '开始下一阶段', '空白 / 复制上一阶段']);
    if (isActive && goalOpen) opts.push(['lifePhasePageEnd', '结束这个阶段', '做完 / 先停在这里']);
    opts.push(['lifePhasePageClear', '清空内容', '只清任务或连打卡一起清']);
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
  if (p.status === 'completed') h += '<div class="lg-pp-note">这个阶段已完成，共 ' + total + ' 天；打卡记录保留在进度里。可以复训，或开下一阶段。</div>';
  if (p.status === 'closed' && !isFailed) h += '<div class="lg-pp-note">这个阶段先停在这里，已打 ' + doneAll + ' 天保留在进度里；随时可以接着练。</div>';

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
      done: !!doneMap[i + 1],
      interactive: isToday && isActive,
      dateKey: today, dayNo: i + 1
    });
  }
  h += '</div>';

  box.innerHTML = h;
  if (foot) {
    let ff = '<button class="lg-btn" data-act="closeLifePhasePage">返回</button>';
    if (isActive) {
      if (slot) {
        const entry = (p.log && p.log[today]) ? p.log[today] : null;
        if (entry && entry.status === 'done') ff += '<span class="lg-pp-done">今天已完成</span>';
        else ff += '<button class="lg-btn primary" data-act="lifeTrainCompleteDay" data-args=\''
          + JSON.stringify([g.id, p.id]) + '\'>完成今天</button>';
      }
    } else if (p.status === 'draft') {
      ff += '<button class="lg-btn primary" data-act="lifePhasePageActivate">开始这一阶段</button>';
    } else if (goalOpen) {
      const exhausted = (p.status === 'completed')
        || (typeof lifePhaseExhausted === 'function' && lifePhaseExhausted(p));
      if (exhausted) {
        ff += '<button class="lg-btn primary" data-act="lifePhasePageSwitch" data-args=\''
          + JSON.stringify([p.id, 1]) + '\'>复训这个阶段</button>';
      } else if (!isFailed) {
        ff += '<button class="lg-btn primary" data-act="lifePhasePageSwitch" data-args=\''
          + JSON.stringify([p.id]) + '\'>继续这个阶段</button>';
      }
      if (p.status !== 'draft') ff += '<button class="lg-btn" data-act="lifePhasePageNext">开下一阶段</button>';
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
function lifePhasePageSelect(id) {
  if (!_phPage) return;
  const box = _phPageCur(_phPage.goalId);
  const hit = box.list.filter(function (x) { return x && idEq(x.id, id); })[0];
  if (!hit) return;
  _phPage.manage = false;
  _phPageFocus(hit);
  renderLifePhasePage();
}
function lifePhasePageManage() {
  if (!_phPage) return;
  _phPage.manage = !_phPage.manage;
  renderLifePhasePage();
}
function lifePhasePageEdit() {
  if (!_phPage) return;
  const p = _phPageShown();
  const id = p ? p.id : null;
  closeLifePhasePage();
  if (id && typeof openLifePhaseEdit === 'function') openLifePhaseEdit(id);
}
function lifePhasePageBatch() {
  if (!_phPage) return;
  const p = _phPageShown();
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
  const p = _phPageShown();
  const gid = _phPage.goalId;
  const id = p ? p.id : null;
  closeLifePhasePage();
  if (id && typeof openLifePhaseModal === 'function') openLifePhaseModal('end', gid, id);
}
function lifePhasePageClear() {
  if (!_phPage) return;
  const p = _phPageShown();
  const gid = _phPage.goalId;
  const id = p ? p.id : null;
  closeLifePhasePage();
  if (id && typeof openLifePhaseModal === 'function') openLifePhaseModal('clear', gid, id);
}
/* 截图里「继续 / 复训 / 切过来」都走这里：restart 传 1 表示清空打卡重来 */
function lifePhasePageSwitch(phaseId, restart) {
  if (!_phPage) return;
  const p = lifePhaseById(phaseId);
  if (!p) return;
  if (typeof lifePhaseSwitchTo === 'function') lifePhaseSwitchTo(phaseId, { restart: !!restart });
  if (_phPage) {
    _phPageFocus(lifePhaseById(phaseId));
    renderLifePhasePage();
  }
}
function lifePhasePageReopen() {
  const p = _phPageShown();
  if (p && typeof lifePhaseResume === 'function') lifePhaseResume(p.id);
  renderLifePhasePage();
}
function lifePhasePageRestart() {
  const p = _phPageShown();
  if (!p) return;
  lifePhasePageSwitch(p.id, 1);
}
function lifePhasePageActivate() {
  if (!_phPage) return;
  const p = _phPageShown();
  if (!p) return;
  /* 草稿开始会先弹「开始这个阶段」确认 sheet（选押金），先把训练管理页关掉，免得两层叠着 */
  if (p.status === 'draft' && typeof lifePhaseActivate === 'function') {
    if (typeof closeLifePhasePage === 'function') closeLifePhasePage();
    lifePhaseActivate(p.id);
    return;
  }
  if (typeof lifePhaseActivate === 'function') lifePhaseActivate(p.id);
  renderLifePhasePage();
}
function lifePhasePageDelete() {
  if (!_phPage) return;
  const p = _phPageShown();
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
