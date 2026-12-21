import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pointInPoly, toPts, rng } from './world.js';
import { mat } from './characters.js';
import { Buf, stairFlight, ashlarMaterial } from './buildings.js';
import { terrainHeight, terrainUnder } from './terrain.js';
import { buildWashburne, washburneClearings } from './washburne.js';

const WHITE = '#f1eee4';
const stdMatCache = new Map();
function stdMat(hex, roughness = 0.78, metalness = 0.04) {
  const key = `${hex}_${roughness}_${metalness}`;
  let m = stdMatCache.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness }); stdMatCache.set(key, m); }
  return m;
}

function mesh(geo, hex, shadow = true, roughness = 0.78, metalness = 0.04) {
  const m = new THREE.Mesh(geo, typeof hex === 'string' ? stdMat(hex, roughness, metalness) : hex);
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
    this.extraAnchors = []; // iconic high points for Spider-Man web-swinging
    this.treeAnchors = [];
    this.nightGlows = []; // materials that illuminate at night
  }

  build() {
    this.dallasHall();
    this.perkinsChapel();
    this.blantonClockTower();
    this.coxBusinessSchool();
    this.cupola('Fondren Library', 3.2);
    this.cupola('McFarlin Memorial Auditorium', 2.6);
    this.cupola('Hyer Hall', 2.1);
    this.cupola('Perkins Hall of Administration', 2.2);
    this.cupola('Armstrong Commons', 1.9, 3.4); // the only cupola on the Residential Commons
    // columned fronts facing the Main Quad (centre line x ~ -16)
    this.fondrenFront();
    this.mcfarlinFront();
    this.portico('Perkins Chapel', [-129, 480], 4, 7.5);
    this.portico('Hughes-Trigg Student Center', [135, 320], 4, 8.2, { minL: 11, depth: 3.6, colR: 0.5, order: 'tuscan', label: 'HUGHES-TRIGG STUDENT CENTER', stairs: 0.36 });
    this.freedomHall();
    this.meadowsLoggia();
    this.moodyDome();
    this.moodyFront();
    this.stadium();
    this.washburne();
    this.flagpole();
    this.boulevard();
    this.mainQuadGardens();
    this.fountains();
    this.sculptures();
    this.statues();
    this.entrances();
    this.perunaMonument();
    this.hpumcTower();
    this.fondrenScienceTower();
    this.trees();
    this.lamps();
    this.benches();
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
    // brick drum (same dark red-brown blend as the hall) under a cream stone cornice
    const drum = mesh(new THREE.CylinderGeometry(r, r, 4.6, 40), '#7a3b2e', true, 0.92);
    drum.position.set(cx, h + 2.3, cz);
    const drumBelt = mesh(new THREE.CylinderGeometry(r + 0.12, r + 0.12, 0.35, 40), '#e3dccb', true, 0.8);
    drumBelt.position.set(cx, h + 0.5, cz);
    g.add(drumBelt);
    const ring = mesh(new THREE.CylinderGeometry(r + 0.85, r + 0.85, 0.65, 40), '#e3dccb', true, 0.7);
    ring.position.set(cx, h + 4.65, cz);
    // stepped rings at the foot of the dome: brick with a stone cap, then copper
    const step1 = mesh(new THREE.CylinderGeometry(r * 0.99, r * 0.99, 0.55, 40), '#7a3b2e', true, 0.92);
    step1.position.set(cx, h + 5.25, cz);
    const step1Cap = mesh(new THREE.CylinderGeometry(r * 0.99 + 0.1, r * 0.99 + 0.1, 0.16, 40), '#e3dccb', true, 0.8);
    step1Cap.position.set(cx, h + 5.58, cz);
    g.add(step1, step1Cap);
    // Classical balustrade ring at the base of the rotunda drum
    const balBase = mesh(new THREE.TorusGeometry(r + 1.05, 0.14, 6, 32).rotateX(Math.PI / 2), WHITE, false, 0.72);
    balBase.position.set(cx, h + 0.75, cz);
    g.add(balBase);
    // weathered verdigris: chalky pale green, barely metallic (reads light even under overcast skies)
    const copperMat = new THREE.MeshStandardMaterial({ color: '#8fbcaa', roughness: 0.62, metalness: 0.08 });
    const copperRibMat = new THREE.MeshStandardMaterial({ color: '#76a592', roughness: 0.6, metalness: 0.1 });
    const domeGeo = new THREE.SphereGeometry(r * 0.98, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    domeGeo.scale(1, 0.72, 1);
    const dome = mesh(domeGeo, copperMat);
    dome.position.set(cx, h + 5.66, cz);
    this.dallasDome = { x: cx, z: cz, y: h + 5.66, r: r * 0.98, eave: h };
    const step2 = mesh(new THREE.CylinderGeometry(r * 0.97, r * 0.99, 0.4, 40), copperMat);
    step2.position.set(cx, h + 5.86, cz);
    g.add(step2);
    // standing-seam copper ribs on the dome
    for (let i = 0; i < 12; i++) {
      const ribGeo = new THREE.TorusGeometry(r * 0.985, 0.075, 5, 20, Math.PI);
      ribGeo.scale(1, 0.72, 1);
      const rib = new THREE.Mesh(ribGeo, copperRibMat);
      rib.position.set(cx, h + 5.66, cz);
      rib.rotation.y = (i / 12) * Math.PI;
      g.add(rib);
    }
    // crown: a low copper curb with ornamental cresting around the wire-glass skylight (no tall lantern)
    const topY = h + 5.66 + r * 0.98 * 0.72;
    const curbR = r * 0.24;
    const curb = mesh(new THREE.CylinderGeometry(curbR, curbR * 1.06, 0.55, 24), copperMat);
    curb.position.set(cx, topY - 0.05, cz);
    const sky = new THREE.Mesh(new THREE.CylinderGeometry(curbR * 0.92, curbR * 0.92, 0.1, 24), new THREE.MeshStandardMaterial({ color: '#3b4a52', roughness: 0.2, metalness: 0.3 }));
    sky.position.set(cx, topY + 0.18, cz);
    const crest = new THREE.Mesh(new THREE.TorusGeometry(curbR, 0.06, 6, 24).rotateX(Math.PI / 2), copperRibMat);
    crest.position.set(cx, topY + 0.32, cz);
    g.add(curb, sky, crest);
    for (let i = 0; i < 16; i++) { // little fleur finials along the cresting
      const a = (i / 16) * Math.PI * 2;
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.32, 5), copperRibMat);
      f.position.set(cx + Math.cos(a) * curbR, topY + 0.5, cz + Math.sin(a) * curbR);
      g.add(f);
    }
    g.add(drum, ring, dome);

    this.group.add(g);
    this.extraAnchors.push(new THREE.Vector3(cx, h + 12, cz));
    // Six-column portico on the south face, up on a podium with a broad flight of steps
    const faceZ = bb.maxz;
    const colH = h - 1.9 - b.floor - 1.6;
    const front = this.portico('Dallas Hall', [cx, faceZ + 80], 6, colH, { depth: 5.5, spacing: 3.1, colR: 0.6, stairs: 0.46, label: 'DALLAS HALL · 1915' });
    const depth = 5.5;
    this.dallasHallFront = new THREE.Vector3(cx, 0, (front?.z ?? faceZ + depth) + 14);
    if (front) this.crapeMyrtles(front.x, front.z, 18.1 * 0.46);
    this.dallasHallTop = new THREE.Vector3(cx, h + 12, cz);
  }

  /** Watermelon-pink crape myrtles flanking the Dallas Hall steps: multi-trunk, smooth tan bark, flower-cluster crowns. */
  crapeMyrtles(fx, fz, half) {
    const spots = [];
    for (const side of [-1, 1]) for (const [ox, oz] of [[3.0, 1.8], [6.4, 4.6]]) spots.push([fx + side * (half + ox), fz + oz]);
    const R = rng(1915);
    const barkMat = stdMat('#b79d7e', 0.7);
    const bloomMat = foliage(new THREE.MeshStandardMaterial({ color: '#d4517f', roughness: 0.8, vertexColors: true, map: leafClusterTexture(), alphaTest: 0.42, alphaToCoverage: true }));
    const leafMat = stdMat('#3f5f2e', 0.9);
    const cards = leafCardGeo();
    for (const [x, z] of spots) {
      if (this.world.solidAt(x, terrainHeight(x, z) + 1, z)) continue;
      const y = terrainHeight(x, z), g = new THREE.Group();
      g.position.set(x, y, z); g.rotation.y = R() * Math.PI * 2;
      for (let k = 0; k < 5; k++) { // trunks fanning out from the base
        const a = (k / 5) * Math.PI * 2 + R() * 0.5, lean = 0.22 + R() * 0.12, L = 3.2 + R() * 0.8;
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.085, L, 6), barkMat);
        t.position.set(Math.cos(a) * Math.sin(lean) * L / 2, Math.cos(lean) * L / 2, Math.sin(a) * Math.sin(lean) * L / 2);
        t.rotation.set(Math.sin(a) * lean, 0, -Math.cos(a) * lean);
        t.castShadow = true;
        g.add(t);
      }
      const inner = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), leafMat);
      inner.scale.set(1.9, 1.15, 1.9); inner.position.y = 3.9;
      const bloom = new THREE.Mesh(cards, bloomMat);
      bloom.scale.set(2.25, 1.6, 2.25); bloom.position.y = 4.0;
      inner.castShadow = bloom.castShadow = true;
      g.add(inner, bloom);
      this.group.add(g);
      this.world.addCircleCollider(x, z, 0.4, y + 3);
    }
  }

  // ---------- Perkins Chapel: white Georgian steeple with clock faces ----------
  perkinsChapel() {
    const b = this.world.findNamed('Perkins Chapel');
    if (!b) return;
    const bb = bbox(b.pts), h = b.h;
    // Wren-style steeple rising behind the north pediment: brick base, balustrade, arched belfry,
    // arched lantern stage, then a slender blue-grey metal spire with a gilded cross
    const e = this.facadeEdge(b, [-129, 480]);
    const x = e ? e.mx - e.nx * 4.6 : bb.cx, z = e ? e.mz - e.nz * 4.6 : bb.minz + 4; // centred behind the portico
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const CREAM = '#f1ece0', TRIM = '#f7f3ea', DARK = '#3a4048';
    const add = (geo, col, y, rough = 0.72, metal = 0.04, shadow = true) => { const m = mesh(geo, col, shadow, rough, metal); m.position.y = y; g.add(m); return m; };
    // brick tower base with a stone cornice
    add(new THREE.BoxGeometry(5.6, 6.0, 5.6), '#7e3a2c', h + 2.6, 0.9);
    add(new THREE.BoxGeometry(6.1, 0.45, 6.1), TRIM, h + 5.6);
    // balustrade
    let y = h + 5.8;
    add(new THREE.BoxGeometry(5.7, 0.22, 5.7), TRIM, y + 0.11);
    const bal = [];
    for (let k = -2.6; k <= 2.61; k += 0.32) bal.push([k, -2.6], [k, 2.6], [-2.6, k], [2.6, k]);
    const balG = new THREE.CylinderGeometry(0.07, 0.09, 0.55, 6);
    const balI = new THREE.InstancedMesh(balG, stdMat(CREAM, 0.72), bal.length);
    const m4 = new THREE.Matrix4();
    bal.forEach(([bx, bz], i) => { m4.makeTranslation(bx, y + 0.5, bz); balI.setMatrixAt(i, m4); });
    balI.castShadow = true;
    g.add(balI);
    for (const [w, d, px, pz] of [[5.5, 0.2, 0, -2.6], [5.5, 0.2, 0, 2.6], [0.2, 5.5, -2.6, 0], [0.2, 5.5, 2.6, 0]]) {
      const rail = add(new THREE.BoxGeometry(w, 0.14, d), TRIM, y + 0.84); rail.position.x = px; rail.position.z = pz;
    }
    for (const [px, pz] of [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]]) { const post = add(new THREE.BoxGeometry(0.34, 1.0, 0.34), TRIM, y + 0.5); post.position.x = px; post.position.z = pz; }
    // belfry: corner pilasters, an arched louvred opening per face, cornice
    y = h + 6.05;
    const BH = 4.4, BW = 3.9;
    add(new THREE.BoxGeometry(BW, BH, BW), CREAM, y + BH / 2);
    for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const pil = add(new THREE.BoxGeometry(0.5, BH, 0.5), TRIM, y + BH / 2); pil.position.x = px * (BW / 2 - 0.12); pil.position.z = pz * (BW / 2 - 0.12); }
    const archMat = stdMat(DARK, 0.6);
    const louverMat = stdMat('#58606a', 0.7);
    for (let f = 0; f < 4; f++) {
      const ry = (f * Math.PI) / 2, ox = Math.sin(ry), oz = Math.cos(ry);
      const arch = new THREE.Mesh(archGeo(1.5, 2.9, 0.06), archMat);
      arch.position.set(ox * (BW / 2 + 0.01), y + 0.7, oz * (BW / 2 + 0.01)); arch.rotation.y = ry;
      g.add(arch);
      for (let k = 0; k < 6; k++) { // louvre slats
        const sl = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.07, 0.12), louverMat);
        sl.position.set(ox * (BW / 2 + 0.05), y + 0.95 + k * 0.32, oz * (BW / 2 + 0.05)); sl.rotation.y = ry; sl.rotation.x = 0.5;
        g.add(sl);
      }
      const key = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.4, 0.1), stdMat(TRIM, 0.7));
      key.position.set(ox * (BW / 2 + 0.06), y + 3.65, oz * (BW / 2 + 0.06)); key.rotation.y = ry;
      g.add(key);
    }
    y += BH;
    add(new THREE.BoxGeometry(BW + 0.7, 0.42, BW + 0.7), TRIM, y + 0.21);
    add(new THREE.BoxGeometry(BW - 0.2, 0.5, BW - 0.2), CREAM, y + 0.67);
    // lantern stage with small arched openings
    y += 0.92;
    const LH = 2.9, LW = 2.8;
    add(new THREE.BoxGeometry(LW, LH, LW), CREAM, y + LH / 2);
    for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const pil = add(new THREE.BoxGeometry(0.34, LH, 0.34), TRIM, y + LH / 2); pil.position.x = px * (LW / 2 - 0.08); pil.position.z = pz * (LW / 2 - 0.08); }
    for (let f = 0; f < 4; f++) {
      const ry = (f * Math.PI) / 2, ox = Math.sin(ry), oz = Math.cos(ry);
      const arch = new THREE.Mesh(archGeo(0.95, 1.9, 0.06), archMat);
      arch.position.set(ox * (LW / 2 + 0.01), y + 0.45, oz * (LW / 2 + 0.01)); arch.rotation.y = ry;
      g.add(arch);
    }
    y += LH;
    add(new THREE.BoxGeometry(LW + 0.5, 0.32, LW + 0.5), TRIM, y + 0.16);
    add(new THREE.CylinderGeometry(0.95, 1.15, 0.5, 8), CREAM, y + 0.57);
    // spire
    y += 0.82;
    const SH = 10.5;
    const spireMat = new THREE.MeshStandardMaterial({ color: '#6f8a96', roughness: 0.42, metalness: 0.55 });
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.98, SH, 8), spireMat);
    spire.position.y = y + SH / 2; spire.rotation.y = Math.PI / 8; spire.castShadow = true;
    g.add(spire);
    add(new THREE.SphereGeometry(0.14, 10, 8), '#d9b44a', y + SH + 0.05, 0.3, 0.8);
    add(new THREE.BoxGeometry(0.12, 1.3, 0.12), '#d9b44a', y + SH + 0.75, 0.3, 0.8);
    add(new THREE.BoxGeometry(0.7, 0.12, 0.12), '#d9b44a', y + SH + 0.98, 0.3, 0.8);
    this.group.add(g);
    this.extraAnchors.push(new THREE.Vector3(x, y + 2, z));
  }

  /**
   * SMU Cox School of Business — 2024 David B. Miller Business Quadrangle:
   * Fincher, Maguire, Crow & Collins buildings, glass atrium pavilion, Katy & Kyle Miller Courtyard,
   * reflecting fountain, café umbrella seating, and Bishop Blvd gateway monument.
   */
  coxBusinessSchool() {
    const fincher = this.world.findNamed('Fincher Building');
    const maguire = this.world.findNamed('Maguire Building');
    const crow = this.world.findNamed('Crow Building');
    if (!fincher || !maguire || !crow) return;

    const fbb = bbox(fincher.pts);
    const mbb = bbox(maguire.pts);
    const cbb = bbox(crow.pts);

    // 1. Grand Collegiate Georgian Porticoes & Cupolas on Fincher, Maguire, Crow & Collins
    const quadCx = (mbb.minx + fbb.minx) * 0.5;
    const quadCz = fbb.cz;
    this.portico('Fincher Building', [quadCx - 20, quadCz], 6, 9.6, { depth: 4.8, spacing: 2.9, colR: 0.48, label: 'SMU COX SCHOOL OF BUSINESS' });
    this.portico('Maguire Building', [mbb.cx, quadCz + 20], 4, 8.2, { depth: 3.6, spacing: 2.7, colR: 0.4, label: 'MAGUIRE BUILDING' });
    this.portico('Crow Building', [cbb.cx, quadCz - 20], 4, 8.2, { depth: 3.6, spacing: 2.7, colR: 0.4, label: 'CROW BUILDING' });
    this.portico('James M. Collins Executive Education Center', [140, 410], 4, 8.6, { depth: 4.0, spacing: 2.8, colR: 0.42, label: 'COLLINS EXECUTIVE CENTER' });

    // Grand lantern cupola on Fincher + matching Georgian cupolas on Maguire, Crow & Collins
    this.cupola('Fincher Building', 3.1);
    this.cupola('Maguire Building', 1.9);
    this.cupola('Crow Building', 1.9);
    this.cupola('James M. Collins Executive Education Center', 2.2);
    this.extraAnchors.push(new THREE.Vector3(fbb.cx, fincher.h + 11, fbb.cz));

    // 2. 2024 Glass-and-Limestone Atrium Pavilions flanking Fincher's courtyard face
    const atriumGlassMat = new THREE.MeshStandardMaterial({ color: '#84a2ba', roughness: 0.1, metalness: 0.52, emissive: '#ffe3a8', emissiveIntensity: 0 });
    this.nightGlows.push({ mat: atriumGlassMat, max: 0.9 });
    const stoneStd = stdMat('#ebe4d4', 0.74, 0.02);
    const brickStd = stdMat('#a44636', 0.88, 0.02);
    const darkIron = stdMat('#1f242c', 0.45, 0.65);

    for (const side of [-1, 1]) {
      const az = quadCz + side * 19.5;
      const ax = fbb.minx - 1.6;
      const ay = terrainHeight(ax, az);
      const pav = new THREE.Group();
      pav.position.set(ax, ay, az);
      const pl = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.9, 13.5), stoneStd); pl.position.y = 0.45;
      const gl = new THREE.Mesh(new THREE.BoxGeometry(3.2, 8.4, 12.6), atriumGlassMat); gl.position.y = 5.1;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.75, 14.0), stoneStd); cap.position.y = 9.65;
      pav.add(pl, gl, cap);
      // White Georgian mullions across the glass atrium
      for (let mz = -5.5; mz <= 5.5; mz += 2.75) {
        const mul = new THREE.Mesh(new THREE.BoxGeometry(3.5, 8.6, 0.24), stoneStd);
        mul.position.set(0, 5.1, mz);
        pav.add(mul);
      }
      for (const my of [3.5, 6.6]) {
        const hbar = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.22, 12.9), stoneStd);
        hbar.position.set(0, my, 0);
        pav.add(hbar);
      }
      this.group.add(pav);
    }

    // 3. Katy and Kyle Miller Courtyard: Brick & Limestone Paver Plaza + Central Reflecting Fountain
    const qx0 = Math.max(mbb.minx, cbb.minx) + 1.5;
    const qx1 = fbb.minx - 4.8;
    const qz0 = mbb.maxz + 2.2;
    const qz1 = cbb.minz - 2.2;
    const qW = qx1 - qx0, qD = qz1 - qz0;
    const qCx = (qx0 + qx1) * 0.5, qCz = (qz0 + qz1) * 0.5;
    const qY = terrainHeight(qCx, qCz);

    if (qW > 12 && qD > 12) {
      // Textured herringbone brick & limestone courtyard plaza
      const plazaGeo = new THREE.PlaneGeometry(qW, qD, 12, 12);
      plazaGeo.rotateX(-Math.PI / 2);
      const pp = plazaGeo.attributes.position;
      for (let i = 0; i < pp.count; i++) {
        pp.setY(i, terrainHeight(pp.getX(i) + qCx, pp.getZ(i) + qCz) + 0.16);
      }
      plazaGeo.computeVertexNormals();
      const plazaMat = new THREE.MeshStandardMaterial({ map: coxPlazaTexture(), roughness: 0.85, metalness: 0.02, polygonOffset: true, polygonOffsetFactor: -1 });
      const plaza = new THREE.Mesh(plazaGeo, plazaMat);
      plaza.position.set(qCx, 0, qCz);
      plaza.receiveShadow = true;
      this.group.add(plaza);

      // Central tiered limestone reflecting fountain in Miller Courtyard
      const fy = terrainHeight(qCx, qCz) + 0.22;
      const basinOuter = mesh(new THREE.CylinderGeometry(3.6, 3.8, 0.72, 24), '#ebe4d4', true, 0.74);
      basinOuter.position.set(qCx, fy + 0.36, qCz);
      const water = new THREE.Mesh(new THREE.CircleGeometry(3.25, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3b8bb8', roughness: 0.08, metalness: 0.18 }));
      water.position.set(qCx, fy + 0.64, qCz);
      const centerCol = mesh(new THREE.CylinderGeometry(0.45, 0.65, 1.5, 16), '#e4dccb', true, 0.74);
      centerCol.position.set(qCx, fy + 1.15, qCz);
      const bowl = mesh(new THREE.CylinderGeometry(1.45, 0.5, 0.36, 20), '#f2ece0', true, 0.7);
      bowl.position.set(qCx, fy + 1.85, qCz);
      const jetMat = new THREE.MeshStandardMaterial({ color: '#eaf6ff', roughness: 0.15, transparent: true, opacity: 0.65, emissive: '#8ab4d8', emissiveIntensity: 0.25 });
      const jet = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.8, 12, 1, true), jetMat);
      jet.position.set(qCx, fy + 2.75, qCz);
      jet.rotation.x = Math.PI;
      this.group.add(basinOuter, water, centerCol, bowl, jet);
      this.anim.push((t) => { jet.scale.y = 1 + Math.sin(t * 6.5) * 0.1; });
      this.world.addCircleCollider(qCx, qCz, 3.8, fy + 1.2);

      // Symmetrical manicured boxwood parterres & Cox "9-to-9" café umbrella tables
      const hedgeMat = stdMat('#2c5528', 0.94, 0);
      const redUmb = stdMat('#c8102e', 0.82, 0);
      const blueUmb = stdMat('#354ca1', 0.82, 0);
      const whiteTop = stdMat('#f4f1ea', 0.72, 0.05);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          // Boxwood parterre corner bed
          const hx = qCx + sx * (qW * 0.28), hz = qCz + sz * (qD * 0.28);
          const hy = terrainHeight(hx, hz) + 0.16;
          const curb = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.3, 3.4), stoneStd); curb.position.set(hx, hy + 0.15, hz); curb.receiveShadow = true;
          const bush = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.58, 2.6), hedgeMat); bush.position.set(hx, hy + 0.45, hz); bush.castShadow = true;
          this.group.add(curb, bush);

          // Outdoor collaborative café table + SMU umbrella
          const tx = qCx + sx * 7.2, tz = qCz + sz * 6.8;
          const ty = terrainHeight(tx, tz) + 0.16;
          const tGroup = new THREE.Group();
          tGroup.position.set(tx, ty, tz);
          const tPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.76, 8), darkIron); tPost.position.y = 0.38;
          const tTop = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.06, 14), whiteTop); tTop.position.y = 0.76; tTop.castShadow = true;
          const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 6), darkIron); uPole.position.y = 1.15;
          const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.45, 0.52, 8), (sx * sz > 0) ? redUmb : blueUmb); canopy.position.y = 2.38; canopy.castShadow = true;
          tGroup.add(tPost, tTop, uPole, canopy);
          this.group.add(tGroup);
          this.world.addCircleCollider(tx, tz, 0.7, ty + 1.0);
        }
      }
    }

    // 4. West Gateway Entrance off Bishop Boulevard: Brick & Limestone Piers + Engraved Cox Monument Sign
    const gx = qx0 - 2.2;
    const pierLanternMat = new THREE.MeshStandardMaterial({ color: '#f7f1e3', roughness: 0.25, emissive: '#ffd280', emissiveIntensity: 0 });
    this.nightGlows.push({ mat: pierLanternMat, max: 2.0 });
    for (const side of [-1, 1]) {
      const pz = qCz + side * 6.2;
      const py = terrainHeight(gx, pz);
      const pier = new THREE.Group();
      pier.position.set(gx, py, pz);
      const pl = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.65, 1.45), stoneStd); pl.position.y = 0.32;
      const sh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.8, 1.15), brickStd); sh.position.y = 2.0; sh.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, 1.4), stoneStd); cap.position.y = 3.55;
      const lan = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.52, 0.4), pierLanternMat); lan.position.y = 3.95;
      const lRoof = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.26, 4).rotateY(Math.PI / 4), darkIron); lRoof.position.y = 4.34;
      pier.add(pl, sh, cap, lan, lRoof);
      this.group.add(pier);
      this.world.addCircleCollider(gx, pz, 0.8, py + 4.3);
    }
    // Low brick-and-limestone Cox School of Business monument sign flanking the south pier
    const sx = gx - 0.6, sz = qCz + 10.6;
    const sy = terrainHeight(sx, sz);
    const mon = new THREE.Group();
    mon.position.set(sx, sy, sz);
    mon.rotation.y = -Math.PI / 2; // facing West toward Bishop Blvd
    const mBase = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.45, 0.9), stoneStd); mBase.position.y = 0.22;
    const mWall = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.55, 0.65), brickStd); mWall.position.y = 1.2; mWall.castShadow = true;
    const mCap = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.22, 0.85), stoneStd); mCap.position.y = 2.08;
    const mPlaque = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 1.15), new THREE.MeshStandardMaterial({ map: coxMonumentTexture(), roughness: 0.65 }));
    mPlaque.position.set(0, 1.25, 0.34);
    const mPlaqueBack = mPlaque.clone(); mPlaqueBack.position.z = -0.34; mPlaqueBack.rotation.y = Math.PI;
    mon.add(mBase, mWall, mCap, mPlaque, mPlaqueBack);
    this.group.add(mon);
    this.world.addCircleCollider(sx, sz, 1.5, sy + 2.2);

    this.coxQuadZone = [[qx0 - 3, qz0 - 2], [qx1 + 4, qz0 - 2], [qx1 + 4, qz1 + 2], [qx0 - 3, qz1 + 2]];
  }

  /** Laura Lee Blanton Building: iconic SMU brick-and-white Georgian clock tower overlooking Bishop Blvd. */
  blantonClockTower() {
    const b = this.world.findNamed('Laura Lee Blanton Building');
    if (!b) return;
    const bb = bbox(b.pts), h = b.h;
    const x = bb.cx, z = bb.cz;
    const g = new THREE.Group();
    const base = mesh(new THREE.BoxGeometry(4.6, 5.2, 4.6), '#a84b39', true, 0.86); base.position.set(x, h + 2.6, z);
    const trim = mesh(new THREE.BoxGeometry(5.1, 0.45, 5.1), WHITE, true, 0.72); trim.position.set(x, h + 5.3, z);
    const clockBox = mesh(new THREE.BoxGeometry(3.8, 3.8, 3.8), WHITE, true, 0.7); clockBox.position.set(x, h + 7.4, z);
    const clockMat = new THREE.MeshStandardMaterial({ map: clockFaceTexture(), roughness: 0.3, emissive: '#fff4d6', emissiveMap: clockFaceTexture(), emissiveIntensity: 0 });
    this.nightGlows.push({ mat: clockMat, max: 1.0 });
    for (const [dx, dz, ry] of [[-1, 0, -Math.PI / 2], [1, 0, Math.PI / 2], [0, -1, Math.PI], [0, 1, 0]]) {
      const clk = new THREE.Mesh(new THREE.CircleGeometry(1.15, 24), clockMat);
      clk.position.set(x + dx * 1.94, h + 7.4, z + dz * 1.94);
      clk.rotation.y = ry;
      g.add(clk);
    }
    const drum = mesh(new THREE.CylinderGeometry(1.5, 1.6, 2.4, 8), '#ffffff', true, 0.7); drum.position.set(x, h + 10.5, z);
    const dome = mesh(new THREE.SphereGeometry(1.55, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#6ea591', true, 0.4, 0.42); dome.position.set(x, h + 11.7, z);
    const finial = mesh(new THREE.ConeGeometry(0.14, 1.5, 6), '#d9b44a', true, 0.3, 0.8); finial.position.set(x, h + 13.8, z);
    g.add(base, trim, clockBox, drum, dome, finial);
    this.group.add(g);
    this.extraAnchors.push(new THREE.Vector3(x, h + 13, z));
  }

  cupola(name, r, lift = 0) {
    const b = this.world.findNamed(name);
    if (!b) return;
    const bb = bbox(b.pts), h = b.h + lift;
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
    const e = this.facadeEdge(b, toward, opts.minL ?? 14);
    if (!e) return null;
    const { L, mx, mz, dx, dz, nx, nz } = e;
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
      const capital = mesh(new THREE.BoxGeometry(colR * 2.6, 0.45, colR * 2.6), '#f3efe6', true, 0.7);
      capital.position.set(x, colH + 0.2, depth - 0.3);
      // Ionic volute scroll drums flanking the capital
      const volL = mesh(new THREE.CylinderGeometry(colR * 0.42, colR * 0.42, colR * 1.4, 10).rotateX(Math.PI / 2), '#ede7d8', false, 0.72);
      volL.position.set(x - colR * 1.18, colH + 0.08, depth - 0.3);
      const volR = mesh(new THREE.CylinderGeometry(colR * 0.42, colR * 0.42, colR * 1.4, 10).rotateX(Math.PI / 2), '#ede7d8', false, 0.72);
      volR.position.set(x + colR * 1.18, colH + 0.08, depth - 0.3);
      if (opts.order === 'tuscan') g.add(col, base, capital); // plain round capital, no volutes
      else g.add(col, base, capital, volL, volR);
      const sgn = nx * -dz + nz * dx >= 0 ? 1 : -1; // local x maps to +/- the edge direction
      const wx = mx + nx * (depth - 0.3) + dx * x * sgn, wz = mz + nz * (depth - 0.3) + dz * x * sgn;
      this.world.addCircleCollider(wx, wz, colR + 0.15, F + colH);
    }
    const ent = mesh(new THREE.BoxGeometry(width, 1.35, depth + 0.2), '#f3efe6', true, 0.72);
    ent.position.set(0, colH + 1.08, depth / 2);
    g.add(ent);
    if (opts.label) {
      const plaque = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(width * 0.78, 12.5), 0.95),
        new THREE.MeshStandardMaterial({ map: friezeLabelTexture(opts.label), roughness: 0.72 }),
      );
      plaque.position.set(0, colH + 1.08, depth + 0.13);
      g.add(plaque);
    }
    const tri = new THREE.Shape();
    tri.moveTo(-width / 2 - 0.2, 0); tri.lineTo(width / 2 + 0.2, 0); tri.lineTo(0, width * 0.2); tri.lineTo(-width / 2 - 0.2, 0);
    const ped = mesh(new THREE.ExtrudeGeometry(tri, { depth: depth + 0.2, bevelEnabled: false }), '#f3efe6');
    ped.position.set(0, colH + 1.7, -0.1);
    g.add(ped);
    const roof = mesh(new THREE.ExtrudeGeometry(tri, { depth: depth - 0.15, bevelEnabled: false }), '#6d7576'); // stops behind the cream tympanum
    roof.scale.set(1.03, 1.05, 1); roof.position.set(0, colH + 1.8, -0.2);
    g.add(roof);
    const rakeLen = Math.hypot(width / 2 + 0.2, width * 0.2), rakeA = Math.atan2(width * 0.2, width / 2 + 0.2);
    for (const sd of [-1, 1]) {
      const rake = mesh(new THREE.BoxGeometry(rakeLen + 0.3, 0.32, 0.5), '#f3efe6', true, 0.72);
      rake.position.set(sd * (width / 4 + 0.1), colH + 1.7 + width * 0.1 + 0.12, depth + 0.2);
      rake.rotation.z = -sd * rakeA;
      g.add(rake);
    }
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

  /**
   * The exterior facade (at least minL long) that faces `toward`, with its true outward normal.
   * Collinear edges separated by small jogs (pilasters, bays) are merged into one facade run.
   */
  facadeEdge(b, toward, minL = 14) {
    const pts = b.pts, N = pts.length;
    let A = 0;
    for (let i = 0; i < N; i++) { const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % N]; A += x1 * z2 - x2 * z1; }
    const edges = pts.map(([ax, az], i) => {
      const [bx, bz] = pts[(i + 1) % N], L = Math.hypot(bx - ax, bz - az) || 1e-6;
      const dx = (bx - ax) / L, dz = (bz - az) / L;
      return { ax, az, bx, bz, L, nx: A > 0 ? dz : -dz, nz: A > 0 ? -dx : dx };
    });
    const JOG = 1.8;
    const same = (e, f) => e.nx * f.nx + e.nz * f.nz > 0.97;
    // start at a long edge whose previous long edge faces another way, so runs don't straddle the wrap
    let start = 0;
    for (let i = 0; i < N; i++) {
      if (edges[i].L < JOG) continue;
      let k = (i - 1 + N) % N; while (edges[k].L < JOG && k !== i) k = (k - 1 + N) % N;
      if (!same(edges[k], edges[i])) { start = i; break; }
    }
    const runs = [];
    let run = null;
    for (let c = 0; c < N; c++) {
      const e = edges[(start + c) % N];
      if (run && (e.L < JOG || same(run.ref, e))) { run.list.push(e); continue; }
      if (run) runs.push(run);
      run = { ref: e, list: [e] };
    }
    if (run) runs.push(run);
    let best = null, bd = Infinity;
    for (const r of runs) {
      while (r.list.length > 1 && r.list[r.list.length - 1].L < JOG) r.list.pop();
      const f = r.list[0], l = r.list[r.list.length - 1];
      const L = Math.hypot(l.bx - f.ax, l.bz - f.az);
      if (L < minL || r.ref.L < JOG) continue;
      const dx = (l.bx - f.ax) / L, dz = (l.bz - f.az) / L;
      const nx = A > 0 ? dz : -dz, nz = A > 0 ? -dx : dx;
      // sit the front on the outermost part of the run
      let out = -Infinity;
      for (const e of r.list) for (const [x, z] of [[e.ax, e.az], [e.bx, e.bz]]) out = Math.max(out, (x - f.ax) * nx + (z - f.az) * nz);
      const mx = (f.ax + l.bx) / 2 + nx * out, mz = (f.az + l.bz) / 2 + nz * out;
      const tx = toward[0] - mx, tz = toward[1] - mz, dist = Math.hypot(tx, tz) || 1;
      if ((tx * nx + tz * nz) / dist < 0.35) continue; // must actually face the target
      if (pointInPoly(mx + nx * 3, mz + nz * 3, pts)) continue; // a notch inside the building
      if (dist < bd) { bd = dist; best = { ax: f.ax, az: f.az, bx: l.bx, bz: l.bz, L, mx, mz, dx, dz, nx, nz }; }
    }
    return best;
  }

  fondrenFront() {
    const b = this.world.findNamed('Fondren Library');
    if (!b) return;
    this.stoneFront('Fondren Library', [-16, 120], { width: 19, top: b.h + 0.6, cols: 4, colR: 0.78, piers: 1.7, depth: 2.6, entH: 2.0, label: 'FONDREN LIBRARY', attic: { h: 1.5, extra: 0 }, bay: 'library', stairs: 0.42 });
  }

  mcfarlinFront() {
    const b = this.world.findNamed('McFarlin Memorial Auditorium');
    if (!b) return;
    this.stoneFront('McFarlin Memorial Auditorium', [-16, 140], { width: 17, top: b.h - 1.2, cols: 2, colR: 0.62, piers: 3.2, depth: 1.8, entH: 1.6, attic: { h: 3.0, extra: 6, label: 'AUDITORIUM', medallions: [-0.82, 0.82] }, bay: 'auditorium', stairs: 0.5 });
  }

  /** Moody Coliseum's 2013 west front: a deep loggia of tall square cast-stone piers under a lettered entablature. */
  moodyFront() {
    const b = this.world.findNamed('Moody Coliseum');
    if (!b) return;
    this.stoneFront('Moody Coliseum', [250, 548], { width: 44, top: b.h + 0.4, cols: 8, square: true, colR: 0.7, piers: 0, depth: 4.6, entH: 2.4, label: 'MOODY COLISEUM', bay: 'coliseum', stairs: 0.4 });
  }

  /**
   * Flat-topped stone entrance front (no pediment), built against a facade:
   * Fondren's columns-in-antis frontispiece, McFarlin's deep portal, Moody's square-pier loggia.
   * cfg: { width, top (abs y of the entablature top), cols, square, colR, piers (end pier width, 0 = none),
   *        depth, entH, label, attic: { h, extra, label, medallions }, bay: 'library'|'auditorium'|'coliseum', stairs, offset }
   */
  stoneFront(name, toward, cfg) {
    const b = this.world.findNamed(name);
    if (!b) return null;
    const e = this.facadeEdge(b, toward);
    if (!e) return null;
    const { dx, dz, nx, nz } = e;
    const mx = e.mx + dx * (cfg.offset ?? 0), mz = e.mz + dz * (cfg.offset ?? 0);
    const STONE = '#e6dfcd', STONE2 = '#d9d1bd';
    const W = Math.min(cfg.width, e.L - 2), depth = cfg.depth, pw = cfg.piers ?? 0;
    const F = b.floor ?? terrainHeight(mx, mz) + 1.1;
    const entH = cfg.entH ?? 1.8;
    const Hc = cfg.top - F - entH; // clear height under the entablature
    const g = new THREE.Group();
    g.position.set(mx, F, mz);
    g.rotation.y = Math.atan2(nx, nz); // local +z = outward, local x = along facade
    const sgn = nx * -dz + nz * dx >= 0 ? 1 : -1;
    const world = (x, z) => [mx + nx * z + dx * x * sgn, mz + nz * z + dz * x * sgn];

    // podium / landing in front, at first-floor level
    const land = depth + 1.4;
    const G = terrainHeight(mx + nx * (land + 1), mz + nz * (land + 1));
    const podH = Math.max(0.6, F - Math.min(G, terrainHeight(mx, mz)) + 0.5);
    const pod = mesh(new THREE.BoxGeometry(W + 1.2, podH, land), STONE2, true, 0.85);
    pod.position.set(0, -podH / 2, land / 2);
    g.add(pod);

    // recessed back wall with doors and windows
    const bayW = W - 2 * pw;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(bayW, Hc), new THREE.MeshStandardMaterial({ map: frontBayTexture(cfg.bay, bayW, Hc, cfg.cols), roughness: 0.7, metalness: 0.05 }));
    back.position.set(0, Hc / 2, 0.08);
    g.add(back);
    // end piers (antae) framing the recess
    if (pw > 0) for (const side of [-1, 1]) {
      const pier = mesh(new THREE.BoxGeometry(pw, Hc, depth), STONE, true, 0.82);
      pier.position.set(side * (W / 2 - pw / 2), Hc / 2, depth / 2);
      g.add(pier);
      for (let zz = 0.4; zz < depth; zz += 0.8) { const [wx, wz] = world(side * (W / 2 - pw / 2), zz); this.world.addCircleCollider(wx, wz, pw / 2 + 0.1, F + Hc); }
    }
    // columns or square piers
    const inner = bayW - (cfg.square ? 0 : 0.6);
    const n = cfg.cols, colR = cfg.colR;
    const spacing = n > 1 ? (pw > 0 ? inner / n : (W - colR * 2 - 0.4) / (n - 1)) : 0;
    const colZ = pw > 0 ? depth * 0.55 : depth - colR - 0.25;
    for (let i = 0; i < n; i++) {
      const x = pw > 0 ? -inner / 2 + spacing * (i + 0.5) : -((n - 1) * spacing) / 2 + i * spacing;
      if (cfg.square) {
        const c = mesh(new THREE.BoxGeometry(colR * 2, Hc, colR * 2), STONE, true, 0.8);
        c.position.set(x, Hc / 2, colZ);
        const cap = mesh(new THREE.BoxGeometry(colR * 2.3, 0.35, colR * 2.3), '#efe9db', true, 0.78);
        cap.position.set(x, Hc - 0.18, colZ);
        g.add(c, cap);
        // ceiling beam from each pier back to the wall
        const beam = mesh(new THREE.BoxGeometry(0.55, 0.6, colZ), STONE2, false, 0.85);
        beam.position.set(x, Hc - 0.3, colZ / 2);
        g.add(beam);
      } else {
        const c = mesh(flutedColumn(colR, Hc - 0.9), '#f1ece0', true, 0.7);
        c.position.set(x, 0.45, colZ);
        const base = mesh(new THREE.CylinderGeometry(colR * 1.25, colR * 1.35, 0.45, 20), '#efe9db', true, 0.75);
        base.position.set(x, 0.22, colZ);
        const cap = mesh(new THREE.CylinderGeometry(colR * 1.35, colR * 0.95, 0.5, 20), '#efe9db', true, 0.75);
        cap.position.set(x, Hc - 0.7, colZ);
        const abacus = mesh(new THREE.BoxGeometry(colR * 2.8, 0.22, colR * 2.8), '#efe9db', true, 0.75);
        abacus.position.set(x, Hc - 0.11, colZ);
        g.add(c, base, cap, abacus);
      }
      const [wx, wz] = world(x, colZ);
      this.world.addCircleCollider(wx, wz, colR + 0.12, F + Hc);
    }
    // entablature (solid: its underside is the porch ceiling) + projecting cornice
    const ent = mesh(new THREE.BoxGeometry(W, entH, depth + 0.1), STONE, true, 0.8);
    ent.position.set(0, Hc + entH / 2, (depth + 0.1) / 2);
    const corn = mesh(new THREE.BoxGeometry(W + 0.7, 0.4, depth + 0.55), '#efe9db', true, 0.78);
    corn.position.set(0, Hc + entH - 0.2, (depth + 0.55) / 2);
    // dentil course under the cornice
    const dent = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.16, 0.14), stdMat('#ebe4d5', 0.8), Math.floor(W / 0.3));
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < dent.count; i++) { m4.makeTranslation(-W / 2 + 0.15 + i * 0.3, Hc + entH - 0.48, depth + 0.12); dent.setMatrixAt(i, m4); }
    g.add(ent, corn, dent);
    if (cfg.label) {
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(W * 0.62, 16), entH * 0.42), new THREE.MeshStandardMaterial({ map: carvedLabelTexture(cfg.label), roughness: 0.8 }));
      lab.position.set(0, Hc + entH * 0.42, depth + 0.11);
      g.add(lab);
    }
    let topY = Hc + entH;
    if (cfg.attic) {
      const A = cfg.attic, AW = W + (A.extra ?? 0);
      const att = mesh(new THREE.BoxGeometry(AW, A.h, 1.0), STONE, true, 0.82);
      att.position.set(0, topY + A.h / 2, 0.5);
      const cap = mesh(new THREE.BoxGeometry(AW + 0.4, 0.32, 1.3), '#efe9db', true, 0.78);
      cap.position.set(0, topY + A.h + 0.16, 0.55);
      g.add(att, cap);
      if (A.label) {
        const lab = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(AW * 0.5, 12), A.h * 0.45), new THREE.MeshStandardMaterial({ map: carvedLabelTexture(A.label), roughness: 0.8 }));
        lab.position.set(0, topY + A.h * 0.5, 1.01);
        g.add(lab);
      }
      for (const mxm of A.medallions ?? []) {
        const med = mesh(new THREE.CylinderGeometry(A.h * 0.28, A.h * 0.28, 0.12, 24).rotateX(Math.PI / 2), '#efe9db', false, 0.75);
        med.position.set(mxm * AW / 2, topY + A.h * 0.5, 1.05);
        const ring = mesh(new THREE.TorusGeometry(A.h * 0.26, 0.05, 6, 24), '#d6cdb8', false, 0.8);
        ring.position.set(mxm * AW / 2, topY + A.h * 0.5, 1.12);
        g.add(med, ring);
      }
      topY += A.h + 0.32;
    }
    this.group.add(g);
    // walkable landing + broad steps down to the walk
    const halfP = (W + 1.2) / 2;
    const corners = [[-halfP, 0], [halfP, 0], [halfP, land], [-halfP, land]].map(([u, d]) => world(u, d));
    const xs = corners.map((c) => c[0]), zs = corners.map((c) => c[1]);
    const tx = dx * sgn, tz = dz * sgn;
    this.world.addHeightPatch(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), (x, z) => {
      const u = (x - mx) * tx + (z - mz) * tz, d = (x - mx) * nx + (z - mz) * nz;
      return Math.abs(u) <= halfP && d >= -0.2 && d <= land ? F : null;
    });
    stairFlight(this.world, this.stairBuf, world(0, land), [tx, tz], [nx, nz], W * (cfg.stairs ?? 0.45), F, 0, 'georgian');
    return { x: world(0, land)[0], z: world(0, land)[1], top: F + topY };
  }

  /** Bush Center's Freedom Hall: a tall limestone-and-glass lantern rising from the middle. */
  meadowsLoggia() {
    // Meadows Museum entrance on Bishop Blvd: a cast-stone arcade of tall round arches with archivolts and
    // keystones under a heavy entablature, standing proud of the brick-and-pilaster front.
    const b = this.world.findNamed('Meadows Museum');
    if (!b) return;
    const e = this.facadeEdge(b, [-80, b.cz], 14);
    if (!e) return;
    const { dx, dz, nx, nz } = e;
    const CAST = '#ebe3d2', CAST2 = '#ddd3bf';
    const N = 3, bay = 3.8, aw = 2.7, ah = 6.4;
    const W = N * bay + 0.9, depth = 3.6, wall = 0.9, H = ah + 1.5, entH = 1.5;
    const F = b.floor;
    const sgn = nx * -dz + nz * dx >= 0 ? 1 : -1;
    // the plaza's sculpture row (Sho, Geometric Mouse...) stands ~6 m out: slot the loggia between Sho and the Mouse
    const slot = Math.max(-(e.L - W) / 2, Math.min((e.L - W) / 2, (787 - e.mz) * dz * sgn + (6 - e.mx) * dx * sgn));
    const mx = e.mx + dx * sgn * slot, mz = e.mz + dz * sgn * slot;
    const g = new THREE.Group();
    g.position.set(mx, F, mz);
    g.rotation.y = Math.atan2(nx, nz);
    const world = (x, z) => [mx + nx * z + dx * x * sgn, mz + nz * z + dz * x * sgn];
    const archHole = (cx) => {
      const r = aw / 2, p = new THREE.Path();
      p.moveTo(cx - r, 0); p.lineTo(cx - r, ah - r); p.absarc(cx, ah - r, r, Math.PI, 0, true); p.lineTo(cx + r, 0); p.lineTo(cx - r, 0);
      return p;
    };
    const arcadeWall = (len, centers) => {
      const sh = new THREE.Shape();
      sh.moveTo(-len / 2, 0); sh.lineTo(len / 2, 0); sh.lineTo(len / 2, H); sh.lineTo(-len / 2, H); sh.lineTo(-len / 2, 0);
      for (const c of centers) sh.holes.push(archHole(c));
      return new THREE.ExtrudeGeometry(sh, { depth: wall, bevelEnabled: false, curveSegments: 14 });
    };
    const trims = (len, centers, put) => { // archivolt rings, keystones and impost blocks on an arcade face
      for (const c of centers) {
        const ring = mesh(new THREE.TorusGeometry(aw / 2 + 0.17, 0.17, 6, 20, Math.PI), CAST2, false, 0.8);
        ring.position.set(c, ah - aw / 2, 0.06); put(ring);
        const key = mesh(new THREE.BoxGeometry(0.5, 0.75, 0.3), '#f3ede0', false, 0.75);
        key.position.set(c, ah + 0.12, 0.08); put(key);
        for (const s2 of [-1, 1]) { const imp = mesh(new THREE.BoxGeometry(0.55, 0.28, 0.25), CAST2, false, 0.8); imp.position.set(c + s2 * (aw / 2 + 0.18), ah - aw / 2 - 0.14, 0.06); put(imp); }
      }
    };
    // front arcade
    const fc = Array.from({ length: N }, (_, i) => -W / 2 + 0.45 + bay * (i + 0.5));
    const front = mesh(arcadeWall(W, fc), CAST, true, 0.82);
    front.position.set(0, 0, depth - wall);
    g.add(front);
    const fT = new THREE.Group(); fT.position.set(0, 0, depth); g.add(fT);
    trims(W, fc, (o) => fT.add(o));
    // side arcades (one arch each)
    for (const s2 of [-1, 1]) {
      const side = mesh(arcadeWall(depth, [0]), CAST, true, 0.82);
      side.rotation.y = s2 * Math.PI / 2;
      // ExtrudeGeometry extrudes +z; after the ±90° turn the wall spans [W/2 - wall, W/2] on its side
      side.position.set(s2 * (W / 2 - wall), 0, depth / 2);
      g.add(side);
      const sT = new THREE.Group(); sT.rotation.y = s2 * Math.PI / 2; sT.position.set(s2 * W / 2, 0, depth / 2); g.add(sT);
      trims(depth, [0], (o) => sT.add(o));
    }
    // vaulted-looking soffit, entablature, cornice and blocking course
    const ceil = mesh(new THREE.BoxGeometry(W, 0.3, depth), CAST2, false, 0.85);
    ceil.position.set(0, H - 0.15, depth / 2);
    const ent = mesh(new THREE.BoxGeometry(W + 0.3, entH, depth + 0.15), CAST, true, 0.8);
    ent.position.set(0, H + entH / 2, (depth + 0.15) / 2);
    const corn = mesh(new THREE.BoxGeometry(W + 1.0, 0.42, depth + 0.65), '#f1ebdf', true, 0.78);
    corn.position.set(0, H + entH + 0.21, (depth + 0.65) / 2);
    const block = mesh(new THREE.BoxGeometry(W + 0.2, 0.8, 0.7), CAST, true, 0.82);
    block.position.set(0, H + entH + 0.82, depth - 0.2);
    g.add(ceil, ent, corn, block);
    const dent = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.18, 0.16), stdMat('#ebe4d5', 0.8), Math.floor((W + 0.2) / 0.34));
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < dent.count; i++) { m4.makeTranslation(-W / 2 + 0.1 + i * 0.34, H + entH - 0.12, depth + 0.2); dent.setMatrixAt(i, m4); }
    g.add(dent);
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(W * 0.6, 12), entH * 0.45), new THREE.MeshStandardMaterial({ map: carvedLabelTexture('MEADOWS MUSEUM'), roughness: 0.8 }));
    lab.position.set(0, H + entH * 0.48, depth + 0.16);
    g.add(lab);
    // bronze-framed entry doors on the back wall behind the middle arch
    const doors = mesh(new THREE.BoxGeometry(2.4, 3.4, 0.12), '#2c2622', false, 0.4, 0.3);
    doors.position.set(0, 1.7, 0.08);
    const transom = mesh(new THREE.BoxGeometry(2.4, 1.1, 0.1), '#33475a', false, 0.1, 0.5);
    transom.position.set(0, 4.0, 0.08);
    g.add(doors, transom);
    // stone floor/podium
    const land = depth + 0.3;
    const G = terrainHeight(mx + nx * (land + 1), mz + nz * (land + 1));
    const podH = Math.max(0.6, F - Math.min(G, terrainHeight(mx, mz)) + 0.5);
    const pod = mesh(new THREE.BoxGeometry(W + 1.0, podH, land), '#d9d1bd', true, 0.85);
    pod.position.set(0, -podH / 2, land / 2);
    g.add(pod);
    this.group.add(g);
    // colliders on the arcade piers
    for (let i = 0; i <= N; i++) {
      const [wx, wz] = world(-W / 2 + 0.45 + bay * i, depth - wall / 2);
      this.world.addCircleCollider(wx, wz, (bay - aw) / 2 + 0.1, F + H);
    }
    for (const s2 of [-1, 1]) for (const zz of [0.6, depth - 0.6]) { const [wx, wz] = world(s2 * (W / 2 - wall / 2), zz); this.world.addCircleCollider(wx, wz, 0.75, F + H); }
    const halfP = (W + 1.0) / 2, tx = dx * sgn, tz = dz * sgn;
    const corners = [[-halfP, 0], [halfP, 0], [halfP, land], [-halfP, land]].map(([u, d]) => world(u, d));
    const xs = corners.map((c) => c[0]), zs = corners.map((c) => c[1]);
    this.world.addHeightPatch(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), (x, z) => {
      const u = (x - mx) * tx + (z - mz) * tz, d = (x - mx) * nx + (z - mz) * nz;
      return Math.abs(u) <= halfP && d >= -0.2 && d <= land ? F : null;
    });
    stairFlight(this.world, this.stairBuf, world(0, land), [tx, tz], [nx, nz], W * 0.5, F, 0, 'georgian');
  }

  freedomHall() {
    // Freedom Hall: the Bush Center's 50 ft square Cordova Cream limestone lantern, rising to ~67 ft,
    // a solid ashlar drum under a clerestory of six tall lights per side and a thin flat cornice.
    const b = this.world.findNamed('George W. Bush Presidential Center');
    if (!b) return;
    const bb = bbox(b.pts);
    const x = bb.cx, z = bb.cz, h = b.h;
    const s = 15.2, half = s / 2;
    const top = Math.max(h + 9.5, b.floor + 20.4); // ~67 ft above the entry floor
    const clerTop = top - 1.3, clerBot = clerTop - 4.2;
    const stone = new Buf(true);
    const lime = new THREE.Color('#e8ddc2');
    // axis-aligned box with world-scaled ashlar UVs (2.4 m x 1.2 m tile)
    const box = (x0, x1, y0, y1, z0, z1, c = lime) => {
      const q = (A, B, C2, D, u0, u1) => stone.quad(A, B, C2, D, c, [u0 / 2.4, y0 / 1.2, u1 / 2.4, y0 / 1.2, u1 / 2.4, y1 / 1.2, u0 / 2.4, y1 / 1.2]);
      q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], x0, x1); // +z
      q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], -x1, -x0); // -z
      q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], -z1, -z0); // +x
      q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], z0, z1); // -x
      stone.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], c, [x0 / 2.4, z1 / 2.4, x1 / 2.4, z1 / 2.4, x1 / 2.4, z0 / 2.4, x0 / 2.4, z0 / 2.4]);
    };
    // solid drum
    box(x - half, x + half, h - 0.6, clerBot, z - half, z + half);
    // projecting sill course under the clerestory
    box(x - half - 0.25, x + half + 0.25, clerBot - 0.35, clerBot, z - half - 0.25, z + half + 0.25, new THREE.Color('#efe6cf'));
    // clerestory piers: 7 per side (6 lights), corner piers doubled up
    const N = 6, pw = 0.95, span = (s - pw) / N;
    for (let i = 0; i <= N; i++) {
      const o = -half + pw / 2 + i * span, w = i === 0 || i === N ? pw * 1.4 : pw;
      const lo = Math.max(-half, o - w / 2), hi = Math.min(half, o + w / 2);
      box(x + lo, x + hi, clerBot, clerTop, z + half - 0.7, z + half); // south / north faces
      box(x + lo, x + hi, clerBot, clerTop, z - half, z - half + 0.7);
      box(x + half - 0.7, x + half, clerBot, clerTop, z + lo, z + hi); // east / west faces
      box(x - half, x - half + 0.7, clerBot, clerTop, z + lo, z + hi);
    }
    // frieze + thin flat cornice + roof slab
    box(x - half, x + half, clerTop, top - 0.45, z - half, z + half);
    box(x - half - 0.55, x + half + 0.55, top - 0.45, top, z - half - 0.55, z + half + 0.55, new THREE.Color('#efe6cf'));
    const stoneMesh = stone.mesh(ashlarMaterial());
    stoneMesh.castShadow = stoneMesh.receiveShadow = true;
    // recessed clerestory glass + dark bronze transom
    const glassMat = new THREE.MeshStandardMaterial({ color: '#7f97aa', roughness: 0.08, metalness: 0.6, emissive: '#fff3d6', emissiveIntensity: 0 });
    const glass = new THREE.Mesh(new THREE.BoxGeometry(s - 0.9, clerTop - clerBot, s - 0.9), glassMat);
    glass.position.set(x, (clerTop + clerBot) / 2, z);
    this.lanternGlass = glassMat;
    const transom = mesh(new THREE.BoxGeometry(s - 0.85, 0.16, s - 0.85), '#3a3029', false, 0.5);
    transom.position.set(x, clerBot + (clerTop - clerBot) * 0.72, z);
    this.group.add(stoneMesh, glass, transom);
  }

  moodyDome() {
    const b = this.world.findNamed('Moody Coliseum');
    if (!b) return;
    const bb = bbox(b.pts);
    const r = Math.min(bb.w, bb.d) * 0.43;
    const ring = mesh(new THREE.CylinderGeometry(r + 0.6, r + 0.8, 1.4, 36), '#e6dfd0', true, 0.78);
    ring.position.set(bb.cx, b.h + 0.4, bb.cz);
    const g = new THREE.SphereGeometry(r, 36, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    g.scale(1, 0.2, 1);
    const domeMat = stdMat('#d6dade', 0.42, 0.35);
    const m = mesh(g, domeMat);
    m.position.set(bb.cx, b.h + 0.9, bb.cz);
    const ribMat = stdMat('#b4bac2', 0.48, 0.4);
    for (let i = 0; i < 8; i++) {
      const rg = new THREE.TorusGeometry(r * 1.003, 0.14, 5, 24, Math.PI);
      rg.scale(1, 0.2, 1);
      const rib = new THREE.Mesh(rg, ribMat);
      rib.position.set(bb.cx, b.h + 0.9, bb.cz);
      rib.rotation.y = (i / 8) * Math.PI;
      this.group.add(rib);
    }
    this.group.add(ring, m);
  }

  // ---------- Gerald J. Ford Stadium (2025 ACC Era): Collegiate Georgian bowl, West Press Box, Garry Weber End Zone Complex, North HD Board & Natural Grass Field ----------
  // ---------- Washburne Soccer and Track Stadium (Westcott Field), between Moody, the Rec and Ford Stadium ----------
  washburne() {
    this.wb = buildWashburne(this.group, this.world);
    (this.clearings ||= []).push(...washburneClearings());
  }

  stadium() {
    const st = this.world.stadiumArea;
    if (!st) return;
    const pts = st.pts;
    let cx = 0, cz = 0;
    for (const [x, z] of pts) { cx += x; cz += z; }
    cx /= pts.length; cz /= pts.length;
    // principal axis: ensure (ax, az) points NORTH (-z) and (rx, rz) points EAST (+x)
    let sxx = 0, szz = 0, sxz = 0;
    for (const [x, z] of pts) { sxx += (x - cx) ** 2; szz += (z - cz) ** 2; sxz += (x - cx) * (z - cz); }
    let ang = 0.5 * Math.atan2(2 * sxz, sxx - szz);
    if (Math.sin(ang) > 0) ang += Math.PI; // enforce -z (north)
    const ax = Math.cos(ang), az = Math.sin(ang); // NORTH unit vector
    const rx = -az, rz = ax; // EAST unit vector
    const toWorld = (l, w, y = 0) => [cx + ax * l + rx * w, base + y, cz + az * l + rz * w];

    const INNER = 0.56, TOP = 17.5, ROWS = 18;
    const base = st.level ?? terrainHeight(cx, cz);
    // South end zone (-ax, -az) is closed by the 2024 Garry Weber End Zone Complex
    const isSouthGap = (dx, dz) => {
      const l = Math.hypot(dx, dz) || 1;
      return (dx / l) * (-ax) + (dz / l) * (-az) > 0.76;
    };

    const seat = [], riser = [], aisle = [], backPos = [], backUV = [], wallCap = [], padWall = [], ribbon = [];
    const quad = (arr, a, b, c, d) => arr.push(...a, ...b, ...c, ...a, ...c, ...d);
    const quadUV = (arr, uv, a, b, c, d, u0, u1, v0, v1) => {
      arr.push(...a, ...b, ...c, ...a, ...c, ...d);
      uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
    };

    let extU = 0;
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % pts.length];
      const mx = (p0[0] + p1[0]) / 2 - cx, mz = (p0[1] + p1[1]) / 2 - cz;
      if (isSouthGap(mx, mz)) continue;
      const P = (p, s, yy) => [cx + (p[0] - cx) * s, yy, cz + (p[1] - cz) * s];
      const segLen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);

      // Crimson padded field wall around the inner edge of the bowl
      quad(padWall, P(p0, INNER, base + 0.05), P(p1, INNER, base + 0.05), P(p1, INNER, base + 1.35), P(p0, INNER, base + 1.35));
      quad(wallCap, P(p0, INNER, base + 1.35), P(p1, INNER, base + 1.35), P(p1, INNER + 0.012, base + 1.35), P(p0, INNER + 0.012, base + 1.35));

      for (let r = 0; r < ROWS; r++) {
        const s0 = INNER + ((1 - INNER) * r) / ROWS, s1 = INNER + ((1 - INNER) * (r + 1)) / ROWS;
        const y = base + 1.35 + ((TOP - 1.35) * (r + 1)) / ROWS;
        const yPrev = base + 1.35 + ((TOP - 1.35) * r) / ROWS;
        quad(seat, P(p0, s0, y), P(p1, s0, y), P(p1, s1, y), P(p0, s1, y));
        quad(riser, P(p0, s0, yPrev), P(p1, s0, yPrev), P(p1, s0, y), P(p0, s0, y));
        // Concrete aisle steps dividing sections every second bay
        if (i % 2 === 0 && segLen > 4) {
          const ap0 = [p0[0] + (p1[0] - p0[0]) * 0.45, p0[1] + (p1[1] - p0[1]) * 0.45];
          const ap1 = [p0[0] + (p1[0] - p0[0]) * 0.55, p0[1] + (p1[1] - p0[1]) * 0.55];
          quad(aisle, P(ap0, s0, y + 0.03), P(ap1, s0, y + 0.03), P(ap1, s1, y + 0.03), P(ap0, s1, y + 0.03));
        }
      }
      // Mid-bowl glowing SMU crimson LED ribbon fascia
      const sm = INNER + (1 - INNER) * 0.52;
      const ym = base + 1.35 + (TOP - 1.35) * 0.52;
      quad(ribbon, P(p0, sm, ym - 0.1), P(p1, sm, ym - 0.1), P(p1, sm, ym + 0.75), P(p0, sm, ym + 0.75));

      // Collegiate Georgian arched red-brick & limestone exterior wall
      const top = base + TOP + 2.4;
      const uNext = extU + segLen / 11;
      quadUV(backPos, backUV, [p0[0], base - 4, p0[1]], [p1[0], base - 4, p1[1]], [p1[0], top, p1[1]], [p0[0], top, p0[1]], extU, uNext, 0, 1);
      extU = uNext;
      // Limestone parapet coping along the top of the outer bowl wall
      quad(wallCap, [p0[0], top, p0[1]], [p1[0], top, p1[1]], P(p1, 0.978, top), P(p0, 0.978, top));
      quad(wallCap, [p0[0], top - 0.55, p0[1]], [p1[0], top - 0.55, p1[1]], [p1[0], top, p1[1]], [p0[0], top, p0[1]]);
    }

    const mk = (arr, matOrHex, rough = 0.84, metal = 0.04) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      g.computeVertexNormals();
      const mat = typeof matOrHex === 'string'
        ? new THREE.MeshStandardMaterial({ color: matOrHex, roughness: rough, metalness: metal, side: THREE.DoubleSide })
        : matOrHex;
      const m = new THREE.Mesh(g, mat);
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
      return m;
    };
    mk(seat, '#b8bec6', 0.48, 0.35); // realistic aluminum stadium bench seating
    mk(riser, '#9e1b30', 0.8, 0.04); // SMU red bowl risers
    mk(aisle, '#d2cdc2', 0.92, 0.0); // concrete section stairs
    mk(padWall, '#b5142b', 0.65, 0.05); // crimson padded field wall
    mk(wallCap, '#ebe4d4', 0.76, 0.02); // cast limestone cornice & coping
    const ribbonMat = new THREE.MeshStandardMaterial({ color: '#d81834', roughness: 0.3, emissive: '#ff2442', emissiveIntensity: 0.45, side: THREE.DoubleSide });
    this.nightGlows.push({ mat: ribbonMat, max: 1.4 });
    mk(ribbon, ribbonMat);

    // Textured Collegiate Georgian Arched Brick Exterior Facade
    const extGeo = new THREE.BufferGeometry();
    extGeo.setAttribute('position', new THREE.Float32BufferAttribute(backPos, 3));
    extGeo.setAttribute('uv', new THREE.Float32BufferAttribute(backUV, 2));
    extGeo.computeVertexNormals();
    const extMesh = new THREE.Mesh(extGeo, new THREE.MeshStandardMaterial({ map: stadiumFacadeTexture(), roughness: 0.86, metalness: 0.04, side: THREE.DoubleSide }));
    extMesh.castShadow = extMesh.receiveShadow = true;
    this.group.add(extMesh);

    const suiteGlassMat = new THREE.MeshStandardMaterial({ color: '#1b2735', roughness: 0.1, metalness: 0.55, emissive: '#ffdf9e', emissiveIntensity: 0 });
    this.nightGlows.push({ mat: suiteGlassMat, max: 0.95 });
    const brickStd = stdMat('#a44636', 0.88, 0.02);
    const stoneStd = stdMat('#ece5d5', 0.74, 0.02);
    const slateStd = stdMat('#4d555e', 0.72, 0.08);
    const darkTrim = stdMat('#1c212a', 0.45, 0.45);

    // =========================================================================
    // 1. WEST SIDELINE: 3-Level Collegiate Georgian Press Box & Luxury Suites
    // =========================================================================
    const pbPos = toWorld(0, -56, TOP + 1.2);
    const pb = new THREE.Group();
    pb.position.set(pbPos[0], pbPos[1], pbPos[2]);
    pb.rotation.y = -ang; // local +x = NORTH, local +z = EAST (facing field!)
    // Main 3-story brick tower
    const pbBody = new THREE.Mesh(new THREE.BoxGeometry(72, 13.5, 11.5), brickStd);
    pbBody.position.set(0, 6.75, 0); pbBody.castShadow = pbBody.receiveShadow = true;
    pb.add(pbBody);
    // Horizontal limestone belt courses & grand Georgian cornice
    for (const cy of [0.4, 4.7, 9.0, 13.7]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(73.4, cy > 13 ? 0.85 : 0.45, 12.4), stoneStd);
      band.position.set(0, cy, 0);
      pb.add(band);
    }
    // 3 tiers of luxury club & press box glass overlooking the 50-yard line
    for (const gy of [2.6, 6.9, 11.2]) {
      const gl = new THREE.Mesh(new THREE.BoxGeometry(66, 2.8, 0.35), suiteGlassMat);
      gl.position.set(0, gy, 5.7); // facing East toward field
      const glBack = new THREE.Mesh(new THREE.BoxGeometry(62, 2.2, 0.3), suiteGlassMat);
      glBack.position.set(0, gy, -5.7);
      pb.add(gl, glBack);
    }
    // White classical pilasters dividing suite bays
    for (let px = -33; px <= 33; px += 11) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.95, 13.5, 12.1), stoneStd);
      pil.position.set(px, 6.75, 0);
      pb.add(pil);
    }
    // Sloped Georgian slate roof + central white pediment & "GERALD J. FORD STADIUM" fascia
    const pbRoof = new THREE.Mesh(new THREE.BoxGeometry(72.6, 2.2, 11.8), slateStd);
    pbRoof.position.set(0, 15.1, 0);
    const pbSign = new THREE.Mesh(new THREE.PlaneGeometry(32, 1.8), new THREE.MeshStandardMaterial({ map: friezeLabelTexture('GERALD J. FORD STADIUM'), roughness: 0.7 }));
    pbSign.position.set(0, 13.9, 6.25);
    pb.add(pbRoof, pbSign);
    this.group.add(pb);
    this.extraAnchors.push(new THREE.Vector3(pbPos[0], pbPos[1] + 16, pbPos[2]));

    // =========================================================================
    // 2. SOUTH END ZONE: 2024 Garry Weber End Zone Complex ($100M HOK design)
    // =========================================================================
    const gwPos = toWorld(-68, 0, 0);
    const gw = new THREE.Group();
    gw.position.set(gwPos[0], gwPos[1], gwPos[2]);
    gw.rotation.y = -ang + Math.PI / 2; // local +z faces NORTH (into the field!)
    // Ground-level field suites & central player tunnel
    const gwLowerL = new THREE.Mesh(new THREE.BoxGeometry(28, 5.2, 18), brickStd); gwLowerL.position.set(-19, 2.6, 0); gwLowerL.castShadow = true;
    const gwLowerR = new THREE.Mesh(new THREE.BoxGeometry(28, 5.2, 18), brickStd); gwLowerR.position.set(19, 2.6, 0); gwLowerR.castShadow = true;
    const tunnelArch = new THREE.Mesh(new THREE.BoxGeometry(10.5, 5.2, 16), darkTrim); tunnelArch.position.set(0, 2.6, -1.5);
    const fieldSuites = new THREE.Mesh(new THREE.BoxGeometry(58, 3.0, 0.4), suiteGlassMat); fieldSuites.position.set(0, 2.4, 9.05);
    gw.add(gwLowerL, gwLowerR, tunnelArch, fieldSuites);

    // Mid-level (Level 2) open-air club balcony, loge boxes & Flanagan Training Table glass
    const gwDeck2 = new THREE.Mesh(new THREE.BoxGeometry(74, 0.9, 21), stoneStd); gwDeck2.position.set(0, 5.6, 1.2);
    const gwMid = new THREE.Mesh(new THREE.BoxGeometry(70, 6.4, 18), brickStd); gwMid.position.set(0, 9.2, -0.5); gwMid.castShadow = true;
    const gwMidGlass = new THREE.Mesh(new THREE.BoxGeometry(62, 4.4, 0.4), suiteGlassMat); gwMidGlass.position.set(0, 9.3, 8.6);
    const gwClubRail = new THREE.Mesh(new THREE.BoxGeometry(72, 1.1, 0.25), darkTrim); gwClubRail.position.set(0, 6.6, 11.4);
    gw.add(gwDeck2, gwMid, gwMidGlass, gwClubRail);

    // Upper-level (Level 3) Armstrong Football Center + Collegiate Georgian arched colonnade & cornice
    const gwDeck3 = new THREE.Mesh(new THREE.BoxGeometry(74, 0.85, 20), stoneStd); gwDeck3.position.set(0, 12.8, 0.4);
    const gwTop = new THREE.Mesh(new THREE.BoxGeometry(72, 6.8, 17.5), brickStd); gwTop.position.set(0, 16.6, -0.6); gwTop.castShadow = true;
    const gwTopGlass = new THREE.Mesh(new THREE.BoxGeometry(60, 3.8, 0.4), suiteGlassMat); gwTopGlass.position.set(0, 16.8, 8.2);
    const gwCornice = new THREE.Mesh(new THREE.BoxGeometry(75, 1.2, 19.5), stoneStd); gwCornice.position.set(0, 20.5, -0.4);
    const gwRoof = new THREE.Mesh(new THREE.BoxGeometry(72, 1.8, 17.5), slateStd); gwRoof.position.set(0, 22.0, -0.6);
    // Classical limestone pilasters across both field-facing & Mockingbird-facing facades
    for (let px = -32; px <= 32; px += 8) {
      const colF = new THREE.Mesh(new THREE.BoxGeometry(1.1, 14.5, 1.1), stoneStd); colF.position.set(px, 13.0, 8.9);
      const colB = new THREE.Mesh(new THREE.BoxGeometry(1.2, 20.0, 1.2), stoneStd); colB.position.set(px, 10.2, -9.5);
      gw.add(colF, colB);
    }
    // Glowing SMU crimson ribbon across the Garry Weber facade + engraved building name
    const gwRibbon = new THREE.Mesh(new THREE.BoxGeometry(72, 1.0, 0.3), ribbonMat); gwRibbon.position.set(0, 12.8, 10.5);
    const gwPlaque = new THREE.Mesh(new THREE.PlaneGeometry(36, 1.8), new THREE.MeshStandardMaterial({ map: friezeLabelTexture('GARRY WEBER END ZONE COMPLEX'), roughness: 0.7 }));
    gwPlaque.position.set(0, 20.5, 9.45);
    const gwPlaqueBack = gwPlaque.clone(); gwPlaqueBack.position.set(0, 20.5, -10.2); gwPlaqueBack.rotation.y = Math.PI;
    gw.add(gwDeck3, gwTop, gwTopGlass, gwCornice, gwRoof, gwRibbon, gwPlaque, gwPlaqueBack);
    this.group.add(gw);
    this.extraAnchors.push(new THREE.Vector3(gwPos[0], base + 22, gwPos[2]));

    // =========================================================================
    // 3. NORTH END ZONE: Giant SMU Mustangs HD Video Scoreboard + Brick Piers
    // =========================================================================
    const sbPos = toWorld(76, 0, TOP + 1.5);
    const sbG = new THREE.Group();
    sbG.position.set(sbPos[0], sbPos[1], sbPos[2]);
    sbG.rotation.y = -ang - Math.PI / 2; // local +z faces SOUTH (into the field!)
    const sbFrame = new THREE.Mesh(new THREE.BoxGeometry(28, 12.5, 2.0), darkTrim); sbFrame.position.set(0, 9.8, 0); sbFrame.castShadow = true;
    const sbCap = new THREE.Mesh(new THREE.BoxGeometry(29.2, 0.85, 2.6), stoneStd); sbCap.position.set(0, 16.4, 0);
    const sbPillarL = new THREE.Mesh(new THREE.BoxGeometry(2.6, 16.5, 2.6), brickStd); sbPillarL.position.set(-14.6, 8.2, 0); sbPillarL.castShadow = true;
    const sbPillarR = new THREE.Mesh(new THREE.BoxGeometry(2.6, 16.5, 2.6), brickStd); sbPillarR.position.set(14.6, 8.2, 0); sbPillarR.castShadow = true;
    const sbTex = scoreboardTexture();
    this.scoreboard = sbTex.userData.draw;
    const sbScreenMat = new THREE.MeshStandardMaterial({ map: sbTex, roughness: 0.22, emissive: '#ffffff', emissiveMap: sbTex, emissiveIntensity: 0.55 });
    this.nightGlows.push({ mat: sbScreenMat, max: 1.4 });
    const sbScreen = new THREE.Mesh(new THREE.PlaneGeometry(25.6, 10.6), sbScreenMat); sbScreen.position.set(0, 9.8, 1.05);
    const sbScreenBack = new THREE.Mesh(new THREE.PlaneGeometry(25.6, 10.6), sbScreenMat); sbScreenBack.position.set(0, 9.8, -1.05); sbScreenBack.rotation.y = Math.PI;
    sbG.add(sbFrame, sbCap, sbPillarL, sbPillarR, sbScreen, sbScreenBack);
    this.group.add(sbG);
    this.extraAnchors.push(new THREE.Vector3(sbPos[0], sbPos[1] + 16, sbPos[2]));

    // =========================================================================
    // 4. 2025 NATURAL GRASS FIELD, GOALPOSTS, PYLONS, SIDELINE BENCHES & PLAY CLOCKS
    // =========================================================================
    const fieldLen = 110, fieldW = 49;
    const tex = fieldTexture();
    const fg = new THREE.PlaneGeometry(fieldLen + 10, fieldW + 10);
    fg.rotateX(-Math.PI / 2);
    const field = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0 }));
    field.rotation.y = -ang;
    field.position.set(cx, base + 0.13, cz);
    field.receiveShadow = true;
    this.group.add(field);

    // Goalposts with crimson base pads + 8 bright orange end-zone pylons + play clocks
    const gpMat = stdMat('#f4cc44', 0.3, 0.6);
    const padMat = stdMat('#c8102e', 0.72, 0.05);
    const pylonMat = stdMat('#ff5e14', 0.55, 0.05);
    for (const s of [-1, 1]) {
      const gpP = toWorld(s * 54.8, 0, 0.13);
      const gp = new THREE.Group();
      gp.position.set(gpP[0], gpP[1], gpP[2]);
      gp.rotation.y = -ang + (s < 0 ? Math.PI : 0);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 1.8, 10), padMat); pad.position.set(0, 0.9, 0);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 3.2, 8), gpMat); post.position.set(0, 1.6, 0);
      const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 5.65, 8), gpMat); cross.rotation.x = Math.PI / 2; cross.position.set(0, 3.1, 0);
      const upL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 7.6, 8), gpMat); upL.position.set(0, 6.9, -2.82);
      const upR = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 7.6, 8), gpMat); upR.position.set(0, 6.9, 2.82);
      gp.add(pad, post, cross, upL, upR);
      this.group.add(gp);

      // End-zone corner pylons
      for (const gl of [s * 45.7, s * 54.8]) {
        for (const gwSide of [-24.4, 24.4]) {
          const pp = toWorld(gl, gwSide, 0.35);
          const py = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.48, 0.16), pylonMat);
          py.position.set(pp[0], pp[1], pp[2]);
          this.group.add(py);
        }
      }
    }

    // Sideline team benches & SMU crimson medical/coach tents on both sidelines
    const benchMat = stdMat('#cfd4da', 0.45, 0.55);
    const tentRed = stdMat('#c8102e', 0.85, 0.0);
    const tentBlue = stdMat('#354ca1', 0.85, 0.0);
    for (const side of [-1, 1]) {
      for (const bl of [-18, 0, 18]) {
        const bp = toWorld(bl, side * 27.5, 0.42);
        const bench = new THREE.Mesh(new THREE.BoxGeometry(10, 0.12, 0.55), benchMat);
        bench.position.set(bp[0], bp[1], bp[2]);
        bench.rotation.y = -ang;
        this.group.add(bench);
      }
      const tp = toWorld(side * -12, side * 29.8, 1.3);
      const tent = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.4, 3.2), side < 0 ? tentRed : tentBlue);
      tent.position.set(tp[0], tp[1], tp[2]);
      tent.rotation.y = -ang;
      tent.castShadow = true;
      this.group.add(tent);
    }

    // =========================================================================
    // 5. FOUR STADIUM LIGHT TOWERS (multi-bank LED arrays + web-swing anchors!)
    // =========================================================================
    const bankMat = new THREE.MeshStandardMaterial({ color: '#eef2f6', roughness: 0.35, metalness: 0.25, emissive: '#fff7e2', emissiveIntensity: 0 });
    this.nightGlows.push({ mat: bankMat, max: 2.1 });
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const lp = toWorld(u * 66, v * 50, 0);
      const pole = mesh(new THREE.CylinderGeometry(0.48, 0.85, 42, 10), '#7e8790', true, 0.5, 0.55);
      pole.position.set(lp[0], lp[1] + 21, lp[2]);
      const bankG = new THREE.Group();
      bankG.position.set(lp[0], lp[1] + 42.5, lp[2]);
      bankG.lookAt(cx, base + 12, cz);
      const rack = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.2, 0.7), darkTrim);
      const lights = new THREE.Mesh(new THREE.BoxGeometry(6.6, 3.6, 0.4), bankMat); lights.position.z = 0.35;
      bankG.add(rack, lights);
      this.group.add(pole, bankG);
      this.extraAnchors.push(new THREE.Vector3(lp[0], lp[1] + 41, lp[2]));
    }

    // Walkable stadium bowl height function
    const world = this.world;
    const sb = bbox(pts);
    world.heightFns.push((x, z) => {
      if (x < sb.minx || x > sb.maxx || z < sb.minz || z > sb.maxz) return -Infinity;
      const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (d < 1) return -Infinity;
      if (isSouthGap(dx, dz)) return -Infinity;
      const D = rayToPoly(cx, cz, dx / d, dz / d, pts);
      if (!isFinite(D)) return -Infinity;
      const s = d / D;
      if (s < INNER || s > 1) return -Infinity;
      const r = Math.min(ROWS - 1, Math.floor(((s - INNER) / (1 - INNER)) * ROWS));
      return base + 1.35 + ((TOP - 1.35) * (r + 1)) / ROWS;
    });
    let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
    for (const [x, z] of pts) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
    world.named.push({ name: st.name || 'Gerald J. Ford Stadium', pts, area: true, minx, maxx, minz, maxz });
    this.stadiumCenter = new THREE.Vector3(cx, base, cz);
    this.stadiumInfo = { cx, cz, base, ax, az, rx, rz, pts, INNER, TOP, ROWS, isSouthGap, toWorld };
  }

  // ---------- Flagpole with a waving Texas flag ----------
  flagpole() {
    const p = this.world.data.pois.find((q) => q.t === 'flagpole');
    if (!p) return;
    const gy = terrainUnder(circlePts(p.x, p.z, 3.2)).max;
    const pole = mesh(new THREE.CylinderGeometry(0.11, 0.2, 22, 10), '#e8eaed', true, 0.3, 0.7);
    pole.position.set(p.x, gy + 11, p.z);
    const ball = mesh(new THREE.SphereGeometry(0.32, 10, 8), '#e0b84c', true, 0.25, 0.82);
    ball.position.set(p.x, gy + 22.25, p.z);
    // Tiered octagonal limestone & brick Flagpole Plaza plinth
    const tier1 = mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.45, 8), '#a64d3b', true, 0.88);
    tier1.position.set(p.x, gy - 0.1, p.z);
    const tier2 = mesh(new THREE.CylinderGeometry(2.3, 2.5, 0.55, 8), '#e3dccb', true, 0.78);
    tier2.position.set(p.x, gy + 0.35, p.z);
    const tier3 = mesh(new THREE.CylinderGeometry(0.7, 1.0, 0.65, 8), '#ece6d8', true, 0.74);
    tier3.position.set(p.x, gy + 0.9, p.z);
    this.group.add(pole, ball, tier1, tier2, tier3);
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
    this.extraAnchors.push(new THREE.Vector3(p.x, gy + 21, p.z));
    // the aerial-photo tree detector reads the plaza planters as crowns, which swallowed the pole: keep the plaza open
    (this.clearings ||= []).push([p.x, p.z, 6.5]);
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
        (this.tailgateSpots ||= []).push([x, zz, side]);
      }
      zone.push([xc, z]);
    }
    for (const [c, parts] of Object.entries(canopyParts)) this.group.add(mesh(mergeGeometries(parts), c));
    this.group.add(mesh(mergeGeometries(legParts), '#cfcfcf'));
    this.group.add(mesh(mergeGeometries(tableParts), '#f4f4f0'));
    const L = zone.map(([x, z]) => [x - 26, z]), Rr = zone.map(([x, z]) => [x + 26, z]).reverse();
    this.boulevardZone = L.concat(Rr);
    this.boulevardMid = new THREE.Vector3(xAt(380), 0, 380);
    this.boulevardXAt = xAt;

    // Classic SMU Brick & Limestone Gateway Piers framing Bishop Boulevard (north & south)
    const pierLanternMat = new THREE.MeshStandardMaterial({ color: '#f7f1e3', roughness: 0.25, emissive: '#ffd280', emissiveIntensity: 0 });
    this.nightGlows.push({ mat: pierLanternMat, max: 2.0 });
    for (const pz of [282, 478]) {
      const xc = xAt(pz);
      for (const side of [-1, 1]) {
        const px = xc + side * 11.5;
        const py = terrainHeight(px, pz);
        const pier = new THREE.Group();
        pier.position.set(px, py, pz);
        const plinth = mesh(new THREE.BoxGeometry(1.55, 0.7, 1.55), '#e4dccb', true, 0.8); plinth.position.y = 0.35;
        const shaft = mesh(new THREE.BoxGeometry(1.22, 3.1, 1.22), '#a54a39', true, 0.88); shaft.position.y = 2.2;
        const cap = mesh(new THREE.BoxGeometry(1.5, 0.34, 1.5), '#ede6d6', true, 0.76); cap.position.y = 3.9;
        const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.6, 0.45), pierLanternMat); lantern.position.y = 4.35;
        const roof = mesh(new THREE.ConeGeometry(0.42, 0.3, 4).rotateY(Math.PI / 4), '#1c2026', false, 0.45, 0.65); roof.position.y = 4.8;
        pier.add(plinth, shaft, cap, lantern, roof);
        this.group.add(pier);
        this.world.addCircleCollider(px, pz, 0.85, py + 4.8);
      }
    }
  }

  /** Manicured boxwood hedges, crimson/white SMU flowerbeds, and bronze Mustang monument on the Main Quad. */
  mainQuadGardens() {
    const hedgeMat = stdMat('#2c5228', 0.94, 0.0);
    const soilMat = stdMat('#4a3728', 0.96, 0.0);
    const redFlower = stdMat('#d41c38', 0.85, 0.0);
    const whiteFlower = stdMat('#f6f3ec', 0.85, 0.0);
    const stoneMat = stdMat('#e4dccb', 0.8, 0.02);

    // Symmetrical manicured flowerbeds flanking the Main Quad approach to Dallas Hall
    const bedSpots = [
      [-28, 108], [-4, 108],
      [-28, 152], [-4, 152],
      [-28, 198], [-4, 198],
    ];
    for (const [bx, bz] of bedSpots) {
      const gy = terrainHeight(bx, bz);
      if (this.world.solidAt(bx, gy + 0.5, bz)) continue;
      const g = new THREE.Group();
      g.position.set(bx, gy, bz);
      const curb = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.28, 2.2), stoneMat); curb.position.y = 0.14; curb.receiveShadow = true;
      const soil = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.24, 1.8), soilMat); soil.position.y = 0.16;
      const hedge = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.55, 0.52), hedgeMat); hedge.position.set(0, 0.48, -0.45); hedge.castShadow = true;
      g.add(curb, soil, hedge);
      for (let i = -3; i <= 3; i++) {
        const fl = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), i % 2 === 0 ? redFlower : whiteFlower);
        fl.position.set(i * 0.48, 0.36, 0.35);
        fl.scale.set(1.1, 0.72, 1.1);
        g.add(fl);
      }
      this.group.add(g);
    }

    // Bronze Mustang monument on a limestone pedestal overlooking the Main Quad south of Dallas Hall
    const mx = -16, mz = 114;
    const my = terrainHeight(mx, mz);
    if (!this.world.solidAt(mx, my + 1, mz)) {
      const mg = new THREE.Group();
      mg.position.set(mx, my, mz);
      const ped1 = mesh(new THREE.BoxGeometry(2.6, 0.4, 3.2), '#e3dccb', true, 0.8); ped1.position.y = 0.2;
      const ped2 = mesh(new THREE.BoxGeometry(1.9, 1.25, 2.5), '#ebe4d4', true, 0.76); ped2.position.y = 1.02;
      const bronze = stdMat('#523f2c', 0.32, 0.78);
      // Stylized rearing bronze Mustang sculpture
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.5, 1.25), bronze); torso.position.set(0, 2.35, 0); torso.rotation.x = -0.35; torso.castShadow = true;
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.65, 0.36), bronze); neck.position.set(0, 2.8, 0.48); neck.rotation.x = -0.5; neck.castShadow = true;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.52), bronze); head.position.set(0, 3.05, 0.74); head.rotation.x = 0.45; head.castShadow = true;
      const hindL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.85, 0.18), bronze); hindL.position.set(-0.18, 1.98, -0.45); hindL.rotation.x = 0.15;
      const hindR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.85, 0.18), bronze); hindR.position.set(0.18, 1.98, -0.45); hindR.rotation.x = 0.15;
      const frontL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.75, 0.16), bronze); frontL.position.set(-0.18, 2.32, 0.56); frontL.rotation.x = -0.95;
      const frontR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.75, 0.16), bronze); frontR.position.set(0.18, 2.46, 0.62); frontR.rotation.x = -1.2;
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.65, 0.16), bronze); tail.position.set(0, 2.15, -0.74); tail.rotation.x = 0.55;
      mg.add(ped1, ped2, torso, neck, head, hindL, hindR, frontL, frontR, tail);
      this.group.add(mg);
      this.world.addCircleCollider(mx, mz, 1.4, my + 3.2);
    }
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
      // octagonal paved apron (the aerial photo's plaza is often a few metres off the OSM point)
      const apron = new THREE.RingGeometry(0.2, r + 4.2, 8, 5, Math.PI / 8);
      apron.rotateX(-Math.PI / 2);
      const ap = apron.attributes.position;
      for (let k = 0; k < ap.count; k++) ap.setY(k, terrainHeight(p.x + ap.getX(k), p.z + ap.getZ(k)) + 0.17);
      apron.computeVertexNormals();
      const apronMesh = new THREE.Mesh(apron, new THREE.MeshStandardMaterial({ color: '#a29b8e', roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      apronMesh.position.set(p.x, 0, p.z);
      apronMesh.receiveShadow = true;
      this.group.add(apronMesh);
      const rim = mesh(new THREE.CylinderGeometry(r + 0.35, r + 0.45, 1.6, 32, 1, true), '#e3dccb', true, 0.8);
      rim.position.set(p.x, wy - 0.55, p.z);
      const lip = mesh(new THREE.TorusGeometry(r + 0.2, 0.25, 8, 32).rotateX(Math.PI / 2), '#ece6d8', true, 0.74);
      lip.position.set(p.x, wy + 0.22, p.z);
      // Two-tier carved limestone center basin
      const col1 = mesh(new THREE.CylinderGeometry(0.45, 0.65, 1.35, 16), '#e5decb', true, 0.76);
      col1.position.set(p.x, wy + 0.65, p.z);
      const bowl1 = mesh(new THREE.CylinderGeometry(1.55, 0.55, 0.42, 20), '#ece6d8', true, 0.72);
      bowl1.position.set(p.x, wy + 1.35, p.z);
      const col2 = mesh(new THREE.CylinderGeometry(0.28, 0.4, 0.9, 12), '#e5decb', true, 0.76);
      col2.position.set(p.x, wy + 1.9, p.z);
      const bowl2 = mesh(new THREE.CylinderGeometry(0.88, 0.32, 0.3, 16), '#ece6d8', true, 0.72);
      bowl2.position.set(p.x, wy + 2.35, p.z);
      this.group.add(lip, rim, col1, bowl1, col2, bowl2);
      const jetMat = new THREE.MeshStandardMaterial({ color: '#eaf6ff', roughness: 0.15, transparent: true, opacity: 0.62, emissive: '#8ab4d8', emissiveIntensity: 0.22 });
      const jet = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.2, 12, 1, true), jetMat);
      jet.position.set(p.x, wy + 3.4, p.z);
      jet.rotation.x = Math.PI;
      const spray = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 0.8, 1.35, 16, 1, true), jetMat);
      spray.position.set(p.x, wy + 0.75, p.z);
      this.group.add(jet, spray);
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
      if (p.n === 'Horse and Rider') { // Marino Marini: a stiff-legged horse, neck thrust forward, rider flung back with arms wide
        plinth.scale.set(1.6, 1.6, 2.4); plinth.position.y = 0.48;
        const hr = bronzeHorse(bronzeMat(), { fl: [-0.05, 0], fr: [0.05, 0], hl: [0.08, 0], hr: [-0.06, 0], neck: 1.25, head: 0.55, tail: 0.35, lift: -0.05 });
        hr.scale.setScalar(0.95);
        const rider = new THREE.Group(); rider.position.set(0, 0.36, -0.08); rider.rotation.x = -0.35;
        const rb = bronzeMat();
        const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.5, 4, 10), rb); torso.position.y = 0.4; rider.add(torso);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), rb); head.position.y = 0.88; rider.add(head);
        for (const sd of [-1, 1]) {
          const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.7, 8).translate(0, -0.35, 0), rb); arm.position.set(sd * 0.18, 0.62, 0); arm.rotation.z = sd * -1.9; rider.add(arm);
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.75, 8).translate(0, -0.37, 0), rb); leg.position.set(sd * 0.22, 0.05, 0); leg.rotation.z = sd * 0.25; leg.rotation.x = -0.3; rider.add(leg);
        }
        hr.userData.body.add(rider);
        groundOn(hr, 0.96); g.add(hr);
      } else if (p.n === 'Sho') { // Jaume Plensa: a tall, serene girl's head in white steel mesh
        plinth.scale.set(1.5, 0.5, 1.5); plinth.position.y = 0.15;
        const mat2 = new THREE.MeshStandardMaterial({ color: '#f4f3ee', map: meshGridTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.45, metalness: 0.3 });
        const head = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 40), mat2);
        const pos = head.geometry.attributes.position, v = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) { // sculpt: elongated skull, narrow face, chin, nose ridge
          v.fromBufferAttribute(pos, i);
          let { x, y, z } = v;
          const face = Math.max(0, z);
          x *= 0.78 - 0.12 * Math.max(0, -y);
          z *= 0.95;
          if (y < 0) { z *= 1 - 0.25 * -y; x *= 1 - 0.3 * -y; }
          z += 0.1 * Math.exp(-((x / 0.08) ** 2) - (((y + 0.05) / 0.22) ** 2)) * face; // nose
          pos.setXYZ(i, x * 1.55, y * 2.3, z * 1.75);
        }
        head.geometry.computeVertexNormals();
        head.position.y = 0.3 + 2.3 * 0.95; head.rotation.y = Math.PI / 2;
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 1.2, 28, 1, true), mat2);
        neck.position.y = 0.9;
        g.add(head, neck);
      } else if (p.n === 'Wave') {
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

  // ---------- bronze statues: the SMU Mustangs and Doak Walker ----------
  statues() {
    const W = this.world;
    (this.clearings ||= []).push([302, 516, 7], [285, 733, 8.5]);
    // "SMU Mustangs" (2005): three 1.5x life-size bronze mustangs stampeding across a granite base at the
    // north end of Mustang Mall, by Binkley Avenue.
    {
      const x = 302, z = 516, y = terrainHeight(x, z);
      const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = -Math.PI / 2 + 0.25;
      const pave = mesh(new THREE.CylinderGeometry(1, 1, 0.12, 48), '#d6cebd', false, 0.9);
      pave.scale.set(6.2, 1, 9.0); pave.position.y = 0.04;
      const base = mesh(new THREE.CylinderGeometry(1, 1.08, 0.75, 40), '#7b7166', true, 0.88);
      base.scale.set(3.4, 1, 6.6); base.position.y = 0.37;
      const cap = mesh(new THREE.CylinderGeometry(1, 1, 0.08, 40), '#8b8174', false, 0.8);
      cap.scale.set(3.3, 1, 6.5); cap.position.y = 0.78;
      g.add(pave, base, cap);
      const herd = [
        { at: [0.3, 2.6], rot: 0.05, pose: { fl: [-0.95, -0.05], fr: [-0.55, 0.9], hl: [0.85, 0.35], hr: [0.15, 0.2], neck: 0.85, head: 1.4, tail: 1.2, pitch: 0.06 } },
        { at: [-1.6, -0.6], rot: -0.08, pose: { fl: [-0.35, 1.7], fr: [0.15, 1.2], hl: [-0.55, 0.55], hr: [-0.25, 0.4], neck: 0.55, head: 1.75, tail: 1.0, pitch: -0.08 } },
        { at: [1.5, -3.1], rot: 0.12, pose: { fl: [-0.9, 1.5], fr: [-0.5, 1.8], hl: [0.25, 0.25], hr: [-0.1, 0.3], neck: 0.35, head: 1.8, tail: 0.75, pitch: -0.36 } },
      ];
      for (const hd of herd) {
        const hz = bronzeHorse(bronzeMat(), hd.pose);
        hz.scale.setScalar(1.5);
        hz.position.set(hd.at[0], 0, hd.at[1]); hz.rotation.y = hd.rot;
        groundOn(hz, 0.82);
        g.add(hz);
      }
      this.group.add(g);
      W.addCircleCollider(x, z, 3.6, y + 3.5);
      for (const k of [-1, 1]) W.addCircleCollider(x + Math.sin(g.rotation.y) * 3.6 * k, z + Math.cos(g.rotation.y) * 3.6 * k, 2.6, y + 3.5);
      W.named.unshift({ name: 'SMU Mustangs', sub: 'Bronze · 2005', pts: circlePts(x, z, 9), zone: true, minx: x - 9, maxx: x + 9, minz: z - 9, maxz: z + 9 });
    }
    // Doak Walker (SMU's 1948 Heisman winner) breaking a tackle, ball tucked, on a dark granite pedestal
    // in a raised round plaza ringed by a clipped hedge, NE of Ford Stadium.
    {
      const x = 285, z = 733, y = terrainHeight(x, z);
      const g = new THREE.Group(); g.position.set(x, y, z);
      const disk = mesh(new THREE.CylinderGeometry(7.4, 7.6, 0.34, 48), '#d3cab8', false, 0.9);
      disk.position.y = 0.17; g.add(disk);
      const inlay = mesh(new THREE.RingGeometry(3.0, 3.4, 48).rotateX(-Math.PI / 2), '#8e2433', false, 0.8);
      inlay.position.y = 0.35; g.add(inlay);
      // hedge ring with four openings
      const hedgeMat = stdMat('#33502a', 0.95, 0);
      const segs = [];
      for (let a = 0; a < Math.PI * 2; a += 0.11) { const m4 = a % (Math.PI / 2); if (m4 < 0.28 || m4 > Math.PI / 2 - 0.28) continue; segs.push(a); }
      const hedge = new THREE.InstancedMesh(new THREE.BoxGeometry(0.95, 0.95, 0.9), hedgeMat, segs.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1);
      segs.forEach((a, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a); m.compose(new THREE.Vector3(Math.cos(a) * 8.3, 0.45, Math.sin(a) * 8.3), q, S); hedge.setMatrixAt(i, m); });
      hedge.castShadow = hedge.receiveShadow = true;
      g.add(hedge);
      // pedestal
      const ped = mesh(new THREE.BoxGeometry(1.7, 1.7, 1.7), '#2e2b2b', true, 0.35, 0.1);
      ped.position.y = 0.34 + 0.85;
      const pcap = mesh(new THREE.BoxGeometry(1.95, 0.18, 1.95), '#3a3636', true, 0.3, 0.1);
      pcap.position.y = 0.34 + 1.79;
      const pbase = mesh(new THREE.BoxGeometry(2.1, 0.3, 2.1), '#3a3636', true, 0.4, 0.1);
      pbase.position.y = 0.34 + 0.15;
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), new THREE.MeshStandardMaterial({ map: plaqueTexture(['DOAK WALKER', 'SMU 1945 · 1947–49', 'HEISMAN TROPHY 1948']), metalness: 0.7, roughness: 0.4 }));
      plaque.position.set(0, 0.34 + 0.95, 0.861);
      g.add(ped, pcap, pbase, plaque);
      const fig = bronzeRunner(bronzeMat());
      fig.scale.setScalar(1.25);
      groundOn(fig, 0.34 + 1.88);
      g.add(fig);
      g.rotation.y = Math.atan2(191 - x, 852 - z); // charging toward the stadium
      this.group.add(g);
      W.addCircleCollider(x, z, 1.3, y + 4.6);
      W.addHeightPatch(x - 7.6, x + 7.6, z - 7.6, z + 7.6, (px, pz) => (Math.hypot(px - x, pz - z) < 7.4 ? y + 0.34 : null));
      W.named.unshift({ name: 'Doak Walker Statue', sub: 'Heisman Trophy · 1948', pts: circlePts(x, z, 8), zone: true, minx: x - 8, maxx: x + 8, minz: z - 8, maxz: z + 8 });
    }
  }

  // ---------- campus entrances ----------
  entrances() {
    const W = this.world;
    const BRICK = stdMat('#8f4636', 0.9, 0.02), LIME = stdMat('#e6dcc6', 0.8, 0.02);
    const box = (g, w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const lantern = (g, x, y, z) => {
      box(g, 0.12, 0.5, 0.12, stdMat('#1d1f22', 0.5, 0.5), x, y + 0.25, z);
      const glass = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), new THREE.MeshStandardMaterial({ color: '#f6f1e2', roughness: 0.4, emissive: '#ffd99a', emissiveIntensity: 0 }));
      glass.position.set(x, y + 0.75, z); g.add(glass);
      this.nightGlows?.push({ mat: glass.material, max: 1.6 });
    };
    // Main entrance: Bishop Boulevard at Mockingbird Lane -- curved Hyer-brick wing walls with limestone
    // coping and a carved limestone panel, looking straight up the Boulevard to Dallas Hall.
    {
      const cx = -38, cz = 965;
      for (const side of [-1, 1]) {
        const g = new THREE.Group();
        const gx = cx + side * 12.5, gy = terrainHeight(gx, cz);
        g.position.set(gx, gy, cz);
        g.rotation.y = side * 0.22; // flare open toward Mockingbird
        // central sign wall
        box(g, 6.2, 2.3, 0.7, BRICK, 0, 1.15, 0);
        box(g, 6.5, 0.22, 0.9, LIME, 0, 2.41, 0);
        box(g, 6.6, 0.35, 0.95, LIME, 0, 0.17, 0);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.25), new THREE.MeshStandardMaterial({ map: stoneSignTexture(['SOUTHERN METHODIST', 'UNIVERSITY']), roughness: 0.8 }));
        sign.position.set(0, 1.35, 0.36); g.add(sign);
        const back = sign.clone(); back.rotation.y = Math.PI; back.position.z = -0.36; g.add(back);
        // low wing walls stepping out to brick piers
        for (const k of [-1, 1]) {
          box(g, 3.4, 1.1, 0.5, BRICK, k * 4.8, 0.55, 0);
          box(g, 3.5, 0.16, 0.66, LIME, k * 4.8, 1.18, 0);
          box(g, 1.0, 2.9, 1.0, BRICK, k * 6.9, 1.45, 0);
          box(g, 1.25, 0.24, 1.25, LIME, k * 6.9, 3.02, 0);
          box(g, 0.7, 0.18, 0.7, LIME, k * 6.9, 3.22, 0);
          if (k === -side) lantern(g, k * 6.9, 3.3, 0); // lanterns on the piers nearest the road
        }
        this.group.add(g);
        for (let t = -7; t <= 7; t += 1.4) W.addCircleCollider(gx + Math.cos(g.rotation.y) * t, cz - Math.sin(g.rotation.y) * t, 0.6, gy + 3);
      }
      W.named.unshift({ name: 'Bishop Boulevard Entrance', sub: 'Main gate · Mockingbird Lane', pts: circlePts(cx, cz, 16), zone: true, minx: cx - 16, maxx: cx + 16, minz: cz - 16, maxz: cz + 16 });
    }
    // Class of 1922 gate pedestals: the old Hillcrest Avenue entrance at University Boulevard
    {
      const cx = -202, cz = 20;
      for (const side of [-1, 1]) {
        const g = new THREE.Group(), z = cz + side * 7.2, y = terrainHeight(cx, z);
        g.position.set(cx, y, z);
        box(g, 1.7, 0.45, 1.7, LIME, 0, 0.22, 0);
        box(g, 1.3, 0.3, 1.3, LIME, 0, 0.6, 0);
        box(g, 1.05, 2.1, 1.05, BRICK, 0, 1.8, 0);
        box(g, 1.4, 0.28, 1.4, LIME, 0, 2.99, 0);
        box(g, 0.9, 0.2, 0.9, LIME, 0, 3.23, 0);
        const urn = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.32, 0], [0.22, 0.12], [0.24, 0.3], [0.42, 0.62], [0.36, 0.8], [0.2, 0.86], [0.24, 0.95], [0, 0.98]].map(([a, b]) => new THREE.Vector2(a, b)), 20), LIME);
        urn.position.y = 3.33; urn.castShadow = true; g.add(urn);
        const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.45), new THREE.MeshStandardMaterial({ map: plaqueTexture(['CLASS OF', '1922']), metalness: 0.7, roughness: 0.4 }));
        plaque.position.set(-0.53, 1.9, 0); plaque.rotation.y = -Math.PI / 2; g.add(plaque);
        this.group.add(g);
        W.addCircleCollider(cx, z, 0.9, y + 4);
      }
      W.named.unshift({ name: 'Class of 1922 Gate', sub: 'Hillcrest Avenue entrance', pts: circlePts(cx, cz, 10), zone: true, minx: cx - 10, maxx: cx + 10, minz: cz - 10, maxz: cz + 10 });
    }
  }

  // Peruna Plaza: Michael G. Owen Jr.'s 1937 bronze of Peruna I asleep on a stone slab, moved to the south end
  // of Ford Stadium, where the Perunas are laid to rest.
  perunaMonument() {
    const x = 262, z = 944, y = terrainHeight(x, z);
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = -0.4;
    const pave = mesh(new THREE.CylinderGeometry(5.2, 5.2, 0.14, 40), '#d3cab8', false, 0.9); pave.position.y = 0.07;
    const ring = mesh(new THREE.RingGeometry(4.4, 5.2, 40).rotateX(-Math.PI / 2), '#8f4636', false, 0.9); ring.position.y = 0.15;
    const base = mesh(new THREE.BoxGeometry(2.9, 0.5, 1.7), '#7c766e', true, 0.6, 0.05); base.position.y = 0.39;
    const slab = mesh(new THREE.BoxGeometry(2.4, 0.45, 1.25), '#9b958b', true, 0.55, 0.05); slab.position.y = 0.86;
    const label = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.3), new THREE.MeshStandardMaterial({ map: stoneSignTexture(['PERUNA I']), roughness: 0.6 }));
    label.position.set(0, 0.86, 0.63);
    g.add(pave, ring, base, slab, label);
    // the sleeping pony: legs folded under, head laid down on the slab
    const m = bronzeMat(), pony = new THREE.Group();
    const add = (geo, px, py, pz) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.castShadow = true; pony.add(o); return o; };
    add(new THREE.CapsuleGeometry(0.3, 0.6, 6, 14).rotateZ(Math.PI / 2), 0, 0.3, 0).scale.set(1, 0.95, 1.05);
    add(new THREE.SphereGeometry(0.33, 14, 10), -0.42, 0.33, 0).scale.set(1, 0.95, 1.05); // quarters
    add(new THREE.SphereGeometry(0.3, 14, 10), 0.4, 0.3, 0); // chest
    const neck = add(new THREE.CylinderGeometry(0.13, 0.22, 0.6, 12), 0.68, 0.32, 0.12); neck.rotation.z = -1.05; neck.rotation.x = 0.3;
    const head = add(new THREE.CylinderGeometry(0.08, 0.13, 0.45, 12), 1.02, 0.12, 0.3); head.rotation.z = -1.45; head.rotation.y = -0.45;
    add(new THREE.SphereGeometry(0.1, 10, 8), 1.2, 0.1, 0.4);
    for (const sd of [-1, 1]) { const ear = add(new THREE.ConeGeometry(0.04, 0.12, 6), 0.84, 0.25, 0.22 + sd * 0.07); ear.rotation.z = -0.9; }
    for (const [lx, lz, ry] of [[0.3, 0.28, 0.2], [0.45, 0.25, -0.3], [-0.4, 0.3, 0.1], [-0.35, -0.28, -0.2]]) { const leg = add(new THREE.CapsuleGeometry(0.06, 0.38, 4, 8).rotateZ(Math.PI / 2), lx, 0.07, lz); leg.rotation.y = ry; }
    const tail = add(new THREE.CapsuleGeometry(0.05, 0.4, 4, 8), -0.75, 0.12, -0.18); tail.rotation.set(0.6, 0, 1.2);
    pony.position.y = 1.08; pony.scale.setScalar(0.95);
    g.add(pony);
    this.group.add(g);
    this.world.addCircleCollider(x, z, 1.5, y + 1.6);
    this.world.named.unshift({ name: 'Peruna Plaza', sub: 'Peruna I · 1937', pts: circlePts(x, z, 6), zone: true, minx: x - 6, maxx: x + 6, minz: z - 6, maxz: z + 6 });
    (this.clearings ||= []).push([x, z, 5]);
  }

  // Highland Park United Methodist Church (DeWitt & Lemmon, 1927): French Gothic, its tall stone
  // carillon tower beside the front facade a Mockingbird Lane landmark.
  hpumcTower() {
    const b = this.world.findNamed('Highland Park United Methodist Church');
    if (!b) return;
    const e = this.facadeEdge(b, [b.cx, 1060], 10);
    if (!e) return;
    const { dx, dz, nx, nz } = e;
    const S = 8.2, F = b.floor, H = 27.5;
    // stand the tower at the west end of the south front, half proud of it
    const end = dx < 0 ? [e.bx, e.bz] : [e.ax, e.az], tdir = dx < 0 ? [-dx, -dz] : [dx, dz];
    const tx = end[0] + tdir[0] * (S / 2 - 1.2) + nx * (S / 2 - 2), tz = end[1] + tdir[1] * (S / 2 - 1.2) + nz * (S / 2 - 2);
    const g = new THREE.Group(); g.position.set(tx, F, tz); g.rotation.y = Math.atan2(nx, nz);
    const stone = new Buf(true), col = new THREE.Color('#e2d6bb');
    const box = (x0, x1, y0, y1, z0, z1, c = col) => {
      const q = (A, B, C2, D, u0, u1) => stone.quad(A, B, C2, D, c, [u0 / 2.4, y0 / 1.2, u1 / 2.4, y0 / 1.2, u1 / 2.4, y1 / 1.2, u0 / 2.4, y1 / 1.2]);
      q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], x0, x1);
      q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], -x1, -x0);
      q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], -z1, -z0);
      q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], z0, z1);
      stone.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], c, [x0 / 2.4, z1 / 2.4, x1 / 2.4, z1 / 2.4, x1 / 2.4, z0 / 2.4, x0 / 2.4, z0 / 2.4]);
    };
    const h = S / 2;
    box(-h, h, -3, H, -h, h); // shaft
    // stepped corner buttresses with set-offs
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      for (const [y0, y1, p] of [[-3, 9, 0.9], [9, 17, 0.6], [17, 23, 0.3]]) { // clasping, stepping back at each set-off
        const xa = sx * (h - 1.1), xb = sx * (h + p), za = sz * (h - 1.1), zb = sz * (h + p);
        box(Math.min(xa, xb), Math.max(xa, xb), y0, y1, Math.min(za, zb), Math.max(za, zb));
      }
    }
    // string courses
    for (const y of [9, 17, H - 6.5]) box(-h - 0.2, h + 0.2, y - 0.3, y, -h - 0.2, h + 0.2, new THREE.Color('#eadfc6'));
    // crenellated parapet
    box(-h - 0.3, h + 0.3, H, H + 0.5, -h - 0.3, h + 0.3, new THREE.Color('#eadfc6'));
    for (let i = 0; i < 5; i++) {
      const o = -h + 0.5 + i * ((S - 1) / 4);
      for (const [x0, x1, z0, z1] of [[o - 0.4, o + 0.4, h - 0.1, h + 0.3], [o - 0.4, o + 0.4, -h - 0.3, -h + 0.1], [h - 0.1, h + 0.3, o - 0.4, o + 0.4], [-h - 0.3, -h + 0.1, o - 0.4, o + 0.4]]) box(x0, x1, H + 0.5, H + 1.4, z0, z1);
    }
    const sm = stone.mesh(ashlarMaterial()); g.add(sm);
    // corner pinnacles: octagonal shafts with crocketed spirelets
    const pin = stdMat('#e8dcc2', 0.8, 0.02);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 3.2, 8), pin); sh.position.set(sx * (h - 0.2), H + 1.6, sz * (h - 0.2));
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.55, 4.2, 8), pin); sp.position.set(sx * (h - 0.2), H + 5.3, sz * (h - 0.2));
      const fin = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), pin); fin.position.set(sx * (h - 0.2), H + 7.5, sz * (h - 0.2));
      for (const o of [sh, sp, fin]) { o.castShadow = true; g.add(o); }
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(h * 0.95, 3.2, 4), stdMat('#5d6670', 0.6, 0.3)); roof.rotation.y = Math.PI / 4; roof.position.y = H + 1.6; g.add(roof);
    // pointed-arch openings: tall belfry louvres, lancet windows below, a deep entry portal at the foot
    const dark = stdMat('#262a30', 0.7, 0.1), louv = stdMat('#5b5148', 0.8, 0.05), glass = stdMat('#33465a', 0.2, 0.5);
    for (let f = 0; f < 4; f++) {
      const ry = (f * Math.PI) / 2, ox = Math.sin(ry), oz = Math.cos(ry);
      const put = (geo, m2, u, y) => { const o = new THREE.Mesh(geo, m2); o.position.set(ox * (h + 0.02) + oz * u, y, oz * (h + 0.02) - ox * u); o.rotation.y = ry; g.add(o); return o; };
      for (const u of [-1.3, 1.3]) {
        put(pointedArchGeo(1.6, 6.2, 0.05), dark, u, H - 6.2);
        for (let k = 0; k < 7; k++) put(new THREE.BoxGeometry(1.5, 0.08, 0.12), louv, u, H - 5.8 + k * 0.62).rotation.x = 0.5;
      }
      put(pointedArchGeo(1.3, 4.6, 0.05), glass, 0, 11);
      if (f === 0) { put(pointedArchGeo(3.0, 5.2, 0.05), dark, 0, 0); put(pointedArchGeo(3.8, 6.0, 0.04), stdMat('#d5c8ab', 0.8), 0, -0.01); }
      put(new THREE.CircleGeometry(1.1, 24), stdMat('#f2ead6', 0.5, 0.1), 0, 19.6); // clock face
      put(new THREE.RingGeometry(1.1, 1.3, 24), stdMat('#c9a85a', 0.4, 0.6), 0, 19.6).position.y = 19.6;
    }
    this.group.add(g);
    // great rose window high in the front wall, beside the tower
    const rx = e.mx + tdir[0] * 3 + nx * 0.12, rz = e.mz + tdir[1] * 3 + nz * 0.12;
    const roseMat = new THREE.MeshStandardMaterial({ map: roseWindowTexture(), roughness: 0.35, metalness: 0.1, emissive: '#ffffff', emissiveMap: roseWindowTexture(true), emissiveIntensity: 0 });
    this.nightGlows.push({ mat: roseMat, max: 0.9 });
    const rose = new THREE.Mesh(new THREE.CircleGeometry(2.7, 48), roseMat);
    rose.position.set(rx, Math.min(b.h - 2.9, F + 10.5), rz); rose.rotation.y = Math.atan2(nx, nz);
    const roseRing = mesh(new THREE.TorusGeometry(2.85, 0.28, 8, 48), '#e6dabf', true, 0.8);
    roseRing.position.copy(rose.position); roseRing.rotation.y = rose.rotation.y;
    this.group.add(rose, roseRing);
    this.world.addCircleCollider(tx, tz, h + 0.8, F + H + 8);
    this.world.named.unshift({ name: 'Highland Park UMC Tower', sub: 'Carillon · 1927', pts: circlePts(tx, tz, 8), zone: true, minx: tx - 8, maxx: tx + 8, minz: tz - 8, maxz: tz + 8 });
  }

  // Fondren Science Building (Mark Lemmon, 1950): the science quad's most assertive building, crowned by a
  // tall Georgian clock tower whose cupola houses the SMU carillon.
  fondrenScienceTower() {
    const b = this.world.findNamed('Fondren Science');
    if (!b) return;
    const e = this.facadeEdge(b, [60, 0], 12);
    let x, z, ry = 0;
    if (e) { x = e.mx - e.nx * 6; z = e.mz - e.nz * 6; ry = Math.atan2(e.nx, e.nz); }
    else { const bb = bbox(b.pts); x = bb.cx; z = bb.cz; }
    if (!pointInPoly(x, z, b.pts)) { const bb = bbox(b.pts); x = bb.cx; z = bb.cz; }
    const g = new THREE.Group(); g.position.set(x, b.h, z); g.rotation.y = ry;
    const BR = '#8f4636';
    const add = (o, y) => { o.position.y = y; g.add(o); return o; };
    add(mesh(new THREE.BoxGeometry(6.2, 6.0, 6.2), BR, true, 0.88), 3.0 - 1.0); // brick stage, rooted into the roof
    add(mesh(new THREE.BoxGeometry(6.8, 0.5, 6.8), WHITE, true, 0.72), 5.25);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const q = mesh(new THREE.BoxGeometry(0.7, 5.0, 0.7), '#ebe4d4', true, 0.8); q.position.set(sx * 2.95, 2.0, sz * 2.95); g.add(q); } // quoins
    // white clock stage
    add(mesh(new THREE.BoxGeometry(5.2, 4.4, 5.2), WHITE, true, 0.7), 7.7);
    add(mesh(new THREE.BoxGeometry(5.8, 0.45, 5.8), '#f3efe6', true, 0.72), 10.1);
    const clockMat = new THREE.MeshStandardMaterial({ map: clockFaceTexture(), roughness: 0.3, emissive: '#fff4d6', emissiveMap: clockFaceTexture(), emissiveIntensity: 0 });
    this.nightGlows.push({ mat: clockMat, max: 1.0 });
    for (let f = 0; f < 4; f++) {
      const a = (f * Math.PI) / 2, clk = new THREE.Mesh(new THREE.CircleGeometry(1.55, 32), clockMat);
      clk.position.set(Math.sin(a) * 2.62, 7.8, Math.cos(a) * 2.62); clk.rotation.y = a; g.add(clk);
    }
    // open octagonal belfry: eight white columns around the carillon bells
    const colR = 2.1;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const c = mesh(new THREE.CylinderGeometry(0.17, 0.2, 3.4, 10), '#ffffff', true, 0.7); c.position.set(Math.cos(a) * colR, 12.0, Math.sin(a) * colR); g.add(c);
    }
    add(mesh(new THREE.CylinderGeometry(2.45, 2.45, 0.35, 8), '#f3efe6', true, 0.72), 10.45);
    add(mesh(new THREE.CylinderGeometry(2.55, 2.45, 0.6, 8), '#f3efe6', true, 0.72), 14.0);
    const bellMat = stdMat('#7b5a30', 0.35, 0.8);
    for (const [bx, by, bz, br] of [[0, 11.1, 0, 0.75], [0.9, 12.2, 0.3, 0.45], [-0.8, 12.3, -0.4, 0.42], [0.2, 12.9, -0.9, 0.32], [-0.3, 12.8, 0.9, 0.3]]) {
      const bell = new THREE.Mesh(new THREE.LatheGeometry([[0, br * 1.3], [br * 0.45, br * 1.25], [br * 0.6, br * 0.8], [br * 0.75, br * 0.25], [br, 0], [br * 0.9, 0]].map(([a, c]) => new THREE.Vector2(a, c)), 16), bellMat);
      bell.position.set(bx, by, bz); g.add(bell);
    }
    // copper dome, lantern and weathervane
    const dome = mesh(new THREE.SphereGeometry(2.35, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), '#7fae98', true, 0.55, 0.3); add(dome, 14.25); dome.scale.y = 0.9;
    add(mesh(new THREE.CylinderGeometry(0.55, 0.6, 1.3, 8), '#ffffff', true, 0.7), 16.9);
    add(mesh(new THREE.ConeGeometry(0.75, 1.1, 8), '#7fae98', true, 0.55, 0.3), 18.1);
    add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), '#d9b44a', true, 0.3, 0.8), 19.4);
    add(mesh(new THREE.SphereGeometry(0.16, 10, 8), '#d9b44a', true, 0.3, 0.8), 19.0);
    const vane = add(mesh(new THREE.BoxGeometry(0.06, 0.25, 0.9), '#d9b44a', false, 0.3, 0.8), 19.9);
    this.anim.push((t) => { vane.rotation.y = Math.sin(t * 0.07) * 0.8; });
    this.group.add(g);
    this.extraAnchors.push(new THREE.Vector3(x, b.h + 18, z));
  }

  /** Planting that has to know where the entrance stairs went (call after world.buildEntrances()). */
  planting() {
    this.foundationHedges();
    this.plazaPlanters();
    this.commonsGrasses();
    this.entranceMyrtles();
  }

  /** Shared placement tests for planting: on a walk or road, on paving, near an entrance, on a raised patch. */
  siteTests() {
    if (this._site) return this._site;
    const W = this.world;
    // footpaths + roads, so hedges never cut across a walk
    const SEG = 20, grid = new Map();
    for (const r of W.data.roads) {
      const p = toPts(r.p), hw = (r.w ?? 2) / 2 + (r.t === 'road' ? 0.7 : 0.15);
      for (let i = 1; i < p.length; i++) {
        const [ax, az] = p[i - 1], [bx, bz] = p[i];
        for (let gx = Math.floor((Math.min(ax, bx) - hw) / SEG); gx <= Math.floor((Math.max(ax, bx) + hw) / SEG); gx++)
          for (let gz = Math.floor((Math.min(az, bz) - hw) / SEG); gz <= Math.floor((Math.max(az, bz) + hw) / SEG); gz++) {
            const k = gx * 100003 + gz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push([ax, az, bx, bz, hw]);
          }
      }
    }
    const onWalk = (x, z) => {
      for (const [ax, az, bx, bz, hw] of grid.get(Math.floor(x / SEG) * 100003 + Math.floor(z / SEG)) || []) {
        const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
        if (Math.hypot(x - ax - dx * t, z - az - dz * t) < hw) return true;
      }
      return false;
    };
    const paved = W.data.areas.filter((a) => a.t === 'plaza' || a.t === 'parking' || a.t === 'water' || a.t === 'pitch').map((a) => { const pts = toPts(a.p); return { pts, ...bbox(pts) }; });
    const onPaving = (x, z) => paved.some((a) => x >= a.minx && x <= a.maxx && z >= a.minz && z <= a.maxz && pointInPoly(x, z, a.pts));
    const nearDoor = (x, z, pad = 0) => (W.doorPts || []).some(([dx, dz, r]) => Math.hypot(x - dx, z - dz) < r + pad);
    const flat = (x, z) => Math.abs(W.groundHeight(x, z) - terrainHeight(x, z)) <= 0.12;
    return (this._site = { onWalk, onPaving, nearDoor, flat });
  }

  // ---------- foundation planting: the clipped evergreen hedges that skirt nearly every SMU hall ----------
  foundationHedges() {
    const W = this.world, R = rng(424);
    const { onWalk, onPaving } = this.siteTests();
    const doors = W.doorPts || [];
    const spots = [];
    for (const info of W.bInfo) {
      if (!['campus', 'stone', 'gothic', 'meadows', 'bush', 'commons'].includes(info.style) || info.area < 250) continue;
      const pts = info.pts;
      for (let i = 0; i < pts.length; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
        const L = Math.hypot(bx - ax, bz - az);
        if (L < 3) continue;
        const tx = (bx - ax) / L, tz = (bz - az) / L, nx = -tz, nz = tx; // outward for the clockwise footprint
        for (let sA = 1.0; sA < L - 0.9; sA += 1.3) {
          const x = ax + tx * sA + nx * 0.9, z = az + tz * sA + nz * 0.9;
          if (!W.inCampus(x, z) || onPaving(x, z)) continue;
          if (onWalk(x, z) || doors.some(([dx2, dz2, r]) => Math.hypot(x - dx2, z - dz2) < r)) continue;
          const tH = terrainHeight(x, z), gH = W.groundHeight(x, z);
          if (Math.abs(gH - tH) > 0.12 || W.solidAt(x, tH + 0.5, z)) continue;
          spots.push([x, tH, z, Math.atan2(tx, tz)]);
        }
      }
    }
    if (!spots.length) return;
    const geo = new THREE.BoxGeometry(0.95, 1, 1.45, 2, 2, 3);
    { // soften: round the top edges and bulge the faces like clipped boxwood
      const p = geo.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const top = v.y > 0.4, side = Math.abs(v.x) > 0.4;
        if (top && side) { v.x *= 0.82; v.y -= 0.08; }
        if (!top) v.x *= 1.0 + 0.04 * (0.5 - Math.abs(v.y));
        p.setXYZ(i, v.x, v.y + 0.5, v.z);
      }
      geo.computeVertexNormals();
    }
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: hedgeTexture(), roughness: 0.95, metalness: 0 });
    const hedges = new THREE.InstancedMesh(geo, mat, spots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    spots.forEach(([x, y, z, ry], i) => {
      q.setFromAxisAngle(up, ry);
      S.set(1 + (R() - 0.5) * 0.1, 0.85 + R() * 0.2, 1);
      P.set(x, y - 0.05, z);
      m4.compose(P, q, S); hedges.setMatrixAt(i, m4);
      col.setHSL(0.28 + (R() - 0.5) * 0.04, 0.22, 0.82 + (R() - 0.5) * 0.12); hedges.setColorAt(i, col);
    });
    hedges.castShadow = hedges.receiveShadow = true;
    this.group.add(hedges);
    this.hedgeCount = spots.length;
  }

  // ---------- limestone-edged raised planters on the brick plazas (Laura Bush Promenade, Hughes-Trigg, flagpole plaza) ----------
  plazaPlanters() {
    const W = this.world, R = rng(2023), { onWalk, nearDoor, flat } = this.siteTests();
    const T = W.data.trees, stride = W.data.treeFormat === 'x,z,r,h' ? 4 : 3;
    const stone = stdMat('#e4d9bf', 0.86), coping = stdMat('#efe7d4', 0.8), soil = stdMat('#3b2a1e', 1);
    const shrubMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: hedgeTexture(), roughness: 0.95 });
    const flowerCols = ['#e0457b', '#f2f0ea', '#8d5bc4', '#e8633a'];
    const cards = leafCardGeo(), tex = leafClusterTexture();
    const placed = [];
    for (const pz of W.brickPlazas()) {
      if (pz.area < 250) continue;
      const P = pz.pts;
      let best = 0, tx = 1, tz = 0;
      for (let i = 0; i < P.length; i++) {
        const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length], L = Math.hypot(bx - ax, bz - az);
        if (L > best) { best = L; tx = (bx - ax) / L; tz = (bz - az) / L; }
      }
      const nx = -tz, nz = tx, box = bbox(P);
      const maxN = Math.min(4, 1 + Math.floor(pz.area / 600));
      const cand = [];
      for (let x = box.minx; x <= box.maxx; x += 2.5) for (let z = box.minz; z <= box.maxz; z += 2.5) cand.push([x + R() * 1.2, z + R() * 1.2]);
      for (let i = cand.length - 1; i > 0; i--) { const k = Math.floor(R() * (i + 1)); [cand[i], cand[k]] = [cand[k], cand[i]]; }
      let n = 0;
      for (const [x, z] of cand) {
        if (n >= maxN) break;
        const L = 5 + R() * 2.5, D = 2.1;
        const foot = [];
        for (const a of [-0.5, -0.25, 0, 0.25, 0.5]) for (const b of [-0.5, 0, 0.5]) foot.push([x + tx * a * (L + 1.6) + nx * b * (D + 1.6), z + tz * a * (L + 1.6) + nz * b * (D + 1.6)]);
        if (!foot.every(([fx, fz]) => pointInPoly(fx, fz, P) && !onWalk(fx, fz) && !nearDoor(fx, fz, 1) && flat(fx, fz))) continue;
        const y = terrainHeight(x, z);
        if (foot.some(([fx, fz]) => W.solidAt(fx, terrainHeight(fx, fz) + 0.3, fz))) continue;
        if (placed.some(([qx, qz]) => Math.hypot(qx - x, qz - z) < L + 4)) continue;
        if ((this.clearings || []).some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr + L / 2)) continue;
        let treeHit = false;
        for (let i = 0; i < T.length && !treeHit; i += stride) if (Math.hypot(T[i] - x, T[i + 1] - z) < L / 2 + 0.8) treeHit = true;
        if (treeHit) continue;
        placed.push([x, z]); n++;
        const g = new THREE.Group(), H = 0.5;
        g.position.set(x, y, z); g.rotation.y = Math.atan2(tx, tz) - Math.PI / 2; // local x along the long edge
        const add = (geo, m, px, py, pzz) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pzz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
        // seat-height limestone walls with a projecting coping
        add(new THREE.BoxGeometry(L, H + 0.25, 0.3), stone, 0, (H - 0.25) / 2, D / 2 - 0.15);
        add(new THREE.BoxGeometry(L, H + 0.25, 0.3), stone, 0, (H - 0.25) / 2, -D / 2 + 0.15);
        add(new THREE.BoxGeometry(0.3, H + 0.25, D - 0.6), stone, L / 2 - 0.15, (H - 0.25) / 2, 0);
        add(new THREE.BoxGeometry(0.3, H + 0.25, D - 0.6), stone, -L / 2 + 0.15, (H - 0.25) / 2, 0);
        for (const sz of [-1, 1]) add(new THREE.BoxGeometry(L + 0.08, 0.07, 0.42), coping, 0, H + 0.035, sz * (D / 2 - 0.17));
        for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.42, 0.07, D - 0.68), coping, sx * (L / 2 - 0.17), H + 0.035, 0);
        add(new THREE.BoxGeometry(L - 0.6, 0.06, D - 0.6), soil, 0, H - 0.1, 0);
        // clipped boxwood balls at the ends, a crape-myrtle-pink or seasonal flower mass between
        for (const sx of [-1, 1]) { const b = add(new THREE.IcosahedronGeometry(0.55, 1), shrubMat, sx * (L / 2 - 0.85), H + 0.3, 0); b.scale.set(1, 0.85, 1); }
        const fm = foliage(new THREE.MeshStandardMaterial({ color: flowerCols[Math.floor(R() * flowerCols.length)], roughness: 0.8, vertexColors: true, map: tex, alphaTest: 0.42, alphaToCoverage: true }));
        const leaf = stdMat('#3f6a2c', 0.9);
        const span = L - 3.2;
        for (let k = 0, m = Math.max(1, Math.round(span / 1.1)); k < m; k++) {
          const px = -span / 2 + (k + 0.5) * (span / m);
          const base = add(new THREE.IcosahedronGeometry(0.42, 1), leaf, px, H - 0.02, 0); base.scale.set(1.3, 0.5, 1.6);
          const f = add(cards, fm, px, H + 0.18, 0); f.scale.set(0.6, 0.28, 0.72); f.rotation.y = R() * 6.28;
        }
        this.group.add(g);
        const c = Math.cos(g.rotation.y), sn = Math.sin(g.rotation.y);
        const corner = (a, b) => [x + a * c + b * sn, z - a * sn + b * c];
        W.addPolyCollider([corner(-L / 2, -D / 2), corner(L / 2, -D / 2), corner(L / 2, D / 2), corner(-L / 2, D / 2)], y + H + 0.1);
      }
    }
    this.planterCount = placed.length;
  }

  // ---------- ornamental grass beds in front of the Residential Commons ----------
  commonsGrasses() {
    const W = this.world, R = rng(2014), { onWalk, onPaving, nearDoor, flat } = this.siteTests();
    const spots = [];
    for (const info of W.bInfo) {
      if (info.style !== 'commons') continue;
      const pts = info.pts;
      for (let i = 0; i < pts.length; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
        const L = Math.hypot(bx - ax, bz - az);
        if (L < 6) continue;
        const tx = (bx - ax) / L, tz = (bz - az) / L, nx = -tz, nz = tx;
        for (let sA = 1.5; sA < L - 1.5; sA += 0.95) for (const off of [2.0, 2.9]) {
          const x = ax + tx * (sA + (off > 2.5 ? 0.45 : 0)) + nx * off, z = az + tz * (sA + (off > 2.5 ? 0.45 : 0)) + nz * off;
          if (!W.inCampus(x, z) || onPaving(x, z) || onWalk(x, z) || nearDoor(x, z, 0.6) || !flat(x, z)) continue;
          const y = terrainHeight(x, z);
          if (W.solidAt(x, y + 0.5, z)) continue;
          spots.push([x, y, z, R(), Math.atan2(tx, tz)]);
        }
      }
    }
    if (!spots.length) return;
    // a clump: ~14 arching blades (two-sided tapered strips) green at the base, straw at the tips, plus feathery plumes
    const pos = [], col = [], idx = [];
    const RB = rng(9);
    const base = new THREE.Color('#34502a'), tip = new THREE.Color('#9aa65e'), plumeA = new THREE.Color('#b9a77a'), plume = new THREE.Color('#ece0c2');
    const blade = (ang, lean, len, w, c0, c1) => {
      const v0 = pos.length / 3, segs = 4;
      for (let k = 0; k <= segs; k++) {
        const t = k / segs, r = Math.sin(lean) * len * t * t * 0.9, y = Math.cos(lean * t) * len * t;
        const cx = Math.cos(ang) * r, cz = Math.sin(ang) * r, ww = w * (1 - t * 0.85);
        const px = -Math.sin(ang) * ww, pz = Math.cos(ang) * ww;
        pos.push(cx - px, y, cz - pz, cx + px, y, cz + pz);
        const cc = c0.clone().lerp(c1, t);
        col.push(cc.r, cc.g, cc.b, cc.r, cc.g, cc.b);
        if (k) { const a = v0 + (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
    };
    for (let k = 0; k < 42; k++) blade(RB() * Math.PI * 2, 0.35 + RB() * 0.9, 0.6 + RB() * 0.4, 0.075, base, tip); // fountain of arching leaves
    for (let k = 0; k < 6; k++) blade(RB() * Math.PI * 2, 0.2 + RB() * 0.35, 0.95 + RB() * 0.3, 0.05, plumeA, plume); // feathery seed heads
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    const mulchGeo = new THREE.BoxGeometry(1.05, 0.06, 1.35);
    const grass = new THREE.InstancedMesh(geo, mat, spots.length);
    const mulch = new THREE.InstancedMesh(mulchGeo, stdMat('#4a3324', 1), spots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), S = new THREE.Vector3(), Pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    spots.forEach(([x, y, z, r, wa], i) => {
      q.setFromAxisAngle(up, r * 6.28);
      const s = 0.9 + r * 0.35;
      S.set(s, s * (0.9 + r * 0.2), s); Pv.set(x, y - 0.02, z);
      m4.compose(Pv, q, S); grass.setMatrixAt(i, m4);
      c.setHSL(0.2 + (r - 0.5) * 0.06, 0.2, 0.9 + (r - 0.5) * 0.1); grass.setColorAt(i, c);
      q.setFromAxisAngle(up, wa); S.set(1, 1, 1); m4.compose(Pv, q, S); mulch.setMatrixAt(i, m4); // continuous bed along the wall
    });
    grass.castShadow = true; grass.receiveShadow = mulch.receiveShadow = true;
    this.group.add(grass, mulch);
    this.grassCount = spots.length;
  }

  // ---------- pink crape myrtles flanking hall entrances, as all over the Hilltop ----------
  entranceMyrtles() {
    const W = this.world, R = rng(1916), { onWalk, onPaving, flat } = this.siteTests();
    const T = W.data.trees, stride = W.data.treeFormat === 'x,z,r,h' ? 4 : 3;
    const spots = [];
    for (const d of W.doorPts || []) {
      const [px, pz, , nx, nz, tx, tz, half, grand] = d;
      if (!grand || R() < 0.25) continue;
      for (const sd of [-1, 1]) {
        const x = px + tx * sd * (half + 3.4) + nx * 3.2, z = pz + tz * sd * (half + 3.4) + nz * 3.2;
        if (!W.inCampus(x, z) || onPaving(x, z) || !flat(x, z)) continue;
        let bad = false;
        for (const [ox, oz] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) if (onWalk(x + ox, z + oz)) bad = true;
        if (bad) continue;
        const y = terrainHeight(x, z);
        if (W.solidAt(x, y + 1, z) || W.solidAt(x, y + 3.5, z)) continue;
        if (spots.some(([qx, , qz]) => Math.hypot(qx - x, qz - z) < 5)) continue;
        let shaded = false; // not under an existing canopy
        for (let i = 0; i < T.length && !shaded; i += stride) if (Math.hypot(T[i] - x, T[i + 1] - z) < T[i + 2] * 0.7 + 1.5) shaded = true;
        if (shaded) continue;
        spots.push([x, y, z]);
      }
    }
    if (!spots.length) return;
    // instanced version of the Dallas Hall myrtles: five fanning trunks, a dark leaf core, a pink bloom shell
    const trunks = [];
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.3, lean = 0.22 + (k % 2) * 0.1, L = 3.4 + (k % 3) * 0.3;
      const t = new THREE.CylinderGeometry(0.05, 0.085, L, 6);
      t.rotateX(Math.sin(a) * lean); t.rotateZ(-Math.cos(a) * lean);
      t.translate(Math.cos(a) * Math.sin(lean) * L / 2, Math.cos(lean) * L / 2, Math.sin(a) * Math.sin(lean) * L / 2);
      trunks.push(t);
    }
    const trunkGeo = mergeGeometries(trunks);
    const inner = new THREE.IcosahedronGeometry(1, 1); inner.scale(1.9, 1.15, 1.9); inner.translate(0, 3.9, 0);
    const bloomGeo = leafCardGeo().clone(); bloomGeo.scale(2.25, 1.6, 2.25); bloomGeo.translate(0, 4.0, 0);
    const bloomMat = foliage(new THREE.MeshStandardMaterial({ color: '#f27aa8', emissive: '#3a0b1c', roughness: 0.75, vertexColors: true, map: leafClusterTexture(), alphaTest: 0.42, alphaToCoverage: true }));
    const parts = [new THREE.InstancedMesh(trunkGeo, stdMat('#b79d7e', 0.7), spots.length), new THREE.InstancedMesh(inner, stdMat('#3f5f2e', 0.9), spots.length), new THREE.InstancedMesh(bloomGeo, bloomMat, spots.length)];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), S = new THREE.Vector3(), Pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    spots.forEach(([x, y, z], i) => {
      q.setFromAxisAngle(up, R() * 6.28);
      const s = 0.85 + R() * 0.3;
      S.set(s, s, s); Pv.set(x, y, z); m4.compose(Pv, q, S);
      for (const p of parts) p.setMatrixAt(i, m4);
      W.addCircleCollider(x, z, 0.4, y + 3);
    });
    for (const p of parts) { p.castShadow = true; p.receiveShadow = true; this.group.add(p); }
    this.myrtleCount = spots.length;
  }

  // ---------- trees: one per crown detected in the aerial photo (tools/build_imagery.py) ----------
  trees() {
    const w = this.world, R = rng(1911);
    const T = w.data.trees, list = [], stride = w.data.treeFormat === 'x,z,r,h' ? 4 : 3;
    for (let i = 0; i < T.length; i += stride) {
      const [x, z, r] = [T[i], T[i + 1], T[i + 2]];
      const mh = stride === 4 ? T[i + 3] : 0; // lidar canopy height (0 = unknown)
      if (w.solidAt(x, terrainHeight(x, z) + 2, z)) continue;
      if ((this.clearings || []).some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr + r * 0.6)) continue; // statue plazas
      list.push([x, z, r, mh]);
    }
    // live-oak style crown: several lumpy clusters on a short trunk (unit crown radius ~1)
    const crownGeo = (detail) => {
      const parts = [];
      const RR = rng(detail + 3);
      const blobs = detail ? [[0, 0, 0, 0.74], [0.48, -0.1, 0.18, 0.56], [-0.46, -0.06, -0.14, 0.58], [0.1, 0.16, -0.48, 0.52], [-0.16, 0.1, 0.48, 0.52], [0.05, 0.42, 0.02, 0.45]]
        : [[0, 0, 0, 0.85], [0.35, -0.05, 0.1, 0.6], [-0.35, 0, -0.1, 0.6]];
      for (const [bx, by, bz, br0] of blobs) {
        const br = detail ? br0 * 0.6 : br0; // near: inner volume sits inside the leaf cards
        const g = new THREE.IcosahedronGeometry(br, 1);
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
    // Gnarled Texas live-oak trunk with flared root base + angled upper branches into the canopy
    const mainTrunk = new THREE.CylinderGeometry(0.05, 0.1, 1, 12, 6); mainTrunk.translate(0, 0.5, 0);
    const b1 = new THREE.CylinderGeometry(0.026, 0.045, 0.55, 5); b1.translate(0, 0.275, 0); b1.rotateZ(0.62); b1.translate(0, 0.72, 0);
    const b2 = new THREE.CylinderGeometry(0.026, 0.045, 0.52, 5); b2.translate(0, 0.26, 0); b2.rotateZ(-0.58); b2.rotateY(1.9); b2.translate(0, 0.76, 0);
    const b3 = new THREE.CylinderGeometry(0.024, 0.042, 0.48, 5); b3.translate(0, 0.24, 0); b3.rotateZ(0.55); b3.rotateY(3.9); b3.translate(0, 0.74, 0);
    const trunkGeo = mergeGeometries([mainTrunk, b1, b2, b3]);
    const crownHi = crownGeo(1), crownLo = crownGeo(0), cardsGeo = leafCardGeo();
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4b3c', map: barkTexture(), roughness: 0.96 });
    const crownMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, vertexColors: true, map: leafTexture() });
    const innerMat = crownMat.clone(); innerMat.color.set('#5f6656');
    const cardMat = foliage(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86, vertexColors: true, map: leafClusterTexture(), alphaTest: 0.42, alphaToCoverage: true }));
    this.treeMats = [[crownMat, crownMat.color.clone()], [innerMat, innerMat.color.clone()], [cardMat, cardMat.color.clone()]];
    if (this.season) this.setSeason(this.season);
    const greens = ['#6d7f45', '#76874c', '#64773f', '#7f8f55', '#5c6f3b', '#85905a'].map((c) => new THREE.Color(c));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
    const tiles = new Map();
    for (const tr of list) {
      const k = Math.floor(tr[0] / 160) + ',' + Math.floor(tr[1] / 160);
      if (!tiles.has(k)) tiles.set(k, []);
      tiles.get(k).push(tr);
    }
    this.treeTiles = [];
    this.treeCrowns = []; // [x, crown centre y, z, radius, vertical radius] for holiday lights
    for (const group of tiles.values()) {
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, group.length);
      const hi = new THREE.InstancedMesh(crownHi, innerMat, group.length);
      const cards = new THREE.InstancedMesh(cardsGeo, cardMat, group.length);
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
        m4.compose(pos, q, sc); hi.setMatrixAt(i, m4); lo.setMatrixAt(i, m4); cards.setMatrixAt(i, m4);
        const c = greens[Math.floor(R() * greens.length)].clone().offsetHSL((R() - 0.5) * 0.02, 0, (R() - 0.5) * 0.05);
        hi.setColorAt(i, c); lo.setColorAt(i, c); cards.setColorAt(i, c);
        this.treeCrowns.push([x, ty + trunkH + crownV * 0.25, z, crownR, crownV]);
        w.addCircleCollider(x, z, 0.08 * Math.max(2.2, crownR * 0.55) + 0.15, ty + 6);
        if (height >= 9.5) this.treeAnchors.push([x, ty + height - 0.6, z]);
      });
      for (const m of [trunks, hi, lo, cards]) { m.computeBoundingSphere(); m.castShadow = true; m.receiveShadow = true; }
      hi.castShadow = false; // the leaf cards cast the dappled crown shadow
      lo.visible = false;
      this.group.add(trunks, hi, lo, cards);
      this.treeTiles.push({ x: cx / group.length, z: cz / group.length, hi, lo, cards });
    }
    this.treeCount = list.length;
  }

  /** Swap distant tree tiles to the low-poly crowns. */
  updateTreeLOD(cam) {
    for (const t of this.treeTiles || []) {
      const far = Math.hypot(t.x - cam.x, t.z - cam.z) > 260;
      t.hi.visible = !far; t.cards.visible = !far; t.lo.visible = far;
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
          if (!w.solidAt(x, terrainHeight(x, z) + 1, z)) spots.push([x, z, Math.atan2(dx, dz)]);
        }
        acc = (acc + L) % 34;
      }
    }
    // SMU's standard campus lamp: verdigris-green post, banner arm, hexagonal frosted lantern with a finial
    const baseG = new THREE.CylinderGeometry(0.14, 0.2, 0.7, 8); baseG.translate(0, 0.35, 0);
    const shaftG = new THREE.CylinderGeometry(0.065, 0.1, 3.6, 8); shaftG.translate(0, 2.3, 0);
    const crossG = new THREE.BoxGeometry(0.55, 0.06, 0.06); crossG.translate(0, 3.55, 0);
    const capG = new THREE.ConeGeometry(0.32, 0.28, 6); capG.translate(0, 4.65, 0);
    const finG = new THREE.SphereGeometry(0.06, 8, 6); finG.translate(0, 4.86, 0);
    const finStemG = new THREE.CylinderGeometry(0.02, 0.03, 0.14, 6); finStemG.translate(0, 4.78, 0);
    const poleGeo = mergeGeometries([baseG, shaftG, crossG, capG, finStemG, finG]);
    const headGeo = new THREE.CylinderGeometry(0.24, 0.18, 0.48, 6); headGeo.translate(0, 4.3, 0);
    const ironMat = stdMat('#2f4a3f', 0.55, 0.35);
    const poles = new THREE.InstancedMesh(poleGeo, ironMat, spots.length);
    this.lampMat = new THREE.MeshStandardMaterial({ color: '#f4f2ea', roughness: 0.55, emissive: '#ffcf78', emissiveIntensity: 0 }); // frosted panels
    const heads = new THREE.InstancedMesh(headGeo, this.lampMat, spots.length);
    // SMU crimson & royal blue banners on every 2nd campus lamp post
    const bannerSpots = spots.filter((_, i) => i % 2 === 0);
    const bannerGeo = new THREE.PlaneGeometry(0.46, 1.05); bannerGeo.translate(0.34, 3.0, 0);
    const bannerMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: bannerTexture(), roughness: 0.85, side: THREE.DoubleSide });
    const banners = new THREE.InstancedMesh(bannerGeo, bannerMat, bannerSpots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), sc = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
    spots.forEach(([x, z, ang], i) => {
      const ly = terrainHeight(x, z);
      eu.set(0, ang, 0); q.setFromEuler(eu); pos.set(x, ly, z);
      m4.compose(pos, q, sc);
      poles.setMatrixAt(i, m4); heads.setMatrixAt(i, m4);
      w.addCircleCollider(x, z, 0.18, ly + 4.6);
    });
    const red = new THREE.Color('#c8102e'), blue = new THREE.Color('#354ca1');
    bannerSpots.forEach(([x, z, ang], i) => {
      const ly = terrainHeight(x, z);
      eu.set(0, ang, 0); q.setFromEuler(eu); pos.set(x, ly, z);
      m4.compose(pos, q, sc);
      banners.setMatrixAt(i, m4);
      banners.setColorAt(i, i % 2 === 0 ? red : blue);
    });
    poles.computeBoundingSphere(); heads.computeBoundingSphere(); banners.computeBoundingSphere();
    poles.castShadow = true; banners.castShadow = true;
    this.group.add(poles, heads, banners);
  }

  /** Classic SMU wood-slat & black-iron campus benches along Main Quad & Bishop Blvd walks. */
  benches() {
    const w = this.world, R = rng(42);
    const spots = [];
    for (const r of w.data.roads) {
      if (r.t !== 'foot' || r.s) continue;
      const p = toPts(r.p);
      if (!p.some(([x, z]) => x > -180 && x < 160 && z > 20 && z < 490)) continue;
      let acc = R() * 28;
      for (let i = 1; i < p.length; i++) {
        const [ax, az] = p[i - 1], [bx, bz] = p[i];
        const L = Math.hypot(bx - ax, bz - az);
        if (L < 4) continue;
        const dx = (bx - ax) / L, dz = (bz - az) / L;
        for (let s = 32 - acc; s < L; s += 38) {
          const x = ax + dx * s + dz * (r.w / 2 + 0.85), z = az + dz * s - dx * (r.w / 2 + 0.85);
          if (!w.solidAt(x, terrainHeight(x, z) + 0.6, z)) spots.push([x, z, Math.atan2(dx, dz)]);
        }
        acc = (acc + L) % 38;
      }
    }
    if (!spots.length) return;
    const seat = new THREE.BoxGeometry(1.65, 0.08, 0.48); seat.translate(0, 0.46, 0);
    const back = new THREE.BoxGeometry(1.65, 0.42, 0.07); back.rotateX(-0.18); back.translate(0, 0.72, -0.22);
    const woodGeo = mergeGeometries([seat, back]);
    const legL = new THREE.BoxGeometry(0.08, 0.46, 0.46); legL.translate(-0.7, 0.23, 0);
    const legR = new THREE.BoxGeometry(0.08, 0.46, 0.46); legR.translate(0.7, 0.23, 0);
    const armL = new THREE.BoxGeometry(0.07, 0.06, 0.48); armL.translate(-0.72, 0.64, 0);
    const armR = new THREE.BoxGeometry(0.07, 0.06, 0.48); armR.translate(0.72, 0.64, 0);
    const ironGeo = mergeGeometries([legL, legR, armL, armR]);
    const wood = new THREE.InstancedMesh(woodGeo, stdMat('#6b442a', 0.86, 0.04), spots.length);
    const iron = new THREE.InstancedMesh(ironGeo, stdMat('#1f2329', 0.45, 0.65), spots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), sc = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
    spots.forEach(([x, z, ang], i) => {
      const y = terrainHeight(x, z);
      eu.set(0, ang + Math.PI / 2, 0); q.setFromEuler(eu); pos.set(x, y, z);
      m4.compose(pos, q, sc);
      wood.setMatrixAt(i, m4); iron.setMatrixAt(i, m4);
      w.addCircleCollider(x, z, 0.6, y + 0.9);
    });
    wood.computeBoundingSphere(); iron.computeBoundingSphere();
    wood.castShadow = wood.receiveShadow = true; iron.castShadow = true;
    this.group.add(wood, iron);
  }

  zones() {
    const w = this.world;
    w.addZone('Main Quad', [[-75, 70], [35, 70], [35, 272], [-75, 272]]);
    if (this.boulevardZone) w.addZone('The Boulevard', this.boulevardZone);
    if (this.coxQuadZone) w.addZone('David B. Miller Business Quadrangle', this.coxQuadZone);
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

  /** Tint the campus tree canopies for the season: 'spring' | 'summer' | 'autumn' | 'winter'. */
  setSeason(season) {
    this.season = season;
    const tint = { spring: [0.94, 1.14, 0.8], summer: [1, 1, 1], autumn: [2.4, 1.05, 0.38], winter: [1.3, 0.98, 0.72] }[season] || [1, 1, 1];
    for (const [m, base] of this.treeMats || []) m.color.setRGB(base.r * tint[0], base.g * tint[1], base.b * tint[2]);
  }

  update(t, night) {
    windTime.value = t;
    for (const f of this.anim) f(t);
    this.wb?.update(night);
    if (this.lampMat) {
      this.lampMat.color.set(night > 0.35 ? '#ffe4a8' : '#f3efe4');
      this.lampMat.emissiveIntensity = night * 2.2;
    }
    if (this.lanternGlass) this.lanternGlass.emissiveIntensity = night * 1.2;
    for (const g of this.nightGlows) g.mat.emissiveIntensity = night * g.max;
  }
}

