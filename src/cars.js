import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Car bodies lofted from side, plan and section curves: +z = front, y = 0 at the tyres' contact patch.
// top: roofline height along z. belt: shoulder line. glass: windscreen [cowl, header], backlight [header, base].
export const BODIES = {
  sedan: { L: 4.78, W: 1.84, y0: 0.20, wheelR: 0.335, zf: 1.42, zr: -1.40, top: [[2.39, 0.70], [2.25, 0.79], [1.6, 0.93], [1.02, 1.01], [0.20, 1.40], [-0.35, 1.455], [-1.0, 1.40], [-1.78, 1.10], [-2.2, 1.075], [-2.39, 1.02]], belt: [[2.39, 0.62], [2.1, 0.75], [1.5, 0.86], [0.9, 0.91], [-1.0, 0.95], [-2.0, 0.98], [-2.39, 0.94]], screen: [1.02, 0.20], back: [-1.0, -1.78], win: [0.72, -1.30], pillars: [[-0.30, 0.05]], doors: [0.86, -0.32, -1.22], lamp: [0.66, 0.109], tl: [0.80, 0.115], grille: [0.352, 0.158] },
  suv: { L: 4.80, W: 1.92, y0: 0.27, wheelR: 0.375, zf: 1.46, zr: -1.40, trim: 1, top: [[2.40, 0.88], [2.28, 0.97], [1.7, 1.09], [1.18, 1.15], [0.48, 1.62], [-0.1, 1.705], [-1.2, 1.69], [-1.95, 1.62], [-2.27, 1.17], [-2.40, 1.08]], belt: [[2.40, 0.78], [2.1, 0.92], [1.5, 1.01], [0.9, 1.05], [-1.2, 1.09], [-2.40, 1.02]], screen: [1.18, 0.48], back: [-1.95, -2.27], win: [0.90, -1.85], pillars: [[-0.18, 0.05], [-1.12, 0.07]], doors: [1.00, -0.20, -1.14], lamp: [0.83, 0.088], tl: [0.95, 0.158], grille: [0.546, 0.187] },
  pickup: { L: 5.85, W: 2.03, y0: 0.38, wheelR: 0.42, zf: 1.92, zr: -1.72, trim: 0, bed: -0.98, top: [[2.92, 1.12], [2.82, 1.19], [2.2, 1.26], [1.52, 1.30], [0.88, 1.84], [0.3, 1.925], [-0.55, 1.90], [-0.90, 1.25], [-2.92, 1.25]], belt: [[2.92, 1.02], [2.6, 1.12], [1.5, 1.19], [-2.92, 1.24]], screen: [1.52, 0.88], back: [-0.55, -0.90], win: [1.26, -0.66], pillars: [[0.18, 0.06]], doors: [1.36, 0.15, -0.72], lamp: [0.98, 0.136], tl: [1.00, 0.245], grille: [0.669, 0.288] },
  hatch: { L: 4.20, W: 1.78, y0: 0.20, wheelR: 0.32, zf: 1.28, zr: -1.28, top: [[2.10, 0.70], [1.98, 0.80], [1.45, 0.95], [1.02, 1.02], [0.28, 1.43], [-0.3, 1.485], [-1.1, 1.45], [-1.62, 1.36], [-2.00, 1.06], [-2.10, 0.98]], belt: [[2.10, 0.62], [1.8, 0.77], [1.3, 0.88], [0.8, 0.92], [-1.2, 0.98], [-2.10, 0.92]], screen: [1.02, 0.28], back: [-1.62, -2.00], win: [0.74, -1.42], pillars: [[-0.28, 0.05]], doors: [0.86, -0.30, -1.16], lamp: [0.68, 0.116], tl: [0.84, 0.144], grille: [0.334, 0.144] },
};

const curve = (pts) => (z) => { // monotone cubic through control points sorted front to back
  let i = 0; while (i < pts.length - 2 && z < pts[i + 1][0]) i++;
  const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], h = x1 - x0, m = (y1 - y0) / h, sl = (a, b) => (b[1] - a[1]) / (b[0] - a[0]);
  const lim = (p, q) => (p * q <= 0 ? 0 : (2 * p * q) / (p + q)), d0 = i ? lim(sl(pts[i - 1], pts[i]), m) : m, d1 = i < pts.length - 2 ? lim(m, sl(pts[i + 1], pts[i + 2])) : m;
  const t = Math.min(1, Math.max(0, (z - x0) / h)), t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * d0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * d1;
};

