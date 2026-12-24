// A click that comes just before the gun is ready again waits for it, instead of being lost.
// Only for guns that fire once a click; an automatic keeps firing while the button is held.
export const earlyClick = 0.15;   // seconds
export function clickWaits(state, weapon) {
  const left = state.nextShot - state.elapsed;
  return !!weapon && !weapon.automatic && state.status === 'active' && !(state.reloadUntil > state.elapsed) && left > 0 && left <= earlyClick;
}
// Mouse buttons must be tracked independently. Pointer events only report the
// first button down and last button up in a multi-button chord.
export function bindCombatMouse(surface, releaseTarget, { primaryDown, primaryUp, secondaryDown, meleeDown }) {
  const down = event => {
    if (event.button === 0) primaryDown(event);
    else if (event.button === 2) secondaryDown(event);
    else if ((event.button === 1 || event.button === 3) && meleeDown) { event.preventDefault(); meleeDown(event); }
  };
  const up = event => { if (event.button === 0) primaryUp(event); };
  surface.addEventListener('mousedown', down);
  releaseTarget.addEventListener('mouseup', up);
  return () => {
    surface.removeEventListener('mousedown', down);
    releaseTarget.removeEventListener('mouseup', up);
  };
}
