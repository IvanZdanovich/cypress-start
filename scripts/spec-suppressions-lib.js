/**
 * Test suppressions written in the spec, next to the test they suppress:
 *
 *   it('Page.ROLE: Then ...', req({ bugs: ['https://jira.example.com/browse/CART-1'], suppressed: { since: '2026-12-07', until: '2027-01-06', reason: '...' } }), ...)   // Playwright
 *   it('Page.ROLE: Then ...', { req: { bugs: ['BUG-CART-001'], suppressed: { since: '2026-12-07', until: '2027-01-06', reason: '...' } } }, ...)   // Cypress
 *
 * A suppression keeps a known failure out of the flaky result rate (excl. suppressed) of the flaky report and the
 * dashboard until it fails again after `until`, which is mandatory. Its ticket is the block's `bugs`, so every
 * suppression points at a bug by construction. A test failing in more than 25% of runs stays in Action Required even
 * when suppressed, and new suppressions of such a test are refused (analyze-flaky-tests.js MAX_SUPPRESSION_FAIL_RATE).
 *
 * Reading: `suppressionsFromSpecs()` turns the sign-off report's static spec parse into the rule objects the flaky
 * analysis matches (file, context, it, ticket, reason, suppressedAt, expiresAt).
 *
 * Writing: `setSuppression()` and `removeSuppression()` take a spec's source text and return the changed text, so the
 * dashboard and the interactive manager edit specs the same way and the edits are tested without the disk.
 * `formatSpecs()` runs Prettier on the changed files afterwards.
 */

const fs = require('fs');
const path = require('path');
const espree = require('espree');
const { execFileSync } = require('child_process');

const WORKSPACE = path.resolve(__dirname, '..');
const SUITE_NAMES = new Set(['describe', 'context']);
const TEST_NAMES = new Set(['it']);
// Playwright specs pass `req({...})` as a call; Cypress specs pass `{ req: {...} }` as the block's config object.
const REQ_STYLE = fs.existsSync(path.join(WORKSPACE, 'playwright')) ? 'call' : 'config';

class SpecEditError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SpecEditError';
  }
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

/**
 * Suppression rules from the static spec parse (`parseStaticSpecs()` and `effectiveReq()` of the sign-off report).
 * A suppression written on a `describe` or `context` covers every test inside it.
 */
function suppressionsFromSpecs(staticSpecs, effectiveReq) {
  const rules = [];
  for (const [file, checks] of staticSpecs) {
    for (const check of checks) {
      const req = effectiveReq(check);
      const suppressed = req.suppressed;
      if (!suppressed || typeof suppressed !== 'object') continue;
      rules.push({
        file,
        context: (check.path || []).join(' > '),
        contextPath: check.path || [],
        it: check.title,
        ticket: (req.bugs || []).join(', '),
        bugs: req.bugs || [],
        reason: suppressed.reason || '',
        suppressedAt: suppressed.since || '',
        expiresAt: suppressed.until || undefined,
      });
    }
  }
  return rules;
}

/** Suppressions of every spec in the repository. Loaded lazily: parsing the specs is the slow part. */
function loadSpecSuppressions() {
  const signoff = require('./generate-signoff-report');
  const { log, warn } = console;
  console.log = () => {};
  console.warn = () => {};
  try {
    return suppressionsFromSpecs(signoff.parseStaticSpecs(), signoff.effectiveReq);
  } finally {
    console.log = log;
    console.warn = warn;
  }
}

// ---------------------------------------------------------------------------
// Locating a test in a spec's source
// ---------------------------------------------------------------------------

function callName(node) {
  const callee = node.callee;
  if (callee?.type === 'Identifier') return callee.name;
  if (callee?.type === 'MemberExpression' && callee.object.type === 'Identifier') return callee.object.name;
  return null;
}

function titleOf(node) {
  const arg = node.arguments[0];
  if (arg?.type === 'Literal' && typeof arg.value === 'string') return arg.value;
  if (arg?.type === 'TemplateLiteral' && arg.expressions.length === 0) return arg.quasis[0].value.cooked;
  return null;
}

function children(node) {
  return Object.values(node)
    .flatMap((value) => (Array.isArray(value) ? value : [value]))
    .filter((value) => value && typeof value.type === 'string');
}

