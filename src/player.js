import * as THREE from 'three';
import { makePerson, animatePerson, makeBike, makeScooter, SCOOTER_BRANDS } from './characters.js';
import { disposePerson } from './people.js';
import { WebSwinger } from './webswing.js';
import { Helicopter } from './helicopter.js';
import { IronSuit } from './ironsuit.js';
import { beep, footfall } from './audio.js';
import { LITE, say } from './lite.js';

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered this frame
    this.dx = 0; this.dy = 0; this.wheel = 0;
    this.dragging = false;
    this.rightDown = false;
    this.webTouchHeld = false;
    this.lastLook = -10;
    this.stick = { x: 0, y: 0 };
    this.enabled = true;
    addEventListener('keydown', (e) => {
      if (!this.enabled || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      if (e.code === 'Space' && e.target.tagName === 'BUTTON') return;
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    let last = null, touchId = null, gap = 0;
    const fingers = new Map(), spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      if (e.pointerType === 'mouse' && e.button === 2) {
        this.rightDown = true; canvas.setPointerCapture(e.pointerId);
        return;
      }
      if (e.pointerType === 'touch') {
        fingers.set(e.pointerId, [e.clientX, e.clientY]);
        canvas.setPointerCapture(e.pointerId);
        if (fingers.size === 2) { gap = spread(); this.dragging = false; return; } // second finger: pinch to zoom
        if (fingers.size > 2) return;
      }
      this.dragging = true; last = [e.clientX, e.clientY]; touchId = e.pointerId;
      if (e.pointerType !== 'touch') canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (fingers.has(e.pointerId)) {
        fingers.set(e.pointerId, [e.clientX, e.clientY]);
        if (fingers.size === 2) { const g = spread(); this.wheel += (gap - g) * 4; gap = g; return; }
      }
      if (!this.dragging || e.pointerId !== touchId) return;
      const k = e.pointerType === 'touch' ? 1.7 : 1; // a thumb has less room than a mouse
      this.dx += (e.clientX - last[0]) * k; this.dy += (e.clientY - last[1]) * k;
      last = [e.clientX, e.clientY];
      this.lastLook = performance.now() / 1000;
    });
    const up = (e) => {
      if (fingers.delete(e.pointerId) && fingers.size === 1) {
        // Continue looking with the remaining finger, without a jump after a pinch.
        [touchId, last] = fingers.entries().next().value;
        this.dragging = true;
      }
      if (e.pointerType === 'mouse' && e.button === 2) this.rightDown = false;
      if (e.pointerId === touchId) this.dragging = false;
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('lostpointercapture', (e) => { up(e); if (e.pointerType === 'mouse') this.rightDown = false; });
    canvas.addEventListener('wheel', (e) => { this.wheel += e.deltaY; e.preventDefault(); }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // thumbstick: appears under the left thumb, wherever it lands
    const pad = document.getElementById('touch'), stick = document.getElementById('stick'), knob = document.getElementById('stickKnob');
    let sid = null, center = null;
    const move = (e) => {
      if (e.pointerId !== sid) return;
      let x = (e.clientX - center[0]) / 46, y = (e.clientY - center[1]) / 46;
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      this.stick = l < 0.14 ? { x: 0, y: 0 } : { x, y };
      knob.style.transform = `translate(${x * 40}px, ${y * 40}px)`;
    };
    pad.addEventListener('pointerdown', (e) => {
      if (!this.enabled || e.target.id !== 'stickZone' || sid !== null) return;
      e.preventDefault(); sid = e.pointerId; e.target.setPointerCapture(sid);
      center = [Math.max(62, e.clientX), Math.min(innerHeight - 62, e.clientY)];
      Object.assign(stick.style, { left: `${center[0] - 56}px`, top: `${center[1] - 56}px`, bottom: 'auto' }); stick.classList.add('on');
      move(e);
    });
    pad.addEventListener('pointermove', move);
    const end = (e) => {
      if (e.pointerId !== sid) return;
      sid = null; this.stick = { x: 0, y: 0 }; knob.style.transform = ''; stick.classList.remove('on');
      Object.assign(stick.style, { left: '', top: '', bottom: '' });
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, end);
    this.reset = () => {
      this.keys.clear(); this.endFrame(); fingers.clear();
      this.dragging = this.rightDown = this.webTouchHeld = false;
      if (sid !== null) end({ pointerId: sid });
    };
    addEventListener('blur', this.reset);
    const tWeb = document.getElementById('tWeb');
    if (tWeb) {
      tWeb.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.webTouchHeld = true; tWeb.setPointerCapture(e.pointerId); });
      const webUp = () => { this.webTouchHeld = false; };
      tWeb.addEventListener('pointerup', webUp);
      tWeb.addEventListener('pointercancel', webUp);
      tWeb.addEventListener('lostpointercapture', webUp);
    }
  }
  get enabled() { return this._enabled; }
  set enabled(on) { this._enabled = on; if (!on) this.reset?.(); }
  down(...codes) { return this.enabled && codes.some((c) => this.keys.has(c)); }
  hit(code) { return this.enabled && this.pressed.has(code); }
  webHeld() { return this.enabled && (this.keys.has('KeyF') || this.rightDown || this.webTouchHeld); }
  endFrame() { this.pressed.clear(); this.dx = this.dy = this.wheel = 0; }
}

