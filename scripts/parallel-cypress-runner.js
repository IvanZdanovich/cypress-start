#!/usr/bin/env node
/**
 * Parallel Cypress Test Runner
 *
 * Discovers Cypress spec files by naming patterns, estimates how long each one takes, and runs
 * them in parallel on one machine with one of two engines (PARALLEL_ENGINE):
 *   native         one `cypress run --workers N`, given the specs heaviest first
 *   cypress-start  N `cypress run` processes, each given a chunk of near-equal estimated duration
 */

const { spawn } = require('child_process');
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

// Reads recorded spec durations. Absent when the Test Reports module is not installed.
const ledger = (() => {
  try {
    return require('./ledger-lib');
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
const REQUESTED_ENGINE = process.env.PARALLEL_ENGINE || ''; // 'native', 'cypress-start', or empty to choose
const SHARD = process.env.SHARD || ''; // 'index/total': the share of the specs this machine runs, such as '2/4'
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

// `cypress run --workers` first shipped in this version.
const NATIVE_MIN_VERSION = '16.7.0';
const ENGINES = ['native', 'cypress-start'];

// A spec's recorded duration is the median of its latest runs in the ledger, so one slow run does not skew the plan.
const RECORDED_RUNS_USED = 5;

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
 * Compare a version with a minimum, by major, minor and patch. A pre-release suffix is ignored.
 * @param {string} version
 * @param {string} minimum
 * @returns {boolean}
 */
function isAtLeast(version, minimum) {
  const parts = (text) => text.split('-')[0].split('.').map(Number);
  const actual = parts(version);
  const wanted = parts(minimum);
  const index = wanted.findIndex((part, i) => actual[i] !== part);
  return index === -1 || actual[index] > wanted[index];
}

/**
 * The Cypress installed for the workspace: its version, and the script that starts it.
 * @returns {{ version: string, bin: string }|null} null when it is not installed
 */
function findCypress() {
  try {
    const packageFile = require.resolve('cypress/package.json', { paths: [WORKSPACE_ROOT] });
    const { version, bin } = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
    return { version, bin: path.join(path.dirname(packageFile), bin.cypress) };
  } catch {
    return null;
  }
}

/**
 * Read SHARD, the share of the specs this machine runs.
 * @param {string} value - 'index/total', counted from 1, such as '2/4'; empty for all specs
 * @returns {{ index: number, total: number }|null}
 * @throws {Error} When the value is malformed or out of range
 */
function parseShard(value) {
  if (!value) return null;
  const [, index, total] = (/^(\d+)\/(\d+)$/.exec(value) || []).map(Number);
  if (!(index >= 1 && index <= total)) throw new Error(`SHARD="${value}" is not valid. Use index/total counted from 1, such as 2/4.`);
  return { index, total };
}

/**
 * Choose the parallel engine. An explicit request is honoured or refused, never swapped for the other engine.
 * @param {{ requested: string, cypressVersion: string, chunkStrategy: string }} options
 * @returns {{ engine: string, warnings: string[] }}
 * @throws {Error} When the requested engine is unknown, or needs a newer Cypress
 */
function resolveEngine({ requested, cypressVersion, chunkStrategy }) {
  if (requested && !ENGINES.includes(requested)) throw new Error(`PARALLEL_ENGINE="${requested}" is not known. Use ${ENGINES.join(' or ')}.`);
  const nativeSupported = Boolean(cypressVersion) && isAtLeast(cypressVersion, NATIVE_MIN_VERSION);
  const found = cypressVersion || 'not installed';

  if (requested === 'native') {
    if (!nativeSupported) throw new Error(`PARALLEL_ENGINE=native needs Cypress ${NATIVE_MIN_VERSION} or later (found: ${found}). Update Cypress, or set PARALLEL_ENGINE=cypress-start.`);
    const warnings = chunkStrategy === 'domain' ? ['CHUNK_STRATEGY=domain has no effect with PARALLEL_ENGINE=native; use PARALLEL_ENGINE=cypress-start to keep domains apart'] : [];
    return { engine: 'native', warnings };
  }
  if (requested === 'cypress-start' || chunkStrategy === 'domain') return { engine: 'cypress-start', warnings: [] };
  if (!nativeSupported) return { engine: 'cypress-start', warnings: [`Cypress ${NATIVE_MIN_VERSION} or later is needed for the native engine (found: ${found}); using cypress-start`] };
  return { engine: 'native', warnings: [] };
}

const XVFB_READY_TIMEOUT_MS = 10000;
const xvfbServers = [];

/**
 * Start one Xvfb server on a free display. Xvfb writes the display number to `-displayfd` once it accepts connections,
 * so the number also signals that the server is ready.
 * @returns {Promise<number>} Display number
 */
function startXvfbServer() {
  return new Promise((resolve, reject) => {
    const server = spawn('Xvfb', ['-displayfd', '3', '-screen', '0', '1280x1024x24', '-ac', '-nolisten', 'tcp', '-nolisten', 'unix'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe'] });
    xvfbServers.push(server);
    const timer = setTimeout(() => reject(new Error(`Xvfb was not ready after ${XVFB_READY_TIMEOUT_MS / 1000}s`)), XVFB_READY_TIMEOUT_MS);
    const fail = (message) => {
      clearTimeout(timer);
      reject(new Error(message));
    };
    server.once('error', (error) => fail(error.message));
    server.once('exit', (code) => fail(`Xvfb exited with code ${code}`));

    let output = '';
    server.stdio[3].setEncoding('utf8');
    server.stdio[3].on('data', (data) => {
      output += data;
      if (!output.includes('\n')) return;
      clearTimeout(timer);
      // The server outlives this function; it must not keep Node running after the tests end.
      server.stdio[3].destroy();
      server.unref();
      resolve(Number(output.trim()));
    });
  });
}

/**
 * Start one Xvfb server per stream in CI on Linux. Elsewhere, Cypress uses the display it finds.
 * @param {number} count - Number of Xvfb servers to start
 * @returns {Promise<Array<number|null>>} One display per stream; null keeps the current display
 */
async function startXvfbServers(count) {
  if (!IS_CI || process.platform !== 'linux') return Array(count).fill(null);
  const displays = await Promise.all(Array.from({ length: count }, startXvfbServer));
  console.log(`Xvfb servers ready on displays :${displays.join(', :')}`);
  return displays;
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

/** Stop the Xvfb servers this process started. */
function cleanupXvfbServers() {
  for (const server of xvfbServers) server.kill();
}

// Code-unit order, the default sort order: unlike localeCompare it does not depend on the machine's locale, so every
// shard sees the specs in the same order.
const byCodeUnit = (a, b) => Number(a > b) - Number(a < b);

/**
 * Discover test files matching a glob pattern
 * @param {string} pattern - Glob pattern to match files
 * @returns {Promise<string[]>} Array of relative file paths
 */
async function discoverTestFiles(pattern) {
  try {
    // Patterns and spec paths keep forward slashes on Windows too: glob reads a backslash as an escape.
    const files = await glob(pattern, { cwd: WORKSPACE_ROOT, nodir: true, posix: true });
    return files.toSorted(byCodeUnit);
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
 * The median recorded duration of each spec file, from its latest runs in the ledger.
 * @param {Array<{ specDurations?: Object<string, number> }>} runs - Ledger runs, oldest first, durations in ms
 * @returns {Object<string, number>} Seconds by spec path
 */
function recordedSeconds(runs) {
  const byFile = {};
  for (const run of runs.toReversed()) {
    for (const [file, ms] of Object.entries(run.specDurations || {})) {
      byFile[file] ??= [];
      if (ms > 0 && byFile[file].length < RECORDED_RUNS_USED) byFile[file].push(ms);
    }
  }
  const median = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];
  return Object.fromEntries(
    Object.entries(byFile)
      .filter(([, values]) => values.length > 0)
      .map(([file, values]) => [file, median(values) / 1000]),
  );
}

/**
 * Recorded durations for this run's plan. An explicit SECONDS_PER_TEST replaces them. Only CI contacts the remote;
 * a local run reads the ledger copy fetched last.
 * @returns {Object<string, number>} Seconds by spec path, empty when nothing is recorded
 */
function readRecordedSeconds() {
  if (!ledger || process.env.SECONDS_PER_TEST) return {};
  try {
    return recordedSeconds(ledger.readLedger({ cwd: WORKSPACE_ROOT, fetch: IS_CI }));
  } catch {
    return {};
  }
}

/**
 * Estimate how long a spec file takes to run: its recorded duration when there is one, else its tests times the
 * per-test cost of its type, plus the spec overhead.
 * @param {{ file: string, domain: string, tests: number }} spec
 * @param {{ specOverhead: number, secondsPerTest: Object<string, number>, recorded?: Object<string, number> }} costModel
 * @returns {{ file: string, domain: string, tests: number, cost: number }}
 */
function weighSpec(spec, costModel) {
  const recorded = costModel.recorded?.[spec.file.replaceAll('\\', '/')];
  if (recorded !== undefined) return { ...spec, cost: costModel.specOverhead + recorded };
  const perTest = costModel.secondsPerTest[spec.domain] ?? costModel.secondsPerTest.custom;
  return { ...spec, cost: costModel.specOverhead + spec.tests * perTest };
}

/** Order specs heaviest first; ties break on file path, so the same specs always give the same order. */
const heaviestFirst = (specs) => specs.toSorted((a, b) => b.cost - a.cost || a.file.localeCompare(b.file));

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

  for (const spec of heaviestFirst(specs)) {
    const lightest = chunks.reduce((min, chunk) => (chunk.cost < min.cost ? chunk : min), chunks[0]);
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
 * The files of one shard. Every machine computes the split alone, so it may depend only on the checkout and the cost
 * settings: with recorded durations, a ledger update between two machines could leave a spec out of both shares.
 * @param {Array<{ file: string, domain: string, tests: number }>} specs - All specs of the run
 * @param {{ index: number, total: number }} shard
 * @param {{ specOverhead: number, secondsPerTest: Object<string, number> }} costModel
 * @returns {Set<string>} Empty when there are more machines than specs
 */
function shardFiles(specs, shard, { specOverhead, secondsPerTest }) {
  const weighted = specs.map((spec) => weighSpec(spec, { specOverhead, secondsPerTest }));
  return new Set((balanceIntoChunks(weighted, shard.total)[shard.index - 1]?.specs ?? []).map((spec) => spec.file));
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

  console.warn(`Warning: ${unmatchedFiles.length} file(s) did not match any domain pattern and will run as the custom group:`);
  for (const file of unmatchedFiles) console.warn(`  - ${file}`);
  console.warn('  Expected patterns:');
  console.warn('    - cypress/integration/api/**/*.api.spec.js');
  console.warn('    - cypress/integration/ui/**/*.ui.spec.js');
  console.warn('    - cypress/e2e/**/*.api.spec.js');
  console.warn('    - cypress/e2e/**/*.ui.spec.js');
  console.warn('');
}

/**
 * Start `cypress run`. SPEC_PATTERN replaces specPattern in the config, and Cypress only runs a `--spec` file that
 * specPattern matches, so the child process gets the pattern its files were discovered with.
 * @param {string[]} args - Arguments after `cypress run`
 * @param {{ specPattern?: string, display?: number|null, stdio: string }} options
 * @returns {import('child_process').ChildProcess}
 */
function spawnCypress(args, { specPattern = SPEC_PATTERN, display = null, stdio }) {
  const env = { ...process.env };
  if (specPattern) env.SPEC_PATTERN = specPattern;
  else delete env.SPEC_PATTERN;
  if (display !== null) env.DISPLAY = `:${display}`;

  // Started through Node, not npx: Node refuses to spawn npx.cmd on Windows without a shell.
  return spawn(process.execPath, [findCypress().bin, 'run', ...args], { stdio, cwd: WORKSPACE_ROOT, env });
}

const browserArgs = () => ['--browser', process.env.BROWSER || 'chrome'];

/**
 * The `cypress run` arguments of the native engine. Workers take specs in `--spec` order, so the heaviest start first
 * and no long spec is left running alone at the end.
 * @param {Array<{ file: string, cost: number }>} specs
 * @param {number} workers
 * @returns {string[]}
 */
function nativeArgs(specs, workers) {
  const files = heaviestFirst(specs).map((spec) => spec.file);
  return ['--workers', String(workers), '--spec', files.join(',')];
}

/**
 * Run all specs in one `cypress run --workers`, which prints each spec's output and the summary itself.
 * @param {Array<{ file: string, cost: number }>} specs
 * @returns {Promise<number>} 0 when every spec passed, else 1 (Cypress itself exits with the number of failed tests)
 */
function runNative(specs) {
  return new Promise((resolve) => {
    const child = spawnCypress([...browserArgs(), ...nativeArgs(specs, PARALLEL_STREAMS)], { stdio: 'inherit' });
    child.once('error', (error) => {
      console.error(`Could not start Cypress: ${error.message}`);
      resolve(1);
    });
    child.once('close', (exitCode) => resolve(exitCode === 0 ? 0 : 1));
  });
}

/**
 * Execute Cypress for a specific set of spec files
 * @param {string[]} specFiles - Array of spec file paths
 * @param {string} chunkName - Name identifier for this chunk
 * @param {number|null} display - Xvfb display of this stream; null keeps the current display
 * @param {boolean} bufferOutput - Whether to buffer output for sequential display
 * @param {string} [specPattern] - Pattern the files were discovered with
 * @returns {Promise<{exitCode: number, output: string, duration: number, chunkName: string, specFiles: string[]}>} Result object
 */
function executeCypressChunk(specFiles, chunkName, display, bufferOutput = false, specPattern = SPEC_PATTERN) {
  return new Promise((resolve) => {
    const specArg = specFiles.join(',');
    const startTime = Date.now();

    if (!bufferOutput) {
      console.log(`[${chunkName}] Starting execution with ${specFiles.length} file(s)`);
    }

    let outputBuffer = '';

    const cypressProcess = spawnCypress(['--spec', specArg, ...browserArgs()], { specPattern, display, stdio: bufferOutput ? 'pipe' : 'inherit' });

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
 * @param {number|null} display - Xvfb display to use; null keeps the current display
 * @returns {Promise<{exitCode: number, preSetupFiles: string[]}>} Exit code and discovered files
 */
async function executePreSetupTests(display) {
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

  const result = await executeCypressChunk(preSetupFiles, 'pre-setup', display, false, PRE_SETUP_PATTERN);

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

/** Run the tasks, one at a time per display, so at most `displays.length` at once; results in completion order. */
async function executeTasksInParallel(executionTasks, displays) {
  const results = [];
  const queue = [...executionTasks];

  console.log('Starting parallel execution with buffered output...');
  console.log('');

  const runStream = async (display) => {
    for (let task = queue.shift(); task; task = queue.shift()) {
      const onDisplay = display === null ? '' : ` on display :${display}`;
      console.log(`[${task.name}] Starting execution with ${task.files.length} file(s)${onDisplay}`);
      const result = await executeCypressChunk(task.files, task.name, display, true);
      console.log(`[${result.chunkName}] ${result.exitCode === 0 ? '✔' : '✖'} Completed in ${result.duration}s`);
      results.push({ task, result });
    }
  };
  await Promise.all(displays.map(runStream));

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

/** Stop the Xvfb servers when this process ends or is interrupted. */
function registerCleanup() {
  const stopAndExit = (code) => () => {
    cleanupXvfbServers();
    process.exit(code);
  };
  process.once('exit', cleanupXvfbServers);
  process.once('SIGINT', stopAndExit(130));
  process.once('SIGTERM', stopAndExit(143));
}

/**
 * Print the spec order, then run the specs with the native engine.
 * @param {Array<{ file: string, tests: number, cost: number }>} specs
 * @returns {Promise<number|null>} Exit code; null in a dry run
 */
async function runNativeEngine(specs) {
  console.log('Spec order (heaviest first):');
  heaviestFirst(specs).forEach((spec) => console.log(`  ~${spec.cost.toFixed(1)}s, ${spec.tests} tests, ${spec.file}`));
  console.log('');
  if (DRY_RUN) {
    console.log('DRY_RUN=true: spec order only, Cypress not started.');
    return null;
  }
  return runNative(specs);
}

/**
 * Print the chunk plan, run it with the cypress-start engine, then print each stream's output and the summary.
 * @param {Object<string, Array<{ file: string, tests: number, cost: number }>>} weightedDomains
 * @param {Array<number|null>} displays - One per stream
 * @returns {Promise<number|null>} Exit code; null in a dry run
 */
async function runChunkEngine(weightedDomains, displays) {
  const executionTasks = planExecutionTasks(weightedDomains);

  console.log('');
  console.log(`Total execution tasks: ${executionTasks.length}`);
  console.log('='.repeat(80));
  console.log('');

  if (DRY_RUN) {
    console.log('DRY_RUN=true: chunk plan only, Cypress not started.');
    return null;
  }

  // Execute tasks with concurrency control
  const startTime = Date.now();
  const taskResults = await executeTasksInParallel(executionTasks, displays);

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

  return failedTasks > 0 ? 1 : 0;
}

/**
 * Keep this machine's share of the discovered specs and estimate how long each one takes.
 * @param {Object<string, string[]>} domainFiles - Spec files by test domain
 * @param {{ index: number, total: number }|null} shard
 * @returns {{ weightedDomains: Object<string, Array<object>>, allSpecs: Array<object>, discoveredCount: number }}
 */
function weighDomains(domainFiles, shard) {
  const costModel = { ...readCostModel(process.env), recorded: readRecordedSeconds() };
  costModel.warnings.forEach((warning) => console.warn(`Warning: ${warning}`));
  const discovered = Object.entries(domainFiles).flatMap(([domain, files]) => files.map((file) => ({ file, domain, tests: countTests(fs.readFileSync(path.join(WORKSPACE_ROOT, file), 'utf8')) })));
  const share = shard && shardFiles(discovered, shard, costModel);
  const specsToRun = share ? discovered.filter((spec) => share.has(spec.file)) : discovered;
  const weightedDomains = Object.groupBy(
    specsToRun.map((spec) => weighSpec(spec, costModel)),
    (spec) => spec.domain,
  );

  console.log(
    `Cost model: ${costModel.specOverhead}s per spec file + per test ${Object.entries(costModel.secondsPerTest)
      .map(([domain, seconds]) => `${domain} ${seconds}s`)
      .join(', ')}`,
  );
  const allSpecs = Object.values(weightedDomains).flat();
  if (shard) console.log(`Shard ${shard.index} of ${shard.total} runs ${allSpecs.length} of ${discovered.length} spec file(s)`);
  const recordedCount = allSpecs.filter((spec) => spec.file.replaceAll('\\', '/') in costModel.recorded).length;
  console.log(`Recorded durations: ${recordedCount} of ${allSpecs.length} spec file(s); the cost model estimates the rest`);
  console.log('');

  return { weightedDomains, allSpecs, discoveredCount: discovered.length };
}

/** Print the settings of this run, and what the engine choice warned about. */
function printHeader(engine, shard, warnings) {
  console.log('='.repeat(80));
  console.log('Cypress Parallel Test Runner');
  console.log('='.repeat(80));
  console.log(`Workspace: ${WORKSPACE_ROOT}`);
  console.log(`Engine: ${engine}`);
  console.log(`Parallel Streams: ${PARALLEL_STREAMS}`);
  if (engine !== 'native') console.log(`Chunking Strategy: ${CHUNK_STRATEGY}`);
  if (shard) console.log(`Shard: ${shard.index} of ${shard.total}`);
  console.log(`CI Environment: ${IS_CI ? 'Yes' : 'No'}`);

  if (SPEC_PATTERN) {
    console.log(`Spec Pattern: ${SPEC_PATTERN}`);
  }

  console.log('='.repeat(80));
  console.log('');

  warnings.forEach((warning) => console.warn(`Warning: ${warning}`));
}

/**
 * Main execution function
 */
async function runParallelTests() {
  // Each Cypress process would save its own share of the run; save the whole run once at the end instead.
  const runStartedAt = Date.now();
  const cypress = findCypress();
  const { engine, warnings } = resolveEngine({ requested: REQUESTED_ENGINE, cypressVersion: cypress?.version ?? '', chunkStrategy: CHUNK_STRATEGY });
  if (!cypress && !DRY_RUN) throw new Error('Cypress is not installed. Run `npm install` first.');
  const shard = parseShard(SHARD);
  const isNative = engine === 'native';
  const saveRun = Boolean(localRuns?.archivingEnabled()) && !DRY_RUN;
  process.env.LOCAL_RUN_ARCHIVE = 'off';
  printHeader(engine, shard, warnings);

  registerCleanup();

  // Parallel Cypress processes would compete for one display. A native run starts and shares its own.
  const displays = isNative || DRY_RUN ? Array(PARALLEL_STREAMS).fill(null) : await startXvfbServers(PARALLEL_STREAMS);

  // Execute pre-setup tests first
  const { exitCode: preSetupExitCode, preSetupFiles } = await executePreSetupTests(displays[0]);
  if (preSetupExitCode !== 0) {
    console.error('Exiting due to pre-setup test failure.');
    process.exitCode = preSetupExitCode;
    return;
  }

  // Use pre-setup files discovered during execution to exclude them from parallel execution
  const preSetupFilesSet = new Set(preSetupFiles);

  const domainFiles = await discoverDomainFiles(preSetupFilesSet);

  console.log('');

  const { weightedDomains, allSpecs, discoveredCount } = weighDomains(domainFiles, shard);

  if (allSpecs.length === 0) {
    console.log(discoveredCount > 0 ? 'No spec files in this shard. Exiting.' : 'No test files found. Exiting.');
    return;
  }

  const exitCode = isNative ? await runNativeEngine(allSpecs) : await runChunkEngine(weightedDomains, displays);
  if (exitCode === null) return;

  if (saveRun) {
    const id = localRuns.archiveLocalRun({ startedAt: runStartedAt, env: process.env.TARGET_ENV || 'qa' });
    if (id) console.log(`Local run saved for the dashboard: ${id}`);
  }

  // Set exit code instead of exiting so stdout/stderr are fully flushed before Node exits
  process.exitCode = exitCode;
}

module.exports = {
  parseShard,
  shardFiles,
  resolveEngine,
  isAtLeast,
  recordedSeconds,
  nativeArgs,
  readCostModel,
  countTests,
  weighSpec,
  balanceIntoChunks,
  describeChunk,
  classifyFilesIntoDomains,
  DEFAULT_SECONDS_PER_TEST,
  DEFAULT_SPEC_OVERHEAD_SECONDS,
};

// Run only when executed directly, so tests can require the pure helpers
if (require.main === module) {
  runParallelTests().catch((error) => {
    console.error(`Fatal error: ${error.message}`);
    process.exit(1);
  });
}
