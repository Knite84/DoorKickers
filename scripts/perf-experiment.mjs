// Diagnostic-only transforms, applied by a local Vite server, never to source files.
function replaceOnce(code, from, to) {
  const index = code.indexOf(from);
  if (index < 0 || code.indexOf(from, index + from.length) >= 0) throw new Error(`Experiment anchor missing or ambiguous: ${from}`);
  return code.slice(0, index) + to + code.slice(index + from.length);
}

export function applyPerfExperiment(code, module, mode) {
  if (!['off', 'scale70', 'shadows-off'].includes(mode)) throw new Error('Invalid performance experiment');
  if (mode === 'scale70' && module === 'main') {
    return replaceOnce(code, 'const scenePreset = () => ({ ...graphicsPresets[graphics.preset], antialias: initialAntialias });',
      'const scenePreset = () => ({ ...graphicsPresets[graphics.preset], resolution: graphicsPresets[graphics.preset].resolution * 0.7, antialias: initialAntialias });');
  }
  if (mode === 'shadows-off' && module === 'scene') {
    code = replaceOnce(code, 'renderer.shadowMap.enabled = true;', 'renderer.shadowMap.enabled = false;');
    return replaceOnce(code, 'sun.castShadow = true;', 'sun.castShadow = false;');
  }
  return code;
}
