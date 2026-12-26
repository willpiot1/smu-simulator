import * as THREE from 'three';
import { reflection } from './reflections.js';
import * as K from './classical.js';
import { NOISE, scan } from './pbr.js';

/** Light falling on spray and foam; set every frame by the sky. */
export const waterUniforms = { uTime: { value: 0 }, uSun: { value: new THREE.Color(1, 1, 1) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } };

/**
 * Still or disturbed water over a visible floor. Fountain pools: centre (x, z), radius r; jets land at radius `land`.
 * Nearby water reflects the scene through a rippled normal. The sky fills in distant pools.
 */
export function waterMaterial({ x = 0, z = 0, r = 0, land = 0, deep = 0.5, swim = false, floorMap = null, bounds = null } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.04, metalness: 0 });
  m.userData.water = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, waterUniforms, reflection, { uC: { value: new THREE.Vector4(x, z, r, land) }, tS: { value: scan('concreteD') } });
    if (floorMap) Object.assign(sh.uniforms, { tFloor: { value: floorMap }, uFloor: { value: new THREE.Vector4(...bounds) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vQP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQP = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vQP; uniform float uTime; uniform vec4 uC; uniform sampler2D tS; uniform mat4 uMirrorVP;
uniform float uMirrorLevel, uMirrorStrength;
uniform sampler2D uMirror;
${floorMap ? 'uniform sampler2D tFloor; uniform vec4 uFloor;' : ''}
float bank = 0.; vec3 wN; float foam = 0.;
${NOISE}
// Distance to the nearest impact on the ring of ballistic jets.
float impact(vec2 d) {
  float count = max(18.,floor(uC.z*.88*6.2831853/.62+.5));
  float a = atan(d.y,d.x)*count/6.2831853;
  float arc = (fract(a+.5)-.5)*6.2831853*uC.w/count;
  return length(vec2(length(d)-uC.w,arc));
}
float wh(vec2 p){ float t = uTime; float h = vnoise(p * 1.7 + vec2(t * .35, t * .22)) * .5 + vnoise(p * 3.9 - vec2(t * .55, -t * .4)) * .25 + vnoise(p * 9.1 + vec2(-t * .9, t * .7)) * .10;
  ${r > 0 ? `vec2 d = p - uC.xy; float l = length(d); float ri = impact(d); h += (sin(ri * 29. - t * 9.) * .157 * exp(-ri * 2.5) + sin(l * 14. - t * 10.) * .10 * exp(-l * .9)) ; h += vnoise(p * 7. + t * 2.3) * .5 * exp(-abs(l - uC.w) * 3.);` : ''}
  return h; }`)
      .replace('#include <map_fragment>', `{
        vec2 p = vQP.xz; float dd = length(vQP - cameraPosition), e = .015 + dd * .0012, k = ${r > 0 ? '.022' : '.014'} / (1. + dd * .02);
        float h0 = wh(p); vec2 g = vec2(wh(p + vec2(e, 0.)) - h0, wh(p + vec2(0., e)) - h0) / e; wN = normalize(vec3(-g.x * k, 1., -g.y * k));
        vec3 V = normalize(cameraPosition - vQP); vec3 rf = refract(-V, wN, .75); vec2 fp = p + rf.xz / max(-rf.y, .2) * ${deep.toFixed(2)};
        vec3 s = texture2D(tS, fp * .5).rgb / .30; vec2 tl = abs(fract(fp / .3) - .5); float gr = smoothstep(.46, .49, max(tl.x, tl.y)) * clamp(1.6 - dd * .05, 0., 1.);
        float ca = pow(1. - abs(vnoise(fp * 3.1 + uTime * .5) - vnoise(fp * 3.3 - uTime * .43)), 9.); // caustic net
        vec3 fl = vec3(.115, .205, .205) * s * (1. - .35 * gr) * (.80 + .55 * ca); fl = mix(fl, vec3(.018, .050, .048), ${r > 0 ? '.22' : swim ? '.0' : '.72'});${swim ? ' fl *= vec3(1.25, 1.75, 1.95);' : ''}
        ${floorMap ? `vec2 tileUV = (fp - uFloor.xy) / uFloor.zw;
        fl = texture2D(tFloor, tileUV.yx).rgb * (.84 + .47 * ca) * (1. - .24 * gr) * mix(vec3(1.),s,.22);` : ''}
        ${r > 0 ? `float l = length(p - uC.xy); float n = vnoise(p * 11. + uTime * 1.6) * .6 + vnoise(p * 23. - uTime * 2.1) * .4;
        float hit = impact(p-uC.xy);
        foam = smoothstep(.21, .62, n) * (1.52 * exp(-hit*hit*34.) + 1.15 * exp(-l*l*1.56));
        fl *= mix(.38,1.,smoothstep(.0,.38,uC.z-l));
        // Approximate the dark banks and broken canopy along the horizon.
        vec3 ray = reflect(-V,wN);
        float line = .13+.25*vnoise(ray.xz*9.)+.07*vnoise(ray.xz*32.);
        bank = 1.-smoothstep(line-.065,line+.065,ray.y);
        fl *= mix(vec3(1.),vec3(.54,.78,.70),bank);` : ''}
        diffuseColor.rgb = mix(fl, vec3(.78, .82, .82), clamp(foam, 0., 1.)); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.05, .7, clamp(foam * 1.5, 0., 1.));')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wN, 0.)).xyz);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectSpecular *= mix(vec3(1.),vec3(.26,.36,.32),bank*(1.-foam));
        float weight = uMirrorStrength * (1. - smoothstep(.01,.055,abs(vQP.y-uMirrorLevel)));
        if (weight > .001) {
          vec4 proj = uMirrorVP * vec4(vQP,1.);
          vec2 st = proj.xy / proj.w * .5 + .5;
          vec3 ripple = (viewMatrix * vec4(wN-vec3(0.,1.,0.),0.)).xyz;
          // Short ripples break up silhouettes, with less distortion at the
          // horizon so reflected windows stay attached to their buildings.
          float viewAngle = clamp(dot(wN,normalize(cameraPosition-vQP)),0.,1.);
          st += (ripple.xy*vec2(-.119,.18)+vec2(0.,ripple.z*.29))*(.54+.46*viewAngle);
          vec2 edge = min(st,1.-st);
          weight *= smoothstep(.0,.045,min(edge.x,edge.y))*(1.-smoothstep(.1,.85,foam));
          float nv = viewAngle;
          float f = ${floorMap ? '(.104 + .86 * pow(1.-nv,2.62))' : '(.089 + .88 * pow(1.-nv,3.05))'}*weight;
          vec3 reflected = texture2D(uMirror,clamp(st,.001,.999)).rgb;
          reflectedLight.directDiffuse *= 1.-f;
          reflectedLight.indirectDiffuse *= 1.-f;
          reflectedLight.indirectSpecular = reflectedLight.indirectSpecular*(1.-weight) + f*reflected;
        }`);
  };
  m.customProgramCacheKey = () => 'water' + (r > 0) + deep + swim + !!floorMap;
  return m;
}

// Falling water as motion-blurred streaks: every drop follows its real ballistic arc, computed in the vertex shader.
function sprayMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: { ...waterUniforms, uP: { value: new THREE.Vector4() } },
    vertexShader: `attribute vec4 aA; attribute vec4 aB; uniform float uTime; uniform vec3 uSun, uSunDir; varying vec2 vU; varying float vAl; varying vec3 vCol;
      void main(){
        // aA: launch position xyz + phase; aB: velocity xyz + size (negative size = mist)
        const float G = 9.81; float T = (aB.y + sqrt(aB.y*aB.y + 2.*G*max(0.,aA.y-.36))) / G; float raw = uTime / T + aA.w; float t = fract(raw) * T;
        float jit = fract(sin(dot(vec2(floor(raw), aA.w * 91.7), vec2(12.9898, 78.233))) * 43758.5453) - .5;
        vec3 v0 = aB.xyz * (1. + .05 * jit) + vec3(jit * .16, 0., fract(jit * 17.) * .16 - .08);
        vec3 p = aA.xyz + v0 * t - vec3(0., .5 * G * t * t, 0.); vec3 vel = v0 - vec3(0., G * t, 0.);
        vec4 mv = modelViewMatrix * vec4(p, 1.); vec3 vv = (modelViewMatrix * vec4(vel, 0.)).xyz;
        float mist = step(aB.w, 0.), age = t / T, w = abs(aB.w) * (1. + .85 * age); vec2 d = normalize(vv.xy + 1e-4);
        float len = mist > .5 ? w : max(w, length(vv.xy) * .016 + w * .5);
        float px = -mv.z * .0011; float ww = max(w, px); // never thinner than about a pixel: keep far spray steady
        mv.xy += d * position.y * len + vec2(-d.y, d.x) * position.x * (mist > .5 ? w : ww);
        vU = position.xy; vAl = (mist > .5 ? .012 : .235 * (w / ww)) * smoothstep(0., .04, age + .02) * (1. - smoothstep(.91, 1., age));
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
  w.name = 'Fountain water'; w.position.y = 0.36; w.receiveShadow = true;
  g.add(st, w);
  // Radial mortar joints on the limestone coping. Reuse the pool stone
  // and keep the cast rim and inset shadow line in one draw each.
  const cuts = [];
  for(let i=0; i<32; i++) {
    const angle=i*Math.PI/16;
    cuts.push(K.box(.013,.012,.55,0,.57,r+.30).rotateY(angle),
      K.box(.013,.083,.012,0,.487,r+.64).rotateY(angle));
  }
  cuts.push(K.lathe([[r+.492,.346],[r+.49,.366]],96));
  const joints = new THREE.Mesh(K.merge(cuts),K.stone('#786d5d'));
  joints.receiveShadow=true;
  g.add(joints);
  let s = 90210; const R = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const A = [], B = [], G = 9.81, nJ = Math.max(18, Math.round(launch * 2 * Math.PI / 0.62));
  const vy = Math.sqrt(2 * G * Math.min(1.25, 0.55 + r * 0.14)), T = (vy + Math.sqrt(vy*vy + 2*G*.04)) / G, vr = (launch - land) / T;
  // Continuous glassy core along the arc. Droplets peel off the
  // streamline as they fall, with the same launch velocity and gravity.
  const streams = [], nozzles = [];
  for (let j = 0; j < nJ; j++) { const a = (j / nJ) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a);
    const point = t => new THREE.Vector3(c*(launch-vr*t),.4+t*(vy-.5*G*t),q*(launch-vr*t));
    const curve = new THREE.QuadraticBezierCurve3(point(0),new THREE.Vector3(c*(launch-vr*T*.5),.4+vy*T*.5,q*(launch-vr*T*.5)),point(T));
    const stream = new THREE.TubeGeometry(curve,32,.01,6);
    const pos = stream.attributes.position;
    for (let row=0; row<=32; ++row) {
      const mid = curve.getPointAt(row/32);
      const taper = 1 - .79*THREE.MathUtils.smoothstep(row,16,32);
      for (let col=0; col<=6; ++col) {
        const index = row*7 + col;
        const v = new THREE.Vector3().fromBufferAttribute(pos,index).lerp(mid,1-taper);
        pos.setXYZ(index,v.x,v.y,v.z);
      }
    }
    streams.push(stream);
    // Secondary spray starts at the true landing radius of each primary jet.
    for (let i=0; i<32; ++i) {
      const a = R()*Math.PI*2, drift = .17 + R()*.58;
      A.push(c*land + .09*(R()-.5),.361,q*land + .09*(R()-.5),R());
      B.push(Math.cos(a)*drift, .42+R()*1.14, Math.sin(a)*drift, .005+R()*.011);
    }
    nozzles.push(new THREE.CylinderGeometry(.032,.056,.13,10).translate(c*launch,.366,q*launch));
    for (let i = 0; i < 40; i++) { A.push(c * launch, 0.40, q * launch, (i + R() * 0.8) / 40); B.push(-c * vr, vy, -q * vr, 0.006 + R() * 0.009); } }
  const jets = new THREE.Mesh(K.merge(streams),new THREE.MeshStandardMaterial({color:0xbedce7,transparent:true,opacity:.27,roughness:.085,depthWrite:false}));
  jets.material.userData.noAO = true;
  jets.renderOrder = 2;
  g.add(jets,new THREE.Mesh(K.merge(nozzles), new THREE.MeshStandardMaterial({color:0x81683c,metalness:.74,roughness:.32})));
  const V = Math.sqrt(2 * G * plume);
  for (let i = 0; i < 2600; i++) { const k = 0.55 + 0.45 * Math.pow(R(), 0.45), a = R() * 6.283, sp = Math.pow(R(), 1.6) * 0.42; A.push(Math.cos(a) * 0.09 * R(), 0.5, Math.sin(a) * 0.09 * R(), R()); B.push(Math.cos(a) * sp, V * k, Math.sin(a) * sp, 0.005 + R() * R() * 0.012); }
  for (let i = 0; i < 60; i++) { const a = R() * 6.283, q = R() * 0.5; A.push(Math.cos(a) * q, 0.5 + R() * plume * 0.4, Math.sin(a) * q, R()); B.push(Math.cos(a) * 0.5 + 0.3, 1.5 + R() * 2.5, Math.sin(a) * 0.5, -(0.35 + R() * 0.45)); }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); geo.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, plume / 2, 0), r + plume);
  const sp = new THREE.Mesh(geo, sprayMaterial()); sp.userData.noAO = true; sp.material.userData.noAO = true; sp.renderOrder = 3;
  g.add(sp);
  return g;
}
