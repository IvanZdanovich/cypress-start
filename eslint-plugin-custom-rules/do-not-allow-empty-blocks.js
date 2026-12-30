const { blockOf, titlePattern } = require('./_spec-blocks.js');
const { isSpecFile } = require('./_spec-files.js');

module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description: 'disallow empty it blocks',
      category: 'Best Practices',
      recommended: true,
    },
    schema: [], // no options
  },
  create(context) {
    if (!isSpecFile(context.filename)) return {};
    return {
      CallExpression(node) {
        const { name, modifier } = blockOf(node);
        if (!['it', 'context'].includes(name)) return;
        // An empty it.skip records a check that is not written yet, so the reports list it as not implemented.
        if (name === 'it' && modifier === 'skip') return;
        const args = node.arguments;

        // Allow empty context blocks whose title starts with 'STATE:' — they serve as
        // descriptive phase separators in long test scenarios.
        if (name === 'context' && titlePattern(node)?.startsWith('STATE:')) {
          return;
        }

        const callback = args[args.length - 1];
        if (!callback || callback.type === 'ArrowFunctionExpression' || callback.type === 'FunctionExpression') {
          if (
            !callback ||
            (callback.body.type === 'BlockStatement' &&
              callback.body.body.every((statement) => statement.type === 'EmptyStatement' || (statement.type === 'ExpressionStatement' && statement.expression.type === 'Literal' && typeof statement.expression.value === 'string')))
          ) {
            context.report({
              node,
              message: 'Empty it/context block is not allowed.',
            });
          }
        } else if (args.length === 1 || (args.length === 2 && args[1].type === 'ObjectExpression')) {
          context.report({
            node,
            message: 'Empty it/context/context.skip block with only title or title and config object is not allowed.',
          });
        }
      },
    };
  },
};
