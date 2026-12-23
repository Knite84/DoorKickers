import { test } from 'node:test';
import assert from 'node:assert/strict';
import { glance, looking } from '../src/look-around.js';
import { courtyard } from '../src/maps/courtyard.js';
import { defaults } from '../src/rules.js';
import { createMission, stepMission } from '../src/simulation.js';

const DT = 1 / 30;
test('a look is held, then left briskly: most of the time nobody is turning', () => {
  for (const seed of [0, 1, 7.3, 42]) for (const arc of [0.6, looking.search]) {
    const facing = t => { const a = glance(t, arc, seed); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
    let still = 0, slow = 0, steps = 0, widest = 0;
    for (let t = DT; t < 60; t += DT, steps++) {
      const turn = Math.abs(glance(t, arc, seed) - glance(t - DT, arc, seed)) / DT;
      if (turn < 1e-9) still++; else if (turn < 0.3) slow++;
      widest = Math.max(widest, facing(t));
      assert.ok(turn < looking.turn * 1.6, `turns at ${turn} rad/s`);
    }
    assert.ok(still / steps > 0.45, `still ${still / steps}`); assert.ok(slow / steps < 0.12, `drifting ${slow / steps}`);
    assert.ok(widest > arc * 0.6 && (arc > 2 || widest <= arc + 1e-9));
  }
});

test('a guard who finds nobody looks both ways and never goes round and round', () => {
  for (const armoredGuards of [0, 1]) {
    const rules = { ...defaults, awareness: 0, footstepHearing: 0, guardCount: 1, armoredGuards, missionSeed: 5 }, state = createMission(courtyard, rules), guard = state.guards[0];
    state.status = 'active'; state.player = [50, 50];
    guard.target = { position: [...guard.position], elevation: guard.elevation, kind: 'site', time: 0 }; guard.mode = 'investigate';
    const start = guard.heading, seen = [], where = [...guard.position];
    for (let t = 0; t < 13; t += DT) { stepMission(state, courtyard, rules, DT, { x: 0, z: 0 }); seen.push(guard.heading - start); }
    assert.equal(guard.mode, 'search'); assert.deepEqual(guard.position, where);
    assert.ok(Math.max(...seen) > 0.8 && Math.min(...seen) < -0.8, 'both ways');
    assert.ok(Math.max(...seen) - Math.min(...seen) < Math.PI * 2, 'not all the way round');
  }
});
