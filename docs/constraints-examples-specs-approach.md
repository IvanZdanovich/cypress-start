# Constraints → Examples → Specs

Read this page to learn how tests are organized in this project before you add or change one. You don't need to know
the project yet. You only need basic JavaScript and a rough idea of what a Cypress test looks like.

In short, this project splits each test across three kinds of file:

- A constraint file holds the rules of the system, such as "the minimum price is 1".
- An examples file holds named test data, such as "a booking with the minimum price".
- A spec file holds the test itself, such as "creating that booking succeeds".

## Terms used on this page

| Term           | Meaning                                                                                      |
| -------------- | -------------------------------------------------------------------------------------------- |
| Requirement    | A statement of what the system must do.                                                      |
| Spec           | A Cypress test file, ending in `.spec.js`.                                                   |
| Assertion      | A line that checks a result and fails the test if it is wrong, such as `expect(a).to.eq(b)`. |
| Boundary value | The edge of what is allowed, such as the lowest or highest accepted price.                   |
| Enum           | A fixed list of allowed values, such as a list of roles.                                     |
| Literal        | A value typed directly into the code, such as `1` or `'None'`.                               |
| Payload        | The data sent in a request.                                                                  |
| Command        | A reusable Cypress action that this project adds, called as `cy.someName()`.                 |

## The problem this solves

Imagine that the minimum booking price is written directly into a test:

```javascript
// Avoid: nothing explains what 1 means or where it comes from
cy.restfulBooker__createBooking__POST({ body: { firstname: 'Ann', lastname: 'Lee', totalPrice: 1 } }).then((response) => {
  expect(response.body.booking.totalprice).to.eq(1);
});
```

This causes two problems:

- The reader can't tell whether `1` is a business rule or an arbitrary number.
- If the rule changes, you must find every `1` that means "minimum price" and leave the other `1`s alone. Any copy you
  miss now tests the old rule.

This project fixes both problems by giving each value one home and importing it everywhere else.

## The tests are the requirements

This project has no separate requirements document. If you want to know what the system must do, read the spec titles.
Together, they form a Given/When/Then sentence:

| Block      | Means                  | Title from this project                                              |
| ---------- | ---------------------- | -------------------------------------------------------------------- |
| `describe` | Given: the start state | `RestfulBooker.Booking: Given no preconditions`                      |
| `context`  | When: the action       | `…Create.POST: When booking with minimal price is provided`          |
| `it`       | Then: the result       | `…Create.POST: Then return 200 status code and booking is created …` |

Because the requirement is also a test, each run shows whether the system still meets it. There is no second document
to keep up to date.

## The three layers

Each kind of information has one owner. Examples import from constraints, and specs import from both.

| Layer       | Owns                                                      | Location                                                             | Rules                                                                                                                                                                |
| ----------- | --------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Constraints | Boundary values, formats, enums, and required-field lists | `cypress/constants/{api,ui}/`                                        | [constraints](../.claude/rules/constraints.md)                                                                                                                       |
| Examples    | Named test data built from constraints                    | `cypress/integration-examples/{api,ui}/`, `cypress/e2e-examples/ui/` | [examples](../.claude/rules/examples.md)                                                                                                                             |
| Specs       | Requirement titles and assertions                         | `cypress/integration/{api,ui}/`, `cypress/e2e/ui/`                   | [specs](../.claude/rules/specs.md), [api-specs](../.claude/rules/api-specs.md), [ui-specs](../.claude/rules/ui-specs.md), [e2e-specs](../.claude/rules/e2e-specs.md) |

This structure gives you traceability, which means you can follow any checked value back to the rule behind it. A
literal with no owning layer breaks that chain, because nothing shows which rule it is meant to check.

### Which layer does this belong in?

