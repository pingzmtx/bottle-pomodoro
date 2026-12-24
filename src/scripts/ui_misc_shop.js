/*
 * 函数索引（TOC）：_rarity/_rarityLabel/_priceTag/renderTreeShopDeco/renderTreeShopScene/renderTreeShopBalance/renderTreeShopItem/renderTreeShopAura
 */
// @layer: L1
/* ============================================================
 * ui_misc_shop.js · 由 ui_misc.js 第 2265–2584 行连续段拆出（纯移动，不改逻辑）
 * 职责：树装饰商店：稀有度 / 价格标签 / 各区块渲染
 * ============================================================ */
/* ===== renderTreeShop 商店区块拆分 =====
 * 纯平移：商店 8 个商品区块按 DOM 容器拆为独立顶层函数（紧贴本函数上方），共享小工具
 * _rarity/_rarityLabel/_priceTag 由嵌套提升为顶层；各 helper 只读 appData.tree（入参 tr）、零交叉依赖。
  */
function _rarity(p) {
    if (!p || p <= 0) return 'rarity-common';
    if (p < 150) return 'rarity-common';
    if (p < 250) return 'rarity-affordable';
    if (p < 400) return 'rarity-popular';
    if (p < 700) return 'rarity-premium';
    return 'rarity-legend';
  }


function _rarityLabel(r) {
    return (
      { common: '🌱 普通', affordable: '✨ 平价', popular: '🔥 热门', premium: '💎 高级', legend: '🏆 传说' }[
        r.replace('rarity-', '')
      ] || ''
    );
  }


function _priceTag(label, currency) {
    return '<span class="price-tag ' + (currency === 'coin' ? 'coin' : 'week') + '">' + label + '</span>';
  }


function renderTreeShopDeco(tr) {
  /* () 已拆自 renderTreeShop：装饰列表 区块原样搬移 */
  const decoEl = document.getElementById('shopDecoList');
  if (decoEl) {
    decoEl.innerHTML = TREE_DECORATIONS.map(function (d) {
      const exp = (tr.decorExpires || {})[d.id];
      const active = (tr.activeDecorations || []).includes(d.id);
      /* 过期 = 未拥有：卡片恢复原样（此前只判"买没买过"，过期后永远停在"已到期"） */
      const owned = (tr.decorations || []).includes(d.id) && !(exp && exp <= Date.now());
      const status = owned ? '✓ ' + treeRemainDays(exp) : '未拥有';
      const btn = owned
        ? '<span class="shop-btns"><button class="shop-btn small ' +
          (active ? 'used' : '') +
          '" onclick="toggleTreeDecor(\'' +
          d.id +
          '\')">' +
          (active ? '挂载中' : '挂载') +
          '</button><button class="shop-btn small renew" onclick="buyTreeItem(\'decor\',\'' +
          d.id +
          '\',7)">续7天 ' + treePrice7(d, tr.coins || 0) + '🪙</button><button class="shop-btn small renew" onclick="buyTreeItem(\'decor\',\'' +
          d.id +
          '\',30)">续30天 ' + treePrice30(d, tr.coins || 0) + '🪙</button></span>'
        : '<span class="shop-btns"><button class="shop-btn small" onclick="buyTreeItem(\'decor\',\'' +
          d.id +
          '\',7)">7天 ' +
          treePrice7(d, tr.coins || 0) +
          '🪙</button><button class="shop-btn small" onclick="buyTreeItem(\'decor\',\'' +
          d.id +
          '\',30)">30天 ' +
          treePrice30(d, tr.coins || 0) +
          '🪙</button></span>';
      return (
        '<div class="shop-item ' +
        _rarity(d.rent7 || d.price) +
        (owned ? ' is-owned' : '') +
        '"><div class="shop-icon">' +
        d.icon +
        '</div><div class="shop-info"><div class="shop-name">' +
        d.name +
        '<span class="rarity-tag">' +
        _rarityLabel(_rarity(d.rent7 || d.price)) +
        '</span>' +
        (owned ? '<span class="owned-tag">✓ 已拥有</span>' : '') +
        '</div><div class="shop-desc">' +
        status +
        '</div></div>' +
        btn +
        '</div>'
      );
    }).join('');
  }
}

