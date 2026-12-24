import { box, cyl, color as c } from './furniture.js';

// Draw in the same local frame as the kit (+z faces the room). Parts of one
// finish share an instanced batch, even across separate runs of cabinets.
function pull(out, x, y, z, length, vertical = false, tint = c.charcoal) {
  const w = vertical ? .015 : length, h = vertical ? length : .015;
  out.push(box(x, y-h/2, z+.032, w, h, .014, tint));
  for (const side of [-1, 1]) {
    const offset = side * length * .37;
    out.push(box(x+(vertical ? 0 : offset), y-.008+(vertical ? offset : 0), z+.014, .016, .016, .028, tint));
  }
}

// Raised rails and stiles around a recessed centre panel.
function panel(out, x, y, z, w, h, tint, side = 1) {
  const edge = Math.min(.058, w*.18, h*.22);
  const face = z + side*.017;
  const inset = tint === c.white ? 0xd9d7cd : tint === c.cream ? 0xcac1ac : tint;
  out.push(box(x,y,z+side*.005,w,h,.01,inset));
  for (const sign of [-1,1]) {
    out.push(box(x+sign*(w-edge)/2,y,face,edge,h,.014,tint));
    out.push(box(x,y+(sign>0 ? h-edge : 0),face,w-2*edge,edge,.014,tint));
  }
}

function doors(out, left, right, y, h, z, tint, upper = false) {
  const count = Math.max(1, Math.round((right-left)/.49)), step = (right-left)/count;
  for (let i=0; i<count; i++) {
    const x = left + (i+.5)*step;
    panel(out, x,y,z,step-.009,h,tint);
    const handle = x + (i%2 ? -1 : 1)*(step/2-.037);
    pull(out, handle, y+(upper ? .115 : h-.115), z+.024, .138, true);
  }
}

// Clip alternating half tiles at the ends. A continuous grout bed shows
// through the joints, so the pattern keeps its scale on shorter runs.
function backsplash(out, w, z, tint) {
  out.push(box(0,.92,z+.008,w,.53,.016,0x928e84));
  const step = .21, row = .53/6;
  for (let r=0; r<6; r++) {
    for (let start=-w/2-(r%2)*step/2; start<w/2; start+=step) {
      const a = Math.max(-w/2,start), b = Math.min(w/2,start+step);
      if (b-a > .012) out.push(box((a+b)/2,.922+r*row,z+.019,b-a-.004,row-.004,.006,tint,{ finish: 'ceramic' }));
    }
  }
}

function basin(out, x, d, porcelain) {
  const w = porcelain ? .42 : .58, depth = Math.min(.38,d-.18), finish = porcelain ? c.porcelain : c.steel;
  const z = .025, back = z-depth/2-.045;
  out.push(box(x,.92,z,w,.006,depth,porcelain ? c.lightGrey : c.charcoal),
    cyl(x,.926,z,.052,.003,c.steel), cyl(x,.929,z,.032,.002,c.charcoal));
  for (const sign of [-1,1]) {
    out.push(box(x+sign*(w-.025)/2,.92,z,.025,.032,depth,finish),
      box(x,.92,z+sign*(depth-.025)/2,w-.05,.032,.025,finish));
  }
  out.push(cyl(x,.92,back,.058,.022,c.steel), cyl(x,.94,back,.035,.24,c.steel),
    box(x,1.15,back+.075,.034,.032,.15,c.steel), cyl(x,1.121,back+.15,.034,.061,c.steel));
  for (const sign of [-1,1]) out.push(cyl(x+sign*.095,.92,back,.032,.05,c.steel));
}

