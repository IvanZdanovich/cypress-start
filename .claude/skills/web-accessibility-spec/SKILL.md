---
name: web-accessibility-spec
description: Use when writing accessibility requirements against WCAG 2.2 AA as specs, or building accessible web UI - native elements over ARIA, dialogs, forms, and focus - and adding axe and keyboard specs to Cypress CI. Not for auditing a running app; use web-accessibility-testing.
---

# Intent

Ship UI whose accessibility requirements are written as checks, built from native elements, and guarded by an engine scan and a keyboard script in the project's own tests.
When entries conflict or none applies, choose the native HTML element and the stricter WCAG 2.2 AA reading over the custom widget.

# Steps

FLOW: SPECIFY → BUILD → TEST → [REVIEW] → TRACE

SPECIFY — Specify each requirement as Given, When, Then with a measurable result, tied to a component and a WCAG 2.2 criterion number.
Done when each requirement can become one test with role-and-name queries. If you write "the dialog is accessible", nothing can fail it.

BUILD — Build the component from native elements, adding ARIA only for a state or role HTML lacks.
Done when every entry in `references/component-accessibility-review-checklist.md` holds for the component. If you hand-write a role and key handler, you take on keyboard, name, and state behaviour that HTML gives for free.

TEST — Test the component with an axe scan scoped to it and a keyboard script for each widget it contains.
Done when both run in CI in the light and the dark scheme, and each test fails with its defence removed. If you test with axe alone, three quarters of seeded failures pass.

REVIEW — Review UI changes that touch names, roles, states, or focus with a short screen-reader pass.
Done when the key journey was heard with NVDA or VoiceOver, or the change touched none of these. If you skip it, announcement timing and live regions stay unchecked.

TRACE — Trace each confirmed finding into a spec through the Constraints → Examples → Specs layers.
Done when the rule's limit sits in `cypress/constants/{api,ui}/` and the failing case is a named instance in the spec's examples file. The spec title states the requirement, with the bug in `req.bugs`. A finding that cannot be automated is a skipped spec whose `req.note` says why. If you stop at the report, the fix can regress unseen.

# Reasoning Principles

NATIVE_BUTTON_DIALOG_FIELDSET_LABEL_OVER_ARIA — Use `<button>`, `<dialog>`, `<fieldset>` with `<legend>`, and `<label for>`.
Wrong: use `<div role="button">`. Keyboard support is yours to write.
Check: no new `role` duplicates a native element that could have been used.
Why: on the WebAIM Million 2026 crawl, pages using ARIA averaged 59.1 errors against 42 without; that is a correlation, not a cause. Every ARIA-built seed needed its own detector, while native twins passed everything.

VISIBLE_LABEL_NEVER_PLACEHOLDER_ALONE — axe-core passes a placeholder as the field's name, so CI stays green; missing labels are on 51% of home pages.
Wrong: rely on the placeholder. The hint vanishes as the user types.
Check: every field has a visible `<label>`.

ERROR_ARIA_DESCRIBEDBY_ARIA_INVALID_AND_ALERT_SUMMARY — Set `aria-invalid="true"`, and announce the summary through an alert region present at load.
Wrong: show red text alone. Screen-reader users never learn which field failed.
Check: a test submits each form empty and asserts `aria-describedby` and `aria-invalid`.
Why: no engine detected an unbound error or an unannounced summary; only a test that submitted the form empty did.

ROLE_STATUS_CONTAINER_MOUNTED_AT_LOAD — Write messages into the `role="status"` container later; this is practitioner consensus, not a measurement.
Wrong: render the region with the message. The status passes silently.
Check: the container is in the first HTML.
Why: seeded "Saved" and toast messages were caught only by a text diff.

MODAL_ON_DIALOG_SHOWMODAL_OR_FULL_APG_PATTERN — Focus moves in, stays in, Escape closes, and focus returns; `<dialog>` with `showModal()` gives this.
Wrong: build a custom overlay. You write and test all four yourself.
Check: each dialog has a test for focus in, focus kept, Escape, and focus return.
Why: a custom overlay failed all four, and no engine noticed.

ROUTE_CHANGE_MOVES_FOCUS_AND_UPDATES_TITLE — Focus `<main tabindex="-1">` or the view's heading, and set `document.title`.
Wrong: change only the content. Screen-reader users hear nothing.
Check: a route test covers both.

FOCUS_VISIBLE_TOKEN_AT_3_TO_1_CONTRAST — Style `:focus-visible` from the token, measured at 3:1 against its background, in each theme.
Wrong: set `outline: none`. Keyboard users lose their place.
Check: a keyboard walk shows focus on every control.

