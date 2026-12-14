# Flaky test analysis

Scripts: `scripts/collect-test-results.js`, `scripts/analyze-flaky-tests.js`, `scripts/manage-flaky-suppressions.js`

Persists CI test outcomes across runs in a JSONL ledger on a dedicated orphan branch (`test-results`), then identifies
tests that fail intermittently. Collection is CI-only (`CI=true` guard) — local runs are excluded to keep the ledger
free of non-reproducible data. The orphan branch keeps test history separate from code history and avoids touching
protected branches.

## How it works

1. **Collect** (`scripts/collect-test-results.js`, CI-only) reads mochawesome JSON reports from
   `cypress/reports/separate-reports/`, extracts stats and failures, and commits a new ledger line to the `test-results`
   orphan branch using git plumbing (no working-tree changes)
2. **Analyze** (`report:flaky`, local or CI) fetches `origin/test-results`, reads the ledger via
   `git show`, groups failures by test title, classifies each as flaky / consistent / rare, and writes
   `reports/flaky-tests.md`. Pass `--env <env>` to scope analysis to a single environment; omit it to combine all
   environments.

## Usage

Collection runs automatically in CI. Analysis can be run locally against the committed ledger.

```bash
# Generate the flaky test report from accumulated CI data (all environments)
npm run report:flaky

# Scope the report to a single environment
npm run report:flaky:qa   # writes reports/flaky-tests-qa.md
npm run report:flaky:dev  # writes reports/flaky-tests-dev.md
npm run report:flaky:all  # writes reports/flaky-tests-all.md

# Analyze only the last 30 runs
node scripts/analyze-flaky-tests.js --last 30

# Filter to one environment directly
node scripts/analyze-flaky-tests.js --env qa

# Treat a different branch as the trunk for the excl./incl. non-main split
node scripts/analyze-flaky-tests.js --main-branch develop

# Write report to a custom location
node scripts/analyze-flaky-tests.js --output path/to/report.md
```

The `--env` filter matches each ledger run's `env` field. The report header states which environment it covers (or
`all environments` when unscoped). With `--env` set and no `--output`, the default filename is
`reports/flaky-tests-<env>.md`, so an env-scoped run never overwrites the combined report.

