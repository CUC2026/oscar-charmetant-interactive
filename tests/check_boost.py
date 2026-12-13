import sys
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__))))
from serve import site_url
from playwright.sync_api import sync_playwright
S = "[window.__clState().v.toFixed(1), getComputedStyle(document.getElementById('boostfx')).opacity]"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    for name, vp in [('laptop', dict(viewport={"width": 1280, "height": 800})), ('phone', dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True))]:
        pg = b.new_page(**vp); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(site_url()); pg.wait_for_timeout(1500); pg.evaluate("window.__board()")
        ys = pg.evaluate("window.__ys()"); pg.evaluate(f"scrollTo(0,{ys[-1][1]})"); pg.wait_for_timeout(1500)
        pg.evaluate("window.__cliff(0,'fly',100,0)"); pg.wait_for_timeout(2500)
        print(name, 'cruise    ', pg.evaluate(S))
        if name == 'laptop':
            pg.keyboard.down(' '); pg.wait_for_timeout(3500); print(name, 'space held', pg.evaluate(S)); pg.screenshot(path=f'/tmp/boost_laptop.png')
            pg.keyboard.up(' '); pg.wait_for_timeout(4000); print(name, 'released  ', pg.evaluate(S))
            pg.mouse.move(640, 400); pg.mouse.down(); pg.wait_for_timeout(2500); print(name, 'mouse held', pg.evaluate(S)); pg.mouse.up(); pg.wait_for_timeout(3500)
            for k in range(14): pg.mouse.wheel(0, 120); pg.wait_for_timeout(200)
            print(name, 'scrolling ', pg.evaluate(S))
        else:
            pg.evaluate("""(() => { const t = new Touch({identifier: 1, target: document.body, clientX: 195, clientY: 500});
              document.body.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, pointerType: 'touch', clientX: 195, clientY: 500})); })()""")
            pg.wait_for_timeout(3000); print(name, 'finger held', pg.evaluate(S)); pg.screenshot(path=f'/tmp/boost_phone.png')
            pg.evaluate("document.body.dispatchEvent(new PointerEvent('pointerup', {bubbles: true, pointerType: 'touch'}))"); pg.wait_for_timeout(4000); print(name, 'released  ', pg.evaluate(S))
        print(name, 'errors', errs); pg.close()
    b.close()
