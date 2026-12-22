import * as THREE from 'three';
import { pick, release } from './lite.js';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import packUrl from './assets/people/people.bin?url';
import clothDUrl from './assets/people/cloth_d.webp';
import clothNUrl from './assets/people/cloth_n.webp';
import hairUrl from './assets/people/hair.webp';

// People: bodies, clothes, hair and skin derived from the MakeHuman project's CC0 data, fitted, posed and
// packed offline into parts that are merged per person here. One draw call and one 16-bone skeleton each.
const skinUrls = import.meta.glob('./assets/people/skin_*.webp', { eager: true, import: 'default' });

let pack = null;
const geos = new Map(), texs = new Map(), mats = [];

function tex(url, srgb) {
  let t = texs.get(url);
  if (!t) {
    t = release(new THREE.TextureLoader().load(url)); t.flipY = false; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    texs.set(url, t);
  }
  return t;
}

export async function loadPeople() {
  if (pack) return;
  const raw = gunzipSync(new Uint8Array(await (await fetch(packUrl)).arrayBuffer()));
  const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  const hl = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  const base = (4 + hl + 3) & ~3;
  pack = { ...head, parts: {} };
  for (const p of head.pieces) {
    let o = base + p.o;
    const take = (C, n) => { o = (o + 3) & ~3; const a = new C(buf, o, n); o += a.byteLength; return a; };
    pack.parts[p.n] = { v: p.v, pos: take(Int16Array, p.v * 3), nor: take(Int8Array, p.v * 3), part: take(Uint8Array, p.v), uv: take(Uint16Array, p.v * 2), si: take(Uint8Array, p.v * 4), sw: take(Uint8Array, p.v * 4), lod: p.i.map((n) => take(Uint16Array, n)) };
  }
}

const HEAD = 2, SPINE = 1;
/** A surface of revolution / swept solid turned into a part, bound to one bone. pal picks the hat's main (0) or trim (1) colour. */
function solid(geo, bone, pal = 0) {
  const g = geo.index ? geo : geo.toNonIndexed(), P = g.attributes.position, N = g.attributes.normal, v = P.count;
  const out = { v, pos: new Int16Array(v * 3), nor: new Int8Array(v * 3), part: new Uint8Array(v).fill(9), uv: new Uint16Array(v * 2), si: new Uint8Array(v * 4), sw: new Uint8Array(v * 4), lod: [] };
  for (let i = 0; i < v; i++) {
    for (let k = 0; k < 3; k++) { out.pos[i * 3 + k] = Math.round(P.array[i * 3 + k] * 16384); out.nor[i * 3 + k] = Math.round(N.array[i * 3 + k] * 127); }
    out.uv[i * 2] = pal * 65535; out.si[i * 4] = bone; out.sw[i * 4] = 255;
  }
  const idx = g.index ? Uint16Array.from(g.index.array) : Uint16Array.from({ length: v }, (_, i) => i);
  out.lod = [idx, idx, idx];
  return out;
}

/** Skull size from the head part: hats are built to fit it. */
function skull(sx) {
  const p = pack.parts[`${sx}_head0`].pos; let top = -1e9;
  for (let i = 1; i < p.length; i += 3) top = Math.max(top, p[i]);
  let w = 0, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < p.length; i += 3) if (p[i + 1] > top - 0.09 * 16384) { w = Math.max(w, Math.abs(p[i])); z0 = Math.min(z0, p[i + 2]); z1 = Math.max(z1, p[i + 2]); }
  return { top: top / 16384, rx: w / 16384 + 0.011, rz: (z1 - z0) / 32768 + 0.012, z: (z0 + z1) / 32768 };
}

function hatParts(kind, sx) {
  const s = skull(sx), out = [];
  const dome = (h, y0, pow, rows = 9, seg = 32, grow = 1) => { // crown: super-ellipse profile over the skull's oval
    const pts = []; for (let i = 0; i <= rows; i++) { const a = (i / rows) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.0005, Math.pow(Math.cos(a), pow)), Math.pow(Math.sin(a), pow) * h)); }
    const g = new THREE.LatheGeometry(pts, seg); g.scale(s.rx * grow, 1, s.rz * grow); g.translate(0, y0, s.z); g.computeVertexNormals(); return g;
  };
  if (kind === 'cap') {
    const y0 = s.top - 0.080; out.push(solid(dome(0.090, y0, 0.74, 10), HEAD, 0));
    { const seam = new THREE.TorusGeometry(1, 0.012, 4, 40).rotateX(Math.PI / 2); seam.scale(s.rx * 1.004, 0.25, s.rz * 1.004); seam.translate(0, y0 + 0.004, s.z); out.push(solid(seam, HEAD, 1)); }
    // curved bill
    const g = new THREE.PlaneGeometry(1, 1, 16, 5), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const u = P.getX(i) * 2, v = P.getY(i) + 0.5, a = u * 1.12; // u across, v outward
      const ex = Math.sin(a) * s.rx * 1.0, ez = Math.cos(a) * s.rz * 1.0, len = 0.074 * Math.sqrt(Math.max(0, 1 - u * u * 0.96));
      P.setXYZ(i, ex * (1 + v * 0.02), y0 + 0.008 - v * len * 0.22 - (ex * ex) * 2.6 * (0.35 + v * 0.65), s.z + ez + v * len);
    }
    g.computeVertexNormals(); const under = g.clone(); under.translate(0, -0.004, 0); out.push(solid(g, HEAD, 0), solid(under, HEAD, 0));
    out.push(solid(new THREE.SphereGeometry(0.007, 8, 6).translate(0, s.top + 0.010, s.z), HEAD, 0));
  } else if (kind === 'beanie') {
    const y0 = s.top - 0.092; out.push(solid(dome(0.116, y0, 0.80, 10, 36, 1.03), HEAD, 0));
    const band = new THREE.LatheGeometry([[1.03, 0], [1.085, 0.006], [1.09, 0.02], [1.085, 0.036], [1.02, 0.042]].map(([a, b]) => new THREE.Vector2(a, b)), 36); band.scale(s.rx, 1, s.rz); band.translate(0, y0 - 0.006, s.z); band.computeVertexNormals(); out.push(solid(band, HEAD, 1));
  } else if (kind === 'cowboy') {
    const y0 = s.top - 0.066, crown = dome(0.128, y0, 0.55, 12, 40, 1.02), P = crown.attributes.position;
    for (let i = 0; i < P.count; i++) { // centre crease and front pinch
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i) - s.z, h = (y - y0) / 0.128, front = Math.max(0, z / s.rz);
      P.setX(i, x * (1 - 0.16 * h - 0.22 * h * front)); P.setY(i, y - 0.030 * h * Math.exp(-Math.pow(x / 0.030, 2)) - 0.010 * h * (1 - front));
    }
    crown.computeVertexNormals(); out.push(solid(crown, HEAD, 0));
    const band = new THREE.LatheGeometry([[1.03, 0.002], [1.05, 0.004], [1.045, 0.024], [1.02, 0.026]].map(([a, b]) => new THREE.Vector2(a, b)), 40); band.scale(s.rx, 1, s.rz); band.translate(0, y0, s.z); band.computeVertexNormals(); out.push(solid(band, HEAD, 1));
    for (const dy of [0, -0.004]) {
      const b = new THREE.RingGeometry(1, 2.05, 48, 6).rotateX(-Math.PI / 2), Q = b.attributes.position;
      for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), z = Q.getZ(i), r = Math.hypot(x, z), t = r - 1, c = Math.abs(x) / r; Q.setXYZ(i, x * s.rx * (1 - 0.13 * t * c), y0 + 0.004 + dy + t * t * (0.062 * c * c - 0.016 * (1 - c)), s.z + z * s.rz * (1 - 0.02 * t)); }
      b.computeVertexNormals(); out.push(solid(b, HEAD, 0));
    }
  }
  return { parts: out, y0: s.top - (kind === 'cowboy' ? 0.066 : 0.080), s };
}

