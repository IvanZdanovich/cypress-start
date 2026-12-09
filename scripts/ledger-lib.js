/**
 * Test-run ledger reader.
 *
 * CI appends one JSON line per run to `test-run-history.jsonl` on the orphan `test-results` branch
 * (see collect-test-results.js). Every reader of the ledger goes through `readLedger()`, so the flaky report, the
 * suppression manager and the dashboard see the same runs. It throws a `LedgerError` instead of exiting, so each
 * caller decides how to report a missing ledger.
 */

const { gitExecFileSync } = require('./git-exec-lib');

const RESULTS_BRANCH = 'test-results';
const LEDGER_FILENAME = 'test-run-history.jsonl';

// Git's wording when the remote refuses credentials, as opposed to a branch that does not exist yet.
const AUTH_FAILURE = /could not read Username|Authentication failed|Device not configured|terminal prompts disabled|Permission denied|fatal: could not read Password/i;

class LedgerError extends Error {
  /** @param {'auth'|'missing-branch'|'missing-file'|'empty'} code */
  constructor(code, message) {
    super(message);
    this.name = 'LedgerError';
    this.code = code;
  }
}

/** Parse JSONL text into run entries, skipping blank and malformed lines. */
function parseLedger(content) {
  return content
    .split('\n')
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line)];
      } catch {
        return [];
      }
    });
}

/**
 * Read every run from `origin/test-results`, oldest first.
 * @param {{ cwd?: string, fetch?: boolean, allowEmpty?: boolean }} [options] `fetch: false` reads the last fetched copy
 *   without contacting the remote.
 * @returns {Array<object>}
 * @throws {LedgerError}
 */
function readLedger({ cwd = process.cwd(), fetch = true, allowEmpty = false } = {}) {
  if (fetch) {
    try {
      gitExecFileSync(['fetch', 'origin', RESULTS_BRANCH], { cwd, stdio: 'pipe' });
    } catch (error) {
      const output = `${error.stderr || ''}${error.stdout || ''}`;
      if (AUTH_FAILURE.test(output)) {
        throw new LedgerError('auth', `Could not authenticate to the remote to fetch '${RESULTS_BRANCH}'. Configure git credentials for origin (SSH remote, a PAT, or \`gh auth login\`) and retry.`);
      }
      throw new LedgerError('missing-branch', `Branch '${RESULTS_BRANCH}' not found on remote. The ledger is populated by CI runs; no data collected yet.`);
    }
  }

  let content;
  try {
    content = gitExecFileSync(['show', `origin/${RESULTS_BRANCH}:${LEDGER_FILENAME}`], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {
    throw new LedgerError('missing-file', `Ledger file not found on '${RESULTS_BRANCH}' branch.`);
  }

  const runs = parseLedger(content);
  if (runs.length === 0 && !allowEmpty) throw new LedgerError('empty', 'Ledger is empty. Wait for CI runs to populate it.');
  return runs;
}

module.exports = { readLedger, parseLedger, LedgerError, RESULTS_BRANCH, LEDGER_FILENAME };
