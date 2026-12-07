/**
 * Changes the dashboard can make: test suppressions in the specs' `req({ suppressed })`, and excluded runs in
 * scripts/excluded-runs.json.
 *
 * Each action takes the parsed suppressions file, a request body and a context, and returns `{ message, fileData? ,
 * changed? }`: a changed file to save, or the spec files it edited. It throws an `ActionError` with the HTTP status to
 * answer. Spec edits go through `context.specs` (flaky-suppressions-lib.js, as in the interactive manager), so tests
 * pass fakes and nothing here touches the disk itself.
 */

const flaky = require('../analyze-flaky-tests');
const { addExcludedRuns, expiryFromDays, addDaysIso, parseBugIds } = require('../flaky-suppressions-lib');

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

/** Runs that count for analysis: excluded runs removed, as in the flaky report. */
function analysedRuns(fileData, runs) {
  const runCommits = new Set(fileData.excludedRuns.map((rule) => rule.commit));
  return runs.filter((run) => !runCommits.has(run.commit));
}

const sameContext = (a, b) => [a].flat().join(' > ') === [b].flat().join(' > ');

/**
 * Suppressions picked by file, context and title, each checked against the specs as they are now, so a spec changed
 * since the page loaded is refused instead of editing the wrong test.
 */
function pickSuppressions(current, picks) {
  return picks.map((pick) => {
    const rule = current.find((entry) => entry.file === pick?.file && entry.it === pick?.it && sameContext(entry.context, pick?.context || ''));
    if (!rule) throw new ActionError(409, 'The spec changed since the page loaded. Refresh and try again.');
    return rule;
  });
}

/** Run a spec edit, turning a test that cannot be edited into a 409 answer. */
function editing(edit) {
  try {
    return edit();
  } catch (error) {
    if (error.name === 'SpecEditError' || error.message.startsWith('Not a bug id')) throw new ActionError(409, error.message);
    throw error;
  }
}

const actions = {
  /** Suppress failing tests, picked by failure key, in their specs: one bug list, reason and optional expiry. */
  suppressTests(fileData, body, { runs, today, specs }) {
    const keys = requireList(body, 'keys');
    const bugs = editing(() => parseBugIds(requireText(body, 'bugs', { required: false })));
    const reason = requireText(body, 'reason', { required: false });
    const days = requireDays(body.days, { required: false });
    const failMap = flaky.aggregateFailures(analysedRuns(fileData, runs));
    const failures = keys.map((key) => {
      const data = failMap.get(key);
      if (!data) throw new ActionError(404, `No failure in the ledger matches ${key}.`);
      return data;
    });
    const changed = editing(() => specs.suppress(failures, { bugs, reason, expiresAt: days ? expiryFromDays(today, days) : null, today }));
    return { changed, message: `Suppressed ${failures.length} test(s).` };
  },

  unsuppressTests(fileData, body, { specs }) {
    const rules = pickSuppressions(specs.current(), requireList(body, 'entries'));
    const changed = editing(() => specs.unsuppress(rules));
    return { changed, message: `Removed ${rules.length} suppression(s).` };
  },

  /** Move the expiry of suppressions to `days` from today. */
  extendSuppressions(fileData, body, { today, specs }) {
    const rules = pickSuppressions(specs.current(), requireList(body, 'entries'));
    const expiresAt = addDaysIso(today, requireDays(body.days, { required: true }));
    const changed = editing(() => specs.extend(rules, expiresAt));
    return { changed, message: `${rules.length} suppression(s) now expire ${expiresAt}.` };
  },

  /** Exclude whole CI runs, picked by commit, from every statistic. */
  excludeRuns(fileData, body, { runs, today }) {
    const commits = new Set(requireList(body, 'commits'));
    const picked = runs.filter((run) => commits.has(run.commit));
    if (picked.length === 0) throw new ActionError(404, 'No run in the ledger matches the selected commits.');
    const details = { ticket: requireText(body, 'ticket'), reason: requireText(body, 'reason', { required: false, fallback: 'CI environment outage — run not representative' }), today };
    // Several runs can share a commit (re-runs); one entry per commit excludes them all.
    const unique = [...new Map(picked.map((run) => [run.commit, run])).values()];
    const result = addExcludedRuns(fileData, unique, details);
    const skipped = result.skipped.length ? ` Skipped ${result.skipped.length}: ${result.skipped.map((item) => item.reason).join('; ')}.` : '';
    return { fileData: result.fileData, message: `Excluded ${result.added.length} commit(s) from the statistics.${skipped}` };
  },

  restoreRuns(fileData, body) {
    const commits = new Set(requireList(body, 'commits'));
    const excludedRuns = fileData.excludedRuns.filter((rule) => !commits.has(rule.commit));
    return { fileData: { ...fileData, excludedRuns }, message: `Restored ${fileData.excludedRuns.length - excludedRuns.length} excluded run(s).` };
  },
};

/** Request path → action name, for the server's POST routes. */
const ROUTES = {
  '/api/suppressions': 'suppressTests',
  '/api/suppressions/remove': 'unsuppressTests',
  '/api/suppressions/extend': 'extendSuppressions',
  '/api/excluded-runs': 'excludeRuns',
  '/api/excluded-runs/remove': 'restoreRuns',
};

module.exports = { actions, ROUTES, ActionError };
