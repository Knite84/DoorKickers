import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maps, resolveMap } from '../src/maps/index.js';
import { missions, missionMap } from '../src/missions.js';
import { defaults } from '../src/rules.js';
import { createMission, distance, stepMission } from '../src/simulation.js';
import { drawPlan, drawRoute, planFit, siteBounds } from '../src/plan-view.js';
import { addPoint, finishRun, followRoute, loadRoutes, maxPoints, movePoint, notePoint, onFloor, placePoint, planningState, removePoint, routeKey, routeLegs, routeLength, routeStart, saveRoutes, skipPoint, startRun, validateRoute } from '../src/route.js';

const house = resolveMap('harlow'), lodge = resolveMap('lodge');
const at = (map, position, level) => placePoint(map, position, level);
const legsFor = (map, points, entry = 'courtyard') => routeLegs(planningState(map), map, routeStart(map, entry), points);

test('a click becomes a place to stand on that floor, or nothing', () => {
  const main = at(house, [-2, -3], 1); assert.ok(Math.abs(main.elevation - 3.2) < 0.3); assert.ok(distance(main.position, [-2, -3]) < 0.4); assert.equal(main.note, 'move');
  assert.ok(at(house, [-2, -3], 0).elevation < 0.3, 'the same spot downstairs');
  assert.equal(at(house, [500, 500], 1), null); assert.equal(at(house, [4, -13], 1), null, 'over the lake lawn there is no Main floor');
  for (const map of Object.values(maps)) for (let level = 0; level < (map.levels?.length ?? 1); level++) for (let x = map.bounds.minX; x < map.bounds.maxX; x += 2.3) for (let z = map.bounds.minZ; z < map.bounds.maxZ; z += 2.3) {
    const point = at(map, [x, z], level); if (!point) continue;
    assert.equal(Math.round(point.elevation / 3.2), level, `${map.id}: a point shows on the floor it was drawn on`);
  }
});

test('points go after the chosen one, and can be moved, noted and removed', () => {
  const p = (x, note = 'move') => ({ position: [x, 0], elevation: 0, note });
  let { points, index } = addPoint([], p(1)); assert.equal(index, 0);
  ({ points, index } = addPoint(points, p(3), index)); ({ points, index } = addPoint(points, p(2), 0));
  assert.deepEqual([points.map(q => q.position[0]), index], [[1, 2, 3], 1]);
  const noted = notePoint(points, 1, 'breach'); assert.equal(noted[1].note, 'breach'); assert.equal(points[1].note, 'move', 'the old list is left alone');
  assert.deepEqual(movePoint(noted, 1, p(9)).map(q => [q.position[0], q.note]), [[1, 'move'], [9, 'breach'], [3, 'move']], 'moving keeps the note');
  assert.deepEqual(removePoint(points, 1).map(q => q.position[0]), [1, 3]);
  let many = []; for (let i = 0; i < maxPoints + 5; i++) many = addPoint(many, p(i)).points;
  assert.equal(many.length, maxPoints);
});

test('the line goes through doors and up stairs, not through walls', () => {
  const closet = at(house, missionMap('ledger').objective.position, 1), [leg] = legsFor(house, [closet]);
  assert.ok(!leg.blocked && !leg.straight && leg.path.length > 5);
  assert.ok(distance(leg.path[0].position, routeStart(house, 'courtyard').position) < 0.01 && distance(leg.path.at(-1).position, closet.position) < 0.01, 'it starts and ends on the points');
  const down = at(house, [5.7, 3.3], 0), [stairs] = legsFor(house, [down]);
  assert.ok(!stairs.blocked && stairs.path.some(p => p.elevation > 3) && stairs.path.at(-1).elevation < 0.2);
  assert.ok(onFloor(stairs.path, 0).length && onFloor(stairs.path, 1).length, 'part of it is drawn on each floor');
  for (const line of onFloor(stairs.path, 1)) for (const p of line) assert.ok(p.elevation > 1.4);
  assert.ok(routeLength(legsFor(house, [closet])) >= distance(routeStart(house, 'courtyard').position, closet.position));
});

