import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flowSteps, kitCanOpen } from '../src/flow-steps.js';
import { buildings, maps } from '../src/maps/index.js';
import { missions, missionsAt } from '../src/missions.js';

test('the way in starts with the building, then the mission, the kit and the start', () => {
  const names = on => [...flowSteps(on).matchAll(/<li([^>]*)>([^<]+)/g)].map(([, mark, name]) => [name, /current/.test(mark) ? 'here' : /is-done/.test(mark) ? 'done' : '']);
  assert.deepEqual(names('building'), [['Choose building', 'here'], ['Choose mission', ''], ['Choose kit', ''], ['Start', '']]);
  assert.deepEqual(names('kit').map(([, mark]) => mark), ['done', 'done', 'here', '']);
});

test('the kit stays shut until a building and a mission are chosen', () => {
  for (const screen of ['menu', 'buildings', 'missions', 'setup', 'loading']) assert.equal(kitCanOpen(screen), false, screen);
  for (const screen of ['briefing', 'debrief', 'pause', null]) assert.equal(kitCanOpen(screen), true, String(screen));
});

test('every building is offered with a line about it, and every designed mission is found at one', () => {
  assert.deepEqual(Object.keys(buildings).sort(), Object.keys(maps).sort());
  for (const [id, about] of Object.entries(buildings)) { assert.ok(about.length > 20 && about.length < 120, id); assert.ok(maps[id].name, id); }
  assert.deepEqual(Object.keys(buildings).flatMap(missionsAt).sort(), Object.keys(missions).sort());
});
