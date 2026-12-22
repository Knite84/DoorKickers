// Faults an independent review found in the teammate, one test each.
import test from 'node:test';
import assert from 'node:assert/strict';
import { courtyard } from '../src/maps/courtyard.js';
import { resolveMap } from '../src/maps/index.js';
import { defaults } from '../src/rules.js';
import { placePoint } from '../src/route.js';
import { createMission, distance, stepMission } from '../src/simulation.js';
import { giveRoute, mateLine, orderMate } from '../src/teammate.js';
import { shootGun } from '../src/weapons.js';
import { gunFor } from '../src/kit.js';
import { elevation, propHeight } from '../src/world.js';
import { mateFate } from '../src/teammate.js';

const wall = (x, z, w, d, material = 'drywall') => ({ center: [x, z], size: [w, d], material, destructible: material === 'drywall' });
const open = { ...courtyard, bounds: { minX: -12, maxX: 12, minZ: -8, maxZ: 8 }, walls: [], doors: [], windows: [], props: [], patrols: [[[6, 0], [6, 0.1]], [[-6, 4], [-6, 5]]], entries: { courtyard: { position: [0, 0] } }, spawn: [0, 0], extraction: { position: [-9, -6], radius: 1.5 } };
const rules = { ...defaults, guardVariation: false, guardCount: 0, armoredGuards: 0, teammate: 'quiet', invulnerable: true };
const point = (x, z, note = 'move', elevation = 0) => ({ position: [x, z], elevation, note });
function ready(map = open, options = rules, points = []) { const state = createMission(map, options); state.status = 'active'; giveRoute(state, points); return state; }
function run(state, map, seconds, options = rules, until = () => false, delta = 0.05) {
  for (let t = 0; t < seconds; t += delta) { if (until()) return t; stepMission(state, map, options, delta, { x: 0, z: 0 }); state.events.length = 0; }
  return until() ? seconds : Infinity;
}
const holes = state => state.wallPieces.filter(piece => piece.hp <= 0).length;
const leaving = (state, map) => { state.collected = true; state.leftExit = true; state.player = [...map.extraction.position]; state.playerY = map.extraction.elevation ?? 0; };

test('wherever you stop in the exit, somebody following you comes the last steps', () => {
  for (let angle = 0; angle < 6.2; angle += 0.4) for (const away of [2.0, 2.1, 2.2, 3.2]) {
    const state = ready(); orderMate(state, 'follow'); leaving(state, open);
    state.player = [-9 + Math.cos(angle) * 1.4, -6 + Math.sin(angle) * 1.4]; state.mate.position = [-9 + Math.cos(angle) * (1.4 + away), -6 + Math.sin(angle) * (1.4 + away)];
    if (Math.abs(state.mate.position[1]) > 7.6 || state.mate.position[0] < -11.6) continue;
    assert.ok(run(state, open, 20, rules, () => state.status === 'complete') < 20, `${angle.toFixed(1)} ${away}: ${state.mate.position}`); assert.equal(mateFate(state), 'out');
  }
});

test('called out, a quiet one does not stay hidden from a calm guard', () => {
  const map = { ...open, walls: [wall(1, 3, 0.2, 6, 'masonry')], patrols: [[[-3, 0], [-3, 0.1]]] }, options = { ...rules, guardCount: 1, patrolSpeed: 0, awareness: 0 }, state = ready(map, options);
  leaving(state, map); state.mate.position = [2.5, 3]; state.guards[0].heading = 0; orderMate(state, 'follow');
  assert.ok(run(state, map, 40, options, () => state.status === 'complete') < 40, `${mateLine(state).text} ${state.mate.position}`);
});

test('a point right above or below them is on the other floor', () => {
  const map = resolveMap('martelli'), top = placePoint(map, [6, -5], 1, 1), below = placePoint(map, top.position, 0, 1), state = ready(map, rules, [top, below]);
  orderMate(state); assert.ok(run(state, map, 90, rules, () => state.mate.next === 2 || state.mate.order === 'hold') < 90);
  assert.equal(state.mate.next, 2, state.mate.said.text); assert.ok(Math.abs(state.mate.elevation - below.elevation) < 0.3);
});

test('before a flashbang they walk up to a lock that is out of reach', () => {
  const shut = { ...open, walls: [wall(3, -4.4, 0.2, 7.8, 'masonry'), wall(3, 4.4, 0.2, 7.8, 'masonry')], doors: [{ position: [3, 0], size: [0.2, 1], locked: true }] };
  for (const x of [0.7, 1, 1.3]) {
    const state = ready(shut, rules, [point(x, 0, 'flash'), point(6, 0)]); orderMate(state); run(state, shut, 10, rules, () => state.mate.order === 'hold'); orderMate(state);
    assert.ok(run(state, shut, 25, rules, () => state.mate.next === 2) < 25, `from ${x}: ${mateLine(state).text}`); assert.equal(state.mate.flashbangs, 1);
  }
});

