/*
 * 函数索引（TOC）：planPomoTotals/ppcCellClass/planPomoCell/renderPlanPomoTotal/renderTodos/toggleCarryFold
 */
// @layer: L1
/* ============================================================
 * ui_todo_render.js · 由 ui_todo.js 第 1458–1901 行连续段拆出（纯移动，不改逻辑）
 * 职责：计划页累计番茄 + 待办列表主渲染 renderTodos
 * ============================================================ */
/* ==================================================================
 * 【段二】待办列表渲染与行级更新：renderTodos / renderTodoRowHtml /
 *   renderTodosRows / 行级签名 / 预计结束联动 / 快捷番茄 / 下拉刷新
 * ================================================================== */

/* 计划页最底部的「累计番茄」一张卡：上面是**本自然年**的一行账，下面是全历史总番茄数。
   口径：
     · 本年  = 记录日期落在「今年 1 月 1 日 ~ 今天」的番茄（折算番茄，不是时长），
               与日志页「专注记录日历」的格子是同一批数，两处必然对得上。
     · 今天  = startTime 落在今天的那部分，单独高亮，一眼看到「今天涨了多少」。
     · 总量  = 全部记录，不分年份（卡片最下方那个大数字）。
   ★ 为什么是「本自然年」而不是「近 365 天」：滚动窗口每少一天就补进一天，
     总量天天变却看不出"又涨了"；用户明确要按自然年切（元旦清零重算）。
   长数字：一律千分位精确显示（fmtPomoGrouped），**不换成「万」**——
   换成万会出现 `1.23万 + 8 = 1.23万`，两边相等，用户会以为算错了。
   位数靠字号档位收（ppcCellClass），一万位 / 十万位都放得下。 */
function planPomoTotals() {
  let total = 0,
    today = 0,
    year = 0;
  const todayStr = getTodayStr();
  const yearStart = todayStr.slice(0, 4) + '-01-01';
  (appData.records || []).forEach(function (r) {
    const p = getPomos(r);
    if (!p) return;
    total += p;
    const ds = r && r.startTime ? getDateStr(r.startTime) : '';
    if (!ds) return;              /* 没有时间的记录只进总量，不猜它属于哪一天 */
    if (ds === todayStr) today += p;
    if (ds >= yearStart) year += p;
  });
  return { total: total, today: today, year: year, before: Math.max(0, year - today) };
}
/* 字号档位：按显示串长度选。3 位以内最大 → 8 位（百万级）最小。
   5 列布局单列约 105px，8 位数字在 fs-xs 下约 90px，永远塞得下。 */
function ppcCellClass(text) {
  const len = text.length;
  if (len <= 3) return 'fs-xl';
  if (len === 4) return 'fs-l';
  if (len === 5) return 'fs-m';
  if (len === 6) return 'fs-s';
  return 'fs-xs';
}
function planPomoCell(val) {
  const s = fmtPomoGrouped(val);
  return '<span class="ppc-num ' + ppcCellClass(s) + '">' + escapeHtml(s) + '</span>';
}
function renderPlanPomoTotal() {
  const host = document.getElementById('planPomoTotal');
  if (!host) return;
  const t = planPomoTotals();
  /* 一条记录都没有：不占位置（新用户打开计划页不该先看到一屏 0） */
  if (!t.total) {
    host.innerHTML = '';
    return;
  }
  host.innerHTML =
    '<div class="ppc">' +
    '<div class="ppc-scope">📅 本自然年</div>' +
    '<div class="ppc-eq">' +
    planPomoCell(t.before) +
    '<span class="ppc-op">+</span>' +
    '<span class="ppc-today">' + planPomoCell(t.today) + '</span>' +
    '<span class="ppc-op">=</span>' +
    planPomoCell(t.year) +
    '</div>' +
    '<div class="ppc-labels"><span>之前</span><span>今天</span><span>本年</span></div>' +
    /* 上面是本年的账，下面这截是全历史总量 —— 用户要「看上一年，同时知道一共多少」。
       标签和数字同一行：分两行会被读成两块信息，看着多余。 */
    '<div class="ppc-total"><span class="ppc-total-label">🍅 累计番茄（全部）</span>' +
    planPomoCell(t.total) + '</div>' +
    '</div>';
}

