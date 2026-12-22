// Turns the raw checks into the flat list of numbers that is printed, saved and compared.
import { duel, duels, guardHitRate, guns, lethality, penetration, shotsToStop, testRounds } from './range.mjs';

export function rangeMetrics() {
  const rows = lethality(), outcomes = new Map();
  for (const row of rows) {
    const key = `${row.chest}/${row.vest}/${row.plate}/${row.leg}`;
    outcomes.set(key, [...outcomes.get(key) ?? [], row.name]);
  }
  const glock = testRounds['9mm'];
  const inAny = (kind, ammo) => guns.filter(gun => gun.id !== 'shotgun').filter(gun => ['none', 'vest', 'plate'].some(armor => {
    const shots = type => shotsToStop(gun, { ammo: type, armor });
    return shots(ammo) < shots(kind);
  })).length;
  const metrics = {
    'Ammunition: guns where hollow-point beats standard somewhere': inAny('standard', 'hollow'),
    'Ammunition: guns where solid beats standard somewhere': inAny('standard', 'solid'),
    'Ammunition: guns where standard beats solid somewhere': inAny('solid', 'standard'),
    'Guns: different results (chest / vest / plates / leg)': outcomes.size,
    'Guns: sharing the commonest result': Math.max(...[...outcomes.values()].map(names => names.length)),
    'Guns: stopping a guard with one chest hit': rows.filter(row => row.chest === 1).length,
    'Guns: tested': rows.length,
    'Glock 19, vest, shots at 2 m': shotsToStop(glock, { armor: 'vest', distance: 2 }),
    'Glock 19, vest, shots at 70 m': shotsToStop(glock, { armor: 'vest', distance: 70 }),
  };
  for (const name of ['Glock 19', 'M4A1', 'SR-25', 'shotgun']) for (const armor of ['none', 'plate']) {
    const fight = duel(duels[name], { armor, fights: 20 });
    metrics[`Duel with two guards${armor === 'plate' ? ' in plates' : ''}, ${name}: won`] = `${fight.won}%`;
    metrics[`Duel with two guards${armor === 'plate' ? ' in plates' : ''}, ${name}: health left`] = fight.health;
  }
  for (const [round, results] of Object.entries(penetration())) for (const [obstacle, percent] of Object.entries(results)) {
    metrics[`Damage left after ${obstacle}: ${round}`] = `${percent}%`;
  }
  for (const [gait, distances] of [['walk', [2, 4, 7, 10, 15]], ['run', [4, 7]]]) for (const distance of distances) {
    metrics[`Guard hits a ${gait === 'run' ? 'running' : 'walking'} player at ${distance} m`] = `${guardHitRate(distance, gait)}%`;
  }
  return { metrics, outcomes: [...outcomes].map(([key, names]) => ({ key, names })).sort((a, b) => b.names.length - a.names.length) };
}

export function missionMetrics(key, result) {
  return {
    [`Missions won: ${key}`]: `${result.won}%`,
    [`Missions ending in arrest: ${key}`]: `${result.arrested}%`,
    [`Seconds to win: ${key}`]: result.seconds,
    ...(result.stuck ? { [`Missions stuck: ${key}`]: `${result.stuck}%` } : {}),
  };
}

// Every metric in either list, with what it was and what it is.
export function compare(before = {}, now = {}) {
  return [...new Set([...Object.keys(now), ...Object.keys(before)])].map(name => ({
    name, before: before[name], now: now[name], changed: name in before && before[name] !== now[name],
  }));
}
export function formatTable(rows, withBefore) {
  const show = value => value === undefined ? '-' : value === null ? 'none' : String(value), width = Math.max(...rows.map(row => row.name.length));
  return rows.map(row => `${row.changed ? '*' : ' '} ${row.name.padEnd(width)}  ${withBefore ? `${show(row.before).padStart(6)}  ->  ` : ''}${show(row.now).padStart(6)}`).join('\n');
}
