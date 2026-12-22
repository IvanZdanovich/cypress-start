---
name: bug-tracking
description: Use when logging a product bug found while testing, classifying its severity, moving its status, or linking it from a spec with `req.bugs`. Not for writing the spec itself; use constraints-examples-specs-approach.
---

# Intent

Produce bug records and spec links that keep known product defects visible and traceable without failing tests.
When entries conflict or none applies, choose the option that keeps the spec green and the defect recorded.

# Reasoning Principles

ASSERT_CURRENT_BEHAVIOUR — Assert the real current behaviour so the spec passes, and keep the expected behaviour in the bug entry.
If you assert the expected behaviour, the bug hides inside a red run, and the team learns to ignore red. The cost is a green spec that checks broken behaviour until the fix lands.

SKIP_BLOCKED_EXPECTATION — Skip an expectation that cannot pass yet with `it.skip(...)` and a `req.bugs` link.
If you delete the block, the requirement leaves the suite. If you leave it failing, the run turns red on known noise. The cost is a skipped test in every report until the fix lands.

LOG_PRODUCT_DEFECTS — Log a bug for a wrong status code, a wrong or missing error message, an unexpected response format, or a documentation mismatch.
Security or validation gaps, UI rendering defects, and broken user flows also count. A defect in test code does not. If you adjust the spec without logging, the defect is lost. The cost is an entry even for small issues.

LOG_DEV_BUGS_IN_BUG_LOG — Log a bug found while writing tests in `bug-log/bug-log.json`, and cite its `BUG-…` id in `req.bugs`.
These bugs have no tracker issue yet, so the log is their only record. If you keep the bug only in a commit message or a chat, nobody reviews it. The cost is a weekly review to move them to the tracker.

FILE_MANUAL_BUGS_IN_TRACKER — File a bug from manual testing, review, or a product report in the issue tracker, and cite its URL in `req.bugs`.
If you also add it to the bug log, the second copy drifts from the tracker issue. The cost is a long URL in the spec instead of a short id.

CITE_TRACKER_URL — Cite the full tracker URL in `req.bugs` when a tracker issue exists, and a `BUG-…` id only otherwise; a `BUG-…` id is temporary and is swapped for the URL, and its entry deleted, once the issue is filed.
The dashboard, the sign-off report, and `npm run check:references` show the URL under its short name, such as `PROJ-123`. If you write one ticket as two URLs, the check fails. Ticket statuses are not read, so a cited ticket counts as open. The cost is a long line in the spec.

KEEP_ONLY_REFERENCED_BUGS — Keep a bug in the log only while a spec references it, and delete the entry when the bug is fixed or no longer relevant.
Git history keeps the deleted entry. If you keep a bug no spec points at, nobody checks it, and `npm run check:references` fails on it. The cost is that the log no longer shows past bugs at a glance.

PLACE_BUGS_ON_NEAREST_BLOCK — Place `req.bugs` on the affected `it`, or on the nearest `context` or `describe` whose blocks it all affects.
If you repeat it on each `it`, the link scatters. If you place it too high, it links passing blocks to the bug. The cost is choosing a scope for each bug.

REVIEW_BUG_LOG_WEEKLY — Review `bug-log/bug-log.json` weekly: file each confirmed product bug in the tracker, swap its id in the specs for the URL, and delete the entry.
If you skip the review, entries that are really test-code defects waste developer time, and an entry kept beside its issue drifts from it. The cost is a fixed weekly task.

REMOVE_BUG_LINK_ON_FIX — Remove the bug and its suppression from `req.bugs` when the bug is fixed, assert the correct behaviour, and delete its bug-log entry.
`npm run check:references` fails on a closed bug-log entry that a spec still cites, but it cannot see a closed ticket. If you leave the link, the test keeps checking broken behaviour. The cost is a spec edit with each fix.

SET_FAIL_ON_STATUS_CODE_OFF — Set `failOnStatusCode: false` on a request that expects an error response, and assert the status.
If you leave the default, Cypress fails the command before the assertion runs, and the bug looks like a test crash. The cost is a status assertion you must write yourself.

