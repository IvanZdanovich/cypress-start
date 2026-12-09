#!/usr/bin/env node
/**
 * Test dashboard, CI job summary: `npm run dashboard:summary`.
 *
 * Writes a short Markdown summary of one CI run to the GitHub Actions job summary ($GITHUB_STEP_SUMMARY), or to
 * standard output elsewhere: the run's result, failures new to the main branch, tests that passed only on a retry, a
 * probable outage, specs that got slower, and what needs action across the history. The full detail stays in the
 * dashboard artifact.
 *
 * The run is the ledger entry of this workflow run (GITHUB_RUN_ID and GITHUB_RUN_ATTEMPT), or the newest one.
 *
 * Usage:
 *   npm run dashboard:summary
 *   npm run dashboard:summary -- --no-fetch --output reports/summary.md
 */

const fs = require('fs');
const path = require('path');
const { buildDashboardModel, loadRuns, currentBuildId, WORKSPACE } = require('./model');

const LIST_LIMIT = 10;

/** Text safe inside a Markdown table cell or list item: no markup, no line breaks. */
function md(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .replace(/[\\`*_[\]<>|#]/g, (char) => `\\${char}`)
    .trim();
}

/** Inline code: Markdown escapes do not apply inside backticks, so only backticks and line breaks are removed. */
const code = (value) =>
  `\`${String(value ?? '')
    .replace(/`/g, "'")
    .replace(/\s+/g, ' ')
    .trim()}\``;
const firstLine = (text) => String(text || '').split('\n')[0];
const seconds = (ms) => `${Math.round((ms || 0) / 1000)}s`;
const testLabel = (entry) => `**${md(entry.it)}** — ${code(path.basename(entry.file || ''))}`;

function list(items, render, more) {
  if (items.length === 0) return [];
  const lines = items.slice(0, LIST_LIMIT).map((item) => `- ${render(item)}`);
  if (items.length > LIST_LIMIT) lines.push(`- …and ${items.length - LIST_LIMIT} more${more ? ` ${more}` : ''}`);
  return lines;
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
  const review = scope.suppressions.filter((rule) => rule.status === 'expired' || rule.status === 'lapsed');
  const main = scope.stats.main;

  lines.push(
    `**${run.failures.length ? `${run.failures.length} spec file(s) failed` : 'All spec files passed'}** · ${stats.passed ?? '?'} passed, ${stats.failed ?? '?'} failed, ${stats.pending ?? 0} pending · ${seconds(stats.duration)}`,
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
  lines.push(`### Across the CI history${model.ci.primaryScope !== 'all' ? ` of ${code(model.ci.primaryScope)}, the default environment` : ''}`, '');
  lines.push(`- Pass rate: ${main ? `${main.averagePassRate}% on ${code(model.ci.mainBranch)} (${scope.mainRuns} runs), ` : ''}${scope.stats.all.averagePassRate}% on all branches (${scope.totalRuns} runs)`);
  lines.push(`- Flaky result rate: ${scope.stats.all.flakyResultRate}%`);
  if (model.ci.environments.length > 1) {
    const envs = model.ci.environments.map((row) => `${md(row.env)} ${row.passRateAll}% (${row.runs} runs)${row.cleanest ? ', cleanest' : ''}`);
    lines.push(`- Pass rate by environment: ${envs.join('; ')}`);
  }
  lines.push(`- Need action: ${actionable.length}${actionable.length ? '' : ' (nothing failing now)'}`);
  lines.push(...list(actionable, (test) => `${testLabel(test)}: ${test.streak} failing run(s) in a row`).map((line) => `  ${line}`));
  lines.push(`- Suppressions to review: ${review.length}`);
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
  const model = buildDashboardModel(loadRuns({ fetch: !argv.includes('--no-fetch') }));
  const markdown = renderSummary(model, { buildId: currentBuildId() || undefined });
  const output = argValue(argv, '--output') ? path.resolve(WORKSPACE, argValue(argv, '--output')) : process.env.GITHUB_STEP_SUMMARY;
  if (!output) {
    process.stdout.write(`${markdown}\n`);
    return;
  }
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.appendFileSync(output, `${markdown}\n`);
  console.log(`Summary written to ${path.relative(process.cwd(), output) || output}`);
}

module.exports = { renderSummary, md };

if (require.main === module) main();
