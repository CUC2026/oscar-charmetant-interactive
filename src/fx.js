import * as THREE from 'three';

// Bursts of light: confetti, fireworks, steam, sparkles and camera flashes, all from one pool of points.
export function makeParticles(scene, dotTex, N = 1600) {
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N);
  const vel = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N), grav = new Float32Array(N), drag = new Float32Array(N), grow = new Float32Array(N), base = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: dotTex }, uScale: { value: 300 } },
    vertexShader: 'attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float uScale;\n' +
      'void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D map; varying vec3 vC; varying float vA;\n' +
      'void main(){ vec4 t = texture2D(map, gl_PointCoord); if (t.a * vA < 0.01) discard; gl_FragColor = vec4(vC, t.a * vA);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false; pts.renderOrder = 5;
  scene.add(pts);
  let next = 0, live = 0;
  const c = new THREE.Color();
  function emit(o) {
    for (let k = 0; k < o.count; k++) {
      const i = next; next = (next + 1) % N;
      const a = Math.random() * Math.PI * 2, e = (o.cone ?? 1) * (Math.random() * 2 - 1);
      const sp = o.speed * (0.4 + Math.random() * 0.8);
      const dir = o.dir || [0, 1, 0];
      vel[i * 3] = dir[0] * sp + Math.cos(a) * sp * (o.spread ?? 0.6);
      vel[i * 3 + 1] = dir[1] * sp + e * sp * (o.tall ?? 0.3);
      vel[i * 3 + 2] = dir[2] * sp + Math.sin(a) * sp * (o.spread ?? 0.6);
      pos[i * 3] = o.at.x + (Math.random() - 0.5) * (o.jitter || 0); pos[i * 3 + 1] = o.at.y; pos[i * 3 + 2] = o.at.z + (Math.random() - 0.5) * (o.jitter || 0);
      c.set(o.colors[Math.floor(Math.random() * o.colors.length)]).multiplyScalar(o.bright ?? 1.6);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      max[i] = life[i] = o.life * (0.7 + Math.random() * 0.6);
      base[i] = o.size * (0.7 + Math.random() * 0.6); grav[i] = o.gravity ?? -3; drag[i] = o.drag ?? 0.9; grow[i] = o.grow ?? 0;
    }
    live = Math.max(live, 1);
  }
  function update(dt, uScale) {
    mat.uniforms.uScale.value = uScale;
    if (!live) return;
    let any = 0;
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) { if (alpha[i] !== 0) { alpha[i] = 0; } continue; }
      any = 1;
      life[i] -= dt;
      const d = Math.pow(drag[i], dt * 10);
      vel[i * 3] *= d; vel[i * 3 + 1] = vel[i * 3 + 1] * d + grav[i] * dt; vel[i * 3 + 2] *= d;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      const k = Math.max(0, life[i] / max[i]);
      alpha[i] = Math.min(1, k * 1.6);
      size[i] = base[i] * (1 + grow[i] * (1 - k));
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.attributes.size.needsUpdate = true; geo.attributes.alpha.needsUpdate = true;
    if (!any) live = 0;
  }
  return { emit, update };
}

// Speed lines that stream past when the train is moving fast.
export function makeStreaks(scene, tex, count = 90) {
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.8, 0.9, 1).multiplyScalar(1.8), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, count);
  mesh.frustumCulled = false; mesh.renderOrder = 4;
  scene.add(mesh);
  const P = [];
  for (let i = 0; i < count; i++) {
    const side = Math.random() < 0.5 ? -1 : 1;
    P.push({ a: Math.random(), lat: side * (1.0 + Math.random() * 4.0), y: 0.12 + Math.random() * 1.6, k: 0.6 + Math.random() * 0.9, w: 0.018 + Math.random() * 0.022 });
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), N = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let travel = 0;
  function update(centre, T, speed, f) {
    mat.opacity = f * 0.55;
    mesh.visible = f > 0.02;
    if (!mesh.visible) return;
    travel += speed;
    N.crossVectors(T, up).normalize();
    m.makeBasis(T, up, N); q.setFromRotationMatrix(m);
    const span = 26;
    for (let i = 0; i < P.length; i++) {
      const o = P[i];
      let along = ((o.a * span - travel * o.k * 0.9) % span + span) % span - span * 0.55;
      p.copy(centre).addScaledVector(T, along).addScaledVector(N, o.lat); p.y = o.y;
      s.set((0.4 + 2.6 * f) * o.k, o.w, 1);
      m.compose(p, q, s); mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  return { update };
}

// Two ribbons of wind peeling off the back of the train.
export function makeTrails(scene, count = 2, len = 44) {
  const trails = [];
  for (let t = 0; t < count; t++) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(len * 2 * 3), col = new Float32Array(len * 2 * 3), idx = [];
    for (let i = 0; i < len - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    mesh.frustumCulled = false; mesh.renderOrder = 4;
    scene.add(mesh);
    trails.push({ mesh, pos, col, hist: [], geo });
  }
  const tint = new THREE.Color();
  function update(points, f, color) {
    tint.set(color).lerp(new THREE.Color(1, 1, 1), 0.65);
    trails.forEach((tr, k) => {
      tr.hist.unshift(points[k].clone());
      if (tr.hist.length > len) tr.hist.pop();
      tr.mesh.visible = f > 0.02;
      if (!tr.mesh.visible) return;
      for (let i = 0; i < len; i++) {
        const h = tr.hist[Math.min(i, tr.hist.length - 1)];
        const w = 0.045 * (1 - i / len) * (0.4 + f);
        tr.pos.set([h.x, h.y + w, h.z, h.x, h.y - w, h.z], i * 6);
        const a = (1 - i / len) * f * 0.9;
        for (let j = 0; j < 2; j++) tr.col.set([tint.r * a, tint.g * a, tint.b * a], i * 6 + j * 3);
      }
      tr.geo.attributes.position.needsUpdate = true; tr.geo.attributes.color.needsUpdate = true;
    });
  }
  return { update };
}

// Tiny synthesised sounds, only ever played straight after a tap.
let ac = null;
function audio() {
  try { if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); } if (ac && ac.state === 'suspended') ac.resume(); } catch (e) { ac = null; }
  return ac;
}
export function horn() {
  const a = audio(); if (!a) return;
  try {
    const t = a.currentTime, g = a.createGain(), f = a.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 1500;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.05); g.gain.setValueAtTime(0.08, t + 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
    for (const hz of [311.1, 369.9, 466.2]) { const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.connect(f); o.start(t); o.stop(t + 1); }
    f.connect(g); g.connect(a.destination);
  } catch (e) { /* sound is optional */ }
}
export function blip(kind) {
  const a = audio(); if (!a) return;
  try {
    const t = a.currentTime, g = a.createGain();
    g.connect(a.destination);
    if (kind === 'shutter') {
      const n = a.createBuffer(1, a.sampleRate * 0.08, a.sampleRate), d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
      const s = a.createBufferSource(); s.buffer = n; g.gain.value = 0.18; s.connect(g); s.start(t);
    } else {
      const o = a.createOscillator(); o.type = kind === 'kick' ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(kind === 'kick' ? 140 : 880, t); o.frequency.exponentialRampToValueAtTime(kind === 'kick' ? 45 : 1320, t + 0.12);
      g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(g); o.start(t); o.stop(t + 0.22);
    }
  } catch (e) { /* sound is optional */ }
}
