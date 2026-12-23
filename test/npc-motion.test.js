import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guardPose, stepBodies } from '../src/npc-body.js';
import { boneFrames, boneIndex, buildBody, guardLook, poseBody } from '../src/npc-shape.js';
import { drawBetween, remember, STEP } from '../src/steady.js';

function patrol(heading = 0) {
  const guard = { id: 3, position: [2, -3], heading, health: 100, elevation: 0 };
  const state = { guards: [guard], elapsed: 0, player: [0, 0], playerY: 0, projectiles: [] };
  function advance(dx = 0, dz = 0, turn = 0) {
    state.elapsed += STEP;
    guard.position[0] += dx * STEP;
    guard.position[1] += dz * STEP;
    guard.heading += turn * STEP;
    stepBodies(state, {}, STEP);
    return guardPose(guard);
  }
  advance();
  return { guard, state, advance };
}

test('one shoe remains planted through walks, runs, sidesteps, backpedals and pivots', () => {
  const body = buildBody(guardLook('lodge', { id: 0, armored: true }, 31));
  const feet = ['left', 'right'].map(side => {
    const indices = [];
    for (const part of body.parts.filter(p => ['heel', 'sole'].includes(p.name))) {
      for (let v = part.start; v < part.start + part.count; v++) {
        if (body.skinIndex[4 * v] === boneIndex[side + 'Ankle']) indices.push(3 * v);
      }
    }
    assert.ok(indices.length > 0);
    return indices;
  });
  for (const velocity of [[1.4, 0], [3.5, 0], [0, 1.2], [-1.3, 0], [0, 0, 2.3]]) {
    const { guard, advance } = patrol();
    let previous = poseBody(body, guardPose(guard));
    const raised = [false, false];
    for (let i = 0; i < 48; i++) {
      const current = poseBody(body, advance(...velocity));
      const planted = feet.map((indices, side) => {
        const bottom = Math.min(...indices.map(j => current[j + 1]));
        assert.ok(bottom >= -0.001, 'a shoe went below the floor');
        if (bottom > 0.02) raised[side] = true;
        return bottom < 0.004 && indices.every(j =>
          Math.hypot(current[j] - previous[j], current[j + 2] - previous[j + 2]) < 1e-6);
      });
      assert.ok(planted.includes(true), 'lost both contacts at frame ' + i);
      previous = current;
    }
    assert.deepEqual(raised, [true, true]);
  }
});

test('turns cross the heading wrap on the short arc, gaze first, then chest and hips', () => {
  const { guard, advance } = patrol(Math.PI - 0.01);
  guard.heading -= Math.PI * 2;
  const pose = advance(0, 0, 2.4);
  const { gaze, chest, hips } = guard.motion;
  assert.ok(gaze > chest && chest > hips && gaze - hips < 0.05);
  assert.ok(boneFrames(pose)[boneIndex.head].y[2] > 0.99);
  assert.ok(Math.abs(pose.leftFoot[0] - pose.rightFoot[0]) < 0.02);
});

test('interpolation preserves a planted ankle and restores simulation state after drawing', () => {
  const { guard, state, advance } = patrol();
  advance(1.35);
  const before = remember(state), old = guardPose(guard);
  const now = advance(1.35), saved = guard.motion;
  drawBetween(before, state, 0.5, () => {
    const pose = guardPose(guard);
    assert.deepEqual(pose.rightFoot, old.rightFoot);
    assert.ok(Math.abs(pose.leftFoot[0] - (old.leftFoot[0] + now.leftFoot[0]) / 2) < 1e-9);
  });
  assert.equal(guard.motion, saved);
  assert.deepEqual(guardPose(guard), now);
});

test('stopping brings both feet home and relocation drops stale contacts', () => {
  const { guard, advance } = patrol();
  for (let i = 0; i < 17; i++) advance(1.55);
  for (let i = 0; i < 15; i++) advance();
  const settled = guardPose(guard);
  assert.equal(settled.leftFoot[1], 0.12);
  assert.equal(settled.rightFoot[1], 0.12);
  assert.equal(settled.leftFoot[0], settled.rightFoot[0]);
  guard.position = [8, 4];
  guard.elevation = 3;
  const moved = advance();
  assert.deepEqual(moved.leftFoot, [8.05, 3.12, 3.89]);
  assert.deepEqual(moved.rightFoot, [8.05, 3.12, 4.11]);
});
