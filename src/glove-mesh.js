// One closed surface from the wrist through the palm, webs and five tips.
// Positions are in the item's bind pose, in metres. Panel coordinates split
// at the stitching, but the normals and skin weights stay shared there.
import { Vector3 } from 'three';
import { panelKinds } from './glove-surface.js';

const vec = p => new Vector3(...p);
const wrap = (i, n) => (i + n) % n;
const tau = Math.PI * 2;
const vertex = (p, bone = 0, next = 0, weight = 0) => ({
  p, bone, next, weight, normal: new Vector3(), average: new Vector3(), count: 0,
});

function digitLoops(part, palm) {
  const thumb = part.panel === 'thumb', n = part.sides, path = part.path;
  const first = 1 + part.digit * 3, points = path.map(s => vec(s.p));
  const loops = [], across = vec(part.side), out = vec(palm.out);
  const addRing = (origin, tangent, a, b, bone, next, weight, u) => {
    // Transport the section through the thumb bend to avoid a sudden twist.
    if (!thumb) across.set(...part.side);
    across.addScaledVector(tangent, -across.dot(tangent)).normalize();
    const depth = new Vector3().crossVectors(tangent, across);
    const ring = [];
    for (let k = 0; k < n; k++) {
      const t = tau * k / n, c = Math.cos(t), s = Math.sin(t);
      // Flatten the contact pad, arch the nail side, and widen the distal
      // pulp just behind the tip. The knuckle has a slight dorsal ridge.
      const inside = depth.dot(out) * s < 0;
      const pad = Math.exp(-((u - 0.86) ** 2) * 130);
      const joint = Math.exp(-((u - 0.45) ** 2) * 180);
      const x = a * c * (1 + 0.09 * s * s + 0.05 * pad);
      const y = b * s * (1 + (inside ? 0.23 * c * c + 0.06 * pad : 0.09 * joint));
      const p = origin.clone().addScaledVector(across, x).addScaledVector(depth, y);
      ring.push(vertex(p, bone, next, weight));
    }
    loops.push(ring);
  };
  for (let i = 0; i < points.length; i++) {
    const tangent = i === 0 && !thumb ? vec(palm.round) :
      points[Math.min(i + 1, points.length - 1)].clone().sub(points[Math.max(0, i - 1)]).normalize();
    // Blend on both sides of each joint. The thumb's first long segment
    // extends from its root in the palm to the prominent basal knuckle.
    const fromTip = points.length - 1 - i;
    let influence;
    if (thumb) influence = fromTip > 4 ? 1 : 3 - fromTip / 2 + 0.5;
    else influence = [0.25, 1, 1.26, 1.74, 2, 2, 2.26, 2.74, 3, 3][i];
    const j = Math.min(3, Math.floor(influence));
    const [a, b] = path[i].r;
    addRing(points[i], tangent, a, b, j ? first + j - 1 : 0, first + Math.min(2, j),
      j === 3 ? 0 : influence - j, i / (points.length + 1));
    if (i === points.length - 1) {
      for (const angle of [0.59, 1.12]) {
        const centre = points[i].clone().addScaledVector(tangent, Math.min(a, b) * Math.sin(angle));
        addRing(centre, tangent, a * Math.cos(angle), b * Math.cos(angle), first + 2, 0, 0, 1);
      }
      loops.push([vertex(points[i].clone().addScaledVector(tangent, Math.min(a, b)), first + 2)]);
    }
  }
  return loops;
}

// Adjacent bases share two edges. Walk the remaining perimeter once, from
// the index side across the four knuckles and back along the opposite face.
function knuckles(fingers, forward) {
  const bases = fingers.map(loops => loops[0]);
  for (let i = 1; i < 4; i++) for (let j = -1; j <= 1; j++) {
    const left = bases[i - 1][6 - j], right = bases[i][wrap(j, 12)];
    const p = left.p.clone().lerp(right.p, 0.5).addScaledVector(forward, j === 0 ? 0.011 : 0.006);
    bases[i - 1][6 - j] = bases[i][wrap(j, 12)] = vertex(p);
  }
  const edge = [];
  for (let i = 0; i < 4; i++) edge.push(...bases[i].slice(i ? 1 : 0, 5));
  edge.push(...bases[3].slice(5, 7));
  for (let i = 3; i >= 0; i--) edge.push(...bases[i].slice(7, i === 0 ? 12 : 11));
  return edge;
}

