import * as THREE from 'three';
import { COMPACT, release } from './lite.js';
import { campusSunUniforms } from './campusSun.js';

// A static sky-visibility map complements the much smaller moving sun shadow
// frustum. Stamp soft occlusion in world metres so individual tile seams vanish.
const bounds = new THREE.Vector4(-820, -900, 1 / 1920, 1 / 2304);
const shade = { value: null };
export function bakeGroundShade(world, landmarks) {
  const scale = COMPACT ? 0.5 : 1;
  const canvas = document.createElement('canvas');
  canvas.width = 1920 * scale;
  canvas.height = 2304 * scale;
  const g = canvas.getContext('2d');
  g.fillStyle = 'white';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.setTransform(scale, 0, 0, scale, -bounds.x * scale, -bounds.y * scale);
  g.lineJoin = 'round';
  g.strokeStyle = '#000';
  for (const { pts } of world.bInfo) {
    g.beginPath();
    for (const [x, z] of pts) g.lineTo(x, z);
    g.closePath();
    for (const [width, alpha] of [[18, .04], [11, .055], [6, .08], [3, .14], [1.4, .24]]) {
      g.globalAlpha = alpha;
      g.lineWidth = width;
      g.stroke();
    }
  }
  g.globalAlpha = 1;
  const stamp = document.createElement('canvas');
  stamp.width = stamp.height = 80;
  const ctx = stamp.getContext('2d'), grad = ctx.createRadialGradient(40,40,0,40,40,40);
  grad.addColorStop(0, '#000b');
  grad.addColorStop(.22, '#0006');
  grad.addColorStop(.65, '#0003');
  grad.addColorStop(1, '#0000');
  ctx.fillStyle = grad;
  ctx.fillRect(0,0,80,80);
  for (const {x,z,r} of landmarks.treeList) {
    const a = r * 1.35;
    g.drawImage(stamp, x-a, z-a, a*2, a*2);
  }
  for (const [x,z] of [...landmarks.benchSpots, ...landmarks.lampSpots]) g.drawImage(stamp,x-1.5,z-1.5,3,3);
  const pixels = g.getImageData(0,0,canvas.width,canvas.height).data;
  const mask = new Uint8Array(pixels.length/4);
  for (let i=0; i<mask.length; i++) mask[i]=pixels[i*4];
  const texture = new THREE.DataTexture(mask,canvas.width,canvas.height,THREE.RedFormat);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  canvas.width = stamp.width = 0;
  texture.flipY = false;
  shade.value = release(texture);
}

export function groundShade(shader, coord) {
  shader.uniforms.uShade = shade;
  shader.uniforms.uBounds = { value: bounds };
  shader.fragmentShader = 'uniform sampler2D uShade; uniform vec4 uBounds;\n' + shader.fragmentShader;
  shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `
    float openSky = texture2D(uShade, (${coord} - uBounds.xy) * uBounds.zw).r;
    reflectedLight.indirectDiffuse *= openSky;
    reflectedLight.directDiffuse *= mix(.65, 1., openSky);
    #include <aomap_fragment>`);
}

