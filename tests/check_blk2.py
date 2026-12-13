import sys
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__))))
from serve import site_url
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    for name, vp in [('laptop', dict(viewport={"width": 1280, "height": 800})), ('small', dict(viewport={"width": 1280, "height": 680})), ('phone', dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)), ('phone2', dict(viewport={"width": 375, "height": 667}, is_mobile=True, has_touch=True))]:
        pg = b.new_page(**vp); pg.goto(site_url()); pg.wait_for_timeout(1500); pg.evaluate("window.__board()")
        ys = pg.evaluate("window.__ys()"); pg.evaluate(f"scrollTo(0,{ys[-1][1]})"); pg.wait_for_timeout(1500)
        pg.evaluate("document.getElementById('nudge').hidden = true; document.getElementById('ticket').style.display='none'"); pg.evaluate("window.__cliff(0,'black')"); pg.wait_for_timeout(2200); pg.evaluate('window.dispatchEvent(new Event("resize"))'); pg.wait_for_timeout(600)
        r = pg.evaluate("""(() => { const ov = document.getElementById('overview'), boxes = [...document.querySelectorAll('#askai-end, #act button:not([hidden]), .end .sign, #overview')].map(e => [e.id || e.className, e.getBoundingClientRect()]);
          const over = []; for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i][1], c = boxes[j][1]; if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 3 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 3) over.push(boxes[i][0] + ' X ' + boxes[j][0]); }
          const btn = [...document.querySelectorAll('#askai-end a.ai-btn')].map(a => { const r = a.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return h === a; });
          return { overviewScrolls: ov.scrollHeight > ov.clientHeight + 2, overlaps: over, aiButtonsClickable: btn }; })()""")
        print(name, r); pg.screenshot(path=f'/tmp/blk2_{name}.png'); pg.close()
    b.close()
