import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { terrainHeight, flattenTerrain } from './terrain.js';

/*
 * Washburne Soccer and Track Stadium (2022, on the Westcott Field footprint): the Morrison-Bell track, the soccer
 * pitch, and the west grandstand. The track geometry is fitted to the NAIP aerial photo (inner edge within ~0.3 m):
 * a north-south oval centred at (225.8, 642.7), inner radius 41.6 m, 105 m straights, 8 lanes, plus the straight
 * sprint lanes along the stand that run on past both curves.
 */
export const WB = {
  cx: 225.8, cz: 642.7, R: 41.6, H: 52.6, lanes: 8, lw: 0.95,
  sprintN: -100.6, sprintS: 92, // sprint straight extent along the axis (v), west side
  pitchW: 34.7, pitchL: 52.8, // half sizes of the 69 x 105.6 m pitch
  standFront: 175.5, standBack: 161.0, standZ0: 576, standZ1: 704,
  level: null,
};
WB.TW = WB.lanes * WB.lw;

function pointInPoly(x, z, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
/** Points around the oval at `r` from the centre of the curves; `keep(u, v)` filters them. */
function ovalPts(r, step = 1.5, keep = () => true) {
  const out = [], { H } = WB;
  const per = 4 * H + 2 * Math.PI * r, n = Math.ceil(per / step);
  for (let i = 0; i < n; i++) {
    let s = (i / n) * per, u, v;
    // east straight going south, south curve, west straight going north, north curve
    if (s < 2 * H) { u = r; v = -H + s; }
    else if ((s -= 2 * H) < Math.PI * r) { const a = s / r; u = r * Math.cos(a); v = H + r * Math.sin(a); }
    else if ((s -= Math.PI * r) < 2 * H) { u = -r; v = H - s; }
    else { s -= 2 * H; const a = Math.PI + s / r; u = r * Math.cos(a); v = -H + r * Math.sin(a); }
    if (keep(u, v)) out.push([u, v]);
  }
  return out;
}

/** Level the ground under the track and stand. Call before the aerial ground is built. */
export function flattenWashburne() {
  const { cx, cz } = WB;
  WB.level = terrainHeight(cx, cz - 70); // the north half is already at field level in the elevation survey
  const ring = ovalPts(54, 3, (u) => u > -30).map(([u, v]) => [cx + u, cz + v]);
  const pts = [...ring, [cx - 30, cz + 106], [152, cz + 100], [152, cz - 104], [cx - 30, cz - 107]];
  flattenTerrain(pts, WB.level, 14, (x, z) => pointInPoly(x, z, pts));
  return pts;
}

// ---------------------------------------------------------------- textures
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const signTex = () => canvasTex(2048, 128, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.font = '600 84px "Times New Roman", Georgia, serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#c9a35c'; g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowOffsetY = 3; g.shadowBlur = 4;
  g.fillText('WASHBURNE SOCCER AND TRACK STADIUM', w / 2, h / 2 + 4);
});
const bannerTex = () => canvasTex(1024, 192, (g, w, h) => {
  g.fillStyle = '#1b2a57'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#c8102e'; g.fillRect(0, h - 16, w, 16);
  g.font = 'italic 900 132px Inter, Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff';
  g.fillText('MUSTANGS', w / 2, h / 2);
});
const boardTex = () => canvasTex(1024, 512, (g, w, h) => {
  g.fillStyle = '#111317'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#c8102e'; g.fillRect(0, 0, w, 120);
  g.fillStyle = '#fff'; g.font = '800 76px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('WASHBURNE STADIUM', w / 2, 62);
  g.font = '800 64px Inter, Arial, sans-serif';
  g.fillText('SMU', 230, 200); g.fillText('GUEST', w - 230, 200);
  g.fillStyle = '#ffb020'; g.font = '700 150px "Courier New", monospace';
  g.fillText('2', 230, 345); g.fillText('0', w - 230, 345);
  g.fillStyle = '#ff3b30'; g.fillText('90:00', w / 2, 345);
  g.fillStyle = '#fff'; g.font = '600 40px Inter, Arial, sans-serif'; g.fillText('PONY UP', w / 2, 465);
});

