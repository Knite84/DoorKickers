// Fixed-step locomotion. A sole stays in world space while its partner swings.
// Replace the state each tick so the renderer can interpolate the same contacts
// between ticks without advancing the gait or feeding anything back to the AI.
import { stairHeight } from './world.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ease = t => t * t * (3 - 2 * t);
const turn = a => Math.atan2(Math.sin(a), Math.cos(a));
const mix = (a, b, t) => a + (b - a) * t;
const yaw = (a, b, t) => a + turn(b - a) * t;
const channels = ['swing', 'weight', 'drive', 'bob', 'pace', 'bank', 'run'];
const other = side => side === 'left' ? 'right' : 'left';

function sole(x, z, heading, side, width, y, map) {
  const across = side === 'left' ? -width : width;
  x += 0.05 * Math.cos(heading) - across * Math.sin(heading);
  z += 0.05 * Math.sin(heading) + across * Math.cos(heading);
  const floor = stairHeight(map, [x, z]);
  if (floor !== null && Math.abs(floor - y) < 0.24) y = floor;
  return { x, z, y, heading, pitch: 0 };
}

function blendFoot(a, b, t) {
  return {
    x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), y: mix(a.y, b.y, t),
    heading: yaw(a.heading, b.heading, t), pitch: mix(a.pitch, b.pitch, t),
  };
}

export function blendMotion(a, b, t) {
  if (!a || !b) return b;
  const m = { left: blendFoot(a.left, b.left, t), right: blendFoot(a.right, b.right, t) };
  for (const key of ['hips', 'chest', 'heading', 'gaze']) m[key] = yaw(a[key], b[key], t);
  for (const key of channels) m[key] = mix(a[key], b[key], t);
  return m;
}

// At a stop, land the raised foot first. Bring the trailing foot in with a
// short recovery step instead of dragging both feet back to the idle pose.
function settle(m, last, home, dt) {
  const stop = last.stop ?? { left: last.left, right: last.right, time: 0, first: last.side };
  m.stop = { ...stop, time: stop.time + dt };
  for (const side of ['left', 'right']) {
    const t = clamp((m.stop.time - (side === stop.first ? 0 : 0.09)) / 0.105, 0, 1);
    const foot = blendFoot(stop[side], home[side], ease(t));
    const distance = Math.hypot(home[side].x - stop[side].x, home[side].z - stop[side].z);
    foot.y += Math.sin(Math.PI * t) * Math.min(0.032, distance * 0.2);
    m[side] = foot;
  }
  if (m.stop.time >= 0.195) m.stop = null;
}

