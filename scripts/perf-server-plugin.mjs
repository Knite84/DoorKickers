import { instrumentMain, instrumentStructure } from './perf-transform.mjs';
import { applyPerfExperiment } from './perf-experiment.mjs';
import { applyStructureCache } from './perf-structure-cache.mjs';
import { join } from 'node:path';

// Only a local Vite server configured with this plugin exposes these controls.
export function perfServerPlugin({ experiment = 'off', gpu = true, baseline = false, sharedScriptRoot = null, structure = 'off' } = {}) {
  if (!['off', 'measure', 'cache', 'validate'].includes(structure) || (baseline && ['cache', 'validate'].includes(structure))) throw new Error('Invalid structural display profiling mode');
  return {
    name: 'local-perf-only',
    resolveId(id) {
      if (sharedScriptRoot && ['/scripts/perf-driver.mjs', '/scripts/perf-validation.mjs', '/scripts/perf-structure-cache.mjs'].includes(id)) return join(sharedScriptRoot, id.slice(1));
      return null;
    },
    transform(code, id) {
      if (/\/src\/simulation\.js(\?|$)/.test(id)) return `${code}\nexport { playerSupport as perfPlayerSupport };`;
      if (/\/src\/scene\.js(\?|$)/.test(id)) {
        let result = applyPerfExperiment(code, 'scene', experiment);
        if (baseline) {
          const anchor = 'renderStats: () => ({';
          if (result.indexOf(anchor) < 0 || result.indexOf(anchor) !== result.lastIndexOf(anchor)) throw new Error('Baseline shadow inspection anchor missing or ambiguous');
          result = result.replace(anchor, `${anchor} shadows: { enabled: renderer.shadowMap.enabled, sunCasts: sun.castShadow },`);
        }
        if (structure !== 'off') result = instrumentStructure(applyStructureCache(result, structure));
        return result === code ? null : result;
      }
      if (!/\/src\/main\.js(\?|$)/.test(id)) return null;
      return `${instrumentMain(applyPerfExperiment(code, 'main', experiment), { gpu })}\n;window.perfGame = {
        get ready() { return !!scene && !preparing && !deploying && state.status === 'active' && !scene.capturingLight(); },
        place(p) { state.player = [...p.player]; state.playerY = p.y; state.velocityY = 0; scene.reset(p.yaw); scene.look(0, p.pitch); },
        inspect() { const canvas = document.querySelector('#world'), rect = canvas.getBoundingClientRect(), gl = canvas.getContext('webgl2');
          const debug = gl?.getExtension('WEBGL_debug_renderer_info'), player = [...state.player], y = state.playerY;
          return { map: map.id, status: state.status, player, y, support: perfSupport(state, map, y, player),
            blocked: perfObstacles(map, state.doors, state.wallPieces, true, y, 1.8, state.windowHealth, perfProps(state, map)).some(b => perfIntersects(player, player, b, 0.28)),
            guards: state.guards.length, inventory: state.inventory, rules: { ...rules }, graphics: { ...graphics }, timeOfDay: state.timeOfDay,
            damage: perfDamageSnapshot(state), shadows: scene.renderStats().shadows,
            viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio, canvasWidth: rect.width, canvasHeight: rect.height, bufferWidth: canvas.width, bufferHeight: canvas.height },
            focus: document.hasFocus(), hidden: document.hidden, context: gl ? { antialias: gl.getContextAttributes()?.antialias ?? null,
              renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null, vendor: debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : null } : null,
            userAgent: navigator.userAgent };
        }
      };\nimport { activeProps as perfProps } from '/src/world.js';\nimport { damageSnapshot as perfDamageSnapshot } from '/scripts/perf-validation.mjs';\nimport { perfPlayerSupport as perfSupport, obstacles as perfObstacles, intersectsBox as perfIntersects } from '/src/simulation.js';`;
    },
  };
}
