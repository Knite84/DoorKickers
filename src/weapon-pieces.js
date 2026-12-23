// Pieces the first-person firearms share: magazines, sights, fore-ends, muzzle devices,
// AR receivers, grips, stocks, scopes and bipods. Plain data in millimetres from the bore
// line, like src/weapon-parts.js; src/weapon-models.js puts the guns together from these.
import { BORE, mats, block, rod, slab, bar, plate, lathe, limb, picatinny, slots, hollow, pin, partBounds } from './weapon-parts.js';

const { black, gunmetal, steel, bright, polymer, rubber, hole, glass, brass } = mats;
export const inch = 25.4;
export const both = make => [-1, 1].flatMap(make);
export const magazine = { moves: 'magazine' };

// ---- Shared pieces -------------------------------------------------------------------------

// A box magazine as a bent band: straight for `straight` mm, then curving forward at radius `bend`.
export function boxMagazine({ z, top, length, depth, width, straight = length, bend = 300, lean = 0, mat = polymer, ribs = 0, base = 5, foot = mat }) {
  const at = s => { let a = lean, zz = z, y = top, left = s; const step = 4; while (left > 0) { const d = Math.min(step, left); zz -= Math.sin(a) * d; y -= Math.cos(a) * d; if (s - left >= straight) a += d / bend; left -= d; } return [zz, y, a]; };
  const side = (s, f) => { const [zz, y, a] = at(s); return [zz - Math.cos(a) * f, y + Math.sin(a) * f]; };
  const stops = [0]; if (straight < length) for (let i = 0; i <= 7; i++) stops.push(straight + (length - straight) * i / 7); else stops.push(length);
  const band = (from, to, f) => { const list = stops.filter(s => s > from && s < to); return [from, ...list, to].map(s => side(s, f)); };
  const strip = (from, to, f, w, m, bevel) => slab(w, [...band(from, to, f), ...band(from, to, -f).reverse()], m, { ...magazine, bevel });
  const parts = [strip(0, length, depth / 2, width, mat, 2.2), strip(length, length + base, depth / 2 + 2, width + 3, foot, 1.5)];
  for (let i = 0; i < ribs; i++) { const s = length - 14 - i * 13; parts.push(strip(s, s + 5, depth / 2 - 5, width + 1.6, mat, 0.8)); }
  return parts;
}

// Flip-up iron sights standing on a rail `top` mm above the bore, sight line at `line`.
export const rearSight = (z, top, line) => [
  block([0, top + 3, z], [20, 7, 16], black), slab(12, [[z - 4, top + 5], [z - 4, top + 16], [z + 3, top + 16], [z + 5, top + 5]], black), slab(6, [[z - 3, top + 14], [z - 2.5, line - 7], [z + 1.5, line - 7], [z + 2.5, top + 14]], black),
  // The pivot, windage knob and bevelled aperture sit on the folding leaf.
  pin(-8, 8, top + 11, z, 3.5, steel, { detail: 'socket' }),
  pin(-9, 9, line - 10, z, 4.2, black, { detail: 'dial' }),
  pin(-9.4, -8.9, line - 10, z, 2.5, steel, { detail: 'socket' }),
  lathe([[z - 3, 5.2], [z - 3, 8.2], [z + 1.3, 8.2], [z + 2, 7.6], [z + 2, 5.9], [z + 1.3, 5.2], [z - 3, 5.2]], black, { y: line, sides: 22 }),
];
export const frontSight = (z, top, line) => [
  block([0, top + 3, z], [20, 7, 16], black), block([0, (top + line) / 2, z], [2.2, line - top, 2.6], steel, { bevel: 0.2 }),
  ...both(s => slab(2.6, [[z - 6, top + 4], [z - 4, line + 2, 2], [z + 3, line + 2, 2], [z + 6, top + 4]], black, { x: s * 8.5 })),
];

