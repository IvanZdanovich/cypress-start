#!/usr/bin/env node
/**
 * One-time migration of scripts/flaky-suppressions.json: `npm run report:flaky:migrate`.
 *
 * It removes itself when done: after it moves everything, or at once when there is nothing to move, it deletes this
 * file, its test, and the npm script. The setup CLI runs it after every setup and update, so a project made with the CLI
 * never keeps it; a project copied from the repository runs it once by hand. Only `--dry-run` leaves it in place, so in
 * the template repository use `--dry-run` or the tests. Delete it from the template, with LEGACY_SUPPRESSIONS_PATH in
 * flaky-suppressions-lib.js, in the next minor release.
 *
 * Earlier versions kept test suppressions and excluded CI runs in scripts/flaky-suppressions.json. Now a test
 * suppression is `req({ bugs, suppressed })` in its spec, and an excluded run is an entry of scripts/excluded-runs.json.
 * This script moves both and deletes the old file and its schema. `check:references`, the flaky report and the
 * dashboard fail while the old file exists, because nothing reads it any more.
 *
 * Each test suppression is matched to its test by file, title and context, as the old report matched it. A rule with
 * no valid expiry gets one 30 days after the later of its start and today, since a suppression needs an end date. Its ticket
 * becomes the test's `bugs` when it is a tracker URL or a BUG-CONTEXT-NNN id, or a URL built from `ticketUrl` in
 * scripts/dashboard/config.json. An entry that cannot be placed stays in the old file, with the reason printed: fix it
 * in the spec by hand, delete it from the file, and run the script again.
 *
 * Usage:
 *   npm run report:flaky:migrate                 move everything, then delete the old file
 *   npm run report:flaky:migrate -- --dry-run    print what would move, change nothing
 */

// Only modules without dependencies load up front: the setup CLI runs this before `npm install` in a fresh project,
// where there is nothing to migrate and the script only removes itself.
const fs = require('fs');
const path = require('path');
const { BUG_ID, TRACKER_URL } = require('./bug-references-lib');

const WORKSPACE = path.resolve(__dirname, '..');
const LEGACY_PATH = path.join(__dirname, 'flaky-suppressions.json');
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const NPM_SCRIPT = 'report:flaky:migrate';
const OWN_FILES = ['scripts/migrate-flaky-suppressions.js', 'scripts/__tests__/migrate-flaky-suppressions.test.js'];

/** Deletes this script, its test, and its npm script from the project at `root`. */
function removeMigration(root = WORKSPACE) {
  for (const file of OWN_FILES) fs.rmSync(path.join(root, file), { force: true });
  const packagePath = path.join(root, 'package.json');
  if (!fs.existsSync(packagePath)) return;
  const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
  if (!pkg.scripts || !(NPM_SCRIPT in pkg.scripts)) return;
  delete pkg.scripts[NPM_SCRIPT];
  fs.writeFileSync(packagePath, `${JSON.stringify(pkg, null, 2)}\n`);
}

/** The bugs a legacy ticket stands for: tracker URLs and bug-log ids as they are, other ids through `ticketUrl`. */
function bugsFromTicket(ticket, ticketUrl) {
  const parts = String(ticket || '')
    .split(/[\s,]+/)
    .filter(Boolean);
  return parts.flatMap((part) => {
    if (BUG_ID.test(part) || TRACKER_URL.test(part)) return [part];
    return ticketUrl && ticketUrl.includes('{id}') ? [ticketUrl.replaceAll('{id}', encodeURIComponent(part))] : [];
  });
}

// A suppression is time-boxed now: a legacy rule without a valid expiry gets this many days from its start or today.
const DEFAULT_EXPIRY_DAYS = 30;

