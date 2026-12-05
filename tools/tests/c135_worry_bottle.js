/* C135 —— 烦恼瓶：只存三个数字、12 颗封一瓶、刷新还在、入口只在日记页

   用户 2026-11-29 提出把「烦恼瓶」单页并进本站 + 安卓端，入口三处：
   日记页右下角悬浮按钮 / 右上角快捷功能 / 网站与应用同时可用。

   这个功能的价值全在「不存」上，所以断言主要盯**不存什么**：
     A 脏数据（被同步层摊平、夹带 text 字段）读进来不抛，且文字被剥掉
     B 12 颗封一瓶，第 13 颗放不进
     C 封瓶只留「颗数 · 时刻」，瓶子清空
     D 落盘再读回（等价刷新/换端）后封存架还在，且还能继续丢
     E 悬浮按钮只在「日志页 + 日记 tab」同时成立时出现（body 级 fixed，
       不靠父级 display:none 连带隐藏，所以必须自己判）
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

  /* —— B 容量 12，第 13 颗进不去 —— */
  appData.worryBottle = { balls: [], sealed: [], sound: true };
  w = wbData();
  var added = 0;
  for (var i = 0; i < WB_CAPACITY; i++) if (wbAddBall(w)) added++;
  ok('B1 一瓶正好装 12 颗', added === 12 && w.balls.length === 12, added + '/' + w.balls.length);
  ok('B2 第 13 颗放不进去', wbAddBall(w) === null && w.balls.length === 12, w.balls.length);
  ok('B3 容量常量就是 12', WB_CAPACITY === 12, WB_CAPACITY);
  ok('B4 纸团只带三个数字', w.balls.every(function (b) {
    return Object.keys(b).sort().join(',') === 'dx,dy,rot';
  }), JSON.stringify(w.balls[0]));

  /* —— C 封瓶：只记颗数 + 时刻 —— */
  var t0 = Date.now();
  ok('C1 封瓶成功', wbArchiveNow(w) === true);
  ok('C2 封存架多了一条「12 颗」', w.sealed.length === 1 && w.sealed[0].n === 12, JSON.stringify(w.sealed));
  ok('C3 瓶子被清空', w.balls.length === 0, w.balls.length);
  ok('C4 封存条目只有 n/t', Object.keys(w.sealed[0]).sort().join(',') === 'n,t', Object.keys(w.sealed[0]).join(','));
  ok('C5 时刻是刚刚', w.sealed[0].t >= t0 - 5 && w.sealed[0].t <= Date.now() + 5, w.sealed[0].t);
  ok('C6 封存架上没有文字', JSON.stringify(w.sealed).indexOf(SECRET) < 0);

  /* —— D 落盘 → 读回（等价刷新 / 换端）：JSON 能round-trip 就说明没有函数/循环引用 —— */
  var onDisk = JSON.parse(JSON.stringify(appData.worryBottle));
  appData.worryBottle = { balls: [], sealed: [], sound: true };
  appData.worryBottle = onDisk;
  w = wbData();
  ok('D1 读回后封存架还在', w.sealed.length === 1 && w.sealed[0].n === 12, JSON.stringify(w.sealed));
  ok('D2 读回后还能继续丢', !!wbAddBall(w) && w.balls.length === 1, w.balls.length);
  ok('D3 读回后仍是三条字段', ['balls', 'sealed', 'sound'].every(function (k) {
    return Object.prototype.hasOwnProperty.call(appData.worryBottle, k);
  }), Object.keys(appData.worryBottle).join(','));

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
