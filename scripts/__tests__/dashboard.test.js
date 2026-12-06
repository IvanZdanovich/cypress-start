const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const { parseLedger } = require('../ledger-lib');
const lib = require('../flaky-suppressions-lib');
const { assembleModel, parseGitHubRemote, linkBuilder } = require('../dashboard/model');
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

const emptyFile = () => ({ ...lib.emptySuppressionsFile() });

function model({ runs = fixtureRuns(), suppressionsFile = emptyFile(), staticSpecs = new Map(), bugs = [], coverageResults = [], signoff = null } = {}) {
  return assembleModel({
    runs,
    ledgerError: null,
    suppressionsFile,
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
  test('buildSuppressionEntry writes the fields in the manager order and omits empty ones', () => {
    const entry = lib.buildSuppressionEntry(
      { file: SPEC, it: 'T', context: [], lastFailed: '2026-11-01T00:00:00Z', lastBranch: 'main', lastEnv: '', lastCommit: 'c1', lastBuild: '' },
      { ticket: 'BUG-1', reason: 'R', expiresAt: null, today: '2026-11-20' },
    );
    assert.deepEqual(Object.keys(entry), ['file', 'it', 'reason', 'ticket', 'suppressedAt', 'lastFailedAt', 'lastBranch', 'lastCommit']);
    assert.equal(entry.lastFailedAt, '2026-11-01');
  });

  test('expiryFromDays adds days and returns null for an empty value', () => {
    assert.equal(lib.expiryFromDays('2026-12-25', '14'), '2027-01-08');
    assert.equal(lib.expiryFromDays('2026-12-25', ''), null);
  });

  test('addRunSuppressions skips unknown and already suppressed commits', () => {
    const file = { ...emptyFile(), runSuppressions: [{ commit: 'c1', reason: 'r', ticket: 't' }] };
    const result = lib.addRunSuppressions(file, [{ commit: 'c1' }, { commit: 'unknown' }, { commit: 'c2', timestamp: '2026-11-11T00:00:00Z' }], { ticket: 'OPS-1', reason: 'outage', today: '2026-11-20' });
    assert.deepEqual(
      result.added.map((entry) => entry.commit),
      ['c2'],
    );
    assert.equal(result.skipped.length, 2);
    assert.equal(file.runSuppressions.length, 1, 'the input file is not changed');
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
    assert.equal(tests.get('CartPage.STANDARD: Then Flaky').actionable, false);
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
    const suppressionsFile = {
      ...emptyFile(),
      suppressions: [
        { file: SPEC, it: 'CartPage.STANDARD: Then Flaky', reason: 'r', ticket: 'ACTIVE' },
        { file: SPEC, it: 'CartPage.STANDARD: Then Old', reason: 'r', ticket: 'EXPIRED', expiresAt: '2026-11-15' },
        { file: SPEC, it: 'CartPage.STANDARD: Then Broken', reason: 'r', ticket: 'LAPSED', expiresAt: '2026-11-16' },
        { file: SPEC, it: 'CartPage.STANDARD: Then Gone', reason: 'r', ticket: 'NONE' },
      ],
    };
    const statuses = Object.fromEntries(model({ suppressionsFile }).ci.scopes.all.suppressions.map((rule) => [rule.ticket, rule.status]));
    assert.deepEqual(statuses, { ACTIVE: 'active', EXPIRED: 'expired', LAPSED: 'lapsed', NONE: 'no-failures' });
  });

  test('a lapsed suppression no longer hides the test, an active one does', () => {
    const suppressionsFile = {
      ...emptyFile(),
      suppressions: [
        { file: SPEC, it: 'CartPage.STANDARD: Then Flaky', reason: 'r', ticket: 'ACTIVE' },
        { file: SPEC, it: 'CartPage.STANDARD: Then Broken', reason: 'r', ticket: 'LAPSED', expiresAt: '2026-11-16' },
      ],
    };
    const tests = new Map(model({ suppressionsFile }).ci.scopes.all.tests.map((entry) => [entry.it, entry]));
    assert.equal(tests.get('CartPage.STANDARD: Then Flaky').suppressedBy.ticket, 'ACTIVE');
    assert.equal(tests.get('CartPage.STANDARD: Then Broken').suppressedBy, null);
    assert.equal(tests.get('CartPage.STANDARD: Then Broken').actionable, true);
  });

  test('a run suppression drops the run from the analysis and marks it in the run list', () => {
    const suppressionsFile = { ...emptyFile(), runSuppressions: [{ commit: 'c9', reason: 'outage', ticket: 'OPS-1' }] };
    const result = model({ suppressionsFile });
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

  test('plans failing tests first, then skipped checks, gaps and open bugs by priority', () => {
    const staticSpecs = new Map([[SPEC, [{ path: CONTEXT, title: 'CartPage.STANDARD: Then Later', staticSkipped: true, req: { p: 'P3', bugs: ['BUG-1'] } }]]]);
    const coverageResults = [{ type: 'integration-ui', name: 'Integration UI', summary: {}, coverageByComponent: {}, gaps: { missing: ['CartPage.Footer'], extra: [], skippedOnly: [] }, inconsistencies: [], parseErrors: [] }];
    const bugs = [
      { id: 'BUG-1', severity: 'High', status: 'Open', module: 'Cart', description: 'd' },
      { id: 'BUG-2', severity: 'Low', status: 'Closed', description: 'closed' },
    ];
    const plan = model({ staticSpecs, coverageResults, bugs }).plan;
    assert.deepEqual(
      plan.map((item) => [item.priority, item.kind]),
      [
        ['P1', 'failing'],
        ['P1', 'bug'],
        ['P2', 'missing'],
        ['P3', 'skipped'],
      ],
    );
    assert.match(plan[1].detail, /^Cart; 1 check\(s\) reference it, some skipped$/);
  });

  test('parseGitHubRemote reads SSH and HTTPS remotes and ignores other hosts', () => {
    assert.equal(parseGitHubRemote('git@github.com:owner/repo.git'), 'owner/repo');
    assert.equal(parseGitHubRemote('https://github.com/owner/repo'), 'owner/repo');
    assert.equal(parseGitHubRemote('https://dev.azure.com/org/project/_git/repo'), null);
    assert.equal(linkBuilder(null).build('1-1'), null);
  });
});

describe('dashboard actions', () => {
  const context = { runs: fixtureRuns(), today: '2026-11-20' };

  test('suppressTests builds the same entry as the interactive manager', () => {
    const { fileData } = actions.suppressTests(emptyFile(), { keys: [KEY('CartPage.STANDARD: Then Broken')], ticket: 'BUG-7', reason: 'Known', days: 14 }, context);
    assert.deepEqual(fileData.suppressions, [
      {
        file: SPEC,
        it: 'CartPage.STANDARD: Then Broken',
        reason: 'Known',
        ticket: 'BUG-7',
        suppressedAt: '2026-11-20',
        lastFailedAt: '2026-11-19',
        lastBranch: 'main',
        env: 'dev',
        lastCommit: 'c9',
        lastBuild: '1009-1',
        context: CONTEXT.join(' > '),
        expiresAt: '2026-12-04',
      },
    ]);
  });

  test('suppressTests requires a ticket and a failure the ledger knows', () => {
    assert.throws(() => actions.suppressTests(emptyFile(), { keys: [KEY('CartPage.STANDARD: Then Broken')], ticket: ' ' }, context), { status: 400 });
    assert.throws(() => actions.suppressTests(emptyFile(), { keys: ['nope'], ticket: 'BUG-1' }, context), { status: 404 });
    assert.throws(() => actions.suppressTests(emptyFile(), { keys: [KEY('CartPage.STANDARD: Then Broken')], ticket: 'BUG-1', days: 0 }, context), { status: 400 });
  });

  test('unsuppressTests and extendSuppressions refuse an entry that changed since the page loaded', () => {
    const fileData = { ...emptyFile(), suppressions: [{ file: SPEC, it: 'A', reason: 'r', ticket: 't' }] };
    assert.throws(
      () => actions.unsuppressTests(fileData, { entries: [{ index: 0, file: SPEC, it: 'B' }] }),
      (error) => error instanceof ActionError && error.status === 409,
    );
    assert.deepEqual(actions.unsuppressTests(fileData, { entries: [{ index: 0, file: SPEC, it: 'A' }] }).fileData.suppressions, []);
    assert.equal(actions.extendSuppressions(fileData, { entries: [{ index: 0, file: SPEC, it: 'A' }], days: 7 }, context).fileData.suppressions[0].expiresAt, '2026-11-27');
  });

  test('suppressRuns adds one entry per commit and unsuppressRuns restores it', () => {
    const { fileData } = actions.suppressRuns(emptyFile(), { commits: ['c9', 'c8'], ticket: 'OPS-1' }, context);
    assert.deepEqual(
      fileData.runSuppressions.map((entry) => [entry.commit, entry.reason]),
      [
        ['c8', 'CI environment outage — run not representative'],
        ['c9', 'CI environment outage — run not representative'],
      ],
    );
    assert.deepEqual(
      actions.unsuppressRuns(fileData, { commits: ['c9'] }).fileData.runSuppressions.map((entry) => entry.commit),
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
    const suppressionsPath = path.join(directory, 'flaky-suppressions.json');
    lib.saveSuppressionsFile(emptyFile(), suppressionsPath);
    let handler;
    const server = http.createServer((req, res) => handler(req, res));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    handler = createHandler({ port, suppressionsPath, loadLedger: () => ({ runs: fixtureRuns(), ledgerError: null }), buildModel: () => ({ stub: true }) });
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
    return { request, close, suppressionsPath, port };
  }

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

  test('a suppress request writes the suppressions file', async () => {
    const server = await startServer();
    try {
      const body = JSON.stringify({ keys: [KEY('CartPage.STANDARD: Then Broken')], ticket: 'BUG-9' });
      const response = await server.request('POST', '/api/suppressions', { body, headers: { 'Content-Type': 'application/json' } });
      assert.equal(response.status, 200, response.text);
      assert.equal(lib.loadSuppressionsFile(server.suppressionsPath).suppressions[0].ticket, 'BUG-9');
      const invalid = await server.request('POST', '/api/suppressions', { body: '{', headers: { 'Content-Type': 'application/json' } });
      assert.equal(invalid.status, 400);
    } finally {
      server.close();
    }
  });
});
