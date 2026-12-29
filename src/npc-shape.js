// Guard bodies as data (POLISH_PLAN step 5.1). No Three.js here, so the shape, the
// skeleton maths and the outfit choice run in Node tests; src/npc-visual.js turns
// them into one multi-material skinned mesh per guard.
//
// The simulation's 16 joints (src/npc-body.js) stay the only truth about where a
// guard is. Each bone here spans two of those joints; every frame its transform is
// the one that carries the bone's rest span onto the current span, so walking,
// aiming, wounds and ragdolls all carry over. Solid body parts stay inside the hit
// capsules (bodySegments), while gear, boots and hands may stand proud.
import { buildGear } from './guard-gear.js';
import { buildSuit } from './guard-suit.js';
import { seededRandom } from './guard-traits.js';

import { orientation } from './npc-motion.js';
import { restJoints } from './npc-body.js';
export { restJoints };

// Material buckets consumed by npc-visual.js (geometry.addGroup).
export const materialSlots = { fabric: 0, gear: 1, skin: 2, leather: 3, metal: 4 };

// Bones: [name, from joint, to joint, twist reference].
export const bones = [
  ['pelvis', 'pelvis', 'chest', 'hips'],
  ['chest', 'chest', 'neck', 'shoulders'],
  ['head', 'neck', 'head', 'shoulders'],
  ['leftUpperArm', 'leftShoulder', 'leftElbow', 'arm'], ['leftForearm', 'leftElbow', 'leftHand', 'arm'],
  ['rightUpperArm', 'rightShoulder', 'rightElbow', 'arm'], ['rightForearm', 'rightElbow', 'rightHand', 'arm'],
  ['leftThigh', 'leftHip', 'leftKnee', 'hips'], ['leftShin', 'leftKnee', 'leftFoot', 'hips'],
  ['rightThigh', 'rightHip', 'rightKnee', 'hips'], ['rightShin', 'rightKnee', 'rightFoot', 'hips'],
  // Rotation-only pivots. Shoes no longer scale or tilt with the shin.
  ['leftAnkle', 'leftFoot', 'leftFoot', 'sole'], ['rightAnkle', 'rightFoot', 'rightFoot', 'sole'],
];
export const boneIndex = Object.fromEntries(bones.map(([name], i) => [name, i]));

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const length = a => Math.hypot(a[0], a[1], a[2]);
const unit = (a, fallback = [1, 0, 0]) => { const l = length(a); return l > 1e-9 ? scale(a, 1 / l) : fallback; };

function frame(pose, [, from, to, reference], name) {
  const origin = pose[from], x = unit(sub(pose[to], origin), [0, 1, 0]);
  const side = name.startsWith('left') ? 'left' : 'right';
  const across = reference === 'hips' ? sub(pose.leftHip, pose.rightHip) : sub(pose.leftShoulder, pose.rightShoulder);
  const motion = pose[orientation];
  if (reference === 'sole') {
    const foot = motion?.[side];
    if (foot) {
      const c = Math.cos(foot.heading), s = Math.sin(foot.heading), p = Math.sin(foot.pitch);
      const up = [-c * p, Math.cos(foot.pitch), -s * p], left = [s, 0, -c];
      return { origin, x: up, y: left, z: cross(up, left), length: 0 };
    }
    // On a ragdoll the ankle follows the shin again. Calibrate the frame
    // to the small forward slope of the shin in the standing pose.
    const shin = unit(sub(pose[side + 'Knee'], origin));
    const ahead = unit(cross(across, shin));
    const up = unit(add(shin, ahead, 0.025 / 0.36));
    const left = unit(cross(up, ahead));
    return { origin, x: up, y: left, z: cross(up, left), length: 0 };
  }
  let ref = across;
  if (name === 'head' && motion) ref = [Math.sin(motion.gaze), 0, -Math.cos(motion.gaze)];
  if (reference === 'arm') {
    const upper = sub(pose[`${side}Elbow`], pose[`${side}Shoulder`]), fore = sub(pose[`${side}Hand`], pose[`${side}Elbow`]);
    const bend = cross(upper, fore), strength = length(bend) / Math.max(1e-6, length(upper) * length(fore));
    const blend = Math.min(1, strength / 0.25);
    ref = add(scale(unit(across), 1 - blend), scale(unit(bend, unit(across)), blend * (side === 'left' ? 1 : -1)));
  }
  let y = sub(ref, scale(x, dot(ref, x)));
  if (length(y) < 1e-6) y = sub([0, 0, 1], scale(x, x[2]));
  y = unit(y);
  return { origin, x, y, z: cross(x, y), length: length(sub(pose[to], origin)) };
}
export const boneFrames = pose => bones.map(bone => frame(pose, bone, bone[0]));
export const restFrames = () => boneFrames(restJoints);

