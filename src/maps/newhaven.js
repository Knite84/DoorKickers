import { ceilingsFor, rectangle } from './ceilings.js';
import { piece, sectional, isDrawnOnly, furnitureBoxes } from '../furniture.js';
import { defaultRoomLights } from '../lighting.js';
// A one-story family house over a finished walk-out foundation, laid out after the builder's
// published "New Haven" plan (sharphomesks.com). The drawing itself is not part of the game.
// Plan units: 1 = 2.6 cm, which makes the double garage door 16 ft. Plan-up is the back yard.
// Angled walls (primary bath, foundation hall) are squared off: solids here follow the axes.
//
// Heights: Main is 3.2 m. The front yard, driveway and garage floor are three steps (0.54 m)
// below it; the back yard is three steps above Foundation, whose patio is a pit under the deck.
// Keep both drops between 0.5 and 0.55 m: the walking grid needs more than 0.5 to see the ground
// as its own level, and windows can be climbed from ground up to 0.55 below or above the floor.
const scale = 0.026, main = 3.2, front = main - 0.54, back = 0.54;
const point = (x, z) => [(x - 512) * scale, (z - 420) * scale];
const walls = [], doors = [], windows = [], passages = [], rooms = [], floors = [], props = [], decor = [], surfaces = [];
const thick = { inside: 0.16, outside: 0.28 };

function segment(axis, fixed, lo, hi, openings = [], elevation = main, exterior = false, tall = 2.8) {
  const horizontal = axis === 'x', thickness = exterior ? thick.outside : thick.inside;
  const at = along => horizontal ? point(along, fixed) : point(fixed, along);
  const sized = (length, across) => horizontal ? [length, across] : [across, length];
  function panel(a, b, base = 0, height = tall) {
    if (b - a < 0.01) return;
    walls.push({ center: at((a + b) / 2), size: sized((b - a) * scale, thickness), elevation: elevation + base, level: Math.round(elevation / main), axis, height, exterior, destructible: !exterior });
  }
  let cursor = lo;
  for (const opening of [...openings].sort((a, b) => a.at - b.at)) {
    const a = opening.at - opening.width / 2, b = opening.at + opening.width / 2, position = at(opening.at), length = opening.width * scale;
    panel(cursor, a);
    if (opening.window) {
      panel(a, b, 0, 0.8); panel(a, b, 2.3, tall - 2.3);
      windows.push({ position, size: sized(length, 0.08), elevation, sill: 0.8, height: 1.5, ...(opening.closed ? { climbable: false, climbReason: opening.closed } : {}) });
    } else if (opening.passage) passages.push({ position, size: sized(length, 0.16), elevation, height: tall });
    else {
      // `raise` lifts the leaf off the wall's base, for a door above the garage floor.
      const leaf = opening.garage ? 2.13 : 2.03, lift = opening.raise ?? 0;
      if (lift) panel(a, b, 0, lift);
      panel(a, b, lift + leaf, tall - lift - leaf);
      doors.push({ position, size: sized(length, 0.16), elevation: elevation + lift, height: leaf, locked: false, ...(opening.garage ? { garage: true } : {}) });
    }
    cursor = b;
  }
  panel(cursor, hi);
}
// h runs left to right at a given z, v runs top to bottom at a given x. `out` marks outside walls.
const h = (z, a, b, gaps, y = main, exterior = false, tall) => segment('x', z, a, b, gaps, y, exterior, tall);
const v = (x, a, b, gaps, y = main, exterior = false, tall) => segment('z', x, a, b, gaps, y, exterior, tall);
const out = true;
const door = (at, width = 33, extra = {}) => ({ at, width, ...extra });
const gap = (at, width) => ({ at, width, passage: true });
const win = (at, width, closed) => ({ at, width, window: true, closed });
// Waist-high guard rail: blocks movement, not sight or shots above it.
const rail = (axis, fixed, lo, hi) => segment(axis, fixed, lo, hi, [], main, false, 1.0);
const middle = (x1, z1, x2, z2) => ({ center: point((x1 + x2) / 2, (z1 + z2) / 2), size: [(x2 - x1) * scale, (z2 - z1) * scale] });
const room = (name, x1, z1, x2, z2, elevation = main) => rooms.push({ name, ...middle(x1, z1, x2, z2), elevation });
const floor = (x1, z1, x2, z2, elevation, extra = {}) => floors.push({ ...middle(x1, z1, x2, z2), elevation, ...extra });
const slab = (x1, z1, x2, z2, top, material, depth = top, extra = {}) => floor(x1, z1, x2, z2, top, { solid: true, depth, material, ...extra });
const surface = (kind, x1, z1, x2, z2, elevation = main, extra = {}) => surfaces.push({ kind, rect: [...point(x1, z1), ...point(x2, z2)], elevation, ...extra });
function add(entry) { (isDrawnOnly(entry) ? decor : props).push(entry); }
function furnish(kind, variant, x, z, facing = 'down', { size, options, y = main } = {}) {
  add(piece(kind, variant, point(x, z), { size, facing, elevation: y, options: kind === 'vanity' ? { ...options, light: true } : options }));
}
// The same, pushed up against a wall: `wall` is the line behind the piece, `along` its place on it.
function against(kind, variant, facing, wall, along, { outside = false, ...rest } = {}) {
  const deep = (rest.size ?? piece(kind, variant, [0, 0]).size)[1] / 2 + (outside ? thick.outside : thick.inside) / 2 + 0.015;
  const line = wall + (facing === 'down' || facing === 'right' ? 1 : -1) * deep / scale;
  if (facing === 'left' || facing === 'right') furnish(kind, variant, line, along, facing, rest);
  else furnish(kind, variant, along, line, facing, rest);
}

