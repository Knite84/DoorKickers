import * as THREE from 'three';
import { bodySegments, guardPose, guardWeaponPose } from './npc-body.js';
import { boneFrames, restFrames, buildBody, guardLook, palmsRaised } from './npc-shape.js';
import { guardRegions, finishGuardMaterial } from './npc-surface.js';
import { modelFor } from './weapon-models.js';
import { buildParts } from './weapon-mesh.js';

// ---- Procedural PBR Material Palette (cached once, shared by all guards) --------

let sharedBodyMaterials = null;

function hash2d(x, y, seed) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function makeProceduralMaps(kind, size = 256) {
  if (typeof document === 'undefined') return { bumpMap: null, roughnessMap: null };
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  bumpCanvas.width = roughCanvas.width = size;
  bumpCanvas.height = roughCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      let bump = 128, rough = 200;

      if (kind === 'fabric') {
        // Ripstop weave + subtle diagonal twill + soft cloth fold breakup.
        const warp = (x % 4 === 0) ? 14 : -4;
        const weft = (y % 4 === 0) ? 14 : -4;
        const ripstop = (x % 16 === 0 || y % 16 === 0) ? 22 : 0;
        const grain = (hash2d(x, y, 1) - 0.5) * 24;
        const crease = Math.sin(x * 0.05 + Math.sin(y * 0.07) * 2.2) * 16;
        bump = 128 + warp + weft + ripstop + grain + crease;
        rough = 228 + (hash2d(x >> 1, y >> 1, 2) - 0.5) * 28 - ripstop * 0.5;
      } else if (kind === 'gear') {
        // Ballistic nylon / Cordura weave + matte polymer speckle.
        const weave = ((x ^ y) & 2) ? 18 : -14;
        const grit = (hash2d(x, y, 3) - 0.5) * 40;
        bump = 128 + weave + grit;
        rough = 162 + (hash2d(x >> 1, y >> 1, 4) - 0.5) * 44;
      } else if (kind === 'skin') {
        // Fine organic micro-pore variation.
        const pore = (hash2d(x, y, 5) - 0.5) * 16 + (hash2d(x >> 1, y >> 1, 6) - 0.5) * 14;
        bump = 128 + pore;
        rough = 178 + (hash2d(x >> 2, y >> 2, 7) - 0.5) * 26;
      } else if (kind === 'leather') {
        // Pebbled leather grain with subtle worn sheen variation.
        const pebble = Math.sin(x * 0.35 + hash2d(x >> 2, y >> 2, 8) * 6.28) * 18 + (hash2d(x, y, 9) - 0.5) * 22;
        bump = 128 + pebble;
        rough = 142 + (hash2d(x >> 2, y >> 2, 10) - 0.5) * 48;
      } else {
        // Brushed / anodized gunmetal hardware.
        const brush = (hash2d(x >> 2, y, 11) - 0.5) * 26;
        bump = 128 + brush;
        rough = 90 + (hash2d(x >> 1, y, 12) - 0.5) * 32;
      }

      const bVal = Math.max(0, Math.min(255, Math.round(bump)));
      const rVal = Math.max(0, Math.min(255, Math.round(rough)));
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bVal; bImg.data[idx + 3] = 255;
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rVal; rImg.data[idx + 3] = 255;
    }
  }
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const setup = (canvas, repeat) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };
  const repeat = kind === 'fabric' ? 3 : kind === 'gear' ? 4 : 2;
  return { bumpMap: setup(bumpCanvas, repeat), roughnessMap: setup(roughCanvas, repeat) };
}

export function getGuardBodyMaterials() {
  if (sharedBodyMaterials) return sharedBodyMaterials;
  const specs = [
    { kind: 'fabric', roughness: 0.94, metalness: 0.0, bumpScale: 0.008, envMapIntensity: 0.65 },
    { kind: 'gear', roughness: 0.68, metalness: 0.06, bumpScale: 0.011, envMapIntensity: 0.9 },
    { kind: 'skin', roughness: 0.58, metalness: 0.0, bumpScale: 0.003, envMapIntensity: 0.75 },
    { kind: 'leather', roughness: 0.46, metalness: 0.05, bumpScale: 0.006, envMapIntensity: 1.0 },
    { kind: 'metal', roughness: 0.34, metalness: 0.82, bumpScale: 0.004, envMapIntensity: 1.25 },
  ];
  sharedBodyMaterials = specs.map(({ kind, roughness, metalness, bumpScale, envMapIntensity }) => {
    const { bumpMap, roughnessMap } = makeProceduralMaps(kind);
    return new THREE.MeshStandardMaterial({
      vertexColors: true,
      // Three multiplies roughness by the map. Its pixels already encode
      // the finish, so use the scalar only when there is no texture.
      roughness: roughnessMap ? 1 : roughness,
      metalness,
      bumpMap,
      bumpScale,
      roughnessMap,
      envMapIntensity,
    });
  });
  return sharedBodyMaterials;
}

