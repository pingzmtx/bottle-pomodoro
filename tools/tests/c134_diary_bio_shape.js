/* C134 —— 点「📔 日记」整页白屏：传记字段被摊平成对象后，一渲染就 TypeError

   用户 2026-11-29：「报错了，我点那个日记不行」，随附错误现场：
     TypeError: list.map is not a function
       at renderBioSection (app.js)
       at renderDiarySingle
       at renderDiary
       at switchLogTab

   根因不在日记本身：renderDiarySingle 末尾会顺手重画「传记」区块
   （#bioSection，位于传记页），那一块写的是
     `const list = appData.biographies || []` —— 当该字段是**对象**时 `||` 不生效
   （对象是 truthy），下一行 `list.map(...)` 直接抛，**整个日记页的 innerHTML 就没写进去**，
   用户看到的是空白页。对象从哪来：0.6.18 及更早的同步层把数组按 key 摊平成
   {"0":…,"1":…}（见 sync.js 0.6.19 的注释），形状已落盘、加载期的 `if (!x)` 修不回来。

     A 摊平对象在身时切到日记：不抛异常
     B 形状被就地修成数组（bioListRef 的唯一写入口）
     C 条目一条不丢（两条老传记还在）
     D 日记页真的画出来了（每日复盘区块在）
     E 传记区块能看到恢复出来的老条目
*/
(function () {
  var R = [];
  function ok(name, cond, detail) { R.push([name, !!cond, detail === undefined ? '' : String(detail)]); }

  var bakBio = appData.biographies;
  var bakTab = currentLogTab;

  /* 还必须有一段真日记：renderBioSection 的前置判断是
     `if (!list.length && !_hasProgress && !_hasGratitude) return` ——
     没有日记时它直接早退，压根走不到 list.map，现场就复现不出来。 */
  var d0 = getTodayStr();
  var bakDiary = appData.diaries[d0];
  appData.diaries[d0] = Object.assign({}, bakDiary || {}, {
    review: Object.assign({}, (bakDiary && bakDiary.review) || {}, { progress: '今天写了一点点' })
  });

  /* —— 制造现场：数组被摊平成对象（键是 "0"/"1"），内容是真的老传记 —— */
  appData.biographies = {
    0: { date: '2026-01-02', title: '老条目甲', text: '一月二日写的' },
    1: { date: '2026-01-03', title: '老条目乙', text: '一月三日写的' }
  };

  var err = null;
  try { switchLogTab('diary'); } catch (e) { err = e; }

  ok('A1 传记字段是对象时，切到日记不抛异常', !err, err && (err.message || err));
  ok('B1 形状被就地修成数组', Array.isArray(appData.biographies),
     Object.prototype.toString.call(appData.biographies));
  ok('C1 条目没丢（两条都还在）', Array.isArray(appData.biographies) && appData.biographies.length === 2,
     appData.biographies && appData.biographies.length);
  ok('C2 条目顺序按数字键还原', Array.isArray(appData.biographies) &&
     appData.biographies[0] && appData.biographies[0].title === '老条目甲',
     appData.biographies && appData.biographies[0] && appData.biographies[0].title);

  var dv = document.getElementById('diarySingleView');
  ok('D1 日记页画出来了（不是白屏）', !!dv && dv.innerHTML.length > 200, dv ? dv.innerHTML.length : 'null');
  ok('D2 日记页里有「每日复盘」区块', !!dv && dv.innerHTML.indexOf('每日复盘') >= 0);

  var bs = document.getElementById('bioSection');
  ok('E1 传记区块能显示恢复出来的老条目', !!bs && bs.innerHTML.indexOf('老条目甲') >= 0,
     bs ? bs.innerHTML.slice(0, 80) : 'null');

  /* —— F 加载期那条路：备份被二次编码成字符串，也要能救回来（healAppArrays 负责） —— */
  appData.biographies = '{"0":{"date":"2025-12-01","title":"字符串里的甲","text":"x"}}';
  if (typeof healAppArrays === 'function') healAppArrays(appData);
  ok('F1 二次编码成字符串的老档也能救回来', Array.isArray(appData.biographies) &&
     appData.biographies.length === 1 && appData.biographies[0].title === '字符串里的甲',
     JSON.stringify(appData.biographies).slice(0, 60));

  /* —— 还原：别把摊平对象留给后面的用例 —— */
  appData.biographies = Array.isArray(bakBio) ? bakBio : [];
  if (bakDiary === undefined) delete appData.diaries[d0];
  else appData.diaries[d0] = bakDiary;
  if (bakTab) switchLogTab(bakTab);
  return JSON.stringify(R);
})();
