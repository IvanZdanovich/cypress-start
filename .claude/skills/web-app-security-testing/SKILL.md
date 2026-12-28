---
name: web-app-security-testing
description: Use when testing the security of a running web app or HTTP API from outside, black-box or gray-box - writing a scope, checking authorization with test accounts, running ZAP, Nuclei, or schemathesis, confirming a finding, and tracing it into a spec. Not for guarded checks inside functional flows; use non-functional-testing.
---

# Intent

Produce security findings on a running system that were each confirmed by evidence a script checks, obtained without harming the system, and turned into a regression check.
When entries conflict or none applies, choose the reading that probes less and claims less over the one that finds more.

# Steps

FLOW: SCOPE → DISCOVER → INSPECT → PROBE → [SCAN] → CONFIRM → TRACE

SCOPE — Scope the work with a written statement before any active probe, and stay passive when there is none.
Done when the scope names hosts, accounts, probe classes, a request rate, a time window, and a stop contact. If you probe first, a default scan can take the system down before anyone agreed to it.

DISCOVER — Discover pages, forms, overlays, shipped scripts, source maps, and any public API document, reading each page's accessibility snapshot.
Done when the inventory lists every surface the checks in `references/web-security-check-classes-to-probe.md` need. If you script flows before reading the page, they time out behind banners and dialogs.

INSPECT — Inspect headers, cookies, web storage, and shipped code passively.
Done when headers were read on a page, a 404, and a malformed-body 400, and storage and cookies after a real sign-in. If you probe before this, you send active traffic for facts a normal visitor already sees.

PROBE — Probe only the classes the scope lists, walking `references/web-security-check-classes-to-probe.md` class by class with two tenants and two roles.
Done when every allowed class has a check that passes on a known-good state or reports a finding. If you explore freely instead, whole classes go untested.

SCAN — Scan with schemathesis, one allowlisted CVE template set, or ZAP, only under a scope that names them.
Done when scanner output was compared by rule with a noise baseline from at least two runs. If you scan without the baseline, run-to-run noise reads as findings.

CONFIRM — Confirm each finding with evidence a script checks, and replay it once with a fresh session.
Done when each finding carries the fields in `SECURITY_FINDING_FIELDS` or is reported as a lead. If you report unreplayed findings, a session artefact can reach the owner as a vulnerability.

TRACE — Trace each confirmed finding into a spec through the Constraints → Examples → Specs layers.
Done when the rule's limit sits in `cypress/constants/{api,ui}/` and the failing case is a named instance in the spec's examples file. The spec title states the requirement, with the bug in `req.bugs`. A finding that cannot be automated is a skipped spec whose `req.note` says why. If you stop at the report, the fix can regress unseen.

# References

| Situation                                                                    | File                                                             |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Walking the classes the scope lists                                          | `references/web-security-check-classes-to-probe.md`              |
| Writing checks for sign-in, origins, tokens, or response data                | `references/session-cors-csrf-and-response-field-checks.md`      |
| Rating or reporting a finding                                                | `references/security-finding-fields-and-cvss-rating.md`          |
| Running ZAP, Nuclei, or schemathesis, or writing the check matrix in Cypress | `references/zap-and-nuclei-scan-noise-and-cypress-cookie-jar.md` |

# Reasoning Principles

PASSIVE_SCAN_NEEDS_SAME_WRITTEN_SCOPE_AS_ACTIVE — A site with no scope gets only what a visitor sees.
Wrong: call a spider harmless. It still fetches downloads and destructive GET links.
Check: no spider ran without a scope.
Why: a passive ZAP baseline on OWASP Juice Shop 20.5.0 downloaded a listed file and hit an error path, solving 2 challenges.

NUCLEI_ONLY_ALLOWLISTED_TEMPLATES_WITH_RATE_CAP — This holds on any system you do not own.
Wrong: run default templates. The target may go down and other users lose service.
Check: the command names its templates and its rate.
Why: the default Nuclei 3.11.1 scan crashed Juice Shop twice with heap exhaustion, after about 12,500 requests.

AUTHZ_WITH_TWO_TENANTS_TWO_ROLES_READ_WRITE_DELETE_LIST — The environment must hand out four accounts.
Wrong: test with one account. No object-level flaw can show.
Check: every object route was called as the other tenant for read, write, delete, and list.
Why: a check matrix with these accounts found all 7 seeded access-control defects; schemathesis with two peers found only read by id. ZAP and Nuclei found none.

