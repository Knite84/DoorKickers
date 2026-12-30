// A drawn route: the points someone means to pass, in order, and what to do at each.
// A route belongs to a person (`owner`): 'player', or 'mate' for a teammate, who follows theirs
// by themselves (src/teammate.js). Pure: src/route-editor.js draws it on the briefing plan and
// src/route-visual.js on the tactical map.
import { createMission, intersectsBox } from './simulation.js';
import { segmentClear } from './combat.js';
import { defaults } from './rules.js';
import { elevation } from './world.js';
import { findGuardPath, navigationFor } from './navigation.js';
import { currentKeys } from './saved-names.js';

export const routeNotes = {
  move: { label: 'Move here' },
  wait: { label: 'Wait here', mate: 'Wait for my go', short: 'WAIT', say: 'wait here.' },
  breach: { label: 'Breach here', mate: 'Breach on my go', short: 'BREACH', say: 'breach here.' },
  flash: { label: 'Flashbang', mate: 'Flashbang on my go', short: 'FLASH', say: 'flashbang from here.' },
};
export const maxPoints = 30;
const storey = 3.2, floorOf = height => Math.round((height ?? 0) / storey);
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// The house before anything has happened, for measuring a plan against.
const states = new WeakMap();
export function planningState(map) {
  if (!states.has(map)) states.set(map, createMission(map, { ...defaults, guardCount: 0 }));
  return states.get(map);
}
export function routeStart(map, entryPoint, owner = 'player') {
  if (owner === 'mate') { const { mate } = createMission(map, { ...defaults, guardCount: 0, entryPoint, teammate: 'quiet' }); return { position: mate.position, elevation: mate.elevation }; }
  const entry = map.entries?.[entryPoint];
  return { position: [...(entry?.position ?? map.spawn)], elevation: elevation(entry) };
}

// The nearest place to stand on that floor, or null if there is none close to the click.
export function placePoint(map, position, level, reach = 1) {
  const { blocked, heights, point, plane, cell, x0, z0, width, depth } = navigationFor(planningState(map), map);
  let best = null, nearest = reach;
  const span = Math.ceil(reach / cell), cx = Math.round((position[0] - x0) / cell), cz = Math.round((position[1] - z0) / cell);
  // Half floors and stairs (the garage) belong to the walking grid of the floor below them but show
  // on the plan of the one above, so every grid is searched.
  for (let base = 0; base < blocked.length; base += plane) for (let z = Math.max(0, cz - span); z <= Math.min(depth - 1, cz + span); z++) for (let x = Math.max(0, cx - span); x <= Math.min(width - 1, cx + span); x++) {
    const id = base + z * width + x, away = gap(point(id), position);
    if (blocked[id] || away >= nearest || floorOf(heights[id]) !== level) continue;
    nearest = away; best = { position: point(id).map(v => Number(v.toFixed(3))), elevation: Number(heights[id].toFixed(3)), note: 'move' };
  }
  return best;
}

// Editing never changes the list it is given.
export function addPoint(points, point, after = points.length - 1) {
  if (points.length >= maxPoints) return { points, index: after };
  return { points: [...points.slice(0, after + 1), point, ...points.slice(after + 1)], index: after + 1 };
}
export const movePoint = (points, index, to) => points.map((point, i) => i === index ? { ...to, note: point.note } : point);
export const notePoint = (points, index, note) => points.map((point, i) => i === index ? { ...point, note } : point);
export const removePoint = (points, index) => points.filter((_, i) => i !== index);

