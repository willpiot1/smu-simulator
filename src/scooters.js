import * as THREE from 'three';
import { makeScooter, SCOOTER_BRANDS } from './characters.js';
import { rng } from './world.js';

/** Manages parked electric scooters scattered around SMU campus hubs. */
export class Scooters {
  constructor(scene, world, landmarks) {
    this.scene = scene;
    this.world = world;
    this.list = [];
    this.build(landmarks);
  }

  build(landmarks) {
    const w = this.world;
    const R = rng(2026);
    const hubs = [
      // Right near spawn on Main Quad so players see e-scooters immediately!
      [-10, 162], [-22, 160],
      // Dallas Hall front & steps
      landmarks.dallasHallFront ? [landmarks.dallasHallFront.x + 6, landmarks.dallasHallFront.z + 2] : [-10, 96],
      landmarks.dallasHallFront ? [landmarks.dallasHallFront.x - 7, landmarks.dallasHallFront.z + 4] : [-24, 98],
      // Main Quad flagpole & walkways
      landmarks.flagPos ? [landmarks.flagPos.x + 6, landmarks.flagPos.z + 4] : [-12, 232],
      landmarks.flagPos ? [landmarks.flagPos.x - 6, landmarks.flagPos.z - 5] : [-24, 224],
      // Bishop Boulevard & SMU Cox School of Business entrance
      [-26, 315], [-44, 345], [20.5, 324], [20.5, 378], [-24, 385], [-46, 420], [-28, 460],
    ];
    // Add spots near major campus landmarks
    const namedHubs = [
      'Fondren Library', 'Hughes-Trigg Student Center', 'McFarlin Memorial Auditorium',
      'Perkins Chapel', 'Moody Coliseum', 'Dedman Center for Lifetime Sports',
      'Meadows Museum', 'George W. Bush Presidential Center', 'Owens Arts Center',
    ];
    for (const name of namedHubs) {
      const b = w.findNamed(name);
      if (!b || !w.graph?.nodes?.length) continue;
      const ni = w.nearestNode(b.cx, b.maxz + 6);
      const [nx, nz] = w.graph.nodes[ni];
      hubs.push([nx + 1.4, nz + 1.0]);
      hubs.push([nx - 1.5, nz - 0.8]);
    }

    let idx = 0;
    for (const [hx, hz] of hubs) {
      let x = hx, z = hz;
      const gh = w.groundHeight(x, z);
      if (w.solidAt(x, gh + 0.8, z)) {
        if (!w.graph?.nodes?.length) continue;
        const [nx, nz] = w.graph.nodes[w.nearestNode(x, z)];
        x = nx + (R() - 0.5) * 1.4;
        z = nz + (R() - 0.5) * 1.4;
        if (w.solidAt(x, w.groundHeight(x, z) + 0.8, z)) continue;
      }
      const brand = SCOOTER_BRANDS[idx % SCOOTER_BRANDS.length];
      idx++;
      const mesh = makeScooter(brand);
      const y = w.groundHeight(x, z);
      const yaw = R() * Math.PI * 2;
      mesh.position.set(x, y, z);
      mesh.rotation.set(0, yaw, 0.14); // resting on kickstand
      this.scene.add(mesh);
      this.list.push({
        id: idx,
        brand,
        mesh,
        pos: new THREE.Vector3(x, y, z),
        yaw,
        ridden: false,
      });
    }
  }

  /** Find the closest un-ridden scooter within maxDist meters. */
  nearest(pos, maxDist = 3.2) {
    let best = null, bd = maxDist;
    for (const s of this.list) {
      if (s.ridden) continue;
      const d = Math.hypot(s.pos.x - pos.x, s.pos.z - pos.z);
      if (d < bd && Math.abs(s.pos.y - pos.y) < 2.2) { bd = d; best = s; }
    }
    return best;
  }

  /** Park a scooter cleanly on the ground at (x, z, yaw). */
  park(scooter, x, z, yaw) {
    const y = this.world.groundHeight(x, z);
    scooter.pos.set(x, y, z);
    scooter.yaw = yaw;
    scooter.ridden = false;
    scooter.mesh.position.set(x, y, z);
    scooter.mesh.rotation.set(0, yaw, 0.14);
    scooter.mesh.visible = true;
  }
}
