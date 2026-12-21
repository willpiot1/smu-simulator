import * as THREE from 'three';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import packUrl from './assets/people/horses.bin?url';
import { NOISE } from './pbr.js';

// Horses: sculpted offline from blended tapered muscles, bound to a 20-bone skeleton. The same bodies give the
// live pony and, posed and frozen, the campus bronzes. Bone rotations about x: negative swings a leg forward.
const PARENT = { neck: 'body', neck2: 'neck', head: 'neck2', tail: 'body', tail2: 'tail' };
for (const s of ['_L', '_R']) Object.assign(PARENT, { ['fore' + s]: 'body', ['fknee' + s]: 'fore' + s, ['ffet' + s]: 'fknee' + s, ['hind' + s]: 'body', ['stif' + s]: 'hind' + s, ['hock' + s]: 'stif' + s, ['hfet' + s]: 'hock' + s });
let breeds = null;

export async function loadHorses() {
  if (breeds) return;
  const raw = gunzipSync(new Uint8Array(await (await fetch(packUrl)).arrayBuffer())), buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  const hl = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), base = (4 + hl + 3) & ~3;
  breeds = {};
  for (const h of head) {
    let o = base + h.o; const take = (C, n) => { const a = new C(buf, o, n); o += (a.byteLength + 3) & ~3; return a; };
    const P = Float32Array.from(take(Int16Array, h.v * 3), (x) => x / 14000), N = take(Int8Array, h.v * 3), part = take(Uint8Array, h.v), si = take(Uint8Array, h.v * 4), sw = take(Uint8Array, h.v * 4);
    const A = { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(N, 3, true), aPart: new THREE.BufferAttribute(Float32Array.from(part), 1), skinIndex: new THREE.BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4, true) };
    const lods = h.i.map((n) => { const g = new THREE.BufferGeometry(); for (const k in A) g.setAttribute(k, A[k]); g.setIndex(new THREE.BufferAttribute(take(Uint16Array, n), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.2); return g; });
    breeds[h.n] = { lods, bones: h.bones, J: h.J };
  }
}

