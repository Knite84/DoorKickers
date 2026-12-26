// Browser smoke check for the live performance readout and both render paths.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { openChrome, sleep } from './score/chrome.mjs';

const root = join(import.meta.dirname, '..'), profile = mkdtempSync(join(tmpdir(), 'game-stats-'));
const peek = { name: 'stats-check-only', transform: (code, id) => /\/src\/main\.js(\?|$)/.test(id)
  ? `${code}\n;window.statsCheck = { get state() { return state; }, get scene() { return scene; }, get samples() { return performanceStats.records(); } };` : null };
let server, chrome;
try {
  server = await createServer({ root, logLevel: 'error', plugins: [peek], server: { host: '127.0.0.1', port: 5194, strictPort: true } });
  await server.listen();
  chrome = await openChrome(profile, { headless: false });
  await chrome.send('Page.navigate', { url: server.resolvedUrls.local[0] });
  await chrome.send('Page.bringToFront');
  await chrome.until('!!window.statsCheck && !!document.querySelector("[data-action=start]")', 'title screen');
  const click = async selector => { await chrome.until(`!!document.querySelector(${JSON.stringify(selector)})`, selector); await chrome.run(`document.querySelector(${JSON.stringify(selector)}).click()`); await sleep(100); };
  await click('[data-action=start]'); await click('[data-building="courtyard"]');
  await click('[data-screen=setup] [data-action=briefing]'); await click('[data-action=planning]'); await click('#kit-menu[open] #kit-deploy');
  await chrome.until(`window.statsCheck.state.status === 'active' && !window.statsCheck.scene.capturingLight()`, 'active mission');
  const setPreset = async name => { await chrome.run(`document.querySelector('#graphics-preset').value = ${JSON.stringify(name)}; document.querySelector('#graphics-preset').dispatchEvent(new Event('change'))`); };
  await chrome.run(`document.querySelector('#graphics-stats').checked = true; document.querySelector('#graphics-stats').dispatchEvent(new Event('change'))`);
  for (const preset of ['Low', 'Medium']) {
    await setPreset(preset);
    await chrome.until(`document.querySelector('#render-stats').textContent.includes('FPS')`, `${preset} performance readout`);
    await sleep(600);
    const result = await chrome.run(`({ text: document.querySelector('#render-stats').textContent, info: window.statsCheck.scene.renderStats(), focused: document.hasFocus(), samples: window.statsCheck.samples })`);
    if (!result.focused || !result.text.includes('CPU') || !result.text.includes('GPU') || !(result.info.calls > 0) || !(result.info.triangles > 0)) throw new Error(`${preset} readout or render counters were invalid: ${JSON.stringify(result)}`);
    console.log(`ok      ${preset} render path: ${result.text}`);
    const intervals = result.samples.map(sample => sample.interval).filter(Number.isFinite);
    if (intervals.length) console.log(`        ${intervals.length} intervals; longest ${Math.max(...intervals).toFixed(1)} ms; ${intervals.filter(value => value > 100).length} over 100 ms`);
  }
  // Exercise live switches on one context. Wait for real draws after every change.
  const change = async (key, value) => {
    const info = await chrome.run(`(async () => {
      const input = document.querySelector('#graphics-${key}');
      if ('${key}' === 'reset') input.click();
      else {
        input.value = ${JSON.stringify(String(value))};
        if (!input.value) throw Error('Missing graphics option');
        input.dispatchEvent(new Event('change'));
      }
      for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
      return { ...window.statsCheck.scene.renderStats(), saved: JSON.parse(localStorage.getItem('stealth-graphics-v1')) };
    })()`);
    if (!(info.calls > 0) || info.pendingQueries > 4) throw Error('Invalid draw or query count');
    return info;
  };
  const low = await change('preset', 'Low');
  const bloom = await change('bloom', true);
  if (bloom.post?.join() !== 'RenderPass,UnrealBloomPass,OutputPass') throw Error('Bloom only failed');
  const perf = await change('preset', 'Performance');
  if (perf.post || perf.shadows.enabled || perf.shadows.sunCasts || perf.rainCount !== Math.ceil(low.rainCount / 2) ||
      Object.keys(perf.saved.overrides).length) throw Error('Performance settings failed');
  await change('target', 30);
  const high = await change('preset', 'High');
  if (high.saved.targetFps !== 30 || high.shadows.size !== 2048 || high.post?.length !== 5) throw Error('High restoration failed');
  const noSun = await change('shadowSize', 0);
  if (noSun.shadows.enabled || noSun.shadows.sunCasts || noSun.post?.length !== 5) throw Error('Independent shadow toggle failed');
  const capped = await change('maxBuffer', '720p');
  if (capped.width > 1280 || capped.height > 720) throw Error('Render ceiling exceeded');
  const reset = await change('reset');
  if (reset.saved.targetFps || reset.saved.preset !== 'High' || reset.shadows.size !== 2048 || Object.keys(reset.saved.overrides).length) throw Error('Graphics reset failed');
  const counts = [];
  for (let i = 0; i < 10; i++) {
    await change('preset', 'Performance');
    const { textures, geometries, programs, pendingQueries } = await change('preset', 'High');
    counts.push({ textures, geometries, programs, pendingQueries });
  }
  console.table(counts);
  for (const key of ['textures', 'geometries', 'programs']) {
    if (counts.slice(3).every((row, i) => row[key] > counts[i + 2][key])) throw Error('Persistent growth in ' + key);
  }
  await change('preset', 'Medium');
  console.log('ok      independent effects, shadow restoration, reset, density and repeated switches');
  await chrome.run(`window.statsCheck.state.status = 'paused'`);
  await chrome.until(`document.querySelector('#render-stats').textContent === ''`, 'paused readout to clear');
  await chrome.run(`window.statsCheck.state.status = 'active'`);
  await chrome.until(`document.querySelector('#render-stats').textContent.includes('FPS')`, 'resumed readout');
  await chrome.run(`document.querySelector('#graphics-stats').checked = false; document.querySelector('#graphics-stats').dispatchEvent(new Event('change'))`);
  if (!await chrome.run(`document.querySelector('#render-stats').hidden`)) throw new Error('Performance readout did not hide');
  if (chrome.errors.length) throw new Error(chrome.errors.join('\n'));
  console.log('ok      pause, resume and hidden readout');
} finally {
  try { await chrome?.close(); } finally {
    try { await server?.close(); } finally { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  }
}
