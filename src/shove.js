// Furniture you can move (docs/IMPROVEMENT_PLAN.md, effort 11). Pure simulation, tested in Node.
//
// Hold the shove key at a loose piece and it slides the way you face, slower the heavier it is;
// walk backward to drag it. Tap the key at a table or bookcase and it goes over. Moved pieces are
// new entries in `state.props`, so the map itself never changes. They turn only by going over.
import { blockedByHold } from './arrest.js';
import { alertGuards, segmentClear } from './combat.js';
import { rayBox } from './destruction.js';
import { furnitureWeight } from './furniture-makeup.js';
import { isFurniture } from './furniture.js';
import { doorAhead, kickDoor } from './door-motion.js';
import { piecesInArea } from './spatial.js';
import { doorCenter, doorSize, elevation, propAt, propDown, propHeight, propsOf, stairHeight, supportHeight, windowCenter, windowSize } from './world.js';

export const shoving = {
  loose: ['nightstand', 'endTable', 'dresser', 'desk', 'toyChest', 'mediaConsole', 'cubbyTower', 'bookcase', 'sofa', 'armchair', 'bench', 'chair', 'barStool', 'bed', 'storageShelf', 'totes', 'laundryMachine', 'fridge', 'plantStand', 'linenCabinet', 'diningTable', 'coffeeTable'],
  tips: ['diningTable', 'coffeeTable', 'endTable', 'desk', 'bookcase', 'storageShelf'],
  heaviest: 250,               // kg one person can shift at all
  reach: 0.75,                 // metres from you to the piece
  slack: 0.35,                 // further than this beyond your reach and you lose your grip
  settle: 1,                   // seconds between fresh routes and shadows while a piece slides
  strength: 45,                // speed in m/s is this over the weight, within the limits below
  slowest: 0.18, fastest: 1.1,
  tap: 0.22,                   // seconds: a shorter press tips the piece over
  fall: 0.4,                   // seconds to go over
  noise: { slide: 3, perKg: 1 / 30, tip: 9, every: 0.5 },
  guard: { grip: 0.5, wedged: 4, gain: 0.25 },   // guards shove at this share of your pace, and knock a piece over after this long without gaining this much ground
};
export const pushSpeed = weight => Math.max(shoving.slowest, Math.min(shoving.fastest, shoving.strength / weight));
export const isLoose = prop => isFurniture(prop) && shoving.loose.includes(prop.kind) && furnitureWeight(prop) <= shoving.heaviest;
export const canGoOver = prop => isLoose(prop) && shoving.tips.includes(prop.kind) && !prop.flipped;

const boxOf = prop => ({ center: [prop.position[0], elevation(prop) + propHeight(prop) / 2, prop.position[1]], size: [prop.size[0], propHeight(prop), prop.size[1]] });
const overlap = (a, b) => [0, 1, 2].reduce((volume, axis) => volume * Math.max(0, Math.min(a.center[axis] + a.size[axis] / 2, b.center[axis] + b.size[axis] / 2) - Math.max(a.center[axis] - a.size[axis] / 2, b.center[axis] - b.size[axis] / 2)), 1);
const standing = state => [...state.guards, state.captive, state.mate].filter(person => person && !person.ragdoll && person.health > 0);
// Whether a piece can go from where it is to `next`. What it already touched it may keep touching.
function fits(state, map, index, next, pusher) {
  const before = boxOf(propAt(state, map, index)), after = boxOf(next), shrink = box => ({ center: [box.center[0], box.center[1] + 0.03, box.center[2]], size: [box.size[0] - 0.02, box.size[1] - 0.08, box.size[2] - 0.02] });
  const from = shrink(before), to = shrink(after), [x, , z] = to.center, [w, , d] = to.size;
  const worse = box => overlap(to, box) > overlap(from, box) + 1e-6;
  if (x - w / 2 < map.bounds.minX || x + w / 2 > map.bounds.maxX || z - d / 2 < map.bounds.minZ || z + d / 2 > map.bounds.maxZ) return false;
  for (const piece of piecesInArea(state.wallPieces, x - w / 2, x + w / 2, z - d / 2, z + d / 2)) if (piece.hp > 0 && !piece.open && worse(piece)) return false;
  if (map.doors.some((door, i) => !state.doors[i] && worse({ center: doorCenter(door), size: doorSize(door) }))) return false;
  if ((map.windows ?? []).some((window, i) => state.windowHealth[i] > 0 && worse({ center: windowCenter(window), size: windowSize(window) }))) return false;
  if (propsOf(state, map).some((prop, i) => i !== index && !propDown(state, i) && worse(boxOf(prop)))) return false;
  if (standing(state).some(person => person !== pusher && worse({ center: [person.position[0], elevation(person) + 0.9, person.position[1]], size: [0.5, 1.8, 0.5] }))) return false;
  if (pusher && worse({ center: [state.player[0], (state.playerY ?? 0) + 0.9, state.player[1]], size: [0.5, 1.8, 0.5] })) return false;
  // It stays on the floor it stands on, and off the stairs.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const corner = [x + sx * w * 0.45, z + sz * d * 0.45];
    if (stairHeight(map, corner) !== null || Math.abs(supportHeight(state, map, corner, elevation(next) + 0.1) - elevation(next)) > 0.13) return false;
  }
  return true;
}
function put(state, map, index, next) {
  state.props ??= [...map.props]; state.props[index] = next;
  (state.shifted ??= {})[index] = true;
}
// Routes, cover and settled bodies look again when this changes. Rebuilding them for every
// centimetre would be slow, so a sliding piece does it about once a second and when you let go.
const settle = state => { state.unsettled = null; state.propMoved = (state.propMoved ?? 0) + 1; state.propStamp = (state.propStamp ?? 0) + 1; };
// Slide a piece by [dx, dz]. Returns true when it moved.
export function slide(state, map, index, dx, dz, pusher) {
  const prop = propAt(state, map, index), next = { ...prop, position: [prop.position[0] + dx, prop.position[1] + dz] };
  if (!fits(state, map, index, next, pusher)) return false;
  put(state, map, index, next);
  state.unsettled ??= state.elapsed;
  return true;
}
// Put a piece over on its side, away from `dir` (a unit step along x or z). Returns true when there was room.
export function tipOver(state, map, rules, index, dir) {
  const prop = propAt(state, map, index);
  if (!canGoOver(prop)) return false;
  const along = dir[0] ? 0 : 1, height = propHeight(prop), depth = prop.size[along], size = [...prop.size]; size[along] = height;
  // It turns about its far edge. Where there is no room beyond, it slides back as it goes.
  for (let back = 0; back <= height + 0.01; back += 0.1) {
    const position = [...prop.position]; position[along] += dir[along] * (depth / 2 + height / 2 - back);
    const next = { ...prop, position, size, height: depth, flipped: { from: prop, dir, shift: -back, at: state.elapsed } };
    if (!fits(state, map, index, next, state)) continue;
    put(state, map, index, next); settle(state);
    const spot = [position[0], elevation(prop) + 0.3, position[1]];
    state.events.push({ type: 'furniture-tip', position: spot, index }); alertGuards(state, rules, spot, shoving.noise.tip, map);
    return true;
  }
  return false;
}

