/*
 * 函数索引（TOC）：applyTodoRepeat/confirmAddTodo/_addPlanDate/todosDoneOn/_logTodoDone/_unlogTodoDone/_syncTodoPartialLog/toggleTodo/showDeleteConfirm/executeDelete/todoRowTap/_todoEyesDay（+21 更多）
 */
// @layer: L1
/* ============================================================
 * ui_todo_actions.js · 由 ui_todo.js 第 749–1457 行连续段拆出（纯移动，不改逻辑）
 * 职责：规则落盘确认 / 完成流水 / 勾选与删除 / 眼睛 / 展开 / 排序 / 子任务增删与全选
 * ============================================================ */
/* 把规则挂到任务上（新增/编辑共用）：
 *   last   —— 保留原值，没有才落今天（幂等闸门，不能被编辑动作刷新）
 *   anchor —— interval 才用；同一档位内保留原锚点，别的档位转过来才重锚到今天
 *   next   —— 永远按「今天之后的下一个命中日」重算：规则没变时结果相同（幂等） */
function applyTodoRepeat(t, r) {
  const today = getTodayStr();
  const prev = normTodoRepeat(t.repeat);
  if (!r) { t.repeat = null; return; }
  const prevMode = prev ? prev.mode : '';
  const prevAnchor = prev ? prev.anchor : null;
  const prevLast = prev ? prev.last : null;
  const out = Object.assign({}, r);
  if (r.mode === 'interval') out.anchor = prevMode === 'interval' && prevAnchor ? prevAnchor : today;
  out.last = prevLast || today;
  out.next = nextTodoRepeatDate(out, today, false);
  t.repeat = out;
  /* 排期段的锚点必须落在规则命中的日子上。
     段的日期既是"这一天有安排"，也是重复时**平移的基准**：一段挂在周三、
     规则是「每周日」，那么周三不画（规则不认这天）、周日也画不对（基准是周三）。
     所以规则一变，就把整组段挪到「从基准日算起最近的一个命中日」，钟点不动。
     例：周三建的「每周日 20:00」→ 段自动落到这周日 20:00。 */
  const _segs = todoBlocksOf(t, appData.settings);
  if (_segs.length) {
    const _base = String(_segs[0].start).slice(0, 10);
    if (_base && !todoRepeatMatches(out, _base)) {
      const _hit = nextTodoRepeatDate(out, _base, true);
      const _shift = _hit ? daysBetweenStr(_base, _hit) : 0;
      if (_hit && _shift > 0) {
        t.blocks = normExtraBlocks(_segs.map(function (b) {
          const sm = tbHHMMToMin(b.start), em = tbHHMMToMin(b.end);
          if (sm == null || em == null) return null;
          const s2 = addDaysStr(String(b.start).slice(0, 10), _shift);
          const e2 = addDaysStr(String(b.end).slice(0, 10), _shift);
          return s2 && e2 ? { start: s2 + ' ' + tbMinToHHMM(sm), end: e2 + ' ' + tbMinToHHMM(em) } : null;
        }).filter(Boolean));
        showToast('排期已跟着「' + todoRepeatLabel(out) + '」挪到 ' + _hit.slice(5).replace('-', '/') + ' 那天');
      }
    }
  }
}
function confirmAddTodo() {
  const _ext = (typeof addTodoExtRead === 'function') ? addTodoExtRead() : null;
  const parsed = parseTodoShortSyntax(document.getElementById('addTodoTitle').value);
  const title = parsed.title;
  if (!title) {
    showToast('请输入任务标题');
    return;
  }
  const detail = document.getElementById('addTodoDetail').value.trim();
  const tagEl = document.getElementById('addTodoTag');
  const tag = (tagEl && tagEl.value.trim()) || parsed.tag;
  const dlEl = document.getElementById('addTodoDeadline');
  const deadline = dlEl && dlEl.value ? dlEl.value : parsed.deadline;
  const rmEl = document.getElementById('addTodoRemind');
  const remindAt = (rmEl && normDT(rmEl.value)) || parsed.remindAt || null;
  const pomoEl = document.getElementById('addTodoPomodoros');
  const pomodoros = pomoEl && pomoEl.value ? parseFloat(pomoEl.value) : parsed.pomodoros;
  const _repFinal = readRepeatUI('addTodo');
  /* 排期段：草稿里画了几段就存几段。
     段之间不允许重叠（加的时候已经拦过），保存时不再二次过滤 ——
     用户画的时间不该在"确定"这一步被悄悄丢掉。 */
  const _blocksFinal = normExtraBlocks(_addBlockDraft);
  const newTodo = {
    id: Date.now(),
    uid: newUid('todo'),
    updatedAt: Date.now(),
    title: title,
    done: false,
    detail: detail,
    pomodoros: pomodoros ? pomodoros : null,
    subs: collectNewTodoSubs(),
    actualPomodoros: 0,
    timeSpent: 0,
    tag: tag,
    deadline: deadline || null,
    remindAt: remindAt || null,
    reminded: false,
    /* 排期就是用户在网格上画的那几段，没画就没有 —— 这里**不自动生成段**。
       归属哪天写进 planDate：只影响「切到那天列表里能看到」，不产生闹钟也不画块。
       查看日就是今天时不写（今天的事不需要额外标注）。 */
    planDate: _addPlanDate(),
    blocks: _blocksFinal.length ? _blocksFinal : undefined,
    quad: readAddTodoQuad(),
    repeat: null
  };
  /* 重复周期：'' / null = 一次性任务（老行为） */
  applyTodoRepeat(newTodo, _repFinal);
  /* 后来补进弹窗的三块：人生目标 / 手机闹钟清单（勾了才带；日历标记在保存后直接调桥） */
  if (_ext) {
    if (_ext.goalId) newTodo.lifeGoalId = _ext.goalId;
    if (_ext.alarmOn && _ext.alarms && _ext.alarms.length) newTodo.alarmTimes = _ext.alarms;
  }
  appData.todos.push(newTodo);
  /* 标签库：收集用过的标签供下次快速复用 */
  if (tag) {
    if (!appData.usedTags) appData.usedTags = [];
    if (appData.usedTags.indexOf(tag) < 0) {
      appData.usedTags.unshift(tag);
      if (appData.usedTags.length > 30) appData.usedTags = appData.usedTags.slice(0, 30);
    }
  }
  saveData();
  renderTodos();
  refreshTodoSelect();
  closeModal('addTodoModal');
  _addBlockDraft = []; /* 已落盘，草稿使命结束；下次打开从空开始 */
  /* 写进日历 / 加到手机闹钟：保存成功后再调桥（失败只提示，不回滚刚建好的计划） */
  if (_ext && _ext.writeCal && typeof planSysCal === 'function') {
    try { planSysCal(newTodo.id); } catch (e) { if (window.__silent) window.__silent(e, '01e:addCal'); }
  }
  if (_ext && _ext.alarmOn && _ext.alarms && _ext.alarms.length && typeof todoAlarmSetAll === 'function') {
    try { todoAlarmSetAll(newTodo.id); } catch (e2) { if (window.__silent) window.__silent(e2, '01e:addAlarm'); }
  }
  if (typeof addTodoExtReset === 'function') addTodoExtReset();
  const extra = [];
  if (deadline) extra.push('最晚完成日 ' + (deadline.length >= 10 ? deadline.slice(5) : deadline));
  if (remindAt) extra.push((remindAt.length > 5 ? remindAt.slice(5, 10) + ' ' + fmtClockHM(remindAt) : remindAt) + ' 提醒');
  if (newTodo.repeat) extra.push('🔄 ' + todoRepeatLabel(newTodo.repeat));
  if (newTodo.blocks && newTodo.blocks.length) extra.push('排期 ' + newTodo.blocks.length + ' 段');
  if (_ext && _ext.writeCal) extra.push('📅 写进日历');
  if (_ext && _ext.alarmOn && _ext.alarms && _ext.alarms.length) extra.push('⏰ 手机闹钟 ' + _ext.alarms.length + ' 个');
  if (_ext && _ext.goalId) extra.push('挂到人生目标');
  showToast('计划已添加' + (extra.length ? '（' + extra.join(' · ') + '）' : ''));
}
/* 新建计划时「属于哪天」：正在看哪天就归哪天，看今天则不写。
   只记归属，不产生提醒、不画排期块 —— 用户要的是「那天列表里能看到这条」。 */
