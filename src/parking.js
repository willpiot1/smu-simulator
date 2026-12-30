import * as THREE from 'three';
import { BODIES, carGeometry, paintMaterial, glassMaterial, lampMaterial } from './cars.js';
import { NearInstances } from './planting.js';
import { terrainHeight } from './terrain.js';
import { pointInPoly, toPts, rng } from './world.js';

// Striped stalls and parked cars in the surface lots, laid out from each lot's outline.
const STALL_W = 2.65, STALL_D = 5.5, AISLE = 7.0;
const PAINT = [['#f1f1ee', 24], ['#141518', 20], ['#5b5f64', 16], ['#b3b7bb', 13], ['#1d3a74', 7], ['#8a1220', 8], ['#2e4636', 2], ['#7b6a52', 3], ['#cfc8b6', 3], ['#3b6fa8', 3]];
const KINDS = [[0.30, 'sedan'], [0.42, 'suv'], [0.16, 'pickup'], [0.12, 'hatch']];

export function buildParking(world, group, trees) {
  const R = rng(4711), cars = { sedan: [], suv: [], pickup: [], hatch: [] }, lines = [], V = (x, y, z) => new THREE.Vector3(x, y, z);
  const pick = (T) => { let t = R() * T.reduce((a, q) => a + (typeof q[0] === 'number' ? q[0] : q[1]), 0); for (const q of T) { const w = typeof q[0] === 'number' ? q[0] : q[1]; if ((t -= w) <= 0) return typeof q[0] === 'number' ? q[1] : q[0]; } return T[0][0]; };
  const cell = new Map(), key = (x, z) => Math.floor(x / 12) * 9973 + Math.floor(z / 12);
  const put = (x, z, r) => { const k = key(x, z); (cell.get(k) || cell.set(k, []).get(k)).push([x, z, r]); };
  for (const t of trees) put(t.x ?? t[0], t.z ?? t[1], 1.3);
  for (const r of world.data.roads) { if (r.t !== 'road') continue; const p = toPts(r.p); for (let i = 1; i < p.length; i++) { const L = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); for (let s = 0; s <= L; s += 3) put(p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * s) / L, p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * s) / L, r.w / 2 + 0.6); } }
  const free = (x, z, rad) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [px, pz, r] of cell.get(key(x + a * 12, z + b * 12)) || []) if ((px - x) ** 2 + (pz - z) ** 2 < (r + rad) ** 2) return false; return true; };
  const q = new THREE.Quaternion(), one = V(1, 1, 1), up = new THREE.Matrix4();
  for (const a of world.data.areas) {
    if (a.t !== 'parking') continue;
    const pts = toPts(a.p); let best = 0, th = 0, cx = 0, cz = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], o = pts[(i + 1) % pts.length], l = Math.hypot(o[0] - p[0], o[1] - p[1]); cx += p[0] / pts.length; cz += p[1] / pts.length; if (l > best) { best = l; th = Math.atan2(o[1] - p[1], o[0] - p[0]); } }
    const ux = Math.cos(th), uz = Math.sin(th), vx = -uz, vz = ux; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const [x, z] of pts) { const u = (x - cx) * ux + (z - cz) * uz, v = (x - cx) * vx + (z - cz) * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const at = (u, v) => [cx + u * ux + v * vx, cz + u * uz + v * vz], busy = 0.35 + R() * 0.4;
    // rows: a stall against each edge, then aisle, then back-to-back stalls
    const pitch = 2 * STALL_D + AISLE;
    for (let row = 0; ; row++) {
      const base = v0 + 0.5 + row * pitch; if (base + STALL_D > v1) break;
      for (const [off, dir] of [[0, 1], [STALL_D + AISLE, -1]]) {
        const vm = base + off + STALL_D / 2; if (vm + STALL_D / 2 > v1 + 0.4) continue;
        for (let u = u0 + 1.2 + STALL_W / 2; u < u1 - 1.2 - STALL_W / 2; u += STALL_W) {
          let ok = true; for (const [du, dv] of [[-1.3, -2.6], [1.3, -2.6], [-1.3, 2.6], [1.3, 2.6]]) { const [x, z] = at(u + du, vm + dv); if (!pointInPoly(x, z, pts) || world.solidAt(x, 0.8 + terrainHeight(x, z), z)) { ok = false; break; } }
          const [x, z] = at(u, vm); if (!ok || !free(x, z, 1.9)) continue;
          for (const s of [-1, 1]) { const [lx, lz] = at(u + (s * STALL_W) / 2, vm); lines.push([lx, lz]); lines[lines.length - 1].push(Math.atan2(vx, vz)); }
          if (R() > busy) continue;
          const k = pick(KINDS), B = BODIES[k], flip = R() < 0.16 ? -1 : 1, [px, pz] = at(u + (R() - 0.5) * 0.3, vm + (R() - 0.5) * 0.35 + (B.L > 5.5 ? dir * 0.2 : 0));
          const f = -dir * flip, fx = vx * f, fz = vz * f, h1 = terrainHeight(px + fx * 1.4, pz + fz * 1.4), h0 = terrainHeight(px - fx * 1.4, pz - fz * 1.4);
          q.setFromEuler(new THREE.Euler(-Math.atan2(h1 - h0, 2.8), Math.atan2(fx, fz), 0, 'YXZ'));
          const y = (h0 + h1) / 2 + 0.03; cars[k].push({ m: new THREE.Matrix4().compose(V(px, y, pz), q, one), c: new THREE.Color(pick(PAINT)) });
          for (const s of [-1.35, 0, 1.35]) world.addCircleCollider(px + fx * s, pz + fz * s, 0.95, y + 1.5);
        }
      }
    }
  }
  // The short curbside row south of Bubba's is outside the lot polygons.
  // Use the same pitch as the striping and keep the shops' approach clear.
  if (world.shops) {
    for (const [i,k,colour] of [[-72,'sedan','#424e56'],[-70,'hatch','#c7c2ae'],[-67,'suv','#822627'],[-66,'sedan','#b6bdbe'],[-61,'hatch','#253644']]) {
      const x=-206.59,z=(i+.5)*2.77;
      const west=terrainHeight(x-1.4,z),east=terrainHeight(x+1.4,z);
      const y=(west+east)/2+.104;
      q.setFromEuler(new THREE.Euler(-Math.atan2(west-east,2.8),-Math.PI/2,0,'YXZ'));
      cars[k].push({m:new THREE.Matrix4().compose(V(x,y,z),q,one),c:new THREE.Color(colour)});
      for(const s of [-1.34,0,1.34])world.addCircleCollider(x+s,z,.94,y+1.47);
    }
  }
  const glass = glassMaterial(), dark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 }), plain = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.25 }), darkFar = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25 });
  const lamp = (c, back) => lampMaterial(new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.25, clearcoat: 1 }), back);
  for (const k in cars) {
    const items = cars[k]; if (!items.length) continue;
    const g = carGeometry(BODIES[k]), f = carGeometry(BODIES[k], 0), bare = items.map((t) => ({ m: t.m })), near = 42;
    new NearInstances(group, g.paint, paintMaterial(BODIES[k]), items, { near, far: f.paint, farMat: plain, shadow: true, limit: 230 });
    new NearInstances(group, g.dark, dark, bare, { near, far: f.dark, farMat: darkFar, shadow: true, limit: 230 });
    new NearInstances(group, g.glass, glass, bare, { near }); new NearInstances(group, g.head, lamp('#c8ced2', false), bare, { near }); new NearInstances(group, g.tail, lamp('#8e0a0e', true), bare, { near });
  }
  if (lines.length) {
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.10, STALL_D - 0.3).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#b9b8b2', roughness: 0.9, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), lines.length);
    lines.forEach(([x, z, r], i) => { const dx = Math.sin(r) * 2.6, dz = Math.cos(r) * 2.6, a = terrainHeight(x - dx, z - dz), b = terrainHeight(x + dx, z + dz); q.setFromEuler(new THREE.Euler(-Math.atan2(b - a, 5.2), r, 0, 'YXZ')); m.setMatrixAt(i, up.compose(V(x, (a + b) / 2 + 0.045, z), q, one)); });
    m.userData.fixedBatch = true; m.receiveShadow = true; m.renderOrder = 1; m.material.userData.noAO = true; group.add(m);
  }
  return { cars: Object.values(cars).reduce((a, c) => a + c.length, 0), stalls: lines.length / 2 };
}
