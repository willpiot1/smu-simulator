import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pointInPoly, toPts, rng } from './world.js';
import { mat } from './characters.js';
import { Buf, stairFlight } from './buildings.js';
import { terrainHeight, terrainUnder } from './terrain.js';

const WHITE = '#f1eee4';

function mesh(geo, hex, shadow = true) {
  const m = new THREE.Mesh(geo, typeof hex === 'string' ? mat(hex) : hex);
  m.castShadow = shadow; m.receiveShadow = true;
  return m;
}
function bbox(pts) {
  let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
  for (const [x, z] of pts) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
  return { minx, maxx, minz, maxz, w: maxx - minx, d: maxz - minz, cx: (minx + maxx) / 2, cz: (minz + maxz) / 2 };
}
function rayToPoly(cx, cz, dx, dz, pts) {
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, az] = pts[j], [bx, bz] = pts[i];
    const ex = bx - ax, ez = bz - az;
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((ax - cx) * ez - (az - cz) * ex) / den;
    const u = ((ax - cx) * dz - (az - cz) * dx) / den;
    if (t > 0 && u >= 0 && u <= 1) best = Math.min(best, t);
  }
  return best;
}

export class Landmarks {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.anim = [];
    this.lampHeads = null;
    this.checkpoints = [];
    this.stairBuf = new Buf(false);
  }

  build() {
    this.dallasHall();
    this.perkinsChapel();
    this.cupola('Fondren Library', 3.2);
    this.cupola('McFarlin Memorial Auditorium', 2.6);
    // columned fronts facing the Main Quad (centre line x ~ -16)
    this.portico('Fondren Library', [-16, 120], 6, 10.5);
    this.portico('McFarlin Memorial Auditorium', [-16, 140], 6, 11.5);
    this.portico('Perkins Chapel', [-129, 480], 4, 7.5);
    this.freedomHall();
    this.moodyDome();
    this.stadium();
    this.flagpole();
    this.boulevard();
    this.fountains();
    this.sculptures();
    this.trees();
    this.lamps();
    this.zones();
    this.makeCheckpoints();
    if (this.stairBuf.pos.length) this.group.add(this.stairBuf.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })));
  }

  // ---------- Dallas Hall: rotunda dome + Ionic portico facing south down Bishop Blvd ----------
  dallasHall() {
    const b = this.world.findNamed('Dallas Hall');
    if (!b) return;
    const bb = bbox(b.pts), h = b.h;
    const g = new THREE.Group();
    const r = Math.min(9, Math.min(bb.w, bb.d) * 0.3);
    const cx = bb.cx, cz = bb.cz;
    const drum = mesh(new THREE.CylinderGeometry(r, r, 4.5, 28), WHITE);
    drum.position.set(cx, h + 2.25, cz);
    // drum columns
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const c = mesh(new THREE.CylinderGeometry(0.28, 0.28, 4.2, 8), '#ffffff');
      c.position.set(cx + Math.cos(a) * (r + 0.4), h + 2.2, cz + Math.sin(a) * (r + 0.4));
      g.add(c);
    }
    const ring = mesh(new THREE.CylinderGeometry(r + 0.8, r + 0.8, 0.6, 28), WHITE);
    ring.position.set(cx, h + 4.6, cz);
    const domeGeo = new THREE.SphereGeometry(r * 0.98, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    domeGeo.scale(1, 0.72, 1);
    const dome = mesh(domeGeo, new THREE.MeshStandardMaterial({ color: '#86b5a3', roughness: 0.55, metalness: 0.25 }));
    dome.position.set(cx, h + 4.9, cz);
    const lantern = mesh(new THREE.CylinderGeometry(1.4, 1.5, 2.6, 10), WHITE);
    lantern.position.set(cx, h + 4.9 + r * 0.7 + 1.2, cz);
    const cap = mesh(new THREE.SphereGeometry(1.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#86b5a3', roughness: 0.55, metalness: 0.25 }));
    cap.position.set(cx, h + 4.9 + r * 0.7 + 2.5, cz);
    g.add(drum, ring, dome, lantern, cap);

    this.group.add(g);
    // Six-column portico on the south face, up on a podium with a broad flight of steps
    const faceZ = bb.maxz;
    const colH = h - 1.9 - b.floor - 1.6;
    const front = this.portico('Dallas Hall', [cx, faceZ + 80], 6, colH, { depth: 5.5, spacing: 3.1, colR: 0.6, stairs: 0.46 });
    const depth = 5.5;
    this.dallasHallFront = new THREE.Vector3(cx, 0, (front?.z ?? faceZ + depth) + 14);
    this.dallasHallTop = new THREE.Vector3(cx, h + 12, cz);
  }

  // ---------- Perkins Chapel: white steeple ----------
  perkinsChapel() {
    const b = this.world.findNamed('Perkins Chapel');
    if (!b) return;
    const bb = bbox(b.pts), h = b.h;
    // steeple at the north end (facing the quad)
    const x = bb.cx, z = bb.minz + 4;
    const g = new THREE.Group();
    const base = mesh(new THREE.BoxGeometry(5, 7, 5), WHITE); base.position.set(x, h + 3.5, z);
    const belfry = mesh(new THREE.BoxGeometry(4, 4, 4), '#ffffff'); belfry.position.set(x, h + 9, z);
    const oct = mesh(new THREE.CylinderGeometry(1.8, 2.1, 4, 8), WHITE); oct.position.set(x, h + 13, z);
    const spire = mesh(new THREE.ConeGeometry(1.8, 13, 8), '#ffffff'); spire.position.set(x, h + 21.5, z);
    const cross1 = mesh(new THREE.BoxGeometry(0.2, 1.8, 0.2), '#d9b44a'); cross1.position.set(x, h + 28.8, z);
    const cross2 = mesh(new THREE.BoxGeometry(1.0, 0.2, 0.2), '#d9b44a'); cross2.position.set(x, h + 29.1, z);
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const louver = mesh(new THREE.BoxGeometry(dx ? 0.1 : 1.6, 2.4, dz ? 0.1 : 1.6), '#3a3f47', false);
      louver.position.set(x + dx * 2.02, h + 9, z + dz * 2.02);
      g.add(louver);
    }
    g.add(base, belfry, oct, spire, cross1, cross2);
    this.group.add(g);
  }

  cupola(name, r) {
    const b = this.world.findNamed(name);
    if (!b) return;
    const bb = bbox(b.pts), h = b.h;
    const x = bb.cx, z = bb.cz;
    if (!pointInPoly(x, z, b.pts)) return;
    const base = mesh(new THREE.BoxGeometry(r * 2.4, 2.4, r * 2.4), WHITE); base.position.set(x, h + 1.9, z);
    const drum = mesh(new THREE.CylinderGeometry(r, r, 2.8, 8), '#ffffff'); drum.position.set(x, h + 4.5, z);
    const domeGeo = new THREE.SphereGeometry(r * 1.05, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const dome = mesh(domeGeo, '#6f8f86'); dome.position.set(x, h + 5.9, z);
    const finial = mesh(new THREE.ConeGeometry(0.25, 1.6, 6), '#d9b44a'); finial.position.set(x, h + 6.9 + r, z);
    this.group.add(base, drum, dome, finial);
  }

  /** Temple-front portico on the footprint edge that faces `toward`: podium at first-floor level + steps down to the ground. */
  portico(name, toward, n, colH, opts = {}) {
    const b = this.world.findNamed(name);
    if (!b) return null;
    const pts = b.pts;
    let best = null, bd = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 14) continue;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const d = Math.hypot(mx - toward[0], mz - toward[1]);
      if (d < bd) { bd = d; best = { ax, az, bx, bz, L, mx, mz }; }
    }
    if (!best) return null;
    const { ax, az, bx, bz, L, mx, mz } = best;
    const dx = (bx - ax) / L, dz = (bz - az) / L;
    let nx = -dz, nz = dx;
    if ((toward[0] - mx) * nx + (toward[1] - mz) * nz < 0) { nx = -nx; nz = -nz; }
    const depth = opts.depth ?? 4.6, colR = opts.colR ?? 0.46;
    const spacing = opts.spacing ?? Math.min(3.2, (L * 0.6) / (n - 1)), width = (n - 1) * spacing + 2.6;
    const F = b.floor ?? terrainHeight(mx, mz) + 1.1;
    const front = depth + 0.75; // podium edge
    const G = terrainHeight(mx + nx * (front + 1), mz + nz * (front + 1));
    const g = new THREE.Group();
    g.position.set(mx, F, mz);
    g.rotation.y = Math.atan2(nx, nz); // local +z = outward, local x = along facade
    const podH = Math.max(0.6, F - Math.min(G, terrainHeight(mx, mz)) + 0.5);
    const podium = mesh(new THREE.BoxGeometry(width + 2, podH, front), '#e3ddcf');
    podium.position.set(0, -podH / 2, front / 2);
    g.add(podium);
    for (let i = 0; i < n; i++) {
      const x = -((n - 1) * spacing) / 2 + i * spacing;
      const col = mesh(new THREE.CylinderGeometry(colR * 0.86, colR, colH, 16), '#ffffff');
      col.position.set(x, colH / 2, depth - 0.3);
      const base = mesh(new THREE.BoxGeometry(colR * 2.6, 0.3, colR * 2.6), '#f3efe6');
      base.position.set(x, 0.15, depth - 0.3);
      const capital = mesh(new THREE.BoxGeometry(colR * 2.6, 0.45, colR * 2.6), '#f3efe6');
      capital.position.set(x, colH + 0.2, depth - 0.3);
      g.add(col, base, capital);
      const sgn = nx * -dz + nz * dx >= 0 ? 1 : -1; // local x maps to +/- the edge direction
      const wx = mx + nx * (depth - 0.3) + dx * x * sgn, wz = mz + nz * (depth - 0.3) + dz * x * sgn;
      this.world.addCircleCollider(wx, wz, colR + 0.15, F + colH);
    }
    const ent = mesh(new THREE.BoxGeometry(width, 1.3, depth + 0.2), '#f3efe6');
    ent.position.set(0, colH + 1.05, depth / 2);
    g.add(ent);
    const tri = new THREE.Shape();
    tri.moveTo(-width / 2 - 0.2, 0); tri.lineTo(width / 2 + 0.2, 0); tri.lineTo(0, width * 0.2); tri.lineTo(-width / 2 - 0.2, 0);
    const ped = mesh(new THREE.ExtrudeGeometry(tri, { depth: depth + 0.2, bevelEnabled: false }), '#f3efe6');
    ped.position.set(0, colH + 1.7, -0.1);
    g.add(ped);
    const roof = mesh(new THREE.ExtrudeGeometry(tri, { depth: depth + 0.4, bevelEnabled: false }), '#6d7576');
    roof.scale.set(1.03, 1.05, 1); roof.position.set(0, colH + 1.8, -0.2);
    g.add(roof);
    this.group.add(g);
    // walkable podium + steps down to the lawn
    const t = [dx, dz], nn = [nx, nz];
    const halfP = (width + 2) / 2;
    const corners = [[-halfP, 0], [halfP, 0], [halfP, front], [-halfP, front]].map(([u, d]) => [mx + dx * u + nx * d, mz + dz * u + nz * d]);
    const xs = corners.map((c) => c[0]), zs = corners.map((c) => c[1]);
    this.world.addHeightPatch(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), (x, z) => {
      const u = (x - mx) * dx + (z - mz) * dz, d = (x - mx) * nx + (z - mz) * nz;
      return Math.abs(u) <= halfP && d >= -0.2 && d <= front ? F : null;
    });
    stairFlight(this.world, this.stairBuf, [mx + nx * front, mz + nz * front], t, nn, width * (opts.stairs ?? 0.38), F, 0, 'georgian');
    return { x: mx + nx * front, z: mz + nz * front };
  }

  /** Bush Center's Freedom Hall: a tall limestone-and-glass lantern rising from the middle. */
  freedomHall() {
    const b = this.world.findNamed('George W. Bush Presidential Center');
    if (!b) return;
    const bb = bbox(b.pts);
    const x = bb.cx, z = bb.cz, h = b.h;
    const s = Math.min(22, Math.min(bb.w, bb.d) * 0.3);
    const base = mesh(new THREE.BoxGeometry(s, 9, s), '#dccfb2');
    base.position.set(x, h + 4.5, z);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(s - 1.2, 3.2, s - 1.2), new THREE.MeshStandardMaterial({ color: '#9fb8c8', roughness: 0.08, metalness: 0.6, emissive: '#fff3d6', emissiveIntensity: 0 }));
    glass.position.set(x, h + 10.6, z);
    this.lanternGlass = glass.material;
    const lid = mesh(new THREE.BoxGeometry(s + 0.6, 0.7, s + 0.6), '#e2d6bb');
    lid.position.set(x, h + 12.5, z);
    this.group.add(base, glass, lid);
  }

  moodyDome() {
    const b = this.world.findNamed('Moody Coliseum');
    if (!b) return;
    const bb = bbox(b.pts);
    const r = Math.min(bb.w, bb.d) * 0.42;
    const g = new THREE.SphereGeometry(r, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    g.scale(1, 0.18, 1);
    const m = mesh(g, '#cfd3d6');
    m.position.set(bb.cx, b.h, bb.cz);
    this.group.add(m);
  }

  // ---------- Gerald J. Ford Stadium: walkable seating bowl + field ----------
  stadium() {
    const st = this.world.stadiumArea;
    if (!st) return;
    const pts = st.pts;
    let cx = 0, cz = 0;
    for (const [x, z] of pts) { cx += x; cz += z; }
    cx /= pts.length; cz /= pts.length;
    // principal axis
    let sxx = 0, szz = 0, sxz = 0;
    for (const [x, z] of pts) { sxx += (x - cx) ** 2; szz += (z - cz) ** 2; sxz += (x - cx) * (z - cz); }
    const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz); // long axis angle in x/z
    const ax = Math.cos(ang), az = Math.sin(ang);
    const INNER = 0.58, TOP = 17, ROWS = 16;
    const base = st.level ?? terrainHeight(cx, cz);
    const openDir = [0, -1]; // open (north) end, closed off by the end-zone complex
    const isGap = (dx, dz) => { const l = Math.hypot(dx, dz) || 1; return (dx / l) * openDir[0] + (dz / l) * openDir[1] > 0.8; };

    const seat = [], riser = [], back = [];
    const quad = (arr, a, b, c, d) => arr.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % pts.length];
      const mx = (p0[0] + p1[0]) / 2 - cx, mz = (p0[1] + p1[1]) / 2 - cz;
      if (isGap(mx, mz)) continue;
      for (let r = 0; r < ROWS; r++) {
        const s0 = INNER + ((1 - INNER) * r) / ROWS, s1 = INNER + ((1 - INNER) * (r + 1)) / ROWS;
        const y = base + 1.2 + ((TOP - 1.2) * (r + 1)) / ROWS, yPrev = base + 1.2 + ((TOP - 1.2) * r) / ROWS;
        const P = (p, s, yy) => [cx + (p[0] - cx) * s, yy, cz + (p[1] - cz) * s];
        quad(seat, P(p0, s0, y), P(p1, s0, y), P(p1, s1, y), P(p0, s1, y));
        quad(riser, P(p0, s0, yPrev), P(p1, s0, yPrev), P(p1, s0, y), P(p0, s0, y));
      }
      const P = (p, yy) => [p[0], yy, p[1]];
      const top = base + TOP + 2;
      quad(back, P(p0, base - 6), P(p1, base - 6), P(p1, top), P(p0, top));
      quad(back, P(p0, top), P(p1, top), [cx + (p1[0] - cx) * 0.985, top, cz + (p1[1] - cz) * 0.985], [cx + (p0[0] - cx) * 0.985, top, cz + (p0[1] - cz) * 0.985]);
    }
    const mk = (arr, hex) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: hex, side: THREE.DoubleSide }));
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
    };
    mk(seat, '#8f2a35');
    mk(riser, '#b8263c');
    mk(back, '#cbb895');

    // field
    const fieldLen = 110, fieldW = 49;
    const tex = fieldTexture();
    const fg = new THREE.PlaneGeometry(fieldLen + 8, fieldW + 8);
    fg.rotateX(-Math.PI / 2);
    const field = new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ map: tex }));
    field.rotation.y = -ang;
    field.position.set(cx, base + 0.13, cz);
    field.receiveShadow = true;
    this.group.add(field);

    // light towers
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const lx = cx + ax * u * 70 - az * v * 52, lz = cz + az * u * 70 + ax * v * 52;
      if (isGap(lx - cx, lz - cz)) continue;
      const pole = mesh(new THREE.CylinderGeometry(0.5, 0.8, 40, 8), '#9aa0a6');
      pole.position.set(lx, base + 20, lz);
      const bank = mesh(new THREE.BoxGeometry(6, 3, 0.8), '#e8e8e8');
      bank.position.set(lx, base + 41, lz);
      bank.lookAt(cx, base + 41, cz);
      this.group.add(pole, bank);
    }

    const world = this.world;
    const sb = bbox(pts);
    world.heightFns.push((x, z) => {
      if (x < sb.minx || x > sb.maxx || z < sb.minz || z > sb.maxz) return -Infinity;
      const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (d < 1) return -Infinity;
      if (isGap(dx, dz)) return -Infinity;
      const D = rayToPoly(cx, cz, dx / d, dz / d, pts);
      if (!isFinite(D)) return -Infinity;
      const s = d / D;
      if (s < INNER || s > 1) return -Infinity;
      const r = Math.min(ROWS - 1, Math.floor(((s - INNER) / (1 - INNER)) * ROWS));
      return base + 1.2 + ((TOP - 1.2) * (r + 1)) / ROWS;
    });
    // inner retaining wall is handled by step-height; mark name for HUD
    let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
    for (const [x, z] of pts) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
    world.named.push({ name: st.name || 'Gerald J. Ford Stadium', pts, area: true, minx, maxx, minz, maxz });
    this.stadiumCenter = new THREE.Vector3(cx, base, cz);
  }

  // ---------- Flagpole with a waving Texas flag ----------
  flagpole() {
    const p = this.world.data.pois.find((q) => q.t === 'flagpole');
    if (!p) return;
    const gy = terrainUnder(circlePts(p.x, p.z, 2.4)).max;
    const pole = mesh(new THREE.CylinderGeometry(0.12, 0.2, 22, 8), '#e8e8e8');
    pole.position.set(p.x, gy + 11, p.z);
    const ball = mesh(new THREE.SphereGeometry(0.3, 8, 6), '#d9b44a');
    ball.position.set(p.x, gy + 22.2, p.z);
    const base = mesh(new THREE.CylinderGeometry(2.2, 2.4, 1.2, 16), '#d3cab7');
    base.position.set(p.x, gy - 0.35, p.z);
    this.group.add(pole, ball, base);
    this.world.addCircleCollider(p.x, p.z, 0.35);
    const mkFlag = (y, tex) => {
      const geo = new THREE.PlaneGeometry(4.2, 2.6, 16, 6);
      geo.translate(2.1, 0, 0);
      const flag = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
      flag.position.set(p.x + 0.15, gy + y, p.z);
      flag.castShadow = true;
      const base0 = geo.attributes.position.array.slice();
      this.group.add(flag);
      this.anim.push((t) => {
        const a = geo.attributes.position.array;
        for (let i = 0; i < a.length; i += 3) {
          const x = base0[i];
          a[i + 2] = Math.sin(x * 1.4 - t * 5 + y) * 0.22 * (x / 4.2);
          a[i + 1] = base0[i + 1] - (x / 4.2) * 0.15;
        }
        geo.attributes.position.needsUpdate = true;
        geo.computeVertexNormals();
      });
    };
    mkFlag(20.4, usFlag());
    mkFlag(17.2, texasFlag());
    this.flagPos = new THREE.Vector3(p.x, 0, p.z);
  }

  // ---------- The Boulevard: tailgate tents along Bishop Blvd ----------
  boulevard() {
    const segs = this.world.data.roads.filter((r) => r.n === 'Bishop Boulevard').map((r) => toPts(r.p));
    // centerline x as a function of z for 280 < z < 480
    const xAt = (z) => {
      let best = null, bd = Infinity;
      for (const p of segs) for (let i = 1; i < p.length; i++) {
        const [ax, az] = p[i - 1], [bx, bz] = p[i];
        if ((z - az) * (z - bz) > 0) continue;
        const t = (z - az) / (bz - az || 1), x = ax + (bx - ax) * t;
        const d = Math.abs(t - 0.5);
        if (d < bd) { bd = d; best = x; }
      }
      return best ?? -35;
    };
    const R = rng(2024);
    const colors = ['#c8102e', '#354ca1', '#f4f4f0', '#c8102e', '#354ca1'];
    const canopyParts = {}, legParts = [], tableParts = [];
    const zone = [];
    for (let z = 292; z < 470; z += 8.5) {
      const xc = xAt(z);
      for (const side of [-1, 1]) {
        if (R() < 0.15) continue;
        const x = xc + side * (14 + R() * 6), zz = z + (R() - 0.5) * 2;
        const c = colors[Math.floor(R() * colors.length)];
        const cg = new THREE.ConeGeometry(2.4, 1.0, 4, 1);
        cg.rotateY(Math.PI / 4);
        const ty = terrainHeight(x, zz);
        cg.translate(x, ty + 3.0, zz);
        (canopyParts[c] ||= []).push(cg);
        for (const [dx, dz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) {
          const lg = new THREE.CylinderGeometry(0.04, 0.04, 2.5, 4);
          lg.translate(x + dx, terrainHeight(x + dx, zz + dz) + 1.25, zz + dz);
          legParts.push(lg);
        }
        const tg = new THREE.BoxGeometry(1.8, 0.08, 0.8);
        tg.translate(x, ty + 0.8, zz);
        tableParts.push(tg);
        this.world.addCircleCollider(x, zz, 0.9, ty + 1.0);
      }
      zone.push([xc, z]);
    }
    for (const [c, parts] of Object.entries(canopyParts)) this.group.add(mesh(mergeGeometries(parts), c));
    this.group.add(mesh(mergeGeometries(legParts), '#cfcfcf'));
    this.group.add(mesh(mergeGeometries(tableParts), '#f4f4f0'));
    const L = zone.map(([x, z]) => [x - 26, z]), Rr = zone.map(([x, z]) => [x + 26, z]).reverse();
    this.boulevardZone = L.concat(Rr);
    this.boulevardMid = new THREE.Vector3(xAt(380), 0, 380);
  }

  fountains() {
    const jets = [];
    for (const p of this.world.data.pois) {
      if (p.t !== 'fountain') continue;
      if (!this.world.inCampus(p.x, p.z)) continue;
      const area = this.world.data.areas.find((a) => a.t === 'water' && a.n === p.n);
      let r = 3.2, wy;
      if (area) {
        const ap = toPts(area.p), bb = bbox(ap);
        r = Math.max(2.5, Math.min(bb.w, bb.d) / 2);
        wy = terrainUnder(ap).max + 0.12;
      } else {
        wy = terrainUnder(circlePts(p.x, p.z, r)).max + 0.35;
        const water = mesh(new THREE.CircleGeometry(r, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3f86b0', roughness: 0.08, metalness: 0.1 }), false);
        water.position.set(p.x, wy, p.z);
        this.group.add(water);
      }
      const rim = mesh(new THREE.CylinderGeometry(r + 0.35, r + 0.45, 1.6, 32, 1, true), '#e3dccb');
      rim.position.set(p.x, wy - 0.55, p.z);
      const lip = mesh(new THREE.TorusGeometry(r + 0.2, 0.25, 6, 32).rotateX(Math.PI / 2), '#ece6d8');
      lip.position.set(p.x, wy + 0.22, p.z);
      this.group.add(lip);
      this.group.add(rim);
      const jet = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3.2, 10, 1, true), new THREE.MeshLambertMaterial({ color: '#e8f4ff', transparent: true, opacity: 0.55, emissive: '#6d8db0', emissiveIntensity: 0.2 }));
      jet.position.set(p.x, wy + 1.6, p.z);
      jet.rotation.x = Math.PI;
      this.group.add(jet);
      jets.push(jet);
      this.world.addCircleCollider(p.x, p.z, r + 0.3, wy + 0.45);
      if (p.n && p.n !== 'Fountain') {
        this.world.named.unshift({ name: p.n, pts: circlePts(p.x, p.z, r + 4), zone: true, minx: p.x - r - 4, maxx: p.x + r + 4, minz: p.z - r - 4, maxz: p.z + r + 4 });
      }
    }
    this.anim.push((t) => jets.forEach((j, i) => { j.scale.y = 1 + Math.sin(t * 6 + i) * 0.08; }));
  }

  sculptures() {
    const R = rng(5);
    for (const p of this.world.data.pois) {
      if (p.t !== 'art') continue;
      const g = new THREE.Group();
      const plinth = mesh(new THREE.BoxGeometry(1.4, 0.6, 1.4), '#d8d2c4');
      plinth.position.y = 0.3;
      g.add(plinth);
      const bronze = new THREE.MeshPhongMaterial({ color: '#5e4a35', shininess: 60, specular: '#a08060' });
      if (p.n === 'Wave') {
        for (let i = 0; i < 9; i++) {
          const bar = mesh(new THREE.BoxGeometry(0.25, 0.25, 5), '#c9ccd0');
          bar.position.set(-2 + i * 0.5, 1.2, 0);
          g.add(bar);
          this.anim.push((t) => { bar.rotation.x = Math.sin(t * 0.8 + i * 0.6) * 0.6; });
        }
      } else {
        for (let k = 0; k < 3; k++) {
          const geo = [new THREE.TorusGeometry(0.5, 0.18, 8, 16), new THREE.IcosahedronGeometry(0.55, 0), new THREE.CapsuleGeometry(0.25, 0.8, 4, 8)][Math.floor(R() * 3)];
          const m = mesh(geo, bronze);
          m.position.set((R() - 0.5) * 0.6, 1.0 + k * 0.6, (R() - 0.5) * 0.6);
          m.rotation.set(R() * 3, R() * 3, R() * 3);
          g.add(m);
        }
      }
      const sy = terrainHeight(p.x, p.z);
      g.position.set(p.x, sy, p.z);
      this.group.add(g);
      this.world.addCircleCollider(p.x, p.z, 0.9, sy + 2.5);
      if (p.n && p.n !== 'Sculpture') this.world.named.unshift({ name: p.n, sub: p.s ? `Sculpture · ${p.s}` : 'Sculpture', pts: circlePts(p.x, p.z, 3.5), zone: true, minx: p.x - 3.5, maxx: p.x + 3.5, minz: p.z - 3.5, maxz: p.z + 3.5 });
    }
  }

  // ---------- trees: one per crown detected in the aerial photo (tools/build_imagery.py) ----------
  trees() {
    const w = this.world, R = rng(1911);
    const T = w.data.trees, list = [], stride = w.data.treeFormat === 'x,z,r,h' ? 4 : 3;
    for (let i = 0; i < T.length; i += stride) {
      const [x, z, r] = [T[i], T[i + 1], T[i + 2]];
      const mh = stride === 4 ? T[i + 3] : 0; // lidar canopy height (0 = unknown)
      if (w.solidAt(x, terrainHeight(x, z) + 2, z)) continue;
      list.push([x, z, r, mh]);
    }
    // live-oak style crown: several lumpy clusters on a short trunk (unit crown radius ~1)
    const crownGeo = (detail) => {
      const parts = [];
      const RR = rng(detail + 3);
      const blobs = detail ? [[0, 0, 0, 0.74], [0.48, -0.1, 0.18, 0.56], [-0.46, -0.06, -0.14, 0.58], [0.1, 0.16, -0.48, 0.52], [-0.16, 0.1, 0.48, 0.52], [0.05, 0.42, 0.02, 0.45]]
        : [[0, 0, 0, 0.85], [0.35, -0.05, 0.1, 0.6], [-0.35, 0, -0.1, 0.6]];
      for (const [bx, by, bz, br] of blobs) {
        const g = new THREE.IcosahedronGeometry(br, detail ? 2 : 1);
        const p = g.attributes.position, nrm = g.attributes.normal;
        const col = new Float32Array(p.count * 3);
        for (let k = 0; k < p.count; k++) {
          // lumpy, slightly flattened, with radial (soft) normals kept from the sphere
          const x = p.getX(k), y = p.getY(k), z = p.getZ(k);
          const f = 1 + Math.sin(x * 9.1 + RR() * 0.6) * 0.06 + Math.sin(z * 8.3 + y * 7.7) * 0.06 + (RR() - 0.5) * 0.05;
          const X = x * f + bx, Y = y * f * 0.78 + by, Z = z * f + bz;
          p.setXYZ(k, X, Y, Z);
          const shade = 0.72 + 0.5 * THREE.MathUtils.clamp((Y + 0.7) / 1.4, 0, 1); // darker underneath
          col[k * 3] = col[k * 3 + 1] = col[k * 3 + 2] = shade;
          void nrm;
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        parts.push(g);
      }
      return mergeGeometries(parts);
    };
    const trunkGeo = new THREE.CylinderGeometry(0.06, 0.1, 1, 6); trunkGeo.translate(0, 0.5, 0);
    const crownHi = crownGeo(1), crownLo = crownGeo(0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#4d3f33', roughness: 0.95 });
    const crownMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, vertexColors: true, map: leafTexture() });
    const greens = ['#5f8a3d', '#6b9445', '#557f37', '#749c4c', '#4d7632', '#7b9147'].map((c) => new THREE.Color(c));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
    const tiles = new Map();
    for (const tr of list) {
      const k = Math.floor(tr[0] / 160) + ',' + Math.floor(tr[1] / 160);
      if (!tiles.has(k)) tiles.set(k, []);
      tiles.get(k).push(tr);
    }
    this.treeTiles = [];
    for (const group of tiles.values()) {
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, group.length);
      const hi = new THREE.InstancedMesh(crownHi, crownMat, group.length);
      const lo = new THREE.InstancedMesh(crownLo, crownMat, group.length);
      let cx = 0, cz = 0;
      group.forEach(([x, z, r, mh], i) => {
        cx += x; cz += z;
        const crownR = Math.max(1.8, r);
        // measured canopy top where lidar has it; crown depth limited so short trees stay short
        const height = mh > 0 ? mh : Math.min(16, 3.2 + crownR * 1.25 + R() * 2);
        const crownV = mh > 0 ? Math.min(crownR, Math.max(1.1, (height - 1.6) / 2.1)) : crownR;
        const trunkH = Math.max(1.4, height - crownV * 1.3);
        e.set(0, R() * Math.PI * 2, 0); q.setFromEuler(e);
        const ty = terrainHeight(x, z);
        sc.set(Math.max(2.2, crownR * 0.55), trunkH + 0.4, Math.max(2.2, crownR * 0.55)); pos.set(x, ty - 0.4, z);
        m4.compose(pos, q, sc); trunks.setMatrixAt(i, m4);
        sc.set(crownR, crownV, crownR); pos.set(x, ty + trunkH + crownV * 0.25, z);
        m4.compose(pos, q, sc); hi.setMatrixAt(i, m4); lo.setMatrixAt(i, m4);
        const c = greens[Math.floor(R() * greens.length)].clone().offsetHSL((R() - 0.5) * 0.02, 0, (R() - 0.5) * 0.05);
        hi.setColorAt(i, c); lo.setColorAt(i, c);
        w.addCircleCollider(x, z, 0.08 * Math.max(2.2, crownR * 0.55) + 0.15, ty + 6);
      });
      for (const m of [trunks, hi, lo]) { m.computeBoundingSphere(); m.castShadow = true; m.receiveShadow = true; }
      lo.visible = false;
      this.group.add(trunks, hi, lo);
      this.treeTiles.push({ x: cx / group.length, z: cz / group.length, hi, lo });
    }
    this.treeCount = list.length;
  }

  /** Swap distant tree tiles to the low-poly crowns. */
  updateTreeLOD(cam) {
    for (const t of this.treeTiles || []) {
      const far = Math.hypot(t.x - cam.x, t.z - cam.z) > 260;
      t.hi.visible = !far; t.lo.visible = far;
    }
  }

  lamps() {
    const w = this.world, R = rng(8);
    const spots = [];
    for (const r of w.data.roads) {
      if (r.t !== 'foot') continue;
      const p = toPts(r.p);
      if (!p.some(([x, z]) => w.inCampus(x, z))) continue;
      let acc = R() * 34;
      for (let i = 1; i < p.length; i++) {
        const [ax, az] = p[i - 1], [bx, bz] = p[i];
        const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
        for (let s = 34 - acc; s < L; s += 34) {
          const x = ax + dx * s - dz * (r.w / 2 + 0.5), z = az + dz * s + dx * (r.w / 2 + 0.5);
          if (!w.solidAt(x, terrainHeight(x, z) + 1, z)) spots.push([x, z]);
        }
        acc = (acc + L) % 34;
      }
    }
    const poleGeo = new THREE.CylinderGeometry(0.07, 0.1, 4, 6); poleGeo.translate(0, 2, 0);
    const headGeo = new THREE.SphereGeometry(0.28, 8, 6); headGeo.translate(0, 4.15, 0);
    const poles = new THREE.InstancedMesh(poleGeo, mat('#22262c'), spots.length);
    this.lampMat = new THREE.MeshBasicMaterial({ color: '#f3efe4' });
    const heads = new THREE.InstancedMesh(headGeo, this.lampMat, spots.length);
    const m4 = new THREE.Matrix4();
    spots.forEach(([x, z], i) => { const ly = terrainHeight(x, z); m4.makeTranslation(x, ly, z); poles.setMatrixAt(i, m4); heads.setMatrixAt(i, m4); w.addCircleCollider(x, z, 0.15, ly + 4); });
    poles.computeBoundingSphere(); heads.computeBoundingSphere();
    poles.castShadow = true;
    this.group.add(poles, heads);
  }

  zones() {
    const w = this.world;
    w.addZone('Main Quad', [[-75, 70], [35, 70], [35, 272], [-75, 272]]);
    if (this.boulevardZone) w.addZone('The Boulevard', this.boulevardZone);
  }

  makeCheckpoints() {
    const w = this.world;
    const spot = (name, label) => {
      const b = w.findNamed(name);
      if (!b) return null;
      const bb = bbox(b.pts);
      // nearest walkable path node to the footprint's south-facing side
      const i = w.nearestNode(bb.cx, bb.maxz + 6);
      const [x, z] = w.graph.nodes[i];
      return { name: label || name, x, z };
    };
    const list = [
      this.dallasHallFront && { name: 'Dallas Hall', x: this.dallasHallFront.x, z: this.dallasHallFront.z - 6 },
      this.flagPos && { name: 'The Flagpole', x: this.flagPos.x + 5, z: this.flagPos.z + 5 },
      spot('Fondren Library'),
      spot('Hughes-Trigg Student Center', 'Hughes-Trigg'),
      spot('Perkins Chapel'),
      spot('Moody Coliseum'),
      this.stadiumCenter && { name: 'Ford Stadium (50-yard line)', x: this.stadiumCenter.x, z: this.stadiumCenter.z },
      spot('Meadows Museum'),
    ].filter(Boolean);
    this.checkpoints = list;
  }

  update(t, night) {
    for (const f of this.anim) f(t);
    if (this.lampMat) this.lampMat.color.set(night > 0.4 ? '#ffd890' : '#e9e6dc');
    if (this.lanternGlass) this.lanternGlass.emissiveIntensity = night * 1.2;
  }
}

