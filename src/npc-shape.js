// Guard bodies as data (POLISH_PLAN step 5.1). No Three.js here, so the shape, the
// skeleton maths and the outfit choice run in Node tests; src/npc-visual.js turns
// them into one multi-material skinned mesh per guard.
//
// The simulation's 16 joints (src/npc-body.js) stay the only truth about where a
// guard is. Each bone here spans two of those joints; every frame its transform is
// the one that carries the bone's rest span onto the current span, so walking,
// aiming, wounds and ragdolls all carry over. Solid body parts stay inside the hit
// capsules (bodySegments), while gear, boots and hands may stand proud.
import { buildSuit } from './guard-suit.js';
import { seededRandom } from './guard-traits.js';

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
  let ref = across;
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

export const mapGuardMix = { martelli: { security: 0.65, tactical: 0.35 }, lodge: { security: 0.3, tactical: 0.7 }, courtyard: { security: 0.5, tactical: 0.5 } };
export const outfits = {
  security: {
    tops: [0x1f2a44, 0x1b1c1e, 0x33363a, 0x2f3d33, 0xc9c6bc], bottoms: [0x1b1c1e, 0x6f6247, 0x3a3c40, 0x2a2f3a],
    headwear: { cap: 0.55, none: 0.45 }, shortSleeves: 0.6, vest: 0.35, gloves: 0.15, balaclava: 0,
    accents: [0x1b1c1e, 0x31353b],
  },
  tactical: {
    tops: [0x3e4a3a, 0x6b5a40, 0x1e2022, 0x55573f, 0x464a4e], bottoms: [0x3e4a3a, 0x6b5a40, 0x2b2d2f, 0x55573f],
    headwear: { helmet: 0.7, cap: 0.3 }, shortSleeves: 0, vest: 1, gloves: 0.9, balaclava: 0.65,
    accents: [0x2d3328, 0x4a4433, 0x1c1e1f],
  },
};
export const skinTones = [0xe6c3a1, 0xd8a97f, 0xbf8a5f, 0x9c6a45, 0x7a4f32, 0x5b3a26];
export const hairTones = [0x1a1614, 0x2f231b, 0x4a3728, 0x6b543c, 0x242220];
export const boots = [0x1f1b17, 0x3a3027, 0x4f4334];

export function guardLook(mapId, guard, seed = 0) {
  const random = seededRandom((seed * 7919 + (guard.id ?? 0) * 104729 + 17) >>> 0);
  const pick = list => list[Math.floor(random() * list.length) % list.length];
  const chance = p => random() < p;
  const mix = mapGuardMix[mapId] ?? { security: 0.5, tactical: 0.5 };
  const style = random() < mix.tactical / (mix.tactical + mix.security) ? 'tactical' : 'security';
  const kit = outfits[style];
  const headRoll = random(); let headwear = 'none', sum = 0;
  for (const [name, p] of Object.entries(kit.headwear)) { sum += p; if (headRoll < sum) { headwear = name; break; } }
  const armored = !!guard.armored, plated = armored && guard.armor !== 'vest';
  const look = {
    style, top: pick(kit.tops), bottom: pick(kit.bottoms), skin: pick(skinTones), hair: pick(hairTones),
    boots: pick(boots), accent: pick(kit.accents),
    headwear, shortSleeves: chance(kit.shortSleeves), gloves: chance(kit.gloves),
    vest: plated ? 'plate' : armored ? 'soft' : chance(kit.vest) ? (style === 'tactical' ? 'carrier' : 'soft') : 'none',
    balaclava: chance(kit.balaclava), goggles: style === 'tactical' && chance(0.55),
    girth: 0.94 + random() * 0.08,
  };
  look.pistol = pick(guardPistols[style]);
  if (!armored) return {
    style, pistol: look.pistol, suit: true, top: 0x303035, bottom: 0x242429,
    skin: 0xc48a70, hair: 0x1c1816, boots: 0x19191c, accent: 0x19191d, headwear: 'none',
    shortSleeves: false, gloves: false, vest: 'none', balaclava: false, goggles: false, girth: 1,
  };
  // Armor you can read across a room: plates come with a helmet, a handgun vest never does.
  if (plated) look.headwear = 'helmet';
  else { look.headwear = 'none'; look.balaclava = false; look.goggles = false; }
  return look;
}
// The captive of a rescue mission: a bright shirt no guard ever wears.
export const captiveLook = {
  style: 'security', pistol: 'glock19', top: 0xd98a3a, bottom: 0x3f4d63, skin: skinTones[1], hair: hairTones[3], boots: 0x5a4632, accent: 0x5a4632,
  headwear: 'none', shortSleeves: true, gloves: false, vest: 'none', balaclava: false, goggles: false, girth: 0.96,
};
// Your teammate: bright blue sleeves, which no guard wears, under a cap.
export const mateLook = {
  style: 'tactical', pistol: 'glock19', top: 0x2f7fb8, bottom: 0x23282e, skin: skinTones[2], hair: hairTones[0], boots: 0x1f1b17, accent: 0x14181c,
  headwear: 'cap', shortSleeves: false, gloves: true, vest: 'none', balaclava: false, goggles: false, girth: 1,
};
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
function tintHex(hex, factor) {
  const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((hex & 255) * factor)));
  return (r << 16) | (g << 8) | b;
}

