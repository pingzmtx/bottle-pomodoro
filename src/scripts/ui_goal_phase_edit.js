// @layer: L1
/* ===== 模块: ui_goal_phase_edit.js | 职责: 阶段编辑弹层（任务卡 / 按天折叠 / 分页 / 批量添加复制 / 多选删任务）| 分组: ui =====
 * 为什么单独拆：ui_goal_phase.js 已经顶到 800 行红线，渲染细节独立成文件；
 * 状态仍读 ui_goal_phase.js 的 _phEdit（同一 script 槽顺序拼接，同一个顶层变量）。
 * 批量添加支持「选天数范围 + 标题 # 编号」；删除按任务多选（跨天勾任务，不再删天），改的是草稿，点保存才落库。
 * 函数索引（TOC）：_phNewTaskId/_phEditTaskHtml/_phBatchAnchor/_phBatchRuleOf/_phBatchPick/_phBatchDaysText/_phpBatchPanel/_phTaskPicked/_phTaskSelCount/renderLifePhaseEditModal/lifePhaseEditName/lifePhaseEditToggleSet（+29 更多）
 * ============================================================ */
function _phNewTaskId() { return 't_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function _phEditTaskHtml(i, j, t) {
  const ty = String((t && t.type) || 'text');
  const tyLabel = escapeHtml((typeof lifeTrainTypeLabel === 'function') ? lifeTrainTypeLabel(ty) : '阅读');
  let h = '<div class="lg-ph-task">';
  h += '<div class="lg-ph-task-top">'
    + '<span class="lg-ph-ty">' + tyLabel + '</span>'
    + '<input class="lg-row-in lg-ph-tin" maxlength="60" placeholder="这条做什么" value="' + escapeHtml((t && t.title) || '') + '"'
    + ' data-input="lifePhaseTaskField" data-input-args=\'' + JSON.stringify([i, j, 'title', '@value']) + '\'>'
    + '<label class="lg-ph-reqpill" title="必做：勾上才算完成今天"><input type="checkbox"' + ((t && t.required === false) ? '' : ' checked')
    + ' data-change="lifePhaseTaskReq" data-change-args=\'' + JSON.stringify([i, j, '@checked']) + '\'><span>必做</span></label>'
    + '<button class="lg-x" data-act="lifePhaseDelTask" data-args=\'' + JSON.stringify([i, j]) + '\' title="删除这条" aria-label="删除这条">×</button></div>';
  if (ty === 'write') {
    h += '<textarea class="lg-row-in lg-row-in--area" rows="2" placeholder="书写提示（显示在输入框里，可留空）"'
      + ' data-input="lifePhaseTaskField" data-input-args=\'' + JSON.stringify([i, j, 'prompt', '@value']) + '\'>'
      + escapeHtml((t && t.prompt) || '') + '</textarea>';
  } else if (ty === 'text') {
    h += '<textarea class="lg-row-in lg-row-in--area" rows="3" placeholder="要读的正文（空一行分一段，支持 # 标题 / - 列表 / > 引用）"'
      + ' data-input="lifePhaseTaskField" data-input-args=\'' + JSON.stringify([i, j, 'text', '@value']) + '\'>'
      + escapeHtml((t && t.text) || '') + '</textarea>';
  } else if (ty === 'focus') {
    h += '<div class="lg-ph-task-focus"><span>专注</span>'
      + '<input class="lg-row-in lg-ph-tmin" type="number" inputmode="numeric" min="5" max="180" value="' + (Number(t && t.minutes) || 25) + '"'
      + ' data-change="lifePhaseTaskField" data-change-args=\'' + JSON.stringify([i, j, 'minutes', '@value']) + '\'>'
      + '<span>分钟</span></div>';
  } else if (ty === 'link') {
    h += '<input class="lg-row-in" placeholder="https://…" value="' + escapeHtml((t && t.url) || '') + '"'
      + ' data-input="lifePhaseTaskField" data-input-args=\'' + JSON.stringify([i, j, 'url', '@value']) + '\'>';
  }
  h += '</div>';
  return h;
}

