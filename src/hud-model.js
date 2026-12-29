// What the in-mission HUD shows, as plain functions of the mission state.
// No DOM here so the rules can be tested; main.js draws the results.

const TAU = Math.PI * 2;
const wrap = angle => ((angle % TAU) + TAU) % TAU;

// Guard alert state for the whole mission: the most urgent thing any guard is doing.
// Returns { level: 0..3, label }.
export function alertState(state) {
  let level = 0;
  for (const guard of state.guards ?? []) {
    if (guard.health <= 0 || guard.incapacitated || guard.mode === 'surrender' || guard.mode === 'incapacitated' || guard.mode === 'wounded') continue;
    const mode = guard.mode;
    const here = mode === 'pursue' || mode === 'detain' ? 3
      : mode === 'investigate' || mode === 'search' || mode === 'gather' || mode === 'return' || mode === 'hold' ? 2
      : (guard.suspicion ?? 0) >= 0.35 ? 1 : 0;
    level = Math.max(level, here);
  }
  return { level, label: ['Undetected', 'Suspicious', 'Searching', 'Hunted'][level] };
}

// Facing as a compass heading in degrees, clockwise from north.
// `facing` is the aim direction on the plan, [x, z]. `planUp` is the compass
// heading of plan up (-z): 0 when plan up is north, 180 when it is south
// (map.planUpHeading).
export function headingDegrees(facing, planUp = 0) {
  return Math.round(wrap(Math.atan2(facing[0], -facing[1]) + planUp * Math.PI / 180) * 180 / Math.PI) % 360;
}
export const compassPoint = degrees => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(wrap(degrees * Math.PI / 180) / (TAU / 8)) % 8];

// Where a hit came from, relative to where the player faces: 0 = ahead, 90 = right.
export function damageBearing(player, facing, source) {
  const toSource = Math.atan2(source[0] - player[0], -(source[1] - player[1]));
  const ahead = Math.atan2(facing[0], -facing[1]);
  return Math.round(wrap(toSource - ahead) * 180 / Math.PI) % 360;
}
// 1 right after the hit, fading to 0 over `seconds`.
export const damageArrowOpacity = (state, seconds = 1.6) => state.lastHit ? Math.max(0, 1 - (state.elapsed - state.lastHit.time) / seconds) : 0;

export function healthTier(health) {
  return health <= 0 ? 'down' : health <= 25 ? 'critical' : health <= 50 ? 'low' : health < 100 ? 'hurt' : 'ok';
}

// ---- Prompts: a list of { key?, label }, all drawn in the one place under the crosshair. ----
// What the shove key would do, when nothing else is on offer (src/shove.js shoveTarget).
export function shovePrompt(target, key = 'U') {
  if (target?.kind !== 'piece') return [];
  return [{ key, label: `${target.tips ? 'Tap to tip over, hold to push' : 'Hold to push'} the ${target.name}` }];
}

// For the thing the player is next to. `target` is { kind: 'door' | 'window' | 'captive' |
// 'archive', open, locked, broken, climbable, status, item } or null; `keys` the bound keys.
export function interactionPrompt(target, { interact = 'E', kick = '' } = {}) {
  const use = label => [{ key: interact, label }];
  if (!target) return [];
  if (target.kind === 'captive') return use({ held: 'Free the captive', following: 'Ask them to wait', waiting: 'Ask them to follow' }[target.status]);
  if (target.kind === 'archive') return use(`Take the ${target.item ?? 'archive'}`);
  if (target.kind === 'window') return target.broken && target.climbable !== false ? use('Climb through') : [];
  if (target.broken) return [];
  return [...(target.locked ? [{ label: 'Locked' }] : use(target.open ? 'Close door' : 'Open door')), ...(kick && !target.open ? [{ key: kick, label: 'Kick it' }] : [])];
}

// In cover (src/player-cover.js): how to look out, and how to leave.
export function coverPrompt(cover, { peek = 'X', leave = 'Q' } = {}) {
  if (!cover) return [];
  if (cover.peeking) return [{ key: peek, label: 'Let go to duck back' }];
  return [cover.blocked ? { label: 'No view from here. Move nearer an edge' } : { key: peek, label: 'Hold to lean out' }, { key: leave, label: cover.concealment ? 'Leave hiding' : 'Leave cover' }];
}

