// @layer: L1
/* ============================================================
 * 01e8 · 成就与其余 UI 渲染（杂项，后续可细分） ｜症状：成就列表不刷新 · 领奖励没反应
 * 函数索引（TOC）：claimAchievementReward/renderAchListOnly/renderQualityStack/intScopeSet/intShift/intHeadHtml/renderInterruptAnalysis/rankTrendBuildPoints/rankTrendCfg/rankTrendSegmentInfo/renderRankTrendChart/renderWeekCompareChart（+2 更多）
 * ============================================================ */
// 成就系统
/* 成就解锁后可手动领取 20🪙（成就页点 🎁） */
const ACH_REWARD_COINS = 20;
function claimAchievementReward(id) {
  const list = appData.pendingAchRewards || [];
  const i = list.indexOf(id);
  if (i < 0) return;
  list.splice(i, 1);
  fxVibrate(30); /* E4-05 成就奖励领取触感 */
  /* 金币不在这里直接加：统一由 showGift 入账（否则礼包弹窗点开时再加一遍 = 双倍） */
  const ach = getAchievements().find(function (a) {
    return idEq(a.id, id);
  });
  saveData();
  renderAchListOnly();
  /* 成就领取：双叮咚音效 */
  playSound('reward');
  showGift('🏅 成就奖励：' + (ach ? ach.name + '「' + ach.icon + '」' : '成就'), ACH_REWARD_COINS);
}
/* 只重渲染成就列表（不触发整页 renderStats，避免滚动位置跳动） */
function renderAchListOnly() {
  const el = document.getElementById('achievementList');
  if (!el) return;
  const achievements = getAchievements();
  const unlockedCount = achievements.filter(function (a) {
    return a.unlocked;
  }).length;
  const achGroups = ['基础', '坚持', '作息', '挑战', '战标', '段位', '种树', '记录', '习惯', '时长'];
  let achHtml =
    '<div style="width:100%;margin-bottom:var(--sp-6);"><div style="font-size:var(--fs-title);color:var(--text);font-weight:700;">已解锁 ' +
    unlockedCount +
    ' / ' +
    achievements.length +
    '</div><div style="height:8px;background:var(--bg);border-radius:var(--radius-xs);overflow:hidden;margin-top:var(--sp-4);"><div style="height:100%;width:' +
    (achievements.length ? (unlockedCount / achievements.length) * 100 : 0) +
    '%;background:linear-gradient(90deg,var(--primary),var(--yellow));border-radius:var(--radius-xs);transition:width .4s;"></div></div></div>';
  /* 层级总览：把成就按「达成所需时间」分成 入门/铜/银/金 四档。
     8 个「第一次做某事」的成就与「连续 100 天」这类长期目标放在同一层展示，
     前者本质是**功能引导**，同权会让整面墙失去区分度。
     本处**只动展示**：不碰任何 cond、不动 unlockedAchievements、不影响导出。 */
  const _TIERS = [
    { k: 'guide', label: '入门', color: '#9E9E9E' },
    { k: 'bronze', label: '铜', color: '#C87F33' },
    { k: 'silver', label: '银', color: '#94A3B0' },
    { k: 'gold', label: '金', color: '#D9A404' }
  ];
  achHtml += '<div style="display:flex;flex-wrap:wrap;gap:var(--sp-6);justify-content:center;width:100%;">';
  _TIERS.forEach(function (T) {
    const list = achievements.filter(function (a) { return a.tier === T.k; });
    if (!list.length) return;
    const lit = list.filter(function (a) { return a.unlocked; }).length;
    achHtml +=
      '<div style="flex:1 1 62px;min-width:62px;box-sizing:border-box;padding:var(--sp-6) var(--sp-4);border-radius:var(--radius-xs);' +
      'background:var(--bg);border:1.5px solid ' + T.color + ';text-align:center;">' +
      '<div style="font-size:var(--fs-caption);color:var(--text-light);">' + T.label + '</div>' +
      '<div style="font-size:var(--fs-title);font-weight:800;color:' + (lit ? T.color : 'var(--text-light)') + ';line-height:1.25;">' +
      lit + '<span style="font-size:var(--fs-caption);font-weight:400;color:var(--text-light);">/' + list.length + '</span>' +
      '</div></div>';
  });
  achHtml += '</div>';
  achGroups.forEach(function (g) {
    const items = achievements.filter(function (a) {
      return a.group === g;
    });
    if (!items.length) return;
    const lit = items.filter(function (a) {
      return a.unlocked;
    }).length;
    achHtml +=
      '<div style="width:100%;margin-top:var(--sp-10);margin-bottom:var(--sp-6);font-size:var(--fs-title);font-weight:700;color:var(--text);text-align:left;">' +
      g +
      ' 系列 <span style="font-size:var(--fs-body);color:var(--text-light);font-weight:400;">' +
      lit +
      '/' +
      items.length +
      '</span></div>';
    achHtml +=
      '<div style="display:flex;flex-wrap:wrap;gap:var(--sp-8);justify-content:center;width:100%;">' +
      items
        .map(function (a) {
          const ok = a.unlocked;
          const pend = ok && (appData.pendingAchRewards || []).indexOf(a.id) >= 0;
          return (
            '<div style="text-align:center;padding:var(--sp-6) var(--sp-2);width:88px;border-radius:var(--radius);border:2px solid ' +
            (ok ? a.color : 'var(--border)') +
            ';background:' +
            (ok ? a.bg || '#fff' : 'var(--surface-2)') +
            ';opacity:' +
            (ok ? '1' : '0.45') +
            ';filter:' +
            (ok ? 'none' : 'grayscale(1)') +
            ';' +
            (ok ? 'box-shadow:0 0 8px ' + a.color : '') +
            ';position:relative;"><div style="font-size:26px;line-height:1;">' +
            a.icon +
            '</div><div style="font-size:var(--fs-body);font-weight:700;margin-top:var(--sp-2);color:' +
            (ok ? a.color : 'var(--text-3)') +
            ';">' +
            a.name +
            '</div><div style="font-size:var(--fs-caption);color:var(--text-light);line-height:1.3;margin-top:var(--sp-2);">' +
            a.desc +
            '</div>' +
            (pend
              ? '<div style="position:absolute;top:-6px;right:-6px;font-size:var(--fs-tiny);background:var(--yellow);color:#fff;border-radius:50%;width:24px;height:24px;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,.2);" onclick="claimAchievementReward(\'' +
                a.id +
                '\')" title="领取奖励">🎁</div>'
              : ok
                ? '<div style="position:absolute;top:-6px;right:-6px;font-size:var(--fs-body);background:var(--fill-primary);color:var(--on-fill);border-radius:50%;width:20px;height:20px;display:flex;align-items:center;justify-content:center;">✓</div>'
                : '') +
            '</div>'
          );
        })
        .join('') +
      '</div>';
  });
  el.innerHTML = achHtml;
}

