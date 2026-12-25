// Check actual bone transforms for both rigs, at walking, jogging and sprint speeds.
import * as THREE from 'three';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { animatePerson } from '../src/animation.js';

const buffer = gunzipSync(readFileSync(new URL('../src/assets/people/people.bin',import.meta.url)));
const { joints } = JSON.parse(buffer.toString('utf8',4,4 + buffer.readUInt32LE()));
function rig(J) {
  const p = new THREE.Group(), body = new THREE.Group();
  p.add(body);
  const u = p.userData = { J, phase:0, idle:0, body };
  for (const name in J) u[name] = new THREE.Bone();
  for (const chain of [['hips','spine','neck','head'], ...['L','R'].flatMap(s =>
    [['spine','arm'+s,'fore'+s,'hand'+s],['hips','leg'+s,'shin'+s,'foot'+s]])]) {
    for (let i = 0; i < chain.length; i++) {
      const b = u[chain[i]];
      if (b.parent) continue;
      b.position.fromArray(J[chain[i]]);
      if (i) b.position.sub(new THREE.Vector3(...J[chain[i-1]]));
      (i ? u[chain[i-1]] : body).add(b);
    }
  }
  return p;
}
for (const [sex,J] of Object.entries(joints)) for (const speed of [.8,1.4,1.75,2.1,2.4,2.9,3.2,4.1,5.5,7.4]) {
  const p = rig(J), u = p.userData;
  let low = 1, height = 0, drift = 0, jump = 0, contacts = 0;
  const prev = {};
  let lastHip, lastDy, hipStep = 0, hipChange = 0, slip = 0;
  let counter = 0, legPower = 0, armPower = 0;
  const fore = joint => joint.getWorldPosition(new THREE.Vector3()).z;
  for (let frame=0; frame<240; frame++) {
    p.position.z += speed/60;
    animatePerson(p, speed, 1/60);
    if (frame > 0) {
      const dy = u.hips.position.y - lastHip;
      hipStep = Math.max(hipStep,Math.abs(dy));
      if (frame > 1) hipChange = Math.max(hipChange,Math.abs(dy-lastDy));
      lastDy = dy;
    }
    lastHip = u.hips.position.y;
    const legs = fore(u.footL) - fore(u.footR);
    const arms = fore(u.handL) - fore(u.handR);
    counter += arms*legs;
    legPower += legs*legs;
    armPower += arms*arms;
    for (const side of ['L','R']) {
      const ankle = u['foot'+side], at = ankle.getWorldPosition(new THREE.Vector3());
      const sole = z => ankle.localToWorld(new THREE.Vector3(0,-J.footL[1]+.012,z)).y;
      const y = Math.min(sole(-.054),sole(.151));
      low = Math.min(low,y); height = Math.max(height,y);
      const flat = y < .012 && Math.abs(sole(-.054)-sole(.151)) < .002;
      const old = prev[side];
      if (old) {
        jump = Math.max(jump, Math.abs(at.y-old.at.y));
        // The ankle rolls over a stationary toe or heel near the two
        // ends of stance. Measure slip only while the entire shoe is flat.
        if (flat && old.flat) {
          drift = Math.max(drift,Math.abs(at.z-old.at.z)); contacts++;
        }
      }
      const plant = flat && old?.flat ? old.plant : at.z;
      slip = Math.max(slip, Math.abs(at.z - plant));
      prev[side] = {at,flat,plant};
    }
  }
  console.log(sex, speed, 'm/s', contacts, 'contacts, max flat-foot slip', (drift*1000).toFixed(2), 'mm/frame, total', (slip*1000).toFixed(1), 'mm, vertical step', (hipStep*1000).toFixed(1), 'mm');
  assert(hipStep < .02 && hipChange < .014, 'Abrupt pelvis motion during leg recovery');
  assert(counter / Math.sqrt(legPower*armPower) < -.86, 'Arm swing is out of phase with the opposite leg');
  assert(contacts > 20, 'Expected planted frames on each rig');
  assert(low >= -.004 && low < .01, 'Shoe misses the ground or penetrates it');
  assert(height > .06 && height < .53, 'Swing clearance outside gait range');
  assert(slip < .01, 'Foot moved more than a centimetre across support');
  assert(drift < .005, 'Shoe slipped more than 5 mm in one planted frame');
  assert(jump < .08, 'Ankle position jumped unexpectedly');
}
