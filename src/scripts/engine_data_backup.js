/*
 * 函数索引（TOC）：_backupNewMergeCtx/_backupMergeShard/_backupFinishMerge/_backupMarkExported/updateBackupReminder/updateAutoBackupInfo/restoreAutoBackup/clearAllData/confirmClearAllData/_wipeAllDataConfirmed/sanitizeTreeData/runDataHealthCheck（+18 更多）
 */
// @layer: L1
/* ============================================================
 * engine_data_backup.js · 由 engine_data.js 第 2239–2907 行连续段拆出（纯移动，不改逻辑）
 * 职责：分片合并 / 自动备份与提醒 / 清空数据 / 数据体检 / 难度配置 / 导入剧本存取
 * ============================================================ */
/* ===== 备份合并（导入）：与多端同步同一套合并器 =====
 * 为什么不再是「覆盖」：用户的数据可能积累十几年、几十万条。一次「导入旧备份」= 整包覆盖
 * = 备份之后新增的一切全没了 —— 而这恰恰是用户最不敢点的按钮。合并语义与 sync.js 的
 * applyRemoteBatch 逐条对齐：墓碑优先 → 记录级 LWW（updatedAt 新者胜）→ 缺 uid 丢弃，
 * 因此「同一份备份导两次」第二次必然是 新增 0 / 更新 0（幂等）。
 * 写 appData 的职责留在数据层（本文件）；backup_zip.js 只负责 ZIP/分片格式与 I/O。 */
/* 13 个数组集合 + 各自的 uid 前缀（前缀必须与 _kindOfUid / 同步池的键一致） */
const BACKUP_MERGE_LISTS = [
  ['records', 'rec'], ['todos', 'todo'], ['habits', 'habit'], ['memos', 'memo'],
  ['countdowns', 'cd'], ['lifeGoals', 'lg'], ['lifePhases', 'ph'], ['reviews', 'rv'], ['weekFocus', 'wf'],
  ['lifeAreas', 'area'], ['habitCats', 'hcat'], ['selfRewards', 'reward'], ['wishes', 'wish']
];
/* 不参与「其余顶层字段」整块覆盖的键：
   · 上面 12 个集合 + 日记/必做/打卡/墓碑：走合并器，整块覆盖会丢本地新增；
   · syncPeers / outbox / __migration：本机设备状态，备份里那份不代表本机现状；
   · version / export* / audit / __shard：导出元信息，不是业务数据。 */
const BACKUP_MERGE_SKIP = {
  records: 1, todos: 1, habits: 1, memos: 1, countdowns: 1, lifeGoals: 1, lifePhases: 1, reviews: 1,
  weekFocus: 1, lifeAreas: 1, habitCats: 1, selfRewards: 1, wishes: 1,
  tombstones: 1, diaries: 1, mustDos: 1, mustDosAt: 1, habitLogs: 1, habitSkips: 1,
  syncPeers: 1, outbox: 1, __migration: 1,
  version: 1, dataVersion: 1, exportSchema: 1, exportDate: 1, exportTime: 1, audit: 1, __shard: 1
};
/* 导入上下文：租期 / 抽奖次数的「导入前快照」必须在合并之前拍下来 ——
   合并后 appData 已经是备份里的值，再比较就等于自己比自己（保护失效）。 */
function _backupNewMergeCtx() {
  return {
    keepLease: {
      decor: Object.assign({}, (appData.tree && appData.tree.decorExpires) || {}),
      scene: Object.assign({}, (appData.tree && appData.tree.sceneExpires) || {})
    },
    keepUsed: (appData.tree && appData.tree.lotteryUsed) || 0,
    fromVer: null
  };
}
/* 把一份备份对象（整包 / 一个分片）并进 appData。就地修改，累加 stats.added/updated。
   ★ 抛错时已经并进去的部分保留：合并是增量的、幂等的，回滚反而会丢掉合法分片。 */
