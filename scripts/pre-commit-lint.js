let ESLint;
try {
  ({ ESLint } = require('eslint'));
} catch {
  console.error('\nFAIL ESLint is not installed. Run `npm install` in the repo root, then commit again.');
  console.error('   Emergency bypass (fix afterward): git commit --no-verify -m "your message"\n');
  process.exit(1);
}
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { gitExecutable, sanitizedEnv } = require('./git-exec-lib');
const { findInvalidSpecPaths } = require('../eslint-plugin-custom-rules/verify-spec-file-paths.js');
const { useStagedSnapshot } = require('../eslint-plugin-custom-rules/_scan-cache.js');

const nodeExecutable = process.execPath;

/**
 * Pre-commit unified ESLint check
 *
 * Single-pass workflow:
 *   1. Auto-fix ESLint issues
 *   2. Write fixes to disk and re-stage fixed files
 *   3. Display full stylish output (clickable file:line references)
 *   4. Check warning/error ratios against thresholds
 *   5. Auto-tighten thresholds when quality improves
 *
 * Usage:
 *   node scripts/pre-commit-lint.js        # git hook, or a manual run before committing
 */

const thresholdsFilePath = path.join(__dirname, 'thresholds.json');

function readThresholds() {
  try {
    return JSON.parse(fs.readFileSync(thresholdsFilePath, 'utf8'));
  } catch {
    return { warningThresholdInPercents: 0.01, errorThresholdInPercents: 0.01 };
  }
}

function updateThresholds(warningThreshold, errorThreshold) {
  try {
    fs.writeFileSync(thresholdsFilePath, JSON.stringify({ warningThresholdInPercents: warningThreshold, errorThresholdInPercents: errorThreshold }, null, 2), 'utf8');
    console.log(`Thresholds tightened: warnings ${warningThreshold}%, errors ${errorThreshold}%`);
  } catch (error) {
    console.error(`Failed to update thresholds: ${error.message}`);
  }
}

function countLinesOfCode(files) {
  let total = 0;
  for (const file of files) {
    if (fs.existsSync(file)) {
      total += fs.readFileSync(file, 'utf8').split(/\r\n|\r|\n/).length;
    }
  }
  return total;
}

function getRepoRoot() {
  const result = spawnSync(gitExecutable, ['rev-parse', '--show-toplevel'], { encoding: 'utf8', env: sanitizedEnv });
  if (result.error || result.status !== 0) {
    console.error(`git rev-parse failed: ${result.stderr || result.error?.message}`);
    return process.cwd();
  }
  return result.stdout.trim();
}

