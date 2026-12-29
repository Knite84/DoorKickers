import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maps, resolveMap } from '../src/maps/index.js';
import { defaults, difficulties, validateRules } from '../src/rules.js';
import { createMission, distance, interact, jump, stepMission } from '../src/simulation.js';
import { assistedBy, captivePlaces, challengeStatus, goalPoint, goalText, interactionTarget, missionTypes, objectiveMarks, readyToExtract } from '../src/objectives.js';
import { findGuardPath } from '../src/navigation.js';
import { fireWeapon } from '../src/weapons.js';
import { damageGuard, damagePlayer } from '../src/combat.js';

const still = { x: 0, z: 0 };
const open = { ...resolveMap('courtyard'), walls: [], doors: [], props: [], windows: [], stairs: [], patrols: [[[5, -8], [6, -8]], [[8, -8], [9, -8]]], captives: [{ position: [4, 0], label: 'the yard' }], extraction: { position: [-8, 6], radius: 1.7 }, entries: { courtyard: { position: [0, 0], yaw: 0 } } };
function mission(objective, changes = {}, map = open) {
  const rules = { ...defaults, guardCount: 0, armoredGuards: 0, guardVariation: false, objective, ...changes }, state = createMission(map, rules);
  state.status = 'active';
  return { state, rules, map };
}
// Walk the player to a point in a straight line, in the real simulation.
function go({ state, rules, map }, to, { near = 0.15, seconds = 30, ...input } = {}) {
  for (let t = 0; t < seconds && distance(state.player, to) > near && state.status === 'active'; t += 1 / 30) stepMission(state, map, rules, 1 / 30, { x: to[0] - state.player[0], z: to[1] - state.player[1], ...input });
}
const wait = ({ state, rules, map }, seconds) => { for (let t = 0; t < seconds; t += 1 / 30) stepMission(state, map, rules, 1 / 30, still); };

test('the archive mission is the default and works as before', () => {
  assert.equal(defaults.objective, 'archive'); assert.equal(validateRules({ guardCount: 5 }).objective, 'archive');
  const m = mission('archive'); assert.equal(m.state.captive, null);
  m.state.player = [...open.extraction.position]; wait(m, 0.1); assert.equal(m.state.status, 'active', 'nothing taken yet');
  m.state.player = [...open.objective.position]; assert.match(interact(m.state, open), /Archive secured/);
  m.state.player = [...open.extraction.position]; wait(m, 0.1); assert.equal(m.state.status, 'complete');
});

test('clear: every guard has to be down or surrendered, and then you still have to get out', () => {
  const m = mission('clear', { guardCount: 2, awareness: 0, patrolSpeed: 0 }), { state } = m;
  state.player = [...open.extraction.position];
  assert.equal(interact(state, open), 'Move closer to a door or window to interact.', 'there is no archive to take');
  damageGuard(state, state.guards[0], 500); wait(m, 0.1);
  assert.equal(readyToExtract(state), false); assert.match(goalText(state, open), /1 guard left/); assert.equal(state.status, 'active');
  state.guards[1].surrendered = true; wait(m, 0.1);
  assert.equal(state.status, 'complete');
});

test('rescue: free the captive, lead them out, and only then is it over', () => {
  const m = mission('rescue'), { state } = m;
  assert.equal(state.captive.status, 'held');
  assert.match(interact(state, open), /Move closer/); assert.equal(state.captive.status, 'held', 'out of reach');
  go(m, [3, 0]); assert.match(interact(state, open), /follow/i); assert.equal(state.captive.status, 'following');
  go(m, [3, 6]); go(m, open.extraction.position, { near: 0.5, running: true });
  assert.ok(distance(state.captive.position, state.player) < 6, 'they keep up');
  wait(m, 4); assert.equal(state.status, 'complete');
});

test('reaching the exit without the captive does not end the mission', () => {
  const m = mission('rescue'), { state } = m;
  go(m, [3, 0]); interact(state, open);
  state.facing = [1, 0]; wait(m, 1); assert.match(interact(state, open), /wait/i); assert.equal(state.captive.status, 'waiting');
  const left = [...state.captive.position];
  go(m, open.extraction.position, { near: 0.5 }); wait(m, 3);
  assert.equal(state.status, 'active'); assert.deepEqual(state.captive.position, left);
  assert.match(goalText(state, open), /captive/i);
});

test('a freed captive only answers E when you face them, so doors still work', () => {
  const map = { ...open, doors: [{ position: [2, -1.2], size: [1, 0.12] }] }, m = mission('rescue', {}, map), { state } = m;
  go(m, [3, 0]); interact(state, map);
  state.player = [2, 0]; state.captive.position = [2, 1.1]; state.facing = [0, -1];
  assert.equal(interactionTarget(state, map).kind, 'door');
  state.facing = [0, 1]; assert.equal(interactionTarget(state, map).kind, 'captive');
});

