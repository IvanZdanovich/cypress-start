#!/usr/bin/env node

const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');

const GITHUB_TEMPLATE_URL = 'https://github.com/IvanZdanovich/cypress-start.git';

// Manifest file that records which template files were installed. It lets the
// update flow know which files are managed by the template so obsolete ones can
// be removed cleanly on the next update.
const MANIFEST_FILE = '.cypress-start-manifest.json';

const COLORS = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  blue: '\x1b[34m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
  magenta: '\x1b[35m',
};

// Optional modules configuration
const OPTIONAL_MODULES = {
  eslintCustomRules: {
    name: 'ESLint Custom Rules',
    description: 'Custom ESLint rules for test title standardization, validation, and JSON structure definitions',
    // setup-git-hooks.js and pre-commit-lint.js both require git-exec-lib.js; the hook runs pre-commit-lint.js.
    files: ['eslint-plugin-custom-rules/', 'eslint.config.mjs', 'scripts/setup-git-hooks.js', 'scripts/pre-commit-lint.js', 'scripts/git-exec-lib.js', 'scripts/thresholds.json', 'sonar-project.properties', '.prettierrc.js', '.prettierignore'],
    scripts: {
      lint: 'eslint . --format stylish --fix',
      'lint:check': 'node scripts/pre-commit-lint.js',
      'precommit:check': 'node scripts/pre-commit-lint.js',
      format: 'prettier --write .',
      'format:check': 'prettier --check .',
      'test:rules': 'node --test eslint-plugin-custom-rules/__tests__',
      'hooks:setup': 'node scripts/setup-git-hooks.js',
      // Guarded so `npm install` keeps working if the hook script is later removed.
      postinstall: "node -e \"const fs=require('fs');if(fs.existsSync('scripts/setup-git-hooks.js')){require('child_process').spawnSync(process.execPath,['scripts/setup-git-hooks.js'],{stdio:'inherit'})}\"",
    },
    devDependencies: ['@eslint/eslintrc', '@eslint/js', 'eslint', 'eslint-config-prettier', 'eslint-plugin-chai-friendly', 'eslint-plugin-cypress', 'eslint-plugin-prettier', 'eslint-plugin-sonarjs', 'prettier'],
  },
  documentation: {
    name: 'Documentation',
    description: 'Comprehensive testing guidelines, conventions, best practices, and bug logging system',
    files: ['docs/'],
  },
  claudeSkills: {
    name: 'Claude Skills',
    description: 'Claude Code skill files for AI-assisted test writing, constraints, examples, and documentation workflows',
    files: ['.claude/'],
  },
  parallelRunner: {
    name: 'Parallel Test Execution',
    description: 'Script for running tests in parallel, with Cypress workers or its own streams',
    // The runner saves each whole run for the dashboard's Local runs tab through local-runs-lib.js.
    // It reads recorded spec durations through ledger-lib.js.
    files: ['scripts/parallel-cypress-runner.js', 'scripts/local-runs-lib.js', 'scripts/ledger-lib.js', 'scripts/git-exec-lib.js', 'scripts/__tests__/parallel-runner.test.js'],
    scripts: { 'test:parallel': 'node scripts/parallel-cypress-runner.js', 'test:scripts': 'node --test scripts/__tests__' },
    // espree counts the `it` blocks in each spec file to balance chunks by estimated duration.
    devDependencies: ['glob', 'espree'],
  },
  githubWorkflow: {
    name: 'GitHub Actions Workflow',
    description: 'CI/CD workflows for automated test execution on GitHub (optional report steps need the Test Reports module)',
    files: ['.github/workflows/', '.github/dependabot.yml'],
  },
  testReports: {
    name: 'Test Reports',
    description: 'Coverage gap analysis, flaky test analysis with suppressions, the HTML sign-off report, and the test dashboard',
    files: [
      'scripts/analyze-coverage-gaps.js',
      'scripts/analyze-flaky-tests.js',
      'scripts/collect-test-results.js',
      'scripts/ledger-lib.js',
      'scripts/manage-flaky-suppressions.js',
      'scripts/flaky-suppressions-lib.js',
      'scripts/spec-suppressions-lib.js',
      'scripts/bug-references-lib.js',
      'scripts/check-references.js',
      'scripts/local-runs-lib.js',
      'scripts/local-runs.js',
      'scripts/dashboard/',
      'scripts/__tests__/dashboard.test.js',
      'scripts/__tests__/multi-dashboard.test.js',
      'scripts/__tests__/suppressions.test.js',
      'scripts/__tests__/flaky-report.test.js',
      'scripts/__tests__/local-runs.test.js',
      'scripts/excluded-runs.json',
      'scripts/excluded-runs.schema.json',
      'scripts/generate-signoff-report.js',
      'scripts/report-template/',
      'scripts/git-exec-lib.js',
      // Expected app structure that the coverage gap analysis compares specs against.
      'eslint-plugin-custom-rules/app-structure/',
    ],
    scripts: {
      'report:coverage': 'node scripts/analyze-coverage-gaps.js --type=all --format=markdown --output=reports/coverage-gaps.md',
      'report:coverage:integration-ui': 'node scripts/analyze-coverage-gaps.js --type=integration-ui --format=markdown --output=reports/coverage-integration-ui.md',
      'report:coverage:integration-api': 'node scripts/analyze-coverage-gaps.js --type=integration-api --format=markdown --output=reports/coverage-integration-api.md',
      'report:coverage:e2e-ui': 'node scripts/analyze-coverage-gaps.js --type=e2e-ui --format=markdown --output=reports/coverage-e2e-ui.md',
      'report:coverage:check': 'node scripts/analyze-coverage-gaps.js --type=all --threshold=80',
      'report:coverage:check:integration-ui': 'node scripts/analyze-coverage-gaps.js --type=integration-ui --threshold=80',
      'report:coverage:check:integration-api': 'node scripts/analyze-coverage-gaps.js --type=integration-api --threshold=80',
      'report:coverage:check:e2e-ui': 'node scripts/analyze-coverage-gaps.js --type=e2e-ui --threshold=80',
      'report:flaky': 'node scripts/analyze-flaky-tests.js --output reports/flaky-tests.md',
      'report:flaky:all': 'node scripts/analyze-flaky-tests.js --output reports/flaky-tests-all.md',
      'report:flaky:qa': 'node scripts/analyze-flaky-tests.js --env qa --output reports/flaky-tests-qa.md',
      'report:flaky:dev': 'node scripts/analyze-flaky-tests.js --env dev --output reports/flaky-tests-dev.md',
      'report:flaky:suppress': 'node scripts/manage-flaky-suppressions.js --add',
      'report:flaky:unsuppress': 'node scripts/manage-flaky-suppressions.js --remove',
      'report:flaky:exclude-run': 'node scripts/manage-flaky-suppressions.js --exclude-runs',
      'report:flaky:restore-run': 'node scripts/manage-flaky-suppressions.js --restore-runs',
      'report:flaky:review': 'node scripts/manage-flaky-suppressions.js --review',
      'report:flaky:manage': 'node scripts/manage-flaky-suppressions.js',
      'report:signoff': 'node scripts/generate-signoff-report.js',
      dashboard: 'node scripts/dashboard/server.js',
      'dashboard:build': 'node scripts/dashboard/build.js',
      'dashboard:summary': 'node scripts/dashboard/summary.js',
      'check:references': 'node scripts/check-references.js',
      'local-runs': 'node scripts/local-runs.js',
      'test:scripts': 'node --test scripts/__tests__',
    },
    devDependencies: ['espree'],
  },
  docker: {
    name: 'Docker Support',
    description: 'Dockerfile for containerized test execution',
    files: ['Dockerfile', '.dockerignore'],
  },
};