/** detail 0 = distant stand-in: same outline, no wheel arches, trim or alloys. */
export function carGeometry(B, detail = 1) {
  const hw = B.W / 2, hl = B.L / 2, top = curve(B.top), belt = curve(B.belt), S = THREE.MathUtils.smoothstep;
  const archR = B.wheelR + 0.065, half = (z) => hw * (1 - 0.17 * S(Math.abs(z), hl - 0.62, hl) ** 1.6);
  const arch = (z) => { let y = B.y0; if (!detail) return y + 0.06; for (const c of [B.zf, B.zr]) { const d = z - c; if (Math.abs(d) < archR) y = Math.max(y, B.wheelR + Math.sqrt(archR * archR - d * d)); } return y; };
  // stations: even spacing plus a line at every feature edge
  const edge = [hl, -hl, ...B.screen, ...B.back, ...B.win, ...(B.bed ? [B.bed, B.bed + 0.05] : [])];
  for (const [p, w] of B.pillars) edge.push(p + w, p - w);
  if (detail) for (const c of [B.zf, B.zr]) for (let k = -8; k <= 8; k++) edge.push(c + archR * Math.sin((k / 8) * Math.PI / 2) * 0.9999);
  for (let z = hl - 0.12; z > -hl; z -= detail ? 0.14 : 0.9) edge.push(z);
  const Z = edge.sort((a, b) => b - a).filter((z, i, a) => !i || a[i - 1] - z > 0.004);
  const section = (z) => {
    const w = half(z), Y = top(z), b = Math.min(belt(z), Y - 0.02), a = arch(z), y0 = B.y0, cab = S(Y - b, 0.12, 0.26), lerp = THREE.MathUtils.lerp, up = (y, k) => Math.max(y, Math.min(a + k, b - 0.08 + k * 0.4));
    const x6 = w * 0.905 - 0.36 * Math.max(0, Y - b - 0.11), hood = [[w * 0.90, b + (Y - b) * 0.42], [w * 0.76, b + (Y - b) * 0.78], [w * 0.56, Y - 0.012], [w * 0.28, Y - 0.003], [0, Y]], roof = [[w * 0.905, b + 0.028], [x6, Y - 0.085], [x6 - 0.055, Y - 0.026], [w * 0.36, Y - 0.005], [0, Y]];
    return [[w * 0.93, up(y0, 0)], [w * 0.985, up(y0 + 0.07, 0.012)], [w * 1.0, up(y0 + 0.24, 0.05)], [w * 1.0, up(lerp(y0, b, 0.72), 0.09)], [w * 0.985, b - 0.055], [w * 0.945, b], ...hood.map((h, i) => [lerp(h[0], roof[i][0], cab), lerp(h[1], roof[i][1], cab)])];
  };
  const P = [], tag = [], quad = (a, b, c, d, t) => { P.push(...a, ...b, ...c, ...a, ...c, ...d); tag.push(t, t); };
  const rows = Z.map(section), n = rows[0].length;
  const inR = (z, r) => z < Math.max(...r) && z > Math.min(...r);
  for (let i = 0; i < Z.length - 1; i++) {
    const zm = (Z[i] + Z[i + 1]) / 2;
    for (let j = 0; j < n - 1; j++) {
      let t = 0;
      if (j === 6 && inR(zm, B.win) && !B.pillars.some(([p, w]) => Math.abs(zm - p) < w)) t = 1;
      if (j >= 8 && (inR(zm, B.screen) || inR(zm, B.back))) t = 1;
      if (j === 6 && inR(zm, B.win) && t === 0) t = 2;
      if (B.bed && zm < B.bed && j >= 6) t = 2;
      if (B.trim && j < 1) t = 2;
      const v = (k, jj, s) => [s * rows[k][jj][0], rows[k][jj][1], Z[k]];
      quad(v(i, j, 1), v(i + 1, j, 1), v(i + 1, j + 1, 1), v(i, j + 1, 1), t); quad(v(i, j, -1), v(i, j + 1, -1), v(i + 1, j + 1, -1), v(i + 1, j, -1), t);
    }
  }
  // bowed nose and tail panels, then lamps, grille and plates laid on their surface
  const cap = (end, x, y) => { const w = half(end * hl), q = Math.min(1, Math.abs(x) / w), k = (y - B.y0) / (top(end * hl) - B.y0); return end * (hl + 0.10 * (1 - q * q) + 0.05 * Math.sin(Math.PI * Math.min(1, Math.max(0, k * 1.05))) * (1 - q ** 6)); };
  for (const [e, r] of [[1, rows[0]], [-1, rows[Z.length - 1]]]) {
    const ys = r, N = detail ? 7 : 2, line = (j) => { const o = []; for (let k = -N; k <= N; k++) { const x = (k / N) * ys[j][0]; o.push([x, ys[j][1], cap(e, x, ys[j][1])]); } return o; };
    let a = line(0);
    for (let j = 1; j < n; j++) { const b = line(j); for (let k = 0; k < 2 * N; k++) (e > 0 ? quad(a[k], a[k + 1], b[k + 1], b[k], B.trim && j < 2 ? 2 : 0) : quad(a[k + 1], a[k], b[k], b[k + 1], B.trim && j < 2 ? 2 : 0)); a = b; }
  }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g = toCreasedNormals(g, 0.62);
  const split = (t) => { const p = [], q = []; tag.forEach((k, i) => { if (k === t) for (let v = i * 9; v < i * 9 + 9; v++) { p.push(g.attributes.position.array[v]); q.push(g.attributes.normal.array[v]); } }); const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); return o; };
  const patch = (e, x0, x1, y0, y1, off, taper = 0) => {
    const p = [], uv = [], N = 8, M = 3, at = (i, j) => { const u = i / N, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * (j / M) * (1 - taper * (1 - u)) + taper * 0.5 * (y1 - y0) * (1 - u); return [x, y, cap(e, x, y) + e * off]; };
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1), A = [i / N, j / M], C2 = [(i + 1) / N, j / M], C3 = [(i + 1) / N, (j + 1) / M], D4 = [i / N, (j + 1) / M]; if ((x1 > x0) === (e > 0)) { p.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(...A, ...C2, ...C3, ...A, ...C3, ...D4); } else { p.push(...a, ...c, ...b, ...a, ...d, ...c); uv.push(...A, ...C3, ...C2, ...A, ...D4, ...C3); } }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); o.computeVertexNormals(); return o;
  };
  // colour-by-vertex pieces: rubber, black trim, alloy, plates
  const parts = [], add = (geo, c) => { geo = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k); const m = geo.attributes.position.count; geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(m * 3).map((_, i) => c[i % 3]), 3)); parts.push(geo); };
  const BLACK = [0.012, 0.012, 0.013], RUB = [0.018, 0.018, 0.019], ALLOY = [0.52, 0.53, 0.55], GRILL = [0.02, 0.02, 0.022];
  add(split(2), BLACK);
  add(new THREE.BoxGeometry(B.W - 0.42, 0.55, B.L - 0.5).translate(0, B.y0 + 0.30, 0), [0.004, 0.004, 0.004]);
  if (!detail) { // one buffer, coloured by vertex; white parts take the instance's paint colour
    for (const s of [-1, 1]) for (const z of [B.zf, B.zr]) add(new THREE.CylinderGeometry(B.wheelR, B.wheelR, 0.24, 9).rotateZ(Math.PI / 2).translate(s * (hw - 0.11), B.wheelR, z), [0.03, 0.03, 0.032]);
    add(split(1), [0.008, 0.012, 0.015]);
    for (const e of [1, -1]) for (const s of [-1, 1]) { const [y, h] = e > 0 ? B.lamp : B.tl; add(new THREE.PlaneGeometry(hw * 0.36, h).rotateY(e > 0 ? 0 : Math.PI).translate(s * hw * 0.62, y, e * (hl + 0.075)), e > 0 ? [0.30, 0.30, 0.28] : [0.16, 0.008, 0.008]); }
    return { paint: split(0), dark: mergeGeometries(parts) };
  }
  const R = B.wheelR, wW = 0.225, tyre = new THREE.LatheGeometry([[R * 0.66, -wW / 2 + 0.01], [R * 0.80, -wW / 2], [R * 0.95, -wW / 2 + 0.012], [R, -wW / 2 + 0.045], [R, wW / 2 - 0.045], [R * 0.95, wW / 2 - 0.012], [R * 0.80, wW / 2], [R * 0.66, wW / 2 - 0.01]].map(([x, y]) => new THREE.Vector2(x, y)), 30).rotateZ(-Math.PI / 2);
  for (const s of [-1, 1]) for (const z of [B.zf, B.zr]) {
    const x = s * (hw - wW / 2 - 0.015), pl = (o) => o.translate(x, R, z);
    add(pl(tyre.clone()), RUB); add(pl(new THREE.CylinderGeometry(R * 0.66, R * 0.66, 0.02, 24).rotateZ(Math.PI / 2).translate(s * 0.01, 0, 0)), [0.02, 0.02, 0.022]);
    add(pl(new THREE.TorusGeometry(R * 0.655, 0.014, 6, 30).rotateY(Math.PI / 2).translate(s * (wW / 2 - 0.012), 0, 0)), ALLOY);
    add(pl(new THREE.CylinderGeometry(R * 0.17, R * 0.20, 0.035, 14).rotateZ(-s * Math.PI / 2).translate(s * (wW / 2 - 0.035), 0, 0)), ALLOY);
    for (let k = 0; k < 10; k++) { const a = Math.floor(k / 2) * 1.2566 + (k % 2 ? 0.17 : -0.17); add(pl(new THREE.BoxGeometry(0.022, R * 0.52, 0.034).translate(s * (wW / 2 - 0.034), R * 0.40, 0).rotateX(a)), ALLOY); }
  }
  add(patch(1, -B.grille[0] * hw, B.grille[0] * hw, B.lamp[0] - B.grille[1] / 2, B.lamp[0] + B.grille[1] / 2, 0.005), GRILL);
  add(patch(1, -0.62 * hw, 0.62 * hw, B.y0 + 0.06, B.y0 + 0.06 + 0.15, 0.005), GRILL);
  add(patch(-1, -0.70 * hw, 0.70 * hw, B.y0 + 0.02, B.y0 + 0.16, 0.005), GRILL);
  for (let k = 1; k < 5; k++) add(patch(1, -B.grille[0] * hw * 0.96, B.grille[0] * hw * 0.96, B.lamp[0] - B.grille[1] / 2 + (k / 5) * B.grille[1] - 0.005, B.lamp[0] - B.grille[1] / 2 + (k / 5) * B.grille[1] + 0.005, 0.011), [0.22, 0.22, 0.23]);
  for (const e of [1, -1]) add(patch(e, -0.168, 0.168, e > 0 ? B.y0 + 0.157 : B.tl[0] - 0.273, e > 0 ? B.y0 + 0.323 : B.tl[0] - 0.097, 0.011), [0.03, 0.03, 0.032]); // plate surround
  add(patch(1, -0.045, 0.045, B.lamp[0] - 0.022, B.lamp[0] + 0.022, 0.017), ALLOY); add(patch(-1, -0.055, 0.055, B.tl[0] - 0.004, B.tl[0] + 0.022, 0.012), ALLOY); // badges
  for (const s of [-1, 1]) add(patch(-1, s * 0.70 * hw, s * 0.86 * hw, B.y0 + 0.24, B.y0 + 0.275, 0.009), [0.22, 0.008, 0.008]); // bumper reflectors
  for (const e of [1, -1]) add(patch(e, -0.155, 0.155, e > 0 ? B.y0 + 0.17 : B.tl[0] - 0.26, e > 0 ? B.y0 + 0.31 : B.tl[0] - 0.11, 0.014), [0.62, 0.63, 0.62]);
  const paint = [split(0)];
  const mz = B.screen[0] - 0.30, my = belt(mz) + 0.10; // door mirrors
  for (const s of [-1, 1]) { const m = new THREE.SphereGeometry(1, 14, 10).scale(0.115, 0.078, 0.062).translate(s * (hw + 0.075), my, mz).toNonIndexed(); m.deleteAttribute('uv'); paint.push(m); add(new THREE.BoxGeometry(0.17, 0.095, 0.008).translate(s * (hw + 0.075), my, mz - 0.058), [0.10, 0.12, 0.14]); add(new THREE.BoxGeometry(0.10, 0.03, 0.05).translate(s * (hw - 0.02), my - 0.05, mz), BLACK); }
  const lampP = (e, [y, h], a, b, taper) => mergeGeometries([-1, 1].map((s) => patch(e, s * a * hw, s * b * hw, y - h / 2, y + h / 2, 0.008, taper)));
  return { paint: mergeGeometries(paint), glass: split(1), dark: mergeGeometries(parts), head: lampP(1, B.lamp, 0.46, 0.80, 0.45), tail: lampP(-1, B.tl, 0.42, 0.81, 0.35) };
}

