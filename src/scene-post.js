import { Vector2 } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

class ContactShadowPass extends GTAOPass {
  // EffectComposer also sizes passes when adding them.
  setSize(width, height) {
    super.setSize(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2)));
  }

  render(renderer, ...args) {
    const autoUpdate = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    try {
      super.render(renderer, ...args);
    } finally {
      renderer.shadowMap.autoUpdate = autoUpdate;
    }
  }
}

export function createScenePost(renderer, scene, camera, preset) {
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(1);
  const render = new RenderPass(scene, camera);
  const passes = [render];
  let occlusion;
  if (preset.occlusion) {
    occlusion = new ContactShadowPass(scene, camera);
    occlusion.updateGtaoMaterial({ radius: 0.45, samples: 8 });
    occlusion.blendIntensity = 0.55;
    passes.push(occlusion);
  }
  if (preset.bloom) passes.push(new UnrealBloomPass(new Vector2(1, 1), 0.23, 0.4, 1.1));
  passes.push(new OutputPass());
  if (preset.smaa) passes.push(new SMAAPass());
  for (const pass of passes) composer.addPass(pass);

  function resize(width, height) {
    composer.setSize(width, height);
  }
  resize(renderer.domElement.width, renderer.domElement.height);
  return {
    resize,
    effects: passes.map(pass => pass.constructor.name),
    // What the scene itself is drawn into: its shaders are prepared for this, not for the screen.
    get target() { return composer.readBuffer; },
    draw(dt) { composer.render(dt); },
    dispose() {
      for (const pass of passes) pass.dispose();
      // GTAOPass does not dispose these two materials in this Three release.
      occlusion?.gtaoMaterial.dispose();
      occlusion?.blendMaterial.dispose();
      composer.dispose();
    },
  };
}
