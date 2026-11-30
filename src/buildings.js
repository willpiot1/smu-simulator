import * as THREE from 'three';
import roofs from './data/roofs.json';
import { terrainHeight, terrainUnder, TERRAIN_BOUNDS } from './terrain.js';

// ---------------------------------------------------------------------------
// Procedural facade textures. Each texture covers 4 bays x 4 floors.
// ---------------------------------------------------------------------------
export const STYLE = {
  campus: { bay: 3.4, floor: 3.9 }, // SMU Collegiate Georgian: red brick, white 6-over-6 sash windows, stone lintels
  stone: { bay: 3.6, floor: 4.4 }, // limestone (Bush Center, Meadows Museum)
  house: { bay: 4.2, floor: 3.3 }, // University Park houses (tinted by vertex colour)
  other: { bay: 3.2, floor: 3.6 }, // commercial / modern
};
const TEX = 1024;

function rnd(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}

/** Paint a facade: returns { color, height (for normals), rough, lit } canvases. */
function paintFacade(style) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = TEX; return c; };
  const color = mk(), height = mk(), rough = mk(), lit = mk();
  const g = color.getContext('2d'), h = height.getContext('2d'), r = rough.getContext('2d'), l = lit.getContext('2d');
  const R = rnd(style.length * 131 + 7);
  const { bay, floor } = STYLE[style];
  const pxm = TEX / (bay * 4), pym = TEX / (floor * 4); // px per metre
  l.fillStyle = '#000'; l.fillRect(0, 0, TEX, TEX);
  r.fillStyle = '#e0e0e0'; r.fillRect(0, 0, TEX, TEX);
  h.fillStyle = '#808080'; h.fillRect(0, 0, TEX, TEX);

  // ---- wall surface ----
  if (style === 'campus' || style === 'house') {
    const course = 0.075 * pym, blen = 0.225 * pxm;
    g.fillStyle = style === 'campus' ? '#a77f6c' : '#d8d2c8'; // mortar (close to brick tone to avoid moire)
    g.fillRect(0, 0, TEX, TEX);
    h.fillStyle = '#5a5a5a'; h.fillRect(0, 0, TEX, TEX);
    let row = 0;
    for (let y = 0; y < TEX; y += course, row++) {
      const off = row % 2 ? blen / 2 : 0;
      for (let x = -off; x < TEX; x += blen) {
        let c;
        if (style === 'campus') {
          const v = R();
          const base = [156 + (R() - 0.5) * 22, 78 + (R() - 0.5) * 14, 58 + (R() - 0.5) * 12];
          if (v < 0.08) base.forEach((_, i) => (base[i] *= 0.86)); // darker headers
          c = `rgb(${base.map((q) => q | 0).join(',')})`;
        } else {
          const t = 225 + (R() - 0.5) * 22; c = `rgb(${t | 0},${t | 0},${t | 0})`;
        }
        g.fillStyle = c;
        g.fillRect(x + 1, y + 1, blen - 2, course - 1.4);
        h.fillStyle = '#a8a8a8';
        h.fillRect(x + 1, y + 1, blen - 2, course - 1.4);
      }
    }
  } else if (style === 'stone') {
    g.fillStyle = '#d9cdb2'; g.fillRect(0, 0, TEX, TEX);
    const bh = 0.6 * pym, bl = 1.4 * pxm;
    let row = 0;
    for (let y = 0; y < TEX; y += bh, row++) for (let x = row % 2 ? -bl / 2 : 0; x < TEX; x += bl) {
      const t = (R() - 0.5) * 14;
      g.fillStyle = `rgb(${(219 + t) | 0},${(206 + t) | 0},${(178 + t) | 0})`;
      g.fillRect(x + 1, y + 1, bl - 2, bh - 2);
      h.fillStyle = '#a0a0a0'; h.fillRect(x + 1.5, y + 1.5, bl - 3, bh - 3);
    }
  } else {
    g.fillStyle = '#e4e2de'; g.fillRect(0, 0, TEX, TEX);
    for (let y = 0; y < TEX; y += pym * floor) { g.fillStyle = '#cfccc6'; g.fillRect(0, y, TEX, 3); }
  }

  // ---- windows ----
  for (let fy = 0; fy < 4; fy++) for (let bx = 0; bx < 4; bx++) {
    const x0 = bx * bay * pxm, y0 = (3 - fy) * floor * pym; // canvas y grows downward; floor 0 at bottom
    let ww, wh, sill;
    if (style === 'campus') { ww = 1.15; wh = 2.15; sill = 0.95; }
    else if (style === 'stone') { ww = 1.5; wh = 3.0; sill = 0.8; }
    else if (style === 'house') { if ((bx + fy) % 3 === 2) continue; ww = 1.0; wh = 1.5; sill = 0.95; }
    else { ww = bay * 0.92; wh = 1.7; sill = 0.95; }
    const wx = x0 + ((bay - ww) / 2) * pxm, wy = y0 + (floor - sill - wh) * pym, W = ww * pxm, H = wh * pym;
    const trim = style === 'other' ? '#9aa0a6' : '#f4f1ea';
    // trim + lintel + sill
    g.fillStyle = trim; g.fillRect(wx - 5, wy - 5, W + 10, H + 10);
    h.fillStyle = '#c8c8c8'; h.fillRect(wx - 5, wy - 5, W + 10, H + 10);
    if (style === 'campus' || style === 'stone') {
      g.fillStyle = '#e9e2d2'; g.fillRect(wx - 12, wy - 22, W + 24, 16); // stone lintel / keystone band
      g.fillStyle = '#f2efe7'; g.fillRect(wx + W / 2 - 7, wy - 24, 14, 20);
      g.fillStyle = '#e9e2d2'; g.fillRect(wx - 10, wy + H + 4, W + 20, 9); // sill
      h.fillStyle = '#d8d8d8'; h.fillRect(wx - 12, wy - 22, W + 24, 16); h.fillRect(wx - 10, wy + H + 4, W + 20, 9);
    }
    if (style === 'house') { g.fillStyle = R() < 0.5 ? '#2e3b33' : '#2d3442'; g.fillRect(wx - 5 - W * 0.42, wy - 5, W * 0.38, H + 10); g.fillRect(wx + W + 9, wy - 5, W * 0.38, H + 10); }
    // glass
    const grd = g.createLinearGradient(0, wy, 0, wy + H);
    grd.addColorStop(0, '#7f93a8'); grd.addColorStop(0.45, '#3d4c5e'); grd.addColorStop(1, '#232c38');
    g.fillStyle = grd; g.fillRect(wx, wy, W, H);
    h.fillStyle = '#3c3c3c'; h.fillRect(wx, wy, W, H);
    r.fillStyle = '#303030'; r.fillRect(wx, wy, W, H); // glass is glossy
    // muntins (6-over-6 sash for Georgian; mullions for modern)
    g.fillStyle = trim;
    if (style === 'other') { for (let k = 1; k < 4; k++) g.fillRect(wx + (W * k) / 4 - 2, wy, 4, H); }
    else {
      g.fillRect(wx, wy + H / 2 - 3, W, 6);
      for (let k = 1; k < 3; k++) g.fillRect(wx + (W * k) / 3 - 1.5, wy, 3, H);
      for (const fy2 of [0.25, 0.75]) g.fillRect(wx, wy + H * fy2 - 1.5, W, 3);
    }
    // lit-at-night version
    if (R() < 0.42) { l.fillStyle = R() < 0.5 ? '#ffcf7a' : '#ffe3a8'; l.fillRect(wx, wy, W, H); }
  }
  return { color, height, rough, lit };
}

