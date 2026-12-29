// Plan geometry for neighborhoods: smooth outlines, and evenly spaced lots along the streets.
// Pure, so the drawing script, the tests and later the game can share it.

// A curve through every given point (Catmull-Rom), as short straight pieces.
export function smooth(points, closed = false, steps = 6) {
  const n = points.length, at = i => closed ? points[(i + n) % n] : points[Math.min(n - 1, Math.max(0, i))], out = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let s = 0; s < steps; s++) {
    const t = s / steps, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push([0, 1].map(k => Math.round(50 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)) / 100));
  }
  if (!closed) out.push(points[n - 1]);
  return out;
}

export function inside([x, z], polygon) {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j], az = a[1], bz = b[1];
    if (az > z !== bz > z && x < (b[0] - a[0]) * (z - az) / (bz - az) + a[0]) hit = !hit;
  }
  return hit;
}
export const distanceToLine = (point, line, closed = false) => {
  // Asked many thousands of times when a neighborhood is laid out, so it is plain arithmetic.
  const px = point[0], pz = point[1];
  let best = Infinity;
  for (let i = closed ? 0 : 1; i < line.length; i++) {
    const a = line[(i || line.length) - 1], b = line[i], dx = b[0] - a[0], dz = b[1] - a[1], ax = px - a[0], az = pz - a[1];
    let t = (ax * dx + az * dz) / (dx * dx + dz * dz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = ax - t * dx, ez = az - t * dz, d = ex * ex + ez * ez;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
};

// A turned rectangle. Local +z is the front, toward the street.
export function rectangle([x, z], [w, d], yaw = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]);
}
const place = ([x, , z], [a, b], yaw) => [x + a * Math.cos(yaw) + b * Math.sin(yaw), z - a * Math.sin(yaw) + b * Math.cos(yaw)];
export const lotOutline = lot => rectangle(place(lot.position, [0, lot.offset ?? 0], lot.yaw), lot.size, lot.yaw);
export const houseOutline = lot => rectangle(place(lot.position, lot.houseOffset ?? [0, 0], lot.yaw), lot.house, lot.yaw);

export function overlap(a, b) {   // convex shapes that only touch don't count
  for (const shape of [a, b]) for (let i = 0; i < shape.length; i++) {
    const [x1, z1] = shape[i], [x2, z2] = shape[(i + 1) % shape.length], n = [z2 - z1, x1 - x2], length = Math.hypot(...n);
    const span = s => { const d = s.map(p => (p[0] * n[0] + p[1] * n[1]) / length); return [Math.min(...d), Math.max(...d)]; };
    const [a1, a2] = span(a), [b1, b2] = span(b);
    if (a2 <= b1 + 0.05 || b2 <= a1 + 0.05) return false;
  }
  return true;
}
// Points along each edge, for testing a shape against curved things.
export const around = (shape, step = 2) => shape.flatMap(([x1, z1], i) => {
  const [x2, z2] = shape[(i + 1) % shape.length], n = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / step);
  return Array.from({ length: n }, (_, k) => [x1 + (x2 - x1) * k / n, z1 + (z2 - z1) * k / n]);
});

const front = 3.6 + 3;   // from the middle of the street to a lot: half the road, then verge and sidewalk
// Whether a lot stays clear of the streets, the water, the edge and the lots already there.
export function lotFits(lot, { roads, water, bounds }, others) {
  // What is farther off than any lot reaches needs no closer look.
  const [x0, , z0] = lot.position, reach = Math.hypot(...lot.size) / 2 + Math.abs(lot.offset ?? 0) + 24;
  others = others.filter(o => Math.hypot(o.position[0] - x0, o.position[2] - z0) < reach + Math.hypot(...o.size) / 2 + Math.abs(o.offset ?? 0));
  roads = roads.filter(road => distanceToLine([x0, z0], road.points) < reach);
  water = water.filter(body => distanceToLine([x0, z0], body.points, true) < reach || inside([x0, z0], body.points));
  const outline = lotOutline(lot), edge = around(outline);
  return outline.every(([x, z]) => x > bounds.minX && x < bounds.maxX && z > bounds.minZ && z < bounds.maxZ)
    && !others.some(other => overlap(outline, lotOutline(other)))
    && roads.every(road => edge.every(p => distanceToLine(p, road.points) > front - 0.7 && (!road.court || Math.hypot(p[0] - road.points.at(-1)[0], p[1] - road.points.at(-1)[1]) > road.court + 1)))
    && water.every(body => around(houseOutline(lot)).every(p => !inside(p, body.points) && distanceToLine(p, body.points, true) > 9))
    && water.every(body => !inside(place(lot.position, [0, -lot.size[1] / 2 + 6], lot.yaw), body.points));
}

// Adds a lot every `spacing` metres on both sides of each street, wherever one fits.
export function fillLots({ roads, water, chosen, bounds, size = [30, 36], spacing = 31 }) {
  const lots = [...chosen], houses = [[18, 13], [16, 12], [20, 11], [15, 14]], place = { roads, water, bounds };
  let number = 1;
  for (const road of roads) for (const side of [1, -1]) {
    let since = Infinity;
    for (let i = 1; i < road.points.length; i++) {
      const [ax, az] = road.points[i - 1], [bx, bz] = road.points[i], length = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / length, dz = (bz - az) / length;
      for (let along = 0; along < length; along += 1, since += 1) {
        if (since < spacing) continue;
        const away = front + size[1] / 2, nx = -dz * side, nz = dx * side;   // from the street toward the lot
        const position = [ax + dx * along + nx * away, 0, az + dz * along + nz * away].map(n => Math.round(n * 100) / 100);
        const lot = { id: `L${String(number).padStart(3, '0')}`, position, yaw: Math.round(Math.atan2(-nx, -nz) * 1e4) / 1e4, size, house: houses[number * 7 % houses.length], houseOffset: [0, 2] };
        if (lot.yaw === 3.1416 || lot.yaw === -3.1416) lot.yaw = Math.PI;
        if (lotFits(lot, place, lots)) { lots.push(lot); number++; since = 0; }
      }
    }
  }
  return lots;
}
