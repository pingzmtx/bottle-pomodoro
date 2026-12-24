// @layer: L1
/* ============================================================
 * 01eX · 「＋ 新增计划」弹窗的后来功能补齐（写进日历 / 手机闹钟 / 人生目标）
 * 职责：给 #addTodoModal 补上：
 *   1. 📅 写进系统日历（勾选 → 保存后自动调 planSysCal）
 *   2. ⏰ 保存后加到手机闹钟（默认带出提醒时间 + 第一段排期开始，可自定义多个 → 保存后 todoAlarmSetAll）
 *   3. 人生目标（chips 单选，落到 newTodo.lifeGoalId）
 * 状态全在内存：openAddTodoModal → addTodoExtReset()；confirmAddTodo → addTodoExtRead()
 * 函数索引（TOC）：addTodoTab/addTodoExtReset/addTodoExtDefaults/push/addTodoExtEffective/addTodoExtAlarmOn/addTodoExtAlarmAt/addTodoExtAlarmAdd/addTodoExtAlarmUse/addTodoExtAlarmRemove/renderAddTodoAlarmList/addTodoExtSyncCap（+7 更多）
 *   addTodoExtAlarmOn/addTodoExtAlarmAt/addTodoExtAlarmRemove/renderAddTodoAlarmList/
 *   addTodoExtAlarmAdd/addTodoExtAlarmUse/addTodoExtSyncCap/
 *   renderAddTodoGoal/addTodoExtSetGoal/addTodoExtRead/addTodoExtApply
 * ============================================================ */

/* null = 用默认候选（提醒时间 + 排期开始）；数组 = 用户增删后的明确清单 */
var _addTodoAlarmExplicit = null;
var _addTodoExtGoal = null;
var _addTodoAlarmTyped = '';

/* 弹窗页签：all（全部）/ base（基础）/ more（属性）/ time（时间）；默认 all，像以前一样一进来就看到全部字段 */
var _addTodoTab = 'all';
function addTodoTab(tab) {
  var k = (tab === 'all' || tab === 'time' || tab === 'more') ? tab : 'base';
  _addTodoTab = k;
  var sheet = document.querySelector('#addTodoModal .ats-sheet');
  if (!sheet) return;
  sheet.setAttribute('data-tab', k);
  var tabs = sheet.querySelectorAll('.ats-tab');
  for (var i = 0; i < tabs.length; i++) {
    var on = tabs[i].getAttribute('data-tab-key') === k;
    tabs[i].classList.toggle('on', on);
    tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
  }
  var body = sheet.querySelector('.ats-body');
  if (body) body.scrollTop = 0;
}

function addTodoExtReset() {
  _addTodoAlarmExplicit = null;
  _addTodoExtGoal = null;
  _addTodoAlarmTyped = '';
  addTodoTab('all');
  var on = document.getElementById('addTodoAlarmOn');
  if (on) on.checked = false;
  var cal = document.getElementById('addTodoCalCheck');
  if (cal) cal.checked = false;
  var inp = document.getElementById('addTodoAlarmInput');
  if (inp) inp.value = '';
  renderAddTodoAlarmList();
  renderAddTodoGoal();
  addTodoExtSyncCap();
}

/* 当前表单能推导出的默认闹钟时间：提醒框 → 排期第一段开始（与计划详情同一口径）。 */
function addTodoExtDefaults() {
  var out = [], seen = {};
  function push(v, src) {
    var at = (typeof todoAlarmNormAt === 'function') ? todoAlarmNormAt(v) : '';
    if (!at || seen[at]) return;
    seen[at] = 1;
    out.push({ at: at, src: src });
  }
  var rm = document.getElementById('addTodoRemind');
  if (rm && rm.value) push(rm.value, '提醒');
  var blocks = (typeof tbDraftExtraBlocks === 'function') ? tbDraftExtraBlocks() : [];
  if (blocks && blocks[0] && blocks[0].start) push(blocks[0].start, '排期');
  return out;
}

function addTodoExtEffective() {
  if (_addTodoAlarmExplicit) {
    var defs = addTodoExtDefaults();
    var srcOf = {};
    defs.forEach(function (x) { srcOf[x.at] = x.src; });
    return _addTodoAlarmExplicit.map(function (at) {
      return { at: at, src: srcOf[at] || '自定义' };
    });
  }
  return addTodoExtDefaults();
}

function addTodoExtAlarmOn() {
  var el = document.getElementById('addTodoAlarmOn');
  return !!(el && el.checked);
}

