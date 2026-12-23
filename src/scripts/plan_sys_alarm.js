// @layer: L2
/* ============================================================
 * 01fA · 计划 → 手机闹钟（多时间 / 自定义时间）
 * 职责：把计划上的提醒时间、排期开始时间整理成一组「手机闹钟时间」，允许用户增删/自定义，
 *      并一次调用桥命令 `alarm.set`（payload.alarms[]）把多个闹钟交给系统时钟 App。
 * 数据：t.alarmTimes = ['YYYY-MM-DD HH:MM', ...]（用户增删/自定义后的完整清单；
 *      没有该字段 = 用默认推导：提醒时间 + 各段排期开始时间）。
 * 边界：
 *   · 系统时钟没有查/改/删 API，只能新建 —— 界面文案与 toast 都不承诺能删系统里已有的闹钟；
 *   · 一次最多 12 个（与原生 MAX_ALARMS 同口径），同一时刻自动去重；
 *   · 旧壳不认识 alarms 数组（回 err|bad_arg）→ 退回单条旧协议，只设第一个未来时间。
 * 函数索引（TOC）：todoAlarmNormAt/todoAlarmParse/todoAlarmDefaults/push/todoAlarmEffective/todoAlarmLabel/_todoAlarmShort/todoAlarmPanelHtml/_todoAlarmMaterialize/_todoAlarmSaveRepaint/_todoAlarmPush/todoAlarmUse（+3 更多）
 *   todoAlarmLabel/todoAlarmPanelHtml/todoAlarmUse/todoAlarmAdd/todoAlarmRemove/
 *   todoAlarmSetAll/todoAlarmEditHtml
 * ============================================================ */

var TODO_ALARM_MAX = 12;

/* 归一化成与 planSysKey 一致的 16 位 `YYYY-MM-DD HH:MM`；非法返回 ''。 */
function todoAlarmNormAt(v) {
  var s = (typeof normDT === 'function') ? normDT(v) : String(v == null ? '' : v).trim().replace('T', ' ');
  if (!s) return '';
  var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s);
  if (!m) return '';
  return m[1] + '-' + m[2] + '-' + m[3] + ' ' + m[4] + ':' + m[5];
}

/* `YYYY-MM-DD HH:MM` → {hour, minute}；非法/null。 */
function todoAlarmParse(at) {
  var s = todoAlarmNormAt(at);
  var m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(s);
  if (!m) return null;
  var hour = Number(m[4]), minute = Number(m[5]);
  if (!(hour >= 0 && hour <= 23) || !(minute >= 0 && minute <= 59)) return null;
  return { at: s, hour: hour, minute: minute };
}

/* 默认候选：提醒时间 → 各段排期开始时间（去重，保序）。 */
function todoAlarmDefaults(t) {
  var out = [], seen = {};
  function push(v, src) {
    var at = todoAlarmNormAt(v);
    if (!at || seen[at] || !todoAlarmParse(at)) return;
    seen[at] = 1;
    out.push({ at: at, src: src });
  }
  if (t && t.remindAt) push(t.remindAt, '提醒');
  if (t && typeof todoBlocksOf === 'function') {
    try {
      todoBlocksOf(t, appData && appData.settings).forEach(function (b) {
        if (b && b.start) push(b.start, '排期');
      });
    } catch (e) { if (window.__silent) window.__silent(e, 'todo_alarm:defaults'); }
  }
  return out;
}

/* 当前生效的闹钟清单（含来源标签）。t.alarmTimes 存在时以它为准（空数组 = 用户全删了）。 */
function todoAlarmEffective(t) {
  if (!t) return [];
  var defs = todoAlarmDefaults(t);
  var byAt = {};
  defs.forEach(function (x) { byAt[x.at] = x.src; });
  if (Array.isArray(t.alarmTimes)) {
    var out = [], seen = {};
    t.alarmTimes.forEach(function (v) {
      var at = todoAlarmNormAt(v);
      if (!at || seen[at] || !todoAlarmParse(at)) return;
      seen[at] = 1;
      out.push({ at: at, src: byAt[at] || '自定义' });
    });
    return out;
  }
  return defs;
}

function todoAlarmLabel(t) {
  var s = String((t && t.title) || '').trim();
  return s || '番茄专注提醒';
}

/* 页面文案里显示的时刻：只写 MM-DD HH:MM（短），title 里给完整串。 */
function _todoAlarmShort(at) {
  return String(at || '').slice(5);
}

