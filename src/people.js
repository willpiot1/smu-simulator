import {portrait, portraitColor, shape} from './portrait.js';
import faceUrl from './assets/people/portraits.webp';
import * as THREE from 'three';
import { COMPACT, pick, release } from './lite.js';
import { loadPack } from './packedAsset.js';
import packUrl from './assets/people/people.bin?url';
import clothDUrl from './assets/people/cloth_d.webp';
import clothNUrl from './assets/people/cloth_n.webp';
import hairUrl from './assets/people/hair.webp';

// People: bodies, clothes, hair and skin derived from the MakeHuman project's CC0 data, fitted, posed and
// packed offline into parts that are merged per person here. One draw call and one 16-bone skeleton each.
const skinUrls = import.meta.glob('./assets/people/skin_*.webp', { eager: true, import: 'default' });

let pack = null;
const geos = new Map(), texs = new Map();

function tex(url, srgb, channels = 4) {
  let t = texs.get(url);
  if (!t) {
    if (channels === 4) t = new THREE.TextureLoader().load(url);
    else {
      // Fabric uses scalar albedo and tangent XY only. Keep every texel.
      t = new THREE.DataTexture(null,1,1,channels === 1 ? THREE.RedFormat : THREE.RGFormat);
      t.generateMipmaps = true;
      t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      new THREE.ImageLoader().load(url, image => {
        const c = document.createElement('canvas');
        const width = c.width = image.width, height = c.height = image.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(image,0,0);
        const rgba = ctx.getImageData(0,0,width,height).data;
        const data = new Uint8Array(width*height*channels);
        for (let i=0,j=0; i<rgba.length; i+=4) {
          data[j++] = rgba[i];
          if (channels === 2) data[j++] = rgba[i+1];
        }
        c.width = c.height = 0;
        t.image = {data,width,height};
        t.needsUpdate = true;
      });
    }
    release(t);
    t.flipY = false; t.anisotropy = COMPACT ? 4 : 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    texs.set(url, t);
  }
  return t;
}

export async function loadPeople() {
  if (pack) return;
  const buf = await loadPack(packUrl);
  const hl = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  const base = (4 + hl + 3) & ~3;
  pack = { ...head, parts: {} };
  for (const p of head.pieces) {
    let o = base + p.o;
    const take = (C, n) => { o = (o + 3) & ~3; const a = new C(buf, o, n); o += a.byteLength; return a; };
    pack.parts[p.n] = { v: p.v, pos: take(Int16Array, p.v * 3), nor: take(Int8Array, p.v * 3), part: take(Uint8Array, p.v), uv: take(Uint16Array, p.v * 2), si: take(Uint8Array, p.v * 4), sw: take(Uint8Array, p.v * 4), lod: p.i.map((n) => take(Uint16Array, n)) };
  }
  // Pull the covered end of each limb just inside the overlapping cuff.
  // Taper from zero at the hem to avoid deforming exposed elbows and knees.
  for (const [name,{pos,nor,si}] of Object.entries(pack.parts)) {
    if (!name.endsWith('_skin')) continue;
    const male = name.startsWith('m_'), shorts = name.includes('shorts');
    const sleeve = male ? 1.27 : 1.17, hem = male ? .60 : .72;
    for (let i=0; i<pos.length/3; i++) {
      const y = pos[i*3+1]/16384, joint = pack.bones[si[i*4]];
      let depth = 0;
      if (joint.startsWith('arm')) depth = .016 * THREE.MathUtils.smoothstep(y,sleeve-.018,sleeve+.035);
      if (shorts && joint.startsWith('leg')) depth = .014 * THREE.MathUtils.smoothstep(y,hem-.018,hem+.036);
      if (y < .246) depth = .011*(1-THREE.MathUtils.smoothstep(y,.22,.246));
      for (let k=3*i; k<3*i+3; k++) pos[k] -= Math.round(depth*16384*nor[k]/127);
    }
  }
  // UV seams duplicate vertices. Extruding each one along its own shading
  // normal opens pinholes that flash skin during a stride.
  for (const [name,{v,pos,nor,part}] of Object.entries(pack.parts)) {
    const seams = new Map();
    for (let i=0;i<v;i++) {
      if (part[i] !== 1 && part[i] !== 2) continue;
      const j = 3*i, key = [part[i], pos[j], pos[j+1], pos[j+2]].join(',');
      if (!seams.has(key)) seams.set(key, []);
      seams.get(key).push(j);
    }
    const n = new THREE.Vector3();
    for (const corners of seams.values()) {
      n.set(0,0,0);
      for (const i of corners) { n.x += nor[i]; n.y += nor[i+1]; n.z += nor[i+2]; }
      const j = corners[0], y = pos[j+1]/16384;
      const hem = name.startsWith('m_') ? .946 : .891;
      // Keep the waistband under the shirt even when the spine twists.
      const tuck = THREE.MathUtils.smoothstep(y,hem-.045,hem+.018);
      const offset = part[j/3] === 1 ? .007 : .006 - .018*tuck;
      n.normalize().multiplyScalar(16384*offset);
      for (const i of corners) { pos[i] += Math.round(n.x); pos[i+1] += Math.round(n.y); pos[i+2] += Math.round(n.z); }
    }
  }
}

const HEAD = 2, SPINE = 1;
/** A surface of revolution / swept solid turned into a part, bound to one bone. pal picks the hat's main (0) or trim (1) colour. */
function solid(geo, bone, pal = 0, part = 9) {
  const g = geo.index ? geo : geo.toNonIndexed(), P = g.attributes.position, N = g.attributes.normal, v = P.count;
  const out = { v, pos: new Int16Array(v * 3), nor: new Int8Array(v * 3), part: new Uint8Array(v).fill(part), uv: new Uint16Array(v * 2), si: new Uint8Array(v * 4), sw: new Uint8Array(v * 4), lod: [] };
  for (let i = 0; i < v; i++) {
    for (let k = 0; k < 3; k++) { out.pos[i * 3 + k] = Math.round(P.array[i * 3 + k] * 16384); out.nor[i * 3 + k] = Math.round(N.array[i * 3 + k] * 127); }
    out.uv[i * 2] = pal * 65535; out.si[i * 4] = bone; out.sw[i * 4] = 255;
  }
  const idx = g.index ? Uint16Array.from(g.index.array) : Uint16Array.from({ length: v }, (_, i) => i);
  out.lod = [idx, idx, idx];
  return out;
}

