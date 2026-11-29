#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
量化：正计时 1 小时 43 分钟，实际会触发多少次微休息。

用法：
    python3 tools/tests/micro_count_1h43.py             # 跑 1 轮（约 3 分钟）
    python3 tools/tests/micro_count_1h43.py --runs 3
    python3 tools/tests/micro_count_1h43.py --minutes 60

做法（不靠估算，直接跑真实页面 + 真实 tick 循环）：
  1. Playwright 的 clock API 接管 Date / setInterval；
  2. 点「自由专注 → 正计时 → 开始」；
  3. 用 clock.run_for 按 60 秒一块推进 —— **不能用 fast_forward**：
     它的语义是"每个定时器最多补一次"，1 秒的 tick 只会跑一次，
     而 checkMicroBreak 的迟到规则（>90s 就跳过）会把整场吃得一个不剩。
  4. 用 MutationObserver 数 `#microBreakModal` 每次「显示」，并记下时刻。

★ 这是"页面全程可见"的口径。真机上切后台那段时间由原生 MicroClock 接管，
   本脚本测不到；见 README 的说明。
"""
import asyncio
import os
import socket
import statistics
import subprocess
import sys
import time

from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PUBLIC = os.path.join(ROOT, "public")
PORT = 8099
URL = "http://127.0.0.1:%d/index.html" % PORT

TOTAL_MIN = 60 + 43


def ensure_server():
    s = socket.socket()
    s.settimeout(0.4)
    try:
        s.connect(("127.0.0.1", PORT))
        s.close()
        return None
    except OSError:
        pass
    finally:
        try:
            s.close()
        except Exception:
            pass
    proc = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(PORT), "--directory", PUBLIC],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    for _ in range(40):
        time.sleep(0.1)
        s = socket.socket()
        s.settimeout(0.3)
        try:
            s.connect(("127.0.0.1", PORT))
            s.close()
            return proc
        except OSError:
            pass
        finally:
            try:
                s.close()
            except Exception:
                pass
    return proc


async def one_run(browser, minutes, verbose):
    ctx = await browser.new_context(viewport={"width": 390, "height": 780})
    page = await ctx.new_page()
    await page.clock.install()
    await page.goto(URL)
    await page.wait_for_timeout(350)

    await page.evaluate("""() => {
        window.__microLog = [];
        const m = document.getElementById('microBreakModal');
        if (!m) return;
        const t0 = Date.now();
        let was = m.classList.contains('show');
        new MutationObserver(() => {
            const now = m.classList.contains('show');
            if (now && !was) window.__microLog.push(Math.round((Date.now() - t0) / 1000));
            was = now;
        }).observe(m, {attributes: true, attributeFilter: ['class']});
    }""")

    # 自由专注 → 正计时 → 开始（用 JS click 绕开"面板未展开时不可见"）
    await page.evaluate("document.querySelector('#freeModeBtn').click()")
    await page.wait_for_timeout(120)
    await page.evaluate(
        "document.querySelector('#ftsStopwatch').click();"
        "document.querySelector('#btnStart').click()"
    )
    await page.wait_for_timeout(200)

    st = await page.evaluate("""() => ({
        mode: timerState.mode, freeType: timerState.freeType, running: timerState.running,
        microBreak: appData.settings.microBreak, microMode: appData.settings.microMode,
        microMin: appData.settings.microMin, microMax: appData.settings.microMax,
        microInterval: appData.settings.microInterval,
        microDuration: appData.settings.microDuration
    })""")
    if verbose:
        print("  设置:", st)
    if not st.get("running"):
        await ctx.close()
        return None

    for _ in range(minutes):
        await page.clock.run_for(60_000)

    log = await page.evaluate("() => window.__microLog.slice()")
    elapsed = await page.evaluate("() => timerState.remaining")
    await ctx.close()
    return {"log": log, "elapsed": elapsed, "settings": st}


def bucket(log, minutes):
    """把触发时刻按 10 分钟一段聚合，方便看节奏。"""
    rows = []
    for start in range(0, minutes, 10):
        end = min(minutes, start + 10)
        n = len([t for t in log if start * 60 <= t < end * 60])
        rows.append((start, end, n))
    return rows


async def main():
    runs = 1
    minutes = TOTAL_MIN
    if "--runs" in sys.argv:
        runs = int(sys.argv[sys.argv.index("--runs") + 1])
    if "--minutes" in sys.argv:
        minutes = int(sys.argv[sys.argv.index("--minutes") + 1])

    server = ensure_server()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            results = []
            for i in range(runs):
                t0 = time.time()
                r = await one_run(b, minutes, i == 0)
                if not r:
                    print("  ✗ 正计时没跑起来，用例无效")
                    continue
                results.append(r)
                print("[run %d] %d 分钟 → %d 次（页面 elapsed=%ss，耗时 %.0fs）"
                      % (i + 1, minutes, len(r["log"]), r["elapsed"], time.time() - t0))
                gaps = [r["log"][j] - r["log"][j - 1] for j in range(1, len(r["log"]))]
                if gaps:
                    print("  间隔：min %ss / 中位 %ss / max %ss"
                          % (min(gaps), statistics.median(gaps), max(gaps)))
                    print("  时刻（秒）：", r["log"])
                    print("  分段：")
                    for s, e, n in bucket(r["log"], minutes):
                        print("    %3d~%3d 分：%2d 次" % (s, e, n))
            await b.close()
    finally:
        if server:
            server.terminate()

    if not results:
        print("FAIL：没有有效数据")
        return 1
    counts = [len(r["log"]) for r in results]
    print()
    print("=== 汇总 ===")
    print("  次数：", counts, " 平均 %.1f 次 / %d 分钟" % (sum(counts) / len(counts), minutes))
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
