// @layer: L1
/* ============================================================
 * 01e3 · 组队系统 UI ｜症状：组队页打不开 · 倒计时不动
 * 由 engine_ui.js 按渲染域拆出（可回退：本文件整段随 slot1 files 还原）
 * 函数索引（TOC）：updateTeamCountdown/buildTeamRulesHTML/buildTeamRankHTML/buildTeamSprintHTML/buildTeamSettledHTML/buildTeamActHTML/renderTeamSystem/teamOpenOps/toggleTeamSection/clearPartnerEndCode/copyTeamCode/fallbackCopy（+2 更多）
 * ============================================================ */
function updateTeamCountdown() {
  let el = document.getElementById('teamCdTime');
  let cdEl = document.getElementById('teamCountdown');
  if (!el || !cdEl) return;
  let ts = appData.teamSystem;
  let teamActive = ts && ts.today && ts.today.partnerJoined && !ts.today.settled;
  if (!teamActive) {
    cdEl.style.display = 'none';
    return;
  }
  cdEl.style.display = 'block';
  let now = new Date();
  let midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  let diff = midnight - now;
  if (diff < 0) diff = 0;
  let h = Math.floor(diff / 3600000);
  let m = Math.floor((diff % 3600000) / 60000);
  let s = Math.floor((diff % 60000) / 1000);
  el.textContent = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  if (diff < 3600000) cdEl.classList.add('expired');
  else cdEl.classList.remove('expired');
}
/* --- UI 渲染 --- */
/* ===== renderTeamSystem 组队界面区块拆分 =====
 * 原型方案 A 结构：a-team-hd（状态胶囊 + 倒计时）→ a-vs（我 vs 队友）→ a-team-sp（合力冲刺）
 * → a-team-op（主操作）→ a-team-ops（折叠的完整操作模块）→ a-team-rule（规则折叠）。
 * 全部按钮走 data-act（不新增内联事件）；原有功能（开始码/结束码/刷新/清结果/历史）完整保留。
 */
