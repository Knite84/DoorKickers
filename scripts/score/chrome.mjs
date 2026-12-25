// Drives a hidden Chrome for scripts/views.mjs and scripts/play-check.mjs: its own process and a
// throwaway profile the caller makes. If Chrome is somewhere unusual, set CHROME_PATH.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const chromePath = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(path => path && existsSync(path));
if (!chromePath) { console.error('Chrome was not found. Set CHROME_PATH to its program file.'); process.exit(1); }

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function openChrome(profile, { headless = true } = {}) {
  const chrome = spawn(chromePath, [...(headless ? ['--headless=new'] : []), '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=1600,900',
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
