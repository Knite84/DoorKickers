// Camera-space choreography only. The game owns all timers, ammo and firing.
// Distances are in metres in the model frame, rotations in radians.
import { BORE, turn } from './weapon-parts.js';

const clamp = x => Math.max(0, Math.min(1, x));
const ramp = (t, a, b) => { const u = clamp((t - a) / (b - a)); return u * u * (3 - 2 * u); };
const hold = (t, a, b, c, d) => ramp(t, a, b) - ramp(t, c, d);
const arc = t => 4 * t * (1 - t);

// The hand first clears the furniture, then closes on the base of the
// magazine. From that point both objects have the same pivot and travel.
function exchange(parts, model, r, pistol, belt, empty) {
  const reach = hold(r, 0.035, 0.19, 0.755, 0.905);
  const clear = arc(reach);
  const out = ramp(r, 0.195, 0.39), incoming = ramp(r, 0.44, 0.713);
  const away = out - incoming;
  const seat = hold(r, 0.68, 0.712, 0.719, 0.758);
  // First move along the well. Arc towards the pouch only after clearing it.
  const free = ramp(away, belt ? 0.04 : 0.19, 1);
  const depth = away * (pistol ? 0.39 : 0.48);
  const dx = -(belt ? 0.175 : 0.094) * free - 0.038 * arc(incoming);
  const dy = -depth + 0.005 * seat;
  const dz = Math.min(depth, 0.118) * Math.tan(model.rake) + free * (pistol ? 0.012 : 0.052);
  const rotation = [0.21 * free, -0.27 * free, -0.19 * free];
  parts.magazine = { offset: [dx, dy, dz], rotation, visible: r < 0.39 || r >= 0.44, loaded: away > 0.015 && (!empty || r >= 0.44) };
  const [x, y, z] = model.carry;
  parts.support = [
    (x + dx) * reach - (pistol ? 0.078 : 0.062) * clear,
    (y + dy) * reach - (pistol ? 0.043 : 0.073) * clear,
    (z + dz) * reach - 0.019 * clear,
  ];
  parts.supportTurn = [rotation[0] + clear * 0.16, rotation[1] + clear * 0.22, rotation[2] - clear * 0.16];
  parts.release = 0.74 * clear + 0.46 * hold(r, 0.362, 0.392, 0.419, 0.456);
  if (belt) {
    // The rear sight and rail ride on the hinged lid. Lift and close it
    // while the pouch is still attached.
    parts.cover = 1.03 * hold(r, 0.086, 0.18, 0.75, 0.865);
    const touch = hold(r, 0.012, 0.087, 0.12, 0.196) + hold(r, 0.75, 0.814, 0.857, 0.944);
    const [cx, cy, cz] = model.hinge;
    const handle = turn([-0.044, 0.012, -0.13], [parts.cover, 0, 0]);
    const target = [cx, cy, cz].map((p, i) => p + handle[i] - model.seat[i] + model.carry[i]);
    parts.support = parts.support.map((v, i) => v + (target[i] - v) * touch);
    parts.support[0] -= 0.084 * arc(touch);
    parts.release = Math.max(parts.release, touch * 0.55);
  }
}

function loadShell(parts, r, missing) {
  const reach = hold(r, 0.02, 0.15, 0.85, 0.91);
  // The shell seats at the existing sound cue, 55% of each insert.
  const progress = clamp((r - 0.15) / 0.7) * missing;
  const f = progress - Math.floor(progress);
  const lift = hold(f, 0, 0.55, 0.58, 1);
  const push = hold(f, 0.32, 0.55, 0.59, 0.88);
  const aside = 1 - lift;
  const x = -0.058 * aside, y = -0.012 - 0.135 * aside, z = 0.265 - 0.036 * push;
  if (r >= 0.15 && r < 0.85 && f < 0.56) {
    parts.shell = [x, y - 0.004, z - 0.3];
    parts.shellPitch = 0.21 * aside;
  }
  parts.support = [x * reach - 0.058 * arc(reach), y * reach - 0.047 * arc(reach), z * reach];
  // Roll the palm under the shell, leaving the elbow below the camera as
  // the gun rolls over. Pivot about the original centre of the pump.
  parts.supportTurn = [0.19 * reach, -0.28 * reach, 0.43 * reach];
  parts.release = reach * (0.16 + 0.48 * hold(f, 0.43, 0.6, 0.77, 0.99)) + 0.43 * arc(reach);
  const pump = hold(r, 0.91, 0.947, 0.953, 0.998) * 0.08;
  parts.pump[2] = pump;
  parts.support[2] += pump;
  return push * reach;
}

