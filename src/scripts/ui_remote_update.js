// @layer: L1
/* ============================================================
 * 01eW · 远程检查更新 + 远程更新公告（2026-12-20）
 * 职责：读取静态 update.json（GitHub Pages / jsDelivr 兜底），比较日期版本号，
 *       原生 App 自动弹更新框 / 网页版仅手动检查；远程公告支持已读记录与 XSS 转义。
 * 依赖：TFStorage / escapeHtml / showModal / closeModal / showToast（均为 L1）
 * 函数索引（TOC）：remoteNormalizeHello/remoteHelloPayload/remoteCurrentInfo/remoteSetVersionText/remoteApplyVersionLabels/remoteFetchOne/remoteValidManifest/remoteFetchManifest/tryNext/remoteReadManifestCache/remoteParseVersion/remoteCompareVersion（+26 更多）
 * ============================================================ */

/* 网页端兜底版本号（日期制：年.月.日.序号）；原生 App 以 hello 返回的 appVersion 为准 */
const APP_RELEASE_VERSION = '2026.12.24.3';
const REMOTE_MANIFEST_WEB_URL = 'update.json';
const REMOTE_MANIFEST_PAGES_URL = 'https://pingzmtx.github.io/bottle-pomodoro/update.json';
const REMOTE_MANIFEST_CDN_URL = 'https://cdn.jsdelivr.net/gh/pingzmtx/bottle-pomodoro@main/update.json';
const REMOTE_MANIFEST_CACHE_KEY = 'tomato_remote_manifest_v1';
const REMOTE_ANN_SEEN_KEY = 'tomato_remote_seen_v1';
const REMOTE_LAST_CHECK_KEY = 'tomato_remote_lastcheck_v1';
const REMOTE_SKIP_KEY = 'tomato_remote_skip_v1';

var _remoteCurrentInfoCache = null;
var _remoteCurrentInfoPromise = null;
var _remoteActiveUpdate = null;
var _remotePendingNotices = null;
var _remoteNoticeIds = null;

/* ===== 当前版本 / 版本显示 ===== */

/* 规范化 hello 回包：{appVersion, versionCode} → {versionName, versionCode} */
function remoteNormalizeHello(info) {
  var verName = APP_RELEASE_VERSION;
  var code = null;
  if (info && typeof info === 'object') {
    if (typeof info.appVersion === 'string' && info.appVersion.trim()) verName = info.appVersion.trim();
    if (info.versionCode != null && isFinite(Number(info.versionCode))) code = Number(info.versionCode);
  }
  return { versionCode: code, versionName: verName };
}

/* 调原生 hello 拿版本信息（自带 5s 超时，不抛 / 不 reject） */
function remoteHelloPayload() {
  return new Promise(function (resolve) {
    try {
      var br = window.__bottleBridge;
      if (!br || typeof br.call !== 'function') {
        resolve(null);
        return;
      }
      var done = false;
      var timer = null;
      var fin = function (v) {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        resolve(v);
      };
      timer = setTimeout(function () {
        fin(null);
      }, 5000);
      var p;
      try {
        p = br.call('hello', {});
      } catch (e) {
        if (window.__silent) window.__silent(e, 'remote:hello');
        fin(null);
        return;
      }
      if (!p || typeof p.then !== 'function') {
        fin(p && typeof p === 'object' ? p : null);
        return;
      }
      p.then(
        function (r) {
          fin(r && typeof r === 'object' ? r : null);
        },
        function () {
          fin(null);
        }
      );
    } catch (e2) {
      if (window.__silent) window.__silent(e2, 'remote:hello');
      resolve(null);
    }
  });
}

