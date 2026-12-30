const { isSpecFile } = require('./_spec-files.js');
const { blockOf, titlePattern } = require('./_spec-blocks.js');
const describeBlockTitlePattern = /^([A-Z][a-zA-Z]+\.){0,5}([A-Z][a-zA-Z]+): Given .{1,200}(?<!\s)$/;
const contextBlockTitlePattern = /^([A-Z][a-zA-Z]+\.){1,6}[A-Z]{1,15}: When .{1,200}(?<!\s)$/;
const itBlockTitlePattern = /^([A-Z][a-zA-Z]+\.){1,6}[A-Z]{1,15}: Then .{1,200}(?<!\s)$/;
const PATTERNS = { describe: describeBlockTitlePattern, context: contextBlockTitlePattern, it: itBlockTitlePattern };

module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description: 'verify titles of describe, context, and it blocks follow appropriate patterns',
      category: 'Best Practices',
      recommended: true,
    },
    schema: [], // no options
  },

  create(context) {
    if (!isSpecFile(context.filename)) return {};
    return {
      CallExpression(node) {
        const { name } = blockOf(node);
        if (!Object.hasOwn(PATTERNS, name)) return;
        const title = titlePattern(node);
        if (!title || (name === 'context' && title.startsWith('STATE:'))) return;
        if (!PATTERNS[name].test(title)) {
          context.report({
            node,
            message: `Title "${title}" does not follow the pattern. \nPattern: ${PATTERNS[name]}.`,
          });
        }
      },
    };
  },
};
