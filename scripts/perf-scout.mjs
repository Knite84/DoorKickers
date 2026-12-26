// Diagnostic fixture discovery only. These pictures are not benchmark results.
// Runs the real custom mission in an isolated profile and records candidate poses.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { openChrome, sleep } from './score/chrome.mjs';
import { createPerfOutput, writePerfFile } from './perf-output.mjs';
import { instrumentMain } from './perf-transform.mjs';
import { fixtures } from './perf-fixtures.mjs';
import { validateCapture, validateSweep, warmupDamageChanged } from './perf-validation.mjs';
import { defaults } from '../src/rules.js';
import { missionsAt } from '../src/missions.js';

const args = process.argv.slice(2);
if (args.length < 2 || args[0] !== '--label' || args.slice(2).some(flag => !['--visible', '--breach-test', '--sweep-test', '--warmup-test'].includes(flag)) || new Set(args.slice(2)).size !== args.slice(2).length || ['--breach-test', '--sweep-test', '--warmup-test'].filter(flag => args.includes(flag)).length > 1) throw new Error('Usage: npm run perf-scout -- --label safe-name [--visible] [--breach-test|--sweep-test|--warmup-test]');
const visible = args.includes('--visible'), breachTest = args.includes('--breach-test'), sweepTest = args.includes('--sweep-test'), warmupTest = args.includes('--warmup-test');
const root = join(import.meta.dirname, '..');
const out = createPerfOutput(join(root, 'perf-results'), args[1]);
const profile = mkdtempSync(join(tmpdir(), 'game-perf-scout-'));
const jobs = [
  // Driveway candidate, checked against the map's ground and collision geometry.
  { name: 'newhaven-driveway-wide', map: 'newhaven', position: [-3, 14.9], y: 2.67, yaw: -0.38, pitch: 0 },
  { name: 'newhaven-driveway-rain', map: 'newhaven', position: [-3, 14.9], y: 2.67, yaw: -0.38, pitch: 0, weather: 'rain', timeOfDay: 'dusk' },
  // Great-room patrol post facing an interior wall; action targets remain to be verified.
  { name: 'newhaven-partition', map: 'newhaven', position: [0.468, -1.95], y: 3.2, yaw: Math.atan2(-4.68, -2.35), pitch: 0 },
  // Nearby clear-ground candidate, adjusted from scripts/interior-preview.html.
  { name: 'martelli-room-window', map: 'martelli', position: [-2, -1.5], y: 3.2, yaw: 0, pitch: 0 },
  { name: 'courtyard-entry', map: 'courtyard' },
];
const peek = {
  name: 'perf-scout-only',
  transform(code, id) {
    if (/\/src\/simulation\.js(\?|$)/.test(id)) return `${code}\nexport { playerSupport as perfPlayerSupport };`;
    if (!/\/src\/main\.js(\?|$)/.test(id)) return null;
    return `${instrumentMain(code)}\n;window.perfScout = {
      get state() { return state; }, get map() { return map; }, get rules() { return rules; },
      get ready() { return !!scene && !preparing && !deploying && !scene.capturingLight(); },
      place(p) { if (p.position) { state.player = [...p.position]; state.playerY = p.y; state.velocityY = 0; scene.reset(p.yaw); scene.look(0, p.pitch); } },
      inspect() { const canvas = document.querySelector('#world'); const box = canvas.getBoundingClientRect();
        const gl = canvas.getContext('webgl2'), debug = gl?.getExtension('WEBGL_debug_renderer_info');
        const origin = [...state.player], y = state.playerY;
        const floor = perfSupport(state, map, y, origin);
        const blocked = perfObstacles(map, state.doors, state.wallPieces, true, y, 1.8, state.windowHealth, perfProps(state, map)).some(b => perfIntersects(origin, origin, b, 0.28));
        return { map: map.id, status: state.status, player: origin, y, floor, blocked, spawnYaw: state.spawnYaw,
          guardCount: state.guards.length, guards: state.guards.map(g => ({ position: g.position, elevation: g.elevation })),
          inventory: state.inventory, rules, timeOfDay: state.timeOfDay, damage: __perfDamageSnapshot(state),
          viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio, canvasWidth: box.width, canvasHeight: box.height, bufferWidth: canvas.width, bufferHeight: canvas.height },
          renderer: scene.renderStats(), context: gl ? { antialias: gl.getContextAttributes()?.antialias ?? null,
            vendor: debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : null,
            renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null } : null,
          focus: document.hasFocus(), hidden: document.hidden };
      }
    };\n` + `import { activeProps as perfProps } from '/src/world.js';\nimport { perfPlayerSupport as perfSupport, obstacles as perfObstacles, intersectsBox as perfIntersects } from '/src/simulation.js';`;
  },
};
let server, chrome;
const report = { kind: 'fixture-scout-not-benchmark', visibleBrowser: visible, breachTest, sweepTest, warmupTest, jobs: [], errors: [] };
try {
  server = await createServer({ root, logLevel: 'error', plugins: [peek], server: { host: '127.0.0.1', port: 5192, strictPort: true } });
  await server.listen();
  chrome = await openChrome(profile, { headless: !visible });
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  const click = async selector => {
    await chrome.until(`!!document.querySelector(${JSON.stringify(selector)})`, selector);
    await chrome.run(`document.querySelector(${JSON.stringify(selector)}).click()`);
    await sleep(100);
  };
  for (const job of breachTest ? jobs.filter(job => job.name === 'newhaven-partition') : sweepTest ? jobs.filter(job => job.name !== 'newhaven-partition') : jobs) {
    const errorStart = chrome.errors.length;
    const savedRules = { ...defaults, guardCount: 8, missionSeed: 12345, invulnerable: true, weather: job.weather ?? 'clear', timeOfDay: job.timeOfDay ?? 'day' };
    const script = `localStorage.clear(); localStorage.setItem('stealth-rules-v1', ${JSON.stringify(JSON.stringify(savedRules))}); localStorage.setItem('stealth-graphics-v1', ${JSON.stringify(JSON.stringify({ preset: 'Medium', showStats: false, exposure: 1.2 }))});`;
    const registration = await chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: script });
    try {
      await chrome.send('Page.navigate', { url: server.resolvedUrls.local[0] });
      if (visible) await chrome.send('Page.bringToFront');
      await chrome.until('!!window.perfScout && !!document.querySelector("[data-screen=buildings], [data-screen=menu]")', 'the first screen');
      await chrome.run('document.querySelector("[data-screen=menu] [data-action=start]")?.click()');   // older revisions open on a title screen
      await click(`[data-building="${job.map}"]`);
      if (missionsAt(job.map).length) await click('[data-mission="custom"]');
      await click('[data-screen=setup] [data-action=briefing]');
      await click('[data-action=planning]');
      await click('#kit-menu[open] #kit-deploy');
      await chrome.until(`window.perfScout.state.status === 'active' && window.perfScout.ready`, 'active mission and completed light capture');
      await chrome.run(`window.perfScout.place(${JSON.stringify(job)})`);
      const before = await chrome.run('window.perfScout.inspect()');
      const initialScreenshot = await chrome.send('Page.captureScreenshot', { format: 'png' });
      writePerfFile(out, `${job.name}-initial.png`, Buffer.from(initialScreenshot.data, 'base64'));
      await sleep(2000);
      const after = await chrome.run('window.perfScout.inspect()');
      const screenshot = await chrome.send('Page.captureScreenshot', { format: 'png' });
      writePerfFile(out, `${job.name}.png`, Buffer.from(screenshot.data, 'base64'));
      // Exercise the proposed instrumentation without claiming this short scout as a benchmark.
      const scenario = breachTest ? fixtures.breach : sweepTest ? fixtures[{ 'newhaven-driveway-wide': 'exterior', 'newhaven-driveway-rain': 'rain', 'martelli-room-window': 'interior', 'courtyard-entry': 'control' }[job.name]] : null;
      if (scenario || warmupTest) { console.log(`Warming ${job.name} for 10 seconds before the diagnostic...`); await sleep(10000); }
      const afterWarmup = warmupTest ? await chrome.run('window.perfScout.inspect()') : null;
      await chrome.run(`window.perfCapture.start(${scenario ? JSON.stringify(scenario) : ''})`);
      await sleep(breachTest ? 38500 : sweepTest ? 10500 : 3000);
      const frames = await chrome.run('window.perfCapture.stop()');
      const actions = scenario ? await chrome.run('window.perfCapture.getActions()') : null;
      writePerfFile(out, `${job.name}-frames.json`, JSON.stringify(frames));
      if (breachTest) writePerfFile(out, `${job.name}-after-bursts.png`, Buffer.from((await chrome.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
      const issues = [];
      if (after.status !== 'active') issues.push('mission not active');
      if (after.guardCount !== 8) issues.push('expected eight guards');
      if (after.rules.weather !== savedRules.weather || after.timeOfDay !== savedRules.timeOfDay) issues.push('unexpected weather or time of day');
      if (after.blocked || Math.abs(after.floor - after.y) > 0.15) issues.push('candidate fails clearance or floor support check');
      if (Math.hypot(after.player[0] - before.player[0], after.player[1] - before.player[1], after.y - before.y) > 0.05) issues.push('player moved after placement');
      if (after.viewport.width !== 1920 || after.viewport.height !== 1080 || after.viewport.dpr !== 1) issues.push('unexpected viewport');
      if (frames.length < 2 || !frames.some(frame => frame.drawn)) issues.push('instrumentation recorded no draws');
      if (visible && frames.some(frame => !frame.focus || frame.hidden)) issues.push('page lost focus or became hidden during diagnostic capture');
      if (frames.some(frame => frame.status !== 'active')) issues.push('mission stopped during diagnostic capture');
      if (actions) { issues.push(...actions.problems); if (breachTest && actions.events.filter(event => event.type === 'burst').length !== 3) issues.push('not all bursts completed'); }
      if (sweepTest) {
        issues.push(...validateCapture(frames, { durationMs: 10000, width: after.viewport.bufferWidth, height: after.viewport.bufferHeight }), ...validateSweep(frames, scenario));
        if (frames.some(frame => !frame.player || Math.hypot(frame.player[0] - scenario.player[0], frame.player[1] - scenario.player[1], frame.player[2] - scenario.y) > 0.05)) issues.push('player moved during sweep');
      }
      issues.push(...chrome.errors.slice(errorStart));
      const initial = await chrome.run('window.perfCapture.getInitial()');
      if (!initial || initial.guards.length !== 8 || initial.rules.missionSeed !== 12345) issues.push('initial deployment snapshot is missing or invalid');
      if (warmupTest && (!initial?.damage || warmupDamageChanged(initial.damage, before.damage) || warmupDamageChanged(before.damage, afterWarmup.damage))) issues.push('damage occurred before or during warmup');
      report.jobs.push({ job, initial, before, after, afterWarmup, actions, diagnosticFrames: frames.length, diagnosticDraws: frames.filter(frame => frame.drawn).length, issues });
      console.log(`${issues.length ? 'REVIEW' : 'CAPTURED'} ${job.name}${issues.length ? ': ' + issues.join('; ') : ''}`);
    } finally {
      await chrome.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: registration.identifier });
    }
  }
} catch (error) {
  report.errors.push(error.stack ?? String(error));
  process.exitCode = 1;
} finally {
  writePerfFile(out, 'scout.json', JSON.stringify(report, null, 2) + '\n');
  await chrome?.close();
  await server?.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(`Diagnostic captures saved to ${out}`);
