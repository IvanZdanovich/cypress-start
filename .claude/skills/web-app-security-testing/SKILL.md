---
name: web-app-security-testing
description: Use when testing the security of a running web app or HTTP API from outside, black-box or gray-box - writing a scope, checking authorization with test accounts, running ZAP, Nuclei, or schemathesis, confirming a finding, and tracing it into a spec. Not for guarded checks inside functional flows; use non-functional-testing.
---

# Intent

Produce security findings on a running system that were each confirmed by evidence a script checks, obtained without harming the system, and turned into a regression check.
When entries conflict or none applies, choose the reading that probes less and claims less over the one that finds more.

# Reasoning Principles

TREAT_PASSIVE_SCAN_AS_TRAFFIC — Treat a passive scan as traffic that needs the same scope as an active one.
A passive ZAP baseline on OWASP Juice Shop 20.5.0 downloaded a listed file and hit an error path, solving 2 challenges. If you call a spider harmless, it still fetches downloads and destructive GET links. The cost is that a site with no scope gets only what a visitor sees.

LIMIT_DEFAULT_TEMPLATE_SETS — Limit Nuclei to an allowlisted template set and a rate cap on any system you do not own.
The default Nuclei 3.11.1 scan crashed Juice Shop twice with heap exhaustion, after about 12,500 requests. If you run default templates, the target may go down and other users lose service. The cost is a template list to choose and keep.

TEST_TWO_TENANTS_TWO_ROLES — Test authorization with two accounts in two tenants and two roles, for read, write, delete, and list.
A check matrix with these accounts found all 7 seeded access-control defects; schemathesis with two peers found only read by id. ZAP and Nuclei found none. If you test with one account, no object-level flaw can show. The cost is four accounts the environment must hand out.

ASSERT_OBJECT_UNCHANGED — Assert that the other tenant's object is unchanged after a refused write or delete.
In confirmed bug bounty cases, 41.7% of object-access flaws changed an object rather than reading it. If you check only the refusal status, a handler that applied the change and then returned 404 passes. The cost is one read as the owner after each refused write.

LIMIT_TRUST_IN_SCANNERS — Limit what a scanner result can prove to headers, cookies, CORS, known CVEs, and some injection.
Four scanners together found 10 of 37 seeded defects, and none in sessions, exposure, XSS, SSRF, or uploads. If you report a clean scan as a clean app, the owner skips the classes the scan never touched. The cost is a report that lists what the scan could not cover.

DIFF_SCANS_BY_RULE — Diff scanner output by rule id and risk against the union of at least two runs on the unchanged build.
Crawl order varies between runs, so ZAP baseline output keyed by URL path changed on all 37 variants. Output keyed by rule id at Low and above changed on 6. If you diff by URL, noise reads as regressions. The cost is a stored baseline beside the scanner config.

DROP_ENVIRONMENT_WIDE_ALERTS — Drop informational and environment-wide header alerts unless they change an attack.
Alerts for COEP, COOP, CORP, Permissions-Policy, and HSTS on plain http appeared on every build, secure or not. If you report them, the real findings sink among them. The cost is a judgement per alert type, recorded once.

RUN_ONE_CVE_SCAN — Run one behavioural CVE scan, or compare the runtime version from headers with advisories.
Nuclei matched CVE-2026-111497 on Node 26.9.0, fixed in 26.12.1, while the check matrix tests only the app's logic. If you skip this, a vulnerable runtime goes unreported. The cost is an allowlisted template set under scope.

READ_SHIPPED_CODE_FIRST — Read every shipped script and its source map for keys, routes, and admin paths during discovery.
No scanner found the secret in JavaScript, the public source map, or the admin route in shipped code; reading the code did. If you skip it, admin routes stay out of the authorization checks. The cost is a fetch and a search per script.

CHECK_HEADERS_ON_ERRORS — Check security headers on a 404 and on a malformed-body 400, as well as on a normal page.
A secure build sent no CSP on a malformed body, because the header middleware ran after the body parser. If you read headers on the home page only, middleware order stays hidden. Following this costs nothing.

