// Turns firearm parts (src/weapon-parts.js) into merged geometry: one per moving group, so a
// whole gun with hands is a handful of draw calls. Colour and finish travel per vertex.
import * as THREE from 'three';
import { weaponPanels, weaponShader, weaponTexture } from './weapon-surface.js';
import { gloveTextures } from './glove-textures.js';
import { gloveShape } from './glove-mesh.js';
import { finishes } from './weapon-parts.js';
import { panelKinds, gloveShader } from './glove-surface.js';

const scratch = new THREE.Color();

// Each builder returns { positions, edges } as loose triangles, where `edges` marks the worn
// (chamfer) triangles, or adds `normals` when it knows them.
function boxShape({ size, bevel }, rough) {
  const [w, h, l] = size.map(v => v / 2), b = rough ? 0 : Math.min(bevel ?? 0, w * 0.45, h * 0.45, l * 0.45);
  const positions = [], edges = [];
  const quad = (p, q, r, s, edge) => { positions.push(...p, ...q, ...r, ...p, ...r, ...s); edges.push(edge, edge); };
  const at = (axis, side, u, v) => { const p = [0, 0, 0], i = (axis + 1) % 3, j = (axis + 2) % 3; p[axis] = side; p[i] = u; p[j] = v; return p; };
  const half = [w, h, l];
  for (let axis = 0; axis < 3; axis++) for (const s of [-1, 1]) {
    const i = (axis + 1) % 3, j = (axis + 2) % 3, u = (half[i] - b) * s, v = half[j] - b;
    quad(at(axis, half[axis] * s, -u, -v), at(axis, half[axis] * s, u, -v), at(axis, half[axis] * s, u, v), at(axis, half[axis] * s, -u, v), 0);
    if (!b) continue;
    // The chamfer between this face and the next axis's face, on both of its sides.
    for (const t of [-1, 1]) {
      const a = p => { const q = [0, 0, 0]; q[axis] = p[0]; q[i] = p[1]; q[j] = p[2]; return q; };
      const [p, q, r, o] = [[half[axis] * s, (half[i] - b) * t, -v], [(half[axis] - b) * s, half[i] * t, -v], [(half[axis] - b) * s, half[i] * t, v], [half[axis] * s, (half[i] - b) * t, v]].map(a);
      if (s * t > 0) quad(p, q, r, o, 1); else quad(o, r, q, p, 1);
    }
  }
  if (b) for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    const p = [w * x, (h - b) * y, (l - b) * z], q = [(w - b) * x, h * y, (l - b) * z], r = [(w - b) * x, (h - b) * y, l * z];
    positions.push(...(x * y * z > 0 ? [...p, ...q, ...r] : [...p, ...r, ...q])); edges.push(1);
  }
  return { positions, edges };
}

function latheShape(points, sides) {
  const positions = [], edges = [];
  const ring = (z, r, k) => { const a = (k + 0.5) / sides * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r, z]; };
  // Outward faces depend on whether the outline runs forwards or back; what it encloses says which.
  let area = 0; for (let i = 1; i < points.length; i++) area -= (points[i][0] - points[i - 1][0]) * (points[i][1] + points[i - 1][1]);
  if (points.length === 2 && !points[1][1]) area = -area;   // a lone disc is a dish: it faces away from its centre
  for (let i = 0; i < points.length - 1; i++) {
    const [z0, r0] = points[i], [z1, r1] = points[i + 1], short = Math.hypot(z1 - z0, r1 - r0) < 0.0025 && Math.abs(z1 - z0) > 1e-5 && Math.abs(r1 - r0) > 1e-5;
    for (let k = 0; k < sides; k++) {
      const a = ring(z0, r0, k), b = ring(z1, r1, k), c = ring(z1, r1, k + 1), d = ring(z0, r0, k + 1);
      const face = (p, q, r) => { positions.push(...(area < 0 ? [...p, ...q, ...r] : [...p, ...r, ...q])); edges.push(+short); };
      if (r1 > 1e-7) face(a, c, b); if (r0 > 1e-7) face(a, d, c);
    }
  }
  return { positions, edges };
}

