import { slim } from './lite.js';
import { applyLamplight } from './nightlight.js';
import * as THREE from 'three';
import { buildFir, firRadius, starGeometry, luminaria } from './holiday.js';
import { makePerson, animatePerson, makePony, animatePony, randomLook, cheer } from './characters.js';
import { rng, pointInPoly, toPts } from './world.js';
import { merge } from './furniture.js';
import { terrainHeight } from './terrain.js';

// Campus events: Game Day on the Boulevard / Ford Stadium, and the Celebration of Lights on the Main Quad.

/** Today's date in Dallas, whatever the viewer's time zone. */
export function dallasDate() {
  return new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Chicago' }));
}
/** Home-game Saturdays: every Saturday from September through November. */
export const gameDaySeason = (d = dallasDate()) => d.getDay() === 6 && d.getMonth() >= 8 && d.getMonth() <= 10;
/** Holiday lights: from the week before Thanksgiving through New Year's Eve. */
export const lightsSeason = (d = dallasDate()) => (d.getMonth() === 10 && d.getDate() >= 20) || d.getMonth() === 11;

// ---------------------------------------------------------------- shared audio
let actx = null;
function audio() {
  if (!actx) {
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      const wake = () => actx.state === 'suspended' && actx.resume();
      for (const t of ['pointerdown', 'keydown', 'padpress']) addEventListener(t, wake);
    } catch { actx = null; }
  }
  return actx;
}
let noiseBuf = null;
function noise(ctx) {
  if (noiseBuf) return noiseBuf;
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
function hit(ctx, when, { freq = 0, dur = 0.12, vol = 0.1, type = 'noise', lp = 3000, sweep = 0 }) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, when);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  let src;
  if (type === 'noise') { src = ctx.createBufferSource(); src.buffer = noise(ctx); }
  else { src = ctx.createOscillator(); src.type = type; src.frequency.setValueAtTime(freq, when); if (sweep) src.frequency.exponentialRampToValueAtTime(sweep, when + dur); }
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(when); src.stop(when + dur + 0.05);
}

const GAME_LINES = [
  'Pony up! Kickoff’s soon!', 'Who brought the brisket?', 'Boulevarding season is the best season.', 'Cornhole, loser buys the queso.',
  'Mustang Band just went by. Chills.', 'I’ve been here since 8am. No regrets.', 'Is it a 6pm kickoff? Perfect.', 'Did you see Peruna?!',
  'Red and blue, head to toe.', 'Ford Stadium is going to be loud tonight.', 'Grab a plate, there’s plenty.', 'Touchdown Mustangs!',
];
const CAROL_LINES = ['♪ Silent night, holy night ♪', '♪ Joy to the world ♪', '♪ Deck the halls with boughs of holly ♪', '♪ O come, all ye faithful ♪', 'Happy holidays from the Hilltop!', 'Merry Christmas, Mustangs!'];

