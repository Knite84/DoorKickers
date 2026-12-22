import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courtyard } from '../src/maps/courtyard.js';
import { maps, resolveMap } from '../src/maps/index.js';
import { missions, missionMap, missionRules } from '../src/missions.js';
import { defaults, validateRules } from '../src/rules.js';
import { createMission, distance, stepMission, interact } from '../src/simulation.js';
import { damageMate } from '../src/combat.js';
import { fireWeapon } from '../src/weapons.js';
import { equip, toggleHolster } from '../src/kit.js';
import { guardDisabled } from '../src/npc-body.js';
import { goalText } from '../src/objectives.js';
import { recordKey } from '../src/records.js';
import { createTimeline, observeMission, summarize } from '../src/debrief.js';
import { placePoint, planningState, routeLegs, routeStart } from '../src/route.js';
import { giveRoute, mateLine, orderMate } from '../src/teammate.js';

const open = { ...courtyard, bounds: { minX: -12, maxX: 12, minZ: -8, maxZ: 8 }, walls: [], doors: [], windows: [], props: [], patrols: [[[6, 0], [6, 0.1]], [[-6, 4], [-6, 5]]], entries: { courtyard: { position: [0, 0] } }, spawn: [0, 0], extraction: { position: [-9, -6], radius: 1.5 } };
const rules = { ...defaults, guardVariation: false, guardCount: 0, armoredGuards: 0, teammate: 'quiet', invulnerable: true };
const point = (x, z, note = 'move', elevation = 0) => ({ position: [x, z], elevation, note });
function ready(map = open, options = rules, points = []) { const state = createMission(map, options); state.status = 'active'; giveRoute(state, points); return state; }
function run(state, map, seconds, options = rules, until = () => false) {
  for (let t = 0; t < seconds; t += 0.05) { if (until()) return t; stepMission(state, map, options, 0.05, { x: 0, z: 0 }); state.events.length = 0; }
  return until() ? seconds : Infinity;
}
const aware = guard => { guard.target = { kind: 'player', position: [0, 0], elevation: 0, armed: true, time: 0 }; guard.mode = 'pursue'; };

test('there is a teammate only when asked for, beside the way in on every map', () => {
  assert.equal(defaults.teammate, 'none'); assert.equal(createMission(open, defaults).mate, null);
  assert.throws(() => validateRules({ teammate: 'three' }));
  for (const map of [...Object.keys(maps).map(id => resolveMap(id)), ...Object.keys(missions).map(missionMap)]) for (const entryPoint of Object.keys(map.entries ?? {})) {
    const state = createMission(map, { ...defaults, teammate: 'quiet', entryPoint, guardCount: 0 }), away = distance(state.mate.position, state.player);
    assert.ok(away > 0.6 && away < 2, `${map.id} ${entryPoint}: ${away.toFixed(2)} m from you`);
    assert.ok(Math.abs(state.mate.elevation - state.playerY) < 0.3);
  }
});

test('they wait for your go, walk the points, and wait again at a marked one', () => {
  const state = ready(open, rules, [point(4, 0), point(4, 4, 'wait'), point(-4, 4)]), start = [...state.mate.position];
  run(state, open, 1); assert.deepEqual(state.mate.position, start, 'nothing before the word');
  assert.match(orderMate(state), /point 2/);
  assert.ok(run(state, open, 20, rules, () => state.mate.order === 'hold') < 20);
  assert.ok(distance(state.mate.position, [4, 4]) < 0.35); assert.equal(state.mate.next, 2);
  const there = [...state.mate.position]; run(state, open, 2); assert.ok(distance(state.mate.position, there) < 0.05, 'waits there');
  orderMate(state); assert.ok(run(state, open, 20, rules, () => state.mate.order === 'hold') < 20);
  assert.ok(distance(state.mate.position, [-4, 4]) < 0.35); assert.equal(state.mate.next, 3);
});

test('go also stops them on the way, and starts them again', () => {
  const state = ready(open, rules, [point(8, 0)]); orderMate(state); run(state, open, 1); orderMate(state);
  const held = [...state.mate.position]; run(state, open, 1); assert.ok(distance(state.mate.position, held) < 0.01); assert.equal(state.mate.next, 0);
  orderMate(state); assert.ok(run(state, open, 20, rules, () => state.mate.next === 1) < 20);
});

