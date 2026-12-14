const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const specs = require('../spec-suppressions-lib');
const { referenceProblems, trackerTickets, trackerLabel } = require('../bug-references-lib');

const TARGET = { file: 'a.spec.js', context: ['A: Given', 'A: When'], it: 'A: Then x' };
const block = (args) => `describe('A: Given', () => {\n  context('A: When', () => {\n    it('A: Then x', ${args});\n    it('A: Then y', () => {});\n  });\n});\n`;
// The import a Playwright spec carries; quoted here, so the template's import checks do not read it as this file's own.
const SUPPORT = "'../../support'";
const PLAYWRIGHT = `import { describe, context, it } from ${SUPPORT};\n${block('async () => {}')}`;
const FIELDS = { since: '2026-12-07', until: '2027-01-06', reason: 'known', bugs: ['BUG-CART-001'] };

describe('spec suppressions: Playwright req() calls', () => {
  test('adds req() with the bug and the suppression, and imports req', () => {
    const edited = specs.setSuppression(PLAYWRIGHT, TARGET, FIELDS, 'call');
    assert.match(edited, /import \{ describe, context, it, req \}/);
    assert.match(edited, /it\('A: Then x', req\(\{ bugs: \['BUG-CART-001'\], suppressed: \{ since: '2026-12-07', until: '2027-01-06', reason: 'known' \} \}\), async/);
    assert.match(edited, /it\('A: Then y', \(\) => \{\}\)/, 'the other test is untouched');
  });

  test('finds the support import with or without index.js, and refuses a spec without it', () => {
    const withIndex = PLAYWRIGHT.replace(SUPPORT, "'../../support/index.js'");
    assert.match(specs.setSuppression(withIndex, TARGET, FIELDS, 'call'), /import \{ describe, context, it, req \}/);
    const withoutImport = PLAYWRIGHT.replace(/^import .*\n/, '');
    assert.throws(() => specs.setSuppression(withoutImport, TARGET, FIELDS, 'call'), /does not import from playwright\/support/);
  });

  test('adds to an existing req, keeps its bugs, and replaces an earlier suppression', () => {
    const source = `import { describe, context, it, req } from ${SUPPORT};\n${block("req({ p: 'P1', bugs: ['BUG-CART-001'] }), async () => {}")}`;
    const once = specs.setSuppression(source, TARGET, { since: '2026-12-07', until: '2027-01-06', bugs: [] }, 'call');
    const twice = specs.setSuppression(once, TARGET, { since: '2026-12-08', until: '2027-01-07', bugs: ['BUG-CART-002'] }, 'call');
    assert.match(twice, /req\(\{ p: 'P1', bugs: \['BUG-CART-001', 'BUG-CART-002'\], suppressed: \{ since: '2026-12-08', until: '2027-01-07' \} \}\)/);
  });

  test('extends and removes a suppression, dropping a req left empty', () => {
    const source = `import { describe, context, it, req } from ${SUPPORT};\n${block("req({ suppressed: { since: '2026-12-07' } }), async () => {}")}`;
    assert.match(specs.extendSuppression(source, TARGET, '2027-02-01'), /suppressed: \{ since: '2026-12-07', until: '2027-02-01' \}/);
    assert.match(specs.removeSuppression(source, TARGET), /it\('A: Then x', async \(\) => \{\}\)/);
  });
});

describe('spec suppressions: Cypress config objects', () => {
  test('adds a req config, or a req to an existing config', () => {
    assert.match(specs.setSuppression(block('() => {}'), TARGET, FIELDS, 'config'), /it\('A: Then x', \{ req: \{ bugs: \['BUG-CART-001'\], suppressed: \{ since: '2026-12-07', until: '2027-01-06', reason: 'known' \} \} \}, \(\) =>/);
    assert.match(specs.setSuppression(block('{ retries: 1 }, () => {}'), TARGET, FIELDS, 'config'), /\{ req: \{ bugs: \['BUG-CART-001'\], suppressed: .* \}, retries: 1 \}/);
  });

  test('removes the suppression but keeps the bug', () => {
    const source = block("{ req: { bugs: ['BUG-CART-001'], suppressed: { since: '2026-12-07' } } }, () => {}");
    assert.match(specs.removeSuppression(source, TARGET), /it\('A: Then x', \{ req: \{ bugs: \['BUG-CART-001'\] \} \}, \(\) =>/);
  });
});

describe('spec suppressions: refusals', () => {
  test('refuses a suppression without a bug, a test that is not there, and a test that is not suppressed', () => {
    assert.throws(() => specs.setSuppression(block('() => {}'), TARGET, { since: '2026-12-07', until: '2027-01-06', bugs: [] }, 'config'), /needs a bug id/);
    assert.throws(() => specs.setSuppression(block('() => {}'), { ...TARGET, it: 'A: Then z' }, FIELDS, 'config'), /No test titled/);
    assert.throws(() => specs.removeSuppression(block('() => {}'), TARGET), /not suppressed/);
  });

  test('refuses a suppression without an end date, or ending before it starts', () => {
    assert.throws(() => specs.setSuppression(block('() => {}'), TARGET, { since: '2026-12-07', bugs: ['BUG-CART-001'] }, 'config'), /needs an end date \(until\)/);
    assert.throws(() => specs.setSuppression(block('() => {}'), TARGET, { since: '2026-12-07', until: '2026-12-01', bugs: ['BUG-CART-001'] }, 'config'), /before the start date/);
    assert.throws(() => specs.setSuppression(block('() => {}'), TARGET, { since: '2026-12-07', until: 'soon', bugs: ['BUG-CART-001'] }, 'config'), /must be YYYY-MM-DD/);
    assert.match(specs.setSuppression(block('() => {}'), TARGET, { since: '2026-12-07', until: '2026-12-07', bugs: ['BUG-CART-001'] }, 'config'), /until: '2026-12-07'/, 'one day is enough');
  });

  test('specPath accepts only spec files inside the repository, reading a leading slash from its root', () => {
    assert.throws(() => specs.specPath('../outside.spec.js', '/repo'), /Not a spec file/);
    assert.throws(() => specs.specPath('package.json', '/repo'), /Not a spec file/);
    assert.equal(specs.specPath('dir/a.spec.js', '/repo'), '/repo/dir/a.spec.js');
    assert.equal(specs.specPath('/cypress/e2e/a.spec.js', '/repo'), '/repo/cypress/e2e/a.spec.js', 'Mochawesome ledger paths start with a slash');
    assert.throws(() => specs.specPath('/../outside.spec.js', '/repo'), /Not a spec file/);
  });

  test('suppressionsFromSpecs reads the effective req, with the bugs as the ticket', () => {
    const staticSpecs = new Map([
      [
        'a.spec.js',
        [
          { path: ['A: Given', 'A: When'], title: 'A: Then x', req: { bugs: ['BUG-CART-001'], suppressed: { since: '2026-12-07', until: '2027-01-06' } } },
          { path: [], title: 'A: Then y', req: null },
        ],
      ],
    ]);
    const rules = specs.suppressionsFromSpecs(staticSpecs, (check) => check.req || {});
    assert.deepEqual(rules, [
      { file: 'a.spec.js', context: 'A: Given > A: When', contextPath: ['A: Given', 'A: When'], it: 'A: Then x', ticket: 'BUG-CART-001', bugs: ['BUG-CART-001'], reason: '', suppressedAt: '2026-12-07', expiresAt: '2027-01-06' },
    ]);
  });
});

describe('bug references', () => {
  const bug = (id, status = 'Open') => ({ id, status });
  const check = (title, bugs) => ({ file: 'a.spec.js', title, req: { bugs } });

  test('agree when every logged bug is referenced and every reference is logged and open', () => {
    assert.deepEqual(referenceProblems({ bugs: [bug('BUG-A-001')], checks: [check('x', ['BUG-A-001', 'https://jira.example.com/browse/A-1'])] }), []);
  });

  test('report unreferenced, missing and closed bugs, and a suppression without a bug or an end date', () => {
    const problems = referenceProblems({
      bugs: [bug('BUG-A-001'), bug('BUG-B-001', 'Closed'), bug('BUG-C-001', 'Closed')],
      checks: [check('x', ['BUG-B-001', 'BUG-D-001'])],
      suppressions: [
        { file: 'a.spec.js', it: 'y', bugs: [], expiresAt: '2027-01-06' },
        { file: 'a.spec.js', it: 'z', bugs: ['BUG-B-001'] },
      ],
    });
    assert.deepEqual(
      problems.map((problem) => [problem.kind, problem.id || problem.title]),
      [
        ['unreferenced', 'BUG-A-001'],
        ['unreferenced', 'BUG-C-001'],
        ['missing', 'BUG-D-001'],
        ['closed', 'BUG-B-001'],
        ['suppression', 'y'],
        ['suppression', 'z'],
      ],
    );
    assert.match(problems.at(-1).message, /has no end date/);
  });
  test('report one tracker ticket written as two URLs', () => {
    const problems = referenceProblems({ bugs: [], checks: [check('x', ['https://jira.example.com/browse/A-1']), check('y', ['http://jira.example.com/browse/A-1'])] });
    assert.deepEqual(
      problems.map((problem) => [problem.kind, problem.id]),
      [['tracker', 'A-1']],
    );
  });

  test('name tracker tickets by key, repository issue, or numeric id', () => {
    assert.deepEqual(
      [
        'https://jira.example.com/browse/PROJ-123',
        'https://github.com/acme/shop/issues/42',
        'https://gitlab.com/acme/shop/-/issues/7',
        'https://linear.app/acme/issue/ENG-88/title-slug',
        'https://tracker.example.com/show_bug.cgi?id=991',
        'https://dev.azure.com/acme/shop/_workitems/edit/1234',
      ].map(trackerLabel),
      ['PROJ-123', 'acme/shop#42', 'acme/shop#7', 'ENG-88', '#991', '#1234'],
    );
  });

  test('collect tracker tickets with the checks that reference them, ignoring bug-log ids', () => {
    const tickets = trackerTickets([check('x', ['https://jira.example.com/browse/A-1', 'BUG-A-001']), check('y', ['https://jira.example.com/browse/A-1'])]);
    assert.deepEqual(
      tickets.map((ticket) => [ticket.label, ticket.checks.map((entry) => entry.title)]),
      [['A-1', ['x', 'y']]],
    );
  });
});

describe('the old flaky-suppressions.json', () => {
  const { legacySuppressionsProblem } = require('../flaky-suppressions-lib');

  test('reports the old file while it exists', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'legacy-'));
    try {
      const file = path.join(dir, 'flaky-suppressions.json');
      assert.equal(legacySuppressionsProblem(file), null);
      fs.writeFileSync(file, '{}');
      assert.match(legacySuppressionsProblem(file), /npm run report:flaky:migrate/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the sign-off report and suppressions', () => {
  const { renderReport } = require('../report-template/render');

  test('shows a suppressed check as a known failure in the check list and on its failure card', () => {
    const suppressed = { since: '2026-12-01', until: '2027-01-01', reason: 'known' };
    const check = { title: 'Then x', path: ['Given', 'When'], status: 'failed', req: { bugs: ['BUG-CART-001'], suppressed } };
    const html = renderReport({
      title: 'T',
      app: { name: 'A', description: 'D' },
      reportId: 'r',
      meta: [],
      coverage: { specs: 1, checks: 1, passed: 0, failed: 1, skipped: 0, notExecuted: 0, automationPct: 0, manualPct: 100 },
      specs: [{ file: 'a.spec.js', status: 'failed', priority: 'P2', counts: { checks: 1, passed: 0, failed: 1, skipped: 0, notExecuted: 0 }, refs: [], bugs: ['BUG-CART-001'], checks: [check] }],
      failures: [{ file: 'a.spec.js', path: ['Given'], title: 'Then x', message: 'boom', environment: 'dev / chromium', refs: [], bugs: ['BUG-CART-001'], suppressed, timestamp: '', duration: '1s', screenshots: [] }],
      reportCount: 1,
    });
    assert.equal(html.match(/suppressed since 2026-12-01 until 2027-01-01: known/g).length, 2);
    assert.match(html, /Known failure/);
  });

  test('offers a theme menu whose dark palette applies on screen only, so the PDF stays light', () => {
    const fs = require('fs');
    const path = require('path');
    const html = renderReport({
      title: 'T',
      app: { name: 'A', description: 'D' },
      reportId: 'r',
      meta: [],
      coverage: { specs: 0, checks: 0, passed: 0, failed: 0, skipped: 0, notExecuted: 0, automationPct: 0, manualPct: 0 },
      specs: [],
      failures: [],
      reportCount: 0,
    });
    assert.match(html, /<select id="theme"><option value="system">System<\/option><option value="light">Light<\/option><option value="dark">Dark<\/option><\/select>/);
    assert.ok(html.indexOf('signoff-report.theme') < html.indexOf('<title>'), 'the theme is applied in the head, before the first paint');
    const css = fs.readFileSync(path.join(__dirname, '../report-template/report.css'), 'utf8');
    const darkRules = css.match(/@media screen \{[\s\S]*?\n\}/)[0];
    assert.equal(css.match(/data-theme='dark'/g).length, darkRules.match(/data-theme='dark'/g).length, 'every dark rule sits inside @media screen');
  });
});

describe('manage-flaky-suppressions --json', () => {
  const { runJsonCommand, parseTestKey } = require('../manage-flaky-suppressions');
  const key = 'a.spec.js::Given > When::Then x';

  /** Fakes that record which dashboard action ran with what, over an in-memory excluded-runs file. */
  function fakeDeps() {
    const calls = [];
    const record = (name, fileData) => (file, body, context) => {
      calls.push({ name, body, runs: context.runs.length });
      return fileData ? { fileData: { ...file, excludedRuns: [{ commit: 'c1' }] }, message: name } : { changed: ['a.spec.js'], message: name };
    };
    const deps = {
      calls,
      saved: null,
      actions: { suppressTests: record('suppressTests'), unsuppressTests: record('unsuppressTests'), extendSuppressions: record('extendSuppressions'), excludeRuns: record('excludeRuns', true), restoreRuns: record('restoreRuns', true) },
      specs: {},
      excludedRunsPath: require('path').join(__dirname, '..', 'excluded-runs.json'),
      loadRuns: () => ({ runs: [{ commit: 'c1' }], ledgerError: null }),
      buildModel: () => ({ ci: { primaryScope: 'all', scopes: { all: { tests: [{ key, rate: 0.5, errors: ['boom'] }], suppressions: [] } }, excludedRuns: [], runs: [{ commit: 'c1', failures: [1], stats: {} }] } }),
      loadFile: () => ({ excludedRuns: [] }),
      saveFile: (data) => {
        deps.saved = data;
      },
      today: () => '2026-12-07',
    };
    return deps;
  }

  test('an expiry is a whole number of days from 1 to 365, and empty is refused', () => {
    const { parseExpiryDays } = require('../manage-flaky-suppressions');
    assert.equal(parseExpiryDays('30'), 30);
    for (const value of ['', ' ', '0', '366', '1.5', 'never']) assert.throws(() => parseExpiryDays(value), /time-boxed/, value);
  });

  test('a test key splits into file, context and title, and anything else is refused', () => {
    assert.deepEqual(parseTestKey(key), { file: 'a.spec.js', context: 'Given > When', it: 'Then x' });
    assert.throws(() => parseTestKey('a.spec.js'), /Not a test key/);
  });

  test('each command runs its dashboard action with the flags as the request body', () => {
    const deps = fakeDeps();
    assert.equal(runJsonCommand(['--json', 'list'], deps).tests[0].error, 'boom');
    runJsonCommand(['--json', 'suppress', '--key', key, '--key', key, '--bugs', 'BUG-CART-001', '--days', '7', '--env', 'qa'], deps);
    runJsonCommand(['--json', 'unsuppress', '--key', key], deps);
    const excluded = runJsonCommand(['--json', 'exclude-runs', '--commit', 'c1', '--ticket', 'OPS-1'], deps);
    assert.deepEqual(
      deps.calls.map((call) => [call.name, call.runs]),
      [
        ['suppressTests', 1],
        ['unsuppressTests', 0],
        ['excludeRuns', 1],
      ],
    );
    assert.deepEqual(deps.calls[0].body, { keys: [key, key], bugs: 'BUG-CART-001', reason: undefined, days: '7', env: 'qa' });
    assert.deepEqual(deps.calls[1].body.entries, [{ file: 'a.spec.js', context: 'Given > When', it: 'Then x' }]);
    assert.deepEqual(excluded, { ok: true, message: 'excludeRuns', changed: ['scripts/excluded-runs.json'] });
    assert.deepEqual(deps.saved.excludedRuns, [{ commit: 'c1' }]);
    assert.throws(() => runJsonCommand(['--json', 'frobnicate'], deps), /Unknown command/);
  });
});
