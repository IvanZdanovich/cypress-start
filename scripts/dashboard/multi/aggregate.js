/**
 * Consolidated multi-project dashboard aggregator.
 *
 * Fetches each configured project's `dashboard-model.json` (from CLI `--model` overrides, local self-build,
 * GitHub Actions workflow artifacts via `gh`, or the repo's `test-results` branch as a fallback) and normalizes
 * them into one cross-project model for `page.js` / `app.js` and `summary.js`.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildDashboardModel, loadRuns, WORKSPACE } = require('../model');
const { ghExecFileSync, gitExecFileSync } = require('../../git-exec-lib');
const { OPEN_BUG } = require('../../bug-references-lib');

const DEFAULT_CONFIG_PATH = path.join(__dirname, 'config.json');
const MAX_CONSOLIDATED_RUNS = 200;
const RUN_LIST_LIMIT = 15;
const BEARER_TOKEN_RE = /\bBearer\s+[a-z0-9._~+/=-]+/gi;
const JWT_RE = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g;

function redactSensitiveText(text) {
  if (typeof text !== 'string' || !text) return text || '';
  return text.replaceAll(BEARER_TOKEN_RE, 'Bearer [REDACTED]').replaceAll(JWT_RE, '[REDACTED_JWT]');
}

function redactErrorSample(sample) {
  if (typeof sample === 'string') return redactSensitiveText(sample);
  if (sample && typeof sample === 'object') {
    return {
      ...sample,
      ...(typeof sample.message === 'string' ? { message: redactSensitiveText(sample.message) } : {}),
      ...(typeof sample.error === 'string' ? { error: redactSensitiveText(sample.error) } : {}),
    };
  }
  return sample;
}

function redactProjectModel(model) {
  if (!model || typeof model !== 'object') return model;
  const redactRunFailures = (list) => (Array.isArray(list) ? list.map((f) => ({ ...f, error: redactSensitiveText(f.error || '') })) : list);
  const scopes = {};
  for (const [name, scope] of Object.entries(model.ci?.scopes || {})) {
    scopes[name] = {
      ...scope,
      tests: (scope.tests || []).map((t) => ({ ...t, errors: (t.errors || []).map(redactErrorSample) })),
    };
  }
  return {
    ...model,
    ci: model.ci
      ? {
          ...model.ci,
          runs: (model.ci.runs || []).map((r) => ({ ...r, failures: redactRunFailures(r.failures) })),
          scopes,
        }
      : model.ci,
    local: model.local ? { ...model.local, failures: redactRunFailures(model.local.failures) } : model.local,
  };
}

/**
 * Load the multi-dashboard config.json.
 * @param {string} [configPath]
 * @returns {{ title: string, projects: Array<object> }}
 */
function loadMultiConfig(configPath = DEFAULT_CONFIG_PATH) {
  const resolved = path.resolve(WORKSPACE, configPath);
  const raw = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  return {
    title: raw.title || 'Consolidated Test Dashboard',
    projects: Array.isArray(raw.projects) ? raw.projects : [],
  };
}

function toNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function formatLinkTemplate(template, vars) {
  if (!template || !vars.runId) return null;
  const url = String(template)
    .replaceAll('{repo}', vars.repo || '')
    .replaceAll('{runId}', String(vars.runId))
    .replaceAll('{artifactName}', encodeURIComponent(vars.artifactName || ''));
  return /^https:\/\/[^\s]+$/.test(url) ? url : null;
}

function repoActionsUrl(repo, workflow) {
  if (!repo) return null;
  return workflow ? `https://github.com/${repo}/actions/workflows/${encodeURIComponent(workflow)}` : `https://github.com/${repo}/actions`;
}