function _addPlanDate() {
  const vd = typeof window.tbAnchorDateStr === 'function' ? window.tbAnchorDateStr() : '';
  if (!vd || vd === getTodayStr()) return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(vd) ? vd : undefined;
}
/* 弹窗草稿 → 选段模式 → 回填。三个入口都挂 window：内联 onclick 只认全局属性。 */
window.tbOpenAddTodoWithDraft = tbOpenAddTodoWithDraft;
window.tbAddDraftExtraBlock = tbAddDraftExtraBlock;
window.tbRemoveDraftExtraBlock = tbRemoveDraftExtraBlock;
window.tbDraftExtraBlocks = tbDraftExtraBlocks;
window.tbReadAddTodoDraft = _readAddTodoDraft;
/* ===== 待办「完成流水」=====
 * 「每日总结」里的「✅ 完成任务」不能靠数 appData.todos 里 done=true 的条数 ——
 * 待办状态第二天 0 点就被自动清空（见 checkNewDay），那样回看任何一天都只剩 0。
 * 完成是一件事，就得在发生的那一刻记下来：勾选 → 往当天流水里写一条；
 * 取消勾选 → 把这条撤掉（按 doneAt 定位当时那天，跨天反悔也能删对）。
 * 待办列表本身仍然只装「当前任务」，不会被历史撑大。 */