/** Skull size from the head part: hats are built to fit it. */
function skull(sx) {
  const p = pack.parts[`${sx}_head0`].pos; let top = -1e9;
  for (let i = 1; i < p.length; i += 3) top = Math.max(top, p[i]);
  let w = 0, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < p.length; i += 3) if (p[i + 1] > top - 0.09 * 16384) { w = Math.max(w, Math.abs(p[i])); z0 = Math.min(z0, p[i + 2]); z1 = Math.max(z1, p[i + 2]); }
  return { top: top / 16384, rx: w / 16384 + 0.011, rz: (z1 - z0) / 32768 + 0.012, z: (z0 + z1) / 32768 };
}

function hatParts(kind, sx) {
  const s = skull(sx), out = [];
  const dome = (h, y0, pow, rows = 9, seg = 32, grow = 1) => { // crown: super-ellipse profile over the skull's oval
    const pts = []; for (let i = 0; i <= rows; i++) { const a = (i / rows) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.0005, Math.pow(Math.cos(a), pow)), Math.pow(Math.sin(a), pow) * h)); }
    const g = new THREE.LatheGeometry(pts, seg); g.scale(s.rx * grow, 1, s.rz * grow); g.translate(0, y0, s.z); g.computeVertexNormals(); return g;
  };
  if (kind === 'cap') {
    const y0 = s.top - 0.076;
    // Store panel and stitch coordinates in the accessory UVs. No extra
    // draws or triangles for the seams, even in a stadium crowd.
    const panel = solid(dome(.090,y0,.74,10),HEAD);
    for(let i=0;i<panel.v;i++) panel.uv[i*2+1]=1+Math.round(Math.floor(i/11)/32*32764);
    out.push(panel);
    { const seam = new THREE.TorusGeometry(1, 0.012, 4, 40).rotateX(Math.PI / 2); seam.scale(s.rx * 1.004, 0.25, s.rz * 1.004); seam.translate(0, y0 + 0.004, s.z); out.push(solid(seam, HEAD, 1)); }
    // curved bill
    const g = new THREE.PlaneGeometry(1, 1, 16, 5), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const u = P.getX(i) * 2, v = P.getY(i) + 0.5, a = u * 1.12; // u across, v outward
      const ex = Math.sin(a) * s.rx * 1.0, ez = Math.cos(a) * s.rz * 1.0, len = 0.074 * Math.sqrt(Math.max(0, 1 - u * u * 0.96));
      P.setXYZ(i, ex * (1 + v * 0.02), y0 + 0.011 + v * len * 0.037 - (ex * ex) * 2.6 * (0.35 + v * 0.65), s.z + ez + v * len);
    }
    g.computeVertexNormals(); const under = g.clone(); under.translate(0, -0.004, 0); const brim = solid(g, HEAD);
    for(let i=0;i<brim.v;i++) brim.uv[i*2+1]=32769+Math.round(g.attributes.uv.getY(i)*32766);
    out.push(brim,solid(under,HEAD,.57));
    out.push(solid(new THREE.SphereGeometry(0.007, 8, 6).translate(0, s.top + 0.010, s.z), HEAD, 0));
  } else if (kind === 'beanie') {
    const y0 = s.top - 0.092; out.push(solid(dome(0.116, y0, 0.80, 10, 36, 1.03), HEAD, 0));
    const band = new THREE.LatheGeometry([[1.03, 0], [1.085, 0.006], [1.09, 0.02], [1.085, 0.036], [1.02, 0.042]].map(([a, b]) => new THREE.Vector2(a, b)), 36); band.scale(s.rx, 1, s.rz); band.translate(0, y0 - 0.006, s.z); band.computeVertexNormals(); out.push(solid(band, HEAD, 1));
  } else if (kind === 'cowboy') {
    const y0 = s.top - 0.066, crown = dome(0.128, y0, 0.55, 12, 40, 1.02), P = crown.attributes.position;
    for (let i = 0; i < P.count; i++) { // centre crease and front pinch
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i) - s.z, h = (y - y0) / 0.128, front = Math.max(0, z / s.rz);
      P.setX(i, x * (1 - 0.16 * h - 0.22 * h * front)); P.setY(i, y - 0.030 * h * Math.exp(-Math.pow(x / 0.030, 2)) - 0.010 * h * (1 - front));
    }
    crown.computeVertexNormals(); out.push(solid(crown, HEAD, 0));
    const band = new THREE.LatheGeometry([[1.03, 0.002], [1.05, 0.004], [1.045, 0.024], [1.02, 0.026]].map(([a, b]) => new THREE.Vector2(a, b)), 40); band.scale(s.rx, 1, s.rz); band.translate(0, y0, s.z); band.computeVertexNormals(); out.push(solid(band, HEAD, 1));
    for (const dy of [0, -0.004]) {
      const b = new THREE.RingGeometry(1, 2.05, 48, 6).rotateX(-Math.PI / 2), Q = b.attributes.position;
      for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), z = Q.getZ(i), r = Math.hypot(x, z), t = r - 1, c = Math.abs(x) / r; Q.setXYZ(i, x * s.rx * (1 - 0.13 * t * c), y0 + 0.004 + dy + t * t * (0.062 * c * c - 0.016 * (1 - c)), s.z + z * s.rz * (1 - 0.02 * t)); }
      b.computeVertexNormals(); out.push(solid(b, HEAD, 0));
    }
  }
  return { parts: out, y0: s.top - (kind === 'cowboy' ? 0.066 : 0.080), s };
}

