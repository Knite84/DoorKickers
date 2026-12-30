import test from 'node:test';
import assert from 'node:assert/strict';
import { larkwater } from '../src/maps/larkwater.js';
import { harlow } from '../src/maps/harlow.js';
import { extractionAt, extractionPoints, nearestExtraction } from '../src/extraction.js';
import { goalPoint, goalText, rulesAt, stepObjectives } from '../src/objectives.js';
import { createMission, stepMission } from '../src/simulation.js';
import { defaults } from '../src/rules.js';
import { finishRun } from '../src/route.js';
import { minimapGoal, minimapView } from '../src/minimap.js';

const rules = { ...defaults, guardCount: 0, teammate: 'none', objective: 'archive' };
const place = (state, exit) => { state.player = [...exit.position]; state.playerY = exit.elevation ?? 0; };
const tick = (state, map, settings = rules) => stepObjectives(state, map, settings, .05, { movePlayer: p => p, support: (_, y) => y });

test('every Larkwater arrival has an extraction zone, independent of the chosen starting point', () => {
  const expected = Object.keys(larkwater.entries);
  for (const start of expected) {
    const map = larkwater.from(start);
    assert.deepEqual(extractionPoints(map).map(exit => exit.id), expected);
    assert.equal(map.extraction.id, start);
    for (const exit of extractionPoints(map)) {
      assert.deepEqual(exit.position, map.entries[exit.id].position);
      assert.equal(exit.elevation, map.entries[exit.id].elevation);
      const state = createMission(map, rulesAt(map, { ...rules, entryPoint: start }));
      state.status = 'active';
      place(state, exit);
      tick(state, map);
      assert.equal(state.status, 'active', `${start} -> ${exit.id}: objective not yet done`);
      state.collected = true;
      assert.equal(extractionAt(state, map), exit);
      assert.equal(goalPoint(state, map), exit);
      assert.equal(minimapGoal(map, state, minimapView(map, state)).kind, 'exit');
      tick(state, map);
      assert.equal(state.status, 'complete', `${start} -> ${exit.id}`);
      assert.equal(state.extractedAt, exit);
    }
  }
});

test('actual simulation can complete at all physical extraction zones from a different arrival', () => {
  const map = larkwater.from('west'), settings = rulesAt(map, { ...rules, entryPoint: 'west' });
  for (const exit of extractionPoints(map)) {
    const state = createMission(map, settings);
    state.status = 'active'; state.collected = true; place(state, exit);
    stepMission(state, map, settings, .05, { x: 0, z: 0 });
    assert.equal(state.status, 'complete', exit.id);
    assert.equal(state.extractedAt.id, exit.id);
  }
});

test('a rescue requires player and freed captive at the same exit, including alternate arrivals', () => {
  const map = larkwater.from('west'), settings = rulesAt(map, { ...rules, objective: 'rescue', entryPoint: 'west' });
  const state = createMission(map, settings), alternate = map.extractions.find(exit => exit.id === 'north');
  state.status = 'active'; place(state, alternate);
  Object.assign(state.captive, { status: 'waiting', position: [...map.extraction.position], elevation: map.extraction.elevation });
  tick(state, map, settings);
  assert.equal(state.status, 'active', 'captive at a different valid exit is not enough');
  Object.assign(state.captive, { position: [alternate.position[0] + 1, alternate.position[1]], elevation: alternate.elevation });
  tick(state, map, settings);
  assert.equal(state.status, 'complete');
  assert.equal(state.extractedAt, alternate);
});

test('walk mode cannot end at an exit, and wrong-floor or outside-zone positions do not extract', () => {
  const map = larkwater.from('south'), exit = map.extractions.find(exit => exit.id === 'hill');
  const state = createMission(map, rulesAt(map, { ...rules, objective: 'walk' }));
  state.status = 'active'; place(state, exit); tick(state, map);
  assert.equal(state.status, 'active');
  const archive = createMission(map, rulesAt(map, rules)); archive.status = 'active'; archive.collected = true; place(archive, exit);
  archive.playerY -= 3.2; tick(archive, map);
  assert.equal(archive.status, 'active');
  place(archive, exit); archive.player[0] += exit.radius + .01; tick(archive, map);
  assert.equal(archive.status, 'active');
});

test('clear missions still require leaving the arrival zone, but can finish at another exit', () => {
  const map = larkwater.from('west'), settings = rulesAt(map, { ...rules, objective: 'clear' });
  const state = createMission(map, settings), exit = map.extractions.find(exit => exit.id === 'north');
  state.status = 'active'; place(state, map.extraction); tick(state, map, settings);
  assert.equal(state.status, 'active');
  state.player[0] += map.extraction.radius + 3; tick(state, map, settings);
  assert.equal(state.leftExit, true);
  place(state, exit); tick(state, map, settings);
  assert.equal(state.status, 'complete');
  assert.equal(state.extractedAt, exit);
});

test('nearest exit drives post-objective guidance and route completion uses the actual exit', () => {
  const map = larkwater.from('west'), state = createMission(map, rulesAt(map, rules));
  const exit = map.extractions.find(exit => exit.id === 'south');
  state.collected = true; place(state, exit);
  assert.equal(nearestExtraction(state, map), exit);
  assert.match(goalText(state, map), /any marked extraction point/);
  const run = { points: [{ position: [...exit.position], elevation: exit.elevation }], next: 0, reached: 0 };
  finishRun(run, map, exit); assert.equal(run.reached, 1);
  // Other buildings still only accept their one authored extraction zone.
  assert.deepEqual(extractionPoints(harlow), [harlow.extraction]);
  assert.equal(nearestExtraction(state, harlow), harlow.extraction);
});
