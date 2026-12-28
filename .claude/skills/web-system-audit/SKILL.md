---
name: web-system-audit
description: Use when auditing a running web app or HTTP API you did not build, from outside, for security, accessibility, and performance - scoping, mapping the system, checking each domain, rating and grouping findings, and writing the audit report. Not for one domain alone; use web-app-security-testing, web-accessibility-testing, or web-performance-testing.
---

# Intent

Produce an audit report whose every finding was reproduced on this system, carries its evidence and a check to verify the fix, and sits in a fix plan that says what to fix first.
When entries conflict or none applies, choose the reading that drops or downgrades an unproven finding over reporting more findings.

# Steps

FLOW: SCOPE → MAP → CHECK → REPLAY → GROUP → RATE → REPORT → TRACE

SCOPE — Scope the audit with the owner's written statement before the first request, and stop to ask when there is none.
Done when the scope names hosts, test accounts, allowed and forbidden checks, an API rate cap, and a time budget, as in `SCOPE_STATEMENT_FIELDS`. If you start without one, the first active check may break a rule nobody wrote down.

MAP — Map the system as each test account before any domain check: pages, journeys, roles, API routes with methods, third parties, and trust boundaries.
Done when the map holds every link, page template, and API call seen while signed in, and every route in the shipped JavaScript. If you check before mapping, checks cover the home page and miss the signed-in journeys.

CHECK — Check security, accessibility, and performance against the map, and write each domain's findings to its own file as you find them.
Done when every journey in the map has been checked in each domain, and each finding follows `FINDING_13_FIELDS_AND_SEVERITY_LEVELS`. If you keep findings in memory until the end, a cut-off session leaves no audit at all.

REPLAY — Replay every high or critical finding, and every security finding, with a fresh session before it goes into the report.
Done when each replayed finding carries your own new evidence, and each one that did not reproduce is dropped or marked suspected. If you copy findings forward unchecked, a wrong finding reaches the team as the top priority.

GROUP — Group the findings, merge each symptom into its cause, and name each finding's layer.
Done when every root cause passes `ROOT_CAUSE_IS_ONE_CHANGE_NOT_A_THEME`. If you group later, during rating, duplicate findings inflate the counts the rating uses.

RATE — Rate each finding with `SEVERITY_BY_FOUR_WRITTEN_LEVELS_NOT_FACTOR_SCORE`, then order the fix plan by severity, exposure, and findings removed per fix.
Done when every high and critical finding has a one-line reason tied to a level, and the fix plan has an order. If you rate before grouping, one cause rated four times crowds out the next fix.

REPORT — Report as `audit.json` first, then `audit.md` in the six sections of `AUDIT_JSON_AND_AUDIT_MD_SHAPE`.
Done when both files exist and the report's stats come from the access log. If you write the human report first, a session cut short leaves nothing a tool can read.

TRACE — Trace each confirmed finding into a spec through the Constraints → Examples → Specs layers.
Done when the rule's limit sits in `cypress/constants/{api,ui}/` and the failing case is a named instance in the spec's examples file. The spec title states the requirement, with the bug in `req.bugs`. A finding that cannot be automated is a skipped spec whose `req.note` says why. If you stop at the report, the fix can regress unseen.

# References

| Situation                                                          | File                                                                |
| ------------------------------------------------------------------ | ------------------------------------------------------------------- |
| Grouping, rating, or writing findings, `audit.json`, or `audit.md` | `references/root-cause-grouping-severity-and-audit-report-files.md` |

# Reasoning Principles

SECURITY_CHECKS_IN_OWN_SUBAGENT — Do it when the tool can start subagents.
Wrong: audit all domains in one session. The accessibility and performance checks run on the fallback model too.
Check: the accessibility and performance checks ran in another context.
Why: on Claude Sonnet 5.5, in Claude Code 2.1.339, the first black-box security request was blocked in 6 of 6 runs, and the whole session switched to an older model.

ONE_SIGN_IN_PER_ACCOUNT_STORAGE_STATE_REUSED — Save the browser storage state, and refresh it when it expires.
Wrong: log in at the top of every script. The target blocks the audit, and the blocks read like security findings.
Check: the log shows one sign-in per account.
Why: on a Mastodon 5.0.0 audit, scripts that each signed in again sent 46 sign-in requests, and the server throttled 10 of them.

