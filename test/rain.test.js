import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rainField, rainShelter } from '../src/rain.js';
import { maps } from '../src/maps/index.js';

test('rain ends on the highest roof slope, overhang or flat ceiling',()=>{
  const height = rainShelter({
    roof:{ wings:[[0,0,4,4],[1,0,7,6]], pitch:.5, eave:5, overhang:.5 },
    ceilings:[{center:[-2,1],size:[2,2],elevation:3}],
  });
  assert.equal(height(-4,0),0);
  assert.equal(height(-2,1),3);
  assert.equal(height(-.5,2),5);
  assert.equal(height(3,3),6.25);
  assert.equal(height(4,3),6.75);
});

test('rain streaks stay outside covered rooms on all maps, including when recycled',()=>{
  for (const map of Object.values(maps)) {
    const { positions, advance } = rainField(map), height = rainShelter(map);
    assert.ok(positions.length>0);
    for (const dt of [0,1/60,3,1/30]) {
      advance(dt);
      for (let i=0;i<positions.length;i+=6) {
        const [x,y,z,tx,ty,tz] = positions.subarray(i,i+6);
        assert.ok(y>=height(x,z)-1e-5 && y<=16,map.id);
        assert.ok(x===tx && z===tz && ty>y && ty-y<.161,map.id);
      }
    }
  }
});
