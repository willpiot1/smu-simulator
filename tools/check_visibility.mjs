// Deterministic checks for the geometry shared by the worker and serial
// startup paths, and for index updates as a camera turns in place.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { weld } from '../src/weld.js';
import { campusBatches, mobileView } from '../src/visibility.js';

const attrs = {
  position: { array: new Float32Array([0,0,0, 0,0,0, 0,0,0, -0,0,0, 0,0,0]), itemSize: 3 },
  normal: { array: new Int8Array([0,127,0,0, 0,-127,0,0, 0,127,0,0, 0,127,0,0, 0,-127,0,0]), itemSize: 4 },
  uv: { array: new Float32Array([0,0, 0,0, 0,1, 0,0, 0,0]), itemSize: 2 }
};
const { index, output } = weld(attrs);
assert.deepEqual([...index], [0,1,2,0,1]);
for (const [key, { array, itemSize }] of Object.entries(attrs)) {
  for (const [i, value] of array.entries()) {
    assert(value === output[key][index[Math.floor(i/itemSize)]*itemSize + i%itemSize]);
  }
}
console.log('Packed geometry preserves normals, UV seams and corner order.');

const renderer = { shadowMap: { enabled: false } };
const camera = new THREE.PerspectiveCamera(45, .55, .05, 200);
camera.position.set(11,5,12);
const scene = new THREE.Scene();
const meshes = [['roadBatch',32],['staticTile',42],['buildingTile',48],['gridCells',64],['gridCells',128],['gridCells',150]].map(([key,n]) => {
  const geometry = new THREE.PlaneGeometry(128,128,n,n).rotateX(-Math.PI/2);
  const mesh = new THREE.Mesh(geometry);
  mesh.position.set(8,0,-4);
  mesh.userData[key] = key === 'gridCells' ? n : true;
  scene.add(mesh);
  return { mesh, source: geometry.index.array, original: geometry };
});
const draw = campusBatches(scene);
const p = new THREE.Vector3(), box = new THREE.Box3();
for (const target of [[0,0,0], [45,0,12], [11,100,12], [0,0,0], null]) {
  if (target) camera.lookAt(...target);
  renderer.shadowMap.enabled = !target;
  const frustum = mobileView(camera, renderer, 'low');
  draw(frustum);
  for (const { mesh, source, original } of meshes) {
    const { index, drawRange, attributes } = mesh.geometry;
    if (mesh.userData.staticTile) {
      assert.equal(original.index.array, source);
      assert.equal(original.drawRange.count, Infinity);
      assert.equal(original.attributes.position, attributes.position);
    }
    const submitted = new Set();
    for (let i=0; i<drawRange.count; i+=3) submitted.add(index.array.subarray(i,i+3).join(','));
    assert.equal(submitted.size*3, drawRange.count, 'Duplicate triangles');
    assert.equal(mesh.visible, submitted.size>0);
    if (!frustum) assert.equal(drawRange.count, source.length, 'Multi-view restoration');
    else assert(drawRange.count < source.length);
    for (let i=0; i<source.length; i+=3) {
      box.makeEmpty();
      for (let j=0; j<3; j++) box.expandByPoint(p.fromBufferAttribute(attributes.position, source[i+j]).applyMatrix4(mesh.matrixWorld));
      if (!frustum || frustum.intersectsBox(box)) assert(submitted.has(source.subarray(i,i+3).join(',')), 'Missing triangle');
    }
    const version = index.version;
    draw(frustum);
    assert.equal(index.version, version, 'Stationary camera forced an upload');
  }
}
console.log('Camera turns, empty view, re-entry and full shadow pass preserve all visible triangles.');

// Face a wall from its outside. Keep a clump in front of it, one peeking
// over the parapet, one grazing the outer edge and one wholly to the side.
const courtyard = new THREE.Scene();
const clumps = new THREE.InstancedMesh(new THREE.BoxGeometry(.6,.6,.6), new THREE.MeshBasicMaterial(), 5);
clumps.userData.fixedBatch = true;
const positions = [[0,4,-4], [0,4,3], [0,9.5,-4], [7.95,4,-4], [10,4,-4]];
positions.forEach((p,i)=>clumps.setMatrixAt(i,new THREE.Matrix4().makeTranslation(...p)));
courtyard.add(clumps);
const beds = campusBatches(courtyard,[{
  style:'commons',pts:[[-6,0],[6,0],[6,-12],[-6,-12]],gmin:0,top:9
}]);
const eye = new THREE.PerspectiveCamera(82,2,.3,500);
eye.position.set(0,4,12);
eye.lookAt(0,4,0);
renderer.shadowMap.enabled=false;
beds(mobileView(eye,renderer,'low'),eye.position);
assert.equal(clumps.count,4);
const transform = new THREE.Matrix4();
for (let i=0;i<4;i++) {
  clumps.getMatrixAt(i,transform);
  assert.deepEqual(transform.elements.slice(12,15),positions[i+1].map(Math.fround));
}
eye.position.set(0,31,12);
eye.lookAt(0,4,-3);
beds(mobileView(eye,renderer,'low'),eye.position);
assert.equal(clumps.count,5,'View over the wall');
eye.position.set(0,4,12);
eye.lookAt(0,4,0);
beds(mobileView(eye,renderer,'low'),eye.position);
assert.equal(clumps.count,4);
beds(null,eye.position);
assert.equal(clumps.count,5,'Live shadows need all plants');
console.log('Only entirely hidden grass beds are culled. Edges, overhead views and shadows passed.');

// A turn or zoom near the transition must not toggle the carved details
// every frame. The light pass always needs the full original geometry.
{
  const porch = new THREE.Scene();
  const carved = new THREE.CylinderGeometry(.5,.65,12,64);
  const distant = new THREE.CylinderGeometry(.5,.65,12,16);
  const row = new THREE.InstancedMesh(carved,new THREE.MeshStandardMaterial(),2);
  row.userData.fixedBatch = true;
  row.userData.distantColumn = () => distant;
  row.setMatrixAt(0,new THREE.Matrix4().makeTranslation(-2,0,0));
  row.setMatrixAt(1,new THREE.Matrix4().makeTranslation(2,0,0));
  row.position.z = -25;
  porch.add(row);
  const update = campusBatches(porch);
  for(const [d,g,live] of [[45,carved],[120,distant],[95,distant],[60,carved],[95,carved],[120,distant],[120,carved,true]]) {
    camera.position.set(0,0,d-25);
    camera.lookAt(0,0,-25);
    renderer.shadowMap.enabled=!!live;
    update(mobileView(camera,renderer,'low'),camera.position);
    assert.equal(row.count,2);
    assert.equal(row.geometry.uuid,g.uuid);
  }
  console.log('Portico detail remains stable across distance changes and shadow passes.');
}
