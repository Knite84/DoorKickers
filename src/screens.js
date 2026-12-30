// Full-viewport screens: the steps into a mission, briefing, pause, debrief and loading.
// They are plain DOM inside #screens and know nothing about the simulation;
// main.js gives them data and handles the callbacks.
import { drawArea, drawPlan, drawRoute, routeColors } from './plan-view.js';
import { attachRouteEditor, routeBar } from './route-editor.js';
import { hereNow, mateNow, planningState, routeLegs, routeLength, routeStart } from './route.js';
import { missionResult, summarize } from './debrief.js';
import { recordResult } from './records.js';
import { weaponSpec, weaponKey } from './kit.js';
import { goalsAt, missionType, missionTypes, objectiveMarks } from './objectives.js';
import { difficulties, difficultyOf, difficultyRules, ruleText, schema } from './rules.js';
import { missions, missionMap, missionsAt, nextMission } from './missions.js';
import { flowSteps } from './flow-steps.js';

const esc = text => String(text).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
// A plan drawn in ink on paper, without names; and the darker print the route is drawn on.
const ink = { wall: '#3a3026', rail: '#a8977f', door: '#b98a35', window: '#5d97a8', stair: '#c9bba4', mark: '#c2541f', exit: '#2f7d4a', label: null };
const print = { wall: '#d8c9ae', rail: '#8a7a66', stair: '#7d6e5b', label: '#c3b39a' };
const capital = text => text[0].toUpperCase() + text.slice(1);
const options = (list, chosen) => list.map(([value, text]) => `<option value="${esc(value)}"${String(value) === String(chosen) ? ' selected' : ''}>${esc(text)}</option>`).join('');
const pick = (rule, label, list, chosen, more = '') => `<select data-rule="${rule}" aria-label="${label}"${more}>${options(list, chosen)}</select>`;
const entryName = (id, place) => place.label ?? (id === 'courtyard' ? 'Courtyard approach' : 'West Gallery infiltration');
const weathers = ['clear', 'rain', 'fog'].map(id => [id, capital(id)]);
// Chosen on more than one screen, so each is written once.
const pickTime = rules => pick('timeOfDay', 'Time of day', ['day', 'dusk', 'night'].map(id => [id, capital(id)]), rules.timeOfDay);
const pickWeather = rules => pick('weather', 'Weather', weathers, rules.weather);
const pickWayIn = (map, rules, label = 'Way in') => pick('entryPoint', label, Object.entries(map.entries ?? {}).map(([id, place]) => [id, entryName(id, place)]), rules.entryPoint);
// The floor a plan should open on: where the goal is, or where you come in.
const floorOf = (map, place) => Math.max(0, (map.levels ?? [{ elevation: 0 }]).findIndex(level => level.elevation >= (place?.elevation ?? 0) - 0.01));

// The result figures; without records to compare with, just the values.
const missionRows = (state, timeline, results) => results?.rows ?? recordResult({}, {}, missionResult(state, timeline)).rows.map(row => ({ ...row, improved: false }));

