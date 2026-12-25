import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Create the run directory atomically; a prior run is never replaced.
// The caller supplies a label validated by parsePerfOptions.
export function createPerfOutput(root, label) {
  if (typeof label !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(label) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(label)) {
    throw new Error('Invalid benchmark label');
  }
  mkdirSync(root, { recursive: true });
  const directory = join(root, label);
  mkdirSync(directory); // EEXIST is intentional: retain every existing run.
  return directory;
}

// Exclusive creation also protects against accidental replacement within a run.
export function writePerfFile(directory, name, data) {
  if (typeof name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(name) || name === '.' || name === '..') throw new Error('Invalid output filename');
  writeFileSync(join(directory, name), data, { flag: 'wx' });
}
