// Arrests: an unarmed player whom a guard holds for long enough is arrested, which ends
// the mission. Being held slows you but never stops you: run early, draw a weapon, or stun
// the guard to get free. All the tuning is here. Which guard is holding the player is
// decided in guard-ai.js (`state.detainingGuardId`).
export const arrest = {
  seconds: 2,     // how long a guard must hold you
  fade: 0.25,     // how fast the hold wears off once you are free, in holds per second
  pace: 0.6,      // your speed while held, as a share of normal
  chase: 3.8,     // a guard's sprint after an unarmed player, as a multiple of patrol speed
  grip: 1.3,      // a holding guard keeps this close, in metres
  slip: 0.4,      // running gains at least this on a holding guard, in m/s
  reachUp: 1.5,   // a guard reaches a player this far above their own floor: mid-jump or on furniture
  body: 0.6,      // you cannot push closer than this to a guard who holds you, in metres
};

// Players who ignore damage cannot lose to an arrest either.
export const arrestsOn = rules => !!rules.arrests && !rules.invulnerable;
export const isHeld = (state, rules) => arrestsOn(rules) && state.detainingGuardId !== null && state.detainingGuardId !== undefined;
export const heldPace = (state, rules) => isHeld(state, rules) ? arrest.pace : 1;

// Whether a guard's height lets them take hold: the same floor, or within reach above it.
export function withinReach(guardY, playerY, rules) {
  const above = playerY - guardY;
  return above > -0.6 && above < (arrestsOn(rules) ? arrest.reachUp : 0.6);
}

// A guard who holds you is solid: you can go round them, but not through them.
export function blockedByHold(state, rules, from, to) {
  if (!isHeld(state, rules)) return false;
  const guard = state.guards.find(other => other.id === state.detainingGuardId);
  if (!guard) return false;
  const gap = point => Math.hypot(point[0] - guard.position[0], point[1] - guard.position[1]);
  return gap(to) < arrest.body && gap(to) < gap(from);
}

const runSpeed = rules => rules.playerSpeed * rules.runMultiplier;
// Always a little slower than you can run, whatever the speed rules are.
export const chaseSpeed = rules => Math.min(rules.patrolSpeed * arrest.chase, runSpeed(rules) * 0.8);
// While holding you a guard keeps up with your walk, but not quite with your run.
export const followSpeed = rules => {
  const heldRun = runSpeed(rules) * arrest.pace;
  return Math.max(0, Math.min(chaseSpeed(rules), heldRun * 0.85, heldRun - arrest.slip));
};

// The on-screen warning while a guard holds the player; empty when nobody does.
export function holdWarning(state, rules) {
  if (state.detainingGuardId === null || state.detainingGuardId === undefined) return '';
  const guard = `GUARD ${state.detainingGuardId + 1}`;
  return isHeld(state, rules) ? `${guard} IS ARRESTING YOU · Run, draw a weapon or stun them to break free.`
    : `${guard} IS DETAINING YOU · Backup is approaching. You can still move and use inventory.`;
}

// Called once per step, after the guards have moved.
export function stepArrest(state, rules, delta) {
  if (!arrestsOn(rules)) { state.arrestProgress = 0; return; }
  const change = isHeld(state, rules) ? delta / arrest.seconds : -delta * arrest.fade;
  state.arrestProgress = Math.max(0, Math.min(1, (state.arrestProgress ?? 0) + change));
  if (state.arrestProgress >= 1 && state.status === 'active') state.status = 'arrested';
}