/* 当前版本信息（缓存结果）。原生走 hello；浏览器用 APP_RELEASE_VERSION 兜底 */
function remoteCurrentInfo() {
  if (_remoteCurrentInfoCache) return Promise.resolve(_remoteCurrentInfoCache);
  if (_remoteCurrentInfoPromise) return _remoteCurrentInfoPromise;
  var fallback = { versionCode: null, versionName: APP_RELEASE_VERSION };
  if (window.__bottleNative !== true) {
    _remoteCurrentInfoCache = fallback;
    return Promise.resolve(fallback);
  }
  _remoteCurrentInfoPromise = remoteHelloPayload().then(function (info) {
    var out = info ? remoteNormalizeHello(info) : fallback;
    _remoteCurrentInfoCache = out;
    return out;
  });
  return _remoteCurrentInfoPromise;
}

/* 把版本号写到设置页两处：#aboutVersion（更多组）与 #buildVer（页脚） */
function remoteSetVersionText(v) {
  var s = String(v || APP_RELEASE_VERSION);
  var a = document.getElementById('aboutVersion');
  if (a) a.textContent = s;
  var b = document.getElementById('buildVer');
  if (b) b.textContent = s;
}

/* 版本显示入口：DOMContentLoaded / load / hello resolve 后各执行一次，确保覆盖 engine_init 写入的 hash 构建版本 */
function remoteApplyVersionLabels() {
  if (_remoteCurrentInfoCache && _remoteCurrentInfoCache.versionName) {
    remoteSetVersionText(_remoteCurrentInfoCache.versionName);
  } else {
    remoteSetVersionText(APP_RELEASE_VERSION);
  }
  remoteCurrentInfo().then(function (info) {
    remoteSetVersionText(info && info.versionName ? info.versionName : APP_RELEASE_VERSION);
  });
}

/* ===== 清单拉取与缓存 ===== */

/* 单 URL 拉取（fetch + 8s 超时；不支持 AbortController 时不传 signal） */
function remoteFetchOne(url) {
  return new Promise(function (resolve) {
    if (typeof fetch !== 'function') {
      resolve(null);
      return;
    }
    var done = false;
    var timer = null;
    var ctrl = null;
    var fin = function (v) {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      resolve(v);
    };
    var opts = { cache: 'no-store' };
    try {
      if (typeof AbortController === 'function') {
        ctrl = new AbortController();
        opts.signal = ctrl.signal;
      }
    } catch (e) {
      if (window.__silent) window.__silent(e, 'remote:abortctrl');
    }
    timer = setTimeout(function () {
      try {
        if (ctrl) ctrl.abort();
      } catch (eAbort) {
        if (window.__silent) window.__silent(eAbort, 'remote:abort');
      }
      fin(null);
    }, 8000);
    var req;
    try {
      req = fetch(url, opts);
    } catch (e2) {
      if (window.__silent) window.__silent(e2, 'remote:fetch');
      fin(null);
      return;
    }
    Promise.resolve(req).then(
      function (res) {
        if (!res || !res.ok) {
          fin(null);
          return;
        }
        var jsonP;
        try {
          jsonP = res.json();
        } catch (e3) {
          if (window.__silent) window.__silent(e3, 'remote:json');
          fin(null);
          return;
        }
        Promise.resolve(jsonP).then(
          function (data) {
            fin(remoteValidManifest(data) ? data : null);
          },
          function (e4) {
            if (window.__silent) window.__silent(e4, 'remote:json');
            fin(null);
          }
        );
      },
      function (e5) {
        if (window.__silent) window.__silent(e5, 'remote:fetch');
        fin(null);
      }
    );
  });
}

/* 清单合法性：versionCode 数值，或 versionName 非空字符串，二者其一即可 */
function remoteValidManifest(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  var okCode = typeof data.versionCode === 'number' && isFinite(data.versionCode);
  var okName = typeof data.versionName === 'string' && data.versionName.trim().length > 0;
  return okCode || okName;
}