export class Player {
  constructor(scene, world, look, landmarks, scooters) {
    this.scene = scene;
    this.world = world;
    this.landmarks = landmarks;
    this.scooters = scooters;
    this.pos = new THREE.Vector3(-16, 0, 120);
    this.vy = 0;
    this.yaw = Math.PI; // facing north toward Dallas Hall
    this.vel = new THREE.Vector2();
    this.vel3 = new THREE.Vector3();
    this.speed = 0;
    this.vehicle = 'none'; // 'none' | 'bike' | 'scooter'
    this.activeScooter = null; // reference to world scooter if riding one from fleet
    this.grounded = true;
    this.frozen = 0;
    this.noBike = false;
    this.camYaw = this.yaw;
    this.camPitch = 0.32;
    this.camDist = 7.5;
    this.camDistSmooth = 7.5;
    this.fovSmooth = 60;
    this.sens = 1;
    this.steerLean = 0;
    this._wasWebHeld = false;
    this.stepDistance = 0;
    this.cameraTarget = new THREE.Vector3();
    this.cameraDir = new THREE.Vector3();
    this.cameraProbe = new THREE.Vector3();
    this.setLook(look);

    this.bike = makeBike();
    scene.add(this.bike);
    this.bike.visible = true;
    this.parkBike();

    // Personal summonable SMU Mustang E-Scooter
    this.ownScooter = makeScooter(SCOOTER_BRANDS[0]);
    this.ownScooter.visible = false;
    scene.add(this.ownScooter);

    // Spider-Man Web-Swinging controller
    this.web = new WebSwinger(scene, world, landmarks);

    // SMU Air One: C to fly over campus
    this.heli = new Helicopter(scene, world);
    this.noHeli = false;

    // Iron Man suit: I to suit up, Space to take off
    this.iron = new IronSuit(scene, world);
  }

  get flying() { return this.heli.flying || this.iron.flying; }

  altitude() {
    if (this.heli.flying) return this.heli.altitude();
    if (this.iron.active) return Math.max(0, this.iron.altitude());
    return 0;
  }

  suitUp() {
    this.dismount();
    if (this.web.active || this.web.zipping) this.web.release(this.vel3, new THREE.Vector2(Math.sin(this.yaw), Math.cos(this.yaw)), false);
    this.web.airAcro = false;
    this.iron.suitUp(this);
  }

  leftIron(camera) {
    this.fovSmooth = 60; camera.fov = 60; camera.updateProjectionMatrix();
    this.steerLean = 0;
    this.parkBike();
  }

  boardHeli() {
    this.dismount();
    if (this.web.active || this.web.zipping) this.web.release(this.vel3, new THREE.Vector2(Math.sin(this.yaw), Math.cos(this.yaw)), false);
    this.web.airAcro = false;
    this.afterLanding = null;
    this.heli.board(this);
    this.model.visible = false;
  }

