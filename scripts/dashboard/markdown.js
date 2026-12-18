/** Text safe inside a Markdown table cell or list item: no markup, no line breaks. */
function md(value) {
  return String(value ?? '')
    .replaceAll(/\s+/g, ' ')
    .replaceAll(/[\\`*_[\]<>|#]/g, (char) => `\\${char}`)
    .trim();
}

module.exports = { md };
