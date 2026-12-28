---
name: web-ux-testing
description: Use when testing the usability of a running web app from outside in Cypress - scripting probes for feedback, errors, back, refresh, double submit, and empty states, running an agent walkthrough, or tracing a UX finding into a spec. Not for designing or restyling a page; use web-interface-design.
---

# Intent

Produce UX findings on a running web app that each name the blocked task and user, were reproduced in a browser, and either became a regression check or were marked as needing judgement or user testing.
When entries conflict or none applies, choose the reading that reproduces more and claims less.

# Steps

FLOW: FRAME → PROBE → [WALK] → VERIFY → RANK → TRACE

FRAME — Frame the work as key tasks, their users, and the pages and steps of each task.
Done when each task lists its steps, the build, the runner and browser versions, and the viewport. If you test pages instead of tasks, findings cannot name what they block.

PROBE — Probe each task with the state and flow classes in `references/interface-state-and-user-flow-probe-classes.md`, forcing each state from outside.
Done when every class ran on each task, or the report says why it could not. If you only click the happy path, back, refresh, slow, failed, and double-submit defects stay hidden.

WALK — Walk each task three times with an agent or a person, judging what the probes cannot.
Done when three walks drove the browser through every task and their findings were merged. If you walk once, each run samples a different part of the app.

VERIFY — Verify every walkthrough finding in the browser before it reaches the owner.
Done when each finding is reproduced, dropped as an artefact, or kept as a lead for a person. If you pass findings on unverified, session artefacts and screenshot guesses reach the owner as defects.

RANK — Rank findings by the blocked task and journey, then rate them 0 to 4 within the rank.
Done when every finding has a rank and a rating. If you rank by rating alone, rater disagreement moves findings between fix-now and later.

TRACE — Trace each confirmed finding into a spec through the Constraints → Examples → Specs layers.
Done when the rule's limit sits in `cypress/constants/{api,ui}/` and the failing case is a named instance in the spec's examples file. The spec title states the requirement, with the bug in `req.bugs`. A finding that cannot be automated is a skipped spec whose `req.note` says why. If you stop at the report, the fix can regress unseen.

# Reasoning Principles

EVERY_STATE_AND_FLOW_CHECK_SCRIPTED_IN_BROWSER_RUNNER — Cypress and Playwright did equally well in the test below.
Wrong: rely on a review alone. Back, refresh, double submit, and slow submits go unseen.
Check: each state and flow class has a script.
Why: on a shop with 40 planted defects, 21 generic probes found all 31 that a script can detect and flagged none of 12 correct look-alike features. Nine agent reviews together missed six of the 31. A full run took about two minutes.

FEEDBACK_TIMING_BY_MUTATIONOBSERVER_BEFORE_ACTION — Install the observer through `cy.document()` before the click, and keep its flag in the spec.
Wrong: poll after the click. The slowest defects pass.
Check: no probe reads the page only after the click.
Why: reading the page after a pending form submission missed a 3 s submit with no feedback. The observer found both planted cases.

DOUBLE_SUBMIT_BY_TWO_PAGE_MOUSE_CLICKS_300MS_APART — Use real mouse or native events, and count the write requests.
Wrong: use `locator.click`, `dblclick`, or `cy.click`. They wait out the pending navigation, so duplicate orders pass.
Check: double-submit probes count write requests after two real clicks.
Why: the first probe saw one POST. `page.mouse.click` twice found both planted duplicates.

ACTION_TIMED_AFTER_WRITE_RESPONSE_NOT_TYPED_VALUE — Wait for the write request's response first.
Wrong: wait for the input. Timing checks pass at random.
Check: each timing starts after a response.

AGENT_WALK_DRIVES_BROWSER_HTTP_CALLS_HAVE_COOKIE_JAR — Tell the agent to use the browser for every step, not only that it may.
Wrong: only allow the browser. The agent reviews source instead.
Check: each agent walk drove the browser through every task.
Why: two of three agent runs told they had Playwright never started a browser and read pages with curl. All three reported a session artefact as a defect.

WALKTHROUGH_GETS_CODE_AND_RUNNING_APP_NOT_SCREENSHOTS — Use screenshots only for layout and wording; code shows no timing.
Wrong: review from screenshots. Correct features get flagged.
Check: each walk had both.
Why: agent reviews given the served code found 22 to 23 of 40 planted defects, with no false findings. Reviews given only screenshots found 9 to 10, with 3 to 5 false findings per run.

WALK_FINDINGS_ARE_LEADS_UNTIL_A_PERSON_CONFIRMS — Keep them apart from regression checks.
Wrong: turn leads into checks unconfirmed. A design choice becomes a failing test.
Check: no unconfirmed lead became a check.
Why: beyond the 40 planted defects, agents reported 7 to 12 real problems per run, such as a coupon never applied to totals.

UNDO_AFTER_DESTRUCTIVE_ACTION_PASSES_LIKE_CONFIRMATION — Undo protects the user as well as a dialog does, and costs less to use.
Wrong: demand a dialog. Correct designs reach the owner as defects.
Check: the probe waits for an undo control before it reports a defect.
Why: unguided agent reviews found a one-click account deletion in 9 of 9 runs. They also flagged a correct remove-with-undo design as a defect in 7 of 9.

PAGE_BACK_LINK_AND_RELOAD_AT_EVERY_FLOW_STEP — Browser back may restore form state from the cache.
Wrong: use browser back alone. The defect can hide.
Check: each step has both probes.

LABEL_CONSISTENCY_ON_PRIMARY_STEP_ACTION_ONLY — A coupon "Apply" beside the step's "Continue" is correct.
Wrong: compare all buttons. The check raises false alarms.
Check: the check reads one button per step.

APP_ERRORS_IGNORED_ONLY_IN_CYPRESS_ERROR_STATE_TEST — An unhandled rejection fails that test; also record what Cypress cannot force.
Wrong: ignore errors globally. Real failures pass.
Check: no global handler ignores errors.
Why: a forced network error leaves `navigator.onLine` true.

COMPREHENSION_GOES_TO_FIVE_USER_TEST — Neither probes nor agents measure whether people understand the flow.
Wrong: treat scripts and walks as enough. Comprehension gaps ship.
Check: each question about understanding names a study round.
Why: two judgement defects were found by nothing.

AUDIT_LIMIT_IN_CONSTRAINT_FILE_NOT_IN_SPEC_OR_COMMAND — Readers and the sign-off report look there for the agreed limit.
Wrong: type a budget or rule value into the spec. It drifts, and no requirement backs it.
Check: each limit from a finding is imported from `cypress/constants/`.

# Output Shape

UX_FINDING_FIELDS — Each field lets the owner reproduce the finding and see what it blocks, as below.
Wrong: leave out the check type. Judgement findings get treated as regressions.
Check: every finding fills every field.

```text
task and user blocked; page, step, and state
what was done (probe id or steps) and what happened, with a screenshot or the recorded requests
check type: script | judgement | user testing
build, runner and browser versions, viewport
rank by blocked task; rating 0-4 within the rank
regression check that guards it, or the review or user-testing question
```

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used.
PROBE_CHECK — Confirm every class in `references/interface-state-and-user-flow-probe-classes.md` ran on each key task or has a stated reason.
FORCED_STATES_CHECK — Confirm error, empty, offline, and slow states were forced, not waited for.
VERIFY_CHECK — Confirm every walkthrough finding was reproduced in the browser or marked as a lead.
TRACE_CHECK — Verify every confirmed finding has a traced spec, or a skipped spec whose `req.note` names the blocker.
