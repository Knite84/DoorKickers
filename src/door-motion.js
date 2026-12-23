// How a door leaf really moves (docs/IMPROVEMENT_PLAN.md, effort 11). Pure simulation, tested in Node.
//
// `state.doors[i]` still says whether a doorway is open, and that is what blocks walking, sight
// and shots. This adds the leaf itself: which end it hangs from, how far it has turned, and what
// is in its way. A fallen body or shoved furniture behind a door holds it shut until someone
// pushes for a while. A kick throws it open and hits whoever stands behind it; opened by hand it
// moves them aside. The leaf never stops half way for someone standing, because the doorway already
// counts as open or shut and what you see must agree. People who brush an open leaf push it along.
import { alertGuards, damageGuard, segmentClear } from './combat.js';
import { chooseSwing, doorFrame, swing } from './door-swing.js';
import { disturb, guardDisabled } from './npc-body.js';
import { slide } from './shove.js';
import { activeProps, doorCenter, doorHeight, elevation, propDown, propHeight, propsOf } from './world.js';

export const doorMotion = {
  pull: 9,            // how briskly a hand moves the leaf: share of the way left, per second
  least: 0.5,         // and never slower than this, rad/s
  kick: 14,           // rad/s
  hits: 4.5,          // rad/s: a leaf faster than this hurts whoever it meets
  harm: 12, stun: 1.6,
  passable: 0.75,     // radians it must turn before anyone fits through
  hold: { body: 1.2, furniture: 3 },   // seconds of pushing that shift what is behind it
  press: 0.6, kickPush: 1.5,           // what one press of the key and one kick count for, in seconds
  kicksToBreak: 3,    // kicks a lock stands
  nudge: 0.4,         // seconds a leaf moves someone aside before it just goes past them
  reach: 1.5, noise: 10, wait: 0.55,
};

const near = (a, b, distance) => Math.hypot(a[0] - b[0], a[1] - b[1]) < distance;
export function leafOf(state, map, index, opener) {
  state.leaves ??= [];
  return state.leaves[index] ??= { ...chooseSwing(state, map, map.doors[index], opener), angle: state.doors[index] ? swing.open : 0, speed: 0, moving: false, open: !!state.doors[index] };
}
// The leaf at `angle`: its hinge, the way it points, and the way it turns as it opens.
function lineOf(door, leaf, angle = leaf.angle) {
  const { alongX, length, end } = doorFrame(door), c = Math.cos(angle), s = Math.sin(angle), along = -leaf.hinge;
  const out = (a, n) => alongX ? [a, n] : [n, a];
  return { at: end(leaf.hinge), length, to: out(along * c, leaf.side * s), turn: out(-along * s, leaf.side * c) };
}
// How far along the leaf a point is, and how far in front of it (positive: opening moves toward it).
function place(line, point) {
  const x = point[0] - line.at[0], z = point[1] - line.at[1];
  return { along: x * line.to[0] + z * line.to[1], ahead: x * line.turn[0] + z * line.turn[1] };
}
const inWay = (line, thing, opening) => {
  const { along, ahead } = place(line, thing.at), side = opening ? ahead : -ahead;
  return along > 0.08 && along < line.length + thing.radius * 0.5 && side < thing.radius && side > -thing.radius * 0.4;
};

