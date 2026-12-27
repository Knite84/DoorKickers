import * as THREE from 'three';

// A cutout spray of leaves shared by the planted shrubs and tree crowns.
// Alpha testing keeps depth and shadows intact without transparent sorting.
function leafSpray(random) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#554b2c';
  for (let branch = -2; branch <= 2; branch++) {
    const x = 64 + branch * 24, y = 9 + 10 * Math.abs(branch);
    ctx.beginPath();
    ctx.moveTo(64, 123);
    ctx.lineTo(x, y);
    ctx.stroke();
    for (let i = 1; i <= 14; i++) {
      const t = i / 14;
      const light = 0.41 + t * 0.49 + random() * 0.52;
      ctx.fillStyle = `rgb(${(86+33*t)*light},${143*light},${(76-13*t)*light})`;
      ctx.beginPath();
      ctx.ellipse(64 + (x-64)*t + (i%2 ? 6 : -6), 123 + (y-123)*t,
        2.6 + random()*2.2, 6 + random()*5, (i%2 ? 1 : -1) * (0.5 + random()), 0, Math.PI*2);
      ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Several crossed sprays inside the crown fill gaps between the outer tips.
// Tint the lower branches and interior darker, with lighter new growth above.
export function createFoliage(decorate) {
  let seed = 328;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const positions = [], normals = [], colors = [], uvs = [], indices = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 172; i++) {
    const a = i * 2.39996, h = (i + 0.5) / 86 - 1;
    const r = Math.sqrt(1 - h*h);
    const normal = new THREE.Vector3(Math.cos(a)*r, h, Math.sin(a)*r);
    const radius = 0.52 + random()*.31 + .085*Math.sin(4*a+5*h);
    const center = normal.clone().multiplyScalar(radius);
    const across = new THREE.Vector3().crossVectors(normal, up).normalize();
    const along = new THREE.Vector3().crossVectors(across, normal);
    // Tilt the tips outward, so an edge-on leaf card reads as part of
    // a branch, rather than a flat plate at the top of the crown.
    along.applyAxisAngle(across, -0.85 + random()*1.19);
    const width = 0.16 + random()*0.09;
    for (const [u,v] of [[0,0],[1,0],[1,1],[0,1]]) {
      const vertex = center.clone().addScaledVector(across, (2*u-1)*width).addScaledVector(along, (2*v-1)*width);
      positions.push(...vertex.toArray());
      normals.push(...vertex.normalize().toArray());
      const brightness = (0.68 + 0.28*h + 0.28*v) * radius;
      colors.push(brightness, brightness, brightness);
      uvs.push(u,v);
    }
    const n = i*4;
    indices.push(n,n+2,n+1,n,n+3,n+2);
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, data] of Object.entries({ position: positions, normal: normals, color: colors, uv: uvs })) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(data, name === 'uv' ? 2 : 3));
  }
  geometry.setIndex(indices);
  const material = decorate(new THREE.MeshStandardMaterial({
    map: leafSpray(random), vertexColors: true, alphaTest: 0.42, roughness: 0.92, side: THREE.DoubleSide,
  }), 0, { outdoor: true });
  return { geometry, material };
}

// Vertical fissures on the tapered cylinders. Use the same ridges for
// colour and relief and wrap them around the seam of the trunk.
export function trunkMaterial(decorate) {
  let seed = 91;
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#80634b';
  ctx.fillRect(0,0,256,512);
  for (let i = 0; i < 7600; i++) {
    const x = random()*256, y = random()*550-36;
    const length = 4 + random()*(i < 900 ? 80 : 18);
    const bend = (random()-0.5)*length*0.22;
    ctx.lineWidth = 0.4 + random()*(i < 900 ? 5 : 1.2);
    ctx.strokeStyle = random() > 0.38 ? 'rgba(28,20,16,0.33)' : 'rgba(197,176,151,0.26)';
    ctx.beginPath();
    for (const start of [x-256, x, x+256]) {
      ctx.moveTo(start, y);
      ctx.quadraticCurveTo(start+bend, y+length*0.45, start, y+length);
    }
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  return decorate(new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.025, roughness: 0.98 }), 0, { outdoor: true });
}

export function boundaryCrowns(trees, foliage, ground = []) {
  const at = new THREE.Object3D();
  const crowns = new THREE.InstancedMesh(foliage.geometry, foliage.material, trees.length * 3);
  trees.forEach(([x,z], i) => {
    for (let j = 0; j < 3; j++) {
      const size = 1.6 - j*0.25;
      at.position.set(x + Math.sin(i+j)*0.4, (ground[i] ?? 0) + 2.45 + j*0.92 + 0.4*Math.sin(i*3.8), z);
      at.rotation.y = i + j*1.7;
      at.scale.set(size, size*1.14, size);
      at.updateMatrix();
      crowns.setMatrixAt(i*3+j, at.matrix);
    }
  });
  crowns.castShadow = crowns.receiveShadow = true;
  return crowns;
}

// Forks and leaves are separate from the collidable trunk so both can be
// hidden together in the overhead view. All trees share these two batches.
export function createCanopy({limbs,crowns}, bark, foliage) {
  const group = new THREE.Group();
  const wood = new THREE.InstancedMesh(new THREE.CylinderGeometry(.44,1,1,8),bark,limbs.length);
  // The overlapping clumps can use fewer sprays than a standalone bush.
  // Drop complete quads evenly across the spiral, including the lower half.
  const sprays = foliage.geometry.clone();
  sprays.setIndex(Array.from(sprays.index.array).filter((_,i)=>Math.floor(i/6)%3!==1));
  const leaves = new THREE.InstancedMesh(sprays,foliage.material,crowns.length);
  const at = new THREE.Object3D(), up = new THREE.Vector3(0,1,0);
  limbs.forEach(({from,to,radius},i) => {
    const dir = new THREE.Vector3(...to).sub(new THREE.Vector3(...from));
    at.position.set(...from).addScaledVector(dir,.5);
    at.scale.set(radius,dir.length()+radius*.6,radius);
    at.quaternion.setFromUnitVectors(up,dir.normalize());
    at.updateMatrix();
    wood.setMatrixAt(i,at.matrix);
  });
  crowns.forEach(({center,radius,angle},i) => {
    at.position.set(...center);
    at.rotation.set(.23*Math.sin(angle),angle,.19*Math.cos(angle));
    at.scale.set(radius*1.18,radius*.94,radius*.94);
    at.updateMatrix();
    leaves.setMatrixAt(i,at.matrix);
    const shade = .78+.15*Math.sin(angle*5);
    leaves.setColorAt(i,new THREE.Color(shade*.79,shade,shade*1.02));
  });
  for (const mesh of [wood,leaves]) {
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
