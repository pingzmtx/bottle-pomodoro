// @layer: L1
/* ===== 耦合契约（只读注释，不改运行逻辑）=====
 * 白噪音 + 我的歌单层：内置白噪音曲目表与播放控制、我的歌单（网易云直链）增删/批量导入/上一首下一首/音量
 * 全部为**顶层 function 声明 + 该域私有常量/状态**，跨 script 全局可见；本文件必须排在 engine_ui.js
 * **之后、紧邻**加载（见 src/manifest.json 的槽 1 files）。
 * 依赖方向：本文件 → 01e / 00_pure_core / 01b（前向，安全）。本域**全部私有状态都在本文件内**
 *   （静态核对：01e 剩余部分与其它 39 个文件对它们的引用数均为 0）。
 *   反向不成立：01e **不**依赖本文件的任何东西。
 * 回退方式：把本文件内容按 TOC 顺序粘回 engine_ui.js 原位置，并删掉 manifest 里本文件那一行。 */
/* ==================== 模块: 04eL-ui-audio.js | 职责: 内置白噪音曲目表与播放控制、我的歌单（网易云直链）增删/批量导入/上一首下一首/音量 | 分组: ui ==================== */

/* ============================================================
 * 【模块说明】本文件说明供「番茄钟合成器」识别展示，改功能时请同步更新
 * 文件名：04eL-ui-audio.js（源文件 ui_audio.js）
 * 分组：ui
 * 职责：内置白噪音曲目表与播放控制、我的歌单（网易云直链）增删/批量导入/上一首下一首/音量 ｜症状：白噪音放不了 · 歌单导入失败 · 音量不动
 * 函数索引（TOC）：getNoiseAudio/initNoiseAudio/playNoise/stopNoise/toggleNoise/nextNoise/prevNoise/setNoiseVolume/updateNoiseUI/switchNoiseTab/myplGetAudio/myplLoad（+16 更多）
 * ============================================================ */

/* 使用网易云官方外链接口 music.163.com/song/media/outer/url?id=xxx.mp3 直接播放真实录音，
   自建上一首/下一首；单曲失效（下架/版权限制）时自动跳下一首，不会卡死。 */
let _noiseAudio = null,
  _noiseIdx = 0,
  _noisePlaying = false,
  _noiseVol = 0.4,
  _noiseSkipGuard = 0,
  _noiseLoading = false,
  _noiseResetting = false,
  _noiseInited = false;
/* 曲目列表（均实测可播的真实录音，含自然声与助眠轻音乐）：
   若某首失效（播放器自动跳过），把对应 id 换成其他网易云歌曲 id 即可 */
