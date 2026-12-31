import * as THREE from 'three';
import { COMPACT, LITE } from './lite.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from './world.js';
import { scan } from './pbr.js';

// Campus trees. Each shape is grown once (trunk, limbs reaching for a set of foliage clumps, leaf sprays baked from
// scanned twigs), then instanced at every lidar-measured position. Past `nearR` a tree dissolves into an impostor baked
// at load time from that very same tree, so the background is made of the same trees as the foreground.

const V3 = THREE.Vector3;
export const treeUniforms = { uWind: { value: 0 }, uCam: { value: new V3() }, uNear: { value: 85 }, uFade: { value: LITE ? 11 : 18 } };

/** Shapes, with the size each is grown at: crown radius r, height h (metres). */
const SHAPES = [
  { r: 2.6, h: 6.2, clumps: 30, cards: 34, size: 0.56, base: 0.34, limbs: 4, seed: 11 },
  { r: 4.6, h: 9.0, clumps: 40, cards: 38, size: 0.70, base: 0.213, limbs: 5, seed: 23 },
  { r: 4.6, h: 10.5, clumps: 42, cards: 38, size: 0.70, base: 0.348, limbs: 5, seed: 37 },
  { r: 7.6, h: 11.5, clumps: 76, cards: 46, size: 0.86, base: 0.22, limbs: 6, seed: 5 },
  { r: 7.6, h: 13.5, clumps: 80, cards: 46, size: 0.86, base: 0.24, limbs: 7, seed: 71 },
  // crape myrtle: a vase of bare, muscular stems under a cloud of bloom
  { r: 2.3, h: 5.2, clumps: 26, cards: 20, size: 0.46, base: 0.05, limbs: 6, seed: 19, myrtle: true },
];

