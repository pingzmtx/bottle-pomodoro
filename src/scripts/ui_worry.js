/*
 * 函数索引（TOC）：wbData/wbQuiet/wbSave/wbAddBall/wbArchiveNow/wbEl/wbWait/wbQuad/wbRand/wbDayLabel/wbDayAria/wbMonthKey（+14 更多）
 */
// @layer: L1
/**
 * 烦恼瓶（0.6.35）
 *
 * 来源：用户提供的一份手写单页（HTML + 内联 CSS + 473 行原生 JS，零依赖）。
 * 这里做的是**移植**，不是重写 —— 存储、音效、渲染、动画全部沿用原实现，
 * 只改三处：
 *   ① DOM 引用改成带前缀的 id（见 32_worry.html），避免和主应用抢 id；
 *   ② 存储从 localStorage 挪进 appData.worryBottle，跟随备份 / 同步 / 多端；
 *   ③ 补上打开 / 关闭入口与清理，让它成为一个覆盖层而不是一个独立页面。
 *
 * 三条不能动的东西（动了就不是它了）：
 *   ① **只存纸团的 {rot,dx,dy}**。文字在点击那一帧就被清空，从不落盘、从不进日志、
 *      从不进错误报告。这也是它相对「日记」的全部价值：日记要面对，这个可以丢。
 *   ② 32 颗封一瓶；封存架只显示「颗数 · 日期」，**不提供任何打开入口**。
 *      能打开就会忍不住去看，就变回另一个焦虑源。
 *   ③ 文案不改：「文字不会被保存，只剩下一颗纸团」「封存了，就打不开了」。
 *
 * 为什么不做成独立标签页：它的使用时机是「烦得坐不住、想先甩开」，而不是
 * 「坐下来回顾」。放在日记页的悬浮按钮 + 快捷面板里，点开就丢、丢完就关，
 * 不占导航位，也不会变成一个每天要打卡的任务。
 */

/* ==========================================================================
   1. 配置
   ========================================================================== */
var WB_CAPACITY = 32;
/* 瓶内堆叠槽位（% 相对于 .ball-layer），从瓶底往上填，一个槽位一颗。
   4 列 × 8 层 = 32 个，序号 0 在最底一行，正好填满容量 —— 每层 4 个正对，
   不做奇偶层错位：一错位就看不出"一层压一层"的堆积感了。
   球宽 20%（等于横向列距），4 列正好相切；层距 12% 比球高略小，
   上下相邻轻微叠压，才像"装满"而不是"整齐悬浮"。
   ★ 数组形态必须保留（测试会直接引用）；长度 === WB_CAPACITY。
   瓶身换成上下等宽的圆柱后，横向可以铺满，不用再照收窄的轮廓逐点对形。 */
var WB_SLOTS = (function () {
  var out = [], COLS = 4, ROWS = 8, COL_STEP = 20, ROW_STEP = 12;
  for (var r = 0; r < ROWS; r++) {
    var y = 92 - r * ROW_STEP;
    for (var c = 0; c < COLS; c++) out.push([20 + c * COL_STEP, y]);
  }
  return out;
})();

/* ==========================================================================
   2. 存储 —— 只在 appData.worryBottle 上读写，形状坏掉就地修
   ========================================================================== */

/** 取（并按需修复）烦恼瓶数据。任何脏形状都不会让这里抛。 */
function wbData() {
  if (!appData.worryBottle || typeof appData.worryBottle !== 'object') {
    appData.worryBottle = { balls: [], sealed: [], sound: true };
  }
  var w = appData.worryBottle;
  /* 三个字段都可能被老同步层 / 手工导入弄坏。asArray 只修形状、不丢条目，
     但这里只需要「纸团的三个数字」，所以顺手把非法项滤掉 —— 与原始实现一致。 */
  w.balls = asArray(w.balls)
    .filter(function (b) { return b && typeof b === 'object'; })
    .slice(0, WB_CAPACITY)
    .map(function (b) {
      return { rot: Number(b.rot) || 0, dx: Number(b.dx) || 0, dy: Number(b.dy) || 0 };
    });
  w.sealed = asArray(w.sealed)
    .filter(function (s) { return s && typeof s === 'object'; })
    .map(function (s) { return { n: Number(s.n) || WB_CAPACITY, t: Number(s.t) || Date.now() }; });
  w.sound = w.sound !== false;
  return w;
}

