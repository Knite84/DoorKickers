import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Object3D } from 'three';
import { maps } from '../src/maps/index.js';
import { buildWallPieces, damageWall } from '../src/destruction.js';
import { railWalls, stairDressFor } from '../src/stair-dress.js';
import { trimFor } from '../src/trim.js';
import { wallVisible, trimVisible } from '../src/structure-visibility.js';
import { applyStructureCache, createStructureCache } from '../scripts/perf-structure-cache.mjs';

test('wall and trim use deliberately different visibility rules', () => {
  const piece = { hp: 1, wall: 1, level: 1 }, rails = new Set([1]);
  assert.equal(wallVisible(piece, rails, false, 0), 0);
  assert.equal(trimVisible(piece, false, 0), 1);
  for (const flag of ['open', 'slope', 'tree']) {
    const changed = { ...piece, [flag]: true };
    assert.equal(wallVisible(changed, new Set(), false, 0), 0);
    assert.equal(trimVisible(changed, false, 0), 1);
  }
  for (const visible of [p => wallVisible(p, new Set(), true, 0), p => trimVisible(p, true, 0)]) {
    assert.equal(visible(piece), 0);
    assert.equal(visible({ ...piece, stair: true }), 1);
    assert.equal(visible({ ...piece, stair: true, ceiling: true }), 0);
    assert.equal(visible({ ...piece, hp: 0, stair: true }), 0);
  }
});

test('cache detects direct mutations, same-count replacements, collapse and explicit invalidation', () => {
  const cache = createStructureCache();
  const pieces = [0.5, 1.5, 2.5].map(y => ({ wall: 0, material: 'timber', hp: 4, maxHp: 4, center: [0, y, 0], size: [1, 1, 1] }));
  assert.equal(cache.needsSync(pieces, false, 0), true);
  assert.equal(cache.needsSync(pieces, false, 1), false);
  damageWall(pieces, pieces[1], 2);
  assert.equal(cache.needsSync(pieces, false, 0), false);
  damageWall(pieces, pieces[1], 2);
  assert.equal(pieces[2].hp, 0);
  assert.equal(cache.needsSync(pieces, false, 0), true);
  assert.equal(cache.needsSync(pieces, false, 0), false);
  pieces[0].open = true;
  assert.equal(cache.needsSync(pieces, false, 0), true);
  assert.equal(cache.needsSync(pieces, true, 0), true);
  assert.equal(cache.needsSync(pieces, true, 1), true);
  assert.equal(cache.needsSync(pieces, true, 1), false);
  const replacement = pieces.map(p => ({ ...p }));
  assert.equal(cache.needsSync(replacement, true, 1), true);
  cache.invalidate();
  assert.equal(cache.needsSync(replacement, true, 1), true);
});

test('two damage calls in one tick are detected without relying on broken counts or time', () => {
  const cache = createStructureCache();
  const pieces = [0, 4].map(x => ({ wall: x, material: 'timber', hp: 4, maxHp: 4, center: [x, 0.5, 0], size: [1, 1, 1] }));
  assert.equal(cache.needsSync(pieces, false, 0), true);
  damageWall(pieces, pieces[0], 4);
  damageWall(pieces, pieces[1], 4);
  assert.deepEqual(pieces.map(p => p.hp), [0, 0]);
  assert.equal(cache.needsSync(pieces, false, 0), true);
  assert.equal(cache.needsSync(pieces, false, 0), false);
});

// Execute the actual scene loop source with CPU-side matrix recorders. The
// benchmark validation transform must match the normal loops on all maps,
// including each rotated trim box, not just on synthetic visibility flags.
const source = readFileSync(new URL('../src/scene.js', import.meta.url), 'utf8');
const syncCode = code => code.slice(code.indexOf('    // Structural display sync.'), code.indexOf('    windowMeshes.forEach'));
function fixture(map, code) {
  const structure = buildWallPieces(map), hiddenRails = railWalls(map);
  const mesh = count => ({ instanceMatrix: {}, matrices: Array(count), setMatrixAt(i, matrix) { this.matrices[i] = matrix.toArray(); } });
  const wallBatches = [...new Set(structure.map(p => p.material))].map(material => {
    const indices = structure.flatMap((p, i) => p.material === material ? [i] : []);
    return { indices, mesh: mesh(indices.length) };
  });
  const items = map.surfaces ? [...trimFor(map, structure), ...stairDressFor(map, structure)] : [];
  const trimBatches = items.length ? [{ items, mesh: mesh(items.length) }] : [];
  const trimDisplay = new Map(trimBatches.map(({ mesh, items }) => [mesh, new Uint8Array(items.length).fill(2)]));
  const wallDisplay = new Uint8Array(structure.length).fill(2), instanceTransform = new Object3D(), cache = createStructureCache();
  const run = new Function('state', 'overview', 'selectedLevel', 'wallBatches', 'trimBatches', 'wallDisplay', 'trimDisplay', 'instanceTransform', 'hiddenRails', 'wallVisible', 'trimVisible', '__structureCache', syncCode(code));
  return {
    invalidate: cache.invalidate,
    draw(pieces, overview, level) {
      run({ wallPieces: pieces }, overview, level, wallBatches, trimBatches, wallDisplay, trimDisplay, instanceTransform, hiddenRails, wallVisible, trimVisible, cache);
      assert.deepEqual(instanceTransform.rotation.toArray().slice(0, 3), [0, 0, 0]);
      return [...wallBatches, ...trimBatches].map(({ mesh }) => mesh.matrices);
    },
  };
}

for (const [name, map] of Object.entries(maps)) test(`${name}: actual loop matrices match with diagnostic cache and mutations`, () => {
  const first = fixture(map, source), candidate = fixture(map, applyStructureCache(source, 'validate'));
  let pieces = buildWallPieces(map);
  const check = (overview = false, level = 0) => assert.deepEqual(candidate.draw(pieces, overview, level), first.draw(pieces, overview, level));
  check(); check(); check(false, 1);
  for (let level = 0; level < (map.levels?.length ?? 1); level++) { check(true, level); check(true, level); }
  check();
  const destructible = pieces.filter(p => Number.isFinite(p.hp) && p.hp > 0 && !p.blastOnly);
  if (destructible.length > 1) {
    // Two distinct changes in a single simulation tick, with no count-based key.
    destructible[0].hp = 0; destructible[1].hp = 0; check(); check();
    destructible[0].hp = destructible[0].maxHp;
    const third = destructible[2]; if (third) third.hp = 0;
    check();
  }
  pieces = buildWallPieces(map); check();
  candidate.invalidate(); check();
});

test('cache and diagnostic transforms are benchmark-only and fail on changed anchors', () => {
  assert.equal(applyStructureCache(source, 'measure'), source);
  assert.equal(applyStructureCache(source, 'off'), source);
  assert.ok(!source.includes('__structureCache'));
  assert.ok(!applyStructureCache(source, 'cache').includes('Wall visibility mismatch'));
  assert.throws(() => applyStructureCache(source.replace('    // Structural display sync.', ''), 'cache'), /anchor/);
});
