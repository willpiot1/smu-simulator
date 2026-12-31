import * as THREE from 'three';

// Cull the single-pass main view when live shadow passes are disabled.
// Keep the original batches for multi-view rendering and gameplay queries.
const view = new THREE.Frustum(), vp = new THREE.Matrix4();
export function mobileView(camera, renderer, quality) {
  if (quality !== 'low' || renderer.shadowMap.enabled) return null;
  camera.updateMatrixWorld();
  return view.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
}

// A single campus-wide mesh has a bounding sphere large enough to be visible
// everywhere. Test short runs of consecutive triangles, retaining draw order,
// full vertex data and the separate collision surface. No new draw calls.
export function staticBatch(mesh, walls, boundsTransform = mesh.matrixWorld) {
  if (mesh.userData.staticTile) {
    // The sun already holds the complete geometry. Keep its index intact
    // while sharing vertex buffers with the camera's compact draw list.
    const original = mesh.geometry;
    const copy = new THREE.BufferGeometry();
    copy.attributes = { ...original.attributes };
    copy.index = original.index;
    copy.boundingBox = original.boundingBox;
    copy.boundingSphere = original.boundingSphere;
    mesh.geometry = copy;
  }
  const g = mesh.geometry, src = g.index.array, pos = g.attributes.position.array;
  const output = new THREE.BufferAttribute(new src.constructor(0), 1).setUsage(THREE.DynamicDrawUsage);
  const capacity = src.length;
  const spans = [], v = new THREE.Vector3();
  const grid = mesh.userData.gridCells;
  // A row of a terrain tile can cross the entire screen. Subdivide its
  // index list into rectangular patches, preserving the original diagonals.
  if (grid) {
    const step = grid === 150 ? 10 : 8;
    for (let y = 0; y < grid; y += step) for (let x = 0; x < grid; x += step) {
      const box = new THREE.Box3(), indices = new src.constructor(step * step * 6);
      for (let row = 0; row <= step; row++) {
        const first = (y + row) * grid + x;
        if (row < step) indices.set(src.subarray(first * 6, (first + step) * 6), row * step * 6);
        for (let col = 0; col <= step; col++) box.expandByPoint(v.fromArray(pos, (first + y + row + col) * 3));
      }
      spans.push({ box: box.applyMatrix4(boundsTransform).expandByScalar(.1), indices, visible: false });
    }
  } else {
    const stride = (mesh.userData.buildingTile ? 72 : 48) * 3;
    for (let i = 0; i < src.length; i += stride) {
      const box = new THREE.Box3(), end = Math.min(src.length, i + stride);
      for (let j = i; j < end; j++) box.expandByPoint(v.fromArray(pos, src[j] * 3));
      spans.push({ box: box.applyMatrix4(boundsTransform).expandByScalar(.1), indices: src.subarray(i, end), visible: false });
    }
  }
  // Reject a whole tile before testing any individual patches. Terrain
  // and roads aren't used by the compact mirror, so we can also remove
  // patches that sit completely behind an opaque wall in the main view.
  const canHide = !!(grid || mesh.userData.roadBatch);
  const tile = new THREE.Box3();
  for (const span of spans) tile.union(span.box);
  g.setIndex(output);
  g.setDrawRange(0, 0);
  return (frustum,eye) => {
    // Keep the coarse horizon and aerial views intact. Street paint and
    // vertical curb faces disappear below a pixel long before the pavement.
    const range = eye && eye.y < 45 && mesh.userData.roadBatch && g.attributes.color ? 340 : Infinity;
    if (frustum && (!frustum.intersectsBox(tile) || (range < Infinity && tile.distanceToPoint(eye)>range))) {
      mesh.visible = false;
      g.setDrawRange(0,0);
      return;
    }
    let count = 0, dirtyFrom = -1;
    for (const span of spans) {
      const show = !frustum || (frustum.intersectsBox(span.box) &&
        !(canHide && (walls.hiddenPatch(span.box) || (range < Infinity && span.box.distanceToPoint(eye)>range))));
      if (span.visible !== show) {
        if (dirtyFrom < 0) dirtyFrom = count;
        span.visible = show;
      }
      if (show) {
        if (!output.count) {
          output.array = new output.array.constructor(capacity);
          output.count = capacity;
        }
        if (dirtyFrom >= 0) output.array.set(span.indices, count);
        count += span.indices.length;
      }
    }
    mesh.visible = count > 0;
    g.setDrawRange(0, count);
    // A camera turn often changes only the tail of the compact index.
    // Retain pending ranges when a frame was skipped (e.g. open map).
    if (dirtyFrom >= 0 && dirtyFrom < count) {
      const pending = output.updateRanges[0];
      if (pending) dirtyFrom = Math.min(dirtyFrom, pending.start);
      output.clearUpdateRanges();
      output.addUpdateRange(dirtyFrom, count-dirtyFrom);
      output.needsUpdate = true;
    }
  };
}