function todosDoneOn(ds) {
  /* 取「当天勾过的」并集：既有完成流水（跨天仍可回看），也含此刻仍处于已完成
     状态的待办（老数据没有流水，不能因此显示 0）。
     ★ partial 条（只勾了子计划、整条计划没打勾）不算「完成一项」：
       否则统计页/每日总结会把「推进了一步」说成「做完了一件事」。 */
  const ids = {};
  const arr = (appData.todoDoneLog || {})[ds];
  if (Array.isArray(arr)) arr.forEach(function (x) {
    if (x && x.id !== undefined && !x.partial) ids[String(x.id)] = 1;
  });
  if (ds === getTodayStr()) {
    (appData.todos || []).forEach(function (t) { if (t && t.done) ids[String(t.id)] = 1; });
  }
  return Object.keys(ids).length;
}
function _logTodoDone(t) {
  if (!appData.todoDoneLog || typeof appData.todoDoneLog !== 'object') appData.todoDoneLog = {};
  const ds = getTodayStr();
  if (!Array.isArray(appData.todoDoneLog[ds])) appData.todoDoneLog[ds] = [];
  const arr = appData.todoDoneLog[ds];
  const _hit = arr.filter(function (x) { return x && idEq(x.id, t.id); })[0];
  if (!_hit) {
    /* 顺手快照计划的步骤与标签：日志里的「今天完成」不能只有个标题，
       否则计划再细，回顾时也看不出这一步属于哪个计划、走到哪了。 */
    arr.push({
      id: t.id,
      title: t.title || '',
      ts: Date.now(),
      quad: t.quad || null,
      tag: t.tag || null,
      subs: snapshotPlanSubs(t)
    });
  } else if (_hit.partial) {
    /* 之前只勾了几步子计划，现在整条打勾了：把那条「推进中」升级成完成，
       不要再冒一条重复的计划名。 */
    _hit.partial = false;
    _hit.subs = snapshotPlanSubs(t);
    _hit.ts = _hit.ts || Date.now();
  }
  t.doneAt = Date.now();
  /* ★ 同时冻结"这一天本来要几点做"：完成后次日 checkNewDay 会把这条一次性计划
     整个删掉，届时日程表的预计块就无从算起。
     快照跟着"完成的那一天"走，删不删计划都不影响它。
     ★ 多段计划可能横跨好几天：每个有块的日期各冻一份，只拍主段那天会让另一天的块消失。
     已完成的计划不该在未来的日程上继续占块，所以只拍今天及以前。 */
  const _today = getTodayStr();
  const _dates = todoBlockDates(t);
  if (_dates.length) {
    _dates.forEach(function (d) { if (d <= _today) pushTodoSchedSnapshot(t, d); });
  } else {
    pushTodoSchedSnapshot(t, todoMainDateOf(t) || ds);
  }
}
function _unlogTodoDone(t) {
  const ds = t.doneAt ? getDateStr(t.doneAt) : getTodayStr();
  const arr = (appData.todoDoneLog || {})[ds];
  /* 取消完成 ≠ 今天什么都没干：手动勾过的子计划还留着，
     那就退回到「只完成了几步」，而不是整条从日志里消失。 */
  if (Array.isArray(arr)) {
    const _p = todoSubProgress(t);
    const _keep = _p.done > 0 && _p.total > 0;
    appData.todoDoneLog[ds] = arr
      .filter(function (x) { return !x || !idEq(x.id, t.id) || _keep; })
      .map(function (x) {
        if (x && idEq(x.id, t.id)) {
          x.partial = true;
          x.subs = snapshotPlanSubs(t);
        }
        return x;
      });
  }
  /* 撤回完成 = 这件事没发生过：**只撤完成那一天**的快照。
     ★ 不能按 id 全删：多段计划可能还有更早的日子（那些段已从活对象里清掉、
       只剩快照），全删会让历史那天永久少一块。 */
  dropTodoSchedSnapshot(t.id, ds);
  delete t.doneAt;
}
/* 子计划完成的流水：整条计划没打勾、只勾了里面某一步，也要在日志「今天完成」里留痕。
   记进同一张 todoDoneLog，用 partial:true 标「计划本身没完成」，主行不显示 ✅，
   改显示「1/3 步」。整条打勾后由 _logTodoDone 原地升级，不会多出一条。
   全部子计划都取消勾 → 这条也撤掉（今天对这条计划确实什么都没留下）。 */