function range(out, d) {
  const z = d/2;
  out.push(box(0,.07,0,.758,.85,d,c.steel),
    box(0,.92,0,.76,.02,d-.04,c.black),
    box(0,.23,z+.003,.69,.46,.012,c.black),
    box(0,.277,z+.01,.59,.36,.006,c.screen),
    box(0,.18,z+.003,.72,.011,.006,c.charcoal),
    box(0,.784,z+.005,.21,.079,.012,c.screen));
  pull(out,0,.73,z,.66,false,c.steel);
  for (const side of [-1,1]) {
    for (const offset of [.17,.294]) out.push(box(side*offset,.79,z+.021,.062,.062,.04,c.charcoal,{shape:'cylinder',axis:'z'}),
      box(side*offset,.823,z+.042,.006,.019,.003,c.white));
    for (const end of [-1,1]) {
      const x = side*.18, bz = end*.13;
      out.push(cyl(x,.94,bz,.193,.009,c.steel), cyl(x,.949,bz,.18,.004,c.charcoal),
        cyl(x,.953,bz,.084,.01,c.black));
    }
  }
  out.push(box(0,1.6,-d/2+.25,.8,.12,.5,c.steel),box(0,1.72,-d/2+.12,.3,.6,.24,c.steel),
    box(0,1.615,-d/2+.503,.77,.022,.007,c.charcoal));
}

function cabinets(w,d,v, vanitySinks = 0) {
  const body = v.body ?? c.white, front = d/2-.035;
  const out = [box(0,0,-.03,w,.1,d-.11,c.charcoal),
    box(0,.1,-.0175,w,.78,d-.035,body),
    box(0,.88,.01,w+.02,.04,d+.02,v.top ?? c.granite)];
  const runs = gap => gap ? [[-w/2,-gap],[gap,w/2]] : [[-w/2,w/2]];
  for (const [left,right] of runs(v.range ? .385 : 0)) {
    if (right-left < .14) continue;
    doors(out,left,right,.112,.554,front,body);
    const n = Math.max(1,Math.round((right-left)/.75)), width = (right-left)/n;
    for (let i=0; i<n; i++) {
      const x = left+(i+.5)*width;
      out.push(box(x,.676,front+.012,width-.01,.19,.024,body));
      pull(out,x,.771,front+.024,Math.min(.19,width*.55));
    }
  }
  if (v.uppers) {
    const z = -d/2+.35;
    for (const [a,b] of runs(v.range ? .45 : 0)) {
      if (b-a < .2) continue;
      const x = (a+b)/2;
      out.push(box(x,1.45,z-.175,b-a,.75,.35,body),
        box(x,2.2,z-.155,b-a,.048,.39,body),
        box(x,1.43,z-.016,b-a,.02,.036,body));
      doors(out,a,b,1.46,.73,z,body,true);
    }
    backsplash(out,w,-d/2,v.splash ?? 0xe3e6de);
  }
  if (v.range) {
    range(out,d);
    if (w>=1.6) {
      // A pair of chopping boards and a stoneware utensil crock, all
      // clear of the cooktop and below the upper cabinet doors.
      const x = -.31*w, z = -d/2+.055;
      out.push(box(x,.92,z,.28,.355,.035,c.walnut),
        box(x,.92,z+.034,.196,.245,.03,c.oak),
        box(x,1.165,z+.034,.052,.078,.03,c.oak),
        cyl(-x,.92,z+.083,.128,.174,c.porcelain));
      for (const side of [-1,1]) {
        out.push(cyl(-x+side*.023,1.08,z+.083,.014,.12+side*.018,c.oak),
          cyl(-x+side*.023,1.195+side*.018,z+.083,.034,.059,c.oak));
      }
    }
  }
  if (v.sink) basin(out,v.sinkAt ?? 0,d,false);
  if (vanitySinks || v.sink) {
    const x = w/2-.084, z = -d/2+.123;
    out.push(cyl(x,.92,z,.069,.12,c.porcelain),cyl(x,1.04,z,.024,.033,c.steel),
      box(x-.017,1.073,z,.056,.009,.016,c.steel));
  }
  for (let i=0; i<vanitySinks; i++) basin(out,vanitySinks===1 ? 0 : (i ? 1 : -1)*w/4,d,true);
  if (v.rod) out.push(box(0,1.85,-d/2+.25,w,.03,.03,c.steel));
  return out;
}

