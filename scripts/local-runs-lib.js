/**
 * Saved local runs: every local test run is copied into its own folder, so the dashboard can show any of them and not
 * only the latest. CI runs are not saved here; they have the ledger.
 *
 *   <root>/<id>/run.json      when, where and how the run went: { id, startedAt, finishedAt, branch, commit, env, browser, stats }
 *   <root>/<id>/<results>     the run's own report and screenshot files, at the same relative paths as in the workspace
 *
 * Only files written since the run started are copied, so reports and screenshots left over from earlier runs stay out.
 * Absolute paths inside copied JSON reports (Playwright attachments) are rewritten to the copies. The oldest runs beyond
 * `localRunsKept` in scripts/dashboard/config.json are deleted after each save; delete others from the dashboard or with
 * `npm run local-runs -- --delete <id>`.
 *
 * Saving is switched off by CI=true or LOCAL_RUN_ARCHIVE=off (set by the parallel runner for its child processes; it
 * saves the whole run once at the end).
 */

const fs = require('fs');
const path = require('path');
const { gitExecFileSync } = require('./git-exec-lib');

const WORKSPACE = path.resolve(__dirname, '..');
const IS_PLAYWRIGHT = fs.existsSync(path.join(WORKSPACE, 'playwright'));
// Where each framework writes a run's results, and where the saved runs go.
const LAYOUT = IS_PLAYWRIGHT ? { root: 'reports/local-runs', results: ['reports/results.json', 'test-results'] } : { root: 'cypress/reports/local-runs', results: ['cypress/reports/separate-reports', 'cypress/reports/screenshots'] };
const DEFAULT_KEEP = 20;
const ID_PATTERN = /^\d{8}T\d{6}Z[\w.-]*$/;
// Files changed this long before the recorded start still count: clocks and file systems round times.
const START_SLACK_MS = 2000;

