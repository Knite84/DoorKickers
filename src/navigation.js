import { elevation, stairHeight, propHeight, activeProps, propsOf } from './world.js';
import { damageCount } from './spatial.js';
import { findRoamingPath } from './neighborhoods/roaming.js';

// A small shared walking grid, rebuilt when damage changes passable geometry.
// Doors are authorized guard routes and are opened on approach by the AI.
// Cell size defaults to 0.65 m; maps with ordinary house doors ask for a finer
// grid so at least one walkable cell always falls inside each doorway.
const gridCache = new WeakMap(), throughCache = new WeakMap();
export function navigationFor(state, map, { radius = 0.28, cell = map.navCell ?? 0.65, through = false } = {}) {
  // `through`: as if furniture someone moved were not there, for a guard who will push past it.
  const cache = through ? throughCache : gridCache;
  const signature = [damageCount(state), state.windowHealth?.join(','), radius, cell].join(':');
  const prior = cache.get(state);
  if (prior?.signature === signature) return prior;
  const CELL = cell, x0 = map.bounds.minX + 0.3, z0 = map.bounds.minZ + 0.3;
  const width = Math.floor((map.bounds.maxX - x0 - 0.3) / CELL) + 1;
  const depth = Math.floor((map.bounds.maxZ - z0 - 0.3) / CELL) + 1;
  const bases = (map.levels ?? [{ elevation: 0 }]).map(elevation), plane = width * depth;
  const blocked = new Uint8Array(plane * bases.length), heights = new Float32Array(blocked.length), onStair = new Uint8Array(blocked.length);
  const point = id => [x0 + (id % plane % width) * CELL, z0 + Math.floor(id % plane / width) * CELL];
  function raster(level, center, size, padding, visit) {
    const minX = Math.max(0, Math.ceil((center[0] - size[0] / 2 - padding - x0) / CELL));
    const maxX = Math.min(width - 1, Math.floor((center[0] + size[0] / 2 + padding - x0) / CELL));
    const minZ = Math.max(0, Math.ceil((center[1] - size[1] / 2 - padding - z0) / CELL));
    const maxZ = Math.min(depth - 1, Math.floor((center[1] + size[1] / 2 + padding - z0) / CELL));
    for (let z = minZ; z <= maxZ; z++) for (let x = minX; x <= maxX; x++) visit(level * plane + z * width + x);
  }
  // Slabs between storeys (a half landing) are walkable platforms that join flights.
  const between = piece => piece.floor && !piece.stair && !piece.ceiling && bases.every(b => Math.abs(piece.center[1] + piece.size[1] / 2 - b) >= 0.15);
  bases.forEach((base, level) => {
    const supported = new Uint8Array(plane).fill(level === 0 ? 1 : 0), landing = new Float32Array(plane).fill(NaN), lowUnder = new Uint8Array(plane);
    const landingHere = top => top > base + 0.5 && top < (bases[level + 1] ?? base + 3.2) - 0.5;
    for (const piece of state.wallPieces) {
      if (piece.hp <= 0 || piece.stair) continue;
      const bottom = piece.center[1] - piece.size[1] / 2, top = piece.center[1] + piece.size[1] / 2;
      const center = [piece.center[0], piece.center[2]], size = [piece.size[0], piece.size[2]];
      if (between(piece) && landingHere(top)) { raster(level, center, size, -0.05, id => { landing[id % plane] = top; }); if (bottom < base + 1.8) raster(level, center, size, radius, id => { lowUnder[id % plane] = 1; }); continue; }
      if (piece.floor && Math.abs(top - base) < 0.15) raster(level, center, size, 0.08, id => { supported[id % plane] = 1; });
      if (bottom < base + 1.8 && top > base + 0.12) raster(level, center, size, radius, id => { blocked[id] = 1; });
    }
    const moved = through && new Set(propsOf(state, map).filter((_, index) => state.shifted?.[index]));
    for (const prop of activeProps(state, map)) if (!(moved && moved.has(prop)) && elevation(prop) < base + 1.8 && elevation(prop) + propHeight(prop) > base + 0.12) raster(level, prop.position, prop.size, radius, id => { blocked[id] = 1; });
    // With a neighborhood around it, a lot can be left, so its fences and the water count.
    if (map.outside) {
      for (const { from, to } of map.outside.fences) raster(level, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], [Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])], radius + 0.04, id => { blocked[id] = 1; });
      if (level === 0) for (let id = 0; id < plane; id++) if (point(id)[1] < map.bounds.minZ + 4 && !map.outside.free(point(id))) blocked[id] = 1;
    }
    (map.windows ?? []).forEach((window, index) => {
      if (state.windowHealth[index] > 0 && Math.abs(elevation(window) - base) < 0.5) raster(level, window.position, window.size, radius, id => { blocked[id] = 1; });
    });
    for (let at = 0; at < plane; at++) {
      const id = level * plane + at, stair = stairHeight(map, point(id)) ?? (Number.isNaN(landing[at]) ? null : landing[at]);
      heights[id] = stair ?? base;
      onStair[id] = Number(stair !== null);
      if (stair !== null) { if (level > 0 && stair < base - 0.5) blocked[id] = 1; }
      else if (!supported[at] || lowUnder[at]) blocked[id] = 1;   // no headroom under the edge of a landing
    }
    // On stairs and slopes the body is higher than the floor they start from, so the rails and
    // walls beside it are checked at its own height, as movePlayer does.
    for (const piece of state.wallPieces) {
      if (piece.hp <= 0 || piece.stair || piece.floor) continue;
      const bottom = piece.center[1] - piece.size[1] / 2, top = piece.center[1] + piece.size[1] / 2;
      if (top < base || bottom > (bases[level + 1] ?? base) + 1.8) continue;
      raster(level, [piece.center[0], piece.center[2]], [piece.size[0], piece.size[2]], radius, id => { if (onStair[id] && bottom < heights[id] + 1.8 && top > heights[id] + 0.12) blocked[id] = 1; });
    }
    // Likewise low things on ground between two floors, such as boxes on a garage slab.
    for (const prop of activeProps(state, map)) if (!(moved && moved.has(prop))) {
      const bottom = elevation(prop), top = bottom + propHeight(prop);
      if (bottom > base - 0.6 && bottom < (bases[level + 1] ?? base + 3.2)) raster(level, prop.position, prop.size, radius, id => { if (onStair[id] && bottom < heights[id] + 1.8 && top > heights[id] + 0.12) blocked[id] = 1; });
    }
  });
  const graph = { signature, cell: CELL, x0, z0, width, depth, bases, plane, blocked, heights, onStair, point };
  cache.set(state, graph); return graph;
}

