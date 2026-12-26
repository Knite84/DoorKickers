import { execFileSync, spawn } from 'node:child_process';
import { cpus, hostname, totalmem, release, platform } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runSuite, suiteOptions } from './perf-suite.mjs';

const root = join(import.meta.dirname, '..');
function launch({ source, options }) {
  const env = { ...process.env, DOOR_KICKERS_PERF_DPR: '1', DOOR_KICKERS_PERF_SOURCE: source, DOOR_KICKERS_PERF_GPU: 'off', DOOR_KICKERS_PERF_EXPERIMENT: 'off', DOOR_KICKERS_PERF_STRUCTURE: 'off' };
  delete env.DOOR_KICKERS_PERF_DIAGNOSTIC;
  const args = Object.entries(options).flatMap(([key, value]) => ['--' + key, String(value)]);
  return new Promise(resolve => {
    const child = spawn(process.execPath, [join(root, 'scripts', 'perf-check.mjs'), ...args], { cwd: root, env, stdio: 'inherit' });
    child.once('error', error => resolve({ error: error.message }));
    child.once('exit', (code, signal) => resolve({ code, signal }));
  });
}

async function execute(single) {
  const config = suiteOptions(process.argv.slice(2), single);
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const machine = { host: hostname(), cpu: cpus()[0]?.model, memory: totalmem(), os: platform() + ' ' + release() };
  const report = await runSuite(config, { resultsRoot: join(root, 'perf-results'), revision, machine, launch });
  if (report.status !== 'passed') process.exitCode = 1;
  if (report.error) console.error('After resolving the issue, repeat the same command with --resume. Keep power and display settings unchanged.');
}

export async function main(single = false) {
  try { await execute(single); }
  catch (error) {
    console.error(error.code === 'EEXIST' ? 'Benchmark label in use. Choose a fresh label or use --resume for a stopped suite.' : error.message);
    process.exitCode = 1;
  }
}

if (import.meta.main ?? (import.meta.url === pathToFileURL(process.argv[1]).href)) await main();
