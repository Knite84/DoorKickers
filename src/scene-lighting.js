import * as THREE from 'three';
import { createLightingModel, lightGeometryKey, lightingProfile, sunDirection, useBakedLightSamples } from './lighting.js';
import { affectedLightColumns, captureLightState } from './light-rebake.js';
import { bakeLight, lightGrid, lightMap } from './light-field.js';
import { bakeContactField, contactGrid, CONTACT_RANGE } from './contact-shading.js';
import { damageCount } from './spatial.js';
import { activeProps } from './world.js';

// The worker that bakes light in the background; null where there is none (Node, old browsers).
function startWorker(map) {
  if (typeof Worker === 'undefined') return null;
  try {
    const worker = new Worker(new URL('./light-worker.js', import.meta.url), { type: 'module' });
    worker.postMessage({ map: lightMap(map) });
    return worker;
  } catch { return null; }
}
const keptFields = 8;   // finished fields to remember: guards open and close the same few doors

export function createSceneLighting(map, pieces = []) {
  const model=createLightingModel(map);
  const grid = lightGrid(map), { cell, width, depth, levels, heights, layers } = grid;
  const data = new Uint8Array(grid.bytes);
  let worker = startWorker(map);
  // Without a worker the page fills the first field itself, before the scene draws.
  if (!worker) for (const _ of bakeLight(map, model, grid, data)) { /* All at once. */ }
  const texture=new THREE.DataTexture(data,width,depth*layers*3,THREE.RGBAFormat);texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;
  const uniforms={
    lightField:{value:texture},lightBounds:{value:new THREE.Vector4(map.bounds.minX,map.bounds.minZ,width*cell,depth*cell)},
    lightLevels:{value:levels.length},lightDay:{value:1},lightSunny:{value:1},lightPower:{value:1},lightVision:{value:0},lightTactical:{value:0},
    lightSlices:{value:heights.length},lightSliceDepth:{value:depth},
    lightSolar:{value:1},lightWeather:{value:1},
    // Short-lived lights from muzzle flashes, explosions and fires (steps 5.3, 6.1):
    // dynamicLight is xyz world position and w radius; dynamicColor is rgb times strength.
    dynamicLight:{value:Array.from({length:4},()=>new THREE.Vector4(0,0,0,1))},
    dynamicColor:{value:Array.from({length:4},()=>new THREE.Vector3(0,0,0))},
  };
  // Baked contact shading (src/contact-shading.js): soft darkening where floors
  // meet walls and furniture and where walls meet the ceiling. It dims ambient
  // and electric light only, never direct sun, and rebakes after damage.
  const contact = contactGrid(map), contactData = bakeContactField(map, pieces, map.props, contact);
  const contactTexture = new THREE.DataTexture(contactData, contact.width, contact.depth * contact.levels.length, THREE.RGFormat);
  contactTexture.minFilter = contactTexture.magFilter = THREE.LinearFilter; contactTexture.needsUpdate = true;
  const ceilings = [0, 1, 2, 3].map(i => contact.ceilings[i] ?? 2.8);
  Object.assign(uniforms, {
    contactField: { value: contactTexture }, contactLevels: { value: contact.levels.length },
    contactBounds: { value: new THREE.Vector4(contact.minX, contact.minZ, contact.width * contact.cell, contact.depth * contact.cell) },
    contactDepth: { value: contact.depth }, contactRange: { value: CONTACT_RANGE },
    contactCeilings: { value: new THREE.Vector4(...ceilings) }, contactStrength: { value: 0.75 },
  });
  let contactKey = 0, contactTime = -Infinity;
  const decorated=new WeakSet();
  // outdoor: always lit as outside (the roof sits inside the house footprint,
  // where the baked field says indoor).
  function decorate(material,heat=0,{outdoor=false}={}){
    if(decorated.has(material)||!material.isMeshStandardMaterial)return material;
    decorated.add(material);
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms, uniforms, {
        bodyHeat: { value: heat }, forceOutdoor: { value: outdoor ? 1 : 0 },
        indoorSpecular: { value: material.metalness >= .7 ? .55 : material.transparent && material.metalness > .2 ? .4 : .1 },
      });
      shader.vertexShader='varying vec3 vLightWorld;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
        vec4 lightWorld=vec4(transformed,1.0);
        #ifdef USE_INSTANCING
          lightWorld=instanceMatrix*lightWorld;
        #endif
        #ifdef USE_BATCHING
          lightWorld=batchingMatrix*lightWorld;
        #endif
        vLightWorld=(modelMatrix*lightWorld).xyz;
        #include <project_vertex>`);
      shader.fragmentShader=`varying vec3 vLightWorld;
        uniform sampler2D lightField;uniform vec4 lightBounds;
        uniform float lightLevels,lightDay,lightSunny,lightPower,lightVision,lightTactical,bodyHeat,lightSlices,lightSliceDepth,lightSolar,lightWeather,indoorSpecular,forceOutdoor;
        uniform sampler2D contactField;uniform vec4 contactBounds,contactCeilings;uniform float contactLevels,contactDepth,contactRange,contactStrength;
        uniform vec4 dynamicLight[4];uniform vec3 dynamicColor[4];
        vec4 lightBand(vec2 lower, vec2 upper, float t, float band) {
          vec2 offset = vec2(0.0, band / 3.0);
          return mix(texture2D(lightField, lower+offset), texture2D(lightField, upper+offset), t);
        }
        // A broad highlight for polished surfaces, softened when several
        // directions contribute. The sky probe still supplies ambient reflections.
        float sheen(vec3 reflection, vec3 incoming, float rough) {
          float alignment = clamp(dot(reflection, incoming), 0.0, 1.0);
          return pow(alignment, mix(42.0, 5.0, rough)) * (1.0-rough);
        }
        float contactShade(vec3 world,vec3 worldNormal,float indoor){
          vec3 p=world+worldNormal*0.08;
          float level=clamp(floor((p.y+0.03)/3.2),0.0,contactLevels-1.0);
          float height=p.y-level*3.2;
          float ceiling=level<0.5?contactCeilings.x:level<1.5?contactCeilings.y:level<2.5?contactCeilings.z:contactCeilings.w;
          vec2 uv=clamp((p.xz-contactBounds.xy)/contactBounds.zw,vec2(0.0005),vec2(0.9995));
          float edge=0.5/contactDepth;
          uv.y=(clamp(uv.y,edge,1.0-edge)+level)/contactLevels;
          vec2 distance=texture2D(contactField,uv).rg*contactRange;
          float nearFloor=(1.0-smoothstep(0.0,0.65,distance.r))*(1.0-smoothstep(0.05,0.7,height));
          float nearCeiling=(1.0-smoothstep(0.0,0.45,distance.g))*(1.0-smoothstep(0.05,0.5,ceiling-height))*indoor;
          float seam=(1.0-smoothstep(0.0,0.25,distance.r))*(1.0-smoothstep(0.1,0.32,height));
          return 1.0-min(0.85,contactStrength*(nearFloor*0.85+nearCeiling*0.7+seam*0.6));
        }
        `+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        if(lightTactical<0.5){
          vec3 worldNormal=inverseTransformDirection(normal,viewMatrix);
          vec2 fieldUV=clamp((vLightWorld.xz+worldNormal.xz*0.16-lightBounds.xy)/lightBounds.zw,vec2(0.001),vec2(0.999));
          float lightFloor=clamp(floor((vLightWorld.y+0.03)/3.2),0.0,lightLevels-1.0);
          float edge=0.5/lightSliceDepth;
          fieldUV.y=clamp(fieldUV.y,edge,1.0-edge);
          float slice=clamp(vLightWorld.y-lightFloor*3.2-0.2,0.0,lightSlices-1.0);
          float firstSlice=floor(slice);
          float layer=lightFloor*lightSlices+firstSlice;
          float layerCount=lightLevels*lightSlices*3.0;
          float upperLayer=lightFloor*lightSlices+min(firstSlice+1.0,lightSlices-1.0);
          vec2 lower=vec2(fieldUV.x,(fieldUV.y+layer)/layerCount);
          vec2 upper=vec2(fieldUV.x,(fieldUV.y+upperLayer)/layerCount);
          vec4 field=lightBand(lower,upper,fract(slice),0.0);
          float indoor=field.a*(1.0-forceOutdoor);
          float contact=contactShade(vLightWorld,worldNormal,indoor);
          float daylight=lightDay*lightWeather;
          float ambient=mix(1.0,0.016+field.r*0.42*daylight,indoor)*contact;
          float direct=mix(1.0,field.g*lightSunny*lightSolar,indoor);
          outgoingLight=reflectedLight.directDiffuse*direct+reflectedLight.indirectDiffuse*ambient+totalSpecular*mix(1.0,indoorSpecular,indoor)+totalEmissiveRadiance;
          vec3 reflection=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          if (indoor>0.0 && field.r>0.0) {
            vec4 windowLight=lightBand(lower,upper,fract(slice),1.0);
            vec3 incoming=(windowLight.rgb*255.0-128.0)/127.0;
            vec3 tint=mix(vec3(0.49,0.65,1.0),vec3(0.82,0.92,1.0),lightDay);
            float facing=max(dot(worldNormal,incoming),0.0);
            float fill=0.16+1.23*facing+0.34*windowLight.a;
            float glint=sheen(reflection,incoming,roughnessFactor);
            outgoingLight+=tint*field.r*daylight*indoor*contact*(diffuseColor.rgb*fill+glint*0.48);
          }
          if (lightPower*field.b>0.0) {
            vec4 lamp=lightBand(lower,upper,fract(slice),2.0);
            vec3 incoming=(lamp.rgb*255.0-128.0)/127.0;
            float facing=max(dot(worldNormal,incoming),0.0);
            float fill=0.16+0.24*lamp.a+facing*(0.58+1.15*lamp.a);
            // A soft pool beneath downlights with weaker spill to the sides.
            fill+=0.52*max(worldNormal.y,0.0)*pow(max(incoming.y,0.0),6.0);
            float glint=sheen(reflection,incoming,roughnessFactor);
            vec3 tint=vec3(1.0,0.76,0.51);
            outgoingLight+=tint*field.b*lightPower*contact*(diffuseColor.rgb*fill+glint*0.56);
          }
          for(int i=0;i<4;i++){
            if(dot(dynamicColor[i],vec3(1.0))<=0.0) continue;
            vec3 toLight=dynamicLight[i].xyz-vLightWorld;float lightDistance=length(toLight);
            float reach=max(0.0,1.0-lightDistance/dynamicLight[i].w);reach*=reach;
            float facing=max(dot(worldNormal,toLight/max(lightDistance,0.001)),0.0);
            outgoingLight+=diffuseColor.rgb*dynamicColor[i]*reach*(0.25+0.75*facing)*2.2;
          }
          if(lightVision>0.5&&lightVision<1.5){
            float amplified=dot(outgoingLight,vec3(.2126,.7152,.0722))*5.5+dot(diffuseColor.rgb,vec3(.333))*0.055;
            outgoingLight=vec3(.12,.95,.25)*amplified;
          }else if(lightVision>1.5){
            vec3 cold=vec3(.025,.04,.095)*(0.4+dot(diffuseColor.rgb,vec3(.333)));
            vec3 hot=mix(vec3(1.0,.17,.025),vec3(1.0,.96,.62),bodyHeat);
            outgoingLight=mix(cold,hot,smoothstep(.2,.95,bodyHeat));
          }
        }
        #include <opaque_fragment>`);
    };
    material.customProgramCacheKey=()=>`directional-room-light-${heat}${outdoor?'-outdoor':''}`;
    return material;
  }
  let lightKey = worker ? null : 'day:intact';
  const pendingData = new Uint8Array(data.length);
  let pending;      // the bake under way
  let published;    // what the picture shows now
  let sentPieces = null, kept = { state: null, fields: new Map() };
  function publish({ key, state, time, snapshot }, field) {
    data.set(field); texture.needsUpdate = true;
    lightKey = key; published = { state, time, snapshot }; pending = undefined;
    if (kept.state !== state) kept = { state, fields: new Map() };
    kept.fields.delete(key); kept.fields.set(key, field === pendingData ? field.slice() : field);
    if (kept.fields.size > keptFields) kept.fields.delete(kept.fields.keys().next().value);
  }
  if (worker) {
    worker.onmessage = ({ data: { id, field } }) => { if (pending?.id === id) publish(pending, field); };
    // If it cannot run, the page does the work from here on.
    worker.onerror = event => { event.preventDefault?.(); worker = null; pending = undefined; };
  }
  let bakes = 0;
  function startBake(key, state, time) {
    const snapshot = captureLightState(state);
    const columns = map.fixtures && published?.state === state && published.time === time
      ? affectedLightColumns(map, model.fixtures, state, published.snapshot, snapshot, { width, depth, cell }) : undefined;
    pending = { id: ++bakes, key, state, time, snapshot };
    if (!worker) {
      if (columns) pendingData.set(data);
      pending.bake = bakeLight(map, model, grid, pendingData, state, columns);
      return;
    }
    if (sentPieces !== state.wallPieces) {
      sentPieces = state.wallPieces;
      worker.postMessage({ pieces: (sentPieces ?? []).map(({ center, size, floor }) => ({ center, size, floor })) });
    }
    worker.postMessage({ bake: { id: pending.id, removed: Uint8Array.from(snapshot.pieces), doors: snapshot.doors, fixtures: snapshot.fixtures, timeOfDay: state.timeOfDay, field: columns && data.slice(), columns } });
  }
  function sampleField([worldX, worldY, worldZ]) {
    const clamp = THREE.MathUtils.clamp;
    const x = clamp((worldX-map.bounds.minX)/cell-.5, 0, width-1);
    const z = clamp((worldZ-map.bounds.minZ)/cell-.5, 0, depth-1);
    const level = clamp(Math.floor((worldY+.03)/3.2), 0, levels.length-1);
    const y = clamp(worldY-level*3.2-.2, 0, heights.length-1);
    const x0 = Math.floor(x), z0 = Math.floor(z), y0 = Math.floor(y);
    const x1 = Math.min(x0+1,width-1), z1 = Math.min(z0+1,depth-1), y1 = Math.min(y0+1,heights.length-1);
    const lerp = THREE.MathUtils.lerp;
    const read = (px,pz,py,channel) => data[(((level*heights.length+py)*depth+pz)*width+px)*4+channel];
    function channel(index) {
      const plane = slice => lerp(
        lerp(read(x0,z0,slice,index),read(x1,z0,slice,index),x-x0),
        lerp(read(x0,z1,slice,index),read(x1,z1,slice,index),x-x0), z-z0);
      return lerp(plane(y0),plane(y1),y-y0)/255;
    }
    return { daylight: channel(0), solar: channel(1), electric: channel(2), interior: channel(3) >= .5 };
  }
  function update(state,rules,mapOpen){
    // Rebake contact shading when pieces break, at most a few times a second.
    const damage = state.wallPieces ? damageCount(state) : 0, now = performance.now();
    if (damage !== contactKey && now - contactTime > 250) {
      bakeContactField(map, state.wallPieces, activeProps(state, map), contact, contactData);
      contactTexture.needsUpdate = true; contactKey = damage; contactTime = now;
    }
    if (map.fixtures) useBakedLightSamples(state, sampleField);
    const fixtures = state.destroyedLights?.some(Boolean) ? state.destroyedLights.map(Number).join('') : 'intact';
    const time = state.timeOfDay ?? rules.timeOfDay ?? 'day';
    const profile = lightingProfile(time);
    const nextKey = map.fixtures ? `${time}:${lightGeometryKey(state)}:${fixtures}` : `${time}:${fixtures}`;
    // The worker always finishes what it began, so doors that keep moving never leave the light
    // waiting; the page's own slower bake starts again instead.
    if (pending && (pending.state !== state || !worker && pending.key !== nextKey)) pending = undefined;
    if (nextKey !== lightKey && !pending) {
      const known = kept.state === state && kept.fields.get(nextKey);
      if (known) publish({ key: nextKey, state, time, snapshot: captureLightState(state) }, known);
      else startBake(nextKey, state, time);
    }
    if (pending?.bake) {
      const deadline = performance.now() + 3;
      do {
        if (!pending.bake.next().done) continue;
        publish(pending, pendingData);
        break;
      } while (performance.now() < deadline);
    }
    uniforms.lightDay.value=profile.daylight;
    uniforms.lightSolar.value=profile.solar;
    uniforms.lightWeather.value=rules.weather==='clear'?1:.6;
    uniforms.lightSunny.value=rules.weather==='clear'?1:0;
    uniforms.lightPower.value=state.powerOn===false?0:1;
    uniforms.lightTactical.value=mapOpen?1:0;
    uniforms.lightVision.value=mapOpen?0:state.inventory.vision==='nightvision'?1:state.inventory.vision==='thermal'?2:0;
  }
  return {
    decorate, update, fixtures: model.fixtures, sunDirection,
    capturing: () => Boolean(pending && (lightKey === null || map.fixtures && published?.state !== pending.state)),
    setContactStrength: strength => { uniforms.contactStrength.value = strength; },
    // Up to four lights: [{ position: [x, y, z], color: [r, g, b], strength, radius }]. Extra ones are dropped.
    setDynamicLights: lights => {
      for (let i = 0; i < 4; i++) {
        const light = lights[i];
        if (!light || !(light.strength > 0)) { uniforms.dynamicColor.value[i].set(0, 0, 0); continue; }
        uniforms.dynamicLight.value[i].set(light.position[0], light.position[1], light.position[2], light.radius ?? 4.5);
        uniforms.dynamicColor.value[i].set(light.color[0] * light.strength, light.color[1] * light.strength, light.color[2] * light.strength);
      }
    },
    dispose: () => { worker?.terminate(); texture.dispose(); contactTexture.dispose(); },
  };
}
