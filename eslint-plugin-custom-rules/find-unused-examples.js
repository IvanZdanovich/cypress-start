const path = require('path');
const { walkCached, readParsedCached } = require('./_scan-cache.js');

// ---------------------------------------------------------------------------
// Module-level caches — persist for the entire ESLint process so that directory
// walking and file I/O are paid at most once, yet are re-validated against the
// filesystem via mtime so a long-lived ESLint daemon never serves stale results.
// ---------------------------------------------------------------------------

/** @type {{paths: string[]|null, dirMtimes: Map<string, number>|null}} */
const fileListState = { paths: null, dirMtimes: null };

/**
 * Per-file reference index, keyed by file path and validated by mtime.
 * @type {Map<string, {mtimeMs: number, value: {aliases: Map<string,string>, pathSet: Set<string>}}>}
 */
const cachedFileIndexes = new Map();

// ---------------------------------------------------------------------------

/**
 * Return (and cache) the list of test/command JS files to scan.
 * The directory tree is walked only when a scanned directory changes.
 * @param {string} workspaceRoot
 * @returns {string[]}
 */
function getTestFilePaths(workspaceRoot) {
  const testDirs = [path.join(workspaceRoot, 'cypress', 'integration'), path.join(workspaceRoot, 'cypress', 'e2e'), path.join(workspaceRoot, 'cypress', 'commands')];
  return walkCached(fileListState, testDirs, (name) => name.endsWith('.js') && !name.endsWith('.examples.js'));
}

/**
 * Build a reference index for a single test/command file's content.
 *
 * The index contains:
 *   - aliases: Map<originalExportName, localName> — from named import statements
 *   - pathSet: Set<string> — every dotted-path reference found in the file,
 *     PLUS all its dot-prefixes (length ≥ 2).
 *
 * Storing prefixes lets us answer "is `a.b.c` referenced anywhere in this file?"
 * with a single O(1) Set.has() call, which replicates the \b…\b regex semantics
 * (a word boundary exists between the last identifier and a following `.`, so the
 * original regex also matched when the path was a prefix of a longer chain).
 *
 * @param {string} content
 * @returns {{aliases: Map<string,string>, pathSet: Set<string>}}
 */
function parseExampleIndex(content) {
  // --- Import alias resolution ---
  // Matches: import { originalName as alias } from '...'
  //      or: import { originalName } from '...'
  const aliases = new Map();
  // Match every `originalName as aliasName` pair anywhere in the file
  // (covers multi-import statements like `import { a as x, b as y } from '...'`)
  const importAliasRegex = /\b(\w+)\s+as\s+(\w+)\b/g;
  // Also match plain named imports (no alias) inside import braces
  const importBlockRegex = /import\s*\{([^}]+)}/g;
  let match;
  while ((match = importAliasRegex.exec(content)) !== null) {
    aliases.set(match[1], match[2]);
  }
  while ((match = importBlockRegex.exec(content)) !== null) {
    const block = match[1];
    const items = block.split(',');
    for (const item of items) {
      const parts = item.trim().split(' as ');
      if (parts.length === 1) {
        const name = parts[0].trim();
        if (name && !aliases.has(name)) {
          aliases.set(name, name);
        }
      }
    }
  }

  // --- Dotted-path reference extraction ---
  // For every `word.word[.word…]` chain, add the full path AND all its
  // prefixes (≥ 2 segments) to the set so that prefix lookups work.
  // Uses incremental string building instead of slice+join per prefix.
  const pathSet = new Set();
  const dotPathRegex = /\b(\w+(?:\.\w+)+)\b/g;
  while ((match = dotPathRegex.exec(content)) !== null) {
    const parts = match[1].split('.');
    let prefix = parts[0];
    for (let i = 1; i < parts.length; i++) {
      prefix += '.' + parts[i];
      pathSet.add(prefix);
    }
  }

  return { aliases, pathSet };
}

/**
 * Return the mtime-cached reference index for a test/command file.
 * @param {string} filePath
 * @returns {{aliases: Map<string,string>, pathSet: Set<string>} | null}
 */
function buildFileIndex(filePath) {
  return readParsedCached(cachedFileIndexes, filePath, parseExampleIndex);
}

// ---------------------------------------------------------------------------

// The words that may open a method of an examples object, in order: `async *items() {`, `get name() {`, `set name(v) {`.
const METHOD_PREFIXES = ['async ', 'get ', 'set ', '*'];

/** True when a trimmed line opens a getter, setter or method: `get name() {`, `async build(overrides) {`. */
function opensMethod(trimmedLine) {
  const name = METHOD_PREFIXES.reduce((rest, prefix) => (rest.startsWith(prefix) ? rest.slice(prefix.length).trimStart() : rest), trimmedLine);
  return /^\w+\s*\([^)]*\)\s*\{/.test(name);
}

