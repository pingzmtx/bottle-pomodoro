// @layer: L1
/* ============================================================
 * 01eT · 计划卡 P4（白纸线卡 · P1 全量 + P2 宋体大标题）
 * 职责：只做「一条计划在列表里长什么样」的拼装（renderTodoRowHtml 尾部委托到这里）。
 *      方案真源：/workspace/段位页面改版方案.html #view-p4。
 *      结构：分类描边签 + 宋体标题 + 右上预计盒 → 警示/徽章行（象限·截止·提醒·实际）
 *            → 信息行（排期/搁置）→ 备注条 → 隔线 → 子任务进度/列表 → 🍅开始/👁今天先不看。
 * 红线：颜色一律走 10_tokens.css 的 --p4-* / 语义令牌（check_css_tokens 棘轮，裸色 0）；
 *      旧钩子（.todo-title-row/.todo-due-line/.todo-remind/.todo-extra-line/.tf-sub*）一个不少。
 * 函数索引（TOC）：todoTagCatStyle/todoCardP4EyeHtml/todoCardP4Html
 * ============================================================ */

/* 分类描边签（P4 .p1-cat）：白底 + currentColor 描边，不用整块色底。
   颜色仍按标签文本散列取任务色板（同一标签永远同色）。 */
function todoTagCatStyle(tag) {
  if (!tag) return '';
  const hex = (typeof window.tbTagColorOfText === 'function') ? window.tbTagColorOfText(tag) : '';
  if (!hex) return '';
  return 'color:' + hex + ';border-color:' + hex + ';';
}

/* 底部「👁 今天先不看」：和设置面板里的眼睛同一套数据（t.eyesOff = 今天的日期串）。
   data-act 走事件委托（不写内联 onclick），data-stop 阻止冒泡触发行展开。 */
function todoCardP4EyeHtml(t) {
  const idJson = escapeHtml(JSON.stringify(t.id == null ? '' : t.id));
  const on = (typeof todoEyesOff === 'function' && typeof _todoEyesDay === 'function')
    ? !!todoEyesOff(t, _todoEyesDay()) : false;
  const tip = on ? '再点一下取消「今天先不看」'
    : '今天先不看这条：只影响今天，明天自动回来，不记完成、不改下次到期';
  return '<button class="p1-more' + (on ? ' is-on' : '') + '" data-act="toggleTodoEyesOff" data-act-args=\'[' + idJson +
    ']\' data-stop="1" title="' + escapeHtml(tip) + '" aria-pressed="' + (on ? 'true' : 'false') + '">👁 ' +
    (on ? '已标今天不看' : '今天先不看') + '</button>';
}

/* 卡片拼装。parts 来自 ui_todo.js 的 renderTodoRowHtml（它算好排期/提醒/实际/子任务/展开面板）：
   isExpanded / isEditing / repBadge / dueHtml / remindHtml / actualHtml / pomoText / spentTxt /
   gapHtml / previewHtml / segInline / subsListHtml / subProgHtml / beginBtn / arrow /
   viewPanel / editPanel / skippedToday / sortBy */
