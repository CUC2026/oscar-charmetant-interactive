// The end of the line: the land stops at a cliff over the sea, at sunset. Below and across the bay, a city
// with a floodlit stadium, the Statue of Liberty on an island, and on the far shore the Eiffel Tower and
// the Arc de Triomphe in Paris. Three lines of light run out across the water into the sun. At the far end of the clifftop path
// a hang glider waits. Scene coordinates: x east, z south, y up; the cliff top is at y = 0.
import * as THREE from 'three';
import { clamp, lerp, smooth, rand } from './route.js';
import { canvasTex } from './tex.js';

const DEG = Math.PI / 180;
export const SEA = -40;
// where the land ends, as a z for each x: a ragged edge with a headland at x = 64 for the launch
export const edgeZ = (x) => 93 + Math.sin(x * 0.13) + 0.7 * Math.sin(x * 0.31 + 2) + 4 * Math.exp(-(((x - 64) / 7) ** 2));
// the sun, low and a little west of south
export const SUN_DIR = new THREE.Vector3(-Math.sin(20 * DEG), 0.05, Math.cos(20 * DEG)).normalize();
const STATUE = [150, 250], STADIUM = [182, 148], NYC = [228, 292], EIFFEL = [-46, 272], ARC = [-112, 300];
const GLIDER = [64.6, 96.2];

// shape points are (x, z); ShapeGeometry is built in (x, -z) and laid flat facing up
function flat(points, y, mat) {
  const s = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ShapeGeometry(s, 24); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, mat); m.position.y = y; return m;
}
function inside(pts, x, z) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}
// a tube from a to b
function beam(a, b, r0, r1, mat, seg = 6) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, seg), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}