/* 依次尝试候选 URL 拉清单；成功后写入 TFStorage 缓存；全部失败返回 null */
function remoteFetchManifest(force) {
  var urls =
    window.__bottleNative === true
      ? [REMOTE_MANIFEST_PAGES_URL, REMOTE_MANIFEST_CDN_URL]
      : [REMOTE_MANIFEST_WEB_URL, REMOTE_MANIFEST_PAGES_URL, REMOTE_MANIFEST_CDN_URL];
  var idx = 0;
  function tryNext() {
    if (idx >= urls.length) return Promise.resolve(null);
    var base = urls[idx++];
    var url = base;
    if (force) url += (base.indexOf('?') >= 0 ? '&' : '?') + 't=' + Date.now();
    return remoteFetchOne(url).then(function (data) {
      if (data) return data;
      return tryNext();
    });
  }
  try {
    return tryNext().then(function (data) {
      if (data) {
        try {
          TFStorage.write(REMOTE_MANIFEST_CACHE_KEY, JSON.stringify({ data: data, ts: Date.now() }));
        } catch (e) {
          if (window.__silent) window.__silent(e, 'remote:cache');
        }
      }
      return data;
    });
  } catch (e2) {
    if (window.__silent) window.__silent(e2, 'remote:fetch');
    return Promise.resolve(null);
  }
}

/* 读取清单缓存（损坏 / 过期结构一律容错返回 null） */
function remoteReadManifestCache() {
  try {
    var raw = TFStorage.read(REMOTE_MANIFEST_CACHE_KEY);
    if (!raw) return null;
    var obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object') return null;
    var data = obj.data !== undefined ? obj.data : obj;
    if (!remoteValidManifest(data)) return null;
    return { data: data, ts: Number(obj.ts) || 0 };
  } catch (e) {
    if (window.__silent) window.__silent(e, 'remote:cache');
    return null;
  }
}

/* ===== 版本比较 ===== */

function remoteParseVersion(v) {
  var parts = String(v == null ? '' : v).split(/[^0-9]+/);
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    if (parts[i] !== '') out.push(Number(parts[i]) || 0);
  }
  return out;
}

/* a > b 返回 1，a < b 返回 -1，相等返回 0（按 . 分段数值比较） */
function remoteCompareVersion(a, b) {
  var pa = remoteParseVersion(a);
  var pb = remoteParseVersion(b);
  var n = Math.max(pa.length, pb.length);
  for (var i = 0; i < n; i++) {
    var x = pa[i] || 0;
    var y = pb[i] || 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

/* 判断 manifest 是否比 current 新：原生优先比 versionCode，否则按版本号数字段比较 */
function remoteIsNewer(manifest, current) {
  if (!manifest) return false;
  var cur = current || {};
  if (
    window.__bottleNative === true &&
    manifest.versionCode != null &&
    cur.versionCode != null &&
    isFinite(Number(manifest.versionCode)) &&
    isFinite(Number(cur.versionCode))
  ) {
    return Number(manifest.versionCode) > Number(cur.versionCode);
  }
  if (!manifest.versionName || !cur.versionName) return false;
  return remoteCompareVersion(manifest.versionName, cur.versionName) > 0;
}

/* ===== 外部链接打开 ===== */

/* 仅允许 https；原生走 location.href（WebView shouldOverrideUrlLoading 转系统浏览器），
   浏览器 window.open 新窗并切断 opener，被拦截则退回当前页跳转 */
function remoteOpenExternal(url) {
  try {
    var u = String(url == null ? '' : url).trim();
    if (!/^https:\/\//i.test(u)) {
      if (typeof showToast === 'function') showToast('⚠️ 链接地址无效');
      return;
    }
    if (window.__bottleNative === true) {
      window.location.href = u;
      return;
    }
    var win = null;
    try {
      win = window.open(u, '_blank');
    } catch (e) {
      if (window.__silent) window.__silent(e, 'remote:open');
      win = null;
    }
    if (win) {
      try {
        win.opener = null;
      } catch (e2) {
        if (window.__silent) window.__silent(e2, 'remote:open');
      }
    } else {
      window.location.href = u;
    }
  } catch (e3) {
    if (window.__silent) window.__silent(e3, 'remote:open');
  }
}

/* ===== 已读公告 / 跳过版本 / 检查时间（统一走 TFStorage） ===== */

function remoteSeenIds() {
  try {
    var raw = TFStorage.read(REMOTE_ANN_SEEN_KEY);
    if (!raw) return [];
    var arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] != null && String(arr[i]) !== '') out.push(String(arr[i]));
    }
    return out.slice(-100);
  } catch (e) {
    if (window.__silent) window.__silent(e, 'remote:seen');
    return [];
  }
}

