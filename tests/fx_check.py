import pathlib
from playwright.sync_api import sync_playwright
import os as _o, sys as _s; _R = _o.path.dirname(_o.path.dirname(_o.path.abspath(__file__))); _s.path.insert(0, _R); _o.chdir(_R); _o.makedirs('shots', exist_ok=True)
from serve import site_url, GPU
url = site_url()
with sync_playwright() as p:
    b = p.chromium.launch(**GPU)
    ctx = b.new_context(viewport={"width": 1440, "height": 900}); ctx.add_init_script("window.__STILL = true;")
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(url); pg.wait_for_timeout(800)
    ys = [y for k, y in pg.evaluate("window.__ys()")]
    pg.evaluate(f"window.scrollTo(0, {ys[3]})"); pg.wait_for_timeout(100); pg.evaluate("window.__snap(1, 4000, 0)")
    pg.evaluate("window.__run(50)")
    print("finish tap:", pg.evaluate("window.__tap(835, 300)"))
    for k, ms in enumerate([150, 450, 350, 500]):
        pg.evaluate(f"window.__run({ms})"); pg.wait_for_timeout(120)
        pg.screenshot(path=f"shots/fx_marathon_{k}.png", clip={"x": 480, "y": 60, "width": 760, "height": 460})
    pg.evaluate(f"window.scrollTo(0, {ys[4]})"); pg.wait_for_timeout(100); pg.evaluate("window.__snap(1, 4000, 0)")
    print("nyc tap:", pg.evaluate("window.__tap(1000, 300)"))
    pg.evaluate("window.__run(800)"); pg.wait_for_timeout(100)
    pg.screenshot(path="shots/fx_nyc.png", clip={"x": 560, "y": 60, "width": 880, "height": 460})
    print("errors:", errs[:4])
    b.close()
