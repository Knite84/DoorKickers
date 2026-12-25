// Benchmark-only aggregation of intervals between completed draws.
export function percentile(values, fraction) {
  if (!Number.isFinite(fraction) || fraction <= 0 || fraction > 1) throw new RangeError('Invalid percentile');
  if (!values.length) return null;
  if (values.some(value => !Number.isFinite(value) || value < 0)) throw new RangeError('Invalid sample');
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(fraction * sorted.length) - 1];
}

export function summarizeDraws(timestamps, target = 30) {
  if (![30, 60].includes(target)) throw new RangeError('Invalid target');
  if (timestamps.some(value => !Number.isFinite(value))) throw new RangeError('Invalid timestamp');
  const intervals = [];
  for (let i = 1; i < timestamps.length; i++) {
    const interval = timestamps[i] - timestamps[i - 1];
    if (!(interval > 0)) throw new RangeError('Timestamps must increase');
    intervals.push(interval);
  }
  const sum = intervals.reduce((total, value) => total + value, 0);
  const fps = intervals.length ? 1000 * intervals.length / sum : null;
  const p50 = percentile(intervals, 0.5), p95 = percentile(intervals, 0.95), p99 = percentile(intervals, 0.99);
  const over50 = intervals.filter(value => value > 50).length;
  const over100 = intervals.filter(value => value > 100).length;
  // This is only the numeric threshold; run duration, interruptions and scenario
  // validation must be checked by the caller before calling a run a pass.
  const thresholdPass = fps !== null && (target === 30
    ? fps >= 29.5 && p95 <= 36 && p99 <= 50.5 && over100 <= 1
    : fps >= 59 && p95 <= 18 && p99 <= 34 && over100 <= 1);
  return { intervals: intervals.length, fps, p50, p95, p99, over50, over100, thresholdPass };
}

// A median of per-run values, not a pooled percentile of frames.
export function medianRuns(values) {
  if (!values.length) return null;
  if (values.some(value => !Number.isFinite(value))) throw new RangeError('Invalid run value');
  const sorted = [...values].sort((a, b) => a - b), mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
