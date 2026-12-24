/*
 * 函数索引（TOC）：storyGetRandom/generateStoryContext/storyFillTemplate/storyPlaceholderWord/storyPatchPlaceholders/storySanitizeDeep/storyRecentArr/storyRememberTheme/generateStory/immersiveCurioLine/buildRandomScript
 */
// @layer: L1
/* ============================================================
 * engine_immersive_story.js · 由 engine_immersive.js 第 1365–1893 行连续段拆出（纯移动，不改逻辑）
 * 职责：随机剧本生成：模板填充 / 关键变量保持 / 主题记忆
 * ============================================================ */
function storyGetRandom(arr) {
  if (!arr || !arr.length) return '';
  return arr[Math.floor(Math.random() * arr.length)];
}
function generateStoryContext(theme) {
  const ctx = {};
  (theme.keyVariables || []).forEach(function (k) {
    ctx[k] = storyGetRandom(theme.vocab[k]);
  });
  return ctx;
}
/* 模板填充：中文占位符用 [^}]+ 匹配（\w 匹配不到中文）。
   【变量泄漏兜底】未知变量不再原样返回 {xxx}（裸露占位符），改写为 [k] 占位提示；
   buildRandomScript 出口会用 storySanitizeDeep 做一次生成后扫描，
   残留的 [k] / {k} 均由主题词库补位，玩家永远看不到 {} 或 []。 */
function storyFillTemplate(tpl, context, vocab) {
  return tpl.replace(/\{([^}]+)\}/g, function (m, k) {
    if (context && Object.prototype.hasOwnProperty.call(context, k)) return context[k];
    if (vocab && vocab[k]) return storyGetRandom(vocab[k]);
    return '[' + k + ']';
  });
}
/* 【出口兜底扫描】占位符补位取值顺序：上下文关键变量 → 词库精确匹配 → 词库键名模糊匹配 → 中性安全词 */
function storyPlaceholderWord(k, context, vocab) {
  if (context && Object.prototype.hasOwnProperty.call(context, k)) return context[k];
  if (vocab && vocab[k] && vocab[k].length) return storyGetRandom(vocab[k]);
  if (vocab) {
    const keys = Object.keys(vocab);
    for (let i = 0; i < keys.length; i++) {
      if (keys[i].indexOf(k) >= 0 || k.indexOf(keys[i]) >= 0) {
        const arr = vocab[keys[i]];
        if (arr && arr.length) return storyGetRandom(arr);
      }
    }
  }
  return '前方的路';
}
/* 扫描单条文本：残留 {xxx} / [xxx] 全部补位（模板正文无半角方括号，仅兜底生成的 [k] 会被命中，普通文本不受影响） */
function storyPatchPlaceholders(str, context, vocab) {
  if (typeof str !== 'string') return str;
  let out = str.replace(/\{([^{}]+)\}/g, function (m, k) {
    return storyPlaceholderWord(k, context, vocab);
  });
  out = out.replace(/\[([^{}\[\]]{1,12})\]/g, function (m, k) {
    return storyPlaceholderWord(k, context, vocab);
  });
  return out;
}
/* 递归清洗整个剧本对象（章节/事件/结局/角色卡等所有字符串字段），返回新对象不改原数据 */
function storySanitizeDeep(obj, context, vocab) {
  if (typeof obj === 'string') return storyPatchPlaceholders(obj, context, vocab);
  if (Array.isArray(obj))
    return obj.map(function (v) {
      return storySanitizeDeep(v, context, vocab);
    });
  if (obj && typeof obj === 'object') {
    const o = {};
    Object.keys(obj).forEach(function (k) {
      o[k] = storySanitizeDeep(obj[k], context, vocab);
    });
    return o;
  }
  return obj;
}
/* 避免近期重复主题：记录最近 3 个使用过的主题，生成时全部排除（至少给 pool 留 1 个）。
   收编 appData.uiPrefs.storyRecent（原 tomato_im_recent_themes 散键已删，migrate 已搬迁）。 */
