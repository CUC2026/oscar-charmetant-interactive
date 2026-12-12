// Sound for the ride, all made in the browser: an original lo-fi loop, the train (rumble, wind,
// rail joints, motor whine), its horn and the door chime. Nothing plays until someone turns sound on.

let ctx = null, master, music, sfx, noise, on = false, timer = 0;
const KEY = 'oc-sound';
const listeners = new Set();
export const isOn = () => on;
export const onChange = (fn) => { listeners.add(fn); fn(on); };

const BPM = 76, BEAT = 60 / BPM, SIX = BEAT / 4;
export const beat = () => (ctx && on ? (ctx.currentTime % (BEAT * 4)) / BEAT : (performance.now() / 1000) / BEAT);

function init() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  try { ctx = new AC(); } catch (e) { return false; }
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.2;
  master = ctx.createGain(); master.gain.value = 0; master.connect(comp); comp.connect(ctx.destination);
  // a warm, slightly dull top end for the music
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 3800; tone.Q.value = 0.5; tone.connect(master);
  music = ctx.createGain(); music.gain.value = 0.55; music.connect(tone);
  sfx = ctx.createGain(); sfx.gain.value = 0.9; sfx.connect(master);
  const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  noise = buf;
  buildTrain(); buildCrackle();
  return true;
}

// ---------- the music ----------
// Fmaj9, Em7, Dm9, Cmaj9: two bars each, 76 bpm, swung hats, soft boom-bap.
const CH = [
  { bass: 41, notes: [57, 60, 64, 67, 72] },
  { bass: 40, notes: [55, 59, 62, 64, 71] },
  { bass: 38, notes: [53, 57, 60, 64, 69] },
  { bass: 36, notes: [55, 59, 62, 64, 67] },
];
const PENT = [72, 74, 76, 79, 81, 84];
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
let step = 0, nextT = 0;

function env(g, t, a, peak, dec, end = 0.0005) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(end, t + a + dec); }
function keys(t, m, vel, dur) { // a soft electric piano: FM with a decaying bell
  const f = hz(m), car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
  car.type = 'sine'; mod.type = 'sine'; car.frequency.value = f; mod.frequency.value = f;
  mg.gain.setValueAtTime(f * 1.4 * vel, t); mg.gain.exponentialRampToValueAtTime(f * 0.15, t + 0.7);
  mod.connect(mg); mg.connect(car.frequency);
  env(g, t, 0.008, 0.085 * vel, dur); car.connect(g); g.connect(music);
  const tine = ctx.createOscillator(), tg = ctx.createGain(); tine.frequency.value = f * 4; env(tg, t, 0.002, 0.012 * vel, 0.35); tine.connect(tg); tg.connect(music);
  for (const o of [car, mod, tine]) { o.start(t); o.stop(t + dur + 0.1); }
}
function pad(t, notes, dur) {
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650; lp.connect(music);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.022, t + 1.6); g.gain.setValueAtTime(0.022, t + dur - 1.2); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6); g.connect(lp);
  for (const m of notes.slice(0, 3)) for (const det of [-7, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = det; o.connect(g); o.start(t); o.stop(t + dur + 0.7); }
}
function bass(t, m, dur) {
  const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
  o.type = 'triangle'; o.frequency.value = hz(m); lp.type = 'lowpass'; lp.frequency.value = 420;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.02); g.gain.exponentialRampToValueAtTime(0.05, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  o.connect(lp); lp.connect(g); g.connect(music); o.start(t); o.stop(t + dur + 0.05);
}
function kick(t) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
  env(g, t, 0.004, 0.3, 0.32); o.connect(g); g.connect(music); o.start(t); o.stop(t + 0.4);
}
function hit(t, type, gain, dur, freq, q = 0.8) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; s.playbackRate.value = 0.9 + Math.random() * 0.2; f.type = type; f.frequency.value = freq; f.Q.value = q;
  env(g, t, 0.002, gain, dur); s.connect(f); f.connect(g); g.connect(music); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
}
function snare(t) { hit(t, 'bandpass', 0.11, 0.18, 1700, 0.7); const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 190; env(g, t, 0.002, 0.05, 0.1); o.connect(g); g.connect(music); o.start(t); o.stop(t + 0.15); }
function hat(t, open) { hit(t, 'highpass', open ? 0.03 : 0.022, open ? 0.22 : 0.05, 7000, 0.5); }

