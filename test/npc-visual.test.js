import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { guardPose } from '../src/npc-body.js';
import { buildBody, guardLook, poseBody, materialSlots } from '../src/npc-shape.js';
import { createGuardVisual, getGuardBodyMaterials } from '../src/npc-visual.js';

test('Three.js skinning preserves blended vertices and material groups away from the origin', () => {
  const palette = getGuardBodyMaterials().map(material => material.clone());
  for (const armored of [false, true]) {
    const guard = { id: 3, armored, position: [8, -6], heading: 1.1, health: 100 };
    const look = guardLook('martelli', guard, 4242);
    const data = buildBody(look);
    const group = createGuardVisual(color => new THREE.MeshStandardMaterial({ color }),
      { body: 'skinned', look, bodyMaterial: palette });
    const mesh = group.children.find(child => child.isSkinnedMesh);
    const { attributes, groups, index } = mesh.geometry;
    assert.equal(mesh.material, palette);
    assert.deepEqual(groups, data.groups);
    assert.equal(groups.reduce((sum, g) => sum + g.count, 0), index.count);
    assert.equal(attributes.uv.count, attributes.position.count);
    assert.equal(attributes.region.count, attributes.position.count);
    assert.ok(attributes.region.array.some(tag => tag > 0));
    for (const slot of Object.values(materialSlots)) {
      assert.ok(groups.some(g => g.materialIndex === slot));
    }
    for (const pose of [{ stride: 1.2 }, { duck: 0.6, aimTarget: [9, 1, 3] }, { surrendered: true }]) {
      const current = { ...guard, ...pose };
      group.userData.update(current);
      group.updateMatrixWorld(true);
      const expected = poseBody(data, guardPose(current));
      const actual = new THREE.Vector3(), target = new THREE.Vector3();
      for (let i = 0; i < attributes.position.count; i++) {
        mesh.getVertexPosition(i, actual);
        target.fromArray(expected, i * 3);
        assert.ok(actual.distanceTo(target) < 0.00001, 'vertex ' + i + ' diverged from its pose');
      }
    }
  }
});

test('skinned fingers release on surrender but keep their grip when aiming overhead', () => {
  const guard = { id: 1, position: [0, 0], heading: 0, health: 100 };
  const group = createGuardVisual(color => new THREE.MeshStandardMaterial({ color }), { body: 'skinned' });
  const mesh = group.children.find(child => child.isSkinnedMesh);
  const fingers = mesh.geometry.morphAttributes.position[0];
  assert.ok(fingers.array.some((x, i) => x !== mesh.geometry.attributes.position.array[i]));
  for (const state of [{ surrendered: true }, { aimTarget: [0.15, 4, 0] }, {}]) {
    group.userData.update({ ...guard, ...state });
    assert.equal(mesh.morphTargetInfluences[0], state.surrendered ? 1 : 0);
  }
});
