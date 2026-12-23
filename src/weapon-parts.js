// Building blocks for the first-person firearms, as plain data (no Three.js, so shapes can
// be tested in Node). src/weapon-models.js puts them together; src/weapon-mesh.js draws them.
//
// Guns are written in millimetres: x right, y up from the bore line, z back (the muzzle is
// at negative z). The constructors turn that into parts in metres in the weapon's own frame,
// where the bore runs at y = 0.03. Every part has { shape, position, color, finish }, plus:
//   box       size, rotation    a block with chamfered edges
//   cylinder  radius, length    along z
//   profile   outline, holes, depth, axis, bevel, steps
//                               an outline cut to shape and extruded, edges softened. axis 'x':
//                               a side view of [z, y] points; 'z': a cross-section of [x, y]
//                               points; 'y': a plan of [z, x] points
//   turned    outline, sides    a lathe outline of [z, radius] points
//   sweep     path, side        rounded sections { p, r: [across, thick] } along a path: fingers,
//                               palms, sleeves. `side` is the direction of `across`; `folds` creases it like cloth,
//                               `flat` ends it square instead of domed
// `role` and `moves` are explained in src/weapon-models.js.

export const BORE = 0.03;
// Finishes: [roughness, metalness]. Anodised parts are kept only half metallic: a fully
// metallic part goes black indoors, where reflections are dimmed.
export const finishes = {
  metal: [0.5, 0.35], steel: [0.36, 0.6], polymer: [0.78, 0], rubber: [0.95, 0], dark: [0.9, 0], fabric: [1, 0],
  glove: [0.85, 0], wood: [0.5, 0], brass: [0.35, 0.7], glass: [0.12, 0.2],
};
// Materials: [colour, finish]. Blacks are lighter than real ones so the shapes stay readable.
export const mats = {
  black: [0x3b3f41, 'metal'], gunmetal: [0x454b4f, 'metal'], steel: [0x5a6165, 'steel'], bright: [0x8d9496, 'steel'],
  polymer: [0x34383a, 'polymer'], rubber: [0x25282a, 'rubber'], hole: [0x0d0f10, 'dark'], glass: [0x18242c, 'glass'], brass: [0xb58b3c, 'brass'],
};
export const tint = (color, finish = 'metal') => [color, finish];

const mm = v => v / 1000, up = y => BORE + y / 1000;
const part = (shape, [color, finish], extra, data) => ({ shape, color, finish, ...data, ...extra });
const spread = o => { const { x, y, holes, bevel, steps, sides, corner, side, square, folds, flat, ...rest } = o; return rest; };   // role, moves, rotation

// Rounds the corners of a polygon. Points are [a, b] or [a, b, radius]; `corner` is the
// radius of points that name none. Radii shrink where an edge is too short for them.
export function outline(points, corner = 0) {
  const out = [], n = points.length;
  for (let i = 0; i < n; i++) {
    const p = points[i], a = points[(i + n - 1) % n], b = points[(i + 1) % n], radius = p[2] ?? corner;
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    if (!(radius > 0) || la < 1e-9 || lb < 1e-9) { out.push([p[0], p[1]]); continue; }
    const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
    const angle = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))), turn = Math.PI - angle;
    if (turn < 0.05 || angle < 0.05) { out.push([p[0], p[1]]); continue; }
    const cut = Math.min(radius / Math.tan(angle / 2), la * 0.49, lb * 0.49), r = cut * Math.tan(angle / 2);
    const mid = [ua[0] + ub[0], ua[1] + ub[1]], ml = Math.hypot(...mid), reach = r / Math.sin(angle / 2);
    const c = [p[0] + mid[0] / ml * reach, p[1] + mid[1] / ml * reach];
    const from = Math.atan2(p[1] + ua[1] * cut - c[1], p[0] + ua[0] * cut - c[0]);
    let sweep = Math.atan2(p[1] + ub[1] * cut - c[1], p[0] + ub[0] * cut - c[0]) - from;
    if (sweep > Math.PI) sweep -= 2 * Math.PI; if (sweep < -Math.PI) sweep += 2 * Math.PI;
    const steps = Math.max(1, Math.ceil(Math.abs(sweep) / 0.42));
    for (let k = 0; k <= steps; k++) out.push([c[0] + Math.cos(from + sweep * k / steps) * r, c[1] + Math.sin(from + sweep * k / steps) * r]);
  }
  return out;
}
const scaled = (points, dy) => points.map(([a, b]) => [mm(a), dy ? up(b) : mm(b)]);

