import * as THREE from 'three';
import * as K from './classical.js';
import { NOISE, scan } from './pbr.js';

/** Light falling on spray and foam; set every frame by the sky. */
export const waterUniforms = { uTime: { value: 0 }, uSun: { value: new THREE.Color(1, 1, 1) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } };

/**
 * Still or disturbed water over a visible floor. Fountain pools: centre (x, z), radius r; jets land at radius `land`.
 * Reflection comes from the sky environment through an animated surface normal; the floor is refracted beneath.
 */
export function waterMaterial({ x = 0, z = 0, r = 0, land = 0, deep = 0.5, swim = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.04, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, waterUniforms, { uC: { value: new THREE.Vector4(x, z, r, land) }, tS: { value: scan('concreteD') } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vQP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQP = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vQP; uniform float uTime; uniform vec4 uC; uniform sampler2D tS; vec3 wN; float foam = 0.;
${NOISE}
float wh(vec2 p){ float t = uTime; float h = vnoise(p * 1.7 + vec2(t * .35, t * .22)) * .5 + vnoise(p * 3.9 - vec2(t * .55, -t * .4)) * .25 + vnoise(p * 9.1 + vec2(-t * .9, t * .7)) * .10;
  ${r > 0 ? `vec2 d = p - uC.xy; float l = length(d); h += (sin(l * 9. - t * 7.) * .16 * exp(-abs(l - uC.w) * 1.1) + sin(l * 14. - t * 10.) * .10 * exp(-l * .9)) ; h += vnoise(p * 7. + t * 2.3) * .5 * exp(-abs(l - uC.w) * 3.);` : ''}
  return h; }`)
      .replace('#include <map_fragment>', `{
        vec2 p = vQP.xz; float dd = length(vQP - cameraPosition), e = .015 + dd * .0012, k = ${r > 0 ? '.050' : '.028'} / (1. + dd * .02);
        float h0 = wh(p); vec2 g = vec2(wh(p + vec2(e, 0.)) - h0, wh(p + vec2(0., e)) - h0) / e; wN = normalize(vec3(-g.x * k, 1., -g.y * k));
        vec3 V = normalize(cameraPosition - vQP); vec3 rf = refract(-V, wN, .75); vec2 fp = p + rf.xz / max(-rf.y, .2) * ${deep.toFixed(2)};
        vec3 s = texture2D(tS, fp * .5).rgb / .30; vec2 tl = abs(fract(fp / .3) - .5); float gr = smoothstep(.46, .49, max(tl.x, tl.y)) * clamp(1.6 - dd * .05, 0., 1.);
        float ca = pow(1. - abs(vnoise(fp * 3.1 + uTime * .5) - vnoise(fp * 3.3 - uTime * .43)), 9.); // caustic net
        vec3 fl = vec3(.115, .205, .205) * s * (1. - .35 * gr) * (.80 + .55 * ca); fl = mix(fl, vec3(.018, .050, .048), ${r > 0 ? '.22' : swim ? '.0' : '.72'});${swim ? ' fl *= vec3(1.25, 1.75, 1.95);' : ''}
        ${r > 0 ? `float l = length(p - uC.xy); float n = vnoise(p * 11. + uTime * 1.6) * .6 + vnoise(p * 23. - uTime * 2.1) * .4;
        foam = smoothstep(.46, .78, n) * (.75 * exp(-pow((l - uC.w) * 2.6, 2.)) + .95 * exp(-pow(l * 1.25, 2.)));` : ''}
        diffuseColor.rgb = mix(fl, vec3(.78, .82, .82), clamp(foam, 0., 1.)); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.05, .7, clamp(foam * 1.5, 0., 1.));')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wN, 0.)).xyz);');
  };
  m.customProgramCacheKey = () => 'water' + (r > 0) + deep + swim;
  return m;
}

