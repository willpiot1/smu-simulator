import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import horseUrl from './assets/people/horse.bin?url';
import { NOISE } from './pbr.js';

// Street furniture and bronzes, built from turned, bent and cast parts rather than boxes.

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const merge = (l) => mergeGeometries(l.map((g) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!['position', 'normal'].includes(k)) q.deleteAttribute(k); return q; }));
/** Rod or bar along a smooth path. */
export const rod = (pts, r, seg = 0, sides = 8, tension = 0.5) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V(...p))), false, 'catmullrom', tension), seg || Math.max(1, (pts.length - 1) * 6), r, sides);
export const bar = (a, b, r, sides = 8) => { const A = V(...a), B = V(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), sides); return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())).translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); };
const turned = (pts, seg = 16) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); g.computeVertexNormals(); return g; };
/** Board with eased edges: w (x) by t (y) by d (z). */
export function board(w, t, d, e = 0.006) {
  const s = new THREE.Shape(), a = d / 2 - e, b = t / 2 - e; s.moveTo(-a, -b - e); s.lineTo(a, -b - e); s.quadraticCurveTo(a + e, -b - e, a + e, -b); s.lineTo(a + e, b); s.quadraticCurveTo(a + e, b + e, a, b + e); s.lineTo(-a, b + e); s.quadraticCurveTo(-a - e, b + e, -a - e, b); s.lineTo(-a - e, -b); s.quadraticCurveTo(-a - e, -b - e, -a, -b - e);
  return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 3 }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
}

/** Painted or cast metal with faint handling wear; ages: verdigris amount for bronze. */
export function metal(color, { rough = 0.5, metalness = 0.4, patina = 0, side = THREE.FrontSide } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness, side });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMP, vMN;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vMP = (instanceMatrix * vec4(position, 1.)).xyz; vMN = mat3(instanceMatrix) * normal;
      #else
        vMP = position; vMN = normal;
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMP, vMN; float mW; ${NOISE}`)
      .replace('#include <map_fragment>', `{ vec3 p = vMP; mW = fbm2(p.xz * 5. + p.y * 3.7) ; float f = vnoise(p.xy * 38. + p.z * 31.); diffuseColor.rgb *= .94 + .12 * mW; mW = mix(mW, f, .4);
        ${patina ? `float up = smoothstep(.1, .9, vMN.y); float g = smoothstep(.45, 1.05, mW * .35 + up * .75) * ${patina.toFixed(2)}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.095, .15, .12), g * .7); mW = mix(mW, .5, .6) + g * .5;` : ''} }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * (.8 + .5 * mW), .12, 1.);')
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = metalness${patina ? ' * clamp(1.4 - mW, .3, 1.)' : ''};`);
  };
  m.customProgramCacheKey = () => 'metal' + patina;
  return m;
}
export const bronze = () => metal('#3a2a1d', { rough: 0.46, metalness: 0.62, patina: 0.55 });

/** Stained hardwood: grain runs along x of the part. */
export function wood(color = '#7a4b2c') {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.62 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying float vWI;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vWP = position; vWI = 0.;
      #ifdef USE_INSTANCING
        vWI = fract(instanceMatrix[3].x * .37 + instanceMatrix[3].z * .71);
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying float vWI; ${NOISE}`)
      .replace('#include <map_fragment>', '{ float b = floor(vWP.z * 9.3 + vWP.y * 7.1) + vWI * 37.; vec2 g = vec2(vWP.x * 1.6 + b * 7.3, (vWP.z + vWP.y) * 34. + b); float a = vnoise(g + vnoise(g * .5) * 1.5), f = vnoise(g * vec2(6., 5.)); diffuseColor.rgb *= (.62 + .55 * a) * (.86 + .26 * f) * (.85 + .3 * h21(vec2(b, 3.))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.4))), .22 * vnoise(vWP.xz * 3.)); }');
  };
  return m;
}

/** Park bench: slatted seat and curved back on cast-iron ends. Faces +z. Returns [timber, iron]. */
export function benchGeometry() {
  const L = 1.78, t = [], i = [];
  for (let k = 0; k < 6; k++) { const u = k / 5, z = 0.21 - u * 0.43, y = 0.445 + 0.016 * Math.cos(u * 3.1) - u * 0.022; t.push(board(L, 0.028, 0.068).rotateX(0.06 - (u < 0.1 ? -0.25 : 0)).translate(0, y, z)); }
  for (let k = 0; k < 5; k++) { const u = k / 4, y = 0.56 + u * 0.33, z = -0.255 - u * 0.095 - 0.022 * Math.sin(u * 3.1); t.push(board(L, 0.026, 0.066).rotateX(Math.PI / 2 - 0.24).translate(0, y, z)); }
  for (const x of [-0.78, 0, 0.78]) {
    i.push(rod([[x, 0.03, 0.25], [x, 0.24, 0.17], [x, 0.41, 0.20]], 0.020), rod([[x, 0.03, -0.36], [x, 0.22, -0.23], [x, 0.42, -0.235], [x, 0.66, -0.305], [x, 0.925, -0.385]], 0.020), rod([[x, 0.42, 0.215], [x, 0.405, 0], [x, 0.415, -0.235]], 0.018));
    for (const z of [0.25, -0.36]) i.push(turned([[0, 0.032], [0.035, 0.03], [0.045, 0.012], [0.046, 0]], 12).translate(x, 0, z));
    i.push(rod([[x, 0.05, 0.235], [x, 0.17, -0.05], [x, 0.05, -0.33]], 0.011));
    if (x) i.push(rod([[x, 0.41, 0.20], [x, 0.60, 0.225], [x, 0.665, 0.17], [x, 0.66, -0.05], [x, 0.675, -0.30]], 0.019), rod([[x, 0.47, 0.17], [x, 0.56, 0.05], [x, 0.52, -0.06], [x, 0.60, -0.16], [x, 0.655, -0.10]], 0.009));
  }
  return [merge(t), merge(i)];
}

