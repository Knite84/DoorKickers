// One teammate. They wait for your "go", walk the route you drew for them, stop at every point
// marked wait, breach or flashbang until the next "go", and can also just follow you. They fight
// with a sidearm set up like yours. Rule `teammate`: 'quiet' holds fire until you shoot or
// somebody is found; 'armed' shoots on sight. Guards treat them as they treat you
// (src/intruders.js). Their body is drawn and hit like a guard's. All the tuning is here.
import { openDoor } from './door-motion.js';
import { alertGuards, hearFootstep, segmentClear } from './combat.js';
import { stepAside } from './captive.js';
import { damageDoor } from './doors.js';
import { rayBox, removeUnsupportedPieces } from './destruction.js';
import { coverClear } from './guard-tactics.js';
import { findGuardPath, navigationFor } from './navigation.js';
import { guardDisabled, guardEye, guardWeaponPose, rayCapsule } from './npc-body.js';
import { motion } from './player-motion.js';
import { surfaceAt } from './surface-plan.js';
import { shootGun } from './weapons.js';
import { gunFor } from './kit.js';
import { footing, walkTo } from './walking.js';
import { activeProps, doorCenter, doorSize, elevation, playerEye, stairHeight, supportHeight } from './world.js';
import { nearestExtraction } from './extraction.js';

export const teammate = {
  beside: 1.4,        // metres from you at the start
  reaction: 0.5,      // seconds from seeing someone to the first shot
  interval: 0.45,     // the least time between shots
  wobble: 0.08,       // how far off a shot can be, in radians
  linger: 1.2,        // seconds they stay on guard after losing sight of someone
  joinsIn: 6,         // seconds they keep shooting for after you fire, or after being hit
  sight: 30, front: 0.2,  // how far they see, and the cosine of how far to each side
  warnAt: 12,         // metres: a calm guard this close makes a quiet teammate stop
  hears: 5,           // metres: a guard on this floor this close is known to them, seen or not
  hideFrom: 9, hideReach: 8, hideFor: 2.5,  // metres to a calm guard facing them, how far they go to hide, and seconds they stay
  pickLock: 3,        // seconds
  follow: 1.5, catchUp: 4,  // metres behind you: where they stop, and from where they run
  walk: 0.75, scurry: 0.6,  // of your walking speed; scurrying is how they get to a hiding place
  flashbangs: 2, fuse: 1.6,
  breachDelay: 0.8, breachReach: 3, breachStun: 2.5,
  giveUp: 5,          // seconds of getting nowhere
  atExit: 1.5,        // how far outside the extraction ring still counts
};
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const near = (person, position, height, reach) => gap(person.position, position) < reach && Math.abs(elevation(person) - height) < 0.6;
const canDo = ['breach', 'flash'];
// The breach or flashbang of the point they are at, or left for something else, still to be done.
const undone = mate => canDo.includes(mate.points[mate.at]?.note) && !mate.done.includes(mate.at);
const called = state => state.elapsed - (state.mate.calledAt ?? -9) < 0.3;   // out, by you standing in the exit
const begin = (state, mate) => { const kind = mate.points[mate.at].note; mate.task = { kind, until: state.elapsed + (kind === 'breach' ? teammate.breachDelay : 0) }; };
const say = (state, text) => { state.mate.said = { text: `Teammate: ${text}`, time: state.elapsed }; return state.mate.said.text; };

// Beside the way in and a little ahead, so that you see them; elsewhere if there is no room.
export function createTeammate(state, map, rules, movePlayer) {
  if (!['quiet', 'armed'].includes(rules.teammate)) return null;
  const yaw = state.spawnYaw, facing = Math.atan2(-Math.cos(yaw), -Math.sin(yaw)), height = state.playerY;
  let position = [...state.player], best = 0;
  for (const turn of [0.65, -0.65, 1.57, -1.57, 2.4, -2.4, 3.14]) {
    let to = [...state.player];
    for (let i = 0; i < 10; i++) to = movePlayer(to, [Math.cos(facing + turn) * teammate.beside / 10, Math.sin(facing + turn) * teammate.beside / 10], map, state.doors, false, state.wallPieces, { elevation: height, height: 1.8, windows: state.windowHealth });
    const room = gap(to, state.player), level = Math.abs(footing(state, map, { position: to, elevation: height }) - height) < 0.3;
    if (level && room > best + 0.3) { best = room; position = to; }
  }
  const spec = gunFor(state.inventory, 'pistol').weapon;
  return { id: 91, mate: true, quiet: rules.teammate === 'quiet', order: 'hold', post: [...position], points: [], next: 0, at: -1, done: [], position, elevation: height, heading: facing, health: 100, duck: 0, kills: 0, pace: 'walk', flashbangs: teammate.flashbangs, weapon: { rounds: spec.magazine, state: 'ready', until: 0 }, nextShot: 0, travelled: 0, warned: {} };
}
export const giveRoute = (state, points) => { if (state.mate) state.mate.points = points; };

