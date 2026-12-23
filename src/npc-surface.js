// The skinning shader receives these coordinates in the standing pose. Keeping
// details in that space means a wrinkle or eyelid follows its owner through
// every animation, even while the character is falling.
const regions = {
  head: 1, hair: 2, sunglasses: 3, 'goggle lens': 4, neck: 5,
  jacket: 6, torso: 7, leftSleeve: 8, rightSleeve: 8, leftTrouser: 9, rightTrouser: 9,
  tie: 10, 'tie neck': 10, knot: 10, lapel: 11, notch: 11, mask: 12,
  helmet: 13, 'ear cup': 14, rail: 15, 'mount shoe': 16,
  'vestFront': 17, 'vestBack': 17, pouch: 17, 'pouch flap': 17, webbing: 18,
  'arm patch': 19, 'side patch': 19, 'bare arm': 20, ear: 21,
};

export function guardRegions(data) {
  const tags = new Uint8Array(data.positions.length / 3);
  for (const { name, start, count } of data.parts) {
    tags.fill(regions[name] ?? 0, start, start + count);
  }
  return tags;
}

const common = /* glsl */ `
  varying vec3 vRest;
  flat in float vRegion;
  float softSpot(vec2 p, vec2 radius) {
    vec2 t = p / radius;
    return exp(-dot(t,t));
  }
  float ink(float distanceToEdge, float aa) {
    return 1.0 - smoothstep(-aa, aa, distanceToEdge);
  }
  float fleck(vec2 p) {
    vec3 v = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    v += dot(v,v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
  }
`;

// The eye, lid and eyebrow share one curved orbital surface. All measurements
// below are in millimetres. Filter the smallest details at room distance.
const skin = /* glsl */ `
  varying float vLid;
  void detail(inout vec3 color, inout float gloss, inout float height) {
    vec3 p = vRest;
    float y = p.y, z = abs(p.z), front = smoothstep(26.0, 68.0, p.x);
    float px = clamp(length(fwidth(p))*0.32,0.25,5.0);
    float grain = (fleck(floor(p.zy*1.35))-.5)*(1.0-smoothstep(.45,1.4,px));
    if (vRegion == 5.0) {
      color *= .52+.42*smoothstep(1495.0,1545.0,y);
      color *= 1.0-.26*front*softSpot(vec2(z,y-1530.0),vec2(55,32));
    }
    if (vRegion == 20.0) color *= .74+.27*smoothstep(880.0,940.0,y);
    if (vRegion == 21.0) {
      vec2 ear = vec2(p.x+2.0,p.y-1622.0);
      color *= 1.0-.37*softSpot(ear,vec2(10,22))-.36*softSpot(ear-vec2(5,-3),vec2(4,7));
    }
    if (vRegion != 1.0) return;
    vec3 base = color;
    vec2 eye = vec2(z-32.0, y-1646.0-.045*(z-32.0));
    float cheek = softSpot(vec2(z-45.0,y-1616.0),vec2(22,14));
    float eyeBag = softSpot(eye+vec2(0,8),vec2(19,7));
    float orbit = softSpot(eye,vec2(25,17));
    base *= 1.0 + vec3(.12,-.06,-.07)*cheek - .28*orbit - .18*eyeBag;
    base *= 1.0 - .28*softSpot(vec2(z-12.0,y-1607.0),vec2(10,6));
    float nose = softSpot(vec2(z-10.0,y-1602.0-.18*(z-10.0)),vec2(4.3,2.1));
    base *= 1.0 - .93*nose - .25*softSpot(vec2(z,y-1599.0),vec2(16,3));
    float crease = z-17.0-(1600.0-y)*.38;
    base *= 1.0 - .16*softSpot(vec2(crease,y-1589.0),vec2(2.8,17));
    base *= 1.0 - .22*softSpot(vec2(z,y-1589.0),vec2(3,8));

    // Curved vermilion border and the shadow immediately below the lip.
    float lip = y-1569.5+1.25*pow(z/28.0,2.0)-.45*sin(z*.27);
    float width = max(0.0,1.0-z*z/750.0);
    float shape = ink(abs(lip)-(lip>0.0 ? 4.0+2.0*sin(z*.25) : 6.4)*width,px+.6)*ink(z-26.0,2.5);
    base *= mix(vec3(1),vec3(.88,.55,.58),shape);
    base *= 1.0 - .81*softSpot(vec2(lip,z),vec2(1.1+px*.36,25));
    base *= 1.0 - .3*softSpot(vec2(z,y-1558.0),vec2(15,3.6));
    base *= 1.0 + .18*softSpot(vec2(z,y-1565.3),vec2(14,2.3));
    float beard = (1.0-smoothstep(1569.0,1591.0,y-0.42*z)) * (1.0-shape);
    base *= 1.0 - .19*softSpot(vec2(z-26.0,y-1568.5),vec2(3.2,2.5));
    base *= 1.0 - beard * vec3(.19,.13,.08) + grain*(.08+beard*.20);

    float u = eye.x / 14.0, lid = max(0.0,1.0-u*u);
    float upper = mix(4.35,-2.2,vLid)*lid, lower = mix(-3.45,-2.2,vLid)*lid;
    float opening = max(max(eye.y-upper,lower-eye.y),abs(eye.x)-14.0);
    float pupil = length(eye+vec2(.55,-.8));
    vec3 iris = mix(vec3(.11,.060,.027),vec3(.023,.014,.011),smoothstep(3.9,5.5,pupil));
    iris *= .7+.25*cos(atan(eye.y+.01,eye.x+.01)*30.0);
    iris *= .15+.85*smoothstep(2.1,3.1,pupil);
    vec3 white = vec3(.58,.53,.47)*(.45+.55*lid);
    vec3 eyeball = mix(white,iris,ink(pupil-5.6,px));
    eyeball *= .50+.46*smoothstep(0.0,3.0,upper-eye.y);
    eyeball += .75*softSpot(eye-vec2(1.8*sign(p.z),2.0),vec2(.88,.73));
    float limit = ink(abs(eye.x)-14.4,2.1);
    base *= 1.0 - limit*(.74*ink(abs(eye.y-upper)-1.0,px+.5)+.29*ink(abs(eye.y-lower)-.45,px+.7));
    base *= 1.0 - .19*softSpot(vec2(eye.x,eye.y-lower+4.0),vec2(15,1.5));
    base *= 1.0 - .34*softSpot(vec2(eye.x,eye.y-upper-3.8),vec2(15,1.2));
    base = mix(base,eyeball,ink(opening,px)*(1.0-smoothstep(.8,1.,vLid)));
    float browY = 1659.9+.12*eye.x+.03*max(0.0,eye.x)-.008*eye.x*eye.x;
    float brow = abs(y-browY-.42*sin(.42*z))-(3.55-.035*eye.x)*(1.0-pow(abs(eye.x-1.0)/23.0,3.0));
    base *= 1.0 - (.87+.16*grain)*ink(brow,1.3+px);
    color = mix(color, base, front);
    gloss = .72 - .28*ink(opening,px)*front;
  }
`;

