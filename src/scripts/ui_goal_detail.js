// @layer: L1
/* ===== 模块: ui_goal_detail.js | 职责: 目标详情 sheet（进度摘要 / 阶段区 / 口径折叠 / 里程碑 / 检查点 / 投入 / 父子 / 危险区）| 分组: ui =====
 * 为什么单独一个文件：卡片只有 3 行，装上 v4 的阶段区之后放不下；详情是「读同一批字段、
 * 调同一批 action」的第二个视图，不新造数据、不复制进度公式（一律 TFGoal.lifeGoalProgress）。
 * 函数索引（TOC）：openLifeGoalDetail/closeLifeGoalDetail/_lgDetailCtx/_lgDetailPhaseLabel/_lgDetailPhaseOutline/lifeGoalDetailPhaseSection/lifeGoalDetailSourceExtra/renderLifeGoalDetail/lifeGoalDetailToggleSrc/lifeGoalDetailIo/lifeGoalDetailSource/lifeGoalDetailToggleMs（+7 更多）
 * ============================================================ */
let _lgDetailId = null;
let _lgDetailUndo = null;
let _lgDetailUndoTimer = null;
let _lgDetailSrcOpen = false;   /* 「怎么算进度」折叠态：模块级保存，重绘不丢 */

const LIFE_DETAIL_SRC_LABEL = { milestone: '里程碑', measure: '数值', habit: '打卡率', plan: '训练进度', manual: '手动' };

function openLifeGoalDetail(id) {
  const g = lifeGoalById(id);
  if (!g) return;
  _lgDetailId = g.id;
  renderLifeGoalDetail();
  showModal('lifeGoalDetailModal');
}
function closeLifeGoalDetail() {
  closeModal('lifeGoalDetailModal');
  _lgDetailId = null;
  const b = document.getElementById('lgDetailBody');
  if (b) b.innerHTML = '';
  const f = document.getElementById('lgDetailFoot');
  if (f) f.innerHTML = '';
}
/* 详情读进度的 ctx：与 renderLifeGoals 给卡片的那份同源（含 phases） */
function _lgDetailCtx() {
  return {
    today: getTodayStr(),
    habits: appData.habits || [],
    habitLogs: appData.habitLogs || {},
    phases: (typeof lifePhasesAll === 'function') ? lifePhasesAll() : ((appData.lifePhases) || [])
  };
}

/* 阶段展示名：与卡片同一个函数，避免「阶段 2 · 阶段 2」 */
function _lgDetailPhaseLabel(p) {
  if (typeof lifeTrainPhaseLabel === 'function') return lifeTrainPhaseLabel(p);
  return lifePhaseTitle(p);
}

/* 阶段内容只读预览：不改数据、不弹编辑，普通用户也能看到每天有什么 */
function _lgDetailPhaseOutline(p) {
  if (!p || typeof p !== 'object') return '';
  const days = Array.isArray(p.days) ? p.days : [];
  let items = 0;
  days.forEach(function (d) { items += (d && Array.isArray(d.tasks)) ? d.tasks.length : 0; });
  let h = '<details class="lg-ph-view"><summary>查看训练内容（' + days.length + ' 天 · ' + items + ' 项）</summary><div class="lg-ph-vlist">';
  if (!days.length) h += '<div class="lg-ph-vt">还没排内容，进「编辑」补几天</div>';
  days.forEach(function (d, i) {
    const tks = (d && Array.isArray(d.tasks)) ? d.tasks : [];
    h += '<div class="lg-ph-vday"><div class="lg-ph-vh">第 ' + (i + 1) + ' 天'
      + ((d && d.title) ? (' · ' + escapeHtml(d.title)) : '') + '</div>';
    if (!tks.length) h += '<div class="lg-ph-vt">（还没有任务）</div>';
    else tks.forEach(function (t) {
      const ty = String((t && t.type) || 'text');
      const tl = (t && t.title) ? String(t.title) : ((typeof lifeTrainTypeLabel === 'function') ? lifeTrainTypeLabel(ty) : '任务');
      h += '<div class="lg-ph-vt">'
        + escapeHtml((typeof lifeTrainTypeLabel === 'function') ? lifeTrainTypeLabel(ty) : '') + ' · ' + escapeHtml(tl)
        + (((t && t.required === false)) ? '（可选）' : '') + '</div>';
    });
    h += '</div>';
  });
  h += '</div></details>';
  return h;
}

