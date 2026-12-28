---
name: business-logic-testing
description: Use when testing the business rules of a running web app or HTTP API from outside - recovering rules from requirements and tickets, designing boundary, decision-table, state, and money checks, choosing oracles, or reporting a rule defect or question. Not for cross-tenant security abuse; use web-app-security-testing.
---

# Intent

Produce business-logic findings on a running app that each name the rule, its source, and the input that breaks it, with every unclear rule sent to the owner as a question instead of a defect.
When entries conflict or none applies, choose the reading that the written rule supports and claims less.

# Steps

FLOW: COLLECT → INVENTORY → DESIGN → ISOLATE → CHECK → REPORT → TRACE

COLLECT — Collect the written rules: requirements, stories, acceptance criteria, tickets, help pages, API documents, and error messages.
Done when every source is listed with its date, or the owner confirmed none exists. If you explore first, rules that cannot be guessed from the API stay untested.

INVENTORY — Inventory each rule on one line with its source id, and mark every inferred rule as assumed.
Done when each rule has a source, and each ambiguity or conflict is listed as a question. If you skip the inventory, tests follow screens and whole rules go unchecked.

DESIGN — Design each check from `references/test-technique-for-each-kind-of-business-rule.md`, writing the expected value from the rule first.
Done when every rule has a technique, an oracle (the source of the expected result), and an expected value written before the app was called. If you read the answer from the app, the check passes on the defect.

ISOLATE — Isolate each rule under test by lifting the rules around it, in your own project with a reset.
Done when each check runs from a reset state with other limits out of its way. If you leave neighbouring rules active, a budget or version rule refuses the input and the check fails for the wrong reason.

CHECK — Check boundaries, decision tables, and state pairs first, then money models, pages against the API, time zones, races, replay, and extra fields.
Done when every check passed on a known-good state, or its failure was traced to the check itself. If you report before this, check-design errors reach the owner.

REPORT — Report defects and questions in `LOGIC_FINDING_FIELDS`, ranked by money, data, and access first.
Done when each finding cites its rule and source and each question gives both readings. If you merge questions into defects, the owner rejects them and the decision stays unmade.

TRACE — Trace each confirmed finding into a spec through the Constraints → Examples → Specs layers.
Done when the rule's limit sits in `cypress/constants/{api,ui}/` and the failing case is a named instance in the spec's examples file. The spec title states the requirement, with the bug in `req.bugs`. A finding that cannot be automated is a skipped spec whose `req.note` says why. If you stop at the report, the fix can regress unseen.

# References

| Situation                                                             | File                                                                |
| --------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Choosing the check for a kind of rule                                 | `references/test-technique-for-each-kind-of-business-rule.md`       |
| Writing property tests or Cypress specs, or running an agent analysis | `references/property-test-generators-cypress-and-agent-analysis.md` |

# Reasoning Principles

REQUIREMENTS_READ_OR_REQUESTED_BEFORE_TESTING — Ask the owner for them when none were given.
Wrong: test from the API alone. Wrong estimate limits and invoice rules look correct.
Check: each rule names its document, or is marked assumed.
Why: unguided agents given only the app found 20 to 25 of 40 planted defects per run. Agents also given the requirements found 30 to 35 and flagged no correct behaviour, for about 50% more requests.

NUMERIC_RULE_BELOW_ON_ABOVE_BOUNDARY_AND_OFF_STEP — This takes three requests per boundary, and one more for the step.
Wrong: send one valid and one absurd value. Off-by-one limits pass.
Check: every numeric rule has these values.
Why: boundary checks found 12 planted defects, 8 of them found by no other technique, in 30 requests.

ROLE_BY_ACTION_TABLE_WITH_VIEWER_AND_NON_MEMBER — Assert the status of each cell.
Wrong: test only the owner. Permission rules that move money go untested.
Check: no cell is empty.
Why: role tables found 10 planted defects, 9 of them found by nothing else, such as self-approval and budget changes by members. Unguided agents missed the non-member case in 4 of 6 runs.