let coat = null;
/** Black coat with a summer sheen, combed mane and tail, and Peruna's red and blue blanket and halter. */
function coatMaterial(B) {
  if (coat) return coat;
  coat = new THREE.MeshPhysicalMaterial({ roughness: 0.5, metalness: 0, sheen: 0.35, sheenRoughness: 0.45, sheenColor: '#6a5a50' });
  const h = B.J.head, a = [h[1] - 0.02, h[2] + 0.02];
  coat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute float aPart; varying vec3 vR; varying float vPt; varying vec3 vRn;
float cloth(vec3 p) { return smoothstep(-.36, -.35, p.z) * smoothstep(.19, .18, p.z) * smoothstep(.66, .67, p.y); }`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = position; vPt = aPart; vRn = normal; transformed += normal * .012 * cloth(position) * step(aPart, .5);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vR, vRn; varying float vPt; float hR = .5;\n${NOISE}`)
      .replace('#include <map_fragment>', `{ vec3 p = vR, c; float n = fbm2(p.zy * 6. + p.x * 3.);
        c = vec3(.0125, .0105, .0095) * (.75 + .6 * n); hR = .42 + .12 * n;
        if (vPt > .5 && vPt < 1.5) { float s = vnoise(vec2(p.z * 90. + p.x * 60., p.y * 7.)); c = vec3(.009, .008, .008) * (.4 + 1.5 * s); hR = .40 + .2 * s; }
        else if (vPt > 1.5 && vPt < 2.5) { c = vec3(.045, .038, .032) * (.7 + .6 * vnoise(vec2(p.y * 160., p.x * 9.))); hR = .55; }
        else if (vPt > 2.5) { c = vec3(.006, .004, .003); hR = .06; }
        else {
          float in1 = step(-.355, p.z) * step(p.z, .185) * step(.665, p.y); float ed = min(min(p.z + .355, .185 - p.z), p.y - .665);
          if (in1 > .5) { float w = .93 + .07 * sin(p.z * 1400.) * sin(p.y * 1400.) * clamp(1. - length(fwidth(p)) * 300., 0., 1.); c = (ed < .045 ? vec3(.030, .070, .30) : ed < .056 ? vec3(.62, .60, .55) : vec3(.42, .012, .030)) * w * (.85 + .3 * n); hR = .92; }
          vec2 q = p.yz - vec2(${a[0].toFixed(4)}, ${a[1].toFixed(4)}), ax = normalize(vec2(-.33, .33)); float t = dot(q, ax), s = dot(q, vec2(ax.y, -ax.x));
          if (p.z > .92 * ${h[2].toFixed(4)} && vPt < .5) { float st = max(step(abs(t - .255), .012), max(step(abs(t - .045), .012), step(abs(s + .015), .010) * step(.045, t) * step(t, .255))); if (st > .5) { c = vec3(.34, .012, .025); hR = .5; } }
        }
        diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = hR;');
  };
  return coat;
}

/** A living horse, hooves at the origin, facing +z. */
export function makeHorse(kind = 'pony', material) {
  const B = breeds[kind], g = new THREE.Group(), bone = {}, inv = [];
  const bones = B.bones.map((n) => { const b = new THREE.Bone(), j = B.J[n]; bone[n] = b; inv.push(new THREE.Matrix4().makeTranslation(-j[0], -j[1], -j[2])); return b; });
  for (const n of B.bones) { const p = PARENT[n], a = B.J[n], q = p ? B.J[p] : [0, 0, 0]; bone[n].position.set(a[0] - q[0], a[1] - q[1], a[2] - q[2]); (p ? bone[p] : g).add(bone[n]); }
  const mesh = new THREE.SkinnedMesh(B.lods[0], material || coatMaterial(B)); mesh.castShadow = mesh.receiveShadow = true;
  mesh.boundingSphere = B.lods[0].boundingSphere; g.add(mesh); mesh.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4());
  const wp = new THREE.Vector3();
  mesh.onBeforeRender = (_, __, cam) => { if (cam.isPerspectiveCamera) { const d = wp.setFromMatrixPosition(mesh.matrixWorld).distanceTo(cam.position); mesh.geometry = B.lods[d < 14 ? 0 : d < 45 ? 1 : 2]; } };
  g.userData = { bone, mesh, J: B.J, phase: 0, idle: Math.random() * 20 };
  return g;
}

/** pose: { pitch, neck, neck2, head, turn, tail, tail2, fl:[shoulder,knee,fetlock], fr, hl:[hip,stifle,hock,fetlock], hr } */
export function poseHorse(h, p) {
  const b = h.userData.bone, set = (names, s, v = []) => names.forEach((n, i) => { b[n + s].rotation.x = v[i] || 0; });
  b.body.rotation.x = p.pitch || 0; b.neck.rotation.set(p.neck || 0, p.turn || 0, 0); b.neck2.rotation.set(p.neck2 || 0, p.turn || 0, 0); b.head.rotation.set(p.head || 0, (p.turn || 0) * 0.6, 0);
  b.tail.rotation.set(p.tail || 0, 0, p.sway || 0); b.tail2.rotation.set(p.tail2 || 0, 0, p.sway || 0);
  const F = ['fore', 'fknee', 'ffet'], H = ['hind', 'stif', 'hock', 'hfet'];
  set(F, '_L', p.fl); set(F, '_R', p.fr); set(H, '_L', p.hl); set(H, '_R', p.hr);
}

export function animatePony(h, speed, dt) {
  const u = h.userData, amt = THREE.MathUtils.smoothstep(speed, 0.1, 1.1), run = THREE.MathUtils.smoothstep(speed, 2, 6);
  u.phase += dt * speed / (0.24 + 0.25 * run) * 0.62 + 1e-6; u.idle += dt;
  const A = (0.34 + 0.24 * run) * amt, i = u.idle, S = Math.sin, C = Math.cos;
  // walk is four-beat, trot pairs the diagonals
  const at = (walk, trot) => u.phase + (walk + (trot - walk) * run) * Math.PI * 2;
  const fore = (q) => { const l = Math.max(0, -C(q)) * amt; return [A * S(q) - 0.10 * l, l * (0.75 + 0.6 * run), l * 0.6 - 0.12 * amt * Math.max(0, C(q))]; };
  const hind = (q) => { const l = Math.max(0, -C(q)) * amt; return [A * 0.9 * S(q) - 0.25 * l, l * (0.60 + 0.45 * run), -l * (0.65 + 0.45 * run), l * 0.7]; };
  const graze = (1 - amt) * THREE.MathUtils.smoothstep(S(i * 0.21), -0.1, 0.35);
  poseHorse(h, {
    fl: fore(at(0.25, 0)), fr: fore(at(0.75, 0.5)), hl: hind(at(0, 0.5)), hr: hind(at(0.5, 0)),
    neck: 0.95 * graze + 0.10 * run + 0.05 * S(u.phase * 2) * amt, neck2: 0.62 * graze + 0.04 * S(u.phase * 2 + 0.6) * amt, head: 0.05 * S(i * 0.9) - 0.30 * graze - 0.12 * run,
    turn: (1 - amt) * (1 - graze) * 0.28 * S(i * 0.33), tail: 0.14 + 0.35 * run, tail2: 0.12 * S(i * 1.7) + 0.2 * run, sway: (0.10 + 0.05 * amt) * S(i * 1.9),
  });
  const lift = Math.abs(S(u.phase)) * 0.045 * run; u.bone.body.position.y = u.J.body[1] + lift - 0.012 * amt;
}

/** Freeze a posed skinned figure into plain geometry, standing on y = 0. keep(part) filters pieces out. */
export function freeze(root, keep) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), out = [];
  root.traverse((m) => {
    if (!m.isSkinnedMesh) return; m.skeleton.update();
    const g = m.geometry, P = g.attributes.position, pt = g.attributes.aPart, M = inv.clone().multiply(m.matrixWorld), v = new THREE.Vector3(), used = new Map(), pos = [], idx = [], I = g.index.array;
    for (let i = 0; i < I.length; i += 3) {
      if (keep && !keep(pt.getX(I[i]))) continue;
      for (let k = 0; k < 3; k++) { const j = I[i + k]; if (!used.has(j)) { v.fromBufferAttribute(P, j); m.applyBoneTransform(j, v); v.applyMatrix4(M); used.set(j, pos.length / 3); pos.push(v.x, v.y, v.z); } idx.push(used.get(j)); }
    }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx); o.computeVertexNormals(); out.push(o);
  });
  const g = out[0]; g.computeBoundingBox(); g.translate(0, -g.boundingBox.min.y, 0); g.computeBoundingSphere(); return g;
}

/** Bronze casting of a posed horse. */
export function bronzeHorse(material, pose, scale = 1) {
  const h = makeHorse('mustang', material); poseHorse(h, pose);
  const m = new THREE.Mesh(freeze(h).scale(scale, scale, scale), material); m.castShadow = m.receiveShadow = true;
  h.userData.mesh.skeleton.dispose(); return m;
}