function remoteMarkSeen(ids) {
  try {
    var cur = remoteSeenIds();
    var set = {};
    for (var i = 0; i < cur.length; i++) set[cur[i]] = true;
    var add = Array.isArray(ids) ? ids : [];
    for (var j = 0; j < add.length; j++) {
      if (add[j] != null && String(add[j]) !== '') set[String(add[j])] = true;
    }
    var arr = Object.keys(set);
    if (arr.length > 100) arr = arr.slice(arr.length - 100);
    TFStorage.write(REMOTE_ANN_SEEN_KEY, JSON.stringify(arr));
  } catch (e) {
    if (window.__silent) window.__silent(e, 'remote:seen');
  }
}

function remoteSkipKeyOf(manifest) {
  if (!manifest) return '';
  if (manifest.versionCode != null && isFinite(Number(manifest.versionCode))) {
    return 'c' + String(Number(manifest.versionCode));
  }
  return 'n' + String(manifest.versionName || '');
}

function remoteIsSkipped(manifest) {
  var key = remoteSkipKeyOf(manifest);
  if (!key) return false;
  try {
    return String(TFStorage.read(REMOTE_SKIP_KEY) || '') === key;
  } catch (e) {
    if (window.__silent) window.__silent(e, 'remote:skip');
    return false;
  }
}

function remoteSetSkipped(manifest) {
  var key = remoteSkipKeyOf(manifest);
  if (!key) return;
  try {
    TFStorage.write(REMOTE_SKIP_KEY, key);
  } catch (e) {
    if (window.__silent) window.__silent(e, 'remote:skip');
  }
}

function remoteLastCheckTs() {
  try {
    return Number(TFStorage.read(REMOTE_LAST_CHECK_KEY)) || 0;
  } catch (e) {
    if (window.__silent) window.__silent(e, 'remote:lastcheck');
    return 0;
  }
}

function remoteSetLastCheck(ts) {
  try {
    TFStorage.write(REMOTE_LAST_CHECK_KEY, String(Number(ts) || Date.now()));
  } catch (e) {
    if (window.__silent) window.__silent(e, 'remote:lastcheck');
  }
}

/* ===== 公告 ===== */

/* 过滤 active 且 id/title/content 完整，按 date 倒序 */
function remoteActiveAnnouncements(manifest) {
  if (!manifest || !Array.isArray(manifest.announcements)) return [];
  var list = manifest.announcements.filter(function (a) {
    if (!a || typeof a !== 'object' || a.active === false) return false;
    if (a.id == null || String(a.id).trim() === '') return false;
    if (String(a.title || '').trim() === '' || String(a.content || '').trim() === '') return false;
    return true;
  });
  list.sort(function (a, b) {
    return String(b.date || '').localeCompare(String(a.date || ''));
  });
  return list;
}

