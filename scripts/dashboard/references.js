/**
 * When each bug reference entered the code, and where it is now.
 *
 * - Date: the first commit whose diff added a line mentioning the id, from one `git log -p` pass over the given paths.
 *   Unlike `git blame`, reformatting or moving the line later does not reset it. A reference not committed yet is
 *   dated today.
 * - Location: the first line of the current spec files that mentions the id.
 *
 * The plan uses the date to order work of the same priority, oldest first, so the issue that has waited longest comes
 * up first. A shallow clone (CI checks out one commit by default) has no history to read, so no dates are returned and
 * the reason is reported instead.
 */

const fs = require('fs');
const path = require('path');
const { gitExecFileSync } = require('../git-exec-lib');

function git(args, cwd) {
  return gitExecFileSync(args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 * 1024 * 1024 });
}

const isWordChar = (char) => /[A-Za-z0-9-]/.test(char || '');

/**
 * A matcher for an id as a whole word: BUG-1 does not match BUG-12. A plain `indexOf` scan with a boundary check on
 * each side, so it runs in linear time and the id needs no escaping.
 * @returns {{ test: (text: string) => boolean }}
 */
function idPattern(id) {
  return {
    test(text) {
      for (let at = text.indexOf(id); at !== -1; at = text.indexOf(id, at + 1)) {
        if (!isWordChar(text[at - 1]) && !isWordChar(text[at + id.length])) return true;
      }
      return false;
    },
  };
}

/**
 * The first commit that added a line mentioning each id, from `git log --reverse -p` output whose commit headers are
 * `@@@commit <hash> <YYYY-MM-DD>`.
 * @returns {Map<string, { date: string, commit: string }>}
 */
function firstAdded(logOutput, ids) {
  const patterns = ids.map((id) => [id, idPattern(id)]);
  const found = new Map();
  let commit = null;
  for (const row of logOutput.split('\n')) {
    const header = /^@@@commit (\S+) (\d{4}-\d{2}-\d{2})$/.exec(row);
    if (header) {
      commit = { commit: header[1], date: header[2] };
      continue;
    }
    if (!commit || !row.startsWith('+') || row.startsWith('+++')) continue;
    for (const [id, pattern] of patterns) if (!found.has(id) && pattern.test(row)) found.set(id, commit);
    if (found.size === patterns.length) break;
  }
  return found;
}

/** The first line of the given files that mentions each id. */
function currentLocations(files, ids, cwd) {
  const patterns = ids.map((id) => [id, idPattern(id)]);
  const found = new Map();
  for (const file of files) {
    let lines;
    try {
      lines = fs.readFileSync(path.join(cwd, file), 'utf8').split('\n');
    } catch {
      continue;
    }
    lines.forEach((text, index) => {
      for (const [id, pattern] of patterns) if (!found.has(id) && pattern.test(text)) found.set(id, { file, line: index + 1 });
    });
  }
  return found;
}

// The history pass costs the most and changes only with HEAD, while the dashboard rebuilds the model
// on every refresh: keep the last pass's output, keyed by the checkout, HEAD, and the directories read.
let lastHistory = { key: null, log: '' };

function specHistory(roots, cwd) {
  const key = [cwd, git(['rev-parse', 'HEAD'], cwd).trim(), ...roots].join('\n');
  if (lastHistory.key !== key) lastHistory = { key, log: git(['log', '--reverse', '--format=@@@commit %h %as', '-p', '--unified=0', '--no-color', '--no-ext-diff', '--', ...roots], cwd) };
  return lastHistory.log;
}

/**
 * @param {{ files: string[], ids: string[], cwd: string, today: string }} options Spec files relative to `cwd`.
 * @returns {{ refs: Map<string, { file: string, line: number, date: string, commit: string|null }>, error: string|null }}
 */
function referenceDates({ files, ids, cwd, today }) {
  const refs = new Map();
  if (ids.length === 0 || files.length === 0) return { refs, error: null };
  const locations = currentLocations(files, ids, cwd);
  let history;
  try {
    if (git(['rev-parse', '--is-shallow-repository'], cwd).trim() === 'true') {
      return { refs, error: 'The checkout is shallow, so the dates when bug references were added are unknown. Check out the full history (fetch-depth: 0 in CI).' };
    }
    // Every directory that holds a spec today, so references in renamed or deleted files still count from their start.
    const roots = [...new Set(files.map((file) => file.split('/').slice(0, 2).join('/')))];
    history = firstAdded(specHistory(roots, cwd), ids);
  } catch {
    return { refs, error: 'Not a git checkout: the dates when bug references were added are unknown.' };
  }
  for (const [id, location] of locations) {
    const added = history.get(id);
    refs.set(id, { ...location, date: added ? added.date : today, commit: added ? added.commit : null });
  }
  return { refs, error: null };
}

module.exports = { referenceDates, firstAdded, idPattern };
