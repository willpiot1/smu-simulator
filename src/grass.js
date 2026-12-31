import * as THREE from 'three';
import { pits } from './eastWalkPlan.js';
import { oval } from './millerGarden.js';
import { groundShade } from './grounding.js';
import { terrainHeight, TERRAIN_BOUNDS } from './terrain.js';
import { toPts } from './world.js';

/**
 * Real blades of turf around the camera. One small patch of instanced tufts is wrapped around the viewer in the
 * vertex shader, so nothing is uploaded per frame. A 2 px/m mask keeps tufts off paths, buildings and paving.
 */
const PATCH = 14; // metres across
const COUNT = { high: 13000, medium: 11000, low: 8200 };

function tuftGeometry() {
  const pos = [], tip = [];
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + 0.4, ox = Math.cos(a * 1.7) * 0.022, oz = Math.sin(a * 2.3) * 0.022;
    const dx = Math.cos(a), dz = Math.sin(a), w = 0.0068, lean = 0.022 + k * 0.012, h = 0.8 + k * 0.1;
    const P = (s, y, l) => [ox + dx * w * s - dz * l, y, oz + dz * w * s + dx * l];
    const A = P(-1, 0, 0), B = P(1, 0, 0), E = P(0, h, lean);
    for (const v of [A, B, E]) { pos.push(...v); tip.push(v[1]); }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1));
  return g;
}

