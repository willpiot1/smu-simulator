import * as THREE from 'three';
import { waterUniforms } from './water.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from './world.js';

const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

// Sky palettes keyed by sun elevation (degrees)
const KEYS = [
  { el: -18, top: '#050817', hor: '#0b1430', sun: '#000000' },
  { el: -6, top: '#141f3d', hor: '#3b3f5c', sun: '#2a2050' },
  { el: 0, top: '#3d557f', hor: '#d99873', sun: '#ff9a5a' },
  { el: 8, top: '#4a6f9f', hor: '#e2c5a2', sun: '#ffc78a' },
  { el: 25, top: '#3c70ad', hor: '#bacfdf', sun: '#fff0d9' },
  { el: 70, top: '#3468a8', hor: '#b4cbdd', sun: '#fffaf0' },
];
function palette(el) {
  let a = KEYS[0], b = KEYS[KEYS.length - 1];
  for (let i = 0; i < KEYS.length - 1; i++) if (el >= KEYS[i].el && el <= KEYS[i + 1].el) { a = KEYS[i]; b = KEYS[i + 1]; break; }
  if (el < KEYS[0].el) b = a;
  const t = b === a ? 0 : (el - a.el) / (b.el - a.el);
  const mix = (k) => new THREE.Color(a[k]).lerp(new THREE.Color(b[k]), t);
  return { top: mix('top'), hor: mix('hor'), sun: mix('sun') };
}

const WX = {
  0: ['Sunny', 'clear'], 1: ['Mostly sunny', 'clear'], 2: ['Partly cloudy', 'partly'], 3: ['Overcast', 'cloudy'],
  45: ['Fog', 'cloudy'], 48: ['Fog', 'cloudy'], 51: ['Drizzle', 'rain'], 53: ['Drizzle', 'rain'], 55: ['Drizzle', 'rain'],
  61: ['Rain', 'rain'], 63: ['Rain', 'rain'], 65: ['Heavy rain', 'rain'], 66: ['Freezing rain', 'rain'], 67: ['Freezing rain', 'rain'],
  71: ['Snow', 'cloudy'], 73: ['Snow', 'cloudy'], 75: ['Snow', 'cloudy'], 77: ['Snow', 'cloudy'],
  80: ['Showers', 'rain'], 81: ['Showers', 'rain'], 82: ['Storms', 'rain'], 95: ['Thunderstorms', 'rain'], 96: ['Thunderstorms', 'rain'], 99: ['Thunderstorms', 'rain'],
};

/** Today's sunrise and sunset in Dallas hours, from the same rough solar model the sky uses. */
export function sunTimes(date = Date.now()) {
  const doy = (date / 86400000) % 365.25;
  const d = (23.44 * Math.sin(((2 * Math.PI) / 365.25) * (doy - 81)) * Math.PI) / 180;
  const lat = (32.85 * Math.PI) / 180;
  const half = (Math.acos(Math.max(-1, Math.min(1, -Math.tan(lat) * Math.tan(d)))) * 180) / Math.PI / 15;
  return { rise: 12.6 - half, set: 12.6 + half };
}
/** Named times of day, placed against today's real sunrise and sunset so "Golden hour" is golden in December too. */
export const TIME_PRESETS = {
  dawn: (s) => s.rise + 0.2,
  morning: (s) => s.rise + 2,
  noon: () => 12.6,
  golden: (s) => s.set - 0.7,
  dusk: (s) => s.set + 0.35,
  night: (s) => Math.max(s.set + 2.5, 21.5),
};

const dallasClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23',
});

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.timeMode = 'real';
    this.wxMode = 'real';
    this.live = { label: 'Sunny', kind: 'clear', tempF: null };
    this.night = 0;

    // dome
    this.uniforms = {
      top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunCol: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, cloudy: { value: 0 }, starAmt: { value: 0 }, uTime: { value: 0 }, day: { value: 1 },
    };
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(4000, 64, 32),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.uniforms,
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
        fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunCol; uniform vec3 sunDir; uniform float cloudy; uniform float starAmt, uTime, day; varying vec3 vDir;
          float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
          float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.0-15.0)+10.0);
            float a = h(vec3(i, 1.0)), b = h(vec3(i + vec2(1,0), 1.0)), c = h(vec3(i + vec2(0,1), 1.0)), d = h(vec3(i + vec2(1,1), 1.0));
            return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
          float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * n2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; } return s; }
          float cloudAt(vec2 p){ return fbm(p + 0.45 * vec2(fbm(p * 1.9 + 3.1), fbm(p * 1.9 + 9.7))); }
          void main(){
            float y = max(vDir.y, -0.05);
            vec3 c = mix(hor, top, pow(smoothstep(-0.02, 0.6, y), 0.7));
            float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
            c += sunCol * (pow(s, 600.0) * 2.0 + pow(s, 12.0) * 0.35) * (1.0 - cloudy * 0.8);
            vec3 grey = vec3(dot(c, vec3(0.3,0.5,0.2)));
            c = mix(c, grey * 0.95 + 0.03, cloudy * 0.75);
            if (vDir.y > 0.015) {
              // one flat deck of cumulus, lit by stepping toward the sun through its thickness
              vec3 rd = normalize(vDir), sd = normalize(sunDir);
              vec2 cp = rd.xz / (rd.y + 0.09) * 1.15 + uTime * 0.0016;
              float cover = mix(0.56, 0.2, cloudy);
              float d = smoothstep(cover, cover + 0.26, cloudAt(cp));
              float toSun = smoothstep(cover - 0.04, cover + 0.34, cloudAt(cp + sd.xz * 0.11));
              float lit = exp(-toSun * 1.5) * (1.0 - 0.35 * d);
              vec3 amb = mix(hor, top, 0.35) * 0.95 + 0.05 * day;
              vec3 cc = amb * (0.72 - 0.2 * d) + sunCol * day * lit * (1.05 + 0.9 * pow(s, 8.0)) * (1.0 - cloudy * 0.75);
              cc = mix(cc, vec3(dot(cc, vec3(0.33))) * 0.92, cloudy * 0.8);
              c = mix(c, cc, d * smoothstep(0.015, 0.16, rd.y) * 0.94);
            }
            if (starAmt > 0.0) { // faint city stars, steady and round, over the glow of Dallas on the horizon
              vec3 sp = normalize(vDir) * 95.0, cl = floor(sp); float r0 = h(cl), w = max(0.035, length(fwidth(vDir / length(vDir))) * 95.0 * 0.42);
              if (r0 > 0.955 && y > 0.04) { vec3 st = normalize(cl + 0.3 + 0.4 * vec3(h(cl + 1.7), h(cl + 5.3), h(cl + 9.1))) * 95.0, in3 = abs(st - cl - 0.5); if (max(in3.x, max(in3.y, in3.z)) < 0.36) { float dd = length(sp - st); c += mix(vec3(1.0, 0.86, 0.72), vec3(0.78, 0.88, 1.0), h(cl + 3.3)) * (0.05 + 0.55 * pow(h(cl + 7.7), 9.0)) * exp(-dd * dd / (w * w)) * starAmt * smoothstep(0.04, 0.35, y); } }
              c = mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))) * vec3(0.92, 0.98, 1.12), 0.45 * starAmt); c += vec3(0.034, 0.024, 0.016) * exp(-max(y, 0.0) * 5.0) * starAmt;
            }
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    dome.frustumCulled = false;
    dome.renderOrder = -1;
    scene.add(dome);
    this.dome = dome;

    this.hemi = new THREE.HemisphereLight('#bcd6ff', '#5d6b3a', 0.9);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff4e2', 2.3);
    this.sun.castShadow = true;
    const coarse = matchMedia('(pointer: coarse)').matches;
    this.sun.shadow.mapSize.set(coarse ? 2048 : 4096, coarse ? 2048 : 4096);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -62; sc.right = sc.top = 62; sc.near = 1; sc.far = 400;
    this.sun.shadow.bias = -0.00035;
    this.sun.shadow.normalBias = 0.035;
    scene.add(this.sun, this.sun.target);

    scene.fog = new THREE.Fog('#b9d5ec', 250, 2400);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envScene = new THREE.Scene();
    this.envScene.add(new THREE.Mesh(dome.geometry, dome.material));
    this.envT = 0;

    this.buildSkyline();
    this.buildRain();
    this.fetchWeather();
    setInterval(() => this.fetchWeather(), 10 * 60 * 1000);
  }

  async fetchWeather() {
    try {
      const url = 'https://api.open-meteo.com/v1/forecast?latitude=32.8455&longitude=-96.7845&current=temperature_2m,weather_code&temperature_unit=fahrenheit';
      const j = await (await fetch(url)).json();
      const code = j.current.weather_code;
      const [label, kind] = WX[code] || ['Clear', 'clear'];
      this.live = { label, kind, tempF: Math.round(j.current.temperature_2m) };
    } catch { /* offline: keep defaults */ }
  }

  buildSkyline() {
    // Downtown Dallas sits ~7 km SSW of SMU; draw it scaled down at 2.6 km so it reads at the right size.
    const R = rng(214);
    const group = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: '#8a9bb2', fog: false, emissive: '#0d1a33', emissiveIntensity: 0 });
    this.skylineMat = mat;
    const k = 2600 / 7200;
    const parts = [];
    const tower = (x, z, w, d, h) => { const g = new THREE.BoxGeometry(w * k, h * k, d * k); g.translate(x * k, (h * k) / 2, z * k); parts.push(g); };
    for (let i = 0; i < 46; i++) tower((R() - 0.5) * 1500, (R() - 0.5) * 700, 30 + R() * 40, 30 + R() * 40, 60 + R() * R() * 200);
    tower(-80, 20, 55, 55, 280); // Bank of America Plaza
    tower(140, -60, 50, 50, 270); // Renaissance Tower
    tower(260, 60, 48, 48, 245); // Comerica
    tower(-300, 120, 44, 44, 200);
    const city = new THREE.Mesh(mergeGeometries(parts), mat);
    group.add(city);
    // green argon outline on BofA Plaza
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(55 * k, 280 * k, 55 * k)), new THREE.LineBasicMaterial({ color: '#36ff7a', fog: false, transparent: true, opacity: 0 }));
    edges.position.set(-80 * k, (280 * k) / 2, 20 * k);
    group.add(edges);
    this.argon = edges.material;
    // Reunion Tower
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(7 * k, 9 * k, 150 * k, 8), mat);
    shaft.position.set(-650 * k, 75 * k, 220 * k);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(26 * k, 16, 12), new THREE.MeshLambertMaterial({ color: '#b8c2cf', fog: false, emissive: '#ffffff', emissiveIntensity: 0 }));
    ball.position.set(-650 * k, 165 * k, 220 * k);
    this.ballMat = ball.material;
    group.add(shaft, ball);
    const dir = new THREE.Vector2(-1400, 7200).normalize();
    group.position.set(dir.x * 2600, -30, dir.y * 2600);
    group.lookAt(0, -30, 0);
    this.scene.add(group);
  }

  buildRain() {
    const N = 2500, pos = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) {
      const x = (Math.random() - 0.5) * 80, y = Math.random() * 40, z = (Math.random() - 0.5) * 80;
      pos.set([x, y, z, x + 0.05, y - 0.9, z], i * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#cfe0f5', transparent: true, opacity: 0.45 }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.scene.add(this.rain);
  }

  /** Hours (0-24) in Dallas. */
  dallasHours() {
    if (Object.hasOwn(TIME_PRESETS, this.timeMode)) return TIME_PRESETS[this.timeMode](sunTimes());
    if (typeof this.timeMode === 'number') return this.timeMode;
    // Traffic, sun and HUD all read the same second, including across DST changes.
    const now = Date.now(), second = Math.floor(now / 1000);
    if (second !== this.clockSecond) {
      const parts = dallasClock.formatToParts(now);
      const get = (t) => Number(parts.find((p) => p.type === t).value);
      this.clockHours = get('hour') + get('minute') / 60 + get('second') / 3600;
      this.clockSecond = second;
    }
    return this.clockHours;
  }
  clockText() {
    const h = this.dallasHours();
    let hh = Math.floor(h), mm = Math.floor(h * 60 + 1e-8) % 60;
    const ampm = hh >= 12 ? 'PM' : 'AM';
    hh = hh % 12 || 12;
    return `${hh}:${String(mm).padStart(2, '0')} ${ampm}`;
  }
  weather() {
    if (this.wxMode === 'real') return this.live;
    return { clear: { label: 'Sunny', kind: 'clear' }, cloudy: { label: 'Overcast', kind: 'cloudy' }, rain: { label: 'Rain', kind: 'rain' } }[this.wxMode];
  }
  weatherText() {
    const w = this.weather();
    let label = w.label;
    if (this.night > 0.6 && /sunny/i.test(label)) label = label.replace(/sunny/i, 'clear');
    return w.tempF != null && this.wxMode === 'real' ? `${label} · ${w.tempF}°F` : label;
  }

  update(dt, focus, elapsed, cam = null) {
    const hrs = this.dallasHours();
    // Rough solar path for Dallas (lat 32.8°): sunrise ~7, sunset ~18 in winter, wider in summer.
    const doy = (Date.now() / 86400000) % 365.25;
    const decl = 23.44 * Math.sin(((2 * Math.PI) / 365.25) * (doy - 81));
    const lat = 32.85 * (Math.PI / 180), d = decl * (Math.PI / 180);
    const ha = ((hrs - 12.6) * 15) * (Math.PI / 180); // solar noon ~12:35 CST-ish
    // east / north / up components of the sun vector
    const E = -Math.cos(d) * Math.sin(ha);
    const N = Math.sin(d) * Math.cos(lat) - Math.cos(d) * Math.cos(ha) * Math.sin(lat);
    const U = Math.sin(d) * Math.sin(lat) + Math.cos(d) * Math.cos(ha) * Math.cos(lat);
    const elDeg = (Math.asin(U) * 180) / Math.PI;
    const dir = new THREE.Vector3(E, U, -N).normalize(); // three: +x east, -z north
    const lightDir = dir.clone();
    if (elDeg < 4) { // moonlight from a fixed high angle
      lightDir.set(-0.3, 0.8, -0.4).normalize();
    }

    const w = this.weather();
    const cloudy = w.kind === 'cloudy' ? 0.85 : w.kind === 'rain' ? 1 : w.kind === 'partly' ? 0.25 : 0;
    this.cloudyAmt = lerp(this.cloudyAmt ?? cloudy, cloudy, Math.min(1, dt * 0.5));
    const p = palette(elDeg);
    this.uniforms.top.value.copy(p.top);
    this.uniforms.hor.value.copy(p.hor);
    this.uniforms.sunCol.value.copy(p.sun);
    this.uniforms.sunDir.value.copy(dir);
    this.uniforms.cloudy.value = this.cloudyAmt;
    this.night = 1 - smooth(-8, 4, elDeg);
    this.uniforms.starAmt.value = this.night * (1 - this.cloudyAmt);

    const day = smooth(-4, 18, elDeg);
    this.sun.color.copy(elDeg > 4 ? p.sun : new THREE.Color('#9fb4ff'));
    this.sun.intensity = elDeg > 4 ? lerp(1.7, 4.0, day) * (1 - this.cloudyAmt * 0.6) : 0.3;
    this.hemi.intensity = lerp(0.2, 0.62, day) * (1 - this.cloudyAmt * 0.15) + this.cloudyAmt * 0.25 * day;
    this.hemi.color.copy(p.hor).lerp(new THREE.Color('#fff6ea'), 0.6);
    this.hemi.groundColor.set(this.night > 0.5 ? '#1d2233' : '#6d6a52');

    const fogC = p.hor.clone();
    fogC.lerp(new THREE.Color('#9aa3ad').multiplyScalar(day + 0.15), this.cloudyAmt * 0.6);
    { // same city glow the sky dome shows at the horizon
      const n = this.uniforms.starAmt.value, l = fogC.r * 0.3 + fogC.g * 0.5 + fogC.b * 0.2, k = 0.45 * n;
      fogC.setRGB(fogC.r + (l * 0.92 - fogC.r) * k + 0.034 * n, fogC.g + (l * 0.98 - fogC.g) * k + 0.024 * n, fogC.b + (l * 1.12 - fogC.b) * k + 0.016 * n);
    }
    this.scene.fog.color.copy(fogC);
    this.scene.fog.near = w.kind === 'rain' ? 60 : 250;
    this.scene.fog.far = w.kind === 'rain' ? 900 : 2400;

    // the shadow box grows as the camera climbs, so aerial views keep their tree and building shadows
    const up = cam ? Math.max(0, cam.position.y - focus.y) : 0;
    const half = up < 14 ? 70 : up < 32 ? 130 : 230;
    const sc = this.sun.shadow.camera;
    if (sc.right !== half) {
      sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.far = 400 + half * 3;
      this.sun.shadow.normalBias = 0.035 * (half / 70);
      sc.updateProjectionMatrix();
    }
    this.sun.position.copy(focus).addScaledVector(lightDir, 200 + half);
    this.sun.target.position.copy(focus);

    this.uniforms.uTime.value = elapsed;
    this.uniforms.day.value = day;
    this.renderer.toneMappingExposure = lerp(1.42 + 0.55 * (1 - smooth(6, 22, elDeg)), 3.0, this.night); // eyes adapt after dark
    const sk = this.skylineMat; // seven kilometres of haze: the towers are little more than a darker patch of horizon
    sk.color.set('#1c2536').multiplyScalar(this.night > 0.5 ? 0.6 : 1);
    sk.emissive.copy(fogC).multiplyScalar(0.62).lerp(new THREE.Color('#ffd28a').multiplyScalar(0.13), this.night); sk.emissiveIntensity = 1;
    this.argon.opacity = this.night;
    this.ballMat.color.copy(sk.color); this.ballMat.emissive.copy(sk.emissive).lerp(new THREE.Color('#ffffff').multiplyScalar(0.8), this.night); this.ballMat.emissiveIntensity = 1;

    this.rain.visible = w.kind === 'rain';
    if (this.rain.visible) {
      const a = this.rain.geometry.attributes.position.array;
      for (let i = 0; i < a.length; i += 6) {
        a[i + 1] -= dt * 28; a[i + 4] -= dt * 28;
        if (a[i + 4] < 0) { a[i + 1] += 40; a[i + 4] += 40; }
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
      this.rain.position.set(focus.x, focus.y - 5, focus.z);
    }
    waterUniforms.uTime.value = elapsed; waterUniforms.uSun.value.copy(this.sun.color).multiplyScalar(this.sun.intensity / 4); waterUniforms.uSunDir.value.copy(lightDir);
    this.elevation = elDeg;
    this.envT -= dt;
    if (this.envT <= 0) {
      this.envT = 6;
      const rt = this.pmrem.fromScene(this.envScene, 0, 1, 5000);
      this.envRT?.dispose();
      this.envRT = rt;
      this.scene.environment = rt.texture;
      this.scene.environmentIntensity = 0.72;
    }
  }
}
