#!/usr/bin/env node
/**
 * Consolidated multi-project dashboard Markdown summary: `npm run dashboard:multi:summary`.
 *
 * Prints a cross-project Markdown summary (per-project pass/flaky rates, total actionable items,
 * and worst offenders) to `$GITHUB_STEP_SUMMARY` when set, or to stdout / `--output <path>`.
 *
 * Usage:
 *   npm run dashboard:multi:summary
 *   npm run dashboard:multi:summary -- --offline --model other-project=/path/to/dashboard-model.json
 */

const fs = require('node:fs');
const path = require('node:path');
const { WORKSPACE } = require('../model');
const { md } = require('../summary');
const { buildMultiDashboardModel, parseModelOverrides, DEFAULT_CONFIG_PATH } = require('./aggregate');

const WORST_OFFENDERS_LIMIT = 10;

const fmtRate = (value) => (value === null || value === undefined ? '—' : `${Number(value).toFixed(1)}%`);
const fmtPct01 = (value) => `${(Number(value || 0) * 100).toFixed(1)}%`;

function latestStatus(project) {
  if (!project.available) return 'Unavailable';
  if (!project.latestRun) return 'No runs';
  return project.latestRun.status === 'passed' ? 'Passed' : `Failed (${project.latestRun.failed})`;
}

/**
 * Render the cross-project Markdown summary from an aggregated multi-dashboard model.
 * @param {object} model
 * @returns {string}
 */
function renderMultiSummary(model) {
  const lines = [
    `## ${md(model.title || 'Consolidated Test Dashboard')} summary`,
    '',
    `**${model.totals.loadedProjects}/${model.totals.projects} projects loaded** · ` +
      `${model.totals.actionableCount} actionable test(s) · ` +
      `${model.totals.suppressionCount} suppression(s) (${model.totals.expiredOrLapsedCount} expired/lapsed) · ` +
      `${model.totals.coverageGapCount} coverage gap(s) · ` +
      `${model.totals.openBugCount} open bug(s)`,
    '',
    '| Project | Latest run | Pass rate (main / all) | Flaky (excl. / incl.) | Actionable | Suppressions (exp/lapsed) | Coverage gaps | Open bugs |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ];
  for (const p of model.projects) {
    lines.push(
      `| ${md(p.name)} | ${latestStatus(p)} | ${fmtRate(p.passRateMain)} / ${fmtRate(p.passRateAll)} | ` +
        `${fmtRate(p.flakyRateExclSuppressed)} / ${fmtRate(p.flakyRateInclSuppressed)} | ` +
        `${p.actionableCount} | ${p.suppressionCount} (${p.expiredOrLapsedCount}) | ${p.coverageGapCount} | ${p.openBugCount} |`,
    );
  }
  lines.push('');

  const missing = model.projects.filter((p) => !p.available);
  if (missing.length) {
    lines.push('### Unavailable projects', '');
    for (const p of missing) lines.push(`- **${md(p.name)}**: ${md(p.error || 'No model available')}`);
    lines.push('');
  }

  const offenders = model.flakyTests.filter((t) => t.actionable).slice(0, WORST_OFFENDERS_LIMIT);
  if (offenders.length) {
    lines.push(`### Worst offenders across projects (top ${offenders.length} actionable)`, '');
    for (const test of offenders) {
      const file = path.basename(test.file || '');
      lines.push(`- **[${md(test.projectName)}]** ${md(test.it)} (\`${file}\`) — ${fmtPct01(test.rate)} (${test.count}/${test.totalRuns} runs, streak ${test.streak})`);
    }
    lines.push('');
  } else {
    lines.push('No actionable failing tests across loaded projects.', '');
  }

  lines.push('_Download the `multi-dashboard` artifact and open `multi-dashboard.html` for the full interactive view._', '');
  return lines.join('\n');
}

function flagValue(argv, flag) {
  const index = argv.indexOf(flag);
  return index !== -1 && argv[index + 1] ? argv[index + 1] : null;
}

function main() {
  const argv = process.argv.slice(2);
  const modelJson = flagValue(argv, '--from-json');
  const model = modelJson
    ? JSON.parse(fs.readFileSync(path.resolve(WORKSPACE, modelJson), 'utf8'))
    : buildMultiDashboardModel({
        configPath: flagValue(argv, '--config') || DEFAULT_CONFIG_PATH,
        overrides: parseModelOverrides(argv),
        noFetch: argv.includes('--no-fetch'),
        offline: argv.includes('--offline'),
      });

  const markdown = renderMultiSummary(model);
  const outputArg = flagValue(argv, '--output');
  const target = outputArg ? path.resolve(WORKSPACE, outputArg) : process.env.GITHUB_STEP_SUMMARY;

  if (!target) {
    process.stdout.write(`${markdown}\n`);
    return;
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.appendFileSync(target, `${markdown}\n`);
  console.log(`Multi-dashboard summary written to ${path.relative(process.cwd(), target) || target}`);
}

module.exports = { renderMultiSummary };

if (require.main === module) main();