/* ===== renderStatsExtras 区块拆分 =====
 * 4 大渲染块原样搬为独立顶层函数（紧贴本函数上方、同 SC 签名），
 * 逻辑 / HTML / SVG / 顺序零改写。 */
function renderQualityStack(SC) {
  const _qc = document.getElementById('qualityChart');
  if (_qc) {
    const any = SC.day7.some(function (d) {
      return d.full || d.half || d.inc;
    });
    if (!any) {
      _qc.innerHTML =
        '<div style="text-align:center;color:var(--text-light);font-size:var(--fs-body);padding:40px 0;">暂无数据</div>';
    } else {
      /* ECharts（Apache-2.0）：完成质量堆叠柱；失败/折叠未展开用下面手写兜底 */
      if (typeof ecQuality === 'function' && ecQuality(SC, _qc)) return;
      _qc.innerHTML =
        '<div class="q7-row">' +
        SC.day7
          .map(function (d) {
            const total = d.full + d.half + d.inc;
            const h = function (v) {
              return total ? Math.round((v / total) * 100) : 0;
            };
            return (
              '<div class="q7-col">' +
              (d.full
                ? '<div class="q7-seg" style="background:var(--green);border-radius:var(--radius-xs);height:' + h(d.full) + '%;"></div>'
                : '') +
              (d.half
                ? '<div class="q7-seg" style="background:var(--yellow);border-radius:var(--radius-xs);height:' + h(d.half) + '%;"></div>'
                : '') +
              (d.inc ? '<div class="q7-seg" style="background:var(--red);border-radius:var(--radius-xs);height:' + h(d.inc) + '%;"></div>' : '') +
              '</div>'
            );
          })
          .join('') +
        '</div>' +
        '<div class="q7-row q7-labs">' +
        SC.day7
          .map(function (d) {
            return '<div class="q7-lab">' + d.label.replace(/^(\d+\/)/, '<span class="lbl-m">$1</span>') + '</div>';
          })
          .join('') +
        '</div>';
    }
  }
  /* 专注时长分布 */
}

