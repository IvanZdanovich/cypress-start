const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const { parseLedger } = require('../ledger-lib');
const lib = require('../flaky-suppressions-lib');
const { assembleModel, planByFile, parseGitHubRemote, linkBuilder, ticketTemplate, currentBuildId } = require('../dashboard/model');
const insights = require('../dashboard/insights');
const { firstAdded, idPattern } = require('../dashboard/references');
const { renderSummary } = require('../dashboard/summary');
const { md } = require('../dashboard/markdown');
const { actions, ActionError } = require('../dashboard/actions');
const { createHandler } = require('../dashboard/server');
const { embedJson, renderPage } = require('../dashboard/page');

const SPEC = 'cypress/integration/ui/cart-page.ui.spec.js';
const CONTEXT = ['CartPage: Given user on Cart page', 'CartPage.STANDARD: When user visits the page'];
const failure = (it, error = 'AssertionError: boom') => ({ file: SPEC, context: CONTEXT, it, duration: 100, error });
const KEY = (it) => `${SPEC}::${CONTEXT.join(' > ')}::${it}`;

/** Ten runs, oldest first: "Flaky" fails in 3 scattered runs, "Broken" fails in the last 4, "Old" once long ago. */
function fixtureRuns() {
  return Array.from({ length: 10 }, (_, index) => {
    const failures = [];
    if ([1, 4, 7].includes(index)) failures.push(failure('CartPage.STANDARD: Then Flaky'));
    if (index >= 6) failures.push(failure('CartPage.STANDARD: Then Broken'));
    if (index === 0) failures.push(failure('CartPage.STANDARD: Then Old'));
    return {
      runId: `${1000 + index}-1`,
      timestamp: `2026-11-${String(10 + index).padStart(2, '0')}T02:00:00.000Z`,
      branch: index === 5 ? 'feature/x' : 'main',
      commit: `c${index}`,
      buildId: `${1000 + index}-1`,
      env: 'dev',
      specFiles: 6,
      stats: { total: 20, passed: 20 - failures.length, failed: failures.length, pending: 0, duration: 1000 },
      failures,
    };
  });
}

// The model takes the specs' suppressions and the excluded runs of excluded-runs.json as one object.
const emptyFile = () => ({ suppressions: [], ...lib.emptyExcludedRunsFile() });

function model({ runs = fixtureRuns(), suppressionSources = emptyFile(), staticSpecs = new Map(), bugs = [], coverageResults = [], signoff = null, references, config, buildId = null } = {}) {
  return assembleModel({
    currentBuildId: buildId,
    references,
    config,
    runs,
    ledgerError: null,
    suppressionSources,
    signoff,
    coverageResults,
    staticSpecs,
    effectiveReq: (check) => check.req || {},
    bugs,
    project: { name: 'demo', repository: 'owner/demo', branch: 'main', commit: 'abc1234' },
    generatedAt: '2026-11-20T00:00:00.000Z',
    today: '2026-11-20',
  });
}

describe('ledger-lib', () => {
  test('parseLedger keeps valid lines and skips blank and malformed ones', () => {
    assert.deepEqual(parseLedger('{"runId":"a"}\n\nnot json\n{"runId":"b"}\n'), [{ runId: 'a' }, { runId: 'b' }]);
  });
});

describe('flaky-suppressions-lib', () => {
  test('parseBugIds accepts bug-log ids and URLs and rejects anything else', () => {
    assert.deepEqual(lib.parseBugIds('BUG-CART-001, https://jira.example.com/browse/A-1'), ['BUG-CART-001', 'https://jira.example.com/browse/A-1']);
    assert.deepEqual(lib.parseBugIds(''), []);
    assert.throws(() => lib.parseBugIds('BUG-1'), /Not a bug id/);
  });

  test('expiryFromDays adds days and returns null for an empty value', () => {
    assert.equal(lib.expiryFromDays('2026-12-25', '14'), '2027-01-08');
    assert.equal(lib.expiryFromDays('2026-12-25', ''), null);
  });

  test('addExcludedRuns skips unknown and already suppressed commits', () => {
    const file = { ...emptyFile(), excludedRuns: [{ commit: 'c1', reason: 'r', ticket: 't' }] };
    const result = lib.addExcludedRuns(file, [{ commit: 'c1' }, { commit: 'unknown' }, { commit: 'c2', timestamp: '2026-11-11T00:00:00Z' }], { ticket: 'OPS-1', reason: 'outage', today: '2026-11-20' });
    assert.deepEqual(
      result.added.map((entry) => entry.commit),
      ['c2'],
    );
    assert.equal(result.skipped.length, 2);
    assert.equal(file.excludedRuns.length, 1, 'the input file is not changed');
  });
});

