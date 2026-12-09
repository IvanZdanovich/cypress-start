---
paths:
  - 'cypress/integration/api/*.spec.js'
  - 'cypress/integration/api/*.spec.skip.js'
---

# Intent

Produce API specs that verify one endpoint's contract and lifecycle, sending only requests composed in the examples file.
When entries conflict or none applies, choose the form that keeps the request data in the example.

# Reasoning Principles

ASSERT_STATUS_FIRST — Assert `response.status` as the first expectation of every response the spec verifies.
If you check fields first, a 4xx or 5xx body with similar fields can pass, or fail with a message that hides the real cause. The cost is one line per block.

ORDER_CONTEXTS_BY_DEPENDENCY — Order the `context` blocks so each one follows the one whose result it needs.
If a `context` depends on a hidden earlier step, the spec fails when that step is skipped or moved. The cost is a fixed order that a reader must follow.

MOVE_INSTANCE_THROUGH_LIFECYCLE — Move one named instance through create, read, update, and delete when the endpoint has that lifecycle.
If you use a new instance per `context`, the spec makes more calls and no longer proves the lifecycle. The cost is that a failed create blocks the later steps.

PASS_REQUEST_INSTANCE_UNCHANGED — Pass the composed request instance from the examples file to the command unchanged.
If you build request data in the spec with an object literal or a spread, it forks from the constraint-backed data. The cost is an examples entry for each request variant.

COMPARE_TO_EXPECTED_OBJECT — Compare a response part with many expected fields to one expected object from the example, with `deep.include` or `deep.equal`.
If you write one `expect` per field, the case hides under repetition, and the first failure stops the block before the others show. The cost is an expected object in the examples file.

FIND_LIST_ITEMS_BY_KEY — Find an item in a response list with `.find()` on its ID or name, unless the order is the behaviour under test.
If you read `body[0]`, the check breaks or reads the wrong item when the server changes its sort order. The cost is a longer lookup.

# Validation

ASSERT_STATUS_FIRST_CHECK — Confirm every verified response asserts `response.status` before any other expectation.
PASS_REQUEST_INSTANCE_UNCHANGED_CHECK — Confirm every command call passes a named example instance, with no object literal or spread built in the spec.
FIND_LIST_ITEMS_BY_KEY_CHECK — Confirm every array index on a response list belongs to an order assertion.
