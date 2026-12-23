// Looking around on the spot, for guards at a post or searching a place: face one way, hold it,
// then step round to face another. Pure functions of time, tested in Node.
export const looking = {
  hold: [1.1, 2.3],   // seconds a look is held
  turn: 2.4,          // rad/s, about how fast someone steps round
  search: 2.5,        // how far to either side a guard searching a place looks, radians
  steps: 2.2,         // how much a radian of turning moves the feet (see `stride` in src/walking.js)
};
const fraction = seed => { const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
const shortest = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const ease = t => t * t * (3 - 2 * t);
// The n-th look: to one side and then the other, never the same twice running. The first is straight ahead.
const look = (n, arc, seed) => n <= 0 ? 0 : (n % 2 ? 1 : -1) * (fraction(seed) < 0.5 ? 1 : -1) * arc * (0.35 + 0.65 * fraction(seed + n * 3.7));
// How far someone has turned from where they first faced, `time` seconds after they stopped.
export function glance(time, arc, seed = 0) {
  let left = Math.max(0, time), at = 0;
  for (let n = 0; ; n++) {
    // The shorter way round, which for two looks over the shoulder is by the back.
    const by = shortest(look(n, arc, seed) - look(n - 1, arc, seed)), turning = Math.abs(by) / looking.turn + (n ? 0.15 : 0);
    if (left < turning) return at + by * ease(left / turning);
    at += by;
    left -= turning;
    const hold = looking.hold[0] + (looking.hold[1] - looking.hold[0]) * fraction(seed + n * 1.9 + 5);
    if (left < hold) return at;
    left -= hold;
  }
}
// Turn someone standing at a place. `since` is when they stopped and `base` the way they faced then.
export function lookAround(person, elapsed, { since, base, arc, seed = 0 }) {
  const heading = base + glance(elapsed - since, arc, seed), turned = Math.abs(heading - person.heading);
  if (turned > 1e-6 && turned < 1) person.stride = (person.stride ?? 0) + turned * looking.steps;   // the feet go with it
  person.heading = heading;
}
