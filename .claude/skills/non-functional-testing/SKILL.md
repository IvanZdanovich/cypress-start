---
name: non-functional-testing
description: Use when designing or reviewing Cypress checks for performance, security, accessibility, or reliability inside functional flows. Not for auditing the running app from outside; use web-app-security-testing, web-accessibility-testing, or web-performance-testing.
---

# Intent

Produce guarded non-functional assertions for performance, security, accessibility, and reliability that run inside functional flows only when CI enables them.
When entries conflict or none applies, choose the option that keeps the functional verdict separate from the quality verdict.

# Reasoning Principles

EACH_FLOW_ASKED_WHAT_MAKES_IT_SLOW_INSECURE_UNRELIABLE — Add a check for each answer the specs do not cover.
Wrong: follow only the functional requirements. The quality rule nobody wrote down stays untested.
Check: every endpoint in the changed flow has a performance and a security `context`.

NFR_CHECK_IN_THE_SPEC_THAT_DRIVES_THE_FLOW — It needs no suite of its own.
Wrong: keep a separate suite. It drifts from the flow it claims to measure.
Check: each check sits in the functional spec of its flow.

NFR_ASSERTION_IN_ITS_OWN_IT_BLOCK — One verdict covers behaviour, the other covers quality.
Wrong: add it to a functional `it`. A slow response fails the same verdict as a wrong response.
Check: no `it` mixes a functional and a non-functional assertion.

DESCRIBE_CONTEXT_IT_ONLY_IN_SPECS_NOT_IN_COMMANDS — Mocha registers tests while the spec file loads.
Wrong: declare a test inside a command. Mocha registers it too late and mishandles it.
Check: no command declares `describe`, `context`, or `it`.

NFR_CHECKS_TRUE_SET_ONLY_IN_ITS_OWN_CI_STAGE — Run `NFR_CHECKS=true LANGUAGE=en COLOUR_THEME=default TARGET_ENV=qa npm run test` there.
Wrong: run timing checks by default. Network noise turns green suites red.
Check: a normal run executes no `nfr__` assertion.

NFR_COMMAND_GUARDED_BY_CYPRESS_EXPOSE_NFRCHECKS — Open the body with `if (Cypress.expose('nfrChecks'))`; the dev and qa configs fill it from `NFR_CHECKS`.
Wrong: let each caller check the flag. One forgets, and a timing check runs in a normal build.
Check: every `nfr__` command holds the guard, and none reads `Cypress.env()`, which Cypress 16 removed.

THRESHOLD_IMPORTED_FROM_FROZEN_CONSTRAINT — For example `PERF.MAX_RESPONSE_MS` or `SECURITY.SENSITIVE_FIELDS`.
Wrong: type the number into the check. It drifts from the agreed limit without anyone noticing.
Check: no `nfr__` command or spec holds a literal limit.

THRESHOLD_PER_OPERATION_LISTS_HAVE_THEIR_OWN — A read, a write, and a list response each get a limit.
Wrong: hold a list to a single item's limit. The check fails on normal data growth.
Check: each operation under test names its own threshold.

EXPECT_VALUE_WITH_MESSAGE_RULE_AND_MEASURED_VALUE — Write `expect(value, message)`.
Wrong: leave the message out. The report does not say which quality rule broke.
Check: every `nfr__` assertion has a message with the rule and the value.

RESPONSE_DURATION_ASSERTED_PER_ENDPOINT — Compare each `response.duration` with its threshold.
Wrong: time a group of requests together. A failure cannot show which endpoint is slow.
Check: each endpoint has its own duration assertion.

JSON_STRINGIFY_BODY_LENGTH_UNDER_MAX_PAYLOAD_BYTES — Assert `JSON.stringify(response.body).length`.
Wrong: only watch timeouts. Payload growth slows every client long before one appears.
Check: each endpoint with a performance `context` has a payload limit.

MISSING_TOKEN_INVALID_TOKEN_WRONG_ROLE_EACH_REFUSED — Test the three refusals before the feature behind them.
Wrong: test only the allowed user. An endpoint open to everyone passes.
Check: every protected endpoint has all three requests.

ACCESS_PROBED_AT_TRANSPORT_RESOURCE_AND_FIELD_LEVEL — A user may be allowed the record but not every field in it.
Wrong: check one level. An allowed resource returns a field the role must not see.
Check: each protected resource has a check per level.

BODY_HOLDS_NO_SECURITY_SENSITIVE_FIELDS_ENTRY — The list names fields such as a password, token, or secret.
Wrong: check only the expected fields. A leaked secret passes every functional assertion.
Check: every response body in the flow is searched for the list.

ERROR_RESPONSE_HOLDS_NO_STACK_TRACE — Read the body, not only the status.
Wrong: check only the status code. An error body that exposes the server's internals passes.
Check: every error response under test has this assertion.

STATE_READ_BACK_AFTER_REJECTED_AUTH_INPUT_OR_UPLOAD — The stored state must be unchanged.
Wrong: check only the rejection. A partial write passes and corrupts real data.
Check: a read follows each rejected request.

SAME_WRITE_SENT_TWICE_LEAVES_ONE_RECORD — Also send two edits at once, and assert that the conflict is detected.
Wrong: send each write once. Retries on a slow network create duplicates that no test shows.
Check: each create and update in the flow has a repeated request.

CY_INTERCEPT_OBSERVES_NEVER_CHANGES_THE_RESPONSE — Use `cy.intercept()` with `cy.wait('@alias')`.
Wrong: give `cy.intercept()` a changed response. The check tests the stub, not the system.
Check: no `nfr__` check passes a response to `cy.intercept()`.

CONTROL_HAS_ACCESSIBLE_NAME_NATIVE_FIRST — It comes from visible text, a `label`, `aria-label`, or `aria-labelledby`.
Wrong: check only that the control is visible. A screen reader announces it with no name.
Check: every interactive element in the flow has a name assertion.

KEYBOARD_FOCUS_VISIBLE_AND_ELEMENTS_ALIGNED — Walk the page by keyboard; aligned elements must share an edge.
Wrong: test by mouse only. Keyboard users cannot tell where they are on the page.
Check: each control the keyboard reaches has a visible focus assertion.

NO_LOAD_PENETRATION_OR_VISUAL_REGRESSION_IN_SPECS — Those need their own tools.
Wrong: approximate them here. The results are unreliable, and the suite gets slow.
Check: no `nfr__` check sends parallel load, attacks the app, or compares screenshots.

# Output Shape

NFR_COMMAND_FILE_BY_LAYER_API_OR_UI — Put API ones in `cypress/commands/api/` and UI ones in `cypress/commands/ui/`.
Wrong: mix the layers in one command. It cannot serve every flow.
Check: API commands take the response and an optional threshold; UI commands use `{ prevSubject: 'element' }` and yield `cy.wrap(subject)` when disabled.

NFR_CONTEXT_TITLE_MIDDLE_SEGMENT_NAMES_REQUIREMENT — For example `Page.Performance.USER_ROLE`, with `it` blocks that call `nfr__` commands.
Wrong: leave the segment out. The report mixes quality failures with functional ones.
Check: every non-functional `context` has the segment.

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used.
FLAG_OFF_CHECK — Run the changed specs without `NFR_CHECKS`, and confirm no quality assertion runs.
