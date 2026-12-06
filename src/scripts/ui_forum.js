// @layer: L1
/* ============================================================
 * 0.8.7 · 交流论坛入口（用户自建的小论坛 pzmtx.miniban.cn）
 * 函数索引（TOC）：openForum/forumAssign
 *
 * 两个入口共用这一个函数：
 *   · 右上角「🎛 快捷功能」里的「💬 交流论坛」；
 *   · 设置页「🧩 更多」组的第一行「交流论坛」（在小眠上面）。
 * 模板里都只写 `data-act="openForum"`，**不写 URL** —— 地址只在这个文件里出现一次
 * （FORUM_URL）。两头各抄一份的下场是「改域名那天漏了一处，点了打开旧站」。
 *
 * ── 两条落地路径，同一份网页产物 ────────────────────────────────
 *
 *   应用端 = 原生内嵌页：shim 装的 `window.__bottleForum.open()`
 *            → 桥命令 `forum.open` → 原生 `ForumPage`（自己一层 WebView）。
 *            返回键先被那一层吃掉（页面内回退 → 收起论坛），不是退出 App。
 *   浏览器 = 新标签页：没有原生那一层，也没有桥。
 *
 * 所以这里只做「有桥走桥、没桥开新页」，**不判环境**：判环境的写法（UA/包名/自定义协议）
 * 只要有一处猜错，表现就是「网页版预览时点了没反应」，而这种 bug 只有用户碰得到。
 *
 * ── 为什么单独成文件 ────────────────────────────────────────────
 *
 * ui_misc.js 是存量 2500+ 行的棘轮文件（只准减不准长），而这个功能只有两个函数，
 * 塞进去既不能让它变短，也让「论坛地址唯一真源」这件事被埋进长文件里。
 *
 * ── 一条边界 ────────────────────────────────────────────────────
 *
 * 绝不改论坛页面：这一层不往里面注入任何脚本、不读它的 Cookie 与表单内容。
 * 那是别人的站点，我们只负责把它显示出来。
 * ============================================================ */

/* 论坛地址的**唯一真源**。
 *
 * 只能 http：该站没有可用证书（https 证书与域名不匹配），静态资源又走
 * `//static.miniban.cn`（跟随协议 → 也是 http）。这也是
 * `res/xml/network_security_config.xml` 里只给这两个域开明文的原因。 */
var FORUM_URL = 'http://pzmtx.miniban.cn/';

/**
 * 打开交流论坛。两个入口（快捷面板 / 设置页）的唯一落点。
 *
 * 三条路的顺序不要调换：
 *   ① 有原生桥 → 交给原生（应用内打开：返回键、悬浮返回键、进度条都是原生的）；
 *   ② 没桥（浏览器 / 网页版）→ 新标签页；
 *   ③ 新标签被拦（`window.open` 返回 null）→ 本页直接跳。
 * ③ 不是多余的：WebView 与部分弹窗拦截器会让 `window.open` 返回 null，
 * 少了这一条就表现成「点了没反应」。
 *
 * ── P0（2026-12 QA 实测）：features 里**不许**写 noopener ────────────
 *
 * 旧写法是 `window.open(FORUM_URL, '_blank', 'noopener')`，然后 `if (!win)` 判降级。
 * Chromium 实测：**跨域 + features 含 noopener 时 `window.open` 恒返回 null**，
 * 而新标签其实已经开出来了。于是这个返回值不再代表"有没有被拦截"，每次都误判成
 * "被拦了" → 走 ③ `forumAssign(FORUM_URL)` → `location.href = 论坛`，
 * 把正在跑的番茄钟页面**顶走**（实测 pages 1→2，当前标签 URL 变成 pzmtx.miniban.cn）。
 * 用户点一次论坛就丢一次当前页面，这是 P0。
 *
 * 所以：features 一栏整个不传，用**拿到窗口后手动断 opener**（`win.opener = null`）
 * 拿到等价的安全效果 —— 论坛页拿不到 `window.opener` 去反向操纵我们这一页。
 * `window.open` 的返回值这才重新等于"有没有真的开出来"，③ 的判据才成立。
 *
 * 跨域时个别壳（老 WebView / 某些定制内核）对 `win.opener` 赋值会抛，属正常：
 * 抛了也只是没断成，而没断成不影响"新标签已开出来"这个事实，所以吞掉、继续。
 */
function openForum() {
  if (window.__bottleForum && typeof window.__bottleForum.open === 'function') {
    window.__bottleForum.open();
    return;
  }
  var win = null;
  try {
    // ★ 第三个参数刻意不写（尤其不能写 'noopener'）：见上面 P0 说明。
    win = window.open(FORUM_URL, '_blank');
  } catch (e) {
    if (window.__silent) window.__silent(e, 'ui_forum:open');
    win = null;
  }
  if (win) {
    // 替代 features 里的 noopener：主动把反向引用断掉。跨域时可能抛，忽略。
    try {
      win.opener = null;
    } catch (e) {
      if (window.__silent) window.__silent(e, 'ui_forum:sever');
    }
    return;
  }
  // 只有真的没开出来（被拦 / 抛异常）才降级成本页跳。
  forumAssign(FORUM_URL);
}

/**
 * 整页跳的**唯一落点**（降级路径专用）。
 *
 * 为什么抽成函数：真的执行 `location.href = ...` 会把正在跑它的页面一起跳走，
 * 用例里后续断言连页面都没了（C142 用桩替掉这个函数来验证降级路径，**不真的跳**）。
 * 生产环境里没有第二套跳转逻辑 —— 这里就是那唯一一处赋值。
 */
function forumAssign(url) {
  try {
    window.location.href = url;
  } catch (e) {
    // 极少数壳会把 location 冻住；宁可"点了没反应"，也不要抛异常毁掉整个委托链。
    if (window.__silent) window.__silent(e, 'ui_forum:assign');
  }
}