/** Campus lantern post: returns [iron, glass]. Lantern centre is 4.3 m up; the banner arm reaches along +x. */
export function lampGeometry() {
  const iron = [], glass = [], P = [];
  const flute = (y0, y1, r0, r1, n, d) => { const g = new THREE.CylinderGeometry(1, 1, y1 - y0, n * 4, 1, true), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getZ(k), a = Math.atan2(z, x), y = p.getY(k) + (y0 + y1) / 2, f = (y - y0) / (y1 - y0), r = (r0 + (r1 - r0) * f) * (1 - d * Math.pow(Math.abs(Math.cos(a * n / 2)), 6)); p.setXYZ(k, Math.cos(a) * r, y, Math.sin(a) * r); } g.computeVertexNormals(); return g; };
  iron.push(turned([[0.235, -0.3], [0.235, 0.10], [0.225, 0.13], [0.19, 0.15], [0.185, 0.19], [0.165, 0.21]], 24), flute(0.20, 0.66, 0.165, 0.118, 12, 0.10), turned([[0.118, 0.655], [0.142, 0.675], [0.146, 0.70], [0.125, 0.725], [0.102, 0.75], [0.088, 0.80]], 20));
  iron.push(flute(0.79, 3.72, 0.086, 0.056, 10, 0.12), turned([[0.056, 3.71], [0.080, 3.73], [0.084, 3.75], [0.066, 3.78], [0.058, 3.86], [0.074, 3.90], [0.115, 3.95], [0.160, 3.985], [0.166, 4.01], [0.15, 4.03], [0, 4.03]], 20));
  iron.push(bar([-0.30, 3.60, 0], [0.62, 3.60, 0], 0.014), bar([0, 2.44, 0], [0.62, 2.44, 0], 0.012));
  for (const x of [-0.30, 0.62]) iron.push(new THREE.SphereGeometry(0.024, 10, 8).translate(x, 3.60, 0)); iron.push(new THREE.SphereGeometry(0.02, 8, 6).translate(0.62, 2.44, 0));
  // eight-sided lantern, wider at the top, glazed between slim bars
  const N = 8, r0 = 0.142, r1 = 0.218, y0 = 4.045, y1 = 4.53;
  for (let k = 0; k < N; k++) { const a = (k / N) * Math.PI * 2, b = ((k + 1) / N) * Math.PI * 2, c = (r, t, y) => [Math.cos(t) * r, y, Math.sin(t) * r]; iron.push(bar(c(r0, a, y0), c(r1, a, y1), 0.0085, 6), bar(c(r0, a, y0), c(r0, b, y0), 0.011, 6), bar(c(r1, a, y1), c(r1, b, y1), 0.013, 6), bar(c(r0 + (r1 - r0) * 0.74, a, y0 + (y1 - y0) * 0.74), c(r0 + (r1 - r0) * 0.74, b, y0 + (y1 - y0) * 0.74), 0.0055, 5)); }
  const gl = new THREE.CylinderGeometry(r1 - 0.007, r0 - 0.005, y1 - y0, N, 1, false); gl.rotateY(-Math.PI / 2 + Math.PI / N * 2); gl.translate(0, (y0 + y1) / 2, 0); glass.push(gl);
  const cap = new THREE.LatheGeometry([[0.262, 4.53], [0.262, 4.548], [0.236, 4.565], [0.185, 4.60], [0.128, 4.67], [0.092, 4.745], [0.086, 4.775], [0.062, 4.79]].map(([a, b]) => new THREE.Vector2(a, b)), N).toNonIndexed(); cap.computeVertexNormals(); iron.push(cap, turned([[0.262, 4.532], [0, 4.531]], N));
  iron.push(turned([[0.062, 4.785], [0.070, 4.80], [0.030, 4.83], [0.022, 4.85], [0.040, 4.88], [0.044, 4.905], [0.030, 4.935], [0.012, 4.96], [0.004, 5.03], [0, 5.035]], 14));
  return [merge(iron), merge(glass)];
}