function buildTeamRulesHTML() {
  let html = '';
  html += '<div style="background:var(--warn-bg);border:1px solid var(--mat-gold-line);border-radius:var(--radius-md);padding:var(--sp-10) var(--sp-12);margin-bottom:var(--sp-10);font-size:var(--fs-micro);line-height:1.7;">';
  html += '<b style="color:var(--text);">📌 先记住最重要的一点：</b><br>';
  html += '组队<b style="color:var(--text);">每个人都要先完成各自的每日任务</b>，共同冲刺只是在各自达标基础上的<b style="color:var(--green-ink);">额外加成</b>。<b style="color:var(--danger);">不是只有「共同冲刺」任务</b>；若有人没有完成任务，会不加星甚至扣星，详情见下方结算与惩罚。';
  html += '</div>';
  html += '<b style="color:var(--text);">👥 我的段位 &amp; 队友段位</b><br>';
  html += '<span style="display:block;">① 开始码/结束码里都<b style="color:var(--text);">携带了生成方当前的段位星数</b>，录入后即可看到队友段位。</span>';
  html += '<span style="display:block;">② 任务未完成也能提前再次输入，<b style="color:var(--text);">可以反复输入</b>，每输入一次新的码都能刷新对方段位。</span>';
  html += '<span style="display:block;">③ 段位信息<b style="color:var(--text);">只在当天有效</b>，过零点自动清空并回到初始界面，次日需重新生成开始码。</span>';
  html += '<div style="height:var(--sp-8);"></div>';
  html += '<b style="color:var(--text);">🏃 组队目标</b><br>';
  html += '<span style="display:block;">① <b style="color:var(--green-ink);">双方都完成各自的每日段位任务</b> → <b style="color:var(--green-ink);">+1⭐</b>（不受 6 星上限），另按合力冲刺分档再加成；结算统一在<b style="color:var(--text);">次日早 5:00 前</b>（打开页面时自动结算）。</span>';
  html += '<span style="display:block;">② <b style="color:var(--green-ink);">合力冲刺（分档）</b>：双方<b style="color:var(--text);">合计</b>完整🍅 每达到一档，额外 +1⭐，可叠加：</span>';
  TEAM_SPRINT_TIERS.forEach(function (t, i) {
    html += '<span style="display:inline-block;margin:var(--sp-2) var(--sp-6) var(--sp-2) 0;padding:var(--sp-2) var(--sp-8);border-radius:var(--radius-full);background:var(--ok-bg);color:var(--green-ink);font-weight:700;">第' + (i + 1) + '档 合计' + t.goal + '🍅 → +' + t.extra + '⭐</span>';
  });
  html += '<span style="display:block;margin-top:var(--sp-4);">冲刺星与基础星同样<b style="color:var(--text);">不受每日 6 星上限</b>影响，全部达成时当天共 <b style="color:var(--green-ink);">+' + (1 + teamSprintExtra(TEAM_SPRINT_TIERS[TEAM_SPRINT_TIERS.length - 1].goal)) + '⭐</b>（基础 1 + 冲刺 ' + teamSprintExtra(TEAM_SPRINT_TIERS[TEAM_SPRINT_TIERS.length - 1].goal) + '）。</span>';
  html += '<div style="height:var(--sp-8);"></div>';
  html += '<b style="color:var(--text);">⚖️ 组队加成封顶</b><br>';
  html += '<span style="display:block;">组队是<b style="color:var(--text);">加速器，不是第二条赛道</b>：一天最多再给你 <b style="color:var(--primary-ink);">你今天超额星的一半（向上取整）</b>，<b>保底 +1⭐</b>。</span>';
  html += '<span style="display:block;">想拿满组队加成，先把自己今天的超额做出来吧～</span>';
  html += '<div style="height:var(--sp-8);"></div>';
  html += '<b style="color:var(--text);">📋 结算与惩罚</b><br>';
  html += '<span style="display:block;">✅ <b style="color:var(--green-ink);">双方都完成</b>：额外+1⭐，额外升的段位星照常结算。</span>';
  html += '<span style="display:block;">➖ <b style="color:var(--yellow-ink);">你完成 / 队友未完成</b>：不掉星，额外升的段位星不予结算（作废）。</span>';
  html += '<span style="display:block;">❌ <b style="color:var(--danger);">你未完成 / 队友完成</b>：额外扣 1⭐（段位减星另算）。</span>';
  html += '<span style="display:block;">❌ <b style="color:var(--danger);">双方未完成</b>：双方各额外扣 1⭐。</span>';
  html += '<span style="display:block;">⏰ <b style="color:var(--text);">次日早 5:00 前自动结算</b>（打开页面时触发）：今天输完结束码只算"确认状态"，星统一明天结算，今天继续做冲刺也能算进组队加成；未输入队友结束码，默认队友未完成。</span>';
  html += '<span style="display:block;">💤 <b style="color:var(--text);">未组队</b>：不计时、不结算、不扣星。</span>';
  html += '<span style="display:block;">🔄 <b style="color:var(--text);">组队期间</b>段位系统超额升星会延迟到次日早 5:00 前统一结算。</span>';
  return html;
}

function buildTeamRankHTML(ts, settled, todayFull, target, myCompleted) {
  let myRank = formatPartnerRank(getMyRankStars()) || { icon: '🥉', name: '青铜 Ⅲ', stars: 0, color: 'var(--primary-ink)' };
  let pRank = formatPartnerRank(ts.today.partnerStars);
  let pTxt = '⏳ 待确认';
  let pCls = ' pend';
  if (ts.today.partnerCompleted === true) { pTxt = '✅ 已完成'; pCls = ''; }
  else if (ts.today.partnerCompleted === false) { pTxt = '❌ 未完成'; pCls = ''; }
  let html = '<div class="a-vs">' +
    '<div class="a-vs-p"><span>我</span><b>' + myRank.name + '</b><em>' + myRank.stars + ' ★</em><small>今日 ' + fmtTomatoNum(todayFull) + ' / ' + target + (myCompleted ? ' ✅' : '') + '</small></div>' +
    '<div class="a-vs-x">VS</div>' +
    '<div class="a-vs-p"><span>队友</span>' +
    (pRank ? '<b>' + pRank.name + '</b><em>' + pRank.stars + ' ★</em>' : '<b>❔ 未知</b><em>—</em>') +
    '<small class="' + pCls + '">' + pTxt + '</small></div></div>';
  if (settled && pRank) html += '<div class="a-team-more-note">📌 今日已结算，队友段位保留到今晚 24:00，过零点自动清空。</div>';
  else if (!ts.today.partnerJoined) html += '<div class="a-team-more-note">队友段位随编码传过来；任务没做完也能提前输、可反复刷新。</div>';
  return html;
}

