// How furniture is really built: what a bullet meets on its way through, and what it weighs.
//
// A piece is drawn from boxes (src/furniture.js), so bullets are traced through those same
// boxes: what you see is what stops a shot, and a shot between table legs passes. Thin boxes
// are solid panels. Thick ones are hollow, with a skin and something inside, as `builds` says.
// The figures are estimates (see src/materials.js), chosen so the order of things is right.
import { furnitureBoxes, furnitureBounds, isFurniture } from './furniture.js';
import { densityOf, lossPerCm } from './materials.js';

const panel = { woodGrain: 'oak', paintedCabinet: 'mdf', wovenFabric: 'foam', leatherGrain: 'foam', counterStone: 'granite', brushedMetal: 'steel', ceramic: 'porcelain', mirror: 'glass', glass: 'glass', moldedPlastic: 'plastic' };
// Some things are drawn thicker than they are: their real thickness in cm.
const real = { steel: 0.3, glass: 0.8, porcelain: 1.2, plastic: 0.4 };
const THICK = 0.07;   // metres: from here up a box is hollow

// `skin` is [material, cm]; `inside` a material or an average density in kg/m³ (0 is empty).
const drawers = { skin: ['oak', 1.2], inside: 50 };
const cupboard = { skin: ['mdf', 1.6], inside: 40 };
const padded = { skin: ['pine', 0.5], inside: 'foam' };
const builds = {
  nightstand: { skin: ['oak', 1], inside: 20 }, dresser: drawers, desk: drawers, toyChest: drawers, mediaConsole: { skin: ['oak', 1.2], inside: 40 },
  cabinets: cupboard, vanity: cupboard, island: cupboard, linenCabinet: cupboard, cubbyTower: { skin: ['mdf', 0], inside: 80 },
  bookcase: { skin: ['oak', 0], inside: 'paper' },
  sofa: padded, armchair: padded, bench: padded, chair: padded, barStool: padded,
  bed: { skin: ['pine', 1.8], inside: 0 },
  closetRun: { skin: ['mdf', 0], inside: 60 }, storageShelf: { skin: ['plastic', 0.3], inside: 90 }, totes: { skin: ['plastic', 0.3], inside: 90 },
  laundryMachine: { skin: ['steel', 0.1], inside: 80 }, fridge: { skin: ['steel', 0.06], inside: 45 },
  furnace: { skin: ['steel', 0.12], inside: 50 }, waterHeater: { skin: ['steel', 0.3], inside: 'water' },
  fireplace: { skin: ['brick', 0], inside: 'brick' }, barCounter: { skin: ['brick', 0], inside: 'brick' },
  toilet: { skin: ['porcelain', 1.2], inside: 0 }, tubShower: { skin: ['porcelain', 0.6], inside: 0 }, soakingTub: { skin: ['porcelain', 0.8], inside: 0 },
  plantStand: { skin: ['porcelain', 0.6], inside: 200 },
  // The first maps' plain blocks.
  crate: { skin: ['pine', 2.5], inside: 60 }, table: { skin: ['oak', 3], inside: 60 }, planter: { skin: ['pine', 2.5], inside: 'soil' },
};
const soft = new Set(['foam']);   // drawn thick, and solid all the way through

const partsCache = new WeakMap();
// The parts of a piece: { center, size, round, ...how it is built }.
export function makeup(prop) {
  let parts = partsCache.get(prop);
  if (parts) return parts;
  const build = builds[prop.kind] ?? cupboard;
  const boxes = isFurniture(prop) ? furnitureBoxes(prop) : [{ center: [prop.position[0], (prop.elevation ?? 0) + (prop.height ?? 1.1) / 2, prop.position[1]], size: [prop.size[0], prop.height ?? 1.1, prop.size[1]] }];
  parts = boxes.filter(box => !box.overhead).map(({ center, size, finish, shape, axis }) => {
    const thin = Math.min(...size), material = panel[finish] ?? 'mdf', round = shape === 'cylinder' && !axis;
    if (thin >= THICK && !(soft.has(material) && builds[prop.kind] !== padded && build !== builds.bookcase && build !== builds.closetRun)) return { center, size, round, ...build };
    return { center, size, round, solid: material, share: Math.min(1, (real[material] ?? Infinity) / (thin * 100)) };
  });
  partsCache.set(prop, parts);
  return parts;
}

