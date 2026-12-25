import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { classifyScaleExperiment } from '../scripts/perf-classify.mjs';

test('classifies a matched reduction without combining CPU and GPU durations', () => {
  const base = { baselineP95: 40, scaledP95: 34, budgetMs: 33.333, simMs: 2, submitMs: 3 };
  assert.equal(classifyScaleExperiment(base).classification, 'pixel cost suggested');
  assert.equal(classifyScaleExperiment({ ...base, scaledP95: 39, simMs: 18 }).classification, 'inspect CPU segment');
  assert.equal(classifyScaleExperiment({ ...base, scaledP95: 39, simMs: 10, submitMs: 10 }).classification, 'mixed or unknown');
});

test('does not infer a bottleneck from refresh-limited frame times', () => {
  const base = { baselineP95: 16.7, scaledP95: 16.7, budgetMs: 16.667, simMs: 1, submitMs: 2, refreshLimited: true };
  assert.equal(classifyScaleExperiment(base).classification, 'mixed or unknown');
  assert.equal(classifyScaleExperiment({ ...base, baselineGpu: 10, scaledGpu: 8 }).classification, 'pixel cost suggested');
});
