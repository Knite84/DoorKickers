import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courtyard } from '../src/maps/courtyard.js';
import { martelli } from '../src/maps/martelli.js';
import { defaults } from '../src/rules.js';
import { createMission } from '../src/simulation.js';
import { equip } from '../src/kit.js';
import { fireWeapon } from '../src/weapons.js';
import { fireGuardShot } from '../src/guard-tactics.js';
import { guardWeaponPose } from '../src/npc-body.js';
import { piece } from '../src/furniture.js';
import { crossing, furnitureWeight, stopsPistols } from '../src/furniture-makeup.js';
import { keptDamage } from '../src/materials.js';
import { shotMarks } from '../src/impacts.js';
import { penetration } from '../scripts/score/range.mjs';

const rules = { ...defaults, guardCount: 0, unlimitedAmmo: true };
const arena = (...props) => ({ ...courtyard, walls: [], doors: [], windows: [], props, decor: [], patrols: [[[9, 6], [9.5, 6]]] });
const EAST = [1, 0, 0], SOUTH = [0, 0, 1];
function shoot(map, gun, origin, direction = EAST) {
  const state = createMission(map, rules); state.status = 'active';
  const [id, model] = gun.split(':'); equip(state, id); if (model) state.inventory.weapons[id].model = model;
  return { state, shot: fireWeapon(state, map, rules, origin, direction) };
}
const cost = (prop, origin, direction = EAST) => crossing(prop, origin, direction)?.cost ?? 0;

test('9 mm and buckshot go through an interior wall', () => {
  const left = penetration();
  for (const round of ['9mm', 'buckshot']) assert.ok(left[round]['drywall wall'] > 30, `${round}: ${left[round]['drywall wall']}%`);
  assert.ok(left['9mm']['drywall wall'] < left['5.56']['drywall wall'] && left['5.56']['drywall wall'] < left['.338']['drywall wall'], 'a bigger round loses less');
});

test('a nightstand stops no rifle; a full shelf of books or a washer stops pistols but not a .50', () => {
  const stand = cost(piece('nightstand', 'plain', [2, 0], { facing: 'left' }), [0, 0.3, 0]);
  assert.ok(stand > 2 && stand < 3.2, `nightstand ${stand}`);   // a Glock has 2 to spend, the weakest rifle 3.2
  const books = cost(piece('bookcase', 'tall', [2, 0], { facing: 'left' }), [0, 0.55, 0.05]);
  assert.ok(books > 4 && books < 11, `books ${books}`);
  const washer = cost(piece('laundryMachine', 'washer', [2, 0]), [0, 0.8, 0]);
  assert.ok(washer > 4 && washer < 11, `washer ${washer}`);
});

test('shooting a desk end-on is harder than through its front, and a table only stops what hits its top or a leg', () => {
  const dresser = piece('dresser', 'low', [0, 0]);
  assert.ok(cost(dresser, [-5, 0.4, 0]) > cost(dresser, [0.3, 0.4, -5], SOUTH) * 1.5);
  const table = piece('diningTable', 'six', [2, 0]);
  assert.equal(crossing(table, [0, 0.4, 0], EAST), null, 'between the legs');
  assert.ok(cost(table, [0, 0.73, 0]) > 11, 'along the top');
  const { shot } = shoot(arena(table), 'pistol', [0, 0.4, 0]);
  assert.ok(!shot.pellets[0].impacts.some(i => i.kind === 'prop'));
});

test('what counts as cover follows from what stops a pistol', () => {
  for (const kind of ['nightstand', 'dresser', 'fridge', 'laundryMachine', 'fireplace', 'cabinets']) assert.equal(stopsPistols(piece(kind, undefined, [0, 0])), true, kind);
  for (const kind of ['sofa', 'armchair', 'diningTable', 'coffeeTable', 'chair', 'shower']) assert.equal(stopsPistols(piece(kind, undefined, [0, 0])), false, kind);
});

test("guards' bullets follow the same furniture rules", () => {
  const hurt = kind => {
    const map = arena(...(kind ? [piece(kind, undefined, [2, 0])] : [])), state = createMission(map, { ...rules, guardCount: 1 });
    state.status = 'active'; state.player = [4, 0]; state.crouched = true;
    const guard = state.guards[0]; guard.position = [0, 0]; guard.heading = 0; guard.traits = undefined;
    fireGuardShot(state, map, rules, guard);
    return 100 - state.health;
  };
  const open = hurt(null);
  assert.ok(open > 0);
  assert.ok(hurt('sofa') > 0 && hurt('sofa') <= open);
  assert.equal(hurt('fridge'), 0);
});

test('a shot through furniture leaves a hole on both sides, on the parts it went through', () => {
  const stand = piece('nightstand', 'plain', [2, 0]), map = arena(stand);
  const { state, shot } = shoot(map, 'sniper', [0, 0.3, 0]);
  const marks = shotMarks(state, map, shot.pellets[0]).marks.filter(mark => mark.owner.kind === 'prop');
  assert.deepEqual(marks.map(mark => mark.exit), [false, true]);
  assert.ok(marks[0].point[0] < 1.8 && marks[1].point[0] > 2.2);
  const weak = shoot(map, 'pistol', [0, 0.3, 0]);
  assert.deepEqual(shotMarks(weak.state, map, weak.shot.pellets[0]).marks.map(mark => mark.exit), [false]);
});

test('damage left follows the budget left; weights are sensible', () => {
  assert.equal(keptDamage(4, 0), 1); assert.equal(keptDamage(4, 4), 0); assert.ok(Math.abs(keptDamage(4, 3) - 0.5) < 1e-9);
  const kg = (kind, variant) => furnitureWeight(piece(kind, variant, [0, 0]));
  assert.ok(kg('chair', 'dining') < 15 && kg('nightstand') < 40 && kg('dresser') > 50 && kg('laundryMachine') > 60 && kg('fireplace') > 1000);
  for (const prop of martelli.props) { const weight = furnitureWeight(prop); assert.ok(Number.isFinite(weight) && weight > 0, `${prop.kind} ${weight}`); }
});
