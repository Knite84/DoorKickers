import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alertState, headingDegrees, compassPoint, damageBearing, damageArrowOpacity, healthTier, interactionPrompt, formatClock, noticeText, coverPrompt, createWatch, watchHud, noticeMarks, bearingOffset, sentence, readingTime, linger } from '../src/hud-model.js';

const guard = extra => ({ health: 100, suspicion: 0, mode: 'patrol', ...extra });

test('alert state is the most urgent live guard and ignores downed ones', () => {
  assert.equal(alertState({ guards: [] }).level, 0);
  assert.equal(alertState({ guards: [guard(), guard({ suspicion: 0.5 })] }).label, 'Suspicious');
  assert.equal(alertState({ guards: [guard({ mode: 'search' }), guard({ suspicion: 0.9 })] }).label, 'Searching');
  assert.equal(alertState({ guards: [guard({ mode: 'pursue' }), guard()] }).label, 'Hunted');
  assert.equal(alertState({ guards: [guard({ mode: 'pursue', health: 0 }), guard({ mode: 'pursue', incapacitated: true }), guard({ mode: 'surrender' })] }).level, 0);
});

test('compass headings run clockwise from plan up', () => {
  assert.equal(headingDegrees([0, -1]), 0);
  assert.equal(headingDegrees([1, 0]), 90);
  assert.equal(headingDegrees([0, 1]), 180);
  assert.equal(headingDegrees([-1, 0]), 270);
  // Martelli: plan up is south, so facing the lake reads 180 and plan right is west.
  assert.equal(headingDegrees([0, -1], 180), 180);
  assert.equal(headingDegrees([1, 0], 180), 270);
  assert.equal(headingDegrees([0, 1], 180), 0);
  assert.deepEqual([0, 45, 90, 180, 270, 359].map(compassPoint), ['N', 'NE', 'E', 'S', 'W', 'N']);
});

test('damage bearing is relative to where the player faces', () => {
  const player = [0, 0], facing = [0, -1];
  assert.equal(damageBearing(player, facing, [0, -5]), 0);
  assert.equal(damageBearing(player, facing, [5, 0]), 90);
  assert.equal(damageBearing(player, facing, [0, 5]), 180);
  assert.equal(damageBearing(player, facing, [-5, 0]), 270);
  assert.equal(damageBearing(player, [1, 0], [0, -5]), 270);
});

test('the damage arrow fades out and is absent before any hit', () => {
  assert.equal(damageArrowOpacity({ elapsed: 3 }), 0);
  const state = { elapsed: 10, lastHit: { time: 10, from: [0, 0] } };
  assert.equal(damageArrowOpacity(state), 1);
  state.elapsed = 10.8; assert.ok(Math.abs(damageArrowOpacity(state) - 0.5) < 1e-9);
  state.elapsed = 20; assert.equal(damageArrowOpacity(state), 0);
});

test('health tiers, prompts and the clock', () => {
  assert.deepEqual([100, 80, 50, 25, 0].map(healthTier), ['ok', 'hurt', 'low', 'critical', 'down']);
  const say = (target, keys) => interactionPrompt(target, keys).map(({ key, label }) => key ? `${key} ${label}` : label).join(', ');
  assert.equal(say(null), '');
  assert.equal(say({ kind: 'door' }), 'E Open door');
  assert.equal(say({ kind: 'door' }, { interact: 'F', kick: 'U' }), 'F Open door, U Kick it', 'uses the keys you bound');
  assert.equal(say({ kind: 'door', open: true }, { kick: 'U' }), 'E Close door');
  assert.equal(say({ kind: 'door', locked: true }, { kick: 'U' }), 'Locked, U Kick it');
  assert.equal(say({ kind: 'door', broken: true }), '');
  assert.equal(say({ kind: 'window', broken: true }), 'E Climb through');
  assert.equal(say({ kind: 'window' }), '', 'intact glass has no prompt');
  assert.equal(say({ kind: 'window', broken: true, climbable: false }), '');
  assert.deepEqual(coverPrompt(null), []);
  assert.equal(coverPrompt({ peeking: false })[0].key, 'X');
  assert.equal(coverPrompt({ blocked: true })[0].key, undefined);
  assert.equal(formatClock(75.9), '01:15');
});

test('a timed message clears itself on the mission clock; others stay until replaced', () => {
  const timed = { text: 'Enter from the front walk.', until: 15 };
  assert.equal(noticeText(timed, 0), timed.text);
  assert.equal(noticeText(timed, 14.9), timed.text);
  assert.equal(noticeText(timed, 15), '');
  assert.equal(noticeText({ text: 'Reloading' }, 9999), 'Reloading');
  assert.equal(noticeText(null, 0), '');
});

const calm = { health: 100, ammo: 30, magazine: 30, weapon: 'rifle', kit: 'a', goal: 'Take the ledger', alert: 0, mate: '', busy: false };
const showing = shown => Object.keys(shown).filter(name => shown[name]);

