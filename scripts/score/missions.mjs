// Scoreboard bots: simple players taking the real route to the objective and back
// through the real simulation. Seeds are fixed, so the same code gives the same result.
// The `fights` one heads for the nearest guard and shoots whoever it can see, 0.6 s after
// seeing them and about 2 degrees off, which stands in for a middling player; it sees about 105 degrees ahead, and uses no
// cover and no equipment.
// The `careful` ones back away along the path they came by whenever a guard within 6 m is
// turned their way, or any guard is within 2 m, and go on a second after that ends. Bumping into a guard counts, as it does for you.
// The others never look where the guards are, and walk into them. The `planned` ones vary their way
// in and timing, and guards ignore their bumps, as if they had stepped round. Read all of
// these as changes from the last version, not as how hard the game is for a person.
// They open and unlock doors instantly, which flatters them a little.
import { createMission, distance, interact, stepMission } from '../../src/simulation.js';
import { defaults } from '../../src/rules.js';
import { resolveMap } from '../../src/maps/index.js';
import { mateFate, orderMate } from '../../src/teammate.js';
import { readyToExtract } from '../../src/objectives.js';
import { missions, missionMap, missionRules } from '../../src/missions.js';
import { fireWeapon, reload } from '../../src/weapons.js';
import { segmentClear } from '../../src/combat.js';
import { guardDisabled } from '../../src/npc-body.js';
import { playerEye } from '../../src/world.js';
import { findGuardPath } from '../../src/navigation.js';
import { equip } from '../../src/kit.js';
import { seededRandom } from '../../src/guard-traits.js';
import { hearFootstep } from '../../src/combat.js';
import { createMotion, observeMotion } from '../../src/player-motion.js';

const DT = 1 / 30, TIME_LIMIT = 240, STUCK_AFTER = 12;

export const botRuns = [
  { key: 'martelli unarmed, running, 3 guards', map: 'martelli', armed: false, pace: 'run', guards: 3 },
  { key: 'martelli unarmed, running, 8 guards', map: 'martelli', armed: false, pace: 'run', guards: 8 },
  { key: 'martelli unarmed, walking, 8 guards', map: 'martelli', armed: false, pace: 'walk', guards: 8 },
  { key: 'martelli unarmed, creeping, 3 guards', map: 'martelli', armed: false, pace: 'creep', guards: 3 },
  { key: 'martelli unarmed, creeping with a plan, 3 guards', map: 'martelli', armed: false, pace: 'creep', planned: true, guards: 3 },
  { key: 'martelli unarmed, creeping with a plan, 8 guards', map: 'martelli', armed: false, pace: 'creep', planned: true, guards: 8 },
  { key: 'martelli rescue, creeping with a plan, 3 guards', map: 'martelli', armed: false, pace: 'creep', planned: true, guards: 3, objective: 'rescue' },
  { key: 'martelli armed, running, 3 guards', map: 'martelli', armed: true, pace: 'run', guards: 3 },
  { key: 'martelli armed, running, 8 guards', map: 'martelli', armed: true, pace: 'run', guards: 8 },
  ...Object.keys(missions).map(id => ({ key: `mission ${missions[id].name}, ${missions[id].rules.objective === 'clear' ? 'fighting' : 'creeping carefully'}`, mission: id, armed: missions[id].rules.objective === 'clear', fights: missions[id].rules.objective === 'clear', pace: missions[id].rules.objective === 'clear' ? 'walk' : 'creep', planned: true, careful: missions[id].rules.objective !== 'clear' })),
  { key: 'lodge unarmed, running, 8 guards', map: 'lodge', armed: false, pace: 'run', guards: 8 },
];