function heightToNormal(canvas, strength = 2.2) {
  const W = canvas.width, H = canvas.height;
  const src = canvas.getContext('2d').getImageData(0, 0, W, H).data;
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(W, H);
  const at = (x, y) => src[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const len = Math.hypot(dx, dy, 1);
    const i = (y * W + x) * 4;
    img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
    img.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
    img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function tex(canvas, srgb) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function facadeMaterial(style) {
  const p = paintFacade(style);
  return new THREE.MeshStandardMaterial({
    vertexColors: true, map: tex(p.color, true), normalMap: tex(heightToNormal(p.height), false), normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: tex(p.rough, false), roughness: 1, metalness: 0,
    emissiveMap: tex(p.lit, true), emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0,
  });
}

// ---------------------------------------------------------------------------
// Geometry builder
// ---------------------------------------------------------------------------
const C = (hex) => new THREE.Color(hex);
function polyArea(pts) { let a = 0; for (let i = 0; i < pts.length; i++) { const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length]; a += x1 * z2 - x2 * z1; } return a / 2; }

/** Membrane (white) roofs, huge footprints and garages get flat roofs; everything else gets a hip roof. */
export function isFlatRoof(b, pts) {
  if (b.flat || b.k === 'parking') return true; // bright membrane roof in the aerial photo, or a garage
  if (b.lf != null) return b.lf === 1; // measured by lidar (tools/build_lidar.py)
  return Math.abs(polyArea(pts)) > 9000;
}

export class Buf {
  constructor(uv) { this.pos = []; this.col = []; this.uv = uv ? [] : null; }
  tri(a, b, c, col, uvs) { this.pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) this.col.push(col.r, col.g, col.b); if (this.uv) this.uv.push(...(uvs || [0, 0, 0, 0, 0, 0])); }
  quad(a, b, c, d, col, uvs) { // a-b-c-d counter-clockwise seen from the front
    this.tri(a, b, c, col, uvs && [uvs[0], uvs[1], uvs[2], uvs[3], uvs[4], uvs[5]]);
    this.tri(a, c, d, col, uvs && [uvs[0], uvs[1], uvs[4], uvs[5], uvs[6], uvs[7]]);
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

/** Triangulate a horizontal polygon at height y into buf (facing up). */
function cap(buf, pts, y, col) {
  const v2 = pts.map(([x, z]) => new THREE.Vector2(x, z));
  let tris = [];
  try { tris = THREE.ShapeUtils.triangulateShape(v2, []); } catch { return; }
  for (const t of tris) {
    const [a, b, c] = t.map((i) => v2[i]);
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const o = cross > 0 ? [a, c, b] : [a, b, c];
    buf.tri([o[0].x, y, o[0].y], [o[1].x, y, o[1].y], [o[2].x, y, o[2].y], col);
  }
}

/** Centred, rounded, de-duplicated, counter-clockwise closed ring for the skeleton (or null). */
export function cleanRing(pts) {
  if (pts.length > 80) return null;
  let ox = 0, oy = 0;
  for (const [x, z] of pts) { ox += x; oy -= z; }
  ox /= pts.length; oy /= pts.length;
  let ring = pts.map(([x, z]) => [Math.round((x - ox) * 100) / 100, Math.round((-z - oy) * 100) / 100]);
  // drop near-duplicates and nearly collinear points
  for (let pass = 0; pass < 3; pass++) {
    const out = [];
    for (let i = 0; i < ring.length; i++) {
      const p = ring[(i - 1 + ring.length) % ring.length], c = ring[i], n = ring[(i + 1) % ring.length];
      const ax = c[0] - p[0], ay = c[1] - p[1], bx = n[0] - c[0], by = n[1] - c[1];
      const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
      if (la < 0.3) continue;
      if (Math.abs(ax * by - ay * bx) / (la * lb) < 0.06 && ax * bx + ay * by > 0) continue;
      out.push(c);
    }
    ring = out;
  }
  if (ring.length < 3) return null;
  if (polyArea(ring) < 0) ring.reverse();
  ring.push(ring[0]);
  return { pts: ring, ox, oy };
}

/** Hip roof from the straight skeleton. Returns false if the skeleton failed. */
function skeletonRoof(buf, baked, h, pitch, maxRise, col, dormers) {
  // baked by tools/bake_roofs.mjs: vertices [x, y(north), t] and one polygon per footprint edge
  if (!baked) return false;
  const sk = { vertices: [], polygons: baked.f };
  for (let i = 0; i < baked.v.length; i += 3) sk.vertices.push([baked.v[i], baked.v[i + 1], baked.v[i + 2]]);
  const tcap = maxRise / pitch;
  const V = sk.vertices.map(([x, y, t]) => [x, h + Math.min(t, tcap) * pitch, -y]);
  for (const poly of sk.polygons) {
    const v2 = poly.map((i) => new THREE.Vector2(sk.vertices[i][0], sk.vertices[i][1]));
    let tris = [];
    try { tris = THREE.ShapeUtils.triangulateShape(v2, []); } catch { continue; }
    for (const t of tris) buf.tri(V[poly[t[0]]], V[poly[t[2]]], V[poly[t[1]]], col);
    // dormers along long eaves
    if (dormers) {
      const eave = poly.filter((i) => sk.vertices[i][2] < 1e-6);
      if (eave.length !== 2) continue;
      const [a, b] = eave.map((i) => sk.vertices[i]);
      const ax = a[0], az = -a[1], bx = b[0], bz = -b[1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 11) continue;
      // inward direction = toward the face's highest vertex
      const top = poly.reduce((m, i) => (sk.vertices[i][2] > sk.vertices[m][2] ? i : m), poly[0]);
      const tx = sk.vertices[top][0], tz = -sk.vertices[top][1];
      const dx = (bx - ax) / L, dz = (bz - az) / L;
      let nx = -dz, nz = dx; // perpendicular
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      if ((tx - mx) * nx + (tz - mz) * nz < 0) { nx = -nx; nz = -nz; }
      const depthMax = Math.min(...poly.map((i) => sk.vertices[i][2]).filter((t) => t > 0.5), 99);
      if (depthMax < 3.2) continue;
      const n = Math.floor((L - 4) / 4.4);
      for (let k = 0; k < n; k++) {
        const s = 2 + (L - 4) * ((k + 0.5) / n);
        const cx = ax + dx * s + nx * 1.5, cz = az + dz * s + nz * 1.5;
        dormer(buf, cx, cz, h + 1.5 * pitch, dx, dz, -nx, -nz, col);
      }
    }
  }
  return true;
}

const WHITE = C('#f2efe6'), GLASS = C('#2c3644');
function dormer(buf, cx, cz, y0, dx, dz, ox, oz, slate) {
  // front face at (cx, cz) facing outward (ox, oz); width 1.5, wall 1.5 tall, depth 1.9
  const w = 0.75, H = 1.5, D = 1.9, peak = 0.75;
  const P = (u, y, d) => [cx + dx * u - ox * d, y0 + y, cz + dz * u - oz * d];
  buf.quad(P(-w, 0, 0), P(w, 0, 0), P(w, H, 0), P(-w, H, 0), WHITE);
  buf.tri(P(-w, H, 0), P(w, H, 0), P(0, H + peak, 0), WHITE);
  const gw = 0.42, gb = 0.2, gt = H - 0.18;
  const f = -0.02;
  buf.quad(P(-gw, gb, f), P(gw, gb, f), P(gw, gt, f), P(-gw, gt, f), GLASS);
  for (const s of [-1, 1]) buf.quad(P(s * w, 0, 0), P(s * w, 0, D), P(s * w, H, D), P(s * w, H, 0), WHITE);
  buf.quad(P(-w - 0.12, H - 0.05, -0.15), P(0, H + peak, -0.15), P(0, H + peak, D), P(-w - 0.12, H - 0.05, D), slate);
  buf.quad(P(0, H + peak, -0.15), P(w + 0.12, H - 0.05, -0.15), P(w + 0.12, H - 0.05, D), P(0, H + peak, D), slate);
}

/**
 * Build every building mesh into 300 m tiles. Uses b.rc (roof colour sampled from the aerial photo)
 * and b.flat (bright membrane roof) from tools/build_imagery.py.
 */
export function buildBuildingMeshes(world, root, { displayName, STONE }) {
  const R = rnd(1915);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const mats = { campus: facadeMaterial('campus'), stone: facadeMaterial('stone'), house: facadeMaterial('house'), other: facadeMaterial('other') };
  world.wallMats.push(...Object.values(mats));
  const roofMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02, side: THREE.DoubleSide });
  const houseWalls = ['#f1e8da', '#c98c74', '#ece4d6', '#b07a62', '#e3ddd2', '#d2b8a0', '#f4efe6', '#c9a98d', '#a5695a'];
  const otherWalls = ['#dedad2', '#c9c4ba', '#e6e0d6', '#bfc4c8', '#d4c2a8'];
  const tiles = new Map();
  const tileFor = (x, z) => {
    const k = Math.floor(x / 300) + ',' + Math.floor(z / 300);
    let t = tiles.get(k);
    if (!t) tiles.set(k, (t = { walls: { campus: new Buf(true), stone: new Buf(true), house: new Buf(true), other: new Buf(true) }, roof: new Buf(false) }));
    return t;
  };
  const stats = { skeleton: 0, flat: 0, fail: 0 };
  world.bInfo = [];

  world.data.buildings.forEach((b, bi) => {
    if (b.k === 'stadium') return;
    let pts = [];
    for (let i = 0; i < b.p.length; i += 2) pts.push([b.p[i], b.p[i + 1]]);
    if (polyArea(pts) > 0) pts = pts.reverse(); // clockwise in x/z => outward-facing walls
    const area = Math.abs(polyArea(pts));
    let cx = 0, cz = 0; for (const [x, z] of pts) { cx += x; cz += z; } cx /= pts.length; cz /= pts.length;
    const T = tileFor(cx, cz);
    const name = b.n ? displayName(b.n) : '';
    // seat the building on the slope: floor level just above the uphill side, plinth down to the lowest ground
    const ground = terrainUnder(pts);
    const roofC = b.rc ? C(b.rc) : C('#7d8285');
    if (b.k === 'roof') { cap(T.roof, pts, ground.mean + b.h, C('#dedbd4')); return; }

    const campus = b.k === 'campus' || (b.n && world.inCampus(cx, cz) && b.k !== 'house') || (world.inCampus(cx, cz) && b.k === 'other' && area > 600);
    const style = STONE[b.n] ? 'stone' : campus ? 'campus' : b.k === 'house' ? 'house' : 'other';
    const { bay, floor } = STYLE[style];
    let tint;
    if (style === 'campus') { const v = 0.92 + R() * 0.12; tint = new THREE.Color(v, v * (0.97 + R() * 0.05), v * (0.97 + R() * 0.05)); }
    else if (style === 'stone') tint = C('#ffffff');
    else if (style === 'house') tint = C(pick(houseWalls));
    else tint = C(pick(otherWalls));

    const georgian = style === 'campus' || style === 'stone';
    const raise = georgian ? 0.85 : style === 'house' ? 0.5 : 0.12; // Georgian halls sit up on a raised basement
    const F = ground.max + raise; // first-floor level
    // eave line (absolute): measured by lidar where available, otherwise estimated from floors/type
    const flatRoof = isFlatRoof(b, pts);
    const lidar = b.lt != null;
    const h = Math.max(F + 2.6, lidar ? (flatRoof ? b.lt : b.le) : ground.max + b.h);
    const bottom = ground.min - 0.5;
    const base = F; // limestone plinth below the first floor
    const corniceH = georgian ? 0.9 : 0;
    const wallTop = h - corniceH;
    const plinthC = georgian ? C('#d9d0bd') : tint.clone().multiplyScalar(0.78);
    const W = T.walls[style];
    let u = 0;
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.05) continue;
      const su = bay * 4, sv = floor * 4;
      const ua = u / su, ub = (u + L) / su, va = 0, vb = (wallTop - F) / sv; // floors counted from the first floor
      W.quad([ax, base, az], [bx, base, bz], [bx, wallTop, bz], [ax, wallTop, az], tint, [ua, va, ub, va, ub, vb, ua, vb]);
      T.roof.quad([ax, bottom, az], [bx, bottom, bz], [bx, base, bz], [ax, base, az], plinthC);
      if (georgian) { // water-table moulding at the top of the plinth
        const mx = (-(bz - az) / L) * 0.12, mz = ((bx - ax) / L) * 0.12;
        T.roof.quad([ax + mx, base - 0.25, az + mz], [bx + mx, base - 0.25, bz + mz], [bx + mx, base, bz + mz], [ax + mx, base, az + mz], C('#e6dfcf'));
        T.roof.quad([ax + mx, base, az + mz], [bx + mx, base, bz + mz], [bx, base, bz], [ax, base, az], C('#e6dfcf'));
      }
      if (corniceH) {
        // frieze + projecting corona (white wood/stone cornice)
        const nx = (-(bz - az) / L) * 0.38, nz = ((bx - ax) / L) * 0.38;
        T.roof.quad([ax, wallTop, az], [bx, wallTop, bz], [bx, h - 0.3, bz], [ax, h - 0.3, az], WHITE);
        T.roof.quad([ax, h - 0.3, az], [bx, h - 0.3, bz], [bx + nx, h - 0.3, bz + nz], [ax + nx, h - 0.3, az + nz], C('#dcd8ce'));
        T.roof.quad([ax + nx, h - 0.3, az + nz], [bx + nx, h - 0.3, bz + nz], [bx + nx, h, bz + nz], [ax + nx, h, az + nz], WHITE);
        T.roof.quad([ax + nx, h, az + nz], [bx + nx, h, bz + nz], [bx, h, bz], [ax, h, az], WHITE);
      }
      u += L;
    }

    // roof
    let done = false;
    if (!flatRoof) {
      let pitch = style === 'house' ? 0.62 : 0.5;
      let maxRise = style === 'house' ? Math.min(5, 1.6 + Math.sqrt(area) * 0.18) : 6.5;
      if (lidar && b.lp) { // measured slope and ridge height
        pitch = Math.min(1.3, Math.max(0.2, b.lp));
        maxRise = Math.min(georgian ? 8 : 12, Math.max(0.8, b.lt - h));
      }
      if (b.n === 'Dallas Hall') { pitch = 0.32; maxRise = 3; } // the dome (modelled separately) skews its lidar ridge
      const slate = roofC.clone();
      // aerial photo roof colours are hazy: deepen them a touch
      slate.multiplyScalar(0.9);
      done = skeletonRoof(T.roof, roofs[bi], h, pitch, maxRise, slate, georgian && h >= 9);
      if (done) stats.skeleton++; else stats.fail++;
    }
    if (!done) {
      cap(T.roof, pts, h, roofC);
      stats.flat++;
      if (area > 250 && style !== 'house') {
        const coping = georgian ? WHITE : tint.clone().multiplyScalar(0.9);
        for (let i = 0; i < pts.length; i++) {
          const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
          T.roof.quad([ax, h, az], [bx, h, bz], [bx, h + 0.8, bz], [ax, h + 0.8, az], coping);
        }
      }
    }
    const col = world.addPolyCollider(pts, h + 3, name);
    col.binfo = { pts, F, top: h, gmin: ground.min, style, area, name, main: !!b.n };
    world.bInfo.push(col.binfo);
    if (name) world.named.push({ name, pts, minx: col.minx, maxx: col.maxx, minz: col.minz, maxz: col.maxz, h, floor: F, cx, cz });
  });
  for (const t of tiles.values()) {
    for (const [style, buf] of Object.entries(t.walls)) if (buf.pos.length) root.add(buf.mesh(mats[style]));
    if (t.roof.pos.length) root.add(t.roof.mesh(roofMat));
  }
  return stats;
}