function backpackParts(sx) {
  // sit the pack on the wearer's own back: find the shirt surface behind the spine
  const p = pack.parts[sx === 'm' ? 'm_tee' : 'f_tee'].pos, J = pack.joints[sx], top = J.armL[1];
  let back = 1; for (let i = 0; i < p.length; i += 3) { const y = p[i + 1] / 16384; if (Math.abs(p[i]) < 0.08 * 16384 && y > top - 0.3 && y < top) back = Math.min(back, p[i + 2] / 16384); }
  const out = [];
  const pod = (w, h, d, y, z, pal, e = 0.42) => { // soft rounded box
    const g = new THREE.SphereGeometry(1, 28, 20), P = g.attributes.position, f = (v) => Math.sign(v) * Math.pow(Math.abs(v), e);
    for (let i = 0; i < P.count; i++) { const Y = f(P.getY(i)); P.setXYZ(i, f(P.getX(i)) * w * (1 - 0.10 * Y), y + Y * h, z + f(P.getZ(i)) * d * (1 - 0.18 * Y)); }
    g.computeVertexNormals(); out.push(solid(g, SPINE, pal));
  };
  pod(0.145, 0.215, 0.085, top - 0.20, back - 0.072, 0); pod(0.112, 0.105, 0.040, top - 0.285, back - 0.158, 0); pod(0.150, 0.006, 0.090, top - 0.105, back - 0.080, 1, 0.3);
  for (const s of [-1, 1]) { // straps hug the shirt: over the shoulder, down the chest, back under the arm
    const X = 0.082, near = []; let zc = 0; for (let i = 0; i < p.length; i += 3) { const x = p[i] / 16384 * s, y = p[i + 1] / 16384 - top; if (Math.abs(x - X) < 0.026 && y > -0.16) near.push([y, p[i + 2] / 16384]); }
    for (const q of near) zc += q[1] / near.length;
    const over = (a) => { let r = 0.05; for (const [y, z] of near) { const b = Math.atan2(z - zc, y + 0.06), d = Math.hypot(z - zc, y + 0.06); if (Math.abs(b - a) < 0.24) r = Math.max(r, d); } r += 0.007; return new THREE.Vector3(s * X, top - 0.06 + Math.cos(a) * r, zc + Math.sin(a) * r); };
    const front = (x, y) => { let z = -1; for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i] / 16384 - x) < 0.022 && Math.abs(p[i + 1] / 16384 - y) < 0.022) z = Math.max(z, p[i + 2] / 16384); return z > -1 ? z : 0; };
    const pts = [new THREE.Vector3(s * 0.070, top - 0.06, back - 0.05), ...[-1.35, -0.95, -0.5, 0, 0.5, 0.95].map(over), ...[[0.104, -0.09], [0.122, -0.19], [0.150, -0.27]].map(([x, y]) => new THREE.Vector3(s * x, top + y, front(s * x, top + y) + 0.010)), new THREE.Vector3(s * 0.140, top - 0.32, back + 0.03)];
    const c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, 36, 1, 8), P = g.attributes.position, fr = c.computeFrenetFrames(36);
    for (let i = 0; i <= 36; i++) { const q = c.getPointAt(i / 36), t = fr.tangents[i], side = new THREE.Vector3(1, 0, 0).addScaledVector(t, -t.x).normalize(), n = new THREE.Vector3().crossVectors(t, side); for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI * 2, j = i * 9 + k; const w = q.clone().addScaledVector(side, Math.cos(a) * 0.024).addScaledVector(n, Math.sin(a) * 0.006); P.setXYZ(j, w.x, w.y, w.z); } }
    g.computeVertexNormals(); out.push(solid(g, SPINE, 0));
  }
  return out;
}

