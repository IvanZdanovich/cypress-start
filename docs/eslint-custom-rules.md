# Custom ESLint Rules

This project ships a local ESLint plugin that enforces spec conventions no
off-the-shelf rule covers: title grammar, command naming, structure coverage,
data-loop bans, and dead-code detection.

## Where rules live

- **Implementations:** `eslint-plugin-custom-rules/<rule-name>.js`
- **Plugin export:** `eslint-plugin-custom-rules/index.js`
- **Registration:** `eslint.config.mjs`, under the `custom/` namespace. Every registered rule is enabled as `error`,
  except `find-unused-examples` and `verify-req-config`, which are `warn`
- **Tests:** `eslint-plugin-custom-rules/__tests__/rules.test.js` (`npm run test:rules`) — every rule has a case that
  must fail
- **Structure data:** `eslint-plugin-custom-rules/app-structure/{modules,components,workflows}.json`

Most rules self-limit by filename or path in their `create()` function. A reported `custom/*` violation means the file
matched that rule's scope gate. The spec rules (titles, structure, blank lines, loops, `req`) run only on
`cypress/{integration,e2e}/**/*.spec.js` (`eslint-plugin-custom-rules/_spec-files.js`); the others gate on
`.api.commands.js`, `/commands/ui/`, a `selectors.js` basename, or an `-examples/` folder.

## Running lint

- `npm run lint` — runs `eslint . --fix`: applies every available fix (blank lines, title terminology, structure files,
  single-line unused selectors and examples), then reports the remaining violations.
- `npx eslint <path>` — reports violations for one file or folder without changing files.

### SonarQube rules

Lint also runs the recommended SonarQube JavaScript rules (`eslint-plugin-sonarjs`), so lint, the pre-commit hook, and
your editor report what a SonarQube or SonarCloud scan would: cognitive complexity, nested template literals and
ternaries, slow regular expressions, and the rest. `eslint.config.mjs` turns three of them off where they do not fit,
each with its reason: assertions and skipped tests in specs (specs assert through commands and skip blocked checks with
`req` bugs), and commands run by name in the CLI and the parallel runner. `sonar-project.properties` sets the same
exceptions for a scanner run.

### Undefined names

`no-undef` reports a misspelt or missing name in `cypress/**/*.js`. It knows the Cypress and browser globals, and reads the
project's own (`cartPage`, `l10n`, `utils`) from the `global.<name> = …` lines of `cypress/support/e2e.js`. It does not
check that an imported name exists in its file.

## Rules by concern

**Titles and structure**

- `enforce-single-describe` — a spec file holds exactly one top-level `describe` (Given), never none, and every `it` (Then) sits
  inside a `context` (When). A second scenario goes to its own spec file.
- `verify-test-title-pattern` — `describe` titles match `Module.Sub: Given …`; `context` titles match
  `Module.Sub.ROLE: When …`; `it` titles match `Module.Sub.ROLE: Then …`. Descriptions are 1-200 characters with no
  trailing space. `.skip` and `.only` blocks are checked too. A `${…}` counts as valid text, and a title that opens with
  one is not checked. `STATE:`-prefixed contexts are exempt.
- `verify-test-title-without-forbidden-symbols` — `describe` and `context` titles have no leading/trailing whitespace
  and
  none of `! @ # $ % ^ & * ( ) + = { } [ ] | \ ; " ' < > ? /`.
- `prevent-duplicated-titles` — every `describe` and `context` title, including `.skip` and `.only`, is unique within
  the
  linted file.
- `standardize-test-titles` — title terms normalize to canonical common, UI, and API vocabulary. The mapping arrays in
  `eslint-plugin-custom-rules/standardize-test-titles.js` are the wording glossary. This rule is fixable.
- `enforce-spec-blank-lines` — inside `describe` and `context` bodies, consecutive `it`/hook blocks have no blank line
  between them, and each nested `context` has exactly one blank line before it. Non-test statements reset the tracker.
  This rule is fixable.
- `do-not-allow-empty-blocks` — `it` and `context` bodies contain real statements, not only a title or comment.
  `STATE:`-prefixed contexts may be empty, and so may `it.skip`, which records a check that is not written yet.
- `verify-test-title-against-structure` — the dotted title prefix exists in the matching
  `eslint-plugin-custom-rules/app-structure/{modules,components,workflows}.json` file. `--fix` regenerates those files
  from current titles of all specs, nested folders included, with PascalCase-only, sorted entries; entries no title uses are removed.

**Naming**

