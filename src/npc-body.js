import { placeFeet, stepMotion } from './npc-motion.js';
import { leanNow, leanOffset } from './guard-lean.js';
import { piecesInArea, damageCount } from './spatial.js';
import { doorCenter, doorSize, windowCenter, windowSize, propHeight, activeProps } from './world.js';

// Metres, Y up, local +X forward, -Z left. These joints drive visuals AND shot capsules.
// Narrowed shoulders (±0.21) and hips (±0.105) to realistic adult proportions.
export const restJoints = {
  pelvis: [0, 0.88, 0], chest: [0, 1.18, 0], neck: [0, 1.43, 0], head: [0, 1.65, 0],
  leftShoulder: [0, 1.35, -0.21], leftElbow: [0.02, 1.05, -0.26], leftHand: [0.16, 0.87, -0.24],
  rightShoulder: [0, 1.35, 0.21], rightElbow: [0.02, 1.05, 0.26], rightHand: [0.16, 0.87, 0.24],
  leftHip: [0, 0.87, -0.105], leftKnee: [0.025, 0.48, -0.11], leftFoot: [0.05, 0.12, -0.11],
  rightHip: [0, 0.87, 0.105], rightKnee: [0.025, 0.48, 0.11], rightFoot: [0.05, 0.12, 0.11],
};

// Hit capsules: [from joint, to joint, radius in metres, zone]. Sized to a real adult
// in light gear; the drawn body (npc-shape.js) is built to fill these, so what you see
// is what you can hit.
export const bodySegments = [
  ['pelvis', 'chest', 0.165, 'stomach'], ['chest', 'neck', 0.175, 'chest'],
  ['head', 'head', 0.125, 'head'],
  ...['left', 'right'].flatMap(side => [
    [`${side}Shoulder`, `${side}Elbow`, 0.058, `${side}Arm`],
    [`${side}Elbow`, `${side}Hand`, 0.048, `${side}Arm`],
    [`${side}Hip`, `${side}Knee`, 0.085, `${side}Leg`],
    [`${side}Knee`, `${side}Foot`, 0.065, `${side}Leg`],
  ]),
];

const separation = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const links = [
  ...bodySegments.filter(([a, b]) => a !== b).map(([a, b]) => [a, b]),
  ['neck', 'head'], ['chest', 'leftShoulder'], ['chest', 'rightShoulder'],
  ['leftShoulder', 'rightShoulder'], ['pelvis', 'leftHip'], ['pelvis', 'rightHip'], ['leftHip', 'rightHip'],
  ['leftShoulder', 'pelvis'], ['rightShoulder', 'pelvis'], ['leftHip', 'chest'], ['rightHip', 'chest'],
].map(([a, b]) => [a, b, separation(restJoints[a], restJoints[b])]);

// Limit extreme folding without fixing the body to a canned death animation.
const bendLimits = [
  ['pelvis', 'neck', 0.48, 0.55], ['chest', 'head', 0.4, 0.47],
  ...['left', 'right'].flatMap(side => [
    [`${side}Hip`, `${side}Foot`, 0.32, 0.76],
    [`${side}Shoulder`, `${side}Hand`, 0.18, 0.62],
    // The spine turns about 45 degrees each way, and the hips fold little past a right angle.
    [`${side}Shoulder`, `${side}Hip`, 0.36, 0.505],
    ['chest', `${side}Knee`, 0.44, 0.75],
    // Limbs lie beside the body, not inside it.
    ['pelvis', `${side}Foot`, 0.36, Infinity], ['chest', `${side}Hand`, 0.2, Infinity], ['pelvis', `${side}Hand`, 0.2, Infinity],
  ]),
  ['leftKnee', 'rightKnee', 0.14, Infinity], ['leftFoot', 'rightFoot', 0.13, Infinity],
];
const constraints = [...links, ...bendLimits];
// For a moment after the hit the legs and back still hold, so a body topples before it crumples.
const holding = [
  ['leftHip', 'leftFoot', 0.73, 0.62], ['rightHip', 'rightFoot', 0.73, 0.66], ['chest', 'leftKnee', 0.66, 0.62], ['chest', 'rightKnee', 0.66, 0.6], ['pelvis', 'neck', 0.535, 0.53],
];
export const falling = { holds: [0.3, 0.55], release: 0.25, topple: [0.9, 1.5], grip: 0.7, settle: 0.94, relaxed: [0.03, 2.5], calming: [1.5, 3.5] };

// Keep a minimum contact radius for joints with clothing, hands and shoes.
const radii = Object.fromEntries(Object.keys(restJoints).map(name => [
  name, name === 'head' ? 0.125 : name === 'chest' ? 0.175 : name === 'pelvis' ? 0.165 : 0.09,
]));

function worldPose(guard, local) {
  const c = Math.cos(guard.heading), s = Math.sin(guard.heading);
  return Object.fromEntries(Object.entries(local).map(([name, [x, y, z]]) => [
    name,
    [guard.position[0] + x * c - z * s, (guard.elevation ?? 0) + y, guard.position[1] + x * s + z * c],
  ]));
}

function rotateY(point, pivot, angle) {
  if (!angle) return;
  const c = Math.cos(angle), s = Math.sin(angle);
  const dx = point[0] - pivot[0], dz = point[2] - pivot[2];
  point[0] = pivot[0] + dx * c - dz * s;
  point[2] = pivot[2] + dx * s + dz * c;
}

