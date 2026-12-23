// First-person firearm models as data. No Three.js here, so the shapes can be tested;
// src/weapon-mesh.js turns the parts into merged meshes and src/weapon-view.js shows them.
//
// Coordinates are explained in src/weapon-parts.js: written in millimetres from the bore
// line, kept in metres in the weapon's own frame, +x right, +y up, -z forward (the way the
// barrel points). The trigger of a long gun sits near z = +40, the back of a pistol's slide
// at +45. `role` marks parts the scene shows or hides: 'suppressor' (only when fitted) and
// 'hand' (glove and sleeve). `moves` marks parts that are animated (weapon-handling.js):
// 'magazine' (drops and returns on reload), 'bolt' and 'pump' (cycle after a shot),
// 'support' (the front hand), 'slide' (self-loading pistols), 'rotor' (spins), 'cover' (feed cover).
// `muzzle` is where the flash appears with no suppressor fitted. `sight` is the point that
// sits on the crosshair when aiming down the sights. `port` is where spent casings leave
// the gun, `casing` their [radius, length, colour], and `length` the whole gun from end to
// end. No markings, names or logos. Overall lengths are published ones unless noted.
import { defaultPistol } from './kit.js';
import { mats, tint, block, rod, slab, bar, plate, lathe, limb, picatinny, slots, hollow, curve, pin } from './weapon-parts.js';
import { inch, both, magazine, boxMagazine, rearSight, frontSight, handguard, muzzles, can, arReceiver, arGrip, arHold, bufferTube, stanag, stocks, post, scope, bipod, finish } from './weapon-pieces.js';
import { gripHand, foreHand, pistolSupport, postHand } from './weapon-hands.js';

const { black, gunmetal, steel, bright, polymer, rubber, hole, brass } = mats;
const tan = tint(0xa08a66), tanPolymer = tint(0xa08c69, 'polymer'), earth = tint(0x8a7752), olive = tint(0x565c4a);
const firing = gripHand(arHold);
const bolt = { moves: 'bolt' }, pump = { moves: 'pump' }, rotor = { moves: 'rotor' };

// ---- Rifles and semi-automatic DMRs on the AR pattern --------------------------------------
// `face` is the bolt face (barrels are measured from it), `end` the back of the butt.
function arRifle({ big = false, body = black, furniture = polymer, stock, end, barrel, barrelRadius = 9, guard, device, deviceLength, irons = true, optic, canRadius = 19, canLength = 170, casing, mag, support, extra = [], sightY = 66, tube = true, grip = furniture, integral = false }) {
  const face = big ? -72 : -50, front = big ? -94 : -68, barrelEnd = face - barrel * inch, muzzle = integral ? integral : barrelEnd - deviceLength, railEnd = guard.front;
  const glassware = optic && scope({ y: 31 + 37, ...optic });
  return finish({ muzzle, sight: glassware ? [31 + 37, glassware.front] : [sightY, railEnd + 22], port: [18, 2, big ? -30 : -18], casing, can: integral ? 0 : canLength, parts: [
    arReceiver({ body, front, big }), arGrip(grip), tube ? bufferTube(132, Math.min(end - 60, 330)) : [], stocks[stock](end, furniture), mag ?? stanag(),
    handguard(railEnd, front - 1, guard.mat ?? body, guard), integral ? [] : [rod(railEnd + 6, barrelEnd - 2, barrelRadius, steel), muzzles[device](barrelEnd, deviceLength, guard.deviceRadius), can(muzzle, canLength, canRadius)],
    glassware ? glassware.parts : irons ? [rearSight(104, 31, sightY), frontSight(railEnd + 22, 31, sightY)] : [], extra,
    firing, foreHand({ size: [guard.width ?? 40, 46, 12], at: [0, 2, support ?? Math.max(-270, railEnd + 70)] }),
  ] });
}
const bigMagazine = o => boxMagazine({ z: -47, top: -34, length: 118, depth: 82, width: 27, lean: 0.05, ribs: 3, ...o });
const quiet = tint(0x3d4245);

const rifles = {
  // Long slim rail in desert tan reaching almost to the muzzle, everything else black.
  m4urgi: () => arRifle({ barrel: 14.5, guard: { front: -411, mat: tan }, device: 'prongs', deviceLength: 36, stock: 'sopmod', end: 380, casing: [4.5, 45] }),
  // Short, deep quad rail, then bare barrel with a gas block; drum rear sight; steel magazine.
  hk416: () => { const body = tint(0x3d4142), railEnd = -297; return arRifle({
    barrel: 14.5, body, guard: { front: railEnd, width: 42, top: 25, bottom: -25, sides: false }, device: 'birdcage', deviceLength: 36, stock: 'slim', end: 408, casing: [4.5, 45], support: -205, irons: false,
    mag: stanag({ mat: tint(0x565c5e, 'metal'), ribs: 0, length: 150, straight: 60, bend: 250, base: 4 }),
    extra: [
      picatinny(railEnd, -69, -33, body, { down: true, height: 9 }), ...both(s => Array.from({ length: 21 }, (_, i) => block([s * 23, 0, railEnd + 14 + i * 10], [6, 19, 5.4], body, { bevel: 0.4 }))),
      slab(24, [[railEnd - 34, 14, 3], [railEnd, 18, 3], [railEnd, -16, 4], [railEnd - 30, -18, 4]], black, { bevel: 3 }), slab(8, [[railEnd - 60, -4], [railEnd - 34, -4], [railEnd - 34, -20, 3], [railEnd - 48, -20, 3]], black),
      lathe([[railEnd - 34, 9], [railEnd - 36, 11], [railEnd - 78, 11], [railEnd - 80, 9]], steel),
      block([0, 36, 104], [22, 10, 22], black), ...both(s => slab(3, [[92, 34], [116, 34], [112, 52, 3], [96, 52, 3]], black, { x: s * 13 })), lathe([[95, 5], [95, 9], [97, 11.5], [111, 11.5], [113, 9], [113, 5], [95, 5]], black, { y: 66, sides: 16 }), block([0, 48, 104], [10, 18, 12], black),
      frontSight(railEnd + 18, 31, 66),
    ] }); },
  // Tiny: a barrel barely past the short rail, no buffer tube, thin folding stock.
  rattler: () => { const body = tint(0x4d5254); return arRifle({
    barrel: 5.5, body, guard: { front: -186, width: 42, top: 25, bottom: -24, slot: { length: 24, pitch: 34 } }, device: 'birdcage', deviceLength: 34, stock: 'frame', end: 371, tube: false, casing: [4.5, 35], support: -132,
    extra: [slab(33, [[126, 31, 2], [150, 31, 4], [150, -14, 6], [126, -14]], body, { bevel: 4 }), slab(3, [[-10, 6], [24, 6], [24, 11], [-10, 11]], steel, { x: -17 })] }); },
  // Slim grey rail with small round vents, bare barrel and a big flared flash hider.
  n4: () => { const grey = tint(0x5b636b); return arRifle({
    barrel: 16, body: grey, guard: { front: -400, width: 35, top: 24, bottom: -15, slot: { length: 9, height: 9, pitch: 19 } }, device: 'flared', deviceLength: 62, stock: 'open', end: 372, casing: [4.5, 45], barrelRadius: 8.5 }); },
  // Pale grey 7.62-size receiver with tan furniture, straight deep magazine, fat brake.
  boombox: () => { const grey = tint(0x85888a); return arRifle({
    big: true, barrel: 12, body: grey, furniture: tanPolymer, guard: { front: -306, width: 40, top: 24, bottom: -20 }, device: 'ported', deviceLength: 44, stock: 'rods', end: 376, tube: false, casing: [5.5, 45], mag: bigMagazine({ mat: tanPolymer }), barrelRadius: 10, support: -205 }); },
  // Pale grey and tan like its big brother, but a fat suppressor makes up the front half.
  honeybadger: () => { const grey = tint(0x85888a), end = -400; return arRifle({
    barrel: 7, integral: end, body: grey, furniture: tanPolymer, guard: { front: -212, width: 38, top: 24, bottom: -20 }, stock: 'rods', end: 366, tube: false, casing: [4.5, 35], mag: stanag({ mat: tanPolymer }), support: -140,
    extra: [lathe([[-196, 12], [-200, 17], [-214, 17], [-216, 19.5], [end + 24, 19.5], [end + 22, 18.4], [end + 16, 18.4], [end + 14, 19.5], [end + 2, 19.5], [end, 18], [end, 5.5], [end + 6, 5.5]], quiet, { sides: 24 }), lathe([[end + 5.8, 5.5], [end + 6, 0]], hole)] }); },
};

