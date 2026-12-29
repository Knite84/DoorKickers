import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bodySegments, guardPose } from '../src/npc-body.js';
import { maps } from '../src/maps/index.js';
import { restJoints, bones, boneFrames, restFrames, carry, guardLook, buildBody, poseBody, mapGuardMix, armoredKits, captiveLook, mateLook } from '../src/npc-shape.js';

const close = (a, b, eps = 1e-6) => a.every((v, i) => Math.abs(v - b[i]) < eps);
const looks = Array.from({ length: 12 }, (_, id) => guardLook('harlow', { id, armored: id === 3 }, 4242));
// Every kind of dressed body: plates and vests in different builds and extras, your teammate, the captive.
const everyone = [...Array.from({ length: 8 }, (_, id) => guardLook('lodge', { id, armored: true, armor: id % 2 ? 'vest' : 'plate' }, 31)), mateLook, captiveLook];

// Distance from a point to the segment between two joints.
function toSegment(p, a, b) {
  const ab = b.map((v, i) => v - a[i]), ap = p.map((v, i) => v - a[i]);
  const len2 = ab.reduce((s, v) => s + v * v, 0), t = len2 ? Math.max(0, Math.min(1, ap.reduce((s, v, i) => s + v * ab[i], 0) / len2)) : 0;
  return Math.hypot(...p.map((v, i) => v - (a[i] + ab[i] * t)));
}
const insideCapsules = (p, pose, tolerance) => bodySegments.some(([a, b, radius]) => toSegment(p, pose[a], pose[b]) <= radius + tolerance);

test('every vertex is weighted to real bones, and the weights add up to one', () => {
  for (const look of [...looks, ...everyone]) {
    const body = buildBody(look);
    for (let v = 0; v < body.positions.length / 3; v++) {
      const weights = body.skinWeight.slice(v * 4, v * 4 + 4), total = weights.reduce((s, w) => s + w, 0);
      assert.ok(Math.abs(total - 1) < 1e-9);
      for (let k = 0; k < 4; k++) if (weights[k] > 0) assert.ok(body.skinIndex[v * 4 + k] >= 0 && body.skinIndex[v * 4 + k] < bones.length);
    }
    assert.equal(body.indices.length % 3, 0);
    // A suit is about 4,000 and a full set of rifle plates about 10,600. Eight of the largest
    // are still a seventh of what a room in the house draws.
    assert.ok(body.indices.length / 3 < (look.suit ? 4000 : 12000), `${body.indices.length / 3} triangles`);
  }
});

test('in the rest pose the body does not move, and each bone carries its two joints exactly', () => {
  const body = buildBody(looks[0]);
  assert.ok(close(poseBody(body, restJoints), body.positions, 1e-9));
  const pose = guardPose({ id: 0, position: [3, -2], heading: 0.7, health: 100, stride: 1.3, aimTarget: [8, 1.6, 4] });
  const rest = restFrames(), now = boneFrames(pose);
  bones.forEach(([, from, to], i) => {
    assert.ok(close(carry(restJoints[from], rest[i], now[i]), pose[from]), `${from}`);
    assert.ok(close(carry(restJoints[to], rest[i], now[i]), pose[to]), `${to}`);
  });
});

test('the solid body stays inside the hit capsules while standing, walking and aiming', () => {
  const poses = [
    guardPose({ id: 0, position: [0, 0], heading: 0, health: 100 }),
    guardPose({ id: 0, position: [0, 0], heading: 1.1, health: 100, stride: 0.9 }),
    guardPose({ id: 0, position: [0, 0], heading: -0.4, health: 100, aimTarget: [5, 1.4, 2] }),
  ];
  for (const look of [...looks, ...everyone]) {
    const body = buildBody(look);
    for (const pose of poses) {
      const placed = poseBody(body, pose);
      for (const part of body.parts.filter(p => p.solid)) for (let v = part.start; v < part.start + part.count; v++) {
        const p = placed.slice(v * 3, v * 3 + 3);
        // 4 cm: the top of the shoulder sits in the seam between the chest and arm zones.
        assert.ok(insideCapsules(p, pose, 0.04), `${part.name} vertex outside every capsule`);
      }
    }
  }
});

test('the body fills the capsules: the torso and head reach most of their radius', () => {
  const body = buildBody({ ...looks[0], girth: 1 }), pose = restJoints;
  for (const [zone, a, b, radius] of [['torso', 'pelvis', 'chest', 0.165], ['head', 'head', 'head', 0.125]]) {
    const part = body.parts.find(p => p.name === zone);
    let widest = 0;
    for (let v = part.start; v < part.start + part.count; v++) widest = Math.max(widest, toSegment(body.positions.slice(v * 3, v * 3 + 3), pose[a], pose[b]));
    assert.ok(widest > radius * 0.7, `${zone} reaches ${widest.toFixed(3)} of ${radius}`);
  }
});

test('looks follow the map mix and the seed, and armoured guards wear plates', () => {
  const count = (mapId, style) => Array.from({ length: 400 }, (_, id) => guardLook(mapId, { id }, 7)).filter(l => l.style === style).length;
  assert.ok(Math.abs(count('lodge', 'tactical') / 400 - mapGuardMix.lodge.tactical) < 0.08);
  assert.ok(Math.abs(count('harlow', 'security') / 400 - mapGuardMix.harlow.security) < 0.08);
  assert.deepEqual(guardLook('harlow', { id: 2 }, 99), guardLook('harlow', { id: 2 }, 99));
  assert.notDeepEqual(guardLook('harlow', { id: 2, armored: true }, 99), guardLook('harlow', { id: 2, armored: true }, 100));
  assert.equal(guardLook('harlow', { id: 5, armored: true }, 1).vest, 'plate');
});

