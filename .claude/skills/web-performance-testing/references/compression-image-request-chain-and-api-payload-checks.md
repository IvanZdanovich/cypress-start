# Compression, image, request-chain, and API payload checks

COMPRESSION_OVER_1KB_AND_CACHE_LIFETIME_FROM_HEADERS — Expect static `max-age` of at least a day, and a year with `immutable` for versioned files.
Wrong: trust the Lighthouse report. Version 13 missed both missing compression and `no-store` on static files.
Check: every text response over 1 KB was checked.

IMAGE_VS_SLOT_2X_RENDERED_SIZE_TIMES_DPR_OR_50KB_PNG — Flag a natural size over twice the slot times the pixel ratio, or a JPEG or PNG over 50 KB.
Wrong: skip the ratio. The check measures the wrong slot.
Check: the check read the emulated pixel ratio.
Why: Cypress keeps the host ratio of 2 on a Retina Mac, so set it with CDP `Emulation.setDeviceMetricsOverride`.

FETCH_CHAIN_DEPTH_3_OR_10_REQUESTS_PER_URL_PATTERN — Read Resource Timing, and replace numeric ids with `:id` to group patterns.
Wrong: count all requests. Parallel ones raise false alarms.
Check: the finding lists the URLs.
Why: no Lighthouse audit covers request waterfalls or one request per list item; both runners found them.

JSON_OVER_20_FIELDS_OR_200_ITEMS_VS_RENDERED — Report it as a suspicion with both counts.
Wrong: call size alone over-fetching. The owner rejects the finding.
Check: each finding gives the sent and the rendered count.
Why: a size threshold alone flagged a 103,388-byte GitHub response whose need nobody outside can judge.

API_LATENCY_3_SEQUENTIAL_REQUESTS_MEDIAN_500MS — This says nothing about latency under load.
Wrong: run k6 or oha against a system you do not own. The audit can become an outage.
Check: no endpoint got parallel requests.
Why: a full five-page audit sent 47 to 130 requests, which is safe on any system.

THIRD_PARTY_COST_BY_OWNING_ORGANISATION — Use Long Animation Frame script attribution, and an entity list that needs upkeep.
Wrong: treat every other origin as a third party. The owner gets the wrong fix.
Check: the site's own asset hosts are not listed as third parties.
Why: on GitHub, an origin rule blamed `github.githubassets.com`, GitHub's own asset host, for 1,825,630 bytes.

DUPLICATE_PACKAGE_BY_TWO_NODE_MODULES_PATHS — Read them in the source map.
Wrong: count files. Large single packages read as duplicates.
Check: each duplicate names both paths.
Why: counting files per package flagged MDN for lit-html wrongly.