function profileShape({ outline, holes, depth, axis, bevel, steps }, rough) {
  const flip = axis === 'x' ? -1 : 1, to = points => points.map(([a, b]) => new THREE.Vector2(a * flip, b));
  const shape = new THREE.Shape(to(outline)); shape.holes = holes.map(h => new THREE.Path(to(h)));
  const b = rough ? 0 : Math.min(bevel, depth * 0.45);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: rough ? 1 : steps, curveSegments: 1, steps: 1 });
  const source = geometry.index ? geometry.toNonIndexed() : geometry, from = source.attributes.position.array, positions = new Array(from.length), edges = [];
  for (let i = 0; i < from.length; i += 3) {
    // The shape is drawn in the XY plane and pushed along Z; turn that onto the gun's axes.
    const u = from[i], v = from[i + 1], w = from[i + 2] + b - depth / 2;
    const p = axis === 'x' ? [w, v, -u] : axis === 'z' ? [u, v, w] : [v, w, u];
    positions[i] = p[0]; positions[i + 1] = p[1]; positions[i + 2] = p[2];
  }
  const along = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
  for (let i = 0; i < positions.length; i += 9) { const n = Math.abs(faceNormal(positions, i)[along]); edges.push(steps === 1 && n > 0.2 && n < 0.95 ? 1 : 0); }
  return { positions, edges };
}

// Rounded sections along a path, with domed ends. `square` above 2 flattens the sides.
function sweepShape({ path, side, sides, panel, digit, square = 2, folds = 0, flat = false }, rough) {
  const count = rough ? 6 : sides, rings = [], tangent = new THREE.Vector3(), across = new THREE.Vector3(), thick = new THREE.Vector3();
  let points = path.map(s => new THREE.Vector3(...s.p)), radii = path.map(s => s.r), run = 0;
  const spacing = panel === 'sleeve' ? 0.018 : 0.014;
  if (folds && !rough) {
    // Cloth needs more rings than the path has, to carry its creases.
    const p = [points[0]], r = [radii[0]];
    for (let i = 1; i < points.length; i++) { const n = Math.max(1, Math.round(points[i].distanceTo(points[i - 1]) / spacing)); for (let k = 1; k <= n; k++) { p.push(points[i - 1].clone().lerp(points[i], k / n)); r.push(radii[i].map((v, j) => radii[i - 1][j] + (v - radii[i - 1][j]) * k / n)); } }
    points = p; radii = r;
  }
  const distances = [];
  const ring = (centre, a, b, crease = 0, offset = 0) => {
    distances.push(run + offset);
    const out = [], e = 2 / square;
    for (let k = 0; k < count; k++) {
      const t = k / count * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      // Two sets of slanting creases that fade in and out around the arm.
      const grow = crease && crease * (Math.sin(run * (panel ? 121 : 190) + Math.sin(t + 0.6) * 2.2) * (0.55 + 0.45 * Math.sin(2 * t + run * 23)) + 0.5 * Math.sin(run * 105 - 2 * t));
      out.push(centre.clone().addScaledVector(across, Math.sign(c) * Math.abs(c) ** e * (a + grow)).addScaledVector(thick, Math.sign(s) * Math.abs(s) ** e * (b + grow)));
    }
    rings.push(out);
  };
  points.forEach((p, i) => {
    tangent.subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
    across.set(...side).addScaledVector(tangent, -tangent.dot(across)).normalize(); thick.crossVectors(tangent, across);
    if (i) run += p.distanceTo(points[i - 1]);
    const [a, b] = radii[i], dome = Math.min(a, b);
    const cap = (scale, sign) => {
      const offset = sign * dome * Math.sqrt(1 - scale * scale);
      ring(p.clone().addScaledVector(tangent, offset), a * scale, b * scale, 0, offset);
    };
    if (i === 0 && !flat) for (const t of rough || panel === 'finger' ? [0.7] : [0.2, 0.62]) cap(t, -1);
    ring(p, a, b, folds);
    if (i === points.length - 1 && !flat) for (const t of rough ? [0.7] : panel ? [0.81, 0.38] : [0.62, 0.2]) cap(t, 1);
  });
  // Carry continuous coordinates around each panel, duplicating the seam at
  // one full turn. Length is normalised on the glove and in mm on the sleeve.
  const positions = [], tailoring = [], end = rings.length - 1;
  const kind = panelKinds[panel];
  const vertex = (i, k) => {
    const v = rings[i][k % count];
    positions.push(v.x, v.y, v.z);
    if (!kind) return;
    const length = distances[i] - distances[0];
    const y = panel === 'sleeve' ? length * 1000 : length / (distances[end] - distances[0]);
    tailoring.push(k / count, y, kind, digit ?? 0);
  };
  for (let i = 0; i < end; i++) for (let k = 0; k < count; k++) {
    vertex(i, k); vertex(i, k + 1); vertex(i + 1, k + 1);
    vertex(i, k); vertex(i + 1, k + 1); vertex(i + 1, k);
  }
  for (let k = 1; k < count - 1; k++) {
    vertex(0, 0); vertex(0, k + 1); vertex(0, k);
    vertex(end, 0); vertex(end, k); vertex(end, k + 1);
  }
  return { positions, tailoring, edges: new Array(positions.length / 9).fill(0), smooth: flat ? 0.3 : -0.2 };
}

