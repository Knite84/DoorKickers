// Millimetres in the standing pose. Each horizontal section runs from the
// front towards the guard's right. Adjacent sections share smooth normals.
export function buildSuit(look, { B, vertex, begin, end, indices, blob, box, between, M }) {
  const { top, bottom, skin, boots, accent } = look;
  const shirt = 0xe5e5e7, hair = look.hair ?? 0x252425;
  const rigid = bone => () => [[bone, 1]];
  const head = rigid(B.head), hips = rigid(B.pelvis);
  const torso = between(B.pelvis, B.chest, 1050, 1250);
  const mm = p => p.map(v => v / 1000);
  const oval = (name, center, size, color, weight) =>
    blob(name, false, mm(center), mm(size), color, weight(center[1]), 3, 6, M.skin);
  const trim = (name, center, size, color, weight) =>
    box(name, mm(center), mm(size), color, weight(center[1]), name === 'belt loop' ? M.fabric : M.metal);

  function loft(name, rows, color, weight, solid = false, open = false) {
    const mat = ['neck','head','nose','upper lip','lip line','lower lip'].includes(name) ? M.skin
      : ['shoe','belt'].includes(name) ? M.leather
      : ['sunglasses','hair'].includes(name) ? M.gear : M.fabric;
    const part = begin(name, solid, mat), n = rows[0].length;
    const ids = rows.map(row => row.map(([x,y,z,c]) => vertex(mm([x,y,z]), c ?? color, weight(y))));
    for (let i = 1; i < ids.length; i++) {
      const a = ids[i-1], b = ids[i];
      for (let j = 0; j < n - Number(open); j++) {
        const k = (j+1) % n;
        indices.push(a[j], b[j], a[k], a[k], b[j], b[k]);
      }
    }
    if (open) { end(part); return; }
    const first = ids[0], last = ids.at(-1);
    for (let j = 2; j < n; j++) {
      indices.push(first[0], first[j-1], first[j], last[0], last[j], last[j-1]);
    }
    end(part);
  }

  // [height, front, back, half width, lateral offset, tint, fold slope]
  function form(name, profile, color, weight, sides = 10, solid = false) {
    loft(name, profile.map(([y,f,b,w,z=0,c,slope=0]) =>
      Array.from({length:sides}, (_,i) => {
        const a = i * 2 * Math.PI / sides;
        return [(f+b + (f-b)*Math.cos(a))/2, y + slope*Math.sin(a), z + w*Math.sin(a), c];
      })), color, weight, solid);
  }

  // A ribbon with a thin return along the back. [height, depth, left, right, tint]
  function panel(name, rows, color, weight, thickness = 3) {
    loft(name, rows.map(([y,x,l,r,c]) => [
      [x,y,l,c], [x,y,r,c], [x-thickness,y,r,c], [x-thickness,y,l,c],
    ]), color, weight);
  }

  form('torso', [
    [965,111,-93,149,0,0xb2b0b4], [997,122,-95,159], [1012,116,-96,154,0,0xc9c9cf,9],
    [1025,122,-96,159,0,shirt,6], [1080,113,-98,153], [1225,125,-100,171],
    [1330,120,-98,178], [1415,92,-79,128], [1485,74,-68,73],
  ], shirt, torso, 16, true);
  form('waist', [[765,76,-84,135],[822,106,-125,179],[920,112,-112,167],[966,109,-99,151]], bottom, hips, 12);
  form('belt', [[928,117,-114,166],[933,119,-116,167],[966,116,-108,161],[971,111,-104,158]], 0x171518, hips, 12);
  trim('buckle',[120,949,0],[6,34,59],0x878585,hips);
  trim('buckle inset',[124,949,0],[5,25,48],accent,hips);
  trim('prong',[127,949,13],[4,4,26],0xaaa8a5,hips);

  // Open front, pinched at the waist and flared over the trouser seat.
  const coat = [
    [770,119,145,197,-136],[786,133,131,196,-137],[895,145,102,187,-136],
    [1040,146,79,183,-117],[1210,143,80,182,-124],[1330,132,82,197,-119],
    [1404,108,69,205,-101],[1441,89,57,169,-87],[1492,68,57,88,-81],
  ];
  const jacket = coat.map(([y,x,gap,w,back]) => {
    const half = [[x,y,gap],[x+2,y,gap+9],[x-21,y,(w+gap)/2],
      [x*.53,y,w*.94],[4,y,w],[back*.67,y,w*.88],[back*.94,y,w*.52]];
    return [...half,[back,y,0],...half.slice().reverse().map(([x,y,z,c])=>[x,y,-z,c])];
  });
  loft('jacket', jacket, top, torso, false, true);
  // Dark facing just behind each open edge.
  for (const s of [-1,1]) {
    for (let i = 1; i < coat.length; i++) {
      const strip = coat.slice(i-1,i+1);
      panel('lining',strip.map(([y,x,gap])=>[y,x-1,s*gap-4,s*gap+4]),accent,torso,66);
    }
  }
  form('neck',[[1400,59,-65,64],[1495,61,-67,60,0,0x925e4a],[1580,78,-68,63]],skin,head,12,true);
  form('collar band',[[1415,88,-89,91],[1503,72,-76,76]],shirt,torso,10);
  panel('tie',[[978,134,-2,2],[1005,134,-25,25],[1210,133,-18,18],[1330,128,-15,15]],accent,torso,14);
  panel('tie neck',[[1330,128,-15,15],[1450,110,-13,13]],accent,torso,16);
  panel('knot',[[1430,117,-13,13],[1453,108,-24,24],[1466,99,-18,18]],0x28262b,torso,16);

  for (const sign of [-1,1]) {
    const side = sign < 0 ? 'left' : 'right';
    const mirror = rows => rows.map(([y,x,l,r,c]) => sign > 0 ? [y,x,l,r,c] : [y,x,-r,-l,c]);
    panel('collar',mirror([[1398,120,52,55],[1425,111,11,80],[1499,79,34,76]]),0xf9f8f7,torso,12);
    panel('lapel',mirror([[1050,150,78,81],[1210,150,77,112],[1336,138,77,153],[1372,126,72,112]]),0x404046,torso,32);
    panel('notch',mirror([[1353,132,78,94],[1386,118,64,143],[1494,80,52,88]]),0x39393e,torso,14);
    // Follow the curve around the hip so the flap lies flush against the coat.
    loft('pocket flap',[972,997].map(y => {
      const edge = [[149,106],[131,135],[101,158],[87,158],[131,106]];
      if (sign < 0) edge.reverse();
      return edge.map(([x,z]) => [x,y,sign*z]);
    }),0x414145,torso);
    trim('belt loop',[105,949,sign*73],[12,54,14],bottom,hips);

    const thigh = B[side+'Thigh'], shin = B[side+'Shin'];
    const leg = y => y > 750 ? between(thigh,B.pelvis,750,914)(y) : between(shin,thigh,415,551)(y);
    form(side+'Trouser', [
      [87,141,-21,71,150],[103,144,-22,73,150],[133,128,-17,65,150,0x19191e,12],
      [151,143,-29,70,150],[184,126,-25,64,150],[321,116,-45,75,147],
      [430,99,-43,70,142,0x202024,-13],[451,110,-49,75,141,0x303037,-9],
      [469,103,-45,71,140],[509,109,-53,76,136],[660,107,-74,86,117],
      [775,108,-98,94,99],[857,106,-103,96,93],[903,96,-91,82,86],
    ].map(([y,f,b,w,z,c,s])=>[y,f,b,w,Math.min(110,z)*sign,c,s]),bottom,leg,10,true);
    const foot = rigid(shin);
    form('shoe',[[4,244,-33,62,110*sign],[23,244,-33,63,110*sign,0x0e0d10],
      [30,241,-31,61,110*sign],[56,231,-28,59,110*sign],[71,195,-25,56,110*sign],
      [116,114,-19,51,110*sign]],boots,foot,8);

    const upper = B[side+'UpperArm'], fore = B[side+'Forearm'];
    const arm = y => y > 1300 ? between(upper,B.chest,1300,1430)(y) : between(fore,upper,998,1100)(y);
    form(side+'Sleeve',[
      [891,149,55,46,241],[939,122,6,50,246],[1007,93,-33,55,255],
      [1023,89,-39,59,256,0x222226,-7],[1045,86,-45,62,258,top,8],
      [1072,82,-45,58,254,0x212125,11],[1091,89,-50,62,252,top,8],
      [1120,84,-51,60,247],[1242,77,-62,65,231],[1344,74,-72,66,208],
      [1395,53,-53,55,201],[1407,33,-38,43,189],[1416,13,-22,22,166],
    ].map(([y,f,b,w,z,c,s])=>[y,f,b,w,z*sign,c,s]),top,arm,10,true);
    const hand = rigid(fore);
    form('cuff',[[866,155,77,39,240*sign],[896,140,68,36,241*sign]],shirt,hand,10);
    oval('palm',[145,849,240*sign],[53,52,35],skin,hand);
    for (let i=0;i<4;i++) oval('finger',[184-i*16,825-i*9,235*sign],[13,26,25],skin,hand);
    oval('thumb',[169,850,214*sign],[32,16,17],skin,hand);
  }

  form('head',[
    [1523,85,35,29,0,0x835843],[1534,100,-14,49,0,0x896452],[1556,102,-56,68,0,0x9e7361],
    [1579,103,-76,74,0,0xae7863],[1612,105,-92,81],[1640,104,-102,85],
    [1663,98,-106,84,0,0xab6e58],[1682,103,-106,84],[1714,94,-96,80],
    [1744,68,-73,63],[1760,35,-46,40],
  ],skin,head,16,true);
  form('nose',[[1596,117,91,14,0,0x945541],[1606,132,90,18],[1616,130,92,14],[1665,105,88,9]],skin,head,8);
  panel('upper lip',[[1570,105,-30,30],[1576,105,-13,13],[1579,104,-8,8]],0x794939,head,16);
  panel('lip line',[[1567,106,-25,25],[1570,106,-29,29]],0x4a2b25,head,16);
  panel('lower lip',[[1560,105,-15,15],[1567,106,-24,24]],0xad7564,head,16);

  // A receding hairline over the temples, tapering into the nape.
  const scalp = [
    [1590,100,103,81],[1621,105,111,87],[1665,107,111,89],
    [1719,105,103,86],[1747,86,86,75],[1765,57,60,54],[1772,18,24,21],
  ];
  loft('hair',scalp.map(([y,f,b,w],r)=>Array.from({length:24},(_,i)=>{
    const a = i*Math.PI/12, u = Math.cos(a), v = Math.sin(a);
    const wave = Math.sin(13*a+r*.7)*2+Math.cos(7*a+r)*2;
    const rise = [1,.81,.42,0,0,0,0][r]*(59+55*u-5*Math.cos(6*a)*Math.max(0,u));
    return [(u>0?f:b)*u+wave,y+rise+wave,w*v+wave*.65,
      r===0 ? 0x63534c : i%3 ? hair : 0x454347];
  })),hair,head);
  trim('bridge',[113,1650,0],[8,7,31],accent,head);
  for (const s of [-1,1]) {
    oval('nostril',[115,1602,13*s],[9,4,7],0x633c32,head);
    oval('ear',[0,1623,s*84],[18,34,14],skin,head);
    oval('ear fold',[6,1627,s*95],[9,19,4],0x995840,head);
    trim('temple',[43,1650,s*85],[109,9,6],accent,head);
    const lens = [[1618,28,57],[1624,17,72],[1646,9,82],[1657,11,80],[1660,34,63]];
    loft('sunglasses',lens.map(([y,l,r])=>{
      const a = s>0 ? l : -r, b = s>0 ? r : -l;
      const x = z => 120 - Math.abs(z)*.32;
      const c = y===1657 ? 0x555a63 : 0x101116;
      return [[x(a),y,a,c],[x(b),y,b,c],[x(b)-8,y,b],[x(a)-8,y,a]];
    }),accent,head);
  }
}
