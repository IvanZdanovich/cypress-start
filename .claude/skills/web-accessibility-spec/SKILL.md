---
name: web-accessibility-spec
description: Use when writing accessibility requirements against WCAG 2.2 AA as specs, or building accessible web UI - native elements over ARIA, dialogs, forms, and focus - and adding axe and keyboard specs to Cypress CI. Not for auditing a running app; use web-accessibility-testing.
---

# Intent

Ship UI whose accessibility requirements are written as checks, built from native elements, and guarded by an engine scan and a keyboard script in the project's own tests.
When entries conflict or none applies, choose the native HTML element and the stricter WCAG 2.2 AA reading over the custom widget.

# Reasoning Principles

PREFER_NATIVE_ELEMENTS — Prefer `<button>`, `<dialog>`, `<fieldset>` with `<legend>`, and `<label for>` over ARIA on generic elements.
On the WebAIM Million 2026 crawl, pages using ARIA averaged 59.1 errors against 42 without; that is a correlation, not a cause. Every ARIA-built seed needed its own detector, while native twins passed everything. If you use `<div role="button">`, keyboard support is yours to write. Following this costs nothing.

LABEL_EVERY_FIELD_VISIBLY — Label every form field with a visible `<label>`, never with the placeholder alone.
axe-core passes a placeholder as the field's name, so CI stays green. Missing labels are on 51% of home pages. If you rely on the placeholder, the hint vanishes as the user types. The cost is vertical space per field.

BIND_ERRORS_TO_FIELDS — Bind each error to its field with `aria-describedby`, set `aria-invalid="true"`, and announce the summary through an alert region present at load.
No engine detected an unbound error or an unannounced summary; only a test that submitted the form empty did. If you show red text alone, screen-reader users never learn which field failed. The cost is an id per error message.

MOUNT_LIVE_REGIONS_AT_LOAD — Mount `role="status"` containers when the page loads, and write messages into them later.
A live region inserted together with its text is often not announced; this is practitioner consensus, not a measurement. Seeded "Saved" and toast messages were caught only by a text diff. If you render the region with the message, the status passes silently. The cost is an empty container per page.

BUILD_MODALS_ON_DIALOG — Build modals on `<dialog>` with `showModal()`, or follow the APG dialog pattern in full.
The pattern means focus moves in, stays in, Escape closes, and focus returns. A custom overlay failed all four, and no engine noticed. If you build a custom overlay, you write and test all four yourself. Following this costs nothing for native dialogs.

MOVE_FOCUS_ON_ROUTE_CHANGE — Move focus to the new view and update `document.title` on every single-page route change.
A silent route change was found only by a route test. Focusing `<main tabindex="-1">` or the view's heading passed. If you change only the content, screen-reader users hear nothing. The cost is one router hook.

STYLE_FOCUS_VISIBLE_FROM_TOKENS — Style `:focus-visible` from a token with at least 3:1 contrast against its background, and never remove outlines without a replacement.
Removed and weak focus indicators were found only by a keyboard walk. If you set `outline: none`, keyboard users lose their place. The cost is a focus token per theme.

CHECK_TOKEN_CONTRAST_PER_THEME — Check every text and non-text colour token pair in every theme and state, including hover and focus.
A hover-only failure and a dark-only failure passed every engine run at rest in the light scheme. Low contrast is on 83.9% of home pages. If you check rendered pages only, states and themes go unmeasured. The cost is a token-pair test that runs once.

LET_TEXT_CONTAINERS_GROW — Let containers that hold text grow with it, using `min-height` and flexible widths.
Only a 320 px reflow probe and a text-spacing override found the seeded clipping and sideways scroll. If you fix the height, text spacing and zoom clip the content. The cost is layouts that grow with their text.

ORDER_REDUCED_MOTION_LAST — Order the `prefers-reduced-motion` block after the rules it overrides, and test it by emulation.
A twin written as correct still animated, because its media block came first. If you test by reading the CSS, the order mistake passes. The cost is one emulated test per animation.

SIZE_TARGETS_TO_24PX — Size targets to at least 24 by 24 CSS px, or space them per SC 2.5.8.
44 and 48 px are Apple, Android, and Lighthouse guidance, which you may follow on top. If you treat 48 as the WCAG rule, reviews argue over passing targets. Following this costs nothing.

ALLOW_PASTE_ON_AUTH_FIELDS — Allow paste and autofill on every password and code field, with `autocomplete="one-time-code"` on codes.
Blocking paste fails SC 3.3.8 and was caught only by a test that dispatched a paste. If you block it, people who cannot retype codes are locked out. The cost is a weaker defence against pasted credentials, which is not a real defence.