function backpackParts(sx, covered) {
  // sit the pack on the wearer's own back: find the shirt surface behind the spine
  const p = pack.parts[sx === 'm' ? 'm_tee' : 'f_tee'].pos, J = pack.joints[sx], top = J.armL[1];
  let back = 1; for (let i = 0; i < p.length; i += 3) { const y = p[i + 1] / 16384; if (Math.abs(p[i]) < 0.08 * 16384 && y > top - 0.3 && y < top) back = Math.min(back, p[i + 2] / 16384); }
  const out = [];
  const pod = (w, h, d, y, z, pal, e = 0.42) => { // soft rounded box
    const g = new THREE.SphereGeometry(1, 28, 20), P = g.attributes.position, f = (v) => Math.sign(v) * Math.pow(Math.abs(v), e);
    for (let i = 0; i < P.count; i++) { const Y = f(P.getY(i)); P.setXYZ(i, f(P.getX(i)) * w * (1 - 0.10 * Y), y + Y * h, z + f(P.getZ(i)) * d * (1 - 0.18 * Y)); }
    g.computeVertexNormals(); out.push(solid(g, SPINE, pal, 10));
  };
  pod(0.145, 0.215, 0.085, top - 0.20, back - 0.072, 0); pod(0.112, 0.105, 0.040, top - 0.285, back - 0.158, 0); pod(0.138, 0.0035, 0.086, top - 0.155, back - 0.080, 1, 0.3);
  // A leather lash tab, pocket piping, zipper pulls and a woven grab loop.
  function trim(x,y,z,w,h,d,part,a=0) {
    out.push(solid(new THREE.BoxGeometry(w,h,d).rotateZ(a).translate(x,top+y,back+z),SPINE,0,part));
  }
  trim(0,-.087,-.162,.057,.057,.012,11,Math.PI/4);
  for (const x of [-.01,.01]) trim(x,-.087,-.169,.005,.023,.002,10);
  trim(0,-.242,-.197,.198,.009,.007,10);
  trim(.076,-.254,-.203,.011,.032,.008,11,-.2);
  trim(.070,-.278,-.204,.010,.028,.007,12,-.2);
  trim(-.10,-.174,-.157,.012,.052,.009,11,.18);
  // Fold the grab loop down inside the bag under shoulder-length hair.
  if (!covered) {
    const loop = new THREE.TorusGeometry(.046,.008,5,14,Math.PI).translate(0,top-.006,back-.06);
    out.push(solid(loop,SPINE,1,10));
  }
  for (const s of [-1, 1]) { // straps hug the shirt: over the shoulder, down the chest, back under the arm
    const X = 0.082, near = []; let zc = 0; for (let i = 0; i < p.length; i += 3) { const x = p[i] / 16384 * s, y = p[i + 1] / 16384 - top; if (Math.abs(x - X) < 0.026 && y > -0.16) near.push([y, p[i + 2] / 16384]); }
    for (const q of near) zc += q[1] / near.length;
    const over = (a) => { let r = 0.05; for (const [y, z] of near) { const b = Math.atan2(z - zc, y + 0.06), d = Math.hypot(z - zc, y + 0.06); if (Math.abs(b - a) < 0.24) r = Math.max(r, d); } r += 0.007; return new THREE.Vector3(s * X, top - 0.06 + Math.cos(a) * r, zc + Math.sin(a) * r); };
    const front = (x, y) => { let z = -1; for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i] / 16384 - x) < 0.022 && Math.abs(p[i + 1] / 16384 - y) < 0.022) z = Math.max(z, p[i + 2] / 16384); return z > -1 ? z : 0; };
    const pts = [new THREE.Vector3(s * 0.070, top - 0.06, back - 0.05), ...[-1.35, -0.95, -0.5, 0, 0.5, 0.95].map(over), ...[[0.104, -0.09], [0.122, -0.19], [0.150, -0.27]].map(([x, y]) => new THREE.Vector3(s * x, top + y, front(s * x, top + y) + 0.010)), new THREE.Vector3(s * 0.140, top - 0.32, back + 0.03)];
    const c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, 36, 1, 8), P = g.attributes.position, fr = c.computeFrenetFrames(36);
    for (let i = 0; i <= 36; i++) { const q = c.getPointAt(i / 36), t = fr.tangents[i], side = new THREE.Vector3(1, 0, 0).addScaledVector(t, -t.x).normalize(), n = new THREE.Vector3().crossVectors(t, side); for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI * 2, j = i * 9 + k; const w = q.clone().addScaledVector(side, Math.cos(a) * 0.024).addScaledVector(n, Math.sin(a) * 0.006); P.setXYZ(j, w.x, w.y, w.z); } }
    g.computeVertexNormals();
    const strap=solid(g,SPINE,0,10);
    for(let i=0;i<strap.v;i++) {
      strap.uv[i*2+1]=1+Math.round(65534*Math.abs(Math.cos(i%9*Math.PI/4)));
    }
    out.push(strap);
    const q=pts[8], dir=pts[9].clone().sub(pts[7]).normalize();
    const buckle=new THREE.BoxGeometry(.053,.022,.016);
    buckle.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,-1,0),dir));
    out.push(solid(buckle.translate(q.x,q.y,q.z+.004),SPINE,0,13));
  }
  return out;
}