function _backupMergeShard(src, ctx, stats) {
  if (!src || typeof src !== 'object' || Array.isArray(src)) throw new Error('备份内容不是对象');
  const out = stats || { added: 0, updated: 0 };
  const ver = src.version || src.dataVersion;
  if (ver && !ctx.fromVer) ctx.fromVer = String(ver);
  /* 老备份没有 uid：合入前先补契约。不补的话 mergeRemoteRecords 按「缺 uid 丢弃」
     整批静默跳过 —— 表现是「导入成功，但一条记录都没进来」。
     seen 每次合并新建：同一份文件重复导入得到同一个 uid（确定性），第二次才可能 0/0。 */
  const seen = Object.create(null);
  const remoteTombs = Array.isArray(src.tombstones) ? src.tombstones : [];
  const tombs = mergeTombstoneLists(appData.tombstones, remoteTombs, TOMBSTONE_MAX);
  appData.tombstones = tombs;
  const tombSet = Object.create(null);
  tombs.forEach(function (t) { if (t && t.uid) tombSet[String(t.uid)] = 1; });

  for (let i = 0; i < BACKUP_MERGE_LISTS.length; i++) {
    const key = BACKUP_MERGE_LISTS[i][0];
    const prefix = BACKUP_MERGE_LISTS[i][1];
    const list = src[key];
    if (list === undefined) continue;
    if (!Array.isArray(list)) throw new Error('字段 ' + key + ' 不是数组');
    for (let j = 0; j < list.length; j++) {
      const it = list[j];
      if (it && typeof it === 'object' && !Array.isArray(it)) {
        _ensureContract(it, prefix, seen);
        /* 待办的子任务 / 提醒也是「可变记录」：migrateDataContract 会给本机那份补
           uid + updatedAt。合入前不补，两边 _canon 就不相等 —— updatedAt 同为 0 时
           并列判定按内容取「更大」的一方，于是每次导入都报「更新 50 条」（内容其实一样）。
           补上后第二次导入才是真正的 新增 0 / 更新 0。 */
        if (key === 'todos') {
          const subs = Array.isArray(it.subs) ? it.subs : null;
          if (subs) {
            for (let s = 0; s < subs.length; s++) {
              if (subs[s] && typeof subs[s] === 'object' && !Array.isArray(subs[s])) {
                _ensureContract(subs[s], 'sub', seen);
              }
            }
          }
          const reminds = Array.isArray(it.reminds) ? it.reminds : null;
          if (reminds) {
            for (let s = 0; s < reminds.length; s++) {
              if (reminds[s] && typeof reminds[s] === 'object' && !Array.isArray(reminds[s])) {
                _ensureContract(reminds[s], 'remind', seen);
              }
            }
          }
        }
      }
    }
    const r = mergeRemoteRecords(appData[key], list, tombs, {});
    appData[key] = r.list;
    out.added += r.added;
    out.updated += r.updated;
  }

  /* 日记：key 是日期串，uid 固定为 diary_<date>（与 migrateDataContract 同一口径） */
  if (src.diaries !== undefined) {
    const rd = src.diaries;
    if (!rd || typeof rd !== 'object' || Array.isArray(rd)) throw new Error('字段 diaries 结构异常');
    if (!appData.diaries || typeof appData.diaries !== 'object' || Array.isArray(appData.diaries)) appData.diaries = {};
    Object.keys(rd).forEach(function (date) {
      const d = rd[date];
      if (!d || typeof d !== 'object' || Array.isArray(d)) return;
      if (!d.uid) d.uid = 'diary_' + date;
      if (typeof d.updatedAt !== 'number' || !isFinite(d.updatedAt)) d.updatedAt = 0;
    });
    let dAdd = 0;
    let dUpd = 0;
    Object.keys(rd).forEach(function (date) {
      if (tombSet['diary_' + date]) return;
      const cur = appData.diaries[date];
      if (!cur) dAdd++;
      else if ((Number(rd[date].updatedAt) || 0) > (Number(cur.updatedAt) || 0)) dUpd++;
    });
    const dy = mergeKeyedMap(
      appData.diaries,
      rd,
      function (k) { return 'diary_' + k; },
      function (v) { return (v && Number(v.updatedAt)) || 0; },
      tombSet
    );
    appData.diaries = dy.map;
    out.added += dAdd;
    out.updated += dUpd;
  }

  /* 必做清单：时间戳在旁表 mustDosAt 里，先取两边的较大值（与 sync 同一顺序） */
  if (src.mustDos !== undefined) {
    if (!src.mustDos || typeof src.mustDos !== 'object' || Array.isArray(src.mustDos)) {
      throw new Error('字段 mustDos 结构异常');
    }
    if (!appData.mustDos || typeof appData.mustDos !== 'object' || Array.isArray(appData.mustDos)) appData.mustDos = {};
    if (!appData.mustDosAt || typeof appData.mustDosAt !== 'object' || Array.isArray(appData.mustDosAt)) {
      appData.mustDosAt = {};
    }
    if (src.mustDosAt && typeof src.mustDosAt === 'object' && !Array.isArray(src.mustDosAt)) {
      Object.keys(src.mustDosAt).forEach(function (k) {
        const remoteT = Number(src.mustDosAt[k]) || 0;
        const localT = Number(appData.mustDosAt[k]) || 0;
        if (remoteT > localT) appData.mustDosAt[k] = remoteT;
      });
    }
    const md = mergeKeyedMap(
      appData.mustDos,
      src.mustDos,
      function (k) { return 'must_' + k; },
      function (v, k) { return Number(appData.mustDosAt[k]) || 0; },
      tombSet
    );
    appData.mustDos = md.map;
    out.updated += md.changed;
  }

  /* 打卡 / 跳过：天然 CRDT（只有「有/没有」），并集即合并，跑两次 changed = 0 */
  if (src.habitLogs !== undefined || src.habitSkips !== undefined) {
    const l1 = mergeSetMap(appData.habitLogs, src.habitLogs);
    const l2 = mergeSetMap(appData.habitSkips, src.habitSkips);
    appData.habitLogs = l1.map;
    appData.habitSkips = l2.map;
    out.updated += l1.changed + l2.changed;
  }

  /* 其余顶层字段（设置 / 树 / 段位 / 成就 / 自由专注…）：备份为准（还原语义）。
     只覆盖备份里确实有的键，本机独有的键保持不动。 */
  Object.keys(src).forEach(function (k) {
    if (BACKUP_MERGE_SKIP[k]) return;
    appData[k] = src[k];
  });
  return out;
}

