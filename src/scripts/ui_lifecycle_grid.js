// @layer: L1
/* ===== 模块: ui_lifecycle_grid.js | 职责: 九宫格（今年/往年/未来年）与年计划查看编辑 | 分组: ui =====
 * 从 ui_lifecycle.js 纯移动出来：九向 3×3 展厅 + 往年回看 + 年主题/寄语。
 * 格子内容取该领域年度目标，不另建字段；空着不显示 0% 或待填。
 * 函数索引（TOC）：lifeGridHtml/lifeGridYears/lifeGridYearBarHtml/_lgYearGoals/lifeGridPastHtml/lifeGridFutureHtml/lifeGridFutureAdd/lifeGridPickYear/openLifeGrid/closeLifeGrid/lifeGridPick/lifeGridTheme（+2 更多）
 * ============================================================ */

function lifeGridHtml() {
  const _y = _lifeGridYear || '';
  const _curY = getTodayStr().slice(0, 4);
  if (_y && _y !== _curY) return (Number(_y) > Number(_curY)) ? lifeGridFutureHtml(_y) : lifeGridPastHtml(_y);
  const TF = window.TFGoal;
  const areas = appData.lifeAreas || [];
  const ctx = { today: getTodayStr(), habits: appData.habits || [], habitLogs: appData.habitLogs || {} };
  const year = _curY;
  /* 九向里放「今年」和「本月」两类目标，而且只放当前周期的。
     ★ 原来只收 horizon === 'year' —— 于是用户兴冲冲加了一条月度目标，
       翻遍九向都找不到，以为功能坏了（「我明明添加了一个，它为什么不支持」）。
       九向问的是「这个方向在动吗」，月度和年度都在动。
       月度后面挂一个小「本月」标，才能分清哪条是这阵子的。
     ★ 但也不能什么年月的都往里塞：2025 年的年度目标、7 月的月度目标
       和今年的目标挤在同一格里，九向就不再是「今年九个方向」了。
       往年的在目标页的「以往」里，这里只看这一期。 */
  const all = lifeGoalSorted('all').filter(function (g) {
    const hz = g.horizon || 'year';
    if (hz !== 'year' && hz !== 'month') return false;
    if (lifeGoalIsPast(g)) return false;
    /* 已达成留在九向里（打 ✓，不显示百分比）——做完的事要看得见；
       已搁置（dropped）的不进九向；进度平均只看 active（下面 pct 那里已按 measured 处理）。 */
    const _st = g.status || 'active';
    return _st === 'active' || _st === 'achieved';
  });
  /* 没归类 / 归到已删方向的目标不能凭空消失 —— 单列一行「未归类」。
     丢一条用户手写的东西，比多显示一行丑得多。 */
  const areaIds = {};
  areas.forEach(function (a) { areaIds[a.id] = 1; });
  const loose = all.filter(function (g) { return !g.areaId || !areaIds[g.areaId]; });

  /* 年度关键词：年初最上面的那一行。
     ★ 年计划不该只是一串目标列表 —— 目标是「做什么」，关键词是「以什么姿态做」。
       手账年计划第一页写的总是这个，而不是九宫格里的小方块。
       一行字，不填也行：逼人硬想一个词，得到的通常是「努力」这种废话。 */
  const themeKey = (appData.lifeYearTheme || {})[year] || '';
  let h = lifeGridYearBarHtml();
  h += '<div class="lgrid-theme">'
    + '<label class="lgrid-theme-k" for="lgridThemeIn">' + year + ' 年的关键词</label>'
    + '<input class="lgrid-theme-in" id="lgridThemeIn" type="text" maxlength="24"'
    + ' placeholder="一个词，比如「收窄」" value="' + escapeHtml(themeKey) + '"'
    + ' data-input="lifeGridTheme" data-input-args=\'["@value"]\'>'
    + '</div>';
  const _doneN = (appData.lifeGoals || []).filter(function (g) {
    return g && g.status === 'achieved' && lifeGoalCycleKey(g) === year;
  }).length;
  if (_doneN) h += '<div class="lgrid-done">今年做成了 ' + _doneN + ' 件</div>';

  h += '<div class="lgrid">';
  areas.forEach(function (a) {
    const mine = all.filter(function (g) { return g.areaId === a.id; });
    h += '<button class="lgrid-c' + (mine.length ? ' has' : '') + '"'
      + ' data-act="lifeGridPick" data-args=\'' + JSON.stringify([a.id]) + '\'>';
    /* emoji 和领域名同排，占一行 15px。
       之前它们各占一行，两行 38px 直接吃掉格子三分之一，
       剩下的空间只够写两个字。 */
    h += '<span class="lgrid-hd">'
      + '<span class="lgrid-e">' + escapeHtml(a.emoji || '') + '</span>'
      + '<span class="lgrid-n">' + escapeHtml(a.name || '') + '</span>'
      + '</span>';
    if (mine.length) {
      /* 这个方向下有几条年度目标就列几条。
         上一版只放第一条、其余写成「还有 N 条」—— 那是 3×3 方格时代
         为了等高做的妥协；现在是九行列表，每条本来就占一行，
         把它们折起来等于让用户永远看不到自己写的第二件、第三件事。
         单条也不再截到 2 行：列表里没有理由藏话。 */
      /* ★ 多条必须包进一个纵向容器。.lgrid-c 本身是 flex row（左边领域名、
         右边内容），直接把 .lgrid-line 一个个挂进去，它们会成为**并排的列**
         —— 三条目标挤成三个 60px 宽的竖条。 */
      h += '<span class="lgrid-lines">';
      mine.forEach(function (g) {
        const p = TF ? TF.lifeGoalProgress(g, ctx) : { pct: null, measured: false };
        const _ok = (g.status || 'active') === 'achieved';
        h += '<span class="lgrid-line">'
          + ((g.horizon === 'month') ? '<span class="lgrid-m">本月</span>' : '')
          + (_ok ? '<span class="lgrid-p ok">✓</span>' : '')
          + '<span class="lgrid-g">' + escapeHtml(String(g.title || '')) + '</span>'
          + (!_ok && p && p.measured ? '<span class="lgrid-p">' + p.pct + '%</span>' : '')
          + '</span>';
      });
      h += '</span>';
    } else {
      /* 空格子不写「待填」。写「待填」就是把留白变成负债；
         但右边要留一个极淡的 ＋，否则整行看起来是「这一项坏了 / 没加载出来」，
         而不是「这里还能写」。＋ 只是提示，点击的仍是整行。 */
      h += '<span class="lgrid-empty" aria-hidden="true">＋</span>';
    }
    h += '</button>';
  });
  h += '</div>';

  if (loose.length) {
    h += '<button class="lgrid-c has" data-act="lifeGridPick" data-args=\'["__none"]\'>'
      + '<span class="lgrid-hd"><span class="lgrid-e">❔</span>'
      + '<span class="lgrid-n">未归类</span></span>'
      + '<span class="lgrid-lines">';
    loose.forEach(function (g) {
      const p = TF ? TF.lifeGoalProgress(g, ctx) : { pct: null, measured: false };
      const _ok = (g.status || 'active') === 'achieved';
      h += '<span class="lgrid-line">'
        + (_ok ? '<span class="lgrid-p ok">✓</span>' : '')
        + '<span class="lgrid-g">' + escapeHtml(String(g.title || '')) + '</span>'
        + (!_ok && p && p.measured ? '<span class="lgrid-p">' + p.pct + '%</span>' : '')
        + '</span>';
    });
    h += '</span></button>';
  }

  h += '<div class="lgrid-foot">' + year + ' 年 · 每个方向今年想做成的事都列在这里。'
    + '空着也没关系，那只是今年没往这儿安排。</div>';

  /* 年初寄语：手账九宫格最底下那几行手写。
     ★ 它是**年初**写给自己的期望，不是年底的回看，所以不并进年复盘。
       也不预填任何东西 —— 系统替人写「今年要努力」只会让这句话失效。 */
  const note = (appData.lifeYearNotes || {})[year] || '';
  h += '<div class="lgrid-note">'
    + '<label class="lgrid-note-k" for="lgridNoteIn">年初寄语</label>'
    + '<textarea class="lgrid-note-in" id="lgridNoteIn" rows="3" maxlength="200"'
    + ' placeholder="年初写给自己的话。想不出来就空着。"'
    + ' data-input="lifeGridNote" data-input-args=\'["@value"]\'>'
    + escapeHtml(note) + '</textarea>'
    + '</div>';
  return h;
}

