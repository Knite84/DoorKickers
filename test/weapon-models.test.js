import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { weapons } from '../src/kit.js';
import { weaponModels, modelFor, suppressorFor } from '../src/weapon-models.js';
import { finishes, partBounds, BORE } from '../src/weapon-parts.js';
import { buildParts } from '../src/weapon-mesh.js';
import { sectionDistance, wrapFinger } from '../src/weapon-hands.js';
import { weaponTexture } from '../src/weapon-surface.js';
import { restFor, handlingFor, createHandling, fireKick, weaponPose } from '../src/weapon-handling.js';

const all = Object.entries(weaponModels);
const finite = v => Array.isArray(v) ? v.every(finite) : Number.isFinite(v);
const triangles = geometry => geometry.attributes.position.count / 3;
// The groups src/weapon-view.js draws: one mesh each.
const groups = model => { const out = {}; for (const part of model.parts) (out[part.role === 'suppressor' ? 'suppressor' : part.moves ?? 'still'] ??= []).push(part); return out; };
const bare = model => model.parts.filter(p => !p.role);
const reachOf = parts => Math.min(...parts.map(p => partBounds(p).min[2]));

test('every firearm has a model with a muzzle and hands, and a suppressor where one can be fitted', () => {
  for (const id of Object.keys(weapons)) {
    const model = modelFor(id);
    assert.ok(model, `${id} has no model`);
    assert.ok(model.parts.length >= 10, id);
    assert.ok(model.parts.some(p => p.role === 'hand'), `${id} lacks hands`);
    if (id === 'minigun') continue;
    assert.ok(model.parts.some(p => p.role === 'suppressor'), `${id} lacks a suppressor`);
    assert.ok(suppressorFor(id) > 0);
  }
  assert.equal(all.length, 34);
});

test('parts are well formed', () => {
  for (const [id, model] of all) for (const [n, part] of model.parts.entries()) {
    const name = `${id} part ${n} (${part.shape})`;
    assert.ok(part.position.length === 3 && finite(part.position) && finite(part.rotation ?? []), name);
    assert.ok(Number.isInteger(part.color) && finishes[part.finish], name);
    assert.ok([undefined, 'magazine', 'support', 'bolt', 'pump', 'rotor', 'slide'].includes(part.moves), name);
    if (part.shape === 'box') assert.ok(part.size.length === 3 && part.size.every(v => v > 0), name);
    else if (part.shape === 'cylinder') assert.ok(part.radius > 0 && part.length > 0, name);
    else if (part.shape === 'profile') assert.ok(part.depth > 0 && part.outline.length >= 3 && finite(part.outline) && finite(part.holes) && 'xyz'.includes(part.axis), name);
    else if (part.shape === 'turned') assert.ok(part.outline.length >= 2 && finite(part.outline) && part.outline.every(([, r]) => r >= 0), name);
    else if (part.shape === 'sweep') assert.ok(part.path.length >= 2 && part.path.every(s => finite(s.p) && s.r.every(r => r > 0)), name);
    else assert.fail(`${name}: unknown shape`);
  }
});

test('every solid part is built closed with its faces outwards', () => {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), middle = new THREE.Vector3();
  for (const [id, model] of all) for (const [n, part] of model.parts.entries()) {
    if (part.shape === 'turned' && part.outline.length === 2) continue;   // a lone disc: a lens or the dark of a bore
    const geometry = buildParts([part]), p = geometry.attributes.position; let volume = 0;
    geometry.computeBoundingBox(); geometry.boundingBox.getCenter(middle);
    for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i).sub(middle); b.fromBufferAttribute(p, i + 1).sub(middle); c.fromBufferAttribute(p, i + 2).sub(middle); volume += a.dot(b.cross(c)); }
    assert.ok(volume > 0, `${id} part ${n} (${part.shape}) is inside out`);
  }
});

test('the barrel points forward, the sight stands above it, and a suppressor continues it', () => {
  for (const [id, model] of all) {
    assert.ok(model.muzzle[2] < -0.1, `${id} muzzle is not forward`);
    assert.ok(Math.abs(model.muzzle[0]) < 1e-9);
    assert.ok(Math.abs(reachOf(bare(model)) - model.muzzle[2]) < 0.012, `${id}: something sticks out past the muzzle, or it is not at the barrel's end`);
    if (id !== 'minigun') assert.ok(model.sight[1] > BORE + 0.015 && Math.abs(model.sight[0]) < 1e-9, `${id} sight`);
    const can = model.parts.filter(p => p.role === 'suppressor');
    if (!can.length) continue;
    assert.ok(Math.abs(reachOf(can) - (model.muzzle[2] - model.suppressorLength)) < 0.012, `${id} suppressor length`);
    assert.ok(Math.max(...can.map(p => partBounds(p).max[2])) >= model.muzzle[2] - 0.001, `${id} suppressor floats off the muzzle`);
  }
});