/* renderTaskCompareChart 已随「📋 任务完成度（计划 vs 实际）」板块移除（2026-11-07）。
   渲染端留着只会让静态 id 检查报「#taskChart 缺失」，所以整段删掉；
   取数端 buildTaskCompareRows 仍在（其它分析还在用），没有连带影响。 */

/* 打断分析的区间态：默认「月」，四档 day|month|year|all。
   ⚠️ 只改这一张卡片的取数区间，**不动 SC 里的全量口径** ——
   统计页底部「评价」（ANALYZERS.interrupt）说的是整体历史，跟着区间变反而更乱。 */
let _intScope = 'month';
let _intOffset = 0;
function intScopeSet(s) {
  if (_intScope === s) return;
  _intScope = s;
  _intOffset = 0; /* 换粒度回当期，否则「日 -3」切到「年」会跳到 3 年前 */
  renderInterruptAnalysis();
}
function intShift(d) {
  _intOffset = Math.min(0, _intOffset + d); /* 不许翻到未来（未来必然空，只会让人以为坏了） */
  renderInterruptAnalysis();
}
/* 卡片头：分段选择器 + ◀ 区间 ▶（累计档没有「上一期」，只留标签） */
function intHeadHtml(R) {
  const seg = [
    ['day', '日'],
    ['month', '月'],
    ['year', '年'],
    ['all', '累计']
  ]
    .map(function (it) {
      const on = _intScope === it[0];
      return (
        '<button onclick="intScopeSet(\'' +
        it[0] +
        '\')" style="border:0;padding:var(--sp-2) var(--sp-12);font-size:var(--fs-note);font-weight:700;cursor:pointer;background:' +
        (on ? 'var(--primary)' : 'transparent') +
        ';color:' +
        (on ? '#fff' : 'var(--text-light)') +
        ';">' +
        it[1] +
        '</button>'
      );
    })
    .join('');
  const arrowBtn = function (fn, txt, title) {
    return (
      '<button onclick="' +
      fn +
      '" title="' +
      title +
      '" style="border:0;background:transparent;color:var(--text-light);font-size:var(--fs-note);cursor:pointer;padding:0 4px;">' +
      txt +
      '</button>'
    );
  };
  const right =
    _intScope === 'all'
      ? '<b style="color:var(--text);font-size:var(--fs-note);">' + R.label + '</b>'
      : arrowBtn('intShift(-1)', '◀', '上一期') +
        '<b style="color:var(--text);font-size:var(--fs-note);white-space:nowrap;">' +
        R.label +
        '</b>' +
        arrowBtn('intShift(1)', '▶', '下一期');
  return (
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:var(--sp-8);flex-wrap:wrap;margin-bottom:var(--sp-10);">' +
    '<span style="display:inline-flex;border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;background:var(--card);">' +
    seg +
    '</span>' +
    '<span style="display:inline-flex;align-items:center;gap:var(--sp-2);">' +
    right +
    '</span></div>'
  );
}
function renderInterruptAnalysis(SC) {
  const _ib = document.getElementById('interruptBox');
  if (!_ib) return;
  const R = interruptRangeOf(_intScope, _intOffset);
  const D = buildInterruptStats(R.from, R.to);
  let html = intHeadHtml(R);
  if (D.rangeRecs === 0) {
    html += '这段时间还没有专注记录 —— 先专注一颗番茄，这里就会开始统计打断。';
  } else if (D.intCount === 0 && D.intSecTotal <= 0) {
    html += '🔔 这段时间没有打断记录，专注很干净！';
  } else {
    const mins = Math.round(D.intSecTotal / 60);
    const avg = D.intCount ? Math.round((D.intSecTotal / D.intCount / 60) * 10) / 10 : 0;
    const rate = D.rangePomos ? Math.round((D.intCount / D.rangePomos) * 100) : 0;
    html +=
      '🔔 打断 <b style="color:var(--red);">' +
      D.intCount +
      ' 次</b>，浪费 <b style="color:var(--red);">' +
      mins +
      ' 分钟</b>' +
      '<span style="color:var(--text-light);"> · 平均每次 ' +
      avg +
      ' 分钟 · 打断率 ' +
      rate +
      '%（每🍅平均 ' +
      Math.round((rate / 100) * 10) / 10 +
      ' 次）</span>';
    if (D.intReasonTop.length) {
      const maxN = Math.max.apply(
        null,
        D.intReasonTop
          .map(function (r) {
            return r.n;
          })
          .concat([1])
      );
      html +=
        '<div style="margin-top:var(--sp-8);display:flex;flex-direction:column;gap:var(--sp-4);">' +
        D.intReasonTop
          .map(function (r) {
            const pct = Math.round((r.n / maxN) * 100);
            const m = Math.round(r.sec / 60);
            return (
              '<div><div style="display:flex;justify-content:space-between;font-size:var(--fs-note);"><span>' +
              escapeHtml(r.reason) + /* 打断原因为用户自由输入（v2 扫描命中） */
              '</span><span style="color:var(--text-light);">' +
              r.n +
              '次' +
              (m > 0 ? ' · 约' + m + '分钟' : '') +
              '</span></div><div style="height:10px;border-radius:var(--radius-xs);background:rgba(128,128,128,.14);margin-top:var(--sp-2);"><div style="width:' +
              pct +
              '%;height:100%;background:var(--c-int);border-radius:var(--radius-xs);"></div></div></div>'
            );
          })
          .join('') +
        '</div>';
      const other = D.intReasonTop.find(function (r) {
        return r.reason === '📝 其他';
      });
      if (other && other.n >= 2)
        html +=
          '<div style="font-size:var(--fs-caption);color:var(--text-light);margin-top:var(--sp-6);">💡 「其他」不少？记录时在弹窗里写一句具体原因，会自动归入对应分类</div>';
    }
  }
  _ib.innerHTML = html;

}