let _lifeGridYear = '';   /* 九向展厅看的是哪一年；空 = 今年 */

/* ---------- 往年回看：九向展厅 ---------- */

/* 有东西可看的年份：今年排第一，往年和今年之后进来的按年倒序。
 * 来源三处都算 —— 写过年复盘（有快照）、写过年计划（有关键词/寄语）、
 * 有那一年的目标。只看复盘会漏掉「计划过但没复盘」的年份。 */
function lifeGridYears() {
  const now = getTodayStr().slice(0, 4);
  const set = {};
  set[now] = 1;
  set[String(Number(now) + 1)] = 1;   /* 明年（下一年计划） */
  (appData.reviews || []).forEach(function (r) {
    if (!r || r.cadence !== 'year') return;
    const y = String(r.period || '').slice(0, 4);
    if (/^\d{4}$/.test(y)) set[y] = 1;
  });
  Object.keys(appData.lifeYearTheme || {}).forEach(function (y) { if (/^\d{4}$/.test(y)) set[y] = 1; });
  Object.keys(appData.lifeYearNotes || {}).forEach(function (y) { if (/^\d{4}$/.test(y)) set[y] = 1; });
  (appData.lifeGoals || []).forEach(function (g) {
    const k = lifeGoalCycleKey(g);
    if (k.length === 4) set[k] = 1;
  });
  return Object.keys(set).sort().reverse();
}

