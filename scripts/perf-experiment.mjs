// Diagnostic-only transforms, applied by a local Vite server, never to source files.
function replaceOnce(code, from, to) {
  const index = code.indexOf(from);
  if (index < 0 || code.indexOf(from, index + from.length) >= 0) throw new Error(`Experiment anchor missing or ambiguous: ${from}`);
  return code.slice(0, index) + to + code.slice(index + from.length);
}

export function applyPerfExperiment(code, module, mode) {
  if (!['off', 'scale70', 'shadows-off'].includes(mode)) throw new Error('Invalid performance experiment');
  if (mode === 'scale70' && module === 'main') {
    return replaceOnce(code, 'const scenePreset = () => ({ ...resolveGraphics(graphics), antialias: initialAntialias });',
      'const scenePreset = () => ({ ...resolveGraphics(graphics), resolution: graphicsPresets[graphics.preset].resolution * 0.7, antialias: initialAntialias });');
  }
  if (mode === 'shadows-off' && module === 'scene') {
    return replaceOnce(code, 'const shadows = preset.shadowSize > 0;', 'const shadows = false;');
  }
  return code;
}