// The nearest point of a piece to the player, near the floor, and whether nothing solid is between.
function touching(state, map, index, reach) {
  const prop = propAt(state, map, index), y = elevation(prop) + 0.2, at = [0, 1].map(axis => Math.max(prop.position[axis] - prop.size[axis] / 2, Math.min(prop.position[axis] + prop.size[axis] / 2, state.player[axis])));
  return Math.abs(elevation(prop) - (state.playerY ?? 0)) <= 0.5 && Math.hypot(at[0] - state.player[0], at[1] - state.player[1]) <= reach
    && segmentClear(state, map, [state.player[0], y, state.player[1]], [at[0], y, at[1]]);
}
// The loose piece straight ahead of the player, or -1.
export function pieceAhead(state, map) {
  const size = Math.hypot(...state.facing) || 1, direction = [state.facing[0] / size, 0, state.facing[1] / size];
  let best = -1, nearest = shoving.reach;
  propsOf(state, map).forEach((prop, index) => {
    if (propDown(state, index) || !isLoose(prop) || Math.abs(elevation(prop) - (state.playerY ?? 0)) > 0.5) return;
    const distance = rayBox([state.player[0], elevation(prop) + 0.2, state.player[1]], direction, [prop.position[0], elevation(prop) + 0.2, prop.position[1]], [prop.size[0] + 0.1, 1, prop.size[1] + 0.1], nearest);
    if (distance !== null && distance < nearest && touching(state, map, index, shoving.reach + 0.1)) { nearest = distance; best = index; }
  });
  return best;
}
const names = { mediaConsole: 'media console', cubbyTower: 'shelves', storageShelf: 'shelves', laundryMachine: 'machine', barStool: 'stool', linenCabinet: 'cabinet', diningTable: 'table', coffeeTable: 'table', endTable: 'side table', toyChest: 'chest', plantStand: 'plant', totes: 'boxes' };
// What the shove key would do now, for the prompt: { kind: 'door' | 'piece', … } or null.
export function shoveTarget(state, map) {
  if (state.status !== 'active' || state.playerCover) return null;
  const door = doorAhead(state, map, state.player, state.playerY ?? 0, state.facing);
  if (door >= 0) return { kind: 'door', index: door };
  const index = pieceAhead(state, map);
  if (index < 0) return null;
  const prop = propAt(state, map, index);
  return { kind: 'piece', index, name: names[prop.kind] ?? prop.kind, tips: canGoOver(prop) };
}
const say = (state, text) => { state.shoveNote = { text }; };
// One step of the shove key. True while a piece is in hand, so the ordinary walk is skipped.
export function stepShove(state, map, rules, delta, input, movePlayer) {
  let held = state.shoving;
  if (state.unsettled != null && state.elapsed - state.unsettled >= shoving.settle) settle(state);
  if (!input.shove) {
    if (held?.dir && !held.slid && state.elapsed - held.since <= shoving.tap && !tipOver(state, map, rules, held.index, held.dir)) say(state, canGoOver(propAt(state, map, held.index)) ? 'No room to tip it over.' : 'Hold the key to push it.');
    if (held?.slid) settle(state);
    state.shoving = null; return false;
  }
  if (!held) {
    const target = shoveTarget(state, map);
    state.shoving = held = {};
    if (!target) return false;
    if (target.kind === 'door') { if (state.elapsed >= state.nextUse) say(state, kickDoor(state, map, rules, target.index, state.player)); return false; }
    const alongX = Math.abs(state.facing[0]) >= Math.abs(state.facing[1]);
    Object.assign(held, { index: target.index, since: state.elapsed, dir: alongX ? [Math.sign(state.facing[0]), 0] : [0, Math.sign(state.facing[1])] });
  }
  if (!held.dir) return false;
  // Broken, or left behind: out of a window, say.
  if (propDown(state, held.index) || !touching(state, map, held.index, shoving.reach + shoving.slack)) { if (held.slid) settle(state); state.shoving = {}; return false; }
  if (state.elapsed - held.since <= shoving.tap) return true;
  const weight = furnitureWeight(propAt(state, map, held.index)), back = (input.x ?? 0) * held.dir[0] + (input.z ?? 0) * held.dir[1] < -0.3;
  const pace = pushSpeed(weight) * (back ? -0.7 : 1) * delta, step = held.dir.map(v => v * pace);
  const walk = by => movePlayer(state.player, by, map, state.doors, rules.ghost, state.wallPieces, { elevation: state.playerY, height: 1.1, windows: state.windowHealth, props: propsOf(state, map).filter((_, index) => index !== held.index && !propDown(state, index)) });
  const moved = walk(step);
  // You and the piece go together, or not at all.
  if (Math.hypot(moved[0] - state.player[0], moved[1] - state.player[1]) < Math.abs(pace) * 0.5 || blockedByHold(state, rules, state.player, moved) || !slide(state, map, held.index, ...step)) { if (!held.stuck) say(state, 'It will not go any further.'); held.stuck = true; return true; }
  state.player = moved; held.slid = true; held.stuck = false;
  if (state.elapsed >= (held.heardAt ?? 0)) {
    held.heardAt = state.elapsed + shoving.noise.every;
    const position = [state.player[0], (state.playerY ?? 0) + 0.2, state.player[1]];
    state.events.push({ type: 'furniture-slide', position }); alertGuards(state, rules, position, shoving.noise.slide + weight * shoving.noise.perKg, map);
  }
  return true;
}