// A free-float fore-end from z0 (front) to z1 (rear): slotted panels over a dark core.
export function handguard(z0, z1, mat, { width = 40, top = 24, bottom = -21, rail = 31, slot = {}, sides = true, belly = true } = {}) {
  const w = width / 2, mid = 9, cut = opts => sides ? slots(z0 + 12, z1 - 14, 0, { ...slot, ...opts }) : [];
  return [
    bar(z0 + 3, z1, [[-w + 5, mid], [-9, top - 4], [9, top - 4], [w - 5, mid], [w - 5, -mid], [9, bottom + 5], [-9, bottom + 5], [-w + 5, -mid]], hole, { bevel: 0 }),
    bar(z1 - 4, z1, [[-w + 3, mid], [-10, top - 3], [10, top - 3], [w - 3, mid], [w - 3, -mid], [10, bottom + 3], [-10, bottom + 3], [-w + 3, -mid]], mat, { bevel: 0 }),
    bar(z0, z1, [[-w, mid], [-11, top], [11, top], [w, mid], [w - 3.5, mid], [9, top - 6], [-9, top - 6], [-w + 3.5, mid]], mat, { detail: 'guard' }),
    ...(rail ? [picatinny(z0, z1, rail, mat)] : []),
    ...both(s => pin(s * (w - 1), s * (w + 0.7), 0, z1 - 7, 3.6, gunmetal, { detail: 'socket' })),
    ...both(s => slab(3.2, [[z0, -mid], [z1, -mid], [z1, mid], [z0, mid]], mat, { x: s * (w - 1.6), bevel: 0, holes: cut() })),
    ...both(s => bar(z0, z1, [[s * w, -mid], [s * 12, bottom], [s * 8.5, bottom], [s * (w - 4), -mid]], mat)),
    plate(3.2, bottom + 1.6, [[z0, -12], [z1, -12], [z1, 12], [z0, 12]], mat, { bevel: 0, holes: belly ? cut() : [] }),
  ];
}

// Muzzle devices, from the end of the barrel at z forward; `length` to the tip.
export const muzzles = {
  // Open prongs behind a collar.
  prongs: (z, length, r = 11) => [
    lathe([[z + 12, 9], [z + 10, r], [z - length * 0.42, r], [z - length * 0.45, r - 1.5], [z - length * 0.45, 4.5]], steel),
    lathe([[z - length * 0.4, 4.5], [z - length * 0.4, 0]], hole),
    ...[0, 1, 2].flatMap(i => { const a = Math.PI / 6 + i * Math.PI * 2 / 3; return [block([Math.cos(a) * (r - 2.2), Math.sin(a) * (r - 2.2), z - length * 0.7], [4, r * 1.25, length * 0.6], steel, { rotation: [0, 0, a] })]; }),
  ],
  birdcage: (z, length, r = 11) => [...hollow(z - length, z + 6, r, 5, steel), ...[0, 1, 2, 3, 4].map(i => { const a = -0.3 + i * 0.94; return block([Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93, z - length * 0.5], [2, 3, length * 0.5], hole, { rotation: [0, 0, a], bevel: 0 }); })],
  // A cone that flares towards the front.
  flared: (z, length, r = 17) => [lathe([[z + 6, 10], [z, 11], [z - length * 0.25, 11], [z - length * 0.8, r], [z - length + 1, r], [z - length, r - 1], [z - length, r - 5], [z - length * 0.6, 5]], steel), lathe([[z - length * 0.6, 5], [z - length * 0.58, 0]], hole)],
  // A taper-seated muzzle brake: a smooth bulb with side ports.
  ported: (z, length, r = 13) => [
    lathe([[z + 6, 9], [z + 2, r - 2], [z - 4, r], [z - length + 5, r], [z - length + 1, r - 2], [z - length, r - 4], [z - length, 5], [z - length + 5, 5]], steel), lathe([[z - length + 5, 5], [z - length + 5.2, 0]], hole),
    ...both(s => [0.32, 0.62].map(t => block([s * (r - 0.6), 1, z - length * t], [3, r * 0.95, length * 0.17], hole, { bevel: 0 }))),
  ],
};
// A suppressor over the muzzle: from `z` (the muzzle) forward by `length`.
export const can = (z, length, r, mat = black, back = 14) => [
  lathe([[z + back, r - 6], [z + back - 3, r - 2.5], [z + back - 12, r - 2.5], [z + back - 14, r], [z - length + 14, r], [z - length + 12, r - 0.9], [z - length + 9, r - 0.9], [z - length + 8, r], [z - length + 1, r], [z - length, r - 1.2], [z - length, 5.5], [z - length + 6, 5.5]], mat, { role: 'suppressor', sides: 24, detail: 'can' }),
  lathe([[z - length + 5.8, 5.5], [z - length + 6, 0]], hole, { role: 'suppressor', sides: 12 }),
];

