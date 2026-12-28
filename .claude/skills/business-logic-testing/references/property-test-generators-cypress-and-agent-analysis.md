# Property test generators, Cypress, and agent analysis

PROPERTY_GENERATOR_REACHES_BOUNDARIES_AND_MULTI_RECORDS — Or leave those cases to examples; a property test checks a rule on many random inputs.
Wrong: use generic ranges. The generator cannot reach the defect.
Check: the generator can produce each boundary value.
Why: with fast-check 4.11.0 they spent 65% of all requests and found nothing new. It never produced 40.5, and one person per invoice hid per-line rounding.

AGENT_ANALYSIS_RUN_3_TIMES_ALL_FINDINGS_JUDGED — Judge every finding of all three runs, not only the shared ones.
Wrong: run once. About a quarter of the findings depend on chance.
Check: three runs were recorded.
Why: only 27 of 37 defects found with the requirements appeared in all three runs. A run cost about $0.40.

CYPRESS_16_EXPOSE_REPLACES_ENV — Pass spec values with `Cypress.expose()` and `--expose`; `Cypress.env()` is removed.
Wrong: port older examples. Every test throws before it starts.
Check: no spec calls the removed function.