const lpvo = { big: false }, dmrCan = { canRadius: 22, canLength: 220 };
const arDmrs = {
  // Greenish tan with a black stock and grip, slim HK-style butt, long slotted rail.
  m110a1: () => arRifle({ big: true, barrel: 16.5, body: earth, furniture: polymer, guard: { front: -398, width: 44, top: 25, bottom: -25 }, device: 'birdcage', deviceLength: 48, stock: 'slim', end: 420, optic: lpvo, casing: [6, 70], mag: bigMagazine({ length: 122, base: 6 }), barrelRadius: 10, ...dmrCan, support: -290,
    extra: [slab(30, [[290, 19, 3], [392, 19, 3], [386, 36, 7], [298, 36, 7]], polymer, { bevel: 6, steps: 2 })] }),
  // Long bare barrel ahead of a round railed fore-end, solid rifle butt, dark olive.
  sr25: () => { const body = tint(0x4c5046), railEnd = -372; return arRifle({ big: true, barrel: 20, body, furniture: tint(0x43473f, 'polymer'), guard: { front: railEnd, width: 44, top: 25, bottom: -25, sides: false, belly: false }, device: 'birdcage', deviceLength: 42, stock: 'fixed', end: 407, tube: false, optic: lpvo, casing: [6, 70], mag: bigMagazine({ length: 112, mat: tint(0x3c4144, 'steel'), ribs: 0 }), barrelRadius: 10.5, ...dmrCan, support: -290,
    extra: [picatinny(railEnd, -95, -33, body, { down: true, height: 9 }), ...both(s => Array.from({ length: 27 }, (_, i) => block([s * 24, 0, railEnd + 9 + i * 10], [6, 18, 5.4], body, { bevel: 0 }))), slab(24, [[railEnd - 30, 34, 3], [railEnd - 4, 30, 3], [railEnd - 4, -14, 4], [railEnd - 28, -14, 4]], black, { bevel: 3 }), frontSight(railEnd + 14, 31, 50).slice(0, 1)] }); },
  // All desert tan: very long rail close to the muzzle, ported brake, tube stock.
  mrggs: () => arRifle({ big: true, barrel: 18, body: tan, furniture: tanPolymer, grip: polymer, guard: { front: -468, width: 40, top: 24, bottom: -22, mat: tan }, device: 'ported', deviceLength: 58, stock: 'sopmod', end: 384, optic: lpvo, casing: [5.8, 60], mag: bigMagazine(), barrelRadius: 10, ...dmrCan, support: -320 }),
};
// SCAR pattern: one tall extruded upper the length of the fore-end over a moulded lower.
arDmrs.mk20 = () => {
  const body = tint(0x9c8963), lower = tint(0x8d7c5b, 'polymer'), front = -372, face = -72, barrelEnd = face - 20 * inch, muzzle = barrelEnd - 58, s = scope({ y: 78, rail: 41 });
  return finish({ muzzle, sight: [78, s.front], port: [22, 8, -36], casing: [6, 70], can: 220, parts: [
    bar(front, 134, [[-20, -14, 3], [-20, 22, 5], [-12, 34, 2], [12, 34, 2], [20, 22, 5], [20, -14, 3]], body, { bevel: 1.6 }), picatinny(front, 134, 41, body),
    ...both(q => [slab(1.6, [[front + 16, 12, 3], [-120, 12, 3], [-120, 16, 2], [front + 16, 16, 2]], hole, { x: q * 20 }), picatinny(front, -190, 0, black, { width: 6, height: 8, x: q * 23 })]),
    slab(34, [[-112, -12], [-150, -14], [front + 14, -14], [front + 8, -30, 5], [-190, -36, 8], [-112, -36, 6]], body, { bevel: 4, steps: 2 }), picatinny(front + 8, -200, -38, black, { down: true }),
    slab(1.6, [[-64, 0], [16, 0], [16, 20], [-64, 20]], hole, { x: 20 }), block([20.4, 10, -24], [2, 14, 60], bright), slab(1.4, [[-100, 18], [30, 18], [30, 22], [-100, 22]], hole, { x: -20 }), pin(-38, -20, 20, -72, 6, black),
    slab(28, [[-96, -12], [132, -12], [134, -34, 6], [112, -40], [62, -42], [64, -60, 4], [58, -65, 4], [-2, -62], [-2, -68, 3], [-98, -72, 3]], lower, { bevel: 3, holes: [[[8, -42, 4], [55, -44, 6], [56, -58, 5], [10, -56, 5]]] }),
    slab(36, [[-98, -20], [0, -20], [0, -66, 4], [-100, -72, 4]], lower, { bevel: 3 }), slab(5, [[38, -40], [44, -40], [43, -48], [39, -57, 2], [34, -56, 2], [38, -48]], steel), pin(-17, -13, -26, 76, 6, black),
    arGrip(polymer), bigMagazine({ z: -50, ribs: 2, mat: tint(0x4a4d4c, 'steel') }),
    // The precision butt: thick, with a stepped cheek riser and adjustable pad.
    slab(40, [[130, 32, 3], [150, 32, 6], [168, 20, 6], [404, 18, 4], [404, -92, 5], [368, -98, 8], [300, -48, 24], [196, -34, 16], [130, -34, 4]], lower, { bevel: 5, steps: 2, holes: [[[330, -30, 6], [376, -20, 6], [376, -66, 6], [352, -58, 8]]] }),
    slab(34, [[222, 18, 3], [372, 18, 3], [366, 40, 8], [230, 40, 8]], lower, { bevel: 6, steps: 2 }), rod(400, 418, 5, steel, { y: -10 }), rod(400, 418, 5, steel, { y: -70 }), slab(40, [[415, 24, 4], [430, 20, 6], [430, -100, 6], [415, -104, 4]], rubber, { bevel: 2.4 }),
    rod(front + 4, barrelEnd - 2, 10.5, steel), slab(22, [[front - 34, 16, 4], [front - 2, 16, 3], [front - 2, -12, 3], [front - 34, -10, 4]], black, { bevel: 3 }), muzzles.birdcage(barrelEnd, 58, 12), can(muzzle, 220, 22), s.parts,
    firing, foreHand({ size: [42, 66, 12], at: [0, -4, -285] }),
  ] });
};

// ---- Bolt actions: DMRs and sniper rifles on a chassis -------------------------------------
// A slim receiver over a chassis, with a bolt that works. `fore` builds the fore-end.
function boltRifle({ body, furniture = polymer, face = -66, barrel, barrelRadius, device, deviceLength, deviceRadius, end, stock, stockOptions, mag, fore, tall = 0, wide = 34, big = false, bi = null, casing, canRadius = 22, support, extra = [], well = [-82, -4], fluted = false, front = -104, handle = body }) {
  const barrelEnd = face - barrel * inch, muzzle = barrelEnd - deviceLength, top = 31 + tall, s = scope({ y: top + (big ? 45 : 37), rail: top, big });
  const railEnd = fore.front, r = barrelRadius;
  return finish({ muzzle, sight: [top + (big ? 45 : 37), s.front], port: [wide / 2 + 2, 6, face + 30], casing, can: 220, parts: [
    // Receiver and top rail, the raceway on the right, tang.
    slab(wide, [[front, -14], [front, top - 10, 2], [front + 6, top - 6], [112, top - 6], [128, 12, 4], [128, -14]], body, { bevel: 6, steps: 2 }), picatinny(front, 112, top, body),
    slab(1.6, [[face - 6, -4], [face + 92, -4], [face + 92, 12], [face - 6, 12]], hole, { x: wide / 2 }), block([wide / 2 + 0.2, 4, face + 40], [1.8, 13, 72], bright),
    // Bolt: shroud behind the receiver, handle turned down on the right with a round knob.
    lathe([[164, 0], [163, 8], [158, 11], [128, 12]], steel, { ...bolt, y: 4 }), limb([[8, 3, 104, 5.5], [wide / 2 + 8, 0, 100, 5], [wide / 2 + 34, -17, 97, 4.6]], steel, { ...bolt, sides: 8 }), lathe([[108, 0], [106, 7], [98, 10.5], [88, 10], [82, 6], [81, 0]], tint(0x2c3032), { ...bolt, x: wide / 2 + 36, y: -19, sides: 14 }),
    // Chassis with trigger guard and magazine well.
    slab(27, [[front, -12], [128, -12], [130, -34, 6], [112, -40], [62, -41], [64, -58, 3], [58, -63, 3], [well[1] - 2, -58], [well[1] - 4, -62, 2], [well[0], -62, 3], [front, -34, 8]], body, { bevel: 2.4, holes: [[[well[1] + 10, -41, 4], [55, -43, 6], [57, -56, 5], [well[1] + 12, -54, 5]]] }), slab(34 + tall, [[well[0], -16], [well[1], -16], [well[1], -56, 3], [well[0], -60, 3]], body, { bevel: 2.4 }),
    slab(5, [[38, -38], [44, -38], [43, -46], [39, -55, 2], [34, -54, 2], [38, -46]], steel), pin(-16, -12, -24, 84, 5, black),
    arGrip(furniture), stocks[stock](end, handle, 130, stockOptions), mag,
    fore.parts(front), rod(railEnd + 10, barrelEnd - 1, r, steel, { sides: 18 }), fluted ? [0, 1, 2, 3, 4, 5].map(i => { const a = i * Math.PI / 3 + 0.5; return block([Math.cos(a) * r * 0.97, Math.sin(a) * r * 0.97, (railEnd + barrelEnd) / 2 - 10], [r * 0.16, r * 0.42, (railEnd - barrelEnd) - 60], hole, { rotation: [0, 0, a], bevel: 0 }); }) : [],
    muzzles[device](barrelEnd, deviceLength, deviceRadius), can(muzzle, 220, canRadius, black, 8), s.parts, bi === null ? [] : bipod(bi, fore.bottom - 8, 200), extra,
    firing, foreHand({ size: [fore.width, 24 - fore.bottom, 12], at: [0, (24 + fore.bottom) / 2, support ?? railEnd + 80] }),
  ] });
}
const straightMag = (depth, length, width = 28, o = {}) => boxMagazine({ z: -43, top: -34, length, depth, width, ribs: 2, ...o });
const rails = (front, mat, o = {}) => ({ front, width: o.width ?? 40, bottom: o.bottom ?? -21, parts: z => handguard(front, z - 1, mat, o) });
// Brakes for the big guns: `n` rows of side ports in a square-shouldered block.
muzzles.block = (z, length, r = 18) => [
  bar(z - length, z, [[-r, -r * 0.62, 4], [-r, r * 0.62, 4], [r, r * 0.62, 4], [r, -r * 0.62, 4]], steel, { bevel: 2 }), lathe([[z + 14, r * 0.62], [z + 10, r * 0.8], [z - 2, r * 0.8]], steel), lathe([[z - length - 0.4, r * 0.34], [z - length - 0.2, 0]], hole),
  ...both(s => [0.2, 0.46, 0.72].map(t => slab(3, [[z - length * t - length * 0.17, -r * 0.42], [z - length * t - length * 0.05, -r * 0.42], [z - length * t, r * 0.42], [z - length * t - length * 0.12, r * 0.42]], hole, { x: s * (r - 1), bevel: 0 }))),
];
// The arrowhead brake of a .50: two swept wings either side of the bore.
muzzles.arrow = (z, length, r = 30) => [
  plate(r * 1.05, 0, [[z, -13], [z - length * 0.12, -13], [z - length * 0.1, -r, 2], [z - length * 0.42, -r * 0.55], [z - length * 0.4, -r, 2], [z - length + 6, -r * 0.62, 3], [z - length, -12, 3], [z - length, 12, 3], [z - length + 6, r * 0.62, 3], [z - length * 0.4, r, 2], [z - length * 0.42, r * 0.55], [z - length * 0.1, r, 2], [z - length * 0.12, 13], [z, 13]], steel, { bevel: 3 }),
  lathe([[z + 20, 14], [z + 16, 17], [z - 4, 17]], steel), lathe([[z - length - 0.4, 8], [z - length - 0.2, 0]], hole),
  ...both(s => [0.2, 0.52].map(t => block([s * r * 0.72, 0, z - length * t], [r * 0.5, r * 0.6, length * 0.1], hole, { bevel: 0, rotation: [0, s * 0.5, 0] }))),
];
muzzles.cylinder = (z, length, r = 24) => [lathe([[z + 12, 14], [z + 6, r - 2], [z, r], [z - length + 2, r], [z - length, r - 2], [z - length, 8], [z - length + 8, 8]], steel, { sides: 22 }), lathe([[z - length + 7.8, 8], [z - length + 8, 0]], hole), ...both(s => [0.18, 0.42, 0.66].map(t => block([s * (r - 2), 0, z - length * t - 5], [7, r * 1.15, length * 0.13], hole, { bevel: 0 })))];

