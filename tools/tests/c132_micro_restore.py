#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""C132 微休息：正计时（含「被系统回收后重开」）必须真的会响

用户报（2026-11-23）：「为什么正计时现在没有微休息提示了」。

根因不是调度算法，是**恢复路径漏排**：
  `saveTimerSnapshot()` 不存 `microNextAt`（绝对时刻，跨重启无意义），
  恢复时它恒为 0；而 `restoreFreeSnapshot` / `restoreTimerSnapshot` 恢复完
  不重排 → `checkMicroBreak` 第一句 `if (!timerState.microNextAt) return` 直接退出
  → 整场正计时一次都不会响。
真机上的命中条件很普通：App 的 WebView 被系统回收（内存紧张 / 长时间后台），
重开 → 自动续上正计时 → 提示链路已死，但计时数字还在走。

本用例覆盖：
  A 新开一场正计时 → 排上了
  B 页面重载（= App 被回收后重开）→ 仍然排上          ← 回归点
  C 暂停 → 继续 → 原排程不被推后（重排会把「还差 2 分钟」推成「再等 5 分钟」）
  D 到点 → 弹窗真的出现（不是「排了但没弹」）
  E 关掉微休息 → 不再排（自愈不能把开关关了还硬排）

用法：python3 tools/tests/c132_micro_restore.py
退出码 0 = 全通过；1 = 有用例失败。
"""
import os
import sys
import threading
import http.server
import socketserver
import functools

from playwright.sync_api import sync_playwright

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "public")
PORT = 8867

PASS = 0
FAIL = 0
FAILURES = []


class _Srv(socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    httpd = _Srv(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def check(cond, name, detail=""):
    global PASS, FAIL
    if cond:
        PASS += 1
        print("   ✓ " + name)
    else:
        FAIL += 1
        FAILURES.append(name + (" — " + str(detail) if detail else ""))
        print("   ✗ " + name + ((" — " + str(detail)) if detail else ""))


def boot(page):
    page.goto("http://127.0.0.1:%d/index.html" % PORT)
    page.wait_for_timeout(3200)


def main():
    httpd = serve()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch()
            page = b.new_page()
            errs = []
            page.on("pageerror", lambda e: errs.append(str(e)))
            boot(page)

            # 固定 1 分钟间隔，去掉随机与入场保护带来的不确定性
            page.evaluate("""() => {
              appData.settings.microBreak = true;
              appData.settings.microMode = 'fixed';
              appData.settings.microInterval = 1;
              appData.settings.microDuration = 10;
              appData.settings.microMin = 1;
              appData.settings.microMax = 2;
              appData.settings.microMinGap = 1;
            }""")

            print("\n[A] 新开一场正计时")
            page.evaluate("() => { window._freeType = 'stopwatch'; switchTimerMode('stopwatch'); }")
            page.wait_for_timeout(300)
            page.evaluate("() => { if (timerState.mode !== 'free') toggleFreeTimer(); }")
            page.wait_for_timeout(600)
            nxt = page.evaluate("() => window.__microHooks.nextAt()")
            check(bool(nxt) and nxt > page.evaluate("() => Date.now()"), "A 正计时启动后排上了", nxt)

            print("\n[B] 页面重载（模拟 App 被系统回收后重开）")
            page.evaluate("() => saveTimerSnapshot()")
            page.reload()
            page.wait_for_timeout(3400)
            st = page.evaluate("() => window.__microHooks.state()")
            nxt2 = page.evaluate("() => window.__microHooks.nextAt()")
            check(st.get("mode") == "free" and st.get("freeType") == "stopwatch",
                  "B 重载后仍在正计时", st)
            check(bool(nxt2) and nxt2 > page.evaluate("() => Date.now()"),
                  "B 重载后微休息仍然排着（回归点）", "nextAt=%r" % (nxt2,))

            print("\n[C] 暂停 → 继续，原排程不能被推后")
            page.evaluate("() => toggleFreeTimer()")          # 暂停
            page.wait_for_timeout(400)
            paused_at = page.evaluate("() => window.__microHooks.nextAt()")
            page.evaluate("() => toggleFreeTimer()")          # 继续
            page.wait_for_timeout(400)
            resumed_at = page.evaluate("() => window.__microHooks.nextAt()")
            check(paused_at and resumed_at == paused_at,
                  "C 继续后仍是原来那一个时刻", "paused=%r resumed=%r" % (paused_at, resumed_at))

            print("\n[D] 到点必须真的弹窗")
            page.evaluate("() => window.__microHooks.patch({ microNextAt: Date.now() - 1000 })")
            page.evaluate("() => window.__microHooks.check()")
            page.wait_for_timeout(600)
            shown = page.evaluate("""() => {
              const m = document.getElementById('microBreakModal');
              if (!m) return null;
              const cs = getComputedStyle(m);
              return { shown: m.classList.contains('show'), display: cs.display, timer: (document.getElementById('microBreakTimer')||{}).textContent };
            }""")
            check(bool(shown and shown.get("shown") and shown.get("display") != "none"),
                  "D 弹窗出现且可见", shown)
            check(str((shown or {}).get("timer")) == "10", "D 倒计时初值是设置里的 10 秒", shown)

            print("\n[E] 关掉微休息后，自愈不能硬排")
            page.evaluate("() => { try { finishMicroBreak(true, true); } catch (e) {} }")
            page.evaluate("() => { appData.settings.microBreak = false; timerState.microNextAt = 0; }")
            page.wait_for_timeout(1200)
            page.evaluate("() => window.__microHooks.check()")
            page.wait_for_timeout(300)
            nxt3 = page.evaluate("() => window.__microHooks.nextAt()")
            check(nxt3 == 0, "E 关闭开关后不再排程", nxt3)

            check(not errs, "全程无未捕获异常", "；".join(errs[:3]))
            b.close()
    finally:
        httpd.shutdown()

    print("\n=== %d 通过 / %d 失败 ===" % (PASS, FAIL))
    if FAILURES:
        for f in FAILURES:
            print("  - " + f)
        sys.exit(1)


if __name__ == "__main__":
    main()
