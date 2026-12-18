/**
 * One valid and at least one invalid case per custom rule, so every rule is seen failing before it is trusted.
 * Run: npm run test:rules
 */
const fs = require('fs');
const path = require('path');
const { describe, it } = require('node:test');
const { RuleTester } = require('eslint');
const plugin = require('../index.js');

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const ROOT = path.resolve(__dirname, '..', '..');
const at = (relative) => path.join(ROOT, relative);
const UI_SPEC = at('cypress/integration/ui/cart-page.ui.spec.js');
const API_SPEC = at('cypress/integration/api/restful-booker.booking.api.spec.js');

const tester = new RuleTester({ languageOptions: { ecmaVersion: 'latest', sourceType: 'module' } });
// Spec rules run only on Cypress spec files, so a case without its own filename is linted as a UI spec.
const asSpec = (item) => ({ filename: UI_SPEC, ...item });
const run = (name, cases) => tester.run(name, plugin.rules[name], { valid: cases.valid.map(asSpec), invalid: cases.invalid.map(asSpec) });
// These rules compare a file with the whole suite, so their tests need the example specs, which a project may not have.
const hasExampleSpecs = [UI_SPEC, API_SPEC].every((file) => fs.existsSync(file));
const runWithExampleSpecs = hasExampleSpecs ? run : (name) => describe(name, { skip: 'needs the example specs' }, () => {});

const spec = (body) => `describe('CartPage: Given a cart', { testIsolation: false }, () => {\n${body}\n});`;

run('verify-test-title-pattern', {
  valid: [
    { code: spec("  context('CartPage.STANDARD: When user opens it', () => {\n    it('CartPage.STANDARD: Then title is shown', () => {});\n  });") },
    // Outside cypress/{integration,e2e}/ a describe/it call (for example a node:test suite) is not a spec block.
    { code: "describe('any free-form title', () => {});", filename: at('bin/__tests__/cypress-start.test.js') },
  ],
  invalid: [
    { code: "describe('cart page', () => {});", errors: 1 },
    { code: spec("  context('CartPage.STANDARD: Then wrong keyword', () => {});"), errors: 1 },
    { code: spec("  context('CartPage.STANDARD: When a', () => {\n    it('CartPage.STANDARD: When wrong keyword', () => {});\n  });"), errors: 1 },
  ],
});

run('verify-test-title-without-forbidden-symbols', {
  valid: [{ code: "describe('CartPage: Given a cart', () => {});" }],
  invalid: [
    { code: "describe('CartPage: Given a cart!', () => {});", errors: 1 },
    { code: "describe(' CartPage: Given a cart', () => {});", errors: 1 },
  ],
});

run('prevent-duplicated-titles', {
  valid: [{ code: spec("  context('CartPage.STANDARD: When A', () => {});\n  context('CartPage.STANDARD: When B', () => {});") }],
  invalid: [{ code: spec("  context('CartPage.STANDARD: When A', () => {});\n  context('CartPage.STANDARD: When A', () => {});"), errors: 1 }],
});

run('do-not-allow-empty-blocks', {
  valid: [{ code: spec("  context('CartPage.STANDARD: When a', () => {\n    it('CartPage.STANDARD: Then x', () => { check(); });\n  });") }],
  invalid: [
    { code: spec("  context('CartPage.STANDARD: When a', () => {\n    it('CartPage.STANDARD: Then x', () => {});\n  });"), errors: 1 },
    { code: spec("  context('CartPage.STANDARD: When y', () => {});"), errors: 1 },
  ],
});

run('enforce-spec-blank-lines', {
  valid: [{ code: spec("  it('A.B.R: Then a', () => { a(); });\n  it('A.B.R: Then b', () => { b(); });\n\n  context('A.B.R: When c', () => {});") }],
  invalid: [
    {
      code: spec("  it('A.B.R: Then a', () => { a(); });\n\n  it('A.B.R: Then b', () => { b(); });"),
      output: spec("  it('A.B.R: Then a', () => { a(); });\n  it('A.B.R: Then b', () => { b(); });"),
      errors: 1,
    },
    {
      code: spec("  it('A.B.R: Then a', () => { a(); });\n  context('A.B.R: When c', () => {});"),
      output: spec("  it('A.B.R: Then a', () => { a(); });\n\n  context('A.B.R: When c', () => {});"),
      errors: 1,
    },
  ],
});