function build(sx, eth, outfit, hair, hat, bag, phone) {
  const key = [sx, eth, outfit, hair, hat, bag, phone].join();
  let g = geos.get(key); if (g) return g;
  const P = pack.parts, list = [], add = (n, o = {}) => list.push({ ...P[n], ...o });
  let hatInfo = null;
  if (outfit === 'suit') add('m_suit');
  else {
    for (const n of ['head', 'eyes']) add(`${sx}_${n}${eth}`);
    // The medium complexion mesh has open corners beyond its eyeballs.
    // Fit a continuous under-lid to each socket, bound to the head.
    for (const sign of [-1,1]) {
      const f=sx==='f';
      const lens=new THREE.SphereGeometry(1,18,12).scale(.020,.012,.011)
        .rotateY(sign*.29).translate(.032*sign,f?1.534:1.67,f?.116:.136);
      list.push(solid(lens,HEAD,0,4));
    }
    add(`${sx}_${outfit}`); add(`${sx}_${outfit}_skin`); add(`${sx}_shoes`);
    if (outfit !== 'shorts') { // keep socks inside the trouser hem
      const q = list[list.length - 1], pos = q.pos.slice(), J = pack.joints[sx];
      for (let i = 0; i < pos.length; i += 3) { const y = pos[i + 1] / 16384, f = Math.min(1, Math.max(0, (y - 0.095) / 0.03)) * 0.42, a = pos[i] > 0 === J.footL[0] > 0 ? J.footL : J.footR; if (f) { pos[i] += (a[0] * 16384 - pos[i]) * f; pos[i + 2] += (a[2] * 16384 - pos[i + 2]) * f; } }
      q.pos = pos;
    }
    if (hat !== 'none') hatInfo = hatParts(hat, sx);
    if (hair !== 'buzz') {
      let h = P[hair];
      if (bag && hair === 'long01') {
        // Bow the hair cards over the shoulder straps and tuck the ends
        // behind the pack. Keep the scalp and front strands in place.
        const pos = h.pos.slice(), top = pack.joints[sx].armL[1];
        for (let i = 0; i < pos.length; i += 3) {
          const y = pos[i+1] / 16384 - top, z = pos[i+2] / 16384;
          const shoulder = THREE.MathUtils.smoothstep(y, -.11, .005)
            * (1 - THREE.MathUtils.smoothstep(y, .06, .165));
          pos[i+2] -= Math.round(16384 * .056 * shoulder * THREE.MathUtils.smoothstep(-z, .01, .04));
        }
        h = { ...h, pos };
      }
      if (hatInfo) { // tuck the hair inside the hat
        const pos = h.pos.slice(), { y0, s } = hatInfo;
        for (let i = 0; i < pos.length; i += 3) {
          const x = pos[i] / 16384, y = pos[i + 1] / 16384, z = pos[i + 2] / 16384 - s.z; if (y < y0 - 0.03) continue;
          const f = Math.min(1, (y - y0 + 0.03) / 0.04), hh = Math.max(0, (y - y0) / 0.115), lim = Math.sqrt(Math.max(0.0, 1 - Math.min(1, hh) ** 2.4)) * 0.93, r = Math.hypot(x / s.rx, z / s.rz);
          if (r > lim) { const k = 1 - f + (f * lim) / r; pos[i] = x * k * 16384; pos[i + 2] = (z * k + s.z) * 16384; }
          pos[i + 1] = Math.min(y, y0 + 0.078) * 16384;
        }
        list.push({ ...h, pos });
      } else list.push(h);
    }
    if (hatInfo) list.push(...hatInfo.parts);
    if (bag) list.push(...backpackParts(sx, hair === 'long01' || hair === 'ponytail01'));
    if (phone) { const h = pack.joints[sx].handR; list.push(solid(new THREE.BoxGeometry(0.010, 0.148, 0.072).rotateX(0.25).translate(h[0] - 0.040, h[1] - 0.105, h[2] + 0.028), 8, 1)); }
  }
  const V = list.reduce((a, p) => a + p.v, 0);
  const pos = new Float32Array(V * 3), nor = new Int8Array(V * 4), uv = new Uint16Array(V * 2), si = new Uint8Array(V * 4), sw = new Uint8Array(V * 4), part = new Uint8Array(V * 4);
  const IA = V > 65535 ? Uint32Array : Uint16Array;
  const idx = [0, 1, 2].map(l => new IA(list.reduce((n, p) => n + p.lod[l].length, 0)));
  const cursor = [0, 0, 0];
  let o = 0;
  for (const p of list) {
    for (let i = 0; i < p.v * 3; i++) pos[o * 3 + i] = p.pos[i] / 16384;
    for (let i = 0; i < p.v; i++) { for (let k = 0; k < 3; k++) nor[(o + i) * 4 + k] = p.nor[i * 3 + k]; part[(o + i) * 4] = p.part[i]; }
    uv.set(p.uv, o * 2); si.set(p.si, o * 4); sw.set(p.sw, o * 4);
    for (let l = 0; l < 3; l++) { const s = p.lod[l], d = idx[l]; for (let i = 0; i < s.length; i++) d[cursor[l]++] = s[i] + o; }
    o += p.v;
  }
  const at = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 4, true), uv: new THREE.BufferAttribute(uv, 2, true), skinIndex: new THREE.BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4, true), aPart: new THREE.BufferAttribute(part, 4) };
  const sphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.5), box = new THREE.Box3(new THREE.Vector3(-1, -0.4, -1), new THREE.Vector3(1, 2.3, 1));
  g = idx.map((d) => { const q = new THREE.BufferGeometry(); for (const k in at) q.setAttribute(k, at[k]); q.setIndex(new THREE.BufferAttribute(d, 1)); q.boundingSphere = sphere; q.boundingBox = box; return q; });
  geos.set(key, g);
  return g;
}

let printTex = null;
/** Collegiate SMU lettering, screen-printed across the chest. */
function printTexture() {
  if (printTex) return printTex;
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 512, 256); x.fillStyle = '#fff'; x.font = '700 200px "Rockwell", "Roboto Slab", Georgia, "Times New Roman", serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SMU', 256, 136, 470);
  printTex = new THREE.CanvasTexture(c); printTex.flipY = false; printTex.anisotropy = 8; return printTex;
}

