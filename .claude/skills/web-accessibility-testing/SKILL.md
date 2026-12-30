---
name: web-accessibility-testing
description: Use when auditing a running web app against WCAG 2.2 AA from outside - sampling pages and states, running axe, scripting keyboard, dialog, form, reflow, and contrast checks in Cypress, planning the screen-reader pass, and tracing findings into specs. Not for writing accessibility requirements for new UI; use web-accessibility-spec.
---

# Intent

Produce accessibility findings on a running app that each name the blocked user, the task, the success criterion, the element, and the check that showed it.
When entries conflict or none applies, choose the reading that marks a criterion "not tested" over the one that marks it passed.

# Steps

FLOW: SAMPLE → SCAN → SCRIPT → REVIEW → GROUP → REPORT → TRACE

SAMPLE — Sample the home page, every distinct template, each step of the key journeys, and the states those steps show.
Done when the sample lists error, empty, loading, dialog-open, and menu-open states beside each page. If you scan pages at rest only, you never reach the states where users get blocked.

SCAN — Scan each sampled page and state with axe-core, and record violations and needs-review results apart.
Done when every sampled page and state has an engine result. If you stop here, about three quarters of the seeded failures stay unseen.

SCRIPT — Script the state-change checks in `references/wcag-criteria-by-check-type.md` in the browser runner the project already uses.
Done when every criterion marked S in that table has a result on each sampled page. If you skip them, focus, dialog, route, message, and reflow failures go unreported.

REVIEW — Review by hand the criteria that need judgement, and plan a screen-reader pass on the key journeys.
Done when every criterion marked M or SR is checked, assigned an owner, or marked "not tested". If you leave them silent, the report reads as covering them.

GROUP — Group failures that share a component, template, or design token into one root cause with its instance count.
Done when each failure belongs to one group, and markup that differs stays separate. If you report each instance, the owner fixes instances and the defect returns.

REPORT — Report each group in the shape of `ACCESSIBILITY_FINDING_FIELDS`, and the check type behind each criterion.
Done when every WCAG 2.2 AA criterion shows a check type or "not tested". If you write "0 violations, compliant", a scan result reads as conformance.

TRACE — Trace each confirmed finding into a spec through the Constraints → Examples → Specs layers.
Done when the rule's limit sits in `cypress/constants/{api,ui}/` and the failing case is a named instance in the spec's examples file. The spec title states the requirement, with the bug in `req.bugs`. A finding that cannot be automated is a skipped spec whose `req.note` says why. If you stop at the report, the fix can regress unseen.

# References

| Situation                                                                          | File                                                         |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Choosing the check type for each WCAG criterion                                    | `references/wcag-criteria-by-check-type.md`                  |
| Scripting forms, messages, dialogs, routes, motion, contrast, or reflow            | `references/form-dialog-route-contrast-and-reflow-checks.md` |
| Setting up axe or a second engine, using Cypress, or planning a screen-reader pass | `references/axe-ibm-cypress-and-screen-reader-setup.md`      |

# Reasoning Principles

EVERY_CRITERION_NAMES_ENGINE_SCRIPT_MANUAL_OR_READER — Or "not tested"; an engine alone never passes a criterion.
Wrong: mark a criterion passed from a clean scan. Focus and keyboard failures stay hidden.
Check: every WCAG 2.2 AA criterion has its check type.
Why: one engine flagged 11 to 16 of 55 seeded failures, and all seven engine runs together 26. On the GOV.UK barrier set, axe-core 4.14.1 found 34.5%.