const fix = (barrel, furniture, o) => { const grey = tint(0x83878a); return boltRifle({
  body: grey, furniture, handle: furniture, face: -62, barrel, barrelRadius: 9.5, device: 'ported', deviceLength: 48, end: 408, stock: 'frame', stockOptions: { drop: -96, width: 22 }, wide: 31, front: -100,
  mag: straightMag(80, 74, 27), fore: rails(-392, grey, { width: 36, top: 23, bottom: -17, rail: 0, slot: { length: 30, height: 9, pitch: 42 } }), casing: [5.8, 60], ...o }); };
const boltDmrs = {
  // Pale grey one-piece receiver and fore-end, no front rail, thin folding stock. The 8.6 has
  // tan furniture and a heavy barrel with a fat brake; the 6.5 is black with a slim barrel.
  qfix86: () => fix(16, tanPolymer, { barrelRadius: 11.5, deviceRadius: 15.5, casing: [5.5, 45] }),
  qfix65: () => fix(16, polymer, { barrelRadius: 8.5, deviceRadius: 11.5, deviceLength: 44 }),
  // Short tan action, black rail with a full-length top, skeleton stock, tiny magazine.
  cross: () => boltRifle({ body: earth, furniture: polymer, handle: black, face: -62, barrel: 16, barrelRadius: 9, device: 'birdcage', deviceLength: 46, end: 412, stock: 'precision', stockOptions: { cheek: 30, drop: -94 }, wide: 32, front: -98, mag: straightMag(76, 48, 26, { ribs: 0 }), fore: rails(-384, black, { width: 38, top: 24, bottom: -19, slot: { length: 26, pitch: 36 } }), casing: [5.8, 60] }),
};

// The MRAD: one tall flat-sided upper from the tang to the end of the fore-end.
const mradFore = (front, body) => ({ front, width: 46, bottom: -26, parts: z => [
  bar(front, z + 4, [[-12, 28, 1], [-23, 14, 2], [-23, -12, 2], [-13, -26, 2], [13, -26, 2], [23, -12, 2], [23, 14, 2], [12, 28, 1]], body, { bevel: 1.4 }), picatinny(front, z, 35, body),
  ...both(s => slots(front + 14, z - 20, 1, { length: 38, height: 11, pitch: 52 }).map(h => slab(1.4, h, hole, { x: s * 23, bevel: 0 }))), ...both(s => slots(front + 14, z - 20, 1, { length: 30, height: 4, pitch: 52 }).map(h => bar(h[0][0], h[3][0], [[s * 15, 24.5], [s * 17, 26], [s * 19.4, 21], [s * 17.4, 20]], hole, { bevel: 0 }))), lathe([[front - 0.4, 15], [front - 0.2, 0]], hole),
] });
const mrad = (barrel, radius, o = {}) => { const body = tint(0x8f7d5a); return boltRifle({
  body, face: -76, barrel, barrelRadius: radius, fluted: true, device: 'block', deviceLength: 68, deviceRadius: 19, end: 424, stock: 'precision', stockOptions: { cheek: 38, drop: -104 }, tall: 4, wide: 42, front: -130, big: true, bi: -430,
  mag: straightMag(98, 84, 32, { z: -52, mat: tint(0x3f4447, 'steel') }), well: [-106, 0], fore: mradFore(-500, body), casing: [7.5, 90], canRadius: 25, support: -330, ...o }); };
