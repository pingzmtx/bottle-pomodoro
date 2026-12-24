/*
 * 函数索引（TOC）：renderFocusRankBox/renderStatsExtras/toggleTodayAnalysis/calcTodayAnalysisBase/buildTodayInsight/buildTodayAnalysisGoals/buildTodayAdviceHTML/renderTodayAnalysis/toggleAllBlockAnalysis/renderAllBlockAnalysis
 */
// @layer: L1
/* ============================================================
 * ui_misc_analysis.js · 由 ui_misc.js 第 690–1328 行连续段拆出（纯移动，不改逻辑）
 * 职责：专注段位盒 / 今日分析 / 全区块分析 / 每日一语词库与渲染
 * ============================================================ */
function renderFocusRankBox(SC) {
  const _fr = document.getElementById('focusRankBox');
  if (_fr) {
    const fr = SC.focusRank;
    if (!fr || !fr.seg) {
      _fr.innerHTML =
        '<span style="color:var(--text-light);font-size:var(--fs-body);">完成第一个番茄后，这里会显示你的专注段数</span>';
    } else {
      const pct = Math.min(100, Math.round((fr.remain / fr.needNext) * 100));
      const glow = fr.seg >= 80 ? 'box-shadow:0 0 14px ' + fr.color + '66;' : '';
      const tierTip =
        fr.seg < 10
          ? '刚起步，多专注就能快速升段'
          : fr.seg < 30
            ? '小有所成，坚持每天做番茄就能稳定升段'
            : fr.seg < 50
              ? '已经是老玩家了，每升一段都值得庆祝'
              : fr.seg < 70
                ? '高段数，每一段都是长期坚持的证明'
                : fr.seg < 90
                  ? '传说段数，极少有人能走到这里'
                  : fr.seg >= 100
                    ? '100 段目标达成！难度已封顶，之后每段都是纯粹的坚持，继续突破更高段数'
                    : '';
      /* 冲段徽章：破限(连击≥7) / 冲刺(连击1-6或今日已8+) / 无 */
      const _sp = fr.sprint || { todayCount: 0, streak: 0, mult: 1.2, mode: 'normal', base: 8 };
      let _spBadge = '';
      if (_sp.mode === 'break') {
        _spBadge =
          '<div style="display:flex;align-items:center;gap:var(--sp-6);margin-top:var(--sp-8);padding:var(--sp-6) var(--sp-10);border-radius:var(--radius);background:linear-gradient(90deg,rgba(255,138,80,.20),rgba(255,213,79,.10));border:1px solid var(--accent);font-size:var(--fs-note);font-weight:700;">' +
          '<span style="color:var(--accent);">⚡ 破限冲刺</span>' +
          '<span style="color:var(--text-light);font-weight:500;">连续 ' +
          _sp.streak +
          ' 天 12+🍅 · 今日第 9 个起积分 ×' +
          _sp.mult +
          '</span>' +
          '</div>';
      } else if (_sp.mode === 'sprint') {
        const _sprTxt =
          _sp.streak >= 1
            ? '连续 ' + _sp.streak + ' 天冲刺 · 今日第 9 个起 ×' + _sp.mult
            : '今日已 ' + _sp.todayCount + ' 个 · 第 9 个起 ×' + _sp.mult;
        _spBadge =
          '<div style="display:flex;align-items:center;gap:var(--sp-6);margin-top:var(--sp-8);padding:var(--sp-6) var(--sp-10);border-radius:var(--radius);background:rgba(255,138,80,.10);border:1px dashed var(--accent);font-size:var(--fs-note);font-weight:700;">' +
          '<span style="color:var(--accent);">🔥 冲刺中</span>' +
          '<span style="color:var(--text-light);font-weight:500;">' +
          _sprTxt +
          '</span>' +
          '</div>';
      }
      _fr.innerHTML =
        '<div style="display:flex;align-items:center;gap:var(--sp-16);padding:var(--sp-8) var(--sp-4);">' +
        '<div style="width:120px;height:120px;border-radius:50%;background:radial-gradient(circle at 32% 30%,#fff,#eee);border:5px solid ' +
        fr.color +
        ';display:flex;flex-direction:column;align-items:center;justify-content:center;' +
        glow +
        '"><div style="font-size:54px;font-weight:900;color:' +
        fr.color +
        ';line-height:1;">' +
        fr.seg +
        '</div><div style="font-size:var(--fs-caption);color:var(--text-light);letter-spacing:3px;margin-top:var(--sp-2);">段</div></div>' +
        '<div style="flex:1;min-width:0;">' +
        '<div style="font-size:var(--fs-hero);font-weight:900;color:' +
        fr.color +
        ';">' +
        fr.icon +
        ' ' +
        fr.tier +
        '</div>' +
        '<div style="font-size:var(--fs-note);color:var(--text-light);margin:var(--sp-2) 0 var(--sp-6);line-height:1.5;">累计 ' +
        fr.points +
        ' 积分 · ' +
        tierTip +
        '</div>' +
        '<div style="height:14px;border-radius:var(--radius-sm);background:rgba(128,128,128,.16);overflow:hidden;"><div style="width:' +
        pct +
        '%;height:100%;background:linear-gradient(90deg,' +
        fr.color +
        ',#FFD54F);border-radius:var(--radius-sm);"></div></div>' +
        '<div style="font-size:var(--fs-caption);color:var(--text-light);margin-top:var(--sp-4);">距 段 ' +
        (fr.seg + 1) +
        ' 还差 <b style="color:' +
        fr.color +
        ';">' +
        Math.max(0, fr.needNext - fr.remain) +
        '</b> 积分 · 本段进度 ' +
        fr.remain +
        '/' +
        fr.needNext +
        '</div>' +
        '</div></div>' +
        '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:var(--sp-4);margin-top:var(--sp-8);">' +
        '<div style="background:var(--card);border-radius:var(--radius-sm);padding:var(--sp-6) var(--sp-2);text-align:center;"><div style="font-size:var(--fs-body);font-weight:800;color: var(--primary-ink);">' +
        fmtUnitLarge(fr.raw.focusMin || 0) +
        '</div><div style="font-size:var(--fs-tiny);color:var(--text-light);">专注分钟</div></div>' +
        '<div style="background:var(--card);border-radius:var(--radius-sm);padding:var(--sp-6) var(--sp-2);text-align:center;"><div style="font-size:var(--fs-body);font-weight:800;color: var(--green-ink);">' +
        (fr.raw.full || 0) +
        '</div><div style="font-size:var(--fs-tiny);color:var(--text-light);">完整🍅</div></div>' +
        '<div style="background:var(--card);border-radius:var(--radius-sm);padding:var(--sp-6) var(--sp-2);text-align:center;"><div style="font-size:var(--fs-body);font-weight:800;color: var(--yellow-ink);">' +
        ((fr.raw.half || 0) + (fr.raw.inc || 0)) +
        '</div><div style="font-size:var(--fs-tiny);color:var(--text-light);">半个+未完成</div></div>' +
        '<div style="background:var(--card);border-radius:var(--radius-sm);padding:var(--sp-6) var(--sp-2);text-align:center;"><div style="font-size:var(--fs-body);font-weight:800;color:' +
        fr.color +
        ';">' +
        fr.points +
        '</div><div style="font-size:var(--fs-tiny);color:var(--text-light);">总积分</div></div>' +
        '</div>' +
        (_spBadge || '') +
        '<div style="margin-top:var(--sp-10);border:1px solid var(--border);border-radius:var(--radius-input);overflow:hidden;">' +
        '<div onclick="toggleSegRules()" style="display:flex;justify-content:space-between;align-items:center;padding:var(--sp-8) var(--sp-12);background:var(--card);cursor:pointer;-webkit-tap-highlight-color:transparent;">' +
        '<span style="font-size:var(--fs-note);font-weight:800;color:var(--text-light);">📜 规则与冲段</span>' +
        '<span id="segRulesArrow" style="font-size:var(--fs-caption);color:var(--text-light);">' +
        (_segRulesOpen ? '▾' : '▸') +
        '</span>' +
        '</div>' +
        '<div id="segRulesBody" style="display:' +
        (_segRulesOpen ? 'block' : 'none') +
        ';padding:var(--sp-10) var(--sp-12);border-top:1px solid var(--border);font-size:var(--fs-caption);color:var(--text-light);line-height:1.75;">' +
        '<div style="margin-bottom:var(--sp-10);">' +
        '<div style="font-size:var(--fs-note);font-weight:800;color:var(--text-light);margin-bottom:var(--sp-2);">🎯 积分怎么算</div>' +
        '<div>每专注 1 分钟 <b style="color:var(--text);">+1 积分</b>；完成完整🍅 <b style="color: var(--green-ink);">+5</b>、半个🍅 <b style="color: var(--yellow-ink);">+2</b>、未完成 <b style="color:var(--text-light);">+1</b></div>' +
        '</div>' +
        '<div style="margin-bottom:var(--sp-10);padding-top:var(--sp-8);border-top:1px solid var(--border);">' +
        '<div style="font-size:var(--fs-note);font-weight:800;color: var(--green-ink);margin-bottom:var(--sp-2);">📈 段数难度</div>' +
        '<div>30 段前轻松入门，之后难度逐档上升：每段所需积分平滑递增，越到后面越考验坚持。100 段是里程碑，之后难度固定不再加难，段数没有上限——能走多远，全看你自己。</div>' +
        '</div>' +
        '<div style="padding-top:var(--sp-8);border-top:1px solid var(--border);">' +
        '<div style="font-size:var(--fs-note);font-weight:800;color:var(--accent);margin-bottom:var(--sp-4);">🚀 冲段加速</div>' +
        '<div style="display:grid;grid-template-columns:62px 1fr;gap:var(--sp-2) var(--sp-8);">' +
        '<span style="font-weight:700;color:var(--accent);">基准线</span><span>每天前 8 个🍅积分照旧（原曲线不变）</span>' +
        '<span style="font-weight:700;color:var(--accent);">冲刺区</span><span>第 9 个🍅起，超额积分 ×1.2 起步</span>' +
        '<span style="font-weight:700;color:var(--accent);">连击</span><span>连续 1-6 天每天 12+🍅 → ×1.4</span>' +
        '<span style="font-weight:700;color:var(--accent);">破限</span><span>连续 ≥7 天每天 12+🍅 → ×1.8</span>' +
        '<span style="font-weight:700;color:var(--accent);">断连</span><span>某天不足 12 个 → 连击清零</span>' +
        '</div>' +
        '<div style="margin-top:var(--sp-6);padding:var(--sp-6) var(--sp-8);border-radius:var(--radius-sm);background:rgba(255,138,80,.10);">冲刺区积分加成，只奖励多出来的那份努力——冲得越猛，升得越快</div>' +
        '</div>' +
        '</div>' +
        '</div>';
    }
  }
}

