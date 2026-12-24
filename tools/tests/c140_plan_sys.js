#!/usr/bin/env node
/**
 * c140_plan_sys.js —— R3「系统闹钟与日历」网页侧单测
 * ═══════════════════════════════════════════════════════════════════
 * 跑法：node tools/tests/c140_plan_sys.js          （退出码 0 = 全绿）
 *       node tools/tests/c140_plan_sys.js --list    （只列用例名）
 *
 * ── 为什么走 Node 而不是浏览器 R 契约 ────────────────────────────
 * 被测的 `plan_sys.js` 是**纯取舍**：把一条计划折算成"日历载荷/闹钟载荷"，
 * 以及两颗按钮的 HTML 三态。它一次网络、一次 DOM 查询都不需要（桥是 `window.__bottleBridge`，
 * 这里给个永不回包的替身正好 —— 探测永远 pending = 沙箱里的 `PLAN_CAP` 不会被 boot 覆盖）。
 * 把这套逻辑塞进浏览器反而要造一堆假存档，且测不到"脏时间"这种边界（浏览器里跑会真的去读 Date）。
 *
 * ── 沙箱里哪些是**真身**、哪些是替身（写清楚，免得被误读成掩盖 bug）─────
 * 真身：`src/scripts/pure_core.js`（整份原字节装载）——
 *   `normDT` / `todoBlocksOf` / `focusSeconds` / `getPomos` / `isAwakeRecord` 都是线上的同一个函数。
 *   这一点很重要：`calPayLoad` 的"脏时间 → null"全靠 `normDT` 把关，如果这里抄一份假 normDT，
 *   用例就只是在测自己的替身。
 * 替身只有三个，都是**浏览器原语**、与业务无关：
 *   · `escapeHtml`  —— 线上在 dom_util.js 里，靠 `div.innerHTML` 往返，Node 没有 DOM；
 *   · `document`    —— 只给 `readyState='complete'` + 空实现的 getElementById/querySelector；
 *   · `__bottleBridge` —— 回一个永不 resolve 的 Promise（见上）。
 *
 * ── 与原生跑表的分工（两组用例刻意镜像）──────────────────────────
 * `app/tools/PlanCalCheck.kt` 测的是 `PlanRules.map()` 的归一化（30 分钟兜底、空标题…）；
 * 本文件测的是**送进去之前**的取舍（哪一段、有没有、要不要 null）。
 * 两边各写一份归一化必然分叉，所以这里只断言"送了哪些字段"，不断言"最后写成几分钟"。
 * ═══════════════════════════════════════════════════════════════════
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');           // web-src/
const SRC = path.join(ROOT, 'src', 'scripts');

/* ────────────────────────── 极简断言 ────────────────────────── */
let pass = 0;
const fails = [];
function eq(name, got, want, note) {
  const okv = JSON.stringify(got) === JSON.stringify(want);
  if (okv) { pass++; return true; }
  fails.push(name);
  console.log('  ✗ ' + name
    + '\n      期望 ' + JSON.stringify(want)
    + '\n      实际 ' + JSON.stringify(got)
    + (note ? '\n      （' + note + '）' : ''));
  return false;
}
function ok(name, cond, note) { return eq(name, !!cond, true, note); }
function has(name, hay, needle, note) {
  const s = String(hay == null ? '' : hay);
  const hit = s.indexOf(needle) >= 0;
  if (hit) { pass++; return true; }
  fails.push(name);
  console.log('  ✗ ' + name
    + '\n      应在其中找到 ' + JSON.stringify(needle)
    + '\n      实际 ' + JSON.stringify(s)
    + (note ? '\n      （' + note + '）' : ''));
  return false;
}

/* ────────────────────────── 沙箱 ────────────────────────── */
function readScript(name) {
  return fs.readFileSync(path.join(SRC, name), 'utf8');
}

/**
 * 造一个能跑 `pure_core.js` + `plan_sys.js` 的上下文。
 *
 * @param {{noCap?:boolean}} opts `noCap=true` → 不给 `__bottleBridge`（模拟"网页在浏览器里但没壳"，
 *        用来验证 `calPayLoad` 这类纯取舍函数不依赖桥）。
 */
function load(opts) {
  opts = opts || {};
  const appData = { settings: {}, todos: [], records: [] };
  const toasts = [];
  const ctx = {
    console,
    appData,
    toasts,
    setTimeout,
    clearTimeout,
    Date, Math, JSON, String, Number, Boolean, Object, Array, Promise,
    parseInt, parseFloat, isNaN, RegExp, Error, isFinite,
  };
  /* 替身 ①：escapeHtml（线上靠 DOM 往返，见文件头） */
  ctx.escapeHtml = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  /* 替身 ②：document（plan_sys.js 顶层只读 readyState，planSysDeleteHint 才碰 DOM） */
  const docStub = {
    readyState: 'complete',
    addEventListener: function () {},
    removeEventListener: function () {},
    getElementById: function () { return null; },
    querySelector: function () { return null; },
    createElement: function () {
      return { style: {}, id: '', type: '', checked: false, textContent: '',
        setAttribute: function () {}, appendChild: function () {}, classList: { add: function () {}, remove: function () {} } };
    },
    body: { classList: { add: function () {}, remove: function () {}, contains: function () { return false; } } },
  };
  ctx.document = docStub;
  /* UI 门面替身：plan_sys.js 一律经 `window.UIFX.*` 调 UI（引擎裸调 UI 会被 eubound 判红），
     所以这里给的是门面，不是裸函数 —— 替身形状必须和被调的那一层一致，否则用例在测一个
     线上不存在的调用路径。`saveSettings` 只计数，用来断言"denied 标记有没有落盘"。 */
  /* 落盘替身：线上 `saveData()` 在 engine_data.js（整份存档写回 localStorage），
     这里只计数 —— 用例断言"有没有落盘"，不断言落盘内容（那是 sync_p2p_unit 的事）。 */
  ctx.__saved = 0;
  ctx.__savedData = 0;
  ctx.saveData = function () { ctx.__savedData++; };
  ctx.UIFX = {
    showToast: function (msg) { toasts.push(String(msg == null ? '' : msg)); },
    renderTodos: function () {},
    saveSettings: function () { ctx.__saved++; },
  };
  ctx.window = ctx;
  /* 替身 ③：桥永不回包（见文件头"探测永远 pending"） */
  if (!opts.noCap) {
    ctx.__bottleBridge = { call: function () { return new Promise(function () {}); } };
  }

  vm.createContext(ctx);
  /* 真身：pure_core.js（入口）+ 8 个同层分片（2026-12-24 拆分，按原文件顺序） */
  const pureFiles = ['pure_core.js', 'pure_core_base.js', 'pure_core_coin.js', 'pure_core_habit.js',
    'pure_core_habit_sub.js', 'pure_core_plan.js', 'pure_core_schedule.js', 'pure_core_growth.js', 'pure_core_sync.js'];
  for (const f of pureFiles) vm.runInContext(readScript(f), ctx, { filename: f });
  /* 被测：整份 plan_sys.js（一个字节都不改） */
  vm.runInContext(readScript('plan_sys.js'), ctx, { filename: 'plan_sys.js' });
  return ctx;
}

/* 一份"能力齐全"的环境：两个按钮的显隐靠它 */
function loadReady() {
  const ctx = load();
  ctx.PLAN_CAP = { alarm: 1, calendar: 1, ready: true };
  return ctx;
}