test('after a breach the line goes straight on; without a way through it says so', () => {
  const inside = at(house, [-2, -3], 1), through = at(house, [6, -5], 1);
  const [, walked] = legsFor(house, [inside, through]), [, breached] = legsFor(house, [{ ...inside, note: 'breach' }, through]);
  assert.ok(!walked.straight && breached.straight && !breached.blocked); assert.equal(breached.path.length, 2);
  const sealed = { ...resolveMap('courtyard'), stairs: [], props: [], windows: [], doors: [], walls: [[0, -3, 6.2, 0.2], [0, 3, 6.2, 0.2], [-3, 0, 0.2, 6.2], [3, 0, 0.2, 6.2]].map(([x, z, w, d]) => ({ center: [x, z], size: [w, d], material: 'masonry' })) };
  const [leg] = legsFor(sealed, [{ position: [0, 0], elevation: 0, note: 'move' }]);
  assert.equal(leg.blocked, true); assert.equal(leg.path.length, 2);
});

test('a line through a locked door is marked', () => {
  const locked = lodge.doors.filter(door => door.locked); assert.ok(locked.length);
  let found = 0;
  for (const door of locked) for (const side of [-1, 1]) {
    const across = door.size[0] < door.size[1] ? 0 : 1, to = [...door.position], from = [...door.position]; to[across] += side * 1.2; from[across] -= side * 1.2;
    const points = [from, to].map(p => at(lodge, p, 0)); if (points.some(p => !p)) continue;
    if (legsFor(lodge, points)[1].locked) found++;
  }
  assert.ok(found > 0);
  assert.ok(legsFor(house, [at(house, [-2, -3], 1)]).every(leg => !leg.locked));
});

test('following a route: points in order, each once, with the way you really went', () => {
  const rules = { ...defaults, guardCount: 0 }, map = resolveMap('courtyard'), state = createMission(map, rules); state.status = 'active';
  const p = (x, z, note = 'move') => ({ position: [x, z], elevation: 0, note }), [x, z] = state.player;
  const run = startRun(state, map, [p(x, z - 2, 'wait'), p(x + 2, z - 2), p(x, z - 2)]);
  assert.equal(run.owner, 'player'); assert.equal(run.legs.length, 3);
  assert.equal(followRoute(run, state, map), null); assert.equal(run.next, 0);
  state.player = [x, z - 2]; assert.equal(followRoute(run, state, map).note, 'wait'); assert.equal(followRoute(run, state, map), null);
  assert.equal(run.next, 1, 'passing point 3 on the way out does not skip point 2');
  state.playerY = 3.2; state.player = [x + 2, z - 2]; followRoute(run, state, map); assert.equal(run.next, 1, 'the floor above is not the point');
  state.playerY = 0; followRoute(run, state, map); assert.equal(run.next, 2);
  state.elapsed = 9; skipPoint(run); assert.equal(run.next, 3); assert.equal(run.reached, 2); skipPoint(run); assert.equal(run.next, 3);
  assert.ok(run.track.length >= 3);
});

test('the track stays small however long you play', () => {
  const map = resolveMap('courtyard'), state = { player: [0, 0], playerY: 0, elapsed: 0 }, run = startRun(state, map, []);
  for (let i = 0; i < 40000; i++) { state.player = [i * 0.5 % 20, (i % 7)]; followRoute(run, state, map); }
  assert.ok(run.track.length <= 6000 && run.track.length > 1000);
  const last = run.track.at(-1).position; assert.ok(Math.hypot(last[0] - state.player[0], last[1] - state.player[1]) <= run.spacing);
});

test('a real walk along the drawn line reaches every point', () => {
  const map = missionMap('ledger'), rules = { ...defaults, guardCount: 0, captiveSeed: 1 }, state = createMission(map, rules); state.status = 'active';
  const points = [at(map, map.objective.position, 1), at(map, map.extraction.position, 1)], run = startRun(state, map, points);
  for (const leg of run.legs) for (const { position: to } of leg.path) for (let t = 0; t < 4 && distance(state.player, to) > 0.15 && state.status === 'active'; t += 1 / 30) {
    map.doors.forEach((door, i) => { if (distance(door.position, state.player) < 1) state.doors[i] = true; });
    stepMission(state, map, rules, 1 / 30, { x: to[0] - state.player[0], z: to[1] - state.player[1] }); followRoute(run, state, map);
  }
  assert.equal(run.reached, 2, `stopped at ${state.player} after ${run.reached}`);
});

