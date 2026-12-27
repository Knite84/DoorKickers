// How a guard leans out of cover. Nothing slides: the outer foot steps out, the hips follow
// it, and the back, neck and head tip over the same way in one gentle curve, while the inner
// foot stays about where it was with its heel coming up. Nothing turns about the spine.
//
// `guard.lean` is where the head ends up beside where it would be standing straight, in metres
// on the ground. `guard.out` is how far along the movement is, 0 to 1; a pose without it
// is all the way out. The body, what can be hit and what the guard sees all read both.
export const leaning = {
  out: 0.34, back: 0.3, crouch: 0.28, raise: 0.18,   // seconds
  tips: [0.34, 0.5, 0.32],   // how far the belly, the chest and the neck tip at `full`, in radians
  full: 0.8, heel: 0.07, drag: 0.4,   // hips further out than `drag` pull the inner foot along on its toe
  past: 0.1, stay: 1.05,   // how far beyond the first clear view they lean, so the chest shows too, and for how long
  steady: 0.9,   // no shooting before this much of the movement is done
};
const spine = [0.3, 0.25, 0.22], hip = 0.87, ankle = 0.12, leg = 0.755;   // from restJoints in npc-body.js
const ease = t => t * t * (3 - 2 * t);

// The lean as it is now, or null for a guard who stands straight.
export function leanNow(guard) {
  const [x, z] = guard.lean ?? [0, 0], far = Math.hypot(x, z), out = Math.max(0, Math.min(1, guard.out ?? 1));
  if (far < 1e-6 || out === 0) return null;
  const part = ease(out), size = Math.min(1, far / leaning.full) * part, tips = leaning.tips.map(tip => tip * size);
  const across = far * part, hips = across - spine.reduce((sum, bone, i) => sum + bone * Math.sin(tips[i]), 0);
  const heel = leaning.heel * size, trail = Math.max(0, hips - leaning.drag);
  // The inner leg reaches only so far, so the hips sink as they move away from it.
  const height = Math.sqrt(Math.max(0, leg ** 2 - (hips - trail) ** 2)) + ankle + heel;
  const sink = Math.max(0, hip - 0.46 * (guard.duck ?? 0) - height);
  const lost = sink + spine.reduce((sum, bone, i) => sum + bone * (1 - Math.cos(tips[i])), 0);
  // The foot is down before the weight is on it, and the last to come back.
  const stride = Math.min(1, out / 0.6);
  return { way: [x / far, z / far], part, across, tips, hips, sink, lost, heel, trail, step: (far * 0.66) * ease(stride), lift: Math.sin(Math.PI * stride) * 0.05 };
}

// Where the eyes are beside standing straight: [sideways x, down, sideways z].
export function leanOffset(guard) {
  const now = leanNow(guard);
  return now ? [now.way[0] * now.across, now.lost, now.way[1] * now.across] : [0, 0, 0];
}

// One step of getting down, coming out or going back in. `lean` is where to lean to, or null
// to straighten up. Returns true once there.
export function stepLean(guard, delta, lean = null, duck = 0) {
  const toward = (now, goal, time) => now + Math.max(-delta / time, Math.min(delta / time, goal - now));
  const near = (a, b) => Math.abs(a - b) < 1e-6;
  const wanted = lean && Math.hypot(...lean) > 1e-6 ? lean : null, leans = Math.hypot(...guard.lean ?? [0, 0]) > 1e-6;
  const same = wanted && (!leans || Math.hypot(guard.lean[0] - wanted[0], guard.lean[1] - wanted[1]) < 1e-6);
  if (wanted && !leans) { guard.lean = wanted; guard.out = 0; }
  // Asked for another side: straighten up first.
  if (leans || wanted) guard.out = toward(guard.out ?? 1, same ? 1 : 0, same ? leaning.out : leaning.back);
  if (!same && !(guard.out > 1e-6)) { guard.lean = [0, 0]; guard.out = 0; }
  guard.duck = toward(guard.duck ?? 0, duck, leaning.crouch);
  if (near(guard.duck, duck)) guard.duck = duck;
  return guard.duck === duck && (wanted ? same && near(guard.out, 1) : guard.out === 0);
}
