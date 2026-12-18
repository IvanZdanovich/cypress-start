# Test dashboard

Scripts: `scripts/dashboard/` (model, server, static build, page and browser app)

One page for the three questions a test run leaves behind:

- **Which failures are flaky, and what to do about them?** Classify CI failures, suppress known ones under a ticket,
  review expired suppressions, and exclude CI runs spoiled by an outage.
- **Why did this run fail?** Read a CI run's failures, or any saved local run's errors and screenshots next to what
  the CI history says about the same test.
- **What to work on next?** A work plan built from failing tests, suppressions to review, coverage gaps, skipped
  checks, and open bugs.

The dashboard reads the same sources as the reports and computes the same numbers, because it calls the same
functions: [flaky test analysis](flaky-test-analysis.md), [coverage gap analysis](coverage-gap-analysis.md), and the
[sign-off report](signoff-report.md) parser.

## Two ways to open it

| Command                   | What you get                                                                   | Who it is for                                |
| ------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------- |
| `npm run dashboard`       | A local server on `http://127.0.0.1:4173` that can change suppressions         | Whoever triages failures and plans test work |
| `npm run dashboard:build` | `reports/dashboard.html`: one self-contained, read-only file (CI artifact too) | Anyone who wants to look without a checkout  |

```bash
npm run dashboard                         # live; fetches the CI history from origin on start and on "Refresh"
npm run dashboard -- --port 5000          # another port (or PORT=5000)
npm run dashboard -- --no-fetch           # offline: use the last fetched CI history
npm run dashboard:build                   # static file → reports/dashboard.html + reports/dashboard-model.json
npm run dashboard:build -- --output reports/run-42.html --json reports/run-42.json --no-fetch
```