export class Grass {
  constructor(scene, world, landmarks) {
    this.time = { value: 0 };
    // The raised courtyard is above the survey heights. Sample its own
    // footprint so the tuft roots follow the turf and stay off the path.
    const courtyardY = world.cox ? oval.y : -1000;
    const garden = new THREE.Vector4(oval.x, oval.z, oval.a-.08, oval.b-.08);
    const mask = this.mask(world, landmarks), heights = this.heights(mask);
    const geo = tuftGeometry(), n = COUNT.high, inst = new Float32Array(n * 4);
    let s = 7331;
    const R = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < n; i++) inst.set([R() * PATCH, R() * PATCH, R() * 6.283, R()], i * 4);
    geo.setAttribute('aInst', new THREE.InstancedBufferAttribute(inst, 4));
    geo.instanceCount = n;
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, side: THREE.DoubleSide });
    mat.userData.noAO = true;
    mat.onBeforeCompile = (sh) => {
      groundShade(sh, 'vRoot');
      Object.assign(sh.uniforms, { uOval: { value: garden }, uTop: { value: courtyardY }, uTime: this.time, uMask: { value: mask.tex }, uH: { value: heights.tex }, uRect: { value: new THREE.Vector4(mask.x0, mask.z0, mask.w, mask.h) }, uHStep: { value: heights.step } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        uniform vec4 uOval; uniform float uTop; attribute vec4 aInst; attribute float aTip; uniform float uTime, uHStep; uniform sampler2D uMask, uH; uniform vec4 uRect; varying vec3 vTurf; varying vec2 vRoot;
        float hAt(vec2 p){ vec2 q = (p - uRect.xy) / uHStep; ivec2 i = ivec2(floor(q)); vec2 f = fract(q); ivec2 m = textureSize(uH, 0) - 1;
          float a = texelFetch(uH, clamp(i, ivec2(0), m), 0).r, b = texelFetch(uH, clamp(i + ivec2(1,0), ivec2(0), m), 0).r;
          float c = texelFetch(uH, clamp(i + ivec2(0,1), ivec2(0), m), 0).r, d = texelFetch(uH, clamp(i + ivec2(1,1), ivec2(0), m), 0).r;
          // The ground mesh splits each square across the b-c diagonal.
          return f.x + f.y <= 1. ? a + (b-a)*f.x + (c-a)*f.y
            : d + (c-d)*(1.-f.x) + (b-d)*(1.-f.y); }`)
        .replace('#include <begin_vertex>', `
          vec2 root = aInst.xy + floor((cameraPosition.xz - aInst.xy) / ${PATCH.toFixed(1)} + 0.5) * ${PATCH.toFixed(1)};
          vRoot = root;
          vec2 muv = (root - uRect.xy) / uRect.zw;
          float lawn = (muv.x < 0.0 || muv.y < 0.0 || muv.x > 1.0 || muv.y > 1.0) ? 0.0 : smoothstep(0.55, 0.9, texture2D(uMask, muv).r);
          bool courtyard = uTop > -999. && length((root-uOval.xy)/uOval.zw)<1.;
          if(courtyard) lawn=1.;
          float dist = distance(root, cameraPosition.xz);
          float grow = lawn * (1.0 - smoothstep(${(PATCH * 0.14).toFixed(1)}, ${(PATCH * 0.49).toFixed(1)}, dist));
          float bh = mix(0.050, 0.098, aInst.w) * grow, cs = cos(aInst.z), sn = sin(aInst.z);
          float widen = 1.0 + dist * 0.16; // keep far blades about a pixel wide
          vec3 transformed = vec3((position.x * cs - position.z * sn) * widen, position.y * bh, (position.x * sn + position.z * cs) * widen);
          float gust = sin(uTime * 1.7 + root.x * 0.35 + root.y * 0.21) + 0.5 * sin(uTime * 3.1 + root.y * 0.9);
          transformed.xz += vec2(0.008, 0.005) * gust * aTip * aTip * grow;
          transformed *= step(0.02, grow);
          transformed += vec3(root.x, (courtyard ? uTop : hAt(root)) - 0.004, root.y);
          float dry = fract(aInst.w * 17.31);
          vTurf = mix(vec3(0.072, 0.112, 0.024), vec3(0.242, 0.305, 0.074), aTip) * (0.72 + 0.58 * fract(aInst.w * 7.7));
          if (dry > 0.88) vTurf = mix(vTurf, vec3(0.35, 0.28, 0.12), 0.55 * aTip);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTurf; varying vec2 vRoot;')
        .replace('#include <map_fragment>', 'diffuseColor.rgb = vTurf;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= .15; reflectedLight.indirectSpecular *= .3; reflectedLight.indirectDiffuse *= .72;')
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'));
    };
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
  }

  /** Lawn = the ground shader's mask, minus paths, buildings and the paving around fountains. */
  mask(world, landmarks) {
    const L = world.lawnData, S = 2, C = world.campus;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of C) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
    // Align samples to the same 3 m cells as the detailed imagery mesh.
    x0 = TERRAIN_BOUNDS.x0 + 3*Math.floor((x0 - TERRAIN_BOUNDS.x0)/3);
    z0 = TERRAIN_BOUNDS.z0 + 3*Math.floor((z0 - TERRAIN_BOUNDS.z0)/3);
    const w = Math.ceil(x1 - x0), h = Math.ceil(z1 - z0);
    const src = document.createElement('canvas'); src.width = w; src.height = h;
    const sg = src.getContext('2d'), img = sg.createImageData(w, h);
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      const lx = x + x0 - L.x0, lz = z + z0 - L.z0, o = (z * w + x) * 4;
      const ok = lx >= 0 && lz >= 0 && lx < L.w && lz < L.h && L.px[(Math.floor(lz) * L.w + Math.floor(lx)) * L.st] > 70;
      img.data[o] = ok ? 255 : 0; img.data[o + 3] = 255;
    }
    sg.putImageData(img, 0, 0);
    const c = document.createElement('canvas'); c.width = w * S; c.height = h * S;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(src, 0, 0, w * S, h * S);
    g.setTransform(S, 0, 0, S, -x0 * S, -z0 * S);
    g.fillStyle = g.strokeStyle = '#000'; g.lineJoin = g.lineCap = 'round';
    const trace = (p) => { g.beginPath(); p.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); };
    for (const r of world.data.roads) { trace(toPts(r.p)); g.lineWidth = r.w + 0.7; g.stroke(); }
    for (const b of world.data.buildings) { trace(toPts(b.p)); g.closePath(); g.fill(); g.lineWidth = 0.8; g.stroke(); }
    for (const {pts} of world.brickPlazas()) { trace(pts); g.closePath(); g.fill(); g.lineWidth = 1.35; g.stroke(); }
    for (const [x, z, r] of landmarks.pavedCircles || []) { g.beginPath(); g.arc(x, z, r + 0.4, 0, Math.PI * 2); g.fill(); }
    for(const [a,b,c,d] of pits)g.fillRect(a-.2,c-.2,b-a+.4,d-c+.4);
    g.beginPath();g.ellipse(102.27,289.416,8.9,13.35,0,0,Math.PI*2);g.fill();
    g.beginPath();g.ellipse(145,277,13,5.59,-.764,0,Math.PI*2);g.fill();
    g.fillRect(108,316,10,70);
    g.fillRect(222,362,45,30);
    g.beginPath(); g.moveTo(165,298); g.arc(165,298,33,0,Math.PI/2); g.fill();
    g.fillRect(130,417.8,52,13);
    g.beginPath();g.arc(145.25,376.65,4.5,0,Math.PI*2);g.fill();
    g.fillRect(84,210,6,4.4);
    if(world.cox) g.fillRect(10.6,oval.z-20.74,77.4,41.48);
    const px = g.getImageData(0, 0, w * S, h * S).data, data = new Uint8Array(w * h * S * S);
    for (let i = 0; i < data.length; i++) data[i] = px[i * 4];
    c.width = src.width = 0;
    const tex = new THREE.DataTexture(data, w * S, h * S, THREE.RedFormat);
    tex.unpackAlignment = 1; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
    tex.onUpdate = () => { tex.image.data = null; };
    return { tex, x0, z0, w, h };
  }
  heights(m) {
    const step = 3, w = Math.ceil(m.w / step) + 2, h = Math.ceil(m.h / step) + 2, d = new Float32Array(w * h);
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) d[z * w + x] = terrainHeight(m.x0 + x * step, m.z0 + z * step);
    const tex = new THREE.DataTexture(d, w, h, THREE.RedFormat, THREE.FloatType);
    tex.needsUpdate = true;
    tex.onUpdate = () => { tex.image.data = null; };
    return { tex, step };
  }
  setQuality(q) { this.mesh.geometry.instanceCount = COUNT[q] ?? 0; this.mesh.visible = this.mesh.geometry.instanceCount > 0; }
  update(cam, t, groundY = 0) { this.time.value = t; this.near = cam.y - groundY < 14; this.mesh.visible = this.near && this.mesh.geometry.instanceCount > 0; }
}