function scheduleStep(s, t) {
  const bar = Math.floor(s / 16), inBar = s % 16, ch = CH[Math.floor(bar / 2) % 4];
  const swing = (s % 4 === 2) ? SIX * 0.28 : 0, tt = t + swing;
  if (inBar === 0 && bar % 2 === 0) { pad(t, ch.notes, BEAT * 8); }
  if (inBar === 0) ch.notes.forEach((m, i) => keys(t + i * 0.018 + Math.random() * 0.01, m, 0.75 + Math.random() * 0.2, BEAT * 3.2));
  if (inBar === 10 && Math.random() < 0.55) ch.notes.slice(1, 4).forEach((m, i) => keys(tt + i * 0.015, m, 0.45, BEAT * 1.6));
  if (s % 2 === 0 && inBar > 2 && Math.random() < 0.16) keys(tt, PENT[Math.floor(Math.random() * PENT.length)], 0.5 + Math.random() * 0.25, BEAT * 1.2);
  if (inBar === 0) bass(t, ch.bass, BEAT * 1.8);
  if (inBar === 8) bass(t, ch.bass + (Math.random() < 0.5 ? 7 : 0), BEAT * 1.4);
  if (inBar === 14 && Math.random() < 0.4) bass(tt, ch.bass + 12, BEAT * 0.5);
  if (inBar === 0 || inBar === 10 || (inBar === 7 && Math.random() < 0.3)) kick(tt);
  if (inBar === 4 || inBar === 12) snare(tt);
  if (s % 2 === 0) hat(tt, inBar === 14 && Math.random() < 0.5);
}
function pump() {
  if (!ctx || !on) return;
  while (nextT < ctx.currentTime + 0.18) { scheduleStep(step, nextT); nextT += SIX; step = (step + 1) % (16 * 8); }
}
function buildCrackle() { // the dust on an old record
  const len = ctx.sampleRate * 3, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() < 0.0006 ? (Math.random() * 2 - 1) * 0.9 : 0) + (Math.random() * 2 - 1) * 0.012;
  const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = buf; s.loop = true; hp.type = 'highpass'; hp.frequency.value = 900; g.gain.value = 0.22;
  s.connect(hp); hp.connect(g); g.connect(music); s.start();
}

