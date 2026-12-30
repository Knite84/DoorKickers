import { STEP, createClock, drawBetween, remember } from './steady.js';
import './style.css';
import './ui.css';
import './screens.css';
import './kit.css';
import './hud.css';
import { woodBackdrop } from './wood.js';
import { schema, defaults, settingsRules, sandboxRules, ruleText, restoreSavedRules } from './rules.js';
import { buildings, maps, resolveMap } from './maps/index.js';
import { createMission, stepMission, interact, distance, movementGait, topMoveSpeed, toggleCrouch, jump } from './simulation.js';
import { createScene } from './scene.js';
import { targetHouse } from './map-navigation.js';
import { fireWeapon, reload } from './weapons.js';
import { weaponReady, drawWindow, handlingFor as weaponHandling } from './weapon-handling.js';
import { createGunAudio } from './audio.js';
import { hearing, roomReverb, speakerReach, effectSounds, eventSounds, landingSound, handlingCues, fireSound, guardStep, guardSteps, stepReach, ambienceMix } from './sound-plan.js';
import { surfaceAt } from './surface-plan.js';
import { breakEffect } from './impacts.js';
import { hearFootstep } from './combat.js';
import { playerEye, doorCenter } from './world.js';
import { createMotion, resetMotion, shapeInput, observeMotion } from './player-motion.js';
import { weapons, items, ammoTypes, weaponKey, equippedWeapon, weaponSpec, defaultLoadout, validateLoadout, equip, toggleHolster, restockEquipment, slotOrder, cycleEquipped, equipSlot as equipKitSlot, equipmentCycle, assignSlot } from './kit.js';
import { useEquipment, detonateCharges, weaponStrike, finishRifleStrike } from './equipment.js';
import { createKitMenu } from './menus.js';
import { bindCombatMouse, clickWaits } from './combat-input.js';
import { togglePlayerCover, setPlayerPeek } from './player-cover.js';
import { cutPower } from './lighting.js';
import { exposureRange, graphicsPresets, bindGraphicsControls, resolveGraphics, loadGraphics, saveGraphics } from './graphics.js';
import { createPerformanceStats } from './performance-stats.js';
import { formatClock } from './hud-model.js';
import { createHud, hudMarkup } from './hud.js';
import { loadSettings, saveSettings, loadBindings, saveBindings, actionLookup, keyLabel } from './settings.js';
import { createSettingsMenu } from './settings-menu.js';
import { createScreens } from './screens.js';
import { kitCanOpen } from './flow-steps.js';
import { createTimeline, missionResult, observeMission } from './debrief.js';
import { assistedBy, challengeStatus, interactionTarget, missionType, rulesAt, readyToExtract } from './objectives.js';
import { nearestExtraction } from './extraction.js';
import { loadRecords, measures, recordKey, recordResult, saveRecords } from './records.js';
import { missions, missionMap, missionRules, missionsAt, nextMission } from './missions.js';
import { finishRun, followRoute, loadRoutes, mateNow, routeKey, routeNotes, saveRoutes, skipPoint, startRun, trackRun, validateRoute } from './route.js';
import { giveRoute, mateLine, orderMate } from './teammate.js';

const app = document.querySelector('#app');
app.innerHTML = `
  <main>
    <section class="viewport" aria-label="Playable mission">
      <canvas id="world" tabindex="0" aria-label="3D mission. Movement, view, inventory and the other controls are listed in the control hints and can be changed in Settings."></canvas>
      <div id="crosshair" data-style="plus" aria-hidden="true"></div><div id="hit-marker" aria-hidden="true">×</div>
      <div id="scope-overlay" hidden aria-label="Scope"><div class="scope-reticle"></div><span id="scope-zoom">4×</span></div><div id="damage-overlay" aria-hidden="true"></div><div id="flash-overlay" aria-hidden="true"></div>
      <div id="map-markers" hidden aria-hidden="true">
        <div id="map-exit-markers"></div>
        <div id="map-target-marker" class="map-marker target"><i></i><span></span></div>
        <div id="map-player-marker" class="map-marker player"><i></i><span>You</span></div>
      </div>
      <section id="map-banner" hidden aria-label="Tactical map controls">
        <strong>Tactical map</strong><span id="map-help"></span>
        <div class="map-navigation" role="group" aria-label="Map navigation">
          <button id="map-zoom-out" aria-label="Zoom out">−</button><button id="map-zoom-in" aria-label="Zoom in">+</button>
          <button id="map-overview">Overview</button><button id="map-center">Center on me</button><button id="map-house">Target house</button>
        </div>
        <p id="map-target-status"></p>
        <p id="map-exit-status" hidden></p>
        <div class="map-facts"><span>Guards down</span><strong id="map-kills">0 of 0</strong><span>Support funds</span><strong id="funds">$1,000</strong><span>Up on the map</span><strong id="map-up">North</strong></div>
        <div class="map-floor-controls"><label for="map-floor">Viewing floor</label><select id="map-floor"></select><button id="floor-toggle" title="Cycle the displayed floor">Next floor</button></div>
        <div id="map-route" hidden><p id="route-next" role="status"></p><button id="route-skip">Skip this point</button></div>
        <p id="map-mate" hidden></p>
        <button id="scan" title="Spend $250 to track every guard for 10 mission seconds">Intel pulse <span>$250</span></button>
        <p id="scan-status" role="status" aria-live="polite">Reveal guards on every floor for 10 mission seconds.</p>
        <button id="cut-power">Cut building power</button><p id="power-status" role="status">Building electricity on.</p>
      </section>
      <h1 class="sr-only" id="mission-name"></h1>
      <div class="stats"><div id="render-stats" hidden aria-label="Rendering performance"></div></div>
      ${hudMarkup}
      <div id="screens"></div>
    </section>
  </main>
  <div id="panel-sources" hidden>
    <div id="graphics-panel">
      <div class="setting"><label for="graphics-preset">Quality preset</label><select id="graphics-preset">${Object.keys(graphicsPresets).map(name => `<option>${name}</option>`).join('')}</select></div>
      <p class="settings-note">Changing quality presets clears advanced overrides.</p>
      <div class="setting"><label for="graphics-target">Automatic resolution</label><select id="graphics-target"><option value="0">Off</option><option value="30">Target 30 FPS</option><option value="60">Target 60 FPS</option></select></div>
      <p class="settings-note">Automatic resolution can soften the 3D image to improve frame rate. Text stays sharp.</p>
      <div class="setting"><label for="graphics-stats">Show performance</label><input id="graphics-stats" type="checkbox" role="switch"></div>
      <div class="setting"><label for="graphics-exposure">First-person exposure</label><output id="graphics-exposure-value" for="graphics-exposure" aria-live="off"></output><input id="graphics-exposure" type="range" min="${exposureRange.min}" max="${exposureRange.max}" step="0.05"></div>
      <details><summary>Advanced graphics</summary></details>
      <div class="settings-actions"><button type="button" id="graphics-reset">Reset graphics overrides</button></div>
      <p id="graphics-notice" class="muted" role="status" hidden>Reload the page to apply the anti-aliasing change.</p>
    </div>
    <div id="game-panel">
      <p class="settings-note">How the world itself behaves, in every mission.</p>
      <div id="settings"></div>
      <div class="rules-note"><span>↳</span><p>What you choose on the way into a mission is not repeated here. Settings marked ↻ apply from the next mission; the others apply at once.</p></div>
      <div class="settings-actions"><button type="button" id="sandbox-reset">Reset sandbox settings</button></div>
      <div class="share-row"><button id="export" class="quiet">Export rules ↓</button><button id="import" class="quiet">Import rules ↑</button><input type="file" id="rules-file" accept=".json,application/json" hidden></div>
      <p id="rules-message" class="muted" role="status" aria-live="polite">Saved automatically on this browser.</p>
    </div>
  </div>`;

