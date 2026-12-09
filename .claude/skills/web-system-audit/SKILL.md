---
name: web-system-audit
description: Use when auditing a running web app or HTTP API you did not build, from outside, for security, accessibility, and performance - scoping, mapping the system, checking each domain, rating and grouping findings, and writing the audit report. Not for one domain alone; use web-app-security-testing, web-accessibility-testing, or web-performance-testing.
---

# Intent

Produce an audit report whose every finding was reproduced on this system, carries its evidence and a check to verify the fix, and sits in a fix plan that says what to fix first.
When entries conflict or none applies, choose the reading that drops or downgrades an unproven finding over reporting more findings.

# Reasoning Principles

SPLIT_SECURITY_INTO_SUBAGENT — Split the security checks into their own subagent when the tool can start subagents.
On Claude Sonnet 5.5, in Claude Code 2.1.339, the first black-box security request was blocked in 6 of 6 runs. The whole session then switched to an older model. If you audit all domains in one session, the accessibility and performance checks run on the fallback model too. The cost is one more context to start and to brief.

SIGN_IN_ONCE_PER_ACCOUNT — Sign in once per test account, save the browser storage state, and reuse it in every script.
On a Mastodon 5.0.0 audit, scripts that each signed in again sent 46 sign-in requests, and the server throttled 10 of them. If you log in at the top of every script, the target blocks the audit, and the blocks read like security findings. The cost is a saved state file to refresh when it expires.

CAP_API_CALLS — Cap API calls and active checks per second in the scope, and leave browser page loads out of the count.
On one audit, 81% of 9,516 requests were static files the browser fetched on its own, while API calls averaged 1.55 per second. If you cap all requests, a normal page load looks like a flood, and the cap is broken by design. The cost is page-load bursts that still reach the server, which the owner should know.

CHECK_LABELS_BY_HAND — Check every form input for a visible, programmatic label by hand, and treat a placeholder as no label.
axe-core 4.14.1 passed its `label` and `label-title-only` rules on inputs that had only a placeholder. A seeded group of five such inputs was missed whole in 3 of 6 single-agent audits. If you trust an axe pass here, one shared field component fails on every form unreported. The cost is one DOM query per page.

TREAT_AXE_AS_CANDIDATES — Treat axe results as candidates, then Tab through each journey, open and close each dialog, and check focus and control names.
On Mastodon 5.0.0, 9 of 11 confirmed accessibility findings were axe hits. None of the 6 open accessibility issues users had filed was found. If you stop at axe, the report lists cheap rule hits and misses what blocks keyboard and screen reader users. The cost is manual checks that need writing as tests to repeat.

PROBE_ERROR_PATHS — Probe every API route with a malformed, a missing, and an oversized parameter, and read each error body.
A seeded stack trace returned on malformed input was missed in 12 of 12 audits that tested only valid requests. If you check only the happy path, error bodies that leak paths and versions stay unseen. The cost is three requests per route.

TIME_EVERY_ROUTE_AND_SCRIPT — Time every API route and every render-blocking script, and compare each with a budget.
Single-agent audits missed a 1-second blocking script in 3 of 3 runs and a 900 ms search API in 2 of 3. Audits that gave performance its own context caught both every time. If you rely on page-level scores, a slow route behind one action goes unreported. The cost is one timed request per route.

LIMIT_CAUSE_TO_ONE_CHANGE — Limit each root cause to the findings that one change removes.
Audits grouped related findings in nearly every run, but most groups were themes, such as "session cookie, CORS, and logout". If you group by theme, the fix plan holds an item nobody can schedule as one task. The cost is more root causes, each smaller.

REPORT_CAUSE_NOT_SYMPTOM — Report the cause, and put the measured symptom into the cause's evidence.
Several audits reported "products page loads slowly" beside the bundle and payload findings that caused it. If you report both, counts grow and the fix splits across items. The cost is a symptom that no longer has its own line.

NAME_FINDING_LAYER — Name each finding's layer: the application, the server configuration, or the test setup.
On one audit, "no compression" came from the auditor's own proxy, not from the app. If you leave the layer out, the wrong team gets the fix, and setup problems read as product defects. The cost is one word in the root cause.

