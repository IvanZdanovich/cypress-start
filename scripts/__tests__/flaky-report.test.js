/**
 * The flaky report's four metrics: the flaky result rate excluding suppressed failures (QA efficiency), the same rate
 * including them (suite instability), Action Required (regressions, and tests over the 25% cap even when suppressed),
 * and the total of suppressions.
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const flaky = require('../analyze-flaky-tests');

const SPEC = 'specs/cart.spec.js';
const failure = (it) => ({ file: SPEC, context: ['Cart: Given', 'Cart: When'], it, error: 'boom' });

/** Eight main-branch runs of four spec files: "Often" fails in runs 0, 2 and 4 (37.5%), "Once" in run 1, "Undated" in run 6. */
function fixtureRuns() {
  return Array.from({ length: 8 }, (_, index) => ({
    runId: `r${index}`,
    timestamp: `2026-11-0${index + 1}T02:00:00.000Z`,
    branch: 'main',
    commit: `c${index}`,
    env: 'dev',
    specFiles: 4,
    failures: [...([0, 2, 4].includes(index) ? [failure('Cart: Then Often')] : []), ...(index === 1 ? [failure('Cart: Then Once')] : []), ...(index === 6 ? [failure('Cart: Then Undated')] : [])],
  }));
}

const rule = (it, expiresAt) => ({ file: SPEC, context: 'Cart: Given > Cart: When', it, ticket: 'https://jira.example.com/browse/CART-1', reason: 'known', expiresAt });
const RULES = [rule('Cart: Then Often', '2026-12-31'), rule('Cart: Then Once', '2026-11-01'), rule('Cart: Then Undated', undefined)];

function report(rules = RULES) {
  const runs = fixtureRuns();
  const { activeMap, suppressedMap } = flaky.partitionBySuppressions(flaky.aggregateFailures(runs), rules);
  return { activeMap, suppressedMap, text: flaky.generateReport(runs, activeMap, suppressedMap, [], 'now', rules.length) };
}

describe('flaky report: suppressions', () => {
  test('only a dated suppression that has not lapsed masks its failures', () => {
    const data = { lastFailed: '2026-11-05T00:00:00Z' };
    assert.equal(flaky.ruleStillMasks({ expiresAt: '2026-11-05' }, data), true, 'failing on the end date still masks');
    assert.equal(flaky.ruleStillMasks({ expiresAt: '2026-11-04' }, data), false, 'failing after it lapses');
    assert.equal(flaky.ruleStillMasks({}, data), false, 'no until masks nothing');
    const { suppressedMap, activeMap } = report();
    assert.deepEqual(
      [...suppressedMap.values()].map(({ data: entry }) => entry.it),
      ['Cart: Then Often'],
    );
    assert.deepEqual([...activeMap.values()].map((entry) => entry.it).toSorted(), ['Cart: Then Once', 'Cart: Then Undated']);
  });

  test('the 25% cap is a strict upper bound', () => {
    assert.equal(flaky.MAX_SUPPRESSION_FAIL_RATE, 0.25);
    assert.equal(flaky.isOverSuppressionCap({ count: 2 }, 8), false, 'exactly 25% may be suppressed');
    assert.equal(flaky.isOverSuppressionCap({ count: 3 }, 8), true);
    assert.equal(flaky.isOverSuppressionCap({ count: 1 }, 0), false, 'no runs, no rate');
  });
});

describe('flaky report: the four metrics', () => {
  test('a suppressed test over the cap leaves the rate excl. suppressed but stays in Action Required', () => {
    const { text } = report();
    // Excl. suppressed: "Once" (lapsed) and "Undated" (no until) count, 2 of 32 spec-file results; incl.: 5 of 32.
    assert.match(text, /\*\*Flaky result rate \(excl\. suppressed\):\*\* 6\.25% \(target 0%\)/);
    assert.match(text, /\*\*Flaky result rate \(incl\. suppressed\):\*\* 15\.63%/);
    assert.match(text, /\*\*Action required \(regressions or >25% fail rate\):\*\* 1/);
    const actionRequired = text.slice(text.indexOf('### Action Required'), text.indexOf('### Flaky Tests'));
    assert.match(actionRequired, /Cart: Then Often — ⚠️ >25% fail rate \(suppressed\) — fix or skip/);
    assert.doesNotMatch(actionRequired, /Then Once|Then Undated/);
  });

  test('a lapsed suppression counts against the rate excl. suppressed again', () => {
    const valid = report([rule('Cart: Then Often', '2026-12-31'), rule('Cart: Then Once', '2026-12-31')]).text;
    const lapsed = report([rule('Cart: Then Often', '2026-12-31'), rule('Cart: Then Once', '2026-11-01')]).text;
    assert.match(valid, /\(excl\. suppressed\):\*\* 3\.13%/, 'only "Undated" counts');
    assert.match(lapsed, /\(excl\. suppressed\):\*\* 6\.25%/, '"Once" counts again');
  });

  test('totals the suppression rules, the failures they mask, and those over the cap', () => {
    const { text } = report();
    assert.match(text, /- \*\*Total suppressions:\*\* 3 rule\(s\), 1 matching ledger failures, 1 over the 25% cap\n/);
    assert.match(text, /- \*\*Total suppressions:\*\* 3 rule\(s\), 1 matching ledger failures, 1 over the 25% cap; 0 excluded run\(s\)/);
  });

  test('an unsuppressed test over the cap needs action too', () => {
    const runs = fixtureRuns();
    const fullMap = flaky.aggregateFailures(runs);
    const actionable = flaky.computeActionable([...fullMap], flaky.analyzeRecency(runs, fullMap), runs.length);
    assert.deepEqual(
      actionable.map(([, data]) => data.it),
      ['Cart: Then Often'],
    );
  });
});