// Form the heel, the hollow of the palm, the ball under the thumb and the
// four low ridges over the metacarpals. The last row is the actual knuckles.
function palmLoops(palm, edge) {
  const points = palm.path.map(s => vec(s.p)), out = vec(palm.out);
  const loops = [edge];
  for (let i = 1; i < points.length; i++) {
    const tangent = points[i - 1].clone().sub(points[Math.min(i + 1, points.length - 1)]).normalize();
    const across = vec(palm.side);
    across.addScaledVector(tangent, -across.dot(tangent)).normalize();
    const depth = tangent.cross(across), [a, b] = palm.path[i].r;
    const row = edge.map((v, k) => {
      const t = k * tau / edge.length, s = Math.sin(t), c = Math.cos(t);
      const x = a * c * (1 + 0.15 * s * s);
      const inside = s * depth.dot(out) < 0;
      const arch = inside ? 0.0035 - 0.009 * c ** 2 - 0.005 * Math.max(0, c) :
        0.0013 * Math.cos(x * 305 - 3.1) * (1 - i / 5);
      const y = s * (b * (1 + 0.32 * c * c) + (inside ? -arch : arch) * Math.sin(i * Math.PI / 5));
      const p = points[i].clone().addScaledVector(across, x).addScaledVector(depth, y);
      if (i === 1) p.lerp(v.p.clone().addScaledVector(vec(palm.round), -0.015), 0.36);
      return vertex(p);
    });
    loops.push(row);
  }
  return loops;
}


// Cut a 5 by 3 opening on the index side facing into the grip. Match its
// sixteen edges to the thumb by the rotation with the shortest joins.
function thumbSocket(palm, rows, thumb) {
  const n = rows[0].length;
  const inward = vec(palm.round).cross(vec(palm.side)).dot(vec(palm.out)) < 0;
  // On a horizontal fore-end the thumb exits through the palm face. On
  // a vertical handle it leaves much closer to the index edge.
  const toward = vec(palm.digits[4].path[2].p).sub(vec(palm.path[2].p));
  const angle = Math.atan2(-toward.dot(vec(palm.out)), toward.dot(vec(palm.side)));
  const shift = Math.max(0, Math.min(5, Math.round(angle * n / tau - 2.5)));
  const start = inward ? shift : n - 5 - shift;
  const at = (i, k) => rows[i][(start + k) % n];
  const rim = [];
  for (let k = 0; k < 5; k++) rim.push(at(4, k));
  for (let i = 4; i > 1; i--) rim.push(at(i, 5));
  for (let k = 5; k > 0; k--) rim.push(at(1, k));
  for (let i = 1; i < 4; i++) rim.push(at(i, 0));
  const score = offset => thumb[2].reduce((sum, v, k) => sum + v.p.distanceToSquared(rim[(k + offset) % rim.length].p), 0);
  let offset = 0;
  for (let k = 1; k < rim.length; k++) if (score(k) < score(offset)) offset = k;
  thumb[0] = rim.map((_, k) => rim[(k + offset) % rim.length]);
  // Form the thenar pad and the flexible web, easing out of the socket.
  const middle = thumb[0].reduce((p, v) => p.add(v.p), new Vector3()).multiplyScalar(1 / rim.length);
  const axis = vec(palm.digits[4].path[4].p).sub(middle).normalize();
  const lift = middle.clone().sub(vec(palm.path[2].p)).normalize();
  thumb[1].forEach((v, k) => {
    const root = thumb[0][k];
    const target = thumb[3][k].p;
    // Leave the heel tangentially before turning towards the distal joint.
    const arc = root.p.clone().lerp(target, 0.34).addScaledVector(lift, 0.004);
    v.p.copy(arc);
    const next = thumb[2][k].p;
    next.lerp(arc.clone().lerp(target, 0.55), 0.58);
    const along = next.clone().sub(arc).dot(axis);
    if (along < 0.004) next.addScaledVector(axis, 0.004 - along);
    v.weight = 0.65; v.bone = 0; v.next = 13;
    root.next = 13; root.weight = 0.18;
  });
  return (i, k) => i >= 1 && i < 4 && k >= start && k < start + 5;
}