// ---- AR-pattern rifles ---------------------------------------------------------------------
// Real proportions: the bolt face 91 mm ahead of the trigger, buffer tube on the bore line,
// sights 66 mm above it. `big` is the 7.62-size receiver.
export function arReceiver({ body, upper = body, big = false, front, rear = 130, wide = 0 }) {
  const w = (big ? 33 : 30) + wide, z0 = front, wellRear = 6, wellFront = big ? -92 : -66, wellDepth = big ? -70 : -71;
  return [
    // Upper: round-shouldered, with rail, charging handle, port, deflector and forward assist.
    slab(w, [[z0, -14], [z0, 17], [z0 + 5, 25], [rear, 25], [rear, -4], [rear - 7, -14]], upper, { bevel: 6, steps: 2, corner: 1, detail: 'receiver' }),
    picatinny(z0, rear, 31, upper),
    plate(5, 19, [[rear - 4, -9], [rear + 5, -21, 3], [rear + 12, -20, 3], [rear + 10, 20, 3], [rear + 3, 21, 3], [rear - 4, 9]], black),
    slab(1.4, [[z0 + 24, -9], [18, -9], [18, 9], [z0 + 24, 9]], hole, { x: w / 2, bevel: 0.4 }), block([w / 2 + 0.4, 2, (z0 + 34) / 2], [1.4, 12, 44], bright),
    block([w / 2 + 1, -11.5, (z0 + 42) / 2], [2, 4, 18 - z0 - 28], black), slab(8, [[20, -6], [34, -8], [30, 12], [21, 9]], upper, { x: w / 2 + 1, bevel: 2 }),
    { ...rod(72, 98, 6, black, { x: w / 2 + 4, y: 8 }), rotation: [0, -0.35, 0] },
    // Lower: fire-control pocket with the trigger guard as one outline, then the wider well.
    slab(23 + wide, [[0, -13], [rear - 9, -13], [rear - 9, 16, 4], [rear + 2, 16, 5], [rear + 2, -16], [rear - 4, -30, 4], [114, -39], [62, -41], [64, -58, 3], [60, -63, 3], [2, -61]], body, { bevel: 1.6, holes: [[[10, -41, 3], [56, -43, 6], [58, -56, 5], [12, -56, 5]]] }),
    slab(32 + wide, [[wellFront, -14], [wellRear, -14], [wellRear + 2, -40], [wellRear - 2, wellDepth + 4, 2], [wellFront - 1, wellDepth - 2, 2], [wellFront + 1, -40]], body, { bevel: 2.4, detail: 'well' }),
    lathe([[rear - 8, 15], [rear - 8, 18], [rear + 4, 18], [rear + 4, 14]], body),
    slab(5, [[38, -38], [44, -38], [43, -46], [39, -55, 2], [34, -54, 2], [38, -46]], steel),
    // Raised reinforcement and a stepped magazine well lip.
    ...both(s => [
      slab(2.6, [[wellFront + 1, wellDepth + 1], [wellRear - 1, wellDepth + 5], [wellRear - 2, wellDepth + 10], [wellFront + 1, wellDepth + 7]], body, { x: s * (16 + wide / 2), bevel: 0.86 }),
    ]),
    slab(3, [[z0 + 7, 3], [rear - 24, 3], [rear - 15, 10], [z0 + 7, 10]], upper, { x: 1 - w / 2, bevel: 1.3 }),
    block([-17 - wide / 2, -30, 5], [4, 16, 9], gunmetal, { bevel: 1.1 }),
    ...Array.from({ length: 4 }, (_, i) => block([-19 - wide / 2, -35 + 3.3 * i, 5], [1.1, 1.3, 8], black, { bevel: 0 })),
    // Left side controls, and pins.
    pin(-w / 2 + 2, -w / 2 - 1.5, -27, 74, 5, black), slab(3, [[72, -25], [76, -24], [60, -18, 2], [57, -22, 2]], black, { x: -w / 2 + 0.6 }),
    slab(3, [[2, -14], [9, -14], [8, -36], [-4, -38], [-5, -26], [2, -25]], black, { x: -w / 2 - 1.2, bevel: 0.6 }),
    ...both(s => [pin(s * (w / 2 - 4), s * (w / 2 - 1.6), -20, rear - 14, 3.6, steel), pin(s * 11, s * 17.4, -20, wellFront + 8, 3.6, steel)]), pin(-12.4, 12.4, -30, 46, 2.4, steel), pin(16, 18, -34, 4, 4.5, black), pin(-12.1 - wide / 2, 12.1 + wide / 2, -26, 25, 2.65, gunmetal, { detail: 'socket' }),
  ];
}
export const arGrip = (mat = polymer) => [
  slab(28, [[61, -40], [118, -38, 3], [121, -45, 4], [113, -56, 8], [124, -84, 20], [143, -126, 5], [138, -134, 3], [102, -147, 5], [82, -98, 14], [78, -84, 6], [66, -60, 8]], mat, { bevel: 8, steps: 3, detail: 'grip' }),
  ...[0, 1, 2, 3, 4].map(i => block([0, -78 - i * 11, 104 + i * 4.6], [28.6, 5, 24], mat, { rotation: [-0.4, 0, 0], bevel: 1 })),
];
export const arHold = { size: [28, 46, 10], top: [0, -52, 88], rake: 0.39, rest: [[23, -42, 46], [20, -37, 20]] };
export const bufferTube = (z0, z1, mat = black) => [rod(z0, z1, 14.6, mat), lathe([[z0, 14], [z0, 18.5], [z0 + 7, 18.5], [z0 + 7, 14]], steel, { sides: 10 }), slab(9, [[z0 + 6, -18], [z1, -18], [z1, -8], [z0 + 6, -8]], mat)];
export const stanag = o => boxMagazine({ z: -30, top: -34, length: 158, straight: 78, bend: 260, depth: 61, width: 23, ribs: 4, ...o });