export function reloadPose({ position, rotation, parts }, model, kind, r, missing, empty) {
  const pistol = kind === 'pistol', belt = kind === 'lmg';
  const raise = hold(r, 0, 0.195, 0.788, 1);
  const roll = hold(r, 0.028, 0.226, 0.755, 0.967);
  const release = hold(r, 0.18, 0.234, 0.24, 0.34);
  const seat = hold(r, 0.65, 0.707, 0.716, 0.792);
  const settle = hold(r, 0.847, 0.933, 0.94, 1);
  parts.trigger = 0;
  if (kind === 'minigun') {
    // The rotary gun has a feed chute in place of a detachable magazine.
    const reach = hold(r, 0.04, 0.235, 0.76, 0.935);
    const swap = hold(r, 0.25, 0.433, 0.54, 0.755);
    position[0] += 0.056 * raise;
    position[1] += 0.137 * raise + 0.011 * seat;
    rotation[2] -= 0.39 * roll;
    rotation[1] += 0.165 * roll;
    parts.magazine.offset = [-0.16 * swap, -0.35 * swap, 0.05 * swap];
    parts.support = [-0.096 * reach - 0.055 * arc(reach), -0.052 * reach, -0.226 * reach]
      .map((v, i) => v + parts.magazine.offset[i]);
    parts.release = 0.68 * arc(reach) + 0.4 * hold(r, 0.42, 0.46, 0.5, 0.54);
    return;
  }
  if (kind === 'shotgun') {
    const push = loadShell(parts, r, missing);
    position[0] += 0.035 * raise;
    position[1] += 0.11 * raise + 0.006 * push;
    position[2] -= 0.06 * raise;
    rotation[2] -= 0.73 * roll;
    rotation[0] += 0.114 * raise + 0.018 * push;
    rotation[1] += 0.115 * raise;
    return;
  }
  exchange(parts, model, r, pistol, belt, empty);
  if (empty) parts.slide *= 1 - ramp(r, 0.79, 0.87);
  position[0] += (pistol ? 0.035 : 0.064) * raise - 0.018 * release;
  position[1] += (pistol ? 0.123 : belt ? 0.145 : 0.158) * raise + 0.013 * seat - 0.009 * settle;
  position[2] -= (pistol ? 0.018 : 0.085) * raise - 0.024 * release;
  rotation[0] += 0.154 * raise + 0.029 * seat - 0.034 * release - 0.016 * settle;
  rotation[1] += (pistol ? 0.235 : 0.258) * roll - 0.038 * release;
  rotation[2] -= (pistol ? 0.73 : belt ? 0.45 : 0.64) * roll + 0.055 * release - 0.036 * seat;
}

// Cycle only moving parts. A bolt-action uses the firing hand while the
// support hand holds the fore-end. The shroud stays on the bore axis.
export function cyclePose({ position, rotation, parts, aim }, model, cycle, u) {
  if (cycle === 'pump') {
    const back = hold(u, 0.2, 0.409, 0.456, 0.714);
    parts.pump[2] = parts.support[2] = back * 0.08;
    rotation[0] -= 0.061 * hold(u, 0.15, 0.33, 0.51, 0.776);
    rotation[2] += 0.045 * back;
    position[2] += 0.015 * back;
    return;
  }
  const reach = hold(u, 0.044, 0.158, 0.715, 0.89);
  const lift = hold(u, 0.151, 0.278, 0.595, 0.709);
  const back = hold(u, 0.268, 0.426, 0.461, 0.606);
  const cant = hold(u, 0.07, 0.285, 0.58, 0.862) * (1 - aim * 0.6);
  rotation[2] += 0.22 * cant;
  rotation[0] -= 0.052 * cant;
  position[2] += 0.011 * back;
  parts.bolt[2] = 0.08 * back;
  parts.boltRoll = 0.92 * lift;
  const [x, y, z] = model.knob;
  const point = turn([x, y - BORE, z], [0, 0, parts.boltRoll]);
  parts.firing = [
    reach * (point[0] + 0.006) + 0.046 * arc(reach),
    reach * (point[1] + BORE + 0.042),
    reach * (z - 0.093 + parts.bolt[2]) + 0.035 * arc(reach),
  ];
  parts.firingRelease = 0.72 * arc(reach) + 0.075 * reach;
  parts.trigger *= 1 - reach;
  parts.hook = reach;
}
