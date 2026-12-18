/**
 * The "All projects" view: combines this project's dashboard model with those of the repositories listed in
 * `scripts/dashboard/config.json` `projects`.
 *
 * Another project's model is the `dashboard-model` artifact its test workflow uploads, downloaded with `gh`, or a local
 * file given with `--model`. Each one is summarized into one cross-project model for the page and the job summary.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadConfig, localProject, WORKSPACE } = require('../model');
const { ghExecFileSync } = require('../../git-exec-lib');
const { OPEN_BUG } = require('../../bug-references-lib');
const { redactDeep } = require('../redact');

const LOCAL_ID = 'local';
const ARTIFACT_NAME = 'dashboard-model';
const MAX_CONSOLIDATED_RUNS = 200;

/**
 * This checkout and the other projects of config.json. This repository may be in the list too, so every repository
 * can share one list: its entry only names the local project.
 * @returns {{ local: { id: string, name: string, repo: string|null }, others: Array<{ id: string, name: string, repo: string, defaultEnv?: string }> }}
 */
function configuredProjects({ projects = loadConfig().projects, project = localProject() } = {}) {
  const isLocal = (entry) => entry.repo.toLowerCase() === project.repository?.toLowerCase();
  const listed = projects.filter((entry) => entry?.repo);
  return {
    local: { id: LOCAL_ID, name: listed.find(isLocal)?.name || project.name, repo: project.repository },
    others: listed.filter((entry) => !isLocal(entry)).map((entry) => ({ ...entry, id: entry.repo, name: entry.name || entry.repo })),
  };
}

function toNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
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
    defaultEnv: projectConfig.defaultEnv || loaded.model?.config?.defaultEnv || null,
    dashboardUrl: loaded.runUrl || (repo ? `https://github.com/${repo}/actions` : null),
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
 * @param {{ generatedAt?: string, entries: Array<{ config: object, model: object|null, source: string, error?: string|null, runUrl?: string }> }} input
 */
function assembleMultiModel({ generatedAt = new Date().toISOString(), entries = [] }) {
  const projects = [];
  const projectModels = {};
  const coverage = [];
  const flakyTests = [];
  const runs = [];
  const planByProject = [];
  const planItems = [];

  // Redact each model once, before anything is copied out of it.
  for (const entry of entries.map((loaded) => ({ ...loaded, model: redactDeep(loaded.model) }))) {
    const summary = normalizeProject(entry.config, entry);
    projects.push(summary);
    if (!entry.model) continue;

    projectModels[summary.id] = entry.model;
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
        errors: test.errors || [],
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
          error: f.error || '',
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
// Loading the projects' models
// ---------------------------------------------------------------------------

/**
 * The newest usable artifact, whatever the result of its run: a run with failed tests uploads the model too, and
 * preferring a green run would hide newer failures. One built by a fork's pull request is not the project's own.
 */
function newestArtifact(artifacts) {
  const own = artifacts.filter((artifact) => !artifact.expired && artifact.workflow_run?.head_repository_id === artifact.workflow_run?.repository_id);
  return own.toSorted((a, b) => b.created_at.localeCompare(a.created_at))[0] || null;
}

function readModel(filePath) {
  const model = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!model?.ci?.scopes || !model.project) throw new Error(`${path.basename(filePath)} is not a dashboard model.`);
  return model;
}

function downloadModel({ repo }) {
  const gh = (args) => ghExecFileSync(args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const { artifacts } = JSON.parse(gh(['api', `repos/${repo}/actions/artifacts?name=${ARTIFACT_NAME}&per_page=100`]));
  const artifact = newestArtifact(artifacts);
  if (!artifact) throw new Error(`${repo} has no "${ARTIFACT_NAME}" artifact: run its test workflow with generate_dashboard turned on.`);
  const runId = String(artifact.workflow_run.id);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-model-'));
  try {
    gh(['run', 'download', runId, '--repo', repo, '--name', ARTIFACT_NAME, '--dir', dir]);
    return { model: readModel(path.join(dir, `${ARTIFACT_NAME}.json`)), source: 'CI artifact', runUrl: `https://github.com/${repo}/actions/runs/${runId}` };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** One project's model, or the reason it could not be loaded, so one broken project does not hide the others. */
function loadProjectModel(project, { overrides = {}, fetch = true } = {}) {
  const file = overrides[project.repo];
  try {
    if (file) return { config: project, model: readModel(path.resolve(WORKSPACE, file)), source: 'local file' };
    if (!fetch) throw new Error(`Not downloaded (--no-fetch); pass --model ${project.repo}=<dashboard-model.json>.`);
    return { config: project, ...downloadModel(project) };
  } catch (error) {
    return { config: project, model: null, source: 'unavailable', error: String(error.stderr || '').trim() || error.message };
  }
}

/**
 * Parse repeated `--model <owner/repo>=<path>` flags.
 * @param {string[]} argv
 * @returns {Record<string, string>}
 */
function parseModelOverrides(argv) {
  const pairs = argv.filter((_, index) => argv[index - 1] === '--model' && argv[index].includes('='));
  return Object.fromEntries(pairs.map((pair) => [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)]));
}

/**
 * Load the other projects and combine them with this one.
 * @param {{ localModel: object, projects?: object, overrides?: Record<string, string>, fetch?: boolean }} options
 */
function buildMultiDashboardModel({ localModel, projects = configuredProjects(), overrides = {}, fetch = true }) {
  const others = projects.others.map((project) => loadProjectModel(project, { overrides, fetch }));
  return assembleMultiModel({ entries: [{ config: projects.local, model: localModel, source: 'this checkout' }, ...others] });
}

module.exports = { configuredProjects, normalizeProject, assembleMultiModel, loadProjectModel, parseModelOverrides, newestArtifact, buildMultiDashboardModel };