function _syncTodoPartialLog(t) {
  if (!t) return;
  if (!appData.todoDoneLog || typeof appData.todoDoneLog !== 'object') appData.todoDoneLog = {};
  /* 整条已完成：写流水是 toggleTodo 的活，这里不掺和 */
  if (t.done) return;
  const ds = getTodayStr();
  if (!Array.isArray(appData.todoDoneLog[ds])) appData.todoDoneLog[ds] = [];
  const arr = appData.todoDoneLog[ds];
  const _at = arr.filter(function (x) { return x && idEq(x.id, t.id); })[0];
  const p = todoSubProgress(t);
  if (!p.done || !p.total) {
    /* 子计划全被取消勾：撤掉今天这条 partial（已完成历史不动） */
    if (_at && _at.partial) {
      const i = arr.indexOf(_at);
      if (i >= 0) arr.splice(i, 1);
    }
    return;
  }
  if (_at) {
    if (!_at.partial) return; /* 已整条完成的历史，别被子计划的反复勾降级 */
    _at.subs = snapshotPlanSubs(t);
    return;
  }
  arr.push({
    id: t.id,
    title: t.title || '',
    ts: Date.now(),
    quad: t.quad || null,
    tag: t.tag || null,
    subs: snapshotPlanSubs(t),
    partial: true
  });
}
function toggleTodo(id) {
  const t = appData.todos.find(x => idEq(x.id, id));
  if (t) {
    const _wasDone = t.done;
    t.done = !t.done;
    touchRecord(t);   /* 勾选/取消也是一次修改：同步要知道「这条变了」 */
/* 任务「实际完成」= 标记完成的那一刻；取消完成则抹掉（状态可逆，字段也要可逆）。
   实际开始由 stampTodoActualStart() 在第一次开番茄时落，二者都是只读快照，
   不参与任何统计口径（统计仍只看 records）。 */
    if (t.done) {
/* 每次勾上都**重打**时间戳：写 `if (!t.actualEnd)` 的话，取消再勾会留着上一次的结束时间，与实际不符。 */
      t.actualEnd = Date.now();
    } else {
      delete t.actualEnd;
    }
    if (t.done) _logTodoDone(t);
    else _unlogTodoDone(t);
    /* 勾选/取消都算「本人对今天这一轮表了态」→ 清掉"跳过本次"标记，
       否则跳过后再勾上，行还挂着「已跳过」徽标，自己跟自己打架 */
    t.skippedDate = null;
    /* 完成时仅把「尚未完成」的子任务自动打勾，并记下这批自动勾（会话级内存）；
       若紧接着取消完成，只恢复这批自动勾——手动勾过的子任务不受影响，误触也能无损反悔 */
    if (t.done && t.subs) {
      const _auto = [];
      (t.subs || []).forEach(function (s, si) {
        /* 脏项直接跳过：老存档里可能有 null，读 s.done 会抛错，连带整条列表渲染失败 */
        if (!s || typeof s !== 'object') return;
        if (!s.done) {
          s.done = true;
          _auto.push(si);
        }
      });
      if (_auto.length) {
        if (!window.__todoAutoSubs) window.__todoAutoSubs = {};
        window.__todoAutoSubs[t.id] = _auto;
      }
    } else if (!t.done && window.__todoAutoSubs && window.__todoAutoSubs[t.id]) {
      const _auto = window.__todoAutoSubs[t.id];
      (t.subs || []).forEach(function (s, si) {
        if (!s || typeof s !== 'object') return;
        if (_auto.indexOf(si) >= 0) s.done = false;
      });
      delete window.__todoAutoSubs[t.id];
    }
    /* ★ 勾上/取消勾这一下**立刻落盘**，不留 300ms 防抖窗口。
       「昨天明明完成了英语，日志里那条今天没了」：完成记录写在
       todoDoneLog 里，而 saveData() 是 300ms 后合并写一次 —— 手一快退出、
       或系统回收掉 WebView，这一下就白点了，下次打开看到的正是"没完成"。
       勾选是低频、用户亲自点的动作，同步写一次的代价（一次 JSON.stringify）
       远小于"做了等于没做"。 */
    saveDataNow();
    renderTodos();
    refreshTodoSelect();
    try {
      renderTaskSummary();
    } catch (e) { if (window.__silent) window.__silent(e, '01e:toggleTodo'); }
    renderTimerRankStrip();
    if (timerState.linkedTodoId === id) renderTimerSubs();
    /* 任务完成微庆祝（音效 + 触感 + 轻量 toast），仅未完成→完成触发 */ if (!_wasDone && t.done) {
      playSound('taskDone'); window.__bottleBubble && window.__bottleBubble.notify({ type: 'taskDone' });
      if (navigator.vibrate) navigator.vibrate(45);
      showToast('✅ ' + t.title);
    } else if (_wasDone && !t.done) {
      if (navigator.vibrate) navigator.vibrate(20);
    }
  }
}
function showDeleteConfirm(id) {
  __setTodoToDeleteId(id);
  /* 0.8（R3/C3②）：这条计划写过日历日程时，在弹窗里补一行「同时删掉日历里的日程？」
     （默认勾上：用户删计划的意图通常包含"别再提醒我了"；取消勾选就只删 App 内的）。
     插 DOM 的活全在 plan_sys.js 里，模板文件一个字没改 —— 删掉那个文件即还原。 */
  var _t = (appData.todos || []).filter(function (x) { return idEq(x.id, id); })[0];
  if (typeof planSysDeleteHint === 'function') planSysDeleteHint(_t);
  showModal('deleteConfirmModal');
}
function executeDelete() {
  if (!todoToDeleteId) return;
  var _goneTodo = appData.todos.filter(x => idEq(x.id, todoToDeleteId));
  /* 勾着"同时删掉日历日程"才删（C-12 取消勾选 → 日历里那条留着）。
     删除是异步的（桥调用），**不 await**：删计划本身不能被一次日历写入拖住，
     日历那边失败也不该让计划删不掉（账本各管各的）。 */
  var _delChk = document.getElementById('planDelCalChk');
  var _withCal = !!(_delChk && _delChk.checked);
  if (_withCal && typeof planSysCalDelete === 'function') {
    _goneTodo.forEach(function (x) {
      /* 判据与弹窗那一行（`planSysDeleteHint`）**同一份**：有主 id，或者还剩例外日 id。
         只看 `calEventId > 0` 会漏掉一种真实状态 —— 主事件被用户在系统日历里删掉了
         （`planSysVerifyWritten` 把 calEventId 清了）、而单日改期的那几条还在，
         计划删掉之后它们就成了日历里几条说不清来历的幽灵日程。 */
      if (!x) return;
      var hasDay = (typeof planSysDayIdList === 'function') && planSysDayIdList(x).length > 0;
      if (Number(x.calEventId) > 0 || hasDay) planSysCalDelete(x);
    });
  }
  appData.todos = appData.todos.filter(x => !idEq(x.id, todoToDeleteId));
  _goneTodo.forEach(function (x) { tombstone(x.uid, 'todo'); });
  delete todoAutoSaveTimers[todoToDeleteId];
  delete expandedTodos[todoToDeleteId];
  saveData();
  renderTodos();
  refreshTodoSelect();
  showToast('已删除');
  closeModal('deleteConfirmModal');
  __setTodoToDeleteId(null);
}
/* 点任务正文 = 展开详情（等同于点最右边那个箭头）。
   原来唯一的入口是行尾一个 24px 的 ▾ —— 手机上一个 24px 的角落按钮是
   最难命中的东西，而整行 300 多像素的正文点下去什么都不会发生。
   子任务行、行内按钮要自己处理点击，所以先判来源，命中它们就不展开。 */
