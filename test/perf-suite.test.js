import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runSuite, suiteOptions } from '../scripts/perf-suite.mjs';
import { fixtures, fixtureVersion } from '../scripts/perf-fixtures.mjs';
import { baselineRevision } from '../scripts/perf-baseline-source.mjs';

const args = ['--label', 'demo', '--scenario', 'exterior', '--preset', 'Medium'];
function setup(t, modify = () => {}) {
  const resultsRoot = mkdtempSync(join(tmpdir(), 'perf-suite-'));
  t.after(() => rmSync(resultsRoot, { recursive: true, force: true }));
  const launched = [];
  const options = { resultsRoot, revision: 'abc', machine: { cpu: 'unit test' }, log() {},
    async launch({ source, options }) {
      launched.push(source);
      const scenario = options.scenario;
      const record = { valid: true, reasons: [], scenario, fixture: fixtures[scenario],
        metadata: { options, source, gpu: 'off', experiment: 'off', diagnostic: false, revision: 'abc', fixtureVersion,
          applicationRevision: source === 'baseline' ? baselineRevision : 'abc', cpu: 'CPU', memoryBytes: 123, os: 'Test' },
        before: { context: { renderer: 'GPU' }, viewport: {}, userAgent: 'test', graphics: { preset: options.preset } },
        initial: { guards: [], rules: {} }, statistics: { fps: 60, p95: 17 }, cpu: { jsMs: 1 } };
      const dir = join(resultsRoot, options.label);
      mkdirSync(dir);
      modify(record, launched.length);
      writeFileSync(join(dir, scenario + '-01.json'), JSON.stringify(record));
      return { code: record.valid ? 0 : 1 };
    } };
  const run = (resume = false, overrides = {}) => runSuite({ ...suiteOptions(args, true), resume }, { ...options, ...overrides });
  return { launched, run, resultsRoot, options };
}

test('suite defaults to 15 fixed comparisons and accepts a restricted workload', () => {
  assert.equal(suiteOptions(['--label', 'demo']).groups.length, 15);
  assert.equal(suiteOptions(args).groups.length, 1);
  assert.equal(suiteOptions([...args, '--resume']).resume, true);
  assert.throws(() => suiteOptions(['--label', 'demo'], true));
  assert.throws(() => suiteOptions([...args, '--seconds', '5']));
  assert.throws(() => suiteOptions(['--label', 'demo', '--preset', 'Performance']));
  assert.throws(() => suiteOptions([...args, '--target', '30']));
  assert.throws(() => suiteOptions([]));
});

test('all fixed presets and scenes run once and replay without launching more children', async t => {
  const { options, launched } = setup(t);
  const config = suiteOptions(['--label', 'matrix']);
  const report = await runSuite(config, options);
  assert.equal(report.status, 'passed');
  assert.equal(report.comparisons.length, 15);
  assert.equal(new Set(report.attempts.map(a => a.label)).size, 90);
  assert.equal((await runSuite({ ...config, resume: true }, options)).status, 'passed');
  assert.equal(launched.length, 90);
});

test('focus loss retries just the failed slot, keeping every capture and comparison order', async t => {
  const { launched, run, resultsRoot } = setup(t, (r, n) => {
    if (n === 3) { r.valid = false; r.reasons.push('Focus lost'); }
  });
  const report = await run();
  assert.equal(report.status, 'passed');
  assert.deepEqual(launched, ['baseline', 'current', 'current', 'current', 'baseline', 'baseline', 'current']);
  assert.equal(report.attempts[2].status, 'invalid');
  assert.equal(report.comparisons[0].plan[2].label, 'demo-run-004');
  const dir = join(resultsRoot, 'demo');
  assert.ok(existsSync(join(dir, 'comparison.json')));
  assert.equal((await run(true)).status, 'passed');
  assert.equal(launched.length, 7);
  assert.ok(existsSync(join(dir, 'report-002.json')));
  await assert.rejects(run(), /EEXIST/);
});

test('two interruptions stop, then resume validates the machine, code and valid prefix', async t => {
  const { launched, run } = setup(t, (r, n) => {
    if (n === 5 || n === 6) { r.valid = false; r.reasons.push('Page lost focus'); }
  });
  assert.equal((await run()).status, 'inconclusive');
  await assert.rejects(run(true, { revision: 'changed' }), /Cannot resume/);
  await assert.rejects(run(true, { machine: {} }), /Cannot resume/);
  assert.equal((await run(true)).status, 'passed');
  assert.equal(launched.length, 8);
});

test('a killed child leaves its folder intact and resumes at the same slot', async t => {
  const { launched, run, resultsRoot } = setup(t, (_, n) => { if (n === 2) throw new Error('killed'); });
  assert.equal((await run()).status, 'inconclusive');
  assert.equal((await run(true)).status, 'passed');
  assert.equal(launched.length, 7);
  assert.ok(existsSync(join(resultsRoot, 'demo-02')));
});

test('resume rejects stale data before launching another child', async t => {
  const { launched, run, resultsRoot } = setup(t);
  await run();
  const path = join(resultsRoot, 'demo-01', 'exterior-01.json');
  const record = JSON.parse(readFileSync(path, 'utf8'));
  record.metadata.revision = 'stale';
  writeFileSync(path, JSON.stringify(record));
  assert.match((await run(true)).error, /Mismatched capture/);
  assert.equal(launched.length, 6);
});

test('persistent spread receives exactly one repeat, a stable regression fails immediately', async t => {
  const noisy = setup(t, (r, n) => { if (n % 6 === 1) r.statistics.p95 = 22; });
  assert.equal((await noisy.run()).status, 'inconclusive');
  assert.equal(noisy.launched.length, 12);
  const slow = setup(t, r => { if (r.metadata.source === 'current') r.statistics.p95 = 22; });
  assert.equal((await slow.run()).status, 'failed');
  assert.equal(slow.launched.length, 6);
});