test('your bullets and blasts can kill the captive, which fails the mission', () => {
  const shot = mission('rescue');
  let result; for (let i = 0; i < 6 && shot.state.status === 'active'; i++) { shot.state.nextShot = 0; result = fireWeapon(shot.state, open, shot.rules, [0, 0.9, 0], [1, 0, 0]); }
  assert.equal(result.kind, 'captive'); assert.equal(shot.state.kills, 0, 'not a guard');
  wait(shot, 0.1); assert.equal(shot.state.status, 'failed');
  const blown = mission('rescue'); blown.state.projectiles.push({ type: 'grenade', position: [4, 0.15, 0.5], velocity: [0, 0, 0], settled: true, expires: 0 }); wait(blown, 0.2);
  assert.equal(blown.state.status, 'failed');
});

test('guards who see a freed captive raise the alarm, and leave a held one alone', () => {
  for (const freed of [false, true]) {
    const map = { ...open, patrols: [[[7, 0], [8, 0]]] }, m = mission('rescue', { guardCount: 1, patrolSpeed: 0 }, map), { state } = m;
    state.guards[0].heading = Math.PI; state.player = [-9, 7];
    if (freed) state.captive.status = 'waiting';
    wait(m, 2);
    assert.equal(state.guardReports.some(report => report.kind === 'escape'), freed);
    assert.equal(state.guards[0].mode !== 'patrol', freed);
  }
});

test('every map can hold a captive in a clear spot you can walk to from every way in', () => {
  for (const id of Object.keys(maps)) {
    const map = resolveMap(id);
    for (const entryPoint of Object.keys(map.entries)) {
      const places = captivePlaces(map, entryPoint); assert.ok(places.length >= 1, id);
      const state = createMission(map, { ...defaults, guardCount: 0, entryPoint });
      for (const place of places) {
        const path = findGuardPath(state, map, state.player, state.playerY, place.position, place.elevation ?? 0);
        assert.ok(path?.length && distance(path.at(-1).position, place.position) < 0.7, `${id} ${entryPoint} ${place.label}`);
        assert.ok(distance(place.position, state.player) > 5, `${id} ${place.label} is not on the doorstep`);
      }
    }
  }
  const held = new Set(); for (let seed = 1; seed < 40; seed++) held.add(createMission(resolveMap('harlow'), { ...defaults, objective: 'rescue', missionSeed: seed }).captive.place);
  assert.equal(held.size, captivePlaces(resolveMap('harlow'), 'courtyard').length, 'the seed picks the room');
});

test('the briefing marks where to look: the archive, every possible room, or nothing', () => {
  const map = resolveMap('harlow');
  assert.equal(objectiveMarks(map, defaults).length, 1);
  assert.equal(objectiveMarks(map, { ...defaults, objective: 'rescue' }).length, captivePlaces(map, 'courtyard').length);
  assert.equal(objectiveMarks(map, { ...defaults, objective: 'clear' }).length, 0);
  assert.deepEqual(Object.keys(missionTypes).filter(id => !missionTypes[id].walkOnly), ['archive', 'rescue', 'clear']);
});

test('challenges: broken ones show, and the mission goes on', () => {
  const m = mission('archive', { guardCount: 2, awareness: 0, patrolSpeed: 0, challengeNoKills: true, challengeUnseen: true, challengeMinutes: 1 }), { state } = m;
  const broken = () => challengeStatus(state).filter(item => item.broken).map(item => item.key);
  assert.deepEqual(challengeStatus(state).map(item => item.key), ['noKills', 'unseen', 'time1']); assert.deepEqual(broken(), []);
  damageGuard(state, state.guards[0], 500); assert.deepEqual(broken(), ['noKills']);
  state.guards[1].target = { kind: 'player', position: [0, 0], elevation: 0, time: state.elapsed }; wait(m, 0.1);
  state.guards[1].target = null; wait(m, 0.1); assert.deepEqual(broken(), ['noKills', 'unseen'], 'being seen is not forgotten');
  state.elapsed = 61; assert.deepEqual(broken(), ['noKills', 'unseen', 'time1']); assert.equal(state.status, 'active');
  assert.deepEqual(challengeStatus(mission('archive').state), [], 'none unless chosen');
  for (const guards of Object.values(difficulties)) assert.doesNotThrow(() => validateRules({ ...defaults, ...guards }));
});

test('damage taken adds up, whatever a med kit puts back', () => {
  const { state, rules } = mission('archive');
  damagePlayer(state, rules, 30); state.health = 100; damagePlayer(state, rules, 20); assert.equal(state.damageTaken, 50);
  damagePlayer(state, rules, 500); assert.equal(state.damageTaken, 130, 'no more than there was to lose');
});

const freed = (changes = {}, map = open) => { const m = mission('rescue', changes, map); go(m, [3, 0]); interact(m.state, map); wait(m, 0.5); return m; };

test('hopping, even against a ceiling, does not pull the captive into you or off the floor', () => {
  const map = { ...open, floors: [{ center: [2, 0], size: [14, 10], elevation: 2.6 }] }, m = freed({}, map), { state } = m;
  const gap = distance(state.captive.position, state.player);
  assert.ok(jump(state, map)); wait(m, 2);
  assert.ok(distance(state.captive.position, state.player) > gap - 0.1); assert.ok(Math.abs(state.captive.elevation) < 0.02);
});

