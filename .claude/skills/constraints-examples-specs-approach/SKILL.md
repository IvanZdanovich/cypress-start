---
name: constraints-examples-specs-approach
description: Use when turning a requirement into Cypress tests through the Constraints → Examples → Specs layers, adding or changing a boundary, a named example, or a spec so values trace end to end, or producing the HTML sign-off report. Not for logging a product bug; use bug-tracking.
---

# Intent

Produce tests where each requirement is an executable spec whose asserted values trace unbroken from a constraint through a named example, and whose run feeds the HTML sign-off report.
When entries conflict or none applies, choose the option that keeps one owner per value and a visible trace.

# Steps

FLOW: CONSTRAIN → COMPOSE → SPECIFY → RUN → REPORT ↺ SPECIFY

CONSTRAIN — Add each boundary, format, enum, or required-field list the requirement tests to `cypress/constants/{api,ui}/` before you compose examples.
Done when each value exists once, in the file of the module or page that owns it. If you compose examples first, they invent boundary values that no constraint owns.

COMPOSE — Compose every case and request the spec needs as a named instance in the spec's own examples file before you write the spec.
Done when each instance sits under `cypress/integration-examples/` or `cypress/e2e-examples/` and reads its limits from the constraints. If you write the spec first, payloads scatter across When blocks.

SPECIFY — Write the spec so every title states the requirement and every assertion reads an example field or a constraint.
Done when the spec passes `npm run lint` and the checks of its layer's rules: `api-specs`, or `ui-specs` plus `e2e-specs` for a journey. If you add a command, the `commands` rule applies to it.

RUN — Run the specs with `npm test`.
Done when their mochawesome JSON sits in `cypress/reports/separate-reports/`. If you build the sign-off report without results, it lists every check as `Not Executed`.

REPORT — Write the sign-off report with `npm run report:signoff`, and return to SPECIFY when a check maps to the wrong title or is missing.
Done when `reports/<App>_signoff-report_<run details>.html` exists and lists every check that did not pass for manual sign-off.

# Reasoning Principles

GIVEN_WHEN_THEN_TITLES_ARE_THE_REQUIREMENT_OF_RECORD — They are the top `describe`, each `context`, and each `it`; no other requirement document exists.
Wrong: write a title about mechanics, such as "clicks the button". The requirement itself is then vague.
Check: each title states an outcome the business would recognise.

EVERY_VALUABLE_CASE_IN_SPECS_LIVE_OR_SKIPPED_WITH_NOTE — Skip a case that cannot be automated yet, and say why in `req.note`.
Wrong: keep the case outside the specs. It never reaches the sign-off report as a manual check.
Check: every case of the requirement is a spec block, and each skipped one names its blocker.

LIMIT_IN_CONSTRAINT_DATA_IN_EXAMPLE_REQUIREMENT_IN_SPEC — Each value has one owner.
Wrong: keep a second copy. The two drift apart, and no reader knows which one is right.
Check: no boundary literal sits in an example, and no payload is rebuilt in a spec.

ASSERTED_VALUE_TRACED_CONSTRAINT_TO_EXAMPLE_TO_TITLE — `no-magic-numbers` warns only about numbers in specs, so a clean lint run does not prove the trace.
Wrong: type a literal in the middle of the chain. No requirement backs it, and no boundary governs it.
Check: every asserted value leads back through an example field to a constraint.

CONSTRAINTS_AND_EXAMPLES_IMPORTED_BY_NAME — For example `import { PRICE } from '../../constants/api/rb.booking.api.constraints';`.
Wrong: expose them as globals. A reader of the spec cannot see which file owns the value.
Check: no constraint or example is read from a global.

OWN_EXAMPLES_FILE_PER_SPEC_NEVER_IMPORTED_BY_ANOTHER — A spec that needs an entity creates it through an API command.
Wrong: share examples between specs. A change for one spec breaks the other, and neither runs alone.
Check: no spec imports another spec's examples file.

ONE_EXAMPLE_INSTANCE_PER_WHEN_CONTEXT — The `before` of that `context` performs the action of the case.
Wrong: run several instances in one `context`. A failure cannot name its case.
Check: each `context` uses one named instance.

MODULE_DATA_STAYS_WITH_MODULE_MULTI_MODULE_SPEC_IMPORTS — Such a spec imports from every module it touches.
Wrong: copy another module's data next to your spec. That data then has two owners.
Check: no constraint or example restates a value of another module.

FIVE_FALSE_PASS_RISKS_NAMED_BEFORE_ASSERTIONS — Look for untraced literals, shadowed examples, rebuilt payloads, order dependence, and misleading titles.
Wrong: look for them after the spec is green. Nothing prompts the search any more.
Check: each of the five was ruled out for the new spec.

# Output Shape

EACH_LAYER_FILE_AT_ITS_FIXED_PATH — One requirement usually touches the three layers below.
Wrong: place a value in the wrong layer. The trace breaks for every consumer.
Check: each new value sits in the layer the diagram gives it.

```text
constraints  cypress/constants/{api,ui}/*.{api,ui}.constraints.js                  boundary values
examples     cypress/integration-examples/{api,ui}/, cypress/e2e-examples/ui/   named instances
specs        cypress/integration/{api,ui}/, cypress/e2e/ui/                     live requirements

PRICE.MIN = 1                                            constraint
  → validBookings.allFieldsWithMinimalPrice.totalprice   example field
    → context/it titles + expect(...).to.eq(PRICE.MIN)    spec
```

SIGNOFF_REPORT_DELIVERED_AS_HTML_NOT_RAW_JSON — A reader gets a PDF from its Print / Save PDF button.
Wrong: hand over the mochawesome JSON. The reader cannot see which checks need manual sign-off.
Check: the file is `reports/<App>_signoff-report_<environment>_<browser>_<branch>_<commit>_<build>_<execution start>.html`.
Why: in CI it is the `signoff-report-<run_number>-<run_attempt>` artifact, when `generate_signoff_report` is set.

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used.
RULE_CHECK — Confirm each constraint, example, and spec file passes the `Check:` lines of its rule in `.claude/rules/`.
REPORT_CHECK — Run `npm run report:signoff` and confirm the report lists every executed spec.
