import sys
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__))))
from serve import site_url
from playwright.sync_api import sync_playwright
JS = r"""() => {
  const sel = 'button, a, .chip, h1, h2, h3, p, li, .goal, .ringcap, .toast, .nudge, .runbar, .ticket, .act, .sign';
  const vis = e => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return null;
    for (let x = e; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.15) return null; if (x.classList.contains('sr-only')) return null; }
    return r; };
  const els = [...document.querySelectorAll(sel)].map(e => [e, vis(e)]).filter(x => x[1]);
  const out = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
    const [a, ra] = els[i], [b, rb] = els[j];
    if (a.contains(b) || b.contains(a)) continue;
    const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
    if (ox > 3 && oy > 3) {
      // ignore elements stacked inside the same small widget (e.g. a label and its glyph)
      const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/)[0] : '')) + ' "' + (e.textContent || '').trim().slice(0, 24) + '"';
      out.push(name(a) + '  X  ' + name(b));
    }
  }
  return out;
}"""
STATES = ['hero', 'stop', 'contact', 'ready', 'fly', 'black', 'work', 'about']
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    for name, vp in [('laptop', dict(viewport={"width": 1280, "height": 800})), ('phone', dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True))]:
        pg = b.new_page(**vp); pg.goto(site_url()); pg.wait_for_timeout(2500)
        def check(state):
            pg.wait_for_timeout(1800); r = pg.evaluate(JS); pg.screenshot(path=f'/tmp/ov_{name}_{state}.png')
            print(f'{name:6} {state:8}', 'ok' if not r else r[:8])
        check('hero')
        pg.evaluate("window.__board()"); ys = pg.evaluate("window.__ys()")
        pg.evaluate(f"scrollTo(0,{ys[3][1]})"); check('stop')
        pg.evaluate(f"scrollTo(0,{ys[-1][1]})"); check('contact')
        pg.evaluate("window.__cliff(1,'ready')"); check('ready')
        pg.evaluate("window.__cliff(0,'fly',40,0)"); check('fly')
        pg.evaluate("document.getElementById('nudge').hidden = true")
        pg.evaluate("document.getElementById('nudge').hidden = true"); pg.evaluate("window.__cliff(0,'black')"); pg.wait_for_timeout(1500); check('black')
        pg.evaluate("location.hash='#work'"); check('work')
        pg.goto(site_url().rsplit('/', 1)[0] + '/about.html'); check('about')
        pg.close()
    b.close()
