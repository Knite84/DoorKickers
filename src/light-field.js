// The baked light field: how much daylight, sun and lamp light reaches each point of a grid laid
// over the building. Pure, so the same code runs in the background (src/light-worker.js), in the
// page when there is no worker, and in the tests.
import { createLightingModel } from './lighting.js';

const cell = 0.65;
export function lightGrid(map) {
  const width = Math.ceil((map.bounds.maxX - map.bounds.minX) / cell), depth = Math.ceil((map.bounds.maxZ - map.bounds.minZ) / cell);
  const levels = map.levels ?? [{ elevation: 0 }], heights = map.fixtures ? [0.2, 1.2, 2.2] : [1.2];
  // Stack three RGBA bands in one texture. The first is also read by the AI.
  const bandBytes = width * depth * levels.length * heights.length * 4;
  return { cell, width, depth, levels, heights, layers: levels.length * heights.length, bandBytes, bytes: bandBytes * 3 };
}
// What the bake reads from a map. Only this is sent to the worker.
export const lightMap = ({ bounds, levels, fixtures, rooms, ceilings, windows, walls, doors, floors }) => ({ bounds, levels, fixtures, rooms, ceilings, windows, walls, doors, floors });

// RGB is the weighted mean light direction. Opposing sources cancel out,
// leaving softer fill. Alpha records how much light the sources contribute.
function writeDirection(target, at, directions, offset) {
  const weight = directions[offset + 3];
  const scale = weight ? 127 / weight : 0;
  for (let i = 0; i < 3; i++) target[at + i] = Math.round(128 + directions[offset + i] * scale);
  target[at + 3] = Math.round(255 * Math.min(1, weight));
}

// Fills `target` one point at a time, so a caller without a worker can spread it over frames.
// `columns` limits it to the parts of the plan that a change can reach (src/light-rebake.js).
export function* bakeLight(map, model, grid, target, state, columns) {
  const { width, depth, levels, heights } = grid;
  const directions = new Float32Array(8);
  let at = 0;
  for (const level of levels) for (const height of heights) {
    for (let z = 0; z < depth; z++) for (let x = 0; x < width; x++) {
      if (columns && !columns[z * width + x]) { at += 4; continue; }
      const sample = model.sample([map.bounds.minX + (x + 0.5) * cell, map.bounds.minZ + (z + 0.5) * cell],
        level.elevation, state?.destroyedLights, height, map.fixtures ? state : { timeOfDay: state?.timeOfDay }, directions);
      writeDirection(target, at + grid.bandBytes, directions, 0);
      writeDirection(target, at + grid.bandBytes * 2, directions, 4);
      target[at++] = Math.round(sample.daylight * 255);
      target[at++] = sample.solar * 255;
      target[at++] = Math.round(sample.electric * 255);
      target[at++] = sample.interior ? 255 : 0;
      yield;
    }
  }
}

// The worker's side of the conversation, kept here so the tests can hold it too:
// { map } once, { pieces } once per mission, then { bake } for each change.
export function createLightBaker() {
  let map, model, grid, pieces = [];
  return message => {
    if (message.map) { map = message.map; model = createLightingModel(map); grid = lightGrid(map); }
    if (message.pieces) pieces = message.pieces.map(piece => ({ ...piece, hp: 1 }));
    if (!message.bake) return null;
    const { id, removed, doors, fixtures, timeOfDay, field, columns } = message.bake;
    pieces.forEach((piece, index) => { piece.hp = removed[index] ? 0 : 1; });
    const state = { wallPieces: pieces, doors, destroyedLights: fixtures, timeOfDay };
    const target = field ?? new Uint8Array(grid.bytes);
    for (const _ of bakeLight(map, model, grid, target, state, columns)) { /* All at once: nobody waits for this thread. */ }
    return { id, field: target };
  };
}