function renderStatsExtras(SC) {
  /* 指标卡：专注效率 + 平均专注时长 */
  const _se = document.getElementById('statEfficiency');
  if (_se) _se.textContent = SC.efficiency != null ? SC.efficiency + '%' : '--';
  const _sa = document.getElementById('statAvgDur');
  if (_sa) _sa.textContent = SC.avgDur != null ? SC.avgDur + '分' : '--';
  renderWeekCompareChart(SC);
  /* 完成质量堆叠（近7天） */
  /* () 已拆至 renderQualityStack(SC) */
  renderQualityStack(SC);
  renderDurDistribution(SC);
  /* 任务计划 vs 实际：逐任务双条形直观对比（预计条 vs 实际条） */
  renderWeek8Chart(SC);
  /* 打断分析：浪费时长 + 次数 + 平均每次 + 打断率 + 类别条形图 */
  /* () 已拆至 renderInterruptAnalysis(SC) */
  renderInterruptAnalysis(SC);
  /* () 已拆至 renderRankTrendChart(SC) */
  renderRankTrendChart(SC);
  renderFocusRankBox(SC);
}
/* 懒加载：点击「今日分析」展开时才计算；数据未变化则不重复计算 */
let _lastAnaKey = null;
function toggleTodayAnalysis() {
  const body = document.getElementById('todayAnalysisBody');
  const arrow = document.getElementById('todayAnalysisArrow');
  if (!body) return;
  if (body.style.display === 'none') {
    const C = getStatsCache();
    if (_lastAnaKey !== C.key) {
      renderTodayAnalysis();
      _lastAnaKey = C.key;
    }
    body.style.display = 'block';
    if (arrow) arrow.textContent = '▾';
  } else {
    body.style.display = 'none';
    if (arrow) arrow.textContent = '▸';
  }
}
/* ===== renderTodayAnalysis 今日分析拆分 =====
 * 基准计算段 / 结论文案段 / 目标雷达 / 行动建议 拆为 4 个独立顶层函数（紧贴本函数上方），
 * 渲染 helper 解构 ctx 还原原变量名；目标雷达使用全局常量与 rank 数据。 */
