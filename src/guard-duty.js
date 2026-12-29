// What guards do when trouble leaves the house they guard, on a map with a neighborhood
// (`map.outside`). Some go after it and the rest hold the house. Those who went break off once
// they are too far out or too long gone, walk back, and stand watch for a while before their
// rounds. No Three.js here.
import { lookAround } from './look-around.js';
import { guardDisabled } from './npc-body.js';
import { roomReverb } from './sound-plan.js';
import { elevation } from './world.js';

export const duty = {
  share: 0.5,      // how many of the guards on their feet go; at least one
  leash: 55,       // metres from the lot at which they turn back
  patience: 40,    // seconds off the lot before they turn back, unless they have someone in sight
  watch: 30,       // seconds they stand guard at the house afterwards
  openSight: 3,    // out in the open they see this much further than among rooms
  jog: 1.5,        // and they cover ground this much faster
  lead: 14,        // metres they go on the way someone ran, when they get to where they were last seen
  leads: 3,        // how many times they do that before they give up
  indoors: 8,      // metres of head start that a floor's difference is worth, choosing who goes
};
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const fit = (state, guard) => !guardDisabled(guard) && guard.stunnedUntil <= state.elapsed;
const away = (map, position) => !!map.outside && !map.outside.inLot(position);
const fromLot = ({ bounds }, [x, z]) => Math.hypot(Math.max(0, bounds.minX - x, x - bounds.maxX), Math.max(0, bounds.minZ - z, z - bounds.maxZ));

// How much further than usual this guard sees.
const inOpen = (map, guard) => !!map?.outside && (away(map, guard.position) || roomReverb(map, [guard.position[0], elevation(guard) + 1, guard.position[1]]) === 'outdoor');
export const openSight = (map, guard) => inOpen(map, guard) ? duty.openSight : 1;
export const openPace = (map, guard) => guard.target?.kind === 'player' && inOpen(map, guard) ? duty.jog : 1;

// Which way the player was going when a guard last had them in sight, out of doors.
function noteFlight(state) {
  if (!state.guards.some(guard => guard.seesPlayer && guard.target?.kind === 'player')) return;
  const { flight } = state, moved = flight ? gap(flight.position, state.player) : 0;
  if (!flight || state.elapsed - flight.time > 1.5) state.flight = { position: [...state.player], time: state.elapsed, toward: null };
  else if (moved > 0.8) state.flight = { position: [...state.player], time: state.elapsed, toward: state.player.map((v, i) => (v - flight.position[i]) / moved) };
}
// At the place they were last seen, with nobody there: on in the direction they ran.
function followOn(state, map, guard) {
  const { target } = guard, toward = state.flight?.toward;
  if (!toward || guard.seesPlayer || target.kind !== 'player' || (target.leads ?? 0) >= duty.leads || gap(guard.position, target.position) > 0.8 || state.elapsed - state.flight.time > 40 || !inOpen(map, guard)) return;
  for (let far = duty.lead; far > 3; far -= 2) {
    const position = target.position.map((v, i) => v + toward[i] * far);
    if (!map.outside.open(target.position, position)) continue;
    guard.target = { ...target, position, elevation: map.outside.height(position), time: state.elapsed, leads: (target.leads ?? 0) + 1 };
    return;
  }
}

