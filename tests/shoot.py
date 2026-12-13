"""python3 shoot.py laptop|phone|tablet [names...]
names: b<ub>[g][d<doors>] the opening held at ub (0 = sign, 0.66 = seated, 1 = done); g shows the button
       a<i> anchor i after boarding (0 = the first station, 1 = first stop...), a<i>.<f> part way to the next anchor,
       optional :<speed> suffix to render as if the train were moving; 'end' = last anchor."""
import sys, json, pathlib, time
from playwright.sync_api import sync_playwright
import os as _o, sys as _s; _R = _o.path.dirname(_o.path.dirname(_o.path.abspath(__file__))); _s.path.insert(0, _R); _o.chdir(_R); _o.makedirs('shots', exist_ok=True)
from serve import site_url, GPU

root = pathlib.Path(__file__).parent
url = site_url()
shots = root / "shots"; shots.mkdir(exist_ok=True)
devices = {
    "laptop": dict(viewport={"width": 1440, "height": 900}, device_scale_factor=1),
    "phone": dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True),
    "tablet": dict(viewport={"width": 768, "height": 1024}, device_scale_factor=1, is_mobile=True, has_touch=True),
    "wide": dict(viewport={"width": 1920, "height": 1080}, device_scale_factor=1),
}
dev = sys.argv[1]; names = sys.argv[2:]
with sync_playwright() as p:
    b = p.chromium.launch(**GPU)
    ctx = b.new_context(**devices[dev])
    ctx.add_init_script("window.__STILL = true;")
    page = ctx.new_page()
    errors, requests = [], []
    page.on("console", lambda m: errors.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on("request", lambda r: requests.append(r.url) if not r.url.startswith(("file:", "data:", "blob:", "http://127.0.0.1")) else None)
    t0 = time.time()
    page.goto(url, wait_until="load"); page.wait_for_timeout(500)
    print("load", round(time.time() - t0, 1), "s")
    info = page.evaluate("() => ({flat: document.documentElement.classList.contains('flat'), sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, ys: window.__ys ? window.__ys() : []})")
    ys = [y for k, y in info["ys"]]
    print(json.dumps({"flat": info["flat"], "sw": info["sw"], "cw": info["cw"], "anchors": len(ys)}))
    for n in names:
        spd = 0
        if ":" in n: n, s = n.split(":"); spd = float(s)
        if n.startswith("cl_"):
            parts = n.split("_")[1:]; mode = parts[0]; c = float(parts[1]) if len(parts) > 1 else 1; d = float(parts[2]) if len(parts) > 2 else 0; st = float(parts[3]) if len(parts) > 3 else 0
            page.evaluate("window.__board()"); page.evaluate(f"window.scrollTo({{top: {ys[-1]}, behavior: 'instant'}})"); page.wait_for_timeout(80)
            if mode == 'fly': calls = page.evaluate(f"window.__cliff(1, 'fly', {c}, {d})")
            else: calls = page.evaluate(f"window.__cliff({c}, '{mode}')")
            page.wait_for_timeout(650)
            out = shots / f"{dev}_{n}.png"; page.screenshot(path=str(out))
            print(out.name, "calls", calls, page.evaluate("JSON.stringify(window.__clState())")); continue
        if n.startswith("b"):
            import re as _re
            m = _re.match(r"b([0-9.]+)(g?)(?:d([0-9.]+))?$", n)
            ub, go, doors = float(m.group(1)), bool(m.group(2)), m.group(3)
            page.evaluate(f"window.__board({ub}, {doors if doors is not None else 'undefined'}, {str(go).lower()})")
            y = 0
        else:
            page.evaluate("window.__board()")
            if n == "end": y = ys[-1]
            else:
                v = float(n[1:]); i = int(v); f = v - i
                y = ys[i] + (ys[i + 1] - ys[i]) * f if f else ys[i]
        page.evaluate(f"window.scrollTo({{top: {y}, behavior: 'instant'}})"); page.wait_for_timeout(80)
        calls = page.evaluate(f"window.__snap(1, 4000, {spd})")
        page.wait_for_timeout(650)
        out = shots / f"{dev}_{n}{'_v' + str(int(spd)) if spd else ''}.png"
        page.screenshot(path=str(out))
        bar = page.evaluate("() => document.querySelector('.state').textContent + ' | ' + document.querySelector('.name').textContent")
        print(out.name, "calls", calls, "|", bar)
    print("errors:", errors[:12])
    print("external:", requests[:5])
    b.close()
