// This instrumentation is injected only by the local benchmark Vite server.
// Refuse to instrument an unexpected source revision rather than record bad data.
function replaceOnce(source, from, to) {
  const first = source.indexOf(from);
  if (first < 0 || source.indexOf(from, first + from.length) >= 0) throw new Error(`Benchmark instrumentation anchor missing or ambiguous: ${from.slice(0, 100)}`);
  return source.slice(0, first) + to + source.slice(first + from.length);
}

// Opt-in structural display profile. Count whole batches at their actual loop
// entry rather than adding a counter increment for every instance. This also
// records zero visits on cache hits, and keeps instrumentation out of shipping code.
export function instrumentStructure(source) {
  source = source.replace(/\r\n/g, '\n');
  const wallLoop = '    for (const { mesh, indices } of wallBatches) {';
  const trimLoop = '    for (const { mesh, items } of trimBatches) {';
  const marker = '    // Structural display sync.';
  const start = source.includes(marker) ? marker : wallLoop;
  const endMarker = '    // Structural display validation.';
  const end = source.includes(endMarker) ? endMarker : '    windowMeshes.forEach((mesh, i) =>';
  const declaration = '  const wallBatches = [], wallDisplay =';
  source = replaceOnce(source, declaration, '  let __perfStructure = null;\n' + declaration);
  source = replaceOnce(source, start, '    const __perfStructureStart = performance.now();\n    let __perfWallVisits = 0, __perfTrimVisits = 0;\n' + start);
  source = replaceOnce(source, wallLoop, wallLoop + '\n      __perfWallVisits += indices.length;');
  source = replaceOnce(source, trimLoop, trimLoop + '\n      __perfTrimVisits += items.length;');
  source = replaceOnce(source, end, '    __perfStructure = { ms: performance.now() - __perfStructureStart, wallVisits: __perfWallVisits, trimVisits: __perfTrimVisits };\n' + end);
  source = replaceOnce(source, 'renderStats: () => ({', 'renderStats: () => ({\n      structure: __perfStructure,');
  return source;
}

