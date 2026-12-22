import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadRecords, measures, recordKey, recordResult, saveRecords } from '../src/records.js';
import { defaults } from '../src/rules.js';
import { missionResult } from '../src/debrief.js';

const run = { seconds: 90, shots: 4, kills: 1, damage: 35, alert: 3 };
const setup = { map: 'martelli', objective: 'rescue', guards: 3, assisted: false };

test('each measure keeps its own best, and there is no single score', () => {
  const first = recordResult({}, setup, run);
  assert.deepEqual(first.rows.map(row => row.first), measures.map(() => true)); assert.ok(first.rows.every(row => !row.improved));
  const second = recordResult(first.records, setup, { seconds: 120, shots: 0, kills: 1, damage: 40, alert: 1 });
  const row = key => second.rows.find(item => item.key === key);
  assert.deepEqual([row('shots').improved, row('alert').improved, row('seconds').improved, row('kills').improved, row('damage').improved], [true, true, false, false, false]);
  assert.equal(row('seconds').best, 90); assert.equal(row('shots').before, 4);
  const best = second.records[recordKey(setup)];
  assert.deepEqual([best.seconds, best.shots, best.damage, best.alert], [90, 0, 35, 1]);
});

test('beating your time means beating the time on screen, not a fraction of a second', () => {
  const at = elapsed => missionResult({ elapsed, shots: 0, kills: 0 }, null);
  const { records } = recordResult({}, setup, at(65.9));
  assert.equal(recordResult(records, setup, at(65.1)).rows[0].improved, false);
  assert.equal(recordResult(records, setup, at(64.9)).rows[0].improved, true);
});

test('results only compare like with like: map, goal, guards, and play with assists', () => {
  const keys = [setup, { ...setup, map: 'lodge' }, { ...setup, objective: 'clear' }, { ...setup, guards: 8 }, { ...setup, assisted: true }].map(recordKey);
  assert.equal(new Set(keys).size, 5);
});

test('challenges met are remembered, once each', () => {
  const first = recordResult({}, setup, run, ['noKills']); assert.deepEqual(first.newChallenges, ['noKills']);
  const again = recordResult(first.records, setup, run, ['noKills', 'unseen']); assert.deepEqual(again.newChallenges, ['unseen']);
  assert.deepEqual(again.records[recordKey(setup)].challenges, ['noKills', 'unseen']);
});

test('records survive missing, damaged or blocked storage', () => {
  const box = {}, storage = { getItem: key => box[key] ?? null, setItem: (key, value) => { box[key] = value; } };
  assert.deepEqual(loadRecords(storage), {});
  const { records } = recordResult({}, setup, run); saveRecords(records, storage); assert.deepEqual(loadRecords(storage), records);
  for (const bad of ['{', '[]', 'null', '{"a":5}', '{"a":{"seconds":"fast","shots":-1}}']) { box[Object.keys(box)[0]] = bad; assert.doesNotThrow(() => recordResult(loadRecords(storage), setup, run)); }
  const blocked = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  assert.deepEqual(loadRecords(blocked), {}); assert.doesNotThrow(() => saveRecords({}, blocked)); assert.doesNotThrow(() => loadRecords(null));
  assert.ok(defaults.objective);
});