/* 年份切换条。往年只读 —— 这是「回看」，不是能穿越回去补记的年计划：
   允许改往年计划等于允许重写历史，明年的复盘就没法对着看了。
   ★ 只有一个年份时不画，一排只有一个选中的 chip 是纯噪音。 */
function lifeGridYearBarHtml() {
  const years = lifeGridYears();
  if (years.length < 2) return '';
  const cur = _lifeGridYear || getTodayStr().slice(0, 4);
  let h = '<div class="lgrid-years">';
  years.forEach(function (y) {
    h += '<button class="lgrid-ys' + (y === cur ? ' on' : '') + '"'
      + ' data-act="lifeGridYear" data-args=\'' + JSON.stringify([y]) + '\'>' + y + '</button>';
  });
  h += '</div>';
  return h;
}

/* 某一年的目标 —— 这里取的是全量，**不排除「放下了」**。
 * 列表页用 lifeGoalSorted('all')，它是活的清单，放弃的不该占位置；
 * 但展厅是回看，那一年「做成了 / 没做完 / 主动放下」三种结局都发生过，
 * 少掉一种，那年的记录就是残缺的。
 */
function _lgYearGoals(y, areaId) {
  const all = (typeof lifeGoalsOf === 'function') ? lifeGoalsOf() : [];
  return all.filter(function (g) {
    if (!g) return false;
    if ((g.areaId || '') !== (areaId || '')) return false;
    return lifeGoalCycleKey(g) === String(y);
  });
}

