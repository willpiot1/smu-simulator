import { audio, output } from './audio.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pick, release, say } from './lite.js';
import logoUrl from './assets/mustang-logo.webp';

// SMU Air One: a light single-engine helicopter in Mustang red and blue for aerial tours of the Hilltop.
// Local frame: +z is the nose, y = 0 is the bottom of the skids.

const RED = '#c8102e', BLUE = '#354ca1', WHITE = '#f4f4f2', DARK = '#24272d';
const MAX_ALT = 360; // metres above the ground

function std(color, roughness = 0.4, metalness = 0.25, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

function letteringTexture(text) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.font = '800 150px Inter, Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 100);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function buildModel() {
  const root = new THREE.Group();
  const add = (geo, mat, x, y, z, parent = root) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const red = std(RED, 0.32, 0.35), blue = std(BLUE, 0.38, 0.3), white = std(WHITE, 0.4, 0.15), dark = std(DARK, 0.55, 0.6);
  const glass = std('#1d2a38', 0.08, 0.7, { envMapIntensity: 1.2 });

  // cabin, canopy, belly stripe and engine fairing
  const body = add(new THREE.SphereGeometry(1, 28, 18), red, 0, 1.75, 0.15); body.scale.set(1.22, 1.15, 2.25);
  const canopy = add(new THREE.SphereGeometry(1, 28, 18), glass, 0, 1.98, 1.02); canopy.scale.set(1.08, 0.92, 1.45);
  const belly = add(new THREE.SphereGeometry(1, 28, 12), blue, 0, 1.38, 0.1); belly.scale.set(1.24, 0.42, 2.2);
  const cowl = add(new THREE.CapsuleGeometry(0.5, 1.5, 6, 14), red, 0, 2.86, -0.55); cowl.rotation.x = Math.PI / 2; cowl.scale.set(1.3, 1, 0.75);
  add(new THREE.CylinderGeometry(0.22, 0.26, 0.3, 12), dark, 0, 2.7, -1.75).rotation.x = Math.PI / 2; // exhaust

  // tail boom, fin with the Mustang, stabiliser
  const boomGeo = new THREE.CylinderGeometry(0.4, 0.15, 5.8, 14);
  boomGeo.rotateX(Math.PI / 2); // radiusTop now at +z (toward the cabin)
  add(boomGeo, red, 0, 2.2, -3.75);
  const stripeGeo = new THREE.CylinderGeometry(0.41, 0.16, 5.8, 14, 1, true, Math.PI * 0.35, Math.PI * 0.3);
  stripeGeo.rotateX(Math.PI / 2);
  for (const s of [1, -1]) { const st = add(stripeGeo, blue, 0, 2.2, -3.75); st.rotation.z = s > 0 ? 0 : Math.PI; }
  const fin = add(new THREE.BoxGeometry(0.08, 1.45, 0.95), white, 0, 2.85, -6.45); fin.rotation.x = -0.32;
  const logoTex = release(new THREE.TextureLoader().load(pick('mustang-logo', logoUrl)));
  logoTex.colorSpace = THREE.SRGBColorSpace;
  const logoMat = new THREE.MeshStandardMaterial({ map: logoTex, transparent: true, alphaTest: 0.2, roughness: 0.5, depthWrite: false });
  for (const s of [1, -1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.54), logoMat);
    p.position.set(s * 0.045, 0, 0.02); p.rotation.y = s * Math.PI / 2;
    if (s < 0) p.scale.x = -1; // keep the horse galloping forward on both sides
    fin.add(p);
  }
  add(new THREE.BoxGeometry(1.7, 0.06, 0.48), blue, 0, 2.25, -5.6);
  for (const s of [1, -1]) add(new THREE.BoxGeometry(0.06, 0.4, 0.42), blue, s * 0.85, 2.36, -5.62);

  // "SMU" on both cabin doors
  const letters = new THREE.MeshStandardMaterial({ map: letteringTexture('SMU'), transparent: true, depthWrite: false, roughness: 0.5 });
  for (const s of [1, -1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.43), letters);
    p.position.set(s * 1.235, 1.86, -0.2); p.rotation.y = s * Math.PI / 2;
    root.add(p);
  }

  // skids and cross tubes
  const tube = (a, b, r = 0.055) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
    const m = add(new THREE.CylinderGeometry(r, r, L, 8), dark, 0, 0, 0);
    m.position.copy(A).add(B).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  };
  for (const s of [1, -1]) {
    tube([s * 1.05, 0.06, -1.7], [s * 1.05, 0.06, 1.75]);
    tube([s * 1.05, 0.06, 1.75], [s * 1.05, 0.32, 2.15]);
    for (const z of [-0.95, 0.95]) tube([s * 1.05, 0.06, z], [s * 0.62, 1.0, z], 0.06);
  }

  // mast, hub and main rotor
  add(new THREE.CylinderGeometry(0.09, 0.13, 0.55, 10), dark, 0, 3.32, 0);
  const rotor = new THREE.Group(); rotor.position.set(0, 3.62, 0); root.add(rotor);
  const blades = [];
  for (let k = 0; k < 4; k++) {
    const b = new THREE.BoxGeometry(0.32, 0.07, 5.0);
    b.translate(0, 0, 2.75); b.rotateY((k * Math.PI) / 2);
    blades.push(b);
  }
  blades.push(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 12));
  add(mergeGeometries(blades), dark, 0, 0, 0, rotor);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(5.65, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#3a3e46', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  disc.position.y = 3.63; root.add(disc);

  // tail rotor
  const tail = new THREE.Group(); tail.position.set(0.18, 2.88, -6.6); root.add(tail);
  const tb = [new THREE.BoxGeometry(0.04, 1.25, 0.13), new THREE.BoxGeometry(0.04, 0.13, 1.25), new THREE.CylinderGeometry(0.08, 0.08, 0.1, 8).rotateZ(Math.PI / 2)];
  add(mergeGeometries(tb), dark, 0, 0, 0, tail);

  // navigation lights: red port, green starboard, flashing red beacon
  const lamp = (col, x, y, z) => add(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.5 }), x, y, z);
  lamp('#ff2a2a', -0.88, 2.25, -5.6);
  lamp('#22ff66', 0.88, 2.25, -5.6);
  const beacon = lamp('#ff3030', 0, 3.2, -1.3);
  return { root, rotor, tail, disc, beacon };
}