/** Crisp white SMU Mustang crest / wordmark on pole banners (tinted red/blue by instance color). */
function bannerTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 256);
  g.strokeStyle = 'rgba(255,255,255,0.65)'; g.lineWidth = 6; g.strokeRect(8, 8, 112, 240);
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.fillRect(18, 28, 92, 6);
  g.fillRect(18, 222, 92, 6);
  g.fillStyle = '#ffffff';
  g.font = '800 38px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('SMU', 64, 108);
  g.font = '600 14px Inter, sans-serif';
  g.fillText('HILLTOP', 64, 152);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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

/** Alpha-cut cluster of leaves, white-ish (tinted per tree by instance colour). */
function leafClusterTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), R = rng(6060);
  g.strokeStyle = '#57503f';
  for (let i = 0; i < 26; i++) { // twigs
    const a = R() * Math.PI * 2, l = 90 + R() * 120;
    g.lineWidth = 1 + R() * 2; g.beginPath(); g.moveTo(S / 2, S / 2);
    g.quadraticCurveTo(S / 2 + Math.cos(a + 0.4) * l * 0.5, S / 2 + Math.sin(a + 0.4) * l * 0.5, S / 2 + Math.cos(a) * l, S / 2 + Math.sin(a) * l); g.stroke();
  }
  for (let i = 0; i < 2100; i++) {
    // denser toward the middle, ragged at the rim
    const a = R() * Math.PI * 2, d = Math.pow(R(), 0.62) * 226 * (0.75 + 0.25 * Math.sin(a * 5 + 1.3));
    const x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d * 0.92;
    const r = 5 + R() * 5.5, rot = R() * Math.PI;
    const top = 1 - y / S; // lighter on the upper side of the cluster
    const L = 150 + top * 70 + R() * 35, warm = (R() - 0.5) * 18;
    g.fillStyle = `rgb(${Math.min(255, L * 0.92 + warm) | 0},${Math.min(255, L) | 0},${Math.min(255, L * 0.8 - warm) | 0})`;
    g.beginPath(); g.ellipse(x, y, r, r * 0.4, rot, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(40,50,30,0.3)'; g.lineWidth = 0.6; g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * Turns an alpha-cut card material into foliage: single quads lit from both sides, thickness-free light glowing
 * through leaves that sit between you and the sun, a little wind, and leaf coverage that survives distant mips.
 */
const windTime = { value: 0 };
export function foliage(mat) {
  mat.side = THREE.DoubleSide;
  mat.userData.noAO = true;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = windTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float ph = uWind * 1.3 + instanceMatrix[3].x * 0.3 + instanceMatrix[3].z * 0.2;
          transformed += vec3(sin(ph + position.y * 5.0), 0.4 * sin(ph * 1.9 + position.x * 9.0), cos(ph * 0.8 + position.x * 6.0)) * 0.006;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 lt = vMapUv * vec2(textureSize(map, 0));
        diffuseColor.a *= 1.0 + 0.22 * max(0.0, 0.5 * log2(max(dot(dFdx(lt), dFdx(lt)), dot(dFdy(lt), dFdy(lt)))));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          float through = pow(max(dot(normalize(vViewPosition), -directionalLights[0].direction), 0.0), 3.0);
          reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(1.05, 1.15, 0.45) * (0.05 + 0.34 * through);
        #endif`);
  };
  return mat;
}

/** Leaf-cluster cards scattered over a unit live-oak crown; normals point out from the crown so it shades softly. */
function leafCardGeo() {
  const R = rng(4242);
  const blobs = [[0, 0, 0, 0.74], [0.48, -0.1, 0.18, 0.56], [-0.46, -0.06, -0.14, 0.58], [0.1, 0.16, -0.48, 0.52], [-0.16, 0.1, 0.48, 0.52], [0.05, 0.42, 0.02, 0.45]];
  const pos = [], nrm = [], uv = [], col = [];
  const v = new THREE.Vector3(), d = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), rnd = new THREE.Vector3();
  for (const [bx, by, bz, br] of blobs) {
    const n = Math.round(118 * br * br) + 8;
    for (let k = 0; k < n; k++) {
      // point on the blob surface, a little more often on top
      d.set(R() * 2 - 1, R() * 2 - 0.75, R() * 2 - 1).normalize();
      const cx = bx + d.x * br * 0.98, cy = by + d.y * br * 0.98 * 0.78, cz = bz + d.z * br * 0.98;
      // card faces half outward, half random, so the silhouette never goes edge-on
      rnd.set(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).normalize();
      const face = d.clone().lerp(rnd, 0.55).normalize();
      a.set(0, 1, 0); if (Math.abs(face.y) > 0.9) a.set(1, 0, 0);
      a.cross(face).normalize(); b.crossVectors(face, a).normalize();
      const roll = R() * Math.PI * 2, ca = Math.cos(roll), sa = Math.sin(roll);
      const A = a.clone().multiplyScalar(ca).addScaledVector(b, sa), B = b.clone().multiplyScalar(ca).addScaledVector(a, -sa);
      const h = 0.2 + R() * 0.15;
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [cx + (A.x * s + B.x * t) * h, cy + (A.y * s + B.y * t) * h, cz + (A.z * s + B.z * t) * h, (s + 1) / 2, (t + 1) / 2]);
      const push = (i) => {
        const [x, y, z, u, w] = corners[i];
        pos.push(x, y, z); uv.push(u, w);
        v.set(x, y / 0.78 - 0.05, z).normalize(); nrm.push(v.x, v.y, v.z);
        const shade = 0.66 + 0.5 * THREE.MathUtils.clamp((y + 0.6) / 1.2, 0, 1);
        col.push(shade, shade, shade);
      };
      for (const i of [0, 1, 2, 0, 2, 3]) push(i); // drawn double-sided with shared outward normals (foliage())
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Fluted column shaft (unit-free: radius r, height h, base at y=0), slight entasis. */
function flutedColumn(r, h) {
  const flutes = 20, segs = flutes * 2, rings = 8;
  const g = new THREE.CylinderGeometry(r * 0.86, r, h, segs, rings, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x), k = Math.cos(a * flutes) * 0.5 + 0.5; // 1 at arrises, 0 in flute
    const ent = 1 + 0.03 * Math.sin(((y + h / 2) / h) * Math.PI);
    const f = (1 - 0.07 * (1 - k)) * ent;
    p.setX(i, x * f); p.setZ(i, z * f);
  }
  g.translate(0, h / 2, 0);
  g.computeVertexNormals();
  return g;
}

/** Incised capital letters on stone (for entablatures and attics). */
function carvedLabelTexture(text) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#e6dfcd'; g.fillRect(0, 0, 1024, 128);
  g.font = '500 70px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const spaced = text.split('').join('\u2009');
  g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillText(spaced, 513, 67);
  g.fillStyle = '#6e6658'; g.fillText(spaced, 512, 65);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Back wall of a recessed entrance: doors, glazing and stone or brick between, one bay per column gap. */
function frontBayTexture(kind, W, H, cols) {
  const ppm = 48, cw = Math.min(2048, Math.round(W * ppm)), ch = Math.min(2048, Math.round(H * ppm));
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const g = c.getContext('2d');
  const sx = cw / W, sy = ch / H, X = (m) => m * sx, Y = (m) => ch - m * sy; // metres -> px, y up
  const rect = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(X(x), Y(y + h), w * sx, h * sy); };
  const glass = (x, y, w, h, mullW, rows, colsN, frame) => {
    const grd = g.createLinearGradient(0, Y(y + h), 0, Y(y));
    grd.addColorStop(0, '#7f93a6'); grd.addColorStop(0.4, '#3b4b5c'); grd.addColorStop(1, '#1d2731');
    rect(x - 0.08, y - 0.08, w + 0.16, h + 0.16, frame);
    g.fillStyle = grd; g.fillRect(X(x), Y(y + h), w * sx, h * sy);
    g.fillStyle = frame;
    for (let r = 1; r < rows; r++) g.fillRect(X(x), Y(y + (h * r) / rows) - mullW / 2, w * sx, mullW);
    for (let k = 1; k < colsN; k++) g.fillRect(X(x + (w * k) / colsN) - mullW / 2, Y(y + h), mullW, h * sy);
  };
  if (kind === 'coliseum') {
    // brick wall, cream-framed tall glazed bays between the piers
    rect(0, 0, W, H, '#8b4434');
    for (let y = 0; y < H; y += 0.075) rect(0, y, W, 0.012, 'rgba(207,198,180,0.55)');
    const nb = cols - 1, bw = W / Math.max(1, nb);
    for (let i = 0; i < nb; i++) {
      const cx = bw * (i + 0.5), ww = Math.min(4.2, bw * 0.62);
      rect(cx - ww / 2 - 0.45, 0, ww + 0.9, H * 0.82 + 0.45, '#e6dfcd');
      glass(cx - ww / 2, 0, ww, H * 0.82, 3, 6, 4, '#f2efe8');
    }
  } else if (kind === 'auditorium') {
    rect(0, 0, W, H, '#e8e1cf');
    const nb = 3, bw = W / nb;
    for (let i = 0; i < nb; i++) {
      const cx = bw * (i + 0.5), dw = Math.min(2.4, bw * 0.55);
      glass(cx - dw / 2, 0, dw, 2.9, 3, 4, 4, '#f4f1ea'); // glazed double doors
      rect(cx - dw / 2 - 0.3, 2.95, dw + 0.6, 0.35, '#f1ebdd'); // door cornice
      const tw = dw * 0.27, top = Math.min(H - 0.6, 9.5);
      for (let k = -1; k <= 1; k++) glass(cx + k * tw * 1.25 - tw / 2, 4.0, tw, top - 4.0, 3, 6, 2, '#f4f1ea'); // tall triple window
    }
  } else { // library: dark three-tier window wall in the centre bay, blank stone panels either side
    rect(0, 0, W, H, '#e8e1cf');
    const nb = cols + 1, bw = W / nb, mid = Math.floor(nb / 2);
    for (let i = 0; i < nb; i++) {
      const cx = bw * (i + 0.5);
      if (i === mid || (nb % 2 === 0 && i === mid - 1)) {
        const ww = bw * 0.78;
        glass(cx - ww / 2, 0, ww, H * 0.78, 4, 3, 3, '#2b3238');
        rect(cx - 0.8, 0, 1.6, 2.6, '#f4f1ea'); // white glazed door
        glass(cx - 0.7, 0.05, 1.4, 2.4, 3, 2, 2, '#f4f1ea');
      } else {
        rect(cx - bw * 0.36, H * 0.12, bw * 0.72, H * 0.6, '#ded6c2');
        rect(cx - bw * 0.33, H * 0.13, bw * 0.66, H * 0.58, '#e8e1cf');
      }
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Round-headed opening (flat, depth d), centred on x, base at y=0, total height h. */
function archGeo(w, h, d) {
  const r = w / 2, sh = new THREE.Shape();
  sh.moveTo(-r, 0); sh.lineTo(r, 0); sh.lineTo(r, h - r); sh.absarc(0, h - r, r, 0, Math.PI, false); sh.lineTo(-r, 0);
  return new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 10 });
}

function bronzeMat() {
  return stdMat('#86643f', 0.4, 0.6);
}

/** Sit an object so its lowest point rests at local height y (within its current parent frame). */
function groundOn(o, y) {
  o.position.y = 0;
  o.updateMatrix(); o.updateMatrixWorld(true);
  const bx = new THREE.Box3();
  if (o.userData.hooves?.length) {
    const inv = new THREE.Matrix4().copy(o.matrixWorld).invert().premultiply(o.matrix);
    for (const h of o.userData.hooves) bx.union(new THREE.Box3().setFromObject(h).applyMatrix4(inv));
  } else {
    const inv = new THREE.Matrix4().copy(o.matrixWorld).invert().premultiply(o.matrix);
    bx.setFromObject(o).applyMatrix4(inv);
  }
  o.position.y = y - bx.min.y;
}

/** Smooth bronze horse, life size (~1.6 m at the withers), facing +z, origin on the ground under the barrel.
 *  pose: legs as [upper, lower] swing angles (negative = reaching forward), neck/head tilt from vertical, body pitch. */
function bronzeHorse(m, pose = {}) {
  const P = { lift: 0, pitch: 0, neck: 0.75, head: 1.6, fl: [0, 0], fr: [0, 0], hl: [0, 0], hr: [0, 0], tail: 0.6, ...pose };
  const g = new THREE.Group(), hooves = [];
  const body = new THREE.Group(); body.position.y = 1.32 + P.lift; body.rotation.x = P.pitch; g.add(body);
  const add = (geo, parent, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o; };
  // barrel, deep chest, high rounded quarters, withers
  add(new THREE.CapsuleGeometry(0.37, 0.9, 6, 18).rotateX(Math.PI / 2), body, 0, -0.02, 0).scale.set(0.9, 1.12, 1);
  add(new THREE.SphereGeometry(0.43, 18, 14), body, 0, 0.0, 0.52).scale.set(0.86, 1.1, 1.0);
  add(new THREE.SphereGeometry(0.45, 18, 14), body, 0, 0.06, -0.5).scale.set(0.9, 1.0, 1.05);
  add(new THREE.SphereGeometry(0.3, 12, 10), body, 0, 0.26, 0.42).scale.set(0.7, 0.8, 1.4); // withers
  // neck + head + mane + ears
  const neck = new THREE.Group(); neck.position.set(0, 0.16, 0.7); neck.rotation.x = P.neck; body.add(neck);
  add(new THREE.CylinderGeometry(0.2, 0.38, 1.02, 16).translate(0, 0.45, 0), neck, 0, 0, 0).scale.set(0.72, 1, 1.22);
  add(new THREE.BoxGeometry(0.07, 1.0, 0.2).translate(0, 0.5, 0), neck, 0, 0.02, -0.24).rotation.x = -0.14; // mane
  const head = new THREE.Group(); head.position.set(0, 0.94, 0.0); head.rotation.x = P.head; neck.add(head);
  add(new THREE.SphereGeometry(0.19, 14, 10), head, 0, 0.06, -0.02).scale.set(0.75, 1, 1.15); // jowl
  add(new THREE.CylinderGeometry(0.1, 0.16, 0.6, 14).translate(0, 0.32, 0), head, 0, 0, 0.03).scale.set(0.8, 1, 1.2);
  add(new THREE.SphereGeometry(0.12, 12, 8), head, 0, 0.64, 0.03).scale.set(0.85, 0.9, 1.2); // muzzle
  for (const sd of [-1, 1]) { const ear = add(new THREE.ConeGeometry(0.045, 0.18, 6), head, sd * 0.07, -0.06, -0.12); ear.rotation.x = -P.neck - P.head + 0.3; }
  // legs: hip -> knee/hock -> fetlock -> hoof
  const leg = (x, y, z, [u, l], hind) => {
    const hip = new THREE.Group(); hip.position.set(x, y, z); hip.rotation.x = u; body.add(hip);
    if (hind) add(new THREE.SphereGeometry(0.24, 12, 10), hip, 0, -0.05, 0).scale.set(0.75, 1.2, 1); // thigh mass
    add(new THREE.CylinderGeometry(hind ? 0.1 : 0.09, hind ? 0.2 : 0.15, 0.6, 12).translate(0, -0.3, 0), hip, 0, 0, 0).scale.set(0.8, 1, 1.15);
    const knee = new THREE.Group(); knee.position.y = -0.57; knee.rotation.x = l; hip.add(knee);
    add(new THREE.SphereGeometry(0.085, 8, 6), knee, 0, 0, 0);
    add(new THREE.CylinderGeometry(0.055, 0.07, 0.5, 8).translate(0, -0.25, 0), knee, 0, 0, 0);
    add(new THREE.SphereGeometry(0.075, 8, 6), knee, 0, -0.5, 0.01);
    hooves.push(add(new THREE.CylinderGeometry(0.07, 0.085, 0.12, 10), knee, 0, -0.59, 0.025));
  };
  leg(-0.17, -0.12, 0.62, P.fl, false); leg(0.17, -0.12, 0.62, P.fr, false);
  leg(-0.19, 0.0, -0.62, P.hl, true); leg(0.19, 0.0, -0.62, P.hr, true);
  // tail: set high, flowing back and flaring out
  const tail = new THREE.Group(); tail.position.set(0, 0.3, -1.0); tail.rotation.x = P.tail; body.add(tail);
  add(new THREE.CylinderGeometry(0.07, 0.11, 0.35, 8).translate(0, -0.17, 0), tail, 0, 0, 0);
  const sw = add(new THREE.CylinderGeometry(0.1, 0.2, 0.75, 10).translate(0, -0.37, 0), tail, 0, -0.3, 0);
  sw.scale.set(0.55, 1, 1.25); sw.rotation.x = 0.35;
  g.userData = { body, hooves };
  return g;
}

/** Bronze running back mid-stride: ball tucked under the right arm, left arm stiff-arming. ~1.8 m tall, facing +z. */
function bronzeRunner(m) {
  const g = new THREE.Group(), feet = [];
  const add = (geo, parent, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o; };
  const hips = new THREE.Group(); hips.position.y = 1.0; g.add(hips);
  add(new THREE.SphereGeometry(0.17, 12, 10), hips, 0, 0, 0).scale.set(1.15, 0.8, 0.85);
  const torso = new THREE.Group(); torso.rotation.x = 0.32; hips.add(torso);
  add(new THREE.CapsuleGeometry(0.15, 0.32, 4, 12), torso, 0, 0.3, 0).scale.set(1.2, 1, 0.85);
  add(new THREE.BoxGeometry(0.58, 0.14, 0.34), torso, 0, 0.55, 0).geometry.translate(0, 0, 0); // shoulder pads
  add(new THREE.SphereGeometry(0.13, 14, 10), torso, 0, 0.73, 0.04).scale.set(0.95, 1.05, 1.08); // helmet
  add(new THREE.TorusGeometry(0.1, 0.014, 4, 12, Math.PI), torso, 0, 0.67, 0.12).rotation.set(0.2, 0, Math.PI); // face mask
  const limb = (parent, x, y, z, rx, rz, len, r1, r2) => {
    const j = new THREE.Group(); j.position.set(x, y, z); j.rotation.set(rx, 0, rz); parent.add(j);
    add(new THREE.CylinderGeometry(r2, r1, len, 10).translate(0, -len / 2, 0), j, 0, 0, 0);
    const end = new THREE.Group(); end.position.y = -len; j.add(end); return end;
  };
  // right arm cradles the ball against the ribs
  const rElbow = limb(torso, 0.3, 0.52, 0, 0.35, 0.18, 0.3, 0.065, 0.05);
  const rHand = limb(rElbow, 0, 0, 0, -1.7, -0.25, 0.28, 0.05, 0.042);
  add(new THREE.SphereGeometry(0.1, 12, 8), rHand, 0, 0.06, -0.02).scale.set(0.8, 0.8, 1.5); // football
  // left arm stiff-arms forward
  const lElbow = limb(torso, -0.3, 0.52, 0, -1.25, -0.25, 0.3, 0.065, 0.05);
  const lHand = limb(lElbow, 0, 0, 0, -0.25, 0, 0.28, 0.05, 0.042);
  add(new THREE.SphereGeometry(0.05, 8, 6), lHand, 0, 0, 0).scale.set(1, 0.6, 1.3);
  // legs: right knee driving up, left leg pushing off behind
  const rKnee = limb(hips, 0.11, -0.05, 0, -1.2, 0, 0.46, 0.1, 0.075);
  const rFoot = limb(rKnee, 0, 0, 0, 1.45, 0, 0.45, 0.07, 0.05);
  add(new THREE.BoxGeometry(0.1, 0.07, 0.26), rFoot, 0, -0.02, 0.06);
  const lKnee = limb(hips, -0.11, -0.05, 0, 0.55, 0, 0.46, 0.1, 0.075);
  const lFoot = limb(lKnee, 0, 0, 0, 0.55, 0, 0.45, 0.07, 0.05);
  feet.push(add(new THREE.BoxGeometry(0.1, 0.07, 0.26), lFoot, 0, -0.02, 0.06));
  g.userData = { hooves: feet };
  return g;
}

function plaqueTexture(lines) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#4a3a26'; g.fillRect(0, 0, 512, 256);
  g.strokeStyle = '#b89a62'; g.lineWidth = 8; g.strokeRect(14, 14, 484, 228);
  g.fillStyle = '#d9bf86'; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((t, i) => { g.font = i === 0 ? 'bold 54px Georgia, serif' : '30px Georgia, serif'; g.fillText(t, 256, i === 0 ? 80 : 140 + (i - 1) * 46); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Welded steel-mesh look for Plensa's Sho: a fine white grid with open cells. */
function meshGridTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 512);
  g.strokeStyle = '#ffffff'; g.lineWidth = 3.2;
  for (let i = 0; i <= 512; i += 512 / 48) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

/** Gothic lancet: a pointed (equilateral) arch shape extruded d deep, springing at h - w*0.87. */
function pointedArchGeo(w, h, d) {
  const r = w, sh = new THREE.Shape(), spring = h - w * 0.866;
  sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, spring);
  sh.absarc(-w / 2, spring, r, 0, Math.PI / 3, false);
  sh.absarc(w / 2, spring, r, (2 * Math.PI) / 3, Math.PI, false);
  sh.lineTo(-w / 2, 0);
  return new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 8 });
}

