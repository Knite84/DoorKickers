// Scoreboard checks on an empty test range: what each gun does to a guard, what bullets
// go through, and how often guards hit. Uses the game's real simulation; no browser.
import { ammoFor, defaultLoadout, modelSets, weapons, weaponSpec } from '../../src/kit.js';
import { fireWeapon, reload } from '../../src/weapons.js';
import { createMission, stepMission } from '../../src/simulation.js';
import { defaults } from '../../src/rules.js';
import { bodySegments, guardDisabled, guardPose } from '../../src/npc-body.js';
import { playerEye } from '../../src/world.js';
import { fireGuardShot } from '../../src/guard-tactics.js';
import { rollTraits, seededRandom } from '../../src/guard-traits.js';

const far = { position: [50, 50], radius: 1 };
const range = {
  walls: [], doors: [], props: [], windows: [], floors: [], rooms: [], patrols: [[[0, 0], [1, 0]]], spawn: [0, 10],
  bounds: { minX: -90, maxX: 90, minZ: -90, maxZ: 90 }, objective: far, extraction: far,
};

export const guns = Object.keys(weapons).flatMap(id => Object.keys(modelSets[id] ?? { '': 0 }).map(model => {
  const spec = weaponSpec(model ? `${id}:${model}` : id);
  return { id, model: model || undefined, name: [spec.name, spec.caliber].filter(Boolean).join(' ') };
}));

function mission(map, { id, model }, { ammo = 'standard', armor = 'none' } = {}) {
  const kit = defaultLoadout();
  kit.primary = id; kit.alternate = id === 'pistol' ? 'rifle' : 'pistol';
  if (model) kit.weapons[id].model = model;
  if (!ammoFor(id)[ammo]) throw new Error(`${id} cannot load ${ammo}.`);
  kit.weapons[id].ammoType = ammo;
  const state = createMission(map, { ...defaults, guardCount: 1, armoredGuards: armor === 'none' ? 0 : 1, armorType: armor === 'none' ? 'mixed' : armor, guardVariation: false }, kit);
  state.status = 'active';
  const guard = state.guards[0];
  // No temperament: this measures the guns, and a guard with one may surrender first.
  guard.position = [0, 0]; guard.heading = Math.PI / 2; guard.traits = undefined;
  return { state, guard };
}
function middle(guard, zone) {
  const pose = guardPose(guard), [from, to] = bodySegments.find(segment => segment[3] === zone);
  return pose[from].map((value, axis) => (value + pose[to][axis]) / 2);
}

// Shots at one body zone, guard facing the shooter, until the guard is out of the fight.
export function shotsToStop(gun, { zone = 'chest', armor = 'none', ammo, distance = 6, subsonic = false, rules = {} } = {}) {
  const { state, guard } = mission(range, gun, { ammo, armor }), live = { ...defaults, ...rules };
  if (subsonic) state.inventory.weapons[gun.id].velocity = 'subsonic';
  const muzzle = [0, 1.5, distance];
  for (let shots = 1; shots <= 40; shots++) {
    state.elapsed = Math.max(state.elapsed, state.nextShot); state.ammo = 99;
    fireWeapon(state, range, live, muzzle, middle(guard, zone).map((value, axis) => value - muzzle[axis]));
    if (guard.health <= 0 || guardDisabled(guard)) return shots;
  }
  return Infinity;
}

export function lethality() {
  return guns.map(gun => ({
    name: gun.name,
    chest: shotsToStop(gun), vest: shotsToStop(gun, { armor: 'vest' }), plate: shotsToStop(gun, { armor: 'plate' }), leg: shotsToStop(gun, { zone: 'leftLeg' }),
  }));
}