// ---- The mesh ------------------------------------------------------------------

// Builds the body in rest space. Returns flat arrays ready for a BufferGeometry:
// positions, colors (linear 0..1 rgb), uvs (2 per vertex), skinIndex and skinWeight
// (4 per vertex), indices (sorted by material bucket), `groups` for multi-material
// rendering, and `parts` ({ name, start, count, solid, mat }).
export function buildBody(look) {
  const positions = [], colors = [], uvs = [], skinIndex = [], skinWeight = [], parts = [];
  const seams = [];
  const buckets = Array.from({ length: Object.keys(materialSlots).length }, () => []);
  let currentMat = materialSlots.fabric;

  const pushTri = (a, b, c, mat = currentMat) => { buckets[mat].push(a, b, c); };
  // Legacy-compatible `indices` proxy for buildSuit() which pushes directly to indices.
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
  const g = look.girth ?? 1;

  // Sculpted elliptical/organic tube. `profile(t, angle)` returns [ry, rz] or [rAlongY, rAlongZ, offY, offZ].
  // `color(t, angle, p)` returns hex or { color, shade, mat, noise }.
  function tube(name, solid, from, to, across, rings, radial, profile, color, weights, caps = [true, true], extend = [0, 0], defaultMat = materialSlots.fabric) {
    const part = begin(name, solid, defaultMat);
    const axis = unit(sub(to, from)), y = unit(sub(across, scale(axis, dot(across, axis)))), z = cross(axis, y);
    const start = add(from, axis, -extend[0]), span = length(sub(to, from)) + extend[0] + extend[1];
    const rows = [], rowMats = [];
    for (let r = 0; r <= rings; r++) {
      const t = r / rings, center = add(start, axis, span * t), row = [];
      let rowMat = defaultMat;
      for (let k = 0; k <= radial; k++) {
        const u = k / radial, a = u * Math.PI * 2;
        const prof = profile(t, a);
        const ry = prof[0], rz = prof[1], oy = prof[2] ?? 0, oz = prof[3] ?? 0;
        const p = add(add(center, y, Math.cos(a) * ry + oy), z, Math.sin(a) * rz + oz);
        const cSpec = color(t, a, p);
        const hex = typeof cSpec === 'object' ? cSpec.color : cSpec;
        const shade = typeof cSpec === 'object' ? (cSpec.shade ?? 1) : 1;
        const noise = typeof cSpec === 'object' ? (cSpec.noise ?? 0.035) : 0.035;
        if (typeof cSpec === 'object' && cSpec.mat !== undefined) rowMat = cSpec.mat;
        row.push(vertex(p, hex, weights(t), [u * 2, t * (span * 3.2)], shade, noise));
      }
      seams.push([row[0], row[radial]]);
      rows.push(row);
      rowMats.push(rowMat);
    }
    for (let r = 0; r < rings; r++) {
      const mat = rowMats[r];
      for (let k = 0; k < radial; k++) {
        const a = rows[r][k], b = rows[r][k + 1], c = rows[r + 1][k], d = rows[r + 1][k + 1];
        pushTri(a, b, c, mat);
        pushTri(b, d, c, mat);
      }
    }
    caps.forEach((cap, i) => {
      if (!cap) return;
      const t = i ? 1 : 0, row = rows[i ? rings : 0], mat = rowMats[i ? rings : 0];
      const prof = profile(t, 0);
      const tip = add(start, axis, span * t + (i ? 1 : -1) * Math.min(prof[0], prof[1]) * 0.42);
      const cSpec = color(t, 0, tip);
      const hex = typeof cSpec === 'object' ? cSpec.color : cSpec;
      const shade = typeof cSpec === 'object' ? (cSpec.shade ?? 1) : 1;
      const center = vertex(tip, hex, weights(t), [0.5, t], shade * 0.9, 0.02);
      for (let k = 0; k < radial; k++) {
        const a = row[k], b = row[k + 1];
        if (i) pushTri(a, b, center, mat); else pushTri(b, a, center, mat);
      }
    });
    end(part);
  }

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

  // Chamfered/beveled box for realistic hard-surface gear (catches crisp specular edge highlights).
  // `topTaper` narrows the upper Z width (for SAPI armor plates with angled upper corners).
  function beveledBox(name, center, size, color, weights, mat = materialSlots.gear, bevel = 0.005, topTaper = 0) {
    const part = begin(name, false, mat);
    const [hx, hy, hz] = size.map(v => v / 2);
    const b = Math.min(bevel, hx * 0.42, hy * 0.42, hz * 0.42);
    // Build a 3-slice loft along X: back face (inset), full mid-ring (back & front), front face (inset).
    const ring = (x, iy, iz, topCut) => {
      const zt = Math.max(iz * 0.3, iz - topCut);
      return [
        [center[0] + x, center[1] - iy, center[2] - iz],
        [center[0] + x, center[1] - iy, center[2] + iz],
        [center[0] + x, center[1] + iy * 0.45, center[2] + iz],
        [center[0] + x, center[1] + iy, center[2] + zt],
        [center[0] + x, center[1] + iy, center[2] - zt],
        [center[0] + x, center[1] + iy * 0.45, center[2] - iz],
      ];
    };
    const r0 = ring(-hx, hy - b, hz - b, topTaper);
    const r1 = ring(-hx + b, hy, hz, topTaper);
    const r2 = ring(hx - b, hy, hz, topTaper);
    const r3 = ring(hx, hy - b, hz - b, topTaper);
    const rings = [r0, r1, r2, r3];
    const addQuad = (p0, p1, p2, p3, shade) => {
      const v0 = vertex(p0, color, weights, [0, 0], shade, 0.02);
      const v1 = vertex(p1, color, weights, [1, 0], shade, 0.02);
      const v2 = vertex(p2, color, weights, [1, 1], shade, 0.02);
      const v3 = vertex(p3, color, weights, [0, 1], shade, 0.02);
      pushTri(v0, v1, v2, mat);
      pushTri(v0, v2, v3, mat);
    };
    const n = r0.length;
    for (let s = 0; s < 3; s++) {
      const a = rings[s], c = rings[s + 1];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const edgeShade = i === 0 ? 0.74 : i === 3 ? 1.06 : s === 1 ? 0.94 : 1.02;
        addQuad(a[i], c[i], c[j], a[j], edgeShade);
      }
    }
    // Cap -X and +X faces (fan from center, flat shaded via dedicated verts).
    const cap = (pts, flip, shade) => {
      const avg = pts.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1], acc[2] + p[2]], [0, 0, 0]).map(v => v / pts.length);
      const ci = vertex(avg, color, weights, [0.5, 0.5], shade, 0.02);
      const vi = pts.map((p, i) => vertex(p, color, weights, [(i % 2), i / pts.length], shade, 0.02));
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length;
        if (flip) pushTri(ci, vi[j], vi[i], mat); else pushTri(ci, vi[i], vi[j], mat);
      }
    };
    cap(r0, false, 0.88);
    cap(r3, true, 1.04);
    end(part);
  }

  const J = restJoints, B = boneIndex, M = materialSlots, lerp = (a, b, t) => a + (b - a) * t;
  const between = (a, b, t0, t1) => t => { const s = Math.max(0, Math.min(1, (t - t0) / (t1 - t0))); return [[a, 1 - s], [b, s]]; };
  const top = look.top, bottom = look.bottom, skin = look.skin;

  const finalize = () => {
    // Convert all sRGB vertex colors to linear (Three.js expects linear vertex colors).
    for (let i = 0; i < colors.length; i++) colors[i] = srgbToLinear(colors[i]);
    const finalIndices = [], groups = [];
    for (let m = 0; m < buckets.length; m++) {
      if (!buckets[m].length) continue;
      groups.push({ start: finalIndices.length, count: buckets[m].length, materialIndex: m });
      for (let i = 0; i < buckets[m].length; i++) finalIndices.push(buckets[m][i]);
    }
    return { positions, colors, uvs, skinIndex, skinWeight, indices: finalIndices, parts, groups, seams };
  };

  if (look.suit) {
    buildSuit(look, { B, vertex, begin, end, indices, blob, box, between, M });
    return finalize();
  }

  // ---- Torso (sculpted pectorals, tapered waist, trapezius slope, baked crease AO) ----
  const waist = 0.95, torsoBottom = 0.80, torsoTop = 1.44;
  tube('torso', true, [0, torsoBottom, 0], [0, torsoTop, 0], [1, 0, 0], 9, 12,
    (t, a) => {
      const y = lerp(torsoBottom, torsoTop, t);
      const baseW = y < 0.91 ? 0.181 : y < 1.0 ? lerp(0.181, 0.132, (y - 0.91) / 0.09)
        : y < 1.3 ? lerp(0.132, 0.162, (y - 1.0) / 0.3) : lerp(0.162, 0.088, (y - 1.3) / 0.14);
      const baseD = y < 1.0 ? 0.106 : y < 1.3 ? lerp(0.095, 0.106, (y - 1.0) / 0.3) : lerp(0.106, 0.068, (y - 1.3) / 0.14);
      // Anatomical sculpting: subtle pectoral fullness in front (+X -> cos(a)>0), slight spine groove in back.
      const chestBand = Math.exp(-(((y - 1.24) / 0.11) ** 2));
      const pec = Math.max(0, Math.cos(a)) * (0.5 + 0.5 * Math.abs(Math.sin(a))) * 0.011 * chestBand;
      const spine = Math.max(0, -Math.cos(a)) * (1 - Math.abs(Math.sin(a))) * -0.008 * chestBand;
      return [(baseD + pec + spine) * g, baseW * g];
    },
    (t, a) => {
      const y = lerp(torsoBottom, torsoTop, t);
      // Baked AO: darken waistline under belt, armpits, collar base, and under vest edges.
      let ao = 1.0;
      ao *= 1 - 0.24 * Math.exp(-(((y - waist) / 0.045) ** 2));
      ao *= 1 - 0.18 * Math.exp(-(((y - torsoTop) / 0.045) ** 2));
      ao *= 1 - 0.15 * Math.exp(-(((y - torsoBottom) / 0.05) ** 2));
      const underArm = Math.abs(Math.sin(a)) * Math.exp(-(((y - 1.26) / 0.08) ** 2));
      ao *= 1 - 0.22 * underArm;
      if (look.vest !== 'none' && y > 1.02 && y < 1.35) ao *= 0.82;
      return { color: y < waist ? bottom : top, shade: ao, mat: M.fabric, noise: 0.045 };
    },
    t => between(B.pelvis, B.chest, 1.05, 1.25)(lerp(torsoBottom, torsoTop, t)),
    [true, true], [0, 0], M.fabric);

  // Shirt collar lip around base of neck.
  tube('collar', false, [0, 1.40, 0], [0, 1.485, 0], [1, 0, 0], 2, 10,
    t => [lerp(0.089, 0.07, t), lerp(0.103, 0.078, t)],
    t => ({ color: tintHex(top, 0.86), shade: lerp(0.82, 0.96, t), mat: M.fabric }),
    () => [[B.chest, 0.85], [B.head, 0.15]], [false, false], [0, 0], M.fabric);

  // ---- Shoulders / Deltoids (blending cleanly from chest to narrower ±0.21 shoulder joint) ----
  for (const [side, sign] of [['left', -1], ['right', 1]]) {
    const joint = J[`${side}Shoulder`];
    tube(`${side}Shoulder`, true, [0, joint[1] - 0.015, sign * 0.09], [joint[0], joint[1], joint[2]], [0, 1, 0], 3, 10,
      (t, a) => {
        const r = lerp(0.061, 0.057, t) * g;
        // Slightly fuller deltoid cap on top (+Y -> cos(a) > 0), kept strictly within hit capsules.
        const cap = Math.max(0, Math.cos(a)) * 0.004 * Math.sin(t * Math.PI);
        return [r + cap, r * 0.95];
      },
      (t, a) => ({ color: top, shade: lerp(0.84, 0.98, t) * (1 - 0.18 * Math.max(0, -Math.cos(a))), mat: M.fabric, noise: 0.04 }),
      t => between(B.chest, B[`${side}UpperArm`], 0.45, 1.0)(t), [false, true], [0, 0.01], M.fabric);
  }

  // ---- Neck & Sculpted Head (jaw taper, brow ridge, recessed eye sockets, hair/balaclava) ----
  tube('neck', true, [0, 1.40, 0], [0, 1.56, 0], [1, 0, 0], 2, 10,
    t => [lerp(0.056, 0.050, t), lerp(0.058, 0.053, t)],
    t => ({ color: look.balaclava ? look.accent : skin, shade: lerp(0.76, 0.88, t), mat: look.balaclava ? M.fabric : M.skin, noise: 0.02 }),
    t => between(B.chest, B.head, 0, 1)(t), [false, false], [0, 0], look.balaclava ? M.fabric : M.skin);

  const head = J.head;
  const headMat = look.balaclava ? M.fabric : M.skin;
  blob('head', true, head, [0.102, 0.118, 0.088],
    n => {
      if (look.balaclava) {
        const eyes = n[0] > 0.58 && n[1] > -0.02 && n[1] < 0.24 && Math.abs(n[2]) < 0.62;
        const rim = n[0] > 0.50 && n[1] > -0.08 && n[1] < 0.30 && Math.abs(n[2]) < 0.68 && !eyes;
        const ao = (n[1] < -0.5 ? 0.74 : 1) * (rim ? 0.72 : 1);
        return { color: eyes ? skin : look.accent, shade: ao * (eyes ? 0.85 : 0.95), noise: 0.03 };
      }
      // Subtle hair cap when bare-headed (or under cap).
      const isHair = n[1] > 0.32 || (n[0] < -0.15 && n[1] > -0.25);
      // Darkened orbital eye sockets, under-chin shadow, and subtle eyebrows.
      const eyeSocket = n[0] > 0.68 && n[1] > -0.02 && n[1] < 0.20 && Math.abs(n[2]) > 0.14 && Math.abs(n[2]) < 0.50;
      const brow = n[0] > 0.72 && n[1] >= 0.20 && n[1] < 0.28 && Math.abs(n[2]) > 0.10 && Math.abs(n[2]) < 0.52;
      const jawShadow = n[1] < -0.55 ? 0.78 : 1.0;
      const helmetShadow = look.headwear !== 'none' && n[1] > 0.26 ? 0.72 : 1.0;
      if (isHair && look.headwear === 'none') return { color: look.hair ?? 0x261e18, shade: 0.92, noise: 0.05 };
      if (brow) return { color: tintHex(look.hair ?? 0x261e18, 0.9), shade: 0.85, noise: 0.02 };
      return { color: skin, shade: jawShadow * helmetShadow * (eyeSocket ? 0.72 : 1.0), noise: 0.02 };
    },
    [[B.head, 1]], 14, 14, headMat,
    (n, p) => {
      // Sculpt cranium vs. narrower tapered jaw/chin, subtle brow ridge, and recessed eye band.
      const out = [...p];
      if (n[1] < 0) {
        const jaw = -n[1];
        out[2] = head[2] + (out[2] - head[2]) * (1 - jaw * 0.26);
        out[0] = head[0] + (out[0] - head[0]) * (1 - jaw * 0.10) + (n[0] > 0.4 ? jaw * 0.008 : 0);
      }
      if (n[0] > 0.65 && n[1] > 0.18 && n[1] < 0.32) out[0] += 0.007; // brow ridge
      if (n[0] > 0.68 && n[1] > -0.02 && n[1] < 0.18 && Math.abs(n[2]) > 0.14 && Math.abs(n[2]) < 0.48) out[0] -= 0.009; // eye sockets
      return out;
    });

  const face = [[B.head, 1]];
  if (!look.goggles) {
    for (const sign of [-1, 1]) {
      blob('eye', false, [0.092, 1.655, sign * 0.036], [0.007, 0.005, 0.013],
        0x261d19, face, 3, 6, M.skin);
      blob('brow', false, [0.094, 1.672, sign * 0.038], [0.008, 0.005, 0.023],
        look.hair ?? 0x261d19, face, 3, 6, M.fabric);
    }
  }
  if (!look.balaclava) {
    blob('mouth', false, [0.088, 1.596, 0], [0.006, 0.004, 0.024],
      tintHex(skin, 0.48), face, 3, 8, M.skin);
    blob('nose', false, [head[0] + 0.098, head[1] - 0.006, 0], [0.020, 0.024, 0.013],
      n => ({ color: skin, shade: n[1] < -0.3 ? 0.76 : 1.0 }), [[B.head, 1]], 4, 6, M.skin);
    for (const sign of [-1, 1]) {
      blob(`${sign < 0 ? 'left' : 'right'}Ear`, false, [head[0] - 0.006, head[1] - 0.004, sign * 0.086], [0.016, 0.026, 0.010],
        { color: skin, shade: 0.88 }, [[B.head, 1]], 4, 6, M.skin);
    }
  }

  // ---- Arms & Sculpted Hands ----
  for (const [side, sign] of [['left', -1], ['right', 1]]) {
    const upper = B[`${side}UpperArm`], fore = B[`${side}Forearm`];
    const s = J[`${side}Shoulder`], e = J[`${side}Elbow`], h = J[`${side}Hand`];
    tube(`${side}UpperArm`, true, s, e, [1, 0, 0], 5, 10,
      (t, a) => {
        const base = lerp(0.061, 0.048, t) * g;
        const bicep = Math.sin(t * Math.PI) * 0.004 * (0.5 + 0.5 * Math.cos(a));
        const cuff = look.shortSleeves && Math.abs(t - 0.56) < 0.06 ? 0.004 : 0;
        return [base + bicep + cuff, base + cuff];
      },
      t => {
        const bare = look.shortSleeves && t > 0.58;
        const cuffAO = look.shortSleeves && Math.abs(t - 0.58) < 0.06 ? 0.76 : 1;
        const elbowAO = t > 0.82 ? 0.88 : 1;
        return { color: bare ? skin : top, shade: cuffAO * elbowAO, mat: bare ? M.skin : M.fabric, noise: bare ? 0.02 : 0.04 };
      },
      t => (t < 0.8 ? [[upper, 1]] : between(upper, fore, 0.8, 1.2)(t)), [true, false], [0, 0.015], M.fabric);

    const foreMat = look.shortSleeves ? M.skin : M.fabric;
    tube(`${side}Forearm`, true, e, h, [1, 0, 0], 5, 10,
      t => {
        const r = lerp(0.049, 0.036, t) * g;
        const cuff = !look.shortSleeves && t > 0.86 ? 0.003 : 0;
        return [r + cuff, r + cuff];
      },
      t => ({ color: look.shortSleeves ? skin : top, shade: t < 0.15 ? 0.85 : t > 0.88 ? 0.82 : 1.0, mat: foreMat, noise: look.shortSleeves ? 0.02 : 0.04 }),
      t => (t < 0.2 ? between(upper, fore, -0.2, 0.2)(t) : [[fore, 1]]), [true, true], [0.015, 0.012], foreMat);

    // Sculpted hand: palm + curled fingers + thumb (glove or skin).
    const dir = unit(sub(h, e));
    const handColor = look.gloves ? 0x1e2021 : skin;
    const handMat = look.gloves ? M.leather : M.skin;
    const palmCenter = add(h, dir, 0.024);
    blob(side+'Palm', false, palmCenter, [0.044, 0.045, 0.029], handColor, [[fore, 1]], 4, 8, handMat);
    blob(side+'Fingers', false, add(palmCenter, dir, 0.037), [0.035, 0.033, 0.025], tintHex(handColor, 0.92), [[fore, 1]], 4, 8, handMat);
    blob(side+'Thumb', false, add(add(palmCenter, dir, 0.012), [0, 0.022, -sign * 0.019]), [0.025, 0.015, 0.015], handColor, [[fore, 1]], 3, 6, handMat);
  }

  // ---- Legs & Multi-Part Tactical Boots ----
  for (const [side, sign] of [['left', -1], ['right', 1]]) {
    const thigh = B[`${side}Thigh`], shin = B[`${side}Shin`];
    const hip = J[`${side}Hip`], knee = J[`${side}Knee`], foot = J[`${side}Foot`];
    tube(`${side}Thigh`, true, hip, knee, [1, 0, 0], 5, 10,
      (t, a) => {
        const base = lerp(0.083, 0.064, t) * g;
        const quad = Math.sin(t * Math.PI) * 0.005 * Math.max(0, Math.cos(a));
        return [base + quad, base, 0, -sign * Math.max(0, 1 - t * 4) * 0.023];
      },
      (t, a) => {
        // Darken inner thigh / groin crease and behind knee.
        const inner = (sign * Math.sin(a) < 0 ? 0.88 : 1.0);
        const crease = t < 0.14 ? 0.82 : t > 0.85 ? 0.86 : 1.0;
        return { color: bottom, shade: inner * crease, mat: M.fabric, noise: 0.045 };
      },
      t => t < 0.3 ? between(B.pelvis, thigh, 0, 0.3)(t) : between(thigh, shin, 0.8, 1.2)(t), [true, false], [0.046, 0.018], M.fabric);

    tube(`${side}Shin`, true, knee, foot, [1, 0, 0], 5, 10,
      (t, a) => {
        const base = lerp(0.064, 0.05, t) * g;
        const calf = Math.sin(t * Math.PI * 0.9) * 0.005 * Math.max(0, -Math.cos(a));
        const blouse = t > 0.72 && t < 0.86 ? 0.005 : 0;
        return [base + calf + blouse, base + blouse];
      },
      t => {
        const isBoot = t > 0.84;
        const dust = t > 0.65 && !isBoot ? lerp(1.0, 0.84, (t - 0.65) / 0.2) : 1.0;
        return { color: isBoot ? look.boots : bottom, shade: (t < 0.12 ? 0.84 : 1.0) * dust, mat: isBoot ? M.leather : M.fabric, noise: 0.04 };
      },
      t => (t < 0.2 ? between(thigh, shin, -0.2, 0.2)(t) : [[shin, 1]]), [false, true], [0.018, 0.032], M.fabric);

    // Tactical knee pads on tactical guards.
    if (look.style === 'tactical') {
      beveledBox(`${side}KneePad`, [knee[0] + 0.058, knee[1] + 0.005, knee[2]], [0.022, 0.095, 0.072], look.accent, [[thigh, 0.5], [shin, 0.5]], M.gear, 0.006);
    }

    // Multi-part tactical boot: thick rubber tread sole + heel + vamp/upper + rounded toe cap.
    const soleColor = tintHex(look.boots, 0.55);
    beveledBox(`${side}BootSole`, [foot[0] + 0.055, foot[1] - 0.102, foot[2]], [0.235, 0.026, 0.096], soleColor, [[shin, 1]], M.leather, 0.004);
    beveledBox(`${side}BootHeel`, [foot[0] - 0.028, foot[1] - 0.098, foot[2]], [0.072, 0.032, 0.092], soleColor, [[shin, 1]], M.leather, 0.004);
    beveledBox(`${side}BootUpper`, [foot[0] + 0.032, foot[1] - 0.052, foot[2]], [0.165, 0.107, 0.098], look.boots, [[shin, 1]], M.leather, 0.014);
    blob(`${side}BootToe`, false, [foot[0] + 0.125, foot[1] - 0.068, foot[2]], [0.052, 0.034, 0.044], tintHex(look.boots, 0.92), [[shin, 1]], 4, 8, M.leather);
  }

  // ---- Contoured Tactical Gear (beveled SAPI plates, straps, cummerbund, pouches, radio) ----
  if (look.vest !== 'none') {
    const plate = look.vest === 'plate', vestColor = plate ? 0x263b32 : look.vest === 'carrier' ? look.accent : 0x1d1f22;
    const thick = plate ? 0.036 : 0.024, height = plate ? 0.30 : 0.33, width = plate ? 0.25 : 0.27;
    const vestW = [[B.chest, 0.72], [B.pelvis, 0.28]];
    // Angled-top SAPI front & back plates.
    for (const sign of [1, -1]) {
      beveledBox(sign > 0 ? 'vestFront' : 'vestBack', [sign * (0.102 + thick / 2) * g, 1.21, 0], [thick, height, width * g], vestColor, vestW, M.gear, 0.008, plate ? 0.045 : 0.025);
    }
    // Padded shoulder straps connecting front and back plates over clavicles.
    for (const sign of [-1, 1]) {
      beveledBox(`vestStrap_${sign < 0 ? 'L' : 'R'}`, [0, 1.385, sign * 0.095 * g], [0.21 * g, 0.056, 0.056], tintHex(vestColor, 0.9), [[B.chest, 1]], M.gear, 0.006);
      // Side cummerbund straps wrapping ribs.
      beveledBox(`cummerbund_${sign < 0 ? 'L' : 'R'}`, [0, 1.11, sign * 0.144 * g], [0.226 * g, 0.11, 0.052 * g], tintHex(vestColor, 0.85), [[B.chest, 0.55], [B.pelvis, 0.45]], M.gear, 0.004);
    }
    // Front mag pouches + upper admin pouch + radio on non-soft vests.
    if (look.vest !== 'soft') {
      const pouchX = (0.102 + thick + 0.020) * g;
      for (const z of [-0.072, 0, 0.072]) {
        beveledBox('pouch', [pouchX, 1.115, z], [0.038, 0.095, 0.056], look.accent, [[B.chest, 0.45], [B.pelvis, 0.55]], M.gear, 0.006);
        beveledBox('pouchFlap', [pouchX + 0.005, 1.158, z], [0.036, 0.024, 0.058], tintHex(look.accent, 0.82), [[B.chest, 0.45], [B.pelvis, 0.55]], M.gear, 0.004);
      }
      beveledBox('adminPouch', [pouchX - 0.008, 1.255, 0], [0.022, 0.068, 0.14], tintHex(look.accent, 0.92), [[B.chest, 0.85], [B.pelvis, 0.15]], M.gear, 0.004);
      // Shoulder radio + whip antenna on tactical guards.
      if (look.style === 'tactical') {
        beveledBox('radio', [0.045, 1.24, -0.145 * g], [0.042, 0.11, 0.036], 0x1b1d1f, [[B.chest, 1]], M.gear, 0.004);
        tube('antenna', false, [0.045, 1.295, -0.148 * g], [0.035, 1.49, -0.155 * g], [1, 0, 0], 3, 6, () => [0.0035, 0.0035], () => ({ color: 0x151618, mat: M.metal }), () => [[B.chest, 1]], [false, true], [0, 0], M.metal);
      }
    }
  }

  // ---- Headwear: Ops-Core Tactical Helmet / Contoured Cap / Goggles ----
  if (look.headwear === 'helmet') {
    const hColor = look.accent;
    // High-cut tactical helmet shell (open below earline, flared rear nape, thick rim).
    blob('helmet', false, [head[0] - 0.008, head[1] + 0.024, 0], [0.124, 0.108, 0.106],
      n => ({ color: hColor, shade: n[1] < -0.15 ? 0.78 : 1.02, noise: 0.025 }),
      [[B.head, 1]], 7, 12, M.gear,
      (n, p) => {
        const out = [...p];
        // Cut up the front face & ear arch; flare the back nape slightly.
        if (n[1] < 0.05) {
          const cut = n[0] > 0.25 ? 0.042 : Math.abs(n[2]) > 0.72 ? 0.030 : 0.008;
          out[1] = Math.max(out[1], head[1] + cut);
        }
        if (n[0] < -0.4 && n[1] < 0.1) out[0] -= 0.012;
        return out;
      });
    // Metallic NVG front shroud + side ARC rails + chin strap.
    beveledBox('nvgMount', [head[0] + 0.112, head[1] + 0.072, 0], [0.018, 0.042, 0.038], 0x26292d, [[B.head, 1]], M.metal, 0.003);
    for (const sign of [-1, 1]) {
      beveledBox(`helmetRail_${sign < 0 ? 'L' : 'R'}`, [head[0] + 0.01, head[1] + 0.042, sign * 0.104], [0.105, 0.018, 0.012], 0x1d1f21, [[B.head, 1]], M.gear, 0.002);
    }
    // Chin strap wrapping under jaw.
    tube('chinStrap', false, [head[0] + 0.01, head[1] + 0.015, -0.092], [head[0] + 0.04, head[1] - 0.102, 0], [1, 0, 0], 1, 6, () => [0.007, 0.004], () => ({ color: 0x1c1a18, mat: M.leather }), () => [[B.head, 1]], [false, false], [0, 0], M.leather);
    tube('chinStrapR', false, [head[0] + 0.04, head[1] - 0.102, 0], [head[0] + 0.01, head[1] + 0.015, 0.092], [1, 0, 0], 1, 6, () => [0.007, 0.004], () => ({ color: 0x1c1a18, mat: M.leather }), () => [[B.head, 1]], [false, false], [0, 0], M.leather);
  } else if (look.headwear === 'cap') {
    blob('cap', false, [head[0] - 0.005, head[1] + 0.046, 0], [0.112, 0.072, 0.095],
      n => ({ color: look.accent, shade: n[1] < 0 ? 0.80 : 1.0, noise: 0.04 }), [[B.head, 1]], 5, 10, M.fabric);
    // Curved 3-segment cap brim.
    beveledBox('brimCenter', [head[0] + 0.125, head[1] + 0.044, 0], [0.088, 0.009, 0.082], look.accent, [[B.head, 1]], M.fabric, 0.003);
    for (const sign of [-1, 1]) {
      beveledBox(`brimSide_${sign < 0 ? 'L' : 'R'}`, [head[0] + 0.114, head[1] + 0.039, sign * 0.052], [0.076, 0.009, 0.036], tintHex(look.accent, 0.92), [[B.head, 1]], M.fabric, 0.003);
    }
  }

  // Tactical ballistic goggles (worn over eyes on tactical guards).
  if (look.goggles) {
    beveledBox('goggleFrame', [head[0] + 0.092, head[1] + 0.015, 0], [0.024, 0.040, 0.124], 0x1a1c1e, [[B.head, 1]], M.gear, 0.004);
    beveledBox('goggleLens', [head[0] + 0.102, head[1] + 0.015, 0], [0.008, 0.030, 0.112], 0x101820, [[B.head, 1]], M.metal, 0.002);
  }

  // ---- Tactical Belt, Metallic Buckle & Side Holster/Pouch ----
  beveledBox('belt', [0, waist, 0], [0.205 * g, 0.044, 0.285 * g], 0x1a1714, [[B.pelvis, 1]], M.leather, 0.005);
  beveledBox('beltBuckle', [0.106 * g, waist, 0], [0.014, 0.048, 0.056], 0x5c6066, [[B.pelvis, 1]], M.metal, 0.003);
  beveledBox('hipPouch', [-0.01, waist - 0.01, -0.155 * g], [0.075, 0.095, 0.038], look.accent, [[B.pelvis, 1]], M.gear, 0.006);

  return finalize();
}

// Moves rest-space body vertices into a pose on the CPU, the same sum the GPU skinning does.
export function poseBody(body, pose) {
  const rest = restFrames(), now = boneFrames(pose), out = new Array(body.positions.length);
  for (let v = 0; v < body.positions.length / 3; v++) {
    const p = body.positions.slice(v * 3, v * 3 + 3), sum = [0, 0, 0];
    for (let k = 0; k < 4; k++) {
      const w = body.skinWeight[v * 4 + k]; if (!w) continue;
      const bone = body.skinIndex[v * 4 + k], moved = carry(p, rest[bone], now[bone]);
      sum[0] += moved[0] * w; sum[1] += moved[1] * w; sum[2] += moved[2] * w;
    }
    out[v * 3] = sum[0]; out[v * 3 + 1] = sum[1]; out[v * 3 + 2] = sum[2];
  }
  return out;
}
