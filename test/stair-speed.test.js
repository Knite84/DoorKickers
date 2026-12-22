import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveMap } from '../src/maps/index.js';
import { defaults } from '../src/rules.js';
import { createMission, stepMission } from '../src/simulation.js';
import { equip } from '../src/kit.js';

test('running up the stairs reaches the landing at any frame rate and from any starting point', () => {
  const map = resolveMap('martelli'), rules = { ...defaults, guardCount: 1, awareness: 0, patrolSpeed: 0, guardVariation: false };
  for (const fps of [20, 30, 45, 60]) for (let offset = 0; offset < 0.3; offset += 0.02) {
    const state = createMission(map, rules); state.status = 'active'; equip(state, 'unarmed');
    state.player = [-1.1, 0.25 + offset]; state.playerY = 0.05;
    for (let i = 0; i < fps * 2; i++) stepMission(state, map, rules, 1 / fps, { x: 0, z: 1, running: true });
    assert.ok(state.playerY > 1.55, `${fps} fps from ${offset.toFixed(2)}: stopped at height ${state.playerY.toFixed(2)}`);
  }
});