function upload(attribute, count) {
  attribute.clearUpdateRanges();
  if (!count) return;
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}

// Objects with fixed transforms (lamps, banners, window trim). Preserve their
// original colour alongside the matrix as instances slide into visible slots.
export function fixedBatch(mesh, hidden) {
  const g = mesh.geometry;
  if (!g.boundingSphere) g.computeBoundingSphere();
  if (!mesh.boundingSphere) mesh.computeBoundingSphere();
  const matrix = new THREE.Matrix4(), tint = new THREE.Color(), items = [];
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    if (mesh.instanceColor) mesh.getColorAt(i, tint);
    const bounds = g.boundingSphere.clone().applyMatrix4(matrix).applyMatrix4(mesh.matrixWorld);
    bounds.radius += .5;
    items.push({ m: matrix.clone(), c: mesh.instanceColor && tint.clone(), bounds });
  }
  const distant = mesh.userData.distantColumn?.();
  const bounds = distant && mesh.boundingSphere.clone().applyMatrix4(mesh.matrixWorld);
  const switchAt = mesh.userData.columnRange ?? 91;
  return (frustum,eye) => {
    if (distant) {
      // Small hysteresis keeps faces stable as the player stops or turns
      // on a boundary. Full geometry is always used for live shadows.
      const far = frustum && eye && bounds.distanceToPoint(eye) > (mesh.geometry===g ? switchAt : switchAt - 8);
      mesh.geometry = far ? distant : g;
    }
    fillInstances(mesh, items, frustum, hidden);
  };
}

// LOD selection and frustum tests have different lifetimes. Turning in place
// needs a new visibility test but shouldn't rebuild the distance buckets.
const sphere = new THREE.Sphere();
const slots = new WeakMap();
export function fillInstances(mesh, items, frustum, hidden) {
  const g = mesh.geometry;
  if (!g.boundingSphere) g.computeBoundingSphere();
  if (!slots.has(mesh)) slots.set(mesh, []);
  const previous = slots.get(mesh);
  let n = 0, dirty = false;
  for (const item of items) {
    if (frustum) {
      const bounds = item.bounds || sphere.copy(g.boundingSphere).applyMatrix4(item.m);
      if (!item.bounds) bounds.radius += .5;
      if (!frustum.intersectsSphere(bounds) || hidden?.(bounds)) continue;
    }
    if (previous[n] !== item) {
      mesh.setMatrixAt(n, item.m);
      if (item.c) mesh.setColorAt(n, item.c);
      previous[n] = item;
      dirty = true;
    }
    n++;
  }
  previous.length = mesh.count = n;
  if (dirty) {
    upload(mesh.instanceMatrix, n);
    if (mesh.instanceColor) upload(mesh.instanceColor, n);
  }
}