function flagTexture(text, bg) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 160);
  g.fillStyle = '#ffffff'; g.fillRect(0, 128, 256, 10);
  g.font = '800 64px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function smokeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(230,230,230,0.55)'); gr.addColorStop(1, 'rgba(230,230,230,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// Don't allocate hundreds of hidden skeletons and their meshes on a phone.
// When a seasonal event first turns on, give the new objects the same lighting
// and geometry preparation as the rest of the campus.
function prepareEvent(event) {
  if (event.ready) return;
  event.build();
  const finish = root => {
    applyLamplight(root, terrainHeight(-14, 34));
    slim(root);
  };
  finish(event.group);
  for (const extra of event.extras) finish(extra.model);
}

// ================================================================= GAME DAY
export class GameDay {
  constructor(scene, world, landmarks, npcs) {
    this.scene = scene; this.world = world; this.L = landmarks; this.npcs = npcs;
    this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    this.active = false;
    this.extras = []; this.band = []; this.smoke = []; this.flags = [];
    this.uniforms = { uTime: { value: 0 }, uExcite: { value: 0 }, uWave: { value: 0 }, uCenter: { value: new THREE.Vector2() } };
    this.score = { home: 0, away: 0 };
    this.nextTD = 25; this.excite = 0; this.flashT = 0; this.waveT = 0; this.nextWave = 40;
    this.beat = 0;
  }

  build() {
    this.ready = true;
    const R = rng(1911);
    this.tailgate(R);
    this.marchingBand(R);
    this.stadiumCrowd(R);
    this.perunaRun();
    this.extras.forEach((n) => { n.mode = 'hidden'; });
  }

  // ----- tailgaters, grills, flags and cornhole along the Boulevard tents -----
  tailgate(R) {
    // Only build tents when the event is prepared. Keep the band lane
    // open, leave room for mature trunks and keep tables off the asphalt.
    const spots = [], posts = [], tables = [], canopies = [[],[],[]];
    this.tables = [];
    for (let z = 292; z < 470; z += 8.5) for (const side of [-1,1]) {
      if (R() < .15) continue;
      const x = this.L.boulevardXAt(z) + side * 6.26;
      if (this.L.treeCrowns.some(([a,,b]) => Math.abs(a-x)<2.35 && Math.abs(b-z)<2.35)) continue;
      const y = terrainHeight(x,z);
      spots.push([x,z,side]);
      canopies[Math.floor(R()*3)].push(new THREE.ConeGeometry(2.54,1,4).rotateY(Math.PI/4).translate(x,y+3,z),
        new THREE.BoxGeometry(3.59,.14,3.59).translate(x,y+2.44,z));
      for (const dx of [-1.6,1.6]) for (const dz of [-1.6,1.6]) {
        const d = terrainHeight(x+dx,z+dz);
        posts.push(new THREE.CylinderGeometry(.04,.04,y+2.55-d,6).translate(x+dx,(y+2.45+d)/2,z+dz));
        posts.push(new THREE.CylinderGeometry(.032,.032,.94,6).translate(x+dx*.48,y+.3,z+dz*.19));
      }
      tables.push(new THREE.BoxGeometry(1.8,.08,.8).translate(x,y+.8,z));
      this.tables.push(this.world.addCircleCollider(x,z,.9,y+1));
    }
    const add = (parts,color) => {
      if (!parts.length) return;
      const o = new THREE.Mesh(merge(parts),new THREE.MeshStandardMaterial({color}));
      o.castShadow = o.receiveShadow = true;
      this.group.add(o);
    };
    canopies.forEach((parts,i) => add(parts,['#c8102e','#354ca1','#f4f4f0'][i]));
    add(posts,'#b7b9bb');
    add(tables,'#f4f4f0');
    this.setTables(false);
    const grillMat = new THREE.MeshStandardMaterial({ color: '#1b1c1f', roughness: 0.4, metalness: 0.6 });
    const smokeMat = new THREE.SpriteMaterial({ map: smokeTexture(), transparent: true, depthWrite: false, opacity: 0.7 });
    const flagMats = [flagTexture('SMU', '#c8102e'), flagTexture('PONY UP', '#354ca1'), flagTexture('SMU', '#354ca1'), flagTexture('MUSTANGS', '#c8102e')]
      .map((map) => new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.8 }));
    const poleMat = new THREE.MeshStandardMaterial({ color: '#d8d8d8', metalness: 0.6, roughness: 0.3 });
    const boardMats = [new THREE.MeshStandardMaterial({ color: '#c8102e', roughness: 0.7 }), new THREE.MeshStandardMaterial({ color: '#354ca1', roughness: 0.7 })];
    const holeMat = new THREE.MeshBasicMaterial({ color: '#111111' });
    const shirtFor = () => (R() < 0.85 ? (R() < 0.6 ? '#c8102e' : '#354ca1') : '#f4f4f0');
    spots.forEach(([x, z, side], i) => {
      const toward = -side; // the Boulevard's centre line
      // two or three fans gathered at the tent's table
      const n = 2 + (R() < 0.4 ? 1 : 0);
      for (let k = 0; k < n; k++) {
        const px = x + toward * (1.7 + R() * 0.8), pz = z + (k - (n - 1) / 2) * 1.3 + (R() - 0.5) * 0.4;
        if (this.world.solidAt(px, this.world.groundHeight(px, pz) + 1, pz)) continue;
        const look = randomLook(R); look.shirt = shirtFor(); if (R() < 0.25) look.hat = 'cowboy';
        const yaw = Math.atan2(x - px, z - pz) + (R() - 0.5) * 0.8;
        this.extras.push(this.npcs.add({ look, x: px, z: pz, yaw, mode: 'idle', lines: GAME_LINES }));
      }
      const gy = terrainHeight(x, z);
      // flag on every other tent
      if (i % 2 === 0) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 4.2, 6), poleMat);
        pole.position.set(x + side * 2.2, gy + 2.1, z + 2.2);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.75), flagMats[Math.floor(R() * flagMats.length)]);
        flag.geometry.translate(0.6, 0, 0);
        flag.position.set(x + side * 2.2, gy + 3.75, z + 2.2);
        flag.rotation.y = R() * Math.PI;
        this.group.add(pole, flag);
        this.flags.push({ flag, base: flag.rotation.y, ph: R() * 6 });
      }
      // kettle grill with drifting smoke
      if (R() < 0.4) {
        const gx = x + side * 2.4, gz = z - 2.0;
        const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), grillMat);
        bowl.position.set(gx, gy + 0.75, gz);
        const lid = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), grillMat);
        lid.position.set(gx, gy + 0.78, gz); lid.rotation.x = -1.1;
        const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 4), grillMat);
        legs.position.set(gx, gy + 0.3, gz);
        this.group.add(bowl, lid, legs);
        for (let k = 0; k < 4; k++) {
          const s = new THREE.Sprite(smokeMat); s.position.set(gx, gy + 1, gz); this.group.add(s);
          this.smoke.push({ s, x: gx, y: gy + 0.9, z: gz, t: k / 4 });
        }
      }
      // cornhole on the lawn side of some tents
      if (R() < 0.25) {
        for (const e of [-1, 1]) {
          const bx = x + side * 4.5, bz = z + e * 4.2;
          if (this.world.solidAt(bx, this.world.groundHeight(bx, bz) + 0.3, bz)) continue;
          const by = terrainHeight(bx, bz);
          const board = new THREE.Group(); board.position.set(bx, by, bz); board.rotation.y = e > 0 ? Math.PI : 0;
          const top = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 1.2), boardMats[(i + (e > 0 ? 1 : 0)) % 2]);
          top.position.set(0, 0.17, 0); top.rotation.x = 0.22;
          const hole = new THREE.Mesh(new THREE.CircleGeometry(0.075, 12), holeMat);
          hole.rotation.x = -Math.PI / 2 + 0.22; hole.position.set(0, 0.24, -0.3);
          board.add(top, hole); this.group.add(board);
        }
      }
    });
  }

  // ----- the Mustang Band marching up and down Bishop Boulevard -----
  marchingBand(R) {
    if (!this.L.boulevardXAt) return;
    const gold = new THREE.MeshStandardMaterial({ color: '#d9b44a', metalness: 0.9, roughness: 0.25 });
    const drumMat = new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.5 });
    const ROWS = 5, COLS = 6;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const look = { ...randomLook(R), shirt: '#354ca1', pants: '#f4f4f0', hat: 'cap', backpack: false };
      const n = this.npcs.add({ look, x: 0, z: 0, mode: 'scripted', name: 'Mustang Band', lines: ['Pony up!', 'Hit it!', 'Mustang Band, coming through!', 'Go Mustangs!'] });
      const m = n.model;
      if (r === ROWS - 1) { // drumline at the back
        const d = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 14), drumMat); d.position.set(0, 1.0, 0.28); d.rotation.x = Math.PI / 2; m.add(d);
      } else if (r === ROWS - 2) { // sousaphones
        const t = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.06, 6, 16), gold); t.position.set(0, 1.3, 0); t.rotation.set(Math.PI / 2, 0, 0.3); m.add(t);
        const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.06, 0.45, 14, 1, true), gold); bell.position.set(0.18, 2.05, -0.05); bell.rotation.x = -0.4; m.add(bell);
      } else { // brass
        const tp = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.07, 0.45, 8), gold); tp.position.set(0, 1.5, 0.36); tp.rotation.x = Math.PI / 2; m.add(tp);
      }
      n.band = { r, c };
      this.band.push(n); this.extras.push(n);
    }
    this.bandZ = 300; this.bandDir = 1;
  }

  // ----- a sold-out bowl: instanced fans that bounce, roar and do the wave -----
  stadiumCrowd(R) {
    const S = this.L.stadiumInfo;
    if (!S) return;
    const { cx, cz, base, pts, INNER, TOP, ROWS, isSouthGap } = S;
    this.uniforms.uCenter.value.set(cx, cz);
    const spots = [];
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % pts.length];
      if (isSouthGap((p0[0] + p1[0]) / 2 - cx, (p0[1] + p1[1]) / 2 - cz)) continue;
      for (let r = 0; r < ROWS; r++) {
        const s = INNER + ((1 - INNER) * (r + 0.55)) / ROWS, y = base + 1.35 + ((TOP - 1.35) * (r + 1)) / ROWS;
        const ax = cx + (p0[0] - cx) * s, az = cz + (p0[1] - cz) * s, bx = cx + (p1[0] - cx) * s, bz = cz + (p1[1] - cz) * s;
        const L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / 0.62);
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n;
          if (i % 2 === 0 && t > 0.43 && t < 0.57) continue; // aisle
          if (R() > 0.66) continue;
          const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
          spots.push([x, y, z, Math.atan2(cx - x, cz - z)]);
        }
      }
    }
    // a fan seen from across the bowl: sloped shoulders, bent arms, round head
    const torso = merge([new THREE.LatheGeometry([[0.17, 0.34], [0.165, 0.62], [0.215, 0.88], [0.17, 0.99], [0.06, 1.03]].map(([x, y]) => new THREE.Vector2(x, y)), 7).scale(1, 1, 0.62),
      ...[-1, 1].map((k) => new THREE.CylinderGeometry(0.05, 0.045, 0.42, 5, 1, true).rotateX(-0.5).rotateZ(k * 0.16).translate(k * 0.235, 0.74, 0.07))]);
    const head = new THREE.IcosahedronGeometry(0.115, 1).scale(0.9, 1.15, 1).translate(0, 1.16, 0.02);
    const patch = (m) => {
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, this.uniforms);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uExcite, uWave; uniform vec2 uCenter;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
            float ph = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831;
            float bounce = max(0.0, sin(uTime * (2.5 + uExcite * 7.0) + ph)) * (0.03 + uExcite * 0.32);
            float ang = atan(ip.z - uCenter.y, ip.x - uCenter.x);
            float wave = smoothstep(0.82, 1.0, sin(ang * 1.0 - uTime * 1.7)) * uWave * 0.55;
            transformed.y += bounce + wave;`);
      };
      return m;
    };
    const shirtM = patch(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }));
    const headM = patch(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 }));
    const bodies = new THREE.InstancedMesh(torso, shirtM, spots.length);
    const heads = new THREE.InstancedMesh(head, headM, spots.length);
    const shirts = ['#c8102e', '#c8102e', '#c8102e', '#354ca1', '#354ca1', '#f4f4f0', '#1f2024'].map((c) => new THREE.Color(c));
    const skins = ['#f3d2b8', '#e5b590', '#c68b62', '#9a6440', '#6b4129'].map((c) => new THREE.Color(c));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);
    spots.forEach(([x, y, z, yaw], i) => {
      q.setFromAxisAngle(up, yaw); P.set(x, y, z); m4.compose(P, q, S1);
      bodies.setMatrixAt(i, m4); heads.setMatrixAt(i, m4);
      bodies.setColorAt(i, shirts[Math.floor(R() * shirts.length)]); heads.setColorAt(i, skins[Math.floor(R() * skins.length)]);
    });
    bodies.computeBoundingSphere(); heads.computeBoundingSphere();
    this.group.add(bodies, heads);
    this.crowdCount = spots.length;
  }

  // ----- Peruna's touchdown run along the sideline with his handlers -----
  perunaRun() {
    const S = this.L.stadiumInfo;
    if (!S) return;
    this.pony = makePony(); this.pony.visible = false; this.group.add(this.pony);
    this.handlers = [0, 1].map(() => { const h = makePerson({ ...randomLook(), shirt: '#c8102e', pants: '#2b3a5c', hat: 'cowboy', backpack: false }); h.visible = false; this.group.add(h); return h; });
    this.run = null;
  }

  setTables(on) {
    for (const table of this.tables) table.h = on ? terrainHeight(table.x, table.z)+1 : -Infinity;
  }

  setActive(on) {
    if (on === this.active) return;
    if (on) prepareEvent(this);
    this.setTables(on);
    this.active = on;
    this.group.visible = on;
    this.npcs.setActive(this.extras, on);
    if (on) this.L.scoreboard?.({ home: this.score.home, away: this.score.away, clock: '1ST · 15:00', note: 'KICKOFF' });
    else this.L.scoreboard?.();
  }

  touchdown(player, ui) {
    this.score.home += 7;
    if (Math.random() < 0.45) this.score.away += Math.random() < 0.5 ? 3 : 7;
    this.excite = 1; this.flashT = 6;
    this.L.scoreboard?.({ flash: 'TOUCHDOWN!' });
    const S = this.L.stadiumInfo;
    const dir = Math.random() < 0.5 ? 1 : -1;
    this.run = { t: 0, dir, from: S.toWorld(-dir * 50, -23.5), to: S.toWorld(dir * 50, -23.5) };
    for (const n of this.extras) if (!n.band) n.cheer = 3;
    const d = Math.hypot(player.pos.x - S.cx, player.pos.z - S.cz);
    if (d < 260) ui.banner('TOUCHDOWN, MUSTANGS!', `Peruna takes his victory lap · SMU ${this.score.home}, Visitors ${this.score.away}`);
    const ctx = audio();
    if (ctx && d < 520) {
      const vol = Math.max(0.02, 0.22 * (1 - d / 520)), now = ctx.currentTime;
      hit(ctx, now, { type: 'sine', freq: 90, sweep: 32, dur: 1.2, vol: vol * 1.4 }); // cannon
      for (let k = 0; k < 6; k++) hit(ctx, now + 0.1 + k * 0.5, { dur: 1.4, vol: vol * 0.7, lp: 1400 }); // crowd roar
    }
  }

  update(dt, t, player, ui) {
    if (!this.active) return;
    this.uniforms.uTime.value = t;
    // game clock: a touchdown every so often, the wave in between
    this.nextTD -= dt;
    if (this.nextTD <= 0) { this.nextTD = 60 + Math.random() * 40; this.touchdown(player, ui); }
    this.excite = Math.max(0, this.excite - dt / 9);
    this.uniforms.uExcite.value = this.excite;
    this.nextWave -= dt;
    if (this.nextWave <= 0) { this.nextWave = 50 + Math.random() * 30; this.waveT = 14; }
    if (this.waveT > 0) this.waveT -= dt;
    this.uniforms.uWave.value = THREE.MathUtils.clamp(Math.min(this.waveT, 14 - this.waveT) / 2, 0, 1);
    if (this.flashT > 0) {
      this.flashT -= dt;
      if (this.flashT <= 0) {
        const q = 1 + Math.min(3, Math.floor(this.score.home / 14));
        const mm = Math.floor(Math.random() * 15), ss = Math.floor(Math.random() * 60);
        this.L.scoreboard?.({ home: this.score.home, away: this.score.away, clock: `${['1ST', '2ND', '3RD', '4TH'][q - 1]} · ${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`, note: 'KICKOFF · PONY UP!' });
      }
    }
    // Peruna's run
    if (this.run) {
      const r = this.run; r.t += dt;
      const dur = 10, u = Math.min(1, r.t / dur);
      const x = r.from[0] + (r.to[0] - r.from[0]) * u, z = r.from[2] + (r.to[2] - r.from[2]) * u, y = r.from[1];
      const yaw = Math.atan2(r.to[0] - r.from[0], r.to[2] - r.from[2]);
      this.pony.visible = true; this.pony.position.set(x, y, z); this.pony.rotation.y = yaw;
      animatePony(this.pony, 10, dt);
      this.handlers.forEach((h, k) => {
        h.visible = true;
        const side = k ? 1.4 : -1.4;
        h.position.set(x + Math.cos(yaw) * side - Math.sin(yaw) * (k ? 0.8 : 1.6), y, z - Math.sin(yaw) * side - Math.cos(yaw) * (k ? 0.8 : 1.6));
        h.rotation.y = yaw; animatePerson(h, 9, dt);
      });
      if (u >= 1) { this.run = null; this.pony.visible = false; this.handlers.forEach((h) => (h.visible = false)); }
    }
    // the band marches the Boulevard and turns around at each end
    if (this.band.length) {
      this.bandZ += this.bandDir * 1.25 * dt;
      if (this.bandZ > 466) this.bandDir = -1; else if (this.bandZ < 296) this.bandDir = 1;
      const yaw = this.bandDir > 0 ? 0 : Math.PI;
      for (const n of this.band) {
        const z = this.bandZ - this.bandDir * n.band.r * 1.8;
        const x = this.L.boulevardXAt(z) + (n.band.c - 2.5) * 1.5;
        n.pos.set(x, this.world.groundHeight(x, z), z);
        n.yaw = yaw; n.curSpeed = 1.25;
      }
      // drum cadence when you're near the band
      const bx = this.L.boulevardXAt(this.bandZ), d = Math.hypot(player.pos.x - bx, player.pos.z - this.bandZ);
      const ctx = d < 90 ? audio() : null;
      if (ctx && ctx.state === 'running') {
        const vol = 0.09 * (1 - d / 90), spb = 0.25; // 8th notes at 120 bpm
        if (this.beatAt === undefined || this.beatAt < ctx.currentTime) this.beatAt = ctx.currentTime + 0.05;
        while (this.beatAt < ctx.currentTime + 0.2) {
          const b = this.beat++ % 16;
          if (b % 4 === 0) hit(ctx, this.beatAt, { type: 'sine', freq: 110, sweep: 45, dur: 0.25, vol: vol * 1.6 }); // bass drum
          if ([2, 6, 10, 11, 14].includes(b)) hit(ctx, this.beatAt, { dur: 0.09, vol, lp: 5200 }); // snare
          if (b % 2 === 1) hit(ctx, this.beatAt, { dur: 0.03, vol: vol * 0.35, lp: 9000 }); // rim clicks
          this.beatAt += spb;
        }
      }
    }
    // grill smoke and flags
    for (const s of this.smoke) {
      s.t = (s.t + dt * 0.25) % 1;
      s.s.position.set(s.x + Math.sin(t * 0.7 + s.t * 6) * 0.3 * s.t, s.y + s.t * 3.2, s.z + s.t * 0.8);
      s.s.scale.setScalar(0.4 + s.t * 1.6);
      s.s.material.opacity = 0.5 * (1 - s.t);
    }
    for (const f of this.flags) f.flag.rotation.y = f.base + Math.sin(t * 1.8 + f.ph) * 0.25;
    for (const n of this.extras) if (n.cheer > 0 && n.model.visible) cheer(n.model, t);
  }
}

// ================================================================= CELEBRATION OF LIGHTS
const QUAD = [[-75, 70], [35, 70], [35, 272], [-75, 272]];

function bulbMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute vec3 color; attribute float phase; attribute float sz;
      uniform float uTime, uSize, uReveal; uniform vec3 uOrigin;
      varying vec3 vCol; varying float vOn;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float tw = 0.7 + 0.3 * sin(uTime * 2.6 + phase) * sin(uTime * 1.3 + phase * 1.7);
        vOn = step(distance(position.xz, uOrigin.xz), uReveal);
        vCol = color * tw;
        gl_PointSize = clamp(uSize * sz * tw * (320.0 / -mv.z), 1.5, 30.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uAmt; varying vec3 vCol; varying float vOn;
      void main() {
        vec2 p = gl_PointCoord - 0.5; float d = length(p);
        float a = smoothstep(0.5, 0.0, d); a *= a;
        float core = smoothstep(0.16, 0.0, d);
        gl_FragColor = vec4((vCol * a + core * 0.6) * uAmt * vOn * 1.6, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

export class CelebrationOfLights {
  constructor(scene, world, landmarks, npcs) {
    this.scene = scene; this.world = world; this.L = landmarks; this.npcs = npcs;
    this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    // Only the Quad's footways can receive luminarias on a later activation.
    this.walks = world.data.roads.filter(r => {
      if (r.t !== 'foot') return false;
      const pad = (r.w ?? 2)/2 + .35;
      for (let i=2; i<r.p.length; i+=2) {
        const x=r.p[i], z=r.p[i+1], a=r.p[i-2], b=r.p[i-1];
        if (Math.min(x,a)<=35+pad && Math.max(x,a)>=-75-pad &&
            Math.min(z,b)<=272+pad && Math.max(z,b)>=70-pad) return true;
      }
      return false;
    });
    this.active = false; this.ceremonyDone = false; this.extras = [];
    this.uniforms = { uTime: { value: 0 }, uSize: { value: 0.32 }, uAmt: { value: 1 }, uReveal: { value: 1e5 }, uOrigin: { value: new THREE.Vector3() } };
  }

  build() {
    this.ready = true;
    const R = rng(1225);
    const pos = [], col = [], ph = [], sz = [];
    const warm = new THREE.Color('#ffd9a0'), white = new THREE.Color('#fff4e0');
    const multi = ['#ff3b3b', '#3bff6a', '#3b8bff', '#ffd23b', '#ff7bf0'].map((c) => new THREE.Color(c));
    const push = (x, y, z, c, s = 1) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); ph.push(R() * 6.283); sz.push(s); };
    const inQuad = (x, z) => pointInPoly(x, z, QUAD);

    // 1. every tree on the Main Quad wrapped in warm white lights: trunk spiral + crown net
    for (const [x, cy, z, r, v] of this.L.treeCrowns || []) {
      if (!inQuad(x, z)) continue;
      const gy = terrainHeight(x, z), bottom = cy - v * 0.95;
      for (let y = gy + 0.3, a = R() * 6; y < bottom; y += 0.06, a += 0.55) push(x + Math.cos(a) * 0.3, y, z + Math.sin(a) * 0.3, warm);
      const N = Math.round(r * r * 9 + 40);
      for (let k = 0; k < N; k++) {
        const u = R() * 2 - 1, th = R() * Math.PI * 2;
        const yy = THREE.MathUtils.lerp(-0.55, 0.95, (u + 1) / 2);
        const rr = Math.sqrt(Math.max(0.04, 1 - yy * yy));
        push(x + Math.cos(th) * rr * r * 1.02, cy + yy * v * 1.02, z + Math.sin(th) * rr * r * 1.02, R() < 0.85 ? warm : white);
      }
    }
    // 2. Dallas Hall outlined: eaves, the dome ring, ribs and lantern
    const dh = this.world.findNamed('Dallas Hall'), dome = this.L.dallasDome;
    if (dh?.pts) {
      const y = (dome?.eave ?? dh.h) + 0.15;
      for (let i = 0; i < dh.pts.length; i++) {
        const [ax, az] = dh.pts[i], [bx, bz] = dh.pts[(i + 1) % dh.pts.length], L = Math.hypot(bx - ax, bz - az);
        for (let s = 0; s < L; s += 0.45) push(ax + ((bx - ax) * s) / L, y, az + ((bz - az) * s) / L, white);
      }
    }
    if (dome) {
      for (let a = 0; a < Math.PI * 2; a += 0.05) push(dome.x + Math.cos(a) * dome.r * 1.02, dome.y + 0.05, dome.z + Math.sin(a) * dome.r * 1.02, white);
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        for (let e = 0; e < Math.PI / 2; e += 0.05) push(dome.x + Math.cos(a) * Math.cos(e) * dome.r * 1.02, dome.y + Math.sin(e) * dome.rise * 1.03, dome.z + Math.sin(a) * Math.cos(e) * dome.r * 1.02, white);
      }
    }
    // 3. the big tree on the lawn in front of Dallas Hall
    const spot = this.treeSpot();
    if (spot) {
      const [tx, tz] = spot, ty = terrainHeight(tx, tz), H = 12;
      this.treePos = new THREE.Vector3(tx, ty, tz);
      const g = new THREE.Group(); g.position.copy(this.treePos);
      const fir = buildFir(H, 3.9); g.add(fir.group); this.treeMat = fir.needles;
      const star = new THREE.Mesh(starGeometry(0.62), new THREE.MeshStandardMaterial({ color: '#d9a93c', emissive: '#ffcc66', emissiveIntensity: 0.25, metalness: 0.85, roughness: 0.28 }));
      star.position.y = H + 0.42; g.add(star); this.star = star;
      this.group.add(g);
      for (const off of [0, Math.PI]) for (let k = 0, n = 520; k < n; k++) { // two multicolour spiral garlands
        const u = k / n, hy = 1.1 + u * (H - 1.7) + 0.10 * Math.sin(k * 0.55), rr = firRadius(hy, H, 3.9) * 1.0 + 0.06, a = off + u * Math.PI * 2 * 8;
        push(tx + Math.cos(a) * rr, ty + hy, tz + Math.sin(a) * rr, multi[k % multi.length], 1.9);
      }
      for (let k = 0; k < 1500; k++) { // white mini lights tucked through the branches
        const u = 1 - Math.sqrt(R()), hy = 1.1 + u * (H - 1.7), rr = firRadius(hy, H, 3.9) * (0.72 + R() * 0.3), a = R() * 6.283; push(tx + Math.cos(a) * rr, ty + hy - 0.1, tz + Math.sin(a) * rr, warm, 0.9);
      }
      this.firCollider = this.world.addCircleCollider(tx, tz, 3.2, -Infinity);
      this.uniforms.uOrigin.value.copy(this.treePos);
      // carolers in a semicircle facing the Quad
      const looks = ['#1f4a2a', '#c8102e', '#2b3a5c', '#7a1022', '#f4f4f0', '#354ca1'];
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 2 + (k - 2.5) * 0.28, px = tx + Math.cos(a) * 7, pz = tz + Math.sin(a) * 7;
        if (this.world.solidAt(px, this.world.groundHeight(px, pz) + 1, pz)) continue;
        const look = { ...randomLook(R), shirt: looks[k], hat: 'beanie', backpack: false };
        this.extras.push(this.npcs.add({ look, x: px, z: pz, yaw: Math.atan2(px - tx, pz - tz), mode: 'idle', name: 'Caroler', lines: CAROL_LINES }));
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('phase', new THREE.Float32BufferAttribute(ph, 1));
    geo.setAttribute('sz', new THREE.Float32BufferAttribute(sz, 1));
    geo.computeBoundingSphere();
    this.bulbs = new THREE.Points(geo, bulbMaterial(this.uniforms));
    this.bulbs.frustumCulled = false;
    this.group.add(this.bulbs);
    this.bulbCount = pos.length / 3;

    // 4. luminarias lining the Quad's walks
    const lum = [];
    for (const r of this.walks) {
      if (r.t !== 'foot') continue;
      const p = toPts(r.p);
      for (let i = 1; i < p.length; i++) {
        const [ax, az] = p[i - 1], [bx, bz] = p[i], L = Math.hypot(bx - ax, bz - az);
        if (L < 1) continue;
        const dx = (bx - ax) / L, dz = (bz - az) / L, off = (r.w ?? 2) / 2 + 0.35;
        for (let s = 1.5; s < L; s += 4.5) for (const sd of [-1, 1]) {
          const x = ax + dx * s - dz * off * sd, z = az + dz * s + dx * off * sd;
          if (!inQuad(x, z)) continue;
          const y = this.world.groundHeight(x, z);
          if (this.world.solidAt(x, y + 0.2, z)) continue;
          lum.push([x, y, z]);
        }
      }
    }
    const [bag, bagMat] = luminaria(); this.lumMat = bagMat;
    const lm = new THREE.InstancedMesh(bag, bagMat, Math.max(1, lum.length));
    const m4 = new THREE.Matrix4();
    lum.forEach(([x, y, z], i) => { m4.makeRotationY(R() * 6.283).setPosition(x, y, z); lm.setMatrixAt(i, m4); });
    lm.count = lum.length; lm.computeBoundingSphere();
    this.group.add(lm);
    this.extras.forEach((n) => { n.mode = 'hidden'; });
  }

  /**
   * Dead centre of the Main Quad: on the lawn strip of Dallas Hall's centre line, halfway between the portico and
   * the Commons Fountain, so the dome rises right behind the tree. Clear of walks, trees and statues.
   */
  treeSpot() {
    const f = this.L.dallasHallFront;
    if (!f) return null;
    const { onWalk } = this.L.siteTests();
    const crowns = this.L.treeCrowns || [];
    const hub = this.world.data.pois.find((p) => p.n === 'Commons Fountain') || this.L.flagPos || { x: f.x - 3, z: f.z + 85 };
    const ax = hub.x - f.x, az = hub.z - f.z, al = Math.hypot(ax, az) || 1, ux = ax / al, uz = az / al;
    const mx = (f.x + hub.x) / 2, mz = (f.z + hub.z) / 2;
    let best = null, bd = Infinity;
    for (let x = f.x - 45; x <= f.x + 45; x += 1) for (let z = f.z + 8; z <= f.z + 90; z += 1) {
      const off = Math.abs((x - f.x) * uz - (z - f.z) * ux); // distance from the centre line
      const d = Math.hypot(x - mx, z - mz) + off * 6;
      if (d >= bd) continue;
      let ok = true;
      for (let a = 0; a < 8 && ok; a++) {
        const px = x + Math.cos(a * 0.785) * 4.6, pz = z + Math.sin(a * 0.785) * 4.6;
        if (onWalk(px, pz) || this.world.solidAt(px, this.world.groundHeight(px, pz) + 1, pz)) ok = false;
      }
      if (!ok || onWalk(x, z) || this.world.solidAt(x, this.world.groundHeight(x, z) + 1, z)) continue;
      if (crowns.some(([cx, , cz, r]) => Math.hypot(cx - x, cz - z) < r + 5)) continue;
      best = [x, z]; bd = d;
    }
    return best;
  }

  setActive(on) {
    if (on === this.active) return;
    if (on) prepareEvent(this);
    if (this.firCollider) this.firCollider.h = on ? this.treePos.y+12 : -Infinity;
    this.active = on;
    this.group.visible = on;
    this.npcs.setActive(this.extras, on);
  }

  update(dt, t, player, night, ui, playing) {
    if (!this.active) return;
    this.uniforms.uTime.value = t;
    this.uniforms.uAmt.value = 0.12 + 0.88 * night;
    this.lumMat.emissiveIntensity = night * 1.1;
    if (this.treeMat) this.treeMat.emissiveIntensity = night * 0.9;
    if (this.star) this.star.material.emissiveIntensity = 0.2 + night * 2.2;
    // lighting ceremony: the first time you reach the Quad after dark, the lights cascade on from the big tree
    if (playing && !this.ceremonyDone && night > 0.5 && this.treePos && pointInPoly(player.pos.x, player.pos.z, QUAD)) {
      this.ceremonyDone = true; this.reveal = 0;
      ui.banner('Celebration of Lights', 'The Main Quad lights up for the holidays');
      const ctx = audio();
      if (ctx) [523, 659, 784, 1046, 1318].forEach((f, i) => hit(ctx, ctx.currentTime + 0.6 + i * 0.16, { type: 'triangle', freq: f, dur: 0.9, vol: 0.05, lp: 6000 }));
    }
    if (this.reveal !== undefined) {
      this.reveal += dt;
      this.uniforms.uReveal.value = this.reveal < 0.7 ? 0 : (this.reveal - 0.7) * 70;
      if (this.reveal > 6) { this.reveal = undefined; this.uniforms.uReveal.value = 1e5; }
    }
    // carols near the tree after dark
    if (this.treePos && night > 0.3) {
      const d = Math.hypot(player.pos.x - this.treePos.x, player.pos.z - this.treePos.z);
      const ctx = d < 45 ? audio() : null;
      if (ctx && ctx.state === 'running') this.carol(ctx, 0.05 * (1 - d / 45));
    }
  }

  /** "Silent Night" (Gruber, 1818), first phrase, looped softly. */
  carol(ctx, vol) {
    const N = { G4: 392, A4: 440, E4: 330, D5: 587, B4: 494, C5: 523 };
    const tune = [['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3], ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3], ['D5', 2], ['D5', 1], ['B4', 3], ['C5', 2], ['C5', 1], ['G4', 3], [null, 3]];
    const beat = 0.42;
    if (this.carolAt === undefined || this.carolAt < ctx.currentTime) { this.carolAt = ctx.currentTime + 0.1; this.carolI = 0; }
    while (this.carolAt < ctx.currentTime + 0.3) {
      const [n, len] = tune[this.carolI++ % tune.length];
      if (n) { hit(ctx, this.carolAt, { type: 'triangle', freq: N[n], dur: len * beat * 0.95, vol, lp: 3000 }); hit(ctx, this.carolAt, { type: 'sine', freq: N[n] / 2, dur: len * beat * 0.95, vol: vol * 0.5, lp: 2000 }); }
      this.carolAt += len * beat;
    }
  }
}