describe('dashboard model', () => {
  test('classifies failing tests, flags the current regression and keeps a run timeline', () => {
    const tests = new Map(model().ci.scopes.all.tests.map((entry) => [entry.it, entry]));
    const broken = tests.get('CartPage.STANDARD: Then Broken');
    assert.equal(broken.classification, 'flaky', '4 of 10 runs');
    assert.equal(broken.streak, 4);
    assert.equal(broken.actionable, true);
    assert.equal(broken.timeline, '0000001111');
    assert.equal(tests.get('CartPage.STANDARD: Then Flaky').actionable, true, '3 of 10 runs is over the 25% cap');
    assert.equal(tests.get('CartPage.STANDARD: Then Flaky').overCap, true);
    assert.equal(tests.get('CartPage.STANDARD: Then Old').actionable, false, 'no streak and 10% of runs');
    assert.equal(tests.get('CartPage.STANDARD: Then Old').classification, 'flaky', '1 of 10 runs is the 10% boundary');
    assert.equal(model().ci.scopes.all.tests[0].it, 'CartPage.STANDARD: Then Broken', 'actionable tests come first');
  });

  test('lists CI runs newest first with GitHub build and commit links', () => {
    const [newest] = model().ci.runs;
    assert.equal(newest.commit, 'c9');
    assert.equal(newest.buildUrl, 'https://github.com/owner/demo/actions/runs/1009/attempts/1');
    assert.equal(newest.commitUrl, 'https://github.com/owner/demo/commit/c9');
  });

  test('gives each test suppression its live status', () => {
    const suppressionSources = {
      ...emptyFile(),
      suppressions: [
        { file: SPEC, it: 'CartPage.STANDARD: Then Old', reason: 'r', ticket: 'ACTIVE', expiresAt: '2026-12-31' },
        { file: SPEC, it: 'CartPage.STANDARD: Then Old', reason: 'r', ticket: 'EXPIRED', expiresAt: '2026-11-15' },
        { file: SPEC, it: 'CartPage.STANDARD: Then Broken', reason: 'r', ticket: 'LAPSED', expiresAt: '2026-11-16' },
        { file: SPEC, it: 'CartPage.STANDARD: Then Flaky', reason: 'r', ticket: 'OVER-CAP', expiresAt: '2026-12-31' },
        { file: SPEC, it: 'CartPage.STANDARD: Then Gone', reason: 'r', ticket: 'NONE', expiresAt: '2026-12-31' },
        { file: SPEC, it: 'CartPage.STANDARD: Then Gone', reason: 'r', ticket: 'UNDATED' },
      ],
    };
    const statuses = Object.fromEntries(model({ suppressionSources }).ci.scopes.all.suppressions.map((rule) => [rule.ticket, rule.status]));
    assert.deepEqual(statuses, { ACTIVE: 'active', EXPIRED: 'expired', LAPSED: 'lapsed', 'OVER-CAP': 'over-cap', NONE: 'no-failures', UNDATED: 'invalid' });
  });

  test('a lapsed or undated suppression no longer hides the test, an active one does', () => {
    const suppressionSources = {
      ...emptyFile(),
      suppressions: [
        { file: SPEC, it: 'CartPage.STANDARD: Then Old', reason: 'r', ticket: 'ACTIVE', expiresAt: '2026-12-31' },
        { file: SPEC, it: 'CartPage.STANDARD: Then Broken', reason: 'r', ticket: 'LAPSED', expiresAt: '2026-11-16' },
        { file: SPEC, it: 'CartPage.STANDARD: Then Flaky', reason: 'r', ticket: 'UNDATED' },
      ],
    };
    const result = model({ suppressionSources });
    const tests = new Map(result.ci.scopes.all.tests.map((entry) => [entry.it, entry]));
    assert.equal(tests.get('CartPage.STANDARD: Then Old').suppressedBy.ticket, 'ACTIVE');
    assert.equal(tests.get('CartPage.STANDARD: Then Broken').suppressedBy, null);
    assert.equal(tests.get('CartPage.STANDARD: Then Broken').actionable, true);
    assert.equal(tests.get('CartPage.STANDARD: Then Flaky').suppressedBy, null, 'a suppression without until masks nothing');
    const suppressionPlan = result.plan.filter((item) => item.kind === 'suppression').map((item) => [item.priority, item.detail]);
    assert.deepEqual(suppressionPlan, [
      ['P1', 'failed again after its expiry 2026-11-16 (LAPSED)'],
      ['P1', 'missing until date: it masks nothing until one is set (UNDATED)'],
    ]);
  });

  test('a suppressed test over the 25% cap stays in Need action but leaves the flaky rate excl. suppressed', () => {
    const suppressionSources = { ...emptyFile(), suppressions: [{ file: SPEC, it: 'CartPage.STANDARD: Then Flaky', reason: 'r', ticket: 'BUG-CART-001', expiresAt: '2026-12-31' }] };
    const unsuppressed = model().ci.scopes.all;
    const result = model({ suppressionSources });
    const scope = result.ci.scopes.all;
    const flakyTest = scope.tests.find((entry) => entry.it === 'CartPage.STANDARD: Then Flaky');
    assert.equal(flakyTest.suppressedBy.ticket, 'BUG-CART-001');
    assert.equal(flakyTest.actionable, true);
    assert.ok(Number(scope.stats.all.flakyResultRate) < Number(unsuppressed.stats.all.flakyResultRate), 'excl. suppressed drops');
    assert.equal(scope.stats.all.flakyResultRateAll, unsuppressed.stats.all.flakyResultRateAll, 'incl. suppressed keeps it');
    const items = result.plan.filter((item) => item.title === 'CartPage.STANDARD: Then Flaky');
    assert.deepEqual(
      items.map((item) => [item.priority, item.kind, item.detail]),
      [['P1', 'suppression', 'over the 25% fail-rate cap: fix or skip the test (BUG-CART-001)']],
      'planned once, as its suppression',
    );
  });

  test('a excluded run drops the run from the analysis and marks it in the run list', () => {
    const suppressionSources = { ...emptyFile(), excludedRuns: [{ commit: 'c9', reason: 'outage', ticket: 'OPS-1' }] };
    const result = model({ suppressionSources });
    assert.equal(result.ci.scopes.all.totalRuns, 9);
    assert.equal(result.ci.scopes.all.excludedRuns, 1);
    assert.equal(result.ci.runs[0].suppression.ticket, 'OPS-1');
  });

  test('joins a local failure to its CI history by file, context and title', () => {
    const signoff = {
      reportCount: 1,
      meta: [],
      coverage: { checks: 2, passed: 1, failed: 1, skipped: 0, notExecuted: 0 },
      specs: [],
      failures: [
        { file: SPEC, path: CONTEXT, title: 'CartPage.STANDARD: Then Broken', message: 'x', refs: [], bugs: [], screenshots: [] },
        { file: SPEC, path: CONTEXT, title: 'CartPage.STANDARD: Then New', message: 'y', refs: [], bugs: [], screenshots: [] },
      ],
    };
    const [known, fresh] = model({ signoff }).local.failures;
    assert.equal(known.ci.count, 4);
    assert.equal(fresh.ci, null);
  });

  test('plans by priority, an open bug taking the priority of the blocks that reference it', () => {
    const staticSpecs = new Map([[SPEC, [{ path: CONTEXT, title: 'CartPage.STANDARD: Then Later', staticSkipped: true, req: { p: 'P3', bugs: ['BUG-1'] } }]]]);
    const coverageResults = [{ type: 'integration-ui', name: 'Integration UI', summary: {}, coverageByComponent: {}, gaps: { missing: ['CartPage.Footer'], extra: [], skippedOnly: [] }, inconsistencies: [], parseErrors: [] }];
    const bugs = [
      { id: 'BUG-1', severity: 'High', status: 'Open', module: 'Cart', description: 'd' },
      { id: 'BUG-2', severity: 'Low', status: 'Closed', description: 'closed' },
    ];
    const plan = model({ staticSpecs, coverageResults, bugs }).plan;
    // BUG-1 is High severity, but the only block that references it is P3.
    assert.deepEqual(
      plan.map((item) => [item.priority, item.kind]),
      [
        ['P1', 'failing'],
        ['P1', 'failing'],
        ['P2', 'missing'],
        ['P3', 'skipped'],
        ['P3', 'bug'],
      ],
    );
    assert.equal(plan[4].detail, 'Cart; 1 check(s) reference it, some skipped; block priority P3; severity High');
  });

  test('parseGitHubRemote reads SSH and HTTPS remotes and ignores other hosts', () => {
    assert.equal(parseGitHubRemote('git@github.com:owner/repo.git'), 'owner/repo');
    assert.equal(parseGitHubRemote('https://github.com/owner/repo'), 'owner/repo');
    assert.equal(parseGitHubRemote('https://github.com/owner/repo.git/'), 'owner/repo');
    assert.equal(parseGitHubRemote('https://github.com/owner'), null);
    assert.equal(parseGitHubRemote('https://github.com/owner/repo/tree/main'), null);
    assert.equal(parseGitHubRemote('https://dev.azure.com/org/project/_git/repo'), null);
    assert.equal(parseGitHubRemote(`https://github.com/${'/'.repeat(50000)}x`), null, 'a long path is split, not backtracked');
    assert.equal(linkBuilder(null).build('1-1'), null);
  });
});

