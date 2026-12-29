import { medianRuns } from './perf-summary.mjs';

export function pairedRunPlan(label) {
  if (typeof label !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,60}$/.test(label)) throw new Error('Invalid comparison label');
  return ['baseline', 'current', 'current', 'baseline', 'baseline', 'current'].map((source, index) => ({ source, label: `${label}-${String(index + 1).padStart(2, '0')}` }));
}

// The caller must also verify matching hardware, scene, fixture and settings.
// Runs are kept separate; percentiles are never pooled across runs.
export function comparePairedRuns(runs) {
  const order = ['A', 'B', 'B', 'A', 'A', 'B'];
  if (!Array.isArray(runs) || runs.length !== order.length || runs.some((run, i) => run.variant !== order[i] || !Number.isFinite(run.p95) || run.p95 <= 0)) throw new Error('Expected six valid p95 values in A/B, B/A, A/B order');
  const a = runs.filter(run => run.variant === 'A').map(run => run.p95);
  const b = runs.filter(run => run.variant === 'B').map(run => run.p95);
  const medianA = medianRuns(a), medianB = medianRuns(b);
  const spreadA = (Math.max(...a) - Math.min(...a)) / medianA;
  const spreadB = (Math.max(...b) - Math.min(...b)) / medianB;
  const unstable = spreadA > 0.1 + 1e-12 || spreadB > 0.1 + 1e-12;
  return { medianA, medianB, spreadA, spreadB, unstable,
    improvementFraction: unstable ? null : (medianA - medianB) / medianA,
    exceedsFixedPresetRegression: unstable ? null : medianB - medianA > Math.max(1, 0.05 * medianA) + 1e-9 };
}