export function guardPose(guard) {
  // Bringing the gun up before leaning out: part-way between holding it low and aiming.
  if (guard.aimTarget && guard.raised < 1 && !guard.ragdoll) {
    const aimed = guardPose({ ...guard, raised: 1 }), low = guardPose({ ...guard, aimTarget: null });
    for (const name of Object.keys(aimed)) aimed[name].forEach((v, axis) => { aimed[name][axis] = low[name][axis] + (v - low[name][axis]) * guard.raised; });
    return aimed;
  }
  if (guard.ragdoll) {
    return Object.fromEntries(Object.entries(guard.ragdoll.points).map(([name, point]) => [name, point.position]));
  }
  const pose = structuredClone(restJoints), injuries = guard.injuries ?? {}, phase = guard.stride ?? 0;
  // Stride is cumulative distance, so a nonzero phase can also mean standing still.
  const gait = guard.gait ?? (phase === 0 ? 0 : 1);
  const motion = guard.motion;
  const swingPhase = motion?.swing ?? Math.sin(phase) * gait;
  const limp = injuries.leftLeg || injuries.rightLeg;
  const bob = motion?.bob ?? (limp ? Math.abs(swingPhase) * -0.065 : Math.abs(swingPhase) * 0.018);
  const breath = Math.sin((guard.breath ?? guard.time ?? 0) * 1.9 + (guard.id ?? 0) * 1.7) * 0.004;
  const sway = motion?.weight ?? swingPhase * (limp ? 0.032 : 0.014);

  for (const [name, point] of Object.entries(pose)) {
    point[1] += bob;
    if (!name.includes('Foot')) point[2] += sway * (name.includes('Knee') ? 0.45 : 1);
  }
  // Subtle idle breathing lift on the upper torso.
  for (const name of ['chest', 'neck', 'head', 'leftShoulder', 'rightShoulder']) pose[name][1] += breath;

  if (motion) {
    // Hips carry the weight. The spine inclines into motion while the
    // shoulders follow a turn a fraction behind the gaze.
    for (const name of ['leftHip', 'rightHip']) rotateY(pose[name], pose.pelvis, motion.hips - guard.heading);
    for (const name of ['chest', 'neck', 'head', 'leftShoulder', 'rightShoulder', 'leftElbow', 'rightElbow', 'leftHand', 'rightHand']) {
      const lever = name === 'chest' ? 0.45 : name === 'head' ? 1.2 : 1;
      pose[name][0] += motion.drive * lever;
      pose[name][2] += motion.bank * lever;
      rotateY(pose[name], pose.pelvis, motion.chest - guard.heading);
    }
  }

  // Walking gait: leg stride, knee lift, counter-swinging arms, and upper-body counter-twist.
  const twist = swingPhase * 0.07;
  if (twist) {
    rotateY(pose.leftHip, pose.pelvis, twist * 0.6);
    rotateY(pose.rightHip, pose.pelvis, twist * 0.6);
    for (const name of ['leftShoulder', 'rightShoulder', 'leftElbow', 'rightElbow', 'leftHand', 'rightHand']) {
      rotateY(pose[name], pose.chest, -twist);
    }
  }

  for (const [side, sign] of [['left', 1], ['right', -1]]) {
    // Static pose samples without a simulation history still accept a stride.
    if (!motion) {
      const stride = swingPhase * sign * (injuries[`${side}Leg`] ? 0.07 : 0.23);
      const lift = gait * Math.max(0, Math.cos(phase) * sign) * (injuries[`${side}Leg`] ? 0.02 : 0.065);
      pose[`${side}Knee`][0] += stride * 0.58 + lift * 0.35;
      pose[`${side}Knee`][1] += lift * 0.35;
      pose[`${side}Foot`][0] += stride;
      pose[`${side}Foot`][1] += Math.max(0, stride) * 0.3 + lift * 0.6 - bob;
    }

    // Natural counter-arm swing during locomotion when uninjured.
    if (!injuries.leftArm && !injuries.rightArm && (motion?.pace ?? gait) > 0) {
      const swing = -swingPhase * sign * (motion ? 0.14 : 0.11);
      const tuck = motion ? motion.pace * 0.028 + motion.run * 0.079 : 0;
      pose[`${side}Elbow`][0] += swing * 0.55 - tuck * 0.74;
      pose[`${side}Hand`][0] += swing + tuck;
      pose[`${side}Hand`][1] += Math.abs(swing) * 0.18 + tuck * 1.65;
    }

    if (injuries[`${side}Arm`]) {
      pose[`${side}Elbow`] = [0.05, 1.06 + bob, sign * -0.24];
      pose[`${side}Hand`] = [0.22, 1.13 + bob, sign * -0.09];
      const other = side === 'left' ? 'right' : 'left';
      if (!injuries[`${other}Arm`]) {
        pose[`${other}Elbow`] = [0.22, 1.16 + bob, sign * 0.16];
        pose[`${other}Hand`] = [0.12, 1.22 + bob, sign * -0.21];
      }
    }
  }

  if (guard.captive && guard.status === 'held') {
    // The wrists are tied behind the back (the legs kneel further down).
    for (const [side, sign] of [['left', -1], ['right', 1]]) {
      pose[`${side}Elbow`] = [-0.16, 1.14, sign * 0.22];
      pose[`${side}Hand`] = [-0.2, 0.95, sign * 0.05];
    }
  } else if (guard.surrendered) {
    // Kneeling with open hands raised beside the head.
    for (const [side, sign] of [['left', -1], ['right', 1]]) {
      pose[`${side}Elbow`] = [0.06, 1.45, sign * 0.34];
      pose[`${side}Hand`] = [0.1, 1.72, sign * 0.25];
    }
  } else if (guard.fallen && !guard.aimTarget) {
    // Down on a knee, both hands clamped to the wounded leg, or to the chest when winded.
    const winded = !injuries.leftLeg && !injuries.rightLeg;
    const sign = injuries.leftLeg ? -1 : 1;
    for (const side of ['left', 'right']) {
      const out = side === 'left' ? -1 : 1;
      pose[`${side}Elbow`] = winded ? [0.16, 1.06, out * 0.2] : [0.15, 1.02, sign * 0.16 + out * 0.08];
      pose[`${side}Hand`] = winded ? [0.21, 1.2 + out * 0.04, out * 0.04] : [0.19, 0.9, sign * 0.12];
    }
  }

  if (guard.weapon && guard.weapon.state !== 'ready' && !guard.surrendered && !guard.fallen) {
    // Both hands work the weapon at the chest; a stoppage is held up to look at.
    const lift = guard.weapon.state === 'jammed' ? 0.12 : 0;
    for (const [side, sign] of [['left', -1], ['right', 1]]) {
      if (injuries[`${side}Arm`]) continue;
      pose[`${side}Elbow`] = [0.12, 1.1 + bob, sign * 0.2];
      pose[`${side}Hand`] = [0.29, 1.2 + lift + bob, sign * 0.05];
    }
  }

  const hold = longGunHold(guard, bob);
  if (guard.aimTarget && !guardDisabled(guard)) {
    const horizontal = Math.hypot(guard.aimTarget[0] - guard.position[0], guard.aimTarget[2] - guard.position[1]);
    const pitch = Math.max(-1.2, Math.min(1.2, Math.atan2(
      guard.aimTarget[1] - ((guard.elevation ?? 0) + 1.35 + bob - (guard.duck ?? 0) * 0.65),
      horizontal,
    )));
    const c = Math.cos(pitch), s = Math.sin(pitch), recoil = (guard.recoil ?? 0) * 0.045;
    // Slight tactical combat stance: pull shooting shoulder slightly back, lean chest forward.
    pose.chest[0] += 0.025;
    pose.neck[0] += 0.035;
    pose.head[0] += 0.045 + s * 0.03;
    pose.head[1] += s * 0.035 - 0.01;
    pose.rightShoulder[0] -= 0.025;
    pose.leftShoulder[0] += 0.025;
    for (const [side, sign] of [['left', -1], ['right', 1]]) {
      // Injured arms keep their protective pose; the remaining arm fires alone.
      if (injuries[`${side}Arm`] || hold) continue;
      pose[`${side}Elbow`] = [0.24 * c + 0.11 * s - recoil, 1.33 + bob + 0.24 * s - 0.11 * c, sign * 0.18];
      pose[`${side}Hand`] = [(0.5 - recoil) * c, 1.34 + bob + (0.5 - recoil) * s, sign * 0.05];
    }
    // Cheek down to the stock.
    if (hold) { pose.head[0] += 0.025; pose.head[1] -= 0.035; pose.head[2] += 0.04; }
  }
  if (hold) {
    // The left shoulder comes forward, which is what lets that hand reach the fore-end.
    for (const side of ['leftShoulder', 'rightShoulder']) rotateY(pose[side], pose.chest, hold.twist);
    for (const [side, out] of [['left', -0.35], ['right', 0.55]]) {
      const { elbow, hand } = bendArm(pose[`${side}Shoulder`], hold[side], [-0.1, -1, out]);
      pose[`${side}Elbow`] = elbow; pose[`${side}Hand`] = hand;
    }
  }

  // Natural crouch: hinge hips back, drive knees forward, lean upper torso slightly forward.
  const duck = guard.duck ?? 0, lean = leanNow(guard);
  if (duck) {
    for (const [name, point] of Object.entries(pose)) {
      const drop = name.includes('Foot') ? 0 : name.includes('Knee') ? 0.22 : name.includes('Hip') ? 0.46
        : name === 'pelvis' ? 0.54 : name === 'chest' ? 0.6 : name === 'head' ? 0.78 : name === 'neck' ? 0.73 : 0.64;
      point[1] -= duck * drop;
      if (name.includes('Knee')) point[0] += duck * 0.14;
      else if (name.includes('Hip') || name === 'pelvis') point[0] -= duck * 0.08;
      else if (name === 'chest' || name === 'neck' || name === 'head') point[0] += duck * 0.06;
    }
  }

  // Kneeling: shins flat behind, weight back on the heels.
  if (guard.kneel) for (const [side, sign] of [['left', -1], ['right', 1]]) {
    for (const [part, to] of [['Knee', [0.27, 0.1, sign * 0.15]], ['Foot', [-0.13, 0.09, sign * 0.12]]]) {
      const point = pose[side + part];
      to.forEach((value, axis) => { point[axis] += (value - point[axis]) * guard.kneel; });
    }
  }

  const feet = lean && tipOut(guard, pose, lean);
  const world = worldPose(guard, pose);
  if (motion) placeFeet(world, feet ? { ...motion, left: { ...motion.left }, right: { ...motion.right }, ...feet(motion) } : motion, guard.kneel ?? 0);
  return world;
}