const snipers = {
  mrad338: () => mrad(27, 12.5),
  // The same rifle in a slimmer calibre: shorter, thinner barrel and a shallower magazine.
  mrad300: () => mrad(26, 10.5, { casing: [7.2, 85], mag: straightMag(92, 70, 31, { z: -52, mat: tint(0x3f4447, 'steel') }) }),
  // Pale green chassis, round vented fore-end tube, deep angular folding stock.
  axsr: () => { const green = tint(0x7b8265), front = -470; return boltRifle({
    body: green, furniture: tint(0x6c7259, 'polymer'), face: -76, barrel: 27, barrelRadius: 12.5, device: 'block', deviceLength: 60, deviceRadius: 17, end: 420, stock: 'none', tall: 2, wide: 38, front: -124, big: true, bi: -400,
    mag: straightMag(98, 86, 32, { z: -52, mat: tint(0x3f4447, 'steel') }), well: [-106, 0], casing: [7.5, 90], canRadius: 25, support: -300,
    extra: [...[238, 316].map(z => post(0, 18, 28, z, 5, steel)), slab(34, [[214, 24, 5], [340, 24, 5], [334, 44, 9], [222, 44, 9]], tint(0x6c7259, 'polymer'), { bevel: 7, steps: 2 }), slab(38, [[128, 20, 4], [414, 20, 4], [416, -112, 5], [384, -112, 8], [330, -86, 10], [250, -78, 20], [196, -52, 16], [128, -34, 4]], green, { bevel: 5, steps: 2, holes: [[[206, -2, 6], [382, -2, 6], [382, -44, 8], [340, -52, 10], [262, -52, 14], [214, -26, 10]]] }), slab(39, [[411, 23, 4], [421, 20, 5], [421, -112, 6], [411, -116, 4]], rubber, { bevel: 3 })],
    fore: { front, width: 46, bottom: -24, parts: z => [bar(front, z + 4, Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) * Math.PI / 4; return [Math.cos(a) * 25, Math.sin(a) * 25]; }), green, { bevel: 1.4 }), picatinny(front, z, 33, green),
      ...both(s => slots(front + 16, z - 14, 0, { length: 22, height: 9, pitch: 32 }).map(h => slab(1.4, h, hole, { x: s * 23.2, bevel: 0 }))), ...both(s => slots(front + 16, z - 14, 0, { length: 22, height: 7, pitch: 32 }).map(h => ({ ...block([s * 16.4, -16.4, (h[0][0] + h[3][0]) / 2], [9, 1.4, 22], hole, { bevel: 0 }), rotation: [0, 0, s * Math.PI / 4] }))), lathe([[front - 0.4, 16], [front - 0.2, 0]], hole)] } }); },
  // One-piece olive stock with its own pistol grip, long free fluted barrel, arrowhead brake.
  tac50: () => {
    const stock = tint(0x5d6349, 'polymer'), face = -170, barrelEnd = face - 29 * inch, muzzle = barrelEnd - 94, end = 440, s = scope({ y: 84, rail: 40, big: true });
    return finish({ muzzle, sight: [84, s.front], port: [26, 8, face + 30], casing: [10, 100], can: 220, parts: [
      // Fibreglass stock: fore-end, belly, grip and high butt in one outline.
      slab(56, [[-470, 2, 6], [140, 2, 4], [150, 8, 10], [196, 6, 14], [222, 34, 14], [368, 34, 10], [424, 20, 6], [426, -96, 6], [396, -100, 10], [250, -62, 40], [176, -60, 22], [150, -84, 14], [146, -128, 7], [102, -140, 8], [82, -92, 14], [74, -62, 10], [66, -48, 5], [-10, -48, 6], [-190, -48, 10], [-440, -40, 14], [-470, -26, 10]], stock, { bevel: 9, steps: 3 }),
      slab(48, [[422, 22, 4], [440, 18, 6], [440, -98, 6], [422, -102, 4]], rubber, { bevel: 3 }), slab(12, [[-4, -46], [62, -46], [66, -62, 5], [58, -70, 5], [4, -70, 6]], black, { bevel: 2, holes: [[[8, -47, 3], [54, -47, 4], [56, -64, 5], [10, -64, 5]]] }), slab(5, [[36, -44], [43, -44], [41, -54], [37, -62, 2], [32, -61, 2], [36, -52]], steel),
      // Round long action.
      rod(-214, 124, 23, gunmetal, { y: 2 }), picatinny(-214, 112, 40, gunmetal, { width: 24, height: 18 }), slab(2, [[face - 6, -4], [face + 150, -4], [face + 150, 15], [face - 6, 15]], hole, { x: 22 }), block([22, 5, face + 70], [2.4, 16, 130], bright),
      lathe([[176, 0], [174, 11], [166, 15], [124, 16]], steel, { ...bolt, y: 2 }), limb([[10, 2, 112, 7.5], [32, -1, 108, 6.5], [62, -25, 101, 6]], steel, { ...bolt, sides: 8 }), lathe([[116, 0], [114, 9], [104, 14], [92, 13], [84, 8], [83, 0]], tint(0x2c3032), { ...bolt, x: 63, y: -27, sides: 14 }),
      boxMagazine({ z: -100, top: -40, length: 70, depth: 128, width: 36, mat: tint(0x474d50, 'steel') }),
      lathe([[-214, 22], [-290, 21], [-420, 17.5], [barrelEnd, 15.5]], steel, { sides: 20 }), ...[0, 1, 2, 3, 4, 5].map(i => { const a = i * Math.PI / 3 + 0.52; return block([Math.cos(a) * 15.8, Math.sin(a) * 15.8, -640], [2.6, 7, 400], hole, { rotation: [0, 0, a], bevel: 0 }); }),
      muzzles.arrow(barrelEnd, 94, 36), can(muzzle, 220, 31, black, 8), s.parts, bipod(-430, -50, 230),
      gripHand({ size: [44, 58, 14], top: [0, -58, 98], rake: 0.33, rest: [[29, -46, 54], [23, -44, 24]] }), foreHand({ size: [56, 48, 14], at: [0, -23, -290] }),
    ] });
  },
  // Long sheet-metal box with vents, carry handle, short barrel and a round finned brake.
  m107a1: () => {
    const body = tint(0x7d7663), lower = tint(0x6b6656), front = -372, face = -166, barrelEnd = face - 20 * inch, muzzle = barrelEnd - 116, end = 432, s = scope({ y: 92, rail: 47, big: true, rear: 60 });
    return finish({ muzzle, sight: [92, s.front], port: [30, 8, face + 40], casing: [10, 100], can: 220, parts: [
      bar(front, 330, [[-25, -20, 2], [-25, 24, 5], [-16, 34, 3], [16, 34, 3], [25, 24, 5], [25, -20, 2]], body, { bevel: 1.6 }), picatinny(front, 150, 47, body, { width: 24, height: 14 }),
      ...both(q => [slots(front + 12, -190, 12, { length: 22, height: 12, pitch: 32 }).map(h => slab(1.6, h, hole, { x: q * 25, bevel: 0 })), slab(1.6, [[-120, -6], [250, -6], [250, -1], [-120, -1]], hole, { x: q * 25, bevel: 0 })]),
      slab(2, [[face - 10, -4], [face + 140, -4], [face + 140, 22], [face - 10, 22]], hole, { x: 25 }), block([25.4, 9, face + 66], [2, 22, 120], bright), pin(25, 48, 6, 6, 7, black),
      // Lower: deep magazine well, trigger housing, long tail to the butt.
      slab(44, [[front, -18], [330, -18], [330, -42, 5], [128, -46, 6], [62, -46], [64, -62, 3], [58, -68, 3], [-12, -66], [-14, -80, 4], [-176, -86, 4], [-184, -46, 8], [front + 6, -40, 10]], lower, { bevel: 2, holes: [[[4, -47, 4], [55, -48, 6], [57, -61, 5], [6, -60, 5]]] }),
      slab(5, [[36, -44], [43, -44], [41, -52], [37, -60, 2], [32, -59, 2], [36, -50]], steel),
      slab(46, [[326, 34, 6], [410, 30, 6], [412, -84, 6], [386, -90, 8], [326, -44, 10]], body, { bevel: 3 }), slab(38, [[200, 33, 3], [330, 33, 3], [322, 47, 7], [208, 47, 7]], polymer, { bevel: 6, steps: 2 }), slab(50, [[408, 38, 6], [432, 32, 9], [432, -96, 9], [408, -102, 6]], rubber, { bevel: 4 }), post(0, -112, -80, 388, 9, black),
      // Folded carry handle on the left, magazine, grip.
      slab(12, [[-196, 14, 4], [-60, 14, 4], [-60, 2, 4], [-196, 2, 4]], polymer, { x: -34, bevel: 4 }), ...[-184, -72].map(z => block([-28, 8, z], [8, 10, 10], black)),
      boxMagazine({ z: -96, top: -62, length: 108, depth: 142, width: 36, mat: tint(0x474d50, 'steel') }), slab(37.6, [[-160, -110], [-30, -112], [-30, -118], [-160, -116]], black, magazine), arGrip(polymer),
      lathe([[front + 10, 21], [front - 14, 21], [front - 16, 18], [front - 90, 17], [barrelEnd, 15.5]], steel, { sides: 20 }), ...both(q => rod(front - 60, front + 4, 5, bright, { x: q * 15, y: 16 })), muzzles.cylinder(barrelEnd, 116, 27), can(muzzle, 220, 31, black, 8), s.parts, bipod(front + 34, -50, 220),
      gripHand({ ...arHold, rest: [[34, -46, 46], [28, -44, 22]] }), foreHand({ size: [50, 74, 12], at: [0, -4, -285] }),
    ] });
  },
};