function buildTeamSprintHTML(ts, today) {
  let myCnt = ts.today.settled && ts.today.myFull !== null && ts.today.myFull !== undefined ? ts.today.myFull : countTomatoPoints(today);
  let pCnt = ts.today.partnerFull;
  let pKnown = pCnt !== null && pCnt !== undefined;
  let combined = pKnown ? myCnt + pCnt : myCnt;
  let extra = teamSprintExtra(pKnown ? combined : null);
  let maxGoal = TEAM_SPRINT_TIERS[TEAM_SPRINT_TIERS.length - 1].goal;
  let pct = Math.min(100, Math.round((combined / maxGoal) * 100));
  let tiersHtml = '';
  TEAM_SPRINT_TIERS.forEach(function (t) {
    let ok = combined >= t.goal;
    tiersHtml += '<div' + (ok ? ' class="on"' : '') + '><b>' + t.goal + ' 🍅</b><span>+' + t.extra + ' ⭐</span></div>';
  });
  let nextTier = null;
  TEAM_SPRINT_TIERS.forEach(function (t) { if (!nextTier && combined < t.goal) nextTier = t; });
  let note = nextTier
    ? '还差 ' + (nextTier.goal - combined) + ' 个🍅解锁 +' + nextTier.extra + '⭐' + (pKnown ? '' : '（队友数量待确认）')
    : '🏆 全部档位已达成' + (extra > 0 ? ' → 额外 +' + extra + '⭐' : '');
  return '<div class="a-team-sp">' +
    '<div class="a-sp-row"><span>合力冲刺 · 我 ' + fmtTomatoNum(myCnt) + ' + 队友 ' + (pKnown ? fmtTomatoNum(pCnt) : '?') + '</span><b>' + fmtTomatoNum(combined) + ' / ' + maxGoal + ' 🍅</b></div>' +
    '<div class="a-sp-bar"><i style="width:' + pct + '%"></i></div>' +
    '<div class="a-sp-tiers">' + tiersHtml + '</div>' +
    '<div class="a-team-more-note">' + note + ' · 双方都完成各 +1⭐，均不受每日 6 星上限</div></div>';
}

