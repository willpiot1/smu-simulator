import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// The beauty pass has already rendered this frame's shadows. The AO normal
// pass doesn't use them, but renderer.render otherwise redraws them all again.
export class CampusGTAOPass extends GTAOPass {
  overrideVisibility() {
    // Only points/lines change visibility. Avoid caching every building, tree,
    // student and hidden event object in a fresh Map on every frame.
    this.hiddenPrimitives ??= [];
    this.scene.traverseVisible(object => {
      if (object.isPoints || object.isLine) {
        this.hiddenPrimitives.push(object);
        object.visible = false;
      }
    });
  }
  restoreVisibility() {
    for (const object of this.hiddenPrimitives) object.visible = true;
    this.hiddenPrimitives.length = 0;
  }

  renderOverride(renderer, ...args) {
    const { autoUpdate, needsUpdate } = renderer.shadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = false;
    try { return super.renderOverride(renderer, ...args); }
    finally {
      renderer.shadowMap.autoUpdate = autoUpdate;
      renderer.shadowMap.needsUpdate = needsUpdate;
    }
  }
}

/** Post-processing chain: render -> ambient occlusion -> bloom -> tone map. quality: 'high' | 'medium' | 'low'. */
export class Post {
  constructor(renderer, scene, camera) {
    this.renderer = renderer; this.scene = scene; this.camera = camera;
    // EffectComposer applies the renderer pixel ratio itself. Passing physical
    // pixels here made its passes apply DPR twice until the first resize.
    const size = renderer.getSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    this.ao = new CampusGTAOPass(scene, camera, size.x, size.y);
    this.ao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.6, thickness: 2.5, scale: 1.25, samples: 8 });
    this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 6 });
    this.ao.blendIntensity = 0.9;
    this.composer.addPass(this.ao);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.28, 0.55, 0.92);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.setSize(size.x, size.y);
    this.setQuality('high');
  }
  setQuality(q) {
    this.quality = q;
    this.ao.enabled = q === 'high';
    this.bloom.enabled = q !== 'low';
  }
  setSize(w, h) {
    this.composer.setSize(w, h);
    const pr = this.renderer.getPixelRatio();
    this.ao.setSize((w * pr) / 2, (h * pr) / 2);
  }
  render(night) {
    if (this.quality === 'low') { this.renderer.render(this.scene, this.camera); return; }
    this.bloom.strength = 0.22 + night * 0.6;
    this.bloom.threshold = night > 0.5 ? 0.55 : 0.92;
    this.composer.render();
  }
}
