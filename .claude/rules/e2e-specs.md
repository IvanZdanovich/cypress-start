---
paths:
  - 'cypress/e2e/ui/*.spec.js'
  - 'cypress/e2e/ui/*.spec.skip.js'
---

# Intent

Produce end-to-end specs that follow one user journey across pages, carrying what each step creates into the next.
When entries conflict or none applies, choose the order and data a real user would live.

# Reasoning Principles

ORDER_STEPS_BY_JOURNEY — Order the `context` blocks the way a user lives the workflow, one `context` per step.
The report then reads as the journey. If you order steps for convenience, the spec stops documenting the requirement, and a reader cannot tell which step a failure blocks. The cost is setup that cannot be shared between distant steps.

REUSE_ENTITIES_ACROSS_STEPS — Reuse the entities created in earlier steps through create, change, verify, and complete.
If you create fresh data for each step, the spec tests isolated actions, and the journey's hand-offs go untested. The cost is that a failed step blocks the later ones.

# Validation

ORDER_STEPS_BY_JOURNEY_CHECK — Confirm the `context` blocks follow the business order of the user journey.
REUSE_ENTITIES_ACROSS_STEPS_CHECK — Confirm later steps read the entities earlier steps created, and no step creates its own copy.
