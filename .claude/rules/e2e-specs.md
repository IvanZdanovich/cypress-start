---
paths:
  - 'cypress/e2e/ui/**/*.spec.js'
  - 'cypress/e2e/ui/**/*.spec.skip.js'
---

# Intent

Produce end-to-end specs that follow one user journey across pages, carrying what each step creates into the next.
When entries conflict or none applies, choose the order and data a real user would live.

# Reasoning Principles

ONE_CONTEXT_PER_JOURNEY_STEP_IN_USER_ORDER — The report then reads as the journey.
Wrong: order steps by shared setup. A reader cannot tell which business step a failure blocks.
Check: the `context` blocks follow the order in which a user does the work.

LATER_STEPS_REUSE_ENTITY_CREATED_BY_EARLIER_STEP — One entity goes through create, change, verify, and complete.
Wrong: create fresh data for each step. The hand-offs between steps go untested, and the spec still passes.
Check: no step creates its own copy of an entity that an earlier step made.
Cost: a failed step blocks the later ones.

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line of both points passes for the spec.
