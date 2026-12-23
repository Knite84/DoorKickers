// Physics (docs/IMPROVEMENT_PLAN.md, effort 11): steady steps, thrown things that bounce, hits with
// weight, furniture that shields, doors with a leaf that moves, and furniture you can shove.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courtyard } from '../src/maps/courtyard.js';
import { martelli } from '../src/maps/martelli.js';
import { defaults } from '../src/rules.js';
import { createMission, interact, stepMission } from '../src/simulation.js';
import { STEP, createClock, drawBetween, remember } from '../src/steady.js';
import { fireWeapon } from '../src/weapons.js';
import { damageGuard } from '../src/combat.js';
import { piece, furnitureBoxes, furnitureBounds } from '../src/furniture.js';
import { crossing, stopsPistols } from '../src/furniture-makeup.js';
import { doorMotion, openDoor } from '../src/door-motion.js';
import { swing } from '../src/door-swing.js';
import { isLoose, shoveTarget, shoving, slide } from '../src/shove.js';
import { propAt, propBox } from '../src/world.js';

const rules = { ...defaults, guardCount: 1, awareness: 0, patrolSpeed: 0, friendlyFire: true };
const bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
const open = { ...courtyard, bounds, walls: [], doors: [], windows: [], props: [], patrols: [[[8, 8], [8, 7]]], spawn: { ...courtyard.spawn } };
function ready(map, extra = {}) {
  const state = createMission(map, { ...rules, ...extra }); state.status = 'active'; state.player = [0, 0]; state.facing = [1, 0]; return state;
}
const still = { x: 0, z: 0 };
const run = (state, map, seconds, input = still, extra = {}) => { for (let i = 0; i < Math.round(seconds / STEP); i++) stepMission(state, map, { ...rules, ...extra }, STEP, typeof input === 'function' ? input(state) : input); };
const throwIt = (state, position, velocity, type = 'grenade', fuse = 2.2) => state.projectiles.push({ type, position, velocity, expires: state.elapsed + fuse, settled: false });
const doorway = { ...open, walls: [{ center: [2, -5.5], size: [0.2, 9] }, { center: [2, 5.5], size: [0.2, 9] }], doors: [{ position: [2, 0], size: [0.12, 2], elevation: 0 }] };

test('the same play gives the same result at 30, 60 and 144 frames a second', () => {
  const play = fps => {
    const state = createMission(martelli, { ...defaults, missionSeed: 7 }), clock = createClock(); state.status = 'active';
    throwIt(state, [state.player[0], 1.5, state.player[1]], [3, 3, -6]);
    let steps = 0;
    for (let frame = 0; steps < 240; frame++) for (let due = clock.steps(1 / fps); due > 0 && steps < 240; due--, steps++) stepMission(state, martelli, { ...defaults, missionSeed: 7 }, STEP, { x: 0.3, z: -1, running: steps > 60 });
    return JSON.stringify([state.player, state.playerY, state.elapsed, state.health, state.guards.map(guard => [guard.position, guard.heading, guard.suspicion]), state.wallPieces.filter(p => p.hp < p.maxHp).length]);
  };
  const at60 = play(60);
  assert.equal(play(30), at60); assert.equal(play(144), at60);
});
test('the clock hands out every step once, and drawing between steps leaves the mission as it was', () => {
  const clock = createClock(); let steps = 0;
  for (let i = 0; i < 1440; i++) steps += clock.steps(1 / 144);
  assert.ok(Math.abs(steps - 600) <= 1);
  const state = ready(open), before = remember(state); run(state, open, STEP, { x: 1, z: 0 });
  const after = JSON.stringify(state); let seen;
  drawBetween(before, state, 0.5, () => { seen = state.player[0]; });
  assert.ok(seen > 0 && seen < state.player[0]); assert.equal(JSON.stringify(state), after);
});

