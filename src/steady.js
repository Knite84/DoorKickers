import { blendMotion } from './npc-motion.js';

// The simulation always moves in steps of the same length, however fast the screen draws,
// so a mission plays out the same on a slow computer as on a fast one. The picture is drawn
// part-way between the last two steps, so movement stays smooth above 60 frames a second.
export const STEP = 1 / 60;

export function createClock() {
  let left = 0;
  return {
    // How many steps are due after `dt` more seconds.
    steps(dt) { left += dt; const due = Math.floor(left / STEP + 1e-6); left = Math.max(0, left - due * STEP); return due; },
    // How far past the last step we are, 0 to 1.
    get part() { return Math.min(1, left / STEP); },
    reset() { left = 0; },
  };
}

const people = state => [...state.guards, state.captive, state.mate].filter(Boolean);
// Where everything that moves is, to draw from.
export function remember(state) {
  return {
    state, elapsed: state.elapsed, player: [...state.player], playerY: state.playerY,
    people: new Map(people(state).map(person => [person, {
      position: [...person.position], elevation: person.elevation, heading: person.heading,
      ...(person.motion && { motion: person.motion }),
      ...Object.fromEntries(['duck', 'out', 'raised'].filter(key => person[key] !== undefined).map(key => [key, person[key]])),
    }])),
    thrown: new Map(state.projectiles.map(item => [item, [...item.position]])),
  };
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
// Run `draw` with positions blended between `before` and now, then put the real ones back.
export function drawBetween(before, state, part, draw) {
  if (before?.state !== state || part >= 1) return draw();
  const real = remember(state);
  // A jump of more than a stride is a move to somewhere else, not a step.
  const near = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])) < 0.5;
  try {
    state.elapsed = before.elapsed + (state.elapsed - before.elapsed) * part;
    if (near(before.player, state.player) && Math.abs(before.playerY - state.playerY) < 0.5) { state.player = mix(before.player, state.player, part); state.playerY = before.playerY + (state.playerY - before.playerY) * part; }
    for (const [person, was] of before.people) {
      if (person.ragdoll || !near(was.position, person.position)
        || Math.abs((was.elevation ?? 0) - (person.elevation ?? 0)) >= 0.5) continue;
      person.position = mix(was.position, person.position, part); person.elevation = (was.elevation ?? 0) + ((person.elevation ?? 0) - (was.elevation ?? 0)) * part;
      person.heading = turn(was.heading, person.heading, part);
      for (const key of ['duck', 'out', 'raised']) if (was[key] !== undefined && person[key] !== undefined) person[key] = was[key] + (person[key] - was[key]) * part;
      if (person.motion && was.motion) person.motion = blendMotion(was.motion, person.motion, part);
    }
    for (const [item, was] of before.thrown) if (near(was, item.position)) item.position = mix(was, item.position, part);
    return draw();
  } finally {
    state.elapsed = real.elapsed; state.player = real.player; state.playerY = real.playerY;
    for (const [person, now] of real.people) Object.assign(person, now);
    for (const [item, position] of real.thrown) item.position = position;
  }
}
