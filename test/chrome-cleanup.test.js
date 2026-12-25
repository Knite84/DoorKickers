import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { closeChrome } from '../scripts/score/close-chrome.mjs';

test('Chrome cleanup finishes even if Browser.close never replies', async () => {
  let socketClosed = false, killed = false;
  await closeChrome({ send: () => new Promise(() => {}), socket: { close: () => { socketClosed = true; } }, chrome: { kill: () => { killed = true; } } }, 5);
  assert.equal(socketClosed, true);
  assert.equal(killed, true);
});

test('Chrome cleanup also handles rejected close requests', async () => {
  let killed = false;
  await closeChrome({ send: () => Promise.reject(new Error('socket closed')), socket: { close() {} }, chrome: { kill: () => { killed = true; } } }, 5);
  assert.equal(killed, true);
});