describe('dashboard actions', () => {
  const context = { runs: fixtureRuns(), today: '2026-11-20' };

  /** Spec edits recorded instead of written, with one current suppression of test "A". */
  function fakeSpecs() {
    const calls = [];
    const current = [{ file: SPEC, context: CONTEXT.join(' > '), it: 'A', bugs: ['BUG-CART-001'], ticket: 'BUG-CART-001', reason: 'r' }];
    return {
      calls,
      current: () => current,
      suppress: (failures, details) => (calls.push(['suppress', failures.map((entry) => entry.it), details]), [SPEC]),
      unsuppress: (rules) => (calls.push(['unsuppress', rules.map((rule) => rule.it)]), [SPEC]),
      extend: (rules, until) => (calls.push(['extend', rules.map((rule) => rule.it), until]), [SPEC]),
    };
  }

  test('suppressTests edits the spec of each picked failure with the bug ids, reason and expiry', () => {
    const specs = fakeSpecs();
    const result = actions.suppressTests(emptyFile(), { keys: [KEY('CartPage.STANDARD: Then Old')], bugs: 'BUG-CART-001', reason: 'Known', days: 14 }, { ...context, specs });
    assert.deepEqual(result.changed, [SPEC]);
    assert.deepEqual(specs.calls, [['suppress', ['CartPage.STANDARD: Then Old'], { bugs: ['BUG-CART-001'], reason: 'Known', expiresAt: '2026-12-04', today: '2026-11-20' }]]);
  });

  test('suppressTests refuses an invalid bug id, an unknown failure, and a missing or invalid expiry', () => {
    const specs = fakeSpecs();
    const old = KEY('CartPage.STANDARD: Then Old');
    assert.throws(() => actions.suppressTests(emptyFile(), { keys: [old], bugs: 'BUG-1', days: 7 }, { ...context, specs }), { status: 409 });
    assert.throws(() => actions.suppressTests(emptyFile(), { keys: ['nope'], bugs: 'BUG-CART-001', days: 7 }, { ...context, specs }), { status: 404 });
    assert.throws(() => actions.suppressTests(emptyFile(), { keys: [old], bugs: 'BUG-CART-001', days: 0 }, { ...context, specs }), { status: 400 });
    assert.throws(() => actions.suppressTests(emptyFile(), { keys: [old], bugs: 'BUG-CART-001' }, { ...context, specs }), { status: 400, message: '"days" is required.' });
    assert.throws(() => actions.suppressTests(emptyFile(), { keys: [old], bugs: 'BUG-CART-001', days: '' }, { ...context, specs }), { status: 400 });
    assert.equal(specs.calls.length, 0);
  });

  test('suppressTests allows a test failing in exactly 25% of runs and refuses one above, in the selected environment', () => {
    const specs = fakeSpecs();
    // Eight runs, four per environment; "Then Edge" fails in two qa runs: 2/8 overall, 2/4 in qa.
    const runs = Array.from({ length: 8 }, (_, index) => ({ commit: `e${index}`, env: index < 4 ? 'qa' : 'dev', timestamp: `2026-11-1${index}T00:00:00Z`, failures: index < 2 ? [failure('CartPage.STANDARD: Then Edge')] : [] }));
    const body = (env) => ({ keys: [KEY('CartPage.STANDARD: Then Edge')], bugs: 'BUG-CART-001', days: 7, env });
    assert.deepEqual(actions.suppressTests(emptyFile(), body('all'), { runs, today: '2026-11-20', specs }).changed, [SPEC], '2/8 is exactly 25%');
    assert.throws(() => actions.suppressTests(emptyFile(), body('qa'), { runs, today: '2026-11-20', specs }), {
      status: 409,
      message: /"CartPage\.STANDARD: Then Edge" \(2\/4 qa runs, 50%\) failed in more than 25% of runs.*fix the test, or skip it/,
    });
    assert.throws(() => actions.suppressTests(emptyFile(), body('dev'), { runs, today: '2026-11-20', specs }), { status: 404, message: /No failure in the dev ledger runs/ });
    assert.throws(() => actions.suppressTests(emptyFile(), { keys: [KEY('CartPage.STANDARD: Then Broken')], bugs: 'BUG-CART-001', days: 7 }, { ...context, specs }), { status: 409, message: /4\/10 runs, 40%/ });
    assert.equal(specs.calls.length, 1);
  });

  test('unsuppressTests and extendSuppressions refuse a suppression the specs no longer have', () => {
    const specs = fakeSpecs();
    const entry = (it) => ({ file: SPEC, context: CONTEXT.join(' > '), it });
    assert.throws(
      () => actions.unsuppressTests(emptyFile(), { entries: [entry('B')] }, { specs }),
      (error) => error instanceof ActionError && error.status === 409,
    );
    actions.unsuppressTests(emptyFile(), { entries: [entry('A')] }, { specs });
    assert.equal(actions.extendSuppressions(emptyFile(), { entries: [entry('A')], days: 7 }, { ...context, specs }).message, '1 suppression(s) now expire 2026-11-27.');
    assert.deepEqual(specs.calls, [
      ['unsuppress', ['A']],
      ['extend', ['A'], '2026-11-27'],
    ]);
  });

  test('excludeRuns adds one entry per commit and restoreRuns restores it', () => {
    const { fileData } = actions.excludeRuns(emptyFile(), { commits: ['c9', 'c8'], ticket: 'OPS-1' }, context);
    assert.deepEqual(
      fileData.excludedRuns.map((entry) => [entry.commit, entry.reason]),
      [
        ['c8', 'CI environment outage — run not representative'],
        ['c9', 'CI environment outage — run not representative'],
      ],
    );
    assert.deepEqual(
      actions.restoreRuns(fileData, { commits: ['c9'] }).fileData.excludedRuns.map((entry) => entry.commit),
      ['c8'],
    );
  });
});

