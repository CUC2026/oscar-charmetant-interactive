import sys, json
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__))))
from serve import site_url
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    for vp in [dict(viewport={"width": 1280, "height": 800}), dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)]:
        pg = b.new_page(**vp); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(site_url()); pg.wait_for_timeout(1500); pg.evaluate("window.__board()")
        ys = pg.evaluate("window.__ys()"); pg.evaluate(f"scrollTo(0,{ys[-1][1]})"); pg.wait_for_timeout(1500)
        res = []
        for d in [20, 120, 200, 260]:
            pg.evaluate(f"window.__cliff(0,'fly',{d},0)"); pg.wait_for_timeout(2500)
            boxes = pg.evaluate("""[...document.querySelectorAll('#ringcaps .ringcap')].filter(e => +e.style.opacity > 0.3).map(e => { const r = e.getBoundingClientRect(); return [e.querySelector('b').textContent, Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom), e.style.getPropertyValue('--lift')]; })""")
            ov = [(a[0], c[0]) for i, a in enumerate(boxes) for c in boxes[i+1:] if a[1] < c[3] and a[3] > c[1] and a[2] < c[4] and a[4] > c[2]]
            res.append((d, boxes, 'OVERLAP' if ov else 'ok'))
            pg.screenshot(path=f"/tmp/capl_{vp['viewport']['width']}_{d}.png")
        for r in res: print(vp['viewport']['width'], r)
        print('errors', errs); pg.close()
    b.close()
