// Draws the neighborhood around a full house from src/neighborhoods/outside.js: ground, streets,
// closed houses, trees. Drawn only; walking and shots use the same data. Everything is merged by
// area, so that what is off screen is skipped and the rest takes few draw calls.
import * as THREE from 'three';
import { distanceToLine, inside } from './neighborhoods/layout.js';
import { garage, kerb, sidewalk } from './neighborhoods/outside.js';

const AREA = 175;   // metres; big enough to be few, small enough that much is off screen
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t)));
const colour = hex => new THREE.Color(hex).toArray();
const yard = colour(0x59734c), field = colour(0x93a875), bank = [1, 1, 1], wood = colour(0x55694a);
const siding = [0xd9d3c4, 0xb9c2c4, 0xc9b79a, 0xa9b3a0, 0xe2ded4, 0x9da7b0].map(colour), roofs = [0x4c4b4a, 0x5d534b, 0x47525a].map(colour);
const glass = colour(0x2c3a44), white = colour(0xeeeae0), door = colour(0x6b3f2c), brick = colour(0x7a5347), leaves = [0x4f6b3c, 0x5c7645, 0x466139].map(colour), bark = colour(0x5a5040);
const lampLight = { day: 0, dusk: 0.9, night: 1.1 };   // how strongly lit windows glow

// Triangles with a colour at each corner, gathered by area.
class Pile {
  areas = new Map();
  constructor(size = AREA) { this.size = size; }
  at(x, z) {
    const key = `${Math.floor(x / this.size)},${Math.floor(z / this.size)}`;
    if (!this.areas.has(key)) this.areas.set(key, { position: [], color: [] });
    return this.areas.get(key);
  }
  tri(area, a, b, c, ca, cb = ca, cc = ca) { area.position.push(...a, ...b, ...c); area.color.push(...ca, ...cb, ...cc); }
  quad(area, a, b, c, d, k, inner = k) { this.tri(area, a, b, c, k, k, inner); this.tri(area, a, c, d, k, inner, inner); }
  meshes(material, size = 3) {
    return [...this.areas.values()].filter(a => a.position.length).map(({ position, color }) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, size));
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, material); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; return mesh;
    });
  }
}

