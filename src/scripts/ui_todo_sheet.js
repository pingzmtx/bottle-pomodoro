// @layer: L1
/* ============================================================
 * 01eS · 计划详情抽屉（方案 A 落地：底部弹出式抽屉 + 全部 / 分类页签）
 * 职责：把展开态（只读 .tf-view / 编辑 .tf-edit）做成从底部弹出的全高抽屉：
 *      顶部抓手 + 标题 + 完成/关闭 + 页签，中部滚动卡片，底部固定操作栏。
 *      皮肤对齐 #addTodoModal 的 ats-* 卡片；文字/按钮全部沿用旧 DOM 钩子
 *      （.tf-*、todo_* id、data-act），不丢任何一个现有功能。
 * 页签：全部（默认，全部内容）/ 子任务 / 时间（排期·提醒·重复·日历·闹钟）/ 更多（属性与操作）。
 * 关键取舍：
 *   · 抽屉用 position:fixed 贴在行内节点上（不改 DOM 归属，旧测试仍能在 .todo-item 里找到它）；
 *   · 页签切换只改根节点的 data-tab（CSS 显隐），**不重绘 DOM** → 正在输入的内容不丢；
 *   · 所有分区始终留在 DOM 里（隐藏≠销毁），forceSaveTodoDetail 照旧读得到每个输入框；
 *   · 子任务输入常驻 + 草稿表（_todoSubDrafts）：任何离开动作前由 todoSubCommit 自动入列。
 * 函数索引（TOC）：todoSheetTabOf/todoSheetTab/todoSheetTabsHtml/todoSubDraftGet/todoSubDraftSet/todoSubDraftClear/todoSheetClose/todoSheetDone/todoSubCommit/todoSubDraftFlush/todoSheetHeadHtml/todoSheetTitleSync（+3 更多）
 * ============================================================ */

/* 每个计划当前停在哪个页签（内存态；收起再展开仍保留，刷新回「全部」） */
var _todoSheetTabs = {};
/* 子任务输入草稿：切页签 / 意外重绘 / 失焦自动入列都不丢字 */
var _todoSubDrafts = {};

function todoSheetTabOf(id) {
  var k = _todoSheetTabs[String(id)];
  return (k === 'subs' || k === 'time' || k === 'more') ? k : 'all';
}

/* 页签切换：只改 data-tab + on 高亮，不重建 DOM（输入焦点与草稿原样保留）。
   data-act 传入 (id, tab)，与 check_act_targets 的顶层声明口径一致。 */