// Butt stocks for the buffer tube; `end` is the back of the butt pad.
export const stocks = {
  none: () => [],
  // Two round storage tubes beside the buffer tube and a triangular web below.
  sopmod: (end, mat) => [
    slab(30, [[end - 158, 17, 4], [end - 6, 18, 3], [end - 6, -106, 4], [end - 22, -106, 10], [end - 62, -46, 24], [end - 112, -30, 12], [end - 128, -34, 4], [end - 160, -28, 5]], mat, { bevel: 4, steps: 2, holes: [[[end - 84, -28, 4], [end - 24, -28, 5], [end - 24, -74, 5], [end - 54, -36, 8]]] }),
    ...both(s => limb([[s * 17, -3, end - 156, 8, 10], [s * 19, -3, end - 146, 11.5, 14], [s * 19, -3, end - 8, 11.5, 14]], mat, { sides: 12 })),
    slab(33, [[end - 7, 19, 3], [end, 16, 5], [end, -104, 5], [end - 9, -108, 3]], rubber, { bevel: 2 }),
  ],
  // Lighter open stock with a sloping lower strut.
  open: (end, mat) => [
    slab(34, [[end - 150, 19, 5], [end - 6, 19, 3], [end - 6, -98, 4], [end - 20, -98, 8], [end - 66, -34, 20], [end - 124, -26, 6], [end - 138, -34, 4], [end - 152, -22, 4]], mat, { bevel: 5, steps: 2, holes: [[[end - 74, -17, 4], [end - 20, -17, 4], [end - 20, -76, 4], [end - 48, -36, 10]]] }),
    slab(36, [[end - 7, 20, 3], [end, 17, 4], [end, -96, 4], [end - 8, -100, 3]], rubber, { bevel: 2 }),
  ],
  // Deep, slab-sided stock with a straight lower edge and a curved butt plate.
  slim: (end, mat) => [
    slab(38, [[end - 172, 20, 6], [end - 8, 20, 3], [end - 4, -34], [end - 10, -100, 4], [end - 34, -102, 8], [end - 58, -62, 12], [end - 150, -34, 8], [end - 174, -20, 6]], mat, { bevel: 5, steps: 2 }),
    ...both(s => slab(1.6, [[end - 140, 4], [end - 40, 4], [end - 40, -14], [end - 60, -30], [end - 136, -14]], hole, { x: s * 18.6, bevel: 0.4 })),
    slab(36, [[end - 9, 22, 3], [end - 2, 20, 4], [end, -34], [end - 6, -100, 4], [end - 14, -106, 3], [end - 8, -34]], rubber, { bevel: 2 }),
  ],
  // Fixed rifle stock: straight comb, long triangular belly down to the toe.
  fixed: (end, mat, from = 130) => [
    slab(40, [[from, 17, 4], [end - 6, 14, 2], [end - 3, -108, 3], [end - 24, -108, 8], [end - 120, -56, 30], [from + 50, -34, 12], [from + 4, -32, 4]], mat, { bevel: 6, steps: 2 }),
    slab(34, [[from + 88, 15, 3], [end - 58, 15, 3], [end - 64, 30, 6], [from + 96, 30, 6]], mat, { bevel: 6, steps: 2 }),
    slab(40, [[end - 7, 18, 3], [end, 15, 4], [end, -108, 4], [end - 8, -112, 3]], rubber, { bevel: 2 }),
  ],
  // Two rods from the receiver to a short, stubby butt.
  rods: (end, mat, from = 128) => [
    ...both(s => rod(from - 30, end - 16, 4.6, steel, { x: s * 17, y: 3 })), slab(30, [[from, 17, 3], [from + 14, 14, 3], [from + 14, -16, 3], [from, -26, 3]], mat, { bevel: 3 }),
    slab(44, [[end - 34, 14, 5], [end - 5, 18, 3], [end - 5, -92, 5], [end - 20, -92, 8], [end - 28, -30, 14], [end - 36, -14, 5]], mat, { bevel: 5, steps: 2, holes: [[[end - 23, -26, 3], [end - 13, -26, 3], [end - 13, -78, 3], [end - 18, -78, 2]]] }),
    slab(40, [[end - 6, 19, 3], [end, 16, 4], [end, -90, 4], [end - 7, -95, 3]], rubber, { bevel: 2 }),
  ],
  // Side-folding frame: a hinge, a thin upper strut and a brace down to a slim butt plate.
  frame: (end, mat, from = 130, { drop = -92, width = 20 } = {}) => [
    slab(30, [[from - 2, 24, 3], [from + 16, 18, 4], [from + 16, -18, 4], [from - 2, -26, 3]], mat, { bevel: 3 }), rod(from + 2, from + 14, 8, steel, { x: -17, y: 2 }),
    slab(width, [[from + 12, 14, 3], [end - 6, 16, 3], [end - 4, drop, 3], [end - 18, drop, 5], [end - 40, -26, 22], [from + 40, -10, 14], [from + 12, -14, 3]], mat, { bevel: 4, steps: 2, holes: [[[from + 44, 6, 4], [end - 20, 7, 5], [end - 20, -14, 6], [end - 40, -12, 10], [from + 48, -2, 3]]] }),
    slab(32, [[end - 9, 20, 3], [end, 16, 4], [end, drop + 2, 4], [end - 9, drop - 5, 3]], rubber, { bevel: 2.4 }),
  ],
  // Folding precision stock: deep skeleton with a raised cheekpiece and adjustable butt.
  precision: (end, mat, from = 130, { cheek = 34, drop = -98 } = {}) => [
    slab(34, [[from - 2, 22, 3], [from + 18, 16, 4], [from + 18, -34, 4], [from - 2, -34, 3]], mat, { bevel: 3 }), rod(from + 2, from + 16, 9, steel, { x: -19, y: -4 }),
    slab(26, [[from + 14, 12, 4], [end - 30, 12, 4], [end - 28, drop + 4, 4], [end - 52, drop, 6], [end - 78, drop + 34, 12], [from + 60, -36, 14], [from + 14, -30, 4]], mat, { bevel: 4, steps: 2, holes: [[[from + 46, -4, 5], [end - 46, -4, 5], [end - 46, drop + 26, 6], [end - 72, drop + 48, 10], [from + 60, -22, 8]]] }),
    slab(34, [[from + 52, cheek - 14, 4], [from + 60, cheek, 5], [end - 54, cheek, 6], [end - 46, cheek - 14, 4]], polymer, { bevel: 6, steps: 2 }), ...[from + 76, end - 72].map(z => rod(z - 4, z + 4, 6, steel, { y: cheek - 18 })),
    ...[2, drop + 28].map(y => rod(end - 34, end - 14, 5, steel, { y })),
    slab(36, [[end - 20, 20, 4], [end - 7, 20, 4], [end - 7, drop, 4], [end - 20, drop + 2, 4]], mat, { bevel: 3 }), slab(38, [[end - 8, 24, 4], [end, 20, 5], [end, drop, 6], [end - 8, drop - 6, 4]], rubber, { bevel: 2.4 }),
  ],
};