// The next place they will stop by themselves.
const nextStop = mate => { const stop = mate.points.findIndex((point, i) => i >= mate.next && point.note !== 'move'); return stop < 0 ? mate.points.length - 1 : stop; };
// 'go': on along the route, or stop where they are. With no route left, it means follow you.
// 'follow': come with you, or stay. Returns what they answer.
export function orderMate(state, what = 'go') {
  const mate = state.mate;
  if (!mate) return '';
  if (mate.health <= 0) return 'Your teammate is down.';
  mate.route = null; mate.stuckAt = state.elapsed; mate.post = [...mate.position]; mate.hide = null; mate.picking = 0; mate.progress = null; mate.goOn = false;
  if (what === 'follow' ? mate.order === 'follow' : mate.order !== 'hold') { mate.order = 'hold'; mate.task = null; return say(state, 'Holding here.'); }
  if (what === 'follow' || mate.next >= mate.points.length && !undone(mate)) { mate.order = 'follow'; mate.task = null; return say(state, 'With you.'); }
  mate.order = 'route';
  if (undone(mate)) {
    const point = mate.points[mate.at];
    if (near(mate, point.position, point.elevation, 0.6)) { begin(state, mate); return say(state, point.note === 'breach' ? 'Breaching.' : 'Flashbang.'); }
    mate.next = mate.at; mate.goOn = true;   // back to the point first
  }
  return say(state, `Moving to point ${nextStop(mate) + 1}.`);
}
// The line in the corner of the screen.
export function mateLine(state) {
  const mate = state.mate;
  if (!mate) return null;
  if (mate.health <= 0) return { text: 'DOWN', go: '', follow: '' };
  const left = mate.next < mate.points.length || undone(mate), atPoint = mate.at >= 0 && near(mate, mate.points[mate.at].position, mate.points[mate.at].elevation, 0.6);
  const text = mate.aimTarget ? 'FIGHTING' : mate.rescuing ? 'COMING TO HELP' : mate.hide ? 'HIDING FROM A GUARD' : mate.task ? { breach: 'BREACHING', flash: 'FLASHBANG' }[mate.task.kind] : mate.picking ? 'PICKING A LOCK' : mate.order === 'follow' ? 'WITH YOU' : mate.order === 'route' ? `MOVING TO POINT ${nextStop(mate) + 1}` : atPoint ? `WAITING AT POINT ${mate.at + 1}` : 'WAITING';
  return { text, go: mate.order !== 'hold' ? 'Hold' : left ? 'Go' : 'Follow me', follow: mate.order === 'follow' || !left && mate.order === 'hold' ? '' : 'Follow me' };
}