/** 唯一一处「吞掉存储异常」的地方。
    隐私模式 / 配额满 / 被系统回收都会抛，但这些都不该打断一次丢纸团 ——
    内存里的纸团还在，下一次成功落盘自然会带上它。集中在这里而不是散着写
    try/catch，是为了让「什么被吞了」一眼可数。 */
function wbQuiet(fn, dflt) {
  try { return fn(); } catch (e) { return dflt; }
}

function wbSave() {
  /* 丢纸团 / 封瓶是低频且必须确定的动作：用户丢完常常立刻退出或锁屏，
     300ms 防抖有概率把最后一次写丢。这里直接落盘。 */
  wbQuiet(saveDataNow);
}

/* 两个**同步**的原子动作：动画是看得见的部分，这两步才是真的写进去的部分。
   单独抽出来是为了让断言能不等 1 秒动画就验证「32 颗封一瓶」和「只存三个数字」，
   流程代码（wbThrowWorry / wbSealBottle）也走这两个函数，不存在第二套写入口。 */

/** 往瓶里放一颗纸团。满了返回 null（调用方据此决定是否还要画）。 */
function wbAddBall(w) {
  if (!w || !Array.isArray(w.balls) || w.balls.length >= WB_CAPACITY) return null;
  var ball = {
    rot: Math.round(wbRand(-55, 55)),
    dx: Math.round(wbRand(-5, 5)),
    dy: Math.round(wbRand(-5, 5))
  };
  w.balls.push(ball);
  return ball;
}

/** 封瓶：瓶里的纸团换成封存架上的一条「32 颗 · 此刻」。**不记内容**。 */
function wbArchiveNow(w) {
  if (!w) return false;
  w.sealed.unshift({ n: WB_CAPACITY, t: Date.now() });
  w.balls = [];
  return true;
}

/* ==========================================================================
   3. 音效 —— WebAudio 实时合成，不引外部资源
   ========================================================================== */
var WBSound = {
  ctx: null,
  enabled: true,

  init: function () {
    if (!this.ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return !!this.ctx;
  },

  _gain: function (vol, dur) {
    var g = this.ctx.createGain();
    var now = this.ctx.currentTime;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    return g;
  },

  /* 揉纸：短噪声 + 带通。噪声的包络用手写的二次衰减，听感上比线性自然 */
  crumple: function () {
    if (!this.enabled || !this.init()) return;
    var ctx = this.ctx, dur = 0.26;
    var buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    var ch = buf.getChannelData(0);
    for (var i = 0; i < ch.length; i++) {
      var decay = 1 - i / ch.length;
      ch[i] = (Math.random() * 2 - 1) * decay * decay;
    }
    var src = ctx.createBufferSource(); src.buffer = buf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.7;
    var g = this._gain(0.1, dur);
    src.connect(bp); bp.connect(g); g.connect(ctx.destination);
    src.start();
  },

  /* 落瓶：560→170Hz 正弦下滑 */
  plop: function () {
    if (!this.enabled || !this.init()) return;
    var ctx = this.ctx, now = ctx.currentTime;
    var osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(560, now);
    osc.frequency.exponentialRampToValueAtTime(170, now + 0.16);
    var g = this._gain(0.11, 0.22);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(); osc.stop(now + 0.24);
  },

  /* 封瓶：120→52Hz 闷响，尾巴上再补一次揉纸（软木塞落位的质感） */
  seal: function () {
    if (!this.enabled || !this.init()) return;
    var ctx = this.ctx, now = ctx.currentTime;
    var osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.42);
    var g = this._gain(0.16, 0.6);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(); osc.stop(now + 0.65);
    var self = this;
    setTimeout(function () { self.crumple(); }, 260);
  }
};

/* ==========================================================================
   4. DOM 引用（惰性：覆盖层不在首屏，进页面时不查）
   ========================================================================== */