const level = (door, y) => y > elevation(door) - 0.1 && y < elevation(door) + doorHeight(door);
const everyone = state => [...state.guards, state.captive, state.mate].filter(Boolean);
// Fallen bodies and shoved furniture near a door.
function heavy(state, map, door) {
  const { length } = doorFrame(door), reach = length + 0.4, things = [];
  if (door.garage) return things;   // it goes up and over, clear of everything
  for (const person of everyone(state)) for (const point of Object.values(person.ragdoll?.points ?? {})) {
    const [x, y, z] = point.position;
    if (level(door, y) && near([x, z], door.position, reach)) things.push({ kind: 'body', at: [x, z], radius: 0.1, point, person });
  }
  if (state.shifted) propsOf(state, map).forEach((prop, index) => {
    if (!state.shifted[index] || propDown(state, index) || !level(door, elevation(prop) + 0.1) || Math.abs(prop.position[0] - door.position[0]) > reach + prop.size[0] / 2 || Math.abs(prop.position[1] - door.position[1]) > reach + prop.size[1] / 2) return;
    // Points round the edge of the piece, close enough together that a leaf cannot slip between.
    const [w, d] = prop.size, across = Math.ceil(w / 0.2), deep = Math.ceil(d / 0.2);
    for (let i = 0; i <= across; i++) for (let j = 0; j <= deep; j++) if (!i || !j || i === across || j === deep) things.push({ kind: 'furniture', at: [prop.position[0] + (i / across - 0.5) * w, prop.position[1] + (j / deep - 0.5) * d], radius: 0.06, index, tall: propHeight(prop) });
  });
  return things;
}
function firstInWay(door, leaf, things, from, to) {
  const opening = to > from;
  for (let angle = from; opening ? angle <= to : angle >= to; angle += opening ? 0.05 : -0.05) {
    const line = lineOf(door, leaf, angle), thing = things.find(item => inWay(line, item, opening));
    if (thing) return { angle, thing };
  }
  return null;
}

// Open a door for someone. True when it opens. False when something heavy is behind it; calling
// again, as a guard walking into it does, or as pressing the key again does, keeps up the push.
export function openDoor(state, map, index, by, push = 0) {
  if (state.doors[index]) return true;
  const door = map.doors[index], prior = state.leaves?.[index];
  // A shut leaf picks its side again: it opens away from whoever is there.
  const leaf = prior?.angle > 0.05 ? prior : (state.leaves ??= [])[index] = { ...chooseSwing(state, map, door, by), angle: 0, speed: 0, moving: false, open: false, pushed: prior?.pushed, pushedAt: prior?.pushedAt };
  const block = firstInWay(door, leaf, heavy(state, map, door), leaf.angle, doorMotion.passable);
  if (block) {
    const since = state.elapsed - (leaf.pushedAt ?? -Infinity);
    leaf.pushed = (since > 2 ? 0 : leaf.pushed ?? 0) + (push || Math.min(since, 0.1));
    leaf.pushedAt = state.elapsed;
    if (leaf.pushed < doorMotion.hold[block.thing.kind]) return false;
    leaf.forced = true;
  }
  leaf.pushed = 0; state.doors[index] = true;
  return true;
}
// Why a door cannot be shut right now, or ''.
export function doorwayBusy(state, map, index) {
  const door = map.doors[index], leaf = leafOf(state, map, index), box = [door.size[0] / 2, door.size[1] / 2];
  const within = (at, pad) => Math.abs(at[0] - door.position[0]) < box[0] + pad && Math.abs(at[1] - door.position[1]) < box[1] + pad;
  if (everyone(state).some(person => !person.ragdoll && person.health > 0 && Math.abs(elevation(person) - elevation(door)) < 0.6 && within(person.position, 0.3))) return 'Someone is in the doorway.';
  const things = heavy(state, map, door);
  const thing = things.find(item => within(item.at, 0.05)) ?? firstInWay(door, leaf, things, leaf.angle, 0)?.thing;
  return !thing ? '' : thing.kind === 'body' ? 'A body is in the way of the door.' : 'Furniture is in the way of the door.';
}

