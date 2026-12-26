import { test } from 'node:test';
import { deepStrictEqual, equal, throws } from 'node:assert/strict';
import { percentile, summarizeDraws, summarizeStructure, medianRuns } from '../scripts/perf-summary.mjs';

test('draw intervals, not callbacks, determine throughput and nearest-rank percentiles', () => {
  deepStrictEqual(summarizeDraws([0, 16, 50, 100]), { intervals: 3, fps: 30, p50: 34, p95: 50, p99: 50, over50: 0, over100: 0, thresholdPass: false });
  equal(percentile([], 0.95), null);
  equal(summarizeDraws([100]).fps, null);
  throws(() => summarizeDraws([1, 1]));
});

test('acceptance checks include all limits and count strict hitch thresholds', () => {
  const steady = Array.from({ length: 101 }, (_, index) => index * 1000 / 30);
  equal(summarizeDraws(steady).thresholdPass, true);
  const hitches = Array.from({ length: 101 }, (_, index) => index * 16);
  hitches[50] += 101;
  // Unordered timestamps must not silently produce a plausible report.
  throws(() => summarizeDraws(hitches));
  const bad = [0, 101, 202, ...Array.from({ length: 200 }, (_, i) => 202 + (i + 1) * 16)];
  equal(summarizeDraws(bad).over100, 2);
  equal(summarizeDraws(bad).thresholdPass, false);
  equal(medianRuns([7, 2, 4]), 4);
  equal(medianRuns([2, 4]), 3);
});

test('structural profile includes real zero-visit draws and rejects missing samples', () => {
  deepStrictEqual(summarizeStructure([{ ms: 0.9, wallVisits: 300, trimVisits: 50 }, { ms: 0.2, wallVisits: 0, trimVisits: 0 }, { ms: 0.1, wallVisits: 0, trimVisits: 0 }]), {
    draws: 3, medianMs: 0.2, p95Ms: 0.9, medianVisits: 0, totalWallVisits: 300, totalTrimVisits: 50, noVisitsDraws: 2,
  });
  throws(() => summarizeStructure([]), /Missing or invalid/);
  throws(() => summarizeStructure([null]), /Missing or invalid/);
  throws(() => summarizeStructure([{ ms: 0.1, wallVisits: 0, trimVisits: 0 }, undefined]), /Missing or invalid/);
  throws(() => summarizeStructure(Array(1)), /Missing or invalid/);
  throws(() => summarizeStructure([{ ms: 0.1, wallVisits: -3, trimVisits: 0 }]), /Missing or invalid/);
});
