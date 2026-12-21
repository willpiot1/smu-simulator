import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Join still meshes that share a material into one draw per map cell. Anything `move` animates is found by watching it, and left alone. */
export function mergeStill(root, move, cell = 130) {
  root.updateMatrixWorld(true);
  const list = []; root.traverse((o) => { if (o.isMesh) list.push(o); });
  const seen = new Map(list.map((o) => [o, [o.matrixWorld.clone(), o.visible]]));
  const busy = new Set();
  for (const t of [0.4, 1.7, 3.9]) { move(t); root.updateMatrixWorld(true); for (const o of list) { const [m, v] = seen.get(o); if (!m.equals(o.matrixWorld) || v !== o.visible) busy.add(o); } }
  const shown = (o) => { for (let p = o; p && p !== root.parent; p = p.parent) if (!p.visible) return false; return true; };
  const groups = new Map(), c = new THREE.Vector3(), inv = root.matrixWorld.clone().invert();
  for (const o of list) {
    const g = o.geometry, m = o.material;
    if (busy.has(o) || o.isInstancedMesh || o.isSkinnedMesh || o.children.length || Array.isArray(m) || !m.isMeshStandardMaterial || m.transparent || g.isInstancedBufferGeometry || o.customDepthMaterial || o.renderOrder || o.name || o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender || !shown(o) || Object.keys(g.morphAttributes).length || g.drawRange.count !== Infinity || o.matrixWorld.determinant() < 0) continue;
    const n = g.attributes.position.count; if (n > 20000) continue;
    if (/modelMatrix/.test(m.onBeforeCompile.toString()) === false && /position/.test(m.onBeforeCompile.toString())) continue; // patterns laid out in the piece's own space
    if (!g.boundingSphere) g.computeBoundingSphere(); c.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld);
    const k = [m.uuid, o.castShadow, o.receiveShadow, Math.floor(c.x / cell), Math.floor(c.z / cell), Object.keys(g.attributes).sort().map((a) => a + g.attributes[a].itemSize + g.attributes[a].array.constructor.name + g.attributes[a].normalized).join()].join('|');
    (groups.get(k) || groups.set(k, []).get(k)).push(o);
  }
  let saved = 0;
  for (const set of groups.values()) {
    if (set.length < 2) continue;
    const geos = set.map((o) => { const g = o.geometry.clone(); if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i)); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); return g; });
    const G = mergeGeometries(geos); geos.forEach((g) => g.dispose()); if (!G) continue;
    const M = new THREE.Mesh(G, set[0].material); M.castShadow = set[0].castShadow; M.receiveShadow = set[0].receiveShadow; root.add(M);
    for (const o of set) { o.parent.remove(o); saved++; } saved--;
  }
  return saved;
}
