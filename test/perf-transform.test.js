import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createServer } from 'vite';
import { instrumentMain, instrumentStructure } from '../scripts/perf-transform.mjs';
import { perfServerPlugin } from '../scripts/perf-server-plugin.mjs';
import { baselineRevision } from '../scripts/perf-baseline-source.mjs';

test('benchmark transform checks source anchors and leaves production source untouched', () => {
  const original = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const transformed = instrumentMain(original);
  assert.ok(instrumentMain(original.replace(/\r?\n/g, '\r\n'), { gpu: false }).includes('const gpuEnabled = false'));
  const nonGpu = instrumentMain(original, { gpu: false });
  assert.ok(nonGpu.includes('performanceFrameId: collecting ? ++performanceFrameId : undefined'));
  assert.ok(transformed.includes('window.perfCapture'));
  assert.ok(transformed.includes('__perf.nextGpuId()'));
  assert.ok(transformed.includes('scene?.setPerformanceEnabled?.(true)'));
  assert.ok(transformed.includes('start = now; firstFrame = false'));
  assert.ok(!original.includes('window.perfCapture'));
  assert.equal((transformed.match(/worthDrawing\(now\)/g) ?? []).length, (original.match(/worthDrawing\(now\)/g) ?? []).length);
  const dir = mkdtempSync(join(tmpdir(), 'perf-transform-test-'));
  try {
    const file = join(dir, 'main.mjs'); writeFileSync(file, transformed);
    const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.throws(() => instrumentMain(original.replace('function frame(now) {', 'function changed(now) {')), /anchor/);
});

test('Vite can transform the benchmark-instrumented main module', async () => {
  const server = await createServer({ configFile: false, logLevel: 'silent', optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null }, plugins: [perfServerPlugin()] });
  try {
    const result = await server.transformRequest('/src/main.js');
    assert.ok(result?.code.includes('window.perfCapture'));
    assert.ok(result.code.includes('window.perfGame'));
    const simulation = await server.transformRequest('/src/simulation.js');
    assert.ok(simulation.code.includes('playerSupport as perfPlayerSupport'));
    const scene = await server.transformRequest('/src/scene.js');
    assert.ok(!scene.code.includes('__perfStructureStart'));
  } finally { await server.close(); }
});

test('structural profile brackets cache decision, reports real visits and leaves skips at zero', () => {
  // A small executable stand-in for the batch-loop shape, including a cache
  // skip. Timer increments are deterministic and validation runs are excluded.
  const source = `function scene(performance) {
  const wallBatches = [], wallDisplay = [];
  wallBatches.push({ indices: [0, 1] }, { indices: [2] });
  const trimBatches = [{ items: [1, 2, 3, 4] }], windowMeshes = [];
  let renders = 0;
  function draw(sync) {
    // Structural display sync.
    if (sync) {
    for (const { mesh, indices } of wallBatches) { renders += indices.length; }
    for (const { mesh, items } of trimBatches) { renders += items.length; }
    }
    // Structural display validation.
    performance.now();
    windowMeshes.forEach((mesh, i) => {});
  }
  return { draw, renderStats: () => ({ renders }) };
}`;
  const transformed = instrumentStructure(source);
  let time = 0;
  const scene = new Function('performance', transformed + ';return scene(performance);')({ now: () => ++time });
  scene.draw(true);
  assert.deepEqual(scene.renderStats(), { renders: 7, structure: { ms: 1, wallVisits: 3, trimVisits: 4 } });
  scene.draw(false);
  assert.deepEqual(scene.renderStats(), { renders: 7, structure: { ms: 1, wallVisits: 0, trimVisits: 0 } });
  assert.throws(() => instrumentStructure(source.replace('indices } of wallBatches', 'indices } of otherBatches')), /anchor/);
});

test('structural measure can instrument the saved pre-marker baseline without rewriting files', () => {
  const original = execFileSync('git', ['show', `${baselineRevision}:src/scene.js`], { encoding: 'utf8' });
  assert.ok(!original.includes('// Structural display sync.'));
  const transformed = instrumentStructure(original);
  const result = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: transformed, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(transformed.includes('structure: __perfStructure'));
});

test('Vite transforms all three benchmark-only structural modes', async () => {
  for (const structure of ['measure', 'cache', 'validate']) {
    const server = await createServer({ configFile: false, logLevel: 'silent', optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null }, plugins: [perfServerPlugin({ structure })] });
    try {
      const result = await server.transformRequest('/src/scene.js');
      assert.ok(result.code.includes('__perfStructureStart'));
      assert.ok(result.code.includes('__perfWallVisits += indices.length;'));
      assert.ok(result.code.includes('__perfTrimVisits += items.length;'));
      assert.ok(result.code.includes('structure: __perfStructure'));
      assert.equal(result.code.includes('__structureCache.needsSync'), structure !== 'measure');
      assert.equal(result.code.includes('Wall visibility mismatch'), structure === 'validate');
      if (structure !== 'measure') {
        assert.ok(result.code.indexOf('const __perfStructureStart') < result.code.indexOf('__structureCache.needsSync'));
        assert.ok((await server.transformRequest('/scripts/perf-structure-cache.mjs')).code.includes('createStructureCache'));
      }
      if (structure === 'validate') assert.ok(result.code.indexOf('__perfStructure = { ms:') < result.code.indexOf('Wall visibility mismatch'));
    } finally { await server.close(); }
  }
  assert.throws(() => perfServerPlugin({ structure: 'validate', baseline: true }), /structural display/);
});
