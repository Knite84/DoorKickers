import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createServer } from 'vite';
import { instrumentMain } from '../scripts/perf-transform.mjs';
import { perfServerPlugin } from '../scripts/perf-server-plugin.mjs';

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
  } finally { await server.close(); }
});