// Tip a standing body out sideways as src/guard-lean.js lays down: hips across, then each part
// of the back over the one below it, all in one upright plane, so nothing turns at the waist.
// Bones keep their length. Returns where the soles go, for a body that has real footsteps.
function tipOut(guard, pose, lean) {
  const c = Math.cos(guard.heading), s = Math.sin(guard.heading);
  const way = [lean.way[0] * c + lean.way[1] * s, 0, lean.way[1] * c - lean.way[0] * s];
  const outer = way[2] < 0 ? 'left' : 'right', inner = outer === 'left' ? 'right' : 'left';
  const rest = structuredClone(pose);
  const move = (name, base, from, tip) => {
    const v = rest[name].map((value, axis) => value - from[axis]), over = v[0] * way[0] + v[2] * way[2];
    const cos = Math.cos(tip), sin = Math.sin(tip), across = over * cos + v[1] * sin - over;
    pose[name] = [base[0] + v[0] + way[0] * across, base[1] + v[1] * cos - over * sin, base[2] + v[2] + way[2] * across];
  };
  for (const name of ['pelvis', 'leftHip', 'rightHip']) pose[name] = [rest[name][0] + way[0] * lean.hips, rest[name][1] - lean.sink, rest[name][2] + way[2] * lean.hips];
  move('chest', pose.pelvis, rest.pelvis, lean.tips[0]);
  for (const name of ['neck', 'leftShoulder', 'rightShoulder', 'leftElbow', 'rightElbow', 'leftHand', 'rightHand']) move(name, pose.chest, rest.chest, lean.tips[1]);
  move('head', pose.neck, rest.neck, lean.tips[2]);

  if (guard.aimTarget && !guardDisabled(guard)) {
    // The gun stays level and in front of the eyes, wherever the shoulders are, and both
    // hands stay on it. Seen from out there the target is a little to one side.
    const dx = guard.aimTarget[0] - guard.position[0] - lean.way[0] * lean.across, dz = guard.aimTarget[2] - guard.position[1] - lean.way[1] * lean.across;
    const turn = Math.max(-0.4, Math.min(0.4, Math.atan2(dz * c - dx * s, dx * c + dz * s))) * lean.part;
    for (const side of ['left', 'right']) {
      if (guard.injuries?.[side + 'Arm']) continue;
      const [shoulder, elbow, hand] = ['Shoulder', 'Elbow', 'Hand'].map(part => rest[side + part]);
      const reach = [hand[0] + way[0] * lean.across - 0.06 * lean.part, hand[1] - lean.lost, hand[2] + way[2] * lean.across];
      rotateY(reach, [pose.head[0], 0, way[2] * lean.across], turn);
      const from = pose[side + 'Shoulder'], bent = pose[side + 'Elbow'];
      const arm = bendArm(from, reach, bent.map((v, axis) => v - (from[axis] + pose[side + 'Hand'][axis]) / 2), separation(shoulder, elbow), separation(elbow, hand));
      pose[side + 'Elbow'] = arm.elbow; pose[side + 'Hand'] = arm.hand;
    }
  }

  // The feet. Without footsteps to work from, the knees go half-way between hip and foot.
  const down = { [outer]: [lean.step, lean.lift], [inner]: [lean.trail, lean.heel] };
  for (const side of ['left', 'right']) {
    const [step, lift] = down[side], foot = pose[side + 'Foot'], knee = pose[side + 'Knee'];
    foot[0] += way[0] * step; foot[1] += lift; foot[2] += way[2] * step;
    knee[0] += way[0] * (step + lean.hips) / 2; knee[1] += (lift - lean.sink) / 2; knee[2] += way[2] * (step + lean.hips) / 2;
  }
  return motion => Object.fromEntries(['left', 'right'].map(side => {
    const sole = motion[side], [step, lift] = down[side];
    return [side, { ...sole, x: sole.x + lean.way[0] * step, y: sole.y + lift, z: sole.z + lean.way[1] * step, pitch: sole.pitch - (side === inner ? lean.heel * 5.5 : 0) }];
  }));
}

