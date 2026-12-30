// The in-mission HUD: almost nothing while all is calm, and each part when it matters.
// What shows and for how long is decided in src/hud-model.js; this file only draws it.
import { alertState, bearingOffset, compassPoint, coverPrompt, createWatch, damageArrowOpacity, damageBearing, formatClock, headingDegrees, interactionPrompt, noticeMarks, noticeText, readingTime, sentence, shovePrompt, watchHud } from './hud-model.js';
import { equipmentCycle, equippedWeapon, items, slotItem, slotOrder, weaponKey, weapons, weaponSpec } from './kit.js';
import { challengeStatus, goalPoint, goalText, interactionTarget } from './objectives.js';
import { shoveTarget } from './shove.js';
import { holdWarning } from './arrest.js';
import { mateLine } from './teammate.js';
import { createPictures } from './hud-pictures.js';
import { createMinimap } from './minimap.js';

const TICKS = 30, MARKS = 4, RADIUS = 60;
const STRIP = 70;   // how far to each side the compass reaches, in degrees
const NUDGE = 3;    // seconds the hint to push something stays
const gaits = { walk: 'Walking', run: 'Running', creep: 'Creeping', crouch: 'Crouched' };
const alerts = ['No one suspects you', 'Someone is suspicious', 'They are searching', 'They are hunting you'];
const pictureSize = slot => slot === 'primary' || slot === 'alternate' ? [70, 26] : ['equipment', 'knife'].includes(slot) ? [40, 26] : [24, 26];
const arc = (() => { const half = 22 * Math.PI / 180, x = RADIUS * Math.sin(half), y = -RADIUS * Math.cos(half); return `M${-x} ${y}A${RADIUS} ${RADIUS} 0 0 1 ${x} ${y}`; })();
const esc = text => String(text).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

export const hudMarkup = `<div class="hud" id="hud">
  <svg id="hud-marks" class="hud-centre" width="1" height="1" aria-hidden="true">${`<g class="notice" hidden><path class="under" d="${arc}"/><path class="track" d="${arc}"/><path class="fill" d="${arc}" pathLength="100"/></g>`.repeat(MARKS)}</svg>
  <div id="damage-arrow" class="hud-centre" aria-hidden="true"><i></i></div>
  <div class="hud-top">
    <div id="compass" data-hud="compass" aria-hidden="true"></div>
    <div id="hud-goal" data-hud="goal"><strong id="objective"></strong><span id="challenges"></span></div>
    <div id="alert" data-hud="alert" data-level="0" role="status"><span></span><i class="hud-bar"><b></b></i></div>
  </div>
  <div class="hud-corner"><p id="guard-radio" hidden role="status" aria-live="polite"><span></span><q></q></p></div>
  <div id="hud-minimap" class="hud-minimap hud-plate" hidden role="group" aria-label="Minimap">
    <div class="minimap-map"><canvas id="minimap-canvas" width="360" height="360" aria-label="Local map, centered on your position"></canvas><b id="minimap-up"></b><span id="minimap-range"></span></div>
    <div class="minimap-caption"><span id="minimap-location"></span><strong id="minimap-goal"></strong></div>
  </div>
  <div class="hud-keys hud-plate" id="hud-keys" data-hud="keys"></div>
  <div class="hud-middle">
    <div id="detainment-banner" class="hud-plate" hidden role="status"><strong></strong><span></span><i class="hud-bar"><b></b></i></div>
    <div id="interaction-prompt" class="hud-plate" hidden role="status"></div>
    <button id="capture-mouse" class="hud-plate"></button>
  </div>
  <div class="hud-left">
    <div id="mate-panel" class="hud-plate" data-hud="mate"><strong id="mate-health"></strong><div><span id="mate-status" role="status"></span><div id="mate-keys"></div></div></div>
    <div id="health-panel" class="hud-plate" data-hud="health"><strong id="health"></strong><div><div id="health-meter" class="hud-bar" role="meter" aria-label="Your health" aria-valuemin="0" aria-valuemax="100"><b></b></div><div id="health-note"></div></div></div>
  </div>
  <div class="hud-right">
    <div id="kit-strip" class="hud-plate" data-hud="kit" aria-hidden="true">${slotOrder.map((slot, i) => `<div data-slot="${i + 1}"><img alt="" draggable="false"><span></span></div>`).join('')}</div>
    <div id="ammo-panel" class="hud-plate" data-hud="ammo"><span id="ammo-note"></span><div id="rounds" aria-hidden="true">${'<i></i>'.repeat(TICKS)}</div><strong id="ammo"></strong></div>
  </div>
  <div class="hud-bottom"><p id="message" class="hud-plate" role="status" aria-live="polite"></p></div>
  <div class="hud-bottom low"><div id="hints" aria-label="Main keys"></div></div>
</div>`;

