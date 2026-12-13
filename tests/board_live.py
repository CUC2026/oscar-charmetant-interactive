"""Run the real opening on the clock: scroll to board, wait for the button, start the ride, check the hand-off."""
import sys, time
from playwright.sync_api import sync_playwright
import os as _o, sys as _s; _R = _o.path.dirname(_o.path.dirname(_o.path.abspath(__file__))); _s.path.insert(0, _R); _o.chdir(_R); _o.makedirs('shots', exist_ok=True)
from serve import site_url, GPU
dev = sys.argv[1] if len(sys.argv) > 1 else "laptop"
how = sys.argv[2] if len(sys.argv) > 2 else "wheel"
vp = {"laptop": dict(viewport={"width": 1280, "height": 800}), "phone": dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)}[dev]
with sync_playwright() as p:
    b = p.chromium.launch(**GPU)
    ctx = b.new_context(**vp); pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:300])); pg.on("console", lambda m: errs.append(m.text[:300]) if m.type == "error" else None)
    pg.goto(site_url()); pg.wait_for_timeout(3500)
    st = lambda: pg.evaluate("[window.__phase(), Math.round(scrollY), document.documentElement.classList.contains('locked'), !document.getElementById('go').hidden, document.querySelector('.state').textContent + ' | ' + document.querySelector('.name').textContent, document.getElementById('nudge').classList.contains('in') ? document.getElementById('nudge').innerText.replace(/\\s+/g, ' ') : '-']")
    print("start", st())
    pg.screenshot(path=f"shots/live_nudge_{dev}.png")
    if how == "wheel":
        pg.mouse.move(700, 500); pg.mouse.wheel(0, 300); pg.wait_for_timeout(300); pg.mouse.wheel(0, 900)
    elif how == "touch":
        pg.evaluate("""() => { const t = (type, y) => { const touch = new Touch({identifier: 1, target: document.body, clientX: 200, clientY: y}); document.body.dispatchEvent(new TouchEvent(type, {touches: type === 'touchend' ? [] : [touch], changedTouches: [touch], bubbles: true, cancelable: true})); }; t('touchstart', 600); t('touchmove', 560); t('touchmove', 500); t('touchend', 500); }""")
    elif how == "key":
        pg.keyboard.press("ArrowDown")
    pg.wait_for_timeout(400); print("after input", st())
    t0 = time.time()
    while time.time() - t0 < 14:
        s = st()
        if s[3]: break
        pg.wait_for_timeout(250)
    print(f"button after {time.time() - t0:.1f}s", st(), "focused:", pg.evaluate("document.activeElement && document.activeElement.closest && !!document.activeElement.closest('#go')"))
    pg.screenshot(path=f"shots/live_go_{dev}.png")
    pg.wait_for_timeout(900)
    if how == "key": pg.keyboard.press("Enter")
    elif how == "touch": pg.tap("#go button")
    else: pg.click("#go button")
    pg.wait_for_timeout(300); print("launched", st())
    t0 = time.time()
    while time.time() - t0 < 12:
        if st()[0] == "done": break
        pg.wait_for_timeout(250)
    print(f"done after {time.time() - t0:.1f}s", st())
    pg.wait_for_timeout(4200); print("after the auto ride", st())
    pg.screenshot(path=f"shots/live_ride_{dev}.png")
    pg.mouse.wheel(0, 500); pg.wait_for_timeout(1500); print("user scroll works", st())
    print("errors:", errs[:6])
    b.close()
