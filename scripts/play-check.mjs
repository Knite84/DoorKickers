// Opens the real game and starts every building and every designed mission in turn, without
// reloading in between: npm run play-check. It fails if one does not start, if its clock stands
// still, or if the page reports an error. The unit tests never load src/scene.js or src/main.js,
// so run this after changing either, or after adding a building.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { openChrome, sleep } from './score/chrome.mjs';
import { maps } from '../src/maps/index.js';
import { missions, missionsAt } from '../src/missions.js';

const root = join(import.meta.dirname, '..'), profile = mkdtempSync(join(tmpdir(), 'game-play-'));
// Lets this script see the running mission. Only this server adds it; the game itself has no such thing.
const peek = { name: 'peek', transform: (code, id) => /\/src\/main\.js(\?|$)/.test(id) ? `${code}\n;window.game = { get state() { return state; }, get map() { return map; }, restart: () => showBuildings() };` : null };
const server = await createServer({ root, logLevel: 'error', plugins: [peek], server: { host: '127.0.0.1', port: 5191 } });
let chrome;
try {
  await server.listen();
  chrome = await openChrome(profile);
  await chrome.send('Page.navigate', { url: server.resolvedUrls.local[0] });
  await chrome.until(`!!window.game && !!document.querySelector('[data-screen=buildings]')`, 'the first screen');
  const click = async selector => { await chrome.until(`!!document.querySelector(${JSON.stringify(selector)})`, selector); await chrome.run(`document.querySelector(${JSON.stringify(selector)}).click()`); await sleep(100); };
  const jobs = [...Object.keys(maps).map(map => ({ name: `building ${map}`, map })), ...Object.keys(missions).map(mission => ({ name: `mission ${mission}`, mission }))];
  for (const { name, map, mission } of jobs) {
    const before = chrome.errors.length;
    let problem = '';
    try {
      // The way a player goes: the building, then a mission there; without any, straight to a custom one.
      const building = map ?? missions[mission].map;
      await click(`[data-building="${building}"]`);
      if (missionsAt(building).length) await click(`[data-mission="${mission ?? 'custom'}"]`);
      if (map) await click('[data-screen=setup] [data-action=briefing]');
      if (building === 'larkwater') {
        await chrome.run(`{ const entry = document.querySelector('[data-rule=entryPoint]'); entry.value = 'west'; entry.dispatchEvent(new Event('change', { bubbles: true })); }`);
      }
      await click('[data-action=planning]'); await click('#kit-menu[open] #kit-deploy');
      await chrome.until(`window.game.state.status === 'active'`, 'the mission to start');
      await chrome.until(`!document.querySelector('#hud-minimap').hidden && document.querySelector('#minimap-location').textContent && document.querySelector('#minimap-canvas').getContext('2d').getImageData(180, 180, 1, 1).data[3] === 255`, 'the HUD minimap to render');
      const loaded = await chrome.run('window.game.map.id');
      if (loaded !== maps[building].id) throw new Error(`Chose ${maps[building].id}, but ${loaded} was loaded.`);
      const start = await chrome.run('window.game.state.elapsed'); await sleep(1000);
      const moved = await chrome.run('window.game.state.elapsed') - start;
      if (!(moved > 0.2)) problem = `the mission clock stands still (${moved.toFixed(2)} s in a second)`;
      if (building === 'larkwater' && !problem) {
        const toggle = () => chrome.run(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM', bubbles: true }))`);
        const positions = () => chrome.run(`[...document.querySelectorAll('.map-marker')].map(m => [parseFloat(m.style.left), parseFloat(m.style.top)])`);
        const separation = ([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
        await toggle();
        await chrome.until(`window.game.state.status === 'paused' && !document.querySelector('#map-markers').hidden && document.querySelector('#map-target-status').textContent.includes('Harlow House')`, 'neighborhood map and target marker');
        await chrome.until(`document.querySelectorAll('#map-exit-markers .map-marker:not([hidden])').length === window.game.map.extractions.length`, 'all neighborhood extraction markers');
        await chrome.until(`document.querySelector('#hud-minimap').hidden`, 'the HUD minimap to hide under the tactical map');
        await sleep(300);
        const elapsed = await chrome.run('window.game.state.elapsed');
        const initial = await positions();
        const [x, y] = await chrome.run(`{ const r = document.querySelector('#world').getBoundingClientRect(); [r.width / 2, r.height / 2]; }`);
        await chrome.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -200 });
        await sleep(200);
        const zoomed = await positions();
        if (!(separation(zoomed) > separation(initial))) throw new Error('Tactical map wheel did not zoom in.');
        await chrome.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: 200 });
        await sleep(200);
        if (!(separation(await positions()) < separation(zoomed))) throw new Error('Tactical map wheel did not zoom out.');
        await click('#map-zoom-in');
        const beforePan = await positions();
        await chrome.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
        await chrome.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + 50, y: y + 20, button: 'left', buttons: 1 });
        await chrome.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + 50, y: y + 20, button: 'left', buttons: 0, clickCount: 1 });
        await sleep(200);
        const panned = await positions();
        if (Math.hypot(panned[0][0] - beforePan[0][0], panned[0][1] - beforePan[0][1]) < 20) throw new Error('Tactical map drag did not pan.');
        await click('#map-house');
        await click('#map-center');
        await click('#map-overview');
        const restored = await positions();
        if (Math.abs(separation(restored) - separation(initial)) > 3) throw new Error('Tactical map overview did not restore its initial scale.');
        if (await chrome.run('window.game.state.elapsed') !== elapsed) throw new Error('Mission clock advanced while tactical map was open.');
        await toggle();
        await chrome.until(`window.game.state.status === 'active' && document.querySelector('#map-markers').hidden`, 'map closed and mission resumed');
        await chrome.until(`!document.querySelector('#hud-minimap').hidden`, 'the minimap to return after the tactical map closes');
        await chrome.run(`{ const {state, map} = window.game; const exit = map.extractions.find(point => point.id !== state.entryPoint); state.collected = true; state.player = [...exit.position]; state.playerY = exit.elevation; }`);
        await chrome.until(`window.game.state.status === 'complete' && window.game.state.extractedAt.id !== window.game.state.entryPoint`, 'successful extraction from a different arrival');
      }
    } catch (error) { problem = error.message; }
    if (chrome.errors.length > before) problem = chrome.errors.slice(before).join('\n');
    console.log(`${problem ? 'FAILED' : 'ok    '}  ${name}${problem ? `\n${problem}` : ''}`);
    if (problem) { process.exitCode = 1; break; }   // a broken page would fail everything after it too
    await chrome.run(`window.game.state.status = 'planning'; window.game.restart(); 0`);
  }
} finally {
  await chrome?.close(); await server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
