// How quickly a guard who can see the player works out what they are looking at.
// guard-ai.js multiplies a guard's suspicion gain by `recognition`. The rule `closeNotice`
// sets how much being near matters: 0 is the older behaviour, where distance made no
// difference and guards could be walked through unnoticed. "Suspicion gain" scales it all.
export const noticing = {
  near: 5,        // metres: from here outward, suspicion grows at the plain rate
  closest: 25,    // the most that being close can speed it up
  searching: 1.5, // a guard already looking for someone recognises them this much faster
  touch: 0.5,     // metres: a guard feels someone this close, even behind them (the knife reaches further)
};

const strength = rules => rules.closeNotice ?? 0;
// At strength 1, half the distance is twice as fast; at 2 it is four times as fast.
export const closeness = (distance, rules) => Math.min(noticing.closest, Math.max(1, (noticing.near / Math.max(distance, 0.01)) ** strength(rules)));
const looking = guard => ['investigate', 'search', 'gather', 'pursue', 'return', 'hold'].includes(guard.mode);
export const recognition = (guard, distance, rules) => closeness(distance, rules) * (strength(rules) > 0 && looking(guard) ? noticing.searching : 1);
export const bumped = (distance, heightGap, rules) => strength(rules) > 0 && rules.awareness > 0 && distance < noticing.touch && Math.abs(heightGap) < 0.6;
