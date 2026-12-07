/**
 * The framework's MCP tools: what an agent can read and do through `mcp/server.js`.
 *
 * Every tool reuses the code the dashboard, the CLI scripts, and the npm scripts already run, so the three cannot
 * disagree: reads come from the dashboard model (scripts/dashboard/model.js), triage from the dashboard actions,
 * l10n and colours from their libraries, and checks and reports from the npm scripts. Writes go to files in the
 * workspace only and are never committed: review them with `git diff`.
 *
 * Each tool is `{ name, title, description, input, annotations, run(args, context) }`. `input` maps argument names to
 * zod schemas; `run` returns plain data, which the server sends as JSON text. Tests call `run` with a fake context.
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { z } = require('zod');

const WORKSPACE = path.resolve(__dirname, '..');
const IS_PLAYWRIGHT = fs.existsSync(path.join(WORKSPACE, 'playwright.config.js'));
const BUG_LOG_PATH = path.join(WORKSPACE, 'bug-log', 'bug-log.json');
const OUTPUT_LIMIT = 12000;

// The bug log keeps the fields in this order (bug-tracking skill, GIVE_ENTRY_ALL_FIELDS).
const BUG_FIELDS = ['id', 'module', 'submodule', 'severity', 'status', 'description', 'expectedBehavior', 'actualBehavior', 'endpoint', 'reproducible', 'dateReported', 'affectedFields', 'notes'];
const SEVERITIES = ['Critical', 'High', 'Medium', 'Low'];
const STATUSES = ['Open', 'Resolved', 'Closed'];

// npm scripts the check and report tools may run, by the name the tool takes.
const CHECKS = { lint: ['lint'], rules: ['test:rules'], scripts: ['test:scripts'], validate: ['validate'], references: ['check:references'], format: ['format:check'] };
const REPORTS = {
  signoff: { script: 'report:signoff', output: 'reports/*_signoff-report_*.html' },
  coverage: { script: 'report:coverage', output: 'reports/coverage-gaps.md' },
  flaky: { script: 'report:flaky', output: 'reports/flaky-tests.md' },
  dashboard: { script: 'dashboard:build', output: 'reports/dashboard.html' },
};

class ToolError extends Error {}

/** The last `limit` characters of a command's output: the summary lines are at the end. */
function tail(text, limit = OUTPUT_LIMIT) {
  return text.length > limit ? `…(${text.length - limit} earlier characters cut)\n${text.slice(-limit)}` : text;
}

/** Runs a command in the workspace and resolves with its exit code and combined output; never rejects on failure. */
function runCommand(command, args, { env = {}, timeoutMs = 10 * 60 * 1000 } = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd: WORKSPACE, env: { ...process.env, FORCE_COLOR: '0', ...env }, shell: process.platform === 'win32' });
    let output = '';
    const collect = (chunk) => {
      output += chunk;
      if (output.length > OUTPUT_LIMIT * 4) output = output.slice(-OUTPUT_LIMIT * 2);
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    const timer = setTimeout(() => child.kill('SIGTERM'), timeoutMs);
    child.on('error', (error) => {
      clearTimeout(timer);
      resolve({ exitCode: 1, output: error.message, timedOut: false });
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ exitCode: code ?? 1, output: tail(output), timedOut: signal === 'SIGTERM' });
    });
  });
}

/** The arguments after `npm test --` that run one spec, a title filter, or a project. */
function testArgs({ spec, grep, project }) {
  if (!IS_PLAYWRIGHT) {
    if (grep || project) throw new ToolError('Cypress runs pick tests by spec only: drop "grep" and "project".');
    return spec ? ['--spec', spec] : [];
  }
  return [...(spec ? [spec] : []), ...(grep ? ['-g', grep] : []), ...(project ? [`--project=${project}`] : [])];
}

