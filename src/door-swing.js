// Which way a door swings. Pure functions, tested in Node.
//
// `state.doors` says whether a doorway is open, and that is what blocks movement, sight, shots
// and guard routes. This module decides which end of the leaf is the hinge and which way it
// swings: away from whoever opened it, on the hinge whose open leaf clears walls and furniture
// best. How the leaf then moves is src/door-motion.js.
import { piecesInArea } from './spatial.js';
import { rayBox } from './destruction.js';
import { activeProps, propHeight, elevation, doorCenter, doorHeight, doorSize, inside } from './world.js';

export const swing = {
  open: Math.PI / 2 * 0.96, // how far an open door turns, radians (just short of the wall)
  leaf: 0.04,               // thickness of the drawn leaf, metres
};

// The door's long axis: 'x' or 'z', its length, and the plan position of each end.
export function doorFrame(door) {
  const alongX = door.size[0] >= door.size[1], length = alongX ? door.size[0] : door.size[1];
  const end = sign => alongX ? [door.position[0] + sign * length / 2, door.position[1]] : [door.position[0], door.position[1] + sign * length / 2];
  return { alongX, length, end };
}

// The plan box an open leaf takes, hinged at end `hinge` (-1 or 1) and swung to
// side `side` (-1 or 1, along the door's normal). Returns { center, size } in 3D.
export function openLeafBox(door, hinge, side) {
  const { alongX, length, end } = doorFrame(door), [hx, hz] = end(hinge), base = elevation(door), height = doorHeight(door);
  const center = alongX ? [hx - hinge * swing.leaf / 2, base + height / 2, hz + side * length / 2] : [hx + side * length / 2, base + height / 2, hz - hinge * swing.leaf / 2];
  const size = alongX ? [swing.leaf, height, length] : [length, height, swing.leaf];
  return { center, size };
}

// The rotation about the vertical axis that takes the leaf from closed to `side`,
// hinged at `hinge`, for a full open of `angle` radians (Three.js y rotation sense).
export function swingAngle(door, hinge, side, angle = swing.open) {
  const { alongX } = doorFrame(door);
  return (alongX ? side * hinge : -side * hinge) * angle;
}

const overlap = (a, b) => [0, 1, 2].reduce((volume, axis) => volume * Math.max(0, Math.min(a.center[axis] + a.size[axis] / 2, b.center[axis] + b.size[axis] / 2) - Math.max(a.center[axis] - a.size[axis] / 2, b.center[axis] - b.size[axis] / 2)), 1);

// How badly an open leaf would cut into walls and furniture (0 is clear).
export function leafClash(state, map, door, hinge, side) {
  const leaf = openLeafBox(door, hinge, side);
  // Shrink a little so a leaf resting flat against a wall or its own jamb does not count.
  const test = { center: leaf.center, size: leaf.size.map(v => Math.max(0.01, v - 0.08)) };
  let clash = 0;
  const lo = [0, 2].map(a => test.center[a] - test.size[a] / 2), hi = [0, 2].map(a => test.center[a] + test.size[a] / 2);
  for (const piece of piecesInArea(state.wallPieces, lo[0], hi[0], lo[1], hi[1])) {
    if (piece.hp > 0 && !piece.floor && !piece.open) clash += overlap(test, piece);
  }
  for (const prop of activeProps(state, map)) {
    const height = propHeight(prop);
    clash += overlap(test, { center: [prop.position[0], elevation(prop) + height / 2, prop.position[1]], size: [prop.size[0], height, prop.size[1]] });
  }
  return clash;
}

// The end each door hangs from, for the whole mission: the one whose open leaf clears walls and
// furniture best, counting both ways it can swing. Hinges stay put, so the handle can too.
const hingeOf = (state, map, door) => {
  if (door.hinge) return door.hinge;
  const sides = door.swing ? [door.swing] : [-1, 1], clash = hinge => sides.reduce((sum, side) => sum + leafClash(state, map, door, hinge, side), 0);
  return clash(1) < clash(-1) - 1e-9 ? 1 : -1;
};
export const doorHinges = (state, map) => map.doors.map(door => hingeOf(state, map, door));

// Pick the hinge and side for opening `door` from `opener` ([x, z] plan position,
// or null). A map can fix either with door.hinge and door.swing (each -1 or 1).
export function chooseSwing(state, map, door, opener) {
  const { alongX } = doorFrame(door);
  const away = opener ? -Math.sign((alongX ? opener[1] - door.position[1] : opener[0] - door.position[0]) || 1) : 1;
  const side = door.swing ?? away;
  return { hinge: state.hinges?.[map.doors.indexOf(door)] ?? hingeOf(state, map, door), side };
}

// Which side of a garage door is indoors: it lifts up and over, that way.
export function garageSide(map, door) {
  const { alongX } = doorFrame(door), at = side => alongX ? [door.position[0], door.position[1] + side] : [door.position[0] + side, door.position[1]];
  return (map.rooms ?? []).some(room => inside(at(1), room.center, room.size)) ? 1 : -1;
}

// ---- A leaf standing open ----
// It can be shot, chopped and blown up like a shut one. Everything about a hit on it is worked
// out where the leaf hangs shut, and turned to where it stands now.
const rotate = (v, axis, angle) => {
  const i = (axis + 1) % 3, j = (axis + 2) % 3, c = Math.cos(angle), s = Math.sin(angle), out = [...v];
  out[i] = v[i] * c - v[j] * s; out[j] = v[i] * s + v[j] * c; return out;
};
// { point, way } to where it hangs shut and { pointOut, wayOut } back, or null for a door that is
// shut or broken.
export function openLeaf(state, map, index) {
  const leaf = state?.leaves?.[index], door = map.doors[index];
  if (!leaf || !state.doors[index] || !(state.doorHealth[index] > 0)) return null;
  const { alongX, end } = doorFrame(door), [hx, hz] = door.garage ? door.position : end(leaf.hinge);
  const pivot = [hx, door.garage ? elevation(door) + doorHeight(door) : 0, hz], axis = !door.garage ? 1 : alongX ? 0 : 2;
  const angle = door.garage ? (alongX ? -1 : 1) * garageSide(map, door) * leaf.angle : swingAngle(door, leaf.hinge, leaf.side, leaf.angle);
  const moved = by => point => rotate(point.map((v, i) => v - pivot[i]), axis, by).map((v, i) => v + pivot[i]);
  return { point: moved(-angle), way: way => rotate(way, axis, -angle), pointOut: moved(angle), wayOut: way => rotate(way, axis, angle) };
}
// How far along a ray a door is met, shut or open, or null.
export function rayDoor(state, map, index, origin, direction, limit) {
  const door = map.doors[index];
  if (!state.doors[index]) return rayBox(origin, direction, doorCenter(door), doorSize(door), limit);
  const leaf = openLeaf(state, map, index);
  return leaf && rayBox(leaf.point(origin), leaf.way(direction), doorCenter(door), doorSize(door), limit);
}
