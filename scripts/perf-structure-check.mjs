// Phase 4: compare the original visibility loops with the benchmark-only cache.
// Run on one fixed preset/scene, on the same machine, with Chrome kept focused.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { parsePerfOptions } from './perf-options.mjs';
import { fixtures, fixtureVersion } from './perf-fixtures.mjs';
import { pairedRunPlan, comparePairedRuns } from './perf-comparison.mjs';
import { medianRuns } from './perf-summary.mjs';
import { createPerfOutput, writePerfFile } from './perf-output.mjs';

const root = join(import.meta.dirname, '..');
const encode = value => JSON.stringify(value, null, 2) + '\n';
const modes = ['measure', 'cache', 'cache', 'measure', 'measure', 'cache'];

export function structureOptions(args) {
  const options = parsePerfOptions(args);
  if (!args.includes('--label') || options.label.length > 61 || options.scenario === 'all')
    throw new Error('Choose one --scenario and a fresh --label of at most 61 characters');
  if (options.target !== 'off' || options.seconds !== 60 || options.runs !== 3)
    throw new Error('Use a fixed preset, 60 seconds and three runs per mode');
  return options;
}

const planFor = options => pairedRunPlan(options.label).map(({ label }, index) => ({
  mode: modes[index], options: { ...options, label, runs: 1 },
}));

// Only compare fields that should be invariant across the fresh browser sessions.
const signature = r => ({
  harness: r.metadata.harness, revision: r.metadata.revision, fixtureVersion: r.metadata.fixtureVersion,
  os: r.metadata.os, cpu: r.metadata.cpu, memory: r.metadata.memoryBytes, driver: r.metadata.driver,
  power: r.metadata.power, displayRefresh: r.metadata.displayRefresh, viewport: r.before?.viewport,
  captureStartViewport: r.captureStartViewport, context: r.before?.context, browser: r.before?.userAgent,
  graphics: r.before?.graphics, shadows: r.before?.shadows, initial: r.initial, buffer: r.render && [r.render.width, r.render.height],
});

function verifyCapture(record, run, revision, reference) {
  const m = record.metadata, s = record.structure;
  if (!record.valid) throw new Error('Invalid capture: ' + (record.reasons?.join('; ') || 'unknown reason'));
  if (!m || m.structure !== run.mode || m.source !== 'current' || m.revision !== revision || m.applicationRevision !== revision ||
      m.gpu !== 'off' || m.experiment !== 'off' || m.diagnostic !== false || m.dpr !== 1 ||
      m.fixtureVersion !== fixtureVersion || !isDeepStrictEqual(m.options, run.options) ||
      record.scenario !== run.options.scenario || !isDeepStrictEqual(record.fixture, fixtures[record.scenario]) ||
      !record.before?.context?.renderer || !record.before?.viewport || !record.before?.graphics || !record.initial ||
      !record.captureStartViewport || !record.render || (reference && !isDeepStrictEqual(signature(record), signature(reference))))
    throw new Error('Mismatched capture metadata for ' + run.options.label);
  const nonnegative = n => Number.isFinite(n) && n >= 0;
  const integer = n => Number.isSafeInteger(n) && n >= 0;
  if (!s || !integer(s.draws) || !s.draws || !nonnegative(s.medianMs) || !nonnegative(s.p95Ms) || !nonnegative(s.medianVisits) ||
      !integer(s.totalWallVisits) || !integer(s.totalTrimVisits) || !integer(s.noVisitsDraws) || s.noVisitsDraws > s.draws ||
      (run.mode === 'measure' && (!s.medianVisits || s.noVisitsDraws !== 0)) ||
      !nonnegative(record.statistics?.p95) || !record.statistics.p95 || !nonnegative(record.statistics?.fps) || !record.statistics.fps)
    throw new Error('Missing or invalid structural performance samples for ' + run.options.label);
}

