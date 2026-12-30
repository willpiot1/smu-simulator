import { receiveCampusSun } from './campusSun.js';
import { COMPACT, RECOVERING } from './lite.js';
import * as THREE from 'three';

// Lamplight after dark. Hundreds of real lights would be far too slow, so the light every campus lamp throws is
// summed once into a map (strength, direction, ground height) that all lit materials read, plus the floodlit front of Dallas Hall.
const N = COMPACT ? 512 : 1024, H = 3.6, REACH = 26;
export const nightUniforms = { uLampMap: { value: null }, uLampR: { value: new THREE.Vector4(0, 0, 1, 1) }, uLampK: { value: 0 } };

export function bakeLamps(spots, heightAt) {
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const [x, z] of spots) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  x0 -= REACH; z0 -= REACH; x1 += REACH; z1 += REACH;
  const px = (x1 - x0) / N, pz = (z1 - z0) / N, I = new Float32Array(N * N), X = new Float32Array(N * N), Z = new Float32Array(N * N);
  for (const [lx, lz] of spots) {
    const i0 = Math.max(0, Math.floor((lx - REACH - x0) / px)), i1 = Math.min(N - 1, Math.ceil((lx + REACH - x0) / px)), j0 = Math.max(0, Math.floor((lz - REACH - z0) / pz)), j1 = Math.min(N - 1, Math.ceil((lz + REACH - z0) / pz));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = lx - (x0 + (i + 0.5) * px), dz = lz - (z0 + (j + 0.5) * pz), d2 = dx * dx + dz * dz; if (d2 > REACH * REACH) continue;
      const e = (1 / (H * H + d2)) * (1 - d2 / (REACH * REACH)) ** 2, l = Math.sqrt(H * H + d2), k = j * N + i; I[k] += e; X[k] += (e * dx) / l; Z[k] += (e * dz) / l;
    }
  }
  const out = new Uint16Array(N * N * 4), h = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; out[k * 4] = h(I[k]); out[k * 4 + 1] = h(X[k]); out[k * 4 + 2] = h(Z[k]); out[k * 4 + 3] = h(I[k] > 0 ? heightAt(x0 + (i + 0.5) * px, z0 + (j + 0.5) * pz) : 0); }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  t.onUpdate = () => { t.image.data = null; };
  nightUniforms.uLampMap.value = t; nightUniforms.uLampR.value.set(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0));
}

const HEAD = 'uniform sampler2D uLampMap; uniform vec4 uLampR; uniform float uLampK;\n';
const BODY = `
if (uLampK > .001) {
  vec3 wP = cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz, wNl = (vec4(normal, 0.) * viewMatrix).xyz;
  vec2 lq = (wP.xz - uLampR.xy) * uLampR.zw; vec3 le = vec3(0.);
  if (all(greaterThan(lq, vec2(0.))) && all(lessThan(lq, vec2(1.)))) {
    vec4 lm = texture2D(uLampMap, lq); float hy = wP.y - lm.a; vec2 ld = lm.yz / max(lm.x, 1e-5); float up = sqrt(max(0., 1. - dot(ld, ld)));
    float s = clamp((${H.toFixed(1)} - hy) / 1.6, -1., 1.); // below the lantern light comes down, above it comes up
    le = vec3(1., .74, .47) * 25. * lm.x * (.32 + .68 * max(0., dot(wNl, normalize(vec3(ld.x, up * s, ld.y) + 1e-4)))) * exp(-max(0., hy - 3.) * .34) * smoothstep(-6., -2., hy);
  }
  vec2 fd = abs(wP.xz - vec2(-14.1, 18.)); // floodlights washing the front of Dallas Hall
  float fl = smoothstep(46., 38., fd.x) * smoothstep(24., 19., fd.y) * (.10 + .90 * max(0., dot(wNl, normalize(vec3(0., -.35, 1.))))) * smoothstep(.2, 2.5, wP.y - uLampG) * mix(1., .55, clamp((wP.y - uLampG) / 34., 0., 1.)) * (.45 + .55 * smoothstep(20., 9., fd.x));
  le += vec3(1., .84, .62) * fl * 1.05;
  reflectedLight.directDiffuse += BRDF_Lambert(diffuseColor.rgb) * le * uLampK;
}`;
const done = new WeakSet();

/** Teach every lit material in the scene to read the lamplight map. Run once everything is built. */
export function applyLamplight(root, floodY) {
  const patch = (m) => {
    if (!m || done.has(m) || !m.isMeshStandardMaterial) return; done.add(m);
    const key = m.customProgramCacheKey(), prev = m.onBeforeCompile;
    m.onBeforeCompile = function (sh, r) {
      prev.call(this, sh, r); Object.assign(sh.uniforms, nightUniforms);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', HEAD + '#include <common>');
      if (!RECOVERING) receiveCampusSun(sh);
      const at = sh.fragmentShader.includes('#include <aomap_fragment>') ? '#include <aomap_fragment>' : 'vec3 totalDiffuse =';
      sh.fragmentShader = sh.fragmentShader.replace(at, BODY.replaceAll('uLampG', floodY.toFixed(2)) + '\n' + at);
    };
    m.customProgramCacheKey = () => key + 'lamp'; m.needsUpdate = true;
  };
  root.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(patch); });
}