function tube(path, radii, sides, uvV0 = 0) {
  const pos = [], nrm = [], uv = [], idx = [];
  const t = new V3(), a = new V3(), b = new V3(), up = new V3(0.13, 0.05, 1).normalize();
  let v = uvV0;
  path.forEach((p, i) => {
    t.subVectors(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]).normalize();
    a.crossVectors(t, up).normalize(); b.crossVectors(t, a);
    if (i) v += p.distanceTo(path[i - 1]);
    for (let k = 0; k <= sides; k++) {
      const th = (k / sides) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
      const f = typeof radii[i] === 'function' ? radii[i](th) : radii[i];
      const n = new V3().addScaledVector(a, c).addScaledVector(b, s);
      pos.push(p.x + n.x * f, p.y + n.y * f, p.z + n.z * f); nrm.push(n.x, n.y, n.z);
      uv.push((k / sides) * Math.max(1, Math.round(6.28 * (typeof radii[0] === 'function' ? 0.35 : radii[0]) * 1.3)), v * 0.8);
      if (i && k) { const w = sides + 1, q = i * w + k; idx.push(q - w - 1, q - w, q - 1, q - w, q, q - 1); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const bez = (p0, p1, p2, n) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, q = 1 - t;
  return new V3(q * q * p0.x + 2 * q * t * p1.x + t * t * p2.x, q * q * p0.y + 2 * q * t * p1.y + t * t * p2.y, q * q * p0.z + 2 * q * t * p1.z + t * t * p2.z);
});

/** Grow one tree in metres, then normalise so instances scale it by (crown radius, height, crown radius). */
function grow(S) {
  const R = rng(S.seed * 7919 + 13), { r, h } = S;
  const parts = [];
  const j = (k) => (R() - 0.5) * 2 * k;
  const My = S.myrtle;
  // trunk: flared, slightly leaning, buttressed root collar
  const fork = new V3(j(.088*r), h * S.base, j(.075*r)), tr = My ? 0.085 : 0.062 * r + 0.06;
  const flare = (k) => (th) => tr * (1 + k * (0.55 + 0.45 * Math.cos(th * 5 + S.seed)));
  if (!My) parts.push(tube([new V3(0, -0.5, 0), new V3(0, 0.05, 0), new V3(j(0.04), 0.35, j(0.04)), new V3(fork.x * 0.4, h * S.base * 0.55, fork.z * 0.4), fork.clone().setY(h * S.base * 1.04)],
    [flare(1.1), flare(0.75), flare(0.22), tr * 0.92, tr * 0.98], 12));
  if (!My) {
    // The root flare breaks into individual buttresses, buried at the tips.
    // A separate seed keeps the crown silhouette independent of this detail.
    const rootR = rng(S.seed * 2797);
    for (let i = 0; i < 6; i++) {
      const angle = (i + rootR()*.55)*Math.PI/3;
      const root = (length, y, turn) => new V3(Math.cos(angle+turn)*tr*length,y,Math.sin(angle+turn)*tr*length);
      parts.push(tube([root(.57,.42,0),root(1,.15,.02),root(1.68,.003,.14),
        root(2.37+rootR()*.5,-.135,.26),root(3.1,-.5,.2)],
        [tr*.37,tr*.42,tr*.26,tr*.11,tr*.03],7));
    }
  }
  // foliage clumps spread over a broad dome, irregular, with a flat-ish underside
  const cy = h * (My ? 0.70 : 0.60), ry = h * (My ? 0.30 : 0.40), clumps = [];
  for (let i = 0; i < S.clumps; i++) {
    const u = 1 - (i + 0.5) / S.clumps * 1.42, a = i * 2.39996 + j(0.35), s = Math.sqrt(Math.max(0, 1 - u * u));
    const lob = 1 + 0.13 * Math.sin(a * 2 + S.seed) + 0.09 * Math.sin(a * 3.1 + u * 4 + S.seed * 2);
    const d = (0.70 + j(0.113)) * lob;
    clumps.push({ c: new V3(Math.cos(a) * s * r * d, cy + ry * .107 * Math.sin(a*2. + S.seed) * s + u * ry * (0.76 + j(0.1)) * (u < 0 ? 0.72 : 1), Math.sin(a) * s * r * d), k: r * (0.27 + R() * 0.10) });
  }
  // limbs sweep out and up; every clump hangs off its nearest limb
  const limbs = [];
  for (let i = 0; i < S.limbs; i++) {
    const a = (i / S.limbs) * Math.PI * 2 + j(0.3) + S.seed, reach = r * (My ? 0.34 + R() * 0.2 : 0.42 + R() * 0.2), top = h * (My ? 0.60 + R() * 0.1 : 0.55 + R() * 0.16);
    const end = new V3(Math.cos(a) * reach, top, Math.sin(a) * reach);
    const mid = new V3(Math.cos(a + j(0.3)) * reach * 0.62, h * (S.base + 0.06) + (top - h * S.base) * 0.30, Math.sin(a + j(0.3)) * reach * 0.62);
    if (My) mid.set(Math.cos(a) * reach * 0.42, top * 0.5, Math.sin(a) * reach * 0.42);
    // Stagger branch collars down the main stem. Interpolate the lean
    // as well as height so the low boughs stay attached to the trunk.
    const f=.96-.31*(i%3)/2;
    const collar=fork.clone().multiplyScalar(f);
    if(!My) mid.y+=h*(.055*Math.sin(i*4.4+S.seed)-.039);
    const path = bez(My ? new V3(Math.cos(a) * 0.12, -0.15, Math.sin(a) * 0.12) : collar, mid, end, 7);
    path.forEach((p, k) => { if (k > 1 && k < 7) { p.x += j(0.10); p.y += j(0.10); p.z += j(0.10); } });
    parts.push(tube(path, path.map((_, k) => tr * (My ? 0.66 - 0.36 * (k / 7) : 0.62 - 0.44 * (k / 7))), 7));
    limbs.push(path);
  }
  for (const c of clumps) {
    let best = null, bd = 1e9;
    for (const L of limbs) for (let k = 2; k < L.length; k++) { const d = L[k].distanceTo(c.c) + (k < (My ? 6 : 4) ? (My ? 2 : 0.5) : 0); if (d < bd) { bd = d; best = [L, k]; } }
    const from = best[0][best[1]], rad = tr * (0.62 - 0.44 * (best[1] / 7)) * 0.62;
    const mid = from.clone().lerp(c.c, 0.5).add(new V3(j(0.35), 0.12 * bd * (0.4 + R()), j(0.35)));
    const path = bez(from, mid, c.c, 5);
    parts.push(tube(path, path.map((_, k) => Math.max(0.012, rad * (1 - 0.82 * (k / 5)))), 5));
    for (let q = 0; q < 3; q++) { // twigs fanning into the leaves
      const s = path[3 + (q % 2)], e = c.c.clone().add(new V3(j(1), 0.2 + R() * 0.7, j(1)).multiplyScalar(c.k * 0.8));
      parts.push(tube(bez(s, s.clone().lerp(e, 0.5).add(new V3(j(0.15), 0.1, j(0.15))), e, 3), [0.022, 0.017, 0.012, 0.006], 3));
    }
  }
  const wood = mergeGeometries(parts);
  // leaf sprays
  const C = [], O = [], N = [], U = [], K = [], I = [];
  const d = new V3(), up = new V3(), f = new V3(), side = new V3(), n = new V3(), tmp = new V3();
  for (const c of clumps) {
    const outward = tmp.copy(c.c).setY((c.c.y - cy) * 1.1 + 0.4).normalize().clone();
    for (let q = 0; q < S.cards; q++) {
      d.set(j(1), j(1) * 0.8 + 0.18, j(1)).normalize();
      const at = c.c.clone().addScaledVector(d, c.k * (0.18 + 0.72 * Math.cbrt(R())) * 0.92);
      up.copy(d).multiplyScalar(0.8).addScaledVector(outward, 0.7).add(new V3(j(0.5), j(0.35) - 0.05, j(0.5))).normalize();
      f.set(j(1), 0.35 + R() * 0.9, j(1)); side.crossVectors(up, f).normalize(); f.crossVectors(side, up).normalize();
      const s = S.size * (0.8 + R() * 0.45), cell = Math.floor(R() * 4), flip = R() < 0.5 ? 1 : 0;
      const uu = (cell % 2) * 0.5, vv = (cell >> 1) * 0.5, droop = 0.10 + R() * 0.16;
      const b0 = C.length / 3;
      // position of this spray inside the crown -> how much sky it sees
      const rel = Math.hypot(at.x / r, (at.y - cy) / ry, at.z / r), inC = at.clone().sub(c.c).length() / c.k;
      const sky = THREE.MathUtils.clamp((at.y - (cy - ry)) / (2 * ry), 0, 1);
      // Estimate how much of the upper hemisphere is blocked by neighbouring
      // bunches. Bake this per twig, so the same pockets survive the LOD swap.
      let cover = 0;
      for (const other of clumps) {
        const dy = other.c.y - at.y;
        if (other === c || dy <= 0) continue;
        const dx = other.c.x - at.x, dz = other.c.z - at.z;
        const d2 = dx*dx + dy*dy + dz*dz + .001;
        cover += Math.min(1, other.k * other.k / d2) * dy / Math.sqrt(d2);
      }
      const exposure = .54 + .65 * Math.exp(-.39 * cover);
      const ao = exposure * (0.34 + 0.66 * THREE.MathUtils.smoothstep(rel, 0.25, 0.95)) * (0.62 + 0.38 * sky) * (0.72 + 0.28 * Math.min(1, inC)) * (0.95 + R() * 0.10);
      for (let row = 0; row < 2; row++) for (let col = 0; col < 2; col++) {
        const t = row, w = col - 0.5;
        const o = new V3().addScaledVector(side, w * s).addScaledVector(up, (t - 0.18) * s).addScaledVector(f, -droop * s * t * t);
        const p = at.clone().add(o);
        n.copy(p).sub(c.c).normalize().multiplyScalar(0.55).addScaledVector(tmp.set(p.x / r, (p.y - cy) / ry, p.z / r).normalize(), 1.0).addScaledVector(f, 0.18).normalize();
        C.push(at.x / r, at.y / h, at.z / r); O.push(o.x, o.y, o.z); N.push(n.x, n.y, n.z);
        U.push(uu + 0.5 * (flip ? 1 - col : col), vv + 0.5 * t); K.push(ao * (.91 + .14 * sky), ao, ao * (1.12 - .18 * sky));
      }
      I.push(b0, b0 + 1, b0 + 2, b0 + 1, b0 + 3, b0 + 2);
    }
    if (My) for (let q = 0; q < 40; q++) { // panicles crowd the outside of each clump; blue < 0 marks a bloom card
      d.set(j(1), j(0.7) + 0.35, j(1)).addScaledVector(outward, 0.9).normalize(); if (d.y < -0.35) continue;
      const at = c.c.clone().addScaledVector(d, c.k * (0.62 + R() * 0.62)), s = 0.100 + R() * 0.136, cell = R() < 0.5 ? 0 : 0.5, sky = THREE.MathUtils.clamp((at.y - (cy - ry)) / (2 * ry), 0, 1), ao = (0.45 + 0.55 * sky) * (0.60 + R() * 0.6);
      up.copy(d).add(new V3(j(0.3), 0.45, j(0.3))).normalize();
      for (let w = 0; w < 2; w++) { // two crossed cards read as a solid cone from any side
        f.set(j(1), j(0.3), j(1)); if (w) f.copy(side); side.crossVectors(up, f).normalize(); const b0 = C.length / 3;
        for (const [a, t] of [[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 1]]) { const o = new V3().addScaledVector(side, a * s).addScaledVector(up, (t - 0.25) * s); C.push(at.x / r, at.y / h, at.z / r); O.push(o.x, o.y, o.z); n.copy(d).addScaledVector(side, a * 1.6).addScaledVector(up, t * 0.8).normalize(); N.push(n.x, n.y, n.z); U.push(cell + (a + 0.5) * 0.5, t); K.push(ao, ao, -1); }
        I.push(b0, b0 + 1, b0 + 2, b0 + 1, b0 + 3, b0 + 2);
      }
    }
  }
  const leaf = new THREE.BufferGeometry();
  leaf.setAttribute('position', new THREE.Float32BufferAttribute(O, 3)); // metres from the spray's anchor
  leaf.setAttribute('aC', new THREE.Float32BufferAttribute(C, 3)); // anchor, normalised
  leaf.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  leaf.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  leaf.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
  leaf.setIndex(I);
  wood.scale(1 / r, 1 / h, 1 / r);
  return { wood, leaf, S };
}

const BLOOM = 'vec3(.60, .20, .30)';
const uBloom = { value: 1 }; // crape myrtles: 1 in flower, 0 in leaf
// Use one metric on CPU and GPU. Large crowns remain geometry longer,
// especially with a narrow lens. Small trees leave the near batch sooner.
const FADE_V = 'float crownScale(float r,float h) { return clamp(.39 + .062*r + .036*h,.77,1.55); } uniform vec3 uCam; uniform float uNear, uFade; varying float vFade;\n';

function patchLeafVertex(sh, shadow = false) {
  Object.assign(sh.uniforms, treeUniforms);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aC; uniform float uWind;\n' + FADE_V)
    .replace('#include <begin_vertex>', `
      vec3 iS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vec3 iP = instanceMatrix[3].xyz;
      vec3 off = position; float ph = uWind * 1.15 + iP.x * .31 + iP.z * .23;
      float gust = .55 + .45 * sin(uWind * .37 + iP.x * .02 + iP.z * .03);
      off += vec3(sin(ph + aC.y * 7. + aC.x * 3.), .5 * sin(ph * 1.7 + aC.x * 9.), cos(ph * .83 + aC.z * 5.)) * .035 * gust;
      off += vec3(sin(uWind * 4.1 + position.x * 5. + aC.z * 40.), sin(uWind * 5.3 + position.z * 5. + aC.x * 40.), 0.) * .008 * gust * length(position);
      vec3 transformed = aC + off / iS;
      vFade = 1. - smoothstep(uNear, uNear + uFade, distance(iP.xz, uCam.xz)/crownScale(iS.x,iS.y));
      ${shadow ? '' : 'transformed = mix(aC, transformed, clamp((vFade - fract(sin(dot(aC, vec3(127.1, 311.7, 74.7))) * 43758.5) * .75) / .25, 0., 1.));'}`);
}

function leafMaterials() {
  const map = scan('leafD');
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.75, metalness: 0 });
  m.userData.noAO = true;
  m.onBeforeCompile = (sh) => {
    patchLeafVertex(sh);
    sh.uniforms.tLN = { value: scan('leafN') }; sh.uniforms.tBl = { value: scan('bloomD') }; sh.uniforms.uBloom = uBloom;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade; uniform sampler2D tLN, tBl; uniform float uBloom; bool isBloom;\n')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'))
      .replace('#include <map_fragment>', `diffuseColor *= texture2D(map, vMapUv, -.66 + .58 * smoothstep(14., 48., length(vViewPosition))); // keep the gaps between leaves instead of blurring them shut
        isBloom = vColor.b < 0. && uBloom > .5; if (isBloom) { vec4 b = texture2D(tBl, vMapUv); diffuseColor = vec4(${BLOOM} * (.25 + .95 * b.r), b.a); }
        vec2 lt = vMapUv * vec2(textureSize(map, 0));
        diffuseColor.a *= 1. + (isBloom ? .085 : .06) * max(0., .5 * log2(max(dot(dFdx(lt), dFdx(lt)), dot(dFdy(lt), dFdy(lt)))));
        vec3 fcN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
        diffuseColor.a *= smoothstep(.16, .46, abs(dot(fcN, normalize(vViewPosition)))); // edge-on sprays melt away`)
      .replace('#include <color_fragment>', 'if (!isBloom) { float lg = dot(diffuseColor.rgb, vec3(.33)); diffuseColor.rgb = mix(vec3(lg), diffuseColor.rgb, .74) * vec3(.54, .85, .72); } diffuseColor.rgb *= isBloom ? vec3(vColor.r) : vColor.b < 0. ? vec3(vColor.r) * vec3(.9, 1., .75) : vColor;')
      .replace('#include <normal_fragment_maps>', `if (!isBloom) { vec3 lnT = texture2D(tLN, vMapUv).xyz * 2. - 1.; normal = normalize(normal + vec3(lnT.xy, 0.) * .5); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          vec3 lv = normalize(vViewPosition);
          float through = pow(clamp(dot(lv, -directionalLights[0].direction) * .5 + .5, 0., 1.), 2.2);
          float rim = pow(1. - abs(dot(normal, lv)), 2.) * max(0., dot(normal, directionalLights[0].direction) * .5 + .5);
          reflectedLight.indirectSpecular *= .25; reflectedLight.directSpecular *= .35; reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.06, 1.02, .44) * (.022 + .24 * through + .12 * rim);
        #endif`);
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.42, side: THREE.DoubleSide });
  depth.onBeforeCompile = (sh) => {
    patchLeafVertex(sh, true);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <map_fragment>', '#include <map_fragment>\nif (vFade < .5) discard;');
  };
  return { m, depth };
}

