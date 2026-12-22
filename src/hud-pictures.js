// Small cream pictures of what you carry, drawn from the models used in play. They are
// painted once with the 2D canvas, one per frame, so the HUD needs no second 3D view.
import { modelFor } from './weapon-models.js';
import { heldParts } from './tool-models.js';
import { buildParts } from './weapon-mesh.js';

const upright = ['grenade', 'flashbang', 'molotov'], facing = ['medkit', 'claymore'];
const light = [-0.59, 0.78, 0.2], SCALE = 2;

// `name` is 'gun:<weapon key>', with '+' on the end for a suppressor, or an item id.
function paint(name, width, height) {
  const [, key, fitted] = name.match(/^gun:(.+?)(\+?)$/) ?? [];
  const parts = (key ? modelFor(key).parts : heldParts(name)).filter(part => part.role !== 'hand' && (fitted || part.role !== 'suppressor'));
  const geometry = buildParts(parts, { paint: false });
  if (facing.includes(name)) geometry.rotateY(-Math.PI / 2);
  geometry.computeBoundingBox();
  const at = () => { geometry.computeBoundingBox(); const { min, max } = geometry.boundingBox; return { min, max, long: max.z - min.z, tall: max.y - min.y }; };
  if (upright.includes(name) && at().long > at().tall) geometry.rotateX(Math.PI / 2);
  const { min, max, long, tall } = at(), p = geometry.attributes.position.array, n = geometry.attributes.normal.array;
  // Seen from the left side, muzzle to the left. Far faces first, so near ones cover them.
  const faces = [];
  for (let i = 0; i < p.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = p.subarray(i, i + 9);
    if ((bz - az) * (cy - ay) - (by - ay) * (cz - az) === 0) continue;
    const nx = n[i] + n[i + 3] + n[i + 6], ny = n[i + 1] + n[i + 4] + n[i + 7], nz = n[i + 2] + n[i + 5] + n[i + 8];
    if (nx > 0.01) continue;   // turned away
    const lit = (nx * light[0] + ny * light[1] + nz * light[2]) / (Math.hypot(nx, ny, nz) || 1);
    faces.push({ depth: ax + bx + cx, shade: 0.52 + 0.48 * Math.max(0, lit), z: [az, bz, cz], y: [ay, by, cy] });
  }
  faces.sort((a, b) => b.depth - a.depth);
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
  canvas.width = width * SCALE; canvas.height = height * SCALE;
  const size = Math.min(width * SCALE / long, height * SCALE / tall) * 0.96;
  const x = z => canvas.width / 2 + (z - (min.z + max.z) / 2) * size, y = v => canvas.height / 2 - (v - (min.y + max.y) / 2) * size;
  pen.lineWidth = 0.8; pen.lineJoin = 'round';
  for (const face of faces) {
    pen.fillStyle = pen.strokeStyle = `rgb(${[243, 236, 224].map(c => Math.round(c * face.shade)).join()})`;
    pen.beginPath(); pen.moveTo(x(face.z[0]), y(face.y[0])); pen.lineTo(x(face.z[1]), y(face.y[1])); pen.lineTo(x(face.z[2]), y(face.y[2])); pen.closePath(); pen.fill(); pen.stroke();
  }
  geometry.dispose();
  return canvas.toDataURL();
}

export function createPictures() {
  const made = new Map(), waiting = [];
  return {
    // Puts the picture on `image` now, or in a coming frame.
    show(image, name, width, height) {
      const key = `${name}|${width}x${height}`;
      if (image.dataset.picture === key) return;
      image.dataset.picture = key; image.width = width; image.height = height;
      if (made.has(key)) image.src = made.get(key); else { image.removeAttribute('src'); waiting.push({ image, key, name, width, height }); }
    },
    step() {
      const next = waiting.shift();
      if (!next) return;
      if (!made.has(next.key)) made.set(next.key, paint(next.name, next.width, next.height));
      if (next.image.dataset.picture === next.key) next.image.src = made.get(next.key);
    },
  };
}
