import * as THREE from 'three';
import { rng } from './world.js';
import { merge } from './furniture.js';

// The Celebration of Lights set: a cut fir dressed with ornaments and a star, wrapped gifts, and paper-bag luminarias.

const V3 = THREE.Vector3;

/** Needled fir sprays drawn once: four variants in a 2 x 2 sheet, twig pointing up. */
function needleSheet() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), R = rng(404), H = S / 2;
  g.fillStyle = 'rgba(38,58,34,0)'; g.clearRect(0, 0, S, S); g.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    g.save(); g.beginPath(); g.rect((k % 2) * H, (k >> 1) * H, H, H); g.clip(); g.translate((k % 2) * H + H / 2, (k >> 1) * H + H - 4);
    const twig = (x, y, a, L, w) => { // one shoot, bristling both sides
      const dx = Math.sin(a), dy = -Math.cos(a);
      g.strokeStyle = '#4b3a26'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx * L, y + dy * L); g.stroke();
      for (let s = 4; s < L; s += 1.9) for (const sd of [-1, 1]) {
        const u = s / L, n = (20 + R() * 9) * (u > 0.85 ? 1 - (u - 0.85) * 3 : 1), b = a + sd * (0.98 - u * 0.4 + (R() - 0.5) * 0.35), l = 24 + R() * 26 + u * 8;
        g.strokeStyle = `hsl(${92 + R() * 26},${20 + R() * 12}%,${l * 0.62}%)`; g.lineWidth = 2.1 + R() * 0.9;
        g.beginPath(); g.moveTo(x + dx * s, y + dy * s); g.lineTo(x + dx * s + Math.sin(b) * n, y + dy * s - Math.cos(b) * n); g.stroke();
      }
    };
    for (let i = 0; i < 9; i++) for (const sd of [-1, 1]) { const u = 0.08 + i * 0.095, L = H * (0.42 - 0.34 * u) * (0.85 + R() * 0.3); twig(0, -u * H * 0.94, sd * (0.92 - u * 0.25 + (R() - 0.5) * 0.15), L, 3); }
    twig(0, 0, 0, H * 0.90, 5); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Radius of the fir's outline at height y. */
export const firRadius = (y, H, r) => r * Math.pow(Math.max(0, 1 - (y - 0.9) / (H - 0.7)), 0.86);

