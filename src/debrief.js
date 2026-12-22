// After-action record: a timeline built by watching the mission state, and the
// statistics shown on the debrief screen. No DOM, so it is tested in Node.
import { alertState, formatClock } from './hud-model.js';
import { isHeld } from './arrest.js';
import { isFreed } from './captive.js';
import { mateFate } from './teammate.js';
import { challengeStatus, itemName } from './objectives.js';

export function createTimeline() {
  return { events: [], last: null };
}

const add = (timeline, state, text, kind = 'info') => timeline.events.push({ time: state.elapsed, clock: formatClock(state.elapsed), text, kind });

// Call once per frame. Records what changed since the previous call.
export function observeMission(timeline, state, rules = {}) {
  const alert = alertState(state), last = timeline.last;
  const now = {
    kills: state.kills ?? 0, surrenders: state.surrenders ?? 0, collected: !!state.collected, alert: alert.level,
    power: state.powerOn !== false, tier: state.health <= 25 ? 2 : state.health <= 50 ? 1 : 0, peak: Math.max(last?.peak ?? 0, alert.level),
    held: isHeld(state, rules), freed: isFreed(state.captive), challengesBroken: challengeStatus(state).filter(item => item.broken),
    mateDown: !!state.mate && state.mate.health <= 0, mateHurt: !!state.mate && state.mate.health <= 50,
    doors: state.doors?.filter(Boolean).length ?? 0, broken: state.doorHealth?.filter(h => h <= 0).length ?? 0,
  };
  if (!last) add(timeline, state, 'Deployed.');
  else {
    if (now.kills > last.kills) add(timeline, state, now.kills - last.kills > 1 ? `${now.kills - last.kills} guards eliminated.` : 'Guard eliminated.', 'kill');
    if (now.surrenders > last.surrenders) add(timeline, state, 'A guard surrendered.', 'kill');
    if (now.collected && !last.collected) add(timeline, state, `${itemName(state)} secured.`, 'objective');
    if (now.freed && !last.freed) add(timeline, state, 'Captive freed.', 'objective');
    for (const item of now.challengesBroken) if (!last.challengesBroken.some(old => old.key === item.key)) add(timeline, state, `Challenge broken: ${item.label.toLowerCase()}.`, 'warn');
    if (now.alert > last.alert) add(timeline, state, ['', 'A guard grew suspicious.', 'Guards began searching.', 'Guards are hunting you.'][now.alert], now.alert === 3 ? 'danger' : 'warn');
    else if (now.alert === 0 && last.alert > 0 && now.kills === last.kills && now.surrenders === last.surrenders) add(timeline, state, 'Guards lost track of you.', 'info');
    if (now.held && !last.held) add(timeline, state, 'A guard took hold of you.', 'danger');
    else if (!now.held && last.held && state.status === 'active') add(timeline, state, 'You broke free.', 'info');
    if (now.mateDown && !last.mateDown) add(timeline, state, 'Your teammate was killed.', 'danger');
    else if (now.mateHurt && !last.mateHurt) add(timeline, state, 'Your teammate was wounded.', 'danger');
    if (!now.power && last.power) add(timeline, state, 'Building power cut.', 'info');
    if (now.tier > last.tier) add(timeline, state, now.tier === 2 ? 'Critical injury.' : 'Wounded.', 'danger');
    if (now.broken > last.broken) add(timeline, state, 'A door was shot apart.', 'info');
  }
  timeline.last = now;
}

export function summarize(state, timeline) {
  const total = state.guards?.length ?? 0;
  return {
    outcome: state.status === 'complete' ? 'success' : ['captured', 'arrested', 'failed'].includes(state.status) ? 'failure' : 'incomplete',
    arrested: state.status === 'arrested', captiveLost: state.status === 'failed',
    challenges: challengeStatus(state), mate: mateFate(state),
    time: formatClock(state.elapsed ?? 0), seconds: state.elapsed ?? 0,
    shots: state.shots ?? 0, kills: state.kills ?? 0, surrenders: state.surrenders ?? 0, guards: total,
    untouched: total - (state.kills ?? 0) - (state.surrenders ?? 0),
    health: Math.ceil(state.health ?? 0), peakAlert: ['Never detected', 'Suspected', 'Searched for', 'Hunted'][timeline?.last?.peak ?? 0],
    archive: !!state.collected,
  };
}

// The figures that personal bests are kept for (src/records.js).
export const missionResult = (state, timeline) => ({
  seconds: Math.floor(state.elapsed ?? 0), alert: timeline?.last?.peak ?? 0, shots: state.shots ?? 0, kills: state.kills ?? 0, damage: Math.round(state.damageTaken ?? 0),
});