// Obstacles 3 m in front of the guard, and the share of a round's open-air damage that still arrives.
const furniture = (kind, size = [1.2, 0.6]) => ({ props: [{ kind, position: [0, 3], size }] });
const wall = destructible => ({ walls: [{ center: [0, 3], size: [4, 0.2], destructible }] });
export const obstacles = {
  'drywall wall': wall(true), 'masonry wall': wall(false), nightstand: furniture('nightstand'), desk: furniture('desk'),
  bookcase: furniture('bookcase', [0.8, 0.3]), sofa: furniture('sofa'), fridge: furniture('fridge'), 'washing machine': furniture('laundryMachine'),
};
export const testRounds = {
  '9mm': { id: 'pistol', model: 'glock19' }, '5.56': { id: 'rifle', model: 'm4urgi' }, '.338': { id: 'sniper', model: 'mrad338' },
  '.50': { id: 'sniper', model: 'm107a1' }, buckshot: { id: 'shotgun' },
};
function damageThrough(gun, obstacle) {
  const map = { ...range, ...obstacle }, { state, guard } = mission(map, gun);
  guard.health = 1000; // so a powerful round is not capped at the guard's health
  // Level, at shin height, so even a nightstand is in the way.
  fireWeapon(state, map, defaults, [middle(guard, 'leftLeg')[0], 0.5, 6], [0, 0, -1]);
  return 1000 - guard.health;
}
export function penetration() {
  return Object.fromEntries(Object.entries(testRounds).map(([round, gun]) => {
    const open = damageThrough(gun, {});
    if (!(open > 0)) throw new Error(`The ${round} test shot misses the guard in the open, so its results would mean nothing.`);
    return [round, Object.fromEntries(Object.entries(obstacles).map(([name, obstacle]) => [name, Math.round(damageThrough(gun, obstacle) / open * 100)]))];
  }));
}

// How often a healthy guard's shot hits a player in the open, over many temperaments.
export function guardHitRate(distance, gait = 'walk', guards = 150, shots = 12) {
  let hits = 0;
  for (let index = 0; index < guards; index++) {
    const state = createMission(range, { ...defaults, guardCount: 1, guardVariation: false });
    state.status = 'active'; state.player = [0, distance]; state.gait = gait;
    const guard = state.guards[0];
    guard.position = [0, 0]; guard.heading = Math.PI / 2;
    guard.traits = rollTraits(seededRandom(index + 1)); guard.aimSeed = index * 7919 + 13;
    for (let shot = 0; shot < shots; shot++) {
      state.health = 100;
      fireGuardShot(state, range, defaults, guard);
      if (state.health < 100) hits++;
    }
  }
  return Math.round(hits / (guards * shots) * 100);
}

// A stand-up fight in the open: two guards 7 m away, already alert, against a player who
// stands still and shoots each in the chest as fast as the gun allows, after a moment to
// react. Returns the share of fights won and the health left in those.
export function duel(gun, { armor = 'none', ammo = 'standard', rules: changes = {}, fights = 40 } = {}) {
  let won = 0, health = 0;
  for (let seed = 1; seed <= fights; seed++) {
    const map = { ...range, patrols: [[[-1.5, 0], [-1, 0]], [[1.5, 0], [1, 0]]] };
    const kit = defaultLoadout(); kit.primary = gun.id; kit.alternate = gun.id === 'pistol' ? 'rifle' : 'pistol';
    if (gun.model) kit.weapons[gun.id].model = gun.model;
    kit.weapons[gun.id].ammoType = ammo;
    const rules = { ...defaults, guardCount: 2, guardVariation: false, armoredGuards: armor === 'none' ? 0 : 2, armorType: armor === 'none' ? 'mixed' : armor, ...changes };
    const state = createMission(map, rules, kit); state.status = 'active'; state.player = [0, 7];
    state.guards.forEach((guard, index) => {
      guard.traits = rollTraits(seededRandom(seed * 10 + index)); guard.aimSeed = seed * 7919 + index; guard.heading = Math.PI / 2; guard.suspicion = 1;
    });
    while (state.status === 'active' && state.elapsed < 40 && !state.guards.every(guardDisabled)) {
      stepMission(state, map, rules, 1 / 60, { x: 0, z: 0 });
      const target = state.guards.find(guard => !guardDisabled(guard));
      if (!target || state.elapsed < 0.6 || state.reloadUntil) continue;
      if (state.ammo === 0) { reload(state); continue; }
      const eye = playerEye(state);
      fireWeapon(state, map, rules, eye, middle(target, 'chest').map((value, axis) => value - eye[axis]));
    }
    if (state.status === 'active' && state.guards.every(guardDisabled)) { won++; health += state.health; }
  }
  return { won: Math.round(won / fights * 100), health: won ? Math.round(health / won) : 0 };
}
export const duels = { 'Glock 19': { id: 'pistol', model: 'glock19' }, MP5: { id: 'smg', model: 'mp5' }, M4A1: { id: 'rifle', model: 'm4urgi' }, 'SR-25': { id: 'dmr', model: 'sr25' }, shotgun: { id: 'shotgun' } };