  leftHeli(camera) {
    this.camYaw = this.heli.yaw; this.camPitch = 0.32;
    camera.fov = this.fovSmooth = 60; camera.updateProjectionMatrix();
  }

  get riding() { return this.vehicle !== 'none'; }

  /** What the 1–4 travel bar shows: walk | bike | scooter | heli | iron. */
  get travelMode() {
    if (this.iron.active) return 'iron';
    if (this.heli.flying) return 'heli';
    return this.vehicle === 'none' ? 'walk' : this.vehicle;
  }

  /** Switch travel mode from the 1–4 bar. Returns true when this frame's update should stop (boarded or left the helicopter). */
  selectTravel(mode, camera) {
    const ui = this.ui;
    if (this.frozen > 0) return false;
    if (this.iron.active) { ui?.banner('Iron Man suit is on', say('Press I to take the armor off first', 'Switch to Walk first')); return false; }
    if (this.heli.flying) {
      if (mode === 'heli') mode = 'walk'; // pressing 4 again lands, like C
      this.afterLanding = mode;
      if (this.heli.tryExit(this, ui)) { this.leftHeli(camera); this.applyGroundTravel(mode); }
      return true;
    }
    if (mode !== 'walk' && (this.noBike || (mode === 'heli' && this.noHeli))) {
      ui?.banner(mode === 'heli' ? 'Helicopter grounded' : 'No vehicles right now', 'Finish or give up the current challenge first');
      return false;
    }
    if (mode === 'heli') { this.boardHeli(); ui?.banner('SMU Air One', say('W/S fly · A/D turn · Space climb · Q descend · Shift boost · V aerial view · 4 or C land', 'Hold Up to climb. Switch to Walk to land.')); return true; }
    this.applyGroundTravel(mode);
    return false;
  }

  applyGroundTravel(mode) {
    this.afterLanding = null;
    if (mode === 'walk') this.dismount();
    else if (mode === 'bike') this.setRiding(true);
    else if (mode === 'scooter' && this.vehicle !== 'scooter') this.mountScooter(this.scooters?.nearest(this.pos, 4.0) || null);
  }

  setLook(look) {
    if (this.model) { this.scene.remove(this.model); disposePerson(this.model); }
    this.look = look;
    this.model = makePerson(look);
    this.model.userData.riding = this.vehicle === 'bike';
    if (this.iron?.hideStudent) this.model.visible = false;
    this.scene.add(this.model);
  }

  parkBike() {
    const r = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.bike.position.copy(this.pos).addScaledVector(r, 0.9);
    this.bike.position.y = this.world.groundHeight(this.bike.position.x, this.bike.position.z);
    this.bike.rotation.set(0, this.yaw, 0.16);
  }

  dismount() {
    if (this.vehicle === 'bike') {
      this.vehicle = 'none';
      this.model.userData.riding = false;
      this.parkBike();
    } else if (this.vehicle === 'scooter') {
      const r = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const px = this.pos.x + r.x * 0.85, pz = this.pos.z + r.z * 0.85;
      if (this.activeScooter && this.scooters) {
        this.scooters.park(this.activeScooter, px, pz, this.yaw);
        this.activeScooter = null;
      } else {
        this.ownScooter.position.set(px, this.world.groundHeight(px, pz), pz);
        this.ownScooter.rotation.set(0, this.yaw, 0.14);
      }
      this.vehicle = 'none';
    }
  }

  setRiding(on) {
    if (!on) { this.dismount(); return; }
    if (this.vehicle === 'bike') return;
    this.dismount();
    this.vehicle = 'bike';
    this.model.userData.riding = true;
  }

  mountScooter(worldScooter = null) {
    if (this.vehicle === 'scooter') { this.dismount(); return; }
    this.dismount();
    this.vehicle = 'scooter';
    if (worldScooter) {
      this.activeScooter = worldScooter;
      worldScooter.ridden = true;
      worldScooter.mesh.visible = true;
      this.ownScooter.visible = false;
    } else {
      this.activeScooter = null;
      this.ownScooter.visible = true;
    }
    beep(880, 0.08, 'sine', 0.05);
    setTimeout(() => beep(1180, 0.09, 'sine', 0.05), 75);
  }