// ---------- the train ----------
let rumbleG, windG, windF, whine, whineG, joint = 0, lastClack = 0;
function loopNoise(rate = 1) { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.start(); return s; }
function buildTrain() {
  const r = loopNoise(0.6), rl = ctx.createBiquadFilter(); rl.type = 'lowpass'; rl.frequency.value = 150; rl.Q.value = 0.8;
  rumbleG = ctx.createGain(); rumbleG.gain.value = 0; r.connect(rl); rl.connect(rumbleG); rumbleG.connect(sfx);
  const w = loopNoise(1), wb = ctx.createBiquadFilter(); wb.type = 'bandpass'; wb.frequency.value = 700; wb.Q.value = 0.6; windF = wb;
  windG = ctx.createGain(); windG.gain.value = 0; w.connect(wb); wb.connect(windG); windG.connect(sfx);
  whine = ctx.createOscillator(); whine.type = 'sawtooth'; whine.frequency.value = 90;
  const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 900; wf.Q.value = 6;
  whineG = ctx.createGain(); whineG.gain.value = 0; whine.connect(wf); wf.connect(whineG); whineG.connect(sfx); whine.start();
}
function clack(t, gain) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = 'bandpass'; f.frequency.value = 1900 + Math.random() * 500; f.Q.value = 1.2;
  env(g, t, 0.001, gain * 0.5, 0.05); s.connect(f); f.connect(g); g.connect(sfx); s.start(t, Math.random()); s.stop(t + 0.08);
  const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(50, t + 0.07);
  env(og, t, 0.002, gain * 0.7, 0.08); o.connect(og); og.connect(sfx); o.start(t); o.stop(t + 0.1);
}
// f: 0..1 how fast; speed in units a second; s where the train is on the line.
export function train(f, speed, s, active) {
  if (!ctx || !on) return;
  const t = ctx.currentTime, k = active ? 1 : 0, sp = Math.abs(speed);
  rumbleG.gain.setTargetAtTime(k * (0.012 + Math.min(1, sp / 14) * 0.5), t, 0.12);
  windG.gain.setTargetAtTime(k * f * f * 0.42, t, 0.15);
  windF.frequency.setTargetAtTime(500 + 1600 * f, t, 0.2);
  whine.frequency.setTargetAtTime(80 + Math.min(1, sp / 20) * 650, t, 0.25);
  whineG.gain.setTargetAtTime(k * Math.min(1, sp / 6) * 0.018, t, 0.2);
  // rail joints every 2.2 units: two clacks per joint, one for each wheel set
  const j = Math.floor(s / 2.2);
  if (active && j !== joint && sp > 0.6 && t - lastClack > 0.07) {
    const g = 0.12 + Math.min(1, sp / 16) * 0.3, gap = Math.min(0.25, 0.5 / Math.max(sp, 0.5));
    clack(t + 0.01, g); clack(t + 0.01 + gap, g * 0.85); lastClack = t;
  }
  joint = j;
}
// Wind over the glider: a rushing band of noise that swells with speed and gusts, a low buffet under it.
let glideG = null, glideF = null, glideL = null, glideOn = 0;
export function glide(level, gust = 0) {
  if (!ctx || !on) return;
  if (level < 0.002 && glideOn < 0.002) return;
  const t = ctx.currentTime;
  if (!glideG) {
    const a = loopNoise(0.9); glideF = ctx.createBiquadFilter(); glideF.type = 'bandpass'; glideF.Q.value = 0.5; glideF.frequency.value = 600;
    glideG = ctx.createGain(); glideG.gain.value = 0; a.connect(glideF); glideF.connect(glideG); glideG.connect(sfx);
    const b = loopNoise(0.35), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
    glideL = ctx.createGain(); glideL.gain.value = 0; b.connect(lp); lp.connect(glideL); glideL.connect(sfx);
  }
  const g = 0.5 + 0.5 * Math.sin(t * 0.7) * Math.sin(t * 1.9 + 1);
  glideG.gain.setTargetAtTime(level * (0.16 + 0.12 * g + gust * 0.15), t, 0.25);
  glideF.frequency.setTargetAtTime(500 + level * 900 + g * 500, t, 0.3);
  glideL.gain.setTargetAtTime(level * (0.25 + 0.2 * g), t, 0.3);
  glideOn = level;
}
export function horn(long = true) {
  if (!ctx || !on) return;
  if (window.__sndLog) window.__sndLog.push('horn' + (long ? ' long' : ''));
  const t = ctx.currentTime + 0.02, lp = ctx.createBiquadFilter(), g = ctx.createGain();
  lp.type = 'lowpass'; lp.frequency.value = 1500; lp.connect(g); g.connect(sfx);
  const blasts = long ? [[0, 0.42], [0.55, 1.05]] : [[0, 0.5]];
  g.gain.setValueAtTime(0.0001, t);
  for (const [a, d] of blasts) { g.gain.linearRampToValueAtTime(0.16, t + a + 0.05); g.gain.setValueAtTime(0.16, t + a + d - 0.12); g.gain.linearRampToValueAtTime(0.0001, t + a + d); }
  const end = t + blasts[blasts.length - 1][0] + blasts[blasts.length - 1][1] + 0.1;
  for (const fr of [349.2, 440]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; const v = ctx.createOscillator(), vg = ctx.createGain(); v.frequency.value = 5.5; vg.gain.value = 2.5; v.connect(vg); vg.connect(o.frequency); o.connect(lp); o.start(t); o.stop(end); v.start(t); v.stop(end); }
}
export function chime() { // the doors are closing
  if (!ctx || !on) return;
  if (window.__sndLog) window.__sndLog.push('chime');
  const t = ctx.currentTime + 0.02;
  [[659.3, 0], [523.3, 0.42]].forEach(([fr, d]) => { for (const [m, gain] of [[1, 0.09], [2.01, 0.025], [3.98, 0.008]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = fr * m; env(g, t + d, 0.004, gain, 1.3); o.connect(g); g.connect(sfx); o.start(t + d); o.stop(t + d + 1.4); } });
}
// Small sounds for taps on the models.
export function blip(kind) {
  if (!ctx || !on) return;
  const t = ctx.currentTime + 0.01;
  if (kind === 'stamp') { // an ink stamp on card: a dull thud and a little paper
    if (window.__sndLog) window.__sndLog.push('stamp');
    const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.08); env(g, t, 0.002, 0.3, 0.12); o.connect(g); g.connect(sfx); o.start(t); o.stop(t + 0.16);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gn = ctx.createGain(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.7; env(gn, t, 0.001, 0.12, 0.07); s.connect(f); f.connect(gn); gn.connect(sfx); s.start(t, Math.random()); s.stop(t + 0.1);
    return;
  }
  if (kind === 'shutter') { [0, 0.07].forEach(d => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = 'highpass'; f.frequency.value = 2500; env(g, t + d, 0.001, 0.2, 0.05); s.connect(f); f.connect(g); g.connect(sfx); s.start(t + d, Math.random()); s.stop(t + d + 0.08); }); return; }
  if (kind === 'kick') { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.1); env(g, t, 0.002, 0.25, 0.15); o.connect(g); g.connect(sfx); o.start(t); o.stop(t + 0.2); return; }
  if (kind === 'pop') { for (let k = 0; k < 3; k++) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = 'lowpass'; f.frequency.value = 900; const d = k * 0.12 + Math.random() * 0.05; env(g, t + d, 0.002, 0.18, 0.5); s.connect(f); f.connect(g); g.connect(sfx); s.start(t + d, Math.random()); s.stop(t + d + 0.6); } return; }
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(1320, t + 0.06); env(g, t, 0.004, 0.06, 0.16); o.connect(g); g.connect(sfx); o.start(t); o.stop(t + 0.2);
}

