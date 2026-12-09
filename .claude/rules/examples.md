---
paths:
  - 'cypress/integration-examples/**/*.examples.js'
  - 'cypress/e2e-examples/**/*.examples.js'
---

# Intent

Produce example files where every named instance shows in full the data that makes its case differ, drawn from constraints.
When entries conflict or none applies, choose the form a reader can follow without running the code.

# Reasoning Principles

PLACE_BY_SPEC_PATH — Place each examples file at its spec's path in the matching examples folder, and export it as `<name>_examples`.
Consumers find examples by spec path. If you place a file elsewhere, the next author misses it and writes a duplicate. The cost is a rename when the spec moves.

```text
API  cypress/integration-examples/api/<kebab-domain>[.<kebab-scenario>].api.examples.js
UI   cypress/integration-examples/ui/<page-name>[.<component-or-scenario>].ui.examples.js
E2E  cypress/e2e-examples/ui/<workflow-name>.ui.examples.js
```

SET_ROOT_NAME_PREFIX — Set a module-scope `namePrefix` from `utils`, and start every created record's name with it.
Spec cleanup deletes by that prefix. If you leave it out, cleanup cannot find the records this spec created, and they pile up between runs. Following this costs nothing.

GROUP_INSTANCES_BY_TYPE — Group instances under containers named by entity plus type, validity, role, or lifecycle, such as `validQuestions` or `dependentAnswers`.
Write `questions: { hygiene, structure }` rather than `hygieneId` and `structureId`. If you leave instances ungrouped, valid, invalid, source, and dependent data mix and drift apart. The cost is one more level in every reference.

NAME_INSTANCE_BY_INTENT — Name each instance key as one camelCase token that states the case, such as `withAllFields` or `missingFirstname`.
If you write `item1`, `standard`, or `default`, the key says nothing about the case when a test fails. The cost is a longer key.

MIRROR_FIELD_NAMES — Mirror the exact API or UI field names in property keys.
If you rename a field between the example and the command, that step is where a silent mismatch hides. Following this costs nothing.

COMPOSE_INSTANCES_INLINE — Compose each named instance in full, with its static, constrained, random, setup, and expected fields visible at the instance.
If you hide case data behind a factory, a builder, `base`, `default`, or a broad spread, the reader cannot see what makes the case differ. Extract a module-scope `const` only for a value several siblings share exactly. The cost is some repetition between siblings.

FACTOR_ONLY_SHARED_ENVELOPE — Factor only the request envelope that siblings share into one helper, and pass each differing field as an argument.
If the helper also hides a field that differs, the instance no longer shows its own case. The cost is a longer call per instance.

GROUP_REQUESTS_BY_OPERATION — Group each request the spec sends by operation, such as `createRequests`, as a named instance holding the full command argument.
The instance carries path params, query, headers, and body. If you leave request data in the spec, it scatters across contexts and forks from the constraints. The cost is an instance per request variant.

HOLD_RUNTIME_ID_IN_SOURCE — Hold a runtime ID as `id: undefined` on its source instance, and give dependents a getter for that one field only.
The spec assigns the ID once, and every getter reads it. If you put a getter on a static, random, or expected value, or on a whole case object, setup and assertion read different values. The cost is one getter per dependent.

READ_WITHOUT_THIS — Read a getter's dependency through a module-scope `const` or the exported object name.
If the getter reads through `this`, a destructure, spread, or copy changes `this`, and the getter returns `undefined`. Following this costs nothing.

DERIVE_VALUES_FROM_SOURCE — Derive aggregates and one-off invalid values from their source, such as `Object.keys(...).length` or `-PRICE.MAX`.
If you hardcode the result, it goes stale when the structure or the boundary changes. A constraint per invalid value would fill the constraint file with values no rule owns. The cost is a longer expression.

IMPORT_CONSTRAINT_VALUES — Import every status id, access level, or other value the product fixes from its constraint file.
If you copy a literal, it stays when the product changes the value, and the spec then tests a rule the product no longer has. The cost is one import for each value.

DRAW_RANDOM_FROM_CONSTRAINTS — Draw random names, dates, and numbers with `utils`, called on the constraint edges, as `utils.getRandomNumber(PRICE.MIN, PRICE.MAX)`.
Use `PRICE.MAX + 1` for the first value outside. If you write a literal edge, a valid value can become invalid when the rule changes. A local generator makes names that cleanup may not match. The cost is a longer call.

HOLD_SITE_VALUES_IN_CONSTS — Hold a value set for one test company or site, or chosen by the test, in a module-scope `const` named after its item and bound.
Add a comment naming the company or site. If you put it in a constraint, it claims a business rule the product does not have. A bare number hides that it changes with the test data. The cost is a longer name.

# Validation

PLACE_BY_SPEC_PATH_CHECK — Confirm the file mirrors its spec's path and the export name ends with `_examples`.
SET_ROOT_NAME_PREFIX_CHECK — Confirm a root `namePrefix` exists and the spec's cleanup uses it.
NAME_INSTANCE_BY_INTENT_CHECK — Confirm every instance key matches `^[a-z][a-zA-Z0-9]*$` and names its case.
COMPOSE_INSTANCES_INLINE_CHECK — Confirm no factory, builder, `base`, `default`, or broad spread hides a field that differs between siblings.
GROUP_REQUESTS_BY_OPERATION_CHECK — Confirm every request the spec sends is a named instance grouped by operation.
HOLD_RUNTIME_ID_IN_SOURCE_CHECK — Confirm getters appear only on runtime IDs, server values, or an envelope `body` that reads them.
READ_WITHOUT_THIS_CHECK — Confirm no getter body contains `this`.
DERIVE_VALUES_FROM_SOURCE_CHECK — Confirm no aggregate or one-off invalid value is a hardcoded literal.
DRAW_RANDOM_FROM_CONSTRAINTS_CHECK — Confirm every random value between business edges calls `utils` on the constraint edges.
HOLD_SITE_VALUES_IN_CONSTS_CHECK — Confirm every value of one test company or site is a module-scope `const` named after its item and bound.