/* 一条计划的最小形状 */
function todo(over) {
  return Object.assign({ id: 'c140', title: '写周报', done: false, pomodoros: 1, subs: [] }, over || {});
}

/* ────────────────────────── 用例组 ────────────────────────── */
const CASES = [];
function group(title, fn) { CASES.push({ name: title, fn: fn }); }

/* ══ A · calPayLoad：字段映射（哪一段 / 有没有 / 要不要 null）══ */
group('A calPayLoad 字段映射', function () {
  const ctx = load();
  const t = todo({
    title: '  写周报  ',
    blocks: [{ start: '2026-01-02 09:00', end: '2026-01-02 09:30' }],
    remindAt: '2026-01-02 09:00',
  });
  const pay = ctx.calPayLoad(t);

  ok('A1 有排期 → 有载荷', !!pay, JSON.stringify(pay));
  eq('A2 blockStart 取第一段的开始', pay && pay.blockStart, '2026-01-02 09:00');
  eq('A3 blockEnd 取第一段的结束', pay && pay.blockEnd, '2026-01-02 09:30');
  eq('A4 remindAt 原样带走（归一化归原生）', pay && pay.remindAt, '2026-01-02 09:00');
  eq('A5 标题去首尾空白', pay && pay.title, '写周报',
    '原生还会再截 120 字/填空标题，这里只管把用户看得见的那串送过去');
  eq('A6 备注固定为 PREVIEW 那句', pay && pay.desc, '瓶子专注 · 计划');

  /* 多段：只取第一段（第二条日程会让"一条计划一行账"变成两行） */
  const multi = ctx.calPayLoad(todo({
    blocks: [
      { start: '2026-01-02 09:00', end: '2026-01-02 09:25' },
      { start: '2026-01-02 10:00', end: '2026-01-02 10:25' },
    ],
  }));
  eq('A7 多段只取第一段', multi && [multi.blockStart, multi.blockEnd], ['2026-01-02 09:00', '2026-01-02 09:25']);

  /* 无排期 + 有提醒 → 用提醒时刻兜底（C-6 的反面：设了提醒就该写得进去） */
  const rem = ctx.calPayLoad(todo({ remindAt: '2026-01-03 14:30' }));
  ok('A8 无排期但设了提醒 → 仍给载荷（remindAt 兜底）', !!rem, JSON.stringify(rem));
  eq('A9 兜底段的开始就是提醒时刻',
    rem && rem.blockStart, '2026-01-03 14:30',
    'todoBlocksOf 用「提醒时刻 + 预计番茄时长」合成一段；这里钉住"起点必须对齐提醒"');
  ok('A10 兜底段是正长度（不是 0 分钟事件）',
    !!(rem && rem.blockEnd && rem.blockEnd > rem.blockStart),
    rem && [rem.blockStart, rem.blockEnd].join(' → '));
  eq('A10b 兜底载荷仍带上原始 remindAt', rem && rem.remindAt, '2026-01-03 14:30');

  /* 两个都没有 → null（渲染层据此把按钮置灰并说明原因） */
  eq('A11 无排期无提醒 → null', ctx.calPayLoad(todo()), null);
  eq('A12 t=null → null', ctx.calPayLoad(null), null);
  eq('A13 t 是字符串 → null（不是对象）', ctx.calPayLoad('2026-01-02 09:00'), null);

  /* 脏日期：`pure_core.normDT` 会**进位**（2026-02-30 → 2026-03-02），这是全站既有行为
     （日程表 / 列表 / 排序看到的都是进位后的那一天），不属于 T04 的改动范围 ——
     改它会牵动全站时间轴。这里把它锁成「已知行为」，防止有人误以为日历这一侧漏了一道校验：
     真挡脏串的是原生 `PlanRules.parseLocal` 的往返校验（qa_plancal.sh 有专测），
     它挡的是「原串直接送过去」的入口 —— 载荷里的 `remindAt` 就是原样送的。 */
  eq('A15 不存在的日期被 normDT 进位（已知行为，非 T04 范围）',
    (function () {
      const p = ctx.calPayLoad(todo({ remindAt: '2026-02-30 09:00' }));
      return p ? p.blockStart.slice(0, 10) : null;
    })(), '2026-03-02',
    '若哪天 normDT 改成严格拒绝，这条会红 —— 那时请连同全站时间轴一起评估');
  eq('A16 只有日期没有时刻 → null', ctx.calPayLoad(todo({ remindAt: '2026-02-03' })), null);
  eq('A17 空字符串提醒 → null', ctx.calPayLoad(todo({ remindAt: '   ' })), null);

  /* 有排期但首段 start 是空的 → 退回 remindAt（不该整条放弃）。
     注意期望值：载荷里 blockStart 仍是空串 —— 归一化归原生（PlanRules.map 见到空
     DTSTART 才用 remindAt），网页只负责"别把整条判成 null"。 */
  eq('A18 首段 start 为空 → 仍给载荷，靠 remindAt 兜底',
    (function () {
      const p = ctx.calPayLoad(todo({
        blocks: [{ start: '', end: '' }],
        remindAt: '2026-01-04 08:00',
      }));
      return p ? [p.blockStart, p.blockEnd, p.remindAt] : null;
    })(),
    ['', '', '2026-01-04 08:00'],
    '空段的 start 归一化后是空串，不该被当成"有排期"，也不该整条放弃');
});

/* ══ B · alarmPayLoad：时/分 + 标签（闹钟只能建一次）══ */
group('B alarmPayLoad 时/分与标签', function () {
  const ctx = load();
  const p = ctx.alarmPayLoad(todo({ remindAt: '2026-01-02 09:05', title: '  写周报 ' }));
  ok('B1 有提醒 → 有载荷', !!p, JSON.stringify(p));
  eq('B2 hour', p && p.hour, 9);
  eq('B3 minute', p && p.minute, 5);
  eq('B4 at 是归一化后的 16 位（与 t.alarmAt 同形，才能判"加过没有"）', p && p.at, '2026-01-02 09:05');
  eq('B5 label 取标题并去空白', p && p.label, '写周报');

  eq('B6 无提醒 → null', ctx.alarmPayLoad(todo()), null);
  eq('B7 空标题 → label 是空串（原生填「计划提醒」兜底）',
    (ctx.alarmPayLoad(todo({ remindAt: '2026-01-02 09:05', title: ' ' })) || {}).label, '');
  /* 同 A15 的进位：13 月 → 次年 1 月。这里不断言"该拒绝"，只钉住"web 侧不另立一套严格性" */
  eq('B8 月份越界也被进位（与 A15 同一条已知行为）',
    (function () { const q = ctx.alarmPayLoad(todo({ remindAt: '2026-13-01 09:05' })); return q && q.at; })(),
    '2027-01-01 09:05');
  eq('B8b 空提醒 → null', ctx.alarmPayLoad(todo({ remindAt: '' })), null);
  eq('B9 带 T 分隔（2026-01-02T09:05）→ 也能解',
    (function () { const q = ctx.alarmPayLoad(todo({ remindAt: '2026-01-02T09:05' })); return q && q.at; })(),
    '2026-01-02 09:05');
  eq('B10 带秒 → 截到分钟', (function () {
    const q = ctx.alarmPayLoad(todo({ remindAt: '2026-01-02 09:05:47' }));
    return q && [q.hour, q.minute, q.at];
  })(), [9, 5, '2026-01-02 09:05']);
});