const SUIT = `
vec3 suitCol(vec3 p, vec3 n, out float rgh){
  // p: rest-pose position in metres. Red mask, chest, gloves, boots over blue; raised web lines on the red.
  float ax = abs(p.x); float hand = uJ.x, chest = uJ.y, neck = uJ.z, knee = uJ.w;
  bool head = p.y > neck; bool arm = ax > .205 && p.y < chest + .02;
  float side = smoothstep(.10, .115, ax + max(0., chest - .10 - p.y) * .06);
  bool red = head || (!arm && p.y > chest - .22 && !(p.y < chest - .05 && side > .5)) || (!arm && p.y > chest - .50 && ax < .085 + max(0., p.y - chest + .5) * .02) || (!arm && p.y < chest - .46 && p.y > chest - .505) || (arm && p.y < hand + .20) || (arm && p.y > chest - .10) || p.y < knee - .06;
  float web = 0.; float fw = length(fwidth(p)) * .8 + .0004;
  if (red) {
    if (head) { vec3 q = p - vec3(0., neck + .115, .10); float a = atan(q.y, q.x) / 6.28318 * 18.; float r = length(q.xy * vec2(1., .85)) + max(0., -q.z) * .8; float l1 = abs(fract(a) - .5) / 18. * 6.28 * max(r, .02); float sag = (fract(a) - .5); float rr = (r + sag * sag * .035) / .022; float l2 = abs(fract(rr) - .5) * .022; web = max(1. - smoothstep(.0007, .0007 + fw, l1 - 0.), 1. - smoothstep(.0007, .0007 + fw, l2)); }
    else { float u = atan(p.x - (arm ? sign(p.x) * .27 : 0.), p.z) * (arm ? 1.6 : 2.55); float l1 = abs(fract(u * 2.2) - .5) * .06; float s = fract(u * 2.2 + .5) - .5; float l2 = abs(fract((p.y + s * s * .05) / .034) - .5) * .034; web = max(1. - smoothstep(.0008, .0008 + fw, l1), 1. - smoothstep(.0007, .0007 + fw, l2)); }
  }
  vec3 c = mix(uPants, uShirt, float(red)); c *= .93 + .07 * sin(p.y * 2600.) * clamp(1. - fw * 700., 0., 1.); c = mix(c, uTrim, web * .85); rgh = red ? .52 : .60;
  if (head && p.z > .035) { // eyes
    vec2 e = vec2(ax - .036, p.y - neck - .128); e = mat2(.90, -.43, .43, .90) * e; float d = length(e / vec2(.031, .0185 + e.x * .22)); if (d < 1.24) { c = vec3(.01); rgh = .35; } if (d < 1.) { c = vec3(.80, .84, .88); rgh = .22; } }
  if (!head && !arm && p.z > .05) { vec2 e = vec2(ax, p.y - chest + .115); float b = length(e / vec2(.011, .021)); float legs = 1e3; for (int i = 0; i < 4; i++) { float k = float(i); vec2 a0 = vec2(.0, .004 - k * .005), a1 = vec2(.036 - abs(k - 1.5) * .004, .034 - k * .021), a2 = a1 + vec2(.004, (k < 2. ? .022 : -.024)); vec2 pa = e - a0, ba = a1 - a0; legs = min(legs, length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.))); pa = e - a1; ba = a2 - a1; legs = min(legs, length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.))); } if (b < 1. || legs < .0019) c = uTrim2; }
  return c; }`;

/** 1 in winter: sleeves run to the wrist and shorts become long trousers. */
export const coldWear = { value: 0 };