test('saved routes: kept per mission, belonging to a person, and bad ones dropped', () => {
  const box = {}, storage = { getItem: key => box[key] ?? null, setItem: (key, value) => { box[key] = value; } };
  assert.notEqual(routeKey(missionMap('ledger')), routeKey(missionMap('guest'))); assert.notEqual(routeKey(missionMap('ledger')), routeKey(house));
  const good = [at(house, [-2, -3], 1)];
  saveRoutes({ [routeKey(house)]: { owner: 'player', points: good } }, storage);
  assert.deepEqual(validateRoute(loadRoutes(storage)[routeKey(house)], house), good); assert.equal(Object.values(JSON.parse(Object.values(box)[0]))[0].owner, 'player');
  for (const bad of [null, 5, 'x', [], {}, { points: 'x' }, { points: [null, 3, {}, { position: ['a', 1], elevation: 0 }, { position: [1e9, 0], elevation: 0 }, { position: [0, 0], elevation: NaN }] }]) assert.deepEqual(validateRoute(bad, house), []);
  assert.equal(validateRoute({ points: [{ ...good[0], note: '<b>' }] }, house)[0].note, 'move');
  assert.equal(validateRoute({ points: Array(500).fill(good[0]) }, house).length, maxPoints);
  for (const junk of ['{', '7', '[]', 'null']) { box[Object.keys(box)[0]] = junk; assert.deepEqual(loadRoutes(storage), {}); }
  assert.deepEqual(loadRoutes(null), {});
});

test('the plan turns a click back into the place it shows, and draws routes on every map', () => {
  const calls = [], ctx = new Proxy({}, { get: (_, name) => typeof name === 'string' ? (...args) => { calls.push([name, args]); } : undefined, set: () => true });
  for (const map of [...Object.values(maps), ...Object.keys(missions).map(missionMap)]) for (let level = 0; level < (map.levels?.length ?? 1); level++) {
    const fit = planFit(siteBounds(map, level), 640, 480), [x, z] = fit.place(fit.x(1.5), fit.z(-2.5));
    assert.ok(Math.abs(x - 1.5) < 1e-9 && Math.abs(z + 2.5) < 1e-9);
    const drawn = drawPlan(ctx, map, level, 640, 480), point = at(map, map.extraction.position, level); calls.length = 0;
    drawRoute(ctx, drawn, level, { legs: point ? legsFor(map, [point]) : [], points: point ? [point] : [], selected: 0, track: [{ position: [0, 0], elevation: level * 3.2 }, { position: [1, 0], elevation: level * 3.2 }] });
    assert.ok(calls.some(([name]) => name === 'stroke'));
  }
});

test('the garage and every other place you can stand accept a point on the floor that shows them', () => {
  const garage = at(house, [-6, 3], 1); assert.ok(garage && Math.abs(garage.elevation - 2.48) < 0.02);
  assert.equal(legsFor(house, [garage])[0].blocked, false);
});

test('no part of a line is missing between floors', () => {
  const pairs = [[house, [5.7, 3.3], 0], [house, [4, -11], 0], [lodge, [0, 0], 1], [lodge, [6, 6], 1]];
  for (const [map, position, level] of pairs) {
    const point = at(map, position, level); assert.ok(point);
    const [leg] = legsFor(map, [point]), shown = [0, 1].flatMap(floor => onFloor(leg.path, floor));
    for (let i = 1; i < leg.path.length; i++) for (const t of [0.02, 0.25, 0.5, 0.75, 0.98]) {
      const [a, b] = [leg.path[i - 1], leg.path[i]], p = [0, 1].map(axis => a.position[axis] + (b.position[axis] - a.position[axis]) * t);
      const covered = shown.some(steps => steps.some((step, n) => { if (!n) return false; const q = steps[n - 1].position, r = step.position, long = distance(q, r); return Math.abs(distance(q, p) + distance(p, r) - long) < 1e-6; }));
      assert.ok(covered, `${map.id}: a gap at ${p}`);
    }
  }
  const steep = [{ position: [0, 0], elevation: 0 }, { position: [10, 0], elevation: 3.2 }];
  assert.ok([0, 1].every(floor => onFloor(steep, floor).length === 1), 'a blocked leg between floors shows on both');
});

