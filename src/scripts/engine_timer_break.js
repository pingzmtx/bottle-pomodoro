/*
 * 函数索引（TOC）：bdGetPool/setBdCategory/toggleBdScience/bdRoll/bdRenderHistory/showBreakDice/hideBreakDice/getRoundStats/startNewRound/checkLongBreakTrigger/startLongBreakFromPrompt/skipLongBreak（+22 更多）
 */
// @layer: L1
/* ============================================================
 * engine_timer_break.js · 由 engine_timer.js 第 2151–2794 行连续段拆出（纯移动，不改逻辑）
 * 职责：休息活动骰子 / 轮次与长休息提示 / 微休息调度与结算
 * ============================================================ */
/* 休息活动骰子：科学原理 = 眼睛离开屏幕，所有活动都是"不看手机"的真实休息；参考番茄休息站 */
const BD_REST_ACTIVITIES = [
  { emoji: '🙆‍♀️', name: '伸懒腰', desc: '坐着或站起来，慢慢伸一个大大的懒腰' },
  { emoji: '🧍', name: '原地伸展', desc: '站起来，原地走一走，扭扭腰，活动一下' },
  { emoji: '🚶', name: '走一圈', desc: '在室内或过道散步转圈，放松一下腰背' },
  { emoji: '🙆', name: '绕肩', desc: '正绕 5 圈，再反绕 5 圈' },
  { emoji: '🫁', name: '深呼吸', desc: '3 次深呼吸，鼻子慢慢吸气，嘴巴柔柔吐气' },
  { emoji: '💆', name: '梳头皮', desc: '弯曲手指像梳子，轻轻梳理整个头皮' },
  { emoji: '💗', name: '和自己在一起', desc: '右手放在心脏处，闭眼感受与自己在一起' },
  { emoji: '🦋', name: '蝴蝶拍', desc: '双手交叉在胸前，交替轻拍肩膀，各拍 1 次为 1 轮，8-12 轮' },
  { emoji: '💧', name: '喝口水', desc: '起身去接一杯水，慢慢喝完' },
  { emoji: '🪟', name: '看窗外', desc: '走到窗边远眺，让眼睛离开屏幕' },
  { emoji: '👀', name: '扫视环境', desc: '抬头看看桌面和周围，发现平时没注意到的小细节' },
  { emoji: '🧘', name: '正念呼吸', desc: '闭眼做一会儿正念呼吸，感受气息进出' },
  { emoji: '🌿', name: '闻一闻', desc: '闻闻手边的花/茶/咖啡香气' },
  { emoji: '✨', name: '其它放松', desc: '做一件此刻让你放松的小事，身体最知道自己需要什么' }
];
const BD_EXERCISE_ACTIVITIES = [
  { emoji: '🦵', name: '提踵', desc: '扶桌或椅背，慢慢踮起脚后跟再放下', reps: '15 次 × 2 组' },
  { emoji: '🙆', name: '扩胸后展', desc: '双手背后轻轻交握，缓缓挺胸向后展开', reps: '8-10 次' },
  { emoji: '🐈', name: '桌边俯卧撑', desc: '双手撑结实桌沿，倾斜身体慢屈臂再推起', reps: '10 次 × 2 组' },
  { emoji: '🦿', name: '原地高抬腿', desc: '站稳，轮流把膝盖抬到舒服的高度，节奏放慢', reps: '左右各 15 次' },
  { emoji: '🧎', name: '椅子站坐', desc: '不借手臂的力慢慢站起再坐下', reps: '10-12 次' },
  { emoji: '🤸', name: '侧腰伸展', desc: '一手向上过头顶，身体轻轻向另一侧弯，换边', reps: '左右各 15 秒' },
  { emoji: '🦴', name: '猫式弓背', desc: '含胸低头把背拱圆，再慢慢挺胸抬头', reps: '8 次' },
  { emoji: '👐', name: '手臂绕环', desc: '双臂向两侧平举，从小圈到大圈慢慢画圆', reps: '前后各 10 圈' },
  { emoji: '🚶', name: '原地踏步', desc: '原地踏步自然摆臂，让全身热起来', reps: '1-2 分钟' },
  { emoji: '🦢', name: '颈部伸展', desc: '头慢慢向一侧倒，用同侧手轻搭头部加一点点伸展感', reps: '左右各 15 秒' },
  { emoji: '🕊️', name: '肩胛收缩', desc: '双肩向后下方收紧，像把两块肩胛骨夹住', reps: '10 次' }
];
let _bdCategory = 'rest';
let _bdHistory = [];
let _bdRolling = false;
function bdGetPool() {
  return _bdCategory === 'exercise' ? BD_EXERCISE_ACTIVITIES : BD_REST_ACTIVITIES;
}
function setBdCategory(cat) {
  _bdCategory = cat;
  document.getElementById('bdTabRest').classList.toggle('active', cat === 'rest');
  document.getElementById('bdTabExercise').classList.toggle('active', cat === 'exercise');
  document.getElementById('bdEmoji').classList.remove('rolling');
  document.getElementById('bdEmoji').textContent = '🎲';
  document.getElementById('bdName').textContent = '准备好了吗？';
  document.getElementById('bdDesc').textContent = '点击下方按钮，随机抽一个活动';
  const r = document.getElementById('bdReps');
  r.classList.remove('show');
  r.textContent = '';
}
function toggleBdScience() {
  const s = document.getElementById('bdScience');
  const b = document.getElementById('bdHintBtn');
  s.classList.toggle('show');
  b.textContent = s.classList.contains('show') ? '收起 ▴' : '科学原理 ▾';
}
function bdRoll() {
  if (_bdRolling) return;
  _bdRolling = true;
  const btn = document.getElementById('bdRollBtn');
  btn.disabled = true;
  const emojiEl = document.getElementById('bdEmoji');
  const nameEl = document.getElementById('bdName');
  const descEl = document.getElementById('bdDesc');
  const repsEl = document.getElementById('bdReps');
  const pool = bdGetPool();
  emojiEl.classList.add('rolling');
  nameEl.textContent = '…';
  descEl.textContent = '';
  repsEl.classList.remove('show');
  const start = Date.now();
  /* 短一次性 · 抽签动画（600ms 自动清理，无需治理） */
  const iv = setInterval(() => {
    if (Date.now() - start > 600) {
      clearInterval(iv);
      emojiEl.classList.remove('rolling');
      const a = pool[Math.floor(Math.random() * pool.length)];
      emojiEl.textContent = a.emoji;
      nameEl.textContent = a.name;
      descEl.textContent = a.desc;
      if (a.reps) {
        repsEl.textContent = '💪 ' + a.reps;
        repsEl.classList.add('show');
      } else {
        repsEl.textContent = '';
        repsEl.classList.remove('show');
      }
      _bdHistory.unshift(a.emoji);
      if (_bdHistory.length > 8) _bdHistory.pop();
      bdRenderHistory();
      _bdRolling = false;
      btn.disabled = false;
    } else {
      const tmp = pool[Math.floor(Math.random() * pool.length)];
      emojiEl.textContent = tmp.emoji;
    }
  }, 70);
}
function bdRenderHistory() {
  const el = document.getElementById('bdHistory');
  if (!_bdHistory.length) {
    el.innerHTML = '<span class="bd-history-empty">抽到的小活动会显示在这里</span>';
    return;
  }
  el.innerHTML = _bdHistory
    .map(function (em) {
      return '<div class="bd-history-dot">' + em + '</div>';
    })
    .join('');
}
function showBreakDice() {
  const sec = document.getElementById('breakDiceSection');
  if (sec) sec.classList.add('show');
  if (!_bdHistory.length) bdRenderHistory();
}
function hideBreakDice() {
  const sec = document.getElementById('breakDiceSection');
  if (sec) sec.classList.remove('show');
}
/* 本轮统计的取数口径：appData.round.startTs 之后的记录。
   全项目读「本轮」只走这一个函数，避免又冒出一份会对不上的计数。 */
