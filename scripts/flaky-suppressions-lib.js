/**
 * Flaky-suppressions file: reading, writing and building entries.
 *
 * `scripts/flaky-suppressions.json` holds test suppressions (one known failure each) and run suppressions (one whole
 * CI run each, by commit). The interactive manager (manage-flaky-suppressions.js) and the dashboard server both change
 * the file through these functions, so an entry looks the same whichever tool wrote it. The functions that change data
 * return a new object and never write; only `saveSuppressionsFile` touches the disk.
 */

const fs = require('fs');
const path = require('path');
const { matchesSuppression } = require('./analyze-flaky-tests');

const SUPPRESSIONS_PATH = path.resolve(__dirname, 'flaky-suppressions.json');

function emptySuppressionsFile() {
  return { $schema: './flaky-suppressions.schema.json', suppressions: [], runSuppressions: [] };
}

/** Read the suppressions file, or an empty one when it does not exist. */
function loadSuppressionsFile(filePath = SUPPRESSIONS_PATH) {
  if (!fs.existsSync(filePath)) return emptySuppressionsFile();
  const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  return { ...data, suppressions: data.suppressions || [], runSuppressions: data.runSuppressions || [] };
}

function saveSuppressionsFile(data, filePath = SUPPRESSIONS_PATH) {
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

/**
 * Build a test-suppression entry from an aggregated failure (see `aggregateFailures`).
 * Optional fields are written only when the failure carries them.
 */
function buildSuppressionEntry(data, { ticket, reason, expiresAt, today }) {
  const optional = {
    lastFailedAt: data.lastFailed ? data.lastFailed.slice(0, 10) : undefined,
    lastBranch: data.lastBranch || undefined,
    env: data.lastEnv || undefined,
    lastCommit: data.lastCommit || undefined,
    lastBuild: data.lastBuild || undefined,
    context: data.context?.length > 0 ? data.context.join(' > ') : undefined,
    expiresAt: expiresAt || undefined,
  };
  const entry = { file: data.file, it: data.it, reason, ticket, suppressedAt: today };
  return Object.fromEntries(Object.entries({ ...entry, ...optional }).filter(([, value]) => value !== undefined));
}

/** Build a run-suppression entry from a ledger run. */
function buildRunSuppressionEntry(run, { ticket, reason, today }) {
  const entry = {
    commit: run.commit,
    runDate: run.timestamp ? run.timestamp.slice(0, 10) : undefined,
    branch: run.branch || undefined,
    env: run.env || undefined,
    buildId: run.buildId || undefined,
    reason,
    ticket,
    suppressedAt: today,
  };
  return Object.fromEntries(Object.entries(entry).filter(([, value]) => value !== undefined));
}

/** Append test suppressions for the given aggregated failures. */
function addTestSuppressions(fileData, failures, details) {
  return { ...fileData, suppressions: [...fileData.suppressions, ...failures.map((data) => buildSuppressionEntry(data, details))] };
}

/**
 * Append run suppressions. A run without a known commit cannot be matched later, and a commit already suppressed
 * needs no second entry, so both are skipped and reported back.
 * @returns {{ fileData: object, added: object[], skipped: Array<{ run: object, reason: string }> }}
 */
function addRunSuppressions(fileData, runs, details) {
  const suppressed = new Set(fileData.runSuppressions.map((entry) => entry.commit));
  const added = [];
  const skipped = [];
  for (const run of runs) {
    if (!run.commit || run.commit === 'unknown') {
      skipped.push({ run, reason: 'unknown commit SHA' });
    } else if (suppressed.has(run.commit)) {
      skipped.push({ run, reason: `already suppressed: ${run.commit}` });
    } else {
      added.push(buildRunSuppressionEntry(run, details));
      suppressed.add(run.commit);
    }
  }
  return { fileData: { ...fileData, runSuppressions: [...fileData.runSuppressions, ...added] }, added, skipped };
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

module.exports = {
  SUPPRESSIONS_PATH,
  emptySuppressionsFile,
  loadSuppressionsFile,
  saveSuppressionsFile,
  todayIso,
  addDaysIso,
  expiryFromDays,
  withoutIndices,
  buildSuppressionEntry,
  buildRunSuppressionEntry,
  addTestSuppressions,
  addRunSuppressions,
  withLiveFailure,
};