test('a grenade can be bounced through an open doorway into the next room', () => {
  // Thrown at the side wall of a corridor, it comes off it and goes through the doorway.
  const map = { ...doorway, walls: [...doorway.walls, { center: [0, -2], size: [4, 0.2] }] }, state = ready(map); state.doors[0] = true;
  state.player = [-6, 6]; throwIt(state, [-2, 1.2, -0.8], [6, 2, -6]);
  const grenade = state.projectiles[0]; run(state, map, 2);
  assert.ok(state.events.some(event => event.type === 'bounce'));
  assert.ok(grenade.position[0] > 2.1, `it ended at ${grenade.position}`);
});
test('thrown things bounce off furniture, roll under tables and come to rest', () => {
  const dresser = { ...open, props: [piece('dresser', 'low', [2, 0], { facing: 'left' })] }, state = ready(dresser);
  throwIt(state, [0, 0.6, 0], [7, 0, 0]); run(state, dresser, 1.5);
  assert.ok(state.projectiles[0].position[0] < 1.7);
  const table = { ...open, props: [piece('diningTable', undefined, [2, 0])] }, under = ready(table);
  throwIt(under, [0, 0.1, 0], [5, 0, 0]); const rolled = under.projectiles[0]; run(under, table, 2.1);
  assert.ok(rolled.position[0] > 1.5 && rolled.position[1] < 0.2, `${rolled.position}`);
  const floor = ready(open); throwIt(floor, [0, 1.5, 0], [4, 1, 0], 'grenade', 9); const free = floor.projectiles[0]; run(floor, open, 6);
  assert.ok(free.settled); assert.ok(floor.events.some(event => event.type === 'bounce'));
});

test('a heavier round pushes a body harder, and nothing throws one across the room', () => {
  // How one body comes to rest is partly luck, so this takes the average of falls facing every way.
  const falls = 12, average = weapon => Array.from({ length: falls }, (_, i) => pushed(weapon, i / falls * 2 * Math.PI)).reduce((sum, far) => sum + far, 0) / falls;
  const pushed = (weapon, heading, ammoType = 'standard') => {
    const state = ready(open); state.guards[0].position = [4, 0]; state.guards[0].heading = heading; state.guards[0].health = 1; state.guards[0].armor = null;
    state.inventory.weapons.probe = { weapon, ammoType }; state.inventory.equipped = weapon; state.inventory.weapons[weapon] = { ...state.inventory.weapons[weapon], ammoType }; state.ammo = 5;
    fireWeapon(state, open, { ...rules, unlimitedAmmo: true }, [0, 1.25, 0], [1, 0, 0]);
    assert.ok(state.guards[0].ragdoll, weapon); run(state, open, 1.5);
    const far = state.guards[0].ragdoll.points.pelvis.position[0] - 4; assert.ok(far < 1.5, `${weapon} ${far}`); return far;
  };
  const pistol = average('pistol'), sniper = average('sniper');
  assert.ok(sniper > pistol, `${pistol} ${sniper}`);
});
test('a blast throws the fallen away from it, further than a bullet does', () => {
  const state = ready(open); state.player = [-8, 0]; state.guards[0].position = [2, 0]; damageGuard(state, state.guards[0], 200, {}); run(state, open, 1.5);
  const from = state.guards[0].ragdoll.points.pelvis.position[0];
  state.projectiles.push({ type: 'grenade', position: [1, 0.15, 0], velocity: [0, 0, 0], expires: 0, settled: true }); run(state, open, 1.5);
  const moved = state.guards[0].ragdoll.points.pelvis.position[0] - from;
  assert.ok(moved > 0.3 && moved < 4, `${moved}`);
});
test('furniture shields a blast by what it is made of', () => {
  const left = kind => {
    const props = kind ? [piece(kind, undefined, [1, 0], { facing: 'left' })] : [], map = { ...open, props }, state = ready(map, { destructibleFurniture: false });
    state.crouched = true; state.projectiles.push({ type: 'grenade', position: [2.2, 0.15, 0], velocity: [0, 0, 0], expires: 0, settled: true });
    run(state, map, STEP, still, { destructibleFurniture: false }); return state.health;
  };
  assert.ok(left('laundryMachine') > left('sofa')); assert.ok(left('sofa') >= left(null));
});

