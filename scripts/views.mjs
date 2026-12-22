// Takes the comparison pictures: npm run views -- "a name for this set"
// Then open scripts/score-views.html on the dev server to see two sets side by side.
// It starts its own dev server and its own hidden Chrome with a throwaway profile, and saves
// to views/, which git ignores. If Chrome is somewhere unusual, set CHROME_PATH.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const label = process.argv[2];
if (!label) { console.error('Name this set: npm run views -- "before armor levels"'); process.exit(1); }
const folder = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
if (!folder) { console.error('The name needs at least one letter or number.'); process.exit(1); }
const root = join(import.meta.dirname, '..'), out = join(root, 'views', folder), indexFile = join(root, 'views', 'index.json');
if (existsSync(out)) { console.error(`There is already a set called "${folder}". Choose another name, so the old pictures are kept.`); process.exit(1); }

const chromePath = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(path => path && existsSync(path));
if (!chromePath) { console.error('Chrome was not found. Set CHROME_PATH to its program file.'); process.exit(1); }

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function openChrome(profile) {
  const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=1600,900',
    '--enable-gpu', '--mute-audio', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--force-device-scale-factor=1', 'about:blank'], { stdio: 'ignore' });
  // Chrome writes the port it chose into its profile folder.
  const portFile = join(profile, 'DevToolsActivePort');
  for (let tries = 0; !existsSync(portFile); tries++) { if (tries > 100) { chrome.kill(); throw new Error('Chrome did not start.'); } await sleep(100); }
  await sleep(100);
  const port = readFileSync(portFile, 'utf8').split('\n')[0].trim();
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(target => target.type === 'page');
  const socket = new WebSocket(page.webSocketDebuggerUrl), waiting = new Map(), errors = [];
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); });
  let id = 0;
  const send = (method, params = {}) => new Promise((resolve, reject) => { waiting.set(++id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') errors.push(message.params.args.map(arg => arg.value ?? arg.description).join(' '));
    const call = waiting.get(message.id); if (!call) return;
    waiting.delete(message.id);
    if (message.error) call.reject(new Error(message.error.message)); else call.resolve(message.result);
  });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
  return {
    errors, send,
    run: async expression => {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    },
    async until(expression, what) { for (let tries = 0; !await this.run(expression); tries++) { if (tries > 300) throw new Error(`Timed out waiting for ${what}. ${errors.join(' ')}`); await sleep(100); } },
    close: async () => { await send('Browser.close').catch(() => {}); await sleep(500); chrome.kill(); },
  };
}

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
  for (const [name, found] of [['Start a mission', button('Start a mission')], ['first mission', `document.querySelector('[data-mission]')`], ['Loadout & planning', button('Loadout & planning')]]) { await chrome.until(`!!${found}`, `the "${name}" button`); await chrome.run(`${found}.click()`); }
  await chrome.until(`!!document.querySelector('#kit-menu[open]')`, 'the loadout screen'); await sleep(600);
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
