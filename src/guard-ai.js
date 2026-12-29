import { segmentClear, sendGuardReport } from './combat.js';
import { isArmed } from './kit.js';
import { isFreed } from './captive.js';
import { bumped, recognition } from './noticing.js';
import { arrest, arrestsOn, chaseSpeed, followSpeed, withinReach } from './arrest.js';
import { elevation, doorCenter, doorSize, windowCenter, windowSize, supportHeight, propDown, propsOf } from './world.js';
import { rayBox } from './destruction.js';
import { walkTo } from './walking.js';
import { openDoor } from './door-motion.js';
import { intruders } from './intruders.js';
import { guardDisabled, guardEye } from './npc-body.js';
import { stepLean } from './guard-lean.js';
import { stepWoundedCover, fireGuardShot, coverClear } from './guard-tactics.js';
import { roll, sightHalfAngle, suspicionFactor } from './guard-traits.js';
import { stepRoutine } from './guard-posts.js';
import { lookAround, looking } from './look-around.js';
import { stepWounds } from './guard-wounds.js';
import { stepWeapon, weaponReady, afterShot } from './guard-weapon.js';
import { pullTrigger } from './guard-guns.js';
import { stepRadio } from './guard-radio.js';
import { endPursuit, openPace, stepDuty } from './guard-duty.js';

const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const eye = guardEye;
const weatherRange = rules => rules.sightRange * (rules.weather === 'fog' ? 0.6 : rules.weather === 'rain' ? 0.85 : 1);
function evidence(state, map) {
  const result = [];
  state.guards.forEach((guard, index) => {
    if (guardDisabled(guard) || guard.stunnedUntil > state.elapsed) result.push({ id: `body:${index}:${guardDisabled(guard) ? 'down' : guard.stunnedUntil}`, kind: 'body', guardId: index, center: [guard.position[0], elevation(guard) + 0.3, guard.position[1]], size: [0.8, 0.6, 0.8], elevation: elevation(guard), label: 'incapacitated guard' });
  });
  // A captive on the loose: noticed again every few seconds, because they move.
  if (isFreed(state.captive)) result.push({ id: `captive:${Math.floor(state.elapsed / 6)}`, kind: 'escape', center: [state.captive.position[0], elevation(state.captive) + 0.9, state.captive.position[1]], size: [0.5, 1.6, 0.5], elevation: elevation(state.captive), label: 'escaped captive' });
  state.wallPieces.forEach(piece => {
    if (piece.hp < piece.maxHp) result.push({ id: `wall:${piece.wall}`, kind: 'damage', center: piece.center, size: piece.size, elevation: (piece.level ?? 0) * 3.2, label: piece.floor ? 'floor' : 'wall' });
  });
  map.doors.forEach((door, index) => {
    if (state.doorHealth[index] < state.doorMaxHealth[index]) result.push({ id: `door:${index}`, kind: 'damage', center: doorCenter(door), size: doorSize(door), elevation: elevation(door), label: 'door' });
  });
  // Smashed furniture is evidence too, like a broken window.
  propsOf(state, map).forEach((prop, index) => {
    // Broken or knocked-over furniture is something a guard notices and reports.
    if (propDown(state, index)) result.push({ id: `furniture:${index}`, kind: 'damage', center: [prop.position[0], elevation(prop) + 0.45, prop.position[1]], size: [prop.size[0], 0.9, prop.size[1]], elevation: elevation(prop), label: 'furniture' });
  });
  (map.windows ?? []).forEach((window, index) => {
    if (state.windowHealth[index] <= 0) result.push({ id: `window:${index}`, kind: 'damage', center: windowCenter(window), size: windowSize(window), elevation: elevation(window), label: 'window' });
  });
  return result;
}
function observable(state, map, rules, guard, item) {
  const origin = eye(guard), length = Math.hypot(...item.center.map((v, i) => v - origin[i]));
  if (length > weatherRange(rules) + 0.5) return false;
  const angle = Math.atan2(item.center[2] - guard.position[1], item.center[0] - guard.position[0]);
  if (Math.cos(angle - guard.heading) < Math.cos(sightHalfAngle(guard)) && length > 0.8) return false;
  const direction = item.center.map((v, i) => (v - origin[i]) / (length || 1));
  const entry = rayBox(origin, direction, item.center, item.size, length) ?? length;
  const face = origin.map((v, i) => v + direction[i] * Math.max(0, entry - 0.04));
  return segmentClear(state, map, origin, face, -1, { glass: false });
}
function remember(guard, report) {
  if (report.who) guard.foe = report.who;
  guard.target = { position: [...report.position], elevation: report.elevation ?? 0, kind: ['sighting', 'weapon'].includes(report.kind) ? 'player' : report.kind === 'detain' ? 'gather' : 'site', armed: report.armed, time: report.time, senderId: report.senderId };
  guard.mode = guard.target.kind === 'player' ? 'pursue' : guard.target.kind === 'gather' ? 'gather' : 'investigate';
  guard.nextPathAt = 0;
}
// To the middle of an ordinary door, and to the nearest stretch of a wide one such as a garage door.
const doorGap = (point, door) => Math.hypot(...[0, 1].map(axis => Math.max(0, Math.abs(point[axis] - door.position[axis]) - Math.max(0, door.size[axis] / 2 - 0.45))));
function walk(guard, target, speed, state, map, delta, movePlayer) {
  walkTo(guard, target, speed, state, map, delta, movePlayer, () => {
    // Guards have door access; opening it remains part of the shared world state.
    map.doors.forEach((door, index) => {
      if (!state.doors[index] && Math.abs(elevation(door) - elevation(guard)) < 0.55 && doorGap(guard.position, door) < 1.25) { state.lockedDoors[index] = false; openDoor(state, map, index, guard.position); }
    });
  });
}
// Which intruder this guard deals with: someone armed first, then the nearer one, with a little
// loyalty to whoever they were already after. With nobody in sight, whoever they last saw.
function choose(guard, people, visible) {
  const rank = person => (person.armed ? 0 : 1000) + gap(guard.position, person.position) * (person.who === guard.foe ? 0.7 : 1);
  if (!visible.length) return people.find(person => person.who === guard.foe) ?? people[0];
  return visible.reduce((best, person) => rank(person) < rank(best) ? person : best);
}