// A vertical post: a rod standing up from y0 to y1.
export const post = (x, y0, y1, z, radius, mat, o = {}) => ({ ...rod(z - (y1 - y0) / 2, z + (y1 - y0) / 2, radius, mat, { x, y: (y0 + y1) / 2, ...o }), rotation: [Math.PI / 2, 0, 0] });
// Scopes on two rings, `y` the axis above the bore. Returns { parts, front }.
export function scope({ y, rail = 31, rear = 88, big = false }) {
  const mat = black, length = big ? 350 : 262, tube = big ? 17 : 15, front = rear - length, turret = rear - (big ? 168 : 128);
  const bell = big ? [[front + 118, tube], [front + 74, 27], [front + 70, 31], [front, 31], [front, 28], [front + 5, 27.5]] : [[front + 34, tube], [front + 30, 16.5], [front, 16.5], [front, 14.5], [front + 4, 14]];
  return { front, parts: [
    lathe([[rear - 5, 17], [rear, 18.5], [rear, 21], [rear - 34, 21.5], [rear - 36, 19.5], [rear - 58, 20], [rear - 62, 19], [rear - 76, tube], ...bell], mat, { y, sides: 24, detail: 'scope' }),
    lathe([[rear - 4.8, 17.2], [rear - 5, 0]], glass, { y, sides: 18 }), { ...lathe([[front + 5, big ? 27.6 : 14.2], [front + 5.2, 0]], glass, { y, sides: 20 }) },
    lathe([[turret + 24, tube], [turret + 20, tube + 5], [turret - 20, tube + 5], [turret - 24, tube]], mat, { y, sides: 18 }),
    post(0, y + tube, y + tube + 17, turret, big ? 13 : 9.5, mat), post(0, y + tube + 13, y + tube + 18, turret, big ? 13.6 : 10.2, gunmetal, { sides: 14, detail: 'dial' }),
    pin(tube, tube + 18, y, turret, big ? 11.5 : 9.5, mat), pin(-tube - 15, -tube, y, turret, big ? 11.5 : 8, mat, { detail: 'dial' }),
    pin(-tube - 16, -tube - 14, y, turret, 5.9, gunmetal, { detail: 'socket' }),
    lathe([[rear - 2.6, 17.8], [rear - 2.6, 16.6], [rear - 4, 16.6], [rear - 4, 17.8], [rear - 2.6, 17.8]], black, { y, sides: 24 }),,
    ...[rear - 88, front + (big ? 130 : 66)].flatMap(z => [lathe([[z + 9, tube], [z + 9, tube + 4.5], [z - 9, tube + 4.5], [z - 9, tube]], gunmetal, { y }), slab(18, [[z + 10, rail + 1], [z + 8, y - tube + 1], [z - 8, y - tube + 1], [z - 10, rail + 1]], gunmetal, { bevel: 1.4 }), ...both(s => [block([s * (tube + 3), y, z], [9, 9, 16], gunmetal),
      pin(s * (tube + 7), s * (tube + 8), y, z, 3.1, black, { detail: 'socket' })])]),
    block([0, rail + 3, rear - 88 - (rear - 88 - front - (big ? 130 : 66)) / 2], [25, 7, rear - 88 - front - (big ? 130 : 66) + 22], gunmetal),
  ] };
}
// A bipod folded forward under the fore-end: hinge at z, legs `length` long.
export const bipod = (z, y, length = 190, mat = black) => [
  block([0, y + 3, z], [30, 12, 34], mat, { bevel: 2 }), ...both(s => pin(s * 10, s * 24, y - 4, z - 6, 8, mat)),
  ...both(s => [rod(z - length * 0.62, z - 4, 6.6, mat, { x: s * 19, y: y - 6 }), rod(z - length, z - length * 0.6, 4.6, steel, { x: s * 19, y: y - 6 }), rod(z - length - 14, z - length + 6, 7.4, rubber, { x: s * 19, y: y - 6 })]),
];

