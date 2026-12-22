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
  ]),
];
const constraints = [...links, ...bendLimits];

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
  if (guard.ragdoll) {
    return Object.fromEntries(Object.entries(guard.ragdoll.points).map(([name, point]) => [name, point.position]));
  }
  const pose = structuredClone(restJoints), injuries = guard.injuries ?? {}, phase = guard.stride ?? 0;
  // Stride is cumulative distance, so a nonzero phase can also mean standing still.
  const gait = guard.gait ?? (phase === 0 ? 0 : 1);
  const swingPhase = Math.sin(phase) * gait;
  const limp = injuries.leftLeg || injuries.rightLeg;
  const bob = limp ? Math.abs(swingPhase) * -0.065 : Math.abs(swingPhase) * 0.018;
  const breath = Math.sin((guard.breath ?? guard.time ?? 0) * 1.9 + (guard.id ?? 0) * 1.7) * 0.004;
  const sway = swingPhase * (limp ? 0.032 : 0.014);

  for (const [name, point] of Object.entries(pose)) {
    point[1] += bob;
    if (!name.includes('Foot')) point[2] += sway * (name.includes('Knee') ? 0.45 : 1);
  }
  // Subtle idle breathing lift on the upper torso.
  for (const name of ['chest', 'neck', 'head', 'leftShoulder', 'rightShoulder']) pose[name][1] += breath;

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
    const legScale = injuries[`${side}Leg`] ? 0.07 : 0.23;
    const stride = swingPhase * sign * legScale;
    const lift = gait * Math.max(0, Math.cos(phase) * sign) * (injuries[`${side}Leg`] ? 0.02 : 0.065);
    pose[`${side}Knee`][0] += stride * 0.58 + lift * 0.35;
    pose[`${side}Knee`][1] += lift * 0.35;
    pose[`${side}Foot`][0] += stride;
    pose[`${side}Foot`][1] += Math.max(0, stride) * 0.3 + lift * 0.6 - bob;

    // Natural counter-arm swing during locomotion when uninjured.
    if (!injuries.leftArm && !injuries.rightArm && gait > 0) {
      const swing = -swingPhase * sign * 0.11;
      pose[`${side}Elbow`][0] += swing * 0.55;
      pose[`${side}Hand`][0] += swing;
      pose[`${side}Hand`][1] += Math.abs(swing) * 0.18;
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
    // Down on a knee, both hands clamped to the wounded leg.
    const sign = injuries.leftLeg ? -1 : 1;
    for (const side of ['left', 'right']) {
      pose[`${side}Elbow`] = [0.15, 1.02, sign * 0.16 + (side === 'left' ? -0.08 : 0.08)];
      pose[`${side}Hand`] = [0.19, 0.9, sign * 0.12];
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
      if (injuries[`${side}Arm`]) continue;
      pose[`${side}Elbow`] = [0.24 * c + 0.11 * s - recoil, 1.33 + bob + 0.24 * s - 0.11 * c, sign * 0.18];
      pose[`${side}Hand`] = [(0.5 - recoil) * c, 1.34 + bob + (0.5 - recoil) * s, sign * 0.05];
    }
  }

  // Natural crouch: hinge hips back, drive knees forward, lean upper torso slightly forward.
  const duck = guard.duck ?? 0, lean = guard.lean ?? [0, 0];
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

  const world = worldPose(guard, pose);
  for (const [name, point] of Object.entries(world)) {
    const factor = name.includes('Foot') || name.includes('Knee') || name.includes('Hip') ? 0 : name === 'pelvis' ? 0.25 : 1;
    point[0] += lean[0] * factor; point[2] += lean[1] * factor;
  }
  return world;
}

export const guardEye = guard => [
  guard.position[0] + (guard.lean?.[0] ?? 0),
  (guard.elevation ?? 0) + 1.65 - (guard.duck ?? 0) * 0.78,
  guard.position[1] + (guard.lean?.[1] ?? 0),
];

// Shared attachment and muzzle position keep the pistol and tracer on the hand.
export function guardWeaponPose(guard, pose = guardPose(guard)) {
  const hand = guard.injuries?.rightArm ? 'leftHand' : 'rightHand';
  const position = pose[hand];
  const offset = guard.aimTarget ? guard.aimTarget.map((v, i) => v - position[i]) : [Math.cos(guard.heading) * 0.5, -0.866, Math.sin(guard.heading) * 0.5];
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

export function hitGuard(guard, origin, direction, limit = 80) {
  const pose = guardPose(guard);
  let hit = null;
  for (const [a, b, radius, zone] of bodySegments) {
    const distance = rayCapsule(origin, direction, pose[a], pose[b], radius, limit);
    if (distance !== null && (!hit || distance < hit.distance)) hit = { distance, zone, joint: a };
  }
  return hit;
}

export const guardDisabled = guard => guard.health <= 0 || !!guard.incapacitated || !!guard.surrendered;
export const guardSpeed = guard => guard.fallen ? 0 : guard.injuries?.leftLeg && guard.injuries?.rightLeg ? 0.25 : guard.injuries?.leftLeg || guard.injuries?.rightLeg ? 0.48 : 1;
export const guardShotInterval = guard => guard.injuries?.leftArm || guard.injuries?.rightArm ? 1.8 : 0.8;

// How hard hits throw a body. A bullet gives it the momentum it loses on the way (kg·m/s):
// real bullets don't knock people over, so this is a nudge that grows with the round.
export const bodyPush = { mass: 2.5, usual: 3.6, most: 5 };
// Throw a whole fallen body away from a point, upward a little, at up to `speed` m/s.
export function pushBody(person, from, speed) {
  const body = person.ragdoll, middle = body.points.pelvis.position, away = [middle[0] - from[0], 0, middle[2] - from[2]], length = Math.hypot(...away) || 1;
  for (const point of Object.values(body.points)) [away[0] / length, 0.45, away[2] / length].forEach((v, i) => { point.previous[i] -= v * speed / 120; });
  body.asleep = false; body.still = 0;
}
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
      age: 0, accumulator: 0, reaction: dead ? 'limp' : zone,
      anchor: [...guard.position], heading: guard.heading, base: guard.elevation ?? 0,
      points: Object.fromEntries(Object.entries(pose).map(([name, position]) => [name, { position: [...position], previous: [...position] }])),
    };
    // A tiny asymmetry breaks the perfectly balanced standing pose. Headshots
    // receive no ballistic launch; gravity folds the unsupported joints in place.
    guard.ragdoll.points.pelvis.previous[0] -= Math.cos(guard.heading) * 0.002;
  }
  if (dead) guard.ragdoll.reaction = 'limp';
  // Any new hit disturbs a body that had come to rest.
  guard.ragdoll.asleep = false; guard.ragdoll.still = 0;
  if (zone !== 'head' && hit.direction) {
    const point = guard.ragdoll.points[hit.joint ?? (zone === 'stomach' ? 'pelvis' : 'chest')];
    if (point) point.previous = point.previous.map((v, i) => v - hit.direction[i] * Math.min(bodyPush.most, (hit.push ?? bodyPush.usual) / bodyPush.mass) / 120);
  }
}