PROBE_ERROR_PATHS — Probe every API route with a malformed, a missing, and an oversized parameter, and read each error body.
In 12 of 12 agent audits that sent only valid requests, a seeded stack trace on malformed input went unfound. If you test only the happy path, leaked paths and versions stay hidden. The cost is three requests per route.

USE_MARKER_PAYLOADS — Use unique marker payloads and boolean differences, and send no destructive payload.
A marker such as `id=xss4821` confirmed reflected, stored, and DOM XSS, and a quote difference confirmed SQL injection without reading data. If you send destructive payloads, shared data changes for other users. The cost is a slower path to proving impact.

REACH_STATE_THROUGH_APP — Reach every tested state through the app's own UI or API.
A token-storage check that wrote the token itself then reported finding it. If you set up the state by hand, the check proves its own setup. The cost is a slower setup through the real flow.

PROBE_THROTTLE_WITH_UNKNOWN_NAME — Probe sign-in throttling with an account name that does not exist.
The first parallel run locked the spare account that another check signed in with. If you probe with a real account, real users and other checks get locked out. Following this costs nothing.

CHECK_SESSION_AFTER_SIGNIN — Check session rotation, server-side logout, cookie flags, and token storage after a real sign-in.
The matrix found all four session defects, while ZAP baseline saw only the flags of the cookie set before sign-in. If you inspect only anonymous cookies, session flaws stay hidden. The cost is a scripted sign-in.

COMPARE_ENUMERATION_BODIES — Compare the sign-in failure and password-reset responses for a known and an unknown account.
The matrix found both seeded account-enumeration defects, and no scanner reported either. If you check only the status, a different body still tells an attacker which accounts exist. The cost is one known account name.

TEST_CORS_AND_CSRF_ORIGINS — Test CORS with a foreign origin and `null` on signed-in data, and CSRF with a foreign Origin on a cookie write.
Only Nuclei found the reflected CORS defect, and no scanner found the CSRF one. A study found 27.5% of CORS-configured subdomains insecure. If you skip `null`, sandboxed pages that send it stay allowed. The cost is two requests per route that reads or writes with cookies.

JUDGE_DEBUG_PATHS_BY_BODY — Judge debug, metrics, VCS, and directory-listing paths by their body, not their status.
The matrix found the seeded debug endpoint, `.git` folder, and listing, plus `/metrics` and `/ftp` on Juice Shop; scanners reported none. If you trust the status, a 200 error page reads as exposure and a real one can pass. The cost is a short path list per stack.

COMPARE_API_FIELDS_WITH_UI — Compare each API response's fields with what the UI shows, and flag credential-like fields.
The matrix found the seeded excess-data defect, and no scanner did. If you check only status codes, internal fields reach every caller unseen. The cost is one page and one response per route.

AIM_SSRF_AT_OWN_ADDRESS — Aim SSRF probes at the app's own address or an authorised canary.
A probe at the app's own address confirmed the seeded SSRF defect, and no scanner found it. If you point the probe at a third party, the target attacks a host outside your scope. The cost is that internal network reach stays unproven.

MARK_TOKEN_EXPIRY_WHITE_BOX — Mark JWT expiry and audience checks as needing white-box access or a stale token.
The seeded missing expiry check was invisible to every outside approach, because an outsider cannot sign an expired token. If you claim it verified, the report holds a false all-clear. Following this costs nothing.

LABEL_CVSS_B — Label an outside severity score CVSS-B and state the access level beside it.
CVSS 4.0 names a base-only score CVSS-B. If you show a bare number, the reader takes a guess about the environment as measured. Following this costs nothing.

SEND_IDENTITY_COOKIE_IN_CYPRESS — Send each identity's cookie explicitly in Cypress, and return values through the command chain.
Cypress 16.5.0 has one cookie jar, so identities mix unless each request carries its own cookie. A line-by-line port from Playwright failed 19 of 36 checks with "mixing up async and sync code". If you return values outside the chain, checks fail at random. The cost is more verbose checks.

SEPARATE_AUDIT_FROM_FLOW_CHECKS — Run this audit against the target as its own task, and add in-flow quality checks only as guarded non-functional commands.
In-flow commands prove what one response or one element shows. An outside audit covers what they cannot, such as access across two tenants or a keyboard trap. If you fold the audit into functional flows, every flow repeats the scan. The cost is two places to look for quality checks.

