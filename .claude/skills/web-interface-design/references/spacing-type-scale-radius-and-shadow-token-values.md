# Spacing, type scale, radius, and shadow token values

SPACING_ONLY_4_8_12_16_24_32_48_64_PX — Use them for padding, margin, and gap; a data-dense page stays within 4 to 32 px.
Wrong: pick a value between two steps. Uneven gaps are the most common reason a page looks untidy.
Check: every spacing token is one of these eight values.

GAP_INSIDE_GROUP_AT_MOST_HALF_THE_GAP_BETWEEN_GROUPS — For example, 8 px between a label and its field, and 24 px between fields.
Wrong: use equal gaps everywhere. The reader cannot tell which label belongs to which value.
Check: each group's inner gap is at most half its outer gap.

FONT_SIZES_ONLY_12_14_16_20_24_30_PX — They are about 1.2 apart, which keeps the heading order clear.
Wrong: pick sizes per component, such as 13, 15, and 17 px. They read as noise.
Check: the page uses at most these six sizes.

BODY_TEXT_MIN_14PX_NOTHING_UNDER_12_PHONE_INPUT_16 — Low-vision users and zoomed screenshots need this size.
Wrong: set a phone form input below 16 px. iOS zooms the whole page when the field gets focus.
Check: no text is under 12 px, and no body text is under 14 px.

LINE_HEIGHT_1_5_BODY_AND_1_2_TO_1_3_HEADINGS — Serif body text takes about 1.6.
Wrong: set body text at 1.2. Readers lose their line.
Check: body and heading tokens hold these values.

RUNNING_TEXT_MAX_WIDTH_80CH — Tables and code blocks are exempt.
Wrong: let running text span a wide screen. Readers lose their place on every return.
Check: at 1920 px wide, no paragraph is longer than 80 characters a line.

SYSTEM_FONT_STACK_MAX_TWO_FAMILIES — Use it, with a system monospace stack, for tools, reports, and offline pages.
Wrong: load a web font from a CDN. An offline report falls back to a font nobody planned.
Check: no `@font-face` or font link points at another host.
Cost: a less distinctive look, which a marketing page may not accept.

NUMERIC_COLUMN_TABULAR_NUMS_RIGHT_ALIGNED — Set `font-variant-numeric: tabular-nums`, so digits share one width.
Wrong: keep proportional digits. 111 and 888 differ in width, and a column cannot be compared at a glance.
Check: every numeric table column has both settings.

MAX_THREE_RADII_CHILD_NOT_LARGER_THAN_PARENT — Every rounded element picks from the three values.
Wrong: give a child a larger radius than its parent. A gap shows at the corners.
Check: the token block holds at most three radius values.

MAX_TWO_SHADOWS_RAISED_AND_OVERLAY_ELSE_BORDER — Most shadows barely show in the dark theme.
Wrong: give each component its own shadow. They read as noise.
Check: the token block holds at most two shadows.
