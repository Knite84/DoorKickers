// Drawn-only site dressing as plain triangle data. No Three.js here.
//
//   map.slopes          ramps (same shape as map.stairs); foot support comes from
//                       stairHeight in src/world.js, collision from the earth steps
//                       src/destruction.js builds under them. Drawn here as lawn.
//   map.retainingWalls  { from, to, top: [a, b], bottom: [a, b] } in metres: a
//                       stucco wall with a brick cap; the slabs behind it collide.
//   map.screens         { from, to, bottom, top }: porch screen panels, see-through.
//
//   map.outskirts       the same shape as a slope plus `kind`: ground past the map's edge
//                       that nobody can reach (street, neighbours' lawns). No collision.
//   map.farTrees        [x, z] of simple boundary trees standing on it.
//
// Triangles are { kind, points: [[x, y, z] x3] }, wound so the front face points
// outward. Kinds: lawn, stucco, brick, screen.

export const siteKinds = ['lawn', 'paving', 'stucco', 'brick', 'screen', 'turf', 'asphalt', 'kerb'];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const triangleNormal = ([a, b, c]) => cross(sub(b, a), sub(c, a));

// Height of a ramp's surface at a plan point (the same rule as stairHeight).
export function rampHeight(ramp, [x, z]) {
  const dx = ramp.to[0] - ramp.from[0], dz = ramp.to[1] - ramp.from[1];
  const t = Math.max(0, Math.min(1, ((x - ramp.from[0]) * dx + (z - ramp.from[1]) * dz) / (dx * dx + dz * dz)));
  return ramp.bottom + t * (ramp.top - ramp.bottom);
}

// Iron fences and edging (drawn only), as axis-aligned boxes:
//   map.fences  { from, to, bottom: [a, b], height? }  plan points in metres; `bottom` is the
//               ground height at each end. Posts every 2.4 m, two rails, one picket per 0.12 m.
//   map.curbs   { from, to, y, width? }                a low concrete edging laid on a slab.
// Boxes are { kind: 'post' | 'rail' | 'picket' | 'curb', center, size }.
export const fenceKinds = ['post', 'rail', 'picket', 'curb'];
export const fence = { height: 1.2, postSpacing: 2.4, post: 0.07, rail: 0.03, picket: 0.02, picketGap: 0.1, curbWidth: 0.12, curbHeight: 0.05 };

export function fenceFor(map) {
  const out = [], f = fence;
  const add = (kind, from, to, y0, y1, across) => {
    // A box from `from` to `to` (axis-aligned), between heights y0 and y1, `across` thick.
    const x = Math.abs(to[0] - from[0]) >= Math.abs(to[1] - from[1]);
    const length = Math.max(x ? Math.abs(to[0] - from[0]) : Math.abs(to[1] - from[1]), across);
    out.push({ kind, center: [(from[0] + to[0]) / 2, (y0 + y1) / 2, (from[1] + to[1]) / 2], size: x ? [length, y1 - y0, across] : [across, y1 - y0, length] });
  };
  for (const run of map.fences ?? []) {
    const [ax, az] = run.from, [bx, bz] = run.to, length = Math.hypot(bx - ax, bz - az);
    if (length < 1e-6) continue;
    const height = run.height ?? f.height, ground = t => run.bottom[0] + t * (run.bottom[1] - run.bottom[0]);
    const at = t => [ax + (bx - ax) * t, az + (bz - az) * t];
    const bays = Math.max(1, Math.round(length / f.postSpacing));
    for (let i = 0; i < bays; i++) {
      const t0 = i / bays, t1 = (i + 1) / bays, low = Math.min(ground(t0), ground(t1)), top = low + height;
      for (const y of [low + 0.18, top - 0.14]) add('rail', at(t0), at(t1), y - f.rail / 2, y + f.rail / 2, f.rail);
      const count = Math.max(1, Math.floor(length / bays / (f.picket + f.picketGap)));
      for (let j = 0; j < count; j++) {
        const t = t0 + (j + 0.5) / count * (t1 - t0), p = at(t), g = ground(t);
        add('picket', p, p, g, top + 0.06, f.picket);
      }
    }
    for (let i = 0; i <= bays; i++) {
      const t = i / bays, p = at(t), top = Math.max(ground(Math.max(0, t - 1 / bays)), ground(Math.min(1, t + 1 / bays)), ground(t)) + height;
      add('post', p, p, ground(t), top + 0.1, f.post);
    }
  }
  for (const curb of map.curbs ?? []) {
    const width = curb.width ?? f.curbWidth;
    add('curb', curb.from, curb.to, curb.y, curb.y + f.curbHeight, width);
    // lengthen so corners meet
    const box = out[out.length - 1], x = box.size[0] > box.size[2];
    box.size[x ? 0 : 2] += width;
  }
  return out;
}

// Height of the ground just outside the map, for the trees that stand there.
export function outskirtHeight(map, [x, z]) {
  const under = (map.outskirts ?? []).find(({ center, size }) => Math.abs(x - center[0]) <= size[0] / 2 && Math.abs(z - center[1]) <= size[1] / 2);
  return under ? rampHeight(under, [x, z]) : 0;
}

