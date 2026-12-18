#!/usr/bin/env node
/**
 * Saved local runs: `npm run local-runs`.
 *
 * Usage:
 *   npm run local-runs                       list the saved runs, newest first
 *   npm run local-runs -- --delete <id>...   delete the given runs
 *   npm run local-runs -- --keep <n>         delete all but the newest n runs (--keep 0 deletes every run)
 *
 * The dashboard's Local runs tab shows the same runs and deletes them too. See local-runs-lib.js.
 */

const { listLocalRuns, deleteLocalRuns, pruneLocalRuns, keptRuns } = require('./local-runs-lib');

function describe(run) {
  const stats = run.stats ? `${run.stats.passed ?? '?'} passed, ${run.stats.failed ?? '?'} failed` : 'no counts';
  const env = run.env ? ' (' + run.env + ')' : '';
  return `${run.id}  ${run.branch || '?'}@${run.commit || '?'}${env}  ${stats}`;
}

function main() {
  const argv = process.argv.slice(2);
  const deleteAt = argv.indexOf('--delete');
  const keepAt = argv.indexOf('--keep');
  if (deleteAt !== -1) {
    const ids = argv.slice(deleteAt + 1).filter((arg) => !arg.startsWith('--'));
    if (ids.length === 0) throw new Error('Name the runs to delete: --delete <id>...');
    console.log(`Deleted ${deleteLocalRuns(ids).length} run(s).`);
    return;
  }
  if (keepAt !== -1) {
    const keep = Number(argv[keepAt + 1]);
    if (!Number.isInteger(keep) || keep < 0) throw new Error('--keep needs a whole number, 0 or more.');
    console.log(`Deleted ${pruneLocalRuns(keep).length} run(s).`);
    return;
  }
  const runs = listLocalRuns();
  if (runs.length === 0) {
    console.log('No saved local runs yet. Each local test run is saved when it ends.');
    return;
  }
  console.log(`${runs.length} saved run(s), newest first; the oldest beyond ${keptRuns()} are deleted after each run:`);
  for (const run of runs) console.log(`  ${describe(run)}`);
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
