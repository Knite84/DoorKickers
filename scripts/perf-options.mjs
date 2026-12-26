// Phase 0 options. New presets and targets must be enabled only when implemented.
const defaults = Object.freeze({ preset: 'Medium', target: 'off', scenario: 'all', runs: 3, seconds: 60, label: 'baseline' });
const choices = { preset: ['Performance', 'Low', 'Medium', 'High'], target: ['off', '30', '60'], scenario: ['all', 'exterior', 'interior', 'breach', 'rain', 'control'] };

export function parsePerfOptions(args) {
  const result = { ...defaults };
  const seen = new Set();
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i];
    const name = typeof flag === 'string' && flag.startsWith('--') ? flag.slice(2) : '';
    if (!Object.hasOwn(defaults, name) || seen.has(name) || i + 1 >= args.length) throw new Error(`Invalid benchmark option: ${flag}`);
    seen.add(name);
    const value = args[i + 1];
    if (choices[name]) {
      if (!choices[name].includes(value)) throw new Error(`Invalid ${name}: ${value}`);
      result[name] = value;
    } else if (name === 'runs' || name === 'seconds') {
      if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error(`Invalid ${name}: ${value}`);
      result[name] = Number(value);
    } else {
      // Safe as a single directory name on Windows and Unix; disallow reserved Windows names.
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(value) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(value)) throw new Error(`Invalid label: ${value}`);
      result.label = value;
    }
  }
  return result;
}

// Validation checks can exercise all three scheduled breach events, but their
// extra visibility work makes the capture ineligible for performance evidence.
export function perfDiagnosticReason(options, { diagnostic = false, structure = 'off' } = {}) {
  if (structure === 'validate' && !diagnostic) throw new Error('Use diagnostic mode for structural cache visibility validation.');
  if (!diagnostic) return null;
  const seconds = structure === 'validate' ? 60 : 10;
  if (options.runs !== 1 || options.seconds > seconds || options.scenario === 'all') throw new Error(`Diagnostic mode requires one scenario, one run and at most ${seconds} seconds.`);
  return structure === 'validate' ? 'Structural cache visibility validation; not a benchmark result' : 'Short diagnostic; not a benchmark result';
}
