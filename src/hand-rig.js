import { Bone, Mesh, Quaternion, Skeleton, SkinnedMesh, Vector3 } from 'three';
import { buildParts } from './weapon-mesh.js';

const names = ['index', 'middle', 'ring', 'little', 'thumb'];
const rigs = new WeakMap();

// The closed grip is the bind pose. Each joint starts with identity rotation
// in item space. Factor the parent's rotation out of the target direction so
// that rotating a parent carries its children without bending them twice.
export function heldMesh(parts, material) {
  const palm = parts.find(p => p.panel === 'palm');
  if (!palm) return new Mesh(buildParts(parts), material);
  const mesh = new SkinnedMesh(buildParts(parts, { skin: true }), material);
  const wrist = new Bone();
  wrist.name = 'wrist';
  wrist.position.set(...palm.path.at(-1).p);
  mesh.add(wrist);
  const bones = [wrist], channels = [];
  for (const digit of palm.digits) {
    const joints = digit.joints.map(p => new Vector3(...p));
    let parent = wrist, previous = wrist.position;
    const rotation = new Quaternion();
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
      channels.push({ bone, local, digit: digit.digit, joint: j, trigger: digit.indexed });
      parent = bone;
      previous = joints[j];
    }
  }
  mesh.bind(new Skeleton(bones));
  // The support hand may extend beyond the curled pose's bounding sphere.
  mesh.frustumCulled = false;
  rigs.set(mesh, channels);
  return mesh;
}

// Let the thumb lead a release, the little finger trail, and the end joints
// relax last. An indexed firing finger has its own independent action.
export function poseGrip(mesh, release = 0, trigger = 0) {
  const channels = rigs.get(mesh);
  if (!channels) return;
  for (const channel of channels) {
    const { bone, local, digit, joint } = channel;
    const lag = (digit === 4 ? -0.24 : 0.11 * digit) + 0.09 * joint;
    const t = channel.trigger ? trigger : release - lag * release * (1 - release);
    bone.quaternion.identity().slerp(local, t);
  }
}