export function barkMaterial(color = '#ffffff') {
  const m = new THREE.MeshStandardMaterial({ color, map: scan('barkD'), normalMap: scan('barkN'), normalScale: new THREE.Vector2(1.6, 1.6), roughness: 0.95 });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat bl = dot(diffuseColor.rgb, vec3(.33)); diffuseColor.rgb = mix(vec3(bl), diffuseColor.rgb, .35) * vec3(1.02, .95, .87);')
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale; mapN.z = 1.;'));
  };
  return m;
}
function woodMaterial(tan = false) {
  const m = barkMaterial(), base = m.onBeforeCompile;
  m.onBeforeCompile = (sh) => {
    base(sh);
    Object.assign(sh.uniforms, treeUniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + FADE_V)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = 1. - smoothstep(uNear, uNear + uFade, distance(instanceMatrix[3].xz, uCam.xz)/crownScale(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz)));');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;\n')
      .replace('#include <map_fragment>', '#include <map_fragment>\nif (vFade < .25) discard; ' + (tan ? 'diffuseColor.rgb = mix(vec3(.36, .26, .185), vec3(.50, .42, .33), smoothstep(.25, .7, dot(diffuseColor.rgb, vec3(1.2))));' : 'diffuseColor.rgb *= .62;'));
  };
  if (tan) { m.normalScale.set(0.25, 0.25); m.roughness = 0.7; m.customProgramCacheKey = () => 'tanwood'; }
  return m;
}

