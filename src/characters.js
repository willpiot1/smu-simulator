import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const matCache = new Map();
export function mat(hex) {
  let m = matCache.get(hex);
  if (!m) { m = new THREE.MeshLambertMaterial({ color: hex }); matCache.set(hex, m); }
  return m;
}
function box(w, h, d, hex, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(hex));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

const vcMat = new THREE.MeshLambertMaterial({ vertexColors: true });
/** Merge a group's direct mesh children into a single vertex-coloured mesh (fewer draw calls). */
function bake(group) {
  const meshes = group.children.filter((c) => c.isMesh);
  if (meshes.length < 2) return;
  const geos = meshes.map((m) => {
    m.updateMatrix();
    const g = m.geometry.clone().applyMatrix4(m.matrix).toNonIndexed();
    g.deleteAttribute('uv');
    const n = g.attributes.position.count, c = m.material.color, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return g;
  });
  for (const m of meshes) group.remove(m);
  const merged = new THREE.Mesh(mergeGeometries(geos), vcMat);
  merged.castShadow = true;
  group.add(merged);
}

export const LOOKS = {
  suit: ['student', 'spidey', 'stealth'],
  shirt: ['#c8102e', '#354ca1', '#f4f4f0', '#9aa1a8', '#1d1f24', '#f2b6c6', '#7fb2e5', '#2f6b4a'],
  pants: ['#c9b48d', '#2b3a5c', '#1f2024', '#7a7d82', '#e9e4d8', '#5b4636'],
  skin: ['#f3d2b8', '#e5b590', '#c68b62', '#9a6440', '#6b4129'],
  hair: ['#1e1712', '#4a3020', '#8a5a33', '#d6b16a', '#b5462a', '#e8e2d6'],
  hairStyle: ['short', 'long', 'bun', 'buzz'],
  hat: ['none', 'cap', 'cowboy', 'beanie'],
};
export function randomLook(R = Math.random) {
  const p = (a) => a[Math.floor(R() * a.length)];
  // SMU red & blue are over-represented on campus
  const shirt = R() < 0.45 ? (R() < 0.6 ? '#c8102e' : '#354ca1') : p(LOOKS.shirt);
  return {
    suit: 'student',
    shirt, pants: p(LOOKS.pants), skin: p(LOOKS.skin), hair: p(LOOKS.hair), hairStyle: p(LOOKS.hairStyle),
    hat: R() < 0.72 ? 'none' : p(['cap', 'cap', 'cowboy', 'beanie']), backpack: R() < 0.55,
  };
}

