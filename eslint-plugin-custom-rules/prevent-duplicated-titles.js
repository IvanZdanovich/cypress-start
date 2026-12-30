const { isSpecFile } = require('./_spec-files.js');
const { blockOf, staticText } = require('./_spec-blocks.js');

module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description: 'disallow duplicated titles in describe and context blocks',
      category: 'Best Practices',
      recommended: true,
    },
    schema: [], // no options
  },
  create(context) {
    if (!isSpecFile(context.filename)) return {};
    const globalTitles = new Set();

    function checkForDuplicate(node) {
      const title = staticText(node.arguments[0]);
      if (title && globalTitles.has(title)) {
        context.report({
          node,
          message: `Duplicate title "${title}" is not allowed.`,
        });
      } else if (title) {
        globalTitles.add(title);
      }
    }

    return {
      CallExpression(node) {
        if (['describe', 'context'].includes(blockOf(node).name)) checkForDuplicate(node);
      },
    };
  },
};
