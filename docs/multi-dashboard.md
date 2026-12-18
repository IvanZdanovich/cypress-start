# Consolidated multi-project test dashboard

Scripts: `scripts/dashboard/` (`page.js`, `app.js`, `server.js`) and `scripts/dashboard/multi/` (`config.json`, `aggregate.js`, `view.js`, `build.js`, `summary.js`)

The local dashboard and consolidated multi-project dashboard share one unified UI with a **Project** switcher in the top bar:

- **All projects:** read-only consolidated view across every repository configured in `scripts/dashboard/multi/config.json`, with one-click drill-down into any loaded project.
- **Per-project view:** the full project dashboard (Overview, Local runs, CI runs, Flaky tests, Planning, Coverage, Bug log). In live mode (`npm run dashboard`), suppression actions, run exclusions, and local runs stay enabled for the local repository while **All projects** and sibling repositories stay read-only.
- **Static build (`npm run dashboard:multi:build`):** writes one self-contained, read-only HTML file (`reports/multi-dashboard.html`) that opens on **All projects** and lets you switch into each loaded project offline.

## What it shows

- **Projects overview:** sortable table with one row per project — latest run status, pass rates (main / all branches), flaky result rate (excl. / incl. suppressed), actionable test count, suppression count and expired/lapsed count, coverage gaps, plan items, open bugs, last updated timestamp, and links to each project's repository and dashboard/CI workflow.
- **Coverage:** per-project suite coverage bars plus the union of missing and skipped-only paths across all projects.
- **Flaky tests:** top failing and flaky tests across projects, filterable by project, class, status, and text, with run timeline strips and error samples.
- **Execution results:** recent CI runs across all projects sorted newest first, with expandable failure lists.
- **Planning:** merged work-plan items grouped by project and spec file (reusing each project's `planByFile` data), filterable by project and item kind.

## Data sources and resolution order

Each automation repository exports its raw `buildDashboardModel()` output as `dashboard-model.json` alongside `reports/dashboard.html` during `npm run dashboard:build` and uploads it as the `dashboard-model` CI artifact.

For each project in `scripts/dashboard/multi/config.json`, `aggregate.js` resolves `dashboard-model.json` in this order:

1. **Explicit CLI override:** `--model <project-id-or-repo>=<path>`
2. **Configured local path:** `localModelPath` in `config.json` (if present on disk)
3. **Local self-build:** when `localSelf: true` (the repository the dashboard runs in), builds the model directly via `scripts/dashboard/model.js`
4. **GitHub Actions artifact:** downloads `artifactName` (`dashboard-model`) from the newest completed run of `workflow` in `repo` that holds it, via `gh run download`, whether that run passed or failed
5. **`test-results` branch fallback:** reads `dashboard-model.json` from the repository's `test-results` branch if published there

Bearer tokens and JWTs are redacted from every text in the loaded models before they are written or shown.

If a project's model cannot be loaded, the aggregator records the error on that project row instead of failing the build, so all remaining projects still render.

## Refresh cadence and CI automation

`.github/workflows/multi-dashboard.yml` runs **by hand only** (`workflow_dispatch` from the Actions tab); it has no schedule.

It builds this repository's own `dashboard.html` and `dashboard-model.json`, downloads the latest `dashboard-model` artifacts from the sibling repositories, builds `reports/multi-dashboard.html`, writes the cross-project Markdown summary to the GitHub Actions job summary, and uploads `multi-dashboard-<run_id>-<attempt>` as a workflow artifact.

### Cross-repository token

To download artifacts from sibling repositories, configure the `MULTI_DASHBOARD_TOKEN` repository secret with a PAT or GitHub App token that has `actions:read` and `contents:read` on the configured automation repositories. Without it, the workflow falls back to `GITHUB_TOKEN`, which can only read this repository itself.

## Local usage

```bash
# Live unified dashboard (local project with live edits + Project switcher to All projects & siblings)
npm run dashboard

# Live unified dashboard offline with local sibling model files
npm run dashboard -- --offline --no-fetch \
  --model other-project=../other-automation-tests/reports/dashboard-model.json

# Build static unified HTML using live GitHub artifacts (requires `gh auth login`)
npm run dashboard:multi:build

# Print the cross-project Markdown summary to stdout
npm run dashboard:multi:summary

# Offline build using local dashboard-model.json files from sibling checkouts
npm run dashboard:multi:build -- --offline --no-fetch \
  --model other-project=../other-automation-tests/reports/dashboard-model.json

# Also write the aggregated JSON model and generate the summary from it
npm run dashboard:multi:build -- --json reports/multi-dashboard-model.json
npm run dashboard:multi:summary -- --from-json reports/multi-dashboard-model.json
```

## How to add a project

Adding another automation repository is config-only:

1. Ensure the repository runs `npm run dashboard:build` in CI and uploads `reports/dashboard-model.json` as an artifact (default name `dashboard-model`).
2. Add a project entry to `scripts/dashboard/multi/config.json`:

```json
{
  "id": "new-project-id",
  "name": "Display Name",
  "repo": "your-org/other-automation-tests",
  "workflow": "tests.yml",
  "artifactName": "dashboard-model",
  "defaultEnv": "uat",
  "dashboardArtifactLinkTemplate": "https://github.com/{repo}/actions/runs/{runId}"
}
```

3. Ensure `MULTI_DASHBOARD_TOKEN` has `actions:read` access to the new repository.
