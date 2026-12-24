import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, MeshStandardMaterial } from 'three';
import { maps } from '../src/maps/index.js';
import { furnitureBoxes, furnitureHeight, piece } from '../src/furniture.js';
import { furnitureDetail } from '../src/furniture-detail.js';
import { batchFurnitureMeshes, furnitureMeshes } from '../src/furniture-mesh.js';
import { tabletopGeometry } from '../src/tabletop-mesh.js';
import { treeBranches } from '../src/site.js';

const material = new MeshStandardMaterial({vertexColors:true});
const meshes = prop => furnitureMeshes(prop,()=>material);
const accents = prop => furnitureBoxes(prop,furnitureDetail).filter(b=>b.shape==='tabletop');

for (const map of [maps.martelli, maps.newhaven]) {
  test(map.id+' decor rests on its supporting furniture within its edges', () => {
    const seen = new Set();
    for (const prop of map.props.filter(p=>['nightstand','diningTable','coffeeTable','island'].includes(p.kind))) {
      const rendered = meshes(prop);
      for (const part of accents(prop)) {
        seen.add(part.item);
        const shape = tabletopGeometry(part.item);
        assert.equal(shape.attributes.color.count,shape.attributes.position.count);
        const mesh = rendered.find(m=>m.geometry===shape && m.position.x===part.center[0] && m.position.z===part.center[2]);
        const bounds = new Box3().setFromObject(mesh,true);
        const surface = (prop.elevation??0) + furnitureHeight(prop);
        assert.ok(Math.abs(bounds.min.y-surface)<.005,part.item);
        for (const [axis,i] of [['x',0],['z',1]]) {
          assert.ok(bounds.min[axis]>=prop.position[i]-prop.size[i]/2,part.item);
          assert.ok(bounds.max[axis]<=prop.position[i]+prop.size[i]/2,part.item);
        }
      }
    }
    assert.deepEqual(seen,new Set(['books','vase','tray','fruit','setting']));
  });

  test(map.id+' branch joints connect trunks to crown centres', () => {
    const before = structuredClone(map.trees);
    const {limbs,crowns} = treeBranches(map.trees);
    assert.deepEqual(map.trees,before);
    assert.ok(crowns.length>map.trees.length);
    crowns.forEach((c,i)=>{
      const {from,to} = limbs[2*i];
      assert.ok(map.trees.some(t=>t.position[0]===from[0] && t.position[1]===from[2]
        && from[1]>t.base && from[1]<=t.base+t.height-t.canopy));
      assert.deepEqual(limbs[2*i+1].from,to);
      assert.deepEqual(limbs[2*i+1].to,c.center);
    });
  });
}

test('place settings rotate with the table, batch together and retain their damage owner', () => {
  const entries = [];
  const settings = tabletopGeometry('setting');
  for (const [index,facing] of ['left','right','up','down'].entries()) {
    const prop = piece('diningTable','six',[index*3,0],{facing});
    assert.equal(furnitureBoxes(prop).some(b=>b.shape==='tabletop'),false);
    const mats = meshes(prop).filter(m=>m.geometry===settings);
    assert.equal(mats.length,6);
    const bounds = mats.map(m=>new Box3().setFromObject(m,true));
    bounds.forEach((box,i)=>assert.ok(bounds.slice(i+1).every(other=>!box.intersectsBox(other))));
    for (const mesh of mats) entries.push({prop,mesh,owner:{kind:'prop',index}});
  }
  const batches = batchFurnitureMeshes(entries);
  assert.equal(batches.length,1);
  assert.deepEqual(batches[0].mesh.userData.owners,entries.map(e=>e.owner));
});
