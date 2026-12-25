import { fillInstances } from './visibility.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE, scan } from './pbr.js';
import { rng } from './world.js';

// Clipped hedges, boxwood balls and bedding flowers. Hedge faces carry a leaf surface baked from scanned twigs;
// loose sprigs of the same plant break every edge up close.

const V3 = THREE.Vector3, all = [];

/** Instances drawn in full only near the camera, and as a cheap stand-in (or not at all) beyond. */
/** Instances shown in full near the camera and as a cheaper shape further out. */
export class NearInstances {
  constructor(group, geo, mat, items, { near = 45, far = null, shadow = false, limit = 260, farMat = mat } = {}) {
    this.items = items; this.r = near; this.limit = limit; this.last = new V3(1e9, 0, 0);
    const mk = (g, mt) => { const m = new THREE.InstancedMesh(g, mt, items.length); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 3).fill(1), 3); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = shadow; group.add(m); return m; };
    this.a = mk(geo, mat); this.b = far ? mk(far, farMat) : null; all.push(this);
  }
  update(cam, frustum) {
    const moved = this.last.distanceToSquared(cam) >= 4;
    if (!moved && !frustum && !this.clipped) return;
    if (moved) {
      this.last.copy(cam);
      this.close = []; this.distant = [];
      for (const t of this.items) {
        const e = t.m.elements, dx = e[12] - cam.x, dz = e[14] - cam.z;
        const d = dx * dx + dz * dz;
        if (d < this.r * this.r) this.close.push(t);
        else if (this.b && d < this.limit * this.limit) this.distant.push(t);
      }
    }
    this.clipped = !!frustum;
    fillInstances(this.a, this.close, frustum);
    this.a.visible = this.a.count > 0;
    if (this.b) {
      fillInstances(this.b, this.distant, frustum);
      this.b.visible = this.b.count > 0;
    }
  }
}
export function updatePlanting(cam, frustum) { for (const p of all) p.update(cam, frustum); }

