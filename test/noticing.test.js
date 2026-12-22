import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courtyard } from '../src/maps/courtyard.js';
import { defaults } from '../src/rules.js';
import { createMission, stepMission } from '../src/simulation.js';
import { equip } from '../src/kit.js';

const DT = 1 / 60;
const yard = { ...courtyard, bounds: { minX: -40, maxX: 40, minZ: -40, maxZ: 40 }, walls: [], doors: [], props: [], windows: [], ceilings: [], rooms: [], patrols: [[[0, 0], [1, 0]]] };
const base = { ...defaults, guardCount: 1, guardVariation: false, patrolSpeed: 0, arrests: false, closeNotice: 1 };
const noticed = guard => guard.target?.kind === 'player';

// Seconds until a guard facing +x identifies a player who stays `distance` metres away.
function secondsToNotice(distance, { input = {}, rules = base, angle = 0, mode, limit = 12 } = {}) {
  const state = createMission(yard, rules), guard = state.guards[0]; state.status = 'active'; equip(state, 'unarmed');
  guard.position = [0, 0]; guard.heading = 0;
  const spot = [Math.cos(angle) * distance, Math.sin(angle) * distance];
  if (mode) { guard.mode = mode; guard.target = { position: [0.1, 0], elevation: 0, kind: 'site', time: 0 }; }
  while (state.elapsed < limit) {
    state.player = [...spot]; guard.position = [0, 0]; if (!angle) guard.heading = 0;
    stepMission(state, yard, rules, DT, { x: 0, z: 0, ...input });
    if (noticed(guard)) return state.elapsed;
  }
  return Infinity;
}

test('the closer you are in plain view, the sooner a guard knows you', () => {
  const times = [6.5, 4, 2.5, 1].map(distance => secondsToNotice(distance, { input: { running: true } }));
  assert.ok(times.every((time, i) => !i || time < times[i - 1]), times.map(t => t.toFixed(2)).join(' '));
  assert.ok(times[0] > 0.8, 'still time to duck away at the edge of sight');
  assert.ok(times[2] < 0.6, `running at 2.5 m took ${times[2].toFixed(2)} s`);
});

test('creeping helps at a distance but not in front of a guard\'s nose', () => {
  assert.ok(secondsToNotice(4, { input: { creep: true } }) > 2.5);
  assert.ok(secondsToNotice(1, { input: { creep: true } }) < 1.5);
});

test('a guard who is already looking for someone recognises them faster', () => {
  const calm = secondsToNotice(4), searching = secondsToNotice(4, { mode: 'investigate' });
  assert.ok(searching < calm * 0.75, `${searching.toFixed(2)} against ${calm.toFixed(2)}`);
});

test('bumping into a guard from behind is noticed; creeping up close enough to strike is not', () => {
  assert.ok(secondsToNotice(0.3, { angle: Math.PI, input: { creep: true } }) < 0.5);
  assert.equal(secondsToNotice(1, { angle: Math.PI, input: { creep: true }, limit: 6 }), Infinity);
});

test('with suspicion gain at 0 guards notice nothing, not even a bump', () => {
  const rules = { ...base, awareness: 0 };
  assert.equal(secondsToNotice(0.3, { rules, limit: 3 }), Infinity);
  assert.equal(secondsToNotice(0.3, { rules, angle: Math.PI, limit: 3 }), Infinity);
});

test('at strength 0 distance makes no difference, as before the rule existed', () => {
  const rules = { ...base, closeNotice: 0 };
  assert.ok(Math.abs(secondsToNotice(6, { rules }) - secondsToNotice(1, { rules })) < 0.02);
  assert.ok(secondsToNotice(0.3, { rules, angle: Math.PI, limit: 6 }) === Infinity);
});

test('the default is gentle: on, but creeping still buys time at a few metres', () => {
  assert.equal(defaults.closeNotice, 0.5);
  const rules = { ...base, closeNotice: defaults.closeNotice };
  assert.ok(secondsToNotice(2.5, { rules, input: { creep: true } }) > 3);
  assert.ok(secondsToNotice(2.5, { rules, input: { running: true } }) < 1);
});
