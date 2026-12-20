// @layer: L1
/* ============================================================
 * 01e5G · 番茄树 · 成长元信息渲染（2026-12 · 自 ui_tree.js 拆出）
 * 职责：树每日任务 / 浇水露珠徽章 / 成长进度与 9 阶天梯 / 果实收集 /
 *       成长图鉴 / 里程碑档案 / 年轮封林等条件模块的统一刷新入口
 * 归位：2026-12 按 S3「夜森林」改版把 renderTreeGrowthMeta 从 ui_tree.js 原样迁出
 *       （原文件 1930 行基线只准降，新增 21 行顶破棘轮）
 * 函数索引（TOC）：renderTreeGrowthMeta/toggleTreeMilestones
 * ============================================================ */

function renderTreeGrowthMeta() {
  const points = appData.tree.points;
  const species = appData.tree.species || 'tomato';
  const stages = getCurrentTreeStages();
  const stage = getTreeStage(points);
  const nextStage = stages.find(s => s.min > points);
  const title = getTreeTitle(appData.tree.peakPoints || 0);
  const album = ensureTreeAlbum();
  /* 树种图鉴：5 棵树各自的 9 阶收集 */
  renderSpeciesAlbum();
  /* 陪伴开关状态：当前树种===陪伴树种时勾选，小树阶段(40🍅)以下或枯死时禁用 */
  const cb = document.getElementById('treeCompanionToggle');
  if (cb) {
    const canCompanion = (appData.tree.points || 0) >= 40 && !appData.tree.dead;
    cb.checked = !appData.tree.dead && (appData.tree.timerTreeSpecies || '') === species;
    cb.disabled = !canCompanion;
    const lbl = document.getElementById('treeCompanionLabel');
    if (lbl) {
      lbl.style.opacity = canCompanion ? '1' : '0.5';
      lbl.title = appData.tree.dead
        ? '树已枯死，重种或复活后才能开启陪伴'
        : canCompanion
          ? '勾选后这棵树会去计时页陪伴你'
          : '需要进化到小树(40🍅)才能开启陪伴';
    }
  }
  /* 树龄（陪伴天数）：长线主轴，先于年轮画。
     跨周年时顺带结一次「年度回顾」（幂等：同一年只写一条）。 */
  renderTreeAgeLine();
  checkTreeAnnual();
  /* 年轮（满级后无限成长目标） */
  const stars = getEternalStars(points);
  const esEl = document.getElementById('treeEternalStars');
  if (esEl) {
    if (stars > 0) {
      esEl.style.display = '';
      esEl.innerHTML = treeEternalStarsHtml(stars); /* 年轮 HTML 构建提顶层 helper */
    } else {
      esEl.style.display = 'none';
    }
  }
  /* 封树成林入口 + 林地（超长线收藏：养到「永恒树心」后可以封存，开启新的一代） */
  renderTreeSealBtn();
  renderTreeGrove();
  renderTreeLifeLog();
  /* 浇水按钮 + 露珠徽章 */
  const today = getTodayStr();
  const wb = document.getElementById('treeWaterBtn');
  if (wb) {
    if (appData.tree.dead) {
      wb.textContent = '🥀 已枯死';
      wb.disabled = true;
      wb.classList.add('done');
    } else {
      /* 复活/重种后必须把 disabled 复位：只置 true 不置 false，
         会让按钮在同一会话里永远点不动（刷新才恢复）——「复活后无法浇水」的真因 */
      wb.disabled = false;
      const watered = appData.tree.lastWaterDate === today;
      wb.textContent = watered ? '💧 今日已浇' : '💧 浇水';
      wb.classList.toggle('done', watered);
    }
  }
  const dc = document.getElementById('treeDewCount');
  if (dc)
    dc.innerHTML =
      '<b>💧 露珠徽章 ×' +
      (appData.tree.dewBadges || 0) +
      (appData.tree.waterStreak ? ' · 连续浇水 <i>' + appData.tree.waterStreak + '</i> 天' : '') +
      '</b><span>连续 7 天再得 1 颗 · 明天再来</span>';
  /* 每日任务条（自动发放，显示进度） */
  const dt = checkTreeDailyTasks();
  const taskEl = document.getElementById('treeDailyTasks');
  if (taskEl) {
    const waterDone = appData.tree.lastWaterDate === today;
    const full1Done = countTomatoPoints(today) >= 1;
    const ptsDone = countTomatoPoints(today) >= 3;
    const rw = (dt && dt.rewarded) || [];
    const mk = function (done, label, rewarded) {
      return (
        '<div class="tree-task s3-task' +
        (done ? ' done' : '') +
        (rewarded ? ' got' : '') +
        '"' +
        (rewarded ? ' title="已领奖"' : ' title="完成可得 ' + COIN_DAILYTASK_REWARD + ' 金币"') +
        '>' +
        '<span class="s3-tk' + (done ? ' on' : '') + '">' + (done ? '✓' : '') + '</span>' +
        '<p class="tree-task-name">' + label + '</p>' +
        '<b class="tree-task-coin' + (rewarded ? ' got' : '') + '">' +
        (rewarded ? '✅ 已领 +' : '+') + COIN_DAILYTASK_REWARD + '🪙</b>' +
        '</div>'
      );
    };
    const doneN = (waterDone ? 1 : 0) + (full1Done ? 1 : 0) + (ptsDone ? 1 : 0);
    taskEl.innerHTML =
      '<div class="s3-ct tree-task-title"><h4>📋 树每日任务</h4><span>' + doneN + ' / 3 · 完成自动发</span></div>' +
      mk(waterDone, '浇水', rw.includes('water')) +
      mk(full1Done, '1 个番茄', rw.includes('full1')) +
      mk(ptsDone, '3 个番茄', rw.includes('pts3'));
  }
  /* 进度 + 里程碑刻度（25%/50%/75%）· 三分支文案计算提 calcTreeProgressText
     S3 主卡：宋体大数字 + 进度条 + 9 阶天梯（阶段名一律取 SPECIES_STAGES，不写死） */
  const _prog = calcTreeProgressText(points, stage, nextStage, appData.tree.dead, appData.tree.deadDate, stars);
  const tp = document.getElementById('treeProgress');
  if (tp) {
    let needHtml = escapeHtml(_prog.progressText);
    if (nextStage && !appData.tree.dead) {
      needHtml =
        '下一阶段「' + escapeHtml(nextStage.name) + '」<b>还差 ' +
        Math.max(1, Math.ceil(nextStage.min - points)) + ' 🍅</b>';
    } else if (!appData.tree.dead) {
      needHtml = '<b>' + escapeHtml(_prog.progressText) + '</b>';
    }
    tp.innerHTML = '<div class="s3-bigrow"><div class="s3-big"><b>' + points + '</b><small>' +
      (nextStage ? '/ ' + nextStage.min + ' 🍅' : '🍅') + '</small></div><div class="s3-need">' + needHtml + '</div></div>';
  }
  const gt = document.getElementById('treeGrowTip');
  if (gt) {
    gt.textContent = appData.tree.dead
      ? '🥀 树已枯死 · 重种或复活后重新积累'
      : (points >= 40
        ? '🌳 累计种出 40 个 🍅，小树就会到计时界面陪你（已达成）'
        : '🌳 累计种出 40 个 🍅，小树就会到计时界面陪你（还差 ' + (40 - points) + ' 🍅）');
  }
  const tpf = document.getElementById('treeProgressFill');
  if (tpf) tpf.style.width = _prog.pct + '%';
  const ladder = document.getElementById('treeLadder');
  if (ladder) ladder.innerHTML = stages.map(function (s) { return '<span class="s3-step' + (points >= s.min ? ' on' : '') + (s === stage ? ' cur' : '') + '"><i></i><span>' + escapeHtml(s.name) + '</span></span>'; }).join('');
  /* 枯死操作区显示 */
  const deadActions = document.getElementById('treeDeadActions');
  if (deadActions) deadActions.style.display = appData.tree.dead ? 'block' : 'none';
  /* 进度条 25/50/75 刻度 */
  const wrap = document.querySelector('.tree-progress-wrap');
  if (wrap) {
    wrap.querySelectorAll('.tree-tick').forEach(function (t) {
      t.remove();
    });
    [25, 50, 75].forEach(function (q) {
      const tk = document.createElement('div');
      tk.className = 'tree-tick';
      tk.style.left = q + '%';
      wrap.appendChild(tk);
    });
  }
  /* 果实区域：纯展示，每进化一个阶段获得1个🍅 */
  const fruitDisplay = document.getElementById('treeFruitDisplay');
  if (fruitDisplay) {
    const fc = Math.max(0, Math.min(8, appData.tree.fruitCount || 0));
    let slots = '';
    for (let fi = 0; fi < 8; fi++) {
      slots += fi < fc ? '<i class="on">🍅</i>' : '<i class="off"></i>';
    }
    fruitDisplay.innerHTML =
      '<div class="s3-fruits">' + slots + '</div>' +
      '<div class="s3-tip">每次进化到新阶段 +1 个（纯纪念）</div>';
  }
  const fp = document.getElementById('treeFruitProgress');
  if (fp) fp.textContent = Math.max(0, Math.min(8, appData.tree.fruitCount || 0)) + ' / 8';
  /* 成长图鉴：9 阶段收集进度 */
  const grid = document.getElementById('treeAlbumGrid');
  if (grid) {
    grid.innerHTML = stages
      .map(function (s, i) {
        const lit = album.includes(i + 1);
        return (
          '<div class="tree-album-cell' +
          (lit ? ' lit' : '') +
          '" title="' +
          (lit ? '' : '未解锁 ') +
          s.name +
          '">' +
          s.emoji +
          '</div>'
        );
      })
      .join('');
  }
  const ap = document.getElementById('treeAlbumProgress');
  if (ap) ap.textContent = album.length + '/9';
  const af = document.getElementById('treeAlbumFill');
  if (af) af.style.width = Math.min(100, (album.length / 9) * 100) + '%';
  const at = document.getElementById('treeAlbumTip');
  if (at) at.textContent = album.length >= 9 ? '🎉 已达成「万物园丁」成就！' : '集齐 9 个成长阶段点亮全部格子';
  /* 里程碑历史 */
  const mlEl = document.getElementById('treeMilestoneList');
  if (mlEl) {
    const milestones = appData.tree.milestones || [];
    if (milestones.length > 0) {
      const recent = milestones.slice(-5).reverse();
      let mlHtml =
        '<div class="tml-header" data-act="toggleTreeMilestones" data-act-args=\'["@this"]\'>📜 进化记录（' +
        milestones.length +
        '次）</div>';
      mlHtml += '<div class="tml-body">';
      recent.forEach(function (m) {
        mlHtml +=
          '<div class="tree-milestone-entry"><span>' +
          m.emoji +
          ' ' +
          m.stage +
          '</span><span>' +
          m.date +
          '</span></div>';
      });
      mlHtml += '</div>';
      mlEl.innerHTML = mlHtml;
    } else {
      mlEl.innerHTML = '';
    }
  }
  /* 解锁通知（串行解锁：预告下一棵树）· 提 renderTreeUnlockNotice */
  renderTreeUnlockNotice(mlEl, points);
  /* 打开树页时先刷新连续天数快照，断连横幅才不会误报 / 才不会不消失 */
  snapshotStreakHistory();
  renderStreakBreakBanner();
  renderGrowthBuffBar();
  renderForestPanel();
}

/* 进化记录折叠：点标题切换紧邻的 .tml-body 的 show 类（原内联复合语句的声明式入口） */
function toggleTreeMilestones(el) {
  if (!el || !el.nextElementSibling) return;
  el.nextElementSibling.classList.toggle('show');
}