/* ===== renderRankTrendChart 拆分 helper =====
 * rankTrendBuildPoints：rankFeedback 事件解析 + 30 天窗口按日聚合（返回 points）
 * rankTrendCfg：尺寸 / 上下限(段位档取整) / 坐标刻度换算
 * rankTrendSegmentInfo：曲线分段 + 赛季结束断点（两段判定同源，避免重复遍历） */
function rankTrendBuildPoints(feedback) {
  const events = [];
  (feedback || []).forEach(function (f) {
    const p = _eventsParser(f);
    if (p) events.push(p);
  });
  events.sort(function (a, b) {
    return a.t - b.t;
  });
  let points = [];
  if (events.length) {
    const dayMap = {};
    events.forEach(function (e) {
      const k = getDateStr(new Date(e.t));
      dayMap[k] = (dayMap[k] || 0) + e.d;
    });
    const todayD = new Date();
    todayD.setHours(0, 0, 0, 0);
    const startD = todayD.getTime() - 29 * DAY_MS;
    const earliestD = events[0].t;
    const ed = new Date(earliestD);
    ed.setHours(0, 0, 0, 0);
    const realStart = startD < ed.getTime() ? startD : ed.getTime();
    let pre = 0;
    events.forEach(function (e) {
      if (e.t < realStart) pre += e.d;
    });
    let acc = pre;
    for (let t = realStart; t <= todayD.getTime(); t += DAY_MS) {
      const k = getDateStr(new Date(t));
      acc += dayMap[k] || 0;
      points.push({ t: t, label: new Date(t).getMonth() + 1 + '/' + new Date(t).getDate(), val: Math.max(0, acc) });
    }
  }
  return points;
}
function rankTrendCfg(points, curStars) {
  /* 边距随轴标签字号（--fs-caption 14px）放大，避免左侧数值被裁 */
  const W = 320, H = 180, pL = 48, pR = 12, pT = 22, pB = 30;
  const cW = W - pL - pR, cH = H - pT - pB;
  const _vals = points.map(function (p) { return p.val; }).concat([curStars]);
  const _vMin = Math.min.apply(null, _vals);
  const _vMax = Math.max.apply(null, _vals);
  /* 纵向窗口贴着数据走，而不是固定从 0 拉到段位天花板。
     累计星数一路贴顶时，每天涨几颗在 1100 的刻度里几乎看不出来 ——
     这正是「近 30 天波动特别小、不直观」的根因。这里按窗口内极差留 15% 余量，
     数据本身平（极差 0）时给 3 颗的最小余量，避免除零也避免一条死平线看不出变化。 */
  const _span = Math.max(_vMax - _vMin, 1);
  const _pad = Math.max(3, Math.round(_span * 0.15));
  const maxVal = _vMax + _pad;
  const minVal = Math.max(0, _vMin - _pad);
  const _tiers = [40, 100, 210, 350, 500, 650, 1100];
  /* 窗口里没有段位线时，改画窗口上下界数值，否则左侧一根刻度都没有 */
  const _tiersInside = _tiers.filter(function (t) { return t > minVal && t < maxVal; }).length;
  const xScale = function (i) { return pL + (points.length === 1 ? cW / 2 : (i / (points.length - 1)) * cW); };
  const yScale = function (v) { return pT + cH - ((v - minVal) / (maxVal - minVal)) * cH; };
  return { W: W, H: H, pL: pL, pR: pR, pT: pT, pB: pB, maxVal: maxVal, minVal: minVal, showAxisLabels: _tiersInside === 0, xScale: xScale, yScale: yScale };
}
function rankTrendSegmentInfo(points) {
  const segments = [];
  let cur = [];
  let lastV = null;
  points.forEach(function (p, i) {
    if (i > 0 && p.val <= 0 && lastV > 20) {
      segments.push(cur);
      cur = [p];
    } else {
      cur.push(p);
    }
    lastV = p.val;
  });
  if (cur.length) segments.push(cur);
  const ends = [];
  for (let i = 1; i < points.length; i++) {
    if (points[i].val <= 0 && points[i - 1].val > 20) {
      ends.push(i);
    }
  }
  return { segments: segments, ends: ends };
}