function lifeGoalDetailPhaseSection(g, sums) {
  const list = (typeof lifePhasesOf === 'function') ? lifePhasesOf(g.id)
    : ((typeof lifePhaseOfGoal === 'function') ? lifePhaseOfGoal(g.id) : []);
  const av = list.filter(function (p) { return p && p.status === 'active'; })[0] || null;
  const draft = list.filter(function (p) { return p && p.status === 'draft'; })[0] || null;
  const today = getTodayStr();
  let h = '<div class="lg-dt-sec">';
  h += '<div class="lg-dt-sech">训练阶段</div>';

  /* 0 阶段：只给一个空状态卡（不再叠「还没可算的进度 / 草稿不进分母 / 没有阶段」三段空话） */
  if (!list.length) {
    h += '<div class="lg-empty-card">'
      + '<div class="lg-empty-t">还没有训练阶段</div>'
      + '<div class="lg-empty-d">按天或按周排一套内容，开始后按打卡算进度</div>'
      + '<div class="lg-dt-acts"><button class="lg-btn primary" data-act="openLifePhaseModal" data-args=\''
      + JSON.stringify(['next', g.id, null]) + '\'>＋ 开始第一阶段</button></div>'
      + '</div></div>';
    return h;
  }

  if (av) {
    const total = Math.max(1, Number(av.totalDays) || 1);
    const cur = (typeof lifePhaseCurrentDayNo === 'function') ? Math.min(total, lifePhaseCurrentDayNo(av)) : 1;
    const done = (typeof lifePhaseDoneDays === 'function') ? lifePhaseDoneDays(av) : 0;
    let meta = '';
    if (av.mode === 'weekly') {
      const wd = Array.isArray(av.weekdays) ? av.weekdays.length : 0;
      const wk = (typeof lifeTrainWeekDone === 'function') ? lifeTrainWeekDone(av, today) : 0;
      meta = '每周 ' + wd + ' 次 · 本周 ' + wk + ' 次 · 已打卡 ' + done + ' 次';
    } else {
      meta = '第 ' + cur + '/' + total + ' 天 · 已打卡 ' + done + ' 天';
    }
    h += '<div class="lg-ph-card">';
    h += '<div class="lg-ph-cardh"><span class="lg-ph-name">' + escapeHtml(_lgDetailPhaseLabel(av)) + '</span>'
      + '<span class="lg-ph-badge">进行中</span></div>';
    h += '<div class="lg-ph-meta">' + escapeHtml(meta) + '</div>';
    h += _lgDetailPhaseOutline(av);
    h += '<div class="lg-dt-acts">';
    h += '<button class="lg-btn" data-act="openLifePhaseEdit" data-args=\'' + JSON.stringify([av.id]) + '\'>编辑</button>';
    h += '<button class="lg-btn" data-act="openLifePhaseModal" data-args=\'' + JSON.stringify(['clear', g.id, av.id]) + '\'>清空</button>';
    h += '<button class="lg-btn" data-act="openLifePhaseModal" data-args=\'' + JSON.stringify(['end', g.id, av.id]) + '\'>结束</button>';
    if (!draft) h += '<button class="lg-btn primary" data-act="openLifePhaseModal" data-args=\'' + JSON.stringify(['next', g.id, null]) + '\'>＋ 下一阶段</button>';
    h += '</div></div>';
  } else {
    const last = draft || list[list.length - 1];
    const isDraft = !!(last && last.status === 'draft');
    let badge = '草稿';
    if (!isDraft) badge = last && last.status === 'completed' ? '完成' : '停在这里';
    h += '<div class="lg-ph-card off">';
    h += '<div class="lg-ph-cardh"><span class="lg-ph-name">' + escapeHtml(_lgDetailPhaseLabel(last)) + '</span>'
      + '<span class="lg-ph-badge">' + escapeHtml(badge) + '</span></div>';
    if (isDraft) h += '<div class="lg-ph-meta">草稿不计入进度：开始之后才会算进百分比</div>';
    h += _lgDetailPhaseOutline(last);
    h += '<div class="lg-dt-acts">';
    if (isDraft) {
      h += '<button class="lg-btn primary" data-act="lifePhaseActivate" data-args=\'' + JSON.stringify([last.id]) + '\'>开始这一阶段</button>';
    } else if (last && last.status === 'closed') {
      h += '<button class="lg-btn" data-act="lifePhaseReopen" data-args=\'' + JSON.stringify([last.id]) + '\'>继续这个阶段</button>';
    }
    h += '<button class="lg-btn" data-act="openLifePhaseEdit" data-args=\'' + JSON.stringify([last.id]) + '\'>编辑</button>';
    if (!draft) h += '<button class="lg-btn primary" data-act="openLifePhaseModal" data-args=\'' + JSON.stringify(['next', g.id, null]) + '\'>＋ 下一阶段</button>';
    h += '</div></div>';
  }

  /* 每个阶段对进度的贡献（总和已写进进度摘要，这里只列分段，不再重复一句「累计 …」） */
  if (sums && sums.plannedDays) {
    (sums.detail || []).forEach(function (row) {
      const ph = list.filter(function (p) { return p && idEq(p.id, row.id); })[0];
      h += '<div class="lg-ph-sumrow">'
        + '<span class="lg-ph-sumt">' + escapeHtml(ph ? _lgDetailPhaseLabel(ph) : ('阶段 ' + row.no)) + '</span>'
        + '<span class="lg-ph-sumn">' + row.done + '/' + row.planned + '</span></div>';
    });
  }
  const hist = (typeof lifePhaseHistoryHtml === 'function') ? lifePhaseHistoryHtml(g.id) : '';
  h += hist;
  h += '</div>';
  return h;
}