/** The scope (one environment, or all) a read tool reports on: the model's default unless `env` names another. */
function pickScope(model, env) {
  if (!env) return { env: model.ci.primaryScope, scope: model.ci.scopes[model.ci.primaryScope] };
  const scope = model.ci.scopes[env];
  if (!scope) throw new ToolError(`No CI runs for env "${env}". Known: ${Object.keys(model.ci.scopes).join(', ')}.`);
  return { env, scope };
}

function compactTest(test) {
  return {
    key: test.key,
    file: test.file,
    context: test.context,
    it: test.it,
    failRate: test.rate,
    classification: test.classification,
    failingNow: test.failingNow,
    actionable: test.actionable,
    isNew: test.isNew,
    suppressedBy: test.suppressedBy || null,
    lastFailed: test.lastFailed,
    lastBranch: test.lastBranch,
    envOnly: test.envOnly || null,
    error: test.errors?.[0] || null,
  };
}

function readBugLog() {
  return fs.existsSync(BUG_LOG_PATH) ? JSON.parse(fs.readFileSync(BUG_LOG_PATH, 'utf8')) : [];
}

/** Writes the bug log formatted as the project's Prettier would, so an edit's diff shows only the edit. */
async function writeBugLog(bugs) {
  const text = `${JSON.stringify(bugs, null, 2)}\n`;
  let formatted = text;
  try {
    const prettier = require('prettier');
    formatted = await prettier.format(text, { ...(await prettier.resolveConfig(BUG_LOG_PATH)), filepath: BUG_LOG_PATH });
  } catch {
    // Without Prettier the plain JSON is still valid; `npm run format` tidies it.
  }
  fs.writeFileSync(BUG_LOG_PATH, formatted);
}

/** A bug entry with every field, in the log's order; unknown fields are refused so typos do not slip in. */
function orderedBug(entry) {
  const unknown = Object.keys(entry).filter((key) => !BUG_FIELDS.includes(key));
  if (unknown.length) throw new ToolError(`Unknown bug field(s): ${unknown.join(', ')}. Fields: ${BUG_FIELDS.join(', ')}.`);
  return Object.fromEntries(BUG_FIELDS.map((key) => [key, entry[key] ?? (key === 'affectedFields' ? [] : key === 'endpoint' ? null : key === 'notes' ? '' : undefined)]));
}

/** Whether a spec references a logged bug in req({ bugs }), from the dashboard model's bug summary. */
function bugReferenced(model, id) {
  return Boolean(model.bugs.find((bug) => bug.id === id)?.referenced);
}

/** A flat map (l10n or colours) as the agent sees it: list, add, rename, remove; the libraries regenerate types. */
function flatMapTools(kind, lib, files, valueWord) {
  return [
    {
      name: `${kind}_list`,
      title: `List ${kind} keys`,
      description: `List the ${kind} keys, optionally only those starting with a prefix.`,
      input: { prefix: z.string().optional().describe('Only keys starting with this, such as "cart."') },
      annotations: { readOnlyHint: true },
      run: ({ prefix }, context) => context.lib(lib).listKeys({ prefix }),
    },
    {
      name: `${kind}_edit`,
      title: `Edit ${kind} keys`,
      description: `Add, rename, or remove ${kind} keys in every ${kind === 'l10n' ? 'locale' : 'theme'} file; renaming also updates the code that uses the key. The active map and types are regenerated.`,
      input: {
        operation: z.enum(['add', 'rename', 'remove']),
        key: z.string().optional().describe('The key to add, or to rename from'),
        newKey: z.string().optional().describe('rename: the new key'),
        keys: z.array(z.string()).optional().describe('remove: the keys to remove'),
        value: z.string().optional().describe(`add: the ${valueWord} for every file`),
        overrides: z.record(z.string(), z.string()).optional().describe(`add: a different ${valueWord} per file code, such as { "de": "…" }`),
        dryRun: z.boolean().optional().describe('Show what would change, change nothing'),
      },
      annotations: { destructiveHint: true },
      run: ({ operation, key, newKey, keys, value, overrides = {}, dryRun = false }, context) => {
        const target = context.lib(lib);
        const fileNames = target[files]();
        const options = { dryRun, silent: true };
        if (operation === 'add') {
          if (!key || value === undefined) throw new ToolError('add needs "key" and "value".');
          return target.addKey(key, value, overrides, fileNames, options);
        }
        if (operation === 'rename') {
          if (!key || !newKey) throw new ToolError('rename needs "key" and "newKey".');
          return target.renameKey(key, newKey, fileNames, options);
        }
        if (!keys?.length) throw new ToolError('remove needs "keys".');
        return target.removeKeys(keys, fileNames, options);
      },
    },
  ];
}

