// The people guards are looking for: you and, if you brought one, your teammate. Each guard
// deals with one of them at a time (`guard.foe`: 'player' or 'mate'); guard-ai.js chooses who.
import { isArmed } from './kit.js';
import { guardEye } from './npc-body.js';
import { playerEye } from './world.js';

export const mateUp = state => !!state.mate && state.mate.health > 0;
const stealth = { creep: 0.65, crouch: 0.8 };   // how much of a guard's sight range still finds you
const person = (who, position, elevation, eye, armed, gait) => ({ who, position, elevation, eye, armed, gait, rangeFactor: stealth[gait] ?? 1 });
export function intruders(state) {
  const people = [person('player', state.player, state.playerY ?? 0, playerEye(state), isArmed(state), state.gait)];
  if (mateUp(state)) people.push(person('mate', state.mate.position, state.mate.elevation, guardEye(state.mate), true, state.mate.pace));
  return people;
}
// Where the person this guard is dealing with has their head.
export const foeEye = (state, guard) => guard.foe === 'mate' && mateUp(state) ? guardEye(state.mate) : playerEye(state);
