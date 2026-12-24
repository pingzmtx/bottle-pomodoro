/*
 * 函数索引（TOC）：toggleImmersiveFocus/showImmersiveCard/confirmImmersiveStart/cancelImmersiveCard/renderImmersiveProgress/updateImmersiveScene/checkImmersiveLiveEvent/showImmersiveLiveEvent/resolveImmersiveLiveEvent/hideImmersiveLiveEvent/updateImmersiveInterruptHint/showImmersiveTransition（+9 更多）
 */
// @layer: L1
/* ============================================================
 * engine_immersive_render.js · 由 engine_immersive.js 第 2169–2578 行连续段拆出（纯移动，不改逻辑）
 * 职责：沉浸界面层：角色卡 / 进度与场景 / 事件 / 转场 / 旁白 / 总结
 * ============================================================ */
/* ============================================================
 * 沉浸式专注 · 界面层（配合 01 剧本库 / 03 冒险状态机 / 02 计时入口）
 * 弹窗 DOM 均在 index.html，本文件只负责填充与显示。
 * ============================================================ */
/* ---- 设置开关：沉浸式专注（开启时请求通知权限） ---- */
function toggleImmersiveFocus() {
  UIFX.saveSettings();
  if (appData.settings.immersiveFocus) {
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
    UIFX.showToast('🎮 沉浸式专注已开启：开始番茄将随机抽取角色卡！', true);
  } else {
    UIFX.showToast('沉浸式专注已关闭');
  }
}
/* ---- 角色卡：开始专注时全屏展示（角色名/头衔/初始能力值/开场白） ---- */
function showImmersiveCard(script) {
  const el = document.getElementById('immersiveCardModal');
  if (!el) return;
  document.getElementById('imCardSeries').textContent = script.seriesIcon + ' ' + script.series;
  document.getElementById('imCardAvatar').textContent = script.role.avatar;
  document.getElementById('imCardName').textContent = script.role.name;
  document.getElementById('imCardTitle').textContent = script.role.title;
  document.getElementById('imCardIntro').textContent = script.role.intro;
  /* 能力值条形（固定剧本）或 关键变量标签（随机剧本：地点/角色/目标等贯穿全剧的要素） */
  const statsEl = document.getElementById('imCardStats');
  if (script.role.tags && script.role.tags.length) {
    let th = '<div class="im-card-tags">';
    script.role.tags.forEach(function (t) {
      /* 导入剧本的 tag 键值为用户可控文本（剧本包分享渠道），拼 innerHTML 前转义 */
      th +=
        '<span class="im-tag"><span class="im-tag-k">' +
        escapeHtml(t.k) +
        '</span><span class="im-tag-v">' +
        escapeHtml(t.v) +
        '</span></span>';
    });
    th += '</div>';
    statsEl.innerHTML = th;
  } else {
    const stats = script.role.stats || {};
    const statNames = Object.keys(stats);
    let sh = '';
    statNames.forEach(function (k) {
      const v = stats[k] || 0;
      /* stats 键名为导入剧本可控文本（值已经 validateImportedScript 校验为数字），键名转义 */
      sh +=
        '<div class="im-stat-row"><span class="im-stat-name">' +
        escapeHtml(k) +
        '</span><div class="im-stat-bar"><div class="im-stat-fill" style="width:' +
        v +
        '%;"></div></div><span class="im-stat-val">' +
        v +
        '</span></div>';
    });
    statsEl.innerHTML = sh;
  }
  el.classList.add('show');
}
function confirmImmersiveStart() {
  UIFX.closeModal('immersiveCardModal');
  if (_pendingImmersiveScript) {
    immersiveBeginAdventure(_pendingImmersiveScript);
    _pendingImmersiveScript = null;
  }
  startPomodoroCore();
}
function cancelImmersiveCard() {
  UIFX.closeModal('immersiveCardModal');
  _pendingImmersiveScript = null;
  UIFX.showToast('已取消冒险，随时可以再来');
}
/* ---- 章节进度锚点：倒计时界面显示「第一章→终章」+ 当前事件摘要 + 实时场景 ---- */
let _lastImProgressKey = '';
let _lastSceneStageIdx = -1; /* 场景文案节流：仅 stage 切换时更新 DOM */
let _liveEventBarTimer = null;
function renderImmersiveProgress() {
  const el = document.getElementById('immersiveProgress');
  if (!el) return;
  const imf = appData.immersiveFocus;
  const on = !!(appData.settings.immersiveFocus && imf && imf.active);
  const key = (on ? '1' : '0') + ':' + (imf ? imf.scriptId : '') + ':' + (imf ? imf.chapter : -1);
  if (key === _lastImProgressKey) return;
  _lastImProgressKey = key;
  if (!on) {
    el.style.display = 'none';
    hideImmersiveLiveEvent();
    return;
  }
  const script = getImmersiveScript(imf.scriptId);
  if (!script) {
    el.style.display = 'none';
    return;
  }
  el.style.display = 'block';
  const ch = script.chapters[Math.min(imf.chapter, script.chapters.length - 1)];
  document.getElementById('immersiveChapterLine').textContent = chaptersName(imf.chapter) + ' · ' + ch.title;
  document.getElementById('immersiveChapterSummary').textContent = ch.summary;
  /* 实时场景条：章节场景名 + 当前进度剧情文案 */
  const sb = document.getElementById('imSceneBar');
  if (sb) {
    if (ch.scene) {
      sb.style.display = 'block';
      document.getElementById('imSceneName').textContent = '📍 ' + ch.scene;
    } else {
      sb.style.display = 'none';
    }
  }
  _lastSceneStageIdx = -1;
  if (imf && imf.active) updateImmersiveScene(0);
  let dh = '';
  for (let i = 0; i < IMMERSIVE_CHAPTER_NAMES.length; i++) {
    const done = i < imf.chapter,
      cur = i === imf.chapter;
    dh +=
      '<span class="im-ch-dot' +
      (done ? ' done' : '') +
      (cur ? ' cur' : '') +
      '" title="' +
      IMMERSIVE_CHAPTER_NAMES[i] +
      '">' +
      (done ? '✓' : cur ? '●' : '') +
      '</span>';
  }
  document.getElementById('immersiveChapterDots').innerHTML = dh;
}
/* 实时场景剧情：随倒计时进度切换 stages 文案（每章起步/中段/冲刺） */
function updateImmersiveScene(pct) {
  const el = document.getElementById('imSceneStage');
  if (!el) return;
  const imf = appData.immersiveFocus;
  if (!imf || !imf.active) return;
  const script = getImmersiveScript(imf.scriptId);
  if (!script) return;
  const ch = script.chapters[Math.min(imf.chapter, script.chapters.length - 1)];
  if (!ch.stages || !ch.stages.length) {
    el.textContent = '';
    return;
  }
  let idx = 0;
  for (let i = 0; i < ch.stages.length; i++) {
    if (pct * 100 >= ch.stages[i].pct) idx = i;
  }
  if (idx === _lastSceneStageIdx) return;
  _lastSceneStageIdx = idx;
  el.textContent = '▸ ' + ch.stages[idx].text;
}
/* 中途紧急事件：进度到达 atPct 触发（非模态横幅，不打断计时），仅触发一次 */
function checkImmersiveLiveEvent(pct) {
  if (timerState.liveEventShown) return;
  const imf = appData.immersiveFocus;
  if (!imf || !imf.active) return;
  const script = getImmersiveScript(imf.scriptId);
  if (!script) return;
  const ch = script.chapters[Math.min(imf.chapter, script.chapters.length - 1)];
  if (!ch.liveEvent) return;
  if (pct * 100 >= ch.liveEvent.atPct) {
    timerState.liveEventShown = true;
    showImmersiveLiveEvent(ch.liveEvent);
  }
}
/* 紧急事件横幅：顶部红色警报（警灯闪烁动画 + 震动），非模态不打断计时 */
function showImmersiveLiveEvent(ev) {
  const bar = document.getElementById('imLiveEvent');
  if (!bar) return;
  bar.classList.remove('win', 'lose', 'show');
  document.getElementById('imLiveEventTitle').textContent = ev.title;
  document.getElementById('imLiveEventText').textContent = ev.text;
  bar.classList.add('show');
  if (navigator.vibrate) navigator.vibrate([180, 90, 180, 90, 360]);
  if (_liveEventBarTimer) {
    clearTimeout(_liveEventBarTimer);
    _liveEventBarTimer = null;
  }
}
/* 紧急事件结算：本章完成/失败时展示结果并自动收起 */
function resolveImmersiveLiveEvent(win) {
  if (!timerState.liveEventShown) return;
  const bar = document.getElementById('imLiveEvent');
  if (bar) {
    const imf = appData.immersiveFocus;
    const script = imf ? getImmersiveScript(imf.scriptId) : null;
    const ch = script ? script.chapters[Math.min(imf.chapter, script.chapters.length - 1)] : null;
    const ev = ch && ch.liveEvent ? ch.liveEvent : null;
    if (ev) {
      bar.classList.remove('show');
      document.getElementById('imLiveEventTitle').textContent = ev.title;
      document.getElementById('imLiveEventText').textContent =
        (win ? '✅ ' : '💥 ') + (win ? ev.win || '你成功化解了危机！' : ev.lose || '紧急事件失败……');
      bar.classList.add(win ? 'win' : 'lose', 'show');
    }
  }
  if (_liveEventBarTimer) clearTimeout(_liveEventBarTimer);
  _liveEventBarTimer = setTimeout(function () {
    const b = document.getElementById('imLiveEvent');
    if (b) b.classList.remove('show', 'win', 'lose');
  }, 4000);
}
function hideImmersiveLiveEvent() {
  const bar = document.getElementById('imLiveEvent');
  if (bar) bar.classList.remove('show', 'win', 'lose');
  if (_liveEventBarTimer) {
    clearTimeout(_liveEventBarTimer);
    _liveEventBarTimer = null;
  }
}
/* 中断弹窗剧情提示：让「打断」本身变成剧情代价，强化紧迫感 */
function updateImmersiveInterruptHint() {
  const hint = document.getElementById('interruptImmersiveHint');
  if (!hint) return;
  hint.style.display = 'none';
  if (!appData.settings.immersiveFocus) return;
  const imf = appData.immersiveFocus;
  if (!imf || !imf.active) return;
  const script = getImmersiveScript(imf.scriptId);
  if (!script) return;
  const ch = script.chapters[Math.min(imf.chapter, script.chapters.length - 1)];
  if (timerState.liveEventShown && ch.liveEvent) {
    hint.textContent = ch.liveEvent.title + ' 正在进行！这次中断会让你的行动前功尽弃！';
    hint.className = 'im-interrupt-hint danger';
  } else {
    hint.textContent = '⚠️ ' + script.seriesIcon + ' ' + script.role.name + '：现在停下，行动会受阻……';
    hint.className = 'im-interrupt-hint';
  }
  hint.style.display = 'block';
}
/* ---- 章节过渡页：短休时全屏动态小说文字（可点击跳过）+ 背景环境音 ---- */
function showImmersiveTransition() {
  if (!appData.settings.immersiveFocus) return;
  const imf = appData.immersiveFocus;
  if (!imf || !imf.active) return;
  const script = getImmersiveScript(imf.scriptId);
  if (!script) return;
  const el = document.getElementById('immersiveTransition');
  if (!el) return;
  const ch = script.chapters[Math.min(imf.chapter, script.chapters.length - 1)];
  document.getElementById('imTransTitle').textContent = chaptersName(imf.chapter) + ' · ' + ch.title;
  document.getElementById('imTransText').textContent = ch.text;
  document.getElementById('imTransAmbient').textContent = '🎧 环境音：' + script.ambient;
  /* 上一章的结果回顾 */
  const lastEv = imf.events.length ? imf.events[imf.events.length - 1] : null;
  document.getElementById('imTransPrev').textContent = lastEv
    ? lastEv.success
      ? '✅ ' + lastEv.text
      : '❌ ' + lastEv.text
    : '';
  el.classList.add('show');
  startAmbientNoise();
}
function hideImmersiveTransition() {
  const el = document.getElementById('immersiveTransition');
  if (el) el.classList.remove('show');
  stopAmbientNoise();
}
/* 环境音：简单星际/自然白噪音（WebAudio 生成，低音量循环），全局静音时尊重不播 */
let _ambientNode = null,
  _ambientGain = null;