function calcTodayAnalysisBase(C, tb) {
  /* ---- 计算对比基准（近14天逐日） ---- */
  const days14 = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const ds = getDateStr(d);
    const b = C.byDate[ds] || null;
    days14.push({
      ds: ds,
      b: b,
      full: b ? b.full : 0,
      rate: b ? (b.full + b.half + b.incomplete ? b.full / (b.full + b.half + b.incomplete) : 0) : 0,
      intPer: b ? (b.full + b.half ? b.int / (b.full + b.half) : 0) : 0
    });
  }
  const w2 = days14.slice(0, 7),
    w1 = days14.slice(7, 14); // w1=近7天(含今天往前) w2=前7天
  const sum = function (arr, fn) {
    return arr.reduce(function (s, x) {
      return s + fn(x);
    }, 0);
  };
  const w1Full = sum(w1, function (x) {
      return x.full;
    }),
    w2Full = sum(w2, function (x) {
      return x.full;
    });
  const w1Rate =
      sum(w1, function (x) {
        return x.rate;
      }) / 7,
    w2Rate =
      sum(w2, function (x) {
        return x.rate;
      }) / 7;
  const w1Int =
      sum(w1, function (x) {
        return x.intPer;
      }) / 7,
    w2Int =
      sum(w2, function (x) {
        return x.intPer;
      }) / 7;
  const baseAvg =
    sum(days14, function (x) {
      return x.full;
    }) / 14; // 基线：近14天日均
  /* 断档日：近14天空窗的星期几 */
  const dowGap = [0, 0, 0, 0, 0, 0, 0];
  const dowCount = [0, 0, 0, 0, 0, 0, 0];
  days14.forEach(function (x) {
    const wd = new Date(x.ds + 'T00:00:00').getDay();
    dowCount[wd]++;
    if (x.full === 0) dowGap[wd]++;
  });
  let gapDow = -1,
    gapMax = 0;
  for (let i = 0; i < 7; i++) {
    if (dowCount[i] >= 2 && dowGap[i] > gapMax) {
      gapMax = dowGap[i];
      gapDow = i;
    }
  }
  const dowNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  /* 高效时段（历史全量，按占比） */
  const pSum = C.periods[0] + C.periods[1] + C.periods[2] + C.periods[3];
  const pn = ['早晨', '下午', '晚上', '深夜'];
  let bestP = 0;
  for (let i = 1; i < 4; i++) if (C.periods[i] > C.periods[bestP]) bestP = i;
  const bestPct = pSum ? Math.round((C.periods[bestP] / pSum) * 100) : 0;
  const pctArr = C.periods.map(function (v) {
    return pSum ? Math.round((v / pSum) * 100) : 0;
  });
  /* 今日时段 */
  const tpd = tb.pd || [0, 0, 0, 0];
  let todayBestP = 0;
  for (let i = 1; i < 4; i++) if (tpd[i] > tpd[todayBestP]) todayBestP = i;
  return {
    days14: days14,
    w1Full: w1Full,
    w2Full: w2Full,
    w1Rate: w1Rate,
    w2Rate: w2Rate,
    w1Int: w1Int,
    w2Int: w2Int,
    baseAvg: baseAvg,
    dowGap: dowGap,
    gapDow: gapDow,
    gapMax: gapMax,
    dowNames: dowNames,
    pSum: pSum,
    pn: pn,
    bestP: bestP,
    bestPct: bestPct,
    pctArr: pctArr,
    tpd: tpd,
    todayBestP: todayBestP
  };
}

