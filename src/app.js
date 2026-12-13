import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { AfterimagePass } from 'three/examples/jsm/postprocessing/AfterimagePass.js';
import { R, pose, COLOR, OFF, OPEN, STOPS, RIVER_S, STRIPE_W, STRIPE_H, clamp, lerp, smooth, smoother, near, rand, routeDist, ribbonGeo, revealTo, stadiumShape } from './route.js';
import { makeTextures, boardTex, photoPlaceholder, canvasTex, arrowTex } from './tex.js';
import { makeParticles, makeStreaks, makeTrails } from './fx.js';
import { buildStop, buildPlatform, buildFigure, buildTrain, buildPhotoBoard, DOOR, SEAT_TOP, sit } from './models.js';
import { ITEMS } from './content.js';
import { buildWorld } from './world.js';
import { wireSound, train as trainSound, horn as hornSound, chime, blip as sfx, beat, glide as glideSound } from './audio.js';
import { openViewer, wireStops, renderWork, initRoute } from './viewer.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { buildCliff, makeWind, edgeZ, SUN_DIR } from './cliff.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
const MODEL_URLS = { eiffel: '__EIFFEL_GLB__', statue: '__STATUE_GLB__', stadium: '__STADIUM_GLB__' }; // filled in by build.py
const RoundBox = (w, h, d) => new RoundedBoxGeometry(w, h, d, 2, Math.min(h, d) * 0.45);

const NIGHT = 0x0a1222;
const TRAIN_BACK = 6.0;   // the middle car stops this far before the station, so the lead car sits at the platform
const CAM_BACK = 2.4;
const MODELS = [null, 'captain', 'bakery', 'finish', 'nyc', 'screen', 'board', 'stadium', 'camera', 'plan-pitch', 'books', 'plane', 'trophy'];
const GLOW = { s: 3.4, b: 2.5, c: 8.5 };
const MS = 1.8; // model scale
const BLOCK = 7.5, STREET = 1.1; // city blocks on the ground texture, in scene units
const KEYS = ['b', 's', 'c', 'ub', 'fy', 'fz', 'ox', 'oz', 'cl'];
const dwell = (u) => smoother(clamp((u - 0.14) / 0.72, 0, 1));

// falling water: streaks that scroll down the cliff
function canvasFall() {
  const tx = canvasTex(64, 256, (g, w, h) => {
    g.fillStyle = 'rgba(200,220,255,0.35)'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 90; k++) { const x = Math.random() * w, y = Math.random() * h, l = 20 + Math.random() * 80; g.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.6})`; g.fillRect(x, y, 1 + Math.random() * 2, l); if (y + l > h) g.fillRect(x, y - h, 2, l); }
  });
  tx.wrapS = tx.wrapT = THREE.RepeatWrapping; return tx;
}

// ---------- page structure, shared by the 3D scene and the flat fallback ----------
function readStops() {
  const sections = [...document.querySelectorAll('[data-scene]')];
  const hero = sections.find(el => el.dataset.scene === 'hero');
  const stopEls = [hero, ...sections.filter(el => el.dataset.scene === 'stop')];
  const ST = stopEls.map((el, i) => ({
    el, s: STOPS[i], lines: (el.dataset.lines || 's').split(''), model: MODELS[i],
    plan: el.classList.contains('plan'), here: el.classList.contains('here'),
    name: el.dataset.name || el.querySelector('h1,h2').textContent.trim(),
    color: (el.style.getPropertyValue('--stop') || '#ffffff').trim(),
  }));
  return { sections, hero, stopEls, ST };
}

function measureAnchors({ sections, stopEls, hero }, cliff = false) {
  const maxY = Math.max(0, document.documentElement.scrollHeight - innerHeight);
  const out = [{ y: 0, kind: 'hero', idx: 0 }];
  const here = stopEls.findIndex(el => el.classList.contains('here'));
  for (const el of sections) {
    if (el === hero || (cliff && el.classList.contains('plan'))) continue;
    const r = el.getBoundingClientRect(), top = r.top + scrollY;
    const y = clamp(top + r.height / 2 - innerHeight / 2, 0, maxY);
    if (el.dataset.scene === 'end') out.push({ y: cliff ? maxY : y, kind: 'end', idx: cliff ? here + 1 : stopEls.length - 0.5, el });
    else out.push({ y, kind: 'stop', idx: stopEls.indexOf(el), el });
  }
  for (let i = 1; i < out.length; i++) out[i].y = Math.max(out[i].y, out[i - 1].y + 1);
  return out;
}

function locate(anchors) {
  const y = scrollY;
  let i = 0;
  while (i < anchors.length - 2 && y >= anchors[i + 1].y) i++;
  return { i, u: clamp((y - anchors[i].y) / Math.max(1, anchors[i + 1].y - anchors[i].y), 0, 1) };
}

// The display at the top: what is next, in its colour, and how far along the line you are.
function makeBar(ST, onStop, boarding) {
  const bar = document.querySelector('.bar');
  const stateEl = bar.querySelector('.state'), nameEl = bar.querySelector('.name'), posEl = bar.querySelector('.pos');
  const LAST = ST.length - 1, HERE = ST.findIndex(t => t.here);
  bar.querySelector('.ticks').innerHTML = ST.map((t, i) =>
    `<a href="#${t.el.id}"${t.plan ? ' class="p"' : ''} style="left:${(i / LAST * 100).toFixed(3)}%;--c:${t.color}" aria-label="${t.name}" title="${t.name}"></a>`).join('');
  let shown = '';
  return (anchors, seg, u) => {
    const A = anchors[seg], B = anchors[seg + 1] || A;
    let state, i;
    const bs = A.kind === 'hero' ? (boarding ? boarding() : 'boarding') : '';
    if (bs === 'boarding') { i = 0; state = 'Now boarding'; }
    else if (bs === 'closing') { i = 0; state = 'Doors closing'; }
    else if (bs) { i = 1; state = u > 0.86 ? 'This stop' : 'Next stop'; }
    else if (B.kind === 'end' && u > 0.5) { i = -1; state = 'Your stop'; }
    else if (u < 0.2 || B.kind === 'end') { i = A.idx; state = i === HERE ? 'You are here' : ST[i].plan ? 'Planned' : 'This stop'; }
    else if (u > 0.86) { i = B.idx; state = i === HERE ? 'You are here' : ST[i].plan ? 'Planned' : 'This stop'; }
    else { i = B.idx; state = ST[i].plan ? 'Coming up' : 'Next stop'; }
    const name = i < 0 ? 'Work with me' : ST[i].name, color = i < 0 ? '#ffffff' : ST[i].color;
    const key = state + '|' + name;
    if (key !== shown) {
      shown = key;
      bar.style.setProperty('--stop', color);
      stateEl.textContent = state; nameEl.textContent = name;
      bar.classList.toggle('home', i === 0);
      bar.classList.remove('flip'); void bar.offsetWidth; bar.classList.add('flip');
      if (onStop) onStop(i, state, name, color);
    }
    posEl.style.left = (clamp(lerp(A.idx, B.idx, u), 0, LAST) / LAST * 100).toFixed(2) + '%';
  };
}

// Evidence buttons, the Work page and its route: plain page features, wired once whatever renders the ride.
let wired = false;
function wirePage(hooks) {
  if (wired) return; wired = true;
  wireStops((sec) => (sec.style.getPropertyValue('--stop') || '#ffffff').trim());
  wireSound();
  renderWork();
  initRoute(hooks);
}

// Without WebGL: a flat drawing of the network, and the banner still follows the page.
function flatMode(P) {
  document.documentElement.classList.add('flat'); document.documentElement.classList.remove('cliff');
  const box = document.getElementById('flatmap');
  const { ST } = P, sHere = ST.find(t => t.here).s;
  if (box) {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    const pts = (off, a, b) => { const o = []; for (let q = a; q <= b; q += 0.6) { const p = R.at(q), x = p.x - p.ty * off, y = -(p.y + p.tx * off); minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); o.push(`${x.toFixed(2)},${y.toFixed(2)}`); } return o.join(' '); };
    let svg = '';
    for (const k of ['b', 's', 'c']) {
      const hex = '#' + COLOR[k].toString(16).padStart(6, '0');
      svg += `<polyline points="${pts(OFF[k], OPEN[k], sHere)}" fill="none" stroke="${hex}" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round"/>`;
      svg += `<polyline points="${pts(OFF[k], sHere, R.total - 0.6)}" fill="none" stroke="${hex}" stroke-opacity=".5" stroke-width="0.45" stroke-dasharray="1 0.8"/>`;
    }
    for (const t of ST) { const p = R.at(t.s); svg += `<circle cx="${p.x.toFixed(2)}" cy="${(-p.y).toFixed(2)}" r="1.1" fill="${t.color}" stroke="#0a1222" stroke-width="0.3"/>`; }
    const pad = 4;
    box.innerHTML = `<svg viewBox="${(minX - pad).toFixed(1)} ${(minY - pad).toFixed(1)} ${(maxX - minX + 2 * pad).toFixed(1)} ${(maxY - minY + 2 * pad).toFixed(1)}" role="img" aria-label="Map of the route">${svg}</svg>`;
  }
  wirePage();
  const bar = makeBar(ST);
  let anchors = [];
  const upd = () => { const { i, u } = locate(anchors); bar(anchors, i, u); };
  const re = () => { anchors = measureAnchors(P); upd(); };
  addEventListener('scroll', upd, { passive: true });
  addEventListener('resize', re);
  addEventListener('load', re);
  re();
}

