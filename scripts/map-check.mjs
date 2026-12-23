// Looks for layout mistakes in one building: npm run map-check -- newhaven
// Lists furniture inside walls, doors, windows or other furniture; guard posts, patrols, captives
// and ways in that stand in something or on the wrong height; and rooms nobody can walk to.
// Also draws each floor, with the ground people can reach as blue dots, to views/map-<id>.html.
// These are hints, not a test: a small room or a rug under a table can be listed and be fine.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { maps, resolveMap } from '../src/maps/index.js';
import { createMission, intersectsBox, obstacles } from '../src/simulation.js';
import { defaults } from '../src/rules.js';
import { navigationFor, reachableCells } from '../src/navigation.js';
import { inside, propHeight, supportHeight } from '../src/world.js';

const id = process.argv[2];
if (!Object.hasOwn(maps, id ?? '')) { console.error(`Name a building: ${Object.keys(maps).join(', ')}`); process.exit(1); }
const map = resolveMap(id), state = createMission(map, { ...defaults, guardCount: 0 });
const height = item => item.elevation ?? 0, place = item => item.position ?? item.center;
const show = ([x, z]) => `(${x.toFixed(2)}, ${z.toFixed(2)})`;
const box = (item, growX = 0, growZ = 0) => { const [x, z] = place(item), [w, d] = item.size; return [x - w / 2 - growX, z - d / 2 - growZ, x + w / 2 + growX, z + d / 2 + growZ]; };
const overlap = (a, b) => Math.min(Math.min(a[2], b[2]) - Math.max(a[0], b[0]), Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
let found = 0;
const report = (...words) => { found++; console.log(words.join(' ')); };

map.props.forEach((prop, index) => {
  const own = box(prop), bottom = height(prop), top = bottom + (propHeight(prop) || 0.5), called = `${prop.kind} ${show(place(prop))} at ${bottom.toFixed(2)} m`;
  for (const wall of map.walls) if (overlap(own, box(wall)) > 0.012 && height(wall) < top && height(wall) + wall.height > bottom + 0.05) report('In a wall:', called);
  for (const other of map.props.slice(index + 1)) if (overlap(own, box(other)) > 0.012 && Math.abs(bottom - height(other)) < 1 && prop.kind !== 'chair' && other.kind !== 'chair') report('In other furniture:', called, 'and', other.kind, show(place(other)));
  for (const door of map.doors) { const across = door.size[0] > door.size[1]; if (overlap(own, box(door, across ? 0 : 0.6, across ? 0.6 : 0)) > 0.02 && Math.abs(bottom - height(door)) < 1) report('In front of a door:', called); }
  for (const pane of map.windows ?? []) if (pane.climbable !== false) { const across = pane.size[0] > pane.size[1], middle = { position: pane.position, size: [0, 0] }; if (overlap(own, box(middle, across ? 0.3 : 0.75, across ? 0.75 : 0.3)) > 0.02 && Math.abs(bottom - height(pane)) < 1) report('Blocks climbing a window:', called); }
});

const stand = (name, spot, floor) => {
  if (obstacles(map, state.doors, state.wallPieces, true, floor).some(item => intersectsBox(spot, spot, item, 0.28))) report('Stands in something:', name, show(spot), `at ${floor} m`);
  const support = supportHeight(state, map, spot, floor);
  if (Math.abs(support - floor) > 0.05) report('Wrong height:', name, show(spot), `says ${floor} m, the floor is at ${support.toFixed(2)} m`);
};
for (const post of map.posts ?? []) stand(`post ${post.name}`, post.position, height(post));
map.patrols.forEach((route, index) => route.forEach(spot => stand(`patrol ${index}`, spot, map.guardElevations?.[index] ?? 0)));
for (const captive of map.captives ?? []) stand(`captive ${captive.label}`, captive.position, height(captive));
for (const entry of Object.values(map.entries)) stand(`way in "${entry.label}"`, entry.position, height(entry));
stand('objective', map.objective.position, height(map.objective));

const grid = navigationFor(state, map), entry = Object.values(map.entries)[0];
let start = -1, nearest = Infinity;
for (let cell = 0; cell < grid.heights.length; cell++) {
  if (grid.blocked?.[cell] || Math.abs(grid.heights[cell] - height(entry)) > 0.3) continue;
  const [x, z] = grid.point(cell), away = Math.hypot(x - entry.position[0], z - entry.position[1]);
  if (away < nearest) { nearest = away; start = cell; }
}
const reached = reachableCells(grid, start);
for (const room of map.rooms) {
  let cells = 0;
  for (let cell = 0; cell < grid.heights.length; cell++) if (reached[cell] && Math.abs(grid.heights[cell] - height(room)) < 0.15 && inside(grid.point(cell), room.center, room.size)) cells++;
  if (cells < 3) report(cells ? 'Hardly reachable:' : 'Nobody can reach:', room.name, `at ${height(room)} m`);
}

const { minX, maxX, minZ, maxZ } = map.bounds, storey = value => Math.floor((value + 0.6) / 3.2);
const drawings = Array.from({ length: map.levels?.length ?? 1 }, (_, level) => {
  const on = item => storey(height(item)) === level;
  const rect = (item, fill, line = 'none') => { const [a, b, c, d] = box(item); return `<rect x="${a}" y="${b}" width="${c - a}" height="${d - b}" fill="${fill}" stroke="${line}" stroke-width="0.03"/>`; };
  const text = (spot, words, size, fill) => `<text x="${spot[0]}" y="${spot[1]}" font-size="${size}" fill="${fill}" text-anchor="middle">${words}</text>`;
  let out = (map.floors ?? []).filter(on).map(item => rect(item, item.material === 'earth' ? '#b9cfa4' : item.material === 'concrete' ? '#cccccc' : '#f3ead8')).join('');
  out += (map.stairs ?? []).filter(stair => storey(stair.bottom) === level).map(stair => rect(stair, '#ccaa99', '#663333')).join('');
  for (let cell = 0; cell < grid.heights.length; cell++) if (reached[cell] && storey(grid.heights[cell]) === level) { const [x, z] = grid.point(cell); out += `<circle cx="${x}" cy="${z}" r="0.04" fill="#4488ff"/>`; }
  out += map.props.filter(on).map(prop => rect(prop, '#b98c5a88', '#664422') + text(place(prop), prop.kind ?? '', 0.15, '#000')).join('');
  out += map.walls.filter(on).map(wall => rect(wall, wall.height === 1 ? '#cc6600' : '#222')).join('');
  out += (map.windows ?? []).filter(on).map(pane => rect(pane, '#22bbdd', '#22bbdd')).join('') + map.doors.filter(on).map(door => rect(door, '#22aa22', '#22aa22')).join('');
  out += (map.posts ?? []).filter(on).map(post => `<circle cx="${post.position[0]}" cy="${post.position[1]}" r="0.1" fill="red"/>`).join('') + map.rooms.filter(on).map(room => text(room.center, room.name, 0.25, '#000088')).join('');
  return `<h2>${map.levels?.[level]?.name ?? `Floor ${level}`}</h2><svg width="1400" viewBox="${minX} ${minZ} ${maxX - minX} ${maxZ - minZ}" font-family="Arial">${out}</svg>`;
});
const views = join(import.meta.dirname, '..', 'views');
mkdirSync(views, { recursive: true }); writeFileSync(join(views, `map-${id}.html`), `<!doctype html><meta charset="utf-8"><title>${id}</title><body>${drawings.join('')}</body>`);
console.log(`${found || 'No'} thing${found === 1 ? '' : 's'} to look at in ${id}. Floor drawings: views/map-${id}.html`);