const tools = [
  {
    name: 'get_overview',
    title: 'Framework overview',
    description: 'Start here. The project, the default environment, CI health per environment, the newest local run, requirement coverage, open bugs, bug reference problems, and the size of the plan. Other tools give the detail.',
    input: { env: z.string().optional().describe('An environment from the CI history; defaults to the configured default environment') },
    annotations: { readOnlyHint: true },
    run: ({ env }, context) => {
      const model = context.model();
      const { env: scopeEnv, scope } = pickScope(model, env);
      return {
        framework: IS_PLAYWRIGHT ? 'playwright' : 'cypress',
        project: model.project,
        config: model.config,
        ledger: model.ledger,
        scope: scopeEnv,
        ci: scope && { runs: scope.totalRuns, excludedRuns: scope.excludedRuns, stats: scope.stats, flakyTests: scope.tests.length, actionable: scope.tests.filter((test) => test.actionable).length, suppressions: scope.suppressions.length },
        environments: model.ci.environments,
        local: model.local.available ? { run: model.local.run, coverage: model.local.coverage, failures: model.local.failures.length } : { available: false, howTo: model.local.howTo },
        openBugs: { tracker: model.trackerBugs.length, logged: model.bugs.filter((bug) => /^(open|in progress|reopened|new)$/i.test(bug.status)).length },
        referenceProblems: model.referenceProblems,
        plan: { items: model.plan.length, byKind: Object.fromEntries([...new Set(model.plan.map((item) => item.kind))].map((kind) => [kind, model.plan.filter((item) => item.kind === kind).length])) },
      };
    },
  },
  {
    name: 'refresh_ledger',
    title: 'Fetch CI history',
    description: 'Fetch the CI run history (the test-results branch) again. The other tools read the copy fetched last.',
    input: {},
    annotations: { readOnlyHint: true, openWorldHint: true },
    run: (args, context) => {
      const model = context.model({ refetch: true });
      return { ledger: model.ledger, environments: model.ci.environments.map((entry) => ({ env: entry.env, runs: entry.runs, lastRun: entry.lastRun })) };
    },
  },
  {
    name: 'list_flaky_tests',
    title: 'Flaky and failing tests',
    description: 'Tests that failed in CI, worst first, with fail rate, classification, whether they fail now, and their latest error. Use a key from here to suppress a test.',
    input: {
      env: z.string().optional(),
      actionableOnly: z.boolean().optional().describe('Only tests that need action: failing, not suppressed'),
      limit: z.number().int().positive().max(200).optional(),
    },
    annotations: { readOnlyHint: true },
    run: ({ env, actionableOnly = false, limit = 50 }, context) => {
      const { env: scopeEnv, scope } = pickScope(context.model(), env);
      const tests = scope.tests.filter((test) => !actionableOnly || test.actionable);
      return { scope: scopeEnv, total: tests.length, tests: tests.slice(0, limit).map(compactTest) };
    },
  },
  {
    name: 'list_error_groups',
    title: 'Error groups',
    description: 'CI failures grouped by error signature, so one cause that breaks many tests shows once.',
    input: { env: z.string().optional(), limit: z.number().int().positive().max(100).optional() },
    annotations: { readOnlyHint: true },
    run: ({ env, limit = 20 }, context) => {
      const { env: scopeEnv, scope } = pickScope(context.model(), env);
      return { scope: scopeEnv, groups: scope.errorGroups.slice(0, limit) };
    },
  },
  {
    name: 'list_ci_runs',
    title: 'CI runs',
    description: 'CI runs, newest first, with their stats, new failures, and whether they are excluded. Use a commit from here to exclude a run.',
    input: { env: z.string().optional(), branch: z.string().optional(), failedOnly: z.boolean().optional(), limit: z.number().int().positive().max(200).optional() },
    annotations: { readOnlyHint: true },
    run: ({ env, branch, failedOnly = false, limit = 20 }, context) => {
      const runs = context
        .model()
        .ci.runs.filter((run) => (!env || run.env === env) && (!branch || run.branch === branch) && (!failedOnly || run.failures.length > 0))
        .slice(0, limit);
      return runs.map(({ failures, ...run }) => ({ ...run, failures: failures.slice(0, 10) }));
    },
  },
  {
    name: 'list_suppressions',
    title: 'Suppressions and excluded runs',
    description: 'Test suppressions (req({ suppressed }) in the specs) with their status, and the CI runs excluded from the statistics.',
    input: { env: z.string().optional() },
    annotations: { readOnlyHint: true },
    run: ({ env }, context) => {
      const model = context.model();
      const { env: scopeEnv, scope } = pickScope(model, env);
      return { scope: scopeEnv, suppressions: scope.suppressions, excludedRuns: model.ci.excludedRuns };
    },
  },
  {
    name: 'suppress_tests',
    title: 'Suppress failing tests',
    description: 'Suppress tests, picked by the keys list_flaky_tests returns, by writing req({ bugs, suppressed }) into their specs. A suppressed test still runs but leaves the statistics. "bugs" takes tracker URLs or BUG-… ids from the bug log.',
    input: {
      keys: z.array(z.string()).min(1),
      bugs: z.string().describe('Comma-separated tracker URLs or BUG-… ids'),
      reason: z.string().optional(),
      days: z.number().int().positive().max(365).optional().describe('Expire after this many days'),
    },
    annotations: { destructiveHint: false },
    run: (args, context) => context.action('suppressTests', args),
  },
  {
    name: 'unsuppress_tests',
    title: 'Remove suppressions',
    description: 'Remove suppressions from their specs. Entries are { file, it, context } as list_suppressions returns them.',
    input: { entries: z.array(z.object({ file: z.string(), it: z.string(), context: z.string().optional() })).min(1) },
    annotations: { destructiveHint: true },
    run: (args, context) => context.action('unsuppressTests', args),
  },
  {
    name: 'extend_suppressions',
    title: 'Extend suppressions',
    description: 'Move the expiry of suppressions to the given number of days from today.',
    input: { entries: z.array(z.object({ file: z.string(), it: z.string(), context: z.string().optional() })).min(1), days: z.number().int().positive().max(365) },
    annotations: { destructiveHint: false },
    run: (args, context) => context.action('extendSuppressions', args),
  },
  {
    name: 'exclude_runs',
    title: 'Exclude CI runs',
    description: 'Exclude whole CI runs, by commit, from every statistic: for a run an environment outage spoiled. Writes scripts/excluded-runs.json.',
    input: { commits: z.array(z.string()).min(1), ticket: z.string().describe('The outage ticket'), reason: z.string().optional() },
    annotations: { destructiveHint: false },
    run: (args, context) => context.action('excludeRuns', args),
  },
  {
    name: 'restore_runs',
    title: 'Restore excluded runs',
    description: 'Count excluded CI runs in the statistics again.',
    input: { commits: z.array(z.string()).min(1) },
    annotations: { destructiveHint: true },
    run: (args, context) => context.action('restoreRuns', args),
  },
  {
    name: 'get_plan',
    title: 'Work plan',
    description: 'What to work on next, highest priority first: failing and flaky tests, open bugs, missing requirements, and skipped checks.',
    input: { kind: z.string().optional().describe('Only one kind, such as "bug" or "missing"'), limit: z.number().int().positive().max(300).optional() },
    annotations: { readOnlyHint: true },
    run: ({ kind, limit = 50 }, context) => {
      const plan = context.model().plan.filter((item) => !kind || item.kind === kind);
      return { total: plan.length, items: plan.slice(0, limit) };
    },
  },
  {
    name: 'get_coverage',
    title: 'Requirement coverage',
    description: 'Requirements with no test, tests with no requirement, checks only ever skipped, and inconsistencies, per test type.',
    input: { type: z.string().optional().describe('One test type, such as "integration-ui"') },
    annotations: { readOnlyHint: true },
    run: ({ type }, context) => context.model().coverage.filter((entry) => !type || entry.type === type),
  },
  {
    name: 'list_bugs',
    title: 'Bugs',
    description: 'Tracker tickets referenced in the specs, the bug log with the specs that reference each bug, and reference problems (what npm run check:references fails on).',
    input: { status: z.string().optional().describe('Only logged bugs with this status') },
    annotations: { readOnlyHint: true },
    run: ({ status }, context) => {
      const model = context.model();
      const referenced = new Set(model.bugs.filter((bug) => bug.referenced).map((bug) => bug.id));
      const bugLog = context
        .readBugLog()
        .filter((bug) => !status || String(bug.status).toLowerCase() === status.toLowerCase())
        .map((bug) => ({ ...bug, referenced: referenced.has(bug.id) }));
      return { trackerTickets: model.trackerBugs, bugLog, referenceProblems: model.referenceProblems };
    },
  },
  {
    name: 'add_bug',
    title: 'Log a bug',
    description: `Add a bug to bug-log/bug-log.json for a defect with no tracker ticket yet (prefer a tracker URL in req({ bugs }) when there is one). The id is BUG-<CONTEXT>-<NNN>. Severity: ${SEVERITIES.join(', ')}.`,
    input: {
      id: z.string().regex(/^BUG-[A-Z0-9]+-\d{3}$/),
      module: z.string(),
      submodule: z.string(),
      severity: z.enum(SEVERITIES),
      description: z.string(),
      expectedBehavior: z.string(),
      actualBehavior: z.string(),
      endpoint: z.string().nullable().optional().describe('METHOD /path for an API bug; null otherwise'),
      reproducible: z.boolean().optional(),
      affectedFields: z.array(z.string()).optional(),
      notes: z.string().optional(),
    },
    annotations: { destructiveHint: false },
    run: async (entry, context) => {
      const bugs = context.readBugLog();
      if (bugs.some((bug) => bug.id === entry.id)) throw new ToolError(`${entry.id} is already in the bug log.`);
      const bug = orderedBug({ ...entry, status: 'Open', reproducible: entry.reproducible ?? true, dateReported: context.today() });
      await context.writeBugLog([...bugs, bug]);
      return { added: bug, next: `Reference it with req({ bugs: ['${bug.id}'] }) on the test that shows it, then run check_references.` };
    },
  },
  {
    name: 'update_bug',
    title: 'Update a bug',
    description: `Change fields of a logged bug. Status moves forward only: ${STATUSES.join(' → ')}.`,
    input: { id: z.string(), changes: z.record(z.string(), z.any()) },
    annotations: { destructiveHint: false },
    run: async ({ id, changes }, context) => {
      const bugs = context.readBugLog();
      const index = bugs.findIndex((bug) => bug.id === id);
      if (index < 0) throw new ToolError(`${id} is not in the bug log.`);
      if ('id' in changes || 'dateReported' in changes) throw new ToolError('"id" and "dateReported" do not change.');
      if (changes.severity && !SEVERITIES.includes(changes.severity)) throw new ToolError(`Severity is one of ${SEVERITIES.join(', ')}.`);
      if (changes.status) {
        const from = STATUSES.findIndex((status) => status.toLowerCase() === String(bugs[index].status).toLowerCase());
        const to = STATUSES.indexOf(changes.status);
        if (to < 0) throw new ToolError(`Status is one of ${STATUSES.join(', ')}.`);
        if (to < from) throw new ToolError(`Status moves forward only (${STATUSES.join(' → ')}): ${bugs[index].status} cannot become ${changes.status}.`);
      }
      const bug = orderedBug({ ...bugs[index], ...changes });
      await context.writeBugLog(bugs.map((entry, at) => (at === index ? bug : entry)));
      return { updated: bug };
    },
  },
  {
    name: 'delete_bug',
    title: 'Delete a bug',
    description: 'Delete a bug that is no longer relevant from the bug log. Refused while a spec still references it: remove the reference first.',
    input: { id: z.string() },
    annotations: { destructiveHint: true },
    run: async ({ id }, context) => {
      const bugs = context.readBugLog();
      if (!bugs.some((bug) => bug.id === id)) throw new ToolError(`${id} is not in the bug log.`);
      if (bugReferenced(context.model(), id)) throw new ToolError(`${id} is still referenced in req({ bugs }) of a spec; remove the reference first.`);
      await context.writeBugLog(bugs.filter((bug) => bug.id !== id));
      return { deleted: id };
    },
  },
  {
    name: 'run_tests',
    title: 'Run tests',
    description: IS_PLAYWRIGHT
      ? 'Run the Playwright tests (npm test), optionally one spec file, a title filter (grep), or a project. The run is saved as a local run; the result lists its failures with their errors. Specs run in serial mode on one shared page, so a grep that skips the tests before a test can make it fail: prefer whole spec files.'
      : 'Run the Cypress tests (npm test, which first activates l10n and colours), optionally one spec file. The run is saved as a local run; the result lists its failures with their errors.',
    input: {
      spec: z.string().optional().describe('A spec file path, such as the path of one *.spec.js file'),
      grep: z.string().optional().describe('Playwright only: run tests whose title matches'),
      project: z.string().optional().describe('Playwright only: one project, such as "integration-ui"'),
      env: z.string().optional().describe('TARGET_ENV for the run'),
      timeoutMinutes: z.number().int().positive().max(120).optional(),
    },
    annotations: { destructiveHint: false, openWorldHint: true },
    run: async ({ spec, grep, project, env, timeoutMinutes = 30 }, context) => {
      if (spec && !fs.existsSync(path.join(WORKSPACE, spec))) throw new ToolError(`No spec file at ${spec}.`);
      const result = await context.runCommand('npm', ['test', '--', ...testArgs({ spec, grep, project })], { env: env ? { TARGET_ENV: env } : {}, timeoutMs: timeoutMinutes * 60 * 1000 });
      const local = context.model().local;
      return {
        exitCode: result.exitCode,
        timedOut: result.timedOut,
        run: local.available ? local.run : null,
        coverage: local.available ? local.coverage : null,
        failures: local.available ? local.failures.slice(0, 30) : [],
        output: result.output,
      };
    },
  },
  {
    name: 'list_local_runs',
    title: 'Saved local runs',
    description: 'The saved local test runs, newest first.',
    input: {},
    annotations: { readOnlyHint: true },
    run: (args, context) => context.model().local.runs,
  },
  {
    name: 'get_local_run',
    title: 'Local run detail',
    description: 'One saved local run (the newest when no id is given): its stats, coverage, spec results, and failures with errors and screenshot paths.',
    input: { id: z.string().optional() },
    annotations: { readOnlyHint: true },
    run: ({ id }, context) => {
      const local = context.model({ localRunId: id || null }).local;
      if (!local.available) return { available: false, howTo: local.howTo };
      return { run: local.run, meta: local.meta, coverage: local.coverage, specs: local.specs, failures: local.failures, ciRun: local.ciRun };
    },
  },
  {
    name: 'delete_local_runs',
    title: 'Delete saved local runs',
    description: 'Delete saved local runs by id.',
    input: { ids: z.array(z.string()).min(1) },
    annotations: { destructiveHint: true },
    run: ({ ids }, context) => ({ deleted: context.deleteLocalRuns(ids) }),
  },
  ...flatMapTools('l10n', 'l10n', 'localeFiles', 'text'),
  ...flatMapTools('colours', 'colours', 'themeFiles', 'colour'),
  {
    name: 'run_checks',
    title: 'Run checks',
    description: `Run the framework checks: ${Object.keys(CHECKS).join(', ')}. "lint" fixes what ESLint can fix. Run all of them before finishing a change.`,
    input: {
      checks: z
        .array(z.enum(Object.keys(CHECKS)))
        .optional()
        .describe('Defaults to every check'),
    },
    annotations: { destructiveHint: false },
    run: async ({ checks = Object.keys(CHECKS) }, context) => {
      const results = [];
      for (const check of checks) {
        const result = await context.runCommand('npm', ['run', ...CHECKS[check]]);
        results.push({ check, passed: result.exitCode === 0, output: tail(result.output, 3000) });
      }
      return { passed: results.every((result) => result.passed), results };
    },
  },
  {
    name: 'generate_report',
    title: 'Generate a report',
    description: 'Write a report: signoff (HTML sign-off report from the newest local run), coverage (coverage gaps), flaky (flaky-test analysis), or dashboard (a static dashboard file).',
    input: { report: z.enum(Object.keys(REPORTS)) },
    annotations: { destructiveHint: false },
    run: async ({ report }, context) => {
      const result = await context.runCommand('npm', ['run', REPORTS[report].script]);
      return { passed: result.exitCode === 0, output: REPORTS[report].output, log: tail(result.output, 4000) };
    },
  },
];