function build(sx, eth, outfit, hair, hat, bag, phone) {
  const key = [sx, eth, outfit, hair, hat, bag, phone].join();
  let g = geos.get(key); if (g) return g;
  const P = pack.parts, list = [], add = (n, o = {}) => list.push({ ...P[n], ...o });
  let hatInfo = null;
  if (outfit === 'suit') add('m_suit');
  else {
    for (const n of ['head', 'eyes', 'brow', 'lash']) add(`${sx}_${n}${eth}`);
    add(`${sx}_${outfit}`); add(`${sx}_${outfit}_skin`); add(`${sx}_shoes`);
    if (outfit !== 'shorts') { // keep socks inside the trouser hem
      const q = list[list.length - 1], pos = q.pos.slice(), J = pack.joints[sx];
      for (let i = 0; i < pos.length; i += 3) { const y = pos[i + 1] / 16384, f = Math.min(1, Math.max(0, (y - 0.095) / 0.03)) * 0.42, a = pos[i] > 0 === J.footL[0] > 0 ? J.footL : J.footR; if (f) { pos[i] += (a[0] * 16384 - pos[i]) * f; pos[i + 2] += (a[2] * 16384 - pos[i + 2]) * f; } }
      q.pos = pos;
    }
    if (hat !== 'none') hatInfo = hatParts(hat, sx);
    if (hair !== 'buzz') {
      const h = P[hair];
      if (hatInfo) { // tuck the hair inside the hat
        const pos = h.pos.slice(), { y0, s } = hatInfo;
        for (let i = 0; i < pos.length; i += 3) {
          const x = pos[i] / 16384, y = pos[i + 1] / 16384, z = pos[i + 2] / 16384 - s.z; if (y < y0 - 0.03) continue;
          const f = Math.min(1, (y - y0 + 0.03) / 0.04), hh = Math.max(0, (y - y0) / 0.115), lim = Math.sqrt(Math.max(0.0, 1 - Math.min(1, hh) ** 2.4)) * 0.93, r = Math.hypot(x / s.rx, z / s.rz);
          if (r > lim) { const k = 1 - f + (f * lim) / r; pos[i] = x * k * 16384; pos[i + 2] = (z * k + s.z) * 16384; }
          pos[i + 1] = Math.min(y, y0 + 0.078) * 16384;
        }
        list.push({ ...h, pos });
      } else list.push(h);
    }
    if (hatInfo) list.push(...hatInfo.parts);
    if (bag) list.push(...backpackParts(sx));
    if (phone) { const h = pack.joints[sx].handR; list.push(solid(new THREE.BoxGeometry(0.010, 0.148, 0.072).rotateX(0.25).translate(h[0] - 0.040, h[1] - 0.105, h[2] + 0.028), 8, 1)); }
  }
  const V = list.reduce((a, p) => a + p.v, 0);
  const pos = new Float32Array(V * 3), nor = new Int8Array(V * 4), uv = new Uint16Array(V * 2), si = new Uint8Array(V * 4), sw = new Uint8Array(V * 4), part = new Uint8Array(V * 4);
  const idx = [[], [], []]; let o = 0;
  for (const p of list) {
    for (let i = 0; i < p.v * 3; i++) pos[o * 3 + i] = p.pos[i] / 16384;
    for (let i = 0; i < p.v; i++) { for (let k = 0; k < 3; k++) nor[(o + i) * 4 + k] = p.nor[i * 3 + k]; part[(o + i) * 4] = p.part[i]; }
    uv.set(p.uv, o * 2); si.set(p.si, o * 4); sw.set(p.sw, o * 4);
    for (let l = 0; l < 3; l++) { const s = p.lod[l], d = idx[l]; for (let i = 0; i < s.length; i++) d.push(s[i] + o); }
    o += p.v;
  }
  const at = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 4, true), uv: new THREE.BufferAttribute(uv, 2, true), skinIndex: new THREE.BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4, true), aPart: new THREE.BufferAttribute(part, 4) };
  const IA = V > 65535 ? Uint32Array : Uint16Array, sphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.5), box = new THREE.Box3(new THREE.Vector3(-1, -0.4, -1), new THREE.Vector3(1, 2.3, 1));
  g = idx.map((d) => { const q = new THREE.BufferGeometry(); for (const k in at) q.setAttribute(k, at[k]); q.setIndex(new THREE.BufferAttribute(new IA(d), 1)); q.boundingSphere = sphere; q.boundingBox = box; return q; });
  geos.set(key, g);
  return g;
}

let printTex = null;
/** Collegiate SMU lettering, screen-printed across the chest. */
function printTexture() {
  if (printTex) return printTex;
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 512, 256); x.fillStyle = '#fff'; x.font = '700 200px "Rockwell", "Roboto Slab", Georgia, "Times New Roman", serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SMU', 256, 136, 470);
  printTex = new THREE.CanvasTexture(c); printTex.flipY = false; printTex.anisotropy = 8; return printTex;
}

