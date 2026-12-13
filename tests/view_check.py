"""Open the preview window for a few items and the Work page, on laptop and phone, and screenshot them."""
import sys
from playwright.sync_api import sync_playwright
import os as _o, sys as _s; _R = _o.path.dirname(_o.path.dirname(_o.path.abspath(__file__))); _s.path.insert(0, _R); _o.chdir(_R); _o.makedirs('shots', exist_ok=True)
from serve import site_url, GPU
with sync_playwright() as p:
    b = p.chromium.launch(**GPU)
    for dev, vp in [("laptop", dict(viewport={"width": 1440, "height": 900})), ("phone", dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True))]:
        ctx = b.new_context(**vp); pg = ctx.new_page(); errs = []
        pg.add_init_script("window.__STILL = true;")
        pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" else None)
        pg.goto(site_url()); pg.wait_for_timeout(2500)
        for item in ["worldcup-photo", "resume", "selected-photos"]:
            pg.evaluate(f"document.querySelector('[data-open=\"{item}\"]') ? document.querySelector('[data-open=\"{item}\"]').click() : null")
            pg.wait_for_timeout(200)
            if not pg.evaluate("!!document.querySelector('dialog[open]')"):
                # not on a sign: open through the Work page route
                pg.evaluate(f"location.hash = '#work'"); pg.wait_for_timeout(400)
                pg.click(f".w-row[data-open='{item}']"); pg.wait_for_timeout(300)
            pg.wait_for_timeout(1500)
            info = pg.evaluate("(() => { const d = document.querySelector('dialog[open]'); if (!d) return 'no dialog'; const imgs = [...d.querySelectorAll('img')]; return { title: d.querySelector('h2,h3') && d.querySelector('h2,h3').textContent, imgs: imgs.length, loaded: imgs.filter(i => i.complete && i.naturalWidth).length }; })()")
            print(dev, item, info)
            pg.screenshot(path=f"shots/view_{dev}_{item}.png")
            pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
        pg.evaluate("location.hash = '#work'"); pg.wait_for_timeout(600)
        pg.screenshot(path=f"shots/work_{dev}.png", full_page=True)
        print(dev, "errors:", errs[:5])
        ctx.close()
    b.close()
