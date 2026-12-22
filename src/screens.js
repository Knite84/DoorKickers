// Full-viewport screens: main menu, briefing, pause, debrief and loading.
// They are plain DOM inside #screens and know nothing about the simulation;
// main.js gives them data and handles the callbacks.
import { drawPlan, drawRoute, routeColors } from './plan-view.js';
import { attachRouteEditor, routeBar } from './route-editor.js';
import { hereNow, mateNow, planningState, routeLegs, routeLength, routeStart } from './route.js';
import { missionResult, summarize } from './debrief.js';
import { recordResult } from './records.js';
import { weaponSpec, weaponKey } from './kit.js';
import { missionType, missionTypes, objectiveMarks } from './objectives.js';
import { schema } from './rules.js';
import { missions, nextMission } from './missions.js';

const esc = text => String(text).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const arrow = '<span>↗</span>';

// The result figures; without records to compare with, just the values.
const missionRows = (state, timeline, results) => results?.rows ?? recordResult({}, {}, missionResult(state, timeline)).rows.map(row => ({ ...row, improved: false }));

export function createScreens(root, callbacks) {
  let current = null, floor = 0;
  const routeMemory = { player: {}, mate: {} };   // what was chosen and cleared in the route editor
  let drawing = 'player';   // whose route the briefing edits
  function mount(name, html, { light = false } = {}) {
    root.replaceChildren();
    const screen = document.createElement('div');
    screen.className = `screen${light ? ' is-light' : ''}`; screen.dataset.screen = name;
    screen.innerHTML = html;
    root.append(screen); current = name;
    for (const button of screen.querySelectorAll('[data-action]')) button.addEventListener('click', () => callbacks[button.dataset.action]?.());
    (screen.querySelector('[data-autofocus]') ?? screen.querySelector('button'))?.focus();
    return screen;
  }

  const api = {
    current: () => current,
    hide() { root.replaceChildren(); current = null; },

    menu(note = '') {
      mount('menu', `<div class="screen-card narrow"><div class="title-mark">A STEALTH SANDBOX</div><div class="title-line">UNTITLED</div>
        <p class="muted">Plan your entry. Choose your kit. Find your way.</p>
        ${note ? `<p>${esc(note)}</p>` : ''}
        <div class="screen-actions"><button class="primary" data-action="start" data-autofocus>Start a mission ${arrow}</button><button class="secondary" data-action="settings">Settings</button></div></div>`);
    },

    // The designed missions, and the way to make your own. `list` is src/missions.js plus each one's best.
    missions({ list, custom, planned }) {
      const time = value => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(Math.floor(value % 60)).padStart(2, '0')}`;
      const met = { noKills: 'Killed nobody', unseen: 'Never identified' };
      const next = list.find(item => !item.best)?.id;
      const screen = mount('missions', `<div class="screen-card"><div class="eyebrow">CHOOSE A MISSION</div><h2>Martelli House</h2>
        <div class="mission-list">${list.map((item, i) => `<button class="mission-pick${item.best ? ' is-done' : ''}" data-mission="${item.id}"${item.id === (next ?? planned) ? ' data-autofocus' : ''}><span class="eyebrow">${i + 1} · ${esc(item.goal.toUpperCase())}</span><strong>${esc(item.name)}</strong><span>${esc(item.hook)}</span><small>${esc(item.rules.timeOfDay)} · ${item.rules.guardCount} guards${item.rules.armoredGuards ? `, ${item.rules.armoredGuards} armored` : ''}</small><em>${item.best && Number.isFinite(item.best.seconds) ? [`Done · best ${time(item.best.seconds)}`, ...Object.keys(met).filter(key => item.best.challenges?.includes?.(key)).map(key => met[key])].join(' · ') : 'Not finished yet'}</em></button>`).join('')}</div>
        <button class="mission-pick is-custom" data-mission="custom"><strong>Custom mission</strong><span>Any map, goal and guards you like. Now: ${esc(custom)}.</span></button>
        <div class="screen-actions"><button class="secondary" data-action="menu">Back</button></div></div>`);
      for (const button of screen.querySelectorAll('[data-mission]')) button.addEventListener('click', () => callbacks.choose(button.dataset.mission));
    },

    // `best` is the personal-best entry for this map, goal and guard count, if there is one.
    // `route` and `mateRoute` are the drawn points; every change goes to callbacks.changeRoute.
    briefing({ map, rules, loadout, weapons, best = null, keepFloor = false, route = [], mateRoute = [] }) {
      const levels = map.levels ?? [{ name: 'Ground floor', elevation: 0 }];
      // A designed mission opens on the floor its goal is on; otherwise, the floor you enter.
      const opens = (map.mission && objectiveMarks(map, rules)[0]) ?? map.entries?.[rules.entryPoint];
      if (!keepFloor) floor = Math.max(0, levels.findIndex(level => level.elevation >= (opens?.elevation ?? 0) - 0.01));
      floor = Math.min(floor, levels.length - 1);   // the map may have changed since
      const entry = map.entries?.[rules.entryPoint], carried = Object.entries(loadout.weapons).filter(([, w]) => w.carried).map(([id]) => (weaponSpec(weaponKey(loadout, id)) ?? weapons[id]).name);
      const goal = missionType(rules), goalId = missionTypes[rules.objective] ? rules.objective : 'archive', marks = objectiveMarks(map, rules);
      const mission = map.mission, entryName = (id, place) => place.label ?? (id === 'courtyard' ? 'Courtyard approach' : 'West Gallery infiltration');
      const team = rules.teammate !== 'none';
      if (!team || !keepFloor) drawing = 'player';
      const limits = [0, 1, 2, 3, 5, 10, 15, 20]; if (mission && !limits.includes(mission.par)) limits.push(mission.par); if (!limits.includes(rules.challengeMinutes)) limits.push(rules.challengeMinutes);
      limits.sort((a, b) => a - b);
      const screen = mount('briefing', `<div class="screen-card"><div class="eyebrow">${mission ? `${esc(map.name.toUpperCase())} / ` : ''}BRIEFING</div><h2>${esc(mission?.name ?? map.name)}</h2>
        <p>${esc(mission ? mission.brief : goalId === 'archive' ? map.description ?? 'Retrieve the archive and extract. Doors and destructible partitions are alternative routes through the same guarded building.' : goal.brief)}</p>
        <div class="briefing-grid"><div class="plan-box"><div class="plan-floors" role="group" aria-label="Floor">${levels.map((level, i) => `<button data-floor="${i}" aria-pressed="${i === floor}">${esc(level.name)}</button>`).join('')}</div><canvas width="640" height="480" aria-label="Floor plan of ${esc(map.name)}. Click to draw a route."></canvas>${team ? `<div class="plan-floors route-people" role="group" aria-label="Whose route">${[['player', 'Your route'], ['mate', "Teammate's route"]].map(([id, name]) => `<button data-person="${id}" aria-pressed="${id === drawing}">${name}</button>`).join('')}</div>` : ''}${routeBar}</div>
        <div><dl class="fact-list"><dt>GOAL</dt><dd>${mission ? esc(mission.goal) : `<select data-rule="objective" aria-label="Goal">${Object.entries(missionTypes).map(([id, type]) => `<option value="${id}"${id === goalId ? ' selected' : ''}>${type.name}</option>`).join('')}</select>`}${marks.length ? `<small>${esc(marks.length > 1 ? `Held in one of: ${marks.map(mark => mark.label).join(', ')}` : marks[0].label ?? '')}</small>` : ''}</dd>
        <dt>CHALLENGES</dt><dd class="challenge-picks"><label><input type="checkbox" data-rule="challengeNoKills"${rules.challengeNoKills ? ' checked' : ''}>Kill nobody</label><label><input type="checkbox" data-rule="challengeUnseen"${rules.challengeUnseen ? ' checked' : ''}>Never identified</label><label>Time limit<select data-rule="challengeMinutes">${limits.map(minutes => `<option value="${minutes}"${minutes === rules.challengeMinutes ? ' selected' : ''}>${minutes ? `${minutes} min${minutes === mission?.par ? ' (suggested)' : ''}` : 'None'}</option>`).join('')}</select></label></dd>
        <dt>YOUR BEST</dt><dd>${best ? esc(best) : 'Not finished yet'}</dd><dt>ENTRY</dt><dd><select data-rule="entryPoint" aria-label="Entry point">${Object.entries(map.entries ?? {}).map(([id, place]) => `<option value="${id}"${id === rules.entryPoint ? ' selected' : ''}>${esc(entryName(id, place))}</option>`).join('')}</select></dd><dt>TEAM</dt><dd><select data-rule="teammate" aria-label="Team">${[['none', 'On your own'], ['quiet', 'A teammate who holds fire'], ['armed', 'A teammate who shoots on sight']].map(([id, name]) => `<option value="${id}"${id === rules.teammate ? ' selected' : ''}>${name}</option>`).join('')}</select>${team ? `<small>${rules.teammate === 'quiet' ? 'They shoot once you do, or once somebody is found.' : 'Gunfire brings guards.'} They carry a sidearm set up like yours.</small>` : ''}</dd><dt>GUARDS</dt><dd>${rules.guardCount}${rules.armoredGuards ? ` (${Math.min(rules.armoredGuards, rules.guardCount)} armored: ${{ vest: 'handgun vests', plate: 'rifle plates' }[rules.armorType] ?? 'vest or plates'})` : ''}</dd><dt>CONDITIONS</dt><dd>${esc(rules.timeOfDay)} · ${esc(rules.weather)}</dd><dt>SUPPORT</dt><dd>$${rules.budget.toLocaleString()}</dd><dt>CARRYING</dt><dd>${esc(carried.join(', ') || 'Nothing')}</dd></dl>
        ${mission ? `<div class="eyebrow">WHAT WE KNOW</div><ul class="intel">${mission.intel.map(line => `<li>${esc(line)}</li>`).join('')}</ul>` : ''}<p class="muted">Gold dot: your way in (small: another choice). Gold ring: where to look. Green ring: the way out. Pink: your route.${team ? ' Blue: your teammate\'s; they stop at marked points until your go.' : ''} Yellow marks are doors, blue are windows.</p></div></div>
        <div class="screen-actions row"><button class="secondary" data-action="start">Back</button><button class="secondary" data-action="planning">Loadout & planning</button><button class="primary" data-action="deploy" data-autofocus>Deploy ${arrow}</button></div></div>`);
      const canvas = screen.querySelector('canvas'), ctx = canvas.getContext('2d');
      // The other person's route stays in view behind the one being drawn.
      const other = !team ? null : drawing === 'player' ? { owner: 'mate', points: mateRoute } : { owner: 'player', points: route };
      if (other) other.legs = other.points.length ? routeLegs(planningState(map), map, routeStart(map, rules.entryPoint, other.owner), other.points) : [];
      const editor = attachRouteEditor({ owner: drawing, canvas, bar: screen.querySelector('.route-bar'), map, entryPoint: rules.entryPoint, points: drawing === 'mate' ? mateRoute : route, getFloor: () => floor, onChange: points => callbacks.changeRoute(points, drawing), memory: routeMemory[drawing],
        drawBase: () => { const fit = drawPlan(ctx, map, floor, canvas.width, canvas.height, {}, marks, rules.entryPoint); if (other) drawRoute(ctx, fit, floor, { ...other, faded: true }); return fit; } });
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

    pause({ map, elapsed }) {
      mount('pause', `<div class="screen-card narrow"><div class="eyebrow">PAUSED</div><h2>Mission on hold</h2><p class="muted">${esc(map.mission?.name ?? map.name)} · ${elapsed}</p>
        <div class="screen-actions"><button class="primary" data-action="resume" data-autofocus>Resume ${arrow}</button><button class="secondary" data-action="loadout">Inventory & kit</button><button class="secondary" data-action="settings">Settings</button><button class="secondary" data-action="abort">Abort mission</button></div></div>`, { light: true });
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
      const screen = mount('debrief', `<div class="screen-card outcome-${s.outcome}"><div class="eyebrow">${success ? 'EXTRACTION COMPLETE' : 'MISSION INTERRUPTED'} · ${esc(map.name)} · ${esc(map.mission?.name ?? done.name)}</div><h2>${ending}</h2>
        <p>${success && map.mission ? esc(map.mission.success) : success ? { rescue: 'You brought the captive out.', clear: 'Building cleared and extraction reached.' }[state.goals?.[0]] ?? 'Archive retrieved and extraction reached.' : s.captiveLost ? 'Your shots, blasts and fire can hurt them. Move them away from the fighting, or ask them to wait.' : s.arrested ? 'A guard held you for too long. Stay out of sight, run before they have a firm hold, draw a weapon, or use a flashbang.' : 'Health depleted. Try cover, different gear, a med kit, or different rules.'}</p>
        <div class="stat-grid results">${missionRows(state, timeline, results).map(row => `<div class="stat${row.improved ? ' is-best' : ''}"><strong>${esc(row.text)}</strong><span>${row.label.toUpperCase()}</span>${!results ? '' : `<em>${row.improved ? 'New best' : row.first ? 'First result' : row.value === row.best ? 'Equals your best' : `Best: ${esc(row.bestText)}`}</em>`}</div>`).join('')}</div>
        ${s.mate ? `<p class="mate-fate" data-fate="${s.mate}">${{ out: success ? 'Your teammate got out with you.' : 'Your teammate was still standing.', left: 'You had to leave your teammate behind.', lost: 'Your teammate was killed.' }[s.mate]}${state.mate.kills ? ` They put down ${state.mate.kills}.` : ''}</p>` : ''}
        ${s.challenges.length ? `<ul class="challenge-results">${s.challenges.map(item => `<li data-met="${success && !item.broken}">${esc(item.label)}<b>${item.broken ? 'Broken' : !success ? 'Not finished' : results?.newChallenges.includes(item.key) ? 'Met · first time' : 'Met'}</b></li>`).join('')}</ul>` : ''}
        <div class="${run ? 'debrief-grid' : ''}"><div><div class="eyebrow">TIMELINE</div><ol class="timeline">${timeline.events.map(e => `<li data-kind="${e.kind}"><time>${e.clock}</time><span>${esc(e.text)}</span></li>`).join('')}${success ? '' : `<li data-kind="danger"><time>${s.time}</time><span>${last}</span></li>`}</ol></div>
        ${run ? `<div class="plan-box"><div class="plan-floors" role="group" aria-label="Floor">${levels.map((level, i) => `<button data-floor="${i}">${esc(level.name)}</button>`).join('')}</div><canvas width="640" height="480" aria-label="The way you went"></canvas><p class="route-status"><b style="color:${routeColors.track}">White: the way you went, ${distance} m.</b>${planned ? ` <b style="color:${routeColors.plan}">Pink: your plan, ${Math.round(routeLength(run.legs))} m.</b> You reached ${run.reached} of ${planned} points.` : ' You had no route drawn.'}${mateRun ? ` <b style="color:${routeColors.mate}">Blue: your teammate, ${Math.round(routeLength([{ path: mateWalked }]))} m.</b>` : ''}</p></div>` : ''}</div>
        <div class="screen-actions row"><button class="secondary" data-action="menu">Main menu</button><button class="secondary" data-action="start">Missions</button><button class="${success && !onward ? 'primary' : 'secondary'}" data-action="planning"${success && !onward ? ' data-autofocus' : ''}>Loadout & planning${success && !onward ? ` ${arrow}` : ''}</button>${onward ? `<button class="primary" data-action="next" data-autofocus>Next: ${esc(missions[onward].name)} ${arrow}</button>` : ''}<button class="${success ? 'secondary' : 'primary'}" data-action="retry"${success ? '' : ' data-autofocus'}>${success ? 'Play again' : `Retry ${arrow}`}</button></div></div>`);
      if (!run) return;
      const canvas = screen.querySelector('canvas'), ctx = canvas.getContext('2d'), buttons = [...screen.querySelectorAll('[data-floor]')];
      const show = level => {
        buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === level)));
        if (!ctx) return;
        const fit = drawPlan(ctx, map, level, canvas.width, canvas.height, {}, [], state.entryPoint);
        if (mateRun) drawRoute(ctx, fit, level, { owner: 'mate', points: mateRun.points, track: mateWalked, ended: s.mate === 'lost' ? mateWalked.at(-1) : null });
        drawRoute(ctx, fit, level, { legs: run.legs, points: run.points, track: walked, ended: success ? null : walked.at(-1) });
      };
      buttons.forEach((button, i) => button.addEventListener('click', () => show(i)));
      show(Math.max(0, Math.min(levels.length - 1, Math.round((state.playerY ?? 0) / 3.2))));
    },

    // Shows the named stages and returns { stage(index), finish() } to drive them.
    loading(labels) {
      const screen = mount('loading', `<div class="screen-card narrow"><div class="eyebrow">DEPLOYING</div><h2>Preparing the mission</h2><ol class="loading-stages">${labels.map(label => `<li>${esc(label)}</li>`).join('')}</ol><div class="loading-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div></div></div></div>`);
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
