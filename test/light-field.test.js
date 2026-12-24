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

const room = {
  bounds: { minX: -.325, maxX: .325, minZ: -.325, maxZ: .325 },
  rooms: [{ name: 'Room', center: [0,0], size: [8,8] }], walls: [],
  windows: [{ position: [-4,0], size: [.1,2], sill: .6, height: 1.2 }],
  fixtures: [{ id: 'lamp', position: [0,2.4,0], elevation: 0, strength: .8 }],
};

test('light bands retain the visibility sample and point toward a side window and overhead lamp', () => {
  const field = here(room, {}), sample = createLightingModel(room).sample([0,0]);
  const { bandBytes } = lightGrid(room);
  const rgb = at => Array.from(field.slice(at, at+3));
  // The middle height sample, 1.2 metres above the floor.
  assert.deepEqual(rgb(4), [Math.round(sample.daylight*255), sample.solar*255, Math.round(sample.electric*255)]);
  assert.deepEqual(rgb(bandBytes+4), [1,128,128]);
  assert.deepEqual(rgb(2*bandBytes+4), [128,255,128]);
});

test('blocked windows and destroyed lamps leave no directional highlights', () => {
  const map = { ...room, walls: [{ center: [-2,0], size: [.2,6] }] };
  const field = here(map, { destroyedLights: [true] });
  for (let at = lightGrid(map).bandBytes; at < field.length; at += 4) {
    assert.deepEqual(Array.from(field.slice(at,at+4)), [128,128,128,0]);
  }
});

test('equal lamps on opposite sides blend smoothly until one is broken', () => {
  const fixtures = [-2,2].map(x => ({ ...room.fixtures[0], position: [x,1.2,0] }));
  const map = { ...room, fixtures }, lamp = 2*lightGrid(map).bandBytes + 4;
  assert.equal(here(map, {})[lamp], 128);
  assert.equal(here(map, { destroyedLights: [true,false] })[lamp], 255);
});
