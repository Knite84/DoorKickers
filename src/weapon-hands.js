// Gloved hands for the first-person firearms, as parts (src/weapon-parts.js). Each finger is
// bent joint by joint until it lies against the thing held, so the hands wrap whatever grip,
// fore-end or magazine well they are given. Millimetres throughout, y from the bore line.
import { limb, tint } from './weapon-parts.js';

export const gloveColors = { glove: tint(0x5b5a50, 'glove'), pad: tint(0x36393a, 'rubber'), strap: tint(0x34362f, 'fabric'), cuff: tint(0x525a47, 'fabric'), sleeve: tint(0x656d56, 'fabric') };

const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// Turns v about an axis.
const spin = (v, k, t) => { const c = Math.cos(t), s = Math.sin(t), x = cross(k, v), d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c); return v.map((q, i) => q * c + x[i] * s + k[i] * d); };

// Finger bones (first, middle, end) and glove radius, index to little finger.
const fingers = [[43, 26, 21, 10.2], [47, 29, 22, 10.6], [44, 27, 22, 10.2], [35, 20, 19, 9.2]];

// Distance from a point to a rounded rectangle `a` by `b` (half sizes).
export function sectionDistance([u, v], [a, b, r]) {
  const x = Math.abs(u) - a + r, y = Math.abs(v) - b + r;
  return Math.hypot(Math.max(x, 0), Math.max(y, 0)) + Math.min(Math.max(x, y), 0) - r;
}
// Joint positions of one finger bent round the section, starting at the knuckle.
export function wrapFinger(start, bones, radius, section, limits = [1.2, 1.75, 1.3]) {
  const joints = [start]; let angle = 0;
  bones.forEach((length, i) => {
    const from = joints.at(-1), clear = t => { for (let k = 1; k <= 6; k++) { const p = [from[0] - Math.sin(t) * length * k / 6, from[1] + Math.cos(t) * length * k / 6]; if (sectionDistance(p, section) < radius - 1.5) return false; } return true; };
    let bend = limits[i]; while (bend > -0.5 && !clear(angle + bend)) bend -= 0.03;
    angle += bend; joints.push([from[0] - Math.sin(angle) * length, from[1] + Math.cos(angle) * length]);
  });
  return joints;
}

