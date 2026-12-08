import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { batchStaticScenery, splitStaticInstances } from '../src/static-batches.js';
import { CampusGTAOPass, Post } from '../src/post.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';

function vertices(root) {
  root.updateWorldMatrix(true, true);
  const points = [], v = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      points.push(v.toArray().map(n => n.toFixed(4)).join(','));
    }
  });
  return points.sort();
}

test('batching preserves world-space geometry under nested transforms and material identity', () => {
  const root = new THREE.Group(), group = new THREE.Group();
  root.position.set(13, 2, 20); root.rotation.y = 0.2;
  group.position.set(2, 3, 4); group.rotation.y = -0.3; root.add(group);
  const material = new THREE.MeshStandardMaterial();
  for (let i = 0; i < 10; i++) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material);
    mesh.position.set(i + 10, i * 0.2, 10); mesh.scale.set(1, 2, 0.5);
    mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  }
  const before = vertices(root);
  const stats = batchStaticScenery(root);
  assert.equal(stats.sourceMeshes, 10);
  assert.equal(stats.batches, 1);
  assert.deepEqual(vertices(root), before);
  const batch = root.children.find(o => o.isMesh);
  assert.equal(batch.material, material);
  assert.ok(batch.castShadow && batch.receiveShadow);
});

test('animated subtrees remain animated, transparent and mirrored meshes stay separate', () => {
  const root = new THREE.Group(), animated = new THREE.Group();
  animated.userData.dynamic = true; root.add(animated);
  const material = new THREE.MeshStandardMaterial();
  const part = new THREE.Mesh(new THREE.BoxGeometry(), material); animated.add(part);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ transparent: true }));
  const mirror = new THREE.Mesh(new THREE.BoxGeometry(), material); mirror.scale.x = -1;
  root.add(glass, mirror);
  batchStaticScenery(root);
  assert.equal(glass.parent, root); assert.equal(mirror.parent, root);
  assert.ok(animated.matrixAutoUpdate && part.matrixAutoUpdate);
  animated.position.x = 5; root.updateMatrixWorld(true);
  assert.equal(part.matrixWorld.elements[12], 5);
});

test('instance tiling preserves every transform, color and shared material', () => {
  const root = new THREE.Group();
  const source = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 600);
  const m = new THREE.Matrix4(), color = new THREE.Color();
  source.position.y = 7; source.castShadow = true;
  for (let i = 0; i < 600; i++) {
    source.setMatrixAt(i, m.makeTranslation(i * 2, i % 7, 3));
    source.setColorAt(i, color.setRGB(i / 600, 0.5, 0.8));
  }
  root.add(source);
  const expected = new Map();
  for (let i = 0; i < 600; i++) {
    source.getMatrixAt(i, m); source.getColorAt(i, color);
    expected.set(m.elements.join(','), color.toArray());
  }
  assert.equal(splitStaticInstances(root), 15);
  let count = 0;
  for (const tile of root.children) {
    assert.equal(tile.material, source.material); assert.equal(tile.geometry, source.geometry);
    assert.equal(tile.position.y, 7); assert.ok(tile.castShadow);
    for (let i = 0; i < tile.count; i++) {
      tile.getMatrixAt(i, m); tile.getColorAt(i, color);
      assert.deepEqual(color.toArray(), expected.get(m.elements.join(',')));
      expected.delete(m.elements.join(',')); count++;
    }
  }
  assert.equal(count, 600); assert.equal(expected.size, 0);
});

test('LOD-controlled and animated instance groups are not replaced', () => {
  const root = new THREE.Group(), animated = new THREE.Group(); animated.userData.dynamic = true;
  const lod = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 600);
  lod.userData.keepInstances = true;
  const dynamic = lod.clone(); dynamic.userData.keepInstances = false;
  animated.add(dynamic); root.add(animated, lod);
  assert.equal(splitStaticInstances(root), 0);
  assert.equal(dynamic.parent, animated); assert.equal(lod.parent, root);
});

test('AO preserves original visibility, including children of hidden event groups', () => {
  const scene = new THREE.Scene(), hidden = new THREE.Group(); hidden.visible = false;
  const line = new THREE.Line(), hiddenLine = new THREE.Line(), eventLine = new THREE.Line();
  hiddenLine.visible = false; hidden.add(eventLine); scene.add(line, hiddenLine, hidden);
  const pass = Object.create(CampusGTAOPass.prototype); pass.scene = scene;
  pass.overrideVisibility();
  assert.equal(line.visible, false); assert.equal(eventLine.visible, true);
  pass.restoreVisibility();
  assert.equal(line.visible, true); assert.equal(hiddenLine.visible, false); assert.equal(hidden.visible, false);
});

test('AO suppresses redundant shadows and restores renderer state even on failure', () => {
  const original = GTAOPass.prototype.renderOverride;
  const renderer = { shadowMap: { autoUpdate: true, needsUpdate: true } };
  GTAOPass.prototype.renderOverride = r => {
    assert.equal(r.shadowMap.autoUpdate, false); assert.equal(r.shadowMap.needsUpdate, false);
    throw new Error('test failure');
  };
  try {
    assert.throws(() => CampusGTAOPass.prototype.renderOverride.call({}, renderer), /test failure/);
    assert.deepEqual(renderer.shadowMap, { autoUpdate: true, needsUpdate: true });
  } finally { GTAOPass.prototype.renderOverride = original; }
});

test('post-processing uses the same physical dimensions before and after resize at DPR 2', () => {
  const renderer = {
    getPixelRatio: () => 2,
    getSize: target => target.set(1280, 800),
  };
  const post = new Post(renderer, new THREE.Scene(), new THREE.PerspectiveCamera());
  assert.equal(post.composer.readBuffer.width, 2560);
  assert.equal(post.ao.normalRenderTarget.width, 1280);
  assert.equal(post.bloom.renderTargetBright.width, 1280);
  post.setSize(800, 600);
  assert.equal(post.composer.readBuffer.width, 1600);
  assert.equal(post.ao.normalRenderTarget.width, 800);
  assert.equal(post.bloom.renderTargetBright.width, 800);
  post.setQuality('medium'); assert.equal(post.ao.enabled, false); assert.equal(post.bloom.enabled, true);
  post.setQuality('low'); assert.equal(post.bloom.enabled, false);
  post.composer.dispose(); post.ao.dispose(); post.bloom.dispose();
});