// Scripts and devDependencies of the Cypress suite itself, which belongs to no module, so only a full setup or an update
// (which syncs every template file) adds them.
// validate-guidance.js checks that guidance cites only existing paths, scripts, and commands; with a few modules
// copied into another project, most of what the guidance cites is absent and the check would fail.
const FULL_SETUP_SCRIPTS = {
  test: 'cypress run --headless',
  pretest: 'node scripts/l10n.js activate && node scripts/l10n.js types && node scripts/colours.js activate && node scripts/colours.js types',
  // npm runs `pretest` before `test` only, and the specs do not compile without the files it generates.
  'pretest:parallel': 'npm run pretest',
  debug: 'cross-env LANGUAGE=en COLOUR_THEME=default npm run pretest && cross-env LANGUAGE=en COLOUR_THEME=default npx cypress open --browser chrome',
  l10n: 'node scripts/l10n.js',
  'l10n:gen-types': 'node scripts/l10n.js types',
  'l10n:add': 'node scripts/l10n.js add',
  'l10n:remove': 'node scripts/l10n.js remove',
  'l10n:rename': 'node scripts/l10n.js rename',
  'l10n:list': 'node scripts/l10n.js list',
  'l10n:validate': 'node scripts/l10n.js validate',
  colours: 'node scripts/colours.js',
  'colours:gen-types': 'node scripts/colours.js types',
  'colours:add': 'node scripts/colours.js add',
  'colours:remove': 'node scripts/colours.js remove',
  'colours:rename': 'node scripts/colours.js rename',
  'colours:list': 'node scripts/colours.js list',
  'colours:validate': 'node scripts/colours.js validate',
  'sync:colours': 'node scripts/colours.js sync',
  'sync:l10n': 'node scripts/l10n.js sync',
  sync: 'node scripts/colours.js sync && node scripts/l10n.js sync',
  validate: 'node scripts/validate-guidance.js',
};
const FULL_SETUP_DEV_DEPENDENCIES = ['@types/node', 'cross-env', 'cypress', 'mochawesome'];

// The script `npm init` writes. It is not the user's own, so the template's script replaces it.
const NPM_TEST_PLACEHOLDER = 'echo "Error: no test specified" && exit 1';

let rl;

// Answers are queued as lines arrive, so piped input (`printf '2\ny\n' | npx ...`) feeds every prompt in order
// instead of dropping lines that arrive before the next question is asked.
const bufferedLines = [];
const waitingAnswers = [];

function getReadline() {
  if (!rl) {
    rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.on('line', (line) => {
      const waiting = waitingAnswers.shift();
      if (waiting) waiting.resolve(line);
      else bufferedLines.push(line);
    });
    rl.on('close', () => {
      for (const waiting of waitingAnswers.splice(0)) waiting.reject(new Error('Input ended before every question was answered'));
    });
  }
  return rl;
}

function question(query) {
  const reader = getReadline();
  return new Promise((resolve, reject) => {
    if (bufferedLines.length > 0) {
      process.stdout.write(`${query}\n`);
      resolve(bufferedLines.shift());
    } else if (reader.closed) {
      reject(new Error('Input ended before every question was answered'));
    } else {
      reader.setPrompt(query);
      reader.prompt();
      waitingAnswers.push({ resolve, reject });
    }
  });
}

function log(message, color = 'reset') {
  console.log(`${COLORS[color]}${message}${COLORS.reset}`);
}

function logStep(step, message) {
  console.log(`\n${COLORS.cyan}[${step}]${COLORS.reset} ${message}`);
}

function getTemplateUrl() {
  return process.env.CYPRESS_START_TEMPLATE_URL || GITHUB_TEMPLATE_URL;
}

function runRequiredCommand(command, args, options, errorMessage) {
  const result = spawnSync(command, args, options);
  if (result.error || result.status !== 0) {
    const details = result.stderr?.toString().trim() || result.error?.message || `${command} exited with status ${result.status}`;
    throw new Error(`${errorMessage}: ${details}`);
  }
  return result;
}

function printBanner() {
  console.log(`
${COLORS.bright}${COLORS.blue}╔═══════════════════════════════════════════════════════════╗
║                                                           ║
║             Cypress Testing Framework Starter             ║
║                                                           ║
║     Professional test automation framework template       ║
║         with full or custom module selection              ║
║                                                           ║
╚═══════════════════════════════════════════════════════════╝${COLORS.reset}
  `);
}

// --- Update / manifest helpers --------------------------------------------

// Files that must never be overwritten or deleted by an update because they are
// owned by the user (credentials, dependency manifests, VCS metadata).
function isExcludedFromUpdate(relPath) {
  const normalized = relPath.split(path.sep).join('/');

  if (normalized === 'package.json') return true;
  if (normalized === 'package-lock.json') return true;
  if (normalized === 'yarn.lock') return true;
  if (normalized === MANIFEST_FILE) return true;
  if (normalized.startsWith('.git/')) return true;
  if (normalized.startsWith('node_modules/')) return true;

  // The bin/ folder is the CLI tooling that ships with the template package
  // itself — it must never be copied into a consumer project.
  if (normalized.startsWith('bin/')) return true;
  // README images and logos: the template's own showcase, not part of a project.
  if (normalized.startsWith('assets/')) return true;
  if (normalized === '.github/workflows/cli-tests.yml') return true;
  // The template's own sponsor button: a generated project is not funded by its author.
  if (normalized === '.github/FUNDING.yml') return true;

  // Preserve user credentials but keep the example file up to date.
  return /^cypress\/sensitive-data\//.test(normalized) && !normalized.endsWith('env-users.example.json');
}

