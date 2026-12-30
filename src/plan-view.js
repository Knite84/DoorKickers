// A top-down floor plan of a map for the briefing screen, drawn on a 2D canvas.
// planBounds / planFit are pure and tested; drawPlan and drawRoute only need a canvas-like context.
import { onFloor, routeNotes } from './route.js';
import { houseOutline } from './neighborhoods/layout.js';
import { extractionPoints } from './extraction.js';

export function planBounds(map, level = null) {
  const levelOf = e => Math.round((e ?? 0) / 3.2);
  const walls = map.walls.filter(w => level === null || levelOf(w.elevation) === level);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const w of walls.length ? walls : map.walls) {
    minX = Math.min(minX, w.center[0] - w.size[0] / 2); maxX = Math.max(maxX, w.center[0] + w.size[0] / 2);
    minZ = Math.min(minZ, w.center[1] - w.size[1] / 2); maxZ = Math.max(maxZ, w.center[1] + w.size[1] / 2);
  }
  if (!Number.isFinite(minX)) return map.bounds ? { ...map.bounds } : { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  return { minX, maxX, minZ, maxZ };
}

// Scale and offset that centre `bounds` inside a width x height canvas with a margin.
export function planFit(bounds, width, height, margin = 16) {
  const w = bounds.maxX - bounds.minX || 1, h = bounds.maxZ - bounds.minZ || 1;
  const scale = Math.min((width - 2 * margin) / w, (height - 2 * margin) / h);
  const left = margin + (width - 2 * margin - w * scale) / 2, top = margin + (height - 2 * margin - h * scale) / 2;
  // `place` is the way back: from a spot on the canvas to a place in the house.
  return { scale, x: x => left + (x - bounds.minX) * scale, z: z => top + (z - bounds.minZ) * scale, place: (px, pz) => [(px - left) / scale + bounds.minX, (pz - top) / scale + bounds.minZ] };
}

const levelOf = e => Math.round((e ?? 0) / 3.2);

// A way in from a street of the neighborhood is too far off for the plan of the house.
export const onPlan = (map, { position: [x, z] }) => !map.area || x >= map.bounds.minX && x <= map.bounds.maxX && z >= map.bounds.minZ && z <= map.bounds.maxZ;
// The house plus the ways in and out on this floor, which are usually outside it.
export function siteBounds(map, level) {
  const bounds = planBounds(map, level);
  for (const place of [...Object.values(map.entries ?? {}), ...extractionPoints(map)]) {
    if (!place?.position || levelOf(place.elevation) !== level || !onPlan(map, place)) continue;
    const [x, z] = place.position;
    bounds.minX = Math.min(bounds.minX, x - 1); bounds.maxX = Math.max(bounds.maxX, x + 1); bounds.minZ = Math.min(bounds.minZ, z - 1); bounds.maxZ = Math.max(bounds.maxZ, z + 1);
  }
  return bounds;
}

