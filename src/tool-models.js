// Tools, throwables and gear as data, built from the same parts and gloved hands as the
// firearms (src/weapon-parts.js, src/weapon-hands.js). No Three.js here, so shapes can be
// tested. src/tool-view.js draws them, in the hand and in the world; src/tool-handling.js
// moves them.
//
// Millimetres. Long things lie along z with the top or point at -z, their axis at y = 0, and
// `rest.turn` stands them up in the hand; the box-shaped ones (claymore, med kit) are modelled
// upright, front towards -z. `only: 'hand'` marks what is left behind when a thing is thrown
// or put down (the pin and lever), `only: 'world'` what appears then (a claymore's legs).
// `role` and `moves` are as for the firearms: 'hand', and 'support' for the left hand.
// `rest` is where the thing is held in front of the eye: position in metres, turn in radians.
// Forearm parts carry `arm`, the point of the wrist, where they bend when a tool is swung.
// `lies` is the half thickness it rests on once thrown, in metres. Overall sizes are published
// ones where there is one (test/tool-models.test.js). No makers' names or logos.
import { BORE, mats, tint, block, rod, slab, bar, plate, lathe, limb, curve, pin, turn, partBounds } from './weapon-parts.js';
import { hand, gripHand } from './weapon-hands.js';

const { black, gunmetal, steel, bright, polymer, rubber, hole } = mats;
const olive = tint(0x59613f, 'metal'), oliveDark = tint(0x474e35, 'metal'), oliveCloth = tint(0x5b6145, 'fabric'), webbing = tint(0x3f4433, 'fabric');
const zinc = tint(0x9a9c92, 'steel'), polished = tint(0xb4babc, 'steel');
const inHand = { only: 'hand' }, inWorld = { only: 'world' };
const both = make => [-1, 1].flatMap(make);

