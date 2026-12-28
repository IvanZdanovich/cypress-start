# Form, dialog, route, contrast, and reflow checks

EMPTY_FORM_SUBMIT_ERRORS_BOUND_INVALID_ANNOUNCED — Submit each form empty, and check these three for each error.
Wrong: inspect forms at rest. Error handling is never exercised.
Check: each form has a recorded empty submit.
Why: no engine detected an unbound error or an unannounced error summary.

TEXT_DIFF_BEFORE_AND_AFTER_ACTION_FINDS_SILENT_STATUS — Flag new text outside a live region.
Wrong: skip the diff. Status messages pass unheard.
Check: each action has a diff.
Why: a live region added together with its text is often not announced, though that is practitioner consensus, not a measurement.

DIALOG_FOCUS_IN_KEPT_ESCAPE_RETURNED — Write four assertions per dialog; a native `<dialog>` opened with `showModal()` passes them.
Wrong: only scan the open dialog. Keyboard users can still be trapped or lost.
Check: every sampled dialog has a result for all four focus checks.
Why: a custom overlay failed all four checks, and no engine noticed.

ROUTE_CHANGE_UPDATES_DOCUMENT_TITLE_AND_FOCUS — Navigate inside the single-page app, once per route type.
Wrong: scan each route as a fresh page load. The change itself is never tested.
Check: `document.title` and the focused element were read after the change.

CONTRAST_AT_REST_HOVER_FOCUS_IN_EACH_THEME — Use design tokens when you have them; low contrast is on 83.9% of home pages.
Wrong: measure at rest only. These pass.
Check: each control was measured in every state and theme.

REFLOW_AT_320PX_AND_WCAG_1_4_12_SPACING — Compare `scrollWidth` at 320 by 256, then inject the spacing CSS and find clipped elements.
Wrong: check at desktop width only. Phone and low-vision users lose content.
Check: both probes ran on each page.

PREFERS_REDUCED_MOTION_EMULATED_MOTION_REALLY_STOPS — Load each animated page once with `prefers-reduced-motion`.
Wrong: read the CSS instead. Order mistakes like this pass.
Check: no element moves in that run.
Why: a twin written as correct still animated, because its media block came before the rule it overrode.

PASTE_EVENT_ON_PASSWORD_AND_CODE_FIELDS — Blocking paste fails SC 3.3.8; also check personal fields for `autocomplete`.
Wrong: skip these. Copy-and-type codes block people with cognitive and motor disabilities.
Check: each such field accepted a paste.
