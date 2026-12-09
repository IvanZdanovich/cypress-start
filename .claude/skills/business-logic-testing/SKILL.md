---
name: business-logic-testing
description: Use when testing the business rules of a running web app or HTTP API from outside - recovering rules from requirements and tickets, designing boundary, decision-table, state, and money checks, choosing oracles, or reporting a rule defect or question. Not for cross-tenant security abuse; use web-app-security-testing.
---

# Intent

Produce business-logic findings on a running app that each name the rule, its source, and the input that breaks it, with every unclear rule sent to the owner as a question instead of a defect.
When entries conflict or none applies, choose the reading that the written rule supports and claims less.

# Reasoning Principles

READ_REQUIREMENTS_BEFORE_TESTING — Read the written requirements before testing, and ask the owner for them when none were given.
Unguided agents given only the app found 20 to 25 of 40 planted defects per run. Agents also given the requirements found 30 to 35 and flagged no correct behaviour. If you test from the API alone, wrong estimate limits and invoice rules look correct. The cost is about 50% more requests per analysis.

TEST_BOUNDARIES_AND_STEPS — Test every numeric rule below, on, and above each boundary, and off its step.
Boundary checks found 12 planted defects, 8 of them found by no other technique, in 30 requests. If you send one valid and one absurd value, off-by-one limits pass. The cost is three requests per boundary.

TABLE_ROLES_WITH_OUTSIDERS — Table every role against every action, including the viewer and a non-member, and assert each cell's status.
Role tables found 10 planted defects, 9 of them found by nothing else, such as self-approval and budget changes by members. Unguided agents missed the non-member case in 4 of 6 runs. If you test only the owner, permission rules that move money go untested. The cost is one request per cell.

TRY_EVERY_STATE_PAIR — Try every from-and-to pair of a workflow, including backward and skipping moves.
State-pair checks found 6 planted defects that no other check found. Agents with the requirements missed a backward move in all three runs. If you test the forward path only, illegal moves pass. The cost is one reset per pair.

RECOMPUTE_MONEY_FROM_RAW_DATA — Recompute every money figure from the raw records with an independent model of the written rule.
Models of budget and invoice found the wrong rate, unapproved time, a dropped month-end day, truncation, and per-line tax. All six agent runs missed the per-line tax. If you check only total equals subtotal plus tax, a wrong subtotal passes. The cost is a small model per figure.

COMPARE_PAGES_WITH_API — Compare every number a page shows with the API's number for the same thing.
Page-against-API checks found two planted defects nothing else found, a dashboard total and an invoice page tax. If you test the API alone, the figure the customer reads can differ. The cost is one page fetch per figure.

ASK_ON_TWO_READINGS — Ask the owner when a rule has two readings, naming both and what the app does.
None of six agent runs raised any of three ambiguous rules as a question, and one reported the app's reading as a defect. If you report it as a defect, the owner rejects it and the real decision stays open. The cost is a question list to send.

CHECK_RATES_AGAINST_LAW — Check tax rates, legal limits, and currency rules against a dated external source.
All app-only agent runs flagged an outdated 20% VAT rate; the law had said 24% since July 2025. No run given the requirements questioned it. If you trust the written rule alone, an outdated rate gets tested as correct. The cost is one cited source per rate.

ADD_SERVER_OWNED_FIELDS — Add server-owned fields such as `approved`, `approvedBy`, prices, and owner ids to each write.
Mass assignment means a client sets a field only the server should set. All six agent runs missed it on an approval flag, and one check found it. If you send only the form's fields, a member can approve their own time. The cost is one extra request per write.

USE_PROJECT_TIME_ZONE — Use the project's time zone for today, and run with a clock where the local and UTC dates differ.
Overdue and future-date defects judged on the UTC date stayed invisible while both dates matched. If you test at midday UTC, date rules pass by chance. The cost is a fixed clock or a test window near midnight.

SHAPE_PROPERTY_GENERATORS — Shape the input generators of property-based tests to reach the boundaries and multi-record cases, or leave those cases to examples.
Property-based tests check a rule on many random inputs. With fast-check 4.11.0 they spent 65% of all requests and found nothing new. It never produced 40.5, and one person per invoice hid per-line rounding. If you use generic ranges, the generator cannot reach the defect. The cost is generator design per property.