/* 计划详情里的「手机闹钟」面板（编辑态渲染；与新增弹窗同一套交互：默认候选 + 自定义 + 一次设多个） */
function todoAlarmPanelHtml(t) {
  if (!t) return '';
  var id = t.id == null ? '' : t.id;
  var args = escapeHtml(JSON.stringify(id));
  var list = todoAlarmEffective(t);
  var now = planSysNow();
  var capReady = (typeof PLAN_CAP !== 'undefined') && PLAN_CAP && PLAN_CAP.ready;
  var noClock = capReady && !PLAN_CAP.alarm;
  var rows = list.length
    ? list.map(function (x) {
        var past = x.at <= now;
        return '<span class="tf-alarm-item' + (past ? ' is-past' : '') + '" title="' + escapeHtml(x.at) + '">' +
          '<span class="tf-alarm-time">' + escapeHtml(_todoAlarmShort(x.at)) + '</span>' +
          '<span class="tf-alarm-src">' + escapeHtml(x.src) + (past ? ' · 已过' : '') + '</span>' +
          '<b class="tf-chip-x" role="button" tabindex="0" aria-label="移除这个闹钟时间" title="从清单里移除" ' +
          'data-act="todoAlarmRemove" data-act-args=\'[' + args + ',' + escapeHtml(JSON.stringify(x.at)) + ']\' data-stop="1">×</b>' +
          '</span>';
      }).join('')
    : '<span class="tf-chip tf-chip--muted">还没有闹钟时间：填一个，或点「用提醒时间 / 用排期开始」</span>';
  var futureN = list.filter(function (x) { return x.at > now; }).length;
  var setLabel = futureN > 1 ? ('⏰ 一次设到手机闹钟（' + futureN + ' 个）') : '⏰ 加到手机闹钟';
  return '<div class="tf-row tf-row--alarm">' +
    '<div class="tf-label">手机闹钟</div>' +
    '<div>' +
      '<div class="tf-alarm-list">' + rows + '</div>' +
      '<div class="tf-alarm-add">' +
        '<input class="tf-input tf-input--dt" type="datetime-local" id="todo_alarm_in_' + id + '" title="自定义一个闹钟时间（哪一天几点几分）" value="">' +
        '<button class="btn-small tf-btn-sm" type="button" data-act="todoAlarmAdd" data-act-args=\'[' + args + ']\' data-stop="1">＋ 加入</button>' +
        (t.remindAt ? '<button class="btn-small tf-btn-sm" type="button" data-act="todoAlarmUse" data-act-args=\'[' + args + ',"remind"]\' data-stop="1">用提醒时间</button>' : '') +
        ((typeof todoBlocksOf === 'function' && todoBlocksOf(t, appData && appData.settings).length)
          ? '<button class="btn-small tf-btn-sm" type="button" data-act="todoAlarmUse" data-act-args=\'[' + args + ',"sched"]\' data-stop="1">用排期开始</button>'
          : '') +
      '</div>' +
      '<div class="tf-alarm-go">' +
        '<button class="btn-small tf-alarm-set" type="button" data-act="todoAlarmSetAll" data-act-args=\'[' + args + ']\' data-stop="1"' +
          (noClock ? ' disabled' : '') + ' title="' + (noClock
            ? '这台设备没有能新建闹钟的时钟应用'
            : '把清单里未来的时间一次加进系统时钟（系统只能新建，修改/删除请到时钟 App 里操作）') + '">' +
          (noClock ? '这台设备没有时钟应用' : escapeHtml(setLabel)) + '</button>' +
      '</div>' +
      '<div class="tf-hint tf-hint--sm">默认带出「提醒时间」和「排期开始时间」，也可以自己加时间、加多个；系统时钟只能新建，改/删请到时钟 App 里操作。</div>' +
    '</div>' +
  '</div>';
}

/* 把 `t.alarmTimes` 落成完整清单再修改（首次改动时把默认候选一起固化，避免删一个又冒回来）。 */
function _todoAlarmMaterialize(t) {
  var cur = todoAlarmEffective(t).map(function (x) { return x.at; });
  t.alarmTimes = cur.slice();
  return cur;
}

function _todoAlarmSaveRepaint() {
  if (typeof saveData === 'function') saveData();
  if (typeof planSysRepaint === 'function') planSysRepaint('plan_sys:alarmList');
}