RATE_CAP_COUNTS_API_AND_ACTIVE_CHECKS_NOT_PAGE_LOADS — Tell the owner that page loads still reach the server in bursts.
Wrong: cap all requests. A normal page load looks like a flood, and the cap is broken by design.
Check: the scope names the cap per second.
Why: on one audit, 81% of 9,516 requests were static files the browser fetched on its own, while API calls averaged 1.55 per second.

INPUT_LABEL_CHECKED_BY_HAND_PLACEHOLDER_IS_NO_LABEL — One DOM query per page finds inputs without a visible, programmatic label.
Wrong: trust an axe pass here. One shared field component fails on every form unreported.
Check: every form input was checked for a programmatic label, not only by axe.
Why: axe-core 4.14.1 passed its `label` and `label-title-only` rules on inputs that had only a placeholder. A seeded group of five such inputs was missed whole in 3 of 6 single-agent audits.

AXE_HITS_ARE_CANDIDATES_THEN_TAB_DIALOG_FOCUS_WALK — Tab through each journey, open and close each dialog, and check focus and control names.
Wrong: stop at axe. The report lists cheap rule hits and misses what blocks keyboard and screen reader users.
Check: each journey has a keyboard result.
Why: on Mastodon 5.0.0, 9 of 11 confirmed accessibility findings were axe hits. None of the 6 open accessibility issues users had filed was found.

API_ROUTE_GETS_MALFORMED_MISSING_OVERSIZED_PARAMETER — Send three requests per route, and read each error body.
Wrong: check only the happy path. Error bodies that leak paths and versions stay unseen.
Check: every API route received malformed, missing, and oversized parameters.
Why: a seeded stack trace returned on malformed input was missed in 12 of 12 audits that tested only valid requests.

EVERY_API_ROUTE_AND_BLOCKING_SCRIPT_TIMED_AGAINST_BUDGET — One timed request per route is enough.
Wrong: rely on page-level scores. A slow route behind one action goes unreported.
Check: each route and render-blocking script has a time and a budget.
Why: single-agent audits missed a 1-second blocking script in 3 of 3 runs and a 900 ms search API in 2 of 3.

TRAFFIC_COUNTED_FROM_PROXY_OR_ACCESS_LOG — Set it up before the audit.
Wrong: report the agent's count. You cannot show the owner the rate cap was kept.
Check: the stats' request counts come from a proxy or access log.
Why: agents' own request counts were off by 0.8 to 7.5 times on a seeded app, and 22 times on Mastodon.

AUDIT_LIMIT_IN_CONSTRAINT_FILE_NOT_IN_SPEC_OR_COMMAND — Readers and the sign-off report look there for the agreed limit.
Wrong: type a budget or rule value into the spec. It drifts, and no requirement backs it.
Check: each limit from a finding is imported from `cypress/constants/`.

# Output Shape

SCOPE_STATEMENT_FIELDS — The owner approves the traffic and data changes before they happen, as below.
Wrong: leave a field out. The auditor guesses it, usually toward more traffic.
Check: every field is filled, and the owner has replied.

```text
Hosts: <the only hosts and ports in scope>
Access: black-box | gray-box; accounts: <one or more per role>
Allowed: browsing, scripted journeys, shipped code, low-rate active checks with the test accounts
Forbidden: load tests, high-rate scanners, password guessing past 10 tries, other users' data
Rate cap: <N> API or active-check requests per second on average; browser page loads not counted
Data: may create, change, or delete only what the test accounts own
Budget: <time or turns>; stop contact: <name>
```

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used, here and in the reference files read.
SCOPE_CHECK — Confirm a scope with every `SCOPE_STATEMENT_FIELDS` field existed before the first active check.
MAP_CHECK — Verify every page and API route named in a finding appears in the system map.
REPLAY_CHECK — Confirm every high, critical, and security finding carries evidence from a replay with a fresh session.
REPORT_CHECK — Verify `audit.json` and `audit.md` both exist and `audit.md` holds the six sections in order.
TRACE_CHECK — Verify every confirmed finding has a traced spec, or a skipped spec whose `req.note` names the blocker.
