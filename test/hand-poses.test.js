import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { heldMesh, poseGrip } from '../src/hand-rig.js';
import { gloveShape } from '../src/glove-mesh.js';
import { modelFor } from '../src/weapon-models.js';
import { createHandling, fireKick, weaponPose } from '../src/weapon-handling.js';
import { weapons } from '../src/kit.js';
import { toolPose, moveFor, toolMoves } from '../src/tool-handling.js';
import { heldParts } from '../src/tool-models.js';
import { createToolView } from '../src/tool-view.js';

const identity = new THREE.Quaternion();
const bent = hand => hand.skeleton.bones.some(b => b.quaternion.angleTo(identity) > 0.1);

test('skinned fingers extend from anchored knuckles and return to the closed grip', () => {
  const parts = heldParts('grenade').filter(p => p.role === 'hand' && !p.arm);
  const mesh = heldMesh(parts, new THREE.MeshStandardMaterial());
  const { position, tailoring, skinWeight, skinIndex, normal } = mesh.geometry.attributes;
  assert.equal(mesh.skeleton.bones.length, 16);
  for (const attr of [position, tailoring, skinWeight, skinIndex, normal]) {
    assert.equal(attr.count, position.count);
    assert.ok(attr.array.every(Number.isFinite));
  }
  let tip = -1, anchor = -1;
  for (let i = 0; i < position.count; i++) {
    assert.ok(Math.abs(skinWeight.getX(i) + skinWeight.getY(i) - 1) < 1e-6);
    assert.ok(skinIndex.getX(i) < 16 && skinIndex.getY(i) < 16);
    if (tailoring.getY(i) !== 1) continue;
    if (tailoring.getZ(i) === 1 && tailoring.getW(i) === 0) tip = i;
    if (tailoring.getZ(i) === 3) anchor = i;
  }
  assert.ok(tip >= 0 && anchor >= 0);
  const base = new THREE.Vector3(), point = new THREE.Vector3();
  const travel = i => mesh.getVertexPosition(i, point).distanceTo(base.fromBufferAttribute(position, i));
  for (const amount of [0.25, 0.5, 0.75, 1, 0]) {
    poseGrip(mesh, amount);
    mesh.updateMatrixWorld(true);
    assert.ok(travel(anchor) < 1e-7);
    if (amount === 0) assert.ok(travel(tip) < 1e-7);
    else assert.ok(travel(tip) > 0.03 * amount && travel(tip) < 0.21);
  }
});

test('the forward left thumb curls toward the weapon even as the grip opens', () => {
  for (const key of ['rifle', 'shotgun', 'smg', 'lmg', 'dmr', 'sniper', 'pistol']) {
    const parts = modelFor(key).parts.filter(p => p.moves === 'support');
    const mesh = heldMesh(parts, new THREE.MeshStandardMaterial());
    const joints = parts.find(p => p.panel === 'thumb').joints.map(p => new THREE.Vector3(...p));
    for (const release of [0, 0.5, 1]) {
      poseGrip(mesh, release);
      // Viewed from above, each successive bone turns farther right, toward the palm.
      const angles = joints.slice(1).map((end, i) => {
        const bone = mesh.skeleton.getBoneByName('thumb.' + (i + 1));
        const axis = end.clone().sub(joints[i]).applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()));
        return Math.atan2(axis.x, -axis.z);
      });
      assert.ok(angles[0] < angles[1] && angles[1] < angles[2], key + ' release ' + release);
      if (release === 0) assert.ok(angles[2] > 0, key);
      if (release === 1) assert.ok(angles[0] < 0, key);
    }
  }
});