function getRoundStats() {
  return computeRoundStats(appData.records, (appData.round && appData.round.startTs) || 0);
}
/* 开新一轮：只记起点，计数由记录现算（见 computeRoundStats）。
   长休息 / 结束本轮 / 间隔过长 三处都用它，避免各处手写同一份状态。 */
function startNewRound() {
  appData.round = { startTs: Date.now() };
  saveData();
  UIFX.updateRoundStats();
}
function checkLongBreakTrigger() {
  /* 沉浸式专注：冒险进行中不自动长休 */
  if (UIFX.immersiveIsActive()) {
    window._longBreakPending = false;
    return;
  }
  const currentFull = getRoundStats().full;
  const iv = Math.max(1, (appData.settings && Number(appData.settings.longInterval)) || 4);
  /* 贪睡（Snooze）水印：每满一组（iv 的整数倍）提醒一次。点「继续学习」后
     该组内不再重复弹，到下一组阈值（2iv/3iv…）再正常提醒，避免无限弹窗 */
  if (currentFull < iv) {
    window._longBreakPending = false;
    window._longBreakSnoozeCount = 0;
    return;
  }
  const n = window._longBreakSnoozeCount || 0;
  if (currentFull < iv * (n + 1)) {
    window._longBreakPending = false;
    return;
  }
  if (!window._longBreakPending) {
    window._longBreakPending = true;
    if (appData.settings.longBreakForce) {
      setTimeout(function () {
        startNewRound();
        startBreak('long');
        window._longBreakPending = false;
        window._longBreakSnoozeCount = 0;
      }, 500);
    } else {
      UIFX.showModal('longBreakModal');
      window._longBreakSnoozeCount = Math.floor(currentFull / iv);
      window._longBreakPending = false;
    }
  }
}
function startLongBreakFromPrompt() {
  UIFX.closeModal('longBreakModal');
  startNewRound();
  window._longBreakPending = false;
  window._longBreakSnoozeCount = 0;
  startBreak('long');
}
function skipLongBreak() {
  UIFX.closeModal('longBreakModal');
  window._longBreakPending = false;
  /* 保留 SnoozeCount：同组不再提醒 */ UIFX.toast('已跳过，本组内不再提醒长休');
}
function endSession() {
  startNewRound();
  window._longBreakSnoozeCount = 0;
  UIFX.toast('本轮统计已清零');
}
function checkBufferReset() {
  const _rs = getRoundStats();
  if (_rs.lastFullEndTime && _rs.full > 0) {
    const gap = (Date.now() - _rs.lastFullEndTime) / 60000;
    if (gap > appData.settings.bufferTime) {
      startNewRound();
      UIFX.toast('间隔过长，本轮累计番茄数已清零');
    }
  }
}
/* 「多久打扰一次」这件事，随机分布的形状不是重点，重点是下面几条 ——
   而且这三条全都不给用户开关，全藏在代码里。
   设置页已经有一堆东西了，多一个开关就多一份「我得调一下」的压力：
   参数只有真正会因人而异的才配当设置，其余都该是「默认就对」的行为。

   ① 入场保护（MICRO_WARM_IN_MIN）：刚开始那几分钟人还没进状态，这时候打断只有负面作用。
      只把「第一次」推后，推完 into 变 0，对后续毫无影响 —— 天然幂等，重排/恢复/跳过都不会重复生效。
   ② 抗连短：均匀随机能抽出 3、3、3 分钟的连击，体感从「偶尔提醒」变成「它盯着我」。
      上一次偏短，这一次强制从区间上半段取，直接把连击这条路径掐掉。
   ③ 跳过自适应：连续跳过就说明现在不是时候。这是唯一带反馈的一条 —— 它读的是行为，
      不是时钟，所以它算得上「算法」，而不只是「分布」。
   ④ 分段节奏（只对长场次）：见下。 */