export function createNeighborhoodMesh(map, decorate, { grass, road } = {}) {
  const { outside } = map, { bounds, houses, trees, roads, woods, grid: { xs, zs, heights } } = outside;
  const group = new THREE.Group(), tops = new THREE.Group();   // tops: what hides people from above
  const lit = material => decorate(material, 0, { outdoor: true });
  const paint = (extra = {}) => lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, ...extra }));
  const height = (x, z) => outside.height([x, z]);
  const fromLot = (x, z) => Math.hypot(Math.max(0, Math.abs(x) - bounds.maxX), Math.max(0, bounds.minZ - z, z - bounds.maxZ));

  // Ground: the yard's own grass by the lot, lighter on the banks and farther off.
  const ground = new Pile(2 * AREA), n = zs.length;
  const tint = (x, z, h) => {
    const patch = 0.93 + 0.07 * Math.sin(x * 0.13 + 2 * Math.sin(z * 0.07)) * Math.sin(z * 0.11 + 1.3 * Math.sin(x * 0.05));
    const base = woods.some(w => inside([x, z], w.points)) ? wood : mix(yard, field, (fromLot(x, z) - 2) / 26);
    return mix(bank.map(v => v * mix([1], [0.72], (fromLot(x, z) - 2) / 26)[0]), base, (h - 2.9) / 0.28).map(v => v * patch);
  };
  const tints = xs.length * n, colours = Array(tints);
  xs.forEach((x, i) => zs.forEach((z, j) => { colours[i * n + j] = tint(x, z, heights[i * n + j] + (z > 0 && fromLot(x, z) < 15 ? kerb.depth : 0)); }));
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < n; j++) {
    const x = (xs[i] + xs[i - 1]) / 2, z = (zs[j] + zs[j - 1]) / 2;
    if (x > bounds.minX && x < bounds.maxX && z > bounds.minZ && z < bounds.maxZ) continue;
    const ids = [(i - 1) * n + j - 1, (i - 1) * n + j, i * n + j, i * n + j - 1];
    if (ids.every(id => heights[id] < -1)) continue;
    const [a, b, c, d] = [[i - 1, j - 1], [i - 1, j], [i, j], [i, j - 1]].map(([p, q], k) => [xs[p], heights[ids[k]], zs[q]]), k = ids.map(id => colours[id]), area = ground.at(x, z);
    ground.tri(area, a, b, c, k[0], k[1], k[2]); ground.tri(area, a, c, d, k[0], k[2], k[3]);
  }
  const lawn = new THREE.MeshStandardMaterial({ vertexColors: true }); lit(lawn);
  for (const mesh of ground.meshes(grass ? grass(lawn) : lawn)) group.add(mesh);

  // Streets, kerbs, sidewalks and driveways lie just over the ground, and closer to it by the lot,
  // where they meet the lot's own.
  const asphalt = new Pile(2 * AREA), concrete = new Pile(), grey = [1, 1, 1], pale = colour(0xaaa99d), pebble = colour(0xb9b7ac);
  const lift = (x, z, most) => most * Math.min(1, fromLot(x, z) / 8);
  const over = ([x, z], most) => [x, height(x, z) + lift(x, z, most), z];
  function strip(pile, points, from, to, most, k, skip = () => false) {
    const total = points.length;
    const normal = i => { const a = points[Math.max(0, i - 1)], b = points[Math.min(total - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
    const at = (i, d) => { const m = normal(i); return [points[i][0] + m[0] * d, points[i][1] + m[1] * d]; };
    for (let i = 1; i < total; i++) {
      const [a, b, c, d] = [at(i - 1, from), at(i - 1, to), at(i, to), at(i, from)], mid = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
      if (outside.inLot(mid) || skip(mid)) continue;
      const y = p => over(p, most); pile.quad(pile.at(...mid), y(a), y(b), y(c), y(d), k);
    }
  }
  // Pieces of about a metre, with a joint exactly at each edge of the lot, and on past the edge of the map.
  function pieces(line, road) {
    const points = line.map(p => [...p]), out = [];
    const onward = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [b[0] + (b[0] - a[0]) / l * 55, b[1] + (b[1] - a[1]) / l * 55]; };
    const leaves = ([x, z]) => x <= outside.limits.minX || x >= outside.limits.maxX || z <= outside.limits.minZ || z >= outside.limits.maxZ;
    if (leaves(points[0])) points.unshift(onward(points[1], points[0]));
    if (!road.court && leaves(points.at(-1))) points.push(onward(points.at(-2), points.at(-1)));
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]], length = Math.hypot(b[0] - a[0], b[1] - a[1]), stops = [0];
      const steps = Math.max(1, Math.round(length / 1.2)); for (let s = 1; s < steps; s++) stops.push(s / steps);
      for (const x of [bounds.minX, bounds.maxX]) { const t = (x - a[0]) / (b[0] - a[0]); if (t > 0.001 && t < 0.999) stops.push(t); }
      for (const t of stops.sort((p, q) => p - q)) out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    out.push(points.at(-1)); return out;
  }
  const ring = (road, r) => Array.from({ length: 41 }, (_, i) => { const [x, z] = road.points.at(-1), a = i / 40 * Math.PI * 2; return [x + r * Math.cos(a), z + r * Math.sin(a)]; });
  const paved = (p, but, margin) => roads.some(r => (r !== but && distanceToLine(p, r.points) < r.width / 2 + margin) || r.court && Math.hypot(p[0] - r.points.at(-1)[0], p[1] - r.points.at(-1)[1]) < r.court + margin);
  for (const road of roads) {
    const line = pieces(road.points, road), half = road.width / 2;
    strip(asphalt, line, -half, half, 0.03, grey);
    for (const side of [-1, 1]) {
      strip(concrete, line, side < 0 ? -half - kerb.width : half, side < 0 ? -half : half + kerb.width, 0.06, pebble, p => paved(p, road, 0));
      strip(concrete, line, side < 0 ? -sidewalk.to : sidewalk.from, side < 0 ? -sidewalk.from : sidewalk.to, 0.045, pale, p => paved(p, road, 0.1));
    }
    if (road.court) {
      const [x, z] = road.points.at(-1), rim = ring(road, road.court), area = asphalt.at(x, z), out = p => distanceToLine(p, road.points) < half + 0.1;
      for (let i = 1; i < rim.length; i++) asphalt.tri(area, over([x, z], 0.031), over(rim[i], 0.031), over(rim[i - 1], 0.031), grey);
      strip(concrete, rim, -kerb.width, 0, 0.06, pebble, out); strip(concrete, rim, -2.86, -1.36, 0.045, pale, out);
    }
  }
  for (const h of houses) {
    const middle = (h.garage.x1 + h.garage.x2) / 2, w = 2.5, end = h.lotFront + 3.05, start = h.garage.z2;
    for (let i = 0, steps = Math.max(1, Math.ceil((end - start) / 1.5)); i < steps; i++) {
      const z1 = start + (end - start) * i / steps, z2 = start + (end - start) * (i + 1) / steps, spot = h.at(middle, (z1 + z2) / 2);
      if (outside.toRoad(spot) < 0.05) break;
      concrete.quad(concrete.at(h.x, h.z), over(h.at(middle - w, z1), 0.052), over(h.at(middle - w, z2), 0.052), over(h.at(middle + w, z2), 0.052), over(h.at(middle + w, z1), 0.052), pale);
    }
  }
  const tar = lit(new THREE.MeshStandardMaterial({ color: 0x6d7076, roughness: 0.95 }));   // the same as the lot's own street
  for (const mesh of asphalt.meshes(road ? road(tar) : tar)) group.add(mesh);

  // Closed houses: walls, a hipped roof, a garage, windows and a front door.
  const solid = concrete, roofing = new Pile(), glow = new Pile(4 * AREA), shade = new Pile(2 * AREA);   // walls go with the concrete
  for (const h of houses) {
    const area = solid.at(h.x, h.z), top = roofing.at(h.x, h.z), lamps = glow.at(h.x, h.z), wall = siding[h.n % 6], lid = roofs[h.n % 3], { w, d, base } = h, high = base + h.walls;
    const at = (a, y, b) => { const [x, z] = h.at(a, b); return [x, y, z]; };
    const box = (a1, y1, b1, a2, y2, b2, k, pile = solid, into = area) => {
      pile.quad(into, at(a1, y1, b2), at(a2, y1, b2), at(a2, y2, b2), at(a1, y2, b2), k); pile.quad(into, at(a2, y1, b1), at(a1, y1, b1), at(a1, y2, b1), at(a2, y2, b1), k);
      pile.quad(into, at(a2, y1, b2), at(a2, y1, b1), at(a2, y2, b1), at(a2, y2, b2), k); pile.quad(into, at(a1, y1, b1), at(a1, y1, b2), at(a1, y2, b2), at(a1, y2, b1), k);
      pile.quad(into, at(a1, y2, b2), at(a2, y2, b2), at(a2, y2, b1), at(a1, y2, b1), k);
    };
    const roof = (a1, b1, a2, b2, y, rise) => {
      const e = 0.5, wide = a2 - a1 > b2 - b1, half = Math.min(a2 - a1, b2 - b1) / 2, f = y - 0.18;
      const rim = [[a1 - e, b1 - e], [a2 + e, b1 - e], [a2 + e, b2 + e], [a1 - e, b2 + e]], [A, B, C, D] = rim.map(([a, b]) => at(a, y, b)), [Al, Bl, Cl, Dl] = rim.map(([a, b]) => at(a, f, b));
      const R1 = wide ? at(a1 + half, y + rise, (b1 + b2) / 2) : at((a1 + a2) / 2, y + rise, b1 + half), R2 = wide ? at(a2 - half, y + rise, (b1 + b2) / 2) : at((a1 + a2) / 2, y + rise, b2 - half);
      const t = (...p) => roofing.tri(top, ...p, lid), q = (a, b, c, e4) => { t(a, b, c); t(a, c, e4); };
      if (wide) { q(D, C, R2, R1); q(B, A, R1, R2); t(C, B, R2); t(A, D, R1); } else { q(C, B, R1, R2); q(A, D, R2, R1); t(D, C, R2); t(B, A, R1); }
      for (const [a, b, bl, al] of [[D, C, Cl, Dl], [C, B, Bl, Cl], [B, A, Al, Bl], [A, D, Dl, Al]]) roofing.quad(top, al, bl, b, a, white);   // fascia
      roofing.quad(top, Al, Bl, Cl, Dl, white);
    };
    box(-w / 2, h.low, -d / 2, w / 2, high, d / 2, wall); roof(-w / 2, -d / 2, w / 2, d / 2, high, 2.3);
    const g = h.garage;
    box(g.x1, h.low, g.z1 - 0.2, g.x2, base + 2.7, g.z2, wall); roof(g.x1, g.z1 - 1, g.x2, g.z2, base + 2.7, 1.3);
    box(g.x1 + 0.4, base, g.z2, g.x2 - 0.4, base + 2.2, g.z2 + 0.05, white);
    for (const y of [0.55, 1.1, 1.65]) box(g.x1 + 0.5, base + y - 0.015, g.z2 + 0.05, g.x2 - 0.5, base + y + 0.015, g.z2 + 0.06, wall);
    box(w / 6, high + 0.8, -0.5, w / 6 + 0.9, high + 3, 0.5, brick, roofing, top);
    const pane = (a, y, b, side, across = false, wide = 1.6) => {   // one window; across: on a side wall
      const lightOn = (h.n * 7 + Math.round(a * 3) + Math.round(y * 5) + (across ? 11 : 0) + side) % 10 < 3, out = (near, far) => side > 0 ? [b + near, b + far] : [b - far, b - near];
      const panel = (m, near, far, k, pile, into) => { const [p, q] = out(near, far); if (across) box(p, y - m, a - m, q, y + 1.3 + m, a + wide + m, k, pile, into); else box(a - m, y - m, p, a + wide + m, y + 1.3 + m, q, k, pile, into); };
      panel(0.12, 0, 0.05, white); panel(0, 0.05, 0.09, lightOn ? [1, 1, 1] : glass, lightOn ? glow : solid, lightOn ? lamps : area);
      if (!across) { const [p, q] = out(0.09, 0.11); box(a + wide / 2 - 0.025, y, p, a + wide / 2 + 0.025, y + 1.3, q, white); }
    };
    for (let y = base + 0.9; y < high; y += 2.7) {
      for (const side of [-1, 1]) for (let a = -w / 2 + 1.2; a < w / 2 - 2; a += 3.4) {
        if (side > 0 && y < base + 2 && (a > g.x1 - 1.8 || a > -3.3 && a < 0.2)) continue;   // the garage and the front door
        pane(a, y, side * d / 2, side);
      }
      for (const side of [-1, 1]) for (const b of [-d / 4 - 0.8, d / 4 - 0.8]) pane(b, y, side * w / 2, side, true);
    }
    box(-1.35, base, d / 2, -0.05, base + 2.2, d / 2 + 0.04, white); box(-1.2, base, d / 2 + 0.04, -0.2, base + 2.1, d / 2 + 0.09, door); box(-1.6, h.low, d / 2, 0.2, base + 0.1, d / 2 + 1.2, pale);
    // A soft shade on the ground around the walls, in place of a real shadow.
    const dark = [0, 0, 0, 0.42], clear = [0, 0, 0, 0], spread = 1.5, floor = (a, b) => { const [x, z] = h.at(a, b); return [x, height(x, z) + 0.07, z]; };
    const edge = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
    edge.forEach(([a1, b1], i) => {
      const [a2, b2] = edge[(i + 1) % 4], far = (a, b) => [a + Math.sign(a) * spread, b + Math.sign(b) * spread], steps = 6;
      for (let s = 0; s < steps; s++) {
        const p = t => [a1 + (a2 - a1) * t, b1 + (b2 - b1) * t], f = t => { const [q, r] = [far(a1, b1), far(a2, b2)]; return [q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]; }, t1 = s / steps, t2 = (s + 1) / steps;
        const [A, B, C, D] = [floor(...p(t1)), floor(...p(t2)), floor(...f(t2)), floor(...f(t1))], sh = shade.at(h.x, h.z);
        shade.tri(sh, A, B, C, dark, dark, clear); shade.tri(sh, A, C, D, dark, clear, clear);
      }
    });
  }
  const lampMaterial = lit(new THREE.MeshStandardMaterial({ color: 0x2c3a44, roughness: 0.3, emissive: 0xffc27a, emissiveIntensity: 0 }));
  for (const mesh of solid.meshes(paint())) group.add(mesh);
  for (const mesh of glow.meshes(lampMaterial)) group.add(mesh);
  for (const mesh of shade.meshes(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), 4)) { mesh.receiveShadow = false; group.add(mesh); }

  // Trees: a trunk and three skirts of branches, each a little different.
  for (const [i, { position: [x, z], y, size, trunk }] of trees.entries()) {
    const area = roofing.at(x, z), sides = 7, turn = i * 1.7, k = leaves[i % 3].map(v => v * (0.88 + 0.24 * ((i * 37 % 100) / 100)));
    const circle = (r, h) => Array.from({ length: sides }, (_, s) => { const a = turn + s / sides * Math.PI * 2; return [x + r * Math.cos(a), h, z + r * Math.sin(a)]; });
    const low = circle(trunk * 1.2, y - 0.2), up = circle(trunk * 0.8, y + 1.7 * size);
    for (let s = 0; s < sides; s++) { const t = (s + 1) % sides; roofing.quad(area, low[t], low[s], up[s], up[t], bark); }
    for (const [r, from, to] of [[2.1, 1.3, 4], [1.6, 2.8, 5.4], [1.05, 4.3, 6.9]]) {
      const skirt = circle(r * size, y + from * size), tip = [x, y + to * size, z];
      for (let s = 0; s < sides; s++) { const t = (s + 1) % sides; roofing.tri(area, skirt[t], skirt[s], tip, k.map(v => v * 0.72), k.map(v => v * 0.72), k); roofing.tri(area, skirt[s], skirt[t], [x, y + (from + 0.4) * size, z], k.map(v => v * 0.45)); }
    }
  }
  for (const mesh of roofing.meshes(paint())) tops.add(mesh);

  // The lake in one colour, under the reflecting water of src/scene-sky.js and in place of it
  // where that is not drawn (the map, night vision).
  const shape = new THREE.Shape(outside.lake.map(([x, z]) => new THREE.Vector2(x, -z))), lake = new THREE.Mesh(new THREE.ShapeGeometry(shape), lit(new THREE.MeshStandardMaterial({ color: 0x3f7488, roughness: 0.4 })));
  lake.rotation.x = -Math.PI / 2; lake.position.y = 0.015; group.add(lake, tops);

  return {
    group,
    // From above it is only there for someone who has left the lot, and without what would hide them.
    update({ overview, away, time }) {
      group.visible = !overview || away; tops.visible = !overview;
      lampMaterial.emissiveIntensity = lampLight[time] ?? 0;
    },
  };
}