const outline = [[103,210],[118,210],[118,72],[503,72],[503,140],[710,140],[710,95],[885,95],[885,232],[924,232],[924,440],[885,440],[885,562],[710,562],[710,490],[626,490],[626,506],[489,506],[489,762],[253,762],[253,740],[104,740],[104,468],[118,468],[118,333],[103,333]];
const garageOutline = [[104,468],[369,468],[369,487],[489,487],[489,762],[253,762],[253,740],[104,740]];
const foundationOutline = [[118,72],[503,72],[503,140],[710,140],[710,95],[885,95],[885,232],[924,232],[924,440],[885,440],[885,562],[710,562],[710,490],[626,490],[626,506],[489,506],[489,487],[369,487],[369,468],[118,468]];
const stairwell = [268, 72, 365, 162], pit = [503, 3, 710, 140], pitSteps = [608, -43, 670, 3];
const edge = { left: -60, right: 1085, top: -180, bottom: 1005, slope: -130 };
const within = (x, z, [x1, z1, x2, z2]) => x > x1 && x < x2 && z > z1 && z < z2;
function contains(x, z, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [a, b] = polygon[i], [c, d] = polygon[j];
    if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) inside = !inside;
  }
  return inside;
}

// Every floor and lawn slab, from one question asked of each patch of the plan: what is here?
const xs = [...new Set([edge.left, edge.right, 118, 885, ...[stairwell, pit, pitSteps].flatMap(r => [r[0], r[2]]), ...outline.map(p => p[0]), ...garageOutline.map(p => p[0]), ...foundationOutline.map(p => p[0])])].sort((a, b) => a - b);
const zs = [...new Set([edge.top, edge.bottom, edge.slope, ...[stairwell, pit, pitSteps].flatMap(r => [r[1], r[3]]), ...outline.map(p => p[1]), ...garageOutline.map(p => p[1]), ...foundationOutline.map(p => p[1])])].sort((a, b) => a - b);
const spans = test => {
  const found = []; let start = null;
  for (let i = 0; i < xs.length; i++) {
    const here = i < xs.length - 1 && test((xs[i] + xs[i + 1]) / 2);
    if (here && start === null) start = xs[i];
    if (!here && start !== null) { found.push([start, xs[i]]); start = null; }
  }
  return found;
};
// `seams`: outdoor ground also gets a narrow strip over each joint, or the walking grid sees a gap there.
function patches(test, lay, seams = false) {
  const row = j => x => j >= 0 && j < zs.length - 1 && test(x, (zs[j] + zs[j + 1]) / 2);
  for (let j = 0; j < zs.length - 1; j++) {
    for (const [a, b] of spans(row(j))) lay(a, zs[j], b, zs[j + 1]);
    if (seams) for (const [a, b] of spans(x => row(j)(x) && row(j - 1)(x))) lay(a, zs[j] - 4, b, zs[j] + 4);
  }
}
const inGarage = (x, z) => contains(x, z, garageOutline), inHouse = (x, z) => contains(x, z, outline);
const behind = (x, z) => x > 118 && x < 885 && z < 140;                                  // the low back yard
const sloping = (x, z) => z > edge.slope && (x < 118 && z < 72 || x > 885 && z < 95);    // side lawns falling to it
const beyond = (x, z) => z < edge.slope;
patches((x, z) => inHouse(x, z) && !inGarage(x, z) && !within(x, z, stairwell), (...r) => floor(...r, main));
patches((x, z) => contains(x, z, foundationOutline), (...r) => slab(...r, 0, 'concrete', 0.15));
patches(inGarage, (...r) => slab(...r, front, 'concrete'), true);
patches((x, z) => !inHouse(x, z) && (behind(x, z) || beyond(x, z)) && !within(x, z, pit) && !within(x, z, pitSteps), (...r) => slab(...r, back, 'earth'), true);
patches((x, z) => !inHouse(x, z) && !behind(x, z) && !beyond(x, z) && !sloping(x, z), (...r) => slab(...r, front, 'earth'), true);
// The level ground laps 0.1 m over both ends of the side lawns, for the same reason.
for (const [x1, x2, z] of [[edge.left, 118, 72], [885, edge.right, 95]]) { slab(x1, z - 4, x2, z + 4, front, 'earth'); slab(x1, edge.slope - 4, x2, edge.slope + 4, back, 'earth'); }
slab(...pit, 0.01, 'concrete', 0.1);
// Side lawns, rising toward the front, with the walls that hold them up beside the back yard.
const slope = (x1, z1, x2, z2) => ({ ...middle(x1, z1, x2, z2), from: point((x1 + x2) / 2, z1), to: point((x1 + x2) / 2, z2), bottom: back, top: front });
const slopes = [slope(edge.left, edge.slope, 118, 72), slope(885, edge.slope, edge.right, 95)];
const retaining = (x1, z1, x2, z2, top, bottom) => ({ from: point(x1, z1), to: point(x2, z2), top, bottom });
const retainingWalls = [
  retaining(118, edge.slope, 118, 72, [back, front], [back, back]), retaining(885, edge.slope, 885, 95, [back, front], [back, back]),
  retaining(503, 3, 503, 72, [back, back], [0, 0]), retaining(710, 3, 710, 95, [back, back], [0, 0]),
  retaining(503, 3, 608, 3, [back, back], [0, 0]), retaining(670, 3, 710, 3, [back, back], [0, 0]),
];
// Low walls either side of the steps: without them the lawn's edge looks like a step up from halfway.
for (const x of [602.6, 675.4]) v(x, -46, 3, [], 0, true, 0.9);
// Covered deck over the pit: posts below and above, a rail around three sides, a roof on top.
const deckTop = main + 2.8;
slab(503, 3, 710, 140, main, 'deck', 0.25);
for (const [x, z] of [[509, 9], [704, 9]]) { slab(x - 6, z - 6, x + 6, z + 6, main - 0.25, 'post', main - 0.25, { level: 0 }); slab(x - 5, z - 5, x + 5, z + 5, deckTop, 'post', 2.8, { level: 1 }); }
rail('x', 3, 503, 710); rail('z', 503, 3, 72); rail('z', 710, 3, 95);
// Front porch: two stout posts, three steps to the walk. Driveway and walk are paved.
slab(597, 506, 626, 600, main, 'concrete', main); slab(626, 490, 710, 600, main, 'concrete', main); slab(710, 562, 738, 600, main, 'concrete', main);
for (const x of [606, 729]) slab(x - 9, 583, x + 9, 599, deckTop, 'post', 2.8, { level: 1 });
slab(104, 740, 253, edge.bottom, front + 0.01, 'concrete', 0.1); slab(253, 762, 489, edge.bottom, front + 0.01, 'concrete', 0.1);
slab(640, 642, 694, edge.bottom, front + 0.01, 'concrete', 0.1);
// Half landing of the return stair.
slab(268, 72, 303, 162, main / 2, 'deck', 0.15);
// One column marks the corner between dining room, foyer and great room.
walls.push({ ...middle(617, 373, 627, 383), elevation: main, level: 1, axis: 'x', height: 2.8, exterior: false, destructible: false });

