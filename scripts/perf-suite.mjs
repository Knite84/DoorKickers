// Compare one or more fixed presets against the measurement-only revision.
// Raw captures and the ordered attempt log are immutable. Resume replays both.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { parsePerfOptions } from './perf-options.mjs';
import { createPerfOutput, writePerfFile } from './perf-output.mjs';
import { compareCapturedRuns, pairedRunPlan } from './perf-comparison.mjs';
import { baselineRevision } from './perf-baseline-source.mjs';
import { fixtures, fixtureVersion } from './perf-fixtures.mjs';

const fixed = ['Low', 'Medium', 'High'];
const encode = value => JSON.stringify(value, null, 2) + '\n';
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const pad = n => String(n).padStart(3, '0');

export function suiteOptions(argv, single = false) {
  const args = [...argv], resume = args.includes('--resume');
  if (resume) args.splice(args.indexOf('--resume'), 1);
  const options = parsePerfOptions(args);
  const { label, runs, seconds, target, preset, scenario } = options;
  if (!args.includes('--label') || label.length > 61) throw new Error('Supply --label with at most 61 characters');
  if (runs !== 3 || seconds < 60 || target !== 'off' || !fixed.includes(preset)) throw new Error('Use Low, Medium or High, target off, 3 runs and at least 60 seconds');
  if (single && scenario === 'all') throw new Error('Choose one scenario for perf-ab-check');
  const presets = single || args.includes('--preset') ? [preset] : fixed;
  const scenarios = scenario === 'all' ? Object.keys(fixtures) : [scenario];
  const groups = presets.flatMap(preset => scenarios.map(scenario => ({ ...options, preset, scenario })));
  return { resume, label, groups, single };
}

function verify(record, run, revision) {
  const m = record.metadata;
  if (!m || record.scenario !== run.options.scenario || m.source !== run.source || m.revision !== revision ||
      m.applicationRevision !== (run.source === 'baseline' ? baselineRevision : revision) ||
      !isDeepStrictEqual(m.options, run.options) || m.fixtureVersion !== fixtureVersion ||
      !isDeepStrictEqual(record.fixture, fixtures[record.scenario]) || m.gpu !== 'off' || m.experiment !== 'off' || (m.structure ?? 'off') !== 'off' || m.diagnostic !== false)
    throw new Error('Mismatched capture metadata for ' + run.options.label);
}