function renderRankTrendChart(SC) {
  const _rb = document.getElementById('rankTrendBox');
  if (_rb) {
    const points = rankTrendBuildPoints(appData.rankSystem.rankFeedback || []); /* 事件解析+30天窗口聚合已提顶层 helper */
    const _tierLine = [
      { s: 0, n: '🥉青铜' },
      { s: 40, n: '🥈白银' },
      { s: 100, n: '🥇黄金' },
      { s: 210, n: '💎钻石' },
      { s: 350, n: '💠钻石V' },
      { s: 500, n: '⭐星耀' },
      { s: 650, n: '🔥王者' }
    ];
    if (!points.length) {
      _rb.innerHTML =
        '<div style="text-align:center;color:var(--text-light);font-size:var(--fs-body);padding:30px 0;">暂无上分记录，<br>完成段位任务后这里会展示上分曲线</div>';
    } else {
      const _cfg = rankTrendCfg(points, SC.rankData.stars || 0); /* 尺寸/刻度已提顶层 helper */
      const W = _cfg.W, H = _cfg.H, pL = _cfg.pL, pR = _cfg.pR, pT = _cfg.pT, pB = _cfg.pB;
      const maxVal = _cfg.maxVal, minVal = _cfg.minVal;
      const xScale = _cfg.xScale, yScale = _cfg.yScale;
      /* 段位水平线（只在范围内的） */
      let tiersSvg = '';
      _tierLine.forEach(function (t) {
        if (t.s > minVal && t.s < maxVal) {
          const y = yScale(t.s);
          tiersSvg +=
            '<line x1="' +
            pL +
            '" y1="' +
            y +
            '" x2="' +
            (W - pR) +
            '" y2="' +
            y +
            '" stroke="var(--c-grid)" stroke-width="1" stroke-dasharray="3,3"/>' +
            '<text x="' +
            (pL - 4) +
            '" y="' +
            (y + 3) +
            '" style="font-size:var(--fs-caption);font-weight:600" text-anchor="end" fill="var(--text-light)">' +
            t.n +
            ' ' +
            t.s +
            '</text>';
        }
      });
      /* 曲线：分段（赛季结束 = val 骤降≈0 处断开；断点与分段同源 提为 rankTrendSegmentInfo） */
      /* 窗口里没有段位线可参照时，用上下界数值补左侧刻度（自适应纵轴的必要搭配） */
      if (_cfg.showAxisLabels) {
        tiersSvg +=
          '<text x="' + (pL - 4) + '" y="' + (pT + 8) + '" style="font-size:var(--fs-caption);font-weight:600" text-anchor="end" fill="var(--text-light)">' + Math.round(maxVal) + '</text>' +
          '<text x="' + (pL - 4) + '" y="' + (H - pB + 2) + '" style="font-size:var(--fs-caption);font-weight:600" text-anchor="end" fill="var(--text-light)">' + Math.round(minVal) + '</text>';
      }
      const segInfo = rankTrendSegmentInfo(points);
      const segments = segInfo.segments;
      /* 填充：最后一段橙色，前面灰色 */
      const fillSegment = function (seg, color) {
        if (seg.length < 2) return '';
        let path = 'M ' + xScale(0) + ',' + yScale(seg[0].val);
        seg.forEach(function (p, i) {
          if (i > 0) path += ' L ' + xScale(i) + ',' + yScale(p.val);
        });
        path += ' L ' + xScale(seg.length - 1) + ',' + yScale(minVal) + ' L ' + xScale(0) + ',' + yScale(minVal) + ' Z';
        return '<path d="' + path + '" fill="' + color + '" opacity="0.3"/>';
      };
      let linePath = '';
      points.forEach(function (p, i) {
        linePath += (i === 0 ? 'M' : ' L') + xScale(i) + ' ' + yScale(p.val);
      });
      let areaSvg = '';
      const seasonEnds = segInfo.ends; /* 断点已在 rankTrendSegmentInfo 计算 */
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      for (let i = 0; i < segments.length; i++) {
        const isLast = i === segments.length - 1;
        areaSvg += fillSegment(segments[i], isLast ? '#FF8A50' : '#888');
      }
      /* 赛季结束竖虚线 + 标签（断点集 = segInfo.ends） */
      let seasonSvg = '';
      seasonEnds.forEach(function (i) {
        const x = xScale(i);
        const y = yScale(0);
        seasonSvg +=
          '<line x1="' +
          x +
          '" y1="' +
          pT +
          '" x2="' +
          x +
          '" y2="' +
          (H - pB) +
          '" stroke="var(--text-light)" stroke-width="1" stroke-dasharray="2,3" opacity="0.5"/>' +
          '<rect x="' +
          (x - 26) +
          '" y="' +
          (pT - 2) +
          '" width="52" height="14" rx="3" fill="var(--bg)" stroke="var(--text-light)" stroke-width="0.5"/>' +
          '<text x="' +
          x +
          '" y="' +
          (pT + 9) +
          '" style="font-size:var(--fs-caption);font-weight:600" text-anchor="middle" fill="var(--text-light)">赛季结束</text>';
      });
      /* 数据点 */
      let dotsSvg = '';
      points.forEach(function (p, i) {
        const x = xScale(i),
          y = yScale(p.val);
        const c = segments.length && segments[segments.length - 1].indexOf(p) >= 0 ? '#FF8A50' : '#666';
        dotsSvg += '<circle cx="' + x + '" cy="' + y + '" r="4.5" fill="' + c + '" stroke="#fff" stroke-width="1.5"/>';
      });
      /* X 轴日期：起点 / 终点 */
      const xLabels =
        '<text x="' +
        pL +
        '" y="' +
        (H - 6) +
        '" font-size="10" fill="var(--text-light)">' +
        points[0].label +
        '</text>' +
        '<text x="' +
        (W - pR) +
        '" y="' +
        (H - 6) +
        '" font-size="10" text-anchor="end" fill="var(--text-light)">' +
        points[points.length - 1].label +
        '</text>';
      const svg =
        '<svg viewBox="0 0 ' +
        W +
        ' ' +
        H +
        '" style="width:100%;height:180px;display:block;">' +
        '<line x1="' +
        pL +
        '" y1="' +
        pT +
        '" x2="' +
        pL +
        '" y2="' +
        (H - pB) +
        '" stroke="var(--c-axis)" stroke-width="1"/>' +
        '<line x1="' +
        pL +
        '" y1="' +
        (H - pB) +
        '" x2="' +
        (W - pR) +
        '" y2="' +
        (H - pB) +
        '" stroke="var(--c-axis)" stroke-width="1"/>' +
        tiersSvg +
        areaSvg +
        seasonSvg +
        '<path d="' +
        linePath +
        '" fill="none" stroke="#FF6B4A" stroke-width="2"/>' +
        dotsSvg +
        xLabels +
        '</svg>';
      const curTier = SC.rankData.tier;
      const header =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:var(--sp-4);font-size:var(--fs-note);color:var(--text-light);">' +
        '<span>近 30 天 · 共 ' +
        points.length +
        ' 天</span>' +
        '<span>当前：<b style="color:' +
        curTier.color +
        ';">' +
        curTier.icon +
        ' ' +
        curTier.name +
        '</b> ' +
        SC.rankData.stars +
        ' ⭐</span>' +
        '</div>';
      /* ECharts（Apache-2.0）：上分趋势折线 + 段位参考线；失败/折叠未展开 → 手写 header + SVG */
      if (!(typeof ecRankTrend === 'function' && ecRankTrend(_rb, header, points, _tierLine, minVal, maxVal, svg)))
        _rb.innerHTML = header + svg;
    }
  }
  /* 专注段数：努力积分 + 分段难度 */
}
/* ===== renderStatsExtras 二次区块拆分 =====
 * 纯平移：周对比/时长分布/近8周/段位卡 4 个剩余大块再拆为独立顶层函数（紧贴本函数上方），
 * 统一签名 (SC)（与 先例一致）；主函数保留指标卡+已拆函数调用序 */
