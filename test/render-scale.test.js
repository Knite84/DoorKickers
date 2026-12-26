import test from 'node:test';
import assert from 'node:assert/strict';
import { bufferSize, scaleBounds, createScaleController, requiresScaleReset } from '../src/render-scale.js';
import { resolveGraphics } from '../src/graphics.js';

test('fixed size uses one ratio with display DPR cap and optional ceilings', () => {
  for (const [preset, w, h, dpr, maxBuffer, width, height] of [
    ['Medium', 1920, 1080, 1, 'display', 1632, 918],
    ['Low', 1920, 1080, 3, 'display', 2496, 1404],
    ['Performance', 1920, 1080, 2, undefined, 1280, 720],
    ['Performance', 1280, 720, 1, undefined, 832, 468],
    ['High', 2560, 1080, 1, '720p', 1280, 540],
    ['High', 1920, 1080, 1, '900p', 1600, 900],
    ['High', 1920, 1080, 2, '1080p', 1920, 1080],
    ['Medium', 1920, 1080, NaN, 'display', 1632, 918],
  ]) {
    const bounds = scaleBounds(w, h, dpr, resolveGraphics({ preset, overrides: { maxBuffer } }));
    assert.deepEqual(bufferSize(w, h, bounds.upper), { width, height });
    if (w === 1280) assert.equal(bounds.lower, bounds.upper);
  }
  assert.equal(scaleBounds(0, 900, 1, {}), null);
  assert.equal(bufferSize(100, 0, 1), null);
  assert.deepEqual(bufferSize(1, 1, 0.3), { width: 1, height: 1 });
});

test('independent effects preserve adaptive state; only preset, target or changed bounds reset it', () => {
  const settings = { preset: 'Medium', targetFps: 30 };
  const previous = resolveGraphics(settings);
  const bounds = graphics => scaleBounds(1920, 1080, 1, graphics);
  const shouldReset = overrides => {
    const next = resolveGraphics({ ...settings, ...overrides });
    return requiresScaleReset(previous, next, bounds(previous), bounds(next));
  };
  assert.equal(shouldReset({ overrides: { rain: 'half', particles: 'half', bloom: false, shadowSize: 0 } }), false);
  assert.equal(shouldReset({ overrides: { maxBuffer: '1080p' } }), false);
  assert.equal(shouldReset({ overrides: { maxBuffer: '720p' } }), true);
  assert.equal(shouldReset({ targetFps: 60 }), true);
  assert.equal(shouldReset({ targetFps: 0 }), true);
  const low = resolveGraphics({ preset: 'Low', targetFps: 30 });
  const perf = resolveGraphics({ preset: 'Performance', targetFps: 30 });
  assert.deepEqual(bounds(low), bounds(perf));
  assert.equal(requiresScaleReset(low, perf, bounds(low), bounds(perf)), true);
});

function simulation(target = 30, bounds = { lower: 0.6, upper: 1 }) {
  const control = createScaleController(), changes = [];
  control.reset(bounds, target);
  let now = 0;
  function advance(ms, count = 1) {
    for (let i = 0; i < count; i++) {
      const prior = control.ratio;
      control.sample(now += ms);
      if (prior !== control.ratio) changes.push([control.reason, control.ratio]);
    }
  }
  function windows(interval, count = 1) {
    advance(interval, Math.max(5, Math.ceil(1000 / interval - 1e-9)) * count);
  }
  control.sample(0);
  advance(2000);
  return { control, changes, advance, windows };
}

test('stable 60 Hz, 45 FPS at target 30, and isolated hitches do not change resolution', () => {
  for (const [target, ms] of [[60, 1000 / 60], [30, 1000 / 45]]) {
    const { advance, windows, changes } = simulation(target);
    windows(ms, 8);
    advance(200);
    windows(ms, 12);
    assert.deepEqual(changes, []);
  }
});

