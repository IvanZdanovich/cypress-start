/**
 * Finds which properties of an object a file reads, for the rules that report (and remove) unused ones.
 * It works on text, so when a read cannot be tied to one key it counts the whole object as used.
 */
const DOTTED_PATH = /\b(\w+(?:\.\w+)+)\b/g;
const LITERAL_KEY = /\[\s*(['"`])(\w+)\1\s*]/g;
const COMPUTED_KEY = /\b(\w+(?:\.\w+)*)\[\s*[A-Za-z_$`]/g;
const DESTRUCTURING = /\{([^{}]*)\}\s*=\s*(\w+(?:\.\w+)*)/g;
const NESTED_DESTRUCTURING = /\}[\s,]*\}\s*=\s*(\w+(?:\.\w+)*)/g;

/** Add a path and all its prefixes of two or more segments. */
function addWithPrefixes(paths, dottedPath) {
  const parts = dottedPath.split('.');
  for (let length = 2; length <= parts.length; length++) paths.add(parts.slice(0, length).join('.'));
}

/** `{ title, rows: r, size = 1 } = page` reads page.title, page.rows and page.size; `...rest` may read any key. */
function addDestructured(paths, keys, source) {
  for (const entry of keys.split(',').map((item) => item.trim())) {
    const key = entry.match(/^\w+/)?.[0];
    if (entry.startsWith('...') || entry.startsWith('[')) paths.add(`${source}.*`);
    else if (key) addWithPrefixes(paths, `${source}.${key}`);
  }
}

/**
 * @param {string} content
 * @returns {Set<string>} dotted paths read in the file; `page.*` means any key of `page`.
 */
function collectReferencePaths(content) {
  const paths = new Set();
  // `page?.title`, `page['title']` and `page?.['title']` read the same path as `page.title`.
  const text = content.replaceAll('?.[', '[').replaceAll('?.', '.').replace(LITERAL_KEY, '.$2');
  for (const [, dottedPath] of text.matchAll(DOTTED_PATH)) addWithPrefixes(paths, dottedPath);
  for (const [, source] of text.matchAll(COMPUTED_KEY)) paths.add(`${source}.*`);
  for (const [, keys, source] of text.matchAll(DESTRUCTURING)) addDestructured(paths, keys, source);
  for (const [, source] of text.matchAll(NESTED_DESTRUCTURING)) paths.add(`${source}.*`);
  return paths;
}

/** True when the path is read directly, or through a computed key or rest element of an object that holds it. */
function isReferenced(paths, dottedPath) {
  if (paths.has(dottedPath)) return true;
  const parts = dottedPath.split('.');
  return parts.some((_part, index) => index > 0 && paths.has(`${parts.slice(0, index).join('.')}.*`));
}

/**
 * Lines that hold one whole `key: value` entry, the only ones a fix may remove: removing the first line of a longer
 * value would leave a file that does not parse.
 * @returns {{ onProperty: (node: object) => void, isWholeEntry: (line: number) => boolean }}
 */
function trackSingleLineEntries(sourceCode) {
  const lines = new Set();
  return {
    onProperty(node) {
      const { start, end } = node.loc;
      const text = sourceCode.lines[start.line - 1];
      const after = text.slice(end.column).trim();
      const isAlone = text.slice(0, start.column).trim() === '' && /^,?\s*(\/\/.*)?$/.test(after);
      if (start.line === end.line && isAlone) lines.add(start.line);
    },
    isWholeEntry: (line) => lines.has(line),
  };
}

/** A fix that removes the line, or null when the line is not one whole entry. */
function removeEntryLine(sourceCode, entries, line) {
  if (!entries.isWholeEntry(line)) return null;
  return (fixer) => fixer.removeRange([sourceCode.getIndexFromLoc({ line, column: 0 }), sourceCode.getIndexFromLoc({ line: line + 1, column: 0 })]);
}

module.exports = { collectReferencePaths, isReferenced, trackSingleLineEntries, removeEntryLine };