/* 合并完成：归一 → 补默认值 → 租期/抽奖保护 → 落盘 → 一次性刷新。
   mode = 'ok' 时提示导入结果；空串用于「导入中途失败」——由调用方弹错误明细，
   这时不能同时弹「已导入」的自相矛盾提示。 */
function _backupFinishMerge(ctx, added, updated, mode) {
  /* 版本迁移链：先把「备份的版本」写回，normalizeBackupData 才会按 fromVer 跑迁移 */
  if (ctx && ctx.fromVer) appData.version = ctx.fromVer;
  normalizeBackupData(appData);
  keepLongerLease(ctx && ctx.keepLease);
  keepMonotonicLottery(ctx && ctx.keepUsed);
  saveData();
  if (mode !== 'ok') return '';
  const msg = '✅ 已导入 · 新增 ' + (added || 0) + ' 条 / 更新 ' + (updated || 0) + ' 条';
  _refreshDataViews(msg);
  return msg;
}

/* 导出成功的副作用：记录导出日 + 刷新备份提醒（写 appData 的职责留在数据层） */
function _backupMarkExported(shardCount) {
  UIFX.toast('已导出备份（含 ' + shardCount + ' 个分片）');
  appData.lastExportDate = getTodayStr();
  saveData();
  updateBackupReminder();
}