test('a door leaf swings open and shut, and people brush it along', () => {
  const state = ready(doorway); state.player = [1, 0];
  assert.equal(interact(state, doorway), 'Door opened.'); run(state, doorway, 0.1);
  const leaf = state.leaves[0]; assert.ok(leaf.angle > 0 && leaf.angle < swing.open);
  run(state, doorway, 1); assert.equal(leaf.angle, swing.open);
  // Walk from beyond the open leaf into its back.
  const end = leaf.hinge; state.player = [2.8, end * 1.6]; run(state, doorway, 0.3, { x: 0, z: -end });
  assert.ok(leaf.angle < swing.open);
  state.player = [0.8, 0]; run(state, doorway, 0.1); assert.equal(interact(state, doorway), 'Door closed.'); run(state, doorway, 2); assert.equal(leaf.angle, 0);
});
test('a fallen body holds a door shut until it is pushed, and stops one closing', () => {
  const state = ready(doorway); state.player = [1, 0]; state.guards[0].position = [2.5, 0]; damageGuard(state, state.guards[0], 200, {}); run(state, doorway, 2);
  assert.match(interact(state, doorway), /Something heavy/); assert.equal(state.doors[0], false);
  let presses = 1; while (!state.doors[0] && presses < 10) { run(state, doorway, 0.3); interact(state, doorway); presses++; }
  assert.ok(presses > 1 && presses < 5, `${presses} presses`);
  run(state, doorway, 2); assert.ok(state.leaves[0].angle > doorMotion.passable);
  const closing = ready(doorway); closing.player = [0.8, 0]; closing.doors[0] = true; closing.guards[0].position = [2, 0]; damageGuard(closing, closing.guards[0], 200, {}); run(closing, doorway, 2);
  assert.match(interact(closing, doorway), /in the way/); assert.equal(closing.doors[0], true);
});
test('a kicked door hits whoever is behind it, and a lock takes three kicks', () => {
  const kick = state => { run(state, doorway, STEP, { ...still, shove: true }); run(state, doorway, 0.7); };
  const state = ready(doorway); state.player = [1.2, 0]; state.guards[0].position = [2.5, 0.2]; kick(state);
  assert.equal(state.doors[0], true); assert.ok(state.guards[0].health < 100); assert.ok(state.guards[0].stunnedUntil > state.elapsed);
  const locked = ready(doorway); locked.player = [1.2, 0]; locked.guards[0].position = [8, 8]; locked.lockedDoors[0] = true;
  kick(locked); assert.equal(locked.doors[0], false); kick(locked); kick(locked); assert.equal(locked.doors[0], true);
});