// --- Main, outside walls -----------------------------------------------------------------
h(72, 118, 503, [win(192, 60), win(320, 60, 'The stairwell window has no floor under it.'), win(411, 48), win(464, 48)], main, out);
v(118, 72, 210, [], main, out); h(210, 103, 118, [], main, out); v(103, 210, 333, [], main, out); h(333, 103, 118, [], main, out);
v(118, 333, 468, [win(403, 80)], main, out);
v(503, 72, 140, [door(112, 36)], main, out); h(140, 503, 710, [win(556, 66), win(641, 84)], main, out);
v(710, 95, 140, [door(119, 34)], main, out);
h(95, 710, 885, [win(760, 60), win(832, 60, 'The bed stands under this window. Use the one beside it.')], main, out);
v(885, 95, 232, [], main, out); h(232, 885, 924, [], main, out); v(924, 232, 440, [win(330, 38)], main, out); h(440, 885, 924, [], main, out);
v(885, 440, 562, [], main, out); h(562, 710, 885, [win(804, 56)], main, out); v(710, 490, 562, [], main, out);
h(490, 626, 710, [door(667, 40)], main, out); v(626, 490, 506, [], main, out); h(506, 489, 626, [win(559, 60)], main, out);
// Garage walls stand on the lower floor and reach the same height as the rest.
const garageTall = main + 2.8 - front;
v(489, 506, 762, [], front, out, garageTall); h(762, 253, 489, [door(371, 188, { garage: true })], front, out, garageTall); v(253, 740, 762, [], front, out, garageTall);
h(740, 104, 253, [door(176, 105, { garage: true })], front, out, garageTall); v(104, 468, 740, [], front, out, garageTall);
h(468, 104, 369, [door(347.5, 34, { raise: main - front })], front, false, garageTall); v(369, 468, 487, [], front, false, garageTall); h(487, 369, 489, [], front, false, garageTall);