function lifeGridPastHtml(y) {
  const areas = appData.lifeAreas || [];
  /* 快照取那一年**最后写的**那条年复盘 —— 中途改过年复盘的话，
     以最后一版为准，和用户自己记忆里「那年结束时的样子」一致。 */
  let snap = null;
  (appData.reviews || []).forEach(function (r) {
    if (!r || r.cadence !== 'year') return;
    if (String(r.period || '').slice(0, 4) !== String(y)) return;
    if (!snap || String(r.date || '') > String(snap.date || '')) snap = r;
  });
  const ss = (snap && snap.snapshot) || {};
  const theme = ((appData.lifeYearTheme || {})[y] || '').trim();
  const note = ((appData.lifeYearNotes || {})[y] || '').trim();

  let h = lifeGridYearBarHtml();
  if (theme) {
    h += '<div class="lgrid-theme"><span class="lgrid-theme-k">' + y + ' 年的关键词</span>'
      + '<div class="lgrid-theme-v">' + escapeHtml(theme) + '</div></div>';
  }
  h += '<div class="lgrid">';
  /* 一个方向那年完全没安排，就只说一句「其余 N 个方向那年没安排」。
     九个格子全画出来、八个写着「没安排」，那是把空白当信息 ——
     空白本身不需要一行文字占位。有空的方向才占格子。 */
  const emptyAreas = [];
  areas.forEach(function (a) {
    const mine = _lgYearGoals(y, a.id);
    const s = ss[a.id] || null;
    if (!mine.length && !s) { emptyAreas.push(a.name || ''); return; }
    h += '<div class="lgrid-c' + (mine.length ? ' has' : '') + '">';
    h += '<span class="lgrid-hd"><span class="lgrid-e">' + escapeHtml(a.emoji || '') + '</span>'
      + '<span class="lgrid-n">' + escapeHtml(a.name || '') + '</span></span>';
    if (mine.length) {
      h += '<span class="lgrid-lines">';
      mine.forEach(function (g) {
        const st = g.status || 'active';
        h += '<span class="lgrid-line">'
          + (st === 'achieved' ? '<span class="lgrid-p ok">✓</span>' : '')
          + '<span class="lgrid-g">' + escapeHtml(String(g.title || '')) + '</span>'
          /* 那年留下的目标，除了「做成了」还有两种真实结局：
             没做完（还在，但时代过了）和主动放下。标出来才叫回看。 */
          + (st === 'achieved' ? '' : '<span class="lgrid-snap">' + (st === 'dropped' ? '放下了' : '没做完') + '</span>')
          + '</span>';
      });
      h += '</span>';
      /* 快照是那年结束时冻结的数字，和现在的进度不是一回事，
         所以要标出来源，否则用户会以为这是实时算的。 */
      if (s && !s.backfilled) {
        h += '<span class="lgrid-snap">那年年末 ' + (s.measured ? (s.pct + '%') : '没测')
          + (s.habitPct !== null && s.habitPct !== undefined ? ' · 习惯 ' + s.habitPct + '%' : '')
          + '</span>';
      }
    }
    h += '</div>';
  });
  h += '</div>';
  if (emptyAreas.length) {
    /* 只报个数，不点名。把八个方向名全列出来，一行字占三行高，
       读者真正想知道的只有「那年我只顾了一两个方向」这件事。 */
    h += '<div class="lgrid-snap" style="padding:var(--sp-8) 2px 0">其余 ' + emptyAreas.length
      + ' 个方向那年没安排</div>';
  }

  const doneN = lifeGoalSorted('all').filter(function (g) {
    return lifeGoalCycleKey(g) === String(y) && g.status === 'achieved';
  }).length;
  /* 页脚只说一句实话。标题已经写着「2025 年 · 回看」，这里再重复年份是废话；
     「只能看不能改」也不必声明 —— 页面上没有输入框，用户点两下就明白了。
     数字来源要交代清楚：写过年复盘才有「那年年末」的百分比，没写过就只有目标本身。 */
  if (note) {
    h += '<div class="lgrid-note"><span class="lgrid-note-k">年初寄语</span>'
      + '<div class="lgrid-note-v">' + escapeHtml(note) + '</div></div>';
  }
  /* ★ 统计行放最后：先看那年写了什么（关键词 → 方向 → 寄语），
     再看一句「做成了几件」。中间插一句数字，会把人从回忆里拽出来。 */
  const facts = [];
  if (doneN) facts.push('做成了 ' + doneN + ' 件');
  if (!snap) facts.push('那年没写年复盘，没有当时的进度数字');
  h += '<div class="lgrid-foot">' + (facts.length ? escapeHtml(facts.join('，')) + '。' : '那年没留下什么。') + '</div>';
  return h;
}

