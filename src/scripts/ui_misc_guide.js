/*
 * 函数索引（TOC）：getGuidePool/_gMix/renderEncourage/getTreeTitle/renderTimerTree/initTimerTreeDrag/onDown/onMove/onUp/toggleTreeCompanion/timerTreeTalk
 */
// @layer: L1
/* ============================================================
 * ui_misc_guide.js · 由 ui_misc.js 第 1329–1764 行连续段拆出（纯移动，不改逻辑）
 * 职责：每日引导语池 / 树伴渲染与拖拽 / 树伴皮肤互动
 * ============================================================ */
const GUIDE_WORD_PHASES = [
  /* 第一阶段 · 基础引导（累计活跃 ≤3 天可见，12 条） */
  [
    '点击“开始”，你的第一个番茄就在路上了。',
    '每完成一个番茄，你的树就长大一点。',
    '计划页可以添加今日任务，番茄会关联任务进度。',
    '每日任务完成目标，段位星就会上升。',
    '金币可以买装饰、场景、皮肤和道具。',
    '设置页可以导出/导入数据，建议定期备份。',
    '统计页有年度热力图，可以看到你一年的专注轨迹。',
    '习惯每天打卡，连续天数会累计成长点。',
    '在树界面勾选开关，你的树就会来到计时页右下角陪你专注，可拖动、可点击互动。',
    '沉浸式专注开启后，每次开始都会抽一张角色卡。',
    '赛季每 3 个月结算一次，段位会重置回退。',
    '蓝调模式在设置里可以开启，晚上用不刺眼。'
  ],
  /* 第二阶段 · 进阶引导（累计活跃 4 天起叠加，8 条） */
  [
    '传记会自动记录你的里程碑，也可以手动编辑。',
    '不同树种有不同外观和阶段，可以随时切换。',
    '极简模式会隐藏种树和段位，回归纯粹计时。',
    '赌注可以加星，但有风险，谨慎选择。',
    '专注记录可以补记、编辑、删除，随时完善。',
    '子任务和习惯打卡都可以在计时界面同步勾选。',
    '日历总览可以按月份查看你的专注记录。',
    '你可以导入自己的剧本，在设置页可以找到入口。'
  ],
  /* 第三阶段 · 深度引导（累计活跃 8 天起叠加，10 条） */
  [
    '树枯死了别慌，可以免费重种，也可以用商店的复活石复活（600 金币）。',
    '世界树满级后，每 50 点会长一圈年轮。',
    '当天专注超过 10 个番茄，可以获得一次保星机会。',
    '保护卡可以防止连续天数断裂，建议提前买。',
    '改名卡可以给小树改名字，每张只能用一次。',
    '年度专注地图显示 365 天的每一天，看看你走过的日子。',
    '4 个番茄 = 一章冒险，连续完成才能看到结局。',
    '事件失败不会直接结束，但会影响结局走向。',
    '随机剧本会记录在传记页，可以回头翻看你的冒险。',
    '数据体检可以修复异常值，放心使用。'
  ],
  /* 第四阶段 · 成就引导（累计活跃 30 天以上叠加，10 条） */
  [
    '成长图鉴集齐 9 阶段，达成“万物园丁”成就。',
    '连续 7 天浇水，获得露珠徽章，纯纪念品。',
    '累计 100 天有专注记录，解锁“百日坚持”成就。',
    '单日完成 16 个番茄，解锁“极限日”成就。',
    '随机剧本冒险想编多久编多久，随时能来一局新的。',
    '段位达到荣耀，计时器会带上黑金荣耀特效。',
    '点亮全部战标，你就是“独孤求败”。',
    '传记写满了 50 条，回看时你会感谢现在的自己。',
    '年度专注地图越填越满，那是你走过的路。',
    '这个番茄钟没有终点，你走到哪，它陪你到哪。'
  ]
];
/* 按累计活跃天数（有专注记录的日期去重数，与「百日坚持」成就同口径）返回当前可用引导词池（累积叠加） */
function getGuidePool() {
  let ad = 0;
  try {
    ad = getStatsCache().activeDays || 0;
  } catch (e) {
    ad = 0;
  }
  const P = GUIDE_WORD_PHASES;
  let pool = P[0].slice();
  if (ad >= 4) pool = pool.concat(P[1]);
  if (ad >= 8) pool = pool.concat(P[2]);
  if (ad > 30) pool = pool.concat(P[3]);
  return pool;
}
/* 引导词选取的雪崩混淆：种子微变（如今日记录数 +1）→ 选取结果大幅轮换 */
function _gMix(x) {
  x ^= x >>> 16;
  x = Math.imul(x, 2246822519);
  x ^= x >>> 13;
  x = Math.imul(x, 3266489917);
  x ^= x >>> 16;
  return x >>> 0;
}
function renderEncourage() {
  const C = getStatsCache();
  const today = C.today;
  const full = C.tb.full;
  const minutes = C.tb.minutes;
  const interrupted = C.tb.int;
  const totalTomatoes = C.totalFull;
  const streak = C.streak;
  const periodNames = ['早晨(6-12点)', '下午(12-18点)', '晚上(18-24点)', '深夜(0-6点)'];
  let bestPeriod = -1,
    bestCount = 0;
  for (let p = 0; p < 4; p++) {
    let cnt = 0;
    for (let wd = 0; wd < 7; wd++) cnt += C.heat[wd][p];
    if (cnt > bestCount) {
      bestCount = cnt;
      bestPeriod = p;
    }
  }
  const achievements = getAchievements();
  const unlockedCount = achievements.filter(a => a.unlocked).length;
  /* 每日一语文案库（按日期种子当日固定，跨天自动换新） */
  const daySeed = (function () {
    const t = getTodayStr();
    let h = 0;
    for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0;
    return h;
  })();
  const pick = function (arr) {
    return arr[daySeed % arr.length];
  };
  /* ===== 功能引导混合：40% 概率改显功能引导词（不绑定触发条件、不存储状态）。
   种子=日期种子+今日专注记录数 → 打开 App 固定一条，每完成一次专注换一条，当天内同一进度下不跳变 */
  const _gN = C.tb.full + C.tb.half + C.tb.incomplete;
  const _gSeed = (daySeed * 31 + _gN) >>> 0;
  if (_gSeed % 100 < 40) {
    const _pool = getGuidePool();
    const _gw = _pool[_gMix(_gSeed) % _pool.length];
    const _gel = document.getElementById('encourageText');
    if (_gel) _gel.textContent = '💬 ' + _gw;
    return;
  }
  const L_start = [
    '今天还没种下第一颗番茄，现在开始，永远不晚。',
    '空白的今天，是最好的画布。开始画吧。',
    '拖延的按钮就在那里，但你也可以按下「开始」。',
    '一个番茄 25 分钟，先搞定最不想做的那件事。',
    '现在的你，只差一次「开始」。',
    '别想太多，先种一个番茄再说。',
    '万事开头难，但开头只需要 25 分钟。'
  ];
  const L_general = [
    '番茄不会辜负每一个认真的人。',
    '每一颗番茄，都是你写给未来的信。',
    '专注是一种天赋，更是一种练习。',
    '先专注 25 分钟，再考虑要不要继续。',
    '把大目标切成番茄，一口一口吃掉。',
    '现在的专注，是为了以后的从容。',
    '你比你以为的，更能坚持。',
    '认真做一件事的时候，时间会为你让路。',
    '慢慢来，比较快。',
    '专注的人，运气都不会太差。'
  ];
  const L_done = [
    '今天已完成 ' + full + ' 个番茄，状态很棒，继续保持！',
    '专注起来的你，连番茄都在为你加油。',
    '今天的你，已经赢过了大多数。',
    '保持这个节奏，目标就在前方。',
    '每一颗番茄都算数，今天真棒。'
  ];
  const L_streak = [
    '你已经连续专注 ' + streak + ' 天了，坚持比什么都珍贵！',
    '连续 ' + streak + ' 天，习惯的复利正在悄悄改变你。',
    '别人看的是天数，你攒的是底气。',
    '连续 ' + streak + ' 天不断档，这份稳定已是稀缺品。'
  ];
  const L_night = [
    '夜深了还在专注的你，记得也心疼一下自己。',
    '凌晨的努力很珍贵，但睡眠也是生产力。',
    '熬夜种番茄可以，别熬坏了身体这块田。',
    '如果今天到此为止，你也已经很棒了。',
    '夜深人静，最适合把今天收尾。'
  ];
  const L_master = [
    '累计 ' + totalTomatoes + ' 颗番茄的沉淀，你已是专注老手。',
    '熟能生巧，你早已深谙专注之道。',
    totalTomatoes + ' 颗番茄，这就是你的护城河。'
  ];
  const L_humor = [
    '番茄红了，你变强了。',
    '一颗番茄下肚，烦恼 -25 分钟。',
    '专注会传染，先从你开始。',
    '别人在刷手机，你在种番茄，格局打开了。',
    '今日份番茄，香！'
  ];
  let line = '';
  const hour = new Date().getHours();
  if (full === 0) {
    line = pick(L_start);
  } else if (hour >= 0 && hour < 6) {
    line = pick(L_night);
  } else if (streak >= 3) {
    line = pick(L_streak);
  } else if (totalTomatoes >= 100) {
    line = pick(L_master);
  } else if (full >= 3) {
    line = pick(L_done);
  } else if (full === 1) {
    line = pick(L_humor);
  } else {
    line = pick(L_general);
  }
  /* 拼一个动态小尾巴：当天数据 + 成就进度 */
  let tail = '';
  if (full > 0 && hour < 18 && bestPeriod >= 0 && bestCount > 0 && full >= 2) {
    tail = ' · 高效时段：' + periodNames[bestPeriod];
  } else if (unlockedCount >= 1) {
    tail = ' · 成就 ' + unlockedCount + '/' + achievements.length;
  }
  /* 番茄树动态尾巴 */
  if ((appData.tree.peakPoints || 0) >= 10) {
    const ts = getTreeStage(appData.tree.points);
    tail = ' · ' + ts.emoji + ' ' + ts.name + '阶段';
  }
  const el = document.getElementById('encourageText');
  if (el) el.textContent = '💬 ' + line + tail;
}
function getTreeTitle(peak) {
  peak = peak || 0;
  for (let i = TREE_TITLES.length - 1; i >= 0; i--) {
    if (peak >= TREE_TITLES[i].min) return TREE_TITLES[i];
  }
  return TREE_TITLES[0];
}
/* ===== 计时页陪伴树 ===== */
function renderTimerTree() {
  let box = document.getElementById('timerTreeCompanion');
  if (!box) return;
  let sid = appData.tree.timerTreeSpecies || '';
  let on = !!sid && !!TREE_SPECIES[sid];
  box.style.display = on ? 'block' : 'none';
  if (!on) return;
  /* 恢复位置 */
  let pos = appData.tree.timerTreePos;
  if (pos && typeof pos.x === 'number') {
    box.style.left = pos.x + 'px';
    box.style.top = pos.y + 'px';
    box.style.bottom = 'auto';
    box.style.right = 'auto';
  }
  /* 初始化拖动（只绑一次） */
  if (!box._dragBound) {
    initTimerTreeDrag(box);
    box._dragBound = true;
  }
  let sp = TREE_SPECIES[sid] || TREE_SPECIES.tomato;
  let wasSpecies = appData.tree.species;
  appData.tree.species = sid;
  let stages = getCurrentTreeStages();
  let stage = getTreeStage(appData.tree.points || 0);
  appData.tree.species = wasSpecies;
  let emojiEl = document.getElementById('timerTreeEmoji');
  if (emojiEl) emojiEl.textContent = appData.tree.dead ? '🥀' : stage.emoji;
  let nameEl = document.getElementById('timerTreeName');
  if (nameEl) {
    if (appData.tree.dead) {
      nameEl.textContent = '枯死的树 · 待处理';
    } else {
      let _nm = treeDisplayName(sid);
      nameEl.textContent = _nm ? sp.name + ' · ' + _nm : sp.name + ' · ' + stage.name;
    }
  }
}
/* 陪伴树拖动 */
function initTimerTreeDrag(box) {
  let inner = document.getElementById('timerTreeInner');
  if (!inner) return;
  let dragging = false,
    moved = false,
    startX,
    startY,
    origLeft,
    origTop;
  function onDown(e) {
    /* 点击右上角 （关闭陪伴）时不启动拖动/说话 */
    if (e.target && (e.target.id === 'timerTreeClose' || e.target.className === 'timer-tree-close')) return;
    let pt = e.touches ? e.touches[0] : e;
    dragging = true;
    moved = false;
    startX = pt.clientX;
    startY = pt.clientY;
    let rect = box.getBoundingClientRect();
    let prect = box.parentNode.getBoundingClientRect();
    origLeft = rect.left - prect.left;
    origTop = rect.top - prect.top;
    box.style.bottom = 'auto';
    box.style.right = 'auto';
    box.style.left = origLeft + 'px';
    box.style.top = origTop + 'px';
    box.classList.add('dragging');
    e.preventDefault();
  }
  function onMove(e) {
    if (!dragging) return;
    let pt = e.touches ? e.touches[0] : e;
    let dx = pt.clientX - startX,
      dy = pt.clientY - startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
    let prect = box.parentNode.getBoundingClientRect();
    let nx = origLeft + dx,
      ny = origTop + dy;
    /* 限制在父容器内 */
    nx = Math.max(0, Math.min(nx, prect.width - box.offsetWidth));
    ny = Math.max(0, Math.min(ny, prect.height - box.offsetHeight));
    box.style.left = nx + 'px';
    box.style.top = ny + 'px';
    e.preventDefault();
  }
  function onUp(e) {
    if (!dragging) return;
    dragging = false;
    box.classList.remove('dragging');
    if (moved) {
      /* 保存位置 */
      let prect = box.parentNode.getBoundingClientRect();
      let rect = box.getBoundingClientRect();
      appData.tree.timerTreePos = { x: rect.left - prect.left, y: rect.top - prect.top };
      saveData();
    } else {
      /* 没移动=点击，触发说话 */
      timerTreeTalk();
    }
  }
  inner.addEventListener('mousedown', onDown);
  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
  inner.addEventListener('touchstart', onDown, { passive: false });
  document.addEventListener('touchmove', onMove, { passive: false });
  document.addEventListener('touchend', onUp);
}
function toggleTreeCompanion(on) {
  if (on) {
    if (appData.tree.dead) {
      showToast('🥀 树已枯死，先到种植养成页重种或复活');
      let cb2 = document.getElementById('treeCompanionToggle');
      if (cb2) cb2.checked = false;
      return;
    }
    if ((appData.tree.points || 0) < 40) {
      showToast('需要进化到小树(40🍅)才能开启陪伴');
      let cb = document.getElementById('treeCompanionToggle');
      if (cb) cb.checked = false;
      return;
    }
    var _revertCompanion = function () {
      let cb3 = document.getElementById('treeCompanionToggle');
      if (cb3) cb3.checked = false;
    };
    var _doEnable = function () {
      appData.tree.timerTreeSpecies = appData.tree.species || 'tomato';
      showToast('已设为计时页陪伴树：' + TREE_SPECIES[appData.tree.timerTreeSpecies].name);
      saveData();
      renderTreeSection();
      renderTimerTree();
    };
    var _companionMsg =
      '开启后，' +
      TREE_SPECIES[appData.tree.species || 'tomato'].name +
      '将出现在计时页右下角陪伴你（可拖动、可点击互动、右上角 ✕ 随时关闭）。确定开启吗？';
    if (typeof window.rsAsk === 'function') window.rsAsk(_companionMsg, { title: '开启陪伴' }, _doEnable, _revertCompanion);
    else if (confirm(_companionMsg)) _doEnable();
    else _revertCompanion();
    return;
  } else {
    appData.tree.timerTreeSpecies = '';
    showToast('已取消陪伴');
  }
  saveData();
  renderTreeSection();
  renderTimerTree();
}
function timerTreeTalk() {
  let v = document.getElementById('timerTreeEmoji');
  if (v) {
    v.classList.remove('growing');
    void v.offsetWidth;
    v.classList.add('growing');
    setTimeout(function () {
      v.classList.remove('growing');
    }, 600);
  }
  let tr = appData.tree;
  let today = getTodayStr();
  /* 今日首次触碰陪伴树 → 送 5 金币（中吉运势翻倍） */
  let touchBonus = getFortune() && getFortune().buff && getFortune().buff.touch ? getFortune().buff.touch : 5;
  if (tr.lastTouchBonusDate !== today) {
    tr.lastTouchBonusDate = today;
    saveData();
    let _b = document.getElementById('timerTreeBubble');
    if (_b) {
      _b.textContent = '主人来看我啦～送你 ' + touchBonus + ' 金币 💰 明天再来哦';
      _b.style.opacity = '1';
      clearTimeout(_b._t);
      _b._t = setTimeout(function () {
        _b.style.opacity = '0';
      }, 2600);
    }
    showGift('🌱 今日首次触碰植物，小树开心地送你', touchBonus);
    return;
  }
  let hour = new Date().getHours();
  let st = getTreeStage(tr.points || 0);
  let msg;
  let companionSid = tr.timerTreeSpecies || tr.species || 'tomato';
  if (tr.lastWaterDate !== today) {
    msg = '该浇水啦💧 我有点渴了~';
  } else if (hour < 6) {
    msg = pickTalk(TREE_TALKS_TIME.midnight);
  } else if (hour < 9) {
    msg = pickTalk(TREE_TALKS_TIME.morning);
  } else if (hour < 12) {
    msg = pickTalk(TREE_TALKS_TIME.am);
  } else if (hour < 14) {
    msg = pickTalk(TREE_TALKS_TIME.noon);
  } else if (hour < 17) {
    msg = pickTalk(TREE_TALKS_TIME.afternoon);
  } else if (hour < 22) {
    msg = timedTalk(hour, companionSid);
  } /* 原 <19/<22 两分支行为相同，合并 */ else if (st && st.name === '种子') {
    msg = '浇浇水，我就能发芽🌱';
  } else if (st && st.name === '小树') {
    msg = '我已经能陪你一起专注啦🌳';
  } else if (st && st.name === '大树') {
    msg = '大树陪伴计划启动🌲 一起加油！';
  } else {
    msg = timedTalk(hour, companionSid);
  }
  /* 喂食后当天：陪伴树也会再口头感谢一次 */
  if (_feedThanksLeft > 0 && tr.lastFeedDate === getTodayStr()) {
    _feedThanksLeft--;
    msg = FEED_THANKS_TALKS[Math.floor(Math.random() * FEED_THANKS_TALKS.length)];
  }
  /* 大凶运势：毒舌模式 */
  if (getFortune() && getFortune().buff && getFortune().buff.dark && Math.random() < 0.4) {
    msg = TREE_DARK_TALKS[Math.floor(Math.random() * TREE_DARK_TALKS.length)];
  }
  let b = document.getElementById('timerTreeBubble');
  if (b) {
    b.textContent = msg;
    b.style.opacity = '1';
    clearTimeout(b._t);
    b._t = setTimeout(function () {
      b.style.opacity = '0';
    }, 2600);
  }
}
/* ===== 自定义皮肤（树背景 / 计时器壁纸 / 皮肤商店，32 个函数）已迁至 ui_skin.js（回退见该文件头注释）===== */
/* 宝箱弹出与开奖 */