// Finishes a model: millimetre facts to metres, and the length without a suppressor.
export function finish({ muzzle, sight: [sy, sz], port, casing, can: canLength = 0, parts, rake = 0, hinge }) {
  const list = parts.flat(Infinity), ends = list.filter(p => !p.role && (!p.moves || p.moves === 'rotor')).map(partBounds);
  // How far the support hand travels to take hold of the magazine from below.
  const around = keep => { const all = list.filter(keep).map(partBounds); return all.length ? [0, 1, 2].map(i => [Math.min(...all.map(b => b.min[i])), Math.max(...all.map(b => b.max[i]))]) : null; };
  const mag = around(p => p.moves === 'magazine'), glove = around(p => p.moves === 'support' && p.finish === 'glove'), middle = ([lo, hi]) => (lo + hi) / 2;
  const metres = ([x, y, z]) => [x / 1000, BORE + y / 1000, z / 1000];
  const knob = around(p => p.moves === 'bolt' && p.shape === 'turned' && p.position[0] > 0.03);
  return {
    muzzle: metres([0, 0, muzzle]), sight: metres([0, sy, sz]), port: metres(port), casing: [casing[0] / 1000, casing[1] / 1000, casing[2] ?? brass[0]],
    // Local pivots for a reload. The support hand and the magazine pivot
    // about the same point while they are travelling together.
    seat: mag ? [middle(mag[0]), mag[1][0], middle(mag[2])] : null,
    rake, hinge: hinge && metres(hinge),
    knob: knob?.map(middle),
    carry: mag && glove ? [middle(mag[0]) - middle(glove[0]), mag[1][0] - middle(glove[1]), middle(mag[2]) - middle(glove[2])] : [0, 0, 0],
    suppressorLength: canLength / 1000, length: Math.max(...ends.map(b => b.max[2])) - Math.min(...ends.map(b => b.min[2])), parts: list.map(p => p.role === 'hand' ? p : { ...p, firearm: true }),
  };
}

