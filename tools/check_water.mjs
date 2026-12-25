import assert from 'node:assert/strict';
import * as THREE from 'three';
import { reflection, WaterView } from '../src/reflections.js';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 2, .05, 800);
camera.position.set(0, 2, 7);
camera.lookAt(0, 0, 0);
const water = new THREE.Mesh(new THREE.PlaneGeometry(7, 7).rotateX(-Math.PI/2));
water.material.userData.water = true;
const ground = new THREE.Mesh(new THREE.BoxGeometry());
ground.userData.gridCells = 64;
scene.add(water,ground);
const mobile = new WaterView(scene,true);
const screen = {};
let current = screen, draws = 0;
const renderer = {
  shadowMap:{autoUpdate:true,needsUpdate:true},
  getRenderTarget:()=>current,
  setRenderTarget(t){current=t;},
  render(s, eye) {
    draws++;
    assert.equal(s,scene);
    assert.equal(eye.userData.reflection,true);
    assert(Math.abs(eye.position.y+camera.position.y)<1e-8);
    assert(!water.visible && !ground.visible);
    assert(!this.shadowMap.autoUpdate && !this.shadowMap.needsUpdate);
    assert(current.width<=320);
  }
};
const draw=()=>mobile.render(renderer,scene,camera,'low');
draw();
assert.equal(draws,1);
assert.equal(reflection.uMirrorStrength.value,1);
assert(water.visible && ground.visible && current===screen);
const vp=reflection.uMirrorVP.value.clone();
camera.position.x+=.03;
draw();
assert.equal(draws,1);
assert(reflection.uMirrorVP.value.equals(vp),'Reused image needs its original projection');
camera.position.x+=.5;
draw();
assert.equal(draws,2);
assert(!reflection.uMirrorVP.value.equals(vp));
mobile.captureTime-=200;
draw();
assert.equal(draws,3);
camera.aspect=.5;
camera.updateProjectionMatrix();
draw();
assert.equal(draws,4);
assert.equal(mobile.rt.height,320);
camera.position.z=40;
draw();
assert.equal(draws,4);
assert.equal(reflection.uMirrorStrength.value,0);
camera.position.z=7;
new WaterView(scene,false).render(renderer,scene,camera,'low');
assert.equal(draws,4);
mobile.captureTime-=200;
renderer.render=()=>{throw Error('Interrupted reflection')};
assert.throws(draw,/Interrupted reflection/);
assert(water.visible && ground.visible && current===screen);
assert(renderer.shadowMap.needsUpdate && renderer.shadowMap.autoUpdate);
console.log('Mobile mirror, reprojection, expiry, rotation, range, fallback and state restoration passed.');
