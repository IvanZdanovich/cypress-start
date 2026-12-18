/**
 * ESLint rule: enforce-single-describe
 *
 * A spec file holds exactly one top-level `describe` (the Given); its `context` blocks are the When steps and its
 * `it` blocks the Then outcomes. A second top-level describe is a second scenario with its own state and setup, so it
 * belongs in its own spec file. An `it` placed directly in the describe skips the When and hides its precondition.
 */
const { isSpecFile } = require('./_spec-files.js');
const BLOCK_NAMES = new Set(['describe', 'context', 'it']);
const MODIFIERS = new Set(['skip', 'only']);

/** Returns 'describe' | 'context' | 'it' for describe(...), context.skip(...), it.only(...) and similar, else null. */
function blockName(node) {
  if (node?.type !== 'CallExpression') return null;
  const { callee } = node;
  if (callee.type === 'Identifier' && BLOCK_NAMES.has(callee.name)) return callee.name;
  if (callee.type === 'MemberExpression' && callee.object.type === 'Identifier' && BLOCK_NAMES.has(callee.object.name) && MODIFIERS.has(callee.property.name)) {
    return callee.object.name;
  }
  return null;
}

function titleOf(node) {
  const arg = node.arguments[0];
  if (arg?.type === 'Literal') return String(arg.value);
  if (arg?.type === 'TemplateLiteral') return arg.quasis.map((quasi) => quasi.value.cooked).join('${…}');
  return '';
}

module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description: 'allow exactly one top-level describe (Given) per spec file, with context (When) and it (Then) blocks nested in it',
      category: 'Best Practices',
      recommended: true,
    },
    schema: [],
    messages: {
      secondDescribe: 'Only one top-level describe is allowed per spec file. Move "{{title}}" to its own spec file.',
      itOutsideContext: 'Place it "{{title}}" inside a context (When) block of the describe (Given).',
      helperOutsideContext: 'Call the helper that declares it "{{title}}" inside a context (When) block, and call it at least once.',
    },
  },
  create(context) {
    if (!isSpecFile(context.filename)) return {};
    const isBlockCallback = (fn) => fn.parent?.type === 'CallExpression' && blockName(fn.parent) !== null && fn.parent.arguments.includes(fn);
    const insideContext = (node) => context.sourceCode.getAncestors(node).some((ancestor) => blockName(ancestor) === 'context');
    // The variable a named helper (`function helper() {}` or `const helper = () => {}`) is bound to, else null.
    const helperDeclaration = (fn) => {
      if (fn.type === 'FunctionDeclaration') return fn;
      return fn.parent?.type === 'VariableDeclarator' && fn.parent.init === fn ? fn.parent : null;
    };
    const helperVariable = (fn) => {
      const declaration = helperDeclaration(fn);
      return declaration ? (context.sourceCode.getDeclaredVariables(declaration)[0] ?? null) : null;
    };
    // An `it` declared in a helper function is placed by the helper's callers, so the helper must be called, and every call must sit in a context.
    const helperCallsAreInContext = (fn) => {
      const variable = helperVariable(fn);
      if (!variable) return false;
      const reads = variable.references.filter((reference) => !reference.init && !reference.isWrite());
      return reads.length > 0 && reads.every(({ identifier }) => identifier.parent?.type === 'CallExpression' && identifier.parent.callee === identifier && insideContext(identifier.parent));
    };
    const enclosingHelper = (node) => {
      const fn = context.sourceCode.getAncestors(node).findLast((ancestor) => /Function/.test(ancestor.type));
      return fn && !isBlockCallback(fn) ? fn : null;
    };
    let topLevelDescribes = 0;
    return {
      CallExpression(node) {
        const name = blockName(node);
        if (!name) return;
        const ancestors = context.sourceCode.getAncestors(node).map(blockName).filter(Boolean);
        if (name === 'describe' && ancestors.length === 0) {
          topLevelDescribes += 1;
          if (topLevelDescribes > 1) context.report({ node, messageId: 'secondDescribe', data: { title: titleOf(node) } });
        }
        if (name === 'it' && !ancestors.includes('context')) {
          const helper = enclosingHelper(node);
          if (!helper) context.report({ node, messageId: 'itOutsideContext', data: { title: titleOf(node) } });
          else if (!helperCallsAreInContext(helper)) context.report({ node, messageId: 'helperOutsideContext', data: { title: titleOf(node) } });
        }
      },
    };
  },
};
