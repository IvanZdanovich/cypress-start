---
name: non-functional-testing
description: Use when designing or reviewing Cypress checks for performance, security, accessibility, or reliability inside functional flows. Not for auditing the running app from outside; use web-app-security-testing, web-accessibility-testing, or web-performance-testing.
---

# Intent

Produce guarded non-functional assertions for performance, security, accessibility, and reliability that run inside functional flows only when CI enables them.
When entries conflict or none applies, choose the option that keeps the functional verdict separate from the quality verdict.

# Reasoning Principles

ASK_WHAT_BREAKS_QUALITY — Ask what would make the flow slow, insecure, or unreliable, and add a check for each answer the specs do not cover.
If you only follow the functional requirements, the quality rule nobody wrote down stays untested. The cost is a short risk list per flow.

EMBED_CHECKS_IN_FLOWS — Embed non-functional checks in the functional specs that drive the same flow, rather than in a separate suite.
If you keep them in their own suite, they drift from the flow they claim to measure. The cost is a guard on every check.

PUT_CHECK_IN_OWN_IT — Put each non-functional assertion in its own `it` block declared in the spec.
If you add it to a functional `it`, a slow response fails the same verdict as a wrong response. The cost is one more `it` per check.

DECLARE_TESTS_IN_SPECS — Declare `describe`, `context`, and `it` only in specs, and keep commands to guarded assertions.
Mocha registers tests while the spec file loads. If a command declares a test, it registers during command execution, and Mocha mishandles it. Following this costs nothing.

RUN_ONLY_WITH_NFR_FLAG — Run the checks only when CI sets `NFR_CHECKS=true`, as in `NFR_CHECKS=true LANGUAGE=en COLOUR_THEME=default TARGET_ENV=qa npm run test`, in a stage of its own.
If timing checks run by default, network noise turns green suites red. The cost is a separate CI stage.

GUARD_INSIDE_COMMANDS — Guard each `nfr__` command inside its body with `if (Cypress.expose('nfrChecks'))`.
The dev and qa configs expose `nfrChecks` from `NFR_CHECKS`, and Cypress 16 removed `Cypress.env()`. If every caller checks the flag, at least one forgets, and a timing check runs in a normal build. Following this costs nothing.

IMPORT_THRESHOLDS — Import every limit from a frozen constraint export, such as `PERF.MAX_RESPONSE_MS` or `SECURITY.SENSITIVE_FIELDS`.
If you type the number into the check, it drifts from the agreed limit without anyone noticing. The cost is one import per limit.

GIVE_EACH_OPERATION_A_THRESHOLD — Give each operation its own threshold, with a separate one for list responses.
If you hold a list to a single item's limit, the check fails on normal data growth. If you hold a read to a write's limit, a slow read passes. The cost is more constraint entries.

ASSERT_WITH_MESSAGE — Assert with `expect(value, message)` inside the command, naming the quality rule and the measured value in the message.
If the check fails without a message, the report does not say which rule broke. Following this costs nothing.

ASSERT_RESPONSE_TIME — Assert `response.duration` against the threshold separately for each endpoint.
If you time a group of requests together, a failure cannot show which endpoint is slow. The cost is one assertion per endpoint.

ASSERT_PAYLOAD_SIZE — Assert `JSON.stringify(response.body).length` against `MAX_PAYLOAD_BYTES`.
If you only watch timeouts, payload growth slows every client long before one appears. Following this costs nothing.

ASSERT_ACCESS_DENIAL — Assert that a missing token, an invalid token, and the wrong role are each refused, before testing the feature behind them.
If you test only the happy path, an open endpoint passes, and feature checks hide the larger defect. The cost is three requests per protected endpoint.

PROBE_AUTH_BY_LAYER — Probe access at the transport, the resource, and the field level.
If you check one layer only, a leak at another passes, such as an allowed resource that returns a field the role must not see. The cost is a check per layer.

ASSERT_NO_SENSITIVE_FIELDS — Assert that no response body holds a field listed in `SECURITY.SENSITIVE_FIELDS`, such as a password, token, or secret.
If you check only the expected fields, a leaked secret passes every functional assertion. Following this costs nothing.

ASSERT_NO_STACK_TRACES — Assert that error responses carry no stack trace.
If you check only the status code, an error body that exposes the server's internals passes. Following this costs nothing.

ASSERT_STATE_AFTER_FAILURE — Assert that a rejected request at an auth, input, or upload boundary leaves the stored state unchanged.
If you check only the rejection, a partial write passes and corrupts later tests and real data. The cost is a read after each rejected request.

SEND_WRITES_TWICE — Send the same create or update twice, and assert that one record results and a concurrent edit is detected.
If you skip it, unsafe retries create duplicate records when the network is slow. The cost is a second request per write.

OBSERVE_WITHOUT_STUB — Observe network traffic with `cy.intercept()` and `cy.wait('@alias')`, never by giving `cy.intercept()` a changed response.
If you change the response, the check tests the stub, not the system. Following this costs nothing.

ASSERT_ACCESSIBLE_NAME — Assert that each interactive element exposes an accessible name through visible text, a `label`, `aria-label`, or `aria-labelledby`.
Prefer native naming and use ARIA as a fallback. If a control has no name, a screen reader announces it as unlabelled. Following this costs nothing.

ASSERT_FOCUS_AND_ALIGNMENT — Assert that focus is visible on each control a keyboard reaches, and that aligned elements share an edge.
If focus is invisible, keyboard users cannot tell where they are on the page. The cost is a keyboard walk per page.

LEAVE_OUT_DEDICATED_TOOLING — Leave load testing, penetration testing, and visual regression out of these checks.
They need their own tools. If you approximate them inside functional specs, the results are unreliable and slow the suite. The cost is a gap these checks do not close.

# Output Shape

PLACE_NFR_COMMANDS_BY_LAYER — Place API `nfr__` commands in `cypress/commands/api/` and UI ones in `cypress/commands/ui/`.
API commands take the response and an optional threshold. UI commands use `{ prevSubject: 'element' }`, as `cy.get(selector).nfr__<check>()`, and yield `cy.wrap(subject)` when disabled. If you mix layers in one command, it cannot serve every flow. Following this costs nothing.

SHAPE_NFR_CONTEXT — Shape coverage as a `context` whose middle title segment names the requirement, such as `Page.Performance.USER_ROLE`, with focused `it` blocks that call `nfr__` commands.
The segment lets the report tell quality failures from functional ones and group one requirement across pages. If you leave it out, quality and functional failures mix in one group. Following this costs nothing.

# Validation

ASK_WHAT_BREAKS_QUALITY_CHECK — Confirm every endpoint the requirement, changed flow, or risk note names has a performance and a security `context`.
IMPORT_THRESHOLDS_CHECK — Confirm every threshold is imported from a constraint and none is a literal.
ASSERT_ACCESS_DENIAL_CHECK — Confirm every protected endpoint is tested with a missing token, an invalid token, and a wrong role.
PUT_CHECK_IN_OWN_IT_CHECK — Confirm non-functional assertions sit in their own `it` blocks, and no command declares `describe`, `context`, or `it`.
GUARD_INSIDE_COMMANDS_CHECK — Confirm every `nfr__` command returns early when `NFR_CHECKS` is not `'true'`.
LEAVE_OUT_DEDICATED_TOOLING_CHECK — Confirm no check runs a load, penetration, or visual regression test.
