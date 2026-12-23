import * as THREE from 'three';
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

// Low quality draws straight to the screen, so the same print is applied as each surface is shaded (TONE_MAPPING is only defined there).
THREE.ShaderChunk.colorspace_fragment += `
#ifdef TONE_MAPPING
  { vec3 gc = clamp(gl_FragColor.rgb, 0.0, 1.0); gc = mix(gc, gc * gc * (3.0 - 2.0 * gc), 0.48); gl_FragColor.rgb = mix(vec3(dot(gc, vec3(0.2126, 0.7152, 0.0722))), gc, 1.10); }
#endif`;

/** Final print: a filmic contrast curve, a little colour, a soft vignette, and dither so skies don't band. */
const GradeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.48);
      c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.10);
      vec2 q = vUv - 0.5;
      c *= 1.0 - 0.34 * dot(q, q);
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** Post-processing chain: render -> ambient occlusion -> bloom -> tone map. quality: 'high' | 'medium' | 'low'. */
export class Post {
  constructor(renderer, scene, camera) {
    this.renderer = renderer; this.scene = scene; this.camera = camera;
    this.quality = 'low';
  }
  /** The effect chain needs several full-screen buffers: only made once a quality that uses them is chosen. */
  build() {
    const { renderer, scene, camera } = this;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, rt);
    // The explicit target is already sized in physical pixels.
    this.composer.setPixelRatio(1);
    this.composer.addPass(new RenderPass(scene, camera));
    this.ao = new LeafSafeGTAO(scene, camera, size.x, size.y);
    this.ao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.6, thickness: 2.5, scale: 1.25, samples: 8 });
    this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 6 });
    this.ao.blendIntensity = 0.9;
    this.composer.addPass(this.ao);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.28, 0.55, 0.92);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(new ShaderPass(GradeShader));
    this.ao.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2)); // AO at half resolution: ~7x cheaper, visually the same
  }
  setQuality(q) {
    this.quality = q;
    if (q !== 'low' && !this.composer) this.build();
    if (!this.composer) return;
    this.ao.enabled = q === 'high';
    this.bloom.enabled = q !== 'low';
  }
  setSize() {
    if (!this.composer) return;
    const { x, y } = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.composer.setSize(x, y);
    this.ao.setSize(Math.ceil(x / 2), Math.ceil(y / 2));
  }
  render(night) {
    const sh = this.renderer.shadowMap; sh.autoUpdate = false; sh.needsUpdate = true; // once a frame: the ambient-occlusion pass must not redraw it
    if (this.quality === 'low') { this.renderer.render(this.scene, this.camera); return; }
    this.bloom.strength = 0.22 + night * 0.3;
    this.bloom.threshold = night > 0.5 ? 0.55 : 0.92;
    this.composer.render();
  }
}
