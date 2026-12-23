import { audio, output } from './audio.js';
import * as THREE from 'three';

function playThwip(isZip = false) {
  try {
    const actx = audio();
    if (!actx) return;
    const now = actx.currentTime;
    // Crisp high-frequency noise burst ("thwip!")
    const dur = isZip ? 0.14 : 0.11;
    const buf = actx.createBuffer(1, Math.floor(actx.sampleRate * dur), actx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.pow(1 - i / data.length, 1.8);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = actx.createBufferSource();
    noise.buffer = buf;
    const filter = actx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isZip ? 2800 : 2100, now);
    filter.frequency.exponentialRampToValueAtTime(650, now + dur);
    filter.Q.value = 2.4;
    const gain = actx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter).connect(gain).connect(output());
    noise.start(now);

    // Subtle snappy whip tone
    const osc = actx.createOscillator();
    const og = actx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isZip ? 920 : 680, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + dur);
    og.gain.setValueAtTime(0.06, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(og).connect(output());
    osc.start(now);
    osc.stop(now + dur);
  } catch { /* ignore audio errors */ }
}

/**
 * Spider-Man Web-Swinging & Web-Zip system.
 * Finds real SMU building eaves, Dallas Hall dome, Perkins steeple, stadium towers, and Live Oaks.
 */
