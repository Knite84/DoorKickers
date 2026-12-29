import { damageWall, rayBox } from './destruction.js';
import { ammoTypes, equippedWeapon, gunFor } from './kit.js';
import { alertGuards, damageCaptive, damageGuard, damageMate, shatterWindow } from './combat.js';
import { damageDoor } from './doors.js';
import { rayDoor } from './door-swing.js';
import { elevation, windowCenter, windowSize, propBox, propsOf, decorBox } from './world.js';
import { damageProp, damageDecor } from './furniture-damage.js';
import { pushProp } from './furniture-tip.js';
import { crossing } from './furniture-makeup.js';
import { fixedCosts, keptDamage, wallCost } from './materials.js';
import { hitGuard } from './npc-body.js';
import { roomLights } from './lighting.js';
import { armorOf, projectileFor, throughArmor, tuning } from './ballistics.js';
export const MAGAZINE = 30;
// .50 BMG against masonry walls (owner, 2026-11-13): each hit takes this many times the normal
// wall damage off a 10-point masonry piece (three hits break one), and the round carries on
// through at the masonry cost in materials.js. Floors and stairs still stop it; other rounds still stop at masonry.
export const masonryBreak = 3.5;
export function reload(state) {
  if (state.rifleStrike && state.elapsed < state.meleeUntil) return false;
  const weapon = equippedWeapon(state);
  if (!weapon || state.status !== 'active' || state.reloadUntil > state.elapsed || state.ammo === weapon.magazine) return false;
  state.reloadUntil = state.elapsed + weapon.reload;
  return true;
}
export function finishReload(state) {
  if (state.reloadUntil && state.elapsed >= state.reloadUntil) {
    state.ammo = equippedWeapon(state).magazine;
    state.inventory.magazines[state.inventory.equipped] = state.ammo; state.reloadUntil = 0;
  }
}
// Metres a line travels inside a wall piece's box.
function pathInside(origin, direction, { center, size }) {
  let near = 0, far = Infinity;
  for (let axis = 0; axis < 3; axis++) {
    if (Math.abs(direction[axis]) < 1e-8) continue;
    const a = (center[axis] - size[axis] / 2 - origin[axis]) / direction[axis], b = (center[axis] + size[axis] / 2 - origin[axis]) / direction[axis];
    near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b));
  }
  return Math.max(0, far - near);
}
function traceShot(state, map, rules, gun, origin, direction, damage, wallPower, penetration, round, shooter) {
  const doorPower = wallPower;
  // Shotguns break furniture quicker than rifles and pistols; the multipliers are in furniture.js.
  const source = gun.id === 'shotgun' ? 'shotgun' : 'bullet';
  const hits = [];
  function consider(center, size, kind, object, zone) {
    const d = rayBox(origin, direction, center, size, 80);
    if (d !== null) hits.push({ distance: d, kind, object, zone });
  }
  roomLights(map).forEach((fixture, i) => { if (!state.destroyedLights?.[i]) consider(fixture.position, fixture.size ?? [.46, .07, .46], 'light', i); });
  for (const piece of state.wallPieces) if (piece.hp > 0) consider(piece.center, piece.size, 'wall', piece);
  // A door is in the way wherever its leaf is: across the doorway, or standing open.
  map.doors.forEach((_, i) => { const d = rayDoor(state, map, i, origin, direction, 80); if (d !== null) hits.push({ distance: d, kind: 'door', object: i }); });
  (map.windows ?? []).forEach((window, i) => { if (state.windowHealth[i] > 0) consider(windowCenter(window), windowSize(window), 'glass', i); });
  // Furniture is traced through the parts it is drawn from, so a shot between table legs meets nothing.
  propsOf(state, map).forEach((prop, index) => {
    const through = propBox(state, map, index) && crossing(prop, origin, direction);
    if (through) hits.push({ distance: through.enter, kind: 'prop', object: index, through });
  });
  (map.decor ?? []).forEach((_, index) => { const box = decorBox(state, map, index); if (box) consider(box.center, box.size, 'decor', index); });
  for (const guard of state.guards) if (guard.health > 0) {
    const hit = hitGuard(guard, origin, direction);
    if (hit) hits.push({ ...hit, kind: 'guard', object: guard });
  }
  // Your teammate holds fire with the captive in the way; a wild shot must not cost you the mission.
  if (state.captive?.health > 0 && !(shooter && shooter === state.mate)) {
    const hit = hitGuard(state.captive, origin, direction);
    // Someone pressed against you is beside the gun, not in front of it.
    if (hit && hit.distance > 0.3) hits.push({ ...hit, kind: 'captive', object: state.captive });
  }
  if (state.mate?.health > 0 && shooter !== state.mate) {
    const hit = hitGuard(state.mate, origin, direction);
    if (hit && hit.distance > 0.3) hits.push({ ...hit, kind: 'mate', object: state.mate });
  }
  if (direction[1] < 0) hits.push({ distance: origin[1] / -direction[1], kind: 'ground' });
  // The neighborhood's ground, closed houses and trees stop everything.
  const met = map.outside?.ray(origin, direction);
  if (met) hits.push({ distance: met.distance, kind: 'ground', met });
  hits.sort((a, b) => a.distance - b.distance);
  let last = { distance: 80, kind: 'miss' }, removed = [], killed = false, guardHit = false, captiveHit = false, mateHit = false, headshot = false, doorDestroyed = false, doorHit = null;
  const hitGuards = new Set(), drywallImpacts = new Set();
  const impacts = [];
  // Drawn-only data for impact effects (src/impacts.js): decor the shot passed through.
  const softHits = [];
  let stopped = false, push = round.push;
  // A round that stops in a body gives it all its push; one that carries on, only what it lost.
  const given = resistance => push * (resistance >= penetration ? 1 : 1 - keptDamage(penetration, resistance));
  for (const hit of hits) {
    if (hit.kind === 'decor') {
      // Drawn-only TVs, mirrors and rugs take damage but never stop a shot.
      if (rules.destructibleFurniture !== false) damageDecor(state, map, rules, hit.object, source, damage, origin.map((v, i) => v + direction[i] * hit.distance));
      softHits.push({ kind: 'decor', index: hit.object, distance: hit.distance, position: origin.map((v, i) => v + direction[i] * hit.distance), soft: true });
      continue;
    }
    if (hit.distance > 80 || hit.kind === 'wall' && hit.object.hp <= 0 || hit.kind === 'door' && state.doorHealth[hit.object] <= 0 || hit.kind === 'guard' && (hit.object.health <= 0 || hitGuards.has(hit.object))) continue;
    if (hit.kind === 'wall' && hit.object.material === 'drywall') {
      const key = `${hit.object.wall}:${Math.round(hit.distance * 1e7)}`;
      if (drywallImpacts.has(key)) continue;
      drywallImpacts.add(key);
    }
    // Furniture the round carries on through is not where it ended up.
    if (hit.kind !== 'prop' || hit.through.cost >= penetration) last = hit;
    const position = origin.map((v, i) => v + direction[i] * hit.distance);
    impacts.push({ position, material: hit.kind === 'door' ? 'timber' : hit.object?.material, kind: ['captive', 'mate'].includes(hit.kind) ? 'guard' : hit.kind, zone: hit.zone, wall: hit.kind === 'wall' ? hit.object.wall : null, damage, penetration,
      // For drawing only: which piece or object was hit, and how far along the ray.
      piece: hit.kind === 'wall' ? hit.object.id : undefined, index: typeof hit.object === 'number' ? hit.object : undefined, distance: hit.distance, first: hit.through?.first, last: hit.through?.last, met: hit.met, place: hit.kind === 'prop' ? propsOf(state, map)[hit.object].position : undefined });
    let resistance = Infinity;
    if (hit.kind === 'prop') {
      damageProp(state, map, rules, hit.object, source, damage, position);
      // A chair or stool hit hard enough tips over (src/furniture-tip.js).
      pushProp(state, map, rules, hit.object, direction, gun.config?.ammoType === 'slug' ? 'slug' : source === 'shotgun' ? 'pellet' : gun.weapon?.push ?? 'bullet');
      resistance = hit.through.cost;
    }
    if (hit.kind === 'wall' && rules.destructibleWalls) {
      hit.path = pathInside(origin, direction, hit.object);
      const heavy = !!gun.weapon?.breaksMasonry && hit.object.material === 'masonry' && !hit.object.floor && !hit.object.stair;
      if (heavy) removed.push(...damageWall(state.wallPieces, hit.object, wallPower * masonryBreak, 'heavy'));
      else removed.push(...damageWall(state.wallPieces, hit.object, wallPower, ['pistol', 'rifle', 'sniper', 'dmr', 'smg', 'lmg'].includes(gun.id) ? 'precise' : 'impact'));
      resistance = heavy ? fixedCosts.masonry : wallCost(hit.object, hit.path);
    }
    if (hit.kind === 'light') { (state.destroyedLights ??= [])[hit.object] = true; resistance = fixedCosts.glass; }
    if (hit.kind === 'glass') { shatterWindow(state, map, hit.object); resistance = fixedCosts.glass; }
    if (hit.kind === 'door') {
      doorHit = hit.object;
      if (rules.destructibleDoors) {
        doorDestroyed = damageDoor(state, map, hit.object, damage * doorPower, position) || doorDestroyed;
        resistance = fixedCosts.door;
      }
    }
    if (hit.kind === 'captive') {
      damageCaptive(state, hit.zone === 'head' ? hit.object.health : damage, { zone: hit.zone, joint: hit.joint, direction, position, origin, push: given(fixedCosts.body) });
      captiveHit = true; resistance = fixedCosts.body;
    }
    if (hit.kind === 'mate') { damageMate(state, hit.zone === 'head' ? hit.object.health : damage, { zone: hit.zone, joint: hit.joint, direction, position, origin, push: given(fixedCosts.body) }); mateHit = true; resistance = fixedCosts.body; }
    if (hit.kind === 'guard') {
      const level = armorOf(hit.object), behind = hit.behind;
      // An arm in front of the head or torso does not save them, unless armor behind it does.
      const { zone, joint } = behind && (behind.zone === 'head' || !throughArmor(level, hit.object.armorHits ?? 0, round, damage).stopped) ? behind : hit;
      headshot ||= zone === 'head';
      const torso = zone === 'chest' || zone === 'stomach', heavy = (torso || !!behind && zone === hit.zone) && damage >= tuning.heavy;   // or into armor behind the arm
      const effect = torso ? throughArmor(level, hit.object.armorHits ?? 0, round, damage) : { damage, stopped: false };
      if (torso) hit.object.armorHits = effect.left;
      let left = hit.object.health - (zone === 'head' ? hit.object.health : effect.damage);
      const bleeds = heavy && torso && !effect.stopped && !round.clean;
      if (bleeds) left = Math.min(left, tuning.clings);
      if (zone !== hit.zone && !hit.object.ragdoll) { const hurt = hit.object.injuries ??= {}; hurt[hit.zone] = (hurt[hit.zone] ?? 0) + 1; }
      // Graded wounds: a guard stays up until worn down. Without them any torso hit drops one,
      // unless armor stopped it.
      const standing = torso && rules.gradedWounds !== false && left > tuning.downAt, collapse = torso && rules.gradedWounds !== false && !standing;
      resistance = effect.stopped ? Infinity : fixedCosts.body;
      killed = damageGuard(state, hit.object, hit.object.health - left, { zone, joint, direction, position, origin, push: given(resistance), standing, collapse, bleeds, winded: heavy && !bleeds, protectedHit: effect.stopped && !collapse }) || killed;
      hitGuards.add(hit.object); guardHit = true;
    }
    if (penetration <= resistance) { stopped = true; break; }
    const kept = keptDamage(penetration, resistance);
    penetration -= resistance; damage *= kept; wallPower *= kept; push *= kept;
  }
  return { origin, position: origin.map((v, i) => v + direction[i] * last.distance), kind: captiveHit ? 'captive' : mateHit ? 'mate' : guardHit ? 'guard' : last.kind, material: last.kind === 'door' ? 'timber' : last.object?.material, removed, killed, headshot, doorDestroyed, doorHit, impacts, softHits, stopped };
}
export function fireWeapon(state, map, rules, origin, rawDirection) {
  if(state.playerCover&&!state.playerCover.peeking) return null;
  const weapon = equippedWeapon(state);
  if (!weapon || state.status !== 'active' || state.elapsed < state.nextShot || state.reloadUntil > state.elapsed || (!rules.unlimitedAmmo && state.ammo === 0)) return null;
  const length = Math.hypot(...rawDirection);
  if (length < 1e-8) return null;
  const direction = rawDirection.map(value => value / length);
  if (!rules.unlimitedAmmo) state.ammo--;
  state.inventory.magazines[state.inventory.equipped] = state.ammo;
  state.nextShot = state.elapsed + weapon.interval;
  return shootGun(state, map, rules, gunFor(state.inventory, state.inventory.equipped), origin, direction);
}
// One pull of the trigger, whoever pulls it. `gun` comes from gunFor in kit.js.
export function shootGun(state, map, rules, gun, origin, direction, shooter = null) {
  const { config, weapon, suppressed } = gun, ammo = ammoTypes[config.ammoType];
  if (!shooter) state.shots++;
  // Subsonic rounds lose damage and penetration; Blackout calibres, made for it, lose less.
  const subsonic = config.velocity === 'subsonic' ? weapon.subsonic ?? { damage: 0.8, penetration: 0.85 } : { damage: 1, penetration: 1 };
  const round = projectileFor(weapon, ammo, config.velocity === 'subsonic');
  const damage = round.damage * rules.weaponDamage / 50;
  const pellets = [];
  // Slugs replace the shotgun's pellets with one projectile (ammo.pellets).
  const pelletCount = ammo.pellets ?? weapon.pellets;
  for (let i = 0; i < pelletCount; i++) {
    const right = Math.hypot(direction[0], direction[2]) > 0.001 ? [-direction[2], 0, direction[0]] : [1, 0, 0];
    const rlen = Math.hypot(...right); right.forEach((_, index) => { right[index] /= rlen; });
    const up = [direction[1] * right[2], direction[2] * right[0] - direction[0] * right[2], -direction[1] * right[0]];
    const angle = i * 2.39996, spread = pelletCount > 1 ? weapon.spread * Math.sqrt(i / pelletCount) : 0;
    const ray = direction.map((v, axis) => v + right[axis] * Math.cos(angle) * spread + up[axis] * Math.sin(angle) * spread);
    const norm = Math.hypot(...ray); ray.forEach((_, axis) => { ray[axis] /= norm; });
    const penetration = weapon.penetration * ammo.penetration * subsonic.penetration;
    pellets.push(traceShot(state, map, rules, gun, origin, ray, damage, rules.wallDamage * ammo.wall, penetration, round, shooter));
  }
  const radius = (suppressed ? 6 : 18) * (config.velocity === 'subsonic' ? 0.5 : 1);
  alertGuards(state, rules, origin, radius, map);
  return { ...pellets[0], kind: pellets.some(p => p.kind === 'captive') ? 'captive' : pellets.some(p => p.kind === 'mate') ? 'mate' : pellets.some(p => p.kind === 'guard') ? 'guard' : pellets[0].kind, removed: pellets.flatMap(p => p.removed), killed: pellets.some(p => p.killed), headshot: pellets.some(p => p.headshot), doorDestroyed: pellets.some(p => p.doorDestroyed), doorHit: pellets.find(p => p.doorHit !== null)?.doorHit ?? null, pellets, suppressed };
}
