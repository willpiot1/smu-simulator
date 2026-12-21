import * as THREE from 'three';
import { makeHorse } from './horse.js';
export { animatePony } from './horse.js';
export { makePerson, animatePerson, cheer, loadPeople } from './people.js';
import * as F from './furniture.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const matCache = new Map();
export function mat(hex) {
  let m = matCache.get(hex);
  if (!m) { m = new THREE.MeshLambertMaterial({ color: hex }); matCache.set(hex, m); }
  return m;
}
function box(w, h, d, hex, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(hex));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

const vcMat = new THREE.MeshLambertMaterial({ vertexColors: true });
/** Merge a group's direct mesh children into a single vertex-coloured mesh (fewer draw calls). */
function bake(group) {
  const meshes = group.children.filter((c) => c.isMesh);
  if (meshes.length < 2) return;
  const geos = meshes.map((m) => {
    m.updateMatrix();
    const g = m.geometry.clone().applyMatrix4(m.matrix).toNonIndexed();
    g.deleteAttribute('uv');
    const n = g.attributes.position.count, c = m.material.color, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return g;
  });
  for (const m of meshes) group.remove(m);
  const merged = new THREE.Mesh(mergeGeometries(geos), vcMat);
  merged.castShadow = true;
  group.add(merged);
}

export const LOOKS = {
  suit: ['student', 'spidey', 'stealth'],
  shirt: ['#c8102e', '#354ca1', '#f4f4f0', '#9aa1a8', '#1d1f24', '#f2b6c6', '#7fb2e5', '#2f6b4a'],
  pants: ['#c9b48d', '#2b3a5c', '#1f2024', '#7a7d82', '#e9e4d8', '#5b4636'],
  skin: ['#f3d2b8', '#e5b590', '#c68b62', '#9a6440', '#6b4129'],
  hair: ['#1e1712', '#4a3020', '#8a5a33', '#d6b16a', '#8a3f22', '#e8e2d6'],
  hairStyle: ['short', 'long', 'bun', 'buzz'],
  hat: ['none', 'cap', 'cowboy', 'beanie'],
};
export function randomLook(R = Math.random) {
  const p = (a) => a[Math.floor(R() * a.length)];
  // SMU red & blue are over-represented on campus
  const shirt = R() < 0.45 ? (R() < 0.6 ? '#c8102e' : '#354ca1') : p(LOOKS.shirt);
  return {
    suit: 'student',
    shirt, pants: p(LOOKS.pants), skin: p(LOOKS.skin), hair: p(LOOKS.hair.slice(0, 5)), hairStyle: p(LOOKS.hairStyle),
    hat: R() < 0.72 ? 'none' : p(['cap', 'cap', 'cowboy', 'beanie']), backpack: R() < 0.55,
  };
}

const PAINT = new Map();
const paint = (c, o) => { const k = c + JSON.stringify(o || ''); let m = PAINT.get(k); if (!m) PAINT.set(k, m = F.metal(c, o)); return m; };
const rubber = () => paint('#17181a', { rough: 0.9, metalness: 0 });
const alloy = () => paint('#b9bcc0', { rough: 0.3, metalness: 0.9 });
const put = (g, geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };

/** Spoked road wheel, axle along x, centred on the origin. */
function bikeWheel(r) {
  const w = new THREE.Group(), sp = [];
  put(w, new THREE.TorusGeometry(r, 0.017, 10, 56).rotateY(Math.PI / 2), rubber());
  for (let k = 0; k < 32; k++) { const a = (k / 32) * Math.PI * 2, s = k % 2 ? 1 : -1, b = a + (k % 4 < 2 ? 0.5 : -0.5); sp.push(F.bar([s * 0.026, Math.cos(b) * 0.021, Math.sin(b) * 0.021], [0, Math.cos(a) * (r - 0.022), Math.sin(a) * (r - 0.022)], 0.0011, 4)); }
  sp.push(new THREE.TorusGeometry(r - 0.022, 0.010, 6, 56).scale(1, 1, 0.9).rotateY(Math.PI / 2), new THREE.CylinderGeometry(0.019, 0.019, 0.075, 12).rotateZ(Math.PI / 2));
  put(w, F.merge(sp), alloy());
  return w;
}

