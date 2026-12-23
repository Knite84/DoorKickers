// How a tool or throwable is held and moved in first person: pure functions, drawn only. What
// using one does is in src/equipment.js, which happens the moment you click; the movement here
// follows from it, so a swing is already on its way when it lands.
import { toolModels } from './tool-models.js';
import { drawDrop, sway } from './weapon-handling.js';

// Seconds each movement takes. They fit inside the time before the thing can be used again.
export const toolMoves = { throw: 0.62, swing: 0.5, stab: 0.38, place: 0.5, pick: 0.9, heal: 0.8 };
const kinds = { grenade: 'throw', flashbang: 'throw', molotov: 'throw', axe: 'swing', crowbar: 'swing', knife: 'stab', detcord: 'place', claymore: 'place', pickgun: 'pick', medkit: 'heal' };
export const moveFor = id => kinds[id];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
// How much of a movement's turn the forearm takes; the wrist bends for the rest.
const forearm = 0.05;
// Poses to pass through: [when, [x, y, z], [pitch, yaw, roll]] added to the resting pose.
const paths = {
  // The hand is already forward and open; it follows through, drops, and comes up with the next.
  throw: [[0, [-0.03, 0.1, -0.16], [-0.5, 0, 0.1]], [0.22, [-0.1, -0.04, -0.2], [-1.1, 0.1, 0.25]], [0.5, [-0.05, -0.34, 0], [-0.8, 0, 0.1]], [1, [0, 0, 0], [0, 0, 0]]],
  swing: [[0, [0.02, 0.1, 0.06], [0.45, 0, -0.1]], [0.2, [-0.12, 0.03, -0.2], [-0.95, 0.15, 0.3]], [0.34, [-0.13, 0, -0.19], [-1.05, 0.15, 0.3]], [1, [0, 0, 0], [0, 0, 0]]],
  stab: [[0, [0, 0.03, 0], [-0.4, 0, 0]], [0.24, [-0.09, 0.03, -0.24], [-0.62, 0.1, 0.1]], [0.42, [-0.09, 0.025, -0.22], [-0.62, 0.1, 0.1]], [1, [0, 0, 0], [0, 0, 0]]],
  place: [[0, [-0.02, 0.05, -0.2], [-0.2, 0, 0]], [0.2, [-0.03, 0.03, -0.22], [-0.25, 0, 0]], [0.55, [0, -0.36, 0], [-0.4, 0, 0]], [1, [0, 0, 0], [0, 0, 0]]],
  pick: [[0, [0, 0, 0], [0, 0, 0]], [0.15, [-0.08, 0.05, -0.12], [-0.02, -0.2, 0.05]], [0.8, [-0.08, 0.05, -0.12], [-0.02, -0.2, 0.05]], [1, [0, 0, 0], [0, 0, 0]]],
  heal: [[0, [0, 0, 0], [0, 0, 0]], [0.3, [0, 0.05, 0.08], [0.35, 0, 0]], [0.62, [0, -0.36, 0.04], [-0.2, 0, 0]], [1, [0, 0, 0], [0, 0, 0]]],
};
// The added [position, rotation] at `t` from 0 to 1.
export function movement(kind, t) {
  const path = paths[kind];
  let i = 1; while (i < path.length - 1 && t > path[i][0]) i++;
  const [t0, p0, r0] = path[i - 1], [t1, p1, r1] = path[i], u = ease((t - t0) / (t1 - t0));
  return [p0.map((v, k) => v + (p1[k] - v) * u), r0.map((v, k) => v + (r1[k] - v) * u)];
}

// How far through its last movement the tool shown is: 0 to 1, or null when at rest.
export function moveProgress(state, id) {
  const used = state.toolUse;
  if (!used || used.id !== id) return null;
  const t = ((state.elapsed ?? 0) - used.at) / toolMoves[kinds[id]];
  return t >= 0 && t < 1 ? t : null;
}

// The pose of tool `id` in front of the eye: { position, rotation, arm, item }: `arm` is the
// forearm's own rotation, `item` false while the hand is empty. Null when there is nothing to show: no such tool, or none left.
export function toolPose(h, state, rules, id, { time = h.time, bob = 0, cover = false } = {}) {
  const model = toolModels[id]; if (!model) return null;
  const t = moveProgress(state, id), kind = kinds[id];
  // Thrown or put down: the hand is empty until it comes back up with the next one, if any.
  const lowering = t !== null && t < 0.55, gone = lowering && (kind === 'throw' || kind === 'place');
  if (!(state.inventory.items[id] > 0) && !(lowering && (gone || kind === 'heal'))) return null;
  const position = [...model.rest.position], rotation = [...model.rest.turn];
  position[0] += Math.sin(time * sway.breathRate * 0.5) * sway.breath + h.lagX;
  position[1] += Math.sin(time * sway.breathRate) * sway.breath * 0.6 + h.lagY + bob;
  rotation[1] += h.lagX * 1.5; rotation[0] -= h.lagY * 1.5;
  const arm = [...rotation];
  if (t !== null) { const [p, r] = movement(kind, t); r.forEach((v, i) => { arm[i] += v * forearm; }); for (let i = 0; i < 3; i++) { position[i] += p[i]; rotation[i] += r[i]; } if (kind === 'pick') position[2] += Math.sin(t * 90) * 0.0015; }
  const drop = drawDrop(state, rules);
  position[1] -= 0.34 * drop; rotation[0] -= 0.5 * drop; arm[0] -= 0.2 * drop;
  if (cover) { position[1] -= 0.07; rotation[0] -= 0.35; arm[0] -= 0.1; }
  // The projectile has already left at t=0. Finish uncurling during follow-through
  // and close below the frame before the next item becomes visible.
  const release = gone ? (kind === 'throw' ? 1 : 0.66) * (0.45 + 0.55 * ease(t / 0.12)) * (1 - ease((t - 0.4) / 0.15)) : 0;
  return { position, rotation, arm, item: !gone, release };
}
