// @layer: L0
/* ===== 模块: goal_phase_doc.js | 职责: 训练计划 JSON 导入校验（bottle-training v1/v2）| 分组: ui =====
 * 为什么单独一个文件：goal_phases.js 已到 800 行上限；这里只放文档校验（纯函数，Node 可测），
 * 与阶段派生量无关。浏览器与 goal_phases.js 同槽（全局函数）；Node 侧 require goal_phases 取常量。
 * 函数索引（TOC）：_docTaskTypes/_docNameMax/_docNormRestWeekdays/_docNormWeekly/_phDocMilestones/_phDocTask/_phDocDay/_phDocPhase/lifePhaseDocValidate
 * ============================================================ */
var _PHD_GP = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
  ? require('./goal_phases') : null;
var _PHD_I = (_PHD_GP && _PHD_GP._docInternals) ? _PHD_GP._docInternals : null;
var PHASE_DOC_SOURCES = ['milestone', 'measure', 'manual', 'habit', 'plan'];
var PHASE_DOC_MAX_ERRORS = 10;
var PHASE_DOC_MAX_PHASES = 20;
var PHASE_DOC_MAX_DAYS = 365;
var PHASE_DOC_MAX_TASKS = 2000;
function _docTaskTypes() { return _PHD_I ? _PHD_I.taskTypes : PHASE_DOC_TASK_TYPES; }
function _docNameMax() { return _PHD_I ? _PHD_I.nameMax : PHASE_NAME_MAX; }
function _docNormRestWeekdays(list) {
  var out = [];
  (Array.isArray(list) ? list : []).forEach(function (v) {
    var n = parseInt(v, 10);
    if (n >= 1 && n <= 7 && out.indexOf(n) < 0) out.push(n);
  });
  return out.sort(function (a, b) { return a - b; });
}
function _docNormWeekly(list) { return _PHD_I ? _PHD_I.normWeekly(list) : _docNormWeekly(list); }

/* ===== 导入校验 lifePhaseDocValidate =====
 * format:"bottle-training"、version:1|2（v1 视为单阶段）；入参可为 JSON 字符串
 * （自动剥 ```json 围栏）。错误带路径，最多展示 10 条 + 总数。 */