function buildTodayInsight(C, tb, ctx, total, full) {
  const { w1Full, w2Full, w1Rate, w2Rate, w1Int, w2Int, baseAvg, gapDow, gapMax, dowNames,
          pSum, pn, bestP, bestPct, todayBestP, tpd } = ctx;
  /* ---- 生成分析结论（结论先行，数据作依据） ---- */
  const insight = [];
  if (total === 0) {
    insight.push({
      t: '🌱',
      s:
        '今天还没开始。你的基线是每天 ' +
        baseAvg.toFixed(1) +
        ' 个番茄' +
        (gapDow >= 0 && gapMax >= 1 ? '，' + dowNames[gapDow] + '是你最容易断档的日子，别让今天成为又一个空窗' : '') +
        '——种下第一个就成功一半。'
    });
  } else {
    /* 1. 状态趋势 */
    if (w2Full > 0 && w1Full !== w2Full) {
      const diff = Math.round(((w1Full - w2Full) / w2Full) * 100);
      insight.push({
        t: diff > 0 ? '📈' : '📉',
        s:
          '近一周完成 ' +
          w1Full +
          ' 个番茄，比上一周（' +
          w2Full +
          ' 个）' +
          (diff > 0 ? '提升 ' + diff + '%' : '下降 ' + Math.abs(diff) + '%') +
          (diff > 0 ? '，你的状态正在回升。' : '，可能是任务太重或太累了。')
      });
    } else if (w1Full > 0) {
      insight.push({ t: '📊', s: '近两周节奏稳定，日均 ' + baseAvg.toFixed(1) + ' 个番茄——你已经把专注变成了习惯。' });
    }
    /* 2. 完整率趋势 */
    if (total > 0 && w1Rate > 0 && Math.abs(w1Rate - w2Rate) >= 0.15) {
      insight.push({
        t: w1Rate > w2Rate ? '✨' : '⚠️',
        s:
          '完整率从 ' +
          Math.round(w2Rate * 100) +
          '% 变为 ' +
          Math.round(w1Rate * 100) +
          '%' +
          (w1Rate > w2Rate ? '，番茄质量在变好，保持！' : '，说明任务安排可能越来越满，试着砍掉一点。')
      });
    }
    /* 3. 打断归因 */
    if (w1Int > 0 && w1Int - w2Int >= 0.2 && full > 0) {
      insight.push({
        t: '⏸️',
        s:
          '近一周每个番茄平均被打断 ' +
          w1Int.toFixed(1) +
          ' 次（上周 ' +
          w2Int.toFixed(1) +
          ' 次），打断变多了——开始前 3 分钟清空桌面、手机静音试试。'
      });
    }
    /* 4. 高效时段 vs 今日 */
    if (pSum > 0 && todayBestP !== bestP && tpd[todayBestP] > 0) {
      insight.push({
        t: '⏰',
        s:
          '你的高效时段其实是' +
          pn[bestP] +
          '（历史占 ' +
          bestPct +
          '%），今天却主要在' +
          pn[todayBestP] +
          '完成——重要任务挪到' +
          pn[bestP] +
          '，效率会更高。'
      });
    } else if (pSum > 0 && tpd[todayBestP] > 0) {
      insight.push({ t: '⏰', s: '今天在' + pn[bestP] + '完成最多，正好是你的高效时段——安排得当，今天效率在线。' });
    }
    /* 5. 今日异常 */
    if (baseAvg > 0) {
      const dev = full - baseAvg;
      if (dev <= -baseAvg * 0.4) {
        insight.push({
          t: '⚠️',
          s:
            '今天 ' +
            full +
            ' 个，比你的基线（' +
            baseAvg.toFixed(1) +
            ' 个/天）低 ' +
            Math.round((-dev / baseAvg) * 100) +
            '%——状态不佳或任务太难？先别自责，明天降低一点难度找回节奏。'
        });
      } else if (dev >= baseAvg * 0.4) {
        insight.push({
          t: '🏆',
          s:
            '今天 ' +
            full +
            ' 个，超出基线（' +
            baseAvg.toFixed(1) +
            ' 个/天）' +
            Math.round((dev / baseAvg) * 100) +
            '%——超常发挥，记得奖励自己一下！'
        });
      }
    }
    /* 6. 作息画像 */
    if (C.earlyStreak >= 3 && C.earlyStreak > C.nightStreak) {
      insight.push({
        t: '🌅',
        s: '你是早起型选手（最长连续早起 ' + C.earlyStreak + ' 天）——早上的专注很宝贵，把最难的任务放在清晨。'
      });
    } else if (C.nightStreak >= 3) {
      insight.push({
        t: '🌙',
        s:
          '你是深夜型选手（最长连续深夜 ' +
          C.nightStreak +
          ' 天）——深夜效率高，但长期熬夜会透支状态，试着每周把 1-2 个深夜番茄挪到白天。'
      });
    }
    /* 7. 断档提醒 */
    if (gapDow >= 0 && gapMax >= 1 && full > 0) {
      insight.push({
        t: '📅',
        s:
          '过去两周里' +
          dowNames[gapDow] +
          '有 ' +
          gapMax +
          ' 次断档——这一天是不是有什么固定安排？提前规划一下，就能守住连续。'
      });
    }
    /* 8. 任务洞察 */
    const tlist = Object.keys(tb.tasks || {})
      .map(function (k) {
        return { n: k, c: tb.tasks[k] };
      })
      .sort(function (a, b) {
        return b.c - a.c;
      });
    if (tlist.length >= 3 && tlist[0].c >= 2 && tlist[0].c >= tlist[1].c * 2) {
      insight.push({
        t: '📋',
        s:
          '今天的精力明显集中在「' +
          tlist[0].n +
          '」（' +
          tlist[0].c +
          ' 个番茄），深度投入一件事的效果比分散好得多——继续保持单点突破。'
      });
    } else if (tlist.length >= 2) {
      insight.push({
        t: '📋',
        s: '今天做了 ' + tlist.length + ' 类任务，最投入的是「' + tlist[0].n + '」（' + tlist[0].c + ' 个）。'
      });
    }
  }
  return insight;
}

