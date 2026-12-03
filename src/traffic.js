import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { terrainHeight } from './terrain.js';
import DATA from './data/traffic.json';

/*
 * Simulated street traffic.
 *
 * The road graph (tools/build_traffic.py) comes from OpenStreetMap: lanes, one-ways, speed limits, signalised
 * junctions and stop signs. How many cars use each street comes from TxDOT's Annual Average Daily Traffic (AADT)
 * counts, scaled by a typical urban hour-of-day profile at the in-game Dallas time.
 *
 * Only a bubble of streets around the camera is populated. Cars follow the Intelligent Driver Model (IDM) for
 * car-following, obey signals, stop signs and right-of-way, and brake for the player.
 */

// Share of a day's traffic in each hour (typical urban weekday, FHWA-style profile); normalised below.
const HOURLY = [0.9, 0.6, 0.45, 0.4, 0.5, 1.1, 3.0, 6.4, 7.2, 5.6, 5.0, 5.4, 5.8, 5.7, 5.8, 6.4, 7.2, 7.8, 6.4, 4.8, 3.8, 3.2, 2.4, 1.6];
const HSUM = HOURLY.reduce((a, b) => a + b, 0);
export function hourShare(h) {
  h = ((h % 24) + 24) % 24;
  const i = Math.floor(h), f = h - i;
  return (HOURLY[i] * (1 - f) + HOURLY[(i + 1) % 24] * f) / HSUM;
}

// US new-car colour mix, roughly
const PAINT = [['#f1f1ee', 23], ['#141518', 20], ['#5b5f64', 16], ['#b3b7bb', 13], ['#1d3a74', 8], ['#9a1320', 8],
  ['#2e4636', 2], ['#7b6a52', 3], ['#cfc8b6', 3], ['#3b6fa8', 2], ['#8c8f93', 2]].map(([c, w]) => [new THREE.Color(c), w]);
const PAINT_W = PAINT.reduce((a, p) => a + p[1], 0);

const TYPES = [
  { share: 0.35, L: 4.75, W: 1.84, body: [0.3, 0.98], cab: [0.98, 1.44], cabLen: 2.6, cabZ: -0.2, rakeF: 0.66, rakeR: 0.52, wheelR: 0.33, wb: 2.82 },
  { share: 0.34, L: 4.85, W: 1.95, body: [0.4, 1.12], cab: [1.12, 1.8], cabLen: 3.15, cabZ: -0.38, rakeF: 0.5, rakeR: 0.14, wheelR: 0.38, wb: 2.9 },
  { share: 0.17, L: 5.8, W: 2.02, body: [0.5, 1.24], cab: [1.24, 1.95], cabLen: 1.9, cabZ: 0.55, rakeF: 0.38, rakeR: 0.04, wheelR: 0.41, wb: 3.6, bed: true },
  { share: 0.14, L: 4.15, W: 1.78, body: [0.3, 0.95], cab: [0.95, 1.48], cabLen: 2.35, cabZ: -0.42, rakeF: 0.64, rakeR: 0.22, wheelR: 0.31, wb: 2.6 },
];

// IDM parameters
const A_MAX = 1.7, B_COMF = 2.8, HEADWAY = 1.3, S0 = 2.2;
// Signal timing (s): main street green, side street green, yellow, all-red
const G_MAIN = 26, G_SIDE = 17, YEL = 3.5, ALL_RED = 2;
const CYCLE = G_MAIN + G_SIDE + 2 * (YEL + ALL_RED);
const MODES = { real: 1, light: 0.45, heavy: 1.9, off: 0 };

const rnd = Math.random;
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clean = (g) => {
  g = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  return g;
};
const box = (w, h, d, x, y, z, r = 0) => {
  const g = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return clean(g);
};