function todoRowTap(id, ev) {
  const t = ev && ev.target;
  if (t && t.closest && t.closest('button, a, input, .tf-sub, .todo-checkbox')) return;
  /* 点正文直接打开可编辑的页签抽屉（不再「展开只读 → 再点设置」两级跳） */
  if (expandedTodos[id] === true) { toggleTodoExpand(id); return; }
  if (typeof todoSubCommit === 'function') todoSubCommit(id);
  expandedTodos[id] = true;
  editingTodos[id] = true;
  renderTodos();
}

/* =====「今天先不看」：眼睛按钮 =====
 * 用户要的是"这条我今天不想看到它"，不是删除、不是完成、不是跳过周期。
 * 做法：只写一个日期字段 t.eyesOff = 'YYYY-MM-DD'（那天），别的一律不动。
 *   · 不记完成记录 —— 明天它还是没做，不会平白多出一次"完成"；
 *   · 不推到下一个周期 —— 「跳过本次」管的是排期，这里管的是"看不看"；
 *   · 明天自然回来 —— 判断是字符串相等，不需要任何清理逻辑。
 * 作用范围：列表、日程网格、主页今日待办（凡是走 _todoViewGroups / 网格取数的都在内）。
 * 反馈：收起来的条数会在列表底部写出来，点一下就能全部恢复 —— 藏起来的东西必须有出口。 */
function _todoEyesDay() {
  try {
    const s = (typeof window.tbTodoSplitForDate === 'function') ? window.tbTodoSplitForDate() : null;
    if (s && s.date) return String(s.date).slice(0, 10);
  } catch (e) { console.warn('tbTodoSplitForDate 不可用，眼睛按今天算', e); }
  return getTodayStr();
}
function _todoById(id) {
  const list = appData.todos || [];
  for (let i = 0; i < list.length; i++) {
    if (String(list[i] && list[i].id) === String(id)) return list[i];
  }
  return null;
}
function eyesOffTodoToday(id) {
  const t = _todoById(id);
  if (!t) return;
  const day = _todoEyesDay();
  /* ★ 不代开总闸（2026-10-27 用户第二次报「再点一下怎么不能取消」后的修正）。
     代开总闸会让条目当场消失、卡片连同这个眼睛一起没了 —— 用户就再也点不到它取消。
     现在：闸关着时点 = 只打标记，条目照旧在列表里、按钮变实心，再点一下就取消；
     闸开着时点 = 立刻收起，逐条取消走底部回执。 */
  t.eyesOff = day;
  saveData();
  renderTodos();
  if (typeof renderTimeBlockGrid === 'function') renderTimeBlockGrid();
  delete editingTodos[id];
  /* 闸的状态**只读不写**：它决定这条是不是现在收起来，但绝不因这次点击而改变 */
  const _gateOn = !!getSortPrefs().todos.hideDone;
  const isToday = day === getTodayStr();
  showToast('「' + (t.title || '这条计划') + '」' + (isToday ? '今天先不看了' : '这天先不看了') +
    (_gateOn ? ' · 明天会自动回来' : ' · 右侧眼睛打开后才会收起，再点它可以取消'),
    false, function () { eyesOnTodo(id); });
}
/* 点同一个眼睛就切回来 —— 用户 2026-10-27 报的「再点一下怎么不能取消」就是这个。
   之前的实现里只有"标记"，没有"取消"，再点等于又标记了一遍（幂等、毫无反馈）。 */
