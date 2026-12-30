/**
 * One valid and at least one invalid case per custom rule, so every rule is seen failing before it is trusted.
 * Run: npm run test:rules
 */
const fs = require('fs');
const path = require('path');
const { describe, it } = require('node:test');
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const { ESLint, Linter, RuleTester } = require('eslint');
const plugin = require('../index.js');
const { useStagedSnapshot } = require('../_scan-cache.js');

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
    { code: 'it(`CartPage.STANDARD: Then ${name} is displayed`, () => {});' },
    // The start of the title is unknown until run time, so the pattern cannot be checked.
    { code: 'it(`${page}: anything`, () => {});' },
    // Outside cypress/{integration,e2e}/ a describe/it call (for example a node:test suite) is not a spec block.
    { code: "describe('any free-form title', () => {});", filename: at('bin/__tests__/cypress-start.test.js') },
  ],
  invalid: [
    { code: "describe('cart page', () => {});", errors: 1 },
    { code: spec("  context('CartPage.STANDARD: Then wrong keyword', () => {});"), errors: 1 },
    { code: spec("  context('CartPage.STANDARD: When a', () => {\n    it('CartPage.STANDARD: When wrong keyword', () => {});\n  });"), errors: 1 },
    // Skipped and exclusive blocks are still requirements, so their titles follow the same pattern.
    { code: "it.skip('wrong title', () => {});", errors: 1 },
    { code: "it.only('wrong title', () => {});", errors: 1 },
    { code: "context.only('wrong title', () => {});", errors: 1 },
    { code: "describe.only('wrong title', () => {});", errors: 1 },
    { code: 'it(`wrong title ${name}`, () => {});', errors: 1 },
  ],
});

run('verify-test-title-without-forbidden-symbols', {
  valid: [{ code: "describe('CartPage: Given a cart', () => {});" }],
  invalid: [
    { code: "describe('CartPage: Given a cart!', () => {});", errors: 1 },
    { code: "describe(' CartPage: Given a cart', () => {});", errors: 1 },
    { code: "context.only('CartPage.STANDARD: When a!', () => {});", errors: 1 },
  ],
});

run('prevent-duplicated-titles', {
  valid: [{ code: spec("  context('CartPage.STANDARD: When A', () => {});\n  context('CartPage.STANDARD: When B', () => {});") }],
  invalid: [{ code: spec("  context('CartPage.STANDARD: When A', () => {});\n  context('CartPage.STANDARD: When A', () => {});"), errors: 1 }],
});

run('do-not-allow-empty-blocks', {
  valid: [
    { code: spec("  context('CartPage.STANDARD: When a', () => {\n    it('CartPage.STANDARD: Then x', () => { check(); });\n  });") },
    // An empty it.skip records a check that is not written yet, so the sign-off report lists it.
    { code: "it.skip('CartPage.STANDARD: Then x', () => {});" },
  ],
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
    { code: "context('CartPage.STANDARD: When a', () => {\n  it('CartPage.STANDARD: Then b', () => { a(); });\n});", errors: [{ messageId: 'missingDescribe' }] },
    { code: spec("  it('CartPage.STANDARD: Then b', () => { a(); });"), errors: [{ messageId: 'itOutsideContext' }] },
    { code: spec("  const verify = () => {\n    it('CartPage.STANDARD: Then b', () => { a(); });\n  };"), errors: [{ messageId: 'helperOutsideContext' }] },
    { code: spec("  const verify = () => {\n    it('CartPage.STANDARD: Then b', () => { a(); });\n  };\n  verify();"), errors: [{ messageId: 'helperOutsideContext' }] },
    { code: spec("  function verify() {\n    it('CartPage.STANDARD: Then b', () => { a(); });\n  }\n  context('CartPage.STANDARD: When a', () => { run(verify); });"), errors: [{ messageId: 'helperOutsideContext' }] },
  ],
});