// --- Main, inside walls ------------------------------------------------------------------
// Bedrooms 2 and 3 with their baths and closets back to back, and the walk-through pantry.
v(268, 72, 210, [door(186)]); h(210, 118, 338, [door(186), door(236), door(292)]);
v(204, 210, 333); h(272, 103, 268); v(268, 210, 333); h(333, 118, 338, [door(186), door(228), door(292)]);
v(268, 333, 468, [door(357)]); v(338, 210, 333);
// Garage entry with its lockers, powder room and utility room.
h(402, 268, 326); v(326, 402, 468, [door(430)]); v(369, 402, 468, [door(436)]);
h(402, 369, 498); v(498, 372, 402); v(489, 402, 487, []); v(489, 487, 506, [], front, false, garageTall);
// Return stair: open to the breakfast room at its head, rails around the well.
h(162, 268, 303); rail('x', 162, 303, 365); rail('z', 365, 72, 121); rail('x', 121, 303, 365);
// Primary suite: vestibule off the great room, bedroom, bath with a toilet room, walk-in closet.
v(710, 140, 490, [gap(338, 44)]); h(302, 710, 756, [door(733)]); v(756, 275, 440); h(405, 710, 756);
h(275, 756, 876, [door(846)]); v(876, 232, 302); h(232, 876, 885); h(302, 876, 924, [door(899, 31)]);
h(440, 756, 885, [door(817)]);

// --- Foundation, outside walls -----------------------------------------------------------
// These reach right up to Main, so the floor framing is not seen from the yard.
h(72, 118, 503, [win(200, 76), win(440, 70)], 0, out, main); v(503, 72, 140, [door(107, 36)], 0, out, main);
h(140, 503, 710, [win(552, 70), win(630, 70)], 0, out, main); v(710, 95, 140, [], 0, out, main);
h(95, 710, 885, [win(768, 64)], 0, out, main); v(885, 95, 232, [], 0, out, main); h(232, 885, 924, [], 0, out, main); v(924, 232, 440, [], 0, out, main); h(440, 885, 924, [], 0, out, main);
v(885, 440, 562, [], 0, out, main); h(562, 710, 885, [], 0, out, main); v(710, 490, 562, [], 0, out, main); h(490, 626, 710, [], 0, out, main); v(626, 490, 506, [], 0, out, main);
h(506, 489, 626, [], 0, out, main); // Beside the garage they stop at its floor, where its own walls begin.
v(489, 487, 506, [], 0, out, front); h(487, 369, 489, [], 0, out, front); v(369, 468, 487, [], 0, out, front); h(468, 118, 369, [], 0, out, front); v(118, 72, 468, [], 0, out, main);

// --- Foundation, inside walls ------------------------------------------------------------
// Under the stair, then Bedroom 5 with its closet.
v(268, 72, 162, [], 0); h(162, 268, 365, [], 0); v(365, 121, 162, [], 0); h(121, 303, 365, [], 0);
v(288, 162, 252, [door(207)], 0); v(348, 162, 382, [gap(335, 50)], 0); h(252, 118, 348, [door(262)], 0);
// Hall to the office and the lower bath.
v(236, 252, 318, [], 0); h(318, 236, 302, [door(271)], 0); v(302, 318, 468, [], 0);
h(382, 302, 750, [door(325, 32), gap(518, 150), door(730, 31)], 0); v(426, 382, 487, [], 0);
// Pub behind its two arches; storage and the machines beyond it.
v(610, 382, 506, [], 0);
furnish('arch', 'wide', 480.5, 382, 'down', { size: [1.95, 0.2], y: 0 }); furnish('arch', 'wide', 555.5, 382, 'down', { size: [1.95, 0.2], y: 0 });
// Bedroom 4 with its closet and bath, off a short hall that also leads to storage.
v(710, 140, 382, [gap(345, 46)], 0); h(260, 710, 885, [door(730, 31), door(782), door(850)], 0); v(885, 232, 260, [], 0);
v(750, 260, 382, [], 0); v(812, 260, 348, [], 0); h(348, 750, 924, [], 0);

// --- Rooms -------------------------------------------------------------------------------
room('BEDROOM 2', 118, 72, 268, 210); room('BATH 2', 103, 210, 204, 272); room('CLOSET', 204, 210, 268, 272);
room('BEDROOM 3', 118, 333, 268, 468); room('BATH 3', 103, 272, 204, 333); room('CLOSET', 204, 272, 268, 333);
room('PANTRY', 268, 210, 338, 333); room('BEDROOM HALL', 268, 162, 369, 210); room('GARAGE ENTRY', 268, 333, 369, 402);
room('POWDER', 268, 402, 326, 468); room('UTILITY', 369, 402, 489, 487);
room('BREAKFAST', 369, 72, 503, 200); room('KITCHEN', 338, 200, 498, 402); room('GREAT ROOM', 503, 140, 710, 372);
room('DINING', 489, 402, 622, 506); room('FOYER', 626, 383, 710, 490);
room('VESTIBULE', 710, 302, 756, 405); room('PRIMARY BEDROOM', 710, 95, 885, 275); room('PRIMARY BATH', 756, 302, 924, 440);
room('TOILET', 876, 232, 924, 302); room('WALK-IN CLOSET', 710, 440, 885, 562);
room('COVERED DECK', 503, 3, 710, 140); room('GARAGE', 104, 487, 489, 740, front);
room('FAMILY ROOM', 365, 140, 710, 382, 0); room('BEDROOM 5', 118, 72, 268, 252, 0); room('CLOSET', 288, 162, 348, 252, 0);
room('LOWER HALL', 236, 252, 348, 318, 0); room('OFFICE', 118, 318, 302, 468, 0); room('BATH', 302, 382, 426, 468, 0);
room('PUB', 426, 382, 610, 506, 0); room('BEDROOM 4', 710, 95, 885, 260, 0); room('CLOSET', 750, 260, 812, 348, 0);
room('BATH 4', 812, 260, 924, 348, 0); room('SMALL HALL', 710, 260, 750, 382, 0); room('STORAGE', 610, 382, 885, 562, 0);
room('PATIO', 503, 3, 710, 140, 0);