- `verify-api-command-naming` — in `cypress/commands/api/*.api.commands.js`, `Cypress.Commands.add` names match
  `<resource>__<action>__<METHOD>`. `resource` and `action` are camelCase; `METHOD` is `GET`, `POST`, `PUT`, `PATCH`, or
  `DELETE`.
- `verify-ui-command-naming` — in `cypress/commands/ui/*.ui.commands.js`, command names match exactly two camelCase
  parts: `<page>__<action>`.
- `verify-req-config` — validates the shape of the optional `req` metadata object on `it`, `describe`, and `context`
  configs.

**`req` metadata schema**

The `req` object allows only these fields:

- `p` — priority value `'P1'`, `'P2'`, or `'P3'`. `P2` is the default and is conventionally omitted.
- `preconditions` — non-empty array of non-empty strings.
- `refs` — non-empty array of valid HTTP/HTTPS URLs.
- `bugs` — non-empty array of bug IDs or valid URLs. Bug IDs use `BUG-[A-Z0-9]+-NNN`, for example `BUG-LOGIN-001`.
- `note` — non-empty string explaining the checks.
- `suppressed` — a known failure masked in the flaky-test report: an object with `since` and `until` (both required),
  both real `'YYYY-MM-DD'` dates with `until` not before `since`, and an optional non-empty `reason`. It needs `bugs` in the same `req`.

Unknown keys, empty arrays, and empty notes are errors. A field may come from a spread (`...common`), which is not
checked. The rule validates field shape only; the spec-writing docs and
skills define what belongs in each field.

**Data and examples**

- `prevent-examples-loops` — inside `describe`, `context`, and `it` blocks, no `.forEach`, `for...of`, or `for...in`
  over
  data-shaped operands such as names matching `testData`, `invalid`, `valid`, `Array`, `items`, `values`, or `data`.
  Hooks are excluded. Pick one randomized value in the examples file instead of looping in the spec.
- `find-unused-examples` — flags first-level exported instances unused by any spec or command, with import aliases
  resolved. `examples.name`, `examples['name']` and `const { name } = examples` all count as use; `examples[key]` counts as
  use of every entry. Single-line unused entries are fixable; multi-line entries are removed by hand. It runs on
  `cypress/{integration,e2e}-examples/**/*.examples.js`.
- `find-unused-selectors` — selector keys in `cypress/selectors/selectors.js` must be referenced across integration,
  e2e, or command files. A parent selector survives if any child selector is used. Use is found as in
  `find-unused-examples`. Single-line entries are fixable; multi-line entries are removed by hand.

**Guardrails**

- `verify-todos-have-links` — `TODO` and `FIXME` comments, in any letter case, include a bug-tracker URL containing a
  `/browse/PROJ-123`-style key. In spec files, prefer `req.bugs` over inline TODOs.
- `verify-spec-file-paths` — every file under `cypress/integration/` and `cypress/e2e/` matches its folder:
  `cypress/integration/api/**/*.api.spec.js`, `cypress/integration/ui/**/*.ui.spec.js`, or
  `cypress/e2e/ui/**/*.ui.spec.js`. Files ending in `.spec.skip.js` are excluded, and hidden files such as `.DS_Store`
  are ignored. Non-`.js` files are found by a directory scan and reported on the first linted spec in those folders.

## Suppressing custom rules

Use inline disables only for false positives or unavoidable constraints. Disable the specific rule with the `custom/`
prefix; Cypress plugin rules use the `cypress/` prefix. Inline disables do not count toward the warning/error ratios in
`scripts/thresholds.json`.

```js
// eslint-disable-next-line custom/find-unused-selectors
reservedForFutureUse: '[data-test="future-element"]';
```

## Adding or changing a rule

- Implement the rule in `eslint-plugin-custom-rules/<rule-name>.js`.
- Export it from `eslint-plugin-custom-rules/index.js`.
- `eslint.config.mjs` enables it as `error`; add an override there only for a different severity.
- Add a valid and an invalid case to `eslint-plugin-custom-rules/__tests__/rules.test.js` and see the invalid one fail.
- Keep the rule description on this page aligned with the implemented scope gate, exemptions, and fixability.
- Describe a rule as fixable only when its source provides a fixer. Current fixable custom rules are
  `enforce-spec-blank-lines`, `standardize-test-titles`, `verify-test-title-against-structure`, `find-unused-examples`,
  and `find-unused-selectors`.

## Related

- [Constraints → Examples → Specs](constraints-examples-specs-approach.md)
- [Coverage gap analysis](coverage-gap-analysis.md)
- [Pre-commit check](pre-commit-check.md)
