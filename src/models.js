import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { lerp, clamp, smooth } from './route.js';
import { ledSign, canvasTex } from './tex.js';

const V = new THREE.Vector3();
// Logos, used with each company's permission, load from the artifact's own files.
const texLoader = new THREE.TextureLoader(), LOGOS = {};
const logoTex = (name) => LOGOS[name] || (LOGOS[name] = (() => { const t = texLoader.load(`logos/${name}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })());

// ---------- small models beside each stop (front faces local -Z, they extend into +Z) ----------
export function buildStop(kind, K) {
  const g = new THREE.Group();
  const hits = [];
  let update = () => {};
  let click = () => {};
  const { T, MAT, fx } = K;
  const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const hit = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), K.HIT); m.position.set(x, y + h / 2, z); g.add(m); hits.push(m); return m; };
  const world = (o) => o.getWorldPosition(new THREE.Vector3());
  const lit = (w, h, d, seed, cool, x, z) => {
    const tex = T.windows(seed, cool, 6, Math.max(6, Math.round(h * 7)));
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: 0x1a2133, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.5 }));
    m.position.set(x, h / 2, z); m.castShadow = true; g.add(m); return m;
  };
  const ownGhost = () => ({ fill: K.ghostFill.clone(), line: K.ghostLine.clone() });
  const ghost = (geo, gm, x = 0, y = 0, z = 0) => {
    const o = new THREE.Group();
    o.add(new THREE.Mesh(geo, gm.fill), new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), gm.line));
    o.position.set(x, y, z); g.add(o); return o;
  };
  const queue = [];
  const later = (t, fn) => queue.push({ t, fn });
  const runQueue = (t) => { for (let i = queue.length - 1; i >= 0; i--) if (t >= queue[i].t) { queue[i].fn(); queue.splice(i, 1); } };

  switch (kind) {
    case 'studies': { // a stack of books with a graduation cap on top, and a gold medal beside it
      const std = (color, e = 0.25) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: e, roughness: 0.6 });
      const paper = std(0xf3ead6, 0.35), gold = new THREE.MeshStandardMaterial({ color: 0xffc94a, emissive: 0xffa820, emissiveIntensity: 0.45, metalness: 0.5, roughness: 0.35 });
      [[1.3, 0.86, 0x1f4fb8, 0], [1.18, 0.8, 0xff6319, 0.12], [1.24, 0.82, 0x00933c, -0.07], [1.08, 0.74, 0x8a5cf0, 0.1]].forEach(([w, d, col, turn], i) => {
        const b = new THREE.Group(), cover = std(col); b.position.set(0, 0.02 + i * 0.2, 1.15); b.rotation.y = turn; g.add(b);
        const add = (ww, h, dd, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(ww, h, dd), m); o.position.set(x, y, z); o.castShadow = true; b.add(o); };
        add(w, 0.025, d, cover, 0, 0.0125, 0); add(w, 0.025, d, cover, 0, 0.1775, 0); add(w, 0.19, 0.03, cover, 0, 0.095, -d / 2 + 0.015); // two covers and the spine, facing the train
        add(w - 0.06, 0.14, d - 0.06, paper, 0, 0.095, 0.01);
        for (const sx of [-1, 1]) add(0.03, 0.192, 0.034, gold, sx * w * 0.36, 0.095, -d / 2 + 0.014);
      });
      const cap = new THREE.Group(), black = std(0x2b3350, 0.35); g.add(cap);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 0.2, 28), black); crown.position.y = 0.1;
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.04, 0.86), black); top.position.y = 0.22; top.rotation.y = Math.PI / 4;
      const button = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), gold); button.position.y = 0.25;
      const cord = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.014, 0.02), gold); cord.position.set(0.21, 0.25, -0.12); cord.rotation.y = 0.52;
      const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.045, 0.26, 8), gold); tassel.position.set(0.4, 0.12, -0.23);
      cap.add(crown, top, button, cord, tassel); [crown, top].forEach(m => { m.castShadow = true; });
      const medal = new THREE.Group(); medal.position.set(-1.15, 0, 0.95); g.add(medal);
      const part = (geo, m, y, z = 0, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(0, y, z); o.rotation.x = rx; medal.add(o); return o; };
      part(new THREE.CylinderGeometry(0.2, 0.24, 0.1, 24), MAT.dark, 0.05); part(new THREE.CylinderGeometry(0.025, 0.025, 0.3, 10), gold, 0.25);
      const disc = new THREE.Group(); disc.position.y = 0.64; medal.add(disc);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.06, 36).rotateX(Math.PI / 2), gold); disc.add(rim);
      const star = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 + Math.PI / 2, r = k % 2 ? 0.075 : 0.18; star[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      const starM = new THREE.Mesh(new THREE.ExtrudeGeometry(star, { depth: 0.09, bevelEnabled: false }).translate(0, 0, -0.045), std(0xfff1c2, 0.7)); disc.add(starM);
      const spot = K.pool(0xffd98a, 1.5, 0.28); spot.position.set(0, 0.02, 1.1); g.add(spot);
      hit(1.6, 1.5, 1.1, 0, 0, 1.15); hit(0.6, 1, 0.5, -1.15, 0, 0.95);
      let toss = -9;
      click = (t) => { if (t - toss > 1.5) { toss = t; fx.emit({ at: world(cap), count: 50, colors: ['#ffc94a', '#ffffff', '#8fb4ff'], speed: 1.6, life: 1.1, size: 0.08, gravity: -1.6 }); K.sound('beep'); } };
      update = (t) => {
        const k = (t - toss) / 1.5, up = k >= 0 && k < 1;
        cap.position.set(0.02, 0.84 + (up ? Math.sin(k * Math.PI) * 1.1 : 0), 1.15); cap.rotation.set(up ? Math.sin(k * Math.PI * 2) * 0.4 : 0.05, up ? k * Math.PI * 4 : 0.12 * Math.sin(t * 0.7), 0);
        disc.rotation.y = 0.55 * Math.sin(t * 0.9);
      };
      break;
    }
    case 'captain': {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.25), new THREE.MeshStandardMaterial({ map: T.pitch, emissive: 0xffffff, emissiveMap: T.pitch, emissiveIntensity: 0.35, roughness: 0.9 }));
      p.rotation.x = -Math.PI / 2; p.position.set(0, 0.015, 1.1); p.receiveShadow = true; g.add(p);
      for (const sx of [-1, 1]) { box(0.025, 0.2, 0.025, MAT.white, sx * 0.97, 0, 0.94); box(0.025, 0.2, 0.025, MAT.white, sx * 0.97, 0, 1.26); box(0.025, 0.025, 0.34, MAT.white, sx * 0.97, 0.2, 1.1); }
      const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.3 }));
      ball.castShadow = true; g.add(ball);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.22, 40, 1, true), new THREE.MeshStandardMaterial({ map: T.armband, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: T.armband, emissiveIntensity: 0.4, roughness: 0.6 }));
      band.position.set(0, 0.62, 1.1); band.castShadow = true; g.add(band);
      const spot = K.pool(0xf4c430, 1.2, 0.28); spot.position.set(0, 0.02, 1.1); g.add(spot);
      hit(2.1, 0.9, 1.4, 0, 0, 1.1);
      let kick = -9, scored = false, spin = 0.6;
      click = (t) => { spin = 10; fx.emit({ at: world(band), count: 40, colors: ['#f4c430', '#fff3c4'], speed: 1.3, life: 1, size: 0.08, gravity: -1.2 }); if (t - kick > 1.4) { kick = t; scored = false; K.sound('kick'); } };
      update = (t, dt) => {
        const k = t - kick;
        if (k >= 0 && k < 1.4) {
          const u = Math.min(1, k / 0.7);
          ball.position.set(lerp(0.15, 0.93, u), 0.1 + Math.sin(u * Math.PI) * 0.36, 1.1 + Math.sin(u * Math.PI) * 0.04); ball.rotation.x += dt * 14;
          if (u >= 1 && !scored) { scored = true; fx.emit({ at: world(ball), count: 40, colors: ['#ffffff', '#3dff7a'], speed: 1.6, life: 0.9, size: 0.09, gravity: -2 }); }
        } else { ball.position.set(0.15, 0.1, 1.1); ball.rotation.set(t * 0.6, t * 0.9, 0); }
        band.rotation.y += dt * spin; spin = lerp(spin, 0.6, 1 - Math.exp(-dt * 1.3)); band.position.y = 0.62 + Math.sin(t * 1.6) * 0.04;
      };
      break;
    }
    case 'bakery': {
      const stone = new THREE.MeshStandardMaterial({ color: 0x7a6656, roughness: 0.85 });
      box(1.4, 0.85, 0.9, stone, 0, 0, 1.25);
      box(1.5, 0.08, 1.0, MAT.deep, 0, 0.85, 1.25);
      const chimney = box(0.16, 0.4, 0.16, MAT.deep, 0.45, 0.9, 1.45);
      const glow = new THREE.MeshBasicMaterial({ map: T.shopWindow, color: new THREE.Color(1.1, 1.1, 1.1) });
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.32), glow); win.position.set(-0.17, 0.3, 0.795); win.rotation.y = Math.PI; g.add(win);
      const door = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.5), new THREE.MeshStandardMaterial({ color: 0x1f3a33, roughness: 0.6 })); door.position.set(0.47, 0.25, 0.795); door.rotation.y = Math.PI; g.add(door);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.16), MAT.warm); pane.position.set(0.47, 0.36, 0.793); pane.rotation.y = Math.PI; g.add(pane);
      // the shop's own sign above the awning
      const fasc = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.25), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf6f1e8).multiplyScalar(0.68) })); fasc.position.set(0, 0.72, 0.797); fasc.rotation.y = Math.PI; g.add(fasc);
      const signM = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.227), new THREE.MeshBasicMaterial({ map: logoTex('banette'), color: new THREE.Color(0.68, 0.68, 0.68) })); signM.position.set(0, 0.72, 0.795); signM.rotation.y = Math.PI; g.add(signM);
      // Coles next door: a lit supermarket front under the red band
      const CX = -1.62, red = new THREE.Color(224 / 255, 26 / 255, 34 / 255).convertSRGBToLinear();
      box(1.3, 0.64, 0.9, new THREE.MeshStandardMaterial({ color: 0xd7dce3, roughness: 0.75 }), CX, 0, 1.25);
      box(1.36, 0.05, 0.96, MAT.deep, CX, 0.64, 1.25);
      const shelves = new THREE.MeshBasicMaterial({ map: T.aisles, color: new THREE.Color(0.95, 0.95, 0.95) });
      const front = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.34), shelves); front.position.set(CX, 0.2, 0.797); front.rotation.y = Math.PI; g.add(front);
      const bandM = new THREE.MeshBasicMaterial({ color: red.clone().multiplyScalar(0.9) });
      const band = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.2), bandM); band.position.set(CX, 0.5, 0.798); band.rotation.y = Math.PI; g.add(band);
      const coles = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.185), new THREE.MeshBasicMaterial({ map: logoTex('coles'), color: new THREE.Color(0.9, 0.9, 0.9) })); coles.position.set(CX, 0.5, 0.796); coles.rotation.y = Math.PI; g.add(coles);
      const cool = K.pool(0xd6e6ff, 1.7, 0.2); cool.position.set(CX, 0.014, 0.45); g.add(cool);
      hit(1.4, 0.8, 1.0, CX, 0, 1.25);
      const aw = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 0.3), new THREE.MeshStandardMaterial({ map: T.awning, roughness: 0.7, emissive: 0xffffff, emissiveMap: T.awning, emissiveIntensity: 0.2 }));
      aw.position.set(0, 0.56, 0.68); aw.rotation.x = 0.42; aw.castShadow = true; g.add(aw);
      const spill = K.pool(0xffb766, 1.8, 0.2); spill.position.set(0, 0.014, 0.45); g.add(spill);
      hit(1.5, 1.4, 1.0, 0, 0, 1.25);
      let puff = -9, ambient = 0;
      const top = () => world(chimney).add(V.set(0, 0.22, 0));
      click = (t) => { puff = t; fx.emit({ at: top(), count: 30, colors: ['#e8eef8', '#c9d2e3'], speed: 0.5, dir: [0, 1, 0], spread: 0.35, life: 2.2, size: 0.18, gravity: 0.25, grow: 2.5, bright: 0.7, drag: 0.85 }); K.sound('beep'); }; // the beep doubles as a checkout scanner next door
      update = (t, dt) => {
        ambient -= dt;
        if (ambient < 0) { ambient = 1.2; fx.emit({ at: top(), count: 2, colors: ['#c9d2e3'], speed: 0.3, dir: [0, 1, 0], spread: 0.25, life: 2, size: 0.12, gravity: 0.2, grow: 2, bright: 0.45, drag: 0.85 }); }
        glow.color.setScalar(1.1 + 1.3 * Math.exp(-(t - puff) * 2.5));
        shelves.color.setScalar(0.95 + 0.5 * Math.exp(-(t - puff) * 3));
      };
      for (const c of g.children) c.position.x += 0.8; // centre the pair of shops on the stop
      break;
    }
    case 'finish': {
      // The road runs toward the camera; the runner comes through the arch and breaks the tape.
      const ZL = 1.0;
      const road = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 3.0), MAT.deep); road.rotation.x = -Math.PI / 2; road.position.set(0, 0.012, 1.45); g.add(road);
      for (let k = 0; k < 9; k++) box(0.016, 0.004, 0.12, MAT.white, 0, 0.012, 0.15 + k * 0.33);
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.05), new THREE.MeshBasicMaterial({ color: 0xffffff })); line.rotation.x = -Math.PI / 2; line.position.set(0, 0.016, ZL); g.add(line);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.08, 12, 48, Math.PI), MAT.orange); arch.position.set(0, 0, ZL); arch.castShadow = true; g.add(arch);
      box(1.26, 0.2, 0.05, new THREE.MeshBasicMaterial({ color: 0x0e2a5c }), 0, 0.76, ZL);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.2), new THREE.MeshBasicMaterial({ map: T.marathon, color: new THREE.Color(0.95, 0.95, 0.95), toneMapped: false })); face.position.set(0, 0.86, ZL - 0.027); face.rotation.y = Math.PI; g.add(face);
      const back = face.clone(); back.position.z = ZL + 0.027; back.rotation.y = 0; g.add(back);
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.07), new THREE.MeshBasicMaterial({ map: T.finishStrip })); strip.position.set(0, 0.69, ZL - 0.03); strip.rotation.y = Math.PI; g.add(strip);
      const tapeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.18, 0.24).multiplyScalar(1.3), side: THREE.DoubleSide });
      const halves = [-1, 1].map(sx => { const pv = new THREE.Group(); pv.position.set(sx * 0.33, 0.17, ZL); const tm = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.022), tapeMat); tm.position.x = -sx * 0.165; pv.add(tm); g.add(pv); return { pv, sx }; });
      for (const sx of [-1, 1]) box(0.02, 0.2, 0.02, MAT.white, sx * 0.34, 0, ZL);
      const lead = buildPerson({ skin: 0xd6a57f, hair: 0x2b1d14, top: 0xee352e, bottom: 0x14161c, shoe: 0xf2f2f2, scale: 0.62 }); g.add(lead);
      const pack = [0x3d6dcc, 0xfccc0a, 0x00a651].map((c, i) => { const r = buildPerson({ skin: [0xe8c3a0, 0x9b6b4b, 0xc49a6c][i], hair: 0x1b140f, top: c, bottom: 0x1f232c, shoe: 0xeeeeee, scale: 0.58 }); g.add(r); return r; });
      const runPose = (p, ph) => { const U = p.userData, a = Math.sin(ph); U.legs[0].rotation.x = a * 0.7; U.legs[1].rotation.x = -a * 0.7; U.knees[0].rotation.x = Math.max(0, -a) * 1.1 + 0.2; U.knees[1].rotation.x = Math.max(0, a) * 1.1 + 0.2; U.arms[0].rotation.x = -a * 0.8; U.arms[1].rotation.x = a * 0.8; U.elbows.forEach(e => { e.rotation.x = -1.3; }); U.torso.rotation.x = 0.12; };
      hit(1.6, 1.2, 2.6, 0, 0, 1.4);
      let t0 = -3, burst = 0, done = false;
      const sky = (dx, dy, dz) => g.localToWorld(new THREE.Vector3(dx, dy, dz)); // above and behind the arch, clear of the banner
      const fire = (at) => { const c = [['#ff6319', '#ffd27a'], ['#ffffff', '#9fd0ff'], ['#ff4fa3', '#ffd0e6']][burst++ % 3]; fx.emit({ at, count: 70, colors: c, speed: 2, dir: [0, 0, 0], spread: 1.2, cone: 1, life: 1.3, size: 0.075, gravity: -1.1, drag: 0.86, bright: 2 }); K.sound('pop'); };
      const show = (t) => { for (let k = 0; k < 3; k++) later(t + k * 0.3, () => fire(sky([-0.7, 0.7, 0][k], 1.2 + k * 0.12, ZL + 0.45))); };
      click = (t) => { t0 = t - 1.3; done = false; };
      update = (t, dt) => {
        runQueue(t);
        const k = (t - t0) % 7.5, ph = t * 11;
        const z = lerp(2.8, 0.35, clamp(k / 2.4, 0, 1));
        lead.position.set(0, 0, z); lead.rotation.y = Math.PI; runPose(lead, ph);
        const b = clamp((ZL - z) / 0.25, 0, 1);
        halves.forEach(({ pv, sx }) => { pv.rotation.y = sx * -b * 1.25; pv.rotation.x = b * 0.3; });
        if (b > 0 && !done) { done = true; show(t); }
        if (b === 0) done = false;
        pack.forEach((r, i) => { const u = ((t * 0.08 + i * 0.29) % 1); r.position.set((i - 1) * 0.15, 0, lerp(2.9, 0.2, u)); r.rotation.y = Math.PI; runPose(r, ph * 0.9 + i * 2); r.visible = u > 0.03 && u < 0.97 && Math.abs(r.position.z - z) > 0.2; });
      };
      break;
    }
    case 'nyc': {
      const glassy = (w, h, d, seed, x, z) => lit(w, h, d, seed, false, x, z);
      // kept low, so the tops stay in frame from the train
      // Empire State: setbacks, then the mast; the top tiers lit for France
      const ex = -0.12, ez = 1.45;
      glassy(0.52, 0.55, 0.44, 301, ex, ez); glassy(0.38, 0.95, 0.32, 302, ex, ez); glassy(0.26, 1.22, 0.22, 303, ex, ez);
      const tier = (h, w, y, c) => { const m2 = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.4) })); m2.position.set(ex, y + h / 2, ez); g.add(m2); };
      tier(0.1, 0.17, 1.22, 0x2c5cff); tier(0.1, 0.14, 1.32, 0xffffff); tier(0.1, 0.11, 1.42, 0xff3b3b);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, 0.34, 8), MAT.steel); mast.position.set(ex, 1.69, ez); g.add(mast);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), MAT.red); tip.position.set(ex, 1.88, ez); g.add(tip);
      // Chrysler: a tower with a stepped steel crown and a needle
      glassy(0.28, 1.0, 0.28, 304, 0.45, 1.85);
      const steel = new THREE.MeshStandardMaterial({ color: 0xd7dde6, metalness: 0.9, roughness: 0.25, envMap: K.env, emissive: 0x8aa0c0, emissiveIntensity: 0.25 });
      for (let i = 0; i < 4; i++) { const r = 0.14 - i * 0.03, c = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.75, r, 0.11, 8, 1), steel); c.position.set(0.45, 1.055 + i * 0.1, 1.85); c.rotation.y = Math.PI / 8; g.add(c); }
      const needle = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.28, 6), steel); needle.position.set(0.45, 1.58, 1.85); g.add(needle);
      // One World Trade: a square tower that tapers and turns
      const wtc = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 1.6, 4, 1), new THREE.MeshStandardMaterial({ color: 0x2a3550, metalness: 0.6, roughness: 0.2, envMap: K.env, envMapIntensity: 0.7, emissive: 0xffffff, emissiveMap: T.windows(305, true, 4, 20), emissiveIntensity: 0.9 }));
      wtc.position.set(0.98, 0.8, 2.2); wtc.rotation.y = Math.PI / 4; g.add(wtc);
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.36, 6), MAT.steel); ant.position.set(0.98, 1.78, 2.2); g.add(ant);
      for (const [x, z, w, h, sd] of [[-0.62, 2.05, 0.34, 0.8, 306], [-0.55, 1.25, 0.3, 0.55, 307], [0.15, 2.25, 0.3, 0.7, 308], [0.75, 1.15, 0.3, 0.5, 309]]) glassy(w, h, w, sd, x, z);
      // the Statue of Liberty on her island, torch lit
      const lib = new THREE.Group(); lib.position.set(-1.12, 0, 0.95); g.add(lib);
      const isl = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.04, 12), new THREE.MeshStandardMaterial({ color: 0x2c3a3a, roughness: 0.9 })); isl.position.y = 0.02; lib.add(isl);
      const stone = new THREE.MeshStandardMaterial({ color: 0xa79f8c, roughness: 0.8, emissive: 0x5a5444, emissiveIntensity: 0.6 });
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.2, 0.17), stone); ped.position.y = 0.14; lib.add(ped);
      const ped2 = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.05, 0.13), stone); ped2.position.y = 0.265; lib.add(ped2);
      const copper = new THREE.MeshStandardMaterial({ color: 0x79c2ab, roughness: 0.55, emissive: 0x3c8f78, emissiveIntensity: 0.65, flatShading: true });
      const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.07, 0.26, 8), copper); robe.position.y = 0.42; lib.add(robe);
      const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.03, 0), copper); head.position.y = 0.585; lib.add(head);
      for (let k = 0; k < 5; k++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.045, 4), copper); const a = (k - 2) * 0.42; sp.position.set(Math.sin(a) * 0.03, 0.605, -Math.cos(a) * 0.03); sp.rotation.set(-Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9); lib.add(sp); }
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.2, 6), copper); arm.position.set(0.045, 0.62, 0); arm.rotation.z = -0.22; lib.add(arm);
      const tab = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.06, 0.04), copper); tab.position.set(-0.045, 0.47, -0.02); tab.rotation.z = 0.3; lib.add(tab);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.05, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.75, 0.3).multiplyScalar(2.4) })); flame.position.set(0.068, 0.745, 0); lib.add(flame);
      const fglow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb34d, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); fglow.scale.setScalar(0.22); fglow.position.set(0.068, 0.75, 0); lib.add(fglow);
      const libPool = K.pool(0x8fe3cc, 1.1, 0.3); libPool.position.y = 0.045; lib.add(libPool);
      // a street of yellow cabs
      const street = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.32), MAT.deep); street.rotation.x = -Math.PI / 2; street.position.set(0.3, 0.012, 0.6); g.add(street);
      const cabM = new THREE.MeshStandardMaterial({ color: 0xf2c200, roughness: 0.5, emissive: 0x332600 });
      const cabs = [0, 1, 2].map(i => { const c = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.09), cabM); b.position.y = 0.05; c.add(b); const top = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.08), cabM); top.position.y = 0.1; c.add(top); const hl = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.02, 0.07), MAT.lamp); hl.position.set(0.1, 0.05, 0); c.add(hl); g.add(c); return c; });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.4, 8), MAT.steel); pole.position.set(1.4, 0.7, 1.0); g.add(pole);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.29, 8, 1), new THREE.MeshStandardMaterial({ map: T.flag, side: THREE.DoubleSide, roughness: 0.7, emissive: 0xffffff, emissiveMap: T.flag, emissiveIntensity: 0.35 }));
      flag.position.set(1.4 + 0.23, 1.25, 1.0); g.add(flag);
      const fp = flag.geometry.attributes.position, fx0 = Float32Array.from(fp.array);
      hit(2.6, 2.0, 1.6, 0, 0, 1.6); hit(0.6, 1.5, 0.4, 1.5, 0, 1.0); hit(0.6, 0.8, 0.6, -1.12, 0, 0.95);
      click = (t) => {
        [0, 0.28, 0.56].forEach((d, i) => later(t + d, () => {
          const at = g.localToWorld(V.set((i - 1) * 0.85, 1.45 + i * 0.12, 2.5));
          fx.emit({ at, count: 80, colors: [['#3d6dff', '#9fb6ff'], ['#ffffff', '#e8eef8'], ['#ff4040', '#ff9a8a']][i], speed: 2.2, dir: [0, 0, 0], spread: 1.2, cone: 1, life: 1.4, size: 0.08, gravity: -1.1, drag: 0.86, bright: 2 });
          K.sound('pop');
        }));
      };
      update = (t) => {
        runQueue(t);
        tip.visible = Math.sin(t * 3) > -0.2;
        cabs.forEach((c, i) => { const u = ((t * 0.12 + i * 0.33) % 1); c.position.set(lerp(-0.75, 1.35, u), 0, 0.54 + (i % 2) * 0.12); c.rotation.y = 0; c.visible = u > 0.02 && u < 0.98; });
        for (let i = 0; i < fp.count; i++) { const x = fx0[i * 3]; fp.setZ(i, Math.sin(t * 5 + x * 9) * 0.035 * (x + 0.22)); }
        fp.needsUpdate = true;
      };
      break;
    }
    case 'screen': {
      box(0.5, 0.06, 0.3, MAT.dark, 0, 0, 1.2); box(0.06, 0.55, 0.06, MAT.dark, 0, 0.06, 1.2); box(1.4, 0.82, 0.07, MAT.deep, 0, 0.55, 1.2);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 0.7), new THREE.MeshBasicMaterial({ map: T.screens[0], color: new THREE.Color(1.5, 1.5, 1.5) }));
      scr.position.set(0, 0.96, 1.163); scr.rotation.y = Math.PI; g.add(scr);
      const cam = new THREE.Group();
      for (const a of [0, 2.1, 4.2]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), MAT.steel); leg.position.set(Math.cos(a) * 0.1, 0.24, Math.sin(a) * 0.1); leg.rotation.z = Math.cos(a) * 0.35; leg.rotation.x = -Math.sin(a) * 0.35; cam.add(leg); }
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.16), MAT.deep); body.position.y = 0.55; cam.add(body);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 16), MAT.deep); lens.rotation.z = Math.PI / 2; lens.position.set(0.24, 0.57, 0); cam.add(lens);
      const tally = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), MAT.red); tally.position.set(-0.1, 0.66, 0); cam.add(tally);
      cam.position.set(-1.2, 0, 0.9); cam.rotation.y = 0.5; g.add(cam);
      const dish = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2.4), new THREE.MeshStandardMaterial({ color: 0xd9dee6, roughness: 0.4, side: THREE.DoubleSide, metalness: 0.3 }));
      dish.rotation.x = -0.9; dish.position.set(1.15, 0.5, 1.5); g.add(dish);
      box(0.05, 0.45, 0.05, MAT.steel, 1.15, 0, 1.5);
      hit(1.5, 1.5, 0.5, 0, 0, 1.2); hit(0.5, 0.8, 0.5, -1.2, 0, 0.9);
      let idx = 0, flash = -9;
      click = (t) => { idx = (idx + 1) % T.screens.length; scr.material.map = T.screens[idx]; flash = t; K.sound('beep'); };
      update = (t) => { const k = Math.exp(-(t - flash) * 6); scr.material.color.setScalar(1.5 + k * 2); tally.visible = Math.sin(t * 2.5) > 0; };
      break;
    }
    case 'board': { // the fourth official on the touchline, holding up the added-time board
      // a strip of mown pitch with the touchline and the technical area
      const pitch = new THREE.Group(); pitch.position.set(0, 0, 0.75); g.add(pitch);
      for (let k = 0; k < 6; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 1.5), new THREE.MeshStandardMaterial({ color: k % 2 ? 0x2f7d3a : 0x38903f, roughness: 0.9 })); s.position.set(-1.05 + k * 0.42, 0.01, 0); s.receiveShadow = true; pitch.add(s); }
      const lineM = new THREE.MeshStandardMaterial({ color: 0xf2f4f0, roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0.15 });
      const line = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.004, d), lineM); m.position.set(x, 0.022, z); pitch.add(m); };
      line(2.52, 0.03, 0, -0.35);                                    // touchline
      line(0.03, 0.4, -0.45, -0.57); line(0.03, 0.4, 0.45, -0.57); line(0.93, 0.03, 0, -0.77); // technical area
      // LED hoarding along the far side, with a light running along it
      const ledTex = T.ledRun(); const hoard = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.16, 0.05), [MAT.dark, MAT.dark, MAT.dark, MAT.dark, MAT.dark, new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false })]);
      hoard.position.set(0, 0.1, 1.45); g.add(hoard); // its lit face (-z) looks at the train
      // the fourth official: black kit, facing the train, both arms up
      const ref = buildPerson({ top: 0x15181f, trim: 0x2a7fff, bottom: 0x15181f, shorts: true, collar: true, longSleeves: true, skin: 0xc99b78, hair: 0x1c1410, shadow: true, scale: 1.5 });
      ref.position.set(0, 0.02, 0.55); ref.rotation.y = Math.PI; g.add(ref);
      const U = ref.userData; U.arms.forEach((a, i) => a.rotation.set(-2.75, 0, i ? -0.32 : 0.32)); U.elbows.forEach(e => e.rotation.set(-0.35, 0, 0));
      // the board, held above his head: dark frame, handles, display on both faces
      const board = new THREE.Group(); board.position.set(0, 1.02, 0.6); board.scale.setScalar(1.25); g.add(board);
      board.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.05), MAT.deep));
      for (const sx of [-1, 1]) { const hnd = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.03), MAT.dark); hnd.position.set(sx * 0.18, -0.2, 0); board.add(hnd); }
      const maps = {}, mapFor = (n) => maps[n] || (maps[n] = T.board(n));
      const face = new THREE.MeshBasicMaterial({ map: mapFor(4), color: new THREE.Color(1, 1, 1), toneMapped: false });
      for (const side of [1, -1]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.25), face); s.position.z = side * 0.026; if (side < 0) s.rotation.y = Math.PI; board.add(s); }
      const glow = new THREE.PointLight(0x3dff7a, 0.6, 1.6, 2); glow.position.set(0, 0, -0.25); board.add(glow);
      hit(1.0, 1.45, 0.6, 0, 0, 0.6);
      let n = 4, flash = -9;
      click = (t) => { n = n % 9 + 1; face.map = mapFor(n); flash = t; K.sound('beep'); };
      update = (t) => {
        const f = Math.exp(-(t - flash) * 5), lift = 0.02 * Math.sin(t * 1.6) + 0.06 * f; // a small lift each time the number changes
        board.position.y = 1.02 + lift; U.arms.forEach((a, i) => { a.rotation.x = -2.75 - lift * 1.5; });
        face.color.setScalar(1 + 1.6 * f); glow.intensity = 0.6 + 2 * f;
        ref.rotation.y = Math.PI + 0.12 * Math.sin(t * 0.5); board.rotation.y = 0.12 * Math.sin(t * 0.5);
        ledTex.offset.x = (t * 0.25) % 1;
      };
      break;
    }
    case 'stadium': {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.65), new THREE.MeshStandardMaterial({ map: T.pitch, emissive: 0xffffff, emissiveMap: T.pitch, emissiveIntensity: 0.15, roughness: 0.85 }));
      p.rotation.x = -Math.PI / 2; p.position.set(0, 0.02, 1.75); p.receiveShadow = true; g.add(p);
      const seats = new THREE.MeshStandardMaterial({ color: 0x3b8fc9, roughness: 0.7, emissive: 0x0d3550, emissiveIntensity: 0.6 });
      for (let i = 0; i < 3; i++) box(2.9, 0.14 + i * 0.14, 0.26, seats, 0, 0, 2.72 + i * 0.26);
      const roof = box(3.1, 0.035, 1.0, new THREE.MeshStandardMaterial({ color: 0xe8edf3, roughness: 0.5 }), 0, 0.78, 2.95); roof.rotation.x = -0.08;
      for (const x of [-1.4, 0, 1.4]) box(0.04, 0.8, 0.04, MAT.steel, x, 0, 3.4);
      const fascia = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.3), new THREE.MeshBasicMaterial({ map: T.fascia, color: new THREE.Color(0.95, 0.95, 0.95), toneMapped: false })); fascia.position.set(0, 0.72, 2.44); fascia.rotation.y = Math.PI; g.add(fascia);
      // the club crest at each end of the stand
      for (const sx of [-1, 1]) { const crest = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.413), new THREE.MeshBasicMaterial({ map: logoTex('bcfc-crest'), transparent: true, color: new THREE.Color(0.92, 0.92, 0.92) })); crest.position.set(sx * 1.0, 0.72, 2.43); crest.rotation.y = Math.PI; g.add(crest); }
      box(0.04, 0.55, 0.04, MAT.steel, -1.55, 0, 0.75); box(0.04, 0.55, 0.04, MAT.steel, -1.15, 0, 0.75);
      box(0.5, 0.2, 0.05, MAT.deep, -1.35, 0.55, 0.75);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.17), new THREE.MeshBasicMaterial({ map: T.scoreboard, color: new THREE.Color(0.95, 0.95, 0.95), toneMapped: false })); board.position.set(-1.35, 0.65, 0.72); board.rotation.y = Math.PI; g.add(board);
      box(0.3, 0.3, 1.7, MAT.dark, -1.6, 0, 1.75); box(0.3, 0.3, 1.7, MAT.dark, 1.6, 0, 1.75);
      const crowd = [];
      const cg = new THREE.BufferGeometry(), cp = [], cc = [], col = new THREE.Color();
      for (let i = 0; i < 3; i++) for (let k = 0; k < 26; k++) {
        const x = -1.35 + k * 0.108 + (Math.random() - 0.5) * 0.03, y = 0.2 + i * 0.14 + 0.03, z = 2.72 + i * 0.26;
        cp.push(x, y, z); crowd.push(new THREE.Vector3(x, y, z));
        col.set([0x7cc8f2, 0xffffff, 0x5fb8ea, 0x0a1a3a][(i * 7 + k) % 4]).multiplyScalar(0.9); cc.push(col.r, col.g, col.b);
      }
      cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
      g.add(new THREE.Points(cg, new THREE.PointsMaterial({ size: 0.06, vertexColors: true })));
      const heads = [];
      for (const [x, z] of [[-1.45, 0.82], [1.45, 0.82], [-1.45, 2.7], [1.45, 2.7]]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.04, 2.1, 8), MAT.steel); pole.position.set(x, 1.05, z); pole.castShadow = true; g.add(pole);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.06), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        head.position.set(x * 0.94, 2.15, z + (z < 1.7 ? 0.05 : -0.05)); head.lookAt(0, -2, 1.75); g.add(head); heads.push(head);
      }
      const flood = K.pool(0xfff1d6, 4.2, 0.4); flood.scale.set(4.6, 3.4, 1); flood.position.set(0, 0.024, 1.75); g.add(flood);
      const lamp = new THREE.PointLight(0xfff0d8, 6, 7, 1.4); lamp.position.set(0, 2.4, 1.75); g.add(lamp);
      hit(3.3, 2.4, 2.6, 0, 0, 1.9);
      let lights = 1, target = 1;
      click = (t) => {
        target = target > 0.5 ? 0 : 1; K.sound('beep');
        for (let k = 0; k < 14; k++) later(t + k * 0.07, () => { const c = crowd[Math.floor(Math.random() * crowd.length)]; fx.emit({ at: g.localToWorld(c.clone()), count: 1, colors: ['#ffffff'], speed: 0.01, life: 0.18, size: 0.3, gravity: 0, bright: 3 }); });
      };
      update = (t, dt, at, show) => {
        runQueue(t);
        lights = lerp(lights, target, 1 - Math.exp(-dt * 6));
        const on = lights * Math.max(0.55, at, show) + (1 - lights) * 0.04;
        for (const h of heads) h.material.color.setRGB(1, 0.97, 0.88).multiplyScalar(0.25 + 1.5 * on);
        flood.material.opacity = 0.06 + 0.32 * on; lamp.intensity = 0.5 + 6 * on;
      };
      break;
    }
    case 'camera': {
      const cam = new THREE.Group();
      for (const a of [0, 2.1, 4.2]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.66, 6), MAT.steel); leg.position.set(Math.cos(a) * 0.14, 0.31, Math.sin(a) * 0.14); leg.rotation.z = Math.cos(a) * 0.38; leg.rotation.x = -Math.sin(a) * 0.38; cam.add(leg); }
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.2), MAT.deep); body.position.y = 0.74; cam.add(body);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.22, 20), MAT.deep); lens.rotation.z = Math.PI / 2; lens.position.set(-0.27, 0.74, 0); cam.add(lens);
      const glass = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.55, 1).multiplyScalar(1.6) })); glass.position.set(-0.385, 0.74, 0); glass.rotation.y = -Math.PI / 2; cam.add(glass);
      const rec = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), MAT.red); rec.position.set(0.12, 0.88, -0.06); cam.add(rec);
      const flashLight = new THREE.PointLight(0xffffff, 0, 6, 1.5); flashLight.position.set(-0.45, 0.78, 0); cam.add(flashLight);
      cam.position.set(0.7, 0, 0.95); cam.rotation.y = -0.35; g.add(cam);
      const GX = -0.62; lit(0.72, 1.9, 0.72, 907, true, GX, 1.45);
      // a lit sign on the roof, facing the line
      box(1.08, 0.2, 0.035, MAT.deep, GX, 1.94, 1.45 - 0.2);
      for (const sx of [-0.4, 0.4]) box(0.03, 0.06, 0.03, MAT.steel, GX + sx, 1.9, 1.45 - 0.2);
      const gb = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.162), new THREE.MeshBasicMaterial({ map: T.gb, transparent: true, color: new THREE.Color(0.92, 0.92, 0.92), toneMapped: false, depthWrite: false })); gb.position.set(GX, 2.04, 1.45 - 0.2 - 0.02); gb.rotation.y = Math.PI; g.add(gb);
      lit(0.34, 2.9, 0.34, 911, false, 0.95, 2.1); box(0.34, 0.22, 0.17, MAT.deep, 0.95, 2.9, 2.18);
      lit(0.38, 2.45, 0.38, 913, true, 0.3, 2.25);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.42), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.6, 1).multiplyScalar(1.6) })); crown.position.set(0.3, 2.5, 2.25); g.add(crown);
      lit(0.32, 3.2, 0.46, 917, false, -0.2, 2.65);
      lit(0.5, 1.2, 0.5, 919, true, -1.3, 2.1);
      hit(0.7, 1.0, 0.7, 0.7, 0, 0.95); hit(0.8, 2.0, 0.8, GX, 0, 1.45);
      let flash = -9;
      click = (t) => { flash = t; K.sound('shutter'); fx.emit({ at: world(glass), count: 1, colors: ['#ffffff'], speed: 0.01, life: 0.22, size: 2.2, gravity: 0, bright: 2.5 }); };
      update = (t) => { rec.visible = Math.sin(t * 5) > 0; flashLight.intensity = 30 * Math.exp(-(t - flash) * 14); };
      break;
    }
    case 'plan-pitch': {
      const gm = ownGhost();
      ghost(new THREE.BoxGeometry(2.4, 0.03, 1.5), gm, 0, 0.015, 1.5);
      for (const [x, z] of [[-1.25, 0.7], [1.25, 0.7], [-1.25, 2.3], [1.25, 2.3]]) { ghost(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 6), gm, x, 0.9, z); ghost(new THREE.BoxGeometry(0.3, 0.16, 0.06), gm, x, 1.84, z); }
      const scan = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.015, 1.8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.9, 1).multiplyScalar(1.6), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      scan.position.set(0, 0, 1.5); g.add(scan);
      hit(2.6, 2.0, 1.9, 0, 0, 1.5);
      let s0 = -9;
      click = (t) => { s0 = t; K.sound('beep'); };
      update = (t, dt, at) => { const k = (t - s0) / 1.4; scan.material.opacity = k >= 0 && k < 1 ? 0.6 * Math.sin(k * Math.PI) : 0; scan.position.y = clamp(k, 0, 1) * 2.0; gm.line.opacity = 0.5 + 0.4 * at + (k >= 0 && k < 1 ? 0.4 : 0); };
      break;
    }
    case 'books': {
      const gm = ownGhost();
      ghost(new THREE.BoxGeometry(0.8, 0.14, 0.56), gm, 0, 0.07, 1.2); ghost(new THREE.BoxGeometry(0.74, 0.14, 0.5), gm, 0.04, 0.21, 1.2); ghost(new THREE.BoxGeometry(0.78, 0.14, 0.54), gm, -0.03, 0.35, 1.2);
      const cap = new THREE.Group();
      const board = ghost(new THREE.BoxGeometry(0.62, 0.035, 0.62), gm); board.rotation.y = Math.PI / 4; cap.add(board);
      const crown = ghost(new THREE.CylinderGeometry(0.17, 0.2, 0.16, 16), gm, 0, -0.1, 0); cap.add(crown);
      cap.position.set(0, 0.62, 1.2); g.add(cap);
      hit(0.9, 0.9, 0.7, 0, 0, 1.2);
      let toss = -9;
      click = (t) => { if (t - toss > 1.5) { toss = t; K.sound('beep'); } };
      update = (t, dt, at) => {
        const k = (t - toss) / 1.5;
        if (k >= 0 && k < 1) { cap.position.y = 0.62 + Math.sin(k * Math.PI) * 1.7; cap.rotation.y = k * Math.PI * 4; cap.rotation.x = Math.sin(k * Math.PI * 2) * 0.4; }
        else { cap.position.y = 0.62; cap.rotation.set(0, 0, 0); }
        gm.line.opacity = 0.5 + 0.45 * at;
      };
      break;
    }
    case 'plane': {
      const gm = ownGhost();
      const pl = new THREE.Group();
      const part = (geo, x = 0, y = 0, z = 0) => { const o = new THREE.Group(); o.add(new THREE.Mesh(geo, gm.fill), new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), gm.line)); o.position.set(x, y, z); pl.add(o); };
      part(new THREE.CylinderGeometry(0.09, 0.07, 1.3, 12).rotateZ(Math.PI / 2)); part(new THREE.ConeGeometry(0.09, 0.22, 12).rotateZ(-Math.PI / 2), 0.76);
      part(new THREE.BoxGeometry(0.34, 0.025, 1.4), 0.05); part(new THREE.BoxGeometry(0.18, 0.02, 0.5), -0.55, 0.02); part(new THREE.BoxGeometry(0.2, 0.28, 0.02), -0.56, 0.14);
      g.add(pl);
      const globe = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(0.42, 14, 9)), gm.line);
      globe.position.set(1.15, 0.62, 1.6); g.add(globe);
      hit(1.6, 1.2, 1.5, 0, 0.4, 1.2); hit(0.9, 0.9, 0.9, 1.15, 0.18, 1.6);
      let fly = -9;
      click = (t) => { if (t - fly > 3.2) { fly = t; K.sound('beep'); } };
      update = (t, dt, at) => {
        globe.rotation.y = t * 0.4;
        const k = (t - fly) / 3.2;
        if (k >= 0 && k < 1) {
          const a = k * Math.PI * 2;
          pl.position.set(Math.sin(a) * 1.7, 1.0 + Math.sin(a / 2) * 1.1, 1.2 + (1 - Math.cos(a)) * 0.7);
          pl.rotation.set(0, -a, Math.sin(a / 2) * 0.35 + 0.15);
        } else { pl.position.set(0, 1.0 + 0.07 * Math.sin(t * 1.3), 1.2); pl.rotation.set(0, 0, 0.22); }
        gm.line.opacity = 0.5 + 0.45 * at;
      };
      break;
    }
    case 'trophy': {
      const gm = ownGhost();
      const cup = new THREE.Group();
      const prof = [[0, 0], [0.34, 0], [0.34, 0.08], [0.14, 0.14], [0.1, 0.5], [0.1, 0.62], [0.3, 0.72], [0.42, 1.0], [0.44, 1.3], [0.4, 1.32], [0.36, 1.02], [0.24, 0.78], [0, 0.74]];
      const geo = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 24);
      cup.add(new THREE.Mesh(geo, gm.fill), new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), gm.line));
      for (const sx of [-1, 1]) { const tg = new THREE.TorusGeometry(0.18, 0.025, 6, 16, Math.PI); const h = new THREE.LineSegments(new THREE.EdgesGeometry(tg, 25), gm.line); h.position.set(sx * 0.44, 1.08, 0); h.rotation.z = sx * -Math.PI / 2; cup.add(h); }
      cup.position.set(0, 0, 1.25); g.add(cup);
      hit(1.1, 1.6, 1.1, 0, 0, 1.25);
      let spin = 0.3;
      click = () => { spin = 9; fx.emit({ at: world(cup).add(V.set(0, 1.35, 0)), count: 70, colors: ['#e9c46a', '#fff3c4', '#ffffff'], speed: 1.8, life: 1.4, size: 0.08, gravity: -1.4 }); K.sound('beep'); };
      update = (t, dt, at) => { cup.rotation.y += dt * spin; spin = lerp(spin, 0.3, 1 - Math.exp(-dt * 1.2)); gm.line.opacity = 0.5 + 0.45 * at; };
      break;
    }
  }
  return { group: g, hits, update: (...a) => update(...a), click: (...a) => click(...a) };
}

// ---------- the departure platform ----------
// Local frame: x runs along the track, +z points from the track toward the viewer, origin on the centre line at the station.
export function buildPlatform(K) {
  const g = new THREE.Group();
  const concrete = new THREE.MeshStandardMaterial({ color: 0x343c50, roughness: 0.9 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.27, 2.3), concrete); slab.position.set(-5.4, 0.135, 0.6 + 1.15); slab.receiveShadow = true; slab.castShadow = true; g.add(slab);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.012, 0.09), new THREE.MeshStandardMaterial({ color: 0xfccc0a, emissive: 0xfccc0a, emissiveIntensity: 0.55 })); edge.position.set(-5.4, 0.276, 0.66); g.add(edge);
  const lamps = [];
  for (const x of [-10.4, -6.2]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.6, 8), K.MAT.steel); pole.position.set(x, 0.27 + 0.8, 2.6); pole.castShadow = true; g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.5), K.MAT.steel); arm.position.set(x, 1.85, 2.38); g.add(arm);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.12), K.MAT.lamp); head.position.set(x, 1.82, 2.16); g.add(head); lamps.push(head);
    const spill = K.pool(0xfff1d6, 2.6, 0.3); spill.position.set(x, 0.285, 1.9); g.add(spill);
  }
  const bench = new THREE.Group();
  bench.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.24), K.MAT.wood).translateY(0.2));
  bench.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.03), K.MAT.wood).translateY(0.33).translateZ(0.11));
  for (const x of [-0.38, 0.38]) bench.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.2), K.MAT.steel).translateX(x).translateY(0.1));
  bench.position.set(-7.4, 0.27, 2.45); g.add(bench);
  const light = new THREE.PointLight(0xfff0d8, 4.5, 9, 1.4); light.position.set(-5, 2.2, 1.9); g.add(light);
  const extra = buildStationLife(K, g);
  return { group: g, top: 0.27, update: extra.update };
}

// ---------- what makes the first stop his: three flags, a station sign, three city clocks, a well-travelled suitcase ----------
function flagTex(kind) {
  return canvasTex(256, 168, (c, w, h) => {
    if (kind === 'fr') { ['#0055a4', '#ffffff', '#ef4135'].forEach((col, i) => { c.fillStyle = col; c.fillRect(i * w / 3, 0, w / 3 + 1, h); }); return; }
    if (kind === 'us') {
      for (let i = 0; i < 13; i++) { c.fillStyle = i % 2 ? '#ffffff' : '#b22234'; c.fillRect(0, i * h / 13, w, h / 13 + 1); }
      const cw = w * 0.4, ch = h * 7 / 13; c.fillStyle = '#3c3b6e'; c.fillRect(0, 0, cw, ch);
      c.fillStyle = '#fff';
      for (let r = 0; r < 9; r++) for (let k = 0; k < (r % 2 ? 5 : 6); k++) { c.beginPath(); c.arc(cw / 12 * (r % 2 ? 2 : 1) + k * cw / 6, ch / 10 * (r + 1), 2.6, 0, Math.PI * 2); c.fill(); }
      return;
    }
    // Australia: Union Jack canton, Commonwealth Star, Southern Cross
    c.fillStyle = '#012169'; c.fillRect(0, 0, w, h);
    const uw = w / 2, uh = h / 2;
    c.save(); c.beginPath(); c.rect(0, 0, uw, uh); c.clip();
    c.strokeStyle = '#fff'; c.lineWidth = uh * 0.2; c.beginPath(); c.moveTo(0, 0); c.lineTo(uw, uh); c.moveTo(uw, 0); c.lineTo(0, uh); c.stroke();
    c.strokeStyle = '#c8102e'; c.lineWidth = uh * 0.07; c.beginPath(); c.moveTo(0, 0); c.lineTo(uw, uh); c.moveTo(uw, 0); c.lineTo(0, uh); c.stroke();
    c.fillStyle = '#fff'; c.fillRect(uw / 2 - uh * 0.17, 0, uh * 0.34, uh); c.fillRect(0, uh / 2 - uh * 0.17, uw, uh * 0.34);
    c.fillStyle = '#c8102e'; c.fillRect(uw / 2 - uh * 0.1, 0, uh * 0.2, uh); c.fillRect(0, uh / 2 - uh * 0.1, uw, uh * 0.2);
    c.restore();
    const star = (x, y, r, n = 7) => { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill(); };
    c.fillStyle = '#fff'; star(uw / 2, h * 0.75, h * 0.13);
    star(w * 0.75, h * 0.83, h * 0.07); star(w * 0.62, h * 0.43, h * 0.07); star(w * 0.75, h * 0.17, h * 0.07); star(w * 0.86, h * 0.36, h * 0.07); star(w * 0.81, h * 0.53, h * 0.04, 5);
  });
}
function buildStationLife(K, g) {
  const updaters = [], TOP = 0.27;
  // three flags on poles, waving
  // across the track, above the train, so they fly in the open sky beside the intro card
  const FZ = -1.15, PH = 2.5;
  const flags = [['fr', -5.3], ['au', -5.95], ['us', -6.6]].map(([kind, x]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, PH, 8), K.MAT.steel); pole.position.set(x, PH / 2, FZ); pole.castShadow = true; g.add(pole);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd8b25a, metalness: 0.7, roughness: 0.35 })); cap.position.set(x, PH + 0.01, FZ); g.add(cap);
    const W = 0.6, H = 0.4, geo = new THREE.PlaneGeometry(W, H, 18, 8);
    geo.translate(W / 2, 0, 0); // hinge at the pole; the flag flies away from the track
    const base = geo.attributes.position.array.slice();
    const mat = new THREE.MeshStandardMaterial({ map: flagTex(kind), side: THREE.DoubleSide, roughness: 0.75, emissive: 0xffffff, emissiveMap: flagTex(kind), emissiveIntensity: 0.12 });
    const flag = new THREE.Mesh(geo, mat); flag.castShadow = true;
    flag.position.set(x, PH - 0.22, FZ); flag.rotation.y = Math.PI / 2; // facing the platform
    g.add(flag);
    const ph = x * 3.1;
    updaters.push((t) => {
      const a = geo.attributes.position.array;
      for (let i = 0; i < a.length; i += 3) {
        const u = base[i] / W; // 0 at the pole, 1 at the free end
        a[i + 2] = Math.sin(base[i] * 13 - t * 4.2 + ph) * 0.035 * u + Math.sin(base[i] * 7 + base[i + 1] * 9 - t * 2.6 + ph) * 0.015 * u;
        a[i + 1] = base[i + 1] - 0.02 * u * u;
      }
      geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
    });
    return flag;
  });
  // the station sign: his name, the three lines, platform 1; three clocks underneath
  const totem = new THREE.Group(); totem.position.set(-5.0, TOP, 2.8); totem.rotation.y = Math.PI / 2 - 0.3; g.add(totem); // turned a little toward the opening view
  for (const z of [-0.43, 0.43]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.52, 0.035), K.MAT.steel); post.position.set(z, 0.76, 0); post.castShadow = true; totem.add(post); }
  const signTex = canvasTex(512, 168, (c, w, h) => {
    c.fillStyle = '#123a8c'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff'; c.fillRect(0, 10, w, 4); c.fillRect(0, h - 14, w, 4);
    c.font = '600 46px "Heros","Helvetica Neue",Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Oscar Charmetant', w / 2, 66, w - 40);
    const dots = [['#00933C', 'S'], ['#FF6319', 'B'], ['#0039A6', 'C']];
    c.font = '700 22px "Heros","Helvetica Neue",Arial,sans-serif';
    dots.forEach(([col, l], i) => { const x = w / 2 - 92 + i * 38; c.fillStyle = col; c.beginPath(); c.arc(x, 122, 15, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); c.fillStyle = '#fff'; c.fillText(l, x, 123); });
    c.font = '500 24px "Heros","Helvetica Neue",Arial,sans-serif'; c.textAlign = 'left'; c.fillText('Platform 1', w / 2 + 28, 123);
  });
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.35, roughness: 0.4, metalness: 0.1 });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.335, 0.03), [K.MAT.steel, K.MAT.steel, K.MAT.steel, K.MAT.steel, signMat, signMat]);
  sign.position.set(0, 1.38, 0); totem.add(sign);
  // clocks: Brisbane, Paris, New York, on the real time in each city
  const cities = [['Brisbane', 'Australia/Brisbane'], ['Paris', 'Europe/Paris'], ['New York', 'America/New_York']];
  const hands = [];
  cities.forEach(([name, tz], i) => {
    const cx = (i - 1) * 0.34;
    const face = canvasTex(160, 196, (c, w) => {
      c.fillStyle = '#0d1424'; c.fillRect(0, 0, w, 196);
      c.fillStyle = '#f5f2ea'; c.beginPath(); c.arc(80, 80, 72, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#151a26'; c.lineWidth = 6; c.stroke();
      for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; c.lineWidth = k % 3 ? 3 : 6; c.beginPath(); c.moveTo(80 + Math.sin(a) * 58, 80 - Math.cos(a) * 58); c.lineTo(80 + Math.sin(a) * 66, 80 - Math.cos(a) * 66); c.stroke(); }
      c.fillStyle = '#fff'; c.font = '600 24px "Heros","Helvetica Neue",Arial,sans-serif'; c.textAlign = 'center'; c.fillText(name, 80, 182);
    });
    const fm = new THREE.MeshStandardMaterial({ map: face, emissive: 0xffffff, emissiveMap: face, emissiveIntensity: 0.4, roughness: 0.5 });
    for (const s of [1, -1]) {
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3675), fm); plate.position.set(cx, 0.98, s * 0.018); if (s < 0) plate.rotation.y = Math.PI; totem.add(plate);
      const mk = (len, wid, col) => { const h = new THREE.Mesh(new THREE.BoxGeometry(wid, len, 0.004), new THREE.MeshBasicMaterial({ color: col })); h.geometry.translate(0, len / 2 - 0.01, 0); const pivot = new THREE.Group(); pivot.position.set(cx, 0.98 + 0.3675 / 2 - 0.3 * 80 / 160 * 0.3675 / 0.3 * 0 - 0.0, s * 0.021); pivot.add(h); if (s < 0) pivot.rotation.y = Math.PI; totem.add(pivot); return pivot; };
      // the dial centre sits 80px down a 196px-tall face
      const cyLocal = 0.98 + 0.3675 / 2 - 0.3675 * 80 / 196;
      const hh = mk(0.072, 0.012, 0x151a26), mh = mk(0.105, 0.008, 0x151a26), sh = mk(0.11, 0.003, 0xd8312a);
      for (const pv of [hh, mh, sh]) pv.position.y = cyLocal;
      hands.push({ tz, hh, mh, sh, s });
    }
  });
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.42, 0.034), new THREE.MeshStandardMaterial({ color: 0x0d1424, roughness: 0.6 })); box.position.set(0, 0.98, 0); totem.add(box);
  const fmt = (tz) => { try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: 'numeric', minute: 'numeric', second: 'numeric', hour12: false }); } catch (e) { return null; } };
  const fmts = new Map(cities.map(([, tz]) => [tz, fmt(tz)]));
  let lastSec = -1;
  updaters.push(() => {
    const now = new Date(), sec = now.getSeconds(); if (sec === lastSec) return; lastSec = sec;
    for (const h of hands) {
      const f = fmts.get(h.tz); let H = now.getHours(), M = now.getMinutes(), S = sec;
      if (f) { const parts = Object.fromEntries(f.formatToParts(now).map(p2 => [p2.type, p2.value])); H = +parts.hour % 24; M = +parts.minute; S = +parts.second; }
      const dir = h.s; // the back faces are mirrored
      h.hh.rotation.z = -dir * ((H % 12) + M / 60) * Math.PI / 6; h.mh.rotation.z = -dir * (M + S / 60) * Math.PI / 30; h.sh.rotation.z = -dir * S * Math.PI / 30;
    }
  });
  // a well-travelled suitcase by the bench, covered in stickers
  const stick = canvasTex(256, 192, (c, w, h) => {
    c.fillStyle = '#7a2a2a'; c.fillRect(0, 0, w, h);
    const s = [['#0055a4', '#fff', '#ef4135'], ['#012169', '#c8102e', '#fff'], ['#b22234', '#fff', '#3c3b6e'], ['#00933C', '#fccc0a', '#fff'], ['#ff6319', '#fff', '#0039a6']];
    const r = (k) => (Math.sin(k * 91.7) * 43758.5) % 1;
    for (let k = 0; k < 9; k++) {
      const [a, b2, c3] = s[k % s.length], x = 18 + (k % 3) * 80 + Math.abs(r(k)) * 14, y = 16 + Math.floor(k / 3) * 60 + Math.abs(r(k + 9)) * 10;
      c.save(); c.translate(x + 30, y + 20); c.rotate((Math.abs(r(k + 3)) - 0.5) * 0.6);
      if (k % 2) { c.fillStyle = a; c.beginPath(); c.arc(0, 0, 22, 0, Math.PI * 2); c.fill(); c.fillStyle = b2; c.beginPath(); c.arc(0, 0, 13, 0, Math.PI * 2); c.fill(); c.fillStyle = c3; c.beginPath(); c.arc(0, 0, 5, 0, Math.PI * 2); c.fill(); }
      else { c.fillStyle = a; c.fillRect(-30, -18, 20, 36); c.fillStyle = b2; c.fillRect(-10, -18, 20, 36); c.fillStyle = c3; c.fillRect(10, -18, 20, 36); c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(-30, -18, 60, 36); }
      c.restore();
    }
  });
  const caseMat = new THREE.MeshStandardMaterial({ map: stick, roughness: 0.6 }), plain = new THREE.MeshStandardMaterial({ color: 0x6a2424, roughness: 0.6 });
  const suit = new THREE.Group(); suit.position.set(-3.3, TOP, 2.05); suit.rotation.y = 0.9; g.add(suit);
  const shell = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.3, 0.1, 3, 0.02), [plain, plain, plain, plain, caseMat, caseMat]); shell.position.y = 0.17; shell.castShadow = true; suit.add(shell);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, 0.012), K.MAT.steel); handle.position.y = 0.42; suit.add(handle);
  for (const x of [-0.045, 0.045]) { const rod = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.1, 0.01), K.MAT.steel); rod.position.set(x, 0.37, 0); suit.add(rod); }
  for (const x of [-0.08, 0.08]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 10), K.MAT.dark || K.MAT.steel); wh.rotation.x = Math.PI / 2; wh.position.set(x, 0.014, 0.04); suit.add(wh); }
  buildPrecinct(K, g, updaters);
  return { update: (t) => { for (const f of updaters) f(t); } };
}

// ---------- the station's surroundings: concourse building, forecourt, fountain, trees, people ----------
function buildPrecinct(K, g, updaters) {
  const M = K.MAT, add = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  // ground: paved forecourt in front, darker paving behind the track
  const paveTex = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#3a4152'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 64) { const o = (y / 32) % 2 ? 32 : 0; c.fillStyle = ['#3d4456', '#363d4e', '#40475a'][((x + y) / 32) % 3 | 0]; c.fillRect(x + o + 1, y + 1, 62, 30); }
  });
  paveTex.wrapS = paveTex.wrapT = THREE.RepeatWrapping; paveTex.repeat.set(9, 2.6);
  const pave = new THREE.MeshStandardMaterial({ map: paveTex, roughness: 0.92 });
  add(new THREE.BoxGeometry(17, 0.04, 5.0), pave, -5.2, 0.02, 5.4).castShadow = false;
  const behind = new THREE.MeshStandardMaterial({ color: 0x232a38, roughness: 0.95 });
  add(new THREE.BoxGeometry(17, 0.03, 3.2), behind, -5.2, 0.015, -2.6).castShadow = false;

  // the concourse building behind the platform: glass front with warm windows, a lit name on the roof
  const glassTex = canvasTex(512, 128, (c, w, h) => {
    c.fillStyle = '#1b2233'; c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) for (let y = 0; y < h; y += 42) { const lit = ((x * 7 + y * 3) % 5) < 3; c.fillStyle = lit ? '#ffcf8a' : '#2c3650'; c.fillRect(x + 3, y + 4, 26, 34); }
    c.fillStyle = '#9aa3b5'; for (let x = 0; x < w; x += 32) c.fillRect(x, 0, 3, h);
  });
  glassTex.wrapS = THREE.RepeatWrapping; glassTex.repeat.set(2, 1);
  const glass = new THREE.MeshStandardMaterial({ map: glassTex, emissive: 0xffffff, emissiveMap: glassTex, emissiveIntensity: 0.55, roughness: 0.25, metalness: 0.3 });
  const wall = new THREE.MeshStandardMaterial({ color: 0xc9c2b4, roughness: 0.8 });
  const BX = -10.3, BZ = 4.25; const roofM = new THREE.MeshStandardMaterial({ color: 0x343c4e, roughness: 0.7 });
  add(new THREE.BoxGeometry(3.4, 0.62, 1.3), [wall, wall, roofM, M.dark, glass, glass], BX, 0.33, BZ);
  add(new THREE.BoxGeometry(3.6, 0.05, 1.5), roofM, BX, 0.665, BZ);                        // roof slab
  for (const dx of [-1, 0, 1]) add(new THREE.BoxGeometry(0.6, 0.012, 0.9), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.55).multiplyScalar(0.9) }), BX + dx * 1.0, 0.695, BZ).castShadow = false; // skylights, softly lit
  const nameTex = canvasTex(512, 64, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '600 38px "Heros","Helvetica Neue",Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Charmetant Station', w / 2, h / 2 + 2, w - 20); });
  const nameMat = new THREE.MeshBasicMaterial({ map: nameTex, color: new THREE.Color(1, 1, 1).multiplyScalar(1.4), toneMapped: false });
  const nm = add(new THREE.PlaneGeometry(2.0, 0.25), nameMat, BX, 0.86, BZ + 0.65); nm.castShadow = false;
  const nmb = add(new THREE.PlaneGeometry(2.0, 0.25), nameMat, BX, 0.86, BZ + 0.65); nmb.rotation.y = Math.PI; nmb.castShadow = false;
  for (const x of [BX - 0.9, BX + 0.9]) add(new THREE.BoxGeometry(0.03, 0.2, 0.03), M.steel, x, 0.76, BZ + 0.65);
  // entrance: an opening in the front with a lit doorway
  add(new THREE.BoxGeometry(0.8, 0.45, 0.02), M.warm, BX, 0.25, BZ + 0.66).castShadow = false;
  add(new THREE.BoxGeometry(1.1, 0.04, 0.4), roofM, BX, 0.5, BZ + 0.85);                         // door canopy

  // a canopy over the far end of the platform: columns and a roof with glowing strips
  for (const x of [-11.0, -9.6, -8.2]) for (const z of [1.15, 2.6]) add(new THREE.CylinderGeometry(0.025, 0.03, 1.05, 8), M.steel, x, 0.27 + 0.525, z);
  add(new THREE.BoxGeometry(3.6, 0.05, 2.2), new THREE.MeshStandardMaterial({ color: 0x3e4759, roughness: 0.6 }), -9.6, 1.34, 1.85);
  for (const x of [-10.6, -9.6, -8.6]) { const s = add(new THREE.BoxGeometry(0.7, 0.012, 0.06), M.lamp, x, 1.31, 1.85); s.castShadow = false; }

  // the fountain in the middle of the forecourt, with moving water light
  const fx = -4.4, fz = 4.9;
  add(new THREE.CylinderGeometry(0.75, 0.8, 0.16, 32), new THREE.MeshStandardMaterial({ color: 0xbdb6a8, roughness: 0.8 }), fx, 0.1, fz);
  const waterTex = canvasTex(128, 128, (c, w, h) => { const gr = c.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, '#9fe6ff'); gr.addColorStop(1, '#1e5f8c'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; for (let r = 10; r < 64; r += 12) { c.beginPath(); c.arc(64, 64, r, 0, Math.PI * 2); c.stroke(); } });
  const water = add(new THREE.CircleGeometry(0.68, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: waterTex, color: new THREE.Color(1, 1, 1).multiplyScalar(1.1), toneMapped: false }), fx, 0.185, fz); water.castShadow = false;
  const jet = add(new THREE.CylinderGeometry(0.02, 0.07, 0.6, 12, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.92, 1).multiplyScalar(1.6), transparent: true, opacity: 0.6, toneMapped: false }), fx, 0.48, fz); jet.castShadow = false;
  updaters.push((t) => { waterTex.rotation = t * 0.3; waterTex.center.set(0.5, 0.5); jet.scale.set(1, 0.85 + 0.15 * Math.sin(t * 3.1), 1); jet.position.y = 0.18 + 0.3 * jet.scale.y; });

  // jacaranda trees in planters, benches, string lights
  const trunkM = new THREE.MeshStandardMaterial({ color: 0x5b4636, roughness: 0.9 });
  const bloom = new THREE.MeshStandardMaterial({ color: 0x9b72e8, emissive: 0x5a3aa8, emissiveIntensity: 0.35, roughness: 0.8, flatShading: true });
  const planterM = new THREE.MeshStandardMaterial({ color: 0x8c8679, roughness: 0.85 });
  const trees = [[-7.4, 3.6], [-7.4, 6.4], [-1.4, 3.6], [-1.4, 6.4], [-12.5, 3.6], [1.4, 3.4], [-2.0, -3.3], [-6.0, -3.4], [-10.0, -3.2], [2.0, -3.1], [-13.0, -3.0]];
  for (const [x, z] of trees) {
    if (z > 0) add(new THREE.BoxGeometry(0.62, 0.22, 0.62), planterM, x, 0.11, z);
    add(new THREE.CylinderGeometry(0.035, 0.05, 0.6, 6), trunkM, x, 0.42, z);
    for (const [dx, dy, dz, r] of [[0, 0.82, 0, 0.36], [0.2, 0.72, 0.12, 0.24], [-0.18, 0.74, -0.1, 0.26]]) add(new THREE.IcosahedronGeometry(r, 0), bloom, x + dx, dy, z + dz);
  }
  const bench = (x, z, ry) => { const b = new THREE.Group(); b.position.set(x, 0.04, z); b.rotation.y = ry; g.add(b);
    b.add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.035, 0.2), M.wood).translateY(0.17)); b.add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.025), M.wood).translateY(0.27).translateZ(-0.09));
    for (const sx of [-0.3, 0.3]) b.add(new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.17, 0.18), M.steel).translateX(sx).translateY(0.085)); };
  bench(fx - 1.25, fz, Math.PI / 2); bench(fx + 1.25, fz, -Math.PI / 2); bench(fx, fz + 1.2, Math.PI);
  // string lights: poles round the forecourt, bulbs hanging in curves between them
  const poles = [[-8.4, 3.3], [-4.4, 3.3], [-0.4, 3.3], [-0.4, 6.7], [-4.4, 6.7], [-8.4, 6.7]];
  for (const [x, z] of poles) add(new THREE.CylinderGeometry(0.018, 0.022, 1.25, 6), M.steel, x, 0.65, z);
  const bulbs = [];
  for (let i = 0; i < poles.length; i++) {
    const [ax, az] = poles[i], [bx, bz] = poles[(i + 1) % poles.length];
    for (let k = 1; k < 12; k++) { const u = k / 12; bulbs.push([ax + (bx - ax) * u, 1.25 - Math.sin(u * Math.PI) * 0.22, az + (bz - az) * u]); }
  }
  const bulbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.5).multiplyScalar(2.4), toneMapped: false }), bulbs.length);
  const m4 = new THREE.Matrix4(); bulbs.forEach(([x, y, z], i) => bulbMesh.setMatrixAt(i, m4.makeTranslation(x, y, z))); g.add(bulbMesh);

  // coffee cart with a striped awning
  const cart = new THREE.Group(); cart.position.set(-6.5, 0.04, 5.6); cart.rotation.y = 0.4; g.add(cart);
  cart.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.42, 0.42), new THREE.MeshStandardMaterial({ color: 0x1f6f5c, roughness: 0.6 })).translateY(0.27));
  const awnTex = canvasTex(64, 16, (c, w, h) => { for (let x = 0; x < w; x += 8) { c.fillStyle = (x / 8) % 2 ? '#f5efe3' : '#d8312a'; c.fillRect(x, 0, 8, h); } });
  const awn = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 0.5), new THREE.MeshStandardMaterial({ map: awnTex, roughness: 0.7 })); awn.position.y = 0.8; awn.rotation.x = -0.18; cart.add(awn);
  for (const sx of [-0.42, 0.42]) cart.add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.35, 0.02), M.steel).translateX(sx).translateY(0.62).translateZ(0.18));
  cart.add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.05), M.warm).translateY(0.5).translateZ(0.22));
  for (const sx of [-0.3, 0.3]) { const w2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 12), M.deep); w2.rotation.x = Math.PI / 2; w2.position.set(sx, 0.08, 0.22); cart.add(w2); }

  // bus shelter and a waiting taxi on the kerb
  const shelter = new THREE.Group(); shelter.position.set(0.9, 0.04, 5.6); shelter.rotation.y = -Math.PI / 2; g.add(shelter);
  shelter.add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.5), M.white).translateY(0.72));
  shelter.add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.62, 0.02), new THREE.MeshStandardMaterial({ color: 0xa0d0ff, transparent: true, opacity: 0.25, roughness: 0.1 })).translateY(0.38).translateZ(-0.24));
  shelter.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.55, 0.03), M.lamp).translateX(0.45).translateY(0.38).translateZ(-0.22));
  for (const sx of [-0.58, 0.58]) shelter.add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.72, 0.03), M.steel).translateX(sx).translateY(0.36).translateZ(-0.22));
  const taxi = new THREE.Group(); taxi.position.set(1.9, 0.04, 4.6); taxi.rotation.y = 0.1; g.add(taxi);
  const yellow = new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.45, metalness: 0.2 });
  taxi.add(new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.16, 0.95, 2, 0.04), yellow).translateY(0.15));
  taxi.add(new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.13, 0.5, 2, 0.04), new THREE.MeshStandardMaterial({ color: 0x1b2233, roughness: 0.2, metalness: 0.4 })).translateY(0.28).translateZ(-0.05));
  taxi.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.06), M.warm).translateY(0.37));
  for (const sx of [-0.13, 0.13]) taxi.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.01), M.lamp).translateX(sx).translateY(0.16).translateZ(0.48));
  for (const [sx, sz] of [[-0.21, 0.3], [0.21, 0.3], [-0.21, -0.3], [0.21, -0.3]]) { const w2 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 12), M.deep); w2.rotation.z = Math.PI / 2; w2.position.set(sx, 0.07, sz); taxi.add(w2); }
  // bike racks by the entrance
  for (let k = 0; k < 4; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.008, 4, 12, Math.PI), M.steel); r.position.set(-9.4 + k * 0.22, 0.04, 5.25); g.add(r); }

  // people: waiting, chatting, walking across the forecourt
  const crowd = [
    { x: -2.9, z: 4.2, ry: 2.4, o: { top: 0xb8435a, bottom: 0x2a3142, hair: 0x2a1a12 } },
    { x: -2.6, z: 3.95, ry: -2.2, o: { top: 0xe8e4da, bottom: 0x3c5a86, hair: 0x6b4a2c, skin: 0xe0b48e } },
    { x: -6.1, z: 6.0, ry: -2.4, o: { top: 0x2f8f6d, bottom: 0x222838, hair: 0x15100c, skin: 0x8d5b3c } },
    { x: 0.6, z: 5.2, ry: -1.6, o: { top: 0x3b4a6b, bottom: 0x1d2230, hair: 0x9b7a4a } },
    { x: -9.6, z: 5.6, ry: 0.6, o: { top: 0xf0a33a, bottom: 0x2c3448, hair: 0x241811, skin: 0xb98762 } },
  ];
  for (const c of crowd) { const pp = buildPerson({ ...c.o, scale: 0.92, shadow: true }); pp.position.set(c.x, 0.04, c.z); pp.rotation.y = c.ry; g.add(pp); }
  const walkers = [
    { from: [-9.5, 6.0], to: [0.0, 6.0], speed: 0.5, o: { top: 0x5b6bd6, bottom: 0x23293a, hair: 0x2b1d14 } },
    { from: [0.2, 3.7], to: [-9.0, 4.4], speed: 0.42, o: { top: 0xd9d4c7, bottom: 0x6b4a33, hair: 0x15100c, skin: 0x8d5b3c } },
  ];
  for (const w of walkers) {
    const pp = buildPerson({ ...w.o, scale: 0.92, shadow: true }); g.add(pp);
    const [ax, az] = w.from, [bx, bz] = w.to, len = Math.hypot(bx - ax, bz - az), U = pp.userData;
    updaters.push((t) => {
      const s = (t * w.speed) % (2 * len), back = s > len, d = back ? 2 * len - s : s;
      pp.position.set(ax + (bx - ax) * d / len, 0.04 + Math.abs(Math.sin(t * w.speed * 9)) * 0.006, az + (bz - az) * d / len);
      pp.rotation.y = Math.atan2(bx - ax, bz - az) + (back ? Math.PI : 0);
      if (U && U.legs) { const sw = Math.sin(t * w.speed * 9) * 0.5; U.legs[0].rotation.x = sw; U.legs[1].rotation.x = -sw; if (U.arms) { U.arms[0].rotation.x = -sw * 0.6; U.arms[1].rotation.x = sw * 0.6; } }
    });
  }
  // warm light over the forecourt
  const fl = new THREE.PointLight(0xffc98a, 3.2, 8, 1.5); fl.position.set(-4.5, 2.0, 5.0); g.add(fl);
}

// ---------- people: jointed low-poly figures that can stand, sit, read and hold things ----------
// Oscar: about 1.6 m, olive skin, wavy medium brown hair, blue polo, light denim jorts, white sneakers.
export const OSCAR = { skin: 0xc49a6c, hair: 0x7a5532, hairStyle: 'wavy', top: 0x2f6fb5, trim: 0x255c99, collar: true, shorts: true, bottom: 0x86a8d2, shoe: 0xf3f3ef, scale: 0.92, fade: true };
export function buildPerson(o = {}) {
  const mk = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, transparent: !!o.fade, ...extra });
  const M = { skin: mk(o.skin ?? 0xd8b08c, { roughness: 0.7, flatShading: true }), hair: mk(o.hair ?? 0x2b1d14, { roughness: 0.95, flatShading: true }), top: mk(o.top ?? 0x555f73), trim: mk(o.trim ?? o.top ?? 0x555f73), bottom: mk(o.bottom ?? 0x283044, { roughness: 0.85 }), shoe: mk(o.shoe ?? 0x20242c, { roughness: 0.55 }), sole: mk(0xdadde0, { roughness: 0.6 }) };
  const root = new THREE.Group();
  const box = (parent, w, h, d, mat, x, y, z) => { const m2 = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m2.position.set(x, y, z); m2.castShadow = !!o.shadow; parent.add(m2); return m2; };
  const hips = new THREE.Group(); hips.position.y = 0.235; root.add(hips);
  box(hips, 0.14, 0.06, 0.085, M.bottom, 0, 0, 0);
  const legs = [], knees = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(sx * 0.038, -0.01, 0); hips.add(hip);
    if (o.shorts) { box(hip, 0.064, 0.075, 0.07, M.bottom, 0, -0.035, 0); box(hip, 0.052, 0.04, 0.056, M.skin, 0, -0.09, 0); }
    else box(hip, 0.062, 0.11, 0.068, M.bottom, 0, -0.055, 0);
    const knee = new THREE.Group(); knee.position.y = -0.11; hip.add(knee);
    box(knee, 0.052, 0.095, 0.056, o.shorts ? M.skin : M.bottom, 0, -0.0475, 0);
    box(knee, 0.06, 0.03, 0.105, M.shoe, 0, -0.103, 0.02); box(knee, 0.062, 0.008, 0.107, M.sole, 0, -0.118, 0.02);
    legs.push(hip); knees.push(knee);
  }
  const torso = new THREE.Group(); torso.position.y = 0.025; hips.add(torso);
  box(torso, 0.15, 0.15, 0.09, M.top, 0, 0.095, 0);
  if (o.collar) { const c1 = box(torso, 0.05, 0.02, 0.06, M.trim, -0.028, 0.172, 0.012); c1.rotation.z = 0.35; const c2 = box(torso, 0.05, 0.02, 0.06, M.trim, 0.028, 0.172, 0.012); c2.rotation.z = -0.35; box(torso, 0.012, 0.04, 0.004, M.trim, 0, 0.15, 0.046); }
  const arms = [], elbows = [], hands = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(sx * 0.098, 0.16, 0); torso.add(sh);
    if (o.longSleeves) box(sh, 0.046, 0.09, 0.05, M.top, 0, -0.045, 0);
    else { box(sh, 0.05, 0.05, 0.054, M.top, 0, -0.025, 0); box(sh, 0.04, 0.045, 0.044, M.skin, 0, -0.07, 0); }
    const el = new THREE.Group(); el.position.y = -0.09; sh.add(el);
    box(el, 0.04, 0.08, 0.044, o.longSleeves ? M.top : M.skin, 0, -0.04, 0);
    const hand = new THREE.Group(); hand.position.y = -0.09; el.add(hand);
    box(hand, 0.036, 0.03, 0.04, M.skin, 0, 0, 0);
    arms.push(sh); elbows.push(el); hands.push(hand);
  }
  const neck = new THREE.Group(); neck.position.y = 0.17; torso.add(neck);
  box(neck, 0.034, 0.02, 0.034, M.skin, 0, 0.005, 0);
  const head = new THREE.Group(); head.position.y = 0.05; neck.add(head);
  const face = new THREE.Mesh(new THREE.IcosahedronGeometry(0.041, 1), M.skin); face.scale.set(0.95, 1.05, 1); head.add(face);
  const hairBits = new THREE.Group(); head.add(hairBits);
  const blob = (r, x, y, z) => { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), M.hair); b.position.set(x, y, z); b.rotation.set(x * 30, y * 40, z * 20); hairBits.add(b); return b; };
  const style = o.hairStyle || 'short';
  if (style === 'wavy') { // a crown of small lumps reads as waves at this size
    const cap = blob(0.043, 0, 0.014, -0.005); cap.scale.set(1.02, 0.75, 1.05);
    for (const [x, y, z, r] of [[-0.024, 0.036, 0.022, 0.019], [0.006, 0.042, 0.03, 0.02], [0.03, 0.034, 0.018, 0.018], [-0.03, 0.03, -0.012, 0.02], [0.031, 0.03, -0.014, 0.02], [0, 0.044, -0.004, 0.021], [-0.012, 0.03, -0.034, 0.019], [0.016, 0.028, -0.034, 0.019], [-0.04, 0.012, 0.004, 0.015], [0.04, 0.012, 0.004, 0.015], [0.014, 0.036, 0.038, 0.014], [-0.014, 0.033, 0.039, 0.013]]) blob(r, x, y, z);
  } else if (style === 'bun') { const cap = blob(0.043, 0, 0.012, -0.004); cap.scale.set(1.02, 0.8, 1.05); blob(0.02, 0, 0.03, -0.045); }
  else if (style === 'long') { const cap = blob(0.044, 0, 0.01, -0.006); cap.scale.set(1.04, 0.85, 1.06); const back = box(head, 0.08, 0.07, 0.03, M.hair, 0, -0.02, -0.03); back.castShadow = false; }
  else { const cap = blob(0.043, 0, 0.016, -0.006); cap.scale.set(1.02, 0.7, 1.04); }
  const mats = Object.values(M);
  root.userData = { hips, torso, legs, knees, arms, elbows, hands, neck, head, mats, setOpacity(a) { for (const mm of mats) { mm.opacity = a; mm.depthWrite = a > 0.98; } } };
  root.scale.setScalar(o.scale ?? 0.92);
  return root;
}
// Poses. Seated: thighs forward, shins down; the hip joint sits on the seat.
export function sit(p, lean = 0.08) {
  const U = p.userData;
  U.legs.forEach(l => l.rotation.set(-Math.PI / 2, 0, 0)); U.knees.forEach(k => k.rotation.set(Math.PI / 2, 0, 0));
  U.torso.rotation.x = -lean;
  U.arms.forEach((a, i) => a.rotation.set(-0.42, 0, i ? -0.06 : 0.06)); U.elbows.forEach(e => e.rotation.set(-0.95, 0, 0));
}
export function buildFigure() { return buildPerson(OSCAR); }

// The people already on the train, and what they are doing.
function notesTex() {
  return canvasTex(64, 64, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(22, 46, 9, 7, -0.4, 0, Math.PI * 2); g.fill(); g.fillRect(28, 12, 4, 34); g.beginPath(); g.moveTo(32, 12); g.quadraticCurveTo(46, 18, 44, 32); g.quadraticCurveTo(42, 22, 32, 20); g.fill(); });
}
function buildPassengers(F, seatTop) {
  const g = new THREE.Group();
  const hipY = seatTop + 0.016;
  const place = (p, x, side) => { p.position.set(x, hipY - 0.225 * p.scale.y, side * 0.245); p.rotation.y = side > 0 ? Math.PI : 0; sit(p); g.add(p); return p; };
  // reading
  const reader = place(buildPerson({ skin: 0xe2bc9a, hair: 0x2a1c15, hairStyle: 'bun', top: 0x4f7a5a, longSleeves: true, bottom: 0x2b2f3a, shoe: 0x6b3d2a, scale: 0.9 }), -0.32, -1);
  const R = reader.userData;
  R.arms.forEach((a, i) => a.rotation.set(-0.7, 0, i ? -0.25 : 0.25)); R.elbows.forEach(e => e.rotation.set(-1.45, 0, 0)); R.neck.rotation.x = 0.42;
  const book = new THREE.Group(); book.position.set(0, 0.075, 0.105); book.rotation.x = -0.55; R.torso.add(book);
  const cover = new THREE.MeshStandardMaterial({ color: 0x8a2f3c, roughness: 0.7 }), paper = new THREE.MeshStandardMaterial({ color: 0xcfc8b8, roughness: 0.9 });
  for (const sx of [-1, 1]) { const half = new THREE.Group(); half.rotation.y = sx * 0.32; book.add(half); const c = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.004), cover); c.position.x = sx * 0.025; half.add(c); const pg = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.066, 0.008), paper); pg.position.set(sx * 0.024, 0, 0.005); half.add(pg); }
  const leaf = new THREE.Group(); book.add(leaf); const lm = new THREE.Mesh(new THREE.PlaneGeometry(0.044, 0.064), new THREE.MeshStandardMaterial({ color: 0xd6cfbf, side: THREE.DoubleSide })); lm.position.set(0.024, 0, 0.011); leaf.add(lm);
  // headphones, nodding along
  const listener = place(buildPerson({ skin: 0x8d5a3b, hair: 0x15100d, top: 0x6b7280, longSleeves: true, bottom: 0x1f2430, shoe: 0xf0f0f0, scale: 0.94 }), 0.04, 1);
  const L = listener.userData;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.007, 6, 18, Math.PI), new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.4 })); band.position.y = 0.008; L.head.add(band);
  for (const sx of [-1, 1]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.016, 12), new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.4 })); cup.rotation.z = Math.PI / 2; cup.position.set(sx * 0.046, -0.002, 0); L.head.add(cup); const dot = new THREE.Mesh(new THREE.CircleGeometry(0.006, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.9, 1).multiplyScalar(2) })); dot.position.set(sx * 0.0545, -0.002, 0); dot.rotation.y = sx * Math.PI / 2; L.head.add(dot); }
  L.arms.forEach((a, i) => a.rotation.set(-0.35, 0, i ? -0.08 : 0.08)); L.elbows.forEach(e => e.rotation.set(-0.7, 0, 0));
  const ntex = notesTex(), notes = [];
  for (let k = 0; k < 3; k++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ntex, color: new THREE.Color(0.75, 0.95, 1).multiplyScalar(1.6), transparent: true, depthWrite: false })); s.scale.setScalar(0.035); g.add(s); notes.push(s); }
  // on their phone
  const scroller = place(buildPerson({ skin: 0xf0cdb0, hair: 0x8a3b1f, hairStyle: 'long', top: 0xd9a441, bottom: 0x3f5f8a, shoe: 0xeeeeee, scale: 0.9 }), 0.34, -1);
  const S = scroller.userData;
  S.arms[1].rotation.set(-0.55, 0, -0.35); S.elbows[1].rotation.set(-1.75, 0, 0); S.arms[0].rotation.set(-0.5, 0, 0.3); S.elbows[0].rotation.set(-1.5, 0, 0); S.neck.rotation.x = 0.5;
  const phone = new THREE.Group(); phone.position.set(0, 0.095, 0.11); phone.rotation.x = -0.9; S.torso.add(phone);
  phone.add(new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.048, 0.005), new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.3 })));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.022, 0.042), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.65, 0.82, 1).multiplyScalar(1.5) })); scr.position.z = 0.003; phone.add(scr);
  const glow = new THREE.PointLight(0x9fc4ff, 0.25, 0.35, 2); glow.position.set(0, 0.03, 0.03); phone.add(glow);
  return {
    group: g,
    update(t, beat) {
      leaf.rotation.y = -Math.PI * smooth(clamp(((t % 7) - 6) / 0.7, 0, 1));
      const b = beat * Math.PI * 2;
      L.neck.rotation.x = 0.1 + Math.max(0, Math.sin(b)) * 0.16; L.neck.rotation.z = Math.sin(b / 2) * 0.05;
      L.hands[1].rotation.x = Math.max(0, Math.sin(b)) * 0.4;
      notes.forEach((s, k) => { const u = ((t * 0.55 + k / 3) % 1); const h = L.head.getWorldPosition(V); g.worldToLocal(h); s.position.set(h.x + Math.sin(u * 6 + k) * 0.02, h.y + 0.05 + u * 0.12, h.z - 0.01); s.material.opacity = Math.sin(u * Math.PI) * 0.9; });
      scr.material.color.setRGB(0.65, 0.82, 1).multiplyScalar(1.2 + 0.4 * Math.max(0, Math.sin(t * 3.1)));
      S.hands[1].rotation.x = Math.sin(t * 6) > 0.6 ? 0.18 : 0;
    },
  };
}

// ---------- lit photo frames standing beside the stops ----------
export function buildPhotoBoard(K, color, placeholder) {
  const g = new THREE.Group();
  const PW = 2.4, PH = 1.6, FR = 0.07, Y = 0.95;
  const frame = new THREE.Mesh(new RoundedBoxGeometry(PW + 2 * FR, PH + 2 * FR, 0.08, 2, 0.02), K.MAT.deep); frame.position.y = Y + PH / 2; frame.castShadow = true; g.add(frame);
  const tint = new THREE.Color(0.86, 0.86, 0.86);
  const matA = new THREE.MeshBasicMaterial({ map: placeholder, color: tint });
  const matB = new THREE.MeshBasicMaterial({ map: placeholder, color: tint, transparent: true, opacity: 0 });
  const photoA = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), matA); photoA.position.set(0, Y + PH / 2, 0.041); g.add(photoA);
  const photoB = new THREE.Mesh(photoA.geometry, matB); photoB.position.set(0, Y + PH / 2, 0.043); g.add(photoB);
  const c = new THREE.Color(color);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(PW + 2 * FR, 0.045, 0.086), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.9 })); strip.position.y = Y - 0.012; g.add(strip);
  for (const sx of [-1, 1]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.038, Y, 8), K.MAT.steel); post.position.set(sx * (PW / 2 - 0.28), Y / 2, -0.01); post.castShadow = true; g.add(post); }
  const glow = K.pool(color, 3.2, 0.16); glow.position.set(0, 0.02, 0.55); g.add(glow);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(PW + 0.3, PH + 0.3, 0.3), K.HIT); hit.position.y = Y + PH / 2; g.add(hit);
  let list = [], shown = -1;
  return {
    group: g, hits: [hit], PW: PW + 2 * FR, PH: PH + 2 * FR, Y,
    setPhotos(textures) { list = textures; shown = -1; },
    update(t) {
      if (!list.length) return;
      const n = list.length, k = Math.floor(t / 5) % n;
      if (k !== shown) { shown = k; matA.map = list[k]; matB.map = list[(k + 1) % n]; }
      matB.opacity = n > 1 ? clamp(((t % 5) - 4.2) / 0.8, 0, 1) : 0;
    },
  };
}

// ---------- the train: three cars, a bullet nose at each end ----------
// Every car is one hull. Its cross-section is a superellipse (a rounded box), and at the nose it narrows,
// the roof slopes away and the section rounds off into a tip. Windows, doors, livery and lights are thin
// patches laid on that same surface, so nothing floats off the body.
const TRAIN_W = 0.76, TRAIN_H = 0.8, TRAIN_Y0 = 0.22, NOSE_L = 1.15;
function superPt(S, th, scale) {
  const c = Math.cos(th), s = Math.sin(th), e = 2 / S.n, yc = (S.yb + S.yt) / 2, b = (S.yt - S.yb) / 2;
  return [Math.sign(c) * Math.pow(Math.abs(c), e) * S.a * scale, yc + Math.sign(s) * Math.pow(Math.abs(s), e) * b * scale];
}
function makeSec(xb1) {
  const body = { a: TRAIN_W / 2, yb: TRAIN_Y0, yt: TRAIN_Y0 + TRAIN_H, n: 5 };
  return (x) => {
    if (x <= xb1) return body;
    const t = clamp((x - xb1) / NOSE_L, 0, 1);
    return { a: TRAIN_W / 2 * (1 - 0.8 * Math.pow(t, 2.3)), yb: TRAIN_Y0 + 0.11 * Math.pow(t, 2.5), yt: TRAIN_Y0 + TRAIN_H - 0.56 * Math.pow(t, 1.45), n: 5 - 2.6 * t };
  };
}
const RING = 56;
function hullGeo(x0, xb1, nose, hole) {
  const sec = makeSec(xb1), xs = hole ? [x0, hole.xa, hole.xb, xb1] : [x0, xb1];
  if (nose) for (let i = 1; i <= 12; i++) xs.push(xb1 + NOSE_L * i / 12);
  const pos = [], idx = [];
  for (const x of xs) { const S = sec(x); for (let i = 0; i < RING; i++) { const [z, y] = superPt(S, i / RING * Math.PI * 2, 1); pos.push(x, y, z); } }
  for (let r = 0; r < xs.length - 1; r++) for (let i = 0; i < RING; i++) {
    if (hole && xs[r] >= hole.xa - 1e-6 && xs[r + 1] <= hole.xb + 1e-6 && ((i - hole.ia) % RING + RING) % RING < hole.ib - hole.ia) continue;
    const a = r * RING + i, b = r * RING + (i + 1) % RING, c = a + RING, d = b + RING;
    idx.push(a, c, b, b, c, d);
  }
  const fan = (ring, x, flip) => {
    const S = sec(x), base = pos.length / 3;
    pos.push(x + (flip ? 0 : 0.05), (S.yb + S.yt) / 2, 0);
    if (flip) { // a flat back with its own vertices, for a hard edge
      const start = pos.length / 3;
      for (let i = 0; i < RING; i++) { const [z, y] = superPt(S, i / RING * Math.PI * 2, 1); pos.push(x, y, z); }
      for (let i = 0; i < RING; i++) idx.push(base, start + i, start + (i + 1) % RING);
    } else for (let i = 0; i < RING; i++) idx.push(base, ring * RING + (i + 1) % RING, ring * RING + i);
  };
  fan(0, x0, true);
  if (nose) fan(xs.length - 1, xs[xs.length - 1], false);
  else {
    const S = sec(xb1), base = pos.length / 3; pos.push(xb1, (S.yb + S.yt) / 2, 0);
    const start = pos.length / 3;
    for (let i = 0; i < RING; i++) { const [z, y] = superPt(S, i / RING * Math.PI * 2, 1); pos.push(xb1, y, z); }
    for (let i = 0; i < RING; i++) idx.push(base, start + (i + 1) % RING, start + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return { g, sec };
}
// A patch on the hull between two lengths along the car and two angles around it (angles as seen on the right-hand side).
function patchGeo(sec, x0, x1, th0, th1, side, scale, nx = 6, nth = 6) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= nx; i++) {
    const x = lerp(x0, x1, i / nx), S = sec(x);
    for (let j = 0; j <= nth; j++) {
      const th = lerp(th0, th1, j / nth), [z, y] = superPt(S, side > 0 ? th : Math.PI - th, scale);
      pos.push(x, y, z); uv.push(side > 0 ? i / nx : 1 - i / nx, j / nth);
    }
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nth; j++) {
    const a = i * (nth + 1) + j, b = a + 1, c = a + nth + 1, d = c + 1;
    if (side > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const merge = (list) => {
  // tiny merge for indexed geometries with the same attributes
  let pos = [], uv = [], idx = [], off = 0;
  for (const g of list) {
    pos.push(...g.attributes.position.array); if (g.attributes.uv) uv.push(...g.attributes.uv.array);
    idx.push(...g.index.array.map(i => i + off)); off += g.attributes.position.count;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv.length) m.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); m.setIndex(idx); m.computeVertexNormals();
  return m;
};
// Height on the flat side of the body -> angle around the section (n = 5).
const thAt = (yRel) => Math.sign(yRel) * Math.asin(Math.min(1, Math.pow(Math.abs(yRel) / (TRAIN_H / 2), 2.5)));
const D = Math.PI / 180;
// The doors span whole steps of the hull's ring, so the lead car's doorway can be a real opening.
const DOOR_IA = -6, DOOR_IB = 2, DTH0 = DOOR_IA / RING * Math.PI * 2, DTH1 = DOOR_IB / RING * Math.PI * 2;
export const DOOR = { xa: -1.15, xb: -0.75, top: TRAIN_Y0 + 0.62, floor: TRAIN_Y0 + 0.045 };
// Real window openings. Every wall and panel they pass through (shell, black band, inner wall) skips the pixels inside
// the same rounded rectangles, so you see into the carriage from outside and out to the city from a seat.
const WIN_Y = [TRAIN_Y0 + 0.437, TRAIN_Y0 + 0.627];
function cutWindows(mat, wins, seal = 0x0a0c11) { // wins: [left x, right x, side]
  const list = Array.from({ length: 16 }, (_, i) => wins[i] ? new THREE.Vector3(...wins[i]) : new THREE.Vector3(0, 0, 0)), col = new THREE.Color(seal);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWin = { value: list }; sh.uniforms.uSeal = { value: col };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCar;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCar = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCar; uniform vec3 uWin[16]; uniform vec3 uSeal;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  float wd = 1.0;
  if (abs(vCar.z) > 0.3) for (int i = 0; i < 16; i++) {
    if (uWin[i].z * vCar.z <= 0.0) continue;
    vec2 hw = vec2((uWin[i].y - uWin[i].x) * 0.5, ${((WIN_Y[1] - WIN_Y[0]) / 2).toFixed(4)}), q = abs(vec2(vCar.x - (uWin[i].x + uWin[i].y) * 0.5, vCar.y - ${((WIN_Y[0] + WIN_Y[1]) / 2).toFixed(4)})) - hw + 0.028;
    wd = min(wd, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.028);
  }
  if (wd < 0.0) discard;
  if (wd < 0.009) diffuseColor.rgb = uSeal;`);
  };
  mat.customProgramCacheKey = () => 'carwin';
  return mat;
}
// evenly spaced windows between two points, about this wide, with slim pillars between them
function windowRow(a, b, side, wide = 0.38) { const n = Math.max(1, Math.round((b - a) / wide)), w = (b - a) / n; return Array.from({ length: n }, (_, i) => [a + i * w + 0.014, a + (i + 1) * w - 0.014, side]); }
// Many plain-coloured pieces as one mesh, so three furnished carriages cost next to nothing to draw.
function bake(g, shade = false) {
  const pos = [], col = [], idx = [], gone = [], v = new THREE.Vector3(), n = new THREE.Vector3(); let off = 0;
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert(), m = new THREE.Matrix4();
  g.traverse((o) => {
    if (!o.isMesh || !o.material.isMeshBasicMaterial || o.material.map || o.material.transparent || o.userData.keep) return;
    m.multiplyMatrices(inv, o.matrixWorld); const a = o.geometry.attributes, c = o.material.color;
    for (let i = 0; i < a.position.count; i++) {
      v.fromBufferAttribute(a.position, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
      let k = 1; if (shade) { n.fromBufferAttribute(a.normal, i).transformDirection(m); k = 0.72 + 0.26 * n.y + 0.12 * Math.abs(n.x); }
      col.push(c.r * k, c.g * k, c.b * k);
    }
    const ix = o.geometry.index; if (ix) for (const i of ix.array) idx.push(i + off); else for (let i = 0; i < a.position.count; i++) idx.push(i + off);
    off += a.position.count; gone.push(o);
  });
  gone.forEach((o) => { o.parent.remove(o); o.geometry.dispose(); });
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); bg.setIndex(idx);
  const all = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ vertexColors: true })); all.userData.keep = true; g.add(all);
}
// Simple riders for the carriages you only see from outside.
function riders(g, seat, list) {
  const box = (w, h, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).toNonIndexed(), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, z); g.add(m); };
  for (const [x, side, skin, hair, top] of list) {
    const z = side * 0.25;
    box(0.13, 0.17, 0.085, top, x, seat + 0.105, z); box(0.115, 0.05, 0.14, 0x2a3350, x, seat + 0.03, z - side * 0.07);
    box(0.075, 0.085, 0.075, skin, x, seat + 0.245, z); box(0.085, 0.035, 0.085, hair, x, seat + 0.295, z + side * 0.004); box(0.085, 0.075, 0.025, hair, x, seat + 0.262, z + side * 0.035);
  }
}