function git(args, cwd) {
  try {
    return gitExecFileSync(args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

/** Whether runs are saved in this process: never in CI, and not when switched off. */
function archivingEnabled(env = process.env) {
  return env.CI !== 'true' && env.LOCAL_RUN_ARCHIVE !== 'off';
}

/** How many runs to keep: config.json `localRunsKept`, at least 1. */
function keptRuns(cwd = WORKSPACE) {
  try {
    const value = Number(JSON.parse(fs.readFileSync(path.join(cwd, 'scripts/dashboard/config.json'), 'utf8')).localRunsKept);
    return Number.isInteger(value) && value >= 1 ? value : DEFAULT_KEEP;
  } catch {
    return DEFAULT_KEEP;
  }
}

const rootOf = (cwd) => path.join(cwd, LAYOUT.root);
const stamp = (date) =>
  date
    .toISOString()
    .replaceAll(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
/** Trim leading and trailing '-' by index, in linear time. */
function trimDashes(text) {
  let start = 0;
  let end = text.length;
  while (start < end && text[start] === '-') start += 1;
  while (end > start && text[end - 1] === '-') end -= 1;
  return text.slice(start, end);
}

const slug = (value) => trimDashes(String(value || '').replaceAll(/[^\w.-]+/g, '-')).slice(0, 40);

/** Files under `entry` (a file or a folder) changed at or after `since`. */
function changedFiles(entry, since) {
  let stat;
  try {
    stat = fs.statSync(entry);
  } catch {
    return [];
  }
  if (stat.isDirectory()) return fs.readdirSync(entry).flatMap((child) => changedFiles(path.join(entry, child), since));
  return stat.mtimeMs >= since - START_SLACK_MS ? [entry] : [];
}

/** Saved runs, newest first, from their run.json. */
function listLocalRuns(cwd = WORKSPACE) {
  const root = rootOf(cwd);
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root)
    .filter((name) => ID_PATTERN.test(name))
    .map((id) => {
      try {
        return { ...JSON.parse(fs.readFileSync(path.join(root, id, 'run.json'), 'utf8')), id };
      } catch {
        return { id, startedAt: '', branch: '', commit: '', env: '', stats: null };
      }
    })
    .toSorted((a, b) => b.id.localeCompare(a.id));
}

/**
 * The saved run that wrote results started at `startedAt`: the newest run whose start and finish enclose it. The
 * sign-off report reads the run's environment and browser from it.
 */
function runAt(startedAt, cwd = WORKSPACE) {
  const at = Date.parse(startedAt);
  if (Number.isNaN(at)) return null;
  return listLocalRuns(cwd).find((run) => Date.parse(run.startedAt) - START_SLACK_MS <= at && at <= Date.parse(run.finishedAt) + START_SLACK_MS) || null;
}

/** The folder of a saved run, refusing an id that is not one. */
function runDirectory(id, cwd = WORKSPACE) {
  if (!ID_PATTERN.test(String(id || ''))) throw new Error(`Not a saved run id: ${id}`);
  const directory = path.join(rootOf(cwd), id);
  if (!fs.existsSync(directory)) throw new Error(`No saved run ${id}.`);
  return directory;
}

/** Where a saved run's results are, in the form the sign-off report's buildModel() takes. */
function runSources(id, cwd = WORKSPACE) {
  const directory = runDirectory(id, cwd);
  return IS_PLAYWRIGHT ? { reportsPath: path.join(directory, LAYOUT.results[0]) } : { reportsDir: path.join(directory, LAYOUT.results[0]), screenshotsDir: path.join(directory, LAYOUT.results[1]) };
}

/** Delete saved runs by id. Returns the ids deleted. */
function deleteLocalRuns(ids, cwd = WORKSPACE) {
  const directories = ids.map((id) => [id, runDirectory(id, cwd)]);
  for (const [, directory] of directories) fs.rmSync(directory, { recursive: true, force: true });
  return directories.map(([id]) => id);
}

/** Delete the oldest saved runs so at most `keep` remain. Returns the ids deleted. */
function pruneLocalRuns(keep, cwd = WORKSPACE) {
  return deleteLocalRuns(
    listLocalRuns(cwd)
      .slice(keep)
      .map((run) => run.id),
    cwd,
  );
}

/** Test counts summed over mochawesome reports; null when no file is one. A parallel run has no single Cypress summary to read. */
function countReportedTests(files) {
  const reports = files.filter((file) => file.endsWith('.json')).map((file) => JSON.parse(fs.readFileSync(file, 'utf8'))?.stats);
  const stats = reports.filter((report) => report?.passes !== undefined);
  if (stats.length === 0) return null;
  const sum = (key) => stats.reduce((total, report) => total + (report[key] || 0), 0);
  return { passed: sum('passes'), failed: sum('failures'), pending: sum('pending') + sum('skipped') };
}

/**
 * Save the results written since `startedAt` as a new run, then delete the oldest runs beyond the kept count.
 * @param {{ startedAt: number, env?: string, browser?: string, stats?: object, cwd?: string, keep?: number, now?: Date }} options
 * @returns {string|null} The new run's id, or null when the run wrote no results.
 */
function archiveLocalRun({ startedAt, env = '', browser = '', stats = null, cwd = WORKSPACE, keep = keptRuns(cwd), now = new Date() }) {
  const sources = LAYOUT.results.map((entry) => path.join(cwd, entry));
  const files = sources.flatMap((source) => changedFiles(source, startedAt));
  if (files.length === 0) return null;
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD'], cwd);
  const commit = git(['rev-parse', '--short', 'HEAD'], cwd);
  const id = [stamp(new Date(startedAt)), slug(branch), slug(commit)].filter(Boolean).join('_');
  const target = path.join(rootOf(cwd), id);
  const rewrites = sources.map((source) => [source, path.join(target, path.relative(cwd, source))]);
  for (const file of files) {
    const copy = path.join(target, path.relative(cwd, file));
    fs.mkdirSync(path.dirname(copy), { recursive: true });
    if (file.endsWith('.json')) {
      const text = rewrites.reduce((content, [from, to]) => content.split(JSON.stringify(from).slice(1, -1)).join(JSON.stringify(to).slice(1, -1)), fs.readFileSync(file, 'utf8'));
      fs.writeFileSync(copy, text);
    } else {
      fs.copyFileSync(file, copy);
    }
  }
  const meta = { id, startedAt: new Date(startedAt).toISOString(), finishedAt: now.toISOString(), branch, commit, env, browser, stats: stats ?? countReportedTests(files) };
  fs.writeFileSync(path.join(target, 'run.json'), `${JSON.stringify(meta, null, 2)}\n`);
  pruneLocalRuns(keep, cwd);
  return id;
}

module.exports = { archiveLocalRun, listLocalRuns, runAt, runSources, deleteLocalRuns, pruneLocalRuns, archivingEnabled, keptRuns, LAYOUT, ID_PATTERN };
