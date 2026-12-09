---
paths:
  - 'cypress/integration/**/*.spec.js'
  - 'cypress/integration/**/*.spec.skip.js'
  - 'cypress/e2e/**/*.spec.js'
  - 'cypress/e2e/**/*.spec.skip.js'
---

# Intent

Produce specs whose titles state the requirement and whose every value traces to a constraint or a named example.
When entries conflict or none applies, choose the form the sign-off report and the lint rules can read.

# Reasoning Principles

PLACE_SPEC_BY_SCOPE — Place an endpoint contract in `cypress/integration/api/`, one page or component in `cypress/integration/ui/`, and a journey across pages in `cypress/e2e/ui/`.
`custom/verify-spec-file-paths` checks the folder and the extension, but not the scope. If you put a journey in an integration spec, a failure no longer names the page that broke. The cost is a second spec when one requirement spans two scopes.

PASS_TEST_ISOLATION_FALSE — Pass `{ testIsolation: false }` to the top `describe`.
Each `context` builds on the token, session, and data the one before it left. If you keep isolation on, Cypress clears them between tests, and later contexts repeat setup or fail. The cost is cleaning up shared state yourself.

KEEP_IT_TO_ASSERTIONS — Keep each `it` body to the assertions of one outcome, with the request or user action in the `before` of its `context`.
A failure then names one outcome of one action. If you act inside an `it`, the next `it` repeats the action or depends on the order of the `it` blocks. Mocha runs no hook of a `context` without tests, so give such a context an `it`. The cost is one `context` per action.

WRITE_TITLE_AS_REQUIREMENT — Write each title as the requirement in words of meaning, such as `at max length`, rather than the literal value.
The lint rules check the Given, When, and Then form, but not what the words say. If you put `255 characters` in a title, it goes stale when the constraint changes. The cost is a title that does not show the exact value.

MATCH_ASSERTIONS_TO_TITLE — Match each `it` assertion to everything its title claims.
The title is what the sign-off report lists as verified. If you assert less than the title says, the report shows a requirement as proven that no check proves. The cost is a second `it` when one title claims two outcomes.

PUT_REQ_ON_NEAREST_BLOCK — Put requirement facts in the `{ req: { p, preconditions, refs, bugs, note } }` config of the smallest block they are true for.
Use `it` for one outcome, `context` for one action, and the top `describe` for the file. If you write `// P1` or a ticket in a comment, the lint rule and the reporter cannot see it. Following this costs nothing.

STATE_INTENT_IN_NOTE — State in `req.note` only what the title cannot carry: the risk guarded, the rule protected, or what the block does not prove.
If you leave the note out, a reviewer cannot tell whether a check still matters. If you repeat the title in it, the note drifts from the title. Leave it out when the outcome is self-evident. The cost is a note to keep true when the block changes.

SPECIFY_EDGE_CASES_NOW — Specify each valuable edge case as its own block now, skipped with a `req.note` naming the blocker when it cannot run yet.
The sign-off report lists every skipped check for manual validation. Put a product defect in `req.bugs` and any other blocker in `req.refs`. If you keep the case only in a ticket, it is lost. The cost is more pending checks in the report.

PICK_EDGE_CASES_BY_VALUE — Pick edge cases a user or the business could hit and notice, such as a real role, account state, failure, or boundary.
If you check an incidental detail, such as a field order no client reads, the check breaks on harmless refactors and proves nothing. Leave out placeholders for UI the page does not have. The cost is a judgement a reviewer may challenge.

RECORD_PATH_STATE — Record in `req.preconditions` the account or data state that selects the code path under test.
A company setting, a feature flag, or data the user already has decides which code runs. If you leave it out, a green run reads as proof for paths it never took. The cost is reading the app code to learn which state matters.

CLEAN_UP_BY_NAME_PREFIX — Clean up by the examples file's name prefix through the API in the top `before` and `after`.
Every created record's name starts with that prefix. If you clean up only by the IDs this run created, leftovers from a crashed run make later specs pass falsely or fail at random. The cost is a bulk-delete command per module.

ASSIGN_SOURCE_ID_ONCE — Assign a created ID once to the source example, as `examples.group.source.id = response.body.id`, and let dependents read it through their getter.
If you copy the ID into a second instance, that copy falls out of step when the entity is created again. The cost is a getter on each dependent instance.

TAKE_VALUES_FROM_SOURCES — Take every value the spec types, sends, or asserts from a constraint, a named example read as `examples.group.instance`, `l10n`, or `colours`.
Literals may stay only for chainer, attribute, or property names and structural states. If you type a value into the spec or read it through a local alias, it drifts from its source. It also hides which rule the spec checks. The cost is an examples entry for each value.

ASSERT_ON_SETUP_SOURCE — Assert against the same example instance or command result that the setup used.
If you build the expected value from a different source, the assertion checks a state the setup never produced. It can then pass on a defect. Following this costs nothing.

EXTRACT_REPEATED_SEQUENCES — Extract a multi-step sequence or a multi-assertion check into a command only once a second spec needs it.
A single `.click()`, `.type()`, or one-line assertion stays inline. If you wrap one action in a command, the reader learns a new name and no duplication goes away. The cost is a command file to maintain once you extract.

# Validation

PLACE_SPEC_BY_SCOPE_CHECK — Confirm an integration spec drives one endpoint, page, or component, and every journey across pages sits in `cypress/e2e/ui/`.
PASS_TEST_ISOLATION_FALSE_CHECK — Confirm the top `describe` passes `{ testIsolation: false }`.
KEEP_IT_TO_ASSERTIONS_CHECK — Confirm no `it` sends a request, clicks, types, or calls a command that acts, and each `it` asserts one outcome.
WRITE_TITLE_AS_REQUIREMENT_CHECK — Confirm no title holds a literal boundary value, length, or price.
PUT_REQ_ON_NEAREST_BLOCK_CHECK — Confirm no priority, ticket, or bug sits in a comment, and no `req` field repeats on a child of the block that holds it.
STATE_INTENT_IN_NOTE_CHECK — Confirm no `req.note` repeats its block's title.
SPECIFY_EDGE_CASES_NOW_CHECK — Confirm every skipped `it` carries a `req.note` naming its blocker, with `req.bugs` or `req.refs`.
RECORD_PATH_STATE_CHECK — Confirm a block whose outcome depends on account or data state lists that state in `req.preconditions`.
CLEAN_UP_BY_NAME_PREFIX_CHECK — Confirm the top `before` and `after` both clean up or reset state, and the spec passes when run alone.
ASSIGN_SOURCE_ID_ONCE_CHECK — Confirm each runtime ID is assigned once, and every other reader uses a getter.
TAKE_VALUES_FROM_SOURCES_CHECK — Confirm every typed, sent, or asserted value resolves to a constraint, a named example field, an `l10n` key, or a `colours` key.
LINT_CHECK — Run `npm run lint` and confirm no `custom/*` or `cypress/*` rule reports the spec.
