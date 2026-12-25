import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export const baselineRevision = 'd4e4861b424aef27b51f75f54bb612bc1a2a19ac';

export function baselineDependencyAliases(repository) {
  const three = resolve(repository, 'node_modules', 'three').replaceAll('\\', '/');
  return [
    { find: /^three$/, replacement: `${three}/build/three.module.js` },
    { find: /^three\/addons\//, replacement: `${three}/examples/jsm/` },
  ];
}

// Read a tracked revision into a fresh temporary directory without checking
// out or modifying the user's working tree. Vite can resolve dependencies from
// the existing installation through explicit aliases; no junction is needed.
export function createBaselineSource(repository) {
  const temporaryRoot = resolve(repository, 'perf-results');
  mkdirSync(temporaryRoot, { recursive: true });
  const temporary = resolve(mkdtempSync(join(temporaryRoot, 'door-perf-source-')));
  if (dirname(temporary).toLowerCase() !== temporaryRoot.toLowerCase()) throw new Error('Unexpected temporary source location');
  const source = join(temporary, 'source'), archive = join(temporary, 'source.tar');
  const dispose = () => rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  try {
    mkdirSync(source);
    execFileSync('git', ['archive', '--format=tar', '-o', archive, baselineRevision], { cwd: repository, stdio: 'pipe' });
    execFileSync('tar', ['-xf', archive, '-C', source], { cwd: repository, stdio: 'pipe' });
    return { source, dispose };
  } catch (error) {
    dispose(); throw error;
  }
}