const $ = selector => document.querySelector(selector);
let rules = { ...defaults };
try {
  const saved = localStorage.getItem('stealth-rules-v1');
  if (saved) rules = restoreSavedRules(JSON.parse(saved));
} catch { /* Storage is optional; malformed saved rules fall back to defaults. */ }
let loadout = defaultLoadout();
try { const saved = localStorage.getItem('stealth-loadout-v1'); if (saved) loadout = validateLoadout(JSON.parse(saved)); } catch { /* Invalid saved kits use defaults. */ }
let playerSettings = loadSettings(), bindings = loadBindings(), lookup = actionLookup(bindings);
const timelineHolder = { current: createTimeline() };
const screenActions = {};
const screens = createScreens($('#screens'), new Proxy({}, { get: (_, name) => (...args) => screenActions[name]?.(...args) }));
// The building chosen first, where every mission being planned takes place.
let plannedMap = 'harlow';
try { const saved = localStorage.getItem('stealth-map-v1'); if (Object.hasOwn(maps, saved)) plannedMap = saved; } catch { /* Optional storage. */ }
// The mission being planned: one of the designed ones (src/missions.js), or null for a custom one.
let plannedMission = Object.keys(missions)[0];
try { const saved = localStorage.getItem('stealth-mission-v1'); if (saved === 'custom') plannedMission = null; else if (Object.hasOwn(missions, saved)) plannedMission = saved; } catch { /* Optional storage. */ }
if (plannedMission) plannedMap = missions[plannedMission].map;
const planned = () => { const place = plannedMission ? missionMap(plannedMission) : resolveMap(plannedMap), set = rulesAt(place, missionRules(rules, plannedMission)); return { mission: plannedMission, map: place.from?.(set.entryPoint) ?? place, rules: set }; };
let map = planned().map;
function updateMapLabels() {
  $('#mission-name').textContent = map.mission?.name ?? map.name;
  $('#map-up').textContent = map.id === 'harlow-01' ? 'South, the lake' : 'North';
  const floors = map.levels ?? [{ name: 'Ground floor', elevation: 0 }];
  $('#map-floor').replaceChildren(...floors.map((floor, index) => new Option(floor.name, String(index))));
  $('#map-floor').disabled = floors.length < 2;
  $('#floor-toggle').hidden = floors.length < 2;
  $('#map-house').hidden = !map.area;
  $('#map-exit-markers').replaceChildren(...(map.extractions ?? []).map(exit => {
    const marker = document.createElement('div');
    marker.className = 'map-marker exit'; marker.dataset.exit = exit.id;
    marker.innerHTML = '<i></i><span></span>';
    return marker;
  }));
}
updateMapLabels();
// Each deployment draws a fresh seed unless one is pinned in the rules.
// The captive's room is drawn too, even when the guards never vary.
const seeded = plan => {
  const seed = plan.missionSeed || 1 + Math.floor(Math.random() * 999999);
  return { ...plan, missionSeed: plan.guardVariation ? seed : 0, captiveSeed: seed };
};
let state = createMission(map, seeded(planned().rules), loadout);
const graphics = loadGraphics();
const exposureControl = $('#graphics-exposure');
const exposureValue = $('#graphics-exposure-value');
exposureControl.value = graphics.exposure;
exposureValue.textContent = graphics.exposure.toFixed(2) + '×';
exposureControl.addEventListener('input', () => {
  graphics.exposure = exposureControl.valueAsNumber;
  exposureValue.textContent = graphics.exposure.toFixed(2) + '×';
  saveGraphics(graphics);
});
const initialAntialias = graphicsPresets[graphics.preset].antialias;
const scenePreset = () => ({ ...resolveGraphics(graphics), antialias: initialAntialias });
const renderStats = $('#render-stats');
const captureStatus = document.createElement('div');
captureStatus.id = 'capture-light-status';
captureStatus.setAttribute('role', 'status');
captureStatus.textContent = 'Capturing light…';
captureStatus.hidden = true;
renderStats.before(captureStatus);
const performanceStats = createPerformanceStats();
let statsActive = false, statsUpdatedAt = 0, performanceFrameId = 0;
const resetStats = () => {
  performanceStats.reset();
  statsActive = false;
  statsUpdatedAt = 0;
  scene?.resetPerformance();
  renderStats.textContent = '';
};