// --- Furniture on Main -------------------------------------------------------------------
against('bed', 'queen', 'right', 118, 136, { outside: true }); against('nightstand', 'lamp', 'right', 118, 178, { outside: true });
against('dresser', 'low', 'left', 268, 120); furnish('ceilingFan', 'standard', 194, 140);
against('bed', 'queen', 'up', 468, 204); against('nightstand', 'lamp', 'up', 468, 247);
against('desk', 'plain', 'down', 333, 145); furnish('chair', 'desk', 145, 361, 'up'); furnish('ceilingFan', 'standard', 194, 402);
for (const [wall, facing] of [[272, 'up'], [272, 'down']]) {
  against('toilet', 'standard', facing, wall, 151); against('vanity', 'single', facing, wall, 181);
  against('closetRun', 'double', facing, wall, 236);
}
against('tubShower', 'alcove', 'right', 103, 241, { outside: true, size: [1.35, 0.75] }); against('tubShower', 'alcove', 'right', 103, 301.5, { outside: true, size: [1.35, 0.75] });
against('linenCabinet', 'pantry', 'left', 338, 246, { size: [1.2, 0.45] }); against('linenCabinet', 'pantry', 'left', 338, 300, { size: [1.2, 0.45] });
// Lockers by the garage door, powder room, laundry.
against('cubbyTower', 'white', 'up', 402, 285); against('cubbyTower', 'white', 'up', 402, 310);
against('vanity', 'small', 'right', 268, 422); against('toilet', 'standard', 'up', 468, 283);
against('laundryMachine', 'washer', 'left', 489, 421); against('laundryMachine', 'dryer', 'left', 489, 450);
against('cabinets', 'laundry', 'up', 487, 412, { size: [1.6, 0.6] });
// Kitchen: range wall, long island with its raised bar, fridge and counter on the utility wall.
against('cabinets', 'range', 'right', 338, 271, { size: [2.8, 0.6] }); furnish('island', 'seating', 434, 262, 'right');
for (const z of [230, 262, 294]) furnish('barStool', 'counter', 470, z, 'left');
against('fridge', 'full', 'up', 402, 391.5); against('cabinets', 'kitchen', 'up', 402, 452, { size: [2.2, 0.6] });
furnish('diningTable', 'six', 437, 142, 'down', { size: [1.4, 1.0] });
for (const x of [423, 451]) { furnish('chair', 'dining', x, 121, 'down'); furnish('chair', 'dining', x, 163, 'up'); }
// Great room: sectional facing the fireplace, television beside it.
against('fireplace', 'wall', 'left', 710, 262); against('mediaConsole', 'tv', 'left', 710, 184, { size: [1.7, 0.45] });
props.push(...sectional('L', point(596, 262), { size: [3.4, 2.56], facing: 'right', variant: 'fabric', mirror: true, elevation: main }));
furnish('rug', 'warm', 620, 265, 'right'); furnish('coffeeTable', 'wood', 624, 284, 'right'); furnish('armchair', 'blue', 612, 350, 'up', { size: [1.0, 0.9] });
furnish('diningTable', 'six', 556, 440, 'down', { size: [1.8, 1.0] });
for (const x of [540, 572]) { furnish('chair', 'dining', x, 421, 'down'); furnish('chair', 'dining', x, 459, 'up'); }
furnish('chair', 'dining', 519, 440, 'right'); furnish('chair', 'dining', 593, 440, 'left');
furnish('rug', 'entry', 667, 466, 'down'); against('bench', 'shoe', 'left', 710, 440);
// Primary suite.
against('bed', 'king', 'left', 885, 164, { outside: true });
for (const z of [115.5, 212.5]) against('nightstand', 'lamp', 'left', 885, z, { outside: true });
against('dresser', 'low', 'right', 710, 208, { options: { tv: 0.8 } }); furnish('ceilingFan', 'standard', 790, 185);
against('linenCabinet', 'linen', 'up', 405, 733);
furnish('soakingTub', 'deck', 848, 357, 'down'); against('vanity', 'double', 'right', 756, 345);
furnish('shower', 'glass', 893.5, 410, 'left', { options: { side: 'none' } });
against('toilet', 'standard', 'down', 232, 899.5, { outside: true });
against('closetRun', 'double', 'right', 710, 510, { outside: true, size: [2.3, 0.35] }); against('closetRun', 'double', 'left', 885, 500, { outside: true, size: [2.6, 0.35] });
furnish('dresser', 'low', 797, 495, 'right');
// Deck.
furnish('sofa', 'outdoor', 606, 28, 'down'); furnish('coffeeTable', 'outdoor', 606, 60, 'down');
furnish('armchair', 'outdoor', 553, 58, 'right'); furnish('armchair', 'outdoor', 659, 58, 'left'); furnish('ceilingFan', 'standard', 606, 72);
// Garage and front planting.
for (const z of [540, 578, 616]) against('storageShelf', 'totes', 'right', 104, z, { outside: true, y: front });
for (const x of [430, 456]) against('totes', 'stack', 'down', 487, x, { outside: true, y: front });
for (const [x, z, w, d] of [[768, 584, 50, 26]]) props.push({ kind: 'planter', ...middle(x - w / 2, z - d / 2, x + w / 2, z + d / 2), position: point(x, z), elevation: front });