// One hand. The section held lies across `along` (the direction from little finger to index):
// `out` points to the side the knuckles are on and `round` the way the fingers set off, with
// half sizes section = [out, round, corner radius]. `at` is the point on the axis level with
// the index finger. `knuckle` is where along `round` the knuckles sit; `wrist` and `thumb` are
// [along, out, round] points; `elbow` is a direction in the gun's frame. `index` lays the first
// finger along a path of its own (outside a trigger guard). `sections` gives each finger a
// section of its own, for things that are not the same all the way along, such as a grenade.
// `lean` slides everything along `round` as it goes along the hand, so that a hand laid slantwise
// keeps each finger centred on the thing held. A real wrist bends about 35 degrees towards the
// little finger and no more: `wrist` and `elbow` together must keep to that (tested).
export function hand({ at, along, out, round, section, sections, knuckle = 0, wrist, thumb, elbow, index, extra = {}, reach = 330, grip = 20.5, skip = 0, lean = 0 }) {
  const c = gloveColors, parts = [], o = { role: 'hand', ...extra };
  const S = unit(along), U = unit(out), V = unit(round), to = ([s, u, v]) => add(add(add(at, S, s), U, u), V, v + lean * s);
  const put = (points, mat, more) => limb(points.map(([p, a, b]) => [...p, a, b]), mat, { ...o, ...more });
  const base = section[0] + 11;
  fingers.forEach(([l1, l2, l3, r], i) => {
    if (i < skip) return;
    const s = -i * grip - (i === 3 ? -1.5 : 0);
    let path;
    if (i === 0 && index) path = [to([0, base, knuckle]), ...index];
    else path = wrapFinger([base - (i === 3 ? 1 : 0), knuckle - [1, 0, 2, 6][i]], [l1, l2, l3], r, sections?.[i] ?? section).map(([u, v]) => to([s, u, v]));
    // Round the joints: each bend becomes two points either side of it.
    const line = [[path[0], r * 1.12]];
    for (let k = 1; k < path.length - 1; k++) { const back = unit(add(path[k - 1], path[k], -1)), on = unit(add(path[k + 1], path[k], -1)); line.push([add(path[k], back, 13), r * 0.96], [add(path[k], back, 4.5), r * 1.04], [add(path[k], on, 4.5), r * 1.02], [add(path[k], on, 12), r * 0.93]); }
    line.push([path.at(-1), r * 0.86]);
    parts.push(put(line, c.glove, { side: S, sides: 8 }));
    // Knuckle guard, and a pad on the back of the first bone.
    const away = add(path[0], U, r * 0.55), ahead = unit(add(path[1], path[0], -1));
    parts.push(put([[add(away, ahead, -7), r * 0.8, r * 0.62], [add(away, ahead, 7), r * 0.8, r * 0.62]], c.pad, { side: S, sides: 6 }));
    if (!(i === 0 && index)) { const m = add(add(path[0], add(path[1], path[0], -1), 0.62), U, r * 0.42); parts.push(put([[add(m, ahead, -6), r * 0.72, r * 0.6], [add(m, ahead, 6), r * 0.72, r * 0.6]], c.pad, { side: S, sides: 6 })); }
  });
  // Back of the hand and palm, from the knuckles to the wrist.
  // It leaves the knuckles straight back, then turns to the wrist; a hand that lies along the thing
  // held, as on a shotgun's stock, has its wrist beside the knuckles and would twist, so it goes direct.
  const mid = -grip * 1.45, W = to(wrist), K = to([mid, base + 1, knuckle - 6]), behind = add(W, K, -1).reduce((sum, v, i) => sum - v * V[i], 0);
  const bow = behind > 30 ? add(add(K, V, -34), U, 4) : add(add(K, add(W, K, -1), 0.5), U, 5);
  const q = t => K.map((v, i) => v * (1 - t) ** 2 + 2 * bow[i] * t * (1 - t) + W[i] * t * t);
  parts.push(put([[q(0), 40, 11], [q(0.2), 41.5, 14], [q(0.45), 41, 17], [q(0.7), 37, 19], [q(0.88), 32, 20], [q(1), 29, 20]], c.glove, { side: S, sides: 14, square: 2.6 }));
  // Thumb, with the muscle at its root buried in the palm.
  const t = thumb.map(to), widths = [17, 14.5, 12, 11.2, 9.4];
  parts.push(put(t.map((p, i) => [p, widths[Math.min(i + widths.length - t.length, widths.length - 1)]]), c.glove, { side: S, sides: 10 }));
  // Wrist strap, cuff and sleeve, widening towards the elbow.
  const E = unit(elbow), arm = d => add(W, E, d), half = unit(add(E, unit(add(W, K, -1)))), wide = S;
  parts.push(put([[add(W, half, -8), 29.5, 21], [add(W, half, 4), 30, 22]], c.glove, { side: wide, sides: 14, square: 2.4 }));
  parts.push(put([[add(W, half, 1), 32, 24], [add(W, half, 8), 32.5, 25], [arm(24), 32, 27.5], [arm(44), 32, 29]], c.strap, { side: wide, sides: 14, square: 2.3, flat: true }));
  parts.push(put([[arm(38), 35, 32], [arm(42), 38.5, 35.5], [arm(58), 39.5, 36.5], [arm(62), 37, 34]], c.cuff, { side: wide, sides: 14, square: 2.1, flat: true }));
  const sleeve = [[56, 36, 33.5], [80, 39, 37], [120, 41, 39], [170, 43, 41.5], [230, 47, 45.5], [330, 52, 50], ...(reach > 330 ? [[reach, 54, 52]] : [])];
  parts.push(put(sleeve.map(([d, a, b]) => [arm(d), a, b]), c.sleeve, { side: wide, sides: 14, square: 2.1, folds: 2.4 }));
  return parts;
}