function island(w,d) {
  const depth = d-.32, z = -d/2+.03;
  const out = [box(0,0,-.16,w-.17,.095,depth-.16,c.espresso),
    box(0,.095,-.16,w-.06,.805,depth-.06,c.walnut),
    box(0,.9,0,w,.05,d,c.granite)];
  const n = Math.max(1,Math.round(w/.63)), width = (w-.08)/n;
  for (let i=0; i<n; i++) {
    const x = (i-(n-1)/2)*width;
    panel(out,x,.12,z,width-.012,.745,c.white,-1);
    panel(out,x,.12,-z-.32,width-.012,.745,c.walnut);
    out.push(box(x,.74,z-.04,.16,.018,.032,c.charcoal));
  }
  return out;
}

// The puffed face is local +z. Store the unrotated dimensions for the
// renderer because the usual box transform exchanges width and depth.
function pillow(x,y,z,w,h,depth,tint,lean,roll=0) {
  return box(x,y-h/2,z,w,h,depth,tint,{
    shape:'pillow', dimensions:[w,h,depth], lean, roll,
    finish: tint === c.leather ? 'leatherGrain' : 'wovenFabric',
  });
}

function seating(w,d,v,options) {
  const arms = options.arms ?? 'both', back = options.back !== false;
  const left = arms==='left' || arms==='both' ? .16 : 0;
  const right = arms==='right' || arms==='both' ? .16 : 0;
  const h = v.height, seat = h*.42, tint = v.cushion ?? v.color;
  const out = [box(0,.1,0,w,seat-.1,d,v.color)];
  for (const sign of [-1,1]) {
    for (const end of [-1,1]) out.push(box(sign*(w/2-.085),0,end*(d/2-.085),.07,.1,.07,c.espresso));
    const arm = sign<0 ? left : right;
    if (arm) out.push(box(sign*(w-arm)/2,seat,0,arm,h*.72-seat,d,v.color));
  }
  if (back) out.push(box(0,seat,-d/2+.066,w,h*.87-seat,.132,v.color));
  const span = w-left-right, count = Math.max(1,Math.round(span/.8)), width = span/count;
  for (let i=0; i<count; i++) {
    const x = -w/2+left+width*(i+.5), inset = back ? .14 : 0;
    out.push(box(x,seat,inset/2,width-.014,h*.135,d-inset-.008,tint));
    if (back) out.push(pillow(x,h*.765,-d/2+.193,width+.008,h*.5,.225,tint,-.17));
  }
  // Fill the inside corner of a long sectional, leaving the short
  // return free to meet it without two overlapping armrests.
  if (back && w>2.8 && (left || right) && !(left && right)) {
    const end = left ? 1 : -1;
    out.push(box(end*(w/2-.067),seat,.066,.134,h*.87-seat,d-.132,v.color));
    out.push({ ...pillow(end*(w/2-.18),h*.77,.11,d-.23,h*.49,.21,tint,-.17), turn:-end*Math.PI/2 });
  }
  if (back && span>.83 && (left || right) && !v.cushion) {
    const sign = left ? -1 : 1;
    out.push(pillow(sign*(w/2-.37),h*.73,-d/2+.39,.39,.4,.155,
      v.color===c.blue ? c.cream : c.navy,-.34,sign*.18));
  }
  return out;
}

function bedding(w,d,v,parts) {
  if (v.style==='bunk' || v.style==='daybed') return parts;
  const top = (v.style==='platform' ? .22 : .3)+.24;
  const out = parts.filter(part=>part.color!==c.porcelain);
  const count = w<1.25 ? 1 : 2;
  for (let i=0; i<count; i++) {
    const x = (i-(count-1)/2)*w*.45;
    out.push(pillow(x,top+.1,-d/2+.37,w*.84/count,.49,.215,c.linen,-1.33));
    if (v.headboard) out.push(pillow(x,top+.17,-d/2+.53,w*.68/count,.36,.165,c.duvet,-.54,i ? .05 : -.04));
  }
  if (v.headboardColor) {
    const panels = Math.round(w/.29);
    for (let i=0; i<panels; i++) out.push(box((i-(panels-1)/2)*w/panels,
      top,-d/2+.132,w/panels-.006,v.headboard-top-.03,.08,c.greige,{finish:'wovenFabric'}));
  }
  // Turned-down sheet and a folded throw at the foot.
  out.push(box(0,top+.049,-d*.135,w-.018,.045,.22,c.linen),
    box(0,top+.053,d*.308,w,.057,d*.203,c.navy));
  for (const sign of [-1,1]) out.push(box(0,top+.11,d*(.308+sign*.078),w-.012,.003,.018,c.duvet));
  return out;
}