const MICRO_WARM_IN_MIN = 6;      /* 开场静默窗口（分钟）封顶。想改就改这一行，不设开关 */
const MICRO_SKIP_STREAK_FROM = 2; /* 连续跳过几次开始放长 */
const MICRO_SKIP_STEP = 0.4;      /* 每多跳一次多放长 40% */
const MICRO_SKIP_MAX = 1.8;       /* 最多放长到 1.8 倍，免得直接变成「永不提醒」 */

/* ⑤ 迟到上限（MICRO_OVERDUE_SEC）：排定的时刻过了太久，就不补这一次，直接重排。
   为什么需要：网页计时靠 setInterval，锁屏 / 切标签 / 切后台都会被浏览器节流，
   回到前台时它可能已经晚了十几分钟。这时候补弹「闭眼，感受呼吸」只有反效果 ——
   用户早就过了那口气，弹出来只是打断他此刻手头的事；而且这次迟到的休息还会
   把后面的间隔整体往后压，密度反而乱掉。
   ★ 90 秒而不是 60 秒：60 秒是给「系统闹钟精度」用的阈值，我们面对的不是闹钟误差
     而是页面被挂起。一次微休息本身才 10~20 秒，晚 90 秒就已经完全错过整个节拍，
     再早的判断（比如 45 秒）会误杀「切出去回一条消息」这种正常情况。 */
const MICRO_OVERDUE_SEC = 90;

/* ④ 分段节奏：间隔倍数跟着「这一场已经专注了多少分钟」走，而不是「占了几成」。

   ## 形状：平 → 疏 → 密（保留原来的中段拉长，补上前段基准、后段加密）

   · 0~30 分：×1.0，就是用户设的基准 3~5 分钟。这一段**不加密** ——
     基准本身就已经很密（比「每 15~20 分钟一次」密 4 倍），再乘 0.75 就变成
     每 3 分钟踹一脚，正好踩在心流跑道上：进入深度专注需要十几分钟不被打断的跑道，
     跑道内每断一次，整段要重来。所以「前段密集」不是再加密，而是**保持基准、不打扰**。
   · 30~50 分：1.0 → 1.35 渐变。深水区，大块思考真正发生在这里；每次打断的代价是
     数分钟的注意力残留（切换后旧任务会持续抢占注意力），所以把间隔拉长。
   · 50~70 分：1.35 → 0.78 渐变。过了 60 分钟，主观投入还在，但正确率与深度已经在掉
     （就是「你还很专注，但效率在不知不觉下降」），靠更频繁的短暂离屏把效率续住。
   · 70 分以后：×0.72 封顶，约每 2.2~3.6 分钟一次，直到场次结束。

   ## 为什么按绝对分钟，不按百分比
   百分比口径下 50 分钟的场次在第 15 分钟就开始变稀，可那时人刚进状态；
   25 分钟的番茄整场都不到 30%，永远进不了任何分段，等于曲线对它完全不生效。
   「前 20~40 分钟」「60~90 分钟」这些说法本来就是绝对时长。

   ## 为什么用插值而不是三段硬切
   硬切在边界上会突变：54 分钟间隔 7 分钟，55 分钟突然变 2.4 分钟，
   用户体感是「算法换了」而不是「节奏变了」。控制点 + 线性插值让倍数连续变化，
   曲线上没有一个能被指认出来的「台阶」。

   ## 系数是乘在「随机抽出来的间隔」上的
   所以每次看到的数字仍然不一样，算不出「第几分钟一定响」——曲线只改分布的中心，
   不改「随机」这件事本身。 */