function buildInterior(K, x0, xb1, wins, lead) {
  const g = new THREE.Group();
  const B = (c) => new THREE.MeshBasicMaterial({ color: c });
  const xa = x0 + 0.03, xb = xb1 - 0.03, Z = 0.345, F = DOOR.floor, C = TRAIN_Y0 + 0.73, Hh = C - F, DA = DOOR.xa, DB = DOOR.xb, DT = DOOR.top;
  const wall = B(0x9aa4b4), sideWall = cutWindows(B(0x9aa4b4), wins, 0x2a3242), seatM = B(0x2f5fb8), backM = B(0x24489a), steel = B(0xaab3c0), dark = B(0x1b2130);
  const lightM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.97, 0.9).multiplyScalar(1.6) });
  const plane = (w, h, mat, x, y, z, ry = 0, rx = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'YXZ'); g.add(m); return m; };
  plane(xb - xa, 2 * Z, B(0x323a4c), (xa + xb) / 2, F, 0, 0, -Math.PI / 2);
  plane(xb - xa, 0.12, B(0x3e475b), (xa + xb) / 2, F + 0.004, 0, 0, -Math.PI / 2);
  plane(xb - xa, 2 * Z, B(0xb4bdca), (xa + xb) / 2, C, 0, 0, Math.PI / 2);
  const side = (a, b, z, ry) => { const m = plane(b - a, Hh, sideWall, (a + b) / 2, F + Hh / 2, z, ry); m.updateMatrix(); m.geometry.applyMatrix4(m.matrix); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.userData.keep = true; };
  side(xa, xb, -Z, 0);
  if (lead) { side(xa, DA, Z, Math.PI); side(DB, xb, Z, Math.PI); plane(DB - DA, C - DT, wall, (DA + DB) / 2, (DT + C) / 2, Z, Math.PI); } else side(xa, xb, Z, Math.PI);
  plane(2 * Z, Hh, wall, xa, F + Hh / 2, 0, Math.PI / 2);
  plane(2 * Z, Hh, wall, xb, F + Hh / 2, 0, -Math.PI / 2);
  plane(0.28, 0.56, dark, xa + 0.002, F + 0.28, 0, Math.PI / 2);
  plane(0.24, 0.5, dark, xb - 0.002, F + 0.25, 0, -Math.PI / 2);
  const SEAT = F + 0.1;
  const bench = (a, b, side) => {
    const len = b - a; if (len < 0.1) return;
    const s = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.13), seatM); s.position.set((a + b) / 2, SEAT - 0.02, side * (Z - 0.07)); g.add(s);
    const k = new THREE.Mesh(new THREE.BoxGeometry(len, 0.19, 0.03), backM); k.position.set((a + b) / 2, SEAT + 0.1, side * (Z - 0.017)); g.add(k);
    const base = new THREE.Mesh(new THREE.BoxGeometry(len, SEAT - 0.04 - F, 0.1), dark); base.position.set((a + b) / 2, F + (SEAT - 0.04 - F) / 2, side * (Z - 0.06)); g.add(base);
  };
  if (lead) { bench(xa + 0.05, xb - 0.05, -1); bench(xa + 0.05, DA - 0.08, 1); bench(DB + 0.08, xb - 0.05, 1); }
  else for (const sd of [1, -1]) { bench(xa + 0.05, -1.0, sd); bench(-0.5, 0.5, sd); bench(1.0, xb - 0.05, sd); }
  for (const [x, z] of lead ? [[DA - 0.04, 0.25], [DB + 0.04, 0.25], [-0.2, 0], [0.3, 0]] : [[-0.48, 0], [0.48, 0]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, Hh, 8), steel); p.position.set(x, F + Hh / 2, z); g.add(p); }
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, xb - xa, 8), steel); rail.rotation.z = Math.PI / 2; rail.position.set((xa + xb) / 2, C - 0.08, 0); g.add(rail);
  for (const z of [0.16, -0.16]) plane(xb - xa - 0.1, 0.045, lightM, (xa + xb) / 2, C - 0.002, z, 0, Math.PI / 2);
  if (!lead) {
    const R2 = [[-1.2, 1, 0xd9a27c, 0x5b3a22, 0x7b3344], [-0.32, -1, 0x8a5a3c, 0x17110e, 0x3d7a5a], [0.02, 1, 0xcf9a76, 0xb98b4a, 0x5a4f90], [0.3, 1, 0xb98460, 0x2a1c16, 0xc98a2e], [0.22, -1, 0xe0b08c, 0x3a2418, 0x34507c], [1.18, -1, 0xc58d68, 0x22160f, 0xa8483a]];
    const pg = new THREE.Group(); riders(pg, SEAT, R2.filter((q) => q[0] > xa + 0.1 && q[0] < xb - 0.1)); bake(pg, true); g.add(pg);
    bake(g); return g;
  }
  const jamb = B(0x8c95a5), jy0 = TRAIN_Y0 + 0.07;
  plane(0.05, DT - jy0, jamb, DA, (DT + jy0) / 2, Z + 0.022, Math.PI / 2);
  plane(0.05, DT - jy0, jamb, DB, (DT + jy0) / 2, Z + 0.022, -Math.PI / 2);
  plane(DB - DA, 0.05, jamb, (DA + DB) / 2, DT, Z + 0.022, 0, Math.PI / 2);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(DB - DA, 0.012, 0.05), B(0xfccc0a)); sill.position.set((DA + DB) / 2, TRAIN_Y0 + 0.064, Z + 0.022); g.add(sill);
  bake(g);
  const lamp = new THREE.PointLight(0xfff2dd, 1.4, 2.4, 1.4); lamp.position.set(-0.4, C - 0.06, 0); g.add(lamp);
  const people = buildPassengers(F, SEAT);
  g.add(people.group);
  g.userData.update = people.update;
  return g;
}
export const SEAT_TOP = DOOR.floor + 0.1;