/* 加一个时间进清单（内部用）：校验未来 + 去重 + 上限 */
function addTodoExtAlarmAt(raw) {
  var at = (typeof todoAlarmNormAt === 'function') ? todoAlarmNormAt(raw) : '';
  if (!at) { if (typeof showToast === 'function') showToast('先选一个闹钟时间'); return false; }
  var now = (typeof planSysNow === 'function') ? planSysNow() : '';
  if (now && at <= now) { if (typeof showToast === 'function') showToast('这个时间已经过去了，选一个未来的时间'); return false; }
  var cur = addTodoExtEffective().map(function (x) { return x.at; });
  if (cur.indexOf(at) >= 0) { if (typeof showToast === 'function') showToast('这个时间已经在清单里了'); return false; }
  if (cur.length >= 12) { if (typeof showToast === 'function') showToast('最多加 12 个闹钟时间'); return false; }
  cur.push(at);
  _addTodoAlarmExplicit = cur;
  renderAddTodoAlarmList();
  return true;
}

function addTodoExtAlarmAdd() {
  var inp = document.getElementById('addTodoAlarmInput');
  var v = inp ? inp.value : _addTodoAlarmTyped;
  var ok = addTodoExtAlarmAt(v);
  if (ok) { _addTodoAlarmTyped = ''; if (inp) inp.value = ''; renderAddTodoAlarmList(); }
  return ok;
}

/* 「用提醒时间 / 用排期开始」快捷按钮（新增弹窗内直接读表单） */
function addTodoExtAlarmUse(kind) {
  var defs = addTodoExtDefaults();
  var want = (kind === 'remind') ? '提醒' : '排期';
  for (var i = 0; i < defs.length; i++) {
    if (defs[i].src === want) return addTodoExtAlarmAt(defs[i].at);
  }
  if (typeof showToast === 'function') showToast(kind === 'remind' ? '还没填提醒时间' : '还没排期（先填上面的开始/结束）');
  return false;
}

function addTodoExtAlarmRemove(at) {
  var cur = addTodoExtEffective().map(function (x) { return x.at; }).filter(function (x) { return x !== at; });
  _addTodoAlarmExplicit = cur;
  renderAddTodoAlarmList();
}

function renderAddTodoAlarmList() {
  var box = document.getElementById('addTodoAlarmBox');
  if (!box) return;
  var curInp = document.getElementById('addTodoAlarmInput');
  if (curInp) _addTodoAlarmTyped = curInp.value || '';
  var list = addTodoExtEffective();
  var now = (typeof planSysNow === 'function') ? planSysNow() : '';
  var rows = list.length
    ? list.map(function (x) {
        var past = !!now && x.at <= now;
        return '<span class="ats-alarm-item' + (past ? ' is-past' : '') + '" title="' + escapeHtml(x.at) + '">' +
          '<span class="ats-alarm-time">' + escapeHtml(String(x.at).slice(5)) + '</span>' +
          '<span class="ats-alarm-src">' + escapeHtml(x.src) + (past ? ' · 已过' : '') + '</span>' +
          '<b class="ats-alarm-x" role="button" tabindex="0" aria-label="移除这个闹钟时间" data-act="addTodoExtAlarmRemove" ' +
          'data-act-args=\'' + escapeHtml(JSON.stringify([x.at])) + '\' data-stop="1">×</b></span>';
      }).join('')
    : '<span class="ats-alarm-empty">还没填提醒/排期时间；可以在下面自己加一个时间</span>';
  var rmHas = !!(document.getElementById('addTodoRemind') && document.getElementById('addTodoRemind').value);
  var blkHas = !!(addTodoExtDefaults().some(function (x) { return x.src === '排期'; }));
  box.innerHTML =
    '<div class="ats-alarm-list">' + rows + '</div>' +
    '<div class="ats-alarm-add">' +
      '<input id="addTodoAlarmInput" class="ats-dt ats-alarm-in" type="datetime-local" value="' + escapeHtml(_addTodoAlarmTyped) + '" title="自定义一个闹钟时间">' +
      '<button type="button" class="ats-mini-btn" data-act="addTodoExtAlarmAdd" data-stop="1">＋ 加入</button>' +
    '</div>' +
    '<div class="ats-alarm-quick">' +
      (rmHas ? '<span class="ats-link" role="button" tabindex="0" data-act="addTodoExtAlarmUse" data-act-args=\'["remind"]\' data-stop="1">用提醒时间</span>' : '') +
      (blkHas ? '<span class="ats-link" role="button" tabindex="0" data-act="addTodoExtAlarmUse" data-act-args=\'["sched"]\' data-stop="1">用排期开始</span>' : '') +
    '</div>' +
    '<div class="ats-tip">勾选上面的「加到手机闹钟」才会在保存后设进系统时钟；系统时钟只能新建，改/删请到时钟 App 里操作。</div>';
}

