import * as THREE from 'three';
import { buildBuildingMeshes, buildAerialGround, buildEntrances, buildStepWays } from './buildings.js';
import { terrainHeight, terrainUnder, flattenTerrain } from './terrain.js';
import { flattenWashburne } from './washburne.js';
import imagery from './data/imagery.json';

// ---------- small geometry helpers ----------
export function toPts(flat) {
  const out = [];
  for (let i = 0; i < flat.length; i += 2) out.push([flat[i], flat[i + 1]]);
  return out;
}
export function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function closestOnSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1e-9;
  let t = ((px - ax) * dx + (pz - az) * dz) / l2;
  t = Math.max(0, Math.min(1, t));
  return [ax + dx * t, az + dz * t];
}
function polyArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length];
    a += x1 * z2 - x2 * z1;
  }
  return a / 2;
}
function centroid(pts) {
  let x = 0, z = 0;
  for (const p of pts) { x += p[0]; z += p[1]; }
  return [x / pts.length, z / pts.length];
}
function hullArea(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  up.pop(); lo.pop();
  return Math.abs(polyArea(lo.concat(up)));
}
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}
const C = (hex) => new THREE.Color(hex);

// ---------- names shown in the HUD ----------
const RENAME = {
  'Fondren Library SMU': 'Fondren Library',
  'Westcott Field': 'Washburne Stadium',
  'Deadman Life Sciences': 'Dedman Life Sciences',
  'Southern Methodist University': 'SMU',
};
const SUBS = {
  'Dallas Hall': 'The Hilltop’s icon · 1915',
  'Perkins Chapel': 'Weddings booked years out',
  'Fondren Library': 'Third floor = silent floor',
  'Hughes-Trigg Student Center': 'Student center',
  'Moody Coliseum': 'Mustang hoops since 1956',
  'Gerald J. Ford Stadium': 'Home of the Mustangs',
  'George W. Bush Presidential Center': 'Presidential library · 2013',
  'Meadows Museum': 'The Prado on the Prairie',
  'McFarlin Memorial Auditorium': 'Lectures & concerts',
  'Dedman Center for Lifetime Sports': 'The Rec',
  'Owens Arts Center': 'Meadows School of the Arts',
  'Bishop Boulevard': 'Boulevarding HQ on game days',
  'The Boulevard': 'Tents, tailgates, Mustang Band',
  'Main Quad': 'Flagpole & photo ops',
  'Mustang Mall': 'The walk to the stadium',
  'Doak Walker Plaza': 'Statue of #37',
  'North Central Expressway': 'US-75 · traffic is a lifestyle',
  'Mockingbird Lane': 'South edge of campus',
  'Snider Plaza': 'Froyo & boutiques',
  'Washburne Stadium': 'Soccer · Morrison-Bell Track',
  'Commons Fountain': 'Toss a penny for finals',
  'Hillcrest Avenue': 'West edge of campus',
  'Airline Road': 'Greek row runs along here',
  'Highland Park United Methodist Church': 'Neighbor on Mockingbird',
  'David B. Miller Business Quadrangle': 'SMU Cox School of Business · 2024',
  'Fincher Building': 'SMU Cox School of Business',
  'Maguire Building': 'SMU Cox School of Business',
  'Crow Building': 'SMU Cox School of Business',
  'James M. Collins Executive Education Center': 'SMU Cox Executive Education',
};
const COMMONS = ['Armstrong', 'Crum', 'Kathy Crow', 'Loyd', 'Ware', 'McElvaney', 'Morrison-McGinnis', 'Cockrell-McIntosh', 'Boaz', 'Virginia', 'Snider', 'Mary Hay', 'Peyton', 'Shuttles', 'Perkins Hall', 'Martin Hall', 'Fred Florence', 'Carr-Collins'];
const GREEK = /^(Alpha|Beta|Gamma|Delta|Epsilon|Kappa|Sigma|Phi|Pi|Chi|Omega|Theta|Panhellenic)/;
const STONE = { 'George W. Bush Presidential Center': '#d8cdb3', 'Meadows Museum': '#dccbaa', 'Highland Park United Methodist Church': '#d6c7a6' };

export function displayName(n) { return RENAME[n] || n; }
export function subtitleFor(n) {
  if (SUBS[n]) return SUBS[n];
  if (COMMONS.some((c) => n.startsWith(c))) return 'Residential Commons';
  if (GREEK.test(n)) return 'Greek life';
  return '';
}