/** Clear-coated paint with door shuts, handles and a filler cap drawn at their real positions. */
export function paintMaterial(B) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0.25, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.06 });
  const f = (v) => v.toFixed(3), D = B.doors, yb = B.y0 + 0.10;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vL; float ln(float d, float w) { float a = fwidth(d) + 1e-5; return (1. - smoothstep(w, w + a, abs(d))) * min(1., w * 2.5 / a + .15); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float side = smoothstep(${f(B.W / 2 * 0.86)}, ${f(B.W / 2 * 0.90)}, abs(vL.x)), g = 0., in1 = step(${f(yb)}, vL.y) * step(${f(D[2])}, vL.z) * step(vL.z, ${f(D[0])});
  for (int i = 0; i < 3; i++) { float z = i == 0 ? ${f(D[0])} : i == 1 ? ${f(D[1])} : ${f(D[2])}; g = max(g, ln(vL.z - z, .0035) * step(${f(yb)}, vL.y)); }
  g = max(g, ln(vL.y - ${f(yb)}, .0035) * in1); g *= side;
  g = max(g, ln(abs(vL.x) - ${f(B.W / 2 * 0.80)}, .0035) * step(${f(B.screen[0])}, vL.z) * step(vL.z, ${f(B.L / 2 - 0.08)}) * step(${f(B.y0 + 0.4)}, vL.y));
  { float e = smoothstep(${f(B.L / 2 - 0.06)}, ${f(B.L / 2 - 0.02)}, abs(vL.z)), back = e * step(vL.z, 0.), ax = abs(vL.x); // bumper line, tailgate cut and the press line across it
    g = max(g, ln(vL.y - ${f(B.y0 + 0.335)}, .004) * e); g = max(g, ln(ax - ${f(B.W / 2 * 0.74)}, .004) * back * step(${f(B.y0 + 0.335)}, vL.y)); g = max(g, .35 * ln(vL.y - ${f(B.tl[0] - 0.075)}, .006) * back * step(ax, ${f(B.W / 2 * 0.74)})); }
  diffuseColor.rgb *= 1. - .92 * g;
  vec2 h = vec2(min(abs(vL.z - ${f(D[1] + 0.13)}), abs(vL.z - ${f(D[2] + 0.13)})), vL.y - ${f(B.belt[3][1] - 0.115)}); float hd = side * (1. - smoothstep(.0, .012, max(h.x - .085, abs(h.y) - .014))); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .55 + .02, hd * step(.004, abs(h.y + .008)));
}`);
  };
  streetReflections(m, 'carpaint' + B.L);
  return m;
}

/** What a polished car on campus mirrors: a ragged line of trees and brick, with paler sky only above it. */
export function streetReflections(m, key) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ vec3 rw = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix); float az = atan(rw.x, rw.z);
  float line = .20 + .07 * sin(az * 3. + 1.) + .045 * sin(az * 8. + 2.) + .02 * sin(az * 21.), sky = smoothstep(line - .03, line + .05, rw.y);
  vec3 near = mix(vec3(.42, .42, .38), vec3(.24, .27, .18), smoothstep(-.02, .06, rw.y)); vec3 k = mix(near, vec3(.85), sky);
  float a = dot(reflectedLight.indirectSpecular, vec3(.3, .5, .2)); reflectedLight.indirectSpecular = mix(vec3(a), reflectedLight.indirectSpecular, .45) * k;
  #ifdef USE_CLEARCOAT
  float b = dot(clearcoatSpecularIndirect, vec3(.3, .5, .2)); clearcoatSpecularIndirect = mix(vec3(b), clearcoatSpecularIndirect, .45) * k;
  #endif
}`);
  };
  m.customProgramCacheKey = () => key;
  return m;
}
export const glassMaterial = () => streetReflections(new THREE.MeshPhysicalMaterial({ color: '#0d1011', roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 }), 'carglass');

