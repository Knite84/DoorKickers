// Finding a way on foot off a house's own lot: over a coarse grid of the streets and yards around
// it, joined to the house's fine walking grid (src/navigation.js) wherever the edge of the lot
// is open. It covers everywhere people can walk, and a square is looked at when a search first gets to it.
export const roaming = { cell: 1, most: 150000 };   // metres a square, and squares a search may look at

const regions = new WeakMap();
function regionOf(outside) {
  if (regions.has(outside)) return regions.get(outside);
  const { roam } = outside, { cell } = roaming, x0 = Math.ceil(roam.minX) + 0.6, z0 = Math.ceil(roam.minZ) + 0.6;
  const width = Math.floor((roam.maxX - 0.5 - x0) / cell) + 1, depth = Math.floor((roam.maxZ - 0.5 - z0) / cell) + 1;
  const count = width * depth, known = new Uint8Array(count);   // 0 not looked at yet, 1 open, 2 blocked
  const point = id => [x0 + id % width * cell, z0 + Math.floor(id / width) * cell];
  const shut = id => { if (!known[id]) { const p = point(id); known[id] = outside.inLot(p) || !outside.free(p, 0.42) ? 2 : 1; } return known[id] === 2; };
  const region = { x0, z0, width, depth, count, shut, height: id => outside.height(point(id)), point };
  regions.set(outside, region); return region;
}
// The nearest open square to a place, looking outward from it.
function nearestSquare({ x0, z0, width, depth, shut, point }, position) {
  const { cell } = roaming, cx = Math.max(0, Math.min(width - 1, Math.round((position[0] - x0) / cell))), cz = Math.max(0, Math.min(depth - 1, Math.round((position[1] - z0) / cell)));
  let best = -1, score = Infinity;
  for (let ring = 0; ring < 40 && (best < 0 || ring * cell < score + cell); ring++) for (let z = Math.max(0, cz - ring); z <= Math.min(depth - 1, cz + ring); z++) for (let x = Math.max(0, cx - ring); x <= Math.min(width - 1, cx + ring); x++) {
    if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) !== ring) continue;
    const id = z * width + x; if (shut(id)) continue;
    const p = point(id), away = Math.hypot(p[0] - position[0], p[1] - position[1]);
    if (away < score) { score = away; best = id; }
  }
  return best;
}
// Where a person can step between the lot and the squares beside it.
function crossings(outside, region, graph) {
  const from = new Map(), onto = new Map(), { bounds } = outside, { cell, plane, width } = graph;
  const link = (map, a, b, cost) => { if (!map.has(a)) map.set(a, []); map.get(a).push([b, cost]); };
  for (let id = 0; id < graph.blocked.length; id++) {
    if (graph.blocked[id]) continue;
    const at = id % plane, x = at % width, z = Math.floor(at / width);
    if (x > 0 && x < width - 1 && z > 0 && z < graph.depth - 1) continue;
    const p = graph.point(id), cx = Math.round((p[0] - region.x0) / roaming.cell), cz = Math.round((p[1] - region.z0) / roaming.cell);
    if (Math.abs(graph.heights[id] - outside.height([Math.max(bounds.minX, Math.min(bounds.maxX, p[0])), p[1]])) > 0.5) continue;   // a floor above or below the ground
    for (let j = cz - 1; j <= cz + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
      const to = j * region.width + i; if (i < 0 || j < 0 || i >= region.width || j >= region.depth || region.shut(to)) continue;
      const q = region.point(to), away = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (away > 1.3 || Math.abs(region.height(to) - graph.heights[id]) > 0.45 || !outside.open(p, q)) continue;
      link(from, id, to, away); link(onto, to, id, away);
    }
  }
  return { from, onto };
}