let hm = null;
/** Leafy clipped surface, laid on by world position so neighbouring sections run together. */
export function hedgeMaterial() {
  if (hm) return hm;
  hm = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0 });
  hm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tD: { value: scan('hedgeD') }, tN: { value: scan('hedgeN') } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vHP, vHN; varying float vHy; ${NOISE}`)
      .replace('#include <begin_vertex>', `vec3 transformed = position;
        #ifdef USE_INSTANCING
          mat4 hM = modelMatrix * instanceMatrix;
        #else
          mat4 hM = modelMatrix;
        #endif
        vHP = (hM * vec4(position, 1.)).xyz; vHN = normalize(mat3(hM) * normal); vHy = position.y;
        { float b = (vnoise(vHP.xz * 1.7 + vHP.y * 1.3) - .5) * .13 + (vnoise(vHP.xz * 5.1 + vHP.y * 4.) - .5) * .06; transformed += normal * b * smoothstep(0., .25, position.y); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vHP, vHN; varying float vHy; uniform sampler2D tD, tN; vec3 hN; float hAO; ${NOISE}`)
      .replace('#include <map_fragment>', `{ vec3 w = pow(abs(vHN), vec3(5.)); w /= w.x + w.y + w.z; const float S = 1.55; vec2 a = vHP.zy * S, b = vHP.xz * S, c = vHP.xy * S;
        vec3 t = texture2D(tD, a).rgb * w.x + texture2D(tD, b).rgb * w.y + texture2D(tD, c).rgb * w.z;
        vec3 na = texture2D(tN, a).rgb, nb = texture2D(tN, b).rgb, nc = texture2D(tN, c).rgb; hAO = na.b * w.x + nb.b * w.y + nc.b * w.z;
        na = na * 2. - 1.; nb = nb * 2. - 1.; nc = nc * 2. - 1.; hN = vec3(0., na.y, na.x) * w.x + vec3(nb.x, 0., -nb.y) * w.y + vec3(nc.x, nc.y, 0.) * w.z;
        float l = dot(t, vec3(.3, .6, .1)); t = mix(vec3(l), t, .85) * vec3(.42, .66, .30);
        diffuseColor.rgb *= t * 1.25 * (.80 + .4 * vnoise(vHP.xz * .9 + vHP.y)) * (.42 + .58 * smoothstep(0., .38, vHy)); }`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(hN, 0.)).xyz * .75);')
      .replace('#include <aomap_fragment>', 'float hO = .35 + .65 * hAO; reflectedLight.indirectDiffuse *= hO; reflectedLight.indirectSpecular *= hO * .5; reflectedLight.directSpecular *= hAO;');
  };
  return hm;
}
let sm = null;
function sprigMaterial() {
  if (sm) return sm;
  sm = new THREE.MeshStandardMaterial({ map: scan('sprigD'), color: new THREE.Color(0.40, 0.62, 0.28), alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.6 });
  sm.userData.noAO = true;
  sm.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;')).replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= .30 + .75 * fract(vMapUv.y * 2.);'); };
  return sm;
}
/** Leafy tips standing out of a surface. pts: [position, outward normal] */
function sprigs(pts, size, R) {
  const P = [], N = [], U = [], I = [], up = new V3(), s = new V3(), f = new V3();
  for (const [p, n] of pts) {
    const z = size * (0.7 + R() * 0.6), c = Math.floor(R() * 4), u = (c % 2) * 0.5, v = (c >> 1) * 0.5, b = P.length / 3;
    up.copy(n).add(new V3(R() - 0.5, 0.15 + R() * 0.5, R() - 0.5).multiplyScalar(0.9)).normalize(); f.set(R() - 0.5, R() - 0.5, R() - 0.5); s.crossVectors(up, f).normalize();
    for (const [a, h] of [[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 1]]) { const q = p.clone().addScaledVector(s, a * z).addScaledVector(up, (h - 0.55) * z); P.push(q.x, q.y, q.z); N.push(n.x, n.y, n.z); U.push(u + (a + 0.5) * 0.5, v + h * 0.5); }
    I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
/** Loose flowering heads and leaf sprays around a mixed border. Reuse
 * one sprig cloud across the clumps and vary colour with the undergrowth. */
export function leafyBorder(group, transforms, colors) {
  const R=rng(914), points=[];
  for (let i=0;i<112;i++) {
    const y=R()*1.32-.32, t=i*2.39996323;
    const r=Math.sqrt(1-y*y);
    const n=new V3(Math.sin(t)*r,y,Math.cos(t)*r);
    points.push([n.clone().multiplyScalar(.94+R()*.13),n]);
  }
  const items=transforms.map((m,i)=>({m,c:colors[i]}));
  new NearInstances(group,sprigs(points,.52,R),sprigMaterial(),items,{near:100,shadow:false});
}

/** Rounded clipped block, w deep (x) by h tall by l long (z), standing on y = 0. */
function hedgeBlock(w, h, l, open = true) {
  const nz = Math.max(3, Math.round(l / 0.22)), g = new THREE.BoxGeometry(w, h, l, 5, 5, nz), P = g.attributes.position, r = 0.13;
  for (let i = 0; i < P.count; i++) { // soften the clipped arrises
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const ex = Math.max(0, Math.abs(x) - (w / 2 - r)), ey = Math.max(0, y - (h / 2 - r)), ez = open ? 0 : Math.max(0, Math.abs(z) - (l / 2 - r)), d = Math.hypot(ex, ey, ez);
    if (d > r) { const k = r / d; x = Math.sign(x) * (Math.abs(x) - ex + ex * k); y = y - ey + ey * k; z = open ? z : Math.sign(z) * (Math.abs(z) - ez + ez * k); }
    P.setXYZ(i, x, y + h / 2, z);
  }
  g.computeVertexNormals(); return g;
}
const nLeaf = (w, h, l, R, k) => { const out = []; for (let i = 0; i < k; i++) { const t = R(), z = (R() - 0.5) * l; if (t < 0.45) out.push([new V3((R() - 0.5) * w, h + 0.01, z), new V3(0, 1, 0)]); else if (t < 0.75) { const s = R() < 0.5 ? -1 : 1; out.push([new V3(s * w * 0.47, h - 0.05, z), new V3(s * 0.7, 0.7, 0)]); } else { const s = R() < 0.5 ? -1 : 1; out.push([new V3(s * w * 0.5, 0.12 + R() * (h - 0.2), z), new V3(s, 0.1, 0)]); } } return out; };

/** Rows of hedge: items [{m: Matrix4, c: Color}], one per section of length l. */
export function hedgeRow(group, items, w, h, l) {
  const R = rng(77), far = new THREE.BoxGeometry(w - 0.05, h - 0.03, l).translate(0, (h - 0.03) / 2, 0);
  const m = new NearInstances(group, hedgeBlock(w, h, l), hedgeMaterial(), items, { near: 42, far, shadow: true, limit: 380 });
  new NearInstances(group, sprigs(nLeaf(w, h, l, R, 46), 0.15, R), sprigMaterial(), items, { near: 34 });
  return m;
}
/** One free-standing clipped hedge (length along x) or ball, as a plain mesh pair for composed beds. */
export function hedge(w, h, l) {
  const g = new THREE.Group(), R = rng(Math.round(l * 100)), a = new THREE.Mesh(hedgeBlock(w, h, l, false), hedgeMaterial()), b = new THREE.Mesh(sprigs(nLeaf(w, h, l, R, Math.round(l * 34)), 0.14, R), sprigMaterial());
  a.castShadow = a.receiveShadow = b.receiveShadow = true; g.add(a, b); g.rotation.y = Math.PI / 2; return g;
}
export function boxwoodBall(r) {
  const R = rng(Math.round(r * 1000)), s = new THREE.IcosahedronGeometry(r, 4); s.translate(0, r * 0.82, 0); const g = new THREE.Group(), pts = [];
  for (let i = 0; i < 90; i++) { const y = 1 - R() * 1.5, a = R() * 6.283, q = Math.sqrt(1 - y * y), n = new V3(Math.cos(a) * q, y, Math.sin(a) * q); pts.push([n.clone().multiplyScalar(r).add(new V3(0, r * 0.82, 0)), n]); }
  const a = new THREE.Mesh(s, hedgeMaterial()), b = new THREE.Mesh(sprigs(pts, 0.13, R), sprigMaterial()); a.castShadow = a.receiveShadow = b.receiveShadow = true; g.add(a, b); return g;
}

// ---- bedding flowers (vinca): a mound of glossy leaves under flat five-petalled blooms ----
let fm = null;
function flowerMaterial() {
  if (fm) return fm;
  fm = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.55, vertexColors: true });
  fm.userData.noAO = true;
  fm.onBeforeCompile = (sh) => { // petals take the instance colour, leaves keep their own
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', 'vColor = color.r > .9 ? instanceColor * (.72 + .28 * color.g) * mix(vec3(1.), vec3(.55, .2, .3), 1. - color.b) : color.rgb;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'));
  };
  return fm;
}
function tuft(R, leaves, blooms, detail) {
  const P = [], C = [], N = [], I = []; const v = (p, n, c) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); C.push(c[0], c[1], c[2]); return P.length / 3 - 1; };
  const D = new V3(), S = new V3(), U = new V3(0, 1, 0);
  for (let i = 0; i < leaves; i++) {
    const a = i * 2.4 + R(), t = Math.sqrt((i + 0.5) / leaves), b = new V3(Math.cos(a) * t * 0.13, 0.17 - t * t * 0.10 + R() * 0.03, Math.sin(a) * t * 0.13), L = (0.062 + R() * 0.03) * (detail ? 1 : 1.8), W = L * 0.24;
    D.set(Math.cos(a), 0.55 - t * 0.7, Math.sin(a)).normalize(); S.crossVectors(D, U).normalize(); const n = new V3().crossVectors(S, D).normalize().lerp(U, 0.4).normalize(), k = 0.55 + 0.6 * R(), g = [0.040 * k, 0.105 * k, 0.026 * k], g2 = [0.020, 0.05, 0.013];
    const q = [v(b, n, g2), v(b.clone().addScaledVector(D, L * 0.5).addScaledVector(S, W), n, g), v(b.clone().addScaledVector(D, L * 0.5).addScaledVector(S, -W), n, g), v(b.clone().addScaledVector(D, L), n, g)]; I.push(q[0], q[1], q[2], q[1], q[3], q[2]);
  }
  for (let i = 0; i < blooms; i++) {
    const a = i * 2.4 + 0.9 + R() * 0.5, t = Math.sqrt((i + 0.4) / blooms) * 0.95, c = new V3(Math.cos(a) * t * 0.13, 0.215 - t * t * 0.09 + R() * 0.02, Math.sin(a) * t * 0.13), n = new V3(Math.cos(a) * t * 0.6 + R() * 0.3 - 0.15, 1, Math.sin(a) * t * 0.6 + R() * 0.3 - 0.15).normalize(), r = 0.026 + R() * 0.006;
    D.set(1, 0, 0).cross(n).normalize(); S.crossVectors(n, D); const sh = 0.6 + R() * 0.4, spin = R() * 6.28;
    if (!detail) { const q = [0, 1, 2, 3].map((k) => v(c.clone().addScaledVector(D, Math.cos(k * 1.571 + spin) * r * 1.25).addScaledVector(S, Math.sin(k * 1.571 + spin) * r * 1.25), n, [1, sh, 1])); I.push(q[0], q[1], q[2], q[0], q[2], q[3]); continue; }
    const m = v(c.clone().addScaledVector(n, -0.003), n, [1, sh, 0]);
    for (let k = 0; k < 5; k++) { const e = (o, q, h) => c.clone().addScaledVector(D, Math.cos(k * 1.2566 + o + spin) * r * q).addScaledVector(S, Math.sin(k * 1.2566 + o + spin) * r * q).addScaledVector(n, h); const x = v(e(-0.52, 0.78, 0), n, [1, sh * 0.9, 1]), y = v(e(-0.26, 1.02, 0.002), n, [1, sh, 1]), z = v(e(0.36, 0.98, -0.001), n, [1, sh, 1]), w = v(e(0.54, 0.70, -0.001), n, [1, sh * 0.85, 1]); I.push(m, x, y, m, y, z, m, z, w); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
/** Plant tufts: list of [x, y, z, colour]. */
export function flowers(group, list) {
  const R = rng(31), q = new THREE.Quaternion(), Y = new V3(0, 1, 0);
  const items = list.map(([x, y, z, c]) => ({ m: new THREE.Matrix4().compose(new V3(x, y, z), q.setFromAxisAngle(Y, R() * 6.28), new V3().setScalar(1.05 + R() * 0.4)), c: new THREE.Color(c) }));
  new NearInstances(group, tuft(R, 22, 9, true), flowerMaterial(), items, { near: 26, far: tuft(R, 9, 7, false) });
}

/** Mulch: dark shredded bark over world-space noise. */
export function mulchMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#4a3425', roughness: 1 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMP = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMP; ${NOISE}`).replace('#include <map_fragment>', `{ vec2 p = vMP.xz; float a = vnoise(p * vec2(55., 16.)), b = vnoise((p.yx + p) * vec2(18., 47.)), c = vnoise((p.yx - p) * vec2(41., 15.)); float k = max(a, max(b * .95, c * .9)); diffuseColor.rgb *= .35 + 1.0 * smoothstep(.45, .95, k) + .3 * vnoise(p * 3.); }`);
  };
  return m;
}

