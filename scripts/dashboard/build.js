#!/usr/bin/env node
/**
 * Test dashboard, static export: `npm run dashboard:build`.
 *
 * Writes one self-contained, read-only HTML file with the same views as the live dashboard, for people without a
 * checkout. CI builds it after the tests and uploads it as an artifact. Suppression actions need the live dashboard.
 *
 * Usage:
 *   npm run dashboard:build
 *   npm run dashboard:build -- --output reports/dashboard.html --no-fetch
 *
 * Flags:
 *   --output <path>  Output file (default reports/dashboard.html).
 *   --no-fetch       Read the last fetched ledger without contacting the remote.
 */

const fs = require('fs');
const path = require('path');
const { buildDashboardModel, loadRuns, WORKSPACE } = require('./model');
const { renderPage } = require('./page');

function main() {
  const argv = process.argv.slice(2);
  const index = argv.indexOf('--output');
  const output = path.resolve(WORKSPACE, index !== -1 && argv[index + 1] ? argv[index + 1] : 'reports/dashboard.html');
  const ledger = loadRuns({ fetch: !argv.includes('--no-fetch') });
  if (ledger.ledgerError) console.warn(`  WARNING: ${ledger.ledgerError.message} The CI tabs will be empty.`);

  const model = buildDashboardModel(ledger);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, renderPage({ mode: 'static', model }));

  const scope = model.ci.scopes.all;
  console.log('\nTest dashboard (static)\n');
  console.log(`  CI runs:        ${model.ledger.runs}`);
  console.log(`  Failing tests:  ${scope.tests.length} (${scope.tests.filter((test) => test.actionable).length} need action)`);
  console.log(`  Local reports:  ${model.local.reportCount}`);
  console.log(`  Plan items:     ${model.plan.length}`);
  console.log(`  Written:        ${path.relative(WORKSPACE, output)}\n`);
}

main();
