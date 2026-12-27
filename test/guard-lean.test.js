import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courtyard } from '../src/maps/courtyard.js';
import { defaults } from '../src/rules.js';
import { createMission, stepMission } from '../src/simulation.js';
import { guardEye, guardPose, guardWeaponPose } from '../src/npc-body.js';

const minus = (a, b) => a.map((v, i) => v - b[i]), size = v => Math.hypot(...v);
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.reduce((sum, v, i) => sum + v * b[i], 0) / size(a) / size(b)))) * 180 / Math.PI;
// Which way a line across the body points, seen from above.
const yaw = v => Math.atan2(v[2], v[0]);
const between = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * 180 / Math.PI;
const twist = pose => between(yaw(minus(pose.leftShoulder, pose.rightShoulder)), yaw(minus(pose.leftHip, pose.rightHip)));

// One wounded guard behind a wall, played by the real AI until they have leaned out and gone back.
function peek(way, gun) {
  const map = { ...courtyard, bounds: { minX: -9, maxX: 9, minZ: -8, maxZ: 8 }, walls: [{ center: [1, way * 1.5], size: [0.4, 3] }], doors: [], props: [], patrols: [[[3, way * 1.5], [4, way * 1.5]]] };
  const rules = { ...defaults, guardCount: 1, awareness: 3, patrolSpeed: 2, sightRange: 16, invulnerable: true };
  const state = createMission(map, rules), guard = state.guards[0], frames = [];
  state.status = 'active'; state.player = [-5, 0];
  Object.assign(guard, { gun, wounded: true, woundThreat: [-5, 1.65, 0], suspicion: 1, heading: Math.PI, injuries: {} });
  for (let i = 0; i < 900; i++) {
    state.events = []; stepMission(state, map, rules, 1 / 60, { x: 0, z: 0 });
    if (guard.mode === 'peek') frames.push({ guard: structuredClone(guard), pose: guardPose(guard), shot: state.events.some(event => event.type === 'guard-shot') });
    else if (frames.length) return frames;
  }
  assert.fail('the guard never leaned out and back');
}

for (const [side, way] of [['right', 1], ['left', -1]]) for (const gun of ['pistol', 'smg']) test(`a guard with a ${gun} tips out to the ${side} as one body, without a twist`, () => {
  const frames = peek(way, gun), furthest = frames.reduce((best, frame) => (frame.guard.out > best.guard.out ? frame : best));
  const straight = twist(guardPose({ ...furthest.guard, lean: [0, 0] }));   // a submachine gun is held with one shoulder forward
  let last = null;
  for (const { guard, pose, shot } of frames) {
    // The back never stretches (the crouch itself draws it a little short).
    for (const [a, b, long] of [['pelvis', 'chest', 0.3], ['chest', 'neck', 0.25], ['neck', 'head', 0.22]]) {
      assert.ok(size(minus(pose[b], pose[a])) < long + 0.03, `${a} to ${b} is ${size(minus(pose[b], pose[a])).toFixed(3)} m long`);
    }
    const [belly, chest, neck] = [['pelvis', 'chest'], ['chest', 'neck'], ['neck', 'head']].map(([a, b]) => minus(pose[b], pose[a]));
    assert.ok(angle([0, 1, 0], belly) < 40, `the belly tips ${angle([0, 1, 0], belly).toFixed(0)} degrees`);
    assert.ok(angle(belly, chest) < 34, `the back folds ${angle(belly, chest).toFixed(0)} degrees`);
    assert.ok(angle(chest, neck) < 32, `the neck folds ${angle(chest, neck).toFixed(0)} degrees`);
    assert.ok(twist(pose) < straight + 12, `the shoulders turn ${twist(pose).toFixed(0)} degrees from the hips, ${straight.toFixed(0)} standing`);
    // What they see from, and what can be hit, is the head that is drawn.
    const off = minus(pose.head, guardEye(guard));
    assert.ok(size(off) < 0.12, `the eyes are ${size(off).toFixed(2)} m from the head`);
    if (last) for (const name of Object.keys(pose)) assert.ok(size(minus(pose[name], last[name])) < 0.13, `${name} jumps ${size(minus(pose[name], last[name])).toFixed(2)} m in one step`);
    if (shot) assert.ok(guard.out >= 0.9 && guard.raised === 1, 'no shots until they are out and aiming');
    last = pose;
  }
  assert.ok(frames.some(frame => frame.shot));
  // All the way out: hips over the feet, the inner foot near where it was, the gun on its target.
  const { guard, pose } = furthest, inner = way > 0 ? 'left' : 'right', outer = way > 0 ? 'right' : 'left';
  const across = point => (point[2] - guard.position[1]) * -way;
  assert.ok(across(pose.head) > 0.6 && across(pose.pelvis) > 0.3);
  assert.ok(across(pose.pelvis) < across(pose[outer + 'Foot']) + 0.05 && across(pose.pelvis) > across(pose[inner + 'Foot']));
  assert.ok(Math.abs(across(pose[inner + 'Foot']) + 0.11) < 0.25, 'the inner foot stays about where it was');
  const barrel = guardWeaponPose(guard, pose), aim = minus(guard.aimTarget, barrel.position);
  assert.ok(angle(barrel.direction, aim) < 1);
});
