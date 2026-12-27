// Where everything you carry lies on the loadout bench. Pure and tested; src/kit-view.js draws it.
// Metres, seen from above: x to the right, z towards you, [0, 0] the middle of the bench.
import { items, weaponKey } from './kit.js';
import { modelFor } from './weapon-models.js';
import { partBounds } from './weapon-parts.js';

export const LABEL = 0.07;   // kept free under each thing for its name
const GUN = 0.34;   // the narrowest mat, so a pistol's has room for its name and swap button
const GAP = 0.045, EDGE = 0.045, HEAD = 0.1;   // HEAD: along the top, where the screen's title sits

// How long and tall a gun is, lying on its side.
const sizes = new Map();
export function gunSize(key, fitted = false) {
  const name = `${key}|${fitted}`;
  if (sizes.has(name)) return sizes.get(name);
  let [y0, y1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const part of modelFor(key).parts) {
    if (part.role === 'hand' || part.role === 'suppressor' && !fitted) continue;
    const { min, max } = partBounds(part);
    y0 = Math.min(y0, min[1]); y1 = Math.max(y1, max[1]); z0 = Math.min(z0, min[2]); z1 = Math.max(z1, max[2]);
  }
  const size = [z1 - z0, y1 - y0]; sizes.set(name, size); return size;
}

// The room each thing keeps, enough for the most you can pack, so nothing else moves when
// you take one more. In the order they are laid out.
const room = {
  molotov: [0.44, 0.27], grenade: [0.32, 0.21], flashbang: [0.36, 0.14], medkit: [0.24, 0.2], detcord: [0.21, 0.19], claymore: [0.24, 0.13],
  pickgun: [0.21, 0.13], nightvision: [0.15, 0.17], thermal: [0.15, 0.16], knife: [0.31, 0.06], crowbar: [0.62, 0.11], axe: [0.47, 0.18],
};
export const benchOrder = Object.keys(room);

// Where each piece of a pile lies, from the middle of its place: [x, height, z, turn].
const row = (n, step) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * step);
const askew = [0.05, -0.09, 0.07, -0.04, 0.1, -0.07, 0.03, -0.1];   // nobody lays things out perfectly
export function pile(id, count) {
  const n = Math.min(count, items[id].max);
  if (id === 'grenade') { const first = Math.min(4, n), second = n - first; return [...row(first, 0.08).map((x, i) => [x, 0, second ? -0.05 : 0, askew[i] * 3]), ...row(second, 0.08).map((x, i) => [x, 0, 0.055, askew[i + 4] * 3])]; }
  if (id === 'flashbang') return row(n, 0.044).map((x, i) => [x, 0, 0, askew[i] * 0.4]);
  // Bottles: up to five side by side, the rest in the grooves between them.
  if (id === 'molotov') { const base = row(Math.min(5, n), 0.086); return [...base.map(x => [x, 0, 0, 0]), ...row(n - base.length, 0.086).map(x => [x, 0.068, 0.004, 0])]; }
  const [dx, up, dz] = { medkit: [0.007, 0.087, -0.006], detcord: [0.01, 0.024, -0.008], claymore: [0.007, 0.047, -0.008] }[id] ?? [0, 0, 0];
  return Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * dx, i * up, (i - (n - 1) / 2) * dz, n > 1 ? askew[i] : 0]);
}

// Fills rows from left to right, no wider than `limit`.
function rows(cells, limit) {
  const out = [];
  for (const cell of cells) {
    const last = out.at(-1), width = last ? last.width + GAP + cell.w : 0;
    if (last && width <= limit + 1e-9) { last.cells.push(cell); last.width = width; last.height = Math.max(last.height, cell.h); }
    else out.push({ cells: [cell], width: cell.w, height: cell.h });
  }
  return out;
}

// Lays out a kit for a view `aspect` times as wide as it is tall, using whichever row width
// lets everything be drawn largest. Returns { width, height, cells: [{ id, x, z, w, h }] };
// h includes the label's strip along the bottom of each cell.
export function layBench(kit, aspect = 1.36) {
  const gun = slot => { const id = kit[slot], [w, h] = gunSize(weaponKey(kit, id), !!kit.weapons[id]?.suppressor); return { id: slot, w: Math.max(GUN, w), h: h + LABEL }; };
  const cells = [gun('primary'), gun('alternate'), ...benchOrder.map(id => ({ id, w: room[id][0], h: room[id][1] + LABEL }))];
  const widest = Math.max(...cells.map(cell => cell.w));
  let best = null;
  for (let limit = widest; limit < widest + 3; limit += 0.05) {
    const set = rows(cells, limit), width = Math.max(...set.map(r => r.width)) + 2 * EDGE, height = set.reduce((sum, r) => sum + r.height, 0) + (set.length - 1) * GAP * 0.4 + 2 * EDGE + HEAD;
    const need = Math.max(width, height * aspect);
    if (!best || need < best.need - 1e-6) best = { need, set, height };
  }
  const width = best.need, height = best.need / aspect, spare = (height - best.height) / best.set.length;
  let top = -height / 2 + HEAD + EDGE + spare / 2;
  const placed = [];
  for (const { cells: line, width: used, height: tall } of best.set) {
    // Spread a short row out, but not to the corners.
    const extra = Math.min(0.16, (width - 2 * EDGE - used) / (line.length + 1)), total = used + extra * (line.length - 1);
    let x = -total / 2;
    for (const cell of line) { placed.push({ ...cell, x: x + cell.w / 2, z: top + (tall - cell.h) / 2 + cell.h / 2 }); x += cell.w + GAP + extra; }
    top += tall + GAP * 0.4 + spare;
  }
  return { width, height, cells: placed };
}
