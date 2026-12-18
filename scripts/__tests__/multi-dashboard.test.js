const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { assembleMultiModel, buildMultiDashboardModel, configuredProjects, newestArtifact, normalizeProject, parseModelOverrides } = require('../dashboard/multi/aggregate');
const { errorSignature } = require('../dashboard/insights');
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

describe('the All projects view', () => {
  it('normalizes project metrics and handles unavailable projects', () => {
    const config = {
      id: 'proj-a',
      name: 'Project A',
      repo: 'org/proj-a',
      defaultEnv: 'qa',
    };
    const summary = normalizeProject(config, { model: sampleProjectModel({ repo: 'org/proj-a' }), source: 'CI artifact', runUrl: 'https://github.com/org/proj-a/actions/runs/42' });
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

    const missing = normalizeProject(config, { model: null, source: 'error', error: 'Not found' });
    assert.equal(missing.available, false);
    assert.equal(missing.error, 'Not found');
    assert.equal(missing.actionableCount, 0);
  });

  it('assembles cross-project totals, renders HTML and Markdown summary', () => {
    const model = assembleMultiModel({
      generatedAt: '2026-12-14T12:00:00.000Z',
      entries: [
        { config: { id: 'a', name: 'Project A', repo: 'org/a', defaultEnv: 'qa' }, model: sampleProjectModel({ repo: 'org/a' }), source: 'local-file' },
        { config: { id: 'b', name: 'Project B', repo: 'org/b', defaultEnv: 'uat' }, model: null, source: 'error', error: 'No runs' },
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

    const html = renderPage({ mode: 'static', model });
    assert.ok(html.includes('id="dashboard-data"'));
    assert.ok(html.includes('DashboardMultiView'));

    const md = renderMultiSummary(model);
    assert.ok(md.includes('Project A'));
    assert.ok(md.includes('Project B'));
    assert.ok(md.includes('Unavailable projects'));
    assert.ok(md.includes('Worst offenders'));
  });

  it('parses repeated --model CLI overrides', () => {
    const overrides = parseModelOverrides(['--no-fetch', '--model', 'org/a=path/a=1.json', '--model', 'org/b=path/b.json', '--model']);
    assert.deepEqual(overrides, { 'org/a': 'path/a=1.json', 'org/b': 'path/b.json' });
  });

  it('redacts Bearer tokens and JWTs from error samples, run failures, and embedded projectModels', () => {
    const fakeJwt = 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signaturePayloadHere123';
    const projModel = sampleProjectModel({ repo: 'org/a' });
    projModel.ci.scopes.qa.tests[0].errors = [`Authorization: Bearer ${fakeJwt}`];
    projModel.ci.runs[0].failures[0].error = `Failed with token ${fakeJwt}`;

    const model = assembleMultiModel({
      generatedAt: '2026-12-14T12:00:00.000Z',
      entries: [{ config: { id: 'a', name: 'Project A', repo: 'org/a', defaultEnv: 'qa' }, model: projModel, source: 'local-file' }],
    });
    assert.equal(model.flakyTests[0].errors[0], 'Authorization: Bearer [REDACTED]');
    assert.equal(model.runs[0].failures[0].error, 'Failed with token [REDACTED_JWT]');
    assert.equal(model.projectModels.a.ci.scopes.qa.tests[0].errors[0], 'Authorization: Bearer [REDACTED]');
    assert.ok(!JSON.stringify(model).includes(fakeJwt));
  });

  it('redacts tokens in error groups, outages, plan items and any other text of a model', () => {
    const fakeJwt = 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signaturePayloadHere123';
    const dataUri = `data:image/png;base64,AA/${fakeJwt.slice(0, 30)}`;
    const projModel = sampleProjectModel({ repo: 'org/a' });
    projModel.ci.runs[0].outage = { signature: `token ${fakeJwt}`, specs: 3, failedSpecs: 3 };
    projModel.ci.scopes.qa.errorGroups = [{ signature: `token ${fakeJwt.slice(0, 25)}`, sample: `token ${fakeJwt}` }];
    projModel.plan[0].detail = `token ${fakeJwt}`;
    projModel.local = { failures: [], shots: [{ dataUri }] };

    const model = assembleMultiModel({ entries: [{ config: { id: 'a', repo: 'org/a' }, model: projModel, source: 'local-file' }] });
    const [group] = model.projectModels.a.ci.scopes.qa.errorGroups;
    assert.deepEqual(group, { signature: 'token [REDACTED_JWT]', sample: 'token [REDACTED_JWT]' });
    assert.equal(model.runs[0].outage.signature, 'token [REDACTED_JWT]');
    assert.equal(model.planItems[0].detail, 'token [REDACTED_JWT]');
    assert.equal(model.projectModels.a.local.shots[0].dataUri, dataUri);
    assert.ok(projModel.plan[0].detail.includes(fakeJwt), 'the loaded model is not changed');
    assert.equal(errorSignature(`401 with ${fakeJwt}`), 'N with [REDACTED_JWT]');
  });

  it('takes the newest artifact that has not expired and that no fork built', () => {
    const artifact = (id, created_at, extra = {}) => ({ id, created_at, expired: false, workflow_run: { id, repository_id: 1, head_repository_id: 1 }, ...extra });
    const artifacts = [
      artifact(1, '2026-12-04T10:00:00Z'),
      artifact(2, '2026-12-16T10:00:00Z'),
      artifact(3, '2026-12-17T10:00:00Z', { workflow_run: { id: 3, repository_id: 1, head_repository_id: 2 } }),
      artifact(4, '2026-12-18T10:00:00Z', { expired: true }),
    ];
    assert.equal(newestArtifact(artifacts).id, 2);
    assert.equal(newestArtifact(artifacts.slice(2)), null);
  });

  it('takes this repository out of the project list and keeps its display name', () => {
    const projects = [{ name: 'Web', repo: 'Org/Web' }, { repo: 'org/api', defaultEnv: 'qa' }, { name: 'no repo' }];
    assert.deepEqual(configuredProjects({ projects, project: { name: 'web-tests', repository: 'org/web' } }), {
      local: { id: 'local', name: 'Web', repo: 'org/web' },
      others: [{ id: 'org/api', name: 'org/api', repo: 'org/api', defaultEnv: 'qa' }],
    });
    assert.deepEqual(configuredProjects({ projects: [], project: { name: 'web-tests', repository: null } }).others, []);
  });

  it('combines this project with --model files and reports the projects it could not load', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'multi-dashboard-'));
    try {
      const file = path.join(dir, 'b.json');
      fs.writeFileSync(file, JSON.stringify(sampleProjectModel({ repo: 'org/b' })));
      fs.writeFileSync(path.join(dir, 'c.json'), '{}');
      const others = ['org/b', 'org/c', 'org/d'].map((repo) => ({ id: repo, name: repo, repo }));
      const model = buildMultiDashboardModel({
        localModel: sampleProjectModel({ repo: 'org/a' }),
        projects: { local: { id: 'local', name: 'A', repo: 'org/a' }, others },
        overrides: { 'org/b': file, 'org/c': path.join(dir, 'c.json') },
        fetch: false,
      });
      assert.deepEqual(
        model.projects.map((project) => [project.id, project.available]),
        [
          ['local', true],
          ['org/b', true],
          ['org/c', false],
          ['org/d', false],
        ],
      );
      assert.match(model.projects[2].error, /not a dashboard model/);
      assert.match(model.projects[3].error, /--model org\/d=/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('draws the run history with the cells the stylesheet sizes', () => {
    require('../dashboard/multi/view');
    const h = (tag, attrs, ...children) => ({ tag, attrs: attrs || {}, children: children.flat(Infinity) });
    const renderTab = globalThis.DashboardMultiView.createRenderer({ h, badge: (text) => h('span', null, text), link: (url, text) => h('a', null, text), render: () => {}, openProject: () => {} });
    const model = assembleMultiModel({ entries: [{ config: { id: 'a', name: 'A', repo: 'org/a' }, model: sampleProjectModel({ repo: 'org/a' }), source: 'local-file' }] });
    const find = (node) => {
      if (node?.attrs?.class === 'timeline') return node;
      return (node?.children || []).map(find).find(Boolean);
    };
    const cells = find(renderTab('flaky', model)).children;
    assert.equal(cells.length, 10);
    const css = fs.readFileSync(path.join(__dirname, '../dashboard/dashboard.css'), 'utf8');
    for (const cell of cells) assert.ok(css.includes(`.timeline ${cell.tag} {`), `no size for <${cell.tag}> cells`);
  });

  it('offers no project menu when no other project is configured', async () => {
    const handler = createHandler({ port: 4173, readProjects: () => ({ local: { id: 'local', name: 'A' }, others: [] }) });
    let body;
    const res = { writeHead: () => {}, end: (text) => (body = JSON.parse(text)) };
    await handler({ method: 'GET', url: '/api/projects', headers: { host: '127.0.0.1:4173' } }, res);
    assert.deepEqual(body, { localProjectId: null, projects: [] });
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
      readProjects: () => ({ local: { id: 'local', name: 'Project A', repo: 'org/a' }, others: [{ id: 'org/b', name: 'Project B', repo: 'org/b' }] }),
      loadMulti: ({ localModel }) => {
        multiLoads += 1;
        return assembleMultiModel({
          generatedAt: '2026-12-14T12:00:00.000Z',
          entries: [{ config: { id: 'a', name: 'Project A', repo: 'org/a', defaultEnv: 'qa' }, model: localModel, source: 'local-build' }],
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
      assert.equal(projectsRes.body.localProjectId, 'local');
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