// A block centred at [x, y, z].
export const block = ([x, y, z], [w, h, l], mat, o = {}) => part('box', mat, spread(o), { position: [mm(x), up(y), mm(z)], size: [mm(w), mm(h), mm(l)], bevel: mm(o.bevel ?? Math.min(0.9, Math.min(w, h, l) * 0.2)) });
// A rod along z from z0 to z1.
export const rod = (z0, z1, radius, mat, o = {}) => part('cylinder', mat, spread(o), { position: [mm(o.x ?? 0), up(o.y ?? 0), mm((z0 + z1) / 2)], radius: mm(radius), length: mm(Math.abs(z1 - z0)), ...(o.sides ? { sides: o.sides } : {}) });
// A side view cut to shape, `width` thick, centred on x.
export const slab = (width, points, mat, o = {}) => part('profile', mat, spread(o), { axis: 'x', position: [mm(o.x ?? 0), 0, 0], depth: mm(width), outline: scaled(outline(points, o.corner), true), holes: (o.holes ?? []).map(h => scaled(outline(h, o.corner), true)), bevel: mm(o.bevel ?? 1), steps: o.steps ?? 1 });
// A cross-section of [x, y] points carried from z0 to z1.
export const bar = (z0, z1, points, mat, o = {}) => part('profile', mat, spread(o), { axis: 'z', position: [0, 0, mm((z0 + z1) / 2)], depth: mm(Math.abs(z1 - z0)), outline: scaled(outline(points, o.corner), true), holes: [], bevel: mm(o.bevel ?? 0.8), steps: o.steps ?? 1 });
// A plan view of [z, x] points, `height` thick, centred at height y.
export const plate = (height, y, points, mat, o = {}) => part('profile', mat, spread(o), { axis: 'y', position: [0, up(y), 0], depth: mm(height), outline: scaled(outline(points, o.corner)), holes: (o.holes ?? []).map(h => scaled(outline(h, o.corner))), bevel: mm(o.bevel ?? 0.6), steps: o.steps ?? 1 });
// A lathe outline of [z, radius] points about a line along z.
export const lathe = (points, mat, o = {}) => part('turned', mat, spread(o), { position: [mm(o.x ?? 0), up(o.y ?? 0), 0], outline: points.map(([z, r]) => [mm(z), mm(r)]), sides: o.sides ?? 20 });
// Rounded sections along a path of [x, y, z, across, thick].
export const limb = (points, mat, o = {}) => part('sweep', mat, spread(o), { position: [0, 0, 0], path: points.map(([x, y, z, a, b = a]) => ({ p: [mm(x), up(y), mm(z)], r: [mm(a), mm(b)] })), side: o.side ?? [1, 0, 0], sides: o.sides ?? 10, square: o.square ?? 2, ...(o.folds ? { folds: mm(o.folds) } : {}), ...(o.flat ? { flat: true } : {}) });

// ---- Small assemblies shared by many guns --------------------------------------------------

