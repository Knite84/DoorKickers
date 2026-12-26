import { test } from 'node:test';
import { deepStrictEqual, equal, throws } from 'node:assert/strict';
import { parsePerfOptions, perfDiagnosticReason } from '../scripts/perf-options.mjs';

test('benchmark options supply the specified initial defaults', () => {
  deepStrictEqual(parsePerfOptions([]), { preset: 'Medium', target: 'off', scenario: 'all', runs: 3, seconds: 60, label: 'baseline' });
});

test('benchmark options accept supported initial settings', () => {
  deepStrictEqual(parsePerfOptions(['--preset', 'Low', '--target', 'off', '--scenario', 'rain', '--runs', '1', '--seconds', '10', '--label', 'before-low']),
    { preset: 'Low', target: 'off', scenario: 'rain', runs: 1, seconds: 10, label: 'before-low' });
});

test('benchmark options reject malformed, unsafe and not-yet-implemented values', () => {
  for (const args of [['--preset', 'Other'], ['--target', '45'], ['--scenario', 'other'], ['--runs', '0'], ['--seconds', '1.5'], ['--runs', '9007199254740992'], ['--label', '../outside'], ['--label', 'CON'], ['--preset'], ['--unknown', 'x'], ['--runs', '1', '--runs', '2']]) {
    throws(() => parsePerfOptions(args), undefined, args.join(' '));
  }
});

test('performance preset and automatic targets are available', () => {
  for (const target of ['off', '30', '60']) {
    deepStrictEqual(parsePerfOptions(['--preset', 'Performance', '--target', target]), { ...parsePerfOptions([]), preset: 'Performance', target });
  }
});

test('structural validation permits a full breach diagnostic without qualifying for benchmark evidence', () => {
  const options = { ...parsePerfOptions([]), scenario: 'breach', runs: 1, seconds: 60 };
  const validate = { diagnostic: true, structure: 'validate' };
  equal(perfDiagnosticReason(options, validate), 'Structural cache visibility validation; not a benchmark result');
  throws(() => perfDiagnosticReason(options, { structure: 'validate' }), /diagnostic mode/i);
  throws(() => perfDiagnosticReason({ ...options, seconds: 61 }, validate), /at most 60 seconds/);
  throws(() => perfDiagnosticReason({ ...options, scenario: 'all' }, validate), /one scenario/);
  throws(() => perfDiagnosticReason({ ...options, runs: 3 }, validate), /one run/);
  for (const structure of ['off', 'measure', 'cache']) {
    throws(() => perfDiagnosticReason(options, { diagnostic: true, structure }), /at most 10 seconds/);
    equal(perfDiagnosticReason({ ...options, seconds: 10 }, { diagnostic: true, structure }), 'Short diagnostic; not a benchmark result');
    equal(perfDiagnosticReason(options, { structure }), null);
  }
});