/** A blocky student (or Spider-Mustang). Origin at the feet, facing +z. */
export function makePerson(look) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const suit = look.suit || 'student';
  const spidey = suit === 'spidey' || suit === 'stealth';
  const primaryC = suit === 'spidey' ? '#d01228' : suit === 'stealth' ? '#17191f' : look.shirt;
  const secondaryC = suit === 'spidey' ? '#1b479e' : suit === 'stealth' ? '#252932' : look.pants;
  const bootC = suit === 'spidey' ? '#d01228' : suit === 'stealth' ? '#17191f' : '#f2f2ef';

  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-0.11, 0.88, 0); legR.position.set(0.11, 0.88, 0);
  for (const leg of [legL, legR]) {
    if (spidey) {
      leg.add(box(0.17, 0.52, 0.2, secondaryC, 0, -0.26, 0));
      leg.add(box(0.175, 0.3, 0.21, primaryC, 0, -0.66, 0));
      leg.add(box(0.18, 0.1, 0.28, bootC, 0, -0.83, 0.04));
    } else {
      leg.add(box(0.17, 0.8, 0.2, look.pants, 0, -0.4, 0));
      leg.add(box(0.18, 0.1, 0.28, '#f2f2ef', 0, -0.83, 0.04));
    }
    body.add(leg);
  }
  const torso = box(0.44, 0.6, 0.26, primaryC, 0, 1.18, 0);
  body.add(torso);
  if (spidey) {
    // side panels & belt + spider chest emblem
    body.add(box(0.08, 0.42, 0.27, secondaryC, -0.2, 1.12, 0));
    body.add(box(0.08, 0.42, 0.27, secondaryC, 0.2, 1.12, 0));
    body.add(box(0.45, 0.07, 0.27, primaryC, 0, 0.91, 0));
    const embC = suit === 'stealth' ? '#f4f6fa' : '#111216';
    body.add(box(0.1, 0.12, 0.02, embC, 0, 1.24, 0.135));
    body.add(box(0.22, 0.03, 0.02, embC, 0, 1.26, 0.135));
    body.add(box(0.2, 0.03, 0.02, embC, 0, 1.2, 0.135));
    body.add(box(0.14, 0.16, 0.02, suit === 'stealth' ? '#f4f6fa' : '#d01228', 0, 1.22, -0.135));
  }
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-0.29, 1.44, 0); armR.position.set(0.29, 1.44, 0);
  for (const arm of [armL, armR]) {
    if (spidey) {
      arm.add(box(0.13, 0.36, 0.15, secondaryC, 0, -0.17, 0));
      arm.add(box(0.115, 0.29, 0.125, primaryC, 0, -0.48, 0));
      // wrist web-shooter cuff
      arm.add(box(0.13, 0.05, 0.14, '#c8cfd8', 0, -0.52, 0));
    } else {
      arm.add(box(0.13, 0.36, 0.15, look.shirt, 0, -0.17, 0));
      arm.add(box(0.11, 0.28, 0.12, look.skin, 0, -0.48, 0));
    }
    body.add(arm);
  }
  const head = new THREE.Group();
  head.position.set(0, 1.5, 0);
  body.add(head);
  if (spidey) {
    head.add(box(0.12, 0.06, 0.12, primaryC, 0, 0.02, 0));
    head.add(box(0.3, 0.31, 0.28, primaryC, 0, 0.195, 0));
    // iconic expressive white Spider-Man lenses with black rims
    for (const s of [-1, 1]) {
      const rim = box(0.105, 0.085, 0.02, '#111216', s * 0.075, 0.22, 0.142);
      rim.rotation.z = s * 0.24;
      const lens = box(0.075, 0.055, 0.022, '#f8fbff', s * 0.075, 0.22, 0.146);
      lens.rotation.z = s * 0.24;
      head.add(rim, lens);
    }
  } else {
    head.add(box(0.11, 0.06, 0.11, look.skin, 0, 0.02, 0));
    head.add(box(0.3, 0.3, 0.28, look.skin, 0, 0.19, 0));
    head.add(box(0.04, 0.04, 0.02, '#1b1b1f', -0.07, 0.21, 0.145));
    head.add(box(0.04, 0.04, 0.02, '#1b1b1f', 0.07, 0.21, 0.145));
    const hc = look.hair;
    if (look.hairStyle !== 'buzz' || look.hat === 'none') head.add(box(0.32, look.hairStyle === 'buzz' ? 0.05 : 0.1, 0.3, hc, 0, 0.36, -0.01));
    if (look.hairStyle === 'long') { head.add(box(0.32, 0.38, 0.08, hc, 0, 0.15, -0.14)); head.add(box(0.05, 0.25, 0.26, hc, -0.16, 0.22, -0.01)); head.add(box(0.05, 0.25, 0.26, hc, 0.16, 0.22, -0.01)); }
    if (look.hairStyle === 'bun') head.add(box(0.14, 0.12, 0.14, hc, 0, 0.45, -0.1));
    if (look.hairStyle === 'short') head.add(box(0.32, 0.12, 0.06, hc, 0, 0.3, -0.13));
    if (look.hat === 'cap') { head.add(box(0.33, 0.1, 0.31, '#c8102e', 0, 0.38, 0)); head.add(box(0.28, 0.03, 0.16, '#c8102e', 0, 0.34, 0.2)); }
    if (look.hat === 'cowboy') { head.add(box(0.56, 0.03, 0.52, '#c9a46a', 0, 0.36, 0)); head.add(box(0.3, 0.16, 0.28, '#c9a46a', 0, 0.45, 0)); head.add(box(0.31, 0.04, 0.29, '#5b3a22', 0, 0.39, 0)); }
    if (look.hat === 'beanie') head.add(box(0.33, 0.16, 0.31, '#354ca1', 0, 0.4, 0));
    if (look.backpack) body.add(box(0.36, 0.42, 0.16, look.shirt === '#1d1f24' ? '#354ca1' : '#26282e', 0, 1.15, -0.2));
  }
  for (const part of [body, legL, legR, armL, armR, head]) bake(part);

  g.userData = { body, legL, legR, armL, armR, head, phase: Math.random() * 6, riding: false, pose: 'walk', swingHand: 1, steerLean: 0 };
  return g;
}

