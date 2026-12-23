// @layer: L1
/* ============================================================
 * 01e6b · 段位页方案 A 渲染域 ｜症状：段位页与深空原型不齐（hero 信息片 / 今日任务卡 / 今日拿星）
 * 由 ui_rank.js 拆出：renderStarPath 重写为原型 .a-getstar；新增 hero 芯片与今日任务卡刷新。
 * 函数索引（TOC）：renderRankHeroExtras/renderRankTaskHead/starPartsToday/renderStarPath/renderStarDetail/openStarDetail
 * ============================================================ */
function renderRankHeroExtras(extras, rs, tier, today) {
  if (!extras) return;
  let html =
    '<div class="a-chip"><b>' +
    (rs.starProtection || 0) +
    ' / 1</b><span>保星</span></div>' +
    '<div class="a-chip"><b>' +
    (rs.consecutiveOver || 0) +
    ' 天</b><span>连续超额</span></div>' +
    '<div class="a-chip"><b>' +
    (rs.consecutiveActiveDays || 0) +
    ' 天</b><span>活跃</span></div>';
  const dt = rs.dailyTask && rs.dailyTask.date === today ? rs.dailyTask : null;
  const bst = dt ? dt.boosted || null : null;
  if (bst) {
    const bt = getBetTier(bst.level);
    const rw = bt ? bt.reward : 5;
    html +=
      '<div class="a-chip a-chip-hot"><b>' +
      (bst.claimed ? '已赢 +' + rw + ' ★' : '已下注 +' + rw + ' ★') +
      '</b><span>' +
      (bt ? bt.icon + ' ' + bt.label : '赌注') +
      '</span></div>';
  }
  if (tier && tier.promotion) html += '<div class="a-chip a-chip-gold"><b>🏆 晋升赛</b><span>进行中</span></div>';
  extras.innerHTML = html;
}
function renderRankTaskHead(rs, today, todayFull, target) {
  const dt = rs.dailyTask && rs.dailyTask.date === today ? rs.dailyTask : null;
  const postponed = !!(rs.dailyTask && rs.dailyTask.postponed && rs.dailyTask.date !== today);
  const p = today.split('-');
  const dateEl = document.getElementById('rankTaskDate');
  if (dateEl) dateEl.textContent = parseInt(p[1], 10) + ' 月 ' + parseInt(p[2], 10) + ' 日';
  const periodEl = document.getElementById('rankPeriodLabel');
  if (periodEl) periodEl.textContent = today.replace(/-/g, '·');
  const base = dt && dt.baseline ? dt.baseline : 0;
  const baseEl = document.getElementById('rankBaseLabel');
  if (baseEl) baseEl.textContent = '今日已完成 · 基线 ' + fmtTomatoNum(base);
  const doneEl = document.getElementById('rankDoneLabel');
  if (doneEl) doneEl.textContent = fmtTomatoNum(todayFull) + ' 个';
  const ringTxt = document.getElementById('rankRingText');
  if (ringTxt) ringTxt.innerHTML = fmtTomatoNum(todayFull) + '<small>/' + target + '</small>';
  const ring = document.getElementById('rankTaskRing');
  if (ring) {
    const pct = postponed ? 0 : Math.min(1, todayFull / Math.max(1, target));
    ring.style.strokeDashoffset = (150.8 * (1 - pct)).toFixed(1);
    ring.style.stroke = pct >= 1 ? 'var(--green)' : 'var(--primary)';
  }
  const card = document.getElementById('rankTaskCard');
  if (card) card.classList.toggle('is-done', !postponed && todayFull >= target);
}
/* 今日拿星分解（口径与 engine_day_rollover.js 的结算完全对齐）：
   - doneGot 完成今日任务；volGot 单日高产；burstGot 单日冲量（10/14 两段可叠加）；
   - betGot 今日赌注；streakGot 连胜加成；extGot 外部渠道（每周挑战/扭蛋/组队等）；
   - roundGot 超额完成（兜底扣除，保证各分项相加 === got）。 */