function material(sx, eth, L) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  const C = (h, k = 1) => { const c = new THREE.Color(h), g = c.r * 0.21 + c.g * 0.72 + c.b * 0.07; return { value: c.lerp(new THREE.Color(g, g, g), 0.24).multiplyScalar(k) }; }, J = pack.joints[sx];
  const u = { ...L.portrait, tPortrait:{value:tex(faceUrl,true)}, uVisibility: {value:1}, tSkin: { value: tex(pick(`skin_${sx}${eth}`, skinUrls[`./assets/people/skin_${sx}${eth}.webp`]), true) }, tCloth: { value: tex(pick('cloth_d', clothDUrl),false,1) }, tClothN: { value: tex(pick('cloth_n', clothNUrl),false,2) }, tHair: { value: tex(pick('hair', hairUrl)) },
    uBag: C(L.bag), uSkinT: { value: new THREE.Vector3(...L.tint) }, uShirt: C(L.shirt, 0.80), uPants: C(L.pants, 0.95), uHair: C(L.hair), uCap: { value: L.hasHair ? 1 : 0 }, uPrint: C(L.print), uPrintOn: { value: L.printOn }, tPrint: { value: printTexture() }, uPB: { value: new THREE.Vector4(...L.printBox) }, uPT: { value: sx === 'f' ? 1 : 0 }, uHat: C(L.hatC || '#888'), uHat2: C(L.hat2 || '#444'), uDenim: { value: L.denim }, uTrim: C(L.trim || '#000'), uTrim2: C(L.trim2 || '#111'),
    uCold: coldWear, uArm: { value: new THREE.Vector2(...['armL', 'handR'].map((n) => pack.bones.indexOf(n))) }, uWear: { value: L.wear }, uJ: { value: new THREE.Vector4(J.handL[1], J.armL[1], J.head[1] - 0.035, J.shinL[1]) } };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPart; varying vec2 vPU; varying vec3 vRest; varying float vPart, vCov; varying vec3 vRN; uniform float uCold, uWear; uniform vec4 uJ; uniform vec2 uArm; uniform vec4 uAnchor,uProfile;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPU = uv; vRest = position; vPart = aPart.x; vRN = normal; vCov = 0.;\n'+shape+'\n      if (uCold * uWear > .5 && aPart.x < .5 && position.y < uJ.y + .04) { // sleeve and trouser leg stand off the skin\n        bool arm = skinIndex.x > uArm.x - .5 && skinIndex.x < uArm.y + .5 || position.y > uJ.x + .16 && abs(position.x) > .115; float e = arm ? smoothstep(uJ.x - .012, uJ.x + .012, position.y) : step(position.y, uJ.x + .12) * step(1.5, uWear);\n        vCov = arm ? e : -e; float f = sin(position.y * 61. + position.z * 40.) * sin(position.y * 27. - position.x * 55.);\n        transformed += normal * e * (arm ? mix(.007, .015 + .0045 * f, smoothstep(uJ.x + .03, uJ.x + .09, position.y)) : .022 + .006 * f);\n      }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform vec4 uAnchor,uProfile; uniform float uBlink; uniform vec2 uGaze; float pEye=0.; float pFace=0.; uniform sampler2D tPortrait; varying vec2 vPU; varying vec3 vRest; varying float vPart, vCov; varying vec3 vRN; uniform float uVisibility; uniform sampler2D tSkin, tCloth, tClothN, tHair; uniform vec3 uBag, uSkinT, uShirt, uPants, uHair, uPrint, uHat, uHat2, uTrim, uTrim2; uniform float uPrintOn, uDenim, uPT, uCap; uniform vec4 uPB; uniform sampler2D tPrint; uniform vec4 uJ; float pRough; vec2 pN; float pSkin = 0.; float pHair = 0.;
${SUIT}`)
      .replace('#include <map_fragment>', `{
        // Stationary screen-door pattern keeps the view of the player clear
        // without changing render order or making a ghost cast a shadow.
        if (uVisibility < 1. && fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))) >= uVisibility) discard;
        float P = floor(vPart + .5); vec2 dx = dFdx(vPU), dy = dFdy(vPU); vec3 c; pN = vec2(0.);
        if (P < .5 || (P > 3.5 && P < 4.5)) { c = textureGrad(tSkin, vPU, dx, dy).rgb; if (P < .5) { c *= uSkinT; pSkin = 1.; pRough = .52; } else pRough = .12; }
        // A close-cropped underlayer keeps the scalp from flashing
        // through the alpha-cut hair cards when they turn edge-on.
        if (P < .5 && uCap > .5 && vRest.y > uJ.z) {
          float back = 1. - smoothstep(.02,.12,vRest.z);
          float cap = smoothstep(.069,.102,vRest.y-uJ.z)*back;
          c = mix(c, uHair * .68, cap);
          pSkin *= 1.-cap;
        }
        if (P < .5 && abs(vCov) > .5) { bool arm = vCov > 0.; float cuff = arm ? 1. - smoothstep(uJ.x + .045, uJ.x + .049, vRest.y) : 0.; pSkin = 0.; pRough = .88;
          c = (arm ? uShirt : uPants) * (.84 + .10 * sin(vRest.y * 61. + vRest.z * 40.) * sin(vRest.y * 27. - vRest.x * 55.)) * (1. - cuff * (.14 + .10 * sin(atan(vRest.z, abs(vRest.x) - .3) * 60.))); }
        if (P > .5 && P < 3.5) { vec4 t = textureGrad(tCloth, vPU, dx, dy); float d = t.r * 2.; pN = (textureGrad(tClothN, vPU, dx, dy).xy * 2. - 1.) * (P < 1.5 ? .9 : P < 2.5 ? 1. : 0.);
          if (P < 1.5) { float fold = sin(vRest.y*82. + sin(vRest.x*19.) + vRest.z*32.);
            c = uShirt * mix(1., d, .94) * (1.+.07*fold*(1.-smoothstep(.004,.024,length(fwidth(vRest))))); if (uPrintOn > .5 && vRN.z > .15) { vec2 q = vec2(vRest.x, uPB.x - vRest.y) / uPB.yz + .5; if (all(greaterThan(q, vec2(0.))) && all(lessThan(q, vec2(1.)))) c = mix(c, uPrint * mix(1., d, .8), textureGrad(tPrint, q, vec2(dFdx(vRest.x), dFdx(-vRest.y)) / uPB.yz, vec2(dFdy(vRest.x), dFdy(-vRest.y)) / uPB.yz).r); } pRough = .88; }
          else if (P < 2.5) { c = uPants * mix(1., d, uDenim); c += (d - 1.) * uDenim * .045; pRough = .84; } else { c = vec3(t.r * t.r) * 1.05 + .015; pRough = .62; } }
        else if (P < 4.5) {} else if (P < 6.5 || (P > 7.5 && P < 8.5)) { vec4 t = textureGrad(tHair, vPU, dx, dy); if (t.a < (P < 6.5 ? .30 : .31)) discard; float l = t.r; c = P > 5.5 && P < 6.5 ? vec3(.012) : uHair * (.30 + 1.05 * l * l); pRough = .46; pHair = P > 7.5 ? 1. : 0.; }
        else if (P < 7.5) c = suitCol(vRest, vRN, pRough);
        else if (P > 9.5) {
          c = P > 12.5 ? vec3(.021,.026,.029) : P < 10.5 ? uBag * (1. + vPU.x * .8) : P < 11.5 ? vec3(.60,.295,.095) : vec3(.61,.024,.041);
          if (P<10.5) {
            float edge=smoothstep(.71,.94,vPU.y);
            float piping=1.-smoothstep(.018,.057,abs(vPU.y-.68));
            c*=1.-.57*edge+.28*piping;
            vec2 weave=vRest.xy*824.;
            float fade=1.-smoothstep(.7,3.1,length(fwidth(weave)));
            c*=.91+.085*sin(vRest.y*36.+2.*sin(vRest.x*17.))+.06*fade*cos(weave.x)*cos(weave.y);
          }
          pRough = P < 10.5 ? .81 : .45;
        }
        else {
          c = mix(uHat, uHat2, vPU.x);
          float grain=1.-smoothstep(.0004,.0028,length(fwidth(vRest)));
          c *= .91 + .08 * sin(vRest.y*2070.) * sin(vRest.x*1930.) * grain;
          if(vPU.y>0.) {
            bool bill=vPU.y>.5;
            float d=bill ? abs((vPU.y-.5)*2.-.91) : abs(fract(vPU.y*12.+.5)-.5);
            float aa=min(.17,fwidth(vPU.y)*(bill?2.:12.));
            float seam=1.-smoothstep(.006,.017+aa,d);
            float stitch=1.-smoothstep(.004,.012+aa,abs(d-.027));
            float thread=.5+.5*sin((bill?vRest.x:vRest.y)*1780.);
            c*=1.+(.24*thread*stitch-.32*seam)*(1.-smoothstep(.02,.096,aa));
          }
          pRough=.79;
        }
        ${portraitColor}
        if(pHair>.0) {
          // Sweep irregular locks down the back of the skull. Use rest
          // position so strands follow the rig and fade before aliasing.
          float h=vRest.y-uAnchor.z;
          float side=smoothstep(.033,.099,abs(vRest.x));
          float u=vRest.x-sign(vRest.x)*vRest.z*side*.52;
          u+=.0038*sin(26.*h+61.*u)+.0026*sin(16.*h-106.*u)+.019*h;
          float rate=fwidth(u);
          float lock=.096*sin(582.*u+2.56*sin(212.*u+11.*h))
            +.109*sin(351.*u-2.65*sin(93.*u+18.*h));
          float thread=.135*sin(1847.*u+1.77*sin(916.*u))
            +.107*sin(2713.*u-7.*h);
          float root=smoothstep(.03,.116,h);
          float crown=smoothstep(.048,.118,h);
          float parting=abs(vRest.x-.014+vRest.z*.096);
          float part=(1.-smoothstep(.0003,.004+rate,parting))*crown;
          float lowlight=sin(136.*u+2.4*sin(h*13.+u*56.));
          c*=.82-.29*root-.28*part+.124*lowlight+lock*(1.-smoothstep(.0014,.0053,rate))
             +thread*(1.-smoothstep(.00043,.0015,rate));
          c*=mix(vec3(1.),vec3(.86,.79,.68),root);
          // Broken highlights follow the locks instead of the skull.
          float streak=sin(963.*u+7.*h+sin(u*216.));
          c*=1.+.155*streak*(1.-smoothstep(.0008,.0039,rate));
          pRough=.56+.10*lowlight+.08*root;
        }
        if(P<.5 && vCov==0.) {
          float throat=uAnchor.w-vRest.y;
          c*=1.-.28*smoothstep(.034,.069,throat)*(1.-smoothstep(.091,.16,throat))
            *(1.-smoothstep(.045,.087,abs(vRest.x)));
        }
        // Cloth self-shadow along the seam, underarms and waist.
        if (P>.5 && P<2.5) {
          float y=vRest.y-uJ.y;
          float waist=1.-smoothstep(.015,.094,abs(y+.55));
          float armpit=1.-smoothstep(.02,.127,length(vec2(abs(vRest.x)-.156,y+.15)));
          float fold=sin(y*112.+sin(vRest.x*24.)*3.+vRest.z*17.);
          c*=1.-.27*armpit-waist*(.144+.067*fold);
        }
        diffuseColor.rgb = max(c, 0.); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pRough;')
      .replace('#include <normal_fragment_maps>', `if (dot(pN, pN) > 1e-5) { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vPU), s1 = dFdy(vPU); vec3 q1p = cross(q1, normal), q0p = cross(normal, q0); vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y; float dt = max(dot(T, T), dot(B, B)); float sc = dt == 0. ? 0. : inversesqrt(dt); normal = normalize(normal + (T * pN.x - B * pN.y) * sc * faceDirection); }`)
      // light carried under the skin: a soft red spill past the shadow edge
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
        vec3 site=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
        // Warm light in Dallas Hall comes from the gallery and high windows.
        vec2 hall=abs(site.xz-vec2(-14.9,21.6));
        if(site.y>.6 && site.y<11. && ((hall.x<9.6 && site.z>13.5 && site.z<31.8) ||
          (hall.x<6.27 && site.z>3.23 && site.z<13.6) || (hall.x<30. && hall.y<5.62))) {
          float fade=smoothstep(0.,1.6,31.8-site.z);
          vec3 n=(vec4(normal,0.)*viewMatrix).xyz;
          vec3 bounce=vec3(1.,.88,.73)*(.49+.22*n.y)+vec3(.72,.82,1.)*.54*max(0.,dot(n,vec3(-.5,.59,.63)));
          reflectedLight.directDiffuse*=1.-.94*fade;
          reflectedLight.directSpecular*=1.-.9*fade;
          reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,bounce*diffuseColor.rgb,fade);
          reflectedLight.indirectSpecular*=1.-.69*fade;
        }
        if(site.x>83. && site.x<108.5 && abs(site.z-351.)<20.9 && site.y<3.2) {
          vec3 n=(vec4(normal,0.)*viewMatrix).xyz;
          reflectedLight.directDiffuse*=.18;
          reflectedLight.indirectDiffuse=reflectedLight.indirectDiffuse*.46+diffuseColor.rgb*
            (vec3(1.,.847,.741)*(.45+.20*n.y)+vec3(.86,.93,1.)*.42*max(0.,-.87*n.x+.46*n.y));
          reflectedLight.indirectSpecular*=.32;
        }
        if(site.y< -8. && site.x>49. && site.x<102. && site.z>293. && site.z<330.){
          // Blend along the stairwell so clothes and faces enter the
          // warm bounce together, including across the landing.
          float indoor=smoothstep(8.,11.,-site.y)*smoothstep(0.,4.,330.-site.z);
          vec3 n=(vec4(normal,0.)*viewMatrix).xyz;
          reflectedLight.directDiffuse*=1.-indoor;
          vec3 bounce=diffuseColor.rgb*vec3(1.,.895,.81)*(.49+.19*n.y+.34*max(0.,dot(n,vec3(.59,.54,-.6)))+.19*max(0.,dot(n,vec3(-.71,.68,.19))));
          bounce+=diffuseColor.rgb*vec3(.084,.119,.177)*max(.0,-n.z);
          reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,bounce,indoor);
          reflectedLight.indirectSpecular*=1.-.78*indoor;
          reflectedLight.directSpecular*=1.-.96*indoor;
        }
        // Diffuse sky fill and warm bounce in the eye sockets. The
        // photographic detail already carries some occlusion of its own.
        float skylight=clamp(directionalLights[0].color.g*.57,0.,1.);
        reflectedLight.indirectDiffuse+=skylight*(pFace*diffuseColor.rgb*vec3(.14,.114,.093)
          +pEye*(diffuseColor.rgb*.285+vec3(.012,.013,.017)));
        reflectedLight.directSpecular*=1.-.38*pFace;
        { float edge = pow(1. - clamp(dot(normal, normalize(vViewPosition)),0.,1.), 3.);
          reflectedLight.indirectDiffuse += (min(diffuseColor.rgb,vec3(.40)) * .069 + vec3(.006,.009,.016)*edge) * min(1.,directionalLights[0].color.r);
          float w = dot(normal, directionalLights[0].direction); reflectedLight.directDiffuse += pSkin * diffuseColor.rgb * directionalLights[0].color * vec3(.20, .055, .03) * smoothstep(-.35, .05, w) * (1. - smoothstep(.05, .45, w)) * .105; }