function main() {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touchUI = matchMedia('(pointer: coarse)').matches;
  const still = !!window.__STILL;
  const canvas = document.getElementById('scene');
  const P = readStops();
  const { hero, ST } = P;
  const HERE = ST.findIndex(t => t.here);
  const sHere = ST[HERE].s;
  const S_END = R.total - TRAIN_BACK - 1.2; // the middle car, with the train at the buffers
  const LAST = ST.length - 1;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    if (!renderer.getContext()) throw new Error('no context');
  } catch (e) { flatMode(P); return; }
  renderer.debug.checkShaderErrors = !!window.__DEBUG; // reading the error log makes the browser wait for every shader
  const phone = Math.min(innerWidth, innerHeight) < 600;
  // The ride ends on a clifftop instead of running through the planned stations; their goals are out in the view.
  root.classList.add('cliff');
  const endEl = document.getElementById('contact');
  const barST = [...ST.slice(0, HERE + 1), { el: endEl, name: 'The lookout', color: '#ffb35c', plan: false, here: false }];
  const LOOK_I = HERE + 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(NIGHT);
  scene.fog = new THREE.Fog(NIGHT, 40, 160);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const T = makeTextures();

  const hemi = new THREE.HemisphereLight(0x8090b8, 0x0a0f1a, 0.26 * Math.PI); scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xb7c4ff, 0.3 * Math.PI);
  moon.castShadow = true;
  const mapSize = phone ? 1024 : 2048;
  moon.shadow.mapSize.set(mapSize, mapSize);
  moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.02;
  moon.shadow.camera.near = 1; moon.shadow.camera.far = 110;
  scene.add(moon, moon.target);
  const MOON_OFF = new THREE.Vector3(-12, 26, 11);

  // the city's ground, out to where the land stops at the cliff (same tiling as a 900 x 900 plane)
  const groundGeo = (() => {
    const pos = [], uv = [], idx = [], xs = [];
    for (let x = -450; x <= 450; x += 2) xs.push(x);
    xs.forEach((x, i) => {
      const e = Math.min(450, edgeZ(x));
      pos.push(x, 0, -450, x, 0, e); uv.push((x + 450) / 900, 1, (x + 450) / 900, (450 - e) / 900);
      if (i < xs.length - 1) { const o = i * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  })();
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ map: T.streets, roughness: 0.95 }));
  ground.receiveShadow = true; scene.add(ground);

  function pool(color, size, opacity) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: T.glow, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.scale.set(size, size, 1); m.position.y = 0.014; m.renderOrder = 2;
    return m;
  }
  const MAT = {
    dark: new THREE.MeshStandardMaterial({ color: 0x252e45, roughness: 0.85 }),
    deep: new THREE.MeshStandardMaterial({ color: 0x161c2c, roughness: 0.9 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x9aa3b5, metalness: 0.75, roughness: 0.32, envMap: env, envMapIntensity: 0.45 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf1f3f8, roughness: 0.5 }),
    lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.96, 0.86).multiplyScalar(2.2) }),
    warm: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.74, 0.4).multiplyScalar(1.5) }),
    red: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.08, 0.05).multiplyScalar(2.2) }),
    orange: new THREE.MeshStandardMaterial({ color: 0xff6319, emissive: 0xff6319, emissiveIntensity: 0.35, roughness: 0.5 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xd9a27c, roughness: 0.75 }),
    hair: new THREE.MeshStandardMaterial({ color: 0x2b1c13, roughness: 0.9, flatShading: true }),
    jacket: new THREE.MeshStandardMaterial({ color: 0x1f2a42, roughness: 0.8 }),
    denim: new THREE.MeshStandardMaterial({ color: 0x4a5f86, roughness: 0.85 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x6b4a33, roughness: 0.8 }),
  };
  const HIT = new THREE.MeshBasicMaterial({ visible: false });
  const ghostFill = new THREE.MeshBasicMaterial({ color: 0x9fb6ff, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending });
  const ghostLine = new THREE.LineBasicMaterial({ color: new THREE.Color(0.75, 0.82, 1).multiplyScalar(1.3), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending });
  const fx = makeParticles(scene, T.dot);
  const K = { T, MAT, HIT, env, pool, fx, sound: sfx, scene, ghostFill, ghostLine };

  // ---------- tracks ----------
  const lines = {};
  for (const k of ['s', 'b', 'c']) {
    const col = new THREE.Color(COLOR[k]);
    const base = new THREE.Mesh(ribbonGeo([[OFF[k], OPEN[k], sHere]], STRIPE_H, STRIPE_W, false),
      new THREE.MeshStandardMaterial({ color: col.clone().multiplyScalar(0.55), emissive: col, emissiveIntensity: 0.28, roughness: 0.45, metalness: 0.1 }));
    base.castShadow = true; base.receiveShadow = true;
    const core = new THREE.Mesh(ribbonGeo([[OFF[k], OPEN[k], sHere]], STRIPE_H + 0.004, 0.15, true), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(GLOW[k]) }));
    const dashes = [];
    for (let q = sHere + 0.7; q < R.total - 0.4; q += 1.3) dashes.push([OFF[k], q, Math.min(q + 0.75, R.total - 0.4)]);
    const plan = new THREE.Mesh(ribbonGeo(dashes, 0.03, 0.24, true), new THREE.MeshBasicMaterial({ color: col.clone().lerp(new THREE.Color(0x8796b8), 0.4).multiplyScalar(0.8), transparent: true, opacity: 0 }));
    scene.add(base, core, plan);
    lines[k] = { base, core, plan };
  }

  // the rail corridor: a gravel bed under the lines, edged with low kerbs
  {
    const bed = ribbonGeo([[0, 0.2, R.total - 0.2]], 0.012, 3.9, true);
    const uvs = [], P = bed.attributes.position; for (let i = 0; i < P.count; i++) uvs.push(P.getX(i) / 2, P.getZ(i) / 2);
    bed.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    const m = new THREE.Mesh(bed, new THREE.MeshStandardMaterial({ map: T.ballast, roughness: 1, color: 0xb8b4ae })); m.receiveShadow = true; scene.add(m);
    for (const off of [2.0, -2.0]) { const k = new THREE.Mesh(ribbonGeo([[off, 0.2, R.total - 0.2]], 0.06, 0.1, false), new THREE.MeshStandardMaterial({ color: 0x5a6172, roughness: 0.8 })); k.receiveShadow = true; scene.add(k); }
  }

  // ---------- stations, each lit in its own colour ----------
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x1c2232, metalness: 0.6, roughness: 0.4, envMap: env, envMapIntensity: 0.4 });
  const planRim = new THREE.MeshStandardMaterial({ color: 0x8a96b0, emissive: 0x8a96b0, emissiveIntensity: 0.35, roughness: 0.6 });
  const markers = ST.map((t) => {
    const offs = t.lines.map(k => OFF[k]);
    const lo = Math.min(...offs), hi = Math.max(...offs), mid = (lo + hi) / 2, span = hi - lo;
    const p = R.at(t.s), nx = -p.ty, ny = p.tx;
    const g = new THREE.Group();
    g.position.set(p.x + nx * mid, 0, -(p.y + ny * mid));
    g.rotation.y = Math.atan2(ny, nx);
    const c = new THREE.Color(t.color);
    const topMat = new THREE.MeshStandardMaterial({ color: t.plan ? c.clone().multiplyScalar(0.25) : c, emissive: c, emissiveIntensity: t.plan ? 0.3 : 0.6, roughness: 0.5 });
    const rim = new THREE.Mesh(stadiumShape(span, 0.62, 0.13), t.plan ? planRim : rimMat);
    const top = new THREE.Mesh(stadiumShape(span, 0.47, 0.2), topMat);
    rim.castShadow = top.castShadow = true;
    g.add(rim, top); scene.add(g);
    const glow = pool(t.color, 5.5, t.plan ? 0.08 : 0.22);
    glow.position.x = g.position.x; glow.position.z = g.position.z; scene.add(glow);
    return { g, span, nx, ny, topMat, glow, base: t.plan ? 0.3 : 0.6 };
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.0, 2.15, 72), new THREE.MeshBasicMaterial({ color: new THREE.Color(ST[HERE].color), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  ring.rotation.x = -Math.PI / 2; ring.position.copy(markers[HERE].g.position).setY(0.03); scene.add(ring);

  // ---------- the river and its bridge ----------
  const rp = R.at(RIVER_S), rn = { x: -rp.ty, y: rp.tx };
  const riverPts = [];
  for (let k = -150; k <= 150; k += 2) {
    const wob = Math.sin(k * 0.07) * 6 + (Math.sin(k * 0.19 + 1) - Math.sin(1)) * 2;
    riverPts.push(new THREE.Vector2(rp.x + rn.x * k + rp.tx * wob, rp.y + rn.y * k + rp.ty * wob));
  }
  const riverHalf = 3.4;
  // the river runs to the cliff and falls into the sea: only the part on land is drawn as a river
  let rv0 = 0; while (rv0 < riverPts.length - 1 && -riverPts[rv0].y > edgeZ(riverPts[rv0].x) - 1.2) rv0++;
  const RV = riverPts.slice(rv0);
  {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i < RV.length; i++) {
      const a = RV[Math.max(0, i - 1)], b = RV[Math.min(RV.length - 1, i + 1)];
      const tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1, nx = -ty / l, ny = tx / l, p = RV[i];
      pos.push(p.x + nx * riverHalf, 0.012, -(p.y + ny * riverHalf), p.x - nx * riverHalf, 0.012, -(p.y - ny * riverHalf));
      uv.push(i * 0.25, 0, i * 0.25, 1);
      if (i < RV.length - 1) { const o = i * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const water = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x0b2a52, emissive: 0x08244a, emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.25 }));
    water.receiveShadow = true; scene.add(water);
    const shimmer = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: T.water, color: new THREE.Color(1.2, 1.3, 1.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 }));
    shimmer.position.y = 0.004; scene.add(shimmer);
  }
  const reflections = [], boats = [];
  let skyline = null;
  {
    const bankMat = new THREE.MeshStandardMaterial({ color: 0x3a4660, roughness: 0.8 });
    const lampPts = [];
    for (const sgn of [1, -1]) {
      const pos = [], idx = [];
      for (let i = 0; i < RV.length; i++) {
        const a = RV[Math.max(0, i - 1)], b = RV[Math.min(RV.length - 1, i + 1)];
        const tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1, nx = -ty / l * sgn, ny = tx / l * sgn, p = RV[i];
        for (const d of [riverHalf - 0.05, riverHalf + 0.28]) pos.push(p.x + nx * d, 0.05, -(p.y + ny * d));
        { const lx = p.x + nx * (riverHalf + 0.5), ly = p.y + ny * (riverHalf + 0.5); if (routeDist(lx, ly) > 2.6) lampPts.push([lx, ly]); }
        if (i < RV.length - 1) { const o = i * 2; if (sgn > 0) idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); else idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      scene.add(new THREE.Mesh(g, bankMat));
    }
    const lampGeo = new THREE.SphereGeometry(0.045, 8, 6);
    const lamps = new THREE.InstancedMesh(lampGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.78, 0.5).multiplyScalar(1.7) }), lampPts.length);
    const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: T.glow, color: 0xffcf8a, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }), lampPts.length);
    const m4 = new THREE.Matrix4();
    lampPts.forEach(([x, y], i) => { m4.makeTranslation(x, 0.42, -y); lamps.setMatrixAt(i, m4); m4.makeTranslation(x, 0.03, -y); pools.setMatrixAt(i, m4); });
    pools.renderOrder = 2;
    scene.add(lamps);
  }
  let bridgeI = 0; { let bd = Infinity; RV.forEach((q, i) => { const d = Math.hypot(q.x - rp.x, q.y - rp.y); if (d < bd) { bd = d; bridgeI = i; } }); }
  const riverDist = (x, y) => { let b = Infinity; for (const p of riverPts) b = Math.min(b, Math.hypot(p.x - x, p.y - y)); return b; };
  let waterfallTex = null;
  {
    const p = RV[0], q = RV[1], tx = q.x - p.x, ty = q.y - p.y, l = Math.hypot(tx, ty) || 1, nx = -ty / l, ny = tx / l;
    const fall = canvasFall(), pos = [], uv = [], idx = [], R2 = 8;
    for (let r = 0; r <= R2; r++) {
      const f = r / R2, y = lerp(0.01, -40, f), out = Math.pow(f, 0.7) * 4.2;
      for (const s of [1, -1]) pos.push(p.x + nx * riverHalf * s, y, -(p.y + ny * riverHalf * s) + out);
      uv.push(0, f * 3, 1, f * 3);
      if (r < R2) { const o = r * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: fall, color: new THREE.Color(0.9, 0.95, 1.1), transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    m.renderOrder = 2; scene.add(m);
    const mist = pool(0xdfe8ff, 26, 0.3); mist.position.set(p.x, -39.4, -p.y + 5); scene.add(mist);
    waterfallTex = fall;
  }
  {
    const deck = new THREE.Mesh(ribbonGeo([[0, RIVER_S - 5.2, RIVER_S + 5.2]], 0.04, 3.9, false), new THREE.MeshStandardMaterial({ color: 0x2a3348, roughness: 0.6, metalness: 0.4 }));
    deck.receiveShadow = true; scene.add(deck);
    const steel = new THREE.MeshStandardMaterial({ color: 0x5a6882, metalness: 0.7, roughness: 0.35, envMap: env, envMapIntensity: 0.5, emissive: 0x2a3550, emissiveIntensity: 0.4 });
    for (const off of [2.0, -2.0]) {
      scene.add(new THREE.Mesh(ribbonGeo([[off, RIVER_S - 5.2, RIVER_S + 5.2]], 0.07, 0.07, false, 0.42), steel));
      for (let q = RIVER_S - 5.2, i = 0; q <= RIVER_S + 5.2; q += 0.8, i++) {
        const p = R.at(q), post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.46, 0.05), steel);
        post.position.set(p.x - p.ty * off, 0.23, -(p.y + p.tx * off)); scene.add(post);
        if (i % 2 === 0) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), MAT.lamp); l.position.set(post.position.x, 0.52, post.position.z); scene.add(l); }
      }
    }
  }

  // ---------- the departure platform, its board and Oscar ----------
  const p0 = R.at(ST[0].s);
  const plat = buildPlatform(K);
  plat.group.position.set(p0.x, 0, -p0.y);
  plat.group.rotation.y = Math.atan2(p0.ty, p0.tx);
  scene.add(plat.group);
  plat.group.updateMatrixWorld(true);
  const fig = buildFigure();
  // Where Oscar's eyes go in the opening, in the platform's own frame (x along the track, +z toward the platform).
  const EYE = 0.435, DOOR_X = -TRAIN_BACK + 3.315 - 0.95, IN_FLOOR = DOOR.floor, SEATED_EYE = SEAT_TOP + 0.016 + 0.23;
  const FPK = {
    e0: new THREE.Vector3(-2.3, plat.top + EYE, 1.55),
    out: new THREE.Vector3(DOOR_X, plat.top + EYE, 1.1),
    inn: new THREE.Vector3(DOOR_X + 0.05, IN_FLOOR + EYE, 0.1),
    seat: new THREE.Vector3(DOOR_X + 0.1, SEATED_EYE, -0.235),
    float: new THREE.Vector3(DOOR_X + 0.1, plat.top + EYE + 0.05, 1.35),
    tDoor: new THREE.Vector3(DOOR_X, 0.62, -0.3),
    tAisle: new THREE.Vector3(DOOR_X + 1.0, 0.56, -0.1),
  };
  // he sits on the far bench facing the door, opposite one of its windows, and rides along inside the lead car
  fig.position.set(DOOR.xa + 0.3, SEAT_TOP + 0.016 - 0.225 * fig.scale.y, -0.245); fig.rotation.y = 0; sit(fig); fig.visible = false;
  const figHit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.75, 0.5), HIT); figHit.position.y = 0.32; fig.add(figHit);
  const boardGroup = new THREE.Group(); scene.add(boardGroup);
  const boardBack = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.06), new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.6, transparent: true }));
  const boardFace = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true }));
  let boardKey = '';
  boardFace.position.z = 0.031;
  boardGroup.add(boardBack, boardFace);
  const boardCorners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const hangers = [0, 1].map(() => { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 6, 6), MAT.steel); scene.add(h); return h; });

  // ---------- the models beside each stop ----------
  const stops = ST.map((t) => {
    if (!t.model) return null;
    const m = buildStop(t.model, K);
    const size = MS * (t.plan ? 1.25 : 1) * (t.model === 'finish' ? 1.3 : 1);
    m.group.scale.setScalar(size);
    m.ms = size;
    scene.add(m.group);
    const hint = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.02, 56), new THREE.MeshBasicMaterial({ color: new THREE.Color(t.color).multiplyScalar(1.5), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    hint.rotation.x = -Math.PI / 2; scene.add(hint);
    m.hint = hint;
    m.hits.forEach(h => { h.userData.owner = { click: (tt) => m.click(tt) }; });
    return m;
  });
  const farSide = ST.map(() => -1);
  function placeModels(off) {
    const len = Math.hypot(off.x, off.z) || 1, cx = off.x / len, cz = off.z / len;
    ST.forEach((t, i) => {
      const p = R.at(t.s), nx = -p.ty, ny = p.tx;
      farSide[i] = nx * cx + (-ny) * cz > 0.05 ? -1 : 1;
      const m = stops[i]; if (!m) return;
      m.group.position.set(p.x + nx * 2.9 * farSide[i], 0, -(p.y + ny * 2.9 * farSide[i]));
      m.group.rotation.y = Math.atan2(-cx, -cz);
      m.group.updateMatrixWorld(true);
      // the ring sits under the middle of what you can click, whatever the model
      const hb = new THREE.Box3(); (m.hits || []).forEach(h => hb.expandByObject(h));
      const c = hb.isEmpty() ? m.group.localToWorld(new THREE.Vector3(0, 0, 1.3)) : hb.getCenter(new THREE.Vector3());
      m.hint.position.set(c.x, 0.06, c.z); // just above any ground pieces in the model
    });
  }

  // ---------- lit photo frames at the stops that have photos ----------
  const loader = new THREE.TextureLoader();
  const boards = ITEMS.filter(it => it.board).map((it) => {
    const si = ST.findIndex(t => t.el.id === it.stop);
    if (si < 0) return null;
    const b = buildPhotoBoard(K, ST[si].color, photoPlaceholder(it.art));
    scene.add(b.group);
    b.hits.forEach(h => { h.userData.owner = { click: () => openViewer(it.id) }; });
    const framed = (it.photos || []).filter(ph => ph.frame); // 3:2 versions made for the frame
    let asked = false;
    // fetched when the train is a stop or two away, and sent to the graphics card as each one arrives
    const load = () => {
      if (asked || !framed.length) return; asked = true;
      const got = framed.map(() => null);
      framed.forEach((ph, k) => loader.load(ph.frame, (tx) => {
        tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; renderer.initTexture(tx);
        got[k] = tx; b.setPhotos(got.filter(Boolean));
      }, undefined, () => {}));
    };
    return { it, b, si, load };
  }).filter(Boolean);
  const loadBoards = (i) => { for (const B of boards) if (still || Math.abs(B.si - i) <= 2) B.load(); };

  // ---------- Brisbane at night: towers, and jacarandas in flower ----------
  const exclusions = ST.filter(t => !t.plan).map(t => { const p = R.at(t.s); return { x: p.x, y: p.y, r: 8.5 }; });
  exclusions.push({ x: p0.x - p0.tx * 5, y: p0.y - p0.ty * 5, r: 13 });
  const onStreet = (x, y, r) => { const bx = ((x % BLOCK) + BLOCK) % BLOCK, by = ((-y % BLOCK) + BLOCK) % BLOCK; return bx < STREET / 2 + r || bx > BLOCK - STREET / 2 - r || by < STREET / 2 + r || by > BLOCK - STREET / 2 - r; };
  const clear = (x, y, r) => exclusions.every(e => Math.hypot(e.x - x, e.y - y) > e.r + r) && riverDist(x, y) > riverHalf + 1 + r && -y < edgeZ(x) - 15 - r;
  // ---------- the wider city: districts, landmarks, roads and traffic ----------
  let wb = { minX: 1e9, maxX: -1e9, minY: 1e9, maxY: -1e9 };
  for (let q = 0; q <= R.total; q += 2) { const p = R.at(q); wb.minX = Math.min(wb.minX, p.x); wb.maxX = Math.max(wb.maxX, p.x); wb.minY = Math.min(wb.minY, p.y); wb.maxY = Math.max(wb.maxY, p.y); }
  const world = buildWorld({ scene, T, MAT, env, pool, routeDist, riverPts, riverDist, riverHalf, clear, onStreet, box: wb });

  // ---------- Brisbane at night: jacarandas in flower along the line ----------
  {
    const rnd = rand(4242);
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (let q = 0; q <= R.total; q += 2) { const p = R.at(q); minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s4 = new THREE.Vector3(), p4 = new THREE.Vector3(), yAx = new THREE.Vector3(0, 1, 0);
    const trees = [];
    for (let i = 0; i < 1400 && trees.length < 230; i++) {
      const q = rnd() * R.total, p = R.at(q), side = rnd() < 0.5 ? -1 : 1, d = 2.9 + rnd() * 3.8;
      const x = p.x - p.ty * d * side, y = p.y + p.tx * d * side;
      if (routeDist(x, y) < 2.7 || !clear(x, y, 0.4) || world.onRoad(x, y, 0.6)) continue;
      if (trees.some(t => Math.hypot(t.x - x, t.y - y) < 1.3)) continue;
      trees.push({ x, y, s: 0.75 + rnd() * 0.6 });
    }
    const canopy = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.46, 0), new THREE.MeshStandardMaterial({ color: 0x8a63e0, emissive: 0x4b2f9a, emissiveIntensity: 0.35, roughness: 0.8, flatShading: true }), trees.length);
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.07, 0.6, 6).translate(0, 0.3, 0), new THREE.MeshStandardMaterial({ color: 0x3a2a22, roughness: 0.9 }), trees.length);
    const petals = new THREE.InstancedMesh(new THREE.CircleGeometry(0.7, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8f73e6, transparent: true, opacity: 0.28, depthWrite: false }), trees.length);
    trees.forEach((t, i) => {
      q4.setFromAxisAngle(yAx, rnd() * 6);
      m4.compose(p4.set(t.x, 0.62 * t.s + 0.25, -t.y), q4, s4.set(t.s, t.s * 0.85, t.s)); canopy.setMatrixAt(i, m4);
      m4.compose(p4.set(t.x, 0, -t.y), q4, s4.set(t.s, t.s, t.s)); trunk.setMatrixAt(i, m4);
      m4.compose(p4.set(t.x, 0.016, -t.y), q4, s4.set(t.s, 1, t.s)); petals.setMatrixAt(i, m4);
    });
    canopy.castShadow = true;
    scene.add(canopy, trunk, petals);
  }

  // ---------- the sky: a horizon glow, stars, and a distant skyline ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x02040b) }, mid: { value: new THREE.Color(0x060a18) }, hor: { value: new THREE.Color(NIGHT) }, glow: { value: new THREE.Color(0x3b2a6e) }, sunCol: { value: new THREE.Color(0) }, sunDir: { value: SUN_DIR.clone() }, dusk: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform vec3 glow; uniform vec3 sunCol; uniform vec3 sunDir; uniform float dusk; varying vec3 vP;