test('without a route they come with you; follow leaves a route and go returns to it', () => {
  const state = ready(); orderMate(state); assert.equal(state.mate.order, 'follow');
  state.player = [8, 5]; run(state, open, 15); assert.ok(distance(state.mate.position, state.player) < 2.2);
  orderMate(state); state.player = [-8, 5]; run(state, open, 3); assert.ok(distance(state.mate.position, [8, 5]) < 2.6, 'told to stay');
  const routed = ready(open, rules, [point(6, 0)]); orderMate(routed, 'follow'); assert.equal(routed.mate.order, 'follow'); routed.player = [-6, 0]; run(routed, open, 12);
  assert.ok(distance(routed.mate.position, routed.player) < 2.2);
  orderMate(routed); orderMate(routed); assert.equal(routed.mate.order, 'route'); assert.ok(run(routed, open, 20, rules, () => routed.mate.next === 1) < 20);
});

test('they walk routes through real doors and stairs, opening what is shut and picking what is locked', () => {
  for (const [id, spots] of [['martelli', [[[6, -5], 1], [[5.7, 3.3], 0]]], ['lodge', [[[5, 5], 0], [[-6, 5], 1]]]]) {
    const map = resolveMap(id), options = { ...rules, entryPoint: 'courtyard' }, points = spots.map(([at, level]) => placePoint(map, at, level, 3)), state = ready(map, options, points);
    const legs = routeLegs(planningState(map), map, routeStart(map, 'courtyard', 'mate'), points); assert.ok(legs.every(leg => !leg.blocked));
    assert.deepEqual(legs[0].path[0].position, state.mate.position, 'the drawn line starts where they stand');
    orderMate(state); assert.ok(run(state, map, 90, options, () => state.mate.next === 2) < 90, `${id}: ${state.mate.next} ${state.mate.position} ${state.mate.elevation}`);
    assert.ok(Math.abs(state.mate.elevation - points[1].elevation) < 0.3);
  }
  const shut = { ...open, walls: [[-6.65, 10.7], [6.65, 10.7]].map(([z, d]) => ({ center: [3, z], size: [0.2, d], material: 'masonry' })), doors: [{ position: [3, 0], size: [0.2, 2.6], locked: true }] };
  const state = ready(shut, rules, [point(6, 0)]); orderMate(state);
  const opened = run(state, shut, 20, rules, () => state.doors[0]); assert.ok(opened > 3 && opened < 12, `picking takes time: ${opened}`);
  assert.ok(run(state, shut, 10, rules, () => state.mate.next === 1) < 10);
});

test('breach and flashbang happen on your go, before they move', () => {
  const wall = { ...open, walls: [{ center: [3, 0], size: [0.2, 15.9], material: 'drywall' }], patrols: [[[5.5, 0], [5.5, 0.1]]] };
  const state = ready(wall, rules, [point(2, 0, 'breach'), point(6, 2)]); orderMate(state);
  assert.ok(run(state, wall, 10, rules, () => state.mate.order === 'hold') < 10); assert.ok(state.wallPieces.every(piece => piece.hp > 0));
  orderMate(state); assert.ok(run(state, wall, 20, rules, () => state.mate.next === 2) < 20, 'through the hole'); assert.ok(state.wallPieces.some(piece => piece.hp <= 0));
  assert.equal(state.mate.health, 100);
  const options = { ...rules, guardCount: 1 }, bang = ready(open, options, [point(2, 0, 'flash'), point(5, 1)]); bang.guards[0].heading = 0; bang.mate.warned[0] = Infinity;
  orderMate(bang); assert.ok(run(bang, open, 10, options, () => bang.mate.order === 'hold') < 10); assert.equal(bang.mate.at, 0); assert.equal(bang.projectiles.length, 0);
  orderMate(bang); run(bang, open, 0.3, options); assert.equal(bang.projectiles[0].type, 'flashbang');
  const there = [...bang.mate.position]; run(bang, open, 1.4, options); assert.ok(distance(there, bang.mate.position) < 0.3, 'waits for it'); assert.ok(bang.guards[0].stunnedUntil > bang.elapsed);
  assert.equal(bang.mate.flashbangs, 1);
});

test('one who holds fire warns you of a calm guard and shoots only once you are found', () => {
  const options = { ...rules, guardCount: 1, awareness: 0 }, state = ready(open, options, [point(5, 3)]); state.guards[0].heading = 0; state.mate.heading = 0;
  orderMate(state); assert.ok(run(state, open, 6, options, () => state.mate.order === 'hold') < 6, 'stops'); assert.match(state.mate.said.text, /guard/i);
  run(state, open, 3, options); assert.equal(state.guards[0].health, 100);
  aware(state.guards[0]); assert.ok(run(state, open, 12, { ...options, patrolSpeed: 0 }, () => { if (state.guards[0].health > 0) aware(state.guards[0]); return guardDisabled(state.guards[0]); }) < 12);
  assert.equal(state.mate.kills, 1);
});