const uniform = /* glsl */ `
  void detail(inout vec3 color, inout float gloss, inout float height) {
    vec3 p=vRest;
    float y=p.y, z=abs(p.z);
    float px=clamp(length(fwidth(p))*.35,.22,6.0);
    float grain=(fleck(floor(p.zy+p.x*.47))-.5)*(1.0-smoothstep(.6,2.3,px));
    if (vRegion==2.0) {
      // Short combed locks, tapered at the temple.
      float t=p.z + 0.36*y + 8.0*sin(.024*y+.03*p.z) + .8*p.x;
      float locks=.19*sin(t*.55)+.24*cos(t*.19)+.1*cos(.95*t);
      float fade=smoothstep(1600.0,1725.0,y);
      color*=(.75+.55*fade)*(1.0+locks*.72+grain*.6);
      gloss=.84;
    } else if (vRegion==3.0 || vRegion==4.0) {
      float goggle=step(3.5,vRegion);
      float w=mix(43.0,0.0,goggle);
      vec2 lens=abs(vec2(z-w,y-mix(1642.5,1655.0,goggle)));
      lens.x+=.14*max(0.0,1646.0-y);
      vec2 d=lens-vec2(mix(21.0,52.0,goggle),6.0);
      float rim=length(max(d,0.0))+min(0.0,max(d.x,d.y))-11.0;
      float sky=smoothstep(-6.0,9.0,y-mix(1643.0,1654.0,goggle)+p.z*.035);
      vec3 reflection=mix(vec3(.009,.013,.018),vec3(.090,.127,.154),sky);
      reflection+=vec3(.075,.083,.092)*softSpot(vec2(p.z+25.0,y-1653.0+goggle*-12.0),vec2(31,4));
      reflection*=.63+.37*smoothstep(0.0,6.0,-rim);
      color=mix(vec3(.009),reflection,ink(rim,px));
      gloss=.23;
    } else if (vRegion>=6.0 && vRegion<=12.0) {
      // Folds follow the cut of each piece and bunch at the articulations.
      float x=p.x, w=z, lengthwise=y, ridges=0.0, seam=100.0, amount=1.0, occlusion=1.0;
      if(vRegion==8.0){
        w=x-0.25*max(0.0,1200.0-y);
        lengthwise+=.33*x+12.0*sin(z*.032+y*.021);
        seam=abs(z-260.0)+.1*abs(x);
        amount=.23+.96*exp(-pow(abs((y-1050.0)/74.0),2.0));
        occlusion*=.70+.30*smoothstep(145.0,232.0,z);
        occlusion*=.75+.25*smoothstep(876.0,913.0,y);
      } else if(vRegion==9.0) {
        w=z-110.0;
        lengthwise+=x*.21+z*.18+sin(x*.028+y*.014)*14.0;
        seam=abs(w-4.0)+max(0.0,60.0-x);
        amount=.19+.86*softSpot(vec2(y-460.0,0),vec2(99,1))+.8*softSpot(vec2(y-165.0,0),vec2(68,1));
        occlusion*=.45+.55*smoothstep(0.0,49.0,z);
        occlusion*=1.0-.37*smoothstep(750.0,870.0,y);
      } else if(vRegion==12.0) {
        lengthwise+=.33*z+6.0*sin(z*.05+y*.035);
        w=x;
        seam=abs(z-63.0)+max(0.0,-x);
        amount=.86;
        occlusion*=.59+.41*smoothstep(0.0,48.0,abs(y-1640.0));
      } else if(vRegion==6.0 || vRegion==7.0) {
        lengthwise+=.49*z+11.0*sin(y*.019-z*.021);
        amount=.23+.50*softSpot(vec2(y-1020.0,0),vec2(120,1));
        if(vRegion==6.0){
          seam=abs(z-149.0+.06*(y-1120.0))+max(0.0,50.0-x);
          occlusion*=.74+.26*smoothstep(108.0,150.0,x);
        } else {
          occlusion*=.74+.26*smoothstep(974.0,1010.0,y);
          occlusion*=1.0-.32*smoothstep(1400.0,1475.0,y);
          occlusion*=1.0-.22*smoothstep(35.0,95.0,z);
        }
      } else {
        amount=.12;
        seam=vRegion==11.0?abs(z-82.0):100.0;
        if(vRegion==10.0) {
          color*=.92+.13*cos(.48*(y+p.z))*(1.0-smoothstep(1.0,4.0,px));
          gloss=.63;
        }
      }
      float wave=lengthwise*.143+.56*sin(w*.039)+.76*sin(y*.081+x*.038);
      ridges=sin(wave)*.45+sin(wave*1.55)*.19+.36*sin(w*.113+sin(y*.035)+y*.017);
      float hem=ink(seam-1.55,px+.7);
      float stitch=ink(abs(seam-3.5)-.48,px)*smoothstep(-.6,.4,sin(1.24*y))*(1.0-smoothstep(.55,2.1,px));
      float relief=amount*ridges-.22*hem+.1*stitch;
      color*=occlusion*(1.0+.28*relief-.17*hem+.23*stitch+.15*grain);
      height=.0036*relief;
    } else if (vRegion==13.0) {
      float join=abs(z-59.0+.28*(y-1760.0));
      float rim=ink(join-1.5,px);
      color*=(.63+.39*smoothstep(1680.0,1725.0,y))*(1.0-.25*rim+.26*grain);
      height=-.001*rim;
    } else if (vRegion==14.0) {
      vec2 uv=(p.xy-vec2(-6,1634))/vec2(30,40);
      float r=length(uv);
      float lip=ink(abs(r-.68)-.045,.06);
      float stud=ink(length(abs(uv)-vec2(.0,.48))-.073,.035);
      color*=1.0-.47*lip+.94*stud+.22*grain;
      height=.001*(stud-lip);
    } else if(vRegion==15.0 || vRegion==16.0){
      vec2 q=vRegion==15.0?vec2(p.x,y-1718.0):vec2(p.z,y-1737.0);
      float pin=ink(length(vec2(mod(q.x+13.0,26.0)-13.0,q.y))-3.4,px);
      color=mix(color,vec3(.095),pin);
      color*=1.0-.91*pin*ink(abs(mod(q.x+13.0,26.0)-13.0)-.55,px);
      height=.001*pin;
    } else if(vRegion>=17.0 && vRegion<=19.0){
      float seam=vRegion==18.0?abs(abs(mod(y-1262.0+15.0,30.0)-15.0)-6.0):abs(mod(y+2.0,29.0)-2.0);
      float thread=ink(seam-.68,px)*smoothstep(-.65,.2,sin(1.54*p.z+.6*p.x));
      float weave=sin(y*2.8)*.12*(1.0-smoothstep(.4,1.5,px));
      color*=1.0+weave+.26*grain+.39*thread;
      height=.00055*thread;
    }
  }

`;