test('after you drop from a ledge the captive lands on the ground too', () => {
  const map = { ...open, ceilings: [], floors: [{ center: [3, 0], size: [6, 6], elevation: 3 }], captives: [{ position: [4, 0], elevation: 3, label: 'the roof' }], entries: { courtyard: { position: [1, 0], elevation: 3, yaw: 0 } } };
  const m = mission('rescue', {}, map), { state } = m;
  assert.equal(state.playerY, 3, 'starts upstairs'); go(m, [3, 0]); interact(state, map); assert.equal(state.captive.status, 'following');
  go(m, [-1.2, 0]); wait(m, 4);
  assert.ok(state.playerY < 0.05); assert.ok(Math.abs(state.captive.elevation) < 0.05, `captive at ${state.captive.elevation}`);
  state.captive.status = 'waiting'; state.captive.elevation = 0.5; wait(m, 1); assert.ok(state.captive.elevation < 0.05, 'told to wait, they still land');
});

test('backing into the captive moves them aside, and a shot forward cannot hit them', () => {
  for (const facing of [[-1, 0], [1, 0]]) {
    const m = freed(), { state } = m;
    go(m, [state.captive.position[0], 0], { seconds: 1, near: 0 });
    assert.ok(distance(state.captive.position, state.player) > 0.6, 'they step out of the way');
    state.captive.position = [...state.player]; state.nextShot = 0;   // even if they had no room to
    fireWeapon(state, open, m.rules, [state.player[0], 1.6, state.player[1]], [...facing.slice(0, 1), 0, 0]);
    assert.equal(state.captive.health, 100); assert.equal(state.status, 'active');
  }
});

test('any shotgun pellet that hits the captive says so', () => {
  let hurt = 0;
  for (let z = 0; z <= 0.5; z += 0.02) {
    const m = mission('rescue', {}, open), { state } = m; state.inventory.equipped = 'shotgun'; state.inventory.magazines.shotgun ??= 6;
    const shot = fireWeapon(state, open, m.rules, [0, 1.1, z], [1, 0, 0]);
    if (state.captive.health < 100) { hurt++; assert.equal(shot.kind, 'captive'); }
  }
  assert.ok(hurt > 3);
});

test('clearing a building with nobody in it still takes a trip inside', () => {
  const map = { ...open, entries: { courtyard: { position: [...open.extraction.position], yaw: 0 } } }, m = mission('clear', {}, map);
  wait(m, 0.5); assert.equal(m.state.status, 'active');
  go(m, [0, 0]); go(m, open.extraction.position, { near: 0.5 }); wait(m, 0.1); assert.equal(m.state.status, 'complete');
});

test('a guard who shoots at you has identified you', () => {
  const map = { ...open, patrols: [[[3, 0], [4, 0]]] }, m = mission('archive', { guardCount: 1, patrolSpeed: 0, challengeUnseen: true }, map), { state } = m;
  Object.assign(state.guards[0], { wounded: true, heading: Math.PI, nextShot: 0 });
  for (let t = 0; t < 3 && state.damageTaken === 0 && state.status === 'active'; t += 1 / 60) stepMission(state, map, m.rules, 1 / 60, still);
  assert.ok(state.damageTaken > 0, 'they fired'); assert.equal(challengeStatus(state)[0].broken, true);
});

test('the captive has a seed of their own, so repeated guards do not mean a repeated room', () => {
  const map = resolveMap('harlow'), held = new Set();
  for (let captiveSeed = 1; captiveSeed < 40; captiveSeed++) held.add(createMission(map, { ...defaults, objective: 'rescue', missionSeed: 0, captiveSeed }).captive.place);
  assert.ok(held.size > 1);
});

test('results with the guards taken out of the game are kept apart', () => {
  assert.equal(assistedBy(defaults), false);
  for (const change of [{ invulnerable: true }, { ghost: true }, { awareness: 0 }, { patrolSpeed: 0 }, { guardDamage: 0 }]) {
    assert.equal(assistedBy({ ...defaults, ...change }), true);
    const m = mission('archive', change); wait(m, 0.1); assert.equal(m.state.assisted, true);
  }
});

test('the compass marks where to go, but never what you are meant to find', () => {
  const take = mission('archive'), hunt = mission('clear', { guardCount: 2 }), rescue = mission('rescue');
  assert.deepEqual(goalPoint(take.state, take.map).position, open.objective.position);
  take.state.collected = true; assert.deepEqual(goalPoint(take.state, take.map).position, open.extraction.position);
  assert.equal(goalPoint(hunt.state, hunt.map), null, 'the last guards are for you to find');
  assert.equal(goalPoint(rescue.state, rescue.map), null, 'and so is the captive');
  rescue.state.captive.status = 'following'; assert.deepEqual(goalPoint(rescue.state, rescue.map).position, open.extraction.position);
  rescue.state.captive.status = 'waiting'; assert.deepEqual(goalPoint(rescue.state, rescue.map).position, rescue.state.captive.position, 'you left them there yourself');
});
