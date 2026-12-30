import test from 'node:test';
import assert from 'node:assert/strict';
import { createMinimap, minimapGoal, minimapMarker, minimapView } from '../src/minimap.js';
import { larkwater } from '../src/maps/larkwater.js';
import { harlow } from '../src/maps/harlow.js';
import { validateSettings } from '../src/settings.js';

test('player-centered view switches street scale to the nearest house floor', () => {
  const map = larkwater.from('west');
  assert.deepEqual(minimapView(map, { player: map.entries.west.position, playerY: 3.2 }), { neighborhood: true, level: 1, span: 160, up: 'N' });
  assert.deepEqual(minimapView(map, { player: [0, 0], playerY: 3.2 }), { neighborhood: false, level: 1, span: 42, up: 'N' });
  assert.deepEqual(minimapView(map, { player: [0, 0], playerY: 0 }), { neighborhood: false, level: 0, span: 42, up: 'N' });
  assert.equal(minimapView(harlow, { player: [0, 0], playerY: 0 }).up, 'S');
});

test('offscreen goal arrow preserves bearing, distance, and screen-relative position', () => {
  const near = minimapMarker([10, 20], [20, 20], 40, 200);
  assert.deepEqual(near, { x: 150, y: 100, offscreen: false, angle: Math.PI / 2, distance: 10 });
  const far = minimapMarker([10, 20], [90, -20], 40, 200);
  assert.equal(far.x, 184); assert.equal(far.y, 58); assert.equal(far.offscreen, true);
  assert.equal(far.angle, Math.atan2(80, 40)); assert.equal(far.distance, Math.hypot(80, 40));
});

test('street minimap points to Harlow House, then the actual known goal or extraction', () => {
  const map = larkwater.from('west'), state = { player: map.entries.west.position, playerY: 3.2, goals: ['archive'], collected: false };
  assert.deepEqual(minimapGoal(map, state, minimapView(map, state)), { position: [0, -1], kind: 'goal', label: 'Harlow House' });
  state.player = [0, 0];
  assert.deepEqual(minimapGoal(map, state, minimapView(map, state)).position, map.objective.position);
  state.collected = true;
  assert.equal(minimapGoal(map, state, minimapView(map, state)).kind, 'exit');
  assert.deepEqual(minimapGoal(map, state, minimapView(map, state)).position, map.entries.courtyard.position);
  state.goals = ['walk'];
  assert.equal(minimapGoal(map, state, minimapView(map, state)), null);
  state.goals = ['rescue']; state.captive = { position: [4, 3], health: 100, status: 'held' };
  assert.equal(minimapGoal(map, state, minimapView(map, state)), null, 'unlocated captives are not revealed');
});

test('minimap is enabled for existing saved settings, and can be disabled', () => {
  assert.equal(validateSettings({}).minimap, true);
  assert.equal(validateSettings({ minimap: false }).minimap, false);
});

test('minimap caches plan rasterization, skips idle frames and updates for floor/position changes', () => {
  const original = globalThis.document;
  let created = 0, composites = 0;
  const context = () => new Proxy({}, { get: (target, key) => target[key] ?? (() => {}), set: (target, key, value) => { target[key] = value; return true; } });
  const canvas = { width: 360, getContext: () => Object.assign(context(), { drawImage: () => { composites++; } }) };
  globalThis.document = { createElement: () => { created++; return { getContext: context }; } };
  try {
    const mini = createMinimap(canvas), state = { elapsed: 0, player: [0, 0], facing: [0, -1], playerY: 0, goals: ['archive'] };
    assert.ok(mini.draw(state, harlow).status);
    assert.equal(created, 1); assert.equal(composites, 1);
    state.elapsed = .01; state.player = [1, 0];
    assert.equal(mini.draw(state, harlow), null);
    state.elapsed = .05; assert.ok(mini.draw(state, harlow));
    assert.equal(created, 1); assert.equal(composites, 2);
    state.elapsed = .1; assert.equal(mini.draw(state, harlow), null);
    state.elapsed = .15; state.playerY = 3.2; assert.ok(mini.draw(state, harlow));
    assert.equal(created, 2);
    state.elapsed = .2; state.playerY = 0; assert.ok(mini.draw(state, harlow));
    assert.equal(created, 2);
    const map = larkwater.from('west');
    state.elapsed = .25; state.player = map.entries.west.position; assert.ok(mini.draw(state, map).status.includes('Harlow House'));
    assert.equal(created, 3);
    state.elapsed = .3; state.player = [state.player[0] + 2, state.player[1]]; assert.ok(mini.draw(state, map));
    assert.equal(created, 3);
  } finally { if (original === undefined) delete globalThis.document; else globalThis.document = original; }
});
