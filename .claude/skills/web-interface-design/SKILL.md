---
name: web-interface-design
description: Use when designing, building, restyling, or reviewing a web page, dashboard, or HTML report — its layout, spacing, type, colour, light and dark themes, accessibility, keyboard use, and empty, loading, or error states. Not for testing a running app's usability; use web-ux-testing.
---

# Intent

Produce web pages that look like one system, read well in light and dark themes, and work by keyboard and screen reader.
When entries conflict or none applies, choose the option a user with low vision on a keyboard can still use, then the one with fewer distinct values.

# Steps

FLOW: TOKENS → STRUCTURE → STYLE → STATES → VERIFY ↺ STYLE

TOKENS — Write the token block first: spacing, type sizes, line-heights, radii, shadows, motion, and colour roles for light and dark.
Done when every value a component needs is a token. If you style before tokens exist, the page fills with one-off values that are hard to remove later.

STRUCTURE — Write the HTML with landmarks, headings, labels, and native controls before styling it.
Done when the page works and makes sense with CSS turned off. If you add semantics after styling, you rewrite styled `div`s.

STYLE — Style components using tokens only.
Done when no colour, size, or spacing value appears outside the token block, except values marked with a comment.

STATES — Add hover, focus, active, disabled, selected, empty, loading, and error states.
Done when every interactive element shows each state that applies and every data view has its empty and error state.

VERIFY — Run every check in `# Validation` in a real browser, and return to STYLE for each failure.
Done when one full run passes every check in both themes.

# Reasoning Principles

DEFINE_TOKENS_BEFORE_STYLES — Define spacing, type, colour, radius, and motion as CSS custom properties before writing any component style.
Tokens give every component the same small set of values. If you type values straight into rules, one card gets 14px padding and the next 15px, and the page stops looking designed. The cost is a token lookup for every value, and a rare one-off value still needs a comment.

USE_4PX_SPACING_SCALE — Use only the spacing steps 4, 8, 12, 16, 24, 32, 48, and 64 px for padding, margin, and gap.
A fixed scale keeps gaps even, and a data-dense page, such as a dashboard, stays within 4 to 32 px. If you pick spacing off the scale, the page looks uneven, which is the most common reason it does. The cost is that a value between steps must round to the nearer step.

SPACE_GROUPS_BY_PROXIMITY — Space items inside a group at most half the gap that separates groups.
Closer items read as one group, such as 8 px between a label and its field and 24 px between fields. If you use equal gaps everywhere, the reader cannot tell which label belongs to which value. The cost is more vertical space.

USE_ONE_TYPE_SCALE — Use one type scale of at most six sizes, about 1.2 apart: 12, 14, 16, 20, 24, and 30 px.
One scale keeps the heading order clear at a glance. If you pick sizes per component, such as 13, 15, and 17 px, they read as noise. The cost is that a size outside the scale must replace one inside it.

KEEP_TEXT_READABLE — Keep body text at 14 px or more, with no text below 12 px.
Low-vision users and zoomed screenshots need text of this size. If you set a phone form input below 16 px, iOS zooms the whole page when the field gets focus. The cost is less text per screen.

SET_LINE_HEIGHT_BY_ROLE — Set line-height 1.5 on body text and 1.2 to 1.3 on headings.
Body text needs room between lines, and headings need lines held together; serif body text takes about 1.6. If you set body text at 1.2, readers lose their line, and headings at 1.5 fall apart. Following this costs nothing.

LIMIT_LINE_LENGTH — Limit running text to 80 characters a line with `max-width: 80ch`.
Short lines let the eye find the next line; tables and code blocks are exempt. If you let running text span a wide screen, readers lose their place on every return. The cost is empty space beside the text on wide screens.

USE_SYSTEM_FONT_STACK — Use the system font stack and a system monospace stack for tools, reports, and pages that must open offline.
System fonts are always present, so the page renders as planned offline and in exported files; use at most two families. If you load a web font from a CDN, an offline report falls back to an unplanned font. The cost is a less distinctive look, which a marketing page may not accept.

SET_TABULAR_NUMBERS — Set `font-variant-numeric: tabular-nums` and right alignment on numeric table columns.
Tabular digits share one width, so right-aligned values line up by place. If you keep proportional digits, 111 and 888 differ in width, and a column cannot be compared at a glance. Following this costs nothing.

NAME_COLOURS_BY_ROLE — Name colour tokens by role, such as `--surface`, `--text-muted`, `--danger`, never by hue, such as `--red`.
A theme swaps the values behind role names and keeps the names. If you name a token by hue, such as `--grey-200` used as a border, the dark theme shows the wrong grey there. The cost is a second layer of names over the palette.

MEET_WCAG_AA_CONTRAST — Meet WCAG 2.2 AA contrast: 4.5:1 for text, 3:1 for large text, icons, borders of inputs, and focus rings.
Automated tools such as axe test these ratios, so a page that passes can prove it in both themes. If you check contrast in one theme only, text in the other theme can become unreadable unnoticed. The cost is a contrast check for every text and surface pair.

ADD_NON_COLOUR_CUE — Add a word, icon, or pattern to every state shown by colour, such as pass, fail, or warning.
About one man in twelve cannot tell red from green, and a grey printout loses colour entirely. If you show pass and fail by colour alone, those readers cannot tell them apart. The cost is a little more space per badge.

SUPPORT_BOTH_THEMES — Support light and dark themes from one token set, following `prefers-color-scheme` unless the user picked a theme.
Store the user's pick in `localStorage`, set it on `<html>` before first paint, and set `color-scheme` so native controls and scrollbars follow. If you apply the theme after paint, the page flashes light on every load. The cost is a small inline script in the page head.