/** Returns { group, needles } : a fir of height H and skirt radius r standing on y = 0. */
export function buildFir(H, r) {
  const group = new THREE.Group(), R = rng(1912), P = [], N = [], U = [], C = [], I = [], wood = [], tips = [];
  const up = new V3(), side = new V3(), nrm = new V3(), q = new V3();
  const card = (at, dir, size, shade, roll) => {
    side.set(-dir.z, 0, dir.x).normalize().applyAxisAngle(dir, roll); nrm.crossVectors(side, dir).normalize(); if (nrm.y < 0) nrm.negate();
    const k = Math.floor(R() * 4), u = (k % 2) * 0.5, v = (k >> 1) * 0.5, b = P.length / 3;
    for (let row = 0; row < 3; row++) for (const s of [-0.5, 0.5]) {
      const t = row / 2; q.copy(at).addScaledVector(dir, t * size).addScaledVector(side, s * size * 0.92); q.y -= t * t * size * 0.20 + Math.abs(s) * 0.10 * size;
      P.push(q.x, q.y, q.z); up.set(q.x, 0, q.z).normalize().multiplyScalar(0.8).addScaledVector(nrm, 0.75); up.y += 0.2; up.normalize(); N.push(up.x, up.y, up.z);
      U.push(u + (s + 0.5) * 0.5, v + t * 0.5); const e = shade * (0.62 + 0.38 * t); C.push(e, e, e);
    }
    I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4, b + 3, b + 5, b + 4);
  };
  let a = 0;
  for (let y = 0.95; y < H - 0.25;) {
    const u = (y - 0.95) / (H - 1.2), L = firRadius(y, H, r) * (0.86 + R() * 0.24), lift = -0.10 + u * 0.85; a += 2.39996 + (R() - 0.5) * 0.3;
    const d = new V3(Math.cos(a), lift, Math.sin(a)).normalize(), root = new V3(0, y, 0), pts = [];
    for (let k = 0; k <= 5; k++) { const t = k / 5; pts.push(root.clone().addScaledVector(d, L * t).add(new V3(0, -0.30 * L * t * t * (1 - u) * 0.55 + 0.16 * L * t ** 4, 0))); }
    if (L > 0.5) wood.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 5, 0.007 + 0.0045 * L, 4));
    const n = Math.max(2, Math.round(L * 3.6));
    for (let k = 0; k < n; k++) {
      const t = 0.16 + 0.84 * (k + 0.5) / n, i = Math.min(4, Math.floor(t * 5)), at = pts[i].clone().lerp(pts[i + 1], t * 5 - i), dir = pts[i + 1].clone().sub(pts[i]).normalize();
      const shade = 0.30 + 0.70 * t * t, size = (0.62 + 0.36 * (1 - u)) * (0.85 + R() * 0.3);
      for (const sd of [-1, 1]) card(at, dir.clone().applyAxisAngle(new V3(0, 1, 0), sd * (0.62 + R() * 0.45)), size * (1.05 - 0.25 * t), shade, (R() - 0.5) * 0.9);
      if (k === n - 1) card(at, dir, size, 1, (R() - 0.5) * 0.4);
    }
    tips.push(pts[5].clone().lerp(pts[4], 0.15)); y += 0.018 + 0.030 * u;
  }
  for (let k = 0; k < 5; k++) card(new V3(0, H - 0.7, 0), new V3(Math.cos(k * 1.26) * 0.25, 1, Math.sin(k * 1.26) * 0.25).normalize(), 0.7, 1, k);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const needles = new THREE.MeshStandardMaterial({ map: needleSheet(), vertexColors: true, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.72, emissive: '#ffb765', emissiveIntensity: 0 });
  needles.userData.noAO = true;
  needles.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;')).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb;'); };
  const f = new THREE.Mesh(g, needles); f.castShadow = f.receiveShadow = true;
  // the dark heart of the tree, so daylight never shows through the middle
  const core = new THREE.Mesh(new THREE.ConeGeometry(r * 0.46, H - 2.4, 14, 1).translate(0, (H - 2.4) / 2 + 1.25, 0), new THREE.MeshStandardMaterial({ color: '#0b120b', roughness: 1 }));
  wood.push(new THREE.CylinderGeometry(0.03, 0.17, H - 0.6, 9).translate(0, (H - 0.6) / 2, 0));
  const w = new THREE.Mesh(merge(wood), new THREE.MeshStandardMaterial({ color: '#2c2218', roughness: 0.95 })); w.castShadow = true;
  group.add(f, core, w, ornaments(tips, H, R), dressing(r, R));
  return { group, needles };
}

function ornaments(tips, H, R) {
  const g = new THREE.Group(), ball = merge([new THREE.SphereGeometry(1, 20, 14), new THREE.CylinderGeometry(0.2, 0.22, 0.2, 10).translate(0, 1.06, 0), new THREE.TorusGeometry(0.12, 0.03, 5, 10).translate(0, 1.26, 0)]);
  const pick = tips.filter((p, i) => p.y < H - 1.2 && i % 2 === 0), cols = ['#a30d22', '#c9992f', '#b9bec6', '#1f3f94', '#a30d22'], c = new THREE.Color(), m = new THREE.Matrix4();
  for (const [rough, odd] of [[0.13, 0], [0.42, 1]]) { // mirror-bright and satin glass
    const set = pick.filter((_, i) => i % 2 === odd), I = new THREE.InstancedMesh(ball, new THREE.MeshStandardMaterial({ metalness: 0.92, roughness: rough, envMapIntensity: 1.5 }), set.length);
    set.forEach((p, i) => { const s = 0.075 + R() * 0.065; m.makeScale(s, s, s).setPosition(p.x, p.y - s * 1.5, p.z); I.setMatrixAt(i, m); I.setColorAt(i, c.set(cols[Math.floor(R() * 5)])); }); g.add(I);
  }
  return g;
}

