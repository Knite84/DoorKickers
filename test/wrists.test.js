import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { weaponModels } from '../src/weapon-models.js';
import { toolModels, heldParts } from '../src/tool-models.js';

// How far a hand is turned from its forearm, in degrees: towards the little finger (negative:
// the thumb), and towards the back of the hand or the palm.
function wristBend(parts) {
  const vector = p => new THREE.Vector3(...p), between = (from, to) => vector(to.p).sub(vector(from.p)).normalize();
  // The palm runs from the knuckles to the wrist; the sleeve from the wrist to the elbow.
  const palm = parts.find(p => p.finish === 'glove' && p.sides === 14 && p.path.length === 6).path, sleeve = parts.find(p => p.folds).path;
  const across = vector(parts.find(p => p.finish === 'glove' && p.sides === 14).side);   // little finger to index
  const hand = between(palm.at(-1), palm[0]), forearm = between(sleeve.at(-1), sleeve[0]);
  across.addScaledVector(hand, -across.dot(hand)).normalize();
  const back = new THREE.Vector3().crossVectors(hand, across), degrees = 180 / Math.PI;
  return { side: Math.atan2(forearm.dot(across), forearm.dot(hand)) * degrees, back: Math.abs(Math.asin(forearm.dot(back))) * degrees };
}

const held = [...Object.entries(weaponModels).map(([id, model]) => [id, model.parts]), ...Object.keys(toolModels).map(id => [id, heldParts(id)])];

test('no palm is twisted', () => {
  // Which way the palm's width points at each step of its path, as src/weapon-mesh.js works it out.
  for (const [id, parts] of held) for (const { path, side } of parts.filter(p => p.role === 'hand' && p.finish === 'glove' && p.sides === 14 && p.path.length === 6)) {
    const widths = path.map((_, i) => {
      const along = new THREE.Vector3(...path[Math.min(path.length - 1, i + 1)].p).sub(new THREE.Vector3(...path[Math.max(0, i - 1)].p)).normalize(), width = new THREE.Vector3(...side);
      return width.addScaledVector(along, -width.dot(along)).normalize();
    });
    for (let i = 1; i < widths.length; i++) { const turn = widths[i].angleTo(widths[i - 1]) * 180 / Math.PI; assert.ok(turn < 45, `${id}: the palm twists ${turn.toFixed(0)} degrees at step ${i}`); }
  }
});

test('no wrist is bent further than a real one can go', () => {
  // A real wrist reaches about 35 degrees to the little finger, 20 to the thumb and 60 back.
  for (const [id, parts] of held) for (const support of [false, true]) {
    const one = parts.filter(p => p.role === 'hand' && (p.moves === 'support') === support);
    if (!one.length) continue;
    const { side, back } = wristBend(one), name = `${id}, ${support ? 'left' : 'right'} hand`;
    assert.ok(side < 38 && side > -20, `${name}: bent ${side.toFixed(0)} degrees sideways`);
    assert.ok(back < 40, `${name}: bent ${back.toFixed(0)} degrees back`);
  }
});