// A tight grip can crowd the inner rings of a finger into each other.
// Relax the offending folds while leaving tips and contact pads in place.
// Compute normals on shared points before splitting them at the UV seams.
function smoothCreases(corners) {
  const points = new Set(corners), a = new Vector3(), b = new Vector3();
  for (let pass = 0; pass <= 5; pass++) {
    for (const v of points) {
      v.average.setScalar(0); v.normal.setScalar(0); v.count = 0;
    }
    for (let i = 0; i < corners.length; i += 3) {
      const u = corners[i], v = corners[i + 1], w = corners[i + 2];
      const normal = a.subVectors(v.p, u.p).cross(b.subVectors(w.p, u.p)).normalize();
      u.normal.add(normal); v.normal.add(normal); w.normal.add(normal);
      // Each directed edge appears once, in both directions.
      u.average.add(v.p); v.average.add(w.p); w.average.add(u.p);
      u.count++; v.count++; w.count++;
    }
    for (const v of points) v.normal.normalize();
    if (pass === 5) break;
    const folds = new Set();
    for (let i = 0; i < corners.length; i += 3) {
      const u = corners[i], v = corners[i + 1], w = corners[i + 2];
      const n = a.subVectors(v.p, u.p).cross(b.subVectors(w.p, u.p)).normalize();
      if (n.dot(u.normal) + n.dot(v.normal) + n.dot(w.normal) < 1.2) {
        folds.add(u); folds.add(v); folds.add(w);
      }
    }
    if (!folds.size) break;
    for (const v of folds) v.p.lerp(v.average.divideScalar(v.count), 0.54);
  }
}

export function gloveShape(palm) {
  const digits = palm.digits.map(part => digitLoops(part, palm));
  const rows = palmLoops(palm, knuckles(digits.slice(0, 4), vec(palm.round)));
  const socket = thumbSocket(palm, rows, digits[4]);
  const corners = [], tailoring = [];
  function face(a, b, c, panel, digit) {
    for (const [point, x, y] of [a, b, c]) {
      corners.push(point);
      tailoring.push(x, y, panel, panel === panelKinds.palm ? +(point.next === 13) : digit);
    }
  }
  function band(a, b, y0, y1, panel, digit, omit) {
    const n = Math.max(a.length, b.length);
    for (let k = 0; k < n; k++) {
      if (omit?.(k)) continue;
      const p = [a[k % a.length], k / n, y0], q = [a[(k + 1) % a.length], (k + 1) / n, y0];
      const r = [b[(k + 1) % b.length], (k + 1) / n, y1], s = [b[k % b.length], k / n, y1];
      if (a.length > 1) face(p, q, r, panel, digit);
      if (b.length > 1) face(p, r, s, panel, digit);
    }
  }
  digits.forEach((loops, i) => {
    const kind = i === 4 ? panelKinds.thumb : panelKinds.finger;
    const y = i === 4 ? loops.map((_, j) => j / (loops.length - 1)) :
      [0, 0.31, 0.405, 0.47, 0.54, 0.585, 0.65, 0.715, 0.78, 0.89, 0.95, 0.985, 1];
    for (let j = 1; j < loops.length; j++) band(loops[j - 1], loops[j], y[j - 1], y[j], kind, i);
  });
  for (let i = 0; i < rows.length - 1; i++) {
    band(rows[i + 1], rows[i], (i + 1) / 5, i / 5, panelKinds.palm, 0, k => socket(i, k));
  }
  band([vertex(vec(palm.path.at(-1).p))], rows.at(-1), 1, 1, panelKinds.palm, 0);
  smoothCreases(corners);
  const positions = [], normals = [], indices = [], weights = [];
  for (const point of corners) {
    positions.push(point.p.x, point.p.y, point.p.z);
    const n = point.normal;
    normals.push(n.x, n.y, n.z);
    indices.push(point.bone, point.next, 0, 0);
    weights.push(1 - point.weight, point.weight, 0, 0);
  }
  return { positions, normals, tailoring, indices, weights, edges: new Array(corners.length / 3).fill(0) };
}
