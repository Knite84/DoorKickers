// The person to bring out in a rescue mission. They kneel where they are held until you free
// them, then walk the exact path you took, so they can go wherever you went. They are drawn
// and hit like a guard (src/npc-body.js) but are never one: nothing counts them as a kill.
import { openDoor } from './door-motion.js';
import { segmentClear } from './combat.js';
import { guardSpeed } from './npc-body.js';
import { rayBox } from './destruction.js';
import { activeProps, doorCenter, doorSize, elevation, playerEye } from './world.js';

export const following = {
  reach: 1.8,    // metres: how close you must be to free or talk to them
  gap: 1.1,      // they stop this far behind you
  hurry: 2.5,    // further behind than this, they run
  room: 0.7,     // step into them and they move aside to this distance
  exit: 1.5,     // how far outside the extraction ring still counts
};
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function createCaptive(place, index) {
  return { id: 90, captive: true, status: 'held', place: index, label: place.label, position: [...place.position], elevation: place.elevation ?? 0, heading: place.heading ?? 0, health: 100, duck: 1, kneel: 1, trail: [] };
}
export const isFreed = captive => !!captive && captive.health > 0 && captive.status !== 'held';

// Whether E would reach the captive. Once freed they only answer when you face them, so
// having them at your shoulder never gets in the way of a door.
export function captiveInReach(state, map) {
  const captive = state.captive;
  if (!captive || captive.health <= 0) return false;
  const away = gap(captive.position, state.player);
  if (away > following.reach || Math.abs(captive.elevation - (state.playerY ?? 0)) > 0.6) return false;
  if (captive.status !== 'held') {
    const [x, z] = state.facing ?? [0, -1], length = Math.hypot(x, z) || 1;
    if (away > 0.05 && ((captive.position[0] - state.player[0]) * x + (captive.position[1] - state.player[1]) * z) / (away * length) < 0.8) return false;
  }
  return segmentClear(state, map, playerEye(state), [captive.position[0], captive.elevation + 0.9, captive.position[1]]);
}
export function talkToCaptive(state) {
  const captive = state.captive, was = captive.status;
  captive.status = was === 'following' ? 'waiting' : 'following';
  captive.trail = [];
  return was === 'held' ? 'Captive freed. They will follow you; face them and press E to have them wait.'
    : captive.status === 'following' ? 'The captive will follow you.' : 'The captive will wait here.';
}
export const captiveAtExit = (state, map) => isFreed(state.captive) && Math.abs(state.captive.elevation - elevation(map.extraction)) < 0.6
  && gap(state.captive.position, map.extraction.position) < map.extraction.radius + following.exit;

// False while a door on the way will not open.
function openDoorAhead(state, map, captive, next) {
  let clear = true;
  map.doors.forEach((door, index) => {
    if (state.doors[index] || Math.abs(elevation(door) - captive.elevation) > 0.6 || gap(captive.position, door.position) > 1.6) return;
    const from = [captive.position[0], captive.elevation + 1, captive.position[1]], to = [next.position[0], next.elevation + 1, next.position[1]];
    const length = Math.hypot(...to.map((v, i) => v - from[i]));
    if (length > 1e-6 && rayBox(from, to.map((v, i) => (v - from[i]) / length), doorCenter(door), doorSize(door), length) !== null && !openDoor(state, map, index, captive.position)) clear = false;
  });
  return clear;
}

// Out of the player's way, in whichever direction has the most room.
export function stepAside(state, map, captive, movePlayer) {
  const dx = captive.position[0] - state.player[0], dz = captive.position[1] - state.player[1], away = Math.hypot(dx, dz);
  if (away >= following.room || Math.abs(captive.elevation - (state.playerY ?? 0)) > 0.6) return;
  const [fx, fz] = state.facing ?? [0, -1], straight = away > 0.02 ? Math.atan2(dz, dx) : Math.atan2(-fz, -fx);
  let best = captive.position, room = away;
  for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4]) {
    const want = [state.player[0] + Math.cos(straight + turn) * following.room, state.player[1] + Math.sin(straight + turn) * following.room];
    const moved = movePlayer(captive.position, [want[0] - captive.position[0], want[1] - captive.position[1]], map, state.doors, false, state.wallPieces, { elevation: captive.elevation, height: 1.8, windows: state.windowHealth, props: activeProps(state, map) });
    if (gap(moved, state.player) > room + 0.01) { best = moved; room = gap(moved, state.player); }
    if (room > following.room - 0.02) break;
  }
  captive.position = [...best];
}

