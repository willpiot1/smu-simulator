import * as THREE from 'three';
import { mergeParts } from './mergeParts.js';
import { surfaceMaterial, NOISE } from './pbr.js';

// A small kit of classical parts (metres), carved rather than boxed: used by Dallas Hall and every campus portico.

export const LIMESTONE = '#c8bca4', CASTSTONE = '#d2cab8', PAINT = '#dcd8cd';
const mats = new Map();
export function stone(color = LIMESTONE) {
  let m = mats.get(color);
  if (!m) mats.set(color, (m = surfaceMaterial('stone', { color, scale: 0.55 })));
  return m;
}

export const merge = parts => mergeParts(parts,['position','normal']);
export const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** Run a moulding profile [[out, y], …] (bottom to top) along a path of [x, z], mitred at the corners. Outward is to the left of travel. */
export function moulding(profile, path, closed = false) {
  const n = path.length, pos = [];
  const dir = (i, j) => { const dx = path[j][0] - path[i][0], dz = path[j][1] - path[i][1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
  const mit = path.map((_, i) => {
    const a = i > 0 ? dir(i - 1, i) : closed ? dir(n - 1, 0) : null, b = i < n - 1 ? dir(i, i + 1) : closed ? dir(n - 1, 0) : null;
    const A = a || b, B = b || a, na = [A[1], -A[0]], nb = [B[1], -B[0]];
    const k = 1 + na[0] * nb[0] + na[1] * nb[1];
    return [(na[0] + nb[0]) / Math.max(k, 0.25), (na[1] + nb[1]) / Math.max(k, 0.25)];
  });
  const P = (i, [o, y]) => [path[i][0] + mit[i][0] * o, y, path[i][1] + mit[i][1] * o];
  for (let s = 0; s < (closed ? n : n - 1); s++) {
    const e = (s + 1) % n;
    for (let k = 0; k < profile.length - 1; k++) {
      const a = P(s, profile[k]), b = P(e, profile[k]), c = P(e, profile[k + 1]), d = P(s, profile[k + 1]);
      pos.push(...a, ...c, ...b, ...a, ...d, ...c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
const arc = (o0, y0, o1, y1, bulge, n = 5) => Array.from({ length: n + 1 }, (_, i) => { // quarter-ish curve between two points
  const t = i / n, s = Math.sin(t * Math.PI) * bulge, dx = o1 - o0, dy = y1 - y0;
  return [o0 + dx * t + dy * s, y0 + dy * t - dx * s];
});
/** Cornice: bed mould, dentil band, soffit, corona, cyma. H ~ 0.95 tall, projecting ~ 0.75, scaled by k. */
export function corniceProfile(y, k = 1) {
  const p = [[0, 0], [0.04, 0], ...arc(0.04, 0.02, 0.12, 0.12, -0.18, 4), [0.12, 0.14], [0.12, 0.34], [0.20, 0.34], ...arc(0.20, 0.35, 0.27, 0.42, -0.2, 3), [0.60, 0.44], [0.60, 0.42], [0.63, 0.42], [0.63, 0.62], [0.66, 0.62], ...arc(0.66, 0.63, 0.80, 0.84, 0.22, 5), [0.82, 0.84], [0.82, 0.90], [0, 0.98]];
  return p.map(([o, v]) => [o * k, y + v * k]);
}
/** Architrave (three fasciae) + plain frieze, h tall. */
export function architraveProfile(y, h) {
  const a = h * 0.44;
  return [[0, y], [0, y + a * 0.28], [0.03, y + a * 0.28], [0.03, y + a * 0.6], [0.06, y + a * 0.6], [0.06, y + a * 0.86], ...arc(0.06, y + a * 0.88, 0.13, y + a * 0.98, -0.2, 3), [0.13, y + a], [0.02, y + a + 0.01], [0.02, y + h]];
}
/** Boxes spaced along a path under a cornice. */
export function dentils(path, y, { w = 0.12, h = 0.17, d = 0.11, gap = 0.1, out = 0.12, closed = false } = {}) {
  const parts = [], n = path.length;
  for (let s = 0; s < (closed ? n : n - 1); s++) {
    const [ax, az] = path[s], [bx, bz] = path[(s + 1) % n], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
    const c = Math.max(1, Math.round((L + out * 2) / (w + gap))), st = (L + out * 2) / c;
    for (let i = 0; i < c; i++) {
      const u = -out + (i + 0.5) * st, g = new THREE.BoxGeometry(w, h, d);
      g.rotateY(Math.atan2(-dz, dx)); g.translate(ax + dx * u + dz * (out + d / 2), y + h / 2, az + dz * u - dx * (out + d / 2));
      parts.push(g);
    }
  }
  return merge(parts);
}

function shaft(r, h, flutes = 24, rows = 10) {
  const segs = flutes * 4, pos = [], idx = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, y = t * h, tap = 1 - 0.16 * Math.pow(Math.max(0, (t - 0.28) / 0.72), 1.7);
    const depth = Math.min(1, Math.min(t, 1 - t) * 26);
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2, f = (i % 4) / 4, k = f === 0 ? 0 : f === 0.5 ? 1 : 0.86; // arris, then a scooped flute
      const R = r * tap * (1 - 0.075 * k * depth);
      pos.push(Math.cos(a) * R, y, Math.sin(a) * R);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < segs; i++) { const n = (i + 1) % segs, a = j * segs + i, b = j * segs + n, c = a + segs, d = b + segs; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const q = g.toNonIndexed(); q.computeVertexNormals(); return q;
}
const lathe = (pts, seg = 40) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

function acanthus(w, h, curl) { // one leaf: a tapered strip that rises and curls out at the tip, with a midrib and lobed edge
  const rows = 9, pos = [], idx = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, over = Math.max(0, t - 0.62) / 0.38, y = h * (t < 0.62 ? t * 1.32 : 0.8184 + 0.18 * Math.sin(over * Math.PI * 0.75)), z = 0.10 * h * t + curl * over * over * h;
    const ww = w * (0.62 + 0.5 * Math.sin(Math.min(1, t * 1.2) * Math.PI * 0.72)) * (1 - 0.72 * over * over) * (j % 2 ? 1 : 0.84);
    pos.push(-ww / 2, y, z - 0.03 * w, -ww / 4, y, z + 0.07 * w, 0, y, z + 0.15 * w, ww / 4, y, z + 0.07 * w, ww / 2, y, z - 0.03 * w);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < 4; i++) { const a = j * 5 + i, c = a + 5; idx.push(a, a + 1, c, a + 1, c + 1, c); idx.push(a, c, a + 1, a + 1, c, c + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const q = g.toNonIndexed(); q.computeVertexNormals(); return q;
}
const mirror = (g, x, y, z) => { // reflect and turn the faces back outward
  g.scale(x, y, z);
  if (g.index) { const I = g.index.array; for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; return g; }
  for (const A of Object.values(g.attributes)) for (let i = 0; i < A.count; i += 3) for (let k = 0; k < A.itemSize; k++) { const p = i * A.itemSize + k, q = p + A.itemSize, t = A.array[p]; A.array[p] = A.array[q]; A.array[q] = t; }
  return g;
};
function volute(r, d) { // spiral scroll as a tapering tube
  const pts = [], N = 34;
  for (let i = 0; i <= N; i++) { const t = i / N, a = t * Math.PI * 4.6, R = r * (1 - 0.86 * t); pts.push(new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, d * 0.35 * t)); }
  return merge([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 56, r * 0.15, 5), new THREE.CylinderGeometry(r * 0.98, r * 0.98, r * 0.2, 20).rotateX(Math.PI / 2)]);
}

// When a scroll projects to less than a pixel, use its envelope. Keep
// every flute and the same taper on the silhouette of the long shaft.
export function distantColumn(order,r,H) {
  const base=r*.62, corinthian=order==='corinthian', head=r*(corinthian?2.15:order==='ionic'?.85:.7);
  const sh=H-base-head;
  return merge([box(r*2.8,r*.3,r*2.8,0,r*.15,0),
    lathe([[r*1.37,r*.3],[r*1.35,r*.43],[r,base]],16),
    (order==='tuscan' ? lathe([[r,0],[r,sh*.28],[.96*r,sh*.6],[.84*r,sh]],14) : shaft(r,sh,24,5)).translate(0,base,0),
    lathe([[.81*r,H-head],[.95*r,H-head*.66],[1.3*r,H-head*.21]],24),
    ...(corinthian ? Array.from({length:8}, (_,i) => {
      const a=i*Math.PI/4;
      return new THREE.SphereGeometry(1,6,4).scale(.22*r,.31*head,.22*r)
        .translate(Math.sin(a)*r,H-.54*head,Math.cos(a)*r);
    }) : []),
    box(r*2.69,head*.23,r*2.69,0,H-head*.115,0)]);
}

/** A complete column, base at y = 0, total height H, shaft radius r. order: 'corinthian' | 'ionic' | 'tuscan'. */
export function column(order, r, H) {
  const parts = [], bh = r * 0.62, ch = order === 'corinthian' ? r * 2.15 : order === 'ionic' ? r * 0.85 : r * 0.7;
  parts.push(box(r * 2.8, r * 0.3, r * 2.8, 0, r * 0.15, 0)); // plinth
  parts.push(lathe([[r * 1.38, r * 0.3], ...arc(r * 1.36, r * 0.3, r * 1.3, r * 0.44, -0.45, 6), [r * 1.2, r * 0.44], ...arc(r * 1.2, r * 0.45, r * 1.12, r * 0.53, 0.25, 4), [r * 1.16, r * 0.53], ...arc(r * 1.16, r * 0.53, r * 1.05, bh, -0.45, 5), [r * 1.0, bh]]));
  const sh = H - bh - ch, rt = r * 0.84;
  parts.push(order === 'tuscan' ? lathe([[r, 0], [r, sh * 0.28], [r * 0.96, sh * 0.6], [rt, sh]]).translate(0, bh, 0) : shaft(r, sh).translate(0, bh, 0));
  const y = bh + sh;
  parts.push(lathe([[rt, -r * 0.05], ...arc(rt * 1.0, -r * 0.05, rt * 1.0, r * 0.07, -0.5, 5)], 36).translate(0, y, 0)); // astragal
  if (order === 'corinthian') {
    const h = ch * 0.86;
    parts.push(lathe([[rt * 0.9, 0], [rt * 0.92, h * 0.5], [rt * 1.02, h * 0.8], [rt * 1.22, h * 0.97], [rt * 1.22, h]], 32).translate(0, y, 0));
    for (let row = 0; row < 2; row++) for (let i = 0; i < 8; i++) {
      const g = acanthus(rt * 0.80, h * (row ? 0.72 : 0.42), row ? 0.30 : 0.42); g.translate(0, 0, rt * 0.90); g.rotateY(((i + row * 0.5) / 8) * Math.PI * 2); g.translate(0, y + 0.02, 0); parts.push(g);
    }
    for (let i = 0; i < 4; i++) { // corner volutes springing under the abacus, small helices between
      const a = (i + 0.5) * Math.PI / 2;
      for (const s of [-1, 1]) { const v = volute(rt * 0.27, 0.1); if (s < 0) mirror(v, 1, 1, -1); v.rotateY(-a + 0.0); v.translate(Math.cos(a) * rt * 1.42 - Math.sin(a) * s * 0.05, y + h * 0.84, Math.sin(a) * rt * 1.42 + Math.cos(a) * s * 0.05); parts.push(v); }
      const b = i * Math.PI / 2, f = lathe([[0, 0], [rt * 0.18, 0.02], [rt * 0.2, 0.08], [0, 0.12]], 10); f.rotateZ(-Math.PI / 2); f.rotateY(-b); f.translate(Math.cos(b) * rt * 1.2, y + ch * 0.93, Math.sin(b) * rt * 1.2); parts.push(f);
    }
    parts.push(abacus(rt * 1.62, ch - h, 0.16).translate(0, y + h, 0));
  } else if (order === 'ionic') {
    parts.push(lathe([[rt, 0], [rt * 1.1, r * 0.12], ...arc(rt * 1.05, r * 0.14, rt * 1.22, r * 0.36, -0.3, 5), [rt * 1.1, r * 0.4]], 32).translate(0, y, 0));
    parts.push(box(rt * 2.5, r * 0.2, rt * 2.0, 0, y + r * 0.46, 0));
    for (const sx of [-1, 1]) {
      parts.push(new THREE.CylinderGeometry(rt * 0.36, rt * 0.36, rt * 1.9, 18).rotateX(Math.PI / 2).translate(sx * rt * 1.22, y + r * 0.26, 0));
      for (const sz of [-1, 1]) { const v = volute(rt * 0.44, 0.02); v.rotateZ(Math.PI / 2); if (sx < 0) mirror(v, -1, 1, 1); v.translate(sx * rt * 1.22, y + r * 0.26, sz * rt * 0.97); parts.push(v); }
    }
    parts.push(box(rt * 2.6, r * 0.2, rt * 2.6, 0, y + ch - r * 0.1, 0));
  } else {
    parts.push(lathe([[rt, 0], [rt, r * 0.22], [rt * 1.05, r * 0.24], ...arc(rt * 1.05, r * 0.26, rt * 1.3, r * 0.44, -0.3, 5), [rt * 1.3, r * 0.46]], 32).translate(0, y, 0));
    parts.push(box(rt * 2.75, r * 0.26, rt * 2.75, 0, y + ch - r * 0.13, 0));
  }
  return merge(parts);
}
function abacus(half, h, dish) { // concave-sided slab with clipped corners
  const s = new THREE.Shape(), c = half * 0.80, k = half * 0.12;
  s.moveTo(-c, -c - k);
  s.quadraticCurveTo(0, -c + dish * half * 1.6, c, -c - k); s.lineTo(c + k, -c);
  s.quadraticCurveTo(c - dish * half * 1.6, 0, c + k, c); s.lineTo(c, c + k);
  s.quadraticCurveTo(0, c - dish * half * 1.6, -c, c + k); s.lineTo(-c - k, c);
  s.quadraticCurveTo(-c + dish * half * 1.6, 0, -c - k, -c); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 8 }).rotateX(-Math.PI / 2);
}

/** Classical balustrade along a path: plinth, turned balusters, rail, and a pier at every vertex. */
export function balustrade(path, y, h = 1.0, closed = false, spacing = 0.34) {
  const parts = [], n = path.length, r = 0.085;
  const prof = [[r * 0.9, 0], [r * 0.9, 0.05], [r * 0.55, 0.08], [r * 0.6, 0.12], [r * 1.05, 0.26], [r * 0.95, 0.34], [r * 0.5, 0.56], [r * 0.45, 0.62], [r * 0.85, 0.66], [r * 0.85, 0.70]].map(([a, b]) => [a, (b / 0.7) * (h - 0.34)]);
  for (let s = 0; s < (closed ? n : n - 1); s++) {
    const [ax, az] = path[s], [bx, bz] = path[(s + 1) % n], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, ry = Math.atan2(-dz, dx);
    const at = (g, u, yy) => parts.push(g.rotateY(ry).translate(ax + dx * u, yy, az + dz * u));
    at(new THREE.BoxGeometry(L, 0.18, 0.34), L / 2, y + 0.09); at(new THREE.BoxGeometry(L, 0.16, 0.36), L / 2, y + h - 0.08);
    const pier = 0.46, c = Math.max(1, Math.floor((L - pier) / spacing)), st = (L - pier) / c;
    for (let i = 0; i < c; i++) at(lathe(prof, 8), pier / 2 + (i + 0.5) * st, y + 0.18);
  }
  for (const [x, z] of path) parts.push(box(0.46, h + 0.02, 0.46, x, y + (h + 0.02) / 2, z), box(0.56, 0.12, 0.56, x, y + h + 0.06, z));
  return merge(parts);
}

/**
 * Temple front in local space: +z outward, x along the wall, y = 0 at the porch floor.
 * Returns { stone, roof, col } geometries with one shared column; n columns of height colH and radius colR at z = depth - colR*1.5.
 */
export function templeFront({ n, spacing, colH, colR, depth, order = 'corinthian', pitch = 0.40, entH = 1.35 }) {
  const parts = [], W = (n - 1) * spacing, zc = depth - colR * 1.5, hw = W / 2 + colR * 1.02, f = zc + colR * 0.95;
  const col = column(order, colR, colH);
  for (const s of [-1, 1]) parts.push(box(colR * 1.7, colH, 0.34, (s * W) / 2, colH / 2, 0.17), box(colR * 2.0, colR * 1.1, 0.42, (s * W) / 2, colH - colR * 0.55, 0.21), box(colR * 2.1, colR * 0.5, 0.42, (s * W) / 2, colR * 0.25, 0.21)); // antae
  const y0 = colH, y1 = colH + entH, path = [[-hw, 0], [-hw, f], [hw, f], [hw, 0]].reverse();
  parts.push(moulding(architraveProfile(y0, entH), path), moulding(corniceProfile(y1), path), dentils(path, y1 + 0.15));
  // soffit of the entablature and a coffered porch ceiling
  parts.push(box(W + colR * 2, 0.1, colR * 1.9, 0, y0 + 0.05, zc), box(hw * 2 - 0.1, 0.12, f - 0.1, 0, y0 + entH * 0.45, f / 2));
  for (let i = 0; i < n; i++) parts.push(box(0.36, 0.22, f, -W / 2 + i * spacing, y0 + entH * 0.45 - 0.14, f / 2));
  const cap = pediment(hw, f, y1+.94, pitch);
  parts.push(cap.stone);
  return {stone: merge(parts), col, roof: cap.roof, hw, f, top: cap.top, frieze: y0 + entH*.72, entH};
}

export function pediment(hw, f, top, pitch) {
  const parts = [];
  const eave = hw + 0.82, rise = eave * pitch, len = Math.hypot(eave, rise), a = Math.atan2(rise, eave);
  const tri = new THREE.Shape(); const sh = (eave - hw) * pitch + 0.12; tri.moveTo(-hw, 0); tri.lineTo(hw, 0); tri.lineTo(hw, sh); tri.lineTo(0, rise + 0.12); tri.lineTo(-hw, sh); tri.closePath(); // runs up behind the raking cornice
  parts.push(new THREE.ExtrudeGeometry(tri, { depth: f - 0.02, bevelEnabled: false }).translate(0, top - 0.02, 0));
  for (const s of [-1, 1]) { // raking cornice, plumb-cut at the apex
    const prof = [[0, 0], [0.10, 0.0], [0.10, 0.16], [0.18, 0.16], [0.26, 0.24], [0.58, 0.26], [0.60, 0.24], [0.62, 0.42], ...arc(0.64, 0.43, 0.79, 0.62, 0.22, 4), [0.82, 0.66], [0, 0.70]], pos = [];
    const P = (t, [o, v]) => { const x = s * eave * (1 - t), y = top - 0.06 + rise * t + v / Math.cos(a); return [x, y, f + o]; };
    for (let k = 0; k < prof.length - 1; k++) { const A = P(0, prof[k]), B = P(1, prof[k]), Cc = P(1, prof[k + 1]), D = P(0, prof[k + 1]); if (s < 0) pos.push(...A, ...B, ...Cc, ...A, ...Cc, ...D); else pos.push(...A, ...Cc, ...B, ...A, ...D, ...Cc); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); parts.push(g);
    const c = Math.round(len / 0.24); // dentils climb the rake
    for (let i = 1; i < c; i++) { const t = i / c, x = s * eave * (1 - t); if (Math.abs(x) > hw - 0.2) continue; parts.push(new THREE.BoxGeometry(0.12, 0.13, 0.1).rotateZ(-s * a).translate(x, top + rise * t + 0.045, f + 0.14)); }
  }
  const rp = [], y = (x) => top - 0.06 + (eave - Math.abs(x)) * pitch + 0.72 / Math.cos(a);
  for (const s of [-1, 1]) { const A = [s * eave, y(eave), 0], B = [s * eave, y(eave), f + 0.8], Cc = [0, y(0), f + 0.8], D = [0, y(0), 0]; if (s > 0) rp.push(...A, ...Cc, ...B, ...A, ...D, ...Cc); else rp.push(...A, ...B, ...Cc, ...A, ...Cc, ...D); }
  const roof = new THREE.BufferGeometry(); roof.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); roof.computeVertexNormals();
  return { stone: merge(parts), roof, top: y(0) };
}

/** Weathered copper: verdigris with rain streaks, batten seams and lapped sheets. uv = (seam number, metres up the slope). */
export function copperMaterial(seams = true) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72, metalness: 0.0, side: THREE.DoubleSide });
  m.defines = { USE_UV: '' };
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE} float cS = 0., cA = 0.;`)
      .replace('#include <map_fragment>', `{
        vec2 q = vUv; float w = fwidth(q.x), v = fwidth(q.y); float f = fract(q.x), id = floor(q.x);
        float e = min(f, 1. - f); cS = ${seams ? '1.' : '0.'} * (1. - smoothstep(.035, .035 + w * 1.4, e)) * clamp(.05 / w, 0., 1.); cA = f < .5 ? -1. : 1.;
        float lap = mod(q.y + h21(vec2(id, 3.)) * 1.4, 1.4); float lp = (1. - smoothstep(.0, .02 + v, lap)) * clamp(.03 / v, 0., 1.) * ${seams ? '1.' : '0.'};
        float st = vnoise(vec2(q.x * 3.1, q.y * .22)) * .6 + vnoise(vec2(q.x * 11., q.y * .5)) * .4, bl = fbm2(vec2(q.x * .9, q.y * .6));
        vec3 a = vec3(.068, .25, .245), b = vec3(.165, .38, .335), d = vec3(.034, .13, .12);
        vec3 c = mix(a, b, smoothstep(.3, .7, bl)); c = mix(c, d, smoothstep(.55, .85, st) * .55); c *= .92 + .16 * h21(vec2(id, floor((q.y + h21(vec2(id, 3.)) * 1.4) / 1.4)));
        c *= 1. - .35 * lp; c *= 1. + .12 * cS - .28 * (1. - smoothstep(.05, .11, abs(e - .07))) * clamp(.05 / w, 0., 1.) * ${seams ? '1.' : '0.'}; diffuseColor.rgb = c; }`);
  };
  m.customProgramCacheKey = () => 'copper' + seams;
  return m;
}

/** Surface of revolution whose uv.x counts seams and uv.y runs in metres. */
export function domeShell(pts, seg, seams) {
  const g = lathe(pts, seg), uv = g.attributes.uv, n = pts.length; let L = 0; const acc = [0];
  for (let i = 1; i < n; i++) acc.push((L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])));
  for (let i = 0; i <= seg; i++) for (let j = 0; j < n; j++) uv.setXY(i * n + j, (i / seg) * seams, acc[j]);
  return g;
}
export { lathe };