// Files the project edits over time (logged bugs, excluded runs, auto-tightened
// lint thresholds, dashboard settings). An update creates them when missing but never
// overwrites an existing copy.
const SEED_ONLY_FILES = new Set(['bug-log/bug-log.json', 'scripts/excluded-runs.json', 'scripts/thresholds.json', 'scripts/dashboard/config.json']);

// Files that need the Cypress suite itself, so choosing single modules leaves them out: this workflow runs generated specs
// against the suite's config, and would fail on every package-lock.json change in a project without it.
const FULL_SETUP_ONLY_FILES = new Set(['.github/workflows/parallel-runner-tests.yml']);

function isSeedOnlyFile(relPath) {
  return SEED_ONLY_FILES.has(relPath.split(path.sep).join('/'));
}

// Recursively lists template-managed files (relative, forward-slash paths),
// skipping VCS/dependency directories and user-owned files.
function buildTemplateFileList(rootPath) {
  const results = [];

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.git' || entry.name === 'node_modules') {
        continue;
      }

      const absPath = path.join(dir, entry.name);
      const relPath = path.relative(rootPath, absPath).split(path.sep).join('/');

      if (entry.isDirectory()) {
        walk(absPath);
      } else if (!isExcludedFromUpdate(relPath)) {
        results.push(relPath);
      }
    }
  }

  walk(rootPath);
  return results.sort();
}

function readManifest(projectPath) {
  const manifestPath = path.join(projectPath, MANIFEST_FILE);
  if (!fs.existsSync(manifestPath)) {
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch {
    return null;
  }
}

function writeManifest(projectPath, files, version) {
  const manifest = {
    version: version || null,
    updatedAt: new Date().toISOString(),
    files: [...new Set(files)].sort(),
  };
  fs.writeFileSync(path.join(projectPath, MANIFEST_FILE), JSON.stringify(manifest, null, 2) + '\n');
}

// Files present in the previous manifest but absent from the new template are
// considered obsolete and should be removed.
function computeFilesToDelete(oldFiles, newFiles) {
  const newSet = new Set(newFiles);
  return (oldFiles || []).filter((file) => !newSet.has(file) && !isExcludedFromUpdate(file));
}

function isGitRepository(projectPath) {
  const result = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: projectPath, stdio: 'pipe' });
  return result.status === 0;
}

function getTemplateVersion(templatePath) {
  const pkgPath = path.join(templatePath, 'package.json');
  if (!fs.existsSync(pkgPath)) {
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version || null;
  } catch {
    return null;
  }
}

// Removes now-empty directories left behind after deleting obsolete files,
// walking up towards (but never removing) the project root.
function removeEmptyParents(projectPath, startDir) {
  let dir = startDir;
  while (dir !== projectPath && dir.startsWith(projectPath)) {
    if (fs.existsSync(dir) && fs.readdirSync(dir).length === 0) {
      fs.rmdirSync(dir);
      dir = path.dirname(dir);
    } else {
      break;
    }
  }
}

async function validateProjectName(projectName, options = {}) {
  const { allowExistingDirectory = false } = options;

  if (!projectName) {
    log(`${allowExistingDirectory ? 'Target directory' : 'Project name'} is required!`, 'red');
    return false;
  }

  if (/[^a-zA-Z0-9._\-]/.test(projectName)) {
    log('Project name must only contain letters, numbers, dots, dashes, or underscores.', 'red');
    return false;
  }

  const projectPath = path.resolve(projectName);
  if (fs.existsSync(projectPath)) {
    if (allowExistingDirectory && fs.statSync(projectPath).isDirectory()) {
      return true;
    }
    log(`Directory "${projectName}" already exists!`, 'red');
    return false;
  }

  return true;
}

async function selectSetupMode() {
  console.log(`
${COLORS.bright}${COLORS.cyan}Setup Mode Selection:${COLORS.reset}

  ${COLORS.green}1.${COLORS.reset} ${COLORS.bright}Full Setup${COLORS.reset} - Install complete framework with all features
     └─ Includes: Complete test suite, ESLint rules, documentation, Claude Skills,
        GitHub workflows, parallel runner, Docker support

  ${COLORS.yellow}2.${COLORS.reset} ${COLORS.bright}Specific Files${COLORS.reset} - Choose which modules to include
     └─ Copy only the features you need for your project
        Tip: pass ${COLORS.bright}.${COLORS.reset} to copy into the current directory

  ${COLORS.magenta}3.${COLORS.reset} ${COLORS.bright}Update Existing Project${COLORS.reset} - Refresh an existing project in place
     └─ Overwrites/adds template files, deletes obsolete ones, and stages
        every change in git so you can review and roll back individual edits
  `);

  const mode = await question(`${COLORS.magenta}Select setup mode (1-3):${COLORS.reset} `);

  switch (mode.trim()) {
    case '1':
      return 'full';
    case '2':
      return 'specific';
    case '3':
      return 'update';
    default:
      log('Invalid selection. Please choose 1, 2, or 3.', 'red');
      return selectSetupMode();
  }
}

async function selectModules() {
  const selectedModules = {};

  console.log(`\n${COLORS.bright}${COLORS.cyan}Module Selection:${COLORS.reset}`);
  console.log(`${COLORS.yellow}Select modules to include in your project:${COLORS.reset}\n`);

  for (const [key, module] of Object.entries(OPTIONAL_MODULES)) {
    console.log(`  ${COLORS.bright}${module.name}${COLORS.reset}`);
    console.log(`  ${COLORS.cyan}└─${COLORS.reset} ${module.description}`);

    const answer = await question(`  ${COLORS.magenta}Include this module?${COLORS.reset} (y/n): `);

    selectedModules[key] = answer.trim().toLowerCase() === 'y';
    console.log('');
  }

  return selectedModules;
}

