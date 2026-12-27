// The loadout: your kit laid out on a bench, and an armoury for swapping a gun.
// The same dialog is the inventory during a mission (Tab), where quantities are fixed and
// things can be taken in hand instead. src/kit-view.js draws the 3D part of both.
import { flowSteps } from './flow-steps.js';
import { weapons, items, ammoTypes, ammoFor, validateLoadout, modelSets, weaponKey, weaponSpec, weaponCategories, categoryOf, assignSlot } from './kit.js';
import { armorLevels } from './ballistics.js';
import { allGuns, compareGuns, gunFigures } from './kit-stats.js';
import { benchOrder } from './bench-layout.js';
import { createKitView } from './kit-view.js';
import { cheatRules } from './rules.js';

const esc = text => String(text).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const slots = { primary: 'Primary', alternate: 'Alternate' };
const cheats = { invulnerable: ['God Mode', 'No damage or arrest. Counts as assisted.'], ghost: ['Walk through walls', 'Counts as assisted.'], unlimitedAmmo: ['Unlimited magazine', 'Never reload.'] };
const speeds = { supersonic: 'Supersonic', subsonic: 'Subsonic' };
const labelOf = { nightvision: 'Night vision', thermal: 'Thermals', molotov: 'Molotov', detcord: 'Det cord', pickgun: 'Picking gun', axe: 'Axe' };
// A row of buttons of which one is chosen.
const choice = (name, title, options, chosen) => `<div class="kit-choice" role="group" aria-label="${title}"><span>${title}</span><div>${Object.entries(options).map(([value, text]) => `<button data-choose="${name}" data-value="${value}" data-key="${name}-${value}" aria-pressed="${value === chosen}">${esc(text)}</button>`).join('')}</div></div>`;

