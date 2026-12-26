import { medianRuns } from './perf-summary.mjs';
import { baselineRevision } from './perf-baseline-source.mjs';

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

// Validate metadata before comparing six raw captures. The caller still needs
// to control power, refresh rate and other conditions that the browser cannot read.
export function compareCapturedRuns(records) {
  const expected = ['baseline', 'current', 'current', 'baseline', 'baseline', 'current'];
  if (!Array.isArray(records) || records.length !== expected.length) throw new Error('Expected six captures in A/B, B/A, A/B order');
  // The original baseline predates overrides and adaptive resolution. Fill only
  // absent defaults, preserving any actual deviation for the signature check.
  const graphics = record => ({ targetFps: 0, overrides: {}, ...record.before.graphics });
  const signature = record => JSON.stringify({ scenario: record.scenario, fixture: record.fixture, harness: record.metadata.harness, harnessRevision: record.metadata.revision, fixtureVersion: record.metadata.fixtureVersion,
    preset: record.metadata.options.preset, target: record.metadata.options.target, seconds: record.metadata.options.seconds,
    experiment: record.metadata.experiment, gpu: record.metadata.gpu, cpu: record.metadata.cpu, os: record.metadata.os,
    memory: record.metadata.memoryBytes, viewport: record.before.viewport, context: record.before.context,
    browser: record.before.userAgent, graphics: graphics(record), rules: record.initial.rules, guards: record.initial.guards });
  const first = signature(records[0]);
  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    if (!record.valid || record.metadata.diagnostic || record.metadata.source !== expected[i] || record.metadata.gpu !== 'off' || record.metadata.experiment !== 'off' || (record.metadata.structure ?? 'off') !== 'off' || record.metadata.options.seconds < 60 || signature(record) !== first) throw new Error(`Capture ${i + 1} is invalid or does not match the comparison`);
    if (expected[i] === 'baseline' && record.metadata.applicationRevision !== baselineRevision) throw new Error(`Capture ${i + 1} is not the saved baseline`);
    if (expected[i] === 'current' && record.metadata.applicationRevision === baselineRevision) throw new Error(`Capture ${i + 1} is not a candidate revision`);
    if (!Number.isFinite(record.cpu?.jsMs) || !Number.isFinite(record.statistics?.p95)) throw new Error(`Capture ${i + 1} is missing timings`);
  }
  const result = comparePairedRuns(records.map((record, i) => ({ variant: expected[i] === 'baseline' ? 'A' : 'B', p95: record.statistics.p95 })));
  const baselineJs = medianRuns(records.filter((_, i) => expected[i] === 'baseline').map(record => record.cpu.jsMs));
  const currentJs = medianRuns(records.filter((_, i) => expected[i] === 'current').map(record => record.cpu.jsMs));
  return { ...result, baselineJs, currentJs,
    instrumentationOverheadPass: result.unstable ? null : currentJs - baselineJs <= Math.max(0.1, baselineJs * 0.02) + 1e-9 };
}
