import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { courtyard } from '../src/maps/courtyard.js';
import { martelli } from '../src/maps/martelli.js';
import { defaults } from '../src/rules.js';
import { createMission, stepMission } from '../src/simulation.js';
import { assignGun, guardGuns, gunOf, pullTrigger } from '../src/guard-guns.js';
import { guardPose, guardWeaponPose, restJoints } from '../src/npc-body.js';
import { guardLook } from '../src/npc-shape.js';
import { createGuardVisual } from '../src/npc-visual.js';
import { modelFor } from '../src/weapon-models.js';

const apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

test('guards carry pistols and submachine guns, more of the latter in armor, and a rule settles it', () => {
  const share = armored => { let n = 0; for (let seed = 1; seed <= 500; seed++) for (let i = 0; i < 4; i++) n += assignGun(defaults, seed, i, armored) === 'smg'; return n / 2000; };
  assert.ok(Math.abs(share(true) - 0.6) < 0.05 && Math.abs(share(false) - 0.3) < 0.05, `${share(true)} ${share(false)}`);
  const guns = extra => createMission(martelli, { ...defaults, guardCount: 8, armoredGuards: 3, missionSeed: 12, ...extra }).guards;
  assert.deepEqual(guns().map(g => g.gun), guns().map(g => g.gun), 'the same seed gives the same guns');
  assert.ok(guns({ guardGuns: 'smgs' }).every(g => g.gun === 'smg') && guns({ guardGuns: 'pistols' }).every(g => g.gun === 'pistol'));
  // Nothing else about the mission changes with the guns.
  const rest = list => list.map(({ gun, ...guard }) => guard);
  assert.deepEqual(rest(guns({ guardGuns: 'smgs' })), rest(guns({ guardGuns: 'pistols' })));
  assert.ok(createMission(courtyard, { ...defaults, guardCount: 3, missionSeed: 0 }).guards.every(g => g.gun === 'pistol'), 'fixed patrols keep pistols');
});

test('a pistol fires one round at a time; a submachine gun fires short bursts with a pause between', () => {
  const fire = (gun, injuries) => { const guard = { gun, injuries, nextShot: 0 }, shots = []; let seed = 7; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (let t = 0; t < 20; t += 1 / 120) if (t >= guard.nextShot) shots.push([t, pullTrigger(guard, t, random)]); return shots; };
  const bursts = shots => shots.reduce((list, [t, round]) => { if (round === 0) list.push([]); list.at(-1).push(t); return list; }, []);
  assert.ok(bursts(fire('pistol')).every(b => b.length === 1)); assert.ok(Math.abs(fire('pistol').length - 25) <= 1);
  const list = bursts(fire('smg')).slice(0, -1), sizes = new Set(list.map(b => b.length));
  assert.deepEqual([...sizes].sort(), [2, 3, 4]);
  list.forEach((b, i) => { assert.ok(b.at(-1) - b[0] < 0.4); if (i) assert.ok(b[0] - list[i - 1].at(-1) >= 1.14); });
  assert.ok(bursts(fire('smg', { leftArm: 1 })).every(b => b.length <= 2), 'a hurt arm shortens them');
  // About as deadly over time, and no single burst kills.
  const rate = gun => (gun.burst[0] + gun.burst[1]) / 2 * gun.damage / (gun.pause + gun.cycle * ((gun.burst[0] + gun.burst[1]) / 2 - 1));
  assert.ok(Math.abs(rate(guardGuns.smg) / rate(guardGuns.pistol) - 1) < 0.15);
  assert.ok(guardGuns.smg.burst[1] * guardGuns.smg.damage * defaults.guardDamage < 100);
});

