# Bug log entry: fields, id format, severity, and status

ENTRY_HAS_ALL_FIELDS_OF_ITS_LAYER_IN_THIS_ORDER — `dateReported` is `YYYY-MM-DD`, `reproducible` a boolean, and `affectedFields` an array.
Wrong: drop or reorder fields. A missing field goes unseen, and diffs are hard to read.
Check: every entry holds the fields below for its layer, in order.

```text
API      id, module, submodule, severity, status, description, expectedBehavior,
         actualBehavior, endpoint, reproducible, dateReported, affectedFields, notes
UI       the same, with page for endpoint, and affectedElements for affectedFields if the bug is in markup
journey  the same as UI, with the workflow name in module; the dashboard shows module and submodule
updated  dateUpdated after dateReported, once an entry changes
```

DESCRIPTION_ONE_LINE_EXPECTED_AND_ACTUAL_SPLIT — A reviewer decides from these three fields whether the bug is real.
Wrong: write "booking is broken". The reviewer has to run the spec again.
Check: `expectedBehavior` says what should happen, and `actualBehavior` says what does.

ENDPOINT_METHOD_AND_PATH_ONLY_IN_API_ENTRY — A UI or journey entry names its `page` instead.
Wrong: guess an endpoint for a UI bug. It points the developer at the wrong service.
Check: `endpoint` is `METHOD /path`, and no UI or journey entry has one.

ID_BUG_CONTEXT_THREE_DIGITS_NO_EXTRA_HYPHEN — Write `BUG-BOOKING-002` for a module, `BUG-LOGIN-001` for a page, and `BUG-CHECKOUT-003` for a workflow.
Wrong: add a slash or an extra hyphen. `custom/verify-req-config` rejects the id, and the spec link breaks.
Check: every id matches `BUG-[CONTEXT]-[NUMBER]`, and the context names the module, page, or workflow.

SEVERITY_BY_USER_IMPACT_FROM_FOUR_LEVELS — Choose the first level below that fits.
Wrong: set severity by feeling. The order in which bugs get fixed becomes random.
Check: every `severity` is one of the four, and its line below describes the bug.

```text
Critical  app crash, data loss, security issue, or complete feature failure
High      major feature broken, large user impact, no workaround
Medium    feature works with issues, workaround available
Low       cosmetic issue, minor inconvenience, or edge case
```

STATUS_OPEN_THEN_RESOLVED_THEN_CLOSED_NEVER_BACK — `Resolved` means fixed in code; `Closed` means verified, with the test updated.
Wrong: move it backward. Nobody can tell whether a fix was ever verified.
Check: every `status` is one of the three, and no change moves it back.
