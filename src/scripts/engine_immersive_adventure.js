/*
 * 函数索引（TOC）：chaptersName/getImmersiveScript/immersiveIsActive/immersiveFixedPool/randomScriptFingerprint/immersiveFixedChance/immersivePickRandomScript/immersiveBeginAdventure/immersiveOnTomatoSettled/recordRandomAdventureBio/immersiveFinish/immersiveUnlockAchievement（+3 更多）
 */
// @layer: L1
/* ============================================================
 * engine_immersive_adventure.js · 由 engine_immersive.js 第 1894–2168 行连续段拆出（纯移动，不改逻辑）
 * 职责：沉浸冒险状态机：抽剧本 / 开始 / 结算推进 / 失败与重置
 * ============================================================ */
/* ===== 沉浸式专注 · 冒险状态机 =====
   生命周期：开始专注时抽角色卡（immersivePickRandomScript）→ 确认后 immersiveBeginAdventure
   → 每个番茄结算 immersiveOnTomatoSettled 推进章节 → 终章成功/失败走 immersiveFinish 结算
   → 中途连续未达标（含半个🍅）达到阈值走 immersiveTriggerBadEnding（Bad Ending 重置进度）。 */
let _pendingImmersiveScript = null; /* 角色卡确认前的临时剧本对象（界面层弹窗用，固定/随机剧本通用） */
const IMMERSIVE_MAX_CONSECUTIVE_FAILS = 2; /* 连续未达标（half/incomplete）达到该值 → Bad Ending，可调 */
const IMMERSIVE_CHAPTER_NAMES = ['第一章', '第二章', '第三章', '终章'];
function chaptersName(idx) {
  return IMMERSIVE_CHAPTER_NAMES[idx] || '第' + (idx + 1) + '章';
}
function getImmersiveScript(id) {
  if (!id) return null;
  /* 优先取当前冒险缓存的剧本对象（随机剧本不在 IMMERSIVE_SCRIPTS 常量里，必须走缓存） */
  const st = appData.immersiveFocus;
  if (st && st.script && idEq(st.script.id, id)) return st.script;
  /* 内置剧本库 */
  const fixed = IMMERSIVE_SCRIPTS.find(function (s) {
    return idEq(s.id, id);
  });
  if (fixed) return fixed;
  /* 用户导入的剧情副本（独立存储，见 01-data.js） */
  const imp = importedScriptById(id);
  return imp ? imp.script : null;
}
function immersiveIsActive() {
  return !!(appData.immersiveFocus && appData.immersiveFocus.active);
}
/* 固定剧本池 = 内置 5 本 + 用户导入副本（让导入的剧情能参与 40% 固定池抽卡） */
function immersiveFixedPool() {
  const imp = getImportedScriptObjects();
  return IMMERSIVE_SCRIPTS.concat(imp);
}
/* 随机剧本指纹：主题 + 情节模式 + 关键变量取值 → 用做随机去重（避免近期重复剧情） */
function randomScriptFingerprint(story) {
  try {
    const ctx = story.context || {};
    const keys = Object.keys(ctx).sort();
    const parts = keys.map(function (k) {
      return k + '=' + ctx[k];
    });
    return story.theme.themeName + ':' + story.pattern.patternName + ':' + parts.join(',');
  } catch (e) {
    return '';
  }
}
/* 随机抽剧本：默认 60% 随机生成 / 40% 抽固定剧本库（含导入副本）；
   固定与随机的比例可在「设置 → 沉浸式专注 → 剧本抽取」里自行调节（immersiveFocus.fixedChance），
   固定池抽取时自动避开最近抽到过的固定副本；随机剧本也按主题+情节+内容指纹去重，
   尽量避免近期重复体验 */