test('a guard with a submachine gun empties its magazine, hurts you less per round and is heard as one', () => {
  const rules = { ...defaults, guardCount: 1, armoredGuards: 0, missionSeed: 3, guardGuns: 'smgs', playerHealth: 100, invulnerable: false };
  const state = createMission(courtyard, rules), guard = state.guards[0]; state.status = 'active'; state.doors = state.doors.map(() => false);
  state.player = [guard.position[0] + 4, guard.position[1]]; guard.heading = 0; guard.traits = { ...guard.traits, handling: 1 };
  guard.target = { position: [...state.player], elevation: 0, kind: 'player', time: 0, armed: true }; guard.mode = 'pursue';
  const heard = []; let most = 0, before = state.health;
  for (let i = 0; i < 240 && state.status === 'active'; i++) { state.events = []; stepMission(state, courtyard, rules, 1 / 60, { x: 0, z: 0 }); heard.push(...state.events.filter(e => e.type === 'guard-shot')); most = Math.max(most, before - state.health); before = state.health; }
  assert.ok(heard.length >= 2 && heard.every(e => e.gun === 'smg'), `${heard.length} shots`);
  assert.ok(Math.abs(most - rules.guardDamage * 0.6) < 1e-6, `${most}`);
  assert.equal(guard.weapon.rounds, gunOf(guard).magazine - heard.length);
});

test('a submachine gun is held in both hands on arms of the right length, sights up whichever way they face', () => {
  const upper = apart(restJoints.rightShoulder, restJoints.rightElbow), fore = apart(restJoints.rightElbow, restJoints.rightHand);
  const visual = createGuardVisual(color => new THREE.MeshStandardMaterial({ color }), { look: guardLook('martelli', { id: 2, gun: 'smg' }, 5) });
  for (let turn = 0; turn < 16; turn++) for (const doing of ['idle', 'aim', 'high', 'reloading', 'jammed']) {
    const heading = turn / 16 * Math.PI * 2, guard = { id: 1, gun: 'smg', position: [3, -2], elevation: 0, heading, health: 100, stride: turn, gait: doing === 'idle' ? 1 : 0, weapon: { state: ['reloading', 'jammed'].includes(doing) ? doing : 'ready' } };
    if (doing === 'aim' || doing === 'high') guard.aimTarget = [3 + Math.cos(heading) * 5, doing === 'high' ? 4 : 1.5, -2 + Math.sin(heading) * 5];
    const pose = guardPose(guard), gun = guardWeaponPose(guard, pose), what = `${doing} ${turn}`;
    for (const side of ['left', 'right']) {
      assert.ok(Math.abs(apart(pose[`${side}Shoulder`], pose[`${side}Elbow`]) - upper) < 0.01 && Math.abs(apart(pose[`${side}Elbow`], pose[`${side}Hand`]) - fore) < 0.01, `${what} ${side} arm`);
    }
    // The other hand is on the gun, not in the air beside it.
    const span = pose.leftHand.map((v, i) => v - gun.position[i]), along = span.reduce((sum, v, i) => sum + v * gun.direction[i], 0), beside = Math.sqrt(Math.max(0, Math.hypot(...span) ** 2 - along ** 2));
    assert.ok(along > 0 && along < 0.24 && beside < (doing === 'reloading' ? 0.18 : 0.1), `${what}: ${along.toFixed(2)} ${beside.toFixed(2)}`);
    visual.userData.update(guard);
    const drawn = visual.getObjectByName('guard-gun'), up = new THREE.Vector3(0, 1, 0).applyQuaternion(drawn.quaternion), front = new THREE.Vector3(1, 0, 0).applyQuaternion(drawn.quaternion);
    assert.ok(up.y > 0.4, `${what} is rolled over`); assert.ok(front.distanceTo(new THREE.Vector3(...gun.direction)) < 1e-6);
  }
});

test('a guard with a submachine gun shows a real one, and looks the same otherwise', () => {
  for (let seed = 1; seed < 30; seed++) for (const armored of [false, true]) {
    const { smg, ...look } = guardLook('martelli', { id: seed % 8, armored, armor: 'plate', gun: 'smg' }, seed);
    assert.ok(modelFor(`smg:${smg}`)); assert.deepEqual(look, guardLook('martelli', { id: seed % 8, armored, armor: 'plate', gun: 'pistol' }, seed));
  }
});
