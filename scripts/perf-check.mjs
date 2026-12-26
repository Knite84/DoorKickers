// Local performance capture. No controls in this file are part of the shipped client.
import { mkdtempSync, rmSync } from 'node:fs';
import { cpus, freemem, platform, release, tmpdir, totalmem } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createServer } from 'vite';
import { openChrome, sleep } from './score/chrome.mjs';
import { missionsAt } from '../src/missions.js';
import { defaults } from '../src/rules.js';
import { fixtureVersion, fixtures } from './perf-fixtures.mjs';
import { parsePerfOptions, perfDiagnosticReason } from './perf-options.mjs';
import { createPerfOutput, writePerfFile } from './perf-output.mjs';
import { perfServerPlugin } from './perf-server-plugin.mjs';
import { summarizeDraws, summarizeStructure, medianRuns } from './perf-summary.mjs';
import { adaptiveSizes, validateCapture, validateSweep, warmupDamageChanged, isSoftwareOrUnknownRenderer } from './perf-validation.mjs';
import { baselineDependencyAliases, baselineRevision, createBaselineSource } from './perf-baseline-source.mjs';

const options = parsePerfOptions(process.argv.slice(2));
const experiment = process.env.DOOR_KICKERS_PERF_EXPERIMENT ?? 'off';
if (!['off', 'scale70', 'shadows-off'].includes(experiment)) throw new Error('Invalid performance experiment');
const structureChoice = process.env.DOOR_KICKERS_PERF_STRUCTURE ?? 'off';
const structure = structureChoice === '1' ? 'measure' : structureChoice === '0' ? 'off' : structureChoice;
if (!['off', 'measure', 'cache', 'validate'].includes(structure)) throw new Error('Invalid structural display profiling mode');
const dpr = Number(process.env.DOOR_KICKERS_PERF_DPR ?? 1);
if (![1, 2].includes(dpr)) throw new Error('Use DPR 1 or 2');
const targetFps = options.target === 'off' ? 0 : Number(options.target);
const source = process.env.DOOR_KICKERS_PERF_SOURCE ?? 'current';
if (source === 'baseline' && (targetFps || options.preset === 'Performance' || experiment !== 'off')) throw new Error('The saved baseline only supports original fixed presets without experiments.');
if (targetFps && experiment !== 'off') throw new Error('Run classification experiments at fixed resolution.');
const gpu = process.env.DOOR_KICKERS_PERF_GPU ?? 'on';
if (!['current', 'baseline'].includes(source) || !['on', 'off'].includes(gpu)) throw new Error('Invalid source or GPU timing choice');
if (source === 'baseline' && gpu !== 'off') throw new Error('The saved baseline requires GPU timing off for matched instrumentation.');
if (source === 'baseline' && ['cache', 'validate'].includes(structure)) throw new Error('Structural cache experiments use the current source only.');
if (structure !== 'off' && (targetFps || experiment !== 'off')) throw new Error('Profile structural display at a fixed preset without other experiments.');
// Explicitly marked diagnostics can exercise the workflow and visibility
// validation. They are always invalid as performance benchmark results.
const diagnostic = process.env.DOOR_KICKERS_PERF_DIAGNOSTIC === '1';
const diagnosticReason = perfDiagnosticReason(options, { diagnostic, structure });
const root = join(import.meta.dirname, '..');
if (!diagnostic) {
  const measurementFiles = ['package.json', 'scripts/score/chrome.mjs', 'scripts/score/close-chrome.mjs', 'scripts/perf-suite.mjs', 'scripts/perf-suite-cli.mjs', 'scripts/perf-ab-check.mjs', 'scripts/perf-baseline-source.mjs', 'scripts/perf-check.mjs', 'scripts/perf-classify.mjs', 'scripts/perf-comparison.mjs', 'scripts/perf-driver.mjs', 'scripts/perf-experiment.mjs', 'scripts/perf-fixtures.mjs', 'scripts/perf-options.mjs', 'scripts/perf-output.mjs', 'scripts/perf-schedule.mjs', 'scripts/perf-server-plugin.mjs', 'scripts/perf-structure-cache.mjs', 'scripts/perf-structure-check.mjs', 'scripts/perf-summary.mjs', 'scripts/perf-transform.mjs', 'scripts/perf-validation.mjs'];
  try {
    execFileSync('git', ['ls-files', '--error-unmatch', '--', ...measurementFiles], { cwd: root, stdio: 'ignore' });
    const changed = execFileSync('git', ['status', '--porcelain', '--', ...measurementFiles], { cwd: root, encoding: 'utf8' }).trim();
    if (changed) throw new Error('Measurement files have uncommitted changes.');
    if (execFileSync('git', ['status', '--porcelain', '--', 'src'], { cwd: root, encoding: 'utf8' }).trim()) throw new Error('Application files have uncommitted changes.');
  } catch { throw new Error('Commit the measurement harness and application changes before collecting matched runs.'); }
}
const out = createPerfOutput(join(root, 'perf-results'), options.label);
const profile = mkdtempSync(join(tmpdir(), 'game-perf-check-'));
const scenarios = options.scenario === 'all' ? Object.keys(fixtures) : [options.scenario];
const revision = (() => { try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(); } catch { return 'unknown'; } })();
const dirty = (() => { try { return Boolean(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim()); } catch { return null; } })();
const metadata = { dpr, harness: 'perf-check-v0', fixtureVersion, revision, applicationRevision: source === 'baseline' ? baselineRevision : revision, source, gpu, dirty, diagnostic, experiment, structure, options, os: `${platform()} ${release()}`, cpu: cpus()[0]?.model ?? 'unknown',
  memoryBytes: totalmem(), freeMemoryBytes: freemem(), driver: 'unknown', power: 'unknown', displayRefresh: 'unknown', started: new Date().toISOString() };
