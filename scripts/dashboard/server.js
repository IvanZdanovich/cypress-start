#!/usr/bin/env node
/**
 * Test dashboard, live: `npm run dashboard`.
 *
 * Serves the dashboard on http://127.0.0.1:4173 (PORT or --port to change it) and answers the actions that suppress
 * tests (in their specs' req) and exclude runs (in scripts/excluded-runs.json). Review and commit the changed
 * files as with the interactive manager.
 *
 * The server listens on the loopback interface only. It also refuses requests whose Host header is not that address,
 * which blocks DNS-rebinding pages, and accepts only JSON bodies on POST, which a cross-site form cannot send without
 * a CORS preflight this server never approves.
 *
 * Usage:
 *   npm run dashboard
 *   npm run dashboard -- --port 5000 --no-fetch
 *
 * Flags:
 *   --port <n>   Port to listen on (default 4173, or PORT).
 *   --no-fetch   Read the last fetched ledger without contacting the remote (offline use).
 *
 * The page polls GET /api/local-version and reloads itself when a local run writes new results. GET /api/model?localRun=<id>
 * shows a saved local run, and POST /api/local-runs/remove deletes saved runs.
 */

const fs = require('fs');
const http = require('http');
const path = require('path');
const { buildDashboardModel, loadRuns, LOCAL_RUN, WORKSPACE } = require('./model');
const { renderPage } = require('./page');
const { actions, ROUTES, ActionError } = require('./actions');
const { loadMultiConfig, buildMultiDashboardModel, parseModelOverrides } = require('./multi/aggregate');
const { loadExcludedRunsFile, saveExcludedRunsFile, todayIso, SPEC_EDITS, EXCLUDED_RUNS_PATH } = require('../flaky-suppressions-lib');
const localRuns = require('../local-runs-lib');

const HOST = '127.0.0.1';
const MAX_BODY_BYTES = 64 * 1024;
const LOCAL_CHECKOUT_ID = 'local-checkout';

function argValue(argv, flag, fallback) {
  const index = argv.indexOf(flag);
  return index !== -1 && argv[index + 1] ? argv[index + 1] : fallback;
}

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new ActionError(413, 'Request body is too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(new ActionError(400, 'Request body is not valid JSON.'));
      }
    });
    req.on('error', reject);
  });
}

/**
 * A fingerprint of the local results (file count, total size, newest change) under the watched paths. The page polls
 * it and reloads the model when it changes, so a local run shows up without a manual reload.
 */
function localResultsVersion(paths = LOCAL_RUN.watch.map((entry) => path.join(WORKSPACE, entry))) {
  let files = 0;
  let bytes = 0;
  let newest = 0;
  const visit = (entry) => {
    let stat;
    try {
      stat = fs.statSync(entry);
    } catch {
      return;
    }
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(entry)) visit(path.join(entry, child));
      return;
    }
    files++;
    bytes += stat.size;
    newest = Math.max(newest, stat.mtimeMs);
  };
  paths.forEach(visit);
  return `${files}:${bytes}:${Math.round(newest)}`;
}

/**
 * Create the request handler. The ledger is read once and cached, since fetching it is the slow part; `POST
 * /api/refresh` fetches it again. Everything else is re-read on every request, so edits made outside the dashboard
 * show up on reload.
 * @param {{ port: number, fetch?: boolean, excludedRunsPath?: string, loadLedger?: Function, buildModel?: Function, localVersion?: Function, specs?: object, removeLocalRuns?: Function }} options
 */