test('nothing stands in the line of the iron sights', () => {
  // From the eye, along the sight line: only the sights' own rings, posts and ears may be near it.
  for (const [id, model] of all) {
    if (id === 'minigun' || /^(dmr|sniper)/.test(id)) continue;
    const [x, y, z] = model.sight, ray = new THREE.Ray(new THREE.Vector3(x, y + 0.0012, handlingFor(id).eyeRelief + z + 0.3), new THREE.Vector3(0, 0, -1));
    const p = buildParts(model.parts).attributes.position, corner = [0, 1, 2].map(() => new THREE.Vector3()), hit = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 3) { corner.forEach((v, k) => v.fromBufferAttribute(p, i + k)); assert.ok(!ray.intersectTriangle(...corner, false, hit), `${id}: blocked at z ${hit.z.toFixed(3)}`); }
  }
});

test('overall lengths are close to the published ones', () => {
  // Millimetres, stock extended, without a suppressor. The Honey Badger's is built in.
  const published = {
    'rifle:m4urgi': 838, 'rifle:rattler': 597, 'rifle:boombox': 794, 'dmr:m110a1': 960, 'dmr:sr25': 1029, 'dmr:qfix86': 930, 'dmr:cross': 927,
    'sniper:mrad338': 1255, 'sniper:tac50': 1448, 'sniper:m107a1': 1219, 'smg:mp5': 680, 'smg:mp5k': 325, 'smg:apc10': 623, 'lmg:mk46': 908, 'lmg:mk48': 1010, 'lmg:mmg338': 1270,
    'pistol:glock19': 185, 'pistol:glock17': 202, 'pistol:m17': 203, 'pistol:staccato': 216, 'pistol:mk23': 245,
  };
  for (const [id, length] of Object.entries(published)) assert.ok(Math.abs(weaponModels[id].length * 1000 / length - 1) < 0.04, `${id}: ${Math.round(weaponModels[id].length * 1000)} mm, should be about ${length}`);
});

test('longer weapons have longer models: pistol < SMG < rifle < DMR < sniper', () => {
  const reach = id => -weaponModels[id].muzzle[2];
  assert.ok(reach('pistol') < reach('smg') && reach('smg') < reach('rifle') && reach('rifle') < reach('dmr') && reach('dmr') < reach('sniper'));
});

test('a gun with its hands is at most five draw calls and 15,000 triangles', () => {
  for (const [id, model] of all) {
    const drawn = groups(model);
    assert.ok(Object.keys(drawn).length <= 5, `${id}: ${Object.keys(drawn)}`);
    const count = Object.entries(drawn).filter(([name]) => name !== 'suppressor').reduce((sum, [, parts]) => sum + triangles(buildParts(parts)), 0);
    assert.ok(count <= 15000, `${id}: ${count} triangles`);
  }
});

test('the parts that move are there: magazines, bolts, the pump and the rotor', () => {
  for (const [id, model] of all) {
    const drawn = groups(model), spec = handlingFor(id);
    if (id !== 'minigun') assert.ok(drawn.support, `${id}: the support hand should come away for a reload`);
    if (spec.reload === 'magazine') assert.ok(drawn.magazine, id);
    if (id.startsWith('pistol:')) assert.ok(drawn.slide, id);
    if (spec.cycle) assert.ok(drawn[spec.cycle], `${id} has no ${spec.cycle}`);
  }
  assert.ok(groups(weaponModels.minigun).rotor);
});

test('a pistol slide cycles with the sights and stays back during an empty reload', () => {
  for (const [id, model] of all.filter(([key]) => key.startsWith('pistol:'))) {
    const h = createHandling(), state = { inventory: { equipped: 'pistol' }, ammo: 3 };
    const slide = () => weaponPose(h, state, {}, id).parts.slide;
    const moving = groups(model).slide;
    assert.ok(moving.some(p => p.detail === 'slide'));
    assert.ok(moving.some(p => partBounds(p).max[1] > model.sight[1] - 0.001));
    assert.ok(moving.every(p => !p.role && p.detail !== 'barrel'));
    assert.equal(slide(), 0);
    fireKick(h, id);
    h.time = 0.035;
    const open = slide();
    assert.ok(open > 0.02 && open < 0.04);
    assert.equal(weaponPose(h, state, {}, 'rifle').parts.slide, 0);
    h.time = 0.14;
    assert.equal(slide(), 0);
    state.ammo = 0;
    assert.equal(slide(), open);
    state.reloadUntil = weapons.pistol.reload;
    state.elapsed = 0.55 * state.reloadUntil;
    assert.equal(slide(), open);
    state.ammo = 1;
    assert.equal(slide(), 0);
    state.ammo = 0;
    state.elapsed = 0.83 * state.reloadUntil;
    assert.ok(slide() > 0 && slide() < open);
    state.elapsed = 0.95 * state.reloadUntil;
    assert.equal(slide(), 0);
  }
});

