import { say } from './lite.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Iron Man suit: press I and the armour flies in piece by piece, locks on, the faceplate snaps shut and
// the eyes light up. Space lifts off on boot and palm repulsors; fly the Hilltop, then come in for a
// three-point superhero landing. Local frame matches the student model: origin at the feet, facing +z.

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const rand = (a, b) => a + Math.random() * (b - a);
const easeOutBack = (k) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
const easeInCubic = (k) => k * k * k;
const hdr = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

const MAX_ALT = 900; // metres above the ground
const WALK = 4.4, STRIDE = 8.2; // armoured walking / running speed
const HOVER_MAX = 14, CRUISE = 42, AFTERBURNER = 95; // flight speeds, m/s
const VISOR_OPEN = -1.35;

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();
const _t = new THREE.Vector3(), _dir = new THREE.Vector3();
const Y_AXIS = new THREE.Vector3(0, 1, 0), Z_AXIS = new THREE.Vector3(0, 0, 1);

// ---------------------------------------------------------------- shaders

/** Additive repulsor flame: bright at the nozzle, soft at the edges, fading to nothing at the tip. */
function flameMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color }, uOpacity: { value: 1 } },
    vertexShader: /* glsl */ `
      varying float vAlong; varying float vRim;
      void main() {
        vAlong = 1.0 - uv.y;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vRim = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uOpacity; varying float vAlong; varying float vRim;
      void main() {
        // pow(0, y) is NaN on some GPU backends (and bloom smears a NaN into black blocks), so keep bases above 0
        float a = pow(clamp(vAlong, 1e-4, 1.0), 1.5) * pow(max(vRim, 1e-4), 1.3) * uOpacity;
        gl_FragColor = vec4(uColor * a, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

/** Translucent white shell that shows mostly at the silhouette: the transonic vapour cone. */
function vaporMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 } },
    vertexShader: /* glsl */ `
      varying float vAlong; varying float vRim;
      void main() {
        vAlong = 1.0 - uv.y;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vRim = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity; varying float vAlong; varying float vRim;
      void main() {
        float a = pow(max(1.0 - vRim, 1e-4), 1.6) * smoothstep(0.0, 0.25, vAlong) * pow(max(1.0 - vAlong, 1e-4), 0.8) * uOpacity;
        gl_FragColor = vec4(vec3(1.0), a);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}

// unit cone pointing down -y from its base at the origin
const FLAME_GEO = (() => { const g = new THREE.ConeGeometry(1, 1, 18, 1, true); g.rotateX(Math.PI); g.translate(0, -0.5, 0); return g; })();

function makeFlame(outer, core) {
  const g = new THREE.Group();
  const o = new THREE.Mesh(FLAME_GEO, flameMaterial(hdr(outer, 2.4)));
  const c = new THREE.Mesh(FLAME_GEO, flameMaterial(hdr(core, 3.4)));
  c.scale.set(0.45, 0.55, 0.45);
  g.add(o, c);
  g.userData = { o, c };
  g.visible = false;
  return g;
}

// ---------------------------------------------------------------- particles

/** A pool of soft round point sprites: exhaust sparks (additive) or smoke, dust and contrails (alpha). */
class Particles {
  constructor(scene, n, additive) {
    this.n = n; this.next = 0; this.live = 0;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.c = new Float32Array(n * 3);
    this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1);
    this.s0 = new Float32Array(n); this.s1 = new Float32Array(n); this.a0 = new Float32Array(n);
    this.drag = new Float32Array(n); this.grav = new Float32Array(n);
    this.size = new Float32Array(n); this.alpha = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    const attr = (name, arr, k) => g.setAttribute(name, new THREE.BufferAttribute(arr, k).setUsage(THREE.DynamicDrawUsage));
    attr('position', this.p, 3); attr('aSize', this.size, 1); attr('aAlpha', this.alpha, 1); attr('aColor', this.c, 3);
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 500 } },
      vertexShader: /* glsl */ `
        attribute float aSize; attribute float aAlpha; attribute vec3 aColor; uniform float uScale;
        varying float vA; varying vec3 vC;
        void main() {
          vA = aAlpha; vC = aColor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aAlpha > 0.0 ? aSize * uScale / max(0.5, -mv.z) : 0.0;
        }`,
      fragmentShader: additive
        ? /* glsl */ `varying float vA; varying vec3 vC;
          void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.0, 1.0, d)) * vA; gl_FragColor = vec4(vC * a, a); }`
        : /* glsl */ `varying float vA; varying vec3 vC;
          void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.25, 1.0, d)) * vA; if (a < 0.004) discard; gl_FragColor = vec4(vC, a); }`,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.visible = false;
    scene.add(this.points);
  }

  emit(x, y, z, vx, vy, vz, life, s0, s1, a0, col, drag = 0, grav = 0) {
    const i = this.next; this.next = (i + 1) % this.n;
    const k = i * 3;
    this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z;
    this.v[k] = vx; this.v[k + 1] = vy; this.v[k + 2] = vz;
    this.c[k] = col.r; this.c[k + 1] = col.g; this.c[k + 2] = col.b;
    this.life[i] = this.max[i] = life;
    this.s0[i] = s0; this.s1[i] = s1; this.a0[i] = a0; this.drag[i] = drag; this.grav[i] = grav;
    this.live = Math.max(this.live, 2);
  }

  update(dt, uScale) {
    if (!this.live) return;
    let alive = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      alive++;
      this.life[i] -= dt;
      const k = i * 3, dr = Math.max(0, 1 - this.drag[i] * dt);
      this.v[k] *= dr; this.v[k + 1] = this.v[k + 1] * dr + this.grav[i] * dt; this.v[k + 2] *= dr;
      this.p[k] += this.v[k] * dt; this.p[k + 1] += this.v[k + 1] * dt; this.p[k + 2] += this.v[k + 2] * dt;
      const t = 1 - Math.max(0, this.life[i]) / this.max[i];
      this.size[i] = lerp(this.s0[i], this.s1[i], 1 - (1 - t) * (1 - t));
      this.alpha[i] = this.life[i] > 0 ? this.a0[i] * Math.min(1, t * 10) * (1 - t) ** 1.3 : 0;
    }
    this.live = alive;
    this.points.visible = alive > 0;
    this.mat.uniforms.uScale.value = uScale;
    const a = this.geo.attributes;
    a.position.needsUpdate = a.aSize.needsUpdate = a.aAlpha.needsUpdate = a.aColor.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- audio