export function siteFor(map) {
  const out = [];
  function face(kind, polygon, outward) {
    for (let i = 1; i < polygon.length - 1; i++) {
      let points = [polygon[0], polygon[i], polygon[i + 1]];
      const normal = triangleNormal(points);
      if (Math.hypot(...normal) < 1e-9) continue;
      if (dot(normal, outward) < 0) points = [points[0], points[2], points[1]];
      out.push({ kind, points });
    }
  }
  // Lawn: the ramp's top, plus skirts down to the ground on all four sides
  // (hidden where they meet a neighbour, visible at the map edge).
  for (const ramp of [...map.slopes ?? [], ...map.outskirts ?? []]) {
    const [cx, cz] = ramp.center, [w, d] = ramp.size;
    const corners = [[cx - w / 2, cz - d / 2], [cx + w / 2, cz - d / 2], [cx + w / 2, cz + d / 2], [cx - w / 2, cz + d / 2]];
    const top = corners.map(c => [c[0], rampHeight(ramp, c), c[1]]);
    const surface = ramp.kind ?? (ramp.paving ? 'paving' : 'lawn');
    const start = out.length;
    face(surface, top, [0, 1, 0]);
    corners.forEach((a, i) => {
      const b = corners[(i + 1) % 4], ta = top[i], tb = top[(i + 1) % 4];
      if (ta[1] < 0.01 && tb[1] < 0.01) return;
      face(surface, [[a[0], 0, a[1]], [b[0], 0, b[1]], tb, ta], [b[1] - a[1], 0, -(b[0] - a[0])]);
    });
    if (ramp.kind) for (let i = start; i < out.length; i++) out[i].beyond = true;
  }
  // Retaining walls: a 0.2 m stucco wall from the low grade to the high grade,
  // under a 0.3 m brick cap standing 0.1 m proud of the high grade.
  for (const wall of map.retainingWalls ?? []) {
    const [ax, az] = wall.from, [bx, bz] = wall.to, length = Math.hypot(bx - ax, bz - az);
    if (length < 1e-6) continue;
    const ux = (bx - ax) / length, uz = (bz - az) / length, nx = -uz, nz = ux; // n: one side
    const [topA, topB] = wall.top, [lowA, lowB] = wall.bottom;
    const slab = (half, bottomA, bottomB, upA, upB, kind) => {
      const at = (x, z, s, y) => [x + nx * half * s, y, z + nz * half * s];
      const lo = s => [at(ax, az, s, bottomA), at(bx, bz, s, bottomB)], hi = s => [at(ax, az, s, upA), at(bx, bz, s, upB)];
      for (const s of [-1, 1]) {
        const [a0, b0] = lo(s), [a1, b1] = hi(s);
        face(kind, [a0, b0, b1, a1], [nx * s, 0, nz * s]);
      }
      const [a1, b1] = hi(-1), [c1, d1] = hi(1);
      face(kind, [a1, b1, d1, c1], [0, 1, 0]);
      for (const [end, s] of [[0, -1], [1, 1]]) {
        const p = end ? [bx, bz] : [ax, az], y0 = end ? bottomB : bottomA, y1 = end ? upB : upA;
        face(kind, [at(p[0], p[1], -1, y0), at(p[0], p[1], 1, y0), at(p[0], p[1], 1, y1), at(p[0], p[1], -1, y1)], [ux * s, 0, uz * s]);
      }
    };
    slab(0.1, lowA - 0.05, lowB - 0.05, topA, topB, 'stucco');
    slab(0.15, topA, topB, topA + 0.1, topB + 0.1, 'brick');
  }
  // Screens: one panel per run, facing both ways (drawn double-sided).
  for (const screen of map.screens ?? []) {
    const [ax, az] = screen.from, [bx, bz] = screen.to;
    face('screen', [[ax, screen.bottom, az], [bx, screen.bottom, bz], [bx, screen.top, bz], [ax, screen.top, az]], [-(bz - az), 0, bx - ax]);
  }
  return out;
}

// Keep the existing trunk footprint. Forks climb out from its upper section
// and end inside separate sprays, so light can pass between the lower limbs.
export function treeBranches(trees) {
  const limbs = [], crowns = [];
  trees.forEach(({ position: [x,z], base, height, canopy: r, trunk }, i) => {
    const y = base + height - r;
    for (let j=0; j<9; j++) {
      const a = i*1.73 + j*2.4;
      const reach = r * (j<5 ? .47+.13*Math.cos(2*a) : j<8 ? .33 : .09);
      const rise = r * (-.28 + .09*j + .105*Math.sin(3*a));
      const start = [x, y + rise - .57*r, z];
      const elbow = [x + .42*reach*Math.cos(a-.34), y + rise - .24*r, z + .42*reach*Math.sin(a-.34)];
      const end = [x + reach*Math.cos(a), y + rise, z + reach*Math.sin(a)];
      limbs.push({ from:start, to:elbow, radius:trunk*.41 },
        { from:elbow, to:end, radius:trunk*.22 });
      crowns.push({ center:end, radius:r*(.54+.09*Math.cos(a*4)), angle:a });
    }
  });
  return { limbs, crowns };
}
