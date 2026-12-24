/*
 * 函数索引（TOC）：renderTodoRowHtml
 */
// @layer: L1
/* ============================================================
 * ui_todo_row.js · 由 ui_todo.js 第 1902–2265 行连续段拆出（纯移动，不改逻辑）
 * 职责：单行 HTML 生成 renderTodoRowHtml（消费 todoCardP4Html）
 * ============================================================ */
/* 单行 HTML 生成（纯函数：数据 → 字符串，无副作用，便于行级复用与测试） */
function renderTodoRowHtml(t, sortBy, _lastByTodoId, _todayKey, _dateStr) {
  {
      const isExpanded = expandedTodos[t.id] === true;
      const _tagSafe = function (s) {
        return escapeHtml(s || '').replace(/"/g, '&quot;');
      };
      const _todayS = getTodayStr();
      /* ===== 折叠态只留「这一刻要做的事」=====
         截止日与重复规则不再挂在标题行（用户 10-19：一行里塞标签/象限/标题/重复/日期/时间/
         实际/番茄，寸土寸金，"另排 1 段"都算喧宾夺主）。两者在**展开后**的 meta 里原样可查，
         所以信息没丢，只是从"天天可见"降级成"要看时可见"。 */
      const _rpRule = normTodoRepeat(t.repeat);
      const _rpNext = _rpRule && _rpRule.next ? _rpRule.next : '';
      const _skippedToday = !!(_rpRule && t.skippedDate && t.skippedDate === _todayS);
      const _rpDue = !!(t.repeat && !t.done && _rpNext && _rpNext <= _todayS);
      /* 提醒时间与排期是**两个字段**，卡片上各走各的出口：
         提醒 → 标题行 ⏰ HH:MM；排期 → 下方「排期」区（见 _segView）。
         本节只保留 _est，用于编辑面板的「🏁 结束」元信息。 */
      const _est = todoEstInfo(t, appData.settings);
      /* 时间图标按**内容**分，不随「到没到点」变脸：
         设了提醒（= 预计开始）→ ⏰ 橙色调，表示「这一条到点会响」；
         没设提醒、只有按预计🍅推算/手填的时段 → 🕒 常规色调，表示「这只是个时段，不响」。
         规则只看 remindAt 有没有填，和时间流逝无关，所以同一张卡片不会自己换图标。
         ★ 段数**不在卡片上显示**：标题行已经够挤（标签/象限/标题/重复/日期/时间/实际/番茄），
           多一个数字只是噪音。排了几段去设置面板看，或者看上方网格。 */
      /* 备注卡里的「排期」：只读展示，**不写进 t.detail**。
         用户 10-19 的诉求是「截图给监督老师看每一段几点到几点」，
         写进备注会污染他自己的文字，所以这里是渲染层生成的一段。
         ★ 三个口径：
           1. 日期锚在**正在看的那天**（_dateStr），不是永远今天；
           2. 历史日优先读快照 —— 那天的段可能已被日切从活对象上清掉；
           3. 时间走 tbMinLabel（尊重 12/24 小时制）。 */
      const _vdate = _dateStr || getTodayStr();
      const _dayScheds = (appData.todoSchedLog && appData.todoSchedLog[_vdate]) || null;
      /* ★ 过去的日子不显示排期：昨天 9:00–9:30 摆在今天没有任何用处
         （那天已经过去，做没做由「之前没完成的」这个分组本身说明）。
         日切本来就会把 once 计划的 remindAt 清掉，所以多数情况下这里筛不到东西；
         但日切没跑（窗口一直开着、跨了午夜）时旧段还挂着，靠这一层兜住。
         只在**看今天**时筛：翻到历史日看那时的安排是正常的。 */
      const _todayStr = getTodayStr();
      const _segsAll = todoScheduleLines(t, _vdate, appData.settings, _dayScheds, _todayStr);
      const _segs = _segsAll.filter(function (r) {
        if (_vdate !== _todayStr) return true;
        return String(r.date || '') >= _todayStr;
      });
      /* 段之间没有主次，谁也不用标"主 / 另排"。 */
      /* 标题行已经印了第一段（"7:00~8:00"），这里只列**其余段**。
         否则同一段时间在卡片上出现两遍 —— 
         「我不都有排期吗？为什么要显示两遍排期？」 */
      /* ★ 排期只有一个出口：**所有段都进下面的「排期」区**，1 段也进。
         不再按段数换写法 —— 被三种写法绕晕了：
           多段 → 排期区；1 段有提醒 → 标题行「⏰ 8:20~9:00」；
           1 段没提醒 → 标题行「🕒 8:30~9:20」（他还以为是实际完成时间）。
         现在规则一句话：**标题行只放提醒（⏰ HH:MM），排期一律在「排期」区**。
         图标语义也随之收敛：⏰ = 到点会响；不再有 🕒 这个"其实是排期"的图标。 */
      const _segsMulti = _segs.length > 1;
      const _restSegs = _segs;
      /* ★ 被按天覆盖的那天：_segs 只含覆盖段，模板那几段不在里面。
         但「其余日子」还是模板 —— 得替它写一行，否则容易以为模板被改掉了。
         只在"这天确有覆盖"时才算（其它天 _segs 本身就是模板，不用另写）。 */
      const _fixedTplSegs = (function () {
        if (!_rpRule || !todoDayPlanOn(t, _vdate).length) return [];
        return todoBlocksOf(t, appData.settings).map(function (b) {
          return tbMinLabel(tbHHMMToMin(b.start)) + '–' + tbMinLabel(tbHHMMToMin(b.end));
        });
      })();
      const _segView = _restSegs.length
        ? '<div class="tf-note-sched">' +
          '<div class="tf-note-sched-head"><span class="tf-note-sched-label">排期' +
            (_segsMulti ? ' · ' + _segs.length + ' 段' : '') + '</span></div>' +
          (function () {
            /* ★ 展开态写**完整年月日** —— 隔天排期光有时分会分不清是哪天。
               同一天的几段共用一个日期头，不从段行里各写一遍（那是重复，不是精度）。
               ★ 但**重复任务的模板段不写日期**（同一天）—— 那天的日期是平移算出来的，
               写死就成了「只有这一天这样」。日期头换成规则文案（每天 / 每周一、三）。
               只有**按天覆盖**的段（fixed）才是真的某一天，写日期并标「仅这天」。 */
            const WD = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
            const _repTxt = todoRepeatLabel(t.repeat);
            const dayHead = function (ds, tag) {
              const p = String(ds).split('-');
              const d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
              const wd = isNaN(d.getTime()) ? '' : ' ' + WD[d.getDay()];
              return '<div class="tf-sched-day">' + escapeHtml(ds) + wd +
                (tag ? '<span class="tf-sched-tag">' + escapeHtml(tag) + '</span>' : '') + '</div>';
            };
            /* 分组键：重复模板段合成一组（它们共享同一个"每次"的语义），其余按日期分 */
            const _grp = function (x) { return x.rep ? '__rep__' : (x.date || _vdate); };
            const _head = function (x) {
              if (x.rep) {
                return '<div class="tf-sched-day tf-sched-day--rep" title="重复规则的默认排期：' +
                  escapeHtml(_repTxt) + '都按这个时间来；要改某一天请用下面的「单日」">' +
                  escapeHtml(_repTxt || '重复') + '</div>';
              }
              return dayHead(x.date || _vdate, x.fixed ? '仅这天' : '');
            };
            let out = '';
            let curK = null;
            _restSegs.forEach(function (x) {
              const k = _grp(x);
              if (k !== curK) {
                if (curK !== null) out += '</span></div>';
                curK = k;
                out += '<div class="tf-sched-row">' + _head(x) + '<span class="tf-sched-segs">';
              } else {
                out += '<span class="tf-sched-sep">·</span>';
              }
              const _t = tbMinLabel(x.start) + '–' + (x.nextDay ? '次日 ' : '') + tbMinLabel(x.end);
              /* 每段各自到点提醒
                 —— 长按能看到这一段会在几点响，免得以为只有主段会提醒。 */
              out += '<span class="tf-view-seg" title="到 ' + escapeHtml(tbMinLabel(x.start)) + ' 会提醒一次">' +
                '<span class="tf-view-seg-time">' +
                escapeHtml(_t) + '</span></span>';
            });
            if (curK !== null) out += '</span></div>';
            /* ★ 被按天覆盖的那天，模板本身**没有行**了（覆盖整组替换模板）。
               只写「仅这天」会让人以为模板也被改了/丢了 —— 补一行「其余日子」把它写出来：
               这样「今天 7:00–7:40」和「其余每天 21:00–21:30」并排，两个都还在。 */
            if (_fixedTplSegs.length) {
              out += '<div class="tf-sched-row tf-sched-row--tpl">' +
                '<div class="tf-sched-day">其余日子</div><span class="tf-sched-segs">' +
                '<span class="tf-view-seg"><span class="tf-view-seg-time">' +
                escapeHtml(_fixedTplSegs.join(' · ')) + '</span></span>' +
                '<span class="tf-sched-day tf-sched-day--rep">' + escapeHtml(_repTxt || '重复') +
                '</span></span></div>';
            }
            return out;
          })() +
          '</div>'
        : '';
      /* 标题行：**只有提醒**。没设提醒就什么都不印（排期在下面写着，不必在这里复述）。
         ★ 过去的日子连提醒也不印：昨天的 9:00 今天不会响，留着只是噪声。
         将来的要带日期 —— 光写「⏰ 9:00」会被读成「今天 9:00 要响」。 */
      const _rmDate = t.remindAt ? String(t.remindAt).replace('T', ' ').slice(0, 10) : '';
      const _rmHM0 = t.remindAt ? fmtClockHM(String(t.remindAt).replace('T', ' ')) : '';
      const _rmToday = !!_rmDate && _rmDate === _vdate;
      const _rmPast = !!_rmDate && _rmDate < _todayStr;
      const _rmDayTxt = _rmDate ? _rmDate.slice(5).replace('-', '/') + ' ' : '';
      const _timeT = (_rmHM0 && !_rmPast)
        ? `<span class="todo-remind${_rmToday ? '' : ' todo-remind--off'}" title="${_rmToday
            ? '今天 ' + escapeHtml(_rmHM0) + ' 到点会响'
            : escapeHtml(_rmDate.slice(5).replace('-', '/')) + ' ' + escapeHtml(_rmHM0) +
              ' 的提醒（不是今天，今天不会响）'}">⏰ ${escapeHtml(_rmToday ? _rmHM0 : _rmDayTxt + _rmHM0)}</span>`
        : '';
      /* 实际起止：只在有快照时才出现，跟「预计时段」并排 = 计划 vs 实际一眼对照。
         ★ 中途去做别的任务再回来 = 两段，这里要**逐段**列出来，
           只印"首段起点 ~ 末段终点"会把中间离开的那段也算成在做这件事。
         ★ 逐段铺开印时间会把卡片行撑爆，所以**按段数换写法**：
             1 段 → 照旧印时段（沿用全域时制，与「预计时段」写法一致）
             ≥2 段 → 只印「N 段 · 共 X 分」（＋进行中），完整时间轴移进 tooltip
           依据：几点到几点、块有多长，上方日程网格本来一眼就看得到，卡片行不必再抄一遍；
           这里真正要给的信息是「这件事今天被分成了几次、一共花了多久」。
           「共 X 分」= 各段时长之和（进行中的那段算到此刻），**不含**中途离开的空档。 */
      const _actRange = (() => {
        /* 唯一来源：已结算记录里的分段 + 进行中会话（见 01d tbTodoSegList）。
           不再退回读 actualStart/actualEnd —— 那快照留着的后果就是"记录删了、色块又画回来"。 */
        const list = tbTodoSegList(t, _dateStr);
        if (!list.length) return '';
        if (list.length === 1) {
          const sg = list[0];
          const s = sg.s ? fmtStampHM(sg.s) : '';
          if (!s) return '';
          if (!sg.e) return s + '~进行中';
          /* 结束端照写完整时刻：12 小时制已不带「上午/下午」前缀，没有前缀可省。
             （用定长切片去省"同前缀"的旧写法会出错，比如把 3:12~12:14 压成 3:12~12 —— 已删。） */
          return s + '~' + fmtStampHM(sg.e);
        }
        /* ★ 时长不吃区间：权威值来自记录的 effectiveSeconds（tbTodoFocusMs）。
           段落只决定「什么时候、分几段」。这样即使某天段落被误收/裁过，
           卡片上的分钟数也不会跟着歪 —— super-productivity 的 timeSpentOnDay 就是这条原则。 */
        const now = Date.now();
        const mins = tbTodoFocusMs(t, _dateStr, now) / 60000;
        const open = list.some(function (sg) { return sg.s && !sg.e; });
        return list.length + ' 段 · 共 ' + Math.max(1, Math.round(mins)) + ' 分' + (open ? ' · 进行中' : '');
      })();
      const _actRangeTitle = (() => {
        const raw = tbTodoSegList(t, _dateStr);
        if (raw.length <= 1) return '实际：第一次开始计时 → 暂停/打断就收一段，回来接着做就是新的一段';
        const hm = function (ms) { return ms ? fmtStampHM(ms) : ''; };
        return '实际共 ' + raw.length + ' 段（中途离开的时间不算在内）：' +
          raw.map(function (sg) { return hm(sg.s) + '~' + (sg.e ? hm(sg.e) : '进行中'); }).join(' · ');
      })();
      const _actualT = _actRange
        ? `<span class="todo-actual" title="${escapeHtml(_actRangeTitle)}">✅ ${_actRange}</span>`
        : '';
      const _cbHtml = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect class="cb-shape" x="2.5" y="2.5" width="19" height="19" rx="6"/><polyline class="cb-check" points="6,12 10.5,16.5 18,8"/></svg>`;
      const isEditing = isExpanded && editingTodos[t.id] === true;
      /* 预计番茄：只看任务本身填的 pomodoros，子任务不计入 */
      const _estPomos = todoEstPomos(t);
      const pomoText = formatPomodoros(_estPomos);
      const _pomoTitle = '预计番茄数';
      const actual = t.actualPomodoros || 0;
      const _spentSec = t.timeSpent || 0;
      const _spentTxt = _spentSec >= 60 ? Math.round(_spentSec / 60) + '分钟' : _spentSec > 0 ? _spentSec + '秒' : '';
      /* 「搁置 N 天」灰字小签：未完成且距上次专注 ≥2 天才显示，1 天内不出现、不占位。
         天数由 todoStallDays 统一算（签名也用同一函数）——同一条规则写两遍必然漂移。 */
      const _gapTxt = (function () {
        const _days = todoStallDays(t, _lastByTodoId[String(t.id)], _todayKey);
        if (!_days) return '';
        return '<span class="p1-kv p1-stall" title="距离上次专注 ' + _days + ' 天">搁置 <b>' + _days + ' 天</b></span>';
      })();
      const previewHtml =
        !isExpanded && t.detail ? `<div class="todo-detail-preview"><b class="p1-note-k">📝 备注</b>${escapeHtml(t.detail)}</div>` : '';
      /* 折叠态也要能看见「还排了别的时段」。
         只列**另排段**：主段的时间标题行已经写了，再列一遍是重复；
         段数不写数字（「N 段」显得臃肿），直接把时段摊出来。 */
      /* 只有**多段**才额外占一行：单段时标题行的时间就是它，再来一行是重复。 */
      const _offSegs = _restSegs;
      /* 重复计划在**不命中的日子**（今天周二、规则是每周三）：上面什么都画不出来，
         折叠态就只剩一个「⏰ 10/21 10:00」，看起来像今天 10 点要做。补一行说清
         这是哪种重复 —— 只写规则，时间交给上面那个带日期的 ⏰（同一份信息只给一个出口）。
         ★ 判据必须带 `t.remindAt`：「每天」但没排任何时段的清单项也画不出块，
           可它今天随时能做，写「今天不做」是错的。只有**排了时段却没轮到今天**才算。 */
      /* 折叠态只留一个重复符号，不写「每天」「每周日 至 12/31」这类周期文案 ——
         折叠卡片是"扫一眼看有什么"的地方，周期属于细节，展开后 meta 徽标里看。
         （用户 2026-10-25：「重复至多少应该在折叠展开的时候才看到，
          甚至那个重复每天也不应该显示，显示一个重复的符号就可以了」）
         ★ 留符号而不是全删：不写符号，就分不出「每次都要做」和「就今天这一次」。
         ★ 今天不轮到时符号变淡 + title 说明。原来那行用「· 今天不做」几个字讲这件事，
         现在没有文字位了，改用视觉差异表达，信息不丢。 */
      const _repBadge = (function () {
        if (isExpanded || !t.repeat) return '';
        const lbl = todoRepeatLabel(t.repeat);
        if (!lbl) return '';
        const _off = !todoRepeatMatches(t.repeat, _vdate);
        const _tip = (_off ? '今天不做 · ' : '') + '重复规则：' + lbl;
        return '<span class="todo-rep-badge' + (_off ? ' todo-rep-badge--off' : '') +
          '" title="' + escapeHtml(_tip) + '" aria-label="' + escapeHtml(_tip) + '">🔄</span>';
      })();
      const _segInline = (!isExpanded && _offSegs.length > 0)
        ? '<div class="todo-extra-line"><span class="todo-extra-k">排期</span><span class="todo-extra-v">' +
          _offSegs.map(function (x) {
            /* 重复任务的模板段不写日期（日期是平移算出来的，写出来就是假精度）；
               按天覆盖的段（fixed）日期是真的，要写；一次性任务本来就要写。 */
            const _d = (x.rep || x.date === _vdate) ? '' : x.date.slice(5).replace('-', '/') + ' ';
            /* 每段各自到点提醒：长按这段能看到它会在几点响 */
            return '<span title="到 ' + escapeHtml(tbMinLabel(x.start)) + ' 会提醒一次">' +
              escapeHtml(_d + tbMinLabel(x.start) + '–' + (x.nextDay ? '次日 ' : '') + tbMinLabel(x.end)) +
              '</span>';
          }).join('<span> · </span>') +
          '</span></div>'
        : '';
      /* 子任务列表：跟着待办正文走 —— 折叠时也能看见、能直接勾（老版本就是这个行为）。 */
      const subsListHtml = todoValidSubs(t).length
        ? `<div class="tf-subs">${(t.subs || [])
            .map(
              (s, si) => {
                /* ★ 脏项必须在这里挡住：老存档里混进 null/字符串时，
                   直接读 s.done 会抛 TypeError，**整条列表**都渲染不出来
                   （不是少一行，是整屏白）。si 仍用原数组下标 —— 勾选/删除都按它定位。 */
                if (!s || typeof s !== 'object') return '';
                return `<div class="tf-sub${s.done ? ' done' : ''}">
    <div class="sub-cb ${s.done ? 'checked' : ''}" onclick="toggleTodoSub(${idArg(t.id)},${si})" title="${s.done ? '点击取消完成' : '点击标记完成'}">${SUB_CB_SVG}</div>
    <span class="tf-sub-txt">${escapeHtml(s.title)}</span>
    ${
      /* 子任务的「预计番茄」不再渲染（用户 10-15：子任务只是显示，不该在行里再挂一个番茄数，
         否则折叠态每行都拖着「半个🍅/1🍅」很乱）。数据字段 s.pomodoros 保留不清，
         只是不显示、也不计入父计划的预计总数。 */
      ''
    }
    ${
      isEditing
        ? `<span class="tf-sub-del" onclick="deleteTodoSub(${idArg(t.id)},${si})" title="删除子任务">✕</span>`
        : ''
    }
  </div>`;
              }
            )
            .join('')}</div>`
        : '';
      /* 子任务进度（对标滴答清单的清单进度）：只在展开态出现 ——
         折叠态连段数都不显示，再挂一条进度条就违背"寸土寸金"。
         全部完成时按钮变「全部取消」，避免出现一个点了没反应的按钮。 */
      const _sp = todoSubProgress(t);
      /* 已完成的任务不给「全部勾选/取消」：会出现「父完成、子全未完成」的矛盾态。
         进度条本身留着 —— 那是事实，不让人改。 */
      const _subProgHtml = _sp.total
        ? `<div class="tf-sub-prog">
    <span class="tf-sub-prog-txt">子任务 ${_sp.done}/${_sp.total}</span>
    <span class="tf-sub-prog-bar" role="progressbar" aria-valuenow="${_sp.pct}" aria-valuemin="0" aria-valuemax="100" title="${_sp.pct}% 完成"><i style="width:${_sp.pct}%"></i></span>${
      t.done
        ? ''
        : `<button class="tf-sub-prog-btn" data-act="toggleAllTodoSubs" data-act-args='[${escapeHtml(JSON.stringify(t.id == null ? '' : t.id))},${_sp.done < _sp.total ? 1 : 0}]' data-stop="1">${_sp.done < _sp.total ? '全部勾选' : '全部取消'}</button>`
    }
  </div>`
        : '';
      /* 子任务输入常驻（不用再点设置/滑到底）：输完不点添加，离开输入框/切页签/点完成都会自动入列。
         草稿表在 ui_todo_sheet.js（todoSubDraftGet/Set/Flush）；重绘后草稿值原样回填。 */
      const _subDraftTxt = (typeof todoSubDraftGet === 'function') ? todoSubDraftGet(t.id) : '';
      const subsAddHtml = isExpanded
        ? `<div class="tf-sub-add">
    <input class="tf-input" type="text" id="todo_sub_input_${t.id}" value="${escapeHtml(_subDraftTxt)}" placeholder="添加子任务…（输完不用点按钮）" data-keydown="addTodoSub" data-keydown-args='[${escapeHtml(JSON.stringify(t.id == null ? '' : t.id))}]' data-keys="Enter" oninput="todoSubDraftSet(${idArg(t.id)},this.value)" onblur="todoSubDraftFlush(${idArg(t.id)})">
    <button class="btn-small" data-stop="1" onmousedown="event.preventDefault()" onclick="addTodoSub(${idArg(t.id)})">＋ 添加</button>
  </div>`
        : '';
      /* 「🍅 开始」按钮 = 开专注的**唯一**入口（0.6.36）。
         用户原话：「我是让你放在那个设置，还有个小眼睛的左边那个番茄，开始计时按钮，
         你点一下，然后它就会让你选那个模式」——
         于是按钮进 .tf-actions（👁 左边），三种模式收进点开之后的选择层，
         卡片中间的三个 chip 已整块删掉（不留死代码：见下面的 _focusMenuHtml）。
         已完成的任务不给开专注：与「全部勾选 / 取消」同一条口径 ——
         不许出现「父完成、子还在跑」的矛盾态。 */
      const _beginArg = escapeHtml(JSON.stringify(t.id == null ? '' : t.id));
      const _beginLive = _todoFocusLive(t.id);
      const _beginBtn = t.done
        ? ''
        : (_beginLive.mine
          /* 进行中：按钮自己变成状态条（点它去计时页，不重开、不覆盖） */
          ? `<button class="btn-small tf-begin is-live" data-act="todoFocusView" data-stop="1" title="这一轮专注挂在这条计划上，点它去计时页看">${escapeHtml(_focusLiveText(_beginLive))} · 查看</button>`
          : `<button class="btn-small tf-begin" data-act="todoFocusMenu" data-act-args='[${_beginArg}]' data-stop="1" title="开一轮专注：番茄 / 正计时 / 倒计时">🍅 开始</button>`);
      /* 详情 / 编辑面板 = 方案 A 的页签抽屉（ui_todo_sheet.js）：
         标题备注常驻 + 页签「全部 / 子任务 / 时间 / 更多」，皮肤对齐「＋ 新增计划」的 ats 卡片。
         这里只把已算好的片段交过去；旧 DOM 钩子（.tf-view/.tf-edit/.tf-actions/各输入 id）一个不少。 */
      const _sheet = (typeof todoSheetHtml === 'function')
        ? todoSheetHtml(t, {
            isExpanded: isExpanded, isEditing: isEditing, pomoSteps: ADD_TODO_POMO_STEPS,
            segView: _segView, subProgHtml: _subProgHtml, subsListHtml: subsListHtml, subsAddHtml: subsAddHtml,
            beginBtn: _beginBtn, rpRule: _rpRule, rpDue: _rpDue, skippedToday: _skippedToday,
            est: _est, estPomos: _estPomos, viewDate: _vdate
          })
        : { viewPanel: '', editPanel: '' };
      const viewPanel = _sheet.viewPanel;
      const editPanel = _sheet.editPanel;
      /* 每条计划挂上「自己的颜色」（与日程网格同一个色源）。
         ★ 只有**手动在网格里上过色**（t.tbColor）的任务才带色条。
           原来是无条件按 id 散列取色 —— 于是计划列表里每条任务都被涂上一个
           随机色（紫的周报、粉的邮件、橙的文档），左 4px 色条 + 10% 底色。
           这些颜色没有任何含义：它既不是分类也不是优先级，用户永远学不会
           「紫色代表什么」。原设计的意图是「和网格里的块对上」，但没排进
           网格的任务本来就没有块可对 —— 那时颜色纯粹是噪音。
           现在色条的语义收窄成一句话：**这条任务在日程网格里有颜色**。 */
      const _tbCol = (t.tbColor && typeof window.tbColorOfId === 'function') ? window.tbColorOfId(t.id) : '';
      const _tbTint = (t.tbColor && !t.done && typeof window.tbColorWashOfId === 'function') ? window.tbColorWashOfId(t.id, 0.1) : '';
      const _tbColStyle = _tbCol
        ? ` style="border-left:4px solid ${_tbCol}${_tbTint ? ';background:' + _tbTint : ''}"`
        : '';
      /* 折叠态的「最晚完成日」独立行（2026-10-21 工单：放回来，但不是恢复原样）。
         沿革：10-19 用户说「一行里塞标签/象限/标题/重复/日期/时间，有点拥挤」，
         419cd1c 把 📅 从标题行整块删掉 —— 那是把拥挤治成了「看不见」，过度矫正。
         现在排在标题行**下面**另起一行（与备注预览、排期行并列），
         不占标题行空间，所以不会再挤；但信息回来了。
         逾期状态在**这一行**上表达（红字 + 「· 已逾期」），标题行不再印「逾期」小标，
         同一份信息只有一个出口。已完成的不算逾期（做完了就不报警）。
         判据用**正在看的那天**（_vdate）而不是 today：切到过去某天时按那天的状态算。 */
      const _dueOver = !!(t.deadline && String(t.deadline).slice(0, 10) < _vdate && !t.done);
      const _dlTxt = t.deadline ? String(t.deadline).slice(0, 10) : '';
      const _dueToday = !!(_dlTxt && !t.done && _dlTxt === _vdate);
      const _dueDays = _dueOver ? Math.max(1, Math.round((new Date(_vdate + 'T00:00:00') - new Date(_dlTxt + 'T00:00:00')) / 86400000)) : 0;
      const _dueC = _dlTxt ? `<div class="todo-due-line${_dueOver ? ' overdue' : ''}${_dueToday ? ' due-today' : ''}">📅 ${escapeHtml(_dlTxt)}${t.done ? '' : (_dueOver ? ' · 已逾期 ' + _dueDays + ' 天' : (_dueToday ? ' · 今天 23:59 截止' : ''))}</div>` : '';
      /* 标题行里的「逾期」小标已并入上面那行 —— 置空而不是删变量，
         模板里的 ${_dueT} 位置还在，将来谁要恢复也一眼看得到它在干什么。 */
      const _dueT = '';
      /* 行尾箭头只在**有子任务**或**已展开**时出现：它原本是无条件渲染的，
         于是四条没有子任务的计划右端各挂一个 ▾，看起来像四个"还有下级"，
         点开却只有一张编辑表单。没有子任务时，点正文就已经能展开（见
         todoRowTap），箭头退场。 */
      const _hasSubs = todoValidSubs(t).length > 0;
      const _arrow = (_hasSubs || isExpanded)
        ? `<button class="todo-expand-btn" onclick="toggleTodoExpand(${idArg(t.id)})" title="展开详情与设置">${isExpanded ? '▴' : '▾'}</button>`
        : '';
      /* 卡片结构/样式按方案 P4（见 ui_todo_card.js）；本函数只负责算数据与展开面板。 */
      return todoCardP4Html(t, {isExpanded: isExpanded, isEditing: isEditing, repBadge: _repBadge, dueHtml: _dueC, remindHtml: _timeT, actualHtml: _actualT, pomoText: pomoText, spentTxt: _spentTxt, gapHtml: _gapTxt, previewHtml: previewHtml, segInline: _segInline, subsListHtml: subsListHtml, subProgHtml: _subProgHtml, beginBtn: _beginBtn, arrow: _arrow, viewPanel: viewPanel, editPanel: editPanel, skippedToday: _skippedToday, sortBy: sortBy});
  }
}