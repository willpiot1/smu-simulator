import * as THREE from 'three';

// One mirrored view per frame, shared by all pools at the same elevation.
// The world contains many separate ponds. Use their individual bounds rather
// than the combined mesh's enormous bounding sphere when choosing a plane.
export const reflection = {
  uMirror: { value: null },
  uMirrorVP: { value: new THREE.Matrix4() },
  uMirrorLevel: { value: 0 },
  uMirrorStrength: { value: 0 },
};

export class WaterView {
  constructor(scene, mobileReflections = false) {
    this.mobileReflections = mobileReflections;
    this.surfaces = [];
    this.hidden = [];
    this.capturePosition = new THREE.Vector3();
    this.capturePoint = new THREE.Vector3();
    this.captureRotation = new THREE.Quaternion();
    this.projection = new THREE.Matrix4();
    this.captureTime = -Infinity;
    this.eye = new THREE.PerspectiveCamera();
    this.eye.userData.reflection = true;
    this.vp = new THREE.Matrix4();
    this.frustum = new THREE.Frustum();
    scene.updateMatrixWorld(true);
    scene.traverse(o => {
      if (!o.isMesh) return;
      if (o.userData.skipMirror) this.hidden.push(o);
      if (!o.material.userData?.water) return;
      this.hidden.push(o);
      const parts = o.userData.pools || [new THREE.Box3().setFromObject(o)];
      for (const box of parts) this.surfaces.push({box, level:box.max.y});
    });
  }

  render(renderer,scene,camera,quality) {
    reflection.uMirrorStrength.value = 0;
    const compact = quality === 'low';
    if (compact && !this.mobileReflections) return;
    camera.updateMatrixWorld();
    this.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.vp);
    let closest = compact ? 24 : 54, level;
    for (const pool of this.surfaces) {
      if (camera.position.y < pool.level+.06 || !this.frustum.intersectsBox(pool.box)) continue;
      const d = pool.box.distanceToPoint(camera.position);
      if (d < closest) { closest = d; level = pool.level; }
    }
    if (level === undefined) return;
    // On phones use a slightly wider reflected field of view, then
    // project the moving ripple normals into the *captured* coordinates.
    // Small head movements need no new scene pass. Refresh a stationary
    // view periodically for people, the breeze and changes of sunlight.
    const strength = 1-THREE.MathUtils.smoothstep(closest,compact ? 13 : 30,compact ? 24 : 54);
    const now = performance.now();
    if (compact && this.compact && level === reflection.uMirrorLevel.value &&
        now-this.captureTime < 185 &&
        Math.abs(this.projection.elements[0]-camera.projectionMatrix.elements[0])<.015 &&
        Math.abs(this.projection.elements[5]-camera.projectionMatrix.elements[5])<.015 &&
        this.capturePosition.distanceToSquared(camera.position) < .22*.22 &&
        Math.abs(this.captureRotation.dot(camera.quaternion)) > .9982) {
      reflection.uMirrorStrength.value = strength;
      return;
    }
    const width = compact ? Math.round(320*Math.min(1,camera.aspect)) : quality === 'high' ? 768 : 384;
    const height = Math.max(160, Math.min(896,Math.round(width/camera.aspect)));
    if (!this.rt) this.rt = new THREE.WebGLRenderTarget(width,height, {
      type:THREE.HalfFloatType, minFilter:THREE.LinearFilter, depthBuffer:true
    });
    this.rt.setSize(width,height);
    const eye = this.eye, dir = camera.getWorldDirection(new THREE.Vector3());
    eye.position.copy(camera.position);
    eye.position.y = 2*level-eye.position.y;
    dir.y *= -1;
    eye.up.set(0,1,0).applyQuaternion(camera.quaternion);
    eye.up.y *= -1;
    eye.lookAt(dir.add(eye.position));
    eye.near = camera.near; eye.far = camera.far; eye.fov = camera.fov;
    eye.aspect = camera.aspect;
    eye.updateMatrixWorld();
    eye.projectionMatrix.copy(camera.projectionMatrix);
    if (compact) {
      eye.projectionMatrix.elements[0] *= .86;
      eye.projectionMatrix.elements[5] *= .86;
    }
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();

    // Oblique near plane in reflected eye space. This cuts away all terrain
    // below the waterline, including the ground directly in front of the lens.
    const plane = new THREE.Plane(new THREE.Vector3(0,1,0),-level-.003).applyMatrix4(eye.matrixWorldInverse);
    const c = new THREE.Vector4(...plane.normal.toArray(),plane.constant);
    const q = new THREE.Vector4(Math.sign(c.x),Math.sign(c.y),1,1).applyMatrix4(eye.projectionMatrixInverse);
    if (c.dot(q) < .0001) return;
    reflection.uMirrorVP.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
    c.multiplyScalar(2/c.dot(q));
    const m = eye.projectionMatrix.elements;
    m[2]=c.x; m[6]=c.y; m[10]=c.z+1; m[14]=c.w;
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();

    const target = renderer.getRenderTarget(), shadows = renderer.shadowMap;
    const auto = shadows.autoUpdate, update = shadows.needsUpdate;
    const visible = this.hidden.filter(o => o.visible);
    try {
      for (const obj of visible) obj.visible = false;
      if (compact) {
        // The canopy atlas represents even the nearest foliage in this
        // pass. Omit road paint and ground below the pool's raised lip.
        scene.traverseVisible(obj => {
          if (!obj.isMesh) return;
          if (obj.userData.roadBatch || obj.userData.gridCells || (obj.isInstancedMesh && !obj.userData.colonnade) ||
              (obj.isSkinnedMesh && this.capturePoint.setFromMatrixPosition(obj.matrixWorld).distanceToSquared(eye.position) > 32*32)) {
            visible.push(obj);
            obj.visible = false;
          }
        });
      }
      // Reuse the main camera's last shadow map. Never reproject the shadow
      // volume around the reflected camera or run a second shadow pass.
      shadows.autoUpdate = shadows.needsUpdate = false;
      renderer.setRenderTarget(this.rt);
      renderer.render(scene,eye);
    } finally {
      renderer.setRenderTarget(target);
      shadows.autoUpdate = auto; shadows.needsUpdate = update;
      for (const obj of visible) obj.visible = true;
    }
    reflection.uMirror.value = this.rt.texture;
    reflection.uMirrorLevel.value = level;
    reflection.uMirrorStrength.value = strength;
    this.compact = compact;
    this.projection.copy(camera.projectionMatrix);
    this.capturePosition.copy(camera.position);
    this.captureRotation.copy(camera.quaternion);
    this.captureTime = now;
  }
}
