# Light and dark colour roles and contrast ratios

COLOUR_TOKEN_NAMED_BY_ROLE_NEVER_BY_HUE — Write `--surface`, `--text-muted`, or `--danger`; a theme swaps the values and keeps the names.
Wrong: use `--grey-200` as a border. The dark theme shows the wrong grey there.
Check: no colour token name holds a hue.

CONTRAST_4_5_TEXT_3_LARGE_TEXT_ICONS_INPUT_BORDERS_FOCUS — These are the WCAG 2.2 AA ratios.
Wrong: check one theme only. Text in the other theme can be unreadable, and nobody notices.
Check: every text and surface pair meets its ratio in both themes.

THEME_FOLLOWS_PREFERS_COLOR_SCHEME_UNLESS_USER_PICKED — Both themes come from one token set, and the user's pick is stored in `localStorage`.
Wrong: ignore the system setting. Users of a dark system open a bright page.
Check: with no stored pick, the page follows the system; with one, it follows the pick.

STORED_THEME_SET_ON_HTML_BEFORE_FIRST_PAINT — Use a small inline script in the page head, and set `color-scheme` for native controls and scrollbars.
Wrong: apply the theme after paint. The page flashes light on every load.
Check: a reload in the dark theme shows no flash, and native controls are dark.

DARK_THEME_OWN_PALETTE_121212_TO_1C1F24_NOT_INVERTED — Show depth with lighter surfaces, and lower the saturation of accents.
Wrong: invert the light colours. Accents glare, and shadows vanish.
Check: the dark block sets its own surface, text, and accent values.
