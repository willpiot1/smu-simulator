import * as THREE from 'three';
import { LITE, RECOVERING } from './lite.js';
import { WaterView } from './reflections.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/** The AO pass draws everything as solid geometry, which would turn alpha-cut leaves into dark squares. Leave them out. */
class LeafSafeGTAO extends GTAOPass {
  overrideVisibility() {
    super.overrideVisibility();
    this.scene.traverse((o) => { if (o.isMesh && o.material.userData?.noAO) o.visible = false; });
  }
}

// Share the same curve between the single-pass and HDR renderers.
const grade = `
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.37);
      c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.055);
      float deep = 1. - smoothstep(.02,.38,dot(c,vec3(.21,.72,.07)));
      c += vec3(.015,.021,.034)*deep;
`;
THREE.ShaderChunk.colorspace_fragment += `
#ifdef TONE_MAPPING
  { vec3 c = clamp(gl_FragColor.rgb,0.,1.);
    ${grade}
    gl_FragColor.rgb = c; }
#endif`;

/** Final print: a filmic contrast curve, a little colour, a soft vignette, and dither so skies don't band. */
const GradeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      ${grade}
      vec2 q = vUv - 0.5;
      c *= 1.0 - 0.34 * dot(q, q);
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** Post-processing chain: render -> ambient occlusion -> bloom -> tone map. quality: 'high' | 'medium' | 'low'. */
export class Post {
  constructor(renderer, scene, camera, commons, rotunda) {
    this.rotunda = rotunda;
    this.commons = commons;
    this.renderer = renderer; this.scene = scene; this.camera = camera;
    this.quality = 'low';
    this.water = new WaterView(scene, LITE && !RECOVERING);
  }
  /** The effect chain needs several full-screen buffers: only made once a quality that uses them is chosen. */
  build() {
    const { renderer, scene, camera } = this;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    this.ao = new LeafSafeGTAO(scene, camera, size.x, size.y);
    this.ao.updateGtaoMaterial({ radius: 0.84, distanceExponent: 1.65, thickness: 0.48, scale: 1.15, samples: 12 });
    this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 6 });
    this.ao.blendIntensity = 0.62;
    this.composer.addPass(this.ao);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.28, 0.55, 0.92);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(new ShaderPass(GradeShader));
    this.ao.setSize(size.x / 2, size.y / 2); // AO at half resolution: ~7x cheaper, visually the same
  }
  setQuality(q) {
    this.quality = q;
    if (q !== 'low' && !this.composer) this.build();
    if (!this.composer) return;
    this.ao.enabled = q === 'high';
    this.bloom.enabled = q !== 'low';
  }
  setSize(w, h) {
    if (!this.composer) return;
    this.composer.setSize(w, h);
    const pr = this.renderer.getPixelRatio();
    this.ao.setSize((w * pr) / 2, (h * pr) / 2);
  }
  render(night) {
    this.water.render(this.renderer,this.scene,this.camera,this.quality);
    const sh = this.renderer.shadowMap; sh.autoUpdate = false; sh.needsUpdate = true; // once a frame: the ambient-occlusion pass must not redraw it
    if (this.quality === 'low') { this.renderer.render(this.scene, this.camera); return; }
    // Outside, boost distant lamps after dark. Keep the close pendant
    // lights legible as the camera crosses into the illuminated hall.
    const indoor = this.rotunda?.inside(this.camera.position) ? 1 : this.commons?.approach(this.camera.position) ?? 0;
    const dark = night * (1 - indoor);
    this.bloom.strength = 0.22 + dark * 0.3 - indoor * night * .075;
    this.bloom.threshold = .92 - THREE.MathUtils.smoothstep(dark,.38,.62)*.37;
    this.composer.render();
  }
}
