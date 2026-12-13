import sys, pathlib
from playwright.sync_api import sync_playwright
import os as _o, sys as _s; _R = _o.path.dirname(_o.path.dirname(_o.path.abspath(__file__))); _s.path.insert(0, _R); _o.chdir(_R); _o.makedirs('shots', exist_ok=True)
from serve import site_url, GPU
url = site_url()
init = """
window.__sndLog = [];
window.__acs = [];
const AC0 = window.AudioContext;
window.AudioContext = class extends AC0 { constructor(...a) { super(...a); window.__acs.push(this); } };
let nOsc = 0; const co = AC0.prototype.createOscillator; AC0.prototype.createOscillator = function () { nOsc++; return co.call(this); }; window.__nOsc = () => nOsc;
"""
with sync_playwright() as p:
    b = p.chromium.launch(**{**GPU, "args": GPU["args"] + ["--autoplay-policy=user-gesture-required"]})
    ctx = b.new_context(viewport={"width": 1440, "height": 900})
    ctx.add_init_script(init)
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(url); pg.wait_for_timeout(1500)
    print("before:", pg.evaluate("window.__acs.length"), pg.evaluate("[...document.querySelectorAll('[data-sound]')].map(b => b.getAttribute('aria-pressed'))"))
    pg.click(".depart [data-sound]"); pg.wait_for_timeout(1200)
    print("after click:", pg.evaluate("window.__acs.map(a => a.state)"), pg.evaluate("[...document.querySelectorAll('[data-sound]')].map(b => b.getAttribute('aria-pressed') + ':' + (b.querySelector('.snd-l') ? b.querySelector('.snd-l').textContent : b.getAttribute('aria-label')))"), "saved:", pg.evaluate("localStorage.getItem('oc-sound')"))
    n0 = pg.evaluate("window.__nOsc()"); pg.wait_for_timeout(2000); n1 = pg.evaluate("window.__nOsc()")
    print("oscillators started in 2 s of music:", n1 - n0)
    # board (scroll), wait for the doors and the button, start the ride: the chime and the long horn should fire
    pg.mouse.move(900, 500); pg.mouse.wheel(0, 300)
    pg.wait_for_selector("#go:not([hidden])", timeout=20000)
    pg.click("#go button")
    pg.wait_for_function("window.__phase() === 'done'", timeout=20000)
    pg.wait_for_timeout(5500)
    print("sound events:", pg.evaluate("window.__sndLog"))
    print("bar:", pg.evaluate("document.querySelector('.state').textContent + ' | ' + document.querySelector('.name').textContent"))
    pg.click(".bar [data-sound]"); pg.wait_for_timeout(1200)
    print("after bar toggle:", pg.evaluate("window.__acs.map(a => a.state)"), "saved:", pg.evaluate("localStorage.getItem('oc-sound')"), pg.evaluate("document.querySelector('.bar [data-sound]').getAttribute('aria-label')"))
    # a return visit with sound saved on: it comes back on the first tap
    pg.evaluate("localStorage.setItem('oc-sound', 'on')"); pg.reload(); pg.wait_for_timeout(1500)
    print("return visit before tap:", pg.evaluate("window.__acs.map(a => a.state)"))
    pg.mouse.click(700, 700); pg.wait_for_timeout(800)
    print("return visit after tap:", pg.evaluate("window.__acs.map(a => a.state)"), pg.evaluate("document.querySelector('.bar [data-sound]').getAttribute('aria-pressed')"))
    print("errors:", errs[:5])
    b.close()
