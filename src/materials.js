// What walls and furniture are made of, and what that does to a bullet.
//
// `density` is in kg/m³. Woods, boards and drywall are published ranges (sources in
// docs/IMPROVEMENT_PLAN.md); the rest are ordinary handbook figures, rounded. `gives` is how
// easily a round pushes through for that weight: 1 for wood, less for things that crumble
// or part. Neither says exactly how far a real bullet goes: there is no good public data for
// bullets through furniture. The aim is that the order is right.
//
// A round has a penetration budget (`penetration` in kit.js: a 9 mm has 2, a 5.56 has 4, a
// .50 has 11 or 12) and spends `lossPerCm` of it for each centimetre it travels.
export const materials = {
  drywall: { density: 700, gives: 0.55 },   // so a 9 mm crosses four sheets, as in the test cited in the plan
  pine: { density: 500 },
  oak: { density: 730 },
  mdf: { density: 750 },
  paper: { density: 700, gives: 0.5 },      // a shelf of books, with the gaps between them
  foam: { density: 35, gives: 0.4 },        // cushions and mattresses
  steel: { density: 7850 },
  granite: { density: 2700 },
  brick: { density: 1900 },
  porcelain: { density: 2400 },
  glass: { density: 2500, gives: 0.3 },
  plastic: { density: 950 },
  soil: { density: 1300 },
  water: { density: 1000 },
};
const spentPerWeight = 0.0009;
// Penetration spent per centimetre, for a material by name or a plain average density.
export const lossPerCm = material => typeof material === 'number' ? material * spentPerWeight : materials[material].density * spentPerWeight * (materials[material].gives ?? 1);
export const densityOf = material => typeof material === 'number' ? material : materials[material].density;

// The share of its damage a round keeps after spending `cost` of its budget.
export const keptDamage = (budget, cost) => Math.sqrt(Math.max(0, budget - cost) / budget);

// Structure. Costs that do not depend on the path: a person, a light interior door, and
// masonry for the few rounds that break it (`breaksMasonry` in kit.js).
export const fixedCosts = { body: 4, door: 1.5, masonry: 8, glass: 0.1 };
const sheet = 1.27;   // cm: drywall is drawn 4.5 cm thick, but is half an inch
const structure = { timber: 'pine', particleboard: 0.375 / spentPerWeight, truss: 0.6 / spentPerWeight };
// What crossing one wall, floor or ceiling piece costs, for `path` metres inside its box.
export function wallCost(piece, path) {
  // Drywall counts its real thickness, more when crossed at a slant.
  if (piece.material === 'drywall' || piece.material === 'ceiling') return lossPerCm('drywall') * sheet * path / Math.min(...piece.size);
  return structure[piece.material] ? lossPerCm(structure[piece.material]) * path * 100 : Infinity;
}
