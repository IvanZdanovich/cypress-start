---
paths:
  - 'cypress/constants/**/*.constraints.js'
---

# Intent

Produce constraint files where each business boundary has one owner, one shape, and one frozen value that examples and specs import.
When entries conflict or none applies, choose the form that keeps one copy of each rule.

# Reasoning Principles

FILE_BY_OWNER — File a boundary with the module or page that owns it, a shared rule in a domain file, and a protocol value in `common`.
Ask who owns the rule before you name the file. If you name the file after one consumer of a shared rule, that consumer looks like the owner, and the next author copies the value. The cost is deciding ownership first.

```text
owner    cypress/constants/{api,ui}/<module-or-page>.{api,ui}.constraints.js
domain   cypress/constants/{api,ui}/<domain-name>.{api,ui}.constraints.js     several modules or pages
common   cypress/constants/{api,ui}/common.{api,ui}.constraints.js            protocol values, two or more users
```

SPLIT_BY_CONCEPT — Split constraints into one domain concept per constant.
If one constant mixes concepts, unrelated specs import it, and a reader cannot tell which spec owns which rule. The cost is more, smaller exports.

DERIVE_UI_FROM_API — Derive a UI display constant by spreading the API constraint, and add only presentation fields such as `decimalPlaces` or `currencySymbol`.
If you restate the boundary in the UI file, the two copies diverge without warning when the API tightens. The cost is a cross-layer import.

PICK_ONE_KIND_PER_EXPORT — Pick exactly one of the kinds below for each export, and use only that kind's keys.
If you mix kinds, consumers guess which keys exist and read `undefined`. The cost is splitting an export that wants two kinds.

```text
range        { MIN, MAX }                 add ZERO when zero has its own test meaning
length       { MIN_LENGTH, MAX_LENGTH }
enum         { ... }                      camelCase keys mapping name to value
field list   [...]                        string field paths, exported as REQUIRED_FIELDS
format       primitive string             the pattern itself, such as DATE_FORMAT
count        primitive number             the single boundary value
```

EXPORT_SCALAR_FOR_SINGLE_VALUE — Export a primitive for one standalone boundary, and an object only for two or more related keys.
If you wrap one value in an object, every consumer pays a lookup with no grouping benefit. Following this costs nothing.

FREEZE_GROUPED_EXPORTS — Freeze every object or array export with `Object.freeze`, and keep it flat.
If a spec writes to a shared object, the value is wrong for every later spec in the run. Freeze locks only the top level, so a nested object stays writable. The cost is a spread copy wherever a consumer needs a changed value.

USE_ZERO_AS_BELOW_MIN — Use `ZERO` as the below-minimum value when `ZERO < MIN`, with no separate below-minimum key.
If you add both keys for one value, consumers split between them, and a change reaches only half. Following this costs nothing.

NAME_UI_KEYS_BY_KIND — Name camelCase UI keys with the kind words `total`, `min`, and `max`.
If you write `limit` or `defaultValue`, the reader cannot tell which side of the boundary the key holds. Following this costs nothing.

LIMIT_UI_CONSTRAINTS_TO_DISPLAY — Limit UI constraints to durations, character limits, item counts, and display options.
Other values belong to an API constraint or to the example that uses them. If you put a business rule in a UI file, the API layer gets a second owner for it. The cost is an API constraint to add first.

EXPORT_RUNTIME_AS_FUNCTIONS — Export localized labels and theme-dependent values as functions.
If you export a constant, it reads the locale or theme once at import time and stays stale after a switch. The cost is a call at every use.

# Validation

FILE_BY_OWNER_CHECK — Confirm every file sits under `cypress/constants/api` or `cypress/constants/ui`, and every value in `common` has two or more users.
PICK_ONE_KIND_PER_EXPORT_CHECK — Confirm each export matches one kind in `PICK_ONE_KIND_PER_EXPORT` and uses only its keys.
FREEZE_GROUPED_EXPORTS_CHECK — Confirm every object or array export is wrapped in `Object.freeze` and nothing assigns to it.
DERIVE_UI_FROM_API_CHECK — Confirm no UI constraint restates a number its API constraint owns.
CONSUMER_CHECK — Confirm every export has an example, spec, or command that imports it.
