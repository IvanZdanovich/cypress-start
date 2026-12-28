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

ONE_PAGE_IN_INTEGRATION_UI_JOURNEY_IN_E2E_UI — `custom/verify-spec-file-paths` checks the folder and extension, not the scope.
Wrong: put a journey in an integration spec. A failure no longer names the page that broke.
Check: an integration spec drives one page or component, and journeys sit in `cypress/e2e/ui/`.

TOP_DESCRIBE_TESTISOLATION_FALSE — Each `context` builds on the session and data the one before it left.
Wrong: keep isolation on. Cypress clears them between tests, and later contexts repeat setup or fail.
Check: the top `describe` passes `{ testIsolation: false }`.

SESSION_FOR_TITLE_ROLE_BEFORE_ITS_FIRST_CONTEXT — Use `cy.common__getSessionUI(userRoles.<ROLE>)` or `cy.loginPage__logIn`, once for each role change.
Wrong: leave the session out or comment it out. The spec runs as the last cached user, and a role title passes for another role.
Check: each USER_ROLE in the titles has a session or login before its first `context`.

ONE_VERIFIED_USER_ACTION_PER_CONTEXT — Navigation to the needed state stays in the same `before`; an action that leaves the page runs in `after`.
Wrong: run two actions in one `before`. A failure cannot say which one broke.
Check: each `before` or `after` that acts performs one verified action.

ACTION_IN_CONTEXT_BEFORE_IT_ONLY_ASSERTS_ONE_OUTCOME — Mocha runs no hook of a `context` without tests, so give each one a running `it`.
Wrong: act inside an `it`. The next `it` repeats the action or depends on the order.
Check: no `it` clicks, types, sends a request, or calls a command that acts; a scroll to the asserted element may stay.

PRECONDITIONS_BY_API_COMMAND_UI_ONLY_FOR_TESTED_ACTION — Each kind of setup data needs its own API command.
Wrong: build data through the UI when an API exists. The spec fails for reasons outside the page under test.
Check: no `context` creates setup data by clicking when an API command can do it.

PAGE_OPENED_BY_CY_VISIT_URLS_PAGES — Click through menus only when navigation is the behaviour under test.
Wrong: reach the page by menu clicks. Every page spec breaks when the menu changes.
Check: every `context` that opens a page uses `cy.visit(urls.pages...)` or `cy.visit('/')`, unless its title names navigation.

LOCATOR_FROM_GLOBAL_SELECTOR_VARIABLES_NOT_CSS_STRING — Use `cartPage` or `headerComp`; for a locator that depends on a value, add a function to `cypress/selectors/selectors.js`.
Wrong: write a literal CSS string. It breaks without warning when the markup changes.
Check: every `cy.get()` takes a selector variable or function.

ASSERTION_SCOPED_BY_WITHIN_OR_FIND_ON_PARENT — The parent is the component under test.
Wrong: query the whole page. The query matches a twin element elsewhere, and the test passes for the wrong reason.
Check: each assertion on a repeated element starts from its component.

BE_VISIBLE_BEFORE_ACTION_THEN_NOT_EXIST_AFTER — This applies to every action that removes an element.
Wrong: check only `not.exist`. It passes when the element never rendered or the selector is wrong.
Check: every `not.exist` that follows an action comes after a `be.visible` on the same element.

TITLE_SAYS_AT_MAX_LENGTH_NOT_255_CHARACTERS — Lint checks the Given, When, and Then form, not what the words say.
Wrong: put the literal value in a title. It goes stale when the constraint changes.
Check: no title holds a literal boundary value, length, or price.

IT_ASSERTS_EVERYTHING_ITS_TITLE_CLAIMS — The sign-off report lists the title as verified.
Wrong: assert less than the title says. The report shows a requirement as proven that no check proves.
Check: each claim in a title has an assertion; two outcomes need two `it` blocks.

ONE_CONTEXT_PER_USER_TYPE_WITH_DIFFERENT_CODE_PATH — Take the type from `cypress/constants/user-roles.js`; the USER_ROLE title segment names the path.
Wrong: cover every role with one `context`. It proves only the path its user takes.
Check: every USER_ROLE in a title is a `userRoles` key.

MIDDLE_TITLE_SEGMENT_ONLY_COMPONENT_OR_REQUIREMENT — For example `Page.Accessibility.USER_ROLE`; Offline and Localization qualify too.
Wrong: add a segment for a data state or a navigation step. One page splits into many report groups.
Check: no middle title segment names a data state or a navigation step.

VALUES_FROM_CONSTRAINT_EXAMPLE_L10N_COLOURS_NO_LITERALS — Literals may stay only for chainer, attribute, or property names and structural states.
Wrong: type a value or read it through a local alias. It drifts, and it hides which rule the spec checks.
Check: every typed, sent, or asserted value resolves to a constraint, `examples.group.instance`, an `l10n` key, or a `colours` key.

EXPECTED_VALUE_FROM_SAME_INSTANCE_THE_SETUP_USED — The result of the setup command counts too.
Wrong: build it from another source. The assertion can pass on a state the setup never produced.
Check: each expected value and its setup read the same instance or result.

RUN_MEASUREMENTS_IN_SPEC_LET_NOT_ON_EXAMPLES — This covers viewport sizes and cell texts, but not runtime entity IDs.
Wrong: write them onto the imported examples object. Later contexts read them as stale shared state.
Check: the spec writes nothing to the examples object except runtime entity IDs.

CREATED_ID_ASSIGNED_ONCE_TO_SOURCE_EXAMPLE — Write `examples.group.source.id = response.body.id`; dependents read it through their getter.
Wrong: copy the ID into a second instance. That copy is stale when the entity is created again.
Check: each runtime ID is assigned once.

SHARED_COMPONENT_COMMAND_BEFORE_HANDWRITTEN_STEP — For example `headerComp__resetAppState` or `footerComp__verifyCopyright`.
Wrong: copy the flow inline. The copy misses the timing fixes in the command and fails at random.
Check: no step repeats what a command in the component's file already does.

COMMAND_EXTRACTED_ONLY_WHEN_SECOND_SPEC_NEEDS_IT — It must hold several steps or several assertions; a single `.click()` or `.type()` stays inline.
Wrong: wrap one action in a command. The reader learns a new name, and no duplication goes away.
Check: each new command has more than one step and two calling specs.

STATE_NEXT_CONTEXT_DOES_NOT_EXPECT_RESET_IN_AFTER — An open dropdown or a typed filter is such a state; place the hook right after its `before`.
Wrong: leave the state. The next `context` passes or fails because of the previous one.
Check: each `context` that changes shared page state restores it.

CLEANUP_BY_NAMEPREFIX_VIA_API_IN_TOP_BEFORE_AND_AFTER — Every created record's name starts with the prefix; without an API, use `headerComp__resetAppState`.
Wrong: delete only the IDs this run created. Leftovers of a crashed run make later specs fail at random.
Check: both hooks clean up or reset state, and the spec passes when run alone.

EDGE_CASE_A_USER_WOULD_NOTICE — Choose a real role, account state, failure, or boundary.
Wrong: check an element order no user relies on, or UI the page does not have. The check proves nothing.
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
LINT_CHECK — Run `npm run lint` and confirm no `custom/*` rule, nor `cypress/no-unnecessary-waiting` or another `cypress/*` rule, reports the spec.
