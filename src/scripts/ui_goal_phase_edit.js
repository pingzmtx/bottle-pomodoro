// @layer: L1
/* ===== 模块: ui_goal_phase_edit.js | 职责: 阶段编辑弹窗的编排区（任务卡 / 按天折叠 / 分页 / 批量添加）| 分组: ui =====
 * 为什么单独拆：ui_goal_phase.js 已经顶到 800 行红线，渲染细节独立成文件；
 * 状态仍读 ui_goal_phase.js 的 _phEdit（同一 script 槽顺序拼接，同一个顶层变量）。
 * 函数索引（TOC）：_phEditTaskHtml/renderLifePhaseEditModal/lifePhaseEditName/lifePhaseEditToggleSet/lifePhaseEditDaysStep/lifePhaseEditGraceStep/lifePhaseEditPage/lifePhaseEditShowAll/lifePhaseEditMode/lifePhaseEditDays/lifePhaseEditGrace/lifePhaseEditWeekday（+8 更多）
 * ============================================================ */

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
    /* 阅读任务的正文：卡片训练区里「开始阅读」打开的就是它（空一行分一段，支持 # 标题 / - 列表 / > 引用） */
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
/* 编辑弹窗：顶部摘要 +（可展开的）阶段设置 + 批量工具 + 按天分页折叠的编排区。
   分页 / 折叠 / 设置展开都放在 _phEdit 草稿里，重绘不丢。 */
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
  const isWeekly = d.mode === 'weekly';
  const wdOn = (d.weekdays || []).length;
  const restWd = (!isWeekly && Array.isArray(d.restWeekdays)) ? d.restWeekdays : [];
  const restCn = ['', '一', '二', '三', '四', '五', '六', '日'];
  const restLabel = restWd.length
    ? (' · 每周' + restWd.map(function (k) { return restCn[k] || ''; }).join('、') + '休息') : '';
  const sumLine = (isWeekly ? ('按周循环 · 每周 ' + wdOn + ' 天 · ' + days.length + ' 套') : ('按天 · ' + days.length + ' 天训练' + restLabel))
    + ' · 共 ' + taskCount + ' 项任务';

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
    h += '<div class="lg-pm-lab lg-pm-lab--mt">推进方式</div>'
      + _phShell([{ k: 'sequence', label: '按天' }, { k: 'weekly', label: '按周循环' }], d.mode, 'lifePhaseEditMode');
    if (isWeekly) {
      h += '<div class="lg-pm-lab lg-pm-lab--mt">每周哪几天</div><div class="lg-pm-wds">';
      [1, 2, 3, 4, 5, 6, 7].forEach(function (k) {
        const on = (d.weekdays || []).indexOf(k) >= 0;
        h += '<button class="lg-pm-wd' + (on ? ' on' : '') + '" data-act="lifePhaseEditWeekday" data-args=\'' + JSON.stringify([k]) + '\''
          + ' aria-pressed="' + (on ? 'true' : 'false') + '">周' + LIFE_PHASE_WEEK_CN[k] + '</button>';
      });
      h += '</div>';
      h += '<div class="lg-pm-grid2"><div class="lg-pm-box"><span class="lg-pm-lab">内容套数</span>'
        + '<div class="lg-pm-step"><button class="lg-pm-stepbtn" data-act="lifePhaseEditDaysStep" data-args=\'[-1]\' aria-label="少一套">−</button>'
        + '<input class="lg-pm-num" type="number" inputmode="numeric" min="1" max="365" value="' + (Number(d.totalDays) || 1) + '"'
        + ' data-change="lifePhaseEditDays" data-change-args=\'["@value"]\'>'
        + '<button class="lg-pm-stepbtn" data-act="lifePhaseEditDaysStep" data-args=\'[1]\' aria-label="多一套">＋</button></div>'
        + '<span class="lg-pm-hint">按星期轮着来，不进进度分母</span></div></div>';
      h += '<div class="lg-pm-hint">实际进度按目标区间里命中几个当天算。</div>';
    } else {
      h += '<div class="lg-pm-grid2">'
        + '<div class="lg-pm-box"><span class="lg-pm-lab">训练天数</span>'
        + '<div class="lg-pm-step"><button class="lg-pm-stepbtn" data-act="lifePhaseEditDaysStep" data-args=\'[-5]\' aria-label="少 5 天">−</button>'
        + '<input class="lg-pm-num" type="number" inputmode="numeric" min="1" max="365" value="' + (Number(d.totalDays) || 1) + '"'
        + ' data-change="lifePhaseEditDays" data-change-args=\'["@value"]\'>'
        + '<button class="lg-pm-stepbtn" data-act="lifePhaseEditDaysStep" data-args=\'[5]\' aria-label="多 5 天">＋</button></div>'
        + '<span class="lg-pm-hint">1–365 天</span></div>'
        + '<div class="lg-pm-box"><span class="lg-pm-lab">宽限天数</span>'
        + '<div class="lg-pm-step"><button class="lg-pm-stepbtn" data-act="lifePhaseEditGraceStep" data-args=\'[-1]\' aria-label="少 1 天">−</button>'
        + '<input class="lg-pm-num" type="number" inputmode="numeric" min="0" max="30" value="' + (Number(d.graceDays) || 0) + '"'
        + ' data-change="lifePhaseEditGrace" data-change-args=\'["@value"]\'>'
        + '<button class="lg-pm-stepbtn" data-act="lifePhaseEditGraceStep" data-args=\'[1]\' aria-label="多 1 天">＋</button></div>'
        + '<span class="lg-pm-hint">漏一天先用宽限顶</span></div>'
        + '</div>';
      h += '<div class="lg-pm-hint">改小天数不会把进行中的阶段直接判完成；小于已打卡天数会被拒绝。</div>';
    }
    h += '</div>';
  }
  h += '</div>';

  /* 批量：整理成一行四个等宽按钮（原来一行放不下就错位换行） */
  h += '<div class="lg-pe-batch"><div class="lg-pm-h">给所有天添加</div><div class="lg-pe-btns">';
  [['text', '阅读'], ['write', '书写'], ['focus', '专注'], ['link', '链接']].forEach(function (it) {
    h += '<button class="lg-pe-btn" data-act="lifePhaseAddTaskAll" data-args=\'' + JSON.stringify([it[0]]) + '\'>＋ ' + it[1] + '</button>';
  });
  h += '</div></div>';

  /* 分页：天数多时每 10 天一批，也可以「展开全部」 */
  const pageSize = 10;
  const pages = Math.max(1, Math.ceil(days.length / pageSize));
  let page = Math.max(0, Math.min(pages - 1, Number(d.page) || 0));
  d.page = page;
  const from = d.showAll ? 0 : page * pageSize;
  const to = d.showAll ? days.length : Math.min(days.length, from + pageSize);
  if (days.length > pageSize) {
    h += '<div class="lg-pe-pager">'
      + '<button class="lg-pe-pgbtn" data-act="lifePhaseEditPage" data-args=\'[-1]\'' + ((page <= 0 || d.showAll) ? ' disabled' : '') + ' aria-label="上一批">‹</button>'
      + '<span class="lg-pe-pginfo">第 ' + (from + 1) + '–' + Math.max(1, to) + ' 天 / 共 ' + days.length + ' 天</span>'
      + '<button class="lg-pe-pgbtn" data-act="lifePhaseEditPage" data-args=\'[1]\'' + ((page >= pages - 1 || d.showAll) ? ' disabled' : '') + ' aria-label="下一批">›</button>'
      + '<button class="lg-pe-pgall" data-act="lifePhaseEditShowAll">' + (d.showAll ? '收成每 10 天一批' : '展开全部') + '</button></div>';
  }

  h += '<div class="lg-ph-days">';
  for (let i = from; i < to; i++) {
    const day = days[i];
    const open = (Number(d.openDay) === i);
    const tks = (day && Array.isArray(day.tasks)) ? day.tasks : [];
    const dayTitle = String((day && day.title) || '').trim();
    h += '<div class="lg-ph-day' + (open ? ' open' : '') + (tks.length ? ' has' : '') + '">';
    h += '<button class="lg-ph-dayhead" data-act="lifePhaseEditDayToggle" data-args=\'' + JSON.stringify([i]) + '\''
      + ' aria-expanded="' + (open ? 'true' : 'false') + '">'
      + '<span class="lg-ph-dayno">第 ' + (i + 1) + ' 天</span>'
      + '<span class="lg-ph-dayt' + (dayTitle ? '' : ' is-empty') + '">' + escapeHtml(dayTitle || '没写标题') + '</span>'
      + '<span class="lg-ph-dayn">' + tks.length + ' 项</span>'
      + '<span class="lg-ph-daycare" aria-hidden="true">' + (open ? '▾' : '▸') + '</span></button>';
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
  _phEdit.graceDays = Math.min(30, Math.max(0, Math.round((Number(_phEdit.graceDays) || 0) + (Number(delta) || 0))));
  renderLifePhaseEditModal();
}
function lifePhaseEditPage(dir) {
  if (!_phEdit) return;
  _phEdit.showAll = false;
  _phEdit.page = Math.max(0, (Number(_phEdit.page) || 0) + (Number(dir) || 0));
  renderLifePhaseEditModal();
}
function lifePhaseEditShowAll() { if (!_phEdit) return; _phEdit.showAll = !_phEdit.showAll; renderLifePhaseEditModal(); }
function lifePhaseEditMode(v) { if (!_phEdit) return; _phEdit.mode = (String(v) === 'weekly') ? 'weekly' : 'sequence'; renderLifePhaseEditModal(); }
function lifePhaseEditDays(v) {
  if (!_phEdit) return;
  const p = lifePhaseById(_phEdit.id);
  const n = Math.round(Number(v) || 0);
  if (!p) return;
  /* 用草稿当探针跑纯函数：天数下限 / 「后面有打卡」这两条判定只此一处 */
  const probe = Object.assign({}, p, { days: _phEdit.days, totalDays: _phEdit.totalDays });
  const res = (typeof lifePhaseResizeDays === 'function')
    ? lifePhaseResizeDays(probe, n) : { ok: false, message: '现在改不了天数' };
  if (!res.ok) { showToast(res.message || '这个天数不行'); renderLifePhaseEditModal(); return; }
  _phEdit.totalDays = res.patch.totalDays;
  _phEdit.days = res.patch.days;
  if (Number(_phEdit.openDay) >= _phEdit.days.length) _phEdit.openDay = -1;
  renderLifePhaseEditModal();
}
function lifePhaseEditGrace(v) { if (!_phEdit) return; _phEdit.graceDays = Math.min(30, Math.max(0, Math.round(Number(v) || 0))); }
function lifePhaseEditWeekday(dayNo) {
  if (!_phEdit) return;
  const k = Math.round(Number(dayNo) || 0);
  if (k < 1 || k > 7) return;
  const arr = (_phEdit.weekdays || []).slice();
  const i = arr.indexOf(k);
  if (i >= 0) arr.splice(i, 1); else arr.push(k);
  arr.sort(function (a, b) { return a - b; });
  _phEdit.weekdays = arr;
  renderLifePhaseEditModal();
}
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
/* 新增任务的默认标题：空标题会显示成「（未命名）」，先给一句能改的占位 */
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
    id: 't_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    type: ty, title: _phDefaultTaskTitle(ty), text: '', prompt: '',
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
function lifePhaseAddTaskAll(type) {
  if (!_phEdit) return;
  const ty = ['text', 'write', 'focus', 'link'].indexOf(String(type)) >= 0 ? String(type) : 'focus';
  (_phEdit.days || []).forEach(function (day) {
    if (!day) return;
    if (!Array.isArray(day.tasks)) day.tasks = [];
    day.tasks.push({
      id: 't_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      type: ty, title: _phDefaultTaskTitle(ty), text: '', prompt: '',
      minutes: ty === 'focus' ? 25 : 0, url: '', required: true
    });
  });
  renderLifePhaseEditModal();
  showToast('已给 ' + (_phEdit.days || []).length + ' 天各加一条');
}