function buildTeamSettledHTML(ts, today, myCompleted) {
  let html = '';
  let sr = ts.today.settlementResult;
  let sc = ts.history[0] ? ts.history[0].starChange : 0;
  let cls = 'neutral';
  let title = '';
  let detail = '';
  if (sr === 'win') {
    cls = '';
    title = '🎉 双方完成！';
    detail = '各+1颗星';
  } else if (sr === 'neutral') {
    cls = 'neutral';
    title = '✅ 你完成了';
    let deduct = ts.pendingRankStarDeduction || 0;
    detail = '队友未完成，你不掉星';
    if (deduct > 0) detail += '。今日额外升的' + deduct + '⭐明天扣回';
  } else {
    cls = 'lose';
    title = '💔 结算结果';
    detail = myCompleted ? '队友也未完成，双方各扣1星' : '你未完成，扣1星';
  }
  html += '<div class="team-settlement ' + cls + '">';
  html += '<div class="team-settlement-title">' + title + '</div>';
  html += '<div class="star-change ' + (sc > 0 ? 'gain' : sc < 0 ? 'lose' : '') + '"' + (sc === 0 ? ' style="color:var(--text-light);"' : '') + '>' + (sc > 0 ? '+' + sc + ' ⭐' : sc < 0 ? sc + ' ⭐' : '±0 ⭐') + '</div>';
  html += '<div class="team-settlement-detail">' + detail + '</div></div>';
  let pRankS = formatPartnerRank(ts.today.partnerStars);
  html += '<div class="a-team-more-note" style="text-align:center;">今日组队已结算，明天请重新生成开始码' + (pRankS ? '<br>上方队友段位（' + pRankS.icon + ' ' + pRankS.name + ' ' + pRankS.stars + '⭐）<b style="color:var(--text);">保留到今晚 24:00</b>' : '') + '</div>';
  /* 已结算后补操作区：旧版「输码即结算」遗留的状态下，允许重新生成结束码 / 重新输入队友码 */
  if (ts.today.date === today) {
    html += '<div class="a-team-ops" style="border-color:var(--mat-gold-line);">';
    html += '<div class="a-team-ops-t">🔓 补充操作（已结算也可继续）</div>';
    html += '<div class="a-team-more-note">旧版已结算？<b style="color:var(--text);">重新生成结束码发给队友</b>；队友输码后会<b style="color:var(--green-ink);">自动解除结算</b>，明日早 5:00 前按最新状态统一结算。</div>';
    if (ts.today.myEndCode) {
      html += '<div class="team-code-output">' + escapeHtml(ts.today.myEndCode) + '</div>';
      html += '<div style="display:flex;gap:var(--sp-6);margin-top:var(--sp-6);">';
      html += '<button class="team-btn secondary" data-act="copyTeamCode" data-act-args=\'' + JSON.stringify([ts.today.myEndCode]) + '\'>📋 复制结束码</button>';
      html += '<button class="team-btn secondary" data-act="generateTeamEndCode">🔄 重新生成</button>';
      html += '</div>';
    } else {
      html += '<button class="team-btn blue" style="width:100%;" data-act="generateTeamEndCode">生成我的结束码</button>';
    }
    html += '<div class="team-code-box" style="margin-top:var(--sp-8);">';
    html += '<input type="text" class="team-code-input" id="partnerEndCodeInput" placeholder="粘贴队友的结束码…">';
    html += '<button class="team-btn" data-act="inputPartnerEndCode">确认</button>';
    html += '</div></div>';
  }
  return html;
}