export function instrumentMain(source, { gpu = true } = {}) {
  if (typeof gpu !== 'boolean') throw new TypeError('GPU timing choice must be boolean');
  // Git archives and Windows checkouts can use different line endings. Normalize
  // only this in-memory transform; never rewrite the source file.
  source = source.replace(/\r\n/g, '\n');
  const declaration = `
const __perf = (() => {
  const gpuEnabled = ${gpu};
  let active = false, records = [], callback = null, previousDraw = null, previousCallback = null, start = 0, initial = null, driver = null, pendingFixture = null, firstFrame = false, actions = null, interruptions = [], firstPlayable = null, gpuId = 0, gpuFrames = new Map();
  for (const event of ['blur', 'resize']) window.addEventListener(event, () => { if (active) interruptions.push({ type: event, elapsed: performance.now() - start }); });
  document.addEventListener('visibilitychange', () => { if (active) interruptions.push({ type: 'visibilitychange', hidden: document.hidden, elapsed: performance.now() - start }); });
  return {
    start(fixture = null) { records = []; interruptions = []; previousDraw = null; previousCallback = null; gpuId = 0; gpuFrames = new Map(); start = performance.now(); actions = null;
      if (gpuEnabled) scene?.setPerformanceEnabled?.(true);
      driver = null; pendingFixture = fixture; firstFrame = true;
      active = true; },
    stop() { active = false; if (driver) { actions = driver.stop(); driver = null; } if (gpuEnabled) scene?.setPerformanceEnabled?.(graphics.showStats); return records; },
    nextGpuId() { if (!active || !callback) return undefined; callback.gpuId = ++gpuId; return gpuId; },
    getActions() { return actions; },
    getInterruptions() { return interruptions; },
    initial(setup) { firstPlayable = null; initial = { map: map.id, rules: { ...setup }, player: [...state.player], playerY: state.playerY, damage: __perfDamageSnapshot(state),
      spawnYaw: state.spawnYaw, inventory: structuredClone(state.inventory), guards: state.guards.map(g => ({ id: g.id, position: [...g.position], elevation: g.elevation, heading: g.heading })) }; },
    getInitial() { return initial; },
    getFirstPlayable() { return firstPlayable; },
    begin(now) { if (active) { const started = performance.now();
      if (firstFrame) { start = now; firstFrame = false;
        driver = pendingFixture ? __makePerfDriver(pendingFixture, { eye: () => playerEye(state), aim: () => scene.aim(state).direction,
          look: (h, v) => scene.look(h, v), setFiring: value => { firing = value; }, shoot: () => shoot(),
          reload: () => weaponReady(state, rules) && reload(state), snapshot: () => ({ shots: state.shots, intact: state.wallPieces.map(piece => piece.hp > 0) }) }, start) : null;
      }
      const rawDelta = previousCallback === null ? null : now - previousCallback; previousCallback = now;
      callback = { elapsed: now - start, rawDelta, lostMs: rawDelta === null ? 0 : Math.max(0, rawDelta - 50), start: started, steps: 0, sim: 0, submit: null, interval: null, drawn: false }; driver?.frame(now); } },
    loopStart() { if (active && callback) callback.simStart = performance.now(); },
    step(now) { if (active && callback) { callback.steps++; driver?.tick(now); } },
    loopEnd() { if (active && callback) callback.sim = performance.now() - callback.simStart; },
    drawStart() { if (active && callback) callback.drawStart = performance.now(); },
    drawEnd(now) { if (firstPlayable === null && state.status === 'active' && !preparing && !deploying && !screens.current()) firstPlayable = now;
      if (!active || !callback) return; callback.drawn = true; callback.submit = performance.now() - callback.drawStart;
      callback.interval = previousDraw === null ? null : now - previousDraw; previousDraw = now;
      callback.render = scene.renderStats();
      if (gpuEnabled) for (const result of scene.pollGpu?.() ?? []) { const frame = gpuFrames.get(result.id); if (frame) frame.gpuMs = result.ms; } },
    finish() { if (!active || !callback) return; callback.js = performance.now() - callback.start; callback.other = Math.max(0, callback.js - callback.sim - (callback.submit ?? 0));
      callback.status = state.status; callback.focus = document.hasFocus(); callback.hidden = document.hidden;
      callback.preparing = preparing; callback.view = view; callback.mapOpen = mapOpen; callback.menuVisible = menuVisible;
      callback.player = [state.player[0], state.player[1], state.playerY]; callback.viewport = [innerWidth, innerHeight, devicePixelRatio];
      callback.aim = scene.aim(state).direction;
      callback.capturingLight = scene.capturingLight(); delete callback.start; delete callback.simStart; delete callback.drawStart;
      records.push(callback); if (callback.gpuId !== undefined) gpuFrames.set(callback.gpuId, callback); callback = null; },
  };
})();
window.perfCapture = { start: __perf.start, stop: __perf.stop, getInitial: __perf.getInitial, getFirstPlayable: __perf.getFirstPlayable, getActions: __perf.getActions, getInterruptions: __perf.getInterruptions };
`;
  source = `import { createScenarioDriver as __makePerfDriver } from '/scripts/perf-driver.mjs';\nimport { damageSnapshot as __perfDamageSnapshot } from '/scripts/perf-validation.mjs';\n` + source;
  source = replaceOnce(source, 'let previous = performance.now(), oldStatus = state.status;', declaration + '\nlet previous = performance.now(), oldStatus = state.status;');
  source = replaceOnce(source, 'held.clear(); state = createMission(map, setup, loadout); resetStats();', 'held.clear(); state = createMission(map, setup, loadout); __perf.initial(setup); resetStats();');
  source = replaceOnce(source, 'function frame(now) {', 'function frame(now) {\n  __perf.begin(now);');
  if (gpu) source = replaceOnce(source, 'performanceFrameId: collecting ? ++performanceFrameId : undefined', 'performanceFrameId: collecting ? ++performanceFrameId : __perf.nextGpuId()');
  source = replaceOnce(source, '  for (let due = clock.steps(dt); due > 0; due--) {', '  __perf.loopStart();\n  for (let due = clock.steps(dt); due > 0; due--) {\n    __perf.step(now);');
  source = replaceOnce(source, '  const part = clock.part, bob =', '  __perf.loopEnd();\n  const part = clock.part, bob =');
  const drawStart = source.indexOf('  if (worthDrawing(now)) drawBetween(');
  if (drawStart < 0) throw new Error('Benchmark draw anchor missing');
  const drawEnd = source.indexOf('\n', drawStart);
  const line = source.slice(drawStart, drawEnd);
  if (source.indexOf('  if (worthDrawing(now)) drawBetween(', drawEnd) >= 0) throw new Error('Benchmark draw anchor ambiguous');
  const expression = line.trim().replace(/^if \(worthDrawing\(now\)\) /, '').replace(/;\s*$/, '');
  source = source.slice(0, drawStart) + `  if (worthDrawing(now)) { __perf.drawStart(); ${expression}; if (scene) __perf.drawEnd(now); }` + source.slice(drawEnd);
  source = replaceOnce(source, '  requestAnimationFrame(frame);\n}\nrequestAnimationFrame(frame);', '  __perf.finish();\n  requestAnimationFrame(frame);\n}\nrequestAnimationFrame(frame);');
  return source;
}