/** Car geometry in a local frame: +z = front, y = 0 at the tyres' contact patch. */
function buildCarGeometry(T) {
  const { L, W } = T, [b0, b1] = T.body, [c0, c1] = T.cab;
  const paint = [], glass = [], dark = [], head = [], tail = [];
  paint.push(box(W, b1 - b0, L, 0, (b0 + b1) / 2, 0, 0.13));
  // greenhouse: a box whose top is pulled in for the windscreen rake and tumblehome
  const cw = W - 0.14, ch = c1 - c0;
  const cab = new THREE.BoxGeometry(cw, ch, T.cabLen).toNonIndexed();
  const P = cab.attributes.position;
  for (let i = 0; i < P.count; i++) {
    if (P.getY(i) <= 0) continue;
    P.setX(i, P.getX(i) * 0.86);
    P.setZ(i, P.getZ(i) > 0 ? P.getZ(i) - T.rakeF : P.getZ(i) + T.rakeR);
  }
  cab.computeVertexNormals();
  cab.translate(0, c0 + ch / 2, T.cabZ);
  glass.push(clean(cab));
  const roofLen = T.cabLen - T.rakeF - T.rakeR;
  paint.push(box(cw * 0.86 + 0.03, 0.07, roofLen + 0.03, 0, c1 - 0.025, T.cabZ + (T.rakeR - T.rakeF) / 2));
  // pillars between the side windows
  paint.push(box(cw * 0.93, ch * 0.92, 0.1, 0, c0 + ch * 0.46, T.cabZ + (T.rakeR - T.rakeF) / 2 + 0.05));
  if (T.bed) {
    const zb0 = -L / 2 + 0.14, zb1 = T.cabZ - T.cabLen / 2 - 0.06;
    dark.push(box(W - 0.26, 0.02, zb1 - zb0, 0, b1 + 0.005, (zb0 + zb1) / 2));
  }
  // tyres, bumpers, grille, mirrors
  const zf = T.wb / 2 + (T.L > 5 ? 0.35 : 0.08), zr = -T.wb / 2 + (T.L > 5 ? 0.35 : 0.08);
  for (const x of [-1, 1]) for (const z of [zf, zr]) {
    const g = new THREE.CylinderGeometry(T.wheelR, T.wheelR, 0.26, 14);
    g.rotateZ(Math.PI / 2);
    g.translate(x * (W / 2 - 0.12), T.wheelR, z);
    dark.push(clean(g));
  }
  dark.push(box(W * 0.98, 0.2, 0.14, 0, b0 + 0.12, L / 2 - 0.02));
  dark.push(box(W * 0.98, 0.2, 0.14, 0, b0 + 0.12, -L / 2 + 0.02));
  dark.push(box(W * 0.46, 0.2, 0.04, 0, b1 - 0.24, L / 2 + 0.005));
  for (const x of [-1, 1]) dark.push(box(0.2, 0.12, 0.1, x * (cw / 2 + 0.08), c0 + 0.08, T.cabZ + T.cabLen / 2 - 0.2));
  for (const x of [-1, 1]) {
    head.push(box(0.4, 0.12, 0.06, x * (W / 2 - 0.32), b1 - 0.15, L / 2 + 0.015));
    tail.push(box(0.36, 0.15, 0.06, x * (W / 2 - 0.26), b1 - 0.15, -L / 2 - 0.015));
  }
  return { paint: mergeGeometries(paint), glass: mergeGeometries(glass), dark: mergeGeometries(dark), head: mergeGeometries(head), tail: mergeGeometries(tail) };
}