// The staged blob of a file, so a partially staged file is linted as it will be committed.
function readStagedContent(repoRoot, file) {
  const result = spawnSync(gitExecutable, ['show', `:${path.relative(repoRoot, file).split(path.sep).join('/')}`], { encoding: 'utf8', cwd: repoRoot, env: sanitizedEnv, maxBuffer: 64 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    console.error(`git show failed for ${file}: ${result.stderr || result.error?.message}`);
    process.exit(1);
  }
  return result.stdout;
}

// The commit as cross-file rules should see it: tracked paths come from the index,
// and files with unstaged changes are read from their staged blob.
function createStagedSnapshot(repoRoot, unstagedFiles) {
  const result = spawnSync(gitExecutable, ['ls-files', '-z'], { encoding: 'utf8', cwd: repoRoot, env: sanitizedEnv, maxBuffer: 64 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    console.error(`git ls-files failed: ${result.stderr || result.error?.message}`);
    process.exit(1);
  }
  const files = new Set(
    result.stdout
      .split('\0')
      .filter((file) => file.length > 0)
      .map((file) => path.join(repoRoot, file)),
  );
  const contents = new Map();
  return {
    files,
    contentOf(file) {
      if (!files.has(file)) return null;
      if (!unstagedFiles.has(file)) return undefined;
      if (!contents.has(file)) contents.set(file, readStagedContent(repoRoot, file));
      return contents.get(file);
    },
  };
}

// Files with unstaged changes: auto-fixing and re-staging them would commit the
// hunks the developer left out, so they are linted without fixes.
function getUnstagedFiles(repoRoot) {
  const result = spawnSync(gitExecutable, ['diff', '--name-only', '-z'], { encoding: 'utf8', cwd: repoRoot, env: sanitizedEnv });
  if (result.error || result.status !== 0) {
    console.error(`git diff failed: ${result.stderr || result.error?.message}`);
    process.exit(1);
  }
  return new Set(
    result.stdout
      .split('\0')
      .filter((file) => file.length > 0)
      .map((file) => path.join(repoRoot, file)),
  );
}

/**
 * Returns absolute paths of JS/TS files that are currently staged (index),
 * filtered to only those that exist on disk and are not in ignored directories.
 * Using staged files (--cached) instead of all tracked files keeps the hook
 * fast and prevents accidentally staging changes the user never intended to commit.
 */
function getStagedJsFiles(repoRoot) {
  // -z: NUL-separated, unquoted paths — otherwise git quotes non-ASCII/special
  // file names (core.quotePath) and they would be silently skipped.
  const result = spawnSync(gitExecutable, ['diff', '--cached', '--name-only', '-z', '--diff-filter=ACM'], { encoding: 'utf8', cwd: repoRoot, env: sanitizedEnv });
  if (result.error || result.status !== 0) {
    console.error(`git diff --cached failed: ${result.error?.message || result.stderr}`);
    process.exit(1);
  }
  return result.stdout
    .split('\0')
    .filter((f) => f.length > 0 && /\.(js|jsx|ts|tsx)$/.test(f) && !f.endsWith('.d.ts'))
    .filter((f) => !/^(node_modules|cypress\/reports|dist|build)\//.test(f))
    .map((f) => path.join(repoRoot, f))
    .filter((f) => fs.existsSync(f));
}

/**
 * Run a sync check (colours or localization) in --check mode.
 * `checkArgs` are the args that run the check; `fixCommand` is shown on failure.
 * Prints its output inline and returns true if it passed.
 */
function runSyncCheck(scriptPath, checkArgs, fixCommand, label, repoRoot) {
  // Projects set up with only some cypress-start modules may not have the sync scripts.
  if (!fs.existsSync(scriptPath)) {
    console.log(`\nSkipping ${label} sync check (${path.relative(repoRoot, scriptPath)} not found).`);
    return true;
  }
  console.log(`\nRunning ${label} sync check...`);
  const result = spawnSync(nodeExecutable, [scriptPath, ...checkArgs], { encoding: 'utf8', cwd: repoRoot, env: sanitizedEnv });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  const passed = result.status === 0;
  if (!passed) {
    console.error(`\nFAIL ${label} sync check failed — run \`${fixCommand}\` to auto-fix.\n`);
  }
  return passed;
}

/** Checks over the whole tree, before any linting: theme and locale files in sync, guidance references, spec paths. */
function runRepositoryChecks(repoRoot) {
  // ── Step 0: File-sync checks (colours & localization) ────────────────────
  const coloursScript = path.join(__dirname, 'colours.js');
  const l10nScript = path.join(__dirname, 'l10n.js');
  const coloursPassed = runSyncCheck(coloursScript, ['sync', '--check'], `node ${path.relative(repoRoot, coloursScript)} sync`, 'Colours', repoRoot);
  const l10nPassed = runSyncCheck(l10nScript, ['sync', '--check'], `node ${path.relative(repoRoot, l10nScript)} sync`, 'Localization', repoRoot);
  if (!coloursPassed || !l10nPassed) process.exit(1);

  // Spec placement is checked across the whole tree: the rule only sees the
  // files ESLint lints, and a commit may stage no JS file at all.
  // Guidance and docs must cite only paths, npm scripts, and commands that exist (scripts/validate-guidance.js).
  const guidanceScript = path.join(__dirname, 'validate-guidance.js');
  if (fs.existsSync(guidanceScript)) {
    console.log('\nRunning guidance reference check...');
    const guidance = spawnSync(nodeExecutable, [guidanceScript], { encoding: 'utf8', cwd: repoRoot, env: sanitizedEnv });
    process.stdout.write(guidance.stdout || '');
    process.stderr.write(guidance.stderr || '');
    if (guidance.status !== 0) process.exit(1);
  }

  const invalidSpecPaths = findInvalidSpecPaths(repoRoot);
  if (invalidSpecPaths.length > 0) {
    console.error('\nFAIL Spec file path check (custom/verify-spec-file-paths):');
    invalidSpecPaths.forEach((message) => console.error(`   ${message}`));
    process.exit(1);
  }
}

/** Fail when the issues per staged line exceed the thresholds; tighten the thresholds when they improved. */
function checkRatios(repoRoot, results, totalLines) {
  let totalWarnings = 0;
  let totalErrors = 0;
  for (const r of results) {
    totalWarnings += r.warningCount;
    totalErrors += r.errorCount;
  }

  if (totalLines === 0) {
    console.log('No lines to evaluate.');
    process.exit(0);
  }

  const warningRatio = parseFloat(((totalWarnings / totalLines) * 100).toFixed(2));
  const errorRatio = parseFloat(((totalErrors / totalLines) * 100).toFixed(2));
  const { warningThresholdInPercents, errorThresholdInPercents } = readThresholds();

  console.log(`${totalWarnings} warning(s), ${totalErrors} error(s) across ${totalLines} lines (staged files only)`);
  console.log(`   Warning ratio: ${warningRatio}%  (threshold: ${warningThresholdInPercents}%)`);
  console.log(`   Error ratio:   ${errorRatio}%  (threshold: ${errorThresholdInPercents}%)`);
  console.log(`   Formula: issues ÷ staged-file lines × 100`);

  // ── Step 7: Check thresholds ──────────────────────────────────────────────
  const warningExceeded = warningRatio > parseFloat(warningThresholdInPercents);
  const errorExceeded = errorRatio > parseFloat(errorThresholdInPercents);

  if (warningExceeded || errorExceeded) {
    console.log('\nFAIL Lint ratios exceed thresholds:');
    if (warningExceeded) console.log(`   Warning ratio too high: ${warningRatio}% > ${warningThresholdInPercents}%`);
    if (errorExceeded) console.log(`   Error ratio too high:   ${errorRatio}% > ${errorThresholdInPercents}%`);
    console.log('\nAuto-fix was already applied — remaining issues need manual attention:');
    console.log('   1. Fix the issue(s) shown above in the file(s) listed.');
    console.log('   2. Run:  npm run lint      → re-apply auto-fix and review');
    console.log('   3. Run:  git add <fixed files>  &&  git commit -m "your message"   (not `git add .`, which stages hunks left out on purpose)');
    console.log('\n   Emergency bypass (fix afterward): git commit --no-verify -m "your message"\n');
    process.exit(1);
  }

  // ── Step 8: Auto-tighten thresholds if quality improved ───────────────────
  const newWarning = Math.min(warningRatio, parseFloat(warningThresholdInPercents));
  const newError = Math.min(errorRatio, parseFloat(errorThresholdInPercents));
  if (newWarning < parseFloat(warningThresholdInPercents) || newError < parseFloat(errorThresholdInPercents)) {
    updateThresholds(newWarning, newError);
    // Stage the updated thresholds file so the tightened values are captured in
    // the same commit that earned the improvement, leaving no dirty working tree.
    const relThresholdsPath = path.relative(repoRoot, thresholdsFilePath);
    spawnSync(gitExecutable, ['add', '--', relThresholdsPath], { stdio: 'inherit', cwd: repoRoot, env: sanitizedEnv });
  }

  console.log('\nPre-commit checks passed.\n');
  process.exit(0);
}

async function run() {
  const repoRoot = getRepoRoot();

  // ── Step 1: Collect staged files only ────────────────────────────────────
  const unstagedFiles = getUnstagedFiles(repoRoot);
  const stagedSnapshot = createStagedSnapshot(repoRoot, unstagedFiles);
  useStagedSnapshot(stagedSnapshot);

  runRepositoryChecks(repoRoot);

  const files = getStagedJsFiles(repoRoot);
  if (files.length === 0) {
    console.log('\nNo staged JS/TS files to lint.');
    process.exit(0);
  }

  console.log(`\nRunning ESLint with auto-fix on ${files.length} staged file(s)...`);
  console.log(`   (Fixable issues are corrected automatically and re-staged.)\n`);

  // ── Step 2: ESLint with fix — single pass ─────────────────────────────────
  const fixableFiles = files.filter((file) => !unstagedFiles.has(file));
  const partiallyStagedFiles = files.filter((file) => unstagedFiles.has(file));
  if (partiallyStagedFiles.length > 0) {
    console.log(`Not auto-fixing ${partiallyStagedFiles.length} partially staged file(s); fix and stage them yourself:`);
    partiallyStagedFiles.forEach((file) => console.log(`   ${path.relative(repoRoot, file)}`));
    console.log('');
  }

  const eslint = new ESLint({ cwd: repoRoot, fix: true });
  const checkOnlyEslint = new ESLint({ cwd: repoRoot });
  const stagedContents = new Map(partiallyStagedFiles.map((file) => [file, stagedSnapshot.contentOf(file)]));
  const stagedResults = (await Promise.all(partiallyStagedFiles.map(async (file) => (await checkOnlyEslint.lintText(stagedContents.get(file), { filePath: file }))[0]))).filter(Boolean);
  const results = [...(fixableFiles.length > 0 ? await eslint.lintFiles(fixableFiles) : []), ...stagedResults];

  // ── Step 3: Write fixes to disk ───────────────────────────────────────────
  await ESLint.outputFixes(results);

  // ── Step 4: Re-stage auto-fixed files so fixes are included in the commit ─
  // ESLint returns absolute paths; convert to repo-relative before passing to
  // git add to avoid failures with absolute paths and Windows path separators.
  // Use `git add --` to prevent pathspec ambiguity with file names that look
  // like flags or refs.
  const fixedFiles = results.filter((r) => r.output !== undefined).map((r) => path.relative(repoRoot, r.filePath));
  if (fixedFiles.length > 0) {
    console.log(`Auto-fixed ${fixedFiles.length} file(s) — re-staging\n`);
    spawnSync(gitExecutable, ['add', '--', ...fixedFiles], { stdio: 'inherit', cwd: repoRoot, env: sanitizedEnv });
  }

  // ── Step 5: Full stylish output with clickable file:line references ────────
  const formatter = await eslint.loadFormatter('stylish');
  const formattedOutput = await formatter.format(results);
  if (formattedOutput) {
    console.log(formattedOutput);
  }

  // ── Step 6: Calculate ratios ──────────────────────────────────────────────
  // Ratios are computed over staged files only (not the full repo).
  // countLinesOfCode reads post-fix content (ESLint.outputFixes has already
  // written fixes to disk), and results.warningCount / errorCount also reflect
  // the post-fix state — so numerator and denominator are consistent.
  // Formula: (issues / total staged-file lines) × 100, rounded to 2 decimals.
  // Partially staged files count the lines being committed, not the working copy.
  const totalLines = countLinesOfCode(fixableFiles) + [...stagedContents.values()].reduce((total, content) => total + content.split(/\r\n|\r|\n/).length, 0);
  checkRatios(repoRoot, results, totalLines);
}

run().catch((error) => {
  console.error(`\nFAIL Unexpected error: ${error.message}`);
  process.exit(1);
});
