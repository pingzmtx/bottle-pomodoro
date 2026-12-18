// @layer: L1
/* ===== 模块: ui_goal_sources.js | 职责: 目标「怎么算」多选口径（编辑弹窗的 chips + 各口径配置块 + 卡片分块）| 分组: ui =====
 * 一个目标可以同时挂里程碑 / 数值 / 习惯 / 训练，各口径分块各显示各的，不合并、不平均；
 * 「手动」与其他互斥。旧数据没有 progressSources 数组时由 TFGoal.lifeGoalSources 视为单选 1 个。
 * 函数索引（TOC）：_lgSrcList/lifeGoalDraftToggleSource/lifeGoalSourceToggle/lifeGoalSourceChipsHtml/_lgSourceBlock/lifeGoalSourceEditHtml/lifeGoalPartProg/lifeGoalSourceBlockHtml
 * ============================================================ */
function _lgSrcList(d) {
  if (window.TFGoal && typeof TFGoal.lifeGoalSources === 'function') return TFGoal.lifeGoalSources(d);
  return [String((d && d.progressSource) || 'milestone')];
}
function lifeGoalDraftToggleSource(k) {
  if (!_lifeGoalDraft) return;
  const key = String(k || '');
  const valid = ['milestone', 'measure', 'habit', 'plan', 'manual'];
  if (valid.indexOf(key) < 0) return;
  let cur = _lgSrcList(_lifeGoalDraft);
  if (key === 'manual') {
    cur = ['manual'];
  } else {
    cur = cur.filter(function (x) { return x !== 'manual'; });
    const i = cur.indexOf(key);
    if (i >= 0) {
      if (cur.length <= 1) { showToast('至少要留一种算法'); return; }
      cur.splice(i, 1);
    } else {
      cur.push(key);
      const order = ['milestone', 'measure', 'habit', 'plan'];
      cur.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
    }
  }
  _lifeGoalDraft.progressSources = cur;
  _lifeGoalDraft.progressSource = cur[0];
  if (key === 'plan' && !String(_lifeGoalDraft._planHint || '')) {
    /* 训练口径不需要在这里填内容，阶段在详情里开 */
  }
  renderLifeGoalModal();
}

function lifeGoalSourceToggle(k) { lifeGoalDraftToggleSource(k); }
function lifeGoalSourceChipsHtml(d) {
  const cur = _lgSrcList(d);
  const items = [['milestone', '里程碑'], ['measure', '数值'], ['habit', '习惯'], ['plan', '训练'], ['manual', '手动']];
  let h = '<div class="lg-row"><span class="lg-row-k">怎么算</span><div class="lg-src-chips">';
  items.forEach(function (it) {
    h += '<button class="lg-src-chip' + (cur.indexOf(it[0]) >= 0 ? ' on' : '') + '"'
      + ' data-act="lifeGoalSourceToggle" data-args=\'' + JSON.stringify([it[0]]) + '\'>' + it[1] + '</button>';
  });
  h += '</div></div>';
  if (cur.length > 1) h += '<div class="lg-help lg-help--pad">选了 ' + cur.length + ' 种：各算各的，分块显示，不合并。</div>';
  return h;
}

