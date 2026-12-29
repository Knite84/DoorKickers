// Walking to a place along the grid of src/navigation.js, for guards and for a teammate.
import { findGuardPath, navigationFor } from './navigation.js';
import { guardSpeed } from './npc-body.js';
import { pushThrough } from './shove.js';
import { activeProps, elevation, stairHeight, supportHeight } from './world.js';

const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const foot = 0.1;   // metres: a gap in the floor narrower than two of these is stepped over
export function footing(state, map, person) {
  const height = elevation(person), [x, z] = person.position, stair = stairHeight(map, person.position);
  if (stair !== null && Math.abs(stair - height) < 0.5) return stair;
  const under = supportHeight(state, map, person.position, height);
  if (under > height - 0.12) return under;
  // Over an edge, unless there is floor on both sides of a narrow gap.
  const side = (dx, dz) => supportHeight(state, map, [x + dx, z + dz], height);
  return Math.max(under, Math.min(side(foot, 0), side(-foot, 0)), Math.min(side(0, foot), side(0, -foot)));
}
// `openDoors` is called before each step, to deal with whatever is shut.
export function walkTo(person, target, speed, state, map, delta, movePlayer, openDoors) {
  if (speed <= 0 || gap(person.position, target.position) < (target.precise ? 0.045 : 0.25) && Math.abs(elevation(person) - target.elevation) < 0.3) return;
  const signature = navigationFor(state, map).signature;
  // The way between a house and the streets around it is long to work out and changes little.
  const long = !!map.outside && map.outside.inLot(person.position) !== map.outside.inLot(target.position) && gap(person.position, target.position) > 6;
  // One of those a step at most; the others wait for the next.
  const wait = long && state.longPathAt === state.elapsed;
  if (!wait && (state.elapsed >= (person.nextPathAt ?? 0) || person.routeSignature !== signature || !person.route || gap(person.routeGoal ?? target.position, target.position) > (long ? 6 : 0.8))) {
    if (long) state.longPathAt = state.elapsed;
    person.route = findGuardPath(state, map, person.position, elevation(person), target.position, target.elevation);
    // Shut in by furniture someone moved: go straight at it and push past.
    if (state.shifted && !person.route.arrives) person.route = findGuardPath(state, map, person.position, elevation(person), target.position, target.elevation, true);
    person.routeGoal = [...target.position]; person.routeSignature = signature; person.nextPathAt = state.elapsed + (long ? 8 : 1);
  }
  // A waypoint counts as passed from a little way off, but stepping off a ramp has to be finished:
  // turning early leads back down it, to where the ledge is too high.
  const steppingOff = at => stairHeight(map, person.position) !== null && stairHeight(map, at) === null;
  while (person.route?.length && gap(person.position, person.route[0].position) < (steppingOff(person.route[0].position) ? 0.03 : 0.16)) person.route.shift();
  const waypoint = target.precise && gap(person.position, target.position) < 0.7 && Math.abs(elevation(person) - target.elevation) < 0.5 ? target : person.route?.[0];
  // Do not take a straight shortcut through an unreachable wall or floor.
  if (!waypoint) return;
  const dx = waypoint.position[0] - person.position[0], dz = waypoint.position[1] - person.position[1], length = Math.hypot(dx, dz);
  const travel = Math.min(length, speed * guardSpeed(person) * delta);
  person.heading = Math.atan2(dz, dx);
  openDoors(waypoint);
  pushThrough(state, map, person, person.heading, delta);
  const before = person.position;
  person.position = movePlayer(person.position, [dx / (length || 1) * travel, dz / (length || 1) * travel], map, state.doors, false, state.wallPieces, { elevation: elevation(person), height: 1.8, windows: state.windowHealth, props: activeProps(state, map) });
  person.stride = (person.stride ?? 0) + gap(before, person.position) * 7;
  person.elevation = footing(state, map, person);
}
