// The firearm held in first person: its meshes, moving parts and muzzle flash. Shapes come
// from src/weapon-models.js and poses from src/weapon-handling.js; src/scene.js says what to
// show. A gun's meshes are built when it is first carried, not all at start-up.
import * as THREE from 'three';
import { modelFor, suppressorFor } from './weapon-models.js';
import { rod, lathe, tint, mats, BORE } from './weapon-parts.js';
import { buildParts, createWeaponMaterial } from './weapon-mesh.js';
import { heldMesh, poseGrip, poseSleeve } from './hand-rig.js';
import { handlingFor } from './weapon-handling.js';

// First-person items are drawn in front of everything else, so a barrel never
// pokes through a wall (POLISH_PLAN 5.3). Their depth is squeezed into the front
// 2% of the range, which keeps the order within the weapon. Wraps any earlier patch.
export function inFront(mat) {
  const previous = mat.onBeforeCompile, previousKey = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    previous?.call(mat, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('#include <logdepthbuf_vertex>', '#ifdef USE_REVERSED_DEPTH_BUFFER\ngl_Position.z = mix(gl_Position.w, gl_Position.z, 0.02);\n#else\ngl_Position.z = mix(-gl_Position.w, gl_Position.z, 0.02);\n#endif\n#include <logdepthbuf_vertex>');
  };
  mat.customProgramCacheKey = () => `${previousKey ? previousKey() : ''}-in-front`;
  return mat;
}

export const canvasTexture = (width, height, paint) => { const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height; paint(canvas.getContext('2d'), width, height); const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture; };

// Muzzle flash: a star facing the eye plus two crossed flame planes along the barrel,
// drawn additively with a random turn and size each shot.
function createFlash() {
  const starTexture = canvasTexture(128, 128, (g, w, h) => {
    const glow = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    glow.addColorStop(0, 'rgba(255,255,240,1)'); glow.addColorStop(0.25, 'rgba(255,214,140,0.9)'); glow.addColorStop(0.6, 'rgba(255,140,40,0.25)'); glow.addColorStop(1, 'rgba(255,120,20,0)');
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    g.translate(w / 2, h / 2); g.fillStyle = 'rgba(255,225,160,0.85)';
    for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(-5, 0); g.lineTo(0, -w * (i % 2 ? 0.34 : 0.48)); g.lineTo(5, 0); g.fill(); }
  });
  const flameTexture = canvasTexture(64, 128, (g, w, h) => {
    g.translate(w / 2, h); g.scale(1, h / w * 1.4);
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
    glow.addColorStop(0, 'rgba(255,250,225,1)'); glow.addColorStop(0.4, 'rgba(255,190,90,0.8)'); glow.addColorStop(1, 'rgba(255,110,20,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(0, 0, w / 2, 0, Math.PI * 2); g.fill();
  });
  const materials = [
    inFront(new THREE.SpriteMaterial({ map: starTexture, color: 0xffe0b0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })),
    inFront(new THREE.MeshBasicMaterial({ map: flameTexture, color: 0xffd2a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide, fog: false })),
  ];
  // Brighter than white, so the flash still reads against a sunlit room after tone mapping.
  for (const mat of materials) mat.color.multiplyScalar(4);
  const flamePlane = new THREE.PlaneGeometry(0.14, 0.42).rotateX(-Math.PI / 2).translate(0, 0, -0.2);
  const group = new THREE.Group(), star = new THREE.Sprite(materials[0]);
  star.scale.setScalar(0.3); group.add(star);
  for (const turn of [0, Math.PI / 2]) { const plane = new THREE.Mesh(flamePlane, materials[1]); plane.rotation.z = turn; group.add(plane); }
  group.visible = false; return group;
}

// Rotate around a contact point in the original model frame, then add
// travel. An offset of zero always restores the exact bind pose.
const pivot = new THREE.Vector3();
function place(mesh, offset, angles, centre) {
  mesh.position.set(...offset);
  mesh.rotation.set(0, 0, 0);
  if (angles && centre) {
    mesh.rotation.set(...angles);
    pivot.set(...centre);
    mesh.position.add(pivot).sub(pivot.applyQuaternion(mesh.quaternion));
  }
}

// The magazine body starts and ends at its feed lips, even on a curved
// magazine. Fit the exposed round to that edge, including the pistol rake.
function topRound(body, casing) {
  const [z0, y0] = body.outline[0], [z1, y1] = body.outline.at(-1);
  const half = Math.hypot(z1 - z0, y1 - y0) * 450, r = casing[0] * 1000;
  const neck = half - Math.min(half * 1.5, casing[1] * 1000);
  const at = { position: [0, (y0 + y1) / 2, (z0 + z1) / 2],
    rotation: [-Math.atan2(y1 - y0, z1 - z0), 0, 0], loaded: true };
  // Only a sliver above the magazine is visible. Keep it to 20 triangles
  // including the end cap, even on the largest scoped models.
  return { ...lathe([[half, 0], [half, r], [neck, r * 0.94], [-half, 0]], mats.brass, { sides: 5 }), ...at };
}

export function weaponGroups(model) {
  const lists = {};
  for (const part of model.parts) {
    const group = part.role === 'suppressor' ? 'suppressor' : part.moves ?? 'still';
    (lists[group] ??= []).push(part);
  }
  const body = lists.magazine?.[0];
  if (!model.hinge && body?.axis === 'x') lists.magazine.push(topRound(body, model.casing));
  return lists;
}