// ---- What the quiet HUD shows, and for how long after it changed (mission seconds). ----
export const linger = { health: 5, ammo: 4, kit: 2.5, goal: 8, alert: 4, mate: 5 };
// The point at which you want to know: a third of a magazine left, or half your health.
export const ammoLow = (rounds, magazine) => rounds <= magazine / 3;
export const createWatch = () => ({ last: null, until: {} });

// `facts` is what is true now: { health, ammo, magazine, weapon, kit, goal, alert, mate, busy,
// countdown, hold, always }. `kit` and `mate` are any text that differs when they do;
// `magazine` is 0 with no gun in hand; `busy` means reloading. Remembers in `watch`, one per mission.
export function watchHud(watch, now, facts) {
  const { last, until } = watch, stay = (name, seconds = linger[name]) => { until[name] = now + seconds; };
  if (!last) { stay('goal'); stay('kit', linger.ammo); stay('ammo'); }   // a mission starts with what it is for and what you carry
  else {
    if (facts.health !== last.health) stay('health');
    if (facts.ammo !== last.ammo || facts.weapon !== last.weapon) stay('ammo');
    if (facts.weapon !== last.weapon || facts.kit !== last.kit) stay('kit');
    if (facts.goal !== last.goal) stay('goal');
    if (facts.mate !== last.mate) stay('mate');
    // Easing off is news only after they had been looking for you.
    if (facts.alert > last.alert || facts.alert < last.alert && last.alert >= 2) stay('alert');
  }
  watch.last = { ...facts };
  const all = facts.hold || facts.always, recent = name => now < (until[name] ?? -1);
  const low = facts.magazine > 0 && ammoLow(facts.ammo, facts.magazine);
  return {
    health: all || facts.health <= 50 || recent('health'),
    ammo: all || facts.busy || low || recent('ammo'),
    kit: facts.hold || recent('kit'),
    goal: all || facts.countdown || recent('goal'),
    compass: all || recent('goal'),
    alert: facts.hold || facts.alert >= (facts.always ? 1 : 2) || recent('alert'),   // never a standing "all is well"
    mate: !!facts.mate && (all || facts.mateLow || recent('mate')),
    keys: !!facts.hold,
    low,
  };
}

// Who is noticing you, and which way. A mark stays where the guard last saw you from and
// fades: it never follows somebody who has lost sight of you. `ahead` is where you face.
export const noticeFade = 0.8;
export function noticeMarks(seenFrom, state, ahead) {
  for (const guard of state.guards) {
    const sure = guard.mode === 'pursue' || guard.mode === 'detain';
    if (guard.seesPlayer && guard.health > 0 && (sure || guard.suspicion > 0.04)) seenFrom.set(guard.id, { from: [...guard.position], fill: sure ? 1 : guard.suspicion, sure, time: state.elapsed });
  }
  const marks = [];
  for (const [id, mark] of seenFrom) {
    const opacity = 1 - (state.elapsed - mark.time) / noticeFade;
    if (opacity <= 0) seenFrom.delete(id);
    else marks.push({ id, bearing: damageBearing(state.player, ahead, mark.from), fill: mark.fill, sure: mark.sure, opacity });
  }
  return marks.sort((a, b) => b.fill - a.fill);
}

// Where a place lies on the compass strip, in degrees from straight ahead (-180 to 180).
export const bearingOffset = (player, ahead, place) => ((damageBearing(player, ahead, place) + 540) % 360) - 180;

// 'GUARD 2 IS ARRESTING YOU' → 'Guard 2 is arresting you'.
export const sentence = text => /[a-z]/.test(text) ? text : text.charAt(0) + text.slice(1).toLowerCase();
// Long enough to read, for messages that do not say how long.
export const readingTime = text => Math.max(3, Math.min(9, 1.5 + text.length / 16));

// The message box: a notice with `until` (mission seconds) clears itself, others stay
// until the next one replaces them.
export const noticeText = (notice, elapsed) => !notice || elapsed >= notice.until ? '' : notice.text;

export function formatClock(seconds) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}
