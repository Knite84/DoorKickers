import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { maps } from '../src/maps/index.js';
import { defaults } from '../src/rules.js';
import { createMission, stepMission } from '../src/simulation.js';
import { defaultLoadout } from '../src/kit.js';
import { fixtures } from '../scripts/perf-fixtures.mjs';
import { damageSnapshot } from '../scripts/perf-validation.mjs';

test('candidate scenarios do not incur damage during a fixed-tick warmup', () => {
  // This simulation-only check supplements, but does not replace, the live browser check.
  for (const [name, fixture] of Object.entries(fixtures)) {
    const map = maps[fixture.map];
    const rules = { ...defaults, guardCount: 8, missionSeed: 12345, invulnerable: true, weather: fixture.weather, timeOfDay: fixture.timeOfDay };
    const state = createMission(map, rules, defaultLoadout());
    state.status = 'active'; state.player = [...fixture.player]; state.playerY = fixture.y;
    const before = damageSnapshot(state);
    for (let tick = 0; tick < 600; tick++) stepMission(state, map, rules, 1 / 60, { x: 0, z: 0 });
    assert.deepEqual(damageSnapshot(state), before, name);
  }
});