// ---- Fighting ----
const huntedModes = ['pursue', 'detain', 'cover', 'peek', 'retreat'];
export const aroused = guard => guard.target?.kind === 'player' || huntedModes.includes(guard.mode) || !!guard.wounded;
function random(mate) {
  mate.seed = (Math.imul(mate.seed ?? 90001, 1664525) + 1013904223) >>> 0;
  return mate.seed / 4294967296;
}
// Where to aim at a guard they can see: the chest, or the head behind a plate or cover.
function sightOf(state, map, mate, guard, watchful) {
  const away = gap(mate.position, guard.position);
  if (away > teammate.sight) return null;
  const ahead = ((guard.position[0] - mate.position[0]) * Math.cos(mate.heading) + (guard.position[1] - mate.position[1]) * Math.sin(mate.heading)) / (away || 1);
  // A quiet teammate keeps an ear out all round, up close.
  if (away > (mate.quiet ? teammate.hideFrom : 2) && !watchful && ahead < teammate.front) return null;
  const chest = [guard.position[0], elevation(guard) + 1.22 - (guard.duck ?? 0) * 0.62, guard.position[1]], head = guardEye(guard), eye = guardEye(mate);
  return (guard.armor === 'plate' ? [head, chest] : [chest, head]).find(at => coverClear(state, map, eye, at)) ?? null;
}
// Is one of your own on the straight line between two places?
function friendInTheWay(state, origin, at) {
  const distance = Math.hypot(...at.map((v, i) => v - origin[i])) || 1, direction = at.map((v, i) => (v - origin[i]) / distance);
  const eye = playerEye(state), captive = state.captive;
  return rayCapsule(origin, direction, [state.player[0], (state.playerY ?? 0) + 0.3, state.player[1]], eye, 0.35, distance) !== null
    || captive?.health > 0 && rayCapsule(origin, direction, [captive.position[0], captive.elevation + 0.3, captive.position[1]], guardEye(captive), 0.35, distance) !== null;
}
function stepGun(state, mate) {
  const { weapon } = mate;
  if (weapon.state !== 'ready' && state.elapsed >= weapon.until) { weapon.state = 'ready'; weapon.rounds = gunFor(state.inventory, 'pistol').weapon.magazine; }
}
function shoot(state, map, rules, mate, at) {
  const origin = guardEye(mate), away = Math.hypot(...at.map((v, i) => v - origin[i])) || 1, standing = () => state.guards.filter(guard => !guardDisabled(guard)).length;
  const gun = gunFor(state.inventory, 'pistol'), wobble = () => (random(mate) + random(mate) - 1) * teammate.wobble * away, before = standing();
  const shot = shootGun(state, map, rules, gun, origin, at.map((v, i) => (v - origin[i] + wobble()) / away), mate);
  mate.nextShot = state.elapsed + Math.max(gun.weapon.interval, teammate.interval);
  mate.recoil = 1; mate.kills += before - standing();
  if (!rules.unlimitedAmmo && --mate.weapon.rounds <= 0) { mate.weapon.state = 'reloading'; mate.weapon.until = state.elapsed + gun.weapon.reload * 1.5; }
  const muzzle = guardWeaponPose(mate).muzzle;
  state.events.push({ type: 'mate-shot', position: muzzle, shot: { ...shot, pellets: shot.pellets.map(pellet => ({ ...pellet, origin: muzzle })) }, subsonic: gun.config.velocity === 'subsonic' });
}
// A step to whichever side gives a clear line, when one of your own is in the way.
function findLine(state, map, rules, mate, at, delta, movePlayer) {
  const to = Math.atan2(at[2] - mate.position[1], at[0] - mate.position[0]), options = [];
  for (const side of [1.4, -1.4]) for (const far of [0.5, 0.9, 1.4]) {
    const spot = [mate.position[0] + Math.cos(to + side) * far, mate.position[1] + Math.sin(to + side) * far], eye = [spot[0], guardEye(mate)[1], spot[1]];
    if (!friendInTheWay(state, eye, at) && coverClear(state, map, eye, at) && segmentClear(state, map, guardEye(mate), eye)) { options.push({ side, far }); break; }
  }
  const best = options.sort((a, b) => a.far - b.far || (a.side === mate.sideways ? -1 : 1))[0];
  if (!best) return;
  mate.sideways = best.side;
  const pace = rules.playerSpeed * teammate.walk * delta, before = mate.position;
  mate.position = movePlayer(before, [Math.cos(to + best.side) * pace, Math.sin(to + best.side) * pace], map, state.doors, false, state.wallPieces, { elevation: mate.elevation, height: 1.8, windows: state.windowHealth, props: activeProps(state, map) });
  mate.stride = (mate.stride ?? 0) + gap(before, mate.position) * 7;
}
// Could this calm guard notice them? The guard need not have seen anything yet.
function exposedTo(guard, mate, away) {
  const facing = ((mate.position[0] - guard.position[0]) * Math.cos(guard.heading) + (mate.position[1] - guard.position[1]) * Math.sin(guard.heading)) / (away || 1);
  return away < teammate.hideFrom && facing > 0.2 || away < 3.5;
}
// Returns true while they are busy with a guard.
function fight(state, map, rules, mate, delta, movePlayer) {
  if (state.shots !== (mate.heard ?? 0)) { mate.heard = state.shots; mate.looseUntil = state.elapsed + teammate.joinsIn; }
  const loose = !mate.quiet || (mate.looseUntil ?? 0) > state.elapsed, watchful = (mate.looseUntil ?? 0) > state.elapsed || (mate.busyUntil ?? 0) > state.elapsed;
  // Whoever is arresting you comes first. If they are out of sight, never mind the others: get to you.
  const holder = state.guards.find(guard => guard.id === state.detainingGuardId && !guardDisabled(guard));
  let target = null, nearest = Infinity;
  mate.rescuing = false;
  for (const guard of state.guards) {
    if (guardDisabled(guard)) continue;
    const at = sightOf(state, map, mate, guard, watchful || guard === holder), away = gap(mate.position, guard.position);
    if (!at) continue;
    if (loose || aroused(guard)) { if (guard === holder || away < nearest) { nearest = guard === holder ? -1 : away; target = { guard, at }; } continue; }
    // A calm guard: stop short of them, once for each time they come into view.
    if (guard.stunnedUntil > state.elapsed) continue;
    if (away < teammate.warnAt && mate.order === 'route' && !mate.task && !(state.elapsed - mate.warned[guard.id] < 6)) { mate.order = 'hold'; mate.post = [...mate.position]; mate.route = null; say(state, 'Guard ahead. Holding. Tell me when.'); }
    mate.warned[guard.id] = state.elapsed;
    if (mate.quiet && !mate.task && !called(state) && exposedTo(guard, mate, away)) hide(state, map, mate);
  }
  if (holder && target?.guard !== holder && mate.order === 'follow') { mate.aimTarget = null; mate.enemy = null; mate.busyUntil = 0; mate.rescuing = true; return false; }
  if (!target) { mate.aimTarget = null; mate.enemy = null; return (mate.busyUntil ?? 0) > state.elapsed; }
  if (mate.enemy !== target.guard.id) { if (!((mate.busyUntil ?? 0) > state.elapsed)) say(state, 'Contact!'); mate.enemy = target.guard.id; mate.since = state.elapsed; }
  mate.busyUntil = state.elapsed + teammate.linger;
  mate.heading = Math.atan2(target.guard.position[1] - mate.position[1], target.guard.position[0] - mate.position[0]);
  mate.aimTarget = target.at;
  if (friendInTheWay(state, guardEye(mate), target.at)) findLine(state, map, rules, mate, target.at, delta, movePlayer);
  else if (mate.weapon.state === 'ready' && state.elapsed - mate.since > teammate.reaction && state.elapsed >= mate.nextShot) shoot(state, map, rules, mate, target.at);
  return true;
}