test('one who shoots on sight needs a moment, and does not shoot through you or walls', () => {
  const options = { ...rules, teammate: 'armed', guardCount: 1, awareness: 0, patrolSpeed: 0 };
  const state = ready(open, options); state.mate.position = [1, 0]; state.mate.heading = 0; state.player = [-3, 0];
  run(state, open, 0.3, options); assert.equal(state.guards[0].health, 100); assert.ok(run(state, open, 12, options, () => guardDisabled(state.guards[0])) < 12);
  const passage = { ...open, walls: [-0.6, 0.6].map(z => ({ center: [2, z], size: [5, 0.2], material: 'masonry' })) }, behind = ready(passage, options); behind.mate.position = [1, 0]; behind.mate.heading = 0; behind.player = [3, 0]; run(behind, passage, 4, options); assert.equal(behind.guards[0].health, 100, 'you are in the way'); assert.equal(behind.health, 100);
  const wall = { ...open, walls: [{ center: [3, 0], size: [0.2, 15.9], material: 'drywall' }] }, blocked = ready(wall, options); blocked.mate.position = [1, 0]; blocked.mate.heading = 0; run(blocked, wall, 4, options); assert.equal(blocked.guards[0].health, 100);
});

test('guards find, chase and shoot the teammate as they would you, and tell the others', () => {
  const options = { ...rules, guardCount: 2, awareness: 3, patrolSpeed: 1.25 }, state = ready(open, options);
  state.player = [-11, -7]; state.mate.position = [2, 0]; state.guards[0].heading = Math.PI; state.mate.weapon.state = 'jammed';
  assert.ok(run(state, open, 6, options, () => state.mate.health < 100) < 6, 'shot at'); assert.equal(state.health, 100); assert.equal(state.guards[0].foe, 'mate');
  assert.ok(distance(state.guards[1].target.position, state.mate.position) < 2, 'the other one is sent to them'); assert.ok(state.seen, 'counts as being identified');
  run(state, open, 20, options); assert.equal(state.mate.health, 0); assert.equal(state.status, 'active', 'you can go on alone');
  assert.match(mateLine(state).text, /down/i);
});

test('a guard who holds you lets go to face an armed teammate', () => {
  const options = { ...rules, invulnerable: false, guardCount: 1, awareness: 3 }, state = ready(open, options); toggleHolster(state); state.player = [4.7, 0]; state.guards[0].heading = Math.PI; state.mate.position = [-9, 7]; state.mate.heading = 2;
  assert.ok(run(state, open, 3, options, () => state.detainingGuardId === 0) < 3); state.mate.position = [2, 1]; state.mate.heading = 0;
  run(state, open, 0.4, options); assert.equal(state.detainingGuardId, null); state.mate.position = [6, 4];
  assert.ok(run(state, open, 15, options, () => guardDisabled(state.guards[0])) < 15); assert.equal(state.status, 'active');
});

test('your own shots can hit them, and their death is recorded', () => {
  const state = ready(); state.mate.position = [3, 0]; equip(state, 'pistol'); const timeline = createTimeline(); observeMission(timeline, state, rules);
  const shot = fireWeapon(state, open, rules, [0, 1.2, 0], [1, 0, 0]); assert.equal(shot.kind, 'mate'); assert.ok(state.mate.health < 100); assert.equal(state.kills, 0);
  damageMate(state, 500); observeMission(timeline, state, rules); assert.ok(timeline.events.some(event => /teammate/i.test(event.text))); assert.equal(state.status, 'active');
  assert.equal(summarize(state, timeline).mate, 'lost');
});

test('you leave together: at the exit they come to you, unless they cannot', () => {
  const state = ready(); state.collected = true; state.player = [-9, -6]; state.leftExit = true;
  stepMission(state, open, rules, 0.05, { x: 0, z: 0 }); assert.equal(state.status, 'active'); assert.match(goalText(state, open), /teammate/i);
  assert.ok(run(state, open, 20, rules, () => state.status === 'complete') < 20); assert.equal(summarize(state, createTimeline()).mate, 'out');
  const box = { ...open, walls: [[0, -2, 4.2, 0.2], [0, 2, 4.2, 0.2], [-2, 0, 0.2, 4.2], [2, 0, 0.2, 4.2]].map(([x, z, w, d]) => ({ center: [x, z], size: [w, d], material: 'masonry' })) };
  const shut = ready(box); shut.collected = true; shut.player = [-9, -6]; assert.ok(run(shut, box, 20, rules, () => shut.status === 'complete') < 20, 'never stuck'); assert.equal(summarize(shut, createTimeline()).mate, 'left');
  const alone = ready(); damageMate(alone, 500); alone.collected = true; alone.leftExit = true; alone.player = [-9, -6]; stepMission(alone, open, rules, 0.05, { x: 0, z: 0 }); assert.equal(alone.status, 'complete');
});

