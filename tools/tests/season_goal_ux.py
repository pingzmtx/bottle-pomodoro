#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""回归：段位头部不溢出 / 赛季按年收纳 / 目标月份分组 / 已达成可复用（0.6.29）。

## 背景（真机反馈，四条）

1. 「段位赛季那个档位，个人历史那个按钮被挤出外面去了」
   → `.rank-header` 右侧那组是 flex item，默认 `min-width:auto` 不会收窄，
     赛季标签带上日期后整组把卡片右边界顶穿，「📁 历史」跟着被裁掉。
2. 「现在 S0 和 S1，后面 40 个赛季会非常多，感觉要划到底」
   → 历史面板把 seasons 全量平铺，40 个赛季 = 40 张卡。
3. 「目标系统的分类那个本月不合，我有的时候设置的不是本月的」
   → 月度目标一律塞进「本月」，连 12 月立的目标也写成本月。
4. 「已达成的目标现在只是一个折叠展开」
   → 展开后一长串平铺，且没有任何"接着做"的出口。

## 本脚本验证

- A. 360px 宽 + 最长赛季标签：「📁 历史」仍在卡片内，不被裁；
- B. 12 个赛季（跨 3 年）：默认只展开最近一年，点一下能展开往年；
- C. 月度目标跨 3 个月：分组标题分别是「本月 / 2026 年 12 月 / 2027 年 1 月」；
- D. 已达成按达成月份分组，且「↻ 再来一次」能复制出一条 active 目标、
      里程碑全部重置为未勾。