function resolveDashboardUrl(projectConfig, meta) {
  if (meta?.runId) {
    const templated = formatLinkTemplate(projectConfig.dashboardArtifactLinkTemplate, {
      repo: projectConfig.repo,
      runId: meta.runId,
      artifactName: projectConfig.artifactName,
    });
    if (templated) return templated;
  }
  if (meta?.runUrl && /^https?:\/\//.test(meta.runUrl)) return meta.runUrl;
  return repoActionsUrl(projectConfig.repo, projectConfig.workflow);
}

/**
 * Pick the scope to summarize for a project: configured defaultEnv if present in model scopes,
 * otherwise the model's primaryScope, otherwise `all`.
 */
function selectScope(model, defaultEnv) {
  const scopes = model?.ci?.scopes || {};
  const envKey = String(defaultEnv || '')
    .trim()
    .toLowerCase();
  if (envKey && scopes[envKey]) return { name: envKey, scope: scopes[envKey] };
  const primary = model?.ci?.primaryScope;
  if (primary && scopes[primary]) return { name: primary, scope: scopes[primary] };
  return { name: 'all', scope: scopes.all || { totalRuns: 0, mainRuns: 0, stats: {}, tests: [], suppressions: [] } };
}

function summarizeLatestRun(model) {
  const run = model?.ci?.runs?.[0] || null;
  if (!run) return null;
  const stats = run.stats || {};
  const failed = Math.max(Number(stats.failed ?? 0), (run.failures || []).length);
  const passed = Number(stats.passed ?? 0);
  const pending = Number(stats.pending ?? 0);
  return {
    runId: run.runId || '',
    timestamp: run.timestamp || '',
    branch: run.branch || '',
    env: run.env || '',
    commit: run.commit || '',
    commitUrl: run.commitUrl || null,
    buildId: run.buildId || '',
    buildUrl: run.buildUrl || null,
    specFiles: run.specFiles || 0,
    passed,
    failed,
    pending,
    duration: Number(stats.duration || 0),
    status: failed > 0 ? 'failed' : 'passed',
  };
}

function summarizeCoverage(coverageEntries) {
  const list = Array.isArray(coverageEntries) ? coverageEntries : [];
  let totalExpected = 0;
  let totalCovered = 0;
  let gapCount = 0;
  for (const entry of list) {
    const summary = entry.summary || {};
    totalExpected += Number(summary.totalExpected || 0);
    totalCovered += Number(summary.covered || 0);
    gapCount += Array.isArray(entry.missing) ? entry.missing.length : Number(summary.missing || 0);
  }
  const coveragePct = totalExpected > 0 ? Number(((totalCovered / totalExpected) * 100).toFixed(1)) : null;
  return { gapCount, totalExpected, totalCovered, coveragePct };
}

function countOpenBugs(model) {
  const trackerCount = Array.isArray(model?.trackerBugs) ? model.trackerBugs.length : 0;
  const bugLogOpen = Array.isArray(model?.bugs) ? model.bugs.filter((bug) => OPEN_BUG.test(bug.status || '')).length : 0;
  return { openBugCount: trackerCount + bugLogOpen, trackerBugCount: trackerCount, bugLogOpenCount: bugLogOpen };
}

function countSuppressions(suppressions) {
  const list = Array.isArray(suppressions) ? suppressions : [];
  const counts = { total: list.length, active: 0, expired: 0, lapsed: 0, overCap: 0, invalid: 0, noFailures: 0 };
  for (const rule of list) {
    if (rule.status === 'active') counts.active += 1;
    else if (rule.status === 'expired') counts.expired += 1;
    else if (rule.status === 'lapsed') counts.lapsed += 1;
    else if (rule.status === 'over-cap') counts.overCap += 1;
    else if (rule.status === 'invalid') counts.invalid += 1;
    else if (rule.status === 'no-failures') counts.noFailures += 1;
  }
  return {
    suppressionCount: counts.total,
    expiredCount: counts.expired,
    lapsedCount: counts.lapsed,
    overCapCount: counts.overCap,
    invalidCount: counts.invalid,
    expiredOrLapsedCount: counts.expired + counts.lapsed,
    suppressionReviewCount: counts.expired + counts.lapsed + counts.overCap + counts.invalid,
  };
}

/**
 * Normalize one project's raw dashboard model into a common summary record.
 */
function normalizeProject(projectConfig, loaded) {
  const repo = projectConfig.repo || loaded.model?.project?.repository || '';
  const base = {
    id: projectConfig.id || repo || projectConfig.name,
    name: projectConfig.name || loaded.model?.project?.name || repo,
    repo,
    repoUrl: repo ? `https://github.com/${repo}` : null,
    workflow: projectConfig.workflow || null,
    defaultEnv: projectConfig.defaultEnv || loaded.model?.config?.defaultEnv || null,
    dashboardUrl: resolveDashboardUrl(projectConfig, loaded.meta),
    source: loaded.source || 'error',
    available: Boolean(loaded.model),
    error: loaded.error || null,
    generatedAt: loaded.model?.generatedAt || null,
  };

  if (!loaded.model) {
    return {
      ...base,
      primaryScope: base.defaultEnv || 'all',
      latestRun: null,
      totalRuns: 0,
      mainRuns: 0,
      passRateMain: null,
      passRateAll: null,
      flakyRateExclSuppressed: null,
      flakyRateInclSuppressed: null,
      actionableCount: 0,
      failingTestCount: 0,
      suppressionCount: 0,
      expiredCount: 0,
      lapsedCount: 0,
      overCapCount: 0,
      invalidCount: 0,
      expiredOrLapsedCount: 0,
      suppressionReviewCount: 0,
      coverageGapCount: 0,
      coveragePct: null,
      planItemCount: 0,
      planFileCount: 0,
      openBugCount: 0,
      trackerBugCount: 0,
      bugLogOpenCount: 0,
    };
  }

  const { name: scopeName, scope } = selectScope(loaded.model, projectConfig.defaultEnv);
  const allStats = scope.stats?.all || {};
  const mainStats = scope.stats?.main || null;
  const tests = Array.isArray(scope.tests) ? scope.tests : [];
  const cov = summarizeCoverage(loaded.model.coverage);
  const sup = countSuppressions(scope.suppressions);
  const bugs = countOpenBugs(loaded.model);

  return {
    ...base,
    primaryScope: scopeName,
    latestRun: summarizeLatestRun(loaded.model),
    totalRuns: Number(scope.totalRuns || 0),
    mainRuns: Number(scope.mainRuns || 0),
    passRateMain: mainStats ? toNumber(mainStats.averagePassRate) : null,
    passRateAll: scope.totalRuns > 0 ? toNumber(allStats.averagePassRate) : null,
    flakyRateExclSuppressed: scope.totalRuns > 0 ? toNumber(allStats.flakyResultRate) : null,
    flakyRateInclSuppressed: scope.totalRuns > 0 ? toNumber(allStats.flakyResultRateAll ?? allStats.flakyResultRate) : null,
    actionableCount: tests.filter((test) => test.actionable).length,
    failingTestCount: tests.length,
    ...sup,
    coverageGapCount: cov.gapCount,
    coveragePct: cov.coveragePct,
    planItemCount: Array.isArray(loaded.model.plan) ? loaded.model.plan.length : 0,
    planFileCount: Array.isArray(loaded.model.planByFile) ? loaded.model.planByFile.length : 0,
    ...bugs,
  };
}

/**
 * Pure assembly of the consolidated multi-project model from already-loaded project models.
 * @param {{ title?: string, generatedAt?: string, entries: Array<{ config: object, model: object|null, source: string, error?: string|null, meta?: object }> }} input
 */
function assembleMultiModel({ title = 'Consolidated Test Dashboard', generatedAt = new Date().toISOString(), entries = [] }) {
  const projects = [];
  const projectModels = {};
  const coverage = [];
  const flakyTests = [];
  const runs = [];
  const planByProject = [];
  const planItems = [];

  for (const entry of entries) {
    const summary = normalizeProject(entry.config, entry);
    projects.push(summary);
    if (!entry.model) continue;

    projectModels[summary.id] = redactProjectModel(entry.model);
    const projectRef = { projectId: summary.id, projectName: summary.name, repo: summary.repo, repoUrl: summary.repoUrl };
    const { name: scopeName, scope } = selectScope(entry.model, entry.config.defaultEnv);

    for (const cov of entry.model.coverage || []) {
      coverage.push({
        ...projectRef,
        type: cov.type,
        name: cov.name,
        summary: cov.summary || {},
        components: cov.components || [],
        missing: cov.missing || [],
        skippedOnly: cov.skippedOnly || [],
        extra: cov.extra || [],
      });
    }

    for (const test of scope.tests || []) {
      flakyTests.push({
        ...projectRef,
        scope: scopeName,
        totalRuns: scope.totalRuns || 0,
        key: test.key,
        file: test.file,
        context: test.context || [],
        it: test.it,
        count: test.count || 0,
        rate: test.rate || 0,
        classification: test.classification || 'rare',
        timeline: test.timeline || '',
        streak: test.streak || 0,
        recentFails: test.recentFails || 0,
        recentTotal: test.recentTotal || 0,
        failingNow: Boolean(test.failingNow),
        isNew: Boolean(test.isNew),
        actionable: Boolean(test.actionable),
        lastFailed: test.lastFailed || '',
        lastBranch: test.lastBranch || '',
        lastCommit: test.lastCommit || '',
        lastCommitUrl: test.lastCommitUrl || null,
        lastBuild: test.lastBuild || '',
        lastBuildUrl: test.lastBuildUrl || null,
        lastEnv: test.lastEnv || '',
        errors: (test.errors || []).map(redactErrorSample),
        passedOnRetry: test.passedOnRetry || 0,
        suppressedBy: test.suppressedBy || null,
      });
    }

    for (const run of entry.model.ci?.runs || []) {
      runs.push({
        ...projectRef,
        runId: run.runId || '',
        timestamp: run.timestamp || '',
        branch: run.branch || '',
        isMain: Boolean(run.isMain),
        env: run.env || '',
        commit: run.commit || '',
        commitUrl: run.commitUrl || null,
        buildId: run.buildId || '',
        buildUrl: run.buildUrl || null,
        specFiles: run.specFiles || 0,
        stats: run.stats || {},
        newFailures: run.newFailures || 0,
        outage: run.outage || null,
        suppression: run.suppression || null,
        failures: (run.failures || []).map((f) => ({
          file: f.file || '',
          it: f.it || '',
          error: redactSensitiveText(f.error || ''),
          suppressed: Boolean(f.suppressed),
          isNew: Boolean(f.isNew),
        })),
      });
    }

    const groups = Array.isArray(entry.model.planByFile) ? entry.model.planByFile : [];
    const items = Array.isArray(entry.model.plan) ? entry.model.plan : [];
    planByProject.push({
      ...projectRef,
      itemCount: items.length,
      fileCount: groups.length,
      groups,
    });
    for (const item of items) {
      planItems.push({ ...projectRef, ...item });
    }
  }

  flakyTests.sort((a, b) => Number(b.actionable) - Number(a.actionable) || b.rate - a.rate || b.count - a.count || (b.lastFailed || '').localeCompare(a.lastFailed || ''));
  runs.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));

  const loadedProjects = projects.filter((p) => p.available);
  const weightedRate = (key) => {
    const withRuns = loadedProjects.filter((p) => p[key] !== null && p.totalRuns > 0);
    if (withRuns.length === 0) return null;
    const totalWeight = withRuns.reduce((sum, p) => sum + p.totalRuns, 0);
    const weighted = withRuns.reduce((sum, p) => sum + p[key] * p.totalRuns, 0);
    return Number((weighted / totalWeight).toFixed(1));
  };

  return {
    kind: 'multi',
    title,
    generatedAt,
    totals: {
      projects: projects.length,
      loadedProjects: loadedProjects.length,
      failedProjects: projects.length - loadedProjects.length,
      totalRuns: loadedProjects.reduce((sum, p) => sum + p.totalRuns, 0),
      avgPassRateAll: weightedRate('passRateAll'),
      avgFlakyRateExclSuppressed: weightedRate('flakyRateExclSuppressed'),
      actionableCount: loadedProjects.reduce((sum, p) => sum + p.actionableCount, 0),
      suppressionCount: loadedProjects.reduce((sum, p) => sum + p.suppressionCount, 0),
      expiredOrLapsedCount: loadedProjects.reduce((sum, p) => sum + p.expiredOrLapsedCount, 0),
      coverageGapCount: loadedProjects.reduce((sum, p) => sum + p.coverageGapCount, 0),
      planItemCount: loadedProjects.reduce((sum, p) => sum + p.planItemCount, 0),
      openBugCount: loadedProjects.reduce((sum, p) => sum + p.openBugCount, 0),
    },
    projects,
    projectModels,
    coverage,
    flakyTests,
    runs: runs.slice(0, MAX_CONSOLIDATED_RUNS),
    planByProject,
    planItems,
  };
}

