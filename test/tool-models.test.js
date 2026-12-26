import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { items } from '../src/kit.js';
import { toolModels, heldParts, worldParts } from '../src/tool-models.js';
import { finishes, partBounds, BORE } from '../src/weapon-parts.js';
import { buildParts } from '../src/weapon-mesh.js';
import { toolPose, toolMoves, moveFor, movement } from '../src/tool-handling.js';
import { tumble } from '../src/tool-view.js';
import { createHandling } from '../src/weapon-handling.js';
import { createMission } from '../src/simulation.js';
import { defaults } from '../src/rules.js';
import { courtyard } from '../src/maps/courtyard.js';
import { equip } from '../src/kit.js';
import { useEquipment, thrown } from '../src/equipment.js';

const all = Object.entries(toolModels), triangles = parts => parts.length ? buildParts(parts).attributes.position.count / 3 : 0;
const loose = ['grenade', 'flashbang', 'molotov', 'detcord', 'claymore'];

test('everything you can take in hand has a model with a hand on it', () => {
  assert.deepEqual(all.map(([id]) => id).sort(), Object.keys(items).filter(id => !items[id].wearable).sort());
  for (const [id, model] of all) {
    assert.ok(model.parts.some(p => p.role === 'hand'), id);
    assert.ok(model.parts.every(p => finishes[p.finish] && Number.isInteger(p.color)), id);
    assert.ok(toolMoves[moveFor(id)] > 0, `${id} has no movement`);
    const arms = model.parts.filter(p => p.arm); assert.ok(arms.length >= 3 && arms.every(p => p.role === 'hand' && p.arm.every(Number.isFinite)), `${id} forearm`);
    assert.equal(model.parts.some(p => p.moves === 'support'), !!model.wide, `${id}: two hands on the wide ones only`);
  }
});

test('overall sizes are close to the published ones', () => {
  // Millimetres. A grenade's ring and lever stand out sideways, so its length and ball are measured.
  const published = { grenade: 90, flashbang: 133, knife: 298, axe: 468, crowbar: 610, claymore: 216 };
  for (const [id, length] of Object.entries(published)) { const long = Math.max(...toolModels[id].size) * 1000; assert.ok(Math.abs(long / length - 1) < 0.06, `${id}: ${Math.round(long)} mm, should be about ${length}`); }
  const width = Math.max(...worldParts('grenade').map(p => partBounds(p)).map(({ min, max }) => max[0] - min[0])) * 1000;
  assert.ok(Math.abs(width - 64) < 3, `the grenade is ${width.toFixed(0)} mm across`);
});

test('every part is closed with its faces outwards', () => {
  const [a, b, c, middle] = [0, 1, 2, 3].map(() => new THREE.Vector3());
  for (const [id, model] of all) for (const [n, part] of model.parts.entries()) {
    const geometry = buildParts([part]), p = geometry.attributes.position; let volume = 0;
    geometry.computeBoundingBox(); geometry.boundingBox.getCenter(middle);
    for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i).sub(middle); b.fromBufferAttribute(p, i + 1).sub(middle); c.fromBufferAttribute(p, i + 2).sub(middle); volume += a.dot(b.cross(c)); }
    assert.ok(volume > 0, `${id} part ${n} (${part.shape}, ${part.finish}) is inside out`);
  }
});

test('fingers touch what they hold', () => {
  const triangle = new THREE.Triangle(), nearest = new THREE.Vector3(), tip = new THREE.Vector3();
  for (const [id] of all) {
    const held = buildParts(heldParts(id).filter(p => p.role !== 'hand')).attributes.position;
    for (const side of ['right', 'support']) {
      const gaps = heldParts(id).filter(p => p.role === 'hand' && (p.moves ?? 'right') === side && p.finish === 'glove' && p.path.length >= 8).map(p => {
        const { p: end, r } = p.path.at(-1); tip.set(...end); let gap = Infinity;
        for (let i = 0; i < held.count; i += 3) { triangle.a.fromBufferAttribute(held, i); triangle.b.fromBufferAttribute(held, i + 1); triangle.c.fromBufferAttribute(held, i + 2); gap = Math.min(gap, triangle.closestPointToPoint(tip, nearest).distanceTo(tip)); }
        return gap - Math.max(...r);
      });
      if (side === 'support' && !gaps.length) continue;
      assert.ok(gaps.length >= 4, `${id}: ${gaps.length} fingers`);
      assert.ok(Math.max(...gaps) < 0.016, `${id} ${side}: fingertips are ${gaps.map(g => (g * 1000).toFixed(1))} mm off`);
    }
  }
});

test('tools cost little to draw', () => {
  for (const [id] of all) assert.ok(triangles(heldParts(id)) <= 9000, `${id} in hand: ${triangles(heldParts(id))}`);
  for (const id of loose) assert.ok(triangles(worldParts(id)) <= 3500, `${id} in the world: ${triangles(worldParts(id))}`);
});

test('a thrown grenade leaves its pin and lever behind, and a claymore stands on the ground', () => {
  for (const id of ['grenade', 'flashbang']) assert.ok(worldParts(id).length < heldParts(id).filter(p => p.role !== 'hand').length, id);
  // A claymore is placed with its middle 0.15 m up.
  const lowest = Math.min(...worldParts('claymore').map(p => partBounds(p).min[1])) - BORE;
  assert.ok(Math.abs(lowest + 0.15) < 0.006, `its feet are ${(-lowest * 1000).toFixed(0)} mm below its middle`);
  assert.ok(Math.max(...worldParts('detcord').map(p => partBounds(p).max[2])) < 0.002, 'a charge sinks into the wall it is on');
});

