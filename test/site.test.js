import { test } from 'node:test';
import assert from 'node:assert/strict';
import { martelli } from '../src/maps/martelli.js';
import { maps } from '../src/maps/index.js';
import { createMission, stepMission } from '../src/simulation.js';
import { defaults } from '../src/rules.js';
import { stairHeight, supportHeight } from '../src/world.js';
import { segmentClear } from '../src/combat.js';
import { detonateCharges } from '../src/equipment.js';
import { navigationFor, reachableCells } from '../src/navigation.js';
import { siteFor, siteKinds, rampHeight, outskirtHeight, triangleNormal, fenceFor, fenceKinds, fence } from '../src/site.js';
import { buildWallPieces } from '../src/destruction.js';
import { openTreadsFor } from '../src/stair-dress.js';

// Plan pixels as in src/maps/martelli.js.
const point = (x, z) => [(x - 600) * 0.02, (z - 500) * 0.02];
const state = createMission(martelli, { ...defaults, guardCount: 0 });

test('both side yards slope from the front grade down to the lake grade', () => {
  for (const x of [-100, 1350]) {
    assert.ok(Math.abs(stairHeight(martelli, point(x, 45))) < 0.05, `lake end at ${x}`);
    const top = x < 600 ? 470 : 640;
    assert.ok(Math.abs(stairHeight(martelli, point(x, top)) - 3.2) < 0.05, `front end at ${x}`);
    // Past the top the front-grade earth carries on at the same height.
    assert.ok(Math.abs(supportHeight(state, martelli, point(x, top + 30), 3.3) - 3.2) < 0.01, `front grade beyond ${x}`);
  }
});

test('a level strip at Main grade runs along each side wall', () => {
  for (const [x, z] of [[200, 195], [200, 270], [1180, 300], [1240, 600]]) {
    assert.equal(stairHeight(martelli, point(x, z)), null, `no ramp at ${x}, ${z}`);
    assert.ok(Math.abs(supportHeight(state, martelli, point(x, z), 3.3) - 3.2) < 0.01, `strip at ${x}, ${z}`);
  }
});

test('the earth under a slope stops shots and sight', () => {
  // Low across the west slope, from the lake lawn toward the garage end.
  assert.equal(segmentClear(state, martelli, [point(-100, 20)[0], 0.6, point(-100, 20)[1]], [point(-100, 450)[0], 0.6, point(-100, 450)[1]]), false);
});

test('the lake keeps well clear of the deck stairs, with lawn to walk on in between', () => {
  const lake = martelli.scenery.find(item => item.kind === 'lake'), shore = lake.center[1] + lake.size[1] / 2;
  const landing = Math.min(...martelli.floors.map(floor => floor.center[1] - floor.size[1] / 2));
  assert.ok(landing - shore > 10, `only ${landing - shore} m of grass`);
  assert.ok(martelli.bounds.minZ < shore, 'the water can be reached on foot');
});

test('the front yard runs on to a street, and the ground carries on level past the map', () => {
  const { minX, maxX, minZ, maxZ } = martelli.bounds, garage = point(0, 930)[1];
  const street = martelli.floors.find(item => item.material === 'asphalt'), near = street.center[1] - street.size[1] / 2;
  assert.ok(near - garage > 12, 'front yard depth'); assert.ok(street.size[1] > 6, 'street width');
  for (const { center: [x, z], size: [w, d], kind } of martelli.outskirts) {
    assert.ok(siteKinds.includes(kind), kind);
    assert.ok(x + w / 2 <= minX + 1e-6 || x - w / 2 >= maxX - 1e-6 || z + d / 2 <= minZ + 1e-6 || z - d / 2 >= maxZ - 1e-6, `${kind} at ${x}, ${z} is inside the map`);
  }
  for (const x of [minX, maxX]) for (const z of [-8, -4, 0, 10, 19.7, 21, 25]) {
    const inner = [x * 0.98, z];
    assert.ok(Math.abs((stairHeight(martelli, inner) ?? supportHeight(state, martelli, inner, 3.3)) - outskirtHeight(martelli, [x * 1.02, z])) < 0.03, `side edge at ${x}, ${z}`);
  }
});

