#!/usr/bin/env node
/**
 * Test dashboard, CI job summary: `npm run dashboard:summary`.
 *
 * Writes a short Markdown summary of one CI run to the GitHub Actions job summary ($GITHUB_STEP_SUMMARY), or to
 * standard output elsewhere: the run's result, failures new to the main branch, tests that passed only on a retry, a
 * probable outage, specs that got slower, and what needs action across the history. The full detail stays in the
 * dashboard artifact.
 *
 * When config.json lists other `projects`, a comparison of all of them follows.
 *
 * The run is the ledger entry of this workflow run (GITHUB_RUN_ID and GITHUB_RUN_ATTEMPT), or the newest one.
 *
 * Usage:
 *   npm run dashboard:summary
 *   npm run dashboard:summary -- --no-fetch --output reports/summary.md
 *   npm run dashboard:summary -- --model <owner/repo>=<dashboard-model.json>
 */

const fs = require('fs');
const path = require('path');
const { buildDashboardModel, loadRuns, currentBuildId, WORKSPACE } = require('./model');
const { buildMultiDashboardModel, configuredProjects, parseModelOverrides } = require('./multi/aggregate');
const { renderMultiSummary } = require('./multi/summary');
const { md } = require('./markdown');
const { redactDeep } = require('./redact');

const LIST_LIMIT = 10;

/** Inline code: Markdown escapes do not apply inside backticks, so only backticks and line breaks are removed. */
const code = (value) =>
  `\`${String(value ?? '')
    .replaceAll('`', "'")
    .replaceAll(/\s+/g, ' ')
    .trim()}\``;
const firstLine = (text) => String(text || '').split('\n')[0];
const seconds = (ms) => `${Math.round((ms || 0) / 1000)}s`;
const testLabel = (entry) => `**${md(entry.it)}** — ${code(path.basename(entry.file || ''))}`;

function list(items, render, more) {
  if (items.length === 0) return [];
  const lines = items.slice(0, LIST_LIMIT).map((item) => `- ${render(item)}`);
  const suffix = more ? ' ' + more : '';
  if (items.length > LIST_LIMIT) lines.push(`- …and ${items.length - LIST_LIMIT} more${suffix}`);
  return lines;
}

/** Why a test needs action: over the 25% cap (fix or skip), or its current failing streak. */
function actionLine(test) {
  const why = test.overCap ? `${Math.round(test.rate * 100)}% fail rate, over the 25% cap: fix or skip` : test.streak + ' failing run(s) in a row';
  return `${testLabel(test)}: ${why}`;
}

/**
 * @param {object} model The dashboard model.
 * @param {{ buildId?: string }} [options] The run to summarise; the newest when absent or not found.
 * @returns {string} Markdown.
 */