export function createHud(root) {
  const $ = selector => root.querySelector(selector), pictures = createPictures();
  const minimap = createMinimap($('#minimap-canvas'));
  // Writes to the page only when something is different: this runs every frame.
  const drawn = new Map();
  function put(name, value, write) { if (drawn.get(name) !== value) { drawn.set(name, value); write(value); } }
  const text = (selector, value) => put(selector, value, v => { $(selector).textContent = v; });
  const html = (selector, value) => put(selector, value, v => { $(selector).innerHTML = v; });
  const hide = (selector, value) => put(`${selector} hidden`, !!value, v => { $(selector).hidden = v; });
  const mark = (selector, name, value) => put(`${selector} ${name}`, String(value), v => { $(selector).dataset[name] = v; });
  const fill = (selector, share) => put(`${selector} width`, `${Math.round(share * 1000) / 10}%`, v => { $(selector).style.width = v; });
  const prompt = parts => parts.map(({ key, label }) => `<span>${key ? `<kbd>${esc(key)}</kbd>` : ''}${esc(label)}</span>`).join('');

  const panels = [...root.querySelectorAll('[data-hud]')], notices = [...root.querySelectorAll('.notice')], ticks = [...$('#rounds').children];
  const compass = $('#compass'), points = [];
  for (let degrees = 0; degrees < 360; degrees += 15) {
    const element = document.createElement('span');
    element.className = degrees % 90 === 0 ? 'cardinal' : ''; element.textContent = degrees % 45 === 0 ? compassPoint(degrees) : '·';
    compass.append(element); points.push({ degrees, element });
  }
  const goalMark = Object.assign(document.createElement('span'), { className: 'goal' }); compass.append(goalMark);

  let watched = null, watch = null, seenFrom = null, notice = null, clock = 0, hintsLeft = 60;
  let keys = {}, hints = [], controls = [];

  function drawKit(state) {
    const { inventory } = state;
    slotOrder.forEach((slot, i) => {
      const box = $(`[data-slot="${i + 1}"]`), gun = slot === 'primary' || slot === 'alternate';
      // The equipment key shows the piece in your hands, or the one it would take out.
      const id = slot === 'equipment' && equipmentCycle.includes(inventory.equipped) ? inventory.equipped : slotItem(state, i + 1);
      const key = `slot${i}`, shown = id ?? (slot === 'equipment' ? equipmentCycle[0] : slot);
      if (id || !gun) pictures.show(box.firstElementChild, gun ? `gun:${weaponKey(inventory, id)}${inventory.weapons[id].suppressor ? '+' : ''}` : shown, ...pictureSize(slot));
      put(key, `${!!id}|${!!id && inventory.equipped === id}`, () => { box.dataset.have = String(!!id); box.dataset.inHand = String(!!id && inventory.equipped === id); });
      const count = !gun && id && items[id].max > 1 ? `×${inventory.items[id]}` : '';
      put(`${key} label`, `${keys[`weapon${i + 1}`]}|${count}`, () => { box.lastElementChild.innerHTML = `${esc(keys[`weapon${i + 1}`])}${count ? ` <b>${count}</b>` : ''}`; });
    });
  }

  function drawAmmo(state, rules, shows, magazine) {
    const id = state.inventory.equipped, gun = equippedWeapon(state), item = items[id], reloading = state.reloadUntil > state.elapsed;
    mark('#ammo-panel', 'low', shows.low);
    hide('#rounds', !gun || rules.unlimitedAmmo);
    if (gun) {
      text('#ammo', rules.unlimitedAmmo ? '∞' : String(state.ammo));
      // One tick a round, or a share of the magazine when it holds more than fit.
      const count = Math.min(TICKS, magazine), full = reloading ? 0 : Math.ceil(state.ammo / magazine * count);
      put('ticks', `${count}|${full}`, () => ticks.forEach((tick, i) => { tick.hidden = i >= count; tick.dataset.full = String(i < full); }));
      html('#ammo-note', reloading ? 'Reloading' : shows.low && state.ammo === 0 ? prompt([{ key: keys.reload, label: 'Reload' }]) : esc(gun.name));
    } else {
      text('#ammo', item && item.max > 1 ? String(state.inventory.items[id]) : '');
      html('#ammo-note', prompt([item ? { key: 'Left click', label: item.action } : { key: keys.holster, label: 'Draw your weapon' }]));
    }
  }

  // Marks round the crosshair, pointing at whoever is noticing you.
  function drawNotices(marks) {
    notices.forEach((group, i) => {
      const at = marks[i];
      put(`notice${i} hidden`, !at, v => group.toggleAttribute('hidden', v));
      if (!at) return;
      const share = Math.round(at.fill * 50) * 2;
      put(`notice${i} turn`, at.bearing, v => group.setAttribute('transform', `rotate(${v})`));
      put(`notice${i} opacity`, at.opacity.toFixed(2), v => { group.style.opacity = v; });
      put(`notice${i} sure`, String(at.sure), v => { group.dataset.sure = v; });
      put(`notice${i} fill`, share, v => { const path = group.lastElementChild; path.setAttribute('stroke-dasharray', `${v} 200`); path.setAttribute('stroke-dashoffset', String((v - 100) / 2)); });
    });
  }

  function drawCompass(state, map, heading, ahead, goal) {
    for (const { degrees, element } of points) {
      const off = ((degrees - heading + 540) % 360) - 180, out = Math.abs(off) > STRIP;
      if (element.hidden !== out) element.hidden = out;
      if (!out) element.style.left = `${50 + off / STRIP * 50}%`;
    }
    goalMark.hidden = !goal;
    if (!goal) return;
    // Off the strip, the mark waits at the end you should turn towards.
    const off = bearingOffset(state.player, ahead, goal.position);
    goalMark.style.left = `${50 + Math.max(-0.86, Math.min(0.86, off / STRIP)) * 50}%`;
  }

  // Furniture is everywhere, so the hint to push it shows for a moment as you walk up to it,
  // and never while guards are after you.
  let beside = null, besideSince = 0;
  function shoveHint(state, map) {
    const target = shoveTarget(state, map), piece = target?.kind === 'piece' ? target.index : null;
    if (piece !== beside) { beside = piece; besideSince = state.elapsed; }
    return state.elapsed - besideSince < NUDGE && alertState(state).level < 2 ? shovePrompt(target, keys.shove) : [];
  }

  function drawPrompt(view) {
    const { state, map, rules, busy } = view, holding = holdWarning(state, rules);
    const [who, advice] = holding.split(' · ');
    hide('#detainment-banner', !holding || busy);
    if (holding) { text('#detainment-banner strong', sentence(who)); text('#detainment-banner span', advice); fill('#detainment-banner b', state.arrestProgress ?? 0); }
    const target = busy ? null : interactionTarget(state, map);
    const thing = !target || ['captive', 'archive'].includes(target.kind) ? target : target.kind === 'door'
      ? { kind: 'door', open: state.doors[target.index], locked: state.lockedDoors?.[target.index], broken: state.doorHealth[target.index] <= 0 }
      : { kind: 'window', broken: state.windowHealth[target.index] <= 0, climbable: map.windows[target.index].climbable };
    let parts = busy || holding ? [] : [...interactionPrompt(thing, { interact: keys.interact, kick: keys.shove }), ...coverPrompt(state.playerCover, { peek: keys.peek, leave: keys.cover })];
    if (!parts.length && !busy && !holding && !view.aimed && !state.shoving?.dir) parts = shoveHint(state, map);
    hide('#interaction-prompt', !parts.length);
    if (parts.length) html('#interaction-prompt', prompt(parts));
  }

  function drawMate(state) {
    const { mate } = state, line = mateLine(state);
    if (!mate) return;
    text('#mate-health', String(Math.ceil(mate.health))); text('#mate-status', `Teammate · ${sentence(line.text).toLowerCase()}`);
    html('#mate-keys', prompt([['mateGo', line.go], ['mateFollow', line.follow]].filter(([, label]) => label).map(([key, label]) => ({ key: keys[key], label }))));
    mark('#mate-panel', 'tier', mate.health <= 0 ? 'down' : mate.health <= 35 ? 'critical' : mate.health < 100 ? 'hurt' : 'ok');
  }

  return {
    // A line of news. It clears itself after `seconds` of mission time, or once it can be read.
    say(line, seconds) { notice = line ? { text: line, until: clock + (seconds ?? readingTime(line)) } : null; },
    // Key names from the current bindings, the few to show at first, and the full list.
    setKeys(names, few, all) {
      keys = names; hints = few; controls = all;
      html('#hints', prompt(hints));
      html('#hud-keys', controls.map(({ keys: codes, label }) => `<span>${codes.map(code => `<kbd>${esc(code)}</kbd>`).join('')}</span><span>${esc(label)}</span>`).join(''));
      drawn.delete('#ammo-note'); drawn.delete('#interaction-prompt'); drawn.delete('#mate-keys');
    },
    capture(shown, label) { hide('#capture-mouse', !shown); if (shown) html('#capture-mouse', prompt([label])); },

    // `view`: { state, rules, map, settings, first, busy, mapOpen, aimed, hold, gait, floor }.
    // `busy` is whenever you are not playing: the map, a menu, or the mission is over.
    draw(view, dt) {
      const { state, rules, map, settings, first, busy, hold } = view;
      if (watched !== state) { watched = state; watch = createWatch(); seenFrom = new Map(); if (state.elapsed < clock) notice = null; }
      clock = state.elapsed;
      pictures.step();
      const gun = equippedWeapon(state), magazine = gun && !rules.unlimitedAmmo ? weaponSpec(weaponKey(state.inventory, state.inventory.equipped)).magazine : 0;
      const alert = alertState(state), challenges = challengeStatus(state), minutes = state.challenges?.minutes ?? 0, left = minutes * 60 - state.elapsed;
      const goal = goalText(state, map), mate = state.mate;
      const shows = watchHud(watch, state.elapsed, {
        health: Math.ceil(state.health), ammo: state.ammo, magazine, weapon: `${state.inventory.equipped}|${gun?.name}`,
        kit: `${state.inventory.primary}|${state.inventory.alternate}|${Object.values(state.inventory.items).join()}`,
        goal: `${goal.replace(/\d+ guards?/, '')}|${challenges.map(item => item.broken).join()}`, alert: alert.level,
        mate: mate ? `${Math.ceil(mate.health)}|${mateLine(state).text}` : '', mateLow: !!mate && mate.health > 0 && mate.health <= 35,
        busy: state.reloadUntil > state.elapsed, countdown: minutes > 0 && left > 0 && left <= 60, hold, always: settings.hud === 'always on',
      });

      // With the marks off, or from above, being noticed is told without saying from where.
      const ahead = first ? state.facing : [0, -1], marks = noticeMarks(seenFrom, state, ahead), pointed = first && settings.noticeMarks;
      drawNotices(pointed && !busy ? marks : []);
      const vague = !pointed && !busy && marks.length > 0 && !marks[0].sure;
      const showing = { ...shows, alert: shows.alert || vague };
      for (const panel of panels) put(`${panel.id} on`, String(!!showing[panel.dataset.hud] && !view.mapOpen), v => { panel.dataset.on = v; });
      const showMinimap = settings.minimap && !busy && !view.mapOpen;
      hide('#hud-minimap', !showMinimap);
      if (showMinimap) {
        const mini = minimap.draw(state, map);
        if (mini) { text('#minimap-up', mini.up); text('#minimap-range', mini.range); text('#minimap-goal', mini.status); mark('#minimap-goal', 'kind', mini.kind); }
        text('#minimap-location', view.floor ?? map.name);
      }

      mark('#alert', 'level', vague ? 1 : alert.level); text('#alert span', vague ? 'Someone is noticing you' : alerts[alert.level]);
      hide('#alert i', !vague); if (vague) fill('#alert b', marks[0].fill);

      const arrow = damageArrowOpacity(state);
      put('arrow', arrow.toFixed(2), v => { $('#damage-arrow').style.opacity = v; });
      if (arrow > 0) put('arrow turn', damageBearing(state.player, ahead, state.lastHit.from), v => $('#damage-arrow').style.setProperty('--bearing', `${v}deg`));

      if (showing.compass) drawCompass(state, map, headingDegrees(ahead, map.planUpHeading), ahead, settings.goalMark ? goalPoint(state, map) : null);
      if (showing.goal) {
        text('#objective', goal);
        const rows = challenges.map(item => `<span data-broken="${item.broken}">${item.key.startsWith('time') && !item.broken ? `${formatClock(Math.ceil(left))} left` : esc(item.label)}</span>`);
        html('#challenges', `${hold ? `<span>${formatClock(state.elapsed)}</span>` : ''}${rows.join('')}`);
      }
      const health = Math.ceil(state.health), kits = state.inventory.items.medkit ?? 0;
      text('#health', String(health)); fill('#health-meter b', state.health / 100);
      put('health now', health, v => $('#health-meter').setAttribute('aria-valuenow', String(v)));
      mark('#health-panel', 'tier', health <= 25 ? 'critical' : health <= 50 ? 'low' : 'ok'); mark('#health-panel', 'hurt', state.hurtUntil > state.elapsed);
      html('#health-note', health <= 50 && kits > 0 && !hold ? prompt([{ key: keys.weapon8, label: 'Use a med kit' }]) : hold ? esc([gaits[view.gait], view.floor].filter(Boolean).join(' · ')) : '');
      if (showing.ammo) drawAmmo(state, rules, shows, magazine);
      if (showing.kit) drawKit(state);
      drawMate(state); drawPrompt(view);

      const radio = state.guardReportUntil > state.elapsed ? state.lastGuardReport : '', [, speaker, words] = radio.match(/^(GUARD \d+): (.*)$/s) ?? [, 'Guard radio', radio];
      hide('#guard-radio', !radio || view.mapOpen); if (radio) { text('#guard-radio span', sentence(speaker)); text('#guard-radio q', words); }

      const line = noticeText(notice, state.elapsed);
      hide('#message', !line); if (line) text('#message', line);
      if (!busy && settings.showHints && hintsLeft > 0) hintsLeft -= dt;
      hide('#hints', busy || hold || !settings.showHints || hintsLeft <= 0);
    },
  };
}