// ---- impostors ----
const AZ = 8, EL = [0.01, 0.85], TILE = COMPACT ? 96 : 192;
/** Half extents of the framing used for a tree of radius r / height h seen from elevation e. */
const HW = 1.34, half = (r, h, e) => [HW * r, 0.62 * h * Math.cos(e) + HW * r * Math.sin(e)], MID = 0.55;

// Reuse the same index and vertex buffers as the full trees, even on
// seasonal rebakes after the phone has released its CPU copies. Each
// instance writes a different azimuth/elevation into one atlas tile.
function atlasGeometry(source, views) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = source.index;
  if (!source.boundingSphere) source.computeBoundingSphere();
  geometry.boundingSphere = source.boundingSphere;
  for (const [name, attr] of Object.entries(source.attributes)) geometry.setAttribute(name, attr);
  geometry.setAttribute('atlasView', views);
  geometry.instanceCount = views.count;
  return geometry;
}

function bakeImpostors(renderer, shapes, bare = false) {
  const W = AZ * TILE, H = shapes.length * EL.length * TILE;
  const rt = new THREE.WebGLRenderTarget(W, H, { count: 2, samples: COMPACT ? 0 : 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: COMPACT ? 1 : 4 });
  const saved = { rt: renderer.getRenderTarget(), auto: renderer.autoClear, tm: renderer.toneMapping, cc: renderer.getClearColor(new THREE.Color()), ca: renderer.getClearAlpha(), sh: renderer.shadowMap.enabled };
  renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -40, 80), scene = new THREE.Scene();
  const vs = (leaf) => `attribute mat4 atlasView; uniform float row; varying vec2 localClip;
    ${leaf ? 'attribute vec3 aC;' : ''} uniform vec3 S; varying vec2 u; varying vec3 n; varying float k, bl; void main(){ u = uv; bl = ${leaf ? 'step(color.b, 0.)' : '0.'}; n = normal; k = ${leaf ? 'color.g * (.78 + .35 * smoothstep(.28, .88, aC.y))' : '1.'};
      vec3 p = ${leaf ? 'aC * S + position' : 'position * S'}; vec4 clip = atlasView * vec4(p, 1.);
      localClip = clip.xy;
      vec2 tile = vec2(gl_InstanceID % ${AZ}, gl_InstanceID / ${AZ}) + vec2(0., row);
      clip.xy = (clip.xy + 1. + tile * 2.) / vec2(${AZ}., ${shapes.length * EL.length}.) - 1.;
      gl_Position = clip; }`;
  const mat = (leaf) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexColors: leaf, uniforms: { row: { value: 0 }, S: { value: new V3() }, t: { value: scan(leaf ? 'leafD' : 'barkD') }, tB: { value: scan('bloomD') }, uBloom }, vertexShader: vs(leaf),
    fragmentShader: `layout(location=1) out vec4 normalPixel; varying vec2 localClip;
    uniform float uBloom; uniform sampler2D t, tB; varying vec2 u; varying vec3 n; varying float k, bl; void main(){ vec4 c = texture2D(t, u); if (any(greaterThan(abs(localClip), vec2(1.)))) discard; if (bl > .5 && uBloom > .5) { vec4 b = texture2D(tB, u); c = vec4(${BLOOM} * (.25 + .95 * b.r), b.a); } ${leaf ? 'if (c.a < .4) discard;' : 'c.rgb *= .5;'}
      normalPixel = vec4(normalize(n) * .5 + .5, 1.);
      gl_FragColor = vec4(${leaf ? 'sqrt((bl > .5 && uBloom > .5 ? c.rgb : mix(vec3(dot(c.rgb, vec3(.33))), c.rgb, .74) * vec3(.54, .85, .72)) * k)' : 'sqrt(c.rgb * k)'}, 1.); }` });
  // WebGL 2 writes albedo and normals in one traversal of the canopy.
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear();
  shapes.forEach((sh, si) => {
    const { r, h } = sh.S, lm = mat(true), wm = mat(false);
    lm.uniforms.S.value.set(r, h, r); wm.uniforms.S.value.set(r, h, r);
    lm.uniforms.row.value = wm.uniforms.row.value = si * EL.length;
    if (!sh.atlas) {
      const views = new THREE.InstancedBufferAttribute(new Float32Array(EL.length * AZ * 16), 16);
      const matrix = new THREE.Matrix4();
      EL.forEach((e, ei) => {
        const [hw, hh] = half(r, h, e);
        cam.left = -hw; cam.right = hw; cam.top = hh; cam.bottom = -hh; cam.updateProjectionMatrix();
        for (let k = 0; k < AZ; k++) {
          const az = (k / AZ) * Math.PI * 2, d = new V3(Math.sin(az) * Math.cos(e), Math.sin(e), Math.cos(az) * Math.cos(e));
          cam.position.copy(d).multiplyScalar(20).add(new V3(0, h * MID, 0)); cam.up.set(0, 1, 0); cam.lookAt(0, h * MID, 0); cam.updateMatrixWorld();
          matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).toArray(views.array, (ei * AZ + k) * 16);
        }
      });
      sh.atlas = { leaf: atlasGeometry(sh.leaf, views), wood: atlasGeometry(sh.wood, views) };
    }
    const a = new THREE.Mesh(sh.atlas.leaf, lm), b = new THREE.Mesh(sh.atlas.wood, wm);
    a.frustumCulled = b.frustumCulled = false;
    a.visible = !(bare && sh.S.myrtle);
    scene.add(a, b);
  });
  renderer.render(scene, cam);
  for (const mesh of scene.children) mesh.material.dispose();
  renderer.setRenderTarget(saved.rt); renderer.autoClear = saved.auto; renderer.toneMapping = saved.tm; renderer.setClearColor(saved.cc, saved.ca);
  return rt;
}

