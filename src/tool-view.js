// Draws the tools and throwables: in the hand (createToolView) and in the world, thrown or put
// down (createWorldTools). Shapes come from src/tool-models.js, movement from src/tool-handling.js.
import * as THREE from 'three';
import { BORE } from './weapon-parts.js';
import { buildParts, createWeaponMaterial } from './weapon-mesh.js';
import { heldMesh, poseGrip } from './hand-rig.js';
import { toolModels, heldParts, worldParts } from './tool-models.js';
import { thrown } from './equipment.js';

// `material` is the one the first-person guns use, already drawn in front of everything.
export function createToolView({ material, parent }) {
  const group = new THREE.Group(), built = new Map(); let shown = null;
  group.visible = false; parent.add(group);
  const wrist = new THREE.Vector3(), bent = new THREE.Vector3(), turned = new THREE.Quaternion(), forearm = new THREE.Quaternion(), euler = new THREE.Euler();
  // The thing itself, each hand, and each forearm, which bends at the wrist.
  function build(id) {
    if (built.has(id)) return built.get(id);
    const lists = {}, entry = { group: new THREE.Group(), meshes: {} };
    for (const part of heldParts(id)) (lists[(part.moves ?? part.role ?? 'item') + (part.arm ? '-arm' : '')] ??= []).push(part);
    for (const [name, parts] of Object.entries(lists)) {
      const mesh = entry.meshes[name] = heldMesh(parts, material);
      mesh.name = `${id}-${name}`; mesh.userData.wrist = parts[0].arm; entry.group.add(mesh);
    }
    entry.group.visible = false; group.add(entry.group); built.set(id, entry);
    return entry;
  }
  return {
    group,
    // Builds one tool that is carried but not built yet, so taking it out causes no hitch.
    prepare(ids) { const next = ids.find(id => toolModels[id] && !built.has(id)); if (next) build(next); return !!next; },
    // Shows a tool in a pose from toolPose(), or nothing.
    show(id, pose) {
      group.visible = !!pose;
      if (!pose) return;
      if (id !== shown) { if (shown) built.get(shown).group.visible = false; shown = id; build(id).group.visible = true; }
      group.position.set(...pose.position); group.rotation.set(...pose.rotation);
      const { meshes } = built.get(id); meshes.item.visible = pose.item;
      poseGrip(meshes.hand, pose.release);
      poseGrip(meshes.support, pose.release);
      // The forearm keeps to its own angle and stays joined at the wrist.
      turned.copy(group.quaternion).invert().multiply(forearm.setFromEuler(euler.set(...pose.arm)));
      for (const mesh of Object.values(meshes)) if (mesh.userData.wrist) { mesh.quaternion.copy(turned); wrist.set(...mesh.userData.wrist); mesh.position.copy(wrist).sub(bent.copy(wrist).applyQuaternion(turned)); }
    },
    stats: id => { const meshes = Object.values(build(id).meshes); return { calls: meshes.length, triangles: meshes.reduce((n, m) => n + m.geometry.attributes.position.count / 3, 0) }; },
  };
}

const up = new THREE.Vector3(0, 1, 0), axis = new THREE.Vector3(), flat = new THREE.Vector3(), spinAxis = new THREE.Vector3(), step = new THREE.Quaternion(), aim = new THREE.Quaternion();
// Turns a thrown thing for one frame: end over end in the air, and on the ground lying down and
// rolling along at the speed it moves. `lies` is the half thickness it rolls on. Drawn only.
export function tumble(quaternion, projectile, lies, dt) {
  if (projectile.settled || !(dt > 0)) return quaternion;
  const [vx, vy, vz] = projectile.velocity, speed = Math.hypot(vx, vz), low = Math.abs(vy) < 0.5;
  if (speed > 1e-3) spinAxis.set(vz / speed, 0, -vx / speed); else spinAxis.set(0, 0, 0);
  if (!low) return speed > 1e-3 ? quaternion.premultiply(step.setFromAxisAngle(spinAxis, 9 * dt)) : quaternion;
  // Bring its long axis level and across the way it rolls, taking the nearer end.
  axis.set(0, 0, 1).applyQuaternion(quaternion);
  flat.copy(speed > 0.4 ? spinAxis : axis).setY(0);
  if (flat.lengthSq() < 1e-6) flat.set(1, 0, 0);
  flat.normalize(); if (flat.dot(axis) < 0) flat.negate();
  aim.setFromUnitVectors(axis, flat);
  quaternion.premultiply(step.identity().slerp(aim, 1 - Math.exp(-dt * 14)));
  return quaternion.premultiply(step.setFromAxisAngle(spinAxis, speed / lies * dt)).normalize();
}

// What can lie about in the world.
const loose = ['grenade', 'flashbang', 'molotov', 'detcord', 'claymore'];
// The thrown and placed things of a mission. `sync` is called once a frame.
// `hang(mesh, door)` fixes a charge to a door, so it swings with it.
export function createWorldTools({ scene, decorate, hang }) {
  const material = createWeaponMaterial(decorate), geometries = {}, meshes = new Map(), facing = new THREE.Vector3(), front = new THREE.Vector3(0, 0, -1), burning = [];
  let clock = null;
  const geometryOf = id => geometries[id] ??= buildParts(worldParts(id)).translate(0, -BORE, 0);
  return {
    // Builds one shape not built yet, as createToolView does.
    prepare(ids) { const next = ids.find(id => loose.includes(id) && !geometries[id]); if (next) geometryOf(next); },
    // Returns where a lit rag is burning, for the flames.
    // `scale` draws them larger than life, to be seen from overhead.
    sync({ devices, projectiles, elapsed = 0 }, scale = 1) {
      const active = new Set([...devices, ...projectiles]), dt = clock === null ? 0 : Math.max(0, Math.min(0.1, elapsed - clock));
      clock = elapsed; burning.length = 0;
      for (const object of active) {
        let mesh = meshes.get(object);
        const moving = object.velocity !== undefined;
        if (!mesh) {
          mesh = new THREE.Mesh(geometryOf(object.type), material); mesh.castShadow = true; mesh.receiveShadow = true;
          if (moving) mesh.quaternion.setFromUnitVectors(front, up);
          else if (object.normal) mesh.quaternion.setFromUnitVectors(front, facing.set(...object.normal));
          else if (object.heading !== undefined) mesh.rotation.y = -object.heading - Math.PI / 2;
          mesh.position.set(...object.position); scene.add(mesh); meshes.set(object, mesh);
          if (object.door !== undefined) hang?.(mesh, object.door);
        }
        mesh.scale.setScalar(scale);
        if (!moving) continue;
        mesh.position.set(...object.position);
        const { lies, wick } = toolModels[object.type];
        tumble(mesh.quaternion, object, lies, dt);
        // Everything thrown bounces as one size of ball; draw it down on what it lies on.
        mesh.position.y -= (object.radius ?? thrown.radius) - lies;
        if (wick) { mesh.updateMatrixWorld(true); burning.push(mesh.localToWorld(new THREE.Vector3(...wick))); }
      }
      for (const [object, mesh] of meshes) if (!active.has(object)) { mesh.removeFromParent(); meshes.delete(object); }
      return burning;
    },
  };
}