/* ══ C · planSysParseCap：能力探测回包解析 ══ */
group('C 能力探测回包', function () {
  const ctx = load();
  eq('C1 cap|1|1', ctx.planSysParseCap('cap|1|1'), { alarm: 1, calendar: 1, ready: true });
  eq('C2 cap|1|0', ctx.planSysParseCap('cap|1|0'), { alarm: 1, calendar: 0, ready: true });
  eq('C3 cap|0|0', ctx.planSysParseCap('cap|0|0'), { alarm: 0, calendar: 0, ready: true });
  eq('C4 null → null', ctx.planSysParseCap(null), null);
  eq('C5 前缀不是 cap| → null（老版本安卓壳会回别的）', ctx.planSysParseCap('ok|1'), null);
  eq('C6 段数不足 → null', ctx.planSysParseCap('cap|1'), null);
});

/* ══ D · 「⏰ 加到手机闹钟」三态 ══ */
group('D 闹钟按钮三态', function () {
  const ctx = loadReady();
  const future = '2099-01-02 09:00';
  const past = '2000-01-02 09:00';

  eq('D1 未来未加 → 可点（无 is-off / is-done）', (function () {
    const h = ctx.planSysAlarmBtn(todo({ remindAt: future }));
    return [h.indexOf('is-off') < 0, h.indexOf('is-done') < 0];
  })(), [true, true]);

  has('D2 过期未加 → 置灰', ctx.planSysAlarmBtn(todo({ remindAt: past })), 'is-off');
  has('D3 已加过（alarmAt === remindAt）→ 已加态',
    ctx.planSysAlarmBtn(todo({ remindAt: future, alarmAt: future })), 'is-done');
  has('D4 已加过的文案是「已加到闹钟」',
    ctx.planSysAlarmBtn(todo({ remindAt: future, alarmAt: future })), '已加到闹钟');
  has('D5 已加过时 title 说明"只能新建，请到时钟 App 里改/删"',
    ctx.planSysAlarmBtn(todo({ remindAt: future, alarmAt: future })), '时钟 App');
  has('D6 改过提醒时间（alarmAt 与 remindAt 不等）→ 回到可点态',
    ctx.planSysAlarmBtn(todo({ remindAt: future, alarmAt: past })), '加到手机闹钟');

  /* 三条"不渲染"的条件，各测一条 */
  eq('D7 没有提醒时刻 → 不渲染', ctx.planSysAlarmBtn(todo()), '');
  ctx.PLAN_CAP = { alarm: 0, calendar: 1, ready: true };
  eq('D8 设备没有时钟 App → 不渲染（C5①：不摆假按钮）', ctx.planSysAlarmBtn(todo({ remindAt: future })), '');
  ctx.PLAN_CAP = { alarm: 1, calendar: 1, ready: false };
  eq('D9 能力还没探测回来 → 不渲染', ctx.planSysAlarmBtn(todo({ remindAt: future })), '');
  ctx.PLAN_CAP = { alarm: 1, calendar: 1, ready: true };

  /* 按钮必须能点、且不能把点卡片展开这件事吞掉 */
  has('D10 点击走 planSysAlarm(id) 并 stopPropagation（否则点按钮会把卡片收起）',
    ctx.planSysAlarmBtn(todo({ id: 'zz', remindAt: future })), 'event.stopPropagation();planSysAlarm(');
});

/* ══ E · 「📅 写进日历」四态 ══ */
group('E 日历按钮四态', function () {
  const ctx = loadReady();
  const t = todo({ remindAt: '2099-01-02 09:00' });

  eq('E1 可写 → 既非 is-off 也非 is-done', (function () {
    const h = ctx.planSysCalBtn(t);
    return [h.indexOf('is-off') < 0, h.indexOf('is-done') < 0];
  })(), [true, true]);

  has('E2 写过（calEventId>0）→ 已写态', ctx.planSysCalBtn(todo({
    remindAt: '2099-01-02 09:00', calEventId: 7,
  })), 'is-done');
  has('E3 已写的文案是「已写进日历」', ctx.planSysCalBtn(todo({
    remindAt: '2099-01-02 09:00', calEventId: 7,
  })), '已写进日历');
  has('E4 已写时 title 提示"再点一次会更新同一条"', ctx.planSysCalBtn(todo({
    remindAt: '2099-01-02 09:00', calEventId: 7,
  })), '更新日历里的同一条日程');

  eq('E5 没排期没提醒 → 置灰', ctx.planSysCalBtn(todo()).indexOf('is-off') >= 0, true);
  has('E6 但 reason 写清"先排个时间"', ctx.planSysCalBtn(todo()), '先给这条计划排个时间');

  /* 权限被拒（C-7：重进 App 仍灰） */
  ctx.appData.settings.planCalDenied = true;
  has('E7 权限被拒 → 置灰', ctx.planSysCalBtn(t), 'is-off');
  has('E8 reason 指向设置页', ctx.planSysCalBtn(t), '闹钟与日历');
  delete ctx.appData.settings.planCalDenied;

  /* 没有可写的日历 */
  ctx.PLAN_CAP = { alarm: 1, calendar: 0, ready: true };
  has('E9 无可写日历 → 置灰', ctx.planSysCalBtn(t), 'is-off');
  has('E10 reason 说明"没有可写的日历"', ctx.planSysCalBtn(t), '没有可写的日历');
  ctx.PLAN_CAP = { alarm: 1, calendar: 1, ready: true };

  has('E11 点击走 planSysCal(id) 并 stopPropagation',
    ctx.planSysCalBtn(todo({ id: 'zz', remindAt: '2099-01-02 09:00' })),
    'event.stopPropagation();planSysCal(');
});

/* ══ F · 跨端契约：网页常量 ↔ 原生常量（钉住，防一边改了另一边）══ */
group('F 跨端常量', function () {
  const ctx = load();
  eq('F1 网页常量 PLAN_CAL_DESC', ctx.PLAN_CAL_DESC, '瓶子专注 · 计划');

  const kt = path.join(ROOT, '..', 'bottle-android', 'app', 'src', 'main', 'java',
    'im', 'bottle', 'focus', 'PlanRules.kt');
  let src = '';
  try { src = fs.readFileSync(kt, 'utf8'); } catch (e) { src = ''; }
  ok('F2 读到 PlanRules.kt（路径变了要改这里，不是跳过）', src.length > 0, kt);
  const mDesc = /const\s+val\s+CAL_DESC\s*=\s*"([^"]*)"/.exec(src);
  eq('F3 原生 CAL_DESC 与网页 PLAN_CAL_DESC 是同一句',
    mDesc && mDesc[1], ctx.PLAN_CAL_DESC,
    '两边各写一句 → 用户在日历里看到两种备注，还查不出是谁写的');
  const mMin = /const\s+val\s+DEFAULT_MINUTES\s*=\s*(-?\d+)L\s*/.exec(src);
  eq('F4 原生缺 DTEND 的兜底是 30 分钟', mMin && Number(mMin[1]), 30);
  const mTitle = /const\s+val\s+DEFAULT_TITLE\s*=\s*"([^"]*)"/.exec(src);
  ok('F5 原生有 DEFAULT_TITLE（空标题不写 null）', !!(mTitle && mTitle[1]), mTitle && mTitle[1]);
});

