/**
 * ESLint rule: verify-req-config
 *
 * When an `it()`/`describe()`/`context()` block (including .skip and .only variants) has a Cypress config object with a
 * `req` property, validates all fields inside that object.
 *
 * The config object and the `req` property are both optional.
 * When present, `req` must be an object containing only the allowed fields.
 *
 * Allowed fields inside `req` (all optional):
 *   - p             — 'P1' | 'P2' | 'P3'  (omit when P2 — that is the default)
 *   - preconditions — non-empty array of non-empty strings.
 *   - refs          — non-empty array of valid HTTP/HTTPS URLs.
 *   - bugs          — non-empty array of BUG-CONTEXT-NNN strings or valid URLs; context is uppercase alphanumeric.
 *   - note          — non-empty string comment about the checks in this block.
 *   - suppressed    — { since: 'YYYY-MM-DD', until: 'YYYY-MM-DD', reason?: string }: a known failure kept out of the
 *                     flaky result rate until `until`, which is required and not before `since`; needs `bugs` in the
 *                     same block.
 *
 * Any field name other than the six above is reported as unknown.
 *
 * Valid examples:
 *   it('title', { req: {} }, () => {})
 *   it('title', { req: { p: 'P1' } }, () => {})
 *   it('title', { req: { p: 'P1', preconditions: ['booking created via POST'] } }, () => {})
 *   it('title', { req: { p: 'P1', bugs: ['BUG-BOOKING-002'] } }, () => {})
 *   it('title', { req: { p: 'P1', bugs: ['https://jira.example.com/browse/PROJ-123'] } }, () => {})
 *   it('title', { req: { p: 'P1', refs: ['https://jira.example.com/browse/PROJ-123'] } }, () => {})
 *   it('title', { req: { note: 'asserts current behaviour pending BUG-BOOKING-002 fix' } }, () => {})
 */
