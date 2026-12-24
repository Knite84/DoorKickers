import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Euler, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { courtyard } from '../src/maps/courtyard.js';
import { defaults } from '../src/rules.js';
import { createMission } from '../src/simulation.js';
import { weaponStrike, finishRifleStrike } from '../src/equipment.js';
import { equip } from '../src/kit.js';
import { reload, fireWeapon } from '../src/weapons.js';
import { rifleStrike, strikeDuration } from '../src/rifle-melee.js';
import { weaponModels } from '../src/weapon-models.js';
import { createHandling, weaponPose } from '../src/weapon-handling.js';
import { heldMesh, poseSleeve } from '../src/hand-rig.js';

const aim = { origin:[0,1.1,0], direction:[1,0,0] };
const map = {...courtyard,walls:[],doors:[],windows:[],props:[],decor:[],patrols:[[[.9,0],[2,0]]]};
const setup = (layout=map) => {
  const state=createMission(layout,{...defaults,guardCount:1});
  state.status='active';
  return state;
};
const start = (state,layout=map,dir=aim.direction) =>
  weaponStrike(state,layout,defaults,aim.origin,dir,{firstPerson:true});

test('rifle chooses stock or jab by first surface distance, with stock for a miss',()=>{
  for (const [distance,style] of [[.6,'stock'],[1.1,'stock'],[1.14,'jab'],[1.58,'jab'],[2,'stock']]) {
    const layout={...map,props:[{position:[distance+.1,0],size:[.2,1]}]};
    const state=setup(layout);
    state.guards=[];
    assert.equal(start(state,layout,[5,0,0]).kind,'windup');
    assert.equal(state.rifleStrike.style,style);
    assert.equal(state.meleeUntil,.65);
    state.elapsed=state.rifleStrike.contact;
    assert.equal(finishRifleStrike(state,layout,defaults,aim).kind,distance>1.6?'miss':'prop');
  }
  const state=setup();
  start(state);
  assert.equal(state.rifleStrike.style,'stock');
});

test('rifle impact, sound and damage happen once at contact, with the original recovery and ammo',()=>{
  const state=setup(), guard=state.guards[0];
  const ammo=--state.ammo;
  start(state);
  state.elapsed=.24;
  assert.equal(guard.health,100);
  assert.equal(finishRifleStrike(state,map,defaults,aim),null);
  assert.ok(!state.events.some(e=>e.type==='strike'));
  assert.equal(reload(state),false);
  assert.equal(start(state),null);
  state.elapsed=.25;
  assert.equal(finishRifleStrike(state,map,defaults,aim).kind,'guard');
  assert.equal(finishRifleStrike(state,map,defaults,aim),null);
  assert.equal(state.events.filter(e=>e.type==='strike').length,1);
  assert.equal(guard.health,75);
  assert.equal(fireWeapon(state,map,defaults,aim.origin,aim.direction),null);
  assert.equal(state.ammo,ammo);
  state.elapsed=.65;
  assert.equal(start(state).kind,'windup');
});

test('turning away, taking cover or switching weapons prevents a queued hit',()=>{
  for (const change of ['look','cover','switch']) {
    const state=setup();
    start(state);
    if (change==='cover') state.playerCover={peeking:false};
    if (change==='switch') equip(state,'knife');
    state.elapsed=.26;
    const result=finishRifleStrike(state,map,defaults,change==='look'?{...aim,direction:[0,0,1]}:aim);
    assert.equal(result?.kind,change==='look'?'miss':undefined);
    assert.equal(state.guards[0].health,100);
  }
});

function poseAt(key,action,elapsed) {
  return weaponPose(createHandling(),{inventory:{equipped:'rifle'},elapsed,rifleStrike:action},{},key);
}
function point(pose,local) {
  return new Vector3(...local).applyEuler(new Euler(...pose.rotation,pose.order??'XYZ')).add(new Vector3(...pose.position));
}
const rifles=Object.entries(weaponModels).filter(([key])=>key.startsWith('rifle:'));
test('all rifle variants lift the barrel, present the correct end and come back to rest',()=>{
  for (const [key,model] of rifles) {
    const pad=[0,.03,model.length+model.muzzle[2]];
    for (const action of [rifleStrike(0,.7),rifleStrike(0,1.4)]) {
      const pose=poseAt(key,action,action.contact);
      const stock=point(pose,pad), muzzle=point(pose,model.muzzle);
      if (action.style==='stock') {
        assert.ok(point(poseAt(key,action,.145),model.muzzle).y>.02,key);
        assert.ok(stock.z<muzzle.z && Math.hypot(stock.x,stock.y)<.055,key);
      } else {
        assert.ok(muzzle.z<stock.z && Math.hypot(muzzle.x,muzzle.y)<.055,key);
      }
      assert.deepEqual(poseAt(key,action,strikeDuration),poseAt(key,null,strikeDuration));
      let last=poseAt(key,action,0);
      for(let i=1;i<=130;i++) {
        const current=poseAt(key,action,i*.005);
        for(const p of [model.muzzle,pad]) assert.ok(point(last,p).distanceTo(point(current,p))<.08,key);
        last=current;
      }
    }
  }
});

test('sleeves steer independently while the rifle and closed grip retain their bind pose',()=>{
  const gun=new Object3D();
  const pose=poseAt('rifle',rifleStrike(0,.6),.245);
  gun.position.set(...pose.position);
  gun.rotation.set(...pose.rotation,pose.order);
  for (const side of [-1,1]) {
    const parts=weaponModels.rifle.parts.filter(p=>side===1?!p.moves:p.moves==='support');
    const mesh=heldMesh(parts,new MeshStandardMaterial(),false,true);
    const wrist=mesh.skeleton.bones[0], cuff=mesh.skeleton.getBoneByName('cuff');
    const original=wrist.position.clone();
    poseSleeve(mesh,gun,side,pose.armBlend);
    assert.ok(cuff.quaternion.angleTo(new Object3D().quaternion)>.1);
    assert.deepEqual(wrist.position,original);
    assert.equal(wrist.quaternion.w,1);
    poseSleeve(mesh,gun,side);
    assert.equal(cuff.quaternion.w,1);
    assert.equal(mesh.skeleton.getBoneByName('elbow').position.length(),0);
  }
});
