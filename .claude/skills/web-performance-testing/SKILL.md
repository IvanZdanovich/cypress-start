---
name: web-performance-testing
description: Use when testing the performance of a running web app and its HTTP API from outside - measuring Core Web Vitals and delivery in Cypress, keeping budgets as constraints, comparing runs with a baseline, reading Lighthouse, and writing findings. Not for single-response timing inside functional flows; use non-functional-testing.
---

# Intent

Produce performance findings on a running system that are each a repeatable lab measurement, stated with its conditions, compared with a budget, and ready to become a regression check.
When entries conflict or none applies, choose the reading that sends less traffic and states fewer claims about real users.

# Steps

FLOW: SELECT → PROFILE → MEASURE → INTERACT → EVALUATE → [DIAGNOSE] → REPORT → TRACE

SELECT — Select one to three key journeys and the pages each one visits.
Done when the journeys and their pages are written down. If you measure every page, you add traffic and still miss the steps users care about.

PROFILE — Profile every run with one named setup: user agent, viewport, device pixel ratio, CPU throttle, network, and cache state.
Done when the setup and tool versions are recorded beside the first number. If you run unthrottled on a fast laptop, every budget passes.

MEASURE — Measure each page with one discarded warm-up and three cold-cache runs, collecting in-page timing, headers, resources, and coverage.
Done when each run holds a non-zero count of requests and timing entries. If you trust an empty measurement, it passes every budget.

INTERACT — Interact once per journey with trusted input, and read the Event Timing entries it produces.
Done when each scripted interaction produced at least one Event Timing entry. If you script no interaction, slow click and typing handlers never show.

EVALUATE — Evaluate each check in `references/performance-checks-and-budgets-by-access-level.md` against its budget.
Done when every check has a verdict, a value, and a run count. Use one run for structural checks and the median of three for timing. If you mix the two kinds, you either waste runs or let noise decide.

DIAGNOSE — Diagnose each timing finding with one Lighthouse run per page, reading its insights for the cause.
Done when each timing finding names a cause or says none was found. If you skip it, the owner gets a number with no place to start.

REPORT — Report each finding in the shape of `PERFORMANCE_FINDING_FIELDS`, with the gaps outside access stated.
Done when each finding carries its conditions and raw file, and the report says "lab only" when there is no field data. If you report a bare number, nobody can reproduce it.

TRACE — Trace each confirmed finding into a spec through the Constraints → Examples → Specs layers.
Done when the rule's limit sits in `cypress/constants/{api,ui}/` and the failing case is a named instance in the spec's examples file. The spec title states the requirement, with the bug in `req.bugs`. A finding that cannot be automated is a skipped spec whose `req.note` says why. If you stop at the report, the fix can regress unseen.

# References

| Situation                                                                                              | File                                                                   |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Choosing the checks and budgets for your level of access                                               | `references/performance-checks-and-budgets-by-access-level.md`         |
| Reading metrics from a runner, measuring with Cypress, reading Lighthouse, or claiming Core Web Vitals | `references/lighthouse-cypress-and-field-data-limits.md`               |
| Checking headers, images, request chains, payloads, or third parties                                   | `references/compression-image-request-chain-and-api-payload-checks.md` |

# Reasoning Principles

MOBILE_USER_AGENT_WITH_MOBILE_VIEWPORT — Use Lighthouse's values: 412 by 823, ratio 1.75, 4x CPU, 150 ms RTT.
Wrong: set `isMobile` alone. You measure a page phones never get.
Check: each mobile profile sets the user agent.
Why: with Playwright's default desktop user agent, Wikipedia served its desktop page, 1,248 elements against 907.

GATE_IN_PROJECT_RUNNER_WITH_ONE_BUDGET_MODULE — Here the budgets are constraints, and the runner is Cypress.
Wrong: gate on Lighthouse alone. Interaction, caching, and API defects pass.
Check: every gated check reads its budget from one module.
Why: on 27 seeded defects, a Playwright collector found 27, Cypress 26, and the Lighthouse CI recommended preset 11, with no false alarms from the runners.

FAILING_CHECK_COMPARED_WITH_STORED_BASELINE_VALUE — Fail when the value grows, for a check the good build already fails.
Wrong: waive the failing audit. Every new regression of that kind hides behind it.
Check: each waived check has a stored value.
Why: a defect only raised render-blocking savings from 150 to 270 ms. With a baseline, Lighthouse found 16 defects instead of 11.

