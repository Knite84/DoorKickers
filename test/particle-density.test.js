import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSceneEffects } from '../src/scene-effects.js';
import { martelli } from '../src/maps/martelli.js';
import { defaults } from '../src/rules.js';
import { createMission } from '../src/simulation.js';

function fixture() {
  // Only atlas painting requires the DOM. Use actual Three meshes and point buffers.
  const context = new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const renderer = { domElement: { height: 720 } };
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  try {
    const effects = createSceneEffects({ scene, renderer, map: martelli, lighting: { decorate: m => m } });
    const [chips, casings, dust, glows] = scene.children;
    const live = cloud => cloud.geometry.attributes.size.array.filter(v => v > 0).length;
    return { effects, update: (state = {}, dt = 0) => effects.update(dt, camera, state, () => true),
      counts: () => [chips.count, casings.count, live(dust), live(glows)] };
  } finally { delete globalThis.document; }
}

const position = [-2.6, 4.6, -0.6];

test('half density rounds up per impact, preserves glass and flashes and resets the pools', () => {
  const { effects, update, counts } = fixture();
  effects.setParticleDensity('half');
  effects.event({ type: 'strike', position }); // Three chips, two puffs before reduction
  effects.event({ type: 'strike', position });
  update();
  assert.deepEqual(counts(), [4, 0, 2, 0]);
  effects.event({ type: 'glass-break', position });
  effects.event({ type: 'flash', position });
  update();
  assert.deepEqual(counts(), [36, 0, 10, 22]);
  effects.reset();
  assert.deepEqual(counts(), [0, 0, 0, 0]);
  effects.setParticleDensity('full');
  effects.event({ type: 'strike', position }); update();
  assert.deepEqual(counts(), [3, 0, 2, 0]);
  effects.dispose();
});

test('density preserves random sequence and all physical landing events including casing audio', () => {
  const state = createMission(martelli, { ...defaults, guardCount: 0 });
  function run(density) {
    const { effects, update, counts } = fixture();
    const original = Math.random;
    let seed = 1;
    Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    try {
      effects.setParticleDensity(density);
      effects.event({ type: 'strike', position }, state);
      effects.casing(new THREE.Vector3(...position), new THREE.Vector3(), 0.01, 0.034, 0xebc434);
      update(state);
      assert.equal(counts()[1], 1);
      const landings = [];
      for (let i = 0; i < 90; i++) { update(state, 1 / 60); landings.push(...effects.takeLandings()); }
      assert.ok(landings.some(event => event.kind === 'casing'));
      assert.ok(landings.some(event => event.kind === 'debris'));
      return { seed, landings };
    } finally { Math.random = original; effects.dispose(); }
  }
  assert.deepEqual(run('full'), run('half'));
});
