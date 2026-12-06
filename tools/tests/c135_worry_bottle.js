/* C135 —— 烦恼瓶：只存三个数字、32 颗封一瓶、刷新还在、封存架不可打开、入口只在日记页

   用户 2026-11-29 提出把「烦恼瓶」单页并进本站 + 安卓端，入口三处：
   日记页右下角悬浮按钮 / 右上角快捷功能 / 网站与应用同时可用。
   2026-12-06 再提三条：瓶身改广口圆柱、容量加大、封存架改版（最新在前 + 按年月分组）。
   所以断言里凡是数字都改成读 WB_CAPACITY，不再写死 —— 容量以后还能再调。

   这个功能的价值全在「不存」上，所以断言主要盯**不存什么**：
     A 脏数据（被同步层摊平、夹带 text 字段）读进来不抛，且文字被剥掉
     B 一瓶装 WB_CAPACITY 颗，再多一颗放不进；槽位**恰好**等于容量且都在 0~100
     C 封瓶只留「颗数 · 时刻」，瓶子清空
     D 落盘再读回（等价刷新/换端）后封存架还在，且还能继续丢；旧 n:12 不被改写
     E 悬浮按钮只在「日志页 + 日记 tab」同时成立时出现（body 级 fixed，
       不靠父级 display:none 连带隐藏，所以必须自己判）
     F 封存架：最新在前 / 按年月分组 / 编号按时间正序 / 不提供任何打开入口
       ★ 本组会因排序反转（b.t-a.t 改成 a.t-b.t）而变红：F7/F7b/F7c/F7d 用日期与
         DOM 序列把「第一格」钉死在最新那条上，不再只数「第 3 瓶」的序号。
*/
(function () {
  var R = [];
  function ok(name, cond, detail) {
    R.push([name, !!cond, detail === undefined ? '' : String(detail)]);
  }

  var SECRET = '今天想辞职，但没敢跟任何人说';
  var bakWorry = appData.worryBottle;
  var view = document.getElementById('view-log');
  var diary = document.getElementById('logDiaryView');
  var fab = document.getElementById('worryFab');
  var bakViewCls = view ? view.className : '';
  var bakDiaryDisp = diary ? diary.style.display : '';

  /* —— A 脏形状 + 夹带文字：形状要修好，文字要剥掉 —— */
  appData.worryBottle = {
    balls: {
      0: { rot: 3, dx: 1, dy: -2, text: SECRET },
      1: { rot: -5, dx: 0, dy: 1, content: SECRET }
    },
    sealed: [{ n: 12, t: 1730000000000, text: SECRET }],
    sound: false
  };

  var w = null, err = null;
  try { w = wbData(); } catch (e) { err = e; }
  ok('A1 脏形状不抛异常', !err, err && (err.message || err));
  ok('A2 balls 被修成数组', !!w && Array.isArray(w.balls), w && Object.prototype.toString.call(w.balls));
  ok('A3 两颗都还在（只修形状、不丢条目）', !!w && w.balls.length === 2, w && w.balls.length);
  ok('A4 每颗只剩 rot/dx/dy', !!w && w.balls.every(function (b) {
    return Object.keys(b).sort().join(',') === 'dx,dy,rot';
  }), w && JSON.stringify(w.balls));
  ok('A5 文字没有留在数据的任何角落', JSON.stringify(appData.worryBottle).indexOf(SECRET) < 0);
  ok('A6 用户关掉的声音不会被重置成开', !!w && w.sound === false, w && w.sound);

  /* —— B 容量：一瓶装 WB_CAPACITY 颗，第 N+1 颗进不去 —— */
  ok('B0 容量是 32', WB_CAPACITY === 32, WB_CAPACITY);
  /* 槽位**恰好**等于容量：多一个就是顶部留了空槽（满瓶却缺球），
     少一个就有球没地方放（第 N 颗落到兜底 [50,50] 叠在中间）。 */
  ok('B0b 槽位数恰好等于容量（顶部不留空槽）',
    Array.isArray(WB_SLOTS) && WB_SLOTS.length === WB_CAPACITY,
    WB_SLOTS && (WB_SLOTS.length + ' slots / cap ' + WB_CAPACITY));
  ok('B0c 槽位都在 0~100', Array.isArray(WB_SLOTS) &&
    WB_SLOTS.every(function (s) {
      return Array.isArray(s) && s.length === 2 &&
        s[0] >= 0 && s[0] <= 100 && s[1] >= 0 && s[1] <= 100;
    }), WB_SLOTS && (WB_SLOTS.length + ' slots'));

  appData.worryBottle = { balls: [], sealed: [], sound: true };
  w = wbData();
  var added = 0;
  for (var i = 0; i < WB_CAPACITY; i++) if (wbAddBall(w)) added++;
  ok('B1 一瓶正好装满', added === WB_CAPACITY && w.balls.length === WB_CAPACITY, added + '/' + w.balls.length);
  ok('B2 再多一颗放不进去', wbAddBall(w) === null && w.balls.length === WB_CAPACITY, w.balls.length);
  ok('B3 32 颗各有其位（槽位不重复）', (function () {
    var seen = {}, dup = false;
    WB_SLOTS.forEach(function (s) {
      var k = s[0] + ',' + s[1];
      if (seen[k]) dup = true;
      seen[k] = 1;
    });
    return !dup;
  })(), WB_SLOTS.length);
  ok('B4 纸团只带三个数字', w.balls.every(function (b) {
    return Object.keys(b).sort().join(',') === 'dx,dy,rot';
  }), JSON.stringify(w.balls[0]));

  /* —— C 封瓶：只记颗数 + 时刻 —— */
  var t0 = Date.now();
  ok('C1 封瓶成功', wbArchiveNow(w) === true);
  ok('C2 封存架多了一条「WB_CAPACITY 颗」', w.sealed.length === 1 && w.sealed[0].n === WB_CAPACITY, JSON.stringify(w.sealed));
  ok('C3 瓶子被清空', w.balls.length === 0, w.balls.length);
  ok('C4 封存条目只有 n/t', Object.keys(w.sealed[0]).sort().join(',') === 'n,t', Object.keys(w.sealed[0]).join(','));
  ok('C5 时刻是刚刚', w.sealed[0].t >= t0 - 5 && w.sealed[0].t <= Date.now() + 5, w.sealed[0].t);
  ok('C6 封存架上没有文字', JSON.stringify(w.sealed).indexOf(SECRET) < 0);

  /* —— D 落盘 → 读回（等价刷新 / 换端）：JSON 能 round-trip 就说明没有函数/循环引用 —— */
  var onDisk = JSON.parse(JSON.stringify(appData.worryBottle));
  appData.worryBottle = { balls: [], sealed: [], sound: true };
  appData.worryBottle = onDisk;
  w = wbData();
  ok('D1 读回后封存架还在', w.sealed.length === 1 && w.sealed[0].n === WB_CAPACITY, JSON.stringify(w.sealed));
  ok('D2 读回后还能继续丢', !!wbAddBall(w) && w.balls.length === 1, w.balls.length);
  ok('D3 读回后仍是三条字段', ['balls', 'sealed', 'sound'].every(function (k) {
    return Object.prototype.hasOwnProperty.call(appData.worryBottle, k);
  }), Object.keys(appData.worryBottle).join(','));

  /* —— D4 旧数据兼容：历史瓶可能是 12 颗，不能因为常量变了被改写成 32 —— */
  appData.worryBottle = { balls: [], sealed: [{ n: 12, t: 1730000000000 }], sound: true };
  w = wbData();
  ok('D4 旧的 n:12 原样保留', w.sealed[0].n === 12, w.sealed[0].n);

  /* —— F 封存架：最新在前 / 年月分组 / 绝对编号 / 没有打开入口 ——
     ★ 本组会因排序反转而变红：把 wbRenderArchive 的 `b.t-a.t` 改成正序 `a.t-b.t`
       后，F7 / F7b / F7c / F7d 必须失败。
       为什么单靠 F2/F3 抓不住：它们只断言「第 3 瓶 / 第 1 瓶」这种序号，而序号
       seq = total - j 是跟着排序一起翻转的 —— 排序反了，"第 3 瓶"仍会出现在第一格，
       只是那一格变成了最旧那条。F7 只看 cells[0] 有没有角标，同样不看它对应哪条。
       所以这里补日期与 DOM 序列断言，把「第一格」钉死在 t3 上。 */
  /* 三条时间明确不同的封存记录：用固定日历日，不跟 Date.now() 漂移，避免"同一天"边界。
     t1 最早 = 第 1 瓶（12 颗）· t2 居中 = 第 2 瓶（18 颗）· t3 最晚 = 第 3 瓶（32 颗） */
  var t1 = new Date(2023, 0, 15, 12, 0, 0).getTime();   // 2023-01-15
  var t2 = new Date(2023, 5, 10, 12, 0, 0).getTime();   // 2023-06-10
  var t3 = new Date(2024, 2, 20, 12, 0, 0).getTime();   // 2024-03-20
  var N1 = 12, N2 = 18, N3 = 32;
  appData.worryBottle = {
    balls: [], sound: true,
    /* 故意乱序：中、早、晚；渲染后必须按 t 重排并重新编号 */
    sealed: [
      { n: N2, t: t2 },
      { n: N1, t: t1 },
      { n: N3, t: t3 }
    ]
  };
  wbRenderArchive();
  var grid = document.getElementById('wbArchiveGrid');
  var cells = grid.querySelectorAll('.sealed-item');
  var heads = grid.querySelectorAll('.wb-group-head');
  var sumEl = document.getElementById('wbSheetSum');
  function cellNo(i) { var e = cells[i] && cells[i].querySelector('.no'); return e ? e.textContent : ''; }
  function cellMeta(i) { var e = cells[i] && cells[i].querySelector('.meta'); return e ? e.textContent : ''; }
  function cellAria(i) { return cells[i] ? (cells[i].getAttribute('aria-label') || '') : ''; }

  ok('F1 三格都渲染出来了', cells.length === 3, cells.length);
  /* 编号按时间正序：最早=第 1 瓶，最新=第 3 瓶；第一格必须是最新那条 */
  ok('F2 第一格是最新（第 3 瓶）',
    cells.length === 3 && /^第 3 瓶/.test(cellAria(0)) && cellNo(0) === '第 3 瓶',
    cells.length && (cellAria(0) + ' | ' + cellNo(0)));
  ok('F3 最后一格是最早的第 1 瓶',
    cells.length === 3 && /^第 1 瓶/.test(cellAria(2)) && cellNo(2) === '第 1 瓶',
    cells.length && (cellAria(2) + ' | ' + cellNo(2)));
  ok('F4 跨两个月以上分成多组', heads.length >= 2, heads.length);
  ok('F5 分组标题是正确年月',
    Array.prototype.some.call(heads, function (h) {
      return h.textContent.indexOf(wbMonthLabel(t3)) >= 0;
    }) && Array.prototype.some.call(heads, function (h) {
      return h.textContent.indexOf(wbMonthLabel(t1)) >= 0;
    }),
    Array.prototype.map.call(heads, function (h) { return h.textContent; }).join('|'));
  ok('F6 汇总=共 3 瓶 · 62 颗', !!sumEl && /共 3 瓶/.test(sumEl.textContent) && /62 颗/.test(sumEl.textContent),
    sumEl && sumEl.textContent);
  /* 不只数角标，还要确认带角标的那一格**就是 t3 那条**（日期对齐）。 */
  ok('F7 .latest 恰好 1 个，且是 t3 那一格',
    grid.querySelectorAll('.latest').length === 1 &&
    cells.length === 3 && cells[0].classList.contains('latest') &&
    !!cells[0].querySelector('.latest-tag') &&
    cellMeta(0).indexOf(wbDayLabel(t3)) >= 0,
    grid.querySelectorAll('.latest').length + ' latest / ' + cellMeta(0));
  ok('F7b 第一格的日期 = t3（最新）',
    cells.length === 3 && cellMeta(0).indexOf(wbDayLabel(t3)) >= 0 && cellMeta(0).indexOf(N3 + ' 颗') >= 0,
    cellMeta(0));
  ok('F7c 最后一格的日期 = t1（最旧）',
    cells.length === 3 && cellMeta(2).indexOf(wbDayLabel(t1)) >= 0 && cellMeta(2).indexOf(N1 + ' 颗') >= 0,
    cellMeta(2));
  ok('F7d DOM 顺序的 aria-label 严格为 t3 → t2 → t1',
    cells.length === 3 &&
    cellAria(0) === '第 3 瓶，' + N3 + ' 颗，' + wbDayAria(t3) &&
    cellAria(1) === '第 2 瓶，' + N2 + ' 颗，' + wbDayAria(t2) &&
    cellAria(2) === '第 1 瓶，' + N1 + ' 颗，' + wbDayAria(t1),
    cells.length && [cellAria(0), cellAria(1), cellAria(2)].join(' | '));

  /* 隐私底线：封存架里没有按钮 / 链接 / 内联事件 —— 点了也打不开 */
  ok('F8 架子里没有按钮或链接',
    !grid.querySelector('button') && !grid.querySelector('a'));
  ok('F9 架子里没有内联 onclick',
    grid.querySelectorAll('[onclick]').length === 0, grid.querySelectorAll('[onclick]').length);

  cells[0].click();
  var toastEl = document.getElementById('wbToast');
  ok('F10 点了只提示「封存了，就打不开了」',
    !!toastEl && toastEl.textContent === '封存了，就打不开了',
    toastEl && toastEl.textContent);

  /* —— E 入口显隐：日志页 + 日记 tab 两个条件同时成立 —— */
  ok('E0 悬浮按钮与两个视图节点都在', !!fab && !!view && !!diary);
  ok('E1 按钮不在日记视图内部（祖先 transform 会毁掉 fixed）',
    !!fab && !fab.closest('#logDiaryView') && !fab.closest('#worryOverlay'));

  if (fab && view && diary) {
    view.classList.add('active');
    diary.style.display = 'block';
    wbSyncFab();
    ok('E2 日记 tab 下显示', fab.classList.contains('show'));

    diary.style.display = 'none';
    wbSyncFab();
    ok('E3 切到日志/传记/总览时隐藏', !fab.classList.contains('show'));

    diary.style.display = 'block';
    view.classList.remove('active');
    wbSyncFab();
    ok('E4 离开日志页时隐藏', !fab.classList.contains('show'));
  }

  /* —— 还原，别把脏数据留给后面的用例 —— */
  if (view) view.className = bakViewCls;
  if (diary) diary.style.display = bakDiaryDisp;
  appData.worryBottle = bakWorry && typeof bakWorry === 'object'
    ? bakWorry
    : { balls: [], sealed: [], sound: true };
  if (typeof wbSyncFab === 'function') wbSyncFab();

  return JSON.stringify(R);
})();