// ---- SMGs ----------------------------------------------------------------------------------
// The MP5's moulded trigger group: housing, guard and grip in one outline.
const mp5Grip = [
  slab(31, [[-6, -14], [132, -14], [134, -30, 6], [112, -42, 6], [76, -48], [70, -64, 5], [60, -65, 4], [4, -62, 5], [-2, -40]], polymer, { bevel: 2.4, holes: [[[8, -35, 4], [56, -36, 6], [58, -58, 5], [10, -56, 5]]] }),
  slab(31, [[66, -40, 4], [116, -36, 4], [112, -58, 10], [138, -128, 8], [132, -138, 4], [98, -146, 6], [78, -88, 14], [66, -62, 6]], polymer, { bevel: 8, steps: 3 }),
  slab(5, [[36, -36], [43, -36], [42, -44], [37, -52, 2], [32, -51, 2], [36, -44]], steel), pin(-19, -14, -24, 74, 6, black), slab(3, [[72, -22], [76, -22], [62, -14, 2], [59, -17, 2]], black, { x: -17.5 }),
  ...[0, 1, 2, 3, 4].map(i => block([0, -76 - i * 11, 100 + i * 4.4], [31.6, 4, 22], polymer, { rotation: [-0.36, 0, 0], bevel: 0.8 })),
];
function mp5({ short }) {
  const body = tint(0x3b4043, 'steel'), face = -65, barrelEnd = face - (short ? 4.5 : 8.9) * inch, sightZ = short ? -146 : -246, line = 50, muzzle = barrelEnd;
  return finish({ muzzle, sight: [line, sightZ], port: [18, 4, -20], casing: [4.8, 19], can: 170, parts: [
    // Pressed-steel receiver with a stepped shoulder, cocking tube over the barrel.
    slab(33, [[-72, -14], [-72, 33, 6], [-34, 33, 8], [-6, 21, 10], [130, 21, 3], [130, -14]], body, { bevel: 7, steps: 3 }), ...both(s => slab(2, [[-30, -6, 2], [110, -6, 2], [110, -1, 2], [-30, -1, 2]], body, { x: s * 16.6 })),
    slab(1.8, [[-52, -5, 3], [14, -5, 3], [14, 12, 3], [-52, 12, 3]], hole, { x: 16.4 }), block([16.6, 4, -20], [2, 13, 56], bright), slab(32, [[128, 22, 4], [short ? 145 : 140, 18, 4], [short ? 145 : 140, -28, 4], [128, -32, 4]], polymer, { bevel: 3 }),
    lathe([[-60, 11], [sightZ - 6, 11], [sightZ - 10, 9], [sightZ - 10, 0]], body, { y: 22 }), { ...rod(-9, 9, 4.4, polymer), position: [-0.017, 0.03 + 0.027, short ? -0.112 : -0.206], rotation: [0, Math.PI / 2, 0.5] }, slab(1.2, [[short ? -138 : -236, 19], [-84, 19], [-84, 24], [short ? -138 : -236, 24]], hole, { x: -10.6 }),
    // Rear drum and hooded front post.
    block([0, 26, 106], [20, 14, 26], black), lathe([[96, 4.8], [96, 9.5], [98, 12.5], [114, 12.5], [116, 10], [116, 4.8], [96, 4.8]], black, { y: line, sides: 24, detail: 'drum' }), slab(12, [[100, 28], [112, 28], [112, 39], [100, 39]], black),
    lathe([[sightZ + 6, 9.4], [sightZ + 6, 12.4], [sightZ - 6, 12.4], [sightZ - 6, 9.4], [sightZ + 6, 9.4]], black, { y: line, sides: 18 }), block([0, line - 5, sightZ], [2.2, 10, 2.4], steel, { bevel: 0.2 }), slab(13, [[sightZ + 9, 12], [sightZ - 9, 12], [sightZ - 6, 39], [sightZ + 6, 39]], black),
    // Magazine well and the curved thirty-round magazine.
    slab(29, [[-62, -10], [-4, -10], [-4, -44, 4], [-58, -48, 4]], body, { bevel: 2.4 }), boxMagazine({ z: -31, top: -30, length: 166, straight: 46, bend: 235, depth: 37, width: 21, mat: tint(0x474d50, 'steel'), base: 4 }), slab(4, [[-6, -36], [0, -36], [2, -58, 2], [-4, -58, 2]], black),
    mp5Grip, rod(-70, muzzle, 8.2, steel), lathe([[muzzle + 24, 8], [muzzle + 23, 10.4], [muzzle + 17, 10.4], [muzzle + 16, 8]], steel), lathe([[muzzle - 0.4, 4.6], [muzzle - 0.2, 0]], hole), can(muzzle, 170, 19, black, short ? 18 : 22),
    firing,
    short ? [
      slab(40, [[-74, 12, 4], [sightZ + 12, 12, 4], [sightZ + 8, -22, 5], [sightZ + 2, -62, 5], [sightZ + 12, -64, 4], [sightZ + 22, -34, 6], [-122, -34, 5], [-118, -112, 7], [-88, -112, 7], [-84, -34, 5], [-74, -26, 4]], polymer, { bevel: 7, steps: 2 }), postHand({ size: [38, 36, 12], top: [0, -46, -103] }), pin(-6, 6, -6, 148, 5, steel),
    ] : [
      bar(-232, -73, [[-21, 14, 5], [21, 14, 5], [26, -2, 8], [20, -24, 10], [-20, -24, 10], [-26, -2, 8]], polymer, { bevel: 4, steps: 2 }), ...both(s => slots(-226, -80, -4, { length: 12, height: 14, pitch: 21 }).map(h => slab(1.2, h, polymer, { x: s * 25.8, bevel: 0.5 }))),
      ...both(s => bar(130, 366, [[s * 17 - 3.4, -5, 1.5], [s * 17 - 3.4, 9, 1.5], [s * 17 + 3.4, 9, 1.5], [s * 17 + 3.4, -5, 1.5]], steel, { bevel: 0 })), slab(38, [[358, 26, 5], [370, 24, 7], [380, -30, 30], [372, -92, 7], [358, -92, 5], [366, -30, 26]], polymer, { bevel: 4, steps: 2 }), foreHand({ size: [50, 40, 14], at: [0, -4, -160] }),
    ],
  ] });
}
// APC pattern: squared alloy upper with a rail end to end, slanted nose, thin folding stock.
function apc({ mag, nut = 13 }) {
  const body = tint(0x43494c), lower = tint(0x363b3d, 'polymer'), front = -182, face = -55, muzzle = face - 175 - 10, line = 66;
  return finish({ muzzle, sight: [line, front + 20], port: [20, 6, -18], casing: mag.casing, can: 170, parts: [
    slab(40, [[front, 2, 2], [front, 22, 2], [front + 4, 25], [130, 25], [136, 14, 4], [136, -14, 3], [-62, -14], [-66, -28, 4], [front + 26, -28, 5]], body, { bevel: 4.5, steps: 2, holes: [] }), picatinny(front, 132, 31, body),
    ...both(s => [slots(front + 20, -70, -4, { length: 22, height: 7, pitch: 30 }).map(h => slab(1.4, h, hole, { x: s * 20, bevel: 0 })), slots(front + 26, -76, 12, { length: 14, height: 4, pitch: 20 }).map(h => slab(1.4, h, hole, { x: s * 20, bevel: 0 })), slab(1.6, [[-56, 14], [96, 14], [96, 18], [-56, 18]], hole, { x: s * 20 }), pin(s * 20, s * 34, 16, -64, 5.6, black)]),
    slab(1.8, [[-46, -8, 2], [12, -8, 2], [12, 10, 2], [-46, 10, 2]], hole, { x: 20 }), block([20.2, 1, -18], [2, 13, 48], bright),
    slab(31, [[-64, -12], [130, -12], [132, -30, 6], [112, -40], [62, -42], [64, -59, 4], [58, -64, 4], [0, -61], [-2, -70, 4], [-60, -74, 4]], lower, { bevel: 3, holes: [[[8, -41, 4], [55, -43, 6], [57, -57, 5], [10, -55, 5]]] }),
    slab(5, [[38, -38], [44, -38], [43, -46], [39, -55, 2], [34, -54, 2], [38, -46]], steel), pin(-18, -14, -24, 74, 5.6, black), slab(3, [[70, -22], [76, -22], [60, -14, 2], [57, -17, 2]], black, { x: -16.6 }),
    boxMagazine({ z: -31, top: -40, base: 6, ...mag }), arGrip(lower), stocks.frame(383, lower, 136, { drop: -84, width: 18 }),
    rod(front + 60, muzzle, 8.4, steel), lathe([[front + 30, 15], [front + 4, 15], [front - 2, 12]], black, { sides: 16 }), lathe([[front - 4, 8], [front - 6, nut], [front - 24, nut], [front - 26, 9]], black, { sides: 10 }), lathe([[muzzle - 0.4, 5.4], [muzzle - 0.2, 0]], hole), can(muzzle, 170, 20, black, 12),
    rearSight(108, 31, line), frontSight(front + 20, 31, line), firing, foreHand({ size: [42, 54, 12], at: [0, -2, -112] }),
  ] });
}
const smgs = {
  mp5: () => mp5({ short: false }), mp5k: () => mp5({ short: true }),
  // The .45 has a fat straight magazine; the 10mm a slimmer, longer one that leans forward.
  apc45: () => apc({ mag: { length: 142, depth: 44, width: 29, ribs: 5, mat: tint(0x6d7068, 'polymer'), casing: [6, 23] }, nut: 15 }),
  apc10: () => apc({ mag: { length: 176, depth: 35, width: 25, lean: 0.14, ribs: 0, casing: [5.3, 25] } }),
};

