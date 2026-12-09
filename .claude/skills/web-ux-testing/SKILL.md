---
name: web-ux-testing
description: Use when testing the usability of a running web app from outside in Cypress - scripting probes for feedback, errors, back, refresh, double submit, and empty states, running an agent walkthrough, or tracing a UX finding into a spec. Not for designing or restyling a page; use web-interface-design.
---

# Intent

Produce UX findings on a running web app that each name the blocked task and user, were reproduced in a browser, and either became a regression check or were marked as needing judgement or user testing.
When entries conflict or none applies, choose the reading that reproduces more and claims less.

# Reasoning Principles

SCRIPT_STATE_AND_FLOW_CHECKS — Script every state-and-flow check in the browser runner the project already uses.
On a shop with 40 planted defects, 21 generic probes found all 31 that a script can detect, in Playwright and in Cypress. They flagged none of 12 correct look-alike features. Nine agent reviews together missed six of the 31. If you rely on a review alone, back, refresh, double submit, and slow submits go unseen. The cost is about two minutes per full run.

DETECT_FEEDBACK_INSIDE_PAGE — Detect feedback timing with an observer installed in the page before the action.
Reading the page after a pending form submission missed a 3 s submit with no feedback. A MutationObserver (a browser API that reports page changes) installed through `cy.document()`, with its flag kept in the spec, found both planted cases. If you poll after the click, the slowest defects pass. The cost is an observer per probe.

CLICK_TWICE_WITH_REAL_EVENTS — Click twice 300 ms apart with real mouse or native events, and count the write requests.
`locator.click`, `dblclick`, and `cy.click` wait out the pending navigation, so the first probe saw one POST. `page.mouse.click` twice found both planted duplicates. If you double-click through the locator, duplicate orders pass. The cost is a request counter.

WAIT_FOR_WRITE_RESPONSE — Wait for the write request's response before timing an action.
The first quantity probe waited for its own typed value and timed by luck. If you wait for the input, timing checks pass at random. Following this costs nothing.

DRIVE_BROWSER_IN_WALKS — Drive the browser through each task in an agent walk, and give any HTTP call a cookie jar.
Two of three agent runs told they had Playwright never started a browser and read pages with curl. All three reported a session artefact as a defect. If you only allow the browser, the agent reviews source instead. The cost is a longer, slower walk.

GIVE_CODE_AND_APP_TOGETHER — Give a walkthrough the served code and the running app, and use screenshots only for layout and wording.
Agent reviews given the served code found 22 to 23 of 40 planted defects, with no false findings. Reviews given only screenshots found 9 to 10, with 3 to 5 false findings per run. If you review from screenshots, correct features get flagged. The cost is that code shows no timing.

KEEP_LEADS_APART — Keep new problems a walk finds apart from regression checks until a person confirms them.
Beyond the 40 planted defects, agents reported 7 to 12 real problems per run, such as a coupon never applied to totals. If you turn leads into checks unconfirmed, a design choice becomes a failing test. The cost is a lead list to triage.

ACCEPT_UNDO_AS_CONFIRMATION — Accept an undo control shown after a destructive action as a valid alternative to a confirmation dialog.
Undo protects the user as well as a dialog does, and costs less to use. Unguided agent reviews found a one-click account deletion in 9 of 9 runs. They also flagged a correct remove-with-undo design as a defect in 7 of 9. If you demand a dialog, correct designs reach the owner as defects. The cost is one probe that waits for the undo control.

WALK_BACK_WITH_PAGE_LINKS — Walk back with the page's own links and reload at every step of a multi-step flow.
Lost answers on back and a restart on refresh were found only by the probes. Browser back may restore form state from the cache. If you use browser back alone, the defect can hide. The cost is two probes per step.

COMPARE_PRIMARY_ACTIONS_ONLY — Compare only the primary step action when checking label consistency across a journey.
Comparing every first button flagged a coupon "Apply" against step "Continue" on the correct build. If you compare all buttons, the check raises false alarms. Following this costs nothing.

