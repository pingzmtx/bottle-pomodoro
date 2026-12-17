// @layer: L1
/* ===== 模块: ui_goal_io.js | 职责: 训练计划的 AI 提示词 / 粘贴导入（三落点）/ 导出 | 分组: ui =====
 * 为什么单独一个文件：导入导出是「外部文本 ↔ appData」的边界层，校验全在
 * goal_phases.js 的 lifePhaseDocValidate（纯函数，Node 可测），这里只做壳：
 * 贴进来 → 校验摘要 → 选落点 → 落库 + 撤销。可整块 revert 而不影响阶段功能。
 * 函数索引（TOC）：lifePhaseDocSampleText/lifePhaseIoPromptText/lifePhaseIoCopy/openLifePhaseIo/closeLifePhaseIo/lifePhaseIoText/lifePhaseIoAll/lifePhaseIoSample/lifePhaseIoPick/renderLifePhaseIo/lifePhaseIoFillPrompt/lifePhaseIoCheck（+3 更多）
 * ============================================================ */
let _phIo = null;   /* { goalId, text, res, showAll, dest, phaseId, mode } */

const LIFE_TRAIN_SAMPLE_JSON = `{
  "format": "bottle-training",
  "version": 2,
  "goal": {
    "title": "从快走到连续慢跑 30 分钟",
    "why": "想不喘地跑完 30 分钟，把运动变成固定习惯",
    "horizon": "month",
    "progressSource": "plan",
    "milestones": [
      {
        "text": "连续慢跑 30 分钟不中断"
      }
    ]
  },
  "phases": [
    {
      "name": "阶段 1 · 适应期（2 周 · 每周休周六日）",
      "mode": "sequence",
      "restWeekdays": [
        6,
        7
      ],
      "graceDays": 2,
      "totalDays": 10,
      "days": [
        {
          "day": 1,
          "title": "先测一下底：快走 20 分钟",
          "tasks": [
            {
              "type": "text",
              "title": "为什么从快走开始",
              "text": "先让小腿、脚踝和心肺适应连续运动 20 分钟，再加快速度。\\n\\n今天只做一件事：用能说完整句子、但比平时走路稍快的速度走 20 分钟。膝盖或脚踝疼就放慢或停下。",
              "required": true
            },
            {
              "type": "focus",
              "title": "快走 20 分钟",
              "minutes": 20,
              "required": true
            },
            {
              "type": "write",
              "title": "记一下起点",
              "prompt": "走完后呼吸怎么样？有没有哪里不舒服？",
              "required": true
            }
          ]
        },
        {
          "day": 2,
          "title": "走跑交替 4 组",
          "tasks": [
            {
              "type": "focus",
              "title": "走 3 分钟 + 慢跑 1 分钟 × 4 组",
              "minutes": 20,
              "required": true
            },
            {
              "type": "write",
              "title": "记感受",
              "prompt": "慢跑那 1 分钟里，最想放弃的是第几组？",
              "required": true
            }
          ]
        },
        {
          "day": 3,
          "title": "走跑交替 5 组",
          "tasks": [
            {
              "type": "focus",
              "title": "走 2 分钟 + 慢跑 1 分钟 × 5 组",
              "minutes": 20,
              "required": true
            },
            {
              "type": "write",
              "title": "对比昨天",
              "prompt": "今天和昨天比，跑步段轻松一点了吗？",
              "required": true
            }
          ]
        },
        {
          "day": 4,
          "title": "轻松慢跑 15 分钟",
          "tasks": [
            {
              "type": "focus",
              "title": "连续慢跑 15 分钟（跑不动就走 1 分钟）",
              "minutes": 15,
              "required": true
            },
            {
              "type": "write",
              "title": "记连续时长",
              "prompt": "今天连续跑了多久没停？",
              "required": true
            }
          ]
        },
        {
          "day": 5,
          "title": "本周最长：慢跑 18 分钟",
          "tasks": [
            {
              "type": "focus",
              "title": "慢跑 18 分钟（配速以能说话为准）",
              "minutes": 18,
              "required": true
            },
            {
              "type": "write",
              "title": "周小结",
              "prompt": "这一周哪一天最轻松？为什么？",
              "required": true
            }
          ]
        },
        {
          "day": 6,
          "title": "慢跑 20 分钟",
          "tasks": [
            {
              "type": "focus",
              "title": "慢跑 20 分钟",
              "minutes": 20,
              "required": true
            },
            {
              "type": "write",
              "title": "记配速",
              "prompt": "把速度降一点后，能跑得更久吗？",
              "required": true
            }
          ]
        },
        {
          "day": 7,
          "title": "慢跑 22 分钟",
          "tasks": [
            {
              "type": "focus",
              "title": "慢跑 22 分钟",
              "minutes": 22,
              "required": true
            },
            {
              "type": "write",
              "title": "记状态",
              "prompt": "今天配速和呼吸哪一项更稳？",
              "required": true
            }
          ]
        },
        {
          "day": 8,
          "title": "主动恢复：快走 25 分钟",
          "tasks": [
            {
              "type": "focus",
              "title": "快走 25 分钟（不追求速度）",
              "minutes": 25,
              "required": true
            },
            {
              "type": "write",
              "title": "记恢复",
              "prompt": "恢复日走完，腿是更松还是更紧？",
              "required": true
            }
          ]
        },
        {
          "day": 9,
          "title": "慢跑 25 分钟",
          "tasks": [
            {
              "type": "focus",
              "title": "慢跑 25 分钟",
              "minutes": 25,
              "required": true
            },
            {
              "type": "write",
              "title": "记变化",
              "prompt": "跑完 25 分钟，和 15 分钟时感觉差在哪？",
              "required": true
            }
          ]
        },
        {
          "day": 10,
          "title": "阶段小测：慢跑 28 分钟",
          "tasks": [
            {
              "type": "focus",
              "title": "慢跑 28 分钟",
              "minutes": 28,
              "required": true
            },
            {
              "type": "write",
              "title": "定下一阶段",
              "prompt": "连续跑完 28 分钟，下一阶段想把时间加到多少？",
              "required": true
            }
          ]
        }
      ]
    }
  ]
}`;