export function createKitMenu(callbacks) {
  const dialog = document.createElement('dialog'); dialog.id = 'kit-menu'; dialog.setAttribute('aria-labelledby', 'kit-title');
  dialog.innerHTML = '<div class="kit-stage"><canvas aria-hidden="true"></canvas><div class="bench-labels"></div></div><div class="kit-parts"></div>';
  document.body.append(dialog);
  const canvas = dialog.querySelector('canvas'), labels = dialog.querySelector('.bench-labels'), parts = dialog.querySelector('.kit-parts');
  let mode = 'planning', view = null, note = '';
  let selected = 'primary';   // on the bench: a slot or an item
  let trying = null;          // in the armoury: { slot, id, model, config }, kept apart from the kit until carried
  const isPlanning = () => mode === 'planning';
  const kit = () => isPlanning() ? callbacks.getLoadout() : callbacks.getState().inventory;
  const save = () => { if (isPlanning()) callbacks.saveLoadout(kit()); };
  const keyOf = ({ id, model }) => model ? `${id}:${model}` : id;
  const carried = slot => { const current = kit(), id = current[slot]; return { slot, id, key: weaponKey(current, id), config: current.weapons[id] }; };

  // ---- Pieces both views use ----
  const describe = weapon => [weapon.caliber ?? '12 gauge', `${weapon.magazine} rounds`, weapon.automatic ? 'automatic' : 'single shot', ...(weapon.canRun === false ? ['too heavy to sprint with'] : []), ...(weapon.scope ? [`${weapon.scope[0]}–${weapon.scope[1]}× scope`] : [])].join(' · ');
  function setup(id, weapon, config) {
    const built = !!weapon.integralSuppressor;
    return `${choice('ammoType', 'Ammunition', Object.fromEntries(Object.entries(ammoFor(id)).map(([value, ammo]) => [value, ammo.name])), config.ammoType)}
      ${choice('velocity', 'Speed', speeds, config.velocity)}
      <label class="kit-switch"><span>Suppressor${built ? ' (built in)' : ''}</span><input type="checkbox" role="switch" data-suppressor data-key="suppressor"${config.suppressor || built ? ' checked' : ''}${built ? ' disabled' : ''}></label>`;
  }
  const hitBoxes = figures => `<h3>Chest hits to drop a guard</h3><dl class="kit-hits">${Object.entries(armorLevels).map(([level, armor]) => `<div><dd>${figures.hits[level]}</dd><dt>${armor.stops ? armor.short : 'No armor'}</dt></div>`).join('')}</dl>`;
  const throughList = figures => `<h3>Goes through</h3><ul class="kit-through">${figures.through.map(({ name, kept }) => `<li data-through="${kept > 0}"><span>${name}</span><b>${kept > 0 ? `${Math.max(1, Math.round(kept * 100))}% left` : 'Stops it'}</b></li>`).join('')}</ul>`;

  // ---- The bench ----
  function gunPanel(slot, planning, state) {
    const { id, key, config } = carried(slot), weapon = weaponSpec(key), current = kit(), inHand = current.equipped === id;
    return `<p class="kit-kind">${slots[slot]}</p><h2>${esc(weapon.name)}</h2><p>${describe(weapon)}${planning ? '' : `<br>${inHand ? state.ammo : current.magazines[id]} of ${weapon.magazine} rounds loaded`}</p>
      ${setup(id, weapon, config)}
      ${planning ? '' : `<div class="kit-buttons"><button class="secondary" data-act="equip" data-id="${id}" data-key="equip"${inHand ? ' disabled' : ''}>${inHand ? 'In your hands' : 'Take in hand'}</button></div>`}
      ${hitBoxes(gunFigures(key, config, callbacks.getRules()))}${throughList(gunFigures(key, config, callbacks.getRules()))}`;
  }
  function itemPanel(id, planning) {
    const item = items[id], current = kit(), count = current.items[id], worn = current.vision === id;
    const amount = !planning ? `<p class="kit-amount"><b>${count}</b> left</p>`
      : item.max === 1 ? `<label class="kit-switch"><span>Bring it</span><input type="checkbox" role="switch" data-pack data-key="pack"${count ? ' checked' : ''}></label>`
      : `<div class="kit-step"><span>How many</span><div><button data-step="-1" data-key="less" aria-label="One fewer"${count <= 0 ? ' disabled' : ''}>−</button><output aria-live="polite">${count}</output><button data-step="1" data-key="more" aria-label="One more"${count >= item.max ? ' disabled' : ''}>+</button></div><small>of ${item.max}</small></div>`;
    const wear = !item.wearable ? '' : planning ? `<label class="kit-switch"><span>Start with it on</span><input type="checkbox" role="switch" data-wear data-key="wear"${worn ? ' checked' : ''}${count ? '' : ' disabled'}></label>` : '';
    const use = planning ? '' : `<button class="secondary" data-act="equip" data-id="${id}" data-key="equip"${count > 0 && (item.wearable || current.equipped !== id) ? '' : ' disabled'}>${item.wearable ? worn ? 'Take off' : 'Put on' : current.equipped === id ? 'In your hands' : 'Take in hand'}</button>`;
    return `<h2>${item.name}</h2><p>${esc(item.description)}</p>${amount}${wear}${use}`;
  }
  // A name under each thing; the chosen gun has its swap button beside its name, on its own mat.
  function drawLabels() {
    const current = kit();
    labels.innerHTML = [...Object.keys(slots), ...benchOrder].map(id => {
      const gun = slots[id] && weaponSpec(weaponKey(current, current[id])), count = current.items[id];
      const held = !isPlanning() && current.equipped === (gun ? current[id] : id), worn = current.vision === id;
      const name = `<button data-pick="${id}" data-key="pick-${id}" aria-pressed="${id === selected}"${!gun && !count ? ' class="is-none"' : ''}>${esc(gun?.name ?? labelOf[id] ?? items[id].name)}${gun ? '' : !count ? ' <span>none</span>' : items[id].max > 1 ? ` <span>×${count}</span>` : ''}${held ? ' <span>in hand</span>' : worn ? ' <span>on</span>' : ''}</button>`;
      return `<div data-at="${id}">${name}${gun && id === selected ? '<button class="bench-swap" data-act="armoury" data-key="armoury">Swap weapon</button>' : ''}</div>`;
    }).join('');
    moveLabels();
  }
  function moveLabels() {
    if (trying || !view) return;
    for (const [id, left, top] of view.labels()) { const label = labels.querySelector(`[data-at="${id}"]`); if (label) { const half = label.offsetWidth / 2 + 4; label.style.left = `${Math.max(half, Math.min(labels.parentElement.clientWidth - half, left)).toFixed(1)}px`; label.style.top = `${top.toFixed(1)}px`; } }
  }
  function bench() {
    const planning = isPlanning(), state = callbacks.getState(), { map, rules, mission } = callbacks.getPlan();
    const armored = Math.min(rules.armoredGuards, rules.guardCount);
    const about = planning ? `${mission ? map.mission.name : map.name} · ${rules.timeOfDay} · ${rules.guardCount} guards, ${armored ? `${armored} armored` : 'no armor'}`
      : `Health ${Math.ceil(state.health)} of 100 · $${state.budget.toLocaleString()} support · mission ${callbacks.getRules().inventoryPause ? 'paused' : 'still running'}`;
    parts.innerHTML = `<header class="kit-head"><button class="kit-back" id="kit-close" data-act="close" data-key="close">${planning ? '‹ Back' : '‹ Back to the mission'}</button><div>${planning ? flowSteps('kit') : ''}<h1 id="kit-title">${planning ? 'Choose kit' : 'Your kit'}</h1><p>${esc(about)}</p></div></header>
      <aside class="kit-panel"><div class="kit-panel-body">${slots[selected] ? gunPanel(selected, planning, state) : itemPanel(selected, planning)}</div>
      <div class="kit-panel-foot"><p id="kit-status" role="status">${esc(note)}</p>${planning ? `
        <fieldset class="kit-cheats"><legend>Cheats</legend>${cheatRules.map(key => `<label class="kit-switch"><span>${cheats[key][0]}<small id="cheat-${key}">${cheats[key][1]}</small></span><input type="checkbox" role="switch" data-cheat="${key}" data-key="cheat-${key}" aria-label="${cheats[key][0]}" aria-describedby="cheat-${key}"${rules[key] ? ' checked' : ''}></label>`).join('')}</fieldset>
        <button class="primary" data-act="deploy" id="kit-deploy" data-key="deploy">Start the mission</button>`
        : `<div class="kit-buttons"><button class="secondary" data-act="holster" data-key="holster"${kit().equipped === 'unarmed' ? ' disabled' : ''}>${kit().equipped === 'unarmed' ? 'Hands are empty' : 'Empty hands'}</button><button class="secondary" data-act="detonate" data-key="detonate">Detonate (B)</button></div><button class="secondary" data-act="restock" data-key="restock" title="Debug: refill equipment and support cash to $10,000">Refill equipment and cash (debug)</button>`}</div></aside>`;
    view?.showBench(kit(), selected);
    drawLabels();
  }

  // ---- The armoury ----
  function armoury() {
    const { slot, id, config } = trying, key = keyOf(trying), weapon = weaponSpec(key), now = carried(slot), rules = callbacks.getRules();
    const kind = categoryOf(id), guns = allGuns.filter(gun => categoryOf(gun.split(':')[0]) === kind), other = slot === 'primary' ? 'alternate' : 'primary';
    const same = key === now.key, swaps = !same && kit()[other] === id;
    // The canvas must be on show, and the right size, before the list's pictures can be drawn with it.
    parts.innerHTML = `<header class="kit-head"><button class="kit-back" data-act="bench" data-key="bench">‹ ${isPlanning() ? 'Choose kit' : 'Your kit'}</button><div><h1 id="kit-title">Choose your ${slot}</h1></div>
        <div class="kit-kinds" role="group" aria-label="Kind of gun">${weaponCategories.filter(([category]) => Object.keys(weapons).some(gun => categoryOf(gun) === category)).map(([category, label]) => `<button data-kind="${category}" data-key="kind-${category}" aria-pressed="${category === kind}">${label}</button>`).join('')}</div></header>
      <div class="kit-list" role="group" aria-label="Guns">${guns.map(gun => { const spec = weaponSpec(gun), at = Object.keys(slots).find(name => carried(name).key === gun); return `<button data-gun="${gun}" data-key="gun-${gun}" aria-pressed="${gun === key}"><img alt="" width="132" height="54"><span>${esc(spec.name)}<small>${spec.caliber ?? '12 gauge'}${at ? ` · your ${at}` : ''}</small></span></button>`; }).join('')}</div>
      <section class="kit-gun"><h2>${esc(weapon.name)}</h2><p>${describe(weapon)}</p><div class="kit-setup">${setup(id, weapon, config)}</div></section>
      <aside class="kit-compare"><h3>${same ? 'The gun you carry now' : `Compared with your <b>${esc(weaponSpec(now.key).name)}</b>`}</h3>
        ${compareGuns({ key, config }, { key: now.key, config: now.config }, rules).map(row => `<div class="kit-bar" data-verdict="${row.verdict}"><span>${row.label}</span><b>${row.text}${row.verdict === 'same' ? '' : `<small>was ${row.was}</small>`}</b><i><u style="width:${(row.share * 100).toFixed(1)}%"></u><s style="left:${(row.before * 100).toFixed(1)}%"></s></i></div>`).join('')}
        ${hitBoxes(gunFigures(key, config, rules))}${throughList(gunFigures(key, config, rules))}
        <div class="kit-carry">${swaps ? `<p>You carry one ${esc((weaponCategories.find(([category]) => category === kind)?.[1] ?? '').replace(/^[A-Z][a-z]/, start => start.toLowerCase()))} at a time, so this becomes your ${slot} and your ${esc(weaponSpec(now.key).name)} moves to ${other}.</p>` : ''}<button class="primary" data-act="carry" data-key="carry">${same ? 'Keep this gun' : `Carry as ${slot}`}</button></div></aside>`;
    labels.innerHTML = '';
    view?.showGun(key, config.suppressor);
    if (view) for (const button of parts.querySelectorAll('[data-gun]')) { const url = view.picture(button.dataset.gun, 132, 54); if (url) button.querySelector('img').src = url; }
  }
  function look(gun) {
    const [id, model] = gun.split(':');
    // Another gun of the same kind keeps the ammunition you were looking at; a different kind brings its own.
    const config = trying?.id === id ? trying.config : { ...kit().weapons[id] };
    trying = { slot: trying.slot, id, model, config };
  }
  function carry() {
    const { slot, id, model, config } = trying, current = kit(), planning = isPlanning(), changed = model && current.weapons[id].model !== model;
    Object.assign(current.weapons[id], { ammoType: config.ammoType, velocity: config.velocity, suppressor: config.suppressor, ...(model ? { model } : {}) });
    if (planning) { if (current[slot] !== id) assignSlot(current, slot, id); callbacks.saveLoadout(current); }
    else { if (changed) callbacks.modelChanged(id); if (current[slot] !== id) callbacks.setSlot(slot, id); }
    selected = slot; trying = null; note = '';
  }

  // ---- Drawing and events ----
  // Redrawing replaces the buttons, so the one that had focus is found again by its key.
  function render() {
    const held = dialog.contains(document.activeElement) ? document.activeElement.dataset.key : null, scrolled = [...parts.querySelectorAll('.kit-list, .kit-panel-body, .kit-compare')].map(part => [part.className, part.scrollTop]);
    dialog.dataset.view = trying ? 'armoury' : 'bench'; dialog.dataset.mode = mode;
    if (trying) armoury(); else bench();
    for (const [name, top] of scrolled) { const part = parts.querySelector(`.${name}`); if (part) part.scrollTop = top; }
    if (!dialog.open) return;
    const again = held && dialog.querySelector(`[data-key="${held}"]:not(:disabled)`);
    (again ?? dialog.querySelector('[data-key="bench"], [data-key="close"]'))?.focus({ preventScroll: true });
  }
  const acts = {
    close, bench: () => { trying = null; render(); },
    armoury: () => { const { slot, id, config } = carried(selected); trying = { slot, id, model: modelSets[id] ? config.model : undefined, config: { ...config } }; note = ''; render(); },
    carry: () => { carry(); render(); dialog.querySelector('[data-key="armoury"]')?.focus(); },
    equip: button => { callbacks.equip(button.dataset.id); render(); },
    holster: () => { callbacks.equip('unarmed'); render(); },
    detonate: () => { close(); callbacks.detonate(); },
    restock: () => { note = callbacks.restock() ? 'Equipment full, support cash $10,000.' : 'Equipment and cash are already full.'; render(); },
    deploy: () => {
      try { callbacks.saveLoadout(validateLoadout(kit())); close(); callbacks.deploy(); }
      catch (error) { note = error.message; render(); }
    },
  };
  dialog.addEventListener('click', event => {
    const button = event.target.closest('button'); if (!button || button.disabled) return;
    const { act, pick, kind, gun, choose, value, step } = button.dataset;
    if (act) return acts[act](button);
    note = '';
    if (pick) { selected = pick; render(); }
    else if (kind) { const id = Object.keys(weapons).find(weapon => categoryOf(weapon) === kind); look(weaponKey(kit(), id)); render(); }
    else if (gun) { look(gun); render(); }
    else if (choose) { (trying?.config ?? carried(selected).config)[choose] = value; if (!trying) save(); if (choose === 'ammoType') note = trying ? '' : ammoTypes[value].description; render(); }
    else if (step) { const current = kit(), item = items[selected]; current.items[selected] = Math.max(0, Math.min(item.max, current.items[selected] + Number(step))); save(); render(); }
  });
  dialog.addEventListener('change', event => {
    if (isPlanning() && event.target.matches('[data-cheat]')) {
      callbacks.setCheat(event.target.dataset.cheat, event.target.checked);
      return;
    }
    const control = event.target, current = kit(); note = '';
    if (control.matches('[data-suppressor]')) { (trying?.config ?? carried(selected).config).suppressor = control.checked; if (!trying) save(); }
    else if (control.matches('[data-pack]')) { current.items[selected] = Number(control.checked); if (!control.checked && current.vision === selected) current.vision = 'off'; save(); }
    else if (control.matches('[data-wear]')) { current.vision = control.checked ? selected : 'off'; save(); }
    else return;
    render();
  });
  // The things themselves can be clicked too; double-clicking a gun opens the armoury.
  const under = event => trying ? null : view?.pick(event.clientX, event.clientY);
  canvas.addEventListener('pointermove', event => {
    const id = under(event); canvas.style.cursor = trying ? 'grab' : id ? 'pointer' : '';
    for (const label of labels.querySelectorAll('[data-pick]')) label.classList.toggle('is-near', label.dataset.pick === id);
  });
  canvas.addEventListener('pointerleave', () => { for (const label of labels.querySelectorAll('.is-near')) label.classList.remove('is-near'); });
  canvas.addEventListener('click', event => { const id = under(event); if (id && id !== selected) { selected = id; note = ''; render(); } });
  canvas.addEventListener('dblclick', event => { const id = under(event); if (slots[id]) { selected = id; acts.armoury(); } });

  function close() { if (dialog.open) dialog.close(); finish(); }
  // The browser can close a dialog by itself, so the mission is told from here either way, once.
  let shown = false;
  function finish() { if (!shown) return; shown = false; trying = null; view?.sleep(); callbacks.onClose(mode); }
  dialog.addEventListener('close', finish);
  function open(nextMode) {
    if (dialog.open) return;
    mode = nextMode; note = ''; trying = null; if (slots[selected] === undefined) selected = 'primary';
    callbacks.onOpen(mode); shown = true; dialog.dataset.view = 'bench'; dialog.showModal();
    // Without WebGL there is no bench, but the kit can still be chosen from the labels.
    if (!view) try { view = createKitView(canvas); view.onLayout(moveLabels); } catch { dialog.classList.add('no-bench'); }
    render(); (dialog.querySelector('#kit-deploy') ?? dialog.querySelector('#kit-close')).focus();
  }
  // Escape steps back: from the armoury to the bench, and from the bench out.
  const back = event => { event.preventDefault(); if (trying) acts.bench(); else close(); };
  dialog.addEventListener('cancel', back);
  dialog.addEventListener('keydown', event => {
    if (event.code === 'Escape') { event.stopPropagation(); if (!event.repeat) back(event); else event.preventDefault(); }
    if (event.code === 'Tab' && !event.shiftKey) { event.preventDefault(); event.stopPropagation(); if (!event.repeat) close(); }
    if (trying && !event.target.matches('input') && (event.code === 'ArrowLeft' || event.code === 'ArrowRight')) { event.preventDefault(); view?.turn(event.code === 'ArrowLeft' ? -0.15 : 0.15); }
  });
  return { open, close, isOpen: () => dialog.open, isPlanning, stats: () => view?.stats() };
}