  currentScooterMesh() {
    return this.activeScooter ? this.activeScooter.mesh : this.ownScooter;
  }

  teleport(x, z, yaw) {
    this.iron?.forceOff(this);
    this.web.release(this.vel3, new THREE.Vector2(Math.sin(this.yaw), Math.cos(this.yaw)), false);
    this.web.airAcro = false;
    this.pos.set(x, this.world.groundHeight(x, z), z);
    this.grounded = true;
    this.followY = null;
    if (yaw !== undefined) { this.yaw = yaw; this.camYaw = yaw; }
    this.speed = 0;
    this.vel.set(0, 0);
    this.vel3.set(0, 0, 0);
    this.vy = 0;
    if (this.vehicle === 'none') this.parkBike();
  }

  update(dt, input, camera) {
    // ----- 1–4 travel bar -----
    const pick = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].findIndex((c) => input.hit(c));
    if (pick >= 0 && this.selectTravel(['walk', 'bike', 'scooter', 'heli'][pick], camera)) return;
    // ----- helicopter -----
    if (this.heli.flying) {
      if (this.noBike && !this.heli.landing) this.heli.landing = true; // a tag challenge started: set down
      if (input.hit('KeyC') && this.heli.tryExit(this, this.ui)) { this.leftHeli(camera); return; }
      this.heli.fly(dt, input, camera, this);
      if (!this.heli.flying) { this.leftHeli(camera); if (this.afterLanding) this.applyGroundTravel(this.afterLanding); } // set down after an auto-landing
      return;
    }
    this.heli.idle(dt);
    // ----- Iron Man suit -----
    if (this.iron.active) {
      this.iron.update(dt, input, camera, this);
      if (!this.iron.active) this.leftIron(camera);
      return;
    }
    if (input.hit('KeyI') && this.frozen <= 0) {
      if (this.noBike || this.noHeli) this.ui?.banner('Suit locked', 'Finish or give up the current challenge first');
      else if (!this.grounded) this.ui?.banner('Touch down first', 'The armor needs you on your feet to lock on');
      else { this.suitUp(); this.ui?.banner('Suiting up…', 'Armor inbound'); return; }
    }
    if (input.hit('KeyC') && this.frozen <= 0) {
      if (this.noBike || this.noHeli) this.ui?.banner('Helicopter grounded', 'Finish or give up the current challenge first');
      else { this.boardHeli(); this.ui?.banner('SMU Air One', say('W/S fly · A/D turn · Space climb · Q descend · Shift boost · V aerial view · C land', '')); return; }
    }
    // camera orbit
    this.camYaw -= input.dx * 0.0042 * this.sens;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + input.dy * 0.003 * this.sens, -0.4, 1.35);
    this.camDist = THREE.MathUtils.clamp(this.camDist * (1 + input.wheel * 0.0012), 2.5, 28);

    const fwd = new THREE.Vector2(Math.sin(this.camYaw), Math.cos(this.camYaw));
    const right = new THREE.Vector2(Math.cos(this.camYaw), -Math.sin(this.camYaw));

    // Touch hides the idle reticle. Attaching and zipping always aim afresh.
    if (!LITE && !this.noBike && !this.web.active && !this.web.zipping) {
      this.web.updateTarget(this.pos, fwd);
    }

    // Vehicle toggles (disabled during Tag)
    if (this.noBike) {
      if (this.riding) this.dismount();
      if (this.web.active || this.web.zipping) this.web.release(this.vel3, fwd, false);
    } else if (this.frozen <= 0) {
      if (input.hit('KeyE')) {
        if (this.riding) {
          this.dismount();
        } else {
          const nearSc = this.scooters?.nearest(this.pos, 3.2);
          if (nearSc) this.mountScooter(nearSc);
          else this.setRiding(true);
        }
      }
      if (input.hit('KeyR')) {
        if (this.vehicle === 'scooter') {
          this.dismount();
        } else {
          const nearSc = this.scooters?.nearest(this.pos, 4.0);
          this.mountScooter(nearSc || null);
        }
      }
    }

    // Web-Swinging & Web-Zip controls (F / Right-Click to swing, G to web-zip)
    const webHeld = !this.noBike && this.frozen <= 0 && input.webHeld();
    if (!this.noBike && this.frozen <= 0) {
      if (input.hit('KeyG')) {
        if (this.riding) this.dismount();
        this.vel3.set(this.vel.x, this.vy, this.vel.y);
        this.web.startZip(this.pos, this.vel3, fwd);
        this.grounded = false;
      } else if (webHeld && !this._wasWebHeld && !this.web.active) {
        if (this.riding) this.dismount();
        this.vel3.set(this.vel.x, this.vy, this.vel.y);
        this.web.attach(this.pos, this.vel3, fwd);
        this.grounded = false;
      } else if (!webHeld && this._wasWebHeld && this.web.active) {
        this.web.release(this.vel3, fwd, false);
      } else if (this.web.active && input.hit('Space')) {
        this.web.release(this.vel3, fwd, true); // Big Spacebar Web-Launch!
      }
    }
    this._wasWebHeld = webHeld;

    // movement intent
    let ix = 0, iz = 0;
    if (this.frozen <= 0) {
      if (input.down('KeyW', 'ArrowUp')) iz += 1;
      if (input.down('KeyS', 'ArrowDown')) iz -= 1;
      if (input.down('KeyA', 'ArrowLeft')) ix += 1;
      if (input.down('KeyD', 'ArrowRight')) ix -= 1;
      ix -= input.stick.x; iz -= input.stick.y;
    }
    const il = Math.hypot(ix, iz);
    const sprint = input.down('ShiftLeft', 'ShiftRight') || Math.hypot(input.stick.x, input.stick.y) > 0.95;
    const wishDir = new THREE.Vector2();
    if (il > 0.01) {
      wishDir.copy(fwd).multiplyScalar(iz).addScaledVector(right, ix).normalize();
    }

    const swinging = this.web.active || this.web.zipping;
    const before = this.pos.clone();
    const onGround = this.grounded;

    if (swinging) {
      // ----- 3D Spider-Man Web-Swinging / Web-Zip Physics -----
      this.web.stepPhysics(dt, this.pos, this.vel3, wishDir, sprint);
      const stepDist = this.vel3.length() * dt;
      const steps = Math.max(1, Math.min(10, Math.ceil(stepDist / 0.45)));
      for (let s = 0; s < steps; s++) {
        this.pos.addScaledVector(this.vel3, dt / steps);
        if (this.world.collide(this.pos, 0.42)) {
          // Glancing bounce off walls while swinging
          this.vel3.x *= 0.65;
          this.vel3.z *= 0.65;
        }
        const gh = this.world.groundHeight(this.pos.x, this.pos.z, this.pos.y);
        if (this.pos.y < gh + 0.15) {
          this.pos.y = gh + 0.15;
          if (this.vel3.y < 0) this.vel3.y = Math.max(0, -this.vel3.y * 0.2);
        }
      }
      this.vel.set(this.vel3.x, this.vel3.z);
      this.vy = this.vel3.y;
      this.grounded = false;

      // Face along swing momentum
      const hsp = Math.hypot(this.vel3.x, this.vel3.z);
      if (hsp > 0.8) {
        const wantYaw = Math.atan2(this.vel3.x, this.vel3.z);
        let d = wantYaw - this.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        this.yaw += d * Math.min(1, dt * 8);
        this.steerLean = THREE.MathUtils.lerp(this.steerLean, THREE.MathUtils.clamp(d * 1.4, -1, 1), Math.min(1, dt * 8));
      }
      this.speed = THREE.MathUtils.lerp(this.speed, this.vel3.length(), 0.25);
    } else {
      // ----- Ground & Free-Air Physics (Walk / Sprint / Bike / E-Scooter / Post-Swing Soar) -----
      let maxSpeed;
      if (this.vehicle === 'scooter') maxSpeed = sprint ? 21.5 : 15.5;
      else if (this.vehicle === 'bike') maxSpeed = sprint ? 15 : 11;
      else maxSpeed = sprint ? 7.4 : 4.1;

      const target = new THREE.Vector2();
      let steerDiff = 0;
      if (il > 0.01) {
        target.copy(wishDir).multiplyScalar(maxSpeed * Math.min(1, il));
        const wantYaw = Math.atan2(target.x, target.y);
        let d = wantYaw - this.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        steerDiff = d;
        const turn = this.vehicle === 'scooter' ? 5.6 : this.vehicle === 'bike' ? 3.2 : 12;
        this.yaw += THREE.MathUtils.clamp(d, -turn * dt, turn * dt);
        if (this.vehicle === 'bike' || this.vehicle === 'scooter') {
          const sp = target.length();
          target.set(Math.sin(this.yaw), Math.cos(this.yaw)).multiplyScalar(sp * Math.max(0.25, Math.cos(d)));
        }
      }
      this.steerLean = THREE.MathUtils.lerp(this.steerLean, THREE.MathUtils.clamp(steerDiff * 1.3, -1, 1), Math.min(1, dt * 9));

      if (this.grounded) {
        const accel = this.vehicle === 'scooter' ? 11 : this.vehicle === 'bike' ? 6 : 14;
        this.vel.lerp(target, 1 - Math.exp(-accel * dt));
      } else {
        // Gentle air-control while soaring after a web-swing!
        if (il > 0.01) {
          this.vel.x += wishDir.x * 11 * dt;
          this.vel.y += wishDir.y * 11 * dt;
        }
        // Subtle aerodynamic drag
        this.vel.multiplyScalar(1 - 0.12 * dt);
      }

      // integrate with sub-steps for collision
      const steps = Math.min(12, Math.ceil((this.vel.length() * dt) / 0.3) || 1);
      const radius = this.vehicle === 'bike' ? 0.55 : this.vehicle === 'scooter' ? 0.42 : 0.35;
      for (let s = 0; s < steps; s++) {
        const ox = this.pos.x, oz = this.pos.z;
        this.pos.x += (this.vel.x * dt) / steps;
        this.pos.z += (this.vel.y * dt) / steps;
        this.world.collide(this.pos, radius);
        const gh = this.world.groundHeight(this.pos.x, this.pos.z, this.pos.y);
        if (gh > this.pos.y + 0.65) { this.pos.x = ox; this.pos.z = oz; }
      }
      const moved = Math.hypot(this.pos.x - before.x, this.pos.z - before.z) / Math.max(dt, 1e-4);
      this.speed = THREE.MathUtils.lerp(this.speed, moved, 0.3);
      if (moved < this.vel.length() * 0.3 && this.grounded) this.vel.multiplyScalar(0.5);

      // vertical
      const gh = this.world.groundHeight(this.pos.x, this.pos.z, this.pos.y);
      if (this.grounded && input.hit('Space') && this.frozen <= 0) {
        this.vy = this.vehicle === 'scooter' ? 5.6 : this.vehicle === 'bike' ? 4.2 : 5.8;
        this.grounded = false;
      }
      this.vy -= (this.web.airAcro ? 20 : 17) * dt;
      this.pos.y += this.vy * dt;
      if (this.pos.y <= gh) {
        this.pos.y = gh;
        this.vy = 0;
        this.grounded = true;
        this.web.airAcro = false;
      } else if (this.pos.y - gh > 0.05 && this.vy <= 0 && this.pos.y - gh < 0.65 && this.grounded) {
        this.pos.y = gh;
      } else if (this.pos.y > gh + 0.05) {
        this.grounded = false;
      }
      this.vel3.set(this.vel.x, this.vy, this.vel.y);
    }

    if (this.grounded && !this.riding && !swinging) {
      this.stepDistance += Math.hypot(this.pos.x - before.x, this.pos.z - before.z);
      if (!onGround || this.stepDistance > Math.min(1.8, 0.65 + this.speed * 0.16)) {
        footfall(this.world.lawnAt(this.pos.x, this.pos.z) > 0, onGround ? Math.min(1, this.speed / 4) : 1.45);
        this.stepDistance = 0;
      }
    }
    if (this.frozen > 0) this.frozen -= dt;

    // place player model & vehicle
    this.model.position.copy(this.pos);
    this.model.rotation.y = this.yaw;
    this.model.userData.steerLean = this.steerLean;
    this.model.userData.swingHand = this.web.hand;

    if (swinging) {
      this.model.userData.pose = 'swing';
    } else if (!this.grounded && this.web.airAcro) {
      this.model.userData.pose = 'air_acro';
    } else if (this.vehicle === 'scooter') {
      this.model.userData.pose = 'scooter';
      const sc = this.currentScooterMesh();
      sc.position.copy(this.pos);
      sc.rotation.set(0, this.yaw, -this.steerLean * 0.22);
      for (const w of sc.userData.wheels) w.rotation.x += (this.speed * dt) / 0.118;
    } else if (this.vehicle === 'bike') {
      this.model.userData.pose = 'bike';
      this.bike.position.copy(this.pos);
      this.bike.rotation.set(0, this.yaw, 0);
      for (const w of this.bike.userData.wheels) w.rotation.x += (this.speed * dt) / 0.352;
    } else {
      this.model.userData.pose = 'walk';
    }

    animatePerson(this.model, this.speed, dt, !this.grounded);
    if (this.vehicle === 'bike') this.bike.userData.pedal(this.model.userData.phase);
    this.web.updateVisuals(this.pos, this.yaw, camera);

    // auto-follow camera when moving and not dragging
    const now = performance.now() / 1000;
    if ((swinging || this.riding || iz > 0.2) && this.speed > 1.5 && now - input.lastLook > (swinging ? 0.9 : 1.6) && !input.dragging) {
      let d = this.yaw - this.camYaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const rate = swinging ? 2.6 : this.vehicle === 'scooter' ? 2.8 : this.vehicle === 'bike' ? 2.2 : 1.1;
      this.camYaw += d * (1 - Math.exp(-dt * rate));
    }
    this.placeCamera(camera, dt, swinging);
  }

  placeCamera(camera, dt, swinging = false) {
    // Give narrow screens a little more peripheral vision. Smooth the height of
    // steps without lagging behind a jump or swinging through a wall.
    const portrait = THREE.MathUtils.clamp(1 - camera.aspect, 0, 0.6);
    const speedExtra = this.reduceMotion ? 0 : Math.max(0, this.speed - 6);
    const wantFov = Math.min(78, 60 + portrait * 14 + speedExtra * (swinging || this.web.airAcro ? 0.53 : 0.34));
    this.fovSmooth = THREE.MathUtils.lerp(this.fovSmooth, wantFov, 1 - Math.exp(-5 * dt));
    if (Math.abs(camera.fov - this.fovSmooth) > 0.025) {
      camera.fov = this.fovSmooth;
      camera.updateProjectionMatrix();
    }
    const head = this.pos.y + (this.riding ? 1.95 : 1.6) + portrait * 0.65;
    if (this.followY == null || Math.abs(head - this.followY) > 1.2 || !this.grounded) this.followY = head;
    this.followY += (head - this.followY) * (1 - Math.exp(-13 * dt));
    const target = this.cameraTarget.set(this.pos.x, this.followY, this.pos.z);
    const dir = this.cameraDir.set(-Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), -Math.cos(this.camYaw) * Math.cos(this.camPitch));
    const extraPull = Math.min(swinging || this.web.airAcro ? 3.5 : 1.3, speedExtra * 0.11);
    let dist = this.camDist + extraPull;
    for (let d = 0.8; d < dist; d += 0.4) {
      const p = this.cameraProbe.copy(target).addScaledVector(dir, d);
      if (this.world.solidAt(p.x, p.y, p.z)) { dist = Math.max(0.45, d - 0.45); break; }
    }
    this.camDistSmooth = dist < this.camDistSmooth ? dist : THREE.MathUtils.lerp(this.camDistSmooth, dist, 1 - Math.exp(-3.5 * dt));
    camera.position.copy(target).addScaledVector(dir, this.camDistSmooth);
    const gh = this.world.groundHeight(camera.position.x, camera.position.z) + 0.3;
    if (camera.position.y < gh) camera.position.y = gh;
    camera.lookAt(target);
  }
}
