import { createBreachSchedule, sweepYaw } from './perf-schedule.mjs';

// The injected harness supplies adapters to the real game's input and camera paths.
export function createScenarioDriver(fixture, game, startMs) {
  if (!fixture || !['sweep', 'breach'].includes(fixture.action) || !Number.isFinite(startMs)) throw new Error('Invalid scenario');
  const schedule = fixture.action === 'breach' ? createBreachSchedule(fixture.bursts) : null;
  const events = [], problems = [];
  let burst = null;
  const seconds = now => Math.max(0, (now - startMs) / 1000);
  function pointCamera(yaw, pitch) {
    const direction = game.aim();
    const currentYaw = Math.atan2(-direction[0], -direction[2]);
    const currentPitch = Math.asin(Math.max(-1, Math.min(1, direction[1])));
    const deltaYaw = Math.atan2(Math.sin(currentYaw - yaw), Math.cos(currentYaw - yaw));
    game.look(deltaYaw, pitch - currentPitch);
  }
  function aimAt(target) {
    const origin = game.eye();
    const [x, y, z] = target.map((value, axis) => value - origin[axis]);
    pointCamera(Math.atan2(-x, -z), Math.atan2(y, Math.hypot(x, z)));
  }
  function finishBurst(index) {
    game.setFiring(false);
    if (!burst || burst.index !== index) { problems.push(`Missing burst start ${index + 1}`); return; }
    const after = game.snapshot();
    const broken = after.intact.reduce((count, intact, i) => count + Number(burst.before.intact[i] && !intact), 0);
    const shots = after.shots - burst.before.shots;
    events.push({ type: 'burst', index, shots, broken });
    if (broken < 1 || shots < 1) problems.push(`Burst ${index + 1} did not break a new piece`);
    burst = null;
  }
  return {
    frame(now) { if (fixture.action === 'sweep') pointCamera(sweepYaw(fixture.yaw, seconds(now)), fixture.pitch); },
    tick(now) {
      if (!schedule) return;
      const action = schedule.tick(seconds(now));
      for (const missed of action.missed) problems.push(`Missed burst ${missed + 1}`);
      if (action.ended !== null) finishBurst(action.ended);
      if (action.reload) { const ok = game.reload(); events.push({ type: 'reload', ok }); if (!ok) problems.push('Reload was refused'); }
      if (action.started !== null) {
        burst = { index: action.started, before: game.snapshot() };
        aimAt(fixture.bursts[action.started].target);
        game.setFiring(true); game.shoot();
      }
      if (action.active !== null) aimAt(fixture.bursts[action.active].target);
    },
    stop() { game.setFiring(false); if (burst) problems.push('Capture ended during a burst'); return { events, problems }; },
  };
}