var _wbEl = null;
function wbEl() {
  if (_wbEl) return _wbEl;
  _wbEl = {
    root: document.getElementById('worryOverlay'),
    input: document.getElementById('wbInput'),
    paperInput: document.getElementById('wbPaperInput'),
    throwBtn: document.getElementById('wbThrowBtn'),
    ballLayer: document.getElementById('wbBallLayer'),
    bottleWrap: document.getElementById('wbBottleWrap'),
    mouthMarker: document.getElementById('wbMouthMarker'),
    progress: document.getElementById('wbProgress'),
    progressText: document.getElementById('wbProgressText'),
    sealedCount: document.getElementById('wbSealedCount'),
    archiveBtn: document.getElementById('wbArchiveBtn'),
    overlay: document.getElementById('wbArchiveOverlay'),
    sheet: document.getElementById('wbSheet'),
    grid: document.getElementById('wbArchiveGrid'),
    sheetCount: document.getElementById('wbSheetCount'),
    sheetSum: document.getElementById('wbSheetSum'),
    soundBtn: document.getElementById('wbSoundBtn'),
    toast: document.getElementById('wbToast'),
    closeBtn: document.getElementById('wbClose')
  };
  return _wbEl;
}

/* ==========================================================================
   5. 工具
   ========================================================================== */
function wbWait(ms) {
  return new Promise(function (r) { setTimeout(r, ms); });
}

/* 二次贝塞尔取点：纸团飞行的弧线靠它采样成 keyframes */
function wbQuad(x0, y0, cx, cy, x1, y1, t) {
  var mt = 1 - t;
  return {
    x: mt * mt * x0 + 2 * mt * t * cx + t * t * x1,
    y: mt * mt * y0 + 2 * mt * t * cy + t * t * y1
  };
}

function wbRand(min, max) { return min + Math.random() * (max - min); }

/* 封存架里的日期：今年只写「12.06」，跨年补上年份「2025.12.06」。
   取本地时间 —— t 是"当时当地"记下的，换时区后按本地读才符合直觉。 */
function wbDayLabel(ts) {
  var d = new Date(ts);
  var m = d.getMonth() + 1, day = d.getDate();
  var s = (m < 10 ? '0' : '') + m + '.' + (day < 10 ? '0' : '') + day;
  return d.getFullYear() === new Date().getFullYear() ? s : d.getFullYear() + '.' + s;
}