/* 设置页显示最近自动备份时间 */
/* 备份提醒提示条：在设置页持久显示距上次导出的天数 */
function updateBackupReminder() {
  const el = document.getElementById('backupReminderBar');
  if (!el) return;
  const today = getTodayStr();
  if (!appData.lastExportDate) {
    if (appData.records.length < 3) {
      el.style.display = 'none';
      return;
    }
    el.style.display = 'block';
    el.style.background = '#FFF3E0';
    el.style.border = '2px solid #FF9800';
    el.style.color = '#E65100';
    el.innerHTML =
      '⚠️ 你有 ' + appData.records.length + ' 条记录但从未导出备份。清浏览器数据会全部丢失，建议立即导出一次。';
    return;
  }
  const last = new Date(appData.lastExportDate + 'T00:00:00');
  const gap = Math.floor((new Date(today + 'T00:00:00') - last) / DAY_MS);
  if (gap >= 14) {
    el.style.display = 'block';
    el.style.background = '#FDEBE5';
    el.style.border = '2px solid #E85D3A';
    el.style.color = '#C0392B';
    el.innerHTML = '🚨 距上次导出已 ' + gap + ' 天！数据丢失风险较高，强烈建议立即导出备份。';
  } else if (gap >= 7) {
    el.style.display = 'block';
    el.style.background = '#FFF3E0';
    el.style.border = '2px solid #FF9800';
    el.style.color = '#E65100';
    el.innerHTML = '⚠️ 距上次导出已 ' + gap + ' 天，该备份一次了。';
  } else {
    el.style.display = 'block';
    el.style.background = '#E8F5E9';
    el.style.border = '2px solid #5CB85C';
    el.style.color = '#2E7D32';
    el.innerHTML = '✅ 上次导出：' + appData.lastExportDate + '（' + gap + ' 天前），数据安全。';
  }
}
function updateAutoBackupInfo() {
  const el = document.getElementById('autoBackupInfo');
  if (!el) return;
  try {
    const raw = TFStorage.read(AUTO_BACKUP_KEY);
    if (!raw) {
      el.textContent = '暂无自动备份';
      el.style.color = 'var(--text-light)';
      return;
    }
    const obj = JSON.parse(raw);
    if (obj && obj.time) {
      const d = new Date(obj.time);
      const timeStr =
        d.getFullYear() +
        '-' +
        String(d.getMonth() + 1).padStart(2, '0') +
        '-' +
        String(d.getDate()).padStart(2, '0') +
        ' ' +
        String(d.getHours()).padStart(2, '0') +
        ':' +
        String(d.getMinutes()).padStart(2, '0');
      el.textContent = '最近备份：' + timeStr + (obj.note ? ' · ' + obj.note : '');
      el.style.color = 'var(--green)';
    } else {
      el.textContent = '有自动备份可恢复';
      el.style.color = 'var(--green)';
    }
  } catch (e) {
    el.textContent = '暂无自动备份';
    el.style.color = 'var(--text-light)';
  }
}
/* 恢复自动备份（导入/清空前自动存的那份） */
function restoreAutoBackup() {
  let raw = null;
  try {
    raw = TFStorage.read(AUTO_BACKUP_KEY);
  } catch (e) { if (window.__silent) window.__silent(e, '01b:restoreAutoBackup'); }
  if (!raw) {
    UIFX.toast('没有可恢复的自动备份');
    return;
  }
  let obj = null;
  try {
    obj = JSON.parse(raw);
  } catch (e) {
    UIFX.toast('自动备份已损坏，无法恢复');
    return;
  }
  const data = obj && obj.data ? obj.data : obj;
  if (!isValidBackup(data)) {
    const _r = validateBackup(data);
    UIFX.toast('自动备份数据异常，无法恢复：' + (_r.reason || '结构不符'));
    return;
  }
  const timeStr = obj && obj.time ? '（' + String(obj.time).slice(0, 16).replace('T', ' ') + '）' : '';
  const _restoreMsg = '确定用自动备份' + timeStr + '覆盖当前数据吗？\n当前数据会先再备份一次，仍可找回。';
  const _doRestore = function () {
    _autoBackupGuard('恢复自动备份').then(function (ok) {
      if (!ok) return;
      applyBackupData(data, '✅ 已恢复自动备份' + timeStr);
    });
  };
  if (typeof window.rsAsk === 'function') window.rsAsk(_restoreMsg, { title: '恢复自动备份', okText: '恢复' }, _doRestore);
  else if (confirm(_restoreMsg)) _doRestore();
}
/* 打开清除确认弹窗（用应用内弹窗替代原生 prompt：PWA/WebView 环境常静默拦截 prompt，导致按钮"点了没反应"） */
function clearAllData() {
  const input = document.getElementById('clearConfirmInput');
  if (input) input.value = '';
  UIFX.showModal('clearConfirmModal');
  if (input)
    setTimeout(() => {
      try {
        input.focus();
      } catch (e) { if (window.__silent) window.__silent(e, '01b:clearAllData'); }
    }, 100);
}
/* 用户在弹窗里点击「确认清除」 */
function confirmClearAllData() {
  const inputEl = document.getElementById('clearConfirmInput');
  const word = ((inputEl && inputEl.value) || '').trim();
  if (word !== '清除') {
    UIFX.toast('确认词不匹配，已取消清除');
    return;
  }
  /* 1. 先自动备份（存的是清除前的完整数据，误删可恢复）；失败则中止，避免「清除后无退路」 */
  _autoBackupGuard('清除所有数据').then(function (_okClear) {
    if (_okClear) _wipeAllDataConfirmed();
  });
}