// Whether someone can touch a shut door from where they stand, with no wall between.
function touchable(state, map, door, person, height) {
  const at = [0, 1].map(axis => { const half = door.size[axis] / 2 - (door.size[axis] > 0.5 ? 0.12 : 0); return Math.max(door.position[axis] - half, Math.min(door.position[axis] + half, person[axis])); });
  return segmentClear(state, map, [person[0], height + 0.9, person[1]], [at[0], height + 0.9, at[1]]);
}
// The shut door straight ahead of someone, close enough to kick, or -1.
export function doorAhead(state, map, person, height, facing) {
  const size = Math.hypot(...facing) || 1;
  let best = -1, nearest = doorMotion.reach;
  map.doors.forEach((door, index) => {
    if (state.doors[index] || Math.abs(elevation(door) - height) > 0.6) return;
    const dx = Math.max(0, Math.abs(door.position[0] - person[0]) - door.size[0] / 2) * Math.sign(door.position[0] - person[0]), dz = Math.max(0, Math.abs(door.position[1] - person[1]) - door.size[1] / 2) * Math.sign(door.position[1] - person[1]), away = Math.hypot(dx, dz);
    if (away < nearest && (away < 0.05 || (dx * facing[0] + dz * facing[1]) / away / size > 0.7) && touchable(state, map, door, person, height)) { best = index; nearest = away; }
  });
  return best;
}
// Kick a shut door. Loud. A lock holds for a few kicks. Returns what happened, to tell the player.
export function kickDoor(state, map, rules, index, by) {
  const door = map.doors[index], [x, y, z] = doorCenter(door), position = [x, y - 0.4, z];
  state.nextUse = state.elapsed + doorMotion.wait;
  state.events.push({ type: 'door-kick', position, index }); alertGuards(state, rules, position, doorMotion.noise, map);
  if (state.lockedDoors?.[index]) {
    state.kicks ??= {}; state.kicks[index] = (state.kicks[index] ?? 0) + 1;
    if (state.kicks[index] < doorMotion.kicksToBreak) return 'The lock holds. Kick it again.';
    state.lockedDoors[index] = false;
  }
  if (!openDoor(state, map, index, by, doorMotion.kickPush)) return 'Something heavy is behind the door. Kick it again.';
  const leaf = leafOf(state, map, index, by);
  leaf.open = true; leaf.moving = true; leaf.kicked = true; leaf.speed = doorMotion.kick;
  return 'Door kicked open.';
}

