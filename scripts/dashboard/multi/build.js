#!/usr/bin/env node
/**
 * Consolidated multi-project dashboard build: `npm run dashboard:multi:build`.
 *
 * Aggregates `dashboard-model.json` across every project listed in `scripts/dashboard/multi/config.json`
 * and writes one self-contained, read-only HTML file (`reports/multi-dashboard.html`).
 *
 * Usage:
 *   npm run dashboard:multi:build
 *   npm run dashboard:multi:build -- --output reports/multi-dashboard.html --json reports/multi-dashboard-model.json
 *   npm run dashboard:multi:build -- --offline --model other-project=../other-automation-tests/reports/dashboard-model.json
 *
 * Flags:
 *   --output <path>        HTML output path (default reports/multi-dashboard.html).
 *   --json <path>          Optional aggregated JSON output path.
 *   --config <path>        Config JSON path (default scripts/dashboard/multi/config.json).
 *   --model <id>=<path>    Override a project's dashboard-model.json with a local file (repeatable).
 *   --no-fetch             Do not git-fetch origin/test-results for the local self project.
 *   --offline              Do not contact GitHub APIs; use only local/override models.
 */

const fs = require('node:fs');
const path = require('node:path');
const { WORKSPACE } = require('../model');
const { buildMultiDashboardModel, parseModelOverrides, DEFAULT_CONFIG_PATH } = require('./aggregate');
const { renderPage } = require('../page');

function flagValue(argv, flag) {
  const index = argv.indexOf(flag);
  return index !== -1 && argv[index + 1] ? argv[index + 1] : null;
}

function main() {
  const argv = process.argv.slice(2);
  const output = path.resolve(WORKSPACE, flagValue(argv, '--output') || 'reports/multi-dashboard.html');
  const jsonArg = flagValue(argv, '--json');
  const configPath = flagValue(argv, '--config') || DEFAULT_CONFIG_PATH;
  const overrides = parseModelOverrides(argv);
  const noFetch = argv.includes('--no-fetch');
  const offline = argv.includes('--offline');

  const model = buildMultiDashboardModel({ configPath, overrides, noFetch, offline });

  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, renderPage({ mode: 'static', model, title: model.title || 'Consolidated Test Dashboard' }));

  if (jsonArg) {
    const jsonOutput = path.resolve(WORKSPACE, jsonArg);
    fs.mkdirSync(path.dirname(jsonOutput), { recursive: true });
    fs.writeFileSync(jsonOutput, `${JSON.stringify(model, null, 2)}\n`);
  }

  console.log('\nConsolidated multi-project dashboard\n');
  for (const project of model.projects) {
    const status = project.available ? `ok (${project.source}, ${project.totalRuns} runs, ${project.actionableCount} actionable)` : `unavailable (${project.error})`;
    console.log(`  - ${project.name}: ${status}`);
  }
  console.log(`\n  Total actionable: ${model.totals.actionableCount}`);
  console.log(`  Coverage gaps:    ${model.totals.coverageGapCount}`);
  console.log(`  Plan items:       ${model.totals.planItemCount}`);
  console.log(`  Written:          ${path.relative(WORKSPACE, output)}`);
  if (jsonArg) console.log(`  Model JSON:       ${path.relative(WORKSPACE, path.resolve(WORKSPACE, jsonArg))}`);
  console.log('');
}

if (require.main === module) main();
