---
paths:
  - 'cypress/integration/ui/*.spec.js'
  - 'cypress/integration/ui/*.spec.skip.js'
  - 'cypress/e2e/ui/*.spec.js'
  - 'cypress/e2e/ui/*.spec.skip.js'
---

# Intent

Produce UI specs where each `context` performs one user action as the role its title names, and each `it` asserts what that action showed.
When entries conflict or none applies, choose the form whose failure names one action.

# Reasoning Principles

START_SESSION_FOR_TITLE_ROLE — Start a session for each role in the titles before its first `context`, with `cy.common__getSessionUI(userRoles.<ROLE>)` or `cy.loginPage__logIn`.
If you leave the session out or comment it out, the spec runs as the last cached user. A role title can then pass for another role. The cost is one login for each role change.

GIVE_EACH_ACTION_A_CONTEXT — Give each user action whose outcome is verified its own `context`, and run it in that context's `after` when the action leaves the page.
Navigation to the state the action needs stays in the same `before`, and a scroll to the asserted element stays in the `it`. If you run two actions in one `before`, a failure cannot say which action broke. The cost is one `context` per action.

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

SPLIT_CONTEXT_PER_USER_TYPE — Split a behaviour that takes a different code path per role or account type into one `context` per user type from `cypress/constants/user-roles.js`.
The USER_ROLE segment of the title then names the path under test. If one shared `context` covers every role, it proves only the path its user takes. The cost is a role entry and a test user per path.

ADD_TITLE_SEGMENT_FOR_SCOPE — Add a middle title segment only for a component or a cross-functional requirement, such as `Page.Accessibility.USER_ROLE`.
Offline, Localization, and Accessibility qualify even when they name a condition. The When text already names a data state or a navigation step. If you add a segment for one, a page splits into many report groups. The cost is a judgement on what counts as a requirement.

REUSE_COMPONENT_COMMANDS — Reuse the shared component commands, such as `headerComp__resetAppState` or `footerComp__verifyCopyright`, before writing a step by hand.
If you copy a shared flow inline, the copy misses the timing fixes in the command and fails at random. The cost is reading the component file before writing a step.

RESTORE_STATE_IN_AFTER — Restore in the context's `after` any page state the next `context` does not expect, such as an open dropdown or a typed filter.
If you leave the state, the next `context` passes or fails because of the previous one. The cost is one hook per `context` that changes shared state.

KEEP_RUNTIME_VALUES_IN_SPEC — Keep values measured during the run, such as viewport sizes or cell texts, in spec-scope `let` variables.
If you write them onto the imported examples object, later contexts read them as stale shared state. Runtime entity IDs are the exception, assigned once to their source example. Following this costs nothing.

# Validation

START_SESSION_FOR_TITLE_ROLE_CHECK — Confirm each USER_ROLE in the titles has a session or login for that role before its first `context`.
GIVE_EACH_ACTION_A_CONTEXT_CHECK — Confirm each `before` or `after` that acts performs one verified user action.
OPEN_PAGE_WITH_PAGE_URLS_CHECK — Confirm every `context` that opens the page uses `cy.visit(urls.pages...)` or `cy.visit('/')`, unless its title names navigation.
LOCATE_WITH_SELECTOR_VARIABLES_CHECK — Confirm every `cy.get()` takes a selector variable or selector function, not a string literal.
ASSERT_PRESENCE_BEFORE_ABSENCE_CHECK — Confirm every `not.exist` that follows an action comes after a `be.visible` on the same element.
SPLIT_CONTEXT_PER_USER_TYPE_CHECK — Confirm every USER_ROLE in a title is a `userRoles` key.
ADD_TITLE_SEGMENT_FOR_SCOPE_CHECK — Confirm no middle title segment names a data state or a navigation step.
KEEP_RUNTIME_VALUES_IN_SPEC_CHECK — Confirm the spec writes nothing to the examples object except runtime entity IDs.
LINT_CHECK — Run `npm run lint` and confirm `cypress/no-unnecessary-waiting` and the other `cypress/*` rules report nothing.