// Straightens the grid's zigzags wherever you could walk straight.
function straighten(graph, path) {
  const { blocked, heights, onStair, plane, cell, x0, z0, width, depth, bases } = graph;
  const clear = (a, b) => {
    const steps = Math.ceil(gap(a.position, b.position) / (cell / 2)); let before = a.elevation;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, x = (a.position[0] + (b.position[0] - a.position[0]) * t - x0) / cell, z = (a.position[1] + (b.position[1] - a.position[1]) * t - z0) / cell;
      const height = a.elevation + (b.elevation - a.elevation) * t; let here = null;
      // Every cell the line touches must be open, or it would shave the corners.
      for (const cz of new Set([Math.floor(z + 1e-6), Math.ceil(z - 1e-6)])) for (const cx of new Set([Math.floor(x + 1e-6), Math.ceil(x - 1e-6)])) {
        if (cx < 0 || cz < 0 || cx >= width || cz >= depth) return false;
        const id = bases.map((_, level) => level * plane + cz * width + cx).find(at => !blocked[at] && Math.abs(heights[at] - height) < 0.2);
        if (id === undefined) return false;
        if (cx === Math.round(x) && cz === Math.round(z)) here = id;
      }
      // The same steps up that walking allows (visitNeighbors in navigation.js).
      if (here !== null) { const rise = heights[here] - before; if (rise > 0.12 && !onStair[here]) return false; before = heights[here]; }
    }
    return true;
  };
  const kept = [path[0]];
  for (let at = 0; at < path.length - 1;) {
    let to = at + 1;
    while (to + 1 < path.length && clear(path[at], path[to + 1])) to++;
    kept.push(path[to]); at = to;
  }
  return kept;
}

// One leg per point: from the point before it (or the way in) along doors and stairs.
// `straight` follows a breach; `blocked` means there is no open way through.
// `known` keeps legs already measured in this unchanged house, so that a drag stays quick.
export function routeLegs(state, map, start, points, known = null) {
  const doors = map.doors.filter((_, i) => state.lockedDoors?.[i] && !state.doors[i]);
  return points.map((point, i) => {
    const from = points[i - 1] ?? start, key = known && JSON.stringify([from.position, from.elevation, from.note === 'breach', point.position, point.elevation]);
    if (known?.has(key)) return known.get(key);
    const leg = measureLeg(state, map, from, point, doors);
    known?.set(key, leg);
    return leg;
  });
}
function measureLeg(state, map, from, point, lockedDoors) {
  const to = { position: point.position, elevation: point.elevation }, begin = { position: from.position, elevation: from.elevation };
  if (from.note === 'breach' && Math.abs(from.elevation - to.elevation) < 0.5) return { path: [begin, to], straight: true, blocked: false, locked: false };
  const found = findGuardPath(state, map, from.position, from.elevation, point.position, point.elevation), end = found.at(-1) ?? begin;
  if (gap(end.position, to.position) > 0.5 || Math.abs(end.elevation - to.elevation) > 0.6) return { path: [begin, to], straight: false, blocked: true, locked: false };
  const path = straighten(navigationFor(state, map), [begin, ...found.slice(0, -1), to]);
  const through = door => path.some((step, i) => i && Math.abs(elevation(door) - Math.min(step.elevation, path[i - 1].elevation)) < 0.6 && intersectsBox(path[i - 1].position, step.position, { center: door.position, size: door.size }));
  return { path, straight: false, blocked: false, locked: lockedDoors.some(through) };
}
export const routeLength = legs => legs.reduce((total, { path }) => total + path.reduce((sum, step, i) => sum + (i ? gap(path[i - 1].position, step.position) : 0), 0), 0);

// The pieces of a path to draw on one floor. Stairs show on both of the floors they join.
export function onFloor(path, level) {
  const lines = [], low = level * storey - 1.7, high = level * storey + 1.7;
  let line = null;
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]], climb = b.elevation - a.elevation;
    // A long flight is one straight piece, so it is cut where it leaves this floor.
    const cut = height => climb ? (height - a.elevation) / climb : 0;
    const flat = Math.abs(climb) < 1e-9, from = flat ? 0 : Math.max(0, Math.min(cut(low), cut(high))), to = flat ? 1 : Math.min(1, Math.max(cut(low), cut(high)));
    if (from >= to || flat && (a.elevation < low || a.elevation > high)) { line = null; continue; }
    const along = t => t === 0 ? a : t === 1 ? b : { position: [0, 1].map(axis => a.position[axis] + (b.position[axis] - a.position[axis]) * t), elevation: a.elevation + climb * t };
    if (!line || from > 0) lines.push(line = [along(from)]);
    line.push(along(to));
    if (to < 1) line = null;
  }
  return lines;
}

