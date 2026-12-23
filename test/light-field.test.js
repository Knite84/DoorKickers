import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bakeLight, createLightBaker, lightGrid, lightMap } from '../src/light-field.js';
import { affectedLightColumns, captureLightState } from '../src/light-rebake.js';
import { createLightingModel } from '../src/lighting.js';
import { createMission } from '../src/simulation.js';
import { defaults } from '../src/rules.js';
import { maps } from '../src/maps/index.js';

// What the page sends the worker, copied the way a browser copies it.
const pieces = state => state.wallPieces.map(({ center, size, floor }) => ({ center, size, floor }));
const message = (state, more = {}) => {
  const { pieces: removed, doors, fixtures } = captureLightState(state);
  return { bake: structuredClone({ id: 7, removed: Uint8Array.from(removed), doors, fixtures, timeOfDay: state.timeOfDay, ...more }) };
};
const here = (map, state) => {
  const grid = lightGrid(map), field = new Uint8Array(grid.bytes);
  for (const _ of bakeLight(map, createLightingModel(map), grid, field, state)) { /* All at once. */ }
  return field;
};

test('every building can be sent to the light worker', () => {
  for (const map of Object.values(maps)) assert.deepEqual(structuredClone(lightMap(map)).bounds, map.bounds, map.id);
});

test('the light worked out in the background is the light worked out in the page', () => {
  for (const map of [maps.courtyard, maps.newhaven]) {
    const state = createMission(map, { ...defaults, timeOfDay: 'dusk', missionSeed: 5 }), bake = createLightBaker();
    bake({ map: structuredClone(lightMap(map)) }); bake({ pieces: pieces(state) });
    const first = bake(message(state));
    assert.equal(first.id, 7);
    assert.ok(Buffer.from(first.field).equals(Buffer.from(here(map, state))), `${map.id} as it starts`);
    if (!map.fixtures) continue;
    // A door opens, a wall piece goes and a lamp is shot: only what they can reach is worked out again.
    const before = captureLightState(state), { cell, width, depth } = lightGrid(map);
    state.doors[2] = !state.doors[2]; state.wallPieces.find(piece => piece.material === 'drywall').hp = 0;
    state.destroyedLights = createLightingModel(map).fixtures.map((_, index) => index === 0);
    const columns = affectedLightColumns(map, createLightingModel(map).fixtures, state, before, captureLightState(state), { cell, width, depth });
    const next = bake(message(state, { field: first.field, columns }));
    assert.ok(Buffer.from(next.field).equals(Buffer.from(here(map, state))), `${map.id} after changes`);
  }
});
