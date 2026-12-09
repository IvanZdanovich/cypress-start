# WCAG 2.2 AA criteria by check type

Which check can settle each A and AA success criterion, measured on a five-page fixture with 55 seeded failures and 34
correct twins, and on the GOV.UK accessibility tool audit. The last column says what found the seeded case; a dash means
it was not seeded.

Check types: A is a rules engine such as axe-core; S is a scripted browser check; M is manual judgement; SR is a manual
screen-reader pass. Access: BB is black-box (rendered page, accessibility tree, keyboard, zoom); GB is gray-box (DOM,
shipped CSS and JavaScript, design tokens, test accounts).

Never mark a criterion passed when only the A column ran.

| SC (A/AA)                                              | check                                                                                                 | access               | measured                                                         |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------- |
| 1.1.1 Non-text content                                 | A for missing alt; M for alt quality; S heuristic for generic alt                                     | BB                   | missing alt: all engines; generic or decorative alt: probes only |
| 1.2.1–1.2.5 Media alternatives                         | M (captions, transcripts, description quality)                                                        | BB                   | not seeded                                                       |
| 1.3.1 Info and relationships                           | A for lists, labels and tables (IBM); S for visual headings and radio groups; M for reading structure | BB                   | tables and radio groups: IBM + probes                            |
| 1.3.2 Meaningful sequence                              | M; S for tab vs DOM order                                                                             | BB                   | —                                                                |
| 1.3.3 Sensory characteristics                          | M                                                                                                     | BB                   | —                                                                |
| 1.3.4 Orientation                                      | S (rotate viewport)                                                                                   | BB                   | not seeded                                                       |
| 1.3.5 Identify input purpose                           | S (personal fields without `autocomplete`); A only for invalid values                                 | BB                   | probes; 4 unseeded fields also found                             |
| 1.4.1 Use of colour                                    | S (links vs text); M                                                                                  | BB                   | axe passed an indistinguishable link                             |
| 1.4.2 Audio control                                    | M                                                                                                     | BB                   | —                                                                |
| 1.4.3 Contrast (minimum)                               | A in each colour scheme; S for hover and focus states; M over images                                  | BB, GB for tokens    | hover: probes only; dark: needs the scheme pinned                |
| 1.4.4 Resize text                                      | A (viewport meta); S at 200%                                                                          | BB                   | zoom blocking: axe                                               |
| 1.4.5 Images of text                                   | M                                                                                                     | BB                   | —                                                                |
| 1.4.10 Reflow                                          | S at 320 CSS px                                                                                       | BB                   | probes only                                                      |
| 1.4.11 Non-text contrast                               | S (borders, focus indicators); M (icons)                                                              | BB                   | probes only                                                      |
| 1.4.12 Text spacing                                    | S (override + clipping)                                                                               | BB                   | probes only                                                      |
| 1.4.13 Content on hover or focus                       | S + M                                                                                                 | BB                   | not seeded                                                       |
| 2.1.1 Keyboard                                         | S (walk; click listeners on non-interactive elements); M for custom widgets                           | BB; GB for listeners | IBM + probes                                                     |
| 2.1.2 No keyboard trap                                 | S                                                                                                     | BB                   | probes only                                                      |
| 2.1.4 Character key shortcuts                          | M                                                                                                     | BB                   | —                                                                |
| 2.2.1 Timing adjustable                                | S (messages that vanish); M                                                                           | BB                   | probes only                                                      |
| 2.2.2 Pause, stop, hide                                | S (reduced motion, running animations); M                                                             | BB                   | probes only                                                      |
| 2.3.1 Three flashes                                    | M (or a flash analyser)                                                                               | BB                   | —                                                                |
| 2.4.1 Bypass blocks                                    | A (best-practice); S (skip-link target)                                                               | BB                   | probes, HTML_CodeSniffer                                         |
| 2.4.2 Page titled                                      | A for presence; S for title change on route; M for quality                                            | BB                   | probes                                                           |
| 2.4.3 Focus order                                      | S (dialogs, route changes, positive tabindex)                                                         | BB                   | probes only for dialogs and routes                               |
| 2.4.4 Link purpose (in context)                        | A for empty links; S heuristic for generic text; M                                                    | BB                   | —                                                                |
| 2.4.5 Multiple ways                                    | M                                                                                                     | BB                   | —                                                                |
| 2.4.6 Headings and labels                              | M                                                                                                     | BB                   | —                                                                |
| 2.4.7 Focus visible                                    | S                                                                                                     | BB                   | probes only                                                      |
| 2.4.11 Focus not obscured (minimum)                    | S at real viewport sizes                                                                              | BB                   | probes only, after re-seeding                                    |
| 2.5.1 Pointer gestures / 2.5.2 Pointer cancellation    | M                                                                                                     | BB                   | —                                                                |
| 2.5.3 Label in name                                    | A (`label-content-name-mismatch`, review)                                                             | BB                   | —                                                                |
| 2.5.4 Motion actuation                                 | M                                                                                                     | BB                   | —                                                                |
| 2.5.7 Dragging movements                               | S flags draggable; M confirms an alternative                                                          | BB                   | IBM review, probes review                                        |
| 2.5.8 Target size (minimum)                            | A (axe only with `wcag22aa` or the rule enabled); S                                                   | BB                   | axe (tagged), IBM, probes                                        |
| 3.1.1 Language of page                                 | A                                                                                                     | BB                   | all engines                                                      |
| 3.1.2 Language of parts                                | S heuristic; M                                                                                        | BB                   | probes only                                                      |
| 3.2.1 / 3.2.2 On focus, on input                       | S + M                                                                                                 | BB                   | —                                                                |
| 3.2.3 / 3.2.4 Consistent navigation and identification | M across pages                                                                                        | BB                   | —                                                                |
| 3.2.6 Consistent help                                  | M across pages                                                                                        | BB                   | —                                                                |
| 3.3.1 Error identification                             | S (submit empty; errors bound and `aria-invalid`)                                                     | BB                   | probes only                                                      |
| 3.3.2 Labels or instructions                           | A for missing labels; S for required-by-colour and placeholder-only                                   | BB                   | —                                                                |
| 3.3.3 Error suggestion / 3.3.4 Error prevention        | M                                                                                                     | BB, GB accounts      | —                                                                |
| 3.3.7 Redundant entry                                  | M on multi-step flows                                                                                 | GB accounts          | —                                                                |
| 3.3.8 Accessible authentication                        | S (paste blocked, copy-and-type codes); M                                                             | BB                   | probes only                                                      |
| 4.1.2 Name, role, value                                | A for names and roles; S for state (`aria-expanded`); SR for widgets                                  | BB                   | —                                                                |
| 4.1.3 Status messages                                  | S (new text outside live regions); SR                                                                 | BB                   | probes only                                                      |

