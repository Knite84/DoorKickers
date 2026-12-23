import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courtyard } from '../src/maps/courtyard.js';
import { martelli } from '../src/maps/martelli.js';
import { newhaven } from '../src/maps/newhaven.js';
import { defaults } from '../src/rules.js';
import { createMission, movePlayer } from '../src/simulation.js';
import { openDoor, stepDoors } from '../src/door-motion.js';
import { chooseSwing, doorFrame, openLeaf, rayDoor, swing } from '../src/door-swing.js';
import { fireWeapon } from '../src/weapons.js';
import { equip } from '../src/kit.js';
import { useEquipment, detonateCharges } from '../src/equipment.js';
import { shotMarks } from '../src/impacts.js';
import { doorCenter } from '../src/world.js';

const rules = { ...defaults, guardCount: 0 };
// A lone door in the open, along x or z, opened from its near side and left to swing.
function opened(axis, extra = {}) {
  const door = { position: [0, 0], size: axis === 'x' ? [1, 0.16] : [0.16, 1], elevation: 0, ...extra };
  const map = { ...courtyard, bounds: { minX: -12, maxX: 12, minZ: -12, maxZ: 12 }, walls: [], floors: undefined, doors: [door], props: [], decor: [], windows: [], ceilings: [], rooms: [], patrols: [] };
  const state = createMission(map, rules); state.status = 'active'; state.player = [-6, -6];
  openDoor(state, map, 0, axis === 'x' ? [0, -1] : [-1, 0]);
  for (let i = 0; i < 120; i++) { state.elapsed += 1 / 60; stepDoors(state, map, 1 / 60, movePlayer); }
  assert.ok(Math.abs(state.leaves[0].angle - swing.open) < 1e-6, 'stands open');
  const middle = openLeaf(state, map, 0).pointOut(doorCenter(door));
  // Square on to the open leaf, from its broad side.
  const from = axis === 'x' ? [middle[0] - 2, middle[1], middle[2]] : [middle[0], middle[1], middle[2] - 2];
  return { state, map, door, middle, from, way: middle.map((v, i) => (v - from[i]) / 2) };
}

test('an open door is damaged by shots, and falls apart when they add up', () => {
  for (const axis of ['x', 'z']) for (const hinge of [-1, 1]) {
    const { state, map, from, way, middle } = opened(axis, { hinge });
    equip(state, 'rifle'); state.elapsed = 10;
    assert.ok(Math.hypot(middle[0], middle[2]) > 0.5, 'the leaf is beside the doorway');
    let shots = 0;
    while (state.doorHealth[0] > 0 && shots < 20) { state.elapsed += 1; const shot = fireWeapon(state, map, rules, from, way); shots++; assert.equal(shot.doorHit, 0, `${axis} ${hinge}`); }
    assert.ok(shots > 1 && state.doorHealth[0] === 0); assert.equal(state.doors[0], true);
    state.elapsed += 1; assert.equal(fireWeapon(state, map, rules, from, way).doorHit, null, 'nothing left to hit');
  }
});

test('a shot through the open doorway itself meets nothing', () => {
  const { state, map } = opened('x');
  equip(state, 'rifle'); state.elapsed = 10;
  assert.equal(rayDoor(state, map, 0, [0, 1.2, -3], [0, 0, 1], 80), null);
  assert.equal(fireWeapon(state, map, rules, [0, 1.2, -3], [0, 0, 1]).doorHit, null); assert.equal(state.doorHealth[0], state.doorMaxHealth[0]);
});

test('an axe and a blast damage an open door too, and a charge can be stuck to it', () => {
  const near = ({ from, way }) => from.map((v, i) => v + way[i]);
  const chop = opened('z'); chop.state.elapsed = 10; chop.state.inventory.items.axe = 1; chop.state.inventory.equipped = 'axe';
  assert.equal(useEquipment(chop.state, chop.map, rules, near(chop), chop.way), 'Door damaged.');
  assert.ok(chop.state.doorHealth[0] < chop.state.doorMaxHealth[0]);
  const charge = opened('x'); charge.state.elapsed = 10; charge.state.inventory.items.detcord = 1; charge.state.inventory.equipped = 'detcord';
  useEquipment(charge.state, charge.map, rules, near(charge), charge.way);
  const [device] = charge.state.devices; assert.equal(device.door, 0);
  assert.ok(device.normal.reduce((sum, v, i) => sum + v * charge.way[i], 0) < -0.98, 'lies flat on the face it was put on');
  assert.equal(detonateCharges(charge.state, charge.map, rules), 1); assert.equal(charge.state.doorHealth[0], 0);
});

test('holes are kept where the leaf hangs shut, and debris flies where it stands', () => {
  const { state, map, from, way, middle } = opened('x');
  equip(state, 'rifle'); state.elapsed = 10;
  const { bursts, marks } = shotMarks(state, map, fireWeapon(state, map, rules, from, way).pellets[0]), hole = marks.find(mark => mark.owner.kind === 'door');
  assert.ok(Math.abs(Math.abs(hole.point[2]) - 0.08) < 1e-6 && Math.abs(hole.point[0]) <= 0.5, 'on the face of the shut leaf');
  assert.ok(Math.hypot(...bursts[0].point.map((v, i) => v - middle[i])) < 0.2);
});

test('every door keeps the same hinge whoever opens it, so its handle can stay at the other end', () => {
  for (const map of [martelli, newhaven]) {
    const state = createMission(map, rules);
    map.doors.forEach((door, index) => {
      const { alongX } = doorFrame(door), by = side => alongX ? [door.position[0], door.position[1] + side] : [door.position[0] + side, door.position[1]];
      const hinges = [null, by(-1), by(1)].map(opener => chooseSwing(state, map, door, opener).hinge);
      assert.ok(hinges.every(hinge => hinge === hinges[0]), `${map.id} door ${index}: ${hinges}`);
    });
  }
});
