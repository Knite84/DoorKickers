import { test } from 'node:test';
import { equal, throws } from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPerfOutput, writePerfFile } from '../scripts/perf-output.mjs';

test('benchmark output retains prior runs and files', () => {
  const root = mkdtempSync(join(tmpdir(), 'perf-output-test-'));
  try {
    const dir = createPerfOutput(join(root, 'results'), 'before-medium');
    writePerfFile(dir, 'run.json', '{"valid":false}');
    throws(() => writePerfFile(dir, 'run.json', 'replacement'), { code: 'EEXIST' });
    throws(() => createPerfOutput(join(root, 'results'), 'before-medium'), { code: 'EEXIST' });
    equal(readFileSync(join(dir, 'run.json'), 'utf8'), '{"valid":false}');
    throws(() => createPerfOutput(root, '../escape'));
    throws(() => writePerfFile(dir, '../escape', 'x'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