/** Drive walk/run/bike/scooter/web-swing animation. speed in m/s. */
export function animatePerson(p, speed, dt, airborne = false) {
  const u = p.userData;
  const pose = u.pose || (u.riding ? 'bike' : 'walk');

  if (pose === 'swing') {
    // Classic Spider-Man web-swinging pose: shooting hand raised straight up, knees tucked
    const hand = u.swingHand || 1; // 1 = right, -1 = left
    u.armR.rotation.x = hand > 0 ? -2.85 : 0.45;
    u.armL.rotation.x = hand < 0 ? -2.85 : 0.45;
    u.armR.rotation.z = hand > 0 ? -0.15 : -0.55;
    u.armL.rotation.z = hand < 0 ? 0.15 : 0.55;
    u.legL.rotation.x = -0.85;
    u.legR.rotation.x = -0.35;
    u.body.rotation.x = THREE.MathUtils.clamp(0.18 + speed * 0.014, 0.18, 0.65);
    u.body.rotation.z = THREE.MathUtils.clamp(-(u.steerLean || 0) * 0.45, -0.5, 0.5);
    u.body.position.y = 0.05;
    return;
  }

  if (pose === 'air_acro') {
    // Mid-air acrobatic web-launch / dive pose
    u.phase += dt * 7;
    u.armL.rotation.x = -2.1 + Math.sin(u.phase) * 0.25;
    u.armR.rotation.x = -1.6 - Math.sin(u.phase) * 0.25;
    u.armL.rotation.z = 0.55; u.armR.rotation.z = -0.55;
    u.legL.rotation.x = -0.95; u.legR.rotation.x = -0.45;
    u.body.rotation.x = THREE.MathUtils.clamp(0.32 + speed * 0.012, 0.25, 0.72);
    u.body.rotation.z = THREE.MathUtils.lerp(u.body.rotation.z || 0, 0, Math.min(1, dt * 6));
    u.body.position.y = 0;
    return;
  }

  if (pose === 'scooter') {
    // Standing electric scooter rider stance: one foot forward, hands on tall handlebar, leaning into turns
    u.legL.rotation.x = -0.22;
    u.legR.rotation.x = 0.24;
    u.armL.rotation.x = u.armR.rotation.x = -1.18;
    u.armL.rotation.z = 0.08; u.armR.rotation.z = -0.08;
    u.body.rotation.x = 0.08 + Math.min(0.14, speed * 0.008);
    u.body.rotation.z = THREE.MathUtils.clamp(-(u.steerLean || 0) * 0.28, -0.26, 0.26);
    u.body.position.y = 0;
    return;
  }

  if (pose === 'bike' || u.riding) {
    u.phase += dt * (2 + speed * 0.9);
    const s = Math.sin(u.phase);
    u.legL.rotation.x = -1.1 + s * 0.45; u.legR.rotation.x = -1.1 - s * 0.45;
    u.armL.rotation.x = u.armR.rotation.x = -1.0;
    u.armL.rotation.z = 0.05; u.armR.rotation.z = -0.05;
    u.body.rotation.x = 0.12;
    u.body.rotation.z = 0;
    u.body.position.y = 0;
    return;
  }

  const amt = Math.min(1, speed / 4);
  u.phase += dt * (speed > 0.1 ? 3.2 + speed * 1.25 : 1.5);
  const s = Math.sin(u.phase);
  const swing = airborne ? 0.5 : (0.25 + amt * 0.55) * Math.min(1, speed * 2);
  u.legL.rotation.x = s * swing; u.legR.rotation.x = -s * swing;
  u.armL.rotation.x = -s * swing * 0.9; u.armR.rotation.x = s * swing * 0.9;
  u.armL.rotation.z = 0.05; u.armR.rotation.z = -0.05;
  u.body.position.y = speed > 0.1 && !airborne ? Math.abs(Math.cos(u.phase)) * 0.05 * amt : Math.sin(u.phase * 0.7) * 0.006;
  u.body.rotation.x = amt * 0.12;
  u.body.rotation.z = 0;
}