function lifePhaseDocSampleText() { return LIFE_TRAIN_SAMPLE_JSON; }

/* 给 AI 的提示词：先说清「先问再做」，再给字段表和一份完整示例。
   只说字段名 AI 会硬编：它不知道每天练多久、哪几天休、阶段多长，也不会反问。 */
function lifePhaseIoPromptText(goalTitle) {
  return '请帮我把训练需求整理成「番茄专注」App 能导入的训练计划 JSON（格式 bottle-training v2）。\n\n'
    + '【先问清楚，再输出】\n'
    + '动手前先检查这几项：练什么 / 想达到什么；能坚持几周；每周哪几天休息（默认周六日）；每天能花多少分钟；有没有指定的动作、课程或资料；目标名想叫什么。\n'
    + '只要有一项没说，就先只问我 1–3 个最关键的问题，等我回答后再输出 JSON。不要自己编动作、时长、链接或书名。\n'
    + '如果我说「直接给一版」，再按保守方案输出，并在 JSON 前一行说明你假设了什么（例如每周休周六日、每天 20 分钟）。\n\n'
    + '【输出纪律】\n'
    + '1) 只输出一个 ```json 代码块，前后不要解释；\n'
    + '2) 只用我给的原文和常识，不编造网址、课程、书；\n'
    + '3) 内容要循序渐进：从第 1 天到第 N 天时长或难度逐步增加，不要每天复制同一天；\n'
    + '4) 每周留休息日（restWeekdays），不要把 7 天排满；\n'
    + '5) 休息日不写 days 条目：totalDays 和 days 的条数只算训练日。\n\n'
    + '【字段说明】\n'
    + '顶层：format = "bottle-training"，version = 2；goal 写目标；phases 数组装阶段（换内容/换强度就再写一个阶段，最多 20 个）。\n'
    + 'goal：title 目标名；why 为什么；horizon 只能是 "month" / "year" / "someday"；progressSource 固定 "plan"；milestones 里程碑文字数组（可空）。\n'
    + '每个 phase：\n'
    + '  name 阶段名（写清练什么+强度，如「阶段 1 · 适应期」）；\n'
    + '  mode 固定 "sequence"（按天推进）；\n'
    + '  restWeekdays 每周休息日，1=周一 … 7=周日，如 [6,7]；空数组 = 每天都练；\n'
    + '  graceDays 漏卡宽限天数（0–30，给 1–3 天即可）；\n'
    + '  totalDays = days 的条数（只算训练日，不含休息日，1–365）；\n'
    + '  days：[{ day: 1..N 连续编号, title: "这一天练什么", tasks: [...] }]。\n'
    + 'tasks 四种类型（每天 1–3 个，必做写 required: true）：\n'
    + '  text 阅读：{ "type":"text", "title":"标题", "text":"正文要点（≤4000 字，只写关键点）", "required":true }\n'
    + '  focus 专注：{ "type":"focus", "title":"练什么", "minutes":20, "required":true }  // 分钟数是 1–180 的整数\n'
    + '  write 书写：{ "type":"write", "title":"标题", "prompt":"一个具体的问题", "required":true }\n'
    + '  link 链接：{ "type":"link", "title":"标题", "url":"https://…", "required":false }  // 只在有真实链接时用\n'
    + (goalTitle ? ('目标名固定用：' + goalTitle + '\n') : '')
    + '\n【完整示例（照这个结构写；这是一个 2 周、每周休周六日的跑步入门计划）】\n```json\n'
    + LIFE_TRAIN_SAMPLE_JSON + '\n```';
}
/* 复制失败时不弹 alert：把文本选中，用户长按复制（手机上比"请手动复制"这句话有用） */
function lifePhaseIoCopy(text, hint) {
  const raw = String(text == null ? '' : text);
  const pick = function () {
    /* 剪贴板不可用（老 WebView / 非安全上下文）：把文本放进同一个文本框并选中，
       用户长按复制 —— 比弹一句「请手动复制」有用 */
    const ta = document.getElementById('lgIoText');
    if (ta) {
      try {
        ta.value = raw;
        if (_phIo) _phIo.text = raw;
        ta.focus(); ta.select();
      } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_io:select'); }
    }
    showToast(hint || '已经选中，长按复制');
  };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(raw).then(function () { showToast('已复制'); }, pick);
      return;
    }
  } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_io:clip'); }
  pick();
}
function openLifePhaseIo(goalId, mode) {
  _phIo = { goalId: goalId || '', text: '', res: null, showAll: false, dest: 'new', phaseId: '', mode: String(mode || 'import') };
  if (goalId) {
    const list = (typeof lifePhaseOfGoal === 'function') ? lifePhaseOfGoal(goalId) : [];
    if (list.length) { _phIo.dest = 'phase'; _phIo.phaseId = String(list[list.length - 1].id); }
  }
  renderLifePhaseIo();
  showModal('lifePhaseIoModal');
}
function closeLifePhaseIo() {
  closeModal('lifePhaseIoModal');
  _phIo = null;
  const b = document.getElementById('lifePhaseIoBody');
  if (b) b.innerHTML = '';
  const f = document.getElementById('lifePhaseIoFoot');
  if (f) f.innerHTML = '';
}
function lifePhaseIoText(val) { if (!_phIo) return; _phIo.text = String(val == null ? '' : val); }
function lifePhaseIoAll() { if (!_phIo) return; _phIo.showAll = !_phIo.showAll; renderLifePhaseIo(); }
function lifePhaseIoSample() {
  if (!_phIo) return;
  _phIo.text = lifePhaseDocSampleText();
  _phIo.res = null;
  renderLifePhaseIo();
}
function lifePhaseIoPick(kind, val) {
  if (!_phIo) return;
  if (kind === 'dest') { _phIo.dest = String(val || 'new'); renderLifePhaseIo(); return; }
  if (kind === 'phase') { _phIo.phaseId = String(val || ''); renderLifePhaseIo(); }
}
function renderLifePhaseIo() {
  const box = document.getElementById('lifePhaseIoBody');
  if (!box || !_phIo) return;
  const foot = document.getElementById('lifePhaseIoFoot');
  const titleEl = document.getElementById('lifePhaseIoTitle');
  const boxEl = document.getElementById('lifePhaseIoBox');
  const keepScroll = boxEl ? boxEl.scrollTop : 0;
  const u = _phIo;
  const g = u.goalId ? lifeGoalById(u.goalId) : null;
  if (titleEl) titleEl.textContent = '训练计划导入导出';

  let h = '<div class="lg-form">';
  h += '<div class="lg-row"><span class="lg-row-k">给 AI 的提示词</span>'
    + '<button class="lg-mini" data-act="lifePhaseIoFillPrompt">取提示词</button></div>';
  h += '<div class="lg-help">复制提示词 → 发给 AI → 把它给的 json 整段贴到下面的框里。</div>';
  h += '<div class="lg-row lg-row--block"><span class="lg-row-k">粘贴 JSON</span>'
    + '<textarea class="lg-row-in lg-row-in--area" id="lgIoText" rows="6" placeholder="点「填入示例」看完整格式，或粘贴 AI 给的 JSON"'
    + ' data-input="lifePhaseIoText" data-input-args=\'["@value"]\'>' + escapeHtml(u.text || '') + '</textarea>'
    + '<div class="lg-help">格式 bottle-training v2（goal + phases + 每天 tasks）。'
    + '<button class="lg-linkbtn" data-act="lifePhaseIoSample">填入示例</button></div></div>';
  h += '<div class="lg-row"><span class="lg-row-k">校验</span>'
    + '<button class="lg-mini" data-act="lifePhaseIoCheck">校验这份内容</button></div>';
  h += '</div>';

  if (u.res) {
    if (u.res.ok) {
      const s = u.res.summary || {};
      h += '<div class="lg-io-ok">可以导入：' + (Number(s.phaseCount) || 0) + ' 个阶段 · '
        + (Number(s.dayCount) || 0) + ' 天 · ' + (Number(s.taskCount) || 0) + ' 个任务'
        + (s.mode === 'weekly' ? ' · 按周循环' : (s.mode === 'mixed' ? ' · 混合' : ' · 按天')) + '</div>';
      const wn = (u.res.warnings || []).length;
      if (wn) h += '<div class="lg-help">有 ' + wn + ' 处小修正（不影响导入）。</div>';
      h += '<div class="lg-form">';
      h += '<div class="lg-row"><span class="lg-row-k">放到哪</span>'
        + '<div class="lg-seg-group">'
        + '<button class="lg-seg-item' + (u.dest === 'new' ? ' on' : '') + '" data-act="lifePhaseIoPick" data-args=\'["dest","new"]\'>新目标</button>'
        + (g ? '<button class="lg-seg-item' + (u.dest === 'phase' ? ' on' : '') + '" data-act="lifePhaseIoPick" data-args=\'["dest","phase"]\'>「' + escapeHtml(String(g.title || '').slice(0, 8)) + '」的新阶段</button>' : '')
        + (g ? '<button class="lg-seg-item' + (u.dest === 'replace' ? ' on' : '') + '" data-act="lifePhaseIoPick" data-args=\'["dest","replace"]\'>替换某阶段内容</button>' : '')
        + '</div></div>';
      if (g && (u.dest === 'phase' || u.dest === 'replace')) {
        const list = (typeof lifePhaseOfGoal === 'function') ? lifePhaseOfGoal(g.id) : [];
        if (list.length) {
          h += '<div class="lg-row"><span class="lg-row-k">哪个阶段</span><div class="lg-dt-acts">';
          list.forEach(function (p) {
            const on = String(u.phaseId) === String(p.id);
            h += '<button class="lg-btn' + (on ? ' primary' : '') + '" data-act="lifePhaseIoPick" data-args=\''
              + JSON.stringify(['phase', p.id]) + '\'>' + escapeHtml(lifePhaseTitle(p)) + '</button>';
          });
          h += '</div></div>';
        } else {
          h += '<div class="lg-help">这个目标还没有阶段，先选「新目标」或给它开一个阶段。</div>';
        }
      }
      h += '</div>';
    } else {
      const errs = u.res.errors || [];
      h += '<div class="lg-io-bad">还不能导入（共 ' + (Number(u.res.errorTotal) || errs.length) + ' 处）：</div>';
      errs.forEach(function (e) {
        h += '<div class="lg-io-err"><span class="lg-io-p">' + escapeHtml(e.path || '整份') + '</span> '
          + escapeHtml(e.message || '') + (e.hint ? (' <span class="lg-io-h">' + escapeHtml(e.hint) + '</span>') : '') + '</div>';
      });
      if (u.res.truncated) {
        const more = (Number(u.res.errorTotal) || 0) - errs.length;
        h += '<div class="lg-help">另有 ' + Math.max(0, more) + ' 条没列出来。'
          + '<button class="lg-linkbtn" data-act="lifePhaseIoAll">' + (u.showAll ? '收起来' : '展开全部') + '</button></div>';
        if (u.showAll) {
          (u.res.allErrors || []).slice(errs.length).forEach(function (e) {
            h += '<div class="lg-io-err"><span class="lg-io-p">' + escapeHtml(e.path || '整份') + '</span> '
              + escapeHtml(e.message || '') + '</div>';
          });
        }
      }
      h += '<div class="lg-help">这份错误清单可以直接粘回给 AI 让它改。</div>';
    }
  }

  h += '<div class="lg-form lg-form--foot"><div class="lg-row"><span class="lg-row-k">导出</span>'
    + '<div class="lg-dt-acts">'
    + (g ? '<button class="lg-mini" data-act="lifePhaseIoExport" data-args=\'' + JSON.stringify(['goal', g.id]) + '\'>导出目标（v2）</button>' : '')
    + (g ? '<button class="lg-mini" data-act="lifePhaseIoExport" data-args=\'' + JSON.stringify(['phase', g.id]) + '\'>导出当前阶段</button>' : '')
    + '</div></div>'
    + '<div class="lg-help">导出的 JSON 既能自己留底，也能贴给 AI 让它接着补下一阶段。</div></div>';

  box.innerHTML = h;
  if (foot) {
    let f = '<button class="lg-btn" data-act="closeLifePhaseIo">关闭</button>';
    if (u.res && u.res.ok) f += '<button class="lg-btn primary" data-act="lifePhaseIoSubmit">导入</button>';
    foot.innerHTML = f;
  }
  if (boxEl && keepScroll) boxEl.scrollTop = keepScroll;
}
function lifePhaseIoFillPrompt() {
  if (!_phIo) return;
  const g = _phIo.goalId ? lifeGoalById(_phIo.goalId) : null;
  lifePhaseIoCopy(lifePhaseIoPromptText(g ? String(g.title || '') : ''), '提示词已选中，长按复制');
}
function lifePhaseIoCheck() {
  if (!_phIo) return;
  const ta = document.getElementById('lgIoText');
  if (ta) _phIo.text = String(ta.value || '');
  const res = (typeof lifePhaseDocValidate === 'function') ? lifePhaseDocValidate(String(_phIo.text || '')) : null;
  _phIo.res = res || { ok: false, errors: [{ path: '', message: '校验器不可用' }], allErrors: [], errorTotal: 1, truncated: false };
  _phIo.showAll = false;
  renderLifePhaseIo();
}
/* 导入落点：新目标 / 该目标的新阶段 / 替换某阶段内容（都带撤销） */
function lifePhaseIoSubmit() {
  if (!_phIo || !_phIo.res || !_phIo.res.ok) return;
  const u = _phIo;
  const norm = u.res.normalized || {};
  const phases = norm.phases || [];
  if (!phases.length) { showToast('这份内容里没有阶段'); return; }
  const today = getTodayStr();
  if (u.dest === 'new') {
    const gn = norm.goal || {};
    const areas = appData.lifeAreas || [];
    const areaId = (gn.areaId && areas.some(function (a) { return a && a.id === gn.areaId; })) ? gn.areaId : ((areas[0] && areas[0].id) || 'area_health');
    const goal = {
      id: newUid('lgi'), uid: newUid('lg'), createdAt: new Date().toISOString(), updatedAt: Date.now(),
      title: String(gn.title || '训练目标').slice(0, 60), why: String(gn.why || ''), areaId: areaId,
      horizon: gn.horizon || 'year', status: 'active', startDate: today,
      targetDate: (gn.horizon === 'someday') ? (gn.targetDate || null) : (gn.targetDate || (today.slice(0, 4) + '-12-31')),
      progressSource: gn.progressSource || 'plan', milestones: gn.milestones || [],
      measure: gn.measure || { items: [] }, habitId: null, habitTarget: null, manualPct: 0, parentId: null, checkpoints: []
    };
    lifeGoalsOf().push(goal);
    if (!Array.isArray(appData.lifeGoalOrder)) appData.lifeGoalOrder = [];
    appData.lifeGoalOrder.push(goal.uid);
    if (!Array.isArray(appData.lifePhases)) appData.lifePhases = [];
    const made = [];
    phases.forEach(function (np, i) {
      const p = {
        id: 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + i,
        uid: newUid('ph'), goalId: goal.id, no: i + 1, name: np.name || ('阶段 ' + (i + 1)),
        mode: np.mode === 'weekly' ? 'weekly' : 'sequence', totalDays: Number(np.totalDays) || (np.days || []).length || 1,
        graceDays: Math.max(0, Number(np.graceDays) || 0), weekdays: np.weekdays || [],
        restWeekdays: (np.mode === 'weekly') ? [] : (np.restWeekdays || []).slice(),
        days: JSON.parse(JSON.stringify(np.days || [])), status: (i === 0) ? 'active' : 'draft',
        closedReason: null, startDate: (i === 0) ? today : null, endedAt: null,
        lastSettledDate: (i === 0) ? addDaysStr(today, -1) : null, log: {},
        createdAt: Date.now(), updatedAt: Date.now()
      };
      appData.lifePhases.push(p);
      touchRecord(p);
      made.push(p);
    });
    touchRecord(goal);
    saveData();
    closeLifePhaseIo();
    if (typeof lifePhaseRefresh === 'function') lifePhaseRefresh();
    if (typeof openLifeGoalDetail === 'function') openLifeGoalDetail(goal.id);
    if (typeof lifePhaseArmUndo === 'function') {
      lifePhaseArmUndo({ kind: 'goalNew', goalId: goal.id, goalUid: goal.uid }, '已导入为新目标');
    }
    showToast('已导入为新目标（' + made.length + ' 个阶段）');
    return;
  }
  const g = lifeGoalById(u.goalId);
  if (!g) return;
  if (u.dest === 'phase') {
    const np = phases[0];
    const res = (typeof lifePhaseNextPlan === 'function') ? lifePhaseNextPlan(g, lifePhaseOfGoal(g.id), {
      source: 'import', days: np.days, weekdays: np.weekdays || [], restWeekdays: np.restWeekdays || [], mode: np.mode,
      name: np.name || ('阶段 ' + lifePhaseNoOf(lifePhaseOfGoal(g.id))), graceDays: np.graceDays || 0,
      totalDays: np.totalDays, today: today
    }) : null;
    if (!res || !res.phase) return;
    const ph = res.phase;
    ph.id = 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    ph.uid = newUid('ph');
    ph.createdAt = Date.now(); ph.updatedAt = Date.now();
    let oldBackup = null;
    const old = (res.patchOld && res.patchOld.id) ? lifePhaseById(res.patchOld.id) : null;
    if (old) {
      oldBackup = { id: old.id, status: old.status, closedReason: old.closedReason, endedAt: old.endedAt };
      old.status = res.patchOld.status; old.closedReason = res.patchOld.closedReason; old.endedAt = res.patchOld.endedAt;
      touchRecord(old);
    }
    appData.lifePhases.push(ph);
    touchRecord(ph);
    saveData();
    closeLifePhaseIo();
    if (typeof lifePhaseRefresh === 'function') lifePhaseRefresh();
    if (typeof lifePhaseArmUndo === 'function') {
      lifePhaseArmUndo({ kind: 'next', newId: ph.id, old: oldBackup }, '已导入为新阶段「' + lifePhaseTitle(ph) + '」');
    }
    return;
  }
  /* 替换某个阶段的内容：只换内容（days / 模式 / 天数 / 星期 / 宽限），不动 status 与 log 以外的字段 */
  const p = lifePhaseById(u.phaseId);
  if (!p) { showToast('先选一个阶段'); return; }
  const np = phases[0];
  const snap = {
    days: JSON.parse(JSON.stringify(p.days || [])), mode: p.mode, totalDays: p.totalDays,
    weekdays: (p.weekdays || []).slice(), restWeekdays: (p.restWeekdays || []).slice(),
    graceDays: p.graceDays, name: p.name
  };
  p.days = JSON.parse(JSON.stringify(np.days || []));
  p.totalDays = Number(np.totalDays) || p.days.length || 1;
  p.mode = np.mode === 'weekly' ? 'weekly' : 'sequence';
  p.weekdays = p.mode === 'weekly' ? (np.weekdays || []).slice() : [];
  p.restWeekdays = p.mode === 'weekly' ? [] : (np.restWeekdays || []).slice();
  p.graceDays = p.mode === 'weekly' ? 0 : Math.max(0, Number(np.graceDays) || 0);
  touchRecord(p);
  saveData();
  closeLifePhaseIo();
  if (typeof lifePhaseRefresh === 'function') lifePhaseRefresh();
  if (typeof lifePhaseArmUndo === 'function') {
    lifePhaseArmUndo({ kind: 'end', id: p.id, prev: { status: p.status, closedReason: p.closedReason, endedAt: p.endedAt } }, '已替换「' + lifePhaseTitle(p) + '」的内容');
  }
}
/* 导出：v2 文档（目标 + 全部阶段）或单阶段（v1 形态，能被自己再导回来） */
function lifePhaseIoMakeDoc(goalId, onlyPhaseId) {
  const g = lifeGoalById(goalId);
  if (!g) return null;
  const list = (typeof lifePhaseOfGoal === 'function') ? lifePhaseOfGoal(goalId) : [];
  const pick = onlyPhaseId ? list.filter(function (p) { return p && idEq(p.id, onlyPhaseId); }) : list;
  const slim = function (p) {
    return {
      name: String(p.name || ''), mode: p.mode === 'weekly' ? 'weekly' : 'sequence',
      totalDays: Number(p.totalDays) || 0, graceDays: Number(p.graceDays) || 0,
      weekdays: (p.weekdays || []).slice(), restWeekdays: (p.restWeekdays || []).slice(),
      days: (p.days || []).map(function (d, i) {
        return {
          day: i + 1, title: String((d && d.title) || ''),
          tasks: ((d && d.tasks) || []).map(function (t) {
            return {
              id: t.id, type: t.type, title: String(t.title || ''), text: String(t.text || ''),
              minutes: Number(t.minutes) || 0, url: String(t.url || ''), required: t.required !== false
            };
          })
        };
      })
    };
  };
  if (onlyPhaseId) {
    const one = pick[0];
    if (!one) return null;
    const doc = { format: 'bottle-training', version: 1, title: String(g.title || ''), why: String(g.why || ''),
      kind: one.mode === 'weekly' ? 'weekly' : 'sequence', totalDays: Number(one.totalDays) || 0,
      graceDays: Number(one.graceDays) || 0, restWeekdays: (one.restWeekdays || []).slice(), days: slim(one).days };
    if (one.mode === 'weekly') doc.schedule = { weekdays: (one.weekdays || []).slice() };
    return doc;
  }
  return {
    format: 'bottle-training', version: 2,
    goal: { title: String(g.title || ''), why: String(g.why || ''), areaId: g.areaId || '',
      horizon: g.horizon || 'year', progressSource: g.progressSource || 'plan',
      targetDate: String(g.targetDate || '').slice(0, 10), milestones: [] },
    phases: pick.map(slim)
  };
}
function lifePhaseIoExport(kind, goalId) {
  if (!_phIo) return;
  const k = String(kind || 'goal');
  let doc = null;
  if (k === 'phase') {
    const p = lifePhaseById(_phIo.phaseId) || ((typeof lifePhaseOfGoal === 'function' && lifePhaseOfGoal(goalId) || []).slice(-1)[0] || null);
    if (!p) { showToast('这个目标还没有阶段'); return; }
    doc = lifePhaseIoMakeDoc(goalId, p.id);
  } else {
    doc = lifePhaseIoMakeDoc(goalId, null);
  }
  if (!doc) { showToast('没有可导出的内容'); return; }
  _phIo.text = JSON.stringify(doc, null, 2);
  renderLifePhaseIo();
  const ta = document.getElementById('lgIoText');
  if (ta && ta.select) { try { ta.select(); } catch (e) { if (window.__silent) window.__silent(e, 'ui_goal_io:select2'); } }
  showToast('已导出，长按复制');
}
