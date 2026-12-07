/**
 * Suppressions: the changes the interactive manager (manage-flaky-suppressions.js) and the dashboard server share, so
 * an entry looks the same whichever tool wrote it.
 *
 * - Test suppressions live in the specs as `req({ suppressed })` (spec-suppressions-lib.js). `suppressTests()`,
 *   `unsuppressTests()` and `extendTests()` edit the specs.
 * - Excluded runs (one whole CI run each, by commit) live in `scripts/excluded-runs.json`. The functions that
 *   change it return a new object and never write; only `saveExcludedRunsFile` touches the disk.
 */

const fs = require('fs');
const path = require('path');
const { matchesSuppression } = require('./analyze-flaky-tests');
const { setSuppression, removeSuppression, extendSuppression, editSpecs, loadSpecSuppressions } = require('./spec-suppressions-lib');

const EXCLUDED_RUNS_PATH = path.resolve(__dirname, 'excluded-runs.json');
// Temporary, with migrate-flaky-suppressions.js: earlier versions kept test suppressions and excluded runs here.
const LEGACY_SUPPRESSIONS_PATH = path.resolve(__dirname, 'flaky-suppressions.json');

/** A message while the old suppressions file exists: nothing reads it any more, so what it holds is silently lost. */
function legacySuppressionsProblem(filePath = LEGACY_SUPPRESSIONS_PATH) {
  if (!fs.existsSync(filePath)) return null;
  return 'scripts/flaky-suppressions.json is from an earlier version and is no longer read, so its suppressions and excluded runs are ignored. Run npm run report:flaky:migrate to move them into the specs and scripts/excluded-runs.json.';
}

function emptyExcludedRunsFile() {
  return { $schema: './excluded-runs.schema.json', excludedRuns: [] };
}

/** Read the suppressions file, or an empty one when it does not exist. */
function loadExcludedRunsFile(filePath = EXCLUDED_RUNS_PATH) {
  if (!fs.existsSync(filePath)) return emptyExcludedRunsFile();
  const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  return { ...data, excludedRuns: data.excludedRuns || [] };
}

function saveExcludedRunsFile(data, filePath = EXCLUDED_RUNS_PATH) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

/** Add whole days to an ISO `YYYY-MM-DD` date. Pure: the base date is passed in. */
function addDaysIso(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Expiry date for "expires in N days", or null for an empty or invalid N. */
function expiryFromDays(today, days) {
  const count = Number.parseInt(days, 10);
  return Number.isNaN(count) ? null : addDaysIso(today, count);
}

function withoutIndices(items, indices) {
  const drop = new Set(indices);
  return items.filter((_, index) => !drop.has(index));
}

// A bug reference req() accepts: a bug-log id or a tracker URL.
const BUG_REFERENCE = /^(BUG-[A-Z0-9]+-\d{3}|https?:\/\/\S+)$/;

/** Bug ids from free text: comma- or space-separated. Throws on anything req({ bugs }) would reject. */
function parseBugIds(text) {
  const ids = String(text || '')
    .split(/[\s,]+/)
    .map((id) => id.trim())
    .filter(Boolean);
  const invalid = ids.filter((id) => !BUG_REFERENCE.test(id));
  if (invalid.length) throw new Error(`Not a bug id or URL: ${invalid.join(', ')}. Use BUG-CONTEXT-NNN from bug-log/bug-log.json or a tracker URL.`);
  return ids;
}

/**
 * Suppress the given failures (aggregates from `aggregateFailures`) in their specs.
 * @param {Array<{ file: string, context: string[], it: string }>} failures
 * @param {{ bugs: string[], reason?: string, expiresAt?: string|null, today: string }} details
 * @returns {string[]} The spec files changed.
 */
function suppressTests(failures, { bugs, reason, expiresAt, today }, cwd) {
  return editSpecs(failures, (source, target) => setSuppression(source, target, { since: today, until: expiresAt || undefined, reason: reason || undefined, bugs }), cwd);
}

/** Remove the given suppressions (rules from `suppressionsFromSpecs`) from their specs. */
function unsuppressTests(rules, cwd) {
  return editSpecs(rules, (source, target) => removeSuppression(source, target), cwd);
}

/** Move the expiry of the given suppressions to `expiresAt`. */
function extendTests(rules, expiresAt, cwd) {
  return editSpecs(rules, (source, target) => extendSuppression(source, target, expiresAt), cwd);
}

/** Build a run-suppression entry from a ledger run. */
function buildExcludedRunEntry(run, { ticket, reason, today }) {
  const entry = {
    commit: run.commit,
    runDate: run.timestamp ? run.timestamp.slice(0, 10) : undefined,
    branch: run.branch || undefined,
    env: run.env || undefined,
    buildId: run.buildId || undefined,
    reason,
    ticket,
    excludedAt: today,
  };
  return Object.fromEntries(Object.entries(entry).filter(([, value]) => value !== undefined));
}

/**
 * Append excluded runs. A run without a known commit cannot be matched later, and a commit already suppressed
 * needs no second entry, so both are skipped and reported back.
 * @returns {{ fileData: object, added: object[], skipped: Array<{ run: object, reason: string }> }}
 */
function addExcludedRuns(fileData, runs, details) {
  const suppressed = new Set(fileData.excludedRuns.map((entry) => entry.commit));
  const added = [];
  const skipped = [];
  for (const run of runs) {
    if (!run.commit || run.commit === 'unknown') {
      skipped.push({ run, reason: 'unknown commit SHA' });
    } else if (suppressed.has(run.commit)) {
      skipped.push({ run, reason: `already suppressed: ${run.commit}` });
    } else {
      added.push(buildExcludedRunEntry(run, details));
      suppressed.add(run.commit);
    }
  }
  return { fileData: { ...fileData, excludedRuns: [...fileData.excludedRuns, ...added] }, added, skipped };
}

/**
 * Overlay the latest failure seen in the ledger onto a suppression entry.
 * The stored lastFailedAt/lastBranch/lastCommit/lastBuild are a snapshot taken when the suppression was added and go
 * stale as CI keeps failing, so the live aggregate (matched with the analyzer's own matcher) takes precedence.
 * Returns the entry unchanged when the ledger has no matching failure.
 */
function withLiveFailure(entry, failMap) {
  let latest = null;
  for (const data of failMap.values()) {
    if (!matchesSuppression(data, entry)) continue;
    if (!latest || (data.lastFailed || '') > (latest.lastFailed || '')) latest = data;
  }
  if (!latest?.lastFailed) return entry;
  return {
    ...entry,
    lastFailedAt: latest.lastFailed.slice(0, 10),
    lastBranch: latest.lastBranch || entry.lastBranch,
    env: latest.lastEnv || entry.env,
    lastCommit: latest.lastCommit || entry.lastCommit,
    lastBuild: latest.lastBuild || entry.lastBuild,
  };
}

/** The spec edits the dashboard actions make, in one object so the server and the --json mode pass the same ones. */
const SPEC_EDITS = { suppress: suppressTests, unsuppress: unsuppressTests, extend: extendTests, current: loadSpecSuppressions };

module.exports = {
  SPEC_EDITS,
  EXCLUDED_RUNS_PATH,
  LEGACY_SUPPRESSIONS_PATH,
  legacySuppressionsProblem,
  emptyExcludedRunsFile,
  loadExcludedRunsFile,
  saveExcludedRunsFile,
  todayIso,
  addDaysIso,
  expiryFromDays,
  withoutIndices,
  parseBugIds,
  suppressTests,
  unsuppressTests,
  extendTests,
  buildExcludedRunEntry,
  addExcludedRuns,
  withLiveFailure,
};
