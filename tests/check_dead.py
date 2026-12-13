import sys
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__))))
from serve import site_url
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for w, h in [(2576, 1124), (1920, 1080), (1440, 900), (1280, 800), (1024, 700)]:
        pg = b.new_page(viewport={"width": w, "height": h}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(site_url()); pg.wait_for_timeout(1500); pg.evaluate("window.__board()")
        ys = pg.evaluate("window.__ys()"); pg.evaluate(f"scrollTo(0,{ys[-1][1]})"); pg.wait_for_timeout(1500)
        pg.evaluate("document.getElementById('nudge').hidden = true"); pg.evaluate("window.__cliff(0,'black')"); pg.wait_for_timeout(2500)
        r = pg.evaluate("""(() => { const R = id => { const e = document.querySelector(id); const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
          const ov = document.getElementById('overview'); const boxes = [['ov', R('#overview')], ['act', R('#act')], ['sign', R('.end .sign')], ['ask', R('#askai-end')]];
          const over = []; for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i][1], c = boxes[j][1]; if (Math.min(a[2], c[2]) - Math.max(a[0], c[0]) > 2 && Math.min(a[3], c[3]) - Math.max(a[1], c[1]) > 2) over.push(boxes[i][0] + 'X' + boxes[j][0]); }
          return { ov: R('#overview'), act: R('#act'), scrolls: ov.scrollHeight > ov.clientHeight + 2, over }; })()""")
        print(w, h, r, errs); pg.screenshot(path=f'/tmp/dead_{w}.png'); pg.close()
    b.close()
