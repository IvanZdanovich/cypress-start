# Root-cause grouping, severity, and audit report files

ROOT_CAUSE_IS_ONE_CHANGE_NOT_A_THEME — It groups only the findings that one change removes.
Wrong: group by theme. The fix plan holds an item nobody can schedule as one task.
Check: every root cause names one change that removes all of its findings.
Why: audits grouped related findings in nearly every run, but most groups were themes, such as "session cookie, CORS, and logout".

CAUSE_REPORTED_SYMPTOM_IN_ITS_EVIDENCE — Put the measured symptom into the cause's evidence.
Wrong: report both. Counts grow and the fix splits across items.
Check: no symptom has its own finding.
Why: several audits reported "products page loads slowly" beside the bundle and payload findings that caused it.

FINDING_LAYER_APPLICATION_SERVER_CONFIG_OR_TEST_SETUP — Write it as one word in the root cause.
Wrong: leave the layer out. The wrong team gets the fix, and setup problems read as product defects.
Check: every root_cause field names its layer.
Why: on one audit, "no compression" came from the auditor's own proxy, not from the app.

SEVERITY_BY_FOUR_WRITTEN_LEVELS_NOT_FACTOR_SCORE — The levels are in `FINDING_13_FIELDS_AND_SEVERITY_LEVELS`; adjust the guidance for each kind of system.
Wrong: multiply judgement factors. Small disagreements compound into different levels.
Check: every severity is one of the four.
Why: raters from three model families agreed with Fleiss kappa 0.643 on written levels, 0.484 on a yes/no tree, and 0.319 on five multiplied factors.

HIGH_AND_CRITICAL_NAME_THE_LEVEL_THEY_MEET — One line is enough.
Wrong: accept ratings without a reason. The fix plan puts inflated items above the real critical one.
Check: every high and critical finding has a reason naming its level.
Why: audits over-rated 6 to 15 seeded defects per run and under-rated 0 to 5.

SUSPECTED_IS_PARTIAL_EVIDENCE_PLUS_MISSING_STEP — Write down the step that would confirm it.
Wrong: leave suspected undefined. Partial evidence is reported as confirmed.
Check: each suspected finding names that step.
Why: auditing agents used suspected for 1 of 368 findings, so the label alone filters almost nothing.

EXECUTIVE_SUMMARY_STATES_WHAT_AUDIT_COULD_NOT_FIND — Say too how sure its findings are.
Wrong: present the audit as full coverage. The team skips the reviews that cover the gaps.
Check: the summary holds both.
Why: on a seeded app audits found 33 to 37 of 39 defects with no false positive. On Mastodon 5.0.0 the same procedure found 0 of 6 known issues, and 2 of 16 checked findings were wrong.

FINDING_13_FIELDS_AND_SEVERITY_LEVELS — All fields are required, as below.
Wrong: let findings be free text. Nothing can sort, group, or check them.
Check: every finding has all 13 fields filled and valid values for severity, confidence, and domain.
Why: agents filled every field in 368 of 368 findings when the shape was written out.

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

AUDIT_JSON_AND_AUDIT_MD_SHAPE — A team acts on the fix plan, and the other sections support it, as below.
Wrong: order the report by domain only. The first fix is hard to find.
Check: both files follow the shape.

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
