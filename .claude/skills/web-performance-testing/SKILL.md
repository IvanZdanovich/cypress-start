---
name: web-performance-testing
description: Use when testing the performance of a running web app and its HTTP API from outside - measuring Core Web Vitals and delivery in Cypress, keeping budgets as constraints, comparing runs with a baseline, reading Lighthouse, and writing findings. Not for single-response timing inside functional flows; use non-functional-testing.
---

# Intent

Produce performance findings on a running system that are each a repeatable lab measurement, stated with its conditions, compared with a budget, and ready to become a regression check.
When entries conflict or none applies, choose the reading that sends less traffic and states fewer claims about real users.

# Reasoning Principles

SET_MOBILE_UA_WITH_VIEWPORT — Set the mobile user agent whenever you set a mobile viewport.
With a phone viewport and Playwright's default desktop user agent, Wikipedia served its desktop page, 1,248 elements against 907. If you set `isMobile` alone, you measure a page phones never get. Use Lighthouse's mobile values: 412 by 823, ratio 1.75, 4x CPU, 150 ms RTT. The cost is one profile object.

GATE_ON_RUNNER_CHECKS — Gate on checks in the browser runner the project already uses, judged by one shared budget module.
On 27 seeded defects, a Playwright collector found 27, Cypress 26, and the Lighthouse CI recommended preset 11. The runners raised no false alarms on the good build. If you gate on Lighthouse alone, interaction, caching, and API defects pass. The cost is a collector and budgets you maintain.

USE_LIGHTHOUSE_FOR_DIAGNOSIS — Use Lighthouse 13 to explain a cause, never its pass or score as proof of no problem.
Lighthouse 13 skips `no-store` responses by design and has no script compression, font count, or API audit. Its score ranged from 0.77 to 1 across ten runs of one page. If you report the score, noise moves the verdict and the cause stays hidden. The cost is reading insights by hand.

COMPARE_WITH_OWN_BASELINE — Compare a check the good build already fails with its stored baseline value, failing when the value grows.
A defect only raised render-blocking savings from 150 to 270 ms, which pass or fail cannot show. With a stored baseline to compare against, Lighthouse found 16 defects instead of 11. If you waive the failing audit, every new regression of that kind hides behind it. The cost is a stored baseline and an update rule.

JUDGE_TIMING_ON_MEDIANS — Judge timing budgets on the median of three cold runs, and flag a result as borderline when its range crosses the budget.
On the fixture, none of 2,100 single-run verdicts differed from the median of three. On GitHub, Lighthouse TBT fell on the other side of 200 ms in 4 of 10 single runs. If you trust one run near a threshold, luck decides. The cost is three times the run time.

RUN_STRUCTURAL_CHECKS_ONCE — Run header, size, count, image-fit, redirect, and payload checks once.
None of these checks changed verdict across 10 runs on five public sites; only timing checks did. If you repeat them, you add traffic and time for no new answer. Following this costs nothing.

REPORT_INTERMITTENT_AS_RATE — Report an intermittent shift or stall as the share of runs over budget, from at least ten runs.
Wikipedia's mobile page shifted 0.358 in 1 of 10 runs under one setup and 3 of 10 under another. The median of three hid it every time. If you report the median, a defect that reaches field p75 reads as a pass. The cost is ten runs per suspected page.

COMPARE_WITHIN_ONE_SETUP — Compare a page only with itself under the same setup, profile, and run count.
The Playwright collector and Lighthouse disagreed on LCP in both directions: react.dev 1,610 against 934 ms, gov.uk 952 against 1,714 ms. If you use a Lighthouse number as a Playwright budget, the verdict depends on the tool. Following this costs nothing.

WAIT_TO_SETTLE_AFTER_LOAD — Wait a fixed settle time after `load` and after each interaction before reading metrics.
Late shifts and a late LCP happen after the `load` event. This study waited 3 seconds after load and 1.5 after each interaction. If you read at `load`, those defects never enter the measurement. The cost is the settle time per page.

USE_TRUSTED_INPUT — Use `cy.press` or CDP `Input.dispatch*` for every interaction you time.
Cypress `.click()` and `.type()` produced no Event Timing entries, so the interaction check passed for every handler. Event Timing rounds durations to 8 ms. If you use synthetic events, a 300 ms handler passes. The cost is CDP calls through `Cypress.automation`.