// The guards they know of: seen in the last few seconds, or close enough on this floor to be heard.
const known = (state, mate) => state.guards.filter(guard => !guardDisabled(guard) && !(guard.stunnedUntil > state.elapsed) && (state.elapsed - mate.warned[guard.id] < 4 || near(guard, mate.position, mate.elevation, teammate.hears)));
const nearestGuard = (guards, place) => Math.min(Infinity, ...guards.filter(guard => Math.abs(elevation(guard) - place.elevation) < 1.5).map(guard => gap(guard.position, place.position)));
const onTheirWay = (guards, place) => guards.some(guard => (guard.route ?? []).some((step, i) => i % 4 === 0 && i < 160 && Math.abs(step.elevation - place.elevation) < 0.6 && gap(step.position, place.position) < 1.2));
const unseenAt = (state, map, guards, place) => guards.every(guard => [0.87, 0.5].every(height => !coverClear(state, map, guardEye(guard), rise(place, height))));
// Somewhere near that none of these guards can see, away from them and off the way they are walking.
function hidingPlace(state, map, mate, guards) {
  const graph = navigationFor(state, map), options = [], stride = Math.max(1, Math.round(0.6 / graph.cell));
  const wide = Math.ceil(teammate.hideReach / graph.cell);
  const cx = Math.round((mate.position[0] - graph.x0) / graph.cell), cz = Math.round((mate.position[1] - graph.z0) / graph.cell);
  for (let base = 0; base < graph.blocked.length; base += graph.plane) for (let z = Math.max(0, cz - wide); z <= Math.min(graph.depth - 1, cz + wide); z += stride) for (let x = Math.max(0, cx - wide); x <= Math.min(graph.width - 1, cx + wide); x += stride) {
    const id = base + z * graph.width + x;
    if (graph.blocked[id] || graph.onStair[id] || Math.abs(graph.heights[id] - mate.elevation) > 0.3) continue;
    const position = graph.point(id), travel = gap(position, mate.position), place = { position, elevation: graph.heights[id] }, clear = nearestGuard(guards, place);
    if (travel > teammate.hideReach || clear < 2) continue;
    options.push({ ...place, score: travel - Math.min(clear, 7) * 0.8 + (onTheirWay(guards, place) ? 7 : 0) });
  }
  options.sort((a, b) => a.score - b.score);
  const now = nearestGuard(guards, mate);
  let tries = 0;
  for (const option of options) {
    if (!unseenAt(state, map, guards, option)) continue;
    if (++tries > 10) break;
    const path = findGuardPath(state, map, mate.position, mate.elevation, option.position, option.elevation), end = path.at(-1) ?? mate;
    // Reachable, and without going nearer to a guard to get there.
    if (gap(end.position, option.position) < 0.3 && !path.some(step => nearestGuard(guards, step) < Math.min(4, now - 0.3))) return option;
  }
  return null;
}
// They stay there until the guard has been out of sight for a moment.
function hide(state, map, mate) {
  if (mate.hide) mate.hide.until = state.elapsed + teammate.hideFor;
  if (state.elapsed < (mate.hideAt ?? 0)) return;
  mate.hideAt = state.elapsed + 0.7;
  const guards = known(state, mate);
  // A place that still works beats a slightly better one.
  if (mate.hide && nearestGuard(guards, mate.hide) > 2 && !onTheirWay(guards, mate.hide) && unseenAt(state, map, guards, mate.hide)) return;
  const place = hidingPlace(state, map, mate, guards);
  if (place) mate.hide = { position: place.position, elevation: place.elevation, until: state.elapsed + teammate.hideFor };
}