function toggleTodoEyesOff(id) {
  const t = _todoById(id);
  if (!t) return;
  if (t.eyesOff) { eyesOnTodo(id); return; }
  eyesOffTodoToday(id);
}
function eyesOnTodo(id) {
  const t = _todoById(id);
  if (!t || !t.eyesOff) return;
  const day = t.eyesOff;
  delete t.eyesOff;
  saveData();
  renderTodos();
  if (typeof renderTimeBlockGrid === 'function') renderTimeBlockGrid();
  showToast('「' + (t.title || '这条计划') + '」放回 ' + day + ' 的列表了', true);
}
function toggleTodoEyeHint() {
  _todoEyeHintOpen = !_todoEyeHintOpen;
  renderTodos();
}
/* 底部"恢复"：一次性放回这一天被收起的全部（按当前查看日，不是按今天） */
function eyesOnAllTodos() {
  const day = _todoEyesDay();
  let n = 0;
  (appData.todos || []).forEach(function (t) {
    if (t && todoEyesOff(t, day)) { delete t.eyesOff; n++; }
  });
  if (!n) return;
  _todoEyeHintOpen = false;
  saveData();
  renderTodos();
  if (typeof renderTimeBlockGrid === 'function') renderTimeBlockGrid();
  showToast('已放回 ' + n + ' 条', true);
}
function toggleTodoExpand(id) {
  /* 收起前先把子任务草稿入列 + 把展开区里未落盘的编辑落盘（只保存不重建，避免两次重建打架） */
  if (expandedTodos[id] && typeof todoSubCommit === 'function') todoSubCommit(id);
  if (expandedTodos[id]) forceSaveTodoDetail(id, true);
  expandedTodos[id] = !expandedTodos[id];
  if (!expandedTodos[id]) delete editingTodos[id];
  renderTodos();
}
/* 展开区里「详情」与「设置（编辑）」两种模式的切换。
   详情模式是只读的，编辑控件全部收走；点「设置」才展开表单。 */
function toggleTodoEdit(id) {
  if (editingTodos[id] && typeof todoSubCommit === 'function') todoSubCommit(id);
  if (editingTodos[id]) forceSaveTodoDetail(id, true);
  editingTodos[id] = !editingTodos[id];
  renderTodos();
}
function setTodoSort(by) {
  const p = getSortPrefs().todos;
  if (p.by === by && by !== 'manual') {
    p.dir = p.dir === 'asc' ? 'desc' : 'asc';
  } else {
    p.by = by;
    p.dir = TODO_SORT_DEF_DIR[by] || 'asc';
  }
  saveData();
  renderTodos();
  updateSortBarUI();
}
function toggleTodoSortDir() {
  const p = getSortPrefs().todos;
  /* 手动排序没有方向概念 */
  if (p.by === 'manual') return;
  p.dir = p.dir === 'asc' ? 'desc' : 'asc';
  saveData();
  renderTodos();
  updateSortBarUI();
}
/* 眼睛图标：睁眼 = 正在显示已完成；闭眼（带斜杠）= 已隐藏。
   内联 SVG 而不是 emoji：👁 在部分安卓字体里是彩色方块/带脸，和按钮风格不搭。 */
function tbDoneEyeSvg(hidden) {
  if (hidden) {
    return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 19C5 19 1 12 1 12a18.45 18.45 0 0 1 5.06-5.94"/>' +
      '<path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 7 11 7a18.5 18.5 0 0 1-2.16 3.19"/>' +
      '<path d="M1 1l22 22"/><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/></svg>';
  }
  return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
}
/* 隐藏 / 显示「今天已完成」：只改视图开关，不动任何任务数据。
   ★ 全仓**唯一**允许写 hideDone 的地方就是这里（`rg "hideDone *=" src/scripts` 可证）。
   单条小眼睛（eyesOffTodoToday / eyesOnTodo / eyesOnAllTodos）只写 t.eyesOff，
   对闸的状态一律只读 —— 点一条计划不会把右上角那个开关连带拨动。 */