/* ══ G · R-11 机器判据：清醒记录不得污染番茄账 / 专注时长 ══ */
group('G 清醒记录不污染账本（R-11）', function () {
  const ctx = load();
  const recs = [
    { type: 'full', effectiveSeconds: 1500, pomos: 1, endTime: '2099-01-01 10:00' },
    { type: 'half', effectiveSeconds: 750, pomos: 0.5, endTime: '2099-01-01 11:00' },
    { type: 'incomplete', effectiveSeconds: 600, endTime: '2099-01-01 12:00' },
  ];
  const before = {
    pomos: recs.reduce(function (s, r) { return s + ctx.getPomos(r); }, 0),
    focus: recs.reduce(function (s, r) { return s + ctx.focusSeconds(r); }, 0),
  };
  recs.push({ type: 'awake', effectiveSeconds: 3600, endTime: '2099-01-01 13:00', pomos: 0 });
  const after = {
    pomos: recs.reduce(function (s, r) { return s + ctx.getPomos(r); }, 0),
    focus: recs.reduce(function (s, r) { return s + ctx.focusSeconds(r); }, 0),
  };
  eq('G1 插入 1 小时清醒记录后，番茄账一分不涨', after.pomos, before.pomos);
  eq('G2 专注秒数一秒不涨', after.focus, before.focus);
  eq('G3 清醒记录自身的专注秒数为 0', ctx.focusSeconds(recs[3]), 0);
  ok('G4 判据走 isAwakeRecord（type==="awake"）', ctx.isAwakeRecord(recs[3]) === true);

  /* plan 域也不该被 records 影响：日历载荷只看这条计划自己 */
  const t = { id: 'g', title: 'x', remindAt: '2099-01-02 09:00' };
  const p1 = ctx.calPayLoad(t);
  ctx.appData.records = recs;
  const p2 = ctx.calPayLoad(t);
  eq('G5 日历载荷与 records 无关', p2, p1);
});

/* ══ H · 降级：没有桥 / 没有 helper 时不许抛 ══ */
group('H 降级不崩', function () {
  const ctx = load({ noCap: true });
  ok('H1 没有 __bottleBridge 时 calPayLoad 照常工作（纯取舍，不依赖桥）',
    !!ctx.calPayLoad(todo({ remindAt: '2026-01-02 09:00' })), '');
  eq('H2 没有桥时 alarmPayLoad 照常工作',
    (function () { const p = ctx.alarmPayLoad(todo({ remindAt: '2026-01-02 09:00' })); return p && p.at; })(),
    '2026-01-02 09:00');
  eq('H3 没有桥时两个按钮不抛（PLAN_CAP 未被探测 = 全不渲染）',
    [ctx.planSysAlarmBtn(todo({ remindAt: '2099-01-02 09:00' })), ctx.planSysCalBtn(todo({ remindAt: '2099-01-02 09:00' }))],
    ['', '']);
  ok('H4 CAP 探测不因缺桥而抛', typeof ctx.planSysCap === 'function');
});

/* ══ I · 对外句柄（B 要写进 window_whitelist.json 的四个键）══ */
group('I 对外句柄', function () {
  const ctx = load();
  const api = ctx.__planSys || {};
  eq('I1 四个键齐全', Object.keys(api).sort(), ['alarmAddTo', 'calDeleteFor', 'calWriteTo', 'cap']);
  eq('I2 四个都是函数', Object.keys(api).sort().map(function (k) { return typeof api[k]; }),
    ['function', 'function', 'function', 'function']);
});

/* ══ J · cal.write 的四种回包（含 C-7：权限被拒要落盘）══ */
group('J cal.write 回包处理', async function () {
  /**
   * 造一个"回指定 line"的桥。`planSysBridge` 只要求 `br.call()` 返回带 then 的东西，
   * 所以给一个 100% 同步 thenable 就够了 —— 不引入真的 Promise 时序。
   */
  function withReply(line) {
    const ctx = loadReady();
    ctx.__bottleBridge = {
      call: function () {
        return { then: function (onOk) { onOk({ line: line }); } };
      },
    };
    const t = todo({ id: 'j1', remindAt: '2099-01-02 09:00' });
    ctx.appData.todos = [t];
    return { ctx: ctx, t: t };
  }

  /* err|no_perm → 记下"被拒过"，下次进来按钮仍灰（C-7），并且要真的落盘。
     口径 0.8.5（C141）：这枚标记只改一个键 → 落盘走 `saveData()`，
     不再绕 `saveSettings()`（那个要从设置页 DOM 读 36 个控件，容易顺手改坏别的设置）。
     所以这里数的是 `__savedData`，不是 `__saved`。 */
  const a = withReply('err|no_perm');
  a.ctx.appData.settings.planCalDenied = false;
  const aData0 = a.ctx.__savedData;
  await a.ctx.planSysCal('j1');
  eq('J1 权限被拒 → 置上 planCalDenied', a.ctx.appData.settings.planCalDenied, true);
  ok('J2 并且落盘了（不 save 的话杀进程再进来按钮会重新变可点）',
    a.ctx.__savedData > aData0, String(a.ctx.__savedData - aData0) + ' 次 saveData');

  ok('J3 提示语说明是权限问题', a.ctx.toasts.some(function (m) { return m.indexOf('权限') >= 0; }),
    a.ctx.toasts.join(' / '));

  /* ok|123 → 记住 eventId（下次改期走 update，不会多出一条），并把 denied 清掉 */
  const b = withReply('ok|123');
  b.ctx.appData.settings.planCalDenied = true;
  await b.ctx.planSysCal('j1');
  eq('J4 写入成功 → calEventId 记住了', b.t.calEventId, 123);
  eq('J5 写入成功 → denied 清回 false', b.ctx.appData.settings.planCalDenied, false);

  /* err|no_cal → 指路"去设置里重选"（C-15 的入口） */
  const c = withReply('err|no_cal');
  c.ctx.appData.settings.planCalDenied = false;
  await c.ctx.planSysCal('j1');
  ok('J6 没有可写日历 → 指路重选', c.ctx.toasts.some(function (m) { return m.indexOf('重选') >= 0; }),
    c.ctx.toasts.join(' / '));
  eq('J7 失败时不会凭空写一个 eventId', c.t.calEventId, undefined);

  /* err|pending 之后立刻放弃（PLAN_POLL_MAX 次用完）—— 用最小轮询参数验证"不会永远转" */
  const d = withReply('err|pending');
  d.ctx.PLAN_POLL_MS = 0;
  d.ctx.PLAN_POLL_MAX = 3;
  await d.ctx.planSysCal('j1');
  ok('J8 pending 用尽次数后放弃并提示"稍后再点一次"',
    d.ctx.toasts.some(function (m) { return m.indexOf('稍后再点') >= 0; }),
    d.ctx.toasts.join(' / '));
});