run('standardize-test-titles', {
  valid: [{ code: "it('CartPage.STANDARD: Then button is displayed', () => { a(); });" }],
  invalid: [
    { code: "it('CartPage.STANDARD: Then btn is shown', () => { a(); });", output: "it('CartPage.STANDARD: Then button is displayed', () => { a(); });", errors: 1 },
    { code: "it.only('CartPage.STANDARD: Then btn is enabled', () => { a(); });", output: "it.only('CartPage.STANDARD: Then button is enabled', () => { a(); });", errors: 1 },
    { code: "it('CartPage.STANDARD: Then a [b] {c} is enabled', () => { a(); });", output: "it('CartPage.STANDARD: Then a b c is enabled', () => { a(); });", errors: 1 },
  ],
});

run('prevent-examples-loops', {
  valid: [{ code: spec('  before(() => { examples.validItems.forEach((item) => create(item)); });') }],
  invalid: [
    { code: spec("  it('A.B.R: Then x', () => { examples.validItems.forEach((item) => check(item)); });"), errors: 1 },
    { code: "describe.skip('CartPage: Given a', () => { examples.validItems.forEach((item) => check(item)); });", errors: 1 },
    { code: "it.only('A.B.R: Then x', () => { for (const item of examples.validItems) check(item); });", errors: 1 },
  ],
});

run('verify-req-config', {
  valid: [
    { code: "it('A.B.R: Then x', { req: { p: 'P1', bugs: ['BUG-CART-001'] } }, () => { a(); });" },
    { code: "it('A.B.R: Then x', { req: { bugs: ['BUG-CART-001'], suppressed: { since: '2026-12-07', until: '2027-01-06', reason: 'known' } } }, () => { a(); });" },
    // A spread may hold any field, so nothing is reported as missing next to it.
    { code: "it('A.B.R: Then x', { req: { ...known, p: 'P1' } }, () => { a(); });" },
    { code: "it('A.B.R: Then x', { req: { ...known, suppressed: { ...dates } } }, () => { a(); });" },
  ],
  invalid: [
    { code: "it('A.B.R: Then x', { req: { suppressed: { since: '2026-12-07', until: '2027-01-06' } } }, () => { a(); });", errors: 1 },
    { code: "it('A.B.R: Then x', { req: { bugs: ['BUG-CART-001'], suppressed: { since: '2026-12-07' } } }, () => { a(); });", errors: [{ message: /req\.suppressed\.until is required/ }] },
    { code: "it('A.B.R: Then x', { req: { bugs: ['BUG-CART-001'], suppressed: { until: '2027-01-06' } } }, () => { a(); });", errors: 1 },
    { code: "it('A.B.R: Then x', { req: { bugs: ['BUG-CART-001'], suppressed: { since: '2026-12-07', until: '2026-12-01' } } }, () => { a(); });", errors: 1 },
    { code: "it('A.B.R: Then x', { req: { bugs: ['BUG-CART-001'], suppressed: { since: '7 Dec', owner: 'me' } } }, () => { a(); });", errors: 3 },
    { code: "it('A.B.R: Then x', { req: { p: 'P4' } }, () => { a(); });", errors: 1 },
    { code: "it('A.B.R: Then x', { req: { ...known, p: 'P4' } }, () => { a(); });", errors: 1 },
    { code: "it('A.B.R: Then x', { req: { refs: [,] } }, () => { a(); });", errors: 1 },
    { code: "it('A.B.R: Then x', { req: { bugs: ['BUG-CART-001'], suppressed: { since: '2026-02-01', until: '2026-02-31' } } }, () => { a(); });", errors: [{ message: /req\.suppressed\.until must be a date/ }] },
    { code: "it('A.B.R: Then x', { req: { owner: 'me' } }, () => { a(); });", errors: 1 },
    { code: "it('A.B.R: Then x', { req: { bugs: ['bug-1'] } }, () => { a(); });", errors: 1 },
  ],
});

run('verify-api-command-naming', {
  valid: [{ code: "Cypress.Commands.add('booking__create__POST', () => {});", filename: at('cypress/commands/api/booking.api.commands.js') }],
  invalid: [
    { code: "Cypress.Commands.add('createBooking', () => {});", filename: at('cypress/commands/api/booking.api.commands.js'), errors: 1 },
    { code: "Cypress.Commands.add('booking__create__SEND', () => {});", filename: at('cypress/commands/api/booking.api.commands.js'), errors: 1 },
    { code: 'Cypress.Commands.add(`createBooking`, () => {});', filename: at('cypress/commands/api/booking.api.commands.js'), errors: 1 },
    { code: "Cypress.Commands.add('createBooking', () => {});", filename: String.raw`C:\app\cypress\commands\api\booking.api.commands.js`, errors: 1 },
  ],
});

