import { courtyard } from './courtyard.js';
import { partitions } from './partitions.js';
import { lodge } from './lodge.js';
import { martelli } from './martelli.js';
import { newhaven } from './newhaven.js';

export const maps = { courtyard, partitions, lodge, martelli, newhaven };
// The buildings in the order they are offered, each with a line about what it is like.
export const buildings = {
  martelli: 'A big house on a slope, with a bedroom wing upstairs and the lower level open to the garden.',
  newhaven: 'A ranch house over a walk-out basement. Come in by the front steps, or from the back yard.',
  lodge: 'Two floors of rooms off long hallways, with locked doors and a stairwell at the west end.',
  courtyard: 'Small and simple: a few rooms and two ways in. A good first try.',
  partitions: 'Three thin walls in a row, one behind the other. Made for shooting through.',
};
export const resolveMap = id => Object.hasOwn(maps, id) ? maps[id] : courtyard;
