// @layer: L0
/* ============================================================================
 * goal_recall.js —— 复盘回看用的记录聚合（纯函数，无 DOM、无副作用）
 *
 * 从 goal_progress.js 移出（2026-12）：lifeDiaryKiss / lifeDiaryDays / lifeDayFacts /
 * lifeRecallDays 四个"零调用方"的纯函数本来躺在那里没人用，这次复盘聚合要用上，
 * 移出来自包含，并扩展为"按天聚合日记 + 专注 + 完成计划 + 备忘"。
 * 规则口径：只读、实时聚合、不落库（不存快照）；空天不占位置；倒序（最近在前）。
 * 函数索引（TOC）：_rcNum/_rcIsoWeekKey/_rcDayOf/lifeDiaryKiss/_rcPomoOf/lifeDayFacts/lifeRecallDays/lifeDiaryDays/_rcDiaryRows/lifeRecallBuild/lifeRecallMonths
 * ========================================================================== */
(function (root) {
  function _rcNum(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }
  function _rcIsoWeekKey(ds) {
    var s = String(ds || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
    if (typeof dateStrToDate !== 'function' || typeof isoWeekday !== 'function' || typeof addDaysStr !== 'function') return '';
    var d0 = dateStrToDate(s);
    if (!d0) return '';
    var wd = isoWeekday(s);
    var thu = addDaysStr(s, 4 - wd);           /* 本周周四所在年份 = ISO 周所属年 */
    var y = Number(thu.slice(0, 4));
    var jan4 = y + '-01-04';
    var jw = isoWeekday(jan4);
    var week1Mon = addDaysStr(jan4, -(jw - 1)); /* 该年 W01 的周一 */
    var diff = Math.round((dateStrToDate(s).getTime() - dateStrToDate(week1Mon).getTime()) / 86400000);
    var wk = Math.floor(diff / 7) + 1;
    return y + '-W' + (wk < 10 ? '0' + wk : wk);
  }
  function _rcDayOf(ms) {
    var t = Number(ms);
    if (!t) return '';
    var d = new Date(t);
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /* 日记四栏（保留/改进/开始/停止）汇总，date 倒序，limit 截断 */
  function lifeDiaryKiss(diaries, cadence, period, limit) {
    var out = { keep: [], improve: [], start: [], stop: [], days: 0, filled: 0, truncated: false };
    if (!diaries || typeof diaries !== 'object') return out;
    var cap = _rcNum(limit) || 12;
    var pref = String(period == null ? '' : period);
    if (!pref) return out;
    var keys = Object.keys(diaries).sort().reverse();
    for (var i = 0; i < keys.length; i++) {
      var day = keys[i];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
      if (cadence === 'week') {
        if (_rcIsoWeekKey(day) !== pref) continue;
      } else {
        if (day.slice(0, pref.length) !== pref) continue;
        if (cadence === 'month' && day.length > pref.length && day.charAt(pref.length) !== '-') continue;
      }
      var d = diaries[day];
      if (!d) continue;
      out.days++;
      var rv = d.review || {};
      var map = [['keep', rv.progress], ['improve', rv.shortcomings],
                 ['start', rv.improvements], ['stop', rv.stop]];
      var any = false;
      for (var j = 0; j < map.length; j++) {
        var txt = String(map[j][1] == null ? '' : map[j][1]).trim();
        if (!txt) continue;
        any = true;
        if (out[map[j][0]].length < cap) out[map[j][0]].push({ date: day, text: txt });
        else out.truncated = true;
      }
      if (any) out.filled++;
    }
    return out;
  }

  function _rcPomoOf(r) {
    if (!r) return 0;
    if (typeof getPomos === 'function') return _rcNum(getPomos(r)) || 0;
    if (r.pomos !== undefined && r.pomos !== null) return _rcNum(r.pomos) || 0;
    return r.type === 'full' ? 1 : (r.type === 'half' ? 0.5 : 0);
  }

  /* 某一天实际做了什么：专注（番茄/分钟/任务名）+ 完成计划（todoDoneLog + 今天 in-memory）+ 备忘
     opts: { todoDoneLog, memos, today } */
  function lifeDayFacts(records, todos, day, opts) {
    var want = String(day == null ? '' : day);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(want)) return null;
    var o = opts || {};
    var out = { pomo: 0, minutes: 0, tasks: [], doneTodos: [], memos: [], has: false };

    var recs = Array.isArray(records) ? records : [];
    for (var i = 0; i < recs.length; i++) {
      var r = recs[i];
      if (!r || _rcDayOf(r.startTime) !== want) continue;
      var pomo = _rcPomoOf(r);
      out.pomo += pomo > 0 ? pomo : 0;
      var sec = r.type === 'incomplete' || r.type === 'log' ? 0 : _rcNum(r.effectiveSeconds);
      if (sec > 0) out.minutes += Math.max(1, Math.round(sec / 60));
      var name = String(r.taskName == null ? '' : r.taskName).trim();
      if (name && out.tasks.indexOf(name) < 0) out.tasks.push(name);
      out.has = true;
    }

    /* 完成计划：跨天仍可回看的是 todoDoneLog；今天再并上仍在 done 的待办（老数据没有流水） */
    var seen = {};
    var pushTodo = function (title) {
      var tx = String(title == null ? '' : title).trim();
      if (!tx || seen[tx]) return;
      seen[tx] = 1; out.doneTodos.push(tx); out.has = true;
    };
    var dlog = (o.todoDoneLog && typeof o.todoDoneLog === 'object') ? o.todoDoneLog[want] : null;
    if (Array.isArray(dlog)) dlog.forEach(function (x) { if (x && !x.partial) pushTodo(x.title); });
    var todayStr = o.today || (typeof getTodayStr === 'function' ? getTodayStr() : '');
    if (want === todayStr) {
      var list = Array.isArray(todos) ? todos : [];
      for (var j = 0; j < list.length; j++) {
        var t = list[j];
        if (t && t.done) pushTodo(t.title);
      }
    }

    /* 备忘：数据在 appData 的 memos 数组（{id,text,ts}） */
    var memoArr = Array.isArray(o.memos) ? o.memos : [];
    for (var k = 0; k < memoArr.length; k++) {
      var m = memoArr[k];
      if (!m || _rcDayOf(m.ts) !== want) continue;
      var mt = String(m.text == null ? '' : m.text).replace(/\s*\n+\s*/g, ' ').trim();
      if (mt) { out.memos.push(mt); out.has = true; }
    }
    return out.has ? out : null;
  }

  /* 一个周期里「有内容可看」的全部日期（倒序）→ [{day, diary:bool}]
     opts: { todoDoneLog, memos } 会把只看流水/备忘的天也并进来 */
  function lifeRecallDays(diaries, records, todos, cadence, period, opts) {
    var map = {};
    var pref = String(period == null ? '' : period);
    if (!pref) return [];
    var o = opts || {};
    var inPeriod = function (day) {
      if (cadence === 'week') return _rcIsoWeekKey(day) === pref;
      if (day.slice(0, pref.length) !== pref) return false;
      if (cadence === 'month' && day.length > pref.length && day.charAt(pref.length) !== '-') return false;
      return true;
    };
    if (diaries && typeof diaries === 'object') {
      Object.keys(diaries).forEach(function (k) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(k) && diaries[k]) map[k] = true;
      });
    }
    var recs = Array.isArray(records) ? records : [];
    for (var i = 0; i < recs.length; i++) {
      var d1 = recs[i] ? _rcDayOf(recs[i].startTime) : '';
      if (d1) map[d1] = map[d1] || false;
    }
    var list = Array.isArray(todos) ? todos : [];
    for (var j = 0; j < list.length; j++) {
      var d2 = (list[j] && list[j].done) ? _rcDayOf(list[j].doneAt || Date.now()) : '';
      if (d2) map[d2] = map[d2] || false;
    }
    if (o.todoDoneLog && typeof o.todoDoneLog === 'object') {
      Object.keys(o.todoDoneLog).forEach(function (k) {
        var arr = o.todoDoneLog[k];
        if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Array.isArray(arr) && arr.some(function (x) { return x && !x.partial; })) {
          map[k] = map[k] || false;
        }
      });
    }
    if (Array.isArray(o.memos)) {
      o.memos.forEach(function (m) {
        var dm = m ? _rcDayOf(m.ts) : '';
        if (dm) map[dm] = map[dm] || false;
      });
    }
    var out = [];
    Object.keys(map).forEach(function (k) {
      if (!inPeriod(k)) return;
      out.push({ day: k, diary: map[k] === true });
    });
    out.sort(function (a, b) { return a.day < b.day ? 1 : (a.day > b.day ? -1 : 0); });
    return out;
  }

  /* 只认日记的日期列表（倒序） */
  function lifeDiaryDays(diaries, cadence, period) {
    var out = [];
    if (!diaries || typeof diaries !== 'object') return out;
    var pref = String(period == null ? '' : period);
    if (!pref) return out;
    var keys = Object.keys(diaries).sort().reverse();
    for (var i = 0; i < keys.length; i++) {
      var day = keys[i];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
      if (cadence === 'week') {
        if (_rcIsoWeekKey(day) !== pref) continue;
      } else {
        if (day.slice(0, pref.length) !== pref) continue;
        if (cadence === 'month' && day.length > pref.length && day.charAt(pref.length) !== '-') continue;
      }
      if (diaries[day]) out.push(day);
    }
    return out;
  }

  /* 日记摘要行：浏览器用 00_pure_core 的 diaryOverviewParts（全字段覆盖）；
     Node/缺失时降级：取非空字符串字段（key: value）。 */
  function _rcDiaryRows(d) {
    if (!d || typeof d !== 'object') return [];
    if (typeof diaryOverviewParts === 'function') {
      var parts = null;
      try { parts = diaryOverviewParts(d); } catch (e) { parts = null; }
      return (parts && Array.isArray(parts.rows)) ? parts.rows.slice(0, 4) : [];
    }
    var out = [];
    Object.keys(d).forEach(function (k) {
      if (out.length >= 4) return;
      var v = d[k];
      if (typeof v === 'string' && v.trim()) out.push({ label: k, text: v.trim().slice(0, 80) });
      else if (Array.isArray(v) && v.length) out.push({ label: k, text: v.join(' · ').slice(0, 80) });
    });
    return out;
  }

  /* 整段聚合：data = { diaries, records, todos, todoDoneLog, memos, today }
     返回按天卡（倒序，只留有内容的天）：
       [{ day, diary:[{label,text}], focus:{minutes,pomo,tasks}, doneTodos:[..], memos:[..] }] */
  function lifeRecallBuild(data, cadence, period) {
    var d = data || {};
    var days = lifeRecallDays(d.diaries || {}, d.records || [], d.todos || [], cadence, period,
      { todoDoneLog: d.todoDoneLog, memos: d.memos });
    var out = [];
    for (var i = 0; i < days.length; i++) {
      var day = days[i].day;
      var facts = lifeDayFacts(d.records || [], d.todos || [], day,
        { todoDoneLog: d.todoDoneLog, memos: d.memos, today: d.today }) || null;
      var diary = (d.diaries && d.diaries[day]) ? _rcDiaryRows(d.diaries[day]) : [];
      var card = {
        day: day,
        diary: diary,
        focus: facts ? { minutes: facts.minutes, pomo: facts.pomo, tasks: facts.tasks } : { minutes: 0, pomo: 0, tasks: [] },
        doneTodos: facts ? facts.doneTodos : [],
        memos: facts ? facts.memos : []
      };
      if (card.diary.length || card.focus.minutes || card.focus.pomo || card.doneTodos.length || card.memos.length) out.push(card);
    }
    return out;
  }

  /* 按月份汇总（年复盘折叠用）：[{month:'12', days:3}]，倒序，只列有记录的月 */
  function lifeRecallMonths(built) {
    var map = {};
    (Array.isArray(built) ? built : []).forEach(function (c) {
      var m = String(c && c.day || '').slice(5, 7);
      if (!/^\d{2}$/.test(m)) return;
      map[m] = (map[m] || 0) + 1;
    });
    return Object.keys(map).sort().reverse().map(function (m) { return { month: m, days: map[m] }; });
  }

  var API = {
    lifeDiaryKiss: lifeDiaryKiss,
    lifeDiaryDays: lifeDiaryDays,
    lifeDayFacts: lifeDayFacts,
    lifeRecallDays: lifeRecallDays,
    lifeRecallBuild: lifeRecallBuild,
    lifeRecallMonths: lifeRecallMonths
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.TFRecall = API;
  if (root.TFGoal && typeof root.TFGoal === 'object') root.TFGoal = Object.assign(root.TFGoal, API);
})(typeof window !== 'undefined' ? window : globalThis);