// A first-person gun without hands or suppressor, in low detail: one mesh per main
// colour. Every guard with the same model shares the geometry.
const sidearms = new Map();
function gunPieces(model) {
  if (sidearms.has(model)) return sidearms.get(model);
  const byColor = new Map();
  for (const part of model.parts) if (!part.role) byColor.set(part.color, [...byColor.get(part.color) ?? [], part]);
  const pieces = [...byColor].map(([color, parts]) => ({ color, geometry: buildParts(parts, { rough: true, paint: false }) }));
  sidearms.set(model, pieces); return pieces;
}

// ---- Guard Visual --------------------------------------------------------------

// A guard as drawn. The simulation's 16 joints (npc-body.js) drive everything.
//   body: 'skinned'  -> multi-material procedural PBR skinned mesh from npc-shape.js
//   body: 'capsules' -> articulated hit-zone capsules (legacy comparison mode)
export function createGuardVisual(material, { body = 'capsules', look = null, bodyMaterial = null } = {}) {
  const group = new THREE.Group();
  const update = body === 'capsules'
    ? capsuleBody(group, material)
    : skinnedBody(group, look ?? guardLook('', { id: 0 }), bodyMaterial);

  // Their gun: first-person model without hands/suppressor, aligned with +X attachment.
  const weapon = new THREE.Group(); weapon.name = 'guard-gun'; group.add(weapon);
  const model = new THREE.Group(); model.rotation.y = -Math.PI / 2; model.position.x = -0.03; weapon.add(model);
  const gun = (look?.smg && modelFor(`smg:${look.smg}`)) ?? modelFor(`pistol:${look?.pistol ?? ''}`) ?? modelFor('pistol');
  weapon.userData.model = look?.smg ?? look?.pistol ?? null;
  for (const { color, geometry } of gunPieces(gun)) {
    const mesh = new THREE.Mesh(geometry, material(color));
    mesh.castShadow = true; model.add(mesh);
  }

  const muzzleFlash = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.06),
    new THREE.MeshBasicMaterial({ color: 0xffd486 }),
  );
  const muzzle = new THREE.Vector3(...gun.muzzle).applyQuaternion(model.quaternion);
  weapon.add(muzzleFlash);

  // Sights up whichever way it points: turning +X straight onto the direction rolls the gun over
  // when a guard faces the other way.
  const direction = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(), level = new THREE.Vector3(0, 1, 0), turned = new THREE.Matrix4();
  group.userData.update = guard => {
    const pose = guardPose(guard);
    update(guard, pose);
    const attachment = guardWeaponPose(guard, pose);
    weapon.visible = attachment.visible;
    weapon.position.set(...attachment.position);
    side.crossVectors(direction.set(...attachment.direction), level).normalize(); up.crossVectors(side, direction);
    weapon.quaternion.setFromRotationMatrix(turned.makeBasis(direction, up, side));
    // The attachment is at the wrist. Seat the grip in the palm, between
    // both hands for a two-handed pistol hold, without changing the aim.
    if (body === 'skinned') {
      const left = guard.injuries?.rightArm;
      const together = guard.aimTarget && !look?.smg && !left && !guard.injuries?.leftArm;
      model.position.set(look?.smg ? 0.064 : 0.045, look?.smg ? 0.025 : 0.018, together ? -0.045 : left ? 0.018 : -0.018);
    }
    muzzleFlash.position.addVectors(model.position, muzzle);
    muzzleFlash.visible = !!guard.aimTarget && (guard.recoil ?? 0) > 0.65;
  };
  return group;
}