const summary = [];
const placements = new Map();
let server, chrome, baselineSource;
try {
  if (source === 'baseline') baselineSource = createBaselineSource(root);
  const sourceRoot = baselineSource?.source ?? root;
  server = await createServer({ root: sourceRoot, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: baselineDependencyAliases(root) }, plugins: [perfServerPlugin({ experiment, gpu: gpu === 'on', baseline: source === 'baseline', sharedScriptRoot: root, structure })],
    server: { host: '127.0.0.1', port: 5193, strictPort: true, watch: null, fs: { allow: [sourceRoot, root] } } });
  await server.listen();
  chrome = await openChrome(profile, { headless: false });
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: dpr, mobile: false });
  const click = async selector => {
    await chrome.until(`!!document.querySelector(${JSON.stringify(selector)})`, selector);
    await chrome.run(`document.querySelector(${JSON.stringify(selector)}).click()`);
    await sleep(100);
  };
  for (const scenario of scenarios) for (let number = 1; number <= options.runs; number++) {
    const fixture = fixtures[scenario], id = `${scenario}-${String(number).padStart(2, '0')}`;
    const record = { id, scenario, fixture, metadata, valid: false, reasons: diagnosticReason ? [diagnosticReason] : [], frames: [], actions: null };
    const errorStart = chrome.errors.length;
    let registration;
    try {
      const rules = { ...defaults, guardCount: 8, missionSeed: 12345, invulnerable: true, weather: fixture.weather, timeOfDay: fixture.timeOfDay };
      const storage = `localStorage.clear(); localStorage.setItem('stealth-rules-v1', ${JSON.stringify(JSON.stringify(rules))}); localStorage.setItem('stealth-graphics-v1', ${JSON.stringify(JSON.stringify({ preset: options.preset, targetFps, showStats: false, exposure: 1.2 }))});`;
      registration = await chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: storage });
      const cold = performance.now();
      await chrome.send('Page.navigate', { url: server.resolvedUrls.local[0] });
      await chrome.send('Page.bringToFront');
      await chrome.until('!!window.perfGame && !!document.querySelector("[data-screen=buildings], [data-screen=menu]")', 'the first screen');
      await chrome.run('document.querySelector("[data-screen=menu] [data-action=start]")?.click()');   // older revisions open on a title screen
      await click(`[data-building="${fixture.map}"]`);
      if (missionsAt(fixture.map).length) await click('[data-mission="custom"]');
      await click('[data-screen=setup] [data-action=briefing]'); await click('[data-action=planning]'); await click('#kit-menu[open] #kit-deploy');
      await chrome.until('window.perfGame.ready', 'active mission and completed light capture');
      await chrome.until('window.perfCapture.getFirstPlayable() !== null', 'first playable draw');
      // This is a deployment-ready proxy, not yet a verified first-playable-frame timer.
      record.deploymentReadyMs = performance.now() - cold;
      record.firstPlayableSinceNavigationMs = await chrome.run('window.perfCapture.getFirstPlayable()');
      record.initial = await chrome.run('window.perfCapture.getInitial()');
      const placement = JSON.stringify(record.initial?.guards ?? null);
      if (!placements.has(scenario)) placements.set(scenario, placement);
      else if (placements.get(scenario) !== placement) record.reasons.push('Initial guard placements drifted between runs');
      await chrome.run(`window.perfGame.place(${JSON.stringify(fixture)})`);
      record.beforeWarmup = await chrome.run('window.perfGame.inspect()');
      await sleep(10000);
      record.before = await chrome.run('window.perfGame.inspect()');
      const actual = record.before, view = actual.viewport;
      if (actual.map !== fixture.mapId || actual.status !== 'active' || actual.guards !== 8) record.reasons.push('Unexpected map, status or guard count');
      if (actual.rules.weather !== fixture.weather || actual.timeOfDay !== fixture.timeOfDay || actual.rules.missionSeed !== 12345 || !actual.rules.invulnerable) record.reasons.push('Unexpected mission settings');
      if (!record.initial || record.initial.guards.length !== 8 || record.initial.rules.missionSeed !== 12345) record.reasons.push('Missing initial deployment snapshot');
      if (actual.inventory.equipped !== 'rifle' || actual.inventory.weapons?.rifle?.model !== 'm4urgi') record.reasons.push('Unexpected loadout');
      const preset = { Performance: { scale: 0.65, antialias: false }, Low: { scale: 0.65, antialias: false }, Medium: { scale: 0.85, antialias: true }, High: { scale: 1, antialias: true } }[options.preset];
      const ceiling = options.preset === 'Performance' ? Math.min(1280 / view.canvasWidth, 720 / view.canvasHeight) : Infinity;
      const effectiveScale = Math.min(ceiling, dpr * preset.scale * (experiment === 'scale70' ? 0.7 : 1));
      const width = Math.floor(view.canvasWidth * effectiveScale), height = Math.floor(view.canvasHeight * effectiveScale);
      const sizes = targetFps ? adaptiveSizes(view.canvasWidth, view.canvasHeight, effectiveScale) : null;
      const expected = sizes ? sizes.has(view.bufferWidth + 'x' + view.bufferHeight) : view.bufferWidth === width && view.bufferHeight === height;
      if (actual.graphics.preset !== options.preset || (actual.graphics.targetFps ?? 0) !== targetFps || actual.context?.antialias !== preset.antialias || !expected) record.reasons.push('Applied graphics settings or buffer differ from the requested preset');
      const shadowOn = experiment !== 'shadows-off' && options.preset !== 'Performance';
      if (actual.shadows?.enabled !== shadowOn || actual.shadows?.sunCasts !== shadowOn) record.reasons.push('Sun shadow mode did not match the experiment');
      if (!record.initial?.damage || warmupDamageChanged(record.initial.damage, record.beforeWarmup.damage)) record.reasons.push('Damage occurred before warmup or the initial damage snapshot is missing');
      if (warmupDamageChanged(record.beforeWarmup.damage, actual.damage)) record.reasons.push('Damage occurred during warmup');
      if (actual.blocked || Math.abs(actual.support - actual.y) > 0.15 || Math.hypot(actual.player[0] - fixture.player[0], actual.player[1] - fixture.player[1], actual.y - fixture.y) > 0.05) record.reasons.push('Fixture is blocked, unsupported or moved');
      if (view.width !== 1920 || view.height !== 1080 || view.dpr !== dpr || view.canvasWidth !== 1920 || view.canvasHeight !== 1080) record.reasons.push('Unexpected CSS viewport or DPR');
      if (!actual.focus || actual.hidden) record.reasons.push('Page was not focused and visible');
      if (isSoftwareOrUnknownRenderer(actual.context?.renderer)) record.reasons.push('Software or unknown graphics renderer: diagnostic only');
      // Capture the buffer and begin recording in one JS task. Auto mode can
      // legitimately resize between the earlier inspection and this point.
      record.captureStartViewport = await chrome.run(`(() => { const viewport = window.perfGame.inspect().viewport; window.perfCapture.start(${JSON.stringify(fixture)}); return viewport; })()`);
      const startView = record.captureStartViewport;
      if (startView.width !== view.width || startView.height !== view.height || startView.dpr !== view.dpr || startView.canvasWidth !== view.canvasWidth || startView.canvasHeight !== view.canvasHeight) record.reasons.push('Viewport changed before capture');
      if (sizes ? !sizes.has(startView.bufferWidth + 'x' + startView.bufferHeight) : startView.bufferWidth !== width || startView.bufferHeight !== height) record.reasons.push('Unexpected buffer at capture start');
      await sleep(options.seconds * 1000 + 250);
      record.frames = await chrome.run('window.perfCapture.stop()');
      record.actions = await chrome.run('window.perfCapture.getActions()');
      record.interruptions = await chrome.run('window.perfCapture.getInterruptions()');
      record.after = await chrome.run('window.perfGame.inspect()');
      record.reasons.push(...validateCapture(record.frames, { durationMs: options.seconds * 1000, width: startView.bufferWidth, height: startView.bufferHeight, sizes }));
      if (fixture.action === 'sweep') record.reasons.push(...validateSweep(record.frames, fixture));
      if (record.after.viewport.width !== view.width || record.after.viewport.height !== view.height || record.after.viewport.dpr !== view.dpr) record.reasons.push('Viewport changed');
      if (record.frames.some(frame => frame.viewport?.[0] !== view.width || frame.viewport?.[1] !== view.height || frame.viewport?.[2] !== view.dpr)) record.reasons.push('Viewport changed during capture');
      if (record.frames.some(frame => !frame.player || Math.hypot(frame.player[0] - fixture.player[0], frame.player[1] - fixture.player[1], frame.player[2] - fixture.y) > 0.05)) record.reasons.push('Player moved during capture');
      if (record.interruptions.length) record.reasons.push('Focus, visibility or resize event interrupted the run');
      if (Math.hypot(record.after.player[0] - fixture.player[0], record.after.player[1] - fixture.player[1], record.after.y - fixture.y) > 0.05) record.reasons.push('Player moved during capture');
      record.reasons.push(...(record.actions?.problems ?? []), ...chrome.errors.slice(errorStart));
      if (fixture.action === 'breach' && record.actions?.events.filter(event => event.type === 'burst').length !== 3) record.reasons.push('Three breach events were not completed');
      const draws = record.frames.filter(frame => frame.drawn);
      record.statistics = summarizeDraws(draws.map(frame => frame.elapsed), targetFps || 30);
      record.adjustments = draws.filter(frame => frame.render.adjustment).map(frame => ({ elapsed: frame.elapsed, ...frame.render.adjustment }));
      record.cpu = { simMs: medianRuns(draws.map(frame => frame.sim)), submitMs: medianRuns(draws.map(frame => frame.submit)),
        otherMs: medianRuns(draws.map(frame => frame.other)), jsMs: medianRuns(draws.map(frame => frame.js)), lostMs: record.frames.reduce((sum, frame) => sum + frame.lostMs, 0) };
      if (structure !== 'off') record.structure = summarizeStructure(draws.map(frame => frame.render?.structure));
      record.render = { width: startView.bufferWidth, height: startView.bufferHeight, calls: medianRuns(draws.map(frame => frame.render.calls)), triangles: medianRuns(draws.map(frame => frame.render.triangles)) };
      if (draws.length) {
        const dimensions = draws.map(({ render: { width, height } }) => ({ width, height }));
        record.render.min = dimensions.reduce((a, b) => a.width <= b.width ? a : b);
        record.render.max = dimensions.reduce((a, b) => a.width >= b.width ? a : b);
      }
      record.valid = record.reasons.length === 0;
      // Diagnostic runs and isolated runs cannot satisfy the full acceptance gate.
      record.pass = record.valid && options.seconds >= 60 && options.runs >= 3 ? record.statistics.thresholdPass : null;
      record.gpuMs = medianRuns(draws.map(frame => frame.gpuMs).filter(Number.isFinite));
      record.notes = [...(record.gpuMs === null ? ['GPU timing unavailable'] : []), 'First-playable time includes automated menu navigation'];
    } catch (error) {
      record.reasons.push(error.stack ?? String(error));
      try {
        record.frames = await chrome.run('window.perfCapture.stop()') ?? [];
        record.actions = await chrome.run('window.perfCapture.getActions()');
        record.interruptions = await chrome.run('window.perfCapture.getInterruptions()');
      } catch { /* The page may not have started. */ }
    } finally {
      if (registration) await chrome.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: registration.identifier }).catch(() => {});
      writePerfFile(out, `${id}.json`, JSON.stringify(record, null, 2) + '\n');
      const size = value => value ? value.width + 'x' + value.height : '';
      summary.push({ id, minBuffer: size(record.render?.min), maxBuffer: size(record.render?.max), changes: record.adjustments?.length, valid: record.valid, pass: record.pass, status: !record.valid ? 'invalid' : record.pass == null ? 'valid' : record.pass ? 'passed' : 'failed', buffer: record.render ? `${record.render.width}x${record.render.height}` : '', fps: record.statistics?.fps ?? null,
        p50: record.statistics?.p50 ?? null, p95: record.statistics?.p95 ?? null, p99: record.statistics?.p99 ?? null, over100: record.statistics?.over100 ?? null,
        simMs: record.cpu?.simMs ?? null, submitMs: record.cpu?.submitMs ?? null, otherMs: record.cpu?.otherMs ?? null, jsMs: record.cpu?.jsMs ?? null, gpuMs: record.gpuMs ?? null,
        calls: record.render?.calls ?? null, triangles: record.render?.triangles ?? null, lostMs: record.cpu?.lostMs ?? null, reasons: record.reasons.join('; '),
        structureMs: record.structure?.medianMs ?? null, structureP95Ms: record.structure?.p95Ms ?? null, structureVisits: record.structure?.medianVisits ?? null,
        structureWallVisits: record.structure?.totalWallVisits ?? null, structureTrimVisits: record.structure?.totalTrimVisits ?? null, structureNoVisits: record.structure?.noVisitsDraws ?? null });
      console.log(`${record.valid ? 'CAPTURED' : 'INVALID'} ${id}${record.reasons.length ? ': ' + record.reasons.join('; ') : ''}`);
    }
  }
} finally {
  try {
    const csvValue = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const columns = ['id', 'valid', 'pass', 'buffer', 'fps', 'p50', 'p95', 'p99', 'over100', 'simMs', 'submitMs', 'otherMs', 'jsMs', 'gpuMs', 'calls', 'triangles', 'lostMs', 'reasons', 'status', 'minBuffer', 'maxBuffer', 'changes', 'structureMs', 'structureP95Ms', 'structureVisits', 'structureWallVisits', 'structureTrimVisits', 'structureNoVisits'];
    writePerfFile(out, 'summary.csv', columns.join(',') + '\n' + summary.map(row => columns.map(column => csvValue(row[column])).join(',')).join('\n') + '\n');
    const medians = Object.fromEntries(scenarios.map(scenario => {
      const allRuns = summary.filter(row => row.id.startsWith(`${scenario}-`)), runs = allRuns.filter(row => row.valid), p95 = medianRuns(runs.map(run => run.p95));
      const spread = runs.length >= 2 && p95 > 0 ? (Math.max(...runs.map(run => run.p95)) - Math.min(...runs.map(run => run.p95))) / p95 : null;
      return [scenario, { validRuns: runs.length, fps: medianRuns(runs.map(run => run.fps)), p95, p95Spread: spread,
        ...(structure !== 'off' ? { structureMs: medianRuns(runs.map(run => run.structureMs)), structureP95Ms: medianRuns(runs.map(run => run.structureP95Ms)), structureVisits: medianRuns(runs.map(run => run.structureVisits)) } : {}),
        unstable: spread !== null && spread > 0.1, allPass: allRuns.length >= 3 && allRuns.every(run => run.pass) && !(spread > 0.1) }];
    }));
    writePerfFile(out, 'metadata.json', JSON.stringify({ ...metadata, medians }, null, 2) + '\n');
  } finally {
    try { await chrome?.close(); } finally {
      try { await server?.close(); } finally {
        try { baselineSource?.dispose(); } finally { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
      }
    }
  }
}
if (summary.some(run => !run.valid)) process.exitCode = 1;