function todoCardP4Html(t, p) {
  p = p || {};
  const isExpanded = !!p.isExpanded;
  const tDone = !!t.done;
  const _idArg = idArg(t.id);
  const _sid = escapeHtml(String(t.id == null ? '' : t.id));
  /* 左侧 4px 色线：优先用分类标签的散列色（与描边签同色，方案 P4 的 --pc）；
     没标签再退回日程网格里的任务色；都没有用主色。卡面一律纯白（不再铺 10% 整卡底色）。 */
  const _pc = (t.tag && typeof window.tbTagColorOfText === 'function') ? window.tbTagColorOfText(t.tag) : '';
  const _tb = (!_pc && t.tbColor && typeof window.tbColorOfId === 'function') ? window.tbColorOfId(t.id) : '';
  const _style = '--pc:' + (_pc || _tb || 'var(--primary)') + ';';

  /* —— 第一行：分类签 + 宋体标题（重复只留 🔄 符号，说明在 title/aria 里）+ 右上预计盒 —— */
  const _tag = t.tag
    ? '<span class="todo-tag p1-cat" style="' + todoTagCatStyle(t.tag) + '">' + escapeHtml(t.tag) + '</span>'
    : '';
  const _doneHM = (tDone && t.doneAt) ? fmtStampHM(t.doneAt) : '';
  const _est = tDone
    ? '<span class="p1-est ok">✅ ' + escapeHtml(_doneHM || '已完成') + '</span>'
    : (p.pomoText ? '<span class="p1-est" title="预计番茄数">预计 <b>' + escapeHtml(p.pomoText) + '</b></span>' : '');
  const _top = '<div class="todo-title-row p1-top"><div class="p1-main">' + _tag +
    '<div class="todo-text p1-title song">' + escapeHtml(t.title) + (p.repBadge || '') + '</div></div>' + _est + '</div>';

  /* —— 第二行：警示/徽章行（红=逾期、琥珀=今天截止、橙=提醒、深青=象限，全在这一排）—— */
  const _bd = [];
  const _quad = quadBadgeHtml(t);
  if (_quad) _bd.push(_quad);
  if (p.dueHtml) _bd.push(p.dueHtml);
  if (p.remindHtml) _bd.push(p.remindHtml);
  if (p.actualHtml) _bd.push(p.actualHtml);
  if (tDone) {
    if (p.pomoText) _bd.push('<span class="p1-mini">预计 <b>' + escapeHtml(p.pomoText) + '</b></span>');
    const _actP = Number(t.actualPomodoros) || 0;
    if (_actP > 0 && typeof formatPomodoros === 'function') {
      _bd.push('<span class="p1-mini">⌚ 实际 <b>' + escapeHtml(formatPomodoros(_actP)) + '</b></span>');
    }
  }
  if (p.spentTxt) _bd.push('<span class="p1-mini">⌚ ' + escapeHtml(p.spentTxt) + '</span>');
  const _badges = _bd.length ? '<div class="p1-badges">' + _bd.join('') + '</div>' : '';

  /* —— 第三行：元信息（排期在前、搁置在后；没有就整行不出）—— */
  const _info = (p.segInline || p.gapHtml)
    ? '<div class="p1-info">' + (p.segInline || '') + (p.gapHtml || '') + '</div>' : '';

  /* —— 备注条 / 隔线 / 子任务进度 + 列表（折叠态才有；展开态由 viewPanel 自己带）—— */
  const _preview = p.previewHtml || '';
  const _subBlock = (!isExpanded && (p.subProgHtml || p.subsListHtml))
    ? '<div class="p1-div"></div>' + (p.subProgHtml || '') + (p.subsListHtml || '') : '';

  /* —— 底部操作行：🍅 开始（唯一开专注入口）+ 👁 今天先不看；已完成不显示 —— */
  const _foot = (!tDone && !isExpanded)
    ? '<div class="p1-foot">' + (p.beginBtn || '') + todoCardP4EyeHtml(t) + '</div>' : '';

  return '<div class="todo-item p1-card' + (tDone ? ' done' : '') + (p.skippedToday ? ' skipped' : '') +
    '" data-id="' + _sid + '" style="' + _style + '" draggable="' + (p.sortBy === 'manual' ? 'true' : 'false') +
    '" title="' + (p.sortBy === 'manual' ? '可拖拽排序' : '') + '">' +
    '<div class="todo-checkbox ' + (tDone ? 'checked' : '') + '" onclick="toggleTodo(' + _idArg + ')">' + SUB_CB_SVG + '</div>' +
    '<div class="todo-content" onclick="todoRowTap(' + _idArg + ', event)">' +
      _top + _badges + _info + _preview + _subBlock + _foot +
    '</div>' + (p.arrow || '') +
    '<div class="todo-detail-expanded ' + (isExpanded ? 'show' : '') + '">' + (p.viewPanel || '') + (p.editPanel || '') + '</div>' +
  '</div>';
}
