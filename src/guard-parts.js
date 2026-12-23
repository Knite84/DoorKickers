// What every guard body is made from: the shaping tools, and the person inside the clothes
// (face, hair, hands). src/guard-suit.js and src/guard-gear.js dress them.
// Millimetres in the standing pose, +x forward, +z the guard's right. Each horizontal section
// runs from the front towards the guard's right. Adjacent sections share smooth normals.
export const headProfile = [
  [1523,85,35,29,0,0x835843],[1534,100,-14,49,0,0x896452],[1556,102,-56,68,0,0x9e7361],
  [1579,103,-76,74,0,0xae7863],[1612,105,-92,81],[1640,104,-102,85],
  [1663,98,-106,84,0,0xab6e58],[1682,103,-106,84],[1714,94,-96,80],
  [1744,68,-73,63],[1760,35,-46,40],
];
const paintedSkin = 0xc48a70;   // the tints in the tables here were picked for this skin
const each = (hex, change) => [16, 8, 0].reduce((sum, bits) => sum | Math.max(0, Math.min(255, Math.round(change((hex >> bits) & 255, bits)))) << bits, 0);
export const tint = (hex, factor) => each(hex, v => v * factor);
export const mix = (a, b, t) => each(a, (v, bits) => v + (((b >> bits) & 255) - v) * t);