describe('dashboard page', () => {
  test('embedded JSON cannot close its script element', () => {
    assert.ok(!embedJson({ title: '</script><script>alert(1)</script>' }).includes('</script>'));
  });

  test('the static page embeds the model and the live page does not', () => {
    assert.match(renderPage({ mode: 'static', model: { a: 1 } }), /<script id="dashboard-data" type="application\/json">\{"a":1\}<\/script>/);
    assert.doesNotMatch(renderPage({ mode: 'live' }), /<script id="dashboard-data"/);
  });
});

describe('dashboard server', () => {
  /** Start the handler on a free port with a temporary suppressions file and a stub model. */
  async function startServer() {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-'));
    const excludedRunsPath = path.join(directory, 'excluded-runs.json');
    lib.saveExcludedRunsFile(emptyFile(), excludedRunsPath);
    let handler;
    const server = http.createServer((req, res) => handler(req, res));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const edits = [];
    const specs = { current: () => [], suppress: (failures, details) => (failures.forEach((entry) => edits.push([entry.it, details.bugs])), [SPEC]), unsuppress: () => [], extend: () => [] };
    handler = createHandler({ port, excludedRunsPath, specs, loadLedger: () => ({ runs: fixtureRuns(), ledgerError: null }), buildModel: () => ({ stub: true }) });
    const request = (method, pathname, { body, headers = {} } = {}) =>
      new Promise((resolve, reject) => {
        const req = http.request({ host: '127.0.0.1', port, method, path: pathname, headers: { Host: `127.0.0.1:${port}`, ...headers } }, (res) => {
          let text = '';
          res.on('data', (chunk) => (text += chunk));
          res.on('end', () => resolve({ status: res.statusCode, text }));
        });
        req.on('error', reject);
        if (body !== undefined) req.write(body);
        req.end();
      });
    const close = () => {
      server.close();
      fs.rmSync(directory, { recursive: true, force: true });
    };
    return { request, close, excludedRunsPath, port, edits };
  }

  test('reports the local results version for auto-refresh', async () => {
    const server = await startServer();
    try {
      const response = await server.request('GET', '/api/local-version');
      assert.equal(response.status, 200);
      assert.match(JSON.parse(response.text).version, /^\d+:\d+:\d+$/);
    } finally {
      server.close();
    }
  });

  test('refuses a foreign Host header and a non-JSON POST', async () => {
    const server = await startServer();
    try {
      assert.equal((await server.request('GET', '/api/model', { headers: { Host: 'attacker.example' } })).status, 403);
      assert.equal((await server.request('POST', '/api/suppressions', { body: 'keys=1', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })).status, 415);
      assert.equal((await server.request('GET', '/api/model')).status, 200);
    } finally {
      server.close();
    }
  });

  test('a suppress request edits the spec and an exclude request writes the suppressions file', async () => {
    const server = await startServer();
    try {
      const body = JSON.stringify({ keys: [KEY('CartPage.STANDARD: Then Old')], bugs: 'BUG-CART-009', days: 30, env: 'dev' });
      const response = await server.request('POST', '/api/suppressions', { body, headers: { 'Content-Type': 'application/json' } });
      assert.equal(response.status, 200, response.text);
      assert.match(JSON.parse(response.text).message, /Review and commit .*cart-page\.ui\.spec\.js/);
      assert.deepEqual(server.edits, [['CartPage.STANDARD: Then Old', ['BUG-CART-009']]]);
      const overCap = await server.request('POST', '/api/suppressions', { body: JSON.stringify({ keys: [KEY('CartPage.STANDARD: Then Broken')], bugs: 'BUG-CART-009', days: 30, env: 'dev' }), headers: { 'Content-Type': 'application/json' } });
      assert.equal(overCap.status, 409, 'a test failing in 4/10 dev runs is refused');
      const exclude = await server.request('POST', '/api/excluded-runs', { body: JSON.stringify({ commits: ['c9'], ticket: 'OPS-1' }), headers: { 'Content-Type': 'application/json' } });
      assert.equal(exclude.status, 200, exclude.text);
      assert.equal(lib.loadExcludedRunsFile(server.excludedRunsPath).excludedRuns[0].commit, 'c9');
      const invalid = await server.request('POST', '/api/suppressions', { body: '{', headers: { 'Content-Type': 'application/json' } });
      assert.equal(invalid.status, 400);
    } finally {
      server.close();
    }
  });
});

