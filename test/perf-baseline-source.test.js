import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { baselineDependencyAliases, createBaselineSource } from '../scripts/perf-baseline-source.mjs';
import { perfServerPlugin } from '../scripts/perf-server-plugin.mjs';

test('isolated baseline source leaves the existing dependencies untouched', () => {
  const repository = dirname(dirname(fileURLToPath(import.meta.url)));
  const baseline = createBaselineSource(repository);
  try {
    assert.ok(existsSync(join(baseline.source, 'src', 'main.js')));
    assert.equal(existsSync(join(baseline.source, 'node_modules')), false);
  } finally { baseline.dispose(); }
  assert.equal(existsSync(baseline.source), false);
  assert.equal(existsSync(join(repository, 'node_modules')), true);
});

test('baseline and current code accept the same non-GPU benchmark instrumentation', async () => {
  const repository = dirname(dirname(fileURLToPath(import.meta.url)));
  const baseline = createBaselineSource(repository);
  try {
    const server = await createServer({ root: baseline.source, configFile: false, logLevel: 'silent',
      cacheDir: join(dirname(baseline.source), 'vite-cache'), resolve: { alias: baselineDependencyAliases(repository) }, optimizeDeps: { noDiscovery: true, include: [] },
      server: { middlewareMode: true, watch: null, fs: { allow: [baseline.source, repository] } }, plugins: [perfServerPlugin({ gpu: false, baseline: true, sharedScriptRoot: repository })] });
    try {
      const main = await server.transformRequest('/src/main.js');
      const scene = await server.transformRequest('/src/scene.js');
      const post = await server.transformRequest('/src/scene-post.js');
      assert.ok(main.code.includes('const gpuEnabled = false'));
      assert.ok(scene.code.includes('sunCasts: sun.castShadow'));
      assert.ok(post.code.includes('EffectComposer'));
    } finally { await server.close(); }
  } finally { baseline.dispose(); }
});
