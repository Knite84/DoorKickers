// Seconds on the mission clock. The two attacks share the existing recovery
// window. Pick once on press so a moving target cannot change the animation.
export const strikeDuration = .65;
export const strikeReach = 1.6;
export function rifleStrike(at, distance) {
  const jab = distance != null && distance > 1.12;
  return { at, style: jab ? 'jab' : 'stock', contact: at + (jab ? .17 : .245), pending: true };
}

// Time, camera-space receiver position, pitch/yaw/roll (yaw first). The muzzle
// travels up and left while the right hand drives the butt past the centre.
// The return takes a lower path than the wind-up.
const stock = [
  [0,      .15,-.175,-.42,  .03, .16,-.14],
  [.075,   .16,-.154,-.36,  .40, .49,-.32],
  [.145,   .065,-.10,-.39,  .60,1.31,-.48],
  [.205,  -.13, .025,-.478, .435,1.91,-.33],
  [.245,  -.26, .098,-.56,  .34,2.34,-.16],
  [.28,   -.246,.071,-.53,  .34,2.28,-.18],
  [.375,  -.105,-.11,-.44,  .33,1.66,-.38],
  [.505,   .107,-.214,-.39, .17, .61,-.26],
  [.59,    .157,-.19,-.411, .01, .20,-.15],
  [.65,    .15,-.175,-.42,  .03, .16,-.14],
];
const jab = [
  [0,     .15,-.175,-.42,  .03,.16,-.14],
  [.075,  .13,-.151,-.345, .12,.22,-.26],
  [.17,   .039,-.061,-.70, .06,.09,-.10],
  [.202,  .046,-.067,-.678,.054,.09,-.115],
  [.32,   .118,-.16,-.465, .025,.15,-.21],
  [.44,   .155,-.19,-.39,  .01,.17,-.17],
  [.65,   .15,-.175,-.42,  .03,.16,-.14],
];

const smooth = t => t<=0 ? 0 : t>=1 ? 1 : t*t*(3-2*t);
export function applyRifleStrike(pose, action, now, model) {
  const t = now-action.at;
  if (t<=0 || t>=strikeDuration) return;
  const butt = action.style==='stock', keys = butt ? stock : jab;
  let i=0;
  while (keys[i+1][0]<t) i++;
  const a=keys[i], b=keys[i+1], prev=keys[i-1]??a, next=keys[i+2]??b;
  const dt=b[0]-a[0], u=(t-a[0])/dt;
  // Cubic tangents carry speed between poses. Stop at local extrema so
  // contact cannot overshoot the target or slide through the rebound.
  function tangent(l,m,r,k) {
    if ((r[k]-m[k])*(m[k]-l[k])<=0) return 0;
    return (r[k]-l[k])/(r[0]-l[0]);
  }
  function sample(k) {
    return a[k]+(b[k]-a[k])*smooth(u)+dt*u*(1-u)*
      ((1-u)*tangent(prev,a,b,k)-u*tangent(a,b,next,k));
  }
  const blend = smooth(t/.085)*smooth((strikeDuration-t)/.16);
  // The stock projects behind the receiver by the rifle length minus the
  // barrel. Align each model's leading end with the same point on screen.
  const correction = butt
    ? (model.length+model.muzzle[2]-.386)*.7*smooth((t-.14)/.10)*smooth((.4-t)/.12)
    : (model.muzzle[2]+.4543)*.09*smooth((t-.075)/.095)*smooth((.32-t)/.118);
  for (let k=0;k<3;k++) {
    const target = sample(k+1) - (k===0 ? correction : 0);
    pose.position[k] += (target-pose.position[k])*blend;
    pose.rotation[k] += (sample(k+4)-pose.rotation[k])*blend;
  }
  pose.order = 'YXZ';
  pose.armBlend = blend;
  pose.parts.trigger = 0;
}
