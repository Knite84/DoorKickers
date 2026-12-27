// The 3D side of the loadout screens: your kit lying on a bench, one gun turning in the
// armoury, and small pictures of guns for its list. One canvas and one renderer serve all
// three, built the first time the loadout opens and idle while it is closed.
// The shapes are the ones carried in the mission; src/bench-layout.js says where they lie.
import * as THREE from 'three';
import { modelFor } from './weapon-models.js';
import { heldParts } from './tool-models.js';
import { wornModels } from './worn-models.js';
import { buildParts, createWeaponMaterial } from './weapon-mesh.js';
import { weaponKey } from './kit.js';
import { layBench, pile, LABEL } from './bench-layout.js';
import { paintWood } from './wood.js';

// How each thing is turned to lie on the bench: on its side with the front to the left, flat
// with its front or back up, or as it is modelled, top away from you.
const lying = { knife: 'side', crowbar: 'side', axe: 'side', pickgun: 'side', detcord: 'side', medkit: 'back', claymore: 'face', nightvision: 'face', thermal: 'face' };
const half = Math.PI / 2;

export function createKitView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const solid = createWeaponMaterial(), ghost = createWeaponMaterial();
  // What you could pack but have not: a faint copy in its place.
  Object.assign(ghost, { transparent: true, opacity: 0.2, depthWrite: false });
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const shapes = new Map(), pictures = new Map();
  // A model's geometry, centred. Guns are 'gun:<key>' with '+' when a suppressor is fitted.
  function shape(name) {
    if (shapes.has(name)) return shapes.get(name);
    const [, key, fitted] = name.match(/^gun:(.+?)(\+?)$/) ?? [];
    const parts = key ? modelFor(key).parts.filter(p => p.role !== 'hand' && (fitted || p.role !== 'suppressor')) : (wornModels[name]?.parts ?? heldParts(name)).filter(p => p.role !== 'hand');
    const geometry = buildParts(parts).center(); shapes.set(name, geometry); return geometry;
  }
  const flat = new Map();
  function lyingShape(name) {
    if (flat.has(name)) return flat.get(name);
    const geometry = shape(name).clone(), how = name.startsWith('gun:') ? 'side' : lying[name];
    if (how === 'side') geometry.rotateZ(-half).rotateY(half); else if (how === 'face') geometry.rotateX(half).rotateY(Math.PI); else if (how === 'back') geometry.rotateX(-half);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    geometry.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2);
    flat.set(name, geometry); return geometry;
  }

  // ---- The bench ----
  const bench = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
  bench.add(new THREE.HemisphereLight(0xfff0dc, 0x6a5644, 2.1));
  const lamp = new THREE.DirectionalLight(0xffdfb0, 3.9);
  lamp.position.set(-1.2, 3, -1.1); lamp.castShadow = true; lamp.shadow.mapSize.set(4096, 4096); lamp.shadow.bias = -0.0004; lamp.shadow.radius = 3;
  Object.assign(lamp.shadow.camera, { left: -1.8, right: 1.8, top: 1.6, bottom: -1.6, near: 0.5, far: 7 }); bench.add(lamp);
  const wood = new THREE.CanvasTexture(paintWood()); wood.colorSpace = THREE.SRGBColorSpace; wood.anisotropy = 8;
  const table = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.7).rotateX(-half), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.75 }));
  // Each gun lies on a mat with room for its name and swap button.
  const primaryMat = new THREE.Mesh(new THREE.BoxGeometry(1, 0.005, 1), new THREE.MeshStandardMaterial({ color: 0x39423a, roughness: 1 })), mats = { primary: primaryMat, alternate: primaryMat.clone() };
  table.receiveShadow = true; bench.add(table);
  for (const mat of Object.values(mats)) { mat.receiveShadow = true; bench.add(mat); }
  const things = new Map();   // name of the piece → its mesh, so pieces slide when the kit changes
  let layout = null, kitNow = null, selected = null, aspect = 1.36;

  function place() {
    if (!kitNow) return;
    layout = layBench(kitNow, aspect);
    const wanted = new Set();
    const put = (key, name, x, y, z, turn, faint) => {
      wanted.add(key);
      let mesh = things.get(key);
      if (!mesh) { mesh = new THREE.Mesh(); mesh.position.set(x, y + (still ? 0 : 0.05), z); things.set(key, mesh); bench.add(mesh); }
      mesh.geometry = lyingShape(name); mesh.material = faint ? ghost : solid; mesh.castShadow = mesh.receiveShadow = !faint;
      mesh.rotation.y = turn; mesh.userData.goal = new THREE.Vector3(x, y, z); mesh.userData.id = key.split('#')[0];
    };
    for (const { id, x, z, w, h } of layout.cells) {
      const middle = z - LABEL / 2, gun = kitNow[id];
      if (gun) {
        put(id, `gun:${weaponKey(kitNow, gun)}${kitNow.weapons[gun].suppressor ? '+' : ''}`, x, 0.005, middle, 0);
        mats[id].scale.set(w + 0.04, 1, h + 0.015); mats[id].position.set(x, 0.0025, z);
      } else {
        const count = kitNow.items[id];
        pile(id, Math.max(1, count)).forEach(([dx, dy, dz, turn], i) => put(`${id}#${i}`, id, x + dx, dy, middle + dz, turn, !count));
      }
    }
    for (const [key, mesh] of things) if (!wanted.has(key)) { bench.remove(mesh); things.delete(key); }
    aim(); wake();
  }
  // The camera leans back a little and stands as close as it can with the whole bench in view.
  const corner = new THREE.Vector3(), lean = 0.3;
  function aim() {
    camera.aspect = aspect; camera.updateProjectionMatrix();
    const w = layout.width / 2, h = layout.height / 2;
    let near = 0.5, far = 12;
    for (let i = 0; i < 24; i++) {
      const d = (near + far) / 2;
      camera.position.set(0, Math.cos(lean) * d, Math.sin(lean) * d); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
      const fits = [[-w, -h], [w, -h], [-w, h], [w, h]].every(([x, z]) => { corner.set(x, 0, z).project(camera); return Math.abs(corner.x) <= 1.02 && Math.abs(corner.y) <= 1.02; });
      if (fits) far = d; else near = d;
    }
  }

  // ---- The armoury ----
  const stand = new THREE.Scene(), lens = new THREE.PerspectiveCamera(18, 1, 0.1, 30), shown = new THREE.Mesh(undefined, solid);
  stand.add(shown, new THREE.HemisphereLight(0xf4f0e2, 0x39433f, 2.5));
  for (const [color, strength, ...at] of [[0xfff0d6, 4.6, -2.4, 3, 1.2], [0xbfd4ff, 2.6, -1, -0.4, -3], [0xffffff, 1.2, 2, 1, 1]]) { const light = new THREE.DirectionalLight(color, strength); light.position.set(...at); stand.add(light); }
  const pose = { yaw: -2.02, pitch: 0.2 };
  let dragged = null, turned = 0, tipped = 0, since = 0;
  function frameGun(cam, geometry, yaw, pitch, wide, fill = 1.08) {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const size = geometry.boundingBox.getSize(new THREE.Vector3()), tan = Math.tan(cam.fov * Math.PI / 360);
    cam.aspect = wide; const d = Math.max(size.z / wide, size.y * 1.35, 0.16) * fill / 2 / tan + size.z * 0.12;
    cam.position.setFromSphericalCoords(d, half - pitch, yaw); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
  }
  canvas.addEventListener('pointerdown', event => { if (mode !== 'gun') return; dragged = [event.clientX, event.clientY]; canvas.setPointerCapture(event.pointerId); });
  canvas.addEventListener('pointermove', event => {
    if (!dragged) return;
    turned -= (event.clientX - dragged[0]) * 0.008; tipped = Math.max(-0.9, Math.min(1.1, tipped + (event.clientY - dragged[1]) * 0.006)); dragged = [event.clientX, event.clientY]; wake();
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { dragged = null; });

  // A small side view of a gun, drawn into a corner of the canvas and copied out at once.
  const small = new THREE.PerspectiveCamera(8, 1, 0.1, 60);
  function picture(name, width, height) {
    const key = `${name}|${width}x${height}`;
    if (pictures.has(key)) return pictures.get(key);
    const ratio = renderer.getPixelRatio(), full = renderer.getSize(new THREE.Vector2());
    if (full.x < width || full.y < height) return '';
    const kept = shapes.has(name), geometry = shape(name), gun = shown.geometry;
    const yaw = -half, size = (geometry.computeBoundingBox(), geometry.boundingBox.getSize(new THREE.Vector3()));
    small.aspect = width / height;
    small.position.setFromSphericalCoords(Math.max(size.z / small.aspect, size.y) * 1.04 / 2 / Math.tan(small.fov * Math.PI / 360) + 0.05, half, yaw); small.lookAt(0, 0, 0); small.updateProjectionMatrix();
    shown.geometry = geometry; renderer.toneMappingExposure = 1.5;
    renderer.setScissorTest(true); renderer.setViewport(0, 0, width, height); renderer.setScissor(0, 0, width, height); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(stand, small);
    const out = document.createElement('canvas'); out.width = width * ratio; out.height = height * ratio;
    out.getContext('2d').drawImage(canvas, 0, canvas.height - out.height, out.width, out.height, 0, 0, out.width, out.height);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, full.x, full.y); shown.geometry = gun;
    if (!kept) { geometry.dispose(); shapes.delete(name); }   // the list shows many guns once; do not keep them all
    const url = out.toDataURL(); pictures.set(key, url); wake(); return url;
  }

  // ---- Drawing, only while something moves ----
  let mode = 'bench', frame = 0, before = 0, onMove = null;
  const wake = () => { if (!frame && mode) frame = requestAnimationFrame(draw); };
  function draw(now) {
    frame = 0; if (!mode) return;
    const dt = Math.min(0.05, (now - before) / 1000); before = now;
    let moving = false;
    if (mode === 'bench') {
      for (const mesh of things.values()) {
        const { goal, id } = mesh.userData, y = goal.y + (id === selected && !still ? 0.014 : 0), k = still ? 1 : 1 - Math.exp(-dt * 12);
        mesh.position.x += (goal.x - mesh.position.x) * k; mesh.position.z += (goal.z - mesh.position.z) * k; mesh.position.y += (y - mesh.position.y) * k;
        if (Math.abs(mesh.position.x - goal.x) + Math.abs(mesh.position.z - goal.z) + Math.abs(mesh.position.y - y) > 2e-4) moving = true;
      }
      renderer.toneMappingExposure = 0.95; renderer.render(bench, camera);
    } else if (shown.geometry.attributes.position) {
      if (!dragged && !still) { since += dt; moving = true; }
      frameGun(lens, shown.geometry, pose.yaw + turned + (still ? 0 : Math.sin(since * 0.45) * 0.3), pose.pitch + tipped, aspect);
      renderer.toneMappingExposure = 1.15; renderer.setClearColor(0, 0); renderer.render(stand, lens);
    }
    if (moving) wake();
  }
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas.parentElement;
    if (!w || !h || !mode) return;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(w, h, false); aspect = w / h;
    if (mode === 'bench') place(); wake(); onMove?.();
  };
  new ResizeObserver(resize).observe(canvas.parentElement);

  const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  return {
    // The kit on the bench; `chosen` is lifted a little: 'primary', 'alternate' or an item.
    showBench(kit, chosen) { mode = 'bench'; kitNow = kit; selected = chosen; before = performance.now(); resize(); },
    showGun(key, fitted) {
      mode = 'gun'; before = performance.now();
      const last = shown.name; shown.name = `gun:${key}${fitted ? '+' : ''}`; shown.geometry = shape(shown.name);
      // Keep only what is on show: guns are heavy.
      if (last !== shown.name && last && !flat.has(last)) { shapes.get(last)?.dispose(); shapes.delete(last); }
      resize();
    },
    turn(by) { turned += by; wake(); },
    picture: (key, width, height) => picture(`gun:${key}`, width, height),
    // Where each label goes, as [id, left, top] in CSS pixels: the middle of the strip under its thing.
    labels() {
      const { clientWidth: w, clientHeight: h } = canvas.parentElement;
      return (layout?.cells ?? []).map(({ id, x, z, h: tall }) => { corner.set(x, 0, z + tall / 2 - LABEL / 2).project(camera); return [id, (corner.x + 1) / 2 * w, (1 - corner.y) / 2 * h]; });
    },
    // What lies under the pointer, or null.
    pick(clientX, clientY) {
      const box = canvas.getBoundingClientRect(), at = new THREE.Vector2((clientX - box.left) / box.width * 2 - 1, 1 - (clientY - box.top) / box.height * 2);
      ray.setFromCamera(at, camera); const hit = ray.ray.intersectPlane(ground, corner);
      return hit && layout?.cells.find(cell => Math.abs(hit.x - cell.x) <= cell.w / 2 + 0.015 && Math.abs(hit.z - cell.z) <= cell.h / 2)?.id || null;
    },
    onLayout(callback) { onMove = callback; },
    sleep() { mode = null; cancelAnimationFrame(frame); frame = 0; },
    stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, drawing: !!frame }),
  };
}
