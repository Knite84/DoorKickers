import { wingOutline } from './roof.js';

// Static shelter heights are sampled once for each column of falling rain.
// On overlapping hips the uppermost face catches the drop.
export function rainShelter(map) {
  const wings = map.roof?.wings.map(wing=>wingOutline(map.roof,wing)) ?? [];
  return (x,z) => {
    let floor = 0;
    for (const [left,back,right,front] of wings) {
      const inset = Math.min(x-left,right-x,z-back,front-z);
      if (inset>=0) floor = Math.max(floor,map.roof.eave+map.roof.pitch*inset);
    }
    for (const {center,size,elevation} of map.ceilings ?? []) {
      if (Math.abs(x-center[0])<=size[0]/2 && Math.abs(z-center[1])<=size[1]/2)
        floor = Math.max(floor,elevation);
    }
    return floor;
  };
}

export function rainField(map) {
  const {minX,maxX,minZ,maxZ} = map.bounds;
  const count = Math.round((maxX-minX)*(maxZ-minZ)*2.4);
  const positions = new Float32Array(count*6), shelter = rainShelter(map);
  const floors = new Float32Array(count), speeds = new Float32Array(count);
  let seed = 3421;
  const random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for (let i=0; i<count; i++) {
    const x = minX + random()*(maxX-minX), z = minZ + random()*(maxZ-minZ);
    const floor = shelter(x,z);
    floors[i] = floor;
    speeds[i] = 6 + random()*4;
    const y = floor+random()*(16-floor);
    positions.set([x,y,z,x,y+speeds[i]*.016,z],i*6);
  }
  // Recycle both ends together so no line ever spans the whole sky.
  let active = count;
  // Each column is independently distributed over the entire map. Paused
  // columns retain both endpoints and resume from a valid sheltered height.
  function setDensity(mode) { active = mode === 'half' ? Math.ceil(count / 2) : count; }
  function advance(dt) {
    for (let i=0; i<active; i++) {
      const j = i*6+1, next = positions[j]-dt*speeds[i];
      positions[j] = next < floors[i] ? 16 : next;
      positions[j+3] = positions[j]+speeds[i]*.016;
    }
  }
  return { positions, advance, setDensity, get count() { return active; } };
}
