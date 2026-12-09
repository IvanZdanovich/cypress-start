---
name: web-accessibility-testing
description: Use when auditing a running web app against WCAG 2.2 AA from outside - sampling pages and states, running axe, scripting keyboard, dialog, form, reflow, and contrast checks in Cypress, planning the screen-reader pass, and tracing findings into specs. Not for writing accessibility requirements for new UI; use web-accessibility-spec.
---

# Intent

Produce accessibility findings on a running app that each name the blocked user, the task, the success criterion, the element, and the check that showed it.
When entries conflict or none applies, choose the reading that marks a criterion "not tested" over the one that marks it passed.

# Reasoning Principles

LIST_CHECK_TYPE_PER_CRITERION — List for each criterion whether an engine, a script, a manual review, or a screen reader covered it.
One engine flagged 11 to 16 of 55 seeded failures, and all seven engine runs together 26. On the GOV.UK barrier set, axe-core 4.14.1 found 34.5%. If you mark a criterion passed from a clean scan, focus and keyboard failures stay hidden. The cost is a longer report.

TAG_AXE_FOR_WCAG_22 — Tag axe runs with `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, and `best-practice`, and report best-practice apart.
axe-core 4.14.1 ships `target-size` disabled, so a default run skips SC 2.5.8 Target Size. A run with WCAG tags only skips `heading-order` and `tabindex`. If you call `analyze()` with no tags, a new AA criterion goes untested. The cost is best-practice results to label as non-conformance.

PIN_COLOUR_SCHEME — Pin the colour scheme in every runner, and scan light and dark as separate runs.
On a Mac in Dark appearance, Cypress, Lighthouse, and Pa11y rendered the dark theme and Playwright the light one. The same axe then reported 27 nodes against 22. If you leave the scheme to the machine, results change with it and half the theme goes untested. The cost is two scans per page.

READ_NEEDS_REVIEW_RESULTS — Read axe's `incomplete` results, and never gate only on a tool that drops them.
axe put three seeded failures under `incomplete`, and Lighthouse 13.7.0 reports none of those results. If you gate on Lighthouse's score alone, the cases the engine could not decide never reach a person. The cost is review time per item.

FLAG_PLACEHOLDER_ONLY_FIELDS — Flag every form field whose only name comes from its placeholder.
axe-core passes a placeholder as the accessible name, while IBM Equal Access and HTML_CodeSniffer flag it. Missing labels are on 51% of home pages. If you trust axe here, the hint vanishes on typing and no check says so. Following this costs nothing.

SUBMIT_EACH_FORM_EMPTY — Submit each form empty, then check that each error is bound to its field, marked invalid, and announced.
No engine detected an unbound error or an unannounced error summary; submitting the form empty found both. If you inspect forms at rest, error handling is never exercised. The cost is one submit per form.

DIFF_TEXT_FOR_STATUS_MESSAGES — Diff the page text before and after each action, and flag new text outside a live region.
Seeded "Saved" and toast messages were found only by this diff. A live region added together with its text is often not announced, though that is practitioner consensus, not a measurement. If you skip the diff, status messages pass unheard. The cost is a wait per action for messages that vanish.

TEST_DIALOG_FOUR_WAYS — Test each dialog for focus moving in, focus kept inside, Escape closing it, and focus returning.
A custom overlay failed all four checks, and no engine noticed. A native `<dialog>` opened with `showModal()` passed in Playwright. If you only scan the open dialog, keyboard users can still be trapped or lost. The cost is four assertions per dialog.

CHECK_ROUTE_TITLE_AND_FOCUS — Check that a single-page route change updates `document.title` and moves focus into the new view.
A silent route change was found only by a route probe. If you scan each route as a fresh page load, the change itself is never tested. The cost is one navigation per route type.

WALK_KEYBOARD_PER_VIEWPORT — Walk the page by Tab at each viewport size users have, recording order, indicator contrast, and obscuring.
Chromium 159 scrolls an off-screen focused element to the middle, so a sticky footer covered focus only when the element was already in view. Removed and weak focus indicators were found only by the walk. If you walk one viewport, SC 2.4.11 failures pass. The cost is one walk per size.

MEASURE_CONTRAST_PER_STATE — Measure contrast at rest, on hover, on focus, and in each theme, from design tokens when you have them.
A hover-only failure was found only by hovering each control and measuring again. A dark-only failure appeared only in the dark run. Low contrast is on 83.9% of home pages. If you measure at rest only, these pass. The cost is more runs, or one token check with gray-box access.

CHECK_REFLOW_AND_SPACING — Check reflow at 320 CSS px and the WCAG 1.4.12 text-spacing override, failing on sideways scroll or clipped text.
Only these probes found the seeded reflow and spacing failures. Compare `scrollWidth` at 320 by 256, then inject the spacing CSS and find clipped elements. If you check at desktop width only, phone and low-vision users lose content. The cost is two probes per page.

EMULATE_REDUCED_MOTION — Emulate `prefers-reduced-motion` and check that animations actually stop.
A twin written as correct still animated, because its media block came before the rule it overrode. If you read the CSS instead, order mistakes like this pass. The cost is one emulated load per animated page.

USE_24PX_TARGET_THRESHOLD — Use 24 by 24 CSS px, with its spacing exception, as the target-size threshold for SC 2.5.8.
44 and 48 px come from Apple, Android, and Lighthouse guidance, not WCAG. If you use 48 px as the rule, you over-report, and you misjudge small targets that pass through spacing. Following this costs nothing.

DISPATCH_PASTE_ON_AUTH_FIELDS — Dispatch a paste event on every password and code field, and check personal fields for `autocomplete`.
Paste blocking, which fails SC 3.3.8, was found only by dispatching a paste. The autocomplete probe found the seeded field and four unseeded ones. If you skip these, copy-and-type codes block people with cognitive and motor disabilities. The cost is a sign-in flow to reach the fields.

FIND_CLICK_LISTENERS_WITH_CDP — Find click handlers on non-interactive elements with CDP `DOMDebugger.getEventListeners` when you have gray-box access.
CDP from Playwright and IBM Equal Access found a clickable div checkbox, div button, and span tabs; axe and Lighthouse did not. If you check roles only, controls that exist only for the mouse pass. The cost is Chromium only.

RANK_BY_BLOCKED_TASK — Rank severity by the task it blocks: blocker, serious, moderate, or minor, weighting key journeys above total counts.
A blocker means the task cannot be completed; serious means it can, with major effort. This is practitioner consensus, not a measured scheme. If you rank by rule count, a common contrast issue outranks a checkout nobody can finish. The cost is knowing the key journeys.

PLAN_SCREEN_READER_PASS — Plan a short manual pass with NVDA and Chrome or Firefox, then VoiceOver and Safari, before any conformance claim.
JAWS and NVDA are the primary readers of 40.5% and 37.7% of surveyed users. The accessibility tree predicts names and roles, but not announcement timing or live-region behaviour. If you skip the pass, the report claims what nobody heard. The cost is manual time.

ACTIVATE_BUTTONS_WITH_SPACE — Activate buttons with `cy.press(SPACE)` and links with `cy.press(ENTER)` in Cypress 16.5.0.
`cy.press(ENTER)` follows a link but does not activate a button. `cy.press` has no Shift+Tab, and its Escape did not close a native `<dialog>`. If you port Playwright checks literally, you get false reds and a missed hover check. The cost is hover and Escape checks moved to Playwright or manual review.

PIN_ENGINE_VERSIONS — Pin engine versions and rule archives, and record them beside each result.
Pa11y 10 bundles axe-core 4.13.0, not 4.14.1, and IBM Equal Access fetches its rules at run time. If you leave them floating, results change without any dependency change. The cost is a manual upgrade per release.

ADD_SECOND_ENGINE_AT_AUDIT — Add IBM Equal Access as a second engine at audit time, not in CI.
Adding it to axe raised GOV.UK detection from 49 to 58 of 142 barriers, mostly tables, groups, and click handlers. It also raised review items on 10 of 34 correct pages. If you gate CI on both, review noise slows every build. The cost is one extra run per audit.

CITE_CRITERIA_BY_NUMBER — Cite WCAG 2.2 AA success criteria by number in every finding.
WCAG 2.2 AA covers the 2.1 AA that the ADA Title II rule and EN 301 549 v3.2.1 require. EN 301 549 v4.1.1 moves to 2.2. WCAG 3 is still a draft. If you cite rule ids only, the owner cannot map findings to a legal target. Following this costs nothing.

SEPARATE_AUDIT_FROM_FLOW_CHECKS — Run this audit against the target as its own task, and add in-flow quality checks only as guarded non-functional commands.
In-flow commands prove what one response or one element shows. An outside audit covers what they cannot, such as access across two tenants or a keyboard trap. If you fold the audit into functional flows, every flow repeats the scan. The cost is two places to look for quality checks.

KEEP_LIMITS_IN_CONSTRAINTS — Keep every budget, limit, and expected rule value from a finding in a constraint, not as a literal in a spec or command.
A constraint is the one place a reader and the sign-off report look for an agreed limit. If you copy a threshold into a spec, it drifts from the agreed limit and no requirement backs it. The cost is one import in every consumer.

# Method

FLOW: SAMPLE → SCAN → SCRIPT → REVIEW → GROUP → REPORT → TRACE

SAMPLE — Sample the home page, every distinct template, each step of the key journeys, and the states those steps show.
Done when the sample lists error, empty, loading, dialog-open, and menu-open states beside each page. If you scan pages at rest only, you never reach the states where users get blocked.

SCAN — Scan each sampled page and state with axe-core, and record violations and needs-review results apart.
Done when every sampled page and state has an engine result. If you stop here, about three quarters of the seeded failures stay unseen.

SCRIPT — Script the state-change checks in `references/criteria-by-check.md` in the browser runner the project already uses.
Done when every criterion marked S in that table has a result on each sampled page. If you skip them, focus, dialog, route, message, and reflow failures go unreported.

REVIEW — Review by hand the criteria that need judgement, and plan a screen-reader pass on the key journeys.
Done when every criterion marked M or SR is checked, assigned an owner, or marked "not tested". If you leave them silent, the report reads as covering them.

GROUP — Group failures that share a component, template, or design token into one root cause with its instance count.
Done when each failure belongs to one group, and markup that differs stays separate. If you report each instance, the owner fixes instances and the defect returns.

REPORT — Report each group in the shape of `SHAPE_ACCESSIBILITY_FINDING`, and the check type behind each criterion.
Done when every WCAG 2.2 AA criterion shows a check type or "not tested". If you write "0 violations, compliant", a scan result reads as conformance.

TRACE — Trace each confirmed finding into a spec through the Constraints → Examples → Specs layers.
Done when the rule's limit sits in `cypress/constants/{api,ui}/` and the failing case is a named instance in the spec's examples file. The spec title states the requirement, with the bug in `req({ bugs })`. A finding that cannot be automated is a skipped spec whose `req()` note names why. If you stop at the report, the fix can regress unseen and the sign-off report never lists the check.

# Output Shape

SHAPE_ACCESSIBILITY_FINDING — Shape each finding group with these fields.
Severity follows the blocked task, so the task and user come first. If you leave out the check type, the owner cannot tell a script result from a judgement. The cost is longer findings.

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

SAMPLE_CHECK — Confirm the sample covers every template and the states of each key journey step.
PIN_COLOUR_SCHEME_CHECK — Verify each scan names its colour scheme and both schemes ran.
TAG_AXE_FOR_WCAG_22_CHECK — Confirm every axe run used the WCAG 2.2 tags, so `target-size` ran.
READ_NEEDS_REVIEW_RESULTS_CHECK — Confirm each `incomplete` result was judged or listed as open.
TEST_DIALOG_FOUR_WAYS_CHECK — Verify every sampled dialog has a result for all four focus checks.
WALK_KEYBOARD_PER_VIEWPORT_CHECK — Confirm the keyboard walk ran at more than one viewport size.
USE_24PX_TARGET_THRESHOLD_CHECK — Verify no target finding uses 44 or 48 px as the WCAG threshold.
GROUP_CHECK — Confirm no two findings share a component, template, or token without a stated difference.
REPORT_CHECK — Verify every WCAG 2.2 AA criterion shows a check type or "not tested", and none is passed by an engine alone.
TRACE_CHECK — Verify every confirmed finding has a traced spec, or a skipped spec whose `req()` note names the blocker.
