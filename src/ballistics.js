// What a round does to a person: damage from its energy, and whether armor stops it.
// The loads are published figures (src/calibers.js). Everything in `tuning` and
// `armorLevels`, and each cartridge's `pierce`, is game balance, not ballistic or medical fact.
import { calibers } from './calibers.js';

export const tuning = {
  scale: 1.315,       // damage per square root of a joule, for a 9 mm bullet
  bore: 0.25,         // how much a wider bullet adds
  downAt: 40,         // a guard with this much health or less goes down when hit in the torso
  heavy: 50,          // one round doing this much puts anyone down, if it opens up inside the torso
  clings: 8,          // the most health left to someone a heavy round put down
  through: 0.92,      // damage kept by a round that beats the armor
  blunt: 0.15,        // damage felt through armor that stops the round
  subsonicSpeed: 1050, // ft/s, for cartridges without a subsonic load of their own
};
// `stops`: rounds with less `pierce` than this are stopped. `lasts`: stopped handgun rounds
// before the armor gives out; a rifle round wears it twice as fast.
export const armorLevels = {
  none: { name: 'No armor', short: 'Bare', stops: 0, lasts: 0 },
  vest: { name: 'Handgun vest', short: 'Vest', stops: 2, lasts: 8 },
  plate: { name: 'Rifle plates', short: 'Plates', stops: 4, lasts: 12 },
};

export const energy = (grains, fps) => 0.5 * grains * 6.479891e-5 * (fps * 0.3048) ** 2;   // joules
export const momentum = (grains, fps) => grains * 6.479891e-5 * fps * 0.3048;   // kg·m/s
export const damageOf = (joules, bore) => tuning.scale * Math.sqrt(joules) * (bore / 9) ** tuning.bore;
// Muzzle speed from this barrel: published for the test barrel, adjusted per inch.
export const muzzleSpeed = (caliber, barrel) => caliber.fps + ((barrel ?? caliber.barrel) - caliber.barrel) * caliber.perInch;

// The damage and armor figures for a gun chambered in a known cartridge.
const cache = new Map();
export function ballisticsFor(name, barrel) {
  const caliber = calibers[name];
  if (!caliber) return null;
  const key = `${name}:${barrel}`;
  if (cache.has(key)) return cache.get(key);
  const speed = muzzleSpeed(caliber, barrel), slow = caliber.subsonic ?? { grains: caliber.grains, fps: Math.min(speed, tuning.subsonicSpeed) };
  const damage = damageOf(energy(caliber.grains, speed), caliber.bore), quiet = damageOf(energy(slow.grains, slow.fps), caliber.bore) * (slow.opens ?? 1);
  const result = {
    damage: Math.round(damage * 10) / 10, pierce: caliber.pierce, handgun: !!caliber.handgun,
    subsonicDamage: Math.min(1, quiet / damage), subsonicPierce: caliber.subsonic?.pierce ?? caliber.pierce * slow.fps / speed,
    momentum: momentum(caliber.grains, speed), quietMomentum: momentum(slow.grains, slow.fps),
    speed: Math.round(speed), joules: Math.round(energy(caliber.grains, speed)),
  };
  cache.set(key, result);
  return result;
}

// One projectile as it leaves the gun. `weapon` is a weaponSpec, `ammo` an ammoTypes entry.
export function projectileFor(weapon, ammo, subsonic = false) {
  const slow = subsonic ? weapon.subsonic?.damage ?? 0.8 : 1;
  // Shotguns have no cartridge row: a pellet of 00 buckshot, or a one-ounce slug.
  const push = (subsonic ? weapon.quietMomentum : weapon.momentum) ?? (ammo.pellets === 1 ? 13 : 1.4);
  const pierce = subsonic ? weapon.subsonicPierce ?? (weapon.pierce ?? 1) * 0.85 : weapon.pierce ?? 1;
  return {
    push, damage: weapon.damage * ammo.damage * slow, pierce: pierce + (ammo.pierce ?? 0), blunt: ammo.blunt ?? tuning.blunt, clean: !!ammo.clean,   // passes through without opening up
    pellets: ammo.pellets ?? weapon.pellets ?? 1, wear: (ammo.pellets ?? weapon.pellets ?? 1) > 1 ? 0.35 : weapon.handgun ? 1 : 2,
  };
}

export const armorOf = guard => guard.armor ?? (guard.armored ? 'plate' : 'none');
// What a torso hit does through this armor. `left` is what remains of it.
export function throughArmor(level, left, round, damage = round.damage) {
  const armor = armorLevels[level] ?? armorLevels.none;
  if (!armor.stops || left <= 0) return { damage, stopped: false, left: Math.max(0, left) };
  if (round.pierce >= armor.stops) return { damage: damage * tuning.through, stopped: false, left };
  return { damage: damage * round.blunt, stopped: true, left: Math.max(0, left - round.wear) };
}
// Chest hits until a healthy guard goes down, for the loadout screen, under the rules in use.
// Shotguns: every pellet hits.
export function hitsToDrop(weapon, ammo, level = 'none', { subsonic = false, rules = {} } = {}) {
  const power = (rules.weaponDamage ?? 50) / 50, graded = rules.gradedWounds !== false;
  const round = projectileFor(weapon, ammo, subsonic);
  let health = 100, left = armorLevels[level].lasts;
  for (let hits = 1; hits <= 99; hits++) for (let pellet = 0; pellet < round.pellets; pellet++) {
    const result = throughArmor(level, left, round, round.damage * power);
    health -= result.damage; left = result.left;
    if (!result.stopped && !round.clean && round.damage * power >= tuning.heavy) return hits;
    if (graded ? health <= tuning.downAt : !result.stopped || health <= 0) return hits;
  }
  return Infinity;
}