TIMING_ON_MEDIAN_OF_3_COLD_RUNS_BORDERLINE_FLAGGED — A result is borderline when its range crosses the budget.
Wrong: trust one run near a threshold. Luck decides.
Check: every timing verdict uses at least three runs and marks borderline ranges.
Why: on GitHub, Lighthouse TBT fell on the other side of 200 ms in 4 of 10 single runs. On the fixture, none of 2,100 single-run verdicts differed from the median of three.

STRUCTURAL_CHECKS_RUN_ONCE — These are header, size, count, image-fit, redirect, and payload checks.
Wrong: repeat them. You add traffic and time for no new answer.
Check: no structural check ran more than once per page.
Why: none of them changed verdict across 10 runs on five public sites.

INTERMITTENT_SHIFT_AS_RATE_OF_AT_LEAST_10_RUNS — Report the share of runs over budget.
Wrong: report the median. A defect that reaches field p75 reads as a pass.
Check: each intermittent finding states k of N runs.
Why: Wikipedia's mobile page shifted 0.358 in 1 of 10 runs under one setup and 3 of 10 under another. The median of three hid it every time.

PAGE_COMPARED_ONLY_WITH_ITSELF_SAME_SETUP — Keep the tool, profile, and run count the same.
Wrong: use a Lighthouse number as a Playwright budget. The verdict depends on the tool.
Check: no budget mixes numbers from different setups.
Why: the Playwright collector and Lighthouse disagreed on LCP in both directions: react.dev 1,610 against 934 ms, gov.uk 952 against 1,714 ms.

TRUSTED_INPUT_CDP_OR_CY_PRESS_NOT_CYPRESS_CLICK — Use `cy.press` or CDP `Input.dispatch*` for every interaction you time.
Wrong: use Cypress `.click()` or `.type()`. They give no Event Timing entries, so a 300 ms handler passes.
Check: each interaction gave Event Timing entries.
Why: Event Timing rounds durations to 8 ms. The CDP calls go through `Cypress.automation`.

WRITTEN_PERMISSION_BEFORE_LOAD_SOAK_CONCURRENCY_TEST — Low p50 latency, N+1 on a list the user controls, missing pagination, and throughput all need one.
Wrong: run one without permission. You risk an outage, a block, and legal exposure.
Check: no load, soak, or concurrency test ran without written permission.

SEVERITY_BY_JOURNEY_AND_CWV_BAND_CONFIDENCE_BY_EVIDENCE — Confidence falls from field data to a lab median to a single lab run.
Wrong: rank by raw value. A lab result on a minor page outranks a poor field metric on checkout.
Check: every finding has both ratings.

AUDIT_IS_OWN_TASK_FLOWS_HOLD_ONLY_NFR_COMMANDS — An outside audit covers what one response cannot show, such as a keyboard trap.
Wrong: fold the audit into functional flows. Every flow repeats the scan.
Check: functional specs hold no audit scan, only guarded non-functional commands.

AUDIT_LIMIT_IN_CONSTRAINT_FILE_NOT_IN_SPEC_OR_COMMAND — Readers and the sign-off report look there for the agreed limit.
Wrong: type a budget or rule value into the spec. It drifts, and no requirement backs it.
Check: each limit from a finding is imported from `cypress/constants/`.

TIMING_SPEC_RUNS_ONLY_WITH_NFR_CHECKS_TRUE — Timing on a shared test environment changes between runs.
Wrong: run a budget in every build. Network noise turns a green suite red.
Check: each timing spec is off unless `NFR_CHECKS=true`.

# Output Shape

PERFORMANCE_FINDING_FIELDS — Conditions make the number reproducible and ready to become a check, as below.
Wrong: leave out the profile or run count. The owner cannot tell a regression from noise.
Check: every finding fills every field.

```text
check id, page or journey step, culprit: element selector, URL, or script
value: median [min–max] of N runs, or k of N runs over budget
budget and its source: Core Web Vitals threshold, baseline, or other
setup: runner and browser versions, profile, cache state, date
access level: black-box | gray-box | white-box
confidence: field | lab median | lab single run
tool-saw-input counts, and the raw file: report JSON, trace, or collector output
```

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used, here and in the reference files read.
PROFILE_CHECK — Verify each result names its profile, and mobile profiles use the mobile user agent.
MEASURE_CHECK — Confirm every run recorded non-zero request and timing counts.
INTERACT_CHECK — Verify each scripted interaction produced Event Timing entries.
REPORT_CHECK — Verify the report says "lab only" or cites field data before any Core Web Vitals claim.
TRACE_CHECK — Verify every confirmed finding has a traced spec, or a skipped spec whose `req.note` names the blocker.
