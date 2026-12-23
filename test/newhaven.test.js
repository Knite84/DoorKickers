import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newhaven as map } from '../src/maps/newhaven.js';
import { resolveMap } from '../src/maps/index.js';
import { createMission, stepMission, interact, obstacles, intersectsBox } from '../src/simulation.js';
import { climbWindow } from '../src/window-traversal.js';
import { navigationFor, reachableCells } from '../src/navigation.js';
import { segmentClear } from '../src/combat.js';
import { removeUnsupportedPieces } from '../src/destruction.js';
import { defaults } from '../src/rules.js';
import { inside, propHeight, supportHeight } from '../src/world.js';

// Plan units as in src/maps/newhaven.js.
const point = (x, z) => [(x - 512) * 0.026, (z - 420) * 0.026];
const main = 3.2, front = main - 0.54, back = 0.54;
const rules = { ...defaults, guardCount: 0, awareness: 0, invulnerable: true };
function ready(entryPoint = 'courtyard') { const state = createMission(map, { ...rules, entryPoint }); state.status = 'active'; return state; }
function walk(state, ...stops) {
  for (const [x, z] of stops) {
    const target = point(x, z); let steps = 0;
    for (; steps < 1500 && state.status === 'active' && Math.hypot(target[0] - state.player[0], target[1] - state.player[1]) > 0.06; steps++) {
      map.doors.forEach((door, index) => { if (Math.abs(door.elevation - state.playerY) < 0.6 && Math.hypot(door.position[0] - state.player[0], door.position[1] - state.player[1]) < 1.4) state.doors[index] = true; });
      const before = [...state.player];
      stepMission(state, map, rules, 0.015, { x: target[0] - state.player[0], z: target[1] - state.player[1] });
      assert.notDeepEqual(state.player, before, `blocked at ${state.player.map((v, i) => Math.round(v / 0.026 + [512, 420][i]))}, y=${state.playerY.toFixed(2)}, heading to ${x},${z}`);
    }
    assert.ok(steps < 1500, `failed to reach ${x},${z}`);
  }
}
const at = (state, height) => assert.ok(Math.abs(state.playerY - height) < 0.03, `standing at ${state.playerY}, expected ${height}`);