// Move what the leaf runs into. True when it stops the leaf, 'slow' when it holds it up for a moment.
function meet(state, map, line, leaf, thing, movePlayer) {
  if (thing.kind === 'body') {
    // Slide the body along in front of the leaf, and leave it moving.
    const push = thing.radius - place(line, thing.at).ahead;
    for (const axis of [0, 2]) { const step = line.turn[axis / 2] * push; thing.point.position[axis] += step; thing.point.previous[axis] += step * 0.6; }
    disturb(thing.person.ragdoll); leaf.speed *= 0.93;
    return false;
  }
  if (thing.kind === 'furniture') {
    // Square on, whichever way the leaf is mostly going.
    const alongX = Math.abs(line.turn[0]) >= Math.abs(line.turn[1]), step = Math.sign(line.turn[alongX ? 0 : 1]) * 0.04;
    return !(leaf.forced && (slide(state, map, thing.index, alongX ? step : 0, alongX ? 0 : step) || leaf.angle < doorMotion.passable));
  }
  const { person, who } = thing;
  if (leaf.kicked && person && leaf.speed >= doorMotion.hits) {
    damageGuard(state, person, doorMotion.harm, { zone: 'chest', direction: [line.turn[0], 0, line.turn[1]], position: [person.position[0], elevation(person) + 1.2, person.position[1]], push: 9 });
    person.stunnedUntil = Math.max(person.stunnedUntil ?? 0, state.elapsed + doorMotion.stun);
    state.events.push({ type: 'strike', position: [person.position[0], elevation(person) + 1.2, person.position[1]] });
  }
  leaf.kicked = false;
  if (leaf.nudged > doorMotion.nudge) return false;
  // Aside with it, as far as there is room. Then it goes on past them.
  const push = thing.radius - place(line, thing.at).ahead + 0.005, y = who ? elevation(who) : state.playerY ?? 0;
  const moved = movePlayer(thing.at, line.turn.map(v => v * push), map, state.doors, false, state.wallPieces, { elevation: y, height: 1.8, windows: state.windowHealth, props: activeProps(state, map) });
  if (who) who.position = moved; else state.player = moved;
  thing.at = moved;
  return 'slow';
}
export function stepDoors(state, map, delta, movePlayer) {
  map.doors.forEach((door, index) => {
    const known = state.leaves?.[index], open = !!state.doors[index];
    if (!known && !open || state.doorHealth?.[index] <= 0) return;
    const inReach = everyone(state).filter(person => !person.ragdoll && person.health > 0 && Math.abs(elevation(person) - elevation(door)) < 0.6 && near(person.position, door.position, 2));
    const walker = Math.abs((state.playerY ?? 0) - elevation(door)) < 0.6 && near(state.player, door.position, 2) ? state.player : null;
    if (!known) {
      // Opened by something that did not go through openDoor: away from whoever is nearest.
      const spots = [walker, ...inReach.map(person => person.position)].filter(Boolean).sort((a, b) => Math.hypot(a[0] - door.position[0], a[1] - door.position[1]) - Math.hypot(b[0] - door.position[0], b[1] - door.position[1]));
      leafOf(state, map, index, spots[0]); state.leaves[index].angle = state.elapsed <= delta * 1.5 ? swing.open : 0; state.leaves[index].open = false;
    }
    const leaf = state.leaves[index];
    if (leaf.open !== open) { leaf.open = open; leaf.moving = true; leaf.speed = 0; leaf.nudged = 0; }
    if (!leaf.moving && !inReach.length && !walker) return;
    const target = open ? swing.open : 0;
    if (leaf.moving) {
      const left = target - leaf.angle, pull = Math.sign(left) * Math.max(doorMotion.least, Math.abs(left) * doorMotion.pull);
      // A kicked leaf outruns the hand and slows by itself.
      leaf.speed = leaf.speed * Math.sign(left) > Math.abs(pull) ? leaf.speed * Math.exp(-1.5 * delta) : pull;
      const pushes = open && !door.garage, things = [...heavy(state, map, door), ...(pushes ? inReach : []).map(person => ({ kind: 'person', at: person.position, radius: 0.24, who: person, person: state.guards.includes(person) && !guardDisabled(person) ? person : null })), ...(pushes && walker ? [{ kind: 'person', at: walker, radius: 0.24 }] : [])];
      let turn = leaf.speed * delta, stopped = false, slow = false;
      while (Math.abs(turn) > 1e-9 && !stopped && !slow) {
        const step = Math.sign(turn) * Math.min(Math.abs(turn), 0.05), line = lineOf(door, leaf, leaf.angle + step);
        for (const thing of things) if (inWay(line, thing, step > 0)) { const met = meet(state, map, line, leaf, thing, movePlayer); if (met === 'slow') { if (!slow) leaf.nudged = (leaf.nudged ?? 0) + delta; slow = true; } else if (met) stopped = true; }
        if (!stopped) { leaf.angle += step; turn -= step; }
      }
      if (open ? leaf.angle >= target : leaf.angle <= target) { leaf.angle = target; leaf.moving = false; leaf.forced = false; leaf.kicked = false; if (open && leaf.speed > 6) { leaf.moving = true; leaf.speed = 0; leaf.angle = target - 0.12; } }
      return;
    }
    // Open and at rest: whoever brushes it takes it along.
    if (open && !door.garage) for (const at of [walker, ...inReach.map(person => person.position)]) {
      if (!at) continue;
      const line = lineOf(door, leaf), { along, ahead } = place(line, at);
      if (along < 0.15 || along > line.length + 0.1 || Math.abs(ahead) >= 0.24) continue;
      const turn = (0.24 - Math.abs(ahead)) / Math.max(0.3, along);
      leaf.angle = Math.max(0.9, Math.min(swing.open, leaf.angle + (ahead > 0 ? -turn : turn)));
    }
  });
}