TAG_AXE_FOR_WCAG_22 — Tag the CI axe scan with `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, and `best-practice`.
axe-core 4.14.1 ships its `target-size` rule disabled, so an untagged run skips SC 2.5.8. A WCAG-tags-only run skips `heading-order` and `tabindex`. If you call `analyze()` bare, a new AA criterion goes untested. The cost is best-practice results to label apart.

PIN_COLOUR_SCHEME_IN_CI — Pin the colour scheme in every runner, and make light and dark a CI matrix axis.
On a Mac in Dark appearance, Cypress rendered dark and Playwright light, so the same axe reported 27 nodes against 22. If you leave it to the machine, results change between laptops and CI. The cost is two scans per page.

LIST_INCOMPLETE_IN_REPORT — List axe's `incomplete` results in the CI report, and fail only on violations.
axe put three seeded failures under `incomplete`, and Lighthouse 13.7.0 drops those results. If you gate on Lighthouse alone, the items the engine could not decide vanish. The cost is a report section someone reads.

ACTIVATE_BUTTONS_WITH_SPACE — Activate buttons with `cy.press(SPACE)` and links with `cy.press(ENTER)` in Cypress 16.5.0, and queue CDP calls in `cy.then`.
`cy.press(ENTER)` does not activate a button, `cy.press` has no Shift+Tab, and its Escape did not close a native `<dialog>`. If you port Playwright tests literally, they fail falsely or skip hover. The cost is hover and Escape tests kept in Playwright or manual.

VERIFY_GENERATED_UI_BEFORE_DONE — Verify UI you generated against its accessibility tests before claiming it is done, and fix the shared source of each failure.
In a 2026 study, none of 90 agent-built sites was fully accessible, averaging 80.43 violated elements. An accessibility skill alone reduced but did not remove violations. Checker feedback loops cut them from 3.98 to 1.7 per file. If you skip the check, the six most common failures return. The cost is one test run per change.

KEEP_LIMITS_IN_CONSTRAINTS — Keep every budget, limit, and expected rule value from a finding in a constraint, not as a literal in a spec or command.
A constraint is the one place a reader and the sign-off report look for an agreed limit. If you copy a threshold into a spec, it drifts from the agreed limit and no requirement backs it. The cost is one import in every consumer.

# Method

FLOW: SPECIFY → BUILD → TEST → [REVIEW] → TRACE

SPECIFY — Specify each requirement as Given, When, Then with a measurable result, tied to a component and a WCAG 2.2 criterion number.
Done when each requirement can become one test with role-and-name queries. If you write "the dialog is accessible", nothing can fail it.

BUILD — Build the component from native elements, adding ARIA only for a state or role HTML lacks.
Done when every entry in `references/review-checklist.md` holds for the component. If you hand-write a role and key handler, you take on keyboard, name, and state behaviour that HTML gives for free.

TEST — Test the component with an axe scan scoped to it and a keyboard script for each widget it contains.
Done when both run in CI in the light and the dark scheme, and each test fails with its defence removed. If you test with axe alone, three quarters of seeded failures pass.

REVIEW — Review UI changes that touch names, roles, states, or focus with a short screen-reader pass.
Done when the key journey was heard with NVDA or VoiceOver, or the change touched none of these. If you skip it, announcement timing and live regions stay unchecked.

TRACE — Trace each confirmed finding into a spec through the Constraints → Examples → Specs layers.
Done when the rule's limit sits in `cypress/constants/{api,ui}/` and the failing case is a named instance in the spec's examples file. The spec title states the requirement, with the bug in `req({ bugs })`. A finding that cannot be automated is a skipped spec whose `req()` note names why. If you stop at the report, the fix can regress unseen and the sign-off report never lists the check.

# Output Shape

WRITE_REQUIREMENT_AS_SCENARIO — Write each accessibility requirement as one scenario with role-and-name queries.
A scenario names the component, the action, and the result a test can assert. If you write prose, reviewers argue over meaning. The cost is one scenario per behaviour.

```text
Requirement: SC 2.1.2 No Keyboard Trap, SC 2.4.3 Focus Order — address dialog
Given the address dialog is open
When the user presses Escape
Then getByRole('dialog') is hidden
And getByRole('button', { name: 'Change address' }) is focused
```

# Validation

SPECIFY_CHECK — Confirm every requirement names a component and a WCAG 2.2 criterion number and maps to a test.
PREFER_NATIVE_ELEMENTS_CHECK — Verify no new `role` duplicates a native element that could have been used.
BIND_ERRORS_TO_FIELDS_CHECK — Confirm a test submits each form empty and asserts `aria-describedby` and `aria-invalid`.
BUILD_MODALS_ON_DIALOG_CHECK — Verify each dialog has a test for focus in, focus kept, Escape, and focus return.
TAG_AXE_FOR_WCAG_22_CHECK — Confirm the CI axe scan uses the WCAG 2.2 tags and runs in both colour schemes.
TEST_CHECK — Verify each new accessibility test fails with its defence removed.
VERIFY_GENERATED_UI_BEFORE_DONE_CHECK — Confirm the accessibility tests ran on the final version of generated UI.
TRACE_CHECK — Verify every confirmed finding has a traced spec, or a skipped spec whose `req()` note names the blocker.