function chair(w,d,parts) {
  const out = parts.slice(0,-1), z = -d/2+.04;
  for (const sign of [-1,1]) {
    out.push(box(sign*(w/2-.026),.45,z,.045,.5,.048,c.walnut),
      box(sign*(w/2-.05),.375,0,.034,.085,d-.09,c.walnut));
  }
  out.push(box(0,.86,z,w,.09,.05,c.walnut),box(0,.54,z,w-.075,.044,.04,c.walnut),
    box(0,.38,d/2-.055,w-.09,.08,.03,c.walnut));
  for (const i of [-1,0,1]) out.push(box(i*w*.19,.584,z,.031,.276,.026,c.walnut));
  return out;
}

function hearth(w,d,v,parts) {
  const face = d/2-(v.hearth ?? .35);
  const out = parts.filter(part=>part.color!==0xd07a35);
  // Stagger the stone facing over the chimney breast.
  const step = (v.height-1.4)/10;
  for (let row=0; row<10; row++) {
    for (let i=0; i<=5; i++) {
      const a = Math.max(0,i-(row%2)*.5), b = Math.min(5,i+1-(row%2)*.5);
      if (b<=a) continue;
      const finish = [0xbcb4a7,0xc8c1b6,0xd5cdbf][(i+row*2+Math.floor(row/2))%3];
      out.push(box(((a+b)/10-.5)*w,1.4+step*row,face+.009,
        (b-a)*w/5-.005,step-.005,.019+((i+row)%3)*.006,finish,{finish:'counterStone'}));
    }
  }
  for (let i=0; i<4; i++) out.push(box(0,1.132+i*.023,face+.027,w*.69,.009,.016,c.charcoal));
  for (const sign of [-1,1]) out.push(box(sign*w*.32,.46,face+.032,.025,.64,.032,c.charcoal));
  out.push(box(0,.62,face+.076,w*.38,.082,.082,c.espresso,{shape:'cylinder',axis:'x'}));
  return out;
}

function soakingTub(w,d) {
  const out = [box(0,0,0,w,.24,d,c.tile),box(0,.24,0,w-.34,.025,d-.34,c.porcelain),
    cyl(w*.29,.265,0,.062,.004,c.steel)];
  for (const side of [-1,1]) {
    out.push(box(side*(w/2-.075),.24,0,.15,.31,d,c.tile),
      box(0,.24,side*(d/2-.075),w-.3,.31,.15,c.tile),
      box(side*(w/2-.166),.24,0,.054,.32,d-.28,c.porcelain),
      box(0,.24,side*(d/2-.166),w-.386,.32,.054,c.porcelain),
      cyl(side*.11,.55,-d/2+.08,.04,.065,c.brass));
  }
  out.push(cyl(0,.55,-d/2+.08,.04,.22,c.brass),
    box(0,.74,-d/2+.18,.036,.033,.2,c.brass),cyl(0,.705,-d/2+.28,.036,.068,c.brass));
  return out;
}

// These arrangements sit on their owner's surface. Only the renderer requests
// them, so they travel with the furniture without creating another obstacle.
function tabletop(item,x,y,z,w,h,d,turn=0) {
  const size = Math.abs(Math.sin(turn)) > .5 ? [d,w] : [w,d];
  return box(x,y,z,size[0],h,size[1],0xffffff,{ shape:'tabletop', item, turn, finish:'ceramic' });
}