/** Wave both arms (celebration / tagging). */
export function cheer(p, t) {
  const u = p.userData;
  u.armL.rotation.x = u.armR.rotation.x = Math.PI + Math.sin(t * 12) * 0.3;
}

export function makeBike() {
  const g = new THREE.Group();
  const frameC = '#c8102e';
  const wheelGeo = new THREE.TorusGeometry(0.34, 0.045, 6, 18);
  const wheels = [];
  for (const z of [-0.55, 0.55]) {
    const w = new THREE.Mesh(wheelGeo, mat('#1c1c1f'));
    w.rotation.y = Math.PI / 2;
    w.position.set(0, 0.36, z);
    w.castShadow = true;
    g.add(w);
    wheels.push(w);
    const hub = box(0.05, 0.05, 0.05, '#bbbbbb', 0, 0.36, z);
    g.add(hub);
  }
  const bar = (len, x, y, z, rx) => { const b = box(0.05, len, 0.05, frameC, x, y, z); b.rotation.x = rx; g.add(b); };
  bar(0.95, 0, 0.62, 0, Math.PI / 2);
  bar(0.6, 0, 0.55, -0.2, -0.5);
  bar(0.6, 0, 0.55, 0.35, 0.35);
  g.add(box(0.2, 0.06, 0.26, '#1c1c1f', 0, 0.86, -0.2)); // seat
  g.add(box(0.5, 0.04, 0.04, '#d0d0d0', 0, 0.98, 0.48)); // handlebar
  g.add(box(0.04, 0.4, 0.04, frameC, 0, 0.8, 0.5));
  const basket = box(0.3, 0.18, 0.22, '#7a5a3a', 0, 0.9, 0.66);
  g.add(basket);
  g.userData.wheels = wheels;
  return g;
}

export const SCOOTER_BRANDS = [
  { name: 'SMU Mustang', accent: '#c8102e', stem: '#1e222b', led: '#ff3b5c' },
  { name: 'Lime', accent: '#32d74b', stem: '#f2f4f7', led: '#48ff68' },
  { name: 'Bird', accent: '#354ca1', stem: '#22262e', led: '#52a8ff' },
  { name: 'Spin', accent: '#ff6b2c', stem: '#202226', led: '#ff9642' },
];

/** Electric campus scooter. Origin at ground between wheels, facing +z. */
export function makeScooter(brand = SCOOTER_BRANDS[0]) {
  const g = new THREE.Group();
  const wheelGeo = new THREE.TorusGeometry(0.14, 0.04, 8, 16);
  const rimGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.05, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const wheels = [];
  for (const z of [-0.46, 0.48]) {
    const w = new THREE.Group();
    w.position.set(0, 0.18, z);
    const tire = new THREE.Mesh(wheelGeo, mat('#18191d'));
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, mat(brand.accent));
    w.add(tire, rim);
    g.add(w);
    wheels.push(w);
  }
  // deck + grip tape + glowing LED side rails
  g.add(box(0.24, 0.06, 0.86, brand.stem, 0, 0.18, 0));
  g.add(box(0.2, 0.015, 0.78, '#141518', 0, 0.215, -0.02));
  const ledMat = new THREE.MeshBasicMaterial({ color: brand.led });
  for (const sx of [-0.125, 0.125]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.024, 0.68), ledMat);
    strip.position.set(sx, 0.18, 0);
    g.add(strip);
  }
  // rear fender + glowing red taillight
  g.add(box(0.11, 0.07, 0.22, brand.accent, 0, 0.28, -0.44));
  const tailMat = new THREE.MeshBasicMaterial({ color: '#ff2442' });
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.03), tailMat);
  tail.position.set(0, 0.28, -0.56);
  g.add(tail);
  // angled neck & tall steering stem
  const neck = box(0.08, 0.26, 0.08, brand.accent, 0, 0.28, 0.42);
  neck.rotation.x = -0.35;
  g.add(neck);
  const stem = box(0.065, 0.96, 0.065, brand.stem, 0, 0.74, 0.38);
  stem.rotation.x = -0.14;
  g.add(stem);
  // brand accent band on stem
  const band = box(0.072, 0.28, 0.072, brand.accent, 0, 0.76, 0.375);
  band.rotation.x = -0.14;
  g.add(band);
  // handlebars + grips + mini dashboard + bright LED headlight
  g.add(box(0.54, 0.045, 0.045, '#202226', 0, 1.2, 0.31));
  g.add(box(0.13, 0.055, 0.055, brand.accent, -0.23, 1.2, 0.31));
  g.add(box(0.13, 0.055, 0.055, brand.accent, 0.23, 1.2, 0.31));
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.025, 0.07), new THREE.MeshBasicMaterial({ color: '#58ff9a' }));
  dash.position.set(0, 1.23, 0.32);
  g.add(dash);
  const headMat = new THREE.MeshBasicMaterial({ color: '#f5fbff' });
  const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.04), headMat);
  headlight.position.set(0, 1.13, 0.36);
  g.add(headlight);
  g.userData = { wheels, brand, headlight, tail };
  return g;
}