describe('dashboard insights', () => {
  test('errorSignature masks numbers, ids and URLs but keeps selectors', () => {
    const a = insights.errorSignature('AssertionError: Timed out retrying after 10000ms: Expected to find element: `[data-test="x"]`\n  at stack');
    const b = insights.errorSignature('AssertionError: Timed out retrying after 4000ms: Expected to find element: `[data-test="x"]`');
    assert.equal(a, b);
    assert.equal(a, 'AssertionError: Timed out retrying after Nms: Expected to find element: `[data-test="x"]`');
    assert.equal(insights.errorSignature('GET https://api.example.com/booking/12 failed for 3f2504e0-4f89-11d3-9a0c-0305e82c3301'), 'GET <url> failed for <uuid>');
    assert.equal(insights.errorSignature(''), 'No error message recorded');
  });

  test('errorGroups counts failures, tests, spec files and runs per signature', () => {
    const groups = insights.errorGroups(fixtureRuns());
    assert.equal(groups.length, 1);
    assert.deepEqual([groups[0].failures, groups[0].tests, groups[0].specs, groups[0].runs], [8, 3, 1, 7]);
  });

  test('outageHint flags one error across most failed spec files of a run', () => {
    const failures = ['a', 'b', 'c'].map((name) => ({ file: `${name}.spec.js`, context: [], it: name, error: `Error: connect ECONNREFUSED 10.0.0.${name.length}:443` }));
    assert.deepEqual(insights.outageHint({ failures }), { signature: 'Error: connect ECONNREFUSED N.N.N.N:N', specs: 3, failedSpecs: 3 });
    assert.equal(insights.outageHint({ failures: failures.slice(0, 2) }), null);
  });

  test('newFailuresByRun marks a failure new until the test has failed on main', () => {
    const runs = fixtureRuns();
    const novelty = insights.newFailuresByRun(runs);
    assert.deepEqual([...novelty.get(runs[6].runId).newKeys], [KEY('CartPage.STANDARD: Then Broken')]);
    assert.equal(novelty.get(runs[7].runId).newKeys.size, 0);
    assert.equal(novelty.get(runs[6].runId).baseline.runId, runs[3].runId);
  });

  test('retriedTests counts passes on a retry per test', () => {
    const runs = fixtureRuns().map((run, index) => ({
      ...run,
      retried: index % 2 ? [{ file: SPEC, context: CONTEXT, it: 'CartPage.STANDARD: Then Wobbly', attempts: 2, state: index === 9 ? 'failed' : 'passed' }] : [],
    }));
    const [test] = insights.retriedTests(runs);
    assert.deepEqual([test.passedOnRetry, test.failedAllAttempts, test.maxAttempts, test.timeline], [4, 1, 2, '0101010101']);
  });

  test('specDurationTrends flags a spec much slower than its median', () => {
    const runs = [10000, 11000, 9000, 30000].map((ms) => ({ specDurations: { 'a.spec.js': ms, 'b.spec.js': 1000 } }));
    const [slow, fast] = insights.specDurationTrends(runs);
    assert.deepEqual([slow.file, slow.latest, slow.median, slow.slower], ['a.spec.js', 30000, 10000, true]);
    assert.equal(fast.slower, false);
  });

  test('the model marks new failures, retries and durations', () => {
    const runs = fixtureRuns().map((run, index) => ({ ...run, retried: index === 9 ? [{ file: SPEC, context: CONTEXT, it: 'CartPage.STANDARD: Then Flaky', attempts: 2, state: 'passed' }] : undefined }));
    const result = model({ runs });
    const latest = result.ci.runs[0];
    assert.equal(latest.newFailures, 0);
    assert.equal(result.ci.runs.find((run) => run.runId === runs[6].runId).newFailures, 1);
    assert.equal(result.ci.scopes.all.retriesRecorded, 1);
    assert.equal(result.ci.scopes.all.tests.find((test) => test.it.endsWith('Flaky')).passedOnRetry, 1);
  });

  test('plan items of one priority and kind are ordered by the date their bug reference was added', () => {
    const check = (title, bug) => ({ path: CONTEXT, title, staticSkipped: true, req: { p: 'P2', bugs: [bug] } });
    const staticSpecs = new Map([[SPEC, [check('Then Newer', 'BUG-2'), check('Then Older', 'BUG-1'), check('Then Undated', 'BUG-3')]]]);
    const references = { refs: { 'BUG-1': { file: SPEC, line: 9, date: '2025-01-01', commit: 'aaa' }, 'BUG-2': { file: SPEC, line: 3, date: '2026-01-01', commit: 'bbb' } }, error: null };
    const plan = model({ runs: [], staticSpecs, references }).plan;
    assert.deepEqual(
      plan.map((item) => [item.title, item.added?.date || null]),
      [
        ['Then Older', '2025-01-01'],
        ['Then Newer', '2026-01-01'],
        ['Then Undated', null],
      ],
    );
  });

  test('firstAdded reads the first commit that added a line with each id', () => {
    const log = ['@@@commit aaa1111 2025-01-02', '+++ b/x.spec.js', "+  req({ bugs: ['BUG-12'] })", '@@@commit bbb2222 2025-03-04', "+  req({ bugs: ['BUG-1'] })", '-  BUG-12 removed', '+  BUG-12 again'].join('\n');
    const found = firstAdded(log, ['BUG-1', 'BUG-12']);
    assert.deepEqual(found.get('BUG-12'), { commit: 'aaa1111', date: '2025-01-02' });
    assert.deepEqual(found.get('BUG-1'), { commit: 'bbb2222', date: '2025-03-04' });
  });

  test('idPattern matches an id only as a whole word', () => {
    const matcher = idPattern('BUG-1');
    assert.deepEqual(
      ["req({ bugs: ['BUG-1'] })", 'BUG-12', 'XBUG-1', 'BUG-1-2', 'BUG-12 then BUG-1.', 'BUG-1'].map((text) => matcher.test(text)),
      [true, false, false, false, true, true],
    );
    assert.equal(idPattern('https://x.example/a?id=(1)').test('see https://x.example/a?id=(1) here'), true, 'no escaping needed');
  });

  test('ticketTemplate accepts only an https URL with an {id} placeholder', () => {
    assert.equal(ticketTemplate('https://jira.example.com/browse/{id}'), 'https://jira.example.com/browse/{id}');
    assert.equal(ticketTemplate('http://jira.example.com/browse/{id}'), null);
    assert.equal(ticketTemplate('javascript:alert({id})'), null);
    assert.equal(ticketTemplate('https://jira.example.com/browse/'), null);
    assert.equal(model({ config: { ticketUrl: 'https://t.example/{id}' } }).config.ticketUrl, 'https://t.example/{id}');
  });
});