/** Procedural suit sounds: armour clanks, servo whine, repulsor roar and the sonic boom. */
class IronAudio {
  ctx() {
    if (this._ctx === undefined) { try { this._ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this._ctx = null; } }
    if (this._ctx?.state === 'suspended') this._ctx.resume();
    return this._ctx;
  }
  noise() {
    if (!this._noise) {
      const c = this._ctx, len = c.sampleRate * 2;
      this._noise = c.createBuffer(1, len, c.sampleRate);
      const d = this._noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return this._noise;
  }
  out(vol) { const g = this._ctx.createGain(); g.gain.value = vol; g.connect(this._ctx.destination); return g; }
  tone(dest, type, f0, f1, dur, vol, t) {
    const c = this._ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.02);
  }
  burst(dest, type, freq, q, dur, vol, t, f1 = freq) {
    const c = this._ctx, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    n.buffer = this.noise(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (f1 !== freq) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(f).connect(g).connect(dest); n.start(t, Math.random() * 1.5); n.stop(t + dur + 0.02);
  }
  clank(vol = 1, pitch = 1) {
    if (!this.ctx()) return;
    const t = this._ctx.currentTime, o = this.out(0.2 * vol);
    this.tone(o, 'triangle', 1650 * pitch, 1650 * pitch, 0.16, 0.3, t);
    this.tone(o, 'triangle', 2730 * pitch, 2730 * pitch, 0.09, 0.22, t);
    this.tone(o, 'sine', 190 * pitch, 60, 0.15, 0.9, t);
    this.burst(o, 'bandpass', 3200 * pitch, 1.5, 0.05, 0.8, t);
  }
  step() {
    if (!this.ctx()) return;
    const t = this._ctx.currentTime, o = this.out(0.09);
    this.tone(o, 'sine', 120, 50, 0.14, 1, t);
    this.burst(o, 'bandpass', 1400, 2, 0.05, 0.5, t);
  }
  servo(dur = 0.3) {
    if (!this.ctx()) return;
    const t = this._ctx.currentTime, o = this.out(0.05);
    const lp = this._ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1600; lp.connect(o);
    this.tone(lp, 'sawtooth', 240, 820, dur, 0.7, t);
  }
  charge() {
    if (!this.ctx()) return;
    const t = this._ctx.currentTime, o = this.out(0.035);
    this.tone(o, 'sine', 180, 1400, 1.8, 0.8, t);
    this.tone(o, 'sine', 360, 2800, 1.8, 0.25, t);
  }
  online() {
    if (!this.ctx()) return;
    const t = this._ctx.currentTime, o = this.out(0.05);
    for (const [i, f] of [[0, 880], [1, 1320], [2, 1760]]) this.tone(o, 'sine', f, f, 0.18, 0.6, t + i * 0.07);
  }
  whoosh() {
    if (!this.ctx()) return;
    const t = this._ctx.currentTime, o = this.out(0.3);
    this.burst(o, 'bandpass', 260, 0.8, 0.7, 1, t, 2200);
    this.tone(o, 'sine', 90, 40, 0.4, 0.6, t);
  }
  boom(vol = 1) {
    if (!this.ctx()) return;
    const t = this._ctx.currentTime, o = this.out(0.55 * vol);
    this.burst(o, 'lowpass', 220, 0.7, 1.4, 1, t, 60);
    this.tone(o, 'sine', 52, 26, 0.9, 0.9, t);
    this.burst(o, 'bandpass', 900, 0.6, 0.12, 0.6, t);
  }
  /** Continuous repulsor roar: low rumble plus a jet hiss that opens up with the afterburner. */
  thrust(level, boost) {
    if (!this.L) {
      if (level < 0.02 || !this.ctx()) return;
      const c = this._ctx, len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { last = (last + 0.035 * (Math.random() * 2 - 1)) / 1.035; d[i] = last * 3.4; }
      const rumble = c.createBufferSource(); rumble.buffer = buf; rumble.loop = true;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
      const hissSrc = c.createBufferSource(); hissSrc.buffer = this.noise(); hissSrc.loop = true;
      const hp = c.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 2600; hp.Q.value = 0.6;
      const hiss = c.createGain(); hiss.gain.value = 0;
      const master = c.createGain(); master.gain.value = 0;
      rumble.connect(lp).connect(master);
      hissSrc.connect(hp).connect(hiss).connect(master);
      master.connect(c.destination);
      rumble.start(); hissSrc.start();
      this.L = { lp, hp, hiss, master };
    }
    const t = this._ctx.currentTime, L = this.L;
    L.master.gain.setTargetAtTime(level * 0.24, t, 0.08);
    L.lp.frequency.setTargetAtTime(240 + level * 700 + (boost ? 900 : 0), t, 0.12);
    L.hp.frequency.setTargetAtTime(1800 + (boost ? 1800 : 0), t, 0.2);
    L.hiss.gain.setTargetAtTime(level * (boost ? 0.55 : 0.16), t, 0.12);
  }
  silence() { if (this.L) this.L.master.gain.setTargetAtTime(0, this._ctx.currentTime, 0.05); }
}

// ---------------------------------------------------------------- helmet HUD

const BOOT_LINES = [
  'ARMOR LOCK ........... OK',
  'ARC REACTOR .......... 100%',
  'REPULSORS ............ ONLINE',
  'FLIGHT STABILIZERS ... ONLINE',
  'TARGETING ............ CALIBRATED',
  'WELCOME TO THE HILLTOP',
];

class IronHud {
  constructor() {
    const el = document.createElement('div');
    el.id = 'ironHud';
    el.className = 'hidden';
    el.innerHTML = `
      <div class="ihVignette"></div>
      <div class="ihScan"></div>
      <div class="ihHorizon"><i></i><i class="l2"></i><i class="l3"></i></div>
      <svg class="ihRet" viewBox="-100 -100 200 200" aria-hidden="true">
        <circle r="38" />
        <circle r="62" class="dash" />
        <path d="M -92 0 L -72 0 M 72 0 L 92 0 M 0 -92 L 0 -72 M 0 72 L 0 92" />
        <path d="M -8 0 L 8 0 M 0 -8 L 0 8" class="fine" />
      </svg>
      <div class="ihGauge left"><b class="ihAlt">0</b><span>ALT · FT</span></div>
      <div class="ihGauge right"><b class="ihSpd">0</b><span>MPH</span></div>
      <div class="ihThr"><span>THRUST</span><div><i></i></div></div>
      <div class="ihMode">STANDBY</div>
      <div class="ihBoot"></div>`;
    (document.getElementById('hud') || document.body).appendChild(el);
    const q = (s) => el.querySelector(s);
    Object.assign(this, { el, alt: q('.ihAlt'), spd: q('.ihSpd'), thr: q('.ihThr i'), mode: q('.ihMode'), boot: q('.ihBoot'), horizon: q('.ihHorizon') });
    this.t = 0;
  }
  show(on) { this.el.classList.toggle('hidden', !on); }
  helmet(on) { this.el.classList.toggle('helmet', on); }
  bootUp() {
    this.boot.innerHTML = BOOT_LINES.map((l, i) => `<div style="animation-delay:${(i * 0.17).toFixed(2)}s">${l}</div>`).join('');
    for (const c of ['go', 'scan']) { this.el.classList.remove(c); void this.el.offsetWidth; this.el.classList.add(c); }
  }
  clearBoot() { this.boot.innerHTML = ''; this.el.classList.remove('go', 'scan'); }
  update(dt, d) {
    this.horizon.style.transform = `translateY(${(d.pitch * 220).toFixed(1)}px) rotate(${(-d.roll).toFixed(3)}rad)`;
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.08;
    this.alt.textContent = Math.max(0, Math.round(d.alt * 3.281)).toLocaleString('en-US');
    this.spd.textContent = Math.round(d.speed * 2.237);
    this.thr.style.width = `${Math.round(clamp(d.thrust, 0, 1) * 100)}%`;
    this.mode.textContent = d.mode;
    this.el.classList.toggle('burn', d.mode === 'AFTERBURNER');
  }
}

// ---------------------------------------------------------------- the armour

function buildSuit() {
  const red = new THREE.MeshStandardMaterial({ color: '#a3111b', roughness: 0.27, metalness: 0.68, envMapIntensity: 1.2 });
  const gold = new THREE.MeshStandardMaterial({ color: '#cf9a34', roughness: 0.24, metalness: 0.85, envMapIntensity: 1.2 });
  const dark = new THREE.MeshStandardMaterial({ color: '#2a2c32', roughness: 0.45, metalness: 0.7, envMapIntensity: 1.0 });
  const faceMat = new THREE.MeshLambertMaterial({ color: '#e5b590' });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#20252c', toneMapped: false });
  const reactorMat = new THREE.MeshBasicMaterial({ color: '#20252c', toneMapped: false });
  const bootJetMat = new THREE.MeshBasicMaterial({ color: '#20252c', toneMapped: false });
  const palmJetMat = new THREE.MeshBasicMaterial({ color: '#20252c', toneMapped: false });

  const root = new THREE.Group();
  const pivot = new THREE.Group(); pivot.position.y = 1; root.add(pivot); // centre of mass: flight pitch & roll turn about this
  const rig = new THREE.Group(); rig.position.y = -1; pivot.add(rig);
  const pieces = [];
  const rb = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002));
  /** An armour plate. order >= 0 makes it fly in during the suit-up (lower orders arrive first). */
  const part = (parent, geo, m, x, y, z, order = -1, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    parent.add(mesh);
    if (order >= 0) pieces.push({ mesh, order, home: mesh.position.clone(), homeQ: mesh.quaternion.clone(), from: new THREE.Vector3(), fromQ: new THREE.Quaternion(), t0: 0, dur: 0.5, locked: false });
    return mesh;
  };
  const glow = (parent, geo, m, x, y, z, rx = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z); mesh.rotation.set(rx, 0, rz);
    parent.add(mesh);
    return mesh;
  };

  // ----- legs: thigh, knee, shin, boot with a repulsor in the sole -----
  const legs = [], shins = [], bootFlames = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(s * 0.12, 0.92, 0); rig.add(leg); legs.push(leg);
    part(leg, rb(0.2, 0.42, 0.23, 0.07), red, 0, -0.22, 0, 2);
    part(leg, rb(0.12, 0.26, 0.035, 0.015), gold, 0, -0.2, 0.112, 2);
    part(leg, rb(0.035, 0.3, 0.16, 0.012), gold, s * 0.1, -0.22, 0, 2);
    const shin = new THREE.Group(); shin.position.y = -0.44; leg.add(shin); shins.push(shin);
    part(shin, new THREE.SphereGeometry(0.085, 14, 10), dark, 0, 0, 0, 1);
    part(shin, rb(0.13, 0.11, 0.05, 0.022), gold, 0, 0.01, 0.1, 1);
    part(shin, rb(0.18, 0.36, 0.21, 0.06), red, 0, -0.2, 0, 1);
    const boot = part(shin, rb(0.2, 0.12, 0.31, 0.045), red, 0, -0.42, 0.04, 0);
    const sole = new THREE.Mesh(rb(0.205, 0.035, 0.315, 0.012), dark); sole.position.y = -0.045; boot.add(sole);
    glow(boot, new THREE.CircleGeometry(0.055, 18), bootJetMat, 0, -0.064, -0.06, Math.PI / 2);
    const fl = makeFlame('#5aa8ff', '#fff1dc'); fl.position.set(0, -0.485, -0.02); shin.add(fl); bootFlames.push(fl);
  }

  // ----- torso: pelvis, belt, abs, chest with the arc reactor, back plate -----
  part(rig, rb(0.42, 0.17, 0.27, 0.06), red, 0, 0.93, 0, 3);
  part(rig, rb(0.445, 0.05, 0.285, 0.02), gold, 0, 1.0, 0, 3);
  part(rig, rb(0.36, 0.2, 0.24, 0.06), gold, 0, 1.12, 0.005, 4);
  part(rig, rb(0.52, 0.32, 0.32, 0.09), red, 0, 1.34, 0, 5);
  for (const s of [-1, 1]) part(rig, rb(0.16, 0.1, 0.03, 0.014), gold, s * 0.135, 1.43, 0.155, 5, 0, 0, s * 0.18);
  const back = part(rig, rb(0.44, 0.26, 0.07, 0.03), red, 0, 1.32, -0.16, 5);
  for (const s of [-1, 1]) glow(back, rb(0.1, 0.15, 0.03, 0.012), dark, s * 0.1, 0, -0.04);
  part(rig, rb(0.3, 0.05, 0.27, 0.02), gold, 0, 1.51, 0, 6);
  const reactorRing = part(rig, new THREE.TorusGeometry(0.058, 0.015, 10, 28), gold, 0, 1.38, 0.163, 6);
  glow(reactorRing, new THREE.CircleGeometry(0.052, 28), reactorMat, 0, 0, 0.003);

  // ----- arms: pauldron, gold upper arm, elbow, forearm, gauntlet with a palm repulsor -----
  const arms = [], fores = [], palmFlames = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 0.31, 1.44, 0); rig.add(arm); arms.push(arm);
    part(arm, rb(0.21, 0.15, 0.25, 0.065), red, s * 0.035, 0.0, 0, 7);
    part(arm, rb(0.145, 0.27, 0.16, 0.055), gold, 0, -0.17, 0, 8);
    const fore = new THREE.Group(); fore.position.y = -0.31; arm.add(fore); fores.push(fore);
    part(fore, new THREE.SphereGeometry(0.068, 12, 8), dark, 0, 0, 0, 9);
    part(fore, rb(0.155, 0.25, 0.175, 0.06), red, 0, -0.14, 0, 9);
    part(fore, rb(0.163, 0.05, 0.183, 0.02), gold, 0, -0.225, 0, 9);
    const hand = part(fore, rb(0.11, 0.12, 0.13, 0.04), red, 0, -0.32, 0.005, 10);
    glow(hand, new THREE.CircleGeometry(0.038, 16), palmJetMat, 0, -0.0615, 0, Math.PI / 2);
    const fl = makeFlame('#62b4ff', '#ffffff'); fl.position.set(0, -0.385, 0.005); fore.add(fl); palmFlames.push(fl);
  }

  // ----- helmet: the pilot's face, the red shell, and the gold faceplate on its hinge -----
  const head = new THREE.Group(); head.position.set(0, 1.52, 0); rig.add(head);
  part(head, rb(0.15, 0.08, 0.15, 0.03), dark, 0, 0.03, 0, 11);
  const shell = part(head, rb(0.32, 0.34, 0.26, 0.1), red, 0, 0.185, -0.04, 12);
  const face = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.22, 0.06), faceMat); face.position.set(0, -0.015, 0.135); shell.add(face);
  for (const s of [-1, 1]) glow(face, new THREE.BoxGeometry(0.04, 0.035, 0.01), dark, s * 0.06, 0.03, 0.031);
  for (const s of [-1, 1]) part(head, new THREE.CylinderGeometry(0.055, 0.055, 0.03, 20), gold, s * 0.162, 0.16, -0.03, 12, 0, 0, Math.PI / 2);
  const visor = new THREE.Group(); visor.position.set(0, 0.3, 0.02); head.add(visor);
  const plate = part(visor, rb(0.25, 0.26, 0.07, 0.035), gold, 0, -0.14, 0.11, 13);
  for (const s of [-1, 1]) glow(plate, new THREE.BoxGeometry(0.068, 0.021, 0.01), eyeMat, s * 0.056, 0.04, 0.036, 0, -s * 0.13);
  glow(plate, new THREE.BoxGeometry(0.08, 0.008, 0.006), dark, 0, -0.075, 0.036);
  part(visor, rb(0.27, 0.05, 0.09, 0.02), red, 0, -0.005, 0.11, 13); // brow piece over the faceplate

  return { root, pivot, rig, pieces, legs, shins, arms, fores, head, visor, faceMat, eyeMat, reactorMat, bootJetMat, palmJetMat, bootFlames, palmFlames, metals: [red, gold, dark] };
}

