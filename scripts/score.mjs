// The scoreboard: npm run score
//   npm run score                     print today's numbers beside the last saved ones
//   npm run score -- --save "label"   also add them to docs/score-history.json
//   npm run score -- --changed        print only what changed
// Lines marked * differ from the last saved result. Frame time is not here: it needs a real
// screen (see "Frame time" in docs/IMPROVEMENT_PLAN.md).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { botRuns, playMission, summarise } from './score/missions.mjs';
import { compare, formatTable, missionMetrics, rangeMetrics } from './score/report.mjs';

const SEEDS = 48, BATCH = 4; // missions per run, and how many of them one job plays
const historyFile = new URL('../docs/score-history.json', import.meta.url);

if (!isMainThread) {
  parentPort.postMessage(workerData.run ? workerData.seeds.map(seed => playMission(workerData.run, seed)) : rangeMetrics());
} else {
  const args = process.argv.slice(2), saveAt = args.indexOf('--save');
  const label = saveAt >= 0 ? args[saveAt + 1] : null;
  if (saveAt >= 0 && (!label || label.startsWith('--'))) { console.error('Give the saved result a name: npm run score -- --save "armor levels"'); process.exit(1); }

  const started = performance.now();
  const work = data => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: data });
    worker.once('message', resolve); worker.once('error', reject);
  });
  // One job per check, half as many at a time as the computer has threads so it stays usable.
  // SCORE_LANES=24 (say) runs more of them; the numbers are the same, only sooner.
  const batches = Array.from({ length: SEEDS / BATCH }, (_, batch) => Array.from({ length: BATCH }, (_, index) => batch * BATCH + index + 1));
  const jobs = [{}, ...botRuns.flatMap(run => batches.map(seeds => ({ run, seeds })))], results = [];
  let next = 0;
  const lane = async () => { while (next < jobs.length) { const index = next++; results[index] = await work(jobs[index]); } };
  await Promise.all(Array.from({ length: Math.min(jobs.length, Number(process.env.SCORE_LANES) || Math.max(1, availableParallelism() >> 1)) }, lane));

  const range = results[0], missions = botRuns.map(run => summarise(results.filter((_, index) => jobs[index].run === run).flat()));
  const metrics = Object.assign({}, range.metrics, ...missions.map((result, index) => missionMetrics(botRuns[index].key, result)));
  const history = existsSync(historyFile) ? JSON.parse(readFileSync(historyFile, 'utf8')) : [];
  const last = history.at(-1), rows = compare(last?.metrics, metrics);

  console.log(last ? `Last saved: "${last.label}", ${last.date} -> now\n` : 'Nothing saved yet to compare with.\n');
  const shown = args.includes('--changed') && last ? rows.filter(row => row.changed || row.before === undefined) : rows;
  console.log(shown.length ? formatTable(shown, !!last) : 'Nothing changed.');
  if (!args.includes('--changed')) {
    console.log('\nGuns by result (chest / vest / plates / leg):');
    for (const { key, names } of range.outcomes) console.log(`  ${key}  ${String(names.length).padStart(2)}  ${names.join(', ')}`);
  }
  if (label) {
    const git = (...command) => { try { return execFileSync('git', command, { encoding: 'utf8' }).trim(); } catch { return ''; } };
    history.push({ label, date: new Date().toLocaleDateString('en-CA'), commit: git('rev-parse', '--short', 'HEAD'), uncommittedChanges: !!git('status', '--porcelain', '--', 'src'), metrics });
    writeFileSync(historyFile, JSON.stringify(history, null, 2) + '\n');
    console.log(`\nSaved as "${label}" in docs/score-history.json.`);
  }
  console.log(`\n${SEEDS} missions per run, ${((performance.now() - started) / 1000).toFixed(0)} s.`);
}