export function buildCliff(K, opts) {
  const { T, MAT } = K;
  const rnd = rand(2028);
  const group = new THREE.Group();
  const lines = opts.lineColors; // [[offset, colour], ...] for the three lines

  // ---------- the clifftop: grass up to the edge, a gravel path, rocks ----------
  {
    const pos = [], col = [], idx = [];
    const xs = []; for (let x = -460; x <= 460; x += 2) xs.push(x);
    const c0 = new THREE.Color(0x2f6a42), c1 = new THREE.Color(0x4f8040), uv = [];
    xs.forEach((x, i) => {
      const e = edgeZ(x);
      for (const [dz, a] of [[-17, 0], [-9, 1], [0.15, 1]]) { pos.push(x, 0.012, e + dz); uv.push(x / 2.5, (e + dz) / 2.5); const c = c0.clone().lerp(c1, (Math.sin(x * 0.7) + 1) / 2); col.push(c.r, c.g, c.b, a); }
      if (i < xs.length - 1) { const o = i * 3; idx.push(o, o + 1, o + 3, o + 1, o + 4, o + 3, o + 1, o + 2, o + 4, o + 2, o + 5, o + 4); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const turf = canvasTex(128, 128, (c, w, h) => {
      c.fillStyle = '#b8b8b8'; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 1400; k++) { const v = 120 + Math.floor(Math.random() * 135); c.fillStyle = `rgb(${v},${v},${v})`; const x = Math.random() * w, y = Math.random() * h; c.fillRect(x, y, 1, 2 + Math.random() * 4); }
    });
    turf.wrapS = turf.wrapT = THREE.RepeatWrapping;
    const grass = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: turf, vertexColors: true, transparent: true, roughness: 1, depthWrite: false }));
    grass.receiveShadow = true; grass.renderOrder = 1; group.add(grass);
  }
  // the cliff face, in sandstone bands, a little ragged
  {
    const pos = [], col = [], idx = [], ROWS = 9;
    const bands = [0xb07a52, 0x9a6646, 0xa8744e, 0x80553c, 0x8c5e42, 0x6e4a36, 0x5e4032, 0x4e3a30, 0x3e3330].map(c => new THREE.Color(c));
    const xs = []; for (let x = -460; x <= 520; x += 2.5) xs.push(x);
    xs.forEach((x, i) => {
      for (let r = 0; r <= ROWS; r++) {
        const f = r / ROWS, y = lerp(0, SEA - 1, f), wob = r === 0 ? 0 : Math.sin(x * 0.53 + r * 1.7) * 0.9 + Math.sin(x * 1.31 + r * 0.9) * 0.45;
        pos.push(x + (r ? Math.sin(r * 2.1 + x) * 0.6 : 0), y, edgeZ(x) + f * 3.4 + wob);
        const c = bands[Math.min(bands.length - 1, r)]; col.push(c.r, c.g, c.b);
      }
      if (i < xs.length - 1) for (let r = 0; r < ROWS; r++) { const a = i * (ROWS + 1) + r, b = a + ROWS + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const face = new THREE.Mesh(g.toNonIndexed(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
    face.geometry.computeVertexNormals(); group.add(face);
    // surf along the foot of the cliff
    const fp = [], fi = [];
    xs.forEach((x, i) => { const z = edgeZ(x) + 3.6; fp.push(x, SEA + 0.15, z - 0.4, x, SEA + 0.15, z + 2.2); if (i < xs.length - 1) { const o = i * 2; fi.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } });
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setIndex(fi);
    group.add(new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: 0xffe2cc, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false })));
  }
  // the path along the top, from the end of the line to the headland
  const walkPts = [];
  for (let x = 100.5; x > 71; x -= 2.5) { let e = Infinity; for (let k = -1.5; k <= 1.5; k += 0.25) e = Math.min(e, edgeZ(x + k)); walkPts.push(new THREE.Vector3(x, 0, e - 1.15)); }
  walkPts.push(new THREE.Vector3(GLIDER[0] + Math.sin(20 * DEG) * 6.6, 0, GLIDER[1] - Math.cos(20 * DEG) * 6.6));
  const walkCurve = new THREE.CatmullRomCurve3(walkPts, false, 'centripetal');
  {
    const pts = walkCurve.getSpacedPoints(120), pos = [], idx = [];
    pts.forEach((p, i) => {
      const q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)], tx = q.x - o.x, tz = q.z - o.z, l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l;
      pos.push(p.x + nx * 0.32, 0.02, p.z + nz * 0.32, p.x - nx * 0.32, 0.02, p.z - nz * 0.32);
      if (i < pts.length - 1) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    });
    // and on from the buffer stop to the start of the path
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const path = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xc9b08e, roughness: 1 })); path.receiveShadow = true; path.renderOrder = 2; group.add(path);
    const rockM = new THREE.MeshStandardMaterial({ color: 0x8a6a52, roughness: 1, flatShading: true });
    const rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), rockM, 60);
    const pathPts = walkCurve.getSpacedPoints(200);
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e = new THREE.Euler();
    for (let k = 0; k < 60; k++) {
      const x = 40 + rnd() * 80, z = edgeZ(x) - 0.3 - rnd() * 8, s = 0.03 + rnd() * rnd() * 0.12;
      if (pathPts.some(p => Math.hypot(p.x - x, p.z - z) < 1.3) || Math.hypot(x - GLIDER[0], z - GLIDER[1]) < 9) { rocks.setMatrixAt(k, m4.makeScale(0, 0, 0)); continue; }
      q4.setFromEuler(e.set(rnd() * 3, rnd() * 3, rnd() * 3));
      m4.compose(new THREE.Vector3(x, s * 0.3, z), q4, new THREE.Vector3(s * 1.4, s, s * 1.2)); rocks.setMatrixAt(k, m4);
    }
    rocks.castShadow = true; group.add(rocks);
  }
  // the three lines run on to the edge, then out across the water into the sun
  {
    const end = opts.trackEnd; // { x, z }
    for (const [off, c] of lines) {
      const col = new THREE.Color(c);
      // on the sea: a long strip fading out toward the horizon
      const L = 900, n = 40, pos = [], cl = [], idx = [];
      const dx = SUN_DIR.x, dz = SUN_DIR.z, hl = Math.hypot(dx, dz), ux = dx / hl, uz = dz / hl, nx = -uz, nz = ux;
      const x0 = end.x + off * 2.4, z0 = edgeZ(end.x) + 3.8;
      for (let i = 0; i <= n; i++) {
        const f = i / n, d = Math.pow(f, 1.6) * L, w = 0.8 + f * 7, a = 2.4 * (1 - f) * Math.min(1, f * 30);
        pos.push(x0 + ux * d + nx * w, SEA + 0.25, z0 + uz * d + nz * w, x0 + ux * d - nx * w, SEA + 0.25, z0 + uz * d - nz * w);
        cl.push(col.r * a, col.g * a, col.b * a, col.r * a, col.g * a, col.b * a);
        if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.setIndex(idx);
      const strip = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      strip.renderOrder = 3; group.add(strip);
    }
  }

  // ---------- the sea, reflecting the sky, with the sun's path across it ----------
  const seaU = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    hor: { value: new THREE.Color(0xf3a06a) }, mid: { value: new THREE.Color(0x6a3c7e) }, top: { value: new THREE.Color(0x1b2a63) }, sunCol: { value: new THREE.Color(0xffc98a) },
    deep: { value: new THREE.Color(0x0e1736) }, sunDir: { value: SUN_DIR.clone() }, time: { value: 0 },
  }]);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 1400).rotateX(-Math.PI / 2).translate(80, 0, 760), new THREE.ShaderMaterial({
    uniforms: seaU, fog: true,
    vertexShader: `varying vec3 vW;
#include <fog_pars_vertex>
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `uniform vec3 hor; uniform vec3 mid; uniform vec3 top; uniform vec3 sunCol; uniform vec3 deep; uniform vec3 sunDir; uniform float time; varying vec3 vW;
#include <fog_pars_fragment>
void main(){
  vec3 V = normalize(vW - cameraPosition); vec2 p = vW.xz;
  vec3 N = normalize(vec3(cos(p.x * 0.13 + p.y * 0.05 + time * 0.6) * 0.016 + cos((p.x + p.y * 1.3) * 0.41 - time * 1.1) * 0.012 + cos(p.x * 1.37 - p.y * 0.83 + time * 1.9) * 0.009 + cos(p.x * 2.9 + p.y * 2.3 - time * 2.7) * 0.005,
                          1.0,
                          sin(p.y * 0.11 - p.x * 0.04 + time * 0.5) * 0.016 + sin((p.x * 0.7 - p.y) * 0.37 + time * 0.9) * 0.012 + sin(p.y * 1.53 + p.x * 0.61 - time * 1.6) * 0.009 + sin(p.y * 3.1 - p.x * 1.9 + time * 2.4) * 0.005));
  float fd = 0.3 + 0.7 * exp(-length(vW - cameraPosition) / 200.0); N = normalize(vec3(N.x * fd, N.y, N.z * fd)); // calmer with distance, no shimmer
  vec3 R = reflect(V, N); float h = clamp(R.y, 0.0, 1.0);
  vec3 sky = mix(hor, mid, smoothstep(0.0, 0.14, h)); sky = mix(sky, top, smoothstep(0.14, 0.55, h));
  float az = 0.5 + 0.5 * dot(normalize(R.xz + vec2(1e-4)), normalize(sunDir.xz));
  sky *= 0.42 + 0.75 * az * az;
  float fres = 0.18 + 0.82 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
  vec3 c = mix(deep, sky, fres);
  float sd = max(dot(R, sunDir), 0.0);
  c += sunCol * (pow(sd, 260.0) * 5.0 + pow(sd, 22.0) * 0.45);
  gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}`,
  }));
  sea.position.y = SEA; group.add(sea);

  // ---------- land at sea level: the city's shore to the south-east, the far shore to the south-west ----------
  const SHORE = [[148, 97], [140, 128], [148, 160], [170, 182], [210, 190], [260, 178], [330, 160], [600, 150], [600, 97]];
  const NYS = [[168, 268], [190, 247], [230, 240], [268, 252], [292, 280], [400, 292], [700, 300], [700, 560], [200, 520], [160, 320]];
  const FAR = [[-760, 240], [-160, 222], [-100, 226], [-30, 240], [-8, 268], [-18, 320], [-70, 370], [-760, 560]];
  // The land is one continuous terrain: its coastline is wherever it dips under the sea, so shores are ragged and
  // natural; it is low and flat where the cities stand and rises into hills behind them.
  const segD = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, u = clamp(((px - ax) * dx + (pz - az) * dz) / l, 0, 1); return Math.hypot(px - ax - dx * u, pz - az - dz * u); };
  const sdPoly = (poly, x, z) => { let d = Infinity; for (let i = 0; i < poly.length; i++) { const a = poly[i], b2 = poly[(i + 1) % poly.length]; d = Math.min(d, segD(x, z, a[0], a[1], b2[0], b2[1])); } return inside(poly, x, z) ? d : -d; };
  const wob = (x, z) => Math.sin(x * 0.045 + Math.sin(z * 0.03) * 2) * 3.2 + Math.sin(z * 0.07 - x * 0.02) * 2.2 + Math.sin((x + z) * 0.16) * 0.9;
  const landSD = (x, z) => Math.max(sdPoly(SHORE, x, z), sdPoly(NYS, x, z), sdPoly(FAR, x, z)) + wob(x, z);
  const hAt = (x, z) => {
    const sd = landSD(x, z);
    if (sd < 0) return SEA + sd * 0.3;
    const hills = smooth(clamp((sd - 70) / 140, 0, 1)) * (22 + 16 * Math.sin(x * 0.011 + 1) * Math.sin(z * 0.017));
    return SEA + Math.min(1.4, 0.15 + sd * 0.06) + hills;
  };
  const CITY = [[NYC[0] + 20, NYC[1] + 10, 95], [ARC[0] + 10, ARC[1] - 10, 95], [STADIUM[0] + 60, STADIUM[1] - 15, 80]];
  {
    const xs = [], zs = []; for (let x = -760; x <= 760; x += 6) xs.push(x); for (let z = 96; z <= 760; z += 6) zs.push(z);
    const pos = [], col = [], idx = [], c = new THREE.Color();
    const sand = new THREE.Color(0xb39a7c), grass = new THREE.Color(0x56704a), wood = new THREE.Color(0x3c4a3a), rock = new THREE.Color(0x6a5c58), town = new THREE.Color(0x6a6268);
    for (const z of zs) for (const x of xs) {
      const h = hAt(x, z), up = h - SEA; pos.push(x, h, z);
      c.copy(up < 0.5 ? sand : grass).lerp(wood, smooth(clamp((up - 6) / 14, 0, 1))).lerp(rock, smooth(clamp((up - 26) / 12, 0, 1)));
      for (const [cx, cz, r] of CITY) c.lerp(town, 0.75 * (1 - smooth(clamp(Math.hypot(x - cx, z - cz) / r, 0, 1))) * smooth(clamp(up / 0.8, 0, 1)));
      c.offsetHSL(0, 0, Math.sin(x * 0.37) * Math.sin(z * 0.29) * 0.02);
      col.push(c.r, c.g, c.b);
    }
    const W = xs.length;
    for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));
  }

  // ---------- city lights reflected where the cities meet the water ----------
  const reflect = []; // [x, z, colour, width, length, opacity]
  for (const poly of [NYS, FAR]) for (let i = 0; i < poly.length; i++) {
    const [x0, z0] = poly[i], [x1, z1] = poly[(i + 1) % poly.length], len = Math.hypot(x1 - x0, z1 - z0);
    for (let f = 0.05; f < 1; f += 14 / len) { const x = lerp(x0, x1, f), z = lerp(z0, z1, f); if (CITY.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r)) reflect.push([x, z - 3, 0xffc890, 2.2, 30, 0.2]); }
  }
  // ---------- a small town on the shore by the stadium ----------
  const geoB = new THREE.BoxGeometry(1, 1, 1); geoB.translate(0, 0.5, 0);
  { const uv = geoB.attributes.uv; for (let i = 8; i < 16; i++) uv.setXY(i, 0.01, 0.01); }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), UPV = new THREE.Vector3(0, 1, 0);
  {
    const list = [];
    for (let k = 0; k < 600 && list.length < 70; k++) {
      const x = 150 + rnd() * 250, z = 100 + rnd() * 85;
      if (!inside(SHORE, x, z) || landSD(x, z) < 5 || Math.hypot(x - STADIUM[0], z - STADIUM[1]) < 20 || z < edgeZ(x) + 6) continue;
      if (list.some(b => Math.hypot(b.x - x, b.z - z) < 5)) continue;
      list.push({ x, z, w: 2.5 + rnd() * 2.5, d: 2.5 + rnd() * 2.5, h: 2 + rnd() * 5 });
    }
    const win = T.windows(41, false, 4, 4);
    const inst = new THREE.InstancedMesh(geoB, new THREE.MeshStandardMaterial({ map: win, emissive: 0xffffff, emissiveMap: win, emissiveIntensity: 0.8, color: 0xd8c4b0, roughness: 0.7 }), list.length);
    list.forEach((b, i) => { q4.setFromAxisAngle(UPV, 0.3); m4.compose(new THREE.Vector3(b.x, hAt(b.x, b.z) - 0.3, b.z), q4, new THREE.Vector3(b.w, b.h, b.d)); inst.setMatrixAt(i, m4); });
    group.add(inst);
  }
  // ---------- New York across the bay: a dense, tall skyline catching the last light ----------
  const nycTop = new THREE.Vector3(NYC[0], SEA + 70, NYC[1]);
  {
    const list = [];
    for (let k = 0; k < 2000 && list.length < 150; k++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 75, x = NYC[0] + 20 + Math.cos(a) * r * 1.2, z = NYC[1] + 10 + Math.sin(a) * r * 0.75;
      if (!inside(NYS, x, z) || landSD(x, z) < 6) continue;
      if (list.some(b => Math.hypot(b.x - x, b.z - z) < 4.5)) continue;
      const near = Math.exp(-Math.hypot((x - NYC[0]) / 1.3, z - NYC[1]) / 40);
      list.push({ x, z, w: 3 + rnd() * 3, d: 3 + rnd() * 3, h: 8 + Math.pow(rnd(), 0.8) * 52 * near + rnd() * 6 });
    }
    const win = T.windows(77, false, 6, 34);
    const inst = new THREE.InstancedMesh(geoB, new THREE.MeshStandardMaterial({ map: win, emissive: 0xffffff, emissiveMap: win, emissiveIntensity: 0.5, color: 0x8a7c88, roughness: 0.55, metalness: 0.2 }), list.length);
    list.forEach((b, i) => { q4.setFromAxisAngle(UPV, 0.25); m4.compose(new THREE.Vector3(b.x, hAt(b.x, b.z) - 0.3, b.z), q4, new THREE.Vector3(b.w, b.h, b.d)); inst.setMatrixAt(i, m4); });
    group.add(inst);
    const stone = new THREE.MeshStandardMaterial({ color: 0xcdbca8, roughness: 0.6, emissive: 0xffffff, emissiveMap: win, emissiveIntensity: 0.6, map: win });
    // a stepped art-deco tower with a mast, and a tall tapering glass one
    const es = new THREE.Group(); es.position.set(NYC[0] - 18, hAt(NYC[0] - 18, NYC[1] - 6) - 0.3, NYC[1] - 6); group.add(es);
    [[9, 40], [7, 18], [5, 10], [3.2, 6]].reduce((y, [w, h]) => { const m = new THREE.Mesh(geoB, stone); m.scale.set(w, h, w); m.position.y = y; es.add(m); return y + h; }, 0);
    es.add(beam(new THREE.Vector3(0, 74, 0), new THREE.Vector3(0, 90, 0), 0.9, 0.1, MAT.steel, 6));
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.2, 0.15).multiplyScalar(2.6) })); tip.position.y = 90.5; es.add(tip);
    const glass = new THREE.MeshStandardMaterial({ color: 0x9fb4d8, metalness: 0.6, roughness: 0.15, envMap: K.env, emissive: 0xffd9b0, emissiveIntensity: 0.12 });
    const wtc = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 7.5, 82, 4), glass); wtc.rotation.y = Math.PI / 4; wtc.position.set(NYC[0] + 22, hAt(NYC[0] + 22, NYC[1] + 4) + 40.5, NYC[1] + 4); group.add(wtc);
    group.add(beam(new THREE.Vector3(NYC[0] + 22, SEA + 82, NYC[1] + 4), new THREE.Vector3(NYC[0] + 22, SEA + 100, NYC[1] + 4), 0.6, 0.08, MAT.steel, 6));
    nycTop.set(NYC[0], SEA + 96, NYC[1]);
    const reds = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.12, 0.08).multiplyScalar(2.6) }), 10);
    [...list].sort((a, b) => b.h - a.h).slice(0, 10).forEach((b, i) => { m4.makeTranslation(b.x, SEA + b.h + 0.8, b.z); reds.setMatrixAt(i, m4); });
    group.add(reds);
  }

  // ---------- the stadium, floodlights on ----------
  const stadiumTop = new THREE.Vector3(STADIUM[0], SEA + 20, STADIUM[1]);
  let stadiumProc = null, statueProc = null;
  {
    const g = new THREE.Group(); g.position.set(STADIUM[0], hAt(STADIUM[0], STADIUM[1]), STADIUM[1]); g.rotation.y = 0.5; group.add(g);
    const prof = [[9, 0], [15.5, 0], [15.5, 5.2], [14, 5.6], [10.2, 1.4]].map(([a, b]) => new THREE.Vector2(a, b));
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), new THREE.MeshStandardMaterial({ color: 0x3a3448, roughness: 0.7, side: THREE.DoubleSide }));
    bowl.scale.set(1, 1, 0.74); g.add(bowl); stadiumProc = { g, bowl };
    const ring = new THREE.Mesh(new THREE.TorusGeometry(14.8, 0.25, 6, 60), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.95, 0.85).multiplyScalar(2) }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 5.5; ring.scale.set(1, 0.74, 1); g.add(ring); stadiumProc.ring = ring;
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(14, 9).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: T.pitch, emissive: 0xffffff, emissiveMap: T.pitch, emissiveIntensity: 0.7 }));
    pitch.position.y = 0.1; g.add(pitch); stadiumProc.pitch = pitch;
    const headM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.97, 0.88).multiplyScalar(3) });
    for (const [x, z] of [[-13, -8], [13, -8], [-13, 8], [13, 8]]) {
      g.add(beam(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, 15, z), 0.35, 0.22, MAT.steel, 5));
      const hd = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 0.5), headM); hd.position.set(x, 15.4, z); hd.lookAt(0, 0, 0); g.add(hd);
    }
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: T.glow, color: 0xfff1d6, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    pool.scale.set(46, 1, 36); pool.position.y = 0.4; g.add(pool);
  }

  // ---------- the Statue of Liberty, on her island ----------
  {
    const g = new THREE.Group(); g.position.set(STATUE[0], SEA, STATUE[1]); g.rotation.y = Math.PI * 0.86; g.scale.setScalar(2.1); group.add(g);
    const rock = new THREE.Mesh(new THREE.CylinderGeometry(8, 10, 1.4, 11), new THREE.MeshStandardMaterial({ color: 0x4e5a48, roughness: 1, flatShading: true })); rock.position.y = 0.5; g.add(rock);
    const fortS = new THREE.Shape(); for (let k = 0; k < 22; k++) { const a = k / 22 * Math.PI * 2, r = k % 2 ? 3.2 : 5.4; fortS[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    const fort = new THREE.Mesh(new THREE.ExtrudeGeometry(fortS, { depth: 1.5, bevelEnabled: false }).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9a8a78, roughness: 0.9, flatShading: true })); fort.position.y = 1.1; g.add(fort);
    const keep = new Set(g.children); statueProc = { g, keep };
    const stone = new THREE.MeshStandardMaterial({ color: 0xb8a48c, roughness: 0.85, flatShading: true });
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.6, 3.6), stone); p1.position.y = 3.9; g.add(p1);
    const p2 = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.95, 4.4, 4), stone); p2.position.y = 7.4; p2.rotation.y = Math.PI / 4; g.add(p2);
    const p3 = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.5, 2.3), stone); p3.position.y = 9.85; g.add(p3);
    const cu = new THREE.MeshStandardMaterial({ color: 0x7cbcaa, roughness: 0.55, metalness: 0.15, flatShading: true });
    const robeProf = [[1.25, 0], [1.3, 0.8], [1.05, 3.2], [0.95, 5.6], [1.0, 6.6], [0.85, 7.4], [0.45, 8.0], [0.3, 8.2]].map(([r, y]) => new THREE.Vector2(r, y));
    const robe = new THREE.Mesh(new THREE.LatheGeometry(robeProf, 10), cu); robe.position.y = 10.1; robe.scale.set(1, 1, 0.82); g.add(robe);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), cu); head.position.y = 18.65; g.add(head);
    for (let k = 0; k < 7; k++) { const a = (k / 6 - 0.5) * 2.6, sp = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.75, 4), cu); sp.position.set(Math.sin(a) * 0.45, 18.9, Math.cos(a) * 0.45); sp.rotation.set(Math.cos(a) * 1.2, 0, -Math.sin(a) * 1.2); g.add(sp); }
    g.add(beam(new THREE.Vector3(0.75, 17.4, 0), new THREE.Vector3(1.05, 21.6, 0.05), 0.2, 0.16, cu, 6));
    const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.13, 0.5, 8), cu); torch.position.set(1.08, 21.85, 0.05); g.add(torch);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.7, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.72, 0.3).multiplyScalar(3.4) })); flame.position.set(1.08, 22.45, 0.05); g.add(flame);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffc070, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); halo.position.copy(flame.position); halo.scale.setScalar(4); g.add(halo); statueProc.flame = flame; statueProc.halo = halo;
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.3, 0.8), cu); tab.position.set(-0.85, 16.4, 0.35); tab.rotation.set(0.2, 0, 0.3); g.add(tab);
    g.add(beam(new THREE.Vector3(-0.7, 17.4, 0), new THREE.Vector3(-0.9, 16.2, 0.25), 0.17, 0.15, cu, 6));
  }

  // ---------- Europe on the far shore: the Eiffel Tower and Big Ben, against the sun ----------
  const eiffelTop = new THREE.Vector3(EIFFEL[0], SEA + 110, EIFFEL[1]);
  let eiffelProc = null;
  {
    // Proportions taken from the real tower: four splayed legs curving up to a railed first floor at about a quarter of
    // the height, four shorter legs to a smaller second floor at two fifths, then one long concave shaft to the top
    // with its little cupola and mast. Every face is open iron lattice (X-bracing), in bronze.
    const H = 104;
    const cell = canvasTex(64, 64, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.strokeStyle = '#fff';
      c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6);
      c.lineWidth = 3.5; c.beginPath(); c.moveTo(4, 4); c.lineTo(w - 4, h - 4); c.moveTo(w - 4, 4); c.lineTo(4, h - 4); c.stroke();
      c.lineWidth = 2; c.beginPath(); c.moveTo(w / 2, 4); c.lineTo(w / 2, h - 4); c.stroke();
    }, false);
    cell.wrapS = cell.wrapT = THREE.RepeatWrapping;
    const ironM = new THREE.MeshStandardMaterial({ color: 0x8a6a52, roughness: 0.65, metalness: 0.35, map: cell, alphaTest: 0.4, side: THREE.DoubleSide, emissive: 0x7a4a26, emissiveMap: cell, emissiveIntensity: 0.55 });
    const solid = new THREE.MeshStandardMaterial({ color: 0x6e5444, roughness: 0.7, metalness: 0.3, emissive: 0x5a3a20, emissiveIntensity: 0.5 });
    // a square lattice tube lofted through centres c[i] with half-widths s[i]; cells sets the lattice density along it
    const loft = (cs, ss, cellsPerUnit) => {
      const pos = [], uv = [], idx = [], n = cs.length;
      let run = 0;
      for (let f = 0; f < 4; f++) {
        const base = pos.length / 3; run = 0;
        for (let i = 0; i < n; i++) {
          if (i) run += cs[i].distanceTo(cs[i - 1]);
          const a0 = f * Math.PI / 2, s = ss[i];
          const ca = [Math.cos(a0) - Math.sin(a0), Math.sin(a0) + Math.cos(a0)], cb = [Math.cos(a0) + Math.sin(a0), Math.sin(a0) - Math.cos(a0)];
          pos.push(cs[i].x + ca[0] * s, cs[i].y, cs[i].z + ca[1] * s, cs[i].x + cb[0] * s, cs[i].y, cs[i].z + cb[1] * s);
          const wcells = Math.max(1, Math.round(s * 2 * cellsPerUnit));
          uv.push(0, run * cellsPerUnit, wcells, run * cellsPerUnit);
          if (i < n - 1) { const k = base + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      return new THREE.Mesh(g, ironM);
    };
    const g = new THREE.Group(); g.position.set(EIFFEL[0], hAt(EIFFEL[0], EIFFEL[1]), EIFFEL[1]); g.rotation.y = 0.55; group.add(g); eiffelProc = g;
    const Y1 = 0.26 * H, Y2 = 0.4 * H, Y3 = 0.88 * H, N = 14;
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      // first-stage leg: from a wide foot, curving in (the outer edge bows), to the first floor
      const cs = [], ss = [];
      for (let i = 0; i <= N; i++) { const u = i / N, r = H * lerp(0.2, 0.105, 1 - Math.pow(1 - u, 1.7)); cs.push(new THREE.Vector3(sx * r, u * Y1, sz * r)); ss.push(H * lerp(0.05, 0.034, u)); }
      g.add(loft(cs, ss, 0.55));
      // second-stage leg
      const c2 = [], s2 = [];
      for (let i = 0; i <= 8; i++) { const u = i / 8, r = H * lerp(0.098, 0.058, Math.pow(u, 0.85)); c2.push(new THREE.Vector3(sx * r, lerp(Y1, Y2, u), sz * r)); s2.push(H * lerp(0.03, 0.022, u)); }
      g.add(loft(c2, s2, 0.6));
      const foot = new THREE.Mesh(new THREE.BoxGeometry(H * 0.12, 1.2, H * 0.12), new THREE.MeshStandardMaterial({ color: 0xcbbfae, roughness: 0.8 }));
      foot.position.set(sx * H * 0.2, 0.6, sz * H * 0.2); foot.rotation.y = Math.PI / 4 * 0; g.add(foot);
    }
    // the four great arches, under the first floor
    for (let k = 0; k < 4; k++) {
      const a2 = k * Math.PI / 2;
      const arch = new THREE.Mesh(new THREE.TorusGeometry(H * 0.128, H * 0.008, 6, 32, Math.PI), solid);
      arch.position.set(Math.sin(a2) * H * 0.168, 0, Math.cos(a2) * H * 0.168); arch.rotation.y = a2; arch.scale.set(1, 1.2, 1); g.add(arch);
    }
    // first floor: a deep girder band with a railing, the widest part of the waist
    const floor = (y, half, depth, rail) => {
      const d = new THREE.Mesh(new THREE.BoxGeometry(half * 2, depth, half * 2), solid); d.position.y = y; g.add(d);
      const band = loft([new THREE.Vector3(0, y - depth / 2, 0), new THREE.Vector3(0, y + depth / 2 + rail, 0)], [half * 1.02, half * 1.02], 0.9); g.add(band);
    };
    floor(Y1, H * 0.135, H * 0.035, H * 0.018);
    floor(Y2, H * 0.072, H * 0.022, H * 0.012);
    // the shaft: one long, gently concave taper
    { const cs = [], ss = []; for (let i = 0; i <= 24; i++) { const u = i / 24; cs.push(new THREE.Vector3(0, lerp(Y2, Y3, u), 0)); ss.push(H * (0.022 + 0.045 * Math.pow(1 - u, 1.8))); } g.add(loft(cs, ss, 0.75)); }
    // the top: viewing gallery, cupola, mast
    const gal = new THREE.Mesh(new THREE.BoxGeometry(H * 0.06, H * 0.02, H * 0.06), solid); gal.position.y = Y3 + H * 0.01; g.add(gal);
    const cup = new THREE.Mesh(new THREE.SphereGeometry(H * 0.022, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), solid); cup.position.y = Y3 + H * 0.02; g.add(cup);
    g.add(beam(new THREE.Vector3(0, Y3 + H * 0.03, 0), new THREE.Vector3(0, H, 0), 0.32, 0.12, solid, 6));
    const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xfff0c0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); beacon.position.y = H; beacon.scale.setScalar(6); g.add(beacon);
    eiffelTop.set(EIFFEL[0], SEA + H + 4, EIFFEL[1]);
  }
  // ---------- Paris: Haussmann blocks along the avenues that radiate from the Arc de Triomphe ----------
  {
    const facade = canvasTex(64, 96, (c, w, h) => {
      c.fillStyle = '#e8dcc6'; c.fillRect(0, 0, w, h);
      const r = rand(7);
      for (let fl = 0; fl < 6; fl++) for (let k = 0; k < 4; k++) {
        const x = 5 + k * 15, y = 8 + fl * 14;
        c.fillStyle = r() < 0.5 ? '#ffd08a' : '#2a3040'; c.fillRect(x, y, 8, fl === 0 ? 10 : 9);
      }
      c.fillStyle = '#2a2a2e'; c.fillRect(0, 20, w, 1.6); c.fillRect(0, 76, w, 1.6); // wrought-iron balconies
      c.fillStyle = '#cbbda4'; c.fillRect(0, h - 10, w, 10);
    });
    const blocks = [];
    const ok = (x, z, r) => landSD(x, z) > 6 + r && Math.hypot(x - EIFFEL[0], z - EIFFEL[1]) > 34 + r && Math.hypot(x - ARC[0], z - ARC[1]) > 13 + r && !(Math.abs((x - EIFFEL[0]) * 0.47 + (z - EIFFEL[1]) * 0.88) < 12 && (x - EIFFEL[0]) * -0.88 + (z - EIFFEL[1]) * 0.47 > -60 && (x - EIFFEL[0]) * -0.88 + (z - EIFFEL[1]) * 0.47 < 0);
    for (let a = 0; a < 12; a++) {
      const ang = a / 12 * Math.PI * 2 + 0.13, dx = Math.cos(ang), dz = Math.sin(ang);
      for (let r = 17; r < 120; r += 8.5) for (const sd of [-1, 1]) {
        const off = 6.2 + (rnd() - 0.5) * 0.6, x = ARC[0] + dx * r - dz * off * sd, z = ARC[1] + dz * r + dx * off * sd;
        if (!ok(x, z, 3) || blocks.some(b => Math.hypot(b.x - x, b.z - z) < 6.5)) continue;
        blocks.push({ x, z, rot: -ang, w: 7.6, d: 6 + rnd() * 1.5, h: 5.2 + rnd() * 0.8 });
      }
    }
    // and filling in between the avenues
    for (let k = 0; k < 2500 && blocks.length < 330; k++) {
      const x = ARC[0] - 120 + rnd() * 200, z = ARC[1] - 90 + rnd() * 170;
      if (!ok(x, z, 3) || blocks.some(b => Math.hypot(b.x - x, b.z - z) < 7.5)) continue;
      const ang = Math.atan2(z - ARC[1], x - ARC[0]);
      blocks.push({ x, z, rot: -ang, w: 7, d: 6, h: 4.8 + rnd() * 1.2 });
    }
    const body = new THREE.InstancedMesh(geoB, new THREE.MeshStandardMaterial({ map: facade, emissive: 0xffffff, emissiveMap: facade, emissiveIntensity: 0.18, roughness: 0.8 }), blocks.length);
    // Haussmann mansard: steep zinc sides with lit dormer windows, a flat top, sharp edges (no smoothing)
    const dormers = canvasTex(224, 32, (c, w, h) => {
      c.fillStyle = '#6f7a8a'; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 28; k++) { const x = 3 + k * 8; c.fillStyle = '#58616f'; c.fillRect(x - 1, 9, 6, 17); c.fillStyle = (k * 7) % 5 < 2 ? '#ffcf86' : '#262b36'; c.fillRect(x, 12, 4, 10); }
    });
    const roofG = new THREE.CylinderGeometry(0.5 * 0.78, 0.5, 1, 4, 1, false, Math.PI / 4).scale(1.414, 1, 1.414).translate(0, 0.5, 0).toNonIndexed();
    roofG.computeVertexNormals();
    const zincTop = new THREE.MeshStandardMaterial({ color: 0x7c8696, roughness: 0.5, metalness: 0.3, flatShading: true });
    const roofs = new THREE.InstancedMesh(roofG, [new THREE.MeshStandardMaterial({ map: dormers, emissive: 0xffffff, emissiveMap: dormers, emissiveIntensity: 0.22, roughness: 0.5, metalness: 0.25, flatShading: true }), zincTop, zincTop], blocks.length);
    const cornice = new THREE.InstancedMesh(new THREE.BoxGeometry(1.03, 0.22, 1.03).translate(0, -0.11, 0), new THREE.MeshStandardMaterial({ color: 0xd9ccb4, roughness: 0.8 }), blocks.length);
    const chim = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 0.7, 0.9).translate(0, 0.35, 0), new THREE.MeshStandardMaterial({ color: 0x9a6f5a, roughness: 0.9 }), blocks.length * 2);
    const sc = new THREE.Vector3(), pp = new THREE.Vector3();
    blocks.forEach((b, i) => {
      const y = hAt(b.x, b.z) - 0.2; q4.setFromAxisAngle(UPV, b.rot);
      m4.compose(pp.set(b.x, y, b.z), q4, sc.set(b.w, b.h, b.d)); body.setMatrixAt(i, m4);
      m4.compose(pp.set(b.x, y + b.h, b.z), q4, sc.set(b.w, 1.6, b.d)); roofs.setMatrixAt(i, m4);
      m4.compose(pp.set(b.x, y + b.h + 0.02, b.z), q4, sc.set(b.w, 1, b.d)); cornice.setMatrixAt(i, m4);
      for (const s of [-1, 1]) { // two chimney stacks on the flat top, near the party walls
        pp.set(s * b.w * 0.3, b.h + 1.6, 0).applyQuaternion(q4).add(new THREE.Vector3(b.x, y, b.z));
        m4.compose(pp, q4, sc.set(1, 1, 1)); chim.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), m4);
      }
    });
    group.add(body, roofs, cornice, chim);
    for (const b of blocks) if (rnd() < 0.08 && landSD(b.x, b.z) < 30) reflect.push([b.x, b.z, 0xffc890, 2, 26, 0.18]);

  }
  // ---------- the Arc de Triomphe on its star of avenues, floodlit ----------
  const arcTop = new THREE.Vector3(ARC[0], 0, ARC[1]);
  {
    const stone = new THREE.MeshStandardMaterial({ color: 0xe4d4b8, roughness: 0.75, emissive: 0xffc890, emissiveIntensity: 0.28 });
    const g = new THREE.Group(); const y0 = hAt(ARC[0], ARC[1]); g.position.set(ARC[0], y0, ARC[1]); g.rotation.y = -0.4; group.add(g);
    const W = 14, H = 15.5, D = 7, AW = 4.8, AH = 9.2;
    const front = new THREE.Shape(); front.moveTo(-W / 2, 0); front.lineTo(W / 2, 0); front.lineTo(W / 2, 11.2); front.lineTo(-W / 2, 11.2); front.lineTo(-W / 2, 0);
    const hole = new THREE.Path(); hole.moveTo(-AW / 2, 0); hole.lineTo(-AW / 2, AH - AW / 2); hole.absarc(0, AH - AW / 2, AW / 2, Math.PI, 0, true); hole.lineTo(AW / 2, 0); hole.lineTo(-AW / 2, 0); front.holes.push(hole);
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(front, { depth: D, bevelEnabled: false, curveSegments: 16 }), stone); body.position.z = -D / 2; g.add(body);
    const corn = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, 0.9, D + 0.6), stone); corn.position.y = 11.6; g.add(corn);
    const attic = new THREE.Mesh(new THREE.BoxGeometry(W, 3.3, D), stone); attic.position.y = 13.7; g.add(attic);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.5, D + 0.4), stone); cap.position.y = 15.6; g.add(cap);
    const relief = new THREE.MeshStandardMaterial({ color: 0xcfbd9c, roughness: 0.85, emissive: 0xffc890, emissiveIntensity: 0.2 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.2, 0.3), relief); r.position.set(sx * (W / 2 - 2.2), 3.4, sz * (D / 2 + 0.15)); g.add(r); }
    const place = new THREE.Mesh(new THREE.CircleGeometry(15, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5e5a5c, roughness: 1 })); place.position.y = 0.05; g.add(place);
    const flood = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: T.glow, color: 0xffd9a0, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); flood.scale.set(34, 1, 34); flood.position.y = 0.1; g.add(flood);
    arcTop.set(ARC[0], y0 + H + 2, ARC[1]);
  }

  // ---------- the hang glider: a delta in the colours of the French flag ----------
  const glider = buildGlider(K);
  const rest = new THREE.Object3D();
  rest.position.set(GLIDER[0], 0, GLIDER[1]); rest.rotation.set(-0.36, -42 * DEG, 0, 'YXZ'); rest.updateMatrix();
  glider.group.position.copy(rest.position); glider.group.rotation.copy(rest.rotation);
  glider.group.position.y = 0.37; // nose up, resting on its bar and keel
  const restQ = glider.group.quaternion.clone(), restP = glider.group.position.clone();
  group.add(glider.group);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.7, 1.8, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  ring.position.set(GLIDER[0], 0.04, GLIDER[1]); group.add(ring);

  // ---------- the flight: off the headland, down past the statue, along the city, out toward the sun ----------
  // where Oscar stands once he has the glider on: just behind where it rested
  const standAt = new THREE.Vector3(GLIDER[0] + Math.sin(20 * DEG) * 5.6, 0.44, GLIDER[1] - Math.cos(20 * DEG) * 5.6);
  const launch = new THREE.Vector3(GLIDER[0] - Math.sin(20 * DEG) * 1.2, 0.44, edgeZ(GLIDER[0]) + 0.2);
  // off the headland, past the stadium, round the statue, then out between New York and Europe into the sun;
  // a ring of light marks each goal along the way
  const flightPts = [
    standAt, launch,
    new THREE.Vector3(70, -3, 110), new THREE.Vector3(88, -9, 122), new THREE.Vector3(110, -14, 134),
    new THREE.Vector3(132, -17, 152), new THREE.Vector3(139, -18, 181), new THREE.Vector3(129, -19, 209), new THREE.Vector3(118, -19, 234),
    new THREE.Vector3(106, -18, 258), new THREE.Vector3(86, -16, 274), new THREE.Vector3(64, -14, 290),
    new THREE.Vector3(46, -13, 316), new THREE.Vector3(32, -12, 344), new THREE.Vector3(18, -12, 376), new THREE.Vector3(6, -12, 404),
  ];
  const flight = new THREE.CatmullRomCurve3(flightPts, false, 'centripetal'); flight.arcLengthDivisions = 800;
  const flightLen = flight.getLength();
  const runLen = flight.getLengths(800)[Math.round(800 / (flightPts.length - 1))]; // to the edge
  const gates = [['season-2027', 4], ['ib-diploma', 8], ['europe', 11], ['business-of-football', 13]].map(([id, pi]) => {
    const target = flightPts[pi]; let best = 0, bd = Infinity;
    for (let k = 0; k <= 1000; k++) { const q = flight.getPointAt(k / 1000); const dd = q.distanceTo(target); if (dd < bd) { bd = dd; best = k / 1000; } }
    const pos = flight.getPointAt(best), tan = flight.getTangentAt(best);
    const g = new THREE.Group(); g.position.copy(pos); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, fog: false });
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.12, 8, 96), mat);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(6.9, 0.04, 6, 96), mat);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(6.1, 64), new THREE.MeshBasicMaterial({ map: T.glow, color: 0xffffff, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    g.add(ring1, ring2, disc); group.add(g);
    return { id, pos, d: best * flightLen, group: g, mat, disc: disc.material, ring2 };
  });

  reflect.push([EIFFEL[0] + 30, 244, 0xffb860, 9, 60, 0.4], [NYC[0] - 30, 250, 0xffd29a, 14, 60, 0.3], [NYC[0] - 5, 244, 0xffd29a, 10, 50, 0.28], [STATUE[0], STATUE[1] - 16, 0xffc070, 3, 30, 0.45], [ARC[0] + 40, 232, 0xffe0b0, 5, 40, 0.25]);
  const refl = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ map: T.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), reflect.length);
  reflect.forEach(([, , c, , , o], i) => refl.setColorAt(i, new THREE.Color(c).multiplyScalar(o * 2.2)));
  refl.renderOrder = 3; refl.frustumCulled = false; group.add(refl);
  const rm4 = new THREE.Matrix4(), rq = new THREE.Quaternion(), rUp = new THREE.Vector3(0, 1, 0), rP = new THREE.Vector3(), rS = new THREE.Vector3();
  function update(t, dt, eqK, camPos) {
    if (camPos) reflect.forEach(([x, z, , w, len], i) => { rq.setFromAxisAngle(rUp, Math.atan2(x - camPos.x, z - camPos.z)); rm4.compose(rP.set(x, SEA + 0.35, z), rq, rS.set(w * (0.9 + 0.1 * Math.sin(t * 2 + i)), 1, len)); refl.setMatrixAt(i, rm4); });
    refl.instanceMatrix.needsUpdate = true;
    seaU.time.value = t;
    for (const g of gates) { g.ring2.rotation.z = t * 0.4; }
    if (!glider.worn) ring.material.opacity = eqK * (0.4 + 0.3 * Math.sin(t * 3));
    ring.scale.setScalar(1 + 0.06 * Math.sin(t * 3));
    glider.update(t);
    void camPos;
  }
  function setSky(hor, top, sun, mid) { seaU.hor.value.copy(hor); seaU.top.value.copy(top); seaU.sunCol.value.copy(sun); if (mid) seaU.mid.value.copy(mid); }

  return {
    group, glider, restQ, restP, walkCurve, standAt, flight, flightLen, runLen, update, setSky, sea,
    // swap in a real model of the tower when it has loaded (an iron-lattice scene, height in model units)
    useEiffel(scene) {
      const box = new THREE.Box3().setFromObject(scene), s = 70 / (box.max.y - box.min.y); // in scale with the skylines around it
      // floodlit at night: warm iron with a golden glow from inside the lattice
      const mat = new THREE.MeshStandardMaterial({ color: 0x7a5530, roughness: 0.5, metalness: 0.4, emissive: 0xd08a34, emissiveIntensity: 0.45, flatShading: true, side: THREE.DoubleSide });
      scene.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = false; } });
      const g = new THREE.Group(); g.add(scene); scene.scale.setScalar(s); scene.position.y = -box.min.y * s;
      g.position.set(EIFFEL[0], hAt(EIFFEL[0], EIFFEL[1]), EIFFEL[1]); g.rotation.y = 0.55; group.add(g);
      if (eiffelProc) eiffelProc.visible = false;
      const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xfff0c0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); beacon.position.y = 70; beacon.scale.setScalar(4); g.add(beacon);
      eiffelTop.set(EIFFEL[0], g.position.y + 74, EIFFEL[1]);
    },
    // the Statue of Liberty model replaces the statue and pedestal; the island, fort and torch flame stay
    useStatue(scene) {
      if (!statueProc) return;
      const { g, keep, flame, halo } = statueProc;
      for (const c of [...g.children]) if (!keep.has(c) && c !== flame && c !== halo) c.visible = false;
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene), H = box.max.y - box.min.y, s = 19.6 / H; // fort top to torch, in the group's units
      // colour by height: warm granite pedestal, green copper above it
      const stone = new THREE.Color(0xb8a48c), cu = new THREE.Color(0x6fb8a2);
      let top = null;
      scene.traverse((o) => {
        if (!o.isMesh) return;
        const pos = o.geometry.attributes.position, cols = new Float32Array(pos.count * 3), v = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          ((v.y - box.min.y) / H > 0.5 ? cu : stone).toArray(cols, i * 3);
          if (!top || v.y > top.y) top = v.clone();
        }
        o.geometry.setAttribute('color', new THREE.BufferAttribute(cols, 3));
        o.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1, flatShading: true, emissive: 0x3f7a66, emissiveIntensity: 0.35 }); // lifted so the copper still reads green against the sunset
      });
      const c = box.getCenter(new THREE.Vector3());
      scene.position.set(-c.x * s, 2.6 - box.min.y * s, -c.z * s); scene.scale.setScalar(s); g.add(scene);
      if (top) { // the flame sits on the model's torch, its highest point
        flame.position.set((top.x - c.x) * s, 2.6 + (top.y - box.min.y) * s + 0.3, (top.z - c.z) * s); halo.position.copy(flame.position);
      }
    },
    // the stadium model replaces the bowl; the lit pitch, floodlights and their glow stay
    useStadium(scene) {
      if (!stadiumProc) return;
      const { g, bowl, ring, pitch } = stadiumProc;
      bowl.visible = false;
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene), sz = box.getSize(new THREE.Vector3()), s = 31 / Math.max(sz.x, sz.z);
      const mat = new THREE.MeshStandardMaterial({ color: 0x4a4458, roughness: 0.7, flatShading: true, side: THREE.DoubleSide, emissive: 0x2a2236, emissiveIntensity: 0.4 });
      scene.traverse((o) => { if (o.isMesh) o.material = mat; });
      const c = box.getCenter(new THREE.Vector3());
      scene.scale.setScalar(s); scene.position.set(-c.x * s, -box.min.y * s, -c.z * s); g.add(scene);
      // find the stadium floor under the centre, and lay the lit pitch just above it
      // the lit pitch goes just above the model's own pitch (the highest low surface at the very centre)
      let floor = Infinity; const v = new THREE.Vector3();
      scene.traverse((o) => { if (!o.isMesh) return; const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          if (Math.abs(v.x - c.x) < sz.x * 0.36 && Math.abs(v.z - c.z) < sz.z * 0.36 && v.y < box.min.y + sz.y * 0.25) floor = Math.max(floor === Infinity ? -Infinity : floor, v.y); } });
      if (floor > -Infinity && floor < Infinity) pitch.position.y = (floor - box.min.y) * s + 0.12; // the top surface at the centre: the model's own pitch
      pitch.material.emissiveIntensity = 1.1; pitch.scale.set(1.45, 1, 1.45); // fill the bowl
      // the lit rim follows the model's top edge
      ring.position.y = sz.y * s - 0.25; ring.scale.set(sz.x * s * 0.86 / 29.6, sz.z * s * 0.86 / 29.6, 1);
    },
    gates, anchors: { stadium: stadiumTop, nyc: nycTop, europe: eiffelTop, between: new THREE.Vector3(85, SEA + 30, 470) },
    gliderAt: new THREE.Vector3(GLIDER[0], 0.6, GLIDER[1]),
  };
}

// A hang glider, nose along +z. Worn, the pilot's eyes sit under the keel, just behind the control bar.
function buildGlider(K) {
  const g = new THREE.Group(), frame = new THREE.Group(); g.add(frame);
  const tube = new THREE.MeshStandardMaterial({ color: 0xd9dee8, metalness: 0.7, roughness: 0.3, envMap: K.env });
  const N = new THREE.Vector3(0, 0, 0.95), K0 = new THREE.Vector3(0, 0.02, -0.62);
  const tips = [new THREE.Vector3(1.55, 0.06, -0.38), new THREE.Vector3(-1.55, 0.06, -0.38)];
  // the sail: billowed, a canvas with the three lines as stripes
  const tex = canvasTex(256, 128, (c, w, h) => {
    c.fillStyle = '#1f3c94'; c.fillRect(0, 0, w / 3, h); c.fillStyle = '#f7f3ea'; c.fillRect(w / 3, 0, w / 3, h); c.fillStyle = '#d8253a'; c.fillRect(2 * w / 3, 0, w / 3 + 1, h);
    c.fillStyle = 'rgba(0,0,0,.1)'; for (let x = 0; x < w; x += 21) c.fillRect(x, 0, 1, h); // the sail's battens
  });
  const pos = [], uv = [], idx = [], S = 12, C = 5;
  for (const [wi, tip] of tips.entries()) {
    const base = pos.length / 3;
    for (let i = 0; i <= S; i++) {
      const s = i / S, le = N.clone().lerp(tip, s), te = K0.clone().lerp(tip, s); te.z += Math.sin(s * Math.PI) * 0.16;
      for (let j = 0; j <= C; j++) { const v = j / C, p = le.clone().lerp(te, v); p.y += Math.sin(v * Math.PI) * 0.07 * (1 - s * 0.6); pos.push(p.x, p.y, p.z); uv.push(wi === 0 ? 0.5 - s * 0.5 : 0.5 + s * 0.5, 1 - v); }
    }
    for (let i = 0; i < S; i++) for (let j = 0; j < C; j++) { const a = base + i * (C + 1) + j, b = a + C + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); sg.setIndex(idx); sg.computeVertexNormals();
  const sail = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.75, emissive: 0xffd2a8, emissiveMap: tex, emissiveIntensity: 0.55 }));
  g.add(sail);
  frame.add(beam(K0, N, 0.012, 0.012, tube));
  for (const tip of tips) frame.add(beam(N, tip, 0.012, 0.009, tube));
  frame.add(beam(new THREE.Vector3(-0.95, 0.03, 0.02), new THREE.Vector3(0.95, 0.03, 0.02), 0.014, 0.014, tube));
  frame.add(beam(new THREE.Vector3(0, 0, 0.1), new THREE.Vector3(0, 0.3, 0.1), 0.014, 0.01, tube));
  // the control bar under the keel
  const hang = new THREE.Vector3(0, -0.01, 0.16), bl = new THREE.Vector3(-0.4, -0.52, 0.4), br = new THREE.Vector3(0.4, -0.52, 0.4);
  frame.add(beam(hang, bl, 0.006, 0.006, tube), beam(hang, br, 0.006, 0.006, tube));
  const bar = beam(bl, br, 0.008, 0.008, new THREE.MeshStandardMaterial({ color: 0x15181f, roughness: 0.6 })); frame.add(bar);
  // rigging wires
  const wl = [], W = (a, b) => wl.push(a.x, a.y, a.z, b.x, b.y, b.z);
  const kp = new THREE.Vector3(0, 0.3, 0.1);
  W(kp, N); W(kp, K0); for (const tip of tips) W(kp, tip);
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wl, 3));
  frame.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x9aa3b5, transparent: true, opacity: 0.45 })));
  const hit = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.9, 1.8), K.HIT); hit.position.set(0, -0.15, 0.15); g.add(hit);
  return {
    group: g, sail, hit, worn: false,
    // where it hangs relative to the eyes when worn (camera space: -z ahead)
    wornPos: new THREE.Vector3(0, 0.34, 0.02),
    update(t) { sail.position.y = Math.sin(t * 7.3) * 0.002; },
  };
}

// Streaks of air rushing past, in camera space. They answer the flight: in a turn they slide across and lean the
// other way, in a dive they stream upward, and they come in gusts rather than at one steady rate.
export function makeWind(scene, N = 90) {
  const pos = new Float32Array(N * 6), col = new Float32Array(N * 6), P = [];
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const lines = new THREE.LineSegments(geo, mat); lines.frustumCulled = false; lines.renderOrder = 4; scene.add(lines);
  let side = 0;
  const spawn = (p, far) => {
    let x, y; do { x = (Math.random() - 0.5) * 16 + side * 4; y = (Math.random() - 0.5) * 9; } while (Math.abs(x) < 1.8 && Math.abs(y) < 1.2);
    p.x = x; p.y = y; p.z = far ? -6 - Math.random() * 34 : -36 - Math.random() * 10; p.l = 0.5 + Math.random() * 1.8; p.b = 0.4 + Math.random() * 0.6; p.ph = Math.random() * 6;
  };
  for (let i = 0; i < N; i++) { const p = {}; spawn(p, true); P.push(p); }
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  let t = 0, vx = 0, vy = 0;
  return {
    // turn: yaw rate (rad/s, + = left); dive: how steeply down (0..1); k: 0..1 overall
    update(cam, speed, dt, k, turn = 0, dive = 0) {
      lines.visible = k > 0.01; if (!lines.visible) return;
      t += dt;
      vx += (turn * speed * 0.85 - vx) * Math.min(1, dt * 3); vy += (dive * speed * 0.9 - vy) * Math.min(1, dt * 3);
      side += (clamp(-turn * 1.5, -1, 1) - side) * Math.min(1, dt * 2); // more air on the outside of a turn
      const gust = 0.55 + 0.45 * Math.sin(t * 0.7) * Math.sin(t * 1.9 + 1), vz = speed * (1.2 + 0.5 * gust);
      cam.updateMatrixWorld();
      for (let i = 0; i < N; i++) {
        const p = P[i];
        p.z += vz * dt; p.x += vx * dt * 0.35; p.y += vy * dt * 0.35;
        if (p.z > 0.5 || Math.abs(p.x) > 14 || Math.abs(p.y) > 9) spawn(p, false);
        const len = p.l * (0.25 + speed / 11) * (0.7 + 0.6 * gust);
        a.set(p.x, p.y, p.z).applyMatrix4(cam.matrixWorld);
        b.set(p.x - vx * 0.03 * len, p.y - vy * 0.03 * len, p.z - len).applyMatrix4(cam.matrixWorld);
        pos.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6);
        const fadeIn = clamp((p.z + 40) / 10, 0, 1), br = k * p.b * fadeIn * (0.12 + 0.18 * gust + 0.12 * Math.min(1, Math.abs(turn) * 2) + 0.1 * dive) * (0.8 + 0.2 * Math.sin(t * 9 + p.ph));
        col.set([br, br * 0.95, br * 0.88, 0, 0, 0], i * 6);
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    },
  };
}

export { smooth, clamp };
