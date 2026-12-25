// Capture-level validation. Fixture, actions, environment and result thresholds
// require their own checks before a benchmark run can be declared valid.
export function damageSnapshot(state) {
  return {
    walls: state.wallPieces.map(piece => piece.hp),
    doors: [...state.doorHealth], windows: [...state.windowHealth],
    props: [...state.propHealth], decor: [...state.decorHealth],
    lights: [...state.destroyedLights], player: state.health,
    guards: state.guards.map(guard => guard.health),
    captive: state.captive?.health ?? null, mate: state.mate?.health ?? null,
    propPush: structuredClone(state.propPush ?? {}), propTipped: structuredClone(state.propTipped ?? {}),
  };
}

export function warmupDamageChanged(before, after) {
  return JSON.stringify(before) !== JSON.stringify(after);
}

export function isSoftwareOrUnknownRenderer(renderer) {
  return typeof renderer !== 'string' || !renderer.trim() || /swiftshader|software|llvmpipe|softpipe|lavapipe|basic render|\bwarp\b/i.test(renderer);
}

export function validateCapture(frames, { durationMs, width, height }) {
  if (!Number.isFinite(durationMs) || durationMs <= 0 || !Number.isInteger(width) || width < 1 || !Number.isInteger(height) || height < 1) throw new RangeError('Invalid capture requirements');
  const reasons = new Set();
  if (!Array.isArray(frames) || frames.length < 2) return ['Insufficient callbacks'];
  let previous = -Infinity;
  for (const frame of frames) {
    if (!Number.isFinite(frame.elapsed) || frame.elapsed <= previous) reasons.add('Invalid callback timestamps');
    previous = frame.elapsed;
    if (frame.status !== 'active') reasons.add('Mission was not active');
    if (!frame.focus || frame.hidden) reasons.add('Page lost focus or was hidden');
    if (frame.preparing || frame.capturingLight) reasons.add('Scene preparation or light capture interrupted the run');
    if (frame.view !== 'first' || frame.mapOpen || frame.menuVisible) reasons.add('View or menu interrupted the run');
    if (!frame.drawn) reasons.add('A callback did not draw');
    if (frame.drawn && (frame.render?.width !== width || frame.render?.height !== height)) reasons.add('Drawing buffer changed');
  }
  if (frames.at(-1).elapsed - frames[0].elapsed < durationMs) reasons.add('Capture was too short');
  return [...reasons];
}

export function validateSweep(frames, fixture, tolerance = 0.001) {
  const problems = [];
  for (const frame of frames) {
    if (!Array.isArray(frame.aim) || frame.aim.length !== 3 || frame.aim.some(value => !Number.isFinite(value))) return ['Missing camera direction'];
    const actual = Math.atan2(-frame.aim[0], -frame.aim[2]);
    const expected = fixture.yaw + Math.PI / 4 * Math.sin(2 * Math.PI * frame.elapsed / 10000);
    const error = Math.atan2(Math.sin(actual - expected), Math.cos(actual - expected));
    const pitch = Math.asin(Math.max(-1, Math.min(1, frame.aim[1])));
    if (Math.abs(error) > tolerance || Math.abs(pitch - fixture.pitch) > tolerance) { problems.push('Camera sweep did not follow the specified path'); break; }
  }
  return problems;
}