// ---------- the World ----------
export class World {
  constructor(scene, data) {
    this.scene = scene;
    this.data = data;
    this.cell = 16;
    this.grid = new Map(); // key -> array of colliders
    this.polys = []; // {pts, h, minx,maxx,minz,maxz, name}
    this.named = []; // named footprints / areas for HUD lookup
    this.roadsNamed = [];
    this.heightFns = [];
    this.patchGrid = new Map(); // walkable raised surfaces (stairs, porticoes)
    this.wallMats = [];
    this.campus = data.campus ? toPts(data.campus) : null;
    this.root = new THREE.Group();
    scene.add(this.root);
  }

  key(ix, iz) { return ix * 100003 + iz; }
  insertCollider(col) {
    const c = this.cell;
    for (let ix = Math.floor(col.minx / c); ix <= Math.floor(col.maxx / c); ix++)
      for (let iz = Math.floor(col.minz / c); iz <= Math.floor(col.maxz / c); iz++) {
        const k = this.key(ix, iz);
        let a = this.grid.get(k);
        if (!a) this.grid.set(k, (a = []));
        a.push(col);
      }
  }
  addPolyCollider(pts, h = 999, name) {
    let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
    for (const [x, z] of pts) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
    const col = { type: 'poly', pts, h, minx, maxx, minz, maxz, name };
    this.insertCollider(col);
    this.polys.push(col);
    return col;
  }
  addCircleCollider(x, z, r, h = 999) {
    this.insertCollider({ type: 'circle', x, z, r, h, minx: x - r, maxx: x + r, minz: z - r, maxz: z + r });
  }
  near(x, z) {
    const c = this.cell;
    const k = this.key(Math.floor(x / c), Math.floor(z / c));
    return this.grid.get(k) || [];
  }
  nearArea(x, z, r) {
    const c = this.cell, out = new Set();
    for (let ix = Math.floor((x - r) / c); ix <= Math.floor((x + r) / c); ix++)
      for (let iz = Math.floor((z - r) / c); iz <= Math.floor((z + r) / c); iz++) {
        const a = this.grid.get(this.key(ix, iz));
        if (a) for (const col of a) out.add(col);
      }
    return out;
  }

