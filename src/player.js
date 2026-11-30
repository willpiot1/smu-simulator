import * as THREE from 'three';
import { makePerson, animatePerson, makeBike } from './characters.js';

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered this frame
    this.dx = 0; this.dy = 0; this.wheel = 0;
    this.dragging = false;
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
    addEventListener('blur', () => this.keys.clear());
    let last = null, touchId = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.4) return;
      this.dragging = true; last = [e.clientX, e.clientY]; touchId = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging || e.pointerId !== touchId) return;
      this.dx += e.clientX - last[0]; this.dy += e.clientY - last[1];
      last = [e.clientX, e.clientY];
      this.lastLook = performance.now() / 1000;
    });
    const up = (e) => { if (e.pointerId === touchId) this.dragging = false; };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', (e) => { this.wheel += e.deltaY; e.preventDefault(); }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // virtual joystick
    const stick = document.getElementById('stick'), knob = document.getElementById('stickKnob');
    let sid = null, center = null;
    stick.addEventListener('pointerdown', (e) => {
      sid = e.pointerId; stick.setPointerCapture(sid);
      const r = stick.getBoundingClientRect(); center = [r.left + r.width / 2, r.top + r.height / 2];
      move(e);
    });
    const move = (e) => {
      if (e.pointerId !== sid) return;
      let x = (e.clientX - center[0]) / 50, y = (e.clientY - center[1]) / 50;
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      this.stick = { x, y };
      knob.style.transform = `translate(${x * 40}px, ${y * 40}px)`;
    };
    stick.addEventListener('pointermove', move);
    const end = (e) => { if (e.pointerId !== sid) return; sid = null; this.stick = { x: 0, y: 0 }; knob.style.transform = ''; };
    stick.addEventListener('pointerup', end);
    stick.addEventListener('pointercancel', end);
    const tap = (id, code) => document.getElementById(id).addEventListener('pointerdown', (e) => { e.stopPropagation(); this.pressed.add(code); this.tapHeld = code; setTimeout(() => (this.tapHeld = null), 250); });
    tap('tJump', 'Space'); tap('tRide', 'KeyE'); tap('tAct', 'KeyT');
  }
  down(...codes) { return this.enabled && codes.some((c) => this.keys.has(c) || this.tapHeld === c); }
  hit(code) { return this.enabled && this.pressed.has(code); }
  endFrame() { this.pressed.clear(); this.dx = this.dy = this.wheel = 0; }
}

export class Player {
  constructor(scene, world, look) {
    this.scene = scene;
    this.world = world;
    this.pos = new THREE.Vector3(-16, 0, 120);
    this.vy = 0;
    this.yaw = Math.PI; // facing north toward Dallas Hall
    this.vel = new THREE.Vector2();
    this.speed = 0;
    this.riding = false;
    this.grounded = true;
    this.frozen = 0;
    this.camYaw = this.yaw;
    this.camPitch = 0.32;
    this.camDist = 7.5;
    this.camDistSmooth = 7.5;
    this.sens = 1;
    this.setLook(look);
    this.bike = makeBike();
    scene.add(this.bike);
    this.bike.visible = true;
    this.parkBike();
  }
  setLook(look) {
    if (this.model) this.scene.remove(this.model);
    this.look = look;
    this.model = makePerson(look);
    this.model.userData.riding = this.riding;
    this.scene.add(this.model);
  }
  parkBike() {
    const r = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.bike.position.copy(this.pos).addScaledVector(r, 0.9);
    this.bike.position.y = this.world.groundHeight(this.bike.position.x, this.bike.position.z);
    this.bike.rotation.set(0, this.yaw, 0.16);
  }
  setRiding(on) {
    if (on === this.riding) return;
    this.riding = on;
    this.model.userData.riding = on;
    if (!on) this.parkBike();
  }
  teleport(x, z, yaw) {
    this.pos.set(x, this.world.groundHeight(x, z), z);
    if (yaw !== undefined) { this.yaw = yaw; this.camYaw = yaw; }
    this.speed = 0;
    if (!this.riding) this.parkBike();
  }

  update(dt, input, camera) {
    // camera orbit
    this.camYaw -= input.dx * 0.0042 * this.sens;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + input.dy * 0.003 * this.sens, -0.25, 1.35);
    this.camDist = THREE.MathUtils.clamp(this.camDist * (1 + input.wheel * 0.0012), 2.5, 28);

