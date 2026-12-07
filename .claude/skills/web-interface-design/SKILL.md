---
name: web-interface-design
description: Use when designing, building, restyling, or reviewing a web page, dashboard, or HTML report — its layout, spacing, type, colour, light and dark themes, accessibility, keyboard use, and empty, loading, or error states.
---

# Intent

Produce web pages that look like one system, read well in light and dark themes, and work by keyboard and screen reader.
When entries conflict or none applies, choose the option a user with low vision on a keyboard can still use, then the one with fewer distinct values.

# Reasoning Principles

DEFINE_TOKENS_BEFORE_STYLES — Define spacing, type, colour, radius, and motion as CSS custom properties before writing any component style.
A value typed straight into a rule drifts: one card gets 14px padding, the next 15px, and the page stops looking designed. The cost is a token lookup for every value, and a rare one-off value still needs a comment.

USE_4PX_SPACING_SCALE — Use only the spacing steps 4, 8, 12, 16, 24, 32, 48, and 64 px for padding, margin, and gap.
Spacing off the scale is the most common reason a page looks uneven. A data-dense page, such as a dashboard, stays within 4 to 32 px. The cost is that a value between steps must round to the nearer step.

GROUP_BY_PROXIMITY — Space items inside a group at most half the gap that separates groups.
Equal gaps everywhere hide which label belongs to which value. Example: 8 px between a label and its field, 24 px between fields. The cost is more vertical space.

USE_ONE_TYPE_SCALE — Use one type scale of at most six sizes, about 1.2 apart: 12, 14, 16, 20, 24, and 30 px.
Sizes picked per component, such as 13, 15, and 17 px, read as noise and blur the heading order. The cost is that a size outside the scale must replace one inside it.

KEEP_TEXT_READABLE — Keep body text at 14 px or more, with no text below 12 px.
Smaller text fails low-vision users and zoomed screenshots. A form input on a phone needs 16 px or more, or iOS zooms the page on focus.

SET_LINE_HEIGHT_BY_ROLE — Set line-height 1.5 on body text and 1.2 to 1.3 on headings.
Body text at 1.2 is hard to follow from line to line. Headings at 1.5 fall apart into separate lines. Serif body text takes a little more, about 1.6.

LIMIT_LINE_LENGTH — Limit running text to 80 characters a line with `max-width: 80ch`.
Long lines make the eye lose its place on the return. Tables and code blocks are exempt.

USE_SYSTEM_FONT_STACK — Use the system font stack and a system monospace stack for tools, reports, and pages that must open offline.
A web font from a CDN fails offline and in an exported file, and the page falls back to an unplanned font. Use at most two families. The cost is a less distinctive look, which a marketing page may not accept.

ALIGN_NUMBERS_IN_COLUMNS — Set `font-variant-numeric: tabular-nums` and right alignment on numeric table columns.
Proportional digits make 111 and 888 different widths, so a column of numbers cannot be compared at a glance.

NAME_COLOURS_BY_ROLE — Name colour tokens by role, such as `--surface`, `--text-muted`, `--danger`, never by hue, such as `--red`.
A theme swaps values, not names. A token named `--grey-200` used as a border breaks the dark theme, because grey 200 is wrong there. The cost is a second layer of names over the palette.

MEET_WCAG_AA_CONTRAST — Meet WCAG 2.2 AA contrast: 4.5:1 for text, 3:1 for large text, icons, borders of inputs, and focus rings.
These are the ratios that automated tools such as axe test, so a page that passes can prove it. Check every text and surface pair in both themes.

ADD_NON_COLOUR_CUE — Add a word, icon, or pattern to every state shown by colour, such as pass, fail, or warning.
About one man in twelve cannot tell red from green, and a grey printout loses the colour entirely. The cost is a little more space per badge.

SUPPORT_BOTH_THEMES — Support light and dark themes from one token set, following `prefers-color-scheme` unless the user picked a theme.
Store the user's pick in `localStorage`, set it on `<html>` before first paint, and set `color-scheme` so native controls and scrollbars follow. Setting it after paint makes the page flash light on load.

BUILD_DARK_THEME_DELIBERATELY — Build the dark theme as its own palette, not as inverted light colours.
Use a dark grey such as #121212 to #1c1f24, not pure black, show depth with lighter surfaces instead of shadows, and lower the saturation of accents. Inverted colours give glaring accents and invisible shadows. The cost is a second palette to check for contrast.

KEEP_RADII_FEW — Keep at most three radius values, and give a nested element a radius no larger than its parent.
A child with a larger radius than its parent shows a gap at the corners. The cost is that every rounded element must pick from three values.

USE_SEMANTIC_HTML — Use the element that matches the job: `button` for actions, `a` for navigation, `table` for tabular data, headings in order.
A clickable `div` has no keyboard access and no role for a screen reader. A skipped heading level breaks screen reader navigation. The cost is resetting native styles.

WRAP_AREAS_IN_LANDMARKS — Wrap the main areas of the page in `header`, `nav`, `main`, and `footer` landmarks under a single `h1`.
Screen reader users jump between landmarks and headings, and without them they must read the page top to bottom.

FOLLOW_ARIA_TABS_PATTERN — Build tabs with `role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls`, and arrow-key movement between tabs.
Tabs built as plain buttons do not say which one is open, and Tab-key users must step through every tab. The cost is a small key handler.