## Scripted checks, in order

1. Keyboard walk: order, visible focus with 3:1 contrast, obscuring under sticky content, traps.
2. Each dialog: focus moves in, stays in, Escape closes it, focus returns.
3. Route changes: title and focus.
4. Actions: new text inside a live region, messages that vanish, `aria-expanded`.
5. Forms submitted empty: errors bound with `aria-describedby`, `aria-invalid`, summary announced, required fields,
   `autocomplete`, paste allowed.
6. Reflow at 320 CSS px, text-spacing override, 200% zoom, reduced motion.
7. Hover and focus contrast.
8. Target size at 24 by 24 CSS px with the spacing exception.
9. Gray-box only: click listeners on non-interactive elements through CDP, token contrast per theme, authenticated
   journeys for 3.3.7 and 3.3.8.

## What checks cannot settle, and what does

| what checks cannot settle                                                 | covered instead by                                     |
| ------------------------------------------------------------------------- | ------------------------------------------------------ |
| Whether alt text, link text, headings and labels make sense               | manual review; generic-text heuristics only shortlist  |
| What a screen reader announces, and when (live regions, dialogs, widgets) | manual screen-reader pass (NVDA, VoiceOver)            |
| Captions, audio description, transcripts                                  | manual review of the media                             |
| Reading order and meaning across a page                                   | manual review with styles off and with a screen reader |
| Consistency across pages (3.2.3, 3.2.4, 3.2.6)                            | manual comparison of the sampled templates             |
| Cognitive load, plain language, error suggestions                         | user testing with disabled people; content review      |
| Whether real users can complete key journeys                              | user testing with disabled people                      |
| Drag alternatives (2.5.7), gestures (2.5.1)                               | manual check that an alternative exists and works      |