function toggleTodoDoneHidden() {
  const p = getSortPrefs().todos;
  p.hideDone = !p.hideDone;
  saveData();
  renderTodos();
  updateSortBarUI();
  /* 开关必须有回话：眼睛只变个图标，用户看不出"现在到底藏了什么"。
     打开时说清藏了两类（已完成的 + 今天不做的周期任务），并给出条数；
     关掉时说清全放出来了。条数取 renderTodos 刚算好的实际结果，不另算一套。 */
  const _nDone = _todoDoneHidden || 0;
  const _nRep = _todoRepOffCount || 0;
  const _nEye = _todoEyeOffCount || 0;
  if (p.hideDone) {
    const _parts = [];
    if (_nDone) _parts.push('已完成 ' + _nDone + ' 条');
    if (_nRep) _parts.push('今天不做的周期任务 ' + _nRep + ' 条');
    if (_nEye) _parts.push('今天先不看 ' + _nEye + ' 条');
    showToast(_parts.length ? '已隐藏：' + _parts.join('、') : '已隐藏：当前没有可藏的任务');
  } else {
    /* 关闸 = 全放出来，但单条标记不丢（明天照旧自动清），要说出来，
       不然用户会以为"点过的眼睛被这次开关取消了"。 */
    showToast('已显示全部任务' + (_nEye ? '（' + _nEye + ' 条今天先不看的标记还在，再打开眼睛仍会收起）' : ''));
  }
}
function setHabitSort(by) {
  const p = getSortPrefs().habits;
  if (p.by === by && by !== 'manual') {
    p.dir = p.dir === 'asc' ? 'desc' : 'asc';
  } else {
    p.by = by;
    p.dir = by === 'title' || by === 'checked' ? 'asc' : 'desc';
  }
  saveData();
  renderHabits();
  updateSortBarUI();
}
function toggleHabitSortDir() {
  const p = getSortPrefs().habits;
  if (p.by === 'manual') return;
  p.dir = p.dir === 'asc' ? 'desc' : 'asc';
  saveData();
  renderHabits();
  updateSortBarUI();
}
/* 手动排序：上移/下移（交换数组位置，数组顺序即显示顺序）。
   周计划视图下**显示顺序 ≠ 数组顺序**（三分组 + 排序偏好），所以不能简单 i±1：
   必须按同屏可见邻居换位——把本任务摘出来、插到目标邻居旁边。
   分组是数据驱动的（归日判定在 01eA），跨组移动不改变组成员身份，
   此时数组换位只影响组内 manual 顺序，视觉上可能不动——那是语义正确的边界。 */