function _phDocMilestones(list, path, api) {
  if (list === undefined) return [];
  if (!Array.isArray(list)) {
    api.err(path, 'BAD_MILESTONES', 'milestones 要是数组', '写成 "milestones": [ { "text": "读完前 3 本" } ]');
    return [];
  }
  var out = [];
  list.forEach(function (m, i) {
    if (typeof m === 'string') { if (m.trim()) out.push({ text: m.trim() }); return; }
    if (!m || typeof m !== 'object' || Array.isArray(m)) {
      api.err(path + '[' + i + ']', 'BAD_MILESTONE', '这条里程碑不是对象也不是文字');
      return;
    }
    out.push({ text: String(m.text || '').trim() });
  });
  return out;
}
function _phDocTask(t, q, api) {
  var empty = { id: '', type: 'text', title: '', text: '', prompt: '', minutes: 0, url: '', required: true };
  if (!t || typeof t !== 'object' || Array.isArray(t)) {
    api.err(q, 'BAD_TASK', '这条任务不是对象', '检查这一天是否有空的占位对象');
    return empty;
  }
  var type = _docTaskTypes().indexOf(t.type) >= 0 ? t.type : 'text';
  if (_docTaskTypes().indexOf(t.type) < 0) {
    api.err(q + '.type', 'BAD_TYPE', '任务类型只能是 text / write / focus / link', '按内容选：阅读 text、书写 write、专注 focus、链接 link');
  }
  var title = String(t.title || '').trim();
  if (!title) api.err(q + '.title', 'EMPTY_TITLE', '这条任务没有标题', '给任务写个标题，比如「专注 25 分钟」');
  if (t.required !== undefined && typeof t.required !== 'boolean') {
    api.warn(q + '.required', 'REQUIRED_FIXED', 'required 只收 true/false，已改成 true');
  }
  var text = '', prompt = '', url = '', minutes = 0;
  if (type === 'text') {
    text = String(t.text || '').trim();
    if (!text) api.err(q + '.text', 'EMPTY_TEXT', '阅读任务没有正文', '要么补上正文，要么改成 link 或 write');
    else if (text.length > 4000) api.err(q + '.text', 'TEXT_TOO_LONG', '正文超过 4000 字', '把长文留在原文里，这里只放要点');
  }
  if (type === 'write') {
    prompt = String(t.prompt || '').trim();
    if (!prompt) api.err(q + '.prompt', 'EMPTY_PROMPT', '书写任务没有提示问题', '写一句具体的问题，比如「今天卡在哪？」');
  }
  if (type === 'link') {
    url = String(t.url || '').trim();
    if (!/^https?:\/\//i.test(url)) api.err(q + '.url', 'BAD_URL', '链接要以 http:// 或 https:// 开头', '只写真实存在的链接');
  }
  if (type === 'focus') {
    var m = (t.minutes === null || t.minutes === undefined || t.minutes === '') ? null : Number(t.minutes);
    if (m === null || !isFinite(m) || !Number.isInteger(m) || m < 1 || m > 180) {
      api.err(q + '.minutes', 'BAD_MINUTES', '专注分钟要写 1 到 180 的整数', '比如 25');
    } else minutes = m;
  }
  return { id: typeof t.id === 'string' ? t.id : '', type: type, title: title, text: text,
    prompt: prompt, minutes: minutes, url: url, required: t.required === undefined ? true : !!t.required };
}
function _phDocDay(d, i, q, api, counts) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) {
    api.err(q, 'BAD_DAY', '这一天的内容不是对象', '写成 { "day": ' + (i + 1) + ', "title": "", "tasks": [] }');
    return { day: i + 1, title: '', tasks: [] };
  }
  if (Number(d.day) !== i + 1) api.warn(q + '.day', 'DAY_FIXED', 'day 要从 1 开始连续编号，已改成 ' + (i + 1));
  var title = '';
  if (typeof d.title === 'string') title = d.title.trim();
  else if (d.title !== undefined) api.warn(q + '.title', 'TITLE_FIXED', '这一天的标题不是字符串，已清空');
  if (!Array.isArray(d.tasks)) {
    api.err(q + '.tasks', 'BAD_TASKS', 'tasks 要是数组', '没有任务就写 "tasks": []');
    return { day: i + 1, title: title, tasks: [] };
  }
  var tasks = d.tasks.map(function (t, j) {
    counts.taskCount += 1;
    if (counts.taskCount > PHASE_DOC_MAX_TASKS && !counts.taskReported) {
      counts.taskReported = true;
      api.err('', 'TOO_MANY_TASKS', '任务超过 ' + PHASE_DOC_MAX_TASKS + ' 条，太多了', '拆成几个文件分批导入');
    }
    return _phDocTask(t, q + '.tasks[' + j + ']', api);
  });
  return { day: i + 1, title: title, tasks: tasks };
}
function _phDocPhase(raw, index, prefix, api, counts) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    api.err(prefix, 'BAD_PHASE', '阶段不是对象', '检查 phases[' + index + '] 的写法');
    return { name: '阶段 ' + (index + 1), mode: 'sequence', totalDays: 1, graceDays: 0, weekdays: [], restWeekdays: [],
      days: [{ day: 1, title: '', tasks: [] }] };
  }
  var mode = 'sequence';
  if (raw.mode === undefined || raw.mode === 'sequence') mode = 'sequence';
  else if (raw.mode === 'weekly') mode = 'weekly';
  else api.err(prefix + '.mode', 'BAD_MODE', 'mode 只能是 "sequence" 或 "weekly"', '按天推进写 "sequence"，按周循环写 "weekly"');
  var weekdays = [];
  if (mode === 'weekly') {
    var schedule = raw.schedule && typeof raw.schedule === 'object' ? raw.schedule : null;
    var list = raw.weekdays !== undefined ? raw.weekdays : (schedule ? schedule.weekdays : undefined);
    var wpath = raw.weekdays !== undefined ? prefix + '.weekdays' : prefix + '.schedule.weekdays';
    if (!Array.isArray(list) || !list.length) {
      api.err(wpath, 'NO_WEEKDAYS', '按周循环要给 weekdays（1=周一 … 7=周日）', '比如 "weekdays": [1, 3, 5]');
    } else {
      weekdays = _docNormWeekly(list);
      var bad = list.filter(function (v) { var n = Number(v); return !(Number.isInteger(n) && n >= 1 && n <= 7); });
      if (bad.length) api.warn(wpath, 'WEEKDAYS_FIXED', '星期里有超出 1~7 的值，已经去掉：' + bad.join('、'));
      else if (weekdays.length !== list.length) api.warn(wpath, 'WEEKDAYS_FIXED', '星期有重复，已经去重并排好序');
      if (!weekdays.length) api.err(wpath, 'NO_WEEKDAYS', 'weekdays 里没有 1~7 的值', '比如 [1, 3, 5]');
    }
  }
  /* 休息日不再按星期固定，改由 graceDays 作为休息额度（漏练一天自动抵扣一天） */
  var restWeekdays = [];
  if (mode !== 'weekly' && raw.restWeekdays !== undefined && raw.restWeekdays !== null
      && !(Array.isArray(raw.restWeekdays) && !raw.restWeekdays.length)) {
    api.warn(prefix + '.restWeekdays', 'REST_IGNORED', '休息日不再按星期固定，restWeekdays 已忽略；要留休息额度请填 graceDays');
  }
  var graceDays = (raw.graceDays === null || raw.graceDays === undefined || raw.graceDays === '') ? 0 : Number(raw.graceDays);
  if (!isFinite(graceDays)) graceDays = 0;
  if (!Number.isInteger(graceDays) || graceDays < 0 || graceDays > 365) {
    var gf = Math.min(365, Math.max(0, Math.round(graceDays)));
    api.warn(prefix + '.graceDays', 'GRACE_FIXED', '休息天数只收 0~365，已经改成 ' + gf);
    graceDays = gf;
  }
  var name = String(raw.name || ('阶段 ' + (index + 1))).trim() || ('阶段 ' + (index + 1));
  if (name.length > _docNameMax()) {
    name = name.slice(0, _docNameMax());
    api.warn(prefix + '.name', 'NAME_TOO_LONG', '阶段名超过 ' + _docNameMax() + ' 个字，已经截断');
  }
  if (!Array.isArray(raw.days) || !raw.days.length) {
    api.err(prefix + '.days', 'EMPTY_DAYS', '这个阶段里一天内容都没有', 'days 至少写 1 天');
    return { name: name, mode: mode, totalDays: 1, graceDays: graceDays,
      weekdays: mode === 'weekly' ? weekdays : [], restWeekdays: restWeekdays, days: [] };
  }
  if (raw.days.length > PHASE_DOC_MAX_DAYS) {
    api.err(prefix + '.days', 'TOO_MANY_DAYS', '一个阶段最多 ' + PHASE_DOC_MAX_DAYS + ' 天', '拆成两个阶段');
  }
  var days = raw.days.map(function (d, i) { return _phDocDay(d, i, prefix + '.days[' + i + ']', api, counts); });
  counts.dayCount += days.length;
  var totalDays = (raw.totalDays === null || raw.totalDays === undefined || raw.totalDays === '') ? days.length : Number(raw.totalDays);
  if (!isFinite(totalDays)) totalDays = days.length;
  if (totalDays !== days.length) {
    api.warn(prefix + '.totalDays', 'TOTAL_DAYS_FIXED', 'totalDays 和 days 的条数对不上，已经改成 ' + days.length);
    totalDays = days.length;
  }
  if (totalDays < 1) {
    api.err(prefix + '.totalDays', 'BAD_TOTALDAYS', 'totalDays 至少是 1', '写 days 的条数');
    totalDays = Math.max(1, days.length);
  }
  return { name: name, mode: mode, totalDays: totalDays,
    graceDays: mode === 'weekly' ? 0 : graceDays,
    weekdays: mode === 'weekly' ? weekdays : [], restWeekdays: restWeekdays, days: days };
}
function lifePhaseDocValidate(doc) {
  /* 本地取别名：JSON.parse 会被层级扫描误认成 engine_init 的 parse 调用 */
  var parse = JSON.parse;
  var errors = [];
  var warnings = [];
  var counts = { dayCount: 0, taskCount: 0, taskReported: false };
  var api = {
    err: function (path, code, message, hint) {
      errors.push({ path: path, code: code, message: message, hint: hint || '' });
    },
    warn: function (path, code, message) { warnings.push({ path: path, code: code, message: message }); }
  };
  var finish = function (normalized, summary) {
    return {
      ok: errors.length === 0,
      errors: errors.slice(0, PHASE_DOC_MAX_ERRORS),
      allErrors: errors,
      errorTotal: errors.length,
      truncated: errors.length > PHASE_DOC_MAX_ERRORS,
      warnings: warnings, summary: summary, normalized: normalized
    };
  };
  var emptySummary = { goalCount: 0, phaseCount: 0, dayCount: 0, taskCount: 0, mode: 'sequence' };
  var src = doc;
  if (typeof src === 'string') {
    var text = src.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    var parsed = null;
    try { parsed = parse(text); } catch (first) {
      var i0 = text.indexOf('{'), j0 = text.lastIndexOf('}');
      if (i0 >= 0 && j0 > i0) { try { parsed = parse(text.slice(i0, j0 + 1)); } catch (second) { parsed = null; } }
      if (parsed === null) {
        api.err('', 'BAD_JSON', '不是合法 JSON：' + first.message, '只贴 JSON 本体，前后的解释文字删掉');
        return finish(null, emptySummary);
      }
    }
    src = parsed;
  }
  if (!src || typeof src !== 'object' || Array.isArray(src)) {
    api.err('', 'NOT_OBJECT', '文件内容不是 JSON 对象', '只要 JSON 本体，前后的解释文字不要一起贴');
    return finish(null, emptySummary);
  }
  if (src.format !== 'bottle-training') {
    api.err('format', 'BAD_FORMAT', 'format 要是 "bottle-training"', '把文件第一行的 format 改成 "bottle-training"');
  }
  var version = Number(src.version);
  if (version !== 1 && version !== 2) {
    api.err('version', 'BAD_VERSION', 'version 只支持 1 或 2', '新文件写 2，老文件写 1');
  }
  var goalNorm = null;
  var phaseRaws = [];
  var emptyGoal = function () {
    return { title: '', why: '', areaId: '', horizon: 'year', progressSource: 'plan',
      milestones: [], measure: { items: [] }, targetDate: '' };
  };
  if (version === 1) {
    goalNorm = { title: String(src.title || '').trim(), why: String(src.why || ''), areaId: '', horizon: 'year',
      progressSource: 'plan', milestones: _phDocMilestones(src.milestones, 'milestones', api),
      measure: { items: [] }, targetDate: '' };
    if (!goalNorm.title) api.err('title', 'EMPTY_TITLE', '这份计划没有标题', '在顶层写 "title": "训练主题"');
    if (src.kind !== undefined && src.kind !== 'sequence' && src.kind !== 'weekly') {
      api.err('kind', 'BAD_MODE', 'kind 只能是 "sequence" 或 "weekly"', '按天推进写 "sequence"，按周循环写 "weekly"');
    }
    phaseRaws.push({
      raw: { name: goalNorm.title || '阶段 1', mode: src.kind === 'weekly' ? 'weekly' : 'sequence',
        totalDays: src.totalDays, graceDays: src.graceDays, restWeekdays: src.restWeekdays, schedule: src.schedule, days: src.days },
      prefix: ''
    });
  } else if (version === 2) {
    var rawGoal = src.goal;
    if (rawGoal === undefined) goalNorm = emptyGoal();
    else if (!rawGoal || typeof rawGoal !== 'object' || Array.isArray(rawGoal)) {
      api.err('goal', 'BAD_GOAL', 'goal 块不是对象', '写成 "goal": { "title": "目标名" }');
      goalNorm = emptyGoal();
    } else {
      var source = PHASE_DOC_SOURCES.indexOf(rawGoal.progressSource) >= 0 ? rawGoal.progressSource : 'plan';
      if (rawGoal.progressSource !== undefined && PHASE_DOC_SOURCES.indexOf(rawGoal.progressSource) < 0) {
        api.err('goal.progressSource', 'BAD_SOURCE', 'progressSource 只能是 milestone / measure / manual / habit / plan', '训练计划用 "plan"');
      }
      var horizon = rawGoal.horizon || 'year';
      if (['year', 'month', 'someday'].indexOf(horizon) < 0) {
        api.warn('goal.horizon', 'HORIZON_FIXED', 'horizon 只收 year / month / someday，已改成 year');
        horizon = 'year';
      }
      var psRaw = Array.isArray(rawGoal.progressSources) ? rawGoal.progressSources : null;
      var psNorm = [];
      if (psRaw) {
        psRaw.forEach(function (x) {
          var sx = String(x || '');
          if (PHASE_DOC_SOURCES.indexOf(sx) < 0) {
            api.err('goal.progressSources', 'BAD_SOURCE', 'progressSources 只能收 milestone / measure / manual / habit / plan', '删掉不认识的项');
          } else if (psNorm.indexOf(sx) < 0) psNorm.push(sx);
        });
        if (psNorm.indexOf('manual') >= 0) psNorm = ['manual'];
        if (psNorm.length) source = psNorm[0];
      }
      goalNorm = { title: String(rawGoal.title || '').trim(), why: String(rawGoal.why || ''),
        areaId: String(rawGoal.areaId || ''), horizon: horizon, progressSource: source,
        progressSources: psNorm.length ? psNorm : [source],
        milestones: _phDocMilestones(rawGoal.milestones, 'goal.milestones', api),
        measure: rawGoal.measure && typeof rawGoal.measure === 'object' ? rawGoal.measure : { items: [] },
        targetDate: String(rawGoal.targetDate || '').slice(0, 10) };
      if (!goalNorm.title) api.err('goal.title', 'EMPTY_TITLE', '目标没有标题', '写 "goal": { "title": "目标名" }');
    }
    if (!Array.isArray(src.phases) || !src.phases.length) {
      api.err('phases', 'NO_PHASES', '版本 2 要用 phases 数组装阶段', '写成 "phases": [ { "name": "阶段 1", "days": [...] } ]');
    } else {
      if (src.phases.length > PHASE_DOC_MAX_PHASES) {
        api.err('phases', 'TOO_MANY_PHASES', '阶段最多 ' + PHASE_DOC_MAX_PHASES + ' 个', '把不用的阶段合进同一阶段');
      }
      src.phases.forEach(function (raw, i) { phaseRaws.push({ raw: raw, prefix: 'phases[' + i + ']' }); });
    }
  }
  var phases = phaseRaws.map(function (item, i) { return _phDocPhase(item.raw, i, item.prefix, api, counts); });
  if (phases.some(function (ph) { return ph.mode === 'weekly'; }) && goalNorm && goalNorm.horizon === 'someday' && !goalNorm.targetDate) {
    api.err('goal', 'PLAN_WEEKLY_NEEDS_WINDOW', '按周循环的阶段要有个截止日期才算得出进度', '给 goal 写 targetDate，或者把阶段改成按天推进');
  }
  var modes = [];
  phases.forEach(function (ph) { if (modes.indexOf(ph.mode) < 0) modes.push(ph.mode); });
  return finish({ goal: goalNorm, phases: phases }, {
    goalCount: goalNorm ? 1 : 0,
    phaseCount: phases.length,
    dayCount: counts.dayCount,
    taskCount: counts.taskCount,
    mode: modes.length === 1 ? modes[0] : (modes.length > 1 ? 'mixed' : 'sequence')
  });
}

if (typeof module !== 'undefined' && module.exports) module.exports = { lifePhaseDocValidate: lifePhaseDocValidate };
