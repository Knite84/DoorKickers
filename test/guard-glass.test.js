import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courtyard } from '../src/maps/courtyard.js';
import { defaults } from '../src/rules.js';
import { createMission } from '../src/simulation.js';
import { fireGuardShot } from '../src/guard-tactics.js';

// Guard at the origin, player 4 m along +x, and whatever stands between them.
const bare = { ...courtyard, bounds: { minX: -12, maxX: 12, minZ: -8, maxZ: 8 }, walls: [], doors: [], props: [], windows: [], ceilings: [], rooms: [], patrols: [[[0, 0], [1, 0]]] };
const pane = x => ({ position: [x, 0], size: [0.08, 3], sill: 0.3, height: 2.2 });
function shoot(extra) {
  const map = { ...bare, ...extra }, rules = { ...defaults, guardCount: 1, guardVariation: false };
  const state = createMission(map, rules); state.status = 'active'; state.player = [4, 0];
  const guard = state.guards[0]; guard.position = [0, 0]; guard.heading = 0;
  fireGuardShot(state, map, rules, guard);
  return { state, guard };
}

test("a guard's bullet breaks the window it passes through and still hits the player", () => {
  const { state } = shoot({ windows: [pane(2)] });
  assert.equal(state.windowHealth[0], 0);
  assert.equal(state.events.filter(event => event.type === 'glass-break').length, 1);
  assert.equal(state.health, 100 - defaults.guardDamage);
});

test('glass beyond the player, or behind a solid wall, is not touched', () => {
  assert.equal(shoot({ windows: [pane(6)] }).state.windowHealth[0], 1);
  const walled = shoot({ walls: [{ center: [1.5, 0], size: [0.3, 4], destructible: false }], windows: [pane(2.5)] });
  assert.equal(walled.state.windowHealth[0], 1);
  assert.equal(walled.state.health, 100);
});

test('a guard does not treat the window it just shot out as suspicious damage', () => {
  assert.ok(shoot({ windows: [pane(2)] }).guard.evidenceSeen.includes('window:0'));
});
