---
name: bug-tracking
description: Use when logging a product bug found while testing, classifying its severity, moving its status, suppressing a known failure, or linking a bug from a spec with `req.bugs`. Not for writing the spec itself; use constraints-examples-specs-approach.
---

# Intent

Produce bug records and spec links that keep known product defects visible and traceable without failing tests.
When entries conflict or none applies, choose the option that keeps the spec green and the defect recorded.

# References

| Situation                                                           | File                                                               |
| ------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Writing or changing an entry, its id, severity, status, or endpoint | `references/bug-log-entry-fields-id-format-severity-and-status.md` |

# Reasoning Principles

PRODUCT_DEFECT_LOGGED_TEST_CODE_DEFECT_NOT — Log a wrong status, message, or format, a documentation mismatch, a security gap, or a broken flow.
Wrong: adjust the spec and log nothing. The defect is lost.
Check: every entry describes a product bug, and each spec that works around one cites it.

SPEC_ASSERTS_CURRENT_BEHAVIOUR_ENTRY_HOLDS_EXPECTED — The spec passes, and the bug entry says what should happen.
Wrong: assert the expected behaviour. The run stays red on a known bug, and the team learns to ignore red.
Check: each spec that cites a bug asserts what the product does today, and holds no bug TODO comment.

BLOCKED_EXPECTATION_IT_SKIP_WITH_BUG_LINK_AND_NOTE — Use `{ req: { bugs, note } }` when today's behaviour gives nothing to assert, such as a missing link.
Wrong: delete the block. The requirement leaves the suite and the sign-off report.
Check: every skipped block that a bug blocks has `req.bugs`, and a `req.note` that names what is missing.

BUG_FOUND_WRITING_TESTS_IN_BUG_LOG_JSON — Add it to `bug-log/bug-log.json`, and cite its `BUG-…` id in `req.bugs`.
Wrong: keep it only in a commit message or a chat. Nobody reviews it.
Check: every `BUG-…` id in a spec exists in the log.

BUG_FROM_MANUAL_TEST_OR_REPORT_IN_TRACKER_ONLY — File it in the issue tracker, and cite the URL.
Wrong: add it to the bug log as well. The second copy drifts from the tracker issue.
Check: no log entry repeats a tracker issue.

TRACKER_URL_REPLACES_TEMPORARY_BUG_ID — Once the issue is filed, put the full URL in `req.bugs` and delete the log entry.
Wrong: write one ticket as two different URLs. `npm run check:references` fails.
Check: no spec cites a `BUG-…` id for a bug that has a tracker issue.
Why: the dashboard and the sign-off report show the URL as `PROJ-123`. Nothing reads the ticket's status, so a cited ticket counts as open.

LOG_ENTRY_DELETED_WHEN_NO_SPEC_CITES_IT — Git history keeps the deleted entry.
Wrong: keep a fixed or uncited bug in the log. `npm run check:references` fails on it.
Check: each entry has at least one spec that cites its id.

BUG_LINK_ON_IT_OR_SMALLEST_BLOCK_IT_AFFECTS — Use `context` or `describe` only when the bug affects every block inside.
Wrong: place it too high. Blocks that pass look linked to the bug.
Check: every test under the linked block is affected by the bug.

FIX_REMOVES_LINK_SUPPRESSION_AND_ENTRY_TOGETHER — In the same change, assert the correct behaviour.
Wrong: leave the link. The test keeps checking broken behaviour, and no check can see that a tracker issue was closed.
Check: no spec or log entry names the fixed bug.

SUPPRESSED_ONLY_AT_MOST_25_PERCENT_FAILURES_WITH_UNTIL — Set `req.suppressed` with `bugs`, a `since` date, and an `until` date 30 days out, at most 365.
Wrong: suppress a test that fails more often. The dashboard refuses it and lists it in Need action.
Check: each suppression has `bugs`, and both dates as `YYYY-MM-DD` with `until` not before `since`.
Why: over 25% the test is broken, so fix it or skip it with a bug link. Without `until`, the suppression hides nothing and fails lint.

BUG_LOG_REVIEWED_WEEKLY_AND_EMPTIED_INTO_TRACKER — File each confirmed product bug, swap its id in the specs for the URL, and delete the entry.
Wrong: skip the review. Entries that are really test-code defects waste developer time.
Check: after the review, every entry left in the log still waits for a decision.

FAILONSTATUSCODE_FALSE_ON_EXPECTED_ERROR_RESPONSE — Then assert the status yourself.
Wrong: keep the default. Cypress fails the command first, and the bug looks like a test crash.
Check: every request that expects an error response sets `failOnStatusCode: false`.

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used, here and in the reference file.
REFERENCES_CHECK — Run `npm run check:references` and confirm it reports no problem.
LINT_CHECK — Run `npm run lint` and confirm `custom/verify-req-config` reports nothing.
