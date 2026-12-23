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
import { toolModels } from '/src/tool-models.js';

const DT = 1 / 60, SEED = 77;
// Plan units of the Martelli drawings to metres, as in scripts/interior-preview.html.
const metres = ([x, z]) => [(x - 600) * 0.02, (z - 500) * 0.02];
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
];

function seededRandom(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export async function startViews(canvas) {
  Math.random = seededRandom(SEED);
  const scene = createScene(canvas, martelli, graphicsPresets.High);
  const nextFrame = () => new Promise(resolve => setTimeout(resolve));

  async function draw(view) {
    Math.random = seededRandom(SEED);
    const rules = { ...defaults, guardCount: view.guard ? 1 : 0, armoredGuards: view.guard?.armored ? 1 : 0, armorType: view.guard?.armor ?? 'plate', missionSeed: SEED };
    const kit = defaultLoadout();
    if (view.weapon) { kit.primary = view.weapon; kit.alternate = view.weapon === 'pistol' ? 'rifle' : 'pistol'; if (defaultModels[view.weapon]) kit.weapons[view.weapon].model = defaultModels[view.weapon]; }
    const state = createMission(martelli, rules, kit);
    state.status = 'active';
    state.player = metres(view.at); state.playerY = view.level * 3.2;
    const [x, z] = metres(view.look), dx = x - state.player[0], dz = z - state.player[1], length = Math.hypot(dx, dz);
    scene.setView('first'); scene.reset(Math.atan2(-dx, -dz)); scene.look(0, view.pitch);
    if (view.guard) {
      const guard = state.guards[0], { distance, armored, aiming, fallen, turn = 0 } = view.guard;
      guard.position = [state.player[0] + dx / length * distance, state.player[1] + dz / length * distance];
      guard.elevation = state.playerY; guard.armored = !!armored; guard.stride = 0;
      guard.heading = Math.atan2(-dz, -dx) + turn;
      if (aiming) guard.aimTarget = turn ? [guard.position[0] + Math.cos(guard.heading) * 5, guard.elevation + 1.5, guard.position[1] + Math.sin(guard.heading) * 5] : playerEye(state);
      if (fallen) {
        damageGuard(state, guard, 200, { zone: 'chest', direction: [dx / length, 0, dz / length] });
        for (let time = 0; time < 5; time += DT) { state.elapsed += DT; stepBodies(state, martelli, DT); }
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