/** Speckled leaf-clump texture that breaks up the crown surface. */
function leafTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#eef4e6'; g.fillRect(0, 0, 256, 256);
  const R = rng(321);
  for (let i = 0; i < 2600; i++) {
    const x = R() * 256, y = R() * 256, r = 2 + R() * 7, v = R();
    g.fillStyle = v < 0.45 ? `rgba(120,140,100,${0.3 + R() * 0.35})` : v < 0.8 ? `rgba(255,255,245,${0.3 + R() * 0.35})` : `rgba(190,210,160,0.5)`;
    g.beginPath(); g.ellipse(x, y, r, r * 0.7, R() * 3, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function circlePts(x, z, r) {
  const out = [];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; out.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); }
  return out;
}

function fieldTexture() {
  const c = document.createElement('canvas');
  c.width = 1180; c.height = 570;
  const g = c.getContext('2d');
  const s = 10; // px per meter, field 118 x 57 incl. border
  g.fillStyle = '#4f8f3a'; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? '#4a8836' : '#55963f'; g.fillRect(40 + i * 45.7, 40, 45.7, 490); }
  // end zones
  g.fillStyle = '#c8102e'; g.fillRect(40, 40, 91, 490);
  g.fillStyle = '#354ca1'; g.fillRect(1049, 40, 91, 490);
  g.fillStyle = '#fff'; g.font = 'bold 64px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.translate(85, 285); g.rotate(-Math.PI / 2); g.fillText('MUSTANGS', 0, 0); g.restore();
  g.save(); g.translate(1095, 285); g.rotate(Math.PI / 2); g.fillText('S M U', 0, 0); g.restore();
  g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(40, 40, 1100, 490);
  for (let y = 0; y <= 100; y += 5) {
    const x = 131 + y * 9.14;
    g.lineWidth = y % 10 === 0 ? 4 : 2;
    g.beginPath(); g.moveTo(x, 40); g.lineTo(x, 530); g.stroke();
    if (y % 10 === 0 && y > 0 && y < 100) {
      g.font = 'bold 26px Inter, sans-serif'; g.fillStyle = '#fff';
      const n = y <= 50 ? y : 100 - y;
      g.fillText(String(n), x, 95); g.fillText(String(n), x, 475);
    }
  }
  // midfield logo
  g.fillStyle = '#c8102e'; g.beginPath(); g.arc(588, 285, 48, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 36px Inter, sans-serif'; g.fillText('SMU', 588, 287);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function usFlag() {
  const c = document.createElement('canvas'); c.width = 380; c.height = 200;
  const g = c.getContext('2d');
  for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#b22234'; g.fillRect(0, (i * 200) / 13, 380, 200 / 13 + 1); }
  g.fillStyle = '#3c3b6e'; g.fillRect(0, 0, 152, 108);
  g.fillStyle = '#fff';
  for (let r = 0; r < 9; r++) for (let k = 0; k < (r % 2 ? 5 : 6); k++) { g.beginPath(); g.arc(13 + k * 25 + (r % 2 ? 12 : 0), 7 + r * 11.5, 3, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function texasFlag() {
  const c = document.createElement('canvas'); c.width = 300; c.height = 200;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(100, 0, 200, 100);
  g.fillStyle = '#bf0a30'; g.fillRect(100, 100, 200, 100);
  g.fillStyle = '#002868'; g.fillRect(0, 0, 100, 200);
  g.fillStyle = '#fff'; g.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 14 : 34, a = -Math.PI / 2 + (i * Math.PI) / 5; g.lineTo(50 + Math.cos(a) * r, 100 + Math.sin(a) * r); }
  g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