/* 真正执行清空（前置条件：用户已确认 + 已自动备份） */
function _wipeAllDataConfirmed() {
  UIFX.closeModal('clearConfirmModal');
  /* 2. 挂起保存标志：从现在起 saveData/saveDataNow 全部拒发，杜绝防抖定时器把旧数据写回 */
  _dataClearing = true;
  if (_saveTimer) {
    clearTimeout(_saveTimer);
    _saveTimer = null;
  }
  /* 3. 用「空数据 + 最新时间戳」覆盖双源存储，而不是删 key：
     避免多标签页/其他页面持连接导致 deleteDatabase 被 blocked 卡住（旧行为的隐形失效原因之一） */
  const fresh = createDefaultAppData();
  const payload = JSON.stringify({ t: Date.now(), d: JSON.stringify(fresh) });
  try {
    TFStorage.write(STORAGE_KEY, payload);
  } catch (e) { if (window.__silent) window.__silent(e, '01b:confirmClearAllData'); }
  if (window.indexedDB) {
    /* 关闭旧连接，等队列里残留的写入排空后再覆盖，保证清空结果是最后一次写入 */
    idbGetDb()
      .then(function (db) {
        try {
          db.close();
        } catch (e) { if (window.__silent) window.__silent(e, '01b:confirmClearAllData'); }
        _idbDb = null;
        _idbOpening = null;
        return idbWrite(payload);
      })
      .then(function () {
        location.reload();
      })
      .catch(function () {
        location.reload();
      });
    setTimeout(function () {
      try {
        location.reload();
      } catch (e) { if (window.__silent) window.__silent(e, '01b:confirmClearAllData'); }
    }, 2500);
  } else {
    setTimeout(function () {
      location.reload();
    }, 100);
  }
}
function sanitizeTreeData() {
  /* 树成长值健康检查：不用固定阈值（会误删真正肝了很久的玩家），改按「记录能产生的合理上限」判断——
     每个番茄折算数最多贡献约 10 成长点（积分+习惯/运势等加成余量）+ 2000 保底；
     只有明显超出这个上限的异常值（如被污染成 999999）才判定为污染，
     判定后按真实记录重算成长值（每个折算番茄基础 +1 点），而不是粗暴归 0 —— 不掩盖数据 */
  const tr = appData.tree;
  if (!tr) return;
  const totalPomos = (appData.records || []).reduce(function (s, r) {
    return s + getPomos(r);
  }, 0);
  const legitCeil = totalPomos * 10 + 2000;
  /* 按记录重算的真实成长值（保守：不含 buff 加成；若记录更多，重算值也更高，永不误删） */
  const recovered = Math.min(totalPomos, legitCeil);
  let dirty = false;
  if (typeof tr.points === 'number' && tr.points > legitCeil) {
    tr.points = recovered;
    dirty = true;
  }
  if (typeof tr.peakPoints === 'number' && tr.peakPoints > legitCeil) {
    tr.peakPoints = Math.max(tr.points || 0, recovered);
    dirty = true;
  }
  if (tr.speciesPoints && typeof tr.speciesPoints === 'object') {
    Object.keys(tr.speciesPoints).forEach(function (k) {
      if (typeof tr.speciesPoints[k] === 'number' && tr.speciesPoints[k] > legitCeil) {
        tr.speciesPoints[k] = recovered;
        dirty = true;
      }
    });
  }
  if (dirty) saveDataNow();
}
/* 手动数据体检设置页按钮触发，扫描并清理异常值后反馈结果 */
function runDataHealthCheck() {
  const tr = appData.tree;
  const beforeP = tr ? tr.points || 0 : 0;
  const beforeSp = tr && tr.speciesPoints ? JSON.parse(JSON.stringify(tr.speciesPoints)) : {};
  sanitizeTreeData();
  const fixed = [];
  if (tr && (tr.points || 0) !== beforeP) fixed.push('当前树成长值 ' + beforeP + ' → ' + tr.points);
  Object.keys(beforeSp).forEach(function (k) {
    if ((tr.speciesPoints[k] || 0) !== beforeSp[k])
      fixed.push(
        '「' + (TREE_SPECIES[k] ? TREE_SPECIES[k].name : k) + '」积分 ' + beforeSp[k] + ' → ' + tr.speciesPoints[k]
      );
  });
  UIFX.renderTreeSection();
  UIFX.renderStats();
  if (fixed.length) {
    UIFX.toast('🔧 已修复 ' + fixed.length + ' 处异常数据', true);
    setTimeout(function () {
      const _t = '✅ 数据体检完成，已\n' + fixed.join('\n');
      if (typeof window.rsInfo === 'function') window.rsInfo(_t, { title: '数据体检' });
      else alert(_t);
    }, 100);
  } else {
    UIFX.toast('✅ 数据体检完成，未发现异常', true);
    setTimeout(function () {
      const _t = '✅ 数据体检完成，未发现异常数据。\n当前成长值：' + (tr ? tr.points || 0 : 0);
      if (typeof window.rsInfo === 'function') window.rsInfo(_t, { title: '数据体检' });
      else alert(_t);
    }, 100);
  }
}
/* ============================================================
 * 白帽游戏化 · 数据池（极简模式 / 动态难度 / 休息仪式 / 人机排行榜）
 * ============================================================ */