run('verify-ui-command-naming', {
  valid: [{ code: "Cypress.Commands.add('loginPage__logIn', () => {});", filename: at('cypress/commands/ui/login-page.ui.commands.js') }],
  invalid: [
    { code: "Cypress.Commands.add('logIn', () => {});", filename: at('cypress/commands/ui/login-page.ui.commands.js'), errors: 1 },
    { code: "Cypress.Commands.add('loginPage__log__In', () => {});", filename: at('cypress/commands/ui/login-page.ui.commands.js'), errors: 1 },
    { code: 'Cypress.Commands.add(`logIn`, () => {});', filename: at('cypress/commands/ui/login-page.ui.commands.js'), errors: 1 },
    { code: "Cypress.Commands.add('logIn', () => {});", filename: String.raw`C:\app\cypress\commands\ui\login-page.ui.commands.js`, errors: 1 },
  ],
});

run('verify-todos-have-links', {
  valid: [{ code: '// TODO: fix - https://company.atlassian.net/browse/PROJ-123' }],
  invalid: [
    { code: '// TODO: fix later', errors: 1 },
    { code: '// Todo: fix later', errors: 1 },
  ],
});

runWithExampleSpecs('find-unused-examples', {
  valid: [
    { code: 'export const cartPage__examples = {\n  productIndices: [],\n};', filename: at('cypress/integration-examples/ui/cart-page.ui.examples.js') },
    // Keys inside getter, setter and method bodies are code, not example data.
    {
      code: 'export const cartPage__examples = {\n  productIndices: [],\n  get computed() {\n    const built = {\n      neverReferencedAnywhere: 1,\n    };\n    return built;\n  },\n  set computed(value) {\n    this.store = {\n      neverReferencedAnywhere: value,\n    };\n  },\n  build(overrides) {\n    return {\n      neverReferencedAnywhere: 2,\n      ...overrides,\n    };\n  },\n};',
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
    // A multi-line value is reported without a fix: removing its first line would leave a file that does not parse.
    {
      code: 'export const cartPage__examples = {\n  neverReferencedAnywhere: [\n    1,\n  ],\n};',
      output: null,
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
    {
      code: 'const cartPage = {\n  neverReferencedAnywhere: (index) => {\n    return index;\n  },\n};',
      output: null,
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
// The failing side is covered below with a staged snapshot, which stands in for the files on disk.
runWithExampleSpecs('verify-test-title-against-structure', {
  valid: [{ code: "describe('RestfulBooker.Booking: Given no preconditions', () => {});", filename: API_SPEC }],
  invalid: [],
});

/** Lint `code` with one rule while the cross-file rules read `files` (relative path to content) instead of the disk. */
function lintWithFiles(rule, filename, code, files) {
  const contents = new Map(Object.entries(files).map(([file, content]) => [at(file), content]));
  useStagedSnapshot({ files: new Set(contents.keys()), contentOf: (file) => contents.get(file) ?? null });
  try {
    const config = { files: ['**/*.js'], plugins: { custom: plugin }, rules: { [`custom/${rule}`]: 'error' } };
    return new Linter({ cwd: path.parse(ROOT).root }).verify(code, [config], { filename }).map(({ message }) => message);
  } finally {
    useStagedSnapshot(null);
  }
}

describe('cross-file rules', () => {
  const COMPONENTS = 'eslint-plugin-custom-rules/app-structure/components.json';
  const newSpec = "describe('NewPage: Given a', () => {\n  context('NewPage.STANDARD: When b', () => {});\n});";
  const lintStructure = (file, filename = at(file)) => lintWithFiles('verify-test-title-against-structure', filename, newSpec, { [COMPONENTS]: '{}', [file]: newSpec });

  it('reports a title missing from the structure file', () => {
    assert.match(lintStructure('cypress/integration/ui/new.ui.spec.js').join(), /Missing paths to add: NewPage/);
  });
  it('reports it for a spec in a nested folder', () => {
    assert.match(lintStructure('cypress/integration/ui/nested/new.ui.spec.js').join(), /Missing paths to add: NewPage/);
  });
  it('reports it when the project path contains "e2e"', () => {
    const filename = path.join(path.parse(ROOT).root, 'my-e2e-tests', 'cypress', 'integration', 'ui', 'new.ui.spec.js');
    assert.match(lintStructure('cypress/integration/ui/new.ui.spec.js', filename).join(), /Missing paths to add: NewPage/);
  });

  const selectors = "const newPage = {\n  title: '.t',\n  rows: '.r',\n};";
  const lintSelectors = (usage) => lintWithFiles('find-unused-selectors', at('cypress/selectors/selectors.js'), selectors, { 'cypress/commands/ui/new.ui.commands.js': usage });
  const examples = 'export const newPage__examples = {\n  title: 1,\n  rows: 2,\n};';
  const lintExamples = (usage) => lintWithFiles('find-unused-examples', at('cypress/integration-examples/ui/new.ui.examples.js'), examples, { 'cypress/integration/ui/new.ui.spec.js': usage });

  it('counts every way to read a selector as usage', () => {
    for (const usage of ['newPage.title; newPage.rows;', 'const { title, rows: r } = newPage;', "newPage['title']; newPage?.rows;", 'const { title, ...rest } = newPage;', 'newPage[key];']) {
      assert.deepEqual(lintSelectors(usage), [], usage);
    }
    assert.deepEqual(lintSelectors('const { title } = newPage;'), ['Unused selector: newPage.rows']);
  });
  it('counts every way to read an example as usage', () => {
    const imported = "import { newPage__examples as examples } from 'new-page.ui.examples';\n";
    for (const usage of ['const { title, rows = 1 } = examples;', "examples['title']; examples.rows;", 'examples[key];']) {
      assert.deepEqual(lintExamples(imported + usage), [], usage);
    }
    assert.deepEqual(lintExamples(`${imported}const { title } = examples;`), ['Unused example instance: newPage__examples.rows']);
  });

  // Linting from a subfolder used to find no specs, report every selector as unused, and delete them with --fix.
  it('finds the project files from any working directory', { skip: hasExampleSpecs ? false : 'needs the example specs' }, () => {
    const script = `
      const { Linter } = require('eslint');
      const plugin = require(${JSON.stringify(path.join(ROOT, 'eslint-plugin-custom-rules'))});
      const lint = (rule, filename, code) => new Linter({ cwd: ${JSON.stringify(path.parse(ROOT).root)} }).verify(code, [{ files: ['**/*.js'], plugins: { custom: plugin }, rules: { ['custom/' + rule]: 'error' } }], { filename });
      const found = [
        lint('find-unused-selectors', ${JSON.stringify(at('cypress/selectors/selectors.js'))}, "const cartPage = {\\n  title: '.x',\\n};").length,
        lint('find-unused-examples', ${JSON.stringify(at('cypress/integration-examples/ui/cart-page.ui.examples.js'))}, 'export const cartPage__examples = {\\n  productIndices: [],\\n};').length,
        lint('verify-spec-file-paths', ${JSON.stringify(at('cypress/integration/ui/x.api.spec.js'))}, '').length,
      ];
      console.log(found.join());`;
    const result = spawnSync(process.execPath, ['-e', script], { cwd: at('cypress/selectors'), encoding: 'utf8' });
    assert.equal(result.stdout.trim(), '0,0,1', result.stderr);
  });
});

describe('eslint.config.mjs', () => {
  const undefinedNames = async (code) => {
    const [{ messages }] = await new ESLint({ cwd: ROOT }).lintText(code, { filePath: UI_SPEC });
    return messages.filter(({ ruleId }) => ruleId === 'no-undef').map(({ message }) => message);
  };
  it('reports a misspelt name in Cypress files', async () => {
    assert.deepEqual(await undefinedNames('cy.get(cartPgae.title);\n'), ["'cartPgae' is not defined."]);
  });
  it('knows the Cypress globals and those set in cypress/support/e2e.js', { skip: hasExampleSpecs ? false : 'needs the example specs' }, async () => {
    assert.deepEqual(await undefinedNames('cy.get(cartPage.title).then(() => expect(l10n).to.eq(utils));\n'), []);
  });
});
