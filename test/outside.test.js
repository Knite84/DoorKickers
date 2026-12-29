import { test } from 'node:test';
import assert from 'node:assert/strict';
import { larkwater as map } from '../src/maps/larkwater.js';
import { harlow } from '../src/maps/harlow.js';
import { createMission, distance, stepMission, jump } from '../src/simulation.js';
import { supportHeight } from '../src/world.js';
import { fireWeapon } from '../src/weapons.js';
import { shotMarks } from '../src/impacts.js';
import { goalText, rulesAt } from '../src/objectives.js';
import { distanceToLine, inside } from '../src/neighborhoods/layout.js';
import { defaults } from '../src/rules.js';
import { defaultLoadout } from '../src/kit.js';

const { outside } = map, rules = rulesAt(map, { ...defaults, objective: 'walk', unlimitedAmmo: true });
function at(position, height, base = rules) {
  const state = createMission(map, base, defaultLoadout()); state.status = 'active';
  if (position) { state.player = [...position]; state.playerY = height ?? outside.support(position) ?? 3.2; }
  return state;
}
function walk(state, to, { seconds = 20, near = 0.4 } = {}) {   // straight there, or as far as the way allows
  for (let t = 0; t < seconds && distance(state.player, to) > near; t += 0.05) stepMission(state, map, rules, 0.05, { x: to[0] - state.player[0], z: to[1] - state.player[1] });
  return distance(state.player, to) <= near;
}

test('Larkwater is Harlow House unchanged, with somewhere to walk around it', () => {
  for (const key of ['walls', 'doors', 'windows', 'props', 'decor', 'slopes', 'floors', 'bounds', 'stairs']) assert.equal(map[key], harlow[key], key);
  assert.equal(outside.houses.length, 118);
  const state = at();
  assert.deepEqual(state.guards, []); assert.equal(state.mate, null); assert.equal(goalText(state, map), 'Look around. Pause to leave.');
  state.player = [...map.extraction.position]; stepMission(state, map, rules, 0.05, { x: 0, z: 0 });
  assert.equal(state.status, 'active', 'a walk does not end at the exit');
});

test('every way in stands on a street, clear of everything', () => {
  for (const [id, entry] of Object.entries(map.entries)) {
    const state = at(null, null, { ...rules, entryPoint: id }); assert.deepEqual(state.player, entry.position, id);
    stepMission(state, map, rules, 0.05, { x: 0, z: 0 });
    assert.ok(Math.abs(state.playerY - 3.2) < 0.12, `${id} at ${state.playerY}`); assert.deepEqual(state.player, entry.position, id);
  }
});

test('you can walk out of the yard on every open side, and back in', () => {
  // Along the street both ways, over the road, and past the ends of the side fences by the lake.
  for (const [from, to] of [[[0, 25], [40, 25]], [[0, 25], [-40, 25]], [[0, 25], [0, 33]], [[13, -14], [22, -14]], [[-13, -14], [-22, -14]]]) {
    const state = at(from, from[1] < 0 ? 0 : 3.12);
    assert.ok(walk(state, to), `${from} to ${to}, stopped at ${state.player}`); assert.ok(Math.abs(state.playerY - outside.support(to)) < 0.1, `height at ${to}`);
    assert.ok(walk(state, from), `back to ${from}, stopped at ${state.player}`);
  }
});

test('the ground meets the yard without a step anywhere people can cross', () => {
  const state = at(), own = p => supportHeight(state, map, p, 3.6), road = p => outside.support(p);
  for (let z = -24.5; z < 29.4; z += 0.1) for (const side of [-1, 1]) assert.ok(Math.abs(own([side * 15.9, z]) - road([side * 16.05, z])) < 0.12, `x ${side * 16}, z ${z.toFixed(1)}: ${own([side * 15.9, z])} and ${road([side * 16.05, z])}`);
  for (let x = -15.8; x < 15.9; x += 0.1) assert.ok(Math.abs(own([x, 29.35]) - road([x, 29.6])) < 0.12, `street at ${x}`);
});

test('fences stop a walk but can be jumped', () => {
  const state = at([20, 10]); assert.equal(walk(state, [12, 10], { seconds: 4 }), false); assert.ok(state.player[0] > 15.9);
  const jumper = at([17.2, 10]); let up = false;
  for (let i = 0; i < 60; i++) { if (!up && jumper.player[0] < 16.9) up = jump(jumper, map); stepMission(jumper, map, rules, 1 / 60, { x: -1, z: 0, running: true }); }
  assert.ok(up && jumper.player[0] < 15.5, `landed at ${jumper.player}`);
});