function faceNormal(p, i) {
  const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
  const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l, l];
}
// Smooth normals across shallow joins, sharp ones across steeper edges (`limit` is a cosine).
function crease(positions, limit) {
  const corners = new Map(), faces = [], normals = new Float32Array(positions.length), keys = new Array(positions.length / 3);
  for (let i = 0; i < positions.length; i += 9) {
    const n = faceNormal(positions, i); faces.push(n);
    for (let k = 0; k < 3; k++) {
      const j = i + k * 3, key = (Math.round(positions[j] * 4e4) + 65536) * 17179869184 + (Math.round(positions[j + 1] * 4e4) + 65536) * 131072 + Math.round(positions[j + 2] * 4e4) + 65536;
      keys[j / 3] = key; const list = corners.get(key); if (list) list.push(i / 9); else corners.set(key, [i / 9]);
    }
  }
  for (let v = 0; v < keys.length; v++) {
    const own = faces[Math.floor(v / 3)]; let x = 0, y = 0, z = 0;
    for (const f of corners.get(keys[v])) { const n = faces[f]; if (n[0] * own[0] + n[1] * own[1] + n[2] * own[2] >= limit) { x += n[0] * n[3]; y += n[1] * n[3]; z += n[2] * n[3]; } }
    const l = Math.hypot(x, y, z) || 1; normals[v * 3] = x / l; normals[v * 3 + 1] = y / l; normals[v * 3 + 2] = z / l;
  }
  return normals;
}

const shapeOf = (part, rough) => {
  if (part.shape === 'box') return boxShape(part, rough);
  if (part.shape === 'cylinder') { const r = part.radius, l = part.length / 2, b = rough || r < 0.0068 ? 0 : Math.min(0.0008, r * 0.25, l * 0.4); return latheShape(b ? [[-l, 0], [-l, r - b], [-l + b, r], [l - b, r], [l, r - b], [l, 0]] : [[-l, 0], [-l, r], [l, r], [l, 0]], rough ? 8 : part.sides ?? Math.max(8, Math.min(20, Math.round(8 + r * 700)))); }
  if (part.shape === 'turned') return latheShape(part.outline, rough ? 8 : part.sides);
  if (part.shape === 'profile') return profileShape(part, rough);
  return sweepShape(part, rough);
};