export function buildTrain(K) {
  const Y0 = TRAIN_Y0, W = TRAIN_W, H = TRAIN_H;
  const body = new THREE.MeshStandardMaterial({ color: 0xc3cad6, metalness: 0.5, roughness: 0.4, envMap: K.env, envMapIntensity: 0.42 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x07090e, metalness: 0.6, roughness: 0.08, envMap: K.env, envMapIntensity: 1.0 });
  const livery = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, emissive: 0xf5f5f5, emissiveIntensity: 0.8, roughness: 0.4 });
  const pane = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.52), transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }); // the warm glow on the glass, seen from outside only
  const doorMat = new THREE.MeshStandardMaterial({ color: 0xaeb6c3, metalness: 0.55, roughness: 0.3, envMap: K.env, envMapIntensity: 0.5 });
  const doorIn = new THREE.MeshStandardMaterial({ color: 0x8a93a2, metalness: 0.4, roughness: 0.42, envMap: K.env, envMapIntensity: 0.45, side: THREE.DoubleSide });
  const doorGlass = new THREE.MeshStandardMaterial({ color: 0x0c1626, metalness: 0.1, roughness: 0.04, envMap: K.env, envMapIntensity: 0.9, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide });
  const dark = new THREE.MeshStandardMaterial({ color: 0x14171e, roughness: 0.7 });
  const head = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.98, 0.92).multiplyScalar(2.4) });
  const tail = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.05, 0.04).multiplyScalar(2.4) });
  const glowMat = new THREE.MeshBasicMaterial({ map: K.T.glow, color: 0xf5f5f5, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false });
  const sign = ledSign();
  const signMat = new THREE.MeshBasicMaterial({ map: sign, color: new THREE.Color(0.95, 0.95, 0.95), toneMapped: false });
  const hits = [];
  let interior = null;
  const S1 = 1.008, SF = 1.016, S2 = 1.024, S3 = 1.032;
  const band = [thAt(0.02), thAt(0.24)], panes = [thAt(0.075), thAt(0.2)], low = [thAt(-0.2575), thAt(-0.2025)], hi = [thAt(0.272), thAt(0.29)];

  function car(kind) {
    const outer = new THREE.Group(), g = new THREE.Group(); outer.add(g);
    const nose = kind !== 'mid';
    const x0 = nose ? -1.725 : -1.45, xb1 = nose ? 1.725 - NOSE_L : 1.45, xEnd = nose ? 1.725 : 1.45;
    const { g: hg, sec } = hullGeo(x0, xb1, nose, kind === 'lead' ? { xa: DOOR.xa, xb: DOOR.xb, ia: DOOR_IA, ib: DOOR_IB } : null);
    const doorX = kind === 'mid' ? [-0.75, 0.75] : [-0.95];
    // the lead car has its door on the platform side only; its far side is one long row of windows
    const wins = [];
    for (const side of [1, -1]) {
      const stops = side < 0 && kind === 'lead' ? [] : doorX; let a = x0 + 0.14;
      for (const dx of stops) { if (dx - 0.26 - a > 0.2) wins.push(...windowRow(a, dx - 0.26, side)); if (kind !== 'lead') wins.push([dx - 0.172, dx - 0.028, side], [dx + 0.028, dx + 0.172, side]); a = dx + 0.26; }
      wins.push(...windowRow(a, (nose ? xb1 - 0.07 : -x0 - 0.14), side));
    }
    const inside = buildInterior(K, x0, xb1, wins, kind === 'lead'); g.add(inside); if (kind === 'lead') interior = inside;
    const shellMat = cutWindows(body.clone(), wins), bandMat = cutWindows(glass.clone(), wins), frameMat = cutWindows(dark.clone(), wins);
    const shell = new THREE.Mesh(hg, shellMat); shell.castShadow = true; g.add(shell);
    const glassParts = [], paneParts = [], liveryParts = [], frameParts = [];
    for (const side of [1, -1]) {
      const split = kind === 'lead' && side > 0; // keep the doorway clear on the platform side of the lead car
      if (split) { glassParts.push(patchGeo(sec, x0 + 0.12, DOOR.xa - 0.04, band[0], band[1], side, S1, 2, 4), patchGeo(sec, DOOR.xb + 0.04, xb1 - 0.05, band[0], band[1], side, S1, 3, 4)); }
      else glassParts.push(patchGeo(sec, x0 + 0.12, xb1 - 0.05, band[0], band[1], side, S1, 4, 4));
      for (const [wa, wb, ws] of wins) if (ws === side) paneParts.push(patchGeo(sec, wa, wb, thAt(WIN_Y[0] - Y0 - H / 2), thAt(WIN_Y[1] - Y0 - H / 2), side, S1, 1, 3));
      if (split) liveryParts.push(patchGeo(sec, x0, DOOR.xa - 0.04, low[0], low[1], side, S1, 2, 2), patchGeo(sec, DOOR.xb + 0.04, xEnd - 0.06, low[0], low[1], side, S1, 20, 2));
      else liveryParts.push(patchGeo(sec, x0, xEnd - (nose ? 0.06 : 0), low[0], low[1], side, S1, nose ? 24 : 3, 2));
      liveryParts.push(patchGeo(sec, x0, xb1, hi[0], hi[1], side, S1, 3, 1));
    }
    if (nose) {
      glassParts.push(patchGeo(sec, xb1 + NOSE_L * 0.04, xb1 + NOSE_L * 0.6, 38 * D, 142 * D, 1, S1, 10, 12));
      const lamps = kind === 'lead' ? head : tail;
      const lampGeo = merge([patchGeo(sec, xb1 + NOSE_L * 0.56, xb1 + NOSE_L * 0.86, -30 * D, -8 * D, 1, S2, 6, 4), patchGeo(sec, xb1 + NOSE_L * 0.56, xb1 + NOSE_L * 0.86, -30 * D, -8 * D, -1, S2, 6, 4)]);
      g.add(new THREE.Mesh(lampGeo, lamps));
    }
    g.add(new THREE.Mesh(merge(glassParts), bandMat));
    if (paneParts.length) g.add(new THREE.Mesh(merge(paneParts), pane));
    g.add(new THREE.Mesh(merge(liveryParts), livery));
    // doors (the lead car's right-hand door is the one Oscar walks through)
    const doors = [];
    const dth = [DTH0, DTH1], e = 0.035;
    for (const dx of doorX) for (const side of [1, -1]) {
      if (kind === 'lead' && side < 0) continue;
      if (kind === 'lead' && side > 0) { // a frame around the real opening
        frameParts.push(patchGeo(sec, dx - 0.23, dx - 0.2, dth[0] - e, dth[1] + e, side, SF, 1, 6), patchGeo(sec, dx + 0.2, dx + 0.23, dth[0] - e, dth[1] + e, side, SF, 1, 6),
          patchGeo(sec, dx - 0.23, dx + 0.23, dth[1], dth[1] + e, side, SF, 1, 1), patchGeo(sec, dx - 0.23, dx + 0.23, dth[0] - e, dth[0], side, SF, 1, 1));
      } else frameParts.push(patchGeo(sec, dx - 0.2, dx + 0.2, dth[0] - 0.03, dth[1] + 0.03, side, SF, 1, 6));
      const pair = [];
      for (const lr of [-1, 1]) {
        let leaf;
        if (kind === 'lead' && side > 0) { // Oscar's door: tall windows of real glass, seen from both sides
          const w0 = thAt(-0.12), w1 = thAt(0.2), hw = 0.07;
          leaf = new THREE.Mesh(merge([patchGeo(sec, -0.1, -hw, dth[0], dth[1], side, S2, 1, 6), patchGeo(sec, hw, 0.1, dth[0], dth[1], side, S2, 1, 6),
            patchGeo(sec, -hw, hw, dth[0], w0, side, S2, 1, 3), patchGeo(sec, -hw, hw, w1, dth[1], side, S2, 1, 2)]), doorIn);
          leaf.add(new THREE.Mesh(patchGeo(sec, -hw, hw, w0, w1, side, S2, 1, 4), doorGlass));
        } else {
          const w0 = thAt(0.03), w1 = thAt(0.232), hw = 0.07; // the glass lines up with the openings in the shell
          leaf = new THREE.Mesh(merge([patchGeo(sec, -0.1, -hw, dth[0], dth[1], side, S2, 1, 6), patchGeo(sec, hw, 0.1, dth[0], dth[1], side, S2, 1, 6),
            patchGeo(sec, -hw, hw, dth[0], w0, side, S2, 1, 4), patchGeo(sec, -hw, hw, w1, dth[1], side, S2, 1, 2)]), doorMat);
        }
        leaf.position.x = dx + lr * 0.1;
        g.add(leaf);
        pair.push({ leaf, lr, x: dx + lr * 0.1 });
      }
      doors.push({ pair, side });
    }
    g.add(new THREE.Mesh(merge(frameParts), frameMat));
    for (const bxp of [x0 + 0.62, xb1 - (nose ? 0.1 : 0.62)]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.5), dark); frame.position.set(bxp, Y0 - 0.03, 0); g.add(frame);
      for (const wx of [-0.22, 0.22]) for (const wz of [0.27, -0.27]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 14), dark); w.rotation.x = Math.PI / 2; w.position.set(bxp + wx, Y0 - 0.06, wz); g.add(w);
      }
    }
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(xb1 - x0 - 0.2, 0.07, W - 0.12), dark); skirt.position.set((x0 + xb1) / 2, Y0 - 0.004, 0); g.add(skirt);
    for (const ax of [x0 + (xb1 - x0) * 0.3, x0 + (xb1 - x0) * 0.72]) { const ac = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.07, 0.4, 2, 0.02), dark); ac.position.set(ax, Y0 + H + 0.02, 0); g.add(ac); }
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(xEnd - x0 + 0.9, 1.6), glowMat); glow.rotation.x = -Math.PI / 2; glow.position.set((x0 + xEnd) / 2, 0.095, 0); glow.renderOrder = 3; g.add(glow);
    if (kind === 'lead') for (const side of [1, -1]) g.add(new THREE.Mesh(patchGeo(sec, -0.25, 0.5, thAt(-0.15), thAt(-0.035), side, S2, 2, 2), signMat));
    const h = new THREE.Mesh(new THREE.BoxGeometry(xEnd - x0, H + 0.3, W + 0.3), K.HIT); h.position.set((x0 + xEnd) / 2, Y0 + H / 2, 0); g.add(h); hits.push(h);
    if (kind === 'rear') g.rotation.y = Math.PI;
    return { outer, g, doors };
  }
  const cars = [car('lead'), car('mid'), car('rear')];
  const bellows = [];
  for (let i = 0; i < 2; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.6, 0.6), dark); K.scene.add(b); bellows.push(b); }
  cars.forEach(c => K.scene.add(c.outer));
  const cone = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 4.4), new THREE.MeshBasicMaterial({ map: K.T.cone, color: 0xfff1d0, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }));
  cone.rotation.x = -Math.PI / 2; cone.rotation.z = -Math.PI / 2; cone.position.set(1.725 + 2.2, 0.1, 0); cone.renderOrder = 3; cars[0].g.add(cone);
  const lamp = new THREE.PointLight(0xfff0d0, 3, 7, 1.6); lamp.position.set(2.4, 0.5, 0); cars[0].g.add(lamp);
  const offsets = [3.315, 0, -3.315], gaps = [1.52, -1.52];
  const nosePos = new THREE.Vector3();
  let honk = -9;
  return {
    cars, hits, sign, livery, glowMat, head, pane, cone, lamp, interior,
    place(s, at) {
      for (let i = 0; i < 3; i++) { const p = at(s + offsets[i]); cars[i].outer.position.set(p.x, 0, -p.y); cars[i].outer.rotation.y = Math.atan2(p.ty, p.tx); }
      for (let i = 0; i < 2; i++) { const p = at(s + gaps[i]); bellows[i].position.set(p.x, Y0 + 0.4, -p.y); bellows[i].rotation.y = Math.atan2(p.ty, p.tx); }
    },
    nose() { return cars[0].g.localToWorld(nosePos.set(1.8, 0.45, 0)); },
    setDoors(open) {
      for (const d of cars[0].doors) if (d.side > 0) for (const p of d.pair) p.leaf.position.x = p.x + p.lr * 0.21 * open;
    },
    setColor(hex) { livery.color.set(hex); livery.emissive.set(hex); glowMat.color.set(hex); },
    honk(t) { honk = t; },
    update(t, dt, speed, f, lights, beat = 0) {
      if (interior) interior.userData.update(t, beat);
      const flashing = t - honk < 1.1 ? (Math.sin((t - honk) * 26) > 0 ? 2.2 : 0.6) : 1;
      head.color.setRGB(1, 0.98, 0.92).multiplyScalar((0.3 + 1.7 * lights) * flashing);
      cone.material.opacity = (0.05 + 0.2 * lights) * Math.min(flashing, 1.6);
      lamp.intensity = 3.2 * lights * flashing;
      glowMat.opacity = (0.2 + 0.55 * f) * lights;
      livery.emissiveIntensity = 0.5 + 0.9 * lights + 0.6 * f;
    },
  };
}