The `--main-branch` flag (default `main`, also `RESULTS_MAIN_BRANCH` env) names the trunk branch. Every headline rate is
reported for two run scopes: **excl. non-main** (trunk-only) and **incl. non-main** (all branches).
See [Branch breakdown](#branch-breakdown).

Prefer env-scoped analysis for the Action Required section. Recency signals (streak, failing-now) read the ledger in run
order, so an unscoped report can interleave `qa` and `dev` runs and blur a streak across environments. Scoping to one
env keeps the timeline coherent.

## Storage

The ledger (`test-run-history.jsonl`) lives on the orphan `test-results` branch — not on `main` or feature branches.

- **No branch protection conflicts** — CI pushes to an unprotected branch
- **Clean separation** — test history doesn't pollute code commit history
- **No merge conflicts** — the ledger never intersects with feature work
- **Local access** — `git fetch origin test-results` then `npm run report:flaky`

## Ledger format

One JSON object per line, one line per CI run:

```json
{
  "runId": "2024-01-15-abc1234-qa-4821-1",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "branch": "main",
  "commit": "abc1234",
  "buildId": "4821-1",
  "env": "qa",
  "specFiles": 42,
  "stats": {
    "total": 300,
    "passed": 297,
    "failed": 2,
    "pending": 1,
    "skipped": 0,
    "duration": 180000
  },
  "failures": [
    {
      "file": "cypress/integration/api/module.api.spec.js",
      "context": ["Module.Sub: Given preconditions", "Module.Sub.Retrieve.GET: When retrieving"],
      "it": "Module.Sub.Retrieve.GET: Then retrieves correctly",
      "duration": 5000,
      "error": "Expected 200 but got 500"
    }
  ],
  "retried": [
    {
      "file": "cypress/integration/ui/cart-page.ui.spec.js",
      "context": ["CartPage: Given user on Cart page", "CartPage.STANDARD: When user removes an item"],
      "it": "CartPage.STANDARD: Then the badge count drops",
      "attempts": 2,
      "state": "passed"
    }
  ],
  "specDurations": { "cypress/integration/api/module.api.spec.js": 41000 }
}
```

Only the **first failure per spec file** is recorded — tests within a file are dependent on previous ones, so subsequent
failures are unreliable. Each failure includes `file`, `context` (describe/context block titles), and
`it` (test title) for precise location.

Since 3.0.0, two fields feed the [test dashboard](dashboard.md); older runs without them are still read:

- `retried`: every test that needed more than one attempt, with `state` `passed` (it passed on a retry, so it never
  appears in `failures`) or `failed` (every attempt failed). Cypress's mochawesome report shows a retried pass as a
  plain pass, so `setupRetryRecording` in `config/cypress.base.config.js` writes these to `cypress/reports/retries/`.
  Retries are off (`retries: 0`), so nothing is recorded unless they are enabled; a test that passed on its retry
  would keep the run green and be recorded only here.
- `specDurations`: how long each spec file ran, in milliseconds.

## Retention

The ledger is a **rolling window** of the most recent runs. After appending a new run, the collector keeps the newest
`MAX_RUNS` lines (default **100** — the new run plus the previous 99) and prunes anything older, in the same atomic
push. This bounds the ledger file size and keeps `git show` / analysis fast regardless of project age.

- **Default:** 100 runs. Override with `--max-runs <N>` or the `RESULTS_MAX_RUNS` env var.
- **Disable:** set `--max-runs 0` (or `RESULTS_MAX_RUNS=0`) for an unbounded ledger.
- **Concurrency-safe:** pruning rides on the existing fetch → dedup → retry loop, so parallel pipelines converge on the
  same trimmed state.
- **Scope:** retention trims the ledger _file content_. Commit history is bounded separately (see below).

```bash
# Keep only the last 50 runs
node scripts/collect-test-results.js --max-runs 50

# Equivalent via env
RESULTS_MAX_RUNS=50 node scripts/collect-test-results.js
```

## Commit history

The `test-results` branch is kept as a **single rolling orphan commit** — never a growing parent chain — so its commit
history is permanently bounded to one commit regardless of how many runs accumulate. This is safe because the ledger
file is self-contained: it already holds the last `MAX_RUNS` runs, and every entry is self-describing (`runId`,
`timestamp`, `commit`, `buildId`).

Each collect run rebuilds the branch tip via git plumbing (`commit-tree` with no parent) and replaces it with
`git push --force-with-lease`. The lease is a compare-and-swap against the fetched tip: if a parallel pipeline pushed in
between, the push is rejected (`stale info`) and the retry loop re-fetches, re-applies retention, and rebuilds — so the
single-commit design loses neither data nor concurrency safety. Per-run audit trail is preserved in the entry fields,
not in git history.

## Classification

- **Flaky** (10%–79% fail rate) — fails intermittently; investigate.
- **Consistent** (≥ 80%) — fails in most runs; likely broken, not flaky.
- **Rare** (< 10%) — failed once or twice; may be environment noise.

The **flaky result rate** in the summary quantifies this at the execution level: the count of failure occurrences from
flaky-classified tests, divided by total spec-file executions across rated runs, expressed as a percentage. It is
reported in two variants: **excl. suppressed** counts only actionable failures and is the QA efficiency headline,
while **incl. suppressed** also counts suppressed failures for a gross view. Suppressed whole-run incidents and legacy (no `specFiles`) runs are excluded from
both variants, keeping numerator and denominator on a consistent execution pool.

## Branch breakdown

Each CI run records the `branch` it executed on. The trunk branch is `main` by default (override with
`--main-branch` or `RESULTS_MAIN_BRANCH`); any other branch — a feature or PR branch — is **non-main**.

A run whose branch is **unmentioned** — empty, `unknown`, or a detached `HEAD` (how CI reports a checkout that isn't on
a named branch) — is treated as the trunk. The collector resolves the real branch from CI env vars (Azure
`BUILD_SOURCEBRANCH` / PR source, GitHub `GITHUB_REF_NAME`, etc.), so feature/PR runs are recorded with their actual
branch rather than a useless `HEAD`.

The report computes every headline rate (average pass rate, overall run probability, and both flaky result rates) over
two run scopes:

- **Excl. non-main** — trunk-only. Feature/PR-branch runs are dropped. **This is the primary target**: the flat summary
  rates report these figures, so in-development branches never dilute the health signal for the released trunk.
- **Incl. non-main** — all analysed runs, whatever branch they ran on.

When the run set mixes main and non-main runs, the **Branch breakdown** line in Quality Metrics adds the all-branches
rates beside the trunk-only headline. It is omitted when every analysed run is on the same branch, since the two scopes
would be identical. Failure counts (unique/flaky/rare/action-required) span every analysed run regardless of
branch; only the rates are scoped. Flaky classification itself stays global (lifetime fail rate across all runs); only
the run set each rate is measured over changes between scopes. When no run is on the trunk at all, the headline falls
back to all runs so the report is never empty.

## Suppressions

Known or reviewed failures can be suppressed from the actionable report sections so the report stays focused on real
regressions. Test suppressions move matching failures to a dedicated section at the bottom of
`reports/flaky-tests.md`. Excluded runs exclude compromised CI runs from all analysis stats.

**Why suppress** — a failure linked to a tracked ticket (backend bug, environment instability, pending feature) clutters
the "Action Required" and "Flaky" sections. Suppressing it signals "reviewed, not actionable right now" without losing
visibility. A suppression covers an occasional known failure, not a broken test: see the 25% cap below.

**Test suppression** — lives in the spec, in the `req` of the test or block it masks, with the bugs that explain it:

```js
it('Cart.STANDARD: Then the total is shown', { req: { bugs: ['BUG-CART-002'], suppressed: { since: '2026-12-07', until: '2027-01-06', reason: 'Backend rounding bug' } } }, () => {
```

`since` and `until` are required `YYYY-MM-DD` dates, `until` not before `since`; `reason` is optional, and `bugs` is
required in the same `req`; `verify-req-config` checks all of it. Every suppression is time-boxed: one without a valid
`until` masks nothing, and the dashboard lists it as _Missing until date_ in the work plan. Prefer the full tracker URL in
`bugs`; a `BUG-…` id is a temporary bug-log entry that is replaced by the tracker URL once the bug is filed. A suppression on a `describe` or `context` covers every test inside it; the dashboard and the commands edit
only a test's own `req`, so change a block's suppression in the spec. Keeping it in the spec means
it is reviewed with the code, moves with the test, and cannot outlive the test it masks.

**Excluded run** — lives in `excludedRuns` of `scripts/excluded-runs.json`, because a run is not a test. It
identifies a compromised ledger run by `commit` and carries `runDate`, `branch`, `env`, `buildId`,
`reason`, `ticket`, and `excludedAt`. Analysis removes matching runs before aggregating failures, pass rate, run
history, action-required signals, and flaky classification. Use this for whole-run incidents such as CI outages or
environment failures, not for individual test bugs.

**Auto-expiry** — a test suppression keeps historical failures suppressed while the issue does not recur after its
`until` date. If the test fails again after that date, the suppression lapses: all occurrences resurface in the main
report and count against the flaky rate excl. suppressed again.

**25% cap** — a new suppression is refused for a test that failed in more than 25% of the analysed runs of the
environment it is added for (exactly 25% is allowed). Such a test is broken, not occasionally failing: fix it, or skip it
with `.skip` and `req.bugs`. A test already suppressed that climbs above 25% stays out of the rate excl. suppressed
but is listed in Action Required, tagged `⚠️ >25% fail rate (suppressed) — fix or skip`, and the dashboard marks its
suppression _Over >25% cap — fix or skip_.

**Four metrics** — the report and the dashboard keep these apart:

| Metric                        | What it counts                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------ |
| Flaky rate (excl. suppressed) | QA efficiency: flaky failures not covered by an active suppression                               |
| Flaky rate (incl. suppressed) | The gross view, every flaky failure                                                              |
| Action required / Need action | Regressions (a current failing streak) of unsuppressed tests, and any test over the 25% cap      |
| Total suppressions            | Rules in the specs, the ledger failures they match, and how many of those tests are over the cap |

**Bypass** — `node scripts/analyze-flaky-tests.js --no-suppress` shows the full unfiltered report.

### Interactive CLI

```bash
# Add test suppressions — shows unsuppressed failures, multi-select, prompts for bug ids/reason/expiry days (1–365,
# required), refuses tests over the 25% cap, edits the specs; --env <env> limits the runs to one environment
npm run report:flaky:suppress

# Remove test suppressions — shows the specs' suppressions, multi-select to remove (the bug links stay)
npm run report:flaky:unsuppress

# Add excluded runs — shows recent ledger runs, multi-select, prompts for incident/reason
npm run report:flaky:exclude-run

# Remove excluded runs — shows current run entries, multi-select to restore
npm run report:flaky:restore-run

# Review — shows each suppression's status, offers to remove or extend them and to add or remove excluded runs
npm run report:flaky:review
```

Select tests or runs that share a common reason and bugs in one session. Run again for a different group. The commands
format the spec files they change; review the diff and commit it.

### Non-interactive JSON commands

For scripts and agents, `--json` takes everything as flags and prints one JSON object. On an error it prints
`{ "ok": false, "error": "…" }` and exits 1. It runs the dashboard's actions, so it accepts and refuses what the
dashboard does.

```bash
npm run report:flaky:manage -- --json list [--env dev] [--limit 50] [--no-fetch]
npm run report:flaky:manage -- --json suppress --key <key> --bugs <URL or BUG-id, comma-separated> --days <1–365> [--env qa] [--reason …]
npm run report:flaky:manage -- --json unsuppress --key <key>
npm run report:flaky:manage -- --json extend --key <key> --days 30
npm run report:flaky:manage -- --json exclude-runs --commit <sha> --ticket <ticket> [--reason …]
npm run report:flaky:manage -- --json restore-runs --commit <sha>
```

A test is named by the key `list` prints, `<spec file>::<context>::<title>`, with the context joined by `" > "`, for
example `cypress/integration/ui/cart-page.ui.spec.js::CartPage: Given … > CartPage.STANDARD: When …::CartPage.STANDARD: Then …`.
Repeat `--key` or `--commit` for several. `--no-fetch` reads the ledger fetched last instead of fetching it.

### Dashboard

`npm run dashboard` does the same in a browser: select failing tests or CI runs, enter the bug ids and reason, and
remove or extend suppressions, each shown with its live status (active, expired, lapsed, no longer failing, over the 25% cap, or missing its until
date). It
makes the same edits to the same files. See [Test dashboard](dashboard.md).

### Manual editing

Edit the spec's `req` for a test suppression, as shown above. Add excluded runs to the `excludedRuns` array of
`scripts/excluded-runs.json`:

```json
{
  "excludedRuns": [
    {
      "commit": "f84924c",
      "runDate": "2026-07-15",
      "branch": "main",
      "env": "qa",
      "reason": "CI environment outage — run not representative",
      "ticket": "OPS-42",
      "excludedAt": "2026-07-15"
    }
  ]
}
```

The schema (`scripts/excluded-runs.schema.json`) provides IDE validation.

### Migrating from flaky-suppressions.json

Earlier versions kept both kinds in `scripts/flaky-suppressions.json`. Nothing reads that file any more, so while it
exists `npm run check:references`, `npm run report:flaky`, and the dashboard fail with a pointer to the migration.

The migration script removes itself: once nothing is left to move, it deletes `scripts/migrate-flaky-suppressions.js`,
its test, and the `report:flaky:migrate` npm script.

- With the setup CLI there is nothing to do. Every setup and update runs the migration and removes it. An update made
  before `npm install` keeps the old file and tells you to run `npm install` and then the command below.
- With a copy of the whole repository, run the command once after copying, whether or not you have the old file:

```bash
npm run report:flaky:migrate -- --dry-run   # show what would move, change nothing
npm run report:flaky:migrate                # move it, delete the old file and its schema, then remove the migration
```

Each test suppression becomes `req({ bugs, suppressed })` on its test, matched by file, title, and context as the old
report matched it. A rule with no valid expiry gets `until` 30 days after the later of its start and today. Its ticket becomes `bugs` when it is a tracker URL or a `BUG-…` id, or a URL built from `ticketUrl`
in `scripts/dashboard/config.json` (or `DASHBOARD_TICKET_URL`). Each excluded run moves to `scripts/excluded-runs.json`.
An entry the script cannot place stays in the old file with the reason printed: fix it in the spec by hand, delete it
from the file, and run the script again; the migration removes itself only when the old file is gone.

## Report sections

The header names the period, the run count split by trunk and non-main branches, the environment, and the headline
rate scope. The report has one title and these sections in order:

- **Executive Summary** — status line, Average pass rate, Flaky result rate (excl. suppressed), Action required
  (regressions or >25% fail rate), Total suppressions, and Unique failing tests. Headline rates are **trunk-only** (`main`). It ends with a pointer to this page for metric
  definitions.
- **Quality Metrics** — Overall test run probability rate, Flaky result rate excl. and incl. suppressed, failing tests by
  class, Total suppressions with the excluded runs, the Branch breakdown line when runs mix branches, and Run History of the last 20 runs.
- **Failed/Flaky Tests** — Action Required (streak or majority of the recent window failing, or over the 25% cap), Flaky Tests, Consistently
  Failing Tests, Rare Failures, and Error Patterns. Suppressed tests and runs, with ticket or incident, date, branch,
  environment, and commit, are collapsed at the bottom.
- **Passed Only on a Retry** — tests that failed and then passed on their retry, with how many recorded runs that
  happened in. Shown only when a run needed a retry.
- **Recommendations & Next Actions** — numbered actions naming the regressed, broken, and flaky spec files.

## CI integration

`.github/workflows/weekly-cypress-tests.yml` already collects results after every run with:

```bash
node scripts/collect-test-results.js --reports-dir cypress/reports/separate-reports
```

The step runs even when tests fail and needs `contents: write` permission to push to `test-results`. The script
handles fetching, appending, committing, and pushing internally via git plumbing.

For another CI system, add one always-run step after the Cypress run. For example, in Azure Pipelines:

```yaml
- script: |
    CI=true node scripts/collect-test-results.js
  displayName: 'Collect Test Results'
  condition: always()
```

The `generate-flaky-report` job in the GitHub workflow generates the report when the `generate_flaky_report` input is
enabled. Its `flaky_report_env` input (`dev` default, or `qa` / `all`) selects the scope: the job runs
`report:flaky:<env>` and uploads `reports/flaky-tests-<env>.md`.

## Deduplication

Each run is identified by a unique `runId`. The `runId` is resolved with this precedence, chosen so that retries of the
collection step never double-record yet distinct executions are never dropped:

1. **`RESULTS_RUN_ID`** — explicit override; the single source of truth when CI can inject a guaranteed-unique,
   retry-stable id.
2. **CI build id** — unique per execution and stable across step retries, so it (not the timestamp)
   guarantees uniqueness. The build id folds in the **re-run attempt** so re-runs stay distinct:
   Azure `BUILD_BUILDID`+`SYSTEM_JOBATTEMPT`, GitHub `GITHUB_RUN_ID`+`GITHUB_RUN_ATTEMPT`, GitLab
   `CI_PIPELINE_ID`, CircleCI `CIRCLE_WORKFLOW_ID`, Jenkins `BUILD_NUMBER`.
3. **No build id** — fall back to a millisecond-precision timestamp plus the process id, so two distinct executions on
   the same commit/env can never collide.

Before appending, the script scans the ledger and skips the entry only if that exact `runId` is already present. Dedup
is keyed on the per-execution identity — **not** on `commit + env` — so repeated runs of the same commit (daily
scheduled runs against an unchanged `main`, or manual re-runs) are each recorded. Those repeated executions are exactly
the signal flaky-test detection depends on.

## Troubleshooting

- **Skipped: not a CI run** — `CI` env var is not `true`. Expected for local runs; only CI populates the ledger.
- **No report files found** — tests not run or reports directory empty. Check the reports directory path in the CI step.
- **Branch not found** — no CI runs have collected results yet. Wait for the first CI run.
- **Duplicate run skipped** — same `runId` already collected. Expected; the collection step ran twice for one execution.

## Related

- [Parallel execution](parallel-execution.md) — test runner that produces mochawesome reports
- [Coverage gap analysis](coverage-gap-analysis.md) — structural coverage analysis
- [Sign-off report](signoff-report.md) — branded manual-testing checklist built from the same reports
- [Test dashboard](dashboard.md) — browse and manage flaky tests, CI runs, local failures, and coverage in one page
- [Pre-commit check](pre-commit-check.md) — quality gates
