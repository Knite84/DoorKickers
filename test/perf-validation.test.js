import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { adaptiveSizes, damageSnapshot, warmupDamageChanged, isSoftwareOrUnknownRenderer, validateCapture, validateSweep } from '../scripts/perf-validation.mjs';

const frame = elapsed => ({ elapsed, status: 'active', focus: true, hidden: false, preparing: false, capturingLight: false, view: 'first', mapOpen: false, menuVisible: false, drawn: true, render: { width: 1632, height: 918 } });
const requirement = { durationMs: 60000, width: 1632, height: 918 };

test('unidentified and known software renderers are diagnostic only', () => {
  for (const value of [null, '', 'Google SwiftShader', 'Microsoft Basic Render Driver', 'ANGLE (Microsoft, WARP)']) assert.equal(isSoftwareOrUnknownRenderer(value), true);
  assert.equal(isSoftwareOrUnknownRenderer('ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 SUPER Direct3D11)'), false);
});

test('warmup validation catches partial damage as well as broken objects', () => {
  const state = { wallPieces: [{ hp: 10 }], doorHealth: [100], windowHealth: [1], propHealth: [20], decorHealth: [10], destroyedLights: [false], health: 100, guards: [{ health: 100 }] };
  const before = damageSnapshot(state);
  assert.equal(warmupDamageChanged(before, damageSnapshot(state)), false);
  state.wallPieces[0].hp = 9;
  assert.equal(warmupDamageChanged(before, damageSnapshot(state)), true);
  state.wallPieces[0].hp = 10;
  state.windowHealth[0] = 0;
  assert.equal(warmupDamageChanged(before, damageSnapshot(state)), true);
  state.windowHealth[0] = 1;
  state.propPush = { 0: 0.5 };
  assert.equal(warmupDamageChanged(before, damageSnapshot(state)), true);
});

test('a complete uninterrupted capture passes only capture-level checks', () => {
  assert.deepEqual(validateCapture([frame(0), frame(60000)], requirement), []);
  assert.ok(validateCapture([frame(0), frame(59999)], requirement).includes('Capture was too short'));
});

test('camera validation checks actual sweep direction', () => {
  const f = { yaw: 0.3, pitch: 0 }, t = 2500, yaw = f.yaw + Math.PI / 4;
  assert.deepEqual(validateSweep([{ elapsed: t, aim: [-Math.sin(yaw), 0, -Math.cos(yaw)] }], f), []);
  assert.ok(validateSweep([{ elapsed: t, aim: [0, 0, -1] }], f).length);
  assert.ok(validateSweep([{ elapsed: t, aim: [-Math.sin(yaw) * 0.99, 0.1, -Math.cos(yaw) * 0.99] }], f).length);
});

test('capture validation preserves interruptions and buffer changes as failures', () => {
  const bad = { ...frame(60000), focus: false, status: 'paused', drawn: false, mapOpen: true };
  const reasons = validateCapture([frame(0), bad], requirement);
  for (const reason of ['Mission was not active', 'Page lost focus or was hidden', 'View or menu interrupted the run', 'A callback did not draw']) assert.ok(reasons.includes(reason));
  assert.ok(validateCapture([frame(0), { ...frame(60000), render: { width: 100, height: 100 } }], requirement).includes('Drawing buffer changed'));
});

test('adaptive captures require a logged transition on the correct scale grid', () => {
  const sizes = adaptiveSizes(1920, 1080, .85);
  const before = frame(0).render, after = { width: 1468, height: 826 };
  const frames = [frame(0), { ...frame(60000), render: { ...after, adjustment: { reason: 'slow', before, after } } }];
  assert.deepEqual(validateCapture(frames, { ...requirement, sizes }), []);
  assert.ok(validateCapture(frames, requirement).includes('Drawing buffer changed'));
  delete frames[1].render.adjustment;
  assert.ok(validateCapture(frames, { ...requirement, sizes }).includes('Drawing buffer changed'));
  frames[1].render.width = 2000;
  assert.ok(validateCapture(frames, { ...requirement, sizes }).includes('Outside adaptive scale bounds'));
});

test('adaptive transition reasons are recognized, directional and tied to an actual change', () => {
  const sizes = adaptiveSizes(1920, 1080, .85);
  const upper = frame(0).render, lower = { width: 1468, height: 826 };
  const capture = (before, after, reason) => validateCapture([
    { ...frame(0), render: before },
    { ...frame(60000), render: { ...after, adjustment: { reason, before, after } } },
  ], { ...requirement, ...before, sizes });
  for (const reason of ['slow', 'probe reverted']) {
    assert.deepEqual(capture(upper, lower, reason), []);
    assert.ok(capture(lower, upper, reason).includes('Drawing buffer changed'));
  }
  for (const reason of ['fast', 'probe', 'Limited benefit']) {
    assert.deepEqual(capture(lower, upper, reason), []);
    assert.ok(capture(upper, lower, reason).includes('Drawing buffer changed'));
  }
  for (const reason of ['reset', 'unknown', '', null]) {
    assert.ok(capture(upper, lower, reason).includes('Drawing buffer changed'));
  }
  assert.ok(capture(upper, upper, 'slow').includes('Adaptive adjustment reported without a buffer change'));
});