/* [已专注分钟, 间隔倍数] —— 倍数越小越密；1.0 就是用户设的基准区间 */
const MICRO_DENSITY = [
  [0, 1.0],    /* 开局：基准密度 */
  [30, 1.0],   /* 前 30 分钟保持基准：心流跑道期，不额外加密 */
  [50, 1.35],  /* 30→50 渐变到最疏：深水区让出大块时间 */
  [70, 0.78],  /* 50→70 渐变收回：效率下降期，靠微休息续命 */
  [120, 0.72]  /* 70 分钟以后维持最密档 */
];
/* 乘法之后的绝对下限（分钟）：用户把基准设成 1 分钟时，0.72 倍会变成 43 秒，
   那不叫微休息叫骚扰。1.5 分钟与「迟到上限 90 秒」同量级，比它还短就没有意义。 */
const MICRO_DENSITY_FLOOR_MIN = 1.5;

/* 曲线取值：给「已专注分钟」，返回该点的间隔倍数（线性插值，两端外推取端点值）。
   纯函数，不读任何状态 —— 能被直接喂数字验证。 */
function _microDensityAt(min) {
  const pts = MICRO_DENSITY;
  const m = Math.max(0, min || 0);
  if (m <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (m <= pts[i][0]) {
      const a = pts[i - 1];
      const b = pts[i];
      const span = b[0] - a[0];
      if (span <= 0) return b[1];
      return a[1] + (b[1] - a[1]) * ((m - a[0]) / span);
    }
  }
  return pts[pts.length - 1][1];
}

/* 当前这一抽的间隔倍数。
   函数名保留 _microPhaseStretch —— 测试钩子 __microHooks.phase() 还在用它；
   语义从「只在长场次、只拉中段」升级为「所有场次、三段连续曲线」。
   正计时同样生效（elapsed 一直增长，会平滑走进最密档），不需要额外分支。 */
function _microPhaseStretch() {
  return _microDensityAt(_microFocusElapsedSec() / 60);
}

/* 这一场专注已经跑了多少秒（三种模式的「已用」口径不一样，别混） */
function _microFocusElapsedSec() {
  const rem = timerState.remaining || 0;
  const total = timerState.totalDuration || 0;
  if (timerState.mode === 'focus') return Math.max(0, total - rem);
  const strat = strategyOfFreeType(timerState.freeType);
  if (strat.elapsedIsRemaining) return Math.max(0, rem); /* 正计时：remaining 就是已跑秒数 */
  return Math.max(0, total - rem);
}

function _microDrawIntervalMin() {
  const s = appData.settings;
  /* 下限直接取「随机下限」与「最小间隔兜底」的较大者。
     原先先抽再夹：抽到 0.8 分钟被夹成 2 分钟，一堆结果堆在 2.0 这个点上，
     分布多出一个尖峰。现在把夹钳放进区间本身，抽出来就是干净的。 */
  const lo = Math.max(1, s.microMin || 1, s.microMinGap || 1);
  const hi = Math.max(lo, s.microMax || lo);
  let v = lo + Math.random() * (hi - lo);
  /* 抗连短：上一次偏短，这一次强制从上半段取。
     均匀随机里「短-短」连击只能靠运气避开，而连击正是让人觉得被盯着的原因。 */
  const mid = (lo + hi) / 2;
  const last = timerState.microLastInterval || 0;
  if (last && last < mid && v < mid) v = mid + Math.random() * (hi - mid);
  /* 跳过自适应 */
  const streak = timerState.microSkipStreak || 0;
  if (streak >= MICRO_SKIP_STREAK_FROM) {
    v *= Math.min(MICRO_SKIP_MAX, 1 + MICRO_SKIP_STEP * (streak - 1));
  }
  /* 分段节奏：按「已专注分钟」取倍数（乘在抽出来的值上，不乘入场保护那个数） */
  v *= _microPhaseStretch();
  /* 乘完之后再兜一次绝对下限：后段 ×0.72 会把「用户设的 1~2 分钟」压到 43~86 秒，
     那不是微休息而是骚扰，也短于睫状肌放松需要的 18~20 秒。 */
  if (v < MICRO_DENSITY_FLOOR_MIN) v = MICRO_DENSITY_FLOOR_MIN;
  return v;
}

/* ===== 0.6.2：微休息的时钟交给原生 =====
   背景：WebView 的 renderer 是独立进程，前台服务保不住它。切到别的 App 后
   setInterval 全停 → checkMicroBreak() 不跑 → 微休息既不响、悬浮窗也不展开，
   回前台才补一次（用户看到的就是「我点小窗回来，它才刚开始」）。
   分工（与「网页唯一写者」不冲突）：
     · 决策仍在本文档：什么时候该休息由密度曲线算，算完得到一个**绝对时刻**；
     · 时钟交给原生 MicroClock：把这个时刻推过去，由它在后台准时响；
     · 原生不写任何网页状态，只回一个「我替你响过了」的时刻。
   owner 规则：**可见 → 网页自己弹；隐藏 → 原生替你弹**，两条互斥，不会双响。 */