function createHandler({
  port,
  fetch = true,
  excludedRunsPath = EXCLUDED_RUNS_PATH,
  loadLedger = loadRuns,
  buildModel = buildDashboardModel,
  localVersion = localResultsVersion,
  specs = SPEC_EDITS,
  removeLocalRuns = localRuns.deleteLocalRuns,
  multiOverrides = {},
  offline = false,
  loadMulti = buildMultiDashboardModel,
  readMultiConfig = loadMultiConfig,
}) {
  const allowedHosts = new Set([`${HOST}:${port}`, `localhost:${port}`]);
  let ledger = null;
  let cachedMulti = null;
  const currentLedger = (refetch = false) => {
    if (!ledger || refetch) ledger = loadLedger({ fetch });
    return ledger;
  };
  const model = (localRunId = null) => buildModel({ ...currentLedger(), excludedRunsPath, localRunId });
  const projectList = () => {
    try {
      const projects = (readMultiConfig().projects || []).map((p) => ({ id: p.id, name: p.name, repo: p.repo, localSelf: Boolean(p.localSelf) }));
      // The live page always shows this checkout, so it needs an entry to switch back to even when no configured project
      // is marked localSelf.
      if (projects.length > 0 && !projects.some((p) => p.localSelf)) projects.unshift({ id: LOCAL_CHECKOUT_ID, name: 'This checkout', localSelf: true });
      return { localProjectId: projects.find((p) => p.localSelf)?.id || null, projects };
    } catch {
      return { localProjectId: null, projects: [] };
    }
  };
  const multiModel = (refresh = false) => {
    if (!cachedMulti || refresh) cachedMulti = loadMulti({ overrides: multiOverrides, noFetch: !fetch, offline, localSelfModel: model() });
    return cachedMulti;
  };

  /** GET routes: the page, the model (of a saved local run when `localRun` names one), and the local results version. */
  function handleGet(res, url) {
    if (url.pathname === '/') return send(res, 200, renderPage({ mode: 'live' }), 'text/html; charset=utf-8');
    if (url.pathname === '/api/local-version') return send(res, 200, { version: localVersion() });
    if (url.pathname === '/api/projects') return send(res, 200, projectList());
    if (url.pathname === '/api/multi') return send(res, 200, multiModel(url.searchParams.get('refresh') === '1'));
    if (url.pathname !== '/api/model') return send(res, 404, { error: 'Not found.' });
    try {
      return send(res, 200, model(url.searchParams.get('localRun')));
    } catch (error) {
      if (error.code === 'not-found') return send(res, 404, { error: error.message });
      throw error;
    }
  }

  function removeSavedRuns(res, body) {
    const ids = Array.isArray(body.ids) ? body.ids : [];
    if (ids.length === 0) return send(res, 400, { error: '"ids" must be a non-empty list.' });
    let deleted;
    try {
      deleted = removeLocalRuns(ids);
    } catch (error) {
      return send(res, 409, { error: `${error.message} Refresh and try again.` });
    }
    return send(res, 200, { message: `Deleted ${deleted.length} saved local run(s).`, model: model() });
  }

  /** POST routes: refresh the ledger, delete saved local runs, or run a suppression action and save what it changed. */
  function handlePost(res, pathname, body) {
    if (pathname === '/api/refresh') {
      currentLedger(true);
      cachedMulti = null;
      return send(res, 200, model());
    }
    if (pathname === '/api/local-runs/remove') {
      cachedMulti = null;
      return removeSavedRuns(res, body);
    }
    const action = actions[ROUTES[pathname]];
    if (!action) return send(res, 404, { error: 'Not found.' });
    const result = action(loadExcludedRunsFile(excludedRunsPath), body, { runs: currentLedger().runs, today: todayIso(), specs });
    if (result.fileData) saveExcludedRunsFile(result.fileData, excludedRunsPath);
    cachedMulti = null;
    const changed = result.fileData ? [path.relative(WORKSPACE, excludedRunsPath)] : result.changed || [];
    return send(res, 200, { message: `${result.message} Review and commit ${changed.join(', ')}.`, model: model() });
  }

  return async function handle(req, res) {
    try {
      if (!allowedHosts.has(req.headers.host)) return send(res, 403, { error: 'Unexpected Host header.' });
      const url = new URL(req.url, `http://${HOST}:${port}`);
      if (req.method === 'GET') return handleGet(res, url);
      if (req.method !== 'POST') return send(res, 404, { error: 'Not found.' });
      if (!String(req.headers['content-type'] || '').startsWith('application/json')) return send(res, 415, { error: 'Send JSON.' });
      return handlePost(res, url.pathname, await readBody(req));
    } catch (error) {
      if (error instanceof ActionError) return send(res, error.status, { error: error.message });
      console.error(error);
      return send(res, 500, { error: error.message });
    }
  };
}

function main() {
  const argv = process.argv.slice(2);
  const port = Number(argValue(argv, '--port', process.env.PORT || '4173'));
  const fetch = !argv.includes('--no-fetch');
  const offline = argv.includes('--offline');
  const multiOverrides = parseModelOverrides(argv);
  const server = http.createServer(createHandler({ port, fetch, offline, multiOverrides }));
  server.on('error', (error) => {
    console.error(error.code === 'EADDRINUSE' ? `Port ${port} is in use. Start with --port <another port>.` : error.message);
    process.exit(1);
  });
  server.listen(port, HOST, () => {
    console.log(`\nTest dashboard: http://${HOST}:${port}`);
    console.log(`  Ledger: ${fetch ? 'fetched from origin on first load and on Refresh' : 'last fetched copy (--no-fetch)'}`);
    console.log('  Test suppressions are written to the specs, excluded runs to scripts/excluded-runs.json; review and commit them.');
    console.log('  Press Ctrl+C to stop.\n');
  });
}

module.exports = { createHandler, localResultsVersion };

if (require.main === module) main();