async function cloneTemplate(projectName) {
  logStep('1/5', 'Cloning template from GitHub...');

  try {
    runRequiredCommand('git', ['clone', '--depth', '1', getTemplateUrl(), projectName], { stdio: 'inherit' }, 'Failed to clone template');
    log('Template cloned successfully', 'green');
  } catch (error) {
    log('Failed to clone template. Please check your internet connection.', 'red');
    throw error;
  }
}

// The scripts of the selected modules, and their devDependencies at the template's versions.
function collectModuleEntries(selectedModules, sourcePackageJson) {
  const selected = Object.entries(OPTIONAL_MODULES).filter(([key]) => selectedModules[key]);
  const scriptsToAdd = Object.assign({}, ...selected.map(([, module]) => module.scripts));
  const deps = selected.flatMap(([, module]) => module.devDependencies || []).filter((dep) => sourcePackageJson.devDependencies?.[dep]);
  const depsToAdd = Object.fromEntries(deps.map((dep) => [dep, sourcePackageJson.devDependencies[dep]]));
  return { scriptsToAdd, depsToAdd };
}

// A script name the project already uses keeps its command unless `overwriteScripts` is set (update mode, where the
// scripts belong to the template).
// Merges scripts and devDependencies into an existing package.json. Returns the script names that keep the project's own command, which are left out of the merge.
function mergeIntoPackageJson(packageJson, scriptsToAdd, depsToAdd, overwriteScripts) {
  const existingScripts = Object.fromEntries(Object.entries(packageJson.scripts || {}).filter(([, command]) => command !== NPM_TEST_PLACEHOLDER));
  const keptScripts = overwriteScripts ? [] : Object.keys(scriptsToAdd).filter((name) => name in existingScripts && existingScripts[name] !== scriptsToAdd[name]);
  const merged = Object.fromEntries(Object.entries(scriptsToAdd).filter(([name]) => !keptScripts.includes(name)));
  packageJson.scripts = { ...existingScripts, ...merged };
  packageJson.devDependencies = { ...packageJson.devDependencies, ...depsToAdd };
  return keptScripts;
}

function compareVersions(a, b) {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

// The lowest Node version a range allows, as [major, minor, patch]; zeros when the range has no lower bound.
function lowestNodeVersion(range) {
  const bounds = String(range || '')
    .split('||')
    .map((part) => part.trim().replace(/^[>=^~v\s]+/, ''))
    .map((version) => (/^\d/.test(version) ? version.split(/[.\s]/) : []))
    .map((parts) => [0, 1, 2].map((index) => Number.parseInt(parts[index], 10) || 0));
  return bounds.toSorted(compareVersions)[0];
}

// Raises the project's Node requirement to the template's when it allows an older version, since the template raises its
// own for security fixes. A stricter range and the other engines stay as they are.
function raiseNodeRequirement(packageJson, templateRange) {
  const current = packageJson.engines?.node;
  if (!templateRange || compareVersions(lowestNodeVersion(current), lowestNodeVersion(templateRange)) >= 0) return;
  packageJson.engines = { ...packageJson.engines, node: templateRange };
  log(`  Node requirement: ${current || 'none'} → ${templateRange}`, 'yellow');
}

// Copies the template's npm settings: `overrides`, which keep vulnerable transitive packages out, and `allowScripts`,
// which lets Cypress install its binary. An update refreshes the template's entries; a setup keeps the project's own.
function mergeNpmSettings(packageJson, sourcePackageJson, overwrite) {
  for (const field of ['overrides', 'allowScripts']) {
    const template = sourcePackageJson[field];
    if (template) packageJson[field] = overwrite ? { ...packageJson[field], ...template } : { ...template, ...packageJson[field] };
  }
}

async function copyOrUpdatePackageJson(projectPath, selectedModules, tempPath, { fullSetup = false, overwriteScripts = false } = {}) {
  logStep('2/2', 'Configuring package.json...');

  const packageJsonPath = path.join(projectPath, 'package.json');
  const tempPackageJsonPath = path.join(tempPath, 'package.json');

  // Read source package.json to get versions
  if (!fs.existsSync(tempPackageJsonPath)) {
    log('Source package.json not found', 'yellow');
    return;
  }

  const sourcePackageJson = JSON.parse(fs.readFileSync(tempPackageJsonPath, 'utf8'));

  const { scriptsToAdd, depsToAdd } = collectModuleEntries(selectedModules, sourcePackageJson);
  if (fullSetup) {
    Object.assign(scriptsToAdd, FULL_SETUP_SCRIPTS);
    for (const dep of FULL_SETUP_DEV_DEPENDENCIES) {
      if (sourcePackageJson.devDependencies?.[dep]) depsToAdd[dep] = sourcePackageJson.devDependencies[dep];
    }
  }

  let packageJson;

  // Check if package.json exists in target directory
  if (fs.existsSync(packageJsonPath)) {
    // Merge into existing package.json
    log('  Merging scripts and dependencies into existing package.json...', 'cyan');
    packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));

    const keptScripts = mergeIntoPackageJson(packageJson, scriptsToAdd, depsToAdd, overwriteScripts);

    log('  ✓ Scripts and dependencies merged', 'green');
    if (keptScripts.length > 0) {
      log(`  Kept your own command for: ${keptScripts.join(', ')}. The template's versions are in its package.json.`, 'yellow');
    }
  } else {
    // Create new package.json
    log('  Creating new package.json...', 'cyan');
    packageJson = {
      scripts: scriptsToAdd,
      devDependencies: depsToAdd,
    };

    log('  ✓ New package.json created', 'green');
  }

  if (fullSetup) {
    raiseNodeRequirement(packageJson, sourcePackageJson.engines?.node);
    mergeNpmSettings(packageJson, sourcePackageJson, overwriteScripts);
  }

  // Write package.json
  fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2) + '\n');
  log('Package.json configured', 'green');
}

// Copies one entry of a module, a file or a directory, from the template when it has it, keeping a seed-only file the
// project already has. Returns the files it covers, to record in the manifest.
function copyModuleEntry(projectPath, tempPath, filePath) {
  const sourcePath = path.join(tempPath, filePath);
  if (!fs.existsSync(sourcePath)) return [];
  const isDirectory = fs.statSync(sourcePath).isDirectory();
  const files = isDirectory ? buildTemplateFileList(sourcePath).map((rel) => path.posix.join(filePath, rel)) : [filePath];
  const managed = files.filter((rel) => !isExcludedFromUpdate(rel) && !FULL_SETUP_ONLY_FILES.has(rel));
  for (const rel of managed) {
    const destPath = path.join(projectPath, rel);
    if (isSeedOnlyFile(rel) && fs.existsSync(destPath)) continue;
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.copyFileSync(path.join(tempPath, rel), destPath);
  }
  return managed;
}

