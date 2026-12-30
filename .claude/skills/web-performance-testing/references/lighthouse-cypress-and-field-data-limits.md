# Limits of Lighthouse, Cypress, and field data

LIGHTHOUSE_EXPLAINS_CAUSE_NEVER_PROVES_NO_PROBLEM — Read its insights by hand, not its pass or score.
Wrong: report the score. Noise moves the verdict and the cause stays hidden.
Check: no conclusion rests on a Lighthouse score.
Why: Lighthouse 13 skips `no-store` responses by design and has no script compression, font count, or API audit. Its score ranged from 0.77 to 1 across ten runs of one page.

SETTLE_3S_AFTER_LOAD_1_5S_AFTER_INTERACTION — Late shifts and a late LCP happen after the `load` event.
Wrong: read at `load`. Those defects never enter the measurement.
Check: no metric is read at `load`.
Why: This study waited 3 seconds after load and 1.5 after each interaction.

CYPRESS_DOCUMENT_TIMED_BY_CY_REQUEST — Time the document, its redirects, and its size there, and ask for gzip when you read a body.
Wrong: read Navigation Timing there. Three checks pass falsely.
Check: no document timing comes from Navigation Timing in Cypress.
Why: inside the Cypress app frame, TTFB read 4 to 8 ms against a server that waited 1.2 s. The proxy rewrote a 655-byte document to 3,027 bytes. Brotli bodies came back undecoded.

CRUX_KEY_OR_RUM_DATA_ELSE_REPORT_SAYS_LAB_ONLY — LCP, INP, and CLS are p75 field values, Chrome only; plan the key before the audit.
Wrong: call a lab run a Core Web Vitals pass. You claim what you did not measure.
Check: no lab run is called a Core Web Vitals pass.
Why: on 2026-12-08, PageSpeed Insights without a key had a daily quota of 0, and the CrUX API returned 403.

FAILING_CHECK_COMPARED_WITH_STORED_BASELINE_VALUE — Fail when the value grows, for a check the good build already fails.
Wrong: waive the failing audit. Every new regression of that kind hides behind it.
Check: each waived check has a stored value.
Why: a defect only raised render-blocking savings from 150 to 270 ms. With a baseline, Lighthouse found 16 defects instead of 11.

INTERMITTENT_SHIFT_AS_RATE_OF_AT_LEAST_10_RUNS — Report the share of runs over budget.
Wrong: report the median. A defect that reaches field p75 reads as a pass.
Check: each intermittent finding states k of N runs.
Why: Wikipedia's mobile page shifted 0.358 in 1 of 10 runs under one setup and 3 of 10 under another. The median of three hid it every time.