export function setSound(want) {
  if (want) {
    if (!init()) return;
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    if (!on) { nextT = ctx.currentTime + 0.08; step = 0; }
    on = true;
    master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(0.85, ctx.currentTime, 0.35);
    clearInterval(timer); timer = setInterval(pump, 30); pump();
  } else if (on) {
    on = false; clearInterval(timer);
    master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    setTimeout(() => { if (!on && ctx) ctx.suspend().catch(() => {}); }, 700);
  }
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) {}
  listeners.forEach(fn => fn(on));
}

// Wire every [data-sound] switch; bring sound back on the first touch if this visitor turned it on before.
export function wireSound() {
  const sync = (v) => document.querySelectorAll('[data-sound]').forEach(b => {
    b.setAttribute('aria-pressed', String(v));
    const l = b.querySelector('.snd-l'); if (l) l.textContent = v ? 'Sound on' : 'Play sound';
    if (b.classList.contains('snd')) b.setAttribute('aria-label', v ? 'Turn sound off' : 'Turn sound on');
  });
  onChange(sync);
  // a visitor who turned sound on before gets it back with their first tap or key (browsers only allow sound after one)
  const evs = ['pointerup', 'touchend', 'keydown'];
  const unwake = () => evs.forEach(n => removeEventListener(n, wake, true));
  const wake = (e) => {
    if (e.target.closest && e.target.closest('[data-sound]')) return;
    setSound(true);
    if (ctx) ctx.resume().then(() => { if (ctx.state === 'running') unwake(); }).catch(() => {});
  };
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-sound]'); if (b) { e.preventDefault(); unwake(); setSound(!on); } });
  let saved = null; try { saved = localStorage.getItem(KEY); } catch (e) {}
  if (saved === 'on') evs.forEach(n => addEventListener(n, wake, true));
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else if (on) ctx.resume().catch(() => {}); });
}
