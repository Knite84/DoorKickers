import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { applyPerfExperiment } from '../scripts/perf-experiment.mjs';
import { createServer } from 'vite';
import { perfServerPlugin } from '../scripts/perf-server-plugin.mjs';

test('scale experiment changes only the temporary scene preset', () => {
  const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const transformed = applyPerfExperiment(source, 'main', 'scale70');
  assert.ok(transformed.includes('resolution: graphicsPresets[graphics.preset].resolution * 0.7'));
  assert.equal(applyPerfExperiment(source, 'main', 'off'), source);
  assert.throws(() => applyPerfExperiment('missing', 'main', 'scale70'), /anchor/);
});

test('local benchmark server applies scale and shadow experiments separately', async () => {
  for (const [experiment, path, expected] of [
    ['scale70', '/src/main.js', 'resolution: graphicsPresets[graphics.preset].resolution * 0.7'],
    ['shadows-off', '/src/scene.js', 'const shadows = false'],
  ]) {
    const server = await createServer({ configFile: false, logLevel: 'silent', optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null }, plugins: [perfServerPlugin({ experiment })] });
    try { assert.ok((await server.transformRequest(path)).code.includes(expected)); }
    finally { await server.close(); }
  }
});

test('shadow experiment disables the sun map in a diagnostic transform only', () => {
  const source = readFileSync(new URL('../src/scene.js', import.meta.url), 'utf8');
  const transformed = applyPerfExperiment(source, 'scene', 'shadows-off');
  assert.ok(transformed.includes('const shadows = false;'));
  assert.ok(transformed.includes('sun.castShadow = shadows;'));
  assert.ok(source.includes('const shadows = preset.shadowSize > 0;') && transformed.includes('renderer.shadowMap.enabled = shadows;'));
});