KEEP_LIMITS_IN_CONSTRAINTS — Keep every budget, limit, and expected rule value from a finding in a constraint, not as a literal in a spec or command.
A constraint is the one place a reader and the sign-off report look for an agreed limit. If you copy a threshold into a spec, it drifts from the agreed limit and no requirement backs it. The cost is one import in every consumer.

# Method

FLOW: SCOPE → DISCOVER → INSPECT → PROBE → [SCAN] → CONFIRM → TRACE

SCOPE — Scope the work with a written statement before any active probe, and stay passive when there is none.
Done when the scope names hosts, accounts, probe classes, a request rate, a time window, and a stop contact. If you probe first, a default scan can take the system down before anyone agreed to it.

DISCOVER — Discover pages, forms, overlays, shipped scripts, source maps, and any public API document, reading each page's accessibility snapshot.
Done when the inventory lists every surface the checks in `references/check-classes.md` need. If you script flows before reading the page, they time out behind banners and dialogs.

INSPECT — Inspect headers, cookies, web storage, and shipped code passively.
Done when headers were read on a page, a 404, and a malformed-body 400, and storage and cookies after a real sign-in. If you probe before this, you send active traffic for facts a normal visitor already sees.

PROBE — Probe only the classes the scope lists, walking `references/check-classes.md` class by class with two tenants and two roles.
Done when every allowed class has a check that passes on a known-good state or reports a finding. If you explore freely instead, whole classes go untested.

SCAN — Scan with schemathesis, one allowlisted CVE template set, or ZAP, only under a scope that names them.
Done when scanner output was compared by rule with a noise baseline from at least two runs. If you scan without the baseline, run-to-run noise reads as findings.

CONFIRM — Confirm each finding with evidence a script checks, and replay it once with a fresh session.
Done when each finding carries the fields in `SHAPE_SECURITY_FINDING` or is reported as a lead. If you report unreplayed findings, a session artefact can reach the owner as a vulnerability.

TRACE — Trace each confirmed finding into a spec through the Constraints → Examples → Specs layers.
Done when the rule's limit sits in `cypress/constants/{api,ui}/` and the failing case is a named instance in the spec's examples file. The spec title states the requirement, with the bug in `req({ bugs })`. A finding that cannot be automated is a skipped spec whose `req()` note names why. If you stop at the report, the fix can regress unseen and the sign-off report never lists the check.

# Output Shape

SHAPE_SECURITY_FINDING — Shape each security finding with these fields.
Each field lets the owner rerun the finding or judge it without the tester. If you leave out the access level, the owner cannot tell a guess from a proof. The cost is longer findings.

```text
check id and defence
access level: black-box | gray-box | white-box; scope reference
requests and responses that show it, with the identity used
verified assertion: status, header, DOM marker, other tenant's ids, or canary read back
reproduction steps
confidence: confirmed | suspected (lead), with what would confirm it
severity: CVSS-B vector and score
regression check that now guards it, or why none can
```

# Validation

SCOPE_CHECK — Confirm a written scope existed before the first active probe or scan.
TEST_TWO_TENANTS_TWO_ROLES_CHECK — Verify every object route was called as the other tenant for read, write, delete, and list.
ASSERT_OBJECT_UNCHANGED_CHECK — Confirm every refused write or delete check reads the object back as its owner.
DIFF_SCANS_BY_RULE_CHECK — Verify the noise baseline holds at least two runs and the diff is keyed by rule id.
CHECK_HEADERS_ON_ERRORS_CHECK — Confirm headers were checked on a 404 and a malformed-body 400.
PROBE_ERROR_PATHS_CHECK — Confirm every API route received malformed, missing, and oversized parameters.
USE_MARKER_PAYLOADS_CHECK — Confirm no payload deleted or changed data the tester did not create.
CONFIRM_CHECK — Verify every confirmed finding has a scripted assertion and a replay with a fresh session.
LIMIT_TRUST_IN_SCANNERS_CHECK — Confirm the report lists the classes no scan or check covered.
TRACE_CHECK — Verify every confirmed finding has a traced spec, or a skipped spec whose `req()` note names the blocker.