export function stepMotion(person, map, dt) {
  const [x, z] = person.position, y = person.elevation ?? 0, heading = person.heading ?? 0;
  const last = person.motion;
  const reset = !last || Math.hypot(x - last.x, z - last.z, y - last.y) > 0.5 || dt > 0.25;
  const initial = !last ? Math.min(0.2, Math.max(0, (person.stride ?? 0) - (person.lastStride ?? 0)) / 7) : 0;
  const dx = reset ? initial * Math.cos(heading) : x - last.x;
  const dz = reset ? initial * Math.sin(heading) : z - last.z;
  const distance = Math.hypot(dx, dz), speed = distance / dt;
  const rotation = reset ? 0 : turn(heading - last.heading);
  const moving = distance > 0.0001;
  const turning = !moving && Math.abs(rotation) > 0.001;
  const active = moving || turning;
  const run = clamp((speed - 1.6) / 1.9, 0, 1);
  const limp = person.injuries?.leftLeg || person.injuries?.rightLeg;
  const lateral = moving ? (dz * Math.cos(heading) - dx * Math.sin(heading)) / distance : 0;
  const forward = moving ? (dx * Math.cos(heading) + dz * Math.sin(heading)) / distance : 0;
  const width = 0.11 + Math.abs(lateral) * 0.077;
  const follow = (a, rate, limit) => heading + clamp(turn(a - heading) * Math.exp(-rate * dt), -limit, limit);
  // Follow a turn with the shoulders first, then the hips.
  const hips = reset ? heading : follow(last.hips, moving ? 11 : 6, 0.62);
  const chest = reset || person.aimTarget ? heading : follow(last.chest, 12, 0.34);
  // Small, staggered shifts of attention at rest. Looking down the sights
  // always takes priority. The actual field of view is still the AI's.
  const clock = (person.breath ?? 0) + (person.id ?? 0) * 2.47;
  const idle = !active && !person.aimTarget && !person.fallen && !person.surrendered && !person.incapacitated;
  const glance = idle ? 0.115 * Math.tanh(2.7 * Math.sin(clock * 1.28)) : 0;
  const gaze = heading + (reset || person.aimTarget ? 0 : mix(turn(last.gaze - last.heading), glance, Math.min(1, dt * 6)));
  const m = { x, z, y, heading, hips, chest, gaze, side: last?.side ?? 'left',
    pace: 0, swing: 0, bob: 0, drive: 0, weight: 0, bank: 0, run: 0 };
  if (active) {
    const start = reset || !last.from;
    if (start) m.side = lateral > 0.25 || turning && rotation > 0 ? 'right' : 'left';
    const support = other(m.side);
    const origin = reset ? {
      left: sole(x - dx, z - dz, hips, 'left', width, y, map),
      right: sole(x - dx, z - dz, hips, 'right', width, y, map),
    } : last;
    const length = (limp ? 0.29 : 0.45 + 0.19 * run) * (1 - 0.52 * Math.abs(lateral));
    // Half a step on departure. The next swing starts with the ankle
    // behind the pelvis and ends the same distance ahead of it.
    m.departing = start || last.departing && last.progress > 0;
    const span = length * (m.departing ? 0.5 : 1);
    const advance = moving ? distance / span : Math.abs(rotation) / 0.54;
    const t = Math.min(1, (start ? 0 : last.progress) + Math.max(advance, dt / (turning ? 0.24 : 0.58)));
    const reach = moving ? Math.min(length, speed * 0.58) * (0.5 + (m.departing ? 0.5 : 1) * (1 - t)) / distance : 0;
    const goal = sole(x + dx * reach, z + dz * reach, hips, m.side, width, y, map);
    const from = start ? origin[m.side] : last.from;
    const foot = blendFoot(from, goal, ease(t));
    // A path corner can change the predicted landing in a single tick.
    // Limit the swing speed rather than snapping to the new target.
    const prior = origin[m.side];
    const shift = Math.hypot(foot.x - prior.x, foot.z - prior.z);
    const fraction = Math.min(1, dt * (4.8 + 2.2 * speed) / Math.max(0.001, shift));
    foot.x = mix(prior.x, foot.x, fraction);
    foot.z = mix(prior.z, foot.z, fraction);
    const lift = Math.sin(Math.PI * t) ** 2;
    const hurt = person.injuries?.[m.side + 'Leg'];
    foot.y += lift * (turning ? 0.035 : hurt ? 0.028 : 0.082 + 0.068 * run);
    foot.pitch = lift * (turning || hurt ? 0 : (t - 0.64) * (0.85 + run * 0.6));
    m[m.side] = foot;
    m[support] = origin[support];
    const sign = m.side === 'left' ? 1 : -1;
    m.weight = sign * lift * (limp && !hurt ? 0.046 : 0.027);
    m.bob = turning ? -0.01 * lift : -0.024 + lift * (limp && !hurt ? -0.028 : 0.023 + run * 0.02) - run * 0.019;
    m.pace = moving ? 1 : 0;
    m.run = run;
    m.drive = (0.036 + run * 0.104) * forward;
    m.bank = lateral * (0.035 + run * 0.045);
    m.swing = clamp(((m.left.x - m.right.x) * Math.cos(hips) + (m.left.z - m.right.z) * Math.sin(hips)) / 0.45, -1, 1);
    m.progress = t === 1 ? 0 : t;
    if (t === 1) m.side = support;
    m.from = t === 1 ? m[support] : from;
  } else {
    const home = {
      left: sole(x, z, hips, 'left', width, y, map),
      right: sole(x, z, hips, 'right', width, y, map),
    };
    if (!reset && (last.from || last.stop)) settle(m, last, home, dt);
    else Object.assign(m, home);
  }
  if (idle) m.weight = Math.sin(clock * 1.33) * 0.009;
  if (!reset) {
    const blend = clamp(dt * 17, 0, 1);
    for (const key of channels) m[key] = mix(last[key], m[key], blend);
  }
  person.motion = m;
}

// Keep the extra orientations out of the list of physical joints used by
// collision and ragdolls. Both CPU posing and GPU skinning consume them.
export const orientation = Symbol('joint orientations');

export function placeFeet(world, motion, kneel) {
  Object.defineProperty(world, orientation, { value: motion });
  for (const side of ['left', 'right']) {
    const ankle = world[side + 'Foot'], hip = world[side + 'Hip'], knee = world[side + 'Knee'];
    const foot = motion[side];
    const target = [foot.x, foot.y + 0.12, foot.z];
    for (let i = 0; i < 3; i++) ankle[i] = mix(target[i], ankle[i], kneel);

    // Solve the two leg segments in a forward-facing bend plane. Preserve
    // the authored fold into kneeling as the shin lies down on the ground.
    const dx = ankle[0] - hip[0], dy = ankle[1] - hip[1], dz = ankle[2] - hip[2];
    const distance = Math.max(0.001, Math.hypot(dx, dy, dz));
    const thigh = 0.401, shin = 0.36;
    const along = clamp((distance ** 2 + thigh ** 2 - shin ** 2) / (2 * distance), 0, distance);
    const bend = Math.sqrt(Math.max(0, thigh ** 2 - along ** 2));
    const c = Math.cos(motion.hips), s = Math.sin(motion.hips);
    const dot = (dx * c + dz * s) / (distance * distance);
    const bx = c - dot * dx, by = -dot * dy, bz = s - dot * dz;
    const scale = bend / Math.max(0.001, Math.hypot(bx, by, bz));
    knee[0] = mix(hip[0] + dx * along / distance + bx * scale, knee[0], kneel);
    knee[1] = mix(hip[1] + dy * along / distance + by * scale, knee[1], kneel);
    knee[2] = mix(hip[2] + dz * along / distance + bz * scale, knee[2], kneel);
  }
}