const nearest = [0, 0, 0];
const RESTING = 0.00025;
function collide(point, radius, boxes, bounds) {
  const p = point.position;
  p[1] = Math.max(radius, p[1]);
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
  // Contact friction damps sliding without freezing bodies above a newly breached floor.
  if (p[1] <= radius + 0.001 || boxes.some(box => Math.abs(p[1] - radius - box.center[1] - box.size[1] / 2) < 0.003 && Math.abs(p[0] - box.center[0]) < box.size[0] / 2 + radius && Math.abs(p[2] - box.center[2]) < box.size[2] / 2 + radius)) {
    point.previous[0] += (p[0] - point.previous[0]) * 0.35;
    point.previous[2] += (p[2] - point.previous[2]) * 0.35;
  }
}

export function stepBodies(state, map, delta) {
  for (const guard of state.captive || state.mate ? [...state.guards, state.captive, state.mate].filter(Boolean) : state.guards) {
    if (!guard.ragdoll && delta > 0) {
      const stride = guard.stride ?? 0;
      const walking = stride !== (guard.lastStride ?? 0);
      guard.gait = Math.max(0, Math.min(1, (guard.gait ?? 0) + (walking ? 1 : -1) * delta * 8));
      guard.lastStride = stride;
      guard.breath = state.elapsed;
    }
    // Also handle deaths caused by existing tools, blasts, and fire.
    if (guard.health <= 0 && !guard.ragdoll) reactToHit(guard, {}, true);
    const body = guard.ragdoll;
    if (!body) continue;
    // A body that has settled stops simulating until it is hit again or the
    // structure, doors or glass around it change.
    const surroundings = damageCount(state) + ':' + state.doors.join('') + ':' + (state.windowHealth ?? []).join('');
    if (body.asleep && body.surroundings === surroundings) continue;
    body.asleep = false; body.surroundings = surroundings;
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
    const dt = 1 / 120;
    let stepped = 0;
    while (body.accumulator + 1e-10 >= dt) {
      body.accumulator -= dt; body.age += dt; stepped++;
      for (const [name, point] of Object.entries(body.points)) {
        const before = [...point.position];
        point.position = point.position.map((v, i) => v + (v - point.previous[i]) * 0.993 - (i === 1 ? 9.8 * dt * dt : 0));
        point.previous = before;
        // A surviving abdominal casualty actively curls and rolls onto a side.
        // This muscle force ends on death; headshots never use a target pose.
        if (body.reaction === 'stomach' && body.age > 0.25) {
          const [x, y, z] = restJoints[name], bend = name.includes('Knee') ? 0.48 : name.includes('Foot') ? 0.2 : 0;
          const local = { [name]: [x + bend, 0.48 - z, y - 0.85] };
          const target = worldPose({ position: body.anchor, elevation: body.base, heading: body.heading }, local)[name];
          for (let i = 0; i < 3; i++) point.position[i] += (target[i] - point.position[i]) * 45 * dt * dt;
        }
      }
      for (let iteration = 0; iteration < 8; iteration++) {
        for (const [a, b, min, max = min] of constraints) {
          const p = body.points[a].position, q = body.points[b].position, dist = separation(p, q);
          if (dist < 1e-8) continue;
          const length = Math.max(min, Math.min(max, dist));
          for (let axis = 0; axis < 3; axis++) {
            const correction = (q[axis] - p[axis]) * (dist - length) / dist * 0.5;
            p[axis] += correction; q[axis] -= correction;
          }
        }
        for (const [name, point] of Object.entries(body.points)) collide(point, radii[name], boxes, map.bounds);
      }
    }
    if (stepped) {
      let motion = 0;
      for (const point of points) for (let i = 0; i < 3; i++) motion = Math.max(motion, Math.abs(point.position[i] - point.previous[i]));
      // Under about 3 cm a second for a full second counts as lying still.
      body.still = motion < RESTING ? (body.still ?? 0) + stepped * dt : 0;
      if (body.still >= 1) body.asleep = true;
    }
    const root = body.points.pelvis.position;
    guard.position = [root[0], root[2]]; guard.elevation = Math.max(0, root[1] - radii.pelvis);
  }
}
