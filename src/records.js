// Personal bests. Each measure keeps its own, and nothing adds them up: how you choose to
// play is up to you. Results only compare with the same map, goal and number of guards;
// missions with a teammate, and play that takes the guards out of the game (assistedBy in objectives.js), have lists of their own.
import { currentKeys } from './saved-names.js';

const KEY = 'stealth-bests-v1';
const alerts = ['Never noticed', 'Suspected', 'Searched for', 'Hunted'];
export const measures = [   // lower is better for every one
  { key: 'seconds', label: 'Time', show: value => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(Math.floor(value % 60)).padStart(2, '0')}` },
  { key: 'alert', label: 'Worst alert', show: value => alerts[value] ?? String(value) },
  { key: 'shots', label: 'Shots fired', show: String },
  { key: 'kills', label: 'Guards killed', show: String },
  { key: 'damage', label: 'Damage taken', show: value => String(Math.round(value)) },
];
export const recordKey = ({ map, objective, guards, assisted, team }) => [map, objective, guards, ...(team ? ['teammate'] : []), ...(assisted ? ['assisted'] : [])].join('|');

const valid = value => Number.isFinite(value) && value >= 0;
// Adds a finished mission to the records. `challenges` lists the ones it met.
export function recordResult(records, setup, result, challenges = []) {
  const key = recordKey(setup), old = records[key] ?? {}, known = Array.isArray(old.challenges) ? old.challenges : [];
  const rows = measures.map(({ key: name, label, show }) => {
    const before = valid(old[name]) ? old[name] : null, value = result[name], best = before === null ? value : Math.min(before, value);
    return { key: name, label, value, before, best, first: before === null, improved: before !== null && value < before, text: show(value), bestText: show(best) };
  });
  const newChallenges = challenges.filter(name => !known.includes(name));
  const entry = { ...Object.fromEntries(rows.map(row => [row.key, row.best])), challenges: [...known, ...newChallenges] };
  return { records: { ...records, [key]: entry }, rows, newChallenges };
}

const browserStorage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
export function loadRecords(storage = browserStorage()) {
  try {
    const saved = JSON.parse(storage.getItem(KEY));
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? currentKeys(Object.fromEntries(Object.entries(saved).filter(([, entry]) => entry && typeof entry === 'object'))) : {};
  } catch { return {}; }
}
export function saveRecords(records, storage = browserStorage()) {
  try { storage.setItem(KEY, JSON.stringify(records)); } catch { /* Records are optional. */ }
}
