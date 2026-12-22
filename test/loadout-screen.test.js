import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultLoadout, items, weapons, modelSets, assignSlot } from '../src/kit.js';
import { allGuns, compareGuns, gunFigures, obstacles } from '../src/kit-stats.js';
import { benchOrder, gunSize, layBench, pile } from '../src/bench-layout.js';
import { wornModels } from '../src/worn-models.js';
import { toolModels } from '../src/tool-models.js';
import { partBounds } from '../src/weapon-parts.js';
import { hitsToDrop } from '../src/ballistics.js';
import { ammoTypes, weaponSpec } from '../src/kit.js';

const passes = (key, config) => gunFigures(key, config).through.filter(item => item.kept > 0).map(item => item.id);
const load = (ammoType, velocity = 'supersonic') => ({ ammoType, velocity });

test('every gun has figures that can be shown', () => {
  assert.equal(allGuns.length, 34);
  for (const key of allGuns) {
    const { through, hits, name, ...rest } = gunFigures(key);
    assert.ok(name);
    for (const [figure, value] of Object.entries(rest)) assert.ok(Number.isFinite(value) && value > 0, `${key} ${figure} is ${value}`);
    assert.equal(hits.vest, hitsToDrop(weaponSpec(key), ammoTypes.standard, 'vest'));
    assert.equal(through.length, obstacles.length);
  }
});

test('obstacles go from the easiest to the hardest, and all cost something', () => {
  for (const { id, cost } of obstacles) assert.ok(cost > 0, id);
  assert.deepEqual(obstacles.map(o => o.id), [...obstacles].sort((a, b) => a.cost - b.cost).map(o => o.id));
});

test('what a round goes through depends on the gun and its ammunition', () => {
  assert.ok(passes('pistol:glock19').includes('wall') && !passes('pistol:glock19').includes('nightstand'));
  assert.ok(passes('rifle:m4urgi').includes('nightstand') && !passes('rifle:m4urgi').includes('washer'));
  assert.ok(passes('rifle:m4urgi', load('solid')).length > passes('rifle:m4urgi').length);
  assert.ok(passes('rifle:m4urgi', load('hollow')).length < passes('rifle:m4urgi').length);
  for (const key of allGuns) assert.equal(passes(key, load('solid')).includes('brick'), !!weaponSpec(key).breaksMasonry, `${key} and brick`);
});

test('comparing a gun with itself shows no difference, and a longer bar is always better', () => {
  const m4 = { key: 'rifle:m4urgi', config: load('standard') };
  assert.ok(compareGuns(m4, m4).every(row => row.verdict === 'same' && row.share === row.before));
  for (const key of allGuns) for (const row of compareGuns({ key, config: load('standard') }, m4)) {
    assert.ok(row.share > 0 && row.share <= 1, `${key} ${row.key}`);
    if (row.verdict === 'better') assert.ok(row.share >= row.before, `${key} ${row.key}`);
    if (row.verdict === 'worse') assert.ok(row.share <= row.before, `${key} ${row.key}`);
  }
  const draw = compareGuns({ key: 'pistol:glock19', config: load('standard') }, m4).find(row => row.key === 'draw');
  assert.equal(draw.verdict, 'better', 'a pistol comes out faster');
});

test('nothing overlaps or leaves the bench, whatever you carry', () => {
  assert.deepEqual([...benchOrder].sort(), Object.keys(items).sort(), 'every item has a place');
  const kits = Object.keys(weapons).flatMap(primary => Object.keys(weapons).filter(id => id !== primary).map(alternate => {
    const kit = defaultLoadout(); assignSlot(kit, 'alternate', alternate); assignSlot(kit, 'primary', primary);
    // The longest of each kind, suppressed.
    for (const id of [primary, alternate]) { kit.weapons[id].suppressor = true; if (modelSets[id]) kit.weapons[id].model = Object.keys(modelSets[id]).sort((a, b) => gunSize(`${id}:${b}`, true)[0] - gunSize(`${id}:${a}`, true)[0])[0]; }
    return kit;
  }));
  for (const kit of [defaultLoadout(), ...kits]) for (const aspect of [0.9, 1.36, 1.7]) {
    const { width, height, cells } = layBench(kit, aspect), name = `${kit.primary} and ${kit.alternate} at ${aspect}`;
    assert.ok(Math.abs(width / height - aspect) < 1e-6);
    assert.equal(cells.length, 2 + Object.keys(items).length);
    for (const [i, a] of cells.entries()) {
      assert.ok(Math.abs(a.x) + a.w / 2 <= width / 2 + 1e-6 && Math.abs(a.z) + a.h / 2 <= height / 2 + 1e-6, `${a.id} is off the bench: ${name}`);
      for (const b of cells.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 - 1e-6 || Math.abs(a.z - b.z) >= (a.h + b.h) / 2 - 1e-6, `${a.id} is on ${b.id}: ${name}`);
    }
  }
});

test('the bench does not move when only quantities change', () => {
  const few = defaultLoadout(), many = defaultLoadout();
  for (const id of Object.keys(items)) { few.items[id] = 0; many.items[id] = items[id].max; }
  assert.deepEqual(layBench(few), layBench(many));
});

test('a pile holds as many as you packed', () => {
  for (const [id, item] of Object.entries(items)) for (let n = 0; n <= item.max; n++) {
    const spots = pile(id, n);
    assert.equal(spots.length, n);
    assert.equal(new Set(spots.map(spot => spot.slice(0, 3).map(v => v.toFixed(3)).join())).size, n, `${n} ${id} in ${n} different places`);
  }
});

test('everything you can carry has a model, and goggles are the size of goggles', () => {
  for (const id of Object.keys(items)) assert.ok(toolModels[id] ?? wornModels[id], id);
  for (const { parts } of Object.values(wornModels)) {
    const body = parts.filter(p => p.shape !== 'sweep').map(partBounds), span = axis => Math.max(...body.map(b => b.max[axis])) - Math.min(...body.map(b => b.min[axis]));
    assert.ok(span(0) > 0.09 && span(0) < 0.13, 'about as wide as a face');
    assert.ok(span(2) > 0.07 && span(2) < 0.12);
  }
});

test('room names on the plans never print over each other', async () => {
  const { roomNames, planFit, siteBounds } = await import('../src/plan-view.js'), { maps } = await import('../src/maps/index.js');
  for (const map of Object.values(maps)) for (let level = 0; level < (map.levels?.length ?? 1); level++) {
    const rooms = (map.rooms ?? []).filter(room => Math.round((room.elevation ?? 0) / 3.2) === level), names = roomNames(rooms, planFit(siteBounds(map, level), 800, 560));
    assert.ok(names.length >= rooms.length * 0.6, `${map.name} ${level}: ${names.length} of ${rooms.length} rooms named`);
    for (const [i, a] of names.entries()) for (const b of names.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= a.w + b.w || Math.abs(a.z - b.z) >= a.h + b.h, `${a.lines} and ${b.lines}`);
  }
});