// The firing hand on a pistol grip: [width, depth, corner] of the grip, `top` its axis at the
// level of the index finger, `rake` how far it leans back, `rest` where the trigger finger lies.
export function gripHand({ size: [w, d, r], top, rake, rest, elbow = [0.24, -0.34, 1], ...more }) {
  const s = Math.sin(rake), c = Math.cos(rake), a = w / 2, b = d / 2;
  return hand({
    at: top, along: [0, c, -s], out: [1, 0, 0], round: [0, -s, -c], section: [a, b, r], knuckle: -b * 0.5,
    wrist: [-52, a + 1, -b - 60], elbow, index: rest,
    thumb: [[-14, a - 2, -b - 34], [4, a - 10, -b - 21], [13, -a - 3, -b - 5], [15, -a - 13, 4], [13, -a - 11, 28]], ...more,
  });
}
// The support hand under a fore-end `w` wide and `h` high whose middle is at [x, y, z]. `yaw` turns
// the hand to follow the forearm, so the fingers cross the fore-end slantwise.
export function foreHand({ size: [w, h, r], at: [x, y, z], elbow = [-0.5, -0.5, 1], yaw = -0.45, ...more }) {
  const a = h / 2, b = w / 2, up = [0, 1, 0], pitch = [1, 0, 0];
  const tilt = v => spin(spin(v, up, -yaw), pitch, -0.08);
  return hand({
    at: [x, y, z - 30], along: tilt([0, 0, -1]), out: tilt([0, -1, 0]), round: tilt([1, 0, 0]), lean: -Math.tan(yaw), section: [a, b / Math.cos(yaw), r], knuckle: -b * 0.55,
    wrist: [-58, a + 14, -b - 44], elbow, extra: { moves: 'support' }, reach: 520,
    thumb: [[-46, a + 6, -b - 34], [-26, a - 8, -b - 22], [-4, 4, -b - 12], [20, -4, -b - 10], [42, -8, -b - 9]], ...more,
  });
}
// The support hand wrapped over the firing hand on a pistol, thumb forward along the frame.
export function pistolSupport({ size: [w, d, r], top, rake, elbow = [-0.42, -0.42, 1], ...more }) {
  const s = Math.sin(rake), c = Math.cos(rake), a = w / 2 + 15, b = d / 2 + 17;
  return hand({
    at: add(top, [0, c, -s], -21), along: [0, c, -s], out: [-1, 0, 0], round: [0, -s, -c], section: [a, b, r + 12], knuckle: b * 0.15,
    wrist: [-56, a + 6, -b - 44], elbow, extra: { moves: 'support' },
    thumb: [[-8, a + 6, -b - 6], [14, a + 2, -b * 0.4], [27, a - 4, 8], [31, a - 6, 30], [31, a - 8, 50]], ...more,
  });
}
// The support hand on a vertical foregrip.
export function postHand({ size: [w, d, r], top, rake = 0, elbow = [-0.42, -0.4, 1], ...more }) {
  const s = Math.sin(rake), c = Math.cos(rake), a = w / 2, b = d / 2;
  return hand({
    at: top, along: [0, c, -s], out: [-1, 0, 0], round: [0, -s, -c], section: [a, b, r], knuckle: -b * 0.1,
    wrist: [-52, a + 2, -b - 56], elbow, extra: { moves: 'support' },
    thumb: [[-14, a, -b - 34], [4, a - 8, -b - 21], [14, -a + 6, -b - 9], [14, -a - 11, -2], [6, -a - 10, 20]], ...more,
  });
}
