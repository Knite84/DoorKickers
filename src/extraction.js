// A map may offer several interchangeable extraction zones. Legacy buildings
// retain their one authored exit; only explicitly configured maps get more.
export const extractionPoints = map => map.extractions ?? (map.extraction ? [map.extraction] : []);

export function inExtraction(position, height, exit, extraRadius = 0, heightTolerance = .5) {
  return Math.abs((height ?? 0) - (exit.elevation ?? 0)) < heightTolerance
    && Math.hypot(position[0] - exit.position[0], position[1] - exit.position[1]) < exit.radius + extraRadius;
}

export const extractionAt = (state, map) => extractionPoints(map).find(exit => inExtraction(state.player, state.playerY, exit)) ?? null;

export function nearestExtraction(state, map) {
  const exits = extractionPoints(map);
  let closest = null, best = Infinity;
  for (const exit of exits) {
    const distance = Math.hypot(state.player[0] - exit.position[0], state.player[1] - exit.position[1], (state.playerY ?? 0) - (exit.elevation ?? 0));
    if (distance < best) { best = distance; closest = exit; }
  }
  return closest;
}