test('the player and guards can cross the street and come back up both kerbs', () => {
  const rules = { ...defaults, guardCount: 0 }, far = martelli.bounds.maxZ - 0.5;
  for (const x of [-7, 1.45, 9]) {                                        // driveway, front walk, over the verge
    const crossing = createMission(martelli, rules); crossing.status = 'active'; crossing.player = [x, 15]; crossing.playerY = 3.2;
    let lowest = 9;
    for (const [z, way] of [[far, 1], [15, -1]]) {
      for (let i = 0; i < 900 && (z - crossing.player[1]) * way > 0.1; i++) {
        stepMission(crossing, martelli, rules, 1 / 30, { x: 0, z: way });
        lowest = Math.min(lowest, crossing.playerY);
      }
      assert.ok(Math.abs(crossing.player[1] - z) < 0.3, `stopped at ${crossing.player} going ${way}`);
    }
    assert.ok(lowest > 3.1 && lowest < 3.13, `lowest ${lowest}`);
  }
  const graph = navigationFor(state, martelli), id = ([x, z]) => graph.plane + Math.round((z - graph.z0) / graph.cell) * graph.width + Math.round((x - graph.x0) / graph.cell);
  const yard = reachableCells(graph, id([1.54, 12]));
  for (const spot of [[-7, 25], [1.5, far], [14, 25], [-14, 20]]) assert.ok(yard[id(spot)], `guards reach ${spot}`);
});

test('slopes and deck stairs join the front yard to the lake lawn for guards', () => {
  const graph = navigationFor(state, martelli);
  const id = ([x, z], y) => graph.bases.indexOf(y) * graph.plane + Math.round((z - graph.z0) / graph.cell) * graph.width + Math.round((x - graph.x0) / graph.cell);
  const lake = reachableCells(graph, id(point(600, -60), 0));
  for (const [where, y] of [[point(-100, 600), 3.2], [point(1350, 800), 3.2], [point(478, 145), 3.2]]) {
    assert.ok(lake[id(where, y)], `lake lawn reaches ${where} at ${y}`);
  }
});

test('the deck stairs drop to a mid landing and on to the patio', () => {
  assert.ok(Math.abs(stairHeight(martelli, point(695, 8)) - 3.2) < 0.1);
  assert.ok(Math.abs(supportHeight(state, martelli, point(670, -115), 1.7) - 1.6) < 0.01, 'landing');
  assert.ok(stairHeight(martelli, point(645, 8)) < 0.1, 'foot of the lower flight');
});

test('tree trunks are cover: they stop shots, stand on the ground and survive det cord', () => {
  assert.ok(martelli.trees.length >= 3);
  for (const tree of martelli.trees) {
    const ground = stairHeight(martelli, tree.position) ?? 3.2;
    assert.ok(Math.abs(tree.base - ground) < 0.05, 'trunk base on the ground');
    const y = tree.base + 1.2, [x, z] = tree.position;
    assert.equal(segmentClear(state, martelli, [x - 1.5, y, z], [x + 1.5, y, z]), false, 'trunk blocks a shot');
  }
  const blasted = createMission(martelli, { ...defaults, guardCount: 0 });
  blasted.status = 'active';
  const trunks = blasted.wallPieces.filter(p => p.tree);
  assert.equal(trunks.length, martelli.trees.length);
  blasted.devices.push({ type: 'detcord', position: [...trunks[0].center], wall: trunks[0].wall });
  detonateCharges(blasted, martelli, { ...defaults, destructibleWalls: true });
  assert.ok(trunks.every(p => p.hp === Infinity), 'det cord leaves trunks standing');
});