/** Every `it` call with its title and the titles of its enclosing `describe`/`context` blocks. */
function findTests(ast) {
  const found = [];
  const visit = (node, suitePath) => {
    if (node.type === 'CallExpression') {
      const name = callName(node);
      const title = titleOf(node);
      if (SUITE_NAMES.has(name) && title !== null) {
        children(node).forEach((child) => visit(child, [...suitePath, title]));
        return;
      }
      if (TEST_NAMES.has(name) && title !== null) {
        found.push({ node, path: suitePath, title });
        return;
      }
    }
    children(node).forEach((child) => visit(child, suitePath));
  };
  visit(ast, []);
  return found;
}

function parse(source) {
  return espree.parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
}

/** The `it` call for a test, matched by title and by the titles of its enclosing blocks. */
function locateTest(ast, target) {
  const context = Array.isArray(target.context) ? target.context.join(' > ') : String(target.context || '');
  const matches = findTests(ast).filter((test) => test.title === target.it && (!context || test.path.join(' > ') === context));
  const under = context ? ` under "${context}"` : '';
  if (matches.length === 0) throw new SpecEditError(`No test titled "${target.it}" in ${target.file}${under}. Was it renamed or moved?`);
  if (matches.length > 1) throw new SpecEditError(`More than one test titled "${target.it}" in ${target.file}.`);
  return matches[0].node;
}

const keyOf = (property) => (property.key?.type === 'Identifier' ? property.key.name : property.key?.value);

