import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { indexRibbon } from '../src/roadHeight.js';
import { compactUnseen, drop } from '../src/staticBuffers.js';

test('road heights keep sloped triangles, overlapping walks and negative cell boundaries', () => {
  const positions = new Float64Array([
    -16,1,-8, 0,3,-8, -16,5,8, 0,10,8,
    -10,4,-2, -6,4,-2, -8,4,2
  ]);
  const height = indexRibbon(positions,new Uint32Array([0,3,6, 6,3,9, 12,15,18, 6,6,9]));
  assert.equal(height(-16,-8,0),1);
  assert.equal(height(-12,0,0),3.5);
  assert.equal(height(-8,0,0),4);
  assert.equal(height(-4,4,0),7);
  assert.equal(height(-4,4,9),9);
  assert.equal(height(-17,1,0),0);
});

test('unseen shared buffers restore once and retain the upload release hook', () => {
  const scene = new T.Scene(), g = new T.BufferGeometry();
  const data = Float32Array.from({length: 12000}, (_,i) => (i%53)/17);
  const a = new T.BufferAttribute(data,3).onUpload(drop);
  g.setAttribute('position',a);
  const live = new T.BufferAttribute(data.slice(),3);
  g.setAttribute('color',live);
  scene.add(new T.Mesh(g),new T.Mesh(g));
  compactUnseen(scene);
  assert.ok(Object.getOwnPropertyDescriptor(a,'array').get);
  assert.ok(!Object.getOwnPropertyDescriptor(live,'array').get);
  const restored = a.array;
  assert.deepEqual(restored,data);
  assert.equal(a.array,restored);
  a.onUploadCallback();
  assert.equal(a.array,null);
});
