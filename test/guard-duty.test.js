import { test } from 'node:test';
import assert from 'node:assert/strict';
import { larkwater } from '../src/maps/larkwater.js';
import { harlow } from '../src/maps/harlow.js';
import { createMission, distance, stepMission } from '../src/simulation.js';
import { segmentClear } from '../src/combat.js';
import { fireGuardShot } from '../src/guard-tactics.js';
import { findGuardPath } from '../src/navigation.js';
import { mapPosts } from '../src/guard-posts.js';
import { reactToHit, stepBodies } from '../src/npc-body.js';
import { duty } from '../src/guard-duty.js';
import { rulesAt } from '../src/objectives.js';
import { defaults } from '../src/rules.js';
import { defaultLoadout } from '../src/kit.js';

const map = larkwater, { outside } = map, base = { ...defaults, missionSeed: 5, invulnerable: true, friendlyFire: false };
function mission(rules = {}, site = map) { const set = rulesAt(site, { ...base, ...rules }), state = createMission(site, set, defaultLoadout()); state.status = 'active'; return { state, set, site }; }
const off = guard => !outside.inLot(guard.position);
// Two guards on the front walk see the player there, who then runs along `way`.
function chase({ state, set, site }, way, seconds, each = () => {}) {
  let at = 0; state.player = [1.5, 17]; state.playerY = 3.2;
  for (let t = 0; t < seconds; t += 1 / 30) {
    if (t < 2.5) state.guards.slice(0, 2).forEach((guard, k) => { guard.position = [1.5 + k, 10.5 + k * 1.5]; guard.elevation = 3.2; guard.heading = Math.PI / 2; });
    const to = t > 2.5 && way[at], x = to ? to[0] - state.player[0] : 0, z = to ? to[1] - state.player[1] : 0;
    if (to && Math.hypot(x, z) < 0.6) at++;
    stepMission(state, site, set, 1 / 30, { x, z, running: true }); each(t);
  }
}
const street = [[1.5, 20], [0, 25.5], [40, 25.5], [75, 27]];

test('guards find a way from every post to the streets around, and back, round the fences', () => {
  const { state } = mission({ guardCount: 0 });
  for (const spot of [[30, 25], [-40, 25.5], [20, -14], [70, 60]]) for (const post of mapPosts(map)) {
    const height = outside.height(spot), there = findGuardPath(state, map, post.position, post.elevation, spot, height), back = findGuardPath(state, map, spot, height, post.position, post.elevation);
    assert.ok(there.arrives && back.arrives, `${post.name} and ${spot}`);
    let last = null;
    for (const step of there) {
      if (last && !(outside.inLot(last) && outside.inLot(step.position))) assert.ok(outside.open(last, step.position, 0.2), `${post.name} to ${spot} goes through something at ${step.position}`);
      last = step.position;
    }
  }
});

test('closed houses and trees hide people and stop bullets; the lot itself is as it was', () => {
  const { state } = mission({ guardCount: 1 }), alone = createMission(harlow, base, defaultLoadout());
  const house = outside.houses.map(h => h.center ?? h.position ?? [h.x, h.z]).sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0];
  assert.ok(house.every(Number.isFinite));
  const y = outside.height(house) + 1.5, a = [house[0] - 25, y, house[1]], b = [house[0] + 25, y, house[1]];
  assert.equal(segmentClear(state, map, a, b), false);
  const [guard] = state.guards, set = { ...base, invulnerable: false, guardAccuracy: 2 };
  const shoot = z => { state.health = 100; guard.position = [house[0] - 12, z]; guard.elevation = outside.height(guard.position); state.player = [house[0] + 12, z]; state.playerY = outside.height(state.player); guard.heading = 0; guard.aimTarget = [state.player[0], state.playerY + 1.3, z]; fireGuardShot(state, map, set, guard); return state.events.filter(event => event.type === 'guard-shot').at(-1); };
  for (let i = 0; i < 10; i++) { assert.ok(shoot(house[1])); assert.equal(state.health, 100, 'nothing comes through the house'); }
  house.splice(0, 2, 12, 25.5); let hits = 0;   // the same shots along the open street
  for (let i = 0; i < 10; i++) { shoot(25.5); hits += state.health < 100; }
  assert.ok(hits > 0);
  for (const [from, to] of [[[1.5, 4.8, 10], [1.5, 4.8, 17]], [[-6, 4.8, -6], [6, 4.8, 2]], [[1, 1.6, 1], [0, 1.6, -20]]]) assert.equal(segmentClear(state, map, from, to), segmentClear(alone, harlow, from, to));
});