// One skinned mesh with multi-material PBR groups. Bones are flat children of the group;
// each frame a bone's matrix carries its rest span onto the current span.
function skinnedBody(group, look, bodyMaterial) {
  const data = buildBody(look), geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3));
  if (data.uvs?.length) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uvs, 2));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(data.skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(data.skinWeight, 4));
  geometry.setAttribute('region', new THREE.Uint8BufferAttribute(guardRegions(data), 1));
  // A shared material serves the whole cast. Only update the face vertices
  // as the lids move, so blinking one character never affects the others.
  const face = data.parts.find(part => part.name === 'head');
  const lid = new THREE.Uint8BufferAttribute(new Uint8Array(data.positions.length / 3), 1, true);
  geometry.setAttribute('lid', lid);
  let closure = 0;
  geometry.setIndex(data.indices);
  geometry.computeVertexNormals();
  // Tubes and ellipsoids split their UV wrap. Smooth only those pairs,
  // preserving sharp edges on the equipment.
  const normal = geometry.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const [i, j] of data.seams) {
    a.fromBufferAttribute(normal, i).add(b.fromBufferAttribute(normal, j)).normalize();
    normal.setXYZ(i, a.x, a.y, a.z);
    normal.setXYZ(j, a.x, a.y, a.z);
  }

  // Both poses share the same topology and wrist weights. Compute the
  // extended fingers' normals once so the knuckles don't shade like a fist.
  const open = geometry.attributes.position.clone();
  for (const [i, p] of data.openHands) open.setXYZ(i, ...p);
  const extended = new THREE.BufferGeometry();
  extended.setAttribute('position', open);
  extended.setIndex(geometry.index);
  extended.computeVertexNormals();
  const openNormal = normal.clone();
  for (const [i] of data.openHands) openNormal.copyAt(i,extended.attributes.normal,i);
  geometry.morphAttributes.position = [open];
  geometry.morphAttributes.normal = [openNormal];

  const useMultiMat = (!bodyMaterial || Array.isArray(bodyMaterial)) && Array.isArray(data.groups) && data.groups.length > 0;
  if (useMultiMat) {
    for (const g of data.groups) geometry.addGroup(g.start, g.count, g.materialIndex);
  }
  const resolvedMaterial = bodyMaterial ?? (useMultiMat ? getGuardBodyMaterials() : getGuardBodyMaterials()[0]);

  if (useMultiMat) resolvedMaterial.forEach(finishGuardMaterial);
  const rest = restFrames(), basis = new THREE.Matrix4(), stretch = new THREE.Matrix4();
  const frameMatrix = (f, out) => out.makeBasis(
    new THREE.Vector3(...f.x), new THREE.Vector3(...f.y), new THREE.Vector3(...f.z),
  ).setPosition(...f.origin);
  const bones = rest.map(() => { const bone = new THREE.Bone(); bone.matrixAutoUpdate = false; group.add(bone); return bone; });
  const inverses = rest.map(f => frameMatrix(f, new THREE.Matrix4()).invert());
  const skeleton = new THREE.Skeleton(bones, inverses);

  const mesh = new THREE.SkinnedMesh(geometry, resolvedMaterial);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  group.add(mesh);
  mesh.bind(skeleton, new THREE.Matrix4());
  group.userData.look = look;

  return (guard, pose) => {
    mesh.morphTargetInfluences[0] = Number(palmsRaised(pose));
    if (face && !look.goggles && !look.glasses && !look.suit) {
      const id = guard.id ?? 0;
      const at = ((guard.breath ?? 0) + id * 1.73) % (3.4 + (id % 5) * 0.31) - 1.45;
      const blink = guard.health <= 0 || guard.incapacitated ? 1
        : Math.max(0, 1 - Math.abs(at) / (at < 0 ? 0.062 : 0.11));
      const next = Math.round(255 * blink);
      if (next !== closure) {
        closure = next;
        lid.array.fill(next, face.start, face.start + face.count);
        lid.clearUpdateRanges();
        lid.addUpdateRange(face.start, face.count);
        lid.needsUpdate = true;
      }
    }
    const now = boneFrames(pose);
    now.forEach((f, i) => {
      const along = rest[i].length > 1e-6 ? f.length / rest[i].length : 1;
      bones[i].matrix.copy(frameMatrix(f, basis).multiply(stretch.makeScale(along, 1, 1)));
      bones[i].matrixWorldNeedsUpdate = true;
    });
  };
}

// The old drawing: one capsule per hit zone. Kept for comparison on the preview page.
function capsuleBody(group, material) {
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 10), sphere = new THREE.SphereGeometry(1, 10, 8);
  const pieces = bodySegments.map(([a, b, radius, zone]) => {
    const color = zone === 'head' ? 0xd5bd91 : zone.endsWith('Leg') ? 0x39453d : zone.endsWith('Arm') ? 0x9a7057 : 0x765c49;
    const make = geometry => { const mesh = new THREE.Mesh(geometry, material(color)); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh; };
    return { a, b, radius, zone, shaft: a === b ? null : make(cylinder), start: make(sphere), end: a === b ? null : make(sphere) };
  });
  const up = new THREE.Vector3(0, 1, 0), direction = new THREE.Vector3();
  return (guard, pose) => {
    for (const { a, b, radius, zone, shaft, start, end } of pieces) {
      if (zone === 'chest' || zone === 'stomach') {
        const torsoMaterial = material(guard.armored && guard.armorHits > 0 ? 0x263b32 : 0x765c49);
        start.material = torsoMaterial; if (shaft) shaft.material = torsoMaterial; if (end) end.material = torsoMaterial;
      }
      start.position.set(...pose[a]); start.scale.setScalar(radius);
      if (!shaft) continue;
      end.position.set(...pose[b]); end.scale.setScalar(radius);
      direction.subVectors(end.position, start.position);
      const length = direction.length();
      shaft.position.copy(start.position).add(end.position).multiplyScalar(0.5);
      shaft.scale.set(radius, Math.max(length, 0.0001), radius);
      shaft.quaternion.setFromUnitVectors(up, direction.normalize());
    }
  };
}