function startAmbientNoise() {
  if (appData.settings.sound) return; /* 全局静音 */
  try {
    /* ★ audioCtx 的真身在 01b，这里是导入绑定（只读）——`audioCtx = new ...` 会抛
       TypeError: Assignment to constant variable，于是环境音整段 try 被吃掉、永远没声音。
       写走 __set_audioCtx（读仍是活绑定）。 */
    if (!audioCtx) __set_audioCtx(new (window.AudioContext || window.webkitAudioContext)());
    if (audioCtx.state === 'suspended') audioCtx.resume();
    if (_ambientNode) return;
    const size = 2 * audioCtx.sampleRate;
    const buffer = audioCtx.createBuffer(1, size, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < size; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
    const src = audioCtx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;
    const gain = audioCtx.createGain();
    gain.gain.value = 0.05;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    src.start();
    _ambientNode = src;
    _ambientGain = gain;
  } catch (e) { if (window.__silent) window.__silent(e, '01f:startAmbientNoise'); }
}
function stopAmbientNoise() {
  try {
    if (_ambientNode) {
      try {
        _ambientNode.stop();
      } catch (e) { if (window.__silent) window.__silent(e, '01f:stopAmbientNoise'); }
      try {
        _ambientNode.disconnect();
      } catch (e) { if (window.__silent) window.__silent(e, '01f:stopAmbientNoise'); }
      _ambientNode = null;
    }
    if (_ambientGain) {
      try {
        _ambientGain.disconnect();
      } catch (e) { if (window.__silent) window.__silent(e, '01f:stopAmbientNoise'); }
      _ambientGain = null;
    }
  } catch (e) { if (window.__silent) window.__silent(e, '01f:stopAmbientNoise'); }
}
/* ---- 角色台词弹幕：番茄完成瞬间的仪式感（底部浮动文字） ---- */
let _voiceLineTimer = null;
function showImmersiveVoiceLine(text) {
  const el = document.getElementById('immersiveVoiceLine');
  if (!el) return;
  el.textContent = text;
  el.classList.remove('show');
  void el.offsetWidth; /* 重启动画 */
  el.classList.add('show');
  if (_voiceLineTimer) clearTimeout(_voiceLineTimer);
  _voiceLineTimer = setTimeout(function () {
    el.classList.remove('show');
  }, 3800);
}
/* ---- Bad Ending：连续未达标触发（每个剧本有专属坏结局文案） ---- */
function showImmersiveBadEnding(script) {
  const el = document.getElementById('immersiveBadEndingModal');
  if (!el) return;
  const bad =
    script && script.endings
      ? script.endings.bad
      : { title: '冒险中断', text: '你倒在了半路……不过没关系，重整旗鼓再来一次！' };
  document.getElementById('imBadText').textContent = bad.text || '你倒在了半路……不过没关系，重整旗鼓再来一次！';
  el.classList.add('show');
}
function restartImmersiveAfterBadEnding() {
  UIFX.closeModal('immersiveBadEndingModal');
  immersiveReset();
  UIFX.showToast('冒险进度已重置，重新开始！', true);
  setTimeout(function () {
    startPomodoro();
  }, 400);
}
/* ---- 冒险总结：结局称号 / 章节回顾 / 统计 / 评价语 / 成就 ---- */
function showImmersiveSummary(script, ending) {
  const el = document.getElementById('immersiveSummaryModal');
  if (!el) return;
  const imf = appData.immersiveFocus;
  const end =
    (ending === 'perfect' && script.endings.perfect) ||
    (ending === 'fail' && script.endings.fail) ||
    script.endings.bad;
  document.getElementById('imSumSeries').textContent = script.seriesIcon + ' ' + script.series;
  document.getElementById('imSumRole').textContent = script.role.name + ' · ' + script.role.title;
  document.getElementById('imSumEndTitle').textContent = end.title;
  document.getElementById('imSumEndText').textContent = end.text;
  /* 章节回顾 */
  const list = document.getElementById('imSumChapters');
  const evs = imf.events || [];
  let lh = '';
  if (evs.length) {
    evs.forEach(function (ev) {
      const ch = script.chapters[Math.min(ev.chapter, script.chapters.length - 1)];
      /* 章节标题/事件文本源自导入剧本（用户可控），拼 innerHTML 前转义 */
      lh +=
        '<div class="im-sum-chapter ' +
        (ev.success ? 'ok' : 'no') +
        '"><span class="im-sum-ch-name">' +
        chaptersName(ev.chapter) +
        ' ' +
        escapeHtml(ch.title) +
        '</span><span class="im-sum-ch-text">' +
        escapeHtml(ev.text) +
        '</span></div>';
    });
  }
  list.innerHTML =
    lh || '<div style="color:var(--text-light);font-size:var(--fs-body);text-align:center;padding:var(--sp-6);">没有章节记录</div>';
  /* 统计 */
  const mins = Math.floor(imf.focusSeconds / 60);
  const fulls = evs.filter(function (e) {
    return e.success;
  }).length;
  const ints = evs.length - fulls;
  document.getElementById('imSumStats').textContent =
    '⏱️ 专注 ' + mins + ' 分钟 · ✅ 完成 ' + fulls + ' 章 · ❌ 失败 ' + ints + ' 章';
  /* 评价语 */
  document.getElementById('imSumComment').textContent = immersiveComment(ending, mins);
  /* 成就 */
  document.getElementById('imSumAch').textContent =
    ending === 'perfect' && end.achievement ? '🏅 解锁成就：' + end.achievement : '';
  el.classList.add('show');
}
function immersiveComment(ending, mins) {
  if (ending === 'perfect') {
    if (mins >= 120) return '宇宙级专注力！章节全通，你是天生的冒险家！';
    if (mins >= 60) return '惊人的专注！剧情圆满，冒险家名不虚传！';
    return '冒险圆满通关！继续保持这份专注！';
  }
  if (ending === 'fail') return '只差最后一口气…下次终章前，记得稳住状态！';
  return '冒险折戟不丢人，收拾心情再出发！';
}
function restartImmersiveAfterSummary() {
  UIFX.closeModal('immersiveSummaryModal');
  immersiveReset();
  setTimeout(function () {
    startPomodoro();
  }, 400);
}
/* ---- 冒险总结海报已迁至 ui_immersive_poster.js（143 行 canvas 绘制） ---- */