describe('dashboard screenshots of the CI run that built it', () => {
  const shot = { name: '01.broken.png', dataUri: 'data:image/png;base64,AAAA' };
  const signoff = {
    reportCount: 1,
    meta: [],
    coverage: { checks: 2, passed: 1, failed: 1, skipped: 0, notExecuted: 0 },
    specs: [],
    failures: [{ file: SPEC, path: CONTEXT, title: 'CartPage.STANDARD: Then Broken', message: 'x', refs: [], bugs: [], screenshots: [shot] }],
  };

  test('links the failures of the current CI run to the screenshots of the local results', () => {
    const runs = fixtureRuns();
    const result = model({ runs, signoff, buildId: runs[9].buildId });
    const current = result.ci.runs.find((run) => run.current);
    assert.deepEqual(result.local.ciRun, { runId: runs[9].runId, buildId: runs[9].buildId });
    assert.equal(current.runId, runs[9].runId);
    assert.deepEqual(
      current.failures.map((failure) => failure.screenshotsOf),
      [KEY('CartPage.STANDARD: Then Broken')],
    );
    assert.equal(result.ci.runs.filter((run) => run.current).length, 1);
  });

  test('links nothing outside CI or when the run is not in the history', () => {
    assert.equal(model({ signoff }).local.ciRun, null);
    assert.equal(model({ signoff, buildId: '999-1' }).local.ciRun, null);
    assert.equal(currentBuildId({ GITHUB_RUN_ID: '42', GITHUB_RUN_ATTEMPT: '2' }), '42-2');
    assert.equal(currentBuildId({}), null);
  });
});

