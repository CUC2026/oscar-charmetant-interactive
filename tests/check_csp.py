import sys
import os as _o, sys as _s; _R = _o.path.dirname(_o.path.dirname(_o.path.abspath(__file__))); _s.path.insert(0, _R); _o.chdir(_R); _o.makedirs('shots', exist_ok=True)
from serve import site_url, GPU
from playwright.sync_api import sync_playwright
CSP = "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; media-src 'self' blob: data:"
with sync_playwright() as p:
    b = p.chromium.launch(**GPU)
    ctx = b.new_context(viewport={"width": 800, "height": 600}); ctx.add_init_script("window.__STILL = true;")
    def h(route):
        r = route.fetch(); hd = dict(r.headers); hd['content-security-policy'] = CSP
        route.fulfill(response=r, headers=hd)
    ctx.route("**/index.html", h)
    pg = ctx.new_page(); logs = []
    pg.on('console', lambda m: m.type in ('warning', 'error') and logs.append(m.text[:160]))
    pg.goto(site_url()); pg.wait_for_timeout(2500)
    ys = pg.evaluate("window.__ys()"); pg.evaluate("window.__board()"); pg.evaluate(f"scrollTo(0,{ys[-1][1]})"); pg.wait_for_timeout(100); pg.evaluate("window.__cliff(0,'walk')")
    pg.add_style_tag(content='main,.bar,#goals{display:none!important}')
    pg.evaluate("window.__view(85, 0.44, 92, 40, -30, 260, 60)"); pg.wait_for_timeout(300); pg.screenshot(path=f'shots/csp_vista.png')
    print('wasm:', pg.evaluate("WebAssembly.compile(new Uint8Array([0,97,115,109,1,0,0,0])).then(()=>'allowed',e=>'blocked: '+e.message.slice(0,60))"))
    print('\n'.join(l for l in logs if 'GPU stall' not in l)[:1500]); b.close()
