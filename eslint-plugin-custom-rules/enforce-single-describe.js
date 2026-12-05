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
    },
  },
  create(context) {
    if (!isSpecFile(context.filename)) return {};
    const isBlockCallback = (fn) => fn.parent?.type === 'CallExpression' && blockName(fn.parent) !== null && fn.parent.arguments.includes(fn);
    // An `it` declared in a helper function is placed by the helper's callers, so only a block callback counts.
    const isInHelperFunction = (node) => {
      const fn = context.sourceCode.getAncestors(node).findLast((ancestor) => /Function/.test(ancestor.type));
      return Boolean(fn) && !isBlockCallback(fn);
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
        if (name === 'it' && !ancestors.includes('context') && !isInHelperFunction(node)) {
          context.report({ node, messageId: 'itOutsideContext', data: { title: titleOf(node) } });
        }
      },
    };
  },
};
