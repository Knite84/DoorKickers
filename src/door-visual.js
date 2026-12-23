import { BoxGeometry, BufferAttribute, CylinderGeometry, Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { doorCenter, doorSize } from './world.js';

export function createPaneledDoor(door, paint, bronze) {
  const [x, height, z] = doorSize(door);
  const width = Math.max(x, z), thickness = Math.min(x, z);
  const leaf = [new BoxGeometry(width, height, thickness)];
  const hardware = [];
  // Panel layout was drawn for a 2.8 m leaf; scale it to the door's height.
  const k = height / 2.8;
  const panelWidth = width * .66, rail = Math.min(.045, panelWidth*.12);
  for (const face of [-1, 1]) {
    const depth = face * (thickness/2 + .005);
    for (const [middle, panelHeight] of [[-.52 * k, .76 * k], [.52 * k, 1.04 * k]]) {
      for (const edge of [-1, 1]) {
        leaf.push(new BoxGeometry(panelWidth, rail, .022)
          .translate(0, middle + edge*(panelHeight-rail)/2, depth));
        leaf.push(new BoxGeometry(rail, panelHeight-2*rail, .022)
          .translate(edge*(panelWidth-rail)/2, middle, depth));
      }
    }
    if (door.garage) continue;
    const handleX = width/2 - Math.min(.12, width*.2), handleY = Math.min(1.0, height * .45) - height/2;
    hardware.push(new CylinderGeometry(.041, .041, .022, 12).rotateX(Math.PI/2)
      .translate(handleX, handleY, face*(thickness/2+.01)));
    hardware.push(new BoxGeometry(.028, .029, .065)
      .translate(handleX, handleY, face*(thickness/2+.045)));
    hardware.push(new BoxGeometry(.13, .026, .027)
      .translate(handleX-.052, handleY, face*(thickness/2+.074)));
  }
  function combine(parts) {
    const geometry = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    // The furniture materials read vertex colours; without this attribute
    // WebGL supplies black and the whole door renders dark.
    const white = new Float32Array(geometry.attributes.position.count * 3).fill(1);
    geometry.setAttribute('color', new BufferAttribute(white, 3));
    return geometry;
  }
  const mesh = new Mesh(combine(leaf), paint);
  mesh.position.set(...doorCenter(door));
  if (z > x) mesh.rotation.y = -Math.PI/2;
  mesh.castShadow = mesh.receiveShadow = true;
  // Garage (overhead) doors have no lever.
  if (hardware.length) {
    const lever = new Mesh(combine(hardware), bronze);
    lever.castShadow = lever.receiveShadow = true;
    // Made at the leaf's + end; src/scene.js turns it round when that is where the hinges are.
    lever.name = 'lever'; mesh.add(lever);
  }
  return mesh;
}
