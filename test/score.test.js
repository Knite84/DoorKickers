import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guns, lethality, penetration } from '../scripts/score/range.mjs';
import { botRuns, playMission, summarise } from '../scripts/score/missions.mjs';
import { compare } from '../scripts/score/report.mjs';

test('the scoreboard tests every gun and gets a real result from each', () => {
  const rows = lethality();
  assert.equal(rows.length, guns.length);
  for (const row of rows) for (const zone of ['chest', 'vest', 'plate', 'leg']) assert.ok(Number.isFinite(row[zone]), `${row.name} ${zone}`);
});

test('penetration is a share of open-air damage; a sofa hides you but stops little', () => {
  const results = penetration();
  for (const [round, row] of Object.entries(results)) for (const [name, percent] of Object.entries(row)) assert.ok(percent >= 0 && percent <= 100, `${round} ${name}`);
  assert.ok(results['9mm'].sofa > 40 && results['5.56'].sofa > 70, 'a sofa takes a little off');
});

test('the same seed plays the same mission', () => {
  const run = botRuns.find(entry => entry.armed);
  assert.deepEqual(playMission(run, 3), playMission(run, 3));
  assert.equal(summarise([{ won: true, time: 10 }, { won: false, time: 5 }]).won, 50);
});

test('comparing marks changed numbers, and not ones that are new', () => {
  assert.deepEqual(compare({ a: 1, b: 2 }, { a: 1, b: 3, c: 4 }).filter(row => row.changed).map(row => row.name), ['b']);
});
