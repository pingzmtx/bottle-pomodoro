#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""C133 回前台重绘：blank-screen 的页面侧兜底必须真的存在且生效

用户报（2026-11-23）：「隔一段时间再返回应用，屏幕整个变成空白的（玫瑰松底色），
点一下屏幕内容才回来」。截图里唯一还在的是**原生悬浮窗**，说明网页一帧都没画出来 ——
那是 WebView 长时间不可见后渲染 surface 被收回，回来时没有脏区 → display compositor
不出新帧，直到第一次输入事件。

真正的主修复在原生（MainActivity.wakeWebView：onResume + invalidate + 注入 WAKE_JS）。
本用例守的是**页面这一层兜底**：`visibilitychange → 可见` 时必须先踢一帧，
这样宿主是浏览器 / PWA、或 ROM 把原生那一脚吞掉时，页面自己也能把自己画出来。

覆盖：
  A `_paintNudge` 存在（兜底没被删）
  B 调用它真的把 <html> 临时标成复合层（图层结构变化 = 浏览器无法忽略的重绘信号）
  C 两帧后自动还原，不留 will-change 残留（残留会让整页长期占一个复合层）
  D 回前台（visibilitychange）会自动调用它            ← 回归点
  E 调用前后页面布局没有任何位移（视觉上不该有变化）

用法：python3 tools/tests/c133_repaint_nudge.py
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
PORT = 8869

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


def main():
    httpd = serve()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch()
            page = b.new_page()
            errs = []
            page.on("pageerror", lambda e: errs.append(str(e)))
            page.goto("http://127.0.0.1:%d/index.html" % PORT)
            page.wait_for_timeout(3200)

            print("\n[A] 兜底函数在不在")
            has = page.evaluate("() => typeof window._paintNudge")
            check(has == "function", "A _paintNudge 是函数", has)

            print("\n[B] 调用它真的会改图层结构")
            seq = page.evaluate("""async () => {
              const d = document.documentElement;
              const seen = [];
              const mo = new MutationObserver(function (ms) {
                ms.forEach(function (m) { if (m.attributeName === 'style') seen.push(d.style.willChange || '(empty)'); });
              });
              mo.observe(d, { attributes: true, attributeFilter: ['style'] });
              window._paintNudge();
              await new Promise(function (r) { setTimeout(r, 120); });
              mo.disconnect();
              return { seen: seen, final: d.style.willChange };
            }""")
            check("transform" in (seq.get("seen") or []),
                  "B 出现 will-change: transform（图层被提升）", seq)

            print("\n[C] 两帧后必须还原，不留残留")
            check((seq.get("final") or "") == "", "C 结束后 will-change 已清空", seq.get("final"))

            print("\n[D] 回前台自动踢帧（回归点）")
            auto = page.evaluate("""async () => {
              const orig = window._paintNudge;
              let n = 0;
              window._paintNudge = function () { n++; return orig.apply(null, arguments); };
              document.dispatchEvent(new Event('visibilitychange'));
              await new Promise(function (r) { setTimeout(r, 60); });
              window._paintNudge = orig;
              return n;
            }""")
            check(auto >= 1, "D visibilitychange（页面可见）会调用 _paintNudge", auto)

            print("\n[E] 调用前后布局不许动")
            box = page.evaluate("""async () => {
              const el = document.querySelector('.screen, #app, .app, body > *');
              const before = el ? el.getBoundingClientRect().toJSON() : null;
              window._paintNudge();
              await new Promise(function (r) { setTimeout(r, 120); });
              const after = el ? el.getBoundingClientRect().toJSON() : null;
              return { before: before, after: after };
            }""")
            check(box.get("before") == box.get("after"), "E 主容器位置尺寸不变", box)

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
