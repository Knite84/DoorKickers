import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { baseWeapon, weaponSpec } from '../src/kit.js';
import { weaponModels } from '../src/weapon-models.js';
import { createHandling, handlingFor, weaponPose } from '../src/weapon-handling.js';
import { heldMesh, poseGrip } from '../src/hand-rig.js';
import { BORE, turn } from '../src/weapon-parts.js';

function sample(key, progress, ammo = 0, cycle = false) {
  const spec = weaponSpec(key);
  const state = {
    inventory: { equipped: baseWeapon(key) }, ammo,
    elapsed: progress * (cycle ? spec.interval : spec.reload),
    reloadUntil: cycle ? 0 : spec.reload, shots: cycle ? 1 : 0, nextShot: spec.interval,
  };
  return weaponPose(createHandling(), state, {}, key);
}

const gap = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

test('every empty and partial reload stays continuous and comes back to rest', () => {
  for (const key of Object.keys(weaponModels)) {
    for (const ammo of [0, weaponSpec(key).magazine - 1]) {
      let previous = sample(key, 0, ammo);
      for (let frame = 1; frame <= 600; frame++) {
        const pose = sample(key, frame / 600, ammo);
        assert.ok(gap(pose.parts.support, previous.parts.support) < 0.026, key + ' support at ' + frame);
        assert.ok(gap(pose.position, previous.position) < 0.01, key + ' position');
        assert.ok(gap(pose.rotation, previous.rotation) < 0.035, key + ' rotation');
        assert.ok(pose.parts.release >= 0 && pose.parts.release <= 1, key + ' release');
        previous = pose;
      }
      assert.deepEqual(previous.parts.support, [0, 0, 0]);
      assert.deepEqual(previous.parts.magazine.offset, [0, 0, 0]);
      assert.equal(previous.parts.release, 0);
    }
  }
});

test('the support hand and magazine move as one during the exchange', () => {
  for (const [key, model] of Object.entries(weaponModels)) {
    if (handlingFor(key).reload !== 'magazine') continue;
    for (const t of [0.22, 0.31, 0.5, 0.57, 0.68, 0.733]) {
      const { support, magazine, supportTurn } = sample(key, t).parts;
      assert.ok(gap(support, magazine.offset.map((v, i) => v + model.carry[i])) < 1e-9, key);
      assert.ok(gap(supportTurn, magazine.rotation) < 1e-9);
    }
    assert.equal(sample(key, 0.31).parts.magazine.loaded, false);
    assert.equal(sample(key, 0.31, 1).parts.magazine.loaded, true);
    assert.equal(sample(key, 0.59).parts.magazine.loaded, true);
    if (model.hinge) {
      assert.ok(sample(key, 0.4).parts.cover > 1);
      assert.equal(sample(key, 0.91).parts.cover, 0);
    }
  }
});

test('bolt handles trace a continuous arc with the firing hand, clear of the fixed receiver', () => {
  for (const [key, model] of Object.entries(weaponModels)) {
    if (handlingFor(key).cycle !== 'bolt') continue;
    const mesh = heldMesh(model.parts.filter(p => !p.moves && p.role !== 'suppressor'), new THREE.MeshStandardMaterial(), true);
    const wrist = mesh.skeleton.bones[0], rest = wrist.position.clone();
    const { skinIndex, position } = mesh.geometry.attributes;
    let fixed = 0;
    while (fixed < skinIndex.count && skinIndex.getX(fixed) !== 16) fixed++;
    assert.ok(fixed < skinIndex.count);
    for (const u of [0.16, 0.25, 0.42, 0.5, 0.65, 0.71]) {
      const p = sample(key, u, 1, true).parts;
      const [x, y, z] = model.knob;
      const knob = turn([x, y - BORE, z], [0, 0, p.boltRoll]);
      const grip = [p.firing[0] - 0.006, p.firing[1] - 0.042, p.firing[2] + 0.093];
      assert.ok(gap(grip, [knob[0], knob[1] + BORE, knob[2] + p.bolt[2]]) < 1e-6);
      wrist.position.copy(rest).add(new THREE.Vector3(...p.firing));
      poseGrip(mesh, p.firingRelease, p.trigger, p.hook);
      mesh.updateMatrixWorld(true);
      const vertex = mesh.getVertexPosition(fixed, new THREE.Vector3());
      assert.ok(vertex.distanceTo(new THREE.Vector3().fromBufferAttribute(position, fixed)) < 1e-7);
    }
  }
});

test('shotgun reloads show one shell per missing round and keep the hand on the final pump', () => {
  const capacity = weaponSpec('shotgun').magazine;
  for (let missing = 1; missing <= capacity; missing++) {
    let count = 0, shown = false;
    for (let i = 0; i < 500; i++) {
      const p = sample('shotgun', i / 500, capacity - missing).parts;
      if (p.shell && !shown) count++;
      shown = !!p.shell;
      if (i >= 456) assert.ok(gap(p.support, p.pump) < 1e-8);
    }
    assert.equal(count, missing);
  }
});