IGNORE_APP_ERRORS_PER_TEST — Ignore the app's own uncaught errors only inside the Cypress error-state test, and record what Cypress cannot force.
An unhandled rejection failed the Cypress error-state test, and a forced network error leaves `navigator.onLine` true. If you ignore errors globally, real failures pass. The cost is a note per probe Cypress cannot match.

SEND_UNDERSTANDING_TO_USERS — Send understanding and task completion to user testing, by default with five users per round.
Neither probes nor agents measured whether people understand the flow. Two judgement defects were found by nothing. If you treat scripts and walks as enough, comprehension gaps ship. The cost is a study round per question.

KEEP_LIMITS_IN_CONSTRAINTS — Keep every budget, limit, and expected rule value from a finding in a constraint, not as a literal in a spec or command.
A constraint is the one place a reader and the sign-off report look for an agreed limit. If you copy a threshold into a spec, it drifts from the agreed limit and no requirement backs it. The cost is one import in every consumer.

# Method

FLOW: FRAME → PROBE → [WALK] → VERIFY → RANK → TRACE

FRAME — Frame the work as key tasks, their users, and the pages and steps of each task.
Done when each task lists its steps, the build, the runner and browser versions, and the viewport. If you test pages instead of tasks, findings cannot name what they block.

PROBE — Probe each task with the state and flow classes in `references/probe-classes.md`, forcing each state from outside.
Done when every class ran on each task, or the report says why it could not. If you only click the happy path, back, refresh, slow, failed, and double-submit defects stay hidden.

WALK — Walk each task three times with an agent or a person, judging what the probes cannot.
Done when three walks drove the browser through every task and their findings were merged. If you walk once, each run samples a different part of the app.

VERIFY — Verify every walkthrough finding in the browser before it reaches the owner.
Done when each finding is reproduced, dropped as an artefact, or kept as a lead for a person. If you pass findings on unverified, session artefacts and screenshot guesses reach the owner as defects.

RANK — Rank findings by the blocked task and journey, then rate them 0 to 4 within the rank.
Done when every finding has a rank and a rating. If you rank by rating alone, rater disagreement moves findings between fix-now and later.

TRACE — Trace each confirmed finding into a spec through the Constraints → Examples → Specs layers.
Done when the rule's limit sits in `cypress/constants/{api,ui}/` and the failing case is a named instance in the spec's examples file. The spec title states the requirement, with the bug in `req({ bugs })`. A finding that cannot be automated is a skipped spec whose `req()` note names why. If you stop at the report, the fix can regress unseen and the sign-off report never lists the check.

# Output Shape

SHAPE_UX_FINDING — Shape each UX finding with these fields.
Each field lets the owner reproduce the finding and see what it blocks. If you leave out the check type, judgement findings get treated as regressions. The cost is longer findings.

```text
task and user blocked; page, step, and state
what was done (probe id or steps) and what happened, with a screenshot or the recorded requests
check type: script | judgement | user testing
build, runner and browser versions, viewport
rank by blocked task; rating 0-4 within the rank
regression check that guards it, or the review or user-testing question
```

# Validation

PROBE_CHECK — Confirm every class in `references/probe-classes.md` ran on each key task or has a stated reason.
CLICK_TWICE_WITH_REAL_EVENTS_CHECK — Verify double-submit probes count write requests after two real clicks.
FORCED_STATES_CHECK — Confirm error, empty, offline, and slow states were forced, not waited for.
DRIVE_BROWSER_IN_WALKS_CHECK — Confirm each agent walk drove the browser through every task.
VERIFY_CHECK — Confirm every walkthrough finding was reproduced in the browser or marked as a lead.
TRACE_CHECK — Verify every confirmed finding has a traced spec, or a skipped spec whose `req()` note names the blocker.
