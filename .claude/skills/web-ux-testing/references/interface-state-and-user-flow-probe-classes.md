# Interface state and user flow probe classes

State and flow probes for a running web app, measured on a seeded shop with 40 UX defects and 12 correct twins. S marks
a scripted probe in the runner; J marks a judgement left to a walkthrough or review; U marks a user-testing question.

| class                                                                            | type | how the probe decides                                                                  | Playwright                                       | Cypress                                                   |
| -------------------------------------------------------------------------------- | ---- | -------------------------------------------------------------------------------------- | ------------------------------------------------ | --------------------------------------------------------- |
| feedback within 1 s on a slow action                                             | S    | an observer installed before the action sees a disabled button, `aria-busy`, busy text | MutationObserver logging to `page.on('console')` | observer through `cy.document()`, flag kept in the spec   |
| loading and error states                                                         | S    | content after 1 s needs a loading state; API stubbed to 500 needs an error after 5 s   | `page.route`                                     | `cy.intercept`; `uncaught:exception` ignored in that test |
| offline write                                                                    | S    | network failed for writes; a status or alert must change                               | `context.setOffline(true)`                       | `forceNetworkError` (leaves `navigator.onLine` true)      |
| double submit                                                                    | S    | two clicks 300 ms apart; count the POSTs                                               | `page.mouse.click` twice                         | two native `element.click()` calls in one `.then`         |
| input kept after an error                                                        | S    | submit an invalid value; entered values must stay                                      | fill, submit, read values                        | same                                                      |
| back and refresh in a multi-step flow                                            | S    | the page's own Back link and a reload keep answers                                     | click the link; `page.reload()`                  | click the link; `cy.reload()`                             |
| deep link to a later step                                                        | S    | a fresh session opening the step sees a heading or a redirect, not a blank page        | new context                                      | `cy.clearCookies()` then `cy.visit`                       |
| empty state                                                                      | S    | empty the list through the UI; a message and a way on must appear                      | UI actions                                       | UI actions                                                |
| destructive action                                                               | S    | a confirm dialog, a typed confirmation, or an undo control must follow                 | `page.on('dialog')`                              | `cy.on('window:confirm')`                                 |
| vanishing message, dead control, unsaved changes                                 | S    | message present 5 s later; a control changes something; leaving warns                  | timers, `beforeunload` dialog                    | `cy.clock`, `cy.on('window:confirm')`                     |
| current-page marking, label and price consistency                                | S    | compare the primary step action and prices across the journey                          | read each step                                   | read each step                                            |
| long content, large and singular counts                                          | S    | 390 px viewport; counts 0, 1, 2 and 10,000 stubbed                                     | `setViewportSize`, `page.route`                  | `cy.viewport`, `cy.intercept`                             |
| session timeout                                                                  | S    | a fake clock; a warning before the sign-out                                            | `page.clock.install()` before load               | `cy.clock()` before `cy.visit`, `cy.tick`                 |
| wording, jargon, defaults that nudge, guidance, cost shown late, choice overload | J    | —                                                                                      | —                                                | —                                                         |
| whether users understand and finish the task                                     | U    | five users per qualitative round, at least 20 for numbers                              | —                                                | —                                                         |

## Measured results

| approach                     | defects found of 40 | false findings per run | run-to-run Jaccard |
| ---------------------------- | ------------------- | ---------------------- | ------------------ |
| probes, Playwright 1.65.2    | 31 (all scriptable) | 0 twins flagged        | —                  |
| probes, Cypress 16.5.1       | 31 (all scriptable) | 0 twins flagged        | —                  |
| agent, live app, no guidance | 17 to 24            | 0 to 1                 | 0.62               |
| agent, screenshots           | 9 to 10             | 3 to 5                 | 0.72               |
| agent, served code           | 22 to 23            | 0                      | 0.86               |

Agents were Claude Code 2.1.340 with Sonnet 5.5, three runs per method. All nine runs together found 32 of 40; probes
and agents together 38. The probes were refined against this fixture over three runs, so 31 of 31 is an upper bound.