// One draw for the soft shadow under nearby people, plus a lightweight
// directional cast shadow when live shadow maps are disabled.
export function footShadows(scene, world, player, npcs) {
  const geo = new THREE.PlaneGeometry(1.15, .98).rotateX(-Math.PI/2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    vertexShader: `varying vec2 v;
      void main() { v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec2 v;
      void main(){ float d=dot(v,v); gl_FragColor=vec4(.018,.014,.022,.74*exp(-4.1*d)*(1.-smoothstep(.6,1.,d))); }`
  });
  mat.userData.noAO = true;
  const mesh = new THREE.InstancedMesh(geo, mat, 168);
  mesh.frustumCulled = false;
  scene.add(mesh);

  const castGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI/2).translate(0, 0, .5);
  const castMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3,
    vertexShader: `out vec2 v; out vec3 vWorld;
      void main() {
        v = vec2(uv.x * 2. - 1., 1. - uv.y);
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `uniform highp sampler2DShadow uCampusSun;
      uniform mat4 uSunProjection;
      uniform float uSunWeight;
      in vec2 v;
      in vec3 vWorld;
      out vec4 fragColor;
      float capsule(vec2 p, vec2 a, vec2 b, float r) {
        vec2 pa = p - a, ba = b - a;
        float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.);
        return length(pa - ba * h) - r;
      }
      void main() {
        if (uSunWeight < .01) discard;
        vec2 p = vec2(v.x * .52, v.y);
        float d = min(
          capsule(p, vec2(-.095, .02), vec2(-.072, .48), .062),
          capsule(p, vec2( .095, .02), vec2( .072, .48), .062)
        );
        d = min(d, capsule(p, vec2(0., .47), vec2(0., .77), .148));
        d = min(d, capsule(p, vec2(-.155, .75), vec2(.155, .75), .064));
        d = min(d, min(
          capsule(p, vec2(-.185, .73), vec2(-.195, .48), .042),
          capsule(p, vec2( .185, .73), vec2( .195, .48), .042)
        ));
        d = min(d, capsule(p, vec2(0., .79), vec2(0., .84), .046));
        d = min(d, length((p - vec2(0., .91)) * vec2(1.15, .92)) - .078);
        float blur = mix(.024, .088, v.y);
        float alpha = 1. - smoothstep(-blur * .35, blur, d);
        alpha *= smoothstep(0., .022, v.y) * (1. - smoothstep(.96, 1.0, v.y));
        if (alpha < .01) discard;
        vec3 sunClip = (uSunProjection * vec4(vWorld + vec3(0., .08, 0.), 1.)).xyz;
        float fade = 1. - smoothstep(.76, .98, max(abs(sunClip.x), abs(sunClip.y)));
        vec3 uvz = sunClip * .5 + .5;
        uvz.z -= .000058;
        float sunlit = mix(1., texture(uCampusSun, uvz), fade);
        fragColor = vec4(.018, .026, .040, min(.62, alpha * mix(.50, .32, v.y) * uSunWeight));
      }`
  });
  Object.assign(castMat.uniforms, campusSunUniforms);
  castMat.userData.noAO = true;
  const castMesh = new THREE.InstancedMesh(castGeo, castMat, 56);
  castMesh.frustumCulled = false;
  scene.add(castMesh);

  const transform = new THREE.Matrix4(), sole = new THREE.Vector3(), sunDir = new THREE.Vector3();
  return (camera, sky = null) => {
    mesh.count = 0;
    castMesh.count = 0;
    const floor=(x,z,y)=>world.eastRooms?.footHeight(x,z)??world.groundHeight(x,z,y);
    const add = ({x,y,z}, scale = 1, length = scale, yaw = 0) => {
      if (mesh.count === mesh.instanceMatrix.count || Math.hypot(x-camera.x,z-camera.z)>90) return;
      const h = floor(x,z,y);
      if (Math.abs(h-y)>.35) return;
      const slope = (dx,dz) => THREE.MathUtils.clamp((floor(x+dx,z+dz,y)-floor(x-dx,z-dz,y))/.6,-.16,.16);
      const c = Math.cos(yaw), s = Math.sin(yaw), gx = slope(.3,0), gz = slope(0,.3);
      transform.set(scale*c,0,length*s,x,
        scale*(c*gx-s*gz),1,length*(s*gx+c*gz),h+.019,
        -scale*s,0,length*c,z, 0,0,0,1);
      mesh.setMatrixAt(mesh.count++,transform);
    };
    const castActive = !!(sky && world.root.visible && !world.eastRooms?.active &&
      campusSunUniforms.uCampusSun.value && campusSunUniforms.uSunWeight.value > .01);
    let sx = -1, sz = 0, shadowRatio = 0;
    if (castActive) {
      sunDir.subVectors(sky.sun.position, sky.sun.target.position).normalize();
      const horiz = Math.hypot(sunDir.x, sunDir.z);
      if (horiz > .05 && sunDir.y > .08) {
        sx = -sunDir.x / horiz;
        sz = -sunDir.z / horiz;
        shadowRatio = THREE.MathUtils.clamp(horiz / Math.max(sunDir.y, .24), .35, 3.2);
      }
    }
    const addCast = ({x,y,z}, height = 1.72, width = 1.02) => {
      if (!shadowRatio || castMesh.count === castMesh.instanceMatrix.count || Math.hypot(x-camera.x,z-camera.z)>55) return;
      const h = floor(x,z,y);
      if (Math.abs(h-y)>.35) return;
      const L = height * shadowRatio;
      const midH = floor(x + sx * L * .5, z + sz * L * .5, y);
      if (Math.abs(midH - h) > .85) return;
      const tipH = floor(x + sx * L, z + sz * L, y);
      const alongSlope = THREE.MathUtils.clamp((tipH - h) / L, -.18, .18);
      const crossSlope = THREE.MathUtils.clamp((floor(x + sz * .4, z - sx * .4, y) - floor(x - sz * .4, z + sx * .4, y)) / .8, -.16, .16);
      transform.set(
        width * sz, 0, L * sx, x,
        width * crossSlope, 1, L * alongSlope, h + .022,
        -width * sx, 0, L * sz, z,
        0, 0, 0, 1
      );
      castMesh.setMatrixAt(castMesh.count++, transform);
    };
    if (player.model.visible) {
      add(player.pos,.79,.90,player.yaw);
      if (player.grounded && !player.flying && !player.iron?.flying) addCast(player.pos, 1.75, 1.08);
      const u = player.model.userData;
      if (player.grounded && u.pose === 'walk') {
        for (const foot of [u.footL,u.footR]) {
          foot.localToWorld(sole.set(0,-u.J.footL[1],.046));
          const lift = sole.y - floor(sole.x,sole.z,sole.y);
          const radius = .35 * (1 - THREE.MathUtils.smoothstep(lift,.02,.17));
          if (radius > .06) add(sole,radius,1.95*radius,player.yaw);
        }
      }
    }
    // Anchor parked bikes even when the tubes cast subpixel shadows.
    if(!world.eastRooms?.active)for (const {p,heading} of world.dedman?.bikeContacts ?? []) {
      add(p,.77,2.31,heading);
      for(const w of [-.54,.54]) {
        sole.set(p.x+w*Math.sin(heading),p.y,p.z+w*Math.cos(heading));
        add(sole,.29,.67,heading);
      }
    }
    for (const n of npcs.list) if (n.model.visible) {
      const pose = n.model.userData.pose;
      if (pose === 'lawn') {
        add(n.pos,1.35,1.6,n.yaw);
        sole.set(n.pos.x + .45*Math.sin(n.yaw), n.pos.y, n.pos.z + .45*Math.cos(n.yaw));
        add(sole,1.2,1.6,n.yaw);
      } else {
        add(n.pos);
        if (pose !== 'sit' && pose !== 'study' && pose !== 'lounge') addCast(n.pos, 1.70, .98);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    castMesh.visible = castMesh.count > 0;
    if (castMesh.visible) castMesh.instanceMatrix.needsUpdate = true;
  };
}