#endif`);
  };
  m.customProgramCacheKey = () => 'person3';
  return m;
}

const REDS = new Set(['#c8102e', '#354ca1', '#f4f4f0', '#1d1f24', '#9aa1a8']);
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };

/** A person (or the Spider-Mustang). Origin at the feet, facing +z. look: { suit, shirt, pants, skin, hair, hairStyle, hat, backpack }. */
export function makePerson(look, deferMesh = false) {
  const suit = look.suit || 'student', hero = suit === 'spidey' || suit === 'stealth';
  const r = (k) => hash(k + JSON.stringify(look));
  const skinI = ['#f3d2b8', '#e5b590', '#c68b62', '#9a6440', '#6b4129'].indexOf(look.skin);
  const sx = hero ? 'm' : look.hairStyle === 'long' || look.hairStyle === 'bun' ? 'f' : 'm';
  const eth = hero ? 0 : skinI >= 3 ? 2 : skinI === 2 ? 1 : skinI === 1 && r('e') < 0.4 ? 1 : 0;
  const tint = [[1.03, 1.0, 0.98], [0.97, 0.93, 0.88], [0.80, 0.68, 0.58], [1.75, 1.62, 1.5], [1.12, 1.05, 1.0]][Math.max(0, skinI)];
  const shorts = ['#c9b48d', '#7a7d82', '#e9e4d8', '#2b3a5c'].includes(look.pants);
  const outfit = hero ? 'suit' : sx === 'm' ? (shorts && r('s') < 0.65 ? 'shorts' : r('o') < 0.72 ? 'tee' : 'long') : (shorts && r('s') < 0.7 ? 'shorts' : 'tee');
  const hair = sx === 'f' ? (look.hairStyle === 'bun' ? 'ponytail01' : r('h') < 0.62 ? 'long01' : 'bob02') : look.hairStyle === 'buzz' ? (eth === 2 ? 'buzz' : 'short04') : (r('h') < 0.55 ? 'short01' : 'short02');
  const hat = look.hat || 'none', bag = !hero && !!look.backpack;
  const printBox = sx === 'm' ? [1.295, 0.215, 0.1075, 0] : [1.160, 0.175, 0.0875, 0]; // height, width and depth of the chest print
  const bags = ['#27374a','#893534','#36564f','#232323','#927245','#426d87'];
  const L = { portrait:portrait(sx,eth,skinI,r), bag: bags[Math.floor(r('pack')*bags.length)], hasHair: hair !== 'buzz', wear: hero ? 0 : outfit === 'shorts' ? 2 : 1, tint, printBox, shirt: look.shirt, pants: look.pants, hair: look.hair, denim: look.pants === '#2b3a5c' ? 0.95 : 0.42,
    print: look.shirt === '#f4f4f0' || look.shirt === '#9aa1a8' ? '#c8102e' : '#f2f0ea', printOn: REDS.has(look.shirt) && r('p') < 0.62 ? 1 : 0,
    hatC: hat === 'cowboy' ? '#bda27a' : hat === 'cap' ? (r('c') < 0.45 ? '#a01525' : r('c') < 0.7 ? '#27365f' : '#d8d2c4') : hat === 'beanie' ? ['#2c3b66', '#8f1a26', '#3c3f45', '#d5cdbd', '#2f4a38'][Math.floor(r('b') * 5)] : look.shirt === '#1d1f24' ? '#33477f' : '#23252b', hat2: hat === 'cowboy' ? '#4a3020' : hat === 'beanie' ? ['#8f1a26', '#e0d9ca', '#55585f', '#a5876a', '#24382c'][Math.floor(r('b') * 5)] : '#15161a' };
  if (suit === 'spidey') Object.assign(L, { shirt: '#b5101f', pants: '#17398c', trim: '#0b0a0d', trim2: '#08080a' });
  if (suit === 'stealth') Object.assign(L, { shirt: '#16181e', pants: '#23262e', trim: '#4a4f5c', trim2: '#e6e9ee' });

  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const J = pack.joints[sx], P = { spine: 'hips', neck: 'spine', head: 'neck', armL: 'spine', foreL: 'armL', handL: 'foreL', armR: 'spine', foreR: 'armR', handR: 'foreR', legL: 'hips', shinL: 'legL', footL: 'shinL', legR: 'hips', shinR: 'legR', footR: 'shinR' };
  const B = {}, inv = [];
  const bones = pack.bones.map((n) => { const b = new THREE.Bone(); b.name = n; B[n] = b; inv.push(new THREE.Matrix4().makeTranslation(-J[n][0], -J[n][1], -J[n][2])); return b; });
  for (const n of pack.bones) { const p = P[n], a = J[n], q = p ? J[p] : [0, 0, 0]; B[n].position.set(a[0] - q[0], a[1] - q[1], a[2] - q[2]); (p ? B[p] : body).add(B[n]); }
  const phone = !hero && !look.studying && r('f') < 0.18;
  // Keep the animated rig and outfit, but only assemble the packed parts
  // for students in drawing range. Selection runs before render-list creation.
  const assemble = () => build(sx, eth, outfit, hair, hat, bag, phone);
  let lods = deferMesh ? null : assemble();
  const mesh = new THREE.SkinnedMesh(lods?.[0], material(sx, eth, L));
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,.95,0),1.5);
  mesh.boundingBox = new THREE.Box3(new THREE.Vector3(-1,-.4,-1),new THREE.Vector3(1,2.3,1));
  mesh.castShadow = mesh.receiveShadow = true;
  body.add(mesh); mesh.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4());
  let level = deferMesh ? -1 : 0; const wp = new THREE.Vector3();
  const selectDetail = (cam, position) => {
    if (!cam.isPerspectiveCamera || cam.userData.reflection) return;
    const d = position.distanceTo(cam.position) * Math.tan((cam.fov * Math.PI) / 360) / 0.577;
    const compact = deferMesh && COMPACT;
    const l = d < (compact ? 7 : 11) + (level === 0 ? 1.5 : 0) ? 0 :
      d < (compact ? 20 : 38) + (level === 1 ? 4 : 0) ? 1 : 2;
    lods ??= assemble();
    if (l !== level) { level = l; mesh.geometry = lods[l]; }
  };
  const size = hero ? 1 : 0.955 + r('z') * 0.085; body.scale.setScalar(size);
  mesh.onBeforeRender = (_, __, cam) => selectDetail(cam, wp.setFromMatrixPosition(mesh.matrixWorld));
  g.userData = { ...B, body, mesh, J, selectDetail, phase: Math.random() * 6, riding: false, pose: 'walk', swingHand: 1, steerLean: 0, idle: Math.random() * 40, style: r('w'), phone };
  return g;
}

export function disposePerson(p) { p.userData.mesh?.material.dispose(); p.userData.mesh?.skeleton.dispose(); }

export { animatePerson, cheer } from './animation.js';