function immersiveFixedChance() {
  const st = appData.immersiveFocus || {};
  const v = typeof st.fixedChance === 'number' ? st.fixedChance : 0.4;
  /* 固定上限 60%，保底 40% 走随机副本 */
  return Math.max(0, Math.min(0.6, v));
}
function immersivePickRandomScript() {
  const st = appData.immersiveFocus || {};
  if (!Array.isArray(st.recentRandom)) st.recentRandom = [];
  if (Math.random() >= immersiveFixedChance()) {
    /* 随机剧本去重：最多重试 8 次，避免与最近抽到过的随机剧情撞车 */
    let story = null;
    for (let i = 0; i < 8; i++) {
      const cand = generateStory();
      const sig = randomScriptFingerprint(cand);
      if (!sig || st.recentRandom.indexOf(sig) < 0) {
        story = cand;
        break;
      }
    }
    if (!story) story = generateStory();
    const sig2 = randomScriptFingerprint(story);
    if (sig2) {
      st.recentRandom.push(sig2);
      if (st.recentRandom.length > 8) st.recentRandom.shift();
    }
    saveData();
    return buildRandomScript(story);
  }
  let pool = immersiveFixedPool();
  if (!pool.length) return null;
  if (!Array.isArray(st.recentFixed)) st.recentFixed = [];
  /* 先剔除最近抽到过的固定副本，避免反复抽到同一本；若最近几本都抽遍（池小），
     至少兜底排除「上一本」，保证不会连续抽到同一本（池只有 1 本时除外） */
  const banned = {};
  st.recentFixed.forEach(function (id) {
    banned[id] = true;
  });
  let fresh = pool.filter(function (s) {
    return !banned[s.id];
  });
  if (!fresh.length && st.recentFixed.length && pool.length > 1) {
    const lastId = st.recentFixed[st.recentFixed.length - 1];
    fresh = pool.filter(function (s) {
      return s.id !== lastId;
    });
  }
  if (fresh.length) pool = fresh;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  /* 记住这次抽中的固定副本 id（环形队列，最多记 8 个最近） */
  st.recentFixed = st.recentFixed.filter(function (id) {
    return id !== pick.id;
  });
  st.recentFixed.push(pick.id);
  if (st.recentFixed.length > 8) st.recentFixed.shift();
  saveData();
  return pick;
}
/* 用户点「进入冒险」：缓存剧本对象并初始化冒险状态（script 对象持久化，刷新后随机剧本可继续） */
function immersiveBeginAdventure(script) {
  const st = appData.immersiveFocus;
  st.script = script;
  st.active = true;
  st.scriptId = script.id;
  st.chapter = 0;
  st.events = [];
  st.consecutiveFails = 0;
  st.badEnding = false;
  st.ended = false;
  st.lastAdvanceAt = 0; /* 上一章完成时刻：0=还没完成过章节，不参与超时判定 */
  st.startedAt = Date.now();
  st.focusSeconds = 0;
  st.fear = 0;
  st.items = [];
  st.ending = null;
  saveData();
  renderImmersiveProgress();
}
/* 每个番茄结算后推进冒险：full=章节成功；half/incomplete=未达标（剧情继续或触发 Bad Ending） */
function immersiveOnTomatoSettled(type) {
  const st = appData.immersiveFocus;
  if (!st || !st.active) return;
  st.focusSeconds += timerState.effectiveSeconds || 0;
  const script = getImmersiveScript(st.scriptId);
  if (!script) return;
  const ch = script.chapters[Math.min(st.chapter, script.chapters.length - 1)];
  const isFinal = st.chapter >= IMMERSIVE_CHAPTER_NAMES.length - 1;
  if (type === 'full') {
    st.consecutiveFails = 0;
    st.events.push({ chapter: st.chapter, success: true, text: ch.success || '完成「' + ch.title + '」' });
    if (ch.voice) showImmersiveVoiceLine(ch.voice);
    /* 紧急事件结算：本章保持专注 → 事件成功 */
    resolveImmersiveLiveEvent(true);
    if (isFinal) {
      immersiveFinish('perfect');
    } else {
      /* 第 3 章成功：恐惧值 +10（剧情设计，终章前的张力） */
      if (st.chapter === 2) st.fear += 10;
      st.chapter++;
      renderImmersiveProgress();
    }
  } else {
    /* 【结局分档：按「坚持到第几章」判定】
       · 第 1~2 章内连续 2 次未完成 → bad（开局就没撑住，重置重来）
       · 第 3 章连续崩 / 终章未达标 → fail（撑过大半倒在中后段，温柔收尾不重置）
       · 4 章全部达成 → perfect
       · half（半个🍅）= 轻失败，不累计崩盘阈值
       若要改成「任意位置连续崩都 bad」：把下面 if(st.chapter<=1) 改为 if(true) */
    const _heavy = type === 'incomplete';
    if (_heavy) st.consecutiveFails++;
    st.events.push({ chapter: st.chapter, success: false, text: ch.fail || '「' + ch.title + '」行动失败' });
    /* 紧急事件结算：本章未达标 → 事件失败 */
    resolveImmersiveLiveEvent(false);
    if (isFinal) {
      immersiveFinish('fail'); /* 终章未达标 → fail（最后一步差口气） */
    } else if (_heavy && st.consecutiveFails >= IMMERSIVE_MAX_CONSECUTIVE_FAILS) {
      if (st.chapter <= 1) {
        immersiveTriggerBadEnding(); /* 第 1~2 章内连续崩 → bad 开局崩 */
      } else {
        immersiveFinish('fail'); /* 第 3 章崩 → fail（不重置） */
      }
    } else {
      /* 单次失败：负面状态，剧情继续 */
      if (st.chapter === 2) st.fear += 10;
      st.chapter++;
      renderImmersiveProgress();
      showImmersiveVoiceLine('❌ ' + ch.fail);
    }
  }
  /* 冒险仍进行中 → 刷新「上一章完成时间」。perfect/fail/bad 结算会把 active 置 false，不会续期 */
  if (st && st.active) st.lastAdvanceAt = Date.now();
}
/* 【记忆感】随机剧本完结（完美/失败/坏结局）写一条冒险传记：复用现有「传记」页展示，不新增页面、不加新存储结构 */
function recordRandomAdventureBio(script, ending) {
  try {
    if (!script || !script.id || script.id.indexOf('rnd_') !== 0) return;
    const _names = { perfect: '完美结局', fail: '失败结局', bad: '坏结局' };
    const _sec = (script.endings || {})[ending] || {};
    bioListRef().unshift({
      date: getTodayStr(),
      key: 'adv_random_' + script.id,
      title: '🎲 冒险：' + (script.series || '随机剧本'),
      text: '结局：' + (_names[ending] || ending) + ' · ' + (_sec.title || ''),
      edited: false
    });
    saveData();
  } catch (e) { if (window.__silent) window.__silent(e, '01f:recordRandomAdventureBio'); }
}
/* 冒险结算（终章完成或失败）：active=false、记录结局、解锁成就、弹总结 */
function immersiveFinish(ending) {
  const st = appData.immersiveFocus;
  const script = getImmersiveScript(st.scriptId);
  st.active = false;
  st.ending = ending;
  st.ended = true;
  if (ending === 'perfect' && script && script.endings.perfect.achievementId) {
    immersiveUnlockAchievement(script.endings.perfect.achievementId, script.endings.perfect.achievement);
  }
  if (script) recordRandomAdventureBio(script, ending);
  saveData();
  renderImmersiveProgress();
  if (script) showImmersiveSummary(script, ending);
}
/* 成就解锁：写入沉浸存档 + 全局成就列表 + 通知 */
function immersiveUnlockAchievement(id, name) {
  const st = appData.immersiveFocus;
  if (!st.unlockedAchievements) st.unlockedAchievements = [];
  if (st.unlockedAchievements.indexOf(id) >= 0) return;
  st.unlockedAchievements.push(id);
  if (appData.unlockedAchievements.indexOf(id) < 0) appData.unlockedAchievements.push(id);
  saveData();
  setTimeout(function () {
    UIFX.showRankFeedback('🏅 成就解锁：' + name + '！');
  }, 800);
}
/* 沉浸式冒险连续性约束：上一章完成后超过 bufferTime（默认 30 分钟）才开始下一章 →
   冒险视为「搁浅中断」，自动解锁坏结局（四个番茄必须连续推进；普通番茄轮次逻辑不受影响）。
   仅冒险 active 且已有推进(chapter>0) 时判定；老存档无 lastAdvanceAt 则跳过不误伤。 */