export class Helicopter {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    const m = buildModel();
    this.mesh = m.root; this.rotorMesh = m.rotor; this.tailMesh = m.tail; this.disc = m.disc; this.beacon = m.beacon;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.yawRate = 0;
    this.pitch = 0; this.roll = 0;
    this.rotor = 0; // 0..1 rotor speed
    this.rotorAngle = 0;
    this.flying = false;
    this.landing = false;
    this.camYaw = 0; this.camPitch = 0.32; this.camDist = 24;
    this.aerial = false;
    this.fov = 60;
    this.t = 0;
  }

  /** Highest walkable surface under (x, z) below height y: terrain, raised patches, or a roof. */
  surfaceBelow(x, z, y) {
    let s = this.world.groundHeight(x, z, y);
    let roof = false;
    for (const col of this.world.near(x, z)) {
      if (col.h > 900 || col.h > y + 0.5 || col.h <= s) continue;
      const inside = col.type === 'circle' ? Math.hypot(x - col.x, z - col.z) < col.r : x >= col.minx && x <= col.maxx && z >= col.minz && z <= col.maxz && pointIn(x, z, col.pts);
      if (inside) { s = col.h; roof = true; }
    }
    return { y: s, roof };
  }

  altitude() { return this.pos.y - this.world.groundHeight(this.pos.x, this.pos.z); }

  /** Climb aboard: the helicopter sets down beside the player if it's far away. */
  board(player) {
    const near = this.mesh.visible && this.pos.distanceTo(player.pos) < 14;
    if (!near) {
      const f = new THREE.Vector2(Math.sin(player.yaw), Math.cos(player.yaw));
      let x = player.pos.x + f.x * 6, z = player.pos.z + f.y * 6;
      if (this.world.solidAt(x, this.world.groundHeight(x, z) + 1.5, z)) { x = player.pos.x; z = player.pos.z; }
      this.pos.set(x, this.world.groundHeight(x, z), z);
      this.yaw = player.yaw;
      this.vel.set(0, 0, 0);
    }
    this.flying = true; this.landing = false;
    this.mesh.visible = true;
    this.camYaw = this.yaw; this.camPitch = 0.3; this.camDist = 24; this.aerial = false;
    this.fov = 60;
    this.audio(true);
  }

  /** Put the player back on the ground beside the helicopter. Returns false while it still has to descend. */
  tryExit(player, ui) {
    const surf = this.surfaceBelow(this.pos.x, this.pos.z, this.pos.y + 0.5);
    if (this.pos.y - surf.y > 1.2) { this.landing = true; ui?.banner('Landing…', 'Setting down on the Hilltop'); return false; }
    if (surf.roof) { this.landing = false; ui?.banner("Can't drop you on a roof", say('Fly over open ground and press C again', 'Fly over open ground first')); return false; }
    this.flying = false; this.landing = false;
    const r = new THREE.Vector2(Math.cos(this.yaw), -Math.sin(this.yaw));
    let x = this.pos.x - r.x * 3.4, z = this.pos.z - r.y * 3.4;
    if (this.world.solidAt(x, this.world.groundHeight(x, z) + 1, z)) { x = this.pos.x + r.x * 3.4; z = this.pos.z + r.y * 3.4; }
    player.pos.set(x, this.world.groundHeight(x, z), z);
    player.yaw = this.yaw; player.camYaw = this.yaw;
    player.vel.set(0, 0); player.vel3.set(0, 0, 0); player.vy = 0; player.speed = 0; player.grounded = true;
    player.model.visible = true;
    player.parkBike();
    return true;
  }

  fly(dt, input, camera, player) {
    this.t += dt;
    // ----- controls -----
    let fwd = 0, turn = 0, lift = 0;
    if (input.down('KeyW', 'ArrowUp')) fwd += 1;
    if (input.down('KeyS', 'ArrowDown')) fwd -= 1;
    if (input.down('KeyA', 'ArrowLeft')) turn += 1;
    if (input.down('KeyD', 'ArrowRight')) turn -= 1;
    if (input.down('Space')) lift += 1;
    if (input.down('KeyQ', 'ControlLeft', 'ControlRight')) lift -= 1;
    fwd -= input.stick.y; turn -= input.stick.x;
    fwd = THREE.MathUtils.clamp(fwd, -1, 1); turn = THREE.MathUtils.clamp(turn, -1, 1);
    const boost = input.down('ShiftLeft', 'ShiftRight');
    if (input.hit('KeyV')) this.aerial = !this.aerial;

    // rotor spool-up: no lift until the blades are at speed
    this.rotor = Math.min(1, this.rotor + dt * 0.55);
    const power = THREE.MathUtils.smoothstep(this.rotor, 0.55, 0.95);
    const surf = this.surfaceBelow(this.pos.x, this.pos.z, this.pos.y + 0.5);
    const onGround = this.pos.y - surf.y < 0.15;
    if (this.landing) { fwd = 0; lift = -1; if (input.hit('Space')) this.landing = false; }

    // ----- flight model: heading + forward speed, vertical speed, a little drift -----
    this.yawRate = THREE.MathUtils.lerp(this.yawRate, turn * (boost ? 0.95 : 1.25), 1 - Math.exp(-3 * dt));
    if (!onGround) this.yaw += this.yawRate * dt;
    const maxV = boost ? 62 : 32;
    const f = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const wantH = onGround ? new THREE.Vector3() : f.clone().multiplyScalar(fwd * maxV * (fwd < 0 ? 0.4 : 1) * power);
    const hv = new THREE.Vector3(this.vel.x, 0, this.vel.z).lerp(wantH, 1 - Math.exp(-(fwd ? 0.9 : 0.6) * dt));
    const alt = this.pos.y - this.world.groundHeight(this.pos.x, this.pos.z);
    let wantVy = lift * (lift > 0 ? (boost ? 16 : 10) : 9) * power;
    if (this.landing) wantVy = -THREE.MathUtils.clamp((this.pos.y - surf.y) * 0.7, 2.5, 16); // quick descent, gentle touchdown
    if (lift > 0 && alt > MAX_ALT) wantVy = 0;
    if (alt > MAX_ALT + 5) wantVy = -4;
    const vy = THREE.MathUtils.lerp(this.vel.y, wantVy, 1 - Math.exp(-2.4 * dt));
    this.vel.set(hv.x, vy, hv.z);

    // ----- integrate with collision against buildings, towers and trees -----
    const steps = Math.max(1, Math.ceil((this.vel.length() * dt) / 1.5));
    for (let s = 0; s < steps; s++) {
      this.pos.addScaledVector(this.vel, dt / steps);
      const probe = new THREE.Vector3(this.pos.x, this.pos.y + 1.6, this.pos.z);
      if (this.world.collide(probe, 2.6)) {
        this.pos.x = probe.x; this.pos.z = probe.z;
        this.vel.x *= 0.5; this.vel.z *= 0.5;
      }
      const floor = this.surfaceBelow(this.pos.x, this.pos.z, this.pos.y + 0.5).y;
      if (this.pos.y < floor) { this.pos.y = floor; if (this.vel.y < 0) this.vel.y = 0; }
    }
    if (this.landing && this.pos.y - this.surfaceBelow(this.pos.x, this.pos.z, this.pos.y + 0.5).y < 0.1) {
      if (this.tryExit(player, null)) { this.exited = true; return; }
    }

    // ----- attitude: nose down when accelerating forward, bank into turns -----
    const fs = this.vel.dot(f);
    const accelF = fwd * power * (onGround ? 0 : 1);
    this.pitch = THREE.MathUtils.lerp(this.pitch, accelF * 0.16 + fs * 0.0028, 1 - Math.exp(-3 * dt));
    this.roll = THREE.MathUtils.lerp(this.roll, onGround ? 0 : -this.yawRate * 0.22 * Math.min(1, 0.3 + Math.abs(fs) / 25), 1 - Math.exp(-3 * dt));
    this.place(dt);

    // keep the player (minimap, area names, shadows) riding along
    player.pos.copy(this.pos);
    player.yaw = this.yaw;
    player.speed = this.vel.length();
    player.model.visible = false;

    this.placeCamera(dt, input, camera, player);
    player.camYaw = this.camYaw;
  }

  /** Visual update shared by flight and the parked, spinning-down state. */
  place(dt) {
    this.rotorAngle += this.rotor * dt * 40;
    this.rotorMesh.rotation.y = this.rotorAngle;
    this.tailMesh.rotation.x = this.rotorAngle * 2.6;
    this.disc.material.opacity = THREE.MathUtils.smoothstep(this.rotor, 0.4, 1) * 0.32; // motion-blurred blade disc
    this.beacon.material.emissiveIntensity = (this.t % 1.2) < 0.12 ? 4 : 0.3;
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.set(0, 0, 0);
    this.mesh.rotateY(this.yaw);
    this.mesh.rotateX(this.pitch);
    this.mesh.rotateZ(this.roll);
    this.audioLevel(this.rotor);
  }

  /** Called every frame while parked so the rotors wind down after you hop out. */
  idle(dt) {
    if (!this.mesh.visible || this.flying) return;
    this.t += dt;
    this.rotor = Math.max(0, this.rotor - dt * 0.18);
    this.pitch *= 0.9; this.roll *= 0.9;
    this.place(dt);
    if (this.rotor <= 0) this.audio(false);
  }

  placeCamera(dt, input, camera, player) {
    this.camYaw -= input.dx * 0.0042 * player.sens;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + input.dy * 0.003 * player.sens, -0.2, 1.45);
    this.camDist = THREE.MathUtils.clamp(this.camDist * (1 + input.wheel * 0.0012), 10, 160);
    const now = performance.now() / 1000;
    if (now - input.lastLook > 1.2 && !input.dragging) {
      let d = this.yaw - this.camYaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.camYaw += d * Math.min(1, dt * 1.6);
    }
    const pitch = this.aerial ? 1.32 : this.camPitch;
    const dist = this.aerial ? Math.max(this.camDist, 70) : this.camDist;
    this.camPitchS = THREE.MathUtils.lerp(this.camPitchS ?? pitch, pitch, 1 - Math.exp(-3 * dt));
    this.camDistS = THREE.MathUtils.lerp(this.camDistS ?? dist, dist, 1 - Math.exp(-3 * dt));
    const target = new THREE.Vector3(this.pos.x, this.pos.y + 2.2, this.pos.z);
    const dir = new THREE.Vector3(-Math.sin(this.camYaw) * Math.cos(this.camPitchS), Math.sin(this.camPitchS), -Math.cos(this.camYaw) * Math.cos(this.camPitchS));
    camera.position.copy(target).addScaledVector(dir, this.camDistS);
    const gh = this.world.groundHeight(camera.position.x, camera.position.z) + 1;
    if (camera.position.y < gh) camera.position.y = gh;
    camera.lookAt(target);
    const wantFov = player.reduceMotion ? 60 : 60 + Math.min(12, Math.max(0, this.vel.length() - 15) * 0.25);
    this.fov = THREE.MathUtils.lerp(this.fov, wantFov, 1 - Math.exp(-3 * dt));
    camera.fov = this.fov; camera.updateProjectionMatrix();
  }

  // ----- rotor sound: filtered noise chopped by the blade pass, plus turbine whine -----
  audio(on) {
    if (!on) { if (this.snd) this.snd.master.gain.setTargetAtTime(0, this.snd.ctx.currentTime, 0.03); return; }
    if (this.snd) return;
    try {
      const ctx = audio();
      if (!ctx) return;
      const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04; d[i] = last * 3.2; } // brown noise
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
      const chop = ctx.createGain(); chop.gain.value = 0.55;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0; const lfoG = ctx.createGain(); lfoG.gain.value = 0.45;
      lfo.connect(lfoG).connect(chop.gain);
      const whine = ctx.createOscillator(); whine.type = 'sawtooth'; whine.frequency.value = 60;
      const whineLp = ctx.createBiquadFilter(); whineLp.type = 'lowpass'; whineLp.frequency.value = 900;
      const whineG = ctx.createGain(); whineG.gain.value = 0.012;
      const master = ctx.createGain(); master.gain.value = 0;
      src.connect(lp).connect(chop).connect(master);
      whine.connect(whineLp).connect(whineG).connect(master);
      master.connect(output());
      src.start(); lfo.start(); whine.start();
      this.snd = { ctx, lfo, whine, master };
    } catch { this.snd = null; }
  }
  audioLevel(r) {
    if (!this.snd) return;
    const { ctx, lfo, whine, master } = this.snd;
    const tt = ctx.currentTime;
    lfo.frequency.setTargetAtTime(r * 6.5, tt, 0.1);
    whine.frequency.setTargetAtTime(60 + r * 220, tt, 0.1);
    master.gain.setTargetAtTime(r * 0.16, tt, 0.1);
  }
}

function pointIn(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
