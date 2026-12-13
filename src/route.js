import * as THREE from 'three';

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (u) => u * u * (3 - 2 * u);
export const smoother = (u) => u * u * u * (u * (u * 6 - 15) + 10);
export const near = (d, r) => 1 - smooth(clamp(Math.abs(d) / r, 0, 1));
export const rand = (seed) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

// Lines run side by side down one corridor: business on the left of travel, sport in the middle, camera on the right.
export const COLOR = { s: 0x00933c, b: 0xff6319, c: 0x0039a6 };
export const OFF = { b: 1.05, s: 0, c: -1.05 };
export const STRIPE_W = 0.62, STRIPE_H = 0.08;

// A winding route of straights and 45 or 90 degree bends. Plan coordinates: x east, y north; world z = -y.
const TURN_R = 3.2;
const CMDS = [['F', 34], ['T', -45], ['F', 13], ['T', 45], ['F', 20], ['T', 90], ['F', 16], ['T', -45], ['F', 17], ['T', -45], ['F', 21],
  ['T', -90], ['F', 15], ['T', 45], ['F', 19], ['T', -45], ['F', 14], ['T', -90], ['F', 22], ['T', 45], ['F', 16], ['T', 90], ['F', 18], ['T', -45], ['F', 22]];
export const STOPS = [12, 31, 45.5, 66, 89, 108.5, 130, 152, 172, 190, 214, 235, 257, 281];
export const OPEN = { s: 0.3, b: 31, c: 172 };
export const RIVER_S = 21.5;

function makeRoute(cmds) {
  const segs = [];
  let x = 0, y = 0, h = 0, s = 0;
  for (const c of cmds) {
    if (c[0] === 'F') {
      segs.push({ k: 0, s0: s, L: c[1], x, y, h });
      x += Math.cos(h) * c[1]; y += Math.sin(h) * c[1]; s += c[1];
    } else {
      const a = c[1] * Math.PI / 180, r = TURN_R, d = Math.sign(a);
      const cx = x - Math.sin(h) * r * d, cy = y + Math.cos(h) * r * d, L = Math.abs(a) * r;
      segs.push({ k: 1, s0: s, L, cx, cy, r, h0: h, d });
      h += a; x = cx + Math.sin(h) * r * d; y = cy - Math.cos(h) * r * d; s += L;
    }
  }
  const total = s;
  function at(q) {
    q = clamp(q, 0, total);
    let g = segs[segs.length - 1];
    for (const t of segs) { if (q <= t.s0 + t.L) { g = t; break; } }
    const u = q - g.s0;
    if (g.k === 0) return { x: g.x + Math.cos(g.h) * u, y: g.y + Math.sin(g.h) * u, tx: Math.cos(g.h), ty: Math.sin(g.h) };
    const th = g.h0 + g.d * u / g.r;
    return { x: g.cx + Math.sin(th) * g.r * g.d, y: g.cy - Math.cos(th) * g.r * g.d, tx: Math.cos(th), ty: Math.sin(th) };
  }
  return { total, at };
}
export const R = makeRoute(CMDS);

export function pose(q, off, yy, out) { const p = R.at(q); return out.set(p.x - p.ty * off, yy, -(p.y + p.tx * off)); }

// Samples of the centre line, for keeping scenery off the tracks.
const SAMPLES = [];
for (let q = 0; q <= R.total; q += 0.75) { const p = R.at(q); SAMPLES.push(p.x, p.y); }
export function routeDist(px, py) {
  let best = Infinity;
  for (let i = 0; i < SAMPLES.length; i += 2) {
    const dx = SAMPLES[i] - px, dy = SAMPLES[i + 1] - py, d = dx * dx + dy * dy;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

// Flat ribbons along the route, built segment by segment so they can be drawn on progressively.
export function ribbonGeo(parts, h, w, topOnly, y0 = 0) {
  const pos = [], nor = [];
  const quad = (A0, B0, A1, B1, N) => { pos.push(...A0, ...B0, ...A1, ...B0, ...B1, ...A1); for (let k = 0; k < 6; k++) nor.push(...N); };
  let meta = null;
  const top = y0 + h;
  for (const [off, a, b] of parts) {
    const n = Math.max(2, Math.ceil((b - a) / 0.2) + 1);
    const P = [];
    for (let i = 0; i < n; i++) {
      const q = a + (b - a) * i / (n - 1), p = R.at(q), nx = -p.ty, ny = p.tx;
      const cx = p.x + nx * off, cy = p.y + ny * off;
      P.push({ lx: cx + nx * w / 2, ly: cy + ny * w / 2, rx: cx - nx * w / 2, ry: cy - ny * w / 2, nx, ny, tx: p.tx, ty: p.ty });
    }
    for (let i = 0; i < n - 1; i++) {
      const o = P[i], p = P[i + 1];
      quad([o.lx, top, -o.ly], [o.rx, top, -o.ry], [p.lx, top, -p.ly], [p.rx, top, -p.ry], [0, 1, 0]);
      if (!topOnly) {
        quad([o.lx, y0, -o.ly], [o.lx, top, -o.ly], [p.lx, y0, -p.ly], [p.lx, top, -p.ly], [o.nx, 0, -o.ny]);
        quad([o.rx, top, -o.ry], [o.rx, y0, -o.ry], [p.rx, top, -p.ry], [p.rx, y0, -p.ry], [-o.nx, 0, o.ny]);
      }
    }
    if (!topOnly) {
      const f = P[0], l = P[n - 1];
      const cap = (p0, p1, p2, p3, N) => { pos.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3); for (let k = 0; k < 6; k++) nor.push(...N); };
      cap([l.rx, y0, -l.ry], [l.lx, y0, -l.ly], [l.lx, top, -l.ly], [l.rx, top, -l.ry], [l.tx, 0, -l.ty]);
      cap([f.lx, y0, -f.ly], [f.rx, y0, -f.ry], [f.rx, top, -f.ry], [f.lx, top, -f.ly], [-f.tx, 0, f.ty]);
    }
    if (!meta) meta = { a, b, step: (b - a) / (n - 1), per: topOnly ? 6 : 18, segs: n - 1 };
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.userData = meta;
  return g;
}
export function revealTo(mesh, q) {
  const m = mesh.geometry.userData, count = mesh.geometry.attributes.position.count;
  if (q >= m.b) { mesh.geometry.setDrawRange(0, count); mesh.visible = true; return; }
  const k = clamp(Math.floor((q - m.a) / m.step), 0, m.segs);
  mesh.visible = k > 0;
  mesh.geometry.setDrawRange(0, k * m.per);
}
export function stadiumShape(span, r, depth) {
  const s = new THREE.Shape(), hx = span / 2;
  s.moveTo(-hx, -r); s.lineTo(hx, -r); s.absarc(hx, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(-hx, r); s.absarc(-hx, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 28 });
  g.rotateX(-Math.PI / 2);
  return g;
}
