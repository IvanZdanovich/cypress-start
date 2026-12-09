#!/usr/bin/env node
/**
 * Check bug references: `npm run check:references`.
 *
 * Fails when the bug log and the specs disagree: a logged bug no spec references, a referenced bug the log does not
 * have or has closed, one tracker ticket written as two URLs, or a suppression without a bug. See
 * bug-references-lib.js for the rules.
 */

const fs = require('fs');
const path = require('path');
const { referenceProblems, trackerTickets } = require('./bug-references-lib');
const { suppressionsFromSpecs } = require('./spec-suppressions-lib');
const { legacySuppressionsProblem } = require('./flaky-suppressions-lib');
const signoff = require('./generate-signoff-report');

const WORKSPACE = path.resolve(__dirname, '..');
const BUG_LOG_PATH = path.join(WORKSPACE, 'bug-log/bug-log.json');

function main() {
  const bugs = fs.existsSync(BUG_LOG_PATH) ? JSON.parse(fs.readFileSync(BUG_LOG_PATH, 'utf8')) : [];
  const specs = signoff.parseStaticSpecs();
  const checks = [...specs].flatMap(([file, entries]) => entries.map((check) => ({ file, title: check.title, req: signoff.effectiveReq(check) })));
  const legacy = legacySuppressionsProblem();
  const problems = [...referenceProblems({ bugs, checks, suppressions: suppressionsFromSpecs(specs, signoff.effectiveReq) }), ...(legacy ? [{ kind: 'legacy', message: legacy }] : [])];
  if (problems.length === 0) {
    console.log(`OK   ${trackerTickets(checks).length} tracker ticket(s) and ${bugs.length} logged bug(s) agree with the specs' req({ bugs }).`);
    return;
  }
  console.error(`FAIL ${problems.length} bug reference problem(s):`);
  for (const problem of problems) console.error(`  - ${problem.message}`);
  process.exitCode = 1;
}

main();
