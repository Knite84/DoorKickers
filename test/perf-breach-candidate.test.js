import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { newhaven as map } from '../src/maps/newhaven.js';
import { defaults } from '../src/rules.js';
import { createMission } from '../src/simulation.js';
import { defaultLoadout } from '../src/kit.js';
import { fireWeapon } from '../src/weapons.js';

test('candidate breach aims can break distinct wall pieces through the normal weapon function', () => {
  // Geometry screening only: a live mission still has moving guards, recoil and ticks.
  const rules = { ...defaults, guardCount: 8, missionSeed: 12345, invulnerable: true };
  const state = createMission(map, rules, defaultLoadout());
  state.status = 'active';
  state.player = [0.468, -1.95]; state.playerY = 3.2;
  const origin = [0.468, 4.85, -1.95];
  for (const [burst, targetZ] of [-0.95, 0.4, 1.4].entries()) {
    const intact = state.wallPieces.map(piece => piece.hp > 0);
    for (let shot = 0; shot < 8; shot++) {
      state.elapsed = 5 + burst * 15 + shot * 0.12;
      assert.ok(fireWeapon(state, map, rules, origin, [4.68, 0, targetZ + 1.95]));
    }
    assert.ok(state.wallPieces.some((piece, index) => intact[index] && piece.hp <= 0), `burst ${burst + 1} breaks an intact piece`);
  }
  assert.equal(state.ammo, 6);
});