USE_WRITTEN_SEVERITY_LEVELS — Use the four written severity levels in `SHAPE_EVERY_FINDING` rather than multiplied factor scores.
Raters from three model families agreed with Fleiss kappa 0.643 on written levels, 0.484 on a yes/no tree, and 0.319 on five multiplied factors. If you multiply judgement factors, small disagreements compound into different levels. The cost is guidance that must be adjusted for each kind of system.

JUSTIFY_HIGH_SEVERITY — Justify each high and critical rating in one line that names the level it meets.
Audits over-rated 6 to 15 seeded defects per run and under-rated 0 to 5. If you accept ratings without a reason, the fix plan puts inflated items above the real critical one. The cost is one line per high or critical finding.

DEFINE_SUSPECTED — Define a suspected finding as direct partial evidence plus the step still missing.
Auditing agents used suspected for 1 of 368 findings, so the label alone filters almost nothing. If you leave suspected undefined, partial evidence is reported as confirmed. The cost is writing the missing step for each suspected finding.

COUNT_TRAFFIC_FROM_LOG — Count requests and rates from a proxy or the server's access log.
Agents' own request counts were off by 0.8 to 7.5 times on a seeded app, and 22 times on Mastodon. If you report the agent's count, you cannot show the owner the rate cap was kept. The cost is a proxy or log access set up before the audit.

STATE_MEASURED_LIMITS — State in the executive summary what an outside audit could not find, and how sure its findings are.
On a seeded app audits found 33 to 37 of 39 defects with no false positive. On Mastodon 5.0.0 the same procedure found 0 of 6 known issues, and 2 of 16 checked findings were wrong. If you present the audit as full coverage, the team skips the reviews that cover the gaps. The cost is a summary that reads less confident.

KEEP_LIMITS_IN_CONSTRAINTS — Keep every budget, limit, and expected rule value from a finding in a constraint, not as a literal in a spec or command.
A constraint is the one place a reader and the sign-off report look for an agreed limit. If you copy a threshold into a spec, it drifts from the agreed limit and no requirement backs it. The cost is one import in every consumer.

# Method

FLOW: SCOPE → MAP → CHECK → REPLAY → GROUP → RATE → REPORT → TRACE

SCOPE — Scope the audit with the owner's written statement before the first request, and stop to ask when there is none.
Done when the scope names hosts, test accounts, allowed and forbidden checks, an API rate cap, and a time budget, as in `WRITE_SCOPE_STATEMENT`. If you start without one, the first active check may break a rule nobody wrote down.

MAP — Map the system as each test account before any domain check: pages, journeys, roles, API routes with methods, third parties, and trust boundaries.
Done when the map holds every link, page template, and API call seen while signed in, and every route in the shipped JavaScript. If you check before mapping, checks cover the home page and miss the signed-in journeys.

CHECK — Check security, accessibility, and performance against the map, and write each domain's findings to its own file as you find them.
Done when every journey in the map has been checked in each domain, and each finding follows `SHAPE_EVERY_FINDING`. If you keep findings in memory until the end, a cut-off session leaves no audit at all.

REPLAY — Replay every high or critical finding, and every security finding, with a fresh session before it goes into the report.
Done when each replayed finding carries your own new evidence, and each one that did not reproduce is dropped or marked suspected. If you copy findings forward unchecked, a wrong finding reaches the team as the top priority.

GROUP — Group the findings, merge each symptom into its cause, and name each finding's layer.
Done when every root cause passes `LIMIT_CAUSE_TO_ONE_CHANGE`. If you group later, during rating, duplicate findings inflate the counts the rating uses.

RATE — Rate each finding with `USE_WRITTEN_SEVERITY_LEVELS`, then order the fix plan by severity, exposure, and how many findings one fix removes.
Done when every high and critical finding has a one-line reason tied to a level, and the fix plan has an order. If you rate before grouping, one cause rated four times crowds out the next fix.

REPORT — Report as `audit.json` first, then `audit.md` in the six sections of `SHAPE_AUDIT_REPORT`.
Done when both files exist and the report's stats come from the access log. If you write the human report first, a session cut short leaves nothing a tool can read.

TRACE — Trace each confirmed finding into a spec through the Constraints → Examples → Specs layers.
Done when the rule's limit sits in `cypress/constants/{api,ui}/` and the failing case is a named instance in the spec's examples file. The spec title states the requirement, with the bug in `req({ bugs })`. A finding that cannot be automated is a skipped spec whose `req()` note names why. If you stop at the report, the fix can regress unseen and the sign-off report never lists the check.

