import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Each arrangement is one indexed, vertex-coloured mesh in metres, with y=0
// at the supporting surface. Repeated settings share geometry and a draw call.
const cache = new Map();
const porcelain = 0xeee9de, ink = 0x294354, oak = 0xb78b55;
const slab = (w,h,d) => new THREE.BoxGeometry(w,h,d);
const lathe = (profile, sides=18) => new THREE.LatheGeometry(
  profile.map(([r,y])=>new THREE.Vector2(r,y)), sides);
const oval = (w,h,d) => new THREE.SphereGeometry(.5,10,6).scale(w,h,d);

function setting(add) {
  add(slab(.425,.004,.32),0xc7b796,0,.002,0);
  // A shallow stoneware dish with a dark pinstripe just below the lip.
  add(lathe([[0,0],[.078,0],[.13,.018],[.13,.023],[.124,.024],[.093,.009],[0,.009]]),porcelain,0,.004,0);
  add(lathe([[.13,0],[.131,.003]]),ink,0,.022,0);
  add(slab(.084,.009,.155),ink,0,.018,.005);
  for (const z of [.045,.052]) add(slab(.084,.001,.003),0xc6bca7,0,.023,z);
  for (const side of [-1,1]) {
    const x = side*.165;
    add(slab(.013,.006,.138),0x888887,x,.007,.031);
    if (side===1) add(slab(.017,.003,.076),0xc6c4bc,x-.002,.007,-.067);
    else {
      add(slab(.027,.004,.024),0xb5b6b2,x,.007,-.043);
      for (let i=0;i<4;i++) add(slab(.003,.003,.04),0xb5b6b2,x-.012+i*.008,.007,-.074);
    }
  }
}

function vase(add) {
  add(lathe([[0,0],[.052,0],[.073,.04],[.082,.095],[.075,.14],[.045,.177],
    [.035,.197],[.035,.224],[.029,.224],[.029,.19],[0,.18]]),porcelain);
  add(lathe([[.0735,.04],[.0745,.046]]),oak);
  for (let i=0;i<6;i++) {
    const a = i*2.4, reach = .05+.08*(i%3)/2;
    const stem = new THREE.Vector3(Math.sin(a)*reach,.258-.033*(i%3),Math.cos(a)*reach);
    const twig = new THREE.CylinderGeometry(.0015,.003,stem.length(),5);
    twig.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),stem.clone().normalize()));
    add(twig,0x53633a,stem.x/2,.186+stem.y/2,stem.z/2);
    for (let j=0;j<6;j++) {
      const t = .25+.14*j, angle = a+(j%2 ? .98 : -.98);
      const leaf = new THREE.SphereGeometry(.5,5,3).scale(.036,.006,.071)
        .rotateX(-.38-j*.09).rotateY(angle);
      add(leaf,[0x385b42,0x688459,0x87a36f][(i+j)%3],
        stem.x*t+.024*Math.sin(angle),.2+stem.y*t,stem.z*t+.024*Math.cos(angle));
    }
  }
}

function fruit(add) {
  add(lathe([[0,0],[.08,0],[.127,.024],[.162,.058],[.18,.096],[.172,.098],
    [.151,.061],[.12,.036],[.076,.012],[0,.012]]),0xebe2ca);
  add(lathe([[.177,.088],[.181,.096]]),ink);
  for (let i=0;i<10;i++) {
    const r = i<6 ? .096 : i===6 ? 0 : .049, a=i*Math.PI/(i<6 ? 3 : 1.5);
    const x=r*Math.cos(a), z=r*Math.sin(a), y=i<6 ? .077 : i===6 ? .059 : .129;
    add(oval(.093,.087,.091),[0xb73220,0xe69724,0xa4b849,0xd65626][i%4],x,y,z);
    add(new THREE.CylinderGeometry(.002,.003,.016,5),0x573827,x,y+.046,z);
  }
}

function tray(add) {
  add(slab(.41,.016,.25),oak,0,.008,0);
  for (const side of [-1,1]) {
    add(slab(.41,.02,.012),0x87613f,0,.026,side*.119);
    add(slab(.012,.02,.226),0x87613f,side*.199,.026,0);
  }
  for (const [x,h,tint] of [[-.094,.204,ink],[.084,.142,porcelain]]) {
    add(lathe([[0,0],[.065,0],[.073,.01],[.073,h-.018],[.066,h],[0,h]]),tint,x,.016,0);
    add(new THREE.CylinderGeometry(.071,.071,.014,24),oak,x,h+.023,0);
    add(oval(.036,.021,.036),oak,x,h+.035,0);
  }
}

function books(add) {
  for (const [base,w,d,angle,color] of [[0,.163,.225,0,ink],[.032,.145,.208,.12,0x9d4b32]]) {
    for (const y of [.002,.03]) add(slab(w,.004,d).rotateY(angle),color,0,base+y,0);
    add(slab(w-.008,.024,d-.009).rotateY(angle),0xe2d6bd,0,base+.016,0);
    add(slab(.007,.03,d).translate(-w/2+.003,0,0).rotateY(angle),color,0,base+.016,0);
  }
  for (const w of [.083,.051]) add(slab(w,.001,.006).translate(0,0,-w+.018).rotateY(.12),oak,0,.064,0);
}

const builders = { setting, vase, fruit, tray, books };
export function tabletopGeometry(item) {
  if (cache.has(item)) return cache.get(item);
  const parts = [];
  builders[item]((geometry,tint,x=0,y=0,z=0) => {
    const colors = new Float32Array(geometry.attributes.position.count*3);
    const color = new THREE.Color(tint);
    for (let i=0;i<colors.length;i+=3) color.toArray(colors,i);
    geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    parts.push(geometry.translate(x,y,z));
  });
  const combined = mergeGeometries(parts);
  cache.set(item,combined);
  return combined;
}
