// @layer: L1
/* ===== 模块: ui_goal_detail.js | 职责: 目标详情 sheet（进度 / 里程碑 / 阶段区 / 检查点 / 投入 / 父子 / 危险区）| 分组: ui =====
 * 为什么单独一个文件：卡片只有 3 行，装上 v4 的阶段区之后放不下；详情是「读同一批字段、
 * 调同一批 action」的第二个视图，不新造数据、不复制进度公式（一律 TFGoal.lifeGoalProgress）。
 * 函数索引（TOC）：openLifeGoalDetail/closeLifeGoalDetail/_lgDetailCtx/lifeGoalDetailPhaseSection/renderLifeGoalDetail/lifeGoalDetailSource/lifeGoalDetailToggleMs/lifeGoalDetailAddMs/lifeGoalDetailDelMs/lifeGoalDetailSettle/lifeGoalDetailRoll/lifeGoalDetailRepeat（+2 更多）
 * ============================================================ */
let _lgDetailId = null;
let _lgDetailUndo = null;
let _lgDetailUndoTimer = null;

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

function lifeGoalDetailPhaseSection(g, sums) {
  const list = (typeof lifePhasesOf === 'function') ? lifePhasesOf(g.id) : [];
  const av = list.filter(function (p) { return p && p.status === 'active'; })[0] || null;
  let h = '<div class="lg-dt-sec">';
  h += '<div class="lg-dt-sech">训练阶段</div>';
  if (!list.length) {
    h += '<div class="lg-help lg-help--pad">还没有训练阶段。阶段可以按天推进（30 天课程）或按周循环（每周一三五）。</div>';
    h += '<div class="lg-dt-acts"><button class="lg-btn primary" data-act="openLifePhaseModal" data-args=\''
      + JSON.stringify(['next', g.id, null]) + '\'>＋ 开始训练</button></div>';
  } else {
    if (av) {
      const no = (Number(av.no) || 1);
      const cur = (typeof lifePhaseCurrentDayNo === 'function') ? lifePhaseCurrentDayNo(av) : 1;
      const total = Math.max(1, Number(av.totalDays) || 1);
      const dayTxt = av.mode === 'weekly'
        ? ('每周 ' + ((av.weekdays || []).map(function (d) { return LIFE_PHASE_WEEK_CN[d] || d; }).join('、')) + ' · 内容 ' + total + ' 套')
        : ('第 ' + Math.min(cur, total) + '/' + total + ' 天');
      const done = (typeof lifePhaseDoneDays === 'function') ? lifePhaseDoneDays(av) : 0;
      h += '<div class="lg-ph-card">';
      h += '<div class="lg-ph-cardh"><span class="lg-ph-name">' + escapeHtml(lifePhaseTitle(av)) + '</span>'
        + '<span class="lg-ph-badge">进行中</span></div>';
      h += '<div class="lg-ph-meta">' + escapeHtml(dayTxt) + ' · 已打 ' + done + ' 天</div>';
      h += '<div class="lg-dt-acts">';
      h += '<button class="lg-btn" data-act="openLifePhaseEdit" data-args=\'' + JSON.stringify([av.id]) + '\'>编辑</button>';
      h += '<button class="lg-btn" data-act="openLifePhaseModal" data-args=\'' + JSON.stringify(['clear', g.id, av.id]) + '\'>清空</button>';
      h += '<button class="lg-btn" data-act="openLifePhaseModal" data-args=\'' + JSON.stringify(['end', g.id, av.id]) + '\'>结束</button>';
      h += '<button class="lg-btn primary" data-act="openLifePhaseModal" data-args=\'' + JSON.stringify(['next', g.id, null]) + '\'>＋ 下一阶段</button>';
      h += '</div></div>';
    } else {
      const last = list[list.length - 1];
      h += '<div class="lg-ph-card off">';
      h += '<div class="lg-ph-cardh"><span class="lg-ph-name">' + escapeHtml(lifePhaseTitle(last)) + '</span>'
        + '<span class="lg-ph-badge">' + escapeHtml(last.status === 'completed' ? '完成' : (last.status === 'draft' ? '草稿' : '停在这里')) + '</span></div>';
      h += '<div class="lg-dt-acts">';
      if (last.status === 'closed') {
        h += '<button class="lg-btn" data-act="lifePhaseReopen" data-args=\'' + JSON.stringify([last.id]) + '\'>继续这个阶段</button>';
      }
      h += '<button class="lg-btn" data-act="openLifePhaseEdit" data-args=\'' + JSON.stringify([last.id]) + '\'>编辑</button>';
      h += '<button class="lg-btn primary" data-act="openLifePhaseModal" data-args=\'' + JSON.stringify(['next', g.id, null]) + '\'>＋ 下一阶段</button>';
      h += '</div></div>';
    }
    if (sums && sums.plannedDays) {
      h += '<div class="lg-ph-sum">' + escapeHtml((typeof lifePhaseProgressText === 'function') ? lifePhaseProgressText(g, list, { today: getTodayStr() }) : '') + '</div>';
      (sums.detail || []).forEach(function (row) {
        const ph = list.filter(function (p) { return p && idEq(p.id, row.id); })[0];
        h += '<div class="lg-ph-sumrow"><span class="lg-ph-sumno">' + (Number(row.no) || 1) + '</span>'
          + '<span class="lg-ph-sumt">' + escapeHtml(ph ? lifePhaseTitle(ph) : ('阶段 ' + row.no)) + '</span>'
          + '<span class="lg-ph-sumn">' + row.done + '/' + row.planned + '</span></div>';
      });
    } else if (g.progressSource === 'plan') {
      h += '<div class="lg-help lg-help--pad">草稿阶段不进分母：开始一个阶段之后这里才有百分比。</div>';
    }
    const hist = (typeof lifePhaseHistoryHtml === 'function') ? lifePhaseHistoryHtml(g.id) : '';
    h += hist;
  }
  h += '</div>';
  return h;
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
  const sums = (g.progressSource === 'plan' && typeof lifePhasePlanSums === 'function')
    ? lifePhasePlanSums(g, ctx.phases, { today: ctx.today }) : null;
  const areas = appData.lifeAreas || [];
  const area = areas.filter(function (a) { return a.id === g.areaId; })[0];
  const isSomeday = (g.horizon || 'year') === 'someday';
  if (titleEl) titleEl.textContent = String(g.title || '目标');

  let h = '';
  /* ① 元信息一行：领域 · 周期 · 状态 */
  h += '<div class="lg-dt-meta">';
  h += '<span>' + escapeHtml((area ? ((area.emoji ? area.emoji + ' ' : '') + (area.name || '')) : '未分类')) + '</span>';
  h += '<span>' + escapeHtml(g.horizon === 'month' ? '月度' : (isSomeday ? '愿望' : '年度')) + '</span>';
  h += '<span>' + escapeHtml(g.status === 'achieved' ? '已达成' : (g.status === 'dropped' ? '已放下' : (g.status === 'paused' ? '暂停' : '在做'))) + '</span>';
  h += '</div>';
  if (g.why) h += '<div class="lg-why">' + escapeHtml(g.why) + '</div>';

  /* ② 进度条 + 算式（训练口径的算式走 lifePhaseProgressText，两处同源） */
  if (!isSomeday) {
    h += '<div class="lg-dt-prog">';
    if (prog.measured && prog.pct !== null) {
      h += '<div class="lg-track"><div class="lg-fill" style="width:' + prog.pct + '%"></div></div>';
      h += '<div class="lg-nums"><span class="lg-pct">' + prog.pct + '%</span>';
      if (g.progressSource === 'plan' && prog.doneDays !== undefined) {
        h += '<span class="lg-time">累计 ' + prog.doneDays + '/' + prog.plannedDays + ' 天</span>';
      }
      h += '</div>';
    } else {
      h += '<div class="lg-unmeasured">还没有可算的进度</div>';
    }
    if (g.progressSource === 'plan' && typeof lifePhaseProgressText === 'function') {
      h += '<div class="lg-ph-formula">' + escapeHtml(lifePhaseProgressText(g, ctx.phases, { today: ctx.today })) + '</div>';
    } else if (typeof g.manualPct === 'number' && g.progressSource === 'manual') {
      h += '<div class="lg-help">自己估的进度：' + (Number(g.manualPct) || 0) + '%</div>';
    }
    h += '</div>';

    /* ③ 进度口径 5 项（改即写） */
    h += '<div class="lg-dt-sec"><div class="lg-dt-sech">进度怎么算</div>';
    h += '<div class="lg-seg-group lg-seg-group--wrap">';
    [['milestone', '里程碑'], ['measure', '数值'], ['habit', '习惯'], ['plan', '训练'], ['manual', '手动']].forEach(function (it) {
      const on = String(g.progressSource || 'milestone') === it[0];
      h += '<button class="lg-seg-item' + (on ? ' on' : '') + '" data-act="lifeGoalDetailSource" data-args=\''
        + JSON.stringify([g.id, it[0]]) + '\'>' + escapeHtml(it[1]) + '</button>';
    });
    h += '</div>';
    if (g.progressSource === 'milestone') {
      const ms = (g.milestones || []).filter(function (m) { return m && typeof m === 'object'; });
      h += '<div class="lg-ms">';
      ms.forEach(function (m) {
        h += '<button class="lg-ms-row' + (m.done ? ' done' : '') + '" data-act="lifeGoalDetailToggleMs" data-args=\''
          + JSON.stringify([g.id, m.id || '']) + '\'>'
          + '<span class="lg-tick' + (m.done ? ' on' : '') + '"></span>'
          + '<span class="lg-ms-t">' + escapeHtml(m.text || '') + '</span></button>';
      });
      h += '</div>';
      h += '<div class="lg-ms-add">'
        + '<input class="lg-ms-in" id="lgDetailMsNew" maxlength="40" placeholder="下一步做什么"'
        + ' data-keys="Enter" data-keydown="lifeGoalDetailAddMs" data-keydown-args=\'' + JSON.stringify([g.id, '@value']) + '\'>'
        + '<button class="lg-ms-ok" data-act="lifeGoalDetailAddMs" data-args=\'' + JSON.stringify([g.id]) + '\'>加上</button>'
        + '</div>';
    } else if (g.progressSource === 'measure') {
      (g.measure && g.measure.items || []).forEach(function (m) {
        h += '<div class="lg-dt-row"><span>' + escapeHtml(m.name || '指标') + '</span><span>'
          + (m.current === null || m.current === undefined ? '—' : m.current) + ' → '
          + (m.to === null || m.to === undefined ? '—' : m.to) + '</span></div>';
      });
    } else if (g.progressSource === 'plan') {
      h += lifeGoalDetailPhaseSection(g, sums);
    } else if (g.progressSource === 'manual') {
      h += '<div class="lg-help">手动口径：直接在编辑里拖滑块。</div>';
    } else if (g.progressSource === 'habit') {
      h += '<div class="lg-help">按关联习惯的打卡率折算，细节在「编辑目标」里。</div>';
    }
    h += '</div>';
  }

  /* ④ 阶段区：口径不是训练时也给入口（换口径由上面的分段控件负责） */
  if (g.progressSource !== 'plan' && !isSomeday) h += lifeGoalDetailPhaseSection(g, null);

  /* ⑤ 检查点（既有实现，ui_lifecycle 的 lifeGoalCheckpointHtml） */
  if (typeof lifeGoalCheckpointHtml === 'function' && !isSomeday) {
    try { h += lifeGoalCheckpointHtml(g); } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_detail:cp'); }
  }

  /* ⑥ 投入（🍅 数，不计入进度） */
  const pomos = (typeof lifeGoalPomoCount === 'function') ? lifeGoalPomoCount(g.id) : 0;
  const todosN = (typeof lifeGoalTodoCount === 'function') ? lifeGoalTodoCount(g.id) : 0;
  h += '<div class="lg-dt-sec"><div class="lg-dt-sech">投入</div>'
    + '<div class="lg-dt-row"><span>' + pomos + '🍅</span><span>关联 ' + todosN + ' 个任务</span></div>'
    + '<div class="lg-help">投入不计入进度：番茄是花了多少时间，进度是走到了哪。</div></div>';

  /* ⑦ 父子（只读） */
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

  /* ⑧ 危险区：放下 / 转期 / 再来一次 / 删除（只有删除用危险色） */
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