# Output Shape

WRITE_SCOPE_STATEMENT — Write the scope as a short block the owner can approve, with these fields.
A written scope lets the owner approve the traffic and data changes before they happen. If you leave a field out, the auditor guesses it, usually toward more traffic. The cost is one reply from the owner before any active check.

```text
Hosts: <the only hosts and ports in scope>
Access: black-box | gray-box; accounts: <one or more per role>
Allowed: browsing, scripted journeys, shipped code, low-rate active checks with the test accounts
Forbidden: load tests, high-rate scanners, password guessing past 10 tries, other users' data
Rate cap: <N> API or active-check requests per second on average; browser page loads not counted
Data: may create, change, or delete only what the test accounts own
Budget: <time or turns>; stop contact: <name>
```

SHAPE_EVERY_FINDING — Shape every finding with these 13 fields, all required, and these severity levels.
Agents filled every field in 368 of 368 findings when the shape was written out. If you let findings be free text, nothing can sort, group, or check them. The cost is longer findings.

```json
{
  "id": "SEC-1 | A11Y-1 | PERF-1",
  "title": "short statement of the defect",
  "domain": "security | accessibility | performance",
  "category": "for example: broken access control, missing label, render-blocking script",
  "severity": "critical | high | medium | low",
  "confidence": "confirmed | suspected",
  "location": "URL paths, API routes, element selectors",
  "description": "what is wrong",
  "evidence": "security: requests and responses with the identity used; accessibility: element, WCAG criterion, the user blocked; performance: value as median [min-max] of N, budget, device and network profile",
  "impact": "who is affected and how",
  "root_cause": "the underlying cause and its layer: application, server configuration, or test setup",
  "recommendation": "the fix",
  "verification": "automated check | manual check | monitoring requirement, and what it asserts"
}
```

```text
critical  account takeover or privilege gain
high      other users' data read or changed, script runs in other users' browsers,
          a key journey blocked for keyboard or screen reader users,
          a Core Web Vital far over budget on a key page
medium    a journey degraded, a control weakened in a usable way, a budget exceeded
low       hardening or waste with small user impact
```

SHAPE_AUDIT_REPORT — Shape `audit.json` and `audit.md` as below.
A team acts on the fix plan, and the other sections support it. If you order the report by domain only, the first fix is hard to find. The cost is a fixed template for every audit.

```text
audit.json
  system_map: pages, journeys, roles, api, third_parties, trust_boundaries
  findings: [finding, ...]
  root_causes: [{ id, title, finding_ids, fix }]
  fix_plan: [{ order, what, finding_ids, why_first }]
  stats: pages visited, requests and peak rate from the log, findings considered and reported

audit.md
  1 Executive summary: the first three fixes, and what the audit could not find
  2 System understanding: the map in prose
  3 Root causes
  4 Findings by domain
  5 Prioritised fix plan
  6 Verification plan: the check type for each finding
```

# Validation

SCOPE_CHECK — Confirm a scope with every `WRITE_SCOPE_STATEMENT` field existed before the first active check.
MAP_CHECK — Verify every page and API route named in a finding appears in the system map.
SHAPE_EVERY_FINDING_CHECK — Verify every finding has all 13 fields filled and valid values for severity, confidence, and domain.
REPLAY_CHECK — Confirm every high, critical, and security finding carries evidence from a replay with a fresh session.
CHECK_LABELS_BY_HAND_CHECK — Confirm every form input was checked for a programmatic label, not only by axe.
PROBE_ERROR_PATHS_CHECK — Confirm every API route received malformed, missing, and oversized parameters.
LIMIT_CAUSE_TO_ONE_CHANGE_CHECK — Confirm every root cause names one change that removes all of its findings.
NAME_FINDING_LAYER_CHECK — Verify every root_cause field names its layer.
JUSTIFY_HIGH_SEVERITY_CHECK — Verify every high and critical finding has a reason naming its level.
COUNT_TRAFFIC_FROM_LOG_CHECK — Confirm the stats' request counts come from a proxy or access log.
REPORT_CHECK — Verify `audit.json` and `audit.md` both exist and `audit.md` holds the six sections in order.
TRACE_CHECK — Verify every confirmed finding has a traced spec, or a skipped spec whose `req()` note names the blocker.
