import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courtyard } from '../src/maps/courtyard.js';
import { defaults, difficulties, validateRules } from '../src/rules.js';
import { createMission, jump, movementGait, stepMission, topMoveSpeed } from '../src/simulation.js';
import { createMotion, observeMotion, shapeInput } from '../src/player-motion.js';
import { equip } from '../src/kit.js';
import { arrest, arrestsOn, chaseSpeed, holdWarning } from '../src/arrest.js';
import { createTimeline, observeMission, summarize } from '../src/debrief.js';

const DT = 1 / 60;
const yard = { ...courtyard, bounds: { minX: -40, maxX: 40, minZ: -40, maxZ: 40 }, walls: [], doors: [], props: [], windows: [], ceilings: [], rooms: [], patrols: [[[0, 0], [1, 0]]] };
const base = { ...defaults, guardCount: 1, guardVariation: false };
const still = { x: 0, z: 0 };

// One guard at the origin who already knows about the unarmed player standing within reach.
function caught(rules = base) {
  const state = createMission(yard, rules); state.status = 'active';
  equip(state, 'unarmed'); state.player = [1.3, 0];
  const guard = state.guards[0]; guard.position = [0, 0]; guard.heading = 0; guard.suspicion = 1;
  return { state, guard, rules };
}
function play({ state, rules }, seconds, input = still) {
  for (let time = 0; time < seconds && state.status === 'active'; time += DT) stepMission(state, yard, rules, DT, input);
}

test('standing still in a guard\'s reach ends in arrest, unhurt, after the hold time', () => {
  const mission = caught(), { state } = mission;
  play(mission, arrest.seconds * 0.8);
  assert.equal(state.status, 'active'); assert.ok(state.arrestProgress > 0.6);
  play(mission, 1);
  assert.equal(state.status, 'arrested'); assert.equal(state.health, 100);
  assert.ok(Math.abs(state.elapsed - arrest.seconds) < 0.2, `${state.elapsed}`);
});

test('walking does not shake the guard off, but running away in time does', () => {
  const walker = caught(); play(walker, 6, { x: 1, z: 0 });
  assert.equal(walker.state.status, 'arrested');
  const runner = caught(); play(runner, 6, { x: 1, z: 0, running: true });
  assert.equal(runner.state.status, 'active');
  assert.ok(Math.hypot(runner.state.player[0] - runner.guard.position[0], runner.state.player[1] - runner.guard.position[1]) > 3, 'left behind');
});

test('running straight at a guard is not a way past, however close you start', () => {
  for (let start = 1; start <= 6; start += 0.5) {
    const mission = caught(); mission.state.player = [start, 0];
    play(mission, 6, { x: -1, z: 0, running: true });
    assert.equal(mission.state.status, 'arrested', `from ${start} m`);
  }
});

test('there is time to react: running within 0.8 s of being held gets away, waiting 1.5 s does not', () => {
  for (const [wait, outcome] of [[0.8, 'active'], [1.5, 'arrested']]) {
    const mission = caught(); play(mission, wait); play(mission, 6, { x: 1, z: 0, running: true });
    assert.equal(mission.state.status, outcome, `after ${wait} s`);
  }
});

test('drawing a weapon or stunning the guard breaks the hold at once', () => {
  const armed = caught(); play(armed, 1); equip(armed.state, 'pistol'); play(armed, DT);
  assert.equal(armed.state.detainingGuardId, null); assert.equal(armed.state.status, 'active');
  const flashed = caught(); play(flashed, 1); flashed.guard.stunnedUntil = flashed.state.elapsed + 5; play(flashed, 3);
  assert.equal(flashed.state.detainingGuardId, null); assert.equal(flashed.state.status, 'active');
  assert.ok(flashed.state.arrestProgress < 0.1, 'the hold wears off');
});

test('a second hold soon after the first takes less time', () => {
  const mission = caught(), { state, guard } = mission;
  play(mission, arrest.seconds * 0.6); guard.stunnedUntil = state.elapsed + 0.3;
  const regrabbed = state.elapsed + 0.3; play(mission, 5);
  assert.equal(state.status, 'arrested'); assert.ok(state.elapsed - regrabbed < arrest.seconds * 0.7);
});

test('with the rule off, or immune to damage, being held changes nothing', () => {
  for (const change of [{ arrests: false }, { invulnerable: true }]) {
    const mission = caught({ ...base, ...change }); play(mission, 8);
    assert.equal(mission.state.status, 'active'); assert.equal(mission.state.detainingGuardId, 0);
    const before = mission.state.player[0]; play(mission, 0.5, { x: 1, z: 0 });
    assert.ok(Math.abs(mission.state.player[0] - before - defaults.playerSpeed * 0.5) < 0.1, 'full speed');
  }
});