// A Picatinny rail as one toothed side outline, `y` at the top of the teeth.
export function picatinny(z0, z1, y, mat, { width = 21, height = 7, down = false, ...o } = {}) {
  const s = down ? -1 : 1, points = [[z0, y - s * height]], count = Math.floor((z1 - z0) / 10), start = z0 + (z1 - z0 - count * 10) / 2;
  for (let i = 0; i < count; i++) { const z = start + i * 10; points.push([z + 0.2, y - s * 2.8], [z + 2.2, y - s * 2.8], [z + 2.6, y], [z + 7.6, y], [z + 8, y - s * 2.8]); }
  points.push([z1, y - s * 2.8], [z1, y - s * height]);
  return slab(width, points, mat, { bevel: 0, detail: 'rail', ...o });
}
// Slots along z as holes for a slab or plate: rounded ends, `y` their middle.
export const slots = (z0, z1, y, { length = 32, height = 7, pitch = 40 } = {}) => {
  const count = Math.max(1, Math.floor((z1 - z0 + pitch - length) / pitch)), start = (z0 + z1 - (count - 1) * pitch) / 2, h = height / 2, l = length / 2;
  return Array.from({ length: count }, (_, i) => [[-l, -h * 0.4], [h * 0.8 - l, -h], [l - h * 0.8, -h], [l, -h * 0.4], [l, h * 0.4], [l - h * 0.8, h], [h * 0.8 - l, h], [-l, h * 0.4]].map(([a, b]) => [start + i * pitch + a, y + b]));
};
// A pin or button through the side: round, from x0 to x1.
export const pin = (x0, x1, y, z, radius, mat, o = {}) => ({ ...rod(z - Math.abs(x1 - x0) / 2, z + Math.abs(x1 - x0) / 2, radius, mat, { x: (x0 + x1) / 2, y, ...o }), rotation: [0, Math.PI / 2, 0] });
// An open-ended tube: outside, crown and a dark bore you can see into.
export const hollow = (z0, z1, radius, inner, mat, o = {}) => [
  lathe([[z1, 0], [z1, radius - 0.8], [z1 - 0.8, radius], [z0 + 0.8, radius], [z0, radius - 0.8], [z0, inner], [z0 + 6, inner]], mat, o),
  lathe([[z0 + 5.8, inner], [z0 + 6, 0]], mats.hole, { ...o, sides: 12 }),
];
// A smooth curve through points (Catmull-Rom), `steps` pieces per span.
export function curve(points, steps = 4) {
  const out = [], n = points.length;
  for (let i = 0; i < n - 1; i++) {
    const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(n - 1, i + 2)]];
    for (let k = 0; k < steps; k++) { const t = k / steps, t2 = t * t, t3 = t2 * t; out.push(b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); }
  }
  out.push([...points[n - 1]]);
  return out;
}

// ---- Measuring -----------------------------------------------------------------------------

// The box a part fills, as { min, max } in metres.
export function partBounds(p) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const add = (x, y, z) => [x, y, z].forEach((v, i) => { min[i] = Math.min(min[i], v); max[i] = Math.max(max[i], v); });
  const [x, y, z] = p.position;
  if (p.shape === 'box') {
    const [w, h, l] = p.size.map(v => v / 2);
    for (const a of [-w, w]) for (const b of [-h, h]) for (const c of [-l, l]) { const q = turn([a, b, c], p.rotation); add(x + q[0], y + q[1], z + q[2]); }
  } else if (p.shape === 'cylinder') {
    const l = p.length / 2, r = p.radius;
    for (const a of [-r, r]) for (const b of [-r, r]) for (const c of [-l, l]) { const q = turn([a, b, c], p.rotation); add(x + q[0], y + q[1], z + q[2]); }
  } else if (p.shape === 'turned') {
    for (const [a, r] of p.outline) { add(x - r, y - r, z + a); add(x + r, y + r, z + a); }
  } else if (p.shape === 'profile') {
    const d = p.depth / 2;
    for (const [a, b] of p.outline) for (const c of [-d, d]) p.axis === 'x' ? add(x + c, y + b, z + a) : p.axis === 'z' ? add(x + a, y + b, z + c) : add(x + b, y + c, z + a);
  } else for (const { p: q, r } of p.path) { const w = Math.max(...r); add(q[0] - w, q[1] - w, q[2] - w); add(q[0] + w, q[1] + w, q[2] + w); }
  return { min, max };
}
// Rotates a point by [x, y, z] angles in Three's default XYZ order.
export function turn([x, y, z], rotation) {
  if (!rotation) return [x, y, z];
  const [a, b, c] = rotation;
  [x, y] = [x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c)];
  [x, z] = [x * Math.cos(b) + z * Math.sin(b), -x * Math.sin(b) + z * Math.cos(b)];
  [y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
  return [x, y, z];
}
