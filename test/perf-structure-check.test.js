import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtures, fixtureVersion } from '../scripts/perf-fixtures.mjs';
import { structureOptions, compareStructureRuns, runStructureCheck } from '../scripts/perf-structure-check.mjs';

const options = structureOptions(['--label', 'phase4-test', '--preset', 'Medium', '--scenario', 'exterior']);
const modes = ['measure', 'cache', 'cache', 'measure', 'measure', 'cache'];
const revision = 'candidate';

function record(mode, options) {
  const cache = mode === 'cache';
  return { valid: true, reasons: [], scenario: options.scenario, fixture: fixtures[options.scenario],
    metadata: { structure: mode, options, source: 'current', revision, applicationRevision: revision, gpu: 'off', experiment: 'off',
      diagnostic: false, dpr: 1, fixtureVersion, harness: 'test', cpu: 'CPU', os: 'OS', memoryBytes: 1 },
    before: { context: { renderer: 'GPU' }, graphics: { preset: options.preset }, viewport: { width: 1920 }, shadows: { enabled: true }, userAgent: 'browser' },
    initial: { guards: [], rules: {} }, captureStartViewport: { width: 1920 }, render: { width: 1632, height: 918 },
    statistics: { p95: 16, fps: 60 }, structure: { draws: 100, medianMs: cache ? 0.1 : 0.4, p95Ms: cache ? 0.2 : 0.5,
      medianVisits: cache ? 0 : 1000, totalWallVisits: cache ? 800 : 80000, totalTrimVisits: cache ? 200 : 20000, noVisitsDraws: cache ? 99 : 0 } };
}

const sample = () => modes.map((mode, i) => record(mode, { ...options, label: `${options.label}-0${i + 1}`, runs: 1 }));

test('Phase 4 uses one fixed 60-second scene and explicit fresh label', () => {
  assert.equal(options.seconds, 60);
  assert.equal(options.runs, 3);
  assert.throws(() => structureOptions(['--label', 'demo']));
  assert.throws(() => structureOptions(['--scenario', 'interior']));
  assert.throws(() => structureOptions(['--label', 'demo', '--scenario', 'exterior', '--target', '30']));
  assert.throws(() => structureOptions(['--label', 'demo', '--scenario', 'exterior', '--seconds', '5']));
});

test('segment gate requires both 10% and 0.2 ms absolute savings', () => {
  const records = sample();
  const result = compareStructureRuns(records, options, revision);
  assert.equal(result.measure.medianMs, 0.4);
  assert.equal(result.cache.medianMs, 0.1);
  assert.equal(result.cache.noVisitsFraction, 0.99);
  assert.equal(result.segmentPass, true);
  assert.equal(result.timingGatePass, true);
  for (const r of records) r.structure.medianMs = r.metadata.structure === 'cache' ? 0.01 : 0.1;
  assert.equal(compareStructureRuns(records, options, revision).timingGatePass, false);
  for (const r of records) r.structure.medianMs = r.metadata.structure === 'cache' ? 9.8 : 10;
  assert.equal(compareStructureRuns(records, options, revision).timingGatePass, false);
});

test('frame-p95 alternative needs a demonstrated slow large scene', () => {
  const records = sample();
  for (const r of records) {
    const cache = r.metadata.structure === 'cache';
    r.structure.medianMs = cache ? 0 : 0.1;
    r.statistics.p95 = cache ? 15 : 16;
  }
  let result = compareStructureRuns(records, options, revision);
  assert.equal(result.p95ImprovementPass, true);
  assert.equal(result.slowLargeScene, false);
  assert.equal(result.timingGatePass, false);
  for (const r of records) r.statistics.p95 = r.metadata.structure === 'cache' ? 36 : 40;
  result = compareStructureRuns(records, options, revision);
  assert.equal(result.slowLargeScene, true);
  assert.equal(result.timingGatePass, true);
});

test('rejects a fixed-preset regression or inconclusive spread even with segment savings', () => {
  const records = sample();
  for (const r of records.filter(r => r.metadata.structure === 'cache')) r.statistics.p95 = 18;
  assert.equal(compareStructureRuns(records, options, revision).timingGatePass, false);
  records[0].statistics.p95 = 20;
  assert.equal(compareStructureRuns(records, options, revision).timingGatePass, null);
});

test('unstable segment data are inconclusive but do not block a valid p95 alternative', () => {
  const records = sample();
  records[0].structure.medianMs = 0.9;
  let result = compareStructureRuns(records, options, revision);
  assert.equal(result.measure.unstable, true);
  assert.equal(result.segmentPass, null);
  assert.equal(result.timingGatePass, null);
  for (const r of records) r.statistics.p95 = r.metadata.structure === 'cache' ? 36 : 40;
  assert.equal(compareStructureRuns(records, options, revision).timingGatePass, true);
  for (const r of records) r.structure.medianMs = 0;
  result = compareStructureRuns(records, options, revision);
  assert.equal(result.segmentPass, null);
  assert.equal(result.timingGatePass, true);
});

test('requires matching mode, revision, hardware, fixture and valid structure samples', () => {
  for (const modify of [
    r => { r.metadata.structure = 'measure'; },
    r => { r.metadata.revision = 'different'; },
    r => { r.before.context.renderer = 'different'; },
    r => { r.captureStartViewport.width = 1280; },
    r => { r.fixture = fixtures.interior; },
    r => { delete r.structure; },
    r => { r.structure.noVisitsDraws = 101; },
    r => { r.valid = false; },
  ]) {
    const records = sample(); modify(records[1]);
    assert.throws(() => compareStructureRuns(records, options, revision));
  }
});

function setup(t, modify = () => {}) {
  const resultsRoot = mkdtempSync(join(tmpdir(), 'perf-structure-'));
  t.after(() => rmSync(resultsRoot, { recursive: true, force: true }));
  const launched = [];
  const dependencies = { resultsRoot, revision, log() {}, async launch(run) {
    launched.push(run.mode);
    const r = record(run.mode, run.options), dir = join(resultsRoot, run.options.label);
    mkdirSync(dir);
    modify(r, launched.length);
    writeFileSync(join(dir, 'exterior-01.json'), JSON.stringify(r));
    return { code: r.valid ? 0 : 1 };
  } };
  return { resultsRoot, launched, run: () => runStructureCheck(options, dependencies) };
}

test('runner executes all six ordered captures, saves a report and refuses to overwrite', async t => {
  const { resultsRoot, launched, run } = setup(t);
  const report = await run();
  assert.deepEqual(launched, modes);
  assert.equal(report.status, 'timing-passed');
  const path = join(resultsRoot, options.label, 'report.json');
  const original = readFileSync(path, 'utf8');
  await assert.rejects(run(), /EEXIST/);
  assert.equal(readFileSync(path, 'utf8'), original);
  assert.equal(launched.length, 6);
});

test('runner stops immediately on invalid or mismatched capture and preserves raw evidence', async t => {
  const invalid = setup(t, (r, i) => { if (i === 3) { r.valid = false; r.reasons = ['Focus lost']; } });
  const report = await invalid.run();
  assert.equal(report.status, 'inconclusive');
  assert.match(report.error, /Focus lost/);
  assert.deepEqual(invalid.launched, modes.slice(0, 3));
  assert.ok(existsSync(join(invalid.resultsRoot, `${options.label}-03`, 'exterior-01.json')));
  const mismatch = setup(t, (r, i) => { if (i === 2) r.before.context.renderer = 'changed'; });
  assert.match((await mismatch.run()).error, /Mismatched capture/);
  assert.equal(mismatch.launched.length, 2);
});