// ---------------------------------------------------------------- controller

const POSE_KEYS = ['pX', 'pY', 'pR', 'pZ', 'h', 'a0x', 'a0z', 'a1x', 'a1z', 'f0', 'f1', 'l0x', 'l0z', 'l1x', 'l1z', 's0', 's1'];
const blankPose = () => Object.fromEntries(POSE_KEYS.map((k) => [k, 0]));
// three-point superhero landing: right knee down, left fist to the ground, other arm swept back
const KNEEL = { pX: 0.7, pY: -0.5, pR: 0, pZ: 0, h: 0.25, a0x: 1.0, a0z: -0.65, a1x: -0.85, a1z: 0.1, f0: -0.25, f1: 0, l0x: -0.05, l0z: -0.08, l1x: -2.05, l1z: 0.1, s0: 0.92, s1: 2.12 };

export class IronSuit {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.R = buildSuit();
    this.mesh = this.R.root;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.light = new THREE.PointLight('#9fd2ff', 0, 14, 2);
    this.light.position.y = 0.4;
    this.mesh.add(this.light);

    this.state = 'off'; // off | suiting | ground | flying | landing | unsuiting
    this.t = 0; this.time = 0;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.yawRate = 0; this.roll = 0;
    this.grounded = true; this.phase = 0; this.lastStep = 0;
    this.thrust = 0; this.palm = 0; this.boosting = false; this.autoLand = false;
    this.helmetView = false; this.hideStudent = false; this.online = 0;
    this.camYaw = 0; this.camPitch = 0.2; this.camDist = 6; this.camDistS = 6; this.camH = 1.3; this.fov = 60; this.shake = 0;
    this.lookYaw = 0; this.lookPitch = 0;
    this.P = blankPose(); this.T = blankPose();
    this.emitAcc = 0; this.dustAcc = 0; this.trailAcc = 0;
    this.boomCool = 0; this.boomT = 9; this.shockT = 9;