// A single view of the residential quad can include over half a million
// triangles of ornamental grasses behind other buildings. Only reject a
// clump if its full bounding sphere fits behind one opaque stretch of wall.
// In wall-local coordinates u is along the edge, d is its outward normal.
function wallOcclusion(buildings) {
  const walls = [], active = [];
  for (const b of buildings) {
    if (b.style !== 'campus' && b.style !== 'commons' && !b.retail) continue;
    const lo = b.gmin+.25, hi = b.top-1;
    if (!(hi > lo+4)) continue;
    for (let i=0; i<b.pts.length; ++i) {
      const [x,z] = b.pts[i], [a,c] = b.pts[(i+1)%b.pts.length];
      const length = Math.hypot(a-x,c-z);
      if (length < 12) continue;
      const tx = (a-x)/length, tz = (c-z)/length;
      const bounds = new THREE.Box3().setFromPoints([
        new THREE.Vector3(x,lo,z), new THREE.Vector3(a,hi,c)
      ]);
      walls.push({x,z,tx,tz,length,lo,hi,bounds});
    }
  }
  function prepare(frustum, eye) {
    active.length=0;
    if (!frustum || !eye) return;
    for (const w of walls) {
      const x=eye.x-w.x, z=eye.z-w.z;
      const d=z*w.tx-x*w.tz;
      if (d<2 || d>420 || !frustum.intersectsBox(w.bounds)) continue;
      w.d=d;
      w.u=x*w.tx+z*w.tz;
      w.y=eye.y;
      // Lengths of the four side plane normals scale the safety radius.
      w.left=Math.hypot(d,w.u);
      w.right=Math.hypot(d,w.length-w.u);
      w.lower=Math.hypot(d,w.y-w.lo);
      w.upper=Math.hypot(d,w.hi-w.y);
      // Broadest apparent walls first for high-volume terrain queries.
      const du = Math.max(0, -w.u, w.u-w.length);
      w.coverage = w.length*(w.hi-w.lo)/(d*d+du*du);
      active.push(w);
    }
    active.sort((a,b)=>b.coverage-a.coverage);
  }
  function hidden({center:p,radius:r}, limit=active.length) {
    const n=Math.min(active.length,limit);
    for(let i=0;i<n;i++) {
      const w=active[i];
      const x=p.x-w.x, z=p.z-w.z, d=z*w.tx-x*w.tz;
      if (d>=-r) continue;
      const u=x*w.tx+z*w.tz;
      if (w.d*u-d*w.u <= r*w.left ||
          w.d*(w.length-u)-d*(w.length-w.u) <= r*w.right ||
          w.d*(p.y-w.lo)-d*(w.y-w.lo) <= r*w.lower ||
          w.d*(w.hi-p.y)-d*(w.hi-w.y) <= r*w.upper) continue;
      return true;
    }
    return false;
  }
  // A sphere wrapped around a flat road or terrain patch extends far above
  // the roofline. Test the four vertical edges of its box against the same
  // wall instead. The occluded region is convex, so all eight corners suffice.
  function hiddenPatch({min,max}) {
    const n = Math.min(active.length,12);
    wall: for (let i=0; i<n; i++) {
      const w = active[i];
      for (let corner=0; corner<4; corner++) {
        const x = (corner & 1 ? max.x : min.x) - w.x;
        const z = (corner & 2 ? max.z : min.z) - w.z;
        const d = z*w.tx-x*w.tz, u = x*w.tx+z*w.tz;
        if (d >= 0 || w.d*u <= d*w.u || w.d*(w.length-u) <= d*(w.length-w.u) ||
            w.d*(min.y-w.lo) <= d*(w.y-w.lo) || w.d*(w.hi-max.y) <= d*(w.hi-w.y)) continue wall;
      }
      return true;
    }
    return false;
  }
  return {prepare,hidden,hiddenPatch};
}

export function campusBatches(scene, buildings = []) {
  const walls = wallOcclusion(buildings);
  const update = [];
  scene.updateMatrixWorld();
  scene.traverse(o => {
    if (o.geometry?.index && (o.userData.roadBatch || o.userData.gridCells ||
        ((o.userData.buildingTile || o.userData.staticTile) && o.geometry.index.count > 6000))) update.push(staticBatch(o, walls));
    if (o.userData.fixedBatch) update.push(fixedBatch(o, walls.hidden));
  });
  const lastVP = new THREE.Matrix4();
  let clipped;
  return (frustum, eye) => {
    if (clipped === !!frustum && (!frustum || lastVP.equals(vp))) return;
    lastVP.copy(vp);
    clipped = !!frustum;
    walls.prepare(frustum,eye);
    for (const draw of update) draw(frustum,eye);
  };
}
