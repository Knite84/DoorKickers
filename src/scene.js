import * as THREE from 'three';
import { distance, lineOfSight, obstacles } from './simulation.js';
import { buildWallPieces } from './destruction.js';
import { weapons, weaponKey, baseWeapon, isSuppressed, weaponSpec } from './kit.js';
import { elevation, eyeHeight, playerEye, doorCenter, doorSize, windowCenter, windowSize, activeProps, doorHeight, inside } from './world.js';
import { sightHalfAngle, sightRangeFactor } from './guard-traits.js';
import { segmentClear } from './combat.js';
import { createGuardVisual, getGuardBodyMaterials } from './npc-visual.js';
import { captiveLook, guardLook, mateLook } from './npc-shape.js';
import { captivePlaces, readyToExtract } from './objectives.js';
import { extractionPoints } from './extraction.js';
import { guardDisabled, guardEye } from './npc-body.js';
import { coverClear } from './guard-tactics.js';
import { openSight } from './guard-duty.js';
import { createSceneLighting } from './scene-lighting.js';
import { lightingProfile } from './lighting.js';
import { piecesInArea } from './spatial.js';
import { isFurniture, furnitureClass } from './furniture.js';
import { propAt, propBroken, decorBroken } from './world.js';
import { tipPose } from './furniture-tip.js';
import { batchFurnitureMeshes, createFurnitureMaterials, furnitureMeshes } from './furniture-mesh.js';
import { createSurfaceShading } from './surface-materials.js';
import { exposureRange, graphicsPresets } from './graphics.js';
import { boundaryCrowns, createFoliage } from './foliage-mesh.js';
import { createSceneSky } from './scene-sky.js';
import { scaleBounds, bufferSize, createScaleController, requiresScaleReset } from './render-scale.js';
import { rainField } from './rain.js';
import { strikeDuration } from './rifle-melee.js';
import { createPaneledDoor } from './door-visual.js';
import { trimFor, trimKinds } from './trim.js';
import { modelFor } from './weapon-models.js';
import { canvasTexture, createWeaponView } from './weapon-view.js';
import { toolPose } from './tool-handling.js';
import { createToolView, createWorldTools } from './tool-view.js';
import { handlingFor, createHandling, resetHandling, fireKick, stepHandling, weaponPose, shownItem, cycleProgress, ejectsBetween, scopeUp, fieldOfView, lookScale, weaponReady } from './weapon-handling.js';
import { stairDressFor, dressKinds, railWalls } from './stair-dress.js';
import { createScenePost } from './scene-post.js';
import { createSceneEffects } from './scene-effects.js';
import { doorFrame, chooseSwing, garageSide, swingAngle } from './door-swing.js';
import { flipDrift } from './furniture.js';
import { shoving } from './shove.js';
import { createBoxBatch, createShapeBatch } from './scene-batches.js';
import { createRoofMesh } from './roof-mesh.js';
import { createSiteMesh } from './site-mesh.js';
import { createNeighborhoodMesh } from './neighborhood-mesh.js';
import { outskirtHeight } from './site.js';
import { createRouteVisual } from './route-visual.js';
import { fitSunShadow, tuneSunShadow } from './scene-shadows.js';
import { createGpuTimer, renderWithInfo } from './performance-stats.js';
import { wallVisible, trimVisible } from './structure-visibility.js';
import { createMapNavigation } from './map-navigation.js';