test('nobody gets into a closed house or the lake, however they push', () => {
  let seed = 11; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const hits = (p, h) => { const dx = p[0] - h.x, dz = p[1] - h.z; return Math.abs(dx * h.c - dz * h.s) < h.w / 2 + 0.19 && Math.abs(dx * h.s + dz * h.c) < h.d / 2 + 0.19; };   // people are round, so they cut corners a little
  for (const house of outside.houses) {
    const angle = random() * 7; let p = [house.x + Math.cos(angle) * 17, house.z + Math.sin(angle) * 17];
    if (inside(p, outside.lake) || outside.houses.some(h => hits(p, h))) continue;
    for (let i = 0; i < 400; i++) {
      const way = Math.atan2(house.z - p[1], house.x - p[0]) + Math.sin(i / 25) * 1.2, next = outside.slide(p, [p[0] + Math.cos(way) * 0.1, p[1] + Math.sin(way) * 0.1], outside.support(p) ?? 3.2);
      assert.ok(distance(p, next) < 0.6, 'no jumps'); p = next;
      assert.ok(!hits(p, house), house.id); assert.ok(!inside(p, outside.lake));
    }
  }
  for (let i = 0; i < outside.lake.length; i += 5) {
    const [x, z] = outside.lake[i], out = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [x + a * 6, z + b * 6]).find(p => !inside(p, outside.lake) && distanceToLine(p, outside.lake, true) > 1);
    if (!out) continue;
    let p = out; for (let n = 0; n < 150; n++) { const d = distance(p, [x, z]) || 1, dx = (x - out[0]) / 6, dz = (z - out[1]) / 6; p = outside.slide(p, [p[0] + dx * 0.1, p[1] + dz * 0.1], 0); assert.ok(d >= 0 && !inside(p, outside.lake), `lake at ${out}`); }
  }
});

test('walking along an angled wall keeps its speed', () => {
  for (const h of outside.houses.filter((_, i) => i % 6 === 0)) {
    let p = h.at(-h.w / 2 + 2, -h.d / 2 - 0.28); const start = p, way = [0.7071 * h.c + 0.7071 * h.s, -0.7071 * h.s + 0.7071 * h.c];
    for (let i = 0; i < 60; i++) p = outside.slide(p, [p[0] + way[0] * 0.058, p[1] + way[1] * 0.058], h.base);
    assert.ok(distance(p, start) > 60 * 0.058 * 0.7, h.id);
  }
});

test('every street and sidewalk can be walked from end to end', () => {
  for (const road of outside.roads) for (const side of [0, 5.7, -5.7]) {
    let p = null, height = 0;
    for (let i = 1; i < road.points.length; i++) {
      const [ax, az] = road.points[i - 1], [bx, bz] = road.points[i], length = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / length, dz = (bz - az) / length;
      for (let s = 0; s < length; s += 0.5) {
        const to = [ax + dx * s - dz * side, az + dz * s + dx * side];
        if (outside.inLot(to, 1)) { p = null; continue; }
        if (p) { p = outside.slide(p, to, height); assert.ok(distance(p, to) < 0.02, `${road.id} is blocked at ${to}`); assert.ok(Math.abs(outside.support(p) - height) < 0.12); }
        p = to; height = outside.support(p);
      }
    }
  }
});

test('shots and grenades meet the ground, the closed houses and the trees out here', () => {
  const house = outside.houses.find(h => h.id === 'over-the-road'), front = house.at(-3, house.d / 2 + 8), wall = house.at(-3, 0), state = at(front);
  const eye = [front[0], state.playerY + 1.65, front[1]], shot = fireWeapon(state, map, rules, eye, [wall[0] - front[0], 0, wall[1] - front[1]]);
  assert.ok(Math.abs(Math.hypot(...shot.position.map((v, i) => v - eye[i])) - 8) < 0.05); assert.ok(shotMarks(state, map, shot).marks.length === 1);
  const down = outside.ray([60, 4.85, 25], [0.6, -0.8, 0]); assert.equal(down.kind, 'ground'); assert.ok(Math.abs(4.85 - down.distance * 0.8 - outside.support([60 + down.distance * 0.6, 25])) < 0.01);
  assert.equal(outside.ray([60, 4.85, 25], [0, 1, 0]), null);
  const slab = outside.solids([59.9, 3, 24.9], [60.1, 3.5, 25.1])[0]; assert.ok(Math.abs(slab.center[1] + 0.5 - 3.2) < 0.01);
});

test('a step outside stays cheap', () => {
  const state = at([60, 25]); stepMission(state, map, rules, 1 / 60, { x: 1, z: 0 });
  const start = performance.now(); for (let i = 0; i < 600; i++) stepMission(state, map, rules, 1 / 60, { x: 1, z: Math.sin(i / 40), running: true });
  assert.ok((performance.now() - start) / 600 < 1.5);
});

test('the neighborhood stays within its drawing budget', async () => {
  const { createNeighborhoodMesh } = await import('../src/neighborhood-mesh.js'), { group } = createNeighborhoodMesh(map, material => material);
  let meshes = 0, triangles = 0;
  group.traverse(({ isMesh, geometry }) => {
    if (!isMesh) return;
    const { position } = geometry.attributes; meshes++; triangles += (geometry.index?.count ?? position.count) / 3;
    assert.ok(position.array.every(Number.isFinite));
  });
  // All of it at once; what is in view is less than half, and has a budget of 60 calls and 250,000 triangles a pass.
  assert.ok(meshes <= 90 && triangles <= 400_000, `${meshes} meshes, ${triangles} triangles`);
});