/* ══ K · repeat 贯穿：calPayLoad 带出规则 + cal.write 载荷真的送到原生 ══ */
group('K repeat 贯穿（循环计划写成一条重复日程）', function () {
  const ctx = load();
  /* 用户设的规则原样带走：`weekly` + ISO 星期（1=周一 … 7=周日） */
  const rep = { mode: 'weekly', weekdays: [1, 3, 5], until: '2026-12-31' };
  const pay = ctx.calPayLoad(todo({ remindAt: '2026-01-02 09:00', repeat: rep }));
  eq('K1 calPayLoad 带出 repeat（原样，不加工）', pay && pay.repeat, rep);
  eq('K2 没有 repeat 的计划 → repeat 是 null（一次性，老行为）',
    (ctx.calPayLoad(todo({ remindAt: '2026-01-02 09:00' })) || {}).repeat, null);

  /* 关键：**网页不拼 RRULE**。规则串只能由原生 `PlanRules.rruleOf` 生成，
     前端一旦也拼一份，两边一定会分叉（分叉的表现是"App 里说每周一三五、
     日历里落在别的天"，而且只有真机上看得到）。 */
  const src = fs.readFileSync(path.join(SRC, 'plan_sys.js'), 'utf8');
  /* 注释里出现 `FREQ=…` 是为了解释"规则在原生生成"，不算违规 —— 只查**代码**：
     去掉块注释与整行注释之后，不该再有任何 RRULE 字面量。 */
  const code = src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  ok('K3 plan_sys.js 的代码里没有 RRULE 字面量（规则生成只有原生一处）',
    code.indexOf('FREQ=') < 0 && code.indexOf('RRULE') < 0,
    code.split('\n').filter(function (l) {
      return l.indexOf('FREQ=') >= 0 || l.indexOf('RRULE') >= 0;
    }).join(' | '));
});

/* ══ L · planSysVerifyWritten：以"系统里那条还在不在"为准 ══ */
group('L planSysVerifyWritten（假状态修复）', async function () {
  /**
   * 造一个可控回包的桥。`reply` 可以是字符串或 `function(cmd, payload) → string`。
   * 这是**测试侧**的替身，生产逻辑一行都没为它让步。
   */
  function withReply(reply, todos) {
    const ctx = loadReady();
    const calls = [];
    ctx.__bottleBridge = {
      call: function (cmd, payload) {
        calls.push({ cmd: cmd, payload: payload });
        const line = (typeof reply === 'function') ? reply(cmd, payload) : reply;
        return { then: function (onOk) { onOk({ line: line }); } };
      },
    };
    ctx.appData.todos = todos;
    return { ctx: ctx, calls: calls };
  }

  /* ok|0 = 系统里那条真的没了 → 清零（这是本次修复的核心） */
  {
    const t = todo({ id: 'L1', remindAt: '2099-01-02 09:00', calEventId: 42 });
    const w = withReply('ok|0', [t]);
    const n = await w.ctx.planSysVerifyWritten(true);
    eq('L1 ok|0 → 清零 calEventId', [t.calEventId, n], [0, 1]);
    eq('L2 问的确实是 cal.exists 且带的是那条 eventId',
      [w.calls[0].cmd, w.calls[0].payload.eventId], ['cal.exists', 42]);
    ok('L3 清零后落盘了（不清的话杀进程再进来又变回「已写入」）', w.ctx.__savedData >= 1,
      String(w.ctx.__savedData) + ' 次 saveData');
    /* 零点击自愈：按钮自然回到「写进日历」 */
    const html = w.ctx.planSysCalBtn(t);
    eq('L4 清零后按钮回到「📅 写进日历」（不用用户再点一次）',
      [html.indexOf('is-done') < 0, html.indexOf('📅 写进日历') >= 0], [true, true]);
  }

  /* ok|1 = 还在 → **不许**动账，也不许落盘 */
  {
    const t = todo({ id: 'L5', remindAt: '2099-01-02 09:00', calEventId: 7 });
    const w = withReply('ok|1', [t]);
    const n = await w.ctx.planSysVerifyWritten(true);
    eq('L5 ok|1 → 不清零', [t.calEventId, n], [7, 0]);
    eq('L6 什么都没清 → 不落盘（别为一次纯读操作写整份存档）', w.ctx.__savedData, 0);
  }

  /* err|no_perm = 权限被撤销，事件可能好好地在日历里 → **绝不清零** */
  {
    const t = todo({ id: 'L7', remindAt: '2099-01-02 09:00', calEventId: 9 });
    const w = withReply('err|no_perm', [t]);
    const n = await w.ctx.planSysVerifyWritten(true);
    eq('L7 err|no_perm → 不清零（撤权 ≠ 事件没了）', [t.calEventId, n], [9, 0]);
    ok('L8 也就没有落盘', w.ctx.__savedData === 0);
  }

  /* err|no_cal **不许**清零（换日历 / 忘记选择 ≠ 事件没了）────────────────
     这是"清零条件只有 ok|0"的回归门：用户点了「忘记日历选择」或换了日历，
     旧事件其实一条没少地躺在系统日历里；清掉 calEventId 再点「写进日历」，
     原生按新的 CALENDAR_ID 查不到旧的那条 → 新建一条**重复日程**。
     新壳的 `cal.exists` 已经不会回这个码了；这条挡的是老壳 / 异常透出来的情况。 */
  {
    const t = todo({ id: 'L9', remindAt: '2099-01-02 09:00', calEventId: 11 });
    const w = withReply('err|no_cal', [t]);
    const n = await w.ctx.planSysVerifyWritten(true);
    eq('L9 err|no_cal → 不清零（换日历/忘记选择不能清，否则重写会重复）',
      [t.calEventId, n], [11, 0]);
    eq('L9a 什么都没清 → 不落盘', w.ctx.__savedData, 0);
  }

  /* 未选日历但事件仍在（新壳回 ok|1）→ 不清零 ─────────────────────────
     语义断言：`cal.exists` 问的是"**整个系统日历**里还在吗"，与"当前选中哪个日历"
     无关。所以即使 `State.calCalendarId <= 0`（用户刚忘记选择 / 换了日历），
     只要那条事件还在，回包就是 `ok|1`，网页一个字段都不许动。 */
  {
    const t = todo({ id: 'L18', remindAt: '2099-01-02 09:00', calEventId: 17 });
    const w = withReply(function (cmd, p) {
      /* 载荷里不该有 calendarId：这条命令按全局 `_ID` 查，选中的日历不参与 */
      return p.calendarId === undefined ? 'ok|1' : 'ok|0';
    }, [t]);
    const n = await w.ctx.planSysVerifyWritten(true);
    eq('L18 未选日历但事件仍在（ok|1）→ 不清零', [t.calEventId, n], [17, 0]);
    eq('L19 载荷只有 eventId（全局查询，不带 calendarId）',
      Object.keys(w.calls[0].payload), ['eventId']);
  }

  /* 桥不可用 / 老壳不认识这条命令（line 是 null）→ 不清零（"不知道"≠"没有"） */
  {
    const t = todo({ id: 'L10', remindAt: '2099-01-02 09:00', calEventId: 13 });
    const w = withReply(null, [t]);
    const n = await w.ctx.planSysVerifyWritten(true);
    eq('L10 拿不到回包 → 不清零（宁可显示旧状态）', [t.calEventId, n], [13, 0]);
  }

  /* 一次清两条：saveData / repaint 都只做一次 */
  {
    const a = todo({ id: 'L11', remindAt: '2099-01-02 09:00', calEventId: 21 });
    const b = todo({ id: 'L12', remindAt: '2099-01-02 10:00', calEventId: 22 });
    const keep = todo({ id: 'L13', remindAt: '2099-01-02 11:00', calEventId: 23 });
    const w = withReply(function (cmd, p) {
      return p.eventId === 23 ? 'ok|1' : 'ok|0';
    }, [a, b, keep]);
    const n = await w.ctx.planSysVerifyWritten(true);
    eq('L11 两条没了、一条还在 → 清 2 条', [a.calEventId, b.calEventId, keep.calEventId, n], [0, 0, 23, 2]);
    eq('L12 saveData 只调一次（不是每条一次）', w.ctx.__savedData, 1);
    eq('L13 三条都问过一遍', w.calls.filter(function (c) { return c.cmd === 'cal.exists'; }).length, 3);
  }

  /* 没写过日历的计划不该产生任何桥调用 */
  {
    const w = withReply('ok|0', [todo({ id: 'L14', remindAt: '2099-01-02 09:00' })]);
    const n = await w.ctx.planSysVerifyWritten(true);
    eq('L14 一条都没写过 → 不打桥', [n, w.calls.length], [0, 0]);
  }

  /* 节流：15 秒内第二次（非 force）不重复打桥；force 绕过 */
  {
    const t = todo({ id: 'L15', remindAt: '2099-01-02 09:00', calEventId: 31 });
    const w = withReply('ok|1', [t]);
    await w.ctx.planSysVerifyWritten(false);
    const afterFirst = w.calls.length;
    await w.ctx.planSysVerifyWritten(false);
    eq('L15 15 秒内非 force 的第二次 → 不再打桥', [afterFirst, w.calls.length], [1, 1]);
    await w.ctx.planSysVerifyWritten(true);
    eq('L16 force 绕过 15 秒节流', w.calls.length, 2);
  }

  /* 这一轮问的过程中用户重点了一次按钮（eventId 换了新的一条）→ 不许清掉新那条 */
  {
    const t = todo({ id: 'L17', remindAt: '2099-01-02 09:00', calEventId: 51 });
    const w = withReply(function (cmd, p) {
      t.calEventId = 52; /* 模拟"正在核对的这 10 毫秒里，用户又写了一次" */
      return p.eventId === 51 ? 'ok|0' : 'ok|1';
    }, [t]);
    const n = await w.ctx.planSysVerifyWritten(true);
    eq('L17 核对期间被改写的新 eventId 不被误清', [t.calEventId, n], [52, 0]);
  }

  /* ── ok|0 且还记着例外日事件（0.9.1 修的 P1-1 幽灵例外事件）──────────────
     主事件被用户在系统日历里删掉时，单日改期写出去的那几条**不会**跟着消失：
     它们是独立的一次性事件（没有 ORIGINAL_ID 关系）。只清 calEventId 的话，
     用户日历里会剩一个孤零零的改期事件，而计划卡显示"没写过" —— 谁也说不清那是什么。
     所以判定"主事件没了"时必须**先把那批删掉，再两个字段一起销账**。 */
  {
    const t = todo({
      id: 'L20', remindAt: '2099-01-02 09:00', calEventId: 42,
      calDayIds: { '2099-01-03': [31, 32] },
    });
    const w = withReply('ok|0', [t]);
    const n = await w.ctx.planSysVerifyWritten(true);
    eq('L20 ok|0 且还有例外日事件 → 追加一条 cal.delete',
      w.calls.map(function (c) { return c.cmd; }), ['cal.exists', 'cal.delete']);
    eq('L21 cal.delete 带主 id + dayIds（原生按 dayIds 删例外日事件）',
      [w.calls[1].payload.eventId, w.calls[1].payload.dayIds],
      [42, { '2099-01-03': [31, 32] }]);
    eq('L22 两个字段一起销账（calEventId=0 且 calDayIds 被移除）',
      [t.calEventId, t.calDayIds], [0, undefined]);
    eq('L23 仍然算"清了一条"（计数口径与只有主事件时一致）', n, 1);
    eq('L24 全程不弹 toast（用户没做任何操作）', w.ctx.toasts.length, 0);
  }

  /* 例外日事件删不掉（`err|no_perm`）→ **也照样销账**：主事件都没了，继续显示
     "已写入"只会让用户以为还能点开它。失败只静默记账。 */
  {
    const t = todo({
      id: 'L25', remindAt: '2099-01-02 09:00', calEventId: 43,
      calDayIds: { '2099-01-03': [33] },
    });
    const w = withReply(function (cmd) {
      return cmd === 'cal.delete' ? 'err|no_perm' : 'ok|0';
    }, [t]);
    const n = await w.ctx.planSysVerifyWritten(true);
    eq('L25 例外事件删不掉 → 照样销账（不能继续显示「已写入」）',
      [t.calEventId, t.calDayIds, n], [0, undefined, 1]);
    eq('L26 删不掉只静默，不弹 toast', w.ctx.toasts.length, 0);
  }

  /* 主事件还在（`ok|1`）→ 例外日事件**一条都不许碰**（它们好好躺在日历里） */
  {
    const t = todo({
      id: 'L27', remindAt: '2099-01-02 09:00', calEventId: 44,
      calDayIds: { '2099-01-03': [34] },
    });
    const w = withReply('ok|1', [t]);
    const n = await w.ctx.planSysVerifyWritten(true);
    eq('L27 主事件还在 → 不打 cal.delete，账一分不动',
      [w.calls.map(function (c) { return c.cmd; }), t.calEventId, t.calDayIds, n],
      [['cal.exists'], 44, { '2099-01-03': [34] }, 0]);
  }
});