export async function runSuite({ resume, label, groups, single }, { resultsRoot, revision, machine, launch, log = console.log }) {
  const output = resume ? join(resultsRoot, label) : createPerfOutput(resultsRoot, label);
  const manifest = { version: 1, revision, baselineRevision, machine, groups, single };
  if (!resume) writePerfFile(output, 'suite.json', encode(manifest));
  else if (!existsSync(join(output, 'suite.json'))) throw new Error('No suite checkpoint found for ' + label);
  else if (!isDeepStrictEqual(read(join(output, 'suite.json')), manifest))
    throw new Error('Cannot resume with different options, machine or revision. Use a fresh label.');

  const files = readdirSync(output);
  const prior = files.filter(name => /^attempt-\d+\.json$/.test(name)).length;
  const reportFile = 'report-' + pad(1 + files.filter(name => /^report-\d+\.json$/.test(name)).length) + '.json';
  const report = { label, revision, baselineRevision, status: 'inconclusive', comparisons: [], attempts: [] };
  let completed = 0, total = groups.length * 6, elapsed = 0, launched = 0, environment;
  async function capture(options, slot, round, planned) {
    let retries = 0;
    for (;;) {
      const seq = report.attempts.length + 1, replay = seq <= prior;
      const name = 'attempt-' + pad(seq) + '.json';
      const runLabel = single && seq === slot + 1 ? planned.label : label + '-run-' + pad(seq);
      const run = { slot, round, source: planned.source, options: { ...options, label: runLabel, runs: 1 } };
      const folder = join(resultsRoot, runLabel);
      const file = join(folder, options.scenario + '-01.json');
      let exit;
      if (replay) {
        if (!isDeepStrictEqual(read(join(output, name)), run)) throw new Error('Attempt order mismatch at ' + name);
      } else {
        if (existsSync(folder)) throw new Error('Capture directory already exists: ' + folder);
        const seconds = launched ? elapsed / launched : options.seconds + 10;
        log(`[${completed + 1}/${total}] ${options.preset} ${options.scenario} ${planned.source} (about ${Math.ceil(seconds * (total - completed) / 60)} min remaining)`);
        writePerfFile(output, name, encode(run));
        const start = Date.now();
        exit = await launch(run);
        elapsed += (Date.now() - start) / 1000;
        launched++;
      }
      let record;
      try { record = read(file); }
      catch (error) {
        // A killed child may have left no file or only a partial JSON document.
        if (!(error instanceof SyntaxError || error.code === 'ENOENT')) throw error;
      }
      if (record) verify(record, run, revision);
      const reasons = record?.reasons ?? ['Missing or incomplete capture'];
      const valid = record?.valid === true;
      report.attempts.push({ label: runLabel, source: run.source, preset: options.preset, scenario: options.scenario,
        status: valid ? 'valid' : 'invalid', reasons, exit, fps: record?.statistics?.fps, p95: record?.statistics?.p95, jsMs: record?.cpu?.jsMs });
      if (valid) {
        if (!replay && exit?.code !== 0) throw new Error('Child failed after writing ' + runLabel + '. Verify browser shutdown before resuming.');
        const { context, userAgent } = record.before;
        const hardware = { renderer: context.renderer, userAgent, cpu: record.metadata.cpu, memory: record.metadata.memoryBytes, os: record.metadata.os };
        environment ??= hardware;
        if (!isDeepStrictEqual(hardware, environment)) throw new Error('Graphics hardware, browser or system changed during suite');
        completed++;
        delete record.frames;
        return record;
      }
      if (replay) continue;
      if (retries++ || !reasons.some(reason => /focus|visibility|resize/i.test(reason)))
        throw new Error('Stopped at ' + runLabel + ': ' + reasons.join(', '));
      log('Interrupted. Retrying this slot once. Keep Chrome focused.');
    }
  }

  try {
    for (const options of groups) {
      for (let round = 1; round <= 2; round++) {
        const records = [];
        for (const [slot, planned] of pairedRunPlan(label).entries()) records.push(await capture(options, slot, round, planned));
        const plan = records.map(({ metadata: m }) => ({ source: m.source, label: m.options.label }));
        const result = compareCapturedRuns(records);
        const status = result.unstable ? 'inconclusive' : result.exceedsFixedPresetRegression || !result.instrumentationOverheadPass ? 'failed' : 'passed';
        const summary = { options, round, plan, result, status, failures: [] };
        report.comparisons.push(summary);
        log(`${options.preset} ${options.scenario}: ${status}, p95 ${result.medianA.toFixed(2)} -> ${result.medianB.toFixed(2)} ms, JS ${result.baselineJs.toFixed(2)} -> ${result.currentJs.toFixed(2)} ms`);
        if (result.unstable && round === 1) { total += 6; continue; }
        if (single && !existsSync(join(output, 'comparison.json'))) writePerfFile(output, 'comparison.json', encode(summary));
        break;
      }
    }
    if (report.attempts.length < prior) throw new Error('Unexpected attempts after completed suite');
    const final = report.comparisons.filter(c => c.round === 2 || !c.result.unstable);
    report.status = final.some(c => c.status === 'failed') ? 'failed' : final.some(c => c.status === 'inconclusive') ? 'inconclusive' : 'passed';
  } catch (error) {
    report.error = error.message;
    log(error.message);
  } finally {
    writePerfFile(output, reportFile, encode(report));
    log('Suite ' + report.status + '. Report: ' + join(output, reportFile));
  }
  return report;
}
