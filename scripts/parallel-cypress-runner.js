#!/usr/bin/env node
/**
 * Parallel Cypress Test Runner
 *
 * Discovers Cypress test files by naming patterns and executes them in parallel chunks
 * within a single Docker container. Chunks are balanced by estimated duration: each spec
 * file is weighed by its `it` count and its test type (integration/e2e × ui/api).
 */

const { spawn, exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const { finished } = require('stream');
const { glob } = require('glob');
const espree = require('espree');

// Saves the whole run for the dashboard's Local runs tab once it ends.
const localRuns = (() => {
  try {
    return require('./local-runs-lib');
  } catch {
    return null;
  }
})();

// Configuration
const WORKSPACE_ROOT = process.env.WORKSPACE_ROOT || process.cwd();
const PARALLEL_STREAMS = Math.max(1, parseInt(process.env.PARALLEL_STREAMS || '3', 10));
const SPEC_PATTERN = process.env.SPEC_PATTERN || '';
const IS_CI = process.env.CI === 'true';
const CHUNK_STRATEGY = process.env.CHUNK_STRATEGY || 'unified'; // 'unified' or 'domain'
const DRY_RUN = process.env.DRY_RUN === 'true'; // print the chunk plan without running Cypress

// Estimated cost model, in seconds. A spec file costs SPEC_OVERHEAD_SECONDS (Cypress
// loads the spec and its support files) plus its `it` count times the per-test cost of
// its type. Defaults come from mochawesome reports of this project's suite: API tests
// wait on the network, e2e tests walk whole user flows, integration UI tests are short.
// Override with SPEC_OVERHEAD_SECONDS=4 or SECONDS_PER_TEST='{"e2eUi":1.2}'.
const DEFAULT_SPEC_OVERHEAD_SECONDS = 3;
const DEFAULT_SECONDS_PER_TEST = {
  integrationApi: 0.2,
  integrationUi: 0.1,
  e2eApi: 0.3,
  e2eUi: 0.5,
  custom: 0.3,
};

// Pre-setup tests that must run first
const PRE_SETUP_PATTERN = '';

// Test domain patterns - used when SPEC_PATTERN is not provided
const TEST_DOMAINS = {
  integrationApi: {
    name: 'Integration API Tests',
    pattern: 'cypress/integration/api/**/*.api.spec.js',
  },
  integrationUi: {
    name: 'Integration UI Tests',
    pattern: 'cypress/integration/ui/**/*.ui.spec.js',
  },
  e2eApi: {
    name: 'E2E API Tests',
    pattern: 'cypress/e2e/**/*.api.spec.js',
  },
  e2eUi: {
    name: 'E2E UI Tests',
    pattern: 'cypress/e2e/**/*.ui.spec.js',
  },
};

/**
 * Start Xvfb servers for CI environment
 * @param {number} count - Number of Xvfb servers to start
 * @returns {Promise<void>}
 */
function startXvfbServers(count) {
  return new Promise((resolve, reject) => {
    if (!IS_CI) {
      console.log('Not in CI environment, skipping Xvfb setup');
      resolve();
      return;
    }

    console.log(`Starting ${count} Xvfb server(s) for parallel execution...`);

    const commands = [];
    for (let i = 99; i < 99 + count; i++) {
      commands.push(`Xvfb :${i} -screen 0 1280x1024x24 -ac -nolisten tcp -nolisten unix > /dev/null 2>&1 &`);
    }

    // Use newlines to properly separate background commands
    const startCommand = commands.join('\nsleep 0.1\n') + '\nsleep 0.5';

    exec(startCommand, { shell: '/bin/bash' }, (error) => {
      if (error) {
        console.error('Failed to start Xvfb servers:', error.message);
        reject(error);
        return;
      }

      // Give Xvfb servers time to initialize
      setTimeout(() => {
        console.log(`Xvfb servers started on displays :99 to :${98 + count}`);
        resolve();
      }, 500);
    });
  });
}

const STDOUT_WRITE_CHUNK_SIZE = 64 * 1024;

// ANSI colour codes (ESC[...m) that Cypress wraps its run summary in. ESC is
// built from its char code so the pattern holds no control-character escape.
const ANSI_SGR_PATTERN = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

/**
 * Write text to stdout and wait until each chunk is flushed, so piped output is not truncated on exit
 * @param {string} text - Text to write
 * @returns {Promise<void>}
 */
async function writeToStdout(text) {
  const data = Buffer.from(text, 'utf8');
  for (let offset = 0; offset < data.length; offset += STDOUT_WRITE_CHUNK_SIZE) {
    const chunk = data.subarray(offset, offset + STDOUT_WRITE_CHUNK_SIZE);
    await new Promise((resolve) => process.stdout.write(chunk, () => resolve()));
  }
}

/**
 * Wait until the given readable streams have finished emitting data
 * @param {Array<import('stream').Readable|null|undefined>} streams - Streams to wait for
 * @returns {Promise<void>}
 */
function waitForStreamsToFinish(streams) {
  return Promise.all(
    streams.filter(Boolean).map(
      (stream) =>
        new Promise((resolve) => {
          if (stream.destroyed || stream.readableEnded) {
            resolve();
            return;
          }
          finished(stream, () => resolve());
        }),
    ),
  );
}

/**
 * Cleanup Xvfb servers on exit
 */
function cleanupXvfbServers() {
  if (!IS_CI) return;

  exec('pkill -f Xvfb', (error) => {
    if (error) {
      console.error('Failed to cleanup Xvfb servers:', error.message);
    }
  });
}

/**
 * Discover test files matching a glob pattern
 * @param {string} pattern - Glob pattern to match files
 * @returns {Promise<string[]>} Array of relative file paths
 */
async function discoverTestFiles(pattern) {
  try {
    const absolutePattern = path.join(WORKSPACE_ROOT, pattern);
    const files = await glob(absolutePattern, {
      nodir: true,
      absolute: false,
    });

    // Convert to relative paths from workspace root
    return files.map((file) => path.relative(WORKSPACE_ROOT, file)).toSorted();
  } catch (error) {
    console.error(`Error discovering files for pattern ${pattern}:`, error.message);
    return [];
  }
}

/**
 * Read the cost model from environment values, falling back to the defaults on bad input.
 * @param {{ SPEC_OVERHEAD_SECONDS?: string, SECONDS_PER_TEST?: string }} env
 * @returns {{ specOverhead: number, secondsPerTest: Object<string, number>, warnings: string[] }}
 */
function readCostModel(env) {
  const warnings = [];
  let specOverhead = DEFAULT_SPEC_OVERHEAD_SECONDS;
  if (env.SPEC_OVERHEAD_SECONDS !== undefined && env.SPEC_OVERHEAD_SECONDS !== '') {
    const value = Number(env.SPEC_OVERHEAD_SECONDS);
    if (Number.isFinite(value) && value >= 0) specOverhead = value;
    else warnings.push(`SPEC_OVERHEAD_SECONDS="${env.SPEC_OVERHEAD_SECONDS}" is not a non-negative number; using ${DEFAULT_SPEC_OVERHEAD_SECONDS}`);
  }

  let overrides = {};
  if (env.SECONDS_PER_TEST) {
    try {
      overrides = JSON.parse(env.SECONDS_PER_TEST);
    } catch (error) {
      warnings.push(`SECONDS_PER_TEST is not valid JSON (${error.message}); using defaults`);
    }
  }
  const validOverrides = Object.entries(overrides).filter(([key, value]) => {
    const valid = key in DEFAULT_SECONDS_PER_TEST && Number.isFinite(value) && value >= 0;
    if (!valid) warnings.push(`SECONDS_PER_TEST: ignoring "${key}": ${JSON.stringify(value)} (known types: ${Object.keys(DEFAULT_SECONDS_PER_TEST).join(', ')})`);
    return valid;
  });

  return { specOverhead, secondsPerTest: { ...DEFAULT_SECONDS_PER_TEST, ...Object.fromEntries(validOverrides) }, warnings };
}

const TEST_CALLS = new Set(['it', 'specify']);
const SUITE_CALLS = new Set(['describe', 'context']);
const SKIPPED_TEST_CALLS = new Set(['xit', 'xspecify']);
const SKIPPED_SUITE_CALLS = new Set(['xdescribe', 'xcontext']);

/**
 * Name a Mocha call: `it(...)` → { name: 'it', skip: false }, `it.skip(...)` → { name: 'it', skip: true }.
 * @param {object} callee - CallExpression callee
 * @returns {{ name: string, skip: boolean }|null}
 */
function describeCall(callee) {
  if (callee.type === 'Identifier') {
    if (SKIPPED_TEST_CALLS.has(callee.name)) return { name: 'it', skip: true };
    if (SKIPPED_SUITE_CALLS.has(callee.name)) return { name: 'describe', skip: true };
    return { name: callee.name, skip: false };
  }
  if (callee.type === 'MemberExpression' && callee.object.type === 'Identifier' && callee.property.type === 'Identifier') {
    return { name: callee.object.name, skip: callee.property.name === 'skip' };
  }
  return null;
}

/** The child nodes of an AST node, its parent left out. */
function childNodes(node) {
  return Object.entries(node)
    .filter(([key]) => key !== 'parent')
    .flatMap(([, value]) => (Array.isArray(value) ? value : [value]))
    .filter((value) => value && typeof value === 'object');
}

/** Tests in an AST node: an `it`/`specify` call counts one unless skipped, and a skipped suite counts none. */
function countTestNodes(node) {
  if (!node || typeof node.type !== 'string') return 0;
  const call = node.type === 'CallExpression' ? describeCall(node.callee) : null;
  if (call && TEST_CALLS.has(call.name)) return call.skip ? 0 : 1;
  if (call && SUITE_CALLS.has(call.name) && call.skip) return 0;
  return childNodes(node).reduce((count, child) => count + countTestNodes(child), 0);
}

/**
 * Count the `it`/`specify` blocks that will run in a spec source. Skipped tests and tests
 * inside skipped suites are not counted. Tests generated in a loop count once.
 * Falls back to a line regex when the source does not parse.
 * @param {string} source - Spec file source
 * @returns {number}
 */
function countTests(source) {
  let ast;
  try {
    ast = espree.parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  } catch {
    // Unparseable source: count the lines that open a test, each trimmed first so the pattern never spans lines.
    return source.split('\n').filter((line) => /^(?:it|specify)(?:\.only)?\s*\(/.test(line.trimStart())).length;
  }

  return countTestNodes(ast);
}

/**
 * Estimate how long a spec file takes to run.
 * @param {{ file: string, domain: string, tests: number }} spec
 * @param {{ specOverhead: number, secondsPerTest: Object<string, number> }} costModel
 * @returns {{ file: string, domain: string, tests: number, cost: number }}
 */
function weighSpec(spec, costModel) {
  const perTest = costModel.secondsPerTest[spec.domain] ?? costModel.secondsPerTest.custom;
  return { ...spec, cost: costModel.specOverhead + spec.tests * perTest };
}

/**
 * Pack weighted spec files into at most numChunks chunks of near-equal estimated duration,
 * using longest-processing-time-first: heaviest file first, each into the lightest chunk.
 * Deterministic: ties break on file path and chunk order. Files inside a chunk are grouped
 * by type, then sorted by path.
 * @param {Array<{ file: string, domain: string, tests: number, cost: number }>} specs
 * @param {number} numChunks
 * @returns {Array<{ specs: Array<{ file: string, domain: string, tests: number, cost: number }>, cost: number, tests: number }>}
 */
function balanceIntoChunks(specs, numChunks) {
  const chunkCount = Math.min(Math.max(1, numChunks), specs.length);
  const chunks = Array.from({ length: chunkCount }, () => ({ specs: [], cost: 0, tests: 0 }));
  const heaviestFirst = specs.toSorted((a, b) => b.cost - a.cost || a.file.localeCompare(b.file));

  for (const spec of heaviestFirst) {
    const lightest = chunks.reduce((min, chunk) => (chunk.cost < min.cost ? chunk : min));
    lightest.specs.push(spec);
    lightest.cost += spec.cost;
    lightest.tests += spec.tests;
  }

  return chunks.map((chunk) => ({
    ...chunk,
    specs: chunk.specs.toSorted((a, b) => a.domain.localeCompare(b.domain) || a.file.localeCompare(b.file)),
  }));
}

/**
 * One-line summary of a chunk's estimated load, e.g. "~24.5s, 87 tests, 3 files (integrationUi: 2, e2eUi: 1)".
 * @param {{ specs: Array<{ domain: string }>, cost: number, tests: number }} chunk
 * @returns {string}
 */
function describeChunk(chunk) {
  const byDomain = Object.entries(Object.groupBy(chunk.specs, (spec) => spec.domain))
    .map(([domain, specs]) => `${domain}: ${specs.length}`)
    .join(', ');
  return `~${chunk.cost.toFixed(1)}s, ${chunk.tests} tests, ${chunk.specs.length} file(s) (${byDomain})`;
}

// Domain key → spec path pattern (matched against forward-slash paths).
const DOMAIN_PATTERNS = [
  ['integrationApi', /^cypress\/integration\/api\/.*\.api\.spec\.js$/],
  ['integrationUi', /^cypress\/integration\/ui\/.*\.ui\.spec\.js$/],
  ['e2eApi', /^cypress\/e2e\/.*\.api\.spec\.js$/],
  ['e2eUi', /^cypress\/e2e\/.*\.ui\.spec\.js$/],
];

/**
 * Classify files into domains based on their paths and patterns. Pure: no logging.
 * @param {string[]} files - Array of file paths
 * @returns {{ domainFiles: Object<string, string[]>, unmatchedFiles: string[] }}
 */
function classifyFilesIntoDomains(files) {
  const groups = Object.groupBy(files, (file) => {
    const normalizedPath = file.replaceAll('\\', '/');
    return DOMAIN_PATTERNS.find(([, pattern]) => pattern.test(normalizedPath))?.[0] ?? 'unmatched';
  });

  return {
    domainFiles: Object.fromEntries(DOMAIN_PATTERNS.map(([key]) => [key, groups[key] ?? []])),
    unmatchedFiles: groups.unmatched ?? [],
  };
}

/**
 * Warn about files that don't match any domain pattern
 * @param {string[]} unmatchedFiles
 */
function warnUnmatchedFiles(unmatchedFiles) {
  if (unmatchedFiles.length === 0) return;

  console.warn(`Warning: ${unmatchedFiles.length} file(s) did not match any domain pattern and will be ignored:`);
  for (const file of unmatchedFiles) console.warn(`  - ${file}`);
  console.warn('  Expected patterns:');
  console.warn('    - cypress/integration/api/**/*.api.spec.js');
  console.warn('    - cypress/integration/ui/**/*.ui.spec.js');
  console.warn('    - cypress/e2e/**/*.api.spec.js');
  console.warn('    - cypress/e2e/**/*.ui.spec.js');
  console.warn('');
}

/**
 * Execute Cypress for a specific set of spec files
 * @param {string[]} specFiles - Array of spec file paths
 * @param {string} chunkName - Name identifier for this chunk
 * @param {number} displayNumber - Unique display number for Xvfb (99+)
 * @param {boolean} bufferOutput - Whether to buffer output for sequential display
 * @returns {Promise<{exitCode: number, output: string, duration: number, chunkName: string, specFiles: string[]}>} Result object
 */
function executeCypressChunk(specFiles, chunkName, displayNumber, bufferOutput = false) {
  return new Promise((resolve) => {
    const specArg = specFiles.join(',');
    const startTime = Date.now();
    const browser = process.env.BROWSER || 'chrome';

    if (!bufferOutput) {
      console.log(`[${chunkName}] Starting execution with ${specFiles.length} file(s) on display :${displayNumber}`);
    }

    let outputBuffer = '';

    const cypressArgs = ['cypress', 'run', '--spec', specArg, '--browser', browser];

    // Prepare environment variables - always unset SPEC_PATTERN to prevent cypress.config.js override
    const processEnv = { ...process.env };
    delete processEnv.SPEC_PATTERN;

    // Determine the correct npx command for cross-platform compatibility
    // On Windows, npx is a .cmd file that requires shell or explicit .cmd extension
    const isWindows = process.platform === 'win32';
    const npxCommand = isWindows ? 'npx.cmd' : 'npx';

    const cypressProcess = spawn(npxCommand, cypressArgs, {
      stdio: bufferOutput ? 'pipe' : 'inherit',
      cwd: WORKSPACE_ROOT,
      env: {
        ...processEnv,
        DISPLAY: `:${displayNumber}`, // Assign unique display to avoid Xvfb conflicts
      },
    });

    // Buffer output if requested
    if (bufferOutput) {
      cypressProcess.stdout?.setEncoding('utf8');
      cypressProcess.stderr?.setEncoding('utf8');

      cypressProcess.stdout?.on('data', (data) => {
        outputBuffer += data.toString();
      });

      cypressProcess.stderr?.on('data', (data) => {
        outputBuffer += data.toString();
      });
    }

    cypressProcess.on('close', (exitCode) => {
      const duration = ((Date.now() - startTime) / 1000).toFixed(2);
      // Handle null exit code (abnormal termination)
      const actualExitCode = exitCode !== null ? exitCode : 1;

      if (bufferOutput) {
        resolve({
          exitCode: actualExitCode,
          output: outputBuffer,
          duration: parseFloat(duration),
          chunkName,
          specFiles,
        });
      } else {
        if (actualExitCode === 0) {
          console.log(`[${chunkName}] ✔ Completed successfully in ${duration}s`);
        } else {
          console.error(`[${chunkName}] ✖ Failed with exit code ${actualExitCode} after ${duration}s`);
        }

        resolve({
          exitCode: actualExitCode,
          output: '',
          duration: parseFloat(duration),
          chunkName,
          specFiles,
        });
      }
    });

    cypressProcess.on('error', async (error) => {
      const duration = ((Date.now() - startTime) / 1000).toFixed(2);
      const errorMsg = `[${chunkName}] ✖ Process error: ${error.message}`;

      if (bufferOutput) {
        await waitForStreamsToFinish([cypressProcess.stdout, cypressProcess.stderr]);
        outputBuffer += errorMsg + '\n';
        resolve({
          exitCode: 1,
          output: outputBuffer,
          duration: parseFloat(duration),
          chunkName,
          specFiles,
        });
      } else {
        console.error(errorMsg);
        resolve({
          exitCode: 1,
          output: '',
          duration: parseFloat(duration),
          chunkName,
          specFiles,
        });
      }
    });
  });
}

/**
 * Find "<failed> of <total> failed" in whitespace-separated tokens.
 * @param {string} text Output with ANSI colour codes stripped
 * @returns {number|null} Failed count, or null when the summary is missing
 */
function parseFailedSpecCount(text) {
  const tokens = text.split(/\s+/);
  const isCount = (token) => /^\d+$/.test(token);
  for (let i = 0; i + 3 < tokens.length; i++) {
    if (tokens[i + 1] === 'of' && tokens[i + 3] === 'failed' && isCount(tokens[i]) && isCount(tokens[i + 2])) {
      return parseInt(tokens[i], 10);
    }
  }
  return null;
}

/**
 * Count failed spec files in a chunk from Cypress's run-summary line
 * ("✖  2 of 10 failed (20%)"), which is spec-file level. When the line is
 * missing from a failed chunk, counts it as 1 failed spec file.
 * @param {{exitCode: number, output: string, specFiles: string[]}} result
 * @returns {number} Failed spec files in the chunk
 */
function countFailedSpecFiles(result) {
  if (result.exitCode === 0) return 0;
  const plain = (result.output || '').replace(ANSI_SGR_PATTERN, '');
  const failed = parseFailedSpecCount(plain);
  return failed ?? 1;
}

/**
 * Execute pre-setup tests sequentially before parallel execution
 * @returns {Promise<{exitCode: number, preSetupFiles: string[]}>} Exit code and discovered files
 */
async function executePreSetupTests() {
  console.log('='.repeat(80));
  console.log('Pre-Setup Tests Execution');
  console.log('='.repeat(80));
  console.log(`Pattern: ${PRE_SETUP_PATTERN}`);
  console.log('');

  const preSetupFiles = await discoverTestFiles(PRE_SETUP_PATTERN);

  if (preSetupFiles.length === 0) {
    console.log('No pre-setup tests found. Skipping.');
    console.log('='.repeat(80));
    console.log('');
    return { exitCode: 0, preSetupFiles: [] };
  }

  console.log(`Found ${preSetupFiles.length} pre-setup test file(s):`);
  preSetupFiles.forEach((file) => console.log(`  - ${file}`));
  console.log('');

  const result = await executeCypressChunk(preSetupFiles, 'pre-setup', 99, false);

  console.log('='.repeat(80));
  console.log('');

  if (result.exitCode !== 0) {
    console.error('Pre-setup tests failed. Aborting parallel execution.');
    return { exitCode: result.exitCode, preSetupFiles };
  }

  console.log('Pre-setup tests completed successfully. Proceeding to parallel execution...');
  console.log('');
  return { exitCode: 0, preSetupFiles };
}

/** Spec files per test domain, pre-setup files left out: by SPEC_PATTERN when set, else by each domain's pattern. */
async function discoverDomainFiles(preSetupFilesSet) {
  const domainFiles = {};

  if (SPEC_PATTERN) {
    // Use custom spec pattern but classify into domains
    console.log(`Discovering tests with custom pattern...`);
    const files = await discoverTestFiles(SPEC_PATTERN);
    // Filter out pre-setup files
    const filteredFiles = files.filter((file) => !preSetupFilesSet.has(file));

    // Classify files into domains for better organization
    const { domainFiles: classifiedDomains, unmatchedFiles } = classifyFilesIntoDomains(filteredFiles);
    warnUnmatchedFiles(unmatchedFiles);

    // Only include domains that have files
    for (const [domainKey, filesInDomain] of Object.entries(classifiedDomains)) {
      if (filesInDomain.length > 0) {
        domainFiles[domainKey] = filesInDomain;
        console.log(`  ${TEST_DOMAINS[domainKey].name}: ${filesInDomain.length} file(s)`);
      }
    }

    // If some files couldn't be classified, add them to a generic domain
    if (unmatchedFiles.length > 0) {
      domainFiles['custom'] = unmatchedFiles;
      console.log(`  Custom Pattern Tests: ${unmatchedFiles.length} file(s) (unclassified)`);
    }

    console.log(`  Total: ${files.length} file(s) found, ${filteredFiles.length} after filtering pre-setup`);
  } else {
    // Use default domain patterns
    for (const [domainKey, domainConfig] of Object.entries(TEST_DOMAINS)) {
      console.log(`Discovering ${domainConfig.name}...`);
      const files = await discoverTestFiles(domainConfig.pattern);
      // Filter out pre-setup files
      const filteredFiles = files.filter((file) => !preSetupFilesSet.has(file));
      domainFiles[domainKey] = filteredFiles;
      console.log(`  Found ${files.length} file(s), ${filteredFiles.length} after filtering pre-setup`);
    }
  }

  return domainFiles;
}

/** The Cypress runs to start: chunks balanced by estimated duration, per domain or across all of them (CHUNK_STRATEGY). */
const toTasks = (chunks, nameOf, domain) => chunks.map((chunk, index) => ({ name: nameOf(index), domain, files: chunk.specs.map((spec) => spec.file), chunk }));

/** Domain-separated strategy: balance each domain independently into chunks, longest chunk first. */
function planDomainTasks(weightedDomains) {
  console.log('Domain-Separated Chunking Strategy (balanced by estimated duration):');
  const executionTasks = [];
  for (const [domainKey, specs] of Object.entries(weightedDomains).filter(([, domainSpecs]) => domainSpecs.length > 0)) {
    const domainName = TEST_DOMAINS[domainKey]?.name || `${domainKey} tests`;
    const tasks = toTasks(balanceIntoChunks(specs, PARALLEL_STREAMS), (index) => `${domainKey}-${index + 1}`, domainKey);
    console.log(`  ${domainName}: ${specs.length} file(s), ${tasks.length} chunk(s)`);
    tasks.forEach((task) => console.log(`    ${task.name}: ${describeChunk(task.chunk)}`));
    executionTasks.push(...tasks);
  }
  // More tasks than streams queue up: start the longest first so the tail stays short
  console.log(`  Total tasks: ${executionTasks.length} (queued longest first)`);
  return executionTasks.toSorted((a, b) => b.chunk.cost - a.chunk.cost);
}

/** Unified strategy: balance all files from all domains together ('mixed' domain content). */
function planUnifiedTasks(weightedDomains) {
  const allSpecs = Object.values(weightedDomains).flat();
  if (allSpecs.length === 0) return [];
  const tasks = toTasks(balanceIntoChunks(allSpecs, PARALLEL_STREAMS), (index) => `stream-${index + 1}`, 'mixed');
  console.log('Unified Chunking Strategy (balanced by estimated duration):');
  console.log(`  Total files: ${allSpecs.length}, total tests: ${allSpecs.reduce((sum, spec) => sum + spec.tests, 0)}`);
  tasks.forEach((task) => console.log(`  ${task.name}: ${describeChunk(task.chunk)}`));
  return tasks;
}

function planExecutionTasks(weightedDomains) {
  return CHUNK_STRATEGY === 'domain' ? planDomainTasks(weightedDomains) : planUnifiedTasks(weightedDomains);
}

/** Run the tasks, at most PARALLEL_STREAMS at a time, each on its own Xvfb display; results in completion order. */
async function executeTasksInParallel(executionTasks) {
  const results = [];
  const activePromises = new Map();
  let taskIndex = 0;
  const displayMap = new Map(); // Track which display is assigned to which active task

  console.log('Starting parallel execution with buffered output...');
  console.log('');

  while (taskIndex < executionTasks.length || activePromises.size > 0) {
    // Start new tasks up to the parallel limit
    while (taskIndex < executionTasks.length && activePromises.size < PARALLEL_STREAMS) {
      const task = executionTasks[taskIndex];
      const taskId = taskIndex;

      // Find available display number (99 to 99+PARALLEL_STREAMS-1)
      let displayNumber = 99;
      const usedDisplays = new Set(displayMap.values());
      for (let i = 0; i < PARALLEL_STREAMS; i++) {
        const candidate = 99 + i;
        if (!usedDisplays.has(candidate)) {
          displayNumber = candidate;
          break;
        }
      }
      displayMap.set(taskId, displayNumber);

      console.log(`[${task.name}] Starting execution with ${task.files.length} file(s) on display :${displayNumber}`);

      taskIndex++;

      // Add 1-second delay between starts to prevent race conditions during Xvfb initialization
      await new Promise((resolve) => setTimeout(resolve, 1000));

      const promise = executeCypressChunk(task.files, task.name, displayNumber, true).then((result) => {
        console.log(`[${result.chunkName}] ${result.exitCode === 0 ? '✔' : '✖'} Completed in ${result.duration}s`);
        results.push({ task, result });
        activePromises.delete(taskId);
        displayMap.delete(taskId); // Free up the display number
        return result;
      });

      activePromises.set(taskId, promise);
    }

    // Wait for at least one task to complete before continuing
    if (activePromises.size > 0) {
      await Promise.race(activePromises.values());
    }
  }

  return results;
}

/** Print each stream's buffered output in turn, so parallel runs do not interleave. */
async function printStreamOutputs(taskResults) {
  console.log('');
  console.log('='.repeat(80));
  console.log('Sequential Output from Parallel Streams');
  console.log('='.repeat(80));
  console.log('');

  for (const { result } of taskResults) {
    console.log('─'.repeat(80));
    console.log(`Stream: ${result.chunkName} | Duration: ${result.duration}s | Status: ${result.exitCode === 0 ? 'PASSED' : 'FAILED'}`);
    console.log(`Files: ${result.specFiles.length}`);
    result.specFiles.forEach((file) => console.log(`  - ${file}`));
    console.log('─'.repeat(80));
    if (result.output) {
      await writeToStdout(result.output.endsWith('\n') ? result.output : `${result.output}\n`);
    } else {
      console.log('(No output captured)');
    }
    console.log('');
  }
}

/**
 * Main execution function
 */
async function runParallelTests() {
  // Each Cypress process would save its own share of the run; save the whole run once at the end instead.
  const runStartedAt = Date.now();
  const saveRun = Boolean(localRuns?.archivingEnabled()) && !DRY_RUN;
  process.env.LOCAL_RUN_ARCHIVE = 'off';
  console.log('='.repeat(80));
  console.log('Cypress Parallel Test Runner');
  console.log('='.repeat(80));
  console.log(`Workspace: ${WORKSPACE_ROOT}`);
  console.log(`Parallel Streams: ${PARALLEL_STREAMS}`);
  console.log(`Chunking Strategy: ${CHUNK_STRATEGY}`);
  console.log(`CI Environment: ${IS_CI ? 'Yes' : 'No'}`);

  if (SPEC_PATTERN) {
    console.log(`Spec Pattern: ${SPEC_PATTERN}`);
  }

  console.log('='.repeat(80));
  console.log('');

  // Start Xvfb servers if in CI environment
  try {
    await startXvfbServers(PARALLEL_STREAMS);
  } catch (error) {
    console.error('Failed to initialize Xvfb servers:', error.message);
    process.exit(1);
  }

  // Register cleanup handlers (use once to prevent duplicates)
  const handleExit = () => {
    cleanupXvfbServers();
  };

  const handleSigInt = () => {
    cleanupXvfbServers();
    process.exit(130);
  };

  const handleSigTerm = () => {
    cleanupXvfbServers();
    process.exit(143);
  };

  process.once('exit', handleExit);
  process.once('SIGINT', handleSigInt);
  process.once('SIGTERM', handleSigTerm);

  // Execute pre-setup tests first
  const { exitCode: preSetupExitCode, preSetupFiles } = await executePreSetupTests();
  if (preSetupExitCode !== 0) {
    console.error('Exiting due to pre-setup test failure.');
    process.exitCode = preSetupExitCode;
    return;
  }

  // Use pre-setup files discovered during execution to exclude them from parallel execution
  const preSetupFilesSet = new Set(preSetupFiles);

  const domainFiles = await discoverDomainFiles(preSetupFilesSet);

  console.log('');

  // Weigh every spec file by its `it` count and test type
  const costModel = readCostModel(process.env);
  costModel.warnings.forEach((warning) => console.warn(`Warning: ${warning}`));
  const weightedDomains = Object.fromEntries(
    Object.entries(domainFiles).map(([domainKey, files]) => [domainKey, files.map((file) => weighSpec({ file, domain: domainKey, tests: countTests(fs.readFileSync(path.join(WORKSPACE_ROOT, file), 'utf8')) }, costModel))]),
  );

  console.log(
    `Cost model: ${costModel.specOverhead}s per spec file + per test ${Object.entries(costModel.secondsPerTest)
      .map(([domain, seconds]) => `${domain} ${seconds}s`)
      .join(', ')}`,
  );
  console.log('');

  const executionTasks = planExecutionTasks(weightedDomains);

  console.log('');
  console.log(`Total execution tasks: ${executionTasks.length}`);
  console.log('='.repeat(80));
  console.log('');

  if (executionTasks.length === 0) {
    console.log('No test files found. Exiting.');
    process.exitCode = 0;
    return;
  }

  if (DRY_RUN) {
    console.log('DRY_RUN=true: chunk plan only, Cypress not started.');
    return;
  }

  // Execute tasks with concurrency control
  const startTime = Date.now();
  const taskResults = await executeTasksInParallel(executionTasks);

  await printStreamOutputs(taskResults);

  // Calculate summary
  const failedTasks = taskResults.filter((r) => r.result.exitCode !== 0).length;
  const totalSpecFiles = taskResults.reduce((sum, r) => sum + r.result.specFiles.length, 0);
  const failedSpecFiles = taskResults.reduce((sum, r) => sum + countFailedSpecFiles(r.result), 0);
  const totalDuration = ((Date.now() - startTime) / 1000).toFixed(2);

  console.log('');
  console.log('='.repeat(80));
  console.log('Execution Summary');
  console.log('='.repeat(80));
  console.log(`Total Duration: ${totalDuration}s`);
  console.log(`Total Tasks: ${executionTasks.length} (failed: ${failedTasks})`);
  console.log(`Total Spec Files: ${totalSpecFiles}`);
  console.log(`Failed Spec Files: ${failedSpecFiles}`);
  console.log(`Success Rate (spec files): ${totalSpecFiles > 0 ? (((totalSpecFiles - failedSpecFiles) / totalSpecFiles) * 100).toFixed(1) : '0.0'}%`);
  console.log('='.repeat(80));

  if (saveRun) {
    const id = localRuns.archiveLocalRun({ startedAt: runStartedAt, env: process.env.TARGET_ENV || 'qa' });
    if (id) console.log(`Local run saved for the dashboard: ${id}`);
  }

  // Set exit code instead of exiting so stdout/stderr are fully flushed before Node exits
  process.exitCode = failedTasks > 0 ? 1 : 0;
}

module.exports = { readCostModel, countTests, weighSpec, balanceIntoChunks, describeChunk, classifyFilesIntoDomains, DEFAULT_SECONDS_PER_TEST, DEFAULT_SPEC_OVERHEAD_SECONDS };

// Run only when executed directly, so tests can require the pure helpers
if (require.main === module) {
  runParallelTests().catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}
