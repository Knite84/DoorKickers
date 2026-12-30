// A lightweight player-centered HUD map. Rasterize the static plan once per map/floor;
// subsequent updates only composite the cached plan and the player/goal symbols.
import { drawArea, drawPlan, planFit } from './plan-view.js';
import { targetHouse } from './map-navigation.js';
import { goalPoint } from './objectives.js';
import { compassPoint } from './hud-model.js';
import { extractionPoints } from './extraction.js';

const areaColors = { land: '#293832', wood: '#354a3d', water: '#25434c', road: '#797b70', verge: '#4a5046', house: '#515d51', full: '#af8244', label: null, entryMarkers: false };
const planColors = { wall: '#b1bcb0', rail: '#6f8266', window: '#769baa', door: '#b6a07b', stair: '#536759', label: null, entryMarkers: false, exitMarker: false };
const playerColor = '#b5f9db', goalColor = '#ffce76', exitColor = '#85d7ef';

export function minimapView(map, state) {
  const levels = map.levels ?? [{ name: 'Ground floor', elevation: 0 }];
  let level = 0;
  for (let i = 1; i < levels.length; i++) if (Math.abs((state.playerY ?? 0) - levels[i].elevation) < Math.abs((state.playerY ?? 0) - levels[level].elevation)) level = i;
  const neighborhood = Boolean(map.outside && !map.outside.inLot(state.player));
  return { neighborhood, level, span: neighborhood ? 160 : 42, up: compassPoint(map.planUpHeading ?? 0) };
}

// Clamp a marker to the edge of the square without changing its bearing from the player.
export function minimapMarker(player, point, span, size, margin = 16) {
  const half = size / 2, scale = size / span;
  const dx = (point[0] - player[0]) * scale, dy = (point[1] - player[1]) * scale;
  const reach = Math.max(Math.abs(dx), Math.abs(dy)), bound = half - margin;
  const factor = reach > bound ? bound / reach : 1;
  return { x: half + dx * factor, y: half + dy * factor, offscreen: factor < 1, angle: Math.atan2(dx, -dy), distance: Math.hypot(point[0] - player[0], point[1] - player[1]) };
}

export function minimapGoal(map, state, view) {
  const point = goalPoint(state, map);
  if (point && extractionPoints(map).includes(point)) return { ...point, kind: 'exit', label: map.extractions ? `Exit: ${point.label}` : 'Extraction' };
  if (point && point !== map.objective) return { ...point, kind: 'goal', label: 'Captive' };
  // On the street the house is the useful destination, not the precise room or a hidden captive.
  if (view.neighborhood) {
    const house = targetHouse(map);
    if (house) return { position: house, kind: 'goal', label: map.house ?? 'Target house' };
  }
  if (!point) return null;
  return { ...point, kind: 'goal', label: point === map.objective ? point.label ?? 'Objective' : 'Captive' };
}

