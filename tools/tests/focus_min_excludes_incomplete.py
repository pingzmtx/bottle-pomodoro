#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""回归：未完成的记录不得计入「专注分钟」（0.6.30）。

## 背景（真机反馈）

> 「未完成怎么能算专注分钟数呢」

用户那天跑了一个 25 分钟的完整🍅，又跑了一段 15 分钟最终选了「未完成」。
统计页写「专注分钟 40」，可是番茄只有一个。数字之间互相打脸：
番茄账上未完成是 0，时长账上却是满的。

根因不在某一行，而是「时长」有两套口径：
- `focusSeconds()`（本版新增）—— 汇总口径，log / incomplete 归一为 0；
- `recordSeconds()`（ui_log）—— 单条事实口径，日志里照样写「未完成 · 15 分钟」。

汇总侧原先一律 `+= r.effectiveSeconds`，只排除了 log，于是未完成的时长
流进了统计页 / 日记 / 目标卡 / 段位积分 / 成就 / 海报 / 热力图 / 日志日头。

## 本脚本验证

- A. focusSeconds 的类型口径（full / half 照算，incomplete / log 为 0）；
- B. 统计页「专注分钟」= 25（不是 40），「平均专注时长」= 25 分；
- C. 今日面板 statFocus = 25；
- D. 日志页日期头「专注」= 25 分钟；
- E. 那条未完成记录仍在日志里，且自己那条的时长仍显示 15 分钟（事实不丢）；
- F. 段位积分不再按未完成的 15 分钟加分（只保留 1 分保底）。

