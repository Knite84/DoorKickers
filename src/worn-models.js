// The two pairs of goggles, as data like the tools (src/tool-models.js). They are only seen on
// the loadout bench, lying on their backs with the lenses up, so there are no hands for them.
// Millimetres, front towards -z. No makers' names or logos.
import { mats, tint, block, rod, limb, curve } from './weapon-parts.js';

const { black, gunmetal, rubber, hole, steel } = mats;
const strap = tint(0x4b4f3c, 'fabric'), shell = tint(0x4a4d43, 'polymer'), green = tint(0x1f4a35, 'glass'), amber = tint(0x5a2f1c, 'glass');
const both = make => [-1, 1].flatMap(make);
// The head strap, laid out flat above the goggles.
const headStrap = (x, y) => limb(curve([[-x, y, 10], [-x - 12, y + 42, 14], [-x * 0.62, y + 92, 14], [0, y + 104, 14], [x * 0.62, y + 92, 14], [x + 12, y + 42, 14], [x, y, 10]].map(([a, b, c]) => [a, b, c, 9, 1.8]), 5), strap, { side: [0, 1, 0], sides: 8, flat: true });

export const wornModels = {
  // Two image tubes on a hinged bridge: about 105 mm long and 115 mm wide.
  nightvision: { parts: [
    ...both(s => [
      rod(-34, 40, 19, black, { x: s * 33, sides: 28 }), rod(-52, -34, 22.5, gunmetal, { x: s * 33, sides: 28 }), rod(-54, -52, 20, hole, { x: s * 33, sides: 28 }),
      rod(-55, -54, 17, green, { x: s * 33, sides: 28 }), rod(-20, -12, 20.5, gunmetal, { x: s * 33, sides: 28 }), rod(40, 54, 21, rubber, { x: s * 33, sides: 28 }),
      block([s * 14, 14, 4], [22, 9, 30], black),
    ]),
    block([0, 18, 4], [26, 18, 40], shell), block([0, 32, 6], [17, 18, 22], gunmetal), rod(-20, -15, 5, steel, { y: 18 }), headStrap(44, 26),
  ] },
  // One wide housing with a single thermal lens and a side battery.
  thermal: { parts: [
    block([0, 0, 6], [112, 54, 52], shell, { bevel: 6 }), block([0, 0, -22], [66, 48, 14], black, { bevel: 3 }),
    rod(-46, -26, 21, gunmetal, { sides: 30 }), rod(-48, -46, 18.5, hole, { sides: 30 }), rod(-49, -48, 16, amber, { sides: 30 }),
    rod(-34, -28, 6.5, hole, { x: -43, y: 12 }), block([47, -6, -20], [15, 30, 10], black, { bevel: 2 }), ...both(s => rod(-23, -20, 2.4, steel, { x: s * 49, y: 20 })),
    rod(32, 44, 24, rubber, { x: -29, sides: 24 }), rod(32, 44, 24, rubber, { x: 29, sides: 24 }), headStrap(50, 22),
  ] },
};
