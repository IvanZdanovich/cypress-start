---
paths:
  - 'cypress/commands/**/*.commands.js'
  - 'cypress/commands/commands.js'
---

# Intent

Produce commands that each live in their owner's file, take one example object, and return what the spec needs.
When entries conflict or none applies, choose the form that keeps data in the example and state in the spec.

# Reasoning Principles

CHOOSE_FILE_BY_OWNER — Choose the file by the page, component, or module where the command starts, even when another page's spec calls it.
A body shared by two or more pages moves to a domain file, and protocol-level helpers go to `common`. If you file a command by its caller, one page's actions scatter across files and get written twice. The cost is asking who owns each command.

```text
API page   cypress/commands/api/module-name.api.commands.js       one module
UI page    cypress/commands/ui/page-name.ui.commands.js           one page or component
domain     cypress/commands/ui/domain-name.ui.commands.js         one concept, several pages
common     cypress/commands/{api,ui}/common.{api,ui}.commands.js  protocol level, no domain owner
general    cypress/commands/commands.js                           fixture readers, role data loaders, cache logic
```

IMPORT_FILE_IN_SUPPORT — Import every new command file in `cypress/support/e2e.js`.
Commands register only when their file is imported. If you forget the import, every caller fails with `cy.x is not a function`. Following this costs nothing.

NAME_COMMAND_BY_OWNER — Name each command `<owner>__<action>`, with the prefix naming the owner file, and `common__` for helpers in `commands.js`.
The lint rules check the name shape, but not that the prefix matches the file. If you give a command another page's prefix, a reader opens the wrong file to find it. The cost is a rename when a command moves.

NAME_OPERATIONS_PRECISELY — Name an API operation verb, then scope, then target, then qualifier, and end it with `__METHOD`, as `restfulBooker__createBooking__POST`.
Use CRUD verbs for CRUD endpoints, domain verbs such as `move` or `bulkDelete` otherwise, and a scope such as `Admin` or `Tenant` where one exists. If you write a vague `update` for a move endpoint, the spec reader cannot tell what it does. The cost is a longer name.

NAME_UI_ACTIONS_BY_GESTURE — Name a UI command by the user gesture or check, then the element, as `click<Label>`, `fill<Form>`, `find<Item>InTable`, or `verify<State>`.
Drop filler words such as `Button` or `The`, and rename an existing command only with `scripts/rename-commands.js`. If you name it `handle` or `process`, the spec stops saying what the user does. The cost is a longer name.

ACCEPT_WHOLE_EXAMPLE — Accept one example object, `({ token, bookingId, body, qs, restOptions = {} })` for API commands and `(example, context = {})` for UI commands.
`context` holds runtime values no example can hold, such as a row index. A UI command takes no user or token, because the spec started the session. If you take positional fields, a wrong position sends the right type to the wrong field. The cost is a command that may receive fields it does not use.

RETURN_REQUEST_CHAIN — Return `cy.request({ method, url, headers, body, ...restOptions })` from each API command, building the URL, headers, auth, and wire-format body inside it.
Examples stay camelCase, and each field mapping lives in one place. If you leave out the `return`, the spec cannot chain off the response. If you spread `restOptions` earlier, the defaults overwrite a negative test's `failOnStatusCode`. The cost is a mapping function per resource.

SKIP_ABSENT_FIELDS — Skip every field whose example value is `null` or `undefined` in a `fill…` or `find…` command, and throw in a `find…` command given no field.
One `fill…` command then serves create, edit, and partial-update examples. If a `find…` command runs with no field, it matches any row. The cost is that a missing field fails silently, so the spec assertion must catch it.

LOCATE_WITH_SELECTOR_VARIABLES — Locate elements in UI commands with selector variables from `cypress/selectors/selectors.js`.
For a locator that depends on a value, add a selector function such as `optionByName(name)`. If you write a literal CSS or attribute string, it breaks without warning when the markup changes. The cost is a selector entry for each element.

MATCH_TEXT_THROUGH_L10N — Match and choose visible labels through `l10n` keys.
Load the `localization-testing` skill before adding a new key. If you write a literal label, the command breaks on the first language switch or copy change. The cost is a key for each label.

READ_GLOBALS_WITHOUT_IMPORT — Read `urls`, `l10n`, and `colours` as the registered globals, with no import.
If you import a copy, it can disagree with the registered one. Text or colours read at import time then stay stale after a language or theme switch. Following this costs nothing.

REGISTER_INTERCEPT_BEFORE_CLICK — Register `cy.intercept()` before the click that sends the request, then `cy.wait('@alias')` after it.
If you register it after the click, a fast response arrives first, and the wait times out. The cost is one intercept URL per waited request.

RETURN_RESULT_TO_SPEC — Return the value the spec needs next from a UI command, such as the matched row, `null`, or a created ID.
The spec then asserts or stores the result. If a command returns nothing, the spec has to query the page again. The cost is that every caller must handle a `null` result.

IMPORT_CONSTRAINT_VALUES — Import every boundary, status id, access level, or other value the product fixes from its constraint file.
If you copy a literal into the command, it stays when the product changes the value. The command then checks a rule the product no longer has. The cost is one import for each value.

WRITE_FLAT_THEN_BLOCKS — Write sequential steps as flat `cy.then()` blocks, with no `.then()` callback nested inside another.
If you nest callbacks, the step order is hidden and a failure is hard to locate. The cost is a value passed between blocks through a closure variable.

# Validation

CHOOSE_FILE_BY_OWNER_CHECK — Confirm each command sits in the file of the page, component, module, or domain where it starts, or in `common` or `commands.js`.
IMPORT_FILE_IN_SUPPORT_CHECK — Confirm every file under `cypress/commands/` is imported in `cypress/support/e2e.js`.
NAME_COMMAND_BY_OWNER_CHECK — Confirm each command's prefix matches its file, and only commands that send an HTTP request end in `__METHOD`.
ACCEPT_WHOLE_EXAMPLE_CHECK — Confirm every API command takes one destructured object with `restOptions = {}`, and every UI command takes `(example, context = {})` or fewer.
RETURN_REQUEST_CHAIN_CHECK — Confirm every API command returns `cy.request()` with `...restOptions` as its last property.
SKIP_ABSENT_FIELDS_CHECK — Confirm every `fill…` and `find…` command skips `null` fields, and every `find…` throws when no field is given.
LOCATE_WITH_SELECTOR_VARIABLES_CHECK — Confirm no UI command passes a string literal to `cy.get()`.
READ_GLOBALS_WITHOUT_IMPORT_CHECK — Confirm no command file imports `urls`, `l10n`, or `colours`.
WRITE_FLAT_THEN_BLOCKS_CHECK — Confirm no `.then()` callback is nested inside another `.then()` callback.
LINT_CHECK — Run `npm run lint` and confirm `custom/verify-api-command-naming`, `custom/verify-ui-command-naming`, and `cypress/no-unnecessary-waiting` report nothing.