function dining(w,d,parts,upstairs) {
  // Leave the small downstairs table clear and give the breakfast nook
  // a serving tray. Only the full-size dining table is set for dinner.
  if (w < 1.78 || d < .95) {
    if (upstairs && w>=.6 && d>=.45) parts.push(tabletop('tray',0,.75,0,.41,.25,.25));
    return;
  }
  const offset = w/2-.605;
  parts.push(box(0,.75,0,w-.08,.004,.245,c.rugB),
    tabletop('vase',0,.754,0,.35,.47,.35));
  for (const side of [-1,1]) {
    for (const x of [-offset,offset]) {
      parts.push(tabletop('setting',x,.75,side*(d/2-.19),.425,.04,.32,side>0 ? 0 : Math.PI));
    }
    parts.push(tabletop('setting',side*(w/2-.195),.754,0,.425,.04,.32,side*Math.PI/2));
  }
}

export function furnitureDetail(prop,w,d,v,parts,name) {
  switch (prop.kind) {
    case 'cabinets': return cabinets(w,d,v);
    case 'island': {
      const out = island(w,d);
      out.push(tabletop('fruit',-.18*w,.95,-.08,.36,.18,.36),
        tabletop('tray',.31*w,.95,-.14,.41,.25,.25));
      return out;
    }
    case 'nightstand': {
      const [x,z] = prop.position;
      if (w>=.49 && Math.sin(3*x+z)<0) parts.push(tabletop('books',w*.27,v.height,.035,.188,.064,.235,-.08));
      break;
    }
    case 'coffeeTable':
      if (!v.wicker) parts.push(tabletop('books',-.21,v.height,.035,.188,.064,.235,.18),
        tabletop('vase',.23,v.height,0,.35,.47,.35));
      break;
    case 'vanity': {
      const sinks = prop.options?.sinks ?? (v.double && w>=1.5 ? 2 : 1);
      // Retain the mirror and any authored light in its exact position.
      return [...cabinets(w,d,{...v,top:c.cream},sinks), ...parts.filter(part=>part.center[1]>1.15)];
    }
    case 'linenCabinet': {
      const out = [parts[0]], count = w>.7 ? 2 : 1;
      for (let i=0; i<count; i++) {
        const x = (i-(count-1)/2)*w/count;
        panel(out,x,.06,d/2,w/count-.014,v.height-.12,c.white);
        pull(out,x+(i ? -1 : 1)*(w/count/2-.042),v.height*.48,d/2+.024,.18,true);
      }
      return out;
    }
    case 'soakingTub': return soakingTub(w,d);
    case 'rug':
      if (name!=='entry') parts[2].finish = 'patternedRug';
      break;
    case 'barStool':
      parts.push(cyl(0,.27,0,w*.66,.019,c.steel),cyl(0,.289,0,w*.59,.004,c.black),
        cyl(0,v.seat-.065,0,w*.36,.065,c.black));
      break;
    case 'fridge':
      if (name==='full') {
        parts.push(box(-w*.235,1.02,d/2+.012,w*.255,.405,.025,c.charcoal),
          box(-w*.235,1.07,d/2+.026,w*.21,.254,.006,c.screen),
          box(-w*.235,1.04,d/2+.041,w*.23,.018,.065,c.steel));
        for (let i=0; i<4; i++) parts.push(box(0,.026+i*.019,d/2+.004,w*.93,.01,.008,c.black));
      }
      break;
    case 'armchair':
    case 'sofa': return seating(w,d,v,prop.options ?? {});
    case 'bed': return bedding(w,d,v,parts);
    case 'chair': if (name==='dining') return chair(w,d,parts); break;
    case 'fireplace': return hearth(w,d,v,parts);
    case 'diningTable':
      dining(w,d,parts,prop.elevation>0);
      for (const side of [-1,1]) parts.push(box(0,.617,side*(d/2-.12),w-.24,.093,.04,c.walnut),
        box(side*(w/2-.12),.617,0,.04,.093,d-.24,c.walnut));
      break;
  }
  return parts;
}