void main(){
  float h = clamp(vP.y, 0.0, 1.0);
  vec3 c = mix(hor, mid, smoothstep(0.0, mix(0.25, 0.14, dusk), h));
  c = mix(c, top, smoothstep(mix(0.25, 0.14, dusk), 0.55, h));
  c += glow * smoothstep(0.0, 0.04, h) * exp(-h * 9.0) * 0.55;
  // toward the sun the sky is warmer and brighter, away from it darker
  float az = 0.5 + 0.5 * dot(normalize(vP.xz + vec2(1e-4)), normalize(sunDir.xz));
  c = mix(c, c * (0.5 + 0.7 * az), dusk * 0.85);
  float sd = max(dot(vP, sunDir), 0.0);
  c += sunCol * (smoothstep(0.99955, 0.99975, sd) * 6.0 + pow(sd, 260.0) * 0.9 + pow(sd, 18.0) * 0.32 * exp(-h * 6.0));
  gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  }));
  sky.renderOrder = -2; scene.add(sky);
  const starMat = new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, transparent: true });
  {
    const rs = rand(99), sp = [], sc = [];
    for (let i = 0; i < 900; i++) {
      const y = 0.08 + rs() * 0.9, a = rs() * Math.PI * 2, r = Math.sqrt(1 - y * y);
      sp.push(Math.cos(a) * r * 380, y * 380, Math.sin(a) * r * 380);
      const b = 0.35 + rs() * 0.65; sc.push(b, b, b * (0.9 + rs() * 0.2));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
    const stars = new THREE.Points(g, starMat);
    stars.renderOrder = -1; sky.add(stars);
  }
  {
    const rs = rand(7), list = [];
    const cx = 63, cy = -30;
    for (let i = 0; i < 260; i++) {
      const a = rs() * Math.PI * 2, r = 92 + rs() * 70, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      const w0 = 2.5 + rs() * 4, d0 = 2.5 + rs() * 4, h0 = 5 + Math.pow(rs(), 1.8) * 24;
      if (-y < 50) list.push({ x, y, w: w0, d: d0, h: h0 });
    }
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
    const uv = geo.attributes.uv; for (let i = 8; i < 16; i++) uv.setXY(i, 0.01, 0.01);
    const mat = new THREE.MeshBasicMaterial({ map: T.windows(61, false, 6, 26), color: new THREE.Color(0.62, 0.62, 0.7), fog: false });
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s4 = new THREE.Vector3(), p4 = new THREE.Vector3();
    list.forEach((b, i) => { m4.compose(p4.set(b.x, 0, -b.y), q4, s4.set(b.w, b.h, b.d)); inst.setMatrixAt(i, m4); });
    scene.add(inst); skyline = inst;
  }
  // lamps on the bridge reflected in the water, and two ferries on the river
  {
    const refl = new THREE.MeshBasicMaterial({ map: T.glow, color: new THREE.Color(1, 0.85, 0.6), transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const off of [2.0, -2.0]) for (let q = RIVER_S - 5.2, i = 0; q <= RIVER_S + 5.2; q += 0.8, i++) {
      if (i % 2) continue;
      const p = R.at(q), x = p.x - p.ty * off, y = p.y + p.tx * off;
      if (riverDist(x, y) > riverHalf - 0.3) continue;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 2.6), refl); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, -y); m.renderOrder = 2; m.userData.refl = true; scene.add(m);
      reflections.push(m);
    }
    for (let k = 0; k < 2; k++) {
      const boat = new THREE.Group();
      const hull = new THREE.Mesh(RoundBox(1.5, 0.16, 0.42), new THREE.MeshStandardMaterial({ color: 0x1b2438, roughness: 0.6 })); hull.position.y = 0.1; boat.add(hull);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.34), new THREE.MeshStandardMaterial({ color: 0xe6ebf2, roughness: 0.5, emissive: 0xffd9a0, emissiveIntensity: 0.0 })); cabin.position.set(-0.05, 0.27, 0); boat.add(cabin);
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.07, 0.35), MAT.warm); win.position.set(-0.05, 0.29, 0); boat.add(win);
      const bow = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), MAT.lamp); bow.position.set(0.76, 0.22, 0); boat.add(bow);
      const wake = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.5), new THREE.MeshBasicMaterial({ map: T.streak, color: 0x9fb6ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
      wake.rotation.x = -Math.PI / 2; wake.position.set(-1.9, 0.03, 0); boat.add(wake);
      const pool2 = pool(0xffd9a0, 1.8, 0.25); pool2.position.y = 0.025; boat.add(pool2);
      scene.add(boat); boats.push({ boat, u: k * 0.5, dir: k ? -1 : 1 });
    }
  }

  // ---------- the train ----------
  const train = buildTrain(K);
  train.interior.add(fig);
  let waveT = -9;
  train.hits.forEach(h => { h.userData.owner = { click: (t) => {
    train.honk(t); hornSound(false);
    fx.emit({ at: train.nose(), count: 70, colors: ['#' + train.livery.color.getHexString(), '#ffffff'], speed: 3.2, dir: [0, 0, 0], spread: 1, cone: 0.15, life: 0.8, size: 0.09, gravity: 0, drag: 0.82, bright: 2 });
  } }; });
  figHit.userData.owner = { click: (t) => { waveT = t; sfx('beep'); } };
  // ---------- the end of the line: the cliff, the view, the glider ----------
  const endP = R.at(R.total);
  const cliff = buildCliff(K, { lineColors: [['b', OFF.b], ['s', OFF.s], ['c', OFF.c]].map(([k, o]) => [o, COLOR[k]]), trackEnd: { x: endP.x, z: -endP.y } });
  scene.add(cliff.group);
  // The three landmark models are their own files. Until one arrives (or if it can't), the version drawn in code stands in.
  const landmarks = Promise.all([['eiffel', 'useEiffel'], ['statue', 'useStatue'], ['stadium', 'useStadium']].map(([name, use]) =>
    new GLTFLoader().loadAsync(MODEL_URLS[name]).then((g) => { cliff[use](g.scene); if (started) warm(cliff.group); }).catch((e) => console.warn('model', name, e))));
  const wind = reduce ? null : makeWind(scene);
  // arrows of light on the track, running on toward the next stop, and the ring that spreads from a station on arrival
  const AN = 12, arrows = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.62, 0.62).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: arrowTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), AN);
  arrows.frustumCulled = false; arrows.renderOrder = 4; arrows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < AN; i++) arrows.setColorAt(i, new THREE.Color(0));
  scene.add(arrows);
  const arM = new THREE.Matrix4(), arC = new THREE.Color(), WHITE = new THREE.Color(1, 1, 1);
  function placeArrows(s, t, k, next) {
    arrows.visible = k > 0.02; if (!arrows.visible) return;
    for (let i = 0; i < AN; i++) {
      const u = ((i + (reduce ? 0 : t * 1.5)) % AN) / AN, q = s + 7.7 + u * AN * 0.95, p = R.at(Math.min(q, R.total));
      arM.makeRotationY(Math.atan2(p.ty, p.tx)).setPosition(p.x, 0.17, -p.y); arrows.setMatrixAt(i, arM);
      const a = q > S_END + 4 ? 0 : k * Math.min(1, u * 5) * Math.pow(1 - u, 1.2);
      arrows.setColorAt(i, arC.set(next).lerp(WHITE, 0.6).multiplyScalar(a * 1.5));
    }
    arrows.instanceMatrix.needsUpdate = true; arrows.instanceColor.needsUpdate = true;
  }
  const wave = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  wave.renderOrder = 3; wave.userData.t = -9; scene.add(wave);
  const streaks = reduce ? null : makeStreaks(scene, T.streak);
  const trails = reduce ? null : makeTrails(scene);

  // ---------- labels for the closing map ----------
  const tagLayer = document.getElementById('tags');
  const tags = ST.map((t, i) => {
    const el = document.createElement('div');
    el.className = 'tag' + (t.plan ? ' plan' : '') + (i === HERE ? ' here' : '');
    el.textContent = i === HERE ? 'You are here' : t.name;
    el.style.setProperty('--stop', t.color);
    tagLayer.appendChild(el); return el;
  });

  const cam = new THREE.PerspectiveCamera(30, 1, 0.5, 900);
  // Drawing goes through the composer, so the edge smoothing has to live on its buffers (the canvas's own setting does nothing here).
  const SAMPLES = 4;
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: SAMPLES }));
  composer.addPass(new RenderPass(scene, cam));
  const blur = new AfterimagePass(0); blur.enabled = false; composer.addPass(blur); // motion blur while speeding up
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.42, 0.86);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // Lamps: three.js rebuilds every lit material when the number of lights in view changes, which froze the ride at each stop
  // that has a lamp. So the scene always holds the same few lights, and each frame they take the place of the nearest lamps.
  const lamps = [];
  scene.traverse((o) => { if (o.isPointLight) lamps.push({ l: o }); });
  for (const p of lamps) { p.at = new THREE.Object3D(); p.at.position.copy(p.l.position); p.l.parent.add(p.at); p.l.parent.remove(p.l); p.w = new THREE.Vector3(); }
  const lampPool = Array.from({ length: Math.min(5, lamps.length) }, () => { const l = new THREE.PointLight(0xffffff, 0, 1, 1.4); scene.add(l); return l; });
  function placeLamps() {
    const on = [];
    for (const p of lamps) {
      let o = p.at; while (o && o.visible) o = o.parent;
      if (o || p.l.intensity <= 0) continue;
      p.at.getWorldPosition(p.w); p.d = p.w.distanceTo(cam.position) - p.l.distance; on.push(p);
    }
    on.sort((a, b) => a.d - b.d);
    lampPool.forEach((l, i) => { const p = on[i]; if (!p) { l.intensity = 0; return; } l.position.copy(p.w); l.color.copy(p.l.color); l.intensity = p.l.intensity; l.distance = p.l.distance; l.decay = p.l.decay; });
  }

  // Get everything onto the graphics card while the first sign is being read, so nothing has to stop and prepare mid-ride:
  // build the shaders in the background, then draw each part of the scene once, a piece at a time, somewhere it can't be seen.
  const breathe = () => new Promise((r) => setTimeout(r, 0));
  async function warm(root3d = scene) {
    const rt = new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType, samples: composer.renderTarget1.samples });
    const into = (fn) => { const was = renderer.getRenderTarget(); renderer.setRenderTarget(rt); try { return fn(); } finally { renderer.setRenderTarget(was); } };
    try {
      await Promise.race([into(() => renderer.compileAsync(root3d, cam, scene)), new Promise((r) => setTimeout(r, 12000))]);
      const parts = []; root3d.traverse((o) => { if ((o.isMesh || o.isSprite || o.isPoints || o.isLine) && o.material) parts.push(o); });
      for (let i = 0; i < parts.length; i += 60) {
        const batch = new Set(parts.slice(i, i + 60)), was = [];
        // show only this batch (and whatever holds it), whether or not it is in view
        scene.traverse((o) => { was.push(o, o.visible, o.frustumCulled, o.layers.mask); o.visible = true; o.frustumCulled = false; if (!o.isLight) o.layers.mask = batch.has(o) ? 1 : 0; });
        try { into(() => { renderer.clear(); renderer.render(scene, cam); }); }
        finally { for (let k = 0; k < was.length; k += 4) { const o = was[k]; o.visible = was[k + 1]; o.frustumCulled = was[k + 2]; o.layers.mask = was[k + 3]; } }
        await breathe();
      }
    } catch (e) { console.warn('warm-up', e); }
    rt.dispose();
  }

  const v = new THREE.Vector3();
  const fitPts = [];
  for (let q = 0; q <= R.total; q += 2) for (const off of [-2.2, 2.2]) fitPts.push(pose(q, off, 0, new THREE.Vector3()));
  const corridor = [];
  for (let q = 0; q <= R.total; q += 1.2) for (const off of [-1.05, 0, 1.05]) corridor.push(pose(q, off, 0, new THREE.Vector3()));
  const corrScr = new Float32Array(corridor.length * 2);
  const centre = new THREE.Vector3();
  { const b = new THREE.Box3().setFromPoints(fitPts); b.getCenter(centre); centre.y = 0; }

  const depart = document.querySelector('.depart');
  const endSign = document.querySelector('.end .sign');
  const updateBar = makeBar(barST, (i, state, name, color) => {
    stampAt(i, state);
    if (i < 0) return;
    train.setColor(i === 0 ? ST[1].color : color);
    train.sign.userData.draw((state === 'Next stop' || state === 'Coming up' ? 'Next stop  ' : '') + name, color);
  }, () => boardState());

  let W = 1, H = 1, wide = true, narrowTags = false, anchors = [], barH = 80, pr = 1, quality = 0; // quality: 0 full, 1 no edge smoothing, 2 fewer pixels, 3 no glow
  let MP, FO;

  // ---------- boarding: a scroll starts a timed walk onto the train, and a button starts the ride ----------
  // The page is held at the top until then, so a fast flick of the wheel can't rush through it.
  // Short on purpose: about three seconds onto the train, three to pull out, three to the first stop.
  const UB_SEAT = 0.66, BOARD_DUR = reduce ? 0.001 : 3.1, LAUNCH_DUR = reduce ? 0.001 : 3.2, GO_AT = reduce ? 0 : 0.35, DOORS_AT = 0.5, DOORS_DUR = 1.0;
  const goBox = document.getElementById('go'), goBtn = goBox.querySelector('button');
  const board = { phase: 'sign', t0: 0, ub: 0, doors: 1, chimed: false, force: null, goAt: 0, byKey: false, doorT: 0 };
  function boardState() { return board.phase === 'sign' || (board.phase === 'boarding' && !board.doorT) ? 'boarding' : (board.phase === 'boarding' || board.phase === 'seated') && goBox.hidden ? 'closing' : 'ready'; }
  const setPhase = (ph, now) => { board.phase = ph; board.t0 = now; };
  function boardTick(now) {
    if (board.force) { board.ub = board.force.ub; board.doors = board.force.doors; return; }
    const el = (now - board.t0) / 1000;
    if (board.phase === 'sign') { board.ub = 0; board.doors = 1; }
    else if (board.phase === 'boarding' || board.phase === 'seated') {
      if (board.phase === 'boarding') { board.ub = UB_SEAT * clamp(el / BOARD_DUR, 0, 1); if (el >= BOARD_DUR) setPhase('seated', now); }
      else board.ub = UB_SEAT;
      // the doors start to close behind him as he sits down, with the chime
      if (!board.doorT && (reduce || board.ub >= DOORS_AT)) { board.doorT = now; if (!board.chimed) { board.chimed = true; chime(); } }
      board.doors = reduce ? 0 : board.doorT ? 1 - smooth(clamp((now - board.doorT) / 1000 / DOORS_DUR, 0, 1)) : 1;
      if (board.phase === 'seated' && goBox.hidden && el >= GO_AT) showGo(now);
    }
    else if (board.phase === 'launch') { board.ub = UB_SEAT + (1 - UB_SEAT) * clamp(el / LAUNCH_DUR, 0, 1); board.doors = 0; if (el >= LAUNCH_DUR) finishBoarding(true); }
    else { board.ub = 1; board.doors = 0; }
  }
  const lockOn = () => { if (board.phase !== 'done' && !paused) root.classList.add('locked'); };
  let wantsBoard = false; // scrolled before the scene was ready: board as soon as it is
  function startBoarding() { if (!started) { wantsBoard = true; return; } if (board.phase === 'sign') { setPhase('boarding', performance.now()); hideNudge(); } }
  function showGo(now) {
    goBox.hidden = false; board.goAt = now;
    requestAnimationFrame(() => goBox.classList.add('in'));
    if (board.byKey && !document.querySelector('dialog[open]')) goBtn.focus({ preventScroll: true }); // keyboard users land on it
  }
  function hideGo() { goBox.classList.remove('in'); goBox.hidden = true; }
  // The next step, always on screen while the site is waiting for the visitor: one white button that says what happens next
  // and does it when pressed. Scrolling, swiping and the keyboard do the same things.
  const nudge = document.getElementById('nudge'), nudgeDo = nudge.querySelector('.n-do'), nudgeTo = nudge.querySelector('.n-to');
  let nudgeGen = 0, stepKey = '', stepGo = null, movedAt = 0;
  function showNudge(what, or, kind) {
    nudgeDo.textContent = what; nudgeTo.textContent = or; nudge.dataset.kind = kind; nudge.disabled = kind === 'hold';
    nudge.hidden = false; const gen = ++nudgeGen; requestAnimationFrame(() => requestAnimationFrame(() => { if (gen === nudgeGen) nudge.classList.add('in'); }));
  }
  function hideNudge() {
    stepKey = ''; stepGo = null; nudgeGen++;
    if (nudge.hidden) return;
    nudge.classList.remove('in'); setTimeout(() => { if (!nudge.classList.contains('in')) nudge.hidden = true; }, 400);
  }
  nudge.addEventListener('click', (e) => { if (!e.detail) board.byKey = true; if (stepGo) stepGo(); }); // no detail: pressed from the keyboard
  addEventListener('scroll', () => { movedAt = performance.now(); }, { passive: true });
  // What the visitor can do right now: [key, what the button says, the other way to do it, glyph, what pressing it does]
  function nextStep(now) {
    const orScroll = touchUI ? 'or swipe up' : 'or scroll';
    if (board.phase === 'sign') return now - t0 > 1200 ? ['board', 'Get on the train', orScroll, 'ride', () => forward()] : null;
    if (board.phase !== 'done' || autoRaf || flying()) return null;
    if (CL.mode === 'ready') return ['hold', 'Press and hold to run', 'Let go at the edge', 'hold', null];
    if (CL.mode !== 'walk') return null;
    if (scrollY >= maxScroll() - 3) {
      if (!onCliff() || CL.pending) return null;
      return CL.c > 0.88 ? ['tap', 'Put on the glider', touchUI ? 'or tap it' : 'or click it', 'tap', equip] : ['side', 'Walk to the glider', touchUI ? 'or swipe' : 'or scroll', 'side', equip];
    }
    const n = anchors.findIndex((x, i) => i > 0 && x.y > scrollY + 30);
    if (n < 0) return null;
    const last = n === anchors.length - 1, name = last ? 'The lookout' : barST[n] ? barST[n].name : '';
    return ['go' + n, 'Next stop: ' + name, orScroll, 'ride', () => rideTo(last ? maxScroll() : anchors[n].y)];
  }
  function guide(now) {
    const st = nextStep(now);
    if (!st) { if (stepKey) hideNudge(); return; }
    // a card sliding past underneath: step aside until the scrolling stops
    let hit = false;
    if (st[0].startsWith('go') && now - movedAt < 450) {
      const r = nudge.getBoundingClientRect();
      for (const an of [anchors[seg], anchors[seg + 1]]) { const sg = an && an.el && an.el.querySelector('.sign'); if (!sg) continue; const q = sg.getBoundingClientRect(); if (q.left < r.right + 6 && q.right > r.left - 6 && q.top < r.bottom + 6 && q.bottom > r.top - 6) hit = true; }
    }
    nudge.classList.toggle('aside', hit);
    if (st[0] === stepKey) return;
    stepKey = st[0]; stepGo = st[4];
    showNudge(st[1], st[2], st[3]);
    if (onCliff() && scrollY >= maxScroll() - 3) placeCliffUi(); else { nudge.style.left = ''; nudge.style.bottom = ''; }
  }
  function launch() { if (board.phase !== 'seated' || goBox.hidden) return; hideGo(); setPhase('launch', performance.now()); }
  function finishBoarding(ride) {
    if (board.phase === 'done') return;
    board.phase = 'done'; board.force = null; board.ub = 1; board.doors = 0; hideGo(); hideNudge();
    root.classList.remove('locked');
    if (ride && !reduce && !still) autoRide();
  }
  // A link, the keyboard or a restored scroll that goes further down the page skips the opening.
  function skipBoarding() { if (board.phase === 'done') return; finishBoarding(false); cur = null; lastS = null; hornArmed = false; }
  goBtn.addEventListener('click', launch);
  // The train drives itself: to the first stop after the pull-out, and to the next one when the button is pressed. Any input hands control back.
  let autoRaf = 0;
  function rideTo(y1) {
    const y0 = scrollY, gap = Math.abs(y1 - y0);
    if (gap < 4) return;
    if (reduce) { scrollTo({ top: y1, behavior: 'instant' }); return; }
    const t1 = performance.now(), D = clamp(gap * 3.6, 1200, 4600), evs = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
    const stop = () => { cancelAnimationFrame(autoRaf); autoRaf = 0; evs.forEach(n => removeEventListener(n, stop, true)); };
    evs.forEach(n => addEventListener(n, stop, { capture: true, passive: true }));
    const step = (now) => { const k = clamp((now - t1) / D, 0, 1), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; scrollTo({ top: y0 + (y1 - y0) * e, behavior: 'instant' }); if (k < 1) autoRaf = requestAnimationFrame(step); else stop(); };
    autoRaf = requestAnimationFrame(step);
  }
  const autoRide = () => rideTo(anchors[1] ? anchors[1].y : 0);
  // Input while the page is held at the top: scrolling down boards, then (once the button is up) starts the ride.
  const holding = () => board.phase !== 'done' && !paused && !root.classList.contains('has-modal');
  const forward = () => { if (board.phase === 'sign') startBoarding(); else if (board.phase === 'seated' && !goBox.hidden && performance.now() - board.goAt > 700) launch(); };
  addEventListener('wheel', (e) => { if (!holding()) return; if (e.cancelable) e.preventDefault(); if (e.deltaY > 4) forward(); }, { passive: false });
  let ty0 = null;
  addEventListener('touchstart', (e) => { ty0 = holding() && e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (!holding()) return;
    if (e.cancelable) e.preventDefault();
    if (ty0 !== null && ty0 - e.touches[0].clientY > 24) { ty0 = null; forward(); }
  }, { passive: false });
  addEventListener('keydown', (e) => {
    if (!holding() || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key, onControl = e.target.closest && e.target.closest('a,button,input,textarea,select,[contenteditable]');
    if (k === 'ArrowDown' || k === 'PageDown' || k === 'End' || (k === ' ' && !onControl)) { e.preventDefault(); board.byKey = true; forward(); }
    else if (k === 'ArrowUp' || k === 'PageUp' || k === 'Home') e.preventDefault();
  });
  addEventListener('scroll', () => { if (board.phase !== 'done' && !paused && scrollY > 2 && !autoRaf) skipBoarding(); }, { passive: true });
  addEventListener('focusin', (e) => { if (board.phase !== 'done' && e.target.closest && e.target.closest('[data-scene="stop"],[data-scene="end"]')) skipBoarding(); });
  const jumpTarget = () => { const id = decodeURIComponent(location.hash.slice(1)); return id && id !== 'top' && !id.startsWith('work') && document.getElementById(id); };
  addEventListener('hashchange', () => { if (board.phase !== 'done' && jumpTarget()) skipBoarding(); });
  if (still || scrollY > 2 || jumpTarget()) { board.phase = 'done'; board.ub = 1; board.doors = 0; }

  function bounds(pts) {
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const q of pts) { v.copy(q).project(cam); const sx = (v.x + 1) / 2 * W, sy = (1 - v.y) / 2 * H; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
    return { x0, x1, y0, y1 };
  }
  function fitMap(rect) {
    const dir = new THREE.Vector3(FO.off.x, 0, FO.off.z).normalize().multiplyScalar(Math.cos(0.95)).setY(Math.sin(0.95)).normalize();
    cam.fov = 30; cam.aspect = W / H; cam.clearViewOffset(); cam.up.set(0, 1, 0);
    let D = 150, bb;
    for (let it = 0; it < 5; it++) { cam.position.copy(centre).addScaledVector(dir, D); cam.lookAt(centre); bb = bounds(fitPts); D *= Math.max((bb.x1 - bb.x0) / (rect.x1 - rect.x0), (bb.y1 - bb.y0) / (rect.y1 - rect.y0)); }
    cam.position.copy(centre).addScaledVector(dir, D); cam.lookAt(centre); bb = bounds(fitPts);
    return { pos: cam.position.clone(), tgt: centre.clone(), fov: 30, offX: -((rect.x0 + rect.x1) / 2 - (bb.x0 + bb.x1) / 2), offY: -((rect.y0 + rect.y1) / 2 - (bb.y0 + bb.y1) / 2) };
  }

  function stateOf(kind, i) {
    const s0 = ST[0].s, follow = reduce ? 0 : 1;
    if (kind === 'hero') return { b: follow, s: s0 - TRAIN_BACK, c: s0 - CAM_BACK, ub: 1, fy: 0, fz: 1, ox: 0, oz: 0, cl: 0 };
    if (kind === 'end') return { b: follow, s: S_END, c: S_END + TRAIN_BACK - CAM_BACK, ub: 1, fy: 0, fz: 1, ox: 0, oz: 0, cl: 1 };
    const t = ST[i];
    // lean the camera toward the stop's model so it is in frame, more on narrow screens
    let ox = 0, oz = 0;
    if (stops[i]) { const mp = stops[i].group.position, tp = pose(t.s - CAM_BACK, 0, 0, v), k = wide ? 0.28 : 0.5; ox = (mp.x - tp.x) * k; oz = (mp.z - tp.z) * k; }
    return { b: follow, s: Math.min(t.s, sHere) - TRAIN_BACK, c: t.s - CAM_BACK, ub: 1, fy: 0, fz: 1, ox, oz, cl: 0 };
  }
  function measure() {
    anchors = measureAnchors(P, true);
    anchors.forEach((a) => {
      a.st = stateOf(a.kind, a.idx);
      const sign = a.el && a.el.querySelector('.sign');
      if (W >= 900 || !sign) { a.st.fy = barH + (H - barH) * 0.54; a.st.fz = 1; return; }
      const signTop = sign.getBoundingClientRect().top + scrollY - a.y;
      const room = Math.max(120, signTop - barH);
      a.st.fy = barH + room * 0.62; a.st.fz = clamp(500 / room, 1.05, 1.7);
    });
    anchors[0].st.fy = anchors[1].st.fy; anchors[0].st.fz = anchors[1].st.fz;
    const z = anchors.length - 1; anchors[z].st.fy = anchors[z - 1].st.fy; anchors[z].st.fz = anchors[z - 1].st.fz;
  }
  // The camera that rides along with the train, for a given state.
  function followPose(st, out) {
    pose(st.c, 0, 0, out.look); out.look.x += st.ox; out.look.z += st.oz;
    out.pos.copy(out.look).addScaledVector(FO.off, st.fz); out.look.y += 0.45;
    out.fov = FO.fov; out.offX = FO.offX; out.offY = -(st.fy - H / 2);
    return out;
  }

  // ---------- the opening, through Oscar's eyes ----------
  const L = (v3) => plat.group.localToWorld(v3.clone());
  const fpRest = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 56 };
  const fpA = new THREE.Vector3(), fpB = new THREE.Vector3(), fpT = new THREE.Vector3();
  function restPose() {
    const yaw = (wide ? 6 : 14) * Math.PI / 180, pitch = (wide ? 15 : 17) * Math.PI / 180;
    fpRest.pos.copy(L(FPK.e0));
    const f = new THREE.Vector3(-Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), -Math.cos(pitch) * Math.sin(yaw));
    fpRest.look.copy(L(FPK.e0.clone().addScaledVector(f, 3)));
    fpRest.fov = wide ? 56 : 70;
  }
  // Scroll through the opening: turn from the board, walk to the open door, step in, then back out and pull away.
  const fpOut = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 56 };
  const angTo = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; return [Math.atan2(dx, dz), Math.atan2(dy, Math.hypot(dx, dz))]; };
  const lerpA = (a, b, k) => a + (b + Math.round((a - b) / (Math.PI * 2)) * Math.PI * 2 - a) * k;
  const fpD = new THREE.Vector3();
  function fpPose(ub, t) {
    const sm = (a, b) => smooth(clamp((ub - a) / (b - a), 0, 1));
    // overlapping, so he never stops between moves; he looks down the aisle only once through the door
    const turn = sm(0.0, 0.14), walk = sm(0.05, 0.37), step = sm(0.34, 0.48), stepLook = sm(0.41, 0.54), sitK = sm(0.47, 0.66);
    const face = sm(0.66, 0.7), flo = sm(0.665, 0.77), swing = sm(0.695, 0.81);
    fpA.copy(FPK.e0).lerp(FPK.out, walk).lerp(FPK.inn, step).lerp(FPK.seat, sitK).lerp(FPK.float, flo);
    const seated = sitK * (1 - flo);
    if (!reduce) {
      const moving = (walk > 0 && walk < 1) ? Math.sin(walk * Math.PI * 4) * (1 - step) : (step > 0 && step < 1) ? Math.sin(step * Math.PI * 2) * (1 - sitK) : 0;
      fpA.y += Math.abs(moving) * 0.014 - (moving ? 0.007 : 0) - Math.sin(sitK * Math.PI) * 0.03 + Math.sin(t * 1.3) * 0.0012 * seated;
      if (ub < 0.05) fpA.y += Math.sin(t * 1.4) * 0.0015;
    }
    fpOut.pos.copy(L(fpA));
    // where the eyes point, as heading and pitch, so the big turns go the way a head would
    const rest = plat.group.worldToLocal(fpRest.look.clone());
    let [yaw, pitch] = angTo(FPK.e0, rest);
    const B = [angTo(FPK.e0, FPK.out)[0], -0.12], Cc = angTo(FPK.out, FPK.tDoor), Dd = angTo(FPK.inn, FPK.tAisle), E = [-0.13, -0.05];
    yaw = lerpA(yaw, B[0], turn); pitch = lerp(pitch, B[1], turn);
    yaw = lerpA(yaw, Cc[0], walk); pitch = lerp(pitch, Cc[1], walk);
    yaw = lerpA(yaw, Dd[0], stepLook); pitch = lerp(pitch, Dd[1], stepLook);
    yaw = lerpA(yaw, E[0], sitK); pitch = lerp(pitch, E[1], sitK);
    if (!reduce) yaw += Math.sin(t * 0.31) * 0.045 * seated; // a glance round while waiting
    yaw = lerpA(yaw, 0, face); // square up to the door's window
    yaw += Math.PI * swing; pitch = lerp(pitch, -0.08, sm(0.74, 0.83)); // through the glass, then turn round past +x to look back at him
    fpD.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    fpOut.look.copy(L(fpA.clone().addScaledVector(fpD, 2)));
    fpOut.fov = fpRest.fov;
    return fpOut;
  }
  // 1 while we are Oscar, falling to 0 as the camera pulls away into the usual view.
  const fpWeight = (ub) => 1 - smooth(clamp((ub - 0.79) / 0.21, 0, 1));

  // Hang the station board exactly behind the page's departure sign, in front of Oscar's eyes.
  let signRest = { x: 0, y: 0, w: 1, h: 1 };
  function fitBoard() {
    depart.classList.remove('posed'); depart.style.transform = '';
    const r = depart.getBoundingClientRect();
    signRest = { x: r.left, y: r.top, w: depart.offsetWidth, h: depart.offsetHeight };
    depart.classList.add('posed');
    depart.style.transform = `translate(${r.left}px,${r.top}px)`;
    cam.position.copy(fpRest.pos); cam.fov = fpRest.fov; cam.aspect = W / H; cam.up.set(0, 1, 0); cam.lookAt(fpRest.look);
    cam.clearViewOffset(); cam.near = 0.03; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd);
    const D = wide ? 2.0 : 1.7;
    const corner = (sx, sy) => { v.set(sx / W * 2 - 1, -(sy / H) * 2 + 1, 0.5).unproject(cam).sub(cam.position).normalize(); return cam.position.clone().addScaledVector(v, D / v.dot(fwd)); };
    const tl = corner(r.left, r.top), tr = corner(r.left + signRest.w, r.top), bl = corner(r.left, r.top + signRest.h);
    const wv = tr.clone().sub(tl), hv = bl.clone().sub(tl);
    boardCorners[0].copy(tl); boardCorners[1].copy(tr); boardCorners[2].copy(tr).add(hv); boardCorners[3].copy(bl);
    const c = tl.clone().addScaledVector(wv, 0.5).addScaledVector(hv, 0.5);
    boardGroup.position.copy(c); boardGroup.quaternion.copy(cam.quaternion);
    boardBack.scale.set(wv.length(), hv.length(), 1); boardFace.scale.set(wv.length(), hv.length(), 1);
    const key = Math.round(signRest.w) + 'x' + Math.round(signRest.h);
    if (key !== boardKey) {
      boardKey = key;
      if (boardFace.material.map) boardFace.material.map.dispose();
      boardFace.material.map = boardTex(ST[0].name, hero.querySelector('.lede').textContent, ST[1].name, ST[1].color, signRest.w, signRest.h);
      boardFace.material.needsUpdate = true;
    }
    [0.1, 0.9].forEach((f, k) => { const top = tl.clone().addScaledVector(wv, f); hangers[k].position.set(top.x, top.y + 3, top.z); });
  }
  // Keep the page's sign glued to the board as the head turns: the board's four corners, seen by the camera, become a CSS perspective transform.
  const cq = new THREE.Vector3(), sq = [[0, 0], [0, 0], [0, 0], [0, 0]];
  let signShown = true;
  function poseSign(show) {
    if (show) {
      cam.updateMatrixWorld();
      for (let k = 0; k < 4; k++) {
        cq.copy(boardCorners[k]).applyMatrix4(cam.matrixWorldInverse);
        if (cq.z > -cam.near * 2) { show = false; break; }
        cq.copy(boardCorners[k]).project(cam); sq[k][0] = (cq.x + 1) / 2 * W; sq[k][1] = (1 - cq.y) / 2 * H;
      }
      if (show) {
        const xs = sq.map(q => q[0]), ys = sq.map(q => q[1]);
        if (Math.max(...xs) < 0 || Math.min(...xs) > W || Math.max(...ys) < 0 || Math.min(...ys) > H) show = false;
      }
    }
    if (!show) { if (signShown) { depart.style.visibility = 'hidden'; signShown = false; } return; }
    if (!signShown) { depart.style.visibility = ''; signShown = true; }
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = sq, w = signRest.w, h = signRest.h;
    const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
    let g = 0, hh = 0;
    if (Math.abs(sx) > 1e-6 || Math.abs(sy) > 1e-6) { const den = dx1 * dy2 - dx2 * dy1; g = (sx * dy2 - dx2 * sy) / den; hh = (dx1 * sy - sx * dy1) / den; }
    const a = x1 - x0 + g * x1, b = x3 - x0 + hh * x3, d = y1 - y0 + g * y1, e = y3 - y0 + hh * y3;
    if (Math.abs(g) < 1e-7 && Math.abs(hh) < 1e-7 && Math.abs(a - w) < 0.3 && Math.abs(e - h) < 0.3 && Math.abs(b) < 0.3 && Math.abs(d) < 0.3) depart.style.transform = `translate(${x0.toFixed(1)}px,${y0.toFixed(1)}px)`;
    else depart.style.transform = `matrix3d(${a / w},${d / w},0,${g / w},${b / h},${e / h},0,${hh / h},0,0,1,0,${x0},${y0},0,1)`;
  }

  // Put each photo frame where it is seen clearly at its stop: clear of the sign, the model and the train, and close to the track.
  const bp = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 34, offX: 0, offY: 0 };
  function placeBoards() {
    const box = new THREE.Box3(), pts = [], rect = (list) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const q of list) { v.copy(q).project(cam); const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; };
    const overlap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    for (const B of boards) {
      const a = anchors.find(an => an.kind === 'stop' && an.idx === B.si);
      if (!a) continue;
      followPose(a.st, bp);
      cam.position.copy(bp.pos); cam.up.set(0, 1, 0); cam.lookAt(bp.look); cam.fov = bp.fov; cam.aspect = W / H; cam.near = 0.5;
      cam.setViewOffset(W, H, bp.offX, bp.offY, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      const sign = a.el.querySelector('.sign').getBoundingClientRect(), sTop = sign.top + scrollY - a.y;
      const area = wide ? [16, barH + 10, W - 16, H - 16] : [10, barH + 10, W - 10, sTop - 10], card = wide ? [sign.left - 24, sTop - 24, sign.right + 24, sTop + sign.height + 24] : [0, 0, 0, 0];
      const want = wide ? [W * 0.8, barH + (H - barH) * 0.3] : [W * 0.5, barH + (sTop - barH) * 0.36];
      // the model's solid parts, one screen rectangle each, so a frame can sit in a gap but never over them
      // (measured at full size: models grow in as the train arrives, so they may be tiny right now)
      const md = stops[B.si], s0 = md.group.scale.x; md.group.scale.setScalar(md.ms); md.group.updateMatrixWorld(true);
      // one rectangle per solid part (not the click boxes, which are loose, nor glow pools on the ground)
      const parts = []; md.group.traverse((o) => { if (o.isMesh && o.visible && !(md.hits || []).includes(o) && o !== md.hint && !(o.material.transparent && o.material.blending === THREE.AdditiveBlending)) parts.push(o); });
      const mRects = (parts.length ? parts : [md.group]).map((o) => { box.setFromObject(o); pts.length = 0; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) pts.push(new THREE.Vector3(x, y, z)); return rect(pts); });
      md.group.scale.setScalar(s0); md.group.updateMatrixWorld(true);
      pts.length = 0;
      const sT = ST[B.si].s;
      for (let q = Math.min(sT, sHere) - TRAIN_BACK - 5; q <= Math.min(sT, sHere) - TRAIN_BACK + 5.1; q += 1) for (const off of [-0.45, 0.45]) for (const y of [0, 1.1]) pts.push(pose(q, off, y, new THREE.Vector3()));
      const tRect = rect(pts);
      const p = R.at(sT), nx = -p.ty, ny = p.tx, fs = farSide[B.si];
      let best = null, bestScore = Infinity;
      for (const side of [fs, -fs]) for (const d of [-9, -7, -5.5, -4, -2.5, 2.5, 4, 5.5, 7, 9]) for (const lat of [2.4, 3.3, 4.4, 5.5, 7, 8.5]) {
        const q = R.at(sT + d), x = q.x + nx * lat * side, z = -(q.y + ny * lat * side);
        const hx = bp.pos.x - x, hz = bp.pos.z - z, hl = Math.hypot(hx, hz) || 1, rx = hz / hl, rz = -hx / hl;
        const half = B.b.PW / 2, y0 = B.b.Y - 0.1, y1 = B.b.Y + B.b.PH;
        const r = rect([new THREE.Vector3(x - rx * half, y0, z - rz * half), new THREE.Vector3(x + rx * half, y0, z + rz * half), new THREE.Vector3(x - rx * half, y1, z - rz * half), new THREE.Vector3(x + rx * half, y1, z + rz * half)]);
        // in fractions of the frame: off screen or behind the card, over the stop's model (a crest, a pitch, a sign), over the train
        const A = Math.max(1, (r[2] - r[0]) * (r[3] - r[1]));
        let score = Math.hypot((r[0] + r[2]) / 2 - want[0], (r[1] + r[3]) / 2 - want[1]) / 60 + lat * 0.6 + Math.abs(d) * 0.15 + (side === fs ? 0 : 2);
        score += (1 - overlap(r, area) / A + overlap(r, card) / A) * 140;
        let cover = 0; for (const m of mRects) cover = Math.max(cover, overlap(r, m) / A); score += cover * 120 + Math.min(1, mRects.reduce((s, m) => s + overlap(r, m), 0) / A) * 60;
        score += overlap(r, tRect) / A * 18;
        score += Math.max(0, 0.022 * W * H - A) / (0.022 * W * H) * 25; // not so far back that it's a postage stamp
        if (score < bestScore) { bestScore = score; best = { x, z, a: Math.atan2(hx, hz) }; }
      }
      // with no clear spot (a narrow phone at a busy stop) the frame stays away; the card's button still opens the photos
      B.b.group.position.set(best.x, 0, best.z); B.b.group.rotation.y = best.a; B.b.group.visible = bestScore < 45;
    }
    cam.clearViewOffset();
  }

  function measureCard() { const r = endSign.getBoundingClientRect(), r2 = endSign.parentElement.getBoundingClientRect(), dy = scrollY - Math.max(0, document.documentElement.scrollHeight - innerHeight); cardR = { left: r.left, right: r.right, top: r.top + dy, bottom: r2.bottom + dy }; }
  function layout() {
    W = innerWidth; H = innerHeight;
    wide = W >= 900; narrowTags = W < 700;
    barH = document.querySelector('.bar').offsetHeight;
    pr = Math.min(devicePixelRatio || 1, W < 700 ? 1.6 : 1.75) * (quality >= 2 ? 0.75 : 1);
    renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
    composer.setPixelRatio(pr); composer.setSize(W, H);
    FO = wide
      ? { off: new THREE.Vector3(5.6, 8.4, 10.8), fov: 34, cx: W * 0.64 }
      : { off: new THREE.Vector3(4.6, 11.6, 11.2), fov: 42, cx: W * 0.5 };
    FO.offX = -(FO.cx - W / 2);
    placeModels(FO.off);
    measure();
    measureCard();
    goals.forEach(g => { g.el._w = g.el.offsetWidth; g.el._h = g.el.offsetHeight; });
    placeCliffUi();
    restPose();
    fitBoard();
    placeBoards();
    const endTop = endSign.getBoundingClientRect().top + scrollY - anchors[anchors.length - 1].y;
    const rect = wide ? { x0: Math.max(W * 0.42, endSign.getBoundingClientRect().right + 40), y0: barH + 30, x1: W - 30, y1: H - 30 } : { x0: 12, y0: barH + 12, x1: W - 12, y1: Math.max(barH + 180, endTop - 12) };
    MP = fitMap(rect);
    tags.forEach((el, i) => { el.style.display = !ST[i].plan && (!narrowTags || i === 0 || i === HERE) ? '' : 'none'; el._w = el.offsetWidth; el._h = el.offsetHeight; });
  }

  let seg = 0, segU = 0;
  function target() {
    const { i, u } = locate(anchors);
    seg = i; segU = u;
    const A = anchors[i], B = anchors[i + 1];
    const travel = (A.kind === 'stop' && B.kind === 'stop') || A.kind === 'hero';
    const k = travel ? dwell(u) : smooth(u), ks = smooth(u);
    const st = {};
    for (const key of KEYS) st[key] = lerp(A.st[key], B.st[key], key === 'b' || key === 'ub' ? ks : k);
    if (B.kind === 'end') {
      const kr = smoother(clamp(u / 0.7, 0, 1));
      for (const key of ['s', 'c', 'ox', 'oz']) st[key] = lerp(A.st[key], B.st[key], kr);
      st.cl = smooth(clamp((u - 0.58) / 0.42, 0, 1));
    }
    if (board.phase !== 'done') st.ub = board.ub; // until the ride starts, the opening's clock says where Oscar is
    return st;
  }

  const fP = new THREE.Vector3(), fPos = new THREE.Vector3(), fTgt = new THREE.Vector3(), sPos = new THREE.Vector3(), sTgt = new THREE.Vector3(), look = new THREE.Vector3(), side = new THREE.Vector3(), upv = new THREE.Vector3(0, 1, 0);
  const tT = new THREE.Vector3(), tC = new THREE.Vector3(), tmp = new THREE.Vector3(), trailPts = [new THREE.Vector3(), new THREE.Vector3()];
  let shadowSize = 0, speedF = 0, lastS = null, petalAcc = 0, forceF = -1, paused = false, prevUb = 0, dwellT = 0, hornT = -9, hornArmed = false;
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };


  // ---------- light and sky along the ride: night at the first station, sunset at the cliff ----------
  // [where, sky top, middle, horizon, horizon glow, sun, fog, key light, key strength, sky light, ground light, sky light strength]
  const PAL = [
    [0, 0x02040b, 0x060a18, 0x0a1222, 0x3b2a6e, 0x000000, 0x0a1222, 0xffd6b0, 0.52, 0x7484b0, 0x0a0f1a, 0.2],
    [0.45, 0x040820, 0x0b0f2c, 0x15173a, 0x5b2f86, 0x2a0e18, 0x131536, 0xffc7a0, 0.58, 0x8480bc, 0x100d1e, 0.22],
    [0.8, 0x080d30, 0x1e1748, 0x3a2148, 0xb4466a, 0x8a3a20, 0x2a1a3c, 0xffae80, 0.7, 0x9a86b6, 0x1a1020, 0.26],
    [1, 0x101a4a, 0x6a3c7e, 0xf6a46a, 0xe8586a, 0xffd2a0, 0xb4707a, 0xffb070, 1.2, 0xc69ac8, 0x241626, 0.36],
  ].map(r => ({ p: r[0], top: new THREE.Color(r[1]), mid: new THREE.Color(r[2]), hor: new THREE.Color(r[3]), glow: new THREE.Color(r[4]), sun: new THREE.Color(r[5]), fog: new THREE.Color(r[6]), key: new THREE.Color(r[7]), keyI: r[8], hs: new THREE.Color(r[9]), hg: new THREE.Color(r[10]), hI: r[11] }));
  const KEY0 = new THREE.Vector3(-16, 18, 15), KEY1 = new THREE.Vector3(SUN_DIR.x * 30, 12, SUN_DIR.z * 30), KEY2 = new THREE.Vector3(SUN_DIR.x * 32, 6.5, SUN_DIR.z * 32);
  const keyOff = new THREE.Vector3(), S_START = ST[0].s - TRAIN_BACK;
  const mix = (f) => { let i = 0; while (i < PAL.length - 2 && f > PAL[i + 1].p) i++; const A = PAL[i], B = PAL[i + 1]; return [A, B, smooth(clamp((f - A.p) / (B.p - A.p), 0, 1))]; };
  let dusk = 0;
  function atmosphere(st) {
    const ride = clamp((st.s - S_START) / (S_END - S_START), 0, 1);
    dusk = lerp(ride * 0.8, 1, st.cl);
    const [A, B, k] = mix(dusk), U = sky.material.uniforms;
    U.top.value.lerpColors(A.top, B.top, k); U.mid.value.lerpColors(A.mid, B.mid, k); U.hor.value.lerpColors(A.hor, B.hor, k); U.glow.value.lerpColors(A.glow, B.glow, k);
    U.sunCol.value.lerpColors(A.sun, B.sun, k); U.dusk.value = smooth(clamp((dusk - 0.5) / 0.5, 0, 1));
    scene.fog.color.lerpColors(A.fog, B.fog, k); scene.background.copy(scene.fog.color);
    moon.color.lerpColors(A.key, B.key, k); moon.intensity = lerp(A.keyI, B.keyI, k) * Math.PI;
    hemi.color.lerpColors(A.hs, B.hs, k); hemi.groundColor.lerpColors(A.hg, B.hg, k); hemi.intensity = lerp(A.hI, B.hI, k) * Math.PI;
    keyOff.lerpVectors(KEY0, KEY1, smooth(clamp(dusk / 0.8, 0, 1))).lerp(KEY2, st.cl);
    starMat.opacity = 1 - 0.85 * smooth(clamp((dusk - 0.3) / 0.7, 0, 1));
    cliff.setSky(U.hor.value, U.top.value, U.sunCol.value, U.mid.value);
  }

  // ---------- the clifftop: walk the edge, put on the glider, jump, fly, fade to black ----------
  const DEG = Math.PI / 180;
  const CL = { mode: 'walk', c: 0, cT: 0, cPrev: 0, walkD: 0, walkV: 0, eqT: 0, readyAt: 0, d: 0, v: 0, lat: 0, vert: 0, latV: 0, roll: 0, yawPrev: null, fadeT: 0, steerX: 0, steerY: 0, keyX: 0, keyY: 0, touchSteer: false, pending: false, met: false };
  const WALK_LEN = cliff.walkCurve.getLength();
  const cliffP = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, fov: 58, offX: 0, offY: 0 };
  const flyP = new THREE.Vector3(), flyA = new THREE.Vector3(), flyT = new THREE.Vector3(), flyR = new THREE.Vector3(), flyU = new THREE.Vector3(), WUP = new THREE.Vector3(0, 1, 0);
  const fadeEl = document.getElementById('fade'), actBox = document.getElementById('act'), act1 = actBox.querySelector('.a1'), act2 = actBox.querySelector('.a2'), act3 = actBox.querySelector('.a3');
  const maxScroll = () => Math.max(0, document.documentElement.scrollHeight - innerHeight);
  const flying = () => CL.mode === 'run' || CL.mode === 'fly' || CL.mode === 'fade' || CL.mode === 'black';
  const onCliff = () => !!cur && cur.cl > 0.97 && board.phase === 'done' && !paused;
  let cardR = { left: 0, right: 0, top: 9999, bottom: 9999 };
  function setMode(m) { CL.mode = m; root.classList.toggle('flying', flying()); root.classList.toggle('cl-busy', m !== 'walk'); root.classList.toggle('cl-black', m === 'black'); if (m === 'black') sizeAskEnd(); if (m === 'ready') CL.readyAt = performance.now(); updateAct(); showOverview(m === 'black'); }
  function equip() {
    if (CL.mode !== 'walk' || !onCliff()) return;
    if (CL.c < 0.9) { CL.cT = 1; CL.pending = true; return; } // walk over to it first
    CL.pending = false; CL.eqT = performance.now() / 1000; hideNudge(); sfx('pop');
    setMode(reduce ? 'ready' : 'equip');
  }
  function unequip() { if (CL.mode === 'ready') setMode('walk'); }
  // the run-up: hold to run, let go to jump. Letting go in the last stretch before the edge is a perfect launch.
  const ZONE = 1.8;
  function startRun(auto = false) {
    if (CL.mode !== 'ready' || !onCliff()) return;
    root.classList.add('locked'); hideNudge();
    if (reduce) { startFade(performance.now() / 1000); return; }
    Object.assign(CL, { d: 0, v: 0, lat: 0, vert: 0, latV: 0, roll: 0, yawPrev: null, steerX: 0, steerY: 0, holding: true, auto, stepD: 0, lift: 0, jumpD: 0, fwd: null });
    setMode('run');
  }
  function release() {
    if (CL.mode !== 'run') return;
    const left = cliff.runLen - CL.d;
    const q = CL.d >= cliff.runLen ? 0.35 : left <= ZONE ? 1 : clamp(1 - (left - ZONE) / 4.5, 0.2, 0.8);
    CL.lift = q; CL.jumpD = CL.d; CL.v += 2 + 5 * q; CL.holding = false;
    toast(q >= 1 ? 'Perfect launch' : CL.d >= cliff.runLen ? 'Ran off the edge' : q > 0.55 ? 'Nice jump' : 'Early jump', q >= 1);
    sfx(q >= 1 ? 'beep' : 'pop');
    setMode('fly');
    if (!CL.boostHinted) { CL.boostHinted = true; setTimeout(() => { if (CL.mode === 'fly') toast(touchUI ? 'Drag to steer, hold to speed up' : 'Move the mouse to steer, hold it down to speed up', false, 3200); }, 1700); }
  }
  function runStep(t, dt) {
    const target = CL.auto ? cliff.runLen - ZONE * 0.5 : Infinity;
    CL.v = Math.min(8, CL.v + 7.5 * dt);
    CL.d += CL.v * dt;
    if (Math.floor(CL.d / 0.62) !== Math.floor(CL.stepD / 0.62)) sfx('kick');
    CL.stepD = CL.d;
    if (CL.d >= target || CL.d >= cliff.runLen + 0.4) release();
  }
  function startFade(t) { CL.fadeT = t; setMode('fade'); }
  function setFade(k) { canvas.style.filter = k > 0.001 ? `blur(${(k * k * 16).toFixed(1)}px)` : ''; fadeEl.style.opacity = smooth(clamp(k * 1.15, 0, 1)).toFixed(3); }
  function backToCliff() { setFade(0); CL.c = CL.cT = CL.cPrev = 1; root.classList.remove('locked'); glideSound(0); setMode('walk'); scrollTo({ top: maxScroll(), behavior: 'instant' }); } // after the mode change: the card is taller again, so the page is too
  function flyAgain() { backToCliff(); CL.eqT = performance.now() / 1000 - 1; setMode('ready'); CL.readyAt = 0; }
  act1.addEventListener('click', () => { if (CL.mode === 'black') flyAgain(); });
  act2.addEventListener('click', () => backToCliff());
  // back to the first station: leave the clifftop and jump to the top of the page
  function toStart() { setFade(0); root.classList.remove('locked'); glideSound(0); CL.c = CL.cT = CL.cPrev = 0; setMode('walk'); scrollTo({ top: 0, behavior: 'instant' }); }
  act3.addEventListener('click', toStart);
  document.getElementById('tostart').addEventListener('click', toStart);
  // ---------- after the flight: the whole line at a glance ----------
  const ov = document.getElementById('overview');
  {
    const item = (sec, name, when, plan) => {
      const li = document.createElement('li'); li.style.setProperty('--c', (sec.style.getPropertyValue('--stop') || '#fff').trim());
      const a = document.createElement('a'); a.href = '#' + sec.id;
      const b = document.createElement('b'); b.textContent = name; a.appendChild(b);
      if (when) { const s = document.createElement('span'); s.textContent = when; a.appendChild(s); }
      a.addEventListener('click', () => { setFade(0); root.classList.remove('locked'); glideSound(0); CL.c = CL.cT = CL.cPrev = 0; setMode('walk'); });
      li.appendChild(a); return li;
    };
    const done = ov.querySelector('.ov-done'), next = ov.querySelector('.ov-next');
    for (const t2 of ST.slice(1)) {
      const w = t2.el.querySelector('.when'), name = t2.here ? 'Today' : t2.name;
      (t2.plan ? next : done).appendChild(item(t2.el, name, w ? w.textContent.trim() : '', t2.plan));
    }
  }
  function sizeAskEnd() { if (askEnd) askEnd.style.width = endSign.offsetWidth + 'px'; } // same width as the Work with me card
  function fitOverview() {
    if (ov.hidden) return;
    ov.style.zoom = ''; ov.style.maxHeight = '';
    const avail = ov.clientHeight; let z = 1;
    while (ov.scrollHeight > ov.clientHeight + 1 && z > 0.86) { z -= 0.03; ov.style.zoom = z.toFixed(2); ov.style.maxHeight = (avail / z) + 'px'; }
  }
  addEventListener('resize', () => requestAnimationFrame(fitOverview));
  function showOverview(on) {
    if (on === !ov.hidden) return;
    if (!on) { ov.classList.remove('in'); ov.hidden = true; return; }
    if (!wide) { sizeAskEnd(); const top = (askEnd && askEnd.offsetHeight ? askEnd : endSign).getBoundingClientRect().top; /* on phones the buttons go above the Ask AI card */ actBox.style.bottom = Math.round(H - top + 12) + 'px'; const ah = actBox.offsetHeight || 120; ov.style.setProperty('--ovh', Math.max(120, top - 12 - ah - 28 - barH - 14) + 'px'); }
    ov.hidden = false; fitOverview(); placeCliffUi(); requestAnimationFrame(() => requestAnimationFrame(() => { fitOverview(); placeCliffUi(); ov.classList.add('in'); }));
  }
  let actKey = '';
  function updateAct() {
    const show = onCliff() && CL.mode === 'black';
    const key = show ? CL.mode : '';
    if (key === actKey) return; actKey = key;
    if (!show) { actBox.classList.remove('in'); actBox.hidden = true; return; }
    act1.querySelector('span').textContent = 'Fly again';
    actBox.dataset.mode = CL.mode; act2.hidden = act3.hidden = false;
    actBox.hidden = false; placeCliffUi(); requestAnimationFrame(() => requestAnimationFrame(() => actBox.classList.add('in')));
  }
  const runbar = document.getElementById('runbar'), runMark = runbar.querySelector('i');
  const toastEl = document.getElementById('toast');
  let toastT = 0;
  function toast(text, good, ms = 1500) { toastEl.textContent = text; toastEl.classList.toggle('good', !!good); toastEl.classList.remove('in'); void toastEl.offsetWidth; toastEl.classList.add('in'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('in'), ms); }
  // prompts sit in the open part of the view: right of the card on a laptop, just above it on a phone
  const askEnd = document.getElementById('askai-end');
  function placeCliffUi() {
    const topY = !wide && root.classList.contains('cl-black') && askEnd && askEnd.offsetHeight ? askEnd.getBoundingClientRect().top : cardR.top; // above the Ask AI card on the black screen
    const x = wide ? Math.round((cardR.right + W) / 2) : null, b = wide ? null : Math.round(H - topY + 14);
    for (const el of [actBox, nudge, runbar]) { el.style.left = x === null ? '' : x + 'px'; el.style.bottom = b === null ? '' : b + 'px'; }
    if (b !== null) runbar.style.bottom = (b + (nudge.offsetHeight || 46) + 30) + 'px'; // on phones the bar (and its Edge label) sits above the hint, not on it
    toastEl.style.left = x === null ? '' : x + 'px';
    // wide screens, black screen: centre "The line so far" in the space right of the cards, buttons under it
    if (wide && root.classList.contains('cl-black') && !ov.hidden) {
      const a0 = cardR.right + 48, a1 = W - Math.max(16, W * 0.05), aw = a1 - a0;
      const ow = Math.round(Math.max(440, Math.min(680, aw * 0.68)));
      const left = Math.round(a0 + (aw - ow) / 2);
      ov.style.left = left + 'px'; ov.style.right = 'auto'; ov.style.width = ow + 'px';
      const cx = Math.round(left + ow / 2); actBox.style.left = cx + 'px'; toastEl.style.left = cx + 'px';
      // and sit it in the middle of the height between the top bar and the buttons
      const actTop = actBox.getBoundingClientRect().top || (H - 120), oh = ov.offsetHeight * (parseFloat(ov.style.zoom) || 1);
      ov.style.top = Math.round(Math.max(barH + 20, barH + 20 + (actTop - 24 - (barH + 20) - oh) / 2)) + 'px';
    } else if (wide) { ov.style.left = ov.style.right = ov.style.width = ov.style.top = ''; }
  }
  function walkPose(t) {
    cliff.walkCurve.getPointAt(clamp(CL.c, 0, 1), cliffP.pos);
    // putting the glider on: step up to it
    const ke = CL.mode === 'ready' ? 1 : CL.mode === 'equip' ? smoother(clamp((t - CL.eqT) / 1.1, 0, 1)) : 0;
    if (ke > 0) { cliffP.pos.lerp(cliff.standAt, ke); CL.walkD += 0; }
    cliffP.pos.y = 0.44 + (ke > 0 && ke < 1 ? Math.abs(Math.sin(ke * Math.PI * 3)) * 0.012 : 0);
    if (!reduce) cliffP.pos.y += Math.abs(Math.sin(CL.walkD * Math.PI / 0.5)) * 0.014 * clamp(CL.walkV / 1.2, 0, 1) + Math.sin(t * 1.1) * 0.002;
    const k = smoother(clamp(CL.c, 0, 1));
    cliffP.yaw = lerp(25, -20, k) * DEG + (reduce ? 0 : Math.sin(t * 0.27) * 0.012);
    cliffP.pitch = lerp(-0.15, -0.11, k); cliffP.roll = 0;
    cliffP.fov = wide ? 58 : 70;
  }
  // flying: along the planned line, nudged by the pointer or a finger, banking into the turns
  function flyStep(t, dt) {
    const L = cliff.flightLen, u = clamp(CL.d / L, 0, 1);
    cliff.flight.getTangentAt(u, flyT);
    const since = CL.d - CL.jumpD, bonus = CL.lift * 4 * Math.exp(-since / 60);
    // a slower, steady glide up to the first ring, so its caption can be read; full speed once through it
    // speed-up: hold Space, hold the mouse button or a finger, or scroll forward
    const wantB = CL.mode === 'fly' && CL.d > cliff.runLen + 8 && (CL.boostKey || CL.boostPtr || performance.now() < (CL.boostUntil || 0)) ? 1 : 0;
    CL.boostK = (CL.boostK || 0) + (wantB - (CL.boostK || 0)) * (1 - Math.exp(-dt * (wantB ? 2.4 : 1.6)));
    const slowK = lerp(0.55 + 0.45 * smooth(clamp((CL.d - (cliff.gates[0].d + 4)) / 30, 0, 1)), 1, CL.boostK * 0.7);
    const vt = (16.5 + clamp(-flyT.y * 2.5, 0, 1) * 7 + bonus) * slowK * (1 + 0.85 * CL.boostK);
    CL.v += (vt - CL.v) * (1 - Math.exp(-dt * (0.55 + 1.3 * CL.boostK)));
    CL.d += CL.v * dt;
    if (CL.d >= L - 34 && CL.mode === 'fly') startFade(t);
    const air = smooth(clamp((since - 4) / 24, 0, 1));
    let ringK = 0; for (const g of cliff.gates) ringK = Math.max(ringK, near(CL.d - g.d + 6, 60));
    CL.ringK = ringK; CL.air = air;
    const free = 1 - ringK, sx = (CL.keyX || (CL.touchSteer ? CL.steerX : ptr.x)) * free, sy = (CL.keyY || (CL.touchSteer ? CL.steerY : ptr.y)) * free;
    const kk = 1 - Math.exp(-dt * (0.7 + ringK * 2.5)), lp = CL.lat;
    CL.lat += (sx * 15 * air - CL.lat) * kk; CL.vert += (-sy * 5 * air - CL.vert) * kk; CL.latV = (CL.lat - lp) / Math.max(dt, 1e-3);
    const yaw = Math.atan2(flyT.x, flyT.z);
    let rate = 0; if (CL.yawPrev !== null) { let d = yaw - CL.yawPrev; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; rate = d / Math.max(dt, 1e-3); } CL.yawPrev = yaw;
    CL.rateS = lerp(CL.rateS || 0, rate - CL.latV * 0.012, 1 - Math.exp(-dt * 2));
    CL.rate = CL.rateS; CL.dive = clamp(-flyT.y * 3, 0, 1);
    const rollT = clamp(-CL.rateS * 1.15, -0.55, 0.55) * air + Math.sin(t * 0.6) * 0.025 * air;
    CL.roll += (rollT - CL.roll) * (1 - Math.exp(-dt * 1.6));
  }
  const fwdT = new THREE.Vector3(), hopUp = new THREE.Vector3();
  function flyPose(t) {
    const L = cliff.flightLen, u = clamp(CL.d / L, 0, 1), air = CL.mode === 'run' ? 0 : (CL.air ?? 0), dt = Math.min(0.05, Math.max(0, t - (CL.pt ?? t))); CL.pt = t;
    cliff.flight.getPointAt(u, flyP); cliff.flight.getTangentAt(u, flyT);
    if (u + 16 / L <= 1) cliff.flight.getPointAt(u + 16 / L, flyA); else flyA.copy(flyP).addScaledVector(flyT, 16);
    flyR.crossVectors(flyT, WUP).normalize(); flyU.crossVectors(flyR, flyT).normalize();
    cliffP.pos.copy(flyP).addScaledVector(flyR, CL.lat).addScaledVector(flyU, CL.vert);
    flyA.addScaledVector(flyR, CL.lat).addScaledVector(flyU, CL.vert);
    if (CL.mode === 'run') cliffP.pos.y += Math.abs(Math.sin(CL.d * Math.PI / 0.62)) * 0.05 * clamp(CL.v / 4, 0.3, 1); // strides
    else {
      // the leap off the edge: an arc whose height depends on the launch
      const s = CL.d - CL.jumpD; if (s < 26) cliffP.pos.y += (0.4 + CL.lift * 2.4) * Math.sin(Math.PI * clamp(s / 26, 0, 1));
      // a glider's slow rise and fall, and soft, low turbulence
      const tb = air * (1 - (CL.ringK || 0) * 0.85);
      cliffP.pos.addScaledVector(flyU, Math.sin(t * 0.42) * 0.8 * tb + Math.sin(t * 1.1 + 2) * 0.05 * tb).addScaledVector(flyR, Math.sin(t * 0.7) * 0.06 * tb);
    }
    // the eyes lead into turns and lag a little behind the path, so the view never snaps
    fwdT.subVectors(flyA, cliffP.pos).normalize().applyAxisAngle(WUP, (CL.rateS || 0) * 0.22 * air);
    if (!CL.fwd) CL.fwd = fwdT.clone(); else CL.fwd.lerp(fwdT, dt > 0 ? 1 - Math.exp(-dt * 2.6) : 1).normalize();
    hopUp.copy(cliffP.pos).add(CL.fwd);
    const [y, p] = angTo(cliffP.pos, hopUp);
    cliffP.yaw = y; cliffP.pitch = p + Math.cos(t * 0.42) * 0.025 * air;
    cliffP.roll = CL.roll;
    cliffP.fov = (wide ? 60 : 72) + 7 * clamp((CL.v - 5) / 16, 0, 1) + (CL.mode === 'run' ? 3 * clamp(CL.v / 8, 0, 1) : 0) + 10 * (CL.boostK || 0);
    const bk = reduce ? 0 : (CL.boostK || 0);
    if (bk > 0.01) { cliffP.pitch += (Math.sin(t * 37) + Math.sin(t * 23.3)) * 0.0022 * bk; cliffP.yaw += Math.sin(t * 29.7) * 0.0022 * bk; }
  }
  function cliffPose(t) {
    if (CL.mode === 'fly' || CL.mode === 'fade' || CL.mode === 'black' || CL.mode === 'run') flyPose(t); else walkPose(t);
    cliffP.offX = wide ? -((cardR.right + W) / 2 - W / 2) * 0.55 : 0;
    cliffP.offY = wide ? 0 : -(Math.max(barH + 120, cardR.top) * 0.5 + barH * 0.5 - H / 2);
    return cliffP;
  }
  // the trip ticket never sits on a hint or a button: on laptops it slides up above them, on phones it steps aside
  const ticketEl = document.getElementById('ticket'); let tkFrame = 0, tkDy = 0;
  function avoidTicket() {
    if (!ticketEl || (++tkFrame % 2)) return;
    // a hint counts as soon as it's switched on, even while it's still fading in, so the ticket moves first
    const vis = (e) => { if (!e || e.hidden) return null; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || (+cs.opacity < 0.05 && e.id !== 'nudge')) return null; const r = e.getBoundingClientRect(); return r.width > 2 ? r : null; };
    const obs = ['nudge', 'runbar', 'toast', 'act', 'go'].map(id => vis(document.getElementById(id))).filter(Boolean);
    if (!wide) for (const an of [anchors[seg], anchors[seg + 1]]) { const sg = an && an.el && an.el.querySelector('.sign'); if (sg) obs.push(sg.getBoundingClientRect()); } // on short phones a tall sign reaches the ticket
    // its resting place (not where it is mid-slide): fixed to the bottom on laptops, the top on phones
    const tr = ticketEl.getBoundingClientRect(), cs = getComputedStyle(ticketEl), hgt = ticketEl.offsetHeight;
    const bTop = cs.bottom !== 'auto' && wide ? H - parseFloat(cs.bottom) - hgt : parseFloat(cs.top);
    const base = { left: tr.left, right: tr.right, top: bTop, bottom: bTop + hgt };
    const hit = obs.filter(r => Math.min(r.right, base.right) - Math.max(r.left, base.left) > -8 && Math.min(r.bottom, base.bottom) - Math.max(r.top, base.top) > -8);
    let dy = 0, dodge = false;
    if (hit.length) { if (wide) dy = -(base.bottom - Math.min(...hit.map(r => r.top)) + 12); else dodge = true; }
    if (dy !== tkDy) { tkDy = dy; ticketEl.style.setProperty('--tk-dy', dy + 'px'); }
    root.classList.toggle('tk-dodge', dodge);
  }
  window.__avoid = () => { tkFrame = 5; avoidTicket(); return [tkDy, root.classList.contains('tk-dodge')]; };
  function cliffTick(t, dt) {
    if (CL.mode === 'walk') {
      CL.c += (CL.cT - CL.c) * (1 - Math.exp(-dt * (reduce ? 30 : 3.6)));
      if (Math.abs(CL.cT - CL.c) < 1e-4) CL.c = CL.cT;
      if (CL.pending && CL.c > 0.985) equip();
    }
    const moved = Math.abs(CL.c - CL.cPrev) * WALK_LEN; CL.walkD += moved; CL.walkV += (moved / Math.max(dt, 1e-3) - CL.walkV) * 0.2; CL.cPrev = CL.c;
    if (CL.mode === 'equip' && t - CL.eqT > 1.1) setMode('ready');
    if (CL.mode === 'run') runStep(t, dt);
    else if (CL.mode === 'fly') flyStep(t, dt);
    else if (CL.mode === 'fade') { if (!reduce) flyStep(t, dt); const k = clamp((t - CL.fadeT) / (reduce ? 0.5 : 1.3), 0, 1); setFade(k); if (k >= 1) setMode('black'); }
    glideSound(CL.mode === 'fly' || CL.mode === 'fade' ? Math.min(1, smooth(clamp((CL.v - 2) / 14, 0, 1)) * (1 + 0.35 * (CL.boostK || 0))) * (CL.mode === 'fade' ? 1 - clamp((t - CL.fadeT) / 1.3, 0, 1) : 1) : 0, Math.abs(CL.roll) + 0.8 * (CL.boostK || 0));
    // speed effects: motion blur and speed lines grow with the boost, and fade out when you let go
    { const bk = CL.mode === 'fly' || CL.mode === 'fade' ? (CL.boostK || 0) : 0;
      blur.enabled = !reduce && bk > 0.02; blur.uniforms.damp.value = 0.72 * bk;
      boostFx.style.opacity = (reduce ? 0.5 : 1) * Math.min(1, bk * 1.1).toFixed(3); if (bk > 0.02 && !reduce) boostFx.style.transform = `scale(${(1.02 + Math.random() * 0.03).toFixed(3)}) rotate(${(Math.random() * 4).toFixed(2)}deg)`; }
    const here = onCliff() && scrollY >= maxScroll() - 3;
    const showBar = here && (CL.mode === 'ready' || CL.mode === 'run');
    runbar.classList.toggle('in', showBar);
    if (showBar) { const f = CL.mode === 'run' ? clamp(CL.d / cliff.runLen, 0, 1) : 0; runMark.style.left = (f * 100).toFixed(1) + '%'; runbar.classList.toggle('zone', CL.mode === 'run' && cliff.runLen - CL.d <= ZONE); }
    if (!onCliff() && !flying() && CL.mode !== 'walk') setMode('walk');
    if (flying() && board.phase === 'done' && scrollY < maxScroll() - 40) { setFade(0); root.classList.remove('locked'); glideSound(0); setMode('walk'); } // left by a link
    updateAct();
    root.classList.toggle('at-cliff', here);
  }

  // ---------- the goals, labelled out in the view ----------
  const goalLayer = document.getElementById('goals');
  const goals = [['business-of-football', 'sun', 130], ['europe', 'between', 40], ['season-2027', 'stadium', 30]].map(([id, at, stem]) => {
    const sec = document.getElementById(id); if (!sec) return null;
    const el = document.createElement('div'); el.className = 'goal'; el.style.setProperty('--stem', stem + 'px');
    el.style.setProperty('--c', (sec.style.getPropertyValue('--stop') || '#fff').trim());
    const b = document.createElement('b'); b.textContent = sec.querySelector('h2').textContent.trim(); el.appendChild(b);
    const when = sec.querySelector('.when'); if (when) { const s = document.createElement('span'); s.className = 'g-w'; s.textContent = when.textContent.trim(); el.appendChild(s); }
    const txt = [...sec.querySelectorAll('.copy p')].filter(q => !q.classList.contains('when')).map(q => q.textContent.trim()).join(' ');
    if (txt) { const s = document.createElement('span'); s.className = 'g-t'; s.textContent = txt; el.appendChild(s); }
    goalLayer.appendChild(el); return { el, at };
  }).filter(Boolean);
  const gv = new THREE.Vector3();
  const cap = document.getElementById('flycap'), capB = cap.querySelector('b'), capW = cap.querySelector('.g-w'), capT = cap.querySelector('.g-t');
  const gateInfo = cliff.gates.map((g) => {
    const sec = document.getElementById(g.id), col = sec ? (sec.style.getPropertyValue('--stop') || '#fff').trim() : '#fff';
    g.mat.color.set(col).multiplyScalar(2.2); g.disc.color.set(col);
    const when = sec && sec.querySelector('.when');
    return { g, col, title: sec ? sec.querySelector('h2').textContent.trim() : '', when: when ? when.textContent.trim() : '', text: sec ? [...sec.querySelectorAll('.copy p')].filter(q => !q.classList.contains('when')).map(q => q.textContent.trim()).join(' ') : '', passed: false };
  });
  let capShown = -1;
  const boostFx = document.createElement('div'); boostFx.id = 'boostfx'; boostFx.setAttribute('aria-hidden', 'true'); document.body.appendChild(boostFx); // speed lines at the edges
  const ringLayer = document.createElement('div'); ringLayer.id = 'ringcaps'; ringLayer.setAttribute('aria-hidden', 'true'); document.body.appendChild(ringLayer);
  gateInfo.forEach((gi) => {
    const el = document.createElement('div'); el.className = 'goal ringcap'; el.style.setProperty('--c', gi.col); el.style.setProperty('--stem', '34px');
    const b = document.createElement('b'); b.textContent = gi.title; el.appendChild(b);
    if (gi.when) { const s = document.createElement('span'); s.className = 'g-w'; s.textContent = gi.when; el.appendChild(s); }
    if (gi.text) { const s = document.createElement('span'); s.className = 'g-t'; s.textContent = gi.text; el.appendChild(s); }
    ringLayer.appendChild(el); gi.el = el; gi.sx = null; gi.sy = null; gi.op = 0;
  });
  addEventListener('resize', () => gateInfo.forEach(gi => { gi.el._w = 0; })); // captions change size between phone and laptop layouts
  const rv = new THREE.Vector3(), rcp = new THREE.Vector3(), camR = new THREE.Vector3(), camU = new THREE.Vector3();
  const LIFTS = [0, 48, 96, 144, 192];
  // the ring's own box on screen, or null when it is behind the camera
  function ringRect(gi) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      rcp.copy(gi.g.pos).addScaledVector(camR, a * 6.6).addScaledVector(camU, b * 6.6).project(cam);
      if (rcp.z > 1) return null;
      const x = (rcp.x + 1) / 2 * W, y = (1 - rcp.y) / 2 * H;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    return [x0, y0, x1, y1];
  }
  const hits = (a, b, m = 8) => a[0] < b[2] + m && a[2] > b[0] - m && a[1] < b[3] + m && a[3] > b[1] - m;
  function placeRingCaps(on, dt) {
    cam.updateMatrixWorld();
    camR.setFromMatrixColumn(cam.matrixWorld, 0); camU.setFromMatrixColumn(cam.matrixWorld, 1);
    gateInfo.forEach((gi, i) => {
      const dd = CL.d - gi.g.d, prevPassed = i === 0 || CL.d > gateInfo[i - 1].g.d;
      // shows only once you're through the ring before it; fades in, holds, then goes just before you pass through
      gi.want = on && prevPassed ? smooth(clamp((dd + 150) / (i === 0 ? 12 : 30), 0, 1)) * (1 - smooth(clamp((dd + 12) / 9, 0, 1))) : 0;
      rv.copy(gi.g.pos); rv.y += 6.6; rv.project(cam);
      gi.x = (rv.x + 1) / 2 * W; gi.y = (1 - rv.y) / 2 * H;
      gi.off = gi.x < 20 || gi.x > W - 20 || gi.y < barH + 60 || gi.y > H - 20; // no room to hang it from the ring
      if (rv.z > 1) gi.want = 0;
      gi.rect = on && dd < 0 ? ringRect(gi) : null;
    });
    // the nearest ring's caption goes first; each later one rises on a longer stem until it clears
    // every caption already placed and every other ring, or waits (fades out) until there's room
    const placed = [];
    const order = gateInfo.filter(gi => gi.want > 0).sort((a, b) => (CL.d - b.g.d) - (CL.d - a.g.d) < 0 ? -1 : 1);
    for (const gi of order) {
      const w = gi.el._w || 200, h = gi.el._h || 56;
      let lift = null; gi.pinned = false;
      if (!gi.off) for (const L of LIFTS) {
        const box = [gi.x - w / 2, gi.y - 34 - L - h, gi.x + w / 2, gi.y - 34 - L];
        if (box[1] < barH + 8 || box[0] < 6 || box[2] > W - 6) break; // keep it whole on screen
        if (placed.some(r => hits(box, r)) || gateInfo.some(o => o !== gi && o.rect && hits(box, o.rect, 4))) continue;
        lift = L; placed.push(box); break;
      }
      if (lift !== null) { gi.liftT = lift; continue; }
      if (gi === order[0]) { // the ring you're flying at: keep its caption up, pinned under the bar, until you're through
        gi.pinned = true; gi.liftT = 0; gi.x = clamp(gi.x, w / 2 + 12, W - w / 2 - 12); gi.y = barH + 12 + h + 34;
        placed.push([gi.x - w / 2, barH + 12, gi.x + w / 2, barH + 12 + h]);
      } else gi.want = 0;
    }
    for (const gi of gateInfo) {
      gi.op += (gi.want - gi.op) * (1 - Math.exp(-dt * 6));
      if (gi.op < 0.01) { gi.el.style.opacity = '0'; gi.sx = null; continue; }
      if (gi.sx === null) { gi.sx = gi.x; gi.sy = gi.y; gi.liftS = gi.liftT || 0; }
      else { const k = 1 - Math.exp(-dt * 14); gi.sx += (gi.x - gi.sx) * k; gi.sy += (gi.y - gi.sy) * k; gi.liftS += ((gi.liftT || 0) - gi.liftS) * (1 - Math.exp(-dt * 8)); }
      if (!gi.el._w) { gi.el._w = gi.el.offsetWidth; gi.el._h = gi.el.offsetHeight; }
      gi.el.style.opacity = gi.op.toFixed(3); gi.el.classList.toggle('pinned', !!gi.pinned);
      gi.el.style.setProperty('--lift', gi.liftS.toFixed(1) + 'px');
      gi.el.style.transform = `translate3d(${gi.sx.toFixed(1)}px,${gi.sy.toFixed(1)}px,0) translate(-50%,-100%) scale(${(0.92 + 0.08 * gi.op).toFixed(3)})`;
    }
  }
  function flightGoals(t) {
    const on = CL.mode === 'fly' || CL.mode === 'fade';
    let show = -1, best = Infinity;
    gateInfo.forEach((gi, i) => {
      gi.g.group.visible = on || CL.mode === 'black' ? on : false;
      if (!on) { gi.passed = false; return; }
      const dd = CL.d - gi.g.d;
      if (dd > -85 && dd < 28 && Math.abs(dd) < best) { best = Math.abs(dd); show = i; }
      if (!gi.passed && dd > 0) { gi.passed = true; gi.flash = t; sfx('beep'); if (!reduce && !still) fireworks(3); }
      const fl = gi.flash ? Math.max(0, 1 - (t - gi.flash) / 0.8) : 0;
      gi.g.disc.opacity = 0.16 + fl * 0.5; gi.g.group.scale.setScalar(1 + fl * 0.12);
    });
    if (show !== capShown) {
      capShown = show;
      if (show < 0) cap.classList.remove('in');
      else { const gi = gateInfo[show]; capB.textContent = gi.title; capW.textContent = gi.when; capW.hidden = !gi.when; capT.textContent = gi.text; }
    }
    placeRingCaps(on, Math.min(0.05, Math.max(0.001, t - (CL.capT ?? t)))); CL.capT = t;
  }
  function placeGoals(on) {
    goalLayer.classList.toggle('on', on);
    if (!on) return;
    cam.updateMatrixWorld();
    const taken = [];
    for (const g of goals) {
      if (g.at === 'sun') gv.copy(cam.position).addScaledVector(SUN_DIR, 500); else gv.copy(cliff.anchors[g.at]);
      gv.project(cam);
      const x = (gv.x + 1) / 2 * W, y = (1 - gv.y) / 2 * H, w = g.el._w || 200, h = (g.el._h || 60) + parseFloat(g.el.style.getPropertyValue('--stem'));
      let lift = 0;
      for (let k = 0; k < 6; k++) { const yy = y - h - lift; if (!taken.some(r => x - w / 2 < r[2] + 8 && x + w / 2 > r[0] - 8 && yy < r[3] + 8 && yy + h > r[1] - 8)) break; lift += 46; }
      const x0 = x - w / 2, y0 = y - h - lift, ok = gv.z < 1 && x0 > 6 && x0 + w < W - 6 && y0 > barH + 6 && y < H - 6
        && !(x0 + w > cardR.left - 8 && x0 < cardR.right + 8 && y > cardR.top - 8 && y0 < cardR.bottom + 8);
      g.el.classList.toggle('off', !ok);
      if (ok) { taken.push([x0, y0, x0 + w, y0 + h]); g.el.style.setProperty('--lift', lift + 'px'); g.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-100%)`; }
    }
  }

  // ---------- ticket: a stamp at each stop, and one at the lookout ----------
  const ticket = document.getElementById('ticket');
  ticket.innerHTML = '<p class="tk-h"><span class="tk-a"></span><span class="tk-b"></span></p><ol class="tk-s"></ol>';
  ticket.querySelector('.tk-a').textContent = 'Oscar’s line';
  ticket.querySelector('.tk-b').textContent = 'Single to the lookout';
  const tkList = ticket.querySelector('.tk-s');
  const tkSlots = barST.slice(1).map((s) => { const li = document.createElement('li'); li.style.setProperty('--c', s.color); li.appendChild(document.createElement('i')); tkList.appendChild(li); return li; });
  const stamped = new Set();
  // Arriving somewhere for the first time: a ring of light runs out from the station in its colour. At the lookout, fireworks.
  function arrive(k) {
    if (reduce || still) return;
    const c = barST[k].color;
    if (k === LOOK_I) { fireworks(7); return; }
    const p = markers[k].g.position;
    wave.position.set(p.x, 0.16, p.z); wave.material.color.set(c).multiplyScalar(1.6); wave.userData.t = performance.now() / 1000;
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; fx.emit({ at: tmp.set(p.x + Math.cos(a) * 1.1, 0.2, p.z + Math.sin(a) * 1.1), count: 3, colors: [c, '#ffffff'], speed: 2.3, dir: [Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45], spread: 0.22, life: 1.5, size: 0.085, gravity: -2.2, drag: 0.94, bright: 2 }); }
  }
  const FIRE = [['#0055a4', '#ffffff', '#ef4135'], ['#00933c', '#d8ffe6'], ['#ff6319', '#ffe0b0'], ['#5c8dff', '#ffffff'], ['#ffd45c', '#fff3c4']];
  const fq = [];
  function fireworks(n) { const t = performance.now() / 1000; for (let i = 0; i < n; i++) fq.push({ t: t + 0.15 + i * 0.42, i }); }
  const fF = new THREE.Vector3(), fR = new THREE.Vector3();
  function fireTick(t) {
    while (fq.length && fq[0].t <= t) {
      const q = fq.shift(); cam.getWorldDirection(fF); fR.crossVectors(fF, WUP).normalize();
      const sd = ((q.i * 0.618) % 1 - 0.5) * (wide ? 34 : 15) + (wide ? 5 : 0);
      tmp.copy(cam.position).addScaledVector(fF, 46).addScaledVector(fR, sd); tmp.y = cam.position.y + 5.5 + ((q.i * 0.37) % 1) * 5;
      fx.emit({ at: tmp, count: 130, colors: FIRE[q.i % FIRE.length], speed: 7, dir: [0, 0, 0], spread: 1, cone: 1, tall: 1, life: 2.1, size: 0.55, gravity: -1.8, drag: 0.88, bright: 1.15 });
      sfx('pop');
    }
  }
  function stampAt(i, state) {
    if (board.phase !== 'done') return;
    const k = i < 0 ? LOOK_I : i;
    if (k < 1 || stamped.has(k) || !/^(This stop|You are here|Your stop)$/.test(state)) return;
    stamped.add(k);
    arrive(k);
    const li = tkSlots[k - 1]; if (!li) return;
    li.classList.add('on', 'fresh'); setTimeout(() => li.classList.remove('fresh'), 900);
    ticket.classList.add('bump'); setTimeout(() => ticket.classList.remove('bump'), 500);
    sfx('stamp');
    if (stamped.size === tkSlots.length) { ticket.classList.add('full'); ticket.querySelector('.tk-b').textContent = 'Stamped at every stop'; }
  }

  // ---------- input on the clifftop ----------
  const atBottom = () => scrollY >= maxScroll() - 3;
  addEventListener('wheel', (e) => {
    if (!onCliff() || root.classList.contains('has-modal')) return;
    if (flying()) { if (e.cancelable) e.preventDefault(); if (CL.mode === 'fly' && (e.deltaY > 2 || e.deltaX > 2)) CL.boostUntil = performance.now() + 450; return; }
    if (!atBottom()) return;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY, px = e.deltaMode === 1 ? d * 32 : d;
    if (CL.mode === 'ready' || CL.mode === 'equip') {
      if (e.cancelable) e.preventDefault();
      if (CL.mode === 'ready' && px > 6 && performance.now() - CL.readyAt > 700) startRun(true); else if (px < -6) unequip();
      return;
    }
    if (px > 0 || CL.cT > 0) { if (e.cancelable) e.preventDefault(); CL.cT = clamp(CL.cT + px / 1500, 0, 1); CL.pending = false; }
  }, { passive: false });
  let tc = null;
  addEventListener('touchstart', (e) => { tc = onCliff() && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, x0: e.touches[0].clientX, y0: e.touches[0].clientY } : null; }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (!tc || !onCliff()) return;
    const x = e.touches[0].clientX, y = e.touches[0].clientY;
    if (flying()) { if (e.cancelable) e.preventDefault(); CL.touchSteer = true; CL.steerX = clamp((x - tc.x0) / (W * 0.3), -1, 1); CL.steerY = clamp((y - tc.y0) / (H * 0.25), -1, 1); return; }
    const dx = tc.x - x, dy = tc.y - y, d = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    tc.x = x; tc.y = y;
    if (!atBottom()) return;
    if (CL.mode === 'ready' || CL.mode === 'equip') { if (e.cancelable) e.preventDefault(); return; }
    if (d > 0 || CL.cT > 0) { if (e.cancelable) e.preventDefault(); CL.cT = clamp(CL.cT + d / 650, 0, 1); CL.pending = false; }
  }, { passive: false });
  addEventListener('touchend', () => { tc = null; CL.steerX = CL.steerY = 0; }, { passive: true });
  addEventListener('keydown', (e) => {
    if (!onCliff() || e.altKey || e.ctrlKey || e.metaKey || root.classList.contains('has-modal')) return;
    const k = e.key, onControl = e.target.closest && e.target.closest('a,button,input,textarea,select,[contenteditable]');
    if (flying()) {
      if (k === 'Escape' && CL.mode === 'fly') startFade(performance.now() / 1000);
      if (k === 'ArrowLeft' || k === 'ArrowRight') { CL.keyX = k === 'ArrowLeft' ? -1 : 1; e.preventDefault(); }
      if (k === 'ArrowUp' || k === 'ArrowDown') { CL.keyY = k === 'ArrowUp' ? -1 : 1; e.preventDefault(); }
      if (k === ' ' && !onControl) { e.preventDefault(); CL.boostKey = true; }
      return;
    }
    if (!atBottom()) return;
    const fwd = k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || (k === ' ' && !onControl), back = k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp';
    if (CL.mode === 'ready') { if (fwd || k === 'Enter') { e.preventDefault(); if (!e.repeat) startRun(); } else if (back) { e.preventDefault(); unequip(); } return; }
    if (CL.mode === 'walk' && k === 'Enter' && !onControl && CL.c > 0.88) { e.preventDefault(); equip(); return; }
    if (CL.mode === 'walk') { if (fwd) { e.preventDefault(); CL.cT = clamp(CL.cT + 0.14, 0, 1); } else if (back && CL.cT > 0) { e.preventDefault(); CL.cT = clamp(CL.cT - 0.14, 0, 1); } }
  });
  addEventListener('keyup', (e) => { if (e.key === ' ') CL.boostKey = false; if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') CL.keyX = 0; if (e.key === 'ArrowUp' || e.key === 'ArrowDown') CL.keyY = 0; if (CL.mode === 'run' && !CL.auto && /^( |Enter|ArrowDown|ArrowRight|PageDown)$/.test(e.key)) release(); });
  addEventListener('pointerdown', (e) => { if (CL.mode === 'fly' && onCliff() && !overPage(e.target)) CL.boostPtr = true; });
  for (const ev of ['pointerup', 'pointercancel', 'blur']) addEventListener(ev, () => { CL.boostPtr = false; if (ev === 'blur') CL.boostKey = false; });
  addEventListener('pointerdown', (e) => { if (CL.mode !== 'ready' || !onCliff() || !atBottom() || (e.button ?? 0) !== 0 || overPage(e.target)) return; startRun(); });
  addEventListener('pointerup', () => { if (CL.mode === 'run' && !CL.auto) release(); });
  addEventListener('pointercancel', () => { if (CL.mode === 'run' && !CL.auto) release(); });
  cliff.glider.hit.userData.owner = { click: () => { if (CL.mode === 'walk') equip(); } };

  const gQ = new THREE.Quaternion(), gP = new THREE.Vector3(), FLIP = new THREE.Quaternion().setFromAxisAngle(WUP, Math.PI), wob = new THREE.Quaternion(), wobE = new THREE.Euler();
  function placeGlider(t) {
    const G = cliff.glider.group;
    G.visible = CL.mode !== 'black';
    if (CL.mode === 'walk') { G.position.copy(cliff.restP); G.quaternion.copy(cliff.restQ); cliff.glider.worn = false; return; }
    cam.updateMatrixWorld();
    gQ.copy(cam.quaternion).multiply(FLIP);
    wobE.set(Math.sin(t * 2.1) * 0.012, 0, Math.sin(t * 1.6) * 0.018 + CL.roll * 0.12); wob.setFromEuler(wobE); gQ.multiply(wob);
    gP.copy(cliff.glider.wornPos); if (!wide) gP.y -= 0.07;
    gP.applyQuaternion(cam.quaternion).add(cam.position);
    if (CL.mode === 'equip') {
      const k = smoother(clamp((t - CL.eqT) / 0.95, 0, 1));
      G.position.lerpVectors(cliff.restP, gP, k); G.position.y += Math.sin(k * Math.PI) * 0.3;
      G.quaternion.slerpQuaternions(cliff.restQ, gQ, k);
    } else { G.position.copy(gP); G.quaternion.copy(gQ); }
    cliff.glider.worn = true;
  }

  const fp0 = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 34, offX: 0, offY: 0 };
  function place(st, now, dt, intro) {
    const t = now / 1000;
    const e = smooth(clamp(st.b, 0, 1));
    atmosphere(st);
    const toMap = reduce ? true : (seg >= anchors.length - 2 || (seg >= 1 && e > 0.99));
    // the riding camera (or the map, when not following)
    followPose(st, fp0);
    sPos.copy(MP.pos); sTgt.copy(MP.tgt);
    if (!reduce && !still && toMap) { const d = sPos.distanceTo(sTgt); sPos.x += Math.sin(t * 0.21) * d * 0.012; sPos.y += Math.sin(t * 0.17) * d * 0.006; }
    cam.position.lerpVectors(sPos, fp0.pos, e);
    look.lerpVectors(sTgt, fp0.look, e);
    let fov = lerp(MP.fov, FO.fov, e), offX = lerp(MP.offX, fp0.offX, e), offY = lerp(MP.offY, fp0.offY, e);
    // how fast the train is going: wider lens, a little shake, wind
    const dS = lastS === null ? 0 : (st.s - lastS) / Math.max(dt, 1e-3); lastS = st.s;
    const fTarget = clamp((Math.abs(dS) - 2) / 18, 0, 1);
    speedF = forceF >= 0 ? forceF : speedF + (fTarget - speedF) * (1 - Math.exp(-dt * 6));
    const f = reduce ? 0 : speedF * e;
    // through Oscar's eyes, until the camera pulls away
    const w = fpWeight(st.ub);
    if (w > 0) {
      const q = fpPose(st.ub, t);
      cam.position.lerp(q.pos, w); look.lerp(q.look, w);
      fov = lerp(fov, q.fov, w); offX *= 1 - w; offY *= 1 - w;
    }
    // on the clifftop the view is Oscar's again: blend by heading and pitch so the turn is a head's turn
    const atEndK = smooth(clamp((st.s - (S_END - 24)) / 22, 0, 1));
    const cw = st.cl * atEndK > 0.0005 ? st.cl * atEndK : 0;
    let roll = 0;
    if (cw > 0) {
      const q = cliffPose(t);
      const [y0, p0] = angTo(cam.position, look);
      cam.position.lerp(q.pos, cw);
      const yw = lerpA(y0, q.yaw, cw), pt = lerp(p0, q.pitch, cw);
      fpD.set(Math.sin(yw) * Math.cos(pt), Math.sin(pt), Math.cos(yw) * Math.cos(pt));
      look.copy(cam.position).addScaledVector(fpD, 3);
      fov = lerp(fov, q.fov, cw); offX = lerp(offX, q.offX, cw); offY = lerp(offY, q.offY, cw); roll = q.roll * cw;
    }
    const par = reduce || still ? 0 : (toMap ? 1 : e) * (1 - w) * (1 - cw);
    if (par > 0) {
      const d = cam.position.distanceTo(look);
      side.subVectors(look, cam.position).cross(upv).normalize();
      cam.position.addScaledVector(side, ptr.x * d * 0.02 * par).addScaledVector(upv, -ptr.y * d * 0.012 * par);
    }
    if (!still) { cam.position.x += Math.sin(t * 37) * 0.03 * f; cam.position.y += Math.sin(t * 29 + 1) * 0.024 * f; }
    cam.up.set(0, 1, 0);
    if (roll) { fpD.subVectors(look, cam.position).normalize(); flyR.crossVectors(fpD, WUP).normalize(); flyU.crossVectors(flyR, fpD); cam.up.copy(flyU).multiplyScalar(Math.cos(roll)).addScaledVector(flyR, Math.sin(roll)); }
    cam.lookAt(look);
    cam.fov = fov + 9 * f;
    cam.near = w > 0 ? lerp(0.5, 0.03, smooth(w)) : 0.5;
    if (cw > 0) cam.near = lerp(cam.near, 0.03, smooth(cw));
    cam.aspect = W / H;
    cam.setViewOffset(W, H, offX, offY, W, H);
    cam.updateProjectionMatrix();
    bloom.strength = 0.55 + 0.3 * f;

    const dist = cam.position.distanceTo(look);
    // a soft haze in the distance, in the colour of the horizon; out over the sea it opens right up
    scene.fog.near = lerp(lerp(dist * 1.3, 9, w), 160, cw); scene.fog.far = lerp(lerp(dist * 4.4, 60, w), 1500, cw);
    moon.position.copy(look).add(keyOff); moon.target.position.copy(look);
    cliff.group.visible = st.s > 205 || cw > 0;
    const size = lerp(toMap ? 62 : 15, 15, e);
    if (Math.abs(size - shadowSize) > 0.05) { shadowSize = size; const c = moon.shadow.camera; c.left = -size; c.right = size; c.top = size; c.bottom = -size; c.updateProjectionMatrix(); }

    // the network lights up when the page opens
    const drawn = smooth(clamp(intro / 0.62, 0, 1)) * (sHere + 0.2);
    for (const k of ['s', 'b', 'c']) { revealTo(lines[k].base, drawn); revealTo(lines[k].core, drawn); lines[k].plan.material.opacity = 0.7 * smooth(clamp((intro - 0.6) / 0.25, 0, 1)); }
    const lights = smooth(clamp((intro - 0.7) / 0.25, 0, 1));

    // the train, its doors, Oscar stepping in
    train.place(st.s, R.at);
    train.setDoors(board.phase === 'done' ? 0 : board.doors);
    train.update(t, dt, dS, f, lights, beat());
    world.update(t, still ? 0 : dt);
    if (plat.update) plat.update(still ? 0 : t); // flags and clocks at the first stop
    trainSound(f, dS, st.s, !paused);
    // the horn, as the train pulls out of a station it has been standing at
    if (Math.abs(dS) < 0.4) { dwellT += dt; if (dwellT > 1) hornArmed = true; }
    else { dwellT = 0; if (hornArmed && Math.abs(dS) > 1.2 && t - hornT > 6) { hornSound(st.s < ST[1].s - TRAIN_BACK - 5); hornT = t; hornArmed = false; } }
    train.sil.visible = st.ub > 0.95;
    if (cliff.group.visible) { cliff.update(t, dt, CL.mode === 'walk' ? smooth(clamp((CL.c - 0.75) / 0.25, 0, 1)) * cw : 0, cam.position); if (waterfallTex) waterfallTex.offset.y = -t * 0.9; placeGlider(t); }
    if (wind) wind.update(cam, CL.v, dt, CL.mode === 'fly' ? smooth(clamp((CL.d - cliff.runLen) / 15, 0, 1)) : CL.mode === 'fade' ? 1 - clamp((t - CL.fadeT) / 1.3, 0, 1) : 0, CL.rate || 0, CL.dive || 0);
    { const bo = 1 - smooth(clamp((st.ub - 0.7) / 0.08, 0, 1)); boardGroup.visible = bo > 0.005; boardBack.material.opacity = bo; boardFace.material.opacity = bo; hangers.forEach(h => { h.visible = bo > 0.3; }); }
    animateFigure(t, st.ub);
    poseSign(st.ub < 0.6 && !paused);

    // speed lines, wind trails and petals thrown up by the train
    if (streaks) {
      const dir = Math.sign(dS) || 1, p = R.at(st.s);
      tT.set(p.tx, 0, -p.ty).multiplyScalar(dir); pose(st.s, 0, 0, tC);
      streaks.update(tC, tT, dS * dt, f);
      const pe = R.at(st.s - dir * 5.0);
      for (let k = 0; k < 2; k++) { const off = k ? 0.34 : -0.34; trailPts[k].set(pe.x - pe.ty * off, 0.95, -(pe.y + pe.tx * off)); }
      trails.update(trailPts, f, train.livery.color);
      if (f > 0.2 && !still) {
        petalAcc += dt * 160 * f;
        while (petalAcc > 1) {
          petalAcc -= 1;
          pose(st.s + (Math.random() - 0.5) * 10, (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 1.8), 0.05 + Math.random() * 0.5, tmp);
          fx.emit({ at: tmp, count: 1, colors: ['#a58bff', '#c9b8ff', '#8a63e0', '#ffffff'], speed: Math.min(7, Math.abs(dS) * 0.3), dir: [tT.x, 0.35, tT.z], spread: 0.45, life: 1.1, size: 0.06, gravity: -0.8, drag: 0.82, bright: 1.1 });
        }
      }
    }

    // the way on, and the arrival ring
    placeArrows(st.s, t, smooth(clamp((st.ub - 0.9) / 0.1, 0, 1)) * (1 - st.cl) * (1 - 0.75 * f) * lights, (ST[Math.min(seg + 1, HERE)] || ST[HERE]).color);
    { const wv = (t - wave.userData.t) / 1.5; wave.visible = wv >= 0 && wv < 1; if (wave.visible) { const o = 1 - Math.pow(1 - wv, 3); wave.scale.setScalar(1.2 + o * 9); wave.material.opacity = (1 - wv) * 0.8; } }
    fireTick(t);
    bloom.strength = lerp(0.26, 0.55, smooth(clamp((st.ub - 0.75) / 0.25, 0, 1))); // softer glow while the view is right beside the train

    // stations, their models and photo frames
    const show = 1 - e;
    for (let i = 0; i < ST.length; i++) {
      const m = markers[i], s = ST[i].s;
      if (ST[i].plan) { m.g.visible = false; m.glow.visible = false; if (stops[i]) { stops[i].group.visible = false; stops[i].hint.visible = false; } continue; }
      const born = smooth(clamp((drawn - s + 0.6) / 1.2, 0, 1));
      m.g.scale.setScalar(Math.max(0.001, born)); m.g.visible = born > 0.01;
      const at = ST[i].plan ? near(st.c - (s - CAM_BACK), 3) * e : near(st.s - (s - TRAIN_BACK), 3) * (i === 0 ? 1 : e);
      const hl = i === 0 ? 0.25 : 1; // the start stop is white: keep its glow soft
      m.topMat.emissiveIntensity = m.base * hl + at * 1.4 * hl;
      m.glow.material.opacity = (ST[i].plan ? 0.08 + at * 0.18 : 0.22 + at * 0.35) * born * (i === 0 ? 0.4 : 1);
      const sc = 5.5 + at * 2; m.glow.scale.set(sc, sc, 1);
      const md = stops[i];
      if (md) {
        md.group.scale.setScalar(md.ms * Math.max(0.001, born)); md.group.visible = born > 0.01;
        md.update(t, dt, at, show);
        const ph = (t * 0.9) % 1;
        md.hint.scale.setScalar(1 + ph * 0.7); md.hint.material.opacity = reduce ? 0.35 * at : 0.55 * at * (1 - ph);
      }
    }
    for (const B of boards) B.b.update(t);
    if (show > 0.02 && !reduce && intro >= 1 && toMap && w === 0) { const ph = (now / 2400) % 1; ring.visible = true; ring.scale.setScalar(1 + ph * 1.4); ring.material.opacity = 0.55 * (1 - ph) * show; } else ring.visible = false;
    T.water.offset.x = t * 0.03;
    sky.position.copy(cam.position);
    if (skyline) skyline.visible = !(toMap && show > 0.5);
    { const hx = cam.position.x - look.x, hz = cam.position.z - look.z, a = Math.atan2(hx, hz);
      for (const m of reflections) { m.rotation.z = a; m.position.x = m.userData.x0 ?? (m.userData.x0 = m.position.x); m.position.z = m.userData.z0 ?? (m.userData.z0 = m.position.z); const l = Math.hypot(hx, hz) || 1; m.position.x += hx / l * 1.1; m.position.z += hz / l * 1.1; } }
    for (const b of boats) {
      const ph = ((b.u + (still ? 0 : t * 0.006)) % 1 + 1) % 1, tri = ph < 0.5 ? ph * 2 : 2 - ph * 2, goingUp = ph < 0.5;
      const lo = b.dir > 0 ? Math.min(bridgeI + 9, RV.length - 6) : 3, hi = b.dir > 0 ? RV.length - 4 : Math.max(5, bridgeI - 9);
      const f2 = lerp(lo, hi, smooth(tri)), i0 = Math.floor(f2), i1 = Math.min(RV.length - 1, i0 + 1), fr = f2 - i0;
      const pa = RV[i0], pb = RV[i1], side2 = (goingUp ? 1 : -1) * 1.4;
      const tx = pb.x - pa.x, ty = pb.y - pa.y, l = Math.hypot(tx, ty) || 1;
      b.boat.position.set(lerp(pa.x, pb.x, fr) - ty / l * side2, 0, -(lerp(pa.y, pb.y, fr) + tx / l * side2));
      const sg = goingUp ? 1 : -1; b.boat.rotation.y = Math.atan2(ty * sg, tx * sg);
    }

    fx.update(dt, (H * pr * 0.5) / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));

    placeGoals(cw > 0.95 && !flying() && board.phase === 'done' && !paused);
    flightGoals(t);
    const tagFade = toMap ? show * (1 - w) * (1 - w) * (1 - cw) : 0;
    tagLayer.style.opacity = tagFade.toFixed(3);
    if (tagFade > 0.02) placeTags();
  }

  // Oscar appears where the camera was, on the bench, as the view leaves through the door's window.
  const headW = new THREE.Vector3();
  function animateFigure(t, ub) {
    const U = fig.userData;
    fig.visible = ub > UB_SEAT + 0.002;
    if (!fig.visible) return;
    U.head.getWorldPosition(headW);
    U.setOpacity(clamp((cam.position.distanceTo(headW) - 0.14) / 0.3, 0, 1));
    U.torso.position.y = 0.025 + Math.sin(t * 2) * 0.002;
    U.neck.rotation.y = Math.sin(t * 0.5) * 0.15;
    if (t - waveT < 1.6) { U.arms[1].rotation.set(-2.5, 0, -0.3); U.elbows[1].rotation.set(-0.4 + Math.sin((t - waveT) * 12) * 0.3, 0, 0); }
    else { U.arms[1].rotation.set(-0.42, 0, -0.06); U.elbows[1].rotation.set(-0.95, 0, 0); }
  }

  function placeTags() {
    cam.updateMatrixWorld();
    for (let j = 0; j < corridor.length; j++) { v.copy(corridor[j]).project(cam); corrScr[j * 2] = (v.x + 1) / 2 * W; corrScr[j * 2 + 1] = (1 - v.y) / 2 * H; }
    const blocks = [];
    const r0 = endSign.getBoundingClientRect(); if (r0.bottom > 0 && r0.top < H) blocks.push(r0);
    const placed = [];
    for (let i = 0; i < tags.length; i++) {
      const el = tags[i];
      if (el.style.display === 'none') continue;
      const m = markers[i], p = R.at(ST[i].s);
      v.copy(m.g.position).project(cam);
      const mx = (v.x + 1) / 2 * W, my = (1 - v.y) / 2 * H;
      const ns = -farSide[i];
      const dirs = [[m.nx * ns, m.ny * ns], [-m.nx * ns, -m.ny * ns]];
      if (i === LAST) dirs.unshift([p.tx, p.ty]);
      if (i === 0) dirs.unshift([-p.tx, -p.ty]);
      let best = null, bestScore = Infinity;
      for (const [dx0, dy0] of dirs) {
        const along = Math.abs(dx0 * m.nx + dy0 * m.ny) > 0.5;
        const reach = along ? m.span / 2 + 1.6 : 1.5;
        v.copy(m.g.position); v.x += dx0 * reach; v.z += -dy0 * reach; v.project(cam);
        const lx = (v.x + 1) / 2 * W, ly = (1 - v.y) / 2 * H, dx = lx - mx, dy = ly - my;
        const horiz = Math.abs(dx) > Math.abs(dy);
        const fx0 = horiz ? (dx > 0 ? 0 : -1) : -0.5, fy0 = horiz ? -0.5 : (dy > 0 ? 0 : -1);
        let x0 = lx + fx0 * el._w - 3;
        const shift = x0 < 6 ? 6 - x0 : (x0 + el._w + 6 > W - 6 ? (W - 6) - (x0 + el._w + 6) : 0);
        x0 += shift;
        const y0 = ly + fy0 * el._h - 2, x1 = x0 + el._w + 6, y1 = y0 + el._h + 4;
        let score = Math.abs(shift) > 0 ? 2 : 0;
        if (y0 < barH + 2 || y1 > H - 2) score += 1000;
        for (let j = 0; j < corrScr.length; j += 2) { const sx = corrScr[j], sy = corrScr[j + 1]; if (sx > x0 && sx < x1 && sy > y0 && sy < y1) score += 1; }
        for (const r of blocks) if (x1 > r.left && x0 < r.right && y1 > r.top && y0 < r.bottom) score += 500;
        for (const r of placed) if (x1 > r[0] && x0 < r[2] && y1 > r[1] && y0 < r[3]) score += 300;
        if (score < bestScore) { bestScore = score; best = { lx: lx + shift, ly, fx: fx0, fy: fy0, r: [x0, y0, x1, y1] }; }
        if (score === 0) break;
      }
      placed.push(best.r);
      el.style.transform = `translate3d(${best.lx.toFixed(1)}px,${best.ly.toFixed(1)}px,0) translate(${best.fx * 100}%,${best.fy * 100}%)`;
    }
  }

  // ---------- taps and clicks on the scene ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const hitList = [...train.hits, figHit, ...stops.flatMap(m => (m ? m.hits : [])), ...boards.flatMap(B => B.b.hits), cliff.glider.hit];
  const pick = (x, y) => {
    ndc.set(x / W * 2 - 1, -(y / H) * 2 + 1); ray.setFromCamera(ndc, cam);
    const h = ray.intersectObjects(hitList, false);
    for (const x0 of h) { let o = x0.object, vis = true; while (o) { if (!o.visible) { vis = false; break; } o = o.parent; } if (vis) return x0.object.userData.owner; }
    return null;
  };
  const overPage = (el) => el && el.closest && el.closest('a,button,.sign,.depart,.bar,dialog,.work,[data-open]');
  let hoverQ = null;
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { ptr.tx = (e.clientX / W) * 2 - 1; ptr.ty = (e.clientY / H) * 2 - 1; }
    hoverQ = e.pointerType === 'mouse' && !overPage(e.target) ? [e.clientX, e.clientY] : null;
    if (!hoverQ) document.body.style.cursor = '';
  }, { passive: true });
  addEventListener('click', (e) => {
    if (paused || overPage(e.target) || document.querySelector('dialog[open]')) return;
    const o = pick(e.clientX, e.clientY);
    if (o) o.click(performance.now() / 1000);
    if (board.phase === 'sign') startBoarding(); // anywhere on the picture gets you on
  });

  function draw() { placeLamps(); composer.render(); }

  // Keep the ride smooth on slower devices: watch the frame rate the whole way (the cliff is heavier than the city) and give up
  // one nicety at a time. If giving something up didn't help, the device caps its own frame rate, so put it back and stop.
  function setQuality(q) {
    quality = q; bloom.enabled = q < 3;
    for (const rt of [composer.renderTarget1, composer.renderTarget2]) { const s = q < 1 ? SAMPLES : 0; if (rt.samples !== s) { rt.samples = s; rt.dispose(); } }
    relayout();
  }
  let frames = 0, spent = 0, slowAvg = 0, settled = false;
  function watch(dt) {
    if (settled || still || dt >= 0.05 && frames < 5) return;
    frames++; spent += dt;
    if (frames < 75) return;
    const avg = spent / frames; frames = 0; spent = 0;
    if (slowAvg && avg > slowAvg * 0.92 && avg < 0.036) { settled = true; setQuality(quality - 1); return; }
    slowAvg = 0;
    if (avg > 0.024 && quality < 3) { slowAvg = avg; setQuality(quality + 1); }
  }

  let cur = null, last = performance.now(), started = false, t0 = 0, tick = 0;
  const introLen = reduce ? 0 : 2600;
  function frame(now) {
    avoidTicket();
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (paused) { trainSound(0, 0, 0, false); requestAnimationFrame(frame); return; } // on the Work page: music only, no train
    if (!t0) t0 = now;
    boardTick(now);
    cliffTick(now / 1000, dt);
    root.classList.toggle('tk-on', board.phase === 'done' && seg >= 1 && !flying());
    guide(now);
    const intro = introLen ? clamp((now - t0) / introLen, 0, 1) : 1;
    const tg = target();
    if (!cur) cur = { ...tg };
    const k = 1 - Math.exp(-dt * 5.2);
    for (const key of KEYS) { const d = tg[key] - cur[key]; cur[key] = Math.abs(d) > 1e-4 ? cur[key] + d * k : tg[key]; }
    ptr.x += (ptr.tx - ptr.x) * k * 0.6; ptr.y += (ptr.ty - ptr.y) * k * 0.6;
    place(cur, now, dt, intro);
    updateBar(anchors, seg, segU);
    if (hoverQ) { document.body.style.cursor = pick(hoverQ[0], hoverQ[1]) ? 'pointer' : ''; hoverQ = null; }
    if (CL.mode !== 'black') draw();
    if (!started) { started = true; root.classList.add('ready'); if (wantsBoard) startBoarding(); }
    if (++tick % 20 === 0) loadBoards(anchors[seg] ? anchors[seg].idx : 0);
    watch(dt);
    requestAnimationFrame(frame);
  }

  let rz = 0;
  // On phones the address bar sliding away changes only the height. Refit the picture, but leave the city where it is.
  let fullW = 0, fullH = 0;
  function refit() {
    if (!touchUI || innerWidth !== fullW || Math.abs(innerHeight - fullH) > 160) { relayout(); return; }
    W = innerWidth; H = innerHeight; renderer.setSize(W, H, false); composer.setSize(W, H);
    FO.offX = -(FO.cx - W / 2); measure(); measureCard(); placeCliffUi();
  }
  function relayout() { fullW = innerWidth; fullH = innerHeight; layout(); if (cur && !paused) { place(cur, performance.now(), 0.016, 1); draw(); } }
  addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { if (still) { layout(); window.__snap(); } else refit(); }); });
  addEventListener('load', () => relayout());
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => relayout());

  wirePage({ onWork: () => { paused = true; root.classList.remove('locked'); }, onRide: () => { paused = false; lockOn(); relayout(); } });
  lockOn();
  layout();
  // Test hooks: render one still frame, optionally as if the train were moving at `speed` units a second.
  window.__snap = (intro = 1, when = 4000, speed = 0) => {
    boardTick(performance.now());
    cur = target();
    if (speed) {
      forceF = clamp((Math.abs(speed) - 2) / 18, 0, 1);
      const s1 = cur.s;
      for (let k = 30; k >= 1; k--) { lastS = s1 - speed * 0.016 * (k + 1); cur.s = s1 - speed * 0.016 * k; place(cur, when - k * 16, 0.016, intro); }
      cur.s = s1; lastS = s1 - speed * 0.016;
    } else { forceF = -1; lastS = cur.s; speedF = 0; }
    place(cur, when, 0.016, intro); updateBar(anchors, seg, segU);
    renderer.info.autoReset = false; renderer.info.reset(); draw(); const calls = renderer.info.render.calls; renderer.info.autoReset = true;
    root.classList.add('ready'); forceF = -1;
    return calls;
  };
  window.__ys = () => anchors.map(a => [a.kind, a.y]);
  // Hold the opening at a point (ub 0 to 1; doors 1 open, 0 shut; go shows the button), or finish it.
  window.__board = (ub, doors, go) => {
    if (ub === undefined || ub >= 1) { board.force = null; finishBoarding(false); return; }
    board.phase = ub > UB_SEAT ? 'launch' : ub === UB_SEAT ? 'seated' : 'boarding';
    board.force = { ub, doors: doors ?? (ub >= UB_SEAT ? 0 : 1) };
    if (go) { goBox.hidden = false; goBox.classList.add('in'); } else hideGo();
  };
  window.__phase = () => board.phase;
  window.__view = (px, py, pz, tx, ty, tz, fov = 40) => { cliff.group.visible = true; cam.position.set(px, py, pz); cam.up.set(0, 1, 0); cam.lookAt(tx, ty, tz); cam.fov = fov; cam.clearViewOffset(); cam.near = 0.5; cam.updateProjectionMatrix(); scene.fog.near = 400; scene.fog.far = 2000; draw(); };
  // Hold the clifftop at a point: c along the path (0 to 1), a mode, and for 'fly' a distance flown and a steer (-1 to 1).
  window.__cliff = (c = 0, mode = 'walk', d = 0, steer = 0) => {
    CL.c = CL.cT = CL.cPrev = c; CL.mode = mode; root.classList.toggle('flying', flying()); root.classList.toggle('cl-busy', mode !== 'walk'); root.classList.toggle('cl-black', mode === 'black'); if (mode === 'black') sizeAskEnd();
    if (mode === 'equip') CL.eqT = 3.5; if (mode === 'fly') { CL.jumpD = 0; CL.lift = 1; CL.fwd = null; }
    if (mode === 'fly') { Object.assign(CL, { d: 0, v: 0.5, lat: 0, vert: 0, latV: 0, roll: 0, yawPrev: null }); ptr.x = steer; ptr.y = 0; for (let k = 0, tt = 0; CL.d < d && k < 9000; k++, tt += 1 / 60) flyStep(tt, 1 / 60); CL.mode = 'fly'; }
    updateAct(); showOverview(mode === 'black'); setFade(mode === 'black' ? 1 : 0); return window.__snap();
  };
  window.__proj = (x, y, z) => { cam.updateMatrixWorld(); const v = plat.group.localToWorld(new THREE.Vector3(x, y, z)).project(cam); return [Math.round((v.x + 1) / 2 * W), Math.round((1 - v.y) / 2 * H), v.z < 1]; }; // test helper: platform point to screen
  window.__clState = () => ({ mode: CL.mode, c: CL.c, d: CL.d, len: cliff.flightLen, run: cliff.runLen, v: CL.v, roll: CL.roll, gates: cliff.gates.map(g => Math.round(g.d)) });
  // Step the scene forward in time without the animation loop (for checking effects in tests).
  window.__run = (ms) => { cur = target(); lastS = cur.s; const t1 = performance.now(); for (let k = 0; k <= ms; k += 16) place(cur, t1 + k, 0.016, 1); updateBar(anchors, seg, segU); draw(); };
  window.__where = (what) => {
    const bd = typeof what === 'string' && what.startsWith('board:') ? boards.find(B => B.it.id === what.slice(6)) : null;
    const o = bd ? bd.b.group : what === 'train' ? train.cars[1].outer : what === 'oscar' ? fig : what === 'glider' ? cliff.glider.hit : stops[what].group;
    if (bd) { const w = o.localToWorld(new THREE.Vector3(0, bd.b.Y + bd.b.PH / 2, 0)); cam.updateMatrixWorld(); w.project(cam); return [(w.x + 1) / 2 * W, (1 - w.y) / 2 * H]; }
    const w = o.getWorldPosition(new THREE.Vector3()); if (what === 'oscar') w.y += 0.3; else if (what !== 'train') w.y += 0.5; else w.y += 0.6;
    cam.updateMatrixWorld(); w.project(cam); return [(w.x + 1) / 2 * W, (1 - w.y) / 2 * H];
  };
  window.__tap = (x, y) => { const o = pick(x, y); if (o) { o.click(performance.now() / 1000); return true; } return false; };
  if (still) { loadBoards(0); window.__snap(); return; }
  // the landmarks join in if they arrive soon; on a slow connection the ride doesn't wait for them
  Promise.race([landmarks, new Promise((r) => setTimeout(r, 2500))]).then(() => warm()).then(() => { last = performance.now(); requestAnimationFrame(frame); });
}

function wireCopy() {
  const btn = document.getElementById('copy'), mail = document.getElementById('mail');
  if (!btn || !mail) return;
  btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(mail.textContent.trim()); btn.textContent = 'Copied'; }
    catch (e) { const r = document.createRange(); r.selectNodeContents(mail); const s = getSelection(); s.removeAllRanges(); s.addRange(r); btn.textContent = 'Selected'; }
    setTimeout(() => { btn.textContent = 'Copy'; }, 2200);
  });
}
wireCopy();
function start() { try { main(); } catch (e) { console.error(e); try { flatMode(readStops()); } catch (e2) { document.documentElement.classList.add('flat'); } } }
const fontsIn = document.fonts && document.fonts.load ? Promise.all(['400 20px Heros', '500 20px Heros'].map(f => document.fonts.load(f))) : Promise.resolve();
Promise.race([fontsIn, new Promise(r => setTimeout(r, 1200))]).then(start, start);
