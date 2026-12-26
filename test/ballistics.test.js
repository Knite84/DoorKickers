import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calibers } from '../src/calibers.js';
import { armorLevels, energy, hitsToDrop, tuning } from '../src/ballistics.js';
import { ammoFor, ammoTypes, weaponKey, weaponSpec, defaultLoadout } from '../src/kit.js';
import { defaults, difficulties, validateRules } from '../src/rules.js';
import { createMission } from '../src/simulation.js';
import { resolveMap } from '../src/maps/index.js';
import { guardLook } from '../src/npc-shape.js';
import { fireWeapon } from '../src/weapons.js';
import { damageGuard } from '../src/combat.js';
import { guns, shotsToStop } from '../scripts/score/range.mjs';

const spec = gun => weaponSpec(gun.model ? `${gun.id}:${gun.model}` : gun.id);
const hits = (key, ammo = 'standard', armor = 'none', options) => hitsToDrop(weaponSpec(key), ammoTypes[ammo], armor, options);

test('every gun with a cartridge has figures for it, each with a source and a barrel length', () => {
  for (const gun of guns.filter(gun => spec(gun).caliber)) {
    const { name, caliber, barrel } = spec(gun);
    assert.ok(calibers[caliber], `${name}: ${caliber}`); assert.ok(barrel > 2 && barrel < 40, `${name} barrel ${barrel}`);
  }
  for (const [name, row] of Object.entries(calibers)) {
    for (const key of ['grains', 'fps', 'barrel', 'bore', 'perInch', 'pierce']) assert.ok(row[key] > 0, `${name} ${key}`);
    assert.match(row.source, /^https:\/\//, name); assert.ok(row.fps < 4000 && row.grains < 800, name);
  }
  assert.ok(Math.abs(energy(147, 2800) - 3469) < 15, 'M80 is about 3,470 J');
});

test('the loadout figures agree with the real game for every gun, ammunition and armor', () => {
  for (const gun of guns) for (const ammo of Object.keys(ammoFor(gun.id))) for (const armor of Object.keys(armorLevels)) {
    if (gun.id === 'shotgun' && ammo !== 'slug') continue;   // pellets spread, so real hits vary
    assert.equal(shotsToStop(gun, { ammo, armor }), hitsToDrop(spec(gun), ammoTypes[ammo], armor), `${gun.name} ${ammo} ${armor}`);
  }
});

test('the loadout figures follow subsonic fire and the damage and wound rules too', () => {
  for (const gun of guns.filter(gun => gun.id !== 'shotgun')) for (const ammo of ['standard', 'hollow', 'solid']) for (const armor of Object.keys(armorLevels)) {
    for (const [subsonic, rules] of [[true, {}], [false, { weaponDamage: 20 }], [false, { weaponDamage: 90 }], [false, { gradedWounds: false }]]) {
      assert.equal(shotsToStop(gun, { ammo, armor, subsonic, rules }), hitsToDrop(spec(gun), ammoTypes[ammo], armor, { subsonic, rules }), `${gun.name} ${ammo} ${armor} ${subsonic} ${JSON.stringify(rules)}`);
    }
  }
});

test('a round that armor stops does not go on to hit whoever is behind', () => {
  const map = { ...resolveMap('courtyard'), walls: [], doors: [], props: [], patrols: [[[2, 0], [2.1, 0]], [[4, 0], [4.1, 0]]] };
  const behind = armorType => {
    const rules = { ...defaults, guardCount: 2, armoredGuards: 1, armorType, guardVariation: false }, kit = defaultLoadout(); kit.primary = 'dmr'; kit.alternate = 'pistol';
    const state = createMission(map, rules, kit); state.status = 'active';
    fireWeapon(state, map, rules, [0, 1.3, 0], [1, 0, 0]);
    return state.guards[1].health;
  };
  assert.equal(behind('plate'), 100); assert.ok(behind('vest') < 100, 'a vest does not stop it');
});

test('solid core still beats a vest from a pistol that is slow already, subsonic or not', () => {
  for (const key of ['pistol:mk23', 'smg:apc45', 'pistol:glock19']) assert.ok(hits(key, 'solid', 'vest', { subsonic: true }) <= 4, key);
});

test('a pistol needs a follow-up shot and a full-power rifle does not', () => {
  assert.ok(hits('pistol:glock19') >= 2);
  for (const key of ['dmr:sr25', 'sniper:mrad338', 'sniper:m107a1']) assert.equal(hits(key), 1, key);
});

test('armor stops some rounds and not others', () => {
  assert.ok(hits('smg:mp5', 'standard', 'vest') > hits('smg:mp5') * 2, 'a vest stops 9mm');
  assert.ok(hits('rifle:m4urgi', 'standard', 'vest') <= hits('rifle:m4urgi') + 1, 'and not a rifle');
  assert.ok(hits('rifle:m4urgi', 'standard', 'plate') >= 5, 'plates stop a rifle');
  assert.equal(hits('sniper:mrad338', 'standard', 'plate'), 1, 'and not a .338');
});

test('each kind of ammunition is the best choice somewhere, and none is best everywhere', () => {
  const best = {};
  for (const gun of guns.filter(gun => gun.id !== 'shotgun')) for (const armor of Object.keys(armorLevels)) {
    const row = ['standard', 'hollow', 'solid'].map(ammo => [ammo, hitsToDrop(spec(gun), ammoTypes[ammo], armor)]), least = Math.min(...row.map(([, n]) => n));
    const winners = row.filter(([, n]) => n === least);
    if (winners.length === 1) (best[winners[0][0]] ??= []).push(`${gun.name} ${armor}`);
  }
  assert.ok(best.hollow?.length && best.solid?.length, JSON.stringify(best));
  // Standard has to be worth choosing over each of the others, for many guns and not one.
  const beats = (a, b) => guns.filter(gun => gun.id !== 'shotgun' && Object.keys(armorLevels).some(armor => hitsToDrop(spec(gun), ammoTypes[a], armor) < hitsToDrop(spec(gun), ammoTypes[b], armor))).length;
  assert.ok(beats('standard', 'hollow') >= 10, `standard beats hollow-point for ${beats('standard', 'hollow')} guns`);
  assert.ok(guns.some(gun => gun.id !== 'shotgun' && Object.keys(armorLevels).some(armor => hitsToDrop(spec(gun), ammoTypes.standard, armor) < hitsToDrop(spec(gun), ammoTypes.solid, armor))), 'standard beats solid somewhere');
  assert.ok(hits('pistol:glock19', 'hollow', 'vest') >= hits('pistol:glock19', 'standard', 'vest'));
  assert.ok(ammoTypes.slug.pierce > 0);
});

test('subsonic fire costs big rifles a lot and suits the cartridges made for it', () => {
  const kept = key => weaponSpec(key).subsonic.damage;
  assert.ok(kept('pistol:mk23') > 0.95, '.45 is subsonic already');
  assert.ok(kept('rifle:honeybadger') > kept('rifle:m4urgi') + 0.2);
  assert.ok(hits('dmr:sr25', 'standard', 'none', { subsonic: true }) > hits('dmr:sr25'));
});

test('the guns behave differently enough to be a choice', () => {
  const results = new Set(guns.map(gun => ['standard', 'hollow', 'solid'].filter(ammo => ammoFor(gun.id)[ammo]).map(ammo => Object.keys(armorLevels).map(armor => hitsToDrop(spec(gun), ammoTypes[ammo], armor)).join('/')).join(' ')));
  assert.ok(results.size >= 12, `${results.size} different results`);
});

test('a guard who takes a chest hit and stays up is staggered; with the rule off one hit still drops them', () => {
  for (const gradedWounds of [true, false]) {
    const map = { ...resolveMap('courtyard'), walls: [], doors: [], props: [], patrols: [[[2, 0], [3, 0]]] };
    const rules = { ...defaults, guardCount: 1, armoredGuards: 0, gradedWounds }, kit = defaultLoadout(); kit.primary = 'pistol'; kit.alternate = 'rifle';
    const state = createMission(map, { ...rules, guardVariation: false }, kit), guard = state.guards[0]; state.status = 'active';
    guard.traits = { perception: .5, discipline: .5, communication: .5, handling: .5, nerve: 1 }; state.elapsed = 5;
    const shot = fireWeapon(state, map, rules, [0, 1.3, 0], [1, 0, 0]);
    assert.equal(shot.impacts[0].zone, 'chest', weaponKey(state.inventory, 'pistol'));
    assert.equal(!!guard.incapacitated, !gradedWounds);
    if (gradedWounds) assert.ok(guard.nextShot >= state.elapsed + 0.6 && guard.flinchUntil > state.elapsed);
  }
});

test('blasts, blades and falls are unchanged: a surviving torso hit from them still drops a guard', () => {
  const map = resolveMap('courtyard'), state = createMission(map, { ...defaults, guardCount: 1 });
  damageGuard(state, state.guards[0], 10, { zone: 'chest' });
  assert.equal(state.guards[0].incapacitated, true);
});

test('armored guards wear what the rule says, and you can tell by looking', () => {
  const map = resolveMap('martelli'), worn = armorType => createMission(map, { ...defaults, guardCount: 4, armoredGuards: 3, armorType, missionSeed: 7 }).guards.map(guard => guard.armor);
  assert.deepEqual(worn('mixed'), ['plate', 'vest', 'plate', 'none'], 'alternating, and the seed picks which comes first');
  assert.deepEqual(worn('plate'), ['plate', 'plate', 'plate', 'none']);
  for (let seed = 1; seed < 30; seed++) for (let id = 0; id < 4; id++) {
    const vest = guardLook('martelli', { id, armored: true, armor: 'vest' }, seed), plate = guardLook('martelli', { id, armored: true, armor: 'plate' }, seed);
    assert.deepEqual([vest.vest, vest.headwear, plate.vest, plate.headwear], ['soft', 'none', 'plate', 'helmet']);
  }
});

test('the rules reach older saved settings, and every difficulty is valid', () => {
  const old = validateRules({ guardCount: 5 });
  assert.deepEqual([old.gradedWounds, old.armorType], [true, 'mixed']);
  for (const guards of Object.values(difficulties)) assert.doesNotThrow(() => validateRules({ ...defaults, ...guards }));
  assert.ok(tuning.downAt > 0);
});