// A long gun takes both hands. Where they are, and which way the gun points, facing local +X:
// shouldered at a target, held low across the body otherwise, and turned up to change its
// magazine or clear it. Null for a pistol, or when a hurt arm leaves only one hand.
function longGunHold(guard, bob = 0) {
  if (guard.gun !== 'smg' || guard.injuries?.leftArm || guard.injuries?.rightArm || guard.surrendered || guard.ragdoll || guardDisabled(guard) || (guard.fallen && !guard.aimTarget)) return null;
  const along = (hand, way, far, drop = 0) => hand.map((v, i) => v + way[i] * far - (i === 1 ? drop : 0));
  if (guard.aimTarget) {
    const across = Math.hypot(guard.aimTarget[0] - guard.position[0], guard.aimTarget[2] - guard.position[1]);
    const pitch = Math.max(-1.2, Math.min(1.2, Math.atan2(guard.aimTarget[1] - ((guard.elevation ?? 0) + 1.45 + bob - (guard.duck ?? 0) * 0.65), across)));
    const way = [Math.cos(pitch), Math.sin(pitch), -0.12 / Math.max(1, across)], right = along([-0.01 - (guard.recoil ?? 0) * 0.02, 1.44 + bob, 0.12], way, 0.36);
    return { twist: 0.6, way, right, left: along(right, way, 0.115, 0.015) };
  }
  if (guard.weapon && guard.weapon.state !== 'ready') {
    const jammed = guard.weapon.state === 'jammed', way = [0.84, 0.36, -0.4], right = [0.25, 1.2 + bob, 0.13], work = Math.sin((guard.breath ?? 0) * 6) * 0.03;
    return { twist: 0.4, way, right, left: jammed ? along(right, way, 0.08 + work, -0.07) : along(right, way, 0.05, 0.12 + work) };
  }
  const way = [0.7, -0.65, -0.3], right = [0.2, 1.13 + bob, 0.15];
  return { twist: 0.35, way, right, left: along(right, way, 0.115, 0.01) };
}
// An arm from `shoulder` to a hand at `reach`, its elbow bent toward `hint`. Bones keep their length.
const upperArm = 0.3048, foreArm = 0.2289;
function bendArm(shoulder, reach, hint, upper = upperArm, fore = foreArm) {
  const span = reach.map((v, i) => v - shoulder[i]), far = Math.hypot(...span) || 1, way = span.map(v => v / far), length = Math.max(0.1, Math.min(upper + fore - 0.004, far));
  const along = (upper ** 2 - fore ** 2 + length ** 2) / (2 * length), out = Math.sqrt(Math.max(0, upper ** 2 - along ** 2));
  const lean = hint.reduce((sum, v, i) => sum + v * way[i], 0), side = hint.map((v, i) => v - way[i] * lean), size = Math.hypot(...side) || 1;
  return { elbow: shoulder.map((v, i) => v + way[i] * along + side[i] / size * out), hand: shoulder.map((v, i) => v + way[i] * length) };
}