// Copies the files of the selected modules. Returns every file copied.
function copyModuleFiles(projectPath, tempPath, selectedModules) {
  const installedFiles = [];
  for (const [key, module] of Object.entries(OPTIONAL_MODULES).filter(([moduleKey]) => selectedModules[moduleKey])) {
    for (const filePath of module.files) installedFiles.push(...copyModuleEntry(projectPath, tempPath, filePath));
    log(`  ✓ ${OPTIONAL_MODULES[key].name} copied`, 'green');
  }
  return installedFiles;
}

async function copySpecificFiles(projectName, selectedModules) {
  logStep('1/2', 'Copying selected files...');

  const projectPath = path.resolve(projectName);
  const tempPath = fs.mkdtempSync(path.join(os.tmpdir(), 'cypress-start-clone-'));

  try {
    // Clone to temporary directory
    log('  Downloading files from GitHub...', 'cyan');
    runRequiredCommand('git', ['clone', '--depth', '1', getTemplateUrl(), tempPath], { stdio: 'pipe' }, 'Failed to download template files');

    // Create project directory
    fs.mkdirSync(projectPath, { recursive: true });

    // Track every file copied so an update can later manage them.
    const installedFiles = copyModuleFiles(projectPath, tempPath, selectedModules);

    // Copy or update package.json with selected module scripts/dependencies
    await copyOrUpdatePackageJson(projectPath, selectedModules, tempPath);

    // Record installed files so a future update can manage them.
    const templateVersion = getTemplateVersion(tempPath);
    writeManifest(projectPath, installedFiles, templateVersion);

    // Clean up temp directory
    fs.rmSync(tempPath, { recursive: true, force: true });

    log('Selected files copied successfully', 'green');
  } catch (error) {
    // Clean up on error
    if (fs.existsSync(tempPath)) {
      fs.rmSync(tempPath, { recursive: true, force: true });
    }
    log('Failed to copy files. Please check your internet connection.', 'red');
    throw error;
  }
}

// Copies every template-managed file into the project, writing only when the
// content actually differs so git shows a minimal, reviewable diff. Returns the
// list of managed files plus how many were added/updated.
function syncTemplateFiles(projectPath, templatePath) {
  const newFiles = buildTemplateFileList(templatePath);
  let added = 0;
  let updated = 0;

  for (const rel of newFiles) {
    const src = path.join(templatePath, rel);
    const dest = path.join(projectPath, rel);
    const srcContent = fs.readFileSync(src);

    if (fs.existsSync(dest)) {
      if (isSeedOnlyFile(rel) || fs.readFileSync(dest).equals(srcContent)) {
        continue;
      }
      fs.writeFileSync(dest, srcContent);
      updated++;
    } else {
      const destDir = path.dirname(dest);
      if (!fs.existsSync(destDir)) {
        fs.mkdirSync(destDir, { recursive: true });
      }
      fs.writeFileSync(dest, srcContent);
      added++;
    }
  }

  return { newFiles, added, updated };
}

// Deletes files that were installed previously but no longer exist in the
// template, then prunes any directories left empty. Returns the delete count.
function deleteObsoleteFiles(projectPath, previousFiles, newFiles) {
  const toDelete = computeFilesToDelete(previousFiles, newFiles);
  let deleted = 0;

  for (const rel of toDelete) {
    const dest = path.join(projectPath, rel);
    if (fs.existsSync(dest)) {
      fs.rmSync(dest, { force: true });
      removeEmptyParents(projectPath, path.dirname(dest));
      deleted++;
    }
  }

  return deleted;
}

function createSensitiveDataFilesFromExample(projectPath, options = {}) {
  const { overwriteExisting = false } = options;
  const sensitivePath = path.join(projectPath, 'cypress', 'sensitive-data');
  const examplePath = path.join(sensitivePath, 'env-users.example.json');
  const targetFiles = ['dev-users.json', 'qa-users.json'];
  const createdFiles = [];

  // Ensure sensitive-data directory exists
  if (!fs.existsSync(sensitivePath)) {
    fs.mkdirSync(sensitivePath, { recursive: true });
  }

  if (!fs.existsSync(examplePath)) {
    return createdFiles;
  }

  for (const fileName of targetFiles) {
    const targetPath = path.join(sensitivePath, fileName);
    if (overwriteExisting || !fs.existsSync(targetPath)) {
      fs.copyFileSync(examplePath, targetPath);
      createdFiles.push(`cypress/sensitive-data/${fileName}`);
    }
  }

  return createdFiles;
}

// Asks before updating a directory that is not a git repository, or one with uncommitted changes; throws on "no".
async function confirmUpdateTarget(projectPath, gitAvailable) {
  if (gitAvailable) {
    const status = spawnSync('git', ['status', '--porcelain'], { cwd: projectPath, stdio: 'pipe' });
    if (!status.stdout || status.stdout.toString().trim().length === 0) return;
    log('You have uncommitted changes. Committing or stashing them first makes it easier to isolate the update diff.', 'yellow');
  } else {
    log("Target is not a git repository. Changes will still be applied, but you won't be able to review or roll them back via git staging.", 'yellow');
  }
  const proceed = await question(`${COLORS.magenta}Continue anyway? (y/n):${COLORS.reset} `);
  if (proceed.trim().toLowerCase() !== 'y') {
    throw new Error(gitAvailable ? 'Update cancelled - working tree is not clean' : 'Update cancelled - target is not a git repository');
  }
}