const { isSpecFile } = require('./_spec-files.js');
module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description: 'When { req: {...} } is provided in an it/describe/context block, validates p, preconditions, refs, bugs and rejects unknown fields',
      category: 'Best Practices',
      recommended: true,
    },
    schema: [],
  },
  create(context) {
    if (!isSpecFile(context.filename)) return {};
    const VALID_PRIORITIES = ['P1', 'P2', 'P3'];
    const KNOWN_FIELDS = ['p', 'preconditions', 'refs', 'bugs', 'note', 'suppressed'];
    const SUPPRESSED_FIELDS = ['since', 'until', 'reason'];
    const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
    const BUG_ID_PATTERN = /^BUG-[A-Z0-9]+-\d{3}$/;
    const URL_PATTERN = /^https?:\/\/.+/;

    function getStaticValue(node) {
      if (!node) return undefined;
      if (node.type === 'Literal') return node.value;
      return undefined;
    }

    const report = (node, message) => context.report({ node, message });
    // A spread (`...common`) may hold any field, so nothing is reported as missing next to one.
    const isSpread = (property) => property.type === 'SpreadElement';
    const isStringLiteral = (node) => node?.type === 'Literal' && typeof node.value === 'string';

    /** A non-empty array literal, each of its entries checked by `checkEntry`; `shape` is the message for a non-array. */
    function checkArray(prop, name, shape, checkEntry) {
      const node = prop.value;
      if (node.type !== 'ArrayExpression') return report(prop, shape);
      if (node.elements.length === 0) return report(prop, `req.${name} must not be an empty array.`);
      // A hole such as [,] has no node of its own, so it is reported on the array.
      node.elements.forEach((element) => (element ? checkEntry(element) : report(prop, `req.${name} must not have empty entries.`)));
    }

    function checkPriority(prop) {
      const pVal = getStaticValue(prop.value);
      if (pVal !== undefined && !VALID_PRIORITIES.includes(pVal)) report(prop, `req.p must be one of: ${VALID_PRIORITIES.join(', ')}. Got: "${pVal}".`);
    }

    function checkPreconditions(prop) {
      checkArray(prop, 'preconditions', "req.preconditions must be an array of strings, e.g. preconditions: ['booking created via POST'].", (element) => {
        if (!isStringLiteral(element)) report(element, 'Each entry in req.preconditions must be a string literal.');
        else if (element.value.trim() === '') report(element, 'req.preconditions entries must not be empty strings.');
      });
    }

    function checkRefs(prop) {
      checkArray(prop, 'refs', "req.refs must be an array of URLs, e.g. refs: ['https://jira.example.com/browse/PROJ-123'].", (element) => {
        if (!isStringLiteral(element)) report(element, 'Each entry in req.refs must be a string literal URL.');
        else if (!URL_PATTERN.test(element.value)) report(element, `req.refs entries must be valid HTTP/HTTPS URLs. Got: "${element.value}".`);
      });
    }

    function checkBugs(prop) {
      checkArray(prop, 'bugs', "req.bugs must be an array, e.g. bugs: ['BUG-BOOKING-002'].", (element) => {
        const val = getStaticValue(element);
        if (val !== undefined && !BUG_ID_PATTERN.test(val) && !URL_PATTERN.test(val)) {
          report(element, `req.bugs entries must match BUG-CONTEXT-NNN format, where CONTEXT is uppercase alphanumeric, or be a valid URL. Got: "${val}".`);
        }
      });
    }

    function checkNote(prop) {
      if (!isStringLiteral(prop.value)) report(prop, "req.note must be a string literal, e.g. note: 'asserts current behaviour pending fix'.");
      else if (prop.value.value.trim() === '') report(prop, 'req.note must not be an empty string.');
    }

    /** True for a real calendar date: Date.parse alone accepts 2026-02-31 and reads it as 3 March. */
    function isCalendarDate(value) {
      const time = DATE_PATTERN.test(value) ? Date.parse(value) : NaN;
      return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
    }

    /** The `YYYY-MM-DD` value of a suppressed date field, reporting one that is not a date; undefined when absent or invalid. */
    function suppressedDate(fields, key) {
      if (!fields[key]) return undefined;
      const value = getStaticValue(fields[key].value);
      if (typeof value === 'string' && isCalendarDate(value)) return value;
      report(fields[key], `req.suppressed.${key} must be a date string 'YYYY-MM-DD'.`);
      return undefined;
    }

    /** A known failure kept out of the flaky report: dated, time-boxed by a required `until`, and explained by `bugs`. */
    function checkSuppressed(prop, reqProps, reqHasSpread) {
      if (prop.value.type !== 'ObjectExpression') {
        report(prop, "req.suppressed must be an object, e.g. suppressed: { since: '2026-12-07', until: '2027-01-06', reason: '...' }.");
        return;
      }
      const fields = Object.fromEntries(prop.value.properties.filter((field) => field.key).map((field) => [field.key.name || field.key.value, field]));
      for (const key of Object.keys(fields).filter((name) => !SUPPRESSED_FIELDS.includes(name))) {
        report(fields[key], `Unknown field "${key}" in req.suppressed. Allowed fields: ${SUPPRESSED_FIELDS.join(', ')}.`);
      }
      const hasSpread = prop.value.properties.some(isSpread);
      const since = suppressedDate(fields, 'since');
      const until = suppressedDate(fields, 'until');
      if (!fields.since && !hasSpread) report(prop, "req.suppressed.since is required: the date the failure was suppressed, 'YYYY-MM-DD'.");
      if (!fields.until && !hasSpread) report(prop, "req.suppressed.until is required: a suppression is time-boxed, so give the date its bug should be fixed by, 'YYYY-MM-DD'.");
      if (since && until && until < since) report(fields.until, 'req.suppressed.until must not be before req.suppressed.since.');
      const reason = fields.reason && getStaticValue(fields.reason.value);
      if (fields.reason && (typeof reason !== 'string' || reason.trim() === '')) report(fields.reason, 'req.suppressed.reason must be a non-empty string literal.');
      if (!reqProps.bugs && !reqHasSpread) report(prop, "req.suppressed needs req.bugs in the same block: name the bug that makes the test fail, e.g. bugs: ['BUG-CART-001'].");
    }

    const FIELD_CHECKS = { p: checkPriority, preconditions: checkPreconditions, refs: checkRefs, bugs: checkBugs, note: checkNote, suppressed: checkSuppressed };

    /** Validate each field of a req object literal and reject unknown ones. */
    function checkReqFields(reqObject) {
      const reqProps = Object.fromEntries(reqObject.properties.filter((prop) => !isSpread(prop)).map((prop) => [prop.key.name || prop.key.value, prop]));
      for (const [key, prop] of Object.entries(reqProps)) {
        if (FIELD_CHECKS[key]) FIELD_CHECKS[key](prop, reqProps, reqObject.properties.some(isSpread));
        else report(prop, `Unknown field "${key}" in req. Allowed fields: ${KNOWN_FIELDS.join(', ')}.`);
      }
    }

    function checkReqConfigBlock(node) {
      const args = node.arguments;

      // Cypress/Mocha signature: block(title, [config], fn)
      // config is the second argument when it is an ObjectExpression
      let configArg = null;
      if (args.length >= 2 && args[1].type === 'ObjectExpression') {
        configArg = args[1];
      }

      // config object and req property are both optional — only validate if present
      if (!configArg) return;

      const reqProp = configArg.properties.find((prop) => prop.key && (prop.key.name === 'req' || prop.key.value === 'req'));

      if (!reqProp) return;

      // ── req must be an object ───────────────────────────────────────────────
      if (reqProp.value.type !== 'ObjectExpression') {
        context.report({
          node: reqProp,
          message: '"req" must be an object literal, e.g. { req: {} } or { req: { p: \'P1\' } }.',
        });
        return;
      }

      checkReqFields(reqProp.value);
    }

    return {
      'CallExpression[callee.name="it"], CallExpression[callee.name="describe"], CallExpression[callee.name="context"]'(node) {
        checkReqConfigBlock(node);
      },
      'CallExpression[callee.object.name="it"][callee.property.name="skip"], CallExpression[callee.object.name="describe"][callee.property.name="skip"], CallExpression[callee.object.name="context"][callee.property.name="skip"]'(node) {
        checkReqConfigBlock(node);
      },
      'CallExpression[callee.object.name="it"][callee.property.name="only"], CallExpression[callee.object.name="describe"][callee.property.name="only"], CallExpression[callee.object.name="context"][callee.property.name="only"]'(node) {
        checkReqConfigBlock(node);
      },
    };
  },
};