/* 公告内容格式化：先转义防 XSS，再处理换行与 **加粗** */
function remoteFormatNotice(text) {
  var s = escapeHtml(String(text == null ? '' : text));
  return s.replace(/\n/g, '<br>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
}

/* 更新框关闭后，若排队的未读公告还在则继续弹（只弹最新一条） */
function remoteFlushPendingNotices() {
  var pending = _remotePendingNotices;
  _remotePendingNotices = null;
  if (pending && pending.length) remoteShowNoticeModal([pending[0]]);
}

/* ===== 更新弹窗（动态创建/复用 #remoteUpdateModal） ===== */

function remoteEnsureUpdateModal() {
  var el = document.getElementById('remoteUpdateModal');
  if (el) return el;
  el = document.createElement('div');
  el.className = 'modal-overlay';
  el.id = 'remoteUpdateModal';
  el.innerHTML =
    '<div class="modal remote-update-modal">' +
    '<h3>🎉 发现新版本</h3>' +
    '<div class="remote-update-body"></div>' +
    '<div class="modal-buttons remote-modal-btns">' +
    '<button type="button" class="modal-btn secondary" data-remote-role="update-later">稍后</button>' +
    '<button type="button" class="modal-btn primary" data-remote-role="update-now">立即更新</button>' +
    '</div>' +
    '</div>';
  (document.body || document.documentElement).appendChild(el);
  el.addEventListener('click', function (ev) {
    if (ev.target === el) remoteUpdateLater();
  });
  var later = el.querySelector('[data-remote-role="update-later"]');
  var now = el.querySelector('[data-remote-role="update-now"]');
  if (later) later.addEventListener('click', remoteUpdateLater);
  if (now) now.addEventListener('click', remoteUpdateNow);
  return el;
}

function remoteShowUpdateModal(manifest, pendingNotices) {
  if (!manifest) return;
  var el = remoteEnsureUpdateModal();
  _remoteActiveUpdate = manifest;
  _remotePendingNotices = Array.isArray(pendingNotices) && pendingNotices.length ? pendingNotices : null;
  var curName = (_remoteCurrentInfoCache && _remoteCurrentInfoCache.versionName) || APP_RELEASE_VERSION;
  var body = el.querySelector('.remote-update-body');
  if (body) {
    var verTxt = manifest.versionName
      ? 'v' + manifest.versionName
      : '#' + (manifest.versionCode != null ? manifest.versionCode : '');
    var html =
      '<div class="remote-update-line">新版本 <b>' +
      escapeHtml(verTxt) +
      '</b> · 当前版本 ' +
      escapeHtml(curName) +
      '</div>';
    if (manifest.publishedAt) {
      html += '<div class="remote-update-line">发布时间：' + escapeHtml(String(manifest.publishedAt)) + '</div>';
    }
    var cl = Array.isArray(manifest.changelog) ? manifest.changelog : [];
    if (cl.length) {
      html += '<div class="remote-update-sub">更新内容</div><ul class="remote-update-list">';
      for (var i = 0; i < cl.length; i++) {
        html += '<li>' + escapeHtml(String(cl[i])) + '</li>';
      }
      html += '</ul>';
    }
    body.innerHTML = html;
  }
  if (typeof showModal === 'function') showModal('remoteUpdateModal');
}

function remoteCloseUpdateModal() {
  var m = document.getElementById('remoteUpdateModal');
  if (m && typeof closeModal === 'function') closeModal('remoteUpdateModal');
}

function remoteUpdateLater() {
  var manifest = _remoteActiveUpdate;
  if (manifest) remoteSetSkipped(manifest);
  _remoteActiveUpdate = null;
  remoteCloseUpdateModal();
  remoteFlushPendingNotices();
}

function remoteUpdateNow() {
  var manifest = _remoteActiveUpdate;
  if (manifest) remoteSetSkipped(manifest);
  _remoteActiveUpdate = null;
  remoteCloseUpdateModal();
  if (manifest) remoteOpenExternal(manifest.apkUrl || manifest.releaseUrl);
  remoteFlushPendingNotices();
}

/* ===== 公告弹窗（动态创建/复用 #remoteNoticeModal） ===== */

function remoteEnsureNoticeModal() {
  var el = document.getElementById('remoteNoticeModal');
  if (el) return el;
  el = document.createElement('div');
  el.className = 'modal-overlay';
  el.id = 'remoteNoticeModal';
  el.innerHTML =
    '<div class="modal remote-notice-modal">' +
    '<h3>📢 更新公告</h3>' +
    '<div class="remote-notice-list"></div>' +
    '<div class="modal-buttons remote-modal-btns">' +
    '<button type="button" class="modal-btn primary" data-remote-role="notice-ok">知道了</button>' +
    '</div>' +
    '</div>';
  (document.body || document.documentElement).appendChild(el);
  el.addEventListener('click', function (ev) {
    if (ev.target === el) remoteCloseNoticeModal();
  });
  var ok = el.querySelector('[data-remote-role="notice-ok"]');
  if (ok) ok.addEventListener('click', remoteCloseNoticeModal);
  return el;
}

function remoteShowNoticeModal(list) {
  var items = Array.isArray(list)
    ? list.filter(function (x) {
        return x && typeof x === 'object';
      })
    : [];
  if (!items.length) return;
  var el = remoteEnsureNoticeModal();
  _remoteNoticeIds = items.map(function (x) {
    return String(x.id);
  });
  var box = el.querySelector('.remote-notice-list');
  if (box) {
    var html = '';
    for (var i = 0; i < items.length; i++) {
      var a = items[i];
      var link = typeof a.link === 'string' && /^https:\/\//i.test(a.link.trim()) ? a.link.trim() : '';
      html +=
        '<div class="remote-notice-item">' +
        '<div class="remote-notice-title">' +
        escapeHtml(String(a.title || '')) +
        '</div>' +
        '<div class="remote-notice-date">' +
        escapeHtml(String(a.date || '')) +
        '</div>' +
        '<div class="remote-notice-content">' +
        remoteFormatNotice(a.content) +
        '</div>';
      if (link) {
        html +=
          '<button type="button" class="modal-btn secondary remote-notice-link" data-href="' +
          escapeHtml(link) +
          '">' +
          escapeHtml(String(a.linkText || '查看详情')) +
          '</button>';
      }
      html += '</div>';
    }
    box.innerHTML = html;
    var links = box.querySelectorAll('[data-href]');
    for (var j = 0; j < links.length; j++) {
      links[j].addEventListener('click', function () {
        var href = this.getAttribute('data-href') || '';
        if (_remoteNoticeIds && _remoteNoticeIds.length) remoteMarkSeen(_remoteNoticeIds);
        remoteOpenExternal(href);
      });
    }
  }
  if (typeof showModal === 'function') showModal('remoteNoticeModal');
}

function remoteCloseNoticeModal() {
  var m = document.getElementById('remoteNoticeModal');
  if (m && typeof closeModal === 'function') closeModal('remoteNoticeModal');
  var ids = _remoteNoticeIds;
  _remoteNoticeIds = null;
  if (ids && ids.length) remoteMarkSeen(ids);
}

/* ===== 自动检查 ===== */

/* 当前是否适合弹窗：不在后台、没有别的弹层、未在沉浸专注中 */
function remoteAutoCheckEligible() {
  try {
    if (document.hidden) return false;
    if (document.querySelector('.modal-overlay.show')) return false;
    var im = document.getElementById('immersionMode');
    if (im && im.classList.contains('show')) return false;
    var jy = document.getElementById('jyAnn');
    if (jy && jy.classList.contains('jy-open')) return false;
    if (typeof timerState !== 'undefined' && timerState && timerState.mode === 'focus' && timerState.running)
      return false;
  } catch (e) {
    if (window.__silent) window.__silent(e, 'remote:autoEligible');
  }
  return true;
}

/* 自动检查主流程：拉清单 → 判定新版（未跳过）→ 先更新框，关闭后弹未读公告；无新版只弹未读公告 */
function remoteAutoCheckRun() {
  return remoteFetchManifest(false).then(
    function (manifest) {
      remoteSetLastCheck(Date.now());
      if (!manifest) return;
      return remoteCurrentInfo().then(function (cur) {
        var active = remoteActiveAnnouncements(manifest);
        var seen = {};
        remoteSeenIds().forEach(function (id) {
          seen[id] = true;
        });
        var unread = active.filter(function (a) {
          return !seen[String(a.id)];
        });
        var pending = unread.length ? [unread[0]] : null;
        var newer = remoteIsNewer(manifest, cur);
        var shouldShowUpdate = newer && !remoteIsSkipped(manifest);
        if (shouldShowUpdate) {
          remoteShowUpdateModal(manifest, pending);
        } else if (pending) {
          remoteShowNoticeModal(pending);
        }
      });
    },
    function () {
      remoteSetLastCheck(Date.now());
    }
  );
}

/* 启动后自动检查：延迟 3.5s；界面被占用时每 5s 重试（最多 15 次）；6 小时内不重复联网 */
function remoteAutoCheck(attempt) {
  var n = Number(attempt) || 0;
  if (!remoteAutoCheckEligible()) {
    if (n < 15) {
      setTimeout(function () {
        remoteAutoCheck(n + 1);
      }, 5000);
    }
    return;
  }
  var last = remoteLastCheckTs();
  if (last && Date.now() - last < 6 * 60 * 60 * 1000) return;
  remoteAutoCheckRun();
}

/* ===== 设置页入口（data-act） ===== */

/* 手动检查更新：force 拉取；失败 / 无新版 toast；有新版弹更新框（不记 skip） */
function remoteCheckUpdate() {
  return remoteFetchManifest(true).then(function (manifest) {
    if (!manifest) {
      if (typeof showToast === 'function') showToast('⚠️ 检查更新失败，请检查网络后重试');
      return;
    }
    return remoteCurrentInfo().then(function (cur) {
      if (!remoteIsNewer(manifest, cur)) {
        if (typeof showToast === 'function')
          showToast('✅ 已是最新版本 ' + (cur && cur.versionName ? cur.versionName : APP_RELEASE_VERSION));
        return;
      }
      if (window.__bottleNative === true) {
        remoteShowUpdateModal(manifest, null);
      } else {
        if (typeof showToast === 'function')
          showToast('🎉 发现新版本 ' + (manifest.versionName || '#' + manifest.versionCode));
        remoteOpenExternal(manifest.releaseUrl || manifest.apkUrl);
      }
    });
  });
}

/* 手动查看更新公告：force 拉取，失败回退缓存；展示全部 active 公告 */
function remoteOpenNotices() {
  return remoteFetchManifest(true).then(function (manifest) {
    var usedCache = false;
    if (!manifest) {
      var cached = remoteReadManifestCache();
      if (cached && cached.data) {
        manifest = cached.data;
        usedCache = true;
      }
    }
    if (!manifest) {
      if (typeof showToast === 'function') showToast('📭 暂无更新公告');
      return;
    }
    var list = remoteActiveAnnouncements(manifest);
    if (!list.length) {
      if (typeof showToast === 'function') showToast('📭 暂无更新公告');
      return;
    }
    if (usedCache && typeof showToast === 'function') showToast('⚠️ 网络失败，已显示缓存的公告');
    remoteShowNoticeModal(list);
  });
}

/* ===== 启动绑定 ===== */

function remoteBoot() {
  if (window.__remoteBooted) return;
  window.__remoteBooted = true;
  remoteApplyVersionLabels();
  setTimeout(function () {
    remoteAutoCheck(0);
  }, 3500);
}

(function () {
  try {
    document.addEventListener('DOMContentLoaded', remoteApplyVersionLabels);
  } catch (e) {
    if (window.__silent) window.__silent(e, 'remote:boot');
  }
  try {
    window.addEventListener('load', remoteApplyVersionLabels);
  } catch (e2) {
    if (window.__silent) window.__silent(e2, 'remote:boot');
  }
  try {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', remoteBoot);
    else remoteBoot();
  } catch (e3) {
    if (window.__silent) window.__silent(e3, 'remote:boot');
  }
})();