function _microDurationMs() {
  return (Number(appData.settings.microDuration) || 0) * 1000;
}
/* 下一次的**近似间隔**（毫秒），随排程一起推给原生。
   ★ 0.6.24：为什么需要它 —— 后台只有一声
   网页在后台被冻结后，`checkMicroBreak` 不跑、`finishMicroBreak` 不跑，
   也就永远不会有下一次 `plan()` 推过去。于是原生 MicroClock 在后台只能补响
   **第一次**，之后整段后台时间彻底静默。用户看到的就是「正计时一个多小时，
   微休息就响了一两次」。
   现在把这个间隔一并给原生：它补响一次之后可以自己往后排，直到网页回前台接管
   （回到前台时网页的 `scheduleNextMicroBreak` 会重新 plan，把原生的自排顶掉）。
   取的 `microLastInterval` 就是刚用过的那档间隔 —— 原生不参与密度曲线，
   只做"别断档"这件事，所以用近似值就够。 */
function _microGapMs() {
  const min = Number(timerState.microLastInterval) || 0;
  const fallback = Number(appData.settings.microInterval) || 5;
  return Math.max(60_000, Math.round((min > 0 ? min : fallback) * 60_000));
}
function _pushMicroPlan(nextAt) {
  try {
    window.__bottleMicro && window.__bottleMicro.plan(nextAt || 0, _microDurationMs(), _microGapMs());
  } catch (e) { if (window.__silent) window.__silent(e, '01c:microPlan'); }
}
function scheduleNextMicroBreak() {
  timerState.microNextAt = _computeMicroNextAt();
  _pushMicroPlan(timerState.microNextAt);
}
/* 暂停后「继续」：原排程还在未来就原样交给原生，**不要重排**。
   重排会重新走入场保护与随机抽取 —— 用户暂停 30 秒回来，本来还剩 2 分钟，
   重排后变成「再等 3~6 分钟」。正计时频繁暂停的人（接电话、喝水、看消息）
   会一直把提示往后推，表现出来就是「正计时从来不见微休息」。
   已经过点的排程不在这里处理：checkMicroBreak 的迟到规则会跳过并重排，
   那条路顺带还会清零跳过计数，语义比这里硬塞更准。 */
function resumeMicroSchedule() {
  if (timerState.microNextAt && timerState.microNextAt > Date.now()) {
    _pushMicroPlan(timerState.microNextAt);
    return;
  }
  scheduleNextMicroBreak();
}
/* 纯计算：只返回「下一次闭眼的绝对时刻」，0 = 这一次不排。
   ★ 本函数**绝不写 timerState.microNextAt** —— 写它的只有外层 scheduleNextMicroBreak，
     这样「算」与「推送原生」永远成对发生，不会出现「排了但没告诉原生」。 */
function _computeMicroNextAt() {
  /* 自由专注（正计时/流式）也要有微休息。
     原先两处守卫都写死 mode !== 'focus'，把自由专注整条路排除了（键在调度与检查两处）。
     现在只认「在专注里」：番茄 focus 与自由专注 free 一视同仁；休息/待机不排。 */
  if (!appData.settings.microBreak) return 0;
  if (timerState.mode !== 'focus' && timerState.mode !== 'free') return 0;
  let intervalMin;
  if (appData.settings.microMode === 'fixed') {
    intervalMin = appData.settings.microInterval;
  } else {
    intervalMin = _microDrawIntervalMin();
  }
  if (!(intervalMin > 0)) intervalMin = 1;
  /* 入场保护：只把「第一次」推后，过了这个窗口 into 变成 0，对后续毫无影响 ——
     所以不需要额外的「是否已入场」标记，天然幂等（重排、恢复、跳过都不会重复生效）。 */
  const warmMin = MICRO_WARM_IN_MIN;
  if (warmMin > 0) {
    const countsDown =
      timerState.mode === 'focus' || strategyOfFreeType(timerState.freeType).countsDown;
    /* 短场次要收着点：预热窗口别把整场吃完（10 分钟的流式专注不能被吃掉 5 分钟）。
       25 分钟番茄：6 分钟（占 24%），之后剩 19 分钟 5 次左右，不闷也不吵；
       45 / 90 分钟场次同样是 6 分钟封顶 —— 再长没有额外收益，
       进入状态这件事不因为场次变长而需要更久。 */
    let warm = warmMin;
    if (countsDown) {
      const budgetMin = Math.max(0, (timerState.remaining || 0) / 60);
      if (budgetMin > 0) warm = Math.min(warm, budgetMin * 0.35);
    }
    const into = warm * 60 - _microFocusElapsedSec();
    if (into > intervalMin * 60) intervalMin = into / 60;
  }
  const intervalMs = intervalMin * 60 * 1000;
  /* 「剩余不够就别排」只对倒计时类有意义（番茄 / 流式）。
     正计时的 remaining 是「已跑秒数」（向上累计），拿它比会一启动就归零 → 永远不排。
     ★ 比的是「间隔 + 一次微休息」，不是只有间隔：提示不是孤立事件，它必然带一段
       闭眼休息。只判间隔的话，剩余 5 分钟、抽到 4.9 分钟时会排进去，结果休息还没
       数完专注就先结束了 —— 那一下既打断人又没有任何意义。 */
  const hasBudget =
    timerState.mode === 'focus' || strategyOfFreeType(timerState.freeType).countsDown;
  if (hasBudget) {
    const needMs = intervalMs + Math.max(0, appData.settings.microDuration || 0) * 1000;
    if (needMs > timerState.remaining * 1000) {
      return 0;
    }
  }
  timerState.microLastInterval = intervalMin;
  return Date.now() + intervalMs;
}
/* 测试钩子：排程相关的内部状态外面只有只读快照（window.timerState），
   写不进去 —— 想验证「中段拉长」这类分段行为，必须能改内部状态并直接看抽样结果。
   只给 smoke / 手工核对用，不进业务路径，删掉不影响运行。 */
