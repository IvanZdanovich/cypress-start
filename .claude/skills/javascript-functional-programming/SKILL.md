---
name: javascript-functional-programming
description: Use when writing, reviewing, or refactoring JavaScript or TypeScript in a functional style - pure functions, immutable data, checked types, state changes, reducers, property tests, and async work over lists - for browsers or Node.js, including code that must stay fast. Not for test specs, examples, or commands; use constraints-examples-specs-approach.
---

# Intent

Produce JavaScript whose types refuse wrong values and wrong moves, whose calculations are pure, and whose hot paths are as fast as a profiler can prove.
When entries conflict or none applies, choose readable functional code off the hot path and measured speed on it.

# Steps

FLOW: SPLIT → COMPUTE → WIRE → [PROFILE] → VALIDATE

SPLIT — Split out side effects by listing each one the code needs before writing it, and giving each a place in the outer layer.
Done when every I/O call, time read, random value, global state change, and DOM change has its place. If you find them later, they already sit inside the calculations and need a rewrite to move out.

COMPUTE — Compute each result in a function that takes plain data and returns new plain data, tested without mocks.
Done when every calculation passes its tests with no mock. A test that needs a mock shows a side effect still inside the core.

WIRE — Wire the outer layer that reads inputs, calls the core, and then performs the side effects.
Done when effects happen only at the start and end of a request or job. Spread through the flow, they leave no small place to test with real services.

PROFILE — Profile a hot path change by measuring memory and time before and after it.
Done when both measurements exist from `node --cpu-prof`, `node --trace-gc`, or the DevTools Performance and Memory panels, and the better version is kept. A rewrite for style alone can add memory cleanup pauses that no test shows.

VALIDATE — Validate the code by running every check in `# Validation`, fixing each failure, and running them again until all pass.
Done when one full run passes every check.

# References

| Situation                                                    | File                                                             |
| ------------------------------------------------------------ | ---------------------------------------------------------------- |
| Using `reduce`, `pipe`, or `compose`                         | `references/reduce-and-pipe-typing-limits.md`                    |
| Naming or renaming a function                                | `references/function-names-by-action-subject-and-side-effect.md` |
| A profile names a loop, a cache, or an object layout as slow | `references/typed-arrays-loops-and-memo-caches-for-hot-paths.md` |
| Calling a service once or for many items                     | `references/bounded-concurrent-service-calls-with-timeouts.md`   |

# Reasoning Principles

ID_AND_RANGE_VALUE_BRANDED_BY_ONE_PARSE_FUNCTION — A brand is a mark that only the TypeScript compiler sees, so the parse function must check the value.
Wrong: leave ids as plain `number`. A depot id passed as a parcel id compiles: seven agents of seven left this open.
Check: each `as` that makes a brand sits in the parse function that checked the value.
Why: A brand is a mark that only the compiler sees, as in the example under `SEAT_BRAND_AND_TICKET_STATE_TYPES`.

ONE_TYPE_PER_STATE_CHANGE_TAKES_ONLY_ITS_START_TYPE — The compiler then refuses a wrong move; in plain JavaScript, test the `kind` first.
Wrong: take the whole union and test the state inside. A wrong call is seen only at run time: six agents of seven did this in TypeScript.
Check: a call from a wrong state fails to compile, or fails the first test inside a plain JavaScript function.

SWITCH_COVERS_UNION_DEFAULT_ASSIGNS_NEVER — The compiler then reports each `switch` that misses a state you add later.
Wrong: write `default` with a real answer. The new state silently gets that answer.
Check: every `switch` over an own union ends with an assignment to `never`.

EXPECTED_FAILURE_AS_OBJECT_WITH_KIND_AND_VALUES — A caller can then choose what to do for each kind.
Wrong: return a text such as `cannot deliver parcel 7`. The caller must search the text, and a new wording breaks it.
Check: no public function returns an expected failure as plain text.

HOT_PATH_NAMED_BY_PROFILE_ON_REAL_INPUT — Look first at loops over 10,000 items and at code run on every frame.
Wrong: apply them everywhere. They replace readable code with loops for no measurable gain.
Check: every hot path change has numbers from before and after.

NESTED_INPUT_WALKED_WITH_ARRAY_STACK_NOT_RECURSION — Only Safari has tail call optimization, so use a loop over data from outside.
Wrong: recurse over a partner's folders or replies. Chrome, Node.js, and Firefox throw `RangeError` near 9,000 calls. Three small-model agents of three failed at 5,000 levels.
Check: Run nested input of 100,000 levels, and confirm it gives the right result.
Why: `JSON.parse` in Node.js 26 reads a million levels, so it does not stop such a file.

SHARED_DATA_COPIED_OR_READONLY_NOT_OBJECT_FREEZE — Only the compiler checks `readonly`, and `Object.freeze` locks only the top level.
Wrong: rely on it. Nested objects still change silently. If you deep-freeze a whole store on every update instead, the UI blocks during fast typing or dragging.
Check: no code relies on a freeze, and no store deep-freezes its state on every update.

FAST_CHECK_PROPERTY_FOR_EVERY_RULE_OVER_ALL_INPUTS — Good rules are a round trip and a bad value that is always refused; keep exact examples too.
Wrong: write only examples. You test the cases you thought of.
Check: each parse function and each total has a `fast-check` property.
Why: in one study, a property found about 50 times as many seeded bugs as a unit test. Write `import * as fc from 'fast-check'`, because version 5 has no default export.

# Output Shape

SEAT_BRAND_AND_TICKET_STATE_TYPES — Only `parseSeat` makes a `Seat`, and `sellTicket` cannot take a sold ticket, as below.
Wrong: write `7 as Seat` anywhere else. The check is skipped.
Check: new brands and states follow the shape.

```ts
declare const brand: unique symbol;
type Seat = number & { readonly [brand]: 'Seat' };
type SeatError = { readonly kind: 'seatOutOfRange'; readonly value: unknown };

type HeldTicket = { readonly kind: 'held'; readonly seat: Seat };
type SoldTicket = { readonly kind: 'sold'; readonly seat: Seat; readonly receipt: string };
type Ticket = HeldTicket | SoldTicket;

const parseSeat = (value: unknown): Seat | SeatError => (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 400 ? (value as Seat) : { kind: 'seatOutOfRange', value });

const sellTicket = (ticket: HeldTicket, receipt: string): SoldTicket => ({ kind: 'sold', seat: ticket.seat, receipt });

const describeTicket = (ticket: Ticket): string => {
  switch (ticket.kind) {
    case 'held':
      return `seat ${ticket.seat} is held`;
    case 'sold':
      return `seat ${ticket.seat} is sold, receipt ${ticket.receipt}`;
    default: {
      const missed: never = ticket;
      return missed;
    }
  }
};
```

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used, here and in the reference files read.
PURITY_CHECK — Confirm no core function performs I/O, touches the DOM, or reads `Date.now()`, `new Date()`, `Math.random()`, or `process.env`.
MOCK_CHECK — Confirm no core test uses a mock, spy, or stub.
ARGUMENT_CHECK — Verify no function calls `sort`, `reverse`, `splice`, `push`, or assigns a property on an object or array it received as an argument.
STREAM_CHECK — Confirm no input that can exceed 10 MB is collected whole into an array or string before processing.
BUILD_CHECK — Run the project's lint and test scripts, and confirm both pass.
RUN_BASICS_SCRIPT_CHECK — Run `python3 -I references/check_basics.py <changed paths>`, and fix each rule it reports or write the reason beside `basics-ok`.