TIME_DOCUMENT_WITH_CY_REQUEST — Time the document, its redirects, and its size from `cy.request` in Cypress, asking for gzip when you read a body.
Inside the Cypress app frame, TTFB read 4 to 8 ms against a server that waited 1.2 s. The proxy rewrote a 655-byte document to 3,027 bytes. Brotli bodies came back undecoded. If you read Navigation Timing there, three checks pass falsely. The cost is server-only timing without the user's network.

CHECK_DELIVERY_FROM_HEADERS — Check compression of every text response over 1 KB and the cache lifetime of static files from response headers.
Missing compression and `no-store` on static files were found from headers by both runners and missed by Lighthouse 13. If you trust the report, cheap fixes go unreported. Expect static `max-age` of at least a day, and a year with `immutable` for versioned files. The cost is nothing extra per page.

CHECK_IMAGES_AGAINST_SLOTS — Check each image against its slot: natural size over twice the rendered size times the pixel ratio, or a JPEG or PNG over 50 KB.
Images are usually the LCP element and the largest bytes. Cypress keeps the host ratio of 2 on a Retina Mac, so set it with CDP `Emulation.setDeviceMetricsOverride`. If you skip the ratio, the check measures the wrong slot. The cost is one DOM pass per page.

FIND_CHAINS_IN_RESOURCE_TIMING — Find fetch chains of depth three or more, and ten or more requests of one URL pattern, in Resource Timing.
No Lighthouse audit covers request waterfalls or one request per list item; both runners found them. Replace numeric ids with `:id` to group patterns. If you count all requests, parallel ones raise false alarms. The cost is a heuristic that needs the URLs in the report.

COMPARE_PAYLOADS_WITH_UI — Compare each JSON response's fields and items with what the page renders, flagging over 20 fields or 200 items.
A size threshold alone flagged a 103,388-byte GitHub response whose need nobody outside can judge. If you call size alone over-fetching, the owner rejects the finding. Report it as a suspicion with both counts. The cost is counting rendered items.

MEASURE_API_AT_LOW_RATE — Measure API latency with three sequential requests per endpoint, judging the median against 500 ms.
A full five-page audit sent 47 to 130 requests, which is safe on any system. If you run k6 or oha against a system you do not own, the audit can become an outage. The cost is no answer about latency under load.

GET_WRITTEN_LOAD_PERMISSION — Get written permission before any load, soak, or concurrency test.
Low p50 latency, N+1 on a list the user controls, missing pagination, and throughput claims all need a load test to confirm. If you run one without permission, you risk an outage, a block, and legal exposure. The cost is waiting for the owner.

