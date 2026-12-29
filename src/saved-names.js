// Saves made before two buildings were renamed. Routes and best results are kept under a building's
// id. Fenwick House's old id is listed below; any other id no building has now is taken to be Harlow
// House's old one. If a building is renamed or removed later, add its old id to the list.
import { maps } from './maps/index.js';

const ids = new Set(Object.values(maps).map(map => map.id));
const oldIds = { 'newhaven-01': maps.fenwick.id };
// `key` starts with the id: 'harlow-01', 'harlow-01:mate' or 'harlow-01|archive|3'. Keys for designed
// missions start with a plain word and pass through.
export function currentKey(key) {
  const id = /^[a-z]+-\d\d(?=$|[:|])/.exec(key)?.[0];
  return !id || ids.has(id) ? key : (oldIds[id] ?? maps.harlow.id) + key.slice(id.length);
}
// A save already made under the new name wins.
export const currentKeys = saved => {
  const entries = Object.entries(saved), renamed = entries.filter(([key]) => currentKey(key) !== key).map(([key, value]) => [currentKey(key), value]);
  return Object.fromEntries([...renamed, ...entries.filter(([key]) => currentKey(key) === key)]);
};