test('a mission opens with its goal and kit, then the quiet HUD empties', () => {
  const watch = createWatch();
  assert.deepEqual(showing(watchHud(watch, 0, calm)), ['ammo', 'kit', 'goal', 'compass']);
  assert.deepEqual(showing(watchHud(watch, 30, calm)), []);
});

test('each part comes back when it changes, and goes again', () => {
  const after = (change, seconds) => { const watch = createWatch(); watchHud(watch, 0, calm); watchHud(watch, 30, { ...calm, ...change }); return showing(watchHud(watch, 30 + seconds, { ...calm, ...change })); };
  assert.deepEqual(after({ health: 80 }, 1), ['health']);
  assert.deepEqual(after({ health: 80 }, linger.health + 1), []);
  assert.deepEqual(after({ ammo: 29 }, 1), ['ammo']);
  assert.deepEqual(after({ weapon: 'pistol' }, 1), ['ammo', 'kit']);
  assert.deepEqual(after({ kit: 'b' }, 1), ['kit']);
  assert.deepEqual(after({ goal: 'Get out' }, 1), ['goal', 'compass']);
  assert.deepEqual(after({ alert: 1 }, 1), ['alert']);
  assert.deepEqual(after({ alert: 1 }, linger.alert + 1), []);
});

test('trouble stays on screen for as long as it lasts', () => {
  const later = change => { const watch = createWatch(); watchHud(watch, 0, { ...calm, ...change }); return showing(watchHud(watch, 500, { ...calm, ...change })); };
  assert.deepEqual(later({ health: 50 }), ['health']);
  assert.deepEqual(later({ ammo: 10 }), ['ammo', 'low']);
  assert.deepEqual(later({ ammo: 0 }), ['ammo', 'low']);
  assert.deepEqual(later({ ammo: 0, magazine: 0 }), [], 'nothing to run out of with no gun in hand');
  assert.deepEqual(later({ busy: true }), ['ammo']);
  assert.deepEqual(later({ alert: 2 }), ['alert']);
  assert.deepEqual(later({ countdown: true }), ['goal']);
});

test('holding the key shows all of it, and "always on" all but the kit and keys', () => {
  const later = change => { const watch = createWatch(); watchHud(watch, 0, calm); return showing(watchHud(watch, 500, { ...calm, ...change })); };
  assert.deepEqual(later({ hold: true }), ['health', 'ammo', 'kit', 'goal', 'compass', 'alert', 'keys']);
  assert.deepEqual(later({ hold: true, mate: 'Following' }), ['health', 'ammo', 'kit', 'goal', 'compass', 'alert', 'mate', 'keys']);
  assert.deepEqual(later({ always: true }), ['health', 'ammo', 'goal', 'compass'], 'all is well needs no sign');
  assert.deepEqual(later({ always: true, alert: 1 }), ['health', 'ammo', 'goal', 'compass', 'alert']);
});

test('guards easing off is only news after they were looking for you', () => {
  const watch = createWatch(); watchHud(watch, 0, { ...calm, alert: 1 });
  assert.equal(watchHud(watch, 30, calm).alert, false);
  watchHud(watch, 60, { ...calm, alert: 3 });
  assert.equal(watchHud(watch, 90, calm).alert, true);
  assert.equal(watchHud(watch, 99, calm).alert, false);
});

test('a noticing mark points at the guard who sees you, and never follows one who does not', () => {
  const memory = new Map(), watcher = { ...guard(), id: 0, position: [5, 0], seesPlayer: true, suspicion: 0.4 };
  const state = { player: [0, 0], elapsed: 10, guards: [watcher, { ...guard(), id: 1, position: [0, 5], suspicion: 0.9 }] };
  const [mark, ...others] = noticeMarks(memory, state, [0, -1]);
  assert.deepEqual([mark.bearing, mark.fill, mark.sure, others.length], [90, 0.4, false, 0], 'the guard who cannot see you has no mark');
  Object.assign(watcher, { seesPlayer: false, position: [-5, 0] }); state.elapsed = 10.4;
  const [fading] = noticeMarks(memory, state, [0, -1]);
  assert.equal(fading.bearing, 90, 'still where they saw you from');
  assert.ok(fading.opacity > 0.4 && fading.opacity < 0.6);
  state.elapsed = 11; assert.deepEqual(noticeMarks(memory, state, [0, -1]), []);
  Object.assign(watcher, { seesPlayer: true, mode: 'pursue', suspicion: 0.2 });
  assert.deepEqual(noticeMarks(memory, state, [0, -1]).map(m => [m.fill, m.sure]), [[1, true]]);
  assert.equal(bearingOffset([0, 0], [0, -1], [-5, 0]), -90);
});

test('HUD wording and reading time', () => {
  assert.equal(sentence('GUARD 2 IS ARRESTING YOU'), 'Guard 2 is arresting you');
  assert.equal(sentence('Already fine'), 'Already fine');
  assert.equal(readingTime('Door open.'), 3);
  assert.equal(readingTime('x'.repeat(400)), 9);
});