/** Campus cruiser: diamond frame in Mustang red, chrome bars, cork grips, wicker basket. Faces +z. */
export function makeBike() {
  const g = new THREE.Group(), R = 0.335, Y = R + 0.017, rear = -0.52, front = 0.535;
  const wheels = [rear, front].map((z) => { const w = bikeWheel(R); w.position.set(0, Y, z); g.add(w); return w; });
  const bb = [0, 0.285, -0.09], seat = [0, 0.70, -0.215], head0 = [0, 0.60, 0.385], head1 = [0, 0.755, 0.335], T = (a, b, r) => F.bar(a, b, r, 12), frame = [];
  frame.push(T(bb, seat, 0.0155), T([0, 0.665, -0.205], [0, 0.715, 0.348], 0.0145), T(bb, [0, 0.625, 0.377], 0.0175), T(head0, head1, 0.019));
  for (const s of [-1, 1]) {
    frame.push(T([s * 0.012, 0.67, -0.205], [s * 0.052, Y, rear], 0.0075), T([s * 0.022, 0.285, -0.10], [s * 0.052, Y, rear], 0.0095));
    frame.push(F.rod([[s * 0.022, 0.59, 0.388], [s * 0.048, 0.52, 0.41], [s * 0.050, Y + 0.02, 0.485], [s * 0.050, Y, front]], 0.0105, 16, 8));
  }
  frame.push(T([-0.03, 0.592, 0.388], [0.03, 0.592, 0.388], 0.014));
  put(g, F.merge(frame), paint('#a3162a', { rough: 0.28, metalness: 0.35 }));
  // bars, stem, seat post, cranks
  const br = [T(seat, [0, 0.865, -0.265], 0.0125), T(head1, [0, 0.905, 0.287], 0.012), T([0, 0.90, 0.288], [0, 0.915, 0.345], 0.013)];
  br.push(F.rod([[-0.30, 0.985, 0.135], [-0.27, 1.00, 0.235], [-0.17, 0.975, 0.335], [0, 0.915, 0.345], [0.17, 0.975, 0.335], [0.27, 1.00, 0.235], [0.30, 0.985, 0.135]], 0.0105, 48, 8));
  const cr = [new THREE.TorusGeometry(0.088, 0.004, 5, 40).rotateY(Math.PI / 2).translate(0.048, 0, 0), T([-0.055, 0, 0], [0.062, 0, 0], 0.014)];
  for (const s of [-1, 1]) cr.push(T([s * 0.066, 0, 0], [s * 0.072, -s * 0.165, 0], 0.0085));
  for (let k = 0; k < 5; k++) { const a = k * 1.2566; cr.push(T([0.05, 0, 0], [0.048, Math.cos(a) * 0.086, Math.sin(a) * 0.086], 0.005)); }
  put(g, F.merge(br), alloy());
  const crank = new THREE.Group(); crank.position.set(...bb); put(crank, F.merge(cr), alloy()); g.add(crank);
  const treads = [-1, 1].map((s) => { const o = put(crank, F.board(0.10, 0.018, 0.075), rubber()); o.position.set(s * 0.125, -s * 0.165, 0); return o; });
  // chain, tyres' guards, pedals, saddle, grips
  const dk = [F.rod([[0.05, bb[1] + 0.088, bb[2]], [0.05, Y + 0.034, rear]], 0.0035, 2, 5), F.rod([[0.05, bb[1] - 0.088, bb[2]], [0.05, Y - 0.034, rear]], 0.0035, 2, 5), new THREE.TorusGeometry(0.034, 0.005, 5, 20).rotateY(Math.PI / 2).translate(0.05, Y, rear)];
  for (const s of [-1, 1]) dk.push(F.bar([s * 0.275, 0.998, 0.222], [s * 0.302, 0.984, 0.120], 0.0165, 10));
  const sd = new THREE.SphereGeometry(1, 24, 16), P = sd.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), w = 0.022 + 0.068 * Math.pow(Math.max(0, (0.75 - z) / 1.75), 1.6); P.setXYZ(i, x * w, y * 0.030 * (y < 0 ? 0.6 : 1) + 0.888 + z * z * 0.012, z * 0.135 - 0.262); }
  sd.computeVertexNormals(); dk.push(sd); put(g, F.merge(dk), paint('#2b1d15', { rough: 0.6, metalness: 0 }));
  const fend = [];
  for (const [z, a0, a1] of [[rear, 0.35, 2.6], [front, 0.75, 2.75]]) { const s = new THREE.TorusGeometry(R + 0.035, 0.026, 6, 30, a1 - a0).rotateZ(a0).scale(1, 1, 0.9).rotateY(-Math.PI / 2); s.translate(0, Y, z); fend.push(s); }
  put(g, F.merge(fend), paint('#8d1224', { rough: 0.3, metalness: 0.35, side: THREE.DoubleSide }));
  // wicker basket on the bars
  const wk = [];
  for (let k = 0; k <= 9; k++) { const y = 0.70 + k * 0.021, a = 0.135 + k * 0.0032, b = 0.095 + k * 0.0028, pts = []; for (let i = 0; i < 28; i++) { const t = (i / 28) * Math.PI * 2, q = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.55), n = 1 + ((i + k) % 2 ? 0.022 : -0.012); pts.push(new THREE.Vector3(q(Math.cos(t)) * a * n, y, 0.53 + q(Math.sin(t)) * b * n)); } wk.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 56, k === 9 ? 0.010 : 0.0068, 5, true)); }
  for (let i = -4; i <= 4; i++) wk.push(F.bar([i * 0.029, 0.70, 0.44], [i * 0.029, 0.70, 0.62], 0.007, 5));
  put(g, F.merge(wk), paint('#8a6238', { rough: 0.85, metalness: 0 }));
  g.userData.wheels = wheels;
  g.userData.pedal = (q) => { crank.rotation.x = q; for (const o of treads) o.rotation.x = -q; };
  return g;
}

