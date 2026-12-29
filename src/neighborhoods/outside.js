// The neighborhood around one full house: its ground, what blocks the way, and what a shot meets.
// No Three.js here; src/neighborhood-mesh.js draws the same data.
//
// Everything is in the house's own frame (its map's metres), which is the neighborhood's moved to
// the house's lot. The house's map keeps its own lot to itself: inside `map.bounds` nothing here
// decides the ground.
import { around, distanceToLine, houseOutline, inside, rectangle } from './layout.js';

const street = 3.2;            // height of the streets and front yards
const radius = 0.28;           // a person, as in movePlayer
const blend = 8;               // the ground runs into the lot's own slopes over this distance
const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));
const smoothstep = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const kerb = { depth: 0.08, width: 0.16 };
export const sidewalk = { from: 4.96, to: 6.46 };   // from the middle of the street
export const garage = { width: 6, depth: 3 };       // stands in front of the house, toward its right

// `edge(x, z)` is the height of the house's own ground at the edge of its lot.
export function createOutside(area, id, bounds, { edge = () => street, fences = [], apron = null } = {}) {
  const lot = area.lots.find(l => l.id === id), [ox, , oz] = lot.position;
  if (lot.yaw) throw new Error('The full house must not be turned.');
  const home = ([x, z]) => [x - ox, z - oz], move = points => points.map(home);
  const lake = move(area.water[0].points), islands = area.islands.map(i => ({ ...i, points: move(i.points) })), woods = area.woods.map(w => ({ ...w, points: move(w.points) }));
  const roads = area.roads.map(road => ({ ...road, points: move(road.points) }));
  const limits = { minX: area.bounds.minX - ox, maxX: area.bounds.maxX - ox, minZ: area.bounds.minZ - oz, maxZ: area.bounds.maxZ - oz };
  const roam = { minX: limits.minX + 8, maxX: limits.maxX - 8, minZ: limits.minZ + 8, maxZ: limits.maxZ - 8 };
  const inLot = ([x, z], margin = 0) => x >= bounds.minX - margin && x <= bounds.maxX + margin && z >= bounds.minZ - margin && z <= bounds.maxZ + margin;
  const toRoad = p => Math.min(...roads.map(r => Math.min(distanceToLine(p, r.points) - r.width / 2, r.court ? Math.hypot(p[0] - r.points.at(-1)[0], p[1] - r.points.at(-1)[1]) - r.court : Infinity)));

  // ---- Ground: flat by the water, then a bank up to street level.
  function plain(p) {
    const d = distanceToLine(p, lake, true);
    if (!inside(p, lake)) return street * clamp((d - 15.8) / 10.4);
    for (const { points } of islands) if (inside(p, points)) return Math.min(2, distanceToLine(p, points, true) * 0.25);
    return Math.max(-1.5, -d * 0.4);
  }
  function shape(x, z) {
    let height = plain([x, z]);
    const nx = clamp(x, bounds.minX, bounds.maxX), nz = clamp(z, bounds.minZ, bounds.maxZ), away = Math.hypot(x - nx, z - nz);
    if (away < blend && height >= 0) { const own = edge(x < 0 ? -1 : 1, nz); height = own + (height - own) * smoothstep(away / blend); }
    // The lot's street lies below its kerbs; so does ours beside it, coming up level a little way on.
    if (apron && z > apron[0] - 1e-6 && z < apron[1] + 1e-6) height -= kerb.depth * (1 - smoothstep((Math.abs(x) - bounds.maxX) / 14));
    return height;
  }
  // Heights are kept on a grid, fine around the lot. People walk on exactly the triangles drawn.
  const lines = (min, max, low, high, extra) => {
    const out = new Set(extra);
    for (let v = min; v < max; v += 5) if (v < low || v > high) out.add(v);
    for (let v = low; v <= high; v++) out.add(v);
    return Float64Array.from([...out, max].sort((a, b) => a - b));
  };
  const beyond = 60;   // ground past the edge people can reach
  const xs = lines(limits.minX - beyond, limits.maxX + beyond, -30, 30, [bounds.minX, bounds.maxX]);
  const zs = lines(limits.minZ - beyond, limits.maxZ + beyond, -42, 42, [bounds.minZ, bounds.maxZ, -9.2, -0.48, 2.92, ...(apron ? [apron[0] - kerb.width, apron[0], apron[1], apron[1] + kerb.width] : [])]);
  const heights = new Float32Array(xs.length * zs.length);
  xs.forEach((x, i) => zs.forEach((z, j) => { heights[i * zs.length + j] = shape(x, z); }));
  const cellOf = (list, v) => { let a = 0, b = list.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (list[m] <= v) a = m; else b = m; } return a; };
  function height([x, z]) {
    const i = cellOf(xs, x), j = cellOf(zs, z), n = zs.length, at = i * n + j;
    const u = clamp((x - xs[i]) / (xs[i + 1] - xs[i])), w = clamp((z - zs[j]) / (zs[j + 1] - zs[j]));
    const h00 = heights[at], h01 = heights[at + 1], h10 = heights[at + n], h11 = heights[at + n + 1];
    return w >= u ? h00 + w * (h01 - h00) + u * (h11 - h01) : h00 + u * (h10 - h00) + w * (h11 - h10);
  }

  // ---- Closed houses. Each is a box and a smaller one for its garage, turned as its lot is.
  const houses = area.lots.filter(l => l !== lot).map((l, n) => {
    const [w, d] = l.house, [a, b] = l.houseOffset ?? [0, 0], c = Math.cos(l.yaw), s = Math.sin(l.yaw);
    const x = l.position[0] - ox + a * c + b * s, z = l.position[2] - oz - a * s + b * c;
    const at = (across, forward) => [x + across * c + forward * s, z - across * s + forward * c];
    const corners = houseOutline(l).map(home), base = height(at(0, d / 2 + 1));
    return { id: l.id, n, x, z, yaw: l.yaw, c, s, w, d, at, base, low: Math.min(base, ...corners.map(height)) - 0.3, walls: n % 3 === 0 && !l.building ? 5.7 : 3,
      garage: { x1: w / 2 - 0.4 - garage.width, x2: w / 2 - 0.4, z1: d / 2, z2: d / 2 + garage.depth }, lotFront: l.size[1] / 2 + (l.offset ?? 0) - b };
  });

  // ---- Trees: two in each yard, the woods, and a belt along the edge of the neighborhood.
  const trees = [];
  let seed = 5; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const walls = houses.map(h => rectangle([h.x, h.z], [h.w + 7, h.d + 9], h.yaw));
  const near = (p, h) => Math.hypot(p[0] - h.x, p[1] - h.z) < 26;
  function tree(p, size) {
    if (inLot(p, 3) || toRoad(p) < 4 || houses.some((h, i) => near(p, h) && inside(p, walls[i]))) return;
    const y = height(p); if (y < 0.2 && distanceToLine(p, lake, true) < 2 || y < 0) return;
    trees.push({ position: p, y, size, trunk: 0.18 * size });
  }
  for (const h of houses) for (const side of [-1, 1]) tree(h.at(side * (h.w / 2 + 3.6 + random()), -4 - random() * 9), 0.8 + random() * 0.5);
  for (const { points } of [...woods, ...islands]) {
    const px = points.map(p => p[0]), pz = points.map(p => p[1]);
    for (let x = Math.min(...px); x < Math.max(...px); x += 7.5) for (let z = Math.min(...pz); z < Math.max(...pz); z += 7.5) { const p = [x + random() * 5, z + random() * 5], size = 0.9 + random() * 0.7; if (inside(p, points)) tree(p, size); }
  }
  const belt = around([[limits.minX, limits.minZ], [limits.maxX, limits.minZ], [limits.maxX, limits.maxZ], [limits.minX, limits.maxZ]], 6);
  for (const [x, z] of belt) for (const out of [4, 13]) {
    const k = out + random() * 7, p = [x + (x <= limits.minX ? -k : x >= limits.maxX ? k : 0), z + (z <= limits.minZ ? -k : z >= limits.maxZ ? k : 0)];
    tree([p[0] + random() * 3, p[1] + random() * 3], 1.1 + random() * 0.8);
  }

  // ---- What blocks the way, sorted into squares so that only what is near is looked at.
  const CELL = 8, squares = new Map(), key = (i, j) => i * 4096 + j;
  function file(item, x1, z1, x2, z2) {
    for (let i = Math.floor((x1 - 1) / CELL); i <= Math.floor((x2 + 1) / CELL); i++) for (let j = Math.floor((z1 - 1) / CELL); j <= Math.floor((z2 + 1) / CELL); j++) {
      if (!squares.has(key(i, j))) squares.set(key(i, j), []);
      squares.get(key(i, j)).push(item);
    }
  }
  const none = [], nearby = (x, z) => squares.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? none;
  function block([x, z], [w, d], yaw, low, top, kind) {
    const c = Math.cos(yaw), s = Math.sin(yaw), ex = (w * Math.abs(c) + d * Math.abs(s)) / 2, ez = (w * Math.abs(s) + d * Math.abs(c)) / 2;
    file({ kind, x, z, c, s, hw: w / 2, hd: d / 2, low, top }, x - ex, z - ez, x + ex, z + ez);
  }
  for (const h of houses) {
    block([h.x, h.z], [h.w, h.d], h.yaw, h.low, h.base + h.walls, 'house');
    block(h.at((h.garage.x1 + h.garage.x2) / 2, (h.garage.z1 + h.garage.z2) / 2), [garage.width, garage.depth], h.yaw, h.low, h.base + 2.7, 'house');
  }
  for (const t of trees) block(t.position, [t.trunk * 2, t.trunk * 2], 0, t.y - 0.3, t.y + 2.2 * t.size, 'tree');
  for (const { from, to, bottom, height: tall = 1.2 } of fences) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.max(1, Math.ceil(length / 2));   // short pieces, since a fence follows a slope
    for (let i = 0; i < n; i++) {
      const p = t => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t], y = t => bottom[0] + (bottom[1] - bottom[0]) * t;
      const [a, b] = [p(i / n), p((i + 1) / n)];
      block([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [Math.max(0.06, Math.abs(b[0] - a[0])), Math.max(0.06, Math.abs(b[1] - a[1]))], 0, Math.min(y(i / n), y((i + 1) / n)), Math.min(y(i / n), y((i + 1) / n)) + tall, 'fence');
    }
  }
  lake.forEach((b, i) => { const a = lake[(i || lake.length) - 1]; file({ kind: 'shore', a, b }, Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])); });

  // How far to push a person out of a turned box, or null when clear of it.
  function outOf(box, x, z) {
    const dx = x - box.x, dz = z - box.z, a = dx * box.c - dz * box.s, b = dx * box.s + dz * box.c;
    let na = a - clamp(a, -box.hw, box.hw), nb = b - clamp(b, -box.hd, box.hd), depth;
    const gap = Math.hypot(na, nb);
    if (gap >= radius) return null;
    if (gap > 1e-9) { na /= gap; nb /= gap; depth = radius - gap; }
    else {
      const ga = box.hw - Math.abs(a), gb = box.hd - Math.abs(b);
      if (ga < gb) { na = Math.sign(a) || 1; nb = 0; depth = ga + radius; } else { na = 0; nb = Math.sign(b) || 1; depth = gb + radius; }
    }
    return depth > 1e-7 ? [(na * box.c + nb * box.s) * depth, (nb * box.c - na * box.s) * depth] : null;
  }
  function offWater(items, x, z) {
    let best = Infinity, spot = null;
    for (const { kind, a, b } of items) {
      if (kind !== 'shore') continue;
      const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)), q = [a[0] + dx * t, a[1] + dz * t], d = Math.hypot(x - q[0], z - q[1]);
      if (d < best) { best = d; spot = q; }
    }
    if (best > 3) return null;
    const wet = inside([x, z], lake);
    if (!wet && best >= radius - 1e-7 || best < 1e-9) return null;
    const k = (wet ? -radius : radius) / best;
    return [spot[0] + (x - spot[0]) * k - x, spot[1] + (z - spot[1]) * k - z];
  }
  // Whether there is room to stand, with `pad` metres to everything, and whether a straight walk is clear.
  function free([x, z], pad = 0.3) {
    for (const box of nearby(x, z)) {
      if (box.kind === 'shore') {
        const dx = box.b[0] - box.a[0], dz = box.b[1] - box.a[1], t = clamp(((x - box.a[0]) * dx + (z - box.a[1]) * dz) / (dx * dx + dz * dz || 1));
        if (Math.hypot(x - box.a[0] - dx * t, z - box.a[1] - dz * t) < pad) return false;
        continue;
      }
      const dx = x - box.x, dz = z - box.z, a = Math.abs(dx * box.c - dz * box.s) - box.hw, b = Math.abs(dx * box.s + dz * box.c) - box.hd;
      if (Math.hypot(Math.max(0, a), Math.max(0, b)) < pad) return false;
    }
    return height([x, z]) > 0.01 || !inside([x, z], lake);
  }
  function open(a, b, pad = 0.3) {
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25));
    for (let i = 1; i <= steps; i++) { const p = [a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps]; if (inLot(p) && i < steps && !inLot(a) && !inLot(b) || !free(p, pad)) return false; }
    return true;
  }
  // Whether the ground, a closed house or a tree hides b from a. On the lot its own walls decide.
  function hides(a, b) {
    if (inLot([a[0], a[2]]) && inLot([b[0], b[2]])) return false;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    return length > 0.01 && !!ray(a, b.map((v, i) => (v - a[i]) / length), length - 0.02);
  }
  // Where a step from `from` to `to` ends: along a wall or the shore instead of into it.
  function slide(from, to, feet = 0, tall = 1.8) {
    let [x, z] = to;
    const push = () => {
      const items = nearby(x, z); let moved = false;
      for (const box of items) {
        if (box.kind === 'shore' || feet >= box.top - 0.02 || feet + tall <= box.low) continue;
        const by = outOf(box, x, z); if (by) { x += by[0]; z += by[1]; moved = true; }
      }
      const by = offWater(items, x, z); if (by) { x += by[0]; z += by[1]; moved = true; }
      return moved;
    };
    for (let i = 0; i < 6; i++) if (!push()) return [x, z];
    const [sx, sz] = [x, z];   // a corner too tight to settle in: stay put
    return push() && Math.hypot(x - sx, z - sz) > 1e-3 ? [...from] : [x, z];
  }

  // The first thing out here that a straight line meets: { distance, kind, normal } or null.
  function ray(origin, direction, reach = 80) {
    let best = null; const seen = new Set(), flat = Math.hypot(direction[0], direction[2]);
    for (let d = 0; d <= reach; d += 2) for (const box of nearby(origin[0] + direction[0] * d, origin[2] + direction[2] * d)) {
      if (box.kind === 'shore' || box.kind === 'fence' || seen.has(box)) continue;
      seen.add(box);
      const ox1 = origin[0] - box.x, oz1 = origin[2] - box.z, o = [ox1 * box.c - oz1 * box.s, origin[1], ox1 * box.s + oz1 * box.c], v = [direction[0] * box.c - direction[2] * box.s, direction[1], direction[0] * box.s + direction[2] * box.c];
      const low = [-box.hw, box.low, -box.hd], top = [box.hw, box.top, box.hd]; let first = 0, last = best?.distance ?? reach, axis = -1;
      for (let i = 0; i < 3 && first <= last; i++) {
        if (Math.abs(v[i]) < 1e-9) { if (o[i] < low[i] || o[i] > top[i]) last = -1; continue; }
        const a = (low[i] - o[i]) / v[i], b = (top[i] - o[i]) / v[i];
        if (Math.min(a, b) > first) { first = Math.min(a, b); axis = i; }
        last = Math.min(last, Math.max(a, b));
      }
      if (first > last || axis < 0) continue;
      const n = [0, 0, 0]; n[axis] = -Math.sign(v[axis]);
      best = { distance: first, kind: box.kind, normal: [n[0] * box.c + n[2] * box.s, n[1], n[2] * box.c - n[0] * box.s] };
    }
    const above = d => { const p = [origin[0] + direction[0] * d, origin[2] + direction[2] * d]; return inLot(p) || origin[1] + direction[1] * d > Math.max(height(p), 0); };
    const end = best?.distance ?? reach, step = flat > 0.05 ? 1 : 0.25;
    for (let d = step; d < end + step; d += step) if (!above(Math.min(d, end))) {
      let a = Math.max(0, d - step), b = Math.min(d, end);
      for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (above(m)) a = m; else b = m; }
      return { distance: b, kind: 'ground', normal: [0, 1, 0] };
    }
    return best;
  }
  // The same, as upright boxes for thrown things to bounce off: the ground under them, and what
  // they are about to touch in small squares, since a box here is never turned.
  function solids(low, high) {
    const mid = [(low[0] + high[0]) / 2, (low[2] + high[2]) / 2], out = [], cell = 0.2;
    if (!inLot(mid)) out.push({ center: [mid[0], Math.max(height(mid), 0) - 0.5, mid[1]], size: [high[0] - low[0] + 1, 1, high[2] - low[2] + 1] });
    for (const box of nearby(...mid)) {
      if (box.kind === 'shore' || box.top < low[1] || box.low > high[1]) continue;
      for (let x = Math.floor(low[0] / cell); x <= high[0] / cell; x++) for (let z = Math.floor(low[2] / cell); z <= high[2] / cell; z++) {
        const dx = (x + 0.5) * cell - box.x, dz = (z + 0.5) * cell - box.z;
        if (Math.abs(dx * box.c - dz * box.s) <= box.hw && Math.abs(dx * box.s + dz * box.c) <= box.hd) out.push({ center: [(x + 0.5) * cell, (box.low + box.top) / 2, (z + 0.5) * cell], size: [cell, box.top - box.low, cell] });
      }
    }
    return out;
  }
  function placeName(p) {
    const close = roads.map(r => [distanceToLine(p, r.points), r.name]).sort((a, b) => a[0] - b[0])[0];
    return close[0] < 14 ? close[1] : woods.some(w => inside(p, w.points)) ? 'Woods' : distanceToLine(p, lake, true) < 16 ? 'Lakeside' : area.name;
  }
  return {
    bounds, limits, roam, lake, islands, woods, roads, houses, trees, grid: { xs, zs, heights },
    fences, inLot, toRoad, free, open, hides, slide, ray, solids, placeName, height,
    // The ground under someone out here; null on the lot, whose own map decides.
    support: p => inLot(p) ? null : height(p),
    footing: p => toRoad(p) < sidewalk.to - 3.6 ? 'concrete' : 'grass',
  };
}