/** True when a line opens as many braces as it closes, as a one-line method `get x() { return 1; },` does. */
function bracesBalanced(text) {
  return text.split('{').length === text.split('}').length;
}

/**
 * Extract all integration-examples instances from integration-examples files
 * Supports named exported object examples
 * Uses indentation-based tracking for accurate structure detection
 * The bodies of getters, setters and methods are code, not example data, so their object keys are not collected.
 */
/** Pop the stack entries at or deeper than `indent`, keeping the export itself. */
function popTo(stack, indent) {
  while (stack.length > 1 && stack.at(-1).indent >= indent) stack.pop();
}

/**
 * Skip the body of a getter, setter or method: true while inside one, or on the line that opens it.
 * @param {{ exportName: string|null, methodIndent: number|null }} state
 */
function skipsMethodBody(state, line, trimmedLine) {
  if (state.methodIndent !== null) {
    // The body ends at the closing brace on the method's own indentation.
    if (trimmedLine.startsWith('}') && line.search(/\S/) <= state.methodIndent) state.methodIndent = null;
    return true;
  }
  if (!state.exportName || !opensMethod(trimmedLine)) return false;
  if (!bracesBalanced(trimmedLine)) state.methodIndent = line.search(/\S/);
  return true;
}

/** A closing brace line: leave the nested objects it closes, and the export when it closes that. */
function closeBlock(state, line, trimmedLine) {
  popTo(state.indentStack, line.search(/\S/));
  if (trimmedLine === '};' && state.indentStack.length === 1) {
    state.exportName = null;
    state.indentStack.length = 0;
  }
}

