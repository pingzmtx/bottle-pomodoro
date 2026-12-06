/* C141 —— 改一个设置，不许把别的设置一起洗掉（saveSettings 合并写）

   用户反馈：「回顾只展示有番茄的那个设置为什么老是自己关掉呀」。
   根因不是那个开关本身，而是 saveSettings()（ui_view.js）曾经是**白名单式整体重建**：
   `appData.settings = { ...36 个键... }`。凡是没被列进这份字面量的键，都会在
   **任何一次**保存设置时（改深色、改字号、改 12/24 小时制…）被静默丢弃。
   被抹掉的键一共 16 个，`reviewPomodoroOnly` 只是其中最容易被用户看见的那个。
   其中 3 个不用 `appData.settings.xxx` 前缀访问，第一轮 grep 漏掉，本轮补上：
     · companion / companionTouched：engine_data.js 的 applyCompanionDefaultGuard(settings)
       读写 settings.companion / settings.companionTouched；enh571 里用户开陪伴会写
       companionTouched=true（防默认值守卫把用户选择压回去）。
     · sortPrefs：列表右上角总开关「眼睛」（hideDone）的偏好对象。
       ★ grep 实测：它不在 appData.settings，而在顶层 appData.sortPrefs（getSortPrefs()
         返回它；ui_todo.js:1796 那句「settings.sortPrefs」是旧注释口径，代码并不这么访问）。
         为了把「合并写保留任意已有键」这条口径也钉死，仍把它塞进 KEEP 逐键断言；
         它真实位置的独立守卫见下面 F 组。

   所以这条用例守的是「口径」而不是「某个开关」：
     A 16 个键设成非默认值 → saveSettings() → 一个都不许变
     B 正常写入依然有效（#setWork=30 → workDuration=30），且 A 的 16 个键还在
     C 真实触发路径（toggleDarkMode / toggleHour12）也不许洗键
     D 缺省语义没变：没有这个键时 isReviewPomodoroOnly() = false
       （defaultSettings 补了 reviewPomodoroOnly:false，但不能因为"有默认值"就把缺省读成 true）
     F 顶层 appData.sortPrefs（眼睛 hideDone 真实落脚点）也不许被 saveSettings 碰
     E 收尾：还原 settings、sortPrefs 与相关 DOM，别污染后续用例

   ★ 变异验证（不把变异代码留在用例里）：把 ui_view.js 的
     `appData.settings = Object.assign({}, appData.settings || {}, { … })`
     改回直接字面量赋值 `appData.settings = { … }`，本用例必须变红（实测红 9~12 条）。
     这就是本用例的价值所在 —— 守住「别有人顺手把它简化回白名单重建」。
*/
(function () {
  var R = [];
  function ok(name, cond, detail) {
    R.push([name, !!cond, detail === undefined ? '' : String(detail)]);
  }

  var setBak = appData.settings ? Object.assign({}, appData.settings) : null;
  var workEl = document.getElementById('setWork');
  var workBak = workEl ? workEl.value : null;
  var dmEl = document.getElementById('setDarkMode');
  var dmBak = dmEl ? dmEl.checked : null;
  var h12El = document.getElementById('setHour12');
  var h12Bak = h12El ? h12El.checked : null;
  var darkBodyBak = document.body.classList.contains('dark-mode');
  /* 顶层 sortPrefs 单独备份：它不在 settings 里，E 段整份还原 settings 时兜不住它 */
  var spBak = appData.sortPrefs ? JSON.parse(JSON.stringify(appData.sortPrefs)) : null;

  /* 这 16 个键都**不由设置页控件驱动**（回顾页 / 计划页 / 同步 / 备忘各自写入），
     所以它们必须靠合并写活下来。syncEnabled 特意用 false：若实现是"重建后回落默认值"，
     这里会变回 undefined/true，断言就能区分「保留用户值」和「恢复默认值」。 */
  var KEEP = {
    reviewPomodoroOnly: true,
    reviewMaxDays: 20,
    reviewQuotaBonus: 3,
    planCalDenied: true,
    planHabitDockOpen: true,
    syncEnabled: false,
    ghostEnabled: true,
    memoAutoDelete: true,
    memoClearLog: true,
    memoRetention: 30,
    progressStyle: 'ring',
    flowDuration: 45,
    tbGridFolded: true,
    /* ---- 以下 3 个不用 settings.xxx 前缀直读，第一轮 grep 漏网 ---- */
    /* 设成非默认对象（不是布尔）：既证明这个键没被删，也证明合并写保留的是同一份值，
       而不是"重建后落回某个默认布尔"。 */
    companion: { hideDone: true, foo: 'bar' },
    /* 「用户主动开过陪伴」的标记：丢了 → 默认值守卫会把 companion 压回 false */
    companionTouched: true,
    /* 眼睛总开关的偏好对象（真实位置在顶层 appData.sortPrefs，见 F 组；这里钉合并写口径） */
    sortPrefs: { todos: { by: 'manual', dir: 'desc', hideDone: true }, habits: { by: 'name', dir: 'asc' } }
  };
  var KEYS = Object.keys(KEEP);

  function seed() {
    if (!appData.settings) appData.settings = {};
    KEYS.forEach(function (k) { appData.settings[k] = KEEP[k]; });
    /* 造一个"已存在用户选择"的时长，避免 B 段拿默认值凑巧通过 */
    appData.settings.workDuration = 25;
  }
  /* 值相等判定：对象按 JSON 比（避免"重建时被浅拷贝成新对象"这种假绿），
     标量按严格相等；键被删（undefined）一定判不等。 */
  function same(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; }
  }
  /* 返回被改动过的键（空数组 = 全部原样保留） */
  function broken() {
    var bad = [];
    KEYS.forEach(function (k) {
      if (!same(appData.settings[k], KEEP[k])) bad.push(k + '=' + String(appData.settings[k]));
    });
    return bad;
  }
  function brokenText() { return broken().join(', '); }

  try {
    ok('A0 设置页控件在位（本用例依赖 saveSettings 读它们）',
      !!workEl && !!document.getElementById('setShortBreak') && !!document.getElementById('setLongForce'));

    /* ---- A 核心回归：16 个键在 saveSettings() 后一个都不许变 ---- */
    seed();
    saveSettings();
    ok('A1 16 个键全部原样保留（旧实现会整片清零）', broken().length === 0, brokenText());
    ok('A1b syncEnabled=false 仍是 false（证明是保留用户值，不是回落默认）',
      appData.settings.syncEnabled === false, appData.settings.syncEnabled);
    ok('A1c reviewPomodoroOnly 仍是 true', appData.settings.reviewPomodoroOnly === true,
      appData.settings.reviewPomodoroOnly);
    ok('A1d reviewMaxDays 仍是 20（顺带保住"每天回顾几天"）',
      appData.settings.reviewMaxDays === 20, appData.settings.reviewMaxDays);
    ok('A1e planCalDenied 仍是 true（日历权限被拒记忆没被洗）',
      appData.settings.planCalDenied === true, appData.settings.planCalDenied);
    /* 本轮补的 3 个：逐键点名，失败时一眼看出是哪个键被洗（aggregate 的 A1 之外的单点保险） */
    ok('A1f companion 仍是那个非默认对象（applyCompanionDefaultGuard 的口径没被洗）',
      same(appData.settings.companion, KEEP.companion), JSON.stringify(appData.settings.companion));
    ok('A1g companionTouched 仍是 true（用户开过陪伴的标记没丢）',
      appData.settings.companionTouched === true, appData.settings.companionTouched);
    ok('A1h sortPrefs（眼睛 hideDone 偏好）仍是原对象',
      same(appData.settings.sortPrefs, KEEP.sortPrefs), JSON.stringify(appData.settings.sortPrefs));

    /* ---- B 正常写入没被破坏 ---- */
    seed();
    workEl.value = '30';
    saveSettings();
    ok('B1 改时长照常写回（workDuration=30）', appData.settings.workDuration === 30,
      appData.settings.workDuration);
    ok('B2 手动改时长仍打上 workDurationTouched', appData.settings.workDurationTouched === true,
      appData.settings.workDurationTouched);
    ok('B3 同一次保存里，16 个键仍原样保留', broken().length === 0, brokenText());
    ok('B4 难度档仍跟时长联动（30 → medium）', appData.settings.difficulty === 'medium',
      appData.settings.difficulty);

    /* ---- C 真实触发路径：用户在设置页随手改别的开关 ---- */
    seed();
    if (dmEl) dmEl.checked = true;
    toggleDarkMode(true);
    ok('C1 toggleDarkMode(true) 之后 reviewPomodoroOnly 仍为 true',
      appData.settings.reviewPomodoroOnly === true, appData.settings.reviewPomodoroOnly);
    ok('C2 toggleDarkMode 这条路径没洗掉任何键', broken().length === 0, brokenText());

    seed();
    /* 12/24 小时制：saveSettings 仍从 #setHour12 读值（口径没变），
       所以先把控件摆到目标档，再看"顺手带走的 16 个键"有没有丢。 */
    if (h12El) h12El.checked = false;
    toggleHour12(h12El || { checked: false });
    ok('C3 toggleHour12 之后 16 个键仍在（hour12 自己的写入照常）',
      broken().length === 0 && appData.settings.hour12 === false,
      brokenText() + ' hour12=' + String(appData.settings.hour12));

    /* ---- F 顶层 appData.sortPrefs（眼睛总开关 hideDone 的真实落脚点）----
       grep 确认：saveSettings 只重建 appData.settings，碰不到顶层 sortPrefs；
       这里仍钉一条 —— 将来若有人把它的初始化/重建塞进 saveSettings，必须变红。 */
    appData.sortPrefs = JSON.parse(JSON.stringify({
      todos: { by: 'manual', dir: 'desc', hideDone: true },
      habits: { by: 'name', dir: 'asc' }
    }));
    var _spWant = JSON.stringify(appData.sortPrefs);
    saveSettings();
    ok('F1 顶层 appData.sortPrefs 在 saveSettings() 后原样保留（眼睛偏好没被碰）',
      JSON.stringify(appData.sortPrefs) === _spWant, JSON.stringify(appData.sortPrefs));

    /* ---- D 缺省语义：没这个键 = false，不能被 defaultSettings 带成 true ---- */
    delete appData.settings.reviewPomodoroOnly;
    ok('D1 删掉该键后 isReviewPomodoroOnly() 返回 false（读的是用户值，不是默认值）',
      isReviewPomodoroOnly() === false, isReviewPomodoroOnly());
    ok('D2 defaultSettings 里显式有该键且为 false（导出/兜底语义明确）',
      typeof defaultSettings === 'object' && defaultSettings !== null &&
      defaultSettings.reviewPomodoroOnly === false,
      typeof defaultSettings === 'object' && defaultSettings !== null
        ? String(defaultSettings.reviewPomodoroOnly) : 'defaultSettings 不可见');
    /* 反向：显式置 false 也是 false，别把 false 和 undefined 混为一谈 */
    appData.settings.reviewPomodoroOnly = false;
    ok('D3 显式 false 也读 false', isReviewPomodoroOnly() === false, isReviewPomodoroOnly());
    appData.settings.reviewPomodoroOnly = true;
    ok('D4 显式 true 读 true', isReviewPomodoroOnly() === true, isReviewPomodoroOnly());
  } catch (e) {
    R.push(['✗ 用例抛异常：' + String((e && e.stack) || e), false]);
  } finally {
    /* ---- E 还原：settings 整份、顶层 sortPrefs、设置页控件、body 的深色 class ---- */
    try { if (setBak) appData.settings = setBak; } catch (e1) { /* 收尾失败不掩盖断言 */ }
    try { if (spBak) appData.sortPrefs = spBak; } catch (e1b) { }
    try { if (workEl && workBak !== null) workEl.value = workBak; } catch (e2) { }
    try { if (dmEl) dmEl.checked = dmBak === true; } catch (e3) { }
    try { if (h12El) h12El.checked = h12Bak === true; } catch (e4) { }
    try {
      if (darkBodyBak) document.body.classList.add('dark-mode');
      else document.body.classList.remove('dark-mode');
    } catch (e5) { }
    try { if (typeof saveData === 'function') saveData(); } catch (e6) { }
    try { if (typeof setHour12 === 'function') setHour12(setBak ? setBak.hour12 !== false : true); } catch (e7) { }
  }
  return JSON.stringify(R);
})();