export function carry(point, rest, now) {
  const d = sub(point, rest.origin), local = [dot(d, rest.x), dot(d, rest.y), dot(d, rest.z)];
  const stretch = rest.length > 1e-6 ? now.length / rest.length : 1;
  return add(add(add(now.origin, now.x, local[0] * stretch), now.y, local[1]), now.z, local[2]);
}

// ---- Outfits -------------------------------------------------------------------

// By building, as named in src/maps/index.js. The game passes a map's full id ('lodge-01').
export const mapGuardMix = { harlow: { security: 0.65, tactical: 0.35 }, lodge: { security: 0.3, tactical: 0.7 }, courtyard: { security: 0.5, tactical: 0.5 } };
// Matched sets, so one guard's clothes and gear belong together. `accent` is the vest or
// carrier, kept darker than the shirt so the armor stands out across a room.
export const armoredKits = {
  plate: [
    { top: 0x6a6a4e, bottom: 0x4d523c, accent: 0x353d2c, helmet: 0x434b36, glove: 0x2c2d28, boots: 0x3a3027 },   // green
    { top: 0x8a7758, bottom: 0x74654a, accent: 0x4d4230, helmet: 0x6d5d43, glove: 0x4a3f2e, boots: 0x5a4833 },   // tan
    { top: 0x4d4d4e, bottom: 0x343536, accent: 0x1e2022, helmet: 0x26282b, glove: 0x1c1d1f, boots: 0x1f1b17 },   // black
    { top: 0x70716e, bottom: 0x4c4d4c, accent: 0x303232, helmet: 0x4a4c4b, glove: 0x25282b, boots: 0x26231f },   // grey
  ],
  vest: [
    { top: 0xb9b6ac, bottom: 0x25272b, accent: 0x1b1d20, boots: 0x1f1b17 },
    { top: 0x9c8b69, bottom: 0x2b2a28, accent: 0x1f1f20, boots: 0x1f1b17 },
    { top: 0x7d7a62, bottom: 0x5e553f, accent: 0x2a2c24, boots: 0x3a3027 },
    { top: 0x505152, bottom: 0x2b2c2e, accent: 0x16181a, boots: 0x1f1b17 },
  ],
};
export const skinTones = [0xe6c3a1, 0xd8a97f, 0xbf8a5f, 0x9c6a45, 0x7a4f32, 0x5b3a26];
export const hairTones = [0x1a1614, 0x2f231b, 0x4a3728, 0x6b543c, 0x242220];

export function guardLook(mapId, guard, seed = 0) {
  const look = dress(mapId, guard, seed);
  if (guard.gun !== 'smg') return look;
  const models = guardSmgs[look.style];
  return { ...look, smg: models[Math.floor(seededRandom((seed * 31 + (guard.id ?? 0) * 7 + 3) >>> 0)() * models.length)] };
}
function dress(mapId, guard, seed) {
  const random = seededRandom((seed * 7919 + (guard.id ?? 0) * 104729 + 17) >>> 0);
  const pick = list => list[Math.floor(random() * list.length) % list.length];
  const chance = p => random() < p;
  const mix = mapGuardMix[mapId.replace(/-\d+$/, '')] ?? { security: 0.5, tactical: 0.5 };
  const style = random() < mix.tactical / (mix.tactical + mix.security) ? 'tactical' : 'security';
  const pistol = pick(guardPistols[style]);
  if (!guard.armored) return {
    style, pistol, suit: true, top: 0x303035, bottom: 0x242429,
    skin: 0xc48a70, hair: 0x1c1816, boots: 0x19191c, accent: 0x19191d, headwear: 'none',
    shortSleeves: false, gloves: false, vest: 'none', balaclava: false, goggles: false, girth: 1,
  };
  // Armor you can read across a room: plates come with a helmet, a handgun vest never does.
  const plated = guard.armor !== 'vest', kit = pick(plated ? armoredKits.plate : armoredKits.vest);
  const person = { style, pistol, ...kit, skin: pick(skinTones), hair: pick(hairTones), girth: 0.96 + random() * 0.08 };
  if (!plated) return { ...person, vest: 'soft', headwear: 'none', shortSleeves: chance(0.5), gloves: false, balaclava: false, goggles: false, glasses: chance(0.4) };
  const goggles = chance(0.5);
  return { ...person, vest: 'plate', headwear: 'helmet', shortSleeves: false, gloves: true, balaclava: chance(0.65), goggles, glasses: !goggles, headset: chance(0.75), kneePads: chance(0.7) };
}
// The captive of a rescue mission: a bright shirt no guard ever wears.
export const captiveLook = {
  style: 'security', pistol: 'glock19', top: 0xd98a3a, bottom: 0x3f4d63, skin: skinTones[1], hair: hairTones[3], boots: 0x5a4632, accent: 0x5a4632,
  headwear: 'none', shortSleeves: true, gloves: false, vest: 'none', balaclava: false, goggles: false, girth: 0.96,
};
// Your teammate: bright blue sleeves, which no guard wears, under a cap.
export const mateLook = {
  style: 'tactical', pistol: 'glock19', top: 0x2f7fb8, bottom: 0x23282e, skin: skinTones[2], hair: hairTones[0], boots: 0x1f1b17, accent: 0x14181c,
  headwear: 'cap', shortSleeves: false, gloves: true, vest: 'none', balaclava: false, goggles: false, glasses: true, girth: 1,
};
// kit.js smgModels: compact ones for security, full-size ones for the rest.
export const guardSmgs = { security: ['mp5', 'mp5k'], tactical: ['mp5', 'apc45', 'apc10'] };
export const guardPistols = { security: ['glock19', 'glock19', 'glock17'], tactical: ['m17', 'm17', 'm17', 'glock19'] };