test('some guards go after a runner; the others hold the house', () => {
  const m = mission({ guardCount: 5 }), { state } = m, went = new Set(); let held = 0;
  chase(m, street, 32, () => { for (const guard of state.guards) if (off(guard)) went.add(guard.id); held = Math.max(held, state.guards.filter(guard => guard.mode === 'hold').length); });
  assert.equal(went.size, Math.floor(5 * duty.share)); assert.ok(held >= 2, `${held} held`);
  assert.ok(state.guards.filter(guard => !went.has(guard.id)).every(guard => guard.holdAt), 'whoever stays has a place to hold');
});

test('a chase is broken off, and everyone ends up back on their rounds', () => {
  const m = mission({ guardCount: 5 }), { state } = m; let furthest = 0; const modes = new Set();
  chase(m, [...street, [130, 27]], 190, () => { for (const guard of state.guards) { modes.add(guard.mode); furthest = Math.max(furthest, guard.position[0] - outside.bounds.maxX); } });
  assert.ok(furthest > 15 && furthest < duty.leash + 5, `${furthest} m`);
  assert.ok(modes.has('return') && modes.has('hold'));
  assert.deepEqual(state.guards.filter(off).map(guard => guard.id), []); assert.ok(state.guards.every(guard => guard.mode === 'patrol'), state.guards.map(guard => guard.mode).join());
  assert.equal(state.pursuit, null);
});

test('a lone guard goes too, and comes back', () => {
  const m = mission({ guardCount: 1 }); let out = false;
  chase(m, [...street, [130, 27]], 170, () => { out ||= off(m.state.guards[0]); });
  assert.ok(out && !off(m.state.guards[0]));
});

test('a guard who falls in the street stays there, on the ground', () => {
  const { state } = mission({ guardCount: 1 }), [guard] = state.guards, spot = [30, 25];
  Object.assign(guard, { position: [...spot], elevation: outside.height(spot), health: 0 });
  reactToHit(guard, {}, true);
  for (let i = 0; i < 90; i++) stepBodies(state, map, 1 / 30);
  assert.ok(distance(guard.position, spot) < 2); assert.ok(Math.abs(guard.elevation - outside.height(guard.position)) < 0.35, `${guard.elevation}`);
});

test('a mission can be won from the street: in, the archive, and out where you came from', () => {
  for (const entryPoint of Object.keys(map.entries)) {
    const site = map.from(entryPoint), m = mission({ entryPoint, guardCount: 0 }, site), { state, set } = m;
    assert.deepEqual(site.extraction.position, entryPoint === 'courtyard' ? harlow.extraction.position : state.player); assert.equal(map.from(entryPoint), site);
    assert.equal(site.outside, map.outside);
    const step = () => stepMission(state, site, set, 1 / 30, { x: 0, z: 0 });
    step(); assert.equal(state.status, 'active');
    state.player = [...map.objective.position]; state.playerY = 0; step(); state.collected = true; step(); assert.equal(state.status, 'active');
    state.player = [...site.extraction.position]; state.playerY = 3.2; step(); assert.equal(state.status, 'complete', entryPoint);
  }
});

test('looking around is only offered in the neighborhood, and nobody is about', () => {
  assert.equal(rulesAt(harlow, { ...defaults, objective: 'walk' }).objective, 'archive');
  const set = rulesAt(map, { ...defaults, objective: 'walk', teammate: 'armed', challengeMinutes: 3 });
  assert.equal(set.guardCount, 0); assert.equal(set.teammate, 'none'); assert.equal(set.challengeMinutes, 0);
  assert.equal(rulesAt(map, { ...defaults, guardCount: 4 }).guardCount, 4);
});

test('a chase stays cheap to work out', () => {
  const m = mission({ guardCount: 8 }), times = []; let from = performance.now();
  chase(m, street, 60, () => { const now = performance.now(); times.push(now - from); from = now; });
  times.sort((a, b) => a - b);
  assert.ok(times[Math.floor(times.length / 2)] < 8, `${times[Math.floor(times.length / 2)]} ms`);
});
