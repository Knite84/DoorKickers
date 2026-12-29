import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { comparePairedRuns, pairedRunPlan } from '../scripts/perf-comparison.mjs';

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
