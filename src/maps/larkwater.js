// Larkwater: Harlow House on its lot, with the whole neighborhood about it. The other houses are
// closed. Missions start on a street and end there; src/guard-duty.js has what the guards do out here.
import { harlow } from './harlow.js';
import { lakeside } from '../neighborhoods/lakeside.js';
import { createOutside } from '../neighborhoods/outside.js';

const street = 3.2, lot = lakeside.lots.find(l => l.id === 'harlow');
// Which way to face on arriving: along the street, toward the lake.
const facing = { west: -1.27, south: 0.2, hill: -1.0, north: 1.5, boathouse: 0 };
const arrivals = Object.fromEntries(lakeside.arrivals.map(({ id, label, position: [x, z] }) => [id, { position: [x - lot.position[0], z - lot.position[2]], elevation: street, yaw: facing[id], label }]));
// The heights of Harlow's own side lawns, on its west (-1) and east (1) edge.
const edge = (side, z) => street * Math.max(0, Math.min(1, (z + 9.2) / ((side < 0 ? -0.48 : 2.92) + 9.2)));

let outside;
// Someone arriving by a street leaves the same way, and the front of the house is watched.
const watched = [['front walk', [1.5, 13.5], 1.2, 1.4], ['driveway', [-9, 16], 1, 1.3]].map(([name, position, weight, dwell]) => ({ name, position, elevation: street, weight, dwell }));
const lawn = { name: 'back lawn', position: [0, -17], elevation: 0, weight: 0.8, dwell: 1.2 };
const sites = new Map();
export const larkwater = {
  ...harlow, id: 'larkwater-01', name: 'Larkwater', stamp: 'LARKWATER · LAKE ↑',
  description: 'Come in from the streets and get the archive out of the utility room on Foundation, then go back to where you started. If you are seen outside, some guards come after you and the rest hold the house.',
  planUpHeading: 0,
  // A teammate does not come along to the neighborhood yet.
  rules: { teammate: 'none' },
  house: harlow.name, area: lakeside, origin: [lot.position[0], lot.position[2]],
  posts: [...harlow.posts, lawn],
  entries: { courtyard: { ...harlow.entries.courtyard, yaw: Math.PI, label: 'Harlow House, front walk' }, ...arrivals },
  // The real surroundings stand where Harlow's painted ones were.
  outskirts: [], farTrees: [], scenery: [],
  // Worked out when it is first needed, since it takes a moment.
  // The same place with the exit where you came in. The front walk has Harlow's own.
  from(entryPoint) {
    if (!arrivals[entryPoint]) return larkwater;
    if (!sites.has(entryPoint)) sites.set(entryPoint, Object.defineProperties({}, {
      ...Object.getOwnPropertyDescriptors(larkwater),
      extraction: { value: { position: arrivals[entryPoint].position, elevation: street, radius: 2 }, enumerable: true },
      posts: { value: [...larkwater.posts, ...watched], enumerable: true },
    }));
    return sites.get(entryPoint);
  },
  get outside() { return outside ??= createOutside(lakeside, 'harlow', harlow.bounds, { edge, fences: harlow.fences, apron: [21.86, 29.06] }); },
};