const SUIT = `
vec3 suitCol(vec3 p, vec3 n, out float rgh){
  // p: rest-pose position in metres. Red mask, chest, gloves, boots over blue; raised web lines on the red.
  float ax = abs(p.x); float hand = uJ.x, chest = uJ.y, neck = uJ.z, knee = uJ.w;
  bool head = p.y > neck; bool arm = ax > .205 && p.y < chest + .02;
  float side = smoothstep(.10, .115, ax + max(0., chest - .10 - p.y) * .06);
  bool red = head || (!arm && p.y > chest - .22 && !(p.y < chest - .05 && side > .5)) || (!arm && p.y > chest - .50 && ax < .085 + max(0., p.y - chest + .5) * .02) || (!arm && p.y < chest - .46 && p.y > chest - .505) || (arm && p.y < hand + .20) || (arm && p.y > chest - .10) || p.y < knee - .06;
  float web = 0.; float fw = length(fwidth(p)) * .8 + .0004;
  if (red) {
    if (head) { vec3 q = p - vec3(0., neck + .115, .10); float a = atan(q.y, q.x) / 6.28318 * 18.; float r = length(q.xy * vec2(1., .85)) + max(0., -q.z) * .8; float l1 = abs(fract(a) - .5) / 18. * 6.28 * max(r, .02); float sag = (fract(a) - .5); float rr = (r + sag * sag * .035) / .022; float l2 = abs(fract(rr) - .5) * .022; web = max(1. - smoothstep(.0007, .0007 + fw, l1 - 0.), 1. - smoothstep(.0007, .0007 + fw, l2)); }
    else { float u = atan(p.x - (arm ? sign(p.x) * .27 : 0.), p.z) * (arm ? 1.6 : 2.55); float l1 = abs(fract(u * 2.2) - .5) * .06; float s = fract(u * 2.2 + .5) - .5; float l2 = abs(fract((p.y + s * s * .05) / .034) - .5) * .034; web = max(1. - smoothstep(.0008, .0008 + fw, l1), 1. - smoothstep(.0007, .0007 + fw, l2)); }
  }
  vec3 c = mix(uPants, uShirt, float(red)); c *= .93 + .07 * sin(p.y * 2600.) * clamp(1. - fw * 700., 0., 1.); c = mix(c, uTrim, web * .85); rgh = red ? .52 : .60;
  if (head && p.z > .035) { // eyes
    vec2 e = vec2(ax - .036, p.y - neck - .128); e = mat2(.90, -.43, .43, .90) * e; float d = length(e / vec2(.031, .0185 + e.x * .22)); if (d < 1.24) { c = vec3(.01); rgh = .35; } if (d < 1.) { c = vec3(.80, .84, .88); rgh = .22; } }
  if (!head && !arm && p.z > .05) { vec2 e = vec2(ax, p.y - chest + .115); float b = length(e / vec2(.011, .021)); float legs = 1e3; for (int i = 0; i < 4; i++) { float k = float(i); vec2 a0 = vec2(.0, .004 - k * .005), a1 = vec2(.036 - abs(k - 1.5) * .004, .034 - k * .021), a2 = a1 + vec2(.004, (k < 2. ? .022 : -.024)); vec2 pa = e - a0, ba = a1 - a0; legs = min(legs, length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.))); pa = e - a1; ba = a2 - a1; legs = min(legs, length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.))); } if (b < 1. || legs < .0019) c = uTrim2; }
  return c; }`;

/** 1 in winter: sleeves run to the wrist and shorts become long trousers. */
export const coldWear = { value: 0 };

function material(sx, eth, L) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  const C = (h, k = 1) => { const c = new THREE.Color(h), g = c.r * 0.21 + c.g * 0.72 + c.b * 0.07; return { value: c.lerp(new THREE.Color(g, g, g), 0.24).multiplyScalar(k) }; }, J = pack.joints[sx];
  const u = { tSkin: { value: tex(pick(`skin_${sx}${eth}`, skinUrls[`./assets/people/skin_${sx}${eth}.webp`]), true) }, tCloth: { value: tex(pick('cloth_d', clothDUrl)) }, tClothN: { value: tex(pick('cloth_n', clothNUrl)) }, tHair: { value: tex(pick('hair', hairUrl)) },
    uSkinT: { value: new THREE.Vector3(...L.tint) }, uShirt: C(L.shirt, 0.80), uPants: C(L.pants, 0.95), uHair: C(L.hair), uPrint: C(L.print), uPrintOn: { value: L.printOn }, tPrint: { value: printTexture() }, uPB: { value: new THREE.Vector4(...L.printBox) }, uPT: { value: sx === 'f' ? 1 : 0 }, uHat: C(L.hatC || '#888'), uHat2: C(L.hat2 || '#444'), uDenim: { value: L.denim }, uTrim: C(L.trim || '#000'), uTrim2: C(L.trim2 || '#111'),
    uCold: coldWear, uArm: { value: new THREE.Vector2(...['armL', 'handR'].map((n) => pack.bones.indexOf(n))) }, uWear: { value: L.wear }, uJ: { value: new THREE.Vector4(J.handL[1], J.armL[1], J.head[1] - 0.035, J.shinL[1]) } };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPart; varying vec2 vPU; varying vec3 vRest; varying float vPart, vCov; varying vec3 vRN; uniform float uCold, uWear; uniform vec4 uJ; uniform vec2 uArm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPU = uv; vRest = position; vPart = aPart.x; vRN = normal; vCov = 0.; if (aPart.x > .5 && aPart.x < 1.5) transformed += normal * .005; // the shirt hangs just clear of the skin\n\n      if (uCold * uWear > .5 && aPart.x < .5 && position.y < uJ.y + .04) { // sleeve and trouser leg stand off the skin\n        bool arm = skinIndex.x > uArm.x - .5 && skinIndex.x < uArm.y + .5 || position.y > uJ.x + .16 && abs(position.x) > .115; float e = arm ? smoothstep(uJ.x - .012, uJ.x + .012, position.y) : step(position.y, uJ.x + .12) * step(1.5, uWear);\n        vCov = arm ? e : -e; float f = sin(position.y * 61. + position.z * 40.) * sin(position.y * 27. - position.x * 55.);\n        transformed += normal * e * (arm ? mix(.007, .015 + .0045 * f, smoothstep(uJ.x + .03, uJ.x + .09, position.y)) : .022 + .006 * f);\n      }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vPU; varying vec3 vRest; varying float vPart, vCov; varying vec3 vRN; uniform sampler2D tSkin, tCloth, tClothN, tHair; uniform vec3 uSkinT, uShirt, uPants, uHair, uPrint, uHat, uHat2, uTrim, uTrim2; uniform float uPrintOn, uDenim, uPT; uniform vec4 uPB; uniform sampler2D tPrint; uniform vec4 uJ; float pRough; vec2 pN; float pSkin = 0.; float pHair = 0.;