// ---------------------------------------------------------------------------
// Fetching per-project models
// ---------------------------------------------------------------------------

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function findModelJsonInDir(dir) {
  const direct = path.join(dir, 'dashboard-model.json');
  if (fs.existsSync(direct)) return direct;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.json')) return path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const nested = findModelJsonInDir(path.join(dir, entry.name));
      if (nested) return nested;
    }
  }
  return null;
}

/**
 * Download the latest `dashboard-model.json` artifact from a repo's workflow via `gh`.
 * Prefers the most recent `success` run that produced the artifact; falls back to the most recent
 * completed run (since test runs with failures still upload the dashboard under `if: always()`).
 */
function fetchFromGitHubArtifact(projectConfig) {
  const { repo, workflow, artifactName = 'dashboard-model' } = projectConfig;
  if (!repo || !workflow) throw new Error('repo and workflow are required to fetch GitHub artifacts.');

  const listJson = ghExecFileSync(['run', 'list', '--repo', repo, '--workflow', workflow, '--status', 'completed', '--limit', String(RUN_LIST_LIMIT), '--json', 'databaseId,conclusion,url,createdAt'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const runList = JSON.parse(listJson || '[]');
  if (!Array.isArray(runList) || runList.length === 0) {
    throw new Error(`No completed runs found for ${repo} (${workflow}).`);
  }

  // Try successful runs first, then other completed runs (e.g. failed test suites that still uploaded the model).
  const ordered = [...runList.filter((r) => r.conclusion === 'success'), ...runList.filter((r) => r.conclusion !== 'success')];
  let lastError = null;

  for (const candidate of ordered) {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'multi-dashboard-'));
    try {
      ghExecFileSync(['run', 'download', String(candidate.databaseId), '--repo', repo, '--name', artifactName, '--dir', tmpDir], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const jsonFile = findModelJsonInDir(tmpDir);
      if (!jsonFile) throw new Error(`Artifact "${artifactName}" from run ${candidate.databaseId} contained no JSON file.`);
      return {
        model: readJsonFile(jsonFile),
        source: 'artifact',
        meta: { runId: candidate.databaseId, runUrl: candidate.url, conclusion: candidate.conclusion },
      };
    } catch (error) {
      lastError = error;
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  const detail = lastError?.stderr ? String(lastError.stderr).trim() : lastError?.message || 'Artifact download failed';
  throw new Error(`No "${artifactName}" artifact found in recent runs of ${repo} (${workflow}): ${detail}`);
}

/**
 * Fallback: read `dashboard-model.json` from the repo's `test-results` branch if published there.
 */
function fetchFromTestResultsBranch(projectConfig) {
  if (projectConfig.localSelf) {
    const content = gitExecFileSync(['show', 'origin/test-results:dashboard-model.json'], {
      cwd: WORKSPACE,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { model: JSON.parse(content), source: 'test-results', meta: {} };
  }
  if (!projectConfig.repo) throw new Error('No repo configured for test-results fallback.');
  const raw = ghExecFileSync(['api', `repos/${projectConfig.repo}/contents/dashboard-model.json?ref=test-results`, '--jq', '.content'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
  if (!raw) throw new Error('Empty response from test-results branch.');
  const decoded = Buffer.from(raw.replaceAll('\n', ''), 'base64').toString('utf8');
  return { model: JSON.parse(decoded), source: 'test-results', meta: {} };
}

function loadLocalModelFile(projectConfig, filePath) {
  try {
    return { config: projectConfig, model: readJsonFile(path.resolve(WORKSPACE, filePath)), source: 'local-file', error: null, meta: {} };
  } catch (error) {
    return { config: projectConfig, model: null, source: 'error', error: `Failed to read ${filePath}: ${error.message}`, meta: {} };
  }
}

function loadLocalSelfModel(projectConfig, fetchLedger) {
  try {
    const ledger = loadRuns({ fetch: fetchLedger });
    return { config: projectConfig, model: buildDashboardModel(ledger), source: 'local-self', error: null, meta: {} };
  } catch (error) {
    return { config: projectConfig, model: null, source: 'error', error: `Local model build failed: ${error.message}`, meta: {} };
  }
}

function loadRemoteModel(projectConfig) {
  const errors = [];
  try {
    return { config: projectConfig, ...fetchFromGitHubArtifact(projectConfig), error: null };
  } catch (error) {
    errors.push(error.message);
  }
  try {
    return { config: projectConfig, ...fetchFromTestResultsBranch(projectConfig), error: null };
  } catch (error) {
    errors.push(`test-results fallback: ${error.message}`);
  }
  return { config: projectConfig, model: null, source: 'error', error: errors[0], meta: {} };
}

/**
 * Load one project's dashboard model using the configured resolution order.
 */
function loadProjectModel(projectConfig, options = {}) {
  const { overrides = {}, noFetch = false, offline = false, localSelfModel = null } = options;
  const overridePath = overrides[projectConfig.id] || overrides[projectConfig.repo];
  if (overridePath) return loadLocalModelFile(projectConfig, overridePath);

  if (projectConfig.localModelPath && fs.existsSync(path.resolve(WORKSPACE, projectConfig.localModelPath))) {
    return loadLocalModelFile(projectConfig, projectConfig.localModelPath);
  }

  if (projectConfig.localSelf) {
    if (localSelfModel) return { config: projectConfig, model: localSelfModel, source: 'local-self', error: null, meta: {} };
    return loadLocalSelfModel(projectConfig, !noFetch && !offline);
  }

  if (offline) {
    return { config: projectConfig, model: null, source: 'error', error: 'Offline mode and no --model file supplied for this project.', meta: {} };
  }

  return loadRemoteModel(projectConfig);
}

/**
 * Parse repeated `--model <id-or-repo>=<path>` CLI flags.
 * @param {string[]} argv
 * @returns {Record<string, string>}
 */
function parseModelOverrides(argv) {
  const overrides = {};
  let i = 0;
  while (i < argv.length) {
    if (argv[i] === '--model' && argv[i + 1]) {
      const pair = argv[i + 1];
      const eq = pair.indexOf('=');
      if (eq > 0) overrides[pair.slice(0, eq)] = pair.slice(eq + 1);
      i += 2;
    } else {
      i += 1;
    }
  }
  return overrides;
}

/**
 * Load all configured projects and assemble the consolidated model.
 */
function buildMultiDashboardModel(options = {}) {
  const config = loadMultiConfig(options.configPath);
  const entries = config.projects.map((projectConfig) => loadProjectModel(projectConfig, options));
  return assembleMultiModel({ title: config.title, generatedAt: new Date().toISOString(), entries });
}

module.exports = {
  DEFAULT_CONFIG_PATH,
  loadMultiConfig,
  normalizeProject,
  assembleMultiModel,
  loadProjectModel,
  parseModelOverrides,
  redactSensitiveText,
  redactProjectModel,
  buildMultiDashboardModel,
  selectScope,
};