// A different plan for each seed: a way in, how long to wait first, and two pauses on the way.
function planFor(map, seed) {
  const random = seededRandom(seed * 1000), entries = Object.keys(map.entries ?? {});
  return { entry: entries[Math.floor(random() * entries.length)], pauses: [[0, random() * 20], [5 + random() * 15, random() * 15], [25 + random() * 20, random() * 15]] };
}
const watching = (guard, player) => { const away = distance(guard.position, player); return away < 2 || ((player[0] - guard.position[0]) * Math.cos(guard.heading) + (player[1] - guard.position[1]) * Math.sin(guard.heading)) / away > 0.2; };
function shoot(state, map, rules, hunter, time) {
  const eye = playerEye(state);
  const ahead = guard => { const x = guard.position[0] - state.player[0], z = guard.position[1] - state.player[1], away = Math.hypot(x, z); return away < 1.5 || (x * hunter.facing[0] + z * hunter.facing[1]) / away > 0.6; };
  const seen = state.guards.filter(guard => !guardDisabled(guard) && ahead(guard)).map(guard => ({ guard, at: [guard.position[0], (guard.elevation ?? 0) + (guard.armor === 'plate' ? 1.65 : 1.25) - (guard.duck ?? 0) * 0.65, guard.position[1]] }))
    .filter(({ at }) => segmentClear(state, map, eye, at, -1, { glass: false })).sort((a, b) => distance(a.guard.position, state.player) - distance(b.guard.position, state.player))[0];
  if (!seen) { hunter.since = null; return false; }
  hunter.since ??= time;
  const turn = [seen.guard.position[0] - state.player[0], seen.guard.position[1] - state.player[1]], size = Math.hypot(...turn) || 1;
  hunter.facing = turn.map(v => v / size);
  if (state.ammo === 0) reload(state);
  else if (time - hunter.since > 0.6) {
    const away = Math.hypot(...seen.at.map((v, i) => v - eye[i])), wobble = () => (hunter.random() + hunter.random() - 1) * 0.08 * away;
    fireWeapon(state, map, rules, eye, seen.at.map((v, i) => (v - eye[i] + wobble()) / away));
  }
  return true;
}
export function playMission({ map: mapId, mission = null, armed, pace, guards, planned = false, fights = false, careful = false, objective = 'archive', team = 'none' }, seed) {
  const map = mission ? missionMap(mission) : resolveMap(mapId), rules = { ...(mission ? missionRules(defaults, mission) : { ...defaults, guardCount: guards, objective }), missionSeed: seed * 131, teammate: team };
  const hunter = { random: seededRandom(seed * 77 + 5), since: null, hideUntil: 0, trail: [], facing: [0, map.entries[rules.entryPoint]?.yaw ? 1 : -1] };
  const plan = planned ? planFor(map, seed) : null;
  if (plan?.entry) rules.entryPoint = plan.entry;
  const pauses = plan?.pauses.map(([at, seconds]) => ({ at, seconds })) ?? [];
  let moving = 0;   // seconds spent on the move
  const state = createMission(map, rules), motion = createMotion();
  state.status = 'active';
  equip(state, armed ? 'rifle' : 'unarmed');
  if (state.mate) orderMate(state, 'follow');
  let route = null, goal = null, time = 0, tick = 0, spotted = false, detained = false, rested = [...state.player], still = 0;
  while (state.status === 'active' && time < TIME_LIMIT && still <= STUCK_AFTER) {
    time += DT;
    const prey = fights ? state.guards.filter(guard => !guardDisabled(guard)).sort((a, b) => distance(a.position, state.player) + Math.abs((a.elevation ?? 0) - state.playerY) * 4 - distance(b.position, state.player) - Math.abs((b.elevation ?? 0) - state.playerY) * 4)[0] : null;
    const target = readyToExtract(state) ? map.extraction : prey ?? state.captive ?? map.objective;
    const engaged = fights && shoot(state, map, rules, hunter, time);
    if (!route || goal !== target || tick++ % 45 === 0) {
      route = findGuardPath(state, map, state.player, state.playerY, target.position, target.elevation ?? 0);
      goal = target;
    }
    while (route?.length && distance(state.player, route[0].position) < 0.2) route.shift();
    const onward = route?.[0]?.position ?? target.position;
    if (careful) {
      if (!hunter.trail.length || distance(hunter.trail.at(-1), state.player) > 0.25) hunter.trail.push([...state.player]);
      if (state.guards.some(guard => !guardDisabled(guard) && Math.abs((guard.elevation ?? 0) - state.playerY) < 1 && distance(guard.position, state.player) < 6 && watching(guard, state.player) && segmentClear(state, map, playerEye(state), [guard.position[0], (guard.elevation ?? 0) + 1.4, guard.position[1]], -1, { glass: false }))) hunter.hideUntil = time + 1;
    }
    const hiding = careful && time < hunter.hideUntil;
    if (hiding) while (hunter.trail.length > 1 && distance(hunter.trail.at(-1), state.player) < 0.3) hunter.trail.pop();
    const next = hiding ? hunter.trail.at(-1) ?? state.player : engaged ? state.player : !fights && pauses.length && moving >= pauses[0].at ? state.player : onward;
    if (next === onward) moving += DT; else if (!engaged && !hiding && (pauses[0].seconds -= DT) <= 0) pauses.shift();
    map.doors.forEach((door, index) => {
      if (state.doors[index] || Math.abs((door.elevation ?? 0) - state.playerY) >= 0.6 || distance(state.player, door.position) >= 1.2) return;
      state.lockedDoors[index] = false; state.doors[index] = true;
    });
    const before = [...state.player], stepped = [next[0] - before[0], next[1] - before[1]], stride = Math.hypot(...stepped);
    if (!engaged && stride > 0.05) hunter.facing = stepped.map(v => v / stride);
    if (planned && !fights && !careful) for (const guard of state.guards) guard.ignoresTouch = true;
    stepMission(state, map, rules, DT, { x: next[0] - state.player[0], z: next[1] - state.player[1], running: pace === 'run', creep: pace === 'creep' });
    const steps = observeMotion(motion, state, map, before, state.gait, 5.95, DT);
    for (const step of steps.events) hearFootstep(state, map, rules, step.position, step.gait, step.surface);
    state.events.length = 0;
    if (!fights && !readyToExtract(state) && distance(state.player, target.position) < (state.captive ? 1.4 : map.objective.radius * 0.9)) interact(state, map);
    detained ||= state.detainingGuardId != null;
    spotted ||= state.guards.some(guard => guard.target?.kind === 'player');
    if (next === onward && !state.mate?.called && distance(rested, state.player) < 0.05) still += DT; else { still = 0; rested = [...state.player]; }
  }
  return { mate: mateFate(state), mateKills: state.mate?.kills ?? 0, entry: rules.entryPoint, left: state.guards.filter(guard => !guardDisabled(guard)).length, kills: state.kills, status: state.status, won: state.status === 'complete', arrested: state.status === 'arrested', time, health: state.health, spotted, detained, stuck: state.status === 'active' };
}

// The numbers for one run, from the results of all its seeds.
export function summarise(results) {
  const share = test => Math.round(results.filter(test).length / results.length * 100), wins = results.filter(result => result.won);
  return {
    won: share(result => result.won), spotted: share(result => result.spotted), detained: share(result => result.detained), arrested: share(result => result.arrested), stuck: share(result => result.stuck),
    seconds: wins.length ? Math.round(wins.reduce((sum, result) => sum + result.time, 0) / wins.length) : null,
  };
}