// ---- Breaching and flashbangs ----
const rise = (place, by) => [place.position[0], place.elevation + by, place.position[1]];
function shutDoorsAlong(state, map, mate, steps, reach) {
  const found = []; let from = { position: mate.position, elevation: mate.elevation }, left = reach;
  for (const step of steps) {
    const a = rise(from, 1), b = rise(step, 1), length = Math.hypot(...b.map((v, i) => v - a[i]));
    if (length > 1e-6) map.doors.forEach((door, index) => {
      if (state.doors[index] || found.includes(index) || Math.abs(elevation(door) - from.elevation) > 0.6) return;
      if (rayBox(a, b.map((v, i) => (v - a[i]) / length), doorCenter(door), doorSize(door).map((v, i) => i === 1 ? v : v + 0.5), Math.min(length, left)) !== null) found.push(index);
    });
    left -= length; from = step;
    if (left <= 0) break;
  }
  return found;
}
// Opens what is shut on the next stretch. A lock takes a few seconds, standing still.
function openAhead(state, map, mate, steps, reach, delta) {
  let locked = false;
  for (const index of shutDoorsAlong(state, map, mate, steps, reach)) {
    if (!state.lockedDoors[index]) { if (!openDoor(state, map, index, mate.position)) mate.stuckAt = state.elapsed; continue; }
    locked = true;
    if (!(gap(mate.position, map.doors[index].position) < 1.6)) continue;
    if (!mate.picking) say(state, 'Locked. Picking it.');
    mate.picking = (mate.picking ?? 0) + delta; mate.stuckAt = state.elapsed;
    if (mate.picking >= teammate.pickLock) { state.lockedDoors[index] = false; openDoor(state, map, index, mate.position); locked = false; }
  }
  if (!locked) mate.picking = 0;
  return !locked;
}
function wayOn(mate) {
  const next = mate.points[mate.next], ahead = mate.toward ?? mate.heading;
  return next ?? { position: [mate.position[0] + Math.cos(ahead) * 3, mate.position[1] + Math.sin(ahead) * 3], elevation: mate.elevation };
}
function throwFlash(state, map, mate, steps) {
  const from = guardEye(mate);
  let to = null;
  for (const step of steps) { if (gap(step.position, mate.position) > 6) break; if (segmentClear(state, map, from, rise(step, 0.6))) to = step; }
  to = to && gap(to.position, mate.position) > 1.5 ? to : wayOn(mate);
  const flat = [to.position[0] - from[0], to.position[1] - from[2]], size = Math.hypot(...flat) || 1, away = Math.min(size, 6), time = Math.max(0.35, away / 8);
  state.projectiles.push({ type: 'flashbang', position: from, velocity: [flat[0] / size * away / time, (elevation(to) + 0.2 - from[1] + 4.5 * time * time) / time, flat[1] / size * away / time], expires: state.elapsed + 1.5, settled: false });
  mate.heading = Math.atan2(flat[1], flat[0]); mate.flashbangs--;
}
// What stands between them and the next point: the nearest wall or shut door on the straight line.
function barrier(state, map, mate) {
  const a = rise(mate, 1.1), b = rise(wayOn(mate), 1.1), length = Math.hypot(...b.map((v, i) => v - a[i])) || 1, direction = b.map((v, i) => (v - a[i]) / length);
  let hit = null, closest = Math.min(length, teammate.breachReach);
  const consider = (center, size, found) => { const d = rayBox(a, direction, center, size, closest); if (d !== null && d < closest) { closest = d; hit = { ...found, distance: d, position: a.map((v, i) => v + direction[i] * d) }; } };
  for (const piece of state.wallPieces) if (piece.hp > 0 && !piece.floor && !piece.slope && !piece.tree && !piece.stair) consider(piece.center, piece.size, { wall: piece.wall });
  map.doors.forEach((door, index) => { if (!state.doors[index]) consider(doorCenter(door), doorSize(door), { door: index }); });
  if (hit) return hit;
  const beside = map.doors.findIndex((door, index) => !state.doors[index] && near(mate, door.position, elevation(door), 2));
  return beside < 0 ? null : { door: beside, distance: 0, position: doorCenter(map.doors[beside]) };
}
// A small charge against a door or wall. It is shaped to blow away from them, so only guards
// near the opening feel it.
function breach(state, map, rules, mate) {
  const first = barrier(state, map, mate);
  if (!first) return true;
  if (first.wall !== undefined && !rules.destructibleWalls) { mate.order = 'hold'; mate.post = [...mate.position]; say(state, 'This wall will not open.'); return false; }
  for (let hit = first, layers = 0; hit && layers < 6 && hit.distance < first.distance + 0.6; hit = barrier(state, map, mate), layers++) {
    if (hit.door !== undefined) {
      if (rules.destructibleDoors) damageDoor(state, map, hit.door, Infinity, hit.position); else { state.doors[hit.door] = true; state.lockedDoors[hit.door] = false; }
      break;
    }
    if (!rules.destructibleWalls) break;
    // Every section of this wall within reach, but not a wall that meets it here.
    const struck = state.wallPieces.find(piece => piece.wall === hit.wall && piece.hp > 0), across = struck && struck.size[0] < struck.size[2] ? 0 : 2;
    for (const piece of state.wallPieces) if (Math.abs(piece.center[across] - hit.position[across]) < 0.3 && !piece.floor && !piece.slope && !piece.tree && piece.center[1] > mate.elevation && piece.center[1] < mate.elevation + 2.4 && gap([piece.center[0], piece.center[2]], [hit.position[0], hit.position[2]]) < 1.1) piece.hp = 0;   // as wide as a double door
  }
  (map.windows ?? []).forEach((window, index) => { if (first.wall !== undefined && Math.abs(elevation(window) - mate.elevation) < 0.6 && gap(window.position, [first.position[0], first.position[2]]) < 1.1) state.windowHealth[index] = 0; });
  if (rules.destructibleWalls) removeUnsupportedPieces(state.wallPieces);
  for (const guard of state.guards) if (guard.health > 0 && gap(guard.position, [first.position[0], first.position[2]]) < 3.5 && segmentClear(state, map, first.position, guardEye(guard), -1, { glass: false })) guard.stunnedUntil = Math.max(guard.stunnedUntil ?? 0, state.elapsed + teammate.breachStun);
  state.events.push({ type: 'blast', position: first.position, radius: 1.2 });
  alertGuards(state, rules, first.position, 24, map);
  return true;
}
// Returns true while there is something to do before moving on.
function stepTask(state, map, rules, mate, delta) {
  const { task } = mate;
  if (!task) return false;
  mate.stuckAt = state.elapsed;
  if (task.kind === 'breach') { if (state.elapsed < task.until) return true; mate.done.push(mate.at); mate.task = null;
    if (breach(state, map, rules, mate) && mate.points[mate.next]) {
      const to = wayOn(mate), direct = gap(mate.position, to.position), steps = findGuardPath(state, map, mate.position, mate.elevation, to.position, to.elevation);
      if (direct < 8 && pathLength(mate, steps) > direct * 2 + 4) { mate.order = 'hold'; mate.post = [...mate.position]; say(state, 'Blocked behind there. It will be the long way round.'); }
    }
    return mate.order !== 'route';
  }
  if (task.thrown) { if (state.elapsed < task.until) return true; mate.task = null; return false; }
  if (mate.flashbangs <= 0) { say(state, 'No flashbangs left. Going in.'); mate.done.push(mate.at); mate.task = null; return false; }
  const to = wayOn(mate), steps = findGuardPath(state, map, mate.position, mate.elevation, to.position, to.elevation);
  if (!openAhead(state, map, mate, steps, 2.5, delta)) return mate.picking ? true : 'approach';   // up to the lock first
  throwFlash(state, map, mate, steps); mate.done.push(mate.at); task.thrown = true; task.until = state.elapsed + teammate.fuse;
  return true;
}