${SUIT}`)
      .replace('#include <map_fragment>', `{
        float P = floor(vPart + .5); vec2 dx = dFdx(vPU), dy = dFdy(vPU); vec3 c; pN = vec2(0.);
        if (P < .5 || (P > 3.5 && P < 4.5)) { c = textureGrad(tSkin, vPU, dx, dy).rgb; if (P < .5) { c *= uSkinT; pSkin = 1.; pRough = .52; } else pRough = .12; }
        if (P < .5 && abs(vCov) > .5) { bool arm = vCov > 0.; float cuff = arm ? 1. - smoothstep(uJ.x + .045, uJ.x + .049, vRest.y) : 0.; pSkin = 0.; pRough = .88;
          c = (arm ? uShirt : uPants) * (.84 + .10 * sin(vRest.y * 61. + vRest.z * 40.) * sin(vRest.y * 27. - vRest.x * 55.)) * (1. - cuff * (.14 + .10 * sin(atan(vRest.z, abs(vRest.x) - .3) * 60.))); }
        if (P > .5 && P < 3.5) { vec4 t = textureGrad(tCloth, vPU, dx, dy); float d = t.r * 2.; pN = (textureGrad(tClothN, vPU, dx, dy).xy * 2. - 1.) * (P < 1.5 ? .9 : P < 2.5 ? 1. : 0.);
          if (P < 1.5) { c = uShirt * mix(1., d, .8); if (uPrintOn > .5 && vRN.z > .15) { vec2 q = vec2(vRest.x, uPB.x - vRest.y) / uPB.yz + .5; if (all(greaterThan(q, vec2(0.))) && all(lessThan(q, vec2(1.)))) c = mix(c, uPrint * mix(1., d, .8), textureGrad(tPrint, q, vec2(dFdx(vRest.x), dFdx(-vRest.y)) / uPB.yz, vec2(dFdy(vRest.x), dFdy(-vRest.y)) / uPB.yz).r); } pRough = .88; }
          else if (P < 2.5) { c = uPants * mix(1., d, uDenim); c += (d - 1.) * uDenim * .045; pRough = .84; } else { c = vec3(t.r * t.r) * 1.05 + .015; pRough = .62; } }
        else if (P < 4.5) {} else if (P < 6.5 || (P > 7.5 && P < 8.5)) { vec4 t = textureGrad(tHair, vPU, dx, dy); if (t.a < (P < 6.5 ? .30 : .42)) discard; float l = t.r; c = P > 5.5 && P < 6.5 ? vec3(.012) : uHair * (.30 + 1.05 * l * l); pRough = .46; pHair = 1.; }
        else if (P < 7.5) c = suitCol(vRest, vRN, pRough);
        else { c = mix(uHat, uHat2, vPU.x); c *= .96 + .04 * sin(vRest.y * 2400.) * sin(vRest.x * 2400.) * clamp(1. - length(fwidth(vRest)) * 500., 0., 1.); pRough = .86; }
        diffuseColor.rgb = max(c, 0.); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pRough;')
      .replace('#include <normal_fragment_maps>', `if (dot(pN, pN) > 1e-5) { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vPU), s1 = dFdy(vPU); vec3 q1p = cross(q1, normal), q0p = cross(normal, q0); vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y; float dt = max(dot(T, T), dot(B, B)); float sc = dt == 0. ? 0. : inversesqrt(dt); normal = normalize(normal + (T * pN.x - B * pN.y) * sc * faceDirection); }`)
      // light carried under the skin: a soft red spill past the shadow edge
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
        { float w = dot(normal, directionalLights[0].direction); reflectedLight.directDiffuse += pSkin * diffuseColor.rgb * directionalLights[0].color * vec3(.20, .055, .03) * smoothstep(-.35, .05, w) * (1. - smoothstep(.05, .45, w)) * .16; }
#endif`);
  };
  m.customProgramCacheKey = () => 'person2';
  mats.push(m);
  return m;
}

const REDS = new Set(['#c8102e', '#354ca1', '#f4f4f0', '#1d1f24', '#9aa1a8']);
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };

/** A person (or the Spider-Mustang). Origin at the feet, facing +z. look: { suit, shirt, pants, skin, hair, hairStyle, hat, backpack }. */
export function makePerson(look) {
  const suit = look.suit || 'student', hero = suit === 'spidey' || suit === 'stealth';
  const r = (k) => hash(k + JSON.stringify(look));
  const skinI = ['#f3d2b8', '#e5b590', '#c68b62', '#9a6440', '#6b4129'].indexOf(look.skin);
  const sx = hero ? 'm' : look.hairStyle === 'long' || look.hairStyle === 'bun' ? 'f' : 'm';
  const eth = hero ? 0 : skinI >= 3 ? 2 : skinI === 2 ? 1 : skinI === 1 && r('e') < 0.4 ? 1 : 0;
  const tint = [[1.03, 1.0, 0.98], [0.97, 0.93, 0.88], [0.80, 0.68, 0.58], [1.75, 1.62, 1.5], [1.12, 1.05, 1.0]][Math.max(0, skinI)];
  const shorts = ['#c9b48d', '#7a7d82', '#e9e4d8', '#2b3a5c'].includes(look.pants);
  const outfit = hero ? 'suit' : sx === 'm' ? (shorts && r('s') < 0.65 ? 'shorts' : r('o') < 0.72 ? 'tee' : 'long') : (shorts && r('s') < 0.7 ? 'shorts' : 'tee');
  const hair = sx === 'f' ? (look.hairStyle === 'bun' ? 'ponytail01' : r('h') < 0.62 ? 'long01' : 'bob02') : look.hairStyle === 'buzz' ? (eth === 2 ? 'buzz' : 'short04') : (r('h') < 0.55 ? 'short01' : 'short02');
  const hat = look.hat || 'none', bag = !hero && !!look.backpack;
  const printBox = sx === 'm' ? [1.295, 0.215, 0.1075, 0] : [1.160, 0.175, 0.0875, 0]; // height, width and depth of the chest print
  const L = { wear: hero ? 0 : outfit === 'shorts' ? 2 : 1, tint, printBox, shirt: look.shirt, pants: look.pants, hair: look.hair, denim: look.pants === '#2b3a5c' ? 0.95 : 0.42,
    print: look.shirt === '#f4f4f0' || look.shirt === '#9aa1a8' ? '#c8102e' : '#f2f0ea', printOn: REDS.has(look.shirt) && r('p') < 0.62 ? 1 : 0,
    hatC: hat === 'cowboy' ? '#bda27a' : hat === 'cap' ? (r('c') < 0.45 ? '#a01525' : r('c') < 0.7 ? '#27365f' : '#d8d2c4') : hat === 'beanie' ? ['#2c3b66', '#8f1a26', '#3c3f45', '#d5cdbd', '#2f4a38'][Math.floor(r('b') * 5)] : look.shirt === '#1d1f24' ? '#33477f' : '#23252b', hat2: hat === 'cowboy' ? '#4a3020' : hat === 'beanie' ? ['#8f1a26', '#e0d9ca', '#55585f', '#a5876a', '#24382c'][Math.floor(r('b') * 5)] : '#15161a' };
  if (suit === 'spidey') Object.assign(L, { shirt: '#b5101f', pants: '#17398c', trim: '#0b0a0d', trim2: '#08080a' });
  if (suit === 'stealth') Object.assign(L, { shirt: '#16181e', pants: '#23262e', trim: '#4a4f5c', trim2: '#e6e9ee' });

  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const J = pack.joints[sx], P = { spine: 'hips', neck: 'spine', head: 'neck', armL: 'spine', foreL: 'armL', handL: 'foreL', armR: 'spine', foreR: 'armR', handR: 'foreR', legL: 'hips', shinL: 'legL', footL: 'shinL', legR: 'hips', shinR: 'legR', footR: 'shinR' };
  const B = {}, inv = [];
  const bones = pack.bones.map((n) => { const b = new THREE.Bone(); b.name = n; B[n] = b; inv.push(new THREE.Matrix4().makeTranslation(-J[n][0], -J[n][1], -J[n][2])); return b; });
  for (const n of pack.bones) { const p = P[n], a = J[n], q = p ? J[p] : [0, 0, 0]; B[n].position.set(a[0] - q[0], a[1] - q[1], a[2] - q[2]); (p ? B[p] : body).add(B[n]); }
  const phone = !hero && r('f') < 0.18, lods = build(sx, eth, outfit, hair, hat, bag, phone);
  const mesh = new THREE.SkinnedMesh(lods[0], material(sx, eth, L));
  mesh.boundingSphere = lods[0].boundingSphere; mesh.boundingBox = lods[0].boundingBox;
  mesh.castShadow = mesh.receiveShadow = true;
  body.add(mesh); mesh.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4());
  let level = 0; const wp = new THREE.Vector3();
  mesh.onBeforeRender = (_, __, cam) => { // swap detail for the next frame; hysteresis keeps it from chattering
    if (!cam.isPerspectiveCamera) return;
    wp.setFromMatrixPosition(mesh.matrixWorld); const d = wp.distanceTo(cam.position) * Math.tan((cam.fov * Math.PI) / 360) / 0.577;
    const l = d < 11 + (level < 1 ? 1.5 : 0) ? 0 : d < 38 + (level < 2 ? 4 : 0) ? 1 : 2;
    if (l !== level) { level = l; mesh.geometry = lods[l]; }
  };
  const size = hero ? 1 : 0.955 + r('z') * 0.085; body.scale.setScalar(size);
  g.userData = { ...B, body, mesh, J, phase: Math.random() * 6, riding: false, pose: 'walk', swingHand: 1, steerLean: 0, idle: Math.random() * 40, style: r('w'), phone };
  return g;
}

export function disposePerson(p) { p.userData.mesh?.material.dispose(); p.userData.mesh?.skeleton.dispose(); }

const bump = (p, c, w) => { let d = (p - c) / (Math.PI * 2); d -= Math.round(d); d *= Math.PI * 2; return Math.exp(-(d * d) / (w * w)); };
const ease = (o, k, v, a) => { o[k] += (v - o[k]) * a; };

/** Put the hips where the lower of the two feet just touches the ground. */
function plant(u) {
  const J = u.J, th = J.legL[1] - J.shinL[1], sh = J.shinL[1] - J.footL[1], an = J.footL[1];
  let low = 1e9;
  for (const s of ['L', 'R']) {
    const a = u['leg' + s].rotation.x, b = a + u['shin' + s].rotation.x, c = b + u['foot' + s].rotation.x;
    const y = -th * Math.cos(a) - sh * Math.cos(b);
    low = Math.min(low, y - an * Math.cos(c) - 0.13 * Math.sin(Math.max(0, c)), y - an * Math.cos(c) + 0.06 * Math.sin(Math.min(0, c)));
  }
  return -low - J.legL[1];
}

const _m = new THREE.Matrix4(), _t = new THREE.Vector3(), _q = new THREE.Quaternion(), _x = new THREE.Vector3(1, 0, 0), _d = new THREE.Vector3(0, -1, 0);
/** Two-bone reach: put a wrist at a point given in the body's own space, elbow hanging down and back. */
function reach(u, s, x, y, z) {
  u.hips.updateMatrix(); u.spine.updateMatrix(); _m.multiplyMatrices(u.hips.matrix, u.spine.matrix).invert(); _t.set(x, y, z).applyMatrix4(_m);
  const arm = u['arm' + s], fore = u['fore' + s], a = fore.position.length(), b = u['hand' + s].position.length(); _t.sub(arm.position);
  const d = Math.min(_t.length(), a + b - 0.002), cos = (p, q, r) => Math.acos(THREE.MathUtils.clamp((p * p + q * q - r * r) / (2 * p * q), -1, 1));
  arm.quaternion.setFromUnitVectors(_d, _t.normalize()).multiply(_q.setFromAxisAngle(_x, cos(a, d, b))); fore.rotation.set(cos(a, b, d) - Math.PI, 0, 0);
}