  /** Push a circle at pos (Vector3, y = feet) out of colliders. Returns true if it hit something. */
  collide(pos, r) {
    let hit = false;
    for (const col of this.nearArea(pos.x, pos.z, r + 1)) {
      if (pos.y > col.h - 0.2) continue;
      if (col.type === 'circle') {
        const dx = pos.x - col.x, dz = pos.z - col.z, d = Math.hypot(dx, dz), m = col.r + r;
        if (d < m && d > 1e-6) { pos.x = col.x + (dx / d) * m; pos.z = col.z + (dz / d) * m; hit = true; }
        continue;
      }
      if (pos.x < col.minx - r || pos.x > col.maxx + r || pos.z < col.minz - r || pos.z > col.maxz + r) continue;
      const pts = col.pts;
      const inside = pointInPoly(pos.x, pos.z, pts);
      let best = Infinity, bx = 0, bz = 0;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [cx, cz] = closestOnSeg(pos.x, pos.z, pts[j][0], pts[j][1], pts[i][0], pts[i][1]);
        const d = (cx - pos.x) ** 2 + (cz - pos.z) ** 2;
        if (d < best) { best = d; bx = cx; bz = cz; }
      }
      best = Math.sqrt(best);
      if (inside) {
        const dx = bx - pos.x, dz = bz - pos.z, d = best || 1e-6;
        pos.x = bx + (dx / d) * r; pos.z = bz + (dz / d) * r; hit = true;
      } else if (best < r) {
        const dx = pos.x - bx, dz = pos.z - bz, d = best || 1e-6;
        pos.x = bx + (dx / d) * r; pos.z = bz + (dz / d) * r; hit = true;
      }
    }
    return hit;
  }
  /** Is the point (x, y, z) inside solid geometry? (used for camera occlusion) */
  solidAt(x, y, z) {
    for (const col of this.near(x, z)) {
      if (y > col.h) continue;
      if (col.type === 'circle') { if (Math.hypot(x - col.x, z - col.z) < col.r) return true; continue; }
      if (x < col.minx || x > col.maxx || z < col.minz || z > col.maxz) continue;
      if (pointInPoly(x, z, col.pts)) return true;
    }
    return y < this.groundHeight(x, z) - 0.3;
  }
  groundHeight(x, z, refY = null) {
    let h = terrainHeight(x, z);
    for (const f of this.heightFns) h = Math.max(h, f(x, z));
    const a = this.patchGrid.get(this.key(Math.floor(x / this.cell), Math.floor(z / this.cell)));
    if (a) for (const p of a) {
      if (x < p.minx || x > p.maxx || z < p.minz || z > p.maxz) continue;
      const v = p.fn(x, z);
      if (v !== null && v > h) h = v;
    }
    // allow landing & walking on rooftops when the player is at or above eave/ridge level
    if (refY !== null) {
      for (const col of this.near(x, z)) {
        if (!col.binfo) continue;
        if (x < col.minx || x > col.maxx || z < col.minz || z > col.maxz) continue;
        const rh = col.binfo.ridge ?? col.binfo.top;
        if (refY >= rh - 1.2 && pointInPoly(x, z, col.pts)) h = Math.max(h, rh);
      }
    }
    return h;
  }
  /** Register a walkable surface; fn(x, z) returns a height or null outside it. */
  addHeightPatch(minx, maxx, minz, maxz, fn) {
    const p = { minx, maxx, minz, maxz, fn }, c = this.cell;
    for (let ix = Math.floor(minx / c); ix <= Math.floor(maxx / c); ix++)
      for (let iz = Math.floor(minz / c); iz <= Math.floor(maxz / c); iz++) {
        const k = this.key(ix, iz);
        let a = this.patchGrid.get(k);
        if (!a) this.patchGrid.set(k, (a = []));
        a.push(p);
      }
  }
  terrain(x, z) { return terrainHeight(x, z); }
  inCampus(x, z) { return this.campus ? pointInPoly(x, z, this.campus) : Math.abs(x) < 600 && z > -300 && z < 1000; }

  areaAt(x, z) {
    let best = null, bestD = 14;
    for (const n of this.named) {
      if (x < n.minx - bestD || x > n.maxx + bestD || z < n.minz - bestD || z > n.maxz + bestD) continue;
      if (n.zone || n.area) { if (pointInPoly(x, z, n.pts)) { if (!best || n.zone || bestD > 0) { best = n; bestD = 0; if (n.zone) break; } } continue; }
      if (pointInPoly(x, z, n.pts)) { best = n; bestD = 0; break; }
      let d = Infinity;
      const p = n.pts;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [cx, cz] = closestOnSeg(x, z, p[j][0], p[j][1], p[i][0], p[i][1]);
        d = Math.min(d, Math.hypot(cx - x, cz - z));
      }
      if (d < bestD) { bestD = d; best = n; }
    }
    if (best) {
      // "major" places get a big title card as you arrive: landmarks, quads, plazas and the large or well-known halls
      const major = !!(best.zone || best.area || SUBS[best.name] || Math.max(best.maxx - best.minx, best.maxz - best.minz) > 75);
      return { name: best.name, sub: best.sub || subtitleFor(best.name), kind: 'place', major };
    }
    let rBest = null, rD = Infinity;
    for (const r of this.roadsNamed) {
      if (x < r.minx || x > r.maxx || z < r.minz || z > r.maxz) continue;
      const p = r.pts;
      for (let i = 1; i < p.length; i++) {
        const [cx, cz] = closestOnSeg(x, z, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]);
        const d = Math.hypot(cx - x, cz - z);
        if (d < r.w / 2 + 3 && d < rD) { rD = d; rBest = r; }
      }
    }
    if (rBest) return { name: rBest.name, sub: subtitleFor(rBest.name), kind: 'road' };
    if (this.inCampus(x, z)) return { name: 'SMU Campus', sub: 'The Hilltop', kind: 'region' };
    return { name: 'University Park', sub: 'Technically not Dallas', kind: 'region' };
  }
  addZone(name, pts) {
    let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
    for (const [x, z] of pts) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
    this.named.unshift({ name, pts, zone: true, minx, maxx, minz, maxz });
  }

  async build(onTile) {
    this.buildAreas();
    // the Washburne track & soccer stadium sits on one level pad
    flattenWashburne();
    // the stadium floor is a level field sunk into the slope
    if (this.stadiumArea) {
      const pts = this.stadiumArea.pts;
      let cx = 0, cz = 0; for (const [x, z] of pts) { cx += x; cz += z; } cx /= pts.length; cz /= pts.length;
      this.stadiumArea.level = terrainHeight(cx, cz);
      flattenTerrain(pts, this.stadiumArea.level, 10, (x, z) => pointInPoly(x, z, pts));
    }
    buildAerialGround(this.root, imagery, onTile, this.lawnMask(imagery));
    this.buildWater();
    this.buildRoads();
    this.buildStats = buildBuildingMeshes(this, this.root, { displayName, STONE });
    this.buildGraph();
    buildStepWays(this, this.root);
  }
  /** Doors and entrance steps; call after landmarks so steps respect porticoes. */
  buildEntrances() { this.stairStats = buildEntrances(this, this.root); }

  flatPolyGeo(polys, y, color, colorFn, yFn) {
    const pos = [], col = [];
    for (let pi = 0; pi < polys.length; pi++) {
      const pts = polys[pi];
      if (pts.length < 3) continue;
      const v2 = pts.map(([x, z]) => new THREE.Vector2(x, z));
      let tris;
      try { tris = THREE.ShapeUtils.triangulateShape(v2, []); } catch { continue; }
      const c = colorFn ? colorFn(pi) : color;
      const yy = yFn ? yFn(pts) : y;
      for (const t of tris) {
        const [a, b, d] = [v2[t[0]], v2[t[1]], v2[t[2]]];
        // keep every triangle facing up (+y)
        const cross = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x);
        const order = cross > 0 ? [a, d, b] : [a, b, d];
        for (const v of order) { pos.push(v.x, yy, v.y); col.push(c.r, c.g, c.b); }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
  }

  /**
   * 1 px/m mask of where the ground is lawn, from OSM grass areas plus the ground under campus trees
   * (the aerial photo is dark there, so colour alone can't tell lawn from pavement). Roads and parking are cut out.
   */
  lawnMask(manifest) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const t of manifest.tiles) { x0 = Math.min(x0, t.x); z0 = Math.min(z0, t.z); x1 = Math.max(x1, t.x + t.s); z1 = Math.max(z1, t.z + t.s); }
    const w = Math.ceil(x1 - x0), h = Math.ceil(z1 - z0);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const poly = (pts) => { g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x - x0, z - z0) : g.moveTo(x - x0, z - z0))); g.closePath(); g.fill(); };
    if (this.campus) { g.fillStyle = '#800000'; poly(this.campus); } // R: campus, unmapped = mid ("probably turf")
    g.fillStyle = '#ff0000'; // R: mapped lawn
    for (const a of this.data.areas) if (a.t === 'grass') poly(toPts(a.p));
    const T = this.data.trees, stride = this.data.treeFormat === 'x,z,r,h' ? 4 : 3;
    for (let i = 0; i < T.length; i += stride) {
      const x = T[i], z = T[i + 1], r = T[i + 2];
      if (!this.inCampus(x, z)) continue;
      g.beginPath(); g.arc(x - x0, z - z0, Math.max(1.5, r * 0.85), 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#000';
    for (const a of this.data.areas) if (a.t === 'parking' || a.t === 'plaza' || a.t === 'water') poly(toPts(a.p));
    // G: SMU's red brick-paver plazas (limestone-edged in the shader via the soft mask edge)
    g.fillStyle = '#00ff00';
    for (const a of this.brickPlazas()) poly(a.pts);
    g.strokeStyle = '#000'; g.lineCap = g.lineJoin = 'round';
    for (const r of this.data.roads) {
      if (r.t !== 'road') continue;
      const p = toPts(r.p);
      g.lineWidth = r.w + 1;
      g.beginPath(); p.forEach(([x, z], i) => (i ? g.lineTo(x - x0, z - z0) : g.moveTo(x - x0, z - z0))); g.stroke();
    }
    this.lawnData = { px: g.getImageData(0, 0, w, h).data, x0, z0, w, h };
    const tex = new THREE.CanvasTexture(c);
    tex.flipY = false;
    tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    return { tex, rect: new THREE.Vector4(x0, z0, 1 / w, 1 / h) };
  }

  buildAreas() {
    const groups = { grass: [], pitch: [], parking: [], plaza: [], water: [] };
    for (const a of this.data.areas) {
      const pts = toPts(a.p);
      if (a.t === 'stadium') { this.stadiumArea = { pts, name: a.n }; continue; }
      if (groups[a.t]) groups[a.t].push(pts);
      if (a.n && a.t !== 'water') {
        let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
        for (const [x, z] of pts) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
        this.named.push({ name: a.n, pts, area: true, minx, maxx, minz, maxz });
      }
    }
    this.waterPolys = groups.water;
  }

  buildWater() {
    if (!this.waterPolys?.length) return;
    // pools sit level, just above the highest ground around them
    const geo = this.flatPolyGeo(this.waterPolys, 0, C('#3d8fc4'), null, (pts) => terrainUnder(pts).max + 0.12);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#3f86b0', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.9 }));
    mesh.receiveShadow = true;
    this.root.add(mesh);
  }

  buildRoads() {
    const T = (x, z) => terrainHeight(x, z);
    const roads = this.data.roads;

    // ---- spatial index of road centrelines, so curbs and markings stop at intersections ----
    const SEG = 24, segGrid = new Map();
    roads.forEach((r, ri) => {
      if (r.t !== 'road') return;
      const p = toPts(r.p);
      for (let i = 1; i < p.length; i++) {
        const [ax, az] = p[i - 1], [bx, bz] = p[i];
        const pad = r.w / 2 + 2;
        for (let gx = Math.floor((Math.min(ax, bx) - pad) / SEG); gx <= Math.floor((Math.max(ax, bx) + pad) / SEG); gx++)
          for (let gz = Math.floor((Math.min(az, bz) - pad) / SEG); gz <= Math.floor((Math.max(az, bz) + pad) / SEG); gz++) {
            const k = gx * 100003 + gz;
            if (!segGrid.has(k)) segGrid.set(k, []);
            segGrid.get(k).push([ri, ax, az, bx, bz, r.w / 2]);
          }
      }
    });
    /** True when (x, z) lies on another road's carriageway (plus margin). */
    const onOtherRoad = (x, z, self, margin = 0) => {
      const list = segGrid.get(Math.floor(x / SEG) * 100003 + Math.floor(z / SEG));
      if (!list) return false;
      for (const [ri, ax, az, bx, bz, hw] of list) {
        if (ri === self) continue;
        const [cx, cz] = closestOnSeg(x, z, ax, az, bx, bz);
        if (Math.hypot(x - cx, z - cz) < hw + margin) return true;
      }
      return false;
    };

    // ---- surface textures ----
    const canvasTex = (c, repeat) => {
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      if (repeat) t.repeat.set(...repeat);
      return t;
    };
    // Weathered asphalt: one tile = 8 m x 8 m (world-space UVs)
    const asphaltTex = (() => {
      const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
      const g = c.getContext('2d'), R = rng(551);
      g.fillStyle = '#6c6d6f'; g.fillRect(0, 0, S, S);
      // broad tonal blotches: oil drips, sealer, sun bleaching
      for (let i = 0; i < 70; i++) {
        const x = R() * S, y = R() * S, r = 20 + R() * 70, v = R();
        const grd = g.createRadialGradient(x, y, 0, x, y, r);
        const col = v < 0.5 ? 'rgba(40,40,44,0.16)' : 'rgba(150,150,148,0.13)';
        grd.addColorStop(0, col); grd.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grd;
        for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.save(); g.translate(ox, oy); g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); }
      }
      // aggregate
      for (let i = 0; i < 26000; i++) {
        const v = 70 + R() * 90;
        g.fillStyle = `rgba(${v | 0},${v | 0},${(v + 3) | 0},${0.35 + R() * 0.5})`;
        g.fillRect(R() * S, R() * S, 1 + R() * 1.6, 1 + R() * 1.6);
      }
      // hairline cracks with tar sealant
      g.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        let x = R() * S, y = R() * S, a = R() * Math.PI * 2;
        g.strokeStyle = `rgba(36,36,38,${0.22 + R() * 0.18})`; g.lineWidth = 0.8 + R() * 1.2;
        g.beginPath(); g.moveTo(x, y);
        for (let s = 0; s < 14; s++) { a += (R() - 0.5) * 0.9; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); }
        g.stroke();
      }
      return canvasTex(c);
    })();
    // Broom-finished concrete walk: u = across the path (0..1), v = along (one tile = 9 m, six 1.5 m slabs)
    const concreteTex = (() => {
      const W = 128, H = 768, c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d'), R = rng(881);
      const slab = H / 6;
      for (let s = 0; s < 6; s++) {
        const v = 214 + (R() - 0.5) * 14;
        g.fillStyle = `rgb(${v | 0},${(v - 6) | 0},${(v - 17) | 0})`;
        g.fillRect(0, s * slab, W, slab);
      }
      for (let i = 0; i < 9000; i++) {
        const v = 150 + R() * 90;
        g.fillStyle = `rgba(${v | 0},${(v - 4) | 0},${(v - 10) | 0},${0.18 + R() * 0.25})`;
        g.fillRect(R() * W, R() * H, 1, 1);
      }
      // broom lines across the walk
      for (let y = 0; y < H; y += 2) { g.fillStyle = `rgba(0,0,0,${0.015 + R() * 0.03})`; g.fillRect(0, y, W, 1); }
      // weathering + scattered dark spots (gum, leaf stains)
      for (let i = 0; i < 40; i++) {
        const x = R() * W, y = R() * H, r = 1 + R() * 2.5;
        g.fillStyle = `rgba(70,64,56,${0.2 + R() * 0.3})`; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
      // tooled edges and scored control joints
      g.fillStyle = 'rgba(255,255,250,0.35)'; g.fillRect(0, 0, 4, H); g.fillRect(W - 4, 0, 4, H);
      g.fillStyle = 'rgba(60,56,50,0.55)'; g.fillRect(0, 0, 1.5, H); g.fillRect(W - 1.5, 0, 1.5, H);
      for (let s = 0; s < 6; s++) {
        g.fillStyle = 'rgba(48,44,40,0.75)'; g.fillRect(0, s * slab, W, 2);
        g.fillStyle = 'rgba(255,255,250,0.3)'; g.fillRect(0, s * slab + 2, W, 2);
      }
      return canvasTex(c);
    })();

    // ---- ribbons with along-the-path UVs ----
    const ribbon = (filter, y, mat, worldUV, uvScale = 0.125, along = 9) => {
      const pos = [], uvs = [];
      for (const r of roads) {
        if (!filter(r)) continue;
        const p = toPts(r.p), hw = r.w / 2;
        let dist = 0;
        for (let i = 1; i < p.length; i++) {
          const [ax, az] = p[i - 1], [bx, bz] = p[i];
          const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1;
          const nx = (-dz / l) * hw, nz = (dx / l) * hw;
          const n = Math.max(1, Math.ceil(l / 3)); // follow the slope every 3 m
          const V = (x, z, u, d) => { pos.push(x, T(x, z) + y, z); uvs.push(worldUV ? x * uvScale : u, worldUV ? z * uvScale : d / along); };
          for (let k = 0; k < n; k++) {
            const f0 = k / n, f1 = (k + 1) / n;
            const x0 = ax + dx * f0, z0 = az + dz * f0, x1 = ax + dx * f1, z1 = az + dz * f1;
            const d0 = dist + l * f0, d1 = dist + l * f1;
            V(x0 + nx, z0 + nz, 0, d0); V(x1 - nx, z1 - nz, 1, d1); V(x1 + nx, z1 + nz, 0, d1);
            V(x0 + nx, z0 + nz, 0, d0); V(x0 - nx, z0 - nz, 1, d0); V(x1 - nx, z1 - nz, 1, d1);
          }
          dist += l;
        }
        // round joints at bends
        for (let i = 1; i < p.length - 1; i++) {
          const [x, z] = p[i], N = 10;
          for (let j = 0; j < N; j++) {
            const a0 = (j / N) * Math.PI * 2, a1 = ((j + 1) / N) * Math.PI * 2;
            const pt = (a) => [x + Math.cos(a) * hw, z + Math.sin(a) * hw];
            const [x0, z0] = pt(a0), [x1, z1] = pt(a1);
            const Vj = (vx, vz) => { pos.push(vx, T(vx, vz) + y, vz); uvs.push(worldUV ? vx * uvScale : 0.5, worldUV ? vz * uvScale : 0.05); };
            Vj(x, z); Vj(x1, z1); Vj(x0, z0);
          }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      this.root.add(mesh);
      return mesh;
    };
    const surf = (map, rough, off, color = '#ffffff') => new THREE.MeshStandardMaterial({
      color, map, roughness: rough, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: off, polygonOffsetUnits: off,
    });
    const roadMat = surf(asphaltTex, 0.86, -1);
    ribbon((r) => r.t === 'road' && r.w >= 10, 0.11, roadMat, true);
    ribbon((r) => r.t === 'road' && r.w < 10, 0.12, roadMat, true);
    ribbon((r) => r.t === 'foot' && !r.s, 0.16, surf(concreteTex, 0.9, -1.5, '#cdc7bb'), false);

    // ---- curbs and paint ----
    const curbPos = [], curbCol = [], paint = [];
    const curbC = C('#c9c4b8'), curbTopC = C('#d8d3c7');
    const yellow = C('#d9b13b'), white = C('#e9e8e2');
    const tri = (arr, colArr, c, ...v) => { for (const q of v) { arr.push(...q); colArr?.push(c.r, c.g, c.b); } };
    const stripe = (x0, z0, x1, z1, off, half, c) => {
      const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      const a = (x, z, o) => [x + nx * o, T(x + nx * o, z + nz * o) + 0.145, z + nz * o];
      const A = a(x0, z0, off - half), B = a(x1, z1, off - half), Cc = a(x1, z1, off + half), D = a(x0, z0, off + half);
      tri(paint.pos, paint.col, c, A, Cc, B, A, D, Cc);
    };
    paint.pos = []; paint.col = [];
    roads.forEach((r, ri) => {
      if (r.t !== 'road') return;
      const p = toPts(r.p), hw = r.w / 2;
      const curbed = r.w >= 6.5, CH = 0.14, CW = 0.28;
      let dist = 0;
      for (let i = 1; i < p.length; i++) {
        const [ax, az] = p[i - 1], [bx, bz] = p[i];
        const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, nx = -uz, nz = ux;
        const n = Math.max(1, Math.ceil(l / 2));
        for (let k = 0; k < n; k++) {
          const s0 = (l * k) / n, s1 = (l * (k + 1)) / n, sm = (s0 + s1) / 2;
          const x0 = ax + ux * s0, z0 = az + uz * s0, x1 = ax + ux * s1, z1 = az + uz * s1, xm = ax + ux * sm, zm = az + uz * sm;
          const inJunction = onOtherRoad(xm, zm, ri, 1.5);
          // centre lines: double yellow on arterials, dashed lane lines on the widest
          if (r.w >= 10 && !inJunction) {
            stripe(x0, z0, x1, z1, 0.12, 0.055, yellow);
            stripe(x0, z0, x1, z1, -0.12, 0.055, yellow);
            if (r.w >= 13 && Math.floor((dist + sm) / 3) % 4 === 0) {
              stripe(x0, z0, x1, z1, hw / 2, 0.06, white);
              stripe(x0, z0, x1, z1, -hw / 2, 0.06, white);
            }
          }
          if (!curbed) continue;
          for (const side of [1, -1]) {
            const ex = xm + nx * side * (hw + CW / 2), ez = zm + nz * side * (hw + CW / 2);
            if (onOtherRoad(ex, ez, ri, 0.6)) continue; // driveway / intersection mouth
            const o0 = side * hw, o1 = side * (hw + CW);
            const P = (x, z, o, h) => [x + nx * o, T(x + nx * o, z + nz * o) + 0.11 + h, z + nz * o];
            // vertical face (road side) and top
            const f00 = P(x0, z0, o0, 0), f10 = P(x1, z1, o0, 0), f01 = P(x0, z0, o0, CH), f11 = P(x1, z1, o0, CH);
            const t0 = P(x0, z0, o1, CH), t1 = P(x1, z1, o1, CH);
            const b0 = P(x0, z0, o1, -0.05), b1 = P(x1, z1, o1, -0.05);
            if (side > 0) {
              tri(curbPos, curbCol, curbC, f00, f01, f11, f00, f11, f10);
              tri(curbPos, curbCol, curbTopC, f01, t0, t1, f01, t1, f11);
              tri(curbPos, curbCol, curbC, t0, b0, b1, t0, b1, t1);
            } else {
              tri(curbPos, curbCol, curbC, f00, f11, f01, f00, f10, f11);
              tri(curbPos, curbCol, curbTopC, f01, t1, t0, f01, f11, t1);
              tri(curbPos, curbCol, curbC, t0, b1, b0, t0, t1, b1);
            }
          }
        }
        dist += l;
      }
      if (r.n) {
        let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
        for (const [x, z] of p) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
        const pad = r.w / 2 + 3;
        this.roadsNamed.push({ name: r.n, pts: p, w: r.w, minx: minx - pad, maxx: maxx + pad, minz: minz - pad, maxz: maxz + pad });
      }
    });
    for (const r of roads) {
      if (!r.n || r.t === 'road') continue;
      const p = toPts(r.p);
      let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
      for (const [x, z] of p) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
      const pad = r.w / 2 + 3;
      this.roadsNamed.push({ name: r.n, pts: p, w: r.w, minx: minx - pad, maxx: maxx + pad, minz: minz - pad, maxz: maxz + pad });
    }
    const colored = (pos, col, mat) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat);
      m.receiveShadow = true;
      this.root.add(m);
      return m;
    };
    colored(curbPos, curbCol, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
    colored(paint.pos, paint.col, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  }

  /** Walkable graph from footways/pedestrian paths on campus, for NPCs. */
  buildGraph() {
    const idx = new Map(), nodes = [], adj = [];
    const id = (x, z) => {
      const k = Math.round(x * 2) + ',' + Math.round(z * 2);
      let i = idx.get(k);
      if (i === undefined) { i = nodes.length; idx.set(k, i); nodes.push([x, z]); adj.push([]); }
      return i;
    };
    for (const r of this.data.roads) {
      if (r.t !== 'foot') continue;
      const p = toPts(r.p);
      if (!p.some(([x, z]) => this.inCampus(x, z))) continue;
      // subdivide long segments so NPCs spread out
      let prev = id(p[0][0], p[0][1]);
      for (let i = 1; i < p.length; i++) {
        const [ax, az] = p[i - 1], [bx, bz] = p[i];
        const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 14));
        for (let s = 1; s <= n; s++) {
          const cur = id(ax + ((bx - ax) * s) / n, az + ((bz - az) * s) / n);
          if (cur !== prev) { adj[prev].push(cur); adj[cur].push(prev); }
          prev = cur;
        }
      }
    }
    // keep only the largest connected component
    const comp = new Int32Array(nodes.length).fill(-1);
    let bestC = -1, bestN = 0;
    for (let s = 0, c = 0; s < nodes.length; s++) {
      if (comp[s] >= 0) continue;
      const st = [s]; comp[s] = c; let n = 0;
      while (st.length) { const u = st.pop(); n++; for (const v of adj[u]) if (comp[v] < 0) { comp[v] = c; st.push(v); } }
      if (n > bestN) { bestN = n; bestC = c; }
      c++;
    }
    this.graph = { nodes, adj, ok: nodes.map((_, i) => comp[i] === bestC && this.inCampus(nodes[i][0], nodes[i][1])) };
    this.graphIds = nodes.map((_, i) => i).filter((i) => this.graph.ok[i]);
  }
  randomNode(R = Math.random, near, radius) {
    const ids = this.graphIds;
    for (let tries = 0; tries < 200; tries++) {
      const i = ids[Math.floor(R() * ids.length)];
      if (!near) return i;
      const [x, z] = this.graph.nodes[i];
      const d = Math.hypot(x - near[0], z - near[1]);
      if (d >= radius[0] && d <= radius[1]) return i;
    }
    return ids[Math.floor(R() * ids.length)];
  }
  nearestNode(x, z) {
    let best = 0, bd = Infinity;
    for (const i of this.graphIds) {
      const [nx, nz] = this.graph.nodes[i];
      const d = (nx - x) ** 2 + (nz - z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  /** Plazas laid in red brick pavers: campus plazas plus the Bush Center's promenade. */
  brickPlazas() {
    if (this._brick) return this._brick;
    const bush = this.data.buildings?.find?.((b) => b.n === 'George W. Bush Presidential Center');
    let bx = 1e9, bz = 1e9;
    if (bush) { bx = 0; bz = 0; const n = bush.p.length / 2; for (let i = 0; i < bush.p.length; i += 2) { bx += bush.p[i] / n; bz += bush.p[i + 1] / n; } }
    this._brick = [];
    for (const a of this.data.areas) {
      if (a.t !== 'plaza') continue;
      const pts = toPts(a.p);
      let cx = 0, cz = 0, ar = 0;
      for (let i = 0; i < pts.length; i++) { const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length]; cx += x1 / pts.length; cz += z1 / pts.length; ar += (x1 * z2 - x2 * z1) / 2; }
      if (this.inCampus(cx, cz) || Math.hypot(cx - bx, cz - bz) < 160) this._brick.push({ pts, cx, cz, area: Math.abs(ar) });
    }
    return this._brick;
  }
  /** 0..1: how much (x, z) is mapped lawn (OSM grass or a campus tree's turf). */
  lawnAt(x, z) {
    const L = this.lawnData;
    if (!L) return 0;
    const ix = Math.floor(x - L.x0), iz = Math.floor(z - L.z0);
    if (ix < 0 || iz < 0 || ix >= L.w || iz >= L.h) return 0;
    const v = L.px[(iz * L.w + ix) * 4] / 255;
    return v > 0.75 ? v : 0; // only mapped lawn counts
  }
  findNamed(name) { return this.named.find((n) => n.name === name); }
}

// The map is bundled into the JS so the game also works from a plain file:// double-click.
export async function loadWorldData(onProgress) {
  const { default: data } = await import('./data/world.json');
  onProgress?.(1);
  return data;
}
