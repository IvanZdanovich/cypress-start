---
paths:
  - 'cypress/e2e/ui/*.spec.js'
  - 'cypress/e2e/ui/*.spec.skip.js'
---

# Reasoning Principles

LIMIT_SPEC_TO_JOURNEY — Limit an E2E spec to one user journey that spans several pages or steps.
Page-level checks belong in integration UI specs. Mixing them hides which journey a failure breaks.

REUSE_ENTITIES_ACROSS_STEPS — Reuse entities created in earlier steps across create, modify, verify, and complete.
Otherwise the test exercises isolated actions rather than the journey. The cost is that a failed step blocks the later ones.

ORDER_CONTEXTS_BY_JOURNEY — Order contexts the way a real user lives the workflow, with explicit state for each step.
Convenience ordering stops the spec from documenting the requirement.

MATCH_ASSERTIONS_TO_TITLE — Match the title, example, action, and assertion to one verified business outcome.
A spec that asserts less than its title claims gives false confidence.

# Output Shape

PLACE_SPEC_BY_WORKFLOW — Place each spec at `cypress/e2e/ui/<workflow-name>.ui.spec.js`, named in kebab-case after the business flow.
The related paths are listed below.

```
examples      cypress/e2e-examples/ui/<workflow-name>.ui.examples.js
selectors     cypress/selectors/selectors.js
UI commands   cypress/commands/ui/*.ui.commands.js     reusable workflow interactions
API commands  cypress/commands/api/*.api.commands.js    setup and cleanup
constraints   cypress/constants/{api,ui}/*.{api,ui}.constraints.js
registry      eslint-plugin-custom-rules/app-structure/workflows.json
```

NEST_CONTEXT_PER_STEP — Nest exactly one `describe` per file, then one sequential `context` per workflow step, then `it` blocks.
This shape lets the report read as the steps of the journey. A second top-level `describe` is a second scenario: give it its own spec file. `custom/enforce-single-describe` reports it, and an `it` outside a `context`.

DISABLE_TEST_ISOLATION — Disable isolation with `{ testIsolation: false }` on `describe` so the token, session, and created data persist across steps.
Default isolation clears them, forces repeated setup, and breaks the hand-over of state from one step to the next.

SET_UP_IN_BEFORE_HOOKS — Set up in the `describe` `before` hook by getting a token, running cleanup, creating API data, and starting the session.
Each step `before` does the navigation for its step, and `after` runs cleanup. Setup inside `it` blocks hides preconditions among outcomes.

ONE_USER_ACTION_PER_CONTEXT — Perform each user action whose outcome is verified in the `before` of its own `context`, or in its `after` when the action leaves the page.
The `it` blocks then only assert what that action produced, so a failure names its action. Workflow steps with nothing to verify join the `before` of the step they lead into. Mocha runs no hook of a context without tests, so give each such context an `it`, skipped with a `req.note` if needed.

FORMAT_TITLES_AS_GIVEN_WHEN_THEN — Format titles in the three Given, When, and Then forms below.
A fixed form lets a reader find the precondition, step, and outcome without reading the code.

```
Flow.SubFlow: Given preconditions, created data
Flow.SubFlow.USER_ROLE: When condition
Flow.SubFlow.USER_ROLE: Then expected result
```

NAME_TITLE_SEGMENT_BY_SCOPE — Name an extra title segment after `Flow.SubFlow` only for a cross-functional or non-functional requirement, such as `Flow.SubFlow.Accessibility.USER_ROLE`.
The segment is optional, and Offline or Localization qualify even when they name a condition. Leave it out for a data state or a journey step, which the When text already names. A segment for them splits one flow into many report groups. The cost is a judgement on what counts as a requirement.

KEEP_TITLES_UNIQUE — Keep titles unique within a `context` and prefixed with their flow, with no parentheses or square brackets, stating value meaning over literal values.
Duplicate or literal titles make the report ambiguous.

STATE_REQUIREMENT_IN_TITLE — State the requirement in the Given/When/Then title, and use `req` only to classify, link, and scope it.
A `note` that repeats the title drifts from it, so keep `note` for the intention or limit the title cannot carry.

STATE_INTENT_IN_NOTE — State the intention behind a block in `req.note` when the title gives only its precondition and outcome.
Name the risk the block guards, the rule it protects, or what it deliberately does not prove. Without it a reviewer cannot tell whether a check still matters, or whether it proves less than it seems. Leave the note out when the outcome is self-evident, such as a visible menu. The cost is a note to keep true when the block changes.