export function bodyTools(look, { B, vertex, begin, end, indices, openHands, blob, box, between, M }) {
  const rigid = bone => () => [[bone, 1]];
  const head = rigid(B.head), torso = between(B.pelvis, B.chest, 1050, 1250);
  const mm = p => p.map(v => v / 1000);
  const { skin } = look, hair = look.hair ?? 0x252425;
  const tone = hex => skin === paintedSkin ? hex : each(hex, (v, bits) => v * ((skin >> bits) & 255) / ((paintedSkin >> bits) & 255));

  const oval = (name, center, size, color, weight, mat = M.skin, bands = 3, slices = 6) =>
    blob(name, false, mm(center), mm(size), color, weight(center[1]), bands, slices, mat);
  const trim = (name, center, size, color, weight, mat = M.metal) =>
    box(name, mm(center), mm(size), color, weight(center[1]), mat);

  // Joins sections of equal length. `open` leaves the ends and the last side open, for a coat;
  // `ends: false` leaves only the ends open, for a collar.
  function loft(name, rows, color, weight, { solid = false, open = false, ends = !open, mat = M.fabric, released = null } = {}) {
    const part = begin(name, solid, mat), n = rows[0].length;
    const ids = rows.map(row => row.map(([x,y,z,c]) => vertex(mm([x,y,z]), c ?? color, weight(y))));
    if (released) released.forEach((row,i) => row.forEach((p,j) => openHands.push([ids[i][j], mm(p)])));
    for (let i = 1; i < ids.length; i++) {
      const a = ids[i-1], b = ids[i];
      for (let j = 0; j < n - Number(open); j++) {
        const k = (j+1) % n;
        indices.push(a[j], b[j], a[k], a[k], b[j], b[k]);
      }
    }
    if (!ends) { end(part); return; }
    const first = ids[0], last = ids.at(-1);
    for (let j = 2; j < n; j++) {
      indices.push(first[0], first[j-1], first[j], last[0], last[j], last[j-1]);
    }
    end(part);
  }

  // [height, front, back, half width, lateral offset, tint, fold slope]
  function form(name, profile, color, weight, sides = 10, solid = false, mat = M.fabric) {
    loft(name, profile.map(([y,f,b,w,z=0,c,slope=0]) =>
      Array.from({length:sides}, (_,i) => {
        const a = i * 2 * Math.PI / sides;
        return [(f+b + (f-b)*Math.cos(a))/2, y + slope*Math.sin(a), z + w*Math.sin(a), c];
      })), color, weight, { solid, mat });
  }

  // A ribbon with a thin return along the back. [height, depth, left, right, tint]
  function panel(name, rows, color, weight, thickness = 3, mat = M.fabric) {
    loft(name, rows.map(([y,x,l,r,c]) => [
      [x,y,l,c], [x,y,r,c], [x-thickness,y,r,c], [x-thickness,y,l,c],
    ]), color, weight, { mat });
  }

  // The skin of a `form`, for laying things flat on it. A place is a height and a distance
  // around in millimetres, from the front (from: 0), the right (0.5), the back (1) or the
  // left (-0.5), growing front, right, back, left; `lift` is how far it stands off.
  const STEPS = 40;
  function surface(profile) {
    const sections = new Map();
    const section = y => {
      if (sections.has(y)) return sections.get(y);
      let i = 1; while (i < profile.length - 1 && profile[i][0] < y) i++;
      const p = profile[i-1], q = profile[i], t = Math.max(0, Math.min(1, (y - p[0]) / (q[0] - p[0])));
      const [f, b, w, z] = [1,2,3,4].map(k => (p[k] ?? 0) + ((q[k] ?? 0) - (p[k] ?? 0)) * t);
      const at = a => [(f+b + (f-b)*Math.cos(a))/2, z + w*Math.sin(a)], along = [0];
      for (let k = 1; k <= STEPS; k++) { const [u, v] = at(k*Math.PI/STEPS), [m, n] = at((k-1)*Math.PI/STEPS); along.push(along[k-1] + Math.hypot(u-m, v-n)); }
      const made = { at, along, half: along[STEPS], deep: (f-b)/2, wide: w };
      sections.set(y, made); return made;
    };
    const on = (y, s, lift = 0, from = 0) => {
      const { at, along, half, deep, wide } = section(y);
      let d = s + from * half; if (d > half) d -= 2*half; if (d < -half) d += 2*half;
      const far = Math.abs(d); let k = 1; while (k < STEPS && along[k] < far) k++;
      const a = Math.sign(d) * (k - 1 + (far - along[k-1]) / (along[k] - along[k-1])) * Math.PI / STEPS;
      const [x, z] = at(a), nx = Math.cos(a) / deep, nz = Math.sin(a) / wide, size = Math.hypot(nx, nz);
      return [x + nx/size*lift, y, z + nz/size*lift];
    };
    // A path up the front, over the shoulder and down the back, at one distance `z` from the
    // middle and standing `lift` off the cloth.
    on.over = (z, front, back, lift) => {
      const top = profile.at(-1)[0], rise = [];
      for (let y = Math.min(front, back); y <= top; y += 3) { const { at, deep, wide } = section(y); if (wide > Math.abs(z)) rise.push([y, (at(0)[0]+at(Math.PI)[0])/2, deep*Math.sqrt(1-(z/wide)**2)]); }
      const line = [...rise.filter(([y]) => y >= front).map(([y,c,d]) => [c+d,y]), ...rise.filter(([y]) => y >= back).reverse().map(([y,c,d]) => [c-d,y])];
      // Ten points spread evenly along it, each pushed straight out.
      const along = [0]; for (let i = 1; i < line.length; i++) along.push(along[i-1] + Math.hypot(line[i][0]-line[i-1][0], line[i][1]-line[i-1][1]));
      const spot = d => { let i = 1; while (i < line.length-1 && along[i] < d) i++; const t = (d-along[i-1])/((along[i]-along[i-1])||1); return [0,1].map(k => line[i-1][k]+(line[i][k]-line[i-1][k])*t); };
      const length = along.at(-1);
      return Array.from({ length: 10 }, (_, i) => {
        const d = length*i/9, p = spot(d), a = spot(Math.max(0,d-14)), b = spot(Math.min(length,d+14)), run = Math.hypot(b[0]-a[0], b[1]-a[1]) || 1;
        return [p[0] + (b[1]-a[1])/run*lift, p[1] - (b[0]-a[0])/run*lift, z];
      });
    };
    return on;
  }

  // A sewn or moulded piece lying on a surface, with a rounded rim: a plate bag, a pouch, a
  // strip of webbing. rows: [height, left edge, right edge, tint], bottom to top.
  function pad(name, on, rows, color, weight, { from = 0, base = -4, lift = 10, bevel = 4, mat = M.gear, rim = 0.8 } = {}) {
    const part = begin(name, false, mat), widest = Math.max(...rows.map(r => r[2] - r[1]));
    const cols = Math.max(1, Math.round(widest / 30)), last = rows.length - 1;
    const point = (r, c, inset, off) => {
      const [y, l, right] = rows[r], up = inset * (r === 0 ? 1 : r === last ? -1 : 0);
      return on(y + up, l + inset + (right - l - 2*inset) * c / cols, off, from);
    };
    const put = (p, r, dark = 1) => vertex(mm(p), tint(rows[r][3] ?? color, dark), weight(p[1]));
    const face = rows.map((_, r) => Array.from({ length: cols + 1 }, (_, c) => put(point(r, c, bevel, lift), r)));
    for (let r = 0; r < last; r++) for (let c = 0; c < cols; c++) {
      const a = face[r], b = face[r+1]; indices.push(a[c], b[c], a[c+1], a[c+1], b[c], b[c+1]);
    }
    const loop = [];
    for (let c = 0; c < cols; c++) loop.push([0, c]);
    for (let r = 0; r < last; r++) loop.push([r, cols]);
    for (let c = cols; c > 0; c--) loop.push([last, c]);
    for (let r = last; r > 0; r--) loop.push([r, 0]);
    const rings = [[0, base, rim * 0.8], [0, lift - bevel, rim], [bevel, lift, 1]].map(([inset, off, dark]) => loop.map(([r, c]) => put(point(r, c, inset, off), r, dark)));
    for (let i = 1; i < rings.length; i++) for (let j = 0; j < loop.length; j++) {
      const a = rings[i-1], b = rings[i], k = (j+1) % loop.length; indices.push(a[j], b[j], a[k], a[k], b[j], b[k]);
    }
    end(part);
  }

  // A strap, cable or rod along a path of points. `side` is the direction its width lies in.
  function sweep(name, path, width, thick, color, weight, { side = [0,0,1], mat = M.gear, sides = 8 } = {}) {
    const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
    const unit = v => { const l = Math.hypot(...v) || 1; return v.map(n => n / l); };
    loft(name, path.map((p, i) => {
      const before = path[Math.max(0, i-1)], after = path[Math.min(path.length-1, i+1)];
      const along = unit(after.map((v, k) => v - before[k])), up = unit(cross(along, side)), across = cross(up, along);
      return Array.from({ length: sides }, (_, j) => {
        const a = (j + 0.5) * 2 * Math.PI / sides, square = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
        const u = Math.cos(a) * square * width/2, v = -Math.sin(a) * square * thick/2;
        return [0,1,2].map(k => p[k] + across[k]*u + up[k]*v);
      });
    }), color, weight, { mat });
  }

  // ---- The person ----
  // One skin surface. More samples across the bridge, eye sockets and
  // mouth than at the back of the skull. Attachments still use headProfile.
  function face({ eyes = false, ears = true, mouth = true } = {}) {
    if (!mouth) {
      // Hidden under the hood. Leave room for the bridge of the mask.
      form('head', headProfile, skin, head, 12, true, M.skin);
      return;
    }
    // Each section is [height, front, back, half width, nasal projection].
    const levels = [
      [1525,78,28,27], [1533,99,-12,48], [1545,103,-41,57],
      [1558,99,-59,66], [1564,103,-65,68], [1570,103,-69,69],
      [1575,104,-73,70], [1582,102,-77,71], [1597,101,-85,74,11],
      [1605,102,-89,76,29], [1613,102,-92,78,28], [1628,103,-97,81,16],
      [1647,101,-102,82,10], [1664,106,-106,83,4], [1675,104,-106,84],
      [1696,101,-103,82], [1720,91,-93,78], [1747,64,-70,60], [1761,33,-41,37],
    ];
    const angles = eyes ? [0,.08,.15,.22,.31,.4,.5,.61,.74,.90,1.14,1.44,1.79,2.17,2.63,Math.PI]
      : [0,.13,.24,.4,.6,.86,1.18,1.57,2.04,2.57,Math.PI];
    const around = [...angles, ...angles.slice(1,-1).reverse().map(a => -a)];
    const bell = t => Math.exp(-t*t);
    const jaw = (look.girth ?? 1) - 1;
    loft('head',levels.map(([y,f,b,w,nose=0]) => around.map(a => {
      const front = Math.max(0,Math.cos(a)), lower = bell((y-1560)/43);
      const z = w*Math.sin(a)*(1+1.5*jaw*lower), d = Math.abs(z);
      let x = (f+b+(f-b)*Math.cos(a))/2;
      if (front > 0) {
        // Cheekbone, orbital hollow, brow ridge, muzzle and nasal wings.
        x += 6*bell((d-44)/22)*bell((y-1621)/18) - 6*bell((d-33)/20)*bell((y-1646)/12);
        x += 5*bell((d-33)/24)*bell((y-1666)/9) + 5*bell((d-22)/18)*lower;
        x += nose*bell(d/(y < 1614 ? 11 : 9)) + 10*bell((d-13)/6)*bell((y-1604)/7);
        x -= 3*bell((d-28)/8)*bell((y-1570)/12);
      }
      const shade = 1 - 0.2*bell((y-1525)/12) - 0.1*bell((y-1648)/14)*front;
      return [x,y,z,tint(skin,shade)];
    })),skin,head,{solid:true,mat:M.skin});
    if (ears) for (const s of [-1,1]) {
      oval('ear',[-3,1620,s*81],[17,33,12],tone(0xb87c62),head,M.skin,4,7);
      oval('ear fold',[1,1623,s*90],[8,16,3],tone(0x9f6550),head);
    }
  }

  // A receding hairline over the temples, tapering into the nape. `under` keeps only what
  // shows below a cap.
  function scalp(light, root, under = false) {
    const rows = [
      [1576,94,95,81],[1610,102,108,86],[1657,103,111,87],
      [1708,98,105,84],[1746,84,87,73],[1761,59,62,52],[1770,24,34,27],
    ];
    const slices = look.suit ? 20 : 24;
    loft('hair',(under ? rows.slice(0, 4) : rows).map(([y,f,b,w],r)=>Array.from({length:slices},(_,i)=>{
      const a = i*2*Math.PI/slices, u = Math.cos(a), v = Math.sin(a);
      const wave = Math.sin(9*a+r*.7)*1.3 + Math.cos(5*a+r)*1.7;
      const rise = [1,.79,.5,.18,0,0,0][r]*(62+74*u-4*Math.cos(6*a)*Math.max(0,u));
      return [(u>0?f:b)*u+wave,y+rise+wave,w*v+wave*.65,
        r===0 ? mix(root,hair,0.55) : i%3 ? hair : mix(light,hair,0.6)];
    })),hair,head,{ mat: M.gear });
  }

  function glasses(frame) {
    trim('bridge',[119,1653,0],[7,5,24],frame,head);
    for (const s of [-1,1]) {
      trim('temple',[41,1651,s*80],[114,7,6],frame,head);
      const rows = [[1621,28,52],[1625,18,66],[1633,13,75],[1654,9,83],[1660,14,77],[1662,27,57]];
      loft('sunglasses',rows.map(([y,l,r])=>{
        const a = s>0 ? l : -r, b = s>0 ? r : -l;
        const x = z => 120 - Math.abs(z)*.30;
        return [[x(a),y,a],[x(b),y,b],[x(b)-6,y,b],[x(a)-6,y,a]];
      }),frame,head,{ mat: M.gear });
    }
  }

  function hand(sign, weight, { color = skin, mat = M.skin, round = false } = {}) {
    // The wrist tapers into an asymmetric palm. Loop each finger around the
    // grip in the sagittal plane. The second pose uses the same rings with
    // the knuckles extended and spread for a raised, empty hand.
    form('palm',[[819,194,119,15,sign*250],[836,201,112,23,sign*249],
      [864,183,101,29,sign*239],[887,145,91,24,sign*240]],color,weight,8,false,mat);
    const loops = (line,n) => line.map(([x,y,z,r],i) => {
      const a=line[Math.max(0,i-1)], b=line[Math.min(line.length-1,i+1)];
      const dy=b[1]-a[1], dz=sign*(b[2]-a[2]), length=Math.hypot(dy,dz);
      return Array.from({length:n},(_,j)=>{
        const angle=(j+.5)*Math.PI*2/n, offset=r*Math.sin(angle)/length;
        return [x+r*Math.cos(angle), y-dz*offset, z*sign+dy*offset];
      });
    });
    const n = round ? 6 : 5;
    for (let i=0;i<4;i++) {
      const x=188-i*19, r=[10.4,10.8,10,9.2][i], spread=(1.5-i)*8;
      const curl=[0,4,3,-3][i], tip=[750,744,749,762][i];
      const root=[x,835,249,r*1.12];
      const grip=[root,[x,807-curl,249,r],[x,795-curl,227,r*.93],[x+2,804-curl,208,r*.64]];
      const open=[root,[x+.4*spread,801,248,r],[x+.8*spread,tip+14,243,r*.93],[x+spread,tip,239,r*.56]];
      loft('finger',loops(grip,n),color,weight,{mat,released:loops(open,n)});
    }
    const root=[178,861,228,16];
    loft('thumb',loops([root,[185,842,211,14],[166,831,205,10]],n),color,weight,
      {mat,released:loops([root,[204,842,214,13],[222,821,211,9]],n)});
  }

  return { rigid, head, hips: rigid(B.pelvis), chest: rigid(B.chest), torso, hair, tone, oval, trim, loft, form, panel, surface, pad, sweep, face, scalp, glasses, hand,
    leg: side => y => y > 750 ? between(B[side+'Thigh'],B.pelvis,750,914)(y) : between(B[side+'Shin'],B[side+'Thigh'],415,551)(y),
    arm: side => y => y > 1300 ? between(B[side+'UpperArm'],B.chest,1300,1430)(y) : between(B[side+'Forearm'],B[side+'UpperArm'],998,1100)(y) };
}