export function guardEye(guard) {
  const [x, lost, z] = leanOffset(guard);
  return [guard.position[0] + x, (guard.elevation ?? 0) + 1.65 - (guard.duck ?? 0) * 0.78 - lost, guard.position[1] + z];
}

// Shared attachment and muzzle position keep the gun and tracer on the hand.
export function guardWeaponPose(guard, pose = guardPose(guard)) {
  const hand = guard.injuries?.rightArm ? 'leftHand' : 'rightHand';
  const position = pose[hand];
  const hold = guard.aimTarget ? null : longGunHold(guard), c = Math.cos(guard.heading), s = Math.sin(guard.heading);
  const offset = hold ? [hold.way[0] * c - hold.way[2] * s, hold.way[1], hold.way[0] * s + hold.way[2] * c] : guard.aimTarget ? guard.aimTarget.map((v, i) => v - position[i]) : [Math.cos(guard.heading) * 0.5, -0.866, Math.sin(guard.heading) * 0.5];
  if (guard.aimTarget && guard.raised < 1) {
    const low = guardWeaponPose({ ...guard, aimTarget: null }, pose).direction, size = Math.hypot(...offset) || 1;
    offset.forEach((v, i) => { offset[i] = low[i] + (v / size - low[i]) * guard.raised; });
  }
  const length = Math.hypot(...offset) || 1, direction = offset.map(v => v / length);
  return {
    position, direction,
    muzzle: position.map((v, i) => v + direction[i] * 0.29),
    visible: !guard.captive && !guardDisabled(guard) && !guard.ragdoll && !guard.surrendered && !(guard.injuries?.leftArm && guard.injuries?.rightArm),
  };
}

// Exact ray/capsule intersection, including both spherical caps; direction is normalized.
export function rayCapsule(origin, direction, a, b, radius, limit = 80) {
  const ba = b.map((v, i) => v - a[i]), oa = origin.map((v, i) => v - a[i]);
  const dot = (u, v) => u.reduce((sum, n, i) => sum + n * v[i], 0);
  const baba = dot(ba, ba), bard = dot(ba, direction), baoa = dot(ba, oa);
  const closest = baba ? Math.max(0, Math.min(1, baoa / baba)) : 0;
  if (separation(origin, a.map((v, i) => v + ba[i] * closest)) <= radius) return 0;
  let result = Infinity;
  for (const center of [a, b]) {
    const offset = origin.map((v, i) => v - center[i]), projection = dot(offset, direction);
    const discriminant = projection * projection - dot(offset, offset) + radius * radius;
    if (discriminant >= 0) {
      const t = -projection - Math.sqrt(discriminant);
      if (t >= 0) result = Math.min(result, t);
    }
  }
  const aa = baba - bard * bard, bb = baba * dot(oa, direction) - baoa * bard;
  const cc = baba * dot(oa, oa) - baoa * baoa - radius * radius * baba;
  const h = bb * bb - aa * cc;
  if (aa > 1e-10 && h >= 0) {
    const t = (-bb - Math.sqrt(h)) / aa, y = baoa + t * bard;
    if (t >= 0 && y >= 0 && y <= baba) result = Math.min(result, t);
  }
  return result <= limit ? result : null;
}

// The first part of the body a shot meets. When that is an arm, `behind` is the head or torso
// further along the same line, if there is one: arms holding a gun cover much of the chest.
export function hitGuard(guard, origin, direction, limit = 80) {
  const pose = guardPose(guard);
  let hit = null, vital = null;
  for (const [a, b, radius, zone] of bodySegments) {
    const distance = rayCapsule(origin, direction, pose[a], pose[b], radius, limit);
    if (distance === null) continue;
    if (!hit || distance < hit.distance) hit = { distance, zone, joint: a };
    if (['head', 'chest', 'stomach'].includes(zone) && (!vital || distance < vital.distance)) vital = { distance, zone, joint: a };
  }
  if (vital && hit.zone.endsWith('Arm')) hit.behind = vital;
  return hit;
}

