/**
 * Changes the dashboard can make to scripts/flaky-suppressions.json.
 *
 * Each action takes the parsed file and a request body and returns the changed file, or throws an `ActionError` with
 * the HTTP status to answer. Nothing here reads or writes the disk, so the server stays a thin wrapper and the rules
 * are tested directly. Entries are built by flaky-suppressions-lib.js, as in the interactive manager.
 */

const flaky = require('../analyze-flaky-tests');
const { addTestSuppressions, addRunSuppressions, expiryFromDays, addDaysIso } = require('../flaky-suppressions-lib');

const MAX_TEXT = 500;

class ActionError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'ActionError';
    this.status = status;
  }
}

function requireText(body, field, { required = true, fallback = '' } = {}) {
  const value = typeof body[field] === 'string' ? body[field].trim() : '';
  if (!value && required) throw new ActionError(400, `"${field}" is required.`);
  if (value.length > MAX_TEXT) throw new ActionError(400, `"${field}" is longer than ${MAX_TEXT} characters.`);
  return value || fallback;
}

function requireList(body, field) {
  const value = body[field];
  if (!Array.isArray(value) || value.length === 0) throw new ActionError(400, `"${field}" must be a non-empty list.`);
  return value;
}

function requireDays(value, { required }) {
  if (value === undefined || value === null || value === '') {
    if (required) throw new ActionError(400, '"days" is required.');
    return null;
  }
  const days = Number(value);
  if (!Number.isInteger(days) || days < 1 || days > 365) throw new ActionError(400, '"days" must be a whole number from 1 to 365.');
  return days;
}

/** Runs that count for analysis: whole-run suppressions removed, as in the flaky report. */
function analysedRuns(fileData, runs) {
  const runCommits = new Set(fileData.runSuppressions.map((rule) => rule.commit));
  return runs.filter((run) => !runCommits.has(run.commit));
}

/**
 * Entries picked by index, each checked against the file and test title the page showed, so a file changed since
 * the page loaded is refused instead of removing the wrong entry.
 */
function pickEntries(list, picks) {
  return picks.map((pick) => {
    const entry = list[pick?.index];
    if (!entry || entry.file !== pick.file || entry.it !== pick.it) {
      throw new ActionError(409, 'flaky-suppressions.json changed since the page loaded. Refresh and try again.');
    }
    return pick.index;
  });
}

const actions = {
  /** Suppress failing tests, picked by failure key, with one ticket, reason and optional expiry. */
  suppressTests(fileData, body, { runs, today }) {
    const keys = requireList(body, 'keys');
    const details = { ticket: requireText(body, 'ticket'), reason: requireText(body, 'reason', { required: false, fallback: 'Known issue under investigation' }), today };
    const days = requireDays(body.days, { required: false });
    const failMap = flaky.aggregateFailures(analysedRuns(fileData, runs));
    const failures = keys.map((key) => {
      const data = failMap.get(key);
      if (!data) throw new ActionError(404, `No failure in the ledger matches ${key}.`);
      return data;
    });
    return { fileData: addTestSuppressions(fileData, failures, { ...details, expiresAt: days ? expiryFromDays(today, days) : null }), message: `Suppressed ${failures.length} test(s).` };
  },

  unsuppressTests(fileData, body) {
    const indices = new Set(pickEntries(fileData.suppressions, requireList(body, 'entries')));
    return { fileData: { ...fileData, suppressions: fileData.suppressions.filter((_, index) => !indices.has(index)) }, message: `Removed ${indices.size} suppression(s).` };
  },

  /** Move the expiry of suppressions to `days` from today. */
  extendSuppressions(fileData, body, { today }) {
    const indices = new Set(pickEntries(fileData.suppressions, requireList(body, 'entries')));
    const expiresAt = addDaysIso(today, requireDays(body.days, { required: true }));
    const suppressions = fileData.suppressions.map((entry, index) => (indices.has(index) ? { ...entry, expiresAt } : entry));
    return { fileData: { ...fileData, suppressions }, message: `${indices.size} suppression(s) now expire ${expiresAt}.` };
  },

  /** Exclude whole CI runs, picked by commit, from every statistic. */
  suppressRuns(fileData, body, { runs, today }) {
    const commits = new Set(requireList(body, 'commits'));
    const picked = runs.filter((run) => commits.has(run.commit));
    if (picked.length === 0) throw new ActionError(404, 'No run in the ledger matches the selected commits.');
    const details = { ticket: requireText(body, 'ticket'), reason: requireText(body, 'reason', { required: false, fallback: 'CI environment outage — run not representative' }), today };
    // Several runs can share a commit (re-runs); one entry per commit excludes them all.
    const unique = [...new Map(picked.map((run) => [run.commit, run])).values()];
    const result = addRunSuppressions(fileData, unique, details);
    const skipped = result.skipped.length ? ` Skipped ${result.skipped.length}: ${result.skipped.map((item) => item.reason).join('; ')}.` : '';
    return { fileData: result.fileData, message: `Excluded ${result.added.length} commit(s) from the statistics.${skipped}` };
  },

  unsuppressRuns(fileData, body) {
    const commits = new Set(requireList(body, 'commits'));
    const runSuppressions = fileData.runSuppressions.filter((rule) => !commits.has(rule.commit));
    return { fileData: { ...fileData, runSuppressions }, message: `Restored ${fileData.runSuppressions.length - runSuppressions.length} run suppression(s).` };
  },
};

/** Request path → action name, for the server's POST routes. */
const ROUTES = {
  '/api/suppressions': 'suppressTests',
  '/api/suppressions/remove': 'unsuppressTests',
  '/api/suppressions/extend': 'extendSuppressions',
  '/api/run-suppressions': 'suppressRuns',
  '/api/run-suppressions/remove': 'unsuppressRuns',
};

module.exports = { actions, ROUTES, ActionError };
