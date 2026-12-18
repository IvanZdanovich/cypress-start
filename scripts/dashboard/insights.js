/**
 * Insights the dashboard derives from the CI history, beyond the flaky classification of analyze-flaky-tests.js:
 *
 * - error groups: failures with the same error once numbers, ids and URLs are masked, so one outage shows as one group;
 * - new failures: a failure whose test never failed on the main branch before that run;
 * - retries: tests that needed more than one attempt (the ledger's `retried`, absent from older runs);
 * - spec durations: the latest duration of each spec file against its recent median (the ledger's `specDurations`).
 *
 * Every function is pure and takes ledger runs, oldest first, so the tests build them from fixtures.
 */

const { failureKey, isMainBranch } = require('../analyze-flaky-tests');
const { redactSensitiveText } = require('./redact');

// An error shared by this many spec files in one run, making up at least half of its failed spec files, is reported as
// a probable environment problem rather than separate test failures.
const OUTAGE_MIN_SPECS = 3;
// A spec is reported as slower when its latest duration is this much above its median and by at least SLOWER_MIN_MS.
const SLOWER_RATIO = 1.5;
const SLOWER_MIN_MS = 5000;
const DURATION_BASELINE_RUNS = 10;

// Terminal colour codes in error messages (ESC [ … m), built from the character code so no lint rule trips on it.
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

/**
 * The error's first line with the parts that change from run to run masked: URLs, UUIDs, long hex ids and numbers.
 * Tokens are redacted first, as masking or cutting one would leave part of it. Selectors and quoted text stay, since they tell two different failures apart.
 */
function errorSignature(message) {
  const firstLine =
    redactSensitiveText(String(message || ''))
      .replace(ANSI, '')
      .split('\n')
      .map((line) => line.trim())
      .find(Boolean) || 'No error message recorded';
  return firstLine
    .replaceAll(/https?:\/\/\S+/g, '<url>')
    .replaceAll(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<uuid>')
    .replaceAll(/\b[0-9a-f]{12,}\b/gi, '<id>')
    .replaceAll(/\d+/g, 'N')
    .slice(0, 200);
}

/** Failures of the given runs grouped by error signature, the largest group first. */
function errorGroups(runs, suppressedKeys = new Set()) {
  const groups = new Map();
  for (const run of runs) {
    for (const failure of run.failures || []) {
      const signature = errorSignature(failure.error);
      const group = groups.get(signature) || { signature, sample: failure.error || '', failures: 0, keys: new Map(), runIds: new Set(), specs: new Set(), lastSeen: '', suppressed: 0 };
      const key = failureKey(failure);
      group.failures++;
      group.keys.set(key, failure.it || '');
      group.runIds.add(run.runId);
      group.specs.add(failure.file);
      if (suppressedKeys.has(key)) group.suppressed++;
      if ((run.timestamp || '') > group.lastSeen) {
        group.lastSeen = run.timestamp || '';
        group.sample = failure.error || group.sample;
      }
      groups.set(signature, group);
    }
  }
  return [...groups.values()]
    .map((group) => ({
      signature: group.signature,
      sample: group.sample,
      failures: group.failures,
      tests: group.keys.size,
      titles: [...group.keys.values()].slice(0, 5),
      runs: group.runIds.size,
      specs: group.specs.size,
      suppressed: group.suppressed,
      lastSeen: group.lastSeen,
    }))
    .toSorted((a, b) => b.failures - a.failures || b.lastSeen.localeCompare(a.lastSeen));
}

/** The error most spec files of one run failed with, when it looks like an outage rather than separate failures. */
function outageHint(run) {
  const failures = run.failures || [];
  const specsBySignature = new Map();
  for (const failure of failures) {
    const signature = errorSignature(failure.error);
    specsBySignature.set(signature, new Set([...(specsBySignature.get(signature) || []), failure.file]));
  }
  const [signature, specs] = [...specsBySignature].toSorted((a, b) => b[1].size - a[1].size)[0] || [];
  if (!signature || specs.size < OUTAGE_MIN_SPECS || specs.size * 2 < failures.length) return null;
  return { signature, specs: specs.size, failedSpecs: failures.length };
}

/**
 * For each run, the keys of its failures whose test had never failed on the main branch in an earlier run, and the
 * last earlier main-branch run with no failures. Runs are oldest first; the result is keyed by runId.
 */
function newFailuresByRun(runs) {
  const failedOnMain = new Set();
  let lastGreenMain = null;
  const result = new Map();
  for (const run of runs) {
    const keys = (run.failures || []).map(failureKey);
    result.set(run.runId, { newKeys: new Set(keys.filter((key) => !failedOnMain.has(key))), baseline: lastGreenMain });
    if (isMainBranch(run)) {
      for (const key of keys) failedOnMain.add(key);
      if (keys.length === 0) lastGreenMain = { runId: run.runId, timestamp: run.timestamp, commit: run.commit };
    }
  }
  return result;
}

/**
 * Tests that needed a retry, per test: how often they passed only on a retry and how often every attempt failed.
 * One character per run in `timeline`, oldest first: 1 = needed a retry, 0 = not recorded as retried.
 */
function retriedTests(runs) {
  const tests = new Map();
  runs.forEach((run, index) => {
    for (const entry of run.retried || []) {
      const key = failureKey(entry);
      const test = tests.get(key) || { key, file: entry.file, context: entry.context || [], it: entry.it || '', passedOnRetry: 0, failedAllAttempts: 0, maxAttempts: 0, runIndexes: new Set(), lastSeen: '', lastBranch: '' };
      if (entry.state === 'passed') test.passedOnRetry++;
      else test.failedAllAttempts++;
      test.maxAttempts = Math.max(test.maxAttempts, entry.attempts || 0);
      test.runIndexes.add(index);
      if ((run.timestamp || '') >= test.lastSeen) {
        test.lastSeen = run.timestamp || '';
        test.lastBranch = run.branch || '';
      }
      tests.set(key, test);
    }
  });
  return [...tests.values()]
    .map(({ runIndexes, ...test }) => ({ ...test, timeline: runs.map((_, index) => (runIndexes.has(index) ? '1' : '0')).join('') }))
    .toSorted((a, b) => b.passedOnRetry - a.passedOnRetry || b.lastSeen.localeCompare(a.lastSeen));
}

const median = (values) => {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/**
 * Per spec file: the latest recorded duration, the median of up to the previous ten, and whether the latest is notably
 * slower. Only runs that recorded `specDurations` count. Slowest first.
 */
function specDurationTrends(runs) {
  const samples = new Map();
  for (const run of runs) {
    for (const [file, ms] of Object.entries(run.specDurations || {})) {
      if (!Number.isFinite(ms)) continue;
      samples.set(file, [...(samples.get(file) || []), ms]);
    }
  }
  return [...samples]
    .map(([file, values]) => {
      const latest = values.at(-1);
      const previous = values.slice(-1 - DURATION_BASELINE_RUNS, -1);
      const baseline = previous.length ? median(previous) : null;
      return {
        file,
        latest,
        median: baseline,
        runs: values.length,
        recent: values.slice(-20),
        slower: baseline !== null && latest > baseline * SLOWER_RATIO && latest - baseline >= SLOWER_MIN_MS,
      };
    })
    .toSorted((a, b) => b.latest - a.latest);
}

module.exports = { errorSignature, errorGroups, outageHint, newFailuresByRun, retriedTests, specDurationTrends, OUTAGE_MIN_SPECS, SLOWER_RATIO, SLOWER_MIN_MS };