test('New Haven is selectable and both ways in start on open ground', () => {
  assert.equal(resolveMap('newhaven'), map);
  for (const [entryPoint, height] of [['courtyard', front], ['west gallery', back]]) {
    const state = ready(entryPoint); stepMission(state, map, rules, 0.1, { x: 0, z: 0 }); at(state, height);
    assert.ok(!obstacles(map, state.doors, state.wallPieces, true, state.playerY).some(box => intersectsBox(state.player, state.player, box, 0.28)));
  }
  assert.equal(removeUnsupportedPieces(ready().wallPieces).length, 0);
});
test('walk in at the front, down the return stair to storage, and out again with the archive', () => {
  const state = ready(), route = [[667, 560], [667, 460], [655, 398], [600, 398], [500, 350], [488, 190], [385, 190], [385, 141], [285, 141], [285, 98], [380, 98], [380, 330], [480, 345], [730, 345], [730, 420], [840, 510]];
  walk(state, ...route.slice(0, 2)); at(state, main);
  walk(state, ...route.slice(2)); at(state, 0);
  assert.match(interact(state, map), /secured/i);
  walk(state, ...[...route].reverse(), [667, 880]);
  assert.equal(state.status, 'complete');
});
test('the back yard steps down to the pit, and the pit door opens on the family room', () => {
  const state = ready('west gallery'); walk(state, [639, -60], [639, 30]); at(state, 0);
  walk(state, [530, 107], [470, 107], [400, 210]); at(state, 0);
});
test('the garage is entered from the driveway and climbs three steps to its lobby', () => {
  const state = ready(); state.player = point(180, 860); state.playerY = front;
  walk(state, [180, 700], [300, 600], [348, 560]); at(state, front);
  walk(state, [348, 440], [348, 356], [400, 356]); at(state, main);
});
test('guards and players can walk to every room', () => {
  const state = ready(), graph = navigationFor(state, map), start = Object.values(map.entries);
  for (const entry of start) {
    let source = 0, near = Infinity;
    graph.heights.forEach((height, id) => { const [x, z] = graph.point(id), away = Math.hypot(x - entry.position[0], z - entry.position[1]); if (!graph.blocked[id] && Math.abs(height - entry.elevation) < 0.1 && away < near) { near = away; source = id; } });
    const seen = reachableCells(graph, source);
    for (const room of map.rooms) assert.ok(seen.some((yes, id) => yes && Math.abs(graph.heights[id] - room.elevation) < 0.1 && inside(graph.point(id), room.center, room.size)), `${room.name} at ${room.elevation} from ${entry.label}`);
  }
});
test('posts, patrols, captives and the archive stand on clear floor', () => {
  const state = ready();
  const places = [...map.posts, ...map.captives, map.objective, map.extraction, ...map.patrols.flatMap((path, i) => path.map(position => ({ name: `patrol ${i}`, position, elevation: map.guardElevations[i] })))];
  for (const { name, label, position, elevation } of places) {
    assert.ok(!obstacles(map, state.doors, state.wallPieces, true, elevation).some(box => intersectsBox(position, position, box, 0.28)), `${name ?? label} is blocked`);
    assert.ok(Math.abs(supportHeight(state, map, position, elevation) - elevation) < 0.05, `${name ?? label} has no floor`);
  }
});
test('no furniture stands inside a wall, a doorway or another piece', () => {
  const box = o => { const [x, z] = o.position ?? o.center; return [x - o.size[0] / 2, z - o.size[1] / 2, x + o.size[0] / 2, z + o.size[1] / 2]; };
  const overlap = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.012 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.012;
  map.props.forEach((prop, i) => {
    const low = prop.elevation ?? 0, high = low + propHeight(prop), here = `${prop.kind} at ${prop.position.map(v => v.toFixed(2))}, ${low.toFixed(2)}`;
    for (const wall of map.walls) assert.ok(!(wall.elevation < high && wall.elevation + wall.height > low + 0.05 && overlap(box(prop), box(wall))), `${here} is in a wall`);
    for (const door of map.doors) { const zone = { position: door.position, size: door.size.map(v => Math.max(v, 1.0) - (v > 0.5 ? 0.1 : 0)) }; assert.ok(Math.abs(door.elevation - low) > 1 || !overlap(box(prop), box(zone)), `${here} blocks a door`); }
    for (const other of map.props.slice(i + 1)) if (prop.kind !== 'chair' && other.kind !== 'chair') assert.ok(Math.abs((other.elevation ?? 0) - low) > 1 || !overlap(box(prop), box(other)), `${here} overlaps ${other.kind}`);
  });
});
test('ground-floor windows are ways in and out: from the front lawn to Main, from the back yard to Foundation', () => {
  const state = ready(); state.windowHealth.fill(0);
  const through = (from, y, near, elevation, landed) => {
    state.player = point(...from); state.playerY = y; const [x, z] = point(...near);
    const index = map.windows.findIndex(w => w.elevation === elevation && Math.hypot(w.position[0] - x, w.position[1] - z) < 0.1);
    assert.match(climbWindow(state, map, index), /^Climbed/, `window at ${near}`); at(state, landed);
  };
  through([559, 540], front, [559, 506], main, main); through([804, 595], front, [804, 562], main, main);
  through([200, 40], back, [200, 72], 0, 0); through([200, 105], 0, [200, 72], 0, back);
  through([768, 60], back, [768, 95], 0, 0);
});
test('rooms the plan closes off stay closed, and the floor separates the stories', () => {
  const state = ready(), seen = (a, b, y) => segmentClear(state, map, [point(...a)[0], y + 1.2, point(...a)[1]], [point(...b)[0], y + 1.2, point(...b)[1]], -1, { glass: false });
  assert.equal(seen([600, 160], [600, 360], main) || seen([520, 200], [520, 480], main), true, 'great room and dining are one space');
  for (const [a, b, y] of [[[690, 262], [730, 262], main], [[180, 240], [236, 240], main], [[150, 250], [150, 300], main], [[690, 440], [730, 470], main], [[590, 450], [640, 450], 0], [[280, 440], [330, 430], 0], [[780, 330], [780, 380], 0], [[260, 120], [285, 120], 0]])
    assert.equal(seen(a, b, y), false, `${a} sees ${b}`);
  const [x, z] = point(600, 320); assert.equal(segmentClear(state, map, [x, 1.65, z], [x, 4.85, z], -1, { glass: false }), false);
});