const BUILTIN_TRACKS = [
  { id: 1409940952, name: '雨声 Rain Rec', icon: '🌧️' },
  { id: 1871223092, name: '夜雨滴 Night Droplets', icon: '🌙' },
  { id: 1881052792, name: '暴风雨街道 Stormy', icon: '⛈️' },
  { id: 1355263448, name: '海浪 Soothing Waves', icon: '🌊' },
  { id: 1913501456, name: '海滩 The Beach', icon: '🏖️' },
  { id: 1463841411, name: '咖啡店·纽约 Coffee', icon: '☕' },
  { id: 1463841412, name: '街景·布鲁塞尔 Brussels', icon: '🛣️' },
  { id: 1816501009, name: '星星伴你（催眠曲）', icon: '✨' },
  { id: 1500796783, name: '遥不可及（催眠曲）', icon: '🌌' },
  { id: 1483503842, name: '晚安月亮（催眠曲）', icon: '🌕' },
  { id: 1855497161, name: '树林雨声+雷声 Rainstorm', icon: '🌧️' },
  { id: 1842353138, name: '壁炉篝火 Fireplace', icon: '🔥' },
  { id: 1858413645, name: '山林雷雨 Forest Storm', icon: '⚡' },
  { id: 2110024517, name: '森林雨滴 Forest Rain', icon: '🌲' },
  { id: 1918022756, name: '鸟鸣 Bird Song', icon: '🐦' }
  /* 0.6.2：删掉 1903108309 / 1907424363 / 1908899777 —— 实测这三首已返回 404（107KB 错误页），
     其余 15 首 HTTP 200 且为 1~7MB 真实音频。不是全部音源挂了，是 CSP 拦了 http 跳转。 */
];
function getNoiseAudio() {
  if (!_noiseAudio) _noiseAudio = document.getElementById('noiseAudio');
  return _noiseAudio;
}
function initNoiseAudio() {
  if (_noiseInited) return;
  _noiseInited = true;
  const a = getNoiseAudio();
  if (!a) return;
  /* 单曲失效自动跳下一首（连续跳过次数封顶，避免死循环）。
     ⚠️ 跳过计数**只能**在这里累加、只能被"真的播出声"（play 事件）或用户手动切歌清零。
     0.5.1 之前 playNoise() 里无条件 `_noiseSkipGuard = 0`，错误回调里再调 playNoise
     就把计数清了 → 封顶永远到不了 → 一次网络故障会无限跳歌，界面上就是曲名疯狂闪。
     现在把"这是错误触发的跳转"作为参数传进去，那条路径不清零。 */
  a.addEventListener('error', function () {
    /* 主动换曲时（pause + 改 src）会先收到一次 abort 型 error —— 那不是「这首失效」，
       不能拿它去触发自动跳歌，否则连点「下一首」会一路连跳十几首。 */
    if (_noiseResetting) return;
    _noiseSkipGuard = (_noiseSkipGuard || 0) + 1;
    if (_noiseSkipGuard < BUILTIN_TRACKS.length) {
      playNoise(_noiseIdx + 1, true);
    } else {
      _noiseSkipGuard = 0;
      _noisePlaying = false;
      updateNoiseUI();
      showToast('⚠️ 该曲目已失效，切到「我的歌单」tab 可添加其他歌曲');
    }
  });
  a.addEventListener('play', function () {
    _noiseSkipGuard = 0; /* 真的播出声了才算这首成功 */
    _noisePlaying = true;
    updateNoiseUI();
  });
  a.addEventListener('pause', function () {
    _noisePlaying = false;
    _noiseLoading = false;
    updateNoiseUI();
  });
  /* 0.6.17：把「正在下载/缓冲」显式暴露到按钮上（⏳）。
     以前点一下播放没有任何反馈，用户以为没反应就连点几下 ——
     每点一次都可能触发一次 src 重设，看起来就是「好几个同时在下载、越下越慢」。 */
  a.addEventListener('loadstart', function () { _noiseLoading = true; updateNoiseUI(); });
  a.addEventListener('waiting', function () { _noiseLoading = true; updateNoiseUI(); });
  a.addEventListener('playing', function () { _noiseLoading = false; updateNoiseUI(); });
  a.addEventListener('canplay', function () { _noiseLoading = false; updateNoiseUI(); });
  a.addEventListener('ended', function () {
    nextNoise();
  });
}
function playNoise(idx, fromError) {
  if (idx !== null && idx !== undefined) {
    _noiseIdx = ((idx % BUILTIN_TRACKS.length) + BUILTIN_TRACKS.length) % BUILTIN_TRACKS.length;
  }
  initNoiseAudio();
  const a = getNoiseAudio();
  if (!a) return;
  /* 用户主动切歌（点 ▶ / 上一首 / 下一首）才算"重新开始"，错误触发的连锁跳转不清零 */
  if (!fromError) _noiseSkipGuard = 0;
  const t = BUILTIN_TRACKS[_noiseIdx];
  const url = 'https://music.163.com/song/media/outer/url?id=' + t.id + '.mp3';
  /* ★ 0.6.17（真机：「下载完了，我点播放它又重新开始下载」）：
     以前这里**无条件** `a.src = url`。只要重新赋一次 src，浏览器就丢掉已经缓冲的
     字节、重新走一次 302 → 126.net —— 而这条链路的响应头是 `cache-control: no-store`，
     HTTP 缓存完全不生效，于是每次点播放都实打实重下一遍（单曲 1~7MB）。
     正确做法：同一首且 src 已经设过 → 只 play()，绝不碰 src。 */
  if (a.dataset.trackId !== String(t.id) || !a.getAttribute('src')) {
    /* 换曲：先 pause 再换 src。pause 能立刻掐断上一首的播放，src 重设会让浏览器
       放弃上一首还没下完的请求 —— 连点「下一首」时才不会留下一堆并行下载。 */
    _noiseResetting = true;
    try { a.pause(); } catch (e) { /* 忽略：没在播时 pause 是空操作 */ }
    a.dataset.trackId = String(t.id);
    a.src = url;
    setTimeout(function () { _noiseResetting = false; }, 80);
  }
  a.volume = _noiseVol;
  const p = a.play();
  if (p && p.catch) {
    p.catch(function () {
      _noisePlaying = false;
      updateNoiseUI();
    });
  }
}
function stopNoise() {
  const a = getNoiseAudio();
  if (!a) return;
  a.pause();
  _noisePlaying = false;
  updateNoiseUI();
}
function toggleNoise() {
  _noisePlaying ? stopNoise() : playNoise(_noiseIdx);
}
function nextNoise() {
  playNoise(_noiseIdx + 1);
}
function prevNoise() {
  playNoise(_noiseIdx - 1);
}
function setNoiseVolume(v) {
  _noiseVol = Math.max(0, Math.min(1, v));
  const a = getNoiseAudio();
  if (a) a.volume = _noiseVol;
}
function updateNoiseUI() {
  const item = BUILTIN_TRACKS[_noiseIdx] || BUILTIN_TRACKS[0];
  const nameEl = document.getElementById('noiseNowName');
  if (nameEl) nameEl.textContent = item.name;
  const iconEl = document.querySelector('.noise-now .now-icon');
  if (iconEl) iconEl.textContent = item.icon;
  const btn = document.getElementById('noisePlayBtn');
  if (btn) btn.textContent = _noiseLoading ? '⏳' : (_noisePlaying ? '⏸' : '▶');
  /* 快捷面板 图标同步播放状态：播放中显示 + 高亮 */
  const qn = document.querySelector('#quickPanel .qp-item[data-action="noise"]');
  if (qn) {
    const qic = qn.querySelector('.qp-ico');
    if (qic) qic.textContent = _noisePlaying ? '🔊' : '🎵';
    qn.classList.toggle('on', !!_noisePlaying);
  }
}
/* tab 切换：互斥停止对方音源 */
function switchNoiseTab(tab) {
  document.querySelectorAll('.noise-tab').forEach(function (t) {
    t.classList.toggle('active', t.dataset.tab === tab);
  });
  document.getElementById('noiseBuiltin').style.display = tab === 'builtin' ? '' : 'none';
  document.getElementById('noiseMypl').style.display = tab === 'mypl' ? '' : 'none';
  if (tab === 'builtin') {
    myplStop();
  } else if (tab === 'mypl') {
    stopNoise();
    myplLoad();
    myplInitAudio();
    myplRender();
  }
}

