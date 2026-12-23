import { BORE } from './weapon-parts.js';
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';

// Tileable finish samples. One packed map shared by every rigid part, with
// mipmaps to filter out thin scratches and milling marks as they recede.
let finishMap;
export function weaponTexture() {
  if (finishMap) return finishMap;
  const size = 512, mask = size - 1, data = new Uint8Array(size * size * 4);
  let seed = 15472;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const offset = (x, y) => ((y & mask) * size + (x & mask)) * 4;
  for (let y = 0; y < size; y++) {
    const line = random();
    for (let x = 0; x < size; x++) {
      const i = offset(x, y);
      data[i] = random() * 256;                              // fine pits
      data[i + 1] = random() * 256;                          // mottling
      data[i + 2] = (line * 0.65 + random() * 0.35) * 255;   // brushed finish
    }
  }
  for (let n = 0; n < 380; n++) {
    const x = random() * size, y = random() * size;
    const angle = (random() - 0.5) * (n % 4 ? 0.8 : 5);
    const length = 3 + 55 * random() ** 4, strength = 75 + 180 * random();
    for (let t = 0; t < length; t += 0.5) {
      const i = offset(Math.floor(x + t * Math.cos(angle)), Math.floor(y + t * Math.sin(angle))) + 3;
      data[i] = Math.max(data[i], strength * Math.sin(Math.PI * t / length) * (0.6 + 0.4 * random()));
    }
  }
  finishMap = new DataTexture(data, size, size);
  finishMap.name = 'Machined finishes';
  finishMap.wrapS = finishMap.wrapT = RepeatWrapping;
  finishMap.magFilter = LinearFilter;
  finishMap.minFilter = LinearMipmapLinearFilter;
  finishMap.generateMipmaps = true;
  finishMap.needsUpdate = true;
  return finishMap;
}

// Rigid parts use the glove panel attribute with a negative id, leaving
// zero for ordinary props. Coordinates are in part space before animation.
const kinds = { metal: 1, steel: 2, polymer: 3, rubber: 4, wood: 5, glass: 6,
  rail: 7, socket: 8, scope: 9, dial: 10, receiver: 11, well: 12, grip: 13,
  slide: 14, barrel: 15, drum: 16, guard: 17, can: 18 };
export function weaponPanels(target, part, shape) {
  const kind = kinds[part.detail ?? part.finish] ?? 0;
  const v = shape.positions;
  for (let i = 0; i < v.length; i += 3) {
    let u = v[i] * 1000, w = v[i + 1] * 1000;
    if (kind === kinds.glass || kind === kinds.socket) {
      const radius = 1000 * (part.radius ?? part.outline[0][1]);
      u /= radius; w /= radius;
    } else if (kind === kinds.rail) {
      u /= 500 * part.depth;
      w = (part.outline[3][1] - v[i + 1]) * 1000;
    } else if (kind === kinds.guard) {
      // Centre a whole number of pockets between the ends of the guard.
      const count = Math.max(1, Math.floor(part.depth / 0.038));
      u = v[i + 2] / part.depth * count + count / 2;
      w = (v[i + 1] - (part.outline[0][1] + part.outline[1][1]) * 0.5) * 1000;
    } else if (kind === kinds.can) {
      w = (part.outline[0][0] - v[i + 2]) * 1000;
    } else if (kind === kinds.scope) {
      u = part.position[1] * 1000;
      w = (part.outline[1][0] - v[i + 2]) * 1000;
    } else if (kind === kinds.slide) {
      u = v[i + 2] * 1000; w -= part.outline[0][1] * 1000;
    } else if (part.axis === 'x') {
      u = v[i + 2] * 1000; w -= BORE * 1000;
    }
    target.push(u, w, -kind, shape.edges[Math.floor(i / 9)]);
  }
}