| What you are adding                                         | Where it goes                                                   |
| ----------------------------------------------------------- | --------------------------------------------------------------- |
| A rule of the system: "the price must be at least 1"        | Constraint                                                      |
| Named test data: "a booking with the minimum price"         | Example                                                         |
| An expected result: "creating it returns status 200"        | Spec title and assertions                                       |
| A way to call the system: "send a POST request to /booking" | [Command](../.claude/rules/commands.md), in `cypress/commands/` |

## Example: following the minimum booking price

This example follows one value, the minimum booking price, through all three layers. The samples are excerpts from the
real files, with other cases and the spec's cleanup left out.

### Layer 1: the constraint declares the rule

```javascript
// cypress/constants/api/rb.booking.api.constraints.js
export const PRICE = Object.freeze({
  MIN: 1,
  MAX: 100_000,
  ZERO: 0,
});
```

`PRICE.MIN` is now the only place that defines the minimum price. `Object.freeze` stops other code from changing these
values by accident during a run.

### Layer 2: the example builds the test data

```javascript
// cypress/integration-examples/api/restful-booker.booking.api.examples.js
import { PRICE } from '../../constants/api/rb.booking.api.constraints';

const namePrefix = `RbBk_${utils.generateRandomString(6)}_`;

const validBookings = {
  minimalPrice: {
    bookingId: undefined,
    firstname: `${namePrefix}${utils.generateRandomString(4)}`,
    lastname: `${namePrefix}${utils.generateRandomString(6)}`,
    totalPrice: PRICE.MIN,
    depositPaid: true,
    bookingDates: { checkin: utils.getFutureDate(3), checkout: utils.getFutureDate(5) },
    additionalNeeds: 'None',
  },
};

export const booking__examples = {
  validBookings,
  createRequests: {
    minimalPrice: { body: validBookings.minimalPrice },
  },
};
```

The key `minimalPrice` tells you which case is tested, and its value holds the data. This is what each part does:

| Part                              | Purpose                                                                          |
| --------------------------------- | -------------------------------------------------------------------------------- |
| `utils`                           | A helper object available in every test, set in `cypress/support/e2e.js`.        |
| `namePrefix` and the random names | Keep this run's bookings apart from others, so cleanup can find them.            |
| `bookingId: undefined`            | A placeholder. The API creates the ID, and the spec stores it after the request. |
| `totalPrice: PRICE.MIN`           | The value being followed. It reads the constraint, not a typed `1`.              |
| `utils.getFutureDate(3)`          | The date three days from today, so the booking dates stay in the future.         |
| `createRequests.minimalPrice`     | The full argument object that the command expects, with the booking as `body`.   |

### Layer 3: the spec states the requirement and checks it

```javascript
// cypress/integration/api/restful-booker.booking.api.spec.js
import { booking__examples as examples } from '../../integration-examples/api/restful-booker.booking.api.examples';
import { HTTP_STATUS } from '../../constants/api/common.api.constraints';
import { PRICE } from '../../constants/api/rb.booking.api.constraints';

describe('RestfulBooker.Booking: Given no preconditions', { testIsolation: false }, () => {
  context('RestfulBooker.Booking.Create.POST: When booking with minimal price is provided', () => {
    let response;

    before(() => {
      cy.restfulBooker__createBooking__POST(examples.createRequests.minimalPrice).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Create.POST: Then return 200 status code and booking is created with minimal price', () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body.booking.totalprice).to.eq(PRICE.MIN);
    });
  });
});
```

The spec adds no test data of its own. It sends the named request in `before`, and each `it` only compares the response with the constraint. This
is what each part does:

| Part                                    | Purpose                                                                                                       |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `RestfulBooker.Booking.Create.POST`     | The title prefix: the application, area, action, and HTTP method. Lint checks its format.                     |
| "minimal price" in the titles           | States what the value means. The number stays in the constraint.                                              |
| `{testIsolation: false}`                | Keeps the login token and created data available across the `context` blocks in this file.                    |
| `cy.restfulBooker__createBooking__POST` | A project command from `cypress/commands/api/restful-booker.api.commands.js` that sends the request.          |
| `totalprice` in the assertion           | The name in the API response. The command converts `totalPrice` from the example to `totalprice` for the API. |

