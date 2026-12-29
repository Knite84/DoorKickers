import { courtyard } from './courtyard.js';
import { partitions } from './partitions.js';
import { lodge } from './lodge.js';
import { harlow } from './harlow.js';
import { fenwick } from './fenwick.js';
import { larkwater } from './larkwater.js';

export const maps = { courtyard, partitions, lodge, harlow, fenwick, larkwater };
// The buildings in the order they are offered, each with a line about what it is like.
export const buildings = {
  harlow: 'A big house on a slope, with a bedroom wing upstairs and the lower level open to the garden.',
  fenwick: 'A ranch house over a walk-out basement. Come in by the front steps, or from the back yard.',
  larkwater: 'A whole lake neighborhood with Harlow House in it. Come in from any street, or just take a walk.',
  lodge: 'Two floors of rooms off long hallways, with locked doors and a stairwell at the west end.',
  courtyard: 'Small and simple: a few rooms and two ways in. A good first try.',
  partitions: 'Three thin walls in a row, one behind the other. Made for shooting through.',
};
export const resolveMap = id => Object.hasOwn(maps, id) ? maps[id] : courtyard;