export const weaponShader = /* glsl */ `
  uniform sampler2D weaponFinish;
  // Stable planar projections from bind-space positions. Choose the long
  // axis on the side and top, and cross the grain on the ends.
  void weaponSurface(vec3 viewPosition, inout vec3 base, inout float rough, inout float height, inout float metal) {
    vec3 p = vGrain * 1000.0;
    vec3 face = abs(cross(dFdx(p), dFdy(p)));
    vec2 uv = face.z > max(face.x, face.y) ? p.xy : vec2(p.z, face.x > face.y ? p.y : p.x);
    vec2 q = vPanel.xy;
    int kind = int(0.5 - vPanel.z);
    float edge = vPanel.w;
    float px = max(0.08, min(2.0, length(fwidth(p)) * 0.48));
    vec4 tile = texture2D(weaponFinish, uv / 104.0);
    float fine = tile.r - 0.5;
    float cloud = texture2D(weaponFinish, uv / 1610.0).g;
    float patina = texture2D(weaponFinish, uv / 6150.0).g;
    float brush = tile.b - 0.5;
    float wear = smoothstep(0.22, 0.79, 0.6 * cloud + 0.4 * patina);
    float scratch = tile.a * (0.28 + wear);
    float relief = 0.0;
    if (kind == ${kinds.wood}) {
      // Irregular growth rings in oiled walnut, continuous around the stock.
      float radial = length(p.xy - vec2(-12.0, -59.0) + 3.6 * sin(p.z * 0.017 + p.xy * 0.047));
      float wave = radial * 1.9 + 0.025 * p.z + 2.7 * patina + 2.5 * sin(0.052 * radial + p.z * 0.021) + 0.4 * cloud;
      float pores = texture2D(weaponFinish, vec2(p.z / 2400.0, wave / 260.0)).r;
      float rings = pow(0.5 + 0.5 * sin(wave), 3.0) * (1.0 - smoothstep(0.5, 2.7, fwidth(wave)));
      base *= vec3(0.69, 0.59, 0.52) * (0.94 + 0.32 * pores - 0.43 * rings + 0.23 * brush);
      rough = 0.45 + 0.11 * pores;
      height = 0.000066 * (pores - rings + brush);
      return;
    }
    if (kind == ${kinds.glass}) {
      // Coated objective and ocular glass. The reflected band shifts with
      // the eye while the dark retaining ring stays centred on the lens.
      float r = length(q);
      vec3 eye = normalize(viewPosition);
      float band = q.y + 0.34 * q.x - eye.y * 1.7 + 0.25;
      base = mix(vec3(0.009,0.023,0.034), vec3(0.075,0.23,0.29), smoothstep(0.0,1.2,band))
           + vec3(0.12,0.095,0.15) * exp(-10.0 * abs(band - 0.52));
      base *= 1.0 - 0.85 * smoothstep(0.80, 0.96, r);
      metal = 0.16; rough = 0.25;
      return;
    }
    if (metal > 0.01) {
      float bare = edge * (0.14 + 0.86 * wear);
      float polish = min(1.0, bare + 0.68 * scratch);
      base *= 0.93 + 0.17 * patina + 0.19 * (cloud - 0.5) + 0.18 * fine + 0.19 * brush;
      base = mix(base, vec3(0.44,0.46,0.47), 0.32 * polish);
      metal = mix(metal, 0.64, polish);
      rough += 0.16 * (patina - 0.5) + 0.10 * brush - 0.14 * polish;
      height = 0.000047 * (fine + brush * 0.64 - scratch);
    } else {
      float stipple = texture2D(weaponFinish, uv / 295.0).r;
      base *= 0.80 + 0.39 * stipple + 0.16 * fine + 0.18 * edge + 0.24 * scratch;
      height = (stipple - 0.5) * 0.00022;
      rough -= 0.12 * wear;
    }
    if (kind == ${kinds.rail}) {
      // Shadows inside rail cuts, bare tips and a narrow milled shoulder.
      float lip = smoothstep(0.89, 1.0, abs(q.x)) * (1.0 - smoothstep(0.0, 1.05, abs(q.y)));
      base *= 1.0 - 0.46 * smoothstep(1.1, 2.85, abs(q.y));
      base += lip * vec3(0.077) * (wear + 0.3);
      relief = -0.58 * smoothstep(1.4, 1.9, abs(q.y));
    } else if (kind == ${kinds.socket}) {
      vec2 a = abs(q);
      float hex = max(a.x, dot(a, vec2(0.5, 0.866)));
      relief = -0.92 * (1.0 - smoothstep(0.33, 0.49, hex)) - 0.6 * smoothstep(0.73, 0.96, length(q));
      base += vec3(0.08) * (1.0 - smoothstep(0.0, 0.12, abs(hex - 0.49)));
    } else if (kind == ${kinds.scope} || kind == ${kinds.dial} || kind == ${kinds.drum}) {
      // Cut knurling on the eyepiece, adjustment knobs and sight drum.
      vec2 radial = kind == ${kinds.scope} ? vec2(p.x, p.y - q.x) : q;
      float angle = length(radial) > 0.01 ? atan(radial.y, radial.x) : 0.0;
      float phase = angle * (kind == ${kinds.scope} ? 72.0 : 28.0);
      float band = kind == ${kinds.scope} ? smoothstep(5.0,6.0,q.y) * (1.0-smoothstep(28.0,29.0,q.y)) : 1.0;
      float ridge = cos(phase) * (1.0 - smoothstep(0.9, 3.0, fwidth(phase)));
      relief = band * (0.41 * ridge - 0.18);
      if (kind == ${kinds.scope}) {
        relief -= 0.61 * (1.0 - smoothstep(0.45, 1.1, abs(q.y - 3.2)));
        float tick = (1.0 - smoothstep(0.18,0.52,abs(sin(phase / 6.0)))) * (1.0 - smoothstep(2.5,3.2,abs(q.y - 43.0)));
        base += vec3(0.29) * tick;
      }
    } else if (kind == ${kinds.receiver}) {
      float joint = abs(q.y + 12.4);
      relief = -0.62 * (1.0 - smoothstep(0.1, 0.6 + px, joint));
      base *= 0.70 + 0.30 * smoothstep(0.0, 4.0, joint);
      base *= 1.0 - 0.33 * smoothstep(14.5, 24.5, q.y);
    } else if (kind == ${kinds.well}) {
      // Pressed recess on the magazine well, above the reinforced lip.
      vec2 panel = abs(q - vec2(-28.0,-39.0)) - vec2(17.0,10.5);
      float d = length(max(panel,0.0)) + min(0.0,max(panel.x,panel.y)) - 3.0;
      float inset = 1.0 - smoothstep(-1.0,1.0,d);
      base *= 1.0 - 0.13 * inset;
      height -= 0.00065 * inset;
      base *= 0.60 + 0.40 * smoothstep(0.0, 7.0, abs(q.y + 14.0));
      relief = -0.38 * (1.0 - smoothstep(0.2, 1.35, abs(q.y + 62.0)));
    } else if (kind == ${kinds.grip}) {
      vec2 check = vec2(uv.x + uv.y, uv.y - uv.x);
      vec2 diamonds = abs(fract(check / 3.1) - 0.5);
      relief = (0.38 - 1.25 * max(diamonds.x, diamonds.y)) * (1.0 - smoothstep(0.55, 1.6, px));
    } else if (kind == ${kinds.slide}) {
      float bottom = abs(q.y - 1.1);
      relief = -0.53 * (1.0 - smoothstep(0.0, 0.45 + px, bottom));
    } else if (kind == ${kinds.barrel}) {
      relief = 0.13 * sin(uv.x * 6.0) * (1.0 - smoothstep(0.24, 0.75, px));
    } else if (kind == ${kinds.guard}) {
      vec2 pocket = vec2(max(0.0, abs(fract(q.x) - 0.5) - 0.235) * 38.0, q.y);
      float d = length(pocket) - 2.8;
      float recess = 1.0 - smoothstep(-0.6, 0.3 + px, d);
      float lip = 1.0 - smoothstep(0.0, 0.5 + px, abs(d - 0.55));
      relief = -0.93 * recess + 0.18 * lip;
      metal *= 1.0 - recess;
      base += 0.046 * lip * wear;
    } else if (kind == ${kinds.can}) {
      float cut = min(abs(q.y - 16.0),abs(q.y - 21.0));
      relief = -0.7 * (1.0 - smoothstep(0.3,1.2,cut));
      relief += 0.14 * cos(q.y * 3.1) * (1.0 - smoothstep(4.0,12.0,q.y));
    }
    height += 0.00052 * relief;
    base *= max(0.05, 1.0 + relief);
    rough = clamp(rough, 0.23, 0.98);
  }
`;