// ---- Belt-fed machine guns -----------------------------------------------------------------
// `box`: [front, rear, top, bottom, width] of the receiver; the feed cover sits on top of it.
function beltFed({ body, face, barrel, barrelRadius = 11.5, hider = 44, end, box: [z0, z1, top, bottom, w], cover = body, coverHeight = 22, fore, stock, furniture = polymer, pouch, casing, handle, gas, sightZ, extra = [], fins }) {
  const barrelEnd = face - barrel * inch, muzzle = barrelEnd - hider, roof = top + coverHeight, line = roof + 34, coverRear = 44, coverFront = z0 + 26, under = bottom - 4;
  const lid = (...parts) => parts.flat(Infinity).map(p => ({ ...p, moves: 'cover' }));
  return finish({ muzzle, hinge: [0, top + 5, coverRear - 6], sight: [line, sightZ], port: [w / 2 + 2, -10, -40], casing, can: 200, parts: [
    slab(w, [[z0, bottom + 10, 4], [z0, top - 6, 4], [z0 + 10, top], [z1, top, 3], [z1 + 4, top - 14, 4], [z1 + 4, bottom + 16, 6], [z1 - 26, bottom], [z0 + 14, bottom]], body, { bevel: 2.4 }),
    // Feed cover, hinged at the rear, with its rail and the open feed way on the left.
    lid(slab(w + 4, [[coverFront - 8, top + 1, 3], [coverFront, roof - 7, 6], [coverFront + 26, roof - 1, 6], [coverRear - 18, roof - 1, 5], [coverRear, top + 10, 5], [coverRear, top + 1]], cover, { bevel: 3.4, steps: 2 }), picatinny(coverFront + 16, coverRear - 20, roof + 5, cover)), pin(-w / 2 - 3, w / 2 + 3, top + 5, coverRear - 6, 5, steel),
    slab(9, [[coverFront + 14, top - 10], [coverRear - 44, top - 10], [coverRear - 44, top + 7], [coverFront + 14, top + 7]], steel, { x: -w / 2 - 3 }), slab(2, [[z0 + 60, bottom + 16], [20, bottom + 16], [20, bottom + 24], [z0 + 60, bottom + 24]], hole, { x: w / 2 }), slab(2, [[-70, -18], [-10, -18], [-10, -4], [-70, -4]], hole, { x: w / 2 }), pin(w / 2, w / 2 + 16, -2, z0 + 74, 6, black),
    ...[z0 + 40, -20, 70].flatMap(z => pin(-w / 2 - 0.8, w / 2 + 0.8, bottom + 9, z, 3.2, steel)),
    // Belt: rounds lying across the feed way and hanging down into the pouch.
    ...curve([[-w / 2 - 2, top - 1], [-w / 2 - 19, top - 5], [-w / 2 - 27, top - 24], [-w / 2 - 24, bottom - 14]], 3).flatMap(([x, y]) => [rod(-96, -52, 4.8, brass, { x, y, ...magazine }), lathe([[-96, 4.2], [-110, 2.4], [-118, 0]], tint(0xa7663f, 'brass'), { x, y, sides: 8, ...magazine })]),
    // Soft ammunition pouch hung under the feed way.
    slab(82, [[-142, under - 2, 8], [-18, under - 2, 8], [-14, under - 96, 14], [-26, under - 106, 16], [-134, under - 106, 16], [-146, under - 96, 14]], pouch, { x: -13, bevel: 11, steps: 3, ...magazine }), slab(85, [[-146, under - 2, 6], [-14, under - 2, 6], [-16, under - 24, 8], [-144, under - 24, 8]], tint(pouch[0] - 0x101010, 'fabric'), { x: -13, bevel: 8, steps: 2, ...magazine }), ...[-112, -48].map(z => slab(86.5, [[z - 9, under - 4], [z + 9, under - 4], [z + 9, under - 44, 3], [z - 9, under - 44, 3]], tint(0x3a3c33, 'fabric'), { x: -13, bevel: 4, ...magazine })),
    // Trigger group and grip.
    slab(28, [[2, bottom + 2], [118, bottom + 2], [116, -44, 4], [62, -44], [64, -61, 4], [58, -66, 4], [4, -63, 5]], polymer, { bevel: 2.4, holes: [[[9, -45, 4], [55, -45, 6], [57, -59, 5], [11, -57, 5]]] }), slab(5, [[38, -40], [44, -40], [43, -48], [39, -57, 2], [34, -56, 2], [38, -48]], steel), arGrip(furniture),
    // Fore-end, barrel, gas system, front sight, bipod.
    fore, lathe([[z0 + 6, barrelRadius + 5], [z0 - 60, barrelRadius + 3], [z0 - 70, barrelRadius], [barrelEnd, barrelRadius - 1.5]], steel, { sides: 18 }), fins ? Array.from({ length: 8 }, (_, i) => lathe([[z0 - 74 - i * 18, barrelRadius], [z0 - 75 - i * 18, barrelRadius + 4], [z0 - 80 - i * 18, barrelRadius + 4], [z0 - 81 - i * 18, barrelRadius]], steel, { sides: 12 })) : [],
    gas ? [rod(sightZ - 16, z0 + 10, gas, black, { y: -29 }), lathe([[sightZ - 14, gas], [sightZ - 16, gas + 3], [sightZ - 30, gas + 3], [sightZ - 32, gas - 2]], steel, { y: -29, sides: 10 })] : [],
    slab(20, [[sightZ - 14, -36, 3], [sightZ + 12, -36, 3], [sightZ + 12, 12, 5], [sightZ + 7, 16], [sightZ + 5, line - 12], [sightZ - 5, line - 12], [sightZ - 7, 16], [sightZ - 14, 12, 5]], black, { bevel: 3 }), block([0, line - 7, sightZ], [2.4, 14, 3], steel, { bevel: 0.2 }), ...both(s => slab(2.6, [[sightZ - 6, line - 13], [sightZ + 6, line - 13], [sightZ + 4, line + 3, 2], [sightZ - 4, line + 3, 2]], black, { x: s * 8.7 })),
    lid(rearSight(20, roof + 5, line)), muzzles.birdcage(barrelEnd, hider, 12.5), can(muzzle, 200, 25), bipod(sightZ + 26, -42, Math.min(200, sightZ - muzzle - 10)),
    // Carry handle, folded over to the right so that it leaves the sights clear.
    handle ? [limb([[0, 8, z0 - 34, 6], [handle * 0.7, handle * 0.6, z0 - 34, 6]], black, { sides: 8 }), limb([[handle * 0.72, handle * 0.62, z0 - 52, 8], [handle * 0.76, handle * 0.65, z0 - 20, 11], [handle * 0.75, handle * 0.64, z0 + 60, 11], [handle * 0.72, handle * 0.62, z0 + 74, 8]], polymer, { sides: 10 })] : [],
    stock, extra, firing, foreHand({ size: [46, 62, 14], at: [0, -8, z0 - 92] }),
  ] });
}
const railedFore = (z0, front, mat, bottom = -40) => [
  bar(front, z0 + 2, [[-21, -12, 3], [-21, 8, 4], [-14, 13, 2], [14, 13, 2], [21, 8, 4], [21, -12, 3], [14, bottom + 6, 4], [-14, bottom + 6, 4]], mat, { bevel: 2 }), picatinny(front + 6, z0 - 6, bottom, mat, { down: true }),
  ...both(s => Array.from({ length: Math.floor((z0 - front - 14) / 10) }, (_, i) => block([s * 23, -5, front + 12 + i * 10], [6, 17, 5.4], mat, { bevel: 0 }))),
];
const pouchTan = tint(0x857a58, 'fabric'), pouchGreen = tint(0x5d6349, 'fabric');
const lmgs = {
  // Light 5.56 gun: short railed fore-end, slim barrel, big pouch, tube stock.
  mk46: () => { const body = tint(0x474c4a); return beltFed({ body, face: -100, barrel: 16.3, barrelRadius: 10, end: 352, box: [-176, 128, 18, -40, 42], coverHeight: 18, fore: railedFore(-176, -330, polymer), stock: [bufferTube(130, 300), stocks.open(352, polymer)], pouch: pouchTan, casing: [4.5, 45], gas: 8, sightZ: -386 }); },
  // The 7.62 version: longer, deeper receiver, thick barrel, carry handle, deep stock.
  mk48: () => { const body = tint(0x474c4a); return beltFed({ body, face: -110, barrel: 19.75, barrelRadius: 12.5, end: 355, box: [-196, 130, 24, -44, 46], coverHeight: 24, fore: railedFore(-196, -372, polymer, -44), stock: [bufferTube(130, 300), stocks.slim(355, polymer)], pouch: pouchTan, casing: [6, 70], gas: 10, sightZ: -440, handle: 62 }); },
  // Long slab-sided box, bare barrel over a gas tube, upright handle, solid wedge butt.
  m240l: () => { const body = tint(0x42463f); return beltFed({ body, face: -150, barrel: 20.9, barrelRadius: 13, hider: 46, end: 420, box: [-236, 150, 26, -46, 50], coverHeight: 20, casing: [6, 70], pouch: pouchGreen, gas: 11, sightZ: -540, handle: 74,
    fore: [slab(44, [[-392, -46, 4], [-238, -50, 4], [-238, -8, 3], [-392, -10, 4]], body, { bevel: 4 }), picatinny(-386, -244, -54, body, { down: true })],
    stock: [slab(44, [[150, 20, 4], [176, 16, 6], [412, 22, 4], [412, -106, 5], [380, -106, 10], [236, -48, 30], [176, -44, 10], [150, -40, 4]], polymer, { bevel: 6, steps: 2 }), slab(44, [[408, 25, 4], [420, 22, 6], [420, -106, 6], [408, -110, 4]], rubber, { bevel: 3 })] }); },
  // Sleek and tan: a long vented fore-end hides the gas system; thin folding stock.
  m250: () => { const body = tint(0x8d7d5e); return beltFed({ body, face: -110, barrel: 17.5, barrelRadius: 11, hider: 46, end: 345, box: [-190, 128, 22, -42, 44], coverHeight: 17, cover: tint(0x4a4c48), furniture: polymer, fore: [handguard(-480, -188, body, { width: 46, top: 27, bottom: -34, rail: 34 })], stock: [stocks.frame(345, polymer, 130, { drop: -88, width: 24 })], pouch: pouchTan, casing: [6.2, 70], sightZ: -500 }); },
  // The big .338: deep black receiver, finned barrel, handle, heavy folding stock.
  mmg338: () => { const body = tint(0x3f4447); return beltFed({ body, face: -150, barrel: 24, barrelRadius: 14, hider: 74, end: 436, box: [-244, 146, 30, -50, 54], coverHeight: 26, fins: true, pouch: pouchGreen, casing: [7.5, 90], gas: 12, sightZ: -610, handle: 82,
    fore: [handguard(-420, -242, body, { width: 52, top: 6, bottom: -50, rail: 0 })], stock: [stocks.precision(436, black, 150, { cheek: 36, drop: -104 })] }); },
};