SPECIFY_EDGE_CASES_NOW — Specify each valuable edge case as its own block now, and skip it with a `req.note` naming the blocker when it cannot be automated yet.
The specs are the single source of truth for automated and manual checks, and the sign-off report lists every skipped check for manual validation. Use `req.bugs` when a product defect blocks the case, and `req.refs` for any other blocker. A case kept only in a ticket is lost. The cost is more pending checks in the report.

PICK_EDGE_CASES_BY_VALUE — Pick edge cases a user or the business could hit and notice, and leave out implementation details that no requirement asks for.
Value means a real role, account state, failure, or boundary that changes the outcome. A check on an incidental detail, such as a field order no client reads, breaks on harmless refactors and proves nothing. The cost is a judgement call that a reviewer may challenge.

SPLIT_CONTEXT_PER_USER_TYPE — Split a behaviour that runs a different code path per role or account type into one `context` per user type, registered in `cypress/constants/user-roles.js`.
The USER_ROLE segment of the title then names the path under test. One shared context proves only the path its user takes. The cost is a role entry and a test user per path.

RECORD_PATH_STATE — Record in `req.preconditions` the account or data state that selects the code path under test.
Hidden state, such as a company setting, a feature flag, or data the user already has, decides which code runs. Without it a green run reads as proof for paths it never took. The cost is reading the app code to learn which state matters.

PROVE_PRESENCE_BEFORE_ABSENCE — Assert the element with `should('be.visible')` before the action that should remove it, then assert `should('not.exist')`.
A `not.exist` check alone passes when the element never rendered or the selector is wrong. The cost is one extra assertion before the action.

RECORD_FACTS_IN_REQ — Record requirement facts in `req` fields that the lint rule and reporter can read, not in comments.
Inline `// P1`, `// TODO`, or ticket comments are invisible to tooling and drift from the block they describe.

OMIT_EMPTY_REQ_FIELDS — Omit empty fields in the optional `{ req: { p, preconditions, refs, bugs, note } }` metadata.
Set `p` only for `'P1'` or `'P3'`, because `'P2'` is the default. Keep tickets in `refs`, tracked bugs in `bugs`, and the behaviour reason in `note`.

PLACE_REQ_ON_NEAREST_BLOCK — Place `req` on the smallest block it is true for, and leave parent metadata off its children.
Use `it` for one outcome, `context` for one step and all its outcomes, and `describe` for the whole journey.

NAME_ENTITIES_BY_PATTERN — Name created entities `SpecFileAbbr.EntityAbbr.ActionOrIntent.${randomSuffix}`.
The shared prefix lets cleanup find every record the journey made, including those created through the UI.

CLEAN_UP_BY_PREFIX — Clean up by name prefix through the API before and after the spec, with data independent of other files.
Leftovers from crashed or earlier runs can make later specs pass falsely or fail at random.

ASSIGN_SOURCE_ID_ONCE — Assign `examples.group.source.id = response.body.id` once, and expose `get id() { return examples.group.source.id; }` on dependents.
The source example owns the placeholder `id`, so one assignment updates every later step. Copied IDs fall out of step with the entity that was created.

KEEP_WORKFLOW_DATA_IN_EXAMPLES — Keep setup, execution, and verification values in the E2E examples file.
Values typed into the spec fork from the examples and hide what the journey verifies.

ALIGN_SETUP_WITH_ASSERTIONS — Align API setup values with UI verification values by taking both from the same instance.
Otherwise the assertion verifies a state the setup never produced.

REFERENCE_EXAMPLES_DIRECTLY — Reference `examples.group.instance` directly in commands and assertions, and keep Cypress chains flat, instead of using local aliases and nested callbacks.
Aliases and nesting make the asserted source and command order harder to audit.

SOURCE_ASSERTED_VALUES — Source boundaries from constraints, displayed data from named examples, UI text from `l10n`, and theme colours from `colours`.
Inline literals are allowed only for Cypress chainer names, attribute names, or structural states. An inline value drifts from its source and hides which rule it verifies.

USE_GLOBAL_SELECTORS — Use global selector variables such as `cartPage` or `headerComp`, named `elementPurposeElementType`, never literal CSS strings.
A literal breaks without warning when the selector changes, while purpose names stay valid when the markup changes.

