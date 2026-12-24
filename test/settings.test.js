import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSettings, defaultBindings, validateSettings, validateBindings, rebind, keyLabel, actionLookup, loadSettings, saveSettings, loadBindings, saveBindings, bindingLabels } from '../src/settings.js';

const memory = () => { const data = new Map(); return { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }; };

test('defaults are valid and every action has a label and one distinct key', () => {
  assert.deepEqual(validateSettings(defaultSettings), defaultSettings);
  assert.deepEqual(Object.keys(defaultBindings), Object.keys(bindingLabels));
  assert.equal(new Set(Object.values(defaultBindings)).size, Object.keys(defaultBindings).length);
  assert.deepEqual(validateBindings(defaultBindings), defaultBindings);
  assert.deepEqual([defaultBindings.weapon6, defaultBindings.weapon7, defaultBindings.weapon8], ['Digit6', 'Digit7', 'Digit8']);
  // A kit saved before slots 6 to 8 existed gets them on their default keys.
  const { weapon6, weapon7, weapon8, ...older } = defaultBindings;
  assert.deepEqual(validateBindings(older), defaultBindings);
});

test('settings are clamped, and wrong types fall back to defaults', () => {
  const result = validateSettings({ masterVolume: 9, sensitivity: -1, invertY: 'yes', hudScale: 1.2, crosshair: 'laser', hud: 'always on', noticeMarks: false, goalMark: 'no', showHints: 3 });
  assert.equal(result.masterVolume, 1);
  assert.equal(result.sensitivity, 0.25);
  assert.equal(result.invertY, false);
  assert.equal(result.hudScale, 1.2);
  assert.equal(result.crosshair, 'plus');
  assert.equal(result.hud, 'always on');
  assert.equal(validateSettings({ hud: 'huge', minimalHud: true }).hud, 'quiet', 'an old or unknown choice falls back');
  assert.equal(result.noticeMarks, false);
  assert.equal(result.goalMark, true);
  assert.equal(result.showHints, true);
  assert.deepEqual(validateSettings(null), defaultSettings);
});

test('rebinding refuses a key another action uses and names it', () => {
  const bad = rebind(defaultBindings, 'reload', 'KeyW');
  assert.equal(bad.ok, false);
  assert.equal(bad.conflict, 'forward');
  assert.match(bad.message, /W is already used by Move forward/);
  assert.equal(bad.bindings, defaultBindings);
  const good = rebind(defaultBindings, 'reload', 'Semicolon');
  assert.equal(good.ok, true);
  assert.equal(good.bindings.reload, 'Semicolon');
  assert.equal(defaultBindings.reload, 'KeyR');
  assert.equal(rebind(defaultBindings, 'reload', 'KeyR').ok, true, 'rebinding an action to its own key is fine');
  assert.equal(rebind(defaultBindings, 'reload', 'Escape').ok, false);
  assert.equal(rebind(defaultBindings, 'reload', 'Tab').ok, false);
  assert.equal(rebind(defaultBindings, 'nonsense', 'KeyG').ok, false);
});

test('saved bindings with duplicates or reserved keys never leave two actions on one key', () => {
  const messy = { ...defaultBindings, reload: 'KeyW', jump: 'Escape', crouch: 'KeyG' };
  const result = validateBindings(messy);
  assert.equal(new Set(Object.values(result)).size, Object.keys(result).length);
  assert.equal(Object.keys(result).length, Object.keys(defaultBindings).length);
  assert.equal(result.crouch, 'KeyG');
  assert.equal(result.forward, 'KeyW');
  assert.ok(!Object.values(result).includes('Escape'));
  assert.deepEqual(validateBindings('garbage'), defaultBindings);
});

test('old control profiles get a melee key without losing their custom keys', () => {
  const { melee, ...older } = defaultBindings;
  assert.equal(actionLookup(validateBindings(older)).get('KeyO'), 'melee');
  const layout = validateBindings({ ...older, reload: 'KeyO' });
  assert.equal(layout.reload, 'KeyO');
  assert.equal(layout.melee, 'KeyR');
  const changed = rebind(layout, 'melee', 'BracketLeft');
  assert.equal(actionLookup(changed.bindings).get('BracketLeft'), 'melee');
});

test('labels, lookup and storage round trips', () => {
  assert.deepEqual(['KeyW', 'Digit3', 'ShiftLeft', 'Space', 'ArrowUp'].map(keyLabel), ['W', '3', 'Left Shift', 'Space', 'Up']);
  assert.equal(actionLookup(defaultBindings).get('KeyE'), 'interact');
  const storage = memory();
  assert.deepEqual(loadSettings(storage), defaultSettings);
  assert.ok(saveSettings({ ...defaultSettings, hudScale: 1.3 }, storage));
  assert.equal(loadSettings(storage).hudScale, 1.3);
  assert.ok(saveBindings({ ...defaultBindings, reload: 'KeyO' }, storage));
  assert.equal(loadBindings(storage).reload, 'KeyO');
  assert.equal(saveSettings(defaultSettings, null), false);
  const broken = { getItem: () => '{not json', setItem: () => { throw new Error('full'); } };
  assert.deepEqual(loadSettings(broken), defaultSettings);
  assert.equal(saveSettings(defaultSettings, broken), false);
});
