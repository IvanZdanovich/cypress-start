# Data states, long text, tabs, and motion rules

EMPTY_LOADING_ERROR_ONE_ITEM_AND_1000_ROWS_DESIGNED — This covers every list, table, and chart.
Wrong: design a table for ten rows only. It breaks at a thousand, and an empty one shows a bare dash.
Check: each data view was opened with zero items, one item, and the largest real data set.

FLEX_AND_GRID_CHILD_MIN_WIDTH_0_THEN_ELLIPSIS — Without it, such a child does not shrink below its content; put the full value in `title`.
Wrong: leave `min-width` at its default. One long file name pushes a column past the screen edge.
Check: a 200-character name causes no horizontal scroll.

TABS_ROLE_TABLIST_TAB_ARIA_SELECTED_CONTROLS_ARROW_KEYS — Arrow keys move between tabs.
Wrong: build tabs as plain buttons. Nobody hears which one is open, and Tab stops at every tab.
Check: the accessibility tree shows the roles, and one tab has `aria-selected="true"`.

ANIMATE_ONLY_TRANSFORM_AND_OPACITY_150_TO_250_MS — The browser animates these two without recomputing layout.
Wrong: write `transition: all`, or animate width, height, top, or left. The page stutters.
Check: every transition lists its properties, and each is one of the two.

MOVEMENT_OFF_UNDER_PREFERS_REDUCED_MOTION — Motion can make some users dizzy or ill; fades of 150 ms or less may stay.
Wrong: ignore the setting. Those users see slides and zooms they asked the system to stop.
Check: with reduced motion emulated, nothing slides or scales.
