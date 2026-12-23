// Everyone who isn't in the black suit: guards in rifle plates, guards in a handgun vest, your
// teammate and the captive. Built on the same person as the suit (guard-parts.js).
// Gear is laid on the surface of the clothes, so it follows the body instead of floating.
import { bodyTools, headProfile, mix, tint } from './guard-parts.js';

export function buildGear(look, context) {
  const { B, M, between } = context, { top, bottom, skin, boots, accent, helmet = accent } = look;
  const { rigid, head, hips, chest, torso, hair, tone, oval, trim, form, loft, surface, pad, sweep, face, scalp, glasses, hand, leg, arm } = bodyTools(look, context);
  const build = look.girth ?? 1, wide = rows => rows.map(([y,f,b,w,...rest]) => [y,f*build,b*build,w*build,...rest]);
  const plate = look.vest === 'plate', soft = look.vest === 'soft', short = look.shortSleeves;
  const black = 0x17181a, dark = tint(accent, 0.72), pale = mix(accent, 0xd8d2c0, 0.22);

  // ---- Shirt ----
  const body = wide([
    [940,106,-100,148],[970,112,-100,154,0,tint(top,0.7)],[982,121,-107,163,0,top,3],[1000,121,-104,160,0,tint(top,1.05),5],[1022,113,-99,151,0,tint(top,0.8),-6],
    [1044,118,-101,155,0,tint(top,1.04),6],[1060,116,-99,152],[1140,118,-100,157],[1240,123,-101,167],[1330,117,-98,179],[1385,103,-88,177],[1412,93,-80,160],[1434,86,-76,130],[1455,80,-72,102],[1478,74,-68,74],
  ]), onBody = surface(body);
  form('torso', body, top, torso, 18, true);
  form('neck',[[1400,59,-65,60],[1495,60,-67,57,0,tone(0x925e4a)],[1580,78,-68,61]],skin,head,14,true,M.skin);
  if (plate) {
    // A combat shirt with a short zipped collar.
    form('collar',[[1440,80,-73,112,0,tint(top,0.7)],[1468,84,-79,91,0,tint(top,0.9)],[1500,77,-77,75],[1506,73,-74,71,0,tint(top,0.6)]],top,torso,18);
    trim('collar zip',[80,1481,0],[7,41,4],tint(top,0.5),torso);
  } else {
    // A turned-down collar: open at the throat, with a point each side.
    const turn = [30,-22,-10,0,0,0,0,0,0,0,0,0,0,0,0,0,-10,-22];
    loft('collar',[[1449,98,-88,117,1],[1482,86,-83,88,.5],[1500,79,-80,79,.25],[1497,59,-62,55,.25]].map(([y,f,b,w,open],r) => turn.map((dip,i) => {
      const a = i*2*Math.PI/18; return [(f+b+(f-b)*Math.cos(a))/2, y + dip*open, w*Math.sin(a), r === 0 ? tint(top,0.8) : r === 3 ? tint(top,0.6) : undefined];
    })),tint(top,1.05),torso,{ ends: false });
    for (const y of [1395,1355]) if (!soft) trim('button',[(y>1380?99:112)*build,y,0],[4,9,9],pale,torso);
    if (!soft) sweep('placket',[[1330,121],[1400,99],[1440,88]].map(([y,x])=>[x*build,y,0]),30,5,tint(top,0.93),torso);
  }

  // ---- Trousers and belt ----
  const waist = wide([[782,16,-36,40],[806,46,-72,104],[838,74,-98,156],[885,98,-112,168],[920,111,-114,166],[966,109,-103,156]]);
  form('waist', waist, bottom, hips, 14);
  const onHips = surface(wide([[740,104,-92,190],[822,110,-125,192],[880,113,-120,178],[925,116,-114,168],[985,114,-104,158]]));
  form('belt', wide([[926,118,-116,168],[931,122,-120,172],[968,121,-114,168],[973,116,-108,162]]), plate ? dark : 0x1b1917, hips, 18, false, plate ? M.gear : M.leather);
  pad('buckle',onHips,[[934,-26,26],[964,-26,26]],plate ? 0x26282b : 0x8d8b88,hips,{ lift: 13, bevel: 3, mat: M.metal });
  if (!plate) pad('buckle inset',onHips,[[941,-16,16],[957,-16,16]],black,hips,{ lift: 15, bevel: 2 });

  for (const sign of [-1,1]) {
    const side = sign < 0 ? 'left' : 'right', on = leg(side), out = sign * 0.5;
    const shape = (plate
      ? [[204,112,-44,59,141,tint(bottom,0.6)],[214,122,-58,74,142],[248,126,-60,80,143],[290,121,-56,77,145,tint(bottom,0.86)],[340,118,-52,77,146]]
      : [[87,136,-21,68,150],[100,139,-22,70,150],[133,125,-17,64,150,tint(bottom,0.78),12],[151,138,-28,69,150],[190,124,-26,64,150],[321,116,-45,74,147]]
    ).concat([
      [430,102,-46,72,142,tint(bottom,0.85),-13],[452,112,-51,76,141,tint(bottom,1.12),-9],
      [470,105,-47,72,140],[509,110,-54,77,136],[660,109,-76,88,117],
      [775,110,-100,96,98],[857,113,-112,97,92,undefined,-4],[912,114,-113,86,84,tint(bottom,0.92)],[936,110,-106,78,78],
    ]).map(([y,f,b,w,z,...rest])=>[y,f*build,b*build,w*build,Math.min(110,z)*sign,...rest]);
    form(side+'Trouser', shape, bottom, on, 14, true);
    const onLeg = surface(shape), foot = between(B[side+'Ankle'], B[side+'Shin'], 122, 222), z = 110*sign;

    if (plate) {
      // Cargo pocket, set a little behind the seam, with a buttoned flap.
      pad('cargo pocket',onLeg,[[610,-58,58],[735,-60,60]],tint(bottom,0.96),on,{ from: out, lift: 13, bevel: 6, mat: M.fabric });
      pad('cargo flap',onLeg,[[712,-64,64],[722,-64,64],[757,-62,62]],tint(bottom,1.07),on,{ from: out, lift: 18, bevel: 4, mat: M.fabric });
      if (look.kneePads) {
        pad('knee pad',onLeg,[[405,-44,44],[425,-58,58],[505,-62,62],[545,-50,50]],dark,on,{ lift: 15, bevel: 7 });
        pad('knee cap',onLeg,[[424,-30,30],[446,-42,42],[494,-44,44],[522,-30,30]],mix(dark,black,0.5),on,{ lift: 25, bevel: 7 });
        for (const y of [428,522]) form('knee strap',[y-9,y+9].map(h => { const [f] = onLeg(h,0), [b] = onLeg(h,0,0,1), [,,e] = onLeg(h,0,0,.5), [,,i] = onLeg(h,0,0,-.5); return [h,f+4,b-4,Math.abs(e-i)/2+4,(e+i)/2]; }),dark,on,14,false,M.gear);
      }
    }
    // Lace-up boots: a heeled rubber sole, a padded shaft and a tongue under the laces.
    const rubber = tint(boots,0.42), upper = [
      [22,242,-36,56,z],[44,238,-37,58,z],[62,226,-35,57,z],[82,196,-32,54,z],[108,150,plate?-30:-18,50,z],[140,118,plate?-31:-14,47,z],
      ...(plate ? [[188,108,-36,51,z*.99],[226,107,-40,57,z*.98],[238,104,-37,54,z*.98,tint(boots,0.7)]] : [[178,106,-12,49,z]]),
    ];
    form('sole',[[3,240,38,58,z],[25,250,30,61,z],[33,247,30,59,z]],rubber,foot,12,false,M.leather);
    form('heel',[[1,52,-38,49,z],[33,56,-42,53,z]],rubber,foot,10,false,M.leather);
    form('boot',upper,boots,foot,14,false,M.leather);
    const onBoot = surface(upper);
    pad('toe cap',onBoot,[[30,-88,88],[52,-78,78]],tint(boots,0.8),foot,{ lift: 4, bevel: 3, mat: M.leather });
    if (plate) for (let i = 0; i < 6; i++) {
      const y = 92 + i*22; pad('lace',onBoot,[[y,-20,20],[y+6,-20,20]],mix(boots,0xb9ab8c,0.35),foot,{ lift: 5, bevel: 1.5, mat: M.fabric });
    }
  }

  // ---- Sleeves, gloves and hands ----
  for (const sign of [-1,1]) {
    const side = sign < 0 ? 'left' : 'right', on = arm(side), wrist = rigid(B[side+'Forearm']);
    const slim = 0.92, place = ([y,f,b,w,z,c,s]) => { const m = (f+b)/2; return [y,m+(f-m)*slim,m+(b-m)*slim,w*slim,z*sign,c,s]; };
    const shoulder = [[1242,78,-63,66,231],[1310,80,-74,70,214],[1360,72,-70,68,200],[1392,56,-56,56,186],[1409,36,-40,42,172],[1417,16,-24,22,158]];
    const shape = (short
      ? [[1120,76,-44,60,248,tint(top,0.7)],[1124,81,-49,64,248,tint(top,0.86)],[1140,81,-51,64,247,tint(top,0.86)],[1146,79,-53,62,246],...shoulder]
      : [[884,150,62,42,241,tint(top,0.8)],[902,146,48,45,243],[939,122,6,49,246],[1007,93,-33,55,255],
        [1023,88,-38,58,256,tint(top,0.82),-7],[1045,85,-44,61,258,top,8],[1072,81,-44,57,254,tint(top,0.82),11],[1091,88,-49,61,252,top,8],[1120,83,-50,60,247],...shoulder]).map(place);
    if (short) form('bare arm',[[878,142,78,29,240],[905,134,50,33,243],[950,114,14,39,247],[1010,86,-17,43,254],[1050,69,-32,44,256],[1090,65,-39,45,252],[1150,66,-46,49,245]].map(place),skin,on,12,true,M.skin);
    form(side+'Sleeve',shape,top,on,12,true);
    const onArm = surface(shape), out = sign * 0.5;
    if (plate) {
      // Upper-arm pocket with a plain patch, and a panel over the elbow.
      pad('arm pocket',onArm,[[1215,-34,34],[1330,-38,38]],tint(top,0.95),on,{ from: out, lift: 7, bevel: 4, mat: M.fabric });
      pad('arm patch',onArm,[[1258,-24,24],[1300,-25,25]],sign < 0 ? pale : dark,on,{ from: out, lift: 10, bevel: 2, mat: M.fabric });
      pad('elbow',onArm,[[1010,-26,26],[1040,-34,34],[1085,-30,30]],tint(top,0.78),on,{ from: sign * 0.88, lift: 7, bevel: 5 });
    } else if (short) form('sleeve rib',[[1116,81,-49,63,248],[1130,83,-51,65,247]].map(place),tint(top,0.72),on,12);
    if (look.gloves) {
      const glove = look.glove ?? 0x26282a;
      form('glove cuff',[[862,160,78,37,240],[898,150,52,46,243],[906,145,49,43,243]].map(place),glove,wrist,12,false,M.gear);
      hand(sign, wrist, { color: glove, mat: M.gear, round: true });
      oval('knuckles',[150,858,252*sign],[34,17,25],tint(glove,0.62),wrist,M.leather,4,8);
    } else {
      hand(sign, wrist, { round: true });
      if (sign < 0) form('watch',[[882,146,68,35,241],[897,141,58,37,242]].map(place),black,wrist,10,false,M.leather);
    }
  }

  // ---- The person's head ----
  const onHead = surface(headProfile.map(([y,f,b,w]) => [y,f,b,w])), masked = !!look.balaclava;
  const cups = plate && look.headset !== false, bare = !look.goggles && !look.glasses;
  face({ eyes: bare, ears: !cups && !masked, mouth: !masked });
  if (masked) {
    // A thin mask up over the nose. The front bulges for the nose and mouth.
    const cloth = tint(accent, 0.8), nose = [0,0,0,0,4,14,33,35,22,0], sides = 28;
    const rows = [[1462,66,-70,69],[1498,70,-72,66],[1522,103,-75,62],[1552,108,-77,73],[1580,108,-84,79],[1596,109,-90,83],[1610,109,-97,87],[1624,109,-103,89],[1645,108,-108,90],[1652,103,-104,86]];
    loft('mask',rows.map(([y,f,b,w],r) => Array.from({ length: sides }, (_,i) => {
      const a = i*2*Math.PI/sides, z = w*Math.sin(a), front = Math.cos(a) > 0 ? 1 : 0;
      return [(f+b+(f-b)*Math.cos(a))/2 + front*nose[r]*Math.exp(-((z/21)**2)), y + (r > 7 ? -9*front*Math.exp(-((z/60)**2)) + 9 : 0), z, r === 9 ? tint(cloth,0.7) : r === 2 ? tint(cloth,0.8) : undefined];
    })),cloth,y => y < 1480 ? torso(y) : head(y));
    form('hood',[[1672,103,-109,87,0,tint(cloth,0.7)],[1678,107,-110,88],[1706,104,-106,86]],cloth,head,18);
  }
  if (look.goggles) {
    pad('goggle frame',onHead,[[1622,-60,-22],[1634,-84,84],[1674,-86,86],[1686,-66,66]].map((r,i)=>i ? r : [1624,-70,70]),0x1b1d1f,head,{ lift: 25, bevel: 6 });
    pad('goggle lens',onHead,[[1634,-60,60],[1646,-72,72],[1668,-73,73],[1677,-60,60]],0x0d141b,head,{ lift: 30, bevel: 4, mat: M.metal });
    for (const s of [-1,1]) pad('goggle strap',onHead,[[1650,-62,62],[1674,-62,62]],0x222426,head,{ from: s*0.5, lift: 9, bevel: 2 });
  } else if (look.glasses) glasses(black);

  if (look.headwear === 'helmet') highCut(); else if (look.headwear === 'cap') cap();
  else scalp(mix(hair,0xffffff,0.14), mix(hair,skin,0.5));

  if (plate) carrier(); else if (soft) vest();

  // ---- A high-cut helmet, with ear protection ----
  function highCut() {
    const across = y => Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, y-1662)/140, 2.35)), 1/2.35);
    const sides = 32, smooth = t => { t = Math.max(0, Math.min(1, t)); return t*t*(3-2*t); };
    const rim = a => { const back = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) / Math.PI; return 1688 + 17*smooth((back-.16)/.2) - 62*smooth((back-.6)/.2); };
    const ring = (t, grow, c, dy = 0) => Array.from({ length: sides }, (_,i) => {
      const a = i*2*Math.PI/sides, y = rim(a) + (1801-rim(a))*Math.sin(t*Math.PI/2), k = Math.max(0.02, across(y));
      return [-5 + Math.cos(a)*(130*k+grow), y+dy, Math.sin(a)*(112*k+grow), c];
    });
    loft('helmet',[ring(0,-16,black,6),ring(0,-3,black,-1),ring(0,2,tint(helmet,0.55),0),ring(.05,2,tint(helmet,0.55)),ring(.055,0),ring(.2,0),ring(.36,0),ring(.52,0),ring(.68,0),ring(.84,0),ring(.96,0)],helmet,head,{ mat: M.gear });
    const onShell = surface([1640,1662,1690,1710,1730,1750,1770,1785].map(y => [y,-5+130*across(y),-5-130*across(y),112*across(y)]));
    pad('mount',onShell,[[1716,-19,19],[1722,-23,23],[1752,-20,20],[1764,-13,13]],0x202224,head,{ lift: 9, bevel: 3 });
    pad('mount shoe',onShell,[[1726,-9,9],[1750,-9,9]],0x3b3e41,head,{ lift: 14, bevel: 2, mat: M.metal });
    for (const s of [-1,1]) {
      pad('rail',onShell,[[1711,-62,62],[1727,-54,54]],black,head,{ from: s*0.5, lift: 9, bevel: 3 });
      pad('side patch',onShell,[[1735,-46,46],[1762,-38,38]],tint(helmet,0.78),head,{ from: s*0.5, lift: 3, bevel: 2, mat: M.fabric });
      // Strap from the shell, past the cheek, to the chin.
      const strap = [[1704,78],[1660,72],[1610,60],[1560,40],[1530,22]].map(([y,d]) => onHead(Math.max(y,1530), s*d*1.25, masked ? 9 : 4)).concat([[98,1520,0]]);
      sweep('chin strap',strap,14,4,0x1f2021,head,{ side: [0.35,0.2,0] , sides: 4, mat: M.fabric });
      if (!cups) continue;
      oval('ear cup',[-6,1634,s*100],[33,43,19],tint(helmet,0.62),head,M.gear,6,12);
      oval('ear seal',[-6,1634,s*88],[37,47,12],black,head,M.leather,5,12);
      sweep('cup arm',[[-6,1668,s*110],[-6,1696,s*119],[-6,1716,s*120]],18,7,black,head,{ side: [1,0,0], sides: 6 });
      if (s < 0) oval('microphone',[117,1574,-32],[10,7,12],0x222326,head,M.gear);
      if (s < 0) sweep('boom',[[14,1615,-108],[56,1588,-98],[96,1572,-62],[118,1574,-34]],5,5,black,head,{ side: [0,1,0], sides: 5 });
    }
    if (!masked) oval('chin cup',[92,1531,0],[14,10,22],0x1f2021,head,M.leather,4,8);
    pad('battery',onShell,[[1656,-40,40],[1702,-38,38]],tint(helmet,0.7),head,{ from: 1, lift: 20, bevel: 6 });
  }

  function cap() {
    scalp(mix(hair,0xffffff,0.14), mix(hair,skin,0.5), true);
    form('cap',[[1690,112,-116,94,0,tint(accent,0.7)],[1696,115,-119,97],[1722,115,-118,97],[1750,104,-108,90],[1774,80,-88,72],[1788,46,-56,42],[1792,8,-16,10]],accent,head,20,false,M.fabric);
    // The brim curves down at the sides.
    loft('brim',[0,1,2,3].map(i => Array.from({ length: 12 }, (_,j) => {
      const upper = j < 6, u = upper ? 1 - j*2/5 : -1 + (j-6)*2/5, z = u*(84 - i*i*3.4);
      return [Math.sqrt(Math.max(0, 1-(z/97)**2))*108 + i*28*(1-.26*u*u), 1703 - i*3 - 11*u*u + (upper ? 4 : -2), z];
    })),tint(accent,0.88),head);
    oval('cap button',[-5,1793,0],[7,4,7],tint(accent,0.8),head,M.fabric);
  }

  // Webbing: rows of tape sewn down at intervals.
  function webbing(from, rows, reach, lift) {
    for (const y of rows) {
      pad('webbing',onBody,[[y-9,-reach,reach],[y+9,-reach,reach]],tint(accent,1.2),torso,{ from, base: lift-2, lift: lift+3.5, bevel: 2 });
      for (let s = -reach+14; s < reach; s += 38) pad('stitch',onBody,[[y-9,s-2,s+2],[y+9,s-2,s+2]],tint(accent,0.6),torso,{ from, base: lift, lift: lift+4.6, bevel: 0.6 });
    }
  }
  function pouch(on, weight, from, s, y, width, height, base, deep, color = accent) {
    pad('pouch',on,[[y,s-width/2+3,s+width/2-3],[y+10,s-width/2,s+width/2],[y+height,s-width/2,s+width/2]],color,weight,{ from, base: base-14, lift: base+deep, bevel: 5 });
    pad('pouch flap',on,[[y+height*.62,s-width/2-2,s+width/2+2],[y+height+5,s-width/2-2,s+width/2+2]],tint(color,1.14),weight,{ from, base: base-14, lift: base+deep+5, bevel: 4 });
    pad('pull tab',on,[[y+height*.5,s-7,s+7],[y+height*.7,s-7,s+7]],tint(color,0.6),weight,{ from, base: base+deep-4, lift: base+deep+8, bevel: 1.5 });
  }

  // ---- A plate carrier ----
  function carrier() {
    const cummer = (y, off) => { const at = q => onBody(y,0,off,q); return [y,at(0)[0],at(1)[0],at(.5)[2]]; };
    form('cummerbund',[1066,1072,1118,1124,1172,1178].map((y,i) => [...cummer(y,[8,14,14,14,14,8][i]),0,i===2||i===3 ? tint(accent,0.62) : undefined]),tint(accent,0.86),torso,24,false,M.gear);
    const front = [[1062,-118,118],[1078,-126,126],[1285,-126,126],[1335,-108,108],[1382,-80,80]], back = [[1062,-122,122],[1078,-130,130],[1290,-130,130],[1345,-108,108],[1396,-82,82]];
    pad('vestFront',onBody,front,accent,torso,{ base: 0, lift: 30, bevel: 9 });
    pad('vestBack',onBody,back,accent,torso,{ from: 1, base: 0, lift: 32, bevel: 9 });
    webbing(0,[1262,1292],104,30); webbing(1,[1222,1262,1302],108,32);
    // Padded straps over the shoulders, buckled at the front, and a drag handle behind the neck.
    for (const s of [-1,1]) {
      sweep('vestStrap',onBody.over(s*88*build,1335,1335,13),54,14,tint(accent,0.92),torso);
      sweep('strap pad',onBody.over(s*88*build,1392,1392,16),66,17,dark,torso);
      pad('strap buckle',onBody,[[1352,s*66-15,s*66+15],[1376,s*66-15,s*66+15]],black,torso,{ base: 26, lift: 40, bevel: 3 });
    }
    sweep('drag handle',[[-112,1392,-34],[-128,1412,-28],[-132,1418,0],[-128,1412,28],[-112,1392,34]],18,7,dark,torso,{ side: [0,1,0] });
    // Three closed pouches, an admin pocket with a plain patch, and small things that catch the eye.
    for (const s of [-78,0,78]) pouch(onBody,torso,0,s,1084,70,128,30,27);
    pad('admin pocket',onBody,[[1240,-64,64],[1326,-62,62]],tint(accent,1.08),torso,{ base: 30, lift: 42, bevel: 5 });
    pad('patch',onBody,[[1284,-42,42],[1314,-42,42]],pale,torso,{ base: 40, lift: 45, bevel: 2, mat: M.fabric });
    pad('light',onBody,[[1232,82,98],[1318,82,98]],0x232527,torso,{ base: 30, lift: 48, bevel: 5, mat: M.metal });
    pad('scissors',onBody,[[1236,-98,-84],[1300,-100,-84]],0x9a3b2c,torso,{ base: 30, lift: 40, bevel: 3 });
    // Radio on the left, its aerial up behind the arm and its lead to a switch on the chest.
    pad('radio pouch',onBody,[[1076,-28,28],[1176,-28,28]],tint(accent,0.8),torso,{ from: -.36, base: 10, lift: 42, bevel: 6 });
    pad('radio',onBody,[[1160,-22,22],[1216,-22,22]],0x1c1e20,torso,{ from: -.36, base: 12, lift: 38, bevel: 4 });
    const base = onBody(1214,10,26,-.36);
    sweep('aerial',[base,[base[0]-12,1300,base[2]+4],[base[0]-34,1420,base[2]+34],[base[0]-46,1520,base[2]+40]],7,7,0x121314,torso,{ side: [1,0,0], sides: 6 });
    sweep('lead',[onBody(1212,-6,34,-.36),onBody(1262,-126,36),onBody(1322,-104,38),onBody(1352,-84,40)],6,6,0x121314,torso,{ side: [0,1,0], sides: 5 });
    // A flat pack on the back.
    pad('back pack',onBody,[[1168,-84,84],[1180,-90,90],[1236,-90,90],[1252,-84,84]].map(([y,a,b]) => [y-60,a,b]),tint(accent,1.06),torso,{ from: 1, base: 32, lift: 62, bevel: 10 });
    pad('back patch',onBody,[[1322,-62,62],[1360,-54,54]],pale,torso,{ from: 1, base: 30, lift: 37, bevel: 2, mat: M.fabric });
    // On the belt: spare magazines, first-aid pouch, and the holster the pistol came from.
    for (const s of [-104,-70]) pouch(onHips,hips,0,s,898,30,88,8,22,dark);
    pouch(onHips,hips,.92,0,886,104,92,8,40);
    pad('aid mark',onHips,[[904,-13,13],[926,-13,13]],0xa8332a,hips,{ from: .92, base: 46, lift: 50, bevel: 2, mat: M.fabric });
    pouch(onHips,hips,-.55,0,880,78,96,8,30,dark);
    holster(dark);
  }
  function holster(color) {
    pad('holster plate',onHips,[[842,-34,34],[956,-30,30]],tint(color,0.85),hips,{ from: .47, base: 0, lift: 18, bevel: 5 });
    pad('holster',onHips,[[788,-17,17],[830,-21,21],[912,-24,24]],mix(color,black,0.6),hips,{ from: .47, base: 8, lift: 46, bevel: 7, mat: M.leather });
  }

  // ---- A handgun vest over a uniform shirt ----
  function vest() {
    const arc = (y, off) => { const at = q => onBody(y,0,off,q); return [y,at(0)[0],at(1)[0],at(.5)[2]]; };
    form('vest side',[1034,1042,1240,1262].map((y,i) => [...arc(y,[5,12,12,4][i]),0]),tint(accent,0.7),torso,24,false,M.gear);
    const half = [[1022,-176,176],[1040,-184,184],[1210,-184,184],[1262,-158,158],[1310,-128,128],[1356,-116,116],[1392,-100,100]];
    pad('vestFront',onBody,half,accent,torso,{ base: 0, lift: 21, bevel: 8 });
    pad('vestBack',onBody,half,accent,torso,{ from: 1, base: 0, lift: 21, bevel: 8 });
    for (const s of [-1,1]) {
      sweep('vestStrap',onBody.over(s*92*build,1345,1345,9),76,15,accent,torso);
      pad('strap tab',onBody,[[1340,s*78-24,s*78+24],[1386,s*72-24,s*72+24]],tint(accent,1.35),torso,{ base: 18, lift: 27, bevel: 4 });
      pad('side tab',onBody,[[1078,-34,34],[1116,-34,34]],tint(accent,1.35),torso,{ from: s*.5, base: 8, lift: 26, bevel: 4 });
      pad('side tab',onBody,[[1166,-34,34],[1204,-34,34]],tint(accent,1.35),torso,{ from: s*.5, base: 8, lift: 26, bevel: 4 });
    }
    sweep('zip',[1030,1130,1240,1330,1386].map(y => onBody(y,0,21)),9,5,0x55585c,torso,{ mat: M.metal, sides: 4 });
    // Chest pockets, a plain name strip and a badge.
    for (const s of [-1,1]) pouch(onBody,torso,0,s*66,1196,86,84,19,15,tint(accent,1.12));
    pad('name strip',onBody,[[1302,24,100],[1322,24,100]],0xc9c8c0,torso,{ base: 18, lift: 24, bevel: 2, mat: M.fabric });
    pad('badge',onBody,[[1294,-66,-52],[1306,-76,-42],[1334,-78,-40],[1340,-60,-58]],0xb8923f,torso,{ base: 18, lift: 26, bevel: 3, mat: M.metal });
    pad('back strip',onBody,[[1262,-112,112],[1306,-100,100]],0xb9b8b1,torso,{ from: 1, base: 18, lift: 23, bevel: 2, mat: M.fabric });
    // Shoulder microphone on a curly lead down to the belt radio.
    pad('microphone',onBody,[[1360,-112,-76],[1408,-108,-74]],black,torso,{ base: 18, lift: 44, bevel: 7 });
    sweep('lead',[onBody(1366,-94,34),onBody(1320,-112,27),onBody(1240,-138,25),onBody(1120,-150,25),onBody(1020,-150,25)],7,7,0x121314,torso,{ side: [1,0,0], sides: 6 });
    pad('radio',onHips,[[900,-25,25],[1000,-24,24]],0x1c1e20,hips,{ from: -.42, base: 6, lift: 40, bevel: 5 });
    for (const s of [70,100]) pouch(onHips,hips,-.02,-s,910,27,66,8,22,black);
    pouch(onHips,hips,.9,0,904,62,66,8,26,black);
    pad('torch',onHips,[[850,-13,13],[960,-15,15]],0x2a2c2f,hips,{ from: -.68, base: 6, lift: 34, bevel: 6, mat: M.metal });
    holster(black);
  }
}
