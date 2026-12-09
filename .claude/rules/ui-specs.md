---
paths:
  - 'cypress/integration/ui/*.spec.js'
  - 'cypress/integration/ui/*.spec.skip.js'
  - 'cypress/e2e/ui/*.spec.js'
  - 'cypress/e2e/ui/*.spec.skip.js'
---

# Intent

Produce UI specs where each `context` performs one user action as the role its title names, each `it` asserts what that action showed, and every value traces to a constraint or a named example.
When entries conflict or none applies, choose the form whose failure names one action.

# Reasoning Principles

PLACE_SPEC_BY_SCOPE — Place one page or component in `cypress/integration/ui/`, and a journey across pages in `cypress/e2e/ui/`.
`custom/verify-spec-file-paths` checks the folder and the extension, but not the scope. If you put a journey in an integration spec, a failure no longer names the page that broke. The cost is a second spec when one requirement spans two scopes.

PASS_TEST_ISOLATION_FALSE — Pass `{ testIsolation: false }` to the top `describe`.
Each `context` builds on the session and data the one before it left. If you keep isolation on, Cypress clears them between tests, and later contexts repeat setup or fail. The cost is cleaning up shared state yourself.

START_SESSION_FOR_TITLE_ROLE — Start a session for each role in the titles before its first `context`, with `cy.common__getSessionUI(userRoles.<ROLE>)` or `cy.loginPage__logIn`.
If you leave the session out or comment it out, the spec runs as the last cached user. A role title can then pass for another role. The cost is one login for each role change.

GIVE_EACH_ACTION_A_CONTEXT — Give each user action whose outcome is verified its own `context`, and run it in that context's `after` when the action leaves the page.
Navigation to the state the action needs stays in the same `before`, and a scroll to the asserted element stays in the `it`. If you run two actions in one `before`, a failure cannot say which action broke. The cost is one `context` per action.

KEEP_IT_TO_ASSERTIONS — Keep each `it` body to the assertions of one outcome, with the user action in the `before` of its `context`.
A failure then names one outcome of one action. If you act inside an `it`, the next `it` repeats the action or depends on the order of the `it` blocks. Mocha runs no hook of a `context` without tests, so give such a context an `it`. The cost is one `context` per action.

CREATE_PRECONDITIONS_THROUGH_API — Create preconditions through API commands, and use the UI only for the behaviour under test.
If you build data through the UI, the spec fails for reasons that have nothing to do with the page under test. The cost is an API command for each kind of setup data.

OPEN_PAGE_WITH_PAGE_URLS — Open the page under test with `cy.visit(urls.pages.<page>)`.
Click through menus only when navigation is the behaviour under test. If you reach the page by menu clicks, every page spec breaks when the menu changes. The cost is a separate `context` for navigation coverage.

LOCATE_WITH_SELECTOR_VARIABLES — Locate elements with the global selector variables, such as `cartPage` or `headerComp`, named `elementPurposeElementType`.
For a locator that depends on a value, add a selector function to `cypress/selectors/selectors.js`. If you write a literal CSS string, it breaks without warning when the markup changes. The cost is a selector entry for each element.

SCOPE_ASSERTIONS_TO_PARENT — Scope assertions to the parent element of the component under test with `.within()` or a chained `.find()`.
If you query the whole page, the query can match a twin element elsewhere, and the test passes for the wrong reason. The cost is a longer chain.

ASSERT_PRESENCE_BEFORE_ABSENCE — Assert the element with `should('be.visible')` before the action that should remove it, then assert `should('not.exist')`.
If you check only `not.exist`, it passes when the element never rendered or the selector is wrong. The cost is one extra assertion before the action.

WRITE_TITLE_AS_REQUIREMENT — Write each title as the requirement in words of meaning, such as `at max length`, rather than the literal value.
The lint rules check the Given, When, and Then form, but not what the words say. If you put `255 characters` in a title, it goes stale when the constraint changes. The cost is a title that does not show the exact value.