/* ══ M · cal.write 的载荷真的带上 repeat ══ */
group('M cal.write 载荷带 repeat', async function () {
  const ctx = loadReady();
  const calls = [];
  ctx.__bottleBridge = {
    call: function (cmd, payload) {
      calls.push({ cmd: cmd, payload: payload });
      return { then: function (onOk) { onOk({ line: 'ok|88' }); } };
    },
  };
  const rep = { mode: 'daily' };
  const t = todo({ id: 'm1', remindAt: '2099-01-02 09:00', repeat: rep });
  ctx.appData.todos = [t];
  await ctx.planSysCal('m1');
  const w = calls.filter(function (c) { return c.cmd === 'cal.write'; })[0];
  ok('M1 发了一条 cal.write', !!w);
  eq('M2 cal.write 载荷里的 repeat 就是用户设的那份规则', w && w.payload.repeat, rep);

  /* 一次性计划：载荷里 repeat 必须是 null（老壳收到 null 照旧写一次性事件） */
  const c2 = loadReady();
  const got2 = [];
  c2.__bottleBridge = {
    call: function (cmd, payload) {
      got2.push({ cmd: cmd, payload: payload });
      return { then: function (onOk) { onOk({ line: 'ok|1' }); } };
    },
  };
  c2.appData.todos = [todo({ id: 'm2', remindAt: '2099-01-02 09:00' })];
  await c2.planSysCal('m2');
  const w2 = got2.filter(function (c) { return c.cmd === 'cal.write'; })[0];
  eq('M3 一次性计划的 repeat 是 null（老行为，一字没变）', w2 && w2.payload.repeat, null);
});

