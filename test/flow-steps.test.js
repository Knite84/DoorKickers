import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flowSteps, kitCanOpen } from '../src/flow-steps.js';
import { buildings, maps } from '../src/maps/index.js';
import { missions, missionsAt } from '../src/missions.js';
import { cheatRules, defaults, difficulties, difficultyOf, difficultyRules, schema, settingsRules } from '../src/rules.js';
import { readFileSync } from 'node:fs';

test('the way in is the location, the objective, the plan, then the kit', () => {
  const names = on => [...flowSteps(on).matchAll(/<li([^>]*)>([^<]+)/g)].map(([, mark, name]) => [name, /current/.test(mark) ? 'here' : /is-done/.test(mark) ? 'done' : '']);
  assert.deepEqual(names('location'), [['Choose location', 'here'], ['Choose objective', ''], ['Plan operation', ''], ['Choose kit', '']]);
  assert.deepEqual(names('kit').map(([, mark]) => mark), ['done', 'done', 'done', 'here']);
});

test('the kit stays shut until a location and an objective are chosen', () => {
  for (const screen of ['buildings', 'missions', 'setup', 'loading']) assert.equal(kitCanOpen(screen), false, screen);
  for (const screen of ['briefing', 'debrief', 'pause', null]) assert.equal(kitCanOpen(screen), true, String(screen));
});

test('a rule chosen on the way into a mission is not asked for again in Settings', () => {
  const read = name => readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8'), screens = read('screens');
  const asked = [...screens.matchAll(/pick\('(\w+)'|data-rule=\\?"(\w+)\\?"/g)].map(([, a, b]) => a ?? b);
  assert.equal(new Set(asked).size, asked.length, 'a rule is asked for on two screens');
  assert.deepEqual(cheatRules, ['unlimitedAmmo', 'invulnerable', 'ghost']);
  asked.push(...difficultyRules, ...cheatRules);   // drawn from these lists by the objective and kit screens
  assert.deepEqual(asked.sort(), Object.keys(schema).filter(key => !settingsRules.includes(key)).sort());
});

test('a difficulty changes the guards and nothing else, and normal is how the game comes', () => {
  assert.equal(difficultyOf(defaults), 'Normal');
  for (const [name, guards] of Object.entries(difficulties)) {
    assert.deepEqual(Object.keys(guards).sort(), [...difficultyRules].sort());
    assert.equal(difficultyOf({ ...defaults, guardCount: 7, budget: 0, ...guards }), name);
  }
  for (const key of ['sightRange', 'awareness', 'guardAccuracy', 'closeNotice', 'footstepHearing', 'guardDamage']) assert.ok(difficulties.Easy[key] < difficulties.Normal[key] && difficulties.Normal[key] < difficulties.Hard[key], key);
  assert.equal(difficultyOf({ ...defaults, sightRange: 16 }), null);
});

test('every building is offered with a line about it, and every designed mission is found at one', () => {
  assert.deepEqual(Object.keys(buildings).sort(), Object.keys(maps).sort());
  for (const [id, about] of Object.entries(buildings)) { assert.ok(about.length > 20 && about.length < 120, id); assert.ok(maps[id].name, id); }
  assert.deepEqual(Object.keys(buildings).flatMap(missionsAt).sort(), Object.keys(missions).sort());
});