test('glove seams stay closed across the palm, finger webs and thumb', () => {
  const parts = [...heldParts('grenade'), ...modelFor('rifle').parts, ...modelFor('shotgun').parts];
  for (const palm of parts.filter(p => p.panel === 'palm')) {
    const { positions, indices, weights } = gloveShape(palm);
    // UV seams duplicate vertices. Match each oriented edge to its reverse
    // by bind position and bone influences so they also coincide in motion.
    const edges = new Set();
    const key = i => [
      ...positions.slice(3 * i, 3 * i + 3),
      ...indices.slice(4 * i, 4 * i + 2),
      ...weights.slice(4 * i, 4 * i + 2),
    ].join(',');
    for (let i = 0; i < positions.length / 3; i++) {
      const a = key(i), b = key(i % 3 === 2 ? i - 2 : i + 1);
      if (!edges.delete(b + ' ' + a)) {
        assert.ok(!edges.has(a + ' ' + b));
        edges.add(a + ' ' + b);
      }
    }
    assert.equal(edges.size, 0);
  }
});

test('a shot flexes only the firing index finger, then relaxes it', () => {
  const parts = modelFor('rifle').parts.filter(p => !p.moves && p.role !== 'suppressor');
  const mesh = heldMesh(parts, new THREE.MeshStandardMaterial());
  const h = createHandling(), state = { inventory: { equipped: 'rifle' } };
  const trigger = id => weaponPose(h, state, {}, id).parts.trigger;
  assert.equal(trigger('rifle'), 0);
  fireKick(h, 'rifle');
  h.time = 0.05;
  assert.equal(trigger('pistol'), 0);
  poseGrip(mesh, 0, trigger('rifle'));
  assert.ok(bent(mesh));
  for (const bone of mesh.skeleton.bones) {
    if (!bone.name.startsWith('index.')) assert.ok(bone.quaternion.angleTo(identity) < 1e-6);
  }
  h.time = 0.3;
  poseGrip(mesh, 0, trigger('rifle'));
  assert.equal(bent(mesh), false);
});

test('throws and placements open the visible hand(s) and reset on re-equip', () => {
  const view = createToolView({ parent: new THREE.Group(), material: new THREE.MeshStandardMaterial() });
  const h = createHandling();
  for (const id of ['grenade', 'flashbang', 'molotov', 'detcord', 'claymore', 'knife']) {
    const state = { inventory: { items: { [id]: 2 } }, toolUse: { id, at: 0 } };
    const show = t => {
      state.elapsed = t * toolMoves[moveFor(id)];
      const pose = toolPose(h, state, {}, id);
      view.show(id, pose);
      return pose;
    };
    const active = show(0.2);
    const hands = view.group.children.find(g => g.visible).children.filter(m => m.isSkinnedMesh);
    if (id === 'knife') {
      assert.equal(hands.length, 1);
      assert.equal(bent(hands[0]), false);
      assert.ok(active.item);
      continue;
    }
    assert.equal(active.item, false);
    assert.equal(hands.length, id === 'claymore' ? 2 : 1);
    for (const hand of hands) assert.ok(bent(hand));
    assert.ok(show(0.6).item);
    for (const hand of hands) assert.equal(bent(hand), false);
  }
});

test('support grip opens between holds and tracks the shell up to the port', () => {
  const h = createHandling();
  const pose = (id, r) => weaponPose(h, {
    inventory: { equipped: id }, elapsed: r * weapons[id].reload,
    reloadUntil: weapons[id].reload, ammo: weapons[id].magazine - 1,
  }, {}, id).parts;
  for (const id of ['rifle', 'pistol']) {
    assert.ok(pose(id, 0.115).release > 0.5);
    assert.equal(pose(id, 0.26).release, 0);
    assert.ok(pose(id, 0.82).release > 0.5);
    assert.equal(pose(id, 1).release, 0);
  }
  for (const t of [0.18, 0.3, 0.5]) {
    const { shell, support } = pose('shotgun', t);
    assert.ok(Math.abs(shell[2] - (support[2] - 0.3)) < 0.005);
    assert.ok(Math.abs(shell[1] - support[1]) < 0.01);
  }
  let last = pose('shotgun', 0);
  for (let i = 1; i <= 500; i++) {
    const current = pose('shotgun', i / 500);
    assert.ok(Math.hypot(...current.support.map((v, j) => v - last.support[j])) < 0.02);
    last = current;
  }
});
