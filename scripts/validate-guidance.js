#!/usr/bin/env node
/**
 * validate-guidance.js — `npm run validate`
 *
 * Fails when guidance or docs cite something the repository does not have. In the Cypress source these drifted
 * silently: rules named globals and commands from another project, docs named npm scripts that never existed.
 *
 * Checks every Markdown file in `.claude/`, `docs/`, plus `README.md` and `CLAUDE.md`:
 *   PATHS     — a backticked repo path (`cypress/support/e2e.js`) exists. Tokens with placeholders
 *               (`<name>`, `*`, `{a,b}`, `[x]`, `...`) are patterns, not paths, and are skipped.
 *   SCRIPTS   — every `npm run <name>` names a script in package.json.
 *   COMMANDS  — every backticked double-underscore identifier (a command such as loginPage__logIn, or an examples
 *               export) outside fenced examples is registered with Cypress.Commands.add or exported somewhere under
 *               `cypress/`. Fenced code blocks may show illustrative names.
 *   RULE_GLOBS — at least one `paths:` glob of each `.claude/rules/*.md` file matches a file, so no rule is scoped
 *               only to files that do not exist.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TOP_LEVEL = new Set(fs.readdirSync(ROOT).filter((name) => !name.startsWith('.') || name === '.claude' || name === '.github'));
const PLACEHOLDER = /[<>*{}[\]]|\.\.\./;
// Files and npm scripts that migration notes still name after they are gone: the old flaky-suppressions.json, and the
// migration script that removes itself once it has run. Temporary, removed with the migration they describe.
const RETIRED = ['scripts/flaky-suppressions.json', 'scripts/flaky-suppressions.schema.json', 'scripts/migrate-flaky-suppressions.js'];
const RETIRED_SCRIPTS = ['report:flaky:migrate'];
// Locations created on demand (by an authoring skill), by a run (reports), or by a generator (git-ignored key unions);
// a fresh checkout does not have them yet.
const CREATED_ON_DEMAND = ['.claude/agents/', 'reports/', 'cypress/reports/', 'cypress/sensitive-data/', 'cypress/localization/l10n.json', 'cypress/colours/colours.json', 'cypress/support/l10n.d.ts', 'cypress/support/colours.d.ts'];

const glob = (pattern) => fs.globSync(pattern, { cwd: ROOT, exclude: (name) => name === 'node_modules' || name === '.git' });

function markdownFiles() {
  return [...glob('.claude/**/*.md'), ...glob('docs/**/*.md'), 'README.md', 'CLAUDE.md'].filter((file) => fs.existsSync(path.join(ROOT, file)));
}

function stripFences(text) {
  return text.replaceAll(/```[\s\S]*?```/g, (block) => block.replaceAll(/[^\n]/g, ' '));
}

function lineOf(text, index) {
  return text.slice(0, index).split('\n').length;
}

function exportedCommands() {
  const names = new Set();
  // Screenshots of a spec land in a folder named after it (`cypress/reports/screenshots/x.spec.js/`), so skip directories.
  for (const file of glob('cypress/**/*.js').filter((entry) => fs.statSync(path.join(ROOT, entry)).isFile())) {
    const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const match of source.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(\w+)/g)) names.add(match[1]);
    for (const match of source.matchAll(/Cypress\.Commands\.add\(\s*['"](\w+)['"]/g)) names.add(match[1]);
  }
  return names;
}

// Rule ids such as `custom/x` or `playwright/y` look like paths. The plugins are optional: a project scaffolded
// without the ESLint module still runs this check.
function lintRuleIds() {
  const ids = new Set();
  const load = (name) => {
    try {
      return require(name);
    } catch {
      return null;
    }
  };
  for (const rule of Object.keys(load('../eslint-plugin-custom-rules')?.rules || {})) ids.add(`custom/${rule}`);
  for (const rule of Object.keys(load('eslint-plugin-cypress')?.rules || {})) ids.add(`cypress/${rule}`);
  return ids;
}
const LINT_RULE_IDS = lintRuleIds();

function looksLikeRepoPath(token) {
  if (PLACEHOLDER.test(token) || /\s/.test(token) || token.startsWith('http') || LINT_RULE_IDS.has(token)) return false;
  if (CREATED_ON_DEMAND.some((dir) => token.startsWith(dir))) return false;
  if (RETIRED.includes(token)) return false;
  const first = token.replace(/^\.\//, '').split('/')[0];
  if (!token.includes('/')) return TOP_LEVEL.has(first) && /\.\w+$/.test(first);
  return TOP_LEVEL.has(first);
}

/** The quoted list items (`- 'playwright/**'`) of a file's YAML frontmatter, read line by line in linear time. */
function frontmatterGlobs(text) {
  if (!text.startsWith('---\n')) return [];
  const end = text.indexOf('\n---', 3);
  if (end === -1) return [];
  return text
    .slice(4, end)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('-'))
    .map((line) => line.slice(1).trim())
    .filter((item) => item.startsWith("'") && item.indexOf("'", 1) > 1)
    .map((item) => item.slice(1, item.indexOf("'", 1)));
}

/** Every `npm run <script>` names a script in package.json, or one retired on purpose. */
function checkScripts(text, scripts, report) {
  for (const match of text.matchAll(/npm run ([\w:-]+)/g)) {
    if (!scripts.has(match[1]) && !RETIRED_SCRIPTS.includes(match[1])) report(match.index, `npm script "${match[1]}" is not defined in package.json`);
  }
}

/** Every backticked repo path outside fenced examples exists, and every command-shaped name is a real command. */
function checkTokens(prose, commands, report) {
  for (const match of prose.matchAll(/`([^`\n]+)`/g)) {
    const token = match[1].trim().replace(/:\d+(:\d+)?$/, '');
    if (looksLikeRepoPath(token) && !fs.existsSync(path.join(ROOT, token))) report(match.index, `path "${token}" does not exist`);
    if (PLACEHOLDER.test(token)) continue;
    for (const ident of token.matchAll(/\b([a-z][a-zA-Z0-9]*__[a-zA-Z0-9]+(?:__[A-Z]+)?)\b/g)) {
      if (!commands.has(ident[1])) report(match.index, `command "${ident[1]}" is not a Cypress command or an export under cypress/`);
    }
  }
}

function checkRuleGlobs(text, report) {
  // A rule may list globs for files that appear later (such as disabled *.spec.skip.js specs); it is broken only
  // when no glob in its list matches a file, because then it never loads.
  const patterns = frontmatterGlobs(text).filter((pattern) => !CREATED_ON_DEMAND.some((dir) => pattern.startsWith(dir)));
  if (patterns.length > 0 && patterns.every((pattern) => glob(pattern).length === 0)) report(0, `no paths glob matches a file: ${patterns.join(', ')}`);
}

function main() {
  const scripts = new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts || {}));
  const commands = exportedCommands();
  const problems = [];

  for (const file of markdownFiles()) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const report = (index, message) => problems.push(`${file}:${lineOf(text, index)}  ${message}`);
    checkScripts(text, scripts, report);
    checkTokens(stripFences(text), commands, report);
    if (file.startsWith('.claude/rules/')) checkRuleGlobs(text, report);
  }

  if (problems.length > 0) {
    console.error(`FAIL guidance references ${problems.length} thing(s) the repository does not have:\n`);
    problems.forEach((problem) => console.error(`  ${problem}`));
    process.exit(1);
  }
  console.log(`OK   ${markdownFiles().length} guidance and doc file(s) reference only existing paths, scripts, and commands.`);
}

main();