class Heap {
  values = [];
  push(value) {
    const a = this.values; a.push(value); let at = a.length - 1;
    while (at > 0) { const parent = (at - 1) >> 1; if (a[parent].score <= value.score) break; a[at] = a[parent]; at = parent; } a[at] = value;
  }
  pop() {
    const a = this.values, first = a[0], last = a.pop(); if (!a.length) return first;
    let at = 0;
    while (at * 2 + 1 < a.length) {
      let child = at * 2 + 1; if (child + 1 < a.length && a[child + 1].score < a[child].score) child++;
      if (a[child].score >= last.score) break; a[at] = a[child]; at = child;
    } a[at] = last; return first;
  }
}
function visitNeighbors(g, id, visit) {
  const { width, depth, plane, blocked, heights, onStair } = g;
  // A flight is climbed from its foot: stepping onto it higher up, over the side, is a wall to walk
  // into. One cell of the steepest flight is as much as the first step can rise.
  const firstStep = Math.min(0.5, g.cell + 0.06);
  const x = id % plane % width, z = Math.floor(id % plane / width), level = Math.floor(id / plane);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dz || x + dx < 0 || x + dx >= width || z + dz < 0 || z + dz >= depth) continue;
    if (dx && dz && (blocked[level * plane + z * width + x + dx] || blocked[level * plane + (z + dz) * width + x])) continue;
    for (let nextLevel = 0; nextLevel < g.bases.length; nextLevel++) {
      const next = nextLevel * plane + (z + dz) * width + x + dx;
      const rise = heights[next] - heights[id];
      if (blocked[next] || Math.abs(rise) > 0.5 || rise > 0.12 && !onStair[next] || rise > firstStep) continue;
      // Off the side of a ramp only straight: cutting the corner meets the ledge where it is higher.
      if (dx && dz && rise > 0.05 && onStair[id] && !onStair[next]) continue;
      // Beside a ramp (it runs on as high on the other side) keep clear of where the ledge gets too high.
      if (rise > 0.06 && onStair[id] && !onStair[next] && !(dx && dz) && x - dx >= 0 && x - dx < width && z - dz >= 0 && z - dz < depth) { const behind = level * plane + (z - dz) * width + x - dx; if (onStair[behind] && Math.abs(heights[behind] - heights[id]) < 0.01) continue; }
      visit(next, dx, dz, rise);
    }
  }
}