function buildTeamActHTML(ts, today, todayFull, target, myCompleted) {
  let html = '';
  /* 模块1: 生成开始码 */
  html += '<div class="team-module">';
  html += '<div class="team-module-title"><span class="team-module-num">1</span>发起组队</div>';
  if (ts.today.startCode) {
    html += '<div class="team-code-output">' + escapeHtml(ts.today.startCode) + '</div>';
    html += '<div style="display:flex;gap:var(--sp-6);margin-top:var(--sp-6);">';
    html += '<button class="team-btn secondary" data-act="copyTeamCode" data-act-args=\'' + JSON.stringify([ts.today.startCode]) + '\'>📋 复制开始码</button>';
    html += '<button class="team-btn secondary" data-act="generateTeamStartCode">🔄 重新生成</button>';
    html += '</div>';
  } else {
    html += '<button class="team-btn" style="width:100%;" data-act="generateTeamStartCode">生成今日开始码</button>';
  }
  html += '</div>';
  /* 模块2: 输入队友开始码 */
  html += '<div class="team-module">';
  html += '<div class="team-module-title"><span class="team-module-num">2</span>加入组队</div>';
  if (ts.today.partnerJoined) {
    html += '<div style="font-size:var(--fs-title);color:var(--green-ink);font-weight:700;text-align:center;padding:var(--sp-6) 0 var(--sp-2);">✅ 已与队友结成今日组队</div>';
    let prA = formatPartnerRank(ts.today.partnerStars);
    html += '<div style="text-align:center;font-size:var(--fs-title);color:var(--text-light);padding-bottom:var(--sp-4);">' + (prA ? '队友段位：' + prA.html : '队友段位：❔ 未知（旧版开始码不含星数，可让对方重新生成）') + '</div>';
  } else {
    html += '<div class="team-code-box">';
    html += '<input type="text" class="team-code-input" id="partnerStartCodeInput" placeholder="粘贴队友的开始码…">';
    html += '<button class="team-btn green" data-act="inputPartnerStartCode">确认</button>';
    html += '</div>';
  }
  html += '</div>';
  /* 模块3: 生成结束码 */
  html += '<div class="team-module">';
  html += '<div class="team-module-title"><span class="team-module-num">3</span>生成我的结束码</div>';
  html += '<div style="font-size:var(--fs-title);color:var(--text-light);margin-bottom:var(--sp-6);">今日任务：' + todayFull + '/' + target + (myCompleted ? ' ✅ 已完成' : ' ⏳ 进行中') + '</div>';
  if (ts.today.myEndCode) {
    html += '<div class="team-code-output">' + escapeHtml(ts.today.myEndCode) + '</div>';
    html += '<div style="display:flex;gap:var(--sp-6);margin-top:var(--sp-6);">';
    html += '<button class="team-btn secondary" data-act="copyTeamCode" data-act-args=\'' + JSON.stringify([ts.today.myEndCode]) + '\'>📋 复制结束码</button>';
    html += '<button class="team-btn secondary" data-act="generateTeamEndCode">🔄 重新生成</button>';
    html += '</div>';
    if (ts.today.myCompleted !== null) {
      html += '<div style="font-size:var(--fs-title);margin-top:var(--sp-4);font-weight:700;color:' + (ts.today.myCompleted ? 'var(--green)' : 'var(--danger)') + ';">本机状态：' + (ts.today.myCompleted ? '已完成' : '未完成') + '</div>';
    }
  } else {
    html += '<button class="team-btn blue" style="width:100%;" data-act="generateTeamEndCode">生成我的结束码</button>';
    html += '<div style="font-size:var(--fs-title);color:var(--text-light);margin-top:var(--sp-4);line-height:1.4;">做完或放弃任务后点击生成，系统自动检测完成状态</div>';
  }
  html += '</div>';
  /* 模块4: 输入队友结束码 */
  html += '<div class="team-module">';
  html += '<div class="team-module-title"><span class="team-module-num">4</span>输入队友结束码</div>';
  let hasResult = ts.today.partnerCompleted !== null;
  if (hasResult) {
    html += '<div style="font-size:var(--fs-title);font-weight:700;text-align:center;padding:var(--sp-6);color:' + (ts.today.partnerCompleted ? 'var(--green)' : 'var(--danger)') + ';">队友结果：' + (ts.today.partnerCompleted ? '✅ 已完成' : '❌ 未完成') + '</div>';
    let prB = formatPartnerRank(ts.today.partnerStars);
    if (prB)
      html += '<div style="text-align:center;font-size:var(--fs-title);color:var(--text-light);">队友段位：' + prB.html + (ts.today.partnerUpdatedAt ? ' <span style="font-size:var(--fs-body);">(' + formatClockTime(ts.today.partnerUpdatedAt) + ' 更新)</span>' : '') + '</div>';
    if (ts.today.partnerFull !== null && ts.today.partnerFull !== undefined)
      html += '<div style="text-align:center;font-size:var(--fs-title);color:var(--text-light);">队友今日 ' + ts.today.partnerFull + ' 🍅</div>';
  }
  /* 输入框常驻：不管有没有录过，都能直接贴新码再刷一次，不用先清再输 */
  html += '<div class="team-code-box"' + (hasResult ? ' style="margin-top:var(--sp-6);"' : '') + '>';
  html += '<input type="text" class="team-code-input" id="partnerEndCodeInput" placeholder="' + (hasResult ? '贴队友的新结束码，再刷新一次…' : '粘贴队友的结束码…') + '">';
  html += '<button class="team-btn" data-act="inputPartnerEndCode">' + (hasResult ? '再刷一次' : '确认') + '</button>';
  html += '</div>';
  html += '<div style="font-size:var(--fs-title);color:var(--text-light);margin-top:var(--sp-4);line-height:1.5;">💡 <b style="color:var(--text);">想输几次就输几次</b>：任务<b style="color:var(--text);">没做完也能提前输</b>，随时刷新队友的段位星与番茄数。输完结束码只记录双方状态，<b style="color:var(--text);">星统一在次日早 5:00 前结算</b>。</div>';
  if (hasResult) {
    html += '<button class="team-btn secondary" style="width:100%;margin-top:var(--sp-6);" data-act="clearPartnerEndCode">清除已录入的结果（保留队友段位）</button>';
  }
  html += '</div>';
  return html;
}