/* 读屏用的完整日期（「12 月 6 日」，跨年补年份） */
function wbDayAria(ts) {
  var d = new Date(ts);
  var s = (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
  return d.getFullYear() === new Date().getFullYear() ? s : d.getFullYear() + ' 年 ' + s;
}

/* 年月分组键 / 标题。用 getMonth() 的 0 基做键，跨年也不会撞 */
function wbMonthKey(ts) {
  var d = new Date(ts);
  return d.getFullYear() + '-' + d.getMonth();
}

function wbMonthLabel(ts) {
  var d = new Date(ts);
  return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月';
}

var _wbToastTimer = null;
function wbToast(msg, ms) {
  var el = wbEl();
  if (!el.toast) return;
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(_wbToastTimer);
  _wbToastTimer = setTimeout(function () {
    el.toast.classList.remove('show');
  }, ms || 2000);
}

/* ==========================================================================
   6. 渲染
   ========================================================================== */
function wbBuildBall(ball, index) {
  var node = document.createElement('div');
  node.className = 'ball';
  var slot = WB_SLOTS[index] || [50, 50];
  node.style.left = 'calc(' + slot[0] + '% + ' + ball.dx + 'px)';
  node.style.top = 'calc(' + slot[1] + '% + ' + ball.dy + 'px)';
  node.style.setProperty('--wb-rot', ball.rot + 'deg');
  return node;
}

function wbRenderBottle() {
  var el = wbEl(), w = wbData();
  el.ballLayer.innerHTML = '';
  w.balls.forEach(function (b, i) { el.ballLayer.appendChild(wbBuildBall(b, i)); });
}

function wbRenderProgress() {
  var el = wbEl(), w = wbData();
  var n = w.balls.length;
  el.progressText.textContent = '这一瓶 ' + n + ' / ' + WB_CAPACITY;
  el.progress.classList.toggle('near', n >= WB_CAPACITY - 6);
}

function wbRenderHeader() {
  var el = wbEl(), w = wbData();
  var total = w.sealed.length;
  el.sealedCount.textContent = total;
  el.sheetCount.textContent = total;
  el.soundBtn.textContent = w.sound ? '♪' : '✕';
  el.soundBtn.style.color = w.sound ? 'rgba(240,184,120,.8)' : 'rgba(236,230,218,.3)';
}

/* 封存架里的小瓶子：与主瓶同款广口圆柱（一大一小要认得出是同一只）。
   颗数按比例画点，最多 6 个；蜡封是固定的一团红 —— 那是"已封"的唯一记号。 */
function wbMiniBottleSVG(count) {
  var dots = Math.max(1, Math.min(6, Math.round(count / 5)));
  var pos = [[30, 88], [50, 92], [70, 88], [38, 74], [62, 74], [50, 60]];
  var circles = '';
  for (var i = 0; i < dots; i++) {
    circles += '<circle cx="' + pos[i][0] + '" cy="' + pos[i][1] + '" r="4.4" fill="#e6d5b2" opacity=".92"/>';
  }
  return '<svg viewBox="0 0 100 118" aria-hidden="true">' +
    '<path d="M10 26 A40 6.5 0 0 1 90 26 L90 100 A40 9 0 0 1 10 100 Z" ' +
    'fill="rgba(200,225,255,.09)" stroke="rgba(198,224,255,.34)" stroke-width="2"/>' +
    '<ellipse cx="50" cy="26" rx="30" ry="4.6" fill="rgba(5,8,15,.42)" stroke="rgba(198,224,255,.28)" stroke-width="1"/>' +
    circles +
    '<rect x="18" y="12" width="64" height="12" rx="5" fill="#b98a5a"/>' +
    /* 蜡封滴在盖沿下方 —— 和主瓶"封上了蜡"的说法对得上，也不挡纸团点 */
    '<circle cx="50" cy="33" r="6.5" fill="rgba(169,75,63,.92)"/>' +
    '<circle cx="47.8" cy="30.8" r="1.7" fill="rgba(255,255,255,.28)"/>' +
    '</svg>';
}

/* 一格卡片：迷你瓶 + 「第 N 瓶」+「32 颗 · 12.06」。
   ★ 点击只有抖动 + 提示，**不提供任何打开 / 展开入口** —— 能打开就会忍不住去看。 */
function wbSealedCell(item, seq, isLatest, delay) {
  var cell = document.createElement('div');
  cell.className = 'sealed-item' + (isLatest ? ' latest' : '');
  cell.style.animationDelay = Math.min(delay, 320) + 'ms';
  cell.innerHTML = (isLatest ? '<span class="latest-tag">最新</span>' : '') +
    wbMiniBottleSVG(item.n) +
    '<span class="no">第 ' + seq + ' 瓶</span>' +
    '<span class="meta">' + item.n + ' 颗 · ' + wbDayLabel(item.t) + '</span>';
  cell.setAttribute('aria-label', '第 ' + seq + ' 瓶，' + item.n + ' 颗，' + wbDayAria(item.t));
  cell.addEventListener('click', function () {
    cell.classList.remove('shake');
    void cell.offsetWidth;
    cell.classList.add('shake');
    wbToast('封存了，就打不开了');
  });
  return cell;
}

/* 封存架。三件事：
   ① 按 t 倒序 —— 旧数据顺序是乱的（unshift / 同步合并都可能乱），不能依赖数组顺序；
   ② 按年月分组，组内标题 sticky 在 .grid 的滚动区顶部；
   ③ 编号按**时间正序**（1 = 最早），所以最新那瓶编号最大，符合「第几瓶」的直觉。 */
function wbRenderArchive() {
  var el = wbEl(), w = wbData();
  el.grid.innerHTML = '';

  var list = w.sealed.slice().sort(function (a, b) { return b.t - a.t; });
  var total = list.length;
  var ballSum = 0;
  for (var i = 0; i < total; i++) ballSum += list[i].n;

  if (el.sheetSum) {
    el.sheetSum.textContent = total ? ('共 ' + total + ' 瓶 · ' + ballSum + ' 颗') : '';
  }

  if (!total) {
    var empty = document.createElement('div');
    empty.className = 'empty-shelf';
    empty.textContent = '架子还空着，第一瓶就在眼前';
    el.grid.appendChild(empty);
    return;
  }

  /* 倒序扫一遍 → 组按最新在前自然出现；seq = total - i 即时间正序的绝对序号 */
  var groups = [], byKey = {};
  for (var j = 0; j < total; j++) {
    var it = list[j];
    var key = wbMonthKey(it.t);
    var g = byKey[key];
    if (!g) {
      g = byKey[key] = { key: key, label: wbMonthLabel(it.t), items: [] };
      groups.push(g);
    }
    g.items.push({ item: it, seq: total - j });
  }

  var delay = 0;
  groups.forEach(function (g) {
    var sec = document.createElement('section');
    sec.className = 'wb-group';

    var head = document.createElement('div');
    head.className = 'wb-group-head';
    head.setAttribute('role', 'heading');
    head.setAttribute('aria-level', '3');
    var ym = document.createElement('span');
    ym.className = 'ym';
    ym.textContent = g.label;
    var cnt = document.createElement('span');
    cnt.className = 'cnt';
    cnt.textContent = g.items.length + ' 瓶';
    head.appendChild(ym);
    head.appendChild(cnt);
    sec.appendChild(head);

    var box = document.createElement('div');
    box.className = 'wb-group-grid';
    g.items.forEach(function (rec, idx) {
      box.appendChild(wbSealedCell(rec.item, rec.seq, g === groups[0] && idx === 0, delay));
      delay += 40;
    });
    sec.appendChild(box);
    el.grid.appendChild(sec);
  });
}

function wbRenderAll() {
  wbRenderBottle();
  wbRenderProgress();
  wbRenderHeader();
  wbRenderArchive();
}

/* ==========================================================================
   7. 动效
   ========================================================================== */
var _wbBusy = false;

function wbShakeInput() {
  var el = wbEl();
  el.paperInput.classList.remove('shake');
  void el.paperInput.offsetWidth;
  el.paperInput.classList.add('shake');
}

/* 纸片在输入框原位被揉成团：位移 + 非等比缩放 + 圆角过渡，最后缩到 0.16 消失。
   400ms / cubic-bezier(.4,0,.6,1) 是原值 —— 再快就看不清「揉」，再慢会拖住下一步。 */
async function wbCrumplePaper(text, rect) {
  var el = wbEl();
  var card = document.createElement('div');
  card.className = 'flying-paper';
  card.textContent = text.slice(0, 120);
  card.style.left = rect.left + 'px';
  card.style.top = rect.top + 'px';
  card.style.width = rect.width + 'px';
  card.style.height = Math.min(rect.height, 62) + 'px';
  /* 挂进覆盖层而不是 body：关闭时能一次性清干净，也不会漏到主应用上 */
  el.root.appendChild(card);

  var anim = card.animate([
    { transform: 'translateY(0) scale(1) rotate(0deg)', borderRadius: '12px', opacity: 1, filter: 'blur(0px)' },
    { transform: 'translateY(-7px) scale(.74,.40) rotate(-6deg)', borderRadius: '38%', opacity: .92, filter: 'blur(.4px)', offset: .55 },
    { transform: 'translateY(0) scale(.16) rotate(-18deg)', borderRadius: '50%', opacity: 0, filter: 'blur(1.4px)' }
  ], { duration: 400, easing: 'cubic-bezier(.4,0,.6,1)' });

  await anim.finished;
  card.remove();
  return { x: rect.left + rect.width / 2, y: rect.top + Math.min(rect.height, 62) / 2 };
}

/* 两段式飞行：先抛物线到瓶口（16 段采样），再落进槽位（9 段，y 用 t² 加速）。
   960ms 总长，和「揉纸 400ms + 一点余韵」拼起来刚好不拖。 */
async function wbFlyToBottle(origin, slotIndex) {
  var el = wbEl();
  var layerRect = el.ballLayer.getBoundingClientRect();
  var mouthRect = el.mouthMarker.getBoundingClientRect();

  var slot = WB_SLOTS[slotIndex] || [50, 50];
  var targetX = layerRect.left + layerRect.width * slot[0] / 100;
  var targetY = layerRect.top + layerRect.height * slot[1] / 100;

  var mouthX = mouthRect.left + mouthRect.width / 2;
  var mouthY = mouthRect.top + mouthRect.height / 2;

  /* 飞行中的纸团要和落定后一样大（.ball 是 20% 层宽），否则落地会"缩一下" */
  var size = Math.max(18, layerRect.width * 0.20);

  var ball = document.createElement('div');
  ball.className = 'flying-ball';
  ball.style.width = size + 'px';
  ball.style.height = size + 'px';
  el.root.appendChild(ball);

  var ctrlX = (origin.x + mouthX) / 2;
  var ctrlY = Math.min(origin.y, mouthY) - 78;

  var frames = [];
  var SEG = 16;
  for (var i = 0; i <= SEG; i++) {
    var t = i / SEG;
    var p = wbQuad(origin.x, origin.y, ctrlX, ctrlY, mouthX, mouthY, t);
    frames.push({
      offset: 0.60 * t,
      transform: 'translate(' + (p.x - size / 2) + 'px,' + (p.y - size / 2) + 'px) scale(' +
        (1.32 - 0.32 * t) + ') rotate(' + (46 - 36 * t) + 'deg)'
    });
  }
  var SEG2 = 9;
  for (var j = 1; j <= SEG2; j++) {
    var t2 = j / SEG2;
    var x = mouthX + (targetX - mouthX) * t2;
    var y = mouthY + (targetY - mouthY) * (t2 * t2 * 0.55 + t2 * 0.45);
    frames.push({
      offset: 0.60 + 0.32 * t2,
      transform: 'translate(' + (x - size / 2) + 'px,' + (y - size / 2) + 'px) scale(1) rotate(' + (10 - 10 * t2) + 'deg)'
    });
  }
  frames.push({
    offset: 1,
    transform: 'translate(' + (targetX - size / 2) + 'px,' + (targetY - size / 2) + 'px) scale(1) rotate(0deg)'
  });

  await ball.animate(frames, { duration: 960, easing: 'linear' }).finished;
  ball.remove();
  WBSound.plop();
}

/* ==========================================================================
   8. 流程
   ========================================================================== */
async function wbThrowWorry() {
  var el = wbEl(), w = wbData();
  if (_wbBusy) return;

  var text = el.input.value.trim();
  if (!text) {
    wbShakeInput();
    wbToast('先写一句吧，哪怕只有几个字');
    return;
  }
  if (w.balls.length >= WB_CAPACITY) return;

  _wbBusy = true;
  el.throwBtn.disabled = true;

  var rect = el.input.getBoundingClientRect();
  /* 文字在这一帧就没了：从这一刻起它不存在于任何地方 ——
     不落盘、不进 appData、不进错误报告，连 GC 之后都找不回来。 */
  el.input.value = '';
  el.input.blur();

  WBSound.init();
  WBSound.crumple();

  var origin = await wbCrumplePaper(text, rect);
  var slotIndex = w.balls.length;
  await wbFlyToBottle(origin, slotIndex);

  var ball = wbAddBall(w);
  wbSave();

  if (ball) el.ballLayer.appendChild(wbBuildBall(ball, slotIndex));
  wbRenderProgress();

  if (w.balls.length >= WB_CAPACITY) {
    await wbWait(380);
    await wbSealBottle();
  }

  _wbBusy = false;
  el.throwBtn.disabled = false;
  /* 刻意**不**自动聚焦：每丢一条就弹一次键盘，会挡住刚封好的瓶子和封瓶动画。
     想继续写，点一下输入框就行。 */
}

async function wbSealBottle() {
  var el = wbEl(), w = wbData();
  el.bottleWrap.classList.add('sealing');
  WBSound.seal();
  await wbWait(1150);

  await el.bottleWrap.animate([
    { opacity: 1, transform: 'translateY(0) scale(1)' },
    { opacity: 0, transform: 'translateY(-26px) scale(.72)' }
  ], { duration: 560, easing: 'cubic-bezier(.4,0,1,1)' }).finished;

  el.bottleWrap.classList.remove('sealing');
  el.bottleWrap.style.opacity = '0';
  el.bottleWrap.style.transform = 'none';

  /* 归档：只记颗数和时刻，没有任何内容 */
  wbArchiveNow(w);
  wbSave();

  wbRenderAll();

  el.bottleWrap.style.opacity = '';
  el.bottleWrap.classList.remove('appear');
  void el.bottleWrap.offsetWidth;
  el.bottleWrap.classList.add('appear');

  await wbWait(260);
  wbToast('这一瓶满了，已经封存');
}

/* ==========================================================================
   9. 打开 / 关闭（供 data-act 调用）
   ========================================================================== */
function openWorryBottle() {
  var el = wbEl();
  if (!el.root) return;
  if (el.root.classList.contains('open')) return;

  wbData();
  WBSound.enabled = !!wbData().sound;
  wbRenderAll();
  el.root.classList.remove('closing');
  el.root.classList.add('open');
  el.root.setAttribute('aria-hidden', 'false');

  /* 日记页的悬浮提示到这里就完成了使命 —— 用户已经找到了入口 */
  var fab = document.getElementById('worryFab');
  if (fab) {
    fab.classList.remove('hint-on');
    wbQuiet(function () { localStorage.setItem('bottle.worryFabSeen', '1'); });
  }
}

function closeWorryBottle() {
  var el = wbEl();
  if (!el.root || !el.root.classList.contains('open')) return;

  el.root.classList.add('closing');
  setTimeout(function () {
    el.root.classList.remove('open', 'closing');
    el.root.setAttribute('aria-hidden', 'true');
    /* 清场：动画被打断时（用户丢到一半按了返回）可能留下飞行中的纸片 / 纸团 */
    Array.prototype.forEach.call(
      el.root.querySelectorAll('.flying-paper,.flying-ball'),
      function (n) { n.remove(); }
    );
    if (el.input) el.input.blur();
    el.overlay.classList.remove('open');
    _wbBusy = false;
    if (el.throwBtn) el.throwBtn.disabled = false;
  }, 220);
}

/* ==========================================================================
   10. 事件绑定（只绑一次，在脚本加载时）
   ========================================================================== */
(function wbBind() {
  var el = wbEl();
  if (!el.root) return;

  el.throwBtn.addEventListener('click', function () { wbThrowWorry(); });

  el.input.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      wbThrowWorry();
    }
  });

  el.soundBtn.addEventListener('click', function () {
    var w = wbData();
    w.sound = !w.sound;
    WBSound.enabled = w.sound;
    wbSave();
    wbRenderHeader();
    if (WBSound.enabled) { WBSound.init(); WBSound.plop(); }
    wbToast(WBSound.enabled ? '声音已开启' : '声音已关闭', 1400);
  });

  el.archiveBtn.addEventListener('click', function () {
    wbRenderArchive();
    el.overlay.classList.add('open');
  });

  el.overlay.addEventListener('click', function (e) {
    if (!el.sheet.contains(e.target)) el.overlay.classList.remove('open');
  });

  el.closeBtn.addEventListener('click', closeWorryBottle);

  /* Esc：桌面浏览器与部分外接键盘的出口。读屏 / 返回键另有系统处理 */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && el.root.classList.contains('open')) {
      e.stopPropagation();
      closeWorryBottle();
    }
  }, true);
})();