function renderTreeShopScene(tr) {
  /* () 已拆自 renderTreeShop：场景列表 区块原样搬移 */
  const scEl = document.getElementById('shopSceneList');
  if (scEl) {
    scEl.innerHTML = TREE_SCENES.map(function (s) {
      const exp = (tr.sceneExpires || {})[s.id];
      const active = tr.activeScene === s.id;
      /* 过期 = 未拥有：卡片恢复原样 */
      const owned = (tr.scenes || []).includes(s.id) && !(exp && exp <= Date.now());
      const status = owned ? '✓ ' + treeRemainDays(exp) : '未拥有';
      const tierTag = s.tier ? '<span class="tier-tag tier-' + s.tier + '">' + s.tier + '</span>' : '';
      let btn;
      if (s.id === 'garden') {
        /* 花园：默认场景，永久免费，无需购买/续费 */
        btn =
          '<span class="shop-btns"><button class="shop-btn small ' +
          (active ? 'used' : '') +
          '" onclick="useTreeScene(\'garden\')">' +
          (active ? '使用中' : '使用') +
          '</button></span>';
      } else if (owned) {
        btn =
          '<span class="shop-btns"><button class="shop-btn small ' +
          (active ? 'used' : '') +
          '" onclick="useTreeScene(\'' +
          s.id +
          '\')">' +
          (active ? '使用中' : '使用') +
          '</button><button class="shop-btn small renew" onclick="buyTreeItem(\'scene\',\'' +
          s.id +
          '\',7)">续7天 ' + treePrice7(s, tr.coins || 0) + '🪙</button><button class="shop-btn small renew" onclick="buyTreeItem(\'scene\',\'' +
          s.id +
          '\',30)">续30天 ' + treePrice30(s, tr.coins || 0) + '🪙</button></span>';
      } else {
        btn =
          '<span class="shop-btns"><button class="shop-btn small" onclick="buyTreeItem(\'scene\',\'' +
          s.id +
          '\',7)">7天 ' +
          treePrice7(s, tr.coins || 0) +
          '🪙</button><button class="shop-btn small" onclick="buyTreeItem(\'scene\',\'' +
          s.id +
          '\',30)">30天 ' +
          treePrice30(s, tr.coins || 0) +
          '🪙</button></span>';
      }
      return (
        '<div class="shop-item ' +
        _rarity(s.rent7 || s.price) +
        (s.id === 'garden' || owned ? ' is-owned' : '') +
        '"><div class="shop-icon">' +
        s.icon +
        '</div><div class="shop-info"><div class="shop-name">' +
        s.name +
        ' ' +
        tierTag +
        '<span class="rarity-tag">' +
        _rarityLabel(_rarity(s.rent7 || s.price)) +
        '</span>' +
        (s.id === 'garden'
          ? '<span class="owned-tag">✓ 默认</span>'
          : owned
            ? '<span class="owned-tag">✓ 已拥有</span>'
            : '') +
        '</div><div class="shop-desc">' +
        status +
        '</div></div>' +
        btn +
        '</div>'
      );
    }).join('');
  }
}

function renderTreeShopBalance(tr) {
  /* () 已拆自 renderTreeShop：金币余额 区块原样搬移 */
  const bal = document.getElementById('shopBalance');
  if (bal) bal.textContent = '🪙 ' + (tr.coins || 0);
  const wbal = document.getElementById('shopWeekBalance');
  if (wbal) {
    let wt = getWeekTomatoPoints();
    let spent = countWeekAllSpent(); /* 下注 + 兑换，与段位/统计同口径 */
    wbal.textContent = '🍅 本周完成 ' + wt + ' 个（已消耗 ' + spent + ' · 可消耗 ' + getSpendableTomatoes() + '）';
  }
}