LABEL_EVERY_CONTROL — Give every input, select, and icon-only button an accessible name with `label`, `aria-label`, or visible text.
A placeholder is not a label: it disappears when the user types and many screen readers skip it.

SHOW_FOCUS_VISIBLY — Show focus with `:focus-visible` and a 2 px outline offset by 2 px, in a colour with 3:1 contrast.
`outline: none` with no replacement leaves keyboard users unable to see where they are. Sticky headers must not cover the focused element.

SIZE_HIT_TARGETS — Size every clickable target at least 24 by 24 px, and 44 by 44 px on touch screens.
Small icons and table links are missed or hit wrongly. Grow the hit area with padding when the visible icon must stay small.

ANIMATE_TRANSFORM_AND_OPACITY — Animate only `transform` and `opacity`, for 150 to 250 ms, and list the animated properties.
`transition: all` and changing width, height, top, or left make the page stutter and move unrelated properties. The cost is building some effects differently.

RESPECT_REDUCED_MOTION — Turn off movement under `prefers-reduced-motion: reduce`.
Motion can make some users dizzy or ill. Keep fades of 150 ms or less, which do not move content.

DESIGN_EVERY_DATA_STATE — Design the empty, loading, error, single-item, and very long states of every list, table, and chart.
A table designed only for ten rows breaks with zero or a thousand. An empty state must say why it is empty and what fills it, not show a bare dash. The cost is more design work per component.

ALLOW_TEXT_TO_SHRINK — Set `min-width: 0` on flex and grid children that hold long text, then truncate with an ellipsis and a full-text `title`.
Without it, one long file name pushes a column past the screen edge.

KEEP_DENSITY_CONSISTENT — Keep one density for one kind of element across the page: every table row, card, and button of a kind gets the same padding.
A dense table next to a roomy one makes the page look assembled from parts. The cost is that a special table needs a named variant.

LAYER_WITH_ONE_SHADOW_SCALE — Use at most two shadows, one for raised surfaces and one for overlays, and a border for everything else.
A different shadow per component reads as noise, and shadows barely show in the dark theme.

KEEP_PAGES_SELF_CONTAINED — Keep exported or offline pages free of external fonts, scripts, and images, inlining what they need.
A report opened from disk or a CI artifact has no network or a blocked one, and it renders broken. The cost is a larger file.

# Method

FLOW: TOKENS → STRUCTURE → STYLE → STATES → VERIFY ↺ STYLE

TOKENS — Write the token block first: spacing, type sizes, line-heights, radii, shadows, motion, and colour roles for light and dark.
Done when every value a component needs is a token. Styling before tokens exist fills the page with one-off values that are hard to remove later.

STRUCTURE — Write the HTML with landmarks, headings, labels, and native controls before styling it.
Done when the page works and makes sense with CSS turned off. Adding semantics after styling means rewriting styled `div`s.

STYLE — Style components using tokens only.
Done when no colour, size, or spacing value appears outside the token block, except values marked with a comment.

STATES — Add hover, focus, active, disabled, selected, empty, loading, and error states.
Done when every interactive element shows each state that applies and every data view has its empty and error state.

VERIFY — Run every check in `# Validation` in a real browser, and return to STYLE for each failure.
Done when one full run passes every check in both themes.

# Output Shape

PUT_TOKENS_IN_ROOT — Put the light tokens in `:root` and the dark overrides in one `[data-theme="dark"]` block plus one `prefers-color-scheme: dark` block.
Tokens spread across files cannot be checked or swapped as a set.

ORDER_CSS_BY_LAYER — Order the stylesheet as tokens, base elements, layout, components, then utilities.
A component rule placed before base rules is overridden silently, and the fix becomes `!important`.

# Validation

TOKENS_CHECK — Run a search of the stylesheet for px, hex, and rgb values outside the token block, and confirm each one carries a comment.
USE_4PX_SPACING_SCALE_CHECK — Confirm every spacing token is one of 4, 8, 12, 16, 24, 32, 48, or 64 px.
USE_ONE_TYPE_SCALE_CHECK — Confirm the page uses at most six font sizes and none is below 12 px.
MEET_WCAG_AA_CONTRAST_CHECK — Run an automated accessibility scan such as axe on each view in both themes, and confirm it reports no contrast violation.
SUPPORT_BOTH_THEMES_CHECK — Verify a reload in the dark theme shows no light flash and that native controls are dark.
KEYBOARD_CHECK — Verify every action can be reached and used with Tab, Shift+Tab, Enter, Space, arrows, and Escape, with focus always visible.
SCREEN_READER_CHECK — Verify the accessibility tree shows one `h1`, ordered headings, landmarks, tab roles with `aria-selected`, and a name on every control.
RESPONSIVE_CHECK — Verify each view at 375, 768, 1280, and 1920 px wide shows no horizontal scroll outside tables and no overlapping text.
DESIGN_EVERY_DATA_STATE_CHECK — Verify each list, table, and chart with zero items, one item, and the largest real data set.
RESPECT_REDUCED_MOTION_CHECK — Verify with reduced motion emulated that nothing slides or scales.
CONSOLE_CHECK — Confirm the browser console shows no error or warning on any view.