function renderTeamSystem() {
  let ts = appData.teamSystem;
  if (!ts) {
    ts = createDefaultAppData().teamSystem;
    appData.teamSystem = ts;
  }
  if (!ts.today)
    ts.today = {
      date: null, startCode: null, partnerJoined: false, myEndCode: null,
      myCompleted: null, partnerEndCode: null, partnerCompleted: null,
      settled: false, settlementResult: null
    };
  if (!ts.history) ts.history = [];
  let today = getTodayStr();
  let todayActive = ts.today.date === today;
  if (!todayActive && ts.today.date && !ts.today.settled) {
    settleTeamTask();
  }
  if (!todayActive) {
    ts.today = {
      date: today, startCode: null, partnerJoined: false, myEndCode: null,
      myCompleted: null, partnerEndCode: null, partnerCompleted: null,
      settled: false, settlementResult: null
    };
    todayActive = true;
  }
  let badge = document.getElementById('teamStarBadge');
  if (badge) badge.textContent = ts.stars + ' ⭐';
  let content = document.getElementById('teamContent');
  if (!content) return;
  let settled = ts.today.settled;
  let myCompleted = getMyTaskCompletedStatus();
  let todayFull = getTodayEffectiveFull();
  let rs = appData.rankSystem;
  let target = rs.dailyTask && rs.dailyTask.date === today ? rs.dailyTask.target || 3 : 3;
  let joined = !!ts.today.partnerJoined;
  let stTxt = '未组队';
  let stCls = ' off';
  if (settled) { stTxt = '今日已结算'; stCls = ' off'; }
  else if (joined) { stTxt = '已组队 ✅'; stCls = ''; }
  else if (ts.today.startCode) { stTxt = '等待队友加入…'; stCls = ' warn'; }
  let html = '<div class="a-team-hd"><span class="a-team-st' + stCls + '"><i></i>' + stTxt + '</span>' +
    '<span class="a-team-cd" id="teamCountdown" style="display:none">距结算 <span class="cd-time" id="teamCdTime">--:--:--</span></span></div>';
  html += buildTeamRankHTML(ts, settled, todayFull, target, myCompleted);
  html += buildTeamSprintHTML(ts, today);
  if (settled) html += buildTeamSettledHTML(ts, today, myCompleted);
  html += '<div class="a-team-op">' +
    (ts.today.startCode
      ? '<button class="a-op" data-act="copyTeamCode" data-act-args=\'' + JSON.stringify([ts.today.startCode]) + '\'>📋 复制开始码</button>'
      : '<button class="a-op" data-act="generateTeamStartCode">🔗 生成今日开始码</button>') +
    '<button class="a-op ghost" data-act="teamOpenOps" data-act-args=\'["' + (joined ? 'partnerEndCodeInput' : 'partnerStartCodeInput') + '"]\'>' + (joined ? '📥 输入队友结束码' : '📥 输入队友开始码') + '</button>' +
    '</div>';
  html += '<div class="a-team-ops"><div class="a-team-ops-t" data-act="toggleFold" data-act-args=\'["teamOpsBody","teamOpsArrow"]\'>⚙️ 完整组队操作与代码 <span id="teamOpsArrow">▸</span></div>' +
    '<div id="teamOpsBody" class="a-team-ops-body" style="display:none">' + buildTeamActHTML(ts, today, todayFull, target, myCompleted) + '</div></div>';
  html += '<div class="a-team-rule"><span class="a-team-rule-t" data-act="toggleFold" data-act-args=\'["teamRulesBody","teamRulesArrow"]\'>组队是加速器：双方完成各 +1⭐，另按冲刺档再加成；规则介绍 <span id="teamRulesArrow">▸</span></span>' +
    '<div id="teamRulesBody" style="display:none;margin-top:var(--sp-8);font-size:var(--fs-micro);line-height:1.7;color:var(--text-light);">' + buildTeamRulesHTML() + '</div></div>';
  content.innerHTML = html;
  renderTeamHistory();
  updateTeamCountdown();
}
function teamOpenOps(inputId) {
  let b = document.getElementById('teamOpsBody');
  let a = document.getElementById('teamOpsArrow');
  if (b) b.style.display = 'block';
  if (a) a.textContent = '▾';
  let inp = inputId ? document.getElementById(inputId) : null;
  if (inp && inp.focus) {
    try { inp.focus(); } catch (e) { if (window.__silent) window.__silent(e, '01e3:teamOpenOps'); }
  }
}
function toggleTeamSection() {
  let body = document.getElementById('teamBody');
  let arrow = document.getElementById('teamSectionArrow');
  if (!body) return;
  if (body.style.display === 'none') {
    body.style.display = 'block';
    if (arrow) arrow.textContent = '▾';
    renderTeamSystem();
  } else {
    body.style.display = 'none';
    if (arrow) arrow.textContent = '▸';
  }
}
function clearPartnerEndCode() {
  let ts = appData.teamSystem;
  // 只清「结果」，保留已从编码里读到的队友段位星/番茄数，方便重新输入新码对比
  if (ts.today) {
    ts.today.partnerEndCode = null;
    ts.today.partnerCompleted = null;
    saveData();
    renderTeamSystem();
  }
}
function copyTeamCode(code) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard
      .writeText(code)
      .then(function () {
        showToast('已复制到剪贴板');
      })
      .catch(function () {
        fallbackCopy(code);
      });
  } else {
    fallbackCopy(code);
  }
}
function fallbackCopy(code) {
  let ta = document.createElement('textarea');
  ta.value = code;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast('已复制到剪贴板');
  } catch (e) {
    showToast('复制失败，请手动复制');
  }
  document.body.removeChild(ta);
}
function toggleTeamHistory() {
  let el = document.getElementById('teamHistoryList');
  let toggle = document.getElementById('teamHistoryToggle');
  if (!el) return;
  if (el.style.display === 'none') {
    el.style.display = 'block';
    toggle.textContent = '📋 收起组队历史';
    renderTeamHistory();
  } else {
    el.style.display = 'none';
    toggle.textContent = '📋 查看组队历史';
  }
}
function renderTeamHistory() {
  let el = document.getElementById('teamHistoryList');
  if (!el) return;
  let ts = appData.teamSystem;
  if (!ts.history || !ts.history.length) {
    el.innerHTML =
      '<div style="text-align:center;color:var(--text-light);padding:var(--sp-12);font-size:var(--fs-title);">暂无组队历史</div>';
    return;
  }
  el.innerHTML = ts.history
    .map(function (h) {
      let resultText = '';
      let color = '';
      let sc = h.starChange || 0;
      /* 0 星统一写「±0」，避免出现「+0⭐」这种自相矛盾的说法 */
      let scText = (sc > 0 ? '+' + sc : sc < 0 ? '' + sc : '±0') + '⭐';
      if (h.result === 'win') {
        resultText = '🎉 双方完成 ' + scText;
        color = 'var(--green)';
      } else if (h.result === 'neutral') {
        resultText = '✅ 你完成了 ' + scText;
        color = 'var(--yellow-dark)';
      } else {
        resultText = '💔 ' + scText;
        color = 'var(--danger)';
      }
      let myText = h.myCompleted ? '✅' : '❌';
      let partnerText = h.partnerCompleted ? '✅' : '❌';
      return (
        '<div class="team-history-item"><div><span class="team-history-date">' +
        h.date +
        '</span> <span style="font-size:var(--fs-title);color:var(--text-light);">我' +
        myText +
        ' 队友' +
        partnerText +
        '</span></div><span class="team-history-result" style="color:' +
        color +
        ';">' +
        resultText +
        '</span></div>'
      );
    })
    .join('');
}