/** Incised lettering on a limestone panel. */
function stoneSignTexture(lines) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256 * Math.max(1, lines.length) / 2 + 64;
  const g = c.getContext('2d');
  g.fillStyle = '#e4dac4'; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = 'rgba(110,98,78,0.5)'; g.lineWidth = 6; g.strokeRect(12, 12, c.width - 24, c.height - 24);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const lh = (c.height - 40) / lines.length;
  lines.forEach((t, i) => {
    const y = 20 + lh * (i + 0.5), sp = t.split('').join(' ');
    let fs = lh * 0.7;
    g.font = `600 ${fs}px Georgia, "Times New Roman", serif`;
    const tw = g.measureText(sp).width;
    if (tw > c.width - 90) { fs *= (c.width - 90) / tw; g.font = `600 ${fs}px Georgia, "Times New Roman", serif`; }
    g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillText(sp, 513, y + 2);
    g.fillStyle = '#4f473b'; g.fillText(sp, 512, y);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Gothic rose window: twelve petals of jewel-toned glass in stone tracery (lit=true -> glow map). */
function roseWindowTexture(lit = false) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), C = S / 2;
  g.fillStyle = lit ? '#000' : '#e2d6ba'; g.fillRect(0, 0, S, S);
  const glass = lit ? ['#ffb46a', '#ff8a5a', '#ffd08a', '#c9a0ff'] : ['#20386e', '#8a1f2c', '#2c6a4a', '#5a2a74', '#c08a24'];
  g.save(); g.beginPath(); g.arc(C, C, C - 10, 0, Math.PI * 2); g.clip();
  for (let i = 0; i < 900; i++) { // mosaic of small panes
    const a = Math.random() * Math.PI * 2, rr = Math.random() * (C - 10);
    g.fillStyle = glass[(Math.random() * glass.length) | 0];
    g.fillRect(C + Math.cos(a) * rr - 7, C + Math.sin(a) * rr - 7, 14, 14);
  }
  g.restore();
  if (lit) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  g.strokeStyle = '#e2d6ba'; g.lineWidth = 12;
  g.beginPath(); g.arc(C, C, C - 12, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(C, C, C * 0.3, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < 12; i++) { // spokes + petal arcs
    const a = (i / 12) * Math.PI * 2;
    g.lineWidth = 9; g.beginPath(); g.moveTo(C + Math.cos(a) * C * 0.3, C + Math.sin(a) * C * 0.3); g.lineTo(C + Math.cos(a) * (C - 12), C + Math.sin(a) * (C - 12)); g.stroke();
    const am = a + Math.PI / 12;
    g.lineWidth = 7; g.beginPath(); g.arc(C + Math.cos(am) * C * 0.66, C + Math.sin(am) * C * 0.66, C * 0.17, 0, Math.PI * 2); g.stroke();
  }
  g.fillStyle = '#e2d6ba'; g.beginPath(); g.arc(C, C, C * 0.12, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Dense small-leaved evergreen (boxwood / holly) foliage for clipped hedges. */
function hedgeTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), R = rng(77);
  g.fillStyle = '#1f3a18'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const x = R() * S, y = R() * S, r = 2 + R() * 3.5, v = R();
    g.fillStyle = v < 0.25 ? '#16300f' : v < 0.6 ? '#2d5222' : v < 0.88 ? '#3d6a2c' : '#5c8a3e';
    g.beginPath(); g.ellipse(x, y, r, r * 0.6, R() * Math.PI, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

function circlePts(x, z, r) {
  const out = [];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; out.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); }
  return out;
}

function fieldTexture() {
  const c = document.createElement('canvas');
  c.width = 1200; c.height = 590;
  const g = c.getContext('2d');
  // Rich 2025 natural grass surround + alternating 5-yard mowed turf stripes
  g.fillStyle = '#3b732d'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#478436'; g.fillRect(36, 36, 1128, 518);
  for (let i = 0; i < 20; i++) {
    g.fillStyle = i % 2 ? '#417c32' : '#4e8e3d';
    g.fillRect(142 + i * 45.8, 50, 45.8, 490);
  }
  // White team sideline boxes + coaches' boundary
  g.fillStyle = '#ffffff';
  g.fillRect(44, 44, 1112, 8); g.fillRect(44, 538, 1112, 8);
  g.fillRect(44, 44, 8, 502); g.fillRect(1148, 44, 8, 502);
  // End zones: SMU Red ("MUSTANGS") & Royal Blue ("SMU")
  g.fillStyle = '#c8102e'; g.fillRect(52, 52, 90, 486);
  g.fillStyle = '#354ca1'; g.fillRect(1058, 52, 90, 486);
  g.fillStyle = '#ffffff'; g.font = '800 58px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.translate(97, 295); g.rotate(-Math.PI / 2); g.fillText('MUSTANGS', 0, 0); g.restore();
  g.save(); g.translate(1103, 295); g.rotate(Math.PI / 2); g.fillText('S M U', 0, 0); g.restore();

  // Yard lines & NCAA hash marks
  g.strokeStyle = '#ffffff';
  for (let y = 0; y <= 100; y++) {
    const x = 142 + y * 9.16;
    if (y % 5 === 0) {
      g.lineWidth = y % 10 === 0 ? 4 : 2.5;
      g.beginPath(); g.moveTo(x, 52); g.lineTo(x, 538); g.stroke();
    } else {
      // College hash marks & sideline ticks
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, 56); g.lineTo(x, 65);
      g.moveTo(x, 226); g.lineTo(x, 236);
      g.moveTo(x, 354); g.lineTo(x, 364);
      g.moveTo(x, 525); g.lineTo(x, 534);
      g.stroke();
    }
    if (y % 10 === 0 && y > 0 && y < 100) {
      g.font = '800 28px Inter, sans-serif'; g.fillStyle = '#ffffff';
      const n = y <= 50 ? y : 100 - y;
      g.fillText(String(n), x, 108);
      g.fillText(String(n), x, 482);
    }
  }
  // ACC conference logos at both 25-yard lines
  for (const ax of [142 + 25 * 9.16, 142 + 75 * 9.16]) {
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.font = '900 24px Inter, sans-serif';
    g.fillText('ACC', ax, 165);
    g.fillText('ACC', ax, 425);
  }
  // Midfield SMU Mustang oval crest
  g.fillStyle = '#ffffff';
  g.beginPath(); g.ellipse(600, 295, 70, 48, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#c8102e';
  g.beginPath(); g.ellipse(600, 295, 63, 41, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#354ca1'; g.lineWidth = 4; g.stroke();
  // Stylized white & blue Mustang silhouette + SMU emblem at midfield
  g.fillStyle = '#ffffff';
  g.font = '900 40px Inter, sans-serif';
  g.fillText('SMU', 600, 297);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Collegiate Georgian red-brick & cast-limestone arched colonnade texture for Ford Stadium's exterior. */
function stadiumFacadeTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d'), R = rng(1999);
  // Warm SMU red brick background
  g.fillStyle = '#a44737'; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 8) {
    const off = ((y / 8) % 2) * 14;
    for (let x = -off; x < 512; x += 28) {
      const v = (R() - 0.5) * 24;
      g.fillStyle = `rgb(${(162 + v) | 0},${(71 + v * 0.6) | 0},${(54 + v * 0.5) | 0})`;
      g.fillRect(x + 1, y + 1, 26, 6.5);
    }
  }
  // Cast limestone plinth base & horizontal Georgian belt courses
  g.fillStyle = '#d8cdb5'; g.fillRect(0, 442, 512, 70);
  g.fillStyle = 'rgba(90,78,60,0.35)'; for (let y = 458; y < 512; y += 18) g.fillRect(0, y, 512, 2);
  g.fillStyle = '#ede6d6'; g.fillRect(0, 232, 512, 22);
  g.fillStyle = '#f2ece0'; g.fillRect(0, 0, 512, 34);
  // Two rhythmic arched concourse openings per tile
  for (const ax of [128, 384]) {
    // Limestone arch surround & keystone
    g.fillStyle = '#ebe4d4';
    g.beginPath(); g.arc(ax, 326, 66, Math.PI, 0); g.lineTo(ax + 66, 442); g.lineTo(ax - 66, 442); g.closePath(); g.fill();
    // Recessed concourse seen through black steel picket gates
    g.fillStyle = '#3a3f47';
    g.beginPath(); g.arc(ax, 328, 54, Math.PI, 0); g.lineTo(ax + 54, 442); g.lineTo(ax - 54, 442); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,236,200,0.10)'; g.fillRect(ax - 54, 380, 108, 62); // lit concourse floor
    g.save(); g.beginPath(); g.arc(ax, 328, 54, Math.PI, 0); g.lineTo(ax + 54, 442); g.lineTo(ax - 54, 442); g.closePath(); g.clip();
    g.fillStyle = '#121417';
    for (let bx = ax - 54; bx <= ax + 54; bx += 9) g.fillRect(bx, 270, 3.2, 172); // pickets
    g.fillRect(ax - 54, 322, 108, 5); g.fillRect(ax - 54, 432, 108, 5); g.fillRect(ax - 1.5, 270, 4, 172); // rails + meeting stile
    g.strokeStyle = '#121417'; g.lineWidth = 3; g.beginPath(); g.arc(ax, 328, 40, Math.PI, 0); g.stroke(); // fan bar
    g.restore();
    // Upper level Georgian arched window
    g.fillStyle = '#ebe4d4';
    g.beginPath(); g.arc(ax, 124, 48, Math.PI, 0); g.lineTo(ax + 48, 212); g.lineTo(ax - 48, 212); g.closePath(); g.fill();
    g.fillStyle = '#2c3d50';
    g.beginPath(); g.arc(ax, 126, 38, Math.PI, 0); g.lineTo(ax + 38, 212); g.lineTo(ax - 38, 212); g.closePath(); g.fill();
    // White window mullions
    g.fillStyle = '#f5f2ea';
    g.fillRect(ax - 2, 88, 4, 124);
    g.fillRect(ax - 38, 154, 76, 4);
  }
  // Limestone pilasters between bays
  g.fillStyle = '#e6dfd0';
  g.fillRect(0, 34, 18, 408);
  g.fillRect(247, 34, 18, 408);
  g.fillRect(494, 34, 18, 408);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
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

function clockFaceTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#faf6eb'; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#1e2228'; g.lineWidth = 10; g.stroke();
  g.strokeStyle = '#c5a044'; g.lineWidth = 4; g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.strokeStyle = '#1d2026'; g.lineWidth = i % 3 === 0 ? 7 : 4;
    g.beginPath(); g.moveTo(128 + Math.sin(a) * 86, 128 - Math.cos(a) * 86); g.lineTo(128 + Math.sin(a) * 104, 128 - Math.cos(a) * 104); g.stroke();
  }
  // Classic 10:10 clock hands
  g.strokeStyle = '#181a20'; g.lineCap = 'round';
  g.lineWidth = 9; g.beginPath(); g.moveTo(128, 128); g.lineTo(82, 96); g.stroke();
  g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(182, 82); g.stroke();
  g.fillStyle = '#c5a044'; g.beginPath(); g.arc(128, 128, 9, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function friezeLabelTexture(text) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#f3efe6'; g.fillRect(0, 0, 1024, 96);
  g.strokeStyle = '#d4cbb8'; g.lineWidth = 4; g.strokeRect(10, 10, 1004, 76);
  g.fillStyle = '#3d372e';
  g.font = '600 44px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 512, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function scoreboardTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 440;
  const g = c.getContext('2d');
  const draw = ({ home = 35, away = 14, clock = '4TH · 02:14', note = '1ST & 10 · BALL ON 35', flash = '' } = {}) => {
    const grad = g.createLinearGradient(0, 0, 1024, 440);
    grad.addColorStop(0, '#0d1b44'); grad.addColorStop(0.5, '#1a2f6e'); grad.addColorStop(1, '#7a0c20');
    g.fillStyle = grad; g.fillRect(0, 0, 1024, 440);
    g.fillStyle = '#c8102e'; g.fillRect(0, 0, 1024, 68);
    g.fillStyle = '#ffffff'; g.font = '800 38px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('GERALD J. FORD STADIUM · PONY UP!', 512, 36);
    if (flash) { // big touchdown takeover
      g.fillStyle = '#ffe169'; g.font = '800 118px Inter, sans-serif'; g.fillText(flash, 512, 220);
    } else {
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(64, 106, 320, 220); g.fillRect(640, 106, 320, 220);
      g.fillStyle = '#ff4b68'; g.font = '800 42px Inter, sans-serif'; g.fillText('SMU MUSTANGS', 224, 152);
      g.fillStyle = '#9db4d8'; g.fillText('VISITORS', 800, 152);
      g.fillStyle = '#ffe169'; g.font = '800 120px Inter, sans-serif'; g.fillText(String(home), 224, 258); g.fillText(String(away), 800, 258);
      g.fillStyle = '#ffffff'; g.font = '700 44px Inter, sans-serif'; g.fillText(clock, 512, 210);
      g.fillStyle = '#e8edf7'; g.font = '600 26px Inter, sans-serif'; g.fillText(note, 512, 274);
    }
    g.fillStyle = '#354ca1'; g.fillRect(0, 368, 1024, 72);
    g.fillStyle = '#ffffff'; g.font = '800 32px Inter, sans-serif'; g.fillText('SOUTHERN METHODIST UNIVERSITY · DALLAS, TEXAS', 512, 405);
  };
  draw();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.userData.draw = (state) => { draw(state); t.needsUpdate = true; };
  return t;
}

function barkTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d'), R = rng(707);
  g.fillStyle = '#b4a594'; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 180; i++) {
    const x = R() * 128, y = R() * 256, w = 2 + R() * 5, h = 24 + R() * 64;
    const v = 90 + R() * 95;
    g.fillStyle = `rgb(${v | 0},${(v * 0.92) | 0},${(v * 0.84) | 0})`;
    g.fillRect(x, y, w, h);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 3);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Herringbone red-brick & cast-limestone courtyard plaza texture for the Katy and Kyle Miller Courtyard. */
function coxPlazaTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'), R = rng(2024);
  g.fillStyle = '#d9d0be'; g.fillRect(0, 0, 512, 512);
  // Warm herringbone brick pavers inside limestone grid borders
  const bSize = 16;
  for (let y = 0; y < 512; y += bSize) {
    for (let x = 0; x < 512; x += bSize) {
      const v = (R() - 0.5) * 18;
      g.fillStyle = `rgb(${(172 + v) | 0},${(104 + v * 0.7) | 0},${(86 + v * 0.6) | 0})`;
      g.fillRect(x + 1, y + 1, bSize - 2, bSize - 2);
    }
  }
  // Crisp cast-limestone walkway bands framing the courtyard
  g.strokeStyle = '#ebe4d4'; g.lineWidth = 22;
  g.strokeRect(18, 18, 476, 476);
  g.fillStyle = '#ebe4d4';
  g.fillRect(242, 0, 28, 512);
  g.fillRect(0, 242, 512, 28);
  // Central circular limestone medallion
  g.fillStyle = '#e5ddcb';
  g.beginPath(); g.arc(256, 256, 78, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#b4a892'; g.lineWidth = 4; g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Engraved limestone plaque for the SMU Cox School of Business monument sign. */
function coxMonumentTexture() {
  const c = document.createElement('canvas'); c.width = 768; c.height = 220;
  const g = c.getContext('2d');
  g.fillStyle = '#f1ebe0'; g.fillRect(0, 0, 768, 220);
  g.strokeStyle = '#c9beaa'; g.lineWidth = 8; g.strokeRect(12, 12, 744, 196);
  g.fillStyle = '#c8102e'; g.fillRect(48, 36, 672, 6);
  g.fillStyle = '#262320'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 34px Georgia, serif';
  g.fillText('SMU COX SCHOOL OF BUSINESS', 384, 90);
  g.fillStyle = '#4b453d'; g.font = '600 22px Georgia, serif';
  g.fillText('DAVID B. MILLER BUSINESS QUADRANGLE', 384, 140);
  g.fillStyle = '#354ca1'; g.fillRect(48, 176, 672, 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
