/**
 * Tests for the temporary scripts/migrate-flaky-suppressions.js. The script deletes this file with itself when it runs
 * in a project, so the other test files must not need it.
 */
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

describe('migration of flaky-suppressions.json', () => {
  const { planMigration, bugsFromTicket, removeMigration, NPM_SCRIPT, OWN_FILES } = require('../migrate-flaky-suppressions');
  const staticSpecs = new Map([
    [
      'cypress/integration/ui/cart.ui.spec.js',
      [
        { path: ['Cart: Given', 'Cart: When empty'], title: 'Cart: Then x' },
        { path: ['Cart: Given', 'Cart: When full'], title: 'Cart: Then x' },
      ],
    ],
  ]);

  test('turns a ticket into bugs: tracker URLs and bug-log ids as they are, other ids through ticketUrl', () => {
    assert.deepEqual(bugsFromTicket('BUG-CART-001, https://jira.example.com/browse/A-1'), ['BUG-CART-001', 'https://jira.example.com/browse/A-1']);
    assert.deepEqual(bugsFromTicket('A-2', 'https://jira.example.com/browse/{id}'), ['https://jira.example.com/browse/A-2']);
    assert.deepEqual(bugsFromTicket('A-2'), []);
  });

  test('places each test suppression on its one test, moves excluded runs, and keeps what it cannot place', () => {
    const plan = planMigration(
      {
        suppressions: [
          { file: 'integration/ui/cart.ui.spec.js', context: 'When empty', it: 'Cart: Then x', ticket: 'BUG-CART-001', reason: 'known', suppressedAt: '2026-09-01', expiresAt: '2026-10-01' },
          { file: 'integration/ui/cart.ui.spec.js', it: 'Cart: Then x', ticket: 'BUG-CART-001' },
          { file: 'gone.spec.js', it: 'Cart: Then x', ticket: 'BUG-CART-001' },
          { file: 'cart.ui.spec.js', context: 'When full', it: 'Cart: Then x', ticket: 'OPS-1' },
        ],
        runSuppressions: [
          { commit: 'abc', reason: 'outage', ticket: 'OPS-2', suppressedAt: '2026-09-02' },
          { commit: 'old', reason: 'outage', ticket: 'OPS-3' },
        ],
      },
      { staticSpecs, today: '2026-12-07', excludedRuns: [{ commit: 'old' }] },
    );
    assert.deepEqual(plan.tests, [
      {
        target: { file: 'cypress/integration/ui/cart.ui.spec.js', context: ['Cart: Given', 'Cart: When empty'], it: 'Cart: Then x' },
        fields: { since: '2026-09-01', until: '2026-10-01', reason: 'known', bugs: ['BUG-CART-001'] },
      },
    ]);
    assert.deepEqual(plan.runs, [{ commit: 'abc', reason: 'outage', ticket: 'OPS-2', excludedAt: '2026-09-02' }]);
    assert.deepEqual(
      plan.unresolved.map((entry) => entry.reason.split(';')[0]),
      ['2 tests match', 'no spec file matches', 'ticket "OPS-1" is not a tracker URL or BUG id, and config.json has no ticketUrl to build one'],
    );
  });

  test('gives a rule with no valid expiry one 30 days after the later of its start and today', () => {
    const { defaultUntil } = require('../migrate-flaky-suppressions');
    const [file] = staticSpecs.keys();
    const rule = (fields) => ({ file, context: 'When empty', it: 'Cart: Then x', ticket: 'BUG-CART-001', ...fields });
    const until = (fields) => planMigration({ suppressions: [rule(fields)] }, { staticSpecs, today: '2026-12-07' }).tests[0].fields.until;
    assert.equal(until({ suppressedAt: '2026-09-01' }), '2027-01-06', 'none: 30 days from today');
    assert.equal(until({ suppressedAt: '2026-09-01', expiresAt: 'soon' }), '2027-01-06', 'invalid');
    assert.equal(until({ suppressedAt: '2026-09-01', expiresAt: '2026-08-01' }), '2027-01-06', 'before its start');
    assert.equal(until({ suppressedAt: '2026-12-20' }), '2027-01-19', 'from a start after today');
    assert.equal(defaultUntil('2026-12-07', '2026-12-07'), '2027-01-06');
  });

  test('removes its own files and npm script, and keeps the other scripts', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'migration-'));
    try {
      for (const file of OWN_FILES) {
        fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        fs.writeFileSync(path.join(root, file), '');
      }
      fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ scripts: { test: 'x', [NPM_SCRIPT]: 'y' } }));
      removeMigration(root);
      assert.deepEqual(
        OWN_FILES.filter((file) => fs.existsSync(path.join(root, file))),
        [],
      );
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts, { test: 'x' });
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