test('retaining walls hold the higher grade and site geometry faces outward', () => {
  for (const wall of martelli.retainingWalls) wall.top.forEach((top, i) => assert.ok(top >= wall.bottom[i] - 1e-9));
  const triangles = siteFor(martelli);
  assert.deepEqual([...new Set(triangles.map(t => t.kind))].sort(), [...siteKinds].sort());
  for (const t of triangles) assert.ok(Math.hypot(...triangleNormal(t.points)) > 0, 'no degenerate triangles');
  for (const slope of martelli.slopes) assert.equal(rampHeight(slope, slope.from), slope.bottom);
});

test('maps without site dressing get none', () => {
  for (const [id, map] of Object.entries(maps)) if (!map.surfaces) assert.deepEqual(siteFor(map), [], id);
});

// --- 4.3 leftovers: fence, shrubs, curbs and open-tread deck stairs (all drawn only)
test('the iron fence follows the ground, has posts, rails and pickets, and leaves the front open', () => {
  const boxes = fenceFor(martelli);
  for (const kind of ['post', 'rail', 'picket', 'curb']) assert.ok(boxes.some(box => box.kind === kind), kind);
  assert.ok(boxes.every(box => fenceKinds.includes(box.kind) && box.size.every(v => v > 0)));
  // pickets never float: each reaches down to the ground its fence stands on
  const west = boxes.filter(box => box.kind === 'picket' && Math.abs(box.center[0] - (-195 - 600) * 0.02) < 0.01);
  assert.ok(west.length > 100);
  assert.ok(Math.min(...west.map(box => box.center[1] - box.size[1] / 2)) < 0.15, 'reaches the lake grade');
  assert.ok(Math.max(...west.map(box => box.center[1] - box.size[1] / 2)) > 3, 'reaches the front grade');
  assert.ok(boxes.filter(box => box.kind === 'picket').every(box => box.size[1] <= fence.height + 0.1 + 0.06 + 1e-9));
  // The front is open: nothing drawn across the yard's street end, which people walk through.
  assert.ok(boxes.filter(box => box.kind !== 'curb' && box.center[1] > 3.2).every(box => Math.abs(box.center[0]) > 15.7), 'fence across the front');
});

test('fence, shrubs and curbs are drawn only: no collision, no wall pieces', () => {
  const plain = { ...martelli, fences: [], shrubs: [], curbs: [] };
  assert.equal(buildWallPieces(martelli).length, buildWallPieces(plain).length);
  assert.ok(martelli.shrubs.length > 10 && martelli.shrubs.every(shrub => shrub.radius > 0));
  for (const map of Object.values(maps)) if (!map.surfaces) assert.deepEqual(fenceFor(map), []);
});

test('the deck stairs draw open treads over unchanged solid steps', () => {
  const open = martelli.stairs.filter(stair => stair.open);
  assert.equal(open.length, 2);
  const pieces = buildWallPieces(martelli), treads = openTreadsFor(martelli, pieces);
  assert.equal(treads.filter(t => t.kind === 'tread').length, 32);
  assert.equal(treads.filter(t => t.kind === 'stringer').length, 64);
  // The steps still collide (they are the same pieces as before) and are flagged so the scene skips them.
  assert.equal(pieces.filter(p => p.stair && p.open).length, 32);
  for (const tread of treads) assert.ok(pieces[tread.piece].open && pieces[tread.piece].stair);
  // Foot support is untouched: the flights still end at the deck and the patio.
  const state = createMission(martelli, defaults);
  for (const stair of open) {
    const middle = [(stair.from[0] + stair.to[0]) / 2, (stair.from[1] + stair.to[1]) / 2];
    assert.ok(Math.abs(stairHeight(martelli, middle) - (stair.bottom + stair.top) / 2) < 1e-9);
  }
  assert.ok(state.wallPieces.filter(p => p.open).every(p => p.hp === Infinity));
});
