// Drawing a route on the briefing's floor plan (src/route.js holds the rules, plan-view.js the
// drawing). Click to add a point, click a point to choose it, drag it to move it.
import { drawRoute } from './plan-view.js';
import { addPoint, maxPoints, movePoint, notePoint, placePoint, planningState, removePoint, routeLegs, routeLength, routeNotes, routeStart } from './route.js';

export const routeBar = `<div class="route-bar" role="group" aria-label="Your route"><p class="route-status" role="status"></p>
  <div class="route-tools"><label>At this point<select data-route="note">${Object.entries(routeNotes).map(([id, note]) => `<option value="${id}">${note.label}</option>`).join('')}</select></label><button data-route="remove">Remove point</button><button data-route="clear">Clear route</button></div></div>`;

// `owner` is whose route this is: 'player' or 'mate'. `drawBase` draws the plan and returns its fit; `getFloor` is the floor on show. `memory` outlives
// the screen, which is built again whenever a setting changes.
export function attachRouteEditor({ canvas, bar, map, entryPoint, points: saved, getFloor, drawBase, onChange, memory = {}, owner = 'player' }) {
  const ctx = canvas.getContext('2d'), start = routeStart(map, entryPoint, owner), find = name => bar.querySelector(`[data-route="${name}"]`);
  const status = bar.querySelector('.route-status'), note = find('note'), remove = find('remove'), clear = find('clear');
  if (memory.map !== map) Object.assign(memory, { map, selected: saved.length - 1, cleared: null, legs: new Map() });
  if (owner === 'mate') for (const option of note.options) option.textContent = routeNotes[option.value].mate ?? option.textContent;
  let points = saved, selected = Math.min(memory.selected, points.length - 1), cleared = memory.cleared, hint = '', fit = null, legs = [], grabbed = null;
  const measure = () => { legs = points.length ? routeLegs(planningState(map), map, start, points, memory.legs) : []; if (memory.legs.size > 500) memory.legs.clear(); };
  const summary = () => {
    if (!points.length) return cleared ? 'Route cleared.' : owner === 'mate' ? 'Click the plan to draw where your teammate goes. Without a route they follow you.' : 'Click the plan to draw a route from your way in. You can also go without one.';
    const warnings = [legs.some(leg => leg.blocked) && 'Red: no open way through. Breach there, or go round.', legs.some(leg => leg.locked) && 'It goes through a locked door.'].filter(Boolean);
    return [`${points.length} point${points.length > 1 ? 's' : ''} · ${Math.round(routeLength(legs))} m.`, ...warnings, ...(warnings.length ? [] : ['New points go after the chosen one. Drag to move.'])].join(' ');
  };
  function draw() {
    Object.assign(memory, { selected, cleared });
    if (!ctx) return;
    fit = drawBase(); drawRoute(ctx, fit, getFloor(), { legs, points, selected, owner });
    const text = hint || summary(); if (status.textContent !== text) status.textContent = text;
    const chosen = points[selected];
    note.disabled = remove.disabled = !chosen; note.value = chosen?.note ?? 'move';
    clear.disabled = !points.length && !cleared; clear.textContent = !points.length && cleared ? 'Bring it back' : 'Clear route';
  }
  function change(next, index) { points = next; selected = Math.min(index, points.length - 1); hint = ''; measure(); onChange(points); draw(); }
  const spot = event => { const box = canvas.getBoundingClientRect(); return [(event.clientX - box.left) * canvas.width / box.width, (event.clientY - box.top) * canvas.height / box.height]; };
  function pointAt([x, z]) {
    let found = -1, nearest = 14;
    points.forEach((point, i) => {
      const away = Math.hypot(fit.x(point.position[0]) - x, fit.z(point.position[1]) - z);
      if (Math.round(point.elevation / 3.2) === getFloor() && (away < nearest || away === nearest && i === selected)) { nearest = away; found = i; }
    });
    return found;
  }
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !fit) return;
    event.preventDefault();
    const at = spot(event), hit = pointAt(at);
    if (hit < 0) {
      const place = placePoint(map, fit.place(...at), getFloor());
      if (!place) { hint = 'Nowhere to stand there on this floor.'; return draw(); }
      if (points.length >= maxPoints) { hint = `A route can have ${maxPoints} points.`; return draw(); }
      const added = addPoint(points, place, selected < 0 ? points.length - 1 : selected);
      cleared = null; change(added.points, added.index);
    } else { selected = hit; hint = ''; draw(); }
    grabbed = { from: at, moved: false };
    try { canvas.setPointerCapture(event.pointerId); } catch { /* The pointer is already gone. */ }
  });
  canvas.addEventListener('pointermove', event => {
    if (!fit) return;
    const at = spot(event);
    canvas.style.cursor = grabbed?.moved ? 'grabbing' : pointAt(at) >= 0 ? 'grab' : 'crosshair';
    if (!grabbed || !grabbed.moved && Math.hypot(at[0] - grabbed.from[0], at[1] - grabbed.from[1]) < 5) return;
    grabbed.moved = true;
    const place = placePoint(map, fit.place(...at), getFloor()), now = points[selected];
    if (!place || place.position[0] === now.position[0] && place.position[1] === now.position[1]) return;
    points = movePoint(points, selected, place); measure(); draw();
  });
  const release = () => { if (grabbed?.moved) onChange(points); grabbed = null; };
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
  note.addEventListener('change', () => change(notePoint(points, selected, note.value), selected));
  remove.addEventListener('click', () => change(removePoint(points, selected), Math.max(0, selected - 1)));
  clear.addEventListener('click', () => {
    if (points.length) { cleared = points; change([], -1); } else if (cleared) { const back = cleared; cleared = null; change(back, back.length - 1); }
  });
  measure();
  return { draw };
}