/* 某一种口径的配置块（里程碑 / 数值 / 习惯 / 训练 / 手动），内容与原单选的五段一致 */
function _lgSourceBlock(k, d) {
  let h = '';
  if (k === 'milestone') {
    (d.milestones || []).forEach(function (m, i) {
      h += '<div class="lg-row lg-row--tight">'
        + '<button class="lg-tick' + (m.done ? ' on' : '') + '" data-act="lifeGoalDraftToggleMs" data-args=\'' + JSON.stringify([i]) + '\'>'
        + (m.done ? '✓' : '') + '</button>'
        + '<span class="lg-row-v lg-row-v--left">' + escapeHtml(m.text || '') + '</span>'
        + '<button class="lg-x" data-act="lifeGoalDraftDelMs" data-args=\'' + JSON.stringify([i]) + '\'>×</button>'
        + '</div>';
    });
    h += '<div class="lg-row">'
      + '<input class="lg-row-v lg-row-v--left lg-inline" id="lgNewMs" placeholder="加一条，例如：连续 20 天健身"'
      + ' data-keydown="lifeGoalDraftAddMs" data-keys="Enter">'
      + '<button class="lg-mini" data-act="lifeGoalDraftAddMs">加</button>'
      + '</div>';
    if (!(d.milestones || []).length) h += '<div class="lg-help lg-help--pad">至少加一条，否则显示「未测量」</div>';
  } else if (k === 'measure') {
    (d.measure.items || []).forEach(function (m, i) {
      h += '<div class="lg-row lg-row--stack">'
        + '<div class="lg-measure-top">'
        + '<input class="lg-row-in lg-measure-name" value="' + escapeHtml(m.name || '') + '" placeholder="指标名（体脂率）"'
        + ' data-input="lifeGoalDraftMeasure" data-input-args=\'' + JSON.stringify([i, 'name', '@value']) + '\'>'
        + '<button class="lg-x" data-act="lifeGoalDraftDelMeasure" data-args=\'' + JSON.stringify([i]) + '\'>×</button>'
        + '</div>'
        + '<div class="lg-measure-nums">'
        + '<label class="lg-measure-cell"><span>起</span><input type="number" step="any" value="' + (m.from === null || m.from === undefined ? '' : m.from) + '" placeholder="—"'
        + ' data-input="lifeGoalDraftMeasure" data-input-args=\'' + JSON.stringify([i, 'from', '@value']) + '\'></label>'
        + '<label class="lg-measure-cell"><span>当前</span><input type="number" step="any" value="' + (m.current === null || m.current === undefined ? '' : m.current) + '" placeholder="—"'
        + ' data-input="lifeGoalDraftMeasure" data-input-args=\'' + JSON.stringify([i, 'current', '@value']) + '\'></label>'
        + '<label class="lg-measure-cell"><span>目标</span><input type="number" step="any" value="' + (m.to === null || m.to === undefined ? '' : m.to) + '" placeholder="—"'
        + ' data-input="lifeGoalDraftMeasure" data-input-args=\'' + JSON.stringify([i, 'to', '@value']) + '\'></label>'
        + '</div></div>';
    });
    h += '<div class="lg-row"><button class="lg-mini" data-act="lifeGoalDraftAddMeasure">＋ 加一项指标</button></div>';
    h += '<div class="lg-help lg-help--pad">留空 = 还没测，不算 0%</div>';
  } else if (k === 'habit') {
    const habits = appData.habits || [];
    if (!habits.length) {
      h += '<div class="lg-row"><span class="lg-row-v lg-row-v--left lg-row-v--muted">还没有习惯，先去「习惯」页建一个</span></div>';
    } else {
      h += '<div class="lg-row"><span class="lg-row-k">跟哪个习惯走</span>'
        + '<select class="lg-row-v lg-select" data-change="lifeGoalDraftSelectHabit" data-change-args=\'["@value"]\'>'
        + '<option value="">不关联</option>';
      habits.forEach(function (hb) {
        const sel = String(d.habitId) === String(hb.id) ? ' selected' : '';
        h += '<option value="' + escapeHtml(String(hb.id)) + '"' + sel + '>' + escapeHtml(hb.name || '') + '</option>';
      });
      h += '</select></div>';
      h += habitLinkPreviewHtml(d, habits);
    }
  } else if (k === 'plan') {
    h += '<div class="lg-row"><span class="lg-row-v lg-row-v--left">进度 = 阶段打卡 ÷ 阶段计划</span></div>';
    h += '<div class="lg-help lg-help--pad">进度 = 已打卡天数 ÷ 计划天数。保存后可以直接开始第一阶段。</div>';
  } else if (k === 'manual') {
    h += '<div class="lg-row lg-row--stack">'
      + '<input class="lg-range" type="range" min="0" max="100" step="5" value="' + (Number(d.manualPct) || 0) + '"'
      + ' data-input="lifeGoalDraftInput" data-input-args=\'["manualPct","@value"]\'>'
      + '<div class="lg-range-num"><span id="lgManualNum">' + (Number(d.manualPct) || 0) + '%</span></div>'
      + '</div><div class="lg-help lg-help--pad">自己估个进度</div>';
  }
  return h;
}

function lifeGoalSourceEditHtml(d) {
  const cur = _lgSrcList(d);
  let h = '<div class="lg-form">' + lifeGoalSourceChipsHtml(d);
  cur.forEach(function (k) {
    if (cur.length > 1) {
      const lbl = { milestone: '里程碑', measure: '数值', habit: '习惯', plan: '训练', manual: '手动' }[k] || k;
      h += '<div class="lg-src-head">' + lbl + '</div>';
    }
    h += _lgSourceBlock(k, d);
  });
  h += '</div>';
  return h;
}

/* 卡片/详情用：单独取某一种口径的进度结果（不合并） */
function lifeGoalPartProg(g, ctx, src) {
  const TF = window.TFGoal;
  if (!TF || typeof TF.lifeGoalProgress !== 'function') return { pct: null, measured: false };
  return TF.lifeGoalProgress(Object.assign({}, g, { progressSources: null, progressSource: src }), ctx);
}

/* 卡片分块（除 plan 外）：每个口径一行，各显示各的；没有数据就写「未测量」不画假 0% */
function lifeGoalSourceBlockHtml(g, ctx, src) {
  const prog = lifeGoalPartProg(g, ctx, src);
  const lbl = { milestone: '里程碑', measure: '数值', habit: '习惯', manual: '手动' }[src] || src;
  if (src === 'habit') {
    return (typeof lifeHabitCountHtml === 'function') ? lifeHabitCountHtml(prog) : '';
  }
  if (src === 'milestone') {
    const msAll = (g.milestones || []).filter(function (m) { return m && typeof m === 'object'; });
    let h = '<div class="lg-src-blk"><div class="lg-src-blk-h"><span>' + lbl + '</span>'
      + (prog.measured ? '<span class="lg-src-blk-v">' + prog.done + '/' + prog.total + '</span>' : '<span class="lg-src-blk-v">未测量</span>')
      + '</div>';
    const undone = msAll.filter(function (m) { return !m.done; }).slice(0, 3);
    if (undone.length) {
      h += '<div class="lg-ms">';
      undone.forEach(function (m) {
        h += '<button class="lg-ms-row" data-act="toggleLifeGoalMs" data-args=\'' + JSON.stringify([g.id, m.id || '']) + '\' data-stop="1">'
          + '<span class="lg-tick"></span><span class="lg-ms-t">' + escapeHtml(m.text || '') + '</span></button>';
      });
      h += '</div>';
    }
    return h + '</div>';
  }
  let v = '未测量';
  if (prog && prog.measured) v = (prog.pct === null || prog.pct === undefined ? '已记录' : (prog.pct + '%'));
  return '<div class="lg-src-blk"><div class="lg-src-blk-h"><span>' + lbl + '</span>'
    + '<span class="lg-src-blk-v">' + v + '</span></div></div>';
}