function todoSheetTab(id, tab) {
  var next = (tab === 'subs' || tab === 'time' || tab === 'more') ? tab : 'all';
  _todoSheetTabs[String(id)] = next;
  var row = document.querySelector('.todo-item[data-id="' + String(id).replace(/"/g, '\\"') + '"]');
  if (!row) return;
  var sheet = row.querySelector('.tf-sheet');
  if (sheet) sheet.setAttribute('data-tab', next);
  var tabs = row.querySelectorAll('.tf-tab');
  for (var i = 0; i < tabs.length; i++) {
    var on = tabs[i].getAttribute('data-tab-key') === next;
    tabs[i].classList.toggle('on', on);
    tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
  }
  var body = row.querySelector('.tf-sheet-body');
  if (body && body.scrollTop) body.scrollTop = 0;
}

function todoSheetTabsHtml(t) {
  var cur = todoSheetTabOf(t.id);
  var argsBase = escapeHtml(JSON.stringify(t.id == null ? '' : t.id));
  var defs = [['all', '全部'], ['subs', '子任务'], ['time', '时间'], ['more', '更多']];
  var h = '<div class="tf-tabs" role="tablist" aria-label="计划详情分类">';
  defs.forEach(function (d) {
    var on = d[0] === cur;
    h += '<button type="button" class="tf-tab' + (on ? ' on' : '') + '" role="tab" aria-selected="' +
      (on ? 'true' : 'false') + '" data-tab-key="' + d[0] + '" data-stop="1" data-act="todoSheetTab" ' +
      'data-act-args=\'[' + argsBase + ',"' + d[0] + '"]\'>' + d[1] + '</button>';
  });
  return h + '</div>';
}

/* ---------- 子任务草稿：输入即存、离开即入列 ---------- */
function todoSubDraftGet(id) {
  return _todoSubDrafts[String(id)] || '';
}
function todoSubDraftSet(id, v) {
  _todoSubDrafts[String(id)] = String(v == null ? '' : v);
}
function todoSubDraftClear(id) {
  try { delete _todoSubDrafts[String(id)]; } catch (e) { _todoSubDrafts[String(id)] = ''; }
}

/* 只读态关闭（不保存、不收起编辑态） */
function todoSheetClose(id) {
  try { delete expandedTodos[id]; } catch (e) { expandedTodos[id] = false; }
  try { delete editingTodos[id]; } catch (e2) { editingTodos[id] = false; }
  try { if (typeof renderTodos === 'function') renderTodos(); } catch (e3) { if (window.__silent) window.__silent(e3, 'todo_sheet:close'); }
}

/* 「完成」= 保存全部输入 + 草稿入列 + 收起整个抽屉（不是退回只读态）。 */
function todoSheetDone(id) {
  if (typeof todoSubCommit === 'function') todoSubCommit(id);
  try { if (typeof forceSaveTodoDetail === 'function') forceSaveTodoDetail(id, true); } catch (e) { if (window.__silent) window.__silent(e, 'todo_sheet:done'); }
  try { delete expandedTodos[id]; } catch (e2) { expandedTodos[id] = false; }
  try { delete editingTodos[id]; } catch (e3) { editingTodos[id] = false; }
  try { if (typeof renderTodos === 'function') renderTodos(); } catch (e4) { if (window.__silent) window.__silent(e4, 'todo_sheet:doneRender'); }
  if (typeof showToast === 'function') showToast('已保存');
}

/* 把草稿真正加成子任务：先落盘其它字段，再入列（addTodoSub 内部会 save + render）。
   这样「输完不点添加，直接点完成/收起/切页签/失焦」都不会把字弄丢。 */
function todoSubCommit(id) {
  var k = String(id);
  var inp = document.getElementById('todo_sub_input_' + id);
  var v = todoSubDraftGet(k);
  if (!v && inp) v = String(inp.value || '');
  v = String(v || '').trim();
  if (!v) { if (inp && inp.value) { inp.value = ''; } todoSubDraftClear(k); return false; }
  todoSubDraftClear(k);
  if (inp) inp.value = '';
  try { if (typeof forceSaveTodoDetail === 'function') forceSaveTodoDetail(id, true); } catch (e) { if (window.__silent) window.__silent(e, 'todo_sheet:subCommit'); }
  if (typeof addTodoSub === 'function') addTodoSub(id, v);
  return true;
}
/* 失焦兜底：延迟 220ms 再提交 —— 让「点完成 / 点其它按钮」这类点击先走完，
   避免在 blur 里同步重绘把正要点的按钮换掉（点了没反应）。 */
function todoSubDraftFlush(id) {
  setTimeout(function () { todoSubCommit(id); }, 220);
}

/* 抽屉顶部：抓手 + 标题（居中）+ 完成/关闭 + 页签（全部/子任务/时间/更多） */
function todoSheetHeadHtml(t, isEditing) {
  var args = escapeHtml(JSON.stringify(t.id == null ? '' : t.id));
  var title = String(t.title == null ? '' : t.title).trim() || '未命名计划';
  var right = isEditing
    ? '<button type="button" class="tf-sheet-done" data-act="todoSheetDone" data-act-args=\'[' + args + ']\' data-stop="1">完成</button>'
    : '<button type="button" class="tf-sheet-x" data-act="todoSheetClose" data-act-args=\'[' + args + ']\' data-stop="1" aria-label="关闭">✕</button>';
  return '<div class="tf-sheet-head">' +
    '<div class="tf-sheet-grab" aria-hidden="true"></div>' +
    '<div class="tf-sheet-nav">' +
      '<span class="tf-sheet-sp"></span>' +
      '<div class="tf-sheet-title">' + escapeHtml(title) + '</div>' +
      right +
    '</div>' +
    todoSheetTabsHtml(t) +
  '</div>';
}

/* 标题输入时顺手同步抽屉顶部标题（不触发重绘） */
function todoSheetTitleSync(v) {
  try {
    var els = document.querySelectorAll('.tf-sheet .tf-sheet-title');
    var txt = String(v == null ? '' : v).trim() || '未命名计划';
    for (var i = 0; i < els.length; i++) els[i].textContent = txt;
  } catch (e) { if (window.__silent) window.__silent(e, 'todo_sheet:title'); }
}

/* ---------- 只读态（展开 · 未点编辑） ---------- */
function todoSheetViewHtml(t, c) {
  if (!c || !c.isExpanded || c.isEditing) return '';
  var tab = todoSheetTabOf(t.id);
  var args = escapeHtml(JSON.stringify(t.id == null ? '' : t.id));
  var rp = c.rpRule;
  var meta = '<div class="tf-view-meta">' +
    '<span class="tf-meta-item' + (t.remindAt && !t.reminded ? ' on' : '') + '">⏰ ' +
      (t.remindAt ? escapeHtml(fmtClockHM(String(t.remindAt).replace('T', ' '))) : '未设提醒/开始') + '</span>' +
    ((typeof planSysAlarmBtn === 'function') ? planSysAlarmBtn(t) : '') +
    '<span class="tf-meta-item">🏷 ' + (t.tag ? escapeHtml(t.tag) : '无标签') + '</span>' +
    '<span class="tf-meta-item' + (rp ? ' on' : '') + '" title="' + (rp && rp.until ? '重复到 ' + rp.until + ' 为止' : '一直重复') +
      (rp && rp.subsMode === 'clear' ? ' · 次日子任务清空' : (rp && rp.subsMode === 'clearDone' ? ' · 次日子任务只留未完成' : ' · 次日子任务全部重置')) +
      '">🔄 ' + (rp ? todoRepeatLabel(rp) : '不重复') +
      (rp && rp.subsMode === 'clear' ? ' · 子任务次日清空' : (rp && rp.subsMode === 'clearDone' ? ' · 子任务次日只留未完成' : '')) +
      (c.skippedToday ? ' · 本次已跳过' : '') + '</span>' +
    '<span class="tf-meta-item" title="任务的预计番茄数">预计 ' + (c.estPomos > 0 ? formatPomodoros(c.estPomos) : '未设') + '</span>' +
    '<span class="tf-meta-item' + (c.est.auto ? ' on' : '') + '"' + (rp ? ' title="重复计划的结束时刻跟着模板走，没有固定日期"' : '') + '>🏁 ' +
      (c.est.end ? escapeHtml(rp ? ((c.est.end.split(' ')[1] || c.est.end) + '（每次）') : c.est.end) : '未设结束') + '</span>' +
    '</div>';
  var eyesOn = (typeof todoEyesOff === 'function' && typeof _todoEyesDay === 'function') ? todoEyesOff(t, _todoEyesDay()) : false;
  var actions = '<div class="tf-actions tf-actions--view">' + (c.beginBtn || '') +
    ((typeof planSysCalBtn === 'function') ? planSysCalBtn(t) : '') +
    ((rp && c.rpDue && !c.skippedToday)
      ? '<button class="btn-small" data-act="skipTodoOccurrence" data-act-args=\'[' + args + ']\' data-stop="1" title="今天不做，推到下次；不记完成、不计番茄">⏭ 跳过本次</button>'
      : '') +
    '<button class="btn-small tf-eye' + (eyesOn ? ' is-on' : '') + '" data-act="toggleTodoEyesOff" data-act-args=\'[' + args + ']\' data-stop="1" title="' +
      (eyesOn ? '再点一下取消「今天先不看」' : '今天先不看这条：只影响今天，明天自动回来，不记完成') + '" aria-pressed="' + (eyesOn ? 'true' : 'false') + '">👁</button>' +
    '<button class="btn-small tf-settings-btn" data-act="toggleTodoEdit" data-act-args=\'[' + args + ']\' data-stop="1">⚙ 设置</button>' +
    '</div>';
  return '<div class="tf-sheet-backdrop" data-act="todoSheetClose" data-act-args=\'[' + args + ']\' data-stop="1"></div>' +
    '<div class="tf-view tf-sheet" data-tab="' + tab + '" role="dialog" aria-modal="true" aria-label="计划详情">' +
    todoSheetHeadHtml(t, false) +
    '<div class="tf-sheet-body">' +
      '<section class="tf-sec tf-sec--base" data-g="base">' +
        '<div class="tf-view-note"><div class="tf-note-txt' + (t.detail ? '' : ' tf-view-note--empty') + '">' +
          (t.detail ? escapeHtml(t.detail) : '还没有备注，点下面「设置」补一条') + '</div></div>' +
      '</section>' +
      '<section class="tf-sec" data-g="subs">' +
        '<div class="tf-sec-title">子任务</div>' + (c.subProgHtml || '') + (c.subsListHtml || '') + (c.subsAddHtml || '') +
      '</section>' +
      '<section class="tf-sec" data-g="time">' +
        '<div class="tf-sec-title">排期与提醒</div>' + (c.segView || '') +
      '</section>' +
      '<section class="tf-sec tf-sec--more" data-g="more">' +
        '<div class="tf-sec-title">属性</div>' + meta +
      '</section>' +
    '</div>' +
    '<div class="tf-sheet-foot">' + actions + '</div>' +
  '</div>';
}

/* ---------- 编辑态（展开 · 设置） ---------- */
function todoSheetEditHtml(t, c) {
  if (!c || !c.isEditing) return '';
  var tab = todoSheetTabOf(t.id);
  var args = escapeHtml(JSON.stringify(t.id == null ? '' : t.id));
  var isRep = !!normTodoRepeat(t.repeat);
  var rpLabelTxt = isRep ? todoRepeatLabel(t.repeat) : '';

  /* —— 排期 chip（一字不改沿旧口径：一次性写完整年月日，重复模板段只写时分） —— */
  var blockChips = todoBlocksOf(t, appData.settings).map(function (b) {
    var sm = tbHHMMToMin(b.start), em = tbHHMMToMin(b.end);
    var hhmm = (sm == null ? '' : tbMinLabel(sm)) + '–' + (em == null ? '' : tbMinLabel(em));
    var txt = isRep ? hhmm : b.start.slice(0, 10) + ' ' + hhmm;
    var title = isRep
      ? '重复规则的默认排期（' + rpLabelTxt + '）：' + hhmm + '。要改某一天，用下面的「单日」。'
      : escapeHtml(b.start) + ' – ' + escapeHtml(b.end);
    return '<span class="tf-chip tf-chip--block" title="' + escapeHtml(title) + '">' + escapeHtml(txt) +
      '<b class="tf-chip-x" role="button" tabindex="0" aria-label="删除这一段" title="' +
      (isRep ? '删除这一段（所有重复日都不再排这一段）' : '删除这一段') +
      '" data-act="todoBlockRemove" data-act-args=\'[' + args + ',' + escapeHtml(JSON.stringify(b.start)) + ']\' data-stop="1">×</b></span>';
  }).join('');

  /* —— 单日覆盖（dayPlan）：只给重复计划；预填模板首段 —— */
  var dpAll = todoDayPlanNormAll(t);
  var dpDays = Object.keys(dpAll);
  var dpTpl0 = (todoBlocksOf(t, appData.settings) || [])[0];
  var dpTplS = dpTpl0 ? (tbMinToHHMM(tbHHMMToMin(dpTpl0.start)) || '19:00') : '19:00';
  var dpTplE = dpTpl0 ? (tbMinToHHMM(tbHHMMToMin(dpTpl0.end)) || '20:00') : '20:00';
  var dpChips = dpDays.map(function (ds) {
    var segsTxt = dpAll[ds].map(function (b) {
      var s1 = tbHHMMToMin(b.start), e1 = tbHHMMToMin(b.end);
      return (s1 == null ? '' : tbMinToHHMM(s1)) + '–' + (e1 == null ? '' : tbMinToHHMM(e1));
    }).join(' / ');
    return '<span class="tf-chip tf-chip--dayplan" title="这一天单独排：' + escapeHtml(segsTxt) + '；改它不影响别的日子">📌 ' + ds.slice(5) + ' ' +
      escapeHtml(segsTxt) +
      '<b class="tf-chip-x" role="button" tabindex="0" aria-label="恢复这一天的默认排期" title="恢复这一天的默认排期" ' +
      'data-act="tbDayPlanClear" data-act-args=\'[' + args + ',' + escapeHtml(JSON.stringify(ds)) + ']\' data-stop="1">×</b></span>';
  }).join('');
  var dpDefaultDate = /^\d{4}-\d{2}-\d{2}$/.test(String(c.viewDate || '')) ? c.viewDate : getTodayStr();
  var dayPlanRow = isRep
    ? '<div class="tf-row">' +
        '<div class="tf-label">单日</div>' +
        '<div>' +
          '<div class="tf-chips">' + (dpChips || '<span class="tf-chip tf-chip--muted">还没有哪一天单独排过</span>') + '</div>' +
          '<div class="tf-dp-form">' +
            '<input class="tf-input tf-input--date" type="date" id="todo_dp_date_' + t.id + '" value="' + dpDefaultDate + '" title="哪一天要不一样">' +
            '<div class="tf-dp-line">' +
              '<input class="tf-input tf-input--time" type="time" id="todo_dp_start_' + t.id + '" value="' + dpTplS + '" title="这天从几点开始">' +
              '<span class="tf-dp-dash">–</span>' +
              '<input class="tf-input tf-input--time" type="time" id="todo_dp_end_' + t.id + '" value="' + dpTplE + '" title="这天到几点结束">' +
            '</div>' +
            '<div class="tf-dp-line">' +
              '<button class="btn-small tf-btn-sm" data-act="tbDayPlanApply" data-act-args=\'[' + args + ']\' data-stop="1" title="把这段时间排到这一天：这天的排期整组换成这个时间，模板和别的日子都不动。">排到这天</button>' +
              '<button class="btn-small tf-btn-sm tf-btn-sm--gap" data-act="tbDayPlanArm" data-act-args=\'[' + args + ']\' data-stop="1" title="不用手输：去日程表点两格，那一天就按你点的那段排（只改你点的那天）">在日程表选</button>' +
            '</div>' +
          '</div>' +
          '<div class="tf-hint tf-hint--sm">只改这一天，别的日子不动；点 📌 上的 × 恢复成模板时间。</div>' +
        '</div>' +
      '</div>'
    : '';

  var titleField = '<div class="tf-field">' +
    '<div class="tf-label">任务标题</div>' +
    '<input class="tf-input" type="text" id="todo_title_' + t.id + '" maxlength="40" value="' + escapeHtml(t.title || '') +
      '" placeholder="要做什么" oninput="scheduleTodoAutoSave(' + idArg(t.id) + ');todoSheetTitleSync(this.value)">' +
    '</div>';
  var detailField = '<div class="tf-field">' +
    '<div class="tf-label">详情备注</div>' +
    '<textarea id="todo_detail_' + t.id + '" placeholder="写点细节…（边写边自动保存）" oninput="scheduleTodoAutoSave(' + idArg(t.id) + ')">' +
      escapeHtml(t.detail || '') + '</textarea>' +
    '</div>';

  /* —— 第一张「排期与提醒」卡 —— */
  var schedSec =
    '<div class="tf-row">' +
      '<div class="tf-label">排期</div>' +
      '<div>' +
        '<div class="tf-chips">' + blockChips +
          (t.done ? '' : '<span class="tf-chip tf-chip--action" data-act="todoExtraArm" data-act-args=\'[' + args + ']\' data-stop="1" title="收起设置，在日程表上点两格选一段；点完自动回来">＋ 加一段排期</span>') +
        '</div>' +
        '<div class="tf-hint tf-hint--sm">' + (isRep
          ? escapeHtml(rpLabelTxt) + '都按这个时间来；某一天不一样，用下面的「单日」。'
          : '一段一段加起来，就是这条计划要占的几块时间；排完在这里列出来。') + '</div>' +
      '</div>' +
    '</div>' +
    dayPlanRow +
    '<div class="tf-field">' +
      '<div class="tf-label">最晚完成日</div>' +
      '<input class="tf-input" type="date" id="todo_deadline_' + t.id + '" value="' + (t.deadline || '') + '" oninput="scheduleTodoAutoSave(' + idArg(t.id) + ')">' +
    '</div>' +
    '<div class="tf-field">' +
      '<div class="tf-label">提醒</div>' +
      '<input class="tf-input" type="datetime-local" id="todo_remind_' + t.id + '" value="' + dtToInput(t.remindAt) +
        '" title="到点响一声；和下面的排期没有关系，删掉排期也不会取消提醒" oninput="scheduleTodoAutoSave(' + idArg(t.id) + ')">' +
    '</div>';

  /* —— 第二张「重复 · 日历 · 闹钟」卡 —— */
  var repSec =
    '<div class="tf-row">' +
      '<div class="tf-label">重复周期</div>' +
      '<div>' + repeatUIHtml('todo_' + t.id + '_', t.repeat, t.id) + '</div>' +
    '</div>' +
    '<div class="tf-row">' +
      '<div class="tf-label">日历</div>' +
      '<div class="tf-chips">' + ((typeof planSysCalBtn === 'function') ? planSysCalBtn(t) : '') + '</div>' +
    '</div>' +
    ((typeof todoAlarmPanelHtml === 'function') ? todoAlarmPanelHtml(t) : '');

  var moreSec =
    '<div class="tf-row">' +
      '<div class="tf-label">标签</div>' +
      '<div class="tf-chips">' +
        '<input class="tf-input tf-input--chip" type="text" id="todo_tag_' + t.id + '" maxlength="8" value="' +
          escapeHtml(t.tag || '').replace(/"/g, '&quot;') + '" placeholder="+ 标签" oninput="liveTagPreview(' + idArg(t.id) +
          ', this.value);scheduleTodoAutoSave(' + idArg(t.id) + ')">' +
        '<div class="todo-used-tags" id="todo_used_tags_' + t.id + '"></div>' +
      '</div>' +
    '</div>' +
    '<div class="tf-row">' +
      '<div class="tf-label">四象限</div>' +
      quadChipsHtml(t.quad, 'setTodoQuad(' + idArg(t.id) + ',') +
    '</div>' +
    ((typeof lifeGoalPickerHtml === 'function')
      ? '<div class="tf-row"><div class="tf-label">目标</div><div class="tf-chips">' + lifeGoalPickerHtml(t.id, t.lifeGoalId) + '</div></div>'
      : '') +
    '<div class="tf-row">' +
      '<div class="tf-label">番茄</div>' +
      '<div class="tf-chips">' +
        (c.pomoSteps || ADD_TODO_POMO_STEPS).map(function (n) {
          return '<span class="tf-chip' + (Number(t.pomodoros) === n ? ' on' : '') + '" onclick="setTodoPomoQuick(' + idArg(t.id) + ',' + n + ')">' + n + '</span>';
        }).join('') +
        '<input class="tf-input tf-input--num" type="number" id="todo_pomo_' + t.id + '" min="0" max="999" step="0.5" value="' +
          (t.pomodoros !== null && t.pomodoros !== undefined ? t.pomodoros : '') + '" placeholder="0" oninput="scheduleTodoAutoSave(' + idArg(t.id) + ')">' +
        '<span class="tf-unit">个🍅</span>' +
      '</div>' +
    '</div>';

  var eyesOn = (typeof todoEyesOff === 'function' && typeof _todoEyesDay === 'function') ? todoEyesOff(t, _todoEyesDay()) : false;
  var opsParts = [];
  if (c.beginBtn) opsParts.push(c.beginBtn);
  if (c.rpRule && c.rpDue && !c.skippedToday) {
    opsParts.push('<button class="btn-small" data-act="skipTodoOccurrence" data-act-args=\'[' + args + ']\' data-stop="1" title="今天不做，推到下次；不记完成、不计番茄">⏭ 跳过本次</button>');
  }
  opsParts.push('<button class="btn-small tf-eye' + (eyesOn ? ' is-on' : '') + '" data-act="toggleTodoEyesOff" data-act-args=\'[' + args + ']\' data-stop="1" title="' +
    (eyesOn ? '再点一下取消「今天先不看」' : '今天先不看这条：只影响今天，明天自动回来，不记完成') + '" aria-pressed="' + (eyesOn ? 'true' : 'false') + '">👁 ' + (eyesOn ? '取消今天不看' : '今天先不看') + '</button>');
  var opsSec = '<section class="tf-sec" data-g="more">' +
    '<div class="tf-sec-title">快捷操作</div>' +
    '<div class="tf-ops-grid">' + opsParts.join('') + '</div>' +
  '</section>';

  var footHtml = '<div class="tf-actions tf-actions--foot">' +
    '<span class="todo-move">' +
      '<button class="btn-small move-btn" data-act="moveTodo" data-act-args=\'[' + args + ',-1]\' data-stop="1" title="上移">↑</button>' +
      '<button class="btn-small move-btn" data-act="moveTodo" data-act-args=\'[' + args + ',1]\' data-stop="1" title="下移">↓</button>' +
    '</span>' +
    '<span class="tf-actions-gap"></span>' +
    '<button class="btn-small btn-danger tf-del-btn" data-act="showDeleteConfirm" data-act-args=\'[' + args + ']\' data-stop="1">删除</button>' +
    '<button class="btn-small tf-done-btn" data-act="todoSheetDone" data-act-args=\'[' + args + ']\' data-stop="1">完成</button>' +
  '</div>';

  return '<div class="tf-sheet-backdrop" data-act="todoSheetDone" data-act-args=\'[' + args + ']\' data-stop="1"></div>' +
    '<div class="tf-edit tf-sheet" data-tab="' + tab + '" role="dialog" aria-modal="true" aria-label="编辑计划">' +
    todoSheetHeadHtml(t, true) +
    '<div class="tf-sheet-body">' +
      '<section class="tf-sec tf-sec--base" data-g="base">' + titleField + detailField + '</section>' +
      '<section class="tf-sec" data-g="subs">' +
        '<div class="tf-sec-title">子任务</div>' + (c.subProgHtml || '') + (c.subsListHtml || '') + (c.subsAddHtml || '') +
      '</section>' +
      '<section class="tf-sec" data-g="time"><div class="tf-sec-title">排期与提醒</div>' + schedSec + '</section>' +
      '<section class="tf-sec" data-g="time"><div class="tf-sec-title">重复 · 日历 · 闹钟</div>' + repSec + '</section>' +
      '<section class="tf-sec" data-g="more"><div class="tf-sec-title">属性</div>' + moreSec + '</section>' +
      opsSec +
    '</div>' +
    '<div class="tf-sheet-foot">' + footHtml + '</div>' +
  '</div>';
}

/* 入口：ui_todo.js 的 renderTodoRowHtml 调它拿 viewPanel / editPanel */
function todoSheetHtml(t, ctx) {
  return {
    viewPanel: todoSheetViewHtml(t, ctx),
    editPanel: todoSheetEditHtml(t, ctx)
  };
}