const handled = (id, count = 2) => ({ elapsed: 1, inventory: { equipped: id, items: { [id]: count } }, toolUse: { id, at: 1 } });
test('using a tool moves it and brings it back to rest', () => {
  const h = createHandling();
  for (const [id] of all) {
    const state = handled(id), span = toolMoves[moveFor(id)], at = t => { state.elapsed = 1 + t * span; return toolPose(h, state, {}, id, { time: 0 }); };
    const rest = at(1.5), end = at(0.999);
    let moved = 0; for (let t = 0; t < 1; t += 0.05) moved = Math.max(moved, Math.hypot(...at(t).position.map((v, i) => v - rest.position[i])));
    assert.ok(moved > 0.08, `${id} moves ${moved.toFixed(2)} m`);
    assert.ok(Math.hypot(...end.position.map((v, i) => v - rest.position[i])) < 0.01, `${id} jumps back`);
    // No jump between one frame and the next, once it has started.
    for (let t = 0.02; t < 1; t += 0.02) { const [p] = movement(moveFor(id), t), [q] = movement(moveFor(id), t - 0.02); assert.ok(Math.hypot(...p.map((v, i) => v - q[i])) < 0.08, `${id} jumps at ${t}`); }
  }
});

test('the hand is empty after a throw, and gone when none are left', () => {
  const h = createHandling(), state = handled('grenade', 1);
  assert.equal(toolPose(h, state, {}, 'grenade').item, false);
  state.elapsed = 2; assert.equal(toolPose(h, state, {}, 'grenade').item, true);
  state.inventory.items.grenade = 0; assert.equal(toolPose(h, state, {}, 'grenade'), null);
  assert.equal(toolPose(h, state, {}, 'rifle'), null);
});

const map = { ...courtyard, walls: [{ center: [0, 0], size: [8, 0.2] }], doors: [], props: [], windows: [], patrols: [] };
test('the game notes when a tool is used, and a charge knows which way its wall faces', () => {
  const state = createMission(map, { ...defaults, guardCount: 0 }); state.status = 'active'; state.elapsed = 5; state.player = [0, 1.2];
  assert.ok(equip(state, 'axe')); useEquipment(state, map, defaults, [0, 1.5, 6], [0, 0, 1]);
  assert.deepEqual(state.toolUse, { id: 'axe', at: 5 }, 'a swing at nothing is still drawn');
  assert.equal(state.nextUse, 0, 'but it costs no time');
  equip(state, 'detcord'); useEquipment(state, map, defaults, [0, 1.5, 1.2], [0, 0, -1]);
  assert.equal(state.devices.length, 1); assert.deepEqual(state.devices[0].normal.map(v => v + 0), [0, 0, 1]);
  assert.equal(state.toolUse.id, 'detcord');
});

test('a thrown thing tumbles in the air and rolls lying down', () => {
  const q = new THREE.Quaternion(), axis = () => new THREE.Vector3(0, 0, 1).applyQuaternion(q), up = new THREE.Vector3(0, 1, 0);
  q.setFromUnitVectors(new THREE.Vector3(0, 0, -1), up);
  const before = q.clone(); tumble(q, { velocity: [6, 3, 0] }, 0.03, 1 / 60); assert.ok(before.angleTo(q) > 0.05);
  for (let i = 0; i < 60; i++) tumble(q, { velocity: [2, 0, 0] }, 0.03, 1 / 60);
  assert.ok(Math.abs(axis().y) < 0.02, 'it lies level'); assert.ok(Math.abs(axis().x) < 0.05, 'across the way it rolls');
  const still = q.clone(); tumble(q, { velocity: [0, 0, 0], settled: true }, 0.03, 1 / 60); assert.ok(still.angleTo(q) < 1e-6);
  for (const id of ['grenade', 'flashbang', 'molotov']) assert.ok(toolModels[id].lies < thrown.radius, id);
});

test('the knife has a straight back, and its edge sweeps up to meet it at the point', () => {
  const [blade] = toolModels.knife.parts, p = buildParts([blade]).attributes.position, rows = new Map();
  // The outline of the blade from the side: how high and how low it reaches every 4 mm, from the guard to the point.
  for (let i = 0; i < p.count; i += 3) for (const [a, b] of [[i, i + 1], [i + 1, i + 2], [i + 2, i]]) for (let z = -8; z >= -176; z -= 4) {
    const za = p.getZ(a) * 1000, zb = p.getZ(b) * 1000; if (za === zb || (za - z) * (zb - z) > 0) continue;
    const y = (p.getY(a) + (p.getY(b) - p.getY(a)) * (z - za) / (zb - za) - BORE) * 1000, row = rows.get(z) ?? [Infinity, -Infinity];
    rows.set(z, [Math.min(row[0], y), Math.max(row[1], y)]);
  }
  const lows = [...rows.values()].map(r => r[0]), highs = [...rows.values()].map(r => r[1]);
  assert.equal(rows.size, 43);
  assert.ok(Math.max(...highs) - Math.min(...highs) < 0.5, `the back bends by ${(Math.max(...highs) - Math.min(...highs)).toFixed(1)} mm`);
  assert.ok(lows.every((y, i) => !i || y >= lows[i - 1] - 0.01), 'the edge only ever climbs');
  assert.ok(lows.at(-1) - lows[0] > 25, `the edge climbs ${(lows.at(-1) - lows[0]).toFixed(1)} mm`);
});