// Someone walking who meets furniture that was put in their way pushes it aside, and knocks it
// over if it is wedged, so a barricade buys time but never traps anyone.
export function pushThrough(state, map, person, heading, delta) {
  if (!state.shifted) return;
  // How long they have been walking without getting anywhere, whatever the piece itself does.
  const from = person.wedged;
  if (!from || state.elapsed - from.seen > 0.5 || Math.hypot(person.position[0] - from.at[0], person.position[1] - from.at[1]) > shoving.guard.gain) person.wedged = { at: [...person.position], since: state.elapsed, seen: state.elapsed };
  person.wedged.seen = state.elapsed;
  // The body's own width, reaching a little ahead: a shoulder caught on a corner counts.
  const ahead = [person.position[0] + Math.cos(heading) * 0.25, person.position[1] + Math.sin(heading) * 0.25];
  propsOf(state, map).forEach((prop, index) => {
    if (!state.shifted[index] || propDown(state, index) || Math.abs(elevation(prop) - elevation(person)) > 0.6) return;
    if (Math.abs(ahead[0] - prop.position[0]) > prop.size[0] / 2 + 0.3 || Math.abs(ahead[1] - prop.position[1]) > prop.size[1] / 2 + 0.3) return;
    const pace = pushSpeed(furnitureWeight(prop)) * shoving.guard.grip * delta, alongX = Math.abs(Math.cos(heading)) >= Math.abs(Math.sin(heading));
    const main = alongX ? [Math.sign(Math.cos(heading)) * pace, 0] : [0, Math.sign(Math.sin(heading)) * pace];
    // Straight on, or aside.
    if ([main, [main[1], main[0]], [-main[1], -main[0]]].some(([dx, dz]) => slide(state, map, index, dx, dz, person)) && state.elapsed - person.wedged.since < shoving.guard.wedged) return;
    if (state.elapsed - person.wedged.since >= shoving.guard.wedged) {
      // It goes over, and they climb across.
      person.wedged = { at: [...person.position], since: state.elapsed, seen: state.elapsed }; (state.propTipped ??= {})[index] = { dir: alongX ? [Math.sign(main[0]), 0] : [0, Math.sign(main[1])], at: state.elapsed }; state.propBroken = (state.propBroken ?? 0) + 1; settle(state);
      state.events.push({ type: 'furniture-tip', position: [prop.position[0], elevation(prop) + 0.3, prop.position[1]], index });
    }
  });
}
