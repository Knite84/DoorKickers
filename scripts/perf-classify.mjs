// Suggest a bottleneck only from matched, stable experiments on one machine.
// GPU and CPU measurements overlap; they must never be added together.
export function classifyScaleExperiment({ baselineP95, scaledP95, budgetMs, simMs, submitMs, refreshLimited = false, baselineGpu, scaledGpu }) {
  if (![baselineP95, scaledP95, budgetMs, simMs, submitMs].every(Number.isFinite) || baselineP95 <= 0 || scaledP95 <= 0 || budgetMs <= 0 || simMs < 0 || submitMs < 0) throw new RangeError('Invalid classification measurements');
  if (refreshLimited) {
    if (!(Number.isFinite(baselineGpu) && baselineGpu > 0 && Number.isFinite(scaledGpu) && scaledGpu >= 0)) return { classification: 'mixed or unknown', reason: 'Refresh-limited without comparable GPU timing' };
    const improvement = (baselineGpu - scaledGpu) / baselineGpu;
    return { classification: improvement >= 0.15 ? 'pixel cost suggested' : 'mixed or unknown', basis: 'GPU time', improvement };
  }
  const improvement = (baselineP95 - scaledP95) / baselineP95;
  if (improvement >= 0.15) return { classification: 'pixel cost suggested', basis: 'p95 frame time', improvement };
  if (improvement < 0.05 && Math.max(simMs, submitMs) >= budgetMs * 0.5) return { classification: 'inspect CPU segment', basis: 'p95 frame time and individual CPU timing', improvement };
  return { classification: 'mixed or unknown', basis: 'p95 frame time', improvement };
}