// --- Furniture on Foundation -------------------------------------------------------------
const low = { y: 0 };
against('bed', 'queenShelf', 'right', 118, 158, { ...low, outside: true }); against('dresser', 'white', 'up', 252, 180, low);
against('closetRun', 'double', 'left', 348, 207, { ...low, size: [1.9, 0.35] }); against('linenCabinet', 'closet', 'left', 348, 276, low);
furnish('desk', 'executive', 192, 390, 'right', low); furnish('chair', 'office', 160, 390, 'right', low);
against('bookcase', 'tall', 'right', 118, 285, { ...low, outside: true }); against('bookcase', 'tall', 'right', 118, 320, { ...low, outside: true });
furnish('yogaMat', 'mat', 268, 415, 'down', low); against('wallTV', 'small', 'up', 468, 250, { ...low, outside: true });
against('vanity', 'single', 'up', 468, 327, { ...low, outside: true }); against('toilet', 'standard', 'up', 468, 358, { ...low, outside: true });
against('tubShower', 'alcove', 'left', 426, 452, low);
// Family room: corner fireplace, television wall, leather sectional; a card table by the stairs.
furnish('fireplace', 'corner', 681, 169, 'left', low); against('mediaConsole', 'tv', 'left', 710, 246, low);
props.push(...sectional('L', point(586, 246), { size: [3.4, 3.0], facing: 'right', variant: 'leather', mirror: true, seatDepth: 1.0, elevation: 0 }));
furnish('diningTable', 'six', 432, 270, 'down', { ...low, size: [1.4, 1.0] });
for (const x of [418, 446]) { furnish('chair', 'dining', x, 249, 'down', low); furnish('chair', 'dining', x, 291, 'up', low); }
// Pub: bar under the right-hand arch, sink wall behind it, a tall table on the left.
furnish('barCounter', 'brick', 561, 412, 'up', { ...low, size: [2.4, 0.4] });
for (const x of [532, 556, 580]) furnish('barStool', 'bar', x, 391, 'down', low);
against('cabinets', 'wetBar', 'up', 506, 548, { ...low, outside: true, size: [2.5, 0.6] }); against('fridge', 'under', 'left', 610, 460, low);
furnish('endTable', 'plain', 458, 440, 'down', low); furnish('barStool', 'bar', 458, 417, 'down', low); furnish('barStool', 'bar', 458, 463, 'up', low);
// Bedroom 4.
against('bed', 'platform', 'left', 885, 170, { ...low, outside: true }); against('dresser', 'white', 'right', 710, 180, { ...low, outside: true });
against('closetRun', 'double', 'up', 348, 781, { ...low, size: [1.4, 0.35] }); against('vanity', 'single', 'right', 812, 316, low);
against('toilet', 'standard', 'down', 232, 904, { ...low, outside: true }); furnish('shower', 'glass', 896, 323, 'left', { ...low, size: [1.1, 1.1], options: { side: 'none' } });
// Storage and machines. The archive is kept at the far end.
against('furnace', 'upflow', 'down', 382, 640, low); against('laundryMachine', 'washer', 'right', 610, 430, low);
furnish('waterHeater', 'tank', 900, 372, 'down', low);
for (const x of [735, 772]) against('storageShelf', 'totes', 'up', 562, x, { ...low, outside: true });
against('totes', 'stack', 'left', 885, 470, { ...low, outside: true }); against('totes', 'stack', 'left', 885, 498, { ...low, outside: true });