function storyRecentArr() {
  try {
    if (appData && appData.uiPrefs) {
      if (!Array.isArray(appData.uiPrefs.storyRecent)) appData.uiPrefs.storyRecent = [];
      return appData.uiPrefs.storyRecent;
    }
  } catch (e) { if (window.__silent) window.__silent(e, '01f:storyRecentArr'); }
  return null;
}
function storyRememberTheme(name) {
  try {
    const arr = storyRecentArr();
    if (!arr) return;
    const idx = arr.indexOf(name);
    if (idx >= 0) arr.splice(idx, 1);
    arr.unshift(name);
    while (arr.length > 3) arr.pop();
    saveDataNow();
  } catch (e) { if (window.__silent) window.__silent(e, '01f:storyRememberTheme'); }
}
function generateStory() {
  let pool = STORY_THEMES;
  try {
    const arr = storyRecentArr();
    const recent = arr || [];
    if (recent.length) {
      const filtered = STORY_THEMES.filter(function (t) {
        return recent.indexOf(t.themeName) < 0;
      });
      if (filtered.length) pool = filtered;
    }
  } catch (e) { if (window.__silent) window.__silent(e, '01f:generateStory'); }
  const theme = storyGetRandom(pool);
  const pattern = storyGetRandom(theme.plotPatterns);
  const context = generateStoryContext(theme);
  const story = { id: 'rnd_' + theme.themeName, theme: theme, pattern: pattern.patternName, context: context };
  const stages = pattern.stages;
  Object.keys(stages).forEach(function (stage) {
    const v = stages[stage];
    if (Array.isArray(v)) {
      story[stage] = storyFillTemplate(storyGetRandom(v), context, theme.vocab);
    } else if (v && typeof v === 'object') {
      story[stage] = {};
      Object.keys(v).forEach(function (k) {
        story[stage][k] = storyFillTemplate(storyGetRandom(v[k]), context, theme.vocab);
      });
    }
  });
  storyRememberTheme(theme.themeName);
  return story;
}
/* ===== 随机剧本·主题专属突发事件库（5.4.6.1）=====
   通用事件 + 6 大主题各 4 条专属事件：贴合世界观、纯文案无占位符、每章必现。
   事件本质都指向「保持专注到本章结束」，win/lose 给出世界观化收尾，避免与主题语义冲突。 */