/** Record a `key:` line under its full path, and enter it when it opens an object. */
function addKey(state, instances, { line, trimmedLine, index, filename }) {
  const keyMatch = trimmedLine.match(/^(\w+):\s*/);
  if (!keyMatch) return;
  const key = keyMatch[1];
  const currentIndent = line.search(/\S/);
  popTo(state.indentStack, currentIndent);
  const fullPath = [...state.indentStack.map((item) => item.name), key].join('.');
  const isParentObject = /:\s*\{/.test(trimmedLine);
  instances.set(fullPath, { line: index + 1, key, isParent: isParentObject, path: fullPath, exportName: state.exportName, filename });
  // An object opened on this line (not an empty one) holds the keys that follow.
  if (isParentObject && !/\{\s*}/.test(trimmedLine)) state.indentStack.push({ name: key, indent: currentIndent });
}

function extractTestDataInstances(sourceCode, filename) {
  const instances = new Map();
  const state = { exportName: null, indentStack: [], methodIndent: null };

  sourceCode.split('\n').forEach((line, index) => {
    const trimmedLine = line.trim();
    // Skip empty lines, comments, and the bodies of getters, setters and methods
    if (!trimmedLine || trimmedLine.startsWith('//') || skipsMethodBody(state, line, trimmedLine)) return;

    // Detect named exports: export const exportName = {
    const namedExportMatch = trimmedLine.match(/^export\s+const\s+(\w+)\s*=\s*\{/);
    if (namedExportMatch) {
      state.exportName = namedExportMatch[1];
      state.indentStack = [{ name: state.exportName, indent: line.search(/\S/) }];
      return;
    }
    if (!state.exportName) return;
    if (trimmedLine.startsWith('}')) closeBlock(state, line, trimmedLine);
    else addKey(state, instances, { line, trimmedLine, index, filename });
  });

  return instances;
}

/**
 * Check if a parent object is empty (has no children in the instances map).
 * Uses for...of with early return instead of forEach (which cannot break).
 */
function isEmptyParentObject(instanceValue, allInstances) {
  if (!instanceValue.isParent) {
    return false;
  }

  const prefix = instanceValue.path + '.';

  for (const fullPath of allInstances.keys()) {
    if (fullPath.startsWith(prefix)) {
      return false; // Has at least one child → not empty
    }
  }

  return true; // No children found → empty
}

/**
 * Search for integration-examples usage in test files.
 * Handles import aliases like: import { exportName as alias } from '...'
 *
 * Performance design:
 *   - Test file paths are discovered once and cached at module scope
 *     (getTestFilePaths), so directory walking happens only once per ESLint run.
 *   - Each file's content is read once and its reference index is cached at
 *     module scope (buildFileIndex), so repeated linting of multiple integration-examples
 *     files does not re-read or re-parse the same test files.
 *   - Instances are grouped by export name so the alias lookup for a given
 *     (file, export) pair is resolved once rather than once per instance.
 *   - Membership checks use Set.has() — O(1) — instead of compiling and
 *     executing a new RegExp per (instance, file) pair.
 *
 * @param {string} workspaceRoot
 * @param {Map<string, object>} testDataInstances
 * @returns {Set<string>}
 */
function findTestDataUsage(workspaceRoot, testDataInstances) {
  const testFilePaths = getTestFilePaths(workspaceRoot);
  const usedInstances = new Set();

  // Group instances by their root export name so alias resolution is done once
  // per (file × export) rather than once per (file × instance).
  // Map: exportName → Array<{ fullPath, propertySuffix }>
  const instancesByExport = new Map();
  testDataInstances.forEach((_value, fullPath) => {
    const parts = fullPath.split('.');
    if (parts.length < 2) return;
    const exportName = parts[0];
    const propertySuffix = parts.slice(1).join('.');
    if (!instancesByExport.has(exportName)) {
      instancesByExport.set(exportName, []);
    }
    instancesByExport.get(exportName).push({ fullPath, propertySuffix });
  });

  const totalInstances = testDataInstances.size;

  for (const filePath of testFilePaths) {
    // Early exit: nothing left to discover
    if (usedInstances.size === totalInstances) break;

    const index = buildFileIndex(filePath);
    if (!index) continue;

    instancesByExport.forEach((instances, exportName) => {
      // Resolve the local alias for this export in the current file.
      // Falls back to the original export name if no import alias is present.
      const alias = index.aliases.get(exportName) || exportName;

      for (const { fullPath, propertySuffix } of instances) {
        if (usedInstances.has(fullPath)) continue; // Already found — skip

        // O(1) Set lookup replaces per-instance RegExp compilation + test
        if (index.pathSet.has(`${alias}.${propertySuffix}`)) {
          usedInstances.add(fullPath);
        }
      }
    });
  }

  return usedInstances;
}

/**
 * Check for unused integration-examples instances
 */
function checkUnusedTestData(context, workspaceRoot) {
  const sourceCode = context.sourceCode;
  const text = sourceCode.getText();
  const filename = context.filename;

  const testDataInstances = extractTestDataInstances(text, filename);
  const usedInstances = findTestDataUsage(workspaceRoot, testDataInstances);

  // Identify first-level instances (exportName.instanceName)
  const firstLevelInstances = new Map();
  testDataInstances.forEach((value, fullPath) => {
    const parts = fullPath.split('.');
    // First level is: exportName.instanceName (2 parts)
    if (parts.length === 2) {
      firstLevelInstances.set(fullPath, value);
    }
  });

  // Check if any child of a first-level instance is used
  const firstLevelInstancesWithUsedChildren = new Set();
  usedInstances.forEach((usedPath) => {
    const parts = usedPath.split('.');
    if (parts.length >= 2) {
      // Get the first-level path (exportName.instanceName)
      const firstLevelPath = parts.slice(0, 2).join('.');
      firstLevelInstancesWithUsedChildren.add(firstLevelPath);
    }
  });

  // Report only first-level instances that are completely unused
  firstLevelInstances.forEach((value, fullPath) => {
    // Skip if this first-level instance or any of its children are used
    if (firstLevelInstancesWithUsedChildren.has(fullPath)) {
      return;
    }

    const isEmpty = isEmptyParentObject(value, testDataInstances);

    context.report({
      loc: { line: value.line, column: 0 },
      message: `Unused example instance: ${fullPath}`,
      fix(fixer) {
        // Auto-fix empty parent objects (single line: `key: {}`)
        if (value.isParent && isEmpty) {
          const lineStartIndex = sourceCode.getIndexFromLoc({ line: value.line, column: 0 });
          const lineEndIndex = sourceCode.getIndexFromLoc({ line: value.line + 1, column: 0 });
          return fixer.removeRange([lineStartIndex, lineEndIndex]);
        }

        // Don't auto-fix non-empty parent objects (multi-line blocks)
        if (value.isParent && !isEmpty) {
          return null;
        }

        // Auto-fix leaf properties (single line)
        const lineStartIndex = sourceCode.getIndexFromLoc({ line: value.line, column: 0 });
        const lineEndIndex = sourceCode.getIndexFromLoc({ line: value.line + 1, column: 0 });
        return fixer.removeRange([lineStartIndex, lineEndIndex]);
      },
    });
  });
}

module.exports = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Find unused integration-examples instances from integration-examples files',
      category: 'Best Practices',
      recommended: false,
    },
    fixable: 'code',
    schema: [],
  },
  create(context) {
    const filename = context.filename;
    const workspaceRoot = process.cwd();

    // Only run on example files: cypress/{integration,e2e}-examples/**/*.examples.js.
    // The gate used to match a /test-data/ folder that no longer exists, so the rule never ran.
    const isTestDataFile = /[/\\](integration|e2e)-examples[/\\]/.test(filename) && filename.endsWith('.examples.js') && !filename.includes('node_modules');
    if (!isTestDataFile) {
      return {};
    }

    return {
      Program() {
        checkUnusedTestData(context, workspaceRoot);
      },
    };
  },
};
