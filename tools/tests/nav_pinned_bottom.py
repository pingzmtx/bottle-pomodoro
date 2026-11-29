#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
回归：底部导航栏必须永远贴在视口底部（0.6.23）。

## 背景（真机 bug）

0.6.21/0.6.22 的「回前台催帧」是给 `<html>` 设 `will-change: transform`。
CSS 规范里 `will-change: transform` 会让元素成为 `position: fixed` 后代的**包含块**，
而本页 `html` 的高度等于内容高度（`overflow-x: hidden` 撑开），于是
`.bottom-nav` 的 `bottom: 0` 落到了**文档最底部** —— 真机表现就是
「导航栏不见了，必须往下滑到最底才看得到」。

更糟的是它**会残留**：催帧后两帧内页面若转后台，rAF 不再回调，
这个 will-change 就永远留在 `<html>` 上。

## 本脚本验证三件事

1. 基线：`.bottom-nav` 的底边 = 视口底；
2. 反向对照：给 `<html>` 加 `will-change:transform` 后它**确实**掉到文档底
   （证明上面那段机制描述不是猜的）；
3. 修复后：走页面自己的 `visibilitychange → visible` 路径（也就是 `_paintNudge`），
   `.bottom-nav` 必须仍在视口底，且 `<html>` 上不留 will-change、body 里不留贴片节点。

跑法：python3 tools/tests/nav_pinned_bottom.py
"""
import asyncio
import json
import os
import sys

from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
URL = "file://" + os.path.join(ROOT, "public", "index.html")

FAILS = []


def check(cond, msg):
    if cond:
        print("  ✓ " + msg)
    else:
        print("  ✗ " + msg)
        FAILS.append(msg)


NAV_JS = """() => {
    const n = document.querySelector('.bottom-nav');
    if (!n) return {err: 'no .bottom-nav'};
    const r = n.getBoundingClientRect();
    return {
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        vh: window.innerHeight,
        scrollH: document.documentElement.scrollHeight,
        htmlWillChange: document.documentElement.style.willChange || '',
        nudges: document.querySelectorAll('[data-paint-nudge]').length
    };
}"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 390, "height": 780})
        await pg.goto(URL)
        await pg.wait_for_timeout(1200)

        print("[1] 基线")
        a = await pg.evaluate(NAV_JS)
        if a.get("err"):
            print("  ✗ " + str(a["err"]))
            print(json.dumps(a, ensure_ascii=False))
            return 1
        check(abs(a["bottom"] - a["vh"]) <= 2, "导航栏底边贴视口底（bottom=%s, vh=%s）" % (a["bottom"], a["vh"]))
        check(a["scrollH"] > a["vh"], "页面确实可滚（scrollH=%s > vh=%s）—— 否则本用例测不出问题" % (a["scrollH"], a["vh"]))

        print("[2] 反向对照：html 加 will-change:transform（旧实现）")
        await pg.evaluate("document.documentElement.style.willChange='transform'")
        await pg.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
        bad = await pg.evaluate(NAV_JS)
        check(bad["bottom"] > bad["vh"] + 100,
              "旧实现下导航栏掉到文档底部（bottom=%s，视口底只有 %s）" % (bad["bottom"], bad["vh"]))
        await pg.evaluate("document.documentElement.style.willChange=''")
        await pg.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")

        print("[3] 走页面自己的 visibilitychange → visible（即 _paintNudge）")
        await pg.evaluate("""() => {
            try {
                Object.defineProperty(document, 'hidden', {value: false, configurable: true});
                Object.defineProperty(document, 'visibilityState', {value: 'visible', configurable: true});
            } catch (e) {}
            document.dispatchEvent(new Event('visibilitychange'));
        }""")
        await pg.wait_for_timeout(700)  # 等两帧 + 500ms 兜底清理
        fixed = await pg.evaluate(NAV_JS)
        check(abs(fixed["bottom"] - fixed["vh"]) <= 2,
              "催帧之后导航栏仍在视口底（bottom=%s, vh=%s）" % (fixed["bottom"], fixed["vh"]))
        check(fixed["htmlWillChange"] == "", "`<html>` 上没有残留 will-change（实际=%r）" % fixed["htmlWillChange"])
        check(fixed["nudges"] == 0, "临时贴片已清干净（残留 %s 个）" % fixed["nudges"])

        print("[4] 滚动中再催一次帧")
        await pg.evaluate("window.scrollTo(0, 400)")
        await pg.evaluate("""() => {
            document.dispatchEvent(new Event('visibilitychange'));
        }""")
        await pg.wait_for_timeout(700)
        scrolled = await pg.evaluate(NAV_JS)
        check(abs(scrolled["bottom"] - scrolled["vh"]) <= 2,
              "滚动后催帧，导航栏仍贴视口底（bottom=%s, vh=%s）" % (scrolled["bottom"], scrolled["vh"]))
        await pg.evaluate("window.scrollTo(0, 0)")

        await b.close()

    print()
    if FAILS:
        print("FAIL（%d 项）" % len(FAILS))
        for f in FAILS:
            print("  - " + f)
        return 1
    print("PASS")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