// Knees bend only forwards, and thighs neither cross over nor swing far behind or out. Each
// limit pushes the joint one way and its neighbours the other, so nothing is thrown about.
const axisRight = [0, 0, 0], axisUp = [0, 0, 0], axisFront = [0, 0, 0];
function direction(out, from, to) {
  for (let i = 0; i < 3; i++) out[i] = to[i] - from[i];
  const size = Math.hypot(...out) || 1; for (let i = 0; i < 3; i++) out[i] /= size;
}
const along = (axis, a, b) => axis[0] * (a[0] - b[0]) + axis[1] * (a[1] - b[1]) + axis[2] * (a[2] - b[2]);
const shift = (point, axis, amount) => { for (let i = 0; i < 3; i++) point[i] += axis[i] * amount; };
function limitLegs(points, strength) {
  const at = name => points[name].position;
  direction(axisUp, at('pelvis'), at('chest')); direction(axisRight, at('leftHip'), at('rightHip'));
  axisFront[0] = axisUp[1] * axisRight[2] - axisUp[2] * axisRight[1];
  axisFront[1] = axisUp[2] * axisRight[0] - axisUp[0] * axisRight[2];
  axisFront[2] = axisUp[0] * axisRight[1] - axisUp[1] * axisRight[0];
  for (const [side, sign] of [['left', -1], ['right', 1]]) {
    const hip = at(`${side}Hip`), knee = at(`${side}Knee`), foot = at(`${side}Foot`);
    const bend = (along(axisFront, knee, hip) + along(axisFront, knee, foot)) / 2;
    const half = strength / 2;
    if (bend < 0) { shift(knee, axisFront, -bend * half); shift(hip, axisFront, bend * half / 2); shift(foot, axisFront, bend * half / 2); }
    const behind = along(axisFront, knee, hip) + 0.12;
    if (behind < 0) { shift(knee, axisFront, -behind * half); shift(hip, axisFront, behind * half); }
    for (const [upper, lower, least, most] of [[hip, knee, -0.05, 0.2], [knee, foot, -0.12, 0.12]]) {
      const out = along(axisRight, lower, upper) * sign, over = out < least ? least - out : out > most ? most - out : 0;
      if (over) { shift(lower, axisRight, over * sign * half); shift(upper, axisRight, -over * sign * half); }
    }
  }
}

// A number from 0 to 1 that depends only on who fell and where, so a replay falls the same way.
function luck(guard, salt) {
  const n = Math.sin((guard.id ?? 0) * 12.9898 + guard.position[0] * 78.233 + guard.position[1] * 37.719 + guard.heading * 4.1 + salt * 19.19) * 43758.5453;
  return n - Math.floor(n);
}
// Which way someone goes down: mostly the way they were hit, partly their own balance.
function topple(guard, zone, hit) {
  const own = guard.heading + (luck(guard, 1) - 0.5) * 2 * Math.PI, pull = hit.direction ? zone === 'head' ? 0.7 : 1.3 : 0;
  const x = Math.cos(own) + (hit.direction?.[0] ?? 0) * pull, z = Math.sin(own) + (hit.direction?.[2] ?? 0) * pull, size = Math.hypot(x, z) || 1;
  return [x / size, z / size];
}

export const guardDisabled = guard => guard.health <= 0 || !!guard.incapacitated || !!guard.surrendered;
export const guardSpeed = guard => guard.fallen ? 0 : guard.injuries?.leftLeg && guard.injuries?.rightLeg ? 0.25 : guard.injuries?.leftLeg || guard.injuries?.rightLeg ? 0.48 : 1;

// How hard hits throw a body. A bullet gives it the momentum it loses on the way (kg·m/s):
// real bullets don't knock people over, so this is a nudge that grows with the round.
export const bodyPush = { mass: 2.5, usual: 3.6, most: 5 };
// Throw a whole fallen body away from a point, upward a little, at up to `speed` m/s.
export function pushBody(person, from, speed) {
  const body = person.ragdoll, middle = body.points.pelvis.position, away = [middle[0] - from[0], 0, middle[2] - from[2]], length = Math.hypot(...away) || 1;
  for (const point of Object.values(body.points)) [away[0] / length, 0.45, away[2] / length].forEach((v, i) => { point.previous[i] -= v * speed / 120; });
  disturb(body);
}
// Anything that moves a body that had come to rest starts its settling over.
export function disturb(body) { body.asleep = false; body.still = 0; body.calm = 0; }
export function reactToHit(guard, hit = {}, dead = false) {
  const zone = hit.zone ?? 'chest';
  guard.injuries ??= {};
  guard.injuries[zone] = (guard.injuries[zone] ?? 0) + 1;
  guard.lastHitZone = zone;
  if (!dead && (hit.protectedHit || hit.standing || !['chest', 'stomach'].includes(zone)) && !guard.ragdoll) return;
  guard.incapacitated = true; guard.mode = dead ? 'incapacitated' : 'wounded'; guard.suspicion = 0;
  if (!guard.ragdoll) {
    const pose = guardPose(guard);
    guard.ragdoll = {
      age: 0, accumulator: 0, reaction: dead ? 'limp' : zone, side: luck(guard, 2) < 0.5 ? -1 : 1,
      holds: falling.holds[0] + (falling.holds[1] - falling.holds[0]) * luck(guard, 3),
      anchor: [...guard.position], heading: guard.heading, base: guard.elevation ?? 0,
      points: Object.fromEntries(Object.entries(pose).map(([name, position]) => [name, { position: [...position], previous: [...position] }])),
    };
    // Someone hit while crouched or aiming starts outside the limits of a limp body. They are
    // eased in from here, because snapping to them would fling the body.
    guard.ragdoll.start = constraints.map(([a, b]) => separation(pose[a], pose[b]));
    guard.ragdoll.held = holding.map(([a, b, straight]) => Math.min(straight, separation(pose[a], pose[b])));
    // Lose balance: the body starts to tip about its feet, faster the higher up. This is a
    // stumble, not a launch; gravity does the rest.
    const [x, z] = topple(guard, zone, hit), speed = falling.topple[0] + (falling.topple[1] - falling.topple[0]) * luck(guard, 4);
    for (const point of Object.values(guard.ragdoll.points)) {
      const lean = Math.max(0, point.position[1] - (guard.elevation ?? 0) - 0.12) / 1.5 * speed / 120;
      point.previous[0] -= x * lean; point.previous[2] -= z * lean;
    }
  }
  if (dead) guard.ragdoll.reaction = 'limp';
  disturb(guard.ragdoll);
  if (zone !== 'head' && hit.direction) {
    const point = guard.ragdoll.points[hit.joint ?? (zone === 'stomach' ? 'pelvis' : 'chest')];
    if (point) point.previous = point.previous.map((v, i) => v - hit.direction[i] * Math.min(bodyPush.most, (hit.push ?? bodyPush.usual) / bodyPush.mass) / 120);
  }
}

