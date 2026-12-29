// An invented lake neighborhood. No real place was traced for it.
// See docs/NEIGHBORHOOD_PLAN.md. After a change run `npm run neighborhood-map` to redraw the picture.
//
// Metres. x runs east and z runs south, so north is up and -z, as on a building's plan. A lot's yaw
// is how far its building is turned: 0 faces its front south, Math.PI faces it north.
import { smooth, fillLots } from './layout.js';

const width = 7.2;
// The straight part of Shore Road runs exactly east-west. Every house along it is square to every
// other, so walls there still run along x or z.
const shoreRoad = 10.46, shore = -40;

const roads = [
  { id: 'shore-road', name: 'Shore Road', width, points: [
    ...smooth([[-350, 44], [-300, 28], [-255, 14], [-225, shoreRoad]]),
    ...smooth([[10, shoreRoad], [46, 22], [70, 58], [80, 112], [86, 172], [96, 235], [92, 310], [72, 390]])] },
  { id: 'hill-street', name: 'Hill Street', width, points: smooth([[-34, shoreRoad], [-34, 72], [-46, 122], [-82, 168], [-140, 200], [-210, 216], [-280, 214], [-350, 196]]) },
  { id: 'mill-lane', name: 'Mill Lane', width, court: 11, points: smooth([[-82, 168], [-52, 216], [-24, 246], [8, 254]]) },
  { id: 'north-road', name: 'North Road', width, points: smooth([[-350, -262], [-270, -276], [-180, -268], [-98, -246], [-20, -276], [60, -318], [150, -326], [232, -294], [296, -222], [326, -120], [350, -84]]) },
  { id: 'point-lane', name: 'Point Lane', width, court: 11, points: [[-98, -246], [-98, -137]] },
  { id: 'boat-lane', name: 'Boathouse Lane', width, court: 11, points: smooth([[326, -120], [334, -50], [336, 30], [330, 96]]) },
];

// Going round from the west end: a small basin, the Point and the narrows beside it, then the broad
// main water, which runs on south.
const water = [
  { id: 'lake', name: 'Larkwater', kind: 'lake', points: smooth([[-215, shore], [-258, -48], [-292, -78], [-302, -120], [-284, -168], [-240, -198], [-190, -188], [-156, -146], [-136, -98], [-122, -80], [-98, -76], [-74, -80], [-58, -100],
      [-42, -146], [-6, -200], [56, -248], [136, -262], [204, -230], [252, -166], [276, -86], [286, 0], [290, 84], [284, 164], [256, 226], [214, 250], [174, 226], [150, 172], [136, 112], [124, 54], [98, 4], [62, -28], [10, shore]]) },
];
const islands = [{ id: 'heron', name: 'Heron Island', points: smooth([[146, -96], [176, -110], [204, -90], [200, -58], [170, -42], [144, -62]], true) }];
const woods = [
  { id: 'quarry-wood', points: smooth([[-330, 80], [-240, 66], [-150, 70], [-92, 96], [-130, 142], [-220, 160], [-320, 150]], true) },
  { id: 'south-wood', points: smooth([[-300, 290], [-180, 280], [-80, 310], [0, 330], [50, 376], [-120, 380], [-310, 376]], true) },
  { id: 'east-wood', points: smooth([[316, 150], [340, 170], [342, 300], [300, 370], [200, 376], [180, 310], [262, 296], [314, 220]], true) },
];

// Lots chosen by hand. The rest are filled in along the streets.
const chosen = [
  { id: 'harlow', position: [-98, 0, shoreRoad - 25.46], yaw: 0, size: [36, 43], offset: -2.6, building: 'harlow', house: [23.5, 19], houseOffset: [0, -1] },
  // Across the narrows from Harlow, turned half round: its back is to the lake too.
  { id: 'fenwick', position: [-98, 0.54, -109.5], yaw: Math.PI, size: [36, 43], offset: -6.4, building: 'fenwick', house: [21.4, 19.8], houseOffset: [0, -1] },
  { id: 'over-the-road', position: [-98, 0, shoreRoad + 25], yaw: Math.PI, size: [30, 36], offset: 0, support: true, house: [18, 13] },
];

export const lakeside = {
  version: 1, id: 'lakeside', name: 'Larkwater',
  bounds: { minX: -350, maxX: 350, minZ: -390, maxZ: 390 },
  levels: { street: 3.2, water: 0 },
  roads, water, islands, woods,
  lots: fillLots({ roads, water, chosen, bounds: { minX: -350, maxX: 350, minZ: -390, maxZ: 390 } }),
  arrivals: [
    { id: 'west', label: 'Shore Road, west end', position: [-300, 28] },
    { id: 'south', label: 'Shore Road, south end', position: [92, 310] },
    { id: 'hill', label: 'Hill Street', position: [-140, 200] },
    { id: 'north', label: 'North Road', position: [150, -326] },
    { id: 'boathouse', label: 'Boathouse Lane', position: [336, 30] },
  ],
};