test('the packed finish map is shared and rigid panel coordinates stay separate from gloves', () => {
  const map = weaponTexture();
  assert.equal(weaponTexture(), map);
  assert.equal(map.wrapS, THREE.RepeatWrapping);
  assert.ok(map.generateMipmaps);
  for (const [id, model] of all) {
    const rigid = model.parts.filter(p => p.role !== 'hand');
    const { position, tailoring } = buildParts(rigid).attributes;
    assert.equal(tailoring.count, position.count, id);
    assert.ok(tailoring.array.every(Number.isFinite), id);
    let painted = false;
    for (let i = 0; i < tailoring.count; i += 3) {
      const tag = tailoring.getZ(i);
      painted ||= tag < 0;
      assert.ok(tag <= 0 && tag === tailoring.getZ(i + 1) && tag === tailoring.getZ(i + 2), id);
    }
    assert.ok(painted, id);
  }
});

test('fingers bend round what they hold without sinking into it', () => {
  const section = [15, 25, 12];
  for (const radius of [9, 11]) {
    const joints = wrapFinger([26, -12], [44, 27, 21], radius, section);
    for (const joint of joints.slice(1)) { const d = sectionDistance(joint, section); assert.ok(d > radius - 3 && d < radius + 14, `joint ${d.toFixed(1)} mm from the grip`); }
  }
});

test('both hands touch what they hold', () => {
  // The gap between each fingertip and the nearest surface of the gun (or the other hand).
  const triangle = new THREE.Triangle(), nearest = new THREE.Vector3(), tip = new THREE.Vector3();
  for (const [id, model] of all) {
    const hands = model.parts.filter(p => p.role === 'hand'), isFinger = p => p.finish === 'glove' && p.path.length >= 8;
    const sides = [p => p.moves !== 'support', p => p.moves === 'support'].filter(side => hands.some(side));
    for (const side of sides) {
      const held = buildParts([...bare(model), ...hands.filter(p => !side(p) && p.finish === 'glove')]).attributes.position;
      const gaps = hands.filter(p => side(p) && isFinger(p)).map(p => {
        const { p: end, r } = p.path.at(-1); tip.set(...end); let gap = Infinity;
        for (let i = 0; i < held.count; i += 3) {
          triangle.a.fromBufferAttribute(held, i); triangle.b.fromBufferAttribute(held, i + 1); triangle.c.fromBufferAttribute(held, i + 2);
          gap = Math.min(gap, triangle.closestPointToPoint(tip, nearest).distanceTo(tip));
        }
        return gap - Math.max(...r);
      });
      assert.ok(gaps.length >= 3, `${id}: ${gaps.length} fingers`);
      assert.ok(gaps.filter(gap => gap < 0.006).length >= 2 && Math.max(...gaps) < 0.016, `${id}: fingertips are ${gaps.map(g => (g * 1000).toFixed(1))} mm off`);
    }
  }
});

test('a resting long gun is turned to show its side; a pistol points where you aim', () => {
  for (const [id] of all) {
    const { position, turn } = restFor(id);
    if (id.startsWith('pistol')) {
      // Where its bore line passes 8 m out, next to the middle of the view. Changed on purpose, 2026-12-23.
      const ahead = 8 + position[2], right = position[0] - Math.tan(turn[1]) * ahead, up = position[1] + Math.tan(turn[0]) * ahead;
      assert.ok(Math.hypot(right, up) < 0.02 && turn[2] === 0, `${id} points ${right.toFixed(2)}, ${up.toFixed(2)} m off`);
    } else assert.ok(turn[1] > 0.08 && turn[1] < 0.35, `${id} turn`);
    assert.ok(position[0] > 0.08 && position[1] < -0.1 && position[2] < -0.35, `${id} position`);
  }
});

test('low-detail geometry for guns in other hands is much lighter and has no colours', () => {
  for (const id of Object.keys(weaponModels).filter(k => k.startsWith('pistol:'))) {
    const parts = bare(weaponModels[id]), rough = buildParts(parts, { rough: true, paint: false });
    assert.ok(triangles(rough) < triangles(buildParts(parts)) * 0.6, id);
    assert.ok(!rough.attributes.color && rough.attributes.normal);
  }
});