// Where room names go: on two lines when the room is narrow, and the biggest rooms first, so a
// name that would run into another is left out rather than printed over it.
export function roomNames(rooms, fit, letter = 8.2, line = 13) {
  const placed = [], area = room => (room.size?.[0] ?? 0) * (room.size?.[1] ?? 0);
  for (const room of [...rooms].sort((a, b) => area(b) - area(a))) {
    const name = room.name.replace(/ \(.*/, ''), words = name.split(' '), space = (room.size?.[0] ?? Infinity) * fit.scale;
    const cut = Math.ceil(words.length / 2), lines = name.length * letter > space && words.length > 1 ? [words.slice(0, cut).join(' '), words.slice(cut).join(' ')] : [name];
    const w = Math.max(...lines.map(text => text.length)) * letter / 2, h = lines.length * line / 2, x = fit.x(room.center[0]), z = fit.z(room.center[1]);
    if (w * 2 > space * 1.25 || placed.some(other => Math.abs(other.x - x) < other.w + w && Math.abs(other.z - z) < other.h + h)) continue;
    placed.push({ lines, x, z, w, h });
  }
  return placed;
}

// Draw one floor. `colors` lets the caller match the page theme.
// `marks` are the places to ring: the archive, or every room a captive may be in.
// `colors.label` null leaves the names out. `entryPoint` is the way in that is chosen; the others are drawn small.
export function drawPlan(ctx, map, level, width, height, colors = {}, marks = map.objective ? [map.objective] : [], entryPoint = null) {
  const c = { wall: '#b8c7a8', rail: '#6f8266', door: '#e5c98a', window: '#7fc2d0', stair: '#8a9a7c', mark: '#f3bb7c', label: '#9fb391', exit: '#8fe3a8', ...colors };
  const fit = planFit(siteBounds(map, level), width, height);
  ctx.clearRect(0, 0, width, height);
  const rect = (item, thickness = 0) => {
    const [cx, cz] = item.position ?? item.center, [sx, sz] = item.size;
    ctx.fillRect(fit.x(cx - sx / 2) - thickness, fit.z(cz - sz / 2) - thickness, Math.max(1.5, sx * fit.scale) + 2 * thickness, Math.max(1.5, sz * fit.scale) + 2 * thickness);
  };
  for (const stair of map.stairs ?? []) { ctx.fillStyle = c.stair; rect({ center: stair.center, size: stair.size }); }
  for (const wall of map.walls) {
    if (levelOf(wall.elevation) !== level) continue;
    const into = wall.elevation - level * 3.2;
    if (into > 0.01) continue;                                            // skip the strips above windows
    ctx.fillStyle = wall.height === 1 ? c.rail : c.wall; rect(wall);
  }
  ctx.fillStyle = c.window; for (const w of map.windows ?? []) if (levelOf(w.elevation) === level) rect(w, 0.5);
  ctx.fillStyle = c.door; for (const d of map.doors ?? []) if (levelOf(d.elevation) === level) rect(d, 0.5);
  ctx.font = '600 12px "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = c.label ?? c.wall;
  if (c.label) for (const { lines, x, z } of roomNames((map.rooms ?? []).filter(room => levelOf(room.elevation) === level), fit)) lines.forEach((line, i) => ctx.fillText(line, x, z + 4 + (i - (lines.length - 1) / 2) * 13));
  for (const exit of c.exitMarker === false ? [] : extractionPoints(map)) {
    if (levelOf(exit.elevation) !== level || !onPlan(map, exit)) continue;
    ctx.strokeStyle = c.exit; ctx.lineWidth = 2; ctx.beginPath();
    ctx.arc(fit.x(exit.position[0]), fit.z(exit.position[1]), Math.max(9, exit.radius * fit.scale), 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = c.exit; if (c.label) ctx.fillText('EXIT', fit.x(exit.position[0]) + 30, fit.z(exit.position[1]) + 3);
  }
  for (const [id, entry] of c.entryMarkers === false ? [] : Object.entries(map.entries ?? {})) {
    if (!entry.position || levelOf(entry.elevation) !== level || !onPlan(map, entry)) continue;
    ctx.fillStyle = c.mark; ctx.beginPath(); ctx.arc(fit.x(entry.position[0]), fit.z(entry.position[1]), !entryPoint || id === entryPoint ? 6 : 3, 0, Math.PI * 2); ctx.fill();
  }
  for (const mark of marks) if (levelOf(mark.elevation) === level) {
    ctx.strokeStyle = c.mark; ctx.lineWidth = 2; ctx.beginPath();
    ctx.arc(fit.x(mark.position[0]), fit.z(mark.position[1]), 7, 0, Math.PI * 2); ctx.stroke();
  }
  return fit;
}

// A whole neighborhood from above (map.area): woods, water, streets and houses, the full house marked,
// and the ways in. Returns where each way in was drawn: { id, x, y }.
export function drawArea(ctx, map, width, height, colors = {}, entryPoint = null) {
  const c = { land: '#e4dcc4', wood: '#c3cba4', water: '#a9c8cf', road: '#fbf7ea', verge: '#c9bda0', house: '#8d7f6c', full: '#c2541f', mark: '#c2541f', chosen: '#7a2f0c', label: '#3a3026', ...colors };
  const { area, origin } = map, fit = planFit(area.bounds, width, height, 6);
  const trace = (points, closed) => { ctx.beginPath(); points.forEach(([x, z], i) => { if (i) ctx.lineTo(fit.x(x), fit.z(z)); else ctx.moveTo(fit.x(x), fit.z(z)); }); if (closed) ctx.closePath(); };
  const { minX, maxX, minZ, maxZ } = area.bounds;
  ctx.clearRect(0, 0, width, height); ctx.save();
  trace([[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]], true); ctx.fillStyle = c.land; ctx.fill(); ctx.clip();
  ctx.fillStyle = c.wood; for (const wood of area.woods) { trace(wood.points, true); ctx.fill(); }
  ctx.fillStyle = c.water; for (const body of area.water) { trace(body.points, true); ctx.fill(); }
  ctx.fillStyle = c.wood; for (const island of area.islands) { trace(island.points, true); ctx.fill(); }
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [colour, more] of [[c.verge, 4], [c.road, 0]]) for (const road of area.roads) {
    ctx.strokeStyle = ctx.fillStyle = colour; ctx.lineWidth = (road.width + more) * fit.scale; trace(road.points); ctx.stroke();
    if (road.court) { const [x, z] = road.points.at(-1); ctx.beginPath(); ctx.arc(fit.x(x), fit.z(z), (road.court + more / 2) * fit.scale, 0, Math.PI * 2); ctx.fill(); }
  }
  for (const lot of area.lots) { ctx.fillStyle = lot.position[0] === origin[0] && lot.position[2] === origin[1] ? c.full : c.house; trace(houseOutline(lot), true); ctx.fill(); }
  ctx.restore();
  const spots = Object.entries(map.entries).map(([id, { position: [x, z] }]) => ({ id, x: fit.x(x + origin[0]), y: fit.z(z + origin[1]) }));
  for (const { id, x, y } of c.entryMarkers === false ? [] : spots) {
    ctx.fillStyle = id === entryPoint ? c.chosen : c.mark; ctx.strokeStyle = c.entryExitColor ?? '#fff8e8'; ctx.lineWidth = c.entryExitColor ? 3 : 2;
    ctx.beginPath(); ctx.arc(x, y, id === entryPoint ? 10 : 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  if (c.label) {
    ctx.fillStyle = c.label; ctx.textAlign = 'center'; ctx.font = '600 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(area.name, fit.x(170), fit.z(30));
    ctx.font = '600 13px "Segoe UI", system-ui, sans-serif'; ctx.fillText(map.house, fit.x(origin[0]), fit.z(origin[1] - 14));
  }
  return spots;
}

// The drawn route over a plan, and the way really taken (`track`). `fit` comes from drawPlan.
export const routeColors = { plan: '#f08fc0', blocked: '#ff6f5e', track: '#ffffff', ink: '#2b1120', word: '#ffd0e6', mate: '#6fc3ff', mateInk: '#0c2233', mateWord: '#cfeaff' };
// How each person's route is drawn: yours pink with round points, a teammate's blue with square ones.
export const routeLook = { player: { line: routeColors.plan, ink: routeColors.ink, word: routeColors.word }, mate: { line: routeColors.mate, ink: routeColors.mateInk, word: routeColors.mateWord, square: true } };
export function drawRoute(ctx, fit, level, { legs = [], points = [], selected = -1, track = null, ended = null, owner = 'player', faded = false }) {
  const look = routeLook[owner];
  ctx.globalAlpha = faded ? 0.45 : 1;
  const line = (steps, color, width, dash = []) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.lineJoin = 'round'; ctx.beginPath();
    steps.forEach((step, i) => { const x = fit.x(step.position[0]), z = fit.z(step.position[1]); if (i) ctx.lineTo(x, z); else ctx.moveTo(x, z); });
    ctx.stroke(); ctx.setLineDash([]);
  };
  for (const leg of legs) for (const steps of onFloor(leg.path, level)) line(steps, leg.blocked ? routeColors.blocked : look.line, 3, leg.blocked ? [4, 5] : leg.straight ? [9, 5] : []);
  if (track) for (const steps of onFloor(track, level)) line(steps, owner === 'mate' ? look.line : routeColors.track, 1.5);
  const here = place => Math.round(place.elevation / 3.2) === level;
  ctx.textAlign = 'center';
  points.forEach((point, i) => {
    if (!here(point)) return;
    const x = fit.x(point.position[0]), z = fit.z(point.position[1]);
    const size = i === selected ? 11 : 9;
    ctx.fillStyle = look.line; ctx.beginPath(); if (look.square) ctx.rect(x - size + 1, z - size + 1, 2 * size - 2, 2 * size - 2); else ctx.arc(x, z, size, 0, Math.PI * 2); ctx.fill();
    if (i === selected) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.fillStyle = look.ink; ctx.font = 'bold 12px monospace'; ctx.fillText(String(i + 1), x, z + 4);
    const word = routeNotes[point.note]?.short;
    if (word) { ctx.font = 'bold 11px monospace'; ctx.fillStyle = look.word; ctx.fillText(word, x, z - 15); }
  });
  if (ended && here(ended)) {
    const x = fit.x(ended.position[0]), z = fit.z(ended.position[1]);
    ctx.strokeStyle = owner === 'mate' ? look.line : routeColors.track; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 6, z - 6); ctx.lineTo(x + 6, z + 6); ctx.moveTo(x + 6, z - 6); ctx.lineTo(x - 6, z + 6); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