跑法：python3 tools/tests/season_goal_ux.py
"""
import asyncio
import os
import sys

from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
URL = os.environ.get("BOTTLE_TEST_URL", "http://127.0.0.1:8099/index.html")

FAILS = []


def check(cond, msg):
    if cond:
        print("  ✓ " + msg)
    else:
        print("  ✗ " + msg)
        FAILS.append(msg)


SEASONS_JS = """
() => {
  const rs = appData.rankSystem;
  rs.history = rs.history || {};
  const mk = (y, m, idx) => ({
    startDate: y + '-' + m + '-01',
    endDate: y + '-' + m + '-28',
    maxStars: 30 + idx,
    maxRankName: '黄金 ' + (idx % 3 + 1)
  });
  rs.history.seasons = [
    mk('2024', '03', 1), mk('2024', '06', 2), mk('2024', '09', 3),
    mk('2025', '03', 4), mk('2025', '06', 5), mk('2025', '09', 6), mk('2025', '12', 7),
    mk('2026', '03', 8), mk('2026', '06', 9), mk('2026', '09', 10)
  ];
  return rs.history.seasons.length;
}
"""

GOALS_JS = """
() => {
  const t = getTodayStr();
  const y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7));
  const pad = n => (n < 10 ? '0' + n : '' + n);
  const next = (add) => {
    let yy = y, mm = m + add;
    while (mm > 12) { mm -= 12; yy += 1; }
    return yy + '-' + pad(mm) + '-05';
  };
  appData.lifeGoals = [
    { id: 'g1', uid: 'u1', title: '本月目标', horizon: 'month', status: 'active',
      startDate: next(0), progressSource: 'milestone', milestones: [{id:'m1',text:'a',done:false}] },
    { id: 'g2', uid: 'u2', title: '下月目标', horizon: 'month', status: 'active',
      startDate: next(1), progressSource: 'milestone', milestones: [] },
    { id: 'g3', uid: 'u3', title: '再下月目标', horizon: 'month', status: 'active',
      startDate: next(2), progressSource: 'milestone', milestones: [] },
    { id: 'g4', uid: 'u4', title: '做完的事A', horizon: 'month', status: 'achieved',
      achievedAt: t, startDate: next(0), progressSource: 'milestone',
      milestones: [{id:'m4',text:'旧步骤',done:true}] },
    { id: 'g5', uid: 'u5', title: '做完的事B', horizon: 'year', status: 'achieved',
      achievedAt: '2026-10-02', startDate: '2026-01-01', progressSource: 'milestone',
      milestones: [] }
  ];
  appData.lifeGoalOrder = ['u1','u2','u3','u4','u5'];
  appData.lifeAreas = appData.lifeAreas || [];
  return appData.lifeGoals.length;
}
"""


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        page = await browser.new_page(viewport={"width": 360, "height": 780})
        await page.goto(URL)
        await page.wait_for_timeout(700)

        # ---------------- A. 段位头部不溢出 ----------------
        print("A. 360px 下「📁 历史」不得被挤出卡片")
        await page.evaluate("() => { switchView('stats'); switchStatsSubTab('rank'); }")
        await page.wait_for_timeout(300)
        # 有些路径下 statsRankView 的 display 会被后续渲染改回 none；
        # 这里测的是**布局**，直接强制显示，避免把"视图没切过去"当成溢出。
        await page.evaluate("""() => {
          const v = document.getElementById('statsRankView');
          if (v) v.style.display = 'block';
        }""")
        await page.wait_for_timeout(120)
        # 压到最长形态：跨年赛季标签（未来 40 个赛季里很常见）
        await page.evaluate("""() => {
          const s = document.getElementById('seasonTag');
          if (s) s.textContent = 'S39 · 26.12.01–27.02.28';
        }""")
        await page.wait_for_timeout(120)
        geo = await page.evaluate("""() => {
          const btn = document.querySelector('.rank-header .history-btn');
          const sec = document.getElementById('rankSection');
          const h3 = document.querySelector('.rank-header h3');
          if (!btn || !sec) return null;
          const b = btn.getBoundingClientRect(), s = sec.getBoundingClientRect();
          return {
            btnR: b.right, secR: s.right, btnL: b.left, secL: s.left,
            btnW: b.width, h3R: h3 ? h3.getBoundingClientRect().right : 0,
            vw: window.innerWidth,
            tag: document.getElementById('seasonTag').textContent
          };
        }""")
        print("     " + str(geo))
        check(geo is not None, "段位头部元素存在")
        if geo:
            check(geo["btnW"] >= 40, "历史按钮有真实宽度（%.1f px）" % geo["btnW"])
            check(geo["btnR"] <= geo["secR"] + 1, "历史按钮右边界在卡片内（%.1f <= %.1f）" % (geo["btnR"], geo["secR"]))
            check(geo["btnR"] <= geo["vw"] + 1, "历史按钮没超出视口（%.1f <= %d）" % (geo["btnR"], geo["vw"]))

        # 更窄的屏再测一次：320px 相当于小屏 Android 或系统字体放大后的等效宽度，
        # 真机上「挤出去」最常发生在这一档。
        await page.set_viewport_size({"width": 320, "height": 780})
        await page.wait_for_timeout(220)
        geo2 = await page.evaluate("""() => {
          const btn = document.querySelector('.rank-header .history-btn');
          const sec = document.getElementById('rankSection');
          const b = btn.getBoundingClientRect(), s = sec.getBoundingClientRect();
          return { btnR: b.right, secR: s.right, btnW: b.width };
        }""")
        print("     " + str(geo2))
        check(geo2["btnW"] >= 40, "320px 下按钮仍有宽度（%.1f px）" % geo2["btnW"])
        check(geo2["btnR"] <= geo2["secR"] + 1, "320px 下仍在卡片内（%.1f <= %.1f）" % (geo2["btnR"], geo2["secR"]))
        await page.set_viewport_size({"width": 360, "height": 780})
        await page.wait_for_timeout(150)

        # ---------------- B. 赛季按年收纳 ----------------
        print("B. 10 个已结束赛季（跨 3 年）默认只展开最近一年")
        n = await page.evaluate(SEASONS_JS)
        check(n == 10, "注入 10 个历史赛季（实际 %s）" % n)
        await page.evaluate("() => { _seasonYearsOpen = null; showHistoryPanel(); }")
        await page.wait_for_timeout(250)
        stat = await page.evaluate("""() => ({
          years: [...document.querySelectorAll('#historyBody .history-year')].map(x => x.textContent.trim()),
          cards: document.querySelectorAll('#historyBody .history-season-card').length,
          sum: (document.querySelector('#historyBody .history-sum') || {}).textContent || ''
        })""")
        print("     " + str(stat))
        check(len(stat["years"]) == 3, "按年分成 3 组（实际 %d）" % len(stat["years"]))
        check("10 个已结束赛季" in stat["sum"], "顶部有总览：%s" % stat["sum"].strip())
        # 进行中 1 张 + 最近一年（2026）3 张
        check(stat["cards"] == 4, "默认展开：进行中 + 最近一年共 4 张卡（实际 %d）" % stat["cards"])

        await page.evaluate("() => toggleSeasonYear('2025')")
        await page.wait_for_timeout(200)
        cards2 = await page.evaluate("() => document.querySelectorAll('#historyBody .history-season-card').length")
        check(cards2 == 8, "展开 2025 年后变成 8 张（实际 %d）" % cards2)
        await page.evaluate("() => toggleSeasonYear('2025')")
        await page.wait_for_timeout(150)

        # ---------------- C. 月度目标按真实月份分组 ----------------
        print("C. 三个月度目标分属不同月份 → 三个分组")
        await page.evaluate("() => closeModal('historyModal')")
        await page.evaluate(GOALS_JS)
        await page.evaluate("() => { switchView('plan'); renderLifeGoals(); }")
        await page.wait_for_timeout(300)
        heads = await page.evaluate("""() => [...document.querySelectorAll('#lifeGoalsList .lg-sec-head span:first-child')].map(x => x.textContent.trim())""")
        print("     " + str(heads))
        check(any(h == "本月" for h in heads), "有「本月」分组")
        check(any("年 12 月" in h or "年 1 月" in h for h in heads), "有非本月的月份分组（如 2026 年 12 月）")
        check(len([h for h in heads if h.endswith("月")]) == 3, "恰好 3 个月份分组（实际 %d）" % len([h for h in heads if h.endswith("月")]))

        # ---------------- D. 已达成：分组 + 再来一次 ----------------
        print("D. 已达成按月份分组，且「↻ 再来一次」可用")
        await page.evaluate("() => { if (typeof _lgDoneOpen !== 'undefined') { _lgDoneOpen = true; } toggleLifeDone(); if (!_lgDoneOpen) toggleLifeDone(); }")
        await page.wait_for_timeout(250)
        done = await page.evaluate("""() => ({
          open: typeof _lgDoneOpen !== 'undefined' ? _lgDoneOpen : null,
          heads: [...document.querySelectorAll('#lifeGoalsList .lg-sec-head span:first-child')].map(x => x.textContent.trim()),
          repeats: document.querySelectorAll('#lifeGoalsList .lg-repeat').length
        })""")
        print("     " + str(done))
        check(done["open"] is True, "已达成段已展开")
        check(any("达成 1 个" in h for h in done["heads"]), "达成分组带计数：%s" % done["heads"])
        check(done["repeats"] == 2, "两条已达成各有一个「再来一次」（实际 %d）" % done["repeats"])

        before = await page.evaluate("() => appData.lifeGoals.length")
        await page.evaluate("() => { const b = document.querySelector('#lifeGoalsList .lg-repeat'); if (b) b.click(); }")
        await page.wait_for_timeout(250)
        after = await page.evaluate("""() => {
          const g = appData.lifeGoals[appData.lifeGoals.length - 1];
          return { n: appData.lifeGoals.length, status: g.status, title: g.title,
                   ms: (g.milestones || []).map(m => !!m.done) };
        }""")
        print("     " + str(after))
        check(after["n"] == before + 1, "复制出一条新目标（%d → %d）" % (before, after["n"]))
        check(after["status"] == "active", "新目标状态是 active")
        check(all(x is False for x in after["ms"]), "里程碑全部重置为未勾")

        await browser.close()

    print()
    if FAILS:
        print("失败 %d 项：" % len(FAILS))
        for f in FAILS:
            print("  - " + f)
        return 1
    print("全部通过")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