const split = { ...open, walls: [wall(3, 0, 0.2, 15.9)] };
test('a breach you call off is still there to do', () => {
  const state = ready(split, rules, [point(1.6, 0, 'breach'), point(6, 0)]); orderMate(state); run(state, split, 10, rules, () => state.mate.order === 'hold');
  orderMate(state); run(state, split, 0.3); orderMate(state); assert.equal(holes(state), 0, 'called off in time');
  orderMate(state); assert.ok(run(state, split, 15, rules, () => state.mate.next === 2) < 15, state.mate.said.text); assert.ok(holes(state) > 0);
});

test('sent off the point, they go back to it for the breach', () => {
  const state = ready(split, rules, [point(1.6, 0, 'breach'), point(6, 0)]); orderMate(state); run(state, split, 10, rules, () => state.mate.order === 'hold');
  state.mate.position = [0, 3]; orderMate(state); assert.ok(run(state, split, 20, rules, () => state.mate.next === 2) < 20, state.mate.said.text); assert.ok(holes(state) > 0);
});

test('a breach or flashbang at the last point happens too', () => {
  for (const note of ['breach', 'flash']) {
    const state = ready(split, rules, [point(1.6, 0, note)]); state.mate.position = [-1, 0]; orderMate(state); run(state, split, 10, rules, () => state.mate.order === 'hold');
    assert.equal(mateLine(state).go, 'Go'); orderMate(state); assert.equal(run(state, split, 4, rules, () => false), Infinity);
    assert.ok(note === 'breach' ? holes(state) > 0 : state.mate.flashbangs === 1, note); assert.equal(state.mate.order, 'hold'); assert.equal(mateLine(state).go, 'Follow me');
  }
});

test('their shots never hit the captive', () => {
  const map = { ...open, captives: [{ position: [4, 0], elevation: 0, name: 'here' }] }, options = { ...rules, objective: 'rescue' }, state = ready(map, options);
  assert.ok(state.captive); state.mate.position = [0, 0]; state.captive.position = [4, 0]; state.captive.kneel = 0; state.captive.status = 'waiting';
  for (const y of [0.4, 0.9, 1.3, 1.6]) shootGun(state, map, options, gunFor(state.inventory, 'pistol'), [0.4, y, 0], [1, 0, 0], state.mate);
  assert.equal(state.captive.health, 100);
});

test('climbing on furniture does not send them to another height', () => {
  const map = resolveMap('martelli'), wandered = []; let tried = 0;
  for (const prop of map.props) {
    const base = elevation(prop), height = propHeight(prop); if (height <= 0.6 || height > 1.35 || tried >= 25) continue;
    const beside = placePoint(map, prop.position, Math.round(base / 3.2), 2.5); if (!beside) continue;
    const state = ready(map); state.player = [...prop.position]; state.playerY = base + height; state.mate.position = [...beside.position]; state.mate.elevation = beside.elevation; orderMate(state, 'follow'); tried++;
    if (run(state, map, 5, rules, () => distance(state.mate.position, state.player) > 4) < 5) wandered.push(`${prop.kind} ${prop.position}`);
  }
  assert.ok(tried > 10); assert.deepEqual(wandered, []);
});

test('walking up and down without getting nearer counts as stuck, and the lawn slope is no trap', () => {
  const map = resolveMap('martelli'), goal = placePoint(map, [11.1, -4.3], 1, 1), from = placePoint(map, [14.1, -5], 0, 2) ?? placePoint(map, [14.1, -5], 1, 2);
  for (const delta of [1 / 60, 0.1]) { const state = ready(map, rules, [goal]); state.mate.position = [...from.position]; state.mate.elevation = from.elevation; orderMate(state); assert.ok(run(state, map, 60, rules, () => state.mate.next === 1, delta) < 60, `${mateLine(state).text} ${state.mate.position}`); }
});

test('a guard they have just stunned is nothing to hide from', () => {
  const options = { ...rules, guardCount: 1, patrolSpeed: 0, awareness: 0 }, state = ready(open, options, [point(9, 4)]);
  state.guards[0].heading = Math.PI; state.guards[0].stunnedUntil = 60; orderMate(state); run(state, open, 1.5, options);
  assert.equal(state.mate.order, 'route', state.mate.said.text); assert.ok(!state.mate.hide);
});

test('a breach is wide enough to walk through, whatever sections the wall is made of', () => {
  const pieces = { ...open, walls: [wall(3, -4.25, 0.2, 7.4), wall(3, 0, 0.2, 0.5), wall(3, 4.25, 0.2, 7.4), wall(3, -0.4, 0.2, 0.3), wall(3, 0.4, 0.2, 0.3)] };
  const state = ready(pieces, rules, [point(1.6, 0, 'breach'), point(5, 0)]); orderMate(state); run(state, pieces, 10, rules, () => state.mate.order === 'hold'); orderMate(state);
  assert.ok(run(state, pieces, 8, rules, () => state.mate.next === 2) < 8, state.mate.said.text);
});

test('left behind and picking a lock do not outlast their cause', () => {
  const state = ready(); leaving(state, open); run(state, open, 0.1); state.mate.left = true; state.collected = false; state.player = [0, 0]; run(state, open, 1); assert.ok(!state.mate.left, 'you came back for them');
  state.mate.order = 'route'; state.mate.points = [point(6, 0)]; state.mate.picking = 1; orderMate(state); assert.notEqual(mateLine(state).text, 'PICKING A LOCK');
});