/** Drive walk/run/bike/scooter/web-swing animation. speed in m/s. */
export function animatePerson(p, speed, dt, airborne = false) {
  const u = p.userData, pose = u.pose === 'walk' && u.riding ? 'bike' : u.pose || (u.riding ? 'bike' : 'walk');
  const A = Math.min(1, dt * 14), clamp = THREE.MathUtils.clamp;
  const set = (T, yb = 0, zb = 0) => { for (const n in T) { const v = T[n], r = u[n].rotation; ease(r, 'x', v[0], A); ease(r, 'y', v[1] || 0, A); ease(r, 'z', v[2] || 0, A); } ease(u.hips.position, 'y', u.J.hips[1] + yb, A); ease(u.hips.position, 'z', u.J.hips[2] + zb, A); };
  if (pose !== 'walk' || airborne) u.air = 0.18;

  if (pose === 'swing') { // hanging from the web by one hand, knees tucked
    const h = u.swingHand || 1, up = [-2.85, 0, h > 0 ? -0.12 : 0.12], back = [0.45, 0, h > 0 ? -0.5 : 0.5];
    set({ [h > 0 ? 'armR' : 'armL']: up, [h > 0 ? 'armL' : 'armR']: back, foreL: [-0.25], foreR: [-0.25], legL: [-1.15, 0, -0.08], legR: [-0.35, 0, 0.08], shinL: [1.55], shinR: [1.0], footL: [0.5], footR: [0.6], spine: [0.10], neck: [-0.1], head: [-0.15], hips: [0] });
    ease(u.body.rotation, 'x', clamp(0.18 + speed * 0.014, 0.18, 0.65), A); ease(u.body.rotation, 'z', clamp(-(u.steerLean || 0) * 0.45, -0.5, 0.5), A); return;
  }
  if (pose === 'air_acro') {
    u.phase += dt * 7; const s = Math.sin(u.phase) * 0.22;
    set({ armL: [-2.0 + s, 0, -0.55], armR: [-1.6 - s, 0, 0.55], foreL: [-0.4], foreR: [-0.55], legL: [-1.2, 0, -0.12], legR: [-0.35, 0, 0.12], shinL: [1.5], shinR: [0.9], footL: [0.5], footR: [0.6], spine: [0.12], neck: [-0.15], head: [-0.2], hips: [0] });
    ease(u.body.rotation, 'x', clamp(0.32 + speed * 0.012, 0.25, 0.72), A); ease(u.body.rotation, 'z', 0, A); return;
  }
  const k = u.body.scale.x;
  if (pose === 'scooter') { // standing on the deck, one foot ahead of the other, both hands on the bar
    set({ legL: [-0.30, 0, 0.09], shinL: [0.28], footL: [0.02], legR: [0.20, 0, -0.09], shinR: [0.16], footR: [-0.36], handL: [0.35], handR: [0.35], spine: [0.10], neck: [-0.04], head: [-0.05], hips: [0] }, 0.145 / k - 0.02, -0.06);
    ease(u.body.rotation, 'x', 0, A); u.body.rotation.z = -(u.steerLean || 0) * 0.22;
    for (const s of ['L', 'R']) reach(u, s, (s === 'L' ? -0.20 : 0.20) / k, 1.150 / k, 0.150 / k); return;
  }
  if (pose === 'sit' || pose === 'lawn') { // on a bench, or on the grass with knees up
    u.idle += dt; const T = u.idle, st = u.style ?? 0.5, look = Math.sin(T * 0.23 + st * 20) * Math.sin(T * 0.11 + st * 5), bench = pose === 'sit', low = u.phone ? 0.26 : 0, w = (st - 0.5) * 0.24;
    const hy = (bench ? 0.545 : 0.125) / k, J = u.J;
    set(bench ? { legL: [-1.47, 0, -0.06 - st * 0.08], legR: [-1.50, 0, 0.06 + st * 0.05], shinL: [1.36 + w], shinR: [1.52 - w], footL: [0.10 - w], footR: [-0.02 + w], spine: [-0.10 + low * 0.6 + Math.sin(T * 1.5) * 0.012], neck: [0.04 + low, look * 0.2], head: [low, look * 0.35], hips: [0] }
      : { legL: [-2.28, 0, -0.10], legR: [-2.10 - st * 0.2, 0, 0.12], shinL: [1.72], shinR: [1.42 + st * 0.3], footL: [0.5], footR: [0.62], spine: [st > 0.5 ? 0.24 : -0.26], neck: [st > 0.5 ? -0.1 : 0.12, look * 0.2], head: [0, look * 0.4], hips: [0], ...(st > 0.5 ? {} : { armL: [0.62, 0, -0.16], armR: [0.62, 0, 0.16], foreL: [-0.05], foreR: [-0.05], handL: [-0.9], handR: [-0.9] }) }, hy - J.hips[1], bench ? -0.06 : 0);
    ease(u.body.rotation, 'x', 0, A); ease(u.body.rotation, 'z', 0, A);
    if (bench) for (const s of ['L', 'R']) { const g = s === 'L' ? -1 : 1; if (u.phone) reach(u, s, g * 0.055, hy + 0.30, 0.27); else reach(u, s, g * (0.10 + 0.05 * st), hy + 0.10, 0.27 + g * w * 0.3); }
    else if (st > 0.5) for (const s of ['L', 'R']) reach(u, s, s === 'L' ? -0.05 : 0.05, 0.36 / k, 0.36);
    return;
  }
  if (pose === 'bike') { // sat on the saddle, feet on the turning pedals, hands on the grips
    const J = u.J, hy = 1.0 / k, hz = -0.235 / k, th = J.legL[1] - J.shinL[1], sh = J.shinL[1] - J.footL[1];
    if (speed > 0.15) u.phase += dt * (0.8 + speed * 0.75);
    set({ handL: [0.35], handR: [0.35], spine: [0.42], neck: [-0.18], head: [-0.20], hips: [0] }, hy - J.legL[1], hz - J.legL[2]); u.hips.position.set(J.hips[0], J.hips[1] + hy - J.legL[1], J.hips[2] + hz - J.legL[2]);
    for (const s of ['L', 'R']) {
      const q = u.phase + (s === 'L' ? 0 : Math.PI), y = (0.285 + 0.165 * Math.cos(q) + 0.115) / k - hy, z = (-0.09 + 0.165 * Math.sin(q) - 0.095) / k - hz, d = Math.min(th + sh - 0.004, Math.hypot(y, z));
      const kn = Math.PI - Math.acos(clamp((th * th + sh * sh - d * d) / (2 * th * sh), -1, 1)), hp = Math.atan2(z, -y) + Math.acos(clamp((th * th + d * d - sh * sh) / (2 * th * d), -1, 1));
      u['leg' + s].rotation.set(-hp, 0, 0); u['shin' + s].rotation.x = kn; u['foot' + s].rotation.x = hp - kn + 0.08 - 0.10 * Math.sin(q);
      reach(u, s, (s === 'L' ? -0.285 : 0.285) / k, 1.030 / k, 0.100 / k);
    }
    ease(u.body.rotation, 'x', 0, A); ease(u.body.rotation, 'z', 0, A); return;
  }

  u.idle += dt;
  const mv = clamp(speed / 0.7, 0, 1), run = THREE.MathUtils.smoothstep(speed, 2.3, 4.6), st = u.style ?? 0.5;
  if (airborne) { // jump: legs split, arms up for balance
    set({ legL: [-0.75, 0, 0], shinL: [0.95], footL: [0.35], legR: [0.18, 0, 0], shinR: [0.65], footR: [0.5], armL: [-0.55, 0, -0.35], armR: [0.35, 0, 0.35], foreL: [-0.9], foreR: [-0.7], spine: [0.08], neck: [0], head: [0], hips: [0] });
    ease(u.body.rotation, 'x', 0.08 * run, A); ease(u.body.rotation, 'z', 0, A); return;
  }
  // a full stride covers this much ground, so planted feet do not slide
  const S = u.J.legL[1] / 0.92, stride = S * (0.62 + 0.55 * Math.min(speed, 2.4) + 0.34 * Math.max(0, speed - 2.4));
  if (speed > 0.05) u.phase += dt * (speed / stride) * Math.PI * 2;
  const amp = mv * (0.30 + 0.07 * Math.min(speed, 2) + run * 0.24), q = u.phase, T = u.idle;
  const a = u.air > 0 ? A : mv < 1 ? Math.min(1, dt * 9) : 1; u.air = Math.max(0, (u.air || 0) - dt);
  const put = (n, x, y = 0, z = 0) => { const r = u[n].rotation; r.x += (x - r.x) * a; r.y += (y - r.y) * a; r.z += (z - r.z) * a; };
  const rest = 1 - mv, sway = Math.sin(T * 0.37 + st * 9) * rest, breathe = Math.sin(T * 1.5) * 0.012 * rest;
  for (const [s, o, sg] of [['L', 0, -1], ['R', Math.PI, 1]]) {
    const f = q + o, c = Math.cos(f);
    const th = -amp * c - run * 0.16 * (1 - c) * 0.5 - mv * 0.04; // forward swing is negative
    const kn = mv * (0.10 + 0.16 * bump(f, 0.75, 0.55) + (0.98 + run * 0.75) * bump(f, 4.35, 0.92 + run * 0.12)) + rest * (0.05 + Math.max(0, sg * sway) * 0.16);
    const pitch = mv * (-0.26 * bump(f, 6.15, 0.42) * (1 - run * 0.6) + (0.62 + run * 0.35) * bump(f, 3.55, 0.62));
    const thR = th - rest * Math.max(0, sg * sway) * 0.09;
    put('leg' + s, thR, 0, sg * (0.006 + rest * 0.025)); put('shin' + s, kn); put('foot' + s, pitch - thR - kn);
    const el = 0.16 + 0.10 * st + mv * 0.16 + run * 1.15, ar = c * (0.42 + run * 0.35) * mv;
    if (u.phone && s === 'R' && run < 0.2) { put('armR', -0.42, 0, -0.02); put('foreR', -1.30, 0, -0.30); put('handR', -0.05, 1.05, 0); } else if (u.talk && rest > 0.9 && s === (st > 0.5 ? 'R' : 'L')) { // talking with one hand
      const g = THREE.MathUtils.smoothstep(Math.sin(T * 0.55 + st * 23), 0.0, 0.5); put('arm' + s, -0.06 - 0.34 * g + 0.05 * g * Math.sin(T * 3.1), 0, sg * (0.05 + 0.10 * g)); put('fore' + s, -0.30 - 1.05 * g + 0.20 * g * Math.sin(T * 4.3 + st), 0, 0); put('hand' + s, 0.1 * g, 0, 0);
    } else { put('arm' + s, ar + 0.02 + run * 0.10, 0, sg * (0.035 + run * 0.06)); put('fore' + s, -el - Math.max(0, -ar) * 0.55, 0, -sg * run * 0.32); put('hand' + s, -0.08); }
  }
  const tw = Math.cos(q) * mv, look = Math.sin(T * 0.23 + st * 20) * Math.sin(T * 0.11 + st * 5);
  put('hips', run * 0.05, -tw * (0.075 + run * 0.06), Math.sin(q) * mv * 0.035 + sway * 0.03);
  put('spine', mv * 0.035 + run * 0.12 + breathe, tw * (0.15 + run * 0.12), -Math.sin(q) * mv * 0.03 - sway * 0.035);
  put('neck', (u.phone ? 0.24 : 0) - breathe - run * 0.07, -tw * 0.04 + look * 0.16 * (rest + 0.35) * (u.phone ? 0.1 : 1)); put('head', (u.phone ? 0.24 : 0) - run * 0.08, -tw * 0.035 + look * 0.26 * (rest + 0.35) * (u.phone ? 0.1 : 1), sway * 0.03);
  const hop = run * mv * 0.055 * Math.abs(Math.sin(q)); // brief flight between running steps
  const y = u.J.hips[1] + plant(u) + hop; u.hips.position.y += (y - u.hips.position.y) * (u.air > 0 ? A : 1);
  u.hips.position.x = -Math.sin(q) * 0.018 * mv + sway * 0.022;
  ease(u.body.rotation, 'x', run * 0.05, A); ease(u.body.rotation, 'z', 0, A); ease(u.body.position, 'y', 0, A);
}

/** Wave both arms (celebration / tagging). */
export function cheer(p, t) {
  const u = p.userData, w = Math.sin(t * 9 + (u.style || 0) * 6);
  u.armL.rotation.set(-2.75 + w * 0.16, 0, -0.32); u.armR.rotation.set(-2.75 - w * 0.16, 0, 0.32);
  u.foreL.rotation.set(-0.45 - w * 0.3, 0, 0); u.foreR.rotation.set(-0.45 + w * 0.3, 0, 0);
}