// ---- Following it ----
const trackLimit = 6000;
export const hereNow = state => ({ position: [...state.player], elevation: state.playerY ?? 0 });
export const mateNow = state => ({ position: [...state.mate.position], elevation: state.mate.elevation });
export function startRun(state, map, points, owner = 'player') {
  const start = owner === 'mate' ? mateNow(state) : hereNow(state);
  return { owner, points, legs: points.length ? routeLegs(state, map, start, points) : [], next: 0, reached: 0, track: [start], spacing: 0.4 };
}
// Remembers the way someone goes. Once per frame.
export function trackRun(run, here) {
  const last = run.track.at(-1);
  if (gap(last.position, here.position) >= run.spacing || Math.abs(last.elevation - here.elevation) >= 0.4) {
    run.track.push(here);
    if (run.track.length > trackLimit) { run.track = run.track.filter((_, i) => i % 2 === 0 || i === run.track.length - 1); run.spacing *= 2; }
  }
}
// Your own run, once per frame. Returns the point just reached, or null.
export function followRoute(run, state, map, here = hereNow(state)) {
  trackRun(run, here);
  const point = run.points[run.next];
  if (!point || gap(point.position, here.position) > 0.9 || Math.abs(point.elevation - here.elevation) > 0.8) return null;
  // Not through a wall or a shut door. Chest height and up, so furniture doesn't count.
  if (!segmentClear(state, map, [here.position[0], here.elevation + 1.5, here.position[1]], [point.position[0], point.elevation + 1.5, point.position[1]])) return null;
  run.next++; run.reached++;
  return point;
}
// A mission is won at the edge of the exit, before you can stand on a point drawn in it.
export function finishRun(run, map, exit = map.extraction) {
  const { position, radius } = exit;
  for (let point; (point = run.points[run.next]) && gap(point.position, position) < radius && Math.abs(point.elevation - elevation(exit)) < 0.8;) { run.next++; run.reached++; }
}
export const skipPoint = run => { run.next = Math.min(run.points.length, run.next + 1); };

// ---- Saving ----
const KEY = 'stealth-routes-v1';
export const routeKey = (map, owner = 'player') => (map.mission?.id ?? map.id) + (owner === 'mate' ? ':mate' : '');
export function validateRoute(input, map) {
  if (!Array.isArray(input?.points)) return [];
  const { minX, maxX, minZ, maxZ } = map.bounds, top = (map.levels?.at(-1)?.elevation ?? 0) + storey / 2;
  return input.points.filter(point => Array.isArray(point?.position) && point.position.length === 2 && [...point.position, point.elevation].every(Number.isFinite)
    && point.position[0] >= minX && point.position[0] <= maxX && point.position[1] >= minZ && point.position[1] <= maxZ && point.elevation > -storey / 2 && point.elevation < top)
    .slice(0, maxPoints).map(({ position, elevation: height, note }) => ({ position: [...position], elevation: height, note: typeof note === 'string' && Object.hasOwn(routeNotes, note) ? note : 'move' }));
}
const browserStorage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
export function loadRoutes(storage = browserStorage()) {
  try { const saved = JSON.parse(storage.getItem(KEY)); return saved && typeof saved === 'object' && !Array.isArray(saved) ? currentKeys(saved) : {}; } catch { return {}; }
}
export function saveRoutes(routes, storage = browserStorage()) {
  try { storage.setItem(KEY, JSON.stringify(routes)); } catch { /* Routes are optional. */ }
}
