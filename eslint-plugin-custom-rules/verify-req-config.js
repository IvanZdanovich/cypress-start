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
 *   - suppressed    — { since: 'YYYY-MM-DD', until?: 'YYYY-MM-DD', reason?: string }: a known failure kept out of the
 *                     flaky report; needs `bugs` in the same block.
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

      const reqProps = {};
      for (const prop of reqProp.value.properties) {
        const key = prop.key.name || prop.key.value;
        reqProps[key] = prop;
      }

      // ── Reject unknown fields ───────────────────────────────────────────────
      for (const key of Object.keys(reqProps)) {
        if (!KNOWN_FIELDS.includes(key)) {
          context.report({
            node: reqProps[key],
            message: `Unknown field "${key}" in req. Allowed fields: ${KNOWN_FIELDS.join(', ')}.`,
          });
        }
      }

      // ── Validate p (priority) ───────────────────────────────────────────────
      if (reqProps.p) {
        const pVal = getStaticValue(reqProps.p.value);
        if (pVal !== undefined && !VALID_PRIORITIES.includes(pVal)) {
          context.report({
            node: reqProps.p,
            message: `req.p must be one of: ${VALID_PRIORITIES.join(', ')}. Got: "${pVal}".`,
          });
        }
      }

      // ── Validate preconditions (non-empty array of non-empty string literals) ─
      if (reqProps.preconditions) {
        const precNode = reqProps.preconditions.value;
        if (precNode.type !== 'ArrayExpression') {
          context.report({
            node: reqProps.preconditions,
            message: "req.preconditions must be an array of strings, e.g. preconditions: ['booking created via POST'].",
          });
        } else if (precNode.elements.length === 0) {
          context.report({
            node: reqProps.preconditions,
            message: 'req.preconditions must not be an empty array.',
          });
        } else {
          for (const element of precNode.elements) {
            const val = getStaticValue(element);
            if (element.type !== 'Literal' || typeof val !== 'string') {
              context.report({
                node: element,
                message: 'Each entry in req.preconditions must be a string literal.',
              });
            } else if (val.trim() === '') {
              context.report({
                node: element,
                message: 'req.preconditions entries must not be empty strings.',
              });
            }
          }
        }
      }

      // ── Validate refs (non-empty array of valid HTTP/HTTPS URLs) ───────────
      if (reqProps.refs) {
        const refsNode = reqProps.refs.value;
        if (refsNode.type !== 'ArrayExpression') {
          context.report({
            node: reqProps.refs,
            message: "req.refs must be an array of URLs, e.g. refs: ['https://jira.example.com/browse/PROJ-123'].",
          });
        } else if (refsNode.elements.length === 0) {
          context.report({
            node: reqProps.refs,
            message: 'req.refs must not be an empty array.',
          });
        } else {
          for (const element of refsNode.elements) {
            const val = getStaticValue(element);
            if (element.type !== 'Literal' || typeof val !== 'string') {
              context.report({
                node: element,
                message: 'Each entry in req.refs must be a string literal URL.',
              });
            } else if (!URL_PATTERN.test(val)) {
              context.report({
                node: element,
                message: `req.refs entries must be valid HTTP/HTTPS URLs. Got: "${val}".`,
              });
            }
          }
        }
      }

      // ── Validate bugs (non-empty array of BUG-CONTEXT-NNN strings or URLs) ───
      if (reqProps.bugs) {
        const bugsNode = reqProps.bugs.value;
        if (bugsNode.type !== 'ArrayExpression') {
          context.report({
            node: reqProps.bugs,
            message: "req.bugs must be an array, e.g. bugs: ['BUG-BOOKING-002'].",
          });
        } else if (bugsNode.elements.length === 0) {
          context.report({
            node: reqProps.bugs,
            message: 'req.bugs must not be an empty array.',
          });
        } else {
          for (const element of bugsNode.elements) {
            const val = getStaticValue(element);
            if (val !== undefined && !BUG_ID_PATTERN.test(val) && !URL_PATTERN.test(val)) {
              context.report({
                node: element,
                message: `req.bugs entries must match BUG-CONTEXT-NNN format, where CONTEXT is uppercase alphanumeric, or be a valid URL. Got: "${val}".`,
              });
            }
          }
        }
      }

      // ── Validate note (non-empty string literal) ────────────────────────────
      if (reqProps.note) {
        const noteVal = getStaticValue(reqProps.note.value);
        if (reqProps.note.value.type !== 'Literal' || typeof noteVal !== 'string') {
          context.report({
            node: reqProps.note,
            message: "req.note must be a string literal, e.g. note: 'asserts current behaviour pending fix'.",
          });
        } else if (noteVal.trim() === '') {
          context.report({
            node: reqProps.note,
            message: 'req.note must not be an empty string.',
          });
        }
      }

      // ── Validate suppressed (a known failure kept out of the flaky report until a fix) ──
      if (reqProps.suppressed) {
        const suppressedNode = reqProps.suppressed.value;
        if (suppressedNode.type !== 'ObjectExpression') {
          context.report({ node: reqProps.suppressed, message: "req.suppressed must be an object, e.g. suppressed: { since: '2026-12-07', until: '2027-01-06', reason: '...' }." });
        } else {
          const fields = Object.fromEntries(suppressedNode.properties.filter((prop) => prop.key).map((prop) => [prop.key.name || prop.key.value, prop]));
          for (const key of Object.keys(fields)) {
            if (!SUPPRESSED_FIELDS.includes(key)) context.report({ node: fields[key], message: `Unknown field "${key}" in req.suppressed. Allowed fields: ${SUPPRESSED_FIELDS.join(', ')}.` });
          }
          const dateOf = (key) => {
            if (!fields[key]) return undefined;
            const value = getStaticValue(fields[key].value);
            if (typeof value !== 'string' || !DATE_PATTERN.test(value) || Number.isNaN(Date.parse(value))) {
              context.report({ node: fields[key], message: `req.suppressed.${key} must be a date string 'YYYY-MM-DD'.` });
              return undefined;
            }
            return value;
          };
          const since = dateOf('since');
          const until = dateOf('until');
          if (!fields.since) context.report({ node: reqProps.suppressed, message: "req.suppressed.since is required: the date the failure was suppressed, 'YYYY-MM-DD'." });
          if (since && until && until < since) context.report({ node: fields.until, message: 'req.suppressed.until must not be before req.suppressed.since.' });
          if (fields.reason) {
            const reason = getStaticValue(fields.reason.value);
            if (typeof reason !== 'string' || reason.trim() === '') context.report({ node: fields.reason, message: 'req.suppressed.reason must be a non-empty string literal.' });
          }
          if (!reqProps.bugs) context.report({ node: reqProps.suppressed, message: "req.suppressed needs req.bugs in the same block: name the bug that makes the test fail, e.g. bugs: ['BUG-CART-001']." });
        }
      }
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
