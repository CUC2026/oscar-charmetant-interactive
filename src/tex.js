import * as THREE from 'three';
import { rand } from './route.js';

// Small textures painted on the spot: nothing is downloaded.
export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.userData.canvas = c;
  return t;
}

export const FONT = '"Helvetica Neue", Heros, Helvetica, Arial, sans-serif';

export function makeTextures() {
  const T = {};
  T.glow = canvasTex(128, 128, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.42)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  });
  T.dot = canvasTex(64, 64, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  });
  T.cone = canvasTex(128, 256, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h, 0, w / 2, h, h);
    r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(0.5, 'rgba(255,255,255,.3)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.beginPath(); g.moveTo(w / 2 - 6, h); g.lineTo(0, 0); g.lineTo(w, 0); g.lineTo(w / 2 + 6, h); g.closePath(); g.fill();
  });
  T.streak = canvasTex(128, 8, (g, w, h) => {
    const r = g.createLinearGradient(0, 0, w, 0);
    r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.7, 'rgba(255,255,255,.7)'); r.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = r; g.fillRect(0, 1, w, h - 2);
  });
  T.stripes = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#28324b'; g.fillRect(0, 0, w, h); g.fillStyle = '#2d3854'; g.fillRect(0, 0, w / 2, h); });
  T.stripes.wrapS = T.stripes.wrapT = THREE.RepeatWrapping; T.stripes.repeat.set(80, 80);
  T.pitch = canvasTex(256, 160, (g, w, h) => {
    g.fillStyle = '#0d4a2a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#10552f'; for (let i = 0; i < 8; i += 2) g.fillRect(i * w / 8, 0, w / 8, h);
    g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = 3;
    g.strokeRect(8, 8, w - 16, h - 16); g.beginPath(); g.moveTo(w / 2, 8); g.lineTo(w / 2, h - 8); g.stroke();
    g.beginPath(); g.arc(w / 2, h / 2, 20, 0, Math.PI * 2); g.stroke();
    g.strokeRect(8, h / 2 - 34, 34, 68); g.strokeRect(w - 42, h / 2 - 34, 34, 68);
  });
  T.windows = (seed, cool, cols = 8, rows = 14) => {
    const rnd = rand(seed);
    return canvasTex(64, 128, (g, w, h) => {
      g.fillStyle = '#05070c'; g.fillRect(0, 0, w, h);
      const cw = w / cols, rh = h / rows;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        if (rnd() < 0.42) { g.fillStyle = cool ? (rnd() < 0.5 ? '#cfe0ff' : '#9fb8ff') : (rnd() < 0.5 ? '#ffd089' : '#ffe8b8'); g.fillRect(x * cw + cw * 0.25, y * rh + rh * 0.25, cw * 0.5, rh * 0.55); }
      }
    });
  };
  T.board = (n) => canvasTex(128, 80, (g, w, h) => {
    g.fillStyle = '#05070c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#3dff7a'; g.font = `700 58px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('+' + n, w / 2, h / 2 + 3);
  });
  T.ledRun = () => { const tx = canvasTex(256, 16, (g, w, h) => { // pitch-side LED strip: dim dots with one bright run
    g.fillStyle = '#05070c'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 4) { const d = Math.abs(((x / w) * 2) % 2 - 1), k = Math.max(0, 1 - d * 5); g.fillStyle = `rgba(${Math.round(255 * (0.25 + 0.75 * k))},${Math.round(99 * (0.25 + 0.75 * k))},25,1)`; g.fillRect(x + 1, 4, 2, 8); }
  }); tx.wrapS = THREE.RepeatWrapping; tx.repeat.x = 2; return tx; };
  T.armband = canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#f4c430'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#111'; g.font = `700 44px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) g.fillText('C', w * (i + 0.5) / 4, h / 2 + 2);
  });
  T.awning = canvasTex(64, 16, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ff6319' : '#f4f1ea'; g.fillRect(i * w / 8, 0, w / 8, h); } });
  T.shopWindow = canvasTex(256, 104, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffd9a0'); gr.addColorStop(1, '#e8963f');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#5a3418';
    for (const y of [38, 76]) g.fillRect(0, y, w, 4);
    const loaf = (x, y, rx, ry) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, Math.PI, 0); g.fill(); };
    g.fillStyle = '#8a4a1c';
    for (let i = 0; i < 9; i++) loaf(16 + i * 28, 38, 11, 9);
    g.fillStyle = '#a3561f';
    for (let i = 0; i < 6; i++) { g.save(); g.translate(22 + i * 42, 70); g.rotate(-0.3); g.fillRect(-16, -5, 32, 8); g.restore(); }
    g.fillStyle = '#2a1a10'; for (const xx of [w / 3, 2 * w / 3]) g.fillRect(xx - 2, 0, 4, h);
    g.strokeStyle = '#2a1a10'; g.lineWidth = 8; g.strokeRect(0, 0, w, h);
  });
  T.bakerySign = canvasTex(256, 32, (g, w, h) => {
    g.fillStyle = '#1d2a24'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f2e3c6'; g.font = `500 24px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Banette', w / 2, h / 2 + 1);
  });
  // the night outside, as seen from inside the train
  T.nightWin = canvasTex(1024, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#081226'); gr.addColorStop(0.55, '#0f1d3b'); gr.addColorStop(1, '#1a2a52');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const r = rand(77);
    // a far skyline across the lower half, then lit windows in it
    g.fillStyle = '#060c1a'; for (let x = 0; x < w;) { const bw = 14 + r() * 40, bh = 20 + r() * 52; g.fillRect(x, h - bh, bw, bh); x += bw + 2 + r() * 10; }
    for (let i = 0; i < 160; i++) { const x = r() * w, y = 58 + r() * 66, s = 2 + r() * 2.5; g.fillStyle = r() < 0.7 ? 'rgba(255,205,140,.85)' : 'rgba(210,225,255,.75)'; g.fillRect(x, y, s, s * 1.3); }
    g.fillStyle = 'rgba(255,255,255,.06)'; g.beginPath(); g.moveTo(w * 0.2, 0); g.lineTo(w * 0.32, 0); g.lineTo(w * 0.22, h); g.lineTo(w * 0.1, h); g.fill();
  });
  // a house front: two lit windows and a door
  T.houseWin = canvasTex(64, 32, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,196,120,.85)'; g.fillRect(8, 9, 12, 10); g.fillRect(44, 9, 12, 10); g.fillStyle = 'rgba(255,170,90,.35)'; g.fillRect(28, 12, 8, 20); });
  // road markings: a dashed centre line, two units a dash
  T.ballast = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#2a2b30'; g.fillRect(0, 0, w, h);
    const r = rand(5); for (let k = 0; k < 2600; k++) { const v = 30 + Math.floor(r() * 50); g.fillStyle = `rgb(${v + 6},${v + 4},${v})`; g.fillRect(r() * w, r() * h, 1.5, 1.5); }
  });
  T.ballast.wrapS = T.ballast.wrapT = THREE.RepeatWrapping;
  T.lanes = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#20242e'; g.fillRect(0, 0, w, h); g.fillStyle = '#efe2b4'; g.fillRect(0, h / 2 - 2.5, w * 0.5, 5); g.fillStyle = 'rgba(235,235,235,.75)'; g.fillRect(0, 5, w, 3); g.fillRect(0, h - 8, w, 3); });
  T.lanes.wrapS = THREE.RepeatWrapping;
  // a supermarket seen through its windows: shelves of colour under cool light
  T.aisles = canvasTex(256, 80, (g, w, h) => {
    g.fillStyle = '#e8eff4'; g.fillRect(0, 0, w, h);
    const r = rand(311), cols = ['#e01a22', '#f5b700', '#2a7de1', '#2fa84f', '#ff7a1a', '#ffffff', '#8a5cd0'];
    for (const y of [14, 34, 54]) { g.fillStyle = '#9aa6b2'; g.fillRect(0, y + 12, w, 2); for (let x = 2; x < w - 4;) { const bw = 3 + r() * 6; g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(x, y + 12 - (5 + r() * 6), bw, 5 + r() * 6); x += bw + 1; } }
    g.fillStyle = 'rgba(20,30,45,.75)'; for (let x = 0; x <= w; x += 64) g.fillRect(x - 1, 0, 3, h); g.fillRect(0, 0, w, 3);
  });
  // lettering for the places on the line
  const plate = (w, h, bg, fg, text, size, weight = 500, rule) => canvasTex(w, h, (g) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); if (rule) { g.fillStyle = rule; g.fillRect(0, h - 6, w, 6); } g.fillStyle = fg; g.font = `${weight} ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 1); });
  T.marathon = plate(512, 96, '#0e2a5c', '#ffffff', 'Brisbane Marathon', 50, 500, '#ff6319');
  T.finishStrip = plate(256, 48, '#d7263d', '#ffffff', 'Finish', 30, 500);
  T.fascia = plate(512, 64, '#0d1830', '#ffffff', 'Brisbane City FC', 40, 500, '#5fb8ea');
  T.scoreboard = plate(256, 96, '#05070c', '#ffd27a', 'Spencer Park', 34, 500);
  T.gb = canvasTex(1024, 160, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.font = `500 96px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Gallagher Bassett', w / 2, h / 2 + 4); });
  T.flag = canvasTex(96, 64, (g, w, h) => { g.fillStyle = '#0055a4'; g.fillRect(0, 0, w / 3, h); g.fillStyle = '#ffffff'; g.fillRect(w / 3, 0, w / 3, h); g.fillStyle = '#ef4135'; g.fillRect(2 * w / 3, 0, w / 3, h); });
  T.water = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = 'rgba(0,0,0,0)'; g.fillRect(0, 0, w, h);
    const rnd = rand(77);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(190,215,255,${0.08 + rnd() * 0.25})`; g.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 40, 1.5); }
  });
  T.water.wrapS = T.water.wrapT = THREE.RepeatWrapping;
  // One city block per tile: streets along two edges (they join up into a grid), lamps at each corner and midway.
  const BL = 256, ST = Math.round(256 * 1.1 / 7.5);
  T.streets = canvasTex(BL, BL, (g, w, h) => {
    const s = ST / 2;
    g.fillStyle = '#232a39'; g.fillRect(0, 0, w, h); // lots
    const rnd = rand(31);
    for (let k = 0; k < 900; k++) { const v = 26 + Math.floor(rnd() * 22); g.fillStyle = `rgba(${v + 4},${v + 8},${v + 10},.6)`; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 2 + rnd() * 5); }
    g.strokeStyle = 'rgba(255,255,255,.035)'; g.lineWidth = 1; // lot lines
    for (const f of [1 / 3, 2 / 3]) { g.beginPath(); g.moveTo(s + 6 + (w - 2 * s - 12) * f, s + 6); g.lineTo(s + 6 + (w - 2 * s - 12) * f, h - s - 6); g.stroke(); }
    g.beginPath(); g.moveTo(s + 6, h / 2); g.lineTo(w - s - 6, h / 2); g.stroke();
    g.fillStyle = '#2e3443'; // footpaths
    g.fillRect(s, s, w - 2 * s, 6); g.fillRect(s, h - s - 6, w - 2 * s, 6); g.fillRect(s, s, 6, h - 2 * s); g.fillRect(w - s - 6, s, 6, h - 2 * s);
    g.fillStyle = '#191d27'; // asphalt
    g.fillRect(0, 0, w, s); g.fillRect(0, h - s, w, s); g.fillRect(0, 0, s, h); g.fillRect(w - s, 0, s, h);
    // back streets: no painted markings, just a little wear down the middle
    g.fillStyle = 'rgba(40,44,54,.5)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h);
  });
  // street lighting: a soft, even wash along the footpaths, no spots
  T.streetLamps = canvasTex(BL, BL, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const s = ST / 2;
    for (const [x, y, ww, hh] of [[0, s - 3, w, 12], [0, h - s - 9, w, 12], [s - 3, 0, 12, h], [w - s - 9, 0, 12, h]]) {
      const gr = ww > hh ? g.createLinearGradient(0, y, 0, y + hh) : g.createLinearGradient(x, 0, x + ww, 0);
      gr.addColorStop(0, 'rgba(255,190,120,0)'); gr.addColorStop(0.5, 'rgba(255,190,120,.16)'); gr.addColorStop(1, 'rgba(255,190,120,0)');
      g.fillStyle = gr; g.fillRect(x, y, ww, hh);
    }
  });
  for (const k of ['streets', 'streetLamps']) { T[k].wrapS = T[k].wrapT = THREE.RepeatWrapping; T[k].repeat.set(900 / 7.5, 900 / 7.5); T[k].anisotropy = 8; }
  T.screens = [
    T.pitch,
    canvasTex(256, 160, (g, w, h) => { const c = ['#f2f2f2', '#f2e600', '#00e5f2', '#00d94a', '#e600e6', '#e60000', '#0000e6']; c.forEach((x, i) => { g.fillStyle = x; g.fillRect(i * w / 7, 0, w / 7 + 1, h * 0.7); }); g.fillStyle = '#111'; g.fillRect(0, h * 0.7, w, h * 0.3); }),
    canvasTex(256, 160, (g, w, h) => { g.fillStyle = '#0b1020'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = `700 54px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('MLS', w / 2, h / 2 - 10); g.font = `400 22px ${FONT}`; g.fillStyle = '#9fb3ff'; g.fillText('media rights after 2029', w / 2, h / 2 + 36); }),
  ];
  return T;
}