/* ===== 我的歌单：手动添加 + 批量导入，网易云直链播放（存 appData.uiPrefs.myplTracks） ===== */
let _myplTracks = [];
let _myplIdx = 0;
let _myplPlaying = false;
let _myplVol = 0.4;
let _myplSkipGuard = 0;
let _myplResetting = false;
let _myplAudio = null;

function myplGetAudio() {
  if (!_myplAudio) _myplAudio = document.getElementById('myplAudio');
  return _myplAudio;
}
/* ===== 我的歌单：手动添加 + 批量导入，网易云直链播放 ===== */
/* 歌单收编 appData.uiPrefs.myplTracks（原 bottle_mypl_tracks 散键已删，migrate 已搬迁）。
   载入/保存都只走主存储单通道（用户切到歌单 tab 时触发，此时 appData 必已就绪）。 */
function myplLoad() {
  _myplTracks = [];
  try {
    if (appData && appData.uiPrefs && Array.isArray(appData.uiPrefs.myplTracks)) {
      _myplTracks = appData.uiPrefs.myplTracks;
    } else if (appData && appData.uiPrefs) {
      appData.uiPrefs.myplTracks = [];
    }
  } catch (e) {
    _myplTracks = [];
  }
}
function myplSave() {
  try {
    if (appData && appData.uiPrefs) {
      appData.uiPrefs.myplTracks = _myplTracks || [];
      saveDataNow();
    }
  } catch (e) { if (window.__silent) window.__silent(e, '01e:myplSave'); }
}
/* 从网易云分享链接或纯ID中提取歌曲ID */
function myplParseId(input) {
  if (!input) return null;
  input = input.trim();
  /* 纯数字 */
  if (/^\d+$/.test(input)) return input;
  /* URL: music.163.com/song?id=xxx 或 /song/xxx */
  let m = input.match(/[?&]id=(\d+)/);
  if (m) return m[1];
  m = input.match(/\/song\/(\d+)/);
  if (m) return m[1];
  return null;
}
function myplAddFromInput() {
  let inp = document.getElementById('myplInput');
  if (!inp) return;
  let raw = inp.value.trim();
  if (!raw) {
    showToast('请粘贴歌曲链接或ID');
    return;
  }
  let id = myplParseId(raw);
  if (!id) {
    showToast('⚠️ 无法识别，请粘贴网易云歌曲链接或纯数字ID');
    return;
  }
  /* 去重 */
  for (let i = 0; i < _myplTracks.length; i++) {
    if (idEq(_myplTracks[i].id, id)) {
      showToast('这首歌已在列表中');
      return;
    }
  }
  _myplTracks.push({ id: id, name: '歌曲 ' + id, icon: '🎵' });
  myplSave();
  inp.value = '';
  myplRender();
  showToast('✅ 已添加（' + _myplTracks.length + ' 首）');
}
function myplBatchImport() {
  let ta = document.getElementById('myplBatchInput');
  if (!ta) return;
  let lines = ta.value.split('\n');
  let added = 0,
    skipped = 0;
  lines.forEach(function (line) {
    let id = myplParseId(line);
    if (!id) {
      skipped++;
      return;
    }
    let dup = false;
    for (let i = 0; i < _myplTracks.length; i++) {
      if (idEq(_myplTracks[i].id, id)) {
        dup = true;
        break;
      }
    }
    if (dup) {
      skipped++;
      return;
    }
    _myplTracks.push({ id: id, name: '歌曲 ' + id, icon: '🎵' });
    added++;
  });
  if (added > 0) {
    myplSave();
    myplRender();
  }
  ta.value = '';
  showToast('📥 导入完成：新增 ' + added + ' 首' + (skipped > 0 ? '，跳过 ' + skipped + ' 行（无法识别或重复）' : ''));
}
function myplRemove(idx) {
  if (idx < 0 || idx >= _myplTracks.length) return;
  if (_myplPlaying && idx === _myplIdx) {
    myplStop();
  }
  _myplTracks.splice(idx, 1);
  if (_myplIdx >= _myplTracks.length) _myplIdx = Math.max(0, _myplTracks.length - 1);
  myplSave();
  myplRender();
}
function myplPlay(idx) {
  if (!_myplTracks.length) {
    showToast('列表为空，先添加歌曲');
    return;
  }
  if (idx !== null && idx !== undefined) {
    _myplIdx = ((idx % _myplTracks.length) + _myplTracks.length) % _myplTracks.length;
  }
  let a = myplGetAudio();
  if (!a) return;
  _myplSkipGuard = 0;
  let t = _myplTracks[_myplIdx];
  /* 同 playNoise：同一首且 src 已设过 → 只 play()。
     重设 src = 丢掉缓冲 + 重走 302（no-store）→ 每次点播放都重下一整首。 */
  const url = 'https://music.163.com/song/media/outer/url?id=' + t.id + '.mp3';
  if (a.dataset.trackId !== String(t.id) || !a.getAttribute('src')) {
    _myplResetting = true;
    try { a.pause(); } catch (e) { /* 忽略 */ }
    a.dataset.trackId = String(t.id);
    a.src = url;
    setTimeout(function () { _myplResetting = false; }, 80);
  }
  a.volume = _myplVol;
  let p = a.play();
  if (p && p.catch) {
    p.catch(function () {
      _myplPlaying = false;
      myplUpdateUI();
      showToast('⚠️ 播放失败，歌曲可能已下架');
    });
  }
}
function myplStop() {
  let a = myplGetAudio();
  if (!a) return;
  a.pause();
  _myplPlaying = false;
  myplUpdateUI();
}
function myplToggle() {
  _myplPlaying ? myplStop() : myplPlay(_myplIdx);
}
function myplNext() {
  myplPlay(_myplIdx + 1);
}
function myplPrev() {
  myplPlay(_myplIdx - 1);
}
function myplSetVol(v) {
  _myplVol = Math.max(0, Math.min(1, v));
  let a = myplGetAudio();
  if (a) a.volume = _myplVol;
}
/* ★ 初始化守卫（P2-11）：这个函数由「打开我的歌单弹窗」触发，
   原来每打开一次就绑一套监听 —— 打开 N 次后一首歌播完会连跳 N 首、
   play/pause 回调也重复执行。与 initNoiseAudio 的 _noiseInited 用同一套写法。 */