// `support(position, from)` is the height of whatever would hold someone up there.
export function stepCaptive(state, map, rules, delta, { movePlayer, support }) {
  const captive = state.captive;
  if (!captive || captive.health <= 0) return;
  const quiet = state.gait === 'creep' || state.gait === 'crouch', stoop = captive.status === 'held' ? 1 : captive.status === 'following' && quiet ? 0.45 : 0;
  captive.duck += Math.max(-delta * 2.5, Math.min(delta * 2.5, stoop - captive.duck));
  captive.kneel = Math.max(0, Math.min(1, (captive.kneel ?? 0) + (captive.status === 'held' ? delta : -delta) * 2.5));
  if (captive.status === 'held') return;
  stepAside(state, map, captive, movePlayer);
  // Whenever they stop they come to rest on the floor, stair or furniture under them.
  const settle = () => { captive.elevation = Math.max(support(captive.position, captive.elevation), captive.elevation - 5 * delta); };
  if (captive.status !== 'following') { settle(); return; }
  const { trail } = captive, last = trail.at(-1), standing = Math.abs((state.playerY ?? 0) - support(state.player, state.playerY ?? 0)) < 0.05;
  if (standing) captive.playerFloor = state.playerY ?? 0;
  const floor = captive.playerFloor ?? state.playerY ?? 0;
  // Footholds only: a jump leaves no mark until you land.
  if (standing && (!last || gap(last.position, state.player) >= 0.3 || Math.abs(last.elevation - floor) > 0.15)) trail.push({ position: [...state.player], elevation: floor });
  // Never stop over a gap you jumped: keep going until there is something to stand on.
  const footing = () => !trail.length || captive.elevation - support(captive.position, captive.elevation) < 0.6;
  const caughtUp = () => footing() && gap(captive.position, state.player) <= following.gap && Math.abs(captive.elevation - floor) < 0.6;
  if (caughtUp()) {
    settle();
    // With a clear way straight to you, forget any loop you walked in the meantime.
    if (trail.length > 1) {
      const reached = movePlayer(captive.position, [state.player[0] - captive.position[0], state.player[1] - captive.position[1]], map, state.doors, false, state.wallPieces, { elevation: captive.elevation, height: 1.8, windows: state.windowHealth, props: activeProps(state, map) });
      if (gap(reached, state.player) < 0.05) trail.splice(0, trail.length - 1);
    }
    return;
  }
  const behind = gap(captive.position, state.player) > following.hurry || Math.abs(captive.elevation - floor) > 0.6;
  let left = rules.playerSpeed * (behind ? rules.runMultiplier : 1) * guardSpeed(captive) * delta;
  while (left > 0 && trail.length && !caughtUp()) {
    const next = trail[0];
    if (!openDoorAhead(state, map, captive, next)) { settle(); return; }
    const dx = next.position[0] - captive.position[0], dz = next.position[1] - captive.position[1];
    let dy = next.elevation - captive.elevation;
    // Off a ledge: out over the edge first, then down.
    if (dy < -0.5 && dy < -Math.hypot(dx, dz)) {
      if (Math.hypot(dx, dz) > 0.01) dy = 0;
      else { captive.position = [...next.position]; settle(); if (Math.abs(captive.elevation - next.elevation) < 0.05) trail.shift(); break; }
    }
    const length = Math.hypot(dx, dz, dy), share = length > left ? left / length : 1;
    if (Math.hypot(dx, dz) > 0.01) captive.heading = Math.atan2(dz, dx);
    captive.position = [captive.position[0] + dx * share, captive.position[1] + dz * share]; captive.elevation += dy * share;
    captive.stride = (captive.stride ?? 0) + length * share * 7;
    left -= length * share;
    if (share === 1 && Math.abs(next.elevation - captive.elevation) < 0.5) trail.shift(); else if (share < 1) break;
  }
  if (!trail.length) settle();
}