test('strict p75 boundaries, sustained 20 FPS, cooldown, and fast recovery', () => {
  const { control, advance, windows, changes } = simulation();
  windows(1.1 * (1000 / 30), 3);
  windows(50);
  assert.equal(control.ratio, 1);
  windows(50);
  advance(1000);
  windows(0.85 * (1000 / 30), 5);
  windows(20, 4);
  assert.deepEqual(changes, [['slow', 0.9]]);
  windows(20);
  advance(1000);
  windows(20, 6);
  assert.deepEqual(changes, [['slow', 0.9], ['fast', 0.95], ['fast', 1]]);
});

test('two ineffective decreases restore the original size and hold for 15 seconds', () => {
  const { control, windows, changes, advance } = simulation();
  windows(50, 8);
  assert.deepEqual(changes, [['slow', 0.9], ['slow', 0.8], ['Limited benefit', 1]]);
  assert.equal(control.limited, true);
  advance(14999);
  assert.equal(control.limited, true);
  advance(1);
  assert.equal(control.limited, false);
  windows(50, 2);
  assert.equal(changes.length, 4);
  assert.equal(control.ratio, 0.9);
});

test('neutral probe reverts on second slow assessment and waits 30 seconds', () => {
  const { windows, changes, advance } = simulation(60);
  windows(25, 2);
  advance(1000);
  windows(1000 / 60, 10);
  advance(1000);
  windows(1000 / 60);
  windows(25);
  assert.deepEqual(changes, [['slow', 0.9], ['probe', 0.95], ['probe reverted', 0.9]]);
  advance(1000);
  windows(1000 / 60, 28);
  assert.equal(changes.length, 3);
  windows(1000 / 60, 2);
  assert.equal(changes.length, 4);
});

test('exact floor need not be on the step grid, and Auto off restores upper', () => {
  const bounds = { upper: 0.65, lower: 0.5 };
  const { control, windows, changes } = simulation(60, bounds);
  for (const ms of [50, 40, 30, 20]) windows(ms, ms === 50 ? 2 : 3);
  assert.equal(changes.length, 3);
  assert.equal(control.ratio, 0.5);
  assert.deepEqual(bufferSize(1920, 1080, control.ratio), { width: 960, height: 540 });
  control.reset(bounds, 0);
  windows(50, 10);
  assert.equal(control.ratio, 0.65);
  control.reset(null, 30);
  assert.equal(control.ratio, 1);
});

test('interruption discards timestamps and streaks, resumes at current size after two seconds', () => {
  const { control, windows, advance, changes } = simulation();
  windows(50, 4);
  control.suspend();
  advance(60000);
  windows(50, 3);
  assert.deepEqual(changes, [['slow', 0.9]]);
  windows(50);
  assert.equal(control.ratio, 0.8);
});

test('even very slow windows require five samples each', () => {
  const { control, advance } = simulation();
  advance(300, 9);
  assert.equal(control.ratio, 1);
  advance(300);
  assert.equal(control.ratio, 0.9);
});

test('a 5% improvement breaks the ineffective streak and a successful probe persists', () => {
  const { control, windows, advance, changes } = simulation(60);
  windows(50, 2);
  advance(1000);
  windows(47.5, 2);
  advance(1000);
  windows(47.5, 2);
  assert.equal(control.limited, false);
  assert.equal(control.ratio, 0.7);
  advance(1000);
  windows(1000 / 60, 10);
  advance(1000);
  windows(1000 / 60, 2);
  windows(25);
  assert.equal(changes.length, 4);
  assert.equal(control.ratio, 0.75);
});

test('floor clamps to preset on small displays and inactive targets never change', () => {
  const bounds = scaleBounds(1280, 720, 1, resolveGraphics({ preset: 'Performance' }));
  const { control, windows, changes } = simulation(60, bounds);
  windows(50, 12);
  assert.equal(control.ratio, 0.65);
  assert.equal(changes.length, 0);
  control.reset({ upper: 1, lower: 0.6 }, 0);
  windows(50, 12);
  assert.equal(changes.length, 0);
});