const IMMERSIVE_GENERIC_EVENTS = [
  {
    atPct: 60,
    title: '🚨 紧急事件：不速之客！',
    text: '一阵突如其来的干扰袭来，想打断你的专注！保持专注直到本章结束，谁也别想干扰你。',
    win: '干扰散去，你稳如泰山。',
    lose: '思绪被打断，进度慢了一拍……'
  },
  {
    atPct: 65,
    title: '🚨 紧急事件：突发状况！',
    text: '意外状况打乱了节奏，但你的目标不变——保持专注直到本章结束，就能化险为夷！',
    win: '你沉着应对，顺利化解！',
    lose: '你被状况分了心，节奏被打乱……'
  },
  {
    atPct: 70,
    title: '🚨 紧急事件：时间压力！',
    text: '留给你的时间越来越紧！越是紧张越要稳住，保持专注直到本章结束。',
    win: '你顶住压力，漂亮收尾！',
    lose: '压力之下你乱了阵脚……'
  },
  {
    atPct: 60,
    title: '🚨 紧急事件：神秘的呼唤！',
    text: '一道声音在你耳边响起，试图让你分心！别理会它——保持专注直到本章结束。',
    win: '呼唤消散，你心如止水。',
    lose: '你忍不住回了头，思绪飘远……'
  },
  {
    atPct: 68,
    title: '🚨 紧急事件：危机逼近！',
    text: '危险的气息正在逼近！稳住心神，保持专注直到本章结束，就能平安度过。',
    win: '危机擦肩而过，你有惊无险。',
    lose: '危机让你惊出一身冷汗，进度受挫……'
  }
];
const IMMERSIVE_THEME_EVENTS = {
  魔法森林: [
    {
      atPct: 62,
      title: '🚨 藤蔓缠上脚踝',
      text: '不知名的藤蔓悄悄爬上了你的脚踝，越缠越紧。别理会它——保持专注直到本章结束，它自会松开。',
      win: '藤蔓松开了，还悄悄在你脚边开出一朵小花。',
      lose: '你低头去扯藤蔓，思绪被扯散了一截……'
    },
    {
      atPct: 55,
      title: '🚨 萤火虫引路',
      text: '一队萤火虫在你眼前盘旋，仿佛想把你引向别处。别跟过去——保持专注直到本章结束。',
      win: '萤火虫见你不为所动，绕了半圈后安静落在你的肩头。',
      lose: '你跟出了几步，回过神才发现已经偏离了原路。'
    },
    {
      atPct: 70,
      title: '🚨 古树低语',
      text: '一棵古树在你耳边低语，说着听不懂的话，却莫名让人想停下脚步。保持专注直到本章结束。',
      win: '古树低语渐息，一片发光的叶子飘进你的手心。',
      lose: '你侧耳去听，差点忘了自己走到这里是为了什么。'
    },
    {
      atPct: 66,
      title: '🚨 露水打湿地图',
      text: '几滴露水忽然落在你的地图上，字迹洇成了一团。趁还记得路线，保持专注直到本章结束。',
      win: '你凭着记忆继续前行，竟分毫没有走错。',
      lose: '你忙着抢救地图，错过了脚下重要的痕迹。'
    }
  ],
  太空救援: [
    {
      atPct: 60,
      title: '🚨 氧气表跳了一下',
      text: '氧气表突然跳了一下，数值在正常边缘摇摆。别被它带乱呼吸——保持专注直到本章结束。',
      win: '读数恢复了平稳，你甚至没多看一眼。',
      lose: '你盯着读数，呼吸不自觉地乱了半拍。'
    },
    {
      atPct: 56,
      title: '🚨 舷窗外的黑影',
      text: '舷窗外有个黑影一闪而过。别追着去看——保持专注直到本章结束。',
      win: '黑影没有再现，你继续手头的工作，心如止水。',
      lose: '你分神去望，等回头时进度已经慢了一截。'
    },
    {
      atPct: 68,
      title: '🚨 未知信号',
      text: '通讯频道里传来一段断断续续的未知信号。别停下来破译——保持专注直到本章结束。',
      win: '信号自己消失了，像是从未存在过。',
      lose: '你忍不住多听了两秒，思路被彻底打断。'
    },
    {
      atPct: 63,
      title: '🚨 舱内的呼吸声',
      text: '舱室里有不属于你的呼吸声。稳住，别回头——保持专注直到本章结束。',
      win: '那声音渐渐远去，你始终没有分心。',
      lose: '你猛地回头，什么也没有，心却怦怦跳个不停。'
    }
  ],
  古墓探险: [
    {
      atPct: 61,
      title: '🚨 火把忽灭',
      text: '墙上的火把毫无征兆地灭了一盏，阴风灌了进来。别去管它——保持专注直到本章结束。',
      win: '火把又重新亮起，仿佛什么也没发生过。',
      lose: '你盯着那片黑暗，后背发凉，心思再难收拢。'
    },
    {
      atPct: 57,
      title: '🚨 石壁敲击声',
      text: '石壁深处传来有节奏的敲击声，像在回应你的脚步。保持专注直到本章结束。',
      win: '敲击声停在你离开那条甬道时，再没响起。',
      lose: '你停下来辨认方向，差点被机关合围。'
    },
    {
      atPct: 69,
      title: '🚨 沙漏飞泻',
      text: '你眼角的沙漏漏得比想象中快。越是如此越要稳住——保持专注直到本章结束。',
      win: '沙漏漏完前，你已走完该走的路。',
      lose: '你盯着沙漏发慌，反而浪费了更多时间。'
    },
    {
      atPct: 65,
      title: '🚨 罗盘乱转',
      text: '向导的罗盘忽然疯狂旋转，指向所有方向。别让杂念牵着你——保持专注直到本章结束。',
      win: '罗盘在下一瞬停稳，指向了正确的门。',
      lose: '你信了罗盘的乱指，绕了整整一圈冤枉路。'
    }
  ],
  赛博都市: [
    {
      atPct: 60,
      title: '🚨 霓虹骤灭',
      text: '整条街的霓虹灯同时熄灭又亮起，像某种信号。别被它吸引——保持专注直到本章结束。',
      win: '灯亮回来时，你连眼皮都没抬一下。',
      lose: '你抬头看了两秒，屏幕上的光标已经错位。'
    },
    {
      atPct: 55,
      title: '🚨 身后的脚步',
      text: '身后的脚步声不远不近地跟着你。别回头去确认——保持专注直到本章结束。',
      win: '脚步在某个转角消失，你始终没有回头。',
      lose: '你回头的一瞬，脑海里的代码全部乱了序。'
    },
    {
      atPct: 67,
      title: '🚨 乱码弹窗',
      text: '你的界面突然弹出一串乱码窗口，像被什么盯上了。别去点——保持专注直到本章结束。',
      win: '窗口自己消失了，系统安静如常。',
      lose: '你随手点了一下，屏幕上炸开了满屏弹窗。'
    },
    {
      atPct: 64,
      title: '🚨 耳机里的杂音',
      text: '耳机里传来电流杂音，夹杂着模糊的人声。别去听清它——保持专注直到本章结束。',
      win: '杂音戛然而止，你甚至没有停下手指。',
      lose: '你放慢动作去辨认那句话，思路被彻底切断。'
    }
  ],
  西部荒野: [
    {
      atPct: 62,
      title: '🚨 马儿竖起了耳朵',
      text: '拴在门外的马忽然竖起了耳朵，不安地刨着蹄子。别去张望——保持专注直到本章结束。',
      win: '马儿安静下来，像是从未紧张过。',
      lose: '你探头看了看，收回视线时已经忘了刚才走到哪。'
    },
    {
      atPct: 57,
      title: '🚨 沙暴逼近',
      text: '地平线上扬起一线黄沙，正朝这边蔓延。别急着收拾——保持专注直到本章结束。',
      win: '沙暴绕开了你的方向，像是打了个招呼就走。',
      lose: '你起身去关窗，回来时思路已经断了。'
    },
    {
      atPct: 68,
      title: '🚨 风撞开了门',
      text: '酒馆的门被风猛地撞开，尘土扬了一屋子。别回头去看——保持专注直到本章结束。',
      win: '风过门合，屋里安静得像什么都没发生。',
      lose: '你回头望了一眼，就被门口的什么人分走了心神。'
    },
    {
      atPct: 65,
      title: '🚨 远处的枪响',
      text: '远处传来一声枪响，紧接着是死一般的寂静。别竖起耳朵去猜——保持专注直到本章结束。',
      win: '你连手都没抖，把手里的事稳稳做完。',
      lose: '你停下来听动静，半天没回过神。'
    }
  ],
  深海秘境: [
    {
      atPct: 61,
      title: '🚨 一串气泡',
      text: '一串气泡从头顶飘过，像有人在深处呼吸。别抬头去追——保持专注直到本章结束。',
      win: '气泡散尽，深海里只剩你平稳的游动声。',
      lose: '你抬头望了许久，氧气在不知不觉中消耗。'
    },
    {
      atPct: 56,
      title: '🚨 洋流转向',
      text: '洋流忽然换了方向，推着海草往相反处倒伏。别跟着它走——保持专注直到本章结束。',
      win: '你逆着洋流稳住身形，一步也没有偏移。',
      lose: '你顺流飘了半程，等回神时已经离路线很远。'
    },
    {
      atPct: 69,
      title: '🚨 幽远的鲸歌',
      text: '一阵悠长的鲸歌从海沟深处传来，带着某种呼唤的意味。别被它牵着走——保持专注直到本章结束。',
      win: '鲸歌渐远，你在原地纹丝未动。',
      lose: '你循着歌声游出好远，再回头已不辨方向。'
    },
    {
      atPct: 65,
      title: '🚨 呼吸瓶轻响',
      text: '背上的呼吸瓶发出一声轻响，像在提醒你什么。别停下来检查——保持专注直到本章结束。',
      win: '那声轻响再没出现，一切正常。',
      lose: '你伸手去摸气瓶，手一抖，险些呛了口水。'
    }
  ]
};
/* 混搭悬念（安全版）：只产出「一件本不属于此世的奇物」铺垫句，出自另一主题的宝物词库；
   以悬念/不解收束，不改变主线语义，绝不会出现驴唇不对马嘴的硬拼句。 */