// Where a line runs inside one part: [entry, exit, slant at entry, slant at exit] or null.
// Slant is how square-on it crosses that face, 1 for straight.
function inside(part, origin, direction, limit) {
  let near = 0, far = limit, nearAxis = -1, farAxis = -1;
  for (let axis = 0; axis < 3; axis++) {
    const low = part.center[axis] - part.size[axis] / 2 - origin[axis], high = low + part.size[axis], d = direction[axis];
    if (Math.abs(d) < 1e-8) { if (low > 0 || high < 0) return null; continue; }
    const a = Math.min(low / d, high / d), b = Math.max(low / d, high / d);
    if (a > near) { near = a; nearAxis = axis; }
    if (b < far) { far = b; farAxis = axis; }
    if (near >= far) return null;
  }
  if (part.round) {
    // An upright cylinder: cut the box's stretch down to the round (or oval) middle.
    const rx = part.size[0] / 2, rz = part.size[2] / 2;
    const ox = (origin[0] - part.center[0]) / rx, oz = (origin[2] - part.center[2]) / rz, dx = direction[0] / rx, dz = direction[2] / rz;
    const a = dx * dx + dz * dz, b = ox * dx + oz * dz, c = ox * ox + oz * oz - 1;
    if (a < 1e-9) { if (c > 0) return null; }
    else {
      const root = b * b - a * c;
      if (root <= 0) return null;
      near = Math.max(near, (-b - Math.sqrt(root)) / a); far = Math.min(far, (-b + Math.sqrt(root)) / a);
      if (near >= far) return null;
      return [near, far, 1, 1];
    }
  }
  const slant = axis => axis < 0 ? 1 : Math.max(0.05, Math.abs(direction[axis]));
  return [near, far, slant(nearAxis), slant(farAxis)];
}

// A bullet's way through a piece: null if it meets nothing, else what it costs, where it goes
// in and comes out (metres along the line), and the parts it met first and last.
export function crossing(prop, origin, direction, limit = 80) {
  if (isFurniture(prop) && !inside(furnitureBounds(prop), origin, direction, limit)) return null;
  let cost = 0, enter = Infinity, leave = -Infinity, first = null, last = null;
  for (const part of makeup(prop)) {
    const span = inside(part, origin, direction, limit);
    if (!span) continue;
    const [near, far, slantIn, slantOut] = span, path = (far - near) * 100;
    if (part.solid) cost += lossPerCm(part.solid) * path * part.share;
    else {
      const [material, thickness] = part.skin, skin = Math.min(path, thickness / slantIn + thickness / slantOut);
      cost += lossPerCm(material) * skin + lossPerCm(part.inside) * (path - skin);
    }
    if (near < enter) { enter = near; first = part; }
    if (far > leave) { leave = far; last = part; }
  }
  return first && { cost, enter, leave, first, last };
}

// Whether crouching behind a piece really protects you: most lines across it stop a pistol
// round, which is what guards carry. Otherwise it only hides you.
export const pistolBudget = 2;
const coverCache = new WeakMap();
export function stopsPistols(prop) {
  if (coverCache.has(prop)) return coverCache.get(prop);
  const height = isFurniture(prop) ? furnitureBounds(prop).size[1] : prop.height ?? 1.1, base = prop.elevation ?? 0;
  const across = prop.size[0] <= prop.size[1] ? 0 : 1, along = 1 - across, direction = across === 0 ? [1, 0, 0] : [0, 0, 1];
  let stopped = 0, lines = 0;
  for (let i = 0; i < 9; i++) for (const y of [0.25, 0.4, 0.55, 0.7]) {
    if (y > Math.min(height, 0.9)) continue;
    const at = [0, 0]; at[across] = prop.position[across] - 5; at[along] = prop.position[along] + (i / 8 - 0.5) * prop.size[along] * 0.9;
    lines++;
    if ((crossing(prop, [at[0], base + y, at[1]], direction)?.cost ?? 0) >= pistolBudget) stopped++;
  }
  const result = lines > 0 && stopped / lines >= 0.7;
  coverCache.set(prop, result);
  return result;
}

// Weight in kilograms, from the same parts.
const weights = new WeakMap();
export function furnitureWeight(prop) {
  if (weights.has(prop)) return weights.get(prop);
  let total = 0;
  for (const part of makeup(prop)) {
    const [x, y, z] = part.size, volume = x * y * z * (part.round ? Math.PI / 4 : 1);
    if (part.solid) { total += volume * densityOf(part.solid) * part.share; continue; }
    const shell = Math.min(volume, 2 * (x * y + y * z + x * z) * part.skin[1] / 100);
    total += shell * densityOf(part.skin[0]) + (volume - shell) * (part.inside ? densityOf(part.inside) : 0);
  }
  weights.set(prop, total);
  return total;
}
