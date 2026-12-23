import { Scene, Vector3, PerspectiveCamera } from 'three';
import { loadCampus } from './node-runtime.mjs';
import { newWeek, schedule } from '../src/week.js';

let seed = 1915;
Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const { Traffic, Sky } = await loadCampus('traffic', 'sky');
const sky = Object.assign(Object.create(Sky.prototype), { timeMode: 'real' });
const traffic = new Traffic(new Scene(), { addCircleCollider() {} }, { coarse: true });
traffic.setQuality('low');
traffic.setMode('heavy');
const pos = new Vector3(450, 0, 800);
const camera = new PerspectiveCamera(60, 390 / 844);
camera.position.copy(pos);
function sample(name, fn, count, batch = 1) {
  for (let i = 0; i < 60; i++) fn(i);
  const times = [];
  for (let i = 0; i < count; i++) {
    const start = performance.now();
    for (let j = 0; j < batch; j++) fn(i);
    times.push((performance.now() - start) * 1000 / batch);
  }
  times.sort((a, b) => a - b);
  const us = (p) => times[Math.floor(count * p)].toFixed(2);
  console.log(name + ' (' + count * batch + ' calls)   median ' + us(0.5) + ' µs   p95 ' + us(0.95) + ' µs');
}
console.log('CPU simulation only with Node ' + process.version);
sample('Dallas time', () => sky.dallasHours(), 100, 20);
const state = newWeek(1915);
sample('Three planner offers', (i) => { state.turn = i % 21; schedule(state); }, 420, 50);
sample('Phone traffic at 5 pm', () => traffic.update(1 / 60, pos, 17, 0, null, camera), 1200);
console.log(traffic.cars.length + ' active cars, ' + traffic.capNow + ' maximum');
