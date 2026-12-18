/**
 * The "All projects" part of the CI job summary: pass and flaky rates per project, and the tests that most need action.
 * `npm run dashboard:summary` adds it when config.json lists other `projects`.
 */

const path = require('node:path');
const { md } = require('../markdown');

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
    '## All projects',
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

  return lines.join('\n');
}

module.exports = { renderMultiSummary };