try {
  window.__microHooks = {
    draw: function (n) {
      var out = [];
      for (var i = 0; i < (n || 30); i++) out.push(_microDrawIntervalMin());
      return out.sort(function (a, b) { return a - b; });
    },
    phase: function () { return _microPhaseStretch(); },
    /* 直接改内部 timerState（window.timerState 是只读快照，改它没用） */
    patch: function (p) { if (p) Object.assign(timerState, p); return window.__microHooks.state(); },
    /* 「到点该不该响」这件事只有 checkMicroBreak 自己知道（迟到上限就判在里面），
       外面拿不到，所以要能直接催一次。仅测试用。 */
    check: function () { checkMicroBreak(); return window.__microHooks.nextAt(); },
    /* 重新排一次（相当于「刚开一场」或「迟到后重排」走的同一条路） */
    arm: function () { scheduleNextMicroBreak(); return window.__microHooks.nextAt(); },
    nextAt: function () { return timerState.microNextAt; },
    streak: function () { return timerState.microSkipStreak || 0; },
    state: function () {
      return {
        mode: timerState.mode, total: timerState.totalDuration, remaining: timerState.remaining,
        freeType: timerState.freeType, phase: _microPhaseStretch(),
        elapsedMin: +(_microFocusElapsedSec() / 60).toFixed(2)
      };
    }
  };
} catch (e) { if (window.__silent) window.__silent(e, '01c:__microHooks'); }

/* ============================================================
   专注中常驻通知
   ------------------------------------------------------------
   安卓上最有用的一个「通知」其实不是提醒，是**不用解锁就能看一眼还剩多久**。
   番茄钟最常出现的动作就是「拿起手机看时间」，每次都要解锁→切回浏览器→
   看清楚→再锁屏，这中间极容易顺手滑进别的 App。挂一条通知栏里的倒计时，
   这个动作就变成"看一眼锁屏"。
   ★ 用同一个 tag 反复改写同一条（不是每次新建），否则通知栏会被刷出几十条。
   ★ 更新频率 5 秒一次：1 秒一次对通知栏太吵且耗电，5 秒对"看一眼"这个用途
     已经足够（分钟数不会错）。
   ★ 休息、结束、暂停时立刻撤掉 —— 一条停在 00:00 的常驻通知比没有更糟。
   ============================================================ */
var _liveNotifyKey = '';
var _liveNotifyAt = 0;
var _liveNotifyShown = false;
/* ★ 为什么不是「每秒刷新」：
   Web 通知本身支持同 tag 原地替换（不会刷屏、不震动），所以"能不能每秒更新"技术上是可以的。
   真正的限制在浏览器：页面切到后台超过 5 分钟，Chrome 会把 setInterval 压到 1 次/分钟。
   而这条通知最有用的场景恰恰是「锁屏抬头看一眼」——那时候秒数根本跑不动。
   一个冻结在「还剩 5:32」、实际只剩 1 分钟的数字，比没有倒计时更糟，因为它骗人。
   所以按需要的精度分档：
     · 还剩 > 1 分钟 → 只写到分钟（「还剩 12 分钟」），分钟数变了才更新，
       正好落在后台节流的粒度上，锁屏看也是准的；锁屏上精确到秒本来也没意义。
     · 最后 60 秒 → 切秒（「还剩 0:45」），每秒更新，这时候人一般已回前台准备。
   实现上不做「固定间隔节流」，而是「文案变了才发」——同一分钟内 tick 一百次也只发一次。 */