// Asset boundary: replace these factories with GLB-backed factories later.
// The simulation only knows positions and collision boxes, never meshes.
export function createScene(canvas, map, preset = graphicsPresets.Medium) {
  // With a neighborhood around the house there is far more to see, and it needs finer depth far off:
  // without it, windows across the lake look torn. Where a browser lacks it, it is simply not used.
  const { outside } = map, sight = outside ? 1000 : 150;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: preset.antialias, reversedDepthBuffer: !!outside });
  let gpuTimer = null, performanceEnabled = false;
  const restoreGpuTimer = () => gpuTimer?.restore();
  canvas.addEventListener('webglcontextrestored', restoreGpuTimer);
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x142421);
  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(0x9baaa0, 0);
  scene.fog = fog;
  const camera = new THREE.OrthographicCamera(-20, 20, 16, -16, 0.1, 150);
  // The overhead views look at the middle of the site, which is not always the origin.
  const middleX = (map.bounds.minX + map.bounds.maxX) / 2, middleZ = (map.bounds.minZ + map.bounds.maxZ) / 2;
  camera.position.set(middleX, 32, middleZ + 25);
  camera.lookAt(middleX, 0, middleZ - 1);
  const firstPerson = new THREE.PerspectiveCamera(76, 1, 0.04, sight);
  firstPerson.rotation.order = 'YXZ';
  scene.add(firstPerson);
  const mapCamera = new THREE.OrthographicCamera(-17, 17, 14, -14, 0.1, 100);
  mapCamera.position.set(middleX, 45, middleZ); mapCamera.up.set(0, 0, -1); mapCamera.lookAt(middleX, 0, middleZ);
  const mapNavigation = createMapNavigation(map.bounds, outside?.limits ?? map.bounds);
  function syncMapCamera() {
    const { position: [x, z], span, aspect } = mapNavigation.view;
    mapCamera.position.set(x, 45, z);
    mapCamera.left = -span * aspect / 2; mapCamera.right = span * aspect / 2;
    mapCamera.top = span / 2; mapCamera.bottom = -span / 2; mapCamera.updateProjectionMatrix();
  }
  let lookSensitivity = 1, lookInvert = 1, roofShown = true;
  let view = 'first', mapOpen = false, yaw = -0.55, pitch = 0, selectedLevel = 0;
  // Weapon handling (src/weapon-handling.js): springs, aim blend, sway and muzzle climb.
  const hand = createHandling();
  let lastYaw = yaw, lastPitch = pitch, scopedNow = false, lookRate = 1, ejectQueued = null, lastCycle = null, flashSize = 1, puffQueued = 0;
  let currentCamera = firstPerson;
  const pointer = new THREE.Vector2();
  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.65);
  const pointerMove = event => {
    const rect = canvas.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    if ((document.pointerLockElement === canvas || (event.buttons & 2) !== 0) && !mapOpen && view === 'first') {
      const turn = 0.002 * lookSensitivity * lookRate;
      yaw -= event.movementX * turn; pitch = THREE.MathUtils.clamp(pitch - event.movementY * turn * lookInvert, -1.35, 1.35);
    }
  };
  canvas.addEventListener('pointermove', pointerMove);
  const structure = buildWallPieces(map);
  const lighting = createSceneLighting(map, structure);
  const sky = createSceneSky(renderer, scene, lighting.sunDirection, outside ? { outline: outside.lake, elevation: 0.03 } : map.scenery?.find(item => item.kind === 'lake'), outside ? 940 : 70);
  // Impact particles, bullet holes, blood, scorch, explosions and fire (src/scene-effects.js).
  const impactEffects = createSceneEffects({ scene, renderer, lighting, map });
  let drawnState = null, muzzleLight = null;
  const ambient=new THREE.HemisphereLight(0xd9ecdf,0x344438,2.5);scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xffebc4, 3.2);
  sun.position.set(...lighting.sunDirection.map(v=>v*35));
  scene.add(sun);
  const materials = {};
  const material = (color, roughness = 0.85) => materials[color] ??= lighting.decorate(new THREE.MeshStandardMaterial({ color, roughness }));
  function box(position, size, color) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material(color));
    mesh.position.set(...position);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
  // Batches have materials of their own: one shared with single objects makes the renderer
  // look its shader up again at every change from one kind to the other.
  function boxBatch(items, color, options) {
    const batch = createBoxBatch(items, lighting.decorate(new THREE.MeshStandardMaterial({ color, roughness: 0.85 })), options);
    scene.add(batch.mesh); return batch;
  }
  const surfaceShading = map.surfaces ? createSurfaceShading(map) : null;
  const ground = box([middleX, -0.4, middleZ], [map.bounds.maxX - map.bounds.minX + 4, 0.7, map.bounds.maxZ - map.bounds.minZ + 4], 0x46564a);
  if (surfaceShading) ground.material = surfaceShading.grass(lighting.decorate(new THREE.MeshStandardMaterial()));
  const scenery = (map.scenery ?? []).map(item => box([item.center[0], elevation(item), item.center[1]], [item.size[0], 0.03, item.size[1]], item.color));
  const banks = scenery.filter((mesh, i) => map.scenery[i].kind === 'bank'); // drawn from the ground only
  if (surfaceShading) banks.forEach(mesh => { mesh.material = ground.material; });
  if (!map.scenery) {
    box([0, -0.03, -4], [20, 0.12, 10], 0x898975);
    box([0, -0.02, 5], [20, 0.12, 6], 0x6b7567);
    const slabs = [];
    for (let x = -9; x < 10; x += 2) for (let z = 2; z < 8; z += 2) slabs.push({ position: [x, 0.05, z + 0.9], size: [1.94, 0.03, 1.94] });
    boxBatch(slabs, 0x748070);
  }
  // Thousands of damageable pieces share a handful of draw calls.
  const hiddenRails = railWalls(map); // drawn as railings instead (src/stair-dress.js)
  const wallBatches = [], wallDisplay = new Uint8Array(structure.length).fill(2);
  let currentSunDirection = lighting.sunDirection;
  const unitBox = new THREE.BoxGeometry(1, 1, 1), instanceTransform = new THREE.Object3D();
  for (const kind of new Set(structure.map(piece => piece.material))) {
    const indices = structure.flatMap((piece, index) => piece.material === kind ? [index] : []);
    const baseColor = ({ ceiling: 0xd8d7cd, timber: 0xa16d3f, drywall: 0xd5ceb5, particleboard: 0xa68552, truss: 0x79512e, earth: 0x59734c, asphalt: 0x6d7076, kerb: 0xb9b7ac, concrete: 0xaaa99d, deck: 0x8c7253, post: 0x5f6b75, trunk: 0x5b4636 })[kind] ?? 0xb7b198;
    const mesh = new THREE.InstancedMesh(unitBox, material(baseColor), indices.length);
    // Maps that declare room finishes (map.surfaces) get textured floors, paint and siding.
    surfaceShading?.dress(mesh, kind, indices.map(index => structure[index]), baseColor, lighting.decorate);
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
    wallBatches.push({ mesh, indices });
  }
  // Painted trim (src/trim.js): one instanced mesh per kind, each box following
  // the visibility of the wall piece it hangs on (convention 3 in POLISH_PLAN.md).
  const trimBatches = [], trimDisplay = new Map();
  if (map.surfaces) {
    const boxes = [...trimFor(map, structure), ...stairDressFor(map, structure)];
    const paint = (color, roughness) => lighting.decorate(new THREE.MeshStandardMaterial({ color, roughness }));
    const finishes = { baseboard: paint(0xf3f0e8, 0.5), casing: paint(0xf3f0e8, 0.5), doorFrame: paint(0xf3f0e8, 0.5), return: paint(0xf3f0e8, 0.55),
      handrail: paint(0x6b4a30, 0.55), newel: paint(0x6b4a30, 0.55), baluster: paint(0x17191b, 0.4), carpet: paint(0xb7a68c, 1), tread: paint(0x8c7253, 0.8), stringer: paint(0x4e4034, 0.85) };
    for (const kind of [...trimKinds, ...dressKinds]) {
      const items = boxes.filter(item => item.kind === kind);
      if (!items.length) continue;
      const mesh = new THREE.InstancedMesh(unitBox, finishes[kind], items.length);
      mesh.castShadow = false; mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
      trimDisplay.set(mesh, new Uint8Array(items.length).fill(2));
      trimBatches.push({ mesh, items });
    }
  }
  // Drawn-only pitched roof (src/roof.js), hidden in the overhead and tactical views.
  const roof = createRoofMesh(map, lighting.decorate);
  if (roof) scene.add(roof);
  // Lawn slopes, retaining walls, porch screens and trees (src/site.js).
  const foliage = createFoliage(lighting.decorate);
  const neighborhood = outside ? createNeighborhoodMesh(map, lighting.decorate, surfaceShading ?? undefined) : null;
  if (neighborhood) scene.add(neighborhood.group);
  const site = createSiteMesh(map, lighting.decorate, surfaceShading ?? undefined, foliage);
  if (site) scene.add(site.group);
  const windowGlass = lighting.decorate(new THREE.MeshStandardMaterial(map.surfaces
    ? { color: 0xb8d8db, transparent: true, opacity: 0.13, roughness: 0.065, metalness: 0.28, side: THREE.DoubleSide, depthWrite: false }
    : { color: 0x8bdce4, transparent: true, opacity: 0.27, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }));
  const windowMeshes = (map.windows ?? []).map(window => {
    const mesh = box(windowCenter(window), windowSize(window), 0x8bdce4);
    mesh.material = windowGlass; mesh.castShadow = false;
    return mesh;
  });
  const windowFrames = (map.windows ?? []).flatMap(window => {
    const horizontal = window.size[0] > window.size[1], center = windowCenter(window), size = windowSize(window), frames = [];
    for (const side of [-1, 1]) {
      const upright = [...center]; upright[horizontal ? 0 : 2] += side * (horizontal ? size[0] : size[2]) / 2;
      frames.push({ window, position: upright, size: [0.09, size[1] + 0.12, 0.09] });
      const rail = [...center]; rail[1] += side * size[1] / 2;
      frames.push({ window, position: rail, size: horizontal ? [size[0], 0.09, 0.12] : [0.12, 0.09, size[2]] });
    }
    return frames;
  });
  const frameBatch = windowFrames.length ? boxBatch(windowFrames, 0x5d6a66) : null;
  const furnitureMaterial = createFurnitureMaterials(lighting.decorate);
  const doorColor = new THREE.Color(map.surfaces ? 0xf1eee5 : 0x92784e);
  const damagedDoorColor = new THREE.Color(0x3f2d20);
  // The batch colours each leaf, so its material is white.
  const leafMaterial = lighting.decorate(surfaceShading ? furnitureMaterial(doorColor.getHex(), 'paintedCabinet').clone() : new THREE.MeshStandardMaterial({ roughness: 0.85 }));
  leafMaterial.color.setHex(0xffffff);
  const leverMaterial = surfaceShading && lighting.decorate(furnitureMaterial(0x694834, 'brushedMetal').clone());
  const doors = map.doors.map(d => {
    if (surfaceShading) {
      const mesh = createPaneledDoor(d, leafMaterial, leverMaterial);
      scene.add(mesh);
      return mesh;
    }
    const mesh = box(doorCenter(d), doorSize(d), 0x92784e);
    mesh.material = leafMaterial; return mesh;
  });
  const levers = doors.map(door => door.getObjectByName('lever')), hasLever = levers.filter(Boolean);
  const leafBatch = doors.length ? createShapeBatch(doors, leafMaterial) : null, leverBatch = hasLever.length ? createShapeBatch(hasLever, leverMaterial) : null;
  for (const batch of [leafBatch, leverBatch]) if (batch) scene.add(batch.mesh);
  const leafColor = new THREE.Color();
  const doorCracks = map.doors.map(d => {
    const horizontal = d.size[0] > d.size[1], half = (horizontal ? d.size[1] : d.size[0]) / 2 + 0.003;
    const points = [];
    const cracks = [[-0.3, 2.1, -0.05, 1.7], [-0.05, 1.7, -0.2, 1.35], [-0.2, 1.35, 0.1, 0.8], [-0.05, 1.7, 0.3, 1.5], [-0.2, 1.35, -0.4, 1.1], [0.1, 0.8, 0.05, 0.5]];
    for (const side of [-1, 1]) for (const [a, y1, b, y2] of cracks) {
      for (const [u, y] of [[a, y1], [b, y2]]) points.push(new THREE.Vector3(d.position[0] + (horizontal ? u : half * side), elevation(d) + y, d.position[1] + (horizontal ? half * side : u)));
    }
    const mesh = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0x281d14, transparent: true })); scene.add(mesh); return mesh;
  });
  // Swinging doors: each leaf and its cracks hang from a pivot at the hinge end, and turn
  // as the simulation says (src/door-motion.js).
  const doorSwings = map.doors.map(() => { const pivot = new THREE.Group(); scene.add(pivot); return { pivot, hinge: 0, angle: 0, hung: [], turned: new THREE.Matrix4() }; });
  let swingState = null;
  function hangDoor(i, hinge) {
    const swingInfo = doorSwings[i], [hx, hz] = doorFrame(map.doors[i]).end(hinge);
    swingInfo.hung = swingInfo.hung.filter(mesh => mesh.parent);   // charges stuck to it
    const leaf = [doors[i], doorCracks[i], ...swingInfo.hung];
    for (const object of leaf) { object.updateWorldMatrix(true, false); scene.attach(object); }
    swingInfo.pivot.rotation.y = 0; swingInfo.pivot.position.set(hx, 0, hz); swingInfo.pivot.updateMatrixWorld(true);
    for (const object of leaf) swingInfo.pivot.attach(object);
    // The handle goes at the other end from the hinges.
    const lever = doors[i].getObjectByName('lever'); if (lever) lever.rotation.y = hinge > 0 ? Math.PI : 0;
    swingInfo.hinge = hinge;
  }
  // A garage door goes up and over instead: it turns about its top edge, into the building.
  map.doors.forEach((door, i) => {
    if (!door.garage) return;
    const swingInfo = doorSwings[i], alongX = door.size[0] >= door.size[1], side = garageSide(map, door);
    swingInfo.pivot.position.set(door.position[0], elevation(door) + doorHeight(door), door.position[1]); swingInfo.pivot.updateMatrixWorld(true);
    for (const object of [doors[i], doorCracks[i]]) swingInfo.pivot.attach(object);
    swingInfo.lift = angle => { swingInfo.pivot.rotation[alongX ? 'x' : 'z'] = (alongX ? -side : side) * angle; };
  });
  function swingDoors(state) {
    doorSwings.forEach((swingInfo, i) => {
      if (swingInfo.lift) { swingInfo.angle = state.leaves?.[i]?.angle ?? 0; swingInfo.lift(swingInfo.angle); return; }
      const door = map.doors[i], leaf = state.leaves?.[i] ?? (swingInfo.hinge ? { hinge: swingInfo.hinge, side: 1, angle: 0 } : { ...chooseSwing(state, map, door, null), angle: 0 });
      if (leaf.hinge !== swingInfo.hinge) hangDoor(i, leaf.hinge);
      swingInfo.angle = leaf.angle;
      swingInfo.pivot.rotation.y = swingAngle(door, leaf.hinge, leaf.side, leaf.angle);
    });
  }
  // What carries a mark on a door from where the leaf hangs shut to where it is now.
  const back = new THREE.Matrix4();
  function doorTurn(i) {
    const { pivot, turned, angle } = doorSwings[i];
    pivot.updateMatrix(); turned.copy(pivot.matrix).multiply(back.makeTranslation(-pivot.position.x, -pivot.position.y, -pivot.position.z));
    return { matrix: turned, angle: pivot.rotation.x + pivot.rotation.y + pivot.rotation.z || angle };
  }
  // The held firearm, its hands and its muzzle flash (src/weapon-view.js).
  const held = createWeaponView({ decorate: lighting.decorate, parent: firstPerson }), flash = held.flash;
  // Spent casings leave the ejection port in world space and are handed to the loose
  // bits in src/scene-effects.js, which bounce them off the house and let them lie (step 6.2).
  const portWorld = new THREE.Vector3(), cameraRight = new THREE.Vector3(), cameraUp = new THREE.Vector3(), cameraBack = new THREE.Vector3(), casingVelocity = new THREE.Vector3();
  function ejectCasing(id) {
    const model = modelFor(id);
    if (!model || !held.portOf(id, portWorld)) return;
    cameraRight.set(1, 0, 0).applyQuaternion(firstPerson.quaternion); cameraUp.set(0, 1, 0).applyQuaternion(firstPerson.quaternion); cameraBack.set(0, 0, 1).applyQuaternion(firstPerson.quaternion);
    casingVelocity.copy(cameraRight).multiplyScalar(1.1 + Math.random() * 0.5).addScaledVector(cameraUp, 1.3 + Math.random() * 0.5).addScaledVector(cameraBack, -0.5);
    impactEffects.casing(portWorld, casingVelocity, model.casing[0], model.casing[1], model.casing[2]);
  }
  // A small smoke puff left at the muzzle; dimmer at dusk and night so it never glows.
  const puffTexture = canvasTexture(64, 64, (g, w, h) => { const glow = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); glow.addColorStop(0, 'rgba(255,255,255,0.8)'); glow.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = glow; g.fillRect(0, 0, w, h); });
  const puffPool = Array.from({ length: 8 }, () => { const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture, color: 0x9a9890, transparent: true, depthWrite: false, opacity: 0 })); sprite.visible = false; scene.add(sprite); return { sprite, life: 0, strength: 0 }; });
  let nextPuff = 0;
  const flashWorld = new THREE.Vector3();
  function stepPuffs(dt, shade) {
    for (const puff of puffPool) {
      if (!puff.sprite.visible) continue;
      puff.life -= dt;
      if (puff.life <= 0) { puff.sprite.visible = false; continue; }
      const age = 1 - puff.life / 0.7;
      puff.sprite.scale.setScalar(0.06 + 0.3 * age); puff.sprite.position.y += dt * 0.25;
      puff.sprite.material.opacity = puff.strength * (1 - age); puff.sprite.material.color.setScalar(0.6 * shade);
    }
  }
  // Tools and throwables (src/tool-view.js): in the hand, and thrown or put down.
  const heldTools = createToolView({ material: held.material, parent: firstPerson });
  const worldTools = createWorldTools({ scene, decorate: lighting.decorate, hang: (mesh, i) => { doorSwings[i].hung.push(mesh); doorSwings[i].pivot.attach(mesh); } });
  let wicks = [];
  const effects = [];
  function shotEffect(shot, state = drawnState) {
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...shot.origin), new THREE.Vector3(...shot.position)]), new THREE.LineBasicMaterial({ color: 0xffdf9a, transparent: true, opacity: 0.85 }));
    scene.add(line); effects.push({ mesh: line, life: 0.075, disposable: true });
    if (!state) return;
    impactEffects.shot(shot, state);
    if (shot.removed?.length) impactEffects.breach(shot.removed.filter(piece => piece && piece.center), state);
  }
  function eventEffect(event, state = drawnState) {
    if (event.type === 'footstep') return;   // heard, not drawn
    if (impactEffects.event(event, state)) return;
    if (event.type === 'guard-shot') {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...event.origin), new THREE.Vector3(...event.position)]), new THREE.LineBasicMaterial({ color: 0xf39a72 }));
      scene.add(line); effects.push({ mesh: line, life: 0.12, disposable: true }); return;
    }
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: event.type === 'flash' ? 0xfff9e0 : event.type === 'heal' ? 0x91edb2 : 0xffb052, transparent: true, opacity: 0.45, wireframe: event.type === 'strike', depthWrite: false }));
    mesh.position.set(...event.position); mesh.scale.setScalar(event.radius ?? 0.3); scene.add(mesh);
    effects.push({ mesh, life: event.type === 'blast' ? 0.25 : 0.15, disposable: true });
  }
  const propMeshes = [], glass = lighting.decorate(new THREE.MeshStandardMaterial({ color: 0xbfe3ea, roughness: 0.1, transparent: true, opacity: 0.28, depthWrite: false }));
  // Kit furniture (src/furniture.js); map.decor is drawn only and never collides.
  const furnished = [...map.props.map((prop, index) => ({ prop, owner: { kind: 'prop', index } })), ...(map.decor ?? []).map((prop, index) => ({ prop, owner: { kind: 'decor', index } }))];
  const furnitureParts = [];
  const fixtureMeshes = new Map();
  for (const { prop, owner } of furnished) {
    if (!isFurniture(prop)) continue;
    const meshes = furnitureMeshes(prop, furnitureMaterial, glass);
    meshes.forEach(mesh => {
      furnitureParts.push({ prop, mesh, owner });
      if (mesh.userData.fixture) fixtureMeshes.set(mesh.position.toArray().join(','), mesh);
    });
  }
  const furnitureRender = batchFurnitureMeshes(furnitureParts);
  furnitureRender.forEach(({ mesh }) => scene.add(mesh));
  // Tipped chairs and stools (src/furniture-tip.js): every part of the piece turns about the
  // floor edge it falls over. Each prop's parts, batched or single, with their standing matrix.
  const propParts = new Map();
  for (const { mesh } of furnitureRender) {
    if (mesh.isInstancedMesh) mesh.userData.owners?.forEach((owner, instance) => { if (owner.kind === 'prop') { if (!propParts.has(owner.index)) propParts.set(owner.index, []); propParts.get(owner.index).push({ mesh, instance, base: mesh.userData.matrices[instance] }); } });
    else if (mesh.userData.owner?.kind === 'prop') { mesh.updateMatrix(); const index = mesh.userData.owner.index; if (!propParts.has(index)) propParts.set(index, []); propParts.get(index).push({ mesh, base: mesh.matrix.clone() }); }
  }
  const tipMatrix = new THREE.Matrix4(), tipStep = new THREE.Matrix4(), tipAxis = new THREE.Vector3(), tipPart = new THREE.Matrix4();
  const tipShown = new Map();   // prop index -> angle drawn
  let tipState = null;
  function placeParts(index, matrix) {
    for (const part of propParts.get(index) ?? []) {
      if (part.instance !== undefined) {
        // A broken piece stays hidden (scale zero); only standing or tipped pieces are placed.
        if (propBroken(tipState, index)) continue;
        part.mesh.setMatrixAt(part.instance, matrix ? tipPart.multiplyMatrices(matrix, part.base) : part.base); part.mesh.instanceMatrix.needsUpdate = true;
      } else {
        part.mesh.matrixAutoUpdate = !matrix;
        if (matrix) { part.mesh.matrix.multiplyMatrices(matrix, part.base); part.mesh.matrixWorldNeedsUpdate = true; }
      }
    }
  }
  // Add a turn of `angle` about `pose` to where a piece already is.
  const turnAbout = ({ pivot, axis }, angle) => tipMatrix.premultiply(tipStep.makeTranslation(-pivot[0], -pivot[1], -pivot[2])).premultiply(tipStep.makeRotationAxis(tipAxis.set(...axis).normalize(), angle)).premultiply(tipStep.makeTranslation(...pivot));
  // Pieces that were pushed, put over on their side (src/shove.js) or knocked down.
  function applyTips(state) {
    if (tipState !== state) { const old = [...tipShown.keys()]; tipState = state; for (const index of old) placeParts(index, null); tipShown.clear(); }
    for (const key of Object.keys({ ...state.shifted, ...state.propTipped })) {
      const index = Number(key), prop = propAt(state, map, index), stood = prop.flipped?.from ?? prop, tip = state.propTipped?.[index], home = map.props[index].position;
      const pose = tip && tipPose(prop, tip, state.elapsed ?? 0), over = prop.flipped ? Math.min(1, (state.elapsed - prop.flipped.at) / shoving.fall) ** 2 : 0;
      const shown = [...prop.position, over, pose?.angle ?? 0].join();
      if (tipShown.get(index) === shown) continue;
      tipShown.set(index, shown);
      tipMatrix.makeTranslation(stood.position[0] - home[0], 0, stood.position[1] - home[1]);
      if (prop.flipped) {
        const { dir, shift } = prop.flipped, drift = flipDrift(prop);
        turnAbout(tipPose(stood, { dir, at: 0 }, 0), over * Math.PI / 2);
        tipMatrix.premultiply(tipStep.makeTranslation(drift[0] + dir[0] * shift * over, 0, drift[1] + dir[1] * shift * over));
      }
      if (pose) turnAbout(pose, pose.angle);
      placeParts(index, tipMatrix);
    }
  }
  for (const [index, prop] of map.props.entries()) {
    if (isFurniture(prop)) continue;
    const firstMesh = scene.children.length, base = elevation(prop);
    const [x, z] = prop.position;
    if (prop.kind === 'bed') {
      // Low frame, mattress, blanket and pillows, with a headboard on the lake side.
      const [w, d] = prop.size, head = z - d / 2;
      box([x, base + 0.15, z], [w, 0.3, d], 0x5a4632);
      box([x, base + 0.42, z], [w - 0.08, 0.24, d - 0.08], 0xe4dfd2);
      box([x, base + 0.5, z + d * 0.17], [w - 0.04, 0.12, d * 0.62], 0x5f7f96);
      for (const side of [-1, 1]) box([x + side * w * 0.24, base + 0.6, head + 0.3], [w * 0.36, 0.12, 0.36], 0xf4f1e8);
      box([x, base + 0.5, head + 0.04], [w, 1.0, 0.08], 0x4a3828);
    } else box([x, base + 0.45, z], [prop.size[0], 0.9, prop.size[1]], prop.kind === 'crate' ? 0x776347 : 0x394e46);
    if (prop.kind === 'planter') {
      const [w,d] = prop.size;
      // Cedar battens on a recessed dark liner, with a projecting top rim.
      const boards = [];
      for (const side of [-1,1]) {
        boards.push({ position:[x,base+.901,z+side*(d/2-.014)], size:[w+.056,.043,.084] },
          { position:[x+side*(w/2-.014),base+.901,z], size:[.084,.043,d-.112] });
        for (let j=0;j<8;j++) {
          const y = base+.094+j*.104;
          boards.push({ position:[x,y,z+side*(d/2+.009)], size:[w+.036,.095,.018] },
            { position:[x+side*(w/2+.009),y,z], size:[.018,.095,d] });
        }
      }
      const wood = furnitureMaterial(0xa87b55,'woodGrain').clone();
      wood.vertexColors = false;
      const edging = createBoxBatch(boards,lighting.decorate(wood,0,{outdoor:true})).mesh;
      scene.add(edging);
      boards.forEach((_,j)=>edging.setColorAt(j,new THREE.Color().setScalar(.87+.12*Math.cos(j*1.7))));
      for (let i = -1; i <= 1; i++) {
        const bush = new THREE.Mesh(foliage.geometry, foliage.material);
        const alongX = prop.size[0] > prop.size[1];
        const offset = i * Math.max(...prop.size) * 0.32;
        bush.position.set(x + (alongX ? offset : 0), base + 1.1, z + (alongX ? 0 : offset));
        bush.scale.set(0.41, 0.52 + i * 0.06, 0.41);
        bush.rotation.y = i * 2;
        bush.castShadow = bush.receiveShadow = true;
        scene.add(bush);
      }
    }
    if (prop.kind === 'table') box([x, base + 0.95, z], [prop.size[0] + 0.15, 0.12, prop.size[1] + 0.15], 0xb6a582);
    propMeshes[index] = scene.children.slice(firstMesh);
  }
  // Broken furniture (POLISH_PLAN 6.5): hidden inside its batch, and a low pile drawn in its place.
  // Damage darkens a piece; decor (TVs, mirrors, rugs) has no pile, it just disappears.
  const debrisPiles = new Map(), furnitureSeen = { state: null, stamp: -1 };
  const pileColors = { soft: 0x756f62, wood: 0x6a4a30, heavy: 0x575b5d, fixture: 0xcfd1cf };
  const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0), tintColor = new THREE.Color();
  function debrisPile(prop, index) {
    const pile = new THREE.Group(), [w, d] = prop.size, base = elevation(prop), color = pileColors[furnitureClass(prop)] ?? 0x666666;
    // A scatter of shards, deterministic per piece, peaking near 0.9 m in the middle.
    for (let i = 0; i < 7; i++) {
      const u = Math.sin(index * 12.9898 + i * 78.233) * 43758.5453, r = u - Math.floor(u), v = (Math.sin(index * 4.1 + i * 9.7) * 9973) % 1;
      const px = (r - 0.5) * w * 0.8, pz = (Math.abs(v) - 0.5) * d * 0.8, height = 0.25 + 0.65 * (1 - Math.min(1, Math.hypot(px / (w / 2), pz / (d / 2))));
      const shard = new THREE.Mesh(unitBox, material(i % 3 === 0 ? color + 0x101010 : color, 1));
      shard.scale.set(Math.max(0.12, w * (0.22 + 0.12 * Math.abs(v))), height, Math.max(0.12, d * (0.25 + 0.1 * r)));
      shard.position.set(prop.position[0] + px, base + height / 2, prop.position[1] + pz);
      shard.rotation.y = r * 3;
      shard.castShadow = true; shard.receiveShadow = true;
      pile.add(shard);
    }
    pile.visible = false; scene.add(pile); debrisPiles.set(index, pile);
  }
  function syncFurniture(state) {
    if (furnitureSeen.state === state && furnitureSeen.stamp === state.propStamp) return;
    // A new mission: last time's rubble goes, since the pieces are back in their places.
    if (furnitureSeen.state !== state) { for (const pile of debrisPiles.values()) scene.remove(pile); debrisPiles.clear(); }
    furnitureSeen.state = state; furnitureSeen.stamp = state.propStamp;
    const health = owner => owner.kind === 'prop' ? [state.propHealth?.[owner.index], state.propMaxHealth?.[owner.index]] : [state.decorHealth?.[owner.index], state.decorMaxHealth?.[owner.index]];
    for (const { mesh } of furnitureRender) {
      if (mesh.isInstancedMesh) {
        const { owners, matrices, state: shown } = mesh.userData;
        let moved = false, tinted = false;
        owners.forEach((owner, instance) => {
          const [now, max] = health(owner), alive = !(now <= 0), tint = alive && Number.isFinite(max) ? 1 - 0.5 * (1 - now / max) : 1;
          if (shown[instance].shown !== Number(alive)) { mesh.setMatrixAt(instance, alive ? matrices[instance] : zeroMatrix); shown[instance].shown = Number(alive); moved = true; }
          if (Math.abs(shown[instance].tint - tint) > 0.04) { mesh.setColorAt(instance, tintColor.setScalar(tint)); shown[instance].tint = tint; tinted = true; }
        });
        if (moved) mesh.instanceMatrix.needsUpdate = true;
        if (tinted && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      } else if (mesh.userData.owner) {
        // Pieces drawn as single meshes (glass, fixtures, lamps) share materials, so the first
        // time one is damaged it gets its own copy, which darkens like the batched pieces do.
        const [now, max] = health(mesh.userData.owner), alive = !(now <= 0);
        mesh.userData.broken = !alive;
        const tint = alive && Number.isFinite(max) ? 1 - 0.5 * (1 - now / max) : 1;
        if (Math.abs((mesh.userData.tint ?? 1) - tint) > 0.04 && mesh.material?.color) {
          if (!mesh.userData.ownMaterial) {
            const shared = mesh.material, own = shared.clone();
            // clone() leaves out the shader patches (lighting, rounded edges); keep them.
            own.onBeforeCompile = shared.onBeforeCompile; own.customProgramCacheKey = shared.customProgramCacheKey;
            mesh.material = own; mesh.userData.ownMaterial = true; mesh.userData.baseColor = shared.color.clone();
          }
          mesh.material.color.copy(mesh.userData.baseColor).multiplyScalar(tint); mesh.userData.tint = tint;
        }
      }
    }
    map.props.forEach((prop, index) => { if (propBroken(state, index) && !debrisPiles.has(index) && isFurniture(prop)) debrisPile(propAt(state, map, index), index); });
  }
  const gridWidth = Math.max(map.bounds.maxX - map.bounds.minX, map.bounds.maxZ - map.bounds.minZ);
  const grid = new THREE.GridHelper(gridWidth, gridWidth, 0x9eb5a2, 0x758b7a);
  grid.position.set(middleX, 0.08, middleZ);
  grid.material.transparent = true;
  grid.material.opacity = 0.16;
  scene.add(grid);
  function label(text, x, z, base = 0) {
    const surface = document.createElement('canvas');
    surface.width = 512; surface.height = 64;
    const ctx = surface.getContext('2d');
    ctx.font = '500 28px monospace'; ctx.fillStyle = '#d0d9c5';
    ctx.textAlign = 'center'; ctx.fillText(text, 256, 40);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(surface), transparent: true, opacity: 0.8, depthTest: false }));
    sprite.position.set(x, base + 0.3, z); sprite.scale.set(6, 0.75, 1);
    scene.add(sprite); return sprite;
  }
  const labels = map.rooms.map(r => label(r.name, r.center[0], r.center[1], elevation(r)));
  // Lamps. Those that are part of a piece of furniture are meshes of their own; the rest are
  // drawn in two batches for each look, one lit and one dark.
  const lampGlow = fixture => 1.5 + fixture.strength;
  const lampMaterial = (fixture, lit) => fixture.id
    ? lighting.decorate(new THREE.MeshStandardMaterial({ color: 0x514d45, emissive: fixture.color, emissiveIntensity: lit ? lampGlow(fixture) : 0 }))
    : new THREE.MeshBasicMaterial({ color: lit ? 0xffd79a : 0x22252a });
  const lampLooks = new Map();
  const electricFixtures = lighting.fixtures.map(fixture => {
    const mesh = fixture.mountedOnFurniture ? fixtureMeshes.get(fixture.position.join(',')) : undefined;
    if (mesh) { mesh.material = lampMaterial(fixture, false); return { show(visible, lit) { mesh.visible = visible; if (fixture.id) mesh.material.emissiveIntensity = lit ? lampGlow(fixture) : 0; else mesh.material.color.setHex(lit ? 0xffd79a : 0x22252a); } }; }
    const key = [fixture.id ? 1 : 0, fixture.color, fixture.strength].join(), look = lampLooks.get(key) ?? { fixture, items: [] };
    lampLooks.set(key, look);
    const index = look.items.push({ position: fixture.position, size: fixture.size ?? [.46, .07, .46] }) - 1;
    return { show(visible, lit) { look.lit.show(index, visible && lit); look.dark.show(index, visible && !lit); } };
  });
  for (const look of lampLooks.values()) for (const kind of ['lit', 'dark']) {
    look[kind] = createBoxBatch(look.items, lampMaterial(look.fixture, kind === 'lit')); scene.add(look[kind].mesh);
  }
  function actor(color) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.9, 4, 8), material(color));
    body.position.y = 0.85; body.castShadow = true; group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), material(0xd5bd91));
    head.position.y = 1.65; group.add(head);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.13), material(color));
    nose.position.set(0.27, 1.15, 0); group.add(nose);
    scene.add(group); return group;
  }
  const player = actor(0x95d9bb);
  const playerLean = new THREE.Vector3(), playerUp = new THREE.Vector3(0,1,0);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.46, 32), new THREE.MeshBasicMaterial({ color: 0x9ef5ca, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.15; player.add(ring);
  const objective = box([map.objective.position[0], elevation(map.objective) + 0.5, map.objective.position[1]], [0.65, 0.7, 0.5], 0xe9b55d);
  // Rings on the tactical map round every room a captive may be in, until they are freed.
  const captiveMarks = (map.captives ?? []).map(place => {
    const mark = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 40), new THREE.MeshBasicMaterial({ color: 0xe9b55d, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    mark.rotation.x = -Math.PI / 2; mark.position.set(place.position[0], elevation(place) + 0.14, place.position[1]); mark.visible = false;
    scene.add(mark);
    return mark;
  });
  const exits = extractionPoints(map).map(exit => {
    const radius = map.extractions ? exit.radius : 1.5;
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius - .1, radius + .1, 48), new THREE.MeshBasicMaterial({ color: 0x9ef5ca, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(exit.position[0], elevation(exit) + 0.13, exit.position[1]);
    scene.add(ring);
    return { exit, ring, label: label('EXTRACT', exit.position[0], exit.position[1] + radius + .7, elevation(exit)) };
  });
  const routeVisual = createRouteVisual(scene), mateRouteVisual = createRouteVisual(scene, 'mate');
  const guards = [], cones = [], routes = [];
  const heatMaterials={};
  const heatMaterial=color=>heatMaterials[color]??=lighting.decorate(new THREE.MeshStandardMaterial({color}),color===0xd5bd91?1:.82);
  // Skinned guard bodies (step 5.1): one shared vertex-colour material, warm in thermal.
  // Each guard's outfit depends on the mission, so its body is rebuilt in draw() when the
  // mission or the guard changes (rebuildGuard below); these start as placeholders.
  const guardBodyMaterial = getGuardBodyMaterials().map(mat => lighting.decorate(mat.clone(), 0.9));
  const lookSeeds = new WeakMap();   // missions without a seed still get one look per deployment
  function rebuildGuard(i, state, guard) {
    const seed = state.missionSeed || (lookSeeds.has(state) ? lookSeeds.get(state) : lookSeeds.set(state, Math.floor(Math.random() * 1e6)).get(state));
    const key = `${seed}:${guard.id}:${!!guard.armored}:${guard.armor}:${guard.gun}`;
    if (guards[i].userData.lookKey === key) return;
    const old = guards[i], fresh = createGuardVisual(heatMaterial, { body: 'skinned', look: guardLook(map.id, guard, seed), bodyMaterial: guardBodyMaterial });
    fresh.userData.lookKey = key; fresh.visible = old.visible;
    scene.remove(old); old.traverse(object => { if (object.isSkinnedMesh) { object.geometry.dispose(); object.skeleton.dispose(); } });
    scene.add(fresh); guards[i] = fresh;
  }
  const captiveVisual = createGuardVisual(heatMaterial, { body: 'skinned', look: captiveLook, bodyMaterial: guardBodyMaterial }); captiveVisual.visible = false; scene.add(captiveVisual);
  const mateVisual = createGuardVisual(heatMaterial, { body: 'skinned', look: mateLook, bodyMaterial: guardBodyMaterial }); mateVisual.visible = false; scene.add(mateVisual);
  // Where your teammate is: a small arrow over their head, seen through walls, and a ring from above.
  const mateArrow = (() => {
    const surface = document.createElement('canvas'); surface.width = surface.height = 64; const ctx = surface.getContext('2d');
    ctx.fillStyle = '#6fc3ff'; ctx.strokeStyle = '#0c2233'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(12, 18); ctx.lineTo(52, 18); ctx.lineTo(32, 48); ctx.closePath(); ctx.stroke(); ctx.fill();
    const picture = new THREE.CanvasTexture(surface); picture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: picture, transparent: true, opacity: 0.85, depthTest: false, sizeAttenuation: false }));
    sprite.scale.set(0.035, 0.035, 1); sprite.renderOrder = 32; sprite.visible = false; scene.add(sprite); return sprite;
  })();
  const mateRing = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.5, 32), new THREE.MeshBasicMaterial({ color: 0x6fc3ff, side: THREE.DoubleSide })); mateRing.rotation.x = -Math.PI / 2; mateRing.visible = false; scene.add(mateRing);
  for (let i = 0; i < 8; i++) {
    const guardVisual = createGuardVisual(heatMaterial); scene.add(guardVisual); guards.push(guardVisual);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(32 * 9), 3));
    const cone = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0xeac777, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false }));
    cone.frustumCulled = false; scene.add(cone); cones.push(cone);
    const routeY = (map.guardElevations?.[i] ?? 0) + 0.16;
    const points = [...map.patrols[i], map.patrols[i][0]].map(p => new THREE.Vector3(p[0], routeY, p[1]));
    const route = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineDashedMaterial({ color: 0xe9bb80, dashSize: 0.3, gapSize: 0.3, transparent: true, opacity: 0.5 }));
    route.computeLineDistances(); scene.add(route); routes.push(route);
  }
  // Original procedural scenery; no downloaded or generated third-party art.
  const trees = [], rows = outside ? 0 : 16;   // a neighborhood has trees of its own
  for (let i = 0; i < rows; i++) {
    const x = i % 2 ? map.bounds.minX - 1 : map.bounds.maxX + 1;
    const z = -15 + Math.floor(i / 2) * 4;
    trees.push([x, z]);
  }
  // A deeper yard carries the rows on toward its far end.
  if (rows) for (let z = -19; z >= map.bounds.minZ + 3; z -= 4) trees.push([map.bounds.maxX + 1, z], [map.bounds.minX - 1, z]);
  trees.push(...map.farTrees ?? []);
  const treeGround = trees.map(place => outskirtHeight(map, place));
  const trunks = trees.map(([x, z], i) => ({ position: [x, treeGround[i] + 0.9, z], size: [0.35, 1.8, 0.35] })), near = trees.length - (map.farTrees?.length ?? 0);
  boxBatch(trunks.slice(0, near), 0x5a5945);
  const farTrunks = map.farTrees ? boxBatch(trunks.slice(near), 0x5a5945).mesh : null; // off the map, so not in overhead views
  const crowns = boundaryCrowns(trees, foliage, treeGround);
  scene.add(crowns);
  // Out in the neighborhood the rain keeps up with the player.
  const openRain = outside && { bounds: { minX: -18, maxX: 18, minZ: -18, maxZ: 18 } };
  function rainOver(area) {
    const drops = rainField(area), geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(drops.positions,3).setUsage(THREE.DynamicDrawUsage));
    const fade = new Uint8Array(drops.positions.length/6*8);
    for (let i=0; i<fade.length; i+=8) fade.set([255,255,255,255,255,255,255,0],i);
    geometry.setAttribute('color',new THREE.BufferAttribute(fade,4,true));
    const mesh = new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({
      color:0xc1d9dc, vertexColors:true, transparent:true, depthWrite:false,
    }));
    scene.add(mesh); return { drops, geometry, mesh };
  }
  const rains = [rainOver(map), ...(openRain ? [rainOver(openRain)] : [])], drops = rains[0].drops;
  let post, finalDt = 0, finalPost = false;
  const frameInfo = { calls: 0, triangles: 0 };
  const renderFinal = () => {
    if (finalPost) post.draw(finalDt);
    else renderer.render(scene, currentCamera);
  };
  const usePost = () => preset.occlusion || preset.bloom || preset.smaa;
  const scale = createScaleController();
  const currentDpr = () => Number.isFinite(window.devicePixelRatio) && window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
  let bounds, cssWidth, cssHeight, displayDpr, appliedRatio, sizeVersion = 0;
  let adjustment = null, pendingAdjustment = null;
  function applyScale() {
    if (!bounds || appliedRatio === scale.ratio) return;
    const before = { width: canvas.width, height: canvas.height };
    const next = bufferSize(cssWidth, cssHeight, scale.ratio);
    appliedRatio = scale.ratio;
    if (before.width === next.width && before.height === next.height) return;
    // Three floors the products without a minimum. Use a one-pixel buffer for
    // subpixel rectangles rather than allocating an invalid zero-size target.
    if (cssWidth * appliedRatio < 1 || cssHeight * appliedRatio < 1) renderer.setDrawingBufferSize(next.width, next.height, 1);
    else renderer.setDrawingBufferSize(cssWidth, cssHeight, appliedRatio);
    post?.resize(canvas.width, canvas.height);
    pendingAdjustment = { reason: scale.reason, before, after: { width: canvas.width, height: canvas.height } };
  }
  function resetScale() {
    if (!bounds) return;
    scale.reset(bounds, preset.targetFps ?? 0);
    applyScale();
  }
  function resize(force = false, previousPreset = preset) {
    const { width, height } = canvas.getBoundingClientRect();
    const dpr = currentDpr(), displayChanged = width !== cssWidth || height !== cssHeight || displayDpr !== dpr;
    if (force !== true && !displayChanged) return;
    const nextBounds = scaleBounds(width, height, dpr, preset);
    if (!displayChanged && !requiresScaleReset(previousPreset, preset, bounds, nextBounds)) return;
    cssWidth = width; cssHeight = height; displayDpr = dpr;
    bounds = nextBounds;
    sizeVersion++;
    if (!bounds) { scale.suspend(); return; }
    appliedRatio = null;
    resetScale();
    const aspect = width / height;
    firstPerson.aspect = aspect; firstPerson.updateProjectionMatrix();
    const halfHeight = Math.max(14, (map.bounds.maxZ - map.bounds.minZ) / 2 + 1, (map.bounds.maxX - map.bounds.minX) / 2 / aspect + 1);
    camera.left = -halfHeight * aspect; camera.right = halfHeight * aspect;
    camera.top = halfHeight; camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    mapNavigation.resize(width, height); syncMapCamera();
  }
  function setGraphics(nextPreset) {
    const previousPreset = preset;
    if (post && ['bloom', 'smaa', 'occlusion'].some(key => !!preset[key] !== !!nextPreset[key])) {
      post.dispose();
      post = null;
    }
    preset = nextPreset;
    const shadows = preset.shadowSize > 0;
    const changed = sun.castShadow !== shadows;
    renderer.shadowMap.enabled = shadows;
    sun.castShadow = shadows;
    if (changed || (shadows && sun.shadow.mapSize.x !== preset.shadowSize)) {
      sun.shadow.dispose();
      sun.shadow.map = sun.shadow.mapPass = null;
      if (shadows) {
        sun.shadow.mapSize.setScalar(preset.shadowSize);
        fitSunShadow(sun, structure);
        tuneSunShadow(sun.shadow);
        sun.shadow.needsUpdate = renderer.shadowMap.needsUpdate = true;
      }
      if (changed) {
        const affected = new Set();
        scene.traverse(({ material }) => {
          if (Array.isArray(material)) material.forEach(m => affected.add(m));
          else if (material) affected.add(material);
        });
        for (const material of affected) material.needsUpdate = true;
      }
    }
    for (const { drops, geometry } of rains) { drops.setDensity(preset.rain); geometry.setDrawRange(0, drops.count * 2); }
    impactEffects.setParticleDensity(preset.particles ?? 'full');
    // Screen-space occlusion on High covers part of what the baked contact shading does.
    lighting.setContactStrength(preset.occlusion ? 0.45 : 0.75);
    resize(true, previousPreset);
  }
  setGraphics(preset);
  const resizeObserver = new ResizeObserver(resize); resizeObserver.observe(canvas);
  const zoomWheel = e => {
    if (view === 'first' && !mapOpen) return;
    e.preventDefault();
    if (mapOpen) {
      const rect = canvas.getBoundingClientRect();
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? rect.height : 1);
      mapNavigation.zoom(Math.exp(THREE.MathUtils.clamp(delta * .002, -2, 2)), (e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height);
      syncMapCamera(); return;
    }
    camera.zoom = THREE.MathUtils.clamp(camera.zoom - e.deltaY * 0.001, 0.7, 1.65);
    camera.updateProjectionMatrix();
  };
  canvas.addEventListener('wheel', zoomWheel, { passive: false });
  const feelOffset = new THREE.Vector3();
  // The overhead views show the house; for someone out in the neighborhood they go along, higher up.
  let followed = false;
  function followFromAbove(position) {
    if (!position && !followed) return;
    const [x, z] = position ?? [middleX, middleZ];
    camera.position.set(x, 32, z + 25);
    followed = !!position;
  }
  function draw(state, rules, dt, controls = {}) {
    lighting.update(state,rules,mapOpen);
    const away = !!outside && !outside.inLot(state.player);
    if (outside) followFromAbove(away ? state.player : null);
    currentCamera = mapOpen ? mapCamera : view === 'first' ? firstPerson : camera;
    firstPerson.position.set(...playerEye(state));
    // Movement feel (src/player-motion.js): drawn only, in first person, never in cover.
    const feel = view === 'first' && !mapOpen && !(state.playerCover && !state.playerCover.peeking) ? controls.feel : null;
    if (feel) firstPerson.position.add(feelOffset.set(Math.cos(yaw) * feel.side, feel.up, -Math.sin(yaw) * feel.side));
    if (view === 'first' && !mapOpen) selectedLevel = Math.max(0, Math.round((state.playerY ?? 0) / 3.2));
    const overview = view !== 'first' || mapOpen;
    const onLevel = object => !overview || Math.round(elevation(object) / 3.2) === selectedLevel;
    electricFixtures.forEach((lamp, i) => {
      const fixture = lighting.fixtures[i];
      const powered = state.powerOn !== false && !state.destroyedLights?.[i]
        && (fixture.kind !== 'porch' || (state.timeOfDay ?? 'day') !== 'day');
      lamp.show(onLevel(fixture), powered);
    });
    // Weapon handling (src/weapon-handling.js). Mouse movement since the last frame
    // drives the look lag; muzzle climb was already added to pitch and yaw by fired().
    const firstView = view === 'first' && !mapOpen;
    const equipped = state.inventory.equipped, shownId = shownItem(state, rules), spec = weapons[shownId], config = state.inventory.weapons[shownId];
    // The exact gun shown: 'pistol:mk23' for the chosen pistol model.
    const shownKey = weaponKey(state.inventory, shownId);
    const steadyHands = state.status === 'active' && weaponReady(state, rules) && !(state.reloadUntil > state.elapsed) && shownId === equipped;
    const rifleAttack = state.rifleStrike && state.elapsed<state.meleeUntil;
    const aimedNow = !!controls.aimed && firstView && !!spec && steadyHands && !rifleAttack;
    const recovery = stepHandling(hand, dt, shownKey, { aimed: aimedNow, look: firstView ? { yaw: yaw - lastYaw, pitch: pitch - lastPitch } : { yaw: 0, pitch: 0 } });
    if (firstView) { yaw += recovery.yaw; pitch = THREE.MathUtils.clamp(pitch + recovery.pitch, -1.35, 1.35); }
    lastYaw = yaw; lastPitch = pitch;
    firstPerson.rotation.set(pitch, yaw, feel ? -feel.roll : 0);
    scopedNow = aimedNow && !!weaponSpec(shownKey)?.scope && scopeUp(hand);
    const scopeView = { scoped: scopedNow, zoom: controls.scopeZoom ?? 4 };
    const fov = fieldOfView(hand, spec ? shownKey : null, scopeView);
    lookRate = lookScale(scopeView);
    if (Math.abs(firstPerson.fov - fov) > 1e-4) { firstPerson.fov = fov; firstPerson.updateProjectionMatrix(); }
    const strike = shownId===state.meleeWeapon && shownId!=='rifle' && state.status==='active'
      ? Math.sin(Math.PI * Math.max(0, Math.min(1, ((state.meleeUntil ?? 0) - state.elapsed) / strikeDuration))) : 0;
    const bob = controls.feel ? controls.feel.weapon : Math.sin(state.elapsed * (controls.running ? 14 : 9)) * (controls.moving ? 0.008 : 0);
    const inCover = !!(state.playerCover && !state.playerCover.peeking);
    const pose = weaponPose(hand, state, rules, shownKey, { bob, cover: inCover, strike });
    const weaponVisible = !!spec && firstView && !scopedNow && !controls.menuVisible;
    const spinning = controls.firing && steadyHands && (state.ammo > 0 || rules.unlimitedAmmo);
    held.show(spec ? shownKey : null, pose, { fitted: !!config?.suppressor, quiet: !!spec && isSuppressed(state.inventory, shownId), spin: spinning ? dt * 35 : 0, visible: weaponVisible });
    held.prepare([state.inventory.primary, state.inventory.alternate].map(id => weaponKey(state.inventory, id)));
    // Tools and throwables (src/tool-handling.js). Carried ones are built ahead, one a frame.
    heldTools.show(shownId, firstView && !controls.menuVisible ? toolPose(hand, state, rules, shownId, { bob, cover: inCover }) : null);
    const carried = Object.keys(state.inventory.items).filter(id => state.inventory.items[id] > 0);
    if (!heldTools.prepare(carried)) worldTools.prepare(carried);
    // Casings leave on the shot (rifle, pistol) or partway through the bolt or pump.
    const cycle = cycleProgress(state, shownKey);
    if (firstView && ejectsBetween(lastCycle, cycle)) ejectCasing(shownKey);
    lastCycle = cycle;
    if (ejectQueued) { if (firstView && ejectQueued === shownKey) ejectCasing(shownKey); ejectQueued = null; }
    // Flash, puff and the brief light on nearby walls.
    const flashAge = hand.time - hand.lastShot, flashing = flashAge < 0.05 && state.status === 'active' && !isSuppressed(state.inventory, shownId) && hand.lastWeapon === shownKey && firstView;
    flash.visible = flashing && weaponVisible;
    if (puffQueued || flashing) { firstPerson.updateMatrixWorld(true); flash.getWorldPosition(flashWorld); }
    if (puffQueued && firstView) {
      const puff = puffPool[nextPuff++ % puffPool.length];
      puff.sprite.position.copy(flashWorld); puff.life = 0.7; puff.strength = puffQueued; puff.sprite.visible = true;
    }
    puffQueued = 0;
    muzzleLight = flashing ? { position: flashWorld.toArray(), color: [1, 0.68, 0.36], strength: flashSize * (1 - flashAge / 0.05), radius: 4.5 } : null;
    stepPuffs(dt, Math.max(0.25, lightingProfile(state.timeOfDay ?? rules.timeOfDay ?? 'day').daylight ?? 1));
    for (let i = effects.length - 1; i >= 0; i--) {
      const effect = effects[i];
      effect.life -= dt;
      if (effect.velocity) { effect.velocity.y -= dt * 8; effect.mesh.position.addScaledVector(effect.velocity, dt); effect.mesh.position.y = Math.max(0.1, effect.mesh.position.y); effect.mesh.rotation.x += dt * 3; }
      if (effect.life <= 0) { scene.remove(effect.mesh); if (effect.disposable) { effect.mesh.geometry.dispose(); effect.mesh.material.dispose(); } effects.splice(i, 1); }
    }
    // Structural display sync.
    for (const { mesh, indices } of wallBatches) {
      let changed = false;
      indices.forEach((index, instance) => {
        const piece = state.wallPieces[index], visible = wallVisible(piece, hiddenRails, overview, selectedLevel);
        if (wallDisplay[index] === visible) return;
        wallDisplay[index] = visible; instanceTransform.position.set(...piece.center); instanceTransform.scale.set(...(visible ? piece.size : [0, 0, 0]));
        instanceTransform.updateMatrix(); mesh.setMatrixAt(instance, instanceTransform.matrix); changed = true;
      });
      if (changed) mesh.instanceMatrix.needsUpdate = true;
    }
    for (const { mesh, items } of trimBatches) {
      const shown = trimDisplay.get(mesh); let changed = false;
      items.forEach((item, instance) => {
        const piece = state.wallPieces[item.piece], visible = trimVisible(piece, overview, selectedLevel);
        if (shown[instance] === visible) return;
        shown[instance] = visible; instanceTransform.position.set(...item.center); instanceTransform.scale.set(...(visible ? item.size : [0, 0, 0]));
        // Sloped stair rails carry a rotation (src/stair-dress.js); everything else is axis-aligned.
        instanceTransform.rotation.set(...(item.rotation ?? [0, 0, 0]));
        instanceTransform.updateMatrix(); mesh.setMatrixAt(instance, instanceTransform.matrix); changed = true;
      });
      if (changed) mesh.instanceMatrix.needsUpdate = true;
    }
    instanceTransform.rotation.set(0, 0, 0);
    windowMeshes.forEach((mesh, i) => { mesh.visible = state.windowHealth[i] > 0 && onLevel(map.windows[i]); });
    windowFrames.forEach((frame, i) => frameBatch.show(i, onLevel(frame.window)));
    propMeshes.forEach((meshes, i) => meshes.forEach(mesh => { mesh.visible = onLevel(map.props[i]) && !(overview && mesh.userData.overhead); }));
    syncFurniture(state);
    applyTips(state);
    furnitureRender.forEach(({ prop, mesh }) => { mesh.visible = onLevel(prop) && !(overview && mesh.userData.overhead) && !mesh.userData.broken; });
    for (const [index, pile] of debrisPiles) pile.visible = propBroken(state, index) && onLevel(map.props[index]);
    wicks = worldTools.sync(state, overview ? 3 : 1);
    const exposed=playerEye(state);
    player.position.set(state.player[0], state.playerY ?? 0, state.player[1]); player.scale.y = state.playerCover&&!state.playerCover.peeking ? 0.51 : state.crouched&&!state.playerCover ? 0.65 : 1;
    playerLean.set(exposed[0]-state.player[0],0,exposed[2]-state.player[1]).applyAxisAngle(playerUp,-player.rotation.y);
    player.children[0].position.set(playerLean.x*.5,.85,playerLean.z*.5);
    player.children[0].quaternion.setFromUnitVectors(playerUp,playerLean.clone().setY(1).normalize());
    player.children[1].position.set(playerLean.x,1.65,playerLean.z);
    player.children[2].position.set(.27+playerLean.x*.6,1.15,playerLean.z*.6);
    player.visible = overview && Math.round((state.playerY ?? 0) / 3.2) === selectedLevel;
    swingDoors(state, dt);
    doors.forEach((mesh, i) => {
      // An open door stays drawn, swung against the wall; only a broken one is gone.
      mesh.visible = state.doorHealth[i] > 0 && onLevel(map.doors[i]);
      const damage = 1 - state.doorHealth[i] / state.doorMaxHealth[i];
      doorSwings[i].pivot.updateWorldMatrix(false, true);
      leafBatch.sync(i, mesh.visible, leafColor.copy(doorColor).lerp(damagedDoorColor, damage));
      if (levers[i]) leverBatch.sync(hasLever.indexOf(levers[i]), mesh.visible);
      doorCracks[i].visible = mesh.visible && damage > 0;
      doorCracks[i].material.opacity = Math.min(1, damage * 2);
    });
    objective.visible = (state.goals ?? ['archive']).includes('archive') && !state.collected && onLevel(map.objective);
    const captive = state.captive, places = captive?.status === 'held' ? captivePlaces(map, state.entryPoint) : [];
    captiveMarks.forEach((mark, i) => { mark.visible = overview && places.includes(map.captives[i]) && onLevel(map.captives[i]); });
    captiveVisual.visible = !!captive && onLevel(captive) && (!overview || captive.status !== 'held' || rules.fullIntel || (distance(captive.position, state.player) < 9 && coverClear(state, map, playerEye(state), guardEye(captive))));
    if (captiveVisual.visible) captiveVisual.userData.update(captive);
    const mate = state.mate; mateVisual.visible = !!mate && onLevel(mate);
    if (mateVisual.visible) mateVisual.userData.update(mate);
    mateArrow.visible = mateVisual.visible && !overview && mate.health > 0; mateRing.visible = mateVisual.visible && overview && mate.health > 0;
    if (mateArrow.visible) mateArrow.position.set(mate.position[0], mate.elevation + 2.1 - (mate.duck ?? 0) * 0.7, mate.position[1]);
    if (mateRing.visible) mateRing.position.set(mate.position[0], mate.elevation + 0.15, mate.position[1]);
    // Marks follow what they sit on: wall pieces, doors (which carry them as they swing), intact furniture, the shown floor.
    drawnState = state;
    impactEffects.update(dt, currentCamera, state, owner => {
      switch (owner.kind) {
        case 'piece': return wallDisplay[owner.index] === 1;
        case 'door': return doors[owner.index]?.visible;
        // Marks do not travel: they go when the piece they were made on is moved.
        case 'prop': return !propBroken(state, owner.index) && onLevel(map.props[owner.index]) && (!owner.place || owner.place === propAt(state, map, owner.index).position);
        case 'decor': return !decorBroken(state, owner.index) && onLevel(map.decor[owner.index]);
        case 'world': return !overview || owner.level === undefined || owner.level === selectedLevel;
        default: return false;
      }
    }, { daylight: Math.max(0.2, lightingProfile(state.timeOfDay ?? rules.timeOfDay ?? 'day').daylight ?? 1), vision: mapOpen ? 'off' : state.inventory.vision, wicks, carried: owner => owner.kind === 'door' ? doorTurn(owner.index) : null });
    lighting.setDynamicLights([...(muzzleLight ? [muzzleLight] : []), ...impactEffects.lights()].slice(0, 4));
    objective.rotation.y += dt * 0.6;
    grid.visible = rules.floorPlan && overview && (mapOpen ? mapNavigation.view.span < 100 : !away); grid.position.y = selectedLevel * 3.2 + 0.08;
    labels.forEach((l, i) => { l.visible = grid.visible && onLevel(map.rooms[i]); });
    const leaves = !state.goals?.includes('walk');   // a walk has no exit
    const exitOpacity = readyToExtract(state) ? 0.7 + Math.sin(state.elapsed * 4) * 0.25 : 0.4;
    for (const { exit, ring, label } of exits) {
      ring.material.opacity = exitOpacity; ring.visible = leaves && onLevel(exit);
      label.visible = leaves && grid.visible && onLevel(exit) && !(mapOpen && map.extractions);
    }
    scenery.forEach(mesh => { mesh.visible = !overview || selectedLevel === 0 && !banks.includes(mesh); });
    routeVisual.update(controls.run, { visible: overview, level: selectedLevel, floors: map.levels?.length ?? 1 });
    mateRouteVisual.update(controls.mateRun, { visible: overview, level: selectedLevel, floors: map.levels?.length ?? 1 });
    if (roof) roof.visible = !overview && roofShown;
    site?.update(overview, selectedLevel);
    neighborhood?.update({ overview, away: away || mapOpen, time: state.timeOfDay ?? rules.timeOfDay ?? 'day' });
    crowns.visible = !overview;
    if (farTrunks) farTrunks.visible = !overview;
    for (let i = 0; i < 8; i++) {
      const guard = state.guards[i];
      if (guard) rebuildGuard(i, state, guard);
      const visible = !!guard && onLevel(guard) && (!overview || rules.fullIntel || state.scanUntil > state.elapsed || (distance(guard.position, state.player) < 9 && coverClear(state,map,playerEye(state),guardEye(guard))));
      guards[i].visible = visible;
      cones[i].visible = visible && !guardDisabled(guard) && rules.showVision && (view !== 'first' || mapOpen);
      routes[i].visible = !!guard && onLevel(guard) && !guardDisabled(guard) && rules.showRoutes && overview;
      if (!guard) continue;
      // Rounds are drawn per mission, so the revealed route follows the guard.
      if (routes[i].userData.path !== guard.path) {
        routes[i].userData.path = guard.path;
        const stops = guard.path.map((p, n) => new THREE.Vector3(p[0], (guard.pathElevations?.[n] ?? guard.patrolElevation ?? 0) + 0.16, p[1]));
        routes[i].geometry.dispose(); routes[i].geometry = new THREE.BufferGeometry().setFromPoints([...stops, stops[0]]); routes[i].computeLineDistances();
      }
      guards[i].userData.update(guard);
      if (!cones[i].visible) continue;
      const reach = rules.sightRange * sightRangeFactor(guard) * openSight(map, guard) + 0.5;
      const boxes = obstacles(map, state.doors, piecesInArea(state.wallPieces, guard.position[0] - reach, guard.position[0] + reach, guard.position[1] - reach, guard.position[1] + reach), false, elevation(guard), 1.8, [], activeProps(state, map));
      cones[i].material.color.setHex(guard.stunnedUntil > state.elapsed ? 0xc7d8ec : ({ retreat: 0xf2ae63, cover: 0xf2ae63, peek: 0xff8067, detain: 0xffd278, gather: 0x77cced, pursue: 0xff8067, return: 0xd6a0e8, hold: 0xd6a0e8, investigate: 0xd6a0e8, search: 0xd6a0e8 })[guard.mode] ?? (guard.suspicion > 0.2 ? 0xff8067 : 0xeac777));
      const range = rules.sightRange * (rules.weather === 'fog' ? 0.6 : rules.weather === 'rain' ? 0.85 : 1) * sightRangeFactor(guard) * openSight(map, guard), half = sightHalfAngle(guard);
      const points = [];
      for (let ray = 0; ray <= 32; ray++) {
        const angle = guard.heading - half + ray / 32 * half * 2;
        let low = 0, high = range;
        for (let j = 0; j < 8; j++) {
          const mid = (low + high) / 2;
          if (lineOfSight(guard.position, [guard.position[0] + Math.cos(angle) * mid, guard.position[1] + Math.sin(angle) * mid], boxes)) low = mid;
          else high = mid;
        }
        points.push([guard.position[0] + Math.cos(angle) * low, guard.position[1] + Math.sin(angle) * low]);
      }
      const positions = cones[i].geometry.attributes.position;
      for (let segment = 0; segment < 32; segment++) {
        positions.setXYZ(segment * 3, guard.position[0], elevation(guard) + 0.12, guard.position[1]);
        positions.setXYZ(segment * 3 + 1, points[segment][0], elevation(guard) + 0.12, points[segment][1]);
        positions.setXYZ(segment * 3 + 2, points[segment + 1][0], elevation(guard) + 0.12, points[segment + 1][1]);
      }
      positions.needsUpdate = true;
    }
    const foggy = rules.weather === 'fog';
    fog.density = foggy && !mapOpen ? 0.018 : 0;
    const time = state.timeOfDay ?? rules.timeOfDay ?? 'day';
    const profile = lightingProfile(time);
    const clearWeather = !rules.weather || rules.weather === 'clear';
    if (currentSunDirection !== profile.direction) {
      currentSunDirection = profile.direction;
      sun.position.set(...currentSunDirection.map(value => value * 35));
      if (sun.castShadow) { fitSunShadow(sun, structure); tuneSunShadow(sun.shadow); }
    }
    const vision=mapOpen?'off':state.inventory.vision??'off';
    const filmic = currentCamera === firstPerson && vision === 'off';
    renderer.toneMapping = filmic ? THREE.AgXToneMapping : THREE.NoToneMapping;
    renderer.toneMappingExposure = (controls.exposure ?? exposureRange.initial) * profile.exposure;
    sky.update(firstPerson, filmic, time, rules.weather, currentSunDirection);
    sun.intensity = mapOpen ? 3.2 : (time === 'day' && !filmic ? 3.2 : profile.sun) * (clearWeather ? 1 : .46);
    sun.color.setHex(mapOpen ? 0xffebc4 : profile.color);
    ambient.intensity = mapOpen ? 2.5 : (time === 'day' && !filmic ? 1.8 : profile.ambient) * (clearWeather ? 1 : .75);
    renderer.setClearColor(vision==='nightvision'?0x031207:vision==='thermal'?0x040711:time==='day'?0x8eaba9:profile.haze);
    fog.color.setHex(vision==='nightvision'?0x123719:vision==='thermal'?0x070b1a:profile.haze);
    rains.forEach(({ drops, geometry, mesh }, i) => {
      mesh.visible = rules.weather === 'rain' && !overview && vision!=='thermal' && (i === 1) === away;
      if (!mesh.visible) return;
      if (i === 1) mesh.position.set(state.player[0], 0, state.player[1]);
      mesh.material.opacity = time==='day' ? .45 : .22;
      drops.advance(dt);
      const attribute = geometry.attributes.position;
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, drops.count * 6);
      attribute.needsUpdate = true;
    });
    if (filmic && usePost()) post ??= createScenePost(renderer, scene, firstPerson, preset);
    if (controls.prepareOnly) {
      // compileAsync starts every shader at once and lets the card work on them side by side.
      if (filmic && usePost()) renderer.setRenderTarget(post.target);
      const ready = renderer.compileAsync(scene, currentCamera);
      renderer.setRenderTarget(null);
      return ready;
    }
    adjustment = pendingAdjustment;
    pendingAdjustment = null;
    finalDt = dt; finalPost = Boolean(filmic && usePost());
    const timing = performanceEnabled && controls.performanceFrameId !== undefined && gpuTimer?.begin(controls.performanceFrameId);
    try { renderWithInfo(renderer.info, renderFinal, frameInfo); }
    finally { if (timing) gpuTimer.end(); }
  }
  return {
    draw, shotEffect, eventEffect, setGraphics, resetScale, applyScale,
    sampleScale: now => { if (bounds) scale.sample(now); },
    suspendScale: () => scale.suspend(),
    checkDisplay: () => {
      if (displayDpr !== currentDpr()) resize();
      return sizeVersion;
    },
    // Get everything the first picture needs ready without drawing it, so it does not freeze the page.
    prepare: (state, rules, controls = {}) => draw(state, rules, 0, { ...controls, prepareOnly: true }),
    // A shot left the gun (once per trigger pull, not per pellet). With climb on,
    // the aim lifts; the weapon kicks, flashes and ejects either way.
    fired: (id, { aimed = false, crouched = false, climb = true, suppressed = false } = {}) => {
      const lift = fireKick(hand, id, { aimed, crouched, climb: climb && view === 'first' && !mapOpen });
      yaw += lift.yaw; pitch = THREE.MathUtils.clamp(pitch + lift.pitch, -1.35, 1.35);
      lastYaw = yaw; lastPitch = pitch;
      flashSize = ({ 'pistol:mk23': 0.9, 'sniper:tac50': 1.6, 'sniper:m107a1': 1.6, 'smg:mp5k': 0.85 })[id] ?? ({ shotgun: 1.4, sniper: 1.25, pistol: 0.75, minigun: 0.9, dmr: 1.15, smg: 0.75, lmg: 1.05 })[baseWeapon(id)] ?? 1;
      flash.rotation.z = Math.random() * Math.PI; flash.scale.setScalar(flashSize * (0.8 + Math.random() * 0.4));
      if (!handlingFor(id)?.cycle && id !== 'minigun') ejectQueued = id;
      puffQueued = suppressed ? 0.1 : 0.22;
    },
    // For sound (step 6.4): casing and debris landings and bullet impacts since the last call.
    takeLandings: () => impactEffects.takeLandings(),
    takeImpacts: () => impactEffects.takeImpacts(),
    // For preview pages: how many marks and chips are alive.
    effectCounts: () => impactEffects.count(),
    // True while the sniper scope overlay should show (the scope has reached the eye).
    scoped: () => scopedNow,
    // For preview pages: 0 turns the baked contact shading off.
    setContactShading: strength => lighting.setContactStrength(strength),
    // Preview switch for before/after comparisons of baseboards and casings.
    setTrim: on => trimBatches.forEach(({ mesh }) => { mesh.visible = !!on; }),
    setRoof: on => { roofShown = !!on; },
    capturingLight: lighting.capturing,
    setPerformanceEnabled: enabled => {
      performanceEnabled = Boolean(enabled);
      if (performanceEnabled && !gpuTimer) gpuTimer = createGpuTimer(renderer.getContext());
      if (!performanceEnabled) gpuTimer?.reset();
    },
    resetPerformance: () => gpuTimer?.reset(),
    pollGpu: () => gpuTimer?.poll() ?? [],
    gpuDisjoint: () => gpuTimer?.disjoint() ?? true,
    renderStats: () => ({
      calls: frameInfo.calls,
      triangles: frameInfo.triangles,
      shadows: { enabled: renderer.shadowMap.enabled, sunCasts: sun.castShadow, size: sun.castShadow ? sun.shadow.mapSize.x : 0 },
      limited: scale.limited, adjustment, textures: renderer.info.memory.textures,
      rainCount: drops.count, geometries: renderer.info.memory.geometries,
      programs: renderer.info.programs.length, pendingQueries: gpuTimer?.pending() ?? 0,
      post: post?.effects ?? null,
      width: canvas.width,
      height: canvas.height,
    }),
    dispose: () => {
      gpuTimer?.dispose(); canvas.removeEventListener('webglcontextrestored', restoreGpuTimer);
      post?.dispose(); sky.dispose(); lighting.dispose(); surfaceShading?.dispose(); impactEffects.dispose();
      resizeObserver.disconnect(); canvas.removeEventListener('pointermove', pointerMove); canvas.removeEventListener('wheel', zoomWheel);
      const geometries = new Set(), sceneMaterials = new Set(Object.values(materials)), textures = new Set();
      scene.traverse(object => {
        if (object.isInstancedMesh || object.isBatchedMesh) object.dispose();
        if (object.isSkinnedMesh) object.skeleton.dispose();
        if (object.geometry) geometries.add(object.geometry);
        if (object.material) for (const mat of Array.isArray(object.material) ? object.material : [object.material]) sceneMaterials.add(mat);
        object.shadow?.map?.dispose();
      });
      for (const mat of sceneMaterials) { for (const value of Object.values(mat)) if (value?.isTexture) textures.add(value); mat.dispose(); }
      for (const texture of textures) texture.dispose();
      for (const geometry of geometries) geometry.dispose();
      // The next scene draws on the same canvas and expects its depth the usual way round.
      if (outside) renderer.state.reset();
      renderer.dispose();
    },
    face: (x, z) => { if (x || z) player.rotation.y = -Math.atan2(z, x); },
    setView: value => { view = value; },
    setMap: (value, state) => {
      mapOpen = value;
      if (value) {
        if (outside && state && !outside.inLot(state.player)) mapNavigation.overview(); else mapNavigation.house();
        syncMapCamera();
      }
    },
    mapZoom: factor => { mapNavigation.zoom(factor); syncMapCamera(); },
    mapPan: (dx, dy) => { mapNavigation.pan(dx, dy); syncMapCamera(); },
    mapOverview: () => { mapNavigation.overview(); syncMapCamera(); },
    mapHouse: () => { mapNavigation.house(); syncMapCamera(); },
    mapCenter: point => { mapNavigation.centerOn(point); syncMapCamera(); },
    mapProject: point => mapNavigation.project(point),
    mapHeading: () => view === 'first' ? -yaw : Math.PI / 2 - player.rotation.y,
    getFloor: () => selectedLevel,
    setFloor: level => { selectedLevel = Math.max(0, Math.min((map.levels?.length ?? 1) - 1, Math.trunc(level) || 0)); },
    cycleFloor: () => { selectedLevel = (selectedLevel + 1) % (map.levels?.length ?? 1); return map.levels?.[selectedLevel]?.name ?? 'Ground floor'; },
    // Mouse look scale and vertical inversion (src/settings.js).
    setLook: ({ sensitivity = 1, invertY = false } = {}) => { lookSensitivity = sensitivity; lookInvert = invertY ? -1 : 1; },
    look: (horizontal, vertical) => { if (view === 'first' && !mapOpen) { yaw -= horizontal; pitch = THREE.MathUtils.clamp(pitch + vertical, -1.35, 1.35); } },
    reset: (heading = -0.55) => { impactEffects.reset(); yaw = lastYaw = heading; pitch = lastPitch = 0; resetHandling(hand); lastCycle = null; ejectQueued = null; puffQueued = 0; for (const puff of puffPool) puff.sprite.visible = false; selectedLevel = 0; for (const effect of effects) { scene.remove(effect.mesh); if (effect.disposable) { effect.mesh.geometry.dispose(); effect.mesh.material.dispose(); } } effects.length = 0; },
    movement: (x, z) => view === 'first' ? [x * Math.cos(yaw) + z * Math.sin(yaw), -x * Math.sin(yaw) + z * Math.cos(yaw)] : [x, z],
    aim: state => {
      const origin = playerEye(state);
      if (view === 'first') return { origin, direction: [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)] };
      plane.constant = -eyeHeight(state); raycaster.setFromCamera(pointer, mapOpen ? mapCamera : camera);
      const target = raycaster.ray.intersectPlane(plane, new THREE.Vector3());
      return { origin, direction: target ? [target.x - origin[0], 0, target.z - origin[2]] : [0, 0, -1] };
    },
  };
}