// Trailing ground cover with small, opposite leaves. Let the stem run
// beyond the shaded centre, with smaller, brighter leaves at its tip.
function groundcover(detail) {
  const R=rng(963), positions=[], colors=[], normals=[], indices=[];
  function point(p,n,k) {
    positions.push(p.x,p.y,p.z);
    normals.push(n.x,n.y,n.z);
    colors.push(.056*k,.147*k,.048*k);
    return positions.length/3-1;
  }
  const count=detail?22:10;
  for(let i=0;i<count;i++) {
    const a=i*2.4+R()*.29, length=.87+.43*R();
    const out=new V3(Math.cos(a),0,Math.sin(a)), side=new V3(-out.z,0,out.x);
    const tilt=.52+R()*.77;
    const rise=new V3(0,1,0);
    const run=t=>out.clone().multiplyScalar(length*t)
      .addScaledVector(rise,-.69+t*(4.19-t*2.97)*tilt);
    const levels=detail?4:2;
    let p=run(.24);
    const k=.69+R()*.54;
    for(let j=1;j<=levels;j++) {
      const t=.24+.76*j/levels, root=run(t);
      if(detail) {
        const width=.013;
        const b=point(p,rise,.17);
        point(p.clone().addScaledVector(side,width),rise,.24);
        point(root,rise,.41);
        point(root.clone().addScaledVector(side,width),rise,.54);
        indices.push(b,b+1,b+2,b+1,b+3,b+2);
      }
      p=root;
      for(const s of [-1,1]) {
        const len=(detail?.244:.47)*(.8+R()*.43)*(1.26-t*.35);
        const d=out.clone().multiplyScalar(.48+R()*.48).addScaledVector(side,s*(.74+R()*.29)).normalize();
        d.y=R()*1.64-.46;
        const across=new V3(-d.z,R()*.94-.47,d.x);
        const n=across.clone().cross(d).normalize().lerp(rise,.45).normalize();
        const mid=root.clone().addScaledVector(d,len*.52);
        const shade=k*t*(.56+R()*.7);
        const b=point(root,n,shade*.21);
        point(mid.clone().addScaledVector(across,len*.28),n,shade*.82);
        point(root.clone().addScaledVector(d,len).addScaledVector(rise,-.07),n,shade*1.25);
        point(mid.clone().addScaledVector(across,-len*.28),n,shade*.54);
        if(detail) {
          point(mid.clone().addScaledVector(rise,.047),n,shade*1.18);
          indices.push(b,b+1,b+4,b+1,b+2,b+4,b+2,b+3,b+4,b+3,b,b+4);
        } else indices.push(b,b+1,b+2,b,b+2,b+3);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  for(const [name,values] of [['position',positions],['normal',normals],['color',colors]])
    geometry.setAttribute(name,new THREE.Float32BufferAttribute(values,3));
  return geometry.setIndex(indices);
}

export function trailingPlants(group,items) {
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.87});
  // Both sides of the leaf scatter skylight.
  mat.onBeforeCompile=sh=>{
    sh.fragmentShader=sh.fragmentShader.replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      reflectedLight.directSpecular*=.035;
      reflectedLight.indirectSpecular*=.08;
    `).replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'));
  };
  new NearInstances(group,groundcover(true),mat,items,{near:42,far:groundcover(false),limit:118});
}