MATCH_ASSERTIONS_TO_TITLE — Match each `it` assertion to everything its title claims.
The title is what the sign-off report lists as verified. If you assert less than the title says, the report shows a requirement as proven that no check proves. The cost is a second `it` when one title claims two outcomes.

SPLIT_CONTEXT_PER_USER_TYPE — Split a behaviour that takes a different code path per role or account type into one `context` per user type from `cypress/constants/user-roles.js`.
The USER_ROLE segment of the title then names the path under test. If one shared `context` covers every role, it proves only the path its user takes. The cost is a role entry and a test user per path.

ADD_TITLE_SEGMENT_FOR_SCOPE — Add a middle title segment only for a component or a cross-functional requirement, such as `Page.Accessibility.USER_ROLE`.
Offline, Localization, and Accessibility qualify even when they name a condition. The When text already names a data state or a navigation step. If you add a segment for one, a page splits into many report groups. The cost is a judgement on what counts as a requirement.

TAKE_VALUES_FROM_SOURCES — Take every value the spec types, sends, or asserts from a constraint, a named example read as `examples.group.instance`, `l10n`, or `colours`.
Literals may stay only for chainer, attribute, or property names and structural states. If you type a value into the spec or read it through a local alias, it drifts from its source. It also hides which rule the spec checks. The cost is an examples entry for each value.

ASSERT_ON_SETUP_SOURCE — Assert against the same example instance or command result that the setup used.
If you build the expected value from a different source, the assertion checks a state the setup never produced. It can then pass on a defect. Following this costs nothing.

KEEP_RUNTIME_VALUES_IN_SPEC — Keep values measured during the run, such as viewport sizes or cell texts, in spec-scope `let` variables.
If you write them onto the imported examples object, later contexts read them as stale shared state. Runtime entity IDs are the exception, covered by `ASSIGN_SOURCE_ID_ONCE`. Following this costs nothing.

ASSIGN_SOURCE_ID_ONCE — Assign an ID created through the API once to the source example, as `examples.group.source.id = response.body.id`, and let dependents read it through their getter.
If you copy the ID into a second instance, that copy falls out of step when the entity is created again. The cost is a getter on each dependent instance.

REUSE_COMPONENT_COMMANDS — Reuse the shared component commands, such as `headerComp__resetAppState` or `footerComp__verifyCopyright`, before writing a step by hand.
If you copy a shared flow inline, the copy misses the timing fixes in the command and fails at random. The cost is reading the component file before writing a step.

EXTRACT_REPEATED_SEQUENCES — Extract a multi-step sequence or a multi-assertion check into a command only once a second spec needs it.
A single `.click()`, `.type()`, or one-line assertion stays inline. If you wrap one action in a command, the reader learns a new name and no duplication goes away. The cost is a command file to maintain once you extract.

RESTORE_STATE_IN_AFTER — Restore in the context's `after` any page state the next `context` does not expect, such as an open dropdown or a typed filter.
If you leave the state, the next `context` passes or fails because of the previous one. The cost is one hook per `context` that changes shared state.

CLEAN_UP_BY_NAME_PREFIX — Clean up by the examples file's name prefix through the API in the top `before` and `after`.
Every created record's name starts with that prefix. Where the app has no API, reset its state instead, as `headerComp__resetAppState` does. If you clean up only by the IDs this run created, leftovers from a crashed run make later specs pass falsely or fail at random. The cost is a bulk-delete command per module.

PICK_EDGE_CASES_BY_VALUE — Pick edge cases a user or the business could hit and notice, such as a real role, account state, failure, or boundary.
If you check an incidental detail, such as an element order no user relies on, the check breaks on harmless refactors and proves nothing. Leave out placeholders for UI the page does not have. The cost is a judgement a reviewer may challenge.

SPECIFY_EDGE_CASES_NOW — Specify each valuable edge case as its own block now, skipped with a `req.note` naming the blocker when it cannot run yet.
The sign-off report lists every skipped check for manual validation. Put a product defect in `req.bugs` and any other blocker in `req.refs`. If you keep the case only in a ticket, it is lost. The cost is more pending checks in the report.