// Compare medians of independent runs, not a single pooled distribution.
export function compareStructureRuns(records, options, revision) {
  if (!Array.isArray(records) || records.length !== modes.length) throw new Error('Expected six captures in A/B, B/A, A/B order');
  const plan = planFor(options);
  records.forEach((record, i) => verifyCapture(record, plan[i], revision, records[0]));
  const frame = comparePairedRuns(records.map((r, i) => ({ variant: modes[i] === 'measure' ? 'A' : 'B', p95: r.statistics.p95 })));
  const summary = mode => {
    const runs = records.filter(r => r.metadata.structure === mode);
    const median = get => medianRuns(runs.map(get));
    const medians = runs.map(r => r.structure.medianMs), medianMs = medianRuns(medians);
    const spread = Math.max(...medians) - Math.min(...medians);
    const spreadFraction = medianMs > 0 ? spread / medianMs : null;
    const unstable = medianMs > 0 ? spreadFraction > 0.1 + 1e-12 : spread > 0;
    return { medianMs, spreadMs: spread, spreadFraction, unstable, p95Ms: median(r => r.structure.p95Ms),
      medianVisits: median(r => r.structure.medianVisits), noVisitsFraction: median(r => r.structure.noVisitsDraws / r.structure.draws),
      fps: median(r => r.statistics.fps) };
  };
  const measure = summary('measure'), cache = summary('cache');
  const savedMs = measure.medianMs - cache.medianMs;
  const savedFraction = measure.medianMs > 0 ? savedMs / measure.medianMs : null;
  const segmentPass = savedFraction === null || measure.unstable || cache.unstable ? null : savedMs >= 0.2 - 1e-9 && savedFraction >= 0.10 - 1e-9;
  // The p95 alternative requires a slow large scene. Use the primary 30 FPS
  // target as a conservative qualification; refresh-limited runs do not qualify.
  const slowLargeScene = options.scenario !== 'control' && (measure.fps < 29.5 || frame.medianA > 36);
  const p95ImprovementPass = frame.improvementFraction !== null && frame.improvementFraction >= 0.05 - 1e-9;
  const timingGatePass = frame.unstable ? null : frame.exceedsFixedPresetRegression ? false :
    slowLargeScene && p95ImprovementPass ? true : segmentPass;
  return { measure, cache, savedMs, savedFraction, frame, segmentPass, slowLargeScene, p95ImprovementPass, timingGatePass };
}

export async function runStructureCheck(options, { resultsRoot, revision, launch, log = console.log }) {
  const plan = planFor(options), output = createPerfOutput(resultsRoot, options.label);
  const report = { revision, options, plan, attempts: [], status: 'inconclusive', result: null,
    note: 'First capture measures the original loops; subsequent captures alternate with the benchmark-only candidate. This is a timing gate only, not production promotion. Visibility validation, gameplay/visual equivalence and all-scenario fixed-preset regression checks remain separate.' };
  writePerfFile(output, 'plan.json', encode({ revision, options, plan }));
  try {
    for (const run of plan) if (existsSync(join(resultsRoot, run.options.label)))
      throw new Error('Capture directory already exists: ' + run.options.label);
    const records = [];
    for (const run of plan) {
      const label = run.options.label;
      const attempt = { label, mode: run.mode, status: 'invalid' };
      report.attempts.push(attempt);
      log(`[${records.length + 1}/6] ${options.preset} ${options.scenario}: ${run.mode}`);
      attempt.exit = await launch(run);
      let record;
      try { record = JSON.parse(readFileSync(join(resultsRoot, label, options.scenario + '-01.json'), 'utf8')); }
      catch (error) { throw new Error('Missing or incomplete capture ' + label + ': ' + error.message); }
      attempt.reasons = record.reasons;
      verifyCapture(record, run, revision, records[0]);
      if (attempt.exit?.code !== 0) throw new Error('Child failed after writing ' + label + '; verify browser shutdown');
      attempt.status = 'valid';
      attempt.structure = record.structure;
      attempt.p95 = record.statistics.p95;
      delete record.frames; // all raw captures remain on disk
      records.push(record);
    }
    report.result = compareStructureRuns(records, options, revision);
    report.status = report.result.timingGatePass === null ? 'inconclusive' : report.result.timingGatePass ? 'timing-passed' : 'timing-failed';
    const { measure, cache, frame } = report.result;
    log(`Structural median ${measure.medianMs.toFixed(3)} -> ${cache.medianMs.toFixed(3)} ms; frame p95 ${frame.medianA.toFixed(2)} -> ${frame.medianB.toFixed(2)} ms; ${report.status}`);
  } catch (error) {
    report.error = error.message;
    log(report.error);
  } finally {
    writePerfFile(output, 'report.json', encode(report));
    log('Report: ' + join(output, 'report.json'));
  }
  return report;
}

function launch({ mode, options }) {
  const env = { ...process.env, DOOR_KICKERS_PERF_DPR: '1', DOOR_KICKERS_PERF_SOURCE: 'current',
    DOOR_KICKERS_PERF_GPU: 'off', DOOR_KICKERS_PERF_EXPERIMENT: 'off', DOOR_KICKERS_PERF_STRUCTURE: mode };
  delete env.DOOR_KICKERS_PERF_DIAGNOSTIC;
  const args = Object.entries(options).flatMap(([key, value]) => ['--' + key, String(value)]);
  return new Promise(resolve => {
    const child = spawn(process.execPath, [join(root, 'scripts', 'perf-check.mjs'), ...args], { cwd: root, env, stdio: 'inherit' });
    child.once('error', error => resolve({ error: error.message }));
    child.once('exit', (code, signal) => resolve({ code, signal }));
  });
}

if (import.meta.main ?? (import.meta.url === pathToFileURL(process.argv[1]).href)) {
  try {
    const options = structureOptions(process.argv.slice(2));
    const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    const report = await runStructureCheck(options, { revision, resultsRoot: join(root, 'perf-results'), launch });
    if (report.status !== 'timing-passed') process.exitCode = 1;
  } catch (error) {
    console.error(error.code === 'EEXIST' ? 'Benchmark label in use. Choose a fresh label.' : error.message);
    process.exitCode = 1;
  }
}