describe('dashboard environments', () => {
  /** Runs 0-5 on dev, 6-9 on qa: "Broken" fails only on qa, "Flaky" on both. */
  const twoEnvRuns = () => fixtureRuns().map((run, index) => ({ ...run, env: index >= 6 ? 'qa' : 'dev' }));

  test('summarises each environment and marks the cleanest', () => {
    const { environments } = model({ runs: twoEnvRuns() }).ci;
    assert.deepEqual(
      environments.map((row) => [row.env, row.runs, row.cleanest]),
      [
        ['dev', 6, true],
        ['qa', 4, false],
      ],
    );
    assert.ok(environments[0].passRateAll > environments[1].passRateAll);
  });

  test('flags a test that fails in only one environment', () => {
    const tests = model({ runs: twoEnvRuns() }).ci.scopes.all.tests;
    const byTitle = (title) => tests.find((test) => test.it.endsWith(title));
    assert.equal(byTitle('Broken').envOnly, 'qa');
    assert.deepEqual(byTitle('Broken').byEnv, [
      { env: 'dev', count: 0, runs: 6 },
      { env: 'qa', count: 4, runs: 4 },
    ]);
    assert.equal(byTitle('Flaky').envOnly, null);
  });

  test('leads with the configured default environment and lists it first', () => {
    const result = model({ runs: twoEnvRuns(), config: { defaultEnv: 'QA' } });
    assert.equal(result.ci.defaultEnv, 'qa');
    assert.equal(result.ci.primaryScope, 'qa');
    assert.equal(result.ci.defaultEnvMissing, false);
    assert.deepEqual(
      result.ci.environments.map((row) => [row.env, row.isDefault]),
      [
        ['qa', true],
        ['dev', false],
      ],
    );
    // The plan comes from qa's history: 4 qa runs, "Broken" failing in all of them.
    const failing = result.plan.find((item) => item.kind === 'failing');
    assert.equal(failing.detail, '4 failing run(s) in a row; 4/4 runs failed');
  });

  test('falls back to all environments when the default has no runs', () => {
    const result = model({ runs: twoEnvRuns(), config: { defaultEnv: 'staging' } });
    assert.equal(result.ci.primaryScope, 'all');
    assert.equal(result.ci.defaultEnvMissing, true);
    assert.equal(model({ config: { defaultEnv: 'dev' } }).ci.primaryScope, 'all');
  });

  test('with one environment nothing is marked cleanest or environment-specific', () => {
    const result = model();
    assert.deepEqual(
      result.ci.environments.map((row) => [row.env, row.cleanest]),
      [['dev', false]],
    );
    assert.ok(result.ci.scopes.all.tests.every((test) => test.envOnly === null));
  });
});

