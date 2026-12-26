import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { createGpuTimer, createPerformanceStats, renderWithInfo } from '../src/performance-stats.js';

test('render counters include the complete path and restore autoReset on success and failure', () => {
  const info = { autoReset: true, render: { calls: 99, triangles: 99 }, reset() { this.render.calls = 0; this.render.triangles = 0; } };
  const output = { calls: -1, triangles: -1 };
  for (const passes of [1, 3]) {
    renderWithInfo(info, () => { assert.equal(info.autoReset, false); for (let i = 0; i < passes; i++) { info.render.calls++; info.render.triangles += 10; } }, output);
    assert.deepEqual(output, { calls: passes, triangles: passes * 10 });
    assert.equal(info.autoReset, true);
  }
  assert.throws(() => renderWithInfo(info, () => { throw new Error('render failed'); }, output), /render failed/);
  assert.equal(info.autoReset, true);
  assert.deepEqual(output, { calls: 3, triangles: 30 });
});

test('only draws contribute to intervals, with nearest-rank percentiles', () => {
  let time = 100;
  const stats = createPerformanceStats({ now: () => time });
  stats.drawn(0); stats.callback(200); stats.drawn(16); stats.drawn(50); stats.drawn(100);
  const values = stats.snapshot();
  assert.equal(values.fps, 30); assert.equal(values.p50, 34); assert.equal(values.p95, 50); assert.equal(values.lostMs, 150);
  stats.reset(); assert.equal(stats.snapshot().fps, null);
});

test('a single long frame can lower FPS without changing p95', () => {
  let time = 0;
  const stats = createPerformanceStats({ now: () => time, keepFull: true });
  stats.drawn(0);
  time = 3000; stats.drawn(time);
  for (let i = 0; i < 100; i++) { time += 6.25; stats.drawn(time); }
  const values = stats.snapshot(2000);
  assert.ok(values.fps < 30);
  assert.equal(values.p95, 6.25);
  assert.equal(values.over100, 1);
});

test('HUD clamp loss ages out even when the callback skipped its draw', () => {
  let time = 0;
  const stats = createPerformanceStats({ now: () => time, keepFull: true });
  stats.callback(100); stats.callback(50);
  time = 2001; stats.callback(80);
  assert.equal(stats.snapshot(2000).lostMs, 30);
  assert.equal(stats.snapshot().lostMs, 80);
  stats.reset();
  assert.equal(stats.snapshot().lostMs, 0);
});

test('GPU samples attach to the submitted frame and HUD history stays bounded', () => {
  let time = 0;
  const stats = createPerformanceStats({ now: () => time });
  for (let i = 0; i < 400; i++) { time = i * 10; stats.drawn(time, { id: i }); }
  stats.gpu(399, 2.5); stats.gpu(398, NaN);
  assert.equal(stats.snapshot().gpuMs, 2.5);
  stats.clearGpu(); assert.equal(stats.snapshot().gpuMs, null);
  assert.ok(stats.records().length <= 251);
  const full = createPerformanceStats({ now: () => time, keepFull: true });
  for (let i = 0; i < 400; i++) full.drawn(i * 10);
  assert.equal(full.records().length, 400);
});

test('unsupported GPU timers stay unavailable', () => {
  const timer = createGpuTimer({ getExtension: () => null, isContextLost: () => false });
  assert.equal(timer.available(), false); assert.equal(timer.begin(1), false); assert.deepEqual(timer.poll(), []); timer.dispose();
  const failed = createGpuTimer({ getExtension: () => { throw new Error('unavailable'); }, isContextLost: () => false });
  assert.equal(failed.available(), false); assert.equal(failed.begin(1), false); assert.deepEqual(failed.poll(), []);
});

test('GPU queries are bounded, nonblocking and discarded on disjoint', () => {
  let id = 0, disjoint = false, ready = false; const deleted = [];
  const ext = { TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 };
  const gl = { CURRENT_QUERY: 3, QUERY_RESULT_AVAILABLE: 4, QUERY_RESULT: 5, getExtension: () => ext, isContextLost: () => false,
    getQuery: () => null, createQuery: () => ++id, beginQuery() {}, endQuery() {}, deleteQuery: q => deleted.push(q),
    getParameter: () => disjoint, getQueryParameter: (_, what) => what === 4 ? ready : 2500000 };
  const timer = createGpuTimer(gl);
  for (let i = 0; i < 4; i++) { assert.equal(timer.begin(i), true); timer.end(); }
  assert.equal(timer.begin(5), false); assert.deepEqual(timer.poll(), []);
  ready = true; assert.deepEqual(timer.poll().map(item => item.ms), [2.5, 2.5, 2.5, 2.5]);
  assert.equal(timer.begin(6), true); timer.end(); disjoint = true; assert.deepEqual(timer.poll(), []); assert.equal(timer.disjoint(), true); assert.equal(timer.pending(), 0); assert.equal(deleted.length, 5);
});

test('an already active external GPU query is left untouched', () => {
  let created = false;
  const timer = createGpuTimer({ getExtension: () => ({ TIME_ELAPSED_EXT: 1 }), isContextLost: () => false,
    getQuery: () => ({}), createQuery: () => { created = true; } });
  assert.equal(timer.begin(1), false);
  assert.equal(created, false);
});

test('GPU reset ends active queries and restoration reacquires the extension', () => {
  let acquisitions = 0, ended = 0, deleted = 0;
  const timer = createGpuTimer({ getExtension: () => { acquisitions++; return { TIME_ELAPSED_EXT: 1 }; }, isContextLost: () => false,
    getQuery: () => null, createQuery: () => ({}), beginQuery() {}, endQuery: () => { ended++; }, deleteQuery: () => { deleted++; } });
  assert.equal(timer.begin(1), true);
  timer.reset(); assert.equal(ended, 1); assert.equal(deleted, 1);
  timer.restore(); assert.equal(acquisitions, 2);
});

test('GPU polling defers a new query, ignores missing samples and drops lost handles', () => {
  let reads = 0, deleted = 0, lost = false;
  const timer = createGpuTimer({ getExtension: () => ({ TIME_ELAPSED_EXT: 1 }), isContextLost: () => lost,
    getQuery: () => null, createQuery: () => ({}), beginQuery() {}, endQuery() {}, deleteQuery: () => { deleted++; },
    QUERY_RESULT_AVAILABLE: 4, QUERY_RESULT: 5, getParameter: () => false,
    getQueryParameter: (_, what) => { reads++; return what === 4 ? true : null; } });
  timer.begin(1); timer.end();
  assert.deepEqual(timer.poll(), []); assert.equal(reads, 0);
  assert.deepEqual(timer.poll(), []); assert.equal(reads, 2); assert.equal(deleted, 1);
  timer.begin(2); timer.end(); lost = true;
  assert.deepEqual(timer.poll(), []); assert.equal(timer.pending(), 0);
  lost = false; timer.restore();
  timer.begin(3); timer.end(); timer.restore();
  assert.equal(timer.pending(), 0); assert.equal(deleted, 1);
});