/** Plain outlines of the lamp post and bench for the distance. */
export function lampFar() { return merge([new THREE.CylinderGeometry(0.066, 0.10, 3.4, 6, 1, true).translate(0, 2.1, 0), new THREE.CylinderGeometry(0.14, 0.22, 0.62, 7, 1, true).translate(0, 0.28, 0), new THREE.CylinderGeometry(0.15, 0.06, 0.24, 6, 1, true).translate(0, 3.93, 0), new THREE.CylinderGeometry(0.05, 0.26, 0.26, 8, 1, true).translate(0, 4.66, 0), new THREE.BoxGeometry(0.92, 0.028, 0.028).translate(0.16, 3.60, 0)]); }
export function lampShadow() { return merge([new THREE.CylinderGeometry(0.105, 0.135, 3.85, 6).translate(0, 2.05, 0), new THREE.CylinderGeometry(0.18, 0.24, 0.65, 6).translate(0, 0.32, 0), new THREE.CylinderGeometry(0.23, 0.17, 0.62, 6).translate(0, 4.30, 0), new THREE.CylinderGeometry(0.05, 0.27, 0.34, 6).translate(0, 4.76, 0), new THREE.BoxGeometry(0.92, 0.08, 0.08).translate(0.16, 3.60, 0)]); }
export function benchFar() {
  return [merge([new THREE.BoxGeometry(1.78, 0.03, 0.46).translate(0, 0.44, 0), new THREE.BoxGeometry(1.78, 0.36, 0.03).rotateX(-0.26).translate(0, 0.74, -0.31)]), merge([-0.78, 0, 0.78].flatMap((x) => [new THREE.BoxGeometry(0.035, 0.46, 0.04).translate(x, 0.22, 0.2), new THREE.BoxGeometry(0.035, 0.92, 0.04).rotateX(-0.14).translate(x, 0.46, -0.31), new THREE.BoxGeometry(0.035, 0.035, 0.52).translate(x, x ? 0.66 : 0.41, -0.06)]))];
}
export function benchShadow() {
  return merge([new THREE.BoxGeometry(1.80, 0.10, 0.50).translate(0, 0.44, 0), new THREE.BoxGeometry(1.80, 0.42, 0.09).rotateX(-0.26).translate(0, 0.75, -0.31), ...[-0.78, 0, 0.78].flatMap((x) => [new THREE.BoxGeometry(0.09, 0.46, 0.09).translate(x, 0.23, 0.2), new THREE.BoxGeometry(0.09, 0.92, 0.09).rotateX(-0.14).translate(x, 0.46, -0.31)])]);
}

/** Banner cloth hung between two rods, bellied a little by the wind. uv kept. */
export function bannerGeometry() {
  const g = new THREE.PlaneGeometry(0.50, 1.13, 8, 14), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = p.getY(i) / 1.13 + 0.5, u = p.getX(i) / 0.5 + 0.5; p.setZ(i, Math.sin(v * Math.PI) * (0.030 + 0.028 * Math.sin(u * 2.6 + 0.4)) * (0.4 + u) + 0.006 * Math.sin(u * 14 + v * 3) * Math.sin(v * Math.PI)); }
  g.translate(0.335, 3.02, 0); g.computeVertexNormals(); return g;
}
/** Banner artwork: solid field, serif initials, hairline rules. Two designs side by side (crimson, blue). */
export function bannerArt() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1158; const g = c.getContext('2d');
  [['#a8142a', '#f4f0e6'], ['#26407f', '#f4f0e6']].forEach(([bg, ink], k) => {
    const x = k * 512; g.fillStyle = bg; g.fillRect(x, 0, 512, 1158); g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(x, 0, 512, 50); g.fillRect(x, 1108, 512, 50);
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 208px "Trajan Pro", Cinzel, Georgia, "Times New Roman", serif';
    'SMU'.split('').forEach((s, i) => g.fillText(s, x + 256, 262 + i * 212));
    g.fillRect(x + 116, 836, 280, 5); g.font = '500 40px Georgia, "Times New Roman", serif'; g.fillText('D A L L A S', x + 256, 890); g.font = 'italic 400 36px Georgia, "Times New Roman", serif'; g.fillText(k ? 'founded 1911' : 'Pony Up!', x + 256, 950); g.fillRect(x + 116, 996, 280, 5);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

let horseG = null;
/** Rearing horse in the round, 1 unit tall, facing +z (from Poly Haven's CC0 "Horse Statue 01"). Fills in when loaded. */
export function rearingHorse(material) {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material); mesh.castShadow = mesh.receiveShadow = true; mesh.visible = false;
  horseG ||= fetch(horseUrl).then((r) => r.arrayBuffer()).then((b) => {
    const raw = gunzipSync(new Uint8Array(b)), buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), [n, m] = new Uint32Array(buf, 0, 2), p = new Int16Array(buf, 8, n * 3), o = (8 + n * 6 + 3) & ~3;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p, (v) => v / 16384), 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, o, m), 1)); g.computeVertexNormals(); return g;
  });
  horseG.then((g) => { mesh.geometry = g; mesh.visible = true; });
  return mesh;
}