// ---- Pistols -------------------------------------------------------------------------------
// Side-on outlines from each pistol's published length, height and barrel, so the five differ
// in slide, frame, grip angle and controls as well as size.
const pistolSpecs = {
  // Square-edged slide, plain black frame, squared trigger guard.
  glock19: { length: 185, barrel: 102, height: 128, slide: [25.5, 17, -12], frame: 28, grip: [31, 47, 0.37], slideMat: tint(0x555b5f, 'steel'), frameMat: polymer, square: true, hump: 3 },
  glock17: { length: 202, barrel: 114, height: 139, slide: [25.5, 17, -12], frame: 28, grip: [31, 47, 0.37], slideMat: tint(0x555b5f, 'steel'), frameMat: polymer, square: true, hump: 3 },
  // Coyote all over, taller slide with front serrations, optic plate, thumb safety.
  m17: { length: 203, barrel: 119, height: 140, slide: [25.4, 21, -13], frame: 29, grip: [33, 50, 0.3], slideMat: tint(0x9b8763, 'metal'), frameMat: tint(0x8a7857, 'polymer'), front: true, optic: true, safety: true, black: true, round: 4 },
  // Long flat steel dust cover, slim slide, hammer, beavertail, flared magazine well.
  staccato: { length: 216, barrel: 112, height: 140, slide: [23, 17, -11], frame: 25, grip: [34, 52, 0.29], slideMat: tint(0x4d5357, 'steel'), frameMat: tint(0x6b7276, 'steel'), gripMat: polymer, front: true, full: true, hammer: true, beaver: true, well: true, safety: true, round: 5, skeleton: true, casing: [4.8, 19] },
  // Huge .45: stepped nose, threaded barrel standing proud, hooked guard, hammer, decocker.
  mk23: { length: 245, barrel: 149, height: 150, slide: [29, 20, -15], frame: 33, grip: [36, 58, 0.33], slideMat: tint(0x50565a, 'steel'), frameMat: tint(0x3b4043, 'polymer'), thread: 16, step: true, hook: true, hammer: true, decocker: true, round: 3, casing: [6, 23], suppressor: [20, 220] },
};
function pistol(p) {
  const [w, top, low] = p.slide, [gripWidth, gripDepth, rake] = p.grip, rear = 45 - (p.over ?? 13), muzzle = 45 - p.length, front = muzzle + (p.thread ?? 0), line = top + 6.5, dark = black;
  const under = low - 15, guard = under - 26, gripTop = low - 7, bottom = top - p.height + 7;
  const s = Math.sin(rake), c = Math.cos(rake), zc = 44 - (gripTop - bottom) / c * s - gripDepth / 2 * c, gf = zc - gripDepth / 2, nose = gf - 50, along = (d, f) => [zc + (d * s + f * c), gripTop - (d * c - f * s)], deep = (gripTop - bottom) / c, r = p.round ?? 1.2, h = gripDepth / 2, chamber = muzzle + p.barrel;
  const [canRadius, canLength] = p.suppressor ?? [17, 190], gripMat = p.gripMat ?? p.frameMat;
  const slide = (...pieces) => pieces.flat(Infinity).map(part => ({ ...part, moves: 'slide' }));
  const dot = tint(0xe5e2cf, 'polymer');
  const serrations = (from, count) => both(q => Array.from({ length: count }, (_, i) => slab(1.36, [[from + i * 5.2, low + 3], [from + 2.2 + i * 5.2, low + 3], [from + 3.6 + i * 5.2, top - r - 2], [from + 1.4 + i * 5.2, top - r - 2]], dark, { x: q * (w / 2), bevel: 0.47 })));
  const hold = { size: [gripWidth, gripDepth, 12], top: [0, under - 3, zc + 4], rake };
  return finish({ muzzle, rake, sight: [line, front + 12], port: [w / 2 - 2, top - 5, chamber + 8], casing: p.casing ?? [4.8, 19], can: canLength, parts: [
    // The sights and extractor travel with the slide. The barrel stays on the frame.
    slide(
      slab(w, p.step ? [[rear, low], [rear, top - 3, 3], [rear - 3, top], [front + 74, top, 2], [front + 68, top - 4, 2], [front, top - 4, 3], [front, low + 1]] : [[rear, low], [rear, top - 2, 2], [rear - 2, top], [front + (p.square ? 1.5 : 9), top], [front, top - (p.square ? 2 : 6), 3], [front, low + (p.square ? 0 : 3)], [front + 4, low]], p.slideMat, { bevel: r, steps: 3, detail: 'slide' }),
      serrations(rear - 30, 5), p.front ? serrations(front + 14, 4) : [],
      // Dark recess around the raised chamber hood and the extractor.
      block([w * 0.14, top - 0.4, chamber + 2], [w * 0.74, 1.6, 32], hole, { bevel: 0.3 }),
      block([w * 0.14, top + 0.15, chamber + 1], [w * 0.63, 1.4, 28], gunmetal, { bevel: 0.52 }),
      slab(1.4, [[chamber - 14, top - 13], [chamber + 18, top - 13], [chamber + 18, top], [chamber - 14, top]], hole, { x: w / 2, bevel: 0 }),
      slab(2, [[chamber + 18, top - 10], [chamber + 34, top - 9], [chamber + 34, top - 5], [chamber + 18, top - 5]], dark, { x: w / 2 }),
      block([0, top + 3, front + 12], [3.6, 7, 7], dark, { bevel: 0.4 }),
      rod(front + 15, front + 15.65, 1.25, tint(0xf4ad53, 'polymer'), { y: top + 4.4 }),
      block([0, top + 1.6, rear - 11], [w * 0.86, 3.4, 13], dark),
      both(q => [
        slab(7.4, [[rear - 13.5, top + 1.4], [rear - 12, top + 6.4], [rear - 5, top + 6.4], [rear - 4.5, top + 1.4]], dark, { x: q * 6.6, bevel: 0.57 }),
        rod(rear - 5.6, rear - 4.55, 1.17, dot, { x: q * 6.6, y: top + 4.45 }),
      ]),
      p.optic ? [block([0, top + 1, rear - 36], [w * 0.9, 2.4, 34], dark),
        both(q => post(q * 6, top + 2, top + 2.5, rear - 32, 2.25, steel, { detail: 'socket' }))] : [],
      // Inset back plate, ribs and striker cap.
      bar(rear - 1, rear + 0.65, [[-8, low + 1], [-8, top - 8, 2], [-5, top - 4, 2], [5, top - 4, 2], [8, top - 8, 2], [8, low + 1]], hole, { bevel: 0.5 }),
      block([0, (low + top - 4) / 2, rear + 0.6], [14.4, top - low - 8, 1.1], dark, { bevel: 0.43 }),
      ...Array.from({ length: 5 }, (_, i) => block([0, low + 3.7 + i * 2.1, rear + 1.2], [12, 0.79, 0.62], gunmetal, { bevel: 0.24 })),
      rod(rear + 1, rear + 1.42, 2.65, black, { y: top - 10 }),
      rod(rear + 1.4, rear + 1.7, 1.85, steel, { y: top - 10, detail: 'socket' }),
    ),
    // Barrel, crown and guide rod.
    rod(front + 3, front + 42, p.full ? 8.4 : 6.8, steel, { detail: 'barrel' }),
    rod(front + 4, front + 41, 4.4, black, { y: low + 4 }),
    p.thread ? [...hollow(muzzle, front + 4, 7.6, 5.8, steel), lathe([[front, 7.6], [front - 1, 9.6], [front - 5, 9.6], [front - 6, 7.6]], black)] : hollow(muzzle - 0.6, muzzle + 8, p.full ? 8.4 : 6.8, 4.6, steel), rod(front - 0.5, front + 6, 4.6, steel, { y: low + 4 }),
    // Frame with rail, trigger guard, and tang; then the grip, raked back.
    slab(p.frame, [[front + (p.full ? 1 : 9), low + 1], [rear - 1, low + 1], [rear + (p.beaver ? 17 : 6), low - 3, 3], [rear + (p.beaver ? 14 : 4), low - 9, 4], [rear - 4, low - 18, 6], [gf + 6, under - 4], [gf + 4, guard + 2, 3], [gf - 4, guard - 1, 4], ...(p.hook ? [[nose + 4, guard, 3], [nose - 6, guard - 4, 3], [nose - 6, guard + 5, 3]] : [[nose + (p.square ? 1 : 6), guard, p.square ? 3 : 9]]), [nose - (p.square ? 1 : 4), under - 1, 3], [front + (p.full ? 1 : 13), under + 1, 2]], p.frameMat, { bevel: 2, holes: [[[gf - 1, under - 1, 4], [nose + 6, under - 1, 5], [nose + (p.square ? 6 : 9), guard + 5, p.square ? 3 : 8], [gf - 2, guard + 5, 4]]] }),
    Array.from({ length: p.full ? 5 : 3 }, (_, i) => block([0, under - 0.8, front + (p.full ? 9 : 19) + i * 9], [p.frame * 0.84, 4, 5], p.frameMat, { bevel: 0.4 })),
    slab(p.skeleton ? 6 : 7, [[gf - 20, under + 1], [gf - 12, under + 1], [gf - 14, under - 9], [gf - 18, under - 20, 2], [gf - 23, under - 20, 2], [gf - 19, under - 9]], p.skeleton ? bright : dark),
    slab(gripWidth, [[gf + 3, low - 5], along(12, -h - 1), along(deep * 0.5, -h + 1), along(deep, -h - 1), along(deep, h), along(deep * 0.62, h + (p.hump ?? 1)), along(20, h - 3), [rear - 1, low - 12], [rear - 3, low - 5]].map((q, i) => [...q, [2, 8, 14, 3, 4, 14, 16, 5, 2][i]]), gripMat, { bevel: 7, steps: 3, detail: 'grip' }),
    ...Array.from({ length: 6 }, (_, i) => { const q = along(deep * 0.24 + i * deep * 0.115, 0); return block([0, q[1], q[0]], [gripWidth + 0.7, 2.6, gripDepth * 0.62], gripMat, { rotation: [-rake, 0, 0], bevel: 0.6 }); }),
    // The magazine drops out of the grip on a reload; only its foot shows until then.
    slab(gripWidth * 0.74, [along(4, -h * 0.62), along(deep + 1, -h * 0.62), along(deep + 1, h * 0.62), along(4, h * 0.62)], tint(0x474d50, 'steel'), magazine), slab(gripWidth - 2, [along(deep + 0.5, -h - 2), along(deep + 7, -h - 2), along(deep + 7, h * 0.9), along(deep + 0.5, h * 0.9)].map(q => [...q, 2]), polymer, { bevel: 3, ...magazine }),
    p.well ? slab(gripWidth + 5, [along(deep - 9, -h - 2), along(deep + 1.5, -h - 4), along(deep + 1.5, h + 4), along(deep - 9, h + 1)], p.frameMat, { bevel: 3 }) : [],
    // Controls on the left, hammer at the back.
    slab(2.4, [[gf - 4, low - 1], [gf + 22, low - 1], [gf + 22, low - 5, 2], [gf - 4, low - 6, 2]], dark, { x: -p.frame / 2 - 0.6 }), pin(-p.frame / 2 - 1.6, -p.frame / 2 + 2, under + 2, gf + 2, 3.6, dark), pin(-p.frame / 2 - 0.5, p.frame / 2 + 0.5, under + 6, gf - 14, 2, steel),
    p.safety ? both(q => slab(4, [[rear - 20, low - 1, 2], [rear - 3, low - 3, 2], [rear - 6, low - 8, 2], [rear - 20, low - 6, 2]], dark, { x: q * (p.frame / 2 + 1.4) })) : [], p.decocker ? slab(4, [[rear - 24, low - 2, 2], [rear - 4, low - 1, 2], [rear - 4, low - 7, 2], [rear - 26, low - 9, 2]], dark, { x: -p.frame / 2 - 1.4 }) : [],
    p.hammer ? slab(7, [[rear - 2, low + 4], [rear + 3, low + 4], [rear + 12, top - 3, 3], [rear + 6, top + 2, 3], [rear, top - 8]], dark, { bevel: 1 }) : [],
    can(muzzle, canLength, canRadius, black, 6), gripHand({ ...hold, elbow: [0.22, -0.36, 1], rest: [[p.frame / 2 + 9, under + 8, gf - 6], [p.frame / 2 + 7, under + 9, gf - 32]] }), pistolSupport(hold),
  ] });
}

