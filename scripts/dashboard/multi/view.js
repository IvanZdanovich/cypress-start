/**
 * Consolidated "All projects" view module for the unified dashboard.
 * Inlined before scripts/dashboard/app.js by page.js and invoked when the user
 * selects "All projects" in the project switcher.
 */
(() => {
  'use strict';

  const TIMELINE_RUNS = 40;
  const TABS = [
    ['overview', 'Projects overview'],
    ['coverage', 'Coverage'],
    ['flaky', 'Flaky tests'],
    ['runs', 'Execution results'],
    ['plan', 'Planning'],
  ];
  const CLASS_LABELS = { flaky: 'Flaky', consistent: 'Consistent', rare: 'Rare' };
  const PLAN_LABELS = { failing: 'Failing now', suppression: 'Suppression review', missing: 'No test yet', skipped: 'Skipped check', bug: 'Open bug' };

  const multiState = {
    sort: { key: 'actionableCount', dir: 'desc' },
    coverage: { project: 'all', text: '' },
    flaky: { project: 'all', cls: 'all', status: 'open', text: '' },
    runs: { project: 'all', branch: 'all', failedOnly: false },
    plan: { project: 'all', kind: 'all' },
    expanded: new Set(),
  };

  function fmtRate(value) {
    return value === null || value === undefined ? '—' : `${Number(value).toFixed(1)}%`;
  }

  function fmtPct01(rate) {
    return rate === null || rate === undefined ? '—' : `${(Number(rate) * 100).toFixed(1)}%`;
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)}`;
  }

  function fmtSeconds(ms) {
    if (!ms) return '—';
    const total = Math.round(Number(ms) / 1000);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  }

  function fileName(file) {
    return (
      String(file || '')
        .split('/')
        .pop() || '—'
    );
  }

  function runFailCount(run) {
    return Math.max(Number(run.stats?.failed || 0), (run.failures || []).length);
  }

  function flakyToneOf(rate) {
    if (rate === null || rate === undefined) return '';
    if (rate > 5) return 'bad';
    if (rate > 0) return 'warn';
    return 'good';
  }

  function suppressionSubtext(project) {
    if (project.expiredOrLapsedCount > 0) return `${project.expiredOrLapsedCount} expired/lapsed`;
    if (project.suppressionReviewCount > 0) return `${project.suppressionReviewCount} to review`;
    return 'all current';
  }

  function classTone(classification) {
    if (classification === 'consistent') return 'p1';
    if (classification === 'flaky') return 'p2';
    return 'p3';
  }

  function priorityTone(priority) {
    if (priority === 'P1') return 'p1';
    if (priority === 'P2') return 'p2';
    return 'p3';
  }

  function formatSuppressionDetail(suppressedBy) {
    const parts = [`Suppressed under ${suppressedBy.ticket}`];
    if (suppressedBy.expiresAt) parts.push(`until ${suppressedBy.expiresAt}`);
    if (suppressedBy.reason) parts.push(`— ${suppressedBy.reason}`);
    return parts.join(' ');
  }

  function sortValue(project, key) {
    if (key === 'name') return project.name || '';
    if (key === 'latestRun') return project.latestRun?.timestamp || '';
    if (key === 'generatedAt') return project.generatedAt || '';
    const value = project[key];
    return value === null || value === undefined ? -1 : Number(value);
  }

  function sortedProjects(projects) {
    const { key, dir } = multiState.sort;
    const factor = dir === 'asc' ? 1 : -1;
    return projects.toSorted((a, b) => {
      const av = sortValue(a, key);
      const bv = sortValue(b, key);
      if (typeof av === 'string' && typeof bv === 'string') return av.localeCompare(bv) * factor;
      return (av - bv) * factor;
    });
  }

  function matchesFlakyFilter(test) {
    if (multiState.flaky.project !== 'all' && test.projectId !== multiState.flaky.project) return false;
    if (multiState.flaky.cls !== 'all' && test.classification !== multiState.flaky.cls) return false;
    if (multiState.flaky.status === 'actionable' && !test.actionable) return false;
    if (multiState.flaky.status === 'open' && test.suppressedBy && !test.actionable) return false;
    if (multiState.flaky.status === 'suppressed' && !test.suppressedBy) return false;
    const query = multiState.flaky.text.trim().toLowerCase();
    if (!query) return true;
    const hay = `${test.projectName} ${test.it} ${test.file} ${test.suppressedBy?.ticket || ''}`.toLowerCase();
    return hay.includes(query);
  }

  function tabCount(model, id) {
    if (!model) return 0;
    if (id === 'overview') return model.totals.projects;
    if (id === 'coverage') return model.totals.coverageGapCount;
    if (id === 'flaky') return model.totals.actionableCount;
    if (id === 'runs') return model.runs.length;
    if (id === 'plan') return model.totals.planItemCount;
    return 0;
  }

  function projectOptions(projects) {
    return [['all', 'All projects'], ...projects.map((p) => [p.id, p.name])];
  }

  function createRenderer({ h, badge, link, render, openProject }) {
    function kpi(label, value, tone, sub) {
      const cls = tone ? `kpi kpi-${tone}` : 'kpi';
      return h('div', { class: cls }, h('div', { class: 'kpi-label' }, label), h('div', { class: 'kpi-value' }, String(value)), sub ? h('div', { class: 'kpi-sub' }, sub) : null);
    }

    function toggleExpand(key) {
      if (multiState.expanded.has(key)) multiState.expanded.delete(key);
      else multiState.expanded.add(key);
      render();
    }

    function timelineStrip(bitsStr) {
      const bits = String(bitsStr || '').slice(-TIMELINE_RUNS);
      if (!bits) return h('span', { class: 'muted' }, '—');
      return h('span', { class: 'timeline', 'aria-label': `Last ${bits.length} runs` }, ...[...bits].map((bit) => h('span', { class: bit === '1' ? 'tl-fail' : 'tl-pass' })));
    }

    function selectField(label, value, options, onChange) {
      const sel = h(
        'select',
        {
          onchange: (event) => {
            onChange(event.target.value);
            render();
          },
        },
        ...options.map(([val, text]) => h('option', { value: val, selected: val === value ? '' : null }, text)),
      );
      return h('label', { class: 'field' }, h('span', null, label), sel);
    }

    function searchField(label, value, placeholder, onInput, focusKey) {
      return h(
        'label',
        { class: 'field grow' },
        h('span', null, label),
        h('input', {
          type: 'search',
          'data-key': focusKey,
          value,
          placeholder,
          oninput: (event) => {
            onInput(event.target.value);
            render();
          },
        }),
      );
    }

    function sortHeader(label, key) {
      const active = multiState.sort.key === key;
      const isAsc = multiState.sort.dir === 'asc';
      let arrow = '';
      let ariaSort = 'none';
      if (active) {
        arrow = isAsc ? ' ▲' : ' ▼';
        ariaSort = isAsc ? 'ascending' : 'descending';
      }
      return h(
        'th',
        { 'aria-sort': ariaSort },
        h(
          'button',
          {
            type: 'button',
            class: 'sort-btn',
            onclick: () => {
              if (multiState.sort.key === key) multiState.sort.dir = multiState.sort.dir === 'asc' ? 'desc' : 'asc';
              else multiState.sort = { key, dir: key === 'name' ? 'asc' : 'desc' };
              render();
            },
          },
          `${label}${arrow}`,
        ),
      );
    }

    function latestRunCell(project) {
      if (!project.available) return badge('Unavailable', 'p1');
      if (!project.latestRun) return h('span', { class: 'muted' }, 'No CI runs');
      const run = project.latestRun;
      const kind = run.status === 'passed' ? 'passed' : 'p1';
      const text = run.status === 'passed' ? `Passed (${run.passed})` : `Failed (${run.failed}/${run.passed + run.failed})`;
      return h('div', null, badge(text, kind), h('span', { class: 'sub-cell' }, `${fmtDate(run.timestamp)} · ${run.branch || '—'}`));
    }

    function renderOverview(model) {
      const totals = model.totals;
      const kpis = h(
        'section',
        { class: 'kpis' },
        kpi('Projects', `${totals.loadedProjects}/${totals.projects}`, totals.failedProjects > 0 ? 'warn' : 'good', `${totals.totalRuns} total CI runs`),
        kpi('Pass rate (all branches)', fmtRate(totals.avgPassRateAll), totals.avgPassRateAll !== null && totals.avgPassRateAll >= 95 ? 'good' : 'warn', 'Run-weighted average'),
        kpi('Flaky rate (excl. supp.)', fmtRate(totals.avgFlakyRateExclSuppressed), flakyToneOf(totals.avgFlakyRateExclSuppressed), 'QA efficiency signal'),
        kpi('Need action', totals.actionableCount, totals.actionableCount > 0 ? 'bad' : 'good', 'Urgent failing / over-cap'),
        kpi('Suppressions', totals.suppressionCount, totals.expiredOrLapsedCount > 0 ? 'warn' : '', `${totals.expiredOrLapsedCount} expired/lapsed`),
        kpi('Coverage gaps', totals.coverageGapCount, totals.coverageGapCount > 0 ? 'warn' : 'good', 'Missing app paths'),
        kpi('Plan items', totals.planItemCount, '', 'Across all projects'),
        kpi('Open bugs', totals.openBugCount, totals.openBugCount > 0 ? 'warn' : 'good', 'Tracker + bug log'),
      );

      const failed = model.projects.filter((p) => !p.available);
      const errorPanel = failed.length
        ? h('section', { class: 'panel panel-alert' }, h('h2', null, 'Projects with missing data'), h('ul', null, ...failed.map((p) => h('li', null, h('strong', null, p.name), ': ', p.error || 'Model unavailable'))))
        : null;

      const rows = sortedProjects(model.projects).map((p) => {
        const canDrill = Boolean(p.available && model.projectModels?.[p.id]);
        const nameNode = canDrill ? h('button', { type: 'button', class: 'project-drill-btn', onclick: () => openProject(p.id) }, p.name) : h('strong', null, p.name);
        return h(
          'tr',
          null,
          h(
            'td',
            null,
            h('div', null, nameNode),
            h('div', { class: 'project-links sub-cell' }, link(p.repoUrl, p.repo || p.id), p.dashboardUrl ? [' · ', link(p.dashboardUrl, 'Dashboard / CI')] : null, p.primaryScope ? ` · scope: ${p.primaryScope}` : null),
          ),
          h('td', null, latestRunCell(p)),
          h('td', null, h('div', null, `${fmtRate(p.passRateMain)} / ${fmtRate(p.passRateAll)}`), h('span', { class: 'sub-cell' }, `${p.mainRuns} main / ${p.totalRuns} total`)),
          h('td', null, h('div', null, `${fmtRate(p.flakyRateExclSuppressed)} / ${fmtRate(p.flakyRateInclSuppressed)}`), h('span', { class: 'sub-cell' }, 'excl. / incl. suppressed')),
          h('td', null, p.actionableCount > 0 ? badge(String(p.actionableCount), 'p1') : badge('0', 'passed')),
          h('td', null, h('div', null, String(p.suppressionCount)), h('span', { class: 'sub-cell' }, suppressionSubtext(p))),
          h('td', null, h('div', null, String(p.coverageGapCount)), h('span', { class: 'sub-cell' }, p.coveragePct === null ? '—' : `${p.coveragePct}% covered`)),
          h('td', null, String(p.planItemCount)),
          h('td', null, String(p.openBugCount)),
          h('td', null, h('div', null, fmtDate(p.generatedAt)), h('span', { class: 'sub-cell' }, p.source)),
        );
      });

      const tablePanel = h(
        'section',
        { class: 'panel' },
        h('h2', null, 'Projects overview'),
        h('p', { class: 'muted' }, 'Click any project name to open its full dashboard, or click a column header to sort. Suppression edits stay in each project’s local live dashboard.'),
        h(
          'div',
          { class: 'table-wrap' },
          h(
            'table',
            null,
            h(
              'thead',
              null,
              h(
                'tr',
                null,
                sortHeader('Project', 'name'),
                sortHeader('Latest run', 'latestRun'),
                sortHeader('Pass (main / all)', 'passRateAll'),
                sortHeader('Flaky (excl. / incl.)', 'flakyRateExclSuppressed'),
                sortHeader('Actionable', 'actionableCount'),
                sortHeader('Suppressions', 'suppressionCount'),
                sortHeader('Coverage gaps', 'coverageGapCount'),
                sortHeader('Plan', 'planItemCount'),
                sortHeader('Open bugs', 'openBugCount'),
                sortHeader('Updated', 'generatedAt'),
              ),
            ),
            h('tbody', null, ...rows),
          ),
        ),
      );
      return [kpis, errorPanel, tablePanel].filter(Boolean);
    }

    function buildGapRows(suites, query) {
      const gapRows = [];
      const addGaps = (suite, items, label, tone) => {
        for (const item of items || []) {
          const text = typeof item === 'string' ? item : item.path || JSON.stringify(item);
          if (query && !`${suite.projectName} ${suite.name} ${text}`.toLowerCase().includes(query)) continue;
          gapRows.push(h('tr', null, h('td', null, badge(suite.projectName, 'p3')), h('td', null, suite.name || suite.type), h('td', null, badge(label, tone)), h('td', null, h('code', null, text))));
        }
      };
      for (const suite of suites) {
        addGaps(suite, suite.missing, 'Missing', 'p1');
        addGaps(suite, suite.skippedOnly, 'Skipped only', 'p2');
      }
      return gapRows;
    }

    function renderCoverage(model) {
      const toolbar = h(
        'div',
        { class: 'toolbar' },
        selectField('Project', multiState.coverage.project, projectOptions(model.projects), (val) => {
          multiState.coverage.project = val;
        }),
        searchField(
          'Filter path',
          multiState.coverage.text,
          'Endpoint, screen, or suite…',
          (val) => {
            multiState.coverage.text = val;
          },
          'multi:coverage:search',
        ),
      );
      const query = multiState.coverage.text.trim().toLowerCase();
      const suites = model.coverage.filter((c) => multiState.coverage.project === 'all' || c.projectId === multiState.coverage.project);
      const summaryRows = suites.map((suite) => {
        const s = suite.summary || {};
        return h(
          'tr',
          null,
          h('td', null, badge(suite.projectName, 'p3')),
          h('td', null, suite.name || suite.type),
          h('td', null, s.coveragePercentage === undefined ? '—' : `${s.coveragePercentage}% (${s.covered ?? 0}/${s.totalExpected ?? 0})`),
          h('td', null, String((suite.missing || []).length)),
          h('td', null, String((suite.skippedOnly || []).length)),
          h('td', null, String((suite.extra || []).length)),
        );
      });
      const gapRows = buildGapRows(suites, query);
      return [
        h(
          'section',
          { class: 'panel' },
          toolbar,
          h('h2', null, 'Coverage by project & suite'),
          summaryRows.length
            ? h(
                'div',
                { class: 'table-wrap' },
                h(
                  'table',
                  null,
                  h('thead', null, h('tr', null, h('th', null, 'Project'), h('th', null, 'Suite'), h('th', null, 'Coverage'), h('th', null, 'Missing'), h('th', null, 'Skipped only'), h('th', null, 'Extra'))),
                  h('tbody', null, ...summaryRows),
                ),
              )
            : h('p', { class: 'empty' }, 'No coverage data available.'),
        ),
        h(
          'section',
          { class: 'panel' },
          h('h2', null, `Coverage gaps (${gapRows.length})`),
          gapRows.length
            ? h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Project'), h('th', null, 'Suite'), h('th', null, 'Gap'), h('th', null, 'Path'))), h('tbody', null, ...gapRows)))
            : h('p', { class: 'empty' }, 'No matching coverage gaps.'),
        ),
      ];
    }

    function flakyStatusBadge(test) {
      if (test.actionable) return badge('Needs action', 'p1');
      if (test.suppressedBy) return badge(`Suppressed (${test.suppressedBy.ticket})`, 'p2');
      return badge('Monitoring', 'p3');
    }

    function renderFlakyDetailRow(test) {
      const errors = (test.errors || []).slice(0, 3);
      const errorNodes = errors.length ? errors.map((err) => h('pre', { class: 'error' }, typeof err === 'string' ? err : err.message || JSON.stringify(err))) : h('p', { class: 'muted' }, 'No error samples recorded.');
      return h(
        'tr',
        null,
        h(
          'td',
          { colspan: '8' },
          h('div', { class: 'meta' }, `File: ${test.file} · Scope: ${test.scope} · Last branch: ${test.lastBranch || '—'}`),
          test.suppressedBy ? h('p', { class: 'muted' }, formatSuppressionDetail(test.suppressedBy)) : null,
          errorNodes,
        ),
      );
    }

    function renderFlaky(model) {
      const filtered = model.flakyTests.filter(matchesFlakyFilter);
      const toolbar = h(
        'div',
        { class: 'toolbar' },
        selectField('Project', multiState.flaky.project, projectOptions(model.projects), (val) => {
          multiState.flaky.project = val;
        }),
        selectField(
          'Class',
          multiState.flaky.cls,
          [
            ['all', 'All classes'],
            ['consistent', 'Consistent'],
            ['flaky', 'Flaky'],
            ['rare', 'Rare'],
          ],
          (val) => {
            multiState.flaky.cls = val;
          },
        ),
        selectField(
          'Status',
          multiState.flaky.status,
          [
            ['open', 'Open & actionable'],
            ['actionable', 'Needs action only'],
            ['suppressed', 'Suppressed'],
            ['all', 'All'],
          ],
          (val) => {
            multiState.flaky.status = val;
          },
        ),
        searchField(
          'Search',
          multiState.flaky.text,
          'Test title, spec file, or ticket…',
          (val) => {
            multiState.flaky.text = val;
          },
          'multi:flaky:search',
        ),
      );
      const rows = [];
      for (const test of filtered) {
        const key = `flaky:${test.projectId}:${test.key}`;
        const isOpen = multiState.expanded.has(key);
        rows.push(
          h(
            'tr',
            null,
            h('td', null, badge(test.projectName, 'p3')),
            h('td', null, h('button', { type: 'button', class: 'disclosure', 'aria-expanded': String(isOpen), onclick: () => toggleExpand(key) }, test.it), h('span', { class: 'sub-cell' }, fileName(test.file))),
            h('td', null, badge(CLASS_LABELS[test.classification] || test.classification, classTone(test.classification))),
            h('td', null, h('div', null, fmtPct01(test.rate)), h('span', { class: 'sub-cell' }, `${test.count}/${test.totalRuns} runs`)),
            h('td', null, timelineStrip(test.timeline)),
            h('td', null, test.streak > 0 ? `${test.streak} in a row` : '0'),
            h('td', null, flakyStatusBadge(test)),
            h('td', null, h('div', null, fmtDate(test.lastFailed)), h('span', { class: 'sub-cell' }, link(test.lastBuildUrl, test.lastBuild || test.lastBranch || '—'))),
          ),
        );
        if (isOpen) rows.push(renderFlakyDetailRow(test));
      }
      return h(
        'section',
        { class: 'panel' },
        toolbar,
        h('h2', null, `Failing & flaky tests across projects (${filtered.length})`),
        rows.length
          ? h(
              'div',
              { class: 'table-wrap' },
              h(
                'table',
                null,
                h(
                  'thead',
                  null,
                  h('tr', null, h('th', null, 'Project'), h('th', null, 'Test'), h('th', null, 'Class'), h('th', null, 'Fail rate'), h('th', null, 'History'), h('th', null, 'Streak'), h('th', null, 'Status'), h('th', null, 'Last failed')),
                ),
                h('tbody', null, ...rows),
              ),
            )
          : h('p', { class: 'empty' }, 'No flaky or failing tests match the current filter.'),
      );
    }

    function renderRuns(model) {
      const branches = [...new Set(model.runs.map((r) => r.branch).filter(Boolean))].toSorted((a, b) => a.localeCompare(b));
      const filtered = model.runs.filter((run) => {
        if (multiState.runs.project !== 'all' && run.projectId !== multiState.runs.project) return false;
        if (multiState.runs.branch !== 'all' && run.branch !== multiState.runs.branch) return false;
        return !multiState.runs.failedOnly || runFailCount(run) > 0;
      });
      const toolbar = h(
        'div',
        { class: 'toolbar' },
        selectField('Project', multiState.runs.project, projectOptions(model.projects), (val) => {
          multiState.runs.project = val;
        }),
        selectField('Branch', multiState.runs.branch, [['all', 'All branches'], ...branches.map((b) => [b, b])], (val) => {
          multiState.runs.branch = val;
        }),
        h(
          'label',
          { class: 'field' },
          h('span', null, 'Filter'),
          h(
            'span',
            null,
            h('input', {
              type: 'checkbox',
              checked: multiState.runs.failedOnly,
              onchange: (event) => {
                multiState.runs.failedOnly = event.target.checked;
                render();
              },
            }),
            ' Failed runs only',
          ),
        ),
      );
      const rows = [];
      for (const run of filtered) {
        const key = `run:${run.projectId}:${run.runId}:${run.timestamp}`;
        const isOpen = multiState.expanded.has(key);
        const detailCount = (run.failures || []).length;
        const totalFails = runFailCount(run);
        const stats = run.stats || {};
        const status = totalFails > 0 ? badge(`${totalFails} failed`, 'p1') : badge('Passed', 'passed');
        rows.push(
          h(
            'tr',
            null,
            h('td', null, badge(run.projectName, 'p3')),
            h('td', null, detailCount > 0 ? h('button', { type: 'button', class: 'disclosure', 'aria-expanded': String(isOpen), onclick: () => toggleExpand(key) }, fmtDate(run.timestamp)) : fmtDate(run.timestamp)),
            h('td', null, status, run.outage ? [' ', badge('Probable outage', 'p2')] : null, run.newFailures > 0 ? [' ', badge(`${run.newFailures} new`, 'p1')] : null),
            h('td', null, h('code', null, run.branch || '—')),
            h('td', null, run.env || '—'),
            h('td', null, `${stats.passed ?? '—'} / ${totalFails} / ${stats.pending ?? 0}`),
            h('td', null, fmtSeconds(stats.duration)),
            h('td', null, link(run.buildUrl, run.buildId || '—'), run.commit ? [' · ', link(run.commitUrl, run.commit)] : null),
          ),
        );
        if (isOpen && detailCount > 0) {
          rows.push(
            h(
              'tr',
              null,
              h(
                'td',
                { colspan: '8' },
                h(
                  'ul',
                  null,
                  ...run.failures.map((f) =>
                    h(
                      'li',
                      null,
                      h('strong', null, f.it || f.file),
                      ' — ',
                      h('code', null, fileName(f.file)),
                      f.isNew ? [' ', badge('New', 'p1')] : null,
                      f.suppressed ? [' ', badge('Suppressed', 'p2')] : null,
                      f.error ? h('pre', { class: 'error' }, String(f.error).split('\n')[0].slice(0, 300)) : null,
                    ),
                  ),
                ),
              ),
            ),
          );
        }
      }
      return h(
        'section',
        { class: 'panel' },
        toolbar,
        h('h2', null, `Recent CI runs (${filtered.length})`),
        rows.length
          ? h(
              'div',
              { class: 'table-wrap' },
              h(
                'table',
                null,
                h(
                  'thead',
                  null,
                  h(
                    'tr',
                    null,
                    h('th', null, 'Project'),
                    h('th', null, 'Time (UTC)'),
                    h('th', null, 'Result'),
                    h('th', null, 'Branch'),
                    h('th', null, 'Env'),
                    h('th', null, 'Pass / Fail / Skip'),
                    h('th', null, 'Duration'),
                    h('th', null, 'Build / Commit'),
                  ),
                ),
                h('tbody', null, ...rows),
              ),
            )
          : h('p', { class: 'empty' }, 'No CI runs match the current filter.'),
      );
    }

    function renderPlanSection(projectPlan) {
      const groups = projectPlan.groups.map((group) => ({ ...group, items: multiState.plan.kind === 'all' ? group.items : group.items.filter((item) => item.kind === multiState.plan.kind) })).filter((group) => group.items.length > 0);
      const rows = [];
      for (const group of groups) {
        const key = `plan:${projectPlan.projectId}:${group.key}`;
        const isOpen = multiState.expanded.has(key);
        const filteredCounts = {};
        for (const item of group.items) filteredCounts[item.kind] = (filteredCounts[item.kind] || 0) + 1;
        const countSummary = Object.entries(filteredCounts)
          .map(([kind, count]) => `${count} ${PLAN_LABELS[kind] || kind}`)
          .join(' · ');
        rows.push(
          h(
            'tr',
            null,
            h('td', null, badge(group.priority || 'P2', priorityTone(group.priority))),
            h('td', null, h('button', { type: 'button', class: 'disclosure', 'aria-expanded': String(isOpen), onclick: () => toggleExpand(key) }, group.label)),
            h('td', null, String(group.items.length)),
            h('td', null, countSummary || '—'),
            h('td', null, group.added?.date || '—'),
          ),
        );
        if (isOpen) {
          rows.push(
            h(
              'tr',
              null,
              h(
                'td',
                { colspan: '5' },
                h(
                  'ul',
                  null,
                  ...group.items.map((item) =>
                    h('li', null, badge(item.priority || 'P2', priorityTone(item.priority)), ' ', badge(PLAN_LABELS[item.kind] || item.kind, 'p3'), ' ', h('strong', null, item.title), item.detail ? ` — ${item.detail}` : ''),
                  ),
                ),
              ),
            ),
          );
        }
      }
      return h(
        'section',
        { class: 'panel' },
        h('div', { class: 'project-section-head' }, h('h2', null, projectPlan.projectName), h('span', { class: 'muted' }, `${groups.length} file group(s) · ${groups.reduce((s, g) => s + g.items.length, 0)} item(s)`)),
        rows.length
          ? h(
              'div',
              { class: 'table-wrap' },
              h('table', null, h('thead', null, h('tr', null, h('th', null, 'Priority'), h('th', null, 'Spec file / group'), h('th', null, 'Items'), h('th', null, 'Breakdown'), h('th', null, 'Oldest ref'))), h('tbody', null, ...rows)),
            )
          : h('p', { class: 'empty' }, 'No planning items match the current filter.'),
      );
    }

    function renderPlan(model) {
      const toolbar = h(
        'div',
        { class: 'toolbar' },
        selectField('Project', multiState.plan.project, projectOptions(model.projects), (val) => {
          multiState.plan.project = val;
        }),
        selectField('Kind', multiState.plan.kind, [['all', 'All kinds'], ...Object.entries(PLAN_LABELS)], (val) => {
          multiState.plan.kind = val;
        }),
      );
      const visibleProjects = model.planByProject.filter((p) => multiState.plan.project === 'all' || p.projectId === multiState.plan.project);
      return [h('section', { class: 'panel' }, toolbar), ...(visibleProjects.length ? visibleProjects.map(renderPlanSection) : [h('p', { class: 'empty' }, 'No planning data available.')])];
    }

    return function renderTab(tab, model) {
      if (tab === 'overview') return renderOverview(model);
      if (tab === 'coverage') return renderCoverage(model);
      if (tab === 'flaky') return renderFlaky(model);
      if (tab === 'runs') return renderRuns(model);
      return renderPlan(model);
    };
  }

  globalThis.DashboardMultiView = { TABS, tabCount, createRenderer };
})();