/** The object literal holding the test's req fields, or null when the test has none. */
function reqObject(call) {
  const arg = call.arguments[1];
  if (!arg) return null;
  if (arg.type === 'CallExpression' && arg.callee.type === 'Identifier' && arg.callee.name === 'req') {
    return arg.arguments[0]?.type === 'ObjectExpression' ? { object: arg.arguments[0], call: arg } : { object: null, call: arg };
  }
  if (arg.type === 'ObjectExpression') {
    const reqProperty = arg.properties.find((property) => keyOf(property) === 'req');
    if (reqProperty?.value.type === 'ObjectExpression') return { object: reqProperty.value, config: arg, property: reqProperty };
    return { object: null, config: arg };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

const quote = (value) => {
  const escaped = String(value).replaceAll('\\', '\\\\').replaceAll("'", "\\'").replaceAll(/\r?\n/g, ' ');
  return `'${escaped}'`;
};

function suppressedText({ since, until, reason }) {
  const fields = [`since: ${quote(since)}`, `until: ${quote(until)}`, reason ? `reason: ${quote(reason)}` : null].filter(Boolean);
  return `suppressed: { ${fields.join(', ')} }`;
}

/** Apply text edits `{ start, end, text }`, last first so earlier offsets stay valid. */
function applyEdits(source, edits) {
  return edits.toSorted((a, b) => b.start - a.start).reduce((text, edit) => text.slice(0, edit.start) + edit.text + text.slice(edit.end), source);
}

/** Edits that make `object` hold `key: value`, replacing the property when it exists. */
function upsertProperty(source, object, key, propertyText) {
  const existing = object.properties.find((property) => keyOf(property) === key);
  if (existing) return [{ start: existing.range[0], end: existing.range[1], text: propertyText }];
  const last = object.properties.at(-1);
  if (last) return [{ start: last.range[1], end: last.range[1], text: `, ${propertyText}` }];
  return [{ start: object.range[0], end: object.range[1], text: `{ ${propertyText} }` }];
}

/** Edits that add the bug ids missing from the object's `bugs` array, or the whole array. */
function bugEdits(object, bugs) {
  const property = object?.properties.find((entry) => keyOf(entry) === 'bugs');
  if (!property) return { needed: bugs, edits: [] };
  if (property.value.type !== 'ArrayExpression') return { needed: [], edits: [] };
  const present = new Set(property.value.elements.map((element) => element?.value));
  const missing = bugs.filter((id) => !present.has(id));
  const last = property.value.elements.at(-1);
  if (missing.length === 0) return { needed: [], edits: [] };
  const text = missing.map(quote).join(', ');
  const edit = last ? { start: last.range[1], end: last.range[1], text: ', ' + text } : { start: property.value.range[0], end: property.value.range[1], text: '[' + text + ']' };
  return { needed: [], edits: [edit] };
}

/** Make sure a Playwright spec imports `req` from the support index it already imports from ('../../support' or '.../support/index.js'). */
function importReqEdit(ast) {
  const declaration = ast.body.find((node) => node.type === 'ImportDeclaration' && /(^|\/)support(\/index(\.js)?)?$/.test(node.source.value));
  if (!declaration) throw new SpecEditError('The spec does not import from playwright/support/index.js, so req() cannot be added. Add the import first.');
  if (declaration.specifiers.some((specifier) => specifier.local?.name === 'req')) return [];
  const last = declaration.specifiers.at(-1);
  return [{ start: last.range[1], end: last.range[1], text: ', req' }];
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const NEEDS_BUG = 'A suppression needs a bug id: the test has no req bugs, so name the bug that makes it fail.';

/** A suppression is time-boxed: `until` is a date, not before `since`. */
function assertTimeBoxed({ since, until }) {
  if (!until) throw new SpecEditError('A suppression needs an end date (until): the date its bug should be fixed by.');
  if (!DATE.test(until) || Number.isNaN(Date.parse(until))) throw new SpecEditError(`The end date must be YYYY-MM-DD, not "${until}".`);
  if (since && until < since) throw new SpecEditError(`The end date ${until} is before the start date ${since}.`);
}

/** A suppression points at a bug: the given ids, or the `bugs` the test's req already has. */
function assertHasBugs(object, bugs) {
  const hasBugs = object?.properties.some((property) => keyOf(property) === 'bugs');
  if (bugs.length === 0 && !hasBugs) throw new SpecEditError(NEEDS_BUG);
}

/** Edits to a req object literal the test already has: the missing bug ids, and `suppressed` added or replaced. */
function updateExistingReq(source, object, fields, bugs) {
  const { needed, edits: addBugs } = bugEdits(object, bugs);
  const suppressedEdits = upsertProperty(source, object, 'suppressed', suppressedText(fields));
  const bugsProperty = needed.length ? upsertProperty(source, object, 'bugs', `bugs: [${needed.map(quote).join(', ')}]`) : [];
  // Both inserts may land after the same last property; join them into one edit so their order is fixed.
  const sameSpot = bugsProperty[0]?.start === suppressedEdits[0].start && bugsProperty[0]?.end === suppressedEdits[0].end;
  if (sameSpot) return applyEdits(source, [...addBugs, { ...suppressedEdits[0], text: bugsProperty[0].text + suppressedEdits[0].text }]);
  return applyEdits(source, [...addBugs, ...bugsProperty, ...suppressedEdits]);
}

/** Edits that give a test with no req object literal a new one. */
function addNewReq({ source, ast, call, found, target, body, style }) {
  if (found?.call) return applyEdits(source, [{ start: found.call.range[0], end: found.call.range[1], text: `req(${body})` }]);
  if (found?.config) return applyEdits(source, [{ start: found.config.range[0] + 1, end: found.config.range[0] + 1, text: ` req: ${body},` }]);
  const callback = call.arguments[1];
  if (!callback) throw new SpecEditError(`The test "${target.it}" has no body to suppress.`);
  if (style === 'call') return applyEdits(source, [...importReqEdit(ast), { start: callback.range[0], end: callback.range[0], text: `req(${body}), ` }]);
  return applyEdits(source, [{ start: callback.range[0], end: callback.range[0], text: `{ req: ${body} }, ` }]);
}

/**
 * Suppress a test: add or replace `suppressed` in its req and add the bug ids to its `bugs`. A suppression is
 * time-boxed, so `until` is required.
 * @param {string} source The spec's text.
 * @param {{ file: string, context: string|string[], it: string }} target
 * @param {{ since: string, until: string, reason?: string, bugs: string[] }} fields
 * @returns {string} The changed text.
 */
function setSuppression(source, target, fields, style = REQ_STYLE) {
  assertTimeBoxed(fields);
  const bugs = (fields.bugs || []).filter(Boolean);
  const ast = parse(source);
  const call = locateTest(ast, target);
  const found = reqObject(call);
  const object = found?.object || null;
  assertHasBugs(object, bugs);
  if (object) return updateExistingReq(source, object, fields, bugs);
  const body = `{ bugs: [${bugs.map(quote).join(', ')}], ${suppressedText(fields)} }`;
  return addNewReq({ source, ast, call, found, target, body, style });
}

/** Edits that remove one property from an object literal with its separating comma. */
function removePropertyEdits(source, object, property) {
  const index = object.properties.indexOf(property);
  const next = object.properties[index + 1];
  const previous = object.properties[index - 1];
  if (next) return [{ start: property.range[0], end: next.range[0], text: '' }];
  if (previous) return [{ start: previous.range[1], end: property.range[1], text: '' }];
  return [{ start: object.range[0], end: object.range[1], text: '{}' }];
}

/**
 * Remove a test's suppression. The bug ids stay: the bug is still open until the bug log says otherwise. A req left
 * empty is removed with it.
 */
function removeSuppression(source, target) {
  const ast = parse(source);
  const call = locateTest(ast, target);
  const found = reqObject(call);
  const property = found?.object?.properties.find((entry) => keyOf(entry) === 'suppressed');
  if (!property) throw new SpecEditError(`The test "${target.it}" in ${target.file} is not suppressed in the spec. It may be suppressed on an enclosing block.`);
  if (found.object.properties.length > 1) return applyEdits(source, removePropertyEdits(source, found.object, property));
  // The req held only the suppression: remove the whole req argument or property.
  if (found.call) {
    const after = source.slice(found.call.range[1]).match(/^\s*,\s*/)[0].length;
    return applyEdits(source, [{ start: found.call.range[0], end: found.call.range[1] + after, text: '' }]);
  }
  if (found.config.properties.length > 1) return applyEdits(source, removePropertyEdits(source, found.config, found.property));
  const after = source.slice(found.config.range[1]).match(/^\s*,\s*/)[0].length;
  return applyEdits(source, [{ start: found.config.range[0], end: found.config.range[1] + after, text: '' }]);
}

/** Set a new `until` on an existing suppression, keeping its other fields. */
function extendSuppression(source, target, until) {
  const ast = parse(source);
  const call = locateTest(ast, target);
  const property = reqObject(call)?.object?.properties.find((entry) => keyOf(entry) === 'suppressed');
  if (!property || property.value.type !== 'ObjectExpression') throw new SpecEditError(`The test "${target.it}" in ${target.file} is not suppressed in the spec.`);
  return applyEdits(source, upsertProperty(source, property.value, 'until', `until: ${quote(until)}`));
}

// ---------------------------------------------------------------------------
// Disk
// ---------------------------------------------------------------------------

/**
 * Resolve a spec path from the ledger or the model to a file inside the workspace, refusing anything else. A path
 * with a leading slash is read from the workspace root: Mochawesome records specs as `/cypress/...`.
 */
function specPath(file, cwd = WORKSPACE) {
  const relative = String(file).replace(/^[/\\]+/, '');
  const resolved = path.resolve(cwd, relative);
  if (!resolved.startsWith(cwd + path.sep) || !resolved.endsWith('.spec.js')) throw new SpecEditError(`Not a spec file in this repository: ${file}`);
  return resolved;
}

/** Format changed specs with the repository's Prettier config, as the pre-commit hook would. */
function formatSpecs(files, cwd = WORKSPACE) {
  if (files.length === 0) return;
  try {
    execFileSync(process.execPath, [require.resolve('prettier/bin/prettier.cjs', { paths: [cwd] }), '--write', ...files], { cwd, stdio: 'ignore' });
  } catch {
    // Formatting is cosmetic: the edit is valid JavaScript either way, and the pre-commit hook formats again.
  }
}

/**
 * Apply one edit function to each target's spec and write the results. Every spec is changed in memory first, so one
 * failing target leaves all files untouched.
 * @param {Array<{ file: string }>} targets
 * @param {(source: string, target: object) => string} edit
 * @returns {string[]} The repository paths changed.
 */
function editSpecs(targets, edit, cwd = WORKSPACE) {
  const sources = new Map();
  for (const target of targets) {
    const file = specPath(target.file, cwd);
    const source = sources.has(file) ? sources.get(file) : fs.readFileSync(file, 'utf8');
    sources.set(file, edit(source, target));
  }
  for (const [file, source] of sources) fs.writeFileSync(file, source, 'utf8');
  formatSpecs([...sources.keys()], cwd);
  return [...sources.keys()].map((file) => path.relative(cwd, file).split(path.sep).join('/'));
}

module.exports = { suppressionsFromSpecs, loadSpecSuppressions, setSuppression, removeSuppression, extendSuppression, editSpecs, specPath, SpecEditError, REQ_STYLE };
