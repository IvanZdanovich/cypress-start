---
name: web-interface-design
description: Use when designing, building, restyling, or reviewing a web page, dashboard, or HTML report — its layout, spacing, type, colour, light and dark themes, accessibility, keyboard use, and empty, loading, or error states. Not for testing a running app's usability; use web-ux-testing.
---

# Intent

Produce web pages that look like one system, read well in light and dark themes, and work by keyboard and screen reader.
When entries conflict or none applies, choose the option a user with low vision on a keyboard can still use, then the one with fewer distinct values.

# Steps

FLOW: TOKENS → STRUCTURE → STYLE → STATES → VERIFY ↺ STYLE

TOKENS — Write the token block first with `references/spacing-type-scale-radius-and-shadow-token-values.md` and `references/light-and-dark-colour-roles-and-contrast-ratios.md`.
Done when every value a component needs is a token (a named CSS custom property). If you style before tokens exist, the page fills with one-off values that are hard to remove later.

STRUCTURE — Write the HTML with landmarks, headings, labels, and native controls before you style it.
Done when, with CSS turned off, the page reads in order and every control works. If you add semantics after styling, you rewrite styled `div`s.

STYLE — Style components with tokens only.
Done when no colour, size, or spacing value appears outside the token block, except values marked with a comment.

STATES — Add hover, focus, active, disabled, selected, empty, loading, and error states with `references/data-states-long-text-tabs-and-motion-rules.md`.
Done when every interactive element shows each state that applies, and every data view has its empty and error state. If you leave this for later, the first empty table ships as a bare dash.

VERIFY — Run every check in `# Validation` in a real browser, and return to STYLE for each failure.
Done when one full run passes every check in both themes.

# References

| Situation                                                        | File                                                              |
| ---------------------------------------------------------------- | ----------------------------------------------------------------- |
| Choosing spacing, type sizes, line length, radii, or shadows     | `references/spacing-type-scale-radius-and-shadow-token-values.md` |
| Choosing colour roles, a dark theme, or contrast                 | `references/light-and-dark-colour-roles-and-contrast-ratios.md`   |
| Building empty or error states, long text, tabs, or an animation | `references/data-states-long-text-tabs-and-motion-rules.md`       |

# Reasoning Principles

SPACING_TYPE_COLOUR_RADIUS_MOTION_AS_CSS_VARIABLES_FIRST — Tokens give every component the same small set of values.
Wrong: type values straight into rules. One card gets 14px padding and the next 15px.
Check: no component rule existed before the token block.

BUTTON_ACTS_A_NAVIGATES_TABLE_HOLDS_TABULAR_DATA — Native elements bring keyboard access and screen-reader roles; keep headings in order too.
Wrong: build a clickable `div`. Keyboard users cannot reach it.
Check: no `div` or `span` has a click handler, and no heading level is skipped.

HEADER_NAV_MAIN_FOOTER_LANDMARKS_UNDER_ONE_H1 — Screen-reader users move through a page by landmarks and headings.
Wrong: leave them out. The user must listen from top to bottom to find the content.
Check: the page has one `h1`, and all content sits inside a landmark.

EVERY_CONTROL_NAMED_PLACEHOLDER_IS_NOT_A_LABEL — Use `label`, `aria-label`, or visible text on inputs, selects, and icon-only buttons.
Wrong: use the placeholder as the label. It disappears when the user types.
Check: the accessibility tree shows a name on every control.

FOCUS_VISIBLE_2PX_OUTLINE_2PX_OFFSET_3_TO_1_CONTRAST — Style `:focus-visible`; sticky headers must not cover the focused element.
Wrong: set `outline: none` with no replacement. Keyboard users lose their place on every key press.
Check: a Tab walk shows the ring on every control.

HIT_TARGET_MIN_24PX_AND_44PX_ON_TOUCH — Grow the hit area with padding when the visible icon must stay small.
Wrong: leave small icons and table links at their drawn size. Users miss them or hit the wrong one.
Check: no clickable target is under 24 by 24 px, or under 44 by 44 px on touch screens.

STATE_COLOUR_PAIRED_WITH_WORD_ICON_OR_PATTERN — This covers pass, fail, and warning; about one man in twelve cannot tell red from green.
Wrong: show pass and fail by colour alone. Those readers, and grey printouts, cannot tell them apart.
Check: every state is still readable in greyscale.

SAME_PADDING_FOR_EVERY_ROW_CARD_BUTTON_OF_A_KIND — A special table needs a named variant.
Wrong: put a dense table next to a roomy one. The page looks assembled from parts.
Check: each kind of element has one padding across the page.

OFFLINE_OR_EXPORTED_PAGE_INLINES_FONTS_SCRIPTS_IMAGES — A report opened from disk or a CI artifact may have no network.
Wrong: link a CDN font or script. The page renders broken.
Check: with the network off, the page looks the same.

# Output Shape

LIGHT_TOKENS_IN_ROOT_DARK_IN_TWO_OVERRIDE_BLOCKS — The two are `[data-theme="dark"]` and `prefers-color-scheme: dark`.
Wrong: spread tokens across files. A theme change misses some of them.
Check: a search finds token definitions in these three blocks only.

CSS_ORDER_TOKENS_BASE_LAYOUT_COMPONENTS_UTILITIES — Later, more specific rules then win without tricks.
Wrong: place a component rule before the base rules. It is overridden silently, and the fix becomes `!important`.
Check: the stylesheet follows this order and holds no `!important` that repairs it.

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used, here and in the reference files read.
TOKENS_CHECK — Run a search of the stylesheet for px, hex, and rgb values outside the token block, and confirm each one carries a comment.
CONTRAST_CHECK — Run an automated accessibility scan such as axe on each view in both themes, and confirm it reports no contrast violation.
KEYBOARD_CHECK — Verify every action works with Tab, Shift+Tab, Enter, Space, arrows, and Escape.
RESPONSIVE_CHECK — Verify each view at 375, 768, 1280, and 1920 px wide shows no horizontal scroll outside tables and no overlapping text.
CONSOLE_CHECK — Confirm the browser console shows no error or warning on any view.
