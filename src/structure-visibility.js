// Keep these separate: trim is intentionally visible under different rules than
// its structural owner (including stair rails and open stair pieces).
export function wallVisible(piece, hiddenRails, overview, selectedLevel) {
  return Number(piece.hp > 0 && !hiddenRails.has(piece.wall) && !piece.slope && !piece.tree && !piece.open && (!overview || !piece.ceiling && (piece.stair || (piece.level ?? 0) === selectedLevel)));
}

export function trimVisible(piece, overview, selectedLevel) {
  return Number(piece.hp > 0 && (!overview || !piece.ceiling && (piece.stair || (piece.level ?? 0) === selectedLevel)));
}
