// Run a matched A/B, B/A, A/B comparison without changing the working tree.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parsePerfOptions } from './perf-options.mjs';
import { createPerfOutput, writePerfFile } from './perf-output.mjs';
import { compareCapturedRuns, pairedRunPlan } from './perf-comparison.mjs';

const root = join(import.meta.dirname, '..'), resultsRoot = join(root, 'perf-results');
const options = parsePerfOptions(process.argv.slice(2));
if (options.scenario === 'all' || options.runs !== 3 || options.seconds < 60 || options.target !== 'off') throw new Error('Choose one scenario; use target off, at least 60 seconds, and the default run count.');
const plan = pairedRunPlan(options.label);
if (existsSync(join(resultsRoot, options.label)) || plan.some(run => existsSync(join(resultsRoot, run.label)))) throw new Error('A comparison or run label already exists; choose a fresh label.');
const output = createPerfOutput(resultsRoot, options.label), captures = [], failures = [];
for (const [index, run] of plan.entries()) {
  console.log(`\nComparison ${index + 1}/6: ${run.source}, ${options.scenario}, ${options.preset}`);
  const env = { ...process.env, DOOR_KICKERS_PERF_SOURCE: run.source, DOOR_KICKERS_PERF_GPU: 'off', DOOR_KICKERS_PERF_EXPERIMENT: 'off' };
  delete env.DOOR_KICKERS_PERF_DIAGNOSTIC;
  const args = [join(root, 'scripts', 'perf-check.mjs'), '--preset', options.preset, '--target', 'off', '--scenario', options.scenario,
    '--runs', '1', '--seconds', String(options.seconds), '--label', run.label];
  const exit = await new Promise(resolve => {
    const child = spawn(process.execPath, args, { cwd: root, env, stdio: 'inherit' });
    child.once('error', error => resolve({ error: error.message }));
    child.once('exit', (code, signal) => resolve({ code, signal }));
  });
  const file = join(resultsRoot, run.label, `${options.scenario}-01.json`);
  if (exit.code !== 0 || !existsSync(file)) failures.push({ run, exit });
  if (existsSync(file)) captures.push(JSON.parse(readFileSync(file, 'utf8')));
}
let result = null;
try { if (!failures.length) result = compareCapturedRuns(captures); }
catch (error) { failures.push({ error: error.message }); }
writePerfFile(output, 'comparison.json', JSON.stringify({ options, plan, result, failures }, null, 2) + '\n');
if (failures.length || result?.unstable) {
  console.error('Comparison inconclusive; inspect comparison.json and the individual raw runs.');
  process.exitCode = 1;
} else {
  console.log(`\nMedian p95: baseline ${result.medianA.toFixed(2)} ms, candidate ${result.medianB.toFixed(2)} ms.`);
  console.log(`Median JS: baseline ${result.baselineJs.toFixed(2)} ms, candidate ${result.currentJs.toFixed(2)} ms; overhead gate ${result.instrumentationOverheadPass ? 'passed' : 'failed'}.`);
  if (!result.instrumentationOverheadPass || result.exceedsFixedPresetRegression) process.exitCode = 1;
}