// Who goes is settled once, when the trouble first leaves the lot, and stands until it is over.
function chooseChasers(state, map, target) {
  if (state.pursuit) return;
  const able = state.guards.filter(guard => fit(state, guard) && !guard.wounded && !guard.brokeOff);
  const far = guard => gap(guard.position, target.position) + (Math.abs(elevation(guard) - target.elevation) > 1.5 ? duty.indoors : 0) - (guard.seesPlayer ? 20 : 0);
  const count = able.length ? Math.max(1, Math.floor(state.guards.filter(guard => fit(state, guard)).length * duty.share)) : 0;
  state.pursuit = { ids: able.sort((a, b) => far(a) - far(b)).slice(0, count).map(guard => guard.id), since: state.elapsed };
}
// The stop on this guard's own round nearest to the trouble, that nobody else is holding.
function holdingPlace(state, guard, toward) {
  const stops = guard.path.map((position, i) => ({ position, elevation: guard.pathElevations?.[i] ?? guard.patrolElevation ?? 0 }));
  const taken = stop => state.guards.some(other => other !== guard && !guardDisabled(other) && other.holdAt && gap(other.holdAt.position, stop.position) < 1.2 && Math.abs(other.holdAt.elevation - stop.elevation) < 1);
  const near = (a, b) => gap(a.position, toward) - gap(b.position, toward);
  return stops.filter(stop => !taken(stop)).sort(near)[0] ?? stops[0];
}
const say = (state, guard, text) => { state.lastGuardReport = `GUARD ${guard.id + 1}: ${text}`; state.guardReportUntil = state.elapsed + 8; };

export function endPursuit(state, map) {
  noteFlight(state);
  if (state.pursuit && !state.guards.some(guard => fit(state, guard) && guard.target && away(map, guard.target.position))) state.pursuit = null;
}

// Called for a guard with nothing more pressing. Returns true when it has moved them; false
// leaves them to what they would do anyway: chase, search, or walk their round.
export function stepDuty(state, map, guard, rules, walk) {
  if (!map.outside) return false;
  if (guard.target) followOn(state, map, guard);
  const { target } = guard, out = away(map, guard.position);
  if (target && !away(map, target.position)) {   // the trouble is on the lot: everybody's business
    guard.chasing = guard.brokeOff = false; guard.holdAt = null; guard.leftAt = null;
    return false;
  }
  if (target) {
    target.elevation = map.outside.height(target.position);
    chooseChasers(state, map, target);
    guard.chasing = !guard.brokeOff && state.pursuit.ids.includes(guard.id);
    if (out) guard.leftAt ??= state.elapsed; else guard.leftAt = null;
    if (guard.chasing && (fromLot(map.outside, guard.position) > duty.leash || out && !guard.seesPlayer && state.elapsed - guard.leftAt > duty.patience)) {
      guard.chasing = false; guard.brokeOff = true;
      say(state, guard, 'Breaking off. Back to the house.');
    }
    if (guard.chasing) return false;
    guard.holdToward = [...target.position];
  } else {
    // They have lost track of it. Whoever is still out there goes back and stands watch.
    if (guard.chasing || out && !guard.holdAt) { guard.holdToward ??= [...guard.position]; if (out) say(state, guard, 'Lost them. Back to the house.'); }
    guard.chasing = false;
    if (!guard.holdToward) return false;
  }
  if (!guard.holdAt) { guard.holdAt = holdingPlace(state, guard, guard.holdToward); guard.holdUntil = null; }
  if (gap(guard.position, guard.holdAt.position) > 0.6 || Math.abs(elevation(guard) - guard.holdAt.elevation) > 0.5) {
    guard.mode = 'return'; guard.holdUntil = null;
    walk(guard.holdAt, rules.patrolSpeed * (target ? 1.3 : 1));
    return true;
  }
  if (target || guard.holdUntil == null) {
    if (guard.holdUntil == null) guard.watching = { since: state.elapsed, base: Math.atan2(guard.holdToward[1] - guard.position[1], guard.holdToward[0] - guard.position[0]), arc: 0.8, seed: guard.id + Math.floor(state.elapsed) };
    guard.holdUntil = state.elapsed + duty.watch;
  }
  if (state.elapsed >= guard.holdUntil) { guard.holdAt = guard.holdToward = guard.leftAt = null; guard.brokeOff = false; guard.mode = 'patrol'; return false; }
  guard.mode = 'hold';
  // Whoever they can see, they keep facing.
  if (guard.seesPlayer && target) guard.heading = Math.atan2(target.position[1] - guard.position[1], target.position[0] - guard.position[0]);
  else lookAround(guard, state.elapsed, guard.watching);
  return true;
}
