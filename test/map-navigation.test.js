import test from 'node:test';
import assert from 'node:assert/strict';
import { createMapNavigation, targetHouse } from '../src/map-navigation.js';
import { larkwater } from '../src/maps/larkwater.js';

const site = { minX: -16, maxX: 16, minZ: -27, maxZ: 30 };
const area = { minX: -250, maxX: 450, minZ: -380, maxZ: 400 };
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);

test('overview fits the entire neighborhood at wide and narrow aspect ratios', () => {
  const nav = createMapNavigation(site, area);
  nav.overview();
  for (const [width, height] of [[1200, 720], [400, 650], [1920, 500]]) {
    nav.resize(width, height);
    for (const corner of [[area.minX, area.minZ], [area.maxX, area.maxZ]]) {
      assert.ok(nav.project(corner).every(v => v > 0 && v < 1));
    }
  }
});

test('zoom preserves the point under the cursor; dragging moves content with the pointer', () => {
  const nav = createMapNavigation(site, area);
  nav.resize(1000, 500);
  nav.overview();
  const point = [120, -100], before = nav.project(point);
  nav.zoom(.5, ...before);
  nav.project(point).forEach((value, i) => close(value, before[i]));
  nav.pan(.1, -.15);
  const after = nav.project(point);
  close(after[0], before[0] + .1); close(after[1], before[1] - .15);
});

test('house, center, and overview recover the view after extreme zoom or pan', () => {
  const nav = createMapNavigation(site, area);
  nav.zoom(.00001);
  assert.equal(nav.view.span, 10);
  nav.pan(1000, -1000);
  nav.centerOn([350, 300]);
  assert.deepEqual(nav.project([350, 300]), [.5, .5]);
  nav.house();
  assert.deepEqual(nav.view.position, [0, 1.5]);
  nav.zoom(1e9);
  assert.ok(nav.view.span > 700);
  nav.overview();
  assert.deepEqual(nav.view.position, [100, 10]);
});

test('target marker is the real Larkwater house, in local world coordinates for any arrival', () => {
  assert.deepEqual(targetHouse(larkwater), [0, -1]);
  assert.deepEqual(targetHouse(larkwater.from('west')), [0, -1]);
  assert.equal(targetHouse({ bounds: site }), null);
});