/* 把某个时间加进清单：校验 + 去重 + 上限。返回 true 表示加了。 */
function _todoAlarmPush(id, raw) {
  var t = (typeof planSysTodo === 'function') ? planSysTodo(id) : null;
  if (!t) return false;
  var at = todoAlarmNormAt(raw);
  if (!at || !todoAlarmParse(at)) { planSysToast('先选一个时间（几点几分）'); return false; }
  if (at <= planSysNow()) { planSysToast('这个时间已经过去了，选一个未来的时间'); return false; }
  var cur = _todoAlarmMaterialize(t);
  if (cur.indexOf(at) >= 0) { planSysToast('这个时间已经在闹钟清单里了'); return false; }
  if (cur.length >= TODO_ALARM_MAX) { planSysToast('最多加 ' + TODO_ALARM_MAX + ' 个闹钟时间'); return false; }
  cur.push(at);
  t.alarmTimes = cur;
  _todoAlarmSaveRepaint();
  planSysToast('已加入闹钟清单（' + cur.length + ' 个）');
  return true;
}

/* 「用提醒时间 / 用排期开始」快捷按钮（data-act 入口，2 个参数） */
function todoAlarmUse(id, kind) {
  var t = (typeof planSysTodo === 'function') ? planSysTodo(id) : null;
  if (!t) return false;
  var raw = '';
  if (kind === 'remind') raw = t.remindAt || '';
  else {
    var bs = (typeof todoBlocksOf === 'function') ? todoBlocksOf(t, appData && appData.settings) : [];
    raw = (bs && bs[0] && bs[0].start) || '';
  }
  if (!todoAlarmNormAt(raw)) {
    planSysToast(kind === 'remind' ? '这条计划还没设提醒时间' : '这条计划还没排期');
    return false;
  }
  return _todoAlarmPush(id, raw);
}

/* 「＋ 加入」：读输入框里的自定义时间 */
function todoAlarmAdd(id) {
  var inp = document.getElementById('todo_alarm_in_' + id);
  var v = inp ? inp.value : '';
  var ok = _todoAlarmPush(id, v);
  if (ok && inp) inp.value = '';
  return ok;
}

/* 从清单里移除一个时间（2 个参数：id, at） */
function todoAlarmRemove(id, at) {
  var t = (typeof planSysTodo === 'function') ? planSysTodo(id) : null;
  if (!t) return false;
  var key = todoAlarmNormAt(at);
  var cur = _todoAlarmMaterialize(t);
  var next = cur.filter(function (x) { return x !== key; });
  if (next.length === cur.length) return false;
  t.alarmTimes = next;
  _todoAlarmSaveRepaint();
  return true;
}

/* 把清单里所有「未来」的时间一次设成系统闹钟。
   payload 走新协议 `{alarms:[{hour,minute,label}]}`；旧壳回 bad_arg 时退回单条旧协议。 */
function todoAlarmSetAll(id) {
  var t = (typeof planSysTodo === 'function') ? planSysTodo(id) : null;
  if (!t) return Promise.resolve(false);
  var capReady = (typeof PLAN_CAP !== 'undefined') && PLAN_CAP && PLAN_CAP.ready;
  if (capReady && !PLAN_CAP.alarm) {
    planSysToast('这台设备没有能新建闹钟的时钟应用');
    return Promise.resolve(false);
  }
  var now = planSysNow();
  var times = todoAlarmEffective(t).filter(function (x) { return x.at > now && todoAlarmParse(x.at); });
  if (!times.length) {
    planSysToast('先加一个未来的闹钟时间');
    return Promise.resolve(false);
  }
  if (times.length > TODO_ALARM_MAX) times = times.slice(0, TODO_ALARM_MAX);
  var label = todoAlarmLabel(t);
  var payload = {
    alarms: times.map(function (x) {
      var p = todoAlarmParse(x.at);
      return { hour: p.hour, minute: p.minute, label: label };
    })
  };
  return planSysBridge('alarm.set', payload).then(function (line) {
    if (!line) { planSysToast('打不开时钟'); return false; }
    if (line.indexOf('ok|') === 0) {
      var n = Number(line.split('|')[1]) || 1;
      t.alarmAt = times[0].at;
      t.alarmSetAt = planSysNow();
      _todoAlarmSaveRepaint();
      planSysToast('已设 ' + n + ' 个系统闹钟（修改/删除请到时钟 App）');
      return true;
    }
    if (line === 'err|bad_arg' && typeof planSysAlarm === 'function') {
      /* 旧壳不认 alarms 数组：退回旧协议，只设第一个时间（并如实提示） */
      planSysToast('这台设备的壳只支持单个闹钟，先设第一个');
      return planSysAlarm(id);
    }
    if (line === 'err|no_clock') {
      planSysToast('这台设备没有能新建闹钟的时钟应用');
      if (typeof planSysCap === 'function') planSysCap(true);
      return false;
    }
    planSysToast('闹钟没有设上，稍后再试');
    return false;
  });
}