// Hurt in the stomach: on one side, knees drawn up, both hands to the wound.
const curled = {
  head: [0.1, 1.6, 0], neck: [0.04, 1.41, 0],
  leftElbow: [0.1, 1.07, -0.2], leftHand: [0.21, 0.98, -0.04], rightElbow: [0.1, 1.07, 0.2], rightHand: [0.21, 0.98, 0.05],
  leftKnee: [0.33, 0.66, -0.1], leftFoot: [0.08, 0.4, -0.1], rightKnee: [0.27, 0.6, 0.1], rightFoot: [0.0, 0.36, 0.1],
};

const nearest = [0, 0, 0];
const RESTING = 0.00025;
// Returns true when something is holding the joint up.
// `ground` gives the height of the ground off a house's lot, and nothing on it.
function collide(point, radius, boxes, bounds, ground) {
  const p = point.position, height = p[1];
  p[1] = Math.max(radius + (ground?.([p[0], p[2]]) ?? 0), p[1]);
  p[0] = Math.max(bounds.minX + radius, Math.min(bounds.maxX - radius, p[0]));
  p[2] = Math.max(bounds.minZ + radius, Math.min(bounds.maxZ - radius, p[2]));
  for (const box of boxes) {
    // This runs thousands of times a frame per body, so it avoids allocating.
    for (let i = 0; i < 3; i++) nearest[i] = Math.max(box.center[i] - box.size[i] / 2, Math.min(box.center[i] + box.size[i] / 2, p[i]));
    const dist = Math.hypot(p[0] - nearest[0], p[1] - nearest[1], p[2] - nearest[2]);
    if (dist >= radius) continue;
    if (dist > 1e-8) {
      for (let i = 0; i < 3; i++) p[i] += (p[i] - nearest[i]) / dist * (radius - dist);
    } else {
      const faces = p.map((v, i) => box.size[i] / 2 - Math.abs(v - box.center[i]));
      const axis = faces.indexOf(Math.min(...faces));
      p[axis] = box.center[axis] + (p[axis] >= box.center[axis] ? 1 : -1) * (box.size[axis] / 2 + radius);
    }
  }
  // Friction grows with how hard the joint is pressed down: a light touch slides, weight grips.
  const pressed = p[1] - height;
  if (pressed <= 0) return false;
  const x = p[0] - point.previous[0], z = p[2] - point.previous[2], slide = Math.hypot(x, z);
  const grip = slide > 1e-9 ? Math.min(1, falling.grip * pressed / slide) : 0;
  point.previous[0] += x * grip; point.previous[2] += z * grip;
  return true;
}