    if (input.hit('KeyE') && this.frozen <= 0 && !this.noBike) this.setRiding(!this.riding);
    if (this.noBike && this.riding) this.setRiding(false);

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
    const maxSpeed = this.riding ? (sprint ? 15 : 11) : sprint ? 7.4 : 4.1;
    const fwd = new THREE.Vector2(Math.sin(this.camYaw), Math.cos(this.camYaw));
    const right = new THREE.Vector2(Math.cos(this.camYaw), -Math.sin(this.camYaw));
    let target = new THREE.Vector2();
    if (il > 0.01) {
      target.copy(fwd).multiplyScalar(iz).addScaledVector(right, ix).normalize().multiplyScalar(maxSpeed * Math.min(1, il));
      const wantYaw = Math.atan2(target.x, target.y);
      let d = wantYaw - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const turn = this.riding ? 3.2 : 12;
      this.yaw += THREE.MathUtils.clamp(d, -turn * dt, turn * dt);
      if (this.riding) { // bikes go where they point
        const sp = target.length();
        target.set(Math.sin(this.yaw), Math.cos(this.yaw)).multiplyScalar(sp * Math.max(0.2, Math.cos(d)));
      }
    }
    const accel = this.riding ? 6 : 14;
    this.vel.lerp(target, 1 - Math.exp(-accel * dt));
    if (!this.grounded) this.vel.lerp(target, 0); // keep momentum in the air

    // integrate with sub-steps for collision
    const steps = Math.ceil((this.vel.length() * dt) / 0.3) || 1;
    const before = this.pos.clone();
    for (let s = 0; s < steps; s++) {
      const ox = this.pos.x, oz = this.pos.z;
      this.pos.x += (this.vel.x * dt) / steps;
      this.pos.z += (this.vel.y * dt) / steps;
      this.world.collide(this.pos, this.riding ? 0.55 : 0.35);
      const gh = this.world.groundHeight(this.pos.x, this.pos.z);
      if (gh > this.pos.y + 0.6) { this.pos.x = ox; this.pos.z = oz; }
    }
    const moved = Math.hypot(this.pos.x - before.x, this.pos.z - before.z) / Math.max(dt, 1e-4);
    this.speed = THREE.MathUtils.lerp(this.speed, moved, 0.3);
    if (moved < this.vel.length() * 0.3) this.vel.multiplyScalar(0.5); // stuck on wall

    // vertical
    const gh = this.world.groundHeight(this.pos.x, this.pos.z);
    if (this.grounded && input.hit('Space') && this.frozen <= 0) { this.vy = this.riding ? 4.2 : 5.4; this.grounded = false; }
    this.vy -= 17 * dt;
    this.pos.y += this.vy * dt;
    if (this.pos.y <= gh) { this.pos.y = gh; this.vy = 0; this.grounded = true; }
    else if (this.pos.y - gh > 0.05 && this.vy <= 0 && this.pos.y - gh < 0.65 && this.grounded) { this.pos.y = gh; } // step down stairs
    else if (this.pos.y > gh + 0.05) this.grounded = false;
    if (this.frozen > 0) this.frozen -= dt;

    // place model
    this.model.position.copy(this.pos);
    this.model.rotation.y = this.yaw;
    if (this.riding) {
      this.bike.position.copy(this.pos);
      this.bike.rotation.set(0, this.yaw, 0);
      for (const w of this.bike.userData.wheels) w.rotation.x += (this.speed * dt) / 0.34;
      this.model.position.y += 0.1;
      this.model.position.addScaledVector(new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), -0.18);
    }
    animatePerson(this.model, this.speed, dt, !this.grounded);

    // auto-follow camera when moving and not dragging
    const now = performance.now() / 1000;
    if (this.speed > 1.5 && now - input.lastLook > 1.6 && !input.dragging) {
      let d = this.yaw - this.camYaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.camYaw += d * Math.min(1, dt * (this.riding ? 2.2 : 1.1));
    }
    this.placeCamera(camera, dt);
  }

  placeCamera(camera, dt) {
    const target = new THREE.Vector3(this.pos.x, this.pos.y + (this.riding ? 1.9 : 1.6), this.pos.z);
    const dir = new THREE.Vector3(-Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), -Math.cos(this.camYaw) * Math.cos(this.camPitch));
    let dist = this.camDist;
    for (let d = 0.8; d < this.camDist; d += 0.4) {
      const p = target.clone().addScaledVector(dir, d);
      if (this.world.solidAt(p.x, p.y, p.z)) { dist = Math.max(1.2, d - 0.5); break; }
    }
    this.camDistSmooth = dist < this.camDistSmooth ? dist : THREE.MathUtils.lerp(this.camDistSmooth, dist, 1 - Math.exp(-3 * dt));
    camera.position.copy(target).addScaledVector(dir, this.camDistSmooth);
    const gh = this.world.groundHeight(camera.position.x, camera.position.z) + 0.3;
    if (camera.position.y < gh) camera.position.y = gh;
    camera.lookAt(target);
  }
}
