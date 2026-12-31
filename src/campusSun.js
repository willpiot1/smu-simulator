import * as T from 'three';

// Keep one light-space depth image for the neighbourhood. Moving people,
// flags and vehicles never get baked into the pavement. The normal shadow
// renderer still takes over when the player enables live shadows.
const span = 128, pixels = 1280, texel = span / pixels;
export const campusSunUniforms = {
  uCampusSun: { value: null },
  uSunProjection: { value: new T.Matrix4() },
  uSunWeight: { value: 0 },
};
const uniforms = campusSunUniforms;

export function receiveCampusSun(sh) {
  Object.assign(sh.uniforms, uniforms);
  sh.fragmentShader = `
    uniform highp sampler2DShadow uCampusSun;
    uniform mat4 uSunProjection;
    uniform float uSunWeight;
  ` + sh.fragmentShader;
  const at = '#include <lights_fragment_end>';
  sh.fragmentShader = sh.fragmentShader.replace(at, at + `
    if (uSunWeight > .001) {
      vec3 sunPoint = cameraPosition - (vec4(vViewPosition - normal * .072, 0.) * viewMatrix).xyz;
      vec3 sunClip = (uSunProjection * vec4(sunPoint, 1.)).xyz;
      float fade = 1. - smoothstep(.76, .98, max(abs(sunClip.x), abs(sunClip.y)));
      vec3 uvz = sunClip * .5 + .5;
      uvz.z -= .000058;
      float shade = (1. - texture(uCampusSun, uvz)) * fade * uSunWeight;
      reflectedLight.directDiffuse *= 1. - .95 * shade;
      reflectedLight.directSpecular *= 1. - .96 * shade;
      reflectedLight.indirectDiffuse *= mix(vec3(1.), vec3(.75, .81, .90), shade);
    }`);
}

// Use the surveyed perimeter and eave height for the general building stock.
// This also avoids sharing the main camera's dynamically culled indices.
function blocks(world) {
  const xyz = [];
  for (const { pts, top, gmin, style } of world.bInfo) {
    // Cox's arcades and Dedman's open vestibule have real walls and
    // apertures in the caster scene. Their map polygons would seal them.
    if (style === 'rec' || style === 'cox') continue;
    for (let i=0, j=pts.length-1; i<pts.length; j=i++) {
      const [x,z] = pts[j], [a,b] = pts[i];
      xyz.push(x,gmin,z, x,top,z, a,top,b, x,gmin,z, a,top,b, a,gmin,b);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.attributes.position.onUpload(function () { this.array = null; });
  return g;
}

export function campusSun(world, landmarks) {
  const scene = new T.Scene(), sun = new T.OrthographicCamera(-span/2, span/2, span/2, -span/2, 1, 1001);
  const depth = new T.DepthTexture(pixels,pixels,T.UnsignedIntType);
  depth.compareFunction = T.LessEqualCompare;
  depth.magFilter = depth.minFilter = T.LinearFilter;
  const target = new T.WebGLRenderTarget(pixels, pixels, { depthTexture:depth, format:T.RedFormat });
  uniforms.uCampusSun.value = depth;
  const solid = new T.MeshBasicMaterial({ side:T.DoubleSide, colorWrite:false });
  scene.add(new T.Mesh(blocks(world),solid));
  for (const root of [world.root, landmarks.group]) {
    root.updateMatrixWorld(true);
    root.traverseVisible(o => {
      // Portico columns share one carved mesh. Keep all their transforms
      // in the depth pass even when the camera sees just one column.
      if (o.userData.colonnade) {
        const row = new T.InstancedMesh(o.geometry,solid,o.count);
        row.instanceMatrix.array.set(o.instanceMatrix.array);
        row.matrixAutoUpdate = false;
        row.matrix.copy(o.matrixWorld);
        scene.add(row);
        return;
      }
      if (!o.isMesh || !o.castShadow || o.isInstancedMesh || o.isSkinnedMesh ||
          o.geometry.isInstancedBufferGeometry || o.userData.buildingTile ||
          o.material.transparent || o.material.isShaderMaterial || o.material.alphaTest ||
          o.geometry.userData.live || o.userData.skipMirror) return;
      const caster = new T.Mesh(o.geometry, solid);
      caster.matrixAutoUpdate = false;
      caster.matrix.copy(o.matrixWorld);
      scene.add(caster);
    });
  }
  // These batches are distance-filtered in the main scene. Keep a compact
  // silhouette here so a bench behind the camera can still shade the path.
  for (const { geometry, items } of landmarks.sunFurniture) {
    const batch = new T.InstancedMesh(geometry,solid,items.length);
    items.forEach((item,i) => batch.setMatrixAt(i,item.m));
    batch.instanceMatrix.needsUpdate = true;
    batch.frustumCulled = false;
    scene.add(batch);
  }
  const forest = landmarks.forest;
  const leaves = new T.Mesh(forest.far.geometry, forest.far.customDepthMaterial);
  leaves.frustumCulled = false;
  scene.add(leaves);
  const center = new T.Vector3(Infinity, 0, 0), axis = new T.Vector3(), dir = new T.Vector3();
  const right = new T.Vector3(), up = new T.Vector3(), focus = new T.Vector3();
  let atlas, initialized = false;
  // The plaza is streamed after launch. Reuse its existing buffers in the
  // local sun pass so awnings can shade the pavement on phones, too.
  const addBlock = mesh => {
    const caster=new T.Mesh(mesh.geometry,solid);
    scene.add(caster);
    if(mesh.geometry.boundingSphere.distanceToPoint(center)<span*.55)center.x=Infinity;
    return () => scene.remove(caster);
  };
  if (world.shops) world.shops.onBlock = addBlock;
  if (world.homes) world.homes.onBlock = addBlock;
  return (renderer, sky, camera) => {
    const weight = !renderer.shadowMap.enabled && world.root.visible
      ? T.MathUtils.smoothstep(sky.elevation, 1, 9) * (1 - sky.cloudyAmt * .66) : 0;
    uniforms.uSunWeight.value = weight;
    // Even the night shader must have a complete comparison texture bound.
    if (!initialized) { renderer.initRenderTarget(target); initialized = true; }
    if (!weight) return;
    dir.subVectors(sky.sun.position, sky.sun.target.position).normalize();
    camera.getWorldDirection(focus).multiplyScalar(12).add(camera.position);
    if (center.distanceToSquared(focus) < 24 * 24 && axis.dot(dir) > .999995 && atlas === forest.atlas) return;
    axis.copy(dir);
    center.copy(focus);
    right.set(dir.z,0,-dir.x).normalize();
    up.crossVectors(dir,right);
    for (const v of [right,up]) {
      const projection = v.dot(center);
      center.addScaledVector(v, Math.round(projection/texel)*texel-projection);
    }
    sun.position.copy(center).addScaledVector(dir,501);
    sun.lookAt(center);
    sun.updateMatrixWorld();
    uniforms.uSunProjection.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse);
    atlas = forest.atlas;
    leaves.visible = !!atlas;
    const previous = renderer.getRenderTarget();
    forest.uni.uMirrorTrees.value = true;
    try {
      renderer.setRenderTarget(target);
      renderer.render(scene,sun);
    } finally {
      renderer.setRenderTarget(previous);
      forest.uni.uMirrorTrees.value = false;
    }
  };
}
