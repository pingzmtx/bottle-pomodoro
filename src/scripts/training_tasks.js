// @layer: L1
/* ===== 模块: training_tasks.js | 职责: 训练任务纯函数（类型名 / 链接归一 / 阅读正文分块 / 上次答案 / 本周次数 / 阶段展示名）| 分组: ui =====
 * 为什么单独一个文件：goal_phases.js 已到 800 行上限；这里只放不碰 appData、不碰 DOM 的
 * 文本与日期处理，Node 单测可直接 require（见 tools/check_life_phases.js 末尾那段）。
 * 函数索引（TOC）：lifeTrainTypeLabel/lifeTrainUrlHref/lifeTrainUrlHost/lifeTrainReadBlocks/lifeTrainLastAnswer/lifeTrainWeekDone/lifeTrainPhaseLabel
 * ============================================================ */
const LIFE_TRAIN_TYPE_LABEL = { text: '阅读', write: '书写', focus: '专注', link: '链接' };

function lifeTrainTypeLabel(type) {
  const k = String(type == null ? '' : type);
  return LIFE_TRAIN_TYPE_LABEL[k] || '阅读';
}
/* 只放行 http/https：javascript: / data: 这类协议不能变成 href。
   没写协议时补 https://（用户只会贴 example.com/x 这种）。 */
function lifeTrainUrlHref(raw) {
  const text = String(raw == null ? '' : raw).trim();
  if (!text) return '';
  if (/^https?:\/\//i.test(text)) return text;
  if (/^[a-z][a-z0-9+.-]*:/i.test(text)) return '';
  return 'https://' + text;
}
/* 链接行上显示域名，整条 URL 太长会把 320 宽的卡片撑开 */
function lifeTrainUrlHost(url) {
  const safe = lifeTrainUrlHref(url);
  if (!safe) return '';
  const m = /^https?:\/\/([^/?#]+)/i.exec(safe);
  return m ? String(m[1]).toLowerCase() : '';
}
/* 阅读正文分块：先按空行分段，再认 - 列表 / > 引用 / # 标题 / 普通段落。
   返回数据而不是 HTML —— 转义由视图层做，这里可以在 Node 里直接测。 */
function lifeTrainReadBlocks(text) {
  const raw = String(text == null ? '' : text).replace(/\r\n?/g, '\n').trim();
  if (!raw) return [];
  const out = [];
  raw.split(/\n{2,}/).forEach(function (chunk) {
    const lines = chunk.split('\n')
      .map(function (l) { return l.replace(/\s+$/, ''); })
      .filter(function (l) { return l.trim() !== ''; });
    if (!lines.length) return;
    if (lines.every(function (l) { return /^\s*[-*]\s+/.test(l); })) {
      out.push({ type: 'ul', lines: lines.map(function (l) { return l.replace(/^\s*[-*]\s+/, ''); }) });
      return;
    }
    if (/^\s*>\s?/.test(lines[0])) {
      out.push({ type: 'quote', lines: lines.map(function (l) { return l.replace(/^\s*>\s?/, ''); }) });
      return;
    }
    const h = /^#{1,3}\s+(.+)$/.exec(lines[0]);
    if (h && lines.length === 1) { out.push({ type: 'h', lines: [h[1].trim()] }); return; }
    out.push({ type: 'p', lines: lines });
  });
  return out;
}
/* 同一任务上一次写的非空答案（书写任务参考用）：按日期倒序找，早于 beforeDate */
function lifeTrainLastAnswer(phase, taskId, beforeDate) {
  const log = (phase && phase.log && typeof phase.log === 'object') ? phase.log : {};
  const tid = String(taskId == null ? '' : taskId);
  const before = String(beforeDate == null ? '' : beforeDate);
  const dates = Object.keys(log).filter(function (d) { return !before || d < before; }).sort().reverse();
  for (let i = 0; i < dates.length; i++) {
    const e = log[dates[i]];
    const ans = e && e.answers ? e.answers[tid] : '';
    if (ans && String(ans).trim()) return { date: dates[i], text: String(ans) };
  }
  return null;
}
/* 本周（周一 → todayKey）已打卡次数：按周循环的阶段用它说「本周 x 次」 */
function lifeTrainWeekDone(phase, todayKey) {
  const log = (phase && phase.log && typeof phase.log === 'object') ? phase.log : {};
  const day = String(todayKey == null ? '' : todayKey).slice(0, 10);
  const y = Number(day.slice(0, 4)), mo = Number(day.slice(5, 7)), d = Number(day.slice(8, 10));
  if (!y || !mo || !d) return 0;
  const dt = new Date(y, mo - 1, d);
  const off = (dt.getDay() + 6) % 7;                 /* 周一 = 0 */
  dt.setDate(dt.getDate() - off);
  const p2 = function (n) { return (n < 10 ? '0' : '') + n; };
  const mon = dt.getFullYear() + '-' + p2(dt.getMonth() + 1) + '-' + p2(dt.getDate());
  let n = 0;
  Object.keys(log).forEach(function (k) {
    if (k >= mon && k <= day) {
      const e = log[k];
      if (e && e.status === 'done') n += 1;
    }
  });
  return n;
}
/* 阶段展示名：「阶段 2 · 每天 25 分钟」；名字本身就是「阶段 2」时不再重复拼接 */
function lifeTrainPhaseLabel(phase) {
  if (!phase || typeof phase !== 'object') return '阶段';
  const no = Number(phase.no) || 1;
  const base = '阶段 ' + no;
  const name = String(phase.name || '').trim();
  if (!name || name === '阶段' || name === base) return base;
  if (name.indexOf('阶段 ') === 0 || name.indexOf(base) >= 0) return name;
  return base + ' · ' + name;
}
/* 双通道导出：浏览器 window 全局（gen_bridge 也会挂）+ Node 单测 require */
(function (g) {
  const api = {
    lifeTrainTypeLabel: lifeTrainTypeLabel, lifeTrainUrlHref: lifeTrainUrlHref,
    lifeTrainUrlHost: lifeTrainUrlHost, lifeTrainReadBlocks: lifeTrainReadBlocks,
    lifeTrainLastAnswer: lifeTrainLastAnswer, lifeTrainWeekDone: lifeTrainWeekDone,
    lifeTrainPhaseLabel: lifeTrainPhaseLabel
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  g.TFTrain = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