describe('flaky report retries', () => {
  test('lists tests that passed only on a retry, escaping table cells', () => {
    const { buildRetriedSection } = require('../analyze-flaky-tests');
    const retried = (state) => [{ file: SPEC, context: CONTEXT, it: 'Then a | b', attempts: 2, state }];
    const lines = buildRetriedSection([{ timestamp: '2026-12-01T00:00:00Z', retried: retried('passed') }, { timestamp: '2026-12-02T00:00:00Z', retried: retried('failed') }, { timestamp: 'x' }]);
    assert.ok(lines.includes('| Then a \\| b | ' + SPEC + ' | 1/2 | 2026-12-01 |'));
    assert.deepEqual(buildRetriedSection([{ timestamp: 'x' }]), []);
    assert.deepEqual(buildRetriedSection([{ timestamp: 'x', retried: retried('failed') }]), []);
  });
});

describe('dashboard job summary', () => {
  test('summarises the run of this workflow with its new failures, escaped', () => {
    const runs = fixtureRuns();
    runs[6].failures[0].it = 'CartPage.STANDARD: Then <b>Broken</b> | x';
    const summary = renderSummary(model({ runs }), { buildId: runs[6].buildId });
    assert.match(summary, /### New failures \(1\)/);
    assert.match(summary, /\\<b\\>Broken\\<\/b\\> \\\| x/);
    assert.match(summary, /Branch `main` · commit `c6`/);
  });

  test('falls back to the newest run and reports a ledger error', () => {
    assert.match(renderSummary(model()), /commit `c9`/);
    assert.match(renderSummary({ ledger: { error: { message: 'no auth' } } }), /could not be read: no auth/);
    assert.equal(md('a_b*c'), 'a\\_b\\*c');
  });
});

describe('plan by spec file', () => {
  test('groups items by file, ranks files by highest priority then oldest reference, and lists a shared bug under each file', () => {
    const groups = planByFile([
      { kind: 'skipped', priority: 'P2', file: 'b.spec.js' },
      { kind: 'bug', priority: 'P2', files: ['a.spec.js', 'b.spec.js'], added: { date: '2026-01-01' } },
      { kind: 'bug', priority: 'P1', files: ['c.spec.js'], added: { date: '2026-06-01' } },
      { kind: 'missing', priority: 'P3', detail: 'CartPage: empty cart' },
      { kind: 'bug', priority: 'P2', files: [] },
    ]);
    assert.deepEqual(
      groups.map((group) => [group.label, group.priority, group.counts]),
      [
        ['c.spec.js', 'P1', { bug: 1 }],
        ['b.spec.js', 'P2', { skipped: 1, bug: 1 }],
        ['a.spec.js', 'P2', { bug: 1 }],
        ['Not linked to a spec', 'P2', { bug: 1 }],
        ['No spec yet: CartPage', 'P3', { missing: 1 }],
      ],
    );
  });
});

describe('tracker tickets', () => {
  test('a referenced tracker ticket is an open bug in the plan and on the Bug log tab, with its block priority', () => {
    const url = 'https://jira.example.com/browse/SHOP-7';
    const staticSpecs = new Map([
      [
        SPEC,
        [
          { path: CONTEXT, title: 'CartPage.STANDARD: Then A', staticSkipped: false, req: { p: 'P1', bugs: [url] } },
          { path: CONTEXT, title: 'CartPage.STANDARD: Then B', staticSkipped: true, req: { bugs: [url] } },
        ],
      ],
    ]);
    const result = model({ staticSpecs, references: { refs: { [url]: { date: '2026-11-01', commit: 'c1' } }, error: null } });
    const item = result.plan.find((entry) => entry.bugs.includes(url));
    assert.deepEqual([item.kind, item.title, item.priority, item.files, item.added.date], ['bug', 'SHOP-7', 'P1', [SPEC], '2026-11-01']);
    assert.deepEqual(result.trackerBugs, [{ url, label: 'SHOP-7', priority: 'P1', files: [SPEC], checks: 2, skipped: 1, suppressed: 0, added: { date: '2026-11-01', commit: 'c1' } }]);
    assert.deepEqual(result.referenceProblems, []);
  });
});
