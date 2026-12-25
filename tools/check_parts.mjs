import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mergeParts } from '../src/mergeParts.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const parts = [
  new THREE.BoxGeometry().rotateY(.2),
  new THREE.TorusGeometry(.87,.11,6,36).translate(2,1,0).toNonIndexed(),
  new THREE.CylinderGeometry(.2,.4,7,23).translate(9,.5,6)
];
for (const list of [parts, parts.slice(1,2), [new THREE.PlaneGeometry(12,12,256,256),...parts]]) {
  const reference = mergeGeometries(list.map(g=>g.index?g.toNonIndexed():g));
  for (const names of [undefined,['position','normal']]) {
    const joined = mergeParts(list,names);
    const triangles = joined.index ? joined.toNonIndexed() : joined;
    for (const name of names || ['position','normal','uv']) {
      assert.deepEqual(triangles.attributes[name].array,reference.attributes[name].array);
    }
    if (joined.attributes.position.count >= 65536) assert(joined.index.array instanceof Uint32Array);
  }
}
assert(parts.every(g=>g.hasAttribute('uv')), 'Joining altered the source geometry');
console.log('Indexed and mixed batches reproduce positions, normals, UVs and triangle order exactly.');
