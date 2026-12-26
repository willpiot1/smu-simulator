import { eastHalls } from './eastHalls.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pointInPoly, toPts, rng } from './world.js';
import { mat } from './characters.js';
import { coxLights } from './coxFinish.js';
import { Buf, stairFlight, ashlarMaterial } from './buildings.js';
import { terrainHeight, terrainUnder } from './terrain.js';
import { Forest } from './trees.js';
import * as K from './classical.js';
import { fountain } from './water.js';
import * as F from './furniture.js';
import { bar as metalBar } from './furniture.js';
import { bronzeHorse, makeHorse, poseHorse, freeze } from './horse.js';
import { makePerson, disposePerson, coldWear } from './people.js';
import * as ST from './stadium.js';
import { NearInstances, hedgeRow, hedge, boxwoodBall, flowers, mulchMaterial, updatePlanting, hedgeMaterial } from './planting.js';
import { bakeLamps, nightUniforms } from './nightlight.js';
import { buildParking } from './parking.js';
import { surfaceMaterial, wallMaterial } from './pbr.js';
import { buildWashburne, washburneClearings } from './washburne.js';

const WHITE = '#f1eee4';
const stdMatCache = new Map();
function stdMat(hex, roughness = 0.78, metalness = 0.04) {
  const key = `${hex}_${roughness}_${metalness}`;
  let m = stdMatCache.get(key);
  if (!m) {
    const c = new THREE.Color(hex), { r, g, b } = c, lo = Math.min(r, g, b), hi = Math.max(r, g, b);
    if (metalness < 0.1 && roughness >= 0.65 && lo > 0.38 && hi - lo < 0.3) m = surfaceMaterial('stone', { color: c.multiply(new THREE.Color(0.80, 0.755, 0.665)), scale: 0.55 }); // pale masonry
    else if (roughness >= 0.85 && r > 2.6 * b && r > 2.2 * g && r < 0.45) m = surfaceMaterial('brick', { color: '#e8dcd8' });
    else m = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
    stdMatCache.set(key, m);
  }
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
    this.sunFurniture = [];
    this.dallasHall();
    eastHalls(this, friezeLabelTexture);
    this.perkinsChapel();
    this.blantonClockTower();
    this.coxBusinessSchool();
    this.cupola('Fondren Library', 3.2);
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
    if (this.world.dedman) {
      (this.clearings ||= []).push([315,666,17],[326,699,16],[298,702,11],[321,717,10],[272,723,4.75],[287.8,715.2,5.4]);
      const R = rng(882);
      for (const [x,z,s] of [[324,692,1.61],[322.3,689.8,1.26],[326.2,689.7,1.18],[316,647,.95],[318.6,647.3,.89],[353.8,701,1.17]]) {
        this.myrtle(x,z,s,R);
        const tree = this.myrtles.at(-1);
        tree.color.multiply(new THREE.Color(1,.42,.68));
      }
    }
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
    // Proportions scaled from photographs: a stepped brick drum wider than the portico, low copper saucer dome, crested crown
    const cx = bb.cx, cz = bb.cz, R = 11.5, lime = K.stone();
    g.position.set(cx, h, cz);
    const add = (geo, m, shadow = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = shadow; o.receiveShadow = true; g.add(o); return o; };
    const brickUV = surfaceMaterial('brick', { color: '#e8dcd8', uv: true });
    const zf = bb.maxz - cz, bw = 13.6; // front wall, half width of the centre block
    // attic of the centre block with its own entablature and corner balustrades
    const block = [[bw, -12.5], [bw, zf + 0.02], [-bw, zf + 0.02], [-bw, -12.5]];
    add(K.merge([K.moulding(K.architraveProfile(-0.75, 1.25), block, true), K.moulding(K.corniceProfile(0.5), block, true), K.dentils(block, 0.65, { closed: true }),
      K.box(bw * 2, 0.2, zf + 12.5, 0, 1.42, (zf - 12.5) / 2),
      K.balustrade([[bw - 0.3, -2], [bw - 0.3, zf - 0.35], [7.9, zf - 0.35]], 1.5, 1.35), K.balustrade([[-7.9, zf - 0.35], [-bw + 0.3, zf - 0.35], [-bw + 0.3, -2]], 1.5, 1.35)]), lime);
    // The north elevation in the campus aerial has a brick tympanum
    // between the two slate hips. Fit the rake to the surveyed return.
    const north = K.pediment(9.03, 3.6, 1.46, .315);
    const backZ = bb.minz - cz + 3.54;
    for (const [geo, mat] of [[north.stone,lime], [north.roof,stdMat('#687173')]]) {
      add(geo.rotateY(Math.PI-.028).translate(.68,0,backZ),mat);
    }
    const brickFace = new THREE.Shape();
    brickFace.moveTo(-8.65,0); brickFace.lineTo(8.65,0); brickFace.lineTo(0,2.73); brickFace.closePath();
    const triangle = new THREE.ShapeGeometry(brickFace);
    const uv = triangle.attributes.uv;
    for (let i=0; i<uv.count; i++) uv.setXY(i,uv.getX(i)*.54,uv.getY(i)*.54);
    add(triangle.translate(0,1.76,3.619).rotateY(Math.PI-.028).translate(.68,0,backZ),brickUV);
    // octagonal drum stage with windows
    const oct = (ap) => Array.from({ length: 8 }, (_, k) => { const a = -(k + 0.5) * Math.PI / 4, q = ap / Math.cos(Math.PI / 8); return [Math.cos(a) * q, Math.sin(a) * q]; });
    const o1 = oct(12.6), wb = new Buf(true), y0 = 1.5, y1 = 5.7;
    for (let k = 0; k < 8; k++) { const [bx, bz] = o1[k], [ax, az] = o1[(k + 1) % 8], L = Math.hypot(bx - ax, bz - az);
      wb.wallQuad([bx, y0, bz], [ax, y0, az], [ax, y1, az], [bx, y1, bz], new THREE.Color('#ffffff'), L, 0, y1 - y0, [L, y1 - y0, 3, 1]); }
    const wm = wb.mesh(wallMaterial('campus')); g.add(wm);
    const o1r = o1.slice().reverse();
    add(K.merge([K.moulding([[0, y0 - 0.05], [0.12, y0 - 0.05], [0.12, y0 + 0.3], [0, y0 + 0.4]], o1r, true), K.moulding(K.corniceProfile(y1 - 0.02, 1.02), o1r, true), K.dentils(o1r, y1 + 0.14, { closed: true }),
      K.lathe([[13.0, y1 + 0.95], [12.05, y1 + 1.06]], 8)]), lime);
    // round brick ring, stone cap
    const ring = new THREE.CylinderGeometry(12.0, 12.0, 2.0, 96, 1, true).translate(0, y1 + 1.95, 0), ru = ring.attributes.uv;
    for (let k = 0; k < ru.count; k++) ru.setXY(k, ru.getX(k) * 2 * Math.PI * 12.0, ru.getY(k) * 2.0);
    add(ring, brickUV);
    add(K.lathe([[12.0, y1 + 1.0], [12.14, y1 + 1.0], [12.14, y1 + 1.2], [12.02, y1 + 1.24]], 96), lime);
    const yb = y1 + 2.95, copper = K.copperMaterial(), copperPlain = K.copperMaterial(false);
    add(K.domeShell([[12.0, yb - 0.06], [12.34, yb - 0.02], [12.36, yb + 0.12], [12.2, yb + 0.2], [12.0, yb + 0.3], [11.9, yb + 0.72], [11.62, yb + 0.80]], 128, 32), copperPlain);
    const rise = 5.9, prof = [];
    for (let k = 0; k <= 26; k++) { const a = (k / 26) * Math.PI / 2; const x = Math.cos(a) * R * 1.01; if (x < 2.45) break; prof.push([x, yb + 0.80 + Math.sin(a) * rise]); }
    add(K.domeShell(prof, 128, 64), copper);
    const battens = [];
    const ridge = new THREE.CatmullRomCurve3(prof.map(([r,y]) => new THREE.Vector3(0,y+.018,r+.018)));
    const rib = new THREE.TubeGeometry(ridge, 24, .032, 5, false);
    for (let i=0; i<64; i++) battens.push(rib.clone().rotateY(i*Math.PI/32));
    add(K.merge(battens),stdMat('#61958a',.58,.34));
    const topY = prof[prof.length - 1][1];
    this.dallasDome = { x: cx, z: cz, y: h + yb + 0.8, r: R, rise, eave: h };
    // crown: curb, cresting of palmettes, skylight and finial
    add(K.domeShell([[2.75, topY - 0.25], [2.75, topY + 0.18], [2.92, topY + 0.24], [2.92, topY + 0.36], [2.55, topY + 0.42], [0.35, topY + 0.95], [0.3, topY + 1.2], [0.12, topY + 1.3], [0.2, topY + 1.5], [0.03, topY + 1.95]], 40, 12), copperPlain);
    const pal = new THREE.Shape(); pal.moveTo(-0.12, 0); pal.bezierCurveTo(-0.42, 0.18, -0.30, 0.42, -0.14, 0.38); pal.bezierCurveTo(-0.16, 0.56, -0.06, 0.66, 0, 0.78); pal.bezierCurveTo(0.06, 0.66, 0.16, 0.56, 0.14, 0.38); pal.bezierCurveTo(0.30, 0.42, 0.42, 0.18, 0.12, 0); pal.closePath();
    const palG = new THREE.ExtrudeGeometry(pal, { depth: 0.06, bevelEnabled: false, curveSegments: 5 }), crest = [];
    for (let k = 0; k < 24; k++) crest.push(palG.clone().translate(0, topY + 0.32, 2.74).rotateY((k / 24) * Math.PI * 2));
    const cg = K.merge(crest); cg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(cg.attributes.position.count * 2).fill(0.4), 2));
    add(cg, copperPlain);

    this.group.add(g);
    this.extraAnchors.push(new THREE.Vector3(cx, h + 12, cz));
    // Six-column portico on the south face, up on a podium with a broad flight of steps
    const faceZ = bb.maxz;
    const colH = h - b.floor - 0.65;
    const front = this.portico('Dallas Hall', [cx, faceZ + 80], 6, colH, { depth: 5.5, spacing: 3.1, colR: 0.68, stairs: 0.46, order: 'corinthian', pitch: 0.35, portal: true, label: 'DALLAS HALL' });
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
    for (const [x, z] of spots) {
      if (this.world.solidAt(x, terrainHeight(x, z) + 1, z)) continue;
      this.myrtle(x, z, 0.95 + R() * 0.2, R);
    }
  }
  /** Queue one crape myrtle for the forest. */
  myrtle(x, z, s, R) {
    const y = terrainHeight(x, z), v = 0.9 + R() * 0.25;
    (this.myrtles ||= []).push({ x, y, z, r: 2.3 * s, h: 5.2 * s, yaw: R() * Math.PI * 2, color: new THREE.Color(v, v, v), myrtle: true });
    this.world.addCircleCollider(x, z, 0.4, y + 3);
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

  coxBusinessSchool() {
    this.portico('James M. Collins Executive Education Center', [140,410], 4,8.6,
      { depth:4,spacing:2.8,colR:.42,label:'COLLINS EXECUTIVE CENTER' });
    this.cupola('James M. Collins Executive Education Center',2.2);
    const quad = this.world.cox;
    if (!quad) return;
    this.extraAnchors.push(quad.spire);
    (this.clearings ||= []).push([13,351,17],[35,351,20],[60,351,20],[79,351,18]);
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
    const podium = new THREE.Mesh(K.merge([K.box(width + 2, podH, front, 0, -podH / 2, front / 2), K.moulding([[0, -0.32], [0.07, -0.28], [0.07, -0.02], [0, 0]], [[width / 2 + 1, 0], [width / 2 + 1, front], [-width / 2 - 1, front], [-width / 2 - 1, 0]])]), K.stone(K.CASTSTONE));
    podium.castShadow = podium.receiveShadow = true;
    g.add(podium);
    const order = opts.order || 'ionic', T = K.templeFront({ n, spacing, colH, colR, depth: depth + 0.35, order, pitch: opts.pitch ?? 0.38 });
    const front3 = new THREE.Mesh(T.stone, K.stone(order === 'corinthian' ? K.LIMESTONE : K.CASTSTONE)), roof = new THREE.Mesh(T.roof, new THREE.MeshStandardMaterial({ color: '#5d6668', roughness: 0.8, side: THREE.DoubleSide }));
    for (const o of [front3, roof]) { o.castShadow = o.receiveShadow = true; g.add(o); }
    for (let i = 0; i < n; i++) {
      const x = -((n - 1) * spacing) / 2 + i * spacing, zc = depth + 0.35 - colR * 1.5;
      const sgn = nx * -dz + nz * dx >= 0 ? 1 : -1; // local x maps to +/- the edge direction
      this.world.addCircleCollider(mx + nx * zc + dx * x * sgn, mz + nz * zc + dz * x * sgn, colR + 0.15, F + colH);
    }
    if (opts.label) { // name cut into the frieze
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(T.hw * 1.7, 12.5), 0.95), new THREE.MeshStandardMaterial({ map: friezeLabelTexture(opts.label, true), transparent: true, roughness: 0.9, depthWrite: false }));
      plaque.position.set(0, T.frieze, T.f + 0.05);
      g.add(plaque);
    }
    if (opts.portal) { // tall bronze doors in a stone aedicule
      const dark = new THREE.MeshStandardMaterial({ color: '#1d1a16', roughness: 0.42, metalness: 0.35 }), glass = new THREE.MeshStandardMaterial({ color: '#203038', roughness: 0.115, metalness: .22, emissive: '#cb8042', emissiveIntensity: 0 });
      const pw = 1.35, ph = 5.2;
      const st = new THREE.Mesh(K.merge([K.box(0.5, ph + 0.4, 0.4, -pw - 0.27, (ph + 0.4) / 2, 0.15), K.box(0.5, ph + 0.4, 0.4, pw + 0.27, (ph + 0.4) / 2, 0.15), K.box(pw * 2 + 1.06, 0.55, 0.42, 0, ph + 0.28, 0.16), K.moulding(K.corniceProfile(ph + 0.55, 0.62), [[pw + 0.6, 0], [pw + 0.6, 0.36], [-pw - 0.6, 0.36], [-pw - 0.6, 0]]), K.box(0.3, 0.8, 0.5, -pw - 0.27, ph + 0.1, 0.36), K.box(0.3, 0.8, 0.5, pw + 0.27, ph + 0.1, 0.36)]), K.stone());
      const dg = [K.box(pw * 2, 0.16, 0.14, 0, 2.9, 0.06), K.box(0.1, ph, 0.14, 0, ph / 2, 0.06), K.box(pw * 2, 0.12, 0.12, 0, ph - 0.05, 0.06)];
      for (const q of [-1, 1]) { for (const x of [0.12, 0.62, 1.2]) dg.push(K.box(0.12, ph, 0.12, q * x, ph / 2, 0.05)); for (const y of [0.35, 1.2, 2.1, 3.6, 4.35]) dg.push(K.box(pw, y < 0.5 ? 0.7 : 0.09, 0.1, q * pw / 2, y, 0.05)); }
      const gm = new THREE.Mesh(new THREE.PlaneGeometry(pw * 2, ph).translate(0, ph / 2, 0.045), glass);
      gm.position.z = .19; // clear of the wall's raised sill
      this.nightGlows.push({mat:glass,max:.68});
      const trim = [], panes = [];
      const dm = new THREE.Mesh(K.merge(dg).translate(0,0,.19), dark);
      dg.length = 0;
      for (const sign of [-1,1]) {
        const pull = sign*.243;
        for (const y of [.85,1.48]) trim.push(metalBar([pull,y,.28],[pull,y,.408],.026));
        trim.push(metalBar([pull,.81,.408],[pull,1.52,.408],.032,12));
        trim.push(K.box(1.04,.26,.04,sign*.7,.2,.32));
        // Suspended hexagonal porch lanterns, including ribs, finial and hanger.
        const x = sign*spacing, y = 4.82, z = depth*.45;
        dg.push(metalBar([x,y+.52,z],[x,colH+.16,z],.028),
          new THREE.ConeGeometry(.35,.25,6).translate(x,y+.515,z),
          new THREE.CylinderGeometry(.231,.138,.136,6).translate(x,y-.456,z),
          new THREE.SphereGeometry(.074,10,8).translate(x,y-.555,z));
        for (let i=0;i<6;i++) {
          const a = i*Math.PI/3, at = (r,h) => [x+Math.sin(a)*r,y+h,z+Math.cos(a)*r];
          dg.push(metalBar(at(.225,-.4),at(.31,.4),.022));
        }
        panes.push(new THREE.CylinderGeometry(.297,.217,.79,6).translate(x,y,z));
      }
      const light = new THREE.MeshStandardMaterial({color:'#f9eacf',emissive:'#ffd99a',emissiveIntensity:0});
      this.nightGlows.push({mat:light,max:2.6});
      const brass = new THREE.Mesh(K.merge(trim), stdMat('#b69057',.32,.72));
      const glow = new THREE.Mesh(K.merge(panes),light);
      const cages = new THREE.Mesh(K.merge(dg),dark);
      for (const o of [st, dm, gm, brass, cages, glow]) { o.castShadow = o.receiveShadow = true; g.add(o); }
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
    const rails = (half, run, rise, count) => {
      if (count < 4) return;
      const pieces = [], posts = Math.ceil(run/1.12);
      for (const side of [-1,1]) {
        const x = side*(half+.18);
        const rail = (f,h) => [x, h-rise*f, front+run*f];
        for (const h of [1.16,.79]) pieces.push(metalBar(rail(0,h),rail(1,h),h>1 ? .041 : .023,12));
        for (let i=0; i<=posts; i++) {
          const f = i/posts;
          pieces.push(metalBar(rail(f,.15),rail(f,1.16),.038,10));
          if (i===0 || i===posts) pieces.push(new THREE.SphereGeometry(.073,12,8).translate(...rail(f,1.17)));
        }
      }
      const rail = new THREE.Mesh(K.merge(pieces),stdMat('#39342c',.39,.56));
      rail.castShadow = rail.receiveShadow = true; g.add(rail);
    };
    stairFlight(this.world, this.stairBuf, [mx + nx * front, mz + nz * front], t, nn, width * (opts.stairs ?? 0.38), F, 0, 'georgian', opts.portal ? rails : null);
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
    this.stoneFront('McFarlin Memorial Auditorium', [-16, 140], { width: 14.5, top: b.h - 1.0, cols: 2, colR: 0.5, piers: 1.5, depth: 1.7, entH: 1.5, attic: { h: 1.7, extra: 0, label: 'McFARLIN AUDITORIUM' }, bay: 'auditorium', stairs: 0.5 });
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

    const INNER = 0.56, TOP = 17.5, ROWS = 36;
    const base = st.level ?? terrainHeight(cx, cz);
    // South end zone (-ax, -az) is closed by the 2024 Garry Weber End Zone Complex
    const isSouthGap = (dx, dz) => {
      const l = Math.hypot(dx, dz) || 1;
      return (dx / l) * (-ax) + (dz / l) * (-az) > 0.76;
    };

    const rows = [], ext = new ST.Panels('campusArch', 4.4, 4.7), wallCap = [], padWall = [], ribbon = [];
    const quad = (arr, a, b, c, d) => arr.push(...a, ...b, ...c, ...a, ...c, ...d);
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
        const q = (p, s) => [cx + (p[0] - cx) * s, cz + (p[1] - cz) * s];
        rows.push({ a0: q(p0, s0), a1: q(p1, s0), b0: q(p0, s1), b1: q(p1, s1), y, yPrev, aisle: i % 2 === 0 && segLen > 4 ? [0.5 - 0.7 / segLen, 0.5 + 0.7 / segLen] : null, chair: r < 18 && Math.abs(mx * rx + mz * rz) > Math.abs(mx * ax + mz * az) });
      }
      // Mid-bowl glowing SMU crimson LED ribbon fascia
      const sm = INNER + (1 - INNER) * 0.52;
      const ym = base + 1.35 + (TOP - 1.35) * 0.52;
      quad(ribbon, P(p0, sm, ym - 0.1), P(p1, sm, ym - 0.1), P(p1, sm, ym + 0.75), P(p0, sm, ym + 0.75));

      // Collegiate Georgian arched red-brick & limestone exterior wall
      const top = base + TOP + 2.4;
      ext.add(p0, p1, base - 0.3, top);
      quad(wallCap, [p0[0], base - 4, p0[1]], [p1[0], base - 4, p1[1]], [p1[0], base - 0.3, p1[1]], [p0[0], base - 0.3, p0[1]]);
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
    const [conc, bench, chairs] = ST.seating(rows);
    for (const [g, mt] of [[conc, surfaceMaterial('stone', { color: '#8f8b82', scale: 0.4, side: THREE.DoubleSide })], [bench, new THREE.MeshStandardMaterial({ color: '#a9aeb3', roughness: 0.42, metalness: 0.75, side: THREE.DoubleSide })], [chairs, new THREE.MeshStandardMaterial({ color: '#520d19', roughness: 0.6, side: THREE.DoubleSide })]]) { const m = new THREE.Mesh(g, mt); m.castShadow = m.receiveShadow = true; this.group.add(m); }
    mk(padWall, '#8a1022', 0.6, 0); // crimson padded field wall
    mk(wallCap, stdMat('#ebe4d4', 0.76, 0.02)); // cast limestone cornice & coping
    const ribbonMat = new THREE.MeshStandardMaterial({ color: '#5e0c18', roughness: 0.35, emissive: '#ff2442', emissiveIntensity: 0.10, side: THREE.DoubleSide });
    this.nightGlows.push({ mat: ribbonMat, max: 1.4 });
    mk(ribbon, ribbonMat);

    this.group.add(ext.mesh());

    const suiteGlassMat = new THREE.MeshStandardMaterial({ color: '#2a3640', roughness: 0.06, metalness: 0.6, envMapIntensity: 1.6, emissive: '#ffdf9e', emissiveIntensity: 0 });
    this.nightGlows.push({ mat: suiteGlassMat, max: 0.95 });
    const brickStd = stdMat('#a44636', 0.88, 0.02);
    const stoneStd = stdMat('#ece5d5', 0.74, 0.02);
    const slateStd = stdMat('#4d555e', 0.72, 0.08);
    const darkTrim = stdMat('#1c212a', 0.45, 0.45);

    // =========================================================================
    // 1. WEST SIDELINE: 3-Level Collegiate Georgian Press Box & Luxury Suites
    // =========================================================================
    const rim = rayToPoly(cx, cz, -rx, -rz, pts), pbPos = toWorld(0, -(rim - 2.2), TOP + 1.2);
    const pb = new THREE.Group();
    pb.position.set(pbPos[0], pbPos[1], pbPos[2]);
    pb.rotation.y = -ang; // local +x = NORTH, local +z = EAST (facing field!)
    // Main 3-story brick tower
    pb.add(new ST.Panels('campus', 3.6, 4.4).box(72, 11.5, 0, 0, 13.5).box(70, 6.4, -2.4, -TOP - 1, 0).mesh());
    for (let px = -33; px <= 33; px += 11) { const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 9, 16), stoneStd); col.position.set(px, -4.3, 4.4); col.castShadow = true; pb.add(col); }
    const frameMat = F.metal('#c9ccd0', { rough: 0.4, metalness: 0.7 });
    const glaze = (to, w, h, y, z, back = false) => { const [a, b] = ST.glazing(w, h, 1.55, h > 3.5 ? 3 : 2), q = new THREE.Group(); q.add(new THREE.Mesh(a, suiteGlassMat), new THREE.Mesh(b, frameMat)); q.position.set(0, y, z); if (back) q.rotation.y = Math.PI; to.add(q); };
    // Horizontal limestone belt courses & grand Georgian cornice
    for (const cy of [0.4, 4.7, 9.0, 13.7]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(73.4, cy > 13 ? 0.85 : 0.45, 12.4), stoneStd);
      band.position.set(0, cy, 0);
      pb.add(band);
    }
    // 3 tiers of luxury club & press box glass overlooking the 50-yard line
    for (const gy of [2.6, 6.9, 11.2]) {
      glaze(pb, 66, 2.9, gy, 5.86);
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
    gw.add(new ST.Panels('campusArch', 4.4, 4.6).box(70, 18, 0, 0, 5.2).box(70, 18, -0.5, 6, 12.4).box(72, 17.5, -0.6, 13.2, 20).mesh());
    const tunnelArch = new THREE.Mesh(new THREE.BoxGeometry(10.5, 5.2, 16), darkTrim); tunnelArch.position.set(0, 2.6, 1.35);
    for (const s of [-1, 1]) { const q = new THREE.Group(); q.position.x = s * 19.5; glaze(q, 26, 3.4, 2.3, 9.06); gw.add(q); }
    gw.add(tunnelArch);

    // Mid-level (Level 2) open-air club balcony, loge boxes & Flanagan Training Table glass
    const gwDeck2 = new THREE.Mesh(new THREE.BoxGeometry(74, 0.9, 21), stoneStd); gwDeck2.position.set(0, 5.6, 1.2);
   
    glaze(gw, 64, 5.0, 9.0, 8.58);
    const gwClubRail = new THREE.Mesh(F.merge([new THREE.BoxGeometry(72, 0.05, 0.07).translate(0, 0.55, 0), new THREE.BoxGeometry(72, 0.03, 0.04).translate(0, -0.4, 0), ...Array.from({ length: 121 }, (_, i) => new THREE.BoxGeometry(i % 6 ? 0.018 : 0.05, 1.05, i % 6 ? 0.018 : 0.05).translate(-36 + i * 0.6, 0, 0))]), darkTrim); gwClubRail.position.set(0, 6.55, 11.4);
    gw.add(gwDeck2, gwClubRail);

    // Upper-level (Level 3) Armstrong Football Center + Collegiate Georgian arched colonnade & cornice
    const gwDeck3 = new THREE.Mesh(new THREE.BoxGeometry(74, 0.85, 20), stoneStd); gwDeck3.position.set(0, 12.8, 0.4);
   
    glaze(gw, 64, 4.6, 16.6, 8.24);
    const gwCornice = new THREE.Mesh(new THREE.BoxGeometry(75, 1.2, 19.5), stoneStd); gwCornice.position.set(0, 20.5, -0.4);
    const gwRoof = new THREE.Mesh(new THREE.BoxGeometry(72, 1.8, 17.5), slateStd); gwRoof.position.set(0, 22.0, -0.6);
    // Classical limestone pilasters across both field-facing & Mockingbird-facing facades
    for (let px = -32; px <= 32; px += 8) {
      const colF = new THREE.Mesh(new THREE.BoxGeometry(1.1, 14.5, 1.1), stoneStd); colF.position.set(px, 13.0, 8.9);
      const colB = new THREE.Mesh(new THREE.BoxGeometry(1.2, 20.0, 1.2), stoneStd); colB.position.set(px, 10.2, -9.5);
      gw.add(colF, colB);
    }
    // Glowing SMU crimson ribbon across the Garry Weber facade + engraved building name
    const gwRibbon = new THREE.Mesh(new THREE.BoxGeometry(72, 0.7, 0.2), ribbonMat); gwRibbon.position.set(0, 12.8, 10.5);
    const gwPlaque = new THREE.Mesh(new THREE.PlaneGeometry(36, 1.8), new THREE.MeshStandardMaterial({ map: friezeLabelTexture('GARRY WEBER END ZONE COMPLEX'), roughness: 0.7 }));
    gwPlaque.position.set(0, 20.5, 9.45);
    const gwPlaqueBack = gwPlaque.clone(); gwPlaqueBack.position.set(0, 20.5, -10.2); gwPlaqueBack.rotation.y = Math.PI;
    gw.add(gwDeck3, gwCornice, gwRoof, gwRibbon, gwPlaque, gwPlaqueBack);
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
    const fg = new THREE.PlaneGeometry(fieldLen + 10, fieldW + 10);
    fg.rotateX(-Math.PI / 2);
    const field = new THREE.Mesh(fg, ST.fieldMaterial());
    field.rotation.y = -ang;
    field.position.set(cx, base + 0.13, cz);
    field.receiveShadow = true; field.name = 'field';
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
    for (const side of [-1, 1]) {
      for (const bl of [-18, 0, 18]) {
        const bp = toWorld(bl, side * 27.5, 0.42);
        const bench = new THREE.Mesh(new THREE.BoxGeometry(10, 0.12, 0.55), benchMat);
        bench.position.set(bp[0], bp[1], bp[2]);
        bench.rotation.y = -ang;
        this.group.add(bench);
      }
      const tp = toWorld(side * -12, side * 29.8, 1.3);
      const tent = ST.canopy(side < 0 ? '#8a1022' : '#26407f');
      tent.position.set(tp[0], base + 0.1, tp[2]);
      tent.rotation.y = -ang;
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
      const geo = new THREE.PlaneGeometry(4.2, 2.6, 16, 6); geo.userData.live = true;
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
        if (this.world.cox && x>0 && Math.abs(zz-351)<20) continue;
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
    const stoneMat = surfaceMaterial('stone', { color: '#cfc4ab', scale: 0.5 }), soilMat = mulchMaterial(), R = rng(1213), plants = [];
    // flowerbeds flanking the walk to Dallas Hall: clipped boxwood behind drifts of red and white vinca
    for (const [bx, bz] of [[-28, 108], [-4, 108], [-28, 152], [-4, 152], [-28, 198], [-4, 198]]) {
      const gy = terrainHeight(bx, bz);
      if (this.world.solidAt(bx, gy + 0.5, bz)) continue;
      const g = new THREE.Group(); g.position.set(bx, gy, bz);
      const L = 4.4, D = 2.4, t = 0.16;
      for (const [w, d, x, z] of [[L, t, 0, D / 2 - t / 2], [L, t, 0, -D / 2 + t / 2], [t, D - 2 * t, L / 2 - t / 2, 0], [t, D - 2 * t, -L / 2 + t / 2, 0]]) { const c = new THREE.Mesh(new THREE.BoxGeometry(w, 0.62, d), stoneMat); c.position.set(x, -0.10, z); c.castShadow = c.receiveShadow = true; g.add(c); }
      const soil = new THREE.Mesh(new THREE.BoxGeometry(L - 0.2, 0.5, D - 0.2), soilMat); soil.position.y = -0.09; soil.receiveShadow = true;
      const h = hedge(0.62, 0.66, L - 0.6); h.position.set(0, 0.14, -0.62);
      g.add(soil, h); this.group.add(g);
      for (let x = -L / 2 + 0.36; x < L / 2 - 0.28; x += 0.205) for (let z = -0.10; z < D / 2 - 0.26; z += 0.19) {
        const px = x + (R() - 0.5) * 0.09, pz = z + (R() - 0.5) * 0.09, white = pz > 0.52 + 0.10 * Math.sin(px * 2.6);
        plants.push([bx + px, gy + 0.13, bz + pz, white ? '#f3efe9' : R() < 0.12 ? '#d2486a' : '#b0142c']);
      }
    }
    this.dallasCourt(plants);
    this.plants = plants;

    // bronze mustang on a limestone pedestal, south of Dallas Hall
    const mx = -16, mz = 114, my = terrainHeight(mx, mz);
    if (!this.world.solidAt(mx, my + 1, mz)) {
      const mg = new THREE.Group(); mg.position.set(mx, my, mz);
      const st = K.stone('#c9bfa8'), tier = (w, d, y0, y1, e = 0.05) => { const s2 = new THREE.Shape(); s2.moveTo(-w / 2, -d / 2); s2.lineTo(w / 2, -d / 2); s2.lineTo(w / 2, d / 2); s2.lineTo(-w / 2, d / 2); s2.closePath(); const q = new THREE.Mesh(new THREE.ExtrudeGeometry(s2, { depth: y1 - y0 - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelSegments: 3, bevelOffset: -e }).rotateX(-Math.PI / 2), st); q.position.y = y0 + e; q.castShadow = q.receiveShadow = true; mg.add(q); };
      tier(2.7, 3.3, -0.4, 0.22, 0.03); tier(2.2, 2.8, 0.22, 0.40, 0.07); tier(1.75, 2.35, 0.40, 1.52, 0.02); tier(2.0, 2.6, 1.52, 1.70, 0.06);
      const horse = F.rearingHorse(F.bronze()); horse.scale.setScalar(2.75); horse.position.y = 1.66; mg.add(horse);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.34, 0.03), F.bronze()); plate.position.set(0, 0.98, 1.185); mg.add(plate);
      this.group.add(mg);
      this.world.addCircleCollider(mx, mz, 1.5, my + 4.2);
    }
  }

  // The four small lawn polygons in the campus survey sit inside the larger
  // plaza polygon. Keep the two crossing paths continuous below the stairs.
  dallasCourt(plants) {
    const gardens = this.world.data.areas.filter(a => a.t === 'grass' &&
      a.p.length === 8 && a.p[0] > -20 && a.p[0] < -10 && a.p[1] > 49 && a.p[1] < 56);
    if (gardens.length !== 4) return;
    const R = rng(1915);
    const pieces = [], edging = [], beds = [];
    const grade = (x,z) => terrainHeight(x,z) + .203;
    const tile = (collection,x,z,l,w,h,top) => {
      // The slab follows the same surveyed heights as the paving. A
      // single diagonal across the base can rise through the tile tops.
      const g = new THREE.BoxGeometry(l,h,w,Math.ceil(l/1.36),1,Math.ceil(w/1.21));
      const pos = g.attributes.position;
      for (let k=0;k<pos.count;k++) {
        const a=x+pos.getX(k), b=z+pos.getZ(k);
        pos.setXYZ(k,a,grade(a,b)+top-h/2+pos.getY(k),b);
      }
      g.computeVertexNormals();
      collection.push(g);
    };
    // Joints are modelled in the stone with a narrow recessed grout bed.
    tile(edging,-15,53.61,16.22,16.8,.32,-.014);
    for(let row=0; row<14; row++) for(let col=0; col<12; col++)
      tile(pieces,-15+(col-5.5)*1.35,53.61+(row-6.5)*1.2,1.335,1.185,.035,0);
    this.world.addHeightPatch(-23.1,-6.9,45.21,62.01,grade);
    for(const a of gardens) {
      const {cx:x,cz:z} = bbox(toPts(a.p));
      tile(beds,x,z,2.97,2.84,.09,.075);
      for(const side of [-1,1]) {
        tile(pieces,x+side*1.48,z,.126,2.96,.14,.12);
        tile(pieces,x,z+side*1.42,2.84,.126,.14,.12);
      }
      // Dark boxwood centres and compact drifts of alternating white and red.
      for(const s of [-1,1]) {
        const ball=boxwoodBall(.46+R()*.09);
        ball.position.set(x+s*.46,grade(x,z)+.04,z);
        this.group.add(ball);
      }
      for(let i=-5;i<=5;i++) for(let j=-5;j<=5;j++) {
        if(Math.abs(i)<4 && Math.abs(j)<3) continue;
        const u=x+i*.237+R()*.08-.04, v=z+j*.224+R()*.08-.04;
        plants.push([u,grade(u,v)+.069,v,Math.abs(j)===5 || Math.abs(i)===5?'#fcf4e6':R()>.3?'#cf1742':'#ef405d']);
      }
      this.world.addPolyCollider(toPts(a.p),grade(x,z)+.68);
    }
    for(const [parts,mat] of [[pieces,surfaceMaterial('stone',{color:'#d9cbb4',scale:.52})],
        [edging,stdMat('#887d69')],[beds,mulchMaterial()]]) {
      const m = new THREE.Mesh(K.merge(parts),mat);
      m.receiveShadow=true;
      this.group.add(m);
    }
    this.world.addZone('Dallas Hall Lawn',[[-43,46],[13,46],[13,114],[-43,114]]);
    Object.assign(this.world.named[0],{sub:'South steps · Dallas Hall',arrival:[-15,60.5,Math.PI]});
  }

  fountains() {
    for (const p of this.world.data.pois) {
      if (p.t !== 'fountain') continue;
      if (!this.world.inCampus(p.x, p.z)) continue;
      const area = this.world.data.areas.find((a) => a.t === 'water' && a.n === p.n);
      let r = 3.2, wy;
      if (area) {
        const ap = toPts(area.p), bb = bbox(ap);
        r = Math.max(2.5, Math.min(bb.w, bb.d) / 2);
        wy = terrainUnder(ap).max + 0.12;
      } else wy = terrainUnder(circlePts(p.x, p.z, r)).max + 0.12;
      // octagonal paved apron (the aerial photo's plaza is often a few metres off the OSM point)
      const apron = new THREE.RingGeometry(0.2, r + 4.2, 96, 8);
      apron.rotateX(-Math.PI / 2);
      const ap = apron.attributes.position;
      for (let k = 0; k < ap.count; k++) ap.setY(k, terrainHeight(p.x + ap.getX(k), p.z + ap.getZ(k)) + 0.17);
      apron.computeVertexNormals();
      const apronMesh = new THREE.Mesh(apron, Object.assign(surfaceMaterial('stone', { color: '#beae92', scale: 0.34, joints: [p.x, p.z, r + 0.62] }), { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      apronMesh.position.set(p.x, 0, p.z);
      apronMesh.receiveShadow = true;
      this.group.add(apronMesh);
      const outer = r + 4.2;
      this.world.addHeightPatch(p.x - outer, p.x + outer, p.z - outer, p.z + outer,
        (x, z) => Math.hypot(x - p.x, z - p.z) < outer ? terrainHeight(x, z) + 0.17 : null);
      this.group.add(fountain({ x: p.x, y: wy - 0.26, z: p.z, r, plume: Math.min(4.4, 1.6 + r * 0.62) }));
      (this.pavedCircles ||= []).push([p.x, p.z, r + 4.2]);
      this.world.addCircleCollider(p.x, p.z, r + 0.3, wy + 0.45);
      if (p.n && p.n !== 'Fountain') {
        this.world.named.unshift({ name: p.n, pts: circlePts(p.x, p.z, r + 4), zone: true, minx: p.x - r - 4, maxx: p.x + r + 4, minz: p.z - r - 4, maxz: p.z + r + 4 });
      }
    }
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
        const bz = F.bronze(), hr = bronzeHorse(bz, { neck: 0.42, neck2: 0.12, head: -0.62, fl: [-0.06], fr: [0.05], hl: [0.05], hr: [-0.05], tail: 0.15 }, 1.0);
        hr.position.y = 0.96; g.add(hr);
        const rider = figure(bz, { armL: [0.15, 0, -1.55], armR: [0.15, 0, 1.55], foreL: [-0.1], foreR: [-0.1], legL: [-0.55, 0, -0.62], legR: [-0.55, 0, 0.62], shinL: [0.75], shinR: [0.75], footL: [0.4], footR: [0.4], spine: [-0.22], neck: [-0.25], head: [-0.42], hips: [0] });
        rider.position.set(0, 0.96 + 0.70, -0.12); g.add(rider);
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
      } else g.add(sculpture(p.n, F.bronze(), Math.abs(Math.round(p.x * 7 + p.z))));
      const sy = terrainHeight(p.x, p.z);
      if (/Reclining/.test(p.n)) plinth.scale.set(2.3, 1, 0.85);
      if (/Mouse/.test(p.n)) g.rotation.y = Math.PI / 2; // faces the boulevard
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
      const bz = F.bronze();
      const herd = [
        { at: [0.3, 2.6], rot: 0.05, pose: { pitch: 0.05, neck: 0.22, neck2: 0.05, head: -0.25, fl: [-1.05, 0.12, 0.1], fr: [-0.62, 1.15, 0.7], hl: [0.62, 0.05, 0.10, 0.5], hr: [0.28, 0.12, 0.06, 0.2], tail: 1.0, tail2: 0.25, sway: 0.12 } },
        { at: [-1.6, -0.6], rot: -0.08, pose: { pitch: -0.07, neck: -0.05, head: 0.08, fl: [-0.72, 1.55, 0.9], fr: [-0.30, 1.35, 0.8], hl: [-0.55, 0.35, -0.15, 0.1], hr: [-0.16, 0.18, -0.05, 0.2], tail: 0.85, tail2: 0.3, sway: -0.15, turn: 0.12 } },
        { at: [1.5, -3.1], rot: 0.12, pose: { pitch: -0.40, neck: -0.05, neck2: 0.1, head: 0.35, fl: [-0.95, 1.5, 0.8], fr: [-0.55, 1.75, 0.9], hl: [0.32, 0.30, -0.18, 0.1], hr: [-0.05, 0.45, -0.25, 0.1], tail: 0.95, tail2: 0.2, sway: 0.1, turn: -0.12 } },
      ];
      for (const hd of herd) {
        const hz = bronzeHorse(bz, hd.pose, 1.5);
        hz.position.set(hd.at[0], 0.81, hd.at[1]); hz.rotation.y = hd.rot;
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
      const segs = [];
      for (let a = 0; a < Math.PI * 2; a += 0.11) { const m4 = a % (Math.PI / 2); if (m4 < 0.28 || m4 > Math.PI / 2 - 0.28) continue; segs.push(a); }
      const hedge = new THREE.InstancedMesh(new THREE.BoxGeometry(0.95, 0.95, 0.98, 4, 4, 4), hedgeMaterial(), segs.length);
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
      const fig = runner(F.bronze()); fig.scale.setScalar(1.25); fig.position.y = 0.34 + 1.875; g.add(fig);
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
    const h = makeHorse('pony', F.bronze());
    poseHorse(h, { neck: 1.25, neck2: 0.30, head: -0.25, turn: 0.30, fl: [-1.15, 2.55, 0.5], fr: [-0.95, 2.45, 0.5], hl: [-1.0, 1.75, -1.75, 0.3], hr: [-1.1, 1.75, -1.75, 0.3], tail: -0.25, tail2: -0.5, sway: 0.5 });
    const pony = new THREE.Mesh(freeze(h), h.userData.mesh.material); pony.castShadow = pony.receiveShadow = true;
    pony.rotation.y = Math.PI / 2; pony.position.set(-0.05, 1.05, 0); pony.scale.setScalar(0.92);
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
    this.buildForest();
    this.parking = buildParking(this.world, this.group, this.treeList);
  }
  buildForest() {
    this.forest = new Forest(this.treeList.concat(this.myrtles || []));
    this.group.add(this.forest.group);
    if (this.season) this.setSeason(this.season);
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
    const q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    hedgeRow(this.group, spots.map(([x, y, z, ry]) => {
      const v = 0.92 + R() * 0.16;
      return { m: new THREE.Matrix4().compose(P.set(x, y - 0.05, z), q.setFromAxisAngle(up, ry), S), c: new THREE.Color(v, v, v) };
    }), 0.92, 0.92, 1.36);
    this.hedgeCount = spots.length;
  }

  // ---------- limestone-edged raised planters on the brick plazas (Laura Bush Promenade, Hughes-Trigg, flagpole plaza) ----------
  plazaPlanters() {
    const W = this.world, R = rng(2023), { onWalk, nearDoor, flat } = this.siteTests();
    const T = W.data.trees, stride = W.data.treeFormat === 'x,z,r,h' ? 4 : 3;
    const stone = stdMat('#e4d9bf', 0.86), coping = stdMat('#efe7d4', 0.8), soil = mulchMaterial();
    const flowerCols = ['#c23a68', '#f0ece4', '#8a4a9c', '#c4482c'];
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
        for (const sx of [-1, 1]) { const b = boxwoodBall(0.56); b.position.set(sx * (L / 2 - 0.85), H - 0.1, 0); g.add(b); }
        const tint = flowerCols[Math.floor(R() * flowerCols.length)], span = L - 3.0, cy = Math.cos(g.rotation.y), sy = Math.sin(g.rotation.y);
        for (let a = -span / 2; a <= span / 2; a += 0.21) for (let b = -D / 2 + 0.45; b <= D / 2 - 0.45; b += 0.2) { const u = a + (R() - 0.5) * 0.09, v = b + (R() - 0.5) * 0.09; (this.plants ||= []).push([x + u * cy + v * sy, y + H - 0.07, z - u * sy + v * cy, tint]); }
        this.group.add(g);
        const c = Math.cos(g.rotation.y), sn = Math.sin(g.rotation.y);
        const corner = (a, b) => [x + a * c + b * sn, z - a * sn + b * c];
        W.addPolyCollider([corner(-L / 2, -D / 2), corner(L / 2, -D / 2), corner(L / 2, D / 2), corner(-L / 2, D / 2)], y + H + 0.1);
      }
    }
    this.planterCount = placed.length;
    if (this.plants?.length) flowers(this.group, this.plants);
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
    grass.userData.fixedBatch = mulch.userData.fixedBatch = true;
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
    for (const [x, , z] of spots) this.myrtle(x, z, 0.82 + R() * 0.3, R);
    this.myrtleCount = spots.length;
  }

  // ---------- trees: one per crown detected in the aerial photo (tools/build_imagery.py) ----------
  trees() {
    const w = this.world, R = rng(1911);
    const T = w.data.trees, list = [], stride = w.data.treeFormat === 'x,z,r,h' ? 4 : 3;
    for (let i = 0; i < T.length; i += stride) {
      const [x, z, r] = [T[i], T[i + 1], T[i + 2]];
      const mh = stride === 4 ? T[i + 3] : 0; // lidar canopy height (0 = unknown)
      const blocked = (a,b) => w.solidAt(a,terrainHeight(a,b)+2,b) ||
        (!w.inCampus(a,b) && w.groundHeight(a,b)-terrainHeight(a,b)>.1 && !w.onPavement(a,b,0)) ||
        [[0,0],[.9,0],[-.9,0],[0,.9],[0,-.9]].some(([u,v]) =>
          w.groundHeight(a+u,b+v)-terrainHeight(a+u,b+v) > .25);
      // Preserve the measured street canopy when its centre falls on
      // a new porch. Look for the trunk in the adjoining garden.
      const obstructed = blocked(x,z);
      if (obstructed && (r<2.7 || w.inCampus(x,z))) continue;
      if ((this.clearings || []).some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr + r * 0.6)) continue; // statue plazas
      // A canopy centroid can be several metres from its trunk. Search the
      // verge before accepting a tree over a footpath or a carriageway.
      const margin = .24 + .062*r;
      if (!obstructed && !w.onPavement(x,z,margin)) list.push([x,z,r,mh]);
      else {
        verge: for (let d=.8; d<=Math.min(5,r+.9); d+=.75) {
          for (let j=0; j<12; j++) {
            const angle = j*Math.PI/6 + i*.31, a = x + d*Math.cos(angle), b = z + d*Math.sin(angle);
            if (w.onPavement(a,b,margin) || !w.lawnAt(a,b) || blocked(a,b)) continue;
            if (w.groundHeight(a,b)-terrainHeight(a,b) > .23) continue;
            if ((this.clearings || []).some(([cx,cz,cr]) => Math.hypot(a-cx,b-cz) < cr+r*.6)) continue;
            list.push([a,b,r,mh]);
            break verge;
          }
        }
      }
    }
    if (w.dedman) {
      // Tree belts visible above the court wall and beside the gym.
      for (const tree of [[306,638,6.24,12.8],[313,635,6.45,13.6],[322,639,5.45,12.9],
          [327,632,4.87,10.5],[337,637,6.7,13.6],[345,633,5.8,11.9],[357,705,4.4,9.7],
          [361,714,5.5,11.2],[357,722,3.4,8.8],[338,716,3.36,8.2],[300,685,3.08,7.42],[310,696,2.6,6.1],
          [304,690,2.31,4.9],[299,680,2.42,5.34],[309,698,1.97,4.5],[336,721,2.2,5.4]]) {
        const [x,z] = tree;
        if (!w.onPavement(x,z,.96) && !w.solidAt(x,terrainHeight(x,z)+1,z) &&
            !list.some(([a,b])=>Math.hypot(a-x,b-z)<4)) list.push(tree);
      }
    }
    this.treeCrowns = []; // [x, crown centre y, z, radius, vertical radius] for holiday lights
    const trees = list.map(([x, z, r, mh]) => {
      const crownR = Math.max(1.8, r, mh * .28);
      // measured canopy top where lidar has it
      const h = Math.max(3.6, mh > 0 ? mh : Math.min(15, 3.4 + crownR * 1.3 + R() * 2)), y = terrainHeight(x, z);
      const v = 0.72 + R() * 0.5, warm = (R() - 0.5) * 0.16;
      this.treeCrowns.push([x, y + h * 0.6, z, crownR * 0.92, h * 0.38]);
      w.addCircleCollider(x, z, 0.062 * crownR + 0.12, y + h * 0.5);
      if (h >= 9.5) this.treeAnchors.push([x, y + h - 0.6, z]);
      return { x, y, z, r: crownR, h, yaw: R() * Math.PI * 2, color: new THREE.Color(v * (1 + warm), v, v * (1 - warm)) };
    });
    if (w.cox) trees.push(...w.cox.trees);
    this.treeList = trees;
    this.treeCount = list.length;
  }

  /** Full trees nearby, impostors baked from them beyond. */
  updateTreeLOD(cam, t = 0, fov = 54, frustum = null) { this.forest?.update(cam, t, fov, frustum); updatePlanting(cam, frustum); }

  lamps() {
    const w = this.world, R = rng(8);
    const spots = [];
    for (const r of w.data.roads) {
      if (r.t !== 'foot' || r.rec || r.cox) continue;
      const p = toPts(r.p);
      if (!p.some(([x, z]) => w.inCampus(x, z))) continue;
      let acc = R() * 34;
      for (let i = 1; i < p.length; i++) {
        const [ax, az] = p[i - 1], [bx, bz] = p[i];
        const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
        for (let s = 34 - acc; s < L; s += 34) {
          const x = ax + dx * s - dz * (r.w / 2 + 0.5), z = az + dz * s + dx * (r.w / 2 + 0.5);
          if (!w.solidAt(x, terrainHeight(x, z) + 1, z) && w.groundHeight(x, z) - terrainHeight(x, z) < 0.25 && !spots.some(([a, b]) => Math.hypot(a - x, b - z) < 9) && !this.treeList.some((t) => Math.abs(t.x - x) < 2 && Math.abs(t.z - z) < 2 && Math.hypot(t.x - x, t.z - z) < 0.55 + 0.07 * t.r)) spots.push([x, z, Math.atan2(dx, dz)]);
        }
        acc = (acc + L) % 34;
      }
    }
    if (w.dedman) {
      for(const [x,z] of [[311.15,708.7],[321.5,720.14]]) spots.push([x,z,Math.PI/4]);
    }
    if (w.cox) {
      for (let i=spots.length-1;i>=0;i--) {
        const [x,z]=spots[i];
        if (x>-3 && x<92 && Math.abs(z-351)<20) spots.splice(i,1);
      }
    }
    // Keep lamp posts out of the new stairs and their centre walks.
    for(let i=spots.length-1;i>=0;i--) {
      const [x,z] = spots[i];
      if (Math.hypot(x-149,z-281)<10 || (x>216 && x<233 && Math.abs(z-91)<7) ||
          (Math.abs(x-244)<5 && z>50 && z<68)) spots.splice(i,1);
    }
    this.lampSpots = spots;
    bakeLamps(spots.concat(w.cox?.lamps ?? []), terrainHeight);
    // SMU's standard campus lamp: verdigris-green post, banner arm, hexagonal frosted lantern with a finial
    const [poleGeo, headGeo] = F.lampGeometry();
    const ironMat = F.metal('#24382f', { rough: 0.5, metalness: 0.35 });
    const poleItems = [];
    this.lampMat = new THREE.MeshStandardMaterial({ color: '#f4f2ea', roughness: 0.55, emissive: '#ffcf78', emissiveIntensity: 0 }); // frosted panels
    const heads = new THREE.InstancedMesh(headGeo, this.lampMat, spots.length);
    // SMU crimson & royal blue banners on every 2nd campus lamp post
    const bannerSpots = spots.filter((_, i) => i % 2 === 0);
    const bannerGeo = F.bannerGeometry();
    const bannerMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: F.bannerArt(), roughness: 0.82, side: THREE.DoubleSide });
    bannerMat.onBeforeCompile = (sh) => { // instance colour carries which half of the artwork to use; both faces read left to right
      sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', 'vMapUv = vec2((uv.x + instanceColor.r) * .5, uv.y);').replace('#include <color_vertex>', 'vColor = vec3(1.);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'vec2 bu = vMapUv; if (!gl_FrontFacing) { float h = floor(bu.x * 2.); bu.x = (h + 1. - fract(bu.x * 2.)) * .5; } diffuseColor *= texture2D(map, bu);');
    };
    const banners = new THREE.InstancedMesh(bannerGeo, bannerMat, bannerSpots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), sc = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
    spots.forEach(([x, z, ang], i) => {
      const ly = terrainHeight(x, z);
      eu.set(0, ang, 0); q.setFromEuler(eu); pos.set(x, ly, z);
      m4.compose(pos, q, sc);
      poleItems.push({ m: m4.clone() }); heads.setMatrixAt(i, m4);
      w.addCircleCollider(x, z, 0.18, ly + 4.6);
    });
    const red = new THREE.Color(0, 0, 0), blue = new THREE.Color(1, 1, 1);
    bannerSpots.forEach(([x, z, ang], i) => {
      const ly = terrainHeight(x, z);
      eu.set(0, ang, 0); q.setFromEuler(eu); pos.set(x, ly, z);
      m4.compose(pos, q, sc);
      banners.setMatrixAt(i, m4);
      banners.setColorAt(i, i % 2 === 0 ? red : blue);
    });
    heads.computeBoundingSphere(); banners.computeBoundingSphere(); banners.castShadow = true;
    heads.userData.fixedBatch = banners.userData.fixedBatch = true;
    this.group.add(heads, banners);
    const lampFar = F.lampFar();
    this.sunFurniture.push({geometry:lampFar,items:poleItems});
    new NearInstances(this.group, poleGeo, ironMat, poleItems, { near: 38, far: lampFar, shadow: true, limit: 520 });
  }

  /** Classic SMU wood-slat & black-iron campus benches along Main Quad & Bishop Blvd walks. */
  benches() {
    const w = this.world, R = rng(42);
    const spots = [];
    for (const r of w.data.roads) {
      if (r.t !== 'foot' || r.s || r.rec || r.cox) continue;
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
          if (x > -24 && x < -6 && z > 42 && z < 64) continue;
          if (!w.solidAt(x, terrainHeight(x, z) + 0.6, z) && !w.onRoad(x, z) && !this.lampSpots.some(([a, b]) => Math.hypot(a - x, b - z) < 1.7) && !this.treeList.some((t) => Math.hypot(t.x - x, t.z - z) < 1.3 + 0.07 * t.r) && !spots.some((o) => Math.hypot(o[0] - x, o[1] - z) < 4)) spots.push([x, z, Math.atan2(dx, dz)]);
        }
        acc = (acc + L) % 38;
      }
    }
    if (!spots.length) return;
    this.benchSpots = spots; // [x, z, direction along the seat]; students sit on some of them
    const [woodGeo, ironGeo] = F.benchGeometry();
    const items = [], [woodFar, ironFar] = F.benchFar();
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), sc = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
    spots.forEach(([x, z, ang], i) => {
      const y = terrainHeight(x, z);
      eu.set(0, ang + Math.PI / 2, 0); q.setFromEuler(eu); pos.set(x, y, z);
      m4.compose(pos, q, sc);
      items.push({ m: m4.clone() });
      w.addCircleCollider(x, z, 0.6, y + 0.9);
    });
    this.sunFurniture.push({geometry:woodFar,items},{geometry:ironFar,items});
    new NearInstances(this.group, woodGeo, F.wood('#8a5836'), items, { near: 34, far: woodFar, shadow: true, limit: 240 });
    new NearInstances(this.group, ironGeo, F.metal('#1b1d20', { rough: 0.45, metalness: 0.5 }), items, { near: 34, far: ironFar, shadow: true, limit: 240 });
  }

  zones() {
    const w = this.world;
    w.addZone('Main Quad', [[-75, 70], [35, 70], [35, 272], [-75, 272]]);
    if (this.boulevardZone) w.addZone('The Boulevard', this.boulevardZone);
    if (w.cox) {
      w.addZone('David B. Miller Business Quadrangle', w.cox.zone);
      Object.assign(w.named[0], {arrival:[5,351,Math.PI/2],sub:'Edwin L. Cox School of Business · 2024'});
      w.addZone('Katy and Kyle Miller Courtyard',w.cox.garden);
      Object.assign(w.named[0], {arrival:[34,358.3,Math.PI/2],sub:'Between Maguire and Crow'});
      w.addZone('Justin B. Cox Family Commons',w.cox.commons.zone);
      Object.assign(w.named[0], {arrival:[89.8,351,Math.PI/2],sub:'Fincher · Bistro and Overlook'});
    }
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
  setSeason(season) { coldWear.value = season === 'winter' ? 1 : 0;
    this.season = season;
    this.forest?.setSeason(season);
  }

  update(t, night) {
    windTime.value = t;
    for (const f of this.anim) f(t);
    this.wb?.update(night);
    // The architectural wash comes on earlier than the street lights.
    coxLights.value=THREE.MathUtils.smoothstep(night,.001,.095)*.84+.16*night;
    nightUniforms.uLampK.value = Math.max(0, (night - 0.15) / 0.85);
    if (this.lampMat) {
      this.lampMat.color.set(night > 0.35 ? '#ffe4a8' : '#f3efe4');
      this.lampMat.emissiveIntensity = night * 2.2;
    }
    if (this.lanternGlass) this.lanternGlass.emissiveIntensity = night * 1.2;
    for (const g of this.nightGlows) g.mat.emissiveIntensity = night * g.max;
  }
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
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'))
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
    rect(0, 0, W, H, '#a79f8c');
    const nb = 3, bw = W / nb;
    for (let i = 0; i < nb; i++) {
      const cx = bw * (i + 0.5), dw = Math.min(3.0, bw * 0.74);
      glass(cx - dw / 2, 0, dw, 2.9, 3, 4, 4, '#f4f1ea'); // glazed double doors
      rect(cx - dw / 2 - 0.3, 2.95, dw + 0.6, 0.35, '#f1ebdd'); // door cornice
      const tw = dw * 0.29, top = H - 0.7;
      for (let k = -1; k <= 1; k++) glass(cx + k * tw * 1.18 - tw / 2, 4.0, tw, top - 4.0, 3, 6, 2, '#f4f1ea'); // tall triple window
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

/** Pose a clothed body and cast it in bronze. T: bone rotations as in people.js. */
function figure(material, T, extra) {
  const p = makePerson({ suit: 'student', shirt: '#4a4a4a', pants: '#1d1f24', skin: '#f3d2b8', hair: '#4a3020', hairStyle: 'buzz', hat: 'none' }), u = p.userData;
  u.body.scale.setScalar(1); for (const n in T) u[n].rotation.set(T[n][0], T[n][1] || 0, T[n][2] || 0);
  if (extra) extra(u);
  const m = new THREE.Mesh(freeze(p, (k) => k < 4.5), material); m.castShadow = m.receiveShadow = true; disposePerson(p);
  return m;
}

/** Smooth organic form: a sphere pushed in and out by a few broad waves, like a worn river stone or a bone. */
function pebble(sx, sy, sz, seed, amt = 0.28) {
  const g = new THREE.SphereGeometry(1, 56, 40), p = g.attributes.position, v = new THREE.Vector3(), R = rng(seed), w = Array.from({ length: 6 }, () => [new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize().multiplyScalar(1.2 + R() * 2), R() * 6.28, 0.5 + R() * 0.5]);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let d = 1; for (const [k, f, a] of w) d += (amt / 3) * a * Math.sin(v.dot(k) + f); p.setXYZ(i, v.x * d * sx, v.y * d * sy, v.z * d * sz); }
  g.computeVertexNormals(); return g;
}
/** Stand-ins in the spirit of each named work: figures, bones, stacked blocks, a carved shaft. */
function sculpture(name, bronze, seed) {
  const g = new THREE.Group(), add = (geo, x, y, z, m = bronze) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  g.position.y = 0.6;
  if (/Crouching/.test(name)) {
    const f = figure(bronze, { legL: [-1.95, 0, -0.18], legR: [-1.75, 0, 0.18], shinL: [2.35], shinR: [2.30], footL: [-0.40], footR: [-0.45], spine: [0.72], neck: [-0.25], head: [-0.35], armL: [-0.55, 0, 0.12], armR: [-0.95, 0, -0.10], foreL: [-0.75], foreR: [-1.25], hips: [0] }); g.add(f);
  } else if (/Reclining/.test(name)) {
    add(pebble(0.34, 0.62, 0.36, 11, 0.5), -0.95, 0.55, 0); add(pebble(0.52, 0.36, 0.34, 23, 0.55), 0.05, 0.36, 0.05); add(pebble(0.44, 0.46, 0.30, 31, 0.6), 0.95, 0.42, -0.05);
  } else if (/Mouse/.test(name)) { // painted steel discs and a pierced square head
    const blk = F.metal('#16171a', { rough: 0.4, metalness: 0.1 }), head = new THREE.Shape(); head.moveTo(-0.75, 0); head.lineTo(0.75, 0); head.lineTo(0.75, 1.3); head.lineTo(-0.75, 1.3); head.closePath();
    for (const x of [-0.32, 0.32]) { const h = new THREE.Path(); h.moveTo(x - 0.17, 0.62); h.lineTo(x + 0.17, 0.62); h.lineTo(x + 0.17, 0.98); h.lineTo(x - 0.17, 0.98); h.closePath(); head.holes.push(h); }
    const e = { depth: 0.05, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 }, a = add(new THREE.ExtrudeGeometry(head, e), 0, 0.05, 0, blk); a.rotation.x = -0.12;
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 48).rotateX(Math.PI / 2 - 0.12), s * 0.86, 1.72, -0.18, blk);
    add(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 28).rotateX(Math.PI / 2 - 0.4), 0.2, 0.05, 0.75, blk); add(F.rod([[0, 0.25, 0.03], [0.05, 0.10, 0.35], [0.2, 0.05, 0.72]], 0.02, 14, 8), 0, 0, 0, blk);
  } else if (/Raised Arms/.test(name)) { // stacked hewn blocks
    const st = surfaceMaterial('stone', { color: '#b9ab8d', scale: 0.8 }), B = (w, h, d, x, y, r = 0) => { const o = add(new THREE.BoxGeometry(w, h, d, 1, 1, 1), x, y, 0, st); o.rotation.y = r; };
    B(0.62, 0.42, 0.48, 0, 0.21, 0.1); B(0.24, 0.62, 0.28, -0.17, 0.72, -0.05); B(0.26, 0.60, 0.28, 0.16, 0.71, 0.08); B(0.58, 0.30, 0.36, 0, 1.17, 0.12); B(0.44, 0.36, 0.32, 0.02, 1.50, -0.1); B(0.72, 0.24, 0.32, 0, 1.80, 0.05); B(0.20, 0.52, 0.22, -0.32, 2.16, 0.1); B(0.20, 0.46, 0.22, 0.33, 2.14, -0.1); B(0.25, 0.32, 0.26, 0.0, 2.08, 0.2);
  } else if (/Flight/.test(name)) { // a tall carved shaft, twisting as it rises
    const c = new THREE.CylinderGeometry(0.30, 0.42, 2.7, 6, 40), p = c.attributes.position, st = surfaceMaterial('stone', { color: '#6d6a66', scale: 0.9 });
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 2.7 + 0.5, a = y * 1.25, x = p.getX(i) * (1 - 0.25 * Math.sin(y * 3.1)), z = p.getZ(i) * (0.62 + 0.2 * Math.sin(y * 4.2)); p.setXYZ(i, x * Math.cos(a) - z * Math.sin(a) + 0.18 * Math.sin(y * 2.6), p.getY(i), x * Math.sin(a) + z * Math.cos(a)); }
    c.computeVertexNormals(); add(c, 0, 1.35, 0, st);
  } else if (/Joie/.test(name)) {
    const k = add(new THREE.TorusKnotGeometry(0.46, 0.13, 180, 18, 2, 3), 0, 1.75, 0); k.scale.set(1, 1.25, 0.8); k.rotation.set(0.3, 0.5, 0.2); add(pebble(0.30, 0.62, 0.28, 5, 0.6), 0, 0.62, 0);
  } else { // unnamed and abstract pieces: a pierced ovoid on a stem
    const s = add(new THREE.TorusGeometry(0.52, 0.24, 28, 64), 0, 1.12, 0); s.scale.set(0.85, 1.2, 0.8 + (seed % 5) * 0.06); s.rotation.set(0.12, (seed % 7) * 0.4, 0.35); add(pebble(0.26, 0.34, 0.24, seed, 0.4), 0.02, 0.22, 0);
  }
  return g;
}