const room = props => ({ ...open, props });
test('holding the shove key slides loose furniture, slower when it is heavy, and walls stop it', () => {
  const pushed = kind => { const map = room([piece(kind, undefined, [0.95, 0], { facing: 'left' })]), state = ready(map); run(state, map, 1.5, { ...still, shove: true }); return propAt(state, map, 0).position[0] - 0.95; };
  const light = pushed('nightstand'), heavy = pushed('fridge');
  assert.ok(light > heavy && heavy > 0.1, `${light} ${heavy}`);
  assert.ok(!isLoose(piece('toilet', undefined, [0, 0])));
  const map = { ...room([piece('nightstand', undefined, [0.95, 0])]), walls: [{ center: [2, 0], size: [0.2, 8] }] }, state = ready(map); run(state, map, 4, { ...still, shove: true });
  const box = propBox(state, map, 0); assert.ok(box.center[0] + box.size[0] / 2 < 1.92); assert.deepEqual(map.props[0].position, [0.95, 0]);
  run(state, map, 0.1); state.shoving = null; const from = box.center[0];
  run(state, map, 1, { x: -1, z: 0, shove: true }); assert.ok(propBox(state, map, 0).center[0] < from, 'walking back drags it');
});
test('tapping the key puts a table on its side: taller, still solid, drawn and hit in the same place', () => {
  const map = room([piece('diningTable', undefined, [1.1, 0], { facing: 'left' })]), state = ready(map), before = propBox(state, map, 0);
  run(state, map, 0.1, { ...still, shove: true }); run(state, map, 0.5);
  const table = propAt(state, map, 0), box = propBox(state, map, 0), drawn = furnitureBounds(table);
  assert.ok(table.flipped && box.size[1] > before.size[1]);
  for (let axis = 0; axis < 3; axis++) assert.ok(Math.abs(drawn.center[axis] - box.center[axis]) < 0.12, `axis ${axis}`);
  const top = Math.max(...furnitureBoxes(table).map(part => part.size[1] * part.size[2])); assert.ok(top > 0.8, 'the top stands up');
  assert.ok(crossing(table, [0, 0.4, 0], [1, 0, 0]).cost > 0); assert.equal(typeof stopsPistols(table), 'boolean');
  slide(state, map, 0, 0.5, 0); assert.ok(Math.abs(furnitureBounds(propAt(state, map, 0)).center[0] - drawn.center[0] - 0.5) < 1e-6);
});
test('furniture shoved against a door holds it, and a guard gets through in the end', () => {
  const map = { ...room([piece('dresser', 'low', [3.4, 0], { facing: 'left' })]), walls: doorway.walls, doors: doorway.doors }, state = ready(map);
  assert.ok(slide(state, map, 0, -0.95, 0));
  assert.equal(openDoor(state, map, 0, [1, 0]), false);
  state.guards[0].position = [0, 0]; state.player = [8, -8];
  let time = 0;
  while (state.guards[0].position[0] < 3 && time < 40) { state.guards[0].noiseTarget = { position: [6, 0], elevation: 0, time: state.elapsed }; state.guards[0].alertUntil = state.elapsed + 5; stepMission(state, map, { ...rules, awareness: 1, patrolSpeed: 1, sightRange: 1 }, STEP, still); time += STEP; }
  assert.ok(time > 2.5 && time < 40, `${time}s`);
});

