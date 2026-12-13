import pathlib, json, sys
from playwright.sync_api import sync_playwright
import os as _o, sys as _s; _R = _o.path.dirname(_o.path.dirname(_o.path.abspath(__file__))); _s.path.insert(0, _R); _o.chdir(_R); _o.makedirs('shots', exist_ok=True)
from serve import site_url, GPU
url = site_url()
with sync_playwright() as p:
    b = p.chromium.launch(**GPU)
    for dev, vp in (("laptop", dict(viewport={"width": 1440, "height": 900})), ("phone", dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True))):
        ctx = b.new_context(**vp); ctx.add_init_script("window.__STILL = true;")
        pg = ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        pg.goto(url); pg.wait_for_timeout(800)
        ys = [y for k, y in pg.evaluate("window.__ys()")]
        # a document preview from a stop sign
        pg.evaluate(f"window.scrollTo(0,{ys[4]})"); pg.wait_for_timeout(100); pg.evaluate("window.__snap()")
        pg.click("#world-cup .chip"); pg.wait_for_timeout(400)
        pg.screenshot(path=f"shots/ui_{dev}_doc.png")
        print(dev, "dialog open:", pg.evaluate("document.querySelector('#viewer').open"), "focused:", pg.evaluate("document.activeElement.className"))
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
        print(dev, "closed:", not pg.evaluate("document.querySelector('#viewer').open"), "focus back on:", pg.evaluate("document.activeElement.textContent.trim().slice(0,30)"))
        # a photo set, from the 3D frame at Brisbane Marathon
        pg.evaluate(f"window.scrollTo(0,{ys[3]})"); pg.wait_for_timeout(100); pg.evaluate("window.__snap()")
        xy = pg.evaluate("window.__where('board:marathon-photo')")
        pg.mouse.click(xy[0], xy[1]); pg.wait_for_timeout(400)
        print(dev, "board click opened:", pg.evaluate("document.querySelector('#viewer').open"), pg.evaluate("document.querySelector('#v-title').textContent"))
        pg.screenshot(path=f"shots/ui_{dev}_photos.png")
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
        # the Work page
        pg.evaluate("location.hash = '#work'"); pg.wait_for_timeout(400)
        print(dev, "work:", pg.evaluate("document.documentElement.classList.contains('in-work')"), "scrollY", pg.evaluate("scrollY"), "sw", pg.evaluate("document.documentElement.scrollWidth"))
        pg.screenshot(path=f"shots/ui_{dev}_work.png", full_page=True)
        pg.click(".w-row[data-open='marathon-photo']"); pg.wait_for_timeout(400)
        pg.screenshot(path=f"shots/ui_{dev}_work_deck.png")
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
        pg.click(".w-back"); pg.wait_for_timeout(400)
        print(dev, "back to ride:", not pg.evaluate("document.documentElement.classList.contains('in-work')"), "scrollY", pg.evaluate("scrollY"), "expected", round(ys[3]))
        print(dev, "errors:", errs[:4])
        ctx.close()
    b.close()