/** Peruna: a black Shetland pony with a red & blue blanket. Origin at the hooves, facing +z. */
export function makePony() {
  const g = new THREE.Group();
  const black = '#16161a';
  const body = new THREE.Group();
  g.add(body);
  body.add(box(0.45, 0.42, 0.95, black, 0, 0.78, 0));
  body.add(box(0.47, 0.3, 0.5, '#c8102e', 0, 0.86, -0.05));
  body.add(box(0.48, 0.08, 0.5, '#354ca1', 0, 0.72, -0.05));
  const neck = new THREE.Group();
  neck.position.set(0, 0.92, 0.42);
  neck.rotation.x = -0.6;
  neck.add(box(0.24, 0.5, 0.26, black, 0, 0.22, 0));
  neck.add(box(0.06, 0.5, 0.22, '#0b0b0d', 0, 0.26, -0.13));
  const head = box(0.24, 0.24, 0.46, black, 0, 0.5, 0.12);
  head.rotation.x = 0.9;
  neck.add(head);
  const blaze = box(0.06, 0.03, 0.3, '#f4f4f0', 0, 0.62, 0.16); blaze.rotation.x = 0.9; neck.add(blaze);
  neck.add(box(0.06, 0.12, 0.05, black, -0.08, 0.72, -0.02));
  neck.add(box(0.06, 0.12, 0.05, black, 0.08, 0.72, -0.02));
  body.add(neck);
  const tail = box(0.1, 0.45, 0.1, '#0b0b0d', 0, 0.68, -0.52);
  tail.rotation.x = 0.4;
  body.add(tail);
  const legs = [];
  for (const [x, z] of [[-0.15, 0.36], [0.15, 0.36], [-0.15, -0.36], [0.15, -0.36]]) {
    const leg = new THREE.Group();
    leg.position.set(x, 0.6, z);
    leg.add(box(0.11, 0.6, 0.12, black, 0, -0.3, 0));
    leg.add(box(0.12, 0.06, 0.14, '#3a3a3a', 0, -0.58, 0.01));
    body.add(leg);
    legs.push(leg);
  }
  g.userData = { body, legs, neck, tail, phase: 0 };
  return g;
}
export function animatePony(p, speed, dt) {
  const u = p.userData;
  u.phase += dt * (speed > 0.2 ? 4 + speed * 1.6 : 1);
  const s = Math.sin(u.phase), amt = Math.min(1, speed / 3);
  u.legs[0].rotation.x = s * 0.7 * amt; u.legs[3].rotation.x = s * 0.7 * amt;
  u.legs[1].rotation.x = -s * 0.7 * amt; u.legs[2].rotation.x = -s * 0.7 * amt;
  u.body.position.y = Math.abs(Math.cos(u.phase)) * 0.08 * amt;
  u.neck.rotation.x = -0.6 + Math.sin(u.phase) * 0.12 * amt + (speed < 0.2 ? Math.sin(u.phase * 0.5) * 0.15 + 0.25 : 0);
  u.tail.rotation.z = Math.sin(u.phase * 1.3) * 0.3;
}
