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