// Joins parts into one geometry in the weapon's frame. `rough` leaves out bevels and small
// facets, for guns seen in other people's hands. `paint: false` leaves out colour and finish.
export function buildParts(parts, { rough = false, paint = true, skin = false, fixedBone = 0, arm } = {}) {
  const positions = [], normals = [], colors = [], finish = [], tailoring = [];
  const indices = [], weights = [];
  let emptyCount;
  const joined = new Set();
  // Preview meshes can contain both hands. Only sew complete groups, so
  // isolated part measurements still work for individual finger guides.
  if (!rough) for (const p of parts) {
    if (p.panel !== 'palm' || p.digits.length !== 5 || !p.digits.every(d => parts.includes(d))) continue;
    joined.add(p);
    for (const digit of p.digits) joined.add(digit);
  }
  const euler = new THREE.Euler(), matrix = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const part of parts) {
    if (joined.has(part) && part.panel !== 'palm') continue;
    // The optional cartridge is last so a draw range can hide it without
    // another mesh, material or draw call.
    if (part.loaded && emptyCount === undefined) emptyCount = positions.length / 3;
    const shape = joined.has(part) ? gloveShape(part) : shapeOf(part, rough);
    const normal = shape.normals ?? crease(shape.positions, shape.smooth ?? 0.8);
    matrix.makeRotationFromEuler(euler.set(...(part.rotation ?? [0, 0, 0]))).setPosition(...part.position);
    for (let i = 0; i < shape.positions.length; i += 3) {
      v.set(shape.positions[i], shape.positions[i + 1], shape.positions[i + 2]).applyMatrix4(matrix); positions.push(v.x, v.y, v.z);
      v.set(normal[i], normal[i + 1], normal[i + 2]).transformDirection(matrix); normals.push(v.x, v.y, v.z);
    }
    if (skin) {
      if (shape.indices) {
        indices.push(...shape.indices); weights.push(...shape.weights);
      } else if (arm && ['strap','cuff','sleeve'].includes(part.panel)) {
        // Keep the cuff rigid. Only the cloth beyond it stretches toward the
        // elbow, along the axis of the sleeve in its original pose.
        const start = positions.length-shape.positions.length;
        for (let i=start;i<positions.length;i+=3) {
          const along = v.fromArray(positions,i).sub(arm.start).dot(arm.axis);
          const t = part.panel==='sleeve' ? THREE.MathUtils.clamp(along/arm.length,0,1) : 0;
          indices.push(arm.index,arm.index+1,0,0);
          weights.push(1-t,t,0,0);
        }
      } else {
        // A moving wrist can share a draw with a fixed receiver.
        const bone = part.firearm ? fixedBone : 0;
        for (let i = 0; i < shape.positions.length; i += 3) {
          indices.push(bone, 0, 0, 0); weights.push(1, 0, 0, 0);
        }
      }
    }
    if (!paint) continue;
    const rigid = part.firearm && !rough;
    if (rigid) weaponPanels(tailoring, part, shape);
    else if (shape.tailoring?.length) tailoring.push(...shape.tailoring);
    else for (let i = 0; i < shape.positions.length; i += 3) tailoring.push(0, 0, 0, 0);
    const [rough0, metal] = finishes[part.finish] ?? finishes.metal, { r, g, b } = scratch.set(part.color);
    // Keep simple edge wear on props. Firearms vary it per pixel.
    const worn = metal > 0 ? 1.9 : 1.35, add = metal > 0 ? 0.012 : 0.004;
    for (const edge of shape.edges) for (let k = 0; k < 3; k++) {
      if (edge && !rigid) { colors.push(Math.min(1, r * worn + add), Math.min(1, g * worn + add), Math.min(1, b * worn + add)); finish.push(rough0 * 0.8, metal); }
      else { colors.push(r, g, b); finish.push(rough0, metal); }
    }
  }
  const geometry = new THREE.BufferGeometry();
  if (emptyCount !== undefined) geometry.userData.emptyCount = emptyCount;
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  if (paint) { geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); geometry.setAttribute('finish', new THREE.Float32BufferAttribute(finish, 2)); }
  if (paint) geometry.setAttribute('tailoring', new THREE.Float32BufferAttribute(tailoring, 4));
  if (skin) {
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  }
  return geometry;
}

