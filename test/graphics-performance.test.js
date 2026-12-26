import { test } from 'node:test';
import assert from 'node:assert/strict';
import { graphicsPresets, normalizeGraphics, resolveGraphics, loadGraphics, saveGraphics } from '../src/graphics.js';
import { rainField } from '../src/rain.js';

test('fixed preset defaults match legacy settings and Performance opts into reduced work', () => {
  const format = preset => {
    const g = resolveGraphics({ preset });
    return [g.resolution, g.maxBuffer, g.shadowSize, g.antialias, g.bloom, g.smaa, g.occlusion, g.rain, g.particles, g.targetFps];
  };
  assert.deepEqual(Object.keys(graphicsPresets), ['Performance', 'Low', 'Medium', 'High']);
  assert.deepEqual(format('Performance'), [.65, '720p', 0, false, false, false, false, 'half', 'half', 0]);
  assert.deepEqual(format('Low'), [.65, 'display', 1024, false, false, false, false, 'full', 'full', 0]);
  assert.deepEqual(format('Medium'), [.85, 'display', 1536, true, true, true, false, 'full', 'full', 0]);
  assert.deepEqual(format('High'), [1, 'display', 2048, true, true, true, true, 'full', 'full', 0]);
  assert.deepEqual(format(undefined), format('Medium'));
});

test('legacy, corrupt and denied storage leave working settings and never persist dynamic scale', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => original ? Object.defineProperty(globalThis, 'localStorage', original) : delete globalThis.localStorage);
  let data = JSON.stringify({ preset: 'Low', showStats: true, exposure: 1.4 });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => data, setItem(key, value) { assert.equal(key, 'stealth-graphics-v1'); data = value; },
  } });
  const settings = loadGraphics();
  assert.deepEqual(settings, { preset: 'Low', showStats: true, exposure: 1.4, overrides: {}, targetFps: 0 });
  saveGraphics({ ...settings, targetFps: 60, ratio: 0.4, overrides: { shadowSize: 0, bloom: true } });
  assert.deepEqual(JSON.parse(data), { ...settings, targetFps: 60, overrides: { shadowSize: 0, bloom: true } });
  data = '{';
  assert.equal(loadGraphics().preset, 'Medium');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('blocked'); } });
  assert.equal(loadGraphics().preset, 'Medium');
  assert.doesNotThrow(() => saveGraphics(settings));
});

test('overrides validate independently and preserve explicit off', () => {
  const overrides = { maxBuffer: '900p', shadowSize: 0, bloom: false, smaa: 'true', rain: null, particles: 'half', unknown: 2 };
  const g = normalizeGraphics({ preset: 'High', targetFps: '60', overrides });
  assert.deepEqual(g.overrides, { maxBuffer: '900p', shadowSize: 0, bloom: false, particles: 'half' });
  assert.equal(g.targetFps, 0);
  assert.equal(resolveGraphics(g).smaa, true);
  assert.equal(resolveGraphics(g).shadowSize, 0);
  assert.equal(resolveGraphics(g).bloom, false);
  assert.equal(resolveGraphics({ preset: 'Low', overrides: { bloom: true } }).smaa, false);
  for (const overrides of [[], null, 'bad', { shadowSize: '0', maxBuffer: '4k' }]) assert.deepEqual(normalizeGraphics({ overrides }).overrides, {});
});

test('reduced rain retains map coverage, advances only active drops and resumes safely', () => {
  const field = rainField({ bounds: { minX: 0, maxX: 41, minZ: 0, maxZ: 37 } });
  const full = field.count;
  field.setDensity('half');
  assert.equal(field.count, Math.ceil(full / 2));
  const cells = new Set();
  for (let i = 0; i < field.count * 6; i += 6) cells.add(Math.floor(field.positions[i] / 41 * 8) + 8 * Math.floor(field.positions[i+2] / 37 * 8));
  assert.equal(cells.size, 64);
  const start = field.count * 6, tail = field.positions.slice(start);
  field.advance(.016);
  assert.deepEqual(field.positions.slice(start), tail);
  field.setDensity('full');
  field.advance(.016);
  assert.notDeepEqual(field.positions.slice(start), tail);
});

test('post processing constructs only selected passes, resizes and releases the target', async t => {
  const { createScenePost } = await import('../src/scene-post.js');
  const { Scene, PerspectiveCamera } = await import('three');
  const original = globalThis.Image;
  globalThis.Image = class {};
  t.after(() => { if (original) globalThis.Image = original; else delete globalThis.Image; });
  const renderer = { getSize: () => ({ width: 1920, height: 1080 }), getPixelRatio: () => .85, domElement: { width: 1632, height: 918 } };
  for (let flags = 1; flags <= 7; flags++) {
    const preset = { bloom: !!(flags & 1), smaa: !!(flags & 2), occlusion: !!(flags & 4) };
    const post = createScenePost(renderer, new Scene(), new PerspectiveCamera(), preset);
    assert.deepEqual(post.effects, ['RenderPass', preset.occlusion && 'ContactShadowPass', preset.bloom && 'UnrealBloomPass',
      'OutputPass', preset.smaa && 'SMAAPass'].filter(Boolean));
    assert.equal(post.target.width, 1632);
    post.resize(1280, 720);
    assert.equal(post.target.height, 720);
    let released = 0;
    post.target.addEventListener('dispose', () => released++);
    post.dispose();
    assert.equal(released, 1);
  }
});
