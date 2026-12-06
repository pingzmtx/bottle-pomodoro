/* C142 —— 交流论坛：两个入口 + 「有桥走桥、没桥开新页、被拦就本页跳」三条落地路径

   用户 2026-12-09 的原话：「我想在网页版还有应用端同时上线这个小型的交流论坛 /
   放到那个左上角那个快捷功能里 名字就叫交流论坛 / 应用端注意优化左右返回功能 /
   除了在快捷功能那添加觉得还应该在哪添加一下 我觉得可以在更多那个白噪音上面加一个」。

   所以本用例守四件事：
     A 快捷面板里有「💬 交流论坛」，位置在「烦恼瓶」之后、「查看文档」之前；
     B 设置页「🧩 更多」组里也有一条，且**在小眠那一行之前**（用户点名要的位置）；
     C 有原生桥时只走桥（应用内打开），一个 window.open 都不许调；
     D 没桥时开新标签，第一参必须是 http 的论坛地址（该站证书不可用，只能明文）；
     E window.open 返回 null（被拦）时降级成本页跳 —— 不兜底就是「点了没反应」。

   ★ 模板里两处**都不写 URL**：地址的唯一真源是 scripts/ui_forum.js 的 FORUM_URL。
     所以 A5/B6 断言「DOM 里没有 miniban 字样」，D2 从调用参数反证这份真源的确被用到。
   ★ E 用桩（替掉 forumAssign），**不真的跳** —— 真跳会把测试页带走，后面所有用例一起没了。
   ★ 用例自己恢复所有全局桩（window.open / __bottleForum / forumAssign）。

   ── P0 回归（2026-12 QA 真机实测）：D3/D4/D5 是这一轮的硬钉子 ──────────
   QA 用 Chromium 实测：`window.open(url, '_blank', 'noopener')` 在**跨域**时**恒返回
   null**，而新标签其实已经开出来了。旧代码拿这个返回值判「被拦截」，于是每次都走降级
   `location.href = 论坛` —— 正在跑的番茄钟页面被顶走（实测 pages 1→2，当前标签 URL
   变成 pzmtx.miniban.cn）。用户点一次论坛就丢一次当前页面，这是 P0。
   所以下面三条一起钉住（缺一条就还能复发）：
     D3 第二参必须是 '_blank'（开新标签，不是本页跳）；
     D4 第三参（features）**不含 noopener** —— 带了就恒返回 null，降级误判；
     D5 拿到窗口后必须手动断 opener（win.opener === null）—— 这是 D4 的替代方案，
        noopener 的安全效果靠它拿到。
*/
(function () {
  var R = [];
  function ok(name, cond, detail) {
    R.push([name, !!cond, detail === undefined ? '' : String(detail)]);
  }

  var URL_HTTP = 'http://pzmtx.miniban.cn/';
  var panel = document.getElementById('quickPanel');
  var settings = document.getElementById('view-settings');

  /* —— A 快捷面板入口 —— */
  var qp = panel ? panel.querySelector('.qp-item[data-action="forum"]') : null;
  var qpWorry = panel ? panel.querySelector('.qp-item[data-action="worry"]') : null;
  var qpDocs = panel ? panel.querySelector('.qp-item[data-action="docs"]') : null;

  ok('A1 快捷面板里有 data-action="forum" 这一项', !!qp, panel ? 'ok' : '找不到 #quickPanel');
  ok('A2 名字就是「交流论坛」', !!qp && qp.textContent.indexOf('交流论坛') >= 0, qp && qp.textContent);
  ok('A3 点它执行 openForum', !!qp && qp.getAttribute('data-act') === 'openForum',
    qp && qp.getAttribute('data-act'));
  ok('A4 点完先关面板（data-after=closeQuickPanel）',
    !!qp && qp.getAttribute('data-after') === 'closeQuickPanel', qp && qp.getAttribute('data-after'));
  ok('A5 模板里不写 URL（地址只有一处真源）',
    !!qp && qp.outerHTML.indexOf('miniban') < 0, qp && qp.outerHTML);
  ok('A6 没有内联 onclick（走 data-act 委托）', !!qp && !qp.hasAttribute('onclick'));
  ok('A7 排在「烦恼瓶」之后',
    !!qp && !!qpWorry &&
    !!(qpWorry.compareDocumentPosition(qp) & Node.DOCUMENT_POSITION_FOLLOWING),
    !!qpWorry);
  ok('A8 排在「查看文档」之前',
    !!qp && !!qpDocs &&
    !!(qp.compareDocumentPosition(qpDocs) & Node.DOCUMENT_POSITION_FOLLOWING),
    !!qpDocs);

  /* —— B 设置页「🧩 更多」组的入口（必须在小眠之前）—— */
  var row = settings ? settings.querySelector('[data-act="openForum"]') : null;
  var rowXm = settings ? settings.querySelector('[data-act="openEmbeddedSpace"]') : null;
  var moreGroup = settings ? settings.querySelector('[data-group="more"]') : null;

  ok('B1 设置页里有 data-act="openForum" 的行', !!row);
  ok('B2 名字就是「交流论坛」', !!row && row.textContent.indexOf('交流论坛') >= 0, row && row.textContent);
  ok('B3 在小眠那一行**之前**',
    !!row && !!rowXm &&
    !!(row.compareDocumentPosition(rowXm) & Node.DOCUMENT_POSITION_FOLLOWING),
    !!rowXm);
  ok('B4 就在「🧩 更多」组里（和小眠同一组）',
    !!moreGroup && !!row && !!rowXm &&
    moreGroup.contains(row) && moreGroup.contains(rowXm));
  ok('B5 说明里写了「App 内打开」（别让用户以为要跳浏览器）',
    !!row && row.textContent.indexOf('App 内打开') >= 0, row && row.textContent);
  ok('B6 不写 URL、不写内联 onclick',
    !!row && row.outerHTML.indexOf('miniban') < 0 && !row.hasAttribute('onclick'),
    row && row.outerHTML);
  ok('B7 看得出来能点（cursor:pointer）',
    !!row && /cursor\s*:\s*pointer/.test(row.getAttribute('style') || ''),
    row && row.getAttribute('style'));

  /* —— C/D/E openForum 的三条落地路径 —— */
  var bakOpen = window.open;
  var bakForum = window.__bottleForum;
  var bakAssign = window.forumAssign;
  var openCalls = 0;
  var lastArgs = null;
  var bridgeCalls = 0;
  var assignArg = null;

  function callOpen() {
    if (typeof openForum !== 'function') return false;
    openForum();
    return true;
  }
  function stubOpen(ret) {
    openCalls = 0;
    lastArgs = null;
    // 三个参数都记下来：P0 的判据在**第三参**（features）上，只记两个就断不了。
    window.open = function (u, t, f) { openCalls++; lastArgs = [u, t, f]; return ret; };
  }

  try {
    ok('C0 地址常量就是那个 http 地址（不是 https）', window.FORUM_URL === URL_HTTP, window.FORUM_URL);

    /* C 有桥：只走原生，不碰 window.open */
    stubOpen({});
    window.__bottleForum = { open: function () { bridgeCalls++; } };
    var ranC = callOpen();
    ok('C1 有桥时调了 __bottleForum.open 恰好 1 次', ranC && bridgeCalls === 1, bridgeCalls);
    ok('C2 有桥时一个 window.open 都没调', openCalls === 0, openCalls);

    /* D 没桥：开新标签，参数必须对 */
    window.__bottleForum = undefined;
    stubOpen({});
    var ranD = callOpen();
    ok('D1 没桥时调 window.open 恰好 1 次', ranD && openCalls === 1, openCalls);
    ok('D2 第一参是论坛地址（http 明文）', !!lastArgs && lastArgs[0] === URL_HTTP,
      lastArgs && lastArgs[0]);
    ok('D3 target 是 _blank（P0 回归：必须开新标签，不能顶掉当前页）',
      !!lastArgs && lastArgs[1] === '_blank', lastArgs && lastArgs[1]);
    /* ★ P0 回归：features 里带 noopener 时，跨域 window.open **恒返回 null**，
       于是下面的 E 那条「返回 null = 被拦」判据被永久触发，当前页每次都被顶走。
       这里断言的是「第三参不含 noopener」，不是「没有第三参」—— 以后要加别的
       feature（noresize 之类）不算违规，只要别带 noopener。 */
    var featStr = lastArgs && lastArgs[2] === undefined ? '' : String(lastArgs && lastArgs[2]);
    ok('D4 第三参不含 noopener（P0 回归：带了会恒返回 null → 误判降级 → 顶走当前页）',
      !!lastArgs && featStr.toLowerCase().indexOf('noopener') < 0,
      lastArgs ? 'features=' + String(lastArgs[2]) : 'no call');
    /* ★ P0 回归：不写 noopener 之后，安全效果（论坛页拿不到 window.opener）
       必须由「拿到窗口后手动断」补回来。用了一个假的窗口对象来验这一行真的执行了。 */
    var fakeWin = {};
    stubOpen(fakeWin);
    callOpen();
    ok('D5 拿到窗口后手动断 opener（win.opener === null，noopener 的替代方案）',
      fakeWin.opener === null, 'opener=' + String(fakeWin.opener));

    /* E 被拦（返回 null）：降级本页跳 —— 用桩，绝不真的导航 */
    window.forumAssign = function (u) { assignArg = u; };
    stubOpen(null);
    var ranE = callOpen();
    ok('E1 window.open 返回 null 时降级到本页跳', ranE && assignArg === URL_HTTP, assignArg);
    ok('E2 降级时新标签仍然只试了 1 次（不重复弹窗）', openCalls === 1, openCalls);
  } finally {
    /* —— F 恢复全局桩：一条都不许留给后面的用例 —— */
    window.open = bakOpen;
    window.forumAssign = bakAssign;
    if (bakForum === undefined) {
      try { delete window.__bottleForum; } catch (e) { window.__bottleForum = undefined; }
    } else {
      window.__bottleForum = bakForum;
    }
  }
  ok('F1 window.open 已还原', window.open === bakOpen);
  ok('F2 forumAssign 已还原', window.forumAssign === bakAssign);
  ok('F3 __bottleForum 已还原', window.__bottleForum === bakForum, String(window.__bottleForum));

  return JSON.stringify(R);
})();