test('results with a teammate are kept apart, and every mission can be played with one', () => {
  assert.notEqual(recordKey({ map: 'a', objective: 'b', guards: 3, team: true }), recordKey({ map: 'a', objective: 'b', guards: 3 }));
  for (const id of Object.keys(missions)) assert.ok(createMission(missionMap(id), { ...missionRules({ ...defaults, teammate: 'armed' }, id), missionSeed: 5 }).mate);
});

test('with you in the line of fire they step aside to shoot', () => {
  const options = { ...rules, teammate: 'armed', guardCount: 1, awareness: 0, patrolSpeed: 0 }, state = ready(open, options);
  state.player = [2, 0]; state.mate.position = [0, 0]; state.mate.heading = 0; orderMate(state, 'follow');
  assert.ok(run(state, open, 10, options, () => guardDisabled(state.guards[0])) < 10); assert.equal(state.health, 100); assert.equal(state.mate.kills, 1, 'counts whoever they put out of the fight');
});

test('a quiet one slips out of a calm guard\'s sight, and comes back to where you left them', () => {
  const wall = { ...open, walls: [{ center: [1, 3], size: [0.2, 6], material: 'masonry' }], patrols: [[[6, -1], [6, -0.9]]] }, options = { ...rules, guardCount: 1, patrolSpeed: 0 };
  const state = ready(wall, options); state.player = [-9, 7]; state.mate.position = [0, 0]; state.mate.post = [0, 0]; state.guards[0].heading = Math.PI; state.guards[0].path = [[6, -1], [6, -1]];
  assert.ok(run(state, wall, 8, options, () => state.mate.position[1] > 0.5) < 8, `hides behind the wall: ${state.mate.position}`);
  run(state, wall, 6, options); assert.ok(!state.seen, 'not found'); assert.equal(state.mate.order, 'hold');
  state.guards[0].position = [6, 7]; state.guards[0].path = [[6, 7], [6, 7]]; state.guards[0].heading = 0; assert.ok(run(state, wall, 10, options, () => distance(state.mate.position, [0, 0]) < 0.35) < 10, 'back again');
});

test('following you, they drop everything to free you from an arrest', () => {
  const hall = { ...open, walls: [{ center: [0, 2], size: [8, 0.2], material: 'masonry' }] }, options = { ...rules, teammate: 'armed', guardCount: 2, patrolSpeed: 0 };
  const state = ready(hall, options), [holder, other] = state.guards;
  // You are held behind a wall; another guard keeps the teammate busy on their side of it.
  equip(state, 'unarmed'); state.player = [0, 3.5]; state.mate.position = [2, 0.5]; state.mate.heading = Math.PI; orderMate(state, 'follow');
  holder.position = [1.2, 3.5]; holder.heading = Math.PI; other.position = [-7, 0.5]; other.health = 1e6;
  const hold = () => { Object.assign(other, { position: [-7, 0.5], health: 1e6, incapacitated: false, surrendered: false }); if (!guardDisabled(holder)) Object.assign(holder, { position: [1.2, 3.5], heading: Math.PI, mode: 'detain', target: { kind: 'player', position: [0, 3.5], elevation: 0, armed: false, time: state.elapsed } }); state.player = [0, 3.5]; state.health = 100; state.mate.health = 100; };
  assert.ok(run(state, hall, 8, options, () => { hold(); return guardDisabled(holder); }) < 8, `held by ${state.detainingGuardId}, still at ${state.mate.position}`);
});

test('a door is not shut on them', () => {
  const map = { ...open, doors: [{ position: [1, 0], size: [0.16, 0.96], elevation: 0, height: 2.03, locked: false }] }, state = ready(map);
  state.doors[0] = true; state.mate.position = [1, 0.1]; state.player = [0, 0];
  assert.match(interact(state, map), /teammate/); assert.equal(state.doors[0], true);
  state.mate.position = [3, 0]; interact(state, map); assert.equal(state.doors[0], false);
});