// ---- Shotgun -------------------------------------------------------------------------------
// A walnut-stocked pump gun: tube magazine under the barrel, ribbed pump, curved wrist.
function pumpShotgun() {
  const wood = tint(0x865a35, 'wood'), blued = tint(0x3b4145, 'steel'), muzzle = -560, end = 405, line = 33;
  return finish({ muzzle, sight: [line, muzzle + 14], port: [22, -4, -40], casing: [10.5, 65, 0x8e2a22], can: 200, parts: [
    slab(38, [[-104, -34, 3], [-104, 14, 4], [-92, 19, 4], [92, 19, 4], [126, 4, 10], [128, -26, 4], [108, -36], [66, -36], [60, -40], [-6, -40], [-14, -34]], blued, { bevel: 7, steps: 3 }),
    slab(2, [[-78, -10, 3], [2, -10, 3], [2, 12, 3], [-78, 12, 3]], hole, { x: 18.6 }), block([18.8, 0, -36], [2, 17, 70], bright), slab(20, [[-92, -37], [-14, -37], [-14, -34], [-92, -34]], hole),
    slab(15, [[-10, -34], [94, -34], [86, -44, 6], [76, -66, 8], [18, -66, 9], [4, -46, 6]], black, { bevel: 3, holes: [[[18, -43, 5], [68, -43, 5], [66, -61, 7], [24, -61, 7]]] }), slab(5, [[42, -40], [49, -40], [47, -50], [41, -59, 2], [36, -58, 2], [42, -49]], steel), pin(-11, 11, -39, 72, 3.4, steel),
    ...hollow(muzzle, -96, 11.4, 9.2, blued), rod(-505, -100, 11.6, blued, { y: -25 }), lathe([[-500, 11], [-502, 13], [-518, 13], [-521, 9], [-521, 0]], blued, { y: -25 }), slab(11, [[-486, -30], [-468, -30], [-468, 3], [-486, 3]], blued),
    // Receiver pins and a fine rib under the sight.
    ...[-31, 62].map(z => pin(-19.55, 19.55, -22, z, 3.6, gunmetal, { detail: 'socket' })),
    block([0, 19, -2], [12, 1.5, 158], black, { bevel: 0.55 }),
    ...[-3, 0, 3].map(x => block([x, 19.9, -2], [1.6, 0.6, 154], blued)),
    // Bead on a small ramp, and a grooved receiver top with a low notch.
    slab(7, [[muzzle + 4, 10], [muzzle + 40, 10], [muzzle + 20, 26, 2], [muzzle + 8, 26, 2]], blued), lathe([[muzzle + 10, 0], [muzzle + 10, 2.4], [muzzle + 17, 2.4], [muzzle + 17, 0]], brass, { y: line - 2.4, sides: 10 }), block([0, line - 5.4, muzzle + 14], [2, 4, 5], blued), ...both(s => block([s * 7.4, 22, 74], [7, 9, 9], black)),
    // Ribbed pump and its action bars.
    lathe([[-392, 14], [-390, 21], [-384, 23.5], ...Array.from({ length: 11 }, (_, i) => [[-380 + i * 12.6, 23.5], [-378 + i * 12.6, 21.4], [-374 + i * 12.6, 21.4], [-372 + i * 12.6, 23.5]]).flat(), [-238, 23], [-234, 14]], wood, { ...pump, y: -23, sides: 18 }), ...both(s => slab(2.4, [[-250, -24], [-98, -24], [-98, -18], [-250, -18]], blued, { ...pump, x: s * 13 })),
    // Walnut stock: thin curved wrist, comb, deep butt, recoil pad.
    slab(42, [[110, 6, 10], [128, 2, 10], [164, -14, 40], [206, -4, 12], [394, -10, 4], [390, -122, 4], [370, -124, 10], [226, -72, 60], [182, -64, 20], [156, -72, 12], [132, -50, 14], [106, -36, 6]], wood, { bevel: 13, steps: 3 }), slab(40, [[388, -8, 3], [405, -12, 6], [401, -124, 6], [385, -126, 3]], rubber, { bevel: 4 }),
    can(muzzle, 200, 25, black, 8),
    // The firing hand lies along the wrist of the stock, with the thumb over the top.
    gripHand({ size: [42, 52, 20], top: [0, -28, 138], rake: 1.15, rest: [[28, -34, 88], [24, -40, 56]], wrist: [-88, 24, -22], thumb: [[-46, 26, -26], [-20, 18, -36], [4, 2, -37], [14, -18, -30], [18, -29, -12]], elbow: [0.34, -0.85, 1] }), foreHand({ size: [47, 47, 22], at: [0, -23, -300] }),
  ] });
}

// ---- Minigun -------------------------------------------------------------------------------
// Six turning barrels in clamps, a drive housing with motor and feeder, and spade grips.
function minigunModel() {
  const housing = tint(0x565e61), ring = 38, muzzle = -640, around = (n, make) => Array.from({ length: n }, (_, i) => { const a = i * Math.PI * 2 / n; return make(Math.cos(a) * ring, Math.sin(a) * ring, a); }).flat();
  const clamp = (z, r) => lathe([[z + 9, r - 3], [z + 7, r], [z - 7, r], [z - 9, r - 3], [z - 9, 0]], gunmetal, { ...rotor, sides: 24 });
  const spade = s => [limb([[s * 62, 30, 236, 12], [s * 62, 12, 240, 14.5], [s * 62, -26, 244, 14.5], [s * 62, -46, 246, 12]], polymer, { sides: 12 }), slab(12, [[128, 22, 4], [240, 40, 6], [248, 32, 4], [140, 6, 4]], housing, { x: s * 62 }), slab(12, [[128, -10, 4], [248, -44, 4], [240, -56, 6], [128, -30, 4]], housing, { x: s * 62 })];
  return finish({ muzzle, sight: [70, -100], port: [60, -20, 20], casing: [6, 70], can: 0, parts: [
    around(6, (x, y) => [lathe([[-70, 11], [-300, 9.5], [muzzle, 8.2], [muzzle, 5]], steel, { ...rotor, x, y, sides: 12 }), lathe([[muzzle + 0.4, 5.2], [muzzle + 0.6, 0]], hole, { ...rotor, x, y, sides: 8 })]), clamp(-110, 58), clamp(-352, 53), clamp(-560, 52), lathe([[-60, 12], [-612, 12], [-614, 0]], black, { ...rotor, sides: 10 }),
    // Housing: rotor drum, rear plate, ribs.
    lathe([[-78, 52], [-80, 66], [-60, 70], [-50, 70], [-48, 64], [40, 64], [44, 72], [58, 72], [62, 64], [120, 64], [128, 56], [128, 0]], housing, { sides: 28 }), around(8, (x, y, a) => block([Math.cos(a) * 65, Math.sin(a) * 65, -4], [5, 10, 80], housing, { rotation: [0, 0, a] })),
    slab(154, [[118, 38, 6], [136, 38, 6], [136, -34, 6], [118, -34, 6]], housing, { bevel: 3 }),
    around(8, (x, y, a) => rod(126, 130, 4.4, steel, { x: 49 * Math.cos(a), y: 49 * Math.sin(a), detail: 'socket' })),
    // Drive motor on top right, feeder on the left with its belt chute.
    lathe([[-40, 0], [-40, 20], [-36, 25], [72, 25], [76, 21], [104, 21], [106, 0]], tint(0x3a4043), { x: 42, y: 74, sides: 20 }), ...[-20, 0, 20, 40].map(z => lathe([[z, 25], [z + 1, 27], [z + 6, 27], [z + 7, 25]], gunmetal, { x: 42, y: 74, sides: 20 })), block([30, 52, 30], [36, 22, 60], housing),
    bar(-34, 52, [[-62, -34, 8], [-104, -24, 10], [-104, 26, 10], [-62, 38, 8]], gunmetal, { bevel: 4 }), ...curve([[-100, 6], [-128, 0], [-150, -26], [-160, -70], [-164, -130], [-166, -200]], 4).map(([x, y], i, list) => { const n = list[Math.min(i + 1, list.length - 1)], m = list[Math.max(0, i - 1)]; return block([x, y, 8], [15, 13, 80], i % 2 ? gunmetal : tint(0x6c7477, 'steel'), { rotation: [0, 0, Math.atan2(n[1] - m[1], n[0] - m[0]) + Math.PI / 2], ...magazine, bevel: 1.5 }); }),
    // Twin spade grips with the triggers between them, and a safety cover.
    both(spade), slab(90, [[132, 10, 3], [168, 10, 6], [168, -14, 6], [132, -14, 3]], gunmetal, { bevel: 3 }), block([0, 12, 158], [14, 6, 12], tint(0xa83a2c, 'polymer')), ...both(s => slab(9, [[186, 30, 4], [214, 26, 4], [212, 18, 4], [186, 16, 4]], black, { x: s * 40 })),
    gripHand({ size: [29, 29, 13], top: [62, 18, 239], rake: 0.08, rest: undefined, elbow: [0.4, -0.5, 1] }), postHand({ size: [29, 29, 13], top: [-62, 18, 239], rake: 0.08, elbow: [-0.4, -0.5, 1] }),
  ] });
}

// ---- The list ------------------------------------------------------------------------------
// Keys are 'rifle:hk416' and so on (kit.js); the shotgun and minigun have one model each.
export const weaponModels = { shotgun: pumpShotgun(), minigun: minigunModel() };
const families = { pistol: Object.fromEntries(Object.entries(pistolSpecs).map(([id, spec]) => [id, () => pistol(spec)])), rifle: rifles, dmr: { ...arDmrs, ...boltDmrs }, sniper: snipers, smg: smgs, lmg: lmgs };
for (const [kind, models] of Object.entries(families)) for (const [id, make] of Object.entries(models)) weaponModels[`${kind}:${id}`] = make();
// The plain 'pistol', 'rifle' and so on are the default models, kept off the list.
for (const [kind, id] of Object.entries({ pistol: defaultPistol, rifle: 'm4urgi', dmr: 'm110a1', smg: 'mp5', lmg: 'mk48', sniper: 'mrad338' })) Object.defineProperty(weaponModels, kind, { value: weaponModels[`${kind}:${id}`], enumerable: false });
// The model for a weapon key ('pistol:mk23'), falling back to the slot's default.
export const modelFor = key => key ? weaponModels[key] ?? weaponModels[key.split(':')[0]] : undefined;
// Length of a fitted suppressor beyond the muzzle, so the flash moves out with it.
export const suppressorFor = key => modelFor(key)?.suppressorLength ?? 0;
