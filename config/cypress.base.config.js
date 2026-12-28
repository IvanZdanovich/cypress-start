const path = require('path');
const fs = require('fs');

const { defineConfig } = require('cypress');
const { TIMEOUTS } = require('../cypress/constants/timeouts');

// Optional: a project set up without the Test Reports module has no local-runs-lib, and then saves no local runs.
const localRuns = (() => {
  try {
    return require('../scripts/local-runs-lib');
  } catch {
    return null;
  }
})();

/**
 * Tracks screenshot order per spec file and prepends the order index to the
 * screenshot filename so that the first failure in a file is clearly
 * identifiable (e.g. "01.test name -- attempt 1.png").
 *
 * Handles:
 * - Counter reset per spec via before:spec
 * - Filename conflicts from previous runs (trashAssetsBeforeRuns: false)
 *   by appending a collision suffix (e.g. "01.test name.1.png")
 * - Rename failures: falls back to the original path so the screenshot
 *   is never silently lost
 */
function setupScreenshotOrdering(on, config) {
  let screenshotCounter = 0;
  let specScreenshotDir = config.screenshotsFolder;

  // Zero-pad width — 2 digits keeps ordering correct for up to 99 screenshots
  // per spec and avoids the 1, 10, 11, 2 … lexicographic mis-sort.
  const PAD_WIDTH = 2;

  on('before:spec', (spec) => {
    screenshotCounter = 0;

    const relative = spec.relative.replace(/\\/g, '/').replace(/^cypress\//, '');
    specScreenshotDir = path.join(config.screenshotsFolder, relative);
  });

  on('after:screenshot', async (details) => {
    screenshotCounter++;

    const dir = specScreenshotDir;
    await fs.promises.mkdir(dir, { recursive: true });
    const ext = path.extname(details.path);
    const baseName = path.basename(details.path, ext);
    const paddedCounter = String(screenshotCounter).padStart(PAD_WIDTH, '0');

    // Truncate baseName so the final filename (prefix + "." + baseName + ext) stays within 255 chars.
    // Reserve space for: padded counter + "." separator + ext + optional ".N" collision suffix (up to 6).
    const MAX_FILENAME = 255;
    const reserved = PAD_WIDTH + 1 + ext.length + 6;
    const truncatedBaseName = baseName.length + reserved > MAX_FILENAME ? baseName.slice(0, MAX_FILENAME - reserved) : baseName;

    // Resolve a conflict-free target path
    let newPath = path.join(dir, `${paddedCounter}.${truncatedBaseName}${ext}`);
    let collision = 0;

    while (fs.existsSync(newPath)) {
      collision++;
      newPath = path.join(dir, `${paddedCounter}.${truncatedBaseName}.${collision}${ext}`);
    }

    try {
      await fs.promises.rename(details.path, newPath);

      // Only attempt to remove the original directory if the screenshot was
      // moved OUT of it. Compare directory-to-directory (comparing a directory
      // against the file path `newPath` would always be true and misleading).
      // rmdir rejects on non-empty directories, which is safe to ignore here.
      const originalDir = path.dirname(details.path);
      const newDir = path.dirname(newPath);
      if (newDir !== originalDir) {
        await fs.promises.rmdir(originalDir).catch(() => {});
      }

      return { path: newPath };
    } catch (err) {
      console.error(`[screenshot-ordering] Failed to rename screenshot (counter=${paddedCounter}): ${err.message}`);
      return { path: details.path };
    }
  });
}

// With SHARD=2/4 the machine's index goes into its report names, so reports of all machines fit in one folder: two specs
// that share a name before the first dot get the same report name when they run on different machines.
const [shardIndex] = (process.env.SHARD || '').split('/');
const shardSuffix = shardIndex ? `-shard-${shardIndex}` : '';

// Tests that needed more than one attempt, one JSON file per spec. mochawesome reports a test that passed on a retry
// as a plain pass, so this is the only record that it failed first; collect-test-results.js reads it into the ledger.
const RETRIES_DIR = 'cypress/reports/retries';

/**
 * Records every test that needed a retry, from Cypress's own per-attempt results (`after:spec`, run mode only).
 * Writes nothing for a spec whose tests all passed or failed at the first attempt.
 */
function setupRetryRecording(on) {
  on('after:spec', async (spec, results) => {
    const tests = (results?.tests || []).filter((test) => (test.attempts || []).length > 1).map((test) => ({ context: test.title.slice(0, -1), it: test.title.at(-1), attempts: test.attempts.length, state: test.state }));
    if (tests.length === 0) return;
    const file = spec.relative.replace(/\\/g, '/');
    await fs.promises.mkdir(RETRIES_DIR, { recursive: true });
    await fs.promises.writeFile(path.join(RETRIES_DIR, `${file.replaceAll('/', '__')}.json`), JSON.stringify({ file, tests }, null, 2));
  });
}

/**
 * Saves each local run's reports and screenshots for the dashboard's Local runs tab (scripts/local-runs-lib.js).
 * Nothing is saved in CI, or when the parallel runner, which saves its whole run at the end, switches it off.
 */
function setupLocalRunArchive(on, config) {
  if (!localRuns?.archivingEnabled()) return;
  let startedAt = Date.now();
  on('before:run', () => {
    startedAt = Date.now();
  });
  on('after:run', (results) => {
    const stats = results?.totalTests === undefined ? null : { passed: results.totalPassed, failed: results.totalFailed, pending: results.totalPending + results.totalSkipped };
    const id = localRuns.archiveLocalRun({ startedAt, env: config.expose?.envName || '', browser: results?.browserName || '', stats });
    if (id) console.log(`Local run saved for the dashboard: ${id}`);
  });
}

/**
 * Base Cypress Configuration
 * Shared settings across all environments
 */
const baseConfig = {
  watchForFileChanges: false,
  // No retries: a passing retry would turn the run green and keep its failure out of the results. Flakiness is measured
  // across runs instead. If retries are ever enabled, setupRetryRecording still records the tests that needed one.
  retries: 0,
  e2e: {
    // testIsolation: false,
    trashAssetsBeforeRuns: false,
    supportFile: 'cypress/support/e2e.js',
    slowTestThreshold: 200,
    chromeWebSecurity: false,
    numTestsKeptInMemory: 200,
    video: false,
    videosFolder: './cypress/reports/videos',
    screenshotsFolder: './cypress/reports/screenshots',
    viewportWidth: 1600,
    viewportHeight: 1200,
    modifyObstructiveCode: false,
    pageLoadTimeout: TIMEOUTS.pageLoad,
    defaultCommandTimeout: TIMEOUTS.uiCommand,
    requestTimeout: TIMEOUTS.apiRequest,
    responseTimeout: TIMEOUTS.apiResponse,
    language: process.env.LANGUAGE || 'en',
    colourTheme: process.env.COLOUR_THEME || 'default',
    // mochawesome emits one report per spec into separate-reports/.
    //   json:true  — REQUIRED: scripts/collect-test-results.js parses the per-spec
    //                JSON to build the flaky ledger; without it nothing is recorded.
    //   html:true  — human-readable per-spec report bundled in the CI artifact.
    //   [name] in reportFilename keys each file on its spec, so parallel streams
    //                never overwrite one another; overwrite:false is belt-and-braces.
    reporter: 'mochawesome',
    reporterOptions: {
      reportDir: 'cypress/reports/separate-reports',
      reportFilename: `[status]_[datetime]-[name]-report${shardSuffix}`,
      overwrite: false,
      json: true,
      html: false,
      charts: true,
      reportPageTitle: 'Cypress Test Report',
      showHooks: 'always',
      embeddedScreenshots: true,
      inlineAssets: true,
      timestamp: 'longDate',
    },
  },
};

/**
 * Get spec pattern with self-healing script prioritized
 * @param {string} customSpec - Custom spec pattern from environment variable
 * @returns {string[]} Array of spec patterns
 */
function getSpecPattern(customSpec) {
  if (customSpec) {
    return customSpec;
  }

  return ['cypress/integration/ui/**/*.ui.spec.js', 'cypress/integration/api/**/*.api.spec.js', 'cypress/e2e/**/*.api.spec.js', 'cypress/e2e/**/*.ui.spec.js'];
}

module.exports = {
  defineConfig,
  baseConfig,
  getSpecPattern,
  setupScreenshotOrdering,
  setupRetryRecording,
  setupLocalRunArchive,
};
