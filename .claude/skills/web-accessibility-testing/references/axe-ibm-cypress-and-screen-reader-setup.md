# axe, IBM, Cypress, and screen-reader setup

PLACEHOLDER_ONLY_FIELD_IS_A_FAILURE_AXE_PASSES_IT — IBM Equal Access and HTML_CodeSniffer flag it; missing labels are on 51% of home pages.
Wrong: trust axe here. The hint vanishes on typing and no check says so.
Check: every field's name source was read.

CLICK_LISTENERS_ON_DIVS_BY_CDP_GETEVENTLISTENERS — Use `DOMDebugger.getEventListeners` with gray-box access; it works in Chromium only.
Wrong: check roles only. Controls that exist only for the mouse pass.
Check: each hit on a non-interactive element was judged.
Why: it found a clickable div checkbox, div button, and span tabs; axe and Lighthouse did not.

CYPRESS_SPACE_FOR_BUTTONS_ENTER_FOR_LINKS — Use `cy.press(SPACE)` and `cy.press(ENTER)` in Cypress 16.5.0.
Wrong: port Playwright checks literally. You get false reds and a missed hover check.
Check: hover and Escape checks are done by hand.
Why: `cy.press` has no Shift+Tab, and its Escape did not close a native `<dialog>`.

ENGINE_AND_RULE_VERSIONS_PINNED_AND_RECORDED — Record them beside each result, and upgrade by hand.
Wrong: leave them floating. Results change without any dependency change.
Check: every result names its engine version.
Why: Pa11y 10 bundles axe-core 4.13.0, not 4.14.1, and IBM Equal Access fetches its rules at run time.

IBM_EQUAL_ACCESS_AT_AUDIT_NOT_IN_CI — It finds more barriers, mostly tables, groups, and click handlers, but adds review items.
Wrong: gate CI on both. Review noise slows every build.
Check: CI gates on one engine.
Why: adding it to axe raised GOV.UK detection from 49 to 58 of 142 barriers. It also raised review items on 10 of 34 correct pages.