export class WebSwinger {
  constructor(scene, world, landmarks) {
    this.scene = scene;
    this.world = world;
    this.landmarks = landmarks;

    this.active = false; // currently attached to a swing web
    this.zipping = false; // currently performing a web-zip
    this.zipTimer = 0;
    this.anchor = new THREE.Vector3();
    this.previewPos = new THREE.Vector3();
    this.previewDir = new THREE.Vector2();
    this.targetAnchor = null; // live preview anchor for HUD reticle
    this.targetIsReal = false;
    this.ropeLen = 25;
    this.hand = 1; // 1 = right hand, -1 = left hand
    this.shootT = 0; // 0..1 shoot-out extension animation
    this.swingTime = 0;
    this.airAcro = false; // true after web-release until landing

    // Visual 3D silk web strand (unit-height cylinder along +Y, stretched from hand to anchor)
    const webGeo = new THREE.CylinderGeometry(0.024, 0.032, 1, 6, 1, false);
    webGeo.translate(0, 0.5, 0);
    const webMat = new THREE.MeshBasicMaterial({ color: '#f6f9ff', transparent: true, opacity: 0.92 });
    this.webMesh = new THREE.Mesh(webGeo, webMat);
    this.webMesh.visible = false;
    this.webMesh.frustumCulled = false;
    scene.add(this.webMesh);

    // Secondary strand for twin-web zip!
    this.webMesh2 = new THREE.Mesh(webGeo, webMat);
    this.webMesh2.visible = false;
    this.webMesh2.frustumCulled = false;
    scene.add(this.webMesh2);

    // Small web-splat ring at anchor point
    const splatGeo = new THREE.RingGeometry(0.12, 0.42, 12);
    const splatMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false });
    this.splat = new THREE.Mesh(splatGeo, splatMat);
    this.splat.visible = false;
    this.splat.frustumCulled = false;
    scene.add(this.splat);

    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
  }

  /**
   * Scan nearby buildings, landmarks, and tall trees for the best swing anchor in front of the camera.
   * Returns { point: Vector3, real: boolean } (always returns a valid point via sky-web fallback if needed).
   */
  findAnchor(pos, fwdXZ, preferSide = 0) {
    const fx = fwdXZ.x, fz = fwdXZ.y;
    const rx = -fz, rz = fx; // right vector in XZ
    const lookX = pos.x + fx * 34, lookZ = pos.z + fz * 34;

    let bestScore = -Infinity;
    let bestPt = null;

    const consider = (ax, ay, az, bonus = 0) => {
      const dx = ax - pos.x, dy = ay - pos.y, dz = az - pos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 10 || dist > 95) return;
      if (dy < 4.5) return; // must be meaningfully above player
      const horiz = Math.hypot(dx, dz) || 1;
      const align = (dx * fx + dz * fz) / horiz;
      if (align < 0.18) return; // must be roughly ahead

      // Ideal distance ~32m, ideal height above player ~18m
      const distScore = 1 - Math.abs(dist - 34) / 62;
      const heightScore = Math.min(1.2, dy / 22);
      const sideDot = (dx * rx + dz * rz) / horiz;
      const sideScore = preferSide ? (sideDot * preferSide > 0 ? 0.18 : 0) : 0;
      const score = align * 2.2 + distScore * 1.1 + heightScore * 0.9 + sideScore + bonus;
      if (score > bestScore) {
        bestScore = score;
        bestPt = new THREE.Vector3(ax, ay, az);
      }
    };

    // 1. Iconic landmark high points (Dallas Hall dome, Perkins steeple, Flagpole, Ford Stadium towers)
    for (const p of this.landmarks?.extraAnchors || []) {
      consider(p.x, p.y, p.z, 0.55);
    }

    // 2. Nearby building roof corners & eaves
    for (const col of this.world.nearArea(lookX, lookZ, 58)) {
      const info = col.binfo;
      if (!info) continue;
      const ay = info.top + 0.4;
      if (ay < pos.y + 4.5) continue;
      const pts = info.pts;
      const step = Math.max(1, Math.floor(pts.length / 8));
      for (let i = 0; i < pts.length; i += step) {
        consider(pts[i][0], ay, pts[i][1], info.style === 'campus' ? 0.25 : 0.1);
      }
    }

    // 3. Tall Live Oaks on campus
    const trees = this.landmarks?.treeAnchors;
    if (trees) {
      for (let i = 0; i < trees.length; i++) {
        const t = trees[i];
        if (Math.abs(t[0] - lookX) > 55 || Math.abs(t[2] - lookZ) > 55) continue;
        consider(t[0], t[1], t[2], -0.15);
      }
    }

    if (bestPt) return { point: bestPt, real: true };

    // Seamless sky-web fallback in wide-open fields (e.g. middle of Ford Stadium or open lawn)
    const side = preferSide || this.hand;
    const skyPt = new THREE.Vector3(
      pos.x + fx * 30 + rx * side * 7,
      Math.max(pos.y + 24, this.world.groundHeight(pos.x, pos.z) + 26),
      pos.z + fz * 30 + rz * side * 7,
    );
    return { point: skyPt, real: false };
  }

  /** Update live target preview for the HUD reticle when not currently swinging. */
  updateTarget(pos, fwdXZ) {
    // The preview comes from static geometry. Reuse it while the aim is stationary.
    if (this.targetAnchor && this.previewHand === this.hand &&
        this.previewPos.distanceToSquared(pos) < 0.04 && this.previewDir.distanceToSquared(fwdXZ) < 0.0001) return;
    this.previewPos.copy(pos);
    this.previewDir.copy(fwdXZ);
    this.previewHand = this.hand;
    const res = this.findAnchor(pos, fwdXZ, -this.hand);
    this.targetAnchor = res.point;
    this.targetIsReal = res.real;
  }

  /** Start a web-swing from the player's current position and 3D velocity. */
  attach(pos, vel3, fwdXZ) {
    this.hand = -this.hand; // alternate left/right shooting hands
    const res = this.findAnchor(pos, fwdXZ, this.hand);
    this.anchor.copy(res.point);
    this.active = true;
    this.zipping = false;
    this.airAcro = false;
    this.shootT = 0;
    this.swingTime = 0;

    const d = pos.distanceTo(this.anchor);
    // Slightly shorter than current distance so the web catches with immediate tension
    this.ropeLen = THREE.MathUtils.clamp(d * 0.94, 7.5, 58);

    // If starting from the ground or low altitude, give a crisp upward hop so you immediately clear the ground!
    const gh = this.world.groundHeight(pos.x, pos.z);
    if (pos.y < gh + 2.5) {
      vel3.y = Math.max(vel3.y, 7.2);
      const horizSpeed = Math.hypot(vel3.x, vel3.z);
      if (horizSpeed < 10) {
        vel3.x += fwdXZ.x * 7.5;
        vel3.z += fwdXZ.y * 7.5;
      }
    }
    playThwip(false);
  }

  /** Release the active web-swing, optionally with a Spacebar web-launch jump boost! */
  release(vel3, fwdXZ, jumpBoost = false) {
    if (!this.active && !this.zipping) return;
    this.active = false;
    this.zipping = false;
    this.airAcro = true;
    this.webMesh.visible = false;
    this.webMesh2.visible = false;
    this.splat.visible = false;

    const speed = vel3.length();
    if (jumpBoost) {
      // Big Spider-Man release launch!
      vel3.y = Math.max(vel3.y + 8.5, 11.5);
      vel3.x += fwdXZ.x * 6.5;
      vel3.z += fwdXZ.y * 6.5;
    } else if (speed > 8) {
      // Smooth arc exit boost
      vel3.y += Math.min(4.8, speed * 0.18);
      vel3.x += fwdXZ.x * 2.2;
      vel3.z += fwdXZ.y * 2.2;
    }
  }

  /** Trigger a high-speed Spider-Man Web-Zip directly toward the targeted anchor! */
  startZip(pos, vel3, fwdXZ) {
    const res = this.findAnchor(pos, fwdXZ, 0);
    this.anchor.copy(res.point);
    this.active = false;
    this.zipping = true;
    this.zipTimer = 0.52;
    this.shootT = 0;
    this.airAcro = true;

    const dir = this.anchor.clone().sub(pos).normalize();
    vel3.copy(dir.multiplyScalar(32));
    vel3.y = Math.max(vel3.y, 10.5);
    playThwip(true);
  }

  /** Step pendulum swing or web-zip physics. */
  stepPhysics(dt, pos, vel3, wishDir, boost) {
    this.shootT = Math.min(1, this.shootT + dt * 11);

    if (this.zipping) {
      this.zipTimer -= dt;
      const toAnchor = this._v1.copy(this.anchor).sub(pos);
      const dist = toAnchor.length();
      if (dist < 4.5 || this.zipTimer <= 0) {
        // Vault upward neatly over the ledge/rooftop on arrival!
        vel3.y = Math.max(vel3.y * 0.5, 8.5);
        this.zipping = false;
        this.webMesh.visible = false;
        this.webMesh2.visible = false;
        this.splat.visible = false;
        return;
      }
      toAnchor.divideScalar(dist);
      vel3.lerp(toAnchor.multiplyScalar(34), 1 - Math.exp(-9 * dt));
      return;
    }

    if (!this.active) return;
    this.swingTime += dt;

    // Gravity
    vel3.y -= 23 * dt;

    // Swing pumping from WASD input + boost
    const pump = boost ? 26 : 16;
    vel3.x += wishDir.x * pump * dt;
    vel3.z += wishDir.y * pump * dt;

    // Shift reels the web in for faster, tighter climbs
    if (boost && this.ropeLen > 9) {
      this.ropeLen = Math.max(9, this.ropeLen - 12 * dt);
    }

    // Low-altitude ground-skimming auto-reel so you swoop cleanly over Bishop Blvd & Main Quad!
    const gh = this.world.groundHeight(pos.x, pos.z);
    if (pos.y < gh + 2.4 && vel3.y < 1) {
      this.ropeLen = Math.max(6.5, this.ropeLen - 9 * dt);
      vel3.y += 14 * dt;
    }

    // Enforce taut rope constraint (pendulum)
    const offset = this._v1.copy(pos).sub(this.anchor);
    const dist = offset.length();
    if (dist > this.ropeLen && dist > 1e-4) {
      const radial = offset.divideScalar(dist); // unit vector from anchor -> player
      // Pull position onto rope sphere
      pos.copy(this.anchor).addScaledVector(radial, this.ropeLen);
      // Remove outward radial velocity
      const vDotR = vel3.dot(radial);
      if (vDotR > 0) {
        vel3.addScaledVector(radial, -vDotR);
      }
      // Subtle heroic momentum preservation on the downswing
      const sp = vel3.length();
      if (sp > 4 && sp < 34) {
        vel3.multiplyScalar(1 + 0.16 * dt);
      }
    }

    // Gentle aerodynamic drag at very high speeds
    const maxSp = boost ? 40 : 34;
    if (vel3.length() > maxSp) vel3.setLength(THREE.MathUtils.lerp(vel3.length(), maxSp, 4 * dt));
  }

  /** Update 3D web line meshes between the player's shooting hand(s) and the anchor. */
  updateVisuals(playerPos, playerYaw, camera) {
    if (!this.active && !this.zipping) {
      this.webMesh.visible = false;
      this.webMesh2.visible = false;
      this.splat.visible = false;
      return;
    }

    const sx = Math.cos(playerYaw), sz = -Math.sin(playerYaw);
    const fx = Math.sin(playerYaw), fz = Math.cos(playerYaw);

    const placeStrand = (mesh, side) => {
      const start = this._v1.set(
        playerPos.x + sx * side * 0.32 + fx * 0.15,
        playerPos.y + 1.55,
        playerPos.z + sz * side * 0.32 + fz * 0.15,
      );
      const end = this._v2.copy(start).lerp(this.anchor, this.shootT);
      const dir = end.sub(start);
      const len = dir.length();
      if (len < 0.05) { mesh.visible = false; return; }
      mesh.visible = true;
      mesh.position.copy(start);
      mesh.scale.set(1, len, 1);
      mesh.quaternion.setFromUnitVectors(this._up, dir.divideScalar(len));
    };

    if (this.zipping) {
      placeStrand(this.webMesh, 1);
      placeStrand(this.webMesh2, -1);
    } else {
      placeStrand(this.webMesh, this.hand);
      this.webMesh2.visible = false;
    }

    this.splat.visible = this.shootT > 0.7;
    if (this.splat.visible) {
      this.splat.position.copy(this.anchor);
      this.splat.lookAt(camera.position);
    }
  }

  /** Project the current target anchor onto 2D screen coordinates for the HUD reticle. */
  reticleScreen(camera) {
    const pt = this.active || this.zipping ? this.anchor : this.targetAnchor;
    if (!pt) return null;
    const v = this._v1.copy(pt).project(camera);
    if (v.z > 1) return null;
    return {
      x: (v.x * 0.5 + 0.5) * innerWidth,
      y: (-v.y * 0.5 + 0.5) * innerHeight,
      attached: this.active || this.zipping,
      real: this.active || this.zipping || this.targetIsReal,
    };
  }
}