// The orange dot-matrix sign on the side of the lead car: it reads the next stop.
export function ledSign() {
  const tex = canvasTex(768, 96, () => {});
  const off = document.createElement('canvas'); off.width = 176; off.height = 18;
  tex.userData.draw = (text, color) => {
    const c = tex.userData.canvas, g = c.getContext('2d'), W = c.width, H = c.height;
    g.fillStyle = '#07080b'; g.fillRect(0, 0, W, H);
    // the line roundel
    g.fillStyle = color; g.beginPath(); g.arc(48, H / 2, 26, 0, Math.PI * 2); g.fill();
    // the words, rendered small then shown as LED dots
    const o = off.getContext('2d', { willReadFrequently: true }); o.clearRect(0, 0, off.width, off.height);
    o.fillStyle = '#fff'; o.font = `600 14px ${FONT}`; o.textBaseline = 'middle';
    o.fillText(text, 1, 10, off.width - 2);
    const px = o.getImageData(0, 0, off.width, off.height).data, P = 4, x0 = 96, y0 = (H - off.height * P) / 2;
    for (let y = 0; y < off.height; y++) for (let x = 0; x < off.width; x++) {
      const a = px[(y * off.width + x) * 4 + 3] / 255;
      g.fillStyle = a > 0.4 ? `rgba(255,${176 + 40 * a | 0},70,${0.55 + 0.45 * a})` : 'rgba(255,150,60,.06)';
      g.beginPath(); g.arc(x0 + x * P + P / 2, y0 + y * P + P / 2, P * 0.38, 0, Math.PI * 2); g.fill();
    }
    tex.needsUpdate = true;
  };
  return tex;
}

