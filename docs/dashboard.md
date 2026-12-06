# Test dashboard

Scripts: `scripts/dashboard/` (model, server, static build, page and browser app)

One page for the three questions a test run leaves behind:

- **Which failures are flaky, and what to do about them?** Classify CI failures, suppress known ones under a ticket,
  review expired suppressions, and exclude CI runs spoiled by an outage.
- **Why did this run fail?** Read a CI run's failures, or the latest local run's errors and screenshots next to what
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
npm run dashboard:build                   # static file → reports/dashboard.html
npm run dashboard:build -- --output reports/run-42.html --no-fetch
```

The CI workflow builds the static file after every run, unless the `generate_dashboard` input is turned off, and uploads it as the
`test-dashboard-<run>-<attempt>` artifact. It is built after the run is added to the CI history, so it includes that
run. Its local results are that CI run's, so the tab is named **This CI run**, and on the CI runs tab the run is marked
**This build** with each failure's screenshots. The screenshots are embedded in the file, so each artifact keeps the
screenshots of its own run and nothing is stored in git; older runs show their errors only.

The workflow also writes a short summary to the run's page on GitHub (`npm run dashboard:summary`): the run's result,
its new failures, tests that passed only on a retry, a probable outage, slower specs, and what needs action. Run it
locally to print the same Markdown.

## Configuration

`scripts/dashboard/config.json`:

| Key          | Effect                                                                                                                      |
| ------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `ticketUrl`  | An `https` URL with an `{id}` placeholder, for example `https://your-tracker/browse/{id}`. Ticket and bug ids become links. |
| `defaultEnv` | The environment the dashboard leads with (`dev` by default, as in the CI workflow). See [Environments](#environments).      |

The `DASHBOARD_TICKET_URL` and `DASHBOARD_DEFAULT_ENV` environment variables override the two keys; the CI workflow
passes the repository variables of the same names.

## Sources

| Tab              | Source                                                                                  |
| ---------------- | --------------------------------------------------------------------------------------- |
| Overview         | All of the below                                                                        |
| Flaky tests      | `origin/test-results:test-run-history.jsonl` and `scripts/flaky-suppressions.json`      |
| CI runs          | `origin/test-results:test-run-history.jsonl`                                            |
| Latest local run | `cypress/reports/separate-reports/*.json` and `cypress/reports/screenshots/`            |
| Coverage & plan  | `eslint-plugin-custom-rules/app-structure/`, the spec files, and `bug-log/bug-log.json` |

A missing source leaves its tab empty with a note; the other tabs still work. Without git credentials for `origin`,
the CI tabs say so; run `gh auth login` or use an SSH remote, then press **Refresh from origin**.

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
most of the last 5 runs. Click a row for its distinct errors.

Two more sections:

- **Passed only on a retry:** tests that failed and then passed within one run, from the ledger's `retried` field. This
  is the clearest flaky signal, and such a test never appears among the failures. Retries are off (`retries: 0`), so
  that a passing retry cannot hide a failure from the results, and this section stays empty unless you enable them.
- **Error groups:** every failure grouped by its error, with numbers, ids and URLs masked. One error across many tests
  usually has one cause: an outage, test data, or a shared component.

In the live dashboard:

- **Suppress:** select failing tests, enter a ticket, a reason, and an expiry in days, then **Suppress**.
- **Review:** each suppression shows its status. _Active_ still masks failures. _Expired_ is past its date without
  failing again: remove it or extend it. _Lapsed_ failed again after its date, so its failures count again. _No
  failures in history_ matches nothing in the ledger any more: usually safe to remove.
- **Excluded runs:** restore a run excluded from the statistics.

Every change is written to `scripts/flaky-suppressions.json`, the file `npm run report:flaky:suppress` and the other interactive suppression commands edit, with the same entry format. Review the diff and commit it; nothing is pushed for you.

## CI runs tab

Every recorded CI run, newest first, filtered by environment, branch, or runs with failures. Click a run for its
failures. In the live dashboard, select runs spoiled by an outage and **Exclude** them: one entry per commit in
`runSuppressions`, which removes those runs from every statistic.

Each run also shows:

- **New failures:** failures of a test that had never failed on the main branch before that run, with the last earlier
  main-branch run that had no failures. Suspect the change first.
- **Probable outage:** at least 3 failed spec files, and at least half of them, share one error.
- **Passed on retry:** tests of the run that needed another attempt.

**Spec durations** compares each spec file's latest duration with the median of up to 10 runs before it, and flags it
**Slower** when it is at least half as slow again and 5 s more.

## Latest local run tab

The newest mochawesome report of each spec set, as the sign-off report reads them, with:

- the pass, fail, skip, and not-executed counts (not executed: a hook failed or no result was recorded);
- each failure's error, stack trace, and screenshots (click to enlarge);
- a verdict from the CI history for the same test:
  - **Not seen failing in CI:** suspect your change or your local environment first.
  - **Flaky in CI** or **Consistent in CI:** a known problem; see the Flaky tests tab.
  - **Known: ticket:** a suppressed known issue.

Run the tests first (`npm test` or `npm run test:parallel`). The live dashboard watches the report folders and reloads
the tab once a run's results stop changing; untick **Auto-refresh local results** to turn it off.

## Coverage & plan tab

- **Work plan:** urgent items first: failing tests that need action, lapsed or expired suppressions, then paths of
  the app structure with no active test, skipped checks (with their `req()` priority, bugs, and note), and open bugs.
  An open bug takes the highest `req()` priority of the blocks that reference it through `req({ bugs })`; a bug no
  spec references takes its priority from its severity. **Copy as Markdown** puts the filtered list on the clipboard
  for a ticket or a planning page.
- **Reference added:** for items with a bug id, when the id first entered a spec (the first commit whose diff added a
  line with it, so later edits to the line do not reset it) and where it is now. Items of the same priority and kind
  are ordered oldest first, so the issue that has waited longest comes first. Uncommitted references count as today.
  This reads the git history, so CI checks out the full history (`fetch-depth: 0`); a shallow clone shows no dates.
- **Coverage per test type:** path coverage per component, with paths that have no test, only skipped tests, or are
  missing from the app structure.
- **Bug log:** every bug with its status, and whether any spec references it through `req({ bugs })`. An open bug that
  no spec references has no test to show when it is fixed.

## Security of the live server

The server listens on `127.0.0.1` only and changes nothing but `scripts/flaky-suppressions.json`. It refuses a request
whose `Host` header is not its own address, which blocks DNS-rebinding pages, and accepts changes only as JSON, which
another site's form cannot send. Every value on the page is inserted as text, never as HTML.
