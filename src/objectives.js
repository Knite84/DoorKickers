// What a mission asks for. `state.goals` lists the goals; whether each is done is worked out
// from the mission itself, so the two can never disagree. No DOM here.
import { captiveAtExit, captiveInReach, createCaptive, isFreed, stepCaptive, talkToCaptive } from './captive.js';
import { guardDisabled } from './npc-body.js';
import { mateReady } from './teammate.js';
import { nearbyInteraction } from './window-traversal.js';
import { elevation } from './world.js';
import { extractionAt, nearestExtraction } from './extraction.js';

export const missionTypes = {
  archive: { name: 'Retrieve the archive', goals: ['archive'], brief: 'Take the archive, then get out.' },
  rescue: { name: 'Rescue the captive', goals: ['rescue'], brief: 'Find the captive in one of the marked rooms, free them with E, and lead them to extraction. Your own shots and blasts can kill them.' },
  clear: { name: 'Clear the building', goals: ['clear'], brief: 'Put every guard down or make them surrender, then get out.' },
  // Only for a neighborhood (map.area): never offered elsewhere, never finished, and nobody about.
  walk: { name: 'Look around', goals: ['walk'], brief: 'Look around for as long as you like. Pause to leave.', walkOnly: true, rules: { guardCount: 0, teammate: 'none', challengeNoKills: false, challengeUnseen: false, challengeMinutes: 0 } },
};
// What there is to take: "Archive", or whatever a designed mission calls it.
export const itemName = state => (state.item ?? 'archive').replace(/^./, letter => letter.toUpperCase());
export const missionType = rules => missionTypes[rules.objective] ?? missionTypes.archive;
export const goalsAt = map => Object.entries(missionTypes).filter(([, type]) => map.area || !type.walkOnly);
// The rules as they apply at a place: it may set some itself (map.rules), and has only its own goals and ways in.
export function rulesAt(map, rules) {
  const { entries } = map, offered = goalsAt(map).some(([id]) => id === rules.objective);
  return { ...rules, ...map.rules, ...(offered ? missionType(rules).rules : { objective: 'archive' }), ...(entries && !entries[rules.entryPoint] ? { entryPoint: Object.keys(entries)[0] } : {}) };
}
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Where a captive can be held: the map's list, less any room on the doorstep of this entry.
export function captivePlaces(map, entryPoint) {
  const start = map.entries?.[entryPoint]?.position ?? map.spawn, all = map.captives ?? [];
  const away = all.filter(place => !start || gap(place.position, start) > 5);
  return away.length ? away : all;
}
// What to ring on the briefing plan.
export function objectiveMarks(map, rules) {
  const { goals } = missionType(rules);
  return [...(goals.includes('archive') && map.objective ? [map.objective] : []), ...(goals.includes('rescue') ? captivePlaces(map, rules.entryPoint) : [])];
}

// The parts of a new mission's state that belong to its goals and challenges.
export function objectiveState(map, rules, missionSeed = 0) {
  const goals = [...missionType(rules).goals], places = goals.includes('rescue') ? captivePlaces(map, rules.entryPoint) : [];
  // The room has a seed of its own (main.js), so guards who never vary don't fix it too.
  const index = places.length ? ((rules.captiveSeed ?? missionSeed) * 7919 >>> 3) % places.length : 0;
  return {
    goals, item: map.objective?.item ?? 'archive', entryPoint: rules.entryPoint, collected: false, seen: false, assisted: false, damageTaken: 0,
    captive: places.length ? createCaptive(places[index], index) : null,
    challenges: { noKills: !!rules.challengeNoKills, unseen: !!rules.challengeUnseen, minutes: rules.challengeMinutes ?? 0 },
  };
}

const guardsLeft = state => state.guards.filter(guard => !guardDisabled(guard)).length;
const done = {
  archive: state => !!state.collected,
  rescue: state => isFreed(state.captive),
  clear: state => guardsLeft(state) === 0,
  walk: () => false,
};
export const readyToExtract = state => (state.goals ?? ['archive']).every(goal => done[goal](state));