export const SCOOTER_BRANDS = [
  { name: 'SMU Mustang', accent: '#a8162c', stem: '#1e222b', led: '#ff3b5c' },
  { name: 'Lime', accent: '#3fae4c', stem: '#f2f4f7', led: '#48ff68' },
  { name: 'Bird', accent: '#2f4688', stem: '#22262e', led: '#52a8ff' },
  { name: 'Spin', accent: '#d9602a', stem: '#202226', led: '#ff9642' },
];

let scooterParts = null;
/** Shared-ride e-scooter. Origin at ground between the wheels, facing +z. */
export function makeScooter(brand = SCOOTER_BRANDS[0]) {
  const g = new THREE.Group(), Y = 0.118, rear = -0.47, front = 0.50;
  if (!scooterParts) {
    const T = (a, b, r) => F.bar(a, b, r, 14), tyre = [new THREE.TorusGeometry(0.094, 0.024, 10, 36).rotateY(Math.PI / 2)], hub = [new THREE.CylinderGeometry(0.078, 0.078, 0.036, 24).rotateZ(Math.PI / 2), new THREE.CylinderGeometry(0.030, 0.030, 0.062, 14).rotateZ(Math.PI / 2)];
    const s = new THREE.Shape(); s.moveTo(-0.40, 0.055); s.quadraticCurveTo(-0.435, 0.085, -0.40, 0.115); s.lineTo(0.31, 0.115); s.quadraticCurveTo(0.375, 0.125, 0.42, 0.20); s.lineTo(0.455, 0.185); s.quadraticCurveTo(0.41, 0.065, 0.33, 0.055); s.closePath();
    const deck = new THREE.ExtrudeGeometry(s, { depth: 0.130, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.010, bevelSegments: 3, curveSegments: 8 }).rotateY(-Math.PI / 2).translate(0.065, 0.012, 0);
    deck.scale(1, 1, 1);
    const dark = [F.board(0.128, 0.006, 0.62).translate(0, 0.142, -0.06)], body = [deck, T([0, 0.19, 0.440], [0, 0.31, 0.412], 0.034), T([0, 0.31, 0.412], [0, 1.085, 0.262], 0.0265)];
    for (const x of [-1, 1]) { body.push(F.rod([[x * 0.022, 0.25, 0.432], [x * 0.046, 0.205, 0.452], [x * 0.047, Y, front]], 0.013, 14, 8), T([x * 0.05, Y, rear], [x * 0.05, 0.095, -0.36], 0.013)); dark.push(T([x * 0.135, 1.112, 0.240], [x * 0.262, 1.112, 0.222], 0.0175), F.rod([[x * 0.165, 1.100, 0.262], [x * 0.19, 1.085, 0.288], [x * 0.25, 1.078, 0.276]], 0.0045, 10, 6)); }
    body.push(F.rod([[-0.262, 1.112, 0.222], [-0.12, 1.114, 0.246], [0, 1.114, 0.254], [0.12, 1.114, 0.246], [0.262, 1.112, 0.222]], 0.0125, 24, 10));
    dark.push(new THREE.SphereGeometry(1, 18, 12).scale(0.046, 0.022, 0.040).translate(0, 1.130, 0.258), F.rod([[0.04, 1.105, 0.275], [0.05, 0.98, 0.335], [0.028, 0.80, 0.352]], 0.0035, 14, 5));
    // kickstand, folded up along the deck edge
    dark.push(T([-0.082, 0.085, -0.10], [-0.092, 0.060, -0.28], 0.007));
    const fender = new THREE.TorusGeometry(0.128, 0.030, 6, 22, 1.9).rotateZ(0.95).rotateY(-Math.PI / 2), acc = [fender.clone().translate(0, Y, rear), new THREE.TorusGeometry(0.128, 0.028, 6, 18, 1.5).rotateZ(0.75).rotateY(-Math.PI / 2).translate(0, Y, front), T([0, 0.50, 0.3752], [0, 0.80, 0.3172], 0.0280)];
    scooterParts = { tyre: F.merge(tyre), hub: F.merge(hub), body: F.merge(body), dark: F.merge(dark), acc: F.merge(acc), head: new THREE.SphereGeometry(1, 14, 10).scale(0.024, 0.024, 0.016).translate(0, 1.035, 0.300), tail: F.board(0.05, 0.016, 0.010).translate(0, 0.205, rear - 0.108) };
  }
  const S = scooterParts, wheels = [rear, front].map((z) => { const w = new THREE.Group(); w.position.set(0, Y, z); put(w, S.tyre, rubber()); put(w, S.hub, paint('#3a3d42', { rough: 0.4, metalness: 0.7 })); g.add(w); return w; });
  put(g, S.body, paint(brand.stem, { rough: 0.38, metalness: 0.35 })); put(g, S.dark, rubber()); put(g, S.acc, paint(brand.accent, { rough: 0.4, metalness: 0.1, side: THREE.DoubleSide }));
  const headlight = new THREE.Mesh(S.head, new THREE.MeshBasicMaterial({ color: '#eef4f8' })), tail = new THREE.Mesh(S.tail, new THREE.MeshBasicMaterial({ color: '#b3122a' }));
  g.add(headlight, tail);
  g.userData = { wheels, brand, headlight, tail };
  return g;
}

/** Peruna, SMU's black Shetland mascot. Origin at the hooves, facing +z. */
export function makePony() { const g = new THREE.Group(), h = makeHorse('pony'); h.scale.setScalar(0.80); g.add(h); g.userData = h.userData; return g; }