TOKEN_PAIR_CONTRAST_IN_EVERY_THEME_AND_STATE — Include hover, focus, and non-text pairs; low contrast is on 83.9% of home pages.
Wrong: check rendered pages only. States and themes go unmeasured.
Check: a token-pair test covers each theme and state.
Why: a hover-only failure and a dark-only failure passed every engine run at rest in the light scheme.

TEXT_CONTAINER_MIN_HEIGHT_NOT_FIXED_HEIGHT — Use `min-height` and flexible widths.
Wrong: fix the height. Text spacing and zoom clip the content.
Check: a 320 px reflow probe and a text-spacing override clip nothing.

PREFERS_REDUCED_MOTION_BLOCK_AFTER_RULES_IT_OVERRIDES — Test it by emulation.
Wrong: test by reading the CSS. The order mistake passes.
Check: an emulated test per animation shows no motion.
Why: a twin written as correct still animated, because its `prefers-reduced-motion` block came first.

WCAG_TARGET_IS_24PX_44_AND_48_ARE_PLATFORM_ADVICE — SC 2.5.8 allows 24 by 24 CSS px, or enough spacing; Apple, Android, and Lighthouse ask for 44 or 48.
Wrong: treat 48 as the WCAG rule. Reviews argue over passing targets.
Check: no finding calls a 24 px target a WCAG failure.

PASTE_AND_AUTOFILL_ALLOWED_ON_PASSWORD_AND_CODE — Set `autocomplete="one-time-code"` on codes; blocking paste fails SC 3.3.8.
Wrong: block it. People who cannot retype codes are locked out.
Check: a test dispatches a paste on each field.

CI_COLOUR_SCHEME_PINNED_LIGHT_AND_DARK_MATRIX — Set the scheme in every runner.
Wrong: leave it to the machine. Results change between laptops and CI.
Check: the CI axe scan runs in both colour schemes.
Why: on a Mac in Dark appearance, Cypress rendered dark and Playwright light, so the same axe reported 27 nodes against 22.

AXE_INCOMPLETE_LISTED_FAIL_ONLY_ON_VIOLATIONS — List the `incomplete` results in the CI report, because the engine could not decide them.
Wrong: gate on Lighthouse alone. The items the engine could not decide vanish.
Check: the report has a section for them.
Why: axe put three seeded failures under `incomplete`, and Lighthouse 13.7.0 drops those results.

CYPRESS_SPACE_FOR_BUTTONS_ENTER_FOR_LINKS — Use `cy.press(SPACE)` and `cy.press(ENTER)` in Cypress 16.5.0, and queue CDP calls in `cy.then`.
Wrong: port Playwright tests literally. They fail falsely or skip hover.
Check: hover and Escape tests are manual, or skipped specs with a note.
Why: `cy.press(ENTER)` does not activate a button, `cy.press` has no Shift+Tab, and its Escape did not close a native `<dialog>`.

GENERATED_UI_PASSES_ACCESSIBILITY_TESTS_BEFORE_DONE — Fix the shared source of each failure.
Wrong: skip the check. The six most common failures return.
Check: the accessibility tests ran on the final version of generated UI.
Why: in a 2026 study, none of 90 agent-built sites was fully accessible, averaging 80.43 violated elements. An accessibility skill alone reduced but did not remove violations. Checker feedback loops cut them from 3.98 to 1.7 per file.

AUDIT_LIMIT_IN_CONSTRAINT_FILE_NOT_IN_SPEC_OR_COMMAND — Readers and the sign-off report look there for the agreed limit.
Wrong: type a budget or rule value into the spec. It drifts, and no requirement backs it.
Check: each limit from a finding is imported from `cypress/constants/`.

# Output Shape

REQUIREMENT_AS_GIVEN_WHEN_THEN_WITH_ROLE_NAME_QUERIES — The scenario names the component, the action, and a result a test can assert, as below.
Wrong: write prose. Reviewers argue over meaning.
Check: each requirement maps to one scenario.

```text
Requirement: SC 2.1.2 No Keyboard Trap, SC 2.4.3 Focus Order — address dialog
Given the address dialog is open
When the user presses Escape
Then getByRole('dialog') is hidden
And getByRole('button', { name: 'Change address' }) is focused
```

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used.
SPECIFY_CHECK — Confirm every requirement names a component and a WCAG 2.2 criterion number and maps to a test.
TEST_CHECK — Verify each new accessibility test fails with its defence removed.
TRACE_CHECK — Verify every confirmed finding has a traced spec, or a skipped spec whose `req.note` names the blocker.
RUN_BASICS_SCRIPT_CHECK — Run `python3 -I references/check_basics.py <changed paths>`, and fix each rule it reports or write the reason beside `basics-ok`.
