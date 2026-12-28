---
paths:
  - 'cypress/commands/**/*.commands.js'
  - 'cypress/commands/commands.js'
---

# Intent

Produce commands that each live in their owner's file, take one example object, and return what the spec needs.
When entries conflict or none applies, choose the form that keeps data in the example and state in the spec.

# Reasoning Principles

COMMAND_FILE_OF_PAGE_OR_MODULE_WHERE_ACTION_STARTS — Even when another page's spec calls it; a body two pages share moves to a domain file.
Wrong: file a command by its caller. One page's actions scatter across files and get written twice.
Check: each command sits in the file of its page, component, module, or domain, or in `common` or `commands.js`.

```text
API page   cypress/commands/api/module-name.api.commands.js       one module
UI page    cypress/commands/ui/page-name.ui.commands.js           one page or component
domain     cypress/commands/ui/domain-name.ui.commands.js         one concept, several pages
common     cypress/commands/{api,ui}/common.{api,ui}.commands.js  protocol level, no domain owner
general    cypress/commands/commands.js                           fixture readers, role data loaders, cache logic
```

NEW_COMMAND_FILE_IMPORTED_IN_SUPPORT_E2E_JS — Commands register only when `cypress/support/e2e.js` imports their file.
Wrong: add the file alone. Every caller fails with `cy.x is not a function`.
Check: every file under `cypress/commands/` is imported there.

COMMAND_NAME_OWNER_DOUBLE_UNDERSCORE_ACTION — The prefix names the owner file, and helpers in `commands.js` use `common__`; lint checks only the shape.
Wrong: give a command another page's prefix. The reader opens the wrong file to find it.
Check: each command's prefix matches its file.

API_COMMAND_VERB_SCOPE_TARGET_QUALIFIER_THEN__METHOD — For example `restfulBooker__createBooking__POST`; scope is `Admin` or `Tenant` where one exists.
Wrong: write `update` for a move endpoint. The spec reader cannot tell what it does.
Check: only commands that send an HTTP request end in `__METHOD`, and the verb names the operation.

UI_COMMAND_GESTURE_OR_CHECK_THEN_ELEMENT — Use `click<Label>`, `fill<Form>`, `find<Item>InTable`, or `verify<State>`, without filler such as `Button`.
Wrong: name it `handle` or `process`. The spec stops saying what the user does.
Check: each UI command name opens with a gesture or a check.

COMMAND_RENAMED_ONLY_BY_SCRIPTS_RENAME_COMMANDS_JS — `scripts/rename-commands.js` updates the callers and the docs with the command.
Wrong: rename by hand. A caller or a guidance file keeps the old name.
Check: a search for the old name finds nothing.

API_COMMAND_ONE_OBJECT_UI_COMMAND_EXAMPLE_PLUS_CONTEXT — `context` holds runtime values no example can hold, such as a row index.
Wrong: take positional fields. A swapped position sends the right type to the wrong field.
Check: the signature is `({ token, bookingId, body, qs, restOptions = {} })` for API, and `(example, context = {})` or fewer for UI.

UI_COMMAND_TAKES_NO_USER_OR_TOKEN — The spec has already started the session.
Wrong: pass a user to a page command. The command and the session can disagree about who acts.
Check: no UI command outside the login page takes credentials.

API_COMMAND_RETURNS_CY_REQUEST_WITH_RESTOPTIONS_LAST — The command builds the URL, headers, auth, and wire-format body, so examples stay camelCase.
Wrong: spread `restOptions` earlier. The defaults overwrite a negative test's `failOnStatusCode`.
Check: each API command returns `cy.request({ method, url, headers, body, ...restOptions })`.

FILL_SKIPS_NULL_FIELDS_FIND_THROWS_WITHOUT_ANY — One `fill…` command then serves create, edit, and partial-update examples.
Wrong: let `find…` run with no field. It matches any row.
Check: `fill…` and `find…` skip `null` and `undefined`, and `find…` throws when no field is given.
Cost: a field missing by mistake is skipped silently, so the spec assertion must catch it.

UI_LOCATOR_FROM_SELECTORS_JS_NEVER_STRING_LITERAL — For a locator that depends on a value, add a selector function to `cypress/selectors/selectors.js`.
Wrong: write a literal CSS or attribute string. It breaks without warning when the markup changes.
Check: no UI command passes a string literal to `cy.get()`.

VISIBLE_LABEL_MATCHED_BY_L10N_KEY — Load the `localization-testing` skill before you add a key.
Wrong: write a literal label. The command breaks on the first language switch or copy change.
Check: no UI command compares or chooses a visible label by a literal string.

URLS_L10N_COLOURS_READ_AS_GLOBALS_NOT_IMPORTED — `cypress/support/e2e.js` registers them.
Wrong: import a copy. Its text or colours stay stale after a language or theme switch.
Check: no command file imports `urls`, `l10n`, or `colours`.

CY_INTERCEPT_REGISTERED_BEFORE_THE_CLICK_WAIT_AFTER — Follow the click with `cy.wait('@alias')`.
Wrong: register it after the click. A fast response arrives first, and the wait times out.
Check: every `cy.intercept()` stands above the action that sends its request.

UI_COMMAND_RETURNS_ROW_NULL_OR_CREATED_ID_TO_SPEC — The spec then asserts or stores the result.
Wrong: return nothing. The spec has to query the page again.
Check: each command whose result the spec needs returns it, and the caller handles `null`.

STATUS_ID_ACCESS_LEVEL_BOUNDARY_FROM_CONSTRAINT_FILE — This covers every value the product fixes.
Wrong: copy the literal. It stays when the product changes, and the command checks a rule that is gone.
Check: no command holds a literal that a constraint owns.

SEQUENTIAL_CY_THEN_BLOCKS_FLAT_NEVER_NESTED — Pass a value between blocks through a closure variable.
Wrong: nest callbacks. The step order is hidden, and a failure is hard to locate.
Check: no `.then()` callback stands inside another `.then()` callback.

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line of every point above passes for each changed command.
LINT_CHECK — Run `npm run lint` and confirm `custom/verify-api-command-naming`, `custom/verify-ui-command-naming`, and `cypress/no-unnecessary-waiting` report nothing.