/* ══ N · 单日覆盖：calPayLoad 的 dayPlans / dayIds ══ */
group('N 单日覆盖载荷（dayPlans / dayIds）', function () {
  const ctx = load();
  const today = ctx.getTodayStr();
  const d1 = ctx.addDaysStr(today, 1);
  const d2 = ctx.addDaysStr(today, 3);
  const past = ctx.addDaysStr(today, -2);

  const t = todo({
    blocks: [{ start: today + ' 09:00', end: today + ' 09:30' }],
    repeat: { mode: 'daily' },
    dayPlan: {
      [d2]: [{ start: d2 + ' 20:00', end: d2 + ' 21:00' }],
      [d1]: [{ start: d1 + ' 08:00', end: d1 + ' 08:30' }],
      [past]: [{ start: past + ' 07:00', end: past + ' 07:30' }],
    },
    calDayIds: { [d1]: [5] },
  });
  const pay = ctx.calPayLoad(t);

  /* 过去的覆盖不带：那几天已经过去了，再写一次只会让日历里凭空多出历史事件 */
  eq('N1 只带今天及未来的覆盖（过去那天不带）',
    pay && pay.dayPlans.map(function (x) { return x.date; }), [d1, d2]);
  ok('N2 按日期升序（不是对象插入序）',
    !!(pay && pay.dayPlans[0].date < pay.dayPlans[1].date), JSON.stringify(pay && pay.dayPlans));
  eq('N3 段内字段原样带走（归一化归原生）',
    pay && pay.dayPlans[0].blocks, [{ start: d1 + ' 08:00', end: d1 + ' 08:30' }]);
  eq('N4 dayIds 原样带走（t.calDayIds）', pay && pay.dayIds, { [d1]: [5] });
  eq('N5 没有 calDayIds → 空对象（不是 undefined，原生按对象收）',
    (ctx.calPayLoad(todo({ remindAt: today + ' 09:00' })) || {}).dayIds, {});
  eq('N6 没有 dayPlan → 空数组',
    (ctx.calPayLoad(todo({ remindAt: today + ' 09:00' })) || {}).dayPlans, []);

  /* 上限 60 天：dayPlan 是可以长到任意大的字典（脏数据 / 同步来的），一次写 60 条已是上限 */
  const many = {};
  const seen = [];
  for (let i = 1; i <= 70; i++) {
    const ds = ctx.addDaysStr(today, i);
    seen.push(ds);
    many[ds] = [{ start: ds + ' 09:00', end: ds + ' 09:30' }];
  }
  const capPay = ctx.calPayLoad(todo({ remindAt: today + ' 09:00', dayPlan: many }));
  eq('N7 超过 60 天 → 截到 60', capPay && capPay.dayPlans.length, 60);
  eq('N8 截的是**最近**的 60 天（升序，不是随机取）',
    capPay && capPay.dayPlans[0].date, seen[0]);
  eq('N9 第 60 条是 seen[59]', capPay && capPay.dayPlans[59].date, seen[59]);

  /* 模板与覆盖并存：模板字段不该被覆盖影响（主事件仍是模板首段） */
  eq('N10 模板字段不受 dayPlan 影响',
    pay && [pay.blockStart, pay.blockEnd], [today + ' 09:00', today + ' 09:30']);
  eq('N11 repeat 仍原样带走', pay && pay.repeat, { mode: 'daily' });
});

/* ══ O · cal.write 三段回包 → calEventId / calDayIds ══ */
group('O cal.write 三段回包解析', async function () {
  function withReply(line) {
    const ctx = loadReady();
    const calls = [];
    ctx.__bottleBridge = {
      call: function (cmd, payload) {
        calls.push({ cmd: cmd, payload: payload });
        return { then: function (onOk) { onOk({ line: line }); } };
      },
    };
    const t = todo({
      id: 'o1',
      remindAt: '2099-01-02 09:00',
      repeat: { mode: 'daily' },
      dayPlan: { '2099-01-03': [{ start: '2099-01-03 08:00', end: '2099-01-03 08:30' }] },
    });
    ctx.appData.todos = [t];
    return { ctx: ctx, t: t, calls: calls };
  }

  {
    const w = withReply('ok|123|{"2099-01-03":[31,32]}');
    await w.ctx.planSysCal('o1');
    eq('O1 主事件 id 写进 calEventId', w.t.calEventId, 123);
    eq('O2 例外事件 id 写进 calDayIds', w.t.calDayIds, { '2099-01-03': [31, 32] });
    const call = w.calls.filter(function (c) { return c.cmd === 'cal.write'; })[0];
    eq('O3 载荷带上 dayPlans（这一天 + 覆盖段）',
      call && call.payload.dayPlans,
      [{ date: '2099-01-03', blocks: [{ start: '2099-01-03 08:00', end: '2099-01-03 08:30' }] }]);
    eq('O4 载荷带上 dayIds（首次是空对象）', call && call.payload.dayIds, {});
  }

  /* 空 dayIds（这天的覆盖被撤掉了）→ 字段整体删掉，不留一个空对象 */
  {
    const w = withReply('ok|124|{}');
    w.t.calDayIds = { '2099-01-03': [31] };
    await w.ctx.planSysCal('o1');
    eq('O5 回包说没有例外事件 → calDayIds 被清掉', w.t.calDayIds, undefined);
    eq('O6 主事件 id 仍然记住', w.t.calEventId, 124);
  }

  /* 老壳只回两段 → calDayIds **不动**（清掉等于丢掉"哪几条是我们写的"这份账） */
  {
    const w = withReply('ok|125');
    w.t.calDayIds = { '2099-01-03': [31] };
    await w.ctx.planSysCal('o1');
    eq('O7 老回包（没有第三段）→ calDayIds 原样保留', w.t.calDayIds, { '2099-01-03': [31] });
    eq('O8 老回包仍更新主事件 id', w.t.calEventId, 125);
  }

  /* 第三段是坏 JSON → 当作"没有第三段"，不许把账写坏，也不许抛 */
  {
    const w = withReply('ok|126|{坏');
    w.t.calDayIds = { '2099-01-03': [31] };
    await w.ctx.planSysCal('o1');
    eq('O9 第三段解析失败 → calDayIds 不动（不猜）', w.t.calDayIds, { '2099-01-03': [31] });
  }

  /* 回包解析本身：按前两个 `|` 切，第三段原样交出去 */
  {
    const ctx = load();
    eq('O10 ok|1 → mainId=1，没有第三段',
      (function () { const r = ctx.planSysParseCalOk('ok|1'); return r && [r.mainId, r.dayIds]; })(),
      [1, null]);
    eq('O11 ok|7|{"a":[1]} → 三段都解出来',
      ctx.planSysParseCalOk('ok|7|{"a":[1]}'),
      { ok: true, mainId: 7, dayIds: { a: [1] } });
    eq('O12 非 ok 回包 → null', ctx.planSysParseCalOk('err|no_cal'), null);
  }
});