/* 任务难度配置：档位=单番茄时长（简单10分钟 / 中等25分钟 / 沉浸式50分钟 / 大师90分钟），
   选难度=定时长，奖励统一按「25 分钟=1 个🍅」折算，时长越长奖励越多（无额外倍率） */
const DIFFICULTY_CONFIG = [
  { key: 'easy', name: '简单', icon: '🌱', duration: 10, desc: '10 分钟 · 热身或状态一般' },
  { key: 'medium', name: '中等', icon: '🌿', duration: 25, desc: '25 分钟 · 标准番茄' },
  { key: 'hard', name: '沉浸式', icon: '🔥', duration: 50, desc: '50 分钟 · 深度专注' },
  { key: 'master', name: '大师', icon: '💎', duration: 90, desc: '90 分钟 · 超长深度专注（高手挑战）' }
];
function getDifficultyCfg(key) {
  return (
    DIFFICULTY_CONFIG.find(function (d) {
      return d.key === key;
    }) || DIFFICULTY_CONFIG[1]
  );
}
/* 按时长反查难度档位：≤15→简单 / 16~35→中等 / 36~70→沉浸式 / >70→大师
   （自适应推荐或用户自定义时长时，保证奖励按实际投入时长折算） */
function getDifficultyByDuration(m) {
  if (!m || m <= 15) return DIFFICULTY_CONFIG[0].key;
  if (m <= 35) return DIFFICULTY_CONFIG[1].key;
  if (m <= 70) return DIFFICULTY_CONFIG[2].key;
  return DIFFICULTY_CONFIG[3].key;
}
/* 休息结束仪式 · 鼓励语池（峰终定律：让用户带着正面情绪进入下一个番茄） */
const ENCOURAGE_POOL = [
  '🌿 准备好开启下一个专注了吗？你的花园在等你',
  '✨ 休息好了，状态回满——下一个番茄更顺手',
  '🍅 深呼吸，专注是慢慢累积的，你做得很好',
  '🌟 你已经比昨天更接近目标了，继续',
  '💧 喝口水，伸个懒腰，然后漂亮的开始',
  '🧘 心流不是等来的，是坐下来的——开始吧',
  '🎯 下一个番茄，稳稳拿下',
  '🌙 别急，一步一步来，你已经在路上了'
];
/* 休息峰值设计 · 冷知识/鼓励语池（呼吸引导时展示，让大脑真正转换） */
const FUN_FACT_POOL = [
  '🧠 大脑一次专注 25 分钟后，休息 5 分钟能显著提升记忆留存',
  '🌬️ 每分钟 6 次深呼吸，可以最快让交感神经冷静下来',
  '🕊️ 盯着远处 20 秒，能放松睫状肌，缓解用眼疲劳',
  '💦 专注时大脑耗能比发呆高 20%，及时补水很重要',
  '⏳ 心流状态时，人对时间的感知会变慢或消失',
  '🌳 看 40 秒绿色植物，能小幅提升后续任务表现',
  '🦶 起身走 2 分钟，比坐着休息更能恢复专注力',
  '🍃 简单伸展肩颈 30 秒，就能降低久坐的僵硬感'
];
/* 人机排行榜 · BOT 玩家池（性格各异，每日按性格随机增减星星 + 偶发波动） */
const BOT_PLAYERS = [
  { id: 'bot_zhe', name: '卷王阿哲', emoji: '🔥', persona: '专注型', k: 1.25 },
  { id: 'bot_zaoqi', name: '早起菌', emoji: '🌅', persona: '努力型', k: 1.0 },
  { id: 'bot_yu', name: '摸鱼咸鱼', emoji: '🐟', persona: '休闲型', k: 0.8 },
  { id: 'bot_tang', name: '躺平大师', emoji: '🛋️', persona: '摆烂型', k: 0.6 },
  { id: 'bot_xiao', name: '夜猫子小林', emoji: '🦉', persona: '努力型', k: 1.0 },
  { id: 'bot_foxi', name: '佛系学姐', emoji: '🧘', persona: '休闲型', k: 0.8 },
  { id: 'bot_dagong', name: '打工超人', emoji: '💼', persona: '专注型', k: 1.2 },
  { id: 'bot_diao', name: '掉线玩家', emoji: '📉', persona: '摆烂型', k: 0.6 }
];