export function createWeaponView({ decorate, parent }) {
  const group = new THREE.Group(), flash = createFlash(), built = new Map();
  const material = inFront(createWeaponMaterial(decorate));
  group.add(flash); parent.add(group);
  let shownKey = null;

  // One mesh for everything that keeps still, and one for each thing that moves.
  function build(key) {
    if (built.has(key)) return built.get(key);
    const model = modelFor(key); if (!model) return null;
    const entry = { group: new THREE.Group(), meshes: {}, muzzle: model.muzzle, port: model.port, shell: null };
    entry.seat = model.seat;
    entry.hinge = model.hinge;
    entry.contact = model.seat?.map((p, i) => p - model.carry[i]) ?? [0, 0, -0.3];
    for (const [name, parts] of Object.entries(weaponGroups(model))) {
      const movingWrist = name === 'still' && !!model.knob;
      const mesh = entry.meshes[name] = heldMesh(parts, material, movingWrist, key.split(':')[0]==='rifle');
      if (movingWrist) {
        entry.wrist = mesh.skeleton.bones[0];
        entry.rest = entry.wrist.position.clone();
      }
      if (name === 'rotor') { mesh.geometry.translate(0, -BORE, 0); mesh.position.y = BORE; }
      mesh.name = `${key}-${name}`; entry.group.add(mesh);
    }
    // A shell for the shotgun's loading animation.
    if (handlingFor(key)?.reload === 'shells') {
      const [radius, length, color] = model.casing, l = length * 500;
      entry.shell = new THREE.Mesh(buildParts([rod(-l, l * 0.6, radius * 1000, tint(color, 'polymer'), { y: -BORE * 1000 }), rod(l * 0.6, l, radius * 1050, tint(0xb58b3c, 'brass'), { y: -BORE * 1000 })]), material);
      entry.shell.visible = false; entry.group.add(entry.shell);
    }
    entry.group.visible = false; group.add(entry.group); built.set(key, entry);
    return entry;
  }

  return {
    group, flash, material,
    // Builds one gun that is carried but not built yet, so switching to it causes no hitch.
    prepare(keys) { const next = keys.find(key => !built.has(key) && modelFor(key)); if (next) build(next); },
    // Shows a gun in a pose from weaponPose(). `fitted`: a suppressor is on; `quiet`: that, or a
    // built-in one; `spin`: how far a rotary barrel turns this frame.
    show(key, pose, { fitted = false, quiet = fitted, spin = 0, visible = true } = {}) {
      group.visible = visible;
      group.position.set(...pose.position); group.rotation.set(...pose.rotation,pose.order ?? 'XYZ');
      if (key !== shownKey && built.has(shownKey)) built.get(shownKey).group.visible = false;
      shownKey = key;
      const shown = key && build(key); if (!shown) return;
      shown.group.visible = true;
      const { magazine, support, bolt, pump, shell } = pose.parts, { meshes } = shown;
      if (meshes.suppressor) meshes.suppressor.visible = fitted;
      if (meshes.magazine) {
        place(meshes.magazine, magazine.offset, magazine.rotation, shown.seat);
        meshes.magazine.visible = magazine.visible;
        const geometry = meshes.magazine.geometry;
        if (geometry.userData.emptyCount) geometry.setDrawRange(0, magazine.loaded ? Infinity : geometry.userData.emptyCount);
      }
      if (meshes.cover) place(meshes.cover, [0, 0, 0], [pose.parts.cover ?? 0, 0, 0], shown.hinge);
      if (meshes.slide) meshes.slide.position.z = pose.parts.slide;
      poseGrip(meshes.support, pose.parts.release);
      poseGrip(meshes.still, pose.parts.firingRelease ?? 0, pose.parts.trigger, pose.parts.hook);
      poseSleeve(meshes.still,group,1,pose.armBlend);
      poseSleeve(meshes.support,group,-1,pose.armBlend);
      if (meshes.support) place(meshes.support, support, pose.parts.supportTurn, shown.contact);
      if (meshes.bolt) {
        place(meshes.bolt, bolt, [0, 0, pose.parts.boltRoll ?? 0], [0, BORE, 0]);
        shown.wrist.position.copy(shown.rest);
        if (pose.parts.firing) shown.wrist.position.add(pivot.set(...pose.parts.firing));
      }
      meshes.pump?.position.set(...pump);
      if (meshes.rotor) meshes.rotor.rotation.z += spin;
      if (shown.shell) {
        shown.shell.visible = !!shell;
        if (shell) {
          shown.shell.position.set(...shell);
          shown.shell.rotation.x = pose.parts.shellPitch;
        }
      }
      flash.position.set(shown.muzzle[0], shown.muzzle[1], shown.muzzle[2] - (quiet ? suppressorFor(key) : 0) - 0.02);
    },
    // World position of a gun's ejection port.
    portOf(key, target) {
      const shown = built.get(key); if (!shown) return null;
      shown.group.updateWorldMatrix(true, false);
      return shown.group.localToWorld(target.set(...shown.port));
    },
    // For the preview pages and measurements.
    stats: key => { const meshes = Object.values(build(key)?.meshes ?? {}); return { calls: meshes.length, triangles: meshes.reduce((n, m) => n + m.geometry.attributes.position.count / 3, 0) }; },
  };
}