function starPartsToday() {
  const rs = appData.rankSystem || {};
  const today = getTodayStr();
  const dt = rs.dailyTask && rs.dailyTask.date === today ? rs.dailyTask : null;
  const postponed = !!(rs.dailyTask && rs.dailyTask.postponed && rs.dailyTask.date !== today);
  const target = dt ? dt.target || 3 : 3;
  const todayFull = typeof getTodayEffectiveFull === 'function' ? getTodayEffectiveFull() : 0;
  const todayPts = typeof countTomatoPoints === 'function' ? countTomatoPoints(today) : 0;
  const excess = postponed ? 0 : Math.max(0, todayFull - target);
  const got = dt ? dt.starsGainedToday || 0 : 0;
  const roundBase = dt ? dt.roundBase || 0 : 0;
  let doneGot = dt ? dt.doneReward || 0 : 0;
  let volGot = dt && dt.volumeBonus ? 1 : 0;
  const burst = dt && Array.isArray(dt.burst) ? dt.burst : [];
  let burstGot = (burst.includes(10) ? 1 : 0) + (burst.includes(14) ? 2 : 0);
  const boosted = dt ? dt.boosted || null : null;
  const betTier = boosted ? getBetTier(boosted.level) : null;
  let betGot = boosted && boosted.claimed ? (betTier || { reward: 5 }).reward : 0;
  const streak = rs.streak || { count: 0, claimDate: null };
  let streakGot = streak.claimDate === today ? 1 : 0;
  let extGot = dt ? dt.extToday || 0 : 0;
  const roundGot = Math.max(
    0,
    got - roundBase - doneGot - volGot - burstGot - betGot - streakGot - extGot
  );
  /* 兜底：分项相加必须等于 got（异常口径漂移时先补给外部渠道，再从各分项回收超出部分） */
  let residual = got - (roundBase + doneGot + volGot + burstGot + betGot + streakGot + extGot + roundGot);
  if (residual > 0) {
    extGot += residual;
  } else if (residual < 0) {
    let over = -residual;
    const takeExt = Math.min(extGot, over);
    extGot -= takeExt;
    over -= takeExt;
    const takeStreak = Math.min(streakGot, over);
    streakGot -= takeStreak;
    over -= takeStreak;
    const takeBurst = Math.min(burstGot, over);
    burstGot -= takeBurst;
    over -= takeBurst;
    const takeBet = Math.min(betGot, over);
    betGot -= takeBet;
    over -= takeBet;
    const takeVol = Math.min(volGot, over);
    volGot -= takeVol;
    over -= takeVol;
    const takeDone = Math.min(doneGot, over);
    doneGot -= takeDone;
  }
  return {
    rs: rs,
    today: today,
    dt: dt,
    postponed: postponed,
    target: target,
    todayFull: todayFull,
    todayPts: todayPts,
    excess: excess,
    got: got,
    roundBase: roundBase,
    doneGot: doneGot,
    volGot: volGot,
    burst: burst,
    burstGot: burstGot,
    boosted: boosted,
    betTier: betTier,
    betGot: betGot,
    streak: streak,
    streakGot: streakGot,
    extGot: extGot,
    roundGot: roundGot
  };
}
/* 今日拿星卡：精简为一行标题 + 今日已拿星 + 「明细」按钮（详情进弹层，由 openStarDetail 渲染） */
function renderStarPath() {
  const el = document.getElementById('starPathBox');
  if (!el) return;
  const rs = appData.rankSystem;
  if (!rs) return;
  const p = starPartsToday();
  el.innerHTML =
    '<div class="a-getstar-head">' +
    '<h5><i></i>今日拿星<span class="a-getstar-today">今天拿了 <em>' +
    fmtNum2(p.got) +
    ' 颗星</em></span></h5>' +
    '<button type="button" class="a-getstar-more-btn" data-act="openStarDetail">明细 ›</button>' +
    '</div>';
}
/* 渲染今日拿星明细弹层（#starDetailBody）：总览 / 今日已得渠道 / 升星途径（完整规则） */
function renderStarDetail() {
  const box = document.getElementById('starDetailBody');
  if (!box) return;
  /* 先刷新本周挑战进度（完成会自动领星并写入 starsGainedToday），再算今日已拿，口径才一致 */
  calcWeeklyChallengeProgress();
  const p = starPartsToday();
  const esc = typeof escapeHtml === 'function' ? escapeHtml : function (s) { return String(s == null ? '' : s); };
  let html = '';
  html += '<div class="star-detail-total">今日已拿 <b>' + fmtNum2(p.got) + ' ⭐</b></div>';
  if (p.postponed) {
    html +=
      '<div class="star-detail-meta">今日任务已延后到明天 · 已完成 ' +
      fmtTomatoNum(p.todayFull) +
      ' 个🍅 · 今日不结算任务 / 超额星</div>';
  } else {
    html +=
      '<div class="star-detail-meta">今日目标 ' +
      fmtTomatoNum(p.target) +
      ' 个🍅 · 已完成 ' +
      fmtTomatoNum(p.todayFull) +
      ' 个 · 超额 ' +
      fmtTomatoNum(p.excess) +
      ' 个</div>';
  }
  /* —— 今日已得渠道（只列 >0） —— */
  const rows = [];
  if (p.doneGot > 0) {
    rows.push(
      '<div class="star-detail-row"><span class="star-detail-icon">📅</span>' +
        '<div class="star-detail-info"><div class="star-detail-name">完成今日任务</div>' +
        '<div class="star-detail-desc">达成今日目标 ' +
        fmtTomatoNum(p.target) +
        ' 个🍅</div></div>' +
        '<span class="star-detail-star">+' +
        fmtNum2(p.doneGot) +
        '⭐</span></div>'
    );
  }
  if (p.roundGot > 0) {
    rows.push(
      '<div class="star-detail-row"><span class="star-detail-icon">📈</span>' +
        '<div class="star-detail-info"><div class="star-detail-name">超额完成</div>' +
        '<div class="star-detail-desc">超出目标 ' +
        fmtTomatoNum(p.excess) +
        ' 个🍅 · 分段递减：前 6 个每 1 个 +1⭐，第 7~12 个每 2 个 +1⭐，第 13 个起每 4 个 +1⭐（每天最多 +10⭐）</div></div>' +
        '<span class="star-detail-star">+' +
        fmtNum2(p.roundGot) +
        '⭐</span></div>'
    );
  }
  if (p.burstGot > 0) {
    const burstBits = [];
    if (p.burst.includes(10)) burstBits.push('10🍅 +1');
    if (p.burst.includes(14)) burstBits.push('14🍅 再 +2');
    rows.push(
      '<div class="star-detail-row"><span class="star-detail-icon">⚡</span>' +
        '<div class="star-detail-info"><div class="star-detail-name">单日冲量</div>' +
        '<div class="star-detail-desc">' +
        esc(burstBits.join(' · ') || '单日 10🍅 +1、14🍅 再 +2') +
        '</div></div>' +
        '<span class="star-detail-star">+' +
        fmtNum2(p.burstGot) +
        '⭐</span></div>'
    );
  }
  if (p.volGot > 0) {
    rows.push(
      '<div class="star-detail-row"><span class="star-detail-icon">🔥</span>' +
        '<div class="star-detail-info"><div class="star-detail-name">单日高产</div>' +
        '<div class="star-detail-desc">单日超过 16 个🍅 额外 +1⭐</div></div>' +
        '<span class="star-detail-star">+' +
        fmtNum2(p.volGot) +
        '⭐</span></div>'
    );
  }
  if (p.streakGot > 0) {
    rows.push(
      '<div class="star-detail-row"><span class="star-detail-icon">🔥</span>' +
        '<div class="star-detail-info"><div class="star-detail-name">连胜加成</div>' +
        '<div class="star-detail-desc">连胜 ' +
        (Number(p.streak.count) || 0) +
        ' 天 · 每天 +1⭐</div></div>' +
        '<span class="star-detail-star">+' +
        fmtNum2(p.streakGot) +
        '⭐</span></div>'
    );
  }
  if (p.betGot > 0) {
    rows.push(
      '<div class="star-detail-row"><span class="star-detail-icon">🎲</span>' +
        '<div class="star-detail-info"><div class="star-detail-name">今日赌注</div>' +
        '<div class="star-detail-desc">完成上浮后的目标（' +
        esc(p.betTier ? p.betTier.label : '赌注') +
        '）</div></div>' +
        '<span class="star-detail-star">+' +
        fmtNum2(p.betGot) +
        '⭐</span></div>'
    );
  }
  if (p.extGot > 0) {
    rows.push(
      '<div class="star-detail-row"><span class="star-detail-icon">🎁</span>' +
        '<div class="star-detail-info"><div class="star-detail-name">其他渠道</div>' +
        '<div class="star-detail-desc">每周挑战、扭蛋、组队等外部加星</div></div>' +
        '<span class="star-detail-star">+' +
        fmtNum2(p.extGot) +
        '⭐</span></div>'
    );
  }
  html += '<div class="star-detail-sec"><div class="star-detail-sec-title">今日已得</div>';
  if (p.got <= 0 || !rows.length) {
    html += '<div class="star-detail-empty">今天还没有拿星</div>';
  } else {
    html += rows.join('');
  }
  html += '</div>';
  /* —— 升星途径：整块复制段位页「✅ 升星途径」规则列表（单一来源，避免两处文案不一致） —— */
  const gainRules = document.querySelector('.rd-rules.gain');
  if (gainRules) {
    html +=
      '<div class="star-detail-sec"><div class="star-detail-sec-title">✅ 升星途径</div>' +
      gainRules.outerHTML +
      '</div>';
  }
  box.innerHTML = html;
}
/* data-act="openStarDetail" 入口：渲染明细并打开静态弹窗 #starDetailModal */
function openStarDetail() {
  renderStarDetail();
  const box = document.getElementById('starDetailBody');
  if (box) box.scrollTop = 0;
  if (typeof showModal === 'function') showModal('starDetailModal');
  /* 打开后把明细滚到顶部：总览（今日已拿 / 今日目标）先露出来；
     无障碍模块会自动聚焦弹窗内首个按钮（关闭），聚焦 + 打开动画结束后浏览器会把内容区带下去，故再兜底归零一次 */
  if (box) {
    requestAnimationFrame(function () { box.scrollTop = 0; });
    setTimeout(function () { box.scrollTop = 0; }, 380);
  }
}