function impostorMaterials(uni, nShapes) {
  const vert = (sh) => {
    Object.assign(sh.uniforms, treeUniforms, uni);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform float uWind; uniform bool uMirrorTrees; attribute vec3 iP; attribute vec4 iQ; attribute vec3 iC; ${FADE_V} varying vec2 vQ; varying vec4 vFr; varying vec3 vIC; varying float vEl; varying vec2 vYaw;`)
      .replace('#include <begin_vertex>', `
        vec3 mid = iP + vec3(0., iQ.y * ${MID.toFixed(3)}, 0.);
        vec3 dv = cameraPosition - mid; float el = clamp(atan(dv.y, length(dv.xz)), -.1, 1.45), az = atan(dv.x, dv.z);
        vec3 dn = vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el)), rt = vec3(cos(az), 0., -sin(az)), upv = cross(dn, rt);
        vec2 hs = vec2(${HW.toFixed(3)} * iQ.x, .62 * iQ.y * cos(el) + ${HW.toFixed(3)} * iQ.x * sin(max(el, 0.)));
        vec3 transformed = mid + rt * position.x * hs.x + upv * position.y * hs.y;
        // Anchor the base and move the top in the same wind as the 3D leaves.
        float phase = uWind * 1.15 + iP.x * .31 + iP.z * .23;
        transformed.xz += .037 * (position.y + 1.) * vec2(sin(phase), cos(phase*.83));
        vQ = position.xy * .5 + .5; vIC = iC; vYaw = vec2(cos(iQ.z), sin(iQ.z));
        float fa = mod((az - iQ.z) / 6.2831853 * ${AZ}., ${AZ}.); vFr = vec4(floor(fa), mod(floor(fa) + 1., ${AZ}.), fract(fa), iQ.w);
        vEl = smoothstep(${EL[0]}, ${EL[1]}, el);
        vFade = uMirrorTrees ? 1. : smoothstep(uNear, uNear + uFade, distance(iP.xz, uCam.xz)/crownScale(iQ.x,iQ.y));
        if (vFade <= .001 || (!uMirrorTrees && dot(dv,dv) > 1400.*1400.)) transformed = vec3(0.);`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vFade; varying vec2 vQ; varying vec4 vFr; varying vec3 vIC; varying float vEl; varying vec2 vYaw; uniform sampler2D tA, tB; vec3 iN;
vec4 imp(sampler2D t, float fr, float e){ return texture2D(t, (vec2(fr, vFr.w * ${EL.length}. + e) + clamp(vQ,.006,.994)) / vec2(${AZ}., ${nShapes * EL.length}.), -.35); }
// Each weight is constant over a whole tree. Skip unused atlas reads
// outside the interpolation band, including in the sun depth pass.
vec4 impRow(sampler2D t, float e, float w){
  if(w<=0.) return imp(t,vFr.x,e);
  if(w>=1.) return imp(t,vFr.y,e);
  return mix(imp(t,vFr.x,e),imp(t,vFr.y,e),w);
}
vec4 impMix(sampler2D t){
  float w = smoothstep(.24,.76,vFr.z);
  if(vEl<=.001) return impRow(t,0.,w);
  if(vEl>=.999) return impRow(t,1.,w);
  return mix(impRow(t,0.,w),impRow(t,1.,w),vEl); }`);
  };
  const plane = 'vec4 ia = impMix(tA); float crown = smoothstep(.19,.66,vQ.y); diffuseColor.a = min(1., ia.a * (1. + crown * (.13 + .40*vFr.z*(1.-vFr.z)))) * smoothstep(.0,.62,vFade);';
  const m = new THREE.MeshStandardMaterial({ alphaTest: 0.4, alphaToCoverage: true, roughness: 0.8, metalness: 0 });
  m.userData.noAO = true;
  m.onBeforeCompile = (sh) => {
    vert(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `if (vFade <= .001) discard;
        ${plane} vec3 ac = ia.rgb / max(ia.a, .25); ac = min(ac, vec3(1.)); diffuseColor.rgb *= ac * ac * vIC * vec3(.82, .91, .91);
        diffuseColor.rgb *= mix(vec3(.43,.49,.52),vec3(1.23,1.16,.99),smoothstep(.28,.85,vQ.y));
        vec4 nb = impMix(tB); vec3 nl = normalize(nb.rgb / max(nb.a, .25) * 2. - 1.); iN = vec3(nl.x * vYaw.x + nl.z * vYaw.y, nl.y, -nl.x * vYaw.y + nl.z * vYaw.x);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(iN, 0.)).xyz);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          vec3 lv = normalize(vViewPosition);
          float through = pow(clamp(dot(lv, -directionalLights[0].direction) * .5 + .5, 0., 1.), 2.2);
          float rim = pow(1. - abs(dot(normal, lv)), 2.) * max(0., dot(normal, directionalLights[0].direction) * .5 + .5);
          reflectedLight.indirectSpecular *= .25; reflectedLight.directSpecular *= .35; reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.06, 1.02, .44) * (.022 + .24 * through + .12 * rim);
        #endif`);
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.4 });
  depth.onBeforeCompile = (sh) => { vert(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `if (vFade < .5) discard; ${plane}`); };
  return { m, depth };
}

