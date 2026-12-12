// The city around the line: CBD towers inside the loop, Queenslander houses in the suburbs, parks and
// floodlit football fields, a stadium, the Story Bridge and a Ferris wheel on the river, the hills of
// Mt Coot-tha with their TV towers, roads with traffic, and planes overhead. Plan coordinates (x, y)
// become scene coordinates (x, 0, -y), as everywhere else.
import * as THREE from 'three';
import { lerp, clamp, rand } from './route.js';

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const put = (inst, i, x, y, z, rot, sx, sy, sz) => { Q.setFromAxisAngle(UP, rot); M4.compose(P.set(x, y, z), Q, S.set(sx, sy, sz)); inst.setMatrixAt(i, M4); };

export function buildWorld(C) {
  const { scene, T, MAT, env, pool, routeDist, riverPts, riverDist, riverHalf, clear, onStreet, box: bb } = C;
  const rnd = rand(9001);
  const updaters = [];
  const taken = []; // circles kept free: parks, fields, landmarks
  const free = (x, y, r) => clear(x, y, r) && taken.every(c => Math.hypot(c.x - x, c.y - y) > c.r + r);
  const CBD = { x: 95, y: -6, r: 17 };

  // ---------- landmarks first, so the rest stays clear of them ----------
  // Ferris wheel on the river's east bank
  {
    const rp = riverPts[Math.floor(riverPts.length / 2) - 6], x = rp.x + riverHalf + 2.6, y = rp.y;
    taken.push({ x, y, r: 3 });
    const g = new THREE.Group(); g.position.set(x, 0, -y); g.rotation.y = 0.3; scene.add(g);
    const wheel = new THREE.Group(); wheel.position.y = 2.7; g.add(wheel);
    const rimM = new THREE.MeshStandardMaterial({ color: 0xdfe6f0, metalness: 0.6, roughness: 0.3, envMap: env, emissive: 0x9fb6ff, emissiveIntensity: 0.25 });
    wheel.add(new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.05, 6, 48), rimM));
    for (let k = 0; k < 12; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 4.4, 0.03), rimM); sp.rotation.z = k * Math.PI / 12; wheel.add(sp); }
    const lights = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.85, 1).multiplyScalar(2) }), 36);
    for (let k = 0; k < 36; k++) { const a = k / 36 * Math.PI * 2; put(lights, k, Math.cos(a) * 2.2, Math.sin(a) * 2.2, 0, 0, 1, 1, 1); }
    wheel.add(lights);
    const cabs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.22, 0.26), new THREE.MeshStandardMaterial({ color: 0xf2f4f8, emissive: 0xffd9a0, emissiveIntensity: 0.6 }), 12);
    g.add(cabs);
    for (const sx of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.0, 0.08), rimM); leg.position.set(sx * 0.7, 1.35, 0.25); leg.rotation.z = -sx * 0.25; g.add(leg); }
    const glow = pool(0xff9fe0, 6, 0.12); glow.position.y = 0.02; g.add(glow);
    updaters.push((t) => {
      wheel.rotation.z = t * 0.05;
      for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2 + t * 0.05; put(cabs, k, Math.cos(a) * 2.2, 2.7 + Math.sin(a) * 2.2 - 0.2, 0, 0, 1, 1, 1); }
      cabs.instanceMatrix.needsUpdate = true;
    });
  }
  // The Story Bridge: a steel cantilever over the river, lit up
  {
    const i = Math.floor(riverPts.length / 2) + 9, a = riverPts[i - 1], b = riverPts[i + 1], c = riverPts[i];
    const tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty), nx = -ty / l, ny = tx / l;
    taken.push({ x: c.x, y: c.y, r: riverHalf + 2 });
    const g = new THREE.Group(); g.position.set(c.x, 0, -c.y); g.rotation.y = Math.atan2(ny, nx); scene.add(g); // local x runs across the river
    const span = riverHalf * 2 + 3.2, steel = new THREE.MeshStandardMaterial({ color: 0x8796ad, metalness: 0.7, roughness: 0.4, envMap: env, emissive: 0x3d6dcc, emissiveIntensity: 0.55 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 0.08, 0.7), new THREE.MeshStandardMaterial({ color: 0x2a3348, roughness: 0.6 })); deck.position.y = 0.9; g.add(deck);
    const parts = [];
    const beam = (x0, y0, x1, y1, z) => { const len = Math.hypot(x1 - x0, y1 - y0), m = new THREE.BoxGeometry(len, 0.05, 0.05); m.rotateZ(Math.atan2(y1 - y0, x1 - x0)); m.translate((x0 + x1) / 2, (y0 + y1) / 2, z); parts.push(m); };
    const H = span / 2;
    for (const z of [0.33, -0.33]) {
      for (const s of [-1, 1]) {
        const px = s * H * 0.42; // the two main towers
        beam(px, 0, px, 2.4, z);
        beam(px, 2.4, px + s * -H * 0.42, 1.2, z); beam(px, 2.4, px + s * H * 0.5, 1.15, z);
        beam(px + s * -H * 0.42, 1.2, px + s * H * 0.5, 1.15, z);
        for (let k = 1; k < 5; k++) { const xx = px + s * (k / 5) * H * 0.5; beam(xx, 0.9, xx, 2.4 - (k / 5) * 1.25, z); }
        for (let k = 1; k < 5; k++) { const xx = px - s * (k / 5) * H * 0.42; beam(xx, 0.9, xx, 2.4 - (k / 5) * 1.2, z); }
      }
      beam(-H, 0.9, H, 0.9, z);
    }
    const merged = mergeBoxes(parts); g.add(new THREE.Mesh(merged, steel));
    const bl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.75, 1).multiplyScalar(2.2) }), 40);
    for (let k = 0; k < 40; k++) { const u = k / 39, xx = lerp(-H, H, u), ph = Math.abs(xx) / H; put(bl, k, xx, 0.92 + Math.max(0, 1.45 - Math.abs(Math.abs(xx) - H * 0.42) * 1.6) * 1.0, k % 2 ? 0.34 : -0.34, 0, 1, 1, 1); void ph; }
    g.add(bl);
    for (const s of [-1, 1]) { const pier = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.95, 0.9), MAT.dark); pier.position.set(s * H * 0.42, 0.45, 0); g.add(pier); }
    const shine = pool(0x6fa0ff, span * 1.2, 0.12); shine.scale.set(span * 1.3, 4, 1); shine.position.y = 0.02; g.add(shine);
    C.storyBridge = g;
  }
  // A big stadium on the north side of the line
  {
    const x = 50, y = 9; taken.push({ x, y, r: 6.2 });
    const g = new THREE.Group(); g.position.set(x, 0, -y); scene.add(g);
    const prof = [[3.0, 0], [5.1, 0], [5.1, 1.6], [4.6, 1.75], [3.4, 0.5]].map(([a, b]) => new THREE.Vector2(a, b));
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), new THREE.MeshStandardMaterial({ color: 0x2b3550, roughness: 0.7, side: THREE.DoubleSide, emissive: 0x9fb6ff, emissiveIntensity: 0.06 }));
    bowl.scale.set(1, 1, 0.72); g.add(bowl);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.85, 0.06, 6, 60), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.95, 0.85).multiplyScalar(2) })); ring.rotation.x = Math.PI / 2; ring.position.y = 1.72; ring.scale.set(1, 0.72, 1); g.add(ring);
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.0), new THREE.MeshStandardMaterial({ map: T.pitch, emissive: 0xffffff, emissiveMap: T.pitch, emissiveIntensity: 0.55 })); pitch.rotation.x = -Math.PI / 2; pitch.position.y = 0.03; g.add(pitch);
    const lightP = pool(0xfff3d6, 9, 0.3); lightP.scale.set(9, 6.5, 1); lightP.position.y = 0.04; g.add(lightP);
  }
  // Mt Coot-tha: hills on the western horizon, with TV towers
  {
    const hillM = new THREE.MeshBasicMaterial({ color: 0x0d1526, fog: false });
    const geo = []; const tower = [];
    for (let k = 0; k < 9; k++) {
      const y = -70 + k * 16 + rnd() * 6, x = -38 - rnd() * 14, r = 9 + rnd() * 8, h = 3.5 + rnd() * 4.5;
      const m = new THREE.IcosahedronGeometry(1, 1); m.scale(r, h, r * 0.8); m.translate(x, 0, -y); geo.push(m);
      if (k === 4 || k === 5) tower.push([x, h, y]);
    }
    scene.add(new THREE.Mesh(mergeBoxes(geo, true), hillM));
    const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.1, 0.08).multiplyScalar(2.4), fog: false });
    const reds = [];
    for (const [x, h, y] of tower) for (let j = 0; j < 2; j++) {
      const tx = x + j * 2.2 - 1, tz = -y + j * 1.5;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.18, 4.5, 6), new THREE.MeshBasicMaterial({ color: 0x1a2236, fog: false })); mast.position.set(tx, h + 2.2, tz); scene.add(mast);
      for (const yy of [h + 4.5, h + 2.6]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), red); l.position.set(tx, yy, tz); scene.add(l); reds.push(l); }
    }
    updaters.push((t) => { const on = (t % 1.6) < 0.8; reds.forEach(l => { l.visible = on; }); });
  }

  // ---------- parks and floodlit football fields ----------
  const parks = [], fields = [];
  for (const [x, y, r] of [[32, -22, 6], [8, 20, 7], [60, -30, 6.5], [138, 6, 7], [78, -66, 6], [-6, -26, 7], [118, 40, 6]]) if (free(x, y, r * 0.6)) { parks.push({ x, y, r }); taken.push({ x, y, r }); }
  for (const [x, y] of [[44, 27], [-14, 6], [140, -36], [70, -50], [128, 34]]) if (free(x, y, 3)) { fields.push({ x, y, a: rnd() * Math.PI }); taken.push({ x, y, r: 3.2 }); }
  {
    const grass = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1d3f2a, roughness: 1, emissive: 0x0f2a18, emissiveIntensity: 0.5 }), parks.length);
    parks.forEach((p, i) => put(grass, i, p.x, 0.008, -p.y, rnd() * 6, p.r, 1, p.r * (0.75 + rnd() * 0.3)));
    grass.receiveShadow = true; scene.add(grass);
    const fm = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.4, 2.2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: T.pitch, emissive: 0xffffff, emissiveMap: T.pitch, emissiveIntensity: 0.4 }), fields.length);
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.06, 2.2, 6).translate(0, 1.1, 0), MAT.steel, fields.length * 4);
    const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.16, 0.08), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.97, 0.88).multiplyScalar(2.2) }), fields.length * 4);
    const glows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: T.glow, color: 0xfff1d6, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }), fields.length);
    fields.forEach((f, i) => {
      put(fm, i, f.x, 0.02, -f.y, f.a, 1, 1, 1); put(glows, i, f.x, 0.03, -f.y, f.a, 6, 1, 4.5);
      [[-1.9, -1.3], [1.9, -1.3], [-1.9, 1.3], [1.9, 1.3]].forEach(([dx, dz], k) => { const c = Math.cos(f.a), s = Math.sin(f.a), x = f.x + dx * c + dz * s, z = -f.y - dx * s + dz * c; put(poles, i * 4 + k, x, 0, z, 0, 1, 1, 1); put(heads, i * 4 + k, x, 2.25, z, f.a + Math.atan2(dx, dz), 1, 1, 1); });
    });
    scene.add(fm, poles, heads);
  }

  // the main roads: laid out first so buildings and trees keep off them; they stop short of the railway
  const roadSegs = [];
  {
    const segs = roadSegs;
    const okAt = (x, y) => routeDist(x, y) > 3.2 && riverDist(x, y) > riverHalf + 0.8 && clear(x, y, 0.2) && taken.every(c => Math.hypot(c.x - x, c.y - y) > c.r + 0.3);
    for (const axis of ['x', 'y']) {
      const lo = axis === 'x' ? bb.minY - 22 : bb.minX - 22, hi = axis === 'x' ? bb.maxY + 22 : bb.maxX + 22;
      const from = axis === 'x' ? bb.minX - 22 : bb.minY - 22, to = axis === 'x' ? bb.maxX + 22 : bb.maxY + 22;
      // main roads on block edges, but at uneven spacing (two to five blocks apart), so they don't form a perfect grid
      for (let c = Math.ceil(lo / 7.5) * 7.5 + 7.5 * Math.floor(rnd() * 3); c <= hi; c += 7.5 * (2 + Math.floor(rnd() * 4))) {
        let start = null;
        for (let u = from; u <= to; u += 0.5) {
          const x = axis === 'x' ? u : c, y = axis === 'x' ? c : u, ok = okAt(x, y);
          if (ok && start === null) start = u;
          if ((!ok || u + 0.5 > to) && start !== null) { if (u - start > 6 && rnd() > 0.15) segs.push({ axis, c, a: start, b: u }); start = null; }
        }
      }
    }
  }
  const onRoad = (x, y, r = 0) => roadSegs.some(s => { const along = s.axis === 'x' ? x : y, across = s.axis === 'x' ? y : x; return along > s.a - r && along < s.b + r && Math.abs(across - s.c) < 0.75 + r; });
  C.onRoad = onRoad;

  // ---------- buildings, laid out block by block on the street grid ----------
  // CBD towers inside the loop, mid-rise along the line, and suburbs of Queenslanders: two rows of houses
  // facing their streets, front lawns, a tree or two in the backyards. Some blocks are left as parks.
  {
    const B = 7.5, IN = 0.55;
    const towersK = [
      { h: [0.8, 1.6], tex: T.windows(11, false, 6, 8), list: [] },
      { h: [1.6, 2.8], tex: T.windows(23, true, 6, 14), list: [] },
      { h: [2.8, 4.6], tex: T.windows(37, false, 6, 22), list: [] },
      { h: [4.6, 9.5], tex: T.windows(53, true, 6, 40), list: [] },
    ];
    const houses = [], lawns = [], yardTrees = [], blockParks = [];
    const okLot = (x, y, r) => routeDist(x, y) > 4.4 + r && free(x, y, r) && !onRoad(x, y, r * 0.6);
    const i0 = Math.floor((bb.minX - 48) / B), i1 = Math.ceil((bb.maxX + 48) / B);
    const j0 = Math.floor((-bb.maxY - 48) / B), j1 = Math.ceil((-bb.minY + 48) / B);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const x0 = i * B, z0 = j * B, cx = x0 + B / 2, cy = -(z0 + B / 2);
      const d = routeDist(cx, cy), dc = Math.hypot(cx - CBD.x, cy - CBD.y);
      if (d > 46 || d < 2) continue;
      const far = clamp((d - 30) / 16, 0, 1); // thinning out toward the edges of town
      if (dc < CBD.r + 2) {
        for (const [u, v] of [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]]) {
          if (rnd() > 0.86) continue;
          const x = x0 + u * B, y = -(z0 + v * B), w = 1.5 + rnd() * 1.1; if (!okLot(x, y, w * 0.6)) continue;
          const k = dc < CBD.r * 0.7 && d > 9 ? (rnd() < 0.6 ? 3 : 2) : (rnd() < 0.5 ? 2 : 1);
          towersK[k].list.push({ x, y, w, d2: w * (0.85 + rnd() * 0.3), h: lerp(towersK[k].h[0], towersK[k].h[1], rnd()), rot: 0 });
        }
      } else if (d < 12) {
        for (const [u, v] of [[0.22, 0.25], [0.5, 0.25], [0.78, 0.25], [0.22, 0.75], [0.5, 0.75], [0.78, 0.75]]) {
          if (rnd() > 0.72) continue;
          const x = x0 + u * B, y = -(z0 + v * B), w = 1.2 + rnd() * 0.6; if (!okLot(x, y, w * 0.6)) continue;
          const k = rnd() < 0.4 ? 1 : 0;
          towersK[k].list.push({ x, y, w, d2: w * (0.85 + rnd() * 0.3), h: lerp(towersK[k].h[0], towersK[k].h[1], rnd()), rot: 0 });
        }
      } else {
        if (rnd() < 0.1 + far * 0.25) { if (free(cx, cy, 2.5) && d > 7) blockParks.push({ x: cx, y: cy }); continue; }
        for (const [row, rot] of [[0.2, Math.PI], [0.8, 0]]) for (let k = 0; k < 3; k++) {
          if (rnd() < 0.12 + far * 0.45) continue;
          const x = x0 + IN + (k + 0.5) * (B - 2 * IN) / 3, y = -(z0 + row * B); if (!okLot(x, y, 0.75)) continue;
          houses.push({ x, y, rot: rot + (rnd() - 0.5) * 0.04, s: 0.85 + rnd() * 0.3, roof: rnd() });
          lawns.push({ x, y: y + (rot ? 0.25 : -0.25), c: rnd() });
        }
        for (let k = 0; k < 2; k++) { const x = x0 + 1.4 + rnd() * (B - 2.8), y = -(z0 + B * (0.45 + rnd() * 0.1)); if (okLot(x, y, 0.3) && rnd() < 0.8 - far * 0.4) yardTrees.push({ x, y, s: 0.6 + rnd() * 0.5 }); }
      }
    }
    const geo = new THREE.BoxGeometry(1, 1, 1); const uv = geo.attributes.uv; for (let i = 8; i < 16; i++) uv.setXY(i, 0.01, 0.01); geo.translate(0, 0.5, 0);
    for (const kd of towersK) {
      if (!kd.list.length) continue;
      const inst = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x2a3348, roughness: 0.6, metalness: 0.2, emissive: 0xffffff, emissiveMap: kd.tex, emissiveIntensity: 1.2 }), kd.list.length);
      kd.list.forEach((b, i) => put(inst, i, b.x, 0, -b.y, b.rot, b.w, b.h, b.d2));
      inst.castShadow = inst.receiveShadow = true; scene.add(inst);
    }
    // crowns and red lights on the tallest towers
    const tall = towersK[3].list;
    if (tall.length) {
      const crowns = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), tall.length);
      const tips = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.12, 0.08).multiplyScalar(2.2) }), tall.length);
      const cols = [0x5f9dff, 0xff6fb5, 0x67e0c4, 0xffd27a].map(c => new THREE.Color(c).multiplyScalar(1.3));
      tall.forEach((b, i) => { put(crowns, i, b.x, b.h, -b.y, b.rot, b.w * 0.8, 0.12, b.d2 * 0.8); crowns.setColorAt(i, cols[i % 4]); put(tips, i, b.x, b.h + 0.25, -b.y, 0, 1, 1, 1); });
      scene.add(crowns, tips);
      updaters.push((t) => { tips.visible = (t % 2) < 1.1; });
    }
    // front lawns, then Queenslanders: a lit box on stilts under a tin roof
    if (lawns.length) {
      const lawn = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.05, 2.6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), lawns.length);
      const greens = [0x22402c, 0x2a4a30, 0x1f3a2a, 0x334a2c].map(c => new THREE.Color(c));
      lawns.forEach((l, i) => { put(lawn, i, l.x, 0.006, -l.y, 0, 1, 1, 1); lawn.setColorAt(i, greens[Math.floor(l.c * 4)]); });
      lawn.receiveShadow = true; scene.add(lawn);
    }
    if (houses.length) {
      const body = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.4, 0.7).translate(0, 0.34, 0), new THREE.MeshStandardMaterial({ color: 0xcfc8ba, roughness: 0.8, emissive: 0xffffff, emissiveMap: T.houseWin, emissiveIntensity: 1 }), houses.length);
      const tri = new THREE.Shape(); tri.moveTo(-0.52, 0); tri.lineTo(0.52, 0); tri.lineTo(0, 0.3); tri.lineTo(-0.52, 0);
      const roofG = new THREE.ExtrudeGeometry(tri, { depth: 0.82, bevelEnabled: false }); roofG.translate(0, 0.54, -0.41);
      const roof = new THREE.InstancedMesh(roofG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.35 }), houses.length);
      const roofC = [0x8f9aa8, 0x9c4a3c, 0x6f7f74, 0xa8b0ba].map(c => new THREE.Color(c));
      houses.forEach((h, i) => { put(body, i, h.x, 0, -h.y, h.rot, h.s, h.s, h.s); put(roof, i, h.x, 0, -h.y, h.rot, h.s, h.s, h.s); roof.setColorAt(i, roofC[Math.floor(h.roof * 4)]); });
      body.receiveShadow = true; roof.castShadow = true; scene.add(body, roof);
    }
    // block parks: grass, gums and a path across
    if (blockParks.length) {
      const g = new THREE.InstancedMesh(new THREE.PlaneGeometry(B - 2 * IN, B - 2 * IN).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1d3f2a, roughness: 1, emissive: 0x0f2a18, emissiveIntensity: 0.4 }), blockParks.length);
      blockParks.forEach((p, i) => { put(g, i, p.x, 0.007, -p.y, 0, 1, 1, 1); for (let k = 0; k < 5; k++) yardTrees.push({ x: p.x + (rnd() - 0.5) * 5.4, y: p.y + (rnd() - 0.5) * 5.4, s: 0.7 + rnd() * 0.6 }); });
      g.receiveShadow = true; scene.add(g);
    }
    // gum trees: in the parks, the block parks and the backyards
    const gums = yardTrees.filter(t => clear(t.x, t.y, 0.3) && routeDist(t.x, t.y) > 3.2 && !onRoad(t.x, t.y, 0.5));
    for (const p of parks) for (let k = 0; k < 18; k++) { const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * p.r * 0.85, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r; if (clear(x, y, 0.3) && !onRoad(x, y, 0.5)) gums.push({ x, y, s: 0.7 + rnd() * 0.7 }); }
    if (gums.length) {
      const canopy = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.45, 0), new THREE.MeshStandardMaterial({ color: 0x4f6e5a, roughness: 0.9, flatShading: true, emissive: 0x1d3326, emissiveIntensity: 0.5 }), gums.length);
      const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.06, 0.7, 5).translate(0, 0.35, 0), new THREE.MeshStandardMaterial({ color: 0xc9c2b5, roughness: 0.9 }), gums.length);
      gums.forEach((t, i) => { put(canopy, i, t.x, 0.75 * t.s + 0.2, -t.y, rnd() * 6, t.s * 0.9, t.s * 1.1, t.s * 0.9); put(trunk, i, t.x, 0, -t.y, 0, t.s, t.s, t.s); });
      canopy.castShadow = true; scene.add(canopy, trunk);
    }
  }

  // ---------- roads with traffic ----------
  {
    const segs = roadSegs;
    const roadParts = [], lampPts = [];
    for (const s of segs) {
      const len = s.b - s.a, mid = (s.a + s.b) / 2, m = new THREE.PlaneGeometry(len, 1.15).rotateX(-Math.PI / 2);
      const uvA = m.attributes.uv; for (let i = 0; i < uvA.count; i++) uvA.setX(i, uvA.getX(i) * len / 2);
      if (s.axis === 'y') m.rotateY(Math.PI / 2);
      if (s.axis === 'x') m.translate(mid, 0.018, -s.c); else m.translate(s.c, 0.018, -mid);
      roadParts.push(m);
      for (let u = s.a + 2; u < s.b - 1; u += 5) { const off = (Math.round(u / 5) % 2 ? 0.75 : -0.75); lampPts.push(s.axis === 'x' ? [u, s.c + off] : [s.c + off, u]); }
    }
    if (roadParts.length) {
      const road = new THREE.Mesh(mergeBoxes(roadParts, true), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, map: T.lanes, emissive: 0xffffff, emissiveMap: T.lanes, emissiveIntensity: 0.32 }));
      road.receiveShadow = true; scene.add(road);
      const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018, 0.024, 0.62, 5).translate(0, 0.31, 0), MAT.steel, lampPts.length);
      const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.04, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.82, 0.55).multiplyScalar(1.8) }), lampPts.length);
      lampPts.forEach(([x, y], i) => { put(posts, i, x, 0, -y, 0, 1, 1, 1); put(heads, i, x, 0.64, -y, 0, 1, 1, 1); }); scene.add(posts, heads);
    }
    const N = Math.min(90, segs.length * 4);
    if (N) {
      const cars = [];
      for (let i = 0; i < N; i++) { const s = segs[i % segs.length]; cars.push({ s, u: rnd(), dir: rnd() < 0.5 ? 1 : -1, v: 1.6 + rnd() * 1.4 }); }
      const bodyM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.4, envMap: env, envMapIntensity: 0.4 });
      const bodies = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.13, 0.22).translate(0, 0.1, 0), bodyM, N);
      const palette = [0xd9dde4, 0x1d2230, 0x8a1f2b, 0x2d5aa8, 0x6b7280, 0xf2c200].map(c => new THREE.Color(c));
      cars.forEach((c, i) => bodies.setColorAt(i, palette[i % palette.length]));
      const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.04, 0.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.95, 0.82).multiplyScalar(2.4) }), N); // lamps on the car, not a glow patch on the road
      const tails = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.04, 0.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.1, 0.08).multiplyScalar(2.2) }), N);
      heads.renderOrder = 2; scene.add(bodies, heads, tails);
      updaters.push((t, dt) => {
        cars.forEach((c, i) => {
          const len = c.s.b - c.s.a; c.u += (c.v * dt / len) * c.dir; if (c.u > 1) c.u -= 1; if (c.u < 0) c.u += 1;
          const along = lerp(c.s.a, c.s.b, c.u), lane = c.dir * 0.25;
          const x = c.s.axis === 'x' ? along : c.s.c + lane, y = c.s.axis === 'x' ? c.s.c - lane : along;
          const rot = c.s.axis === 'x' ? (c.dir > 0 ? 0 : Math.PI) : (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
          put(bodies, i, x, 0, -y, rot, 1, 1, 1);
          const fx = Math.cos(rot), fz = -Math.sin(rot);
          put(heads, i, x + fx * 0.215, 0.11, -y + fz * 0.215, rot, 1, 1, 1);
          put(tails, i, x - fx * 0.215, 0.11, -y - fz * 0.215, rot, 1, 1, 1);
        });
        bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = tails.instanceMatrix.needsUpdate = true;
      });
    }
  }

  // ---------- planes, high up ----------
  {
    const planes = [0, 1].map((k) => {
      const g = new THREE.Group(); scene.add(g);
      const w = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(2), fog: false });
      const r = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.1, 0.1).multiplyScalar(2), fog: false });
      const gr = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 1, 0.3).multiplyScalar(2), fog: false });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.12, 0.14), new THREE.MeshBasicMaterial({ color: 0x1c2333, fog: false })); g.add(body);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 1.1), new THREE.MeshBasicMaterial({ color: 0x1c2333, fog: false })); g.add(wing);
      const L = [[r, 0, 0.55], [gr, 0, -0.55], [w, -0.5, 0]].map(([m, x, z]) => { const s = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), m); s.position.set(x, 0.02, z); g.add(s); return s; });
      return { g, L, k };
    });
    updaters.push((t) => {
      planes.forEach(({ g, L, k }) => {
        const u = ((t * 0.006 + k * 0.5) % 1), a = k ? 0.6 : -0.35;
        const cx = 63 + Math.cos(a) * lerp(-170, 170, u), cy = -30 + Math.sin(a) * lerp(-170, 170, u);
        g.position.set(cx, 26 + k * 4, -cy); g.rotation.y = -a;
        const blink = (t * 1.3 + k) % 1 < 0.15; L[2].visible = blink; L[0].visible = L[1].visible = true;
      });
    });
  }

  return { update(t, dt) { for (const f of updaters) f(t, dt); }, onRoad: C.onRoad };
}

// Merge simple non-indexed or indexed geometries (position + normal, optional uv) into one.
function mergeBoxes(list, keepUv = false) {
  const pos = [], nor = [], uv = [], idx = []; let off = 0;
  for (const g0 of list) {
    const g = g0.index ? g0 : g0;
    const p = g.attributes.position.array, n = g.attributes.normal ? g.attributes.normal.array : null, u = g.attributes.uv ? g.attributes.uv.array : null;
    for (let i = 0; i < p.length; i++) pos.push(p[i]);
    if (n) for (let i = 0; i < n.length; i++) nor.push(n[i]);
    if (u && keepUv) for (let i = 0; i < u.length; i++) uv.push(u[i]);
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) idx.push(a[i] + off); }
    else for (let i = 0; i < p.length / 3; i++) idx.push(i + off);
    off += p.length / 3;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (nor.length === pos.length) m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (keepUv && uv.length) m.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  m.setIndex(idx);
  if (nor.length !== pos.length) m.computeVertexNormals();
  return m;
}