/* 下一年计划（只开放「今年 + 1」）：关键词 / 寄语可编辑，九向列出那年目标并可新增。
   往年是回看（只读），未来年只开一年，避免一口气排十年。 */
function lifeGridFutureHtml(y) {
  const TF = window.TFGoal;
  const areas = appData.lifeAreas || [];
  const ctx = { today: getTodayStr(), habits: appData.habits || [], habitLogs: appData.habitLogs || {} };
  const all = (typeof lifeGoalsOf === 'function' ? lifeGoalsOf() : []).filter(function (g) {
    return g && lifeGoalCycleKey(g) === String(y);
  });
  const areaIds = {};
  areas.forEach(function (a) { areaIds[a.id] = 1; });
  const loose = all.filter(function (g) { return !g.areaId || !areaIds[g.areaId]; });
  const themeKey = (appData.lifeYearTheme || {})[y] || '';
  let h = lifeGridYearBarHtml();
  h += '<div class="lgrid-theme"><label class="lgrid-theme-k" for="lgridThemeIn">' + y + ' 年的关键词</label>'
    + '<input class="lgrid-theme-in" id="lgridThemeIn" type="text" maxlength="24" placeholder="一个词，比如「收窄」"'
    + ' value="' + escapeHtml(themeKey) + '" data-input="lifeGridTheme" data-input-args=\'["@value"]\'></div>';
  const lineOf = function (g) {
    const p = TF ? TF.lifeGoalProgress(g, ctx) : { pct: null, measured: false };
    const ok = (g.status || 'active') === 'achieved';
    return '<span class="lgrid-line">' + (ok ? '<span class="lgrid-p ok">✓</span>' : '')
      + '<span class="lgrid-g">' + escapeHtml(String(g.title || '')) + '</span>'
      + (!ok && p && p.measured ? '<span class="lgrid-p">' + p.pct + '%</span>' : '') + '</span>';
  };
  h += '<div class="lgrid">';
  areas.forEach(function (a) {
    const mine = all.filter(function (g) { return g.areaId === a.id; });
    h += '<div class="lgrid-c' + (mine.length ? ' has' : '') + '">';
    h += '<span class="lgrid-hd"><span class="lgrid-e">' + escapeHtml(a.emoji || '') + '</span>'
      + '<span class="lgrid-n">' + escapeHtml(a.name || '') + '</span>'
      + '<button class="lgrid-add" data-act="lifeGridFutureAdd" data-args=\''
      + JSON.stringify([a.id, y]) + '\' data-stop="1" title="给这个方向写一条 ' + y + ' 年的目标">＋</button></span>';
    if (mine.length) { h += '<span class="lgrid-lines">'; mine.forEach(function (g) { h += lineOf(g); }); h += '</span>'; }
    h += '</div>';
  });
  if (loose.length) {
    h += '<div class="lgrid-c has"><span class="lgrid-hd"><span class="lgrid-e">❔</span>'
      + '<span class="lgrid-n">未归类</span></span><span class="lgrid-lines">';
    loose.forEach(function (g) { h += lineOf(g); });
    h += '</span></div>';
  }
  h += '</div>';
  h += '<div class="lgrid-note"><label class="lgrid-note-k" for="lgridNoteIn">年初寄语</label>'
    + '<textarea class="lgrid-note-in" id="lgridNoteIn" rows="3" maxlength="200" placeholder="写给 ' + y + ' 年初的话。想不出来就空着。"'
    + ' data-input="lifeGridNote" data-input-args=\'["@value"]\'>'
    + escapeHtml((appData.lifeYearNotes || {})[y] || '') + '</textarea></div>';
  h += '<div class="lgrid-foot">' + y + ' 年 · 还没开始，先把想做的事写下来。</div>';
  return h;
}
function lifeGridFutureAdd(areaId, year) {
  closeLifeGrid();
  _lifeGridYear = String(year || _lifeGridYear || '');
  if (typeof openLifeGoalModal === 'function') openLifeGoalModal('__new__', areaId === '__none' ? null : areaId, '');
}