/** list: [{x, y, z, r, h, yaw, color}] with y = ground level, r = crown radius, h = overall height. */
export class Forest {
  constructor(list) {
    this.group = new THREE.Group();
    this.list = list;
    this.shapes = SHAPES.map(grow);
    const leaf = leafMaterials(), wood = woodMaterial(), tan = woodMaterial(true);
    this.leafMat = leaf.m; this.last = new V3(1e9, 0, 0);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new V3(0, 1, 0);
    list.forEach((t) => {
      // The same warm/cool variation survives season and distance changes.
      const tint = Math.sin(t.x * 1.67 + t.z * 2.41);
      t.color = t.color.clone();
      t.color.setRGB(t.color.r * (1 + .145*tint), t.color.g * (1 + .064*tint), t.color.b * (1 - .09*tint));
      t.lodScale = THREE.MathUtils.clamp(.39 + .062*t.r + .036*t.h,.77,1.55);
      // Avoid repeating the two species in lockstep along surveyed rows.
      const alt = Math.sin(t.x * 41.3 + t.z * 67.1) < 0 ? 1 : 0;
      t.s = t.myrtle ? 5 : t.r < 3.3 ? 0 : t.r < 6 ? 1 + alt : 3 + alt;
      t.m = m4.compose(new V3(t.x, t.y, t.z), q.setFromAxisAngle(Y, t.yaw), new V3(t.r, t.h, t.r)).clone();
    });
    this.cap = this.shapes.map((_, s) => Math.min(260, list.filter((t) => t.s === s).length + 1));
    this.near = this.shapes.map((sh, s) => {
      const W = new THREE.InstancedMesh(sh.wood, sh.S.myrtle ? tan : wood, this.cap[s]), L = new THREE.InstancedMesh(sh.leaf, leaf.m, this.cap[s]);
      L.customDepthMaterial = leaf.depth;
      L.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cap[s] * 3), 3);
      for (const o of [W, L]) { o.userData.skipMirror = true; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.count = 0; this.group.add(o); }
      // Instance scales act on branch positions and leaf anchors. The actual
      // leaf cards (plus wind) are offsets in metres, independent of scale.
      const bounds = new THREE.Box3().setFromBufferAttribute(sh.wood.attributes.position);
      bounds.union(new THREE.Box3().setFromBufferAttribute(sh.leaf.attributes.aC));
      sh.leaf.computeBoundingSphere();
      const cards = sh.leaf.boundingSphere;
      const pad = (cards.center.length() + cards.radius) * 1.02 + .1;
      return { W, L, bounds, pad, myrtle: sh.S.myrtle, candidates: [], shown: [] };
    });
    const n = list.length, g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.iP = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.iQ = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.iC = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    g.setAttribute('iP', this.iP); g.setAttribute('iQ', this.iQ); g.setAttribute('iC', this.iC);
    this.uni = { tA: { value: null }, tB: { value: null }, uMirrorTrees: { value: false } };
    const im = impostorMaterials(this.uni, this.shapes.length);
    this.farMat = im.m;
    this.far = new THREE.Mesh(g, im.m);
    // Test opaque architecture before shading layers of distant canopy.
    this.far.renderOrder = 3;
    this.far.customDepthMaterial = im.depth;
    this.far.castShadow = this.far.receiveShadow = true; this.far.frustumCulled = false; this.far.visible = false;
    // Ripples scatter subpixel leaf detail. Use the complete canopy atlas
    // in the reflection instead of submitting all the nearby limbs twice.
    this.far.onBeforeRender = (_, __, camera) => { this.uni.uMirrorTrees.value = !!camera.userData.reflection; };
    this.far.onAfterRender = () => { this.uni.uMirrorTrees.value = false; };
    this.group.add(this.far);
    g.instanceCount = n;
    list.forEach((t,i) => {
      this.iP.setXYZ(i,t.x,t.y,t.z);
      this.iQ.setXYZW(i,t.r,t.h,t.yaw,t.s);
      this.iC.setXYZ(i,t.color.r,t.color.g,t.color.b);
    });
  }

  /** Needs the scans loaded, or the impostors would be baked blank. */
  bake(renderer) {
    if (this.baked || !scan('leafD').image || !scan('barkD').image || !scan('bloomD').image) return;
    this.atlas?.dispose();
    this.atlas = bakeImpostors(renderer, this.shapes, this.season === 'winter');
    const [a, b] = this.atlas.textures;
    this.uni.tA.value = a; this.uni.tB.value = b; this.baked = true; this.far.visible = true;
  }

  /** Live oaks keep their leaves all year; elms, red oaks and ash turn in autumn; crape myrtles flower, turn and drop. */
  setSeason(season) {
    if (season === this.season) return;
    this.season = season; uBloom.value = season === 'summer' ? 1 : 0; this.baked = false; this.last.set(1e9, 0, 0);
    this.near.forEach((o, s) => { o.L.visible = !(season === 'winter' && this.shapes[s].S.myrtle); });
    this.list.forEach((T, i) => {
      const h = (Math.imul(i + 1, 2654435761) >>> 0) / 4294967296, turns = T.myrtle || h < 0.36, a = season === 'autumn';
      const k = a && turns ? (h < 0.12 ? [2.6, 0.95, 0.45] : h < 0.24 ? [2.7, 1.55, 0.5] : [2.0, 1.25, 0.6]) : season === 'spring' ? [1.02, 1.12, 0.85] : season === 'winter' ? (turns ? [1.12, 0.92, 0.74] : [0.90, 0.90, 0.92]) : [1, 1, 1];
      (T.base ||= T.color.clone()); T.color.setRGB(T.base.r * k[0], T.base.g * k[1], T.base.b * k[2]);
      this.iC.setXYZ(i,T.color.r,T.color.g,T.color.b);
    });
    this.iC.needsUpdate = true;
  }

  update(cam, t, fov = 54, frustum = null) {
    const lens = THREE.MathUtils.clamp(.51 / Math.tan(fov * Math.PI / 360), .88, 1.57);
    const radius = treeUniforms.uNear.value = (LITE ? 31 : COMPACT ? 39 : 64) * lens;
    treeUniforms.uWind.value = t; treeUniforms.uCam.value.copy(cam);
    const moved = this.last.distanceToSquared(cam) >= 9 || Math.abs(this.lastNear - radius) >= 1.5;
    if (!moved && !frustum && !this.clipped) return;
    this.clipped = !!frustum;
    if (moved) {
      this.last.copy(cam); this.lastNear = radius;
      const limit = radius + treeUniforms.uFade.value + 6;
      for (const batch of this.near) batch.candidates.length = 0;
      for (const tree of this.list) {
        const dx = tree.x - cam.x, dz = tree.z - cam.z, r = limit * tree.lodScale;
        if (dx * dx + dz * dz >= r * r) continue;
        const batch = this.near[tree.s];
        if (batch.candidates.length < this.cap[tree.s]) batch.candidates.push(tree);
      }
    }
    for (const { W, L, candidates, bounds, pad, shown, myrtle } of this.near) {
      let n = 0, dirty = false;
      for (const tree of candidates) {
        if (frustum) {
          // Candidates have a safety margin for movement. Beyond the fade
          // range only the atlas contributes, even when inside the frustum.
          const dx = tree.x - cam.x, dz = tree.z - cam.z;
          const r = (radius + treeUniforms.uFade.value + .05) * tree.lodScale;
          if (dx*dx + dz*dz >= r*r) continue;
          tree.box ||= bounds.clone().applyMatrix4(tree.m).expandByScalar(pad);
          if (!frustum.intersectsBox(tree.box)) continue;
        }
        if (moved || shown[n] !== tree) {
          W.setMatrixAt(n, tree.m); L.setMatrixAt(n, tree.m); L.setColorAt(n, tree.color);
          shown[n] = tree; dirty = true;
        }
        n++;
      }
      shown.length = W.count = L.count = n;
      W.visible = n > 0;
      L.visible = n > 0 && !(this.season === 'winter' && myrtle);
      if (dirty) W.instanceMatrix.needsUpdate = L.instanceMatrix.needsUpdate = L.instanceColor.needsUpdate = true;
    }
  }
}