/** Lamp units drawn in their own uv: projector bowls and a light bar in front, ribbed red lens with a reversing light behind. */
export function lampMaterial(m, back) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLu;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLu = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLu;').replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 q = vLu; float rim = smoothstep(0., .05, q.x) * smoothstep(1., .95, q.x) * smoothstep(0., .10, q.y) * smoothstep(1., .90, q.y), k;
  ${back ? `k = .55 + .45 * step(.5, fract(q.x * 14.)) * step(.62, q.y); k *= .65 + .5 * smoothstep(.62, .60, abs(q.y - .8) * 3.); diffuseColor.rgb = mix(diffuseColor.rgb * k, vec3(dot(diffuseColor.rgb, vec3(1.))) * .9, step(q.x, .34) * step(.12, q.y) * step(q.y, .45));`
    : `float d1 = length((q - vec2(.30, .50)) * vec2(2.3, 1.)), d2 = length((q - vec2(.68, .50)) * vec2(2.3, 1.)), d = min(d1, d2); k = .16 + .75 * smoothstep(.36, .33, d) * (1. - .75 * smoothstep(.27, .24, d)) + .95 * smoothstep(.16, .05, d); k = max(k, step(q.y, .16)); diffuseColor.rgb *= k;`}
  diffuseColor.rgb *= .12 + .88 * rim; }`);
  };
  m.customProgramCacheKey = () => 'carlamp' + back + m.type;
  return m;
}
