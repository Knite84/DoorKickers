import { buildWallPieces } from './destruction.js';
import { createInventory, weapons } from './kit.js';
import { finishReload } from './weapons.js';
import { segmentClear } from './combat.js';
import { stepEquipment } from './equipment.js';
import { DEFAULT_DOOR_HEALTH } from './doors.js';
import { elevation, bodyHeight, eyeHeight, playerEye, stairHeight, supportHeight, propHeight, activeProps } from './world.js';
import { furnitureState } from './furniture-damage.js';
import { stepPlayerCover, leavePlayerCover } from './player-cover.js';
import { darknessSightFactor, roomLights } from './lighting.js';
import { climbWindow } from './window-traversal.js';
import { stepGuards } from './guard-ai.js';
import { openSight } from './guard-duty.js';
import { mateUp } from './intruders.js';
import { blockedByHold, heldPace, stepArrest } from './arrest.js';
import { stepBodies, guardEye } from './npc-body.js';
import { piecesInArea } from './spatial.js';
import { armorLevels } from './ballistics.js';
import { createTeammate, stepMate } from './teammate.js';
import { doorMotion, doorwayBusy, openDoor, stepDoors } from './door-motion.js';
import { doorHinges } from './door-swing.js';
import { stepShove } from './shove.js';
import { interactionTarget, objectiveState, stepObjectives, takeObjective } from './objectives.js';
// Pure gameplay functions: no Three.js or DOM, so rules can be tested independently.
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function intersectsBox(a, b, box, padding = 0) {
  const min = box.center.map((v, i) => v - box.size[i] / 2 - padding);
  const max = box.center.map((v, i) => v + box.size[i] / 2 + padding);
  let near = 0, far = 1;
  for (let axis = 0; axis < 2; axis++) {
    const delta = b[axis] - a[axis];
    if (Math.abs(delta) < 1e-8) {
      if (a[axis] < min[axis] || a[axis] > max[axis]) return false;
    } else {
      const t1 = (min[axis] - a[axis]) / delta;
      const t2 = (max[axis] - a[axis]) / delta;
      near = Math.max(near, Math.min(t1, t2));
      far = Math.min(far, Math.max(t1, t2));
      if (near > far) return false;
    }
  }
  return true;
}
// `props` defaults to every prop; pass activeProps(state, map) so broken furniture stops blocking.
export function obstacles(map, doors, pieces, movement = false, baseY = 0, height = 1.8, windowHealth = [], props = map.props) {
  const overlaps = (bottom, top) => movement ? bottom < baseY + height && top > baseY + 0.12 : bottom <= baseY + 1.5 && top >= baseY + 1.5;
  const walls = pieces ? pieces.filter(p => p.hp > 0 && !(movement && p.stair) && overlaps(p.center[1] - p.size[1] / 2, p.center[1] + p.size[1] / 2)).map(p => ({ center: [p.center[0], p.center[2]], size: [p.size[0], p.size[2]] })) : map.walls.filter(w => overlaps(elevation(w), elevation(w) + (w.height ?? 2.8)));
  return [...walls, ...props.filter(p => overlaps(elevation(p), elevation(p) + propHeight(p))).map(p => ({ center: p.position, size: p.size, prop: true })), ...map.doors.filter((d, i) => !doors[i] && overlaps(elevation(d), elevation(d) + 2.8)).map(d => ({ center: d.position, size: d.size })), ...(movement ? (map.windows ?? []).filter((w, i) => windowHealth[i] > 0 && overlaps(elevation(w) + (w.sill??.8), elevation(w) + (w.sill??.8) + (w.height??1.5))).map(w => ({ center: w.position, size: w.size })) : [])];
}
export function lineOfSight(a, b, boxes) {
  return !boxes.some(box => intersectsBox(a, b, box));
}
export function movePlayer(position, delta, map, doors, ghost = false, pieces, options = {}) {
  const next = [...position], { outside } = map, limits = outside?.roam ?? map.bounds;
  const away = !!outside && !outside.inLot(position, 3);   // nothing of the house is within reach
  // Only structure within reach of this step can block it.
  const reach = Math.abs(delta[0]) + Math.abs(delta[1]) + 0.4;
  if (pieces && !ghost && !away) pieces = piecesInArea(pieces, position[0] - reach, position[0] + reach, position[1] - reach, position[1] + reach);
  for (let axis = 0; axis < 2; axis++) {
    const candidate = [...next];
    candidate[axis] += delta[axis];
    const bound = axis === 0 ? ['minX', 'maxX'] : ['minZ', 'maxZ'];
    candidate[axis] = Math.max(limits[bound[0]] + 0.3, Math.min(limits[bound[1]] - 0.3, candidate[axis]));
    if (away) { next[axis] = candidate[axis]; continue; }
    const baseY = options.elevation ?? 0, stair = stairHeight(map, candidate);
    const nextY = stair !== null && Math.abs(stair - baseY) < 0.5 ? stair : baseY;
    // The stair ramp owns foot support inside its opening; the rounded player
    // must not catch on the adjacent landing's panel or truss edges.
    const collisionPieces = stair !== null && Math.abs(stair - baseY) < 0.5 ? pieces?.filter(p => !p.floor) : pieces;
    const boxes = ghost ? [] : obstacles(map, doors, collisionPieces, true, nextY, options.height ?? 1.8, options.windows, options.props);
    if (!boxes.some(box => {
      if (!intersectsBox(next, candidate, box, 0.28)) return false;
      if (box.prop && intersectsBox(next, next, box, 0.28)) {
        const before = next[axis] - box.center[axis], after = candidate[axis] - box.center[axis];
        if (Math.abs(after) > Math.abs(before) && before * after >= 0) return false;
      }
      return true;
    })) next[axis] = candidate[axis];
  }
  if (outside && !ghost) {
    const end = outside.slide(position, next, options.elevation ?? 0, options.height ?? 1.8);
    // Pushed off a fence or the shore beside the house, but never into the house.
    if (away || (end[0] === next[0] && end[1] === next[1])) return end;
    const boxes = obstacles(map, doors, pieces, true, options.elevation ?? 0, options.height ?? 1.8, options.windows, options.props);
    return boxes.some(box => intersectsBox(end, end, box, 0.27)) ? [...position] : end;
  }
  return next;
}
import { sightHalfAngle, sightRangeFactor } from './guard-traits.js';
import { assignGuards } from './guard-posts.js';
import { assignGun } from './guard-guns.js';
export function canSee(guard, player, rules, boxes, context) {
  const eye = context ? context.person?.eye ?? playerEye(context.state) : null;
  if (eye) player = [eye[0], eye[2]];
  const range = rules.sightRange * (rules.weather === 'fog' ? 0.6 : rules.weather === 'rain' ? 0.85 : 1) * (context?.rangeFactor ?? 1) * (context?darknessSightFactor(context.state,context.map,rules,context.person):1) * sightRangeFactor(guard) * openSight(context?.map, guard);
  if (distance(guard.position, player) > range) return false;
  const angle = Math.atan2(player[1] - guard.position[1], player[0] - guard.position[0]);
  const difference = Math.atan2(Math.sin(angle - guard.heading), Math.cos(angle - guard.heading));
  const clear = context ? segmentClear(context.state, context.map, guardEye(guard), eye, -1, { glass: false }) : lineOfSight(guard.position, player, boxes);
  return Math.abs(difference) < sightHalfAngle(guard) && clear;
}
export function createMission(map, rules, loadout) {
  const entry = map.entries?.[rules.entryPoint];
  const inventory = createInventory(loadout);
  const doorMaxHealth = map.doors.map(door => door.health ?? rules.doorDurability ?? DEFAULT_DOOR_HEALTH);
  // A positive seed draws posts, rounds and temperaments; without one the map's
  // fixed patrol lines are used unchanged.
  const missionSeed = rules.missionSeed > 0 ? Math.floor(rules.missionSeed) : 0;
  // Mixed armor alternates; the seed picks which kind comes first, so a lone one varies.
  const armorFor = index => index >= (rules.armoredGuards ?? 0) ? 'none' : rules.armorType === 'vest' || rules.armorType === 'plate' ? rules.armorType : (index + missionSeed) % 2 ? 'plate' : 'vest';
  const guard = index => ({ id: index, armored: armorFor(index) !== 'none', armor: armorFor(index), armorHits: armorLevels[armorFor(index)].lasts, gun: assignGun(rules, missionSeed, index, armorFor(index) !== 'none'), mode: 'patrol', evidenceSeen: [], suspicion: 0, health: 100, alertUntil: 0, nextShot: 0, stunnedUntil: 0 });
  const guards = missionSeed
    ? assignGuards(map, Math.min(rules.guardCount, 8), missionSeed).map((plan, index) => ({ ...guard(index), ...plan, position: [...plan.path[0]], elevation: plan.pathElevations[0], patrolElevation: plan.pathElevations[0], waypoint: 1 % plan.path.length, heading: Math.atan2(plan.path[1 % plan.path.length][1] - plan.path[0][1], plan.path[1 % plan.path.length][0] - plan.path[0][0]) }))
    : map.patrols.slice(0, rules.guardCount).map((path, index) => ({ ...guard(index), position: [...path[0]], elevation: map.guardElevations?.[index] ?? 0, patrolElevation: map.guardElevations?.[index] ?? 0, path, waypoint: 1, heading: Math.atan2(path[1][1] - path[0][1], path[1][0] - path[0][0]) }));
  const state = {
    missionSeed,
    timeOfDay: rules.timeOfDay??'day', powerOn: true, destroyedLights: roomLights(map).map(() => false),
    player: [...(entry?.position ?? map.spawn)], playerY: elevation(entry), velocityY: 0, crouched: false, gait: 'walk', spawnYaw: entry?.yaw ?? 0, doors: map.doors.map(() => false), lockedDoors: map.doors.map(d => !!d.locked), windowHealth: (map.windows ?? []).map(() => 1), wallPieces: buildWallPieces(map),
    doorHealth: [...doorMaxHealth], doorMaxHealth, ...furnitureState(map, rules),
    inventory, ammo: inventory.magazines[inventory.equipped], reloadUntil: 0, nextShot: 0, shots: 0, kills: 0,
    health: 100, hurtUntil: 0, flashUntil: 0, nextUse: 0, projectiles: [], devices: [], fires: [], events: [], facing: [0, -1], guardReports: [], lastGuardReport: '', guardReportUntil: 0, detainingGuardId: null, arrestProgress: 0,
    guards,
    ...objectiveState(map, rules, missionSeed),
    status: 'planning', elapsed: 0, budget: rules.budget, scanUntil: 0,
  };
  state.hinges = doorHinges(state, map);
  state.mate = createTeammate(state, map, rules, movePlayer);
  return state;
}
export function movementGait(state, input) {
  if(state.playerCover&&!state.playerCover.peeking) return 'crouch';
  if (input.creep) return 'creep';
  if (input.crouch || state.crouched) return 'crouch';
  return input.running && weapons[state.inventory.equipped]?.canRun !== false ? 'run' : 'walk';
}
// Full speed for this gait, in m/s. The movement-feel layer needs the same number the step
// uses: if they differ, it takes the difference for a wall and brakes the player.
export function topMoveSpeed(state, rules, gait) {
  return rules.playerSpeed * (gait === 'creep' || gait === 'crouch' ? rules.creepMultiplier : gait === 'run' ? rules.runMultiplier : 1) * heldPace(state, rules);
}
export function toggleCrouch(state, map) {
  if(state.playerCover) leavePlayerCover(state,map);
  if (state.crouched) {
    const boxes = obstacles(map, state.doors, state.wallPieces, true, (state.playerY ?? 0) + 1.1, 0.7, state.windowHealth, activeProps(state, map));
    if (boxes.some(box => intersectsBox(state.player, state.player, box, 0.25))) return 'Not enough clearance to stand.';
  }
  state.crouched = !state.crouched;
  return state.crouched ? 'Crouched. C to stand; hold Ctrl to creep even more quietly.' : 'Standing.';
}
export function jump(state, map) {
  if (state.status !== 'active' || Math.abs(state.velocityY) > 0.001) return false;
  const floor = playerSupport(state, map, state.playerY);
  if (Math.abs(state.playerY - floor) > 0.15) return false;
  if (state.playerCover) leavePlayerCover(state, map);
  state.velocityY = 5.2;
  return true;
}
function playerSupport(state, map, fromY, position = state.player) {
  let floor = supportHeight(state, map, position, fromY);
  for (const prop of activeProps(state, map)) {
    const top = elevation(prop) + propHeight(prop);
    if (top <= fromY + 0.12 && top > floor && intersectsBox(position, position, { center: prop.position, size: prop.size })) floor = top;
  }
  return floor;
}
export function stepMission(state, map, rules, delta, input) {
  if (state.status !== 'active') return;
  state.elapsed += delta;
  finishReload(state);
  stepPlayerCover(state,map,input);
  const gait = movementGait(state, input), slow = gait === 'creep' || gait === 'crouch'; state.gait = gait;
  // `input.pace` (0 to 1) is the fraction of full speed, set by the movement-feel layer (src/player-motion.js).
  const speed = topMoveSpeed(state, rules, gait) * (input.pace ?? 1);
  const length = Math.hypot(input.x, input.z) || 1;
  // A slow frame moves in short strides, climbing as it goes: one long stride can meet the
  // landing's edge from too low on the stairs and stick there.
  const strides = Math.max(1, Math.ceil(speed * delta / 0.1));
  const shovingNow = stepShove(state, map, rules, delta, input, movePlayer);
  for (let i = 0; i < strides && !shovingNow; i++) {
    const moved = movePlayer(state.player, [input.x / length * speed * delta / strides, input.z / length * speed * delta / strides], map, state.doors, rules.ghost, state.wallPieces, { elevation: state.playerY, height: bodyHeight(state), windows: state.windowHealth, props: activeProps(state, map) });
    if (!blockedByHold(state, rules, state.player, moved)) state.player = moved;
    const step = strides > 1 && state.velocityY <= 0 ? stairHeight(map, state.player) : null;
    if (step !== null && Math.abs(step - state.playerY) < 0.5) state.playerY = step;
  }
  const stair = stairHeight(map, state.player);
  if (state.velocityY <= 0 && stair !== null && Math.abs(stair - state.playerY) < 0.5) { state.playerY = stair; state.velocityY = 0; }
  else {
    const previousY = state.playerY;
    state.velocityY -= 9.8 * delta;
    let nextY = previousY + state.velocityY * delta;
    if (nextY > previousY && !rules.ghost) {
      const head = previousY + bodyHeight(state), nextHead = nextY + bodyHeight(state);
      for (const piece of state.wallPieces) {
        if (piece.hp <= 0 || !piece.floor) continue;
        const bottom = piece.center[1] - piece.size[1] / 2;
        if (head <= bottom && nextHead > bottom && intersectsBox(state.player, state.player, { center: [piece.center[0], piece.center[2]], size: [piece.size[0], piece.size[2]] }, 0.25)) {
          nextY = Math.min(nextY, bottom - bodyHeight(state)); state.velocityY = 0;
        }
      }
    }
    const floor = playerSupport(state, map, previousY);
    state.playerY = Math.max(floor, nextY);
    if (state.playerY === floor && state.velocityY < 0) state.velocityY = 0;
  }
  if(state.playerCover&&Math.abs(state.playerY-state.playerCover.elevation)>.25) leavePlayerCover(state,map);
  stepGuards(state, map, rules, delta, { canSee, movePlayer });
  stepDoors(state, map, delta, movePlayer);
  stepMate(state, map, rules, delta, { movePlayer });
  stepEquipment(state, map, rules, delta);
  stepBodies(state, map, delta);
  stepArrest(state, rules, delta);
  stepObjectives(state, map, rules, delta, { movePlayer, support: (position, fromY) => playerSupport(state, map, fromY, position) });
}
export function interact(state, map) {
  if (state.status !== 'active') return '';
  if(state.playerCover) leavePlayerCover(state,map);
  const nearby = interactionTarget(state, map), taken = takeObjective(state, nearby);
  if (taken) return taken;
  const doorIndex=nearby?.kind==='door'?nearby.index:-1;
  if (doorIndex !== -1) {
    if (state.doorHealth[doorIndex] <= 0) return 'Door destroyed. The doorway is clear.';
    if (state.lockedDoors?.[doorIndex]) return 'Door locked. Equip the door picking gun for quiet entry, or breach it.';
    // Closing a door over the player would trap their collision circle.
    if (state.doors[doorIndex] && intersectsBox(state.player, state.player, { center: map.doors[doorIndex].position, size: map.doors[doorIndex].size }, 0.3)) return 'Step clear of the doorway to close it.';
    if (state.doors[doorIndex] && mateUp(state) && Math.abs(state.mate.elevation - elevation(map.doors[doorIndex])) < 0.6 && intersectsBox(state.mate.position, state.mate.position, { center: map.doors[doorIndex].position, size: map.doors[doorIndex].size }, 0.3)) return 'Your teammate is in the doorway.';
    if (state.doors[doorIndex]) {
      const busy = doorwayBusy(state, map, doorIndex);
      if (busy) return busy;
      state.doors[doorIndex] = false; return 'Door closed.';
    }
    return openDoor(state, map, doorIndex, state.player, doorMotion.press) ? 'Door opened.' : 'Something heavy is behind the door. Keep pushing, or kick it.';
  }
  if(nearby?.kind==='window')return climbWindow(state,map,nearby.index);
  return state.goals?.includes('archive') === false ? 'Move closer to a door or window to interact.' : 'Move closer to a door, window, or the archive to interact.';
}
