# Requirements Management: Constraint-Example-Spec vs. a Traditional RM Tool

Read this page to understand why this project keeps its requirements in test code, or to choose an approach for your
own team. You don't need experience with either approach. If you haven't seen the code structure yet, start with
[Constraints → Examples → Specs](constraints-examples-specs-approach.md).

Every software team must keep three things in step: what the system should do (requirements), how it is checked (tests),
and what is broken (bugs). This page compares two ways to do that:

- Constraint-example-spec (CES) keeps requirements in the test code. This project uses it.
- A requirements-management (RM) tool keeps them as records on a separate platform.

Because this project uses CES, read this page as the case for CES. Its limits are listed in
[What CES does not guarantee](#what-ces-does-not-guarantee).

## Terms used on this page

| Term                | Meaning                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------ |
| Requirement         | A statement of what the system must do.                                                    |
| Test script         | A written description of how to check a requirement, with steps and an expected result.    |
| Defect              | Another word for a bug. RM tools usually use this word.                                    |
| Record              | One item stored in a tool, like one Jira ticket.                                           |
| Traceability        | Being able to follow a requirement to its tests and bugs, and back again.                  |
| Traceability matrix | A table that links requirement, test-script, and defect records.                           |
| Drift               | When a copy of a fact no longer matches the original.                                      |
| Sync plugin         | An add-on that sends automated test results to the RM tool.                                |
| System of record    | The one official place that an organization treats as the true version of its information. |
| Sign-off            | A person's formal confirmation that a release has been checked.                            |

## Where to find things in this project

If you have used an RM tool before, this table shows where each item lives here.

| You are looking for    | In an RM tool          | In this project                                                                                                            |
| ---------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| A requirement          | Requirement record     | Spec titles in `cypress/integration/` and `cypress/e2e/`                                                                   |
| A limit or valid value | Requirement text       | Constraint files in `cypress/constants/`                                                                                   |
| Test data              | Test-script steps      | Example files in `cypress/integration-examples/` and `cypress/e2e-examples/`                                               |
| A known bug            | Defect record          | [`bug-log/bug-log.json` or the issue tracker](../.claude/skills/bug-tracking/SKILL.md), linked from `req.bugs` in the spec |
| Coverage               | Traceability dashboard | `npm run report:coverage`                                                                                                  |
| Release checklist      | Test cycle report      | `npm run report:signoff`                                                                                                   |

## Which approach to choose

Most engineers joining this project won't make this choice, so read this section for the reasoning behind it.

Choose an RM tool if any of these apply:

- A regulator or auditor requires a validated system of record, which means a system formally tested and approved for
  that purpose. This often comes up in regulated industries, for example under FDA rules for medical products, SOX
  rules for financial reporting, or ISO standards.
- People who are not engineers must write or approve requirements.
- Manual test scripts must be managed next to automated ones, beyond a checklist of checks that did not pass.
- One requirement spans several teams or repositories.
- Formal sign-off needs an approval workflow with named approvers.

Otherwise, choose CES. It fits best when engineers write both the requirements and the tests, and requirements change
often.

If you want CES for engineers but stakeholders need a platform to view results, consider the
[hybrid setup](#hybrid-setup).

## How the two approaches work

In CES, the executable spec is the official statement of the requirement. A boundary lives in a constraint, named data
lives in an example, and the requirement lives in a spec title and its assertions.

An RM tool, such as Jira with Xray or Zephyr, DOORS, or Polarion, stores requirements, test scripts, and defects as
separate linked records. A sync plugin maps each automated test back to its test-script record. One platform holds
everything, and people keep the links current.

## The main difference: where a fact lives

CES keeps one owner for each value, while an RM tool keeps copies. Most other differences follow from this choice.

To see the effect, suppose a booking's minimum price changes from 1 to 5.

In CES, you make one change:

1. Change `MIN` in the constraint file. The example and the assertion both import it, so they follow.

With an RM tool where the value was copied into each record, you make three changes:

1. Update the requirement record.
2. Update the steps in the test-script record.
3. Update the automated test.

If you forget step 2, the tool still shows a link between the requirement and the test script, so everything looks fine.
This is drift, and nobody sees it until someone compares the records side by side.

This model has a price: CES gives people who are not engineers no shared platform where they can edit requirements.

## Traceability

Traceability answers the question "Is every requirement tested?"

In an RM tool, people maintain the answer by hand in the matrix. It is only as accurate as its last update, so you have
to trust that everyone kept it current.

In CES, the links come from the code. A value moves from constraint to example to spec through `import` statements, so
you can follow it in your editor without opening a separate document. Two tools check the structure of the suite:

- The `verify-test-title-against-structure` rule from the [custom ESLint rules](eslint-custom-rules.md) checks that each
  title prefix, such as `RestfulBooker.Booking.Create.POST`, exists in the registered application structure.
- `npm run report:coverage` lists registered paths that have no active test. See
  [Coverage gap analysis](coverage-gap-analysis.md).

## Edits per change

This section counts how many places a person must touch for a common change, because each extra place is another chance
to forget one. CES needs 1 to 3 places for each change, against 3 to 6 in an RM tool.

A place is one file or record that a person must create, edit, or delete. Generated output counts as 0. In the table, N
is the number of tests that use a shared value.

| Change                | CES places                                           | RM tool places                                                                                   |
| --------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Add a requirement     | 2-3: spec, example, and the constraint if it is new  | 6: requirement, test script, their link, automated test, code-to-test-script link, plan or cycle |
| Change a requirement  | 1: the spec or the constraint it reads               | 4: requirement, test-script steps, automated test, re-sync of the mapping and last result        |
| Remove a requirement  | 2-3: spec, example, and the constraint if now unused | 5: requirement, test script, link, automated test, execution history                             |
| Change a shared value | 1: the constraint                                    | 1 + N: the definition and each of the N test-script records that copy it                         |
| Log a bug             | 2: bug entry and `req.bugs`                          | 3: defect, link to test script, link to requirement                                              |
| Produce a report      | 0: generated                                         | 0: generated                                                                                     |

The shared-value row shows the largest gap. If 20 tests use one limit, CES needs 1 edit and an RM tool needs 21.

These counts are an illustrative model, not measurements:

- RM counts vary by about one with the platform and its sync plugin. Shared steps or parameters, where a platform offers
  them, reduce N.
- A new API or page also needs a Cypress command in CES. The table does not count it, because RM automation needs that
  code too.
- The counts ignore how long each edit takes, how useful a shared platform is, and how mature its audit tools are. They
  also do not show whether your regulator accepts code and git history as a system of record.

## Other differences

| Topic                   | CES                                                                          | RM tool                                                              |
| ----------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Licence cost            | Low or free                                                                  | Usually paid per user                                                |
| Who writes requirements | Engineers, in code                                                           | Anyone with platform access                                          |
| Executable requirement  | Yes: the spec runs                                                           | No: the text can differ from the system without any test failing     |
| Sync failures           | None: run results are local files                                            | API outage, expired token, plugin version, stale link, schema change |
| Vendor lock-in          | None: plain files in git                                                     | Tied to the platform and its export format                           |
| Requirements report     | [Sign-off report](signoff-report.md) generated from specs and the latest run | Platform dashboards built from linked records                        |
| Sign-off                | Tested-by, date, and signature fields; archive as PDF; no approval workflow  | Depends on the platform; can include approval workflows              |

Vendor lock-in means that leaving a product is hard because your data and processes depend on it.

When an RM sync fails, tests can pass while their results never reach the platform. That failure says nothing about test
quality, but someone still has to investigate it.

## What CES does not guarantee

CES removes copied values, but it doesn't make mistakes impossible. Watch for these gaps when you write or review a spec:

| Gap                                     | What can go wrong                                                                                                                                                   | What to do                                                    |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Titles are plain text                   | Nothing checks a title against its assertions, so a title can claim something the test doesn't verify.                                                              | When you change an assertion, reread the title.               |
| Coverage checks paths, not requirements | `npm run lint` adds new title paths to the structure. A requirement nobody wrote as a spec appears nowhere.                                                         | Compare specs with the requirement when you review.           |
| A passing test can include a known bug  | For a known bug, the spec [asserts the current behaviour](../.claude/skills/bug-tracking/SKILL.md) and passes. `BUG-BOOKING-002` expects a status 500, for example. | Check `req.bugs` before you read a pass as correct behaviour. |
| Lint misses renamed constants           | ESLint doesn't report a removed or renamed constant. A renamed key such as `PRICE.MIN` reads as `undefined` with no import error.                                   | Run the affected specs after you rename a constant.           |
| Lint misses most typed values           | `no-magic-numbers` only warns, and only for numbers in spec files. Other literals pass lint.                                                                        | Look for typed values in code review.                         |
| Reports can be out of date              | The sign-off report reads the latest results, and CI builds it only when `generate_signoff_report` is enabled.                                                      | Check the run date in the report before you rely on it.       |

## Hybrid setup

A hybrid setup gives stakeholders a platform view while engineers keep working in code:

1. Keep CES as the source of truth, so engineers edit only the code.
2. Generate read-only output, such as the sign-off report.
3. Publish that output to the platform for dashboards and sign-off.

Nobody edits the published copy by hand, so it can't become a second version of the requirements. This gives most of the
visibility of an RM tool at the lower edit cost of CES. You must build and run the publishing step yourself, because this
project does not include one.

## Related

- [FAQ: Why avoid test management tools?](faq.md#15-why-avoid-test-management-tools)
- [Constraints → Examples → Specs](constraints-examples-specs-approach.md)
- [Sign-off report](signoff-report.md)
