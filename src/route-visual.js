// The drawn route on the tactical map and the overhead view: ribbons on the floor and numbered
// points, with the next one marked. The rules are in src/route.js.
import * as THREE from 'three';
import { onFloor, routeNotes } from './route.js';
import { routeColors, routeLook } from './plan-view.js';

const width = 0.14, lift = 0.2;
function ribbon(lines) {
  const corners = [];
  for (const steps of lines) for (let i = 1; i < steps.length; i++) {
    const [a, b] = [steps[i - 1], steps[i]], dx = b.position[0] - a.position[0], dz = b.position[1] - a.position[1], length = Math.hypot(dx, dz);
    if (length < 1e-6) continue;
    // Each piece runs a little past its ends, so that corners have no gap.
    const ux = dx / length * width / 2, uz = dz / length * width / 2;
    const at = (step, along, side) => [step.position[0] + ux * along - uz * side, step.elevation + lift, step.position[1] + uz * along + ux * side];
    const p = [at(a, -1, -1), at(a, -1, 1), at(b, 1, 1), at(b, 1, -1)];
    corners.push(...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]);
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  return geometry;
}
function badge(number, note, look, colors) {
  const surface = document.createElement('canvas'); surface.width = 256; surface.height = 128;
  const ctx = surface.getContext('2d'); ctx.textAlign = 'center';
  if (look === 'next') { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(128, 84, 36, 0, Math.PI * 2); ctx.stroke(); }
  ctx.fillStyle = colors.line; ctx.beginPath(); if (colors.square) ctx.rect(101, 57, 54, 54); else ctx.arc(128, 84, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = colors.ink; ctx.font = 'bold 38px monospace'; ctx.fillText(look === 'done' ? '✓' : String(number), 128, 97);
  const word = routeNotes[note]?.short;
  if (word) { ctx.font = 'bold 32px monospace'; ctx.lineWidth = 6; ctx.strokeStyle = '#1a0d14'; ctx.strokeText(word, 128, 32); ctx.fillStyle = colors.word; ctx.fillText(word, 128, 32); }
  const picture = new THREE.CanvasTexture(surface); picture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: picture, transparent: true, opacity: look === 'done' ? 0.5 : 1, depthTest: false }));
  // Centred on the disc, which sits below the middle of the picture.
  sprite.center.set(0.5, 1 - 84 / 128); sprite.scale.set(3.6, 1.8, 1); sprite.renderOrder = 31;
  return sprite;
}

export function createRouteVisual(scene, owner = 'player') {
  const colors = routeLook[owner];
  const group = new THREE.Group(); group.visible = false; scene.add(group);
  let shown = null, next = -1;
  function wipe() {
    for (const object of [...group.children]) { group.remove(object); object.material.map?.dispose(); object.material.dispose(); if (object.isMesh) object.geometry.dispose(); }
  }
  function build(run, floors) {
    wipe();
    run.legs.forEach((leg, i) => {
      for (let level = 0; level < floors; level++) {
        const lines = onFloor(leg.path, level); if (!lines.length) continue;
        const material = new THREE.MeshBasicMaterial({ color: leg.blocked ? routeColors.blocked : colors.line, transparent: true, opacity: i < run.next ? 0.3 : 0.9, side: THREE.DoubleSide, depthTest: false });
        const mesh = new THREE.Mesh(ribbon(lines), material); mesh.renderOrder = 30; mesh.userData.level = level; group.add(mesh);
      }
    });
    run.points.forEach((point, i) => {
      const mark = badge(i + 1, point.note, i === run.next ? 'next' : i < run.next ? 'done' : 'later', colors);
      mark.position.set(point.position[0], point.elevation + lift, point.position[1]); mark.userData.level = Math.round(point.elevation / 3.2); group.add(mark);
    });
    shown = run; next = run.next;
  }
  return {
    update(run, { visible, level, floors }) {
      group.visible = visible && !!run?.points.length;
      if (!group.visible) return;
      if (run !== shown || run.next !== next) build(run, floors);
      for (const object of group.children) object.visible = object.userData.level === level;
    },
  };
}
