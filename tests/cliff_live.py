"""Ride to the end on the clock: stamps, the clifftop prompt, walking by wheel or swipe, the glider, the flight, the fade, and back."""
import sys, time
from playwright.sync_api import sync_playwright
import os as _o, sys as _s; _R = _o.path.dirname(_o.path.dirname(_o.path.abspath(__file__))); _s.path.insert(0, _R); _o.chdir(_R); _o.makedirs('shots', exist_ok=True)
from serve import site_url, GPU
dev = sys.argv[1] if len(sys.argv) > 1 else "laptop"
vp = {"laptop": dict(viewport={"width": 1280, "height": 800}), "phone": dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)}[dev]
with sync_playwright() as p:
    b = p.chromium.launch(**GPU)
    ctx = b.new_context(**vp, reduced_motion=("reduce" if "rm" in sys.argv else "no-preference")); pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:300])); pg.on("console", lambda m: errs.append(m.text[:300]) if m.type == "error" else None)
    pg.goto(site_url()); pg.wait_for_timeout(1500)
    pg.evaluate("window.__board()")
    st = lambda: pg.evaluate("""() => ({cl: window.__clState(), bar: document.querySelector('.state').textContent + ' | ' + document.querySelector('.name').textContent,
      nudge: document.getElementById('nudge').classList.contains('in') ? document.getElementById('nudge').innerText.replace(/\\s+/g, ' ') : '-',
      act: !document.getElementById('act').hidden ? [...document.querySelectorAll('#act button:not([hidden])')].map(b => b.innerText).join(' / ') : '-',
      stamps: document.querySelectorAll('.tk-s li.on').length + '/' + document.querySelectorAll('.tk-s li').length, tk: document.documentElement.classList.contains('tk-on'),
      locked: document.documentElement.classList.contains('locked'), fade: document.getElementById('fade').style.opacity, y: Math.round(scrollY)})""")
    ys = [y for k, y in pg.evaluate("window.__ys()")]
    for y in ys[1:-1]:
        pg.evaluate(f"window.scrollTo({{top: {y}, behavior: 'instant'}})"); pg.wait_for_timeout(1100)
    print("at Today", st())
    pg.evaluate(f"window.scrollTo({{top: {ys[-1]}, behavior: 'instant'}})"); pg.wait_for_timeout(3500)
    s = st(); print("at the end", s)
    pg.screenshot(path=f"shots/cl_live_arrive_{dev}.png")
    if dev == "laptop":
        for k in range(14):
            pg.mouse.move(900, 400); pg.mouse.wheel(0, 260); pg.wait_for_timeout(150)
    else:
        for k in range(10):
            pg.evaluate("""() => { const t = (type, x) => { const touch = new Touch({identifier: 1, target: document.body, clientX: x, clientY: 300}); document.body.dispatchEvent(new TouchEvent(type, {touches: type === 'touchend' ? [] : [touch], changedTouches: [touch], bubbles: true, cancelable: true})); }; t('touchstart', 320); t('touchmove', 250); t('touchmove', 150); t('touchend', 150); }""")
            pg.wait_for_timeout(150)
    pg.wait_for_timeout(2500); s = st(); print("walked", s)
    pg.screenshot(path=f"shots/cl_live_walk_{dev}.png")
    pg.screenshot(path=f"shots/cl_live_glider_{dev}.png")
    pg.mouse.move(5, 300); pg.keyboard.press("Enter"); pg.wait_for_timeout(1800); print("equipped", st())
    pg.screenshot(path=f"shots/cl_live_ready_{dev}.png")
    pg.keyboard.down(" "); pg.wait_for_timeout(700); print("running", st()); pg.screenshot(path=f"shots/cl_live_run_{dev}.png")
    t0 = time.time()
    while time.time() - t0 < 4 and st()["cl"]["d"] < st()["cl"]["run"] - 1.2: pg.wait_for_timeout(40)
    pg.keyboard.up(" "); pg.wait_for_timeout(250); print("jumped", st(), pg.evaluate("document.getElementById('toast').textContent"))
    pg.wait_for_timeout(4000); print("flying", st()); pg.screenshot(path=f"shots/cl_live_fly_{dev}.png")
    pg.mouse.wheel(0, 500); pg.wait_for_timeout(200); print("wheel while flying keeps the page still", st()["y"])
    t0 = time.time()
    while time.time() - t0 < 45:
        if st()["cl"]["mode"] == "black": break
        pg.wait_for_timeout(500)
    print(f"black after {time.time() - t0 + 4.5:.1f}s", st()); pg.screenshot(path=f"shots/cl_live_black_{dev}.png")
    pg.click("#act .a2"); pg.wait_for_timeout(800); print("back to the cliff", st())
    if dev == "laptop":
        for k in range(20): pg.mouse.wheel(0, -300); pg.wait_for_timeout(120)
        pg.wait_for_timeout(1500); print("scrolled back up", st())
    print("errors:", errs[:6])
    b.close()