// The one material every first-person gun and hand shares. `prepare` adds the scene's own
// lighting patch first (POLISH_PLAN, rendering convention 1); this one then wraps it.
export function createWeaponMaterial(prepare = material => material) {
  const material = prepare(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }));
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey?.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previous?.call(material, shader, renderer);
    const maps = gloveTextures();
    shader.uniforms.weaponFinish = { value: weaponTexture() };
    shader.uniforms.gloveCloth = { value: maps.cloth };
    shader.uniforms.gloveLeather = { value: maps.leather };
    shader.vertexShader = 'attribute vec4 tailoring; varying vec4 vPanel; attribute vec2 finish; varying vec2 vFinish; varying vec3 vGrain;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish; vGrain = position; vPanel = tailoring;');
    // The same shader draws firearm finishes, glove panels and ordinary props.
    shader.fragmentShader = `varying vec4 vPanel; varying vec2 vFinish; varying vec3 vGrain;
      float grainHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float grainNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(grainHash(i), grainHash(i + vec3(1, 0, 0)), f.x), mix(grainHash(i + vec3(0, 1, 0)), grainHash(i + vec3(1, 1, 0)), f.x), f.y),
          mix(mix(grainHash(i + vec3(0, 0, 1)), grainHash(i + vec3(1, 0, 1)), f.x), mix(grainHash(i + vec3(0, 1, 1)), grainHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
      ${weaponShader}
      ${gloveShader}` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float surfaceRough = vFinish.x, surfaceHeight = 0.0, surfaceMetal = vFinish.y;
        if (vPanel.z < -0.5) weaponSurface(vViewPosition, diffuseColor.rgb, surfaceRough, surfaceHeight, surfaceMetal);
        else {
          float cloth = step(0.84, vFinish.x) * step(vFinish.y, 0.01);
          float grain = grainNoise(vGrain * 420.0 + 40.0) * 0.6 + grainNoise(vGrain * 95.0 + 9.0) * 0.4 - 0.5;
          if (vPanel.z > 0.5) diffuseColor.rgb *= gloveSurface(vPanel, grain, surfaceRough, surfaceHeight);
          else diffuseColor.rgb *= 1.0 + grain * mix(0.16, 0.42, cloth);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= surfaceRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (vPanel.z > 0.5) {
          normal = gloveNormal(-vViewPosition, normal, surfaceHeight);
          // Preserve the relief in rooms where the light field is scalar.
          diffuseColor.rgb *= 0.76 + 0.44 * dot(normal, vec3(-0.32, 0.88, 0.34));
        } else if (vPanel.z < -0.5) {
          normal = gloveNormal(-vViewPosition, normal, surfaceHeight);
          // A broad sky reflection modulated by scene light. Narrower
          // highlights on polished edges keep the silhouette legible indoors.
          vec3 reflected = reflect(-normalize(vViewPosition), normal);
          float sky = smoothstep(-0.55, 0.95, reflected.y);
          float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
          float sheen = (0.12 + 0.82 * sky + 0.60 * rim) * surfaceMetal * (1.0 - surfaceRough);
          diffuseColor.rgb *= 0.77 + 0.32 * normal.y + 0.28 * sky;
          diffuseColor.rgb += vec3(0.23,0.26,0.29) * sheen;
        }`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= surfaceMetal;')
      // Indoors, metal keeps more of its reflections than polymer (src/scene-lighting.js).
      .replace('mix(1.0,indoorSpecular,indoor)', 'mix(1.0,vPanel.z > 0.5 ? 0.36 : mix(0.12,0.6,vFinish.y),indoor)');
  };
  material.customProgramCacheKey = () => `${previousKey ? previousKey() : ''}-weapon`;
  return material;
}
