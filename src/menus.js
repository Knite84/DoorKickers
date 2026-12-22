import { weapons, items, ammoTypes, ammoFor, validateLoadout, modelSets, weaponKey, weaponSpec, weaponCategories, categoryOf, itemGroups, assignSlot } from './kit.js';
import { armorLevels, hitsToDrop } from './ballistics.js';
import { missionTypes } from './objectives.js';

// Chest hits needed against each kind of armor, with the ammunition and speed now chosen.
function stoppingRow(weapon, config, rules) {
  const cell = ([level, armor]) => {
    const hits = hitsToDrop(weapon, ammoTypes[config.ammoType], level, { subsonic: config.velocity === 'subsonic', rules });
    return `<div data-hits="${hits <= 2 ? 'good' : hits <= 4 ? 'fair' : 'poor'}"><dt>${armor.short}</dt><dd>${hits}</dd></div>`;
  };
  return `<dl class="stopping" aria-label="Chest hits to drop a guard"><div class="stopping-title">CHEST HITS TO DROP A GUARD</div>${Object.entries(armorLevels).map(cell).join('')}</dl>`;
}

export function createKitMenu(callbacks) {
  const dialog = document.createElement('dialog'); dialog.id = 'kit-menu'; dialog.setAttribute('aria-labelledby', 'kit-title');
  document.body.append(dialog);
  let mode = 'planning';
  const isPlanning = () => mode === 'planning';
  const kit = () => isPlanning() ? callbacks.getLoadout() : callbacks.getState().inventory;
  function render() {
    const planning = isPlanning(), current = kit(), state = callbacks.getState();
    const maps = callbacks.getMaps(), { map: selectedMap, mission } = callbacks.getPlan();
    const planText = () => mission ? selectedMap.mission.brief : callbacks.getRules().objective === 'archive' ? selectedMap.description ?? 'Retrieve the archive and extract. Breach or use doors; guards remain on patrol.' : missionTypes[callbacks.getRules().objective].brief;
    dialog.innerHTML = `
      <div class="kit-top"><div><div class="eyebrow">${planning ? 'PREPARE / OPERATION' : 'FIELD INVENTORY / TAB TO RETURN'}</div><h2 id="kit-title">${planning ? 'Loadout & planning' : 'Your carried kit'}</h2><p>${planning ? `${selectedMap.mission?.name ?? selectedMap.name} · ${planText()}` : `Health ${Math.ceil(state.health)}/100 · ${callbacks.getRules().inventoryPause ? 'Simulation paused' : 'Simulation continues'} · Support $${state.budget.toLocaleString()}`}</p></div><button id="kit-close" class="secondary">${planning ? 'Back' : 'Return to mission · Tab'}</button></div>
      ${planning ? `<div class="plan-strip"><label>Map<select id="plan-map">${Object.entries(maps).map(([id, map]) => `<option value="${id}" ${id === callbacks.getPlannedMap() ? 'selected' : ''}>${map.name}</option>`).join('')}</select></label><label>Goal<select id="plan-goal">${Object.entries(missionTypes).map(([id, type]) => `<option value="${id}">${type.name}</option>`).join('')}</select></label><label>Entry point<select id="plan-entry">${Object.entries(selectedMap.entries).map(([id, entry]) => `<option value="${id}">${entry.label ?? (id === 'courtyard' ? 'Courtyard approach' : 'West Gallery infiltration')}</option>`).join('')}</select></label><label>Weather<select id="plan-weather"><option value="clear">Clear</option><option value="rain">Rain</option><option value="fog">Fog</option></select></label><div><span class="eyebrow">MISSION CONDITIONS</span><p>${callbacks.getRules().guardCount} guards · $${callbacks.getRules().budget.toLocaleString()} support</p><small>${mission ? 'This mission sets its own map, goal, guards, armor and time of day. For your own mix, go back and pick Custom mission.' : 'Gear is owned. Support funds are separate.'}</small></div></div>` : ''}
      <div class="kit-body"><section class="kit-weapons"><div class="section-title"><h3>Weapons</h3><span>${planning ? 'Choose a primary and an alternate. You start with the primary.' : 'Swap any weapon into your primary or alternate, or equip it straight away'}</span></div>
      ${weaponCategories.flatMap(([category, label]) => Object.entries(weapons).filter(([id]) => categoryOf(id) === category).map(entry => [...entry, label])).map(([id, weapon, label]) => {
        const config = current.weapons[id];
        // The pistol card shows the chosen model; the model is picked while planning only.
        weapon = weaponSpec(weaponKey(current, id));
        // Weapons with real models get a picker; it shows each model's calibre and magazine.
        const models = modelSets[id];
        const modelPicker = models ? `<label class="pistol-model">Model<select data-config="model" data-id="${id}" aria-label="${weapons[id].name} model">${Object.entries(models).map(([value, model]) => `<option value="${value}" ${value === config.model ? 'selected' : ''}>${model.name} \u00b7 ${model.caliber} \u00b7 ${model.magazine} rds</option>`).join('')}</select></label>` : '';
        const integral = !!weapon.integralSuppressor;
        return `<article class="weapon-card ${(current.primary === id || current.alternate === id) ? 'selected' : ''}" data-weapon="${id}"><div class="weapon-card-top"><div><span class="eyebrow">${label.toUpperCase()} · ${weapon.canRun === false ? 'AUTOMATIC · NO SPRINT' : weapon.automatic ? 'AUTOMATIC' : 'SINGLE SHOT'} / ${weapon.magazine} ROUND MAG</span><h4>${weapon.name}</h4></div>${current.primary === id ? '<span class="slot-badge">PRIMARY</span>' : current.alternate === id ? '<span class="slot-badge">ALTERNATE</span>' : ''}${planning ? '' : `<span class="mag-count">${current.equipped === id ? state.ammo : current.magazines[id]} / ${weapon.magazine}</span>`}</div><div class="weapon-silhouette ${id}" aria-hidden="true"><span></span><i></i><b></b></div>${stoppingRow(weapon, config, callbacks.getRules())}<div class="weapon-options">${modelPicker}<label>Velocity<select data-config="velocity" data-id="${id}" aria-label="${weapon.name} velocity"><option value="supersonic" ${config.velocity === 'supersonic' ? 'selected' : ''}>Supersonic</option><option value="subsonic" ${config.velocity === 'subsonic' ? 'selected' : ''}>Subsonic</option></select></label><label>Projectile<select data-config="ammoType" data-id="${id}" aria-label="${weapon.name} ammo type">${Object.entries(ammoFor(id)).map(([value, ammo]) => `<option value="${value}" ${value === config.ammoType ? 'selected' : ''}>${ammo.name}</option>`).join('')}</select></label></div><div class="weapon-card-bottom"><label><input type="checkbox" data-config="suppressor" data-id="${id}" aria-label="${weapon.name} suppressor" ${config.suppressor || integral ? 'checked' : ''} ${integral ? 'disabled' : ''}> ${integral ? 'Built-in suppressor' : 'Suppressor'}</label><span class="slot-buttons">${['primary', 'alternate'].map(slot => `<button class="secondary" data-slot="${slot}" data-id="${id}" aria-pressed="${current[slot] === id}">${slot === 'primary' ? 'Primary' : 'Alternate'}</button>`).join('')}${planning ? '' : `<button class="secondary" data-equip="${id}">${current.equipped === id ? 'Equipped' : 'Equip'}</button>`}</span></div>${weapon.scope ? `<p class="weapon-detail">Aim to look through the scope. Scroll adjusts ${weapon.scope[0]}×–${weapon.scope[1]}× zoom.</p>` : ''}</article>`;
      }).join('')}</section><section class="kit-equipment"><div class="section-title"><h3>Equipment</h3><span>${planning ? 'Set quantities before deploying' : 'Select an item, close inventory, then left click to use'}</span></div>${itemGroups.map(([group, label]) => `<h4 class="kit-group">${label}</h4>` + Object.entries(items).filter(([, item]) => item.group === group).map(([id, item]) => `<article class="item-card ${!planning && current.equipped === id ? 'selected' : ''}"><div class="item-heading"><h4>${item.name}</h4>${planning ? `<input type="number" min="0" max="${item.max}" step="1" value="${current.items[id]}" data-quantity="${id}" aria-label="${item.name} quantity">` : `<span class="item-count">×${current.items[id]}</span>`}</div><p>${item.description}</p>${!planning ? `<button class="secondary" data-equip="${id}" ${current.items[id] <= 0 ? 'disabled' : ''}>${current.equipped === id ? 'Equipped' : `Equip ${item.name}`}</button>` : ''}</article>`).join('')).join('')}</section></div>
      <div class="kit-bottom"><div><p id="kit-status" role="status">${planning ? 'Your map and kit are saved locally. New deployment restores walls and guards.' : 'Debug restock refills equipment and restores support cash to $10,000. Ammo changes preserve magazine count.'}</p><small>Solid core beats armor one level up; hollow-point hits hardest where there is none. Heads and limbs are never armored. Walls: solid core &gt; standard &gt; hollow-point; sniper &gt; rifle / M134 &gt; pistol &gt; shotgun pellet. Subsonic reduces penetration. Each layer or NPC reduces body and wall damage. Drywall is easiest to penetrate; framing and bodies have equal, greater resistance. Masonry stops rounds. Hollow-point can still pass through thin layers.</small></div>${planning ? '<button id="kit-deploy" class="primary">Deploy with this kit ↗</button>' : '<div class="kit-actions"><button id="kit-restock" class="secondary" title="Debug: refill equipment and support cash to $10,000">Restock equipment & cash</button><button id="kit-detonate" class="secondary">Detonate placed charges · B</button></div>'}</div>`;
    dialog.querySelector('#kit-close').addEventListener('click', close);
    // Vision is worn independently of the weapon, with one active device.
    for(const button of dialog.querySelectorAll('[data-equip]')){
      const id=button.dataset.equip;
      if(!planning&&items[id]?.wearable){
        button.textContent=current.vision===id?`Remove ${items[id].name}`:`Wear ${items[id].name}`;
        button.closest('.item-card').classList.toggle('selected',current.vision===id);
      }
    }
    if(planning){
      const visionLabel=document.createElement('label');visionLabel.className='vision-planning';visionLabel.textContent='Starting worn vision device';
      const select=document.createElement('select');select.id='plan-vision';
      select.replaceChildren(new Option('Off — normal vision','off'),...['nightvision','thermal'].filter(id=>current.items[id]>0).map(id=>new Option(items[id].name,id)));
      select.value=current.vision??'off';visionLabel.append(select);dialog.querySelector('.kit-equipment').prepend(visionLabel);
      select.addEventListener('change',()=>{current.vision=select.value;callbacks.saveLoadout(current);status('Starting vision updated. Only one device can be worn at a time.');});
    }
    if (!planning) {
      const holster = document.createElement('button'); holster.className = 'secondary holster-button';
      holster.textContent = current.equipped === 'unarmed' ? 'Empty hands · equipped' : 'Holster · empty hands';
      holster.addEventListener('click', () => { callbacks.equip('unarmed'); render(); });
      dialog.querySelector('.kit-equipment').prepend(holster);
    }
    dialog.querySelector('#kit-deploy')?.addEventListener('click', () => {
      try { callbacks.saveLoadout(validateLoadout(current)); close(); callbacks.deploy(); }
      catch (error) { status(error.message); }
    });
    dialog.querySelector('#kit-detonate')?.addEventListener('click', () => { close(); callbacks.detonate(); });
    dialog.querySelector('#kit-restock')?.addEventListener('click', () => {
      const added = callbacks.restock();
      render();
      status(added ? 'Debug restock complete. Equipment full; support cash $10,000.' : 'Equipment and support cash are already full.');
      dialog.querySelector('#kit-restock').focus();
    });
    if (planning) {
      const timeLabel=document.createElement('label');timeLabel.textContent='Time of day';
      const timeSelect=document.createElement('select');timeSelect.id='plan-time';timeSelect.append(new Option('Day','day'),new Option('Dusk','dusk'),new Option('Night','night'));timeSelect.value=callbacks.getRules().timeOfDay??'day';
      timeLabel.append(timeSelect);dialog.querySelector('.plan-strip').insertBefore(timeLabel,dialog.querySelector('.plan-strip > div'));
      timeSelect.addEventListener('change',()=>callbacks.changeRule('timeOfDay',timeSelect.value));
      const enemyLabel = document.createElement('label'); enemyLabel.textContent = 'Enemies (0–8)';
      const enemyCount = document.createElement('input'); enemyCount.id = 'plan-enemies'; enemyCount.type = 'number'; enemyCount.min = '0'; enemyCount.max = '8'; enemyCount.step = '1'; enemyCount.value = callbacks.getRules().guardCount;
      enemyLabel.append(enemyCount); dialog.querySelector('.plan-strip').insertBefore(enemyLabel, dialog.querySelector('.plan-strip > div'));
      enemyCount.addEventListener('change', () => {
        const value = Number(enemyCount.value);
        if (!enemyCount.value.trim() || !Number.isInteger(value) || value < 0 || value > 8) { enemyCount.value = callbacks.getRules().guardCount; status('Choose a whole enemy count from 0 to 8.'); return; }
        callbacks.changeRule('guardCount', value);
        dialog.querySelector('.plan-strip > div p').textContent = `${value} guards · $${callbacks.getRules().budget.toLocaleString()} support`;
        status(`Next deployment: ${value} enemies.`);
      });
      const armorLabel = document.createElement('label'); armorLabel.textContent = 'Armored enemies (0–8)';
      const armorCount = document.createElement('input'); armorCount.id = 'plan-armor'; armorCount.type = 'number'; armorCount.min = '0'; armorCount.max = '8'; armorCount.step = '1'; armorCount.value = callbacks.getRules().armoredGuards;
      armorLabel.append(armorCount); const armorHelp = document.createElement('small'); armorHelp.textContent = 'Head and limbs are never protected. Capped at enemy count.'; armorLabel.append(armorHelp);
      const typeLabel = document.createElement('label'); typeLabel.textContent = 'Armor worn';
      const typeSelect = document.createElement('select'); typeSelect.id = 'plan-armor-type';
      typeSelect.append(new Option('Mixed', 'mixed'), new Option('Handgun vests', 'vest'), new Option('Rifle plates', 'plate')); typeSelect.value = callbacks.getRules().armorType;
      typeSelect.addEventListener('change', () => { callbacks.changeRule('armorType', typeSelect.value); status('Next deployment: armor type updated. The weapon cards show the chest hits each gun needs.'); });
      typeLabel.append(typeSelect); dialog.querySelector('.plan-strip > div').before(armorLabel, typeLabel);
      armorCount.addEventListener('change', () => {
        const value = Number(armorCount.value);
        if (!armorCount.value.trim() || !Number.isInteger(value) || value < 0 || value > 8) { armorCount.value = callbacks.getRules().armoredGuards; status('Choose a whole armored enemy count from 0 to 8.'); return; }
        callbacks.changeRule('armoredGuards', value); status(`Next deployment: up to ${value} enemies wear armor. A slim black vest stops handgun rounds; plates with a helmet stop most rifles.`);
      });
      dialog.querySelector('#plan-map').addEventListener('change', e => { callbacks.changeMap(e.target.value); render(); });
      dialog.querySelector('#plan-goal').value = callbacks.getRules().objective;
      dialog.querySelector('#plan-goal').addEventListener('change', e => { callbacks.changeRule('objective', e.target.value); dialog.querySelector('.kit-top p').textContent = `${selectedMap.name} · ${planText()}`; status(`Next deployment: ${missionTypes[e.target.value].brief}`); });
      if (mission) for (const id of ['map', 'goal', 'time', 'enemies', 'armor', 'armor-type']) dialog.querySelector(`#plan-${id}`).disabled = true;
      dialog.querySelector('#plan-entry').value = callbacks.getRules().entryPoint;
      dialog.querySelector('#plan-weather').value = callbacks.getRules().weather;
      dialog.querySelector('#plan-entry').addEventListener('change', e => callbacks.changeRule('entryPoint', e.target.value));
      dialog.querySelector('#plan-weather').addEventListener('change', e => callbacks.changeRule('weather', e.target.value));
    }
    dialog.querySelectorAll('[data-config]').forEach(control => control.addEventListener('change', () => {
      current.weapons[control.dataset.id][control.dataset.config] = control.type === 'checkbox' ? control.checked : control.value;
      if (planning) callbacks.saveLoadout(current);
      if (control.dataset.config === 'model') { if (!planning) callbacks.modelChanged?.(control.dataset.id); render(); status(`${modelSets[control.dataset.id][control.value].name} selected.`); return; }
      // Redraw for the new chest-hit figures, keeping the list where it was and the control focused.
      const scrolled = dialog.querySelector('.kit-body').scrollTop;
      render(); dialog.querySelector('.kit-body').scrollTop = scrolled;
      dialog.querySelector(`[data-config="${control.dataset.config}"][data-id="${control.dataset.id}"]`)?.focus({ preventScroll: true });
      status('Weapon configuration updated.');
    }));
    dialog.querySelectorAll('[data-slot]').forEach(button => button.addEventListener('click', () => {
      const { slot, id } = button.dataset;
      if (current[slot] === id) return;
      if (planning) { assignSlot(current, slot, id); callbacks.saveLoadout(current); }
      else callbacks.setSlot(slot, id);
      render(); status(`${weaponSpec(weaponKey(current, id)).name} is now your ${slot}.`);
    }));
    dialog.querySelectorAll('[data-quantity]').forEach(control => control.addEventListener('change', () => {
      const item = items[control.dataset.quantity], value = Number(control.value);
      if (!Number.isInteger(value) || value < 0 || value > item.max) { control.value = current.items[control.dataset.quantity]; status(`Choose 0–${item.max}.`); return; }
      current.items[control.dataset.quantity] = value;
      if(current.vision===control.dataset.quantity&&value===0)current.vision='off';
      callbacks.saveLoadout(current);
      if(item.wearable)render();
    }));
    dialog.querySelectorAll('[data-equip]').forEach(button => button.addEventListener('click', () => {
      if (planning) return;
      callbacks.equip(button.dataset.equip);
      render();
    }));
    keepFocus();
  }
  // Re-drawing the menu removes the focused button; keep focus in the dialog so keys still reach it.
  const keepFocus = () => { if (dialog.open && !dialog.contains(document.activeElement)) dialog.querySelector('#kit-close')?.focus(); };
  function status(text) { dialog.querySelector('#kit-status').textContent = text; }
  function close() { if (!dialog.open) return; dialog.close(); callbacks.onClose(mode); }
  function open(nextMode) { if (dialog.open) return; mode = nextMode; callbacks.onOpen(mode); render(); dialog.showModal(); dialog.querySelector('#kit-close').focus(); }
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('keydown', event => {
    if (event.code === 'Tab' && !event.shiftKey) { event.preventDefault(); event.stopPropagation(); if (!event.repeat) close(); }
  });
  return { open, close, isOpen: () => dialog.open, isPlanning };
}
