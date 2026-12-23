// The black suit every unarmored guard wears. The tools, face and hands are in guard-parts.js.
import { bodyTools } from './guard-parts.js';

export function buildSuit(look, context) {
  const { B, M } = context, { top, bottom, skin, boots, accent } = look, shirt = 0xe5e5e7;
  const { rigid, head, hips, torso, trim, loft, form, panel, face, scalp, glasses, hand, leg, arm } = bodyTools(look, context);

  form('torso', [
    [965,111,-93,149,0,0xb2b0b4], [997,122,-95,159], [1012,116,-96,154,0,0xc9c9cf,9],
    [1025,122,-96,159,0,shirt,6], [1080,113,-98,153], [1225,125,-100,171],
    [1330,120,-98,178], [1415,92,-79,128], [1485,74,-68,73],
  ], shirt, torso, 16, true);
  form('waist', [[765,76,-84,135],[822,106,-125,179],[920,112,-112,167],[966,109,-99,151]], bottom, hips, 12);
  form('belt', [[928,117,-114,166],[933,119,-116,167],[966,116,-108,161],[971,111,-104,158]], 0x171518, hips, 12, false, M.leather);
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
  loft('jacket', jacket, top, torso, { open: true });
  // Dark facing just behind each open edge.
  for (const s of [-1,1]) {
    for (let i = 1; i < coat.length; i++) {
      const strip = coat.slice(i-1,i+1);
      panel('lining',strip.map(([y,x,gap])=>[y,x-1,s*gap-4,s*gap+4]),accent,torso,66);
    }
  }
  form('neck',[[1400,59,-65,64],[1495,61,-67,60,0,0x925e4a],[1580,78,-68,63]],skin,head,12,true,M.skin);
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
    trim('belt loop',[105,949,sign*73],[12,54,14],bottom,hips,M.fabric);

    form(side+'Trouser', [
      [87,141,-21,71,150],[103,144,-22,73,150],[133,128,-17,65,150,0x19191e,12],
      [151,143,-29,70,150],[184,126,-25,64,150],[321,116,-45,75,147],
      [430,99,-43,70,142,0x202024,-13],[451,110,-49,75,141,0x303037,-9],
      [469,103,-45,71,140],[509,109,-53,76,136],[660,107,-74,86,117],
      [775,108,-98,94,99],[857,106,-103,96,93],[903,96,-91,82,86],
    ].map(([y,f,b,w,z,c,s])=>[y,f,b,w,Math.min(110,z)*sign,c,s]),bottom,leg(side),10,true);
    const foot = rigid(B[side+'Shin']);
    form('shoe',[[4,244,-33,62,110*sign],[23,244,-33,63,110*sign,0x0e0d10],
      [30,241,-31,61,110*sign],[56,231,-28,59,110*sign],[71,195,-25,56,110*sign],
      [116,114,-19,51,110*sign]],boots,foot,8,false,M.leather);

    form(side+'Sleeve',[
      [891,149,55,46,241],[939,122,6,50,246],[1007,93,-33,55,255],
      [1023,89,-39,59,256,0x222226,-7],[1045,86,-45,62,258,top,8],
      [1072,82,-45,58,254,0x212125,11],[1091,89,-50,62,252,top,8],
      [1120,84,-51,60,247],[1242,77,-62,65,231],[1344,74,-72,66,208],
      [1395,53,-53,55,201],[1407,33,-38,43,189],[1416,13,-22,22,166],
    ].map(([y,f,b,w,z,c,s])=>[y,f,b,w,z*sign,c,s]),top,arm(side),10,true);
    const wrist = rigid(B[side+'Forearm']);
    form('cuff',[[866,155,77,39,240*sign],[896,140,68,36,241*sign]],shirt,wrist,10);
    hand(sign, wrist);
  }

  face();
  scalp(0x454347, 0x63534c);
  glasses(accent);
}