ASSERT_REPEATS_CHANGE_NOTHING — Assert that repeating an action on a finished item changes nothing.
A second approval doubled budget use; an invariant and a parallel approval found it. If you check only the status, the totals drift unseen. The cost is one read before and after.

RUN_AGENT_ANALYSES_THRICE — Run an agent analysis three times, and judge every finding of all three runs.
Only 27 of 37 defects found with the requirements appeared in all three runs. If you run once, about a quarter of the findings depend on chance. The cost is three runs of about $0.40 each.

PASS_CYPRESS_VALUES_BY_EXPOSE — Pass spec values with `Cypress.expose()` and `--expose` in Cypress 16.
`Cypress.expose()` replaced `Cypress.env()`, which Cypress 16 removed. If you port older examples, every test throws before it starts. Following this costs nothing.

KEEP_LIMITS_IN_CONSTRAINTS — Keep every budget, limit, and expected rule value from a finding in a constraint, not as a literal in a spec or command.
A constraint is the one place a reader and the sign-off report look for an agreed limit. If you copy a threshold into a spec, it drifts from the agreed limit and no requirement backs it. The cost is one import in every consumer.

# Method

FLOW: COLLECT → INVENTORY → DESIGN → ISOLATE → CHECK → REPORT → TRACE

COLLECT — Collect the written rules: requirements, stories, acceptance criteria, tickets, help pages, API documents, and error messages.
Done when every source is listed with its date, or the owner confirmed none exists. If you explore first, rules that cannot be guessed from the API stay untested.

INVENTORY — Inventory each rule on one line with its source id, and mark every inferred rule as assumed.
Done when each rule has a source, and each ambiguity or conflict is listed as a question. If you skip the inventory, tests follow screens and whole rules go unchecked.

DESIGN — Design each check from `references/technique-by-rule.md`, writing the expected value from the rule first.
Done when every rule has a technique, an oracle (the source of the expected result), and an expected value written before the app was called. If you read the answer from the app, the check passes on the defect.

ISOLATE — Isolate each rule under test by lifting the rules around it, in your own project with a reset.
Done when each check runs from a reset state with other limits out of its way. If you leave neighbouring rules active, a budget or version rule refuses the input and the check fails for the wrong reason.

CHECK — Check boundaries, decision tables, and state pairs first, then money models, pages against the API, time zones, races, replay, and extra fields.
Done when every check passed on a known-good state, or its failure was traced to the check itself. If you report before this, check-design errors reach the owner.

REPORT — Report defects and questions in `SHAPE_LOGIC_FINDING`, ranked by money, data, and access first.
Done when each finding cites its rule and source and each question gives both readings. If you merge questions into defects, the owner rejects them and the decision stays unmade.

TRACE — Trace each confirmed finding into a spec through the Constraints → Examples → Specs layers.
Done when the rule's limit sits in `cypress/constants/{api,ui}/` and the failing case is a named instance in the spec's examples file. The spec title states the requirement, with the bug in `req({ bugs })`. A finding that cannot be automated is a skipped spec whose `req()` note names why. If you stop at the report, the fix can regress unseen and the sign-off report never lists the check.

# Output Shape

SHAPE_LOGIC_FINDING — Shape each finding or question with these fields.
Each field lets the owner decide without the tester. If you leave out the source, the owner cannot tell a rule from a guess. The cost is longer findings.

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

INVENTORY_CHECK — Confirm every tested rule appears in the inventory with a source or "assumed".
DESIGN_CHECK — Confirm every expected value was written from the rule, not copied from a response.
TRY_EVERY_STATE_PAIR_CHECK — Verify every workflow has a check for every from-and-to pair.
RECOMPUTE_MONEY_FROM_RAW_DATA_CHECK — Verify every money figure has a model recomputed from raw records.
ASK_ON_TWO_READINGS_CHECK — Confirm every ambiguous or conflicting rule was reported as a question.
TRACE_CHECK — Verify every confirmed finding has a traced spec, or a skipped spec whose `req()` note names the blocker.
