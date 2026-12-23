// Takes the comparison pictures: npm run views -- "a name for this set"
// Then open scripts/score-views.html on the dev server to see two sets side by side.
// It starts its own dev server and its own hidden Chrome with a throwaway profile, and saves
// to views/, which git ignores. If Chrome is somewhere unusual, set CHROME_PATH.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { openChrome, sleep } from './score/chrome.mjs';

const label = process.argv[2];
if (!label) { console.error('Name this set: npm run views -- "before armor levels"'); process.exit(1); }
const folder = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
if (!folder) { console.error('The name needs at least one letter or number.'); process.exit(1); }
const root = join(import.meta.dirname, '..'), out = join(root, 'views', folder), indexFile = join(root, 'views', 'index.json');
if (existsSync(out)) { console.error(`There is already a set called "${folder}". Choose another name, so the old pictures are kept.`); process.exit(1); }

const profile = mkdtempSync(join(tmpdir(), 'game-views-'));
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 5190 } });
let chrome, finished = false;
try {
  await server.listen();
  const address = server.resolvedUrls.local[0], pictures = [];
  chrome = await openChrome(profile);
  mkdirSync(out, { recursive: true });
  const seen = new Map();
  const save = (name, data) => {
    // No two views look the same, so equal pictures mean the drawing failed (a blank canvas).
    if (seen.has(data)) throw new Error(`"${name}" came out identical to "${seen.get(data)}", so the pictures are not usable.`);
    seen.set(data, name);
    writeFileSync(join(out, `${name}.jpg`), Buffer.from(data, 'base64')); pictures.push(name);
  };

  await chrome.send('Page.navigate', { url: `${address}scripts/score-views.html?render` });
  await chrome.until('!!window.views', 'the views page');
  for (const name of await chrome.run('window.views.names')) {
    const { picture, calls, triangles } = await chrome.run(`window.views.draw(${JSON.stringify(name)})`);
    save(name, picture.split(',')[1]);
    console.log(`${name.padEnd(20)} ${String(calls).padStart(4)} draws  ${Math.round(triangles / 1000)}k triangles`);
  }

  // The loadout screen, reached the way a player reaches it. The profile is new, so it shows the defaults.
  await chrome.send('Page.navigate', { url: address });
  const button = text => `[...document.querySelectorAll('button')].find(button => button.offsetParent && button.textContent.trim().startsWith(${JSON.stringify(text)}))`;
  for (const [name, found] of [['Start a mission', button('Start a mission')], ['first building', `document.querySelector('[data-building=martelli]')`], ['first mission', `document.querySelector('[data-mission]')`], ['Choose your kit', button('Choose your kit')]]) { await chrome.until(`!!${found}`, `the "${name}" button`); await chrome.run(`${found}.click()`); }
  await chrome.until(`!!document.querySelector('#kit-menu[open]')`, 'the loadout screen'); await sleep(900);
  save('screen-loadout', (await chrome.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 })).data);

  const sets = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : [];
  sets.push({ label, folder, date: new Date().toLocaleDateString('en-CA'), pictures });
  writeFileSync(indexFile, JSON.stringify(sets, null, 2) + '\n'); finished = true;
  console.log(`\nSaved ${pictures.length} pictures in views/${folder}.`);
  if (chrome.errors.length) { console.error('The page reported errors:\n' + chrome.errors.join('\n')); process.exitCode = 1; }
} finally {
  if (!finished) rmSync(out, { recursive: true, force: true }); // half a set, made by this run
  await chrome?.close(); await server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