SUPPRESS_ONLY_OCCASIONAL_FAILURES — Suppress a known failure with `req.suppressed` only when the test fails in at most 25% of runs, with `bugs`, a `since` date, and a required `until` date a few weeks out.
The flaky rate excl. suppressed then measures QA efficiency without the known noise. Over 25% the test is broken: the dashboard and the commands refuse the suppression, and an existing one shows in Need action, so fix the test or skip it with `req.bugs`. A suppression without `until` masks nothing and fails lint. The cost is extending or removing each suppression when it expires.

# Output Shape

GIVE_ENTRY_ALL_FIELDS — Give each entry every field below, in this order, with `dateReported` as `YYYY-MM-DD`, `reproducible` as a boolean, and `affectedFields` as an array.
If you drop or reorder fields, diffs are hard to read, a missing field goes unseen, and sorting by date breaks. The cost is reordering fields when an entry is edited by hand.

```text
id, module, submodule, severity, status, description, expectedBehavior,
actualBehavior, endpoint, reproducible, dateReported, affectedFields, notes
```

WRITE_SUMMARY_AND_BEHAVIOURS — Write `description` as a one-line summary, and state in `expectedBehavior` and `actualBehavior` what should happen and what does.
A reviewer decides from these three fields whether the entry is a real bug. If you write vague text, the reviewer has to rerun the spec. The cost is a few minutes per entry.

SET_ENDPOINT_BY_BUG_KIND — Set `endpoint` to `METHOD /path` for an API bug and to `null` for a UI, end-to-end, or localization bug.
If you guess an endpoint for a UI bug, it points the developer at the wrong service. Following this costs nothing.

SHAPE_ID_AS_BUG_CONTEXT — Shape every id as `BUG-[CONTEXT]-[NUMBER]`, with the module, page, or workflow as the context and a three-digit number.
Write `BUG-BOOKING-002` for an API module, `BUG-LOGIN-001` for a page, and `BUG-CHECKOUT-003` for a workflow. If you add a slash or an extra hyphen, `verify-req-config` rejects the id and the spec link breaks. Following this costs nothing.

CLASSIFY_SEVERITY_BY_IMPACT — Classify `severity` by user impact with the four levels below.
If you set severity by feeling, the triage order becomes random. The cost is arguing an edge case against the list.

```text
Critical  app crash, data loss, security issue, or complete feature failure
High      major feature broken, large user impact, no workaround
Medium    feature works with issues, workaround available
Low       cosmetic issue, minor inconvenience, or edge case
```

MOVE_STATUS_FORWARD — Move `status` only forward: `Open` when logged, `Resolved` when fixed in code, `Closed` when verified and the test is updated.
If you move it backward, nobody can tell whether a fix was ever verified. Following this costs nothing.

# Validation

SUPPRESS_ONLY_OCCASIONAL_FAILURES_CHECK — Confirm every `suppressed` has `bugs`, `since`, and `until` as `YYYY-MM-DD`, `until` not before `since`.

GIVE_ENTRY_ALL_FIELDS_CHECK — Confirm every entry holds all thirteen fields in order, with `dateReported` as `YYYY-MM-DD` and `reproducible` as a boolean.
SET_ENDPOINT_BY_BUG_KIND_CHECK — Confirm `endpoint` is `METHOD /path` for API bugs and `null` for every other bug.
SHAPE_ID_AS_BUG_CONTEXT_CHECK — Confirm every id matches `BUG-[CONTEXT]-[NUMBER]` and its context names the module, page, or workflow.
CLASSIFY_SEVERITY_BY_IMPACT_CHECK — Confirm every `severity` is `Critical`, `High`, `Medium`, or `Low`.
MOVE_STATUS_FORWARD_CHECK — Confirm every `status` is `Open`, `Resolved`, or `Closed`.
ASSERT_CURRENT_BEHAVIOUR_CHECK — Confirm each spec that cites a bug asserts the actual behaviour and holds no bug TODO comment.
SET_FAIL_ON_STATUS_CODE_OFF_CHECK — Confirm every request that expects an error response sets `failOnStatusCode: false`.
CITE_TRACKER_URL_CHECK — Confirm no spec cites a `BUG-…` id for a bug that has a tracker issue.
LOG_PRODUCT_DEFECTS_CHECK — Confirm every entry describes a product bug, not a defect in test code.
REFERENCES_CHECK — Run `npm run check:references` and confirm it reports no problem.