function immersiveCheckStale() {
  const st = appData.immersiveFocus;
  if (!st || !st.active || st.ended) return false;
  if (!st.lastAdvanceAt || !st.chapter) return false;
  const buf = appData.settings && Number(appData.settings.bufferTime) > 0 ? Number(appData.settings.bufferTime) : 30;
  const gap = (Date.now() - st.lastAdvanceAt) / 60000;
  if (gap > buf) {
    UIFX.showToast(
      '⏳ 距上一章已超过 ' + Math.round(gap) + ' 分钟（>' + buf + ' 分钟）\n冒险必须连续推进，已解锁坏结局',
      true
    );
    immersiveTriggerBadEnding();
    return true;
  }
  return false;
}
/* 连续未达标达到阈值：Bad Ending（需重置进度） */
function immersiveTriggerBadEnding() {
  const st = appData.immersiveFocus;
  const script = getImmersiveScript(st.scriptId);
  st.active = false;
  st.badEnding = true;
  st.ended = true;
  if (script) recordRandomAdventureBio(script, 'bad');
  saveData();
  renderImmersiveProgress();
  if (script) showImmersiveBadEnding(script);
}
/* 重置冒险进度（Bad Ending「重新开始」/ 总结「再来一轮」） */
function immersiveReset() {
  const st = appData.immersiveFocus;
  st.active = false;
  st.scriptId = null;
  st.chapter = 0;
  st.events = [];
  st.consecutiveFails = 0;
  st.badEnding = false;
  st.ended = false;
  st.startedAt = 0;
  st.focusSeconds = 0;
  st.fear = 0;
  st.items = [];
  st.ending = null;
  st.script = null;
  saveData();
  renderImmersiveProgress();
}