function _liveNotifyLabel(sec, isCountUp) {
  sec = Math.max(0, Math.floor(sec || 0));
  if (isCountUp) {
    var em = Math.floor(sec / 60);
    return '专注中 · 已过 ' + (em < 1 ? sec + ' 秒' : em + ' 分钟');
  }
  /* ★ 边界用 >= 60 而不是 > 60：用 > 的话第 60 秒正好掉进秒级分支，
     拼出「还剩 0:60」这种不存在的写法。60 秒归分钟档 = 「还剩 1 分钟」。 */
  if (sec >= 60) return '专注中 · 还剩 ' + Math.ceil(sec / 60) + ' 分钟';
  return '专注中 · 还剩 0:' + (sec < 10 ? '0' : '') + sec;
}
function _maybeLiveNotify() {
  if (!appData.settings.notify) return;
  if (appData.settings.notifyLive === false) return;
  if (!timerState.running || timerState.microActive) return;
  if (timerState.mode !== 'focus' && timerState.mode !== 'free') return;
  /* 正计时没有终点，通知栏写「已过 12 分钟」而不是倒计时 —— 倒着写的 00:00 会误导 */
  var isCountUp = timerState.mode === 'free' && !strategyOfFreeType(timerState.freeType).countsDown;
  var sec = timerState.remaining || 0;
  var title = _liveNotifyLabel(sec, isCountUp);
  /* 文案没变就一个字都不发：这是「每分钟一次」和「每秒一次」两个档位的唯一开关 */
  if (title === _liveNotifyKey) return;
  _liveNotifyKey = title;
  _liveNotifyAt = Date.now();
  _liveNotifyShown = true;
  var label = timerState.taskName ? String(timerState.taskName) : '';
  if (label.length > 24) label = label.slice(0, 24) + '…';
  notify(title, label || '瓶子专注', { kind: 'live', quiet: true });
}
function _clearLiveNotify() {
  if (!_liveNotifyShown) return;
  _liveNotifyShown = false;
  _liveNotifyKey = '';
  notifyCancel('live');
}
/* 收掉的时机统一在 stopTimerLoop 里（暂停/结束/切休息都会走到），
   不在每个赋值点各插一次 —— 那种写法本项目已经栽过三次，必漏。 */
window.__liveNotifyHooks = { tick: _maybeLiveNotify, clear: _clearLiveNotify, state: function () {
  return { shown: _liveNotifyShown, key: _liveNotifyKey, at: _liveNotifyAt };
} };

function checkMicroBreak() {
  /* ★ 0.6.2：页面隐藏时**网页不再自己触发** —— 交给原生 MicroClock。
     两条路由必须互斥，否则后台还没被冻住的那几秒会双响。
     对账期间（_microReconciling）也先别动，等原生回执。 */
  if (typeof document !== 'undefined' && document.hidden) return;
  if (_microReconciling) return;
  if (!appData.settings.microBreak) return;
  if (timerState.mode !== 'focus' && timerState.mode !== 'free') return;
  /* ★ 0.6.20 自愈：计时在跑、却没有任何排程 → 补一次。
     快照里不存 microNextAt（绝对时刻跨重启无意义），恢复路径漏排过一次，
     整场就再也不会响；这条兜底让「任何一条把 microNextAt 清零的路径」都能自愈。
     5 秒节流：排不上（剩余预算不够）时 `_computeMicroNextAt` 返回 0，
     不做节流就会每秒推一次 plan(0) 给原生。 */
  if (!timerState.microNextAt) {
    const _t = Date.now();
    if (_t - (timerState._microHealAt || 0) > 5000) {
      timerState._microHealAt = _t;
      scheduleNextMicroBreak();
    }
    return;
  }
  const now = Date.now();
  if (now < timerState.microNextAt) return;
  /* 见 MICRO_OVERDUE_SEC 的说明：迟太多就不补这一次，重排即可。重排必须走 scheduleNextMicroBreak
     而不是「microNextAt = now + 间隔」—— 重排会重新走入场保护 / 抗连短 / 跳过自适应 / 分段节奏。 */
  const lateSec = (now - timerState.microNextAt) / 1000;
  if (lateSec > MICRO_OVERDUE_SEC) {
    timerState.microNextAt = 0;
    /* 迟到的这次不计入 microSkipStreak：它不算用户主动跳过，算进去会让跳过自适应把间隔越拉越长。 */
    scheduleNextMicroBreak();
    return;
  }
  triggerMicroBreak();
}
/* ★ 2026-11-30：微休息倒计时改「绝对时刻」（microStartedAt 唯一时间源，剩余由墙上时钟算）。
   旧写法是每秒把剩余秒数减一（相对计数）：后台 WebView 被冻结、setInterval 全停，回前台顺着停住的
   位置接着数 →「悬浮窗已报结束、App 里还在倒数」。超过 时长+MICRO_GRACE_SEC 即静默结算。 */
var MICRO_GRACE_SEC = 2;
/* 0.6.2：对账锁 —— 回前台时「原生有没有替我响过」这件事必须等一个回执，
   期间 tick 里的 checkMicroBreak 一律让开（见 visibilitychange 的说明）。 */
var _microReconciling = false;
function _microLeftSec() { return timerState.microStartedAt ? Math.max(0, (Number(appData.settings.microDuration) || 0) - Math.floor((Date.now() - timerState.microStartedAt) / 1000)) : 0; }
function _microOverdue() { if (!timerState.microStartedAt) return false; return (Date.now() - timerState.microStartedAt) > ((Number(appData.settings.microDuration) || 0) + MICRO_GRACE_SEC) * 1000; }
/* 结算共用入口（倒计时到点 / 回前台对账都走它）：静默与否只看墙上时钟是否已远超时长 */
function settleMicroBreak() {
  if (timerState.microIv) { clearInterval(timerState.microIv); timerState.microIv = null; }
  finishMicroBreak(false, _microOverdue());
}
/* 原生回执（0.6.2）：它在后台替我们响过一次，或者它没管。
   对不上 at 就丢弃 —— 中间已经重排过，这条回执说的是上一次的事。
   @param at        网页当时排的那个绝对时刻
   @param startedAt 原生开始这一次的墙上时刻；0 = 原生没管 */
