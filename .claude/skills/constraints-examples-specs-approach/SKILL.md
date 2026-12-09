---
name: constraints-examples-specs-approach
description: Use when turning a requirement into Cypress tests through the Constraints → Examples → Specs layers, adding or changing a boundary, a named example, or a spec so values trace end to end, or producing the HTML sign-off report. Not for logging a product bug; use bug-tracking.
---

# Intent

Produce tests where each requirement is an executable spec whose asserted values trace unbroken from a constraint through a named example, and whose run feeds the HTML sign-off report.
When entries conflict or none applies, choose the option that keeps one owner per value and a visible trace.

# Steps

FLOW: CONSTRAIN → COMPOSE → SPECIFY → RUN → REPORT ↺ SPECIFY

CONSTRAIN — Add each boundary, format, enum, or required-field list the requirement tests to `cypress/constants/{api,ui}/` before composing examples.
Done when each value exists once, in the file of the module or page that owns it. If you compose examples first, they invent boundary values that no constraint owns.

COMPOSE — Compose every case and request the spec needs as a named instance in the spec's own examples file before writing the spec.
Done when each instance sits under `cypress/integration-examples/` or `cypress/e2e-examples/` and reads its limits from the constraints. If you write the spec first, payloads scatter across When blocks.

SPECIFY — Write the spec so every title states the requirement and every assertion reads an example field or a constraint.
Done when the spec passes `npm run lint` and the checks of its layer's rules: `api-specs`, or `ui-specs` plus `e2e-specs` for a journey. If you add a command, the `commands` rule applies to it.

RUN — Run the specs with `npm test`.
Done when their mochawesome JSON sits in `cypress/reports/separate-reports/`. If you build the sign-off report without results, it lists every check as `Not Executed`.

REPORT — Write the sign-off report with `npm run report:signoff`, and return to SPECIFY when a check maps to the wrong title or is missing.
Done when `reports/<App>_signoff-report_<run details>.html` exists and lists every check that did not pass for manual sign-off.

# Reasoning Principles

TREAT_SPEC_AS_REQUIREMENT — Treat the titles of the top `describe` (Given), each `context` (When), and each `it` (Then) as the requirement of record.
No separate requirement document or mapping matrix exists. If you write a vague title, the requirement is vague. The cost is title wording that must state a business outcome, not mechanics.

KEEP_SPECS_AS_SINGLE_SOURCE — Keep every valuable check in the specs, skipping a case that cannot be automated yet with a `req.note` saying why.
The sign-off report turns every check that did not pass into a manual check. If you keep a case outside the specs, it never reaches the report. The cost is more pending checks to sign off by hand.

KEEP_ONE_OWNER_PER_VALUE — Keep each boundary and fixed enum in a constraint, each named test-data instance in an example, and each requirement in a spec.
If you keep a second copy, it drifts, and no reader knows which one is canonical. The cost is an import in every consumer.

TRACE_EVERY_ASSERTED_VALUE — Trace every asserted value from a constraint, through an example field, into the spec title and the assertion.
ESLint does not enforce `no-magic-numbers`, so a clean lint run proves nothing about the trace. If a literal appears mid-chain, no requirement backs it and no boundary governs it. The cost is an import or an example field per value.

IMPORT_BY_NAME — Import constraints and examples by name from their owning file, as `import { PRICE } from '../../constants/api/rb.booking.api.constraints';`.
The import path then shows the owning module, page, or spec. If you expose them as globals, a misspelt name is `undefined` at run time instead of a lint error. Following this costs nothing.

GIVE_EACH_SPEC_OWN_EXAMPLES — Give each spec its own examples file, and never import another spec's examples.
If you share examples across specs, one spec's change breaks another, and the specs stop running alone. The cost is a spec that creates its own instance through an API command.

MAP_INSTANCE_TO_WHEN — Map each named example instance to one `context` (When) block, whose `before` performs the action of that case.
The tested case and the stated requirement then always agree. If one `context` runs several instances, a failure cannot name its case. The cost is a When block per case, even for small cases.

KEEP_MODULE_DATA_WITH_MODULE — Keep each module's constraints and examples with that module, and let a multi-module spec import from all of them.
If you copy another module's data next to your spec, that data gets two owners. The cost is several imports in a multi-module spec.

NAME_RISKS_BEFORE_ASSERTING — Name the false-confidence risks before writing assertions: untraced literals, shadowed examples, rebuilt payloads, order dependence, and misleading titles.
Each can pass green while the spec no longer verifies its title. If you look for them only after the spec is green, nothing prompts the search. The cost is a short review before each spec.

# Output Shape

PRODUCE_ONE_ARTIFACT_PER_LAYER — Produce each layer's files at the paths below, in the chain direction shown.
If you place a value in the wrong layer, the trace breaks for every consumer. The cost is three files for one requirement.

```text
constraints  cypress/constants/{api,ui}/*.{api,ui}.constraints.js                  boundary values
examples     cypress/integration-examples/{api,ui}/, cypress/e2e-examples/ui/   named instances
specs        cypress/integration/{api,ui}/, cypress/e2e/ui/                     live requirements

PRICE.MIN = 1                                            constraint
  → validBookings.allFieldsWithMinimalPrice.totalprice   example field
    → context/it titles + expect(...).to.eq(PRICE.MIN)    spec
```

DELIVER_HTML_SIGNOFF_REPORT — Deliver the sign-off report as the self-contained `reports/<App>_signoff-report_<environment>_<browser>_<branch>_<commit>_<build>_<execution start>.html`.
A reader gets a PDF from its Print / Save PDF button. In CI it is the `signoff-report-<run_number>-<run_attempt>` artifact when `generate_signoff_report` is set. If you hand over the raw mochawesome JSON instead, the reader cannot see which checks need manual sign-off. Following this costs nothing.

# Validation

TRACE_EVERY_ASSERTED_VALUE_CHECK — Confirm every asserted value resolves from a constraint through an example field to the assertion.
KEEP_ONE_OWNER_PER_VALUE_CHECK — Confirm no boundary literal sits in an example, no payload is rebuilt in a spec, and no value is defined in two layers.
GIVE_EACH_SPEC_OWN_EXAMPLES_CHECK — Confirm no spec imports another spec's examples file.
KEEP_SPECS_AS_SINGLE_SOURCE_CHECK — Confirm every valuable case of the requirement is a spec block, live or skipped with a `req.note` naming the blocker.
RULE_CHECK — Confirm each constraint, example, and spec file passes the `# Validation` checks of its rule in `.claude/rules/`.
REPORT_CHECK — Run `npm run report:signoff` and confirm the report lists every executed spec.