// ---------------------------------------------------------------- the track & field surface (procedural shader)
function surfaceMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const U = {
    uC: { value: new THREE.Vector2(WB.cx, WB.cz) },
    uR: { value: WB.R }, uH: { value: WB.H }, uTW: { value: WB.TW }, uLW: { value: WB.lw },
    uSW: { value: WB.cx - WB.R - WB.standFront }, uSN: { value: WB.sprintN }, uSS: { value: WB.sprintS },
    uPW: { value: WB.pitchW }, uPL: { value: WB.pitchL },
    cRed: { value: new THREE.Color('#a9442f') }, cLine: { value: new THREE.Color('#f2f0ea') },
    cGrassA: { value: new THREE.Color('#4f8a2f') }, cGrassB: { value: new THREE.Color('#5f9c36') },
    cSand: { value: new THREE.Color('#cdb78f') },
    uLit: { value: 0 }, // floodlights on: the surface glows a little under them
  };
  m.userData.U = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vWXZ;
uniform float uLit;
uniform vec2 uC; uniform float uR, uH, uTW, uLW, uSW, uSN, uSS, uPW, uPL;
uniform vec3 cRed, cLine, cGrassA, cGrassB, cSand;
float wbHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wbNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wbHash(i), wbHash(i + vec2(1, 0)), f.x), mix(wbHash(i + vec2(0, 1)), wbHash(i + vec2(1, 1)), f.x), f.y); }
// anti-aliased painted line of width w centred where x = 0 (fades to its average when smaller than a pixel)
float wbLine(float x, float w) { float aa = max(fwidth(x), 1e-4); return clamp(w / aa, 0.0, 1.0) * (1.0 - smoothstep(w * 0.5, w * 0.5 + aa, abs(x))); }
float wbLanes(float s, float n, float w) { float k = clamp(floor(s / uLW + 0.5), 0.0, n); return wbLine(s - k * uLW, k < 0.5 ? 0.1 : w); }
vec3 wbColor() {
  vec2 p = vWXZ - uC; float u = p.x, v = p.y;
  float d = length(vec2(u, v - clamp(v, -uH, uH))) - uR;           // metres out from the inner kerb
  bool oval = d >= 0.0 && d <= uTW;
  bool sprint = u <= -uR && u >= -uR - uSW && v >= uSN && v <= uSS; // straight lanes along the stand
  bool apron = u > -19.8 && u < 19.2 && v > 69.3 && v < 90.3;        // field-event apron in the south curve
  bool infield = d < 0.0;
  if (!oval && !sprint && !infield) discard;
  float n = wbNoise(vWXZ * 7.0) * 0.55 + wbNoise(vWXZ * 1.3) * 0.45;
  if (oval || sprint || apron) {
    vec3 c = cRed * (0.88 + 0.2 * n);
    float L = 0.0;
    if (oval) L = max(L, wbLanes(d, uTW / uLW, 0.05));
    if (sprint) {
      L = max(L, wbLanes(-u - uR, floor(uSW / uLW), 0.05));
      L = max(L, wbLine(v - uH, 0.05) * step(-u - uR, uSW));                 // finish line
      L = max(L, wbLine(v - (uH - 100.0), 0.05) * step(-u - uR, uSW));       // 100 m start
      L = max(L, wbLine(v - (uH - 110.0), 0.05) * step(-u - uR, uSW));       // 110 m hurdles start
    }
    if (oval && !sprint) {
      // staggered starts on the east curve-exit and relay exchange ticks
      float k = floor(d / uLW);
      L = max(L, wbLine(v - (-uH + 2.0 + k * 1.9), 0.05) * step(0.0, u) * step(d, uTW));
    }
    if (apron && !oval) L = 0.0;
    return mix(c, cLine, L);
  }
  // infield: mown stripes across the pitch, sand pits by the south apron
  float stripe = step(0.5, fract((v + uPL) / (2.0 * uPL / 18.0)));
  vec3 g = mix(cGrassA, cGrassB, stripe) * (0.86 + 0.22 * n);
  vec2 pit = vec2(abs(u) - 28.5, v - 76.5);
  if (abs(pit.x) < 4.5 && abs(pit.y) < 1.6) g = cSand * (0.85 + 0.25 * n);
  float au = abs(u), av = abs(v), w = 0.12, L = 0.0;
  if (au <= uPW + 0.1 && av <= uPL + 0.1) {
    L = max(L, wbLine(au - uPW, w));
    L = max(L, wbLine(av - uPL, w));
    L = max(L, wbLine(v, w));
    L = max(L, wbLine(length(p) - 9.15, w));
    L = max(L, 1.0 - smoothstep(0.12, 0.16, length(p)));
    if (av >= uPL - 16.5) L = max(L, wbLine(au - 20.16, w));
    if (au <= 20.16) L = max(L, wbLine(av - (uPL - 16.5), w));
    if (av >= uPL - 5.5) L = max(L, wbLine(au - 9.16, w));
    if (au <= 9.16) L = max(L, wbLine(av - (uPL - 5.5), w));
    vec2 ps = vec2(u, av - (uPL - 11.0));
    L = max(L, 1.0 - smoothstep(0.12, 0.16, length(ps)));
    if (av < uPL - 16.5) L = max(L, wbLine(length(ps) - 9.15, w));
    vec2 cc = vec2(au - uPW, av - uPL);
    if (cc.x < 0.0 && cc.y < 0.0) L = max(L, wbLine(length(cc) - 1.0, w));
  }
  return mix(g, cLine, L);
}`).replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( wbColor(), opacity );')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uLit;');
  };
  return m;
}

// ---------------------------------------------------------------- build
const matCache = new Map();
const mat = (hex, rough = 0.8, metal = 0.03) => {
  const k = `${hex}|${rough}|${metal}`;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal }));
  return matCache.get(k);
};
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

export function buildWashburne(group, world) {
  const { cx, cz, R, TW } = WB;
  const y0 = WB.level ?? terrainHeight(cx, cz);
  const out = { lamps: null };
  const add = (geo, m, shadow = true) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = shadow; mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // --- track, infield and pitch markings
  const surf = new THREE.PlaneGeometry(112, 224, 1, 1).rotateX(-Math.PI / 2).translate(cx - 4, y0 + 0.1, cz - 4);
  const surfMat = surfaceMaterial();
  add(surf, surfMat, false);
  // raised aluminium inner kerb
  const kerb = ovalPts(R - 0.04, 1.2).map(([u, v]) => new THREE.Vector3(cx + u, y0 + 0.12, cz + v));
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(kerb, true), 520, 0.05, 6, true), mat('#d9dcdf', 0.35, 0.7), false);

  // --- goals (soccer) at both ends of the pitch
  const white = mat('#f4f4f2', 0.45, 0.2);
  const net = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
  for (const s of [-1, 1]) {
    const gz = cz + s * WB.pitchL, back = s * 2.0;
    const frame = [
      new THREE.CylinderGeometry(0.06, 0.06, 2.44, 8).translate(-3.66, 1.22, 0),
      new THREE.CylinderGeometry(0.06, 0.06, 2.44, 8).translate(3.66, 1.22, 0),
      new THREE.CylinderGeometry(0.06, 0.06, 7.44, 8).rotateZ(Math.PI / 2).translate(0, 2.44, 0),
      new THREE.CylinderGeometry(0.03, 0.03, 7.32, 6).rotateZ(Math.PI / 2).translate(0, 0.03, back),
    ];
    add(mergeGeometries(frame).translate(cx, y0 + 0.1, gz), white);
    const nets = [
      new THREE.PlaneGeometry(7.32, Math.hypot(2.44, 2)).rotateX(Math.atan2(2, 2.44) * -s).translate(0, 1.22, back / 2),
      new THREE.PlaneGeometry(2, 2.44).rotateY(Math.PI / 2).translate(-3.66, 1.22, back / 2),
      new THREE.PlaneGeometry(2, 2.44).rotateY(Math.PI / 2).translate(3.66, 1.22, back / 2),
    ];
    add(mergeGeometries(nets.map((g) => g.toNonIndexed())).translate(cx, y0 + 0.1, gz), net, false);
  }
  // high-jump landing mat on the south apron
  add(box(5, 0.75, 4, cx - 5, y0 + 0.47, cz + 81.5), mat('#1f5fb4', 0.85));

  // --- the west grandstand (brick podium, open aluminium bleachers, press box, end towers)
  const { standFront: xf, standBack: xb, standZ0: z0, standZ1: z1 } = WB;
  const L = z1 - z0, zc = (z0 + z1) / 2;
  const POD = 3.8, ROWS = 14, RISE = 0.42, RUN = 0.78, WALK = 1.2;
  const rowX = (k) => xf - WALK - k * RUN; // front edge of row k
  const brick = mat('#8f3f2c', 0.9), stone = mat('#e4d9bf', 0.85), concrete = mat('#dcdcd6', 0.85);
  // podium (locker rooms, storage) and the block behind the upper rows
  add(box(xf - xb, POD, L, (xf + xb) / 2, y0 + POD / 2, zc), brick);
  const topY = POD + ROWS * RISE;
  add(box(2.2, topY - POD + 0.4, L, xb + 1.1, y0 + POD + (topY - POD + 0.4) / 2, zc), brick);
  // back (street) face: brick piers, a cast-stone band and coping, dark service windows at the concourse level
  const backBits = [], glassBits = [];
  for (let z = z0 + 4; z < z1 - 2; z += 8) backBits.push(box(0.5, topY + 0.2, 1.1, xb - 0.25, y0 + (topY + 0.2) / 2, z));
  backBits.push(box(0.4, 0.5, L, xb - 0.2, y0 + POD + 0.1, zc), box(2.8, 0.35, L + 0.4, xb + 1.1, y0 + topY + 0.57, zc));
  for (let z = z0 + 8; z < z1 - 4; z += 8) glassBits.push(box(0.08, 1.6, 3.2, xb - 0.04, y0 + POD + 2.2, z));
  add(mergeGeometries(backBits), stone);
  add(mergeGeometries(glassBits), mat('#1d2430', 0.2, 0.4), false);
  // stepped concrete seating deck
  const prof = new THREE.Shape();
  prof.moveTo(xf, POD); prof.lineTo(rowX(0), POD);
  for (let k = 0; k < ROWS; k++) { prof.lineTo(rowX(k), POD + (k + 1) * RISE); prof.lineTo(rowX(k + 1), POD + (k + 1) * RISE); }
  prof.lineTo(xb + 2.2, POD + ROWS * RISE); prof.lineTo(xb + 2.2, POD); prof.lineTo(xf, POD);
  const deck = new THREE.ExtrudeGeometry(prof, { depth: L, bevelEnabled: false, steps: 1 });
  deck.translate(0, 0, z0); // shape is in (x, y); extrusion runs along +z
  deck.translate(0, y0, 0);
  add(deck, concrete);
  // brick end walls with cream coping following the rake
  for (const ze of [z0 - 0.35, z1 + 0.35]) {
    const w = new THREE.Shape();
    w.moveTo(xf, 0); w.lineTo(xf, POD + 1.1); w.lineTo(rowX(ROWS), topY + 1.1); w.lineTo(xb, topY + 1.1); w.lineTo(xb, 0); w.lineTo(xf, 0);
    add(new THREE.ExtrudeGeometry(w, { depth: 0.7, bevelEnabled: false }).translate(0, y0, ze - 0.35), brick);
    const cap = new THREE.Shape();
    cap.moveTo(xf + 0.1, POD + 1.1); cap.lineTo(rowX(ROWS), topY + 1.1); cap.lineTo(rowX(ROWS), topY + 1.35); cap.lineTo(xf + 0.1, POD + 1.35);
    add(new THREE.ExtrudeGeometry(cap, { depth: 0.9, bevelEnabled: false }).translate(0, y0, ze - 0.45), stone);
  }
  // aluminium bench rows: grey sides, red centre section, with aisles
  const aisles = [596, 618, 662, 684];
  const benchGeos = { grey: [], red: [] };
  for (let k = 0; k < ROWS; k++) {
    const x = rowX(k) - 0.42, y = y0 + POD + (k + 1) * RISE + 0.44;
    let a = z0 + 0.6;
    for (const ai of [...aisles, z1 - 0.6]) {
      const b = ai === z1 - 0.6 ? ai : ai - 0.7;
      if (b > a + 1) {
        const mid = (a + b) / 2, red = mid > 618 && mid < 662;
        benchGeos[red ? 'red' : 'grey'].push(box(0.36, 0.06, b - a, x, y, mid), box(0.05, 0.4, b - a, x - 0.2, y - 0.22, mid));
      }
      a = ai + 0.7;
    }
  }
  add(mergeGeometries(benchGeos.grey), mat('#c4c8cc', 0.38, 0.65));
  add(mergeGeometries(benchGeos.red), mat('#b3122e', 0.5, 0.25));
  // aisle and front handrails
  const railM = mat('#3a3d42', 0.5, 0.6), rails = [];
  for (const ai of aisles) {
    const ax = rowX(0), ay = POD + RISE + 1.0, bx = rowX(ROWS), by = topY + 1.0, len = Math.hypot(ax - bx, ay - by);
    rails.push(new THREE.CylinderGeometry(0.03, 0.03, len, 6).rotateZ(Math.PI / 2 - Math.atan2(by - ay, ax - bx)).translate((ax + bx) / 2, y0 + (ay + by) / 2, ai));
  }
  rails.push(new THREE.CylinderGeometry(0.035, 0.035, L, 6).rotateX(Math.PI / 2).translate(xf - 0.1, y0 + POD + 1.05, zc));
  for (let z = z0 + 1; z < z1; z += 2.5) rails.push(new THREE.CylinderGeometry(0.025, 0.025, 1.05, 5).translate(xf - 0.1, y0 + POD + 0.52, z));
  add(mergeGeometries(rails), railM, false);
  // podium front: white roll-up doors between brick piers, the MUSTANGS banner, bronze lettering
  const doors = [];
  for (let z = z0 + 3; z + 3.8 < z1 - 2; z += 5.2) {
    if (z + 4 > zc - 9 && z < zc + 9) continue; // banner bay
    doors.push(box(0.06, 2.7, 3.9, xf + 0.03, y0 + 1.45, z + 1.95));
  }
  add(mergeGeometries(doors), mat('#f1f1ee', 0.6));
  const ban = new THREE.Mesh(new THREE.PlaneGeometry(17, 3.0), new THREE.MeshStandardMaterial({ map: bannerTex(), roughness: 0.8 }));
  ban.rotation.y = Math.PI / 2; ban.position.set(xf + 0.05, y0 + 1.6, zc); group.add(ban);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(26, 1.6), new THREE.MeshStandardMaterial({ map: signTex(), transparent: true, roughness: 0.5, metalness: 0.5 }));
  sign.rotation.y = Math.PI / 2; sign.position.set(xf + 0.06, y0 + POD - 0.6, zc); group.add(sign);
  // press box: white box with a band of glass, flat roof on columns
  const pbX0 = xb + 0.4, pbX1 = rowX(ROWS) + 0.2, pbL = 30;
  add(box(pbX1 - pbX0, 3.2, pbL, (pbX0 + pbX1) / 2, y0 + topY + 0.4 + 1.6, zc), mat('#f2f2ef', 0.7));
  add(box(0.08, 1.4, pbL - 1.5, pbX1 + 0.04, y0 + topY + 0.4 + 2.0, zc), mat('#1d2430', 0.15, 0.5));
  add(box(pbX1 - pbX0 + 2.4, 0.35, pbL + 2, (pbX0 + pbX1) / 2 + 0.6, y0 + topY + 0.4 + 3.5, zc), mat('#f7f7f4', 0.6));
  // end towers: brick with cast-stone caps and an arched stone panel
  for (const [tz, dir] of [[z0 - 3.2, -1], [z1 + 3.2, 1]]) {
    const tx = xb + 3.2;
    add(box(6.4, 12.5, 6.4, tx, y0 + 6.25, tz), brick);
    add(box(6.8, 1.8, 6.8, tx, y0 + 13.4, tz), stone);
    add(box(6.6, 2.2, 6.6, tx, y0 + 1.1, tz), stone);
    add(box(0.12, 7, 2.6, tx + 3.24, y0 + 6.6, tz), stone);
    add(box(2.6, 7, 0.12, tx, y0 + 6.6, tz + dir * 3.24), stone);
    world.addPolyCollider([[tx - 3.2, tz - 3.2], [tx + 3.2, tz - 3.2], [tx + 3.2, tz + 3.2], [tx - 3.2, tz + 3.2]], y0 + 14.3);
  }
  // you can walk the concourse and climb the rows
  world.addPolyCollider([[xb, z0], [xf, z0], [xf, z1], [xb, z1]], y0 + POD);
  world.addHeightPatch(xb, xf, z0, z1, (x, z) => {
    if (z < z0 || z > z1 || x < xb || x > xf) return null;
    if (x > rowX(0)) return y0 + POD;
    const k = Math.min(ROWS, Math.floor((rowX(0) - x) / RUN) + 1);
    return y0 + POD + k * RISE;
  });

  // --- scoreboard behind the north end
  const sbX = cx + 30, sbZ = cz - 105;
  add(box(0.5, 4.5, 0.5, sbX - 3, y0 + 2.25, sbZ), mat('#2b2d31', 0.6, 0.5));
  add(box(0.5, 4.5, 0.5, sbX + 3, y0 + 2.25, sbZ), mat('#2b2d31', 0.6, 0.5));
  add(box(9.4, 4.6, 0.5, sbX, y0 + 6.6, sbZ), mat('#1a1c20', 0.6, 0.3));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.3), new THREE.MeshStandardMaterial({ map: boardTex(), emissive: '#ffffff', emissiveMap: boardTex(), emissiveIntensity: 0.35, roughness: 0.4 }));
  face.position.set(sbX, y0 + 6.6, sbZ + 0.26); group.add(face);
  out.board = face.material;
  world.addPolyCollider([[sbX - 4.7, sbZ - 0.4], [sbX + 4.7, sbZ - 0.4], [sbX + 4.7, sbZ + 0.4], [sbX - 4.7, sbZ + 0.4]], y0 + 9);

  // --- navy windscreen fence around the east and ends
  const fence = ovalPts(R + TW + 1.6, 3, (u) => u > -R + 6);
  const fGeo = [], pGeo = [];
  for (let i = 1; i < fence.length; i++) {
    const [ua, va] = fence[i - 1], [ub, vb] = fence[i], l = Math.hypot(ub - ua, vb - va);
    if (l > 4) continue;
    const g = new THREE.BoxGeometry(0.05, 1.8, l + 0.02).rotateY(Math.atan2(ub - ua, vb - va));
    fGeo.push(g.translate(cx + (ua + ub) / 2, y0 + 0.95, cz + (va + vb) / 2));
    pGeo.push(new THREE.CylinderGeometry(0.04, 0.04, 2, 5).translate(cx + ua, y0 + 1, cz + va));
  }
  add(mergeGeometries(fGeo), mat('#1b2a57', 0.9), false);
  add(mergeGeometries(pGeo), railM, false);

  // --- light towers (three each side), lamps glow after dark
  const lampGeos = [], poleGeos = [];
  const towers = [[cx + R + TW + 4.5, cz - 55], [cx + R + TW + 4.5, cz + 2], [cx + R + TW + 4.5, cz + 58], [xb - 3, cz - 50], [xb - 3, cz + 50]];
  for (const [x, z] of towers) {
    const H = 26, face = Math.atan2(cx - x, cz - z);
    poleGeos.push(new THREE.CylinderGeometry(0.28, 0.42, H, 10).translate(x, y0 + H / 2, z));
    const rack = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) rack.push(new THREE.BoxGeometry(0.55, 0.45, 0.25).translate((c - 1.5) * 0.7, r * 0.6, 0));
    rack.push(new THREE.BoxGeometry(3.0, 0.1, 0.1).translate(0, -0.35, -0.2), new THREE.BoxGeometry(3.0, 0.1, 0.1).translate(0, 1.55, -0.2));
    const rg = mergeGeometries(rack);
    rg.rotateX(0.35); rg.rotateY(face); rg.translate(x, y0 + H + 0.2, z);
    lampGeos.push(rg);
    world.addCircleCollider(x, z, 0.5, y0 + H);
  }
  add(mergeGeometries(poleGeos), mat('#8c9096', 0.5, 0.6));
  const lampMat = new THREE.MeshStandardMaterial({ color: '#d8d8d2', emissive: '#fff4dc', emissiveIntensity: 0, roughness: 0.4, metalness: 0.3 });
  add(mergeGeometries(lampGeos), lampMat, false);
  out.lamps = lampMat;
  out.update = (night) => {
    lampMat.emissiveIntensity = night > 0.3 ? 4 * night : 0;
    surfMat.userData.U.uLit.value = night > 0.3 ? 0.55 * night : 0;
    out.board.emissiveIntensity = 0.35 + night * 0.9;
  };
  return out;
}

/** Tree clearings (cx, cz, r) so aerial-detected trees don't sprout on the field or in the stand. */
export function washburneClearings() {
  const c = [];
  // the oval out to the windscreen: circles of the outer radius along the straights
  for (let z = WB.cz - WB.H; z <= WB.cz + WB.H + 0.1; z += WB.H / 4) c.push([WB.cx, z, WB.R + WB.TW + 2]);
  for (let z = WB.cz - 100; z <= WB.cz + 92; z += 12) c.push([186, z, 10]);
  for (let z = WB.standZ0 - 6; z <= WB.standZ1 + 6; z += 8) c.push([168, z, 9.5]);
  return c;
}