function moveTodo(id, dir) {
  const _g = _todoViewGroups();
  /* 折叠的组不在屏幕上 —— 换位只能按**可见**邻居算。
     否则把任务挪到折起来的那行旁边：数组序变了、屏幕上看不出任何变化
     （"可见邻居换位"的约定就破了）。折起来的组此时视同不存在。 */
  const _vis = _g[0].concat(_carryFolded ? [] : _g[1], _g[2], _g[3]);
  const _i = _vis.findIndex(function (t) { return idEq(t.id, id); });
  if (_i < 0) return;
  const _j = _i + dir;
  if (_j < 0 || _j >= _vis.length) return;
  const _t = appData.todos.find(function (t) { return idEq(t.id, id); });
  const _nb = _vis[_j];
  if (!_t || !_nb) return;
  appData.todos.splice(appData.todos.indexOf(_t), 1);
  /* 先摘除自己，邻居在数组里的下标已生效：上移插到邻居前，下移插到邻居后 */
  appData.todos.splice(appData.todos.indexOf(_nb) + (dir > 0 ? 1 : 0), 0, _t);
  saveData();
  renderTodos();
}
function moveHabit(id, dir) {
  const i = appData.habits.findIndex(h => idEq(h.id, id));
  const j = i + dir;
  if (i < 0 || j < 0 || j >= appData.habits.length) return;
  const h = appData.habits.splice(i, 1)[0];
  appData.habits.splice(j, 0, h);
  saveData();
  renderHabits();
}
function updateSortBarUI() {
  const p = getSortPrefs();
  /* select：手动模式显示「✋ 手动」，选字段时显示对应值 */
  const ts = document.getElementById('todoSortBy');
  if (ts) ts.value = p.todos.by;
  const hs = document.getElementById('habitSortBy');
  if (hs) hs.value = p.habits.by === 'manual' ? 'manual' : p.habits.by;
  /* 旧的两颗「✋ 手动」快捷按钮已删：它们和 select 里的「✋ 手动」是同一个
     选项的两套入口，同时显示时会出现「✋ 手动 高亮 + select 写着创建时间」
     的矛盾。排序模式只有 select 一处入口。 */
  /* 自定义顺序 / 时间块：方向按钮无意义 → 隐藏 */
  const td = document.getElementById('todoSortDir');
  if (td) {
    td.style.display = p.todos.by === 'manual' ? 'none' : '';
    td.textContent = p.todos.dir === 'asc' ? '↑' : '↓';
  }
  /* 眼睛与方向按钮并排：方向按钮在手动模式下隐藏，眼睛始终在（它是筛选，不是排序） */
  const te = document.getElementById('todoDoneToggle');
  if (te) {
    const _hide = !!p.todos.hideDone;
    te.innerHTML = tbDoneEyeSvg(_hide);
    te.title = _hide ? '显示今天已完成的任务' : '隐藏今天已完成的任务';
    te.setAttribute('aria-pressed', _hide ? 'true' : 'false');
    te.classList.toggle('is-on', _hide);
  }
  const hd = document.getElementById('habitSortDir');
  if (hd) {
    hd.style.display = p.habits.by === 'manual' ? 'none' : '';
    hd.textContent = p.habits.dir === 'asc' ? '↑' : '↓';
  }
}
/* 子任务（新增）：主计划下可拆解子步骤，可折叠展开；勾选后与计时界面同步 */
function toggleTodoSub(id, si) {
  const t = appData.todos.find(function (x) {
    return idEq(x.id, id);
  });
  if (!t || !(t.subs || [])[si]) return;
  t.subs[si].done = !t.subs[si].done;
  /* 记下勾掉的时刻：专注记录的快照按它过滤，保证「下午 3 点那条记录只算 3 点前完成的步骤」 */
  if (t.subs[si].done) t.subs[si].doneAt = Date.now();
  else delete t.subs[si].doneAt;
  /* 整条计划没打勾、只勾了里面一步，也要在日志「今天完成」里留痕（见 _syncTodoPartialLog） */
  _syncTodoPartialLog(t);
  /* 子结构改动 → 父待办打戳 + 入队（同步只认父的 uid+updatedAt） */
  touchParentOfSub(t, t.subs[si].uid);
  saveData();
  renderTodos();
  if (timerState.linkedTodoId === id) renderTimerSubs();
}
function addTodoSub(id, directVal) {
  const t = appData.todos.find(function (x) {
    return idEq(x.id, id);
  });
  if (!t) return;
  const inp = document.getElementById('todo_sub_input_' + id);
  let _v = (directVal != null) ? String(directVal) : (inp ? inp.value : '');
  if (!_v && typeof todoSubDraftGet === 'function') _v = todoSubDraftGet(id);
  const v = String(_v || '').trim();
  if (!v) {
    showToast('请输入子任务内容');
    return;
  }
  if (typeof todoSubDraftClear === 'function') todoSubDraftClear(id);
  if (!t.subs) t.subs = [];
  t.subs.push({ id: Date.now() + Math.floor(Math.random() * 999), uid: newUid('sub'), updatedAt: Date.now(), title: v, done: false, pomodoros: null });
  /* 新子任务自己带 uid（保持不动）；父待办必须同时打戳入队，否则这条子任务发不出去 */
  touchParentOfSub(t, t.subs[t.subs.length - 1].uid);
  saveData();
  renderTodos();
  if (timerState.linkedTodoId === id) renderTimerSubs();
  showToast('✅ 已添加子任务');
}
/* ★ `setTodoSubPomo` 已删。
   子任务「预计番茄」的写入入口在 eb5c4a4 就随输入框一起拿掉了，函数此后零调用（白名单里也没有），
   只留下一个靠 inline onclick 才能触发、而 onclick 已被删掉的悬挂符号。
   数据字段 `subs[].pomodoros` 保留不删（老存档里可能还有值），只是全站既不显示也不计入。 */
function deleteTodoSub(id, si) {
  const t = appData.todos.find(function (x) {
    return idEq(x.id, id);
  });
  if (!t || !(t.subs || [])[si]) return;
  t.subs.splice(si, 1);
  /* 删子任务也要让父待办「变过」：父戳不变 = 对端永远看不到这次删除 */
  touchParentOfSub(t);
  saveData();
  renderTodos();
  if (timerState.linkedTodoId === id) renderTimerSubs();
}
/* 一次勾选 / 取消全部子任务（展开态进度条右侧的按钮）。
   只改子任务，不替用户把父任务也判完成 —— 那一步该由本人决定。 */
function toggleAllTodoSubs(id, on) {
  const t = appData.todos.find(function (x) {
    return idEq(x.id, id);
  });
  if (!t) return;
  /* 父任务已完成时不动子任务：「父完成、子全未完成」是自相矛盾的状态，
     用户看到只会以为数据坏了。渲染层也不给这个按钮，这里是第二道闸。 */
  if (t.done) return;
  const subs = todoValidSubs(t);
  if (!subs.length) return;
  const want = !!on;
  const now = Date.now();
  let changed = 0;
  subs.forEach(function (s) {
    if (!!s.done !== want) changed++;
    s.done = want;
    if (want) s.doneAt = now;
    else delete s.doneAt;
  });
  /* 手动批量改过之后，上一轮「完成父任务时自动勾选」记下的下标就失效了：
     留着会让下次取消完成时按旧下标去清，可能清错行。 */
  if (window.__todoAutoSubs) delete window.__todoAutoSubs[String(t.id)];
  if (!changed) return;
  _syncTodoPartialLog(t);
  /* ★ 循环外只打一次戳：批量勾 10 条子任务，父 updatedAt 只该变一次 */
  touchParentOfSub(t);
  saveData();
  renderTodos();
  if (timerState.linkedTodoId === id) renderTimerSubs();
  showToast(want ? '已勾选全部 ' + subs.length + ' 个子任务' : '已取消全部子任务');
}