// Benchmark-only candidate. Deliberately not imported by the shipped scene.
// Structural placement/classification is fixed for a mission; HP and open
// remain mutable (including direct mutations in previews). Scan their bits
// rather than relying on every current and future caller to bump a revision.
export function createStructureCache() {
  let previous = null, bits = new Uint8Array(0), floor = null;
  return {
    invalidate() { previous = null; },
    needsSync(pieces, overview, selectedLevel) {
      const nextFloor = overview ? selectedLevel : null;
      let changed = previous !== pieces || floor !== nextFloor || bits.length !== pieces.length;
      if (bits.length !== pieces.length) bits = new Uint8Array(pieces.length);
      for (let i = 0; i < pieces.length; i++) {
        const piece = pieces[i];
        const value = Number(piece.hp > 0) | (Number(Boolean(piece.open)) << 1);
        if (bits[i] !== value) { bits[i] = value; changed = true; }
      }
      previous = pieces;
      floor = nextFloor;
      return changed;
    },
  };
}

function replaceOnce(code, from, to) {
  if (code.indexOf(from) < 0 || code.indexOf(from) !== code.lastIndexOf(from)) throw Error('Structural cache anchor missing or ambiguous: ' + from);
  return code.replace(from, to);
}

export function applyStructureCache(code, mode) {
  if (mode !== 'cache' && mode !== 'validate') return code;
  code = `import { createStructureCache as __makeStructureCache } from '/scripts/perf-structure-cache.mjs';\n` + code;
  code = replaceOnce(code, 'export function createScene(canvas, map, preset = graphicsPresets.Medium) {',
    'export function createScene(canvas, map, preset = graphicsPresets.Medium) {\n  const __structureCache = __makeStructureCache();');
  const marker = '    // Structural display sync.';
  code = replaceOnce(code, marker, `${marker}\n    if (__structureCache.needsSync(state.wallPieces, overview, selectedLevel)) {`);
  const end = '    instanceTransform.rotation.set(0, 0, 0);';
  // Compare against the original inline expressions, independent of the
  // extracted helpers, on every draw including cache hits.
  const validate = mode === 'validate' ? `
    // Structural display validation.
    for (const { indices } of wallBatches) for (const index of indices) {
      const piece = state.wallPieces[index];
      const expected = Number(piece.hp > 0 && !hiddenRails.has(piece.wall) && !piece.slope && !piece.tree && !piece.open && (!overview || !piece.ceiling&&(piece.stair || (piece.level ?? 0) === selectedLevel)));
      if (wallDisplay[index] !== expected) throw Error('Wall visibility mismatch: ' + index);
    }
    for (const { mesh, items } of trimBatches) for (let instance = 0; instance < items.length; instance++) {
      const piece = state.wallPieces[items[instance].piece];
      const expected = Number(piece.hp > 0 && (!overview || !piece.ceiling && (piece.stair || (piece.level ?? 0) === selectedLevel)));
      if (trimDisplay.get(mesh)[instance] !== expected) throw Error('Trim visibility mismatch: ' + instance);
    }` : '';
  code = replaceOnce(code, end, `${end}\n    }${validate}`);
  return replaceOnce(code, 'reset: (heading = -0.55) => { impactEffects.reset();',
    'reset: (heading = -0.55) => { __structureCache.invalidate(); impactEffects.reset();');
}