// ---- Colour & procedural AO helpers --------------------------------------------

const clamp01 = v => Math.max(0, Math.min(1, v));
const srgbToLinear = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
// Deterministic spatial hash in [-1, 1] for subtle fabric/surface tonal breakup.
function microNoise(p, freq = 26) {
  const s = Math.sin(p[0] * freq * 12.9898 + p[1] * freq * 78.233 + p[2] * freq * 37.719) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}
function unpackRgb(hex, shade = 1, noiseAmt = 0, p = null) {
  const n = noiseAmt && p ? 1 + microNoise(p) * noiseAmt : 1;
  const f = shade * n;
  return [
    clamp01(((hex >> 16) & 255) / 255 * f),
    clamp01(((hex >> 8) & 255) / 255 * f),
    clamp01((hex & 255) / 255 * f),
  ];
}
// ---- The mesh ------------------------------------------------------------------

// Builds the body in rest space. Returns flat arrays ready for a BufferGeometry:
// positions, colors (linear 0..1 rgb), uvs (2 per vertex), skinIndex and skinWeight
// (4 per vertex), indices (sorted by material bucket), `groups` for multi-material
// rendering, and `parts` ({ name, start, count, solid, mat }).
export function buildBody(look) {
  const positions = [], colors = [], uvs = [], skinIndex = [], skinWeight = [], parts = [];
  const seams = [], openHands = [];
  const buckets = Array.from({ length: Object.keys(materialSlots).length }, () => []);
  let currentMat = materialSlots.fabric;

  const pushTri = (a, b, c, mat = currentMat) => { buckets[mat].push(a, b, c); };
  // Triangles go to the bucket of the material the current part was begun with.
  const indices = {
    push(...vals) {
      const target = buckets[currentMat];
      for (let i = 0; i < vals.length; i++) target.push(vals[i]);
      return target.length;
    },
  };

  const vertex = (p, color, weights, uv = null, shade = 1, noise = 0.03) => {
    positions.push(p[0], p[1], p[2]);
    const rgb = Array.isArray(color) ? color : unpackRgb(color, shade, noise, p);
    colors.push(rgb[0], rgb[1], rgb[2]);
    uvs.push(uv ? uv[0] : p[2] * 2.5 + 0.5, uv ? uv[1] : p[1] * 2.5);
    const w = weights.slice(0, 4); while (w.length < 4) w.push([0, 0]);
    const total = w.reduce((s, [, x]) => s + x, 0) || 1;
    for (const [bone, weight] of w) { skinIndex.push(bone); skinWeight.push(weight / total); }
    return positions.length / 3 - 1;
  };
  const begin = (name, solid, mat = materialSlots.fabric) => {
    currentMat = mat;
    return { name, start: positions.length / 3, solid, mat };
  };
  const end = part => { part.count = positions.length / 3 - part.start; parts.push(part); };
  // Sculpted ellipsoid with optional `deform(n, p)` and per-vertex shade/material.
  function blob(name, solid, center, [rx, ry, rz], color, weights, bands = 10, slices = 14, mat = materialSlots.fabric, deform = null) {
    const part = begin(name, solid, mat), rows = [];
    for (let i = 0; i <= bands; i++) {
      const vf = i / bands, v = vf * Math.PI, row = [];
      for (let j = 0; j <= slices; j++) {
        const uf = j / slices, u = uf * Math.PI * 2;
        const n = [Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)];
        let p = [center[0] + n[0] * rx, center[1] + n[1] * ry, center[2] + n[2] * rz];
        if (deform) p = deform(n, p);
        const cSpec = typeof color === 'function' ? color(n, p) : color;
        const hex = typeof cSpec === 'object' ? cSpec.color : cSpec;
        const shade = typeof cSpec === 'object' ? (cSpec.shade ?? 1) : 1;
        const noise = typeof cSpec === 'object' ? (cSpec.noise ?? 0.025) : 0.025;
        row.push(vertex(p, hex, weights, [uf * 2, vf], shade, noise));
      }
      if (i > 0 && i < bands) seams.push([row[0], row[slices]]);
      rows.push(row);
    }
    for (let i = 0; i < bands; i++) for (let j = 0; j < slices; j++) {
      const a = rows[i][j], b = rows[i][j + 1], c = rows[i + 1][j], d = rows[i + 1][j + 1];
      if (i > 0) pushTri(a, b, c, mat);
      if (i < bands - 1) pushTri(b, d, c, mat);
    }
    end(part);
  }

  // Hard-edged box (24 split vertices so computeVertexNormals produces crisp flat faces,
  // fixing the shared-corner smudging bug).
  function box(name, center, size, color, weights, mat = materialSlots.gear, shadeBase = 1) {
    const part = begin(name, false, mat);
    const [hx, hy, hz] = size.map(v => v / 2);
    const c = (sx, sy, sz) => [center[0] + sx * hx, center[1] + sy * hy, center[2] + sz * hz];
    const faces = [
      { verts: [c(1, -1, -1), c(1, -1, 1), c(1, 1, 1), c(1, 1, -1)], shade: 1.02 },
      { verts: [c(-1, -1, 1), c(-1, -1, -1), c(-1, 1, -1), c(-1, 1, 1)], shade: 0.92 },
      { verts: [c(-1, 1, -1), c(1, 1, -1), c(1, 1, 1), c(-1, 1, 1)], shade: 1.05 },
      { verts: [c(-1, -1, 1), c(1, -1, 1), c(1, -1, -1), c(-1, -1, -1)], shade: 0.72 },
      { verts: [c(-1, -1, 1), c(-1, 1, 1), c(1, 1, 1), c(1, -1, 1)], shade: 0.94 },
      { verts: [c(1, -1, -1), c(1, 1, -1), c(-1, 1, -1), c(-1, -1, -1)], shade: 0.94 },
    ];
    const quadUV = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const face of faces) {
      const idx = face.verts.map((p, i) => vertex(p, color, weights, quadUV[i], shadeBase * face.shade, 0.02));
      pushTri(idx[0], idx[2], idx[1], mat);
      pushTri(idx[0], idx[3], idx[2], mat);
    }
    end(part);
  }

  const B = boneIndex, M = materialSlots;
  const between = (a, b, t0, t1) => t => { const s = Math.max(0, Math.min(1, (t - t0) / (t1 - t0))); return [[a, 1 - s], [b, s]]; };
  const finalize = () => {
    // Convert all sRGB vertex colors to linear (Three.js expects linear vertex colors).
    for (let i = 0; i < colors.length; i++) colors[i] = srgbToLinear(colors[i]);
    const finalIndices = [], groups = [];
    for (let m = 0; m < buckets.length; m++) {
      if (!buckets[m].length) continue;
      groups.push({ start: finalIndices.length, count: buckets[m].length, materialIndex: m });
      for (let i = 0; i < buckets[m].length; i++) finalIndices.push(buckets[m][i]);
    }
    return { positions, colors, uvs, skinIndex, skinWeight, indices: finalIndices, parts, groups, seams, openHands };
  };

  (look.suit ? buildSuit : buildGear)(look, { B, vertex, begin, end, indices, openHands, blob, box, between, M });
  return finalize();
}

