// The figures the loadout screens show about a gun, worked out from the same numbers the
// mission uses (src/kit.js, src/ballistics.js, src/materials.js), so they cannot drift apart.
import { ammoTypes, categoryOf, modelSets, weaponSpec, weapons } from './kit.js';
import { armorLevels, hitsToDrop, projectileFor } from './ballistics.js';
import { fixedCosts, keptDamage, wallCost } from './materials.js';
import { crossing } from './furniture-makeup.js';
import { piece } from './furniture.js';
import { drawTime, handlingFor } from './weapon-handling.js';

// Every gun there is, by its key.
export const allGuns = Object.keys(weapons).flatMap(id => modelSets[id] ? Object.keys(modelSets[id]).map(model => `${id}:${model}`) : [id]);
const plain = { velocity: 'supersonic', ammoType: 'standard' };

// Things in the way, and what crossing each costs a round: straight through the middle.
const through = (kind, variant, y) => {
  const prop = piece(kind, variant, [0, 0]), across = prop.size[0] <= prop.size[1] ? 0 : 1, origin = [0, y, 0], direction = [0, 0, 0];
  origin[across * 2] = -5; direction[across * 2] = 1;
  // Slightly off centre, so the line does not run along the gap between two drawers or doors.
  origin[2 - across * 2] = 0.12;
  return crossing(prop, origin, direction)?.cost ?? 0;
};
const sheet = { material: 'drywall', size: [0.045, 1, 1] };
export const obstacles = [
  { id: 'wall', name: 'Interior wall', cost: 2 * wallCost(sheet, 0.045) },
  { id: 'door', name: 'Door', cost: fixedCosts.door },
  { id: 'nightstand', name: 'Nightstand', cost: through('nightstand', undefined, 0.4) },
  { id: 'person', name: 'A person', cost: fixedCosts.body },
  { id: 'dresser', name: 'Dresser', cost: through('dresser', undefined, 0.6) },
  { id: 'washer', name: 'Washing machine', cost: through('laundryMachine', 'washer', 0.7) },
  { id: 'brick', name: 'Brick wall', cost: fixedCosts.masonry, heavy: true },
];

// What one gun does with the ammunition and speed chosen.
export function gunFigures(key, config = plain, rules = {}) {
  const weapon = weaponSpec(key), ammo = ammoTypes[config.ammoType] ?? ammoTypes.standard, subsonic = config.velocity === 'subsonic';
  const round = projectileFor(weapon, ammo, subsonic), power = (rules.weaponDamage ?? 50) / 50;
  const budget = weapon.penetration * ammo.penetration * (subsonic ? weapon.subsonic?.penetration ?? 0.85 : 1);
  return {
    name: weapon.name, damage: round.damage * round.pellets * power, rate: 60 / weapon.interval,
    climb: handlingFor(key).climb.pitch * 180 / Math.PI, draw: drawTime(key), reload: weapon.reload, magazine: weapon.magazine,
    hits: Object.fromEntries(Object.keys(armorLevels).map(level => [level, hitsToDrop(weapon, ammo, level, { subsonic, rules })])),
    // `kept` is the share of its damage a round still has on the far side; 0 when it is stopped.
    through: obstacles.map(({ id, name, cost, heavy }) => ({ id, name, kept: heavy && !weapon.breaksMasonry || budget <= cost ? 0 : keptDamage(budget, cost) })),
  };
}

// The rows two guns are compared on. `low`: a smaller number is the better one.
export const measures = [
  { key: 'damage', label: 'Damage', show: v => String(Math.round(v)) },
  { key: 'rate', label: 'Shots a minute', show: v => String(Math.round(v)) },
  { key: 'climb', label: 'Steadiness', low: true, show: v => `${v.toFixed(1)}° kick` },
  { key: 'draw', label: 'Speed to draw', low: true, show: v => `${v.toFixed(2)} s` },
  { key: 'reload', label: 'Speed to reload', low: true, show: v => `${v.toFixed(1)} s` },
  { key: 'magazine', label: 'Magazine', show: v => String(v) },
];

// The best of each measure among the kinds of gun being compared: what a full bar means.
const bests = new Map();
function bestAmong(kinds) {
  const name = [...new Set(kinds)].sort().join();
  if (!bests.has(name)) {
    const guns = allGuns.filter(key => kinds.includes(categoryOf(key.split(':')[0]))).map(key => gunFigures(key));
    bests.set(name, Object.fromEntries(measures.map(({ key, low }) => [key, Math[low ? 'min' : 'max'](...guns.map(gun => gun[key]))])));
  }
  return bests.get(name);
}
// Bars from 0 to 1 for a gun against the one carried now, longer always being better, and
// whether it is 'better', 'worse' or the 'same' (to what the screen shows).
export function compareGuns(gun, carried, rules = {}) {
  const kinds = [gun, carried].map(({ key }) => categoryOf(key.split(':')[0])), best = bestAmong(kinds);
  const mine = gunFigures(gun.key, gun.config, rules), theirs = gunFigures(carried.key, carried.config, rules);
  return measures.map(({ key, label, low, show }) => {
    const share = v => Math.max(0, Math.min(1, low ? best[key] / v : v / best[key]));
    const verdict = show(mine[key]) === show(theirs[key]) ? 'same' : (mine[key] < theirs[key]) === !!low ? 'better' : 'worse';
    return { key, label, text: show(mine[key]), was: show(theirs[key]), share: share(mine[key]), before: share(theirs[key]), verdict };
  });
}
