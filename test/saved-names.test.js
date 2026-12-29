import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currentKeys } from '../src/saved-names.js';
import { loadRecords } from '../src/records.js';
import { loadRoutes } from '../src/route.js';

const storage = value => ({ getItem: () => JSON.stringify(value) });

test('results and routes saved under the old name of Harlow House are still found', () => {
  assert.deepEqual(loadRecords(storage({ 'oldname-01|archive|3': { seconds: 90 }, 'oldname-01|clear|8|teammate': { shots: 2 } })),
    { 'harlow-01|archive|3': { seconds: 90 }, 'harlow-01|clear|8|teammate': { shots: 2 } });
  assert.deepEqual(loadRoutes(storage({ 'oldname-01': { points: [] }, 'oldname-01:mate': { points: [1] } })),
    { 'harlow-01': { points: [] }, 'harlow-01:mate': { points: [1] } });
});

test('results and routes saved under the old id of Fenwick House are still found', () => {
  assert.deepEqual(loadRecords(storage({ 'newhaven-01|archive|3': { seconds: 90 } })), { 'fenwick-01|archive|3': { seconds: 90 } });
  assert.deepEqual(loadRoutes(storage({ 'newhaven-01': { points: [] }, 'newhaven-01:mate': { points: [1] } })),
    { 'fenwick-01': { points: [] }, 'fenwick-01:mate': { points: [1] } });
});

test('saves for other buildings and designed missions keep their names, and a newer save wins', () => {
  const saved = { 'lodge-01|archive|3': 1, 'fenwick-01:mate': 2, ledger: 3, 'guest|rescue|4': 4 };
  assert.deepEqual(currentKeys(saved), saved);
  assert.deepEqual(currentKeys({ 'harlow-01': 'new', 'oldname-01': 'old' }), { 'harlow-01': 'new' });
});