// The station board's own face, drawn at the sign's real proportions. Once the doors close it shows where the train is going.
export function boardTex(name, line, next, nextColor, cw, ch) {
  const k = Math.min(2, 1400 / Math.max(1, cw)), W = Math.max(64, Math.round(cw * k)), H = Math.max(64, Math.round(ch * k));
  return canvasTex(W, H, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#fff'; g.fillRect(0, 7 * k, W, 2 * k);
    const pad = 22 * k, size = Math.min(40, Math.max(28, cw * 0.075)) * k;
    g.textBaseline = 'alphabetic'; g.font = `500 ${size}px ${FONT}`; g.fillText(name, pad, 26 * k + size * 0.86);
    const bandY = 26 * k + size * 1.1 + 15 * k;
    g.fillStyle = '#f5f5f5'; g.fillRect(0, bandY, W, 6 * k);
    const ls = Math.min(24, Math.max(19, cw * 0.046)) * k;
    g.font = `500 ${ls}px ${FONT}`; g.fillStyle = '#fff';
    const words = line.split(' '); let ln = '', y = bandY + 6 * k + 18 * k + ls * 0.9;
    for (const wd of words) { const t = ln ? ln + ' ' + wd : wd; if (g.measureText(t).width > W - 2 * pad) { g.fillText(ln, pad, y); ln = wd; y += ls * 1.22; } else ln = t; }
    g.fillText(ln, pad, y);
    // next stop, along the bottom
    const by = H - 26 * k;
    g.fillStyle = nextColor; g.beginPath(); g.arc(pad + 11 * k, by - 9 * k, 11 * k, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#aeb8cc'; g.font = `400 ${15 * k}px ${FONT}`; g.fillText('Next stop', pad + 32 * k, by - 22 * k);
    g.fillStyle = nextColor; g.font = `500 ${26 * k}px ${FONT}`; g.fillText(next, pad + 32 * k, by + 4 * k);
  });
}

