import * as THREE from 'three';
import { makePerson, animatePerson, makeBike, makeScooter, SCOOTER_BRANDS } from './characters.js';
import { WebSwinger } from './webswing.js';
import { Helicopter } from './helicopter.js';
import { IronSuit } from './ironsuit.js';
import { beep } from './games.js';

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
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.reset());
    addEventListener('resize', () => this.reset());
    let last = null, touchId = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      if (e.pointerType === 'mouse' && e.button === 2) {
        this.rightDown = true;
        return;
      }
      this.dragging = true; last = [e.clientX, e.clientY]; touchId = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging || e.pointerId !== touchId) return;
      this.dx += e.clientX - last[0]; this.dy += e.clientY - last[1];
      last = [e.clientX, e.clientY];
      this.lastLook = performance.now() / 1000;
    });
    const up = (e) => {
      if (e.pointerType === 'mouse' && e.button === 2) this.rightDown = false;
      if (e.pointerId === touchId) this.dragging = false;
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', (e) => { this.wheel += e.deltaY; e.preventDefault(); }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // virtual joystick
    const stick = document.getElementById('stick'), knob = document.getElementById('stickKnob');
    let sid = null, center = null;
    stick.addEventListener('pointerdown', (e) => {
      if (!this.enabled || sid !== null) return;
      sid = e.pointerId; stick.setPointerCapture(sid);
      const r = stick.getBoundingClientRect(); center = [r.left + r.width / 2, r.top + r.height / 2];
      move(e);
    });
    const move = (e) => {
      if (e.pointerId !== sid) return;
      const radius = stick.clientWidth * 0.4;
      let x = (e.clientX - center[0]) / radius, y = (e.clientY - center[1]) / radius;
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      this.stick = { x, y };
      const travel = (stick.clientWidth - knob.clientWidth) / 2;
      knob.style.transform = `translate(${x * travel}px, ${y * travel}px)`;
    };
    stick.addEventListener('pointermove', move);
    const end = (e) => { if (e.pointerId !== sid) return; sid = null; this.stick = { x: 0, y: 0 }; knob.style.transform = ''; };
    stick.addEventListener('pointerup', end);
    stick.addEventListener('pointercancel', end);
    stick.addEventListener('lostpointercapture', end);
    this.cancelPointers = () => { sid = touchId = null; last = null; knob.style.transform = ''; };
    const tap = (id, code) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => { if (!this.enabled) return; e.stopPropagation(); this.pressed.add(code); });
    };
    tap('tRide', 'KeyE'); tap('tScoot', 'KeyR'); tap('tAct', 'KeyT'); tap('tHeli', 'KeyC'); tap('tIron', 'KeyI');
    // JUMP stays held while your thumb is down, so it can climb in flight
    const tJump = document.getElementById('tJump');
    if (tJump) {
      tJump.addEventListener('pointerdown', (e) => { if (!this.enabled) return; e.stopPropagation(); this.pressed.add('Space'); this.tapHeld = 'Space'; tJump.setPointerCapture(e.pointerId); });
      const jumpUp = () => { if (this.tapHeld === 'Space') this.tapHeld = null; };
      tJump.addEventListener('pointerup', jumpUp);
      tJump.addEventListener('pointercancel', jumpUp);
      tJump.addEventListener('lostpointercapture', jumpUp);
    }
    const tDown = document.getElementById('tDown');
    tDown.addEventListener('pointerdown', e => { if (!this.enabled) return; e.stopPropagation(); this.touchDownHeld = true; tDown.setPointerCapture(e.pointerId); });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) tDown.addEventListener(type, () => { this.touchDownHeld = false; });
    const tWeb = document.getElementById('tWeb');
    if (tWeb) {
      tWeb.addEventListener('pointerdown', (e) => { if (!this.enabled) return; e.stopPropagation(); this.webTouchHeld = true; tWeb.setPointerCapture(e.pointerId); });
      const webUp = () => { this.webTouchHeld = false; };
      tWeb.addEventListener('pointerup', webUp);
      tWeb.addEventListener('pointercancel', webUp);
      tWeb.addEventListener('lostpointercapture', webUp);
    }
  }
  get enabled() { return this._enabled; }
  set enabled(value) { if (!value) this.reset(); this._enabled = value; }
  reset() {
    this.keys.clear(); this.pressed.clear(); this.stick = { x: 0, y: 0 };
    this.dx = this.dy = this.wheel = 0; this.dragging = false;
    this.rightDown = this.webTouchHeld = this.touchDownHeld = false; this.tapHeld = null;
    this.cancelPointers?.();
  }
  down(...codes) { return this.enabled && codes.some((c) => this.keys.has(c) || this.tapHeld === c || (c === 'KeyQ' && this.touchDownHeld)); }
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
    if (this.iron.active) { ui?.banner('Iron Man suit is on', 'Press I to take the armor off first'); return false; }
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
    if (mode === 'heli') { this.boardHeli(); ui?.banner('SMU Air One', 'W/S fly · A/D turn · Space climb · Q descend · Shift boost · V aerial view · 4 or C land'); return true; }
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
    if (this.model) this.scene.remove(this.model);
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
      else { this.boardHeli(); this.ui?.banner('SMU Air One', 'W/S fly · A/D turn · Space climb · Q descend · Shift boost · V aerial view · C land'); return; }
    }
    // camera orbit
    this.camYaw -= input.dx * 0.0042 * this.sens;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + input.dy * 0.003 * this.sens, -0.4, 1.35);
    this.camDist = THREE.MathUtils.clamp(this.camDist * (1 + input.wheel * 0.0012), 2.5, 28);

    const fwd = new THREE.Vector2(Math.sin(this.camYaw), Math.cos(this.camYaw));
    const right = new THREE.Vector2(Math.cos(this.camYaw), -Math.sin(this.camYaw));

    // Update live web-swing anchor reticle preview
    if (!this.noBike && !this.web.active && !this.web.zipping) {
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
      for (const w of sc.userData.wheels) w.rotation.x += (this.speed * dt) / 0.14;
      this.model.position.y += 0.2;
      this.model.position.addScaledVector(new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), -0.05);
    } else if (this.vehicle === 'bike') {
      this.model.userData.pose = 'bike';
      this.bike.position.copy(this.pos);
      this.bike.rotation.set(0, this.yaw, 0);
      for (const w of this.bike.userData.wheels) w.rotation.x += (this.speed * dt) / 0.34;
      this.model.position.y += 0.1;
      this.model.position.addScaledVector(new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), -0.18);
    } else {
      this.model.userData.pose = 'walk';
    }

    animatePerson(this.model, this.speed, dt, !this.grounded);
    this.web.updateVisuals(this.pos, this.yaw, camera);

    // auto-follow camera when moving and not dragging
    const now = performance.now() / 1000;
    if (this.speed > 1.5 && now - input.lastLook > (swinging ? 0.9 : 1.6) && !input.dragging) {
      let d = this.yaw - this.camYaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const rate = swinging ? 2.6 : this.vehicle === 'scooter' ? 2.8 : this.vehicle === 'bike' ? 2.2 : 1.1;
      this.camYaw += d * Math.min(1, dt * rate);
    }
    this.placeCamera(camera, dt, swinging);
  }

  placeCamera(camera, dt, swinging = false) {
    // Dynamic FOV boost when web-swinging or boosting on e-scooter
    const speedExtra = Math.max(0, this.speed - 11);
    const wantFov = THREE.MathUtils.clamp(60 + speedExtra * (swinging || this.web.airAcro ? 0.65 : 0.4), 60, 76);
    if (Math.abs(wantFov - this.fovSmooth) > 0.05) {
      this.fovSmooth = THREE.MathUtils.lerp(this.fovSmooth, wantFov, 1 - Math.exp(-5 * dt));
      camera.fov = this.fovSmooth;
      camera.updateProjectionMatrix();
    }

    const target = new THREE.Vector3(this.pos.x, this.pos.y + (this.vehicle === 'scooter' ? 2.0 : this.vehicle === 'bike' ? 1.9 : 1.6), this.pos.z);
    const dir = new THREE.Vector3(-Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), -Math.cos(this.camYaw) * Math.cos(this.camPitch));
    const extraPull = swinging || this.web.airAcro ? Math.min(3.5, speedExtra * 0.14) : 0;
    let dist = this.camDist + extraPull;
    for (let d = 0.8; d < dist; d += 0.4) {
      const p = target.clone().addScaledVector(dir, d);
      if (this.world.solidAt(p.x, p.y, p.z)) { dist = Math.max(1.2, d - 0.5); break; }
    }
    this.camDistSmooth = dist < this.camDistSmooth ? dist : THREE.MathUtils.lerp(this.camDistSmooth, dist, 1 - Math.exp(-3.5 * dt));
    camera.position.copy(target).addScaledVector(dir, this.camDistSmooth);
    const gh = this.world.groundHeight(camera.position.x, camera.position.z) + 0.3;
    if (camera.position.y < gh) camera.position.y = gh;
    camera.lookAt(target);
  }
}