function renderTodos() {
  /* 出卡片前补齐每条计划自己的颜色（16 色板、同屏不重色，写回 t.tbColor；网格里那次只管当天任务） */
  try { if (typeof tbAssignColorsFor === 'function' && appData && Array.isArray(appData.todos)) tbAssignColorsFor(appData.todos); } catch (e) { if (window.__silent) window.__silent(e, '01e:assignColors'); }
  /* 必做区（任务列表顶部「今日必做」+ 目标页完整区块）与列表渲染解耦：
     无论列表是否为空/脏检查是否命中，都先刷新，避免提前 return 时必做消失 */
  try {
    renderPlanMustRows();
  } catch (e) { if (window.__silent) window.__silent(e, '01e-renderTodos'); }
  try {
    renderMustDoSection();
  } catch (e) { if (window.__silent) window.__silent(e, '01e:renderTodos'); }
  /* 计划页底部的「累计番茄」：只读 records，和 dock 一样必须在早退之前刷 */
  try {
    renderPlanPomoTotal();
  } catch (e) { if (window.__silent) window.__silent(e, '01eC:renderPlanPomoTotal'); }
  /* 计划页底部的「今日习惯」dock（2026-11-04）：与计划列表解耦 ——
     它只读 habits/habitLogs，且本函数下面有多个早退 return（空态/脏检查命中），
     所以必须在函数头刷，不能写在末尾。 */
  try {
    renderPlanHabitDock();
  } catch (e) { if (window.__silent) window.__silent(e, '01eC:renderPlanHabitDock'); }
  /* 拖拽排序中：等拖拽结束再重建，避免松手瞬间列表闪烁 */
  if (document.querySelector('.todo-item.dragging')) {
    setTimeout(function () {
      try {
        renderTodos();
      } catch (e) { if (window.__silent) window.__silent(e, '01e:renderTodos'); }
    }, 200);
    return;
  }
/* 日程规划网格：**不做成单独一页**，就摆在计划列表上方，
   和下面的计划列表同屏对照；网格只管"哪个钟点在计划、哪个钟点在动"，名字交给下面的列表。 */
  try {
    if (typeof renderTimeBlockGrid === 'function') renderTimeBlockGrid();
  } catch (e) { if (window.__silent) window.__silent(e, '01e:timeblock'); }
  /* 重建前记录正在输入的元素，重建后恢复焦点与光标（自动保存/重建不再“抢键盘”） */
  const __rfA = document.activeElement;
  const __rfId =
    __rfA && __rfA.id && (__rfA.tagName === 'INPUT' || __rfA.tagName === 'TEXTAREA' || __rfA.tagName === 'SELECT')
      ? __rfA.id
      : null;
  if (__rfId) {
    setTimeout(function () {
      try {
        const _e = document.getElementById(__rfId);
        if (_e && _e !== document.activeElement) {
          _e.focus();
          if (_e.setSelectionRange && typeof _e.value === 'string') {
            try {
              _e.setSelectionRange(_e.value.length, _e.value.length);
            } catch (e) { if (window.__silent) window.__silent(e, '01e-renderTodos'); }
          }
        }
      } catch (e) { if (window.__silent) window.__silent(e, '01e:renderTodos'); }
    }, 0);
  }
  /* 脏检查：数据没变直接跳过全量重绘（手机端反复切换页面不再卡） */
  /* 展开状态必须进脏检查签名，否则点 ▾ 后 expandedTodos 变了但签名不变，DOM 不重渲染，详情永远不显示 */
  /* ★ 修：排序偏好必须进这道脏检查签名。
     为什么：setTodoSort() 只改 sortPrefs.todos（by/dir）、不动 appData.todos，
     而旧签名只由 todos 字段拼成 → 切排序后 _sig 不变 → 命中早退 →
     「换了排序下拉，列表纹丝不动」（C46 ⑩ 抓到的真缺陷）。
     症状与 01eD 日志页 todoDoneLog 漏签名同族：数据对了、界面还是旧的。 */
  const _sp = getSortPrefs().todos;
  /* 查看日（周计划跟着网格锚定日期）。**要在脏检查签名之前算**：
     卡片上的「✅ N 段 · 共 X 分 / ⏰ 时段」依赖它（见下面 tbTodoSegList(t, _vd)），
     签名里不带日期就会「切了日期、行不重画」。 */
  const _vd = typeof window.tbAnchorDateStr === 'function' ? window.tbAnchorDateStr() : getTodayStr();
  /* 查看日进签名：眼睛会根据「今天到底轮不轮到这条周期任务」决定藏不藏，
     换了一天藏的东西就变了；签名里不带日期会「切了日期、行不重画」。 */
  const _sig = (_sp.by + ':' + _sp.dir + ':' + (_sp.hideDone ? '1' : '0') + ':' + _vd + '||') + appData.todos
    .map(function (t) {
      return (
        t.id +
        ':' +
        t.title +
        ':' +
        t.done +
        ':' +
        (t.pomodoros || 0) +
        ':' +
        (t.actualPomodoros || 0) +
        ':' +
        (expandedTodos[t.id] ? '1' : '0') +
        ':' +
        (editingTodos[t.id] ? '1' : '0') +
        ':' +
        (t.deadline || '') +
        ':' +
        (t.remindAt || '') +
        ':' +
        (t.estEnd || '') +
        ':' +
        /* 手动态进签名：同一个结束值，「自动算」与「用户指定的」标签/提示不一样，
           漏了会出现「数据变了、本行不重画」（标签还写着"自动算"）。 */
        (t.estEndManual ? 1 : 0) +
        ':' +
        todoEstEnd(t, appData.settings) +
        ':' +
        (t.tag || '') +
        ':' +
        /* 四象限（quad）必须进全量脏检查：行级签名 todoRowSig 已带 quad，
           但这里的 _sig 才是第一道门——quad 变了 _sig 没变会提前 return，
           行级签名根本没机会跑（「改了象限不刷新 / 偶发全量重建闪烁」的根因）。 */
        (t.quad || '') +
        ':' +
        String(t.detail || '').slice(0, 40) +
        ':' +
        (t.subs ? t.subs.length : 0) +
        ':' +
        (t.subs || [])
          .map(function (s) {
            /* 只进「勾没勾」：子任务的 pomodoros 已无写入口（10-17 收口），
               留在签名里只会让人误以为它还会变。
               脏项按「未完成」参与签名，别让它把签名函数本身炸掉。 */
            return s && s.done ? '1' : '0';
          })
          .join('') +
        /* 实际时段：卡片上那段「✅ …」由它算出来（唯一来源 = 记录分段 + 进行中会话）。
           不进这道签名就会出现「数据变了、DOM 不动」—— 行签名改了也没用，因为这里先 return */
        ':' + tbTodoSegList(t, _vd).map(function (s) {
          /* authMs 也进签名：卡片上的「共 X 分」读的是权威时长，
             它变了而段落没变时，签名不动就等于"数字变了界面不动" */
          return (s && s.s ? s.s : 0) + '-' + (s && s.e ? s.e : 0) + '-' + (s && s.authMs ? s.authMs : 0);
        }).join(',') +
        /* 重复规则 + 跳过本次：这两样都会改变行的长相（徽标文案、⏭ 按钮显隐），
           不进这道签名就会出现「数据变了、DOM 不动」——行签名改了也没用，因为这里先 return */
        ':' + todoRepeatSig(t.repeat) +
        ':' + (t.skippedDate || '') +
        /* ★ 「今天先不看」的标记必须进这道全量签名（2026-10-27 第三次修）。
           漏了它：点小眼睛只改 t.eyesOff，_sig 一字不变 → 函数头早退 →
           行级签名根本没机会跑（行签名里早就带了 eyesOff，等于白改）。
           症状：总闸开着点小眼睛，那一条还留在列表里、计数却少一条，
           用户看到的就是「总开关没生效」。 */
        ':' + (t.eyesOff || '') +
        /* ★ 「那个单日的添加了怎么不显示呀」—— 根因就在这一行。
           按天覆盖只改 t.dayPlan，其它字段一个不动 → _sig 不变 → 命中早退 →
           数据写进去了、界面还是「还没有哪一天单独排过」。同 C46 ⑩ 那族：数据对了、DOM 不动。 */
        ':' + Object.keys(todoDayPlanNormAll(t)).sort().map(function (d) {
          return d + '=' + todoDayPlanNormAll(t)[d].map(function (s) {
            return s.start + '~' + s.end;
          }).join(',');
        }).join(';')
      );
    })
    .join('|') +
    /* ★ 「挂在哪条计划 / 什么模式 / 在不在跑」必须进**这道**全量签名（0.6.36 起仍是同一口径）。
       行级签名里早写了它们，但这里是第一道门：不进 → 命中早退 →
       行签名根本没机会跑（本文件反复记的那个坑："行签名改了没用，因为这里先 return"）。
       症状就是「开了专注卡片不变进行中」——算"点了没反应"。
       （0.6.36 之前这里还带 _focusCountdownOpen：倒计时就地展开已改为模式选择浮层，
         浮层不在任务行的 DOM 里，行不会因为它变样，那个字段随之删干净。） */
    '||fc' + ((typeof timerState !== 'undefined' && timerState && timerState.linkedTodoId != null)
      ? String(timerState.linkedTodoId) : '') +
    '|' + ((typeof timerState !== 'undefined' && timerState) ? String(timerState.mode || '') : '') +
    '|' + ((typeof timerState !== 'undefined' && timerState && timerState.running) ? '1' : '0');
  /* 周计划：列表跟着网格的锚定日期渲染（同一个值，宿主是 01eA）。
     脏检查必须带上它——只切日期、数据没变时也要重渲，
     否则切日期后列表还是上一天那批（_sig 命中早退，行级复用帮不上忙）。
     顺带兜底：跨过午夜后 _vd 从昨天变成今天，"今天/明天"类文案也会跟着刷新。
     （_vd 本体已在函数头算好，签名要用它，这里只是注释留档。） */
  /* 折叠态跟着查看日期重置：今天=展开、非今天=折叠（规划未来时 carry 是噪音）。
     用户手动切过 → _carryFoldDs 已是当前日期，不重置，当次保留。 */
  if (_vd !== _carryFoldDs) {
    _carryFolded = !!(_vd && _vd !== getTodayStr());
    _carryFoldDs = _vd;
  }
  const _fold = _carryFolded ? 1 : 0;
  if (_sig === _todoSig && _vd === _todoViewDs && _fold === _carryFoldLast) {
    renderMustDoSection();
    renderPlanMustRows();
    return;
  }
  _todoSig = _sig;
  _todoViewDs = _vd;
  _carryFoldLast = _fold;
  renderMustDoSection();
  renderPlanMustRows();
  /* 周计划日期题头：看非今天时一句话讲清「列表只显示这天」+ 一键回今天；
     看今天时隐藏（界面与改版前逐像素一致）。 */
  (function () {
    const cap = document.getElementById('todoDateCaption');
    if (!cap) return;
    if (!_vd || _vd === getTodayStr()) {
      cap.style.display = 'none';
      cap.innerHTML = '';
      return;
    }
    const _wd = ['', '一', '二', '三', '四', '五', '六', '日'][isoWeekday(_vd)] || '';
    cap.innerHTML =
      '📅 正在看 <b>' + _vd.slice(5).replace('-', '/') + '（周' + _wd + '）</b> 的计划' +
      '<button class="tdc-back" onclick="tbGoToday()" title="回到今天的计划">回到今天</button>';
    cap.style.display = '';
  })();
  const list = document.getElementById('todoList');
  const hint = document.getElementById('todoPersistHint');
  /* 三分组建行（day 与网格同判定 / carry 之前没做完的 / undated 没设开始时间）。
     组已各自排好序；扁平拼接即屏幕顺序。 */
  const _grp = _todoViewGroups();
  const _isToday = !_vd || _vd === getTodayStr();
  const _visible = _grp[0].length + _grp[1].length + _grp[2].length + _grp[3].length;
  if (hint) hint.style.display = _visible ? 'none' : 'block';
  if (!_visible) {
    /* 隐藏已完成后可能整屏为空：这时别说"还没有计划任务"（会让人以为数据没了），
       要说清是"被藏起来了"，并给一个一键恢复的出口。 */
    const _hiddenDone = (function () {
      if (!_sp.hideDone) return false;
      const _raw = _todoSplit();
      return ['day', 'undated'].some(function (k) {
        return (_raw[k] || []).some(function (t) { return t && t.done; });
      });
    })();
    /* 只剩"今天不做的周期任务"被眼睛收起来时，同样不能说「还没有计划任务」——
       用户会说"我明明建了"（这次问的就是这个）。 */
    if (!_hiddenDone && _sp.hideDone && _todoRepOffCount > 0) {
      list.innerHTML =
        '<div class="empty-state"><span class="empty-icon">👁</span>' +
        '<div class="empty-title">今天没有要做的周期任务</div>' +
        '<div class="empty-desc">藏起了 ' + _todoRepOffCount + ' 条今天不轮到的周期任务，点右上角眼睛可以看全部</div></div>';
      return;
    }
    if (_hiddenDone) {
      if (hint) hint.style.display = 'none';
      list.innerHTML =
        '<div class="empty-state"><span class="empty-icon">👁</span>' +
        '<div class="empty-title">已完成的任务都收起来了</div>' +
        '<div class="empty-desc">点排序栏右侧的眼睛，就能重新显示</div></div>';
      return;
    }
    /* 空态分叉：今天 → 沿用原文案；非今天 → 说清「这天还没安排」，
       别让人误以为整个 App 一个任务都没有（切日期切出空列表是常态）。 */
    const _mmdd = _vd ? _vd.slice(5).replace('-', '/') : '';
    list.innerHTML = _isToday
      ? '<div class="empty-state"><span class="empty-icon">📝</span><div class="empty-title">还没有计划任务</div><div class="empty-desc">把今天最重要的一件事写下来，番茄钟会帮你搞定它 🌱</div></div>'
      : '<div class="empty-state"><span class="empty-icon">📅</span><div class="empty-title">' + _mmdd + ' 这天还没有安排</div><div class="empty-desc">给这天排个计划：切到这天后在网格里点两格，或点上面的 ＋</div></div>';
    return;
  }
  const sortBy = getSortPrefs().todos.by;
  /* 计划「搁置 N 天」（仅展示层）：**只认这条计划自己的记录**（todoId 命中的）。
     以前是按标题全库反查最近一次专注 —— 于是今天新建一条同名计划，立刻显示
     「⏳ 搁置 7 天」，好像是上周那条任务的延续。名字不是身份（见 01d 的 migrateRecordOwnership：名字只在启动迁移里用一次），
     这条计划从没专注过就老老实实不显示，比编一个天数好。 */
  const _todayKey = getTodayStr();
  const _lastByTodoId = {};
  (appData.records || []).forEach(function (_r) {
    if (!_r || _r.todoId == null) return;
    const _k = String(_r.todoId);
    const _st = _r.startTime || 0;
    if (!_lastByTodoId[_k] || _st > _lastByTodoId[_k]) _lastByTodoId[_k] = _st;
  });
  /* 细粒度 DOM 更新：行级复用。
   * 原实现 `list.innerHTML = <全部行>` 每次重建整张列表——勾选 1 个任务会销毁并重建
   * 其余所有行的 DOM（含内联输入框），靠"重建后恢复焦点"兜底，代价是丢失光标位置、
   * 触发多余 layout、展开态动画被重置。
   * 现在改为：按 id 建行级签名，**只替换签名变化的行**，其余节点原地不动。
   * 收益：勾选/改数量等局部操作不再重排整表；输入框天然不丢焦。
    */
  /* 分组题头出现条件：正在看非今天，或列表被真正分成多组。
     今天且只有一组（典型：从没设过开始时间的用户，任务全在 undated）→ 不出题头，
     列表长得跟改版前逐像素一致——新分组不打扰用不上它的人。 */
  const _nGroups = (_grp[0].length ? 1 : 0) + (_grp[1].length ? 1 : 0) + (_grp[2].length ? 1 : 0) + (_grp[3].length ? 1 : 0);
  const _showHeads = !_isToday || _nGroups > 1;
  const _rows = [];
  const _pushRows = function (ts) {
    ts.forEach(function (t) {
      _rows.push({ id: t.id, html: renderTodoRowHtml(t, sortBy, _lastByTodoId, _todayKey, _vd), sig: todoRowSig(t, _vd, _lastByTodoId[String(t.id)]) });
    });
  };
  /* 分组题头做成带 data-id 的伪行：renderTodosRows 会剥掉无 data-id 的子节点，
     不走行机制的话题头活不过下一次渲染（复用之、不每帧重建）。 */
  const _pushHead = function (id, html, sig) {
    _rows.push({ id: id, html: html, sig: sig || 'g' });
  };
  const _pushGroup = function (gi, headId, headHtml) {
    const ts = _grp[gi];
    if (!ts.length) return;
    if (_showHeads) _pushHead(headId, headHtml);
    _pushRows(ts);
  };
  _pushRows(_grp[0]); /* 当天的安排永远是第一组，不需要题头 */
  /* carry 组（之前没完成的）可折叠：题头带计数 + ▸/▾，点它 toggleCarryFold()。
     ★ 题头 sig 必须带折叠态（'gf'/'go'）——写死 'g' 的话，翻折后行机制认为题头
       "没变"，箭头就永远停在旧状态。
     ★ 折叠时题头**仍要出**（哪怕 _showHeads 为 false）：今天视图可能只剩这一组
       （全是之前没完成的），不出题头又折掉行，列表就空白了。 */
  const _carryN = _grp[1].length;
  if (_carryN) {
    const _cHead =
      '<div class="todo-group-head' + (_carryFolded ? ' is-fold' : '') + '" data-id="__grp_carry__" ' +
      'role="button" tabindex="0" data-act="toggleCarryFold" ' +
      'data-keydown="toggleCarryFold" data-keys="Enter Space" ' +
      'title="' + (_carryFolded ? '展开' : '收起') + '之前没完成的（' + _carryN + ' 条）">' +
      '⏮ 之前没完成的 <span class="tgh-count">' + _carryN + '</span>' +
      '<span class="tgh-arrow">' + (_carryFolded ? '▸' : '▾') + '</span></div>';
    if (_showHeads || _carryFolded) _pushHead('__grp_carry__', _cHead, 'g' + (_carryFolded ? 'f' : 'o'));
    if (!_carryFolded) _pushRows(_grp[1]);
  }
  _pushGroup(2, '__grp_undated__', '<div class="todo-group-head" data-id="__grp_undated__">📌 未排期（没设开始时间，不随日期变）</div>');
  /* 「别的时候安排的」：主日期不是当前查看日的计划（未来的一次性计划、未到开始的重复计划）。
     ★ 2026-11-06：这一组受右上角那颗**总开关眼睛**管（settings.sortPrefs 的 hideDone），
       不另加组内小眼睛 —— 用户原话「我说的那个小眼睛，是那个总开关那个眼睛」。
       总开关打开时整组收起（今天只看今天的事），关掉就回来。
       网格里画得出来、列表里却够不着 → 翻回今天它就"凭空消失"，所以这组始终存在。 */
  const _odN = _grp[3].length;
  if (_odN && !_sp.hideDone) {
    _pushHead('__grp_future__',
      '<div class="todo-group-head todo-otherday-head" data-id="__grp_future__">' +
      '<span>📆 别的时候安排的 <span class="tgh-count">' + _odN + '</span></span></div>', 'go');
    _pushRows(_grp[3]);
  } else if (_odN && _sp.hideDone) {
    /* 总开关把整组藏了要留一句回执：否则列表变空，看起来像数据没了。
       用现成的 .todo-eye-hint（已经用于「周期任务被藏」），不新造控件。 */
    _pushHead('__grp_future_off__',
      '<div class="todo-eye-hint" data-id="__grp_future_off__">👁 别的时候安排的 ' + _odN + ' 条已收起（关掉右上角眼睛可看全部）</div>',
      'goff' + _odN);
  }
  /* 眼睛藏了周期任务就留一句回执：列表里少了几条却毫无交代，看起来像丢数据。
     只列前两条名字，再多就"等 N 条"，点击眼睛展开看全。 */
  if (_sp.hideDone && _todoRepOffCount > 0) {
    const _names = (_todoRepOffCache || []).map(function (id) {
      const t = (appData.todos || []).filter(function (x) { return String(x.id) === String(id); })[0];
      return t ? String(t.title || '') : '';
    }).filter(Boolean);
    const _shown = _names.slice(0, 2).join('、') + (_names.length > 2 ? ' 等 ' + _names.length + ' 条' : '');
    _pushHead('__eye_rep_off__',
      '<div class="todo-eye-hint" data-id="__eye_rep_off__" role="button" tabindex="0" ' +
      'data-act="toggleTodoDoneHidden" ' +
      'data-keydown="toggleTodoDoneHidden" data-keys="Enter Space" ' +
      'title="今天不轮到的周期任务，点这里看全部">👁 今天不做的周期任务 ' + _todoRepOffCount + ' 条' +
      (_shown ? '：' + escapeHtml(_shown) : '') + '</div>', 'ge' + _todoRepOffCount);
  }
  /* 眼睛（单条「今天先不看」）的回执：只有总闸开着才真藏了人，才需要交代。
     闸关着时列表里一条不少，不该冒出"藏了 N 条"的说明。点一下全部放回。 */
  if (_sp.hideDone && _todoEyeOffCount > 0) {
    const _eyeDay = _todoEyesDay();
    const _eyeWhen = _eyeDay === getTodayStr() ? '今天' : '这天';
    const _many = _todoEyeOffCount > 1;
    let _eh =
      /* ★ 必须包一层：renderTodosRows 只取 innerHTML 的 firstElementChild，
         两个并列元素的话第二个（逐条清单）会被直接丢掉。 */
      '<div class="todo-eye-wrap" data-id="__eye_off__">' +
      '<div class="todo-eye-hint" role="button" tabindex="0" ' +
      'data-act="' + (_many ? 'toggleTodoEyeHint' : 'eyesOnAllTodos') + '" ' +
      'data-keydown="' + (_many ? 'toggleTodoEyeHint' : 'eyesOnAllTodos') + '" data-keys="Enter Space" ' +
      'title="' + (_many ? '点开可以逐条放回；一条都不想看就直接全部放回' : '点一下把它放回列表；明天它也会自己回来') + '">' +
      '👁 ' + _eyeWhen + '先不看 ' + _todoEyeOffCount + ' 条 · ' +
      (_many ? (_todoEyeHintOpen ? '收起清单' : '点这里逐条放回') : '点这里放回') +
      '</div>';
    /* 条目一藏卡片就没了，所以底部必须能逐条点回来（不然用户只能"全部放回"）。 */
    if (_many && _todoEyeHintOpen) {
      _eh += '<div class="todo-eye-list">' + _todoEyeOffList.map(function (x) {
        return '<button class="todo-eye-chip" onclick="eyesOnTodo(\'' + String(x.id).replace(/'/g, "\\'") + '\')" ' +
          'title="把「' + String(x.title).replace(/"/g, '&quot;') + '」放回列表">' +
          escapeHtml(x.title) + ' <span class="todo-eye-chip-x">✕</span></button>';
      }).join('') +
        '<button class="todo-eye-chip is-all" onclick="eyesOnAllTodos()">全部放回</button></div>';
    }
    _eh += '</div>';
    _pushHead('__eye_off__', _eh, 'ge' + _todoEyeOffCount + (_todoEyeHintOpen ? 'o' : 'c'));
  }
  renderTodosRows(list, _rows);
  renderTodoDetailTagChips();
}/* 题头点击：折叠/展开「之前没完成的」。手动切过的态**当次保留**
   （_carryFoldDs 记成当前日期，重渲/数据变化都不弹回）；
   切到别的日期再按默认（今天展开 / 非今天折叠）走。 */
function toggleCarryFold() {
  _carryFolded = !_carryFolded;
  _carryFoldDs = typeof window.tbAnchorDateStr === 'function' ? window.tbAnchorDateStr() : getTodayStr();
  renderTodos();
}