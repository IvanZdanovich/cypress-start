# axe CI gate, colour schemes, and Cypress press keys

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