run('enforce-single-describe', {
  valid: [
    { code: spec("  context('CartPage.STANDARD: When a', () => {\n    it('CartPage.STANDARD: Then b', () => { a(); });\n  });") },
    { code: spec("  const verify = () => {\n    it('CartPage.STANDARD: Then b', () => { a(); });\n  };\n  context('CartPage.STANDARD: When a', () => { verify(); });") },
    { code: spec("  function verify() {\n    it('CartPage.STANDARD: Then b', () => { a(); });\n  }\n  context('CartPage.STANDARD: When a', () => { verify(); });") },
  ],
  invalid: [
    { code: `${spec('')}\n${spec('')}`, errors: [{ messageId: 'secondDescribe' }] },
    { code: spec("  it('CartPage.STANDARD: Then b', () => { a(); });"), errors: [{ messageId: 'itOutsideContext' }] },
    { code: spec("  const verify = () => {\n    it('CartPage.STANDARD: Then b', () => { a(); });\n  };"), errors: [{ messageId: 'helperOutsideContext' }] },
    { code: spec("  const verify = () => {\n    it('CartPage.STANDARD: Then b', () => { a(); });\n  };\n  verify();"), errors: [{ messageId: 'helperOutsideContext' }] },
    { code: spec("  function verify() {\n    it('CartPage.STANDARD: Then b', () => { a(); });\n  }\n  context('CartPage.STANDARD: When a', () => { run(verify); });"), errors: [{ messageId: 'helperOutsideContext' }] },
  ],
});

run('standardize-test-titles', {
  valid: [{ code: "it('CartPage.STANDARD: Then button is displayed', () => { a(); });" }],
  invalid: [{ code: "it('CartPage.STANDARD: Then btn is shown', () => { a(); });", output: "it('CartPage.STANDARD: Then button is displayed', () => { a(); });", errors: 1 }],
});

run('prevent-examples-loops', {
  valid: [{ code: spec('  before(() => { examples.validItems.forEach((item) => create(item)); });') }],
  invalid: [{ code: spec("  it('A.B.R: Then x', () => { examples.validItems.forEach((item) => check(item)); });"), errors: 1 }],
});

run('verify-req-config', {
  valid: [
    { code: "it('A.B.R: Then x', { req: { p: 'P1', bugs: ['BUG-CART-001'] } }, () => { a(); });" },
    { code: "it('A.B.R: Then x', { req: { bugs: ['BUG-CART-001'], suppressed: { since: '2026-12-07', until: '2027-01-06', reason: 'known' } } }, () => { a(); });" },
  ],
  invalid: [
    { code: "it('A.B.R: Then x', { req: { suppressed: { since: '2026-12-07', until: '2027-01-06' } } }, () => { a(); });", errors: 1 },
    { code: "it('A.B.R: Then x', { req: { bugs: ['BUG-CART-001'], suppressed: { since: '2026-12-07' } } }, () => { a(); });", errors: [{ message: /req\.suppressed\.until is required/ }] },
    { code: "it('A.B.R: Then x', { req: { bugs: ['BUG-CART-001'], suppressed: { until: '2027-01-06' } } }, () => { a(); });", errors: 1 },
    { code: "it('A.B.R: Then x', { req: { bugs: ['BUG-CART-001'], suppressed: { since: '2026-12-07', until: '2026-12-01' } } }, () => { a(); });", errors: 1 },
    { code: "it('A.B.R: Then x', { req: { bugs: ['BUG-CART-001'], suppressed: { since: '7 Dec', owner: 'me' } } }, () => { a(); });", errors: 3 },
    { code: "it('A.B.R: Then x', { req: { p: 'P4' } }, () => { a(); });", errors: 1 },
    { code: "it('A.B.R: Then x', { req: { owner: 'me' } }, () => { a(); });", errors: 1 },
    { code: "it('A.B.R: Then x', { req: { bugs: ['bug-1'] } }, () => { a(); });", errors: 1 },
  ],
});