async function updateProject(target) {
  const projectPath = path.resolve(target || '.');

  logStep('1/5', 'Preparing update...');

  if (!fs.existsSync(projectPath) || !fs.statSync(projectPath).isDirectory()) {
    log(`Target directory "${projectPath}" does not exist.`, 'red');
    throw new Error('Target directory not found');
  }

  const gitAvailable = isGitRepository(projectPath);
  await confirmUpdateTarget(projectPath, gitAvailable);

  const tempPath = fs.mkdtempSync(path.join(os.tmpdir(), 'cypress-start-update-'));

  try {
    logStep('2/5', 'Downloading latest template...');
    runRequiredCommand('git', ['clone', '--depth', '1', getTemplateUrl(), tempPath], { stdio: 'pipe' }, 'Failed to download latest template');

    const templateVersion = getTemplateVersion(tempPath);

    logStep('3/5', 'Applying template files...');
    const { newFiles, added, updated } = syncTemplateFiles(projectPath, tempPath);
    log(`  ✓ ${added} added, ${updated} updated`, 'green');

    // Refresh scripts and dependency versions without clobbering user's custom keys.
    const allModules = Object.fromEntries(Object.keys(OPTIONAL_MODULES).map((key) => [key, true]));
    await copyOrUpdatePackageJson(projectPath, allModules, tempPath, { fullSetup: true, overwriteScripts: true });

    const createdCredentialFiles = createSensitiveDataFilesFromExample(projectPath);
    if (createdCredentialFiles.length > 0) {
      log(`  ✓ Credential file(s) created from example: ${createdCredentialFiles.join(', ')}`, 'green');
    }

    logStep('4/5', 'Removing obsolete files...');
    const previousManifest = readManifest(projectPath);
    if (!previousManifest) {
      log('  No previous manifest found - skipping deletion to avoid removing your files.', 'yellow');
    }
    const deleted = deleteObsoleteFiles(projectPath, previousManifest?.files, newFiles);
    log(`  ✓ ${deleted} obsolete file(s) removed`, 'green');

    writeManifest(projectPath, newFiles, templateVersion);

    logStep('5/5', 'Staging changes for review...');
    if (gitAvailable) {
      runRequiredCommand('git', ['add', '-A'], { cwd: projectPath, stdio: 'pipe' }, 'Failed to stage update changes');
      log('  ✓ All changes staged', 'green');
    } else {
      log('  Skipped (not a git repository)', 'yellow');
    }

    return { projectPath, gitAvailable, added, updated, deleted, templateVersion };
  } finally {
    if (fs.existsSync(tempPath)) {
      fs.rmSync(tempPath, { recursive: true, force: true });
    }
  }
}

// The template repository also ships this CLI. A cloned project keeps only the framework: the CLI code, its test
// workflow, and the npm package fields that publish the CLI are removed, and package.json takes the project's name.
// The template's own CLI, README showcase, and sponsor button: none of them belongs in a generated project.
// isExcludedFromUpdate skips the same paths on update and in-place setup.
const CLI_TOOLING_PATHS = ['bin', 'assets', path.join('.github', 'workflows', 'cli-tests.yml'), path.join('.github', 'FUNDING.yml')];

function pruneCliTooling(projectPath) {
  for (const relPath of CLI_TOOLING_PATHS) fs.rmSync(path.join(projectPath, relPath), { recursive: true, force: true });

  const packageJsonPath = path.join(projectPath, 'package.json');
  if (!fs.existsSync(packageJsonPath)) return;
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  delete packageJson.bin;
  delete packageJson.files;
  delete packageJson.repository;
  if (packageJson.scripts) delete packageJson.scripts['test:cli'];
  packageJson.name = path.basename(path.resolve(projectPath));
  packageJson.private = true;
  fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2) + '\n');
}

async function cleanupGitHistory(projectName) {
  logStep('2/5', 'Initializing fresh repository...');

  const projectPath = path.resolve(projectName);
  const gitPath = path.join(projectPath, '.git');

  // Remove existing .git directory
  if (fs.existsSync(gitPath)) {
    fs.rmSync(gitPath, { recursive: true, force: true });
  }

  // Initialize new git repository
  spawnSync('git', ['init'], { cwd: projectPath, stdio: 'inherit' });
  log('Fresh git repository initialized', 'green');
}

async function setupSensitiveData(projectName, setupMode, options = {}) {
  // Only setup sensitive data in full mode
  if (setupMode !== 'full') {
    return;
  }

  logStep('3/5', 'Setting up credentials structure...');

  const projectPath = path.resolve(projectName);
  const createdFiles = createSensitiveDataFilesFromExample(projectPath, options);

  if (createdFiles.length > 0) {
    log('Credentials files created from example', 'green');
  }
}

function runNpmInstall(projectPath, followUpMessage) {
  try {
    const result = spawnSync('npm', ['install'], { cwd: projectPath, stdio: 'inherit' });
    if (result.error || result.status !== 0) {
      log('Warning: Failed to install dependencies automatically', 'yellow');
      if (followUpMessage) {
        log(followUpMessage, 'yellow');
      }
      return false;
    }
    log('Dependencies installed successfully', 'green');
    return true;
  } catch {
    log('Warning: Failed to install dependencies automatically', 'yellow');
    if (followUpMessage) {
      log(followUpMessage, 'yellow');
    }
    return false;
  }
}

async function installDependencies(projectName) {
  logStep('4/5', 'Installing dependencies...');
  log('This may take a few minutes...', 'yellow');

  const projectPath = path.resolve(projectName);

  return runNpmInstall(projectPath, 'You can run "npm install" manually in your project directory');
}

// Full setup into an existing directory — copies every template file,
// merges package.json, sets up credentials, writes the manifest, and installs
// dependencies, but leaves .git untouched so the user keeps their git history.
async function installFullIntoExistingDirectory(projectPath) {
  const tempPath = fs.mkdtempSync(path.join(os.tmpdir(), 'cypress-start-full-'));

  try {
    logStep('1/4', 'Downloading latest template...');
    runRequiredCommand('git', ['clone', '--depth', '1', getTemplateUrl(), tempPath], { stdio: 'pipe' }, 'Failed to download template');

    const templateVersion = getTemplateVersion(tempPath);

    logStep('2/4', 'Copying template files...');
    const { newFiles, added, updated } = syncTemplateFiles(projectPath, tempPath);
    log(`  ✓ ${added} added, ${updated} updated`, 'green');

    logStep('3/4', 'Configuring package.json...');
    const allModules = Object.fromEntries(Object.keys(OPTIONAL_MODULES).map((key) => [key, true]));
    await copyOrUpdatePackageJson(projectPath, allModules, tempPath, { fullSetup: true });

    // Set up credentials from example if they don't exist yet.
    await setupSensitiveData(projectPath, 'full');

    writeManifest(projectPath, newFiles, templateVersion);

    logStep('4/4', 'Installing dependencies...');
    log('This may take a few minutes...', 'yellow');
    runNpmInstall(projectPath, 'Run "npm install" manually.');
  } finally {
    if (fs.existsSync(tempPath)) {
      fs.rmSync(tempPath, { recursive: true, force: true });
    }
  }
}

