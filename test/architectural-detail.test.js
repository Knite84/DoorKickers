import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maps } from '../src/maps/index.js';
import { furnitureBoxes, isFurniture, piece } from '../src/furniture.js';
import { furnitureDetail } from '../src/furniture-detail.js';
import { buildWallPieces } from '../src/destruction.js';
import { doorCenter, doorSize, windowCenter, windowSize } from '../src/world.js';
import { trimFor } from '../src/trim.js';
import { gutterRuns } from '../src/roof.js';

for (const map of [maps.martelli, maps.newhaven]) {
  test(`${map.id} decorative furniture keeps collision boxes and lamp anchors intact`, () => {
    for (const prop of [...map.props, ...map.decor].filter(isFurniture)) {
      const original = furnitureBoxes(prop);
      const drawn = furnitureBoxes(prop, furnitureDetail);
      assert.deepEqual(furnitureBoxes(prop), original);
      assert.deepEqual(drawn.filter(p=>p.fixture), original.filter(p=>p.fixture));
      assert.ok(drawn.length>0);
      for (const part of drawn) {
        assert.ok(part.center.every(Number.isFinite) && part.size.every(n=>n>0), prop.kind);
        if (part.shape==='pillow') assert.ok([part.lean,part.roll,part.yaw].every(Number.isFinite));
      }
    }
  });

  test(`${map.id} projecting trim stays outside adjacent windows and doors`, () => {
    const openings = [...map.windows.map(w=>[windowCenter(w),windowSize(w)]),
      ...map.doors.map(d=>[doorCenter(d),doorSize(d)])];
    const pieces = buildWallPieces(map);
    const casings = trimFor(map,pieces).filter(b=>b.kind==='casing');
    assert.ok(casings.some(b=>b.size[1]===.044), 'projecting sills');
    for (const box of casings) {
      assert.ok(pieces[box.piece] && box.size.every(n=>n>0));
      for (const [center,size] of openings) {
        assert.ok(center.some((x,i)=>Math.abs(box.center[i]-x) >= (box.size[i]+size[i])/2-.002));
      }
    }
  });
}

test('range controls rotate with the kitchen, including the cylinder axes', () => {
  for (const [facing,axis,sign] of [['right',0,1],['up',2,-1],['left',0,-1],['down',2,1]]) {
    const range = piece('cabinets','range',[0,0],{ facing });
    const knobs = furnitureBoxes(range,furnitureDetail).filter(p=>p.axis);
    assert.equal(knobs.length,4);
    for (const knob of knobs) {
      assert.equal(knob.axis, axis===0 ? 'x' : 'z');
      assert.ok(knob.center[axis]*sign>range.size[axis/2]/2);
    }
  }
});

test('gutters follow the exposed perimeter without seams across overlapping wings', () => {
  const roof = { wings: [[0,0,4,3],[2,1,6,3],[0,0,4,3]] };
  const runs = gutterRuns(roof);
  assert.equal(runs.length,6);
  assert.equal(runs.reduce((sum,r)=>sum+r.end-r.start,0),18);
  assert.deepEqual(runs.find(r=>r.along===0 && r.line===3), { along:0, line:3, start:0, end:6, side:1 });
  assert.deepEqual(gutterRuns(null),[]);
});