const applied = new WeakSet();
export function finishGuardMaterial(material, slot) {
  if (applied.has(material)) return;
  applied.add(material);
  const previous = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = function(shader,renderer) {
    previous.call(this,shader,renderer);
    shader.vertexShader = 'attribute float region; varying vec3 vRest; flat out float vRegion;\n'
      + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=position*1000.0; vRegion=region;');
    if (slot === 2) {
      shader.vertexShader = 'attribute float lid; varying float vLid;\n'
        + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLid=lid;');
    }
    shader.fragmentShader = common + (slot===2 ? skin : uniform) + shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat finishOverride = -1.0, clothHeight=0.0; detail(diffuseColor.rgb,finishOverride,clothHeight);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif(finishOverride>=0.0) roughnessFactor=finishOverride;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if(vRegion>=6.0 && vRegion<=19.0){
          vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
          vec3 tx=cross(dy,normal), ty=cross(normal,dx);
          float det=dot(dx,tx);
          vec3 slope=(tx*dFdx(clothHeight)+ty*dFdy(clothHeight))*sign(det)/max(abs(det),1e-9);
          normal=normalize(normal-slope/max(1.0,length(slope)*1.7));
        }
      `)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif(vRegion==4.0) metalnessFactor=.18;');
  };
  material.customProgramCacheKey = () => key + (slot===2 ? '-guard-skin-lids' : '-guard-kit');
}
