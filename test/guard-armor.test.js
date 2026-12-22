import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courtyard } from '../src/maps/courtyard.js';
import { defaults, restoreSavedRules, validateRules } from '../src/rules.js';
import { createMission } from '../src/simulation.js';
import { fireWeapon } from '../src/weapons.js';
import { armorLevels, tuning } from '../src/ballistics.js';

const map = { ...courtyard, walls: [], doors: [], props: [], patrols: [[[2,0],[3,0]], [[5,0],[6,0]], [[8,0],[9,0]]] };
test('armor count validates, defaults to one guard, and is capped by deployed guards', () => {
  assert.equal(validateRules({}).armoredGuards, 1);
  assert.throws(() => validateRules({ armoredGuards: 9 }));
  for (const [count, expected] of [[0, 0], [2, 2], [8, 3]]) {
    const state = createMission(map, { ...defaults, guardCount: 3, armoredGuards: count });
    assert.equal(state.guards.filter(g => g.armored).length, expected);
  }
});
test('settings saved before armor types get the new default once; a later choice of zero is kept', () => {
  const { armorType, ...older } = { ...defaults, armoredGuards: 0, budget: 500 };
  assert.deepEqual(restoreSavedRules(older), { ...defaults, budget: 500 });
  assert.equal(restoreSavedRules({ ...older, armoredGuards: 3 }).armoredGuards, 3);
  assert.equal(restoreSavedRules({ ...older, armorType }).armoredGuards, 0);
});

test('with mixed armor a lone armored guard wears a vest in some missions and plates in others', () => {
  const worn = seed => createMission(map, { ...defaults, guardCount: 3, missionSeed: seed }).guards.map(guard => guard.armor);
  const seen = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const armored = worn(seed).filter(armor => armor !== 'none');
    assert.equal(armored.length, 1); seen.add(armored[0]); assert.deepEqual(worn(seed), worn(seed));
  }
  assert.deepEqual([...seen].sort(), ['plate', 'vest']);
});

const shootOne = (rules, origin, shots = 1) => {
  const state = createMission(map, { ...defaults, guardCount: 1, armoredGuards: 0, ...rules }); state.status = 'active';
  let shot; for (let i = 0; i < shots; i++) { state.nextShot = 0; shot = fireWeapon(state, map, { ...defaults, ...rules }, origin, [1, 0, 0]); }
  return { guard: state.guards[0], health: state.guards[0].health, zone: shot.impacts[0].zone };
};
const torso = [0, 1.1, 0], head = [0, 1.65, 0], legs = [0, 0.5, 0.15];

test('plates stop most of a rifle round; a handgun vest barely slows it; heads and limbs are never armored', () => {
  const lost = armorType => 100 - shootOne({ armoredGuards: armorType ? 1 : 0, armorType: armorType ?? 'mixed' }, torso).health;
  assert.ok(Math.abs(lost('plate') / lost() - tuning.blunt) < 1e-10);
  assert.ok(Math.abs(lost('vest') / lost() - tuning.through) < 1e-10);
  assert.equal(shootOne({ armoredGuards: 1, armorType: 'plate' }, head).health, 0);
  const bare = shootOne({}, legs), plated = shootOne({ armoredGuards: 1, armorType: 'plate' }, legs);
  assert.match(bare.zone, /Leg/); assert.equal(plated.health, bare.health);
});

test('armor wears out: once it has, the next hit counts in full', () => {
  const rules = { armoredGuards: 1, armorType: 'plate', weaponDamage: 10 };
  const lasts = armorLevels.plate.lasts / 2;   // a rifle round wears armor twice as fast
  const worn = shootOne(rules, torso, lasts).guard, after = shootOne(rules, torso, lasts + 1).guard;
  assert.equal(worn.armorHits, 0); assert.ok(!worn.incapacitated);
  const full = 100 - shootOne({ weaponDamage: 10 }, torso).health;
  assert.ok(Math.abs(worn.health - after.health - full) < 1e-8);
});
