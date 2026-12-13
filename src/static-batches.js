import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Split campus-wide instance buffers so off-screen hedges, lamps and grass
 * aren't all submitted whenever any part of campus is visible. */
export function splitStaticInstances(root, tileSize = 80) {
  const sources = [], matrix = new THREE.Matrix4();
  const collect = o => {
    if (o.userData.dynamic) return;
    if (o.isInstancedMesh && o.count >= 500 && !o.userData.keepInstances && !o.morphTexture && !o.material.transparent) sources.push(o);
    for (const child of o.children) collect(child);
  };
  collect(root);
  let batches = 0;
  for (const source of sources) {
    const cells = new Map();
    for (let i = 0; i < source.count; i++) {
      source.getMatrixAt(i, matrix);
      const key = `${Math.floor(matrix.elements[12] / tileSize)},${Math.floor(matrix.elements[14] / tileSize)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(i);
    }
    if (cells.size < 2) continue;
    source.updateMatrix();
    const color = new THREE.Color();
    for (const indices of cells.values()) {
      const tile = new THREE.InstancedMesh(source.geometry, source.material, indices.length);
      tile.name = 'Static instance tile';
      tile.position.copy(source.position); tile.quaternion.copy(source.quaternion); tile.scale.copy(source.scale);
      tile.castShadow = source.castShadow; tile.receiveShadow = source.receiveShadow;
      tile.visible = source.visible; tile.layers.mask = source.layers.mask; tile.renderOrder = source.renderOrder;
      indices.forEach((index, i) => {
        source.getMatrixAt(index, matrix); tile.setMatrixAt(i, matrix);
        if (source.instanceColor) { source.getColorAt(index, color); tile.setColorAt(i, color); }
      });
      tile.computeBoundingSphere();
      source.parent.add(tile);
      batches++;
    }
    source.removeFromParent();
    source.dispose(); // shared geometry/material remain owned by the tiles
  }
  return batches;
}

/** Batch an explicitly static scenery root. Mark animated nodes with
 * userData.dynamic before calling; their entire subtree stays untouched.
 * Small spatial batches preserve camera and shadow frustum culling.
 */
export function batchStaticScenery(root, tileSize = 80) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const groups = new Map(), transform = new THREE.Matrix4(), center = new THREE.Vector3();
  const visit = (node) => {
    if (node.userData.dynamic || !node.visible) return;
    if (node.isMesh && !node.isInstancedMesh && !node.isSkinnedMesh && !node.children.length &&
        !Array.isArray(node.material) && !node.material.transparent && !node.morphTargetInfluences &&
        node.geometry.drawRange.start === 0 && node.geometry.drawRange.count === Infinity &&
        node.onBeforeRender === THREE.Object3D.prototype.onBeforeRender &&
        node.onAfterRender === THREE.Object3D.prototype.onAfterRender &&
        !node.customDepthMaterial && !node.customDistanceMaterial) {
      transform.multiplyMatrices(inverse, node.matrixWorld);
      // Mirrored meshes need reversed triangle winding when baked; leave them intact.
      if (transform.determinant() > 0) {
        const geometry = node.geometry;
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        geometry.boundingBox.getCenter(center).applyMatrix4(transform);
        const schema = Object.entries(geometry.attributes).sort(([a], [b]) => a.localeCompare(b))
          .map(([name, a]) => `${name}:${a.itemSize}:${a.normalized}:${a.array.constructor.name}`).join(',');
        const key = [Math.floor(center.x / tileSize), Math.floor(center.z / tileSize), node.material.id,
          node.castShadow, node.receiveShadow, node.renderOrder, node.layers.mask, !!geometry.index, schema].join('|');
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push({ node, transform: transform.clone() });
      }
    }
    for (const child of node.children) visit(child);
  };
  visit(root);
  const stats = { sourceMeshes: 0, batches: 0 };
  for (const entries of groups.values()) {
    if (entries.length < 2) continue;
    const geometries = entries.map(({node, transform}) => node.geometry.clone().applyMatrix4(transform));
    const geometry = mergeGeometries(geometries, false);
    for (const g of geometries) g.dispose();
    if (!geometry) continue;
    const source = entries[0].node;
    const batch = new THREE.Mesh(geometry, source.material);
    batch.name = 'Static scenery batch';
    batch.castShadow = source.castShadow; batch.receiveShadow = source.receiveShadow;
    batch.renderOrder = source.renderOrder; batch.layers.mask = source.layers.mask;
    geometry.computeBoundingSphere();
    root.add(batch);
    for (const {node} of entries) node.removeFromParent();
    stats.sourceMeshes += entries.length; stats.batches++;
  }
  // Static transforms are computed once, including instanced tree tiles. Visibility
  // and materials (seasons/night lights) remain independently editable.
  root.updateWorldMatrix(true, true);
  const freeze = node => {
    if (node.userData.dynamic) return;
    node.matrixAutoUpdate = false;
    node.matrixWorldAutoUpdate = false;
    for (const child of node.children) freeze(child);
  };
  freeze(root);
  return stats;
}