function buildTodayAnalysisGoals() {
  /* 目标雷达（一条） */
  const wc = countWeekTomatoes(getWeekStartStr());
  let nextB = null;
  for (let i = 0; i < WEEKLY_BADGES.length; i++) {
    const b = WEEKLY_BADGES[i];
    if (getBadgeState(b) === 'off' && b.goal - wc > 0 && (!nextB || b.goal - wc < nextB.goal - wc)) nextB = b;
  }
  const rs = appData.rankSystem || {};
  const tier = getRankFromStars(rs.stars || 0);
  const nextTier = RANK_TIERS[RANK_TIERS.indexOf(tier) + 1];
  const goals = [];
  if (nextB && nextB.goal - wc <= 15)
    goals.push('距「' + nextB.name + '」还差 ' + Math.max(1, Math.ceil(nextB.goal - wc)) + ' 个番茄');
  if (nextTier && nextTier.min - (rs.stars || 0) <= 15)
    goals.push('距「' + nextTier.name + '」段位还差 ' + (nextTier.min - (rs.stars || 0)) + ' 星');
  return goals;
}

function buildTodayAdviceHTML(ctx, C, total, full) {
  const { w1Int, w1Full, w2Full, pSum, pn, bestP } = ctx;
  let html = '';
  /* ===== 智能行动建议：基于数据给出可执行的操作建议 ===== */
  const advice = [];
  /* 建议1：连续断档天数的恢复 */
  if ((C.streak || 0) === 0 && C.activeDays >= 3) {
    advice.push('连续天数断了，今天种1个番茄就能重新开始——不用追求完美，先动起来。');
  } else if (w1Int > 1.5 && full > 0) {
  /* 建议2：打断过多时建议调短番茄 */
    advice.push(
      '打断频率偏高（平均' + w1Int.toFixed(1) + '次/番茄），试试把番茄时长从设置里调到15-20分钟，降低被打断概率。'
    );
  } else if (pSum > 0 && full === 0) {
  /* 建议3：高效时段没利用 */
    advice.push('你的高效时段是' + pn[bestP] + '，趁现在开始一个番茄效果最好。');
  } else if (total >= 3 && full / total < 0.5) {
  /* 建议4：完整率低 */
    advice.push('今天的完整率偏低，超过一半的番茄没做完——可能任务切得太碎，试试先做最重要的那一件。');
  } else if (w2Full > 0 && w1Full > w2Full && full > 0) {
  /* 建议5：状态回升鼓励 */
    advice.push('本周比上周进步了，保持这个势头——趁状态好可以多做一个。');
  }
  /* 建议6：习惯联动 */
  if (!appData.habits || appData.habits.length === 0) {
    advice.push('还没设置任何习惯打卡——去「计划」页面添加一个，和番茄联动每天额外+1树积分。');
  }
  /* 建议7：番茄树阶段提示 */
  const treePts = appData.tree.points || 0;
  if (treePts > 0 && treePts < 40) {
    advice.push('番茄树当前' + treePts + '🍅，再' + (40 - treePts) + '个就长成小树开始结果了。');
  }
  if (advice.length) {
    html += '<div style="margin-top:var(--sp-8);border-top:1px solid var(--border);padding-top:var(--sp-8);">';
    html += '<div style="font-size:var(--fs-title);font-weight:700;color: var(--green-ink);margin-bottom:var(--sp-4);">💡 行动建议</div>';
    advice.forEach(function (a) {
      html += '<div style="padding:var(--sp-2) 0;font-size:var(--fs-title);color:var(--text-light);line-height:1.6;">' + a + '</div>';
    });
    html += '</div>';
  }
  return html;
}