/* 批量面板：新建任务（标题模板 # 编号）/ 复制某一天 → 按重复规则选天（R9 复用 pure_core 规则运算） */
function _phBatchAnchor() {
  const sd = (_phEdit && _phEdit.startDate) ? String(_phEdit.startDate).slice(0, 10) : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(sd) ? sd : ((typeof getTodayStr === 'function') ? getTodayStr() : '');
}
function _phBatchRuleOf(b) {
  const r = (b && b.rule) || {};
  const mode = ['daily', 'weekdays', 'weekly', 'interval'].indexOf(r.mode) >= 0 ? r.mode : 'daily';
  const out = { mode: mode };
  if (mode === 'weekly') out.weekdays = Array.isArray(r.weekdays) ? r.weekdays.slice() : [];
  if (mode === 'interval') out.interval = Math.min(365, Math.max(1, Math.round(Number(r.interval) || 2)));
  return out;
}
/* 面板规则 → 命中的训练日序号（1 起）；间隔模式的起点换算成 anchor 偏移 */
function _phBatchPick(b) {
  const n = Math.max(1, ((_phEdit && _phEdit.days) || []).length);
  const rule = _phBatchRuleOf(b);
  const base = _phBatchAnchor();
  let eff = rule;
  if (rule.mode === 'interval') {
    const from = Math.min(n, Math.max(1, Math.round(Number(b && b.ruleFrom) || 1)));
    eff = Object.assign({}, rule, { anchor: (typeof addDaysStr === 'function') ? addDaysStr(base, from - 1) : base });
  }
  return (typeof lifeBatchPickDays === 'function') ? lifeBatchPickDays(eff, n, base) : [];
}
function _phBatchDaysText(picked) {
  const head = picked.slice(0, 6).join('、');
  return picked.length > 6 ? (head + ' … 共 ' + picked.length + ' 天') : head;
}
function _phpBatchPanel(d) {
  const b = d.batch || {};
  const days = d.days || [];
  const n = Math.max(1, days.length);
  const clampD = function (v) { return Math.min(n, Math.max(1, Math.round(Number(v) || 1))); };
  const r = _phBatchRuleOf(b);
  const picked = _phBatchPick(b);
  let h = '<div class="lg-pe-bp">';
  h += '<div class="lg-seg-group lg-pe-bseg">'
    + '<button class="lg-seg-item' + (b.mode !== 'copy' ? ' on' : '') + '" data-act="lifePhaseEditBatchMode" data-args=\'["new"]\'>新建任务</button>'
    + '<button class="lg-seg-item' + (b.mode === 'copy' ? ' on' : '') + '" data-act="lifePhaseEditBatchMode" data-args=\'["copy"]\'>复制某一天</button>'
    + '</div>';
  if (b.mode === 'copy') {
    const src = clampD(b.srcDay);
    h += '<div class="lg-pe-brow"><span class="lg-pm-lab">复制第</span>'
      + '<input class="lg-pm-num lg-pe-bnum" type="number" inputmode="numeric" min="1" max="' + n + '" value="' + src + '"'
      + ' data-change="lifePhaseEditBatchNum" data-change-args=\'["srcDay","@value"]\'><span class="lg-pm-lab">天的全部任务</span></div>';
  } else {
    h += '<div class="lg-pe-btypes">';
    [['text', '阅读'], ['write', '书写'], ['focus', '专注'], ['link', '链接']].forEach(function (it) {
      h += '<button class="lg-pe-btn' + (b.type === it[0] ? ' on' : '') + '" data-act="lifePhaseEditBatchType" data-args=\'[' + JSON.stringify(it[0]) + ']\'>' + it[1] + '</button>';
    });
    h += '</div>';
    h += '<input class="lg-row-in lg-pe-bin" id="lgPeBatchTitle" maxlength="60" placeholder="标题（用 # 代表编号，例：看网课第 # 节）" value="' + escapeHtml(b.title || '') + '"'
      + ' data-input="lifePhaseEditBatchField" data-input-args=\'["title","@value"]\'>';
    if (b.type === 'focus') {
      h += '<div class="lg-pe-brow"><span class="lg-pm-lab">每次专注</span>'
        + '<input class="lg-pm-num lg-pe-bnum" type="number" inputmode="numeric" min="5" max="180" value="' + (Number(b.minutes) || 25) + '"'
        + ' data-change="lifePhaseEditBatchNum" data-change-args=\'["minutes","@value"]\'><span class="lg-pm-lab">分钟</span></div>';
    } else if (b.type === 'write') {
      h += '<input class="lg-row-in lg-pe-bin" maxlength="80" placeholder="书写提示（可留空）" value="' + escapeHtml(b.prompt || '') + '"'
        + ' data-input="lifePhaseEditBatchField" data-input-args=\'["prompt","@value"]\'>';
    } else if (b.type === 'link') {
      h += '<input class="lg-row-in lg-pe-bin" maxlength="300" placeholder="https://…" value="' + escapeHtml(b.url || '') + '"'
        + ' data-input="lifePhaseEditBatchField" data-input-args=\'["url","@value"]\'>';
    } else {
      h += '<textarea class="lg-row-in lg-row-in--area lg-pe-bin" rows="2" maxlength="4000" placeholder="阅读正文（可留空）"'
        + ' data-input="lifePhaseEditBatchField" data-input-args=\'["text","@value"]\'>' + escapeHtml(b.text || '') + '</textarea>';
    }
    const hasHash = String(b.title || '').indexOf('#') >= 0;
    const sn = Number(b.startNo) || 0;
    h += '<div class="lg-pe-brow"><span class="lg-pm-lab">起始编号</span>'
      + '<input class="lg-pm-num lg-pe-bnum" type="number" inputmode="numeric" min="0" max="9999" value="' + sn + '"'
      + ' data-change="lifePhaseEditBatchNum" data-change-args=\'["startNo","@value"]\'>'
      + '<span class="lg-pm-hint">' + (hasHash
        ? (picked.length ? ('第 ' + picked[0] + ' 天 = ' + sn + '，按命中顺序每天 +1') : '这个规则还没命中任何一天')
        : '标题里写 # 才会自动编号') + '</span></div>';
  }
  h += '<div class="lg-pe-brule">';
  h += '<div class="lg-pe-btypes">';
  [['daily', '每天'], ['weekdays', '工作日'], ['weekly', '每周几'], ['interval', '每隔 N 天']].forEach(function (it) {
    h += '<button class="lg-pe-btn' + (r.mode === it[0] ? ' on' : '') + '" data-act="lifePhaseEditBatchRuleMode" data-args=\'[' + JSON.stringify(it[0]) + ']\'>' + it[1] + '</button>';
  });
  h += '</div>';
  if (r.mode === 'weekly') {
    h += '<div class="lg-pe-brow"><span class="lg-pm-lab">星期</span><div class="lg-pe-wds">';
    for (let i = 1; i <= 7; i++) {
      h += '<button class="lg-pe-btn' + (r.weekdays.indexOf(i) >= 0 ? ' on' : '') + '" data-act="lifePhaseEditBatchRuleWd" data-args=\'[' + i + ']\'>'
        + REPEAT_WEEK_CN[i - 1] + '</button>';
    }
    h += '</div></div>';
  } else if (r.mode === 'interval') {
    h += '<div class="lg-pe-brow"><span class="lg-pm-lab">从第</span>'
      + '<input class="lg-pm-num lg-pe-bnum" type="number" inputmode="numeric" min="1" max="' + n + '" value="' + clampD(b.ruleFrom) + '"'
      + ' data-change="lifePhaseEditBatchRuleFrom" data-change-args=\'["@value"]\'>'
      + '<span class="lg-pm-lab">天起，每隔</span>'
      + '<input class="lg-pm-num lg-pe-bnum" type="number" inputmode="numeric" min="1" max="365" value="' + r.interval + '"'
      + ' data-change="lifePhaseEditBatchRuleIv" data-change-args=\'["@value"]\'>'
      + '<span class="lg-pm-lab">天</span></div>';
  }
  h += '<div class="lg-pe-bquick"><span class="lg-pm-hint">' + (picked.length
    ? ('将写入第 ' + _phBatchDaysText(picked) + ' 天（共 ' + picked.length + ' 天）')
    : ('这 ' + n + ' 天里一天也没命中' + (r.mode === 'weekly' ? '，先勾上星期几' : ''))) + '</span></div>';
  h += '<div class="lg-pe-bquick"><span class="lg-pm-hint">星期按阶段开始日换算；漏练顺延后，序号对应的星期会跟着挪</span></div>';
  h += '</div>';
  h += picked.length
    ? '<button class="lg-btn primary lg-pe-bapply" data-act="lifePhaseEditBatchApply">'
      + (b.mode === 'copy' ? ('复制到第 ' + _phBatchDaysText(picked) + ' 天（共 ' + picked.length + ' 天）') : ('添加到第 ' + _phBatchDaysText(picked) + ' 天（共 ' + picked.length + ' 天）')) + '</button>'
    : '<button class="lg-btn primary lg-pe-bapply" disabled>' + (b.mode === 'copy' ? '复制' : '添加') + '（先选天）</button>';
  h += '</div>';
  return h;
}

