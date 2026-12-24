/*
 * 函数索引（TOC）：openChest/buildWheelSVG/renderShopWheelLegend/showChest/spinShopChest/applyShopWheelReward/closeChest/showGift/openGift/closeGift/triggerGacha/gachaLastHtml（+3 更多）
 */
// @layer: L1
/* ============================================================
 * ui_misc_reward.js · 由 ui_misc.js 第 1765–2264 行连续段拆出（纯移动，不改逻辑）
 * 职责：宝箱 / 转盘 / 礼物 / 扭蛋 / 金币兑换 弹窗与开奖
 * ============================================================ */
function openChest() {
  const overlay = document.getElementById('chestOverlay');
  if (!overlay) return;
  /* 宝箱凭 chestCount 开：每累计 10 点成长值攒 1 个（见 addTreePoints）。
     原先这里既不校验也不扣次数 —— 弹窗能反复开、每次都直接进账。 */
  if ((appData.tree.chestCount || 0) <= 0) {
    showToast('没有宝箱啦～再攒 10 点成长值');
    closeChest();
    return;
  }
  appData.tree.chestCount = (appData.tree.chestCount || 0) - 1;
  const reward = rollChestReward();
  let rewardText = reward.text;
  if (reward.type === 'decor') {
    const d = randomUnlockedDecor();
    if (d) {
      const tr = appData.tree;
      if (!tr.decorations) tr.decorations = [];
      if (!tr.decorations.includes(d.id)) tr.decorations.push(d.id);
      if (!tr.decorExpires) tr.decorExpires = {};
      const cur = tr.decorExpires[d.id] || 0;
      tr.decorExpires[d.id] = Math.max(Date.now(), cur) + 30 * DAY_MS;
      if (!tr.activeDecorations) tr.activeDecorations = [];
      if (tr.activeDecorations.length < 2 && !tr.activeDecorations.includes(d.id)) tr.activeDecorations.push(d.id);
      rewardText = '🎁 获得装饰：「' + d.name + '」' + d.icon + '（30天）';
      showToast('🎁 宝箱开出稀有装饰：' + d.icon + ' ' + d.name + '（30天）！');
    } else {
      coinEarn(100, 'gift', '宝箱：装饰已集齐折现');
      rewardText = '🪙 +100 果实币（装饰已集齐）';
      showToast('🪙 装饰集齐，宝箱折现 100 果实币');
    }
  } else if (reward.type === 'coins') {
    coinEarn(reward.value, 'gift', '宝箱开出金币');
  } else if (reward.type === 'dew') {
    appData.tree.dewBadges = (appData.tree.dewBadges || 0) + 1;
    showToast('💧 宝箱开出露珠徽章！');
  }
  saveData();
  const btn = document.getElementById('chestOpenBtn');
  if (btn) btn.style.display = 'none';
  const res = document.getElementById('chestResult');
  if (res) {
    res.style.display = '';
    res.innerHTML =
      '<div style="font-size:52px;animation:tmNewPop .5s ease;">' +
      (reward.type === 'coins' ? '🪙' : reward.type === 'decor' ? '🎁' : '💧') +
      '</div><div style="font-size:var(--fs-sub);font-weight:800;color: var(--primary-ink);margin-top:var(--sp-6);">' +
      rewardText +
      '</div>';
  }
  renderTreeSection();
}
function buildWheelSVG(rewards) {
  const cx = 120,
    cy = 120,
    r = 118;
  const total = rewards.reduce(function (s, rw) {
    return s + rw.w;
  }, 0);
  let html = '<svg viewBox="0 0 240 240" width="240" height="240">';
  let cum = 0;
  rewards.forEach(function (rw) {
    const span = (rw.w / total) * 360;
    const start = cum;
    const end = cum + span;
    const sRad = ((start - 90) * Math.PI) / 180;
    const eRad = ((end - 90) * Math.PI) / 180;
    const x1 = cx + r * Math.cos(sRad),
      y1 = cy + r * Math.sin(sRad);
    const x2 = cx + r * Math.cos(eRad),
      y2 = cy + r * Math.sin(eRad);
    const large = span > 180 ? 1 : 0;
    html +=
      '<path d="M' +
      cx +
      ',' +
      cy +
      ' L' +
      x1.toFixed(1) +
      ',' +
      y1.toFixed(1) +
      ' A' +
      r +
      ',' +
      r +
      ' 0 ' +
      large +
      ' 1 ' +
      x2.toFixed(1) +
      ',' +
      y2.toFixed(1) +
      ' Z" fill="' +
      rw.color +
      '" stroke="#fff" stroke-width="2"/>';
    cum = end;
  });
  html += '<circle cx="' + cx + '" cy="' + cy + '" r="22" fill="#fff" stroke="#FF6B4A" stroke-width="3"/>';
  html +=
    '<text x="' + cx + '" y="' + cy + '" text-anchor="middle" dominant-baseline="central" font-size="16">🎁</text>';
  html += '</svg>';
  return html;
}
/* 转盘图例：色块对应的奖项（扇形内不放文字，避免又密又卡） */
function renderShopWheelLegend() {
  const el = document.getElementById('shopWheelLegend');
  if (!el) return;
  el.innerHTML =
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--sp-2) var(--sp-12);margin-top:var(--sp-8);text-align:left;">' +
    SHOP_WHEEL_REWARDS.map(function (r) {
      return (
        '<div style="display:flex;align-items:center;gap:var(--sp-4);font-size:var(--fs-tiny);color:var(--text-light);line-height:1.5;"><span style="width:10px;height:10px;border-radius:var(--radius-xs);background:' +
        r.color +
        ';flex-shrink:0;"></span><span>' +
        r.text +
        '</span></div>'
      );
    }).join('') +
    '</div>';
}
function showChest() {
  const overlay = document.getElementById('chestOverlay');
  if (!overlay) return;
  const n = appData.tree.chestCount || 0;
  if (n <= 0) return; /* 没攒到宝箱就不弹：弹了也开不出来 */
  const btn = document.getElementById('chestOpenBtn');
  if (btn) {
    btn.style.display = '';
    btn.textContent = n > 1 ? '点我打开（剩 ' + n + ' 个）' : '点我打开';
  }
  const res = document.getElementById('chestResult');
  if (res) res.style.display = 'none';
  overlay.classList.add('show');
}
/* ===== 商店金币转盘：花 50🪙 转一次，buff 多样 ===== */
let _shopWheelSpinning = false;
function spinShopChest() {
  if (_shopWheelSpinning) {
    showToast('🌀 转盘旋转中，稍候出结果…');
    return;
  }
  const tr = appData.tree;
  const _wCost = getDynamicPrice(50, tr.coins || 0);
  if ((tr.coins || 0) < _wCost) {
    showToast('🪙 果实币不足（需 ' + _wCost + '）');
    return;
  }
  _shopWheelSpinning = true;
  coinSpend(_wCost, 'gacha', '商店转盘抽奖');
  saveData();
  const reward = rollShopWheelReward();
  const total = SHOP_WHEEL_REWARDS.reduce(function (s, r) {
    return s + r.w;
  }, 0);
  let cum = 0;
  for (let i = 0; i < SHOP_WHEEL_REWARDS.length; i++) {
    if (SHOP_WHEEL_REWARDS[i].id === reward.id) break;
    cum += SHOP_WHEEL_REWARDS[i].w;
  }
  const midDeg = ((cum + reward.w / 2) / total) * 360;
  const wheel = document.getElementById('shopWheel');
  wheel.style.transition = 'none';
  wheel.style.transform = 'rotate(0deg)';
  void wheel.offsetWidth;
  wheel.classList.add('spinning');
  wheel.style.transform = 'rotate(' + (5 * 360 + (360 - midDeg)) + 'deg)';
  const btn = document.getElementById('shopWheelBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '🌀 旋转中…';
  }
  renderTreeShop();
  /* renderTreeShop 的 initShopWheel 会重置按钮，旋转锁期间重新加回禁用态 */
  const btn2 = document.getElementById('shopWheelBtn');
  if (btn2) {
    btn2.disabled = true;
    btn2.textContent = '🌀 旋转中…';
  }
  setTimeout(function () {
    applyShopWheelReward(reward);
  }, 3300);
}
function applyShopWheelReward(reward) {
  _shopWheelSpinning = false;
  const tr = appData.tree;
  let text = reward.text;
  let icon = '🎁';
  if (reward.type === 'coins') {
    let val = reward.value;
    if (tr.lotBoost && tr.lotBoost > 1) {
      val = Math.ceil(val * tr.lotBoost);
      text = '🪙 +' + val + '（×' + tr.lotBoost + ' buff）';
      tr.lotBoost = 1;
    } else {
      text = '🪙 +' + val + ' 果实币';
    }
    coinEarn(val, 'gacha', '商店转盘金币');
    icon = '🪙';
  } else if (reward.type === 'decor') {
    const d = randomUnlockedDecor();
    if (d) {
      if (!tr.decorations) tr.decorations = [];
      if (!tr.decorations.includes(d.id)) tr.decorations.push(d.id);
      if (!tr.decorExpires) tr.decorExpires = {};
      const cur = tr.decorExpires[d.id] || 0;
      tr.decorExpires[d.id] = Math.max(Date.now(), cur) + 7 * DAY_MS;
      if (!tr.activeDecorations) tr.activeDecorations = [];
      if (tr.activeDecorations.length < 2 && !tr.activeDecorations.includes(d.id)) tr.activeDecorations.push(d.id);
      text = '🎁 获得装饰：' + d.name + d.icon + '（7天）';
      icon = '🎁';
      showToast('🎁 转盘开出稀有装饰：' + d.icon + ' ' + d.name + '（7天）！');
    } else {
      coinEarn(100, 'gacha', '转盘：装饰已集齐折现');
      text = '🪙 +100（装饰已集齐折现）';
      icon = '🪙';
    }
  } else if (reward.type === 'dew') {
    tr.dewBadges = (tr.dewBadges || 0) + reward.value;
    text = '💧 露珠徽章 +' + reward.value;
    icon = '💧';
  } else if (reward.type === 'boost' && reward.sub === 'lot') {
    tr.lotBoost = 2;
    text = '🎰 下次抽奖金币 ×2！';
    icon = '🎰';
    showToast('🎰 获得 buff：下次抽奖金币 ×2！');
  } else if (reward.type === 'boost' && reward.sub === 'grow') {
    tr.dailyGrowBoost = 1.15;
    text = '🌱 今日成长 +15%！';
    icon = '🌱';
    showToast('🌱 获得 buff：今日树成长 ×1.15！');
  } else if (reward.type === 'gift') {
    const pool = SHOP_WHEEL_REWARDS.filter(function (r) {
      return r.type === 'coins';
    });
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const val = pick.value * 2;
    coinEarn(val, 'gacha', '转盘神秘大奖 ×2');
    text = '✨ 神秘大奖 ×2：🪙 +' + val;
    icon = '✨';
    showToast('✨ 神秘大奖：🪙 +' + val);
  } else if (reward.type === 'retry') {
    coinEarn(50, 'gacha', '转盘「再来一次」退还');
    text = '🔄 再来一次！50🪙已退还';
    icon = '🔄';
    showToast('🔄 再来一次！金币已退还');
  } else if (reward.type === 'none') {
    text = '🍀 谢谢惠顾，下次好运！';
    icon = '🍀';
  }
  saveData();
  renderTreeSection();
  renderTreeShop();
  const res = document.getElementById('shopWheelResult');
  if (res) {
    res.innerHTML =
      '<div style="font-size:40px;animation:tmNewPop .5s ease;">' +
      icon +
      '</div><div style="font-size:var(--fs-title);font-weight:800;color: var(--primary-ink);margin-top:var(--sp-4);">' +
      text +
      '</div>';
  }
  const btn = document.getElementById('shopWheelBtn');
  if (btn) {
    btn.disabled = false;
    btn.textContent = '开始旋转';
  }
}
function closeChest() {
  const o = document.getElementById('chestOverlay');
  if (o) o.classList.remove('show');
}
/* ===== 金币礼物弹窗：统一入口。showGift(原因, 金币数) → 弹礼物 → 点开收下 ===== */
let _giftItems = [];
function showGift(reason, coins) {
  /* ★ 唯一入账点：弹窗出现时金币就已经进账，不用等用户点开。
     此前金币只存在 _giftItems 里、点「点我打开」才入账 ——
     未拆就刷新/被系统回收 → 奖励凭空消失；而签到与成就两条调用路径在进来之前
     已经自行入账过一次，再点开礼包就**双倍发放**。现在两者一并收敛到这里。 */
  const _amt = Number(coins) || 0;
  if (_amt > 0 && appData && appData.tree) {
    coinEarn(_amt, 'gift', reason);
    saveData();
    renderTreeSection();
    renderTreeShop();
  }
  /* 多份奖励同时触发时合并成一封礼物：逐条列出渠道明细 + 合计（避免互相覆盖丢失） */
  _giftItems.push({ reason: reason, coins: coins });
  const n = _giftItems.length;
  const total = _giftItems.reduce(function (s, it) {
    return s + it.coins;
  }, 0);
  const icon = document.getElementById('giftIcon');
  if (icon) icon.textContent = '🎁';
  const title = document.getElementById('giftTitle');
  if (title) title.textContent = '系统奖励';
  const re = document.getElementById('giftReason');
  if (re) {
    if (n > 1) {
      let html = '🎉 收到 <b>' + n + '</b> 份奖励，逐项到账：';
      html +=
        '<div style="font-size:var(--fs-note);line-height:1.8;margin-top:var(--sp-6);text-align:left;background:rgba(0,0,0,.04);border-radius:var(--radius);padding:var(--sp-8) var(--sp-10);">';
      _giftItems.forEach(function (it) {
        html +=
          '<div>· ' + escapeHtml(it.reason) + ' <b style="color: var(--yellow-ink);">+' + it.coins + '🪙</b></div>';
      });
      html +=
        '</div><div style="font-size:var(--fs-body);font-weight:800;margin-top:var(--sp-6);">合计 <span style="color: var(--yellow-ink);font-size:var(--fs-title);">+' +
        total +
        '🪙</span></div>';
      re.innerHTML = html;
    } else {
      re.innerHTML = escapeHtml(reason) + ' <b style="color: var(--yellow-ink);">+' + coins + '🪙</b>';
    }
  }
  const btn = document.getElementById('giftOpenBtn');
  if (btn) btn.style.display = '';
  const res = document.getElementById('giftResult');
  if (res) {
    res.style.display = 'none';
    res.innerHTML = '';
  }
  const ov = document.getElementById('giftOverlay');
  if (ov) {
    fxVibrate(30); /* E4-05 收到礼物/奖励弹层的触感 */
    ov.classList.add('show');
  }
}
function openGift() {
  const total = _giftItems.reduce(function (s, it) {
    return s + it.coins;
  }, 0);
  const n = _giftItems.length;
  const items = _giftItems;
  _giftItems = [];
  /* 金币在 showGift() 里就已经入账，这里**不再累加**（否则等于发两遍） */
  fxVibrate(40); /* E4-05 拆礼的确认触感 */
  const btn = document.getElementById('giftOpenBtn');
  if (btn) btn.style.display = 'none';
  const res = document.getElementById('giftResult');
  if (res) {
    let html =
      '<div style="font-size:44px;animation:badgePop .5s ease;">🪙</div><div style="font-size:30px;font-weight:900;color: var(--yellow-ink);margin:var(--sp-2) 0;">+' +
      total +
      '</div>';
    if (n > 1) {
      html +=
        '<div style="font-size:var(--fs-note);line-height:1.8;text-align:left;background:rgba(0,0,0,.04);border-radius:var(--radius);padding:var(--sp-8) var(--sp-10);margin:4px auto;max-width:240px;">';
      items.forEach(function (it) {
        /* reason 可含用户自定义奖励名，与 showGift 多奖励分支同标准转义（v2 扫描命中） */
        html += '<div>· ' + escapeHtml(it.reason) + ' <b style="color: var(--yellow-ink);">+' + it.coins + '🪙</b></div>';
      });
      html += '</div><div style="font-size:var(--fs-body);color:var(--text-light);">共 ' + n + ' 份奖励，全部入账</div>';
    } else {
      html += '<div style="font-size:var(--fs-body);color:var(--text-light);">金币已放入口袋</div>';
    }
    res.innerHTML = html;
    res.style.display = 'block';
  }
}
function closeGift() {
  const o = document.getElementById('giftOverlay');
  if (o) o.classList.remove('show');
}
let _gachaState = null;
function triggerGacha() {
  const modal = document.getElementById('gachaModal');
  if (!modal) return;
  showModal('gachaModal');
  _gachaState = { reward: gachaReward(), revealed: false };
  const egg = document.getElementById('gachaEgg');
  const res = document.getElementById('gachaResult');
  const btn = document.getElementById('gachaBtn');
  const last = document.getElementById('gachaLast');
  if (egg) egg.className = 'gacha-egg shaking';
  if (res) res.innerHTML = '<div class="gacha-tip">🎲 扭蛋转起来了… 点下面的按钮敲开它！</div>';
  if (btn) {
    btn.textContent = '🔨 敲开扭蛋';
    btn.classList.remove('gacha-btn-done');
  }
  if (last) last.innerHTML = gachaLastHtml();
  setTimeout(function () {
    revealGacha();
  }, 1400);
}
function gachaLastHtml() {
  const lg = appData.gachaLog || [];
  if (!lg.length) return '';
  const it = lg[lg.length - 1];
  return '<div class="gacha-last">上一次：' + it.txt + ' <span class="gacha-last-time">' + it.time + '</span></div>';
}
/* 揭晓：发放奖励 + 大字展示 + 顶部 toast 兜底（万一用户已关窗也能知道） */
function revealGacha() {
  if (!_gachaState || _gachaState.revealed) return;
  _gachaState.revealed = true;
  const reward = _gachaState.reward;
  const egg = document.getElementById('gachaEgg');
  const res = document.getElementById('gachaResult');
  const btn = document.getElementById('gachaBtn');
  if (egg) {
    egg.className = 'gacha-egg';
    egg.textContent = '🎁';
  }
  let txt = '',
    sub = '';
  if (reward.type === 'coins') {
    coinEarn(reward.value, 'gacha', '扭蛋开出金币');
    txt = '🪙 金币 +' + reward.value;
    sub = '已存进你的钱包，去商店看看？';
    saveData();
    renderTreeSection();
    renderTreeShop();
  } else if (reward.type === 'week') {
    appData.rankSystem.extraWeekTomatoes = (appData.rankSystem.extraWeekTomatoes || 0) + reward.value;
    txt = '🍅 本周可消耗番茄 +' + reward.value;
    sub = '已加到本周额度，可下注也可去商店兑换';
    saveData();
    renderRankSystem();
    renderRerollUI();
  } else {
    addRankStars(reward.value, 'gacha');
    txt = '⭐ 段位星 +' + reward.value;
    sub = '已计入段位进度，继续冲！';
    saveData();
    renderRankSystem();
  }
  /* 写进历史，随时可回看 */
  if (!Array.isArray(appData.gachaLog)) appData.gachaLog = [];
  appData.gachaLog.push({ txt: txt, time: new Date().toTimeString().slice(0, 5) });
  if (appData.gachaLog.length > 10) appData.gachaLog = appData.gachaLog.slice(-10);
  saveData();
  if (res)
    res.innerHTML =
      '<div class="gacha-reward">' +
      txt +
      '</div><div class="gacha-sub">' +
      sub +
      '</div><div class="gacha-tip">每天第 4 / 8 个番茄自动触发</div>';
  const last = document.getElementById('gachaLast');
  if (last) last.innerHTML = gachaLastHtml();
  if (btn) {
    btn.textContent = '开心收下 🎉';
    btn.classList.add('gacha-btn-done');
  }
  showToast('🎁 扭蛋开出：' + txt);
}
/* 未揭晓就点按钮 = 立刻开奖（不关窗），揭晓后才真正关闭 */
function closeGachaModal() {
  if (_gachaState && !_gachaState.revealed) {
    revealGacha();
    return;
  }
  const egg = document.getElementById('gachaEgg');
  if (egg) {
    egg.className = 'gacha-egg';
    egg.textContent = '🥚';
  }
  closeModal('gachaModal');
}
function openCoinExchange() {
  getWeekCoinExchanged();
  const avail = Math.floor(getExchangeAvail());
  const used = getWeekCoinExchanged();
  const canTrade = Math.min(avail, Math.floor(Math.max(0, COIN_EX_WEEK_MAX - used) / COIN_EX_RATE));
  const a = document.getElementById('exAvail');
  if (a) a.textContent = canTrade;
  const u = document.getElementById('exUsed');
  if (u) u.textContent = used;
  /* 同步弹窗文案到实际汇率/上限，避免硬编码与代码不一致 */
  const er = document.getElementById('exRate');
  if (er) er.textContent = '1 🍅 = ' + COIN_EX_RATE + ' 🪙';
  const em1 = document.getElementById('exMax');
  if (em1) em1.textContent = COIN_EX_WEEK_MAX;
  const em2 = document.getElementById('exMax2');
  if (em2) em2.textContent = COIN_EX_WEEK_MAX;
  const eb5 = document.getElementById('exBtn5');
  if (eb5) eb5.textContent = '5🍅=' + 5 * COIN_EX_RATE + '🪙';
  const eb10 = document.getElementById('exBtn10');
  if (eb10) eb10.textContent = '10🍅=' + 10 * COIN_EX_RATE + '🪙';
  /* 熄灭警告前置：按「全部可兑」预估，让用户在点按钮前就看到代价 */
  const warnEl = document.getElementById('exBadgeWarn');
  if (warnEl) {
    const risk = badgesAtRiskBySpend(canTrade);
    if (risk.length) {
      warnEl.style.display = 'block';
      warnEl.innerHTML =
        '⚠️ 兑换 ' +
        canTrade +
        ' 个🍅 后，本周刚点亮的 <b>' +
        risk
          .map(function (b) {
            return b.icon + b.name;
          })
          .join('、') +
        '</b> 会熄灭<br><span style="color:var(--text-light);font-size:var(--fs-caption);">（上周延续的标不受影响 · 再完成几个🍅 就能重新点亮）</span>';
    } else {
      warnEl.style.display = 'none';
      warnEl.innerHTML = '';
    }
  }
  showModal('coinExchangeModal');
}