function centerText(text, width) {
  return text.padStart(Math.floor((width + text.length) / 2)).padEnd(width);
}

// `  ✓ Included modules:` and its bullet list, or nothing for an empty list.
function moduleListText(heading, names) {
  if (names.length === 0) return '';
  const bullets = names.map((name) => '    • ' + name + '\n').join('');
  return `  ${heading}${COLORS.reset}\n${bullets}\n`;
}

// The configuration line of the success message, with the included and excluded modules of a specific setup.
function modulesInfoText(setupMode, selectedModules) {
  if (setupMode === 'full') return `${COLORS.bright}Installed Configuration:${COLORS.reset} Full Setup - All modules included\n\n`;
  if (setupMode !== 'specific') return '';
  const modules = Object.entries(OPTIONAL_MODULES);
  const included = modules.filter(([key]) => selectedModules[key]).map(([, module]) => module.name);
  const excluded = modules.filter(([key]) => !selectedModules[key]).map(([, module]) => module.name);
  return `${COLORS.bright}Configuration:${COLORS.reset} Specific Files Only\n\n` + moduleListText(`${COLORS.green}✓ Included modules:`, included) + moduleListText(`${COLORS.yellow}✗ Excluded modules:`, excluded);
}

function printSuccessMessage(projectName, setupMode, selectedModules) {
  const projectPath = path.resolve(projectName);

  const modulesInfo = modulesInfoText(setupMode, selectedModules);

  const docsSection = selectedModules?.documentation
    ? `${COLORS.bright}Documentation:${COLORS.reset}
  - Constraints, Examples & Specs: ${COLORS.blue}docs/constraints-examples-specs-approach.md${COLORS.reset}
  - ESLint Custom Rules: ${COLORS.blue}docs/eslint-custom-rules.md${COLORS.reset}
  - Localization Testing: ${COLORS.blue}docs/localization-testing.md${COLORS.reset}
  - FAQ: ${COLORS.blue}docs/faq.md${COLORS.reset}

`
    : '';

  // Full mode vs Specific mode next steps
  let nextSteps;
  if (setupMode === 'full') {
    const lintScript = selectedModules?.eslintCustomRules !== false ? `     npm run lint             ${COLORS.yellow}# Run ESLint checks${COLORS.reset}\n` : '';
    const parallelScript = selectedModules?.parallelRunner !== false ? `     npm run test:parallel     ${COLORS.yellow}# Run tests in parallel${COLORS.reset}\n` : '';

    nextSteps = `${COLORS.bright}Next steps:${COLORS.reset}

  ${COLORS.cyan}1. Navigate to your project:${COLORS.reset}
     cd ${projectName}

  ${COLORS.cyan}2. Run tests:${COLORS.reset}
     npm run test              ${COLORS.yellow}# Run all tests in headless mode${COLORS.reset}
${lintScript}${parallelScript}     npx cypress open          ${COLORS.yellow}# Open Cypress UI${COLORS.reset}

${docsSection}`;
  } else {
    // Specific files mode - copied files and created/updated package.json
    const navigationStep =
      projectName === '.'
        ? `  ${COLORS.cyan}1. Stay in the current directory:${COLORS.reset}
     ${COLORS.yellow}# Files were copied into the folder where you ran the command${COLORS.reset}`
        : `  ${COLORS.cyan}1. Navigate to the directory:${COLORS.reset}
     cd ${projectName}`;

    nextSteps = `${COLORS.bright}Next steps:${COLORS.reset}

${navigationStep}

  ${COLORS.cyan}2. Review package.json:${COLORS.reset}
     ${COLORS.yellow}# Scripts and dependencies have been added automatically${COLORS.reset}

  ${COLORS.cyan}3. Install dependencies:${COLORS.reset}
     npm install

  ${COLORS.cyan}4. Start using the files!${COLORS.reset}
     ${COLORS.yellow}# All selected modules are ready to use${COLORS.reset}

${docsSection}`;
  }

  console.log(`
${COLORS.green}${COLORS.bright}
╔═══════════════════════════════════════════════════════════╗
║                                                           ║
║${centerText(setupMode === 'full' ? 'Project Created Successfully!' : 'Files Copied Successfully!', 59)}║
║                                                           ║
╚═══════════════════════════════════════════════════════════╝
${COLORS.reset}
${COLORS.bright}Location:${COLORS.reset} ${projectPath}

${modulesInfo}${nextSteps}${COLORS.bright}Useful Links:${COLORS.reset}
  - GitHub: ${COLORS.blue}https://github.com/IvanZdanovich/cypress-start${COLORS.reset}
  - Cypress Docs: ${COLORS.blue}https://docs.cypress.io${COLORS.reset}

${COLORS.green}Happy Testing!${COLORS.reset}
  `);
}

function printUpdateSuccess(result) {
  const { projectPath, gitAvailable, added, updated, deleted, templateVersion } = result;

  // bug-log.json is seed-only, so an update keeps entries the updated example specs may no longer reference.
  const referencesNote = fs.existsSync(path.join(path.resolve(projectPath), 'scripts', 'check-references.js'))
    ? `
${COLORS.bright}Check your bug log:${COLORS.reset}
  The update keeps bug-log/bug-log.json as it was, so it can list bugs the updated specs no longer reference.
  Run ${COLORS.cyan}npm run check:references${COLORS.reset} and delete each entry it names.
`
    : '';

  const rollbackSection = gitAvailable
    ? `${COLORS.bright}Review & roll back individual changes:${COLORS.reset}
  All changes are staged. Inspect them and undo anything you want to keep:

  ${COLORS.cyan}Review the staged diff:${COLORS.reset}
     git diff --staged

  ${COLORS.cyan}Roll back a specific file (unstage + restore original):${COLORS.reset}
     git restore --staged <file>
     git restore <file>

  ${COLORS.cyan}Roll back everything:${COLORS.reset}
     git restore --staged .
     git restore .
`
    : `${COLORS.yellow}This folder is not a git repository, so changes were applied in place
  without staging. Review them manually before committing.${COLORS.reset}
`;

  console.log(`
${COLORS.green}${COLORS.bright}
╔═══════════════════════════════════════════════════════════╗
║                                                           ║
║               Project Updated Successfully!               ║
║                                                           ║
╚═══════════════════════════════════════════════════════════╝
${COLORS.reset}
${COLORS.bright}Location:${COLORS.reset} ${projectPath}
${COLORS.bright}Template version:${COLORS.reset} ${templateVersion || 'unknown'}

${COLORS.bright}Summary:${COLORS.reset}
  ${COLORS.green}• ${added} file(s) added${COLORS.reset}
  ${COLORS.blue}• ${updated} file(s) updated${COLORS.reset}
  ${COLORS.yellow}• ${deleted} obsolete file(s) removed${COLORS.reset}

${COLORS.bright}Install the updated dependencies:${COLORS.reset}
  Run ${COLORS.cyan}npm install${COLORS.reset}: the update changes package.json but installs nothing.
${referencesNote}
${rollbackSection}
${COLORS.bright}Useful Links:${COLORS.reset}
  - GitHub: ${COLORS.blue}https://github.com/IvanZdanovich/cypress-start${COLORS.reset}
  - Cypress Docs: ${COLORS.blue}https://docs.cypress.io${COLORS.reset}

${COLORS.green}Happy Testing!${COLORS.reset}
  `);
}