/** Running back mid-stride: ball tucked under the right arm, left arm fending off. ~1.8 m tall, facing +z. */
function runner(material) {
  const g = new THREE.Group(), pts = {}, J = {};
  const body = figure(material, { hips: [0.10], spine: [0.30], neck: [-0.18], head: [-0.12], armR: [0.42, 0, 0.30], foreR: [-1.95, 0, -0.35], handR: [-0.3, 0, -0.2], armL: [-1.35, 0, -0.28], foreL: [-0.28], handL: [0.75], legR: [-1.35, 0, 0.04], shinR: [1.55], footR: [0.25], legL: [0.52, 0, -0.03], shinL: [0.42], footL: [0.75] },
    (u) => { u.body.updateMatrixWorld(true); for (const n of ['head', 'handR', 'foreR', 'armL', 'armR', 'footL']) pts[n] = u[n].getWorldPosition(new THREE.Vector3()); J.q = u.head.getWorldQuaternion(new THREE.Quaternion()); J.f = u.footL.getWorldQuaternion(new THREE.Quaternion()); });
  g.add(body);
  // figure() stands the casting on y = 0, so follow its shift: the push-off toe is the lowest point
  const add = (geo) => { const o = new THREE.Mesh(geo, material); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  body.geometry.computeBoundingBox(); const top = body.geometry.boundingBox.max.y, P = body.geometry.attributes.position; let hx = 0, hz = 0, c = 0;
  for (let i = 0; i < P.count; i++) if (P.getY(i) > top - 0.16) { hx += P.getX(i); hz += P.getZ(i); c++; }
  hx /= c; hz /= c;
  const helmet = new THREE.Group(); helmet.position.set(hx, top - 0.105, hz + 0.005); helmet.quaternion.copy(J.q); g.add(helmet);
  const part = (geo) => { const o = new THREE.Mesh(geo, material); o.castShadow = true; helmet.add(o); };
  part(new THREE.SphereGeometry(1, 36, 24, Math.PI * 0.5 + 0.95, Math.PI * 2 - 1.9, 0, Math.PI * 0.66).scale(0.112, 0.128, 0.135)); part(new THREE.SphereGeometry(1, 36, 16, 0, Math.PI * 2, 0, Math.PI * 0.40).scale(0.113, 0.129, 0.136));
  for (const [y, r] of [[-0.055, 0.128], [-0.092, 0.122]]) part(F.rod([[-0.100, y + 0.02, 0.03], [-0.072, y, r - 0.018], [0, y, r + 0.018], [0.072, y, r - 0.018], [0.100, y + 0.02, 0.03]], 0.0065, 20, 8));
  part(F.rod([[0, 0.03, 0.137], [0, -0.03, 0.150], [0, -0.092, 0.140]], 0.0065, 10, 8));
  const dy = (top - 0.105) - (pts.head.y + 0.085), h = pts.handR.clone().lerp(pts.foreR, 0.45); // football in the crook of the arm
  const ball = new THREE.SphereGeometry(1, 28, 18), q = ball.attributes.position; for (let i = 0; i < q.count; i++) { const z = q.getZ(i), w = Math.pow(Math.max(0, 1 - z * z), 0.18); q.setXYZ(i, q.getX(i) * 0.086 * w, q.getY(i) * 0.086 * w, z * 0.150); } ball.computeVertexNormals();
  const b = add(ball); b.position.set(h.x - 0.055, h.y + dy + 0.03, h.z + 0.02); b.rotation.x = 0.35;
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


function circlePts(x, z, r) {
  const out = [];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; out.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); }
  return out;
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

function friezeLabelTexture(text, cut = false) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 160;
  const g = c.getContext('2d');
  if (!cut) { g.fillStyle = '#d8d0bf'; g.fillRect(0, 0, 2048, 160); }
  let px = 84; const set = () => { g.font = `500 ${px}px "Times New Roman", Georgia, serif`; g.letterSpacing = `${px * 0.14}px`; }; set();
  while (g.measureText(text).width > 1980 && px > 30) { px -= 4; set(); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (cut) { g.fillStyle = 'rgba(255,248,230,0.55)'; g.fillText(text, 1026, 86); }
  g.fillStyle = cut ? 'rgba(52,43,30,0.86)' : '#3d372e';
  g.fillText(text, 1024, 82);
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
