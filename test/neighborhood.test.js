import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { maps } from '../src/maps/index.js';
import { lakeside as area } from '../src/neighborhoods/lakeside.js';
import { distanceToLine, houseOutline, inside, lotFits, lotOutline } from '../src/neighborhoods/layout.js';

const lot = id => area.lots.find(l => l.id === id), square = l => Math.abs(Math.sin(l.yaw)) < 1e-9;

test('every lot is clear of the streets, the water, the edge and the other lots', () => {
  assert.ok(area.lots.length > 100);
  assert.equal(new Set(area.lots.map(l => l.id)).size, area.lots.length);
  for (const l of area.lots) assert.ok(lotFits(l, area, area.lots.filter(other => other !== l)), l.id);
});

test('streets stay dry and join up, and every way in is on one', () => {
  const near = (point, road) => distanceToLine(point, road.points) < 0.1;
  for (const road of area.roads) for (const p of road.points) assert.ok(!inside(p, area.water[0].points), road.id);
  for (const { points: [start] , id } of area.roads) {
    const edge = Math.abs(start[0]) === 350 || Math.abs(start[1]) === 390;
    assert.ok(edge || area.roads.some(other => other.id !== id && near(start, other)), id);
  }
  for (const { id, position } of area.arrivals) assert.ok(area.roads.some(road => distanceToLine(position, road.points) < 3), id);
});

test('Harlow and Fenwick House fit their lots and face away from each other across the lake', () => {
  const street = area.roads[0].points.find(([x]) => x === 10)[1], lake = area.water[0].points;
  for (const id of ['harlow', 'fenwick']) {
    const l = lot(id), { bounds } = maps[id], outline = lotOutline(l);
    assert.ok(square(l)); assert.ok(bounds.maxX - bounds.minX <= l.size[0], id);
    assert.ok(outline.every(p => !inside(p, lake)), `${id} is dry`);
    const [back] = outline, away = back[1] < l.position[2] ? -1 : 1;
    assert.ok(inside([l.position[0], back[1] + away * 8], lake), `${id} backs onto the lake`);
  }
  assert.ok(Math.abs(Math.abs(lot('harlow').yaw - lot('fenwick').yaw) - Math.PI) < 1e-9);
  // Harlow's own map puts the middle of its street 25.46 m in front of its origin.
  assert.ok(Math.abs(lot('harlow').position[2] + maps.harlow.bounds.maxZ - 4 - street) < 0.01);
});

test('Fenwick House and the support house are square to Harlow and within the 80 m a shot reaches', () => {
  const gap = (a, b) => Math.min(...a.map(p => distanceToLine(p, b, true)));
  const support = area.lots.filter(l => l.support); assert.ok(support.length);
  for (const l of [lot('fenwick'), ...support]) { assert.ok(square(l), l.id); assert.ok(gap(houseOutline(l), houseOutline(lot('harlow'))) < 80, l.id); }
});

test('the picture in the plan shows the current layout', () => {
  const drawn = readFileSync(new URL('../docs/neighborhood-map.svg', import.meta.url), 'utf8');
  assert.equal(drawn.match(/fill="#dfe6c9"/g).length, area.lots.length);
});