export function stepBodies(state, map, delta) {
  for (const guard of state.captive || state.mate ? [...state.guards, state.captive, state.mate].filter(Boolean) : state.guards) {
    if (!guard.ragdoll && delta > 0) {
      guard.breath = state.elapsed;
      stepMotion(guard, map, delta);
      guard.lastStride = guard.stride ?? 0;
      guard.gait = guard.motion.pace;
    }
    // Also handle deaths caused by existing tools, blasts, and fire.
    if (guard.health <= 0 && !guard.ragdoll) reactToHit(guard, {}, true);
    const body = guard.ragdoll;
    if (!body) continue;
    // A body that has settled stops simulating until it is hit again or the
    // structure, doors or glass around it change.
    const surroundings = damageCount(state) + ':' + state.doors.join('') + ':' + (state.windowHealth ?? []).join('');
    if (body.asleep && body.surroundings === surroundings) continue;
    if (body.surroundings !== surroundings) { disturb(body); body.surroundings = surroundings; }
    body.accumulator += Math.min(Math.max(delta, 0), 0.25);
    const points = Object.values(body.points);
    // Broad phase once per body/frame, rather than each constraint iteration.
    const low = [0, 1, 2].map(i => Math.min(...points.map(p => p.position[i])) - 0.65);
    const high = [0, 1, 2].map(i => Math.max(...points.map(p => p.position[i])) + 0.65);
    const near = (center, size) => {
      for (let axis = 0; axis < 3; axis++) if (center[axis] + size[axis] / 2 < low[axis] || center[axis] - size[axis] / 2 > high[axis]) return false;
      return true;
    };
    const boxes = piecesInArea(state.wallPieces, low[0], high[0], low[2], high[2]).filter(p => p.hp > 0 && near(p.center, p.size));
    map.doors.forEach((door, i) => { const center = doorCenter(door), size = doorSize(door); if (!state.doors[i] && near(center, size)) boxes.push({ center, size }); });
    (map.windows ?? []).forEach((w, i) => { const center = windowCenter(w), size = windowSize(w); if (state.windowHealth[i] > 0 && near(center, size)) boxes.push({ center, size }); });
    for (const prop of activeProps(state, map)) { const center = [prop.position[0], (prop.elevation ?? 0) + propHeight(prop) / 2, prop.position[1]], size = [prop.size[0], propHeight(prop), prop.size[1]]; if (near(center, size)) boxes.push({ center, size }); }
    const { outside } = map;
    if (outside) boxes.push(...outside.solids(low, high).slice(outside.inLot([(low[0] + high[0]) / 2, (low[2] + high[2]) / 2]) ? 0 : 1));   // without its flat ground: `support` follows the slope
    const dt = 1 / 120;
    let stepped = 0;
    while (body.accumulator + 1e-10 >= dt) {
      body.accumulator -= dt; body.age += dt; stepped++;
      // Once most of the weight is on the ground, what movement is left dies away.
      const drag = body.resting >= 4 && body.age > 0.8 ? falling.settle : 0.993;
      // A body wedged against furniture would tremble for ever, so lying still grows on it.
      if (body.resting >= 3) body.calm = (body.calm ?? 0) + dt;
      const freeze = Math.max(0, Math.min(1, ((body.calm ?? 0) - falling.calming[0]) / (falling.calming[1] - falling.calming[0])));
      const from = freeze > 0 ? points.map(point => [...point.position]) : null;
      body.resting = 0;
      for (const [name, point] of Object.entries(body.points)) {
        const before = [...point.position];
        point.position = point.position.map((v, i) => v + (v - point.previous[i]) * drag - (i === 1 ? 9.8 * dt * dt : 0));
        point.previous = before;
        // A surviving abdominal casualty actively curls and rolls onto a side.
        // This muscle force ends on death; headshots never use a target pose.
        if (body.reaction === 'stomach' && body.age > 0.25) {
          const [x, y, z] = curled[name] ?? restJoints[name], side = body.side ?? 1;
          const local = { [name]: [x, 0.42 - side * z, side * (y - 0.85)] };
          const target = worldPose({ position: body.anchor, elevation: body.base, heading: body.heading }, local)[name];
          for (let i = 0; i < 3; i++) point.position[i] += (target[i] - point.position[i]) * 45 * dt * dt;
        }
      }
      const hold = body.reaction === 'stomach' ? 0 : Math.max(0, Math.min(1, ((body.holds ?? 0) - body.age) / falling.release + 1));
      const ease = Math.min(1, body.age / 0.5);
      const relax = body.reaction === 'stomach' || body.age > falling.relaxed[1] ? 0 : falling.relaxed[0];
      for (let iteration = 0; iteration < 8; iteration++) {
        const firm = Math.max(hold * hold, relax);
        if (firm > 0) for (let i = 0; i < holding.length; i++) {
          const [a, b, , loose] = holding[i], straight = hold * hold > relax ? body.held[i] : loose, p = body.points[a].position, q = body.points[b].position, dist = separation(p, q);
          if (dist >= straight || dist < 1e-8) continue;
          for (let axis = 0; axis < 3; axis++) {
            const correction = (q[axis] - p[axis]) * (dist - straight) / dist * 0.5 * firm;
            p[axis] += correction; q[axis] -= correction;
          }
        }
        limitLegs(body.points, ease);
        for (let i = 0; i < constraints.length; i++) {
          const [a, b, least, most = least] = constraints[i], from = body.start[i];
          const min = from < least ? from + (least - from) * ease : least, max = from > most ? from + (most - from) * ease : most;
          const p = body.points[a].position, q = body.points[b].position, dist = separation(p, q);
          if (dist < 1e-8) continue;
          const length = Math.max(min, Math.min(max, dist));
          for (let axis = 0; axis < 3; axis++) {
            const correction = (q[axis] - p[axis]) * (dist - length) / dist * 0.5;
            p[axis] += correction; q[axis] -= correction;
          }
        }
        for (const [name, point] of Object.entries(body.points)) if (collide(point, radii[name], boxes, outside?.roam ?? map.bounds, outside?.support) && iteration === 7) body.resting++;
      }
      if (from) points.forEach((point, i) => { for (let axis = 0; axis < 3; axis++) point.position[axis] += (from[i][axis] - point.position[axis]) * freeze; });
    }
    if (stepped) {
      let motion = 0;
      for (const point of points) for (let i = 0; i < 3; i++) motion = Math.max(motion, Math.abs(point.position[i] - point.previous[i]));
      // Under about 3 cm a second for a full second counts as lying still.
      body.still = motion < RESTING ? (body.still ?? 0) + stepped * dt : 0;
      if (body.still >= 1 || (body.calm ?? 0) >= falling.calming[1]) body.asleep = true;
    }
    const root = body.points.pelvis.position;
    guard.position = [root[0], root[2]]; guard.elevation = Math.max(0, root[1] - radii.pelvis);
  }
}
