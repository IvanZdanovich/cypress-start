const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const runs = require('../local-runs-lib');

/** A workspace with one results file per LAYOUT entry, written now. */
function workspace() {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'local-runs-'));
  for (const entry of runs.LAYOUT.results) {
    const file = entry.endsWith('.json') ? path.join(cwd, entry) : path.join(cwd, entry, 'a.spec.js', 'result.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ attachment: path.join(cwd, runs.LAYOUT.results.at(-1), 'shot.png') }));
  }
  return cwd;
}

describe('local runs', () => {
  test('a run is saved with its results, its paths rewritten, and listed newest first', () => {
    const cwd = workspace();
    try {
      const first = runs.archiveLocalRun({ startedAt: Date.parse('2026-12-06T08:00:00Z') - 1000, env: 'dev', stats: { passed: 1, failed: 0 }, cwd, keep: 5, now: new Date('2026-12-06T08:01:00Z') });
      assert.match(first, /^\d{8}T\d{6}Z/);
      const copy = path.join(cwd, runs.LAYOUT.root, first, runs.LAYOUT.results[0]);
      const json = fs.statSync(copy).isFile() ? copy : path.join(copy, 'a.spec.js', 'result.json');
      assert.ok(fs.readFileSync(json, 'utf8').includes(path.join(runs.LAYOUT.root, first)), 'absolute paths point into the saved run');
      fs.utimesSync(path.join(cwd, runs.LAYOUT.root, first, 'run.json'), new Date(), new Date());
      const listed = runs.listLocalRuns(cwd);
      assert.deepEqual(
        listed.map((run) => [run.id, run.env, run.stats.passed]),
        [[first, 'dev', 1]],
      );
      assert.ok(Object.values(runs.runSources(first, cwd)).every((location) => location.startsWith(path.join(cwd, runs.LAYOUT.root, first))));
    } finally {
      fs.rmSync(cwd, { recursive: true, force: true });
    }
  });

  test('a run records its browser, and runAt finds the run whose start and finish enclose a time', () => {
    const cwd = workspace();
    try {
      const id = runs.archiveLocalRun({ startedAt: Date.parse('2026-12-06T08:00:00Z'), env: 'qa', browser: 'chromium', cwd, keep: 5, now: new Date('2026-12-06T08:01:00Z') });
      assert.deepEqual(
        [runs.runAt('2026-12-06T08:00:30Z', cwd)].map((run) => [run.id, run.env, run.browser]),
        [[id, 'qa', 'chromium']],
      );
      assert.equal(runs.runAt('2026-12-06T09:00:00Z', cwd), null);
      assert.equal(runs.runAt('not a date', cwd), null);
    } finally {
      fs.rmSync(cwd, { recursive: true, force: true });
    }
  });

  test('a run saved without counts takes them from its mochawesome reports', () => {
    const cwd = workspace();
    try {
      const reports = path.join(cwd, 'cypress/reports/separate-reports');
      fs.writeFileSync(path.join(reports, 'a.json'), JSON.stringify({ stats: { passes: 3, failures: 1, pending: 2, skipped: 0 } }));
      fs.writeFileSync(path.join(reports, 'b.json'), JSON.stringify({ stats: { passes: 4, failures: 0, pending: 0, skipped: 1 } }));
      runs.archiveLocalRun({ startedAt: Date.now() - 60000, cwd, keep: 5 });
      assert.deepEqual(runs.listLocalRuns(cwd)[0].stats, { passed: 7, failed: 1, pending: 3 });
    } finally {
      fs.rmSync(cwd, { recursive: true, force: true });
    }
  });

  test('a run that wrote nothing since it started is not saved', () => {
    const cwd = workspace();
    try {
      assert.equal(runs.archiveLocalRun({ startedAt: Date.now() + 60000, cwd }), null);
      assert.deepEqual(runs.listLocalRuns(cwd), []);
    } finally {
      fs.rmSync(cwd, { recursive: true, force: true });
    }
  });

  test('the oldest runs beyond the kept count are pruned, and delete refuses an id that is not a run', () => {
    const cwd = workspace();
    try {
      for (const id of ['20261201T000000Z_a', '20261202T000000Z_b', '20261203T000000Z_c']) {
        fs.mkdirSync(path.join(cwd, runs.LAYOUT.root, id), { recursive: true });
        fs.writeFileSync(path.join(cwd, runs.LAYOUT.root, id, 'run.json'), JSON.stringify({ id }));
      }
      assert.deepEqual(runs.pruneLocalRuns(2, cwd), ['20261201T000000Z_a']);
      assert.throws(() => runs.deleteLocalRuns(['../../etc'], cwd), /Not a saved run id/);
      assert.throws(() => runs.deleteLocalRuns(['20261209T000000Z_gone'], cwd), /No saved run/);
      assert.deepEqual(runs.deleteLocalRuns(['20261203T000000Z_c'], cwd), ['20261203T000000Z_c']);
      assert.deepEqual(
        runs.listLocalRuns(cwd).map((run) => run.id),
        ['20261202T000000Z_b'],
      );
    } finally {
      fs.rmSync(cwd, { recursive: true, force: true });
    }
  });

  test('runs are never saved in CI or when switched off', () => {
    assert.equal(runs.archivingEnabled({}), true);
    assert.equal(runs.archivingEnabled({ CI: 'true' }), false);
    assert.equal(runs.archivingEnabled({ LOCAL_RUN_ARCHIVE: 'off' }), false);
  });
});
