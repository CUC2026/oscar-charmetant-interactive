import sys
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__))))
from serve import site_url
from playwright.sync_api import sync_playwright
JS = """(() => { const t = document.getElementById('ticket'), s = getComputedStyle(t); if (+s.opacity < 0.1 || s.display === 'none' || s.visibility === 'hidden') return 'hidden';
  const tr = t.getBoundingClientRect(); if (tr.right < 0 || tr.left > innerWidth || tr.bottom < 0 || tr.top > innerHeight) return 'offscreen';
  const hits = [...document.querySelectorAll('button, a, .nudge, #nudge, .act, .runbar, .toast')].filter(e => { if (t.contains(e)) return false; const r = e.getBoundingClientRect(); if (r.width < 2) return false;
    for (let x = e; x && x !== document.body; x = x.parentElement) { const cs = getComputedStyle(x); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.1 || x.hidden) return false; }
    return Math.min(r.right, tr.right) - Math.max(r.left, tr.left) > 2 && Math.min(r.bottom, tr.bottom) - Math.max(r.top, tr.top) > 2; }).map(e => (e.id || e.className || e.tagName) + ':' + (e.textContent || '').trim().slice(0, 18));
  return hits.length ? hits : 'ok'; })()"""
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for w, h, mob in [(1024, 700, 0), (1024, 768, 0), (1280, 720, 0), (1280, 800, 0), (1366, 768, 0), (1440, 900, 0), (1536, 864, 0), (1920, 1080, 0), (900, 700, 0), (820, 1180, 1), (390, 844, 1), (375, 667, 1)]:
        kw = dict(viewport={"width": w, "height": h}); 
        if mob: kw.update(is_mobile=True, has_touch=True)
        pg = b.new_page(**kw); pg.goto(site_url()); pg.wait_for_timeout(1500); pg.evaluate("window.__board()")
        ys = pg.evaluate("window.__ys()"); out = []
        for label, y in [('stop4', ys[4][1]), ('today', ys[8][1] if len(ys) > 8 else ys[-2][1]), ('end', ys[-1][1])]:
            pg.evaluate(f"scrollTo(0,{y})"); pg.wait_for_timeout(2000); pg.evaluate('window.__avoid()'); pg.wait_for_timeout(1600); pg.evaluate('window.__avoid()'); pg.wait_for_timeout(900); out.append((label, pg.evaluate(JS)))
        for mode in ["window.__cliff(1,'walk')", "window.__cliff(1,'ready')", "window.__cliff(0,'black')"]:
            pg.evaluate(mode); pg.wait_for_timeout(2000); pg.evaluate('window.__avoid()'); pg.wait_for_timeout(1600); pg.evaluate('window.__avoid()'); pg.wait_for_timeout(900); out.append((mode.split("'")[1], pg.evaluate(JS)))
        bad = [o for o in out if o[1] not in ('ok', 'hidden', 'offscreen')]
        print(w, h, 'ALL OK' if not bad else bad)
        if bad: pg.screenshot(path=f'/tmp/tkb_{w}x{h}.png')
        pg.close()
    b.close()
