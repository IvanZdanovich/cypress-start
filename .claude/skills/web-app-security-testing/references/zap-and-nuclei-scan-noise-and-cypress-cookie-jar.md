# ZAP and Nuclei scan noise, and the Cypress cookie jar

SCANS_DIFFED_BY_RULE_ID_AGAINST_TWO_RUN_BASELINE — Use rule id and risk, against the union of at least two runs on the unchanged build.
Wrong: diff by URL. Noise reads as regressions.
Check: the noise baseline holds at least two runs and the diff is keyed by rule id.
Why: ZAP baseline output keyed by URL path changed on all 37 variants. Output keyed by rule id at Low and above changed on 6.

ENVIRONMENT_WIDE_HEADER_ALERTS_DROPPED — Keep one only if a confirmed finding uses the missing header, and record the judgement once per type.
Wrong: report them. The real findings sink among them.
Check: no reported header alert appears on every build.
Why: alerts for COEP, COOP, CORP, Permissions-Policy, and HSTS on plain http appeared on every build, secure or not.

ONE_BEHAVIOURAL_CVE_SCAN_OR_RUNTIME_VERSION_CHECK — Or compare the runtime version from headers with advisories; the check matrix tests only the app's logic.
Wrong: skip this. A vulnerable runtime goes unreported.
Check: the runtime version was judged.
Why: Nuclei matched CVE-2026-111497 on Node 26.9.0, fixed in 26.12.1.

CYPRESS_IDENTITY_COOKIE_SENT_EXPLICITLY_PER_REQUEST — Cypress 16.5.0 has one cookie jar; return values through the command chain.
Wrong: return values outside the chain. Checks fail at random.
Check: every request names its identity.
Why: a line-by-line port from Playwright failed 19 of 36 checks with "mixing up async and sync code".

SCANNER_PROVES_ONLY_HEADERS_COOKIES_CORS_CVE_SOME_INJECTION — List in the report what the scan could not cover.
Wrong: report a clean scan as a clean app. The owner skips the classes the scan never touched.
Check: the report lists the classes no scan or check covered.
Why: four scanners together found 10 of 37 seeded defects, and none in sessions, exposure, XSS, SSRF, or uploads.