### The complete chain

```text
PRICE.MIN = 1                                ← constraint
  → validBookings.minimalPrice.totalPrice    ← example
    → createRequests.minimalPrice.body       ← request sent by the spec
      → expect(…).to.eq(PRICE.MIN)           ← assertion in the spec
```

Each named example maps to one `context` block, so the tested case and the stated requirement match.

### What happens when the rule changes

Suppose the minimum price changes from 1 to 5. You edit one line, `MIN: 5`, in the constraint file. The example and the
assertion both read `PRICE.MIN`, so they use the new value on the next run. The titles stay correct because they say
"minimal price", not "1".

## Adding a requirement

You'll need the project set up as described in the [README](../README.md), including its test credentials. Work in this
order, because each layer uses the one before it:

1. If the rule is new, add it to a constraint file. If it already exists, reuse it.
2. Add a named instance to the spec's examples file, built from the constraint. Each spec has its own examples file.
3. Add a `context` and an `it` to the spec, with titles that state the requirement.
4. Run only your spec, replacing the path with your own:

   ```bash
   npm run test -- --spec cypress/integration/api/restful-booker.booking.api.spec.js
   ```

5. Run the linter. It changes files, because it applies fixes and adds new title paths to the structure files, so check
   your diff afterward:

   ```bash
   npm run lint
   ```

## Common mistakes

| Mistake                                                      | Why it is a problem                                                    | Do this instead                                                    |
| ------------------------------------------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `expect(price).to.eq(1)`                                     | The test no longer follows the rule when it changes.                   | `expect(price).to.eq(PRICE.MIN)`                                   |
| Building the request data inside the spec                    | Setup data and expected data drift apart.                              | Add a named instance to the examples file.                         |
| Passing `examples.validBookings.minimalPrice` to the command | The command reads `body` from its argument, so the call fails.         | Pass `examples.createRequests.minimalPrice`.                       |
| Importing another spec's examples                            | A change for one spec can break an unrelated spec.                     | Give each spec its own examples file.                              |
| Writing "price 1" in a title                                 | The title goes out of date when the rule changes.                      | Write what it means: "minimal price".                              |
| Treating a clean lint run as proof                           | Lint only warns about some numbers in specs and misses other literals. | Check that each asserted value comes from a constraint or example. |

## Adding requirement details

To record more about a requirement, such as a linked bug, add an optional `req` object to the config of an `it`,
`context`, or `describe`:

```javascript
it('RestfulBooker.Auth.POST: Then return 200 status code and reason Bad credentials', { req: { bugs: ['BUG-AUTH-001'] } }, () => {
  // test body
});
```

For the allowed fields, see the [`req` metadata schema](eslint-custom-rules.md).

## Reports built from the specs

Because the specs are the requirements, this project generates its reports from them:

- [Sign-off report](signoff-report.md): `npm run report:signoff` combines the specs and the latest run into
  `reports/signoff-report.html`, a checklist for reviewing a release.
- [Coverage report](coverage-gap-analysis.md): `npm run report:coverage` writes `reports/coverage-gaps.md`, which shows
  the registered areas that have no active test.

## Where the rules live

This page is an introduction. If it disagrees with the skill or rules, the skill and rules are correct.

- The [constraints-examples-specs-approach skill](../.claude/skills/constraints-examples-specs-approach/SKILL.md) covers
  the layer order, the authoring workflow, and the expected outputs.
- The [commands rule](../.claude/rules/commands.md) covers command file ownership, naming, and parameters.
- The rules for each layer are linked in [The three layers](#the-three-layers).

## Related

- [Constraint-Example-Spec vs. a traditional RM tool](comparison-spec-vs-rm-tool.md): why this project doesn't keep test
  scripts in a separate tool
- [Bug tracking](../.claude/skills/bug-tracking/SKILL.md)
- [Localization testing](../.claude/skills/localization-testing/SKILL.md)
- [FAQ](faq.md)