// A direction in front of the eye, as seen from a model held at `rest.turn`.
const fromEye = (direction, held) => [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(axis => turn(axis, held).reduce((sum, v, i) => sum + v * direction[i], 0));
const rightElbow = [0.3, -0.42, 1], leftElbow = [-0.5, -0.72, 1];

// Marks the forearm of a hand, and notes the wrist it bends at.
const armed = (wrist, parts) => parts.map(p => p.finish === 'fabric' ? { ...p, arm: [wrist[0] / 1000, BORE + wrist[1] / 1000, wrist[2] / 1000] } : p);
// The right fist round something long: half sizes [out, round, corner] of its section, `z`
// where the index finger lies. `thumb` can lay the thumb somewhere of its own;
// `heel` is how far the wrist lies behind the index finger.
function fist({ section, sections, z, held, grip, thumb, heel = 54, elbow = rightElbow, ...more }) {
  const [a, b] = section;
  return armed([a - 2, b + 60, z + heel], hand({
    reach: 520, at: [0, 0, z], along: [0, 0, -1], out: [1, 0, 0], round: [0, -1, 0], section, sections, knuckle: -b * 0.5, ...(grip ? { grip } : {}),
    wrist: [-heel, a - 2, -b - 60], elbow: fromEye(elbow, held),
    thumb: thumb ?? [[-14, a, -b - 34], [2, a - 8, -b - 20], [9, -a + 2, -b - 9], [7, -a - 11, -2], [-1, -a - 12, 21]], ...more,
  }));
}
// A hand on one side of something box-shaped: s = 1 right, -1 left. The thumb lies on the back.
function sideHand(s, { section, y, held }) {
  const [a, b] = section;
  return armed([s * (a + 2), y - 40, b + 46], hand({
    reach: 520, at: [0, y, 0], along: [0, 1, 0], out: [s, 0, 0], round: [0, 0, -1], section, knuckle: -b * 0.4,
    wrist: [-40, a + 2, -b - 46], elbow: fromEye(s > 0 ? rightElbow : leftElbow, held), extra: s < 0 ? { moves: 'support' } : {},
    thumb: [[-22, a + 3, -b - 22], [-4, a - 6, -b - 15], [9, a - 26, -b - 10], [14, a - 48, -b - 10]],
  }));
}
// A wire ring of the given radius standing in the plane of two directions.
const ring = ([x, y, z], radius, wire, u, v, mat, o = {}) => limb(Array.from({ length: 19 }, (_, i) => { const a = i / 18 * Math.PI * 2; return [...[x, y, z].map((c, k) => c + (u[k] * Math.cos(a) + v[k] * Math.sin(a)) * radius), wire]; }), mat, { sides: 6, side: [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], ...o });

// The fuze both grenades share: a neck and head on top at z, the lever down the side as far as
// `reach`, `out` from the axis, and the pin with its ring. The lever lies under the thumb.
function fuze(z, { out, reach, rings = 1 }) {
  const o = inHand;
  return [
    lathe([[z + 6, 0], [z + 6, 11], [z - 4, 11], [z - 5, 9.5], [z - 9, 9.5], [z - 10, 0]], zinc, { sides: 18 }),
    block([0, 1, z - 15], [13, 22, 12], zinc, { bevel: 1.5 }),
    pin(-8, 8, 7, z - 17, 2, steel),
    // The lever hooks over the head, then follows the body down.
    slab(12, [[z - 23, -7], [z - 23, 13, 5], [z - 4, out + 3, 9], [reach, out + 4, 4], [reach, out + 2], [z - 3, out + 1, 8], [z - 20.5, 11, 3], [z - 20.5, -7]], zinc, { ...o, bevel: 0.5 }),
    pin(-15, 11, -3, z - 15, 1.3, bright, o), ring([-24, -3, z - 15], 12, 1.1, [1, 0, 0], [0, 0.35, 0.94], bright, o),
    ...(rings > 1 ? [pin(-11, 15, 4, z - 12, 1.3, bright, o), ring([23, 4, z - 12], 9.5, 1.1, [1, 0, 0], [0, 0.2, 0.98], bright, o)] : []),
  ];
}

const makers = {
  // A steel ball 64 mm across with a fuze: 90 mm in all.
  grenade() {
    const held = [1.12, 0.3, -0.12], r = 32, ball = [];
    for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI; ball.push([Math.cos(a) * r, Math.sin(a) * r]); }
    const at = s => Math.sqrt(Math.max(0, r * r - s * s)), grip = 17.5, z = -26;
    return {
      parts: [
        lathe(ball, olive, { sides: 26 }), lathe([[-1.4, r - 1], [-1.4, r + 0.5], [1.4, r + 0.5], [1.4, r - 1]], oliveDark, { sides: 26 }),
        lathe([[-26, 12], [-26, 15], [-31, 14], [-33, 12]], oliveDark, { sides: 18 }),
        ...fuze(-35, { out: 31, reach: 14 }),
        ...fist({ section: [r, r, r], sections: [0, 1, 2, 3].map(i => { const q = Math.max(13, at(z + i * grip)); return [q, q, q]; }), z, grip, held, thumb: [[-18, 34, -62], [-10, 24, -54], [-9, 10, -49], [-13, -8, -46], [-20, -25, -33]] }),
      ],
      rest: { position: [0.125, -0.125, -0.34], turn: held }, lies: 0.032,
    };
  },
  // A six-sided steel tube with holes through it, over a thin bright case: 133 mm by 44 mm.
  flashbang() {
    const held = [1.12, 0.3, -0.12], r = 22, flat = r * Math.cos(Math.PI / 6), hex = q => Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3 + Math.PI / 6; return [Math.cos(a) * q, Math.sin(a) * q]; });
    const shell = tint(0x4a5052, 'metal');
    return {
      parts: [
        bar(-41, 41, hex(r - 1.6), shell, { bevel: 0.6 }), ...both(s => bar(s * 41 - (s < 0 ? 5 : 0), s * 41 + (s < 0 ? 0 : 5), hex(r), gunmetal, { bevel: 1.4, corner: 1.5 })),
        // Holes: a dark rim with the bright case behind it, two to a face.
        ...Array.from({ length: 6 }, (_, i) => i * Math.PI / 3 + Math.PI / 3).flatMap(a => [-22, 0, 22].flatMap(z => [disc(a, flat - 1.9, z, 6.4, hole), disc(a, flat - 1.55, z, 4.6, zinc)])),
        lathe([[-46, 0], [-46, 15], [-51, 13], [-54, 11], [-54, 0]].reverse(), gunmetal, { sides: 18 }),
        lathe([[45, 0], [45, 12], [48, 12], [48, 0]], gunmetal, { sides: 18 }),
        bar(29.5, 35, hex(r - 1.1), tint(0xcfd2c4, 'metal'), { bevel: 0.2 }),
        ...fuze(-56, { out: 22, reach: 26, rings: 2 }),
        ...fist({ section: [21, 21, 16], z: -30, grip: 19.5, held, thumb: [[-14, 22, -54], [4, 13, -42], [14, -2, -35], [13, -18, -30], [4, -27, -14]] }),
      ],
      rest: { position: [0.13, -0.13, -0.34], turn: held }, lies: 0.021,
    };
  },
  // A brown glass bottle, part full, with a rag stuffed in the neck.
  molotov() {
    const held = [1.2, 0.18, -0.16], glass = tint(0x7a4a1f, 'glass'), fuel = tint(0x55300f, 'glass'), rag = tint(0xc9bf9f, 'fabric');
    return {
      parts: [
        lathe([[74, 0], [74, 26], [78, 32], [74, 35.5], [66, 36.5], [-20, 36.5]], fuel, { sides: 26 }),
        lathe([[-20, 36.5], [-46, 36.5], [-62, 33], [-78, 23], [-92, 16.5], [-110, 14.4], [-134, 13.6]], glass, { sides: 26 }),
        lathe([[-132, 13.4], [-133, 15.6], [-139, 15.6], [-141, 13.2], [-141, 9], [-130, 9]], glass, { sides: 22 }),
        // A paper label, worn, with a plain stripe.
        lathe([[52, 36.4], [52, 37], [-6, 37], [-6, 36.4]], tint(0xb9ad8c, 'fabric'), { sides: 26 }), lathe([[34, 36.9], [34, 37.25], [26, 37.25], [26, 36.9]], tint(0x7d3b2c, 'fabric'), { sides: 26 }),
        limb([[0, 0, -118, 8, 8], [0, 0, -140, 9, 8.5], [2, 1, -150, 13, 9], [6, 3, -162, 16, 8], [15, 4, -168, 17, 6], [26, 3, -160, 17, 5], [33, 1, -142, 15, 4.5], [35, 0, -122, 13, 4]], rag, { side: [0, 1, 0], sides: 12, folds: 1.6 }),
        limb([[-3, -2, -140, 7, 5], [-7, -5, -156, 11, 5], [-15, -8, -163, 11, 4], [-21, -10, -152, 9, 3.4]], rag, { side: [0, 1, 0.2], sides: 10, folds: 1.2 }),
        ...fist({ section: [36.5, 36.5, 36], z: -14, held, thumb: [[-14, 38, -70], [4, 28, -60], [14, 10, -49], [13, -14, -46], [6, -34, -33]] }),
      ],
      rest: { position: [0.16, -0.18, -0.42], turn: held }, lies: 0.037, wick: [0.012, 0, -0.166],
    };
  },
  // A 7 in blade with a straight back, a steel guard and a grooved grip: 298 mm in all.
  knife() {
    const held = [0.86, 0.28, -0.32], blade = tint(0x868f92, 'steel'), wrap = tint(0x3b3a34, 'rubber');
    // The back (+y) runs straight to the point. The edge (-y, the fingers' side) is straight for
    // half the blade, then sweeps up in a belly to meet the back at the point.
    const back = 15, bend = -92, point = -178, rows = 14;
    const belly = z => -back + (2 * back - 0.6) * Math.max(0, (bend - z) / (bend - point)) ** 2.2;
    const along = [-4, -50, bend, ...Array.from({ length: rows }, (_, i) => bend + (point - bend) * (i + 1) / rows)];
    // A limb's sections stand square to its middle line, which climbs at half the belly's slope.
    // Each is made longer by its lean, so that its ends still lie on the back and on the belly.
    const run = along.map((z, i) => {
      const a = along[Math.max(0, i - 1)], b = along[Math.min(along.length - 1, i + 1)];
      const lean = (belly(b) - belly(a)) / 2 / (a - b), half = (back - belly(z)) / 2;
      return { z, y: back - half, h: half * Math.hypot(1, lean), edge: [z - half * lean, belly(z)] };
    });
    // The bright ground face lies just inside the edge and follows it, narrowing at the point. It
    // stands a little proud of the blade there, so the line between them is clean.
    const thick = h => Math.max(0.5, 2.3 * Math.min(1, h / 12)), square = 1.15;
    const ground = run.map(({ h, edge: [z, y] }, i) => {
      const [az, ay] = run[Math.max(0, i - 1)].edge, [bz, by] = run[Math.min(run.length - 1, i + 1)].edge, l = Math.hypot(bz - az, by - ay), w = Math.max(0.3, Math.min(3, h * 0.25));
      return [0, y + (az - bz) / l * w * 0.96, z + (by - ay) / l * w * 0.96, w, 1.25 * thick(h) * (1 - (1 - w / h) ** square) ** (1 / square)];
    });
    return {
      parts: [
        limb(run.map(({ z, y, h }) => [0, y, z, h, thick(h)]), blade, { side: [0, 1, 0], sides: 12, square, flat: true }),
        // The ground edge catches the light, and a groove runs along the flat.
        limb(ground, polished, { side: [0, 1, 0], sides: 8, square: 1.2, flat: true }),
        ...both(s => limb([[s * 1.9, 6.5, -10, 2, 0.5], [s * 1.9, 6.5, -96, 2, 0.5]], tint(0x3d4345, 'steel'), { side: [0, 1, 0], sides: 6, flat: true })),
        slab(17, [[-5, -27, 2], [-5, 24, 2], [0, 24, 1], [0, -27, 1]], gunmetal, { bevel: 1.2 }),
        limb([[0, 0, 0, 14.5, 11], [0, 0, 20, 14.2, 10.8], [0, 0, 55, 16.4, 12], [0, 0, 92, 15, 11.2], [0, 0, 108, 15.4, 11.6]], wrap, { side: [0, 1, 0], sides: 16, flat: true, square: 2.3 }),
        ...[14, 32, 50, 68, 86].map(z => limb([[0, 0, z, 15.8, 12.2], [0, 0, z + 3.5, 15.8, 12.2]], hole, { side: [0, 1, 0], sides: 16, flat: true, square: 2.3 })).map((p, i) => ({ ...p, path: p.path.map(q => ({ ...q, r: q.r.map(v => v * [0.955, 0.985, 1.045, 1.03, 0.985][i]) })) })),
        lathe([[107, 0], [107, 15], [109, 16.5], [117, 16.5], [120, 14], [120, 0]].reverse(), gunmetal, { sides: 20 }),
        ...fist({ section: [12, 15.5, 11], z: 17, held, heel: 62, elbow: [0.26, -0.3, 1] }),
      ],
      rest: { position: [0.15, -0.165, -0.36], turn: held },
    };
  },
  // One-piece steel breaching axe: a broad edge, a spike behind it, grip scales. 468 mm.
  axe() {
    const held = [1.0, 0.26, -0.2], coat = tint(0x4b5154, 'metal'), scale = tint(0x33372f, 'rubber');
    return {
      parts: [
        slab(8, [[88, -13, 6], [88, 13, 6], [60, 12, 20], [-190, 10, 20], [-262, 12, 10], [-300, 14], [-352, 14, 5], [-352, -14, 5], [-300, -14], [-262, -12, 10], [-190, -10, 20], [60, -12, 20]], coat, { holes: [[[-262, -4], [-262, 4], [-215, 3.5], [-215, -3.5]]], corner: 3, bevel: 1.4 }),
        // Head: the bit flares to its edge, stepped down to a bright ground face.
        slab(8.5, [[-296, -12], [-290, -34, 12], [-278, -62], [-364, -62], [-358, -34, 14], [-352, -12]], coat, { bevel: 1.4 }),
        slab(5, [[-279, -60], [-272, -78, 3], [-318, -86, 60], [-370, -78, 3], [-363, -60]], bright, { bevel: 1.6 }),
        slab(2, [[-273, -76], [-269.5, -84, 1], [-318, -92.5, 70], [-372.5, -84, 1], [-369, -76]], polished, { bevel: 0.8 }),
        // The spike behind.
        limb([[0, 10, -326, 17, 4.2], [0, 32, -325, 12.5, 4.2], [0, 58, -321, 7, 3.6], [0, 84, -314, 0.9, 0.9]], coat, { side: [0, 0, 1], sides: 8, square: 1.5, flat: true }),
        ...both(s => limb([[s * 5.6, 0, -78, 11, 4], [s * 7, 0, -60, 13, 6.4], [s * 7, 0, 0, 12.6, 6.8], [s * 7, 0, 56, 13.6, 7], [s * 6.5, 0, 82, 13.5, 6]], scale, { side: [0, 1, 0], sides: 12, square: 2.7, flat: true })),
        ...[-66, 70].map(z => pin(-14.4, 14.4, 0, z, 3.6, bright)),
        ...Array.from({ length: 7 }, (_, i) => i).flatMap(i => both(s => block([s * 13.6, 0, -40 + i * 15], [1.4, 16, 3], hole, { bevel: 0.3 }))),
        ...fist({ section: [14, 13.5, 8], z: -34, held }),
      ],
      rest: { position: [0.19, -0.23, -0.46], turn: held },
    };
  },
  // A 24 in bar: six-sided, a hooked claw at the top, a flat chisel at the foot.
  crowbar() {
    const held = [1.02, 0.2, -0.24], paint = tint(0x3a4b57, 'metal');
    const neck = curve([[0, 0, -230], [0, 1, -330], [0, 0, -372], [0, -16, -402], [0, -42, -408], [0, -62, -394], [0, -72, -372]], 4);
    return {
      parts: [
        limb([[0, 0, 130, 9.5, 9.5], ...neck.map(([x, y, z]) => [x, y, z, 9.5, 9.5])], paint, { sides: 6, flat: true }),
        // Claw: two flattened prongs with a V between them. Chisel: the same bar flattened out.
        ...both(s => limb([[s * 4, -70, -378, 6, 8], [s * 7, -76, -356, 6.5, 6], [s * 9, -79, -338, 5, 3], [s * 9.5, -80, -326, 4, 0.9]], bright, { sides: 8, square: 3, side: [1, 0, 0], flat: true })),
        limb([[0, 0, 122, 9.8, 9.8], [0, 1, 142, 11, 8.5], [0, 4, 164, 14, 4.5], [0, 8, 186, 15.5, 0.8]], bright, { sides: 10, square: 3, side: [1, 0, 0], flat: true }),
        ...fist({ section: [9.5, 9.5, 8], z: -10, held }),
      ],
      rest: { position: [0.19, -0.23, -0.46], turn: held },
    };
  },
  // A pick gun: a pistol-shaped body, a trigger, and a thin needle in front. Its size is a guess
  // from similar tools (about 165 mm of body).
  pickgun() {
    const held = [0.07, 0.3, -0.1], shell = tint(0x5d666b, 'metal'), rake = 0.24, along = (d, h) => [22 + Math.sin(rake) * h + Math.cos(rake) * d, -14 - Math.cos(rake) * h + Math.sin(rake) * d];
    return {
      parts: [
        slab(27, [[-62, 15, 5], [40, 15, 9], [44, -4, 8], [38, -18, 4], [-40, -18, 6], [-62, -8, 6]], shell, { bevel: 3 }),
        slab(29, [[-20, 8, 2], [30, 8, 2], [30, -6, 2], [-20, -6, 2]], polymer, { bevel: 1.5 }),
        ...[0, 1, 2, 3].map(i => block([0, 1, -8 + i * 9], [30.2, 9, 2.6], hole, { bevel: 0.2 })),
        // Nose, needle, and the thumbwheel that sets how hard it taps.
        lathe([[-60, 0], [-60, 11.5], [-74, 10], [-80, 7], [-82, 4], [-82, 0]].reverse(), gunmetal, { y: 3 }),
        slab(1.1, [[-80, 5.2], [-80, 1], [-139, 1.6], [-141, 4.4, 1], [-137, 3.4]], polished, { bevel: 0.2 }),
        lathe([[44, 0], [44, 9], [47, 10.5], [54, 10.5], [56, 9], [56, 0]].reverse(), rubber, { y: 3, sides: 14 }),
        slab(26, [along(-20, 0), along(19, 0), along(22, 40), along(21, 92), along(-17, 92), along(-21, 50)], polymer, { corner: 5, bevel: 3.5 }),
        slab(28, [along(-19, 88), along(23, 88), along(23, 97), along(-19, 97)], rubber, { corner: 3, bevel: 1.5 }),
        slab(8, [[-10, -16], [2, -16], [1, -30, 6], [-4, -44, 3], [-9, -45, 2], [-6, -30, 8]], bright, { bevel: 1.6 }),
        slab(5, [[-34, -16], [-34, -50, 9], [8, -54, 6], [8, -50, 3], [-29, -46, 7], [-29, -16]], shell, { bevel: 1 }),
        ...armed([14, -34 - 52 * Math.cos(rake) + 80 * Math.sin(rake), 27 + 52 * Math.sin(rake) + 80 * Math.cos(rake)], gripHand({ reach: 520, size: [26, 40, 11], top: [0, -34, 27], rake, elbow: fromEye(rightElbow, held), rest: [[20, -28, 6], [16, -24, -16], [15, -22, -30]] })),
      ],
      rest: { position: [0.13, -0.135, -0.4], turn: held },
    };
  },
  // A coil of cord bound with tape, a cap taped to it. Put down, it is a flat loop on the surface.
  detcord() {
    const held = [1.0, 0.62, -0.1], cord = tint(0xb5683a, 'polymer'), tape = tint(0x3c4144, 'fabric'), R = 78;
    const loop = (radius, x, off) => limb(Array.from({ length: 33 }, (_, i) => { const a = i / 32 * Math.PI * 2 + off; return [x, Math.cos(a) * radius - R, Math.sin(a) * radius, 3.4]; }), cord, { ...inHand, side: [1, 0, 0], sides: 8 });
    const band = (a, w = 17) => { const p = d => [0, Math.cos(a + d) * R - R, Math.sin(a + d) * R]; return limb([[...p(-w / 170), 12.5, 10.5], [...p(w / 170), 12.5, 10.5]], tape, { ...inHand, side: [1, 0, 0], sides: 14, square: 2.6, flat: true }); };
    // Laid flat: -z is off the surface, the loop in x and y.
    const flat = (w, h, wire) => limb(Array.from({ length: 41 }, (_, i) => { const a = i / 40 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = (Math.abs(c) ** 4 + Math.abs(s) ** 4) ** -0.25; return [c * k * w, s * k * h, -5, wire]; }), cord, { ...inWorld, side: [0, 0, 1], sides: 8 });
    return {
      parts: [
        loop(R - 4, -4, 0.1), loop(R + 3, -4.5, 0.6), loop(R - 4, 3.8, 1.1), loop(R + 3.5, 3.4, 1.7), loop(R, 0, 2.3), band(2.2), band(4.1),
        flat(105, 145, 4), flat(92, 132, 4),
        ...both(s => both(t => block([s * 92, t * 128, -4.5], [58, 24, 9], tape, { ...inWorld, bevel: 3, rotation: [0, 0, s * t * -0.75] }))),
        ...both(t => block([0, t * 138, -4.5], [30, 36, 9.5], tape, { ...inWorld, bevel: 3 })),
        // The cap and its receiver, where the ends meet.
        block([98, 0, -10], [38, 58, 20], tint(0x4a5142, 'polymer'), { ...inWorld, bevel: 3 }), block([98, 12, -21], [22, 14, 3], hole, { ...inWorld, bevel: 0.5 }), rod(-23.4, -20, 3, tint(0xb4372a, 'polymer'), { ...inWorld, x: 98, y: -14 }),
        limb(curve([[98, 28, -12, 1.6], [96, 58, -9, 1.6], [84, 78, -8, 1.6], [60, 92, -8, 1.6], [30, 134, -10, 1.6]]), tint(0xc8b13c, 'polymer'), { ...inWorld, sides: 6 }),
        ...fist({ section: [10, 9.5, 8], z: -31, held }),
      ],
      rest: { position: [0.14, -0.14, -0.36], turn: held },
    };
  },
  // A curved plastic case 216 by 83 mm that bulges towards whoever it is for, with the words
  // that say so moulded on the front.
  claymore() {
    const held = [0.24, 0.1, 0], shell = tint(0x5f6a47, 'polymer'), dark = tint(0x4a5338, 'polymer'), R = 400, bow = x => R - Math.sqrt(R * R - x * x);
    const xs = Array.from({ length: 13 }, (_, i) => -108 + i * 18), front = -14, back = 14;
    return {
      parts: [
        plate(83, 0, [...xs.map(x => [front + bow(x), x]), ...[...xs].reverse().map(x => [back + bow(x), x])], shell, { bevel: 2.5 }),
        ...both(s => plate(4, s * 36, [...xs.map(x => [front - 1.6 + bow(x), x * 1.008]), ...[...xs].reverse().map(x => [back + 1.6 + bow(x), x * 1.008])], dark, { bevel: 1 })),
        // On top: a slit sight between two wells for the caps.
        slab(16, [[-6, 40], [-6, 53, 2], [6, 53, 2], [6, 40]], dark, { bevel: 1 }), block([0, 51, 0], [2.4, 6, 14], hole, { bevel: 0 }),
        ...both(s => [uprightRod(s * 58, bow(58), 40, 52, 7, dark), uprightRod(s * 58, bow(58), 51, 54, 4.6, black)]),
        // Moulded ribs on the back.
        ...[-60, 0, 60].map(x => block([x, 0, back + bow(x) + 0.6], [3, 62, 3], dark, { bevel: 0.6 })),
        ...lettering(['FRONT TOWARD', 'ENEMY'], { size: [11, 18], gap: 16.2, lines: [11, -15], at: x => [front + bow(x) - 0.7, -Math.asin(x / R)] }),
        // Scissor legs, open once it is put down.
        ...both(s => both(t => limb([[s * 70, -38, bow(70), 3.4, 1.4], [s * 76, -96, bow(70) + t * 24, 3.4, 1.4], [s * 82, -150, bow(70) + t * 46, 1.6, 1]], gunmetal, { ...inWorld, sides: 6, side: [1, 0, 0], flat: true }))),
        ...both(s => limb([[s * 28, -43, bow(28) + 5, 3.4, 1.6], [s * 96, -43, bow(96) + 2, 3.4, 1.6]], gunmetal, { ...inHand, sides: 6, side: [0, 0, 1], flat: true })),
        ...both(s => sideHand(s, { section: [108, 22, 12], y: 26, held })),
      ],
      rest: { position: [0, -0.175, -0.43], turn: held }, wide: true,
    };
  },
  // A soft pouch with webbing, a carrying loop and a pale cross.
  medkit() {
    const held = [0.42, 0.06, 0], cloth = oliveCloth, pale = tint(0xd5d9c8, 'fabric');
    return {
      parts: [
        block([0, 0, 0], [196, 140, 74], cloth, { bevel: 11 }), block([0, -10, 39], [150, 92, 12], cloth, { bevel: 5 }),
        // The zip round the edge, straps, and a loop on top.
        block([0, 0, 17], [198.5, 142.5, 4], webbing, { bevel: 1.2 }), block([0, 0, 20.5], [197.8, 141.8, 2], hole, { bevel: 0.4 }),
        ...both(s => block([s * 62, 0, 0], [22, 143, 77], webbing, { bevel: 2 })), ...both(s => block([s * 62, 34, 39], [27, 17, 6], polymer, { bevel: 1.6 })),
        limb(curve([[-38, 68, 0, 11, 2.6], [-32, 88, 0, 11, 3.2], [0, 95, 0, 11, 3.6], [32, 88, 0, 11, 3.2], [38, 68, 0, 11, 2.6]]), webbing, { side: [0, 0, 1], sides: 10, square: 3, flat: true }),
        block([0, -10, 45.6], [62, 62, 1.8], tint(0x3d6a4c, 'fabric'), { bevel: 0.5 }), block([0, -10, 47], [42, 14, 1.8], pale, { bevel: 0.3 }), block([0, -10, 47], [14, 42, 1.9], pale, { bevel: 0.3 }),
        ...both(s => sideHand(s, { section: [98, 37, 14], y: 22, held })),
      ],
      rest: { position: [0, -0.185, -0.45], turn: held }, wide: true,
    };
  },
};

