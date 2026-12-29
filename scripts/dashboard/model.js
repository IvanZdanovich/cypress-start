/**
 * Dashboard model: one JSON object that joins every source the dashboard shows.
 *
 * - CI history: the test-run ledger on the `test-results` branch (ledger-lib.js).
 * - Flaky analysis: the same functions as `npm run report:flaky` (analyze-flaky-tests.js), per environment.
 * - Suppressions: `req({ suppressed })` in the specs and the excluded runs of scripts/excluded-runs.json, with each
 *   entry's live status.
 * - Local runs: every saved local run (local-runs-lib.js), and the reports and screenshots of the one shown, read by
 *   the sign-off report. Without saved runs, the results the last run left in place.
 * - Coverage: the app-structure comparison of `npm run report:coverage`.
 * - Plan: work derived from the above: missing paths, skipped checks, open bugs, suppressions to review, each bug
 *   reference dated by the commit that added it (references.js).
 * - Insights: error groups, failures new to the main branch, retries, and spec durations (insights.js).
 *
 * `buildDashboardModel()` reads the sources; `assembleModel()` is pure and takes them as arguments, so tests build a
 * model from fixtures without git or the file system.
 */

const fs = require('fs');
const path = require('path');
const flaky = require('../analyze-flaky-tests');
const { readLedger, RESULTS_BRANCH } = require('../ledger-lib');
const { loadExcludedRunsFile, EXCLUDED_RUNS_PATH, todayIso } = require('../flaky-suppressions-lib');
const { gitExecFileSync } = require('../git-exec-lib');
const insights = require('./insights');
const { referenceDates } = require('./references');
const { suppressionsFromSpecs } = require('../spec-suppressions-lib');
const { referenceProblems, trackerTickets, OPEN_BUG } = require('../bug-references-lib');
// The sign-off report's ranking, so the plan and the report order priorities alike; parsing happens only when called.
const { PRIORITY_RANK, DEFAULT_PRIORITY } = require('../generate-signoff-report');
const localRuns = require('../local-runs-lib');

const WORKSPACE = path.resolve(__dirname, '../..');
const BUG_LOG_PATH = path.join(WORKSPACE, 'bug-log/bug-log.json');
const CONFIG_PATH = path.join(__dirname, 'config.json');
// How to produce the local run the dashboard reads; the only framework-specific text the page shows.
const LOCAL_RUN = {
  commands: ['npm test', 'npm run test:parallel'],
  source: 'the mochawesome reports in cypress/reports/separate-reports and the screenshots in cypress/reports/screenshots, like the sign-off report',
  // Paths the live dashboard watches to reload the Local runs tab when a run writes new results or is saved.
  watch: ['cypress/reports/separate-reports', 'cypress/reports/screenshots', localRuns.LAYOUT.root],
};
// Within one priority: test-suite health first (it hides real failures), then planned test work, then product bugs.
// Within one kind, the oldest reference first (see references.js); items with no date last.
const PLAN_KIND_ORDER = ['failing', 'suppression', 'skipped', 'missing', 'bug'];
const SEVERITY_PRIORITY = { critical: 'P1', high: 'P1', medium: 'P2', low: 'P3' };

// ---------------------------------------------------------------------------
// Repository links
// ---------------------------------------------------------------------------