// Faults found by an independent review (2026-12-22), kept from coming back.
test('nothing thrown sinks into the ground', () => {
  for (let i = 0; i < 60; i++) {
    const state = ready(open), angle = i * 0.7; throwIt(state, [0, 0.3 + i % 5 * 0.4, 0], [Math.cos(angle) * (2 + i % 7), i % 4, Math.sin(angle) * (2 + i % 7)], 'grenade', 9);
    const thrown = state.projectiles[0]; run(state, open, 4);
    assert.ok(thrown.position[1] > 0, `throw ${i} at ${thrown.position}`); assert.ok(thrown.settled, `throw ${i} settles`);
  }
});
test('furniture jammed off-centre in a narrow door does not trap a guard', () => {
  for (const z of [-0.6, -0.3, 0.3, 0.6]) {
    const map = { ...room([piece('chair', undefined, [5, z])]), navCell: 0.2, walls: [{ center: [2, -5.225], size: [0.12, 9.55] }, { center: [2, 5.225], size: [0.12, 9.55] }], doors: [{ position: [2, 0], size: [0.12, 0.9], elevation: 0 }] };
    const state = ready(map); state.props = [{ ...map.props[0], position: [2.45, z] }]; state.shifted = { 0: true }; state.propMoved = 1; state.player = [9, 9];
    const guard = state.guards[0]; Object.assign(guard, { position: [-1, 0], path: [[6, 0], [6, 0]], waypoint: 0, routine: undefined });
    let time = 0; while (guard.position[0] < 4 && time < 60) { stepMission(state, map, { ...rules, patrolSpeed: 1 }, STEP, still); time += STEP; }
    assert.ok(time < 60, `chair at ${z}: guard at ${guard.position}`);
  }
});
test('an open door looks open, and a closed one closed, whoever stands behind it', () => {
  for (const x of [2.35, 2.5, 2.7]) for (const z of [-0.7, 0, 0.7]) {
    const state = ready(doorway); state.player = [x, z]; assert.ok(openDoor(state, doorway, 0, [1, 0])); run(state, doorway, 1.2);
    assert.ok(state.leaves[0].angle > 1.2, `opened onto ${x},${z}: ${state.leaves[0].angle}`); assert.equal(state.health, 100);
    const guard = ready(doorway); guard.player = [1, 0]; guard.guards[0].position = [x, z]; assert.equal(interact(guard, doorway), 'Door opened.'); run(guard, doorway, 1.2);
    assert.ok(guard.leaves[0].angle > 1.2); assert.equal(guard.guards[0].health, 100, 'only a kick hurts');
    state.player = [x + 0.1, z]; if (interact(state, doorway) !== 'Door closed.') continue;
    run(state, doorway, 1.5); assert.equal(state.leaves[0].angle, 0, `closed past ${x},${z}`);
  }
});
test('the shove key does not reach through walls, and a piece left behind is let go', () => {
  const wall = { center: [0.5, 0], size: [0.1, 8] }, through = { ...room([piece('nightstand', undefined, [0.85, 0])]), walls: [wall] };
  assert.equal(shoveTarget(ready(through), through), null); assert.equal(shoveTarget(ready({ ...through, walls: [] }), { ...through, walls: [] }).kind, 'piece');
  // A door in a side wall, with another wall between it and you.
  const door = { ...doorway, walls: [...doorway.walls, { center: [1.4, 0], size: [0.1, 8] }] }, near = ready(door); near.player = [1, 0];
  assert.equal(shoveTarget(near, door), null); near.player = [1.6, 0]; assert.equal(shoveTarget(near, door).kind, 'door');
  const free = room([piece('nightstand', undefined, [0.95, 0])]), state = ready(free); run(state, free, 0.5, { ...still, shove: true });
  assert.ok(state.shoving.slid); state.player = [-6, 0]; const at = [...propAt(state, free, 0).position]; run(state, free, 0.5, { ...still, shove: true });
  assert.deepEqual(propAt(state, free, 0).position, at);
});
test('a captive waits at a door that is held shut', () => {
  const state = ready(doorway); state.guards[0].position = [2.5, 0]; damageGuard(state, state.guards[0], 200, {}); run(state, doorway, 2); state.player = [6, 0];
  state.captive = { id: 90, captive: true, status: 'following', position: [0.5, 0], elevation: 0, heading: 0, health: 100, duck: 0, kneel: 0, trail: [{ position: [1.2, 0], elevation: 0 }, { position: [3, 0.3], elevation: 0 }, { position: [5.5, 0], elevation: 0 }] };
  let time = 0; while (state.captive.position[0] < 2.1 && time < 10) { run(state, doorway, STEP); time += STEP; assert.ok(state.captive.position[0] < 1.9 || state.doors[0], 'never through a shut door'); }
  assert.ok(time > 1 && time < 10, `${time}s`);
});
test('guards open a wide garage door wherever they reach it, and climb off the drive', () => {
  const state = createMission(martelli, { ...rules, sightRange: 1 }), guard = state.guards[0], door = martelli.doors[2]; state.status = 'active';
  const index = martelli.props.findIndex(prop => prop.kind === 'chair');
  // The inner door is blocked, so the way round is through the garage and up the drive.
  state.props = [...martelli.props]; state.props[index] = { ...martelli.props[index], elevation: door.elevation, position: [...door.position] }; state.doors[2] = true; state.propMoved = 1;
  state.player = [martelli.bounds.minX + 0.5, martelli.bounds.minZ + 0.5];
  Object.assign(guard, { position: [1.54, 0.4], elevation: door.elevation, routine: undefined, path: [[1.54, 4], [1.54, 4]], waypoint: 0, patrolElevation: door.elevation });
  let time = 0; while (Math.hypot(guard.position[0] - 1.54, guard.position[1] - 4) > 0.6 && time < 90) { stepMission(state, martelli, { ...rules, patrolSpeed: defaults.patrolSpeed, sightRange: 1 }, STEP, still); time += STEP; }
  assert.ok(time < 90, `guard at ${guard.position}`); assert.ok(state.doors[martelli.doors.findIndex(entry => entry.garage)]);
});