function renderSummary(model, { buildId } = {}) {
  const lines = ['## Test dashboard summary', ''];
  if (model.ledger.error) return [...lines, `The CI history could not be read: ${md(model.ledger.error.message)}`, ''].join('\n');
  const run = model.ci.runs.find((entry) => buildId && entry.buildId === buildId) || model.ci.runs[0];
  if (!run) return [...lines, 'No CI runs recorded yet.', ''].join('\n');

  // The configured default environment's history, the most telling while other environments may be unstable.
  const scope = model.ci.scopes[model.ci.primaryScope] || model.ci.scopes.all;
  const stats = run.stats || {};
  const newFailures = run.failures.filter((failure) => failure.isNew);
  const knownFailures = run.failures.length - newFailures.length;
  const passedOnRetry = run.retried.filter((entry) => entry.state === 'passed');
  const durations = new Map(scope.durations.map((entry) => [entry.file, entry]));
  const slower = scope.durations.filter((entry) => entry.slower);
  const actionable = scope.tests.filter((test) => test.actionable);
  const review = scope.suppressions.filter((rule) => !['active', 'no-failures'].includes(rule.status));
  const main = scope.stats.main;

  const verdict = run.failures.length ? run.failures.length + ' spec file(s) failed' : 'All spec files passed';
  lines.push(
    `**${verdict}** · ${stats.passed ?? '?'} passed, ${stats.failed ?? '?'} failed, ${stats.pending ?? 0} pending · ${seconds(stats.duration)}`,
    '',
    `Branch ${code(run.branch)} · commit ${code(run.commit)} · environment ${code(run.env || 'unknown')} · ${md(run.timestamp.slice(0, 16).replace('T', ' '))} UTC`,
    '',
  );
  if (run.outage) {
    lines.push(
      `> [!WARNING]`,
      `> ${run.outage.specs} of ${run.outage.failedSpecs} failed spec files share one error, which usually means an environment problem: ${code(run.outage.signature)}. If it was an outage, exclude this run in the dashboard.`,
      '',
    );
  }
  if (newFailures.length) {
    lines.push(`### New failures (${newFailures.length})`, '', `Never seen failing on ${code(model.ci.mainBranch)} before this run: suspect the change first.`, '');
    lines.push(...list(newFailures, (failure) => `${testLabel(failure)}: ${md(firstLine(failure.error)).slice(0, 200)}`), '');
  }
  if (knownFailures) lines.push(`${knownFailures} other failed spec file(s) had failed on ${code(model.ci.mainBranch)} before; see the Flaky tests tab.`, '');
  if (passedOnRetry.length) {
    lines.push(`### Passed only on a retry (${passedOnRetry.length})`, '', 'Flaky: each failed at least once in this run before passing.', '');
    lines.push(...list(passedOnRetry, (entry) => `${testLabel(entry)} (${entry.attempts} attempts)`), '');
  }
  if (slower.length) {
    lines.push(`### Slower specs (${slower.length})`, '', '| Spec | This run | Median before |', '| --- | --- | --- |');
    lines.push(...slower.slice(0, LIST_LIMIT).map((entry) => `| ${code(entry.file)} | ${seconds(durations.get(entry.file).latest)} | ${seconds(entry.median)} |`), '');
  }
  const ofDefault = model.ci.primaryScope === 'all' ? '' : ` of ${code(model.ci.primaryScope)}, the default environment`;
  const onMain = main ? `${main.averagePassRate}% on ${code(model.ci.mainBranch)} (${scope.mainRuns} runs), ` : '';
  lines.push(`### Across the CI history${ofDefault}`, '');
  lines.push(`- Pass rate: ${onMain}${scope.stats.all.averagePassRate}% on all branches (${scope.totalRuns} runs)`);
  lines.push(`- Flaky result rate: ${scope.stats.all.flakyResultRate}% excl. suppressed (target 0%), ${scope.stats.all.flakyResultRateAll}% incl. suppressed`);
  if (model.ci.environments.length > 1) {
    const envs = model.ci.environments.map((row) => `${md(row.env)} ${row.passRateAll}% (${row.runs} runs)${row.cleanest ? ', cleanest' : ''}`);
    lines.push(`- Pass rate by environment: ${envs.join('; ')}`);
  }
  lines.push(`- Need action (regressions or >25% fail rate): ${actionable.length}${actionable.length ? '' : ' (nothing failing now)'}`);
  lines.push(...list(actionable, actionLine).map((line) => `  ${line}`));
  lines.push(`- Total suppressions: ${scope.suppressions.length} (${scope.suppressions.length - review.length} active, ${review.length} to review)`);
  lines.push(...list(review, (rule) => `${md(rule.ticket)}: ${testLabel(rule)} (${rule.status})`).map((line) => `  ${line}`));
  lines.push('', `_Full detail${run.failures.length ? ', with the screenshots of this run' : ''}: download the \`test-dashboard\` artifact of this run and open \`dashboard.html\`._`, '');
  return lines.join('\n');
}

function argValue(argv, flag) {
  const index = argv.indexOf(flag);
  return index !== -1 ? argv[index + 1] : undefined;
}

function main() {
  const argv = process.argv.slice(2);
  const fetch = !argv.includes('--no-fetch');
  const model = redactDeep(buildDashboardModel(loadRuns({ fetch })));
  const projects = configuredProjects();
  const parts = [renderSummary(model, { buildId: currentBuildId() || undefined })];
  if (projects.others.length) parts.push(renderMultiSummary(buildMultiDashboardModel({ localModel: model, projects, overrides: parseModelOverrides(argv), fetch })));
  const markdown = parts.join('\n');
  const output = argValue(argv, '--output') ? path.resolve(WORKSPACE, argValue(argv, '--output')) : process.env.GITHUB_STEP_SUMMARY;
  if (!output) {
    process.stdout.write(`${markdown}\n`);
    return;
  }
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.appendFileSync(output, `${markdown}\n`);
  console.log(`Summary written to ${path.relative(process.cwd(), output) || output}`);
}

module.exports = { renderSummary };

if (require.main === module) main();