// ---------------------------------------------------------------------------
// Aerial-photo ground
// ---------------------------------------------------------------------------
const tileUrls = import.meta.glob('./data/imagery/*.webp', { eager: true, query: '?url', import: 'default' });

function detailNoise() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  const R = rnd(99);
  for (let i = 0; i < img.data.length; i += 4) { const v = 200 + R() * 55; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function buildAerialGround(root, manifest, onTile) {
  const noise = detailNoise();
  const loader = new THREE.TextureLoader();
  const patch = (m) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uNoise = { value: noise };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWXZ = (modelMatrix * vec4(transformed,1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWXZ; uniform sampler2D uNoise;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 c = diffuseColor.rgb;
          // lift the baked-in tree shadows so they don't read as mud at street level
          c = pow(c, vec3(0.82));
          float l = dot(c, vec3(0.3, 0.59, 0.11));
          float green = smoothstep(0.005, 0.05, c.g - max(c.r, c.b) * 0.96);
          float fine = texture2D(uNoise, vWXZ * 1.7).r, mid = texture2D(uNoise, vWXZ * 0.31).r, broad = texture2D(uNoise, vWXZ * 0.045).r;
          // lawns: richer, slightly varied turf; everything else: subtle grain
          vec3 turf = mix(vec3(0.13, 0.30, 0.05), vec3(0.24, 0.42, 0.09), broad) * (0.8 + 0.35 * fine) * (0.8 + 0.6 * l);
          c = mix(mix(vec3(l), c, 1.2), turf, green * 0.7);
          c *= mix(0.9 + 0.12 * mid, 1.0, green);
          diffuseColor.rgb = c;`);
    };
  };
  for (const t of manifest.tiles) {
    const url = tileUrls[`./data/imagery/${t.f}`];
    if (!url) continue;
    const map = loader.load(url, () => onTile?.());
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.97, metalness: 0 });
    patch(mat);
    const seg = t.hi ? 128 : 64; // 3 m / 6 m vertex spacing
    const g = new THREE.PlaneGeometry(t.s, t.s, seg, seg);
    g.rotateX(-Math.PI / 2);
    const gp = g.attributes.position, cxT = t.x + t.s / 2, czT = t.z + t.s / 2;
    for (let i = 0; i < gp.count; i++) gp.setY(i, terrainHeight(gp.getX(i) + cxT, gp.getZ(i) + czT));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.position.set(t.x + t.s / 2, 0, t.z + t.s / 2);
    m.receiveShadow = true;
    root.add(m);
  }
  // beyond the imagery
  const fg = new THREE.PlaneGeometry(9000, 9000, 150, 150).rotateX(-Math.PI / 2);
  const fp = fg.attributes.position, B = TERRAIN_BOUNDS;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i), z = fp.getZ(i);
    const inside = x > B.x0 + 30 && x < B.x1 - 30 && z > B.z0 + 30 && z < B.z1 - 30;
    fp.setY(i, terrainHeight(x, z) - (inside ? 2 : 0.25));
  }
  fg.computeVertexNormals();
  const far = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: '#6f7a5c', roughness: 1 }));
  far.receiveShadow = true;
  root.add(far);
}

// ---------------------------------------------------------------------------
// Entrances: doors plus steps from the ground up to the raised first floor.
// Doors come from OSM entrance nodes and from footpaths that end at a wall.
// ---------------------------------------------------------------------------
export function orientedBox(buf, P, t, n, u0, u1, d0, d1, y0, y1, col, sideCol = col) {
  const pt = (u, d, y) => [P[0] + t[0] * u + n[0] * d, y, P[1] + t[1] * u + n[1] * d];
  buf.quad(pt(u0, d0, y1), pt(u1, d0, y1), pt(u1, d1, y1), pt(u0, d1, y1), col); // top
  buf.quad(pt(u0, d1, y0), pt(u1, d1, y0), pt(u1, d1, y1), pt(u0, d1, y1), sideCol); // front
  buf.quad(pt(u0, d0, y0), pt(u0, d1, y0), pt(u0, d1, y1), pt(u0, d0, y1), sideCol);
  buf.quad(pt(u1, d1, y0), pt(u1, d0, y0), pt(u1, d0, y1), pt(u1, d1, y1), sideCol);
}

function closestEdge(info, x, z) {
  const pts = info.pts;
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
    const ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez);
    if (L < 2.2) continue;
    const tt = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (L * L)));
    const px = ax + ex * tt, pz = az + ez * tt, d = Math.hypot(px - x, pz - z);
    if (!best || d < best.d) best = { d, i, ax, az, bx, bz, L, s: tt * L, px, pz };
  }
  return best;
}

/**
 * A flight of steps leaving a wall/podium edge at P (unit vectors t along the edge, n outward),
 * from level F down to the terrain, with an optional landing. Adds geometry to buf and a walkable patch.
 */
export function stairFlight(world, buf, P, t, n, half, F, landing, style) {
  const georgian = style === 'georgian';
  const tread = 0.32;
  const gAt = (x, z) => world.groundHeight(x, z); // terrain plus porticoes / other steps
  let G = gAt(P[0] + n[0] * (landing + 1), P[1] + n[1] * (landing + 1));
  let rise = F - G;
  if (rise < 0.15 || rise > 4.5) return false;
  let k = Math.max(1, Math.round(rise / 0.165));
  const runOut = landing + (k - 1) * tread;
  G = gAt(P[0] + n[0] * (runOut + 0.3), P[1] + n[1] * (runOut + 0.3));
  rise = F - G;
  if (rise < 0.15) return false;
  k = Math.max(1, Math.round(rise / 0.165));
  const r = rise / k, dEnd = landing + (k - 1) * tread;
  const fx = P[0] + n[0] * (dEnd + 0.2), fz = P[1] + n[1] * (dEnd + 0.2);
  if (world.solidAt(fx, G + 0.5, fz)) return false; // would run into another building
  const stone = C(georgian ? '#d8d1c1' : style === 'house' ? '#bbb4a8' : '#c8c4bb');
  const riserC = stone.clone().multiplyScalar(0.86);
  const yb = Math.min(G, terrainHeight(fx, fz)) - 0.4;
  if (landing > 0) orientedBox(buf, P, t, n, -half, half, 0, landing, yb, F, stone, riserC);
  for (let i = 1; i < k; i++) orientedBox(buf, P, t, n, -half, half, landing + (i - 1) * tread, landing + i * tread, yb, F - i * r, stone, riserC);
  if (k === 1 && landing === 0) orientedBox(buf, P, t, n, -half, half, 0, tread, yb, F - r * 0.5, stone, riserC);
  if (georgian && k > 2) { // low stone cheek walls
    for (const side of [-1, 1]) {
      const u0 = side < 0 ? -half - 0.4 : half, u1 = side < 0 ? -half : half + 0.4;
      if (landing > 0) orientedBox(buf, P, t, n, u0, u1, 0, landing, yb, F + 0.45, stone, riserC);
      for (let i = 1; i < k; i++) orientedBox(buf, P, t, n, u0, u1, landing + (i - 1) * tread, landing + i * tread, yb, F + 0.45 - i * r, stone, riserC);
      for (let d = 0.3; d < dEnd; d += 0.8) world.addCircleCollider(P[0] + (t[0] * (u0 + u1)) / 2 + n[0] * d, P[1] + (t[1] * (u0 + u1)) / 2 + n[1] * d, 0.22, F + 0.4);
    }
  }
  const corners = [[-half, 0], [half, 0], [half, dEnd + 0.01], [-half, dEnd + 0.01]].map(([u, d]) => [P[0] + t[0] * u + n[0] * d, P[1] + t[1] * u + n[1] * d]);
  const xs = corners.map((c) => c[0]), zs = corners.map((c) => c[1]);
  const P0 = P[0], P1 = P[1], end = Math.max(dEnd, tread);
  world.addHeightPatch(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), (x, z) => {
    const u = (x - P0) * t[0] + (z - P1) * t[1], d = (x - P0) * n[0] + (z - P1) * n[1];
    if (Math.abs(u) > half || d < -0.5 || d > end) return null;
    if (d <= landing) return F;
    return F - Math.ceil((d - landing) / tread) * r;
  });
  return true;
}

export function buildEntrances(world, root) {
  const buf = new Buf(false);
  const doors = new Buf(false);
  const cands = [];
  for (const p of world.data.pois) if (p.t === 'entrance') cands.push({ x: p.x, z: p.z, main: !!p.m, osm: true });
  for (const r of world.data.roads) {
    if (r.t !== 'foot' || r.s) continue;
    const n = r.p.length;
    cands.push({ x: r.p[0], z: r.p[1] }, { x: r.p[n - 2], z: r.p[n - 1] });
  }
  const per = new Map();
  for (const c of cands) {
    let best = null;
    for (const col of world.nearArea(c.x, c.z, 3)) {
      if (!col.binfo) continue;
      const e = closestEdge(col.binfo, c.x, c.z);
      if (e && e.d < (c.osm ? 3 : 2.2) && (!best || e.d < best.e.d)) best = { info: col.binfo, e };
    }
    if (!best) continue;
    const list = per.get(best.info) || [];
    if (list.some((q) => Math.hypot(q.e.px - best.e.px, q.e.pz - best.e.pz) < 7)) continue;
    const cap = best.info.style === 'house' ? 2 : 5;
    if (list.length >= cap) continue;
    list.push({ ...best, main: c.main });
    per.set(best.info, list);
  }
  // every sizeable campus hall gets at least a main door on the side facing its nearest path
  for (const info of world.bInfo) {
    if (per.has(info) || info.area < 400 || !(info.style === 'campus' || info.style === 'stone')) continue;
    let cx = 0, cz = 0; for (const [x, z] of info.pts) { cx += x; cz += z; } cx /= info.pts.length; cz /= info.pts.length;
    if (!world.graphIds?.length) break;
    const [nx0, nz0] = world.graph.nodes[world.nearestNode(cx, cz)];
    const e = closestEdge(info, nx0, nz0);
    if (!e || e.d > 45) continue;
    per.set(info, [{ info, e: { ...e, s: e.L / 2, px: (e.ax + e.bx) / 2, pz: (e.az + e.bz) / 2 }, main: true }]);
  }
  let steps = 0, doorsN = 0;
  for (const [info, list] of per) {
    const georgian = info.style === 'campus' || info.style === 'stone';
    for (const { e, main } of list) {
      const t = [(e.bx - e.ax) / e.L, (e.bz - e.az) / e.L];
      const n = [-t[1], t[0]]; // outward for the clockwise footprint
      const wide = georgian ? (main || info.area > 2500 ? 5.2 : 3.6) : info.style === 'house' ? 1.6 : 2.6;
      const half = Math.min(wide / 2, e.L / 2 - 0.35);
      if (half < 0.6) continue;
      const sAlong = Math.max(half + 0.3, Math.min(e.L - half - 0.3, e.s));
      const P = [e.ax + t[0] * sAlong, e.az + t[1] * sAlong];
      const F = info.F;
      // door + surround
      const dh = georgian ? 2.9 : 2.2, dw = Math.min(half * 2 - 0.4, georgian ? 1.9 : 1.0);
      const dpt = (u, y, d = 0.05) => [P[0] + t[0] * u + n[0] * d, y, P[1] + t[1] * u + n[1] * d];
      doors.quad(dpt(-dw / 2 - 0.22, F), dpt(dw / 2 + 0.22, F), dpt(dw / 2 + 0.22, F + dh + 0.3), dpt(-dw / 2 - 0.22, F + dh + 0.3), C('#f3efe6'));
      doors.quad(dpt(-dw / 2, F, 0.08), dpt(dw / 2, F, 0.08), dpt(dw / 2, F + dh, 0.08), dpt(-dw / 2, F + dh, 0.08), C(georgian ? '#2f3d33' : '#4a3a2e'));
      if (georgian) { // fanlight + hood
        doors.quad(dpt(-dw / 2, F + dh - 0.55, 0.1), dpt(dw / 2, F + dh - 0.55, 0.1), dpt(dw / 2, F + dh - 0.05, 0.1), dpt(-dw / 2, F + dh - 0.05, 0.1), C('#9fb3c4'));
        orientedBox(doors, P, t, n, -dw / 2 - 0.45, dw / 2 + 0.45, 0, 0.45, F + dh + 0.3, F + dh + 0.55, C('#f3efe6'));
      }
      doorsN++;
      if (stairFlight(world, buf, P, t, n, half, info.F, georgian ? 1.5 : 1.0, georgian ? 'georgian' : info.style)) steps++;
    }
  }
  if (buf.pos.length) root.add(buf.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })));
  if (doors.pos.length) {
    const m = doors.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.castShadow = false;
    root.add(m);
  }
  return { doors: doorsN, stairs: steps };
}

/** OSM `highway=steps`: real flights of stairs that follow the slope. */
export function buildStepWays(world, root) {
  const buf = new Buf(false);
  const stone = C('#cfc8b8'), riser = C('#b3ac9d');
  for (const r of world.data.roads) {
    if (!r.s) continue;
    for (let i = 2; i < r.p.length; i += 2) {
      const ax = r.p[i - 2], az = r.p[i - 1], bx = r.p[i], bz = r.p[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.5) continue;
      let ha = terrainHeight(ax, az), hb = terrainHeight(bx, bz);
      // build from the high end down so each riser faces downhill
      let P = [ax, az], dir = [(bx - ax) / L, (bz - az) / L];
      if (hb > ha) { P = [bx, bz]; dir = [-dir[0], -dir[1]]; [ha, hb] = [hb, ha]; }
      const rise = ha - hb; // ha is now the top
      const half = Math.max(0.9, r.w / 2);
      const n = [dir[1], -dir[0]];
      if (rise < 0.15) continue;
      const k = Math.max(2, Math.round(rise / 0.16)), run = L / k, rr = rise / k;
      const yb = hb - 0.5;
      for (let s = 0; s < k; s++) orientedBox(buf, P, n, dir, -half, half, s * run, (s + 1) * run, yb, ha - s * rr, stone, riser);
    }
  }
  if (buf.pos.length) root.add(buf.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })));
}