/* ══ P · planSysAutoSync：只跟随"已经写过日历"的计划 ══ */
group('P planSysAutoSync 自动跟随', async function () {
  function withBridge(t, calendar) {
    const ctx = loadReady();
    if (calendar !== undefined) ctx.PLAN_CAP = { alarm: 1, calendar: calendar, ready: true };
    const calls = [];
    ctx.__bottleBridge = {
      call: function (cmd, payload) {
        calls.push({ cmd: cmd, payload: payload });
        return { then: function (onOk) { onOk({ line: 'ok|9|{"2099-01-03":[11]}' }); } };
      },
    };
    ctx.appData.todos = [t];
    return { ctx: ctx, calls: calls };
  }

  /* 从没写过日历 → **一次桥调用都不发**（这是"不许所有计划自动写日历"的那条闸门） */
  {
    const t = todo({ id: 'p1', remindAt: '2099-01-02 09:00', repeat: { mode: 'daily' } });
    const w = withBridge(t);
    const okv = await w.ctx.planSysAutoSync('p1');
    eq('P1 没写过日历 → 不发桥调用', [okv, w.calls.length], [false, 0]);
    eq('P2 也不许凭空写一个 calEventId', t.calEventId, undefined);
  }

  /* 写过日历 → 自动重跑一次 cal.write，并把回包记回去 */
  {
    const t = todo({
      id: 'p3', remindAt: '2099-01-02 09:00', repeat: { mode: 'daily' },
      calEventId: 77,
      dayPlan: { '2099-01-03': [{ start: '2099-01-03 08:00', end: '2099-01-03 08:30' }] },
    });
    const w = withBridge(t);
    const okv = await w.ctx.planSysAutoSync('p3');
    eq('P3 写过日历 → 真的同步了一次', okv, true);
    eq('P4 发的就是 cal.write', w.calls.map(function (c) { return c.cmd; }), ['cal.write']);
    eq('P5 例外事件 id 记回来了', t.calDayIds, { '2099-01-03': [11] });
    eq('P6 主事件 id 换成回包里的那条', t.calEventId, 9);
    eq('P7 静默：不弹任何 toast', w.ctx.toasts.length, 0);
  }

  /* 设备没有可写日历 → 不发桥调用（探测结果是运行时事实，不能假装有） */
  {
    const t = todo({ id: 'p8', remindAt: '2099-01-02 09:00', calEventId: 78 });
    const w = withBridge(t, 0);
    const okv = await w.ctx.planSysAutoSync('p8');
    eq('P8 没有可写日历 → 不发桥调用', [okv, w.calls.length], [false, 0]);
  }

  /* 已有一次写入在跑 → 直接放弃（防重入，不是节流） */
  {
    const t = todo({ id: 'p9', remindAt: '2099-01-02 09:00', calEventId: 79 });
    const w = withBridge(t);
    w.ctx.PLAN_CAL_BUSY = true;
    const okv = await w.ctx.planSysAutoSync('p9');
    eq('P9 正在写入 → 直接放弃，不排队', [okv, w.calls.length], [false, 0]);
    w.ctx.PLAN_CAL_BUSY = false;
  }

  /* 自动跟随失败（err|no_cal）→ 不弹 toast，也不把按钮打回未写入 */
  {
    const t = todo({ id: 'p10', remindAt: '2099-01-02 09:00', calEventId: 80 });
    const w = withBridge(t);
    w.ctx.__bottleBridge = {
      call: function () { return { then: function (onOk) { onOk({ line: 'err|no_cal' }); } }; },
    };
    await w.ctx.planSysAutoSync('p10');
    eq('P10 失败只静默（不弹 toast）', w.ctx.toasts.length, 0);
    eq('P11 失败不动 calEventId（旧事件可能还在）', t.calEventId, 80);
    eq('P12 失败后 busy 必须复位（否则后续写入全被丢掉）', w.ctx.PLAN_CAL_BUSY, false);
  }
});

/* ══ Q · 删计划时连带删例外日事件（只剩 calDayIds 也要删）══ */
group('Q planSysCalDelete 删例外日事件', async function () {
  function withReply(line, t) {
    const ctx = loadReady();
    const calls = [];
    ctx.__bottleBridge = {
      call: function (cmd, payload) {
        calls.push({ cmd: cmd, payload: payload });
        return { then: function (onOk) { onOk({ line: line }); } };
      },
    };
    ctx.appData.todos = [t];
    return { ctx: ctx, calls: calls };
  }

  /* 只剩 calDayIds 的那种状态（主事件被用户在系统日历里删了、`calEventId` 已清零）——
     `ui_todo.executeDelete` 的触发条件必须认它，否则计划删干净了、日历里还剩幽灵日程。 */
  {
    const t = todo({ id: 'q1', remindAt: '2099-01-02 09:00', calDayIds: { '2099-01-03': [41, 42] } });
    const w = withReply('ok|0', t);
    const okv = await w.ctx.planSysCalDelete(t);
    eq('Q1 只剩例外日事件 → 仍然发 cal.delete', [okv, w.calls.length], [true, 1]);
    eq('Q2 载荷是 eventId=0 + dayIds（原生允许主 id 缺省）',
      [w.calls[0].cmd, w.calls[0].payload.eventId, w.calls[0].payload.dayIds],
      ['cal.delete', 0, { '2099-01-03': [41, 42] }]);
    eq('Q3 删成功后两个字段一起清（calDayIds 是移除，不是留空对象）',
      [t.calEventId, t.calDayIds], [0, undefined]);
  }

  /* 主 id 与例外日 id 都在 → 一条命令删两批（原生按 eventId + dayIds 各删一次） */
  {
    const t = todo({
      id: 'q2', remindAt: '2099-01-02 09:00', calEventId: 51,
      calDayIds: { '2099-01-03': [43] },
    });
    const w = withReply('ok|0', t);
    const okv = await w.ctx.planSysCalDelete(t);
    eq('Q4 主 id + dayIds 一起送', [okv, w.calls[0].payload.eventId, w.calls[0].payload.dayIds],
      [true, 51, { '2099-01-03': [43] }]);
    eq('Q5 两个字段都清掉', [t.calEventId, t.calDayIds], [0, undefined]);
  }

  /* 什么都没记 → 不打桥（别为一个空账发命令） */
  {
    const t = todo({ id: 'q3', remindAt: '2099-01-02 09:00' });
    const w = withReply('ok|0', t);
    const okv = await w.ctx.planSysCalDelete(t);
    eq('Q6 一条账都没有 → 不打桥', [okv, w.calls.length], [false, 0]);
  }

  /* 删不掉 → **不销账**（下次还能再试；删计划本身照旧完成，账本各管各的） */
  {
    const t = todo({
      id: 'q4', remindAt: '2099-01-02 09:00', calEventId: 52,
      calDayIds: { '2099-01-03': [44] },
    });
    const w = withReply('err|no_cal', t);
    const okv = await w.ctx.planSysCalDelete(t);
    eq('Q7 删失败 → 返回 false 且账留着（下次重试还有 id 可用）',
      [okv, t.calEventId, t.calDayIds], [false, 52, { '2099-01-03': [44] }]);
  }
});

/* ────────────────────────── 跑 ────────────────────────── */

async function main() {
  const only = process.argv.filter(function (a) { return a.indexOf('--only=') === 0; })[0];
  const pattern = only ? only.slice('--only='.length) : '';
  let n = 0;
  for (const c of CASES) {
    if (pattern && c.name.indexOf(pattern) < 0) continue;
    n++;
    try {
      await c.fn();
    } catch (e) {
      fails.push(c.name);
      console.log('  ✗ ' + c.name + ' 抛异常：' + ((e && e.stack) || e));
    }
  }
  const total = pass + fails.length;
  console.log('');
  console.log('用例 ' + n + ' 条 · 断言 ' + total + ' · PASS ' + pass + ' · FAIL ' + fails.length);
  console.log(fails.length === 0
    ? n + '/' + n + ' cases pass · ' + total + '/' + total + ' assertions pass'
    : 'FAILED: ' + fails.join(', '));
  process.exit(fails.length ? 1 : 0);
}

if (process.argv.indexOf('--list') >= 0) {
  CASES.forEach(function (c) { console.log(c.name); });
} else {
  main();
}