export function createMinimap(canvas) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width, half = size / 2;
  let cachedMap = null, layers = new Map(), lastState = null, lastDraw = -Infinity, lastKey = '';
  function layer(map, view) {
    const key = view.neighborhood ? 'area' : view.level;
    if (layers.has(key)) return layers.get(key);
    const surface = document.createElement('canvas');
    surface.width = surface.height = view.neighborhood ? 2048 : 512;
    const base = surface.getContext('2d');
    if (!base) return null;
    let fit, origin = [0, 0];
    if (view.neighborhood) {
      drawArea(base, map, surface.width, surface.height, areaColors);
      fit = planFit(map.area.bounds, surface.width, surface.height, 6); origin = map.origin;
    } else {
      fit = drawPlan(base, map, view.level, surface.width, surface.height, planColors, []);
    }
    const made = { surface, fit, origin }; layers.set(key, made); return made;
  }
  function arrow(x, y, angle, color, radius) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.beginPath(); ctx.moveTo(0, -radius); ctx.lineTo(radius * .68, radius * .72); ctx.lineTo(0, radius * .35); ctx.lineTo(-radius * .68, radius * .72); ctx.closePath();
    ctx.fillStyle = color; ctx.strokeStyle = '#101713'; ctx.lineWidth = 3; ctx.stroke(); ctx.fill(); ctx.restore();
  }
  return {
    draw(state, map) {
      if (!ctx) return null;
      if (map !== cachedMap) { cachedMap = map; layers = new Map(); lastKey = ''; }
      if (state !== lastState) { lastState = state; lastDraw = -Infinity; lastKey = ''; }
      // Throttle drawing to 30 Hz, and skip unchanged views (including standing still).
      if (state.elapsed - lastDraw < 1 / 30) return null;
      lastDraw = state.elapsed;
      const view = minimapView(map, state), goal = minimapGoal(map, state, view);
      const heading = Math.atan2(state.facing?.[0] ?? 0, -(state.facing?.[1] ?? -1));
      const key = [view.neighborhood, view.level, ...state.player.map(n => n.toFixed(2)), heading.toFixed(2), goal?.label, goal?.kind, ...(goal?.position ?? []), goal?.elevation].join('|');
      if (key === lastKey) return null;
      lastKey = key;
      const base = layer(map, view);
      if (!base) return null;
      ctx.fillStyle = '#202a25'; ctx.fillRect(0, 0, size, size);
      const ratio = size / view.span / base.fit.scale;
      ctx.drawImage(base.surface, half - base.fit.x(state.player[0] + base.origin[0]) * ratio, half - base.fit.z(state.player[1] + base.origin[1]) * ratio, base.surface.width * ratio, base.surface.height * ratio);
      // Fine reference rings help judge the changing scale without extra labels.
      ctx.strokeStyle = '#e0e9d722'; ctx.lineWidth = 1.5;
      for (const radius of [size / 4, size / 2 - 2]) { ctx.beginPath(); ctx.arc(half, half, radius, 0, Math.PI * 2); ctx.stroke(); }
      // All neighborhood exits within the local view are marked; only the active
      // destination gets a directional arrow when it is outside the minimap.
      if (!state.goals?.includes('walk')) for (const exit of map.extractions ?? []) {
        if (goal?.kind === 'exit' && goal.id === exit.id) continue;
        if (!view.neighborhood && Math.round((exit.elevation ?? 0) / 3.2) !== view.level) continue;
        const marker = minimapMarker(state.player, exit.position, view.span, size, 12);
        if (marker.offscreen) continue;
        ctx.beginPath(); ctx.arc(marker.x, marker.y, 7, 0, Math.PI * 2);
        ctx.strokeStyle = exitColor; ctx.lineWidth = 3; ctx.stroke();
      }
      let status = '';
      if (goal) {
        const marker = minimapMarker(state.player, goal.position, view.span, size, 22);
        const color = goal.kind === 'exit' ? exitColor : goalColor;
        if (marker.offscreen) arrow(marker.x, marker.y, marker.angle, color, 14);
        else {
          ctx.save(); ctx.translate(marker.x, marker.y);
          ctx.beginPath();
          if (goal.kind === 'exit') ctx.arc(0, 0, 9, 0, Math.PI * 2);
          else { ctx.moveTo(0, -11); ctx.lineTo(11, 0); ctx.lineTo(0, 11); ctx.lineTo(-11, 0); ctx.closePath(); }
          ctx.fillStyle = '#18211a'; ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.stroke(); ctx.restore();
        }
        const otherFloor = !view.neighborhood && goal.elevation !== undefined && Math.round(goal.elevation / 3.2) !== view.level;
        const floor = otherFloor ? ` · ${map.levels?.[Math.round(goal.elevation / 3.2)]?.name ?? 'Other floor'}` : '';
        status = `${goal.label} · ${Math.round(marker.distance)} m${floor}`;
      }
      arrow(half, half, heading, playerColor, 14);
      return { up: view.up, range: `${view.span} m across`, status, kind: goal?.kind ?? '' };
    },
  };
}