export function goalText(state, map) {
  const goals = state.goals ?? ['archive'], next = goals.find(goal => !done[goal](state));
  if (!next && state.mate?.called && state.mate.health > 0 && extractionAt(state, map)) return 'Hold the exit until your teammate is out.';
  if (next === 'walk') return 'Look around. Pause to leave.';
  if (next === 'archive') return map.objective?.item ? `Take the ${map.objective.item} (${map.objective.label}), then extract.` : `${map.objective?.label ?? 'Archive'}: retrieve it, then extract.`;
  if (next === 'clear') { const left = guardsLeft(state); return `Clear the building: ${left} guard${left === 1 ? '' : 's'} left.`; }
  if (next === 'rescue') return state.captive?.health > 0 ? 'Find the captive and lead them out.' : 'The captive is dead.';
  if (goals.includes('clear') && !state.guards.length && !state.leftExit) return 'Nobody is guarding this building. Take a look around, then extract.';
  const destination = map.extractions?.length > 1 ? 'any marked extraction point' : 'extraction';
  if (goals.includes('rescue')) return state.captive.status === 'waiting' ? 'The captive is waiting. Go back for them.' : `Lead the captive to ${destination}.`;
  return goals.includes('clear') ? `Building clear. Return to ${destination}.` : `${itemName(state)} secured. Return to ${destination}.`;
}

// Where the next goal is, for the mark on the compass: { position, elevation }, or null when
// finding it is the job (a captive's room, the last guards).
export function goalPoint(state, map) {
  const goals = state.goals ?? ['archive'], next = goals.find(goal => !done[goal](state));
  if (next) return next === 'archive' ? map.objective ?? null : null;
  if (goals.includes('rescue') && state.captive?.status === 'waiting') return { position: state.captive.position, elevation: state.captive.elevation ?? 0 };
  return nearestExtraction(state, map);
}

// The one thing E would act on now: { kind: 'captive' | 'archive' | 'door' | 'window', … } or null.
// The on-screen prompt and the key both use this, so they always agree.
export function interactionTarget(state, map) {
  if (captiveInReach(state, map)) return { kind: 'captive', status: state.captive.status };
  if ((state.goals ?? ['archive']).includes('archive') && !state.collected && Math.abs((state.playerY ?? 0) - elevation(map.objective)) < 0.5 && gap(state.player, map.objective.position) < map.objective.radius) return { kind: 'archive', item: state.item };
  return nearbyInteraction(state, map);
}
export function takeObjective(state, target) {
  if (target?.kind === 'captive') return talkToCaptive(state);
  if (target?.kind !== 'archive') return null;
  state.collected = true;
  return `${itemName(state)} secured. Return to a marked extraction zone.`;
}

// Settings that take the guards out of the game. Results under them are kept apart.
export const assistedBy = rules => !!(rules.invulnerable || rules.ghost || rules.awareness === 0 || rules.patrolSpeed === 0 || rules.guardDamage === 0);

// Called once per step, after everyone has moved.
export function stepObjectives(state, map, rules, delta, helpers) {
  stepCaptive(state, map, rules, delta, helpers);
  // Seen: a guard knows it is you, whether they saw you or were told by one who did.
  state.seen ||= state.guards.some(guard => guard.target?.kind === 'player');
  state.assisted ||= assistedBy(rules);
  const out = extractionAt(state, map);
  if (!out) state.leftExit = true;
  if (state.status !== 'active' || !readyToExtract(state)) return;
  // With nobody to clear, you still have to have gone somewhere.
  if (out && (state.leftExit || state.guards.length || !state.goals.includes('clear')) && (!state.goals.includes('rescue') || captiveAtExit(state, map, out)) && mateReady(state, map, out)) {
    state.extractedAt = out;
    state.status = 'complete';
  }
}

// The challenges chosen for this mission. Breaking one never ends it.
export function challengeStatus(state) {
  const { noKills, unseen, minutes } = state.challenges ?? {};
  return [
    ...(noKills ? [{ key: 'noKills', label: 'Kill nobody', broken: state.kills > 0 }] : []),
    ...(unseen ? [{ key: 'unseen', label: 'Never identified', broken: !!state.seen }] : []),
    ...(minutes ? [{ key: `time${minutes}`, label: `Under ${minutes} min`, broken: state.elapsed > minutes * 60 }] : []),
  ];
}
