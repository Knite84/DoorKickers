import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missions, missionMap, missionRules, nextMission } from '../src/missions.js';
import { resolveMap } from '../src/maps/index.js';
import { defaults, schema, validateRules } from '../src/rules.js';
import { createMission, distance, interact, stepMission } from '../src/simulation.js';
import { assignGuards, mapPosts } from '../src/guard-posts.js';
import { captivePlaces, goalText } from '../src/objectives.js';
import { interactionPrompt } from '../src/hud-model.js';
import { interactionTarget } from '../src/objectives.js';
import { findGuardPath } from '../src/navigation.js';

const ids = Object.keys(missions);
const start = (id, changes = {}, seed = 1) => {
  const map = missionMap(id), rules = { ...missionRules({ ...defaults, ...changes }, id), missionSeed: seed, captiveSeed: seed }, state = createMission(map, rules);
  state.status = 'active';
  return { map, rules, state };
};

test('three missions on Martelli, each asking for something different', () => {
  assert.equal(ids.length, 3);
  assert.deepEqual(ids.map(id => missions[id].map), ['martelli', 'martelli', 'martelli']);
  for (const key of ['objective', 'timeOfDay', 'guardCount']) assert.equal(new Set(ids.map(id => missions[id].rules[key])).size, 3, key);
  assert.equal(nextMission(ids[0]), ids[1]); assert.equal(nextMission(ids[2]), null); assert.equal(nextMission(null), null);
});

test('a mission sets its own setup rules and leaves the rest of your choices alone', () => {
  for (const id of ids) {
    for (const key of Object.keys(missions[id].rules)) assert.equal(schema[key]?.setup, true, `${id} ${key} is a setup rule`);
    const mine = { ...defaults, guardCount: 0, guardVariation: false, objective: 'archive', entryPoint: 'west gallery', challengeNoKills: true, sightRange: 9 }, result = missionRules(mine, id);
    assert.doesNotThrow(() => validateRules(result));
    assert.equal(result.guardCount, missions[id].rules.guardCount); assert.equal(result.guardVariation, true);
    assert.deepEqual([result.entryPoint, result.challengeNoKills, result.sightRange], ['west gallery', true, 9]);
    assert.equal(mine.guardCount, 0, 'your own settings are not written over');
  }
  assert.deepEqual(missionRules(defaults, null), defaults, 'a custom mission is all yours');
});

test('a mission is the same house with its own details, and the plain map stays as it was', () => {
  const plain = resolveMap('martelli'), before = JSON.stringify([plain.objective, plain.extraction, plain.captives, plain.rounds, plain.entries]);
  for (const id of ids) {
    const map = missionMap(id);
    assert.equal(missionMap(id), map, 'the same object each time, so the house is not rebuilt for a retry');
    assert.equal(map.walls, plain.walls); assert.equal(map.id, plain.id); assert.equal(map.mission.id, id);
  }
  assert.equal(JSON.stringify([plain.objective, plain.extraction, plain.captives, plain.rounds, plain.entries]), before);
});

test('everything a mission asks for can be reached from both ways in, and you can get out', () => {
  for (const id of ids) for (const entryPoint of ['courtyard', 'west gallery']) {
    const { map, state } = start(id, { entryPoint });
    state.lockedDoors.fill(false); state.doors.fill(true);
    const goals = [map.extraction, ...(state.goals.includes('archive') ? [map.objective] : []), ...(state.captive ? captivePlaces(map, entryPoint) : [])];
    for (const goal of goals) {
      if (distance(goal.position, state.player) < 0.5) continue;
      const path = findGuardPath(state, map, state.player, state.playerY, goal.position, goal.elevation ?? 0), end = path?.at(-1);
      assert.ok(end && distance(end.position, goal.position) < 0.5 && Math.abs((end.elevation ?? 0) - (goal.elevation ?? 0)) < 0.3, `${id} from ${entryPoint} to ${goal.label ?? 'the exit'}`);
    }
  }
});

test('nobody spots you before you have moved', () => {
  for (const id of ids) for (const entryPoint of ['courtyard', 'west gallery']) for (let seed = 1; seed <= 12; seed++) {
    const { map, rules, state } = start(id, { entryPoint }, seed * 97);
    for (let t = 0; t < 6; t += 1 / 20) stepMission(state, map, rules, 1 / 20, { x: 0, z: 0 });
    assert.equal(state.seen, false, `${id} from ${entryPoint}, seed ${seed * 97}`);
  }
});

test('the guards a briefing describes are always there, and at least one is a surprise', () => {
  for (const id of ids) {
    const map = missionMap(id), names = new Set(mapPosts(map).map(post => post.name)), count = missions[id].rules.guardCount;
    assert.ok(map.rounds.length < count && map.rounds.length >= 1, id);
    for (const round of map.rounds) for (const stop of round) assert.ok(names.has(stop), `${id}: no post called ${stop}`);
    const starts = new Set();
    for (let seed = 1; seed <= 20; seed++) {
      const guards = assignGuards(map, count, seed);
      map.rounds.forEach((round, i) => assert.deepEqual([...guards[i].pathNames].sort(), [...round].sort(), `${id} guard ${i}`));
      starts.add(guards.map(guard => guard.pathNames[0]).join());
    }
    assert.ok(starts.size > 5, `${id} does not play out the same way every time`);
  }
});

test('what the briefing says about the guards is true', () => {
  const floors = id => { const map = missionMap(id), high = Object.fromEntries(mapPosts(map).map(post => [post.name, post.elevation > 2])); return map.rounds.map(round => round.map(stop => high[stop])); };
  const [first, second, third] = ids;
  assert.ok(floors(first).every(round => round.every(Boolean)), 'the ledger: the regular guards stay on Main');
  assert.ok(floors(second)[0].every(high => !high), 'the guest: one guard never leaves Foundation');
  assert.ok(['rear deck', 'great room'].every(stop => missionMap(second).rounds[1].includes(stop)), 'the guest: another walks from the great room to the deck');
  assert.ok(floors(third).filter(round => round.every(high => !high)).length >= 2, 'the sweep: two hold Foundation');
  assert.equal(createMission(missionMap(third), { ...missionRules(defaults, third), missionSeed: 5 }).guards.filter(guard => guard.armor === 'plate').length, 2);
});

test('the thing to take has its own name everywhere it is mentioned', () => {
  const id = ids.find(key => missions[key].rules.objective === 'archive'), { map, state } = start(id);
  assert.match(goalText(state, map), /ledger/i);
  state.guards = []; state.player = [...map.objective.position]; state.playerY = map.objective.elevation;
  assert.deepEqual(interactionPrompt(interactionTarget(state, map)), [{ key: 'E', label: 'Take the ledger' }]);
  assert.match(interact(state, map), /^Ledger secured/); assert.match(goalText(state, map), /^Ledger secured/);
  const plain = resolveMap('courtyard'), other = createMission(plain, defaults); other.status = 'active'; other.player = [...plain.objective.position];
  assert.deepEqual(interactionPrompt(interactionTarget(other, plain)), [{ key: 'E', label: 'Take the archive' }]);
  assert.match(interact(other, plain), /^Archive secured/);
});