/* 五种口径各自的补充说明 / 快捷编辑（都在折叠区里，首屏不铺控件） */
function lifeGoalDetailSourceExtra(g) {
  const src = String(g.progressSource || 'milestone');
  if (src === 'manual') {
    return '<div class="lg-help">手动口径：在「编辑」里拖滑块改百分比。</div>';
  }
  if (src === 'habit') {
    return '<div class="lg-help">按关联习惯的打卡率折算，细节在「编辑目标」里。</div>';
  }
  if (src === 'plan') {
    return '<div class="lg-help">进度 = 已打卡天数 ÷ 计划天数；草稿阶段不计入。</div>';
  }
  if (src === 'measure') {
    const items = (g.measure && g.measure.items) || [];
    if (!items.length) return '<div class="lg-help">还没有指标：在「编辑」里加上起止值和当前值。</div>';
    let h = '';
    items.forEach(function (m) {
      h += '<div class="lg-dt-row"><span>' + escapeHtml(m.name || '指标') + '</span><span>'
        + (m.current === null || m.current === undefined ? '—' : m.current) + ' → '
        + (m.to === null || m.to === undefined ? '—' : m.to) + '</span></div>';
    });
    return h;
  }
  return '';
}

function renderLifeGoalDetail() {
  const box = document.getElementById('lgDetailBody');
  if (!box || !_lgDetailId) return;
  const g = lifeGoalById(_lgDetailId);
  if (!g) { closeLifeGoalDetail(); return; }
  const boxEl = document.getElementById('lifeGoalDetailBox');
  const keepScroll = boxEl ? boxEl.scrollTop : 0;
  const titleEl = document.getElementById('lgDetailTitle');
  const foot = document.getElementById('lgDetailFoot');
  const TF = window.TFGoal;
  const ctx = _lgDetailCtx();
  const prog = TF ? TF.lifeGoalProgress(g, ctx) : { pct: null, measured: false };
  const timePct = TF ? TF.lifeGoalTimePct(g, ctx) : null;
  const sums = (g.progressSource === 'plan' && typeof lifePhasePlanSums === 'function')
    ? lifePhasePlanSums(g, ctx.phases, { today: ctx.today }) : null;
  const areas = appData.lifeAreas || [];
  const area = areas.filter(function (a) { return a.id === g.areaId; })[0];
  const isSomeday = (g.horizon || 'year') === 'someday';
  const isPlan = g.progressSource === 'plan';
  const hasPct = prog.measured && prog.pct !== null && prog.pct !== undefined;
  if (titleEl) titleEl.textContent = String(g.title || '目标');

  const dates = (g.startDate ? String(g.startDate).slice(0, 10) : '没定开始')
    + ' 到 ' + (g.targetDate ? String(g.targetDate).slice(0, 10)
      : (isSomeday ? '没有截止' : '没定截止'));

  let h = '';
  /* ① 元信息一行：领域 · 周期 · 状态 */
  h += '<div class="lg-dt-meta">';
  h += '<span>' + escapeHtml((area ? ((area.emoji ? area.emoji + ' ' : '') + (area.name || '')) : '未分类')) + '</span>';
  h += '<span>' + escapeHtml(g.horizon === 'month' ? '月度' : (isSomeday ? '愿望' : '年度')) + '</span>';
  h += '<span>' + escapeHtml(g.status === 'achieved' ? '已达成' : (g.status === 'dropped' ? '已放下' : (g.status === 'paused' ? '暂停' : '在做'))) + '</span>';
  h += '</div>';

  /* ② 进度摘要：百分比 / 进度条 / 时间进度 / 一行辅助量 / 起止日期 */
  if (!isSomeday) {
    h += '<div class="lg-dt-prog">';
    if (hasPct) {
      h += '<div class="lg-dt-sum">';
      h += '<div class="lg-nums"><span class="lg-pct">' + prog.pct + '%</span>';
      if (timePct !== null && timePct !== undefined) {
        h += '<span class="lg-time">时间过了 ' + Math.round(timePct) + '%</span>';
      }
      h += '</div>';
      h += '<div class="lg-track"><div class="lg-fill" style="width:' + prog.pct + '%"></div>';
      if (timePct !== null && timePct !== undefined && timePct >= 1) {
        h += '<div class="lg-now" style="left:' + timePct.toFixed(1) + '%"></div>';
      }
      h += '</div>';
      if (isPlan && prog.doneDays !== undefined) {
        h += '<div class="lg-dt-line">累计 ' + prog.doneDays + '/' + prog.plannedDays + ' 天</div>';
      } else if (prog.source === 'habit' && prog.needTotal) {
        h += '<div class="lg-dt-line">已打 ' + (prog.doneAll === null || prog.doneAll === undefined ? '—' : prog.doneAll)
          + ' / ' + prog.needTotal + ' 次</div>';
      } else if (prog.filled !== undefined && prog.total !== undefined) {
        h += '<div class="lg-dt-line">基于 ' + prog.filled + '/' + prog.total + ' 项</div>';
      } else if (g.progressSource === 'manual') {
        h += '<div class="lg-dt-line">自己估的进度：' + (Number(g.manualPct) || 0) + '%</div>';
      }
      h += '</div>';
    } else {
      h += '<div class="lg-dt-sum"><div class="lg-unmeasured">'
        + (isPlan ? '还没开始训练' : '还没有可算的进度') + '</div></div>';
    }
    h += '<div class="lg-dt-line lg-dt-line--dim">' + escapeHtml(dates) + '</div>';
    h += '</div>';

    /* ③ 阶段区紧跟进度摘要（Demo 的顺序：进度 → 阶段 → 为什么 → 里程碑 → …） */
    h += lifeGoalDetailPhaseSection(g, sums);
  }

  /* ④ 为什么做 */
  if (g.why) {
    h += '<div class="lg-dt-sec"><div class="lg-dt-sech">为什么做</div>'
      + '<div class="lg-why">' + escapeHtml(g.why) + '</div></div>';
  }

  /* ⑤ 进度口径：默认只一行，点开才给五格分段 */
  if (!isSomeday) {
    const src = String(g.progressSource || 'milestone');
    const label = LIFE_DETAIL_SRC_LABEL[src] || '里程碑';
    h += '<div class="lg-dt-sec">';
    h += '<button class="lg-dt-srcbtn" data-act="lifeGoalDetailToggleSrc" aria-expanded="' + (_lgDetailSrcOpen ? 'true' : 'false') + '">'
      + '<span>怎么算进度 · 当前：' + escapeHtml(label) + '</span>'
      + '<span class="lg-dt-care">' + (_lgDetailSrcOpen ? '收起' : '展开') + '</span></button>';
    if (_lgDetailSrcOpen) {
      h += '<div class="lg-seg-group lg-seg-group--wrap">';
      [['milestone', '里程碑'], ['measure', '数值'], ['habit', '习惯'], ['plan', '训练'], ['manual', '手动']].forEach(function (it) {
        const on = src === it[0];
        h += '<button class="lg-seg-item' + (on ? ' on' : '') + '" data-act="lifeGoalDetailSource" data-args=\''
          + JSON.stringify([g.id, it[0]]) + '\'>' + escapeHtml(it[1]) + '</button>';
      });
      h += '</div>';
      h += lifeGoalDetailSourceExtra(g);
    }
    h += '</div>';
  }

  /* ⑥ 里程碑：任何口径都能看/加（非里程碑口径时只记着，不计入进度） */
  if (!isSomeday) {
    const byMs = (g.progressSource || 'milestone') === 'milestone';
    const ms = (g.milestones || []).filter(function (m) { return m && typeof m === 'object'; });
    h += '<div class="lg-dt-sec">';
    h += '<div class="lg-dt-sech">里程碑'
      + '<span class="lg-dt-sechn">' + (byMs ? '进度按勾了几条算' : '只记着，不计入进度') + '</span></div>';
    if (ms.length) {
      h += '<div class="lg-ms">';
      ms.forEach(function (m) {
        h += '<div class="lg-ms-row' + (m.done ? ' done' : '') + '">'
          + '<button class="lg-ms-row-hit" data-act="lifeGoalDetailToggleMs" data-args=\''
          + JSON.stringify([g.id, m.id || '']) + '\'>'
          + '<span class="lg-tick' + (m.done ? ' on' : '') + '"></span>'
          + '<span class="lg-ms-t">' + escapeHtml(m.text || '') + '</span></button>'
          + '<button class="lg-x" data-act="lifeGoalDetailDelMs" data-args=\''
          + JSON.stringify([g.id, m.id || '']) + '\' aria-label="删除这条里程碑">×</button></div>';
      });
      h += '</div>';
    }
    h += '<div class="lg-ms-add">'
      + '<input class="lg-ms-in" id="lgDetailMsNew" maxlength="40" placeholder="加一条里程碑"'
      + ' data-keys="Enter" data-keydown="lifeGoalDetailAddMs" data-keydown-args=\'' + JSON.stringify([g.id, '@value']) + '\'>'
      + '<button class="lg-ms-ok" data-act="lifeGoalDetailAddMs" data-args=\'' + JSON.stringify([g.id]) + '\'>加上</button>'
      + '</div></div>';
  }

  /* ⑦ 检查点（既有实现，ui_lifecycle 的 lifeGoalCheckpointHtml） */
  if (typeof lifeGoalCheckpointHtml === 'function' && !isSomeday) {
    try { h += lifeGoalCheckpointHtml(g); } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_detail:cp'); }
  }

  /* ⑧ 投入（🍅 数，不计入进度） */
  const pomos = (typeof lifeGoalPomoCount === 'function') ? lifeGoalPomoCount(g.id) : 0;
  const todosN = (typeof lifeGoalTodoCount === 'function') ? lifeGoalTodoCount(g.id) : 0;
  h += '<div class="lg-dt-sec"><div class="lg-dt-sech">投入</div>'
    + '<div class="lg-dt-row"><span>' + pomos + '🍅</span><span>关联 ' + todosN + ' 个任务</span></div>'
    + '<div class="lg-help">投入不计入进度：番茄是花了多少时间，进度是走到了哪。</div></div>';

  /* ⑨ 父子（只读） */
  const parent = g.parentId ? lifeGoalById(g.parentId) : null;
  const kids = (typeof lifeGoalChildren === 'function') ? lifeGoalChildren(g.id) : [];
  if (parent || kids.length) {
    h += '<div class="lg-dt-sec"><div class="lg-dt-sech">目标关系</div>';
    if (parent) h += '<div class="lg-dt-row"><span>上级</span><span>' + escapeHtml(parent.title || '') + '</span></div>';
    kids.forEach(function (k) {
      h += '<div class="lg-dt-row"><span>子目标</span><span>' + escapeHtml(k.title || '') + '</span></div>';
    });
    h += '<div class="lg-help">子目标不计入上级进度。</div></div>';
  }

  /* ⑩ 导入 / 导出训练计划（面板入口：点开前先关掉详情，两个 sheet 叠着会抢焦点） */
  h += '<div class="lg-dt-sec"><div class="lg-dt-acts">'
    + '<button class="lg-btn" data-act="lifeGoalDetailIo" data-args=\'' + JSON.stringify([g.id]) + '\'>导入 / 导出训练计划</button>'
    + '</div></div>';

  /* ⑪ 危险区：放下 / 转期 / 再来一次 / 删除（只有删除用危险色） */
  h += '<div class="lg-dt-danger">';
  if (g.status !== 'dropped') {
    h += '<button class="lg-btn" data-act="lifeGoalDetailSettle" data-args=\'' + JSON.stringify([g.id, 'dropped']) + '\'>放下</button>';
  }
  if (g.status !== 'active') {
    h += '<button class="lg-btn" data-act="lifeGoalDetailSettle" data-args=\'' + JSON.stringify([g.id, 'active']) + '\'>回到在做</button>';
  }
  if (typeof rollLifeGoal === 'function' && lifeGoalIsPast(g)) {
    h += '<button class="lg-btn" data-act="lifeGoalDetailRoll" data-args=\'' + JSON.stringify([g.id]) + '\'>转到这个周期</button>';
  }
  if (g.status === 'achieved' && typeof lifeGoalRepeat === 'function') {
    h += '<button class="lg-btn" data-act="lifeGoalDetailRepeat" data-args=\'' + JSON.stringify([g.id]) + '\'>再来一次</button>';
  }
  h += '<button class="lg-btn danger" data-act="lifeGoalDetailDelete" data-args=\'' + JSON.stringify([g.id]) + '\'>删除目标</button>';
  h += '</div>';

  box.innerHTML = h;
  if (foot) {
    foot.innerHTML = '<button class="lg-btn" data-act="closeLifeGoalDetail">关闭</button>'
      + '<button class="lg-btn primary" data-act="lifeGoalEditFromDetail" data-args=\'' + JSON.stringify([g.id]) + '\'>编辑</button>';
  }
  if (boxEl && keepScroll) boxEl.scrollTop = keepScroll;
}

