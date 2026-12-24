import { Bone, Mesh, Quaternion, Skeleton, SkinnedMesh, Vector3 } from 'three';
import { buildParts } from './weapon-mesh.js';

const names = ['index', 'middle', 'ring', 'little', 'thumb'];
const rigs = new WeakMap();
const arms = new WeakMap();

// The closed grip is the bind pose. Each joint starts with identity rotation
// in item space. Factor the parent's rotation out of the target direction so
// that rotating a parent carries its children without bending them twice.
export function heldMesh(parts, material, independent = false, steerSleeve = false) {
  const palm = parts.find(p => p.panel === 'palm');
  if (!palm) return new Mesh(buildParts(parts), material);
  const fixedBone = independent ? 1 + palm.digits.length * 3 : 0;
  const sleeve = steerSleeve && parts.find(p=>p.panel==='sleeve');
  let arm;
  if (sleeve) {
    const start = new Vector3(...sleeve.path[0].p);
    const axis = new Vector3(...sleeve.path.at(-1).p).sub(start);
    arm = { start, length:axis.length(), axis:axis.normalize(), index:1+palm.digits.length*3+Number(independent) };
  }
  const mesh = new SkinnedMesh(buildParts(parts, { skin: true, fixedBone, arm }), material);
  const wrist = new Bone();
  wrist.name = 'wrist';
  wrist.position.set(...palm.path.at(-1).p);
  mesh.add(wrist);
  const bones = [wrist], channels = [];
  for (const digit of palm.digits) {
    const joints = digit.joints.map(p => new Vector3(...p));
    let parent = wrist, previous = wrist.position;
    const rotation = new Quaternion();
    // On a bolt lift the indexed finger curls alongside the middle finger.
    const hook = independent && digit.indexed
      ? palm.digits[1].joints.map(p => new Vector3(...p)) : null;
    const curl = new Quaternion();
    for (let j = 0; j < 3; j++) {
      const bone = new Bone();
      bone.name = names[digit.digit] + '.' + (j + 1);
      bone.position.subVectors(joints[j], previous);
      const from = joints[j + 1].clone().sub(joints[j]).normalize().applyQuaternion(rotation);
      const to = new Vector3(...digit.directions[j]);
      const goal = new Quaternion().setFromUnitVectors(from, to).multiply(rotation);
      const local = rotation.clone().invert().multiply(goal);
      rotation.copy(goal);
      parent.add(bone);
      bones.push(bone);
      let curled;
      if (hook) {
        const from = joints[j + 1].clone().sub(joints[j]).normalize().applyQuaternion(curl);
        const to = hook[j + 1].clone().sub(hook[j]).normalize();
        const next = new Quaternion().setFromUnitVectors(from, to).multiply(curl);
        curled = curl.clone().invert().multiply(next);
        curl.copy(next);
      }
      channels.push({ bone, local, digit: digit.digit, joint: j, trigger: digit.indexed, curled });
      parent = bone;
      previous = joints[j];
    }
  }
  if (independent) {
    const fixed = new Bone();
    fixed.name = 'receiver';
    mesh.add(fixed);
    bones.push(fixed);
  }
  if (arm) {
    const cuff = new Bone(), elbow = new Bone();
    cuff.name = 'cuff'; elbow.name = 'elbow';
    wrist.add(cuff); cuff.add(elbow);
    bones.push(cuff,elbow);
    arms.set(mesh,{...arm,wrist,cuff,elbow,reach:arm.start.distanceTo(wrist.position)+arm.length});
  }
  mesh.bind(new Skeleton(bones));
  // The support hand may extend beyond the curled pose's bounding sphere.
  mesh.frustumCulled = false;
  rigs.set(mesh, channels);
  return mesh;
}

// The rifle rotates around the hands, but the sleeves still lead toward the
// player's shoulders. Work in gun space so neither grip leaves its contact.
const direction = new Vector3(), inverse = new Quaternion();
export function poseSleeve(mesh, gun, side, blend = 0) {
  const arm = arms.get(mesh);
  if (!arm) return;
  const {wrist,cuff,elbow,axis,reach} = arm;
  cuff.quaternion.identity();
  elbow.position.set(0,0,0);
  if (!blend) return;
  direction.set(side*.26,-.44,-.24).sub(gun.position)
    .applyQuaternion(inverse.copy(gun.quaternion).invert()).sub(wrist.position);
  const travel = direction.length()-reach;
  cuff.quaternion.setFromUnitVectors(axis,direction.normalize()).slerp(identity,1-blend);
  elbow.position.copy(axis).multiplyScalar(travel*blend);
}
const identity = new Quaternion();

// Let the thumb lead a release, the little finger trail, and the end joints
// relax last. An indexed firing finger has its own independent action.
export function poseGrip(mesh, release = 0, trigger = 0, hook = 0) {
  const channels = rigs.get(mesh);
  if (!channels) return;
  for (const channel of channels) {
    const { bone, local, digit, joint } = channel;
    const lag = (digit === 4 ? -0.24 : 0.11 * digit) + 0.09 * joint;
    const t = channel.trigger ? trigger : release - lag * release * (1 - release);
    bone.quaternion.identity().slerp(local, t);
    if (hook && channel.curled) bone.quaternion.slerp(channel.curled, hook);
  }
}