$('#graphics-stats').checked = graphics.showStats;
renderStats.hidden = !graphics.showStats;
bindGraphicsControls($('#graphics-panel'), graphics, () => {
  scene?.setGraphics(scenePreset());
  $('#graphics-notice').hidden = graphicsPresets[graphics.preset].antialias === initialAntialias;
  resetStats();
  saveGraphics(graphics);
});
$('#graphics-stats').addEventListener('change', event => {
  graphics.showStats = event.target.checked;
  renderStats.hidden = !graphics.showStats;
  scene?.setPerformanceEnabled(graphics.showStats);
  resetStats();
  saveGraphics(graphics);
});
let scene, webglFailed = false;
try { scene = createScene($('#world'), map, scenePreset()); scene.setPerformanceEnabled(graphics.showStats); }
catch (error) {
  webglFailed = true;
  console.error(error);
}
const settings = $('#settings');
const ruleRow = key => {
  const field = schema[key];
  const row = document.createElement('div'); row.className = 'setting';
  const boolean = typeof field.value === 'boolean';
  row.innerHTML = `<label for="rule-${key}">${field.label}${field.setup ? '<span class="setup-mark" title="Applies on new deployment"> ↻</span>' : ''}</label>${boolean ? `<input id="rule-${key}" type="checkbox" role="switch">` : field.options ? `<select id="rule-${key}">${field.options.map(option => `<option>${option}</option>`).join('')}</select>` : `<output for="rule-${key}" id="value-${key}"></output><input id="rule-${key}" type="range" min="${field.min}" max="${field.max}" step="${field.step}">`}`;
  const control = row.querySelector('input, select');
  control.addEventListener('input', () => {
    rules[key] = boolean ? control.checked : field.options ? control.value : Number(control.value);
    syncRules(); saveRules();
    $('#rules-message').textContent = field.setup ? 'Applies from the next mission.' : 'Rule updated. Your sandbox, your call.';
  });
  return row;
};
for (const group of [...new Set(sandboxRules.map(key => schema[key].group))]) {
  const section = document.createElement('section');
  section.className = 'settings-group';
  section.innerHTML = `<h3>${group}</h3>`;
  section.append(...sandboxRules.filter(key => schema[key].group === group).map(ruleRow));
  settings.append(section);
}
// Rules shown in another tab of Settings. They wait beside the panels until the dialog takes them.
const tabRows = Object.fromEntries(['audio', 'interface'].map(tab => [tab, settingsRules.filter(key => schema[key].tab === tab).map(ruleRow)]));
$('#panel-sources').append(...Object.values(tabRows).flat());
function syncRules() {
  for (const key of settingsRules) {
    const field = schema[key], control = $(`#rule-${key}`);
    if (typeof field.value === 'boolean') control.checked = rules[key];
    else control.value = rules[key];
    const output = $(`#value-${key}`);
    if (output) output.textContent = ruleText(key, rules[key]);
  }
}
function saveRules() {
  try { localStorage.setItem('stealth-rules-v1', JSON.stringify(rules)); }
  catch { $('#rules-message').textContent = 'Browser storage unavailable. Export rules to keep them.'; }
}
syncRules();
saveRules();
$('#sandbox-reset').addEventListener('click', () => {
  for (const key of sandboxRules) rules[key] = defaults[key];
  syncRules(); saveRules();
  $('#rules-message').textContent = 'Sandbox settings are back to normal. Those marked ↻ apply from the next mission.';
});
// Long enough to read the map's description once, then it gets out of the way.
const briefingSeconds = 15;
const hud = createHud($('#hud'));
const message = (text, seconds) => hud.say(text, seconds);
const held = new Set();
const audio = createGunAudio();
const feelState = createMotion();   // movement feel: acceleration, bob and footsteps (src/player-motion.js)
function applySettings() {
  document.documentElement.style.setProperty('--hud-user', String(playerSettings.hudScale));
  $('#crosshair').dataset.style = playerSettings.crosshair; fitHud();
  scene?.setLook({ sensitivity: playerSettings.sensitivity, invertY: playerSettings.invertY });
  audio.setMaster(playerSettings.masterVolume);
  audio.setVolumes({ effects: playerSettings.effectsVolume, ambience: playerSettings.ambienceVolume });
}
function fitHud() {
  const box = $('.viewport').getBoundingClientRect();
  const scale = Math.max(0.8, Math.min(2, Math.min(box.width / 1280, box.height / 720)));
  document.documentElement.style.setProperty('--hud-auto', scale.toFixed(3));
  // Side by side, the parts along the bottom need about this much room at their normal size.
  document.body.classList.toggle('hud-tight', box.width / (scale * playerSettings.hudScale) < 1180);
}
new ResizeObserver(fitHud).observe($('.viewport')); fitHud();
// Every key by name, the few a newcomer needs, and the list the "show everything" key brings up.
function renderHints() {
  const names = Object.fromEntries(Object.entries(bindings).map(([action, code]) => [action, keyLabel(code)])), row = (label, ...keys) => ({ label, keys });
  const move = [names.forward, names.left, names.back, names.right];
  hud.setKeys(names, [{ key: move.join(' '), label: 'Move' }, { key: names.interact, label: 'Use' }, { key: 'Tab', label: 'Your kit' }, { key: names.map, label: 'Map' }, { key: names.showHud, label: 'Hold to see everything' }], [
    row('Move', ...move), row('Run', names.run), row('Creep', names.creep), row('Crouch', names.crouch), row('Jump', names.jump), row('Use', names.interact), row('Kick or push', names.shove), row('Take cover', names.cover), row('Lean out', names.peek),
    row('Fire', 'Left click'), row('Aim', names.aim, 'Right click'), row('Melee', names.melee, 'Middle click'), row('Reload', names.reload), row('Holster', names.holster), row('Night vision', names.nightvision), row('Thermals', names.thermal), row('Detonate', names.detonate),
    ...(state.mate ? [row('Teammate: go or hold', names.mateGo), row('Teammate: follow', names.mateFollow)] : []), row('Your kit', 'Tab'), row('Map', names.map), row('View from above', names.view), row('Pause', names.pause)]);
  $('#map-help').textContent = `Scroll to zoom · Drag or arrow keys to pan · ${names.map} to return. Mission paused.`; $('#floor-toggle').textContent = `Next floor (${names.floor})`;
}
renderHints(); applySettings();
let view = 'first', mapOpen = false, mapWasActive = false, firing = false, captureFailed = false, hitUntil = 0, menuVisible = false, aimed = false, scopeZoom = 4;
let waitingClick = null;   // the gun a click is waiting for (clickWaits in combat-input.js)
const canvas = $('#world');
let mapDrag = null;
function endMapDrag() {
  const id = mapDrag?.id;
  mapDrag = null;
  canvas.classList.remove('map-dragging');
  if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
}
canvas.addEventListener('pointerdown', event => {
  if (!mapOpen || event.button !== 0 || mapDrag) return;
  event.preventDefault();
  canvas.focus();
  mapDrag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  try { canvas.setPointerCapture(event.pointerId); } catch { endMapDrag(); }
  canvas.classList.toggle('map-dragging', !!mapDrag);
});
canvas.addEventListener('pointermove', event => {
  if (!mapOpen || mapDrag?.id !== event.pointerId) return;
  const rect = canvas.getBoundingClientRect();
  if (rect.width && rect.height) scene?.mapPan((event.clientX - mapDrag.x) / rect.width, (event.clientY - mapDrag.y) / rect.height);
  mapDrag.x = event.clientX; mapDrag.y = event.clientY;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, event => {
  if (mapDrag?.id === event.pointerId) endMapDrag();
});
window.addEventListener('blur', endMapDrag);
$('#map-zoom-out').addEventListener('click', () => scene?.mapZoom(1.35));
$('#map-zoom-in').addEventListener('click', () => scene?.mapZoom(1 / 1.35));
$('#map-overview').addEventListener('click', () => scene?.mapOverview());
$('#map-center').addEventListener('click', () => scene?.mapCenter(state.player));
$('#map-house').addEventListener('click', () => scene?.mapHouse());
function drawMapMarkers() {
  if (!scene) return;
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const place = (marker, point, heading, label) => {
    const [x, y] = scene.mapProject(point);
    const offscreen = x < 0 || x > 1 || y < 0 || y > 1;
    const margin = marker.id === 'map-player-marker' ? 55 : 100;
    const px = offscreen ? Math.max(margin, Math.min(width - margin, x * width)) : x * width;
    const py = offscreen ? Math.max(34, Math.min(height - 34, y * height)) : y * height;
    marker.style.left = `${px}px`; marker.style.top = `${py}px`;
    marker.classList.toggle('offscreen', offscreen);
    marker.classList.toggle('near-left', px < margin);
    marker.classList.toggle('near-right', px > width - margin);
    marker.classList.toggle('near-top', py < 30);
    marker.classList.toggle('near-bottom', py > height - 30);
    marker.querySelector('i').style.transform = `rotate(${offscreen ? Math.atan2(x * width - px, py - y * height) : heading}rad)`;
    const caption = marker.querySelector('span'), text = label + (offscreen ? ' (off map)' : '');
    if (caption.textContent !== text) caption.textContent = text;
  };
  place($('#map-player-marker'), state.player, scene.mapHeading(), 'You');
  const target = targetHouse(map), walk = state.goals?.includes('walk');
  $('#map-target-marker').hidden = !target;
  if (target) {
    const label = walk ? map.house : `Target: ${map.house}`;
    place($('#map-target-marker'), target, 0, label);
    const text = `${label} · ${Math.round(distance(state.player, target))} m away`;
    if ($('#map-target-status').textContent !== text) $('#map-target-status').textContent = text;
  } else $('#map-target-status').textContent = '';
  const exits = map.extractions ?? [], nearest = nearestExtraction(state, map), ready = readyToExtract(state);
  const markers = $('#map-exit-markers').children;
  exits.forEach((exit, index) => {
    const marker = markers[index], [x, y] = scene.mapProject(exit.position);
    marker.hidden = walk || ((x < 0 || x > 1 || y < 0 || y > 1) && !(ready && exit === nearest));
    marker.classList.toggle('nearest', ready && exit === nearest);
    if (!marker.hidden) place(marker, exit.position, 0, `Exit: ${exit.label}`);
  });
  $('#map-exit-status').hidden = !exits.length || walk;
  if (exits.length && !walk) {
    const text = ready ? `${exits.length} exits available · Nearest: ${nearest.label} (${Math.round(distance(state.player, nearest.position))} m)` : `${exits.length} extraction points · Available after objectives are complete.`;
    if ($('#map-exit-status').textContent !== text) $('#map-exit-status').textContent = text;
  }
}
function releaseMouse() {
  firing = false;
  held.delete(bindings.peek); setPlayerPeek(state,map,false);
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}
function captureMouse() {
  if (view !== 'first' || mapOpen || menuVisible || state.status !== 'active') return;
  canvas.focus(); audio.unlock();
  try {
    const request = canvas.requestPointerLock();
    request?.catch(captureFallback);
  } catch { captureFallback(); }
}
function captureFallback() {
  captureFailed = true;
  message('The mouse could not be captured. Hold the right button to look around, or use I J K L.', 10);
}
$('#capture-mouse').addEventListener('click', () => { if (state.status === 'paused' && !mapOpen) pause(); captureMouse(); });
canvas.addEventListener('contextmenu', event => event.preventDefault());
canvas.addEventListener('auxclick', event => { if (event.button === 1 || event.button === 3) event.preventDefault(); });
bindCombatMouse(canvas, window, {
  primaryDown: () => {
    if (state.status !== 'active' || mapOpen || menuVisible) return;
    audio.unlock(); canvas.focus();
    if (view === 'first' && document.pointerLockElement !== canvas && !captureFailed) captureMouse();
    firing = true;
    if (clickWaits(state, equippedWeapon(state))) waitingClick = state.inventory.equipped; else shoot();
  },
  primaryUp: () => { firing = false; },
  secondaryDown: () => { if (document.pointerLockElement === canvas) toggleAim(); },
  meleeDown: melee,
});
function melee() {
  if (state.status !== 'active' || mapOpen || menuVisible || !scene || !weaponReady(state,rules)) return;
  const aim = scene.aim(state);
  reportStrike(weaponStrike(state,map,rules,aim.origin,aim.direction,{firstPerson:view==='first'}));
}
function reportStrike(result) {
  if (result?.kind !== 'guard') return;
  hitUntil = performance.now() + 150;
  message(result.killed ? 'Guard down from weapon strike.' : 'Weapon strike hit.');
}
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas) { firing = false; held.clear(); setPlayerPeek(state,map,false); if (state.status === 'active' && view === 'first' && !mapOpen && !menuVisible) pause(); }
});
function toggleView() {
  aimed = false;
  view = view === 'first' ? 'overhead' : 'first'; scene?.setView(view);
  if (view === 'overhead') releaseMouse();
  canvas.focus();
  message(view === 'first' ? '' : 'Seen from above. Aim with the cursor and hold the left button to fire.');
}
function toggleMap() {
  if (menuVisible) return;
  if (!['active', 'paused'].includes(state.status)) return;
  mapOpen = !mapOpen;
  if (mapOpen) {
    mapWasActive = state.status === 'active'; state.status = 'paused'; held.clear(); releaseMouse();
  } else { endMapDrag(); if (mapWasActive) state.status = 'active'; }
  scene?.setMap(mapOpen, state);
  $('#map-banner').hidden = !mapOpen;
  $('#map-markers').hidden = !mapOpen;
  $('.viewport').classList.toggle('map-open', mapOpen);
  canvas.focus();
  message('');
}
function toggleFloor() {
  if (!map.levels || !scene || menuVisible) return;
  if (view === 'first' && !mapOpen) toggleMap();
  scene.cycleFloor(); $('#map-floor').value = String(scene.getFloor());
}
$('#floor-toggle').addEventListener('click', toggleFloor);
$('#map-floor').addEventListener('change', event => {
  if (!mapOpen || !scene) return;
  scene.setFloor(Number(event.target.value));
});
function saveLoadout(next) { loadout = validateLoadout(next); try { localStorage.setItem('stealth-loadout-v1', JSON.stringify(loadout)); } catch { /* Optional persistence. */ } }
let menuWasActive = false, menuPaused = false;
woodBackdrop();
const kitMenu = createKitMenu({
  getState: () => state, getRules: () => planned().rules, getPlan: planned, getLoadout: () => loadout, saveLoadout, deploy,
  setCheat: (key, on) => { rules[key] = on; saveRules(); },
  onOpen: mode => {
    if (mapOpen) toggleMap();
    menuVisible = true; menuWasActive = state.status === 'active'; menuPaused = mode === 'planning' || rules.inventoryPause;
    if (menuWasActive && menuPaused) state.status = 'paused';
    aimed = false; held.clear(); releaseMouse();
  },
  onClose: () => { menuVisible = false; if (menuWasActive && menuPaused && state.status === 'paused') state.status = 'active'; if (screens.current()) refreshScreen(); else canvas.focus(); },
  equip: id => { equip(state, id); aimed = false; }, detonate,
  // Menu (cheat mode): put any weapon in the primary or alternate slot mid-mission; if the
  // weapon it replaces was in hand, the new one comes out.
  setSlot: (slot, id) => { const before = state.inventory[slot], inHand = state.inventory.equipped === before; assignSlot(state.inventory, slot, id); if (inHand) { equip(state, state.inventory[slot]); aimed = false; } },
  // A model changed mid-mission comes with a full magazine of its own size.
  modelChanged: id => { const full = weaponSpec(weaponKey(state.inventory, id)).magazine; state.inventory.magazines[id] = full; if (state.inventory.equipped === id) { state.ammo = full; state.reloadUntil = 0; } },
  restock: () => restockEquipment(state),
});
function openKit() { if (kitCanOpen(screens.current())) kitMenu.open(['planning', 'complete', 'captured', 'arrested', 'failed'].includes(state.status) ? 'planning' : 'inventory'); }
function toggleAim() {
  if (view !== 'first' || mapOpen || menuVisible || state.status !== 'active' || !weapons[state.inventory.equipped]) return;
  aimed = !aimed;
}
// Wheel: zooms a scope (sniper 2-8x, DMR 2-4x) while aiming; otherwise, in first person, swaps
// between the primary and alternate weapons. A short cooldown keeps one trackpad swipe to one step.
let wheelReadyAt = 0;
canvas.addEventListener('wheel', event => {
  if (mapOpen || menuVisible || view !== 'first' || state.status !== 'active') return;
  const scope = equippedWeapon(state)?.scope;
  if (aimed && scope) { event.preventDefault(); scopeZoom = Math.max(scope[0], Math.min(scope[1], scopeZoom - Math.sign(event.deltaY))); return; }
  if (!event.deltaY) return;
  event.preventDefault();
  const now = performance.now();
  if (now < wheelReadyAt) return;
  wheelReadyAt = now + 150;
  if (cycleEquipped(state)) { aimed = false; firing = false; }
}, { passive: false });
// Number keys: 1 primary, 2 alternate, 3 to 5 throwables, 6 equipment (cycles), 7 knife, 8 med kit.
function equipSlot(slot) {
  const key = slotOrder[slot - 1];
  if (!key) return;
  const id = equipKitSlot(state, slot);
  if (id) { aimed = false; firing = false; return; }
  if (key === 'equipment') message(equipmentCycle.some(item => state.inventory.items[item] > 0) ? 'No other equipment left to take out.' : 'No equipment left. Add some in loadout planning.');
  else message(`${items[key]?.name ?? 'Weapon'} used up or not carried. Restock it from the Tab menu.`);
}
function detonate() {
  if (state.status !== 'active') return message('Resume the mission before detonating charges.');
  const count = detonateCharges(state, map, rules);
  message(count ? `${count} placed charge(s) detonated.` : 'No placed charges to detonate.');
}
// ---- Sound helpers (step 6.4) ----
// A named effect at a place in the house, heard through the shared hearing model.
function heardEffect(name, position, gain = 1) {
  const reach = effectSounds[name]?.reach;
  if (!reach || !position) return audio.effect(name, { gain });
  audio.effect(name, { position, heard: hearing(state, map, position, playerEye(state), reach * speakerReach), gain });
}
// Once a frame: weapon handling cues, doors opening and closing, landings, impacts, fires, flashbangs.
let soundClock = 0, soundState = null, doorsHeard = [], drawHeard = null, flashHeard = 0, guardTrackers = new Map(), radioHeard = new Map();
function soundFrame(ears, dt) {
  const now = state.elapsed ?? 0, simulated = now - soundClock;
  if (soundState !== state) { soundState = state; soundClock = now; doorsHeard = [...state.doors]; drawHeard = state.drawStart; flashHeard = state.flashUntil; guardTrackers = new Map(); radioHeard = new Map(state.guards.map(g => [g, g.lastRadio])); }
  // Guards: footsteps every stride, and radio chatter from whoever just transmitted (stage C).
  for (const guard of state.mate ? [...state.guards, state.mate] : state.guards) {
    let tracker = guardTrackers.get(guard);
    if (!tracker) guardTrackers.set(guard, tracker = {});
    const gait = simulated > 0 ? guardStep(tracker, guard, simulated) : null;
    if (gait && playerSettings.footstepSounds) {
      const feet = [guard.position[0], (guard.elevation ?? 0) + 0.1, guard.position[1]], level = Math.round((guard.elevation ?? 0) / 3.2);
      const finish = surfaceAt(map, feet[0], feet[2], level), surface = finish?.outdoor ? 'outdoor' : finish?.kind ?? 'floor';
      audio.step(surface, gait, false, { position: feet, heard: hearing(state, map, feet, ears, stepReach[gait] * guardSteps.earshot) });
    }
    if (guard.lastRadio !== radioHeard.get(guard)) { radioHeard.set(guard, guard.lastRadio); if (guard.lastRadio !== undefined) heardEffect('radio', [guard.position[0], (guard.elevation ?? 0) + 1.5, guard.position[1]]); }
  }
  // Ambience: room tone inside, wind outside, birds or crickets, rain.
  audio.setAmbience(ambienceMix({ indoor: roomReverb(map, ears) !== 'outdoor', time: state.timeOfDay ?? rules.timeOfDay ?? 'day', weather: rules.weather }), dt);
  const id = state.inventory.equipped, weapon = equippedWeapon(state), spec = weaponHandling(weaponKey(state.inventory, id));
  if (state.status === 'active') for (const cue of handlingCues(state, soundClock, now, { weapon, style: spec?.reload, cycle: spec?.cycle, drawSpan: drawWindow(state, rules) })) audio.effect(cue);
  if (state.drawStart !== drawHeard) { drawHeard = state.drawStart; if (state.drawFrom && state.drawFrom !== 'unarmed') audio.effect('holster'); }
  soundClock = now;
  // Doors: opened or closed by anyone. A door that broke open makes its own crash instead.
  state.doors.forEach((open, i) => {
    if (open === doorsHeard[i]) return;
    doorsHeard[i] = open;
    if (state.doorHealth[i] > 0) heardEffect(open ? 'doorOpen' : 'doorClose', doorCenter(map.doors[i]));
  });
  // Bits landing (6.2) and bullet impacts (6.1), a few per frame at most.
  for (const landing of (scene?.takeLandings() ?? []).slice(0, 8)) {
    const [x, y, z] = landing.position, level = Math.max(0, Math.round((y - 0.1) / 3.2));
    const finish = surfaceAt(map, x, z, level), surface = finish?.outdoor ? 'outdoor' : finish?.kind ?? 'floor';
    heardEffect(landingSound(landing.kind, surface), landing.position, Math.min(1, landing.speed / 3));
  }
  for (const impact of (scene?.takeImpacts() ?? []).slice(0, 6)) heardEffect(`impact-${impact.effect}`, impact.position, 0.8);
  // Fires crackle while they burn.
  audio.setFires((state.fires ?? []).slice(0, 4).map(fire => ({ key: fire, position: fire.position, heard: hearing(state, map, fire.position, ears, fireSound.reach * speakerReach) })), 1 / 60);
  // Flashed: ears ring and the world goes dull.
  if (state.flashUntil > flashHeard && state.flashUntil > now) audio.deafen(Math.min(1, (state.flashUntil - now) / 1.5));
  flashHeard = state.flashUntil;
}
let lastDryFire = 0;
function shoot(now = performance.now()) {
  if (mapOpen || menuVisible || !scene) return;
  if (state.inventory.equipped === 'unarmed') return message(`Your hands are empty. ${keyLabel(bindings.holster)} draws your weapon.`);
  // A switch must finish before the new item fires or throws (rule "Weapon switch takes time").
  if (!weaponReady(state, rules)) return;
  const aim = scene.aim(state);
  if (items[state.inventory.equipped]) { const result = useEquipment(state, map, rules, aim.origin, aim.direction); if (result) message(result); return; }
  const shot = fireWeapon(state, map, rules, aim.origin, aim.direction);
  // An empty gun clicks (once per trigger pull, not every frame of a held trigger).
  if (!shot && state.ammo === 0 && !(state.reloadUntil > state.elapsed) && now - lastDryFire > 300) { lastDryFire = now; audio.effect('dryFire'); }
  if (shot) {
    if (shot.removed.length) { const piece = shot.removed[0]; heardEffect(piece.material === 'timber' ? 'breachTimber' : 'breachDrywall', piece.center); }
    for (const pellet of shot.pellets) scene.shotEffect(pellet, state);
    scene.fired(weaponKey(state.inventory, state.inventory.equipped), { aimed: aimed && view === 'first', crouched: !!state.crouched, climb: rules.muzzleClimb !== false, suppressed: !!shot.suppressed });
    const config = state.inventory.weapons[state.inventory.equipped];
    audio.shot(state.inventory.equipped, { suppressed: !!shot.suppressed, subsonic: config?.velocity === 'subsonic' });
    if (shot.kind === 'guard') hitUntil = now + 150;
    if (shot.kind === 'mate') message('You hit your teammate!');
    else if (shot.kind === 'captive') message('You hit the captive!');
    else if (shot.headshot) message('Headshot. Guard down.');
    else if (shot.killed) message('Guard down. Gunfire can alert nearby guards.');
    else if (shot.doorDestroyed) message('Door shot apart. The doorway is clear.');
    else if (shot.doorHit !== null) message(rules.destructibleDoors ? `Door damaged. ${Math.ceil(state.doorHealth[shot.doorHit])} durability remaining.` : 'Door damage is disabled in Sandbox rules.');
    else if (shot.removed.length) message(`${shot.material === 'timber' ? 'Framing' : 'Drywall'} broken. Keep clearing the opening to make a passage.`);
    if (map.id === 'partitions-01') {
      const walls = new Set(shot.pellets.flatMap(p => p.impacts.filter(i => i.kind === 'wall' && i.material !== 'masonry').map(i => i.wall)));
      const last = shot.pellets[0].impacts.at(-1);
      message(`${equippedWeapon(state).name} · ${ammoTypes[state.inventory.weapons[state.inventory.equipped].ammoType].name} · ${walls.size} interior wall(s) hit · final impact: ${last?.material ?? last?.kind ?? 'none'}.${shot.killed ? ' Guard down.' : ''} Tab changes ammo; New deployment restores walls.`);
    }
  }
}
let deploying = false;
const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
// What the last deployment used, so that Retry replays it even if the plan has changed since.
let played = null;
const setupRules = Object.keys(schema).filter(key => schema[key].setup);
async function deploy({ again = false } = {}) {
  if (!scene || deploying) return;
  deploying = preparing = true; kitMenu.close();   // the building being left is not worth drawing again
  const progress = screens.loading(['Building the structure', 'Placing guards and gear', 'Capturing light']);
  try {
    await nextFrame(); await nextFrame();
    if (!again || !played) { const plan = planned(); played = { map: plan.map, rules: seeded(plan.rules) }; }
    const nextMap = played.map, setup = { ...rules, ...Object.fromEntries(setupRules.map(key => [key, played.rules[key]])), captiveSeed: played.rules.captiveSeed };
    if (map !== nextMap) {
      releaseMouse(); scene.dispose(); map = nextMap; scene = createScene(canvas, map, scenePreset()); scene.setView(view);
      scene.setPerformanceEnabled(graphics.showStats);
      scene.setLook({ sensitivity: playerSettings.sensitivity, invertY: playerSettings.invertY });
      updateMapLabels();
    }
    // No pause between a new building and its mission: a frame drawn in between would show the
    // last mission's walls in the new scene, and stop the game if the new building has more of them.
    held.clear(); state = createMission(map, setup, loadout); resetStats(); scene?.resetScale();
    timelineHolder.current = createTimeline(); run = startRun(state, map, routeFor(map));
    giveRoute(state, routeFor(map, 'mate')); if (state.mate && !state.mate.points.length) orderMate(state, 'follow'); mateRun = state.mate ? startRun(state, map, state.mate.points, 'mate') : null; mateSaid = null; renderHints();
    endMapDrag(); mapOpen = false; firing = false; aimed = false; scene.reset(state.spawnYaw); scene.setMap(false);
    $('#map-banner').hidden = true;
    $('#map-markers').hidden = true;
    $('.viewport').classList.remove('map-open');
    progress.stage(1); await nextFrame(); await prepareScene();
    progress.stage(2);
    for (const start = performance.now(); scene.capturingLight() && performance.now() - start < 4000;) await nextFrame();
    progress.finish(); await new Promise(resolve => setTimeout(resolve, 250));
    state.status = 'active'; screens.hide();
    // The HUD opens with the goal; only say what it does not.
    message(map.mission || state.goals.includes('walk') ? '' : state.goals.includes('archive') ? map.description ?? '' : missionType({ objective: state.goals[0] }).brief, briefingSeconds);
    $('#world').focus();
  } finally { deploying = preparing = false; }
}
// Drawn routes (src/route.js), one for each designed mission and each map, and the one being followed.
const routes = loadRoutes();
// `mateRun` is your teammate's. They walk it themselves (src/teammate.js), so it only watches.
let run = null, mateRun = null, mateSaid = null;
const routeFor = (site, owner) => validateRoute(routes[routeKey(site, owner)], site);
function changeRoute(points, owner = 'player') { routes[routeKey(planned().map, owner)] = { owner, points }; saveRoutes(routes); }
function watchMate() {
  const { mate } = state, line = mateLine(state);
  $('#map-mate').hidden = !mate;
  if (!mate) return;
  const text = `Your teammate: ${line.text.toLowerCase()}${line.go ? `. ${keyLabel(bindings.mateGo)}: ${line.go.toLowerCase()}` : ''}`;
  if ($('#map-mate').textContent !== text) $('#map-mate').textContent = text;
  if (mate.said && mate.said !== mateSaid) { mateSaid = mate.said; message(mate.said.text, 5); }
  if (mateRun) { mateRun.next = mateRun.reached = mate.next; if (state.status === 'active' && mate.health > 0) trackRun(mateRun, mateNow(state)); }
}
function drawRouteStatus() {
  const point = run?.points[run.next], text = !run?.points.length ? '' : point ? `Your route: point ${run.next + 1} of ${run.points.length}, ${routeNotes[point.note].label.toLowerCase()}` : 'Your route is finished';
  $('#map-route').hidden = !text; $('#route-skip').hidden = !point;
  if ($('#route-next').textContent !== text) $('#route-next').textContent = text;
}
$('#route-skip').addEventListener('click', () => { if (run) skipPoint(run); });
// Personal bests (src/records.js) for one kind of mission: the same map, goal and guard count.
let records = loadRecords();
function keepResult() {
  const setup = { map: map.mission?.id ?? map.id, objective: state.goals.join('+'), guards: state.guards.length, assisted: state.assisted, team: !!state.mate };
  const kept = recordResult(records, setup, missionResult(state, timelineHolder.current), challengeStatus(state).filter(item => !item.broken).map(item => item.key));
  records = kept.records; saveRecords(records);
  return kept;
}
function showBriefing({ keepFloor = false } = {}) {
  const plan = planned(), entry = bestFor(plan);
  const best = entry && measures.filter(({ key }) => Number.isFinite(entry[key])).map(({ key, label, show }) => `${label} ${show(entry[key])}`).join(' · ');
  screens.briefing({ map: plan.map, rules: plan.rules, loadout, weapons, best, keepFloor, route: routeFor(plan.map), mateRoute: routeFor(plan.map, 'mate') });
}
function bestFor({ map: site, rules: setup }) {
  const guards = setup.guardVariation ? Math.min(setup.guardCount, 8) : Math.min(setup.guardCount, site.patrols.length);
  return records[recordKey({ map: site.mission?.id ?? site.id, objective: missionType(setup).goals.join('+'), guards, assisted: assistedBy(setup), team: setup.teammate !== 'none' })];
}
function showBuildings(note = webglFailed ? '3D rendering is unavailable. This prototype needs a browser with WebGL2 and hardware acceleration enabled.' : '') {
  const list = Object.entries(buildings).map(([id, about]) => { const here = missionsAt(id); return { id, map: maps[id], about, missions: here.length, done: here.filter(bestAt).length }; });
  screens.buildings({ list, chosen: plannedMap, note });
}
const bestAt = id => bestFor({ map: missionMap(id), rules: missionRules(rules, id) });
function showMissions() {
  const list = missionsAt(plannedMap).map(id => ({ id, ...missions[id], best: bestAt(id) }));
  screens.missions({ map: resolveMap(plannedMap), list, custom: `${missionType(rulesAt(resolveMap(plannedMap), rules)).name.toLowerCase()} · ${rules.guardCount} guards`, planned: plannedMission, rules });
}
// Settings and the planning screen can change what these show.
function refreshScreen() {
  if (screens.current() === 'briefing') showBriefing({ keepFloor: true });
  if (screens.current() === 'buildings') showBuildings();
  if (screens.current() === 'missions') showMissions();
  if (screens.current() === 'setup') showSetup();
}
// Your own mission: what for, and against whom. The designed ones set all this themselves.
function showSetup() { const plan = planned(); screens.setup({ id: plannedMap, map: plan.map, rules: rulesAt(plan.map, rules) }); }
function keepBuilding(id) {
  plannedMap = id;
  try { localStorage.setItem('stealth-map-v1', id); } catch { /* Optional storage. */ }
}
// A building without designed missions goes straight to making your own.
function chooseBuilding(id) {
  if (!Object.hasOwn(maps, id)) return;
  keepBuilding(id);
  if (missionsAt(id).length) showMissions(); else chooseMission('custom');
}
function chooseMission(id) {
  plannedMission = Object.hasOwn(missions, id) ? id : null;
  try { localStorage.setItem('stealth-mission-v1', plannedMission ?? 'custom'); } catch { /* Optional storage. */ }
  if (plannedMission) { keepBuilding(missions[plannedMission].map); showBriefing(); } else showSetup();
}
function showPause() { screens.pause({ map, elapsed: formatClock(state.elapsed), seed: state.missionSeed, walk: state.goals.includes('walk') }); }
function resume() {
  if (state.status !== 'paused' || mapOpen || menuVisible) return;
  screens.hide(); state.status = 'active'; captureMouse();
}
let settingsWasActive = false;
const settingsMenu = createSettingsMenu({
  getSettings: () => playerSettings, setSettings: next => { playerSettings = next; saveSettings(playerSettings); applySettings(); },
  getBindings: () => bindings, setBindings: next => { bindings = next; lookup = actionLookup(bindings); saveBindings(bindings); renderHints(); },
  graphicsPanel: $('#graphics-panel'), gamePanel: $('#game-panel'), ruleRows: tab => tabRows[tab],
  onOpen: () => {
    if (mapOpen) toggleMap();
    menuVisible = true; settingsWasActive = state.status === 'active';
    if (settingsWasActive) state.status = 'paused';
    aimed = false; held.clear(); releaseMouse();
  },
  onClose: () => { menuVisible = false; if (settingsWasActive && state.status === 'paused') state.status = 'active'; if (screens.current()) refreshScreen(); else canvas.focus(); },
});
Object.assign(screenActions, {
  start: () => showBuildings(), chooseBuilding, missions: showMissions, choose: chooseMission, setup: showSetup, briefing: () => showBriefing(), changeSetup: (key, value) => { rules[key] = value; syncRules(); saveRules(); showSetup(); }, changeDifficulty: next => { Object.assign(rules, next); saveRules(); }, changeRoute, redraw: () => showBriefing({ keepFloor: true }), next: () => chooseMission(nextMission(map.mission?.id)), changeMission: (key, value) => { rules[key] = value; syncRules(); saveRules(); showBriefing({ keepFloor: true }); }, settings: () => settingsMenu.open(), planning: () => kitMenu.open('planning'), deploy: () => deploy(), retry: () => deploy({ again: true }), resume,
  loadout: () => kitMenu.open('inventory'),
  abort: () => { releaseMouse(); state.status = 'planning'; showBuildings(state.goals.includes('walk') ? '' : 'Mission aborted.'); },
});
$('#scan').addEventListener('click', () => {
  if (!mapOpen || state.status !== 'paused' || state.scanUntil > state.elapsed) return;
  if (state.budget < 250) return message('Not enough support funds. Choose more, or live tracking, when you plan the next mission.');
  state.budget -= 250; state.scanUntil = state.elapsed + 10;
  message('Intel pulse active: all guards tracked for 10 mission seconds.');
  $('#world').focus();
});
$('#cut-power').addEventListener('click',()=>{
  if(!mapOpen||state.status!=='paused')return;
  if(cutPower(state))message('Building power cut. Electric lights are off until the next deployment; daylight remains. N toggles night vision; T toggles thermals.');
  canvas.focus();
});
$('#export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, rules }, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = 'sandbox-rules.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  $('#rules-message').textContent = 'Rules exported. Share them, or keep them to load again.';
});
$('#import').addEventListener('click', () => $('#rules-file').click());
$('#rules-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 100000) throw new Error('Rules file is too large.');
    const data = JSON.parse(await file.text());
    if (data.version !== 1) throw new Error('Unsupported rules version.');
    rules = restoreSavedRules(data.rules); syncRules(); saveRules();
    $('#rules-message').textContent = 'Rules imported. Deploy again to apply mission setup.';
  } catch (error) { $('#rules-message').textContent = `Could not import: ${error.message}`; }
  event.target.value = '';
});
function pause() {
  if (mapOpen || menuVisible) return;
  if (state.status === 'active') { state.status = 'paused'; held.clear(); releaseMouse(); showPause(); }
  else if (state.status === 'paused') resume();
}
window.addEventListener('keydown', event => {
  // Tab always closes the kit menu, even when a click that re-drew it left focus outside it.
  if (event.code === 'Tab' && !event.shiftKey && kitMenu.isOpen()) { event.preventDefault(); if (!event.repeat) kitMenu.close(); return; }
  if (menuVisible) return;
  const action = lookup.get(event.code);
  if (mapOpen && (action === 'map' || action === 'floor')) {
    event.preventDefault();
    if (!event.repeat) { if (action === 'map') toggleMap(); else toggleFloor(); }
    return;
  }
  // Orders work with the map open too, so a paused moment is enough to give them.
  if ((action === 'mateGo' || action === 'mateFollow') && state.mate && (state.status === 'active' || mapOpen)) { event.preventDefault(); if (!event.repeat) orderMate(state, action === 'mateGo' ? 'go' : 'follow'); return; }
  if (event.code === 'Tab' && !event.shiftKey) {
    event.preventDefault();
    if (!event.repeat) openKit();
    return;
  }
  if (action === 'pause' && !event.repeat && !event.target.closest?.('input, select')) { pause(); return; }
  if (event.target.closest?.('input, select, button, a')) return;
  if (mapOpen) {
    const pan = { ArrowLeft: [.08, 0], ArrowRight: [-.08, 0], ArrowUp: [0, .08], ArrowDown: [0, -.08] }[event.code];
    if (pan) { event.preventDefault(); scene?.mapPan(...pan); }
    return;
  }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ControlLeft', 'ControlRight'].includes(event.code) || event.ctrlKey) event.preventDefault();
  held.add(event.code);
  if (event.repeat) return;
  if (action === 'view') toggleView();
  if (action === 'map') toggleMap();
  if (action === 'floor') toggleFloor();
  if (action === 'holster') { toggleHolster(state); aimed = false; firing = false; }
  if (['nightvision', 'thermal'].includes(action) && state.status === 'active' && !mapOpen) {
    const id = action;
    message(equip(state, id) ? `${state.inventory.vision === 'off' ? 'Normal vision' : items[id].name} active.` : `${items[id].name} not carried. Add it in loadout planning.`);
  }
  if (action === 'cover' && state.status === 'active' && !mapOpen) {
    const direction = scene?.aim(state).direction;
    if (direction) state.facing = [direction[0], direction[2]];
    // The prompt under the crosshair says how cover works; only a refusal needs words.
    const wasIn = !!state.playerCover, said = togglePlayerCover(state, map);
    message(!wasIn && !state.playerCover ? said : '');
  }
  if (action === 'peek' && state.status === 'active' && !mapOpen) setPlayerPeek(state, map, true);
  if (action === 'crouch' && state.status === 'active' && !mapOpen) { const before = state.crouched, said = toggleCrouch(state, map); if (state.crouched === before) message(said); }
  if (action === 'reload' && weaponReady(state, rules)) reload(state);
  if (action === 'aim') toggleAim();
  if (action === 'melee') melee();
  if (action === 'detonate') detonate();
  if (action?.startsWith('weapon')) equipSlot(Number(action.slice(6)));
  if (action === 'jump' && !mapOpen) jump(state, map);
  if (action === 'interact') {
    const target = interactionTarget(state, map), result = interact(state, map);
    if (result) message(result);
    if (target?.kind === 'door' && state.lockedDoors?.[target.index] && !state.doors[target.index]) heardEffect('doorLocked', doorCenter(map.doors[target.index]));
  }
});
window.addEventListener('keyup', event => { held.delete(event.code); if (lookup.get(event.code) === 'peek') setPlayerPeek(state, map, false); });
window.addEventListener('blur', () => { scene?.suspendScale(); held.clear(); firing = false; if (state.status === 'active') pause(); });
document.addEventListener('visibilitychange', () => {
  scene?.suspendScale();
  resetStats();
  if (document.hidden && state.status === 'active') pause();
});
showBuildings();
let previous = performance.now(), oldStatus = state.status;
const clock = createClock();
let shoveSaid = null, stepBefore = null, feelView = null, feelBefore = null;
// The building is not drawn behind a screen that hides it, and only now and then behind the pause
// screen, where it shows through but stands still.
let preparing = false, lastDrawn = -Infinity;
// Shaders are made ready first, side by side, so that the first picture does not freeze the page.
// If the browser never says they are, the picture is drawn anyway.
async function prepareScene() {
  preparing = true;
  try { await Promise.race([scene.prepare(state, rules, { exposure: graphics.exposure }), new Promise(resolve => setTimeout(resolve, 10000))]); }
  catch (error) { console.error(error); }
  finally { preparing = false; }
}
if (scene) prepareScene();
function worthDrawing(now) {
  if (preparing || kitMenu.isOpen()) return false;
  if (screens.current() && screens.current() !== 'loading' && (screens.covers() || now - lastDrawn < 250)) return false;
  lastDrawn = now; return true;
}
let displayVersion;
function frame(now) {
  const version = scene?.checkDisplay();
  if (version !== displayVersion) {
    displayVersion = version;
    if (statsActive) resetStats();
  }
  const eligible = Boolean((graphics.showStats || graphics.targetFps) && !kitMenu.isOpen() && scene && state.status === 'active' && view === 'first' && !mapOpen && !menuVisible && !preparing && !scene.capturingLight() && !screens.current() && !document.hidden && document.hasFocus());
  const collecting = graphics.showStats && eligible;
  if (graphics.targetFps && !eligible) scene?.suspendScale();
  if (!collecting && statsActive) resetStats();
  const jsStart = collecting ? performance.now() : 0;
  const frameTime = now - previous;
  if (collecting && statsActive) performanceStats.callback(frameTime);
  if (collecting) statsActive = true;
  const dt = Math.min(frameTime / 1000, 0.05); previous = now;
  const down = (action, ...extra) => held.has(bindings[action]) || extra.some(code => held.has(code));
  const localInput = {
    x: Number(down('right', 'ArrowRight')) - Number(down('left', 'ArrowLeft')),
    z: Number(down('back', 'ArrowDown')) - Number(down('forward', 'ArrowUp')),
    creep: down('creep', 'ControlRight'), running: down('run', 'ShiftRight'),
    peek: down('peek') && !menuVisible && !mapOpen, shove: down('shove') && !menuVisible && !mapOpen,
  };
  if (!menuVisible) scene?.look((Number(held.has('KeyL')) - Number(held.has('KeyJ'))) * dt * 1.5, (Number(held.has('KeyI')) - Number(held.has('KeyK'))) * dt * 1.2);
  const movement = scene?.movement(localInput.x, localInput.z) ?? [localInput.x, localInput.z];
  const gait = movementGait(state, localInput);
  // Acceleration and deceleration: shape the held direction into a direction plus a fraction of full speed.
  const frozen = state.status !== 'active' || !!state.playerCover;
  // The mission moves in steps of one length (src/steady.js); a frame runs however many are due.
  const simulationStart = collecting ? performance.now() : 0;
  let simulationSteps = 0;
  for (let due = clock.steps(dt); due > 0; due--) {
    if (collecting) simulationSteps++;
    stepBefore = remember(state); feelBefore = feelView;
    const shaped = shapeInput(feelState, { x: movement[0], z: movement[1] }, STEP, { smoothing: playerSettings.moveSmoothing, frozen });
    const input = { ...localInput, x: shaped.x, z: shaped.z, pace: shaped.pace };
    const before = [...state.player], topSpeed = topMoveSpeed(state, rules, gait);   // before the step, which may change who holds you
    stepMission(state, map, rules, STEP, input);
    if (state.rifleStrike?.pending && scene && state.elapsed>=state.rifleStrike.contact) {
      reportStrike(finishRifleStrike(state,map,rules,scene.aim(state)));
    }
    const feel = observeMotion(feelState, state, map, before, gait, topSpeed, STEP, { localX: localInput.x, bobScale: playerSettings.viewBob });
    feelView = feel.view;
    if (state.status === 'active') for (const step of feel.events) { state.events.push(step); }
    if (firing && weapons[state.inventory.equipped]?.automatic) shoot(now);
    if (waitingClick && (state.status !== 'active' || waitingClick !== state.inventory.equipped)) waitingClick = null;
    if (waitingClick && state.elapsed >= state.nextShot) { waitingClick = null; shoot(now); }
  }
  const simulationMs = collecting ? performance.now() - simulationStart : 0;
  const part = clock.part, bob = feelBefore && feelView ? Object.fromEntries(Object.keys(feelView).map(key => [key, feelBefore[key] + (feelView[key] - feelBefore[key]) * part])) : feelView;
  // Sound (src/audio.js, src/sound-plan.js): the player's ears follow the camera, the room sets the echo.
  const ears = playerEye(state), earsFacing = scene?.aim(state).direction ?? [0, 0, -1];
  audio.setListener(ears, earsFacing); audio.setRoom(roomReverb(map, ears)); audio.setWeaponVolume(rules.gunVolume);
  soundFrame(ears, dt);
  for (const effect of state.events.splice(0)) {
    if (effect.type === 'footstep') {
      // Guards may hear it (rule "Guards hear footsteps"), whether or not the sound is switched on.
      hearFootstep(state, map, rules, effect.position, effect.landing ? 'run' : effect.gait, effect.surface);
      if (playerSettings.footstepSounds) audio.step(effect.surface, effect.gait, effect.landing);
      continue;
    }
    // Guard gunfire, heard through whatever lies between (the same model guards use).
    if (effect.type === 'mate-shot') {
      for (const pellet of effect.shot.pellets) scene?.shotEffect(pellet, state);
      audio.shot('pistol', { position: effect.position, heard: hearing(state, map, effect.position, ears, 18 * speakerReach), suppressed: !!effect.shot.suppressed, subsonic: effect.subsonic });
      continue;
    }
    if (effect.type === 'guard-shot' && effect.origin) audio.shot(effect.gun ?? 'guard', { position: effect.origin, heard: hearing(state, map, effect.origin, ears, 18 * speakerReach) });
    if (effect.type === 'furniture-break') heardEffect(`break-${breakEffect(map, effect)}`, effect.position);
    else if (eventSounds[effect.type]) heardEffect(eventSounds[effect.type], effect.position);
    scene?.eventEffect(effect, state);
  }
  const facing = scene?.aim(state).direction; if (facing) state.facing = [facing[0], facing[2]];
  if (state.status === 'active') scene?.face(movement[0], movement[1]);
  const exposed=!state.playerCover||state.playerCover.peeking;
  // Keep the zoom inside the scope in hand (a DMR's LPVO stops at 4x).
  const scopeRange = equippedWeapon(state)?.scope;
  if (scopeRange) scopeZoom = Math.max(scopeRange[0], Math.min(scopeRange[1], scopeZoom));
  if (graphics.targetFps && eligible) scene.applyScale();
  const submissionStart = collecting ? performance.now() : 0;
  if (worthDrawing(now)) drawBetween(stepBefore, state, part, () => scene?.draw(state, rules, dt, { moving: feelState.pace > 0.05 && state.status === 'active', feel: state.status === 'active' ? bob : null, running: gait === 'run', firing: firing && state.status === 'active' && exposed, aimed:aimed&&exposed, scopeZoom, menuVisible, exposure: graphics.exposure, run, mateRun, performanceFrameId: collecting ? ++performanceFrameId : undefined }));
  const submitted = collecting && lastDrawn === now;
  const submissionMs = submitted ? performance.now() - submissionStart : 0;
  if (graphics.targetFps && eligible) {
    if (lastDrawn === now && state.status === 'active') scene.sampleScale(now);
    else scene.suspendScale();
  }
  // The scope overlay waits until the scope has come up to the eye (src/weapon-handling.js).
  const scoped = exposed && !menuVisible && !!scene?.scoped();
  captureStatus.hidden = !scene?.capturingLight();
  if (scene) $('#map-floor').value = String(scene.getFloor());
  if (mapOpen) {
    drawMapMarkers();
    $('#map-kills').textContent = `${state.kills} of ${state.guards.length}${state.surrenders ? `, ${state.surrenders} surrendered` : ''}`;
    $('#funds').textContent = `$${state.budget.toLocaleString()}`;
  }
  $('#scope-overlay').hidden = !scoped; $('#scope-zoom').textContent = `${scopeZoom}×`;
  $('#damage-overlay').style.opacity = state.hurtUntil > state.elapsed ? '0.45' : '0';
  $('#flash-overlay').style.opacity = Math.max(0, (state.flashUntil - state.elapsed) / 1.5) * 0.9;
  const equipped = state.inventory.equipped;
  document.body.classList.toggle('on-screen', !!screens.current() && screens.current() !== 'pause');
  if (state.shoveNote && state.shoveNote !== shoveSaid) { shoveSaid = state.shoveNote; message(shoveSaid.text, 3); }
  if (state.status === 'active') {
    observeMission(timelineHolder.current, state, rules);
    const reached = run && followRoute(run, state, map), say = routeNotes[reached?.note]?.say;
    if (say) message(`Point ${run.next}: ${say}`, 6);
  }
  drawRouteStatus(); watchMate();
  const busy = state.status !== 'active' || mapOpen || menuVisible;
  hud.capture(!screens.current() && view === 'first' && !captureFailed && !mapOpen && !menuVisible && !scoped && ['active', 'paused'].includes(state.status) && document.pointerLockElement !== canvas, { key: 'Click', label: 'to aim' });
  hud.draw({
    state, rules, map, settings: playerSettings, first: view === 'first', busy, mapOpen, aimed, hold: !busy && held.has(bindings.showHud), gait,
    floor: map.outside && !map.outside.inLot(state.player) ? map.outside.placeName(state.player) : map.levels?.reduce((nearest, floor) => Math.abs(floor.elevation - state.playerY) < Math.abs(nearest.elevation - state.playerY) ? floor : nearest).name,
  }, dt);
  // Aiming down the sights uses the gun's own sights, so the crosshair steps aside.
  const striking = state.rifleStrike && state.elapsed < state.meleeUntil;
  $('#crosshair').hidden = view !== 'first' || mapOpen || menuVisible || scoped || (aimed && !striking && exposed && !!weapons[equipped] && equipped !== 'minigun') || state.status !== 'active';
  $('#hit-marker').hidden = now > hitUntil;
  $('#cut-power').disabled=!mapOpen||state.powerOn===false;
  $('#cut-power').textContent=state.powerOn===false?'Building power cut':'Cut building power';
  $('#power-status').textContent=state.powerOn===false?'Electricity off. Daylight and battery-powered optics remain.':'Building electricity on. Cutting it lasts until the next deployment.';
  const pulseRemaining = Math.max(0, Math.ceil(state.scanUntil - state.elapsed));
  $('#scan').disabled = !mapOpen || state.status !== 'paused' || state.budget < 250 || pulseRemaining > 0;
  const scanStatus = pulseRemaining ? `Tracking guards · ${pulseRemaining}s remaining. Timer pauses with the map.` : state.budget < 250 ? 'Not enough support funds ($250 required).' : 'Reveal guards on every floor for 10 mission seconds.';
  if ($('#scan-status').textContent !== scanStatus) $('#scan-status').textContent = scanStatus;
  if (state.status !== oldStatus) {
    if (['captured', 'arrested', 'failed', 'complete'].includes(state.status)) {
      const success = state.status === 'complete';
      observeMission(timelineHolder.current, state, rules);   // whatever happened in the very last moment
      if (success && run) finishRun(run, map, state.extractedAt);
      kitMenu.close();
      releaseMouse(); held.clear();
      screens.debrief({ state, timeline: timelineHolder.current, map, results: success ? keepResult() : null, run, mateRun });
      message(success ? 'Mission complete.' : state.status === 'arrested' ? 'You were arrested.' : state.status === 'failed' ? 'The captive was killed.' : 'Health depleted. Replan your kit and try again.');
    }
    oldStatus = state.status;
  }
  const nearDoor = map.doors.some(d => distance(state.player, d.position) < 1.8);
  $('#world').setAttribute('data-interaction', nearDoor ? 'door' : '');
  if (submitted) {
    const jsMs = performance.now() - jsStart;
    const current = scene.renderStats();
    performanceStats.drawn(now, { id: performanceFrameId, simMs: simulationMs, submitMs: submissionMs, otherMs: Math.max(0, jsMs - simulationMs - submissionMs), jsMs, steps: simulationSteps });
    for (const result of scene.pollGpu()) performanceStats.gpu(result.id, result.ms);
    if (scene.gpuDisjoint()) performanceStats.clearGpu();
    if (now - statsUpdatedAt >= 500) {
      const stats = performanceStats.snapshot(2000), ms = value => value === null ? '—' : value.toFixed(1);
      const ratio = current.width / Math.max(1, canvas.getBoundingClientRect().width);
      renderStats.textContent = `${stats.fps === null ? '—' : stats.fps.toFixed(1)} FPS · frame p50 ${ms(stats.p50)} / p95 ${ms(stats.p95)} ms · hitches >50 ${stats.over50} / >100 ${stats.over100} · clamp lost ${ms(stats.lostMs)} ms · CPU sim ${ms(stats.simMs)} / submit ${ms(stats.submitMs)} / other ${ms(stats.otherMs)} / JS ${ms(stats.jsMs)} ms · GPU ${ms(stats.gpuMs)} ms (overlaps CPU) · ${current.calls} draws / ${current.triangles.toLocaleString()} submitted tris · ${current.width}×${current.height} (${ratio.toFixed(2)}×) · target ${graphics.targetFps || 'off'}${current.limited ? ' (Limited benefit)' : ''} · sun shadow ${current.shadows.size || 'off'}`;
      statsUpdatedAt = now;
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
