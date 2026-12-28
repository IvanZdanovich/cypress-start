---
paths:
  - 'cypress/integration/api/*.spec.js'
  - 'cypress/integration/api/*.spec.skip.js'
---

# Intent

Produce API specs that verify one endpoint's contract and lifecycle, with titles that state the requirement and every value traced to a constraint or a named example.
When entries conflict or none applies, choose the form that keeps the request data in the example and that the sign-off report and the lint rules can read.

# Reasoning Principles

ONE_ENDPOINT_IN_INTEGRATION_API_JOURNEY_IN_E2E_UI — `custom/verify-spec-file-paths` checks the folder and extension, not the scope.
Wrong: chain several endpoints into a journey here. A failure no longer names the endpoint that broke.
Check: the spec drives one endpoint, and journeys across pages sit in `cypress/e2e/ui/`.

TOP_DESCRIBE_TESTISOLATION_FALSE — Each `context` builds on the token and data the one before it left.
Wrong: keep isolation on. Cypress clears them between tests, and later contexts repeat setup or fail.
Check: the top `describe` passes `{ testIsolation: false }`.

REQUEST_IN_CONTEXT_BEFORE_IT_ONLY_ASSERTS_ONE_OUTCOME — Mocha runs no hook of a `context` without tests, so give each one a running `it`.
Wrong: send a request inside an `it`. The next `it` repeats it or depends on the order.
Check: no `it` sends a request or calls a command that acts.

CONTEXT_FOLLOWS_THE_CONTEXT_WHOSE_RESULT_IT_NEEDS — State the dependency through the order of the blocks.
Wrong: rely on a hidden earlier step. The spec fails when that step is skipped or moved.
Check: each `context` reads only results of the ones above it.

ONE_INSTANCE_THROUGH_CREATE_READ_UPDATE_DELETE — This applies when the endpoint has that lifecycle.
Wrong: use a new instance per `context`. The spec makes more calls and no longer proves the lifecycle.
Check: every lifecycle step uses the same named instance.
Cost: a failed create blocks the later steps.

TITLE_SAYS_AT_MAX_LENGTH_NOT_255_CHARACTERS — Lint checks the Given, When, and Then form, not what the words say.
Wrong: put the literal value in a title. It goes stale when the constraint changes.
Check: no title holds a literal boundary value, length, or price.

IT_ASSERTS_EVERYTHING_ITS_TITLE_CLAIMS — The sign-off report lists the title as verified.
Wrong: assert less than the title says. The report shows a requirement as proven that no check proves.
Check: each claim in a title has an assertion; two outcomes need two `it` blocks.

RESPONSE_STATUS_IS_THE_FIRST_EXPECTATION — It applies to every response the spec verifies.
Wrong: check fields first. An error body with similar fields can pass, or its message hides the real cause.
Check: every verified response asserts `response.status` before anything else.

MANY_FIELDS_COMPARED_TO_ONE_EXPECTED_OBJECT — Keep the object in the example, and use `deep.include` or `deep.equal`.
Wrong: write one `expect` per field. The first failure stops the block before the others show.
Check: no block holds a run of single-field expectations on one response part.

LIST_ITEM_BY_FIND_ON_ID_OR_NAME_NOT_BODY_0 — Use an index only when the order is the behaviour under test.
Wrong: read `body[0]`. The check reads the wrong item when the server changes its sort order.
Check: every array index on a response list belongs to an order assertion.

REQUEST_INSTANCE_PASSED_UNCHANGED_NO_SPREAD — Each request variant has its own entry in the examples file.
Wrong: build request data in the spec. It stops following the constraints behind the example.
Check: every command call passes a named instance, with no object literal or spread built in the spec.

VALUES_FROM_CONSTRAINT_EXAMPLE_OR_L10N_NO_LITERALS — Literals may stay only for chainer or property names and structural states.
Wrong: type a value or read it through a local alias. It drifts, and it hides which rule the spec checks.
Check: every sent or asserted value resolves to a constraint, `examples.group.instance`, or an `l10n` key.

EXPECTED_VALUE_FROM_SAME_INSTANCE_THE_SETUP_USED — The result of the setup command counts too.
Wrong: build it from another source. The assertion can pass on a state the setup never produced.
Check: each expected value and its setup read the same instance or result.

CREATED_ID_ASSIGNED_ONCE_TO_SOURCE_EXAMPLE — Write `examples.group.source.id = response.body.id`; dependents read it through their getter.
Wrong: copy the ID into a second instance. That copy is stale when the entity is created again.
Check: each runtime ID is assigned once.

CLEANUP_BY_NAMEPREFIX_VIA_API_IN_TOP_BEFORE_AND_AFTER — Every created record's name starts with the examples file's `namePrefix`.
Wrong: delete only the IDs this run created. Leftovers of a crashed run make later specs fail at random.
Check: both hooks clean up by prefix, and the spec passes when run alone.

EDGE_CASE_A_CLIENT_WOULD_NOTICE — Choose a real role, account state, failure, or boundary.
Wrong: check a field order no client reads. The check breaks on harmless refactors and proves nothing.
Check: for each edge case you can say who would notice the defect.

BLOCKED_EDGE_CASE_IT_SKIP_WITH_REQ_NOTE — Name the blocker in `req.note`; put a product defect in `req.bugs` and any other blocker in `req.refs`.
Wrong: keep the case only in a ticket. It never reaches the sign-off report.
Check: every skipped `it` has a `req.note`, with `req.bugs` or `req.refs`.

REQ_NOTE_ONLY_WHAT_THE_TITLE_CANNOT_SAY — That is the risk guarded, the rule protected, or what the block does not prove.
Wrong: repeat the title. The two texts drift apart.
Check: no `req.note` repeats its title, and a self-evident outcome has none.

REQ_PRECONDITIONS_HOLD_STATE_THAT_SELECTS_CODE_PATH — A company setting, a feature flag, or existing data can decide which code runs.
Wrong: leave it out. A green run reads as proof for paths it never took.
Check: each block whose outcome depends on such state lists it in `req.preconditions`.

REQ_CONFIG_ON_SMALLEST_BLOCK_IT_IS_TRUE_FOR — Write `{ req: { p, preconditions, refs, bugs, note } }` on `it`, `context`, or the top `describe`.
Wrong: write `// P1` or a ticket in a comment. The lint rule and the reporter cannot see it.
Check: no priority, ticket, or bug sits in a comment, and no `req` field repeats on a child.

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line of every point above passes for the spec.
LINT_CHECK — Run `npm run lint` and confirm no `custom/*` or `cypress/*` rule reports the spec.