function stopTexture() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#b3121c'; g.fillRect(0, 0, S, S);
  g.strokeStyle = '#f4f4f4'; g.lineWidth = 5;
  g.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = Math.PI / 8 + (k * Math.PI) / 4;
    g.lineTo(S / 2 + Math.cos(a) * 58, S / 2 + Math.sin(a) * 58);
  }
  g.closePath(); g.stroke();
  g.fillStyle = '#f4f4f4'; g.font = 'bold 38px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('STOP', S / 2, S / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Traffic {
  constructor(scene, world, { coarse = false } = {}) {
    this.scene = scene;
    this.world = world;
    this.coarse = coarse;
    this.mode = 'real';
    this.cap = coarse ? 110 : 260;
    this.R = coarse ? 300 : 420; // populated radius around the camera
    this.time = 0;
    this.cars = [];
    this.buckets = new Map();
    this.focus = new THREE.Vector3(1e9, 0, 1e9);
    this.bubble = [];
    this.target = 0;
    this.refreshT = 0;
    this.source = DATA.source;
    this.stations = DATA.stations;
    this.buildGraph();
    this.buildMeshes();
    this.buildFurniture();
  }

  // ---------------------------------------------------------------- graph
  buildGraph() {
    const V = (this.V = DATA.v.map(([x, z, sig]) => ({ x, z, sig, out: [], deg: 0, r: 2, rank: 0, claim: 0, busy: 0 })));
    this.E = DATA.e.map((d) => {
      const n = d.p.length / 2, px = new Float32Array(n), pz = new Float32Array(n), cum = new Float32Array(n);
      for (let i = 0; i < n; i++) { px[i] = d.p[i * 2]; pz[i] = d.p[i * 2 + 1]; if (i) cum[i] = cum[i - 1] + Math.hypot(px[i] - px[i - 1], pz[i] - pz[i - 1]); }
      // right-hand normals of the forward direction, mitred at the bends so lane offsets stay continuous
      const nx = new Float32Array(n), nz = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let tx = 0, tz = 0;
        for (const j of [i - 1, i]) {
          if (j < 0 || j + 1 >= n) continue;
          const dx = px[j + 1] - px[j], dz = pz[j + 1] - pz[j], l = Math.hypot(dx, dz) || 1;
          tx += dx / l; tz += dz / l;
        }
        const l = Math.hypot(tx, tz) || 1;
        nx[i] = -tz / l; nz[i] = tx / l;
      }
      const [lf, lb] = d.l, two = lf > 0 && lb > 0, tot = Math.max(1, lf + lb);
      const lw = Math.min(3.6, Math.max(2.6, d.w / tot));
      return {
        a: d.a, b: d.b, px, pz, cum, nx, nz, L: cum[n - 1], n, k: d.k, r: d.r, v: d.v, w: d.w, lanes: [lf, lb], two, lw,
        d: d.d, name: d.n || '', stop: [!!d.sb, !!d.sa], sd: [0, 0], sig: [-1, -1], phase: [0, 0],
      };
    });
    for (let i = 0; i < this.E.length; i++) {
      const e = this.E[i];
      for (const vi of [e.a, e.b]) { V[vi].deg++; V[vi].r = Math.max(V[vi].r, e.w / 2); V[vi].rank = Math.max(V[vi].rank, e.r); }
      if (e.lanes[0] > 0) V[e.a].out.push({ e: i, dir: 1 });
      if (e.lanes[1] > 0) V[e.b].out.push({ e: i, dir: -1 });
    }
    // stop lines, and which signal phase each approach runs on
    const clusters = new Map();
    for (let i = 0; i < this.E.length; i++) {
      const e = this.E[i];
      for (const di of [0, 1]) {
        if (!e.lanes[di]) continue;
        const end = V[di === 0 ? e.b : e.a], start = V[di === 0 ? e.a : e.b];
        const junction = end.deg >= 3 || end.sig >= 0 || e.stop[di];
        if (junction) e.sd[di] = Math.min(e.L * 0.45, end.r + 1.4);
        if (end.sig >= 0 && start.sig !== end.sig) {
          e.sig[di] = end.sig;
          const h = this.heading(e, di === 0 ? 1 : -1, e.L);
          let c = clusters.get(end.sig);
          if (!c) clusters.set(end.sig, (c = { approaches: [], offset: rnd() * CYCLE }));
          c.approaches.push({ e, di, h, d: e.d });
        }
      }
    }
    for (const c of clusters.values()) {
      const main = c.approaches.reduce((m, a) => (a.d > m.d ? a : m), c.approaches[0]);
      for (const a of c.approaches) a.e.phase[a.di] = Math.abs(Math.cos(a.h - main.h)) > 0.7 ? 0 : 1;
    }
    this.clusters = clusters;
  }

  endVertex(e, dir) { return this.V[dir > 0 ? e.b : e.a]; }

  /** World position on edge e travelling `dir`, s metres from the start of travel, `off` metres right of the centreline. */
  posAt(e, dir, s, off, out) {
    let u = dir > 0 ? s : e.L - s;
    u = Math.max(0, Math.min(e.L, u));
    const c = e.cum;
    let lo = 0, hi = e.n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= u) lo = m; else hi = m; }
    const seg = c[hi] - c[lo] || 1, f = (u - c[lo]) / seg;
    let nx = e.nx[lo] + (e.nx[hi] - e.nx[lo]) * f, nz = e.nz[lo] + (e.nz[hi] - e.nz[lo]) * f;
    const nl = Math.hypot(nx, nz) || 1;
    const o = (off * dir) / nl;
    out.x = e.px[lo] + (e.px[hi] - e.px[lo]) * f + nx * o;
    out.z = e.pz[lo] + (e.pz[hi] - e.pz[lo]) * f + nz * o;
    return out;
  }
  /** Travel heading (atan2(dx, dz)) at s. */
  heading(e, dir, s) {
    let u = dir > 0 ? s : e.L - s;
    u = Math.max(0, Math.min(e.L, u));
    let i = 0;
    while (i < e.n - 2 && e.cum[i + 1] < u) i++;
    const dx = (e.px[i + 1] - e.px[i]) * dir, dz = (e.pz[i + 1] - e.pz[i]) * dir;
    return Math.atan2(dx, dz);
  }
  laneOffset(e, dir, lane) {
    const n = e.lanes[dir > 0 ? 0 : 1];
    return e.two ? (lane + 0.5) * e.lw : (lane - (n - 1) / 2) * e.lw;
  }

  lightState(cluster, phase) {
    const c = this.clusters.get(cluster);
    const t = (this.time + c.offset) % CYCLE;
    const g = phase === 0 ? G_MAIN : G_SIDE, t0 = phase === 0 ? 0 : G_MAIN + YEL + ALL_RED;
    const lt = t - t0;
    if (lt >= 0 && lt < g) return 'G';
    if (lt >= g && lt < g + YEL) return 'Y';
    return 'R';
  }

  /** Pick where to go at the end of (e, dir), weighted by how much traffic each exit carries and how straight it is. */
  pickNext(ei, dir) {
    const e = this.E[ei], end = this.endVertex(e, dir);
    const hIn = this.heading(e, dir, e.L);
    let total = 0;
    const opts = [];
    for (const o of end.out) {
      if (o.e === ei) continue; // no U-turns at junctions
      const ne = this.E[o.e];
      const cos = Math.cos(this.heading(ne, o.dir, 0) - hIn);
      const turn = cos > 0.8 ? 4 : cos > -0.35 ? 1 : 0.06;
      const w = Math.pow(ne.d + 50, 0.75) * turn;
      opts.push([o, w, cos]); total += w;
    }
    if (!opts.length) return null;
    let r = rnd() * total;
    for (const [o, w, cos] of opts) {
      if ((r -= w) <= 0 || o === opts[opts.length - 1][0]) {
        const ne = this.E[o.e];
        return { e: o.e, dir: o.dir, lane: Math.floor(rnd() * ne.lanes[o.dir > 0 ? 0 : 1]), cos };
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- meshes
  buildMeshes() {
    const paintMat = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.45, roughness: 0.32 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#141c26', metalness: 0.3, roughness: 0.06 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1a1a1b', roughness: 0.85 });
    const lampMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.types = TYPES.map((T) => {
      const g = buildCarGeometry(T);
      const mk = (geo, mat, color, shadow) => {
        const m = new THREE.InstancedMesh(geo, mat, this.cap);
        m.count = 0;
        m.frustumCulled = false;
        m.castShadow = shadow;
        m.receiveShadow = shadow && mat === paintMat;
        if (color) m.setColorAt(0, new THREE.Color(1, 1, 1));
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.scene.add(m);
        return m;
      };
      return {
        T,
        paint: mk(g.paint, paintMat, true, true),
        glass: mk(g.glass, glassMat, false, true),
        dark: mk(g.dark, darkMat, false, true),
        head: mk(g.head, lampMat, true, false),
        tail: mk(g.tail, lampMat, true, false),
      };
    });
    this.dummy = new THREE.Object3D();
    this.dummy.rotation.order = 'YXZ';
  }

  /** Traffic signals on mast arms at every signalised approach, stop signs at stop-controlled ones. */
  buildFurniture() {
    const sigs = [], stops = [], tmp = { x: 0, z: 0 };
    for (const e of this.E) for (const di of [0, 1]) {
      if (!e.lanes[di]) continue;
      const dir = di === 0 ? 1 : -1, s = e.L - e.sd[di];
      // the curb on the right of this carriageway, measured from the centreline
      const n = e.lanes[di], curb = e.two ? e.lanes[di] * e.lw + 0.4 : (n * e.lw) / 2 + 0.4;
      if (e.sig[di] >= 0) {
        const p = this.posAt(e, dir, s, Math.max(curb, e.w / 2) + 0.9, { x: 0, z: 0 });
        const mid = this.laneOffset(e, dir, Math.floor((n - 1) / 2));
        const arm = Math.max(2.5, Math.min(10, Math.max(curb, e.w / 2) + 0.9 - mid));
        sigs.push({ x: p.x, z: p.z, h: this.heading(e, dir, s), arm, e, di });
      } else if (e.stop[di]) {
        this.posAt(e, dir, s + 0.6, Math.max(curb, e.w / 2) + 0.5, tmp);
        stops.push({ x: tmp.x, z: tmp.z, h: this.heading(e, dir, s) });
      }
    }
    const d = this.dummy, M = new THREE.Matrix4();
    // --- signals
    const poleMat = new THREE.MeshStandardMaterial({ color: '#5c6166', metalness: 0.6, roughness: 0.5 });
    const headMat = new THREE.MeshStandardMaterial({ color: '#2a2b24', roughness: 0.7 });
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.15, 6.3, 10).translate(0, 3.15, 0), poleMat, Math.max(1, sigs.length));
    const armG = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.13, 0.13), poleMat, Math.max(1, sigs.length));
    const head = new THREE.InstancedMesh(mergeGeometries([box(0.4, 1.12, 0.3, 0, 0, 0), box(0.62, 1.3, 0.03, 0, 0, 0.16)]), headMat, Math.max(1, sigs.length));
    const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }), Math.max(1, sigs.length * 3));
    sigs.forEach((sg, i) => {
      const fy = sg.h, lx = Math.cos(fy), lz = -Math.sin(fy); // local +x (to the left of travel)
      const groundY = terrainHeight(sg.x, sg.z);
      d.position.set(sg.x, groundY, sg.z); d.rotation.set(0, fy, 0); d.scale.set(1, 1, 1); d.updateMatrix();
      pole.setMatrixAt(i, d.matrix);
      d.position.set(sg.x + lx * sg.arm / 2, groundY + 6.0, sg.z + lz * sg.arm / 2); d.scale.set(sg.arm, 1, 1); d.updateMatrix();
      armG.setMatrixAt(i, d.matrix);
      const hx = sg.x + lx * (sg.arm - 0.3), hz = sg.z + lz * (sg.arm - 0.3);
      d.position.set(hx, groundY + 5.25, hz); d.scale.set(1, 1, 1); d.updateMatrix();
      head.setMatrixAt(i, d.matrix);
      for (let k = 0; k < 3; k++) {
        // lamps face the oncoming cars: local -z
        d.position.set(hx - Math.sin(fy) * 0.17, groundY + 5.25 + 0.34 - k * 0.34, hz - Math.cos(fy) * 0.17);
        d.updateMatrix();
        lamps.setMatrixAt(i * 3 + k, d.matrix);
        lamps.setColorAt(i * 3 + k, new THREE.Color(0.05, 0.05, 0.05));
      }
      this.world.addCircleCollider(sg.x, sg.z, 0.25, terrainHeight(sg.x, sg.z) + 6.3);
    });
    pole.count = armG.count = head.count = sigs.length;
    lamps.count = sigs.length * 3;
    for (const m of [pole, armG, head]) { m.castShadow = true; this.scene.add(m); }
    this.scene.add(lamps);
    this.sigLamps = lamps;
    this.sigList = sigs;
    // --- stop signs
    if (stops.length) {
      const sPole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 2.3, 6).translate(0, 1.15, 0), poleMat, stops.length);
      // thetaStart turns the octagon flat-topped without turning the cap's texture; the quarter turn stands the lettering upright
      const plate = new THREE.CylinderGeometry(0.38, 0.38, 0.025, 8, 1, false, Math.PI / 8);
      plate.rotateY(-Math.PI / 2);
      plate.rotateX(-Math.PI / 2);
      const sign = new THREE.InstancedMesh(plate, new THREE.MeshStandardMaterial({ map: stopTexture(), roughness: 0.6 }), stops.length);
      stops.forEach((st, i) => {
        const gy = terrainHeight(st.x, st.z);
        d.position.set(st.x, gy, st.z); d.rotation.set(0, st.h, 0); d.scale.set(1, 1, 1); d.updateMatrix();
        sPole.setMatrixAt(i, d.matrix);
        d.position.set(st.x - Math.sin(st.h) * 0.04, gy + 2.05, st.z - Math.cos(st.h) * 0.04); d.updateMatrix();
        sign.setMatrixAt(i, d.matrix);
        this.world.addCircleCollider(st.x, st.z, 0.12, terrainHeight(st.x, st.z) + 2.4);
      });
      sPole.castShadow = sign.castShadow = true;
      this.scene.add(sPole, sign);
    }
    this.lampColors = { R: new THREE.Color(4, 0.15, 0.08), Y: new THREE.Color(4, 2.4, 0.1), G: new THREE.Color(0.2, 3.6, 1.2), off: new THREE.Color(0.06, 0.06, 0.05) };
    void M;
  }

  setMode(mode) {
    this.mode = MODES[mode] !== undefined ? mode : 'real';
    if (this.mode === 'off') this.clear();
    this.refreshT = 0;
  }
  setQuality(q) { this.capNow = q === 'low' ? Math.round(this.cap * 0.55) : this.cap; }
  clear() {
    this.cars.length = 0;
    for (const t of this.types) for (const k of ['paint', 'glass', 'dark', 'head', 'tail']) t[k].count = 0;
  }

  // ---------------------------------------------------------------- population
  /** Which carriageways are near the camera, and how many cars they should hold right now. */
  refreshBubble(hours) {
    const fx = this.focus.x, fz = this.focus.z, R = this.R, R2 = R * R;
    const share = hourShare(hours), mult = MODES[this.mode];
    this.bubble.length = 0;
    let total = 0;
    for (let i = 0; i < this.E.length; i++) {
      const e = this.E[i];
      let inLen = 0;
      for (let j = 1; j < e.n; j++) {
        const mx = (e.px[j] + e.px[j - 1]) / 2 - fx, mz = (e.pz[j] + e.pz[j - 1]) / 2 - fz;
        if (mx * mx + mz * mz < R2) inLen += e.cum[j] - e.cum[j - 1];
      }
      if (inLen < 1) continue;
      for (const di of [0, 1]) {
        if (!e.lanes[di]) continue;
        // vehicles on this stretch = flow (veh/s) x length / speed; queues at lights add a little more
        const w = ((e.d * share) / 3600) * (inLen / (e.v * 0.85)) * mult;
        this.bubble.push({ i, dir: di === 0 ? 1 : -1, w });
        total += w;
      }
    }
    this.bubbleW = total;
    this.target = Math.min(this.capNow ?? this.cap, Math.round(total));
  }

  laneClear(ei, dir, lane, s, gap) {
    const list = this.buckets.get(this.key(ei, dir, lane));
    if (!list) return true;
    for (const c of list) if (Math.abs(c.s - s) < gap) return false;
    return true;
  }
  key(ei, dir, lane) { return (ei * 2 + (dir > 0 ? 0 : 1)) * 8 + lane; }

  trySpawn(initial, camera) {
    if (!this.bubble.length || this.bubbleW <= 0) return false;
    let r = rnd() * this.bubbleW, pick = this.bubble[this.bubble.length - 1];
    for (const b of this.bubble) if ((r -= b.w) <= 0) { pick = b; break; }
    const e = this.E[pick.i], dir = pick.dir, di = dir > 0 ? 0 : 1;
    const lane = Math.floor(rnd() * e.lanes[di]);
    const s = rnd() * e.L;
    const p = this.posAt(e, dir, s, this.laneOffset(e, dir, lane), { x: 0, z: 0 });
    const dx = p.x - this.focus.x, dz = p.z - this.focus.z, dist = Math.hypot(dx, dz);
    if (dist > this.R) return false;
    if (!initial && dist < 160 && camera) {
      // don't pop cars into view: only behind the camera or far away
      const f = camera.getWorldDirection(this._v || (this._v = new THREE.Vector3()));
      if ((f.x * dx + f.z * dz) / (dist || 1) > -0.2) return false;
      if (dist < 25) return false;
    }
    if (!this.laneClear(pick.i, dir, lane, s, 16)) return false;
    let ti = 0, tr = rnd();
    for (; ti < TYPES.length - 1; ti++) if ((tr -= TYPES[ti].share) <= 0) break;
    let pr = rnd() * PAINT_W, paint = PAINT[0][0];
    for (const [c, w] of PAINT) if ((pr -= w) <= 0) { paint = c; break; }
    const T = TYPES[ti];
    const car = {
      ti, len: T.L, wid: T.W, paint, e: pick.i, dir, lane, s, v: e.v * (0.55 + rnd() * 0.3), acc: 0,
      f: 0.88 + rnd() * 0.24, next: null, stopped: false, waitT: 0, committed: false, honkT: 0, blockT: 0,
      x: p.x, z: p.z, yaw: this.heading(e, dir, s), bx: 0, bz: 0, bs: 0, bl: 1,
    };
    car.next = this.pickNext(car.e, dir);
    this.cars.push(car);
    const k = this.key(car.e, dir, lane);
    if (!this.buckets.has(k)) this.buckets.set(k, []);
    this.buckets.get(k).push(car);
    return true;
  }

  // ---------------------------------------------------------------- simulation
  update(dt, focus, hours, night, player, camera) {
    if (this.mode === 'off') return;
    dt = Math.min(dt, 0.1);
    this.time += dt;
    const jumped = Math.hypot(focus.x - this.focus.x, focus.z - this.focus.z) > 250;
    this.focus.copy(focus);
    if (jumped) { this.clear(); this.buckets.clear(); this.refreshT = 0; }
    this.refreshT -= dt;
    if (this.refreshT <= 0) { this.refreshT = 1; this.refreshBubble(hours); }

    // population: fill instantly after a jump / at start, then trickle in out of sight
    if (jumped) { for (let n = 0; n < this.target * 6 && this.cars.length < this.target; n++) this.trySpawn(true, camera); }
    else for (let n = 0; n < 6 && this.cars.length < this.target; n++) this.trySpawn(false, camera);
    // despawn: out of range, or surplus cars that are out of view
    const fwd = camera ? camera.getWorldDirection(this._v || (this._v = new THREE.Vector3())) : null;
    let surplus = this.cars.length - Math.ceil(this.target * 1.1);
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i], dx = c.x - focus.x, dz = c.z - focus.z, d = Math.hypot(dx, dz);
      const hidden = d > 160 || (fwd && (fwd.x * dx + fwd.z * dz) / (d || 1) < -0.3);
      if (d > this.R + 50 || (surplus > 0 && hidden && d > 60)) { this.cars.splice(i, 1); surplus--; }
    }

    // lanes, sorted front to back
    for (const l of this.buckets.values()) l.length = 0;
    for (const c of this.cars) {
      const k = this.key(c.e, c.dir, c.lane);
      let l = this.buckets.get(k);
      if (!l) this.buckets.set(k, (l = []));
      l.push(c);
    }
    for (const l of this.buckets.values()) if (l.length > 1) l.sort((a, b) => a.s - b.s);

    // the player, as something to brake for / be pushed by
    let pp = null;
    if (player && !player.flying) pp = player.pos;

    const removals = [];
    for (const c of this.cars) {
      const e = this.E[c.e], di = c.dir > 0 ? 0 : 1, end = this.endVertex(e, c.dir);
      let v0 = Math.max(1, e.v * c.f);
      // slow for the turn at the end of the street
      const toEnd = e.L - c.s;
      if (c.next && c.next.cos < 0.8) {
        const vt = c.next.cos > -0.35 ? 6.5 : 4;
        v0 = Math.min(v0, Math.sqrt(vt * vt + 2 * 1.8 * Math.max(0, toEnd - e.sd[di] - 2)));
      }
      let inter = 0; // IDM interaction term (<= 0)
      const brakeFor = (gap, vLead) => {
        const dv = c.v - vLead;
        const sStar = S0 + Math.max(0, c.v * HEADWAY + (c.v * dv) / (2 * Math.sqrt(A_MAX * B_COMF)));
        inter = Math.min(inter, -A_MAX * (sStar / Math.max(gap, 0.2)) ** 2);
      };
      // leader in this lane, else the first car in the lane we're turning into
      const lane = this.buckets.get(this.key(c.e, c.dir, c.lane));
      const idx = lane.indexOf(c);
      if (idx < lane.length - 1) { const l = lane[idx + 1]; brakeFor(l.s - c.s - (l.len + c.len) / 2, l.v); }
      else if (c.next) {
        const nl = this.buckets.get(this.key(c.next.e, c.next.dir, c.next.lane));
        if (nl && nl.length) { const l = nl[0]; brakeFor(toEnd + l.s - (l.len + c.len) / 2, l.v); }
      }
      // signals, stop signs, yielding
      const line = toEnd - e.sd[di] - c.len / 2; // front bumper to stop line
      if (e.sd[di] > 0 && !c.committed && line > -0.5 && line < 80) {
        let stop = false;
        if (e.sig[di] >= 0) {
          const st = this.lightState(e.sig[di], e.phase[di]);
          if (st === 'R' || (st === 'Y' && line > (c.v * c.v) / (2 * 3.2) + 1)) stop = true;
          else if (line < 3) c.committed = true;
        } else if (e.stop[di]) {
          if (!c.stopped) {
            stop = true;
            if (c.v < 0.4 && line < 3) { c.stopped = true; c.waitT = 0; }
          } else {
            c.waitT += dt;
            if (c.waitT < 0.9 || ((end.busy > this.time || end.claim > this.time) && c.waitT < 12)) stop = true;
            else { c.committed = true; end.busy = this.time + 2.4; }
          }
        } else if (end.deg >= 3 && e.r < end.rank) {
          if ((end.claim > this.time || end.busy > this.time) && c.waitT < 12) {
            if (line < 14) stop = true;
            if (c.v < 0.5) c.waitT += dt;
          } else if (line < 4) { c.committed = true; end.busy = this.time + 2; }
        } else if (end.deg >= 3 && line < c.v * 3.5) {
          end.claim = Math.max(end.claim, this.time + line / Math.max(c.v, 1) + 1.6);
        }
        if (stop) brakeFor(line + S0 - 0.4, 0);
      }
      // the player standing or riding in the lane ahead
      c.blockT = Math.max(0, c.blockT - dt);
      if (pp) {
        const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), px = pp.x - c.x, pz = pp.z - c.z;
        const f = px * sy + pz * cy, lat = px * cy - pz * sy;
        if (f > 0 && f < 35 && Math.abs(lat) < c.wid / 2 + 0.9 && Math.abs(pp.y - (c.y ?? pp.y)) < 3) {
          brakeFor(f - c.len / 2 - 0.6, 0);
          if (c.v < 0.5 && f < 14) c.blockT += dt * 2;
        }
      }
      if (c.blockT > 2 && c.honkT <= 0) { this.honk(c, pp); c.honkT = 5 + rnd() * 4; }
      c.honkT -= dt;

      c.acc = Math.max(-9, A_MAX * (1 - (c.v / v0) ** 4) + inter);
      c.v = Math.max(0, c.v + c.acc * dt);
      c.s += c.v * dt;

      // on to the next street
      if (c.s >= e.L) {
        let n = c.next;
        if (!n) {
          // dead end: vanish if nobody's looking, otherwise turn around
          const dx = c.x - focus.x, dz = c.z - focus.z, d = Math.hypot(dx, dz);
          if (d > 120 || !e.lanes[1 - di]) { removals.push(c); continue; }
          n = { e: c.e, dir: -c.dir, lane: 0, cos: -1 };
        }
        end.busy = Math.max(end.busy, this.time + 1.2);
        const ne = this.E[n.e];
        c.s = Math.min(c.s - e.L, ne.L - 0.01);
        c.e = n.e; c.dir = n.dir; c.lane = n.lane;
        // blend the drawn position from the old lane to the new one over a few metres so turns are curves
        const p = this.posAt(ne, c.dir, c.s, this.laneOffset(ne, c.dir, c.lane), { x: 0, z: 0 });
        c.bx = c.x - p.x; c.bz = c.z - p.z; c.bs = c.s;
        c.bl = Math.max(5, Math.min(16, Math.hypot(c.bx, c.bz) * 3.2 + (n.cos < 0.8 ? 4 : 0)));
        c.next = this.pickNext(c.e, c.dir);
        c.stopped = false; c.committed = false; c.waitT = 0;
      }
    }
    if (removals.length) this.cars = this.cars.filter((c) => !removals.includes(c));

    this.render(dt, night, player);
  }

  honk(c, pp) {
    if (!pp) return;
    const d = Math.hypot(pp.x - c.x, pp.z - c.z);
    if (d > 40) return;
    try {
      const ctx = (this.actx ||= new (window.AudioContext || window.webkitAudioContext)());
      if (ctx.state !== 'running') return;
      const t = ctx.currentTime, g = ctx.createGain(), vol = 0.12 * Math.max(0.15, 1 - d / 40);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.02);
      g.gain.setValueAtTime(vol, t + 0.32);
      g.gain.linearRampToValueAtTime(0, t + 0.4);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
      lp.connect(g); g.connect(ctx.destination);
      for (const f of [392, 494]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * (0.96 + rnd() * 0.08);
        o.connect(lp); o.start(t); o.stop(t + 0.42);
      }
    } catch { /* audio unavailable */ }
  }

  // ---------------------------------------------------------------- drawing
  render(dt, night, player) {
    const d = this.dummy, tmp = { x: 0, z: 0 }, col = new THREE.Color();
    const counts = this.types.map(() => 0);
    const headOn = night > 0.25;
    for (const c of this.cars) {
      const e = this.E[c.e];
      this.posAt(e, c.dir, c.s, this.laneOffset(e, c.dir, c.lane), tmp);
      const k = 1 - smooth((c.s - c.bs) / c.bl);
      const x = tmp.x + c.bx * k, z = tmp.z + c.bz * k;
      const mx = x - c.x, mz = z - c.z;
      if (mx * mx + mz * mz > 1e-6) {
        const want = Math.atan2(mx, mz);
        c.yaw += wrap(want - c.yaw) * Math.min(1, dt * 14);
      }
      c.x = x; c.z = z;
      const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), hl = c.len * 0.4;
      const yf = terrainHeight(x + sy * hl, z + cy * hl), yb = terrainHeight(x - sy * hl, z - cy * hl);
      c.y = (yf + yb) / 2 + 0.04;
      const ti = c.ti, t = this.types[ti], i = counts[ti]++;
      d.position.set(x, c.y, z);
      d.rotation.set(-Math.atan2(yf - yb, hl * 2), c.yaw, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      for (const m of [t.paint, t.glass, t.dark, t.head, t.tail]) m.setMatrixAt(i, d.matrix);
      t.paint.setColorAt(i, c.paint);
      const s = headOn ? 3.2 : 0.75;
      t.head.setColorAt(i, col.setRGB(s, s * 0.95, s * 0.82));
      const brake = c.acc < -0.8 || (c.v < 0.3 && c.stopped);
      const tl = brake ? 4 : headOn ? 1.5 : 0.35;
      t.tail.setColorAt(i, col.setRGB(tl, tl * 0.04, tl * 0.03));
    }
    this.types.forEach((t, ti) => {
      for (const m of [t.paint, t.glass, t.dark, t.head, t.tail]) {
        m.count = counts[ti];
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    });
    // signal heads
    const L = this.sigLamps;
    this.sigList.forEach((sg, i) => {
      const st = this.lightState(sg.e.sig[sg.di], sg.e.phase[sg.di]);
      L.setColorAt(i * 3, st === 'R' ? this.lampColors.R : this.lampColors.off);
      L.setColorAt(i * 3 + 1, st === 'Y' ? this.lampColors.Y : this.lampColors.off);
      L.setColorAt(i * 3 + 2, st === 'G' ? this.lampColors.G : this.lampColors.off);
    });
    if (L.instanceColor) L.instanceColor.needsUpdate = true;
    this.pushPlayer(player);
  }

  /** Keep the player out of car bodies. */
  pushPlayer(player) {
    if (!player || player.flying) return;
    const p = player.pos;
    for (const c of this.cars) {
      const dx = p.x - c.x, dz = p.z - c.z;
      if (dx * dx + dz * dz > 16) continue;
      const top = c.y + TYPES[c.ti].cab[1];
      if (p.y > top - 0.3 || p.y < c.y - 1) continue;
      const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw);
      const f = dx * sy + dz * cy, lat = dx * cy - dz * sy;
      const hx = c.wid / 2 + 0.35, hz = c.len / 2 + 0.35;
      if (Math.abs(f) >= hz || Math.abs(lat) >= hx) continue;
      // push out along the shallowest side
      const pf = hz - Math.abs(f), pl = hx - Math.abs(lat);
      if (pf < pl) { const o = Math.sign(f) * pf; p.x += sy * o; p.z += cy * o; }
      else { const o = Math.sign(lat) * pl; p.x += cy * o; p.z -= sy * o; }
    }
  }

  /** Cars for the minimap. */
  dots() { return this.cars; }
}