function immersiveCurioLine(theme) {
  try {
    if (Math.random() >= 0.4) return '';
    const others = STORY_THEMES.filter(function (t) {
      return t.themeName !== theme.themeName;
    });
    if (!others.length) return '';
    const o = others[Math.floor(Math.random() * others.length)];
    const keys = ['神器', '关键物品', '工具', '宝藏', '装备', '信物', '宝物'];
    let word = null;
    for (let i = 0; i < keys.length && !word; i++) {
      const arr = (o.vocab || {})[keys[i]];
      if (arr && arr.length) word = arr[Math.floor(Math.random() * arr.length)];
    }
    if (!word) {
      const vk = Object.keys(o.vocab || {});
      if (vk.length) {
        const arr = (o.vocab || {})[vk[Math.floor(Math.random() * vk.length)]];
        if (arr && arr.length) word = arr[Math.floor(Math.random() * arr.length)];
      }
    }
    if (!word) return '';
    const _tpls = [
      '口袋里不知何时多了一样东西——' + word + '。你碰了碰它，那质感让你确信：它不属于这个世界，可它就是出现了。',
      '你总觉得此行藏着更大的秘密，隐隐与' + word + '有关——尽管你此前从未见过它。',
      '一缕陌生的气息掠过心头，像有什么声音在轻声念着「' + word + '」。你甩甩头，决定先走完眼前的路。'
    ];
    return _tpls[Math.floor(Math.random() * _tpls.length)] + ' ';
  } catch (e) {
    return '';
  }
}
/* 随机剧本 → 与固定剧本（IMMERSIVE_SCRIPTS）完全一致的结构，界面层零改动复用 */
function buildRandomScript(story) {
  const theme = story.theme,
    ctx = story.context || {};
  const cut = function (s, n) {
    s = (s || '').replace(/\s+/g, '');
    return s.length > n ? s.slice(0, n) + '…' : s;
  };
  const fill = function (tpl) {
    return storyFillTemplate(tpl, ctx, theme.vocab);
  };
  /* 专属坏结局：地点类变量名因主题而异（地点/区域/古墓/街区），从 context 动态取，保证各主题文案专属且无残留占位符 */
  const _badLoc = ctx['地点'] || ctx['区域'] || ctx['古墓'] || ctx['街区'] || theme.themeName;
  const _badKv = Object.keys(ctx).filter(function (k) {
    return ['目标', '称号', '奖励', '终极奖励', '宝藏'].indexOf(k) < 0 && ctx[k] !== _badLoc;
  });
  const _badPick = function (used) {
    const pool = _badKv.filter(function (k) {
      return ctx[k] !== used;
    });
    return pool.length ? ctx[pool[Math.floor(Math.random() * pool.length)]] : '故事';
  };
  const _badA = _badPick(''),
    _badB = _badPick(_badA);
  const _badEnding = {
    title: '迷失' + _badLoc,
    text: '你在' + _badLoc + '迷失了方向，' + _badA + '与' + _badB + '都离你而去。冒险就此搁浅……'
  };
  /* 【5.4.6.1】随机剧本「突发事件」升级：
     · 通用静态事件 + 6 大主题各 4 条专属事件（贴合世界观，纯文案无占位符）
     · 第 1 / 2 / 3 章【每章必有】事件（不再第 3 章空窗），从「主题专属 + 通用」混合池轮抽
     · 事件语义都指向「保持专注到本章结束」，win/lose 给出世界观化收尾 */
  const _randLE = function () {
    const _pool = IMMERSIVE_GENERIC_EVENTS;
    return JSON.parse(JSON.stringify(_pool[Math.floor(Math.random() * _pool.length)]));
  };
  /* 本局三章事件：从主题专属池 + 通用池 洗牌取前 3，越靠前越优先主题专属 */
  const _ownEv = IMMERSIVE_THEME_EVENTS[story.theme.themeName] || [];
  const _evAll = _ownEv.concat(IMMERSIVE_GENERIC_EVENTS);
  const _evShuff = _evAll.slice();
  for (let _i = _evShuff.length - 1; _i > 0; _i--) {
    const _j = Math.floor(Math.random() * (_i + 1));
    const _t = _evShuff[_i];
    _evShuff[_i] = _evShuff[_j];
    _evShuff[_j] = _t;
  }
  /* 【事件节奏优化】事件触发点按章节动态设定：第一章 40%、第二章 55%、第三章 65%（终章无事件）；
     事件对象先深拷贝再改 atPct，避免污染全局事件池常量 */
  const _evPcts = [40, 55, 65];
  const _evs = [_evShuff[0], _evShuff[1], _evShuff[2]].map(function (ev, i) {
    const _e = ev ? JSON.parse(JSON.stringify(ev)) : _randLE();
    _e.atPct = _evPcts[i] !== undefined ? _evPcts[i] : _e.atPct || 60;
    return _e;
  });
  /* 每章正文前铺一句「环境氛围短句」，让同一主题重玩时读感不同（全部主题安全句，不乱搭） */
  const _envPool = [
    '你定了定神，',
    '时间一分一秒地过去，',
    '四周安静得只剩{声音}。',
    '你把呼吸放缓，',
    '远处隐约传来{声音}，',
    '此刻的你格外清醒，'
  ];
  const _envLead = function () {
    return fill(_envPool[Math.floor(Math.random() * _envPool.length)]);
  };
  /* 混搭悬念（安全版）：40% 概率在终章前混入一句「异界奇物」，纯铺垫不参与结局语义 */
  const _curio = immersiveCurioLine(theme);
  /* 【前后呼应】解析本主题的「关键物品」变量键（各主题命名不同：关键物品/工具/神器/装备/设备），
     终章正文与完美结局文案显式回扣第一章获得的物品，让第一章的发现贯穿到结局 */
  const _itemKey =
    ['关键物品', '工具', '神器', '装备', '设备', '信物', '宝物'].find(function (k) {
      return !!ctx[k];
    }) || null;
  const _item = _itemKey ? ctx[_itemKey] : '';
  /* 【出口兜底扫描】整个剧本对象递归清洗一遍：残留 {xxx}/[xxx] 自动用主题词库补位，玩家永远看不到占位符 */
  return storySanitizeDeep(
    {
      id: story.id,
      series: theme.themeName,
      seriesIcon: theme.icon,
      themeColor: theme.color,
      role: {
        name: theme.themeName,
        title: '随机剧本 · ' + theme.themeName,
        avatar: theme.icon,
        intro: story.intro,
        tags: Object.keys(ctx).map(function (k) {
          return { k: k, v: ctx[k] };
        }),
        /* 对齐固定副本的角色卡：随机剧本也带四项基础属性，界面同一套 UI 展示 */
        stats: {
          体能: Math.floor(Math.random() * 30 + 55),
          智力: Math.floor(Math.random() * 30 + 55),
          幸运: Math.floor(Math.random() * 30 + 55),
          专注: Math.floor(Math.random() * 30 + 55)
        }
      },
      ambient: theme.ambient || '环境音 · 随机生成',
      chapters: [
        {
          title: cut(story.tomato1End, 7),
          summary: story.tomato1End,
          text: _envLead() + story.break1End,
          success: story.tomato1End,
          fail: story.tomato1End,
          voice: '',
          liveEvent: _evs[0]
        },
        {
          title: cut(story.tomato2End, 7),
          summary: story.tomato2End,
          text: _envLead() + story.break2End,
          success: story.tomato2End,
          fail: story.tomato2End,
          voice: '',
          liveEvent: _evs[1]
        },
        {
          title: cut(story.tomato3End, 7),
          summary: story.tomato3End,
          text: _envLead() + story.break3End,
          success: story.tomato3End,
          fail: story.tomato3End,
          voice: '',
          liveEvent: _evs[2]
        },
        {
          title: cut(fill('{目标}就在前方'), 8),
          summary: fill('最后冲刺：{目标}就在前方，完成这最后一段路。'),
          text:
            _curio +
            (_item ? fill('你握紧手中的' + _item + '，感到{感觉}。') : fill('你感到{感觉}。')) +
            fill('{目标}就在前方。完成这最后一段路，结局将由你亲手书写。'),
          success: story.endings.success,
          fail: story.endings.failure,
          voice: ''
        }
      ],
      endings: {
        perfect: {
          title: ctx['称号'] || '故事完成',
          text:
            story.endings.success + (_item ? fill(' 回望来路，正是那' + _item + '，把你一步步带到了{目标}面前。') : ''),
          achievement: '随机冒险家',
          achievementId: 'adv_random'
        },
        fail: { title: '未竟之路', text: story.endings.failure },
        bad: _badEnding
      }
    },
    ctx,
    theme.vocab
  );
}
