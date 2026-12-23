// Coordinates follow the sweep, so seams and reinforcement stay attached
// through wrist rotation, finger extension and the two mirrored grips.
export const panelKinds = { finger: 1, thumb: 2, palm: 3, wrist: 4, strap: 5, cuff: 6, sleeve: 7 };

export const gloveShader = /* glsl */ `
  uniform sampler2D gloveCloth;
  uniform sampler2D gloveLeather;

  // A recessed join, a raised edge and a row of interrupted thread.
  float sewn(float d, float along, float px) {
    float edge = abs(d);
    float groove = 1.0 - smoothstep(0.2, 0.75 + px, edge);
    float lip = 1.0 - smoothstep(0.0, 0.65 + px, abs(edge - 1.0));
    float thread = 1.0 - smoothstep(0.13, 0.4 + px, abs(edge - 2.1));
    float stitch = smoothstep(-0.62, 0.18, sin(along * 1.9));
    return 1.0 - 0.62 * groove + 0.23 * lip + 0.65 * thread * stitch / (1.0 + px);
  }

  // Convert height (metres) to a perturbed view-space normal. This uses the
  // deformed surface, so highlights follow a joint without stored tangents.
  vec3 gloveNormal(vec3 position, vec3 n, float height) {
    vec3 dx = dFdx(position), dy = dFdy(position);
    vec3 a = cross(dy, n), b = cross(n, dx);
    float det = dot(dx, a);
    vec3 slope = (a * dFdx(height) + b * dFdy(height)) * sign(det) / max(abs(det), 1e-10);
    return normalize(n - slope / max(1.0, length(slope) * 2.0));
  }

  vec3 gloveSurface(vec4 panel, float grain, out float rough, out float height) {
    float kind = panel.z, t = panel.x * 6.2831853, across = cos(t);
    float radius = kind < 1.5 ? 10.0 : kind < 2.5 ? 13.0 : kind < 5.5 ? 30.0 : 39.0;
    float lengthMM = kind < 1.5 ? 93.0 : kind < 3.5 ? 86.0 : kind < 5.5 ? 40.0 : 25.0;
    float x = radius * t, y = kind > 6.5 ? panel.y : panel.y * lengthMM;
    float px = clamp(0.48 * max(fwidth(x), fwidth(y)), 0.05, 2.0);
    vec2 uv = vec2(x, y);
    vec4 textile = texture2D(gloveCloth, uv / 21.0);
    vec4 hide = texture2D(gloveLeather, uv / 26.0);
    float seam = 1.0, crease = 0.0, wear = 0.0;
    float shade = 1.0;
    shade *= 1.0 + 0.54 * grain;
    float leather = 0.0;
    if (kind < 2.5) {
      bool thumb = kind > 1.5;
      // Reinforced fingertips and a leather gusset along each side.
      float side = (abs(across) - 0.80) * radius;
      float cap = y - (thumb ? 68.0 : 76.0) + 3.8 * sin(t);
      float base = (thumb ? 28.0 : 8.0) - y + 3.5 * sin(t);
      float joinD = max(max(cap, base), side);
      leather = smoothstep(-px, px, joinD);
      seam = sewn(joinD, max(base, cap) > side ? x : y, px);
      // Shallow, irregular compression wrinkles over the two flex zones.
      float fold = y + 1.8 * sin(t + y * 0.2) + grain * 1.8;
      float hinge = min(abs(fold - (thumb ? 47.0 : 39.0)), abs(fold - 63.0));
      crease = (1.0 - smoothstep(0.0, 7.5, hinge)) * (0.5 + 0.5 * cos(fold * 1.45));
      wear = smoothstep(0.0, 12.0, cap) * (0.7 + 0.3 * sin(t));
      shade *= 1.0 - 0.33 * crease;
      // Contact between neighbouring fingers and where they leave the palm.
      float neighbour = across > 0.0 ? step(0.5, panel.w) : step(panel.w, 2.5);
      if (!thumb) shade *= 1.0 - 0.53 * neighbour * pow(abs(across), 6.0);
      shade *= 0.75 + 0.25 * smoothstep(3.0, 18.0, y);
      if (thumb) {
        // Bias-cut reinforcement sewn round the thumb web.
        float binding = y - 8.0 - 1.7 * sin(t);
        seam *= sewn(binding, x, px);
        shade *= 0.8 + 0.2 * smoothstep(0.0, 7.0, binding);
      }
      shade *= 1.0 - 0.29 * smoothstep(88.0, 93.0, y);
    } else if (kind < 3.5) {
      // Curved palm overlay and V-shaped reinforcement at the wrist.
      float heel = y - 57.0 + 15.0 * across + 6.0 * abs(across);
      float side = 30.0 * (abs(across) - 0.78) + 4.0 * sin(y * 0.077);
      leather = smoothstep(-px, px, max(side, heel));
      seam = sewn(max(side, heel), side > heel ? y : x, px);
      leather = max(leather, smoothstep(0.0, 0.85, panel.w));
      shade *= 0.7 + 0.3 * smoothstep(0.0, 15.0, y) * (1.0 - smoothstep(67.0, 83.0, y));
      shade *= 1.0 + 0.085 * sin(x * 0.36 + sin(y * 0.09)) * (1.0 - leather);
    } else if (kind < 4.5) {
      shade *= 0.22;
    } else if (kind < 6.5) {
      bool strap = kind < 5.5;
      float edge = min(y - 4.0, lengthMM - y - (strap ? 8.0 : 4.0));
      seam = sewn(edge, x, px) * mix(0.55, 1.0, smoothstep(-3.0, 1.0, edge));
      if (strap) {
        float tab = max(30.0 * (abs(across) - 0.61), abs(y - 18.0) - 10.0);
        seam *= sewn(tab, x + y, px) * mix(0.55, 1.15, smoothstep(-px, px, tab));
        shade *= 1.0 + 0.14 * sin(y * 3.3) * (1.0 - smoothstep(0.25, 1.1, px));
      }
    } else {
      // Ripstop grid, sleeve seam and compression folds above the cuff.
      seam = sewn(39.0 * (abs(across) - 0.82), y, px);
      vec2 cell = abs(fract(vec2(x, y) / 5.5) - 0.5);
      shade *= 1.0 - 0.13 * smoothstep(0.36, 0.5, max(cell.x, cell.y)) * (1.0 - 0.5 * px);
      float fold = sin(y * 0.121 + sin(t + 0.6) * 2.2);
      shade *= (0.48 + 0.52 * smoothstep(5.0, 19.0, y)) * (0.94 + 0.13 * fold);
    }
    vec4 surface = mix(textile, hide, leather);
    rough = clamp(surface.b - 0.1 * wear + 0.09 * crease, 0.38, 1.0);
    height = (surface.r - 0.5) * 0.00029 + (seam - 1.0) * 0.00052
      - 0.00032 * crease + 0.00025 * leather;
    shade *= seam * surface.g * (1.22 + (surface.a - 0.5) * 0.52);
    vec3 dye = mix(vec3(1.0), vec3(0.255, 0.29, 0.33), leather);
    return shade * dye * (1.0 + wear * 0.28);
  }
`;