// For specific-files setup an existing directory (e.g. ".") is intentional.
// For full setup, if the target already exists, offer to install into it
// in place so the user can keep their existing git history. Otherwise keep
// prompting until a valid fresh name is supplied.
async function confirmProjectName(name, setupMode) {
  let projectName = name;
  while (true) {
    const targetPath = path.resolve(projectName);
    const exists = fs.existsSync(targetPath) && fs.statSync(targetPath).isDirectory();

    if (setupMode === 'full' && exists) {
      log(`\nDirectory "${projectName}" already exists.`, 'yellow');
      const answer = await question(`${COLORS.magenta}Install the full framework here and keep your existing git history? (y/n):${COLORS.reset} `);
      if (answer.trim().toLowerCase() === 'y') return { projectName, installInPlace: true };
      // Ask for a different name
      projectName = await question(`${COLORS.blue}Enter a new project name:${COLORS.reset} `);
      continue;
    }

    if (await validateProjectName(projectName, { allowExistingDirectory: setupMode === 'specific' })) return { projectName, installInPlace: false };
    projectName = await question(`${COLORS.blue}Enter a valid project name:${COLORS.reset} `);
  }
}

// The full setup: into the existing directory, keeping its .git, or as a fresh clone.
async function runFullSetup(projectName, installInPlace) {
  if (installInPlace) {
    // Install into the existing directory, preserving .git
    await installFullIntoExistingDirectory(path.resolve(projectName));
    log('\nFramework installed into existing directory', 'green');
  } else {
    // Execute full setup steps (5 steps) for a fresh directory
    await cloneTemplate(projectName);
    pruneCliTooling(path.resolve(projectName));
    await cleanupGitHistory(projectName);
    await setupSensitiveData(projectName, 'full', { overwriteExisting: true });

    // Record installed files so future updates can manage them.
    const fullProjectPath = path.resolve(projectName);
    writeManifest(fullProjectPath, buildTemplateFileList(fullProjectPath), getTemplateVersion(fullProjectPath));

    await installDependencies(projectName);

    // Final step
    logStep('5/5', 'Finalizing setup...');
    log('Setup complete', 'green');
  }
}

async function main() {
  try {
    printBanner();

    // The first CLI argument is the project name (create modes) or the target
    // directory to update (update mode).
    let projectName = process.argv[2];

    // Select setup mode before validating the name, because "update" targets an
    // existing directory whereas the create modes require a fresh one.
    const setupMode = await selectSetupMode();

    let selectedModules = {};

    if (setupMode === 'update') {
      if (!projectName) {
        const answer = await question(`${COLORS.blue}Enter path to the project to update (default: current directory):${COLORS.reset} `);
        projectName = answer.trim() || '.';
      }

      log('\nUpdate mode selected - refreshing the project in place', 'cyan');

      const result = await updateProject(projectName);

      rl?.close();
      printUpdateSuccess(result);
      return;
    }

    if (!projectName) {
      projectName = await question(`${COLORS.blue}Enter project name:${COLORS.reset} `);
    }

    let installInPlace;
    ({ projectName, installInPlace } = await confirmProjectName(projectName, setupMode));

    if (setupMode === 'full') {
      // Include all modules
      selectedModules = Object.fromEntries(Object.keys(OPTIONAL_MODULES).map((key) => [key, true]));
      log('\nFull setup selected - all modules will be included', 'green');
      await runFullSetup(projectName, installInPlace);
    } else if (setupMode === 'specific') {
      // Let user select modules
      log('\nStarting module selection...', 'cyan');
      selectedModules = await selectModules();
      log('\nModule selection complete', 'green');

      // Execute specific files setup steps (only 2 steps - no git, no npm)
      await copySpecificFiles(projectName, selectedModules);

      log('\nFiles copied successfully!', 'green');
    }

    rl?.close();

    // Print success message
    printSuccessMessage(projectName, setupMode, selectedModules);
  } catch (error) {
    console.error(`\n${COLORS.red}${COLORS.bright}Error:${COLORS.reset} ${error.message}`);
    rl?.close();
    process.exit(1);
  }
}

// Only run the interactive CLI and register the SIGINT handler when this file
// is executed directly, so the module can be required in tests without side effects.
if (require.main === module) {
  // Handle SIGINT (Ctrl+C)
  process.on('SIGINT', () => {
    console.log(`\n\n${COLORS.yellow}Setup cancelled by user${COLORS.reset}`);
    rl?.close();
    process.exit(0);
  });

  main();
}

module.exports = {
  OPTIONAL_MODULES,
  FULL_SETUP_SCRIPTS,
  FULL_SETUP_DEV_DEPENDENCIES,
  pruneCliTooling,
  MANIFEST_FILE,
  validateProjectName,
  copySpecificFiles,
  copyOrUpdatePackageJson,
  isExcludedFromUpdate,
  copyModuleEntry,
  isSeedOnlyFile,
  buildTemplateFileList,
  readManifest,
  writeManifest,
  computeFilesToDelete,
  getTemplateVersion,
  syncTemplateFiles,
  deleteObsoleteFiles,
  createSensitiveDataFilesFromExample,
  runNpmInstall,
  updateProject,
  installFullIntoExistingDirectory,
};