export function stepGuards(state, map, rules, delta, { canSee, movePlayer }) {
  const playerArmed = isArmed(state), priorLeader = state.guards.find(g => g.id === state.detainingGuardId && !g.wounded && !guardDisabled(g) && g.stunnedUntil <= state.elapsed);
  stepRadio(state);
  let leader = priorLeader && !playerArmed ? priorLeader : null;
  state.detainingGuardId = null;
  if (map.outside) endPursuit(state, map);
  const candidates = state.guards.some(g => g.health > 0 && state.elapsed >= (g.nextEvidenceAt ?? 0)) ? evidence(state, map) : [];
  for (const guard of state.guards) {
    guard.aimTarget = null; guard.seesPlayer = false;
    guard.recoil = Math.max(0, (guard.recoil ?? 0) - delta * 7);
    stepWounds(state, guard);
    if (guardDisabled(guard)) { if (guard.surrendered && guard.out) stepLean(guard, delta, null, guard.duck ?? 0); guard.suspicion = 0; guard.mode = guard.health <= 0 ? 'incapacitated' : guard.incapacitated ? 'wounded' : 'surrender'; continue; }
    if (guard.stunnedUntil > state.elapsed) { guard.mode = 'stunned'; delete guard.raised; stepLean(guard, delta); continue; }
    guard.mode ??= 'patrol'; guard.evidenceSeen ??= [];
    if (guard.pendingReport && state.elapsed >= (guard.pendingReportAt ?? 0)) {
      const report = guard.pendingReport; delete guard.pendingReport;
      const keepDetaining = guard === leader && guard.mode === 'detain' && report.armed === false;
      if (!(guard.target?.kind === 'player' && state.elapsed - guard.target.time < 10 && !['sighting', 'weapon', 'detain'].includes(report.kind))) remember(guard, report);
      if (keepDetaining) guard.mode = 'detain';
      if (['sighting', 'weapon'].includes(report.kind)) guard.suspicion = 1;
    }
    if (leader && guard !== leader && !playerArmed) {
      guard.mode = 'gather'; guard.target = { position: [...leader.position], elevation: elevation(leader), kind: 'gather', senderId: leader.id, time: state.elapsed };
    }
    const people = intruders(state), touching = guard.ignoresTouch ? null : people.find(person => bumped(gap(guard.position, person.position), elevation(guard) - person.elevation, rules));
    if (touching) { guard.suspicion = 1; guard.heading = Math.atan2(touching.position[1] - guard.position[1], touching.position[0] - guard.position[0]); }
    // Slipping past a guard who has hold of you does not make them lose sight of you.
    if (arrestsOn(rules) && guard.mode === 'detain') guard.heading = Math.atan2(state.player[1] - guard.position[1], state.player[0] - guard.position[0]);
    const visible = people.filter(person => canSee(guard, person.position, rules, [], { state, map, rangeFactor: person.rangeFactor, person }) && coverClear(state, map, eye(guard), person.eye));
    const foe = choose(guard, people, visible), seen = visible.length > 0, { armed } = foe, playerGap = gap(guard.position, foe.position);
    if (seen) guard.foe = foe.who;
    guard.seesPlayer = visible.some(person => person.who === 'player');   // the HUD's noticing marks read this
    stepWeapon(state, guard, seen);
    const gain = { creep: 0.15, crouch: 0.3, run: 0.9 }[foe.gait] ?? 0.6;
    guard.suspicion = Math.max(0, Math.min(1, guard.suspicion + delta * (seen ? rules.awareness * gain * suspicionFactor(guard) * recognition(guard, playerGap, rules) : -0.3)));
    if (seen && rules.awareness > 0 && (guard.suspicion >= 1 || guard.target?.kind === 'player' || guard.mode === 'detain' || guard.mode === 'gather')) {
      const priorArmed = guard.target?.armed, wasDetaining = guard.mode === 'detain';
      const report = { kind: armed && (wasDetaining || priorArmed === false) ? 'weapon' : 'sighting', position: [...foe.position], elevation: foe.elevation, armed, who: foe.who, time: state.elapsed };
      guard.target = { ...report, kind: 'player' }; guard.mode = 'pursue';
      if (state.elapsed >= (guard.nextSightReport ?? 0) || priorArmed !== armed) { sendGuardReport(state, guard, report); guard.nextSightReport = state.elapsed + 1; }
      if (!armed && !guard.wounded && playerGap <= 1.7 && withinReach(elevation(guard), foe.elevation, rules) && (!leader || leader === guard)) {
        leader = guard; state.detainingGuardId = guard.id; guard.mode = 'detain';
        if (!wasDetaining || state.elapsed >= (guard.nextDetainReport ?? 0)) {
          sendGuardReport(state, guard, { kind: 'detain', position: [...guard.position], elevation: elevation(guard), armed: false }); guard.nextDetainReport = state.elapsed + 3;
        }
      } else if (!armed && leader && leader !== guard) {
        guard.mode = 'gather'; guard.target = { position: [...leader.position], elevation: elevation(leader), kind: 'gather', senderId: leader.id, time: state.elapsed };
      }
    }
    if (guard.mode === 'detain' && (!seen || armed || gap(guard.position, state.player) > 1.7)) { guard.mode = 'pursue'; if (leader === guard) leader = null; }
    if (state.elapsed >= (guard.nextEvidenceAt ?? 0)) {
      guard.nextEvidenceAt = state.elapsed + 0.65;
      const nearby = candidates.filter(item => item.guardId !== guard.id && !guard.evidenceSeen.includes(item.id) && Math.hypot(item.center[0] - guard.position[0], item.center[2] - guard.position[1]) <= weatherRange(rules) + 0.5).sort((a, b) => gap([a.center[0], a.center[2]], guard.position) - gap([b.center[0], b.center[2]], guard.position));
      const item = nearby.find(item => observable(state, map, rules, guard, item));
      if (item) {
        guard.evidenceSeen.push(item.id);
        const report = { kind: item.kind, position: [item.center[0], item.center[2]], elevation: item.elevation, label: item.label, time: state.elapsed };
        sendGuardReport(state, guard, report);
        if (guard.target?.kind !== 'player' && guard.mode !== 'gather' && guard.mode !== 'detain') remember(guard, report);
      }
    }
    if (guard.noiseTarget && guard.noiseTarget.time > (guard.lastNoiseAt ?? -1)) {
      guard.lastNoiseAt = guard.noiseTarget.time;
      if (!guard.target || state.elapsed - guard.target.time > 12) remember(guard, { ...guard.noiseTarget, kind: 'noise' });
    }
    if (guard.mode === 'gather') {
      const anchor = state.guards.find(g => g.id === guard.target?.senderId && !guardDisabled(g) && g.stunnedUntil <= state.elapsed);
      if (!anchor) { guard.mode = 'investigate'; if (guard.target) guard.target.kind = 'site'; }
    }
    if (guard.target && state.elapsed - guard.target.time > 14 && guard.mode !== 'detain') { guard.target = null; guard.route = []; guard.mode = 'patrol'; }
    const defense=stepWoundedCover(state,map,rules,guard,delta,seen,(target,speed)=>walk(guard,target,speed,state,map,delta,movePlayer));
    if (!defense) stepLean(guard, delta);
    // Only a guard at the edge of cover raises the gun ahead of time (`aims`).
    if (!defense?.aims) delete guard.raised;
    else if (armed && !guard.fallen && weaponReady(guard) && !(guard.injuries?.leftArm && guard.injuries?.rightArm)) guard.aimTarget = [...guard.woundThreat];
    if (guard.down) guard.duck = 1;
    if (defense) { /* Wounded movement and cover cycles take priority over pursuit. */ }
    else if (guard.mode === 'detain') {
      // A guard who can arrest keeps hold of a player who walks off (src/arrest.js).
      if (arrestsOn(rules) && guard.target && gap(guard.position, state.player) > arrest.grip) walk(guard, guard.target, followSpeed(rules), state, map, delta, movePlayer);
      guard.heading = Math.atan2(state.player[1] - guard.position[1], state.player[0] - guard.position[0]);
    }
    // When the trouble is off the lot, some hold the house instead of going after it.
    else if (stepDuty(state, map, guard, rules, (target, speed) => walk(guard, target, speed, state, map, delta, movePlayer))) { /* Holding, or on the way back. */ }
    else if (guard.target) {
      const stop = guard.mode === 'gather' ? 2.6 : guard.target.kind === 'player' && !armed && seen ? 1.4 : 0.45;
      const multiplier = guard.mode === 'gather' ? 0.45 : guard.mode === 'pursue' ? 1.6 : 0.85;
      // They run down someone they believe is unarmed, and advance with care on a weapon.
      const sprints = arrestsOn(rules) && guard.mode === 'pursue' && guard.target.armed === false;
      const blockedRendezvous = guard.mode === 'gather' && !segmentClear(state, map, eye(guard), [guard.target.position[0], guard.target.elevation + 1.5, guard.target.position[1]]);
      if (gap(guard.position, guard.target.position) > stop || Math.abs(elevation(guard) - guard.target.elevation) > 0.5 || blockedRendezvous) walk(guard, guard.target, sprints ? chaseSpeed(rules) : rules.patrolSpeed * multiplier * openPace(map, guard), state, map, delta, movePlayer);
      else if (guard.mode !== 'gather') {
        // There, and nobody about: look one way and then another. A new report starts it over.
        if (guard.mode !== 'search' || guard.searching?.target !== guard.target) guard.searching = { target: guard.target, since: state.elapsed, base: guard.heading, arc: looking.search, seed: (guard.id ?? 0) + Math.floor(state.elapsed) };
        guard.mode = 'search'; lookAround(guard, state.elapsed, guard.searching);
      }
    } else if (guard.routine) stepRoutine(guard, state, rules, (target, speed) => walk(guard, target, speed, state, map, delta, movePlayer));
    else {
      const target = guard.path[guard.waypoint];
      if (gap(guard.position, target) < 0.55) guard.waypoint = (guard.waypoint + 1) % guard.path.length;
      else walk(guard, { position: target, elevation: guard.patrolElevation ?? elevation(guard) }, rules.patrolSpeed, state, map, delta, movePlayer);
    }
    if (map.floors?.length) guard.elevation = supportHeight(state, map, guard.position, elevation(guard));
    const firingSight = coverClear(state, map, eye(guard), foe.eye) && (seen || defense?.canFire && canSee(guard, foe.position, rules, [], { state, map, rangeFactor: foe.rangeFactor, person: foe }));
    if (armed && (guard.target?.kind === 'player' || guard.wounded) && firingSight && (!defense || defense.canFire) && !guard.fallen && weaponReady(guard) && !(guard.injuries?.leftArm && guard.injuries?.rightArm)) {
      guard.aimTarget = foe.eye;
      guard.heading = Math.atan2(foe.position[1] - guard.position[1], foe.position[0] - guard.position[0]);
      if (state.elapsed >= guard.nextShot) {
        // Leaning out of cover, they send one burst and get back in.
        const round = pullTrigger(guard, state.elapsed, () => roll(guard), guard.mode === 'peek' ? 2.4 : 0);
        fireGuardShot(state, map, rules, guard, round);
        state.seen = true;
        afterShot(state, guard);
      }
    }
  }
}