function gitValue(args) {
  try {
    return gitExecFileSync(args, { cwd: WORKSPACE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

/**
 * `owner/name` of a GitHub remote URL (`git@github.com:owner/name.git`, `https://github.com/owner/name`), or null for
 * any other host. Split on separators rather than matched with a backtracking pattern.
 */
function parseGitHubRemote(remote) {
  const text = String(remote || '');
  const at = text.indexOf('github.com');
  const separator = text[at + 'github.com'.length];
  if (at === -1 || (separator !== '/' && separator !== ':')) return null;
  const parts = text
    .slice(at + 'github.com'.length + 1)
    .split('/')
    .filter(Boolean);
  if (parts.length !== 2) return null;
  const name = parts[1].endsWith('.git') ? parts[1].slice(0, -'.git'.length) : parts[1];
  return name ? `${parts[0]}/${name}` : null;
}

/** Links to CI builds and commits; only GitHub URLs can be derived from the ledger's ids. */
function linkBuilder(repository) {
  if (!repository) return { build: () => null, commit: () => null };
  const base = `https://github.com/${repository}`;
  return {
    // collect-test-results.js records a GitHub build as `<run id>-<attempt>`.
    build: (buildId) => {
      const match = /^(\d+)-(\d+)$/.exec(buildId || '');
      return match ? `${base}/actions/runs/${match[1]}/attempts/${match[2]}` : null;
    },
    commit: (commit) => (commit && commit !== 'unknown' ? `${base}/commit/${commit}` : null),
  };
}

// ---------------------------------------------------------------------------
// CI runs and flaky analysis
// ---------------------------------------------------------------------------

const contextOf = (failure) => (Array.isArray(failure.context) ? failure.context : []);

/**
 * Live status of a test suppression against the failures it matches in the ledger, worst first: `invalid` (no end
 * date, so it masks nothing), `lapsed` (failed again after its end date), `over-cap` (fails in more than 25% of runs:
 * fix or skip), `expired`, `no-failures`, `active`.
 */
function suppressionStatus(rule, failMap, today, totalRuns = 0) {
  const matches = [...failMap.values()].filter((data) => flaky.matchesSuppression(data, rule));
  const lastFailed = matches.reduce((latest, data) => ((data.lastFailed || '') > latest ? data.lastFailed : latest), '');
  const lastFailedDate = lastFailed.slice(0, 10);
  if (!rule.expiresAt) return { status: 'invalid', lastFailed };
  if (lastFailedDate > rule.expiresAt) return { status: 'lapsed', lastFailed };
  if (matches.some((data) => flaky.isOverSuppressionCap(data, totalRuns))) return { status: 'over-cap', lastFailed };
  if (rule.expiresAt < today) return { status: 'expired', lastFailed };
  if (matches.length === 0) return { status: 'no-failures', lastFailed };
  return { status: 'active', lastFailed };
}

function describeRun(run, links, runRule, suppressedKeys, novelty) {
  const newKeys = novelty?.newKeys || new Set();
  return {
    runId: run.runId || '',
    timestamp: run.timestamp || '',
    branch: run.branch || '',
    isMain: flaky.isMainBranch(run),
    commit: run.commit || '',
    commitUrl: links.commit(run.commit),
    buildId: run.buildId || '',
    buildUrl: links.build(run.buildId),
    env: run.env || '',
    specFiles: run.specFiles || 0,
    stats: run.stats || {},
    suppression: runRule || null,
    baseline: novelty?.baseline || null,
    newFailures: (run.failures || []).filter((failure) => newKeys.has(flaky.failureKey(failure))).length,
    outage: insights.outageHint(run),
    retried: (run.retried || []).map((entry) => ({ file: entry.file, context: contextOf(entry), it: entry.it || '', attempts: entry.attempts || 0, state: entry.state || '' })),
    failures: (run.failures || []).map((failure) => ({
      key: flaky.failureKey(failure),
      file: failure.file || '',
      context: contextOf(failure),
      it: failure.it || failure.title || '',
      duration: failure.duration || 0,
      error: failure.error || '',
      suppressed: suppressedKeys.has(flaky.failureKey(failure)),
      isNew: newKeys.has(flaky.failureKey(failure)),
    })),
  };
}

/**
 * Flaky analysis of one run set (one environment, or all), mirroring analyze-flaky-tests.js: suppressed runs are
 * dropped first, then failures are aggregated, partitioned by suppressions, classified and checked for recency.
 */
function analyzeScope(allRuns, suppressionSources, links, today) {
  const runCommits = new Set(suppressionSources.excludedRuns.map((rule) => rule.commit));
  const runs = allRuns.filter((run) => !runCommits.has(run.commit));
  const totalRuns = runs.length;
  const fullMap = flaky.aggregateFailures(runs);
  const { activeMap, suppressedMap } = flaky.partitionBySuppressions(fullMap, suppressionSources.suppressions);
  const suppressedKeys = new Set(suppressedMap.keys());
  const recency = flaky.analyzeRecency(runs, fullMap);
  const classOf = (data) => (totalRuns > 0 ? flaky.classify(data.count, totalRuns) : 'rare');
  const flakyKeys = new Set([...activeMap].filter(([, data]) => classOf(data) === 'flaky').map(([key]) => key));
  const flakyKeysAll = new Set([...fullMap].filter(([, data]) => classOf(data) === 'flaky').map(([key]) => key));
  const mainRuns = runs.filter(flaky.isMainBranch);
  const perRunKeys = runs.map((run) => new Set((run.failures || []).map(flaky.failureKey)));
  const retried = insights.retriedTests(runs);
  const retriedByKey = new Map(retried.map((test) => [test.key, test]));

  const tests = [...fullMap].map(([key, data]) => {
    const suppressed = suppressedMap.get(key);
    const rec = recency.get(key);
    return {
      key,
      file: data.file,
      context: data.context,
      it: data.it,
      count: data.count,
      rate: totalRuns > 0 ? data.count / totalRuns : 0,
      classification: classOf(data),
      // One character per analysed run, oldest first: 1 = failed, 0 = no failure recorded.
      timeline: perRunKeys.map((keys) => (keys.has(key) ? '1' : '0')).join(''),
      streak: rec.streak,
      recentFails: rec.recentFails,
      recentTotal: rec.recentTotal,
      failingNow: rec.failingNow,
      isNew: rec.isNew,
      // A suppressed test over the 25% cap needs a fix or a skip all the same.
      overCap: flaky.isOverSuppressionCap(data, totalRuns),
      actionable: flaky.isOverSuppressionCap(data, totalRuns) || (!suppressed && flaky.needsAction(rec, data, totalRuns)),
      lastFailed: data.lastFailed,
      lastBranch: data.lastBranch,
      lastCommit: data.lastCommit,
      lastCommitUrl: links.commit(data.lastCommit),
      lastBuild: data.lastBuild,
      lastBuildUrl: links.build(data.lastBuild),
      lastEnv: data.lastEnv,
      errors: data.errors,
      passedOnRetry: retriedByKey.get(key)?.passedOnRetry || 0,
      suppressedBy: suppressed ? { ticket: suppressed.rule.ticket, reason: suppressed.rule.reason, expiresAt: suppressed.rule.expiresAt || null } : null,
    };
  });

  return {
    totalRuns,
    excludedRuns: allRuns.length - totalRuns,
    mainRuns: mainRuns.length,
    stats: {
      main: mainRuns.length > 0 ? flaky.computeBranchStats(mainRuns, suppressedKeys, flakyKeys, flakyKeysAll) : null,
      all: flaky.computeBranchStats(runs, suppressedKeys, flakyKeys, flakyKeysAll),
    },
    tests: tests.toSorted((a, b) => Number(b.actionable) - Number(a.actionable) || (b.lastFailed || '').localeCompare(a.lastFailed || '') || b.count - a.count),
    suppressions: suppressionSources.suppressions.map((rule, index) => ({ index, ...rule, ...suppressionStatus(rule, fullMap, today, totalRuns) })),
    errorGroups: insights.errorGroups(runs, suppressedKeys),
    retried: retried.map((test) => ({ ...test, suppressed: suppressedKeys.has(test.key) })),
    retriesRecorded: runs.filter((run) => Array.isArray(run.retried)).length,
    durations: insights.specDurationTrends(runs),
  };
}

// An environment needs this many analysed runs before it is compared, marked cleanest, or used to call a failure
// specific to another environment.
const MIN_ENV_RUNS = 3;

/** One row per environment: its run count, pass rates, flakiness, and what is failing there now. */
function environmentSummaries(envs, scopes, runs, defaultEnv) {
  const rows = envs.map((env) => {
    const scope = envs.length > 1 ? scopes[env] : scopes.all;
    const last = runs.findLast((run) => String(run.env || '').toLowerCase() === env);
    return {
      env,
      runs: scope.totalRuns,
      mainRuns: scope.mainRuns,
      passRateMain: scope.stats.main ? Number(scope.stats.main.averagePassRate) : null,
      passRateAll: Number(scope.stats.all.averagePassRate),
      flakyResultRate: Number(scope.stats.all.flakyResultRate),
      failingTests: scope.tests.filter((test) => !test.suppressedBy).length,
      actionable: scope.tests.filter((test) => test.actionable).length,
      passedOnRetry: scope.retried.filter((test) => test.passedOnRetry > 0).length,
      lastRun: last ? { timestamp: last.timestamp, branch: last.branch, failed: (last.failures || []).length } : null,
      isDefault: env === defaultEnv,
      cleanest: false,
    };
  });
  const comparable = rows.filter((row) => row.runs >= MIN_ENV_RUNS);
  if (comparable.length > 1) {
    const best = comparable.toSorted((a, b) => b.passRateAll - a.passRateAll || a.flakyResultRate - b.flakyResultRate || a.failingTests - b.failingTests)[0];
    best.cleanest = true;
  }
  return rows.toSorted((a, b) => Number(b.isDefault) - Number(a.isDefault));
}

/**
 * Per test of the `all` scope: its failures in each environment, and the one environment it fails in when it fails
 * in exactly one and every other environment has enough runs to have shown it.
 */
function addEnvironmentBreakdown(tests, envs, scopes) {
  for (const test of tests) {
    test.byEnv = envs.map((env) => {
      const scope = envs.length > 1 ? scopes[env] : scopes.all;
      return { env, count: scope.tests.find((entry) => entry.key === test.key)?.count || 0, runs: scope.totalRuns };
    });
    const failing = test.byEnv.filter((entry) => entry.count > 0);
    const others = test.byEnv.filter((entry) => entry.count === 0);
    test.envOnly = envs.length > 1 && failing.length === 1 && others.every((entry) => entry.runs >= MIN_ENV_RUNS) ? failing[0].env : null;
  }
}

/**
 * The scope the dashboard leads with: the configured default environment, whose results matter most while other
 * environments may be unstable during development. `all` when there is one environment, or the default has no runs.
 */
function primaryScopeOf(scopes, envs, defaultEnv) {
  return envs.length > 1 && scopes[defaultEnv] ? defaultEnv : 'all';
}

function buildCi(runs, suppressionSources, links, today, defaultEnv = '') {
  const envs = [...new Set(runs.map((run) => String(run.env || '').toLowerCase()).filter(Boolean))].toSorted((a, b) => a.localeCompare(b));
  const scopes = { all: analyzeScope(runs, suppressionSources, links, today) };
  if (envs.length > 1) {
    for (const env of envs)
      scopes[env] = analyzeScope(
        runs.filter((run) => String(run.env || '').toLowerCase() === env),
        suppressionSources,
        links,
        today,
      );
  }
  const runRules = new Map(suppressionSources.excludedRuns.map((rule) => [rule.commit, rule]));
  const suppressedKeys = new Set(scopes.all.tests.filter((test) => test.suppressedBy).map((test) => test.key));
  const novelty = insights.newFailuresByRun(runs);
  addEnvironmentBreakdown(scopes.all.tests, envs, scopes);
  return {
    envs,
    defaultEnv: defaultEnv || null,
    // True when a default environment is configured but has no CI runs: the dashboard then leads with all of them.
    defaultEnvMissing: Boolean(defaultEnv) && envs.length > 0 && !envs.includes(defaultEnv),
    primaryScope: primaryScopeOf(scopes, envs, defaultEnv),
    environments: environmentSummaries(envs, scopes, runs, defaultEnv),
    branches: [...new Set(runs.map((run) => run.branch).filter(Boolean))].toSorted((a, b) => a.localeCompare(b)),
    mainBranch: flaky.MAIN_BRANCH,
    runs: runs.map((run) => describeRun(run, links, runRules.get(run.commit), suppressedKeys, novelty.get(run.runId))).toReversed(),
    scopes,
    excludedRuns: suppressionSources.excludedRuns.map((rule, index) => ({ index, ...rule, buildUrl: links.build(rule.buildId) })),
  };
}

// ---------------------------------------------------------------------------
// Latest local run
// ---------------------------------------------------------------------------

/** Failures of the latest local run, each with its CI history, so a local failure can be told from a known flaky one. */
function buildLocal(signoff, ciTests) {
  if (!signoff) return { available: false, howTo: LOCAL_RUN, reportCount: 0, coverage: null, specs: [], failures: [] };
  const byKey = new Map(ciTests.map((test) => [test.key, test]));
  return {
    available: signoff.reportCount > 0,
    howTo: LOCAL_RUN,
    reportCount: signoff.reportCount,
    meta: signoff.meta,
    coverage: signoff.coverage,
    specs: signoff.specs.map((spec) => ({ file: spec.file, status: spec.status, priority: spec.priority, counts: spec.counts })),
    failures: signoff.failures.map((failure) => {
      const key = flaky.failureKey({ file: failure.file, context: failure.path, it: failure.title });
      const ci = byKey.get(key);
      return {
        ...failure,
        key,
        ci: ci ? { count: ci.count, rate: ci.rate, classification: ci.classification, lastFailed: ci.lastFailed, suppressedBy: ci.suppressedBy, timeline: ci.timeline } : null,
      };
    }),
  };
}

/**
 * When the dashboard is built in the CI job that ran the tests, its local results are that run's results. Mark the
 * run and point each of its failures at the local failure with the same key, so the CI runs tab can show the
 * screenshots embedded once in `local.failures`. Returns the run's ids, or null when the run is not in the history.
 */
function linkCurrentRun(ci, local, buildId) {
  const run = buildId && local.available ? ci.runs.find((entry) => entry.buildId === buildId) : null;
  if (!run) return null;
  const localKeys = new Set(local.failures.filter((failure) => failure.screenshots.length).map((failure) => failure.key));
  run.current = true;
  for (const failure of run.failures) failure.screenshotsOf = localKeys.has(failure.key) ? failure.key : null;
  return { runId: run.runId, buildId: run.buildId };
}

/** The build id collect-test-results.js records for this GitHub Actions run, or null outside one. */
function currentBuildId(env = process.env) {
  return env.GITHUB_RUN_ID ? `${env.GITHUB_RUN_ID}-${env.GITHUB_RUN_ATTEMPT || '1'}` : null;
}

// ---------------------------------------------------------------------------
// Coverage and plan
// ---------------------------------------------------------------------------

function buildCoverage(results) {
  return results.map((result) => ({
    type: result.type,
    name: result.name,
    summary: result.summary,
    components: Object.entries(result.coverageByComponent).map(([name, stats]) => ({ name, ...stats })),
    missing: result.gaps.missing,
    extra: result.gaps.extra,
    skippedOnly: result.gaps.skippedOnly,
    inconsistencies: result.inconsistencies,
    parseErrors: result.parseErrors.map((error) => ({ file: path.relative(WORKSPACE, error.filePath), message: error.message })),
  }));
}

const priorityOf = (req) => (PRIORITY_RANK[req?.p] ? req.p : DEFAULT_PRIORITY);
const highestPriority = (priorities) => priorities.toSorted((a, b) => PRIORITY_RANK[a] - PRIORITY_RANK[b])[0];
const addedDate = (item) => item.added?.date || '9999';

/** The earliest-added reference among the given bug ids, or null. */
function earliestReference(ids, references) {
  return (
    ids
      .map((id) => (references[id] ? { id, ...references[id] } : null))
      .filter(Boolean)
      .toSorted((a, b) => a.date.localeCompare(b.date))[0] || null
  );
}

/**
 * Work items, most urgent first: failing tests that need action, suppressions to review, structure paths with no
 * test, checks written but skipped, and open bugs.
 *
 * An open bug takes the highest `req()` priority of the blocks that reference it, and its severity only when no spec
 * references it. Within one priority and kind, the item whose bug reference was added to the code first comes first.
 */
// Suppression statuses that need a decision: the plan priority and what to do.
const SUPPRESSION_PLAN = {
  invalid: ['P1', (rule) => `missing until date: it masks nothing until one is set (${rule.ticket})`],
  lapsed: ['P1', (rule) => `failed again after its expiry ${rule.expiresAt} (${rule.ticket})`],
  'over-cap': ['P1', (rule) => `over the 25% fail-rate cap: fix or skip the test (${rule.ticket})`],
  expired: ['P2', (rule) => `expired ${rule.expiresAt}; remove or extend (${rule.ticket})`],
};

/** How many checks reference a bug, and whether some are skipped: `2 check(s) reference it, some skipped`. */
function referenceCount(checks) {
  const skipped = checks.some((check) => check.skipped) ? ', some skipped' : '';
  return `${checks.length} check(s) reference it${skipped}`;
}

/** Failing tests that need action, and suppressions that need a decision: test-suite health comes first. */
function healthItems(scope) {
  // A suppressed test over the cap is planned once, as its suppression.
  const failing = scope.tests
    .filter((entry) => entry.actionable && !entry.suppressedBy)
    .map((test) => ({ kind: 'failing', priority: 'P1', title: test.it, file: test.file, detail: `${test.streak} failing run(s) in a row; ${test.count}/${scope.totalRuns} runs failed`, bugs: [] }));
  const suppressions = scope.suppressions
    .filter((entry) => SUPPRESSION_PLAN[entry.status])
    .map((rule) => {
      const [priority, detail] = SUPPRESSION_PLAN[rule.status];
      return { kind: 'suppression', priority, title: rule.it, file: rule.file, detail: detail(rule), bugs: [] };
    });
  return [...failing, ...suppressions];
}

/** Structure paths no active test covers, and checks written but skipped. */
function testWorkItems(coverage, staticChecks, references) {
  const missing = coverage.flatMap((result) => result.missing.map((missingPath) => ({ kind: 'missing', priority: 'P2', title: missingPath, file: '', detail: `${result.name}: no active test covers this path`, bugs: [] })));
  const skipped = staticChecks
    .filter((entry) => entry.skipped)
    .map((check) => ({
      kind: 'skipped',
      priority: priorityOf(check.req),
      title: check.title,
      file: check.file,
      detail: check.req.note || 'Skipped, and no req() note says why',
      bugs: check.req.bugs || [],
      path: check.path,
      added: earliestReference(check.req.bugs || [], references),
    }));
  return [...missing, ...skipped];
}

/** One open bug-log entry: the highest priority of the blocks referencing it, else its severity. */
function loggedBugItem(bug, checks, references) {
  const severityPriority = SEVERITY_PRIORITY[String(bug.severity).toLowerCase()] || DEFAULT_PRIORITY;
  const blockPriority = checks.length ? highestPriority(checks.map((check) => priorityOf(check.req))) : null;
  const usage = checks.length ? `${referenceCount(checks)}; block priority ${blockPriority}` : 'no check references it; priority from severity';
  return {
    kind: 'bug',
    priority: blockPriority || severityPriority,
    title: `${bug.id}: ${bug.description || ''}`,
    file: '',
    files: [...new Set(checks.map((check) => check.file))],
    detail: [[bug.module, bug.submodule].filter(Boolean).join(' / '), usage, bug.severity ? `severity ${bug.severity}` : ''].filter(Boolean).join('; '),
    bugs: [bug.id],
    added: earliestReference([bug.id], references),
  };
}

/** Open bugs: bug-log entries, and tracker tickets, which are open while a spec references them. */
function bugItems(bugs, staticChecks, references) {
  const linked = new Map();
  for (const check of staticChecks) for (const id of check.req.bugs || []) linked.set(id, [...(linked.get(id) || []), check]);
  const logged = bugs.filter((entry) => OPEN_BUG.test(entry.status || '')).map((bug) => loggedBugItem(bug, linked.get(bug.id) || [], references));
  const tickets = trackerTickets(staticChecks).map((ticket) => {
    const blockPriority = highestPriority(ticket.checks.map((check) => priorityOf(check.req)));
    return {
      kind: 'bug',
      priority: blockPriority,
      title: ticket.label,
      file: '',
      files: [...new Set(ticket.checks.map((check) => check.file))],
      detail: `tracker ticket; ${referenceCount(ticket.checks)}; block priority ${blockPriority}`,
      bugs: [ticket.url],
      added: earliestReference([ticket.url], references),
    };
  });
  return [...logged, ...tickets];
}

function buildPlan({ staticChecks, coverage, bugs, scope, references = {} }) {
  const items = [...healthItems(scope), ...testWorkItems(coverage, staticChecks, references), ...bugItems(bugs, staticChecks, references)];
  return items.toSorted((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || PLAN_KIND_ORDER.indexOf(a.kind) - PLAN_KIND_ORDER.indexOf(b.kind) || addedDate(a).localeCompare(addedDate(b)));
}

/**
 * The plan grouped by spec file, the default view: one row per file with every item that touches it, so work on one
 * file is planned together and the files that need the most attention, or a refactoring, stand out.
 *
 * A file takes the highest priority of its items; files of one priority are ordered by their oldest bug reference, then
 * by the number of items. A bug referenced from several files is listed under each. Paths with no test yet are grouped
 * under their structure component, since no spec file exists for them.
 */
function planByFile(items) {
  const groups = new Map();
  const add = (key, label, file, item) => {
    const group = groups.get(key) || { key, label, file, items: [] };
    group.items.push(item);
    groups.set(key, group);
  };
  for (const item of items) {
    const files = item.files?.length ? item.files : [item.file].filter(Boolean);
    if (files.length) files.forEach((file) => add(file, file, file, item));
    else if (item.kind === 'missing') add(`missing:${item.detail.split(':')[0]}`, `No spec yet: ${item.detail.split(':')[0]}`, '', item);
    else add('unlinked', 'Not linked to a spec', '', item);
  }
  return [...groups.values()]
    .map((group) => {
      const counts = Object.fromEntries(PLAN_KIND_ORDER.map((kind) => [kind, group.items.filter((item) => item.kind === kind).length]).filter(([, count]) => count));
      return {
        ...group,
        priority: highestPriority(group.items.map((item) => item.priority)),
        added:
          group.items
            .map((item) => item.added)
            .filter(Boolean)
            .toSorted((a, b) => a.date.localeCompare(b.date))[0] || null,
        counts,
      };
    })
    .toSorted((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || addedDate(a).localeCompare(addedDate(b)) || b.items.length - a.items.length || a.label.localeCompare(b.label));
}

/** Static checks of every spec, flattened, with their effective `req` merged over enclosing blocks. */
function flattenStaticChecks(staticSpecs, effectiveReq) {
  return [...staticSpecs].flatMap(([file, checks]) => checks.map((check) => ({ file, path: check.path, title: check.title, skipped: check.staticSkipped, req: effectiveReq(check) })));
}

/** Tracker tickets the specs reference, with where and how: the Bug log tab's main list. */
function trackerSummary(staticChecks, references) {
  return trackerTickets(staticChecks).map((ticket) => ({
    url: ticket.url,
    label: ticket.label,
    priority: highestPriority(ticket.checks.map((check) => priorityOf(check.req))),
    files: [...new Set(ticket.checks.map((check) => check.file))],
    checks: ticket.checks.length,
    skipped: ticket.checks.filter((check) => check.skipped).length,
    suppressed: ticket.checks.filter((check) => check.req.suppressed).length,
    added: references[ticket.url] || null,
  }));
}

function bugsSummary(bugs, staticChecks) {
  const referenced = new Set(staticChecks.flatMap((check) => check.req.bugs || []));
  return bugs.map((bug) => ({ id: bug.id, module: bug.module, submodule: bug.submodule, severity: bug.severity, status: bug.status, description: bug.description, referenced: referenced.has(bug.id) }));
}

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

/** The ticket link template if it is an https URL with an `{id}` placeholder; anything else turns ticket links off. */
function ticketTemplate(value) {
  const template = String(value || '').trim();
  return /^https:\/\/\S+$/.test(template) && template.includes('{id}') ? template : null;
}

/**
 * Pure assembly of the dashboard model from already-read input.
 * @param {object} input
 * @param {Array<object>} input.runs Ledger runs, oldest first.
 * @param {{ message: string, code: string }|null} input.ledgerError Why the ledger could not be read, if it could not.
 * @param {object} input.suppressionSources `{ suppressions, excludedRuns }`: the specs' suppressions and the excluded
 *   runs of excluded-runs.json.
 * @param {object|null} input.signoff The sign-off report model, for the latest local run.
 * @param {Array<object>} input.coverageResults `analyzeTestType()` results.
 * @param {Map<string, Array<object>>} input.staticSpecs `parseStaticSpecs()` result.
 * @param {Function} input.effectiveReq The sign-off report's `effectiveReq()`.
 * @param {Array<object>} input.bugs Parsed bug log.
 * @param {object} input.project `{ name, repository, branch, commit }`.
 * @param {string} input.generatedAt ISO timestamp.
 * @param {string} input.today ISO date used for suppression expiry.
 * @param {{ refs: object, error: string|null }} [input.references] Bug id → where and when it was added (references.js).
 * @param {{ projects?: Array<object>, ticketUrl?: string, defaultEnv?: string, planGroupBy?: 'file'|'item' }} [input.config] scripts/dashboard/config.json.
 * @param {string|null} [input.currentBuildId] The CI build whose results are the local results (see currentBuildId).
 * @param {Array<object>} [input.localRuns] Saved local runs, newest first (local-runs-lib.js `listLocalRuns`).
 * @param {object|null} [input.localRun] The saved run the local results come from; null for the results in place.
 */
function assembleModel(input) {
  const sources = { ...input, suppressionSources: { suppressions: [], excludedRuns: [], ...input.suppressionSources } };
  const links = linkBuilder(sources.project.repository);
  const defaultEnv = String(sources.config?.defaultEnv || '')
    .trim()
    .toLowerCase();
  const ci = buildCi(sources.runs, sources.suppressionSources, links, sources.today, defaultEnv);
  const primary = ci.scopes[ci.primaryScope];
  const staticChecks = flattenStaticChecks(sources.staticSpecs, sources.effectiveReq);
  const coverage = buildCoverage(sources.coverageResults);
  const references = sources.references || { refs: {}, error: null };
  const local = buildLocal(sources.signoff, primary.tests);
  const plan = buildPlan({ staticChecks, coverage, bugs: sources.bugs, scope: primary, references: references.refs });
  local.ciRun = linkCurrentRun(ci, local, sources.currentBuildId || null);
  local.run = sources.localRun || null;
  local.runs = sources.localRuns || [];
  return {
    generatedAt: sources.generatedAt,
    project: { ...sources.project, resultsBranch: RESULTS_BRANCH },
    config: { ticketUrl: ticketTemplate(sources.config?.ticketUrl), defaultEnv: defaultEnv || null, planGroupBy: sources.config?.planGroupBy === 'item' ? 'item' : 'file' },
    references: { error: references.error },
    ledger: { runs: sources.runs.length, error: sources.ledgerError },
    ci,
    local,
    coverage,
    bugs: bugsSummary(sources.bugs, staticChecks),
    trackerBugs: trackerSummary(staticChecks, references.refs),
    // The checks of `npm run check:references`, shown here too in case CI skipped them.
    referenceProblems: referenceProblems({ bugs: sources.bugs, checks: staticChecks, suppressions: sources.suppressionSources.suppressions || [] }),
    plan,
    planByFile: planByFile(plan),
  };
}

function readJson(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

/** scripts/dashboard/config.json; DASHBOARD_TICKET_URL and DASHBOARD_DEFAULT_ENV take precedence over its keys. */
function loadConfig() {
  const file = readJson(CONFIG_PATH, {});
  return { ...file, projects: Array.isArray(file.projects) ? file.projects : [], ticketUrl: process.env.DASHBOARD_TICKET_URL || file.ticketUrl || '', defaultEnv: process.env.DASHBOARD_DEFAULT_ENV || file.defaultEnv || '' };
}

/** This checkout: its package name, GitHub repository (`owner/repo`, when the remote is GitHub), branch and commit. */
function localProject() {
  const pkg = readJson(path.join(WORKSPACE, 'package.json'), {});
  return {
    name: pkg.name || path.basename(WORKSPACE),
    repository: parseGitHubRemote(gitValue(['config', '--get', 'remote.origin.url'])),
    branch: gitValue(['rev-parse', '--abbrev-ref', 'HEAD']),
    commit: gitValue(['rev-parse', '--short', 'HEAD']),
  };
}

/** Where and when each bug id referenced by a spec was added. */
function loadReferences(staticSpecs, effectiveReq, today) {
  const checks = flattenStaticChecks(staticSpecs, effectiveReq);
  const ids = [...new Set(checks.flatMap((check) => check.req.bugs || []))];
  const { refs, error } = referenceDates({ files: [...staticSpecs.keys()], ids, cwd: WORKSPACE, today });
  return { refs: Object.fromEntries(refs), error };
}

/** Run `read`, returning its result, or `fallback` with the error logged, so one broken source does not blank the page. */
function attempt(label, read, fallback) {
  try {
    return read();
  } catch (error) {
    console.warn(`  WARNING: ${label}: ${error.message}`);
    return fallback;
  }
}

/** Log lines from the reused report modules (warnings about missing reports) are kept off the dashboard's output. */
function quietly(read) {
  const { log, warn } = console;
  console.log = () => {};
  console.warn = () => {};
  try {
    return read();
  } finally {
    console.log = log;
    console.warn = warn;
  }
}

/**
 * Read every source and assemble the model.
 * @param {{ runs?: Array<object>, ledgerError?: object|null, excludedRunsPath?: string }} [options] Pass `runs` to reuse an
 *   already-read ledger (the server caches it between requests).
 */
/** The saved run to show: the requested one, else the newest; null when none is saved, to show the results in place. */
function pickLocalRun(saved, localRunId) {
  if (localRunId) {
    const run = saved.find((entry) => entry.id === localRunId);
    if (!run) throw Object.assign(new Error(`No saved local run ${localRunId}.`), { code: 'not-found' });
    return run;
  }
  return saved[0] || null;
}

function buildDashboardModel({ runs, ledgerError = null, excludedRunsPath = EXCLUDED_RUNS_PATH, localRunId = null } = {}) {
  // Loaded lazily: these modules parse every spec when called and are not needed to build a model from fixtures.
  const coverageGaps = require('../analyze-coverage-gaps');
  const signoff = require('../generate-signoff-report');
  const staticSpecs = attempt('spec parsing', () => quietly(() => signoff.parseStaticSpecs()), new Map());
  const today = todayIso();
  const saved = attempt('saved local runs', () => localRuns.listLocalRuns(), []);
  const localRun = pickLocalRun(saved, localRunId);
  return assembleModel({
    runs: runs || [],
    ledgerError,
    suppressionSources: { ...loadExcludedRunsFile(excludedRunsPath), suppressions: suppressionsFromSpecs(staticSpecs, signoff.effectiveReq) },
    signoff: attempt('local run', () => quietly(() => signoff.buildModel(localRun ? { ...localRuns.runSources(localRun.id), run: localRun } : {})), null),
    localRuns: saved,
    localRun,
    coverageResults: attempt(
      'coverage',
      () =>
        quietly(() =>
          Object.entries(coverageGaps.CONFIG)
            .map(([type, config]) => coverageGaps.analyzeTestType(type, config))
            .filter(Boolean),
        ),
      [],
    ),
    staticSpecs,
    effectiveReq: signoff.effectiveReq,
    references: attempt('bug reference dates', () => loadReferences(staticSpecs, signoff.effectiveReq, today), { refs: {}, error: 'The dates when bug references were added could not be read.' }),
    config: loadConfig(),
    currentBuildId: currentBuildId(),
    bugs: readJson(BUG_LOG_PATH, []),
    project: localProject(),
    generatedAt: new Date().toISOString(),
    today,
  });
}

/** Read the ledger, returning the error instead of throwing, so the dashboard still opens without CI history. */
function loadRuns({ fetch = true } = {}) {
  try {
    return { runs: readLedger({ cwd: WORKSPACE, fetch, allowEmpty: true }), ledgerError: null };
  } catch (error) {
    return { runs: [], ledgerError: { code: error.code || 'error', message: error.message } };
  }
}

module.exports = { assembleModel, buildDashboardModel, planByFile, loadConfig, loadRuns, localProject, parseGitHubRemote, linkBuilder, ticketTemplate, currentBuildId, LOCAL_RUN, WORKSPACE };
