// One schema drives the controls, defaults, and imported rules validation.
// Mission setup values apply on deployment; everything else applies immediately.
// `chosenOn` names the step of a new mission (src/flow-steps.js) where a rule is chosen. Those
// rules are left out of Settings, so that each one is asked for in a single place. `tab` puts a
// rule in another tab of Settings than Sandbox.
export const schema = {
  entryPoint: { label: 'Entry point', group: 'Mission', options: ['courtyard', 'west gallery', 'west', 'south', 'hill', 'north', 'boathouse'], value: 'courtyard', setup: true, chosenOn: 'plan' },
  objective: { label: 'Goal', group: 'Mission', options: ['archive', 'rescue', 'clear', 'walk'], value: 'archive', setup: true, chosenOn: 'objective' },
  challengeNoKills: { label: 'Challenge: kill nobody', group: 'Mission', value: false, setup: true, chosenOn: 'plan' },
  challengeUnseen: { label: 'Challenge: never be identified', group: 'Mission', value: false, setup: true, chosenOn: 'plan' },
  challengeMinutes: { label: 'Challenge: time limit (0 = none)', group: 'Mission', min: 0, max: 20, step: 1, value: 0, setup: true, unit: 'min', chosenOn: 'plan' },
  guardCount: { label: 'Guard count', group: 'Mission', min: 0, max: 8, step: 1, value: 3, setup: true, chosenOn: 'objective' },
  armoredGuards: { label: 'Armored guards', group: 'Mission', min: 0, max: 8, step: 1, value: 1, setup: true, chosenOn: 'objective' },
  armorType: { label: 'What armored guards wear', group: 'Mission', options: ['mixed', 'vest', 'plate'], value: 'mixed', setup: true, chosenOn: 'objective' },
  guardGuns: { label: 'What guards shoot with', group: 'Mission', options: ['mixed', 'pistols', 'smgs'], value: 'mixed', setup: true, chosenOn: 'objective' },
  missionSeed: { label: 'Mission seed (0 = new each deployment)', group: 'Mission', min: 0, max: 999999, step: 1, value: 0, setup: true },
  teammate: { label: 'Teammate (quiet: holds fire until you shoot or someone is found; armed: shoots on sight)', group: 'Mission', options: ['none', 'quiet', 'armed'], value: 'none', setup: true, chosenOn: 'plan' },
  budget: { label: 'Support budget', group: 'Mission', min: 0, max: 10000, step: 250, value: 1000, setup: true, unit: '$', chosenOn: 'plan' },
  weather: { label: 'Weather', group: 'World', options: ['clear', 'rain', 'fog'], value: 'clear', chosenOn: 'plan' },
  timeOfDay: { label: 'Time of day', group: 'World', options: ['day', 'dusk', 'night'], value: 'day', setup: true, chosenOn: 'objective' },
  playerSpeed: { label: 'Movement speed', group: 'World', min: 1, max: 8, step: 0.5, value: 3.5, unit: 'm/s' },
  runMultiplier: { label: 'Running speed', group: 'World', min: 1, max: 3, step: 0.1, value: 1.7, unit: '×' },
  creepMultiplier: { label: 'Creeping speed', group: 'World', min: 0.1, max: 1, step: 0.1, value: 0.4, unit: '×' },
  weaponDamage: { label: 'Weapon damage', group: 'Gunplay & destruction', min: 10, max: 100, step: 10, value: 50 },
  wallDamage: { label: 'Wall damage', group: 'Gunplay & destruction', min: 1, max: 4, step: 1, value: 1, unit: '×' },
  destructibleWalls: { label: 'Breakable walls & floors', group: 'Gunplay & destruction', value: true },
  destructibleDoors: { label: 'Breakable doors', group: 'Gunplay & destruction', value: true },
  destructibleFurniture: { label: 'Breakable furniture', group: 'Gunplay & destruction', value: true },
  furnitureDurability: { label: 'Furniture durability', group: 'Gunplay & destruction', min: 25, max: 400, step: 25, value: 100, unit: '%', setup: true },
  doorDurability: { label: 'Door durability', group: 'Gunplay & destruction', min: 30, max: 300, step: 30, value: 120, setup: true },
  gunshotAlerts: { label: 'Guards react to gunfire', group: 'Guards', value: true, chosenOn: 'objective' },
  unlimitedAmmo: { label: 'Unlimited magazine', group: 'Gunplay & destruction', value: false, chosenOn: 'kit' },
  muzzleClimb: { label: 'Muzzle climb (shots lift your aim)', group: 'Gunplay & destruction', value: true },
  drawDelay: { label: 'Weapon switch takes time', group: 'Gunplay & destruction', value: true },
  gunVolume: { label: 'Gunfire volume', group: 'Gunplay & destruction', min: 0, max: 1, step: 0.1, value: 0.3, tab: 'audio' },
  guardDamage: { label: 'Incoming damage', group: 'Guards', min: 0, max: 50, step: 5, value: 35, chosenOn: 'objective' },
  blastDamage: { label: 'Blast damage', group: 'Gunplay & destruction', min: 0, max: 2, step: 0.1, value: 1, unit: '×' },
  friendlyFire: { label: 'Self damage from equipment', group: 'Gunplay & destruction', value: true },
  inventoryPause: { label: 'Pause while inventory is open', group: 'Intel & freedom', value: true, tab: 'interface' },
  patrolSpeed: { label: 'Patrol speed', group: 'Guards', min: 0, max: 3, step: 0.25, value: 1.25, unit: 'm/s', chosenOn: 'objective' },
  sightRange: { label: 'Guard sight range', group: 'Guards', min: 2, max: 16, step: 0.5, value: 7, unit: 'm', chosenOn: 'objective' },
  guardVariation: { label: 'Guard variety & realism (posts, temperament, wounds)', group: 'Guards', value: true, setup: true },
  arrests: { label: 'Guards can arrest you when unarmed (run, draw or stun them to break free)', group: 'Guards', value: true, chosenOn: 'objective' },
  gradedWounds: { label: 'Guards can stay standing after a chest hit', group: 'Guards', value: true, chosenOn: 'objective' },
  guardAccuracy: { label: 'Guard marksmanship', group: 'Guards', min: 0.25, max: 2, step: 0.25, value: 1, unit: '×', chosenOn: 'objective' },
  awareness: { label: 'Suspicion gain', group: 'Guards', min: 0, max: 3, step: 0.1, value: 1, unit: '×', chosenOn: 'objective' },
  closeNotice: { label: 'Guards recognise you faster up close (0 = off)', group: 'Guards', min: 0, max: 2, step: 0.5, value: 0.5, unit: '×', chosenOn: 'objective' },
  footstepHearing: { label: 'Guards hear footsteps (0 = off)', group: 'Guards', min: 0, max: 2, step: 0.25, value: 1, unit: '×', chosenOn: 'objective' },
  sharedHearing: { label: 'Guards hear through walls realistically (walls, doors and floors muffle noise)', group: 'Guards', value: true, chosenOn: 'objective' },
  fullIntel: { label: 'Live guard tracking', group: 'Intel & freedom', value: false, chosenOn: 'plan' },
  floorPlan: { label: 'Floor grid & room labels', group: 'Intel & freedom', value: true, tab: 'interface' },
  showVision: { label: 'Show guard sight cones', group: 'Intel & freedom', value: true, chosenOn: 'plan' },
  showRoutes: { label: 'Reveal patrol routes', group: 'Intel & freedom', value: false, chosenOn: 'plan' },
  invulnerable: { label: 'Ignore player damage', group: 'Intel & freedom', value: false, chosenOn: 'kit' },
  ghost: { label: 'Walk through walls', group: 'Intel & freedom', value: false, chosenOn: 'kit' },
};
export const defaults = Object.fromEntries(Object.entries(schema).map(([key, field]) => [key, field.value]));
export const settingsRules = Object.keys(schema).filter(key => !schema[key].chosenOn);
export const sandboxRules = settingsRules.filter(key => !schema[key].tab);
export const cheatRules = Object.keys(schema).filter(key => schema[key].chosenOn === 'kit');
// How good the guards are: one choice, or each of these set by itself.
export const difficultyRules = Object.keys(schema).filter(key => schema[key].chosenOn === 'objective' && schema[key].group === 'Guards');
const normal = Object.fromEntries(difficultyRules.map(key => [key, defaults[key]]));
export const difficulties = {
  Easy: { ...normal, sightRange: 5.5, awareness: 0.5, guardAccuracy: 0.5, closeNotice: 0, footstepHearing: 0.5, guardDamage: 20 },
  Normal: normal,
  Hard: { ...normal, sightRange: 9, awareness: 1.6, guardAccuracy: 1.25, closeNotice: 1, footstepHearing: 1.25, guardDamage: 45 },
};
export const difficultyOf = rules => Object.keys(difficulties).find(name => difficultyRules.every(key => difficulties[name][key] === rules[key])) ?? null;
// A rule's value as it is shown beside its slider.
export const ruleText = (key, value) => schema[key].unit === '$' ? `$${value.toLocaleString()}` : `${value}${schema[key].unit ? ` ${schema[key].unit}` : ''}`;
export function validateRules(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Expected a rules object.');
  const result = { ...defaults };
  for (const [key, field] of Object.entries(schema)) {
    if (!(key in input)) continue;
    const value = input[key];
    if (field.options) {
      if (!field.options.includes(value)) throw new Error(`Invalid ${field.label}.`);
    } else if (typeof field.value === 'boolean') {
      if (typeof value !== 'boolean') throw new Error(`Invalid ${field.label}.`);
    } else if (!Number.isFinite(value) || value < field.min || value > field.max || Math.abs((value - field.min) / field.step - Math.round((value - field.min) / field.step)) > 0.00001) {
      throw new Error(`${field.label} must be ${field.min}–${field.max}, in steps of ${field.step}.`);
    }
    result[key] = value;
  }
  return result;
}

// Retire the old practice preset without leaving returning players in its guard-free setup.
export function restoreSavedRules(input) {
  // Settings saved before armor came in types hold the old default of no armored guards.
  if (input?.armoredGuards === 0 && input.armorType === undefined) { input = { ...input }; delete input.armoredGuards; }
  if (input?.entryPoint !== 'breach practice') return validateRules(input);
  const legacyLab = { ...defaults, entryPoint: 'breach practice', guardCount: 0, invulnerable: true, unlimitedAmmo: true };
  if (Object.keys(defaults).every(key => input[key] === undefined || input[key] === legacyLab[key])) return { ...defaults };
  return validateRules({ ...input, entryPoint: 'west gallery' });
}
