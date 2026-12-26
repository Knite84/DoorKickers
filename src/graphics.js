export const graphicsPresets = {
  Performance: { resolution: 0.65, shadowSize: 0, antialias: false, maxBuffer: '720p', rain: 'half', particles: 'half' },
  Low: { resolution: 0.65, shadowSize: 1024, antialias: false },
  Medium: { resolution: 0.85, shadowSize: 1536, antialias: true, bloom: true, smaa: true },
  High: { resolution: 1, shadowSize: 2048, antialias: true, occlusion: true, bloom: true, smaa: true },
};

const storageKey = 'stealth-graphics-v1';
export const exposureRange = { min: 0.6, max: 1.8, initial: 1.2 };

const toggle = [false, true];
export const graphicsOptions = {
  maxBuffer: ['Maximum render size', ['display', '720p', '900p', '1080p']],
  shadowSize: ['Sun shadows', [0, 512, 1024, 1536, 2048]],
  bloom: ['Bloom', toggle],
  smaa: ['Edge smoothing (SMAA)', toggle],
  occlusion: ['Ambient occlusion', toggle],
  rain: ['Rain density', ['full', 'half']],
  particles: ['Impact particles', ['full', 'half']],
};

export function normalizeGraphics(saved) {
  const overrides = {};
  const source = saved?.overrides;
  if (source && typeof source === 'object' && !Array.isArray(source)) {
    for (const [key, [, values]] of Object.entries(graphicsOptions)) {
      if (Object.hasOwn(source, key) && values.includes(source[key])) overrides[key] = source[key];
    }
  }
  return {
    preset: typeof saved?.preset === 'string' && Object.hasOwn(graphicsPresets, saved.preset) ? saved.preset : 'Medium',
    showStats: saved?.showStats === true,
    exposure: Number.isFinite(saved?.exposure)
      ? Math.max(exposureRange.min, Math.min(exposureRange.max, saved.exposure))
      : exposureRange.initial,
    targetFps: [30, 60].includes(saved?.targetFps) ? saved.targetFps : 0,
    overrides,
  };
}

export function resolveGraphics(settings) {
  const { preset, targetFps, overrides } = normalizeGraphics(settings);
  return { maxBuffer: 'display', rain: 'full', particles: 'full', bloom: false, smaa: false, occlusion: false,
    ...graphicsPresets[preset], ...overrides, preset, targetFps };
}

export function loadGraphics() {
  try { return normalizeGraphics(JSON.parse(localStorage.getItem(storageKey))); }
  catch { return normalizeGraphics(); }
}

export function saveGraphics(graphics) {
  try { localStorage.setItem(storageKey, JSON.stringify(normalizeGraphics(graphics))); }
  catch { /* Graphics settings still apply for this page. */ }
}

function describe(value) {
  if (value === false || value === 0) return 'Off';
  if (value === true) return 'On';
  return String(value).replace(/^./, c => c.toUpperCase());
}

export function bindGraphicsControls(panel, settings, apply) {
  const preset = panel.querySelector('#graphics-preset');
  const target = panel.querySelector('#graphics-target');
  const controls = [];
  const advanced = panel.querySelector('details');
  for (const [key, [title, options]] of Object.entries(graphicsOptions)) {
    const row = document.createElement('div'), label = document.createElement('label'), input = document.createElement('select');
    row.className = 'setting';
    label.htmlFor = input.id = 'graphics-' + key;
    label.textContent = title;
    input.add(new Option('Preset', ''));
    for (const value of options) input.add(new Option(describe(value), String(value)));
    input.addEventListener('change', () => {
      if (!input.value) delete settings.overrides[key];
      else settings.overrides[key] = options.find(value => String(value) === input.value);
      apply();
    });
    row.append(label, input);
    advanced.append(row);
    controls.push({ input, key });
  }
  function sync() {
    preset.value = settings.preset;
    target.value = String(settings.targetFps);
    const defaults = resolveGraphics({ preset: settings.preset });
    for (const { input, key } of controls) {
      input.options[0].textContent = 'Preset (' + describe(defaults[key]) + ')';
      input.value = String(settings.overrides[key] ?? '');
    }
  }
  preset.addEventListener('change', () => {
    settings.preset = preset.value;
    settings.overrides = {};
    sync();
    apply();
  });
  target.addEventListener('change', () => { settings.targetFps = Number(target.value); apply(); });
  panel.querySelector('#graphics-reset').addEventListener('click', () => {
    settings.overrides = {};
    settings.targetFps = 0;
    sync();
    apply();
  });
  sync();
}
