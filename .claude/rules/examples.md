---
paths:
  - 'cypress/integration-examples/**/*.examples.js'
  - 'cypress/e2e-examples/**/*.examples.js'
---

# Intent

Produce example files where every named instance shows in full the data that makes its case differ, drawn from constraints.
When entries conflict or none applies, choose the form a reader can follow without running the code.

# Reasoning Principles

EXAMPLES_FILE_MIRRORS_SPEC_PATH_EXPORTS_NAME_EXAMPLES — Consumers find the file by its spec's path, and the export is `<name>__examples`.
Wrong: place it elsewhere. The next author misses it and writes a duplicate.
Check: the path matches the spec's path, and the export name ends with `__examples`.

```text
API  cypress/integration-examples/api/<kebab-domain>[.<kebab-scenario>].api.examples.js
UI   cypress/integration-examples/ui/<page-name>[.<component-or-scenario>].ui.examples.js
E2E  cypress/e2e-examples/ui/<workflow-name>.ui.examples.js
```

CREATED_RECORD_NAMES_START_WITH_UTILS_NAMEPREFIX — Set `namePrefix` from `utils` at module scope; spec cleanup deletes by it.
Wrong: name records freely. Cleanup cannot find them, and they pile up between runs.
Check: a root `namePrefix` exists, every created name starts with it, and the spec's cleanup uses it.

CONTAINER_NAMED_ENTITY_PLUS_VALIDITY_ROLE_OR_LIFECYCLE — For example `validQuestions`, `dependentAnswers`, or `questions: { hygiene, structure }`.
Wrong: write `hygieneId` and `structureId` side by side. Valid, invalid, source, and dependent data mix.
Check: every instance sits in a container that names its entity and type.

INSTANCE_KEY_CAMELCASE_STATES_THE_CASE — For example `withAllFields` or `missingFirstname`.
Wrong: write `item1`, `standard`, or `default`. When a test fails, the key says nothing about the case.
Check: every instance key matches `^[a-z][a-zA-Z0-9]*$` and names its case.

PROPERTY_KEYS_EQUAL_API_OR_UI_FIELD_NAMES — Keep the exact spelling the product uses.
Wrong: rename a field between the example and the command. A mismatch hides in that step.
Check: every property key appears in the API contract or on the form.

INSTANCE_WRITTEN_IN_FULL_NO_FACTORY_BASE_OR_SPREAD — Move out a module-scope `const` only for a value several siblings share exactly.
Wrong: hide case data behind a builder, `base`, or a broad spread. The reader cannot see what makes the case differ.
Check: every field that differs between siblings is visible at the instance.

HELPER_ONLY_FOR_SHARED_REQUEST_ENVELOPE — Pass each differing field to it as an argument.
Wrong: let the helper set a field that differs. The instance no longer shows its own case.
Check: every value inside the helper is the same for all siblings.

REQUEST_INSTANCES_GROUPED_BY_OPERATION_HOLD_FULL_ARG — A group such as `createRequests` holds path params, query, headers, and body.
Wrong: leave request data in the spec. It scatters across contexts and stops following the constraints.
Check: every request the spec sends is a named instance grouped by operation.

RUNTIME_ID_UNDEFINED_ON_SOURCE_GETTER_ON_DEPENDENTS — Write `id: undefined`; the spec assigns it once, and every getter reads it.
Wrong: put a getter on a static, random, or expected value. Setup and assertion then read different values.
Check: getters appear only on runtime IDs, server values, or an envelope `body` that reads them.

GETTER_READS_MODULE_CONST_NEVER_THIS — Use the exported object name or a module-scope `const`.
Wrong: read through `this`. A destructure or spread changes `this`, and the getter returns `undefined`.
Check: no getter body contains `this`.

AGGREGATES_AND_INVALID_VALUES_DERIVED_FROM_SOURCE — For example `Object.keys(...).length` or `-PRICE.MAX`.
Wrong: hardcode the result. It goes stale when the structure or the boundary changes.
Check: no aggregate or one-off invalid value is a literal, and none has its own constraint.

STATUS_ID_ACCESS_LEVEL_BOUNDARY_FROM_CONSTRAINT_FILE — This covers every value the product fixes.
Wrong: copy the literal. The spec keeps testing a rule the product no longer has.
Check: no instance holds a literal that a constraint owns.

RANDOM_VALUES_FROM_UTILS_ON_CONSTRAINT_EDGES — Write `utils.getRandomNumber(PRICE.MIN, PRICE.MAX)`, and `PRICE.MAX + 1` for the first value outside.
Wrong: write a literal edge or a local generator. A valid value turns invalid, or cleanup misses the name.
Check: every random name, date, and number calls `utils`, with constraint edges where a rule sets them.

TEST_SITE_VALUES_IN_COMMENTED_MODULE_CONST — This is a value set for one test company or site; name the `const` after its item and bound.
Wrong: put it in a constraint. It then claims a business rule the product does not have.
Check: each such value is a module-scope `const` with a comment naming the company or site.

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line of every point above passes for each changed instance.