function lifeGridPickYear(y) {
  _lifeGridYear = String(y || '');
  openLifeGrid();
}

function openLifeGrid() {
  const box = document.getElementById('lifeGridBody');
  if (!box) return;
  const tit = document.getElementById('lifeGridTitle');
  const _y = _lifeGridYear || '';
  const _cur = getTodayStr().slice(0, 4);
  const _past = !!_y && _y !== _cur && Number(_y) < Number(_cur);
  const _future = !!_y && Number(_y) > Number(_cur);
  if (tit) tit.textContent = _past ? (_y + ' 年 · 回看') : ((_future ? _y : _cur) + ' 年 · 计划');
  box.innerHTML = lifeGridHtml();
  const foot = document.getElementById('lifeGridFoot');
  if (foot) {
    /* 往年是只读回看，不给「加一方向」；今年和明年都可以加。 */
    foot.innerHTML = '<button class="rv-btn" data-act="closeLifeGrid">关闭</button>'
      + (_past ? '' : '<button class="rv-btn primary" data-act="lifeGridAddArea">加一方向</button>');
  }
  showModal('lifeGridModal');
}
function closeLifeGrid() { closeModal('lifeGridModal'); }

/* 点格 = 跳到该领域的年度目标。不在这里改内容 ——
   一格能改的话，它就成了第二个编辑面，和弹窗里的正式编辑必然分叉。 */
function lifeGridPick(areaId) {
  closeLifeGrid();
  _lifeGoalFilter = areaId;
  renderLifeGoals();
  const box = document.getElementById('lifeGoalsList');
  if (box && box.scrollIntoView) box.scrollIntoView({ block: 'start' });
}
/* 年度关键词：输入即存，和寄语同一套规则（空串就删，不留 '' 条目）。
   ★ 每次输入都 saveData 会有写放大，但这里输入的是二十来个字的一次性字段，
     一天最多敲几十下，比初稿丢字的代价小得多。 */
function lifeGridTheme(val) {
  const year = _lifeGridYear || getTodayStr().slice(0, 4);
  if (!appData.lifeYearTheme) appData.lifeYearTheme = {};
  const t = String(val || '').trim();
  if (!t) delete appData.lifeYearTheme[year];
  else appData.lifeYearTheme[year] = t;
  if (typeof saveData === 'function') saveData();
}

/* 年初寄语：输入即存（不弹保存按钮 —— 一句话没写完就丢更让人恼火）。
   ★ 只在有内容时建 appData.lifeYearNotes，空串就删掉这个 key，
     否则每年的空寄语会让数据里长出一堆 '' 条目。 */
function lifeGridNote(val) {
  const year = _lifeGridYear || getTodayStr().slice(0, 4);
  if (!appData.lifeYearNotes) appData.lifeYearNotes = {};
  const t = String(val || '');
  if (!t.trim()) delete appData.lifeYearNotes[year];
  else appData.lifeYearNotes[year] = t;
  if (typeof saveData === 'function') saveData();
}

function lifeGridAddArea() {
  closeLifeGrid();
  if (typeof openLifeAreaManager === 'function') openLifeAreaManager();
}

/* ---------- 全局桥接（从 ui_lifecycle.js 随九宫格一起移入） ---------- */
window.openLifeGrid = openLifeGrid;
window.closeLifeGrid = closeLifeGrid;
window.lifeGridPick = lifeGridPick;
window.lifeGridAddArea = lifeGridAddArea;
window.lifeGridNote = lifeGridNote;
window.lifeGridTheme = lifeGridTheme;
window.lifeGridYear = lifeGridPickYear;