AXE_TAGS_WCAG2A_TO_WCAG22AA_PLUS_BEST_PRACTICE — Use `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, and `best-practice`, and report the last apart.
Wrong: call `analyze()` with no tags. A new AA criterion goes untested.
Check: every axe run used the WCAG 2.2 tags, so `target-size` ran.
Why: axe-core 4.14.1 ships `target-size` disabled, so a default run skips SC 2.5.8 Target Size. A run with WCAG tags only skips `heading-order` and `tabindex`.

COLOUR_SCHEME_PINNED_LIGHT_AND_DARK_SCANNED_APART — Set the scheme in every runner.
Wrong: leave the scheme to the machine. Results change with it and half the theme goes untested.
Check: each scan names its colour scheme and both schemes ran.
Why: on a Mac in Dark appearance, Cypress, Lighthouse, and Pa11y rendered the dark theme and Playwright the light one. The same axe then reported 27 nodes against 22.

AXE_INCOMPLETE_RESULTS_JUDGED_BY_A_PERSON — Never gate only on a tool that drops them.
Wrong: gate on Lighthouse's score alone. The cases the engine could not decide never reach a person.
Check: each `incomplete` result was judged or listed as open.
Why: axe put three seeded failures under `incomplete`, and Lighthouse 13.7.0 reports none of those results.

TAB_WALK_AT_EACH_VIEWPORT_ORDER_CONTRAST_OBSCURED — Record the order, the indicator's contrast, and what covers it.
Wrong: walk one viewport. SC 2.4.11 failures pass.
Check: the keyboard walk ran at more than one viewport size.
Why: Chromium 159 scrolls an off-screen focused element to the middle, so a sticky footer covered focus only when the element was already in view.

TARGET_SIZE_THRESHOLD_24PX_WITH_SPACING_EXCEPTION — SC 2.5.8 sets it; 44 and 48 px come from Apple, Android, and Lighthouse guidance.
Wrong: use 48 px as the rule. You over-report, and you misjudge small targets that pass through spacing.
Check: no target finding uses 44 or 48 px as the WCAG threshold.

SEVERITY_BY_BLOCKED_TASK_NOT_BY_COUNT — A blocker stops the task; serious means it takes major effort. This is practitioner consensus.
Wrong: rank by rule count. A common contrast issue outranks a checkout nobody can finish.
Check: each finding names the task it blocks.

NVDA_AND_VOICEOVER_PASS_BEFORE_CONFORMANCE_CLAIM — Use NVDA with Chrome or Firefox, then VoiceOver with Safari.
Wrong: skip the pass. The report claims what nobody heard.
Check: no conformance claim stands without the pass.
Why: JAWS and NVDA are the primary readers of 40.5% and 37.7% of surveyed users. The accessibility tree predicts names and roles, but not announcement timing or live-region behaviour.

FINDING_CITES_WCAG_2_2_AA_CRITERION_NUMBER — WCAG 2.2 AA covers the 2.1 AA that the ADA Title II rule and EN 301 549 v3.2.1 require.
Wrong: cite rule ids only. The owner cannot map findings to a legal target.
Check: every finding has a number.
Why: EN 301 549 v4.1.1 moves to 2.2, and WCAG 3 is still a draft.

AUDIT_IS_OWN_TASK_FLOWS_HOLD_ONLY_NFR_COMMANDS — An outside audit covers what one response cannot show, such as a keyboard trap.
Wrong: fold the audit into functional flows. Every flow repeats the scan.
Check: functional specs hold no audit scan, only guarded non-functional commands.

AUDIT_LIMIT_IN_CONSTRAINT_FILE_NOT_IN_SPEC_OR_COMMAND — Readers and the sign-off report look there for the agreed limit.
Wrong: type a budget or rule value into the spec. It drifts, and no requirement backs it.
Check: each limit from a finding is imported from `cypress/constants/`.

# Output Shape

ACCESSIBILITY_FINDING_FIELDS — The blocked task and user come first, because severity follows them, as below.
Wrong: leave out the check type. The owner cannot tell a script result from a judgement.
Check: every finding group fills every field.

```text
blocked user and task: who cannot do what, on which key journey
criterion: WCAG 2.2 number and name, level
element: selector or role and name, page, state, colour scheme, viewport
check type: engine rule | scripted check | manual review | screen reader
access level: black-box | gray-box
root cause: component, template, or token; instance count and pages
severity: blocker | serious | moderate | minor
evidence: engine output, script assertion, or screenshot
fix: the component change, not the instance change
```

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used, here and in the reference files read.
SAMPLE_CHECK — Confirm the sample covers every template and the states of each key journey step.
GROUP_CHECK — Confirm no two findings share a component, template, or token without a stated difference.
TRACE_CHECK — Verify every confirmed finding has a traced spec, or a skipped spec whose `req.note` names the blocker.