// `tools` come from src/navigation.js: the lot's grid, its nearest cell and neighbours, and a heap.
export function findRoamingPath(outside, start, startY, target, targetY, { graph, nearest, visitNeighbors, Heap }) {
  const region = regionOf(outside), base = graph.blocked.length, total = base + region.count;
  const startsOut = !outside.inLot(start), endsOut = !outside.inLot(target);
  const place = id => id < base ? graph.point(id) : region.point(id - base), heightAt = id => id < base ? graph.heights[id] : region.height(id - base);
  const step = position => ({ position, elevation: outside.height(position) });
  const exact = endsOut && outside.free(target, 0.3);
  const done = (path, arrives) => { path.arrives = arrives; return path; };
  if (startsOut && exact && outside.open(start, target)) return done([step([...target])], true);
  const pickOut = position => { const id = nearestSquare(region, position); return id < 0 ? -1 : base + id; };
  const source = startsOut ? pickOut(start) : nearest(start, startY, true), goal = endsOut ? pickOut(target) : nearest(target, targetY);
  if (source < 0 || goal < 0) return [];
  const links = graph.crossings ??= crossings(outside, region, graph);
  const scratch = graph.roamScratch ??= { costs: new Float64Array(total), parents: new Int32Array(total), closed: new Uint8Array(total) };
  const costs = scratch.costs.fill(Infinity), parents = scratch.parents.fill(-1), closed = scratch.closed.fill(0), open = new Heap(), end = place(goal);
  const guess = id => { const p = place(id); return 1.5 * Math.hypot(p[0] - end[0], p[1] - end[1]); };   // over the true distance: far quicker, and hardly longer a way
  let id = source, best = source, bestGuess = guess(source);
  const relax = (next, cost) => {
    if (closed[next] || costs[id] + cost >= costs[next]) return;
    costs[next] = costs[id] + cost; parents[next] = id; open.push({ id: next, score: costs[next] + guess(next) });
  };
  const inside = (next, dx, dz, rise) => relax(next, graph.cell * Math.hypot(dx, dz) + Math.abs(rise));
  costs[source] = 0; open.push({ id: source, score: bestGuess });
  for (let looked = 0; open.values.length && looked < roaming.most;) {
    id = open.pop().id; if (closed[id]) continue; closed[id] = 1; looked++;
    const left = guess(id); if (left < bestGuess) { best = id; bestGuess = left; }
    if (id === goal) { best = goal; break; }
    if (id < base) { visitNeighbors(graph, id, inside); for (const [next, cost] of links.from.get(id) ?? []) relax(base + next, cost); continue; }
    const at = id - base, x = at % region.width, z = Math.floor(at / region.width), shut = (i, j) => region.shut(j * region.width + i);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz || x + dx < 0 || z + dz < 0 || x + dx >= region.width || z + dz >= region.depth || shut(x + dx, z + dz) || dx && dz && (shut(x + dx, z) || shut(x, z + dz))) continue;
      relax(id + dz * region.width + dx, roaming.cell * Math.hypot(dx, dz));
    }
    for (const [next, cost] of links.onto.get(at) ?? []) relax(next, cost);
  }
  const ids = []; for (let at = best; at !== source && at >= 0; at = parents[at]) ids.push(at);
  if (!startsOut && ids.length === 0 || ids.length && !(startsOut && outside.open(start, place(ids.at(-1))))) ids.push(source);
  ids.reverse();
  // Out in the open, straight on instead of from square to square.
  const steps = ids.map(at => ({ position: place(at), elevation: heightAt(at), out: at >= base }));
  if (best === goal && exact) steps.push({ ...step([...target]), out: true });
  const kept = []; let from = startsOut ? { position: start, out: true } : null;
  for (let i = 0; i < steps.length; i++) {
    let to = i;
    if (from?.out) for (let far = Math.min(steps.length - 1, i + 60); far > i; far--) if (steps[far].out && steps.slice(i, far).every(s => s.out) && outside.open(from.position, steps[far].position)) { to = far; break; }
    from = steps[to]; kept.push({ position: from.position, elevation: from.elevation }); i = to;
  }
  return done(kept, best === goal && Math.hypot(end[0] - target[0], end[1] - target[1]) < 1.6);
}
// Open places to stand near someone who is off the lot, for finding cover.
export function squaresNear(outside, position, reach) {
  const region = regionOf(outside), out = [], x = Math.round((position[0] - region.x0) / roaming.cell), z = Math.round((position[1] - region.z0) / roaming.cell), span = Math.ceil(reach / roaming.cell);
  for (let j = Math.max(0, z - span); j <= Math.min(region.depth - 1, z + span); j++) for (let i = Math.max(0, x - span); i <= Math.min(region.width - 1, x + span); i++) {
    const id = j * region.width + i, at = region.point(id);
    if (!region.shut(id) && Math.hypot(at[0] - position[0], at[1] - position[1]) <= reach) out.push({ position: at, elevation: region.height(id) });
  }
  return out;
}
