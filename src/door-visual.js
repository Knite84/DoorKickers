import { BoxGeometry, BufferAttribute, CylinderGeometry, Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { doorCenter, doorSize } from './world.js';

export function createPaneledDoor(door, paint, bronze) {
  const [x, height, z] = doorSize(door);
  const width = Math.max(x, z), thickness = Math.min(x, z);
  const leaf = [new BoxGeometry(width, height, thickness)];
  const hardware = [];
  // Recessed painted panels with a narrow shadow at the moulding.
  // Keep the relief on the leaf so it follows the hinge and damage tint.
  const shades = new Map();
  function panel(x, y, w, h, face) {
    const border = .032;
    const depth = face*(thickness/2+.006);
    const inset = new BoxGeometry(w,h,.008).translate(x,y,face*thickness/2);
    shades.set(inset,.77);
    leaf.push(inset);
    leaf.push(new BoxGeometry(w-.09,h-.09,.01).translate(x,y,face*(thickness/2+.002)));
    for (const edge of [-1,1]) {
      leaf.push(new BoxGeometry(w,border,.022).translate(x,y+edge*(h-border)/2,depth));
      leaf.push(new BoxGeometry(border,h-2*border,.022).translate(x+edge*(w-border)/2,y,depth));
    }
  }
  for (const face of [-1, 1]) {
    if (door.garage) {
      const count = Math.max(1,Math.round(width/.74)), step = width/count;
      for (let row=0; row<4; row++) {
        const bottom = (row-2)*height/4;
        for (let col=0; col<count; col++) panel((col-(count-1)/2)*step,bottom+height/8,step-.085,height/4-.128,face);
        if (row>0) {
          const joint = new BoxGeometry(width,.014,.006).translate(0,bottom,face*thickness/2);
          shades.set(joint,.3);
          leaf.push(joint);
        }
      }
      continue;
    }
    panel(0,-.245*height,width*.69,height*.32,face);
    panel(0,.178*height,width*.69,height*.424,face);
    const handleX = width/2 - Math.min(.12, width*.2), handleY = Math.min(1.0, height * .45) - height/2;
    hardware.push(new CylinderGeometry(.041, .041, .022, 12).rotateX(Math.PI/2)
      .translate(handleX, handleY, face*(thickness/2+.01)));
    hardware.push(new BoxGeometry(.028, .029, .065)
      .translate(handleX, handleY, face*(thickness/2+.045)));
    hardware.push(new BoxGeometry(.13, .026, .027)
      .translate(handleX-.052, handleY, face*(thickness/2+.074)));
  }
  function combine(parts) {
    for (const part of parts) {
      const values = new Float32Array(part.attributes.position.count*3).fill(shades.get(part) ?? 1);
      part.setAttribute('color', new BufferAttribute(values,3));
    }
    const geometry = mergeGeometries(parts);
    for (const part of parts) part.dispose();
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
