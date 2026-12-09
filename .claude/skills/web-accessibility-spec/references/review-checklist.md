# Accessibility review checklist for UI changes

Each line is a WCAG 2.2 AA requirement that engines miss or that agent-written UI breaks most often.

- A native element is used where one exists; ARIA only adds a missing state or role.
- Every control has a visible label and a matching accessible name; icon buttons have names.
- Images have meaningful alt text, or `alt=""` when they are decoration.
- Headings are in order, and landmarks are present.
- The focus style comes from tokens, has 3:1 contrast, and is never removed.
- Dialogs use `<dialog>` with `showModal()` or the APG pattern; route changes set the title and move focus.
- Errors are bound with `aria-describedby`, invalid state is set, and status text goes into a live region present at load.
- Required fields use the `required` attribute and say so in the label, not by colour alone.
- Colours come from tokens that pass in each theme and state; text containers have no fixed heights; nothing wider than
  320 CSS px needs sideways scrolling.
- Animation stops under `prefers-reduced-motion`, with the override placed last.
- Targets are at least 24 by 24 CSS px, or spaced so a 24 px circle around each touches no other.
- Authentication fields allow paste and autofill; personal fields have `autocomplete`.
- The component's test queries by role and name, and it has an axe scan and a keyboard script.
