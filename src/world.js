import { indexRibbon } from './roadHeight.js';
import { installEastRooms } from './eastRooms.js';
import { prepareBlanton,buildBlanton } from './blanton.js';
import { belowDeck } from './terraceRoute.js';
import * as THREE from 'three';
import { release, packRoads } from './lite.js';
import { buildBuildingMeshes, buildAerialGround, buildEntrances, buildStepWays } from './buildings.js';
import { terrainHeight, terrainUnder, flattenTerrain } from './terrain.js';
import { prepareEastWalk,walkLevel } from './eastWalkPlan.js';
import { prepareCentennial, buildCentennial } from './centennial.js';
import { buildEastWalk } from './eastWalk.js';
import { installScience } from './fondren.js';
import { Homes } from './homes.js';
import gardenWalks from './data/garden_walks.json';
import { prepareShops } from './plaza.js';
import { prepareCox, buildCox } from './cox.js';
import { prepareDedman, buildDedman } from './dedman.js';
import { flattenWashburne } from './washburne.js';
import { pavingMaterial, surfaceMaterial } from './pbr.js';
import { waterMaterial } from './water.js';
import { loadPeople } from './people.js';
import { loadHorses } from './horse.js';
import worldUrl from './data/world.json?url';
import { loadSurvey } from './packedAsset.js';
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
// Keep queries alive for seasonal placements without capturing mesh buffers.
function pavementIndex(roads) {
  // ---- spatial index of road centrelines, so curbs and markings stop at intersections ----
  const SEG = 24, segGrid = new Map(), paths = new Map();
  roads.forEach((r, ri) => {
    if (r.t !== 'road' && r.t !== 'foot') return;
    const grid = r.t === 'road' ? segGrid : paths;
    const p = toPts(r.p);
    for (let i = 1; i < p.length; i++) {
      const [ax, az] = p[i - 1], [bx, bz] = p[i];
      const pad = r.w / 2 + 2;
      for (let gx = Math.floor((Math.min(ax, bx) - pad) / SEG); gx <= Math.floor((Math.max(ax, bx) + pad) / SEG); gx++)
        for (let gz = Math.floor((Math.min(az, bz) - pad) / SEG); gz <= Math.floor((Math.max(az, bz) + pad) / SEG); gz++) {
          const k = gx * 100003 + gz;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push([ri, ax, az, bx, bz, r.w / 2]);
        }
    }
  });
  /** True when (x, z) lies on another road's carriageway (plus margin). */
  const onOtherRoad = (x, z, self, margin = 0, grid = segGrid) => {
    const list = grid.get(Math.floor(x / SEG) * 100003 + Math.floor(z / SEG));
    if (!list) return false;
    for (const [ri, ax, az, bx, bz, hw] of list) {
      if (ri === self) continue;
      const [cx, cz] = closestOnSeg(x, z, ax, az, bx, bz);
      if (Math.hypot(x - cx, z - cz) < hw + margin) return true;
    }
    return false;
  };

  const onPavement = (x,z,pad) => onOtherRoad(x,z,-1,pad) || onOtherRoad(x,z,-1,pad,paths);
  return { onOtherRoad, onPavement };
}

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
    this.roadSurfaces = [];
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
    const col = { type: 'circle', x, z, r, h, minx: x - r, maxx: x + r, minz: z - r, maxz: z + r };
    this.insertCollider(col);
    return col;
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

  walkHallAt(pos){
    if (this.interior) return this.interior;
    if(this.eastRooms?.inside(pos))return this.eastRooms;
    if(this.science?.inside(pos))return this.science;
    if(this.rotunda?.inside(pos))return this.rotunda;
  }
  /** Push a circle at pos (Vector3, y = feet) out of colliders. Returns true if it hit something. */
  collide(pos, r) {
    if (this.interior) return this.interior.collide(pos,r);
    let hit = false;
    const below = this.lower?.contains(pos.x,pos.y,pos.z) ?? false;
    for (const col of this.nearArea(pos.x, pos.z, r + 1)) {
      if (below !== !!col.lower) continue;
      if (pos.y > col.h - 0.2 || pos.y < col.minY) continue;
      if (col===this.scienceShell && this.science.open(pos.x,pos.y,pos.z)) continue;
      if (col===this.dallasShell && this.rotunda?.open(pos.x,pos.y,pos.z)) continue;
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
    if (this.interior) return this.interior.solid(x,y,z);
    const below = this.lower?.contains(x,y,z) ?? false;
    for (const col of this.near(x, z)) {
      if (below !== !!col.lower) continue;
      if (col.cameraPass || y > col.h || y < col.minY) continue;
      if (col===this.scienceShell && this.science.open(x,y,z)) continue;
      if (col===this.dallasShell && this.rotunda?.open(x,y,z)) continue;
      if (col.type === 'circle') { if (Math.hypot(x - col.x, z - col.z) < col.r) return true; continue; }
      if (x < col.minx || x > col.maxx || z < col.minz || z > col.maxz) continue;
      if (pointInPoly(x, z, col.pts)) return true;
    }
    return y < (this.rotunda?.belowHeight(x,z,y) ?? this.groundHeight(x, z, below || this.underBridge(x,y,z) || this.belowHillcrest?.(x,y,z) ? y : null)) - 0.3;
  }
  underBridge(x,y,z) {
    return belowDeck(x,y,z);
  }
  groundHeight(x, z, refY = null) {
    if (this.interior) return this.interior.height(x,z);
    const lower = this.lower?.height(x,z,refY);
    if (lower!=null) return lower;
    // The existing Cox basement passes below Shaddock's exterior stair.
    const east=walkLevel(x,z,refY);
    if(east!=null)return east;
    const hall = this.rotunda?.belowHeight(x,z,refY);
    if (hall!=null) return hall;
    let h = terrainHeight(x, z);
    for (const ribbon of this.roadSurfaces) h = ribbon(x,z,h);
    for (const f of this.heightFns) h = Math.max(h, f(x, z));
    const a = this.patchGrid.get(this.key(Math.floor(x / this.cell), Math.floor(z / this.cell)));
    if (a) for (const p of a) {
      if (x < p.minx || x > p.maxx || z < p.minz || z > p.maxz) continue;
      const v = p.fn(x, z, refY);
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

  areaAt(x, z, y) {
    if (this.interior) return this.interior.area(x,z);
    if(this.underBridge(x,y,z))return {name:'Hughes-Trigg Terrace',sub:'Student Center',kind:'place'};
    const shop = this.shops?.nearest(x,z);
    if (shop) return shop;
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

  async build(onTile, yieldFrame) {
    prepareEastWalk(this);
    prepareCentennial(this);
    prepareBlanton(this);
    this.buildAreas();
    this.dedman = prepareDedman(this);
    this.cox = prepareCox(this);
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
    if (yieldFrame) await yieldFrame();
    this.buildRoads();
    const packed = packRoads(this.root);
    if (yieldFrame) await yieldFrame();
    this.homes = new Homes(this);
    this.shops = prepareShops(this, toPts, pointInPoly);
    this.buildStats = buildBuildingMeshes(this, this.root, { displayName, STONE });
    if (yieldFrame) await yieldFrame();
    this.shops.install();
    if(this.scienceShell)installScience(this);
    buildDedman(this);
    if (yieldFrame) await yieldFrame();
    if (this.cox) buildCox(this);
    buildEastWalk(this);
    buildCentennial(this);
    buildBlanton(this);
    installEastRooms(this);
    this.buildGraph();
    buildStepWays(this, this.root);
    if (packed) await packed;
  }
  // Called after both map canvases, foliage, NPCs and event routes are ready.
  releaseSurvey() {
    this.indexStreets();
    const { bounds, pois } = this.data;
    this.data = { bounds, pois };
    this.lawnData = null;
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
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const poly = (pts) => { g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x - x0, z - z0) : g.moveTo(x - x0, z - z0))); g.closePath(); g.fill(); };
    if (this.campus) { g.fillStyle = '#800000'; poly(this.campus); } // R: campus, unmapped = mid ("probably turf")
    g.fillStyle = '#ff0000'; // R: mapped lawn
    for (const a of this.data.areas) if (a.t === 'grass') poly(toPts(a.p));
    // The aerial includes roof parallax and baked tree shadows. Cover the
    // front gardens too, then cut out streets, plazas and parking below.
    g.strokeStyle = '#ff0000'; g.lineJoin = 'round'; g.lineWidth = 35;
    for (const b of this.data.buildings) if (b.k === 'house') {
      poly(toPts(b.p)); g.stroke();
    }
    const T = this.data.trees, stride = this.data.treeFormat === 'x,z,r,h' ? 4 : 3;
    for (let i = 0; i < T.length; i += stride) {
      const x = T[i], z = T[i + 1], r = T[i + 2];
      if (!this.inCampus(x, z)) continue;
      g.beginPath(); g.arc(x - x0, z - z0, Math.max(1.5, r * 0.85), 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#000';
    for (const a of this.data.areas) if (a.t === 'parking' || a.t === 'plaza' || a.t === 'water') poly(toPts(a.p));
    if (this.dedman) poly(this.dedman.deck);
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
    // B: striped asphalt lots
    g.globalCompositeOperation = 'lighter'; g.fillStyle = '#0000ff';
    for (const a of this.data.areas) if (a.t === 'parking') poly(toPts(a.p));
    g.globalCompositeOperation = 'source-over';
    const rgba = g.getImageData(0, 0, w, h).data;
    // Retain the original coverage for placement. On the GPU only four
    // bits per class are needed to feather the three land-cover masks.
    const px = new Uint8Array(w*h), mask = new Uint16Array(w*h);
    for (let i=0; i<px.length; i++) {
      px[i] = rgba[i*4];
      mask[i] = (px[i] >> 4) << 12 | (rgba[i*4+1] >> 4) << 8 | (rgba[i*4+2] >> 4) << 4 | 15;
    }
    c.width = c.height = 0;
    this.lawnData = { px, st: 1, x0, z0, w, h };
    const tex = release(new THREE.DataTexture(mask,w,h,THREE.RGBAFormat,THREE.UnsignedShort4444Type));
    tex.magFilter = tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return { tex, rect: new THREE.Vector4(x0, z0, 1 / w, 1 / h) };
  }

  buildAreas() {
    const groups = { grass: [], pitch: [], parking: [], plaza: [], water: [] };
    const fountains = this.data.pois.filter(p => p.t === 'fountain' && this.inCampus(p.x,p.z));
    for (const a of this.data.areas) {
      const pts = toPts(a.p);
      if (a.t === 'stadium') { this.stadiumArea = { pts, name: a.n }; continue; }
      // The modelled basin supplies its own coping and raised surface.
      // An overlapping OSM polygon would compete for the reflection plane.
      if (a.t === 'water' && a.n && fountains.some(p => a.n === p.n && pointInPoly(p.x,p.z,pts))) continue;
      if (groups[a.t]) groups[a.t].push(pts);
      if (a.t === 'water') pts.swim = a.s === 'swimming' || /Aquatic/.test(a.n || '');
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
    // pools sit level behind a stone coping, just above the highest ground around them
    const area = (p) => Math.abs(p.reduce((t, q, i) => { const o = p[(i + p.length - 1) % p.length]; return t + q[0] * o[1] - o[0] * q[1]; }, 0)) / 2;
    const boulevard=p=>p[0][0]===247 && p[0][1]===370.3;
    const level = (p) => boulevard(p) ? -6.845 : terrainUnder(p).max + 0.12;
    const swim = this.waterPolys.filter((p) => p.swim), other = this.waterPolys.filter((p) => !p.swim);
    for (const [set, opt] of [[swim, { swim: true, deep: 1.3 }], [other, { deep: 0.6 }]]) {
      if (!set.length) continue;
      const mesh = new THREE.Mesh(this.flatPolyGeo(set, 0, C('#ffffff'), null, level), waterMaterial(opt));
      mesh.userData.pools = set.map(points => {
        const y = level(points);
        return new THREE.Box3().setFromPoints(points.map(([x,z]) => new THREE.Vector3(x,y,z)));
      });
      mesh.receiveShadow = true; this.root.add(mesh);
    }
    const pos = [], tri = (a, b, c) => pos.push(...a, ...b, ...c), quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
    for (const raw of this.waterPolys) {
      if (boulevard(raw) || area(raw) > 1500) continue;
      const p = raw.filter((q, i) => { const o = raw[(i + 1) % raw.length]; return Math.hypot(q[0] - o[0], q[1] - o[1]) > 0.05; }), n = p.length;
      const sgn = p.reduce((t, q, i) => { const o = p[(i + 1) % n]; return t + q[0] * o[1] - o[0] * q[1]; }, 0) > 0 ? 1 : -1, y = level(raw), lo = terrainUnder(raw).min - 0.2, w = 0.40;
      const off = p.map((q, i) => { // mitred outward offset
        const a = p[(i + n - 1) % n], b = p[(i + 1) % n], n1 = [(q[1] - a[1]) * sgn, -(q[0] - a[0]) * sgn], n2 = [(b[1] - q[1]) * sgn, -(b[0] - q[0]) * sgn], l1 = Math.hypot(...n1), l2 = Math.hypot(...n2);
        const m = [n1[0] / l1 + n2[0] / l2, n1[1] / l1 + n2[1] / l2], k = w / Math.max(0.35, (m[0] * n1[0] + m[1] * n1[1]) / l1); return [q[0] + m[0] * k, q[1] + m[1] * k];
      });
      const T = y + 0.10, I = p.map((q) => [q[0], T, q[1]]), O = off.map((q) => [q[0], T, q[1]]), IB = p.map((q) => [q[0], y - 0.05, q[1]]), OB = off.map((q) => [q[0], lo, q[1]]);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, f = sgn > 0; if (f) { quad(I[i], O[i], O[j], I[j]); quad(IB[i], I[i], I[j], IB[j]); quad(O[i], OB[i], OB[j], O[j]); } else { quad(I[j], O[j], O[i], I[i]); quad(IB[j], I[j], I[i], IB[i]); quad(O[j], OB[j], OB[i], O[i]); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    const cope = new THREE.Mesh(g, surfaceMaterial('stone', { color: '#cfc4ab', scale: 0.5, side: THREE.DoubleSide })); cope.castShadow = cope.receiveShadow = true; this.root.add(cope);
  }

  buildRoads() {
    const T = (x, z) => terrainHeight(x, z);
    // Keep inferred garden sidewalks out of the named roads and NPC graph.
    const roads = this.data.roads.concat(gardenWalks.map(p => ({t:'foot', w:1.36, p})));

    const { onOtherRoad, onPavement } = pavementIndex(roads);
    this.onPavement = onPavement;

    // ---- ribbons with along-the-path UVs ----
    const ribbon = (filter, y, mat, worldUV, uvScale = 0.125, along = 9) => {
      // Count first instead of repeatedly growing multi-megabyte JS arrays.
      // Keep double precision for collision, exactly as in the source survey.
      const bends = 10, plans = [];
      let vertices = 0, samples = 0, width = 2;
      for (const r of roads) {
        if (r.covered || !filter(r)) continue;
        const p = toPts(r.p), hw = r.w / 2, segments = [];
        for (let i = 1; i < p.length; i++) {
          const [ax, az] = p[i - 1], [bx, bz] = p[i];
          const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1;
          // The grade changes across the path at the stadium cut.
          const detailed = r.t === 'foot' && this.dedman && Math.min(ax,bx)<298 &&
            Math.max(ax,bx)>271 && Math.min(az,bz)<718 && Math.max(az,bz)>696;
          const n = Math.max(1, Math.ceil(l / (detailed ? 1.2 : 3)));
          // A single 8.5 m chord across a crowned street can dip below
          // the ground. Only subdivide where the centre rises above it.
          let strips = detailed ? Math.ceil(r.w / 1.25) : 1;
          if (r.t === 'road' && hw > 3) {
            const u=-dz/l*hw, v=dx/l*hw;
            for (let j=0;j<=n;j++) {
              const x=ax+dx*j/n, z=az+dz*j/n;
              if (T(x,z) > .5*(T(x-u,z-v)+T(x+u,z+v))+.05) {
                strips=Math.ceil(r.w/3);
                break;
              }
            }
          }
          segments.push({ax,az,dx,dz,l,n,strips});
          width = Math.max(width,strips+1);
          vertices += 6*n*strips;
          samples += (n+1)*(strips+1);
        }
        // OSM splits the north bend at a vertex on the curve. Cap
        // this shared endpoint once, just like an internal bend.
        const first = r.n==='Bishop Boulevard' && p[0][1]===275.1 ? 0 : 1;
        vertices += Math.max(p.length-1-first,0)*bends*3;
        samples += Math.max(p.length-1-first,0)*(bends+2);
        plans.push({p,hw,segments,first});
      }
      const heights = new Float64Array(samples*3), corners = new Uint32Array(vertices);
      const pos = new Float32Array(vertices*3), uvs = new Float32Array(vertices*2);
      let i3=0, i2=0, offset=0;
      // Two rotating cross sections let adjacent triangles reuse the exact
      // same terrain samples. Keep separate corners for flat shading.
      const rows=new Float64Array(5*Math.max(2*width,bends+2));
      const indices=new Uint32Array(rows.length/5);
      function sample(i,x,z,u,v) {
        rows[i]=x; rows[i+1]=T(x,z)+y; rows[i+2]=z;
        indices[i/5]=offset;
        heights[offset++]=x; heights[offset++]=rows[i+1]; heights[offset++]=z;
        rows[i+3]=worldUV ? x*uvScale : u;
        rows[i+4]=worldUV ? z*uvScale : v;
      }
      function emit(i) {
        corners[i3/3]=indices[i/5];
        pos[i3++]=rows[i]; pos[i3++]=rows[i+1]; pos[i3++]=rows[i+2];
        uvs[i2++]=rows[i+3]; uvs[i2++]=rows[i+4];
      }
      for (const {p,hw,segments,first} of plans) {
        let dist=0;
        for (const {ax,az,dx,dz,l,n,strips} of segments) {
          const nx=(-dz/l)*hw, nz=(dx/l)*hw;
          let a=0, b=5*width;
          for (let k=0;k<=n;k++) {
            const t=k/n;
            for (let m=0;m<=strips;m++) {
              const u=m/strips;
              sample(b+m*5,ax+dx*t+nx*(2*u-1),az+dz*t+nz*(2*u-1),1-u,(dist+l*t)/along);
            }
            if (k) for (let j=0;j<5*strips;j+=5) {
              emit(a+j+5); emit(b+j); emit(b+j+5);
              emit(a+j+5); emit(a+j); emit(b+j);
            }
            const tmp=a; a=b; b=tmp;
          }
          dist+=l;
        }
        for (let i=first;i<p.length-1;i++) {
          const [x,z]=p[i];
          sample(0,x,z,.5,.05);
          for(let j=0;j<=bends;j++){
            const angle=j/bends*Math.PI*2;
            sample(5*(j+1),x+Math.cos(angle)*hw,z+Math.sin(angle)*hw,.5,.05);
            if (j) { emit(0); emit(5*(j+1)); emit(5*j); }
          }
        }
      }
      this.roadSurfaces.push(indexRibbon(heights,corners));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.roadBatch = true;
      mesh.receiveShadow = true;
      this.root.add(mesh);
      return mesh;
    };
    const roadMat = pavingMaterial('road', -1);
    ribbon((r) => r.t === 'road' && r.w >= 10, 0.11, roadMat, true);
    ribbon((r) => r.t === 'road' && r.w < 10, 0.12, roadMat, true);
    ribbon((r) => r.t === 'foot' && !r.s && !r.pavers, 0.16, pavingMaterial('walk', -1.5), false);
    if (this.dedman) this.dedman.promenade = ribbon(r => r.pavers, .202, pavingMaterial('promenade', -2), false);

    // ---- curbs and paint ----
    // Allocate typed storage once. Expanding both ordinary JS arrays for
    // each corner used to copy millions of doubles during a cold start.
    let maxCurb = 0, maxPaint = 0;
    for (const r of roads) {
      if (r.t !== 'road' || r.w < 6.5) continue;
      const p = r.p;
      for (let i = 2; i < p.length; i += 2) {
        const length = Math.hypot(p[i] - p[i-2], p[i+1] - p[i-1]) || 1;
        const segments = Math.ceil(length / 2);
        maxCurb += segments * 6;
        if (r.w >= 10) maxPaint += segments * (r.w >= 13 ? 4 : 2);
      }
    }
    const batch = count => ({ pos: new Float32Array(count * 18), col: new Float32Array(count * 18), end: 0 });
    const curbs = batch(maxCurb), paint = batch(maxPaint);
    const curbC = C('#c9c4b8'), curbTopC = C('#d8d3c7');
    const yellow = C('#d9b13b'), white = C('#e9e8e2');
    const tri = (target, c, ...corners) => {
      const { pos, col } = target;
      let i = target.end;
      for (const q of corners) {
        pos[i] = q[0]; pos[i+1] = q[1]; pos[i+2] = q[2];
        col[i] = c.r; col[i+1] = c.g; col[i+2] = c.b;
        i += 3;
      }
      target.end = i;
    };
    const stripe = (x0, z0, x1, z1, off, half, c) => {
      const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      const a = (x, z, o) => [x + nx * o, T(x + nx * o, z + nz * o) + 0.145, z + nz * o];
      const A = a(x0, z0, off - half), B = a(x1, z1, off - half), Cc = a(x1, z1, off + half), D = a(x0, z0, off + half);
      tri(paint, c, A, Cc, B, A, D, Cc);
    };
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
              tri(curbs, curbC, f00, f01, f11, f00, f11, f10);
              tri(curbs, curbTopC, f01, t0, t1, f01, t1, f11);
              tri(curbs, curbC, t0, b0, b1, t0, b1, t1);
            } else {
              tri(curbs, curbC, f00, f11, f01, f00, f10, f11);
              tri(curbs, curbTopC, f01, t1, t0, f01, f11, t1);
              tri(curbs, curbC, t0, b1, b0, t0, t1, b1);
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
    // Keep small curb details local. A visible street corner should not
    // upload every curb and paint strip in University Park. Bin complete
    // triangles, with the same order and normals within each tile.
    const colored = ({ pos, col, end }, mat) => {
      const cells = new Map();
      const keyAt = i => Math.floor((pos[i]+160)/320)*100003 + Math.floor((pos[i+2]+160)/320);
      for (let i=0; i<end; i+=9) {
        const key = keyAt(i);
        if (!cells.has(key)) cells.set(key,{size:0,offset:0});
        cells.get(key).size += 9;
      }
      for (const cell of cells.values()) {
        cell.xyz = new Float32Array(cell.size);
        cell.rgb = new Uint8Array(cell.size);
      }
      for (let i=0; i<end; i+=9) {
        const cell = cells.get(keyAt(i));
        for (let j=i; j<i+9; j++) {
          cell.xyz[cell.offset] = pos[j];
          cell.rgb[cell.offset++] = Math.round(col[j]*255);
        }
      }
      for (const {xyz,rgb} of cells.values()) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position',new THREE.BufferAttribute(xyz,3));
        geo.setAttribute('color',new THREE.BufferAttribute(rgb,3,true));
        geo.computeVertexNormals();
        const m = new THREE.Mesh(geo,mat);
        m.userData.roadBatch = m.receiveShadow = true;
        this.root.add(m);
      }
    };
    colored(curbs, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
    colored(paint, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  }

  indexStreets() {
    this.streets ||= this.data.roads.filter((r) => r.t === 'road').map((r) => ({ p: toPts(r.p), d: r.w / 2 }));
  }

  /** Is this spot on a carriageway or within pad metres of one? */
  onRoad(x, z, pad = 0.8) {
    this.indexStreets();
    return this.streets.some(({ p, d }) => { for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], [bx, bz] = p[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(ax + dx * t - x, az + dz * t - z) < d + pad) return true; } return false; });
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
      // Caruth's main steps have a separate curved stone forecourt.
      if (a.p[0]===197.2 && a.p[1]===304.7) continue;
      if (a.p[0]===149.8 && a.p[1]===294.7) continue;
      // The pale court below Dallas Hall has its own limestone paving.
      if (Math.abs(cx + 15) < 5 && cz > 38 && cz < 63) continue;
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
    const v = L.px[(iz * L.w + ix) * L.st] / 255;
    return v > 0.75 ? v : 0; // only mapped lawn counts
  }
  findNamed(name) { return this.named.find((n) => n.name === name); }
}

// The map is bundled into the JS so the game also works from a plain file:// double-click.
export async function loadWorldData(onProgress) {
  const [data] = await Promise.all([loadSurvey(worldUrl), loadPeople(), loadHorses()]);
  onProgress?.(1);
  return data;
}
