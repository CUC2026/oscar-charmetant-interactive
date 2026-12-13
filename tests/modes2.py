import pathlib
from playwright.sync_api import sync_playwright
import os as _o, sys as _s; _R = _o.path.dirname(_o.path.dirname(_o.path.abspath(__file__))); _s.path.insert(0, _R); _o.chdir(_R); _o.makedirs('shots', exist_ok=True)
from serve import site_url, GPU
url = site_url()
with sync_playwright() as p:
    b = p.chromium.launch(**GPU)
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce"); ctx.add_init_script("window.__STILL = true;")
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(url); pg.wait_for_timeout(800)
    ys = [y for k, y in pg.evaluate("window.__ys()")]
    for name, y in (("rm_a0", ys[0]), ("rm_a05", ys[0] + (ys[1]-ys[0])*0.5), ("rm_a1", ys[1]), ("rm_a5", ys[5])):
        pg.evaluate(f"window.scrollTo(0,{y})"); pg.wait_for_timeout(80); pg.evaluate("window.__snap()"); pg.wait_for_timeout(200)
        pg.screenshot(path=f"shots/{name}.png")
    print("reduced motion errors:", errs[:3])
    b.close()
    b = p.chromium.launch(args=["--disable-webgl", "--disable-3d-apis"])
    for name, vp in (("flat_laptop", {"width": 1440, "height": 900}), ("flat_phone", {"width": 390, "height": 844})):
        pg = b.new_page(viewport=vp); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(url); pg.wait_for_timeout(900)
        print(name, "flat:", pg.evaluate("document.documentElement.classList.contains('flat')"), "sw", pg.evaluate("document.documentElement.scrollWidth"), "chips:", pg.evaluate("document.querySelectorAll('.ev .chip').length"), "errors:", errs[:3])
        pg.screenshot(path=f"shots/{name}_0.png")
        pg.click(".depart .chip[data-open='resume']"); pg.wait_for_timeout(300)
        print("  viewer in flat mode:", pg.evaluate("document.querySelector('#viewer').open"))
        pg.screenshot(path=f"shots/{name}_viewer.png"); pg.keyboard.press("Escape")
        pg.evaluate("location.hash = '#work-photos'"); pg.wait_for_timeout(400)
        print("  work page in flat mode:", pg.evaluate("document.documentElement.classList.contains('in-work')"), "at Photos:", round(pg.evaluate("document.querySelector('#work-photos').getBoundingClientRect().top")))
    b.close()