/* 能力提示：能/不能写日历、能/不能加闹钟都写在对应行下面，不拿假开关骗人。 */
function addTodoExtSyncCap() {
  var hint = document.getElementById('addTodoExtCapHint');
  if (!hint || typeof planSysCap !== 'function') return;
  try {
    planSysCap(false).then(function (cap) {
      if (!cap || !cap.ready) return;
      var parts = [];
      if (!cap.calendar) parts.push('这台设备暂时不能写系统日历（没授权 / 没有可写日历）');
      if (!cap.alarm) parts.push('这台设备没有能新建闹钟的时钟应用');
      hint.textContent = parts.join('；');
      hint.style.display = parts.length ? '' : 'none';
    }, function () { });
  } catch (e) { if (window.__silent) window.__silent(e, 'todo_add_ext:cap'); }
}

/* ---------- 人生目标 chips ---------- */
function renderAddTodoGoal() {
  var box = document.getElementById('addTodoGoalBox');
  if (!box) return;
  var goals = (typeof lifeGoalsOf === 'function') ? lifeGoalsOf().filter(function (g) {
    return g && (g.status || 'active') === 'active' && g.horizon !== 'someday';
  }) : [];
  if (!goals.length) {
    box.innerHTML = '<span class="ats-tip">还没有目标 · 去「目标」页建一个</span>';
    return;
  }
  function chip(id, label, on) {
    return '<span class="ats-chip' + (on ? ' on' : '') + '" role="button" tabindex="0" data-act="addTodoExtSetGoal" ' +
      'data-act-args=\'' + escapeHtml(JSON.stringify([id])) + '\' data-stop="1">' + escapeHtml(label) + '</span>';
  }
  var h = chip(null, '不挂', !_addTodoExtGoal);
  goals.forEach(function (g) { h += chip(g.id, g.name || g.title || '目标', String(_addTodoExtGoal) === String(g.id)); });
  box.innerHTML = h;
}

function addTodoExtSetGoal(goalId) {
  _addTodoExtGoal = (goalId === null || goalId === undefined) ? null : goalId;
  renderAddTodoGoal();
}

/* confirmAddTodo 调用：读出这一单要带走的扩展数据 */
function addTodoExtRead() {
  var cal = document.getElementById('addTodoCalCheck');
  var list = addTodoExtEffective().map(function (x) { return x.at; });
  /* 只保留未来时间（过去的时间设闹钟没有意义） */
  var now = (typeof planSysNow === 'function') ? planSysNow() : '';
  if (now) list = list.filter(function (at) { return at > now; });
  return {
    writeCal: !!(cal && cal.checked),
    alarmOn: addTodoExtAlarmOn(),
    alarms: addTodoExtAlarmOn() ? list : [],
    goalId: _addTodoExtGoal,
    /* 草稿回填用：用户是否动过闹钟清单 */
    alarmsExplicit: _addTodoAlarmExplicit ? _addTodoAlarmExplicit.slice() : null
  };
}

/* 选段模式回来（草稿回填）：把用户之前增删过的闹钟清单与人生目标放回去 */
function addTodoExtApply(d) {
  if (!d) return;
  /* 从日程表选段回来 → 直接回到「时间」页签，刚选的段就在眼前 */
  if (d.blocks && d.blocks.length) addTodoTab('time');
  _addTodoAlarmExplicit = Array.isArray(d.alarmsExplicit) ? d.alarmsExplicit.slice() : null;
  _addTodoExtGoal = (d.goalId === undefined) ? null : d.goalId;
  var on = document.getElementById('addTodoAlarmOn');
  if (on && d.alarmOn) on.checked = true;
  var cal = document.getElementById('addTodoCalCheck');
  if (cal && d.writeCal) cal.checked = true;
  renderAddTodoAlarmList();
  renderAddTodoGoal();
}

/* 弹窗内联事件的小包装：勾选闹钟开关 / 提醒时间变化 → 刷新闹钟默认候选 */
function addTodoExtOnChange() {
  renderAddTodoAlarmList();
}
function addTodoExtRemindChanged() {
  renderAddTodoAlarmList();
}