/** Tree skirt and wrapped gifts. */
function dressing(r, R) {
  const g = new THREE.Group(), pts = [[0.2, 0.42], [0.7, 0.30], [1.4, 0.14], [2.0, 0.05], [2.15, 0.02]].map(([x, y]) => new THREE.Vector2(x, y));
  const cloth = new THREE.LatheGeometry(pts, 96), p = cloth.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z), a = Math.atan2(z, x); p.setY(i, Math.max(0.01, p.getY(i) + 0.045 * d * (0.5 + 0.5 * Math.sin(a * 17 + Math.sin(a * 5))) * (d > 0.5 ? 1 : 0))); }
  cloth.computeVertexNormals();
  const skirt = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ color: '#7d0f1d', roughness: 0.95, side: THREE.DoubleSide })); skirt.receiveShadow = true; g.add(skirt);
  const paper = ['#8f1022', '#d9d4c8', '#1c3a7e', '#1f4a30', '#b78a34'], ribbon = ['#d8b25a', '#a5142a', '#e8e6e0', '#c9282f', '#f2efe6'];
  for (let k = 0; k < 9; k++) {
    const a = k * 0.70 + R() * 0.3, d = 1.5 + R() * 0.75, w = 0.34 + R() * 0.34, h = 0.2 + R() * 0.34, l = 0.34 + R() * 0.3, t = 0.045;
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), new THREE.MeshStandardMaterial({ color: paper[k % 5], roughness: 0.38 }));
    const loops = []; for (const s of [-1, 1]) for (const o of [0, 1]) loops.push(new THREE.TorusGeometry(0.055, 0.014, 5, 12).scale(1.35, 1, 1.6).rotateZ(s * 0.5).translate(s * 0.065, h / 2 + 0.05, 0).rotateY(o * 1.57));
    const tie = new THREE.Mesh(merge([new THREE.BoxGeometry(w + 0.006, h + 0.006, t), new THREE.BoxGeometry(t, h + 0.006, l + 0.006), ...loops]), new THREE.MeshStandardMaterial({ color: ribbon[k % 5], roughness: 0.3 }));
    const q = new THREE.Group(); q.add(box, tie); q.position.set(Math.cos(a) * d, h / 2 + 0.04, Math.sin(a) * d); q.rotation.y = R() * 3; box.castShadow = box.receiveShadow = tie.receiveShadow = true; g.add(q);
  }
  void r; return g;
}

/** Faceted five-pointed star, `s` metres from centre to tip. */
export function starGeometry(s) {
  const P = [], pt = (k) => { const a = Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? 0.42 * s : s; return [Math.cos(a) * q, Math.sin(a) * q, 0]; };
  for (let k = 0; k < 10; k++) { const a = pt(k), b = pt(k + 1); P.push(...a, ...b, 0, 0, 0.24 * s, ...b, ...a, 0, 0, -0.24 * s); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
}

/** Open paper bag with gusseted sides, sand and a candle's glow inside. */
export function luminaria() {
  const w = 0.075, d = 0.05, h = 0.25, ring = [[-1, -1], [-0.33, -1.03], [0.33, -1.03], [1, -1], [0.72, 0], [1, 1], [0.33, 1.03], [-0.33, 1.03], [-1, 1], [-0.72, 0]], n = ring.length, P = [], I = [], rows = [0, 0.35, 0.7, 1], R = rng(9);
  rows.forEach((t) => ring.forEach(([x, z]) => P.push(x * w * (1 + 0.07 * t) + (R() - 0.5) * 0.008 * t, t * h + (t === 1 ? (R() - 0.5) * 0.006 : 0), z * d * (1 + 0.10 * t) + (R() - 0.5) * 0.008 * t)));
  for (let r = 0; r < 3; r++) for (let k = 0; k < n; k++) { const a = r * n + k, b = r * n + (k + 1) % n; I.push(a, a + n, b, b, a + n, b + n); }
  const c = P.length / 3; P.push(0, 0.03, 0); for (let k = 0; k < n; k++) I.push(c, (k + 1) % n, k);
  const i = new THREE.BufferGeometry(); i.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); i.setIndex(I); const g = i.toNonIndexed(); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: '#b99b70', roughness: 0.96, side: THREE.DoubleSide, emissive: '#ff9a35', emissiveIntensity: 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLY = position.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLY;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= .25 + 2.1 * exp(-pow((vLY - .075) / .075, 2.)) + .35 * smoothstep(.25, .1, vLY);');
  };
  return [g, m];
}