function renderTodayAnalysis() {
  const body = document.getElementById('todayAnalysisBody');
  if (!body) return;
  const C = getStatsCache();
  const tb = C.tb;
  const full = tb.full,
    half = tb.half,
    incomplete = tb.incomplete,
    ints = tb.int;
  const total = full + half + incomplete;
  /* 数据量门槛：历史不足 3 天或记录太少时不做分析，避免荒谬结论（仍展示各板块汇总的空态提示） */
  if (C.activeDays < 3 || C.totalAll < 5) {
    body.innerHTML =
      '<div style="color:var(--text-light);">📊 数据还在积累中（至少需要 3 天的记录）——再坚持几天，这里就能分析出你的专注规律了。</div>' +
      renderAllBlockAnalysis();
    return;
  }
  const ctx = calcTodayAnalysisBase(C, tb);
  const insight = buildTodayInsight(C, tb, ctx, total, full);
  const goals = buildTodayAnalysisGoals();
  let html = '';
  if (insight.length) {
    insight.forEach(function (x) {
      html += '<div style="padding:var(--sp-2) 0;">' + x.t + ' <b style="color:var(--text);">' + x.s + '</b></div>';
    });
  } else {
    html += '<div style="color:var(--text-light);">数据还在积累中——再记录几天，这里就能分析你的专注规律了。</div>';
  }
  if (goals.length)
    html +=
      '<div style="margin-top:var(--sp-6);border-top:1px solid var(--border);padding-top:var(--sp-6);">🎯 <b style="color: var(--primary-ink);">冲刺提醒：</b>' +
      goals.join(' · ') +
      '</div>';
  html += buildTodayAdviceHTML(ctx, C, total, full);
  body.innerHTML =
    html +
    renderAllBlockAnalysis() +
    /* 整个页面最后的小提示：说明懒加载机制，避免用户疑惑为什么重复展开内容不变 */
    '<div style="margin-top:var(--sp-14);padding:var(--sp-8) var(--sp-12);border-radius:var(--radius);background:var(--bg);border:1px solid var(--hairline);font-size:var(--fs-caption);color:var(--text-light);line-height:1.7;">' +
    '💡 分析加载说明：所有「💡 数据分析」都按需加载，展开一次后即停止加载；<b>折叠后再次展开</b>才会用最新数据重新计算一遍。</div>';
}
/* 各板块分析汇总：今日分析展开时，把每个图表板块的专属分析全部汇总展示（复用 ANALYZERS 懒计算缓存） */
const ALL_BLOCK_KEYS = [
  ['today', '📊 今日概览'],
  ['week', '⚖️ 本周 vs 上周'],
  ['trend', '📈 近7天趋势'],
  ['heat', '🕐 时段分布'],
  ['mood', '🧠 身心状态'],
  ['quality', '🍅 完成质量'],
  ['dur', '⏱ 专注时长'],
  ['task', '📋 任务计划'],
  ['week8', '🗓 每周节奏'],
  ['interrupt', '🚫 打断分析'],
  ['rank', '⭐ 上分趋势'],
  ['monthly', '📊 月度专注'],
  ['yearly', '📈 年度专注'],
  ['focus', '🎮 专注段数']
];
/* 各板块分析汇总：默认折叠，点击展开才懒计算（算一次缓存，之后直接复用，避免打开今日分析时一次性跑 14 个分析器卡顿） */
let _allAnaHtml = null,
  _allAnaKey = '';
