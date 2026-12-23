import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courtyard } from '../src/maps/courtyard.js';
import { defaults } from '../src/rules.js';
import { createMission, stepMission } from '../src/simulation.js';
import { fireWeapon } from '../src/weapons.js';
import { damageGuard } from '../src/combat.js';
import { guardDisabled, guardPose, hitGuard } from '../src/npc-body.js';
import { heavyHits } from '../src/guard-wounds.js';
import { tuning } from '../src/ballistics.js';
import { defaultLoadout } from '../src/kit.js';

const arena = { ...courtyard, bounds: { minX: -12, maxX: 12, minZ: -12, maxZ: 12 }, walls: [], doors: [], props: [], windows: [], ceilings: [], rooms: [], patrols: [[[0, 0], [1, 0]]] };
// A guard at the middle, facing the player 6 m away, who has the 8.6 Fix unless told otherwise.
function ready({ id = 'dmr', model = 'qfix86', velocity = 'supersonic', ammoType = 'standard', armor = 'none', gun = 'smgs', aim = false, turn = 0, nerve = 1 } = {}) {
  const kit = defaultLoadout(); kit.primary = id; kit.alternate = id === 'pistol' ? 'rifle' : 'pistol'; Object.assign(kit.weapons[id], { model, velocity, ammoType });
  const rules = { ...defaults, guardCount: 1, armoredGuards: armor === 'none' ? 0 : 1, armorType: armor === 'none' ? 'mixed' : armor, guardGuns: gun, missionSeed: 5, invulnerable: true };
  const state = createMission(arena, rules, kit), guard = state.guards[0]; state.status = 'active'; state.player = [6, 0];
  guard.position = [0, 0]; guard.heading = turn; guard.traits = { perception: 0.5, discipline: 0.5, communication: 0.5, handling: 0.5, nerve }; guard.aimTarget = aim ? [6, 1.6, 0] : null;
  const shoot = ([up, side] = [0.08, 0]) => {
    const from = [6, 1.55, 0], at = guardPose(guard).chest; state.nextShot = 0; state.ammo = 5;
    return fireWeapon(state, arena, rules, from, [at[0] - from[0], at[1] + up - from[1], at[2] + side - from[2]]);
  };
  const wait = seconds => { for (let t = 0; t < seconds; t += 0.05) stepMission(state, arena, rules, 0.05, { x: 0, z: 0 }); };
  return { state, guard, shoot, wait };
}

test('one 8.6 to the upper chest puts a guard down, whatever gun is held in front of it', () => {
  let behindArm = 0;
  for (const velocity of ['supersonic', 'subsonic']) for (const gun of ['smgs', 'pistols']) for (const aim of [true, false]) for (const turn of [0, 0.5, -0.5]) for (const up of [-0.05, 0.05, 0.14]) for (const side of [-0.08, 0, 0.08]) {
    const { guard, shoot } = ready({ velocity, gun, aim, turn }), shot = shoot([up, side]);
    if (shot.impacts[0].zone.endsWith('Arm')) behindArm++;
    assert.ok(guardDisabled(guard), `${velocity} ${gun} aiming ${aim} turned ${turn} at ${up}, ${side}`);
    assert.ok(guard.health <= tuning.clings);
  }
  assert.ok(behindArm > 10, `only ${behindArm} shots met an arm first, so this proves little`);
});

test('an arm in front of the chest is hurt too, and an arm out to the side is only an arm', () => {
  const pistol = { id: 'pistol', model: 'glock19', aim: true };
  let found = false;
  for (let side = -0.1; side <= 0.1 && !found; side += 0.02) {
    const { guard, shoot } = ready(pistol), shot = shoot([0.12, side]), arm = shot.impacts[0].zone;
    if (!arm.endsWith('Arm')) continue;
    found = true; assert.equal(guard.injuries[arm], 1); assert.equal(guard.lastHitZone, 'chest'); assert.ok(!guardDisabled(guard), 'one pistol round still leaves them up');
  }
  assert.ok(found);
  const { guard } = ready({ gun: 'pistols', turn: 0 }), hand = guardPose(guard).leftElbow, hit = hitGuard(guard, [6, hand[1], hand[2] - 0.04], [-1, 0, 0]);
  assert.equal(hit.zone, 'leftArm'); assert.equal(hit.behind, undefined);
});

test('someone a heavy round put down cannot shoot, and bleeds out a little later', () => {
  const { state, guard, shoot, wait } = ready();
  shoot(); assert.equal(state.kills, 0); assert.ok(guard.health > 0 && guard.incapacitated);
  wait(heavyHits.bleeding[0] - 1); assert.ok(guard.health > 0); assert.equal(state.kills, 0); assert.ok(!state.events.some(event => event.type === 'guard-shot'));
  wait(heavyHits.bleeding[1] - heavyHits.bleeding[0] + 1.5); assert.equal(guard.health, 0); assert.equal(state.kills, 1); assert.equal(guard.mode, 'incapacitated');
  wait(3); assert.equal(state.kills, 1, 'counted once');
});

test('a second hit finishes someone already bleeding, and they are counted once', () => {
  const { state, guard, shoot, wait } = ready();
  shoot(); damageGuard(state, guard, 20, { zone: 'leftLeg' }); assert.equal(state.kills, 1);
  wait(heavyHits.bleeding[1] + 1); assert.equal(state.kills, 1);
});

test('armor that stops a heavy round still leaves its wearer winded: no shooting for a few seconds', () => {
  for (const nerve of [0.5, 1]) {
    const { state, guard, shoot, wait } = ready({ armor: 'plate', nerve }); state.elapsed = 5;
    guard.suspicion = 1; shoot(); guard.surrendered = false;
    assert.ok(!guard.incapacitated && guard.bleedsOutAt === undefined);
    const down = guard.downUntil - 5; assert.ok(down >= heavyHits.winded[0] && down <= heavyHits.winded[1], `${down}`);
    wait(heavyHits.winded[0] - 0.2); assert.equal(guard.fallen, true); assert.ok(!state.events.some(event => event.type === 'guard-shot'));
    wait(2); assert.equal(guard.fallen, false);
  }
  for (const side of [-0.08, -0.04, 0, 0.04, 0.08]) {
    const { state, guard, shoot } = ready({ armor: 'plate', aim: true }); shoot([0.1, side]);
    assert.ok(guard.downUntil > state.elapsed, `arms in front, ${side}`);
  }
  const light = ready({ id: 'rifle', model: 'm4urgi', armor: 'plate' }); light.shoot();
  assert.ok(!(light.guard.downUntil > light.state.elapsed), 'a lighter rifle does not do it');
});

test('a solid core passes clean through: winded after one hit, down after two', () => {
  const { state, guard, shoot } = ready({ ammoType: 'solid' });
  shoot(); assert.ok(!guard.incapacitated && guard.downUntil > state.elapsed); assert.equal(guard.bleedsOutAt, undefined);
  shoot(); assert.ok(guard.incapacitated);
});

test('pistols and light rifles still need a second chest hit, and nobody bleeds out from them', () => {
  for (const [id, model] of [['pistol', 'glock19'], ['smg', 'mp5'], ['rifle', 'm4urgi']]) {
    const { guard, shoot } = ready({ id, model }); shoot();
    assert.ok(!guard.incapacitated, model); assert.equal(guard.bleedsOutAt, undefined);
  }
});
