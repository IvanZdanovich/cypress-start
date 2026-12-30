/** Shared readers for `describe`, `context` and `it` calls, so every rule recognises the same forms of a block. */
const MODIFIERS = new Set(['skip', 'only']);

/**
 * The name and modifier of a call: `it(…)`, `it.skip(…)` and `it.only(…)` are all the block `it`.
 * @returns {{ name: string|null, modifier: string|null }}
 */
function blockOf(node) {
  if (node?.type !== 'CallExpression') return { name: null, modifier: null };
  const { callee } = node;
  if (callee.type === 'Identifier') return { name: callee.name, modifier: null };
  if (callee.type === 'MemberExpression' && callee.object.type === 'Identifier' && MODIFIERS.has(callee.property.name)) {
    return { name: callee.object.name, modifier: callee.property.name };
  }
  return { name: null, modifier: null };
}

/** The text of a string literal, or of a template literal without `${…}`, else null. */
function staticText(node) {
  if (node?.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node?.type === 'TemplateLiteral' && node.expressions.length === 0) return node.quasis[0].value.cooked;
  return null;
}

/**
 * The title of a block for a pattern check, with each `${…}` replaced by `XX`, which is valid in every title part.
 * Null when the title is not text or opens with `${…}`, because its Module.Sub part is then unknown until run time.
 */
function titlePattern(node) {
  const title = node.arguments[0];
  if (title?.type !== 'TemplateLiteral' || title.expressions.length === 0) return staticText(title);
  const parts = title.quasis.map((quasi) => quasi.value.cooked);
  return parts[0] === '' ? null : parts.join('XX');
}

module.exports = { blockOf, staticText, titlePattern };