REFUSED_WRITE_OR_DELETE_OBJECT_READ_BACK_AS_OWNER — The object must be unchanged, whatever the status says.
Wrong: check only the refusal status. A handler that applied the change and then returned 404 passes.
Check: every refused write or delete check reads the object back as its owner.
Why: in confirmed bug bounty cases, 41.7% of object-access flaws changed an object rather than reading it.

SCANNER_PROVES_ONLY_HEADERS_COOKIES_CORS_CVE_SOME_INJECTION — List in the report what the scan could not cover.
Wrong: report a clean scan as a clean app. The owner skips the classes the scan never touched.
Check: the report lists the classes no scan or check covered.
Why: four scanners together found 10 of 37 seeded defects, and none in sessions, exposure, XSS, SSRF, or uploads.

SHIPPED_SCRIPTS_AND_SOURCE_MAPS_READ_FOR_KEYS_AND_ROUTES — Do it during discovery, so admin paths join the authorization checks.
Wrong: skip it. Admin routes stay out of the authorization checks.
Check: every shipped script was searched.
Why: no scanner found the secret in JavaScript, the public source map, or the admin route in shipped code.

SECURITY_HEADERS_CHECKED_ON_404_AND_MALFORMED_400 — Check them on a normal page too.
Wrong: read headers on the home page only. Middleware order stays hidden.
Check: headers were checked on a 404 and a malformed-body 400.
Why: a secure build sent no CSP on a malformed body, because the header middleware ran after the body parser.

API_ROUTE_GETS_MALFORMED_MISSING_OVERSIZED_PARAMETER — Send three requests per route, and read each error body.
Wrong: test only the happy path. Leaked paths and versions stay hidden.
Check: every API route received malformed, missing, and oversized parameters.
Why: in 12 of 12 agent audits that sent only valid requests, a seeded stack trace on malformed input went unfound.

MARKER_PAYLOAD_AND_BOOLEAN_DIFF_NEVER_DESTRUCTIVE — A marker such as `id=xss4821` confirms XSS; a quote difference confirms SQL injection without reading data.
Wrong: send destructive payloads. Shared data changes for other users.
Check: no payload deleted or changed data the tester did not create.

TESTED_STATE_REACHED_THROUGH_APP_UI_OR_API — Go through the real flow, although it is slower.
Wrong: set up the state by hand. The check proves its own setup.
Check: no check writes the state it then looks for.
Why: a token-storage check that wrote the token itself then reported finding it.

THROTTLE_PROBED_WITH_UNKNOWN_ACCOUNT_NAME — The name must not exist.
Wrong: probe with a real account. Real users and other checks get locked out.
Check: no real account was locked.
Why: the first parallel run locked the spare account that another check signed in with.

SSRF_PROBE_AT_OWN_ADDRESS_OR_AUTHORISED_CANARY — Internal network reach then stays unproven, so say so.
Wrong: point the probe at a third party. The target attacks a host outside your scope.
Check: no probe names a third-party host.

AUDIT_IS_OWN_TASK_FLOWS_HOLD_ONLY_NFR_COMMANDS — An outside audit covers what one response cannot show, such as a keyboard trap.
Wrong: fold the audit into functional flows. Every flow repeats the scan.
Check: functional specs hold no audit scan, only guarded non-functional commands.

AUDIT_LIMIT_IN_CONSTRAINT_FILE_NOT_IN_SPEC_OR_COMMAND — Readers and the sign-off report look there for the agreed limit.
Wrong: type a budget or rule value into the spec. It drifts, and no requirement backs it.
Check: each limit from a finding is imported from `cypress/constants/`.

# Output Shape

SECURITY_FINDING_FIELDS_FROM_REFERENCE_FILE — Take the shape from `references/security-finding-fields-and-cvss-rating.md`.
Wrong: report in free text. The owner cannot replay the finding or see how sure it is.
Check: each confirmed finding fills every field.

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used, here and in the reference files read.
SCOPE_CHECK — Confirm a written scope existed before the first active probe or scan.
CONFIRM_CHECK — Verify every confirmed finding has a scripted assertion and a replay with a fresh session.
TRACE_CHECK — Verify every confirmed finding has a traced spec, or a skipped spec whose `req.note` names the blocker.