function renderTreeShopItem(tr) {
  /* () 已拆自 renderTreeShop：道具商店+库存 区块原样搬移 */
  const itemEl = document.getElementById('shopItemList');
  if (itemEl) {
    let wt2 = getWeekTomatoPoints();
    let spent2 = countWeekAllSpent(); /* 与顶栏/统计/段位同口径：段位下注 + 商店兑换 + 道具卡 */
    let avail = getSpendableTomatoes(); /* = 本周完成 − 合计已消耗 + 扭蛋额外🍅 */
    let inv = tr.inventory || {};
    let ids = ['waterProtect', 'streakProtect', 'waterRecover', 'streakRecover', 'renameCard', 'reviveStone'];
    /* 商品列表 */
    let shopHtml =
      '<div style="font-size:var(--fs-body);font-weight:700;color:var(--text);margin-bottom:var(--sp-6);">🛒 购买道具（存入库存，使用才生效）</div>';
    shopHtml += ids
      .map(function (id) {
        let def = ITEM_DEFS[id];
        let _dp = def.currency === 'coin' ? getDynamicPrice(def.price, tr.coins || 0) : def.price;
        let canBuy = def.currency === 'coin' ? (tr.coins || 0) >= _dp : avail >= _dp;
        let priceLabel = def.currency === 'coin' ? _dp + '🪙' : _dp + '🍅周';
        let _rari = _rarity(def.currency === 'coin' ? def.price : def.price * 20);
        return (
          '<div class="shop-item ' +
          _rari +
          '"><div class="shop-icon">' +
          def.icon +
          '</div><div class="shop-info"><div class="item-name-row"><div class="shop-name">' +
          def.name +
          '</div><span class="rarity-tag">' +
          _rarityLabel(_rari) +
          '</span><span class="item-type-tag t-' +
          def.type +
          '">' +
          (def.type === 'protect'
            ? '护盾'
            : def.type === 'recover'
              ? '恢复'
              : def.type === 'rename'
                ? '工具'
                : '道具') +
          '</span></div><div class="shop-desc" style="font-size:var(--fs-note);">' +
          def.desc +
          '</div></div><span class="shop-btns"><button class="shop-btn small ' +
          (canBuy ? '' : 'disabled') +
          '" onclick="buyItem(\'' +
          id +
          '\')" ' +
          (canBuy ? '' : 'disabled') +
          '>' +
          _priceTag(priceLabel, def.currency) +
          '</button></span></div>'
        );
      })
      .join('');
    /* 我的库存 */
    let hasInv = ids.some(function (id) {
      return (inv[id] || 0) > 0;
    });
    let activeWP = tr.activeWaterProtect,
      activeSP = tr.activeStreakProtect;
    if (hasInv || activeWP || activeSP) {
      shopHtml += '<div style="font-size:var(--fs-body);font-weight:700;color:var(--text);margin:var(--sp-12) 0 var(--sp-6);">🎒 我的库存</div>';
      ids.forEach(function (id) {
        let def = ITEM_DEFS[id];
        let cnt = inv[id] || 0;
        let activeKey =
          id === 'waterProtect' ? 'activeWaterProtect' : id === 'streakProtect' ? 'activeStreakProtect' : null;
        let activeDs = activeKey ? tr[activeKey] : null;
        if (cnt > 0 || activeDs) {
          let btnHtml = '';
          if (def.type === 'protect' && activeDs) {
            btnHtml =
              '<span style="color: var(--green-ink);font-size:var(--fs-note);font-weight:700;">🛡️ 保护中(' +
              activeDs +
              ')</span> <button class="shop-btn small" onclick="cancelProtection(\'' +
              id +
              '\')">取消</button>';
          } else if (cnt > 0) {
            btnHtml = '<button class="shop-btn small" onclick="useItem(\'' + id + '\')">使用(' + cnt + ')</button>';
          }
          shopHtml +=
            '<div class="shop-item"><div class="shop-icon">' +
            def.icon +
            '</div><div class="shop-info"><div class="shop-name">' +
            def.name +
            (cnt > 0 ? ' ×' + cnt : '') +
            '</div><div class="shop-desc" style="font-size:var(--fs-note);">' +
            def.desc +
            '</div></div><span class="shop-btns">' +
            btnHtml +
            '</span></div>';
        }
      });
    } else {
      shopHtml +=
        '<div style="text-align:center;color:var(--text-light);font-size:var(--fs-body);margin:var(--sp-12) 0;">库存为空，购买后会显示在这里</div>';
    }
    itemEl.innerHTML = shopHtml;
  }
}

function renderTreeShopAura(tr) {
  /* () 已拆自 renderTreeShop：光环特效 区块原样搬移 */
  /* —— 光环特效（单选挂载，可轮换） —— */
  const auraEl = document.getElementById('shopAuraList');
  if (auraEl) {
    auraEl.innerHTML = TREE_AURAS.map(function (a) {
      const exp = (tr.auraExpires || {})[a.id];
      const active = tr.activeAura === a.id && exp && exp > Date.now();
      /* 过期 = 未拥有：卡片恢复原样 */
      const owned = (tr.auras || []).includes(a.id) && !(exp && exp <= Date.now());
      const status = owned ? '✓ ' + treeRemainDays(exp) : '未拥有';
      const btn = owned
        ? '<span class="shop-btns"><button class="shop-btn small ' +
          (active ? 'used' : '') +
          '" onclick="useTreeAura(\'' +
          a.id +
          '\')">' +
          (active ? '使用中' : '使用') +
          '</button><button class="shop-btn small renew" onclick="buyTreeRent(\'aura\',\'' +
          a.id +
          '\',7)">续7天 ' + treePrice7(a, tr.coins || 0) + '🪙</button><button class="shop-btn small renew" onclick="buyTreeRent(\'aura\',\'' +
          a.id +
          '\',30)">续30天 ' + treePrice30(a, tr.coins || 0) + '🪙</button></span>'
        : '<span class="shop-btns"><button class="shop-btn small" onclick="buyTreeRent(\'aura\',\'' +
          a.id +
          '\',7)">7天 ' +
          treePrice7(a, tr.coins || 0) +
          '🪙</button><button class="shop-btn small" onclick="buyTreeRent(\'aura\',\'' +
          a.id +
          '\',30)">30天 ' +
          treePrice30(a, tr.coins || 0) +
          '🪙</button></span>';
      return (
        '<div class="shop-item ' +
        _rarity(a.rent7) +
        (owned ? ' is-owned' : '') +
        '"><div class="shop-icon">' +
        a.icon +
        '</div><div class="shop-info"><div class="shop-name">' +
        a.name +
        '<span class="rarity-tag">' +
        _rarityLabel(_rarity(a.rent7)) +
        '</span>' +
        (owned ? '<span class="owned-tag">✓ 已拥有</span>' : '') +
        '</div><div class="shop-desc">' +
        status +
        ' · ' +
        a.desc +
        '</div></div>' +
        btn +
        '</div>'
      );
    }).join('');
  }
}