PLAN_FIELD_DATA_KEY — Plan a CrUX API key or the owner's real-user data before the audit, or report "lab only".
On 2026-12-08, PageSpeed Insights without a key had a daily quota of 0, and the CrUX API returned 403. Core Web Vitals (Google's page-speed measures: LCP, INP, CLS) are p75 field values, Chrome only. If you call a lab run a Core Web Vitals pass, you claim what you did not measure. The cost is setting up a key.

GROUP_THIRD_PARTIES_BY_OWNER — Group third-party bytes and main-thread time by owning organisation, using Long Animation Frame script attribution.
On GitHub, an origin rule blamed `github.githubassets.com`, GitHub's own asset host, for 1,825,630 bytes. If you treat every other origin as a third party, the owner gets the wrong fix. The cost is an entity list that needs upkeep.

FIND_DUPLICATES_BY_INSTALL_PATH — Find duplicate packages as one package name under two `node_modules` paths in the source map.
Counting files per package flagged MDN for lit-html wrongly. Two install paths found the seeded duplicate. If you count files, large single packages read as duplicates. The cost is fetching each source map.

RATE_BY_JOURNEY_AND_BAND — Rate severity by the journey and the Core Web Vitals band, and confidence by evidence: field, lab median, then lab single run.
The good, needs-improvement, and poor bands are documented; links to revenue were not measured. If you rank by raw value, a lab result on a minor page outranks a poor field metric on checkout. Following this costs nothing.

SEPARATE_AUDIT_FROM_FLOW_CHECKS — Run this audit against the target as its own task, and add in-flow quality checks only as guarded non-functional commands.
In-flow commands prove what one response or one element shows. An outside audit covers what they cannot, such as access across two tenants or a keyboard trap. If you fold the audit into functional flows, every flow repeats the scan. The cost is two places to look for quality checks.

KEEP_LIMITS_IN_CONSTRAINTS — Keep every budget, limit, and expected rule value from a finding in a constraint, not as a literal in a spec or command.
A constraint is the one place a reader and the sign-off report look for an agreed limit. If you copy a threshold into a spec, it drifts from the agreed limit and no requirement backs it. The cost is one import in every consumer.

GATE_TIMING_SPECS_BY_FLAG — Gate every timing regression spec behind `NFR_CHECKS=true`, like the other environment-sensitive checks.
The flag keeps timing out of the functional verdict, because timing on a shared test environment changes between runs. If you run a budget on every run, network noise turns a green suite red. The cost is a CI stage that sets the flag.

# Method

FLOW: SELECT → PROFILE → MEASURE → INTERACT → EVALUATE → [DIAGNOSE] → REPORT → TRACE

SELECT — Select one to three key journeys and the pages each one visits.
Done when the journeys and their pages are written down. If you measure every page, you add traffic and still miss the steps users care about.

PROFILE — Profile every run with one named setup: user agent, viewport, device pixel ratio, CPU throttle, network, and cache state.
Done when the setup and tool versions are recorded beside the first number. If you run unthrottled on a fast laptop, every budget passes.

MEASURE — Measure each page with one discarded warm-up and three cold-cache runs, collecting in-page timing, headers, resources, and coverage.
Done when each run holds a non-zero count of requests and timing entries. If you trust an empty measurement, it passes every budget.

INTERACT — Interact once per journey with trusted input, and read the Event Timing entries it produces.
Done when each scripted interaction produced at least one Event Timing entry. If you script no interaction, slow click and typing handlers never show.

EVALUATE — Evaluate each check in `references/checks-by-access.md` against its budget, one run for structural checks and the median of three for timing.
Done when every check has a verdict, a value, and a run count. If you mix the two kinds, you either waste runs or let noise decide.

DIAGNOSE — Diagnose each timing finding with one Lighthouse run per page, reading its insights for the cause.
Done when each timing finding names a cause or says none was found. If you skip it, the owner gets a number with no place to start.

REPORT — Report each finding in the shape of `SHAPE_PERFORMANCE_FINDING`, with the gaps outside access stated.
Done when each finding carries its conditions and raw file, and the report says "lab only" when there is no field data. If you report a bare number, nobody can reproduce it.

TRACE — Trace each confirmed finding into a spec through the Constraints → Examples → Specs layers.
Done when the rule's limit sits in `cypress/constants/{api,ui}/` and the failing case is a named instance in the spec's examples file. The spec title states the requirement, with the bug in `req({ bugs })`. A finding that cannot be automated is a skipped spec whose `req()` note names why. If you stop at the report, the fix can regress unseen and the sign-off report never lists the check.

# Output Shape

SHAPE_PERFORMANCE_FINDING — Shape each performance finding with these fields.
Conditions make the number reproducible and ready to become a check. If you leave out the profile or run count, the owner cannot tell a regression from noise. The cost is longer findings.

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

GET_WRITTEN_LOAD_PERMISSION_CHECK — Confirm no load, soak, or concurrency test ran without written permission.
PROFILE_CHECK — Verify each result names its profile, and mobile profiles use the mobile user agent.
MEASURE_CHECK — Confirm every run recorded non-zero request and timing counts.
INTERACT_CHECK — Verify each scripted interaction produced Event Timing entries.
JUDGE_TIMING_ON_MEDIANS_CHECK — Confirm every timing verdict uses at least three runs and marks borderline ranges.
REPORT_INTERMITTENT_AS_RATE_CHECK — Verify each intermittent finding states k of N runs.
COMPARE_WITHIN_ONE_SETUP_CHECK — Confirm no budget mixes numbers from different setups.
REPORT_CHECK — Verify the report says "lab only" or cites field data before any Core Web Vitals claim.
TRACE_CHECK — Verify every confirmed finding has a traced spec, or a skipped spec whose `req()` note names the blocker.
