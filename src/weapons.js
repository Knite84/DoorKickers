import { damageWall, rayBox } from './destruction.js';
import { ammoTypes, equippedWeapon, gunFor } from './kit.js';
import { alertGuards, damageCaptive, damageGuard, damageMate, shatterWindow } from './combat.js';
import { damageDoor } from './doors.js';
import { doorCenter, doorSize, elevation, windowCenter, windowSize, propBox, decorBox } from './world.js';
import { damageProp, damageDecor } from './furniture-damage.js';
import { pushProp } from './furniture-tip.js';
import { furnitureClass, durability } from './furniture.js';
import { hitGuard } from './npc-body.js';
import { roomLights } from './lighting.js';
import { armorOf, projectileFor, throughArmor, tuning } from './ballistics.js';
export const MAGAZINE = 30;
// Drywall is easy to cross; framing and bodies consume the same heavier budget.
const penetrationCosts = { drywall: 1, ceiling: 1, timber: 4, body: 4, door: 3, particleboard: 6, truss: 12, masonry: 8 };
// .50 BMG against masonry walls (owner, 2026-11-13): each hit takes this many times the normal
// wall damage off a 10-point masonry piece (three hits break one), and the round carries on
// through at the masonry cost above. Floors and stairs still stop it; other rounds still stop at masonry.
export const masonryBreak = 3.5;
export function reload(state) {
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
  map.doors.forEach((door, i) => { if (!state.doors[i]) consider(doorCenter(door), doorSize(door), 'door', i); });
  (map.windows ?? []).forEach((window, i) => { if (state.windowHealth[i] > 0) consider(windowCenter(window), windowSize(window), 'glass', i); });
  // Every intact piece takes damage from a shot that reaches it; soft pieces then let it through.
  map.props.forEach((prop, index) => { const box = propBox(state, map, index); if (box) consider(box.center, box.size, 'prop', index); });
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
  hits.sort((a, b) => a.distance - b.distance);
  let last = { distance: 80, kind: 'miss' }, removed = [], killed = false, guardHit = false, captiveHit = false, mateHit = false, headshot = false, doorDestroyed = false, doorHit = null;
  const hitGuards = new Set(), drywallImpacts = new Set();
  const impacts = [];
  // Drawn-only data for impact effects (src/impacts.js): soft furniture and decor the shot passed through.
  const softHits = [];
  let stopped = false;
  for (const hit of hits) {
    if (hit.kind === 'decor') {
      // Drawn-only TVs, mirrors and rugs take damage but never stop a shot.
      if (rules.destructibleFurniture !== false) damageDecor(state, map, rules, hit.object, source, damage, origin.map((v, i) => v + direction[i] * hit.distance));
      softHits.push({ kind: 'decor', index: hit.object, distance: hit.distance, position: origin.map((v, i) => v + direction[i] * hit.distance), soft: true });
      continue;
    }
    if (hit.kind === 'prop' && !durability.classes[furnitureClass(map.props[hit.object])].stopsBullets) {
      damageProp(state, map, rules, hit.object, source, damage, origin.map((v, i) => v + direction[i] * hit.distance));
      softHits.push({ kind: 'prop', index: hit.object, distance: hit.distance, position: origin.map((v, i) => v + direction[i] * hit.distance), soft: true });
      continue;
    }
    if (hit.distance > 80 || hit.kind === 'wall' && hit.object.hp <= 0 || hit.kind === 'door' && state.doors[hit.object] || hit.kind === 'guard' && (hit.object.health <= 0 || hitGuards.has(hit.object))) continue;
    if (hit.kind === 'wall' && hit.object.material === 'drywall') {
      const key = `${hit.object.wall}:${Math.round(hit.distance * 1e7)}`;
      if (drywallImpacts.has(key)) continue;
      drywallImpacts.add(key);
    }
    last = hit;
    const position = origin.map((v, i) => v + direction[i] * hit.distance);
    impacts.push({ position, material: hit.kind === 'door' ? 'timber' : hit.object?.material, kind: ['captive', 'mate'].includes(hit.kind) ? 'guard' : hit.kind, zone: hit.zone, wall: hit.kind === 'wall' ? hit.object.wall : null, damage, penetration,
      // For drawing only: which piece or object was hit, and how far along the ray.
      piece: hit.kind === 'wall' ? hit.object.id : undefined, index: typeof hit.object === 'number' ? hit.object : undefined, distance: hit.distance });
    let resistance = Infinity;
    if (hit.kind === 'prop') {
      damageProp(state, map, rules, hit.object, source, damage, position);
      // A chair or stool hit hard enough tips over (src/furniture-tip.js).
      pushProp(state, map, rules, hit.object, direction, gun.config?.ammoType === 'slug' ? 'slug' : source === 'shotgun' ? 'pellet' : gun.weapon?.push ?? 'bullet');
      resistance = durability.classes[furnitureClass(map.props[hit.object])].bulletCost ?? Infinity;
    }
    if (hit.kind === 'wall' && rules.destructibleWalls) {
      const heavy = !!gun.weapon?.breaksMasonry && hit.object.material === 'masonry' && !hit.object.floor && !hit.object.stair;
      if (heavy) removed.push(...damageWall(state.wallPieces, hit.object, wallPower * masonryBreak, 'heavy'));
      else removed.push(...damageWall(state.wallPieces, hit.object, wallPower, ['pistol', 'rifle', 'sniper', 'dmr', 'smg', 'lmg'].includes(gun.id) ? 'precise' : 'impact'));
      resistance = heavy ? penetrationCosts.masonry : hit.object.material === 'masonry' ? Infinity : penetrationCosts[hit.object.material] ?? Infinity;
    }
    if (hit.kind === 'light') { (state.destroyedLights ??= [])[hit.object] = true; resistance = 0.1; }
    if (hit.kind === 'glass') { shatterWindow(state, map, hit.object); resistance = 0.1; }
    if (hit.kind === 'door') {
      doorHit = hit.object;
      if (rules.destructibleDoors) {
        doorDestroyed = damageDoor(state, map, hit.object, damage * doorPower, position) || doorDestroyed;
        resistance = penetrationCosts.door;
      }
    }
    if (hit.kind === 'captive') {
      damageCaptive(state, hit.zone === 'head' ? hit.object.health : damage, { zone: hit.zone, joint: hit.joint, direction, position, origin });
      captiveHit = true; resistance = penetrationCosts.body;
    }
    if (hit.kind === 'mate') { damageMate(state, hit.zone === 'head' ? hit.object.health : damage, { zone: hit.zone, joint: hit.joint, direction, position, origin }); mateHit = true; resistance = penetrationCosts.body; }
    if (hit.kind === 'guard') {
      headshot ||= hit.zone === 'head';
      const torso = hit.zone === 'chest' || hit.zone === 'stomach', level = armorOf(hit.object);
      const effect = torso ? throughArmor(level, hit.object.armorHits ?? 0, round, damage) : { damage, stopped: false };
      if (torso) hit.object.armorHits = effect.left;
      const left = hit.object.health - (hit.zone === 'head' ? hit.object.health : effect.damage);
      // Graded wounds: a guard stays up until worn down. Without them any torso hit drops one,
      // unless armor stopped it.
      const standing = torso && rules.gradedWounds !== false && left > tuning.downAt, collapse = torso && rules.gradedWounds !== false && !standing;
      killed = damageGuard(state, hit.object, hit.object.health - left, { zone: hit.zone, joint: hit.joint, direction, position, origin, standing, collapse, protectedHit: effect.stopped && !collapse }) || killed;
      hitGuards.add(hit.object); guardHit = true; resistance = effect.stopped ? Infinity : penetrationCosts.body;
    }
    if (penetration <= resistance) { stopped = true; break; }
    penetration -= resistance; damage *= 0.8; wallPower *= 0.8;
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