// An empty photo frame: the subject drawn in faint lines inside viewfinder marks (the same drawings as the page's placeholders).
export function photoPlaceholder(art) {
  return canvasTex(768, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#16203a'); gr.addColorStop(1, '#0c1324');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const k = w / 300; g.save(); g.scale(k, k); g.lineWidth = 2; g.strokeStyle = '#3a4a6e';
    const P = {
      pitch: ['M0 92H300', 'M150 92V200'], stadium: ['M0 150H300', 'M96 150V82H204V150', 'M96 82l14 16H190l14-16M110 98V150M190 98V150M120 98V150M140 98V150M160 98V150M180 98V150'],
      road: ['M60 200L130 96M240 200L170 96M150 200v-18M150 166v-16M150 136v-12', 'M104 96V40h92v56M104 52h92'],
      skyline: ['M0 160H300', 'M40 160V96h26v64M74 160V60h30v100M112 160V84h22v76M142 160V40h24v120M172 160V70h28v90M208 160V100h26v60M242 160V80h22v80', 'M154 40V22'],
    }[art] || [];
    for (const d of P) g.stroke(new Path2D(d));
    if (art === 'pitch') { g.beginPath(); g.ellipse(150, 128, 78, 24, 0, 0, Math.PI * 2); g.stroke(); }
    g.strokeStyle = '#e8edf6'; g.lineWidth = 2.5; g.stroke(new Path2D('M18 40V18H40M260 18H282V40M282 160V182H260M40 182H18V160'));
    g.lineWidth = 1.5; g.strokeRect(138, 88, 24, 24);
    g.restore();
  });
}

// An arrowhead of light for the track, pointing along +x.
export function arrowTex() {
  return canvasTex(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.shadowColor = '#fff';
    for (const [lw, al, bl] of [[22, 0.22, 18], [11, 1, 8]]) { c.lineWidth = lw; c.globalAlpha = al; c.shadowBlur = bl; c.beginPath(); c.moveTo(w * 0.36, h * 0.2); c.lineTo(w * 0.68, h * 0.5); c.lineTo(w * 0.36, h * 0.8); c.stroke(); }
  });
}
