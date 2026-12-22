import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults } from '../src/rules.js';
import { createMission } from '../src/simulation.js';
import { resolveMap } from '../src/maps/index.js';
import { alertGuards, hearFootstep } from '../src/combat.js';

// An upstairs floor is at exactly 3.2 m, and so are the feet standing on it.
const upstairs = 3.2;
function mission(id) {
  const map = resolveMap(id), rules = { ...defaults, missionSeed: 5, guardCount: 1 };
  const state = createMission(map, rules); state.status = 'active';
  const spot = (map.posts ?? []).find(post => post.elevation === upstairs)?.position
    ?? map.patrols[map.guardElevations.indexOf(upstairs)][0];
  const guard = state.guards[0];
  guard.position = [spot[0] + 0.5, spot[1]]; guard.elevation = upstairs;
  return { map, rules, state, guard, spot };
}

for (const id of ['martelli', 'lodge']) {
  test(`${id}: a footstep upstairs sends the guard upstairs, not to the ground floor`, () => {
    const { map, rules, state, guard, spot } = mission(id);
    assert.equal(hearFootstep(state, map, rules, [spot[0], upstairs, spot[1]], 'run', 'floor'), 1);
    assert.equal(guard.noiseTarget.elevation, upstairs);
  });

  test(`${id}: a noise lying on the upstairs floor, such as a grenade, is upstairs`, () => {
    const { map, rules, state, guard, spot } = mission(id);
    alertGuards(state, rules, [spot[0], upstairs, spot[1]], 24, map);
    assert.equal(guard.noiseTarget.elevation, upstairs);
  });

  test(`${id}: ground floor noises stay on the ground floor, up to its ceiling`, () => {
    const { map, rules, state, guard, spot } = mission(id);
    guard.elevation = 0;
    for (const height of [0, 1.65, 2.8]) {
      guard.noiseTarget = null;
      alertGuards(state, rules, [spot[0], height, spot[1]], 24);
      assert.equal(guard.noiseTarget.elevation, 0, `height ${height}`);
    }
  });
}