/* 日记页悬浮入口：点击打开；首次安装时给一次气泡提示，见 32_worry.html
   按钮在 body 级（原因见 19_worry.css 的注释），所以"只在日记页出现"要自己判：
   ① view-log 是当前激活页；② 该页内停留在「📔 日记」这个 tab。
   两条都成立才加 .show。判据来自 DOM 而不是某个内部变量 —— 切页/切 tab 的实现
   以后若改，这里不会跟着坏。 */
function wbSyncFab() {
  var fab = document.getElementById('worryFab');
  if (!fab) return;
  var view = document.getElementById('view-log');
  var diary = document.getElementById('logDiaryView');
  var onDiary =
    !!view && view.classList.contains('active') &&
    !!diary && diary.style.display !== 'none';
  fab.classList.toggle('show', onDiary);
  if (!onDiary) fab.classList.remove('hint-on');
}

(function wbBindFab() {
  var fab = document.getElementById('worryFab');
  if (!fab) return;
  fab.addEventListener('click', function () { openWorryBottle(); });
  /* 隐私模式下读不到 localStorage：当"没看过"处理会每次弹气泡，当"看过"处理
     则一次都不弹。取后者 —— 少打扰优先。 */
  var seen = wbQuiet(function () { return localStorage.getItem('bottle.worryFabSeen'); }, '1');
  if (!seen) fab.classList.add('hint-on');

  /* 切页改的是 #view-log 的 class，切 tab 改的是 #logDiaryView 的 style —— 各盯各的。
     MutationObserver 而不是给 switchTab/switchLogTab 打补丁：不改别人家的函数，
     任何路径（底部导航、data-act、程序内跳转）都能同步到。 */
  var view = document.getElementById('view-log');
  var diary = document.getElementById('logDiaryView');
  if (typeof MutationObserver !== 'undefined') {
    var mo = new MutationObserver(wbSyncFab);
    if (view) mo.observe(view, { attributes: true, attributeFilter: ['class'] });
    if (diary) mo.observe(diary, { attributes: true, attributeFilter: ['style', 'class'] });
  }
  wbSyncFab();
})();

/* 显式挂到 window：data-act 的解析是从 window 起走的（见 delegate.js · resolve）。
   不依赖构建期桥接 —— 桥接规则改一次就要重新排查这里为什么点不动。 */
if (typeof window !== 'undefined') {
  window.openWorryBottle = openWorryBottle;
  window.closeWorryBottle = closeWorryBottle;
}