test('guards sprint after an unarmed player but never as fast as a run, and stay put at patrol speed 0', () => {
  assert.ok(chaseSpeed(base) > base.patrolSpeed * 1.6);
  for (const patrolSpeed of [0, 1.25, 3]) assert.ok(chaseSpeed({ ...base, patrolSpeed }) < base.playerSpeed * base.runMultiplier);
  assert.equal(chaseSpeed({ ...base, patrolSpeed: 0 }), 0);
});

test('the rule is on by default, reaches older saved rules, and stays on at every difficulty', () => {
  assert.equal(defaults.arrests, true); assert.equal(validateRules({ guardCount: 5 }).arrests, true);
  for (const guards of Object.values(difficulties)) assert.equal(arrestsOn({ ...defaults, ...guards }), true);
});

test('the debrief tells an arrest from being shot, and records the holds', () => {
  const mission = caught(), timeline = createTimeline();
  observeMission(timeline, mission.state, mission.rules); play(mission, 0.5); observeMission(timeline, mission.state, mission.rules);
  play(mission, 5); observeMission(timeline, mission.state, mission.rules);
  const summary = summarize(mission.state, timeline);
  assert.equal(summary.outcome, 'failure'); assert.equal(summary.arrested, true);
  assert.ok(timeline.events.some(event => event.text === 'A guard took hold of you.'));
  assert.equal(summarize({ ...mission.state, status: 'captured' }, timeline).arrested, false);
});

test('the warning says how to break free, and is empty when nobody holds you', () => {
  const mission = caught(); assert.equal(holdWarning(mission.state, base), '');
  play(mission, 0.5); assert.match(holdWarning(mission.state, base), /GUARD 1 IS ARRESTING YOU/);
  assert.match(holdWarning(mission.state, { ...base, arrests: false }), /DETAINING/);
});

// The real game shapes the keys through the movement-feel layer; the tests above do not.
test('running breaks the hold with movement smoothing on, at any frame rate', () => {
  for (const fps of [30, 60, 144]) {
    const mission = caught(), { state } = mission, motion = createMotion();
    play(mission, 0.8);
    for (let i = 0; i < fps * 4 && state.status === 'active'; i++) {
      const input = { running: true, ...shapeInput(motion, { x: 1, z: 0 }, 1 / fps, { smoothing: true, frozen: false }) };
      const before = [...state.player], topSpeed = topMoveSpeed(state, base, movementGait(state, input));
      stepMission(state, yard, base, 1 / fps, input);
      observeMotion(motion, state, yard, before, state.gait, topSpeed, 1 / fps);
    }
    assert.equal(state.status, 'active', `${fps} fps`); assert.equal(state.detainingGuardId, null, `${fps} fps`);
  }
});

test('hopping or standing on furniture does not dodge an arrest', () => {
  const hopper = caught();
  for (let i = 0; i < 60 * 10 && hopper.state.status === 'active'; i++) { jump(hopper.state, yard); stepMission(hopper.state, yard, base, DT, still); }
  assert.equal(hopper.state.status, 'arrested');
  const map = { ...yard, props: [{ position: [1.3, 0], size: [0.8, 0.8], height: 0.9 }] };
  const climber = caught(); climber.state.playerY = 0.9;
  for (let i = 0; i < 60 * 5 && climber.state.status === 'active'; i++) { climber.state.playerY = 0.9; climber.state.velocityY = 0; stepMission(climber.state, map, base, DT, still); }
  assert.equal(climber.state.status, 'arrested');
});

test('a slow player can still outrun a hold', () => {
  const slow = { ...base, playerSpeed: 1 }, mission = caught(slow);
  play(mission, 0.3); play(mission, 6, { x: 1, z: 0, running: true });
  assert.equal(mission.state.status, 'active');
});

test('with the rule off, the timeline does not mention holds', () => {
  const rules = { ...base, arrests: false }, mission = caught(rules), timeline = createTimeline();
  for (const input of [still, still, { x: 1, z: 0, running: true }]) { observeMission(timeline, mission.state, rules); play(mission, 1.5, input); }
  observeMission(timeline, mission.state, rules);
  assert.ok(!timeline.events.some(event => /hold|broke free/.test(event.text)));
});