// --- Floor finishes: wood in the living areas, tile where it is wet, carpet in bedrooms ----
surface('bamboo', 268, 72, 710, 490); surface('bamboo', 489, 490, 626, 506); surface('bamboo', 710, 302, 756, 405);
surface('carpet', 118, 72, 268, 210); surface('carpet', 204, 210, 268, 333); surface('carpet', 118, 333, 268, 468);
surface('stoneTile', 103, 210, 204, 333); surface('greyTile', 268, 333, 369, 468); surface('plankTile', 369, 402, 489, 487);
surface('carpet', 710, 95, 885, 302); surface('carpet', 710, 405, 885, 562); surface('stoneTile', 756, 275, 924, 440); surface('stoneTile', 876, 232, 924, 302);
surface('carpet', 268, 72, 365, 162);
surface('deckBoards', 503, 3, 710, 140, main, { outdoor: true }); surface('concrete', 104, 468, 489, 740, main); surface('concrete', 253, 740, 489, 762, main);
surface('carpet', 118, 72, 710, 468, 0); surface('concrete', 503, 3, 710, 140, 0, { outdoor: true }); surface('vinyl', 118, 318, 302, 468, 0); surface('stoneTile', 302, 382, 426, 487, 0); surface('plankTile', 426, 382, 610, 487, 0); surface('plankTile', 489, 487, 610, 506, 0);
surface('carpet', 710, 95, 885, 382, 0); surface('stoneTile', 812, 232, 924, 348, 0);
surface('concrete', 610, 382, 710, 490, 0); surface('concrete', 710, 382, 885, 562, 0); surface('concrete', 750, 348, 924, 440, 0);

const treeAt = (x, z, trunk, height, base) => ({ position: point(x, z), base, trunk, trunkHeight: Math.min(2.6, height * 0.4), height, canopy: height * 0.32 });
const shrubs = [];
for (const x of [520, 550, 580]) shrubs.push({ position: point(x, 566), base: front, radius: 0.45 });
for (const x of [770, 806, 842, 910]) shrubs.push({ position: point(x, 625), base: front, radius: 0.45 });
for (let z = 240; z < 980; z += 105) { shrubs.push({ position: point(edge.left + 24, z), base: front, radius: 0.6 }); shrubs.push({ position: point(edge.right - 24, z + 40), base: front, radius: 0.6 }); }

