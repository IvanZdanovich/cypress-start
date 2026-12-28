---
paths:
  - 'cypress/constants/**/*.constraints.js'
---

# Intent

Produce constraint files where each business boundary has one owner, one shape, and one frozen value that examples and specs import.
When entries conflict or none applies, choose the form that keeps one copy of each rule.

# Reasoning Principles

BOUNDARY_FILE_OF_MODULE_OR_PAGE_THAT_OWNS_THE_RULE — A shared rule goes in a domain file, and a protocol value in `common`.
Wrong: name the file after one consumer of a shared rule. The next author takes it for the owner and copies the value.
Check: every file sits under `cypress/constants/api` or `cypress/constants/ui`, and every value in `common` has two or more users.

```text
owner    cypress/constants/{api,ui}/<module-or-page>.{api,ui}.constraints.js
domain   cypress/constants/{api,ui}/<domain-name>.{api,ui}.constraints.js     several modules or pages
common   cypress/constants/{api,ui}/common.{api,ui}.constraints.js            protocol values, two or more users
```

ONE_DOMAIN_CONCEPT_PER_CONSTANT — Several small exports are better than one large one.
Wrong: mix price and name limits in one constant. Unrelated specs import it, and nobody can tell which spec owns which rule.
Check: one name describes every key of the export.

UI_CONSTANT_SPREADS_API_CONSTRAINT_ADDS_DISPLAY_FIELDS — Add only fields such as `decimalPlaces` or `currencySymbol`.
Wrong: restate the boundary in the UI file. The two copies differ without warning when the API limit changes.
Check: no UI constraint restates a number its API constraint owns.

EXPORT_USES_KEYS_OF_ONE_KIND_ONLY — The kinds and their keys are below.
Wrong: mix two kinds in one export. Consumers guess which keys exist and read `undefined`.
Check: each export matches one kind and uses only its keys.

```text
range        { MIN, MAX }                 add ZERO when zero has its own test meaning
length       { MIN_LENGTH, MAX_LENGTH }
enum         { ... }                      camelCase keys mapping name to value
field list   [...]                        string field paths, exported as REQUIRED_FIELDS
format       primitive string             the pattern itself, such as DATE_FORMAT
count        primitive number             the single boundary value
```

SINGLE_BOUNDARY_EXPORTED_AS_PRIMITIVE_NOT_OBJECT — Use an object only for two or more related keys.
Wrong: wrap one value in an object. Every consumer writes a longer lookup that groups nothing.
Check: no exported object holds a single key.

OBJECT_AND_ARRAY_EXPORTS_OBJECT_FREEZE_AND_FLAT — `Object.freeze` locks only the top level, so a nested object stays writable.
Wrong: export a plain object. One write makes the value wrong for every later spec in the run.
Check: every object or array export is wrapped in `Object.freeze`, holds no nested object, and is never assigned to.

ZERO_IS_THE_BELOW_MIN_VALUE_WHEN_ZERO_LT_MIN — It needs no second key.
Wrong: add a below-minimum key as well. Consumers split between the two, and a change reaches only half.
Check: no export has two keys for the same below-minimum value.

UI_KEYS_CAMELCASE_WITH_TOTAL_MIN_OR_MAX — The word says which side of the boundary the key holds.
Wrong: write `limit` or `defaultValue`. The reader cannot tell a minimum from a maximum.
Check: every UI key for a number holds `total`, `min`, or `max`.

UI_CONSTRAINTS_ONLY_DURATIONS_LENGTHS_COUNTS_DISPLAY — Other values belong to an API constraint or to the example that uses them.
Wrong: put a business rule in a UI file. The rule then has a second owner beside the API constraint.
Check: every UI constraint is a duration, a character limit, an item count, or a display option.

LABELS_AND_THEME_VALUES_EXPORTED_AS_FUNCTIONS — They depend on the language or theme of the run.
Wrong: export a constant. It reads the locale or theme once at import and stays stale after a switch.
Check: every export that reads `l10n` or `colours` is a function.

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line of every point above passes for each changed export.
CONSUMER_CHECK — Confirm every export has an example, spec, or command that imports it.
