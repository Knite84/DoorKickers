// Runs in the browser for scripts/views.mjs: draws the comparison views with the game's own
// renderer. Seeds, time steps and randomness are fixed, so two sets differ only where the
// game does. To compare fairly, add views at the end and leave the existing ones alone.
import { createScene } from '/src/scene.js';
import { createMission } from '/src/simulation.js';
import { damageGuard } from '/src/combat.js';
import { stepBodies } from '/src/npc-body.js';
import { playerEye } from '/src/world.js';
import { defaults } from '/src/rules.js';
import { defaultLoadout, defaultModels, weapons } from '/src/kit.js';
import { graphicsPresets } from '/src/graphics.js';
import { martelli } from '/src/maps/martelli.js';
import { newhaven } from '/src/maps/newhaven.js';
import { toolModels } from '/src/tool-models.js';

const DT = 1 / 60, SEED = 77;
// Plan units of the Martelli drawings to metres, as in scripts/interior-preview.html.
const metres = ([x, z]) => [(x - 600) * 0.02, (z - 500) * 0.02];
// The second house has its own drawing units, as in src/maps/newhaven.js; its views set `house`.
const newhavenMetres = ([x, z]) => [(x - 512) * 0.026, (z - 420) * 0.026];
// Open floor in the great room, beside the sofa; and the driveway, for distance.
const openFloor = { at: [470, 470], look: [520, 230], level: 1, pitch: -0.12 };
const driveway = { at: [300, 1650], look: [330, 930], level: 1, pitch: -0.04 };

export const views = [
  { name: 'guard-close', ...openFloor, pitch: -0.05, guard: { distance: 1.3 } },
  { name: 'guard-3m', ...openFloor, guard: { distance: 3 } },
  { name: 'guard-10m', ...driveway, guard: { distance: 10 } },
  { name: 'guard-armored-close', ...openFloor, pitch: -0.05, guard: { distance: 1.3, armored: true } },
  { name: 'guard-vest-close', ...openFloor, pitch: -0.05, guard: { distance: 1.3, armored: true, armor: 'vest' } },
  { name: 'guard-armored-10m', ...driveway, guard: { distance: 10, armored: true } },
  { name: 'guard-aiming-front', ...openFloor, pitch: -0.05, guard: { distance: 1.8, aiming: true } },
  { name: 'guard-aiming-side', ...openFloor, pitch: -0.05, guard: { distance: 1.8, aiming: true, turn: Math.PI / 2 } },
  { name: 'guard-smg-carried', ...openFloor, pitch: -0.05, guard: { distance: 1.8, gun: 'smg', turn: 0.6 } },
  { name: 'guard-smg-aiming-front', ...openFloor, pitch: -0.05, guard: { distance: 1.8, gun: 'smg', aiming: true } },
  { name: 'guard-smg-aiming-side', ...openFloor, pitch: -0.05, guard: { distance: 1.8, armored: true, gun: 'smg', aiming: true, turn: Math.PI / 2 } },
  { name: 'guard-smg-reloading', ...openFloor, pitch: -0.05, guard: { distance: 1.8, gun: 'smg', weapon: 'reloading', turn: 0.6 } },
  { name: 'guard-fallen', ...openFloor, pitch: -0.6, guard: { distance: 2, fallen: true } },
  ...Object.keys(weapons).map(id => ({ name: `weapon-${id}`, ...openFloor, weapon: id })),
  { name: 'room-great-room', at: [470, 470], look: [620, 230], level: 1, pitch: -0.18 },
  { name: 'room-kitchen', at: [440, 300], look: [390, 470], level: 1, pitch: -0.3 },
  { name: 'house-front', at: [677, 1100], look: [677, 500], level: 1, pitch: 0.12 },
  ...Object.keys(toolModels).map(id => ({ name: `tool-${id}`, ...openFloor, tool: id })),
  { name: 'guard-armored-aiming', ...openFloor, pitch: -0.05, guard: { distance: 1.8, armored: true, aiming: true } },
  { name: 'guard-vest-aiming', ...openFloor, pitch: -0.05, guard: { distance: 1.8, armored: true, armor: 'vest', aiming: true, turn: Math.PI / 2 } },
  { name: 'guard-armored-fallen', ...openFloor, pitch: -0.6, guard: { distance: 2, armored: true, fallen: true } },
  { name: 'guard-vest-fallen', ...openFloor, pitch: -0.6, guard: { distance: 2, armored: true, armor: 'vest', fallen: true } },
  ...Object.entries({
    front: { at: [600, 930], look: [560, 500], y: 2.66, pitch: 0.12 }, driveway: { at: [420, 980], look: [300, 740], y: 2.66, pitch: 0.08 },
    back: { at: [560, -160], look: [600, 140], y: 0.54, pitch: 0.12 }, pit: { at: [690, 20], look: [540, 130], y: 0, pitch: 0.05 },
    foyer: { at: [668, 478], look: [610, 330], y: 3.2, pitch: -0.08 }, 'great-room': { at: [515, 355], look: [690, 220], y: 3.2, pitch: -0.15 },
    kitchen: { at: [488, 190], look: [380, 330], y: 3.2, pitch: -0.18 }, 'primary-bath': { at: [790, 290], look: [880, 420], y: 3.2, pitch: -0.25 },
    'primary-bedroom': { at: [728, 255], look: [850, 140], y: 3.2, pitch: -0.15 }, stairs: { at: [385, 141], look: [290, 110], y: 3.2, pitch: -0.35 },
    'family-room': { at: [385, 345], look: [660, 190], y: 0, pitch: -0.12 }, pub: { at: [455, 350], look: [570, 470], y: 0, pitch: -0.15 },
    storage: { at: [735, 400], look: [840, 530], y: 0, pitch: -0.15 }, garage: { at: [460, 740], look: [250, 480], y: 2.66, pitch: -0.05 },
  }).map(([name, view]) => ({ name: `newhaven-${name}`, house: 'newhaven', ...view })),
  { name: 'guard-winded', ...openFloor, pitch: -0.2, guard: { distance: 1.8, armored: true, winded: true, turn: 0.5 } },
];