// A disc set into the side of something long: `a` is the way it faces, `d` how far out it lies.
function disc(a, d, z, radius, mat) { return { ...rod(-0.5, 0.5, radius, mat, { x: Math.cos(a) * d, y: Math.sin(a) * d, sides: 14 }), position: [Math.cos(a) * d / 1000, BORE + Math.sin(a) * d / 1000, z / 1000], rotation: [Math.sin(a) > 0 ? -Math.PI / 2 : Math.PI / 2, Math.asin(Math.cos(a)), 0] }; }
function uprightRod(x, z, y0, y1, radius, mat) { return { ...rod(-(y1 - y0) / 2, (y1 - y0) / 2, radius, mat, { x, y: (y0 + y1) / 2 }), position: [x / 1000, BORE + (y0 + y1) / 2000, z / 1000], rotation: [Math.PI / 2, 0, 0] }; }

// Moulded capitals as strokes in a 1 by 1 box, read from in front (so mirrored in x).
const strokes = {
  F: [[0, 0, 0, 1], [0, 1, 1, 1], [0, 0.52, 0.8, 0.52]], R: [[0, 0, 0, 1], [0, 1, 0.9, 1], [0.9, 1, 0.9, 0.5], [0.9, 0.5, 0, 0.5], [0.35, 0.5, 1, 0]],
  O: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0], [1, 0, 0, 0]], N: [[0, 0, 0, 1], [0, 1, 1, 0], [1, 0, 1, 1]], T: [[0, 1, 1, 1], [0.5, 1, 0.5, 0]],
  W: [[0, 1, 0.22, 0], [0.22, 0, 0.5, 0.7], [0.5, 0.7, 0.78, 0], [0.78, 0, 1, 1]], A: [[0, 0, 0.5, 1], [0.5, 1, 1, 0], [0.2, 0.36, 0.8, 0.36]],
  D: [[0, 0, 0, 1], [0, 1, 0.7, 1], [0.7, 1, 1, 0.7], [1, 0.7, 1, 0.3], [1, 0.3, 0.7, 0], [0.7, 0, 0, 0]], E: [[0, 0, 0, 1], [0, 1, 1, 1], [0, 0.5, 0.8, 0.5], [0, 0, 1, 0]],
  M: [[0, 0, 0, 1], [0, 1, 0.5, 0.35], [0.5, 0.35, 1, 1], [1, 1, 1, 0]], Y: [[0, 1, 0.5, 0.5], [1, 1, 0.5, 0.5], [0.5, 0.5, 0.5, 0]],
};
function lettering(rows, { size: [w, h], gap, lines, at }) {
  const mat = tint(0x7d8a5f, 'polymer');
  return rows.flatMap((row, r) => [...row].flatMap((letter, i) => (strokes[letter] ?? []).map(([x0, y0, x1, y1]) => {
    // Seen from the front, right is towards -x.
    const left = (row.length - 1) * gap / 2 - i * gap, a = [left + w / 2 - x0 * w, lines[r] - h / 2 + y0 * h], b = [left + w / 2 - x1 * w, lines[r] - h / 2 + y1 * h];
    const x = (a[0] + b[0]) / 2, [z, yaw] = at(x);
    return block([x, (a[1] + b[1]) / 2, z], [Math.hypot(b[0] - a[0], b[1] - a[1]) + 2.2, 2.2, 1.8], mat, { bevel: 0, rotation: [0, yaw, Math.atan2(b[1] - a[1], b[0] - a[0])] });
  })));
}

export const toolModels = Object.fromEntries(Object.entries(makers).map(([id, make]) => {
  const model = make(), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (const part of model.parts) if (part.role !== 'hand' && part.only !== 'world') { const { min, max } = partBounds(part); min.forEach((v, i) => { low[i] = Math.min(low[i], v); }); max.forEach((v, i) => { high[i] = Math.max(high[i], v); }); }
  return [id, { ...model, size: high.map((v, i) => v - low[i]) }];
}));
// The parts seen in the hand, and those of the thing thrown or put down.
export const heldParts = id => toolModels[id].parts.filter(p => p.only !== 'world');
export const worldParts = id => toolModels[id].parts.filter(p => p.role !== 'hand' && p.only !== 'hand');