function toggleAllBlockAnalysis() {
  const body = document.getElementById('allBlockAnalysisBody');
  const arrow = document.getElementById('allBlockAnalysisArrow');
  if (!body) return;
  const open = body.style.display !== 'none';
  if (open) {
    body.style.display = 'none';
    if (arrow) arrow.textContent = '▸';
    /* 折叠 = 丢弃已加载结果，再展开会重新计算（保证汇总始终跟最新数据一致） */
    _allAnaHtml = null;
    return;
  }
  body.style.display = 'block';
  if (arrow) arrow.textContent = '▾';
  /* 数据变化（新记录/切天等）后缓存失效，重新计算 */
  const curKey = document.getElementById('todayAnalysisKey')
    ? document.getElementById('todayAnalysisKey').textContent
    : '';
  if (_allAnaHtml && _allAnaKey === curKey) {
    body.innerHTML = _allAnaHtml;
    return;
  }
  body.innerHTML = '<span class="an-spin">正在分析中…</span>';
  setTimeout(function () {
    // 让转圈可见，再异步计算
    let html = '';
    ALL_BLOCK_KEYS.forEach(function (b) {
      const k = b[0];
      let txt = '';
      try {
        txt = ANALYZERS[k] ? ANALYZERS[k](getStatsCache()) : '';
      } catch (e) {
        txt = '分析出错，请稍后再试';
      }
      html +=
        '<div style="margin:var(--sp-6) 0;"><div style="font-size:var(--fs-body);font-weight:700;color: var(--primary-ink);margin-bottom:var(--sp-2);">' +
        b[1] +
        '</div>' +
        '<div style="font-size:var(--fs-note);color:var(--text-light);line-height:1.8;background:var(--bg);border-radius:var(--radius-sm);padding:var(--sp-6) var(--sp-10);">' +
        (txt || '暂无足够数据') +
        '</div></div>';
    });
    _allAnaHtml = html;
    _allAnaKey = curKey;
    body.innerHTML = html;
  }, 60);
}
function renderAllBlockAnalysis() {
  const n = ALL_BLOCK_KEYS.length;
  let key = '';
  try {
    key = getStatsCache().key || '';
  } catch (e) { if (window.__silent) window.__silent(e, '01e8:renderAllBlockAnalysis'); }
  return (
    '<span id="todayAnalysisKey" style="display:none;">' +
    key +
    '</span>' +
    '<div style="margin-top:var(--sp-12);padding-top:var(--sp-10);border-top:1px solid var(--border);">' +
    '<div style="display:flex;align-items:center;justify-content:space-between;cursor:pointer;padding:var(--sp-6) var(--sp-2);" onclick="toggleAllBlockAnalysis()">' +
    '<div style="font-size:var(--fs-title);font-weight:800;color:var(--text);">📋 各板块分析汇总<span style="font-size:var(--fs-caption);color:var(--text-light);font-weight:600;margin-left:var(--sp-6);">共 ' +
    n +
    ' 个板块</span></div>' +
    '<span style="font-size:var(--fs-sub);color:var(--text-light);" id="allBlockAnalysisArrow">▸</span></div>' +
    '<div style="font-size:var(--fs-note);color:var(--text-light);margin-bottom:var(--sp-6);">与每个图表下方的「💡 数据分析」内容一致，点击展开后一次看完（首次展开稍等片刻）</div>' +
    '<div id="allBlockAnalysisBody" style="display:none;"></div>' +
    '</div>'
  );
}
/* ===== 每日一语 · 功能引导词库（40 条，按累计活跃天数分 4 阶段累积开放） ===== */