export function createScreens(root, callbacks) {
  let current = null, covers = false, floor = 0;
  const routeMemory = { player: {}, mate: {} };   // what was chosen and cleared in the route editor
  let drawing = 'player';   // whose route the briefing edits
  let tuning = false;       // whether the guards' own sliders are open under the difficulty

  // How good the guards are. Both screens of the objective step show it, since it goes for the
  // designed missions as well as for your own.
  function difficultyBar(rules) {
    const chosen = difficultyOf(rules);
    const tune = key => {
      const field = schema[key], id = `tune-${key}`;
      return typeof field.value === 'boolean' ? `<label class="tune is-switch"><input type="checkbox" data-tune="${key}"${rules[key] ? ' checked' : ''}>${esc(field.label)}</label>`
        : `<div class="tune"><label for="${id}">${esc(field.label)}</label><output for="${id}">${ruleText(key, rules[key])}</output><input id="${id}" type="range" data-tune="${key}" min="${field.min}" max="${field.max}" step="${field.step}" value="${rules[key]}"></div>`;
    };
    return `<section class="difficulty" aria-label="Difficulty"><div class="difficulty-pick" role="group" aria-label="Difficulty"><h3>Difficulty</h3>${Object.keys(difficulties).map(name => `<button data-difficulty="${name}" aria-pressed="${name === chosen}">${name}</button>`).join('')}<span role="status">${chosen ? '' : 'Your own mix'}</span></div>
      <details${tuning ? ' open' : ''}><summary>Advanced</summary><div class="tunes">${[...difficultyRules].sort((a, b) => (typeof schema[a].value === 'boolean') - (typeof schema[b].value === 'boolean')).map(tune).join('')}</div></details></section>`;
  }
  // Changes in place, so that the page does not jump while a slider is moved.
  function wireDifficulty(screen, start) {
    const bar = screen.querySelector('.difficulty'), rules = { ...start };
    const change = next => {
      Object.assign(rules, next); callbacks.changeDifficulty(next);
      const chosen = difficultyOf(rules);
      for (const button of bar.querySelectorAll('[data-difficulty]')) button.setAttribute('aria-pressed', String(button.dataset.difficulty === chosen));
      bar.querySelector('[role=status]').textContent = chosen ? '' : 'Your own mix';
      for (const control of bar.querySelectorAll('[data-tune]')) {
        const key = control.dataset.tune;
        if (control.type === 'checkbox') control.checked = rules[key];
        else { control.value = rules[key]; bar.querySelector(`output[for="${control.id}"]`).textContent = ruleText(key, rules[key]); }
      }
    };
    for (const button of bar.querySelectorAll('[data-difficulty]')) button.addEventListener('click', () => change(difficulties[button.dataset.difficulty]));
    for (const control of bar.querySelectorAll('[data-tune]')) control.addEventListener('input', () => change({ [control.dataset.tune]: control.type === 'checkbox' ? control.checked : Number(control.value) }));
    bar.querySelector('details').addEventListener('toggle', event => { tuning = event.target.open; });
  }
  function mount(name, html, { light = false } = {}) {
    root.replaceChildren();
    const screen = document.createElement('div');
    screen.className = `screen${light ? ' is-light' : ''}`; screen.dataset.screen = name;
    screen.innerHTML = html;
    root.append(screen); current = name; covers = !light;
    for (const button of screen.querySelectorAll('[data-action]')) button.addEventListener('click', () => callbacks[button.dataset.action]?.());
    (screen.querySelector('[data-autofocus]') ?? screen.querySelector('button'))?.focus();
    return screen;
  }

  // The neighborhood map, where a click on a mark starts you there.
  const areaPlan = map => `<canvas class="area-plan" width="700" height="780" aria-label="Map of ${esc(map.name)}. Click a mark to start there."></canvas>`;
  function wireArea(canvas, map, rules) {
    const ctx = canvas.getContext('2d'), spots = ctx ? drawArea(ctx, map, canvas.width, canvas.height, map.extractions && rules.objective !== 'walk' ? { entryExitColor: '#397d65' } : {}, rules.entryPoint) : [];
    const under = event => { const box = canvas.getBoundingClientRect(), k = canvas.width / box.width, x = (event.clientX - box.left) * k, y = (event.clientY - box.top) * k; return spots.find(spot => Math.hypot(spot.x - x, spot.y - y) < 22); };
    canvas.addEventListener('pointermove', event => { canvas.style.cursor = under(event) ? 'pointer' : ''; });
    canvas.addEventListener('click', event => { const spot = under(event); if (spot) callbacks.changeMission('entryPoint', spot.id); });
  }
  // Planning a walk: where to start, by the list or on the map itself, and the light and weather.
  function walkPlan(map, rules) {
    const screen = mount('briefing', `<div class="screen-card setup-card">${flowSteps('plan')}<h2>Take a walk: ${esc(map.name)}</h2>
      <div class="briefing-grid"><div class="paper-plan">${areaPlan(map)}</div>
      <div class="setup-fields is-single"><p>Walk the streets and the shore, and go into ${esc(map.house)}. The other houses are closed, and nobody is on guard.</p><label>Start at${pickWayIn(map, rules, 'Start at')}</label><label>Time of day${pickTime(rules)}</label><label>Weather${pickWeather(rules)}</label></div></div>
      <div class="screen-actions row"><button class="secondary" data-action="setup">Back</button><button class="primary" data-action="planning" data-autofocus>Choose kit</button></div></div>`);
    wireArea(screen.querySelector('canvas'), map, rules);
    for (const control of screen.querySelectorAll('[data-rule]')) control.addEventListener('change', () => { const key = control.dataset.rule; callbacks.changeMission(key, control.value); root.querySelector(`[data-rule="${key}"]`)?.focus(); });
  }

  const api = {
    current: () => current,
    covers: () => covers,   // whether the open screen hides the building behind it
    hide() { root.replaceChildren(); current = null; covers = false; },

    // The first step, and what the page opens on: where to go. `list` has each building's map, a
    // line about it, and how many designed missions it has and how many of
    // those are done. `note` is said above them.
    buildings({ list, chosen, note = '' }) {
      const screen = mount('buildings', `<div class="screen-table is-wide"><header>${flowSteps('location')}<h2>Choose location</h2>${note ? `<p class="screen-note" role="status">${esc(note)}</p>` : ''}</header>
        <div class="mission-list building-list">${list.map(({ id, map, about, missions, done }) => `<button class="mission-pick" data-building="${id}"${id === chosen ? ' data-autofocus' : ''}><canvas width="640" height="480" aria-hidden="true"></canvas><strong>${esc(map.name)}</strong><span>${esc(about)}</span><small>${map.area ? `${map.area.lots.length} houses, one open` : (map.levels?.length ?? 1) > 1 ? `${map.levels.length} floors` : '1 floor'}</small><b>${missions ? `${missions} missions${done ? `, ${done} done` : ''}, or your own` : map.area ? 'Your own mission, or a walk' : 'Set up your own mission'}</b></button>`).join('')}</div>
        <div class="mission-more is-back"><button class="secondary" data-action="settings">Settings</button></div></div>`);
      for (const button of screen.querySelectorAll('[data-building]')) {
        const { map } = list.find(item => item.id === button.dataset.building), canvas = button.querySelector('canvas'), ctx = canvas.getContext('2d');
        button.addEventListener('click', () => callbacks.chooseBuilding(button.dataset.building));
        if (ctx && map.area) drawArea(ctx, map, canvas.width, canvas.height, { label: null });
        else if (ctx) drawPlan(ctx, map, floorOf(map, map.entries?.courtyard), canvas.width, canvas.height, ink, []);
      }
    },

    // What to do in the chosen building `map`: its designed missions, and the way to make your
    // own. `list` comes from src/missions.js, plus each one's best.
    missions({ map, list, custom, planned, rules }) {
      const time = value => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(Math.floor(value % 60)).padStart(2, '0')}`;
      const met = { noKills: 'Killed nobody', unseen: 'Never identified' };
      const next = list.find(item => !item.best)?.id;
      const screen = mount('missions', `<div class="screen-table"><header>${flowSteps('objective')}<h2>Choose objective</h2><p>${esc(map.name)}: pick a mission here, or set up your own.</p></header>
        <div class="mission-list">${list.map((item, i) => `<button class="mission-pick${item.best ? ' is-done' : ''}" data-mission="${item.id}"${item.id === (next ?? planned) ? ' data-autofocus' : ''}><canvas width="640" height="400" aria-hidden="true"></canvas><strong>${esc(item.name)}</strong><b>${esc(item.goal)}</b><span>${esc(item.hook)}</span><small>${esc(capital(item.rules.timeOfDay))} · ${item.rules.guardCount} guards${item.rules.armoredGuards ? `, ${item.rules.armoredGuards} armored` : ''}</small><em>${item.best && Number.isFinite(item.best.seconds) ? [`Done · best ${time(item.best.seconds)}`, ...Object.keys(met).filter(key => item.best.challenges?.includes?.(key)).map(key => met[key])].join(' · ') : 'Not finished yet'}</em></button>`).join('')}</div>
        <div class="mission-more"><button class="mission-pick is-custom" data-mission="custom"><strong>Custom mission</strong><span>Any goal and guards you like, in this building. Now: ${esc(custom)}.</span></button><button class="secondary" data-action="start">Back</button></div>${difficultyBar(rules)}</div>`);
      wireDifficulty(screen, rules);
      for (const button of screen.querySelectorAll('[data-mission]')) button.addEventListener('click', () => callbacks.choose(button.dataset.mission));
      // Each card shows its own floor plan: the way in, the way out and where to look.
      for (const canvas of screen.querySelectorAll('.mission-pick canvas')) {
        const ctx = canvas.getContext('2d'), site = missionMap(canvas.parentElement.dataset.mission), marks = objectiveMarks(site, site.mission.rules);
        if (ctx) drawPlan(ctx, site, floorOf(site, marks[0] ?? site.entries.courtyard), canvas.width, canvas.height, ink, marks);
      }
    },

    // Your own mission in the chosen building: `map`, and the rules. `id` is the building's.
    // The way in and the weather are chosen on the next screen, for every kind of mission.
    setup({ id, map, rules }) {
      const goal = missionTypes[rules.objective] ? rules.objective : 'archive', marks = objectiveMarks(map, rules), upTo = n => Array.from({ length: n + 1 }, (_, i) => [i, i]);
      const field = (label, control) => `<label>${label}${control}</label>`;
      const screen = mount('setup', `<div class="screen-card setup-card">${flowSteps('objective')}<h2>Choose objective: ${esc(map.name)}</h2>
        <div class="briefing-grid"><div class="paper-plan"><canvas width="720" height="540" aria-hidden="true"></canvas><p>${esc(goal === 'archive' ? map.description ?? missionTypes.archive.brief : missionTypes[goal].brief)}</p></div>
        <div class="setup-fields">${field('Goal', pick('objective', 'Goal', goalsAt(map).map(([id, type]) => [id, type.name]), goal, ' data-autofocus'))}
          ${field('Time of day', pickTime(rules))}
          ${goal === 'walk' ? '</div></div>' : `${field('Guards', pick('guardCount', 'Guards', upTo(8), rules.guardCount))}${field('How many wear armor', pick('armoredGuards', 'How many wear armor', upTo(rules.guardCount), Math.min(rules.armoredGuards, rules.guardCount)))}
          ${field('Their armor', pick('armorType', 'Their armor', [['mixed', 'Mixed'], ['vest', 'Vests that stop handguns'], ['plate', 'Plates that stop most rifles']], rules.armorType, rules.armoredGuards && rules.guardCount ? '' : ' disabled'))}${field('Their guns', pick('guardGuns', 'Their guns', [['mixed', 'Mixed'], ['pistols', 'Pistols'], ['smgs', 'Submachine guns']], rules.guardGuns, rules.guardCount ? '' : ' disabled'))}</div></div>
        ${difficultyBar(rules)}`}
        <div class="screen-actions row"><button class="secondary" data-action="${missionsAt(id).length ? 'missions' : 'start'}">Back</button><button class="primary" data-action="briefing">Plan operation</button></div></div>`);
      if (goal !== 'walk') wireDifficulty(screen, rules);
      const canvas = screen.querySelector('canvas'), ctx = canvas.getContext('2d');
      if (ctx) drawPlan(ctx, map, floorOf(map, marks[0] ?? map.entries?.[rules.entryPoint]), canvas.width, canvas.height, ink, marks, rules.entryPoint);
      for (const control of screen.querySelectorAll('[data-rule]')) control.addEventListener('change', () => {
        const key = control.dataset.rule;
        callbacks.changeSetup(key, typeof schema[key].value === 'number' ? Number(control.value) : control.value);
        root.querySelector(`[data-rule="${key}"]`)?.focus();
      });
    },

    // `best` is the personal-best entry for this map, goal and guard count, if there is one.
    // `route` and `mateRoute` are the drawn points; every change goes to callbacks.changeRoute.
    briefing({ map, rules, loadout, weapons, best = null, keepFloor = false, route = [], mateRoute = [] }) {
      if (rules.objective === 'walk') return walkPlan(map, rules);
      const levels = map.levels ?? [{ name: 'Ground floor', elevation: 0 }];
      // A designed mission opens on the floor its goal is on; otherwise, the floor you enter.
      const opens = (map.mission && objectiveMarks(map, rules)[0]) ?? map.entries?.[rules.entryPoint];
      if (!keepFloor) floor = floorOf(map, opens);
      floor = Math.min(floor, levels.length - 1);   // the map may have changed since
      const entry = map.entries?.[rules.entryPoint], carried = Object.entries(loadout.weapons).filter(([, w]) => w.carried).map(([id]) => (weaponSpec(weaponKey(loadout, id)) ?? weapons[id]).name);
      const goal = missionType(rules), goalId = missionTypes[rules.objective] ? rules.objective : 'archive', marks = objectiveMarks(map, rules);
      const mission = map.mission;
      const team = rules.teammate !== 'none';
      if (!team || !keepFloor) drawing = 'player';
      const limits = [0, 1, 2, 3, 5, 10, 15, 20]; if (mission && !limits.includes(mission.par)) limits.push(mission.par); if (!limits.includes(rules.challengeMinutes)) limits.push(rules.challengeMinutes);
      limits.sort((a, b) => a - b);
      const funds = [...new Set([0, 500, 1000, 2500, 5000, 10000, rules.budget])].sort((a, b) => a - b).map(amount => [amount, amount ? ruleText('budget', amount) : 'None']);
      const armor = { vest: 'handgun vests', plate: 'rifle plates' }[rules.armorType] ?? 'vests or plates', armored = Math.min(rules.armoredGuards, rules.guardCount);
      const fact = (label, value, note = '', more = '') => `<dt>${label}</dt><dd${more}>${value}${note ? `<small>${esc(note)}</small>` : ''}</dd>`;
      const held = marks.length > 1 ? `Held in one of: ${marks.map(mark => mark.label).join(', ')}` : marks[0]?.label ?? '';
      const screen = mount('briefing', `<div class="screen-card briefing-card">${flowSteps('plan')}<h2>Plan operation: ${esc(mission?.name ?? map.name)}</h2>
        <p class="brief">${esc(mission ? mission.brief : goalId === 'archive' ? map.description ?? 'Retrieve the archive and extract. Doors and destructible partitions are alternative routes through the same guarded building.' : goal.brief)}</p>
        <div class="briefing-grid">${map.area ? '<div>' : ''}<div class="plan-box"><div class="plan-floors" role="group" aria-label="Floor">${levels.map((level, i) => `<button data-floor="${i}" aria-pressed="${i === floor}">${esc(level.name)}</button>`).join('')}</div><canvas width="800" height="560" aria-label="Floor plan of ${esc(map.name)}. Click to draw a route."></canvas>${team ? `<div class="plan-floors route-people" role="group" aria-label="Whose route">${[['player', 'Your route'], ['mate', "Teammate's route"]].map(([id, name]) => `<button data-person="${id}" aria-pressed="${id === drawing}">${name}</button>`).join('')}</div>` : ''}${routeBar}
          <ul class="plan-key"><li><i style="--k:#f3bb7c"></i>Your way in</li><li><i class="ring" style="--k:#f3bb7c"></i>Where to look</li><li><i class="ring" style="--k:#8fe3a8"></i>The way out</li><li><i style="--k:${routeColors.plan}"></i>Your route</li>${team ? `<li><i style="--k:${routeColors.mate}"></i>Your teammate's</li>` : ''}<li><i class="bar" style="--k:#e5c98a"></i>Door</li><li><i class="bar" style="--k:#7fc2d0"></i>Window</li></ul></div>${map.area ? `<div class="paper-plan">${areaPlan(map)}</div></div>` : ''}
        <div>${mission ? `<h3>What we know</h3><ul class="intel">${mission.intel.map(line => `<li>${esc(line)}</li>`).join('')}</ul>` : ''}<dl class="fact-list">${fact('Goal', esc(mission ? mission.goal : goal.name), held)}
        ${fact('Guards', `${rules.guardCount}${armored ? `, ${armored} in ${armor}` : ', no armor'}`, !rules.guardCount ? '' : { pistols: 'They carry pistols.', smgs: 'They carry submachine guns.' }[rules.guardGuns] ?? 'Pistols, and some may carry submachine guns.')}${fact('Time', esc(capital(rules.timeOfDay)))}
        ${fact('Weather', pickWeather(rules))}${fact('Way in', pickWayIn(map, rules), map.area ? 'Click a mark to start there. Every marked arrival is also an extraction point once your objectives are complete.' : '')}
        ${map.rules?.teammate ? fact('Team', 'On your own') : fact('Team', pick('teammate', 'Team', [['none', 'On your own'], ['quiet', 'A teammate who holds fire'], ['armed', 'A teammate who shoots on sight']], rules.teammate), team ? `${rules.teammate === 'quiet' ? 'They shoot once you do, or once somebody is found.' : 'Gunfire brings guards.'} They carry a sidearm set up like yours, and stop at marked points until your go.` : '')}
        ${fact('Challenges', `<label><input type="checkbox" data-rule="challengeNoKills"${rules.challengeNoKills ? ' checked' : ''}>Kill nobody</label><label><input type="checkbox" data-rule="challengeUnseen"${rules.challengeUnseen ? ' checked' : ''}>Never identified</label><label>Time limit ${pick('challengeMinutes', 'Time limit', limits.map(minutes => [minutes, minutes ? `${minutes} min${minutes === mission?.par ? ' (suggested)' : ''}` : 'None']), rules.challengeMinutes)}</label>`, '', ' class="challenge-picks"')}
        ${fact('Intel and support', `<label>Funds ${pick('budget', 'Support funds', funds, rules.budget)}</label><label><input type="checkbox" data-rule="showVision"${rules.showVision ? ' checked' : ''}>What guards can see</label><label><input type="checkbox" data-rule="showRoutes"${rules.showRoutes ? ' checked' : ''}>Patrol routes</label><label><input type="checkbox" data-rule="fullIntel"${rules.fullIntel ? ' checked' : ''}>Every guard, live</label>`, 'For the map. Funds buy intel pulses.', ' class="challenge-picks"')}
        ${fact('Your best', best ? esc(best) : 'Not finished yet')}${fact('Carrying', esc(carried.join(', ') || 'Nothing'))}</dl></div></div>
        <div class="screen-actions row"><button class="secondary" data-action="${mission ? 'missions' : 'setup'}">Back</button><button class="primary" data-action="planning" data-autofocus>Choose kit</button></div></div>`);
      if (map.area) wireArea(screen.querySelector('.area-plan'), map, rules);
      const canvas = screen.querySelector('.plan-box canvas'), ctx = canvas.getContext('2d');
      // The other person's route stays in view behind the one being drawn.
      const other = !team ? null : drawing === 'player' ? { owner: 'mate', points: mateRoute } : { owner: 'player', points: route };
      if (other) other.legs = other.points.length ? routeLegs(planningState(map), map, routeStart(map, rules.entryPoint, other.owner), other.points) : [];
      const editor = attachRouteEditor({ owner: drawing, canvas, bar: screen.querySelector('.route-bar'), map, entryPoint: rules.entryPoint, points: drawing === 'mate' ? mateRoute : route, getFloor: () => floor, onChange: points => callbacks.changeRoute(points, drawing), memory: routeMemory[drawing],
        drawBase: () => { const fit = drawPlan(ctx, map, floor, canvas.width, canvas.height, print, marks, rules.entryPoint); if (other) drawRoute(ctx, fit, floor, { ...other, faded: true }); return fit; } });
      const { draw } = editor;
      for (const control of screen.querySelectorAll('[data-rule]')) control.addEventListener('change', () => {
        const key = control.dataset.rule, value = control.type === 'checkbox' ? control.checked : typeof schema[key].value === 'number' ? Number(control.value) : control.value;
        callbacks.changeMission(key, value);
        root.querySelector(`[data-rule="${key}"]`)?.focus();
      });
      for (const button of screen.querySelectorAll('[data-person]')) button.addEventListener('click', () => {
        drawing = button.dataset.person; callbacks.redraw();
        root.querySelector(`[data-person="${drawing}"]`)?.focus();
      });
      for (const button of screen.querySelectorAll('[data-floor]')) button.addEventListener('click', () => {
        floor = Number(button.dataset.floor); draw();
        for (const other of screen.querySelectorAll('[data-floor]')) other.setAttribute('aria-pressed', String(other === button));
      });
      draw();
    },

    pause({ map, elapsed, seed, walk = false }) {
      mount('pause', `<div class="screen-card narrow"><h2>Paused</h2><p>${esc(map.mission?.name ?? map.name)} · ${elapsed}${seed ? `<br>Seed ${esc(seed)}` : ''}</p>
        <div class="screen-actions"><button class="primary" data-action="resume" data-autofocus>Resume</button><button class="secondary" data-action="loadout">Your kit</button><button class="secondary" data-action="settings">Settings</button><button class="secondary" data-action="abort">${walk ? 'End the walk' : 'Abort mission'}</button></div></div>`, { light: true });
    },

    // `results` comes from recordResult (src/records.js), for finished missions only.
    // `run` is the route and the way really taken (src/route.js); `mateRun` is your teammate's.
    debrief({ state, timeline, map, results = null, run = null, mateRun = null }) {
      const s = summarize(state, timeline), success = s.outcome === 'success', ending = success ? 'Your way through.' : s.arrested ? 'You were arrested.' : s.captiveLost ? 'The captive was killed.' : 'You were downed.';
      const done = missionType({ objective: state.goals?.[0] });
      const onward = success ? nextMission(map.mission?.id) : null;
      const last = s.arrested ? 'Arrested.' : s.captiveLost ? 'The captive was killed.' : 'Downed.';
      const levels = map.levels ?? [{ name: 'Ground floor' }], planned = run?.points.length ?? 0;
      const mateWalked = mateRun ? [...mateRun.track, mateNow(state)] : [];
      const walked = run ? [...run.track, hereNow(state)] : [], distance = Math.round(routeLength([{ path: walked }]));
      const screen = mount('debrief', `<div class="screen-card outcome-${s.outcome}"><p class="debrief-where">${esc(map.mission?.name ?? done.name)} · ${esc(map.name)}</p><h2>${ending}</h2>
        <p>${success && map.mission ? esc(map.mission.success) : success ? { rescue: 'You brought the captive out.', clear: 'Building cleared and extraction reached.' }[state.goals?.[0]] ?? 'Archive retrieved and extraction reached.' : s.captiveLost ? 'Your shots, blasts and fire can hurt them. Move them away from the fighting, or ask them to wait.' : s.arrested ? 'A guard held you for too long. Stay out of sight, run before they have a firm hold, draw a weapon, or use a flashbang.' : 'Health depleted. Try cover, different gear, a med kit, or different rules.'}</p>
        <div class="stat-grid results">${missionRows(state, timeline, results).map(row => `<div class="stat${row.improved ? ' is-best' : ''}"><strong>${esc(row.text)}</strong><span>${esc(row.label)}</span>${!results ? '' : `<em>${row.improved ? 'New best' : row.first ? 'First result' : row.value === row.best ? 'Equals your best' : `Best: ${esc(row.bestText)}`}</em>`}</div>`).join('')}</div>
        ${s.mate ? `<p class="mate-fate" data-fate="${s.mate}">${{ out: success ? 'Your teammate got out with you.' : 'Your teammate was still standing.', left: 'You had to leave your teammate behind.', lost: 'Your teammate was killed.' }[s.mate]}${state.mate.kills ? ` They put down ${state.mate.kills}.` : ''}</p>` : ''}
        ${s.challenges.length ? `<ul class="challenge-results">${s.challenges.map(item => `<li data-met="${success && !item.broken}">${esc(item.label)}<b>${item.broken ? 'Broken' : !success ? 'Not finished' : results?.newChallenges.includes(item.key) ? 'Met · first time' : 'Met'}</b></li>`).join('')}</ul>` : ''}
        <div class="${run ? 'debrief-grid' : ''}"><div><h3>What happened</h3><ol class="timeline">${timeline.events.map(e => `<li data-kind="${e.kind}"><time>${e.clock}</time><span>${esc(e.text)}</span></li>`).join('')}${success ? '' : `<li data-kind="danger"><time>${s.time}</time><span>${last}</span></li>`}</ol></div>
        ${run ? `<div class="plan-box"><div class="plan-floors" role="group" aria-label="Floor">${levels.map((level, i) => `<button data-floor="${i}">${esc(level.name)}</button>`).join('')}</div><canvas width="800" height="560" aria-label="The way you went"></canvas><p class="route-status"><b style="color:${routeColors.track}">White: the way you went, ${distance} m.</b>${planned ? ` <b style="color:${routeColors.plan}">Pink: your plan, ${Math.round(routeLength(run.legs))} m.</b> You reached ${run.reached} of ${planned} points.` : ' You had no route drawn.'}${mateRun ? ` <b style="color:${routeColors.mate}">Blue: your teammate, ${Math.round(routeLength([{ path: mateWalked }]))} m.</b>` : ''}</p></div>` : ''}</div>
        <div class="screen-actions row"><button class="secondary" data-action="start">Choose location</button><button class="${success && !onward ? 'primary' : 'secondary'}" data-action="planning"${success && !onward ? ' data-autofocus' : ''}>Choose kit</button>${onward ? `<button class="primary" data-action="next" data-autofocus>Next: ${esc(missions[onward].name)}</button>` : ''}<button class="${success ? 'secondary' : 'primary'}" data-action="retry"${success ? '' : ' data-autofocus'}>${success ? 'Play again' : 'Try again'}</button></div></div>`);
      if (!run) return;
      const canvas = screen.querySelector('canvas'), ctx = canvas.getContext('2d'), buttons = [...screen.querySelectorAll('[data-floor]')];
      const show = level => {
        buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === level)));
        if (!ctx) return;
        const fit = drawPlan(ctx, map, level, canvas.width, canvas.height, print, [], state.entryPoint);
        if (mateRun) drawRoute(ctx, fit, level, { owner: 'mate', points: mateRun.points, track: mateWalked, ended: s.mate === 'lost' ? mateWalked.at(-1) : null });
        drawRoute(ctx, fit, level, { legs: run.legs, points: run.points, track: walked, ended: success ? null : walked.at(-1) });
      };
      buttons.forEach((button, i) => button.addEventListener('click', () => show(i)));
      show(Math.max(0, Math.min(levels.length - 1, Math.round((state.playerY ?? 0) / 3.2))));
    },

    // Shows the named stages and returns { stage(index), finish() } to drive them.
    loading(labels) {
      const screen = mount('loading', `<div class="screen-card narrow"><h2>Getting ready</h2><ol class="loading-stages">${labels.map(label => `<li>${esc(label)}</li>`).join('')}</ol><div class="loading-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div></div></div></div>`);
      const items = [...screen.querySelectorAll('.loading-stages li')], bar = screen.querySelector('.loading-bar');
      const set = index => {
        items.forEach((item, i) => { item.classList.toggle('is-done', i < index); item.classList.toggle('is-active', i === index); });
        const percent = Math.round(100 * index / items.length);
        bar.firstElementChild.style.width = `${percent}%`; bar.setAttribute('aria-valuenow', String(percent));
      };
      set(0);
      return { stage: set, finish: () => set(items.length) };
    },
  };
  return api;
}