// Both palms above the head in the surrender pose. Check both wrists to
// avoid releasing the grip during a high aim or a one-handed gesture.
export function palmsRaised(pose) {
  return pose.head[1] > pose.neck[1] && pose.leftHand[1] > pose.head[1] && pose.rightHand[1] > pose.head[1]
    && length(sub(pose.leftHand, pose.rightHand)) > 0.3;
}

// Moves rest-space body vertices into a pose on the CPU, the same sum the GPU skinning does.
export function poseBody(body, pose) {
  const rest = restFrames(), now = boneFrames(pose), out = new Array(body.positions.length);
  const open = palmsRaised(pose) ? new Map(body.openHands) : null;
  for (let v = 0; v < body.positions.length / 3; v++) {
    const p = open?.get(v) ?? body.positions.slice(v * 3, v * 3 + 3), sum = [0, 0, 0];
    for (let k = 0; k < 4; k++) {
      const w = body.skinWeight[v * 4 + k]; if (!w) continue;
      const bone = body.skinIndex[v * 4 + k], moved = carry(p, rest[bone], now[bone]);
      sum[0] += moved[0] * w; sum[1] += moved[1] * w; sum[2] += moved[2] * w;
    }
    out[v * 3] = sum[0]; out[v * 3 + 1] = sum[1]; out[v * 3 + 2] = sum[2];
  }
  return out;
}