let _myplInited = false;
function myplInitAudio() {
  if (_myplInited) return;
  _myplInited = true;
  let a = myplGetAudio();
  if (!a) { _myplInited = false; return; }   /* 元素还没建出来时允许下次再试 */
  a.addEventListener('error', function () {
    if (_myplResetting) return;      /* 主动换曲引发的 abort，不是「这首失效」 */
    _myplSkipGuard = (_myplSkipGuard || 0) + 1;
    if (_myplSkipGuard < _myplTracks.length) {
      showToast('⏭️ 该曲目已失效，自动跳下一首');
      myplPlay(_myplIdx + 1);
    } else {
      _myplSkipGuard = 0;
      _myplPlaying = false;
      myplUpdateUI();
      showToast('⚠️ 连续多首失效，请检查歌曲ID');
    }
  });
  a.addEventListener('play', function () {
    _myplPlaying = true;
    myplUpdateUI();
  });
  a.addEventListener('pause', function () {
    _myplPlaying = false;
    myplUpdateUI();
  });
  a.addEventListener('ended', function () {
    myplNext();
  });
}
function myplUpdateUI() {
  let t = _myplTracks[_myplIdx];
  let nameEl = document.getElementById('myplNowName');
  if (nameEl) nameEl.textContent = t ? t.name : '未播放';
  let iconEl = document.querySelector('#noiseMypl .now-icon');
  if (iconEl) iconEl.textContent = t ? t.icon : '🎵';
  let btn = document.getElementById('myplPlayBtn');
  if (btn) btn.textContent = _myplPlaying ? '⏸' : '▶';
  /* 列表高亮当前曲目 */
  document.querySelectorAll('#myplList .mypl-item').forEach(function (el, i) {
    el.classList.toggle('playing', i === _myplIdx && _myplPlaying);
  });
  let qn = document.querySelector('#quickPanel .qp-item[data-action="noise"]');
  if (qn) {
    let qic = qn.querySelector('.qp-ico');
    if (qic) qic.textContent = _myplPlaying ? '🔊' : '🎵';
    qn.classList.toggle('on', !!_myplPlaying);
  }
}
function myplRender() {
  let box = document.getElementById('myplList');
  if (!box) return;
  if (!_myplTracks.length) {
    box.innerHTML = '<div class="mypl-empty">还没有歌曲<br>上方粘贴网易云歌曲链接或ID添加，也可批量导入</div>';
    myplUpdateUI();
    return;
  }
  let h = '';
  _myplTracks.forEach(function (t, i) {
    h +=
      '<div class="mypl-item' +
      (i === _myplIdx && _myplPlaying ? ' playing' : '') +
      '">' +
      '<span class="mypl-icon">' +
      (t.icon || '🎵') +
      '</span>' +
      '<span class="mypl-name" onclick="myplPlay(' +
      i +
      ')">' +
      t.name +
      '</span>' +
      '<button class="mypl-del" onclick="myplRemove(' +
      i +
      ')">✕</button>' +
      '</div>';
  });
  box.innerHTML = h;
  myplUpdateUI();
}
/* 关闭弹窗：音乐继续后台播放（方便边听白噪音边看计时）；想停止用弹窗内「暂停」按钮或顶部 */
function closeNoiseModal() {
  closeModal('noiseModal');
  if (_noisePlaying) showToast('🔊 白噪音继续播放中，点顶部 🎵 可打开暂停', true);
}
/* 打开弹窗时刷新 UI */
function openNoiseModal() {
  showModal('noiseModal');
  updateNoiseUI();
  myplLoad();
  myplInitAudio();
  myplRender();
}