STATE_INTENT_IN_NOTE — State in `req.note` only what the title cannot carry: the risk guarded, the rule protected, or what the block does not prove.
If you leave the note out, a reviewer cannot tell whether a check still matters. If you repeat the title in it, the note drifts from the title. Leave it out when the outcome is self-evident. The cost is a note to keep true when the block changes.

RECORD_PATH_STATE — Record in `req.preconditions` the account or data state that selects the code path under test.
A company setting, a feature flag, or data the user already has decides which code runs. If you leave it out, a green run reads as proof for paths it never took. The cost is reading the app code to learn which state matters.

PUT_REQ_ON_NEAREST_BLOCK — Put requirement facts in the `{ req: { p, preconditions, refs, bugs, note } }` config of the smallest block they are true for.
Use `it` for one outcome, `context` for one action, and the top `describe` for the file. If you write `// P1` or a ticket in a comment, the lint rule and the reporter cannot see it. Following this costs nothing.

# Validation

PLACE_SPEC_BY_SCOPE_CHECK — Confirm an integration spec drives one page or component, and every journey across pages sits in `cypress/e2e/ui/`.
PASS_TEST_ISOLATION_FALSE_CHECK — Confirm the top `describe` passes `{ testIsolation: false }`.
START_SESSION_FOR_TITLE_ROLE_CHECK — Confirm each USER_ROLE in the titles has a session or login for that role before its first `context`.
GIVE_EACH_ACTION_A_CONTEXT_CHECK — Confirm each `before` or `after` that acts performs one verified user action.
KEEP_IT_TO_ASSERTIONS_CHECK — Confirm no `it` clicks, types, sends a request, or calls a command that acts, and each `it` asserts one outcome.
OPEN_PAGE_WITH_PAGE_URLS_CHECK — Confirm every `context` that opens the page uses `cy.visit(urls.pages...)` or `cy.visit('/')`, unless its title names navigation.
LOCATE_WITH_SELECTOR_VARIABLES_CHECK — Confirm every `cy.get()` takes a selector variable or selector function, not a string literal.
ASSERT_PRESENCE_BEFORE_ABSENCE_CHECK — Confirm every `not.exist` that follows an action comes after a `be.visible` on the same element.
WRITE_TITLE_AS_REQUIREMENT_CHECK — Confirm no title holds a literal boundary value, length, or price.
SPLIT_CONTEXT_PER_USER_TYPE_CHECK — Confirm every USER_ROLE in a title is a `userRoles` key.
ADD_TITLE_SEGMENT_FOR_SCOPE_CHECK — Confirm no middle title segment names a data state or a navigation step.
TAKE_VALUES_FROM_SOURCES_CHECK — Confirm every typed, sent, or asserted value resolves to a constraint, a named example field, an `l10n` key, or a `colours` key.
KEEP_RUNTIME_VALUES_IN_SPEC_CHECK — Confirm the spec writes nothing to the examples object except runtime entity IDs.
ASSIGN_SOURCE_ID_ONCE_CHECK — Confirm each runtime ID is assigned once, and every other reader uses a getter.
CLEAN_UP_BY_NAME_PREFIX_CHECK — Confirm the top `before` and `after` both clean up or reset state, and the spec passes when run alone.
SPECIFY_EDGE_CASES_NOW_CHECK — Confirm every skipped `it` carries a `req.note` naming its blocker, with `req.bugs` or `req.refs`.
STATE_INTENT_IN_NOTE_CHECK — Confirm no `req.note` repeats its block's title.
RECORD_PATH_STATE_CHECK — Confirm a block whose outcome depends on account or data state lists that state in `req.preconditions`.
PUT_REQ_ON_NEAREST_BLOCK_CHECK — Confirm no priority, ticket, or bug sits in a comment, and no `req` field repeats on a child of the block that holds it.
LINT_CHECK — Run `npm run lint` and confirm no `custom/*` rule, nor `cypress/no-unnecessary-waiting` or another `cypress/*` rule, reports the spec.
