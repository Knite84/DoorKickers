import test from 'node:test';
import assert from 'node:assert/strict';
import { createMission, movePlayer } from '../src/simulation.js';
import { missionMap, missionRules } from '../src/missions.js';
import { defaults } from '../src/rules.js';
import { footing, walkTo } from '../src/walking.js';

// Guards and a teammate share this walk, so each place that once held somebody is walked here.
const map = missionMap('ledger'), rules = { ...missionRules({ ...defaults }, 'ledger'), guardCount: 0 };
const exit = { position: map.extraction.position, elevation: map.extraction.elevation ?? 0 };
function walkFrom(position, elevation, delta = 1 / 60, speed = 2.2, target = exit, there = person => Math.hypot(person.position[0] - exit.position[0], person.position[1] - exit.position[1]) < 0.4, seconds = 45) {
  const state = createMission(map, rules), person = { position: [...position], elevation };
  for (state.elapsed = 0; state.elapsed < seconds; state.elapsed += delta) {
    walkTo(person, target, speed, state, map, delta, movePlayer, () => state.doors.fill(true));
    if (there(person)) return null;
  }
  return `stopped at ${person.position.map(v => v.toFixed(2))} @ ${person.elevation.toFixed(2)}`;
}

test('nobody drops into the narrow gap at a door sill', () => {
  for (const delta of [1 / 60, 0.05]) assert.equal(walkFrom([-8.3, -2.3], 3.2, delta), null);
  const state = createMission(map, rules);
  for (let z = -0.5; z < -0.3; z += 0.01) assert.ok(footing(state, map, { position: [-8.9, z], elevation: 3.2 }) > 3.1, `at ${z.toFixed(2)}`);
});

test('walking along the side of a ramp does not plan a step onto the ground above it', () => {
  for (const delta of [1 / 60, 0.05]) for (const from of [[-13.1, 5.9], [-1.76, 11.5]]) assert.equal(walkFrom(from, from[0] > -2 ? 3 : 3.2, delta), null, `from ${from}`);
});

test('nobody cuts the corner off a ramp where the ledge is too high to step up', () => {
  for (const speed of [1.5, 2.2]) for (const z of [12.5, 12.7]) assert.equal(walkFrom([-3.5, z], z > 12.6 ? 3.2 : 3.18, 1 / 60, speed, { ...exit, elevation: 0 }, person => person.position[0] > -1.2 || person.position[1] < 5, 9), null, `from z ${z} at ${speed} m/s`);
});
