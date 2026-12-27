import * as THREE from 'three';
import { makePerson, animatePerson, makeBike, makeScooter, SCOOTER_BRANDS } from './characters.js';
import { WebSwinger } from './webswing.js';
import { Helicopter } from './helicopter.js';
import { IronSuit } from './ironsuit.js';
import { beep } from './games.js';
import { say } from './lite.js';
import { disposePerson } from './people.js';

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered this frame
    this.dx = 0; this.dy = 0; this.wheel = 0;
    this.dragging = false;
    this.rightDown = false;
    this.webTouchHeld = false;
    this.lastLook = -10;
    this.touchStick = { x: 0, y: 0 };
    this.pad = { keys: new Set(), stick: { x: 0, y: 0 }, web: false }; // filled each frame by gamepad.js
    this.enabled = true;
    addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.rightDown = false; this.webTouchHeld = false; });
    let last = null, touchId = null, gap = 0;
    const fingers = new Map(), spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button === 2) {
        this.rightDown = true;
        return;
      }
      if (e.pointerType === 'touch') {
        fingers.set(e.pointerId, [e.clientX, e.clientY]);
        if (fingers.size === 2) { gap = spread(); this.dragging = false; return; } // second finger: pinch to zoom
        if (fingers.size > 2) return;
      }
      this.dragging = true; last = [e.clientX, e.clientY]; touchId = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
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
      fingers.delete(e.pointerId);
      if (e.pointerType === 'mouse' && e.button === 2) this.rightDown = false;
      if (e.pointerId === touchId) this.dragging = false;
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', (e) => { this.wheel += e.deltaY; e.preventDefault(); }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // thumbstick: appears under the left thumb, wherever it lands
    const pad = document.getElementById('touch'), stick = document.getElementById('stick'), knob = document.getElementById('stickKnob');
    let sid = null, center = null;
    const move = (e) => {
      if (e.pointerId !== sid) return;
      let x = (e.clientX - center[0]) / 46, y = (e.clientY - center[1]) / 46;
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      this.touchStick = l < 0.14 ? { x: 0, y: 0 } : { x, y };
      knob.style.transform = `translate(${x * 40}px, ${y * 40}px)`;
    };
    pad.addEventListener('pointerdown', (e) => {
      if (e.target.id !== 'stickZone' || sid !== null) return;
      e.preventDefault(); sid = e.pointerId; e.target.setPointerCapture(sid);
      center = [Math.max(62, e.clientX), Math.min(innerHeight - 62, e.clientY)];
      Object.assign(stick.style, { left: `${center[0] - 56}px`, top: `${center[1] - 56}px`, bottom: 'auto' }); stick.classList.add('on');
      move(e);
    });
    pad.addEventListener('pointermove', move);
    const end = (e) => {
      if (e.pointerId !== sid) return;
      sid = null; this.touchStick = { x: 0, y: 0 }; knob.style.transform = ''; stick.classList.remove('on');
      Object.assign(stick.style, { left: '', top: '', bottom: '' });
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, end);
    const tWeb = document.getElementById('tWeb');
    if (tWeb) {
      tWeb.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.webTouchHeld = true; tWeb.setPointerCapture(e.pointerId); });
      const webUp = () => { this.webTouchHeld = false; };
      tWeb.addEventListener('pointerup', webUp);
      tWeb.addEventListener('pointercancel', webUp);
    }
  }
  /** Whichever analog stick is in use: the controller's, or the one under the left thumb. */
  get stick() { const p = this.pad.stick; return p.x || p.y ? p : this.touchStick; }
  /** Shift, or the on-screen stick pushed all the way (a controller sprints with L3 or L2). */
  get sprint() { return this.down('ShiftLeft', 'ShiftRight') || Math.hypot(this.touchStick.x, this.touchStick.y) > 0.95; }
  down(...codes) { return this.enabled && codes.some((c) => this.keys.has(c) || this.pad.keys.has(c)); }
  hit(code) { return this.enabled && this.pressed.has(code); }
  webHeld() { return this.enabled && (this.keys.has('KeyF') || this.rightDown || this.webTouchHeld || this.pad.web); }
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
    this.camPitch = 0.125;
    this.camDist = 4.65;
    this.camDistSmooth = this.camDist;
    this.fovSmooth = 60;
    this.sens = 1;
    this.steerLean = 0;
    this._wasWebHeld = false;
    this.setLook(look);

    this.bike = makeBike();
    scene.add(this.bike);
    this.bike.visible = false;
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
    this.camYaw = this.heli.yaw; this.camPitch = 0.125;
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
    if (this.iron.active) { ui?.banner('Iron Man suit is on', say('Press I to take the armor off first', 'Switch to Walk first', 'Press □ to take the armor off first')); return false; }
    if (this.heli.flying) {
      if (mode === 'heli') mode = 'walk'; // pressing 4 again lands, like C
      this.afterLanding = mode;
      if (this.heli.tryExit(this, ui)) { this.leftHeli(camera); this.applyGroundTravel(mode); }
      return true;
    }
    const hall = this.world.walkHallAt(this.pos);
    if (mode !== 'walk' && (hall || this.world.cox?.commons.inside(this.pos))) {
      ui?.banner(hall ? (hall.title || 'Inside Dallas Hall') : 'Inside Cox', 'Walk outside to change vehicles');
      return false;
    }
    if (mode !== 'walk' && (this.noBike || (mode === 'heli' && this.noHeli))) {
      ui?.banner(mode === 'heli' ? 'Helicopter grounded' : 'No vehicles right now', 'Finish or give up the current challenge first');
      return false;
    }
    if (mode === 'heli') { this.boardHeli(); ui?.banner('SMU Air One', say('W/S fly · A/D turn · Space climb · Q descend · Shift boost · V aerial view · 4 or C land', 'Hold Up to climb. Switch to Walk to land.', 'R2 fly · Left stick turn · × climb · ○ descend · L3 boost · △ aerial view · □ land')); return true; }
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
    this.bike.visible = true;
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

  teleport(x, z, yaw, entryY=null) {
    this.world.rotunda?.lift.reset();
    this.iron?.forceOff(this);
    this.web.release(this.vel3, new THREE.Vector2(Math.sin(this.yaw), Math.cos(this.yaw)), false);
    this.web.airAcro = false;
    this.eyeY = undefined;
    this.pos.set(x, this.world.groundHeight(x, z, entryY), z);
    this.world.eastRooms?.spawn(this.pos,entryY);
    if (yaw !== undefined) { this.yaw = yaw; this.camYaw = yaw; }
    this.speed = 0;
    this.vel.set(0, 0);
    this.vel3.set(0, 0, 0);
    this.vy = 0;
    if (this.vehicle === 'none') this.bike.visible = false;
  }

  update(dt, input, camera) {
    const lift=this.world.rotunda?.lift;
    if(lift?.step(this,input,dt,camera)){
      animatePerson(this.model,0,dt,false,this.world,0);
      return;
    }
    // ----- 1–4 travel bar -----
    const pick = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].findIndex((c) => input.hit(c));
    if (!lift?.controls && pick >= 0 && this.selectTravel(['walk', 'bike', 'scooter', 'heli'][pick], camera)) return;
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
    const hall=this.world.walkHallAt(this.pos);
    const indoors=hall || this.world.cox?.commons.inside(this.pos);
    if (indoors && (input.hit('KeyC')||input.hit('KeyI')||input.hit('KeyE')||input.hit('KeyR'))) {
      this.ui?.banner(hall ? (hall.title || 'Inside Dallas Hall') : 'Inside Cox','Walk outside to change vehicles');
    }
    if (!indoors && input.hit('KeyI') && this.frozen <= 0) {
      if (this.noBike || this.noHeli) this.ui?.banner('Suit locked', 'Finish or give up the current challenge first');
      else if (!this.grounded) this.ui?.banner('Touch down first', 'The armor needs you on your feet to lock on');
      else { this.suitUp(); this.ui?.banner('Suiting up…', 'Armor inbound'); return; }
    }
    if (!indoors && input.hit('KeyC') && this.frozen <= 0) {
      if (this.noBike || this.noHeli) this.ui?.banner('Helicopter grounded', 'Finish or give up the current challenge first');
      else { this.boardHeli(); this.ui?.banner('SMU Air One', say('W/S fly · A/D turn · Space climb · Q descend · Shift boost · V aerial view · C land', '')); return; }
    }
    // camera orbit
    this.camYaw -= input.dx * 0.0042 * this.sens;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + input.dy * 0.003 * this.sens, hall ? -1.565 : -0.4, 1.35);
    this.camDist = THREE.MathUtils.clamp(this.camDist * (1 + input.wheel * 0.0012), 2.5, 28);

    const fwd = new THREE.Vector2(Math.sin(this.camYaw), Math.cos(this.camYaw));
    const right = new THREE.Vector2(Math.cos(this.camYaw), -Math.sin(this.camYaw));

    // Update live web-swing anchor reticle preview
    if (!indoors && !this.noBike && !this.web.active && !this.web.zipping) {
      this.web.updateTarget(this.pos, fwd);
    }

    // Vehicle toggles (disabled during Tag)
    if (this.noBike || indoors) {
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
    const webHeld = !indoors && !this.noBike && this.frozen <= 0 && input.webHeld();
    if (!indoors && !this.noBike && this.frozen <= 0) {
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
    const sprint = input.sprint;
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
        const floor=!this.riding && this.world.eastRooms?.step(this.pos,radius);
        if(typeof floor==='number'){
          if(this.grounded)this.pos.y=floor;
          continue;
        }
        this.world.collide(this.pos, radius);
        const gh = this.world.groundHeight(this.pos.x, this.pos.z, this.pos.y);
        if (gh > this.pos.y + 0.65) { this.pos.x = ox; this.pos.z = oz; }
      }
      const moved = Math.hypot(this.pos.x - before.x, this.pos.z - before.z) / Math.max(dt, 1e-4);
      this.speed = THREE.MathUtils.lerp(this.speed, moved, 0.3);
      if (moved < this.vel.length() * 0.3 && this.grounded) this.vel.multiplyScalar(0.5);

      // vertical
      const rooms=this.world.eastRooms;
      const gh = rooms?.inside(this.pos)?rooms.bodyHeight(this.pos):this.world.groundHeight(this.pos.x, this.pos.z, this.pos.y);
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
      for (const w of sc.userData.wheels) w.rotation.x += (this.speed * dt) / 0.118;
    } else if (this.vehicle === 'bike') {
      this.model.userData.pose = 'bike';
      this.bike.position.copy(this.pos);
      this.bike.rotation.set(0, this.yaw, 0);
      for (const w of this.bike.userData.wheels) w.rotation.x += (this.speed * dt) / 0.352;
    } else {
      this.model.userData.pose = 'walk';
    }

    animatePerson(this.model, this.speed, dt, !this.grounded, this.world,
      Math.hypot(this.pos.x - before.x, this.pos.z - before.z));
    if (this.vehicle === 'bike') this.bike.userData.pedal(this.model.userData.phase);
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
    const hall=this.world.walkHallAt(this.pos);
    const foot = !this.riding && !swinging && !this.web.airAcro;
    const wantFov = Math.min(76, (foot ? (hall ? 66 : 54) + Math.min(this.speed * 0.65, 5) : 60) + speedExtra * (swinging || this.web.airAcro ? 0.65 : 0.4));
    if (Math.abs(wantFov - this.fovSmooth) > 0.05) {
      this.fovSmooth = THREE.MathUtils.lerp(this.fovSmooth, wantFov, 1 - Math.exp(-5 * dt));
      camera.fov = this.fovSmooth;
      camera.updateProjectionMatrix();
    }

    const room=this.world.cox?.commons;
    const inside=room?.inside(this.pos);
    const close=inside || hall || this.world.belowHillcrest?.(this.pos.x,this.pos.y,this.pos.z);
    const lower=this.world.lower;
    const below=lower?.contains(this.pos.x,this.pos.y,this.pos.z);
    const descent=inside && foot ? lower.view(this.pos) : 0;
    const slope=inside && foot ? Math.max(room.stairView(this.pos),descent) : 0;
    const baseY = hall && this.grounded ? hall.bodyHeight(this.pos) ?? this.pos.y :
      slope && this.grounded ? room.bodyHeight(this.pos) : this.pos.y;
    const target = new THREE.Vector3(this.pos.x, baseY + (this.vehicle === 'scooter' ? 2.0 : this.vehicle === 'bike' ? 1.9 : 1.6-.32*slope), this.pos.z);
    // Frame the walker just off centre and damp the vertical steps at curbs and stairs.
    const stair = hall ? hall.stairView(this.pos) : 0;
    const maxShoulder = hall ? (camera.aspect<.85 ? .31 : .46) * (1-.72*stair) : .54;
    const shoulder = foot ? Math.min(maxShoulder, this.camDist * 0.12) : 0;
    this.shoulder = THREE.MathUtils.lerp(this.shoulder ?? shoulder, shoulder, 1 - Math.exp(-7 * dt));
    const side = new THREE.Vector3(-Math.cos(this.camYaw), 0, Math.sin(this.camYaw));
    const offset = target.clone().addScaledVector(side, this.shoulder);
    const interior=hall && hall===this.world.eastRooms;
    const solid=p=>interior?hall.blocksCamera(p):this.world.solidAt(p.x,p.y,p.z);
    if (!solid(offset)) target.copy(offset);
    if (this.grounded && Math.abs(target.y - this.eyeY) < 0.65) target.y = THREE.MathUtils.lerp(this.eyeY, target.y, 1 - Math.exp(-11 * dt));
    this.eyeY = target.y;
    let pitch=THREE.MathUtils.lerp(this.camPitch,-.47*(descent?Math.cos(this.camYaw):Math.sin(this.camYaw)),slope*.91);
    if (hall && this.grounded) {
      pitch=THREE.MathUtils.lerp(pitch,-.32*hall.stairDirection(this.pos)*Math.cos(this.camYaw-(hall.yaw||0)),stair);
    }
    const dir = new THREE.Vector3(-Math.sin(this.camYaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(this.camYaw) * Math.cos(pitch));
    const extraPull = swinging || this.web.airAcro ? Math.min(3.5, speedExtra * 0.14) : 0;
    let dist = this.camDist + extraPull + (foot ? 0 : 1.8);
    if (room) dist = THREE.MathUtils.lerp(dist, Math.min(dist, this.camDist*.78,5.5-2.68*slope),room.approach(this.pos));
    const approach=below ? 1 : descent ? 1-THREE.MathUtils.smoothstep(this.pos.z,330.5,332.9) : 0;
    dist=THREE.MathUtils.lerp(dist,Math.min(dist,3.08),approach);
    if (hall) dist=Math.min(dist,3.65-.81*stair);
    for (let d = close ? .22 : .8; d < dist; d += close ? .13 : .4) {
      const p = target.clone().addScaledVector(dir, d);
      if ((below && (p.y>lower.height(this.pos.x,this.pos.z,this.pos.y)+3.3 || !lower.contains(p.x,p.y,p.z)&&p.z<330.44)) || solid(p) || (inside && room.blocksCamera(p)) || (hall && !interior && hall.blocksCamera(p))) {
        dist = Math.max(close ? .18 : 1.2, d - (close ? .34 : .5)); break;
      }
    }
    this.camDistSmooth = dist < this.camDistSmooth ? dist : THREE.MathUtils.lerp(this.camDistSmooth, dist, 1 - Math.exp(-3.5 * dt));
    camera.position.copy(target).addScaledVector(dir, this.camDistSmooth);
    const terrace=this.world.underBridge(this.pos.x,this.pos.y,this.pos.z);
    const gh = interior ? baseY+.24 : this.world.groundHeight(camera.position.x, camera.position.z,close || terrace ? this.pos.y : null) + 0.3;
    if (camera.position.y < gh) camera.position.y = gh;
    // Ease above the player's head as the view approaches the zenith.
    // The usual orbit hits the floor before the glass can come into view.
    if(hall && foot && pitch<-.44) {
      const blend=THREE.MathUtils.smoothstep(-pitch,.44,1.18);
      const aim=target.clone().sub(camera.position).normalize().lerp(dir.negate(),blend);
      camera.position.lerp(this.pos.clone().setY(baseY+1.97),blend);
      target.copy(camera.position).add(aim);
    }
    camera.lookAt(target);
  }
}