/* ============================================================
 * 沉浸式剧情副本 · 用户导入扩展包（5.4.6 新增）
 * 副本 = 「内容扩展」不是用户个人数据：
 *   - 独立 key 存储（IndexedDB 主存 + localStorage 镜像），绝不写入 appData
 *   - 导出备份 / 恢复备份 / 清除数据 均不包含副本 → 备份文件纯净、体积小
 *   - 与用户数据完全共存，互不影响
 * 存储结构：[{id,name,seriesIcon,importedAt,source,script:{...}}]
 *   id 即剧本 id（与 IMMERSIVE_SCRIPTS 同空间，须全局唯一）
 *   script 为与 IMMERSIVE_SCRIPTS 元素完全一致的剧本对象
 * 界面/导入/格式说明见 06-immersive.js；这里只负责存取与缓存。
 * ============================================================ */
const IMPORTED_SCRIPTS_KEY = STORAGE_KEY + '_imported_scripts';
let IMPORTED_SCRIPTS = null; /* 缓存：导入副本列表；null=尚未加载 */
function getImportedScriptList() {
  if (IMPORTED_SCRIPTS === null) IMPORTED_SCRIPTS = [];
  return IMPORTED_SCRIPTS;
}
/* 只取剧本对象（供抽卡池 / 校验脚本存在性复用） */
function getImportedScriptObjects() {
  return getImportedScriptList().map(function (x) {
    return x.script;
  });
}
function importedScriptById(id) {
  const l = getImportedScriptList();
  for (let i = 0; i < l.length; i++) {
    if (idEq(l[i].id, id)) return l[i];
  }
  return null;
}
/* 独立 key 双写：IDB 主存 + localStorage 镜像（与 appData 策略一致） */
function saveImportedScripts() {
  const list = getImportedScriptList();
  let json = '';
  try {
    json = JSON.stringify(list);
  } catch (e) {
    return;
  }
  if (json) {
    const payload = JSON.stringify({ t: Date.now(), d: json });
    try {
      TFStorage.write(IMPORTED_SCRIPTS_KEY, payload);
    } catch (e) {
      try {
        TFStorage.remove(IMPORTED_SCRIPTS_KEY);
      } catch (e2) { if (window.__silent) window.__silent(e2, '01b:saveImportedScripts'); }
    }
    if (window.indexedDB) {
      idbGetDb()
        .then(function (db) {
          return new Promise(function (res) {
            try {
              const tx = db.transaction(IDB_STORE, 'readwrite');
              tx.objectStore(IDB_STORE).put(payload, IMPORTED_SCRIPTS_KEY);
              tx.oncomplete = function () {
                res();
              };
              tx.onerror = function () {
                res();
              };
            } catch (e) {
              res();
            }
          });
        })
        .catch(function (e) {
          if (window.__silent) window.__silent(e, '01b:saveImportedScripts');
        });
    }
  }
}
/* 加载导入副本缓存（IDB 优先、localStorage 兜底），启动时调用一次 */
async function loadImportedScripts() {
  let raw = null;
  if (window.indexedDB) {
    try {
      const v = await idbGet(IMPORTED_SCRIPTS_KEY);
      if (v) {
        const obj = JSON.parse(v);
        raw = obj && obj.d ? JSON.parse(obj.d) : obj;
      }
    } catch (e) { if (window.__silent) window.__silent(e, '01b:loadImportedScripts'); }
  }
  if (!raw) {
    try {
      const ls = TFStorage.read(IMPORTED_SCRIPTS_KEY);
      if (ls) {
        const obj = JSON.parse(ls);
        raw = obj && obj.d ? JSON.parse(obj.d) : obj;
      }
    } catch (e) { if (window.__silent) window.__silent(e, '01b:loadImportedScripts'); }
  }
  let arr = [];
  if (Array.isArray(raw))
    arr = raw.filter(function (x) {
      return x && x.id && x.script && typeof x.script === 'object';
    });
  IMPORTED_SCRIPTS = arr;
  return arr;
}
/* 追加一个副本（导入前先 validateImportedScript 校验通过） */
function pushImportedScript(meta) {
  const l = getImportedScriptList();
  /* id 冲突保护：同 id 已存在则拒绝（内置剧本 id 由 06 校验层把关） */
  if (
    l.some(function (x) {
      return x.id === meta.id;
    })
  ) {
    return { ok: false, msg: '已存在同 id 的副本（' + meta.id + '），请勿重复导入' };
  }
  l.push(meta);
  saveImportedScripts();
  return { ok: true };
}
/* 删除某个导入副本（仅删除记录，不影响任何用户数据） */
function removeImportedScript(id) {
  const l = getImportedScriptList();
  const i = l.findIndex(function (x) {
    return idEq(x.id, id);
  });
  if (i < 0) return false;
  l.splice(i, 1);
  saveImportedScripts();
  return true;
}