// Falling water as motion-blurred streaks: every drop follows its real ballistic arc, computed in the vertex shader.
function sprayMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: { ...waterUniforms, uP: { value: new THREE.Vector4() } },
    vertexShader: `attribute vec4 aA; attribute vec4 aB; uniform float uTime; uniform vec3 uSun, uSunDir; varying vec2 vU; varying float vAl; varying vec3 vCol;
      void main(){
        // aA: launch position xyz + phase; aB: velocity xyz + size (negative size = mist)
        const float G = 9.81; float T = max(.2, 2. * aB.y / G + aA.y * .1); float raw = uTime / T + aA.w; float t = fract(raw) * T;
        float jit = fract(sin(dot(vec2(floor(raw), aA.w * 91.7), vec2(12.9898, 78.233))) * 43758.5453) - .5;
        vec3 v0 = aB.xyz * (1. + .05 * jit) + vec3(jit * .16, 0., fract(jit * 17.) * .16 - .08);
        vec3 p = aA.xyz + v0 * t - vec3(0., .5 * G * t * t, 0.); vec3 vel = v0 - vec3(0., G * t, 0.);
        vec4 mv = modelViewMatrix * vec4(p, 1.); vec3 vv = (modelViewMatrix * vec4(vel, 0.)).xyz;
        float mist = step(aB.w, 0.), age = t / T, w = abs(aB.w) * (1. + 1.6 * age); vec2 d = normalize(vv.xy + 1e-4);
        float len = mist > .5 ? w : max(w, length(vv.xy) * .024 + w * .5);
        float px = -mv.z * .0011; float ww = max(w, px); // never thinner than about a pixel: keep far spray steady
        mv.xy += d * position.y * len + vec2(-d.y, d.x) * position.x * (mist > .5 ? w : ww);
        vU = position.xy; vAl = (mist > .5 ? .055 : .50 * (w / ww)) * smoothstep(0., .04, age + .02) * smoothstep(1., .90, age);
        float back = pow(max(dot(normalize(-mv.xyz), -normalize((viewMatrix * vec4(uSunDir, 0.)).xyz)), 0.), 4.);
        vCol = (vec3(.34, .40, .44) * (.12 + .88 * dot(uSun, vec3(.33))) + uSun * (.62 + 1.3 * back)); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vU; varying float vAl; varying vec3 vCol; void main(){ float d = 1. - smoothstep(.15, 1., length(vU)); gl_FragColor = vec4(vCol, d * vAl);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
}

/** A low, wide stone pool with a ring of arcing jets and a tall centre plume, like the one in front of Dallas Hall. */
export function fountain({ x, z, y, r, plume = 3.6 }) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const land = r * 0.52, launch = r * 0.88;
  const st = new THREE.Mesh(K.merge([K.lathe([[r + 0.62, -1.4], [r + 0.62, 0.05], [r + 0.55, 0.10], [r + 0.50, 0.12], [r + 0.46, 0.34], [r + 0.60, 0.40], [r + 0.64, 0.44], [r + 0.64, 0.53], [r + 0.58, 0.57], [r + 0.02, 0.57], [r - 0.02, 0.54], [r - 0.02, 0.0]], 96),
    K.lathe([[0.62, -0.2], [0.62, 0.32], [0.5, 0.40], [0.22, 0.42], [0.2, 0.52], [0.0, 0.52]], 32)]), K.stone('#cfc5b0'));
  st.castShadow = st.receiveShadow = true;
  const w = new THREE.Mesh(new THREE.CircleGeometry(r + 0.02, 64).rotateX(-Math.PI / 2), waterMaterial({ x, z, r, land, deep: 0.42 }));
  w.position.y = 0.36; w.receiveShadow = true;
  g.add(st, w);
  let s = 90210; const R = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const A = [], B = [], G = 9.81, nJ = Math.max(18, Math.round(launch * 2 * Math.PI / 0.62));
  const vy = Math.sqrt(2 * G * Math.min(1.25, 0.55 + r * 0.14)), T = (2 * vy) / G, vr = (launch - land) / T;
  for (let j = 0; j < nJ; j++) { const a = (j / nJ) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a);
    for (let i = 0; i < 40; i++) { A.push(c * launch, 0.40, q * launch, (i + R() * 0.8) / 40); B.push(-c * vr, vy, -q * vr, 0.011 + R() * 0.013); } }
  const V = Math.sqrt(2 * G * plume);
  for (let i = 0; i < 2600; i++) { const k = 0.55 + 0.45 * Math.pow(R(), 0.45), a = R() * 6.283, sp = Math.pow(R(), 1.6) * 0.42; A.push(Math.cos(a) * 0.09 * R(), 0.5, Math.sin(a) * 0.09 * R(), R()); B.push(Math.cos(a) * sp, V * k, Math.sin(a) * sp, 0.007 + R() * R() * 0.017); }
  for (let i = 0; i < 60; i++) { const a = R() * 6.283, q = R() * 0.5; A.push(Math.cos(a) * q, 0.5 + R() * plume * 0.4, Math.sin(a) * q, R()); B.push(Math.cos(a) * 0.5 + 0.3, 1.5 + R() * 2.5, Math.sin(a) * 0.5, -(0.35 + R() * 0.45)); }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); geo.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, plume / 2, 0), r + plume);
  const sp = new THREE.Mesh(geo, sprayMaterial()); sp.userData.noAO = true; sp.material.userData.noAO = true; sp.renderOrder = 3;
  g.add(sp);
  return g;
}
