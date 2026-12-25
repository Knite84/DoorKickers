import { test } from 'node:test';
import { deepStrictEqual, throws } from 'node:assert/strict';
import { parsePerfOptions } from '../scripts/perf-options.mjs';

test('benchmark options supply the specified initial defaults', () => {
  deepStrictEqual(parsePerfOptions([]), { preset: 'Medium', target: 'off', scenario: 'all', runs: 3, seconds: 60, label: 'baseline' });
});

test('benchmark options accept supported initial settings', () => {
  deepStrictEqual(parsePerfOptions(['--preset', 'Low', '--target', 'off', '--scenario', 'rain', '--runs', '1', '--seconds', '10', '--label', 'before-low']),
    { preset: 'Low', target: 'off', scenario: 'rain', runs: 1, seconds: 10, label: 'before-low' });
});

test('benchmark options reject malformed, unsafe and not-yet-implemented values', () => {
  for (const args of [['--preset', 'Performance'], ['--target', '30'], ['--scenario', 'other'], ['--runs', '0'], ['--seconds', '1.5'], ['--runs', '9007199254740992'], ['--label', '../outside'], ['--label', 'CON'], ['--preset'], ['--unknown', 'x'], ['--runs', '1', '--runs', '2']]) {
    throws(() => parsePerfOptions(args), undefined, args.join(' '));
  }
});