/**
 * The context the tools run in: the workspace's real files, libraries, and commands. The ledger is fetched once and
 * cached, as in the dashboard server; refresh_ledger fetches it again.
 */
function createContext() {
  const dashboard = require('../scripts/dashboard/model');
  const { actions } = require('../scripts/dashboard/actions');
  const flaky = require('../scripts/flaky-suppressions-lib');
  const specs = require('../scripts/spec-suppressions-lib');
  const localRuns = require('../scripts/local-runs-lib');
  const specEdits = { suppress: flaky.suppressTests, unsuppress: flaky.unsuppressTests, extend: flaky.extendTests, current: specs.loadSpecSuppressions };
  let ledger = null;
  const currentLedger = (refetch = false) => {
    if (!ledger || refetch) ledger = dashboard.loadRuns({ fetch: refetch });
    return ledger;
  };
  return {
    model: ({ refetch = false, localRunId = null } = {}) => dashboard.buildDashboardModel({ ...currentLedger(refetch), localRunId }),
    action(name, body) {
      const fileData = flaky.loadExcludedRunsFile();
      const result = actions[name](fileData, body, { runs: currentLedger().runs, today: flaky.todayIso(), specs: specEdits });
      if (result.fileData) flaky.saveExcludedRunsFile(result.fileData);
      const changed = result.fileData ? [path.relative(WORKSPACE, flaky.EXCLUDED_RUNS_PATH)] : result.changed || [];
      return { message: result.message, changed, review: 'Uncommitted: review with git diff.' };
    },
    lib: (name) => require(`../scripts/${name}-lib`),
    readBugLog,
    writeBugLog,
    today: flaky.todayIso,
    deleteLocalRuns: localRuns.deleteLocalRuns,
    runCommand,
  };
}

module.exports = { tools, createContext, ToolError, testArgs, orderedBug, WORKSPACE, IS_PLAYWRIGHT };
