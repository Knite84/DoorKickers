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
const peek = { name: 'peek', transform: (code, id) => /\/src\/main\.js(\?|$)/.test(id) ? `${code}\n;window.game = { get state() { return state; }, get map() { return map; }, screens };` : null };
const server = await createServer({ root, logLevel: 'error', plugins: [peek], server: { host: '127.0.0.1', port: 5191 } });
let chrome;
try {
  await server.listen();
  chrome = await openChrome(profile);
  await chrome.send('Page.navigate', { url: server.resolvedUrls.local[0] });
  await chrome.until(`!!window.game && !!document.querySelector('[data-action=start]')`, 'the title screen');
  const click = async selector => { await chrome.until(`!!document.querySelector(${JSON.stringify(selector)})`, selector); await chrome.run(`document.querySelector(${JSON.stringify(selector)}).click()`); await sleep(100); };
  const jobs = [...Object.keys(maps).map(map => ({ name: `building ${map}`, map })), ...Object.keys(missions).map(mission => ({ name: `mission ${mission}`, mission }))];
  for (const { name, map, mission } of jobs) {
    const before = chrome.errors.length;
    let problem = '';
    try {
      // The way a player goes: the building, then a mission there; without any, straight to a custom one.
      const building = map ?? missions[mission].map;
      await click('[data-action=start]'); await click(`[data-building="${building}"]`);
      if (missionsAt(building).length) await click(`[data-mission="${mission ?? 'custom'}"]`);
      if (map) await click('[data-screen=setup] [data-action=briefing]');
      await click('[data-action=planning]'); await click('#kit-menu[open] #kit-deploy');
      await chrome.until(`window.game.state.status === 'active'`, 'the mission to start');
      const loaded = await chrome.run('window.game.map.id');
      if (loaded !== maps[building].id) throw new Error(`Chose ${maps[building].id}, but ${loaded} was loaded.`);
      const start = await chrome.run('window.game.state.elapsed'); await sleep(1000);
      const moved = await chrome.run('window.game.state.elapsed') - start;
      if (!(moved > 0.2)) problem = `the mission clock stands still (${moved.toFixed(2)} s in a second)`;
    } catch (error) { problem = error.message; }
    if (chrome.errors.length > before) problem = chrome.errors.slice(before).join('\n');
    console.log(`${problem ? 'FAILED' : 'ok    '}  ${name}${problem ? `\n${problem}` : ''}`);
    if (problem) { process.exitCode = 1; break; }   // a broken page would fail everything after it too
    await chrome.run(`window.game.state.status = 'planning'; window.game.screens.menu(''); 0`);
  }
} finally {
  await chrome?.close(); await server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