test('unarmored guards share the same suit and face on every map', () => {
  const reference = buildBody(looks[0]);
  for (const name of ['jacket', 'tie', 'lapel', 'hair', 'sunglasses', 'leftSleeve', 'rightTrouser']) {
    assert.ok(reference.parts.some(part => part.name === name), name);
  }
  for (const map of Object.keys(mapGuardMix)) {
    const look = guardLook(map, { id: 8, armored: false }, 873);
    assert.equal(look.vest, 'none');
    assert.deepEqual(buildBody(look), reference);
  }
  const armored = buildBody(looks[3]);
  assert.ok(armored.parts.some(part => part.name === 'vestFront'));
  assert.ok(!armored.parts.some(part => part.name === 'jacket'));
});

test('every part is wound so its faces point outward (front faces are drawn, back faces culled)', () => {
  for (const look of [looks[1], ...everyone]) checkWinding(buildBody(look));
});

test('gear is worn by the right guards, and plates and vests look different from across a room', () => {
  const has = (look, name) => buildBody(look).parts.some(part => part.name === name);
  const plate = guardLook('lodge', { id: 1, armored: true, armor: 'plate' }, 5), vest = guardLook('lodge', { id: 1, armored: true, armor: 'vest' }, 5);
  for (const name of ['helmet', 'cummerbund', 'knuckles']) assert.ok(has(plate, name) && !has(vest, name), name);
  for (const name of ['hair', 'badge', 'zip']) assert.ok(has(vest, name) && !has(plate, name), name);
  for (const look of [captiveLook, mateLook]) assert.ok(!has(look, 'vestFront') && !has(look, 'jacket'));
  // The armor is always clearly darker than the shirt it covers.
  const bright = hex => 0.3 * (hex >> 16) + 0.59 * ((hex >> 8) & 255) + 0.11 * (hex & 255);
  for (const kit of [...armoredKits.plate, ...armoredKits.vest]) assert.ok(bright(kit.accent) < bright(kit.top) * 0.65);
  // Nobody hostile wears blue sleeves: that is how you know your teammate.
  const blue = hex => (hex & 255) - (hex >> 16);
  assert.ok(blue(mateLook.top) > 100);
  for (const kit of [...armoredKits.plate, ...armoredKits.vest]) assert.ok(blue(kit.top) < 8, kit.top.toString(16));
});

test('the plates cover the chest that the hit zones protect, front and back', () => {
  const body = buildBody(looks[3]);
  for (const [name, side] of [['vestFront', 1], ['vestBack', -1]]) {
    const part = body.parts.find(p => p.name === name), xs = [], ys = [], zs = [];
    for (let v = part.start; v < part.start + part.count; v++) { xs.push(body.positions[v * 3] * side); ys.push(body.positions[v * 3 + 1]); zs.push(body.positions[v * 3 + 2]); }
    assert.ok(Math.min(...ys) < 1.08 && Math.max(...ys) > 1.37, `${name} height`);
    assert.ok(Math.min(...zs) < -0.1 && Math.max(...zs) > 0.1, `${name} width`);
    assert.ok(Math.min(...xs) > 0, `${name} is on its own side`);
  }
});

function checkWinding(body) {
  const P = body.positions, at = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  for (const part of body.parts) {
    const centroid = [0, 0, 0];
    for (let v = part.start; v < part.start + part.count; v++) at(v).forEach((x, k) => { centroid[k] += x / part.count; });
    let outward = 0, total = 0;
    for (let t = 0; t < body.indices.length; t += 3) {
      const [a, b, c] = [body.indices[t], body.indices[t + 1], body.indices[t + 2]];
      if (a < part.start || a >= part.start + part.count) continue;
      const A = at(a), B = at(b), C = at(c), ab = B.map((x, k) => x - A[k]), ac = C.map((x, k) => x - A[k]);
      const n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
      const mid = A.map((x, k) => (x + B[k] + C[k]) / 3 - centroid[k]);
      if (Math.hypot(...n) < 1e-12) continue;
      total++; if (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] > 0) outward++;
    }
    if (total === 0 || outward / total > 0.9) continue;
    // Curved straps and turned-down collars have faces that rightly look back at their middle.
    // They are sound when every triangle agrees with its neighbours and the whole encloses space.
    const edges = new Set(); let volume = 0, triangles = 0;
    for (let t = 0; t < body.indices.length; t += 3) {
      const corners = [0, 1, 2].map(k => body.indices[t + k]);
      if (corners[0] < part.start || corners[0] >= part.start + part.count) continue;
      triangles++; corners.forEach((a, k) => edges.add(`${a}>${corners[(k + 1) % 3]}`));
      const [A, B, C] = corners.map(i => at(i).map((x, k) => x - centroid[k]));
      volume += A[0] * (B[1] * C[2] - B[2] * C[1]) + A[1] * (B[2] * C[0] - B[0] * C[2]) + A[2] * (B[0] * C[1] - B[1] * C[0]);
    }
    const shared = [...edges].filter(edge => edges.has(edge.split('>').reverse().join('>'))).length;
    assert.ok(edges.size === triangles * 3 && shared > edges.size * 0.7 && volume > 0, `${part.name}: ${outward}/${total} faces point outward`);
  }
}

test('the ids the game passes find each building\'s own mix of guards', () => {
  for (const [name, mix] of Object.entries(mapGuardMix)) {
    const { id } = maps[name], looks = Array.from({ length: 400 }, (_, guard) => guardLook(id, { id: guard }, 7));
    assert.ok(Math.abs(looks.filter(look => look.style === 'tactical').length / 400 - mix.tactical) < 0.08, id);
    assert.deepEqual(guardLook(id, { id: 2, armored: true }, 99), guardLook(name, { id: 2, armored: true }, 99));
  }
});