`npm run dashboard:build` also writes this project's data as `dashboard-model.json` next to the HTML file (or to `--json
<path>`), for the dashboards of [other repositories](#several-projects).

The CI workflow builds the static file only when you start it by hand with the `generate_dashboard` input turned on, and
uploads it as the `test-dashboard-<run>-<attempt>` artifact. It is built after the run is added to the CI history, so it
includes that run. Turn the tests off in the same form to build it from the existing history only. Its local results are that CI run's, so the tab is named **This CI run**, and on the CI runs tab the run is marked
**This build** with each failure's screenshots. The screenshots are embedded in the file, so each artifact keeps the
screenshots of its own run and nothing is stored in git; older runs show their errors only.

The workflow also writes a short summary to the run's page on GitHub (`npm run dashboard:summary`): the run's result,
its new failures, tests that passed only on a retry, a probable outage, slower specs, and what needs action. Run it
locally to print the same Markdown.

## Configuration

`scripts/dashboard/config.json`:

| Key             | Effect                                                                                                                             |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `ticketUrl`     | An `https` URL with an `{id}` placeholder, for example `https://your-tracker/browse/{id}`. Ticket and bug ids become links.        |
| `defaultEnv`    | The environment the dashboard leads with (`dev` by default, as in the CI workflow). See [Environments](#environments).             |
| `planGroupBy`   | How the work plan opens: `file` (one row per spec file, the default) or `item`. See [Planning](#planning-tab).                     |
| `localRunsKept` | How many local runs are saved (20 by default); the oldest beyond it are deleted after each run. See [Local runs](#local-runs-tab). |
| `projects`      | Other repositories to compare with this one (none by default). See [Several projects](#several-projects).                          |

The `DASHBOARD_TICKET_URL` and `DASHBOARD_DEFAULT_ENV` environment variables override the two keys; the CI workflow
passes the repository variables of the same names.

## Several projects

The dashboard can also compare several repositories. List them in `projects` of `scripts/dashboard/config.json`:

```json
"projects": [
  { "name": "Web shop", "repo": "your-org/web-shop-tests" },
  { "name": "Payments API", "repo": "your-org/payments-tests", "defaultEnv": "uat" }
]
```

`repo` is required. `name` defaults to the repository, and `defaultEnv` to the environment that project's own dashboard
leads with. This repository is always included, so every repository can use the same list.

A **Project** menu then appears in the top bar of the live and the static dashboard:

- **All projects** compares them: latest run, pass and flaky rates, tests that need action, suppressions, coverage gaps,
  plan items, and open bugs per project, with the flaky tests, CI runs, work plan, and coverage of all of them together.
- **One project** shows its whole dashboard. Other projects are read-only; edit suppressions in their own checkout.

The static file opens on **All projects**, the live dashboard on this project. `npm run dashboard:summary` adds a
comparison of the projects.

The data of another project is the newest `dashboard-model` artifact of its repository. Its test workflow uploads one
whenever it runs with `generate_dashboard` turned on, so run that once in each repository, and again for newer data (the
artifact is kept for 90 days). A project that cannot be loaded is listed as unavailable with the reason, and the others
still show.

- **On your machine:** downloads use the GitHub CLI, so sign in with `gh auth login`.
- **In CI:** private repositories need a `DASHBOARD_TOKEN` secret, a token with read access to the actions and contents of
  each of them. Only the dashboard job gets it, never the tests.
- **Without GitHub:** pass a model file that the other checkout built with `npm run dashboard:build`:

```bash
npm run dashboard -- --model your-org/payments-tests=../payments-tests/reports/dashboard-model.json
```

Bearer tokens and JWTs are removed from every text of the static file, the summary, and the model artifact.

## Sources

| Tab         | Source                                                                                          |
| ----------- | ----------------------------------------------------------------------------------------------- |
| Overview    | All of the below                                                                                |
| Local runs  | `cypress/reports/local-runs/<run>/`, one folder per saved run                                   |
| CI runs     | `origin/test-results:test-run-history.jsonl` and `excludedRuns` in `scripts/excluded-runs.json` |
| Flaky tests | The CI history and the `req({ suppressed })` blocks of the spec files                           |
| Planning    | The CI history, the spec files, `bug-log/bug-log.json`, and the git history of bug references   |
| Coverage    | `eslint-plugin-custom-rules/app-structure/` and the spec files                                  |
| Bug log     | `bug-log/bug-log.json` and the specs' `req({ bugs })`                                           |

A missing source leaves its tab empty with a note; the other tabs still work. Without git credentials for `origin`,
the CI tabs say so; run `gh auth login` or use an SSH remote, then press **Refresh from origin**.

## Theme and accessibility

The **Theme** menu in the top bar picks **System** (follow the operating system), **Light**, or **Dark**; the browser
remembers the choice. Both themes meet WCAG 2.2 AA contrast. Every row that opens a detail has a button for it, so the
whole page works with the keyboard alone, and the page fits a 375 px wide screen.

## Environments

The dashboard leads with the default environment (`defaultEnv`): it opens filtered to it, and the work plan, the tab
counts, the job summary, and the CI verdict on each local failure use its history. While the product is developed, a
shared working environment can be unstable, and its failures would drown the signal; the default environment's
results are the ones to act on. Pick **All environments** or another one in the **Environment** filter at any time.
When the default environment has no CI runs, the dashboard says so and shows all of them.

The overview compares every environment with CI runs: runs, pass rates on the main branch and on all branches, flaky
result rate, failing tests, tests that need action or passed on a retry, and the latest run. The environment with the
highest pass rate over at least 3 runs is marked **Cleanest**, and the default environment is listed first. Click a row, or use the **Environment** filter, to see
the whole dashboard for one environment.

On the Flaky tests tab, a test that fails in one environment only, while every other environment has at least 3
runs, is marked **Only in &lt;env&gt;**, and its detail lists its failures per environment. Such a failure usually
comes from that environment's data, configuration, or stability, not from the test.

## Flaky tests tab

Lists every test that failed in the analysed CI runs, with its class (flaky 10–79% of runs, consistent ≥ 80%, rare
< 10%), fail rate, a strip of the last 40 runs (red = failed), and when and where it last failed, with links to the
commit and the GitHub Actions run. **Needs action** marks a test failing right now: 3 or more failures in a row, or
most of the last 5 runs, or a fail rate over 25%, suppressed or not (fix it or skip it). Click a row for its distinct
errors.

The overview keeps four numbers apart: **Flaky rate (excl. suppressed)**, the QA efficiency headline, with the rate incl.
suppressed beneath it; **Need action**, regressions or tests over the 25% cap; and **Total suppressions**, split into
active ones and ones to review. See [Flaky test analysis](flaky-test-analysis.md#suppressions).

Two more sections:

- **Passed only on a retry:** tests that failed and then passed within one run, from the ledger's `retried` field. This
  is the clearest flaky signal, and such a test never appears among the failures. Retries are off (`retries: 0`), so
  that a passing retry cannot hide a failure from the results; the section and its overview card appear only when some
  run recorded a retry.
- **Error groups:** every failure grouped by its error, with numbers, ids and URLs masked. One error across many tests
  usually has one cause: an outage, test data, or a shared component.

In the live dashboard:

- **Suppress:** select failing tests, enter the tracker URLs (or bug ids from `bug-log/bug-log.json` until the bug is
  filed), an optional reason, and the expiry in days (1–365, required), then **Suppress**. A test that failed in more
  than 25% of the shown environment's runs has no checkbox and is refused: fix it, or skip it with `req.bugs`.
- **Review:** each suppression shows its status. _Active_ still masks failures. _Expired_ is past its date without
  failing again: remove it or extend it. _Lapsed_ failed again after its date, so its failures count again. _No
  failures in history_ matches nothing in the ledger any more: usually safe to remove. _Over >25% cap — fix or skip_
  fails too often to stay suppressed. _Missing until date_ has no valid end date, so it masks nothing: add `until`.
  These last two, and lapsed ones, are P1 items in the work plan.
- **Excluded runs:** restore a run excluded from the statistics.

A test suppression lives in the spec itself, next to the test it masks, so it is reviewed with the code and cannot point
at a test that no longer exists:

```js
it('Cart.STANDARD: Then the total is shown', { req: { bugs: ['BUG-CART-002'], suppressed: { since: '2026-12-07', until: '2027-01-06', reason: 'Backend rounding bug' } } }, () => {
```

**Suppress** writes that `req` into the spec and formats the file; **Remove** deletes `suppressed` but keeps the bug
link, so the test still points at its bug; **Extend** moves `until`. The notice names the spec files changed: review the
diff and commit it; nothing is pushed for you. `npm run report:flaky:suppress` and the other interactive commands make
the same edits. A suppression without `bugs` or `until` fails lint (`verify-req-config`).

## CI runs tab

Every recorded CI run, newest first, filtered by environment, branch, or runs with failures. Click a run for its
failures. In the live dashboard, select runs spoiled by an outage and **Exclude** them: one entry per commit in
`excludedRuns` of `scripts/excluded-runs.json`, which removes those runs from every statistic. A run is not a
test, so its exclusion stays in that file rather than in a spec.

Each run also shows:

- **New failures:** failures of a test that had never failed on the main branch before that run, with the last earlier
  main-branch run that had no failures. Suspect the change first.
- **Probable outage:** at least 3 failed spec files, and at least half of them, share one error.
- **Passed on retry:** tests of the run that needed another attempt.

**Spec durations** compares each spec file's latest duration with the median of up to 10 runs before it, and flags it
**Slower** when it is at least half as slow again and 5 s more.

## Local runs tab

Every local run is saved when it ends, in its own folder under `cypress/reports/local-runs/` (git-ignored): its
mochawesome reports, its screenshots, and a `run.json` with its start, branch, commit, environment, browser, and counts. The
tab opens on the newest run; pick another in **Saved run**. The newest `localRunsKept` runs (20 by default) are kept.
Runs are not saved in CI (`CI=true`) or with `LOCAL_RUN_ARCHIVE=off`; `npm run test:parallel` saves the whole parallel
run once at the end.

To delete runs by hand, use **Delete this run**, tick runs in **Saved runs** and press **Delete selected**, or press
**Keep only the newest** to delete all but the one shown. From the terminal:

```bash
npm run local-runs                        # list the saved runs, newest first
npm run local-runs -- --delete <id>...    # delete the given runs
npm run local-runs -- --keep 5            # delete all but the newest 5 (--keep 0 deletes every run)
```

Each run shows, as the sign-off report reads it:

- the pass, fail, skip, and not-executed counts (not executed: a hook failed or no result was recorded);
- each failure's error, stack trace, and screenshots (click to enlarge);
- a verdict from the CI history for the same test:
  - **Not seen failing in CI:** suspect your change or your local environment first.
  - **Flaky in CI** or **Consistent in CI:** a known problem; see the Flaky tests tab.
  - **Known: ticket:** a suppressed known issue.

Run the tests first (`npm test` or `npm run test:parallel`). The live dashboard watches the report folders and the
saved runs, and reloads the tab once a run's results stop changing; untick **Auto-refresh local results** to turn it
off.

## Planning tab

- **Work plan:** failing tests that need action, lapsed, expired, over-cap, or undated suppressions, paths of the app structure with no
  active test, skipped checks (with their `req()` priority, bugs, and note), and open bugs. An open bug takes the
  highest `req()` priority of the blocks that reference it through `req({ bugs })`.
  - **By spec file** (the default, `planGroupBy: "file"`): one row per spec file with every item that touches it, so
    work on one file is planned together and files worth refactoring stand out. A file takes the highest priority of
    its items; files of one priority are ordered by their oldest bug reference, then by the number of items. A bug
    referenced from several files is listed under each; paths with no test are grouped as **No spec yet**. Open a
    file for its items.
  - **By item:** one row per item, urgent kinds first.

  The **Group** menu switches between the two, and the browser remembers the choice. **Copy as Markdown** puts the
  filtered list on the clipboard for a ticket or a planning page. The overview's **Next up** shows the first files.

- **Reference added:** for items with a bug id, when the id first entered a spec (the first commit whose diff added a
  line with it, so later edits to the line do not reset it) and where it is now. Items of the same priority and kind
  are ordered oldest first, so the issue that has waited longest comes first. Uncommitted references count as today.
  This reads the git history, so CI checks out the full history (`fetch-depth: 0`); a shallow clone shows no dates.

The tab count is the number of files (or items) in the plan.

## Coverage tab

Path coverage per test type and component, with paths that have no test, only skipped tests, or are missing from the
app structure. The tab count is the number of paths with no active test.

## Bug log tab

A bug is linked from a spec in one of two ways:

- **Tracker tickets**, the main way: the ticket's full URL in `req({ bugs })`, for example
  `bugs: ['https://jira.example.com/browse/PROJ-123']`. The tab lists every ticket the specs reference, under its
  short name (`PROJ-123`, `owner/repo#42` for GitHub and GitLab, `#991` for a numeric id), with its `req()` priority,
  spec files, checks (skipped and suppressed among them), and the date the reference was added. Ticket statuses are
  not read from the tracker, so a referenced ticket counts as an open bug in the plan and on the overview: remove the
  URL from the spec when the ticket is closed.
- **Bug log:** `bug-log/bug-log.json`, for bugs found while writing tests that have no ticket yet, referenced by their
  `BUG-<CONTEXT>-NNN` id. Each shows its status and whether a spec references it. Once a ticket exists, put its URL in
  the spec and delete the entry.
- **Bug reference problems:** shown here and on the overview whenever the bug log and the specs disagree, in the same
  terms as `npm run check:references` (see below), in case that check did not run. The tab count is the number of
  problems.

## Bug references check

`npm run check:references` fails when the bug log and the specs' `req({ bugs })` disagree:

- a logged bug that no spec references: link it from the test that shows it, or delete the entry if it is fixed or no
  longer relevant;
- a referenced id missing from the bug log;
- a referenced bug whose status is not open (`open`, `in progress`, `reopened`, `new`): the bug is fixed, so remove the
  link and any suppression from the spec, then delete the entry;
- one tracker ticket written as two URLs (`http` and `https`, or two host names), which splits its references;
- a suppression without bugs, or without an `until` date.

Tracker tickets are checked for their form only: their status lives in the tracker. The static-checks workflow runs it on every
pull request.

## Security of the live server

The server listens on `127.0.0.1` only. It changes nothing but the `req` of spec files (`.spec.js` files inside the
workspace), `scripts/excluded-runs.json`, and the saved runs under `cypress/reports/local-runs/`. It refuses a request
whose `Host` header is not its own address, which blocks DNS-rebinding pages, and accepts changes only as JSON, which
another site's form cannot send. Every value on the page is inserted as text, never as HTML.
