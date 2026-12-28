# Test technique for each kind of business rule

Measured on a project-management app with 40 planted business-rule defects, 14 correct look-alike behaviours, and 3 ambiguous rules,
through the Playwright 1.65.2 request API and a Cypress 16.5.1 port.

| kind of rule                                                   | technique                                                     | oracle                                   |
| -------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------- |
| numeric limit with a step: hours, estimates, days back, quotas | boundary values below, on, and above; one value off the step  | status and error the requirement names   |
| who may do what: role by action, actor by state                | decision table with a row per role, viewer and non-member     | status per cell                          |
| workflow                                                       | state transition, every from-and-to pair                      | the allowed-moves table                  |
| money: rates, totals, rounding, tax                            | recompute from raw records; decision table for tax cases      | an independent model of the written rule |
| aggregates: budget use, dashboards                             | invariant against raw records; page against API               | the same number everywhere               |
| dates and time zones                                           | the project date against the UTC date; first and last day     | the project's calendar                   |
| concurrent edits and replay                                    | two requests in parallel; the same key twice and no key twice | exactly one wins; one record per key     |
| fields the client should not control                           | each write repeated with server-owned fields added            | the fields are ignored                   |

## Measured detection

| technique or oracle        | defects caught | found only this way | checks | requests |
| -------------------------- | -------------- | ------------------- | ------ | -------- |
| boundary values            | 12             | 8                   | 10     | 30       |
| decision table             | 10             | 9                   | 12     | 49       |
| state transition           | 6              | 6                   | 7      | 24       |
| invariant and model oracle | 8              | 1                   | 6      | 20       |
| concurrency and replay     | 5              | 2                   | 3      | 14       |
| metamorphic relation       | 3              | 0                   | 2      | 14       |
| page against API           | 2              | 2                   | 2      | 10       |
| time zone and date         | 2              | 1                   | 2      | 7        |
| server-owned fields        | 1              | 1                   | 2      | 4        |
| equivalence partition      | 1              | 0                   | 2      | 4        |
| property-based, fast-check | 4              | 0                   | 2      | 328      |

All 50 checks together found 40 of 40 on single-defect builds, with no false alarm on the correct build. The checks
were written by the fixture's author, so 40 of 40 is an upper bound.

## Defect or question

- The requirement states the rule plainly and the app breaks it: a defect, citing the criterion.
- The requirement admits two readings or is silent: a question with both readings and the app's behaviour.
- The requirement conflicts with law, a contract, or the domain: a question citing the dated external source.
- No requirement exists and the behaviour moves money, data, or access: a question marked assumed.

## Where abuse checks belong

Single-account business-flow abuse belongs here: extra fields, replay, limit bypass, negative values, and skipped
steps. Cross-tenant access, authentication, and injection belong to web-app-security-testing.

## Safety on a shared system

Write only to your own project or tenant. Reset through the app's own reset or fixtures. Send races as pairs, never as
floods. Never test quota, invoice, or deletion rules on real customers' data.