function seededRandom(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export async function startViews(canvas) {
  Math.random = seededRandom(SEED);
  // Each house gets its own canvas and scene, made when a view first asks for it.
  const houses = { martelli: { map: martelli, metres, canvas, scene: createScene(canvas, martelli, graphicsPresets.High) } };
  function houseFor(id) {
    if (!houses[id]) { const own = canvas.cloneNode(); canvas.after(own); houses[id] = { map: newhaven, metres: newhavenMetres, canvas: own, scene: createScene(own, newhaven, graphicsPresets.High) }; }
    return houses[id];
  }
  const nextFrame = () => new Promise(resolve => setTimeout(resolve));

  async function draw(view) {
    Math.random = seededRandom(SEED);
    const { map, metres, canvas, scene } = houseFor(view.house ?? 'martelli');
    const rules = { ...defaults, guardCount: view.guard ? 1 : 0, armoredGuards: view.guard?.armored ? 1 : 0, armorType: view.guard?.armor ?? 'plate', missionSeed: SEED, guardGuns: view.guard?.gun === 'smg' ? 'smgs' : 'pistols' };
    const kit = defaultLoadout();
    if (view.weapon) { kit.primary = view.weapon; kit.alternate = view.weapon === 'pistol' ? 'rifle' : 'pistol'; if (defaultModels[view.weapon]) kit.weapons[view.weapon].model = defaultModels[view.weapon]; }
    const state = createMission(map, rules, kit);
    state.status = 'active';
    state.player = metres(view.at); state.playerY = view.y ?? view.level * 3.2;
    const [x, z] = metres(view.look), dx = x - state.player[0], dz = z - state.player[1], length = Math.hypot(dx, dz);
    scene.setView('first'); scene.reset(Math.atan2(-dx, -dz)); scene.look(0, view.pitch);
    if (view.guard) {
      const guard = state.guards[0], { distance, armored, aiming, fallen, winded, weapon, turn = 0 } = view.guard;
      guard.position = [state.player[0] + dx / length * distance, state.player[1] + dz / length * distance];
      guard.elevation = state.playerY; guard.armored = !!armored; guard.stride = 0; if (weapon) guard.weapon = { rounds: 0, state: weapon, until: 1e9 };
      guard.heading = Math.atan2(-dz, -dx) + turn;
      if (aiming) guard.aimTarget = turn ? [guard.position[0] + Math.cos(guard.heading) * 5, guard.elevation + 1.5, guard.position[1] + Math.sin(guard.heading) * 5] : playerEye(state);
      if (winded) { guard.fallen = guard.down = true; guard.duck = 1; }
      if (fallen) {
        damageGuard(state, guard, 200, { zone: 'chest', direction: [dx / length, 0, dz / length] });
        for (let time = 0; time < 5; time += DT) { state.elapsed += DT; stepBodies(state, map, DT); }
      }
    }
    if (view.weapon || view.tool) state.inventory.equipped = view.weapon ?? view.tool;
    // Let the light field finish and the weapon settle into the hands. Pause only before a draw:
    // the browser clears the canvas at a pause, and the picture is copied right after the last one.
    for (let frame = 0; frame < 90 || scene.capturingLight() && frame < 1500; frame++) {
      if (frame % 15 === 0) await nextFrame();
      state.elapsed += DT;
      scene.draw(state, { ...rules, timeOfDay: state.timeOfDay }, DT, { exposure: 1.2, menuVisible: !view.weapon && !view.tool });
    }
    const { calls, triangles } = scene.renderStats();
    return { name: view.name, calls, triangles, picture: canvas.toDataURL('image/jpeg', 0.88) };
  }
  return { names: views.map(view => view.name), draw: name => draw(views.find(view => view.name === name)) };
}