function _phTaskPicked(i, j) { return !!(_phEdit && _phEdit.sel && _phEdit.sel[Number(i) + ':' + Number(j)]); }
function _phTaskSelCount(d) {
  let n = 0;
  ((d && d.days) || []).forEach(function (day, i) {
    const tks = (day && Array.isArray(day.tasks)) ? day.tasks : [];
    tks.forEach(function (_, j) { if (d.sel && d.sel[i + ':' + j]) n += 1; });
  });
  return n;
}

/* 编辑弹窗：顶部摘要 + 阶段设置 + 批量工具 + 按天分页折叠的编排区。 */
function renderLifePhaseEditModal() {
  const box = document.getElementById('lifePhaseEditBody');
  if (!box || !_phEdit) return;
  const foot = document.getElementById('lifePhaseEditFoot');
  const boxEl = document.getElementById('lifePhaseEditBox');
  const keepScroll = boxEl ? boxEl.scrollTop : 0;
  const d = _phEdit;
  const days = (d.days || []);
  let taskCount = 0;
  days.forEach(function (day) { taskCount += (day && Array.isArray(day.tasks)) ? day.tasks.length : 0; });
  const restQuota = Math.max(0, Math.round(Number(d.graceDays) || 0));
  const isFree = d.pace === 'free';
  const sumLine = '按天 · 练 ' + days.length + ' 天'
    + (isFree ? ' · 不限时' : (restQuota ? (' · 可休 ' + restQuota + ' 天') : ''))
    + ' · 共 ' + taskCount + ' 项任务';
  const selN = _phTaskSelCount(d);

  let h = '<div class="lg-pe-top">';
  h += '<div class="lg-pe-sum">'
    + '<div class="lg-pe-summain"><span class="lg-pe-sumname">' + escapeHtml(String(d.name || '').trim() || '阶段设置') + '</span>'
    + '<span class="lg-pe-summeta">' + escapeHtml(sumLine) + '</span></div>'
    + '<button class="lg-pe-setbtn" data-act="lifePhaseEditToggleSet" aria-expanded="' + (d.setOpen ? 'true' : 'false') + '">'
    + (d.setOpen ? '收起设置' : '改设置') + '</button></div>';

  if (d.setOpen) {
    h += '<div class="lg-pm-card">';
    h += '<label class="lg-pm-lab" for="lgPhEditName">阶段名'
      + '<span class="lg-pm-cnt" id="lgPhEditNameCnt">' + String(d.name || '').length + '/40</span></label>';
    h += '<input class="lg-pm-in" id="lgPhEditName" maxlength="40" value="' + escapeHtml(d.name || '') + '"'
      + ' data-input="lifePhaseEditName" data-input-args=\'["@value"]\'>';
    h += '<div class="lg-pm-lab lg-pm-lab--mt">阶段节奏</div>'
      + _phShell([
        { k: 'quota', label: '按休息额度' },
        { k: 'free', label: '不限时 · 无挑战周期' }
      ], isFree ? 'free' : 'quota', 'lifePhaseEditPace');
    h += '<div class="lg-pm-grid2">'
      + '<div class="lg-pm-box"><span class="lg-pm-lab">训练天数</span>'
      + '<div class="lg-pm-step"><button class="lg-pm-stepbtn" data-act="lifePhaseEditDaysStep" data-args=\'[-5]\' aria-label="少 5 天">−</button>'
      + '<input class="lg-pm-num" type="number" inputmode="numeric" min="1" max="365" value="' + (Number(d.totalDays) || 1) + '"'
      + ' data-change="lifePhaseEditDays" data-change-args=\'["@value"]\'>'
      + '<button class="lg-pm-stepbtn" data-act="lifePhaseEditDaysStep" data-args=\'[5]\' aria-label="多 5 天">＋</button></div>'
      + '<span class="lg-pm-hint">1–365 天</span></div>'
      + (isFree ? '' : ('<div class="lg-pm-box"><span class="lg-pm-lab">休息天数</span>'
        + '<div class="lg-pm-step"><button class="lg-pm-stepbtn" data-act="lifePhaseEditGraceStep" data-args=\'[-1]\' aria-label="少 1 天">−</button>'
        + '<input class="lg-pm-num" type="number" inputmode="numeric" min="0" max="365" value="' + restQuota + '"'
        + ' data-change="lifePhaseEditGrace" data-change-args=\'["@value"]\'>'
        + '<button class="lg-pm-stepbtn" data-act="lifePhaseEditGraceStep" data-args=\'[1]\' aria-label="多 1 天">＋</button></div>'
        + '<span class="lg-pm-hint">哪天没练自动抵扣</span></div>'))
      + '</div>';
    h += '<div class="lg-pm-hint">' + (isFree
      ? '不限时：不设挑战周期，哪天有空就练，打完这些天内容就自动算完成，漏练不会停下。'
      : '休息不用预先挑星期几：哪天没练就自动算休息，周六也能照常练。休息额度用完后再漏一天，阶段会停在这里。')
      + ' 改小天数不会把进行中的阶段直接判完成；小于已打卡天数会被拒绝。</div>';
    h += '</div>';
  }
  h += '</div>';

  /* 批量工具：添加/复制任务到指定天数范围；批量删除任务（跨天勾任务，不删天） */
  h += '<div class="lg-pe-batch"><div class="lg-pe-btns2">'
    + '<button class="lg-pe-toolbtn' + (d.batchOpen ? ' on' : '') + '" data-act="lifePhaseEditBatchToggle">'
    + (d.batchOpen ? '收起批量添加' : '＋ 批量添加 / 复制任务') + '</button>'
    + '<button class="lg-pe-toolbtn' + (d.selectMode ? ' on' : '') + '" data-act="lifePhaseEditSelectToggle">'
    + (d.selectMode ? '退出多选' : '批量删除任务') + '</button>'
    + '</div>';
  if (d.batchOpen) h += _phpBatchPanel(d);
  if (d.selectMode) {
    h += '<div class="lg-pe-selbar"><span>已选 ' + selN + ' 条任务</span>'
      + '<button class="lg-linkbtn" data-act="lifePhaseEditSelAll">' + ((taskCount > 0 && selN >= taskCount) ? '取消全选' : '全选') + '</button>'
      + '<button class="lg-btn danger" data-act="lifePhaseEditDeleteSelected"' + (selN ? '' : ' disabled') + '>删除所选</button></div>';
    if (!taskCount) h += '<div class="lg-pe-bquick"><span class="lg-pm-hint">现在还没有任务：先退出多选，用「＋ 批量添加 / 复制任务」加上，再回来删。</span></div>';
  }
  h += '</div>';

  const pageSize = 10;
  const pages = Math.max(1, Math.ceil(days.length / pageSize));
  let page = Math.max(0, Math.min(pages - 1, Number(d.page) || 0));
  d.page = page;
  const from = (d.showAll || d.selectMode) ? 0 : page * pageSize;
  const to = (d.showAll || d.selectMode) ? days.length : Math.min(days.length, from + pageSize);
  if (days.length > pageSize && !d.selectMode) {
    h += '<div class="lg-pe-pager">'
      + '<button class="lg-pe-pgbtn" data-act="lifePhaseEditPage" data-args=\'[-1]\'' + ((page <= 0 || d.showAll) ? ' disabled' : '') + ' aria-label="上一批">‹</button>'
      + '<span class="lg-pe-pginfo">第 ' + (from + 1) + '–' + Math.max(1, to) + ' 天 / 共 ' + days.length + ' 天</span>'
      + '<button class="lg-pe-pgbtn" data-act="lifePhaseEditPage" data-args=\'[1]\'' + ((page >= pages - 1 || d.showAll) ? ' disabled' : '') + ' aria-label="下一批">›</button>'
      + '<button class="lg-pe-pgall" data-act="lifePhaseEditShowAll">' + (d.showAll ? '收成每 10 天一批' : '展开全部') + '</button></div>';
  }

  h += '<div class="lg-ph-days">';
  for (let i = from; i < to; i++) {
    const day = days[i];
    const open = (Number(d.openDay) === i) && !d.selectMode;
    const tks = (day && Array.isArray(day.tasks)) ? day.tasks : [];
    const dayTitle = String((day && day.title) || '').trim();
    const picked = !!(d.sel && d.sel[i]);
    h += '<div class="lg-ph-day' + (open ? ' open' : '') + (tks.length ? ' has' : '') + (picked ? ' picked' : '') + '">';
    if (d.selectMode) {
      const dayPicked = tks.some(function (_, j) { return _phTaskPicked(i, j); });
      h += '<div class="lg-ph-dayhead lg-ph-daysel' + (dayPicked ? ' picked' : '') + '">'
        + '<span class="lg-ph-dayno">第 ' + (i + 1) + ' 天</span>'
        + '<span class="lg-ph-dayt' + (dayTitle ? '' : ' is-empty') + '">' + escapeHtml(dayTitle || '没写标题') + '</span>'
        + '<span class="lg-ph-dayn">' + tks.length + ' 项</span></div>';
      if (tks.length) {
        h += '<div class="lg-ph-dayseltasks">';
        tks.forEach(function (t, j) {
          const pk = _phTaskPicked(i, j);
          const ty = (typeof lifeTrainTypeLabel === 'function') ? lifeTrainTypeLabel(String((t && t.type) || 'text')) : '';
          h += '<button class="lg-ph-tsel' + (pk ? ' on' : '') + '" data-act="lifePhaseEditSelTask" data-args=\'' + JSON.stringify([i, j]) + '\''
            + ' aria-pressed="' + (pk ? 'true' : 'false') + '">'
            + '<span class="lg-tick' + (pk ? ' on' : '') + '"></span>'
            + '<span class="lg-ph-tty">' + escapeHtml(ty) + '</span>'
            + '<span class="lg-ph-ttt">' + escapeHtml(String((t && t.title) || '').trim() || '未命名任务') + '</span></button>';
        });
        h += '</div>';
      }
    } else {
      h += '<button class="lg-ph-dayhead" data-act="lifePhaseEditDayToggle" data-args=\'' + JSON.stringify([i]) + '\''
        + ' aria-expanded="' + (open ? 'true' : 'false') + '">'
        + '<span class="lg-ph-dayno">第 ' + (i + 1) + ' 天</span>'
        + '<span class="lg-ph-dayt' + (dayTitle ? '' : ' is-empty') + '">' + escapeHtml(dayTitle || '没写标题') + '</span>'
        + '<span class="lg-ph-dayn">' + tks.length + ' 项</span>'
        + '<span class="lg-ph-daycare" aria-hidden="true">' + (open ? '▾' : '▸') + '</span></button>';
    }
    if (open) {
      h += '<div class="lg-ph-daybody">';
      h += '<input class="lg-row-in" maxlength="60" placeholder="这一天的标题（可留空）" value="' + escapeHtml((day && day.title) || '') + '"'
        + ' data-input="lifePhaseEditDayTitle" data-input-args=\'' + JSON.stringify([i, '@value']) + '\'>';
      tks.forEach(function (t, j) { h += _phEditTaskHtml(i, j, t); });
      h += '<div class="lg-ph-addrow">';
      [['text', '阅读'], ['write', '书写'], ['focus', '专注'], ['link', '链接']].forEach(function (it) {
        h += '<button class="lg-ph-addbtn" data-act="lifePhaseAddTask" data-args=\'' + JSON.stringify([i, it[0]]) + '\'>＋ ' + it[1] + '</button>';
      });
      h += '</div></div>';
    }
    h += '</div>';
  }
  h += '</div>';
  box.innerHTML = h;
  if (foot) {
    foot.innerHTML = '<button class="lg-btn danger" data-act="lifePhaseDelete" data-args=\'' + JSON.stringify([d.id]) + '\'>删除阶段</button>'
      + '<button class="lg-btn" data-act="closeLifePhaseEditModal">取消</button>'
      + '<button class="lg-btn primary" data-act="lifePhaseSaveEdit">保存</button>';
  }
  if (boxEl && keepScroll) boxEl.scrollTop = keepScroll;
}
function lifePhaseEditName(v) {
  if (!_phEdit) return;
  _phEdit.name = String(v == null ? '' : v);
  const c = document.getElementById('lgPhEditNameCnt');
  if (c) c.textContent = _phEdit.name.length + '/40';
}
function lifePhaseEditToggleSet() { if (!_phEdit) return; _phEdit.setOpen = !_phEdit.setOpen; renderLifePhaseEditModal(); }
function lifePhaseEditDaysStep(delta) {
  if (!_phEdit) return;
  lifePhaseEditDays((Number(_phEdit.totalDays) || 1) + (Number(delta) || 0));
}
function lifePhaseEditGraceStep(delta) {
  if (!_phEdit) return;
  _phEdit.graceDays = Math.min(365, Math.max(0, Math.round((Number(_phEdit.graceDays) || 0) + (Number(delta) || 0))));
  renderLifePhaseEditModal();
}
function lifePhaseEditPage(dir) {
  if (!_phEdit) return;
  _phEdit.showAll = false;
  _phEdit.page = Math.max(0, (Number(_phEdit.page) || 0) + (Number(dir) || 0));
  renderLifePhaseEditModal();
}
function lifePhaseEditShowAll() { if (!_phEdit) return; _phEdit.showAll = !_phEdit.showAll; renderLifePhaseEditModal(); }
function lifePhaseEditPace(v) { if (!_phEdit) return; _phEdit.pace = (String(v) === 'free') ? 'free' : 'quota'; renderLifePhaseEditModal(); }
function lifePhaseEditDays(v) {
  if (!_phEdit) return;
  const p = lifePhaseById(_phEdit.id);
  const n = Math.round(Number(v) || 0);
  if (!p) return;
  const probe = Object.assign({}, p, { days: _phEdit.days, totalDays: _phEdit.totalDays });
  const res = (typeof lifePhaseResizeDays === 'function')
    ? lifePhaseResizeDays(probe, n) : { ok: false, message: '现在改不了天数' };
  if (!res.ok) { showToast(res.message || '这个天数不行'); renderLifePhaseEditModal(); return; }
  _phEdit.totalDays = res.patch.totalDays;
  _phEdit.days = res.patch.days;
  _phEdit.sel = {};
  _phEdit.logPatch = null;
  if (Number(_phEdit.openDay) >= _phEdit.days.length) _phEdit.openDay = -1;
  renderLifePhaseEditModal();
}
function lifePhaseEditGrace(v) { if (!_phEdit) return; _phEdit.graceDays = Math.min(365, Math.max(0, Math.round(Number(v) || 0))); }
function lifePhaseEditDayToggle(i) {
  if (!_phEdit) return;
  const idx = Number(i) || 0;
  _phEdit.openDay = (Number(_phEdit.openDay) === idx) ? -1 : idx;
  renderLifePhaseEditModal();
}
function lifePhaseEditDayTitle(i, v) {
  if (!_phEdit) return;
  const day = _phEdit.days[Number(i)];
  if (!day) return;
  day.title = String(v == null ? '' : v);
}
function _phDefaultTaskTitle(ty) {
  if (ty === 'write') return '写两句';
  if (ty === 'focus') return '专注 25 分钟';
  if (ty === 'link') return '看一条链接';
  return '读一段';
}
function lifePhaseAddTask(i, type) {
  if (!_phEdit) return;
  const day = _phEdit.days[Number(i)];
  if (!day) return;
  if (!Array.isArray(day.tasks)) day.tasks = [];
  const ty = ['text', 'write', 'focus', 'link'].indexOf(String(type)) >= 0 ? String(type) : 'text';
  day.tasks.push({
    id: _phNewTaskId(), type: ty, title: _phDefaultTaskTitle(ty), text: '', prompt: '',
    minutes: ty === 'focus' ? 25 : 0, url: '', required: true
  });
  _phEdit.openDay = Number(i);
  renderLifePhaseEditModal();
}
function lifePhaseDelTask(i, j) {
  if (!_phEdit) return;
  const day = _phEdit.days[Number(i)];
  if (!day || !Array.isArray(day.tasks)) return;
  day.tasks.splice(Number(j), 1);
  renderLifePhaseEditModal();
}
function lifePhaseTaskField(i, j, key, v) {
  if (!_phEdit) return;
  const day = _phEdit.days[Number(i)];
  const t = day && day.tasks ? day.tasks[Number(j)] : null;
  if (!t) return;
  const k = String(key || '');
  if (k === 'minutes') t.minutes = Math.min(180, Math.max(5, Math.round(Number(v) || 25)));
  else if (k === 'required') t.required = !!v;
  else t[k] = String(v == null ? '' : v);
}
function lifePhaseTaskReq(i, j, checked) {
  if (!_phEdit) return;
  const day = _phEdit.days[Number(i)];
  const t = day && day.tasks ? day.tasks[Number(j)] : null;
  if (!t) return;
  t.required = !!checked;
}
/* ---------- 批量添加 / 复制 ---------- */
function lifePhaseEditBatchToggle() {
  if (!_phEdit) return;
  _phEdit.batchOpen = !_phEdit.batchOpen;
  if (_phEdit.batchOpen) _phEdit.selectMode = false;
  renderLifePhaseEditModal();
}
function lifePhaseEditBatchMode(v) { if (!_phEdit) return; _phEdit.batch.mode = String(v) === 'copy' ? 'copy' : 'new'; renderLifePhaseEditModal(); }
function lifePhaseEditBatchType(v) {
  if (!_phEdit) return;
  const ty = ['text', 'write', 'focus', 'link'].indexOf(String(v)) >= 0 ? String(v) : 'focus';
  _phEdit.batch.type = ty;
  renderLifePhaseEditModal();
}
function lifePhaseEditBatchField(key, v) {
  if (!_phEdit) return;
  const k = String(key || '');
  if (['title', 'text', 'prompt', 'url'].indexOf(k) < 0) return;
  _phEdit.batch[k] = String(v == null ? '' : v);
}
function lifePhaseEditBatchNum(key, v) {
  if (!_phEdit) return;
  const b = _phEdit.batch;
  const n = Math.max(1, (_phEdit.days || []).length);
  const num = Math.round(Number(v) || 0);
  if (key === 'srcDay') b[key] = Math.min(n, Math.max(1, num || 1));
  else if (key === 'startNo') b.startNo = Math.min(9999, Math.max(0, num));
  else if (key === 'minutes') b.minutes = Math.min(180, Math.max(5, num || 25));
  renderLifePhaseEditModal();
}
function _phBatchRule() {
  if (!_phEdit.batch.rule || typeof _phEdit.batch.rule !== 'object') _phEdit.batch.rule = { mode: 'daily', weekdays: [], interval: 2 };
  return _phEdit.batch.rule;
}
function lifePhaseEditBatchRuleMode(v) {
  if (!_phEdit) return;
  const r = _phBatchRule();
  const m = ['daily', 'weekdays', 'weekly', 'interval'].indexOf(String(v)) >= 0 ? String(v) : 'daily';
  r.mode = m;
  if (m === 'weekly') { if (!Array.isArray(r.weekdays)) r.weekdays = []; }
  if (m === 'interval') r.interval = Math.min(365, Math.max(1, Math.round(Number(r.interval) || 2)));
  renderLifePhaseEditModal();
}
function lifePhaseEditBatchRuleWd(w) {
  if (!_phEdit) return;
  const r = _phBatchRule();
  const n = Math.round(Number(w) || 0);
  if (n < 1 || n > 7) return;
  if (!Array.isArray(r.weekdays)) r.weekdays = [];
  const i = r.weekdays.indexOf(n);
  if (i >= 0) r.weekdays.splice(i, 1); else r.weekdays.push(n);
  r.weekdays.sort(function (a, b) { return a - b; });
  renderLifePhaseEditModal();
}
function lifePhaseEditBatchRuleIv(v) {
  if (!_phEdit) return;
  const r = _phBatchRule();
  r.interval = Math.min(365, Math.max(1, Math.round(Number(v) || 2)));
  renderLifePhaseEditModal();
}
function lifePhaseEditBatchRuleFrom(v) {
  if (!_phEdit) return;
  const n = Math.max(1, (_phEdit.days || []).length);
  _phEdit.batch.ruleFrom = Math.min(n, Math.max(1, Math.round(Number(v) || 1)));
  renderLifePhaseEditModal();
}
function lifePhaseEditBatchApply() {
  if (!_phEdit) return;
  const b = _phEdit.batch || {};
  const days = _phEdit.days || [];
  if (!days.length) return;
  const n = days.length;
  const picked = _phBatchPick(b);
  if (!picked.length) { showToast('这个规则还没命中任何一天'); return; }
  const idxs = picked.map(function (k) { return k - 1; });
  if (b.mode === 'copy') {
    const sIdx = Math.min(n, Math.max(1, Math.round(Number(b.srcDay) || 1))) - 1;
    const src = days[sIdx] || {};
    const srcTasks = Array.isArray(src.tasks) ? src.tasks : [];
    if (!srcTasks.length && !String(src.title || '').trim()) { showToast('第 ' + (sIdx + 1) + ' 天还没有内容'); return; }
    idxs.forEach(function (i) {
      if (i === sIdx) return;
      const day = days[i];
      if (!Array.isArray(day.tasks)) day.tasks = [];
      srcTasks.forEach(function (t) {
        day.tasks.push(Object.assign(JSON.parse(JSON.stringify(t)), { id: _phNewTaskId() }));
      });
      if (!String(day.title || '').trim() && src.title) day.title = src.title;
    });
    _phEdit.batchOpen = false;
    _phEdit.openDay = idxs[0];
    renderLifePhaseEditModal();
    showToast('已把第 ' + (sIdx + 1) + ' 天复制到第 ' + _phBatchDaysText(picked) + ' 天（共 ' + picked.length + ' 天）');
    return;
  }
  const ty = ['text', 'write', 'focus', 'link'].indexOf(String(b.type)) >= 0 ? String(b.type) : 'focus';
  const tpl = String(b.title || '').trim() || _phDefaultTaskTitle(ty);
  const step = (b.step === undefined || b.step === null || b.step === '') ? 1 : (Math.round(Number(b.step)) || 0);
  const titles = (typeof lifePhaseBatchTitles === 'function')
    ? lifePhaseBatchTitles(tpl, Number(b.startNo) || 0, step, idxs.length)
    : idxs.map(function () { return tpl; });
  idxs.forEach(function (i, k) {
    const day = days[i];
    if (!Array.isArray(day.tasks)) day.tasks = [];
    day.tasks.push({
      id: _phNewTaskId(), type: ty, title: titles[k], text: b.text || '', prompt: b.prompt || '',
      minutes: ty === 'focus' ? Math.min(180, Math.max(5, Math.round(Number(b.minutes) || 25))) : 0,
      url: b.url || '', required: b.required !== false
    });
  });
  _phEdit.batchOpen = false;
  _phEdit.openDay = idxs[0];
  renderLifePhaseEditModal();
  showToast('已添加到第 ' + _phBatchDaysText(picked) + ' 天（共 ' + picked.length + ' 天）');
}
/* ---------- 批量删除任务：跨天多选任务（改草稿，保存后生效；天数与打卡记录不动） ---------- */
function lifePhaseEditSelectToggle() {
  if (!_phEdit) return;
  _phEdit.selectMode = !_phEdit.selectMode;
  _phEdit.sel = {};
  if (_phEdit.selectMode) _phEdit.batchOpen = false;
  renderLifePhaseEditModal();
}
function lifePhaseEditSelTask(i, j) {
  if (!_phEdit) return;
  const day = (_phEdit.days || [])[Number(i)];
  if (!day || !Array.isArray(day.tasks) || !day.tasks[Number(j)]) return;
  if (!_phEdit.sel) _phEdit.sel = {};
  const k = Number(i) + ':' + Number(j);
  if (_phEdit.sel[k]) delete _phEdit.sel[k]; else _phEdit.sel[k] = true;
  renderLifePhaseEditModal();
}
function lifePhaseEditSelAll() {
  if (!_phEdit) return;
  const days = _phEdit.days || [];
  let total = 0;
  days.forEach(function (day) { total += (day && Array.isArray(day.tasks)) ? day.tasks.length : 0; });
  if (!total) { showToast('还没有任务可删'); renderLifePhaseEditModal(); return; }
  if (_phTaskSelCount(_phEdit) >= total) { _phEdit.sel = {}; }
  else {
    const sel = {};
    days.forEach(function (day, i) {
      const tks = (day && Array.isArray(day.tasks)) ? day.tasks : [];
      tks.forEach(function (_, j) { sel[i + ':' + j] = true; });
    });
    _phEdit.sel = sel;
  }
  renderLifePhaseEditModal();
}
function lifePhaseEditDeleteSelected() {
  if (!_phEdit) return;
  const days = _phEdit.days || [];
  let removed = 0;
  days.forEach(function (day, i) {
    const tks = (day && Array.isArray(day.tasks)) ? day.tasks : [];
    for (let j = tks.length - 1; j >= 0; j--) {
      if (_phEdit.sel && _phEdit.sel[i + ':' + j]) { tks.splice(j, 1); removed += 1; }
    }
  });
  if (!removed) { showToast('先勾选要删除的任务'); return; }
  _phEdit.sel = {};
  renderLifePhaseEditModal();
  showToast('已删 ' + removed + ' 条任务，点「保存」生效');
}