// ---- Moving ----
const pathLength = (from, steps) => steps.reduce((sum, step, i) => sum + gap(step.position, (steps[i - 1] ?? from).position), 0);
// Getting somewhere means the way left gets shorter. Pacing up and down does not count.
function noteProgress(state, mate, goal) {
  const key = [...goal.position, goal.elevation, mate.routeSignature].join(), left = pathLength(mate, mate.route ?? []) + (mate.route?.length ? 0 : gap(mate.position, goal.position));
  if (mate.progress?.key !== key) { mate.progress = { key, left }; mate.stuckAt = state.elapsed; }
  else if (left < mate.progress.left - 0.1) { mate.progress.left = left; mate.stuckAt = state.elapsed; }
}
function footsteps(state, map, rules, mate, moved) {
  mate.travelled += moved;
  if (mate.travelled < (motion.stride[mate.pace] ?? motion.stride.walk)) return;
  mate.travelled = 0;
  const finish = surfaceAt(map, mate.position[0], mate.position[1], Math.round(mate.elevation / 3.2));
  const surface = stairHeight(map, mate.position) !== null ? 'stairs' : finish?.outdoor ? 'outdoor' : finish?.kind ?? 'floor';
  hearFootstep(state, map, rules, [mate.position[0], mate.elevation, mate.position[1]], mate.pace, surface);
}
function arrive(state, mate) {
  const point = mate.points[mate.next];
  mate.at = mate.next++; mate.route = null; mate.stuckAt = state.elapsed; mate.toward = mate.heading;
  if (mate.goOn) { mate.goOn = false; mate.heading = mate.points[mate.next] ? Math.atan2(mate.points[mate.next].position[1] - mate.position[1], mate.points[mate.next].position[0] - mate.position[0]) : mate.heading; begin(state, mate); return; }
  const next = mate.points[mate.next];
  if (point.note === 'move' && next) return;
  mate.order = 'hold'; mate.post = [...point.position];
  if (next) mate.heading = Math.atan2(next.position[1] - mate.position[1], next.position[0] - mate.position[0]);
  say(state, !next ? `At point ${mate.at + 1}, the last one.` : { wait: `Waiting at point ${mate.at + 1}.`, breach: `Ready to breach at point ${mate.at + 1}.`, flash: `Flashbang ready at point ${mate.at + 1}.` }[point.note]);
}
export function stepMate(state, map, rules, delta, { movePlayer }) {
  const mate = state.mate;
  if (!mate || mate.health <= 0) return;
  mate.recoil = Math.max(0, (mate.recoil ?? 0) - delta * 7); mate.stuckAt ??= state.elapsed;
  stepGun(state, mate);
  mate.elevation = footing(state, map, mate);
  const before = [...mate.position], busy = fight(state, map, rules, mate, delta, movePlayer), alarm = state.guards.some(guard => !guardDisabled(guard) && aroused(guard));
  if (busy) { mate.stuckAt = state.elapsed; mate.progress = null; }
  if (!called(state)) mate.called = mate.left = false;
  const working = !busy && stepTask(state, map, rules, mate, delta), sneaking = state.gait === 'creep' || state.gait === 'crouch';
  if (mate.order === 'route' && !working && !busy && !mate.points[mate.next]) { mate.order = 'hold'; mate.post = [...mate.position]; }
  // The floor you last stood on: not the height of a jump, nor of a table you climbed.
  const floor = supportHeight(state, map, state.player, state.playerY ?? 0);
  if ((state.playerY ?? 0) - floor < 1.5) mate.yourFloor = floor;
  const yourFloor = mate.yourFloor ?? state.playerY ?? 0, destination = called(state) && mate.order === 'follow' ? nearestExtraction(state, map) : null, out = destination ? { position: destination.position, elevation: elevation(destination) } : null;
  const behind = gap(mate.position, state.player), apart = Math.abs(mate.elevation - yourFloor) > 0.6;
  // Following has a little slack, so they do not shuffle after your every step.
  if (mate.order === 'follow') mate.trailing = apart || behind > teammate.follow + (mate.trailing ? 0 : 0.7);
  if (mate.hide && (busy || state.elapsed > mate.hide.until)) { mate.hide = null; mate.route = null; }
  if (mate.rescuing) { mate.hide = null; mate.trailing = true; }
  if (out) { mate.hide = null; mate.trailing = true; }
  const hiding = !!mate.hide && !working, back = mate.order === 'hold' && gap(mate.position, mate.post) > (mate.returning ? 0.1 : 0.45) && gap(state.player, mate.post) > 1.2;
  mate.returning = back;
  const goal = busy || working === true ? null : working === 'approach' ? wayOn(mate) : hiding ? near(mate, mate.hide.position, mate.hide.elevation, 0.15) ? null : mate.hide : back ? { position: mate.post, elevation: mate.elevation } : mate.order === 'route' ? mate.points[mate.next] : mate.order === 'follow' && mate.trailing ? out ?? { position: state.player, elevation: yourFloor } : null;
  mate.pace = !goal || hiding ? 'crouch' : mate.rescuing ? 'run' : mate.order === 'follow' ? sneaking && behind < teammate.catchUp ? 'creep' : behind > teammate.catchUp && !(mate.quiet && !alarm && sneaking) ? 'run' : 'walk' : mate.quiet && !alarm ? 'creep' : 'walk';
  const low = busy ? 0 : hiding && !goal ? 1 : goal ? ['creep', 'crouch'].includes(mate.pace) ? 0.35 : 0 : mate.quiet || sneaking ? 0.9 : 0;
  mate.duck += Math.max(-delta * 3, Math.min(delta * 3, low - mate.duck));
  if (!goal && low < 0.5) mate.pace = 'walk';
  if (goal) {
    const speed = rules.playerSpeed * { creep: rules.creepMultiplier, crouch: teammate.scurry, walk: teammate.walk, run: rules.runMultiplier * 0.9 }[mate.pace];
    const strides = Math.max(1, Math.ceil(speed * delta / 0.1));   // a slow frame climbs in short steps
    for (let i = 0; i < strides && !(mate.order !== 'follow' && near(mate, goal.position, goal.elevation, 0.05)); i++) {
      walkTo(mate, { position: goal.position, elevation: goal.elevation, precise: hiding || mate.order !== 'follow' }, speed, state, map, delta / strides, movePlayer, () => openAhead(state, map, mate, mate.route ?? [], 1.3, delta / strides));
    }
    if (mate.order === 'route' && !hiding && !working && near(mate, goal.position, goal.elevation, 0.3)) arrive(state, mate);
    // You move about, so following you only has to be movement; anywhere else they must get nearer.
    if (mate.order === 'follow' && !out && !hiding) { mate.progress = null; if (gap(before, mate.position) > 0.2 * speed * delta) mate.stuckAt = state.elapsed; }
    else if (!mate.picking) noteProgress(state, mate, goal);
    if (state.elapsed - mate.stuckAt > teammate.giveUp) {
      mate.stuckAt = state.elapsed;
      if (mate.called) mate.left = true;
      if (hiding) mate.hide = null;
      else if (mate.order === 'hold') mate.post = [...mate.position];
      else if (mate.order === 'route') { mate.order = 'hold'; mate.post = [...mate.position]; say(state, `I can't get to point ${mate.next + 1}.`); } else if (!mate.cutOff) { mate.cutOff = true; say(state, "I can't get to you."); }
    } else if (gap(before, mate.position) > 0.01) mate.cutOff = false;
  } else {
    if (!busy && !working) { mate.stuckAt = state.elapsed; if (mate.order === 'follow' && state.facing) mate.heading = Math.atan2(state.facing[1], state.facing[0]); }
    stepAside(state, map, mate, movePlayer);
  }
  footsteps(state, map, rules, mate, gap(before, mate.position));
}

// ---- Leaving together ----
const outside = (state, exit) => near(state.mate, exit.position, elevation(exit), exit.radius + teammate.atExit);
// Called while you stand in the exit with everything done. True once nothing keeps you there.
export function mateReady(state, map, exit = map.extraction) {
  const { mate } = state;
  if (!mate || mate.health <= 0 || mate.left || outside(state, exit)) return true;
  mate.calledAt = state.elapsed;
  if (!mate.called || mate.order !== 'follow') { mate.order = 'follow'; mate.route = null; mate.task = null; mate.progress = null; mate.stuckAt = state.elapsed; if (!mate.called) say(state, 'On my way out.'); mate.called = true; }
  return false;
}
export const mateFate = state => !state.mate ? null : state.mate.health <= 0 ? 'lost' : state.mate.left ? 'left' : 'out';