window.__bottleMicroAck = function (at, startedAt) {
  /* 先解锁再比对：回执对不上（中间重排过）也要把锁放掉，否则要等 1.5 秒兜底才恢复。 */
  _microReconciling = false;
  if (!at || at !== timerState.microNextAt) { return; }
  if (!startedAt) { checkMicroBreak(); return; }
  const dur = _microDurationMs();
  /* 还在休息窗口里：把 UI 接着放出来。倒计时按 microStartedAt 算（0.6.1 已改成绝对时刻），
     所以这里天然连续，不需要任何补帧。**不播音**：后台已经响过了。 */
  if (startedAt + dur > Date.now()) {
    timerState.microActive = true;
    timerState.microStartedAt = startedAt;
    timerState.microNextAt = 0;
    document.getElementById('microBreakTimer').textContent =
      Math.max(0, Math.ceil((startedAt + dur - Date.now()) / 1000));
    UIFX.showModal('microBreakModal');
    if (timerState.microIv) { clearInterval(timerState.microIv); timerState.microIv = null; }
    timerState.microIv = setInterval(() => {
      const left = _microLeftSec();
      document.getElementById('microBreakTimer').textContent = left;
      if (left <= 0) settleMicroBreak();
    }, 1000);
    return;
  }
  /* 已经过完了：静默结算（不播音、不展开），然后按新节奏重排 */
  finishMicroBreak(false, true);
};

function triggerMicroBreak() {
  timerState.microActive = true;
  timerState.microStartedAt = Date.now();
  timerState.microNextAt = 0;
  UIFX.playSound('microStart'); window.__bottleBubble && window.__bottleBubble.notify({ type: 'microStart', title: '微休息 · ' + appData.settings.microDuration + ' 秒', eventMs: appData.settings.microDuration * 1000 });
  /* 微休息只在「页面看不到弹窗」时才发系统通知（2026-10-25）：看得见 → 靠弹窗，再推一条
     通知纯属重复打扰；切后台 / 锁屏时弹窗看不见，那条通知才是唯一能让他知道的通道。 */
  try {
    var _vis = (typeof document !== 'undefined' && document.visibilityState === 'visible');
    if (!_vis) notify('微休息', '闭眼，感受呼吸', { kind: 'micro' });
  } catch (e) { if (window.__silent) window.__silent(e, '01c:microNotify'); }
  document.getElementById('microBreakTimer').textContent = appData.settings.microDuration;
  UIFX.showModal('microBreakModal');
  /* 文案只有一句「闭眼观察呼吸」（曾有 4-2-6 节律逐秒文案，闭着眼看不见，已删）。 */
  /* 受控轮询 · 微休息倒计时（有 clear 生命周期，不挂 __ivGov） */
  timerState.microIv = setInterval(() => {
    const left = _microLeftSec();
    document.getElementById('microBreakTimer').textContent = left;
    if (left <= 0) settleMicroBreak();
  }, 1000);
}
/* 微休息**计入**专注时长（2026-11-21 改）。
   闭眼那几十秒人还坐在那儿专注，从账上抹掉没有道理 —— 旧写法是在这里把起点整体推后 gap，
   等于把微休息的时间从专注记录里减掉。现在只清时间源，不动 startTime。
   两种口径本来就一致：正计时 / 停表是墙钟（elapsed = now - startTime），tick 在 microActive
   期间 return 只影响刷新判断，不影响账；倒计时 / 流式是 endAt，更加没动过。 */
function finishMicroBreak(skipped, silent) {
  /* silent：后台被冻过，原生已提示过「结束」→ 跳过播音 / notify / 展开，其余照做。 */
  if (!silent) { UIFX.playSound('microEnd'); window.__bottleBubble && window.__bottleBubble.notify({ type: 'microEnd' }); }
  UIFX.closeModal('microBreakModal');
  /* microStartedAt 只服务于微休息倒计时，收尾必须清掉，否则 _microOverdue 会拿它误判。
     除此之外**不碰 startTime** —— 微休息的时间照常记在专注里。 */
  timerState.microStartedAt = 0;
  timerState.microActive = false;
  timerState.lastTickTime = Date.now();
  /* 完整休息完了 → 清零「连续跳过」计数。跳过代表相反的意思（用户现在不需要被打断），
     所以由调用方传 skipped=true，这里不动它。 */
  if (!skipped) timerState.microSkipStreak = 0;
  scheduleNextMicroBreak();
}
function skipMicroBreak() {
  if (timerState.microIv) {
    clearInterval(timerState.microIv);
    timerState.microIv = null;
  }
  timerState.microSkipStreak = (timerState.microSkipStreak || 0) + 1;
  finishMicroBreak(true);
}