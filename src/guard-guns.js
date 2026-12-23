// What the guards carry: a pistol fired one round at a time, or a submachine gun fired in
// short bursts. `src/guard-weapon.js` keeps the rounds, reloads and jams.
import { seededRandom } from './guard-traits.js';

// `burst` is how many rounds one press of the trigger sends, `cycle` the time between them and
// `pause` the time from the last one to the next burst. A round's `damage` is a share of the
// "Incoming damage" rule, and each round of a burst after the first lands `climb` wider (radians).
// A burst is lighter per round, so that both guns are about as deadly over a few seconds.
export const guardGuns = {
  pistol: { name: 'pistol', magazine: 12, burst: [1, 1], cycle: 0, pause: 0.8, hurtPause: 1.8, damage: 1, climb: 0, jam: 1, sound: 'guard' },
  smg: { name: 'submachine gun', magazine: 30, burst: [2, 4], cycle: 0.09, pause: 1.15, hurtPause: 2.2, damage: 0.6, climb: 0.014, jam: 0.4, sound: 'smg' },
};
// With mixed guns: how likely a guard in armor, and one without, is to carry a submachine gun.
export const smgShare = { armored: 0.6, plain: 0.3 };

export const gunOf = guard => guardGuns[guard.gun] ?? guardGuns.pistol;

// Which gun guard `index` carries. It has its own stream of chances, so it changes nothing else
// about a mission; the plain fixed patrols (no seed) keep their pistols unless told otherwise.
export function assignGun(rules, missionSeed, index, armored) {
  if (rules.guardGuns === 'smgs') return 'smg';
  if (rules.guardGuns === 'pistols' || !missionSeed) return 'pistol';
  return seededRandom(missionSeed * 6151 + index * 389 + 71)() < (armored ? smgShare.armored : smgShare.plain) ? 'smg' : 'pistol';
}

// Called when a round leaves the barrel at `now`. Returns which round of its burst it was (0 is
// the first) and sets when the next may follow. `slowest` is the least time between bursts.
export function pullTrigger(guard, now, random, slowest = 0) {
  const gun = gunOf(guard), hurt = guard.injuries?.leftArm || guard.injuries?.rightArm, running = guard.burst && now < guard.burst.ends ? guard.burst : null;
  const [least, most] = gun.burst, burst = running ?? { round: 0, of: most > least ? least + Math.floor(random() * ((hurt ? least : most) - least + 1)) : least };
  const round = burst.round++;
  if (burst.round < burst.of) { guard.nextShot = now + gun.cycle; burst.ends = now + gun.cycle + 0.4; guard.burst = burst; }
  else { guard.nextShot = now + Math.max(slowest, hurt ? gun.hurtPause : gun.pause); guard.burst = null; }
  return round;
}