EXTRACT_REUSED_WORKFLOW_ACTIONS — Extract reused multi-step workflow actions into `<pageName>__<action>` or `<componentName>__<action>` commands named in business terms.
One-off `.click()`, `.type()`, `.clear()`, and simple assertions stay inline. The cost is a command file to maintain.

START_SESSION_FOR_TITLE_ROLE — Start a session for each role in the titles before its first step, with `cy.common__getSessionUI(userRoles.<ROLE>)` or by logging in through `cy.loginPage__logIn`.
A missing session runs the step as the last cached user, so a hand-over between roles can pass for the wrong role. The cost is one login for each role change.

WAIT_ON_ALIAS_OR_ASSERTION — Wait for page data with `cy.wait('@alias')` on a `cy.intercept` alias, or with a retrying `should`, rather than a fixed `cy.wait(ms)`.
A fixed wait is too short on a slow environment and wastes time on a fast one, and a journey adds up every wait. The cost is an intercept for each request.

KEEP_IT_BODIES_SHORT — Keep each `it` body near five lines, with one verified outcome and at most one level of `cy.then()` nesting.
Add comments only when they add behaviour meaning. A long body hides which outcome failed.

# Validation

WORKFLOW_SCOPE_CHECK — Confirm the spec spans several user steps or pages and reuses workflow state, or move it to `cypress/integration/ui/`.
STRUCTURE_CHECK — Verify the spec nests `describe`, one `context` per step, and `it`, with `{ testIsolation: false }` on `describe`.
FLOW_CHECK — Confirm contexts follow the business order of the user journey.
SEGMENTATION_CHECK — Verify each `it` asserts exactly one outcome.
ONE_USER_ACTION_PER_CONTEXT_CHECK — Verify no `it` clicks, types, or calls a command that performs a user action, and each verified user action runs in the `before` or `after` of its own `context`, which holds at least one `it`.
TITLE_CHECK — Confirm every title is unique, flow-prefixed, and in Given/When/Then form.
CLEANUP_CHECK — Confirm `before` and `after` both run API cleanup by the name pattern and the spec passes when run alone.
ID_OWNERSHIP_CHECK — Verify each runtime ID is assigned once to one instance, and any second assignment of that value is a getter instead.
ALIGNMENT_CHECK — Verify every UI assertion reads the same example instance that the API setup used.
SOURCE_CHECK — Confirm every asserted value resolves to a constraint, named example field, `l10n` key, or `colours` key, with no orphan literals.
SELECTOR_CHECK — Confirm selectors are global variables and no literal CSS strings remain.
START_SESSION_FOR_TITLE_ROLE_CHECK — Confirm each USER_ROLE in the titles has a session or login for that role before its first step.
WAIT_ON_ALIAS_OR_ASSERTION_CHECK — Confirm no `cy.wait(ms)` and no commented-out `cy.intercept` remain, unless a `req.bugs` link explains the wait.
REQ_METADATA_CHECK — Verify empty `req` fields are omitted, links sit in `refs`, bugs in `bugs`, and `note` adds meaning beyond the title.
REQ_SCOPE_CHECK — Confirm each `req` field sits on the smallest true block and is not repeated on a child.
COMMENT_CHECK — Verify no inline priority, ticket, bug, or TODO comment remains where a `req` field should carry it.
READABILITY_CHECK — Verify examples are referenced directly, chains are flat, and every comment adds behaviour meaning.
STATE_INTENT_IN_NOTE_CHECK — Confirm each block whose title gives only mechanics carries a `req.note` stating its intention.
SPECIFY_EDGE_CASES_NOW_CHECK — Confirm each valuable edge case of the requirement has a block, live or skipped with a `req.note` naming the blocker.
PICK_EDGE_CASES_BY_VALUE_CHECK — Confirm every edge case changes an outcome a user or the business could notice.
SPLIT_CONTEXT_PER_USER_TYPE_CHECK — Verify each role-dependent code path has its own `context` whose USER_ROLE is a `userRoles` key.
RECORD_PATH_STATE_CHECK — Confirm the state that selects the code path appears in `req.preconditions`.
PROVE_PRESENCE_BEFORE_ABSENCE_CHECK — Verify every `not.exist` assertion that expects an action to remove an element follows a `be.visible` assertion on that element.