/* 折叠/展开「怎么算进度」 */
function lifeGoalDetailToggleSrc() {
  _lgDetailSrcOpen = !_lgDetailSrcOpen;
  renderLifeGoalDetail();
}

/* 详情 → 训练计划导入导出：先关详情再开面板 */
function lifeGoalDetailIo(goalId) {
  closeLifeGoalDetail();
  if (typeof openLifePhaseIo === 'function') openLifePhaseIo(goalId);
}

/* 分段控件切口径（写 progressSource；不自动改别的字段） */
function lifeGoalDetailSource(goalId, key) {
  const g = lifeGoalById(goalId);
  if (!g) return;
  const next = String(key || 'milestone');
  if (['milestone', 'measure', 'habit', 'plan', 'manual'].indexOf(next) < 0) return;
  if (String(g.progressSource || 'milestone') === next) return;
  g.progressSource = next;
  g.updatedAt = Date.now();
  touchRecord(g);
  saveData();
  renderLifeGoalDetail();
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  showToast('进度口径改成「' + (next === 'plan' ? '训练' : next === 'measure' ? '数值' : next === 'habit' ? '习惯' : next === 'manual' ? '手动' : '里程碑') + '」');
}

function lifeGoalDetailToggleMs(goalId, msId) {
  if (typeof toggleLifeGoalMs === 'function') toggleLifeGoalMs(goalId, msId);
  renderLifeGoalDetail();
}
function lifeGoalDetailAddMs(goalId, text) {
  const g = lifeGoalById(goalId);
  if (!g) return;
  const inp = document.getElementById('lgDetailMsNew');
  const t = String(text != null ? text : (inp ? inp.value : '')).trim();
  if (!t) return;
  if (!Array.isArray(g.milestones)) g.milestones = [];
  g.milestones.push({ id: 'ms_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: t, done: false });
  g.updatedAt = Date.now();
  touchRecord(g);
  saveData();
  renderLifeGoalDetail();
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
}
function lifeGoalDetailDelMs(goalId, msId) {
  const g = lifeGoalById(goalId);
  if (!g || !Array.isArray(g.milestones)) return;
  const i = g.milestones.findIndex(function (m) { return m && idEq(m.id, msId); });
  if (i < 0) return;
  const removed = g.milestones.splice(i, 1)[0];
  g.updatedAt = Date.now();
  touchRecord(g);
  saveData();
  renderLifeGoalDetail();
  if (typeof renderLifeGoals === 'function') renderLifeGoals();
  if (_lgDetailUndoTimer) { clearTimeout(_lgDetailUndoTimer); _lgDetailUndoTimer = null; }
  _lgDetailUndo = { goalId: g.id, ms: removed, idx: i };
  showToast('里程碑已删除 · 点此撤销', false, function () {
    const u = _lgDetailUndo;
    if (!u) { showToast('已经删掉了'); return; }
    if (_lgDetailUndoTimer) { clearTimeout(_lgDetailUndoTimer); _lgDetailUndoTimer = null; }
    _lgDetailUndo = null;
    const x = lifeGoalById(u.goalId);
    if (!x) return;
    if (!Array.isArray(x.milestones)) x.milestones = [];
    x.milestones.splice(Math.min(u.idx, x.milestones.length), 0, u.ms);
    x.updatedAt = Date.now();
    touchRecord(x);
    saveData();
    renderLifeGoalDetail();
    if (typeof renderLifeGoals === 'function') renderLifeGoals();
    showToast('已撤销');
  });
  _lgDetailUndoTimer = setTimeout(function () { _lgDetailUndo = null; _lgDetailUndoTimer = null; }, LIFE_UNDO_MS);
}

/* 危险区动作：走既有 settleLifeGoal / rollLifeGoal / lifeGoalRepeat / deleteLifeGoal */
function lifeGoalDetailSettle(goalId, status) {
  if (typeof settleLifeGoal !== 'function') return;
  settleLifeGoal(goalId, String(status || 'active'));
  renderLifeGoalDetail();
}
function lifeGoalDetailRoll(goalId) {
  if (typeof rollLifeGoal !== 'function') return;
  rollLifeGoal(goalId);
  renderLifeGoalDetail();
}
function lifeGoalDetailRepeat(goalId) {
  if (typeof lifeGoalRepeat !== 'function') return;
  lifeGoalRepeat(goalId);
  closeLifeGoalDetail();
}
function lifeGoalDetailDelete(goalId) {
  if (typeof deleteLifeGoal !== 'function') return;
  closeLifeGoalDetail();
  deleteLifeGoal(goalId);
}
/* 从详情跳编辑：先把 sheet 关掉再开编辑弹窗（同屏两个 sheet 会盖住焦点陷阱） */
function lifeGoalEditFromDetail(goalId) {
  closeLifeGoalDetail();
  if (typeof openLifeGoalModal === 'function') openLifeGoalModal(goalId);
}