BUILD_DARK_THEME_DELIBERATELY — Build the dark theme as its own palette, not as inverted light colours.
A dark grey from #121212 to #1c1f24 is easier on the eyes than pure black. Show depth with lighter surfaces and lower the saturation of accents. If you invert the light colours, accents glare and shadows vanish. The cost is a second palette to check for contrast.

KEEP_RADII_FEW — Keep at most three radius values, and give a nested element a radius no larger than its parent.
A small set of radii keeps corners consistent. If you give a child a larger radius than its parent, a gap shows at the corners. The cost is that every rounded element must pick from three values.

USE_SEMANTIC_HTML — Use the element that matches the job: `button` for actions, `a` for navigation, `table` for tabular data, headings in order.
Native elements bring keyboard access and screen-reader roles with them. If you build a clickable `div`, keyboard users cannot reach it, and a skipped heading level breaks screen reader navigation. The cost is resetting native styles.

WRAP_AREAS_IN_LANDMARKS — Wrap the main areas of the page in `header`, `nav`, `main`, and `footer` landmarks under a single `h1`.
Screen reader users move through a page by landmarks and headings. If you leave the landmarks out, they must listen to the page from top to bottom to find the content. Following this costs nothing.

BUILD_ARIA_TABS — Build tabs with `role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls`, and arrow-key movement between tabs.
The pattern tells a screen reader which tab is open and lets arrow keys move between tabs. If you build tabs as plain buttons, nobody hears which one is open, and Tab users step through every tab. The cost is a small key handler.

GIVE_EVERY_CONTROL_A_NAME — Give every input, select, and icon-only button an accessible name with `label`, `aria-label`, or visible text.
An accessible name tells screen reader users what each control does. If you use a placeholder as the label, it disappears when the user types, and many screen readers skip it. The cost is visible label text or one attribute per control.

SHOW_FOCUS_VISIBLY — Show focus with `:focus-visible` and a 2 px outline offset by 2 px, in a colour with 3:1 contrast.
A visible focus ring shows keyboard users where they are; sticky headers must not cover the focused element. If you set `outline: none` with no replacement, keyboard users lose their place on every key press. The cost is a ring that some designs find intrusive.

SIZE_HIT_TARGETS — Size every clickable target at least 24 by 24 px, and 44 by 44 px on touch screens.
Larger targets are hit at the first try; grow the hit area with padding when the visible icon must stay small. If you leave small icons and table links at their drawn size, users miss them or hit the wrong one. The cost is extra padding around small controls.

ANIMATE_TRANSFORM_AND_OPACITY — Animate only `transform` and `opacity`, for 150 to 250 ms, and list the animated properties.
The browser animates these two properties without recomputing layout. If you write `transition: all` or animate width, height, top, or left, the page stutters and unrelated properties move. The cost is building some effects differently.

TURN_OFF_MOTION_WHEN_REDUCED — Turn off movement under `prefers-reduced-motion: reduce`.
Motion can make some users dizzy or ill, and fades of 150 ms or less move no content. If you ignore the setting, those users see slides and zooms they asked the system to stop. The cost is a second set of transition rules.

DESIGN_EVERY_DATA_STATE — Design the empty, loading, error, single-item, and very long states of every list, table, and chart.
Real data ranges from nothing to thousands of rows. If you design a table for ten rows only, it breaks with zero or a thousand, and an empty table shows a bare dash. The cost is more design work per component.

SET_MIN_WIDTH_ZERO — Set `min-width: 0` on flex and grid children that hold long text, then truncate with an ellipsis and a full-text `title`.
Flex and grid children do not shrink below their content unless allowed. If you leave `min-width` at its default, one long file name pushes a column past the screen edge. The cost is truncated text that needs the full value in a `title`.

KEEP_DENSITY_CONSISTENT — Keep one density for one kind of element across the page: every table row, card, and button of a kind gets the same padding.
One padding per kind of element makes the page read as one system. If you put a dense table next to a roomy one, the page looks assembled from parts. The cost is that a special table needs a named variant.

USE_TWO_SHADOWS_AT_MOST — Use at most two shadows, one for raised surfaces and one for overlays, and a border for everything else.
Two shadows are enough to show raised surfaces and overlays, and borders do the rest. If you give each component its own shadow, they read as noise, and most barely show in the dark theme. The cost is fewer ways to show depth.

KEEP_PAGES_SELF_CONTAINED — Keep exported or offline pages free of external fonts, scripts, and images, inlining what they need.
A report opened from disk or a CI artifact may have no network, or a blocked one. If you link external fonts, scripts, or images, such a page renders broken. The cost is a larger file.

# Output Shape

PUT_TOKENS_IN_ROOT — Put the light tokens in `:root` and the dark overrides in one `[data-theme="dark"]` block plus one `prefers-color-scheme: dark` block.
One place for all tokens lets you check and swap them as a set. If you spread tokens across files, a theme change misses some of them. Following this costs nothing.

ORDER_CSS_BY_LAYER — Order the stylesheet as tokens, base elements, layout, components, then utilities.
This order lets later, more specific rules win without tricks. If you place a component rule before base rules, it is overridden silently, and the fix becomes `!important`. Following this costs nothing.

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
TURN_OFF_MOTION_WHEN_REDUCED_CHECK — Verify with reduced motion emulated that nothing slides or scales.
CONSOLE_CHECK — Confirm the browser console shows no error or warning on any view.