test('the locked-door warning covers the whole width of a door', () => {
  for (const door of lodge.doors.filter(item => item.locked)) {
    const wide = door.size[0] > door.size[1] ? 0 : 1, across = 1 - wide;
    for (const offset of [-0.35, 0, 0.35]) {
      const points = [-1.2, 1.2].map(side => { const p = [...door.position]; p[wide] += offset * door.size[wide]; p[across] += side; return at(lodge, p, Math.round(door.elevation / 3.2)); });
      if (points.some(p => !p)) continue;
      const leg = legsFor(lodge, points)[1]; if (routeLength([leg]) > 4) continue;   // it went round
      assert.ok(leg.locked, `door at ${door.position}, ${offset}`);
    }
  }
});

test('a point behind a wall is not reached from this side', () => {
  const state = createMission(house, { ...defaults, guardCount: 0 }); state.status = 'active';
  const point = at(house, [7.3, 1.7], 0), other = at(house, [7.3, 0.9], 0);
  state.player = [...other.position]; state.playerY = other.elevation;
  const run = startRun(state, house, [point]); assert.ok(distance(point.position, other.position) < 0.9);
  assert.equal(followRoute(run, state, house), null); assert.equal(run.reached, 0);
  state.player = [...point.position]; followRoute(run, state, house); assert.equal(run.reached, 1);
});

test('a last point in the exit counts when the mission is won at its edge', () => {
  for (const id of Object.keys(missions)) {
    const map = missionMap(id), state = createMission(map, { ...defaults, guardCount: 0 }), end = at(map, map.extraction.position, Math.round(map.extraction.elevation / 3.2));
    const run = startRun(state, map, [end, end]); finishRun(run, map); assert.equal(run.reached, 2, id);
    const early = startRun(state, map, [at(map, [0, -3], 1), end]); finishRun(early, map); assert.equal(early.reached, 0, 'points you skipped do not count');
  }
});

test('stored notes of any kind are safe', () => {
  const point = at(house, [-2, -3], 1);
  for (const note of [{ toString: 1, valueOf: 1 }, null, 3, 'constructor']) assert.equal(validateRoute({ points: [{ ...point, note }] }, house)[0].note, 'move');
});

test('the drawn line can be walked exactly, on every map', () => {
  let state0 = 7; const random = () => (state0 = state0 * 16807 % 2147483647) / 2147483647;
  for (const map of Object.values(maps)) {
    const rules = { ...defaults, guardCount: 0, objective: 'rescue' }; let caught = 0, walked = 0;
    for (let n = 0; n < 80; n++) {
      const spot = () => at(map, [map.bounds.minX + random() * (map.bounds.maxX - map.bounds.minX), map.bounds.minZ + random() * (map.bounds.maxZ - map.bounds.minZ)], Math.floor(random() * (map.levels?.length ?? 1)));
      const from = spot(), to = spot(); if (!from || !to) continue;
      const state = createMission(map, rules); state.status = 'active'; state.player = [...from.position]; state.playerY = from.elevation; state.doors.fill(true); state.lockedDoors?.fill(false); state.captive = null;
      const [leg] = routeLegs(planningState(map), map, from, [to]); if (leg.blocked) continue;
      walked++;
      let stopped = false;
      for (const { position: goal } of leg.path.slice(1)) { let t = 0; const limit = 2 + distance(state.player, goal); for (; t < limit && distance(state.player, goal) > 0.12; t += 1 / 30) { const away = distance(state.player, goal); stepMission(state, map, rules, 1 / 30, { x: goal[0] - state.player[0], z: goal[1] - state.player[1], pace: Math.min(1, away * 8) }); } if (t >= limit) { stopped = true; break; } }
      if (stopped) caught++;
    }
    assert.ok(walked > 10 && caught <= Math.max(1, walked * 0.05), `${map.id}: caught on ${caught} of ${walked}`);
  }
});