/* __replace_exportData__ */
/* 跨模块替换入口：ESM 的 import 绑定只读，外部只能通过它换实现 */
function __replace_exportData(fn) { exportData = fn; }

/* __replace_applyBackupData__ */
/* 跨模块替换入口：ESM 的 import 绑定只读，外部只能通过它换实现 */
function __replace_applyBackupData(fn) { applyBackupData = fn; }

/* __replace_restoreAutoBackup__ */
/* 跨模块替换入口：ESM 的 import 绑定只读，外部只能通过它换实现 */
function __replace_restoreAutoBackup(fn) { restoreAutoBackup = fn; }

/* __replace_importData__ */
/* 跨模块替换入口：ESM 的 import 绑定只读，外部只能通过它换实现 */
function __replace_importData(fn) { importData = fn; }

/* __set_currentLogTab__ */
/* 跨模块可变状态的唯一写入口（ESM 导入绑定只读；读走活绑定） */
function __set_currentLogTab(v) { currentLogTab = v; }

/* __set_audioCtx__ */
/* 跨模块可变状态的唯一写入口（ESM 导入绑定只读，赋值会抛 TypeError） */
function __set_audioCtx(v) { audioCtx = v; }

/* __set_currentDiaryDate__ */
/* 跨模块可变状态的唯一写入口（ESM 导入绑定只读；读走活绑定） */
function __set_currentDiaryDate(v) { currentDiaryDate = v; }

/* __set_calendarYear__ */
/* 跨模块可变状态的唯一写入口（ESM 导入绑定只读；读走活绑定） */
function __set_calendarYear(v) { calendarYear = v; }

/* __set_calendarMonth__ */
/* 跨模块可变状态的唯一写入口（ESM 导入绑定只读；读走活绑定） */
function __set_calendarMonth(v) { calendarMonth = v; }

/* __habitSkipsOf__ */
/* 某个习惯的跳过日列表 —— 读 habitSkips 的唯一入口。
   ★ 2026-10-30 审查修复：原来放在 01eB（UI 层），于是 01d 的 getHabitStreak
     （排序 / 成就 / 周徽章都走它）拿不到跳过日，只能不传 —— 同一个习惯在
     列表里「连续 3 天」、在成就里「连续 0 天」。读档函数属于数据层，放这里两边都能用。 */
function habitSkipsOf(h) {
  const m = appData.habitSkips || {};
  const v = m[String(h && h.id)];
  return Array.isArray(v) ? v : [];
}