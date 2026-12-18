const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { assembleMultiModel, normalizeProject, parseModelOverrides } = require('../dashboard/multi/aggregate');
const { renderMultiSummary } = require('../dashboard/multi/summary');
const { renderPage } = require('../dashboard/page');
const { createHandler } = require('../dashboard/server');

function sampleProjectModel({ repo, generatedAt = '2026-12-14T12:00:00.000Z', failCount = 1 } = {}) {
  return {
    generatedAt,
    project: { name: repo, repository: repo },
    config: { defaultEnv: 'qa' },
    ci: {
      primaryScope: 'qa',
      runs: [
        {
          runId: 'run-1',
          timestamp: '2026-12-14T11:30:00.000Z',
          branch: 'main',
          isMain: true,
          env: 'qa',
          commit: 'abc1234',
          buildId: '100-1',
          stats: { passed: 10, failed: failCount, pending: 0, duration: 12000 },
          failures: failCount ? [{ file: 'a.spec.js', it: 'fails intermittently', error: 'AssertionError', suppressed: false, isNew: true }] : [],
        },
      ],
      scopes: {
        qa: {
          totalRuns: 10,
          mainRuns: 8,
          stats: {
            main: { averagePassRate: '95.0', flakyResultRate: '2.0', flakyResultRateAll: '4.0' },
            all: { averagePassRate: '92.5', flakyResultRate: '3.0', flakyResultRateAll: '5.5' },
          },
          tests: [
            {
              key: 'a.spec.js::fails intermittently',
              file: 'a.spec.js',
              it: 'fails intermittently',
              count: 3,
              rate: 0.3,
              classification: 'flaky',
              timeline: '0000000111',
              streak: 3,
              actionable: true,
              lastFailed: '2026-12-14T11:30:00.000Z',
              suppressedBy: null,
              errors: ['AssertionError: expected true'],
            },
          ],
          suppressions: [
            { ticket: 'TICKET-1', status: 'active' },
            { ticket: 'TICKET-2', status: 'expired' },
            { ticket: 'TICKET-3', status: 'lapsed' },
          ],
        },
      },
    },
    coverage: [
      {
        type: 'integration-ui',
        name: 'Integration UI',
        summary: { totalExpected: 10, covered: 8, missing: 2, coveragePercentage: 80 },
        missing: ['/path/one', '/path/two'],
        skippedOnly: ['/path/three'],
        extra: [],
      },
    ],
    bugs: [{ id: 'BUG-1', status: 'open' }],
    trackerBugs: [{ url: 'https://example.invalid/browse/TICKET-99', label: 'TICKET-99' }],
    plan: [{ kind: 'failing', priority: 'P1', title: 'fails intermittently', file: 'a.spec.js', detail: '3 in a row' }],
    planByFile: [{ key: 'a.spec.js', label: 'a.spec.js', file: 'a.spec.js', priority: 'P1', counts: { failing: 1 }, items: [{ kind: 'failing', priority: 'P1', title: 'fails intermittently', detail: '3 in a row' }] }],
  };
}

describe('multi-dashboard aggregator', () => {
  it('normalizes project metrics and handles unavailable projects', () => {
    const config = {
      id: 'proj-a',
      name: 'Project A',
      repo: 'org/proj-a',
      workflow: 'tests.yml',
      artifactName: 'dashboard-model',
      defaultEnv: 'qa',
      dashboardArtifactLinkTemplate: 'https://github.com/{repo}/actions/runs/{runId}',
    };
    const summary = normalizeProject(config, { model: sampleProjectModel({ repo: 'org/proj-a' }), source: 'artifact', meta: { runId: 42 } });
    assert.equal(summary.available, true);
    assert.equal(summary.passRateMain, 95);
    assert.equal(summary.passRateAll, 92.5);
    assert.equal(summary.flakyRateExclSuppressed, 3);
    assert.equal(summary.flakyRateInclSuppressed, 5.5);
    assert.equal(summary.actionableCount, 1);
    assert.equal(summary.suppressionCount, 3);
    assert.equal(summary.expiredOrLapsedCount, 2);
    assert.equal(summary.coverageGapCount, 2);
    assert.equal(summary.openBugCount, 2);
    assert.equal(summary.dashboardUrl, 'https://github.com/org/proj-a/actions/runs/42');

    const missing = normalizeProject(config, { model: null, source: 'error', error: 'Not found', meta: {} });
    assert.equal(missing.available, false);
    assert.equal(missing.error, 'Not found');
    assert.equal(missing.actionableCount, 0);
  });

  it('assembles cross-project totals, renders HTML and Markdown summary', () => {
    const model = assembleMultiModel({
      title: 'Test Consolidated',
      generatedAt: '2026-12-14T12:00:00.000Z',
      entries: [
        { config: { id: 'a', name: 'Project A', repo: 'org/a', defaultEnv: 'qa' }, model: sampleProjectModel({ repo: 'org/a' }), source: 'local-file', meta: {} },
        { config: { id: 'b', name: 'Project B', repo: 'org/b', defaultEnv: 'uat' }, model: null, source: 'error', error: 'No runs', meta: {} },
      ],
    });
    assert.equal(model.kind, 'multi');
    assert.equal(model.totals.projects, 2);
    assert.equal(model.totals.loadedProjects, 1);
    assert.equal(model.totals.actionableCount, 1);
    assert.equal(model.totals.coverageGapCount, 2);
    assert.equal(model.flakyTests.length, 1);
    assert.equal(model.runs.length, 1);
    assert.equal(model.planByProject.length, 1);
    assert.ok(model.projectModels.a);
    assert.equal(model.projectModels.b, undefined);

    const html = renderPage({ mode: 'static', model, title: model.title });
    assert.ok(html.includes('id="dashboard-data"'));
    assert.ok(html.includes('DashboardMultiView'));
    assert.ok(html.includes('Test Consolidated'));

    const md = renderMultiSummary(model);
    assert.ok(md.includes('Project A'));
    assert.ok(md.includes('Project B'));
    assert.ok(md.includes('Unavailable projects'));
    assert.ok(md.includes('Worst offenders'));
  });

  it('parses repeated --model CLI overrides', () => {
    const overrides = parseModelOverrides(['--offline', '--model', 'a=path/a.json', '--model', 'org/b=path/b.json']);
    assert.deepEqual(overrides, { a: 'path/a.json', 'org/b': 'path/b.json' });
  });

  it('redacts Bearer tokens and JWTs from error samples, run failures, and embedded projectModels', () => {
    const fakeJwt = 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signaturePayloadHere123';
    const projModel = sampleProjectModel({ repo: 'org/a' });
    projModel.ci.scopes.qa.tests[0].errors = [`Authorization: Bearer ${fakeJwt}`];
    projModel.ci.runs[0].failures[0].error = `Failed with token ${fakeJwt}`;

    const model = assembleMultiModel({
      title: 'Redaction Test',
      generatedAt: '2026-12-14T12:00:00.000Z',
      entries: [{ config: { id: 'a', name: 'Project A', repo: 'org/a', defaultEnv: 'qa' }, model: projModel, source: 'local-file', meta: {} }],
    });
    assert.equal(model.flakyTests[0].errors[0], 'Authorization: Bearer [REDACTED]');
    assert.equal(model.runs[0].failures[0].error, 'Failed with token [REDACTED_JWT]');
    assert.equal(model.projectModels.a.ci.scopes.qa.tests[0].errors[0], 'Authorization: Bearer [REDACTED]');
    assert.ok(!JSON.stringify(model).includes(fakeJwt));
  });

  it('serves /api/projects and /api/multi with cache invalidation on /api/refresh', async () => {
    let multiLoads = 0;
    const sample = sampleProjectModel({ repo: 'org/a' });
    let handler;
    const server = http.createServer((req, res) => handler(req, res));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    handler = createHandler({
      port,
      fetch: false,
      loadLedger: () => ({ runs: [], error: null }),
      buildModel: () => sample,
      readMultiConfig: () => ({
        title: 'Unified',
        projects: [
          { id: 'a', name: 'Project A', repo: 'org/a', localSelf: true },
          { id: 'b', name: 'Project B', repo: 'org/b' },
        ],
      }),
      loadMulti: ({ localSelfModel }) => {
        multiLoads += 1;
        return assembleMultiModel({
          title: 'Unified',
          generatedAt: '2026-12-14T12:00:00.000Z',
          entries: [{ config: { id: 'a', name: 'Project A', repo: 'org/a', defaultEnv: 'qa' }, model: localSelfModel, source: 'local-build', meta: {} }],
        });
      },
    });
    const requestJson = (reqPath, method = 'GET') =>
      new Promise((resolve, reject) => {
        const headers = { host: `127.0.0.1:${port}` };
        if (method === 'POST') {
          headers.origin = `http://127.0.0.1:${port}`;
          headers['content-type'] = 'application/json';
        }
        const req = http.request({ hostname: '127.0.0.1', port, path: reqPath, method, headers }, (res) => {
          const chunks = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) }));
        });
        req.on('error', reject);
        if (method === 'POST') req.write('{}');
        req.end();
      });

    try {
      const projectsRes = await requestJson('/api/projects');
      assert.equal(projectsRes.status, 200);
      assert.equal(projectsRes.body.localProjectId, 'a');
      assert.equal(projectsRes.body.projects.length, 2);

      const multi1 = await requestJson('/api/multi');
      assert.equal(multi1.status, 200);
      assert.equal(multi1.body.kind, 'multi');
      assert.equal(multiLoads, 1);

      await requestJson('/api/multi');
      assert.equal(multiLoads, 1);

      await requestJson('/api/multi?refresh=1');
      assert.equal(multiLoads, 2);

      const refreshRes = await requestJson('/api/refresh', 'POST');
      assert.equal(refreshRes.status, 200);
      await requestJson('/api/multi');
      assert.equal(multiLoads, 3);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