function renderWeekCompareChart(SC) {
  /* 本周 vs 上周 */
  const _wc = document.getElementById('weekCompare');
  if (_wc) {
    const n = SC.weekNow,
      p = SC.weekPrev;
    if (SC.totalFull + SC.totalAll === 0) {
      _wc.innerHTML =
        '<div style="grid-column:1/3;text-align:center;color:var(--text-light);font-size:var(--fs-body);padding:var(--sp-12);">完成番茄后这里会对比本周与上周</div>';
    } else {
      const _row = function (label, nowV, prevV, fmt) {
        const diff = nowV - prevV;
        const arrow = diff > 0 ? '▲' : diff < 0 ? '▼' : '—';
        const col = diff > 0 ? 'var(--green)' : diff < 0 ? 'var(--red)' : 'var(--text-light)';
        return (
          '<div style="background:var(--card);border:1px solid var(--border-strong);border-radius:var(--radius);padding:var(--sp-8) var(--sp-10);text-align:center;"><div style="font-size:var(--fs-note);color:var(--text-light);font-weight:700;">' +
          label +
          '</div><div style="font-size:var(--fs-hero);font-weight:900;margin-top:var(--sp-2);">' +
          fmt(nowV) +
          '</div><div style="font-size:var(--fs-note);color:' +
          col +
          ';font-weight:700;">' +
          arrow +
          (diff === 0 ? ' 持平' : (diff > 0 ? ' +' : ' ') + diff) +
          '</div></div>'
        );
      };
      _wc.innerHTML =
        _row('本周🍅', n.full, p.full, function (v) {
          return v;
        }) +
        _row('专注分钟', n.mins, p.mins, function (v) {
          return fmtUnitLarge(v);
        }) +
        _row('打断次数', n.ints, p.ints, function (v) {
          return v;
        }) +
        _row('专注效率', n.eff != null ? n.eff : 0, p.eff != null ? p.eff : 0, function (v) {
          return v + '%';
        });
    }
  }
}