/** An ISO date `days` after the later of `since` and `today`, so a migrated suppression never starts out expired. */
function defaultUntil(since, today) {
  const date = new Date(`${since > today ? since : today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + DEFAULT_EXPIRY_DAYS);
  return date.toISOString().slice(0, 10);
}

/** The one test a legacy rule meant, matched as the old report did: file by suffix, context by substring. */
function findTest(rule, staticSpecs) {
  const files = [...staticSpecs.keys()].filter((file) => file === rule.file || file.endsWith(`/${rule.file}`));
  const matches = files.flatMap((file) =>
    staticSpecs
      .get(file)
      .filter((check) => check.title === rule.it && (!rule.context || check.path.join(' > ').includes(rule.context)))
      .map((check) => ({ file, context: check.path, it: check.title })),
  );
  if (matches.length === 0) return { error: files.length ? 'no test with this title and context in the spec' : 'no spec file matches' };
  if (matches.length > 1) return { error: `${matches.length} tests match; add the context` };
  return { target: matches[0] };
}

/**
 * What the legacy file turns into.
 * @param {{ suppressions?: object[], runSuppressions?: object[] }} legacy
 * @param {{ staticSpecs: Map<string, Array<{ path: string[], title: string }>>, ticketUrl?: string, today: string, excludedRuns: object[] }} context
 * @returns {{ tests: Array<{ target: object, fields: object }>, runs: object[], unresolved: Array<{ rule: object, reason: string }> }}
 */
function planMigration(legacy, { staticSpecs, ticketUrl = '', today, excludedRuns = [] }) {
  const tests = [];
  const unresolved = [];
  for (const rule of legacy.suppressions || []) {
    const bugs = bugsFromTicket(rule.ticket, ticketUrl);
    const found = findTest(rule, staticSpecs);
    if (found.error) unresolved.push({ rule, reason: found.error });
    else if (bugs.length === 0) unresolved.push({ rule, reason: `ticket "${rule.ticket || ''}" is not a tracker URL or BUG id, and config.json has no ticketUrl to build one` });
    else {
      const since = DATE.test(rule.suppressedAt || '') ? rule.suppressedAt : today;
      const until = DATE.test(rule.expiresAt || '') && rule.expiresAt >= since ? rule.expiresAt : defaultUntil(since, today);
      tests.push({ target: found.target, fields: { since, until, reason: rule.reason || undefined, bugs } });
    }
  }
  const known = new Set(excludedRuns.map((entry) => entry.commit));
  const runs = (legacy.runSuppressions || []).filter((entry) => entry.commit && !known.has(entry.commit)).map(({ suppressedAt, ...entry }) => ({ ...entry, ...(suppressedAt ? { excludedAt: suppressedAt } : {}) }));
  return { tests, runs, unresolved };
}

function readTicketUrl() {
  try {
    const config = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'scripts/dashboard/config.json'), 'utf8'));
    return process.env.DASHBOARD_TICKET_URL || config.ticketUrl || '';
  } catch {
    return process.env.DASHBOARD_TICKET_URL || '';
  }
}

function main() {
  const dryRun = process.argv.includes('--dry-run');
  if (!fs.existsSync(LEGACY_PATH)) {
    if (dryRun) console.log('Nothing to migrate: scripts/flaky-suppressions.json does not exist.');
    else {
      removeMigration();
      console.log(`Nothing to migrate, so removed the migration script and npm run ${NPM_SCRIPT}.`);
    }
    return;
  }
  const legacy = JSON.parse(fs.readFileSync(LEGACY_PATH, 'utf8'));
  // Loaded here, after the early return: these need the installed dependencies, and parsing the specs is slow.
  const { loadExcludedRunsFile, saveExcludedRunsFile, todayIso } = require('./flaky-suppressions-lib');
  const { setSuppression, editSpecs } = require('./spec-suppressions-lib');
  const signoff = require('./generate-signoff-report');
  const excludedFile = loadExcludedRunsFile();
  const plan = planMigration(legacy, { staticSpecs: signoff.parseStaticSpecs(), ticketUrl: readTicketUrl(), today: todayIso(), excludedRuns: excludedFile.excludedRuns });

  for (const { target, fields } of plan.tests) console.log(`  test  ${target.file}: ${target.it}  →  bugs ${fields.bugs.join(', ')}, since ${fields.since} until ${fields.until}`);
  for (const run of plan.runs) console.log(`  run   ${run.commit}  →  scripts/excluded-runs.json`);
  for (const { rule, reason } of plan.unresolved) console.log(`  KEPT  ${rule.file}: ${rule.it}  (${reason})`);
  if (dryRun) {
    console.log('\nDry run: nothing changed.');
    return;
  }

  // One spec edit per test, so a test the editor refuses is kept in the old file and the others still move.
  const changed = new Set();
  let refused = 0;
  for (const entry of plan.tests) {
    try {
      for (const file of editSpecs([entry.target], (source, target) => setSuppression(source, target, entry.fields))) changed.add(file);
    } catch (error) {
      plan.unresolved.push({
        rule: { file: entry.target.file, it: entry.target.it, context: entry.target.context.join(' > '), ticket: entry.fields.bugs.join(', '), reason: entry.fields.reason, suppressedAt: entry.fields.since, expiresAt: entry.fields.until },
        reason: error.message,
      });
      console.log(`  KEPT  ${entry.target.file}: ${entry.target.it}  (${error.message})`);
      refused += 1;
    }
  }
  if (plan.runs.length) saveExcludedRunsFile({ ...excludedFile, excludedRuns: [...excludedFile.excludedRuns, ...plan.runs] });

  console.log(`\nMoved ${plan.tests.length - refused} test suppression(s) into ${changed.size} spec file(s) and ${plan.runs.length} excluded run(s) into scripts/excluded-runs.json.`);
  if (plan.unresolved.length) {
    fs.writeFileSync(LEGACY_PATH, `${JSON.stringify({ suppressions: plan.unresolved.map((entry) => entry.rule) }, null, 2)}\n`);
    console.error(`${plan.unresolved.length} suppression(s) are left in scripts/flaky-suppressions.json (see KEPT above). Fix them in the specs, delete them from the file, and run this again.`);
    process.exitCode = 1;
    return;
  }
  fs.rmSync(LEGACY_PATH);
  fs.rmSync(path.join(__dirname, 'flaky-suppressions.schema.json'), { force: true });
  removeMigration();
  console.log(`Deleted scripts/flaky-suppressions.json and its schema, and removed the migration script and npm run ${NPM_SCRIPT}. Review the changes and commit them.`);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { planMigration, bugsFromTicket, findTest, removeMigration, defaultUntil, NPM_SCRIPT, OWN_FILES };