EVERY_STATE_PAIR_INCLUDING_BACKWARD_AND_SKIP — Reset the record before each from-and-to pair.
Wrong: test the forward path only. Illegal moves pass.
Check: every workflow has a check for every from-and-to pair.
Why: state-pair checks found 6 planted defects that no other check found. Agents with the requirements missed a backward move in all three runs.

MONEY_RECOMPUTED_FROM_RAW_RECORDS_BY_OWN_MODEL — Write a small independent model of the written rule for each figure.
Wrong: check only total equals subtotal plus tax. A wrong subtotal passes.
Check: every money figure has a model recomputed from raw records.
Why: all six agent runs missed a per-line tax that such a model found.

EVERY_PAGE_NUMBER_EQUALS_API_NUMBER — Fetch the page and the API value for the same thing.
Wrong: test the API alone. The figure the customer reads can differ.
Check: each figure on a page was compared.
Why: these checks found a dashboard total and an invoice page tax that nothing else found.

RULE_WITH_TWO_READINGS_IS_A_QUESTION_NOT_A_DEFECT — Name both readings and what the app does now.
Wrong: report it as a defect. The owner rejects it and the real decision stays open.
Check: every ambiguous or conflicting rule was reported as a question.
Why: none of six agent runs raised any of three ambiguous rules as a question, and one reported the app's reading as a defect.

TAX_RATE_LEGAL_LIMIT_CURRENCY_AGAINST_DATED_SOURCE — Use an external source with its date.
Wrong: trust the written rule alone. An outdated rate gets tested as correct.
Check: each rate cites its source.
Why: all app-only agent runs flagged an outdated 20% VAT rate; the law had said 24% since July 2025. No run given the requirements questioned it.

SERVER_OWNED_FIELDS_ADDED_TO_EACH_WRITE — Send `approved`, `approvedBy`, prices, and owner ids; accepting them is called mass assignment.
Wrong: send only the form's fields. A member can approve their own time.
Check: the server ignores or refuses each field.

DATE_RULES_TESTED_WHERE_LOCAL_AND_UTC_DATES_DIFFER — Use the project's time zone for today, with a fixed clock or a test window near midnight.
Wrong: test at midday UTC. Date rules pass by chance.
Check: one run had different local and UTC dates.
Why: overdue and future-date defects judged on the UTC date stayed invisible while both dates matched.

REPEATED_ACTION_ON_FINISHED_ITEM_CHANGES_NO_TOTAL — Read the totals before and after.
Wrong: check only the status. The totals drift unseen.
Check: a second approval leaves every total as it was.
Why: a second approval doubled budget use; an invariant and a parallel approval found it.

AUDIT_LIMIT_IN_CONSTRAINT_FILE_NOT_IN_SPEC_OR_COMMAND — Readers and the sign-off report look there for the agreed limit.
Wrong: type a budget or rule value into the spec. It drifts, and no requirement backs it.
Check: each limit from a finding is imported from `cypress/constants/`.

# Output Shape

LOGIC_FINDING_FIELDS — Each field lets the owner decide without the tester, as below.
Wrong: leave out the source. The owner cannot tell a rule from a guess.
Check: every finding or question fills them.

```text
rule id and text; source: document and id, or "assumed"
kind: defect | question
request or steps; user; build; clock
expected (from the rule) and actual
impact: money | data | access | other
for a question: both readings and what the app does now
regression check that guards it, or the open question
```

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used, here and in the reference files read.
INVENTORY_CHECK — Confirm every tested rule appears in the inventory with a source or "assumed".
DESIGN_CHECK — Confirm every expected value was written from the rule, not copied from a response.
TRACE_CHECK — Verify every confirmed finding has a traced spec, or a skipped spec whose `req.note` names the blocker.