export function reachableCells(graph, source) {
  const visited = new Uint8Array(graph.blocked.length);
  if (source < 0 || source >= visited.length || graph.blocked[source]) return visited;
  const queue = [source];
  visited[source] = 1;
  const enqueue = next => {
    if (visited[next]) return;
    visited[next] = 1;
    queue.push(next);
  };
  for (let i = 0; i < queue.length; i++) visitNeighbors(graph, queue[i], enqueue);
  return visited;
}

export function findGuardPath(state, map, start, startY, target, targetY, through = false) {
  const g = navigationFor(state, map, { through }), { width, plane, blocked, heights, point, cell, x0, z0 } = g;
  // Plan position of a cell without allocating; searches call these constantly.
  const cellX = id => x0 + (id % plane % width) * cell, cellZ = id => z0 + Math.floor(id % plane / width) * cell;
  // `standing`: only cells that a body at this height can step onto. Beside a ramp, the ground
  // above it is near but out of reach.
  const ramp = stairHeight(map, start), onRamp = ramp !== null && Math.abs(ramp - startY) < 0.5;
  function nearest(position, y, standing = false) {
    let best = -1, score = Infinity;
    for (let id = 0; id < blocked.length; id++) {
      if (blocked[id] || Math.abs(heights[id] - y) > 0.55 || standing && heights[id] - y > (onRamp ? 0.08 : 0.12) && !g.onStair[id]) continue;
      const d = Math.hypot(cellX(id) - position[0], cellZ(id) - position[1]);
      if (d < score) { score = d; best = id; }
    }
    return best < 0 && standing ? nearest(position, y) : best;
  }
  if (map.outside && !(map.outside.inLot(start) && map.outside.inLot(target))) return findRoamingPath(map.outside, start, startY, target, targetY, { graph: g, nearest, visitNeighbors, Heap });
  const source = nearest(start, startY, true), goal = nearest(target, targetY);
  if (source < 0 || goal < 0) return [];
  const finishX = cellX(goal), finishZ = cellZ(goal), heuristic = id => Math.hypot(cellX(id) - finishX, cellZ(id) - finishZ) + Math.abs(heights[id] - heights[goal]) * 2;
  // The search buffers are kept with the grid and wiped, rather than reallocated per search.
  const scratch = g.scratch ??= { costs: new Float64Array(blocked.length), parents: new Int32Array(blocked.length), closed: new Uint8Array(blocked.length) };
  const costs = scratch.costs.fill(Infinity), parents = scratch.parents.fill(-1), closed = scratch.closed.fill(0), open = new Heap();
  costs[source] = 0; open.push({ id: source, score: heuristic(source) }); let best = source;
  let id;
  function relax(next, dx, dz, rise) {
    if (closed[next]) return;
    const cost = costs[id] + g.cell * Math.hypot(dx, dz) + Math.abs(rise);
    if (cost >= costs[next]) return;
    costs[next] = cost; parents[next] = id; open.push({ id: next, score: cost + heuristic(next) });
  }
  while (open.values.length) {
    id = open.pop().id; if (closed[id]) continue; closed[id] = 1;
    if (heuristic(id) < heuristic(best)) best = id;
    if (id === goal) { best = goal; break; }
    visitNeighbors(g, id, relax);
  }
  const path = []; for (let at = best; at !== source && at >= 0; at = parents[at]) path.push({ position: point(at), elevation: heights[at] });
  // From a ramp onto the ledge beside it: straight across first, not along the edge.
  if (onRamp && !g.onStair[source]) path.push({ position: point(source), elevation: heights[source] });
  // Whether the way leads there, or only as near as one can get.
  path.reverse(); path.arrives = best === goal && Math.hypot(finishX - target[0], finishZ - target[1]) < cell; return path;
}
