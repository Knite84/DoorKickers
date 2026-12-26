import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { compareCapturedRuns, comparePairedRuns, pairedRunPlan } from '../scripts/perf-comparison.mjs';
import { baselineRevision } from '../scripts/perf-baseline-source.mjs';

const make = values => ['A', 'B', 'B', 'A', 'A', 'B'].map((variant, i) => ({ variant, p95: values[i] }));

test('paired run plan alternates the saved baseline and candidate', () => {
  const plan = pairedRunPlan('medium-exterior');
  assert.deepEqual(plan.map(run => run.source), ['baseline', 'current', 'current', 'baseline', 'baseline', 'current']);
  assert.equal(new Set(plan.map(run => run.label)).size, 6);
  assert.throws(() => pairedRunPlan('../unsafe'));
});

test('compares the median of separate runs in alternating order', () => {
  const result = comparePairedRuns(make([20, 18, 18.2, 20.2, 19.9, 17.9]));
  assert.equal(result.medianA, 20);
  assert.equal(result.medianB, 18);
  assert.equal(result.unstable, false);
  assert.equal(result.improvementFraction, 0.1);
  assert.equal(result.exceedsFixedPresetRegression, false);
  assert.throws(() => comparePairedRuns([{ variant: 'A', p95: 10 }]));
});

test('unstable spread is inconclusive and regressions use the prescribed tolerance', () => {
  const noisy = comparePairedRuns(make([20, 18, 18, 25, 20, 18]));
  assert.equal(noisy.unstable, true);
  assert.equal(noisy.improvementFraction, null);
  const regression = comparePairedRuns(make([20, 21.5, 21.5, 20, 20, 21.5]));
  assert.equal(regression.exceedsFixedPresetRegression, true);
});

test('raw comparisons require matching setup and a saved baseline in alternating order', () => {
  const sources = ['baseline', 'current', 'current', 'baseline', 'baseline', 'current'];
  const records = sources.map(source => ({ valid: true, scenario: 'exterior', fixture: { id: 'v1' },
    metadata: { source, gpu: 'off', experiment: 'off', diagnostic: false, applicationRevision: source === 'baseline' ? baselineRevision : 'candidate',
      harness: 'h', revision: 'harness-revision', fixtureVersion: 'v1', options: { preset: 'Medium', target: 'off', seconds: 60 }, cpu: 'CPU', os: 'OS', memoryBytes: 1 },
    before: { viewport: { width: 1920 }, context: { renderer: 'GPU' }, userAgent: 'browser', graphics: { preset: 'Medium' } },
    initial: { rules: {}, guards: [] }, cpu: { jsMs: source === 'baseline' ? 3 : 3.05 }, statistics: { p95: 10 } }));
  assert.equal(compareCapturedRuns(records).instrumentationOverheadPass, true);
  for (const r of records.filter(r => r.metadata.source === 'current')) {
    Object.assign(r.before.graphics, { targetFps: 0, overrides: {} });
  }
  assert.equal(compareCapturedRuns(records).instrumentationOverheadPass, true);
  records[1].before.graphics.targetFps = 30;
  assert.throws(() => compareCapturedRuns(records), /does not match/);
  records[1].before.graphics.targetFps = 0;
  records[1].before.graphics.overrides = { shadowSize: 0 };
  assert.throws(() => compareCapturedRuns(records), /does not match/);
  records[1].before.graphics.overrides = {};
  records[1].metadata.structure = 'cache';
  assert.throws(() => compareCapturedRuns(records), /does not match/);
  records[1].metadata.structure = 'off';
  records[1].before.viewport.width = 1280;
  assert.throws(() => compareCapturedRuns(records), /does not match/);
});