export const newhaven = {
  version: 1, id: 'newhaven-01', name: 'New Haven', stamp: 'NEW HAVEN · MAIN + FOUNDATION · BACK YARD ↑',
  description: 'Climb the front steps to the foyer, or slip in from the back yard through the pit under the deck. The primary suite takes the right side of Main, two bedrooms and the garage the left. Retrieve the archive from storage on Foundation and return to the front walk.',
  bounds: { minX: point(edge.left, 0)[0], maxX: point(edge.right, 0)[0], minZ: point(0, edge.top)[1], maxZ: point(0, edge.bottom)[1] },
  navCell: 0.2,
  levels: [{ name: 'Foundation', elevation: 0 }, { name: 'Main', elevation: main }],
  spawn: point(667, 880),
  entries: {
    courtyard: { position: point(667, 880), elevation: front, yaw: 0, label: 'Front walk · enter Main' },
    'west gallery': { position: point(639, -130), elevation: back, yaw: Math.PI, label: 'Back yard · steps to Foundation' },
  },
  extraction: { position: point(667, 880), elevation: front, radius: 1.2 },
  objective: { position: point(840, 520), elevation: 0, radius: 1.2, label: 'Storage archive' },
  captives: [{ position: point(765, 140), elevation: 0, label: 'Bedroom 4' }, { position: point(230, 130), elevation: 0, label: 'Bedroom 5' }, { position: point(240, 355), elevation: 0, label: 'Office' }, { position: point(228, 95), elevation: main, label: 'Bedroom 2' }],
  walls, doors, windows, rooms, floors, props, decor, surfaces, passages, slopes, retainingWalls, shrubs,
  trees: [treeAt(40, 330, 0.36, 6.5, front), treeAt(860, 860, 0.4, 7, front), treeAt(330, -80, 0.3, 5.5, back)],
  curbs: [[640, 648, 640, 1000], [694, 648, 694, 1000]].map(([x1, z1, x2, z2]) => ({ from: point(x1, z1), to: point(x2, z2), y: front + 0.01 })),
  paint: { default: 0xe6dfd0, 'BEDROOM 2': 0xa9b4b0, 'BEDROOM 3': 0xb7ab97, 'PRIMARY BEDROOM': 0x8d8474, 'PRIMARY BATH': 0xcdbfa6, OFFICE: 0x55606a, PUB: 0x6b4a35, 'BEDROOM 4': 0x9aa88f, 'BEDROOM 5': 0xb09a7c, STORAGE: 0xcfcbc2, GARAGE: 0xd9d6cc },
  // One deep red wall in the dining room.
  paintZones: [{ color: 0x7d3f36, rect: [...point(489, 402), ...point(512, 506)], elevation: main, facing: 'x' }],
  scenery: [],
  ceilings: ceilingsFor([
    { outline: foundationOutline.map(p => point(...p)), height: 2.4, holes: [rectangle(...point(stairwell[0], stairwell[1]), ...point(stairwell[2], stairwell[3]))] },
    { outline: outline.map(p => point(...p)), elevation: main },
  ]),
  // Drawn-only hip roof over the wall lines; pitch and wings are estimates from the front photo.
  roof: { eave: main + 3.0, pitch: 7 / 12, overhang: 0.45, fascia: 0.2,
    wings: [[118, 72, 710, 468], [503, 3, 710, 300], [710, 95, 885, 562], [756, 232, 924, 440], [489, 300, 710, 506], [597, 440, 738, 600], [104, 440, 489, 740], [253, 480, 489, 762], [103, 210, 268, 333]].map(([x1, z1, x2, z2]) => [...point(x1, z1), ...point(x2, z2)]) },
  stairs: [
    { ...middle(303, 77.5, 365, 118), from: point(365, 97.75), to: point(303, 97.75), bottom: 0, top: main / 2 },
    { ...middle(303, 124, 365, 159), from: point(303, 141.5), to: point(365, 141.5), bottom: main / 2, top: main },
    // Garage steps: a short flat landing against the door, then three steps down.
    { ...middle(331, 471, 365, 484), from: point(348, 471), to: point(348, 484), bottom: main, top: main, material: 'concrete', steps: 1 },
    { ...middle(331, 484, 365, 530), from: point(348, 530), to: point(348, 484), bottom: front, top: main, material: 'concrete', steps: 3 },
    // Porch steps, and the steps from the pit up to the back yard.
    { ...middle(640, 600, 694, 646), from: point(667, 646), to: point(667, 600), bottom: front, top: main, material: 'concrete', steps: 3 },
    { ...middle(...pitSteps), from: point(639, 3), to: point(639, -43), bottom: 0, top: back, material: 'concrete', steps: 3 },
  ],
  patrols: [
    [[520, 350], [590, 385]], [[380, 180], [480, 185]], [[390, 230], [390, 340]], [[380, 200], [380, 340]],
    [[738, 118], [752, 180]], [[500, 340], [680, 340]], [[660, 420], [660, 470]], [[640, 460], [800, 460]],
  ].map(path => path.map(p => point(...p))),
  guardElevations: [main, main, main, 0, main, 0, main, 0],
  // Places guards gravitate to: name, place, floor, how often it is someone's home, how long they stay.
  posts: [
    ['foyer', 660, 440, main, 2.5, 1.3], ['stair head', 385, 141, main, 2], ['great room', 530, 345, main, 1.8], ['breakfast', 485, 185, main, 1],
    ['kitchen', 390, 300, main, 1.2], ['dining', 600, 480, main, 0.8], ['bedroom hall', 315, 186, main, 1.5], ['garage entry', 347, 356, main, 1],
    ['bedroom 2', 232, 150, main, 0.7], ['bedroom 3', 212, 362, main, 0.7], ['primary bedroom', 760, 250, main, 1.2], ['primary bath', 795, 292, main, 0.5],
    ['deck', 606, 108, main, 1, 1.5], ['garage', 300, 620, front, 1],
    ['stair foot', 390, 100, 0, 2], ['family room', 480, 340, 0, 1.6], ['pub', 497, 452, 0, 1, 1.4], ['lower hall', 325, 340, 0, 1.2],
    ['office', 240, 350, 0, 0.8], ['bedroom 5', 225, 110, 0, 0.7], ['bedroom 4', 760, 225, 0, 0.8], ['archive', 830, 500, 0, 3, 1.6], ['storage', 670, 440, 0, 1.5], ['patio', 560, 60, 0, 1, 1.3],
  ].map(([name, x, z, elevation, weight, dwell = 1]) => ({ name, position: point(x, z), elevation, weight, dwell })),
};

const lights = {
  flush: { size: [0.42, 0.08, 0.42], color: 0xffe0ad, strength: 0.85 },
  recessed: { size: [0.19, 0.045, 0.19], color: 0xffeac8, strength: 0.9 },
  strip: { size: [0.85, 0.07, 0.2], color: 0xf2f3ff, strength: 0.95 },
  porch: { size: [0.2, 0.28, 0.15], color: 0xffcb85, strength: 0.65 },
  lamp: { color: 0xffc378, strength: 0.55 },
  vanity: { color: 0xffe6c8, strength: 0.72 },
};
const porch = (x, z, elevation) => ({ kind: 'porch', position: [point(x, z)[0], elevation + 2.1, point(x, z)[1]], elevation });
newhaven.fixtures = [
  ...defaultRoomLights(newhaven).map(fixture => ({ ...fixture, kind: /KITCHEN|GREAT|FAMILY|PUB|HALL|FOYER|BREAKFAST/.test(fixture.room.name) ? 'recessed' : /GARAGE$|STORAGE|UTILITY|OFFICE/.test(fixture.room.name) ? 'strip' : 'flush' })),
  ...props.filter(prop => ['nightstand', 'endTable', 'vanity'].includes(prop.kind)).flatMap(prop => furnitureBoxes(prop).filter(part => part.fixture)
    .map(part => ({ kind: part.fixture, position: part.center, size: part.size, elevation: prop.elevation ?? 0, mountedOnFurniture: true }))),
  porch(640, 497, main), porch(496, 90, main), porch(511, 85, 0),
].map((fixture, index) => ({ ...lights[fixture.kind], ...fixture, id: `newhaven-light-${index + 1}`, circuit: 'building' }));