跑法：python3 tools/tests/focus_min_excludes_incomplete.py
需要本地静态服务：python3 -m http.server 8080 --directory public
"""
import asyncio
import os
import sys

from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
URL = os.environ.get("BOTTLE_TEST_URL", "http://127.0.0.1:8080/index.html")

FAILS = []


def check(cond, msg):
    if cond:
        print("  ✓ " + msg)
    else:
        print("  ✗ " + msg)
        FAILS.append(msg)


# 25 分钟完整🍅 + 15 分钟未完成 —— 老口径会算出 40
INJECT = """() => {
  const d = new Date();
  const at = (h) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, 0, 0, 0).getTime();
  const mk = (id, type, h0, mins, effMin) => {
    const st = at(h0), en = st + mins * 60000;
    return { id, uid: 'rec_probe_' + id, updatedAt: en, type, taskName: '回归-' + type, note: '',
      startTime: st, endTime: en, effectiveSeconds: effMin * 60,
      pomos: type === 'full' ? 1 : 0, difficulty: 'medium',
      interruptions: [], totalInterruptSeconds: 0 };
  };
  appData.records = (appData.records || []).filter(r => !String(r.uid || '').startsWith('rec_probe'));
  appData.records.push(mk(1, 'full', 9, 25, 25), mk(2, 'incomplete', 10, 15, 15));
  if (typeof saveData === 'function') saveData();
  if (typeof invalidateStatsCache === 'function') invalidateStatsCache();
  if (typeof updateTodayStats === 'function') updateTodayStats();
  return appData.records.length;
}"""


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        page = await browser.new_page(viewport={"width": 390, "height": 844})
        await page.goto(URL)
        await page.wait_for_timeout(1200)

        # ---------- A. 纯口径 ----------
        print("A. focusSeconds 的类型口径")
        r = await page.evaluate("""() => {
          const rec = (type, sec) => ({ type, effectiveSeconds: sec });
          return {
            full: focusSeconds(rec('full', 1500)),
            half: focusSeconds(rec('half', 750)),
            incomplete: focusSeconds(rec('incomplete', 900)),
            log: focusSeconds(rec('log', 600)),
            nil: focusSeconds(null),
            noSec: focusSeconds({ type: 'full' })
          };
        }""")
        check(r["full"] == 1500, "完整🍅 25 分钟 → 1500 秒")
        check(r["half"] == 750, "半个🍅 12.5 分钟 → 750 秒")
        check(r["incomplete"] == 0, "未完成 15 分钟 → 0 秒（本次修复点）")
        check(r["log"] == 0, "仅记录 10 分钟 → 0 秒")
        check(r["nil"] == 0 and r["noSec"] == 0, "空记录 / 缺字段 → 0，不抛异常")

        # ---------- 注入数据 ----------
        await page.evaluate(INJECT)
        await page.wait_for_timeout(400)

        # ---------- B. 统计页 ----------
        print("B. 统计页汇总")
        await page.evaluate("() => { switchView('stats'); switchStatsSubTab('rank'); }")
        await page.wait_for_timeout(800)
        await page.evaluate(
            "() => { document.querySelectorAll('.modal-mask.show,.modal.show').forEach(m => m.classList.remove('show')); }")
        await page.wait_for_timeout(200)
        stats = await page.evaluate("""() => {
          const t = document.body.innerText;
          const m = t.match(/(\\d+)\\s*\\n?\\s*专注分钟/);
          const avg = t.match(/(\\d+)分\\s*\\n?\\s*平均专注时长/) || t.match(/平均专注时长\\s*\\n?\\s*(\\d+)分/);
          return {
            focusMin: m ? Number(m[1]) : null,
            avgMin: avg ? Number(avg[1]) : null,
            text: t.slice(0, 0)
          };
        }""")
        check(stats["focusMin"] == 25,
              "专注分钟 = 25（实际 %s；老口径会是 40）" % stats["focusMin"])
        check(stats["avgMin"] == 25,
              "平均专注时长 = 25 分（实际 %s；老口径 40+15 两条算 20 分）" % stats["avgMin"])

        # ---------- C. 今日面板 ----------
        print("C. 今日面板")
        stat_focus = await page.evaluate(
            "() => { const e = document.getElementById('statFocus'); return e ? Number(e.textContent) : null; }")
        check(stat_focus == 25, "今日 statFocus = 25（实际 %s）" % stat_focus)

        # ---------- D/E. 日志页 ----------
        print("D. 日志页：日期头口径 vs 单条事实")
        await page.evaluate("() => { switchView('log'); }")
        await page.wait_for_timeout(800)
        log = await page.evaluate("""() => {
          const body = document.body.innerText;
          const day = body.match(/专注\\s*(\\d+)\\s*分钟/);
          const rows = [...document.querySelectorAll('*')].filter(
            e => e.children.length === 0 && /15\\s*分/.test(e.textContent || '') &&
                 (e.textContent || '').length < 30);
          const cells = [...document.querySelectorAll('.log-sum-cell')].map(c => ({
            num: ((c.querySelector('.log-sum-num') || {}).textContent || '').trim(),
            lab: ((c.querySelector('.log-sum-lab') || {}).textContent || '').trim()
          }));
          return { dayFocus: day ? Number(day[1]) : null, hasIncomplete: /未完成/.test(body),
                   rowTxt: rows.slice(0, 3).map(e => e.textContent.trim()), cells: cells };
        }""")
        check(log["dayFocus"] == 25, "日志页日期头「专注」= 25 分钟（实际 %s）" % log["dayFocus"])
        check(log["hasIncomplete"], "未完成那条记录仍在日志里（事实不删）")
        check(bool(log["rowTxt"]), "那条记录自己仍显示 15 分钟（%s）" % log["rowTxt"])
        # 底部四格：记录时长含未完成（40），专注时长不含（25）—— 两条账各说各的
        cells = {c["lab"]: c["num"] for c in log["cells"]}
        check(cells.get("专注时长", "").startswith("25"),
              "底部四格「专注时长」= 25（实际 %s；曾与「记录时长」并排写着 40）" % cells.get("专注时长"))
        check(cells.get("记录时长", "").startswith("40"),
              "底部四格「记录时长」= 40（实际 %s，时长事实不抹掉）" % cells.get("记录时长"))

        # ---------- F. 段位积分 ----------
        print("F. 段位积分不按未完成时长加分")
        pts = await page.evaluate("""() => {
          const rec = (type, sec) => ({ type, effectiveSeconds: sec, startTime: Date.now(), pomos: 0 });
          /* 与 calcFocusRank 同构的最小区间：只算「时长分 + 类型保底分」 */
          const scoreOf = (list) => list.reduce((s, r) => {
            const sec = Math.floor(focusSeconds(r) / 60);
            let pts = sec;
            if (r.type === 'full') pts += 5;
            else if (r.type === 'half') pts += 2;
            else if (r.type === 'incomplete') pts += 1;
            return s + pts;
          }, 0);
          return {
            incompleteOnly: scoreOf([rec('incomplete', 1500)]),
            fullOnly: scoreOf([rec('full', 1500)])
          };
        }""")
        check(pts["incompleteOnly"] == 1,
              "一条 25 分钟未完成只值 1 分保底（实际 %s，老口径 26 分）" % pts["incompleteOnly"])
        check(pts["fullOnly"] == 30, "一条 25 分钟完整🍅 值 30 分（实际 %s）" % pts["fullOnly"])

        await browser.close()

    print()
    if FAILS:
        print("✗ %d 项失败：" % len(FAILS))
        for f in FAILS:
            print("   -", f)
        sys.exit(1)
    print("✓ 全部通过")


if __name__ == "__main__":
    asyncio.run(main())
