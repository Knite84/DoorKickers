// Gloved hands for the first-person firearms, as parts (src/weapon-parts.js). Each finger is
// bent joint by joint until it lies against the thing held, so the hands wrap whatever grip,
// fore-end or magazine well they are given. Millimetres throughout, y from the bore line.
import { BORE, curve, limb, tint } from './weapon-parts.js';

export const gloveColors = {
  glove: tint(0x716957, 'glove'), strap: tint(0x41413a, 'fabric'),
  cuff: tint(0x535743, 'fabric'), sleeve: tint(0x62684f, 'fabric'),
};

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

const metres = ([x, y, z]) => [x / 1000, BORE + y / 1000, z / 1000];

// Round a bend inside the available bone length. On the little finger the old
// fixed offsets overlapped, making the mesh turn back on itself.
function fingerLine(path, r) {
  const line = [[path[0], r * 1.13, r * 1.22]];
  for (let k = 1; k < path.length - 1; k++) {
    const p = path[k], before = add(path[k - 1], p, -1), after = add(path[k + 1], p, -1);
    const a = add(p, unit(before), Math.min(13, Math.hypot(...before) * 0.46));
    const b = add(p, unit(after), Math.min(13, Math.hypot(...after) * 0.46));
    const bend = t => p.map((v, j) => a[j] * (1 - t) ** 2 + 2 * v * t * (1 - t) + b[j] * t * t);
    const width = r * (k === 1 ? 1 : 0.92);
    line.push([a, width * 0.95, width], [bend(0.34), width * 1.04, width * 1.08],
      [bend(0.66), width * 1.04, width * 1.06], [b, width * 0.94, width * 0.96]);
  }
  line.push([path.at(-1), r * 0.89, r * 0.81]);
  return line;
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
export function hand({ at, along, out, round, section, sections, knuckle = 0, wrist, thumb, thumbForward = false, elbow, index, extra = {}, reach = 330, grip = 20.5, skip = 0, lean = 0 }) {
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
    const indexed = i === 0 && !!index;
    // Some straight trigger-finger guides only specify two landmarks. Split
    // their second segment so the distal joint can still flex independently.
    if (path.length === 3) path.splice(2, 0, add(path[1], add(path[2], path[1], -1), 0.55));
    const finger = put(fingerLine(path, r), c.glove, {
      panel: 'finger', digit: i, side: S, sides: 12, square: 2.23,
      joints: path.map(metres), indexed,
    });
    // Target directions, not positions. The rig rotates the phalanges
    // without changing their lengths. The little finger stays more curled.
    finger.directions = [0, 1, 2].map(j => {
      if (indexed) {
        const forward = unit(add(path[j + 1], path[j], -1));
        return unit(add(add(forward, S, [-0.23, -0.24, 0.04][j]), U, [0.04, -0.35, -1.65][j]));
      }
      const curl = 0.13 * (j + 1) + 0.07 * i;
      return unit(add(add(V.map(v => v * Math.cos(curl)), U, -Math.sin(curl)), S, (1.4 - i) * 0.105));
    });
    parts.push(finger);
  });
  // Back of the hand and palm, from the knuckles to the wrist.
  // It leaves the knuckles straight back, then turns to the wrist; a hand that lies along the thing
  // held, as on a shotgun's stock, has its wrist beside the knuckles and would twist, so it goes direct.
  const mid = -grip * 1.45, W = to(wrist), K = to([mid, base + 1, knuckle - 6]), behind = add(W, K, -1).reduce((sum, v, i) => sum - v * V[i], 0);
  const bow = behind > 30 ? add(add(K, V, -34), U, 4) : add(add(K, add(W, K, -1), 0.5), U, 5);
  const q = t => K.map((v, i) => v * (1 - t) ** 2 + 2 * bow[i] * t * (1 - t) + W[i] * t * t);
  const palm = put([[q(0), 41, 12], [q(0.2), 42, 15], [q(0.45), 41, 18], [q(0.7), 37, 20], [q(0.88), 32, 21], [q(1), 29, 20]], c.glove, { panel: 'palm', side: S, sides: 14, square: 2.45, out: U, round: V });
  parts.push(palm);
  // The thumb flares into the heel of the palm. A second sample between
  // joints softens its outline where it crosses the handle.
  const widths = [18, 16.5, 12.9, 11.4, 9.6].slice(-thumb.length);
  const thumbLine = amount => thumb.map(([s, u, v], i) => {
    const spread = amount * (i / (thumb.length - 1)) ** 1.5;
    const centre = to([s + spread * 36, u - spread * 6, v - spread * 20]);
    // Bury the root towards the wrist so the thumb flows into the palm.
    const p = i === 0 ? add(centre, add(W, centre, -1), 0.35) : centre;
    return [...p, widths[i], widths[i] * 0.94];
  });
  const closed = thumbLine(0), spread = thumbForward ? closed : thumbLine(1);
  const landmarks = [0, closed.length - 3, closed.length - 2, closed.length - 1];
  const thumbPart = limb(curve(closed, 2), c.glove, {
    ...o, panel: 'thumb', digit: 4, side: S, sides: 16, square: 2.22,
    joints: landmarks.map(i => metres(closed[i])),
    directions: landmarks.slice(1).map((i, j) => {
      const direction = unit(add(spread[i].slice(0, 3), spread[landmarks[j]], -1));
      // A forward support thumb swings clear from its base, keeping its inward curl.
      return thumbForward ? spin(direction, [0, 1, 0], 0.38) : direction;
    }),
  });
  parts.push(thumbPart);
  // Keep the guides individually measurable. The renderer sews a complete
  // set together into one continuous surface, including the thumb socket.
  palm.digits = [...parts.filter(p => p.panel === 'finger'), thumbPart];
  // Wrist strap, cuff and sleeve, widening towards the elbow.
  const E = unit(elbow), arm = d => add(W, E, d), half = unit(add(E, unit(add(W, K, -1)))), wide = S;
  parts.push(put([[add(W, half, -8), 27, 18], [add(W, half, 8), 29, 21]], c.glove, { panel: 'wrist', side: wide, sides: 14, square: 2.4, flat: true }));
  parts.push(put([[add(W, half, 0), 31, 23], [add(W, half, 3), 33, 25], [arm(12), 32, 25], [arm(32), 33, 28], [arm(44), 32, 29]], c.strap, { panel: 'strap', side: wide, sides: 18, square: 2.3, flat: true }));
  parts.push(put([[arm(37), 34, 31], [arm(40), 38, 35], [arm(44), 38, 35], [arm(59), 39, 36], [arm(63), 37, 34]], c.cuff, { panel: 'cuff', side: wide, sides: 18, square: 2.1, flat: true }));
  const sleeve = [[56, 34, 31], [80, 39, 37], [120, 41, 39], [170, 43, 41.5], [230, 47, 45.5], [330, 52, 50], ...(reach > 330 ? [[reach, 54, 52]] : [])];
  parts.push(put(sleeve.map(([d, a, b]) => [arm(d), a, b]), c.sleeve, { panel: 'sleeve', side: wide, sides: 16, square: 2.1, folds: 3.2, flat: true }));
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
  const halfWidth = b / Math.cos(yaw);
  const tilt = v => spin(spin(v, up, -yaw), pitch, -0.08);
  return hand({
    at: [x, y, z - 30], along: tilt([0, 0, -1]), out: tilt([0, -1, 0]), round: tilt([1, 0, 0]), lean: -Math.tan(yaw), section: [a, halfWidth, r], knuckle: -b * 0.55,
    wrist: [-58, a + 14, -b - 44], elbow, extra: { moves: 'support' }, reach: 520,
    thumbForward: true,
    thumb: [[-46, a + 6, -b - 34], [-29, a - 10, -halfWidth - 32], [-7, -4, -halfWidth - 31], [17, -14, -halfWidth - 24], [35, -8, -halfWidth - 10]], ...more,
  });
}
// The support hand wrapped over the firing hand on a pistol, thumb forward along the frame.
export function pistolSupport({ size: [w, d, r], top, rake, elbow = [-0.42, -0.42, 1], ...more }) {
  const s = Math.sin(rake), c = Math.cos(rake), a = w / 2 + 15, b = d / 2 + 17;
  return hand({
    at: add(top, [0, c, -s], -21), along: [0, c, -s], out: [-1, 0, 0], round: [0, -s, -c], section: [a, b, r + 12], knuckle: b * 0.15,
    wrist: [-56, a + 6, -b - 44], elbow, extra: { moves: 'support' },
    thumbForward: true,
    thumb: [[-8, a + 6, -b - 6], [14, a + 7, -b * 0.4], [27, a + 6, 8], [31, a + 1, 30], [31, a - 7, 50]], ...more,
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