function renderDurDistribution(SC) {
  const _dc = document.getElementById('durChart');
  if (_dc) {
    const labels = ['<15分', '15-25分', '25-35分', '35+分'];
    const max = Math.max.apply(null, SC.durBuckets.concat([1]));
    /* ECharts（Apache-2.0）：画得成就清容器重画；失败/折叠未展开则保留下面的手写兜底 */
    if (typeof ecDur === 'function' && ecDur(SC, _dc)) return;
    _dc.innerHTML =
      '<div style="display:flex;align-items:flex-end;height:130px;gap:var(--sp-8);justify-content:center;">' +
      SC.durBuckets
        .map(function (v, i) {
          return (
            '<div style="display:flex;flex-direction:column;align-items:center;gap:var(--sp-4);"><div style="width:38px;background:var(--c-energy);border-radius:var(--radius-xs) var(--radius-xs) 0 0;height:' +
            Math.max(2, Math.round((v / max) * 120)) +
            'px;display:flex;align-items:flex-start;justify-content:center;color:#fff;font-size:var(--fs-caption);font-weight:800;padding-top:var(--sp-2);">' +
            v +
            '</div><div style="font-size:var(--fs-caption);color:var(--text-light);">' +
            labels[i] +
            '</div></div>'
          );
        })
        .join('') +
      '</div>';
  }
}

function renderWeek8Chart(SC) {
  const _w8 = document.getElementById('week8Chart');
  if (_w8) {
    const max = Math.max.apply(
      null,
      SC.week8
        .map(function (w) {
          return w.full;
        })
        .concat([1])
    );
    /* ECharts（Apache-2.0）：每周节奏柱；失败/折叠未展开用下面手写兜底 */
    if (typeof ecWeek8 === 'function' && ecWeek8(SC, _w8)) return;
    _w8.innerHTML =
      '<div class="w8-row">' +
      SC.week8
        .map(function (w) {
          return (
            '<div class="w8-col"><div class="w8-bar" style="background:' +
            (w.isCurrent ? 'var(--primary)' : 'var(--c-energy)') +
            ';height:' +
            Math.max(2, Math.round((w.full / max) * 100)) +
            'px;">' +
            w.full +
            '</div><div class="w8-lab">' +
            w.label.replace(/^(\d+\/)/, '<span class="lbl-m">$1</span>') +
            '</div>' +
            (w.isCurrent ? '<div class="w8-cur">本周</div>' : '') +
            '</div>'
          );
        })
        .join('') +
      '</div>';
  }
}