run('verify-api-command-naming', {
  valid: [{ code: "Cypress.Commands.add('booking__create__POST', () => {});", filename: at('cypress/commands/api/booking.api.commands.js') }],
  invalid: [
    { code: "Cypress.Commands.add('createBooking', () => {});", filename: at('cypress/commands/api/booking.api.commands.js'), errors: 1 },
    { code: "Cypress.Commands.add('booking__create__SEND', () => {});", filename: at('cypress/commands/api/booking.api.commands.js'), errors: 1 },
  ],
});

run('verify-ui-command-naming', {
  valid: [{ code: "Cypress.Commands.add('loginPage__logIn', () => {});", filename: at('cypress/commands/ui/login-page.ui.commands.js') }],
  invalid: [
    { code: "Cypress.Commands.add('logIn', () => {});", filename: at('cypress/commands/ui/login-page.ui.commands.js'), errors: 1 },
    { code: "Cypress.Commands.add('loginPage__log__In', () => {});", filename: at('cypress/commands/ui/login-page.ui.commands.js'), errors: 1 },
  ],
});

run('verify-todos-have-links', {
  valid: [{ code: '// TODO: fix - https://company.atlassian.net/browse/PROJ-123' }],
  invalid: [{ code: '// TODO: fix later', errors: 1 }],
});

runWithExampleSpecs('find-unused-examples', {
  valid: [
    { code: 'export const cartPage__examples = {\n  indicesOfProducts: [],\n};', filename: at('cypress/integration-examples/ui/cart-page.ui.examples.js') },
    // Keys inside getter, setter and method bodies are code, not example data.
    {
      code: 'export const cartPage__examples = {\n  indicesOfProducts: [],\n  get computed() {\n    const built = {\n      neverReferencedAnywhere: 1,\n    };\n    return built;\n  },\n  set computed(value) {\n    this.store = {\n      neverReferencedAnywhere: value,\n    };\n  },\n  build(overrides) {\n    return {\n      neverReferencedAnywhere: 2,\n      ...overrides,\n    };\n  },\n};',
      filename: at('cypress/integration-examples/ui/cart-page.ui.examples.js'),
    },
  ],
  invalid: [
    {
      code: 'export const cartPage__examples = {\n  neverReferencedAnywhere: 1,\n};',
      output: 'export const cartPage__examples = {\n};',
      filename: at('cypress/integration-examples/ui/cart-page.ui.examples.js'),
      errors: 1,
    },
  ],
});

runWithExampleSpecs('find-unused-selectors', {
  valid: [{ code: 'const cartPage = {\n  title: \'[data-test="title"]\',\n};', filename: at('cypress/selectors/selectors.js') }],
  invalid: [
    {
      code: "const cartPage = {\n  title: '[data-test=\"title\"]',\n  neverReferencedAnywhere: '.x',\n};",
      output: 'const cartPage = {\n  title: \'[data-test="title"]\',\n};',
      filename: at('cypress/selectors/selectors.js'),
      errors: 1,
    },
  ],
});

run('verify-spec-file-paths', {
  valid: [{ code: 'export {};' }],
  invalid: [{ code: 'export {};', filename: at('cypress/integration/ui/cart-page.api.spec.js'), errors: 1 }],
});

// Compares the spec files on disk with app-structure/*.json, so only a valid case fits a code string.
runWithExampleSpecs('verify-test-title-against-structure', {
  valid: [{ code: "describe('RestfulBooker.Booking: Given no preconditions', () => {});", filename: API_SPEC }],
  invalid: [],
});