    this.sparks = new Particles(scene, 420, true);
    this.smoke = new Particles(scene, 360, false);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 56), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    this.vapor = new THREE.Mesh(new THREE.ConeGeometry(1.15, 3.2, 32, 1, true), vaporMaterial());
    this.shock = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f2f6ff', transparent: true, opacity: 0, depthWrite: false }));
    for (const m of [this.ring, this.vapor, this.shock]) { m.visible = false; m.frustumCulled = false; scene.add(m); }

    this.audio = new IronAudio();
    this.hud = new IronHud();
    this.onEvent = null; // (type, info) => void, for NPC reactions
    this.C = { spark: hdr('#9fd0ff', 1.8), hot: hdr('#ffe2b0', 2.2), trail: new THREE.Color('#f4f7fb'), dust: new THREE.Color('#bdb39f'), smoke: new THREE.Color('#d9dde2') };
  }

  get active() { return this.state !== 'off'; }
  get flying() { return this.state === 'flying'; }
  altitude() { return this.pos.y - this.world.groundHeight(this.pos.x, this.pos.z); }
  floorAt(x, z, y) { return this.world.groundHeight(x, z, y + 0.6); }

  // ================================================================ suit up / suit down

  suitUp(player) {
    this.state = 'suiting'; this.t = 0;
    this.pos.copy(player.pos); this.vel.set(0, 0, 0);
    this.yaw = player.yaw; this.yawRate = 0; this.roll = 0;
    this.grounded = true; this.autoLand = false; this.helmetView = false; this.hud.helmet(false);
    this.hideStudent = false; this.online = 0; this.thrust = 0; this.palm = 0;
    this.R.faceMat.color.set(player.look?.skin || '#e5b590');
    this.R.visor.rotation.x = VISOR_OPEN;
    this.mesh.visible = true;
    this.P = blankPose();
    this.camYaw = player.camYaw; this.camPitch = player.camPitch; this.camDist = this.camDistS = player.camDist; this.camH = 1.5;
    for (const p of this.R.pieces) {
      // armour streaks in from all around and above, tumbling, then snaps into place
      const a = rand(0, Math.PI * 2);
      _dir.set(Math.cos(a), rand(0.35, 1.3), Math.sin(a)).normalize();
      p.from.copy(p.home).addScaledVector(_dir, rand(6, 13));
      p.fromQ.setFromEuler(new THREE.Euler(rand(-3, 3), rand(-3, 3), rand(-3, 3))).multiply(p.homeQ);
      p.t0 = 0.2 + p.order * 0.13 + rand(0, 0.08);
      p.dur = rand(0.48, 0.6);
      p.locked = false;
      p.mesh.visible = false;
    }
    this.suitEnd = Math.max(...this.R.pieces.map((p) => p.t0 + p.dur));
    this.visorAt = this.suitEnd + 0.2;
    this.hud.show(true); this.hud.clearBoot();
    this.audio.charge();
    this.onEvent?.('suitup');
  }

  suitDown() {
    this.state = 'unsuiting'; this.t = 0;
    this.vel.set(0, 0, 0); this.thrust = 0; this.palm = 0; this.autoLand = false;
    this.helmetView = false; this.hud.helmet(false); this.hud.clearBoot();
    this.hideStudent = false;
    for (const p of this.R.pieces) {
      const a = rand(0, Math.PI * 2);
      _dir.set(Math.cos(a), rand(0.6, 1.6), Math.sin(a)).normalize();
      p.from.copy(p.home).addScaledVector(_dir, rand(10, 18)); // here: where it flies off to
      p.fromQ.setFromEuler(new THREE.Euler(rand(-3, 3), rand(-3, 3), rand(-3, 3))).multiply(p.homeQ);
      p.t0 = 0.35 + (13 - p.order) * 0.07 + rand(0, 0.06);
      p.dur = rand(0.45, 0.6);
      p.mesh.visible = true;
      p.mesh.position.copy(p.home); p.mesh.quaternion.copy(p.homeQ);
    }
    this.suitEnd = Math.max(...this.R.pieces.map((p) => p.t0 + p.dur));
    this.audio.servo(0.3);
    this.onEvent?.('suitdown');
  }

  /** Remove the suit at once (title screen, teleports). */
  forceOff(player) {
    if (this.state === 'off') return;
    this.finishOff(player);
  }

  finishOff(player) {
    this.state = 'off';
    this.mesh.visible = false;
    for (const p of this.R.pieces) { p.mesh.visible = true; p.mesh.position.copy(p.home); p.mesh.quaternion.copy(p.homeQ); }
    this.thrust = this.palm = 0;
    this.audio.silence();
    this.hud.show(false);
    this.light.intensity = 0;
    for (const f of [...this.R.bootFlames, ...this.R.palmFlames]) f.visible = false;
    this.hideStudent = false;
    if (player) {
      player.pos.copy(this.pos);
      player.yaw = this.yaw;
      player.vel.set(0, 0); player.vel3.set(0, 0, 0); player.vy = 0; player.speed = 0; player.grounded = true;
      player.model.visible = true;
    }
  }

  // ================================================================ per-frame

  update(dt, input, camera, player) {
    this.t += dt; this.time += dt;
    this.boomCool -= dt;

    // no armour during tag: come down and step out
    if (player.noBike && (this.state === 'flying' || this.state === 'ground')) {
      if (this.state === 'flying') this.autoLand = true;
      else { this.suitDown(); player.ui?.banner('Armor off for tag', 'No suits, bikes or webs while you play'); }
    }

    if (this.state === 'suiting') this.updateSuiting(dt);
    else if (this.state === 'unsuiting') { if (this.updateUnsuiting(dt)) { this.finishOff(player); return; } }
    else if (this.state === 'ground') this.updateGround(dt, input, player);
    else if (this.state === 'flying') this.updateFlight(dt, input, player);
    else if (this.state === 'landing') this.updateLanding(dt, input);

    if (this.state === 'ground' || this.state === 'flying' || this.state === 'landing') {
      if (input.hit('KeyV')) { this.helmetView = !this.helmetView; this.hud.helmet(this.helmetView); }
    }

    this.applyPose(dt);
    this.placeModel();
    this.updateEffects(dt, camera);
    this.placeCamera(dt, input, camera, player);
    this.syncPlayer(player);
  }

  updateSuiting(dt) {
    const T = this.t;
    let clanked = false;
    for (const p of this.R.pieces) {
      const k = (T - p.t0) / p.dur;
      if (k < 0) { p.mesh.visible = false; continue; }
      p.mesh.visible = true;
      if (k >= 1) {
        p.mesh.position.copy(p.home); p.mesh.quaternion.copy(p.homeQ);
        if (!p.locked) {
          p.locked = true;
          if (!clanked) { this.audio.clank(0.8, rand(0.85, 1.2)); clanked = true; }
          p.mesh.getWorldPosition(_v);
          for (let i = 0; i < 5; i++) this.sparks.emit(_v.x, _v.y, _v.z, rand(-3, 3), rand(-1, 3), rand(-3, 3), rand(0.15, 0.3), 0.12, 0.02, 1, this.C.hot, 3, -9);
          if (p.order === 12) this.hideStudent = true; // helmet shell is on: the student is fully inside
        }
        continue;
      }
      const e = easeOutBack(k);
      p.mesh.position.lerpVectors(p.from, p.home, e);
      p.mesh.quaternion.slerpQuaternions(p.fromQ, p.homeQ, Math.min(1, k * 1.25));
      // each plate flies in on its own tiny thruster
      p.mesh.getWorldPosition(_v);
      this.sparks.emit(_v.x, _v.y, _v.z, rand(-0.4, 0.4), rand(-0.4, 0.4), rand(-0.4, 0.4), 0.22, 0.16, 0.03, 0.9, this.C.spark, 2);
    }
    // faceplate snaps shut, eyes and reactor power up, HUD boots
    const vk = clamp((T - this.visorAt) / 0.22, 0, 1);
    this.R.visor.rotation.x = lerp(VISOR_OPEN, 0, vk * vk);
    if (T >= this.visorAt && !this.visorSound) { this.visorSound = true; this.audio.servo(0.22); }
    if (vk >= 1 && this.online === 0) {
      this.online = 0.001;
      this.audio.clank(1.1, 0.8);
      this.audio.online();
      this.hud.bootUp();
    }
    if (this.online > 0) this.online = Math.min(1, this.online + dt * 2.5);
    if (T > this.visorAt + 0.9) {
      this.visorSound = false;
      this.state = 'ground'; this.t = 0;
      this.onEvent?.('online');
    }
  }

  updateUnsuiting() {
    const T = this.t;
    this.R.visor.rotation.x = lerp(0, VISOR_OPEN, smoothstep(T, 0, 0.25));
    this.online = Math.max(0, 1 - T * 4);
    let clanked = false;
    for (const p of this.R.pieces) {
      const k = (T - p.t0) / p.dur;
      if (k < 0) continue;
      if (k >= 1) { p.mesh.visible = false; continue; }
      if (!p.released) { p.released = true; if (!clanked) { this.audio.clank(0.5, rand(1.1, 1.4)); clanked = true; } }
      const e = easeInCubic(k);
      p.mesh.position.lerpVectors(p.home, p.from, e);
      p.mesh.quaternion.slerpQuaternions(p.homeQ, p.fromQ, e);
      p.mesh.getWorldPosition(_v);
      this.sparks.emit(_v.x, _v.y, _v.z, 0, -1, 0, 0.2, 0.15, 0.03, 0.8, this.C.spark, 2);
    }
    const done = T > this.suitEnd + 0.1;
    if (done) for (const p of this.R.pieces) p.released = false;
    return done;
  }

  // ---------------------------------------------------------------- walking in the armour

  updateGround(dt, input, player) {
    if (input.hit('KeyI')) { this.suitDown(); return; }
    let ix = 0, iz = 0;
    if (player.frozen <= 0) {
      if (input.down('KeyW', 'ArrowUp')) iz += 1;
      if (input.down('KeyS', 'ArrowDown')) iz -= 1;
      if (input.down('KeyA', 'ArrowLeft')) ix += 1;
      if (input.down('KeyD', 'ArrowRight')) ix -= 1;
      ix -= input.stick.x; iz -= input.stick.y;
    }
    const il = Math.min(1, Math.hypot(ix, iz));
    const sprint = input.down('ShiftLeft', 'ShiftRight') || Math.hypot(input.stick.x, input.stick.y) > 0.95;
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw), rx = Math.cos(this.camYaw), rz = -Math.sin(this.camYaw);
    let wx = 0, wz = 0;
    if (il > 0.01) {
      wx = fx * iz + rx * ix; wz = fz * iz + rz * ix;
      const l = Math.hypot(wx, wz); wx /= l; wz /= l;
      let d = Math.atan2(wx, wz) - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += clamp(d, -8 * dt, 8 * dt);
    }
    const max = (sprint ? STRIDE : WALK) * il;
    if (this.grounded) {
      const k = 1 - Math.exp(-7 * dt);
      this.vel.x += (wx * max - this.vel.x) * k; this.vel.z += (wz * max - this.vel.z) * k;
    } else { this.vel.x += wx * 6 * dt; this.vel.z += wz * 6 * dt; }

    const steps = Math.min(10, Math.ceil((Math.hypot(this.vel.x, this.vel.z) * dt) / 0.3) || 1);
    for (let s = 0; s < steps; s++) {
      const ox = this.pos.x, oz = this.pos.z;
      this.pos.x += (this.vel.x * dt) / steps; this.pos.z += (this.vel.z * dt) / steps;
      this.world.collide(this.pos, 0.42);
      if (this.world.groundHeight(this.pos.x, this.pos.z, this.pos.y) > this.pos.y + 0.65) { this.pos.x = ox; this.pos.z = oz; }
    }
    const gh = this.world.groundHeight(this.pos.x, this.pos.z, this.pos.y);
    if (this.grounded && this.pos.y - gh < 0.65) { this.pos.y = gh; this.vel.y = 0; }
    else {
      this.grounded = false;
      this.vel.y -= 21 * dt;
      this.pos.y += this.vel.y * dt;
      if (this.pos.y <= gh) {
        const impact = this.vel.y;
        this.pos.y = gh; this.vel.y = 0; this.grounded = true;
        if (impact < -11) { this.heroLanding(); return; }
        this.audio.step();
      }
    }
    if (input.hit('Space') && player.frozen <= 0) this.takeOff();
  }

  takeOff() {
    this.state = 'flying'; this.t = 0;
    this.grounded = false;
    this.vel.y = Math.max(this.vel.y, 10);
    this.thrust = 1.1; this.palm = 0.8;
    this.liftGrace = 0.5;
    this.audio.whoosh();
    this.shake = Math.max(this.shake, 0.25);
    const gh = this.world.groundHeight(this.pos.x, this.pos.z, this.pos.y);
    if (this.pos.y - gh < 1) this.dustRing(gh, 22, 7);
    this.onEvent?.('takeoff');
  }

  // ---------------------------------------------------------------- flight

  updateFlight(dt, input, player) {
    this.liftGrace -= dt;
    let fwd = 0, turn = 0, lift = 0;
    if (input.down('KeyW', 'ArrowUp')) fwd += 1;
    if (input.down('KeyS', 'ArrowDown')) fwd -= 1;
    if (input.down('KeyA', 'ArrowLeft')) turn += 1;
    if (input.down('KeyD', 'ArrowRight')) turn -= 1;
    if (input.down('Space')) lift += 1;
    if (input.down('KeyQ', 'ControlLeft', 'ControlRight')) lift -= 1;
    fwd -= input.stick.y; turn -= input.stick.x;
    fwd = clamp(fwd, -1, 1); turn = clamp(turn, -1, 1);
    if (input.hit('KeyI')) {
      this.autoLand = !this.autoLand;
      if (this.autoLand) player.ui?.banner('Coming in to land', say('Press I again (or Space) to keep flying', 'Tap Up to keep flying'));
    }
    if (this.autoLand) { fwd = 0; turn *= 0.3; if (input.hit('Space') && !player.noBike) this.autoLand = false; else lift = -1; }
    const boost = input.down('ShiftLeft', 'ShiftRight') && fwd > 0;

    const hs = Math.hypot(this.vel.x, this.vel.z);
    const turnRate = lerp(2.1, 1.05, smoothstep(hs, 12, 70));
    this.yawRate = damp(this.yawRate, turn * turnRate, 4, dt);
    this.yaw += this.yawRate * dt;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);

    // horizontal: thrust along the heading; momentum carries when you let go
    const maxH = boost ? AFTERBURNER : fwd > 0 ? CRUISE : HOVER_MAX;
    const wantX = fx * fwd * maxH * (fwd < 0 ? 0.3 : 1), wantZ = fz * fwd * maxH * (fwd < 0 ? 0.3 : 1);
    const rateH = fwd > 0 ? (boost ? 1.5 : 1.1) : fwd < 0 ? 2.2 : 0.75;
    const kH = 1 - Math.exp(-rateH * dt);
    this.vel.x += (wantX - this.vel.x) * kH; this.vel.z += (wantZ - this.vel.z) * kH;
    if (fwd > 0 && hs > 2) {
      // carve: swing the existing velocity round toward the heading so turns arc instead of skid
      const sp = Math.hypot(this.vel.x, this.vel.z), k = 1 - Math.exp(-2.6 * dt);
      let vx = this.vel.x / sp + (fx - this.vel.x / sp) * k, vz = this.vel.z / sp + (fz - this.vel.z / sp) * k;
      const l = Math.hypot(vx, vz) || 1; vx /= l; vz /= l;
      this.vel.x = vx * sp; this.vel.z = vz * sp;
    }

    // vertical: hold altitude when idle (a gentle hover bob), climb/dive harder at speed
    const floor0 = this.floorAt(this.pos.x, this.pos.z, this.pos.y);
    const alt = this.pos.y - this.world.groundHeight(this.pos.x, this.pos.z);
    let wantVy = lift > 0 ? (boost ? 24 : 14) + hs * 0.22 : lift < 0 ? -(16 + hs * 0.3) : 0;
    if (!lift && hs < 5 && this.pos.y - floor0 > 2) wantVy += Math.sin(this.time * 1.8) * 0.35;
    if (this.autoLand) wantVy = -clamp((this.pos.y - floor0) * 1.1, 13, 45); // come in hot for the three-point landing
    if (alt > MAX_ALT && wantVy > 0) wantVy = 0;
    if (alt > MAX_ALT + 8) wantVy = -6;
    this.vel.y = damp(this.vel.y, wantVy, lift || this.autoLand ? 2.8 : 3.4, dt);
    this.lastLift = lift;

    // integrate with collision against buildings, landmarks and trees
    const speed = this.vel.length();
    const steps = Math.max(1, Math.min(14, Math.ceil((speed * dt) / 0.8)));
    let touched = false, impactVy = 0;
    for (let s = 0; s < steps; s++) {
      this.pos.addScaledVector(this.vel, dt / steps);
      _v.set(this.pos.x, this.pos.y + 0.4, this.pos.z);
      const bx = _v.x, bz = _v.z;
      if (this.world.collide(_v, 0.6)) {
        let nx = _v.x - bx, nz = _v.z - bz;
        const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
        const into = this.vel.x * nx + this.vel.z * nz;
        if (into < 0) {
          if (into < -22) this.wallHit(-into, nx, nz);
          this.vel.x -= nx * into * 1.15; this.vel.z -= nz * into * 1.15;
          this.vel.x *= 0.75; this.vel.z *= 0.75;
        }
        this.pos.x = _v.x; this.pos.z = _v.z;
      }
      const floor = this.floorAt(this.pos.x, this.pos.z, this.pos.y);
      if (this.pos.y < floor) {
        this.pos.y = floor; touched = true;
        if (this.vel.y < 0) { impactVy = Math.min(impactVy, this.vel.y); this.vel.y = 0; }
      }
    }
    const hs2 = Math.hypot(this.vel.x, this.vel.z);
    if (touched && this.liftGrace <= 0 && lift <= 0 && hs2 < 24) { this.land(impactVy, hs2); return; }

    // attitude
    this.roll = damp(this.roll, clamp(-this.yawRate * lerp(0.35, 0.6, smoothstep(hs2, 10, 60)), -0.9, 0.9), 4, dt);
    this.boosting = boost;
    const want = this.autoLand ? 0.9 : 0.42 + 0.3 * Math.max(0, fwd) + 0.25 * Math.max(0, lift) + (boost ? 0.55 : 0) - 0.15 * Math.max(0, -lift);
    this.thrust = damp(this.thrust, want, 6, dt);
    this.palm = damp(this.palm, this.autoLand ? 0.6 : 0.5 + 0.25 * Math.max(0, fwd) + (boost ? 0.45 : 0), 6, dt);

    // sonic boom: punch through with the afterburner
    if (boost && speed > 72 && this.boomCool <= 0) this.sonicBoom();
    if (!boost && speed < 60) this.boomCool = Math.min(this.boomCool, 0.5);
  }

  land(impactVy, hs) {
    this.vel.set(0, 0, 0);
    this.autoLand = false;
    this.grounded = true;
    if (impactVy < -9 || hs > 12) this.heroLanding();
    else {
      this.state = 'ground'; this.t = 0;
      this.audio.clank(0.6, 0.7);
      this.dustRing(this.pos.y, 14, 4);
      this.onEvent?.('land', { hero: false });
    }
  }

  heroLanding() {
    this.state = 'landing'; this.t = 0;
    this.vel.set(0, 0, 0); this.grounded = true;
    this.shake = 1.1;
    this.audio.boom(0.75);
    this.audio.clank(1.2, 0.6);
    this.dustRing(this.pos.y, 36, 11);
    this.shock.position.set(this.pos.x, this.pos.y + 0.06, this.pos.z);
    this.shockT = 0;
    // sparks off the fist and knee
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    for (let i = 0; i < 26; i++) this.sparks.emit(this.pos.x + fx * 0.3, this.pos.y + 0.08, this.pos.z + fz * 0.3, rand(-6, 6), rand(1, 6), rand(-6, 6), rand(0.2, 0.5), 0.14, 0.02, 1, this.C.hot, 1.5, -14);
    this.onEvent?.('land', { hero: true });
  }

  updateLanding(dt, input) {
    this.thrust = damp(this.thrust, 0, 8, dt); this.palm = damp(this.palm, 0, 8, dt);
    if (this.t > 0.35 && input.hit('Space')) { this.takeOff(); return; }
    if (this.t > 1.4) { this.state = 'ground'; this.t = 0; }
  }

  wallHit(speed, nx, nz) {
    this.shake = Math.max(this.shake, Math.min(1, speed / 50));
    this.audio.clank(Math.min(1.4, speed / 30), 0.7);
    const x = this.pos.x - nx * 0.6, z = this.pos.z - nz * 0.6, y = this.pos.y + 1;
    for (let i = 0; i < 20; i++) this.sparks.emit(x, y, z, nx * rand(2, 8) + rand(-3, 3), rand(-2, 5), nz * rand(2, 8) + rand(-3, 3), rand(0.2, 0.45), 0.12, 0.02, 1, this.C.hot, 1.5, -12);
  }

  sonicBoom() {
    this.boomCool = 4;
    this.boomT = 0;
    _dir.copy(this.vel).normalize();
    this.ring.position.copy(this.pos).add(_v.set(0, 1, 0)).addScaledVector(_dir, 1.5);
    this.ring.quaternion.setFromUnitVectors(Z_AXIS, _dir);
    this.boomDir = _dir.clone();
    this.audio.boom(1);
    this.shake = Math.max(this.shake, 0.6);
    this.onEvent?.('boom');
  }

  dustRing(y, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.1, 0.1), sp = speed * rand(0.6, 1.1);
      this.smoke.emit(this.pos.x + Math.cos(a) * 0.5, y + 0.15, this.pos.z + Math.sin(a) * 0.5, Math.cos(a) * sp, rand(0.3, 1.4), Math.sin(a) * sp,
        rand(0.8, 1.4), 0.6, rand(2.2, 3.4), 0.45, this.C.dust, 2.4, 0.4);
    }
  }

  // ================================================================ pose & model

  applyPose(dt) {
    const T = this.T, P = this.P, st = this.state;
    for (const k of POSE_KEYS) T[k] = 0;
    T.a0z = -0.12; T.a1z = 0.12; T.f0 = T.f1 = -0.2; T.l0z = -0.03; T.l1z = 0.03;
    let rate = 9;
    const hs = Math.hypot(this.vel.x, this.vel.z);

    if (st === 'suiting' || st === 'unsuiting') {
      T.a0z = -0.45; T.a1z = 0.45; T.f0 = T.f1 = -0.06; T.l0z = -0.07; T.l1z = 0.07; rate = 6;
    } else if (st === 'ground' || st === 'landing') {
      if (!this.grounded) {
        T.a0x = T.a1x = -0.5; T.a0z = -0.5; T.a1z = 0.5; T.l0x = -0.5; T.s0 = 0.8; T.l1x = 0.2; T.s1 = 0.4;
      } else {
        // heavy armoured stride with a metal footfall on each step
        const amt = Math.min(1, hs / WALK);
        this.phase += dt * (hs > 0.2 ? 2.2 + hs * 1.0 : 0);
        const s = Math.sin(this.phase), sw = (0.2 + 0.38 * amt) * Math.min(1, hs * 1.5);
        T.l0x = s * sw; T.l1x = -s * sw;
        T.s0 = Math.max(0, s) * sw * 1.3; T.s1 = Math.max(0, -s) * sw * 1.3;
        T.a0x = -s * sw * 0.7; T.a1x = s * sw * 0.7; T.f0 = T.f1 = -0.3 - amt * 0.2;
        T.pY = -Math.abs(Math.cos(this.phase)) * 0.035 * amt;
        T.pX = amt * 0.09 + (hs > STRIDE * 0.8 ? 0.06 : 0);
        if (hs > 1 && Math.sign(s) !== this.lastStep) { this.lastStep = Math.sign(s); this.audio.step(); }
      }
      if (st === 'landing') {
        const k = this.t, w = smoothstep(k, 0, 0.09) * (1 - smoothstep(k, 0.85, 1.35));
        for (const key of POSE_KEYS) T[key] = lerp(T[key], KNEEL[key], w);
        if (k > 0.5) T.h = lerp(T.h, -0.3, w); // the look up
        rate = k < 0.12 ? 40 : 7;
      }
    } else if (st === 'flying') {
      // hover: upright, arms out and down with palms to the ground. flight: horizontal, arms back along the body
      const f = smoothstep(hs, 5, 24), b = this.boosting ? 1 : 0;
      const climb = clamp(Math.atan2(this.vel.y, Math.max(hs, 4)), -1.0, 1.15);
      const fwdV = this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw);
      T.pX = f * (1.4 + b * 0.08 - climb) + (1 - f) * clamp(fwdV * 0.035, -0.25, 0.3) - (1 - f) * clamp(this.vel.y * 0.01, -0.1, 0.1);
      T.pR = f * this.roll;
      T.pZ = (1 - f) * this.roll * 0.6;
      T.h = -f * (1.15 - Math.max(0, climb) * 0.25);
      T.a0x = T.a1x = lerp(0.12, -0.14, f);
      T.a0z = -lerp(0.38, 0.22 - b * 0.1, f); T.a1z = -T.a0z;
      T.f0 = T.f1 = lerp(-0.2, -0.03, f);
      const bob = Math.sin(this.time * 2.1);
      T.l0x = lerp(-0.08 + bob * 0.05, 0.05, f); T.l1x = lerp(0.05 - bob * 0.05, 0.05, f);
      T.s0 = lerp(0.24, 0.03, f); T.s1 = lerp(0.12, 0.03, f);
      T.l0z = -lerp(0.06, 0.02, f); T.l1z = -T.l0z;
      if (this.t < 0.35) { T.s0 = T.s1 = 0.55 * (1 - this.t / 0.35); T.pY = -0.1 * (1 - this.t / 0.35); } // launch crouch
      rate = 6;
    }
    for (const k of POSE_KEYS) P[k] = damp(P[k], T[k], rate, dt);

    const R = this.R;
    R.pivot.position.y = 1 + P.pY;
    R.pivot.rotation.set(P.pX, P.pR, P.pZ);
    R.head.rotation.x = P.h;
    R.arms[0].rotation.set(P.a0x, 0, P.a0z); R.arms[1].rotation.set(P.a1x, 0, P.a1z);
    R.fores[0].rotation.x = P.f0; R.fores[1].rotation.x = P.f1;
    R.legs[0].rotation.set(P.l0x, 0, P.l0z); R.legs[1].rotation.set(P.l1x, 0, P.l1z);
    R.shins[0].rotation.x = P.s0; R.shins[1].rotation.x = P.s1;
  }

  placeModel() {
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.set(0, this.yaw, 0);
    // metals reflect the live sky at full strength (the scene-wide environment is dimmed for buildings)
    const env = this.scene.environment;
    for (const m of this.R.metals) if (m.envMap !== env) { if (!m.envMap) m.needsUpdate = true; m.envMap = env; }
  }

  // ================================================================ effects

  updateEffects(dt, camera) {
    const R = this.R, on = this.online, st = this.state;
    const powered = st === 'flying' || st === 'landing';
    if (!powered) { this.thrust = damp(this.thrust, 0, 10, dt); this.palm = damp(this.palm, 0, 10, dt); }

    // glows: eyes, arc reactor, repulsor discs
    const pulse = 1 + Math.sin(this.time * 3.2) * 0.12;
    R.eyeMat.color.setRGB(0.12, 0.13, 0.15).lerp(_c.setRGB(2.4, 2.9, 3.4), on);
    R.reactorMat.color.setRGB(0.15, 0.2, 0.25).lerp(_c.setRGB(1.9 * pulse, 2.6 * pulse, 3.2 * pulse), on);
    R.bootJetMat.color.setRGB(0.12, 0.13, 0.15).lerp(_c.setRGB(1.2, 1.9, 3.0), clamp(on * (0.15 + this.thrust * 1.2), 0, 1.4));
    R.palmJetMat.color.setRGB(0.12, 0.13, 0.15).lerp(_c.setRGB(1.2, 1.9, 3.0), clamp(on * (0.15 + this.palm * 1.2), 0, 1.4));

    // flames
    const flick = () => 0.82 + Math.random() * 0.3;
    const setFlame = (fl, power, len, r) => {
      fl.visible = power > 0.03;
      if (!fl.visible) return;
      fl.scale.set(r * (0.8 + power * 0.4), len * power * flick(), r * (0.8 + power * 0.4));
      fl.userData.o.material.uniforms.uOpacity.value = Math.min(1, power * 1.1);
      fl.userData.c.material.uniforms.uOpacity.value = Math.min(1, power * 1.3);
    };
    for (const fl of R.bootFlames) setFlame(fl, this.thrust, 1.35 + (this.boosting ? 0.8 : 0), 0.07);
    for (const fl of R.palmFlames) setFlame(fl, this.palm, 0.85 + (this.boosting ? 0.45 : 0), 0.05);
    this.light.intensity = (this.thrust + this.palm * 0.6) * 5;

    // exhaust: sparks from every nozzle, vapour trails at speed, rotor-wash dust near the ground
    const speed = this.vel.length();
    if (powered && this.thrust > 0.08) {
      this.emitAcc += dt * 60 * this.thrust;
      const n = Math.floor(this.emitAcc); this.emitAcc -= n;
      const nozzles = [...R.bootFlames, ...R.palmFlames];
      for (let i = 0; i < n; i++) {
        const fl = nozzles[i % 4];
        if (!fl.visible) continue;
        fl.getWorldPosition(_v); _d.set(0, -1, 0).applyQuaternion(fl.getWorldQuaternion(_q));
        const sp = rand(7, 13) + this.thrust * 6;
        this.sparks.emit(_v.x, _v.y, _v.z, this.vel.x * 0.85 + _d.x * sp + rand(-0.6, 0.6), this.vel.y * 0.85 + _d.y * sp + rand(-0.6, 0.6), this.vel.z * 0.85 + _d.z * sp + rand(-0.6, 0.6),
          rand(0.08, 0.18), 0.26, 0.05, 0.85, this.C.spark, 1.5);
      }
      if (speed > 34) {
        this.trailAcc += dt * clamp((speed - 34) * 0.9, 0, 50);
        const m = Math.floor(this.trailAcc); this.trailAcc -= m;
        for (let i = 0; i < m; i++) {
          const fl = R.bootFlames[i % 2];
          fl.getWorldPosition(_v);
          this.smoke.emit(_v.x, _v.y, _v.z, this.vel.x * 0.04, this.vel.y * 0.04 + 0.3, this.vel.z * 0.04, rand(1.2, 1.8), 0.35, rand(1.8, 2.8), 0.3 * clamp((speed - 34) / 30, 0, 1), this.C.trail, 0.6, 0.15);
        }
      }
      const gh = this.world.groundHeight(this.pos.x, this.pos.z, this.pos.y + 0.6), h = this.pos.y - gh;
      if (h < 8 && st === 'flying') {
        this.dustAcc += dt * 45 * (1 - h / 8) * this.thrust;
        const m = Math.floor(this.dustAcc); this.dustAcc -= m;
        for (let i = 0; i < m; i++) {
          const a = rand(0, Math.PI * 2), sp = rand(5, 10) * (1.2 - h / 8);
          this.smoke.emit(this.pos.x + Math.cos(a) * 0.6, gh + 0.15, this.pos.z + Math.sin(a) * 0.6, Math.cos(a) * sp, rand(0.2, 1.2), Math.sin(a) * sp,
            rand(0.7, 1.2), 0.5, rand(1.8, 3.0), 0.32 * (1 - h / 8), this.C.dust, 2.2, 0.3);
        }
      }
    }

    // sonic boom ring + vapour cone
    this.boomT += dt;
    const bk = this.boomT / 0.7;
    this.ring.visible = bk < 1;
    if (this.ring.visible) {
      const s = 1.2 + this.boomT * 26;
      this.ring.scale.set(s, s, s);
      this.ring.material.opacity = 0.65 * (1 - bk) ** 1.5;
    }
    const vk = this.boomT / 0.9;
    this.vapor.visible = vk < 1 && this.state === 'flying';
    if (this.vapor.visible) {
      _dir.copy(this.vel).normalize();
      this.vapor.quaternion.setFromUnitVectors(Y_AXIS, _dir);
      this.vapor.position.copy(this.pos).add(_v.set(0, 1, 0)).addScaledVector(_dir, -0.4);
      const s = 1 + vk * 0.5;
      this.vapor.scale.set(s, 1 + vk * 0.3, s);
      this.vapor.material.uniforms.uOpacity.value = 0.75 * Math.sin(Math.min(1, vk * 4) * Math.PI / 2) * (1 - vk);
    }
    // landing shockwave
    this.shockT += dt;
    const sk = this.shockT / 0.55;
    this.shock.visible = sk < 1;
    if (this.shock.visible) {
      const s = 0.8 + this.shockT * 18;
      this.shock.scale.set(s, 1, s);
      this.shock.material.opacity = 0.55 * (1 - sk) ** 1.4;
    }

    const uScale = camera.projectionMatrix.elements[5] * innerHeight * Math.min(devicePixelRatio, 2) * 0.5;
    this.sparks.update(dt, uScale);
    this.smoke.update(dt, uScale);

    this.audio.thrust(powered ? clamp((this.thrust + this.palm * 0.5) / 1.4, 0, 1) : 0, this.boosting && st === 'flying');
    this.shake = Math.max(0, this.shake - dt * 2.2);

    // HUD
    if (st !== 'off') {
      const fl = st === 'flying';
      this.hud.update(dt, {
        alt: this.altitude(), speed, thrust: (this.thrust + this.palm * 0.4) / 1.5,
        mode: st === 'suiting' ? 'ARMOR INBOUND' : st === 'unsuiting' ? 'DISENGAGING' : st === 'landing' ? 'TOUCHDOWN' : !fl ? 'GROUND' : this.autoLand ? 'LANDING' : this.boosting ? 'AFTERBURNER' : speed > 12 ? 'FLIGHT' : 'HOVER',
        pitch: fl ? clamp(Math.atan2(this.vel.y, Math.max(4, Math.hypot(this.vel.x, this.vel.z))), -1, 1) * 0.6 : 0, roll: fl ? this.roll : 0,
      });
    }
  }

  // ================================================================ camera

  placeCamera(dt, input, camera, player) {
    const st = this.state, sens = player.sens || 1;
    const hs = Math.hypot(this.vel.x, this.vel.z), speed = this.vel.length();
    const now = performance.now() / 1000, idle = now - input.lastLook > 1.2 && !input.dragging;

    if (st === 'suiting' || st === 'unsuiting') {
      // cinematic: swing round in front so you watch the armour arrive and the faceplate close
      const k = st === 'suiting' ? clamp(this.t / (this.visorAt + 0.9), 0, 1) : 0.5;
      const wantYaw = this.yaw + Math.PI + 0.75 - k * 1.25;
      let d = wantYaw - this.camYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.camYaw += d * (1 - Math.exp(-2.2 * dt));
      this.camPitch = damp(this.camPitch, st === 'suiting' ? 0.08 + (1 - k) * 0.12 : 0.15, 2.2, dt);
      this.camDist = damp(this.camDist, st === 'suiting' ? 4.8 - k * 0.6 : 5.2, 2.2, dt);
      this.camH = damp(this.camH, 1.25, 3, dt);
    } else {
      this.camYaw -= input.dx * 0.0042 * sens;
      this.camPitch = clamp(this.camPitch + input.dy * 0.003 * sens, -0.45, 1.35);
      this.camDist = clamp(this.camDist * (1 + input.wheel * 0.0012), 3, 45);
      const flying = st === 'flying';
      if (idle && (flying ? speed > 2 : hs > 1.5)) {
        let d = this.yaw - this.camYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        this.camYaw += d * Math.min(1, dt * (flying ? 2.2 : 1.1));
      }
      if (flying && idle && speed > 8) {
        const climb = Math.atan2(this.vel.y, Math.max(hs, 4));
        this.camPitch = damp(this.camPitch, clamp(0.2 - climb * 0.45, -0.25, 0.8), 1.2, dt);
      }
      this.camH = damp(this.camH, flying ? 1.05 : st === 'landing' ? 1.0 : 1.5, 3, dt);
    }

    if (this.helmetView && st !== 'suiting' && st !== 'unsuiting') {
      // inside the helmet: look where you're flying, roll with the bank
      this.lookYaw = idle ? damp(this.lookYaw, 0, 3, dt) : this.lookYaw - input.dx * 0.004 * sens;
      this.lookPitch = idle ? damp(this.lookPitch, 0, 3, dt) : clamp(this.lookPitch - input.dy * 0.003 * sens, -1.2, 1.2);
      const climb = st === 'flying' && speed > 3 ? Math.atan2(this.vel.y, Math.max(hs, 4)) : 0;
      const yaw = this.yaw + this.lookYaw, pitch = clamp(climb * 0.85 + this.lookPitch, -1.4, 1.4);
      this.R.head.getWorldPosition(_t);
      _dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      camera.position.copy(_t).add(_v.set(0, 0.2, 0)).addScaledVector(_dir, 0.45);
      camera.lookAt(_v.copy(camera.position).add(_dir));
      camera.rotateZ(-this.P.pR * 0.7 - this.P.pZ * 0.5);
      this.mesh.visible = false;
    } else {
      this.mesh.visible = true;
      const target = _t.set(this.pos.x, this.pos.y + this.camH, this.pos.z);
      _dir.set(-Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), -Math.cos(this.camYaw) * Math.cos(this.camPitch));
      let dist = this.camDist + (st === 'flying' ? Math.min(3.5, speed * 0.04) : 0);
      if (this.altitude() < 90) {
        for (let d = 0.8; d < dist; d += 0.45) {
          _v.copy(target).addScaledVector(_dir, d);
          if (this.world.solidAt(_v.x, _v.y, _v.z)) { dist = Math.max(1.4, d - 0.5); break; }
        }
      }
      this.camDistS = dist < this.camDistS ? dist : damp(this.camDistS, dist, 3.5, dt);
      camera.position.copy(target).addScaledVector(_dir, this.camDistS);
      const gh = this.world.groundHeight(camera.position.x, camera.position.z) + 0.3;
      if (camera.position.y < gh) camera.position.y = gh;
      camera.lookAt(target);
    }
    if (this.shake > 0) {
      const s = this.shake * this.shake * 0.35;
      camera.position.x += rand(-s, s); camera.position.y += rand(-s, s); camera.position.z += rand(-s, s);
    }
    const wantFov = (this.helmetView ? 70 : 60) + clamp((speed - 15) * 0.18, 0, 14) + (this.boosting && st === 'flying' ? 4 : 0);
    this.fov = damp(this.fov, wantFov, 3, dt);
    camera.fov = this.fov;
    camera.updateProjectionMatrix();
  }

  syncPlayer(player) {
    player.pos.copy(this.pos);
    player.yaw = this.yaw;
    player.speed = this.vel.length();
    player.vel.set(this.vel.x, this.vel.z); player.vy = this.vel.y; player.vel3.copy(this.vel);
    player.grounded = this.state !== 'flying' && this.grounded;
    player.camYaw = this.camYaw; player.camPitch = clamp(this.camPitch, -0.4, 1.35); player.camDist = clamp(this.camDist, 2.5, 28); player.camDistSmooth = this.camDistS;
    player.model.visible = !this.hideStudent;
    if (!this.hideStudent) {
      // the student stands arms-out while the armour assembles around them
      const m = player.model;
      m.position.copy(this.pos); m.rotation.y = this.yaw;
      const u = m.userData;
      u.armL.rotation.set(0, 0, -0.45); u.armR.rotation.set(0, 0, 0.45);
      u.legL.rotation.set(0, 0, -0.07); u.legR.rotation.set(0, 0, 0.07);
      u.body.rotation.set(0, 0, 0); u.body.position.y = 0;
    }
  }

  /** While the game is paused or on the title screen. */
  silence() { this.audio.silence(); }
}

const _c = new THREE.Color();
