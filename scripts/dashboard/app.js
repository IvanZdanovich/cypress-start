/**
 * Test dashboard, browser side. Inlined into the page by page.js.
 *
 * Live mode (`npm run dashboard`) loads the model from /api/model, can change suppressions through the server, and
 * shows and deletes saved local runs.
 * Static mode (`npm run dashboard:build`) reads the model embedded in the page and hides every action.
 * Every element is built through the DOM API from text, never from HTML strings, so test titles and error messages
 * cannot inject markup.
 */
(() => {
  'use strict';

  const LIVE = document.body.dataset.mode === 'live';
  const TIMELINE_RUNS = 40;
  // Live mode: how often to check for new local results, and the key that remembers the auto-refresh choice.
  const LOCAL_POLL_MS = 4000;
  const AUTO_REFRESH_KEY = 'dashboard.autoRefresh';
  // The theme choice (system, light or dark) and the plan grouping are remembered in the browser.
  const THEME_KEY = 'dashboard.theme';
  const PLAN_GROUP_KEY = 'dashboard.planGroupBy';
  const TABS = [
    ['overview', 'Overview'],
    ['local', 'Local runs'],
    ['runs', 'CI runs'],
    ['flaky', 'Flaky tests'],
    ['plan', 'Planning'],
    ['coverage', 'Coverage'],
    ['bugs', 'Bug log'],
  ];
  const CLASS_LABELS = { flaky: 'Flaky', consistent: 'Consistent', rare: 'Rare' };
  const STATUS_LABELS = { passed: 'Passed', failed: 'Failed', skipped: 'Skipped', notExecuted: 'Not executed' };
  const SUPPRESSION_LABELS = { active: 'Active', expired: 'Expired', lapsed: 'Lapsed: failing again', 'no-failures': 'No failures in history', 'over-cap': 'Over >25% cap — fix or skip', invalid: 'Missing until date' };
  const SUPPRESSION_TONES = { active: 'good', expired: 'warn', lapsed: 'bad', 'no-failures': 'muted', 'over-cap': 'bad', invalid: 'bad' };
  // Statuses of a suppression that still holds: everything else needs a decision.
  const SUPPRESSION_OK = new Set(['active', 'no-failures']);
  const PLAN_LABELS = { failing: 'Failing now', suppression: 'Suppression review', missing: 'No test yet', skipped: 'Skipped check', bug: 'Open bug' };
  // "2 skipped checks", "1 open bug": the plan's per-file counts.
  const PLAN_COUNTS = {
    failing: ['failing test', 'failing tests'],
    suppression: ['suppression to review', 'suppressions to review'],
    missing: ['path with no test', 'paths with no test'],
    skipped: ['skipped check', 'skipped checks'],
    bug: ['open bug', 'open bugs'],
  };
  const PLAN_KIND_TONES = { failing: 'bad', bug: 'warn', suppression: 'warn' };
  const planCount = (kind, count) => `${count} ${(PLAN_COUNTS[kind] || [kind, kind])[count === 1 ? 0 : 1]}`;

  const state = {
    model: null,
    localModel: null,
    multiModel: null,
    projects: [],
    localProjectId: null,
    activeProject: null,
    tab: 'overview',
    scope: 'all',
    busy: false,
    notice: null,
    flaky: { text: '', cls: 'all', status: 'open' },
    runs: { env: 'all', branch: 'all', failedOnly: false },
    planKind: 'all',
    planGroupBy: localStorage.getItem(PLAN_GROUP_KEY),
    // The saved local run on show; null shows the newest.
    localRunId: null,
    selectedLocalRuns: new Set(),
    selectedTests: new Set(),
    selectedSuppressions: new Set(),
    selectedRuns: new Set(),
    expanded: new Set(),
    autoRefresh: LIVE && localStorage.getItem(AUTO_REFRESH_KEY) !== 'off',
  };

  const isMultiView = () => state.activeProject === 'all' && Boolean(state.multiModel && globalThis.DashboardMultiView);
  const canEdit = () => LIVE && !isMultiView() && (!state.localProjectId || state.activeProject === state.localProjectId);

  // Assigned in the Frame section; declared first so every view can re-render after a change.
  let render = () => {};

  // -------------------------------------------------------------------------
  // DOM helpers
  // -------------------------------------------------------------------------

  const isAbsent = (value) => value === null || value === undefined || value === false;
  const BOOLEAN_PROPS = new Set(['checked', 'disabled', 'open']);

  /** Set one prop: the class, an on<event> handler, a boolean or value property, or an attribute. */
  function setProp(element, key, value) {
    if (key === 'class') element.className = value;
    else if (key.startsWith('on')) element.addEventListener(key.slice(2), value);
    else if (BOOLEAN_PROPS.has(key)) element[key] = Boolean(value);
    else if (key === 'value') element.value = value;
    else element.setAttribute(key, value === true ? '' : value);
  }

  /** Create an element. `props`: class, on<event> handlers, and attributes; children: nodes or text. */
  function h(tag, props, ...children) {
    const element = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) if (!isAbsent(value)) setProp(element, key, value);
    for (const child of children.flat(Infinity)) if (!isAbsent(child)) element.append(child instanceof Node ? child : String(child));
    return element;
  }

  /** `text` when `condition` holds, else the empty string: keeps optional parts out of nested template literals. */
  const when = (condition, text) => (condition ? text : '');

  /** A link only to an https URL built by the model; anything else renders as plain text. */
  function link(url, text) {
    // http too: internal trackers often run without TLS. Any other scheme (javascript:, data:) stays text.
    return url && /^https?:\/\//.test(url) ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, text) : h('span', null, text);
  }

  const badge = (text, kind) => h('span', { class: `badge badge-${kind}` }, text);
  // Text for screen readers only, e.g. the header of a column of checkboxes.
  const hiddenLabel = (text) => h('span', { class: 'visually-hidden' }, text);

  /**
   * A bug or ticket: a tracker URL links to itself under its short name (PROJ-123); an id links through the configured
   * `ticketUrl` template when there is one.
   */
  function ticket(id) {
    if (/^https?:\/\//.test(id || '')) {
      const known = (state.model?.trackerBugs || []).find((entry) => entry.url === id);
      const label = known ? known.label : String(id).split(/[/?#]/).filter(Boolean).pop();
      return h('a', { href: id, target: '_blank', rel: 'noopener noreferrer', title: id }, label);
    }
    const template = state.model?.config?.ticketUrl;
    return template && id ? link(template.replaceAll('{id}', encodeURIComponent(id)), id) : h('span', null, id || '—');
  }

  const tickets = (ids) => ids.flatMap((id, index) => (index ? [', ', ticket(id)] : [ticket(id)]));
  const fmtDate = (iso) => (iso ? String(iso).slice(0, 16).replace('T', ' ') : '—');
  const fmtDay = (iso) => (iso ? String(iso).slice(0, 10) : '—');
  const pct = (value) => `${(value * 100).toFixed(1)}%`;
  const fileName = (file) =>
    String(file || '')
      .split('/')
      .pop();
  const fmtDuration = (ms) => (ms >= 60000 ? `${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s` : `${((ms || 0) / 1000).toFixed(1)}s`);

  function section(title, intro, ...content) {
    return h('section', { class: 'panel' }, h('h2', null, title), intro ? h('p', { class: 'muted' }, intro) : null, ...content);
  }

  function table(headers, rows, emptyText) {
    if (rows.length === 0) return h('p', { class: 'empty' }, emptyText);
    return h(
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
            headers.map((header) => h('th', null, header)),
          ),
        ),
        h('tbody', null, rows),
      ),
    );
  }

  function select(value, options, onChange, label, layout) {
    return h(
      'label',
      { class: layout === 'inline' ? 'field inline' : 'field' },
      h('span', null, label),
      h(
        'select',
        { 'data-key': `select:${label}`, onchange: (event) => onChange(event.target.value) },
        options.map(([optionValue, text]) => h('option', { value: optionValue, selected: optionValue === value ? 'selected' : null }, text)),
      ),
    );
  }

  function checkbox(checked, onChange, label, key) {
    return h('input', { type: 'checkbox', checked, 'aria-label': label, 'data-key': key || `check:${label}`, onchange: (event) => onChange(event.target.checked), onclick: (event) => event.stopPropagation() });
  }

  function toggle(set, value, on) {
    if (on) set.add(value);
    else set.delete(value);
    render();
  }

  /** A row that opens its detail: the button in its title cell works by keyboard, the whole row by mouse. */
  function expandable(id, props = {}) {
    const open = state.expanded.has(id);
    return {
      open,
      rowProps: {
        ...props,
        class: `clickable ${open ? 'open' : ''} ${props.class || ''}`,
        onclick: (event) => {
          if (!event.target.closest('button, a, input, label, select')) toggle(state.expanded, id, !open);
        },
      },
      button: (...content) => h('button', { type: 'button', class: 'disclosure', 'aria-expanded': open ? 'true' : 'false', 'data-key': id, onclick: () => toggle(state.expanded, id, !open) }, ...content),
    };
  }

  /** Strip of pass/fail cells, oldest on the left. */
  function timeline(text) {
    const recent = String(text || '').slice(-TIMELINE_RUNS);
    return h(
      'span',
      { class: 'timeline', title: `Last ${recent.length} analysed runs, newest on the right` },
      [...recent].map((cell) => h('i', { class: cell === '1' ? 'tl-fail' : 'tl-pass' })),
    );
  }

  function screenshot(shot) {
    if (!/^data:image\/png;base64,/.test(shot.dataUri)) return null;
    const zoom = (event) => {
      const zoomed = event.currentTarget.classList.toggle('zoomed');
      event.currentTarget.setAttribute('aria-pressed', zoomed ? 'true' : 'false');
    };
    return h(
      'figure',
      { class: 'shot' },
      h(
        'button',
        {
          type: 'button',
          class: 'shot-button',
          'aria-pressed': 'false',
          'aria-label': `Enlarge screenshot ${shot.name}`,
          onclick: zoom,
          onkeydown: (event) => event.key === 'Escape' && event.currentTarget.classList.contains('zoomed') && zoom(event),
        },
        h('img', { src: shot.dataUri, alt: shot.name, loading: 'lazy' }),
      ),
      h('figcaption', null, shot.name),
    );
  }

  /** Re-render while typing in a search box without losing the caret. */
  function renderKeepingFocus(input) {
    const position = input.selectionStart;
    render();
    const replacement = document.querySelector('input[type="search"]');
    if (replacement) {
      replacement.focus();
      replacement.setSelectionRange(position, position);
    }
  }

  /** When the item's bug reference entered the code, and where it is now. */
  function addedCell(item) {
    if (!item.added) return h('td', { class: 'muted' }, '—');
    return h(
      'td',
      { class: 'nowrap', title: item.added.commit ? `First added in commit ${item.added.commit}` : 'Not committed yet' },
      item.added.date,
      h('div', { class: 'muted' }, ticket(item.added.id), ` · ${fileName(item.added.file)}:${item.added.line}`),
    );
  }

  function planTable(items) {
    return table(
      ['Priority', 'Kind', 'Item', 'Detail', 'Reference added'],
      items.map((item) =>
        h(
          'tr',
          null,
          h('td', null, badge(item.priority, item.priority.toLowerCase())),
          h('td', { class: 'nowrap' }, PLAN_LABELS[item.kind] || item.kind),
          h('td', null, h('div', { class: 'title' }, item.title), item.file ? h('div', { class: 'muted' }, item.file) : null),
          h('td', null, item.detail, item.bugs.length && item.kind !== 'bug' ? h('div', { class: 'muted' }, 'Bugs: ', tickets(item.bugs)) : null),
          addedCell(item),
        ),
      ),
      'Nothing to plan: no failing tests, gaps, skipped checks, or open bugs.',
    );
  }

  /** The plan grouping: the browser's last choice, else config.json `planGroupBy` (by file unless set to item). */
  const planGroupBy = () => state.planGroupBy || state.model.config.planGroupBy || 'file';

  /** One row per spec file; a row opens the file's items. */
  function planFileTable(groups) {
    return table(
      ['Priority', 'Spec file', 'Work', 'Oldest reference'],
      groups.flatMap((group) => {
        const { open, rowProps, button } = expandable(`plan:${group.key}`);
        const row = h(
          'tr',
          rowProps,
          h('td', null, badge(group.priority, group.priority.toLowerCase())),
          h('td', null, button(h('span', { class: 'title' }, group.file ? fileName(group.file) : group.label)), group.file ? h('div', { class: 'muted' }, group.file) : null),
          h(
            'td',
            null,
            Object.entries(group.counts).map(([kind, count]) => badge(planCount(kind, count), PLAN_KIND_TONES[kind] || 'muted')),
          ),
          addedCell(group),
        );
        if (!open) return [row];
        return [row, h('tr', { class: 'detail' }, h('td', { colspan: '4' }, planTable(group.items)))];
      }),
      'Nothing to plan: no failing tests, gaps, skipped checks, or open bugs.',
    );
  }

  // -------------------------------------------------------------------------
  // Data access and actions
  // -------------------------------------------------------------------------

  const scope = () => state.model.ci.scopes[state.scope] || state.model.ci.scopes.all;
  // The configured default environment's scope: the plan, tab counts and local verdicts are built from it.
  const primaryScope = () => state.model.ci.scopes[state.model.ci.primaryScope] || state.model.ci.scopes.all;
  const envLabel = (env) => (env === state.model.ci.defaultEnv ? `${env} (default)` : env);
  // Built in the CI job that ran the tests: the "local" results are that CI run's.
  const localLabel = () => (state.model.local.ciRun ? 'This CI run' : 'Local runs');
  const runStats = (run) => (run.stats ? `${run.stats.passed ?? '?'} passed, ${run.stats.failed ?? '?'} failed` : 'no counts');
  const runLabel = (run) => `${fmtDate(run.startedAt)} · ${run.branch || '?'}@${run.commit || '?'}${when(run.env, ' · ' + run.env)} · ${runStats(run)}`;
  const localScreenshots = (key) => state.model.local.failures.find((failure) => failure.key === key)?.screenshots || [];

  async function api(path, body) {
    const response = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || response.statusText);
    return data;
  }

  async function run(label, work) {
    state.busy = true;
    state.notice = { kind: 'info', text: `${label}…` };
    render();
    try {
      const result = await work();
      state.notice = result?.message ? { kind: 'success', text: result.message } : null;
    } catch (error) {
      state.notice = { kind: 'error', text: error.message };
    } finally {
      state.busy = false;
      render();
    }
  }

  function applyResult(data) {
    state.model = data.model || data;
    state.localModel = state.model;
    state.multiModel = null;
    state.selectedTests.clear();
    state.selectedSuppressions.clear();
    state.selectedRuns.clear();
    return data;
  }

  const refresh = () => {
    if (isMultiView()) {
      return run('Fetching project models', async () => {
        state.multiModel = await api('/api/multi?refresh=1');
        return { message: 'All project models refreshed.' };
      });
    }
    return run('Fetching CI history from origin', async () => applyResult(await api('/api/refresh', {})) && { message: 'CI history refreshed.' });
  };
  const post = (label, path, body) => run(label, async () => applyResult(await api(path, body)));
  const modelPath = () => (state.localRunId ? `/api/model?localRun=${encodeURIComponent(state.localRunId)}` : '/api/model');

  /** Show another saved local run; null shows the newest. */
  function showLocalRun(id) {
    state.localRunId = id;
    return run('Loading the local run', async () => {
      state.model = await api(modelPath());
    });
  }

  function savedRunBadge(entry) {
    if (!entry.stats) return badge('no counts', 'muted');
    return badge(runStats(entry), entry.stats.failed ? 'bad' : 'good');
  }

  /** A saved local run's Show button, or a badge on the one shown; the newest run is shown by default. */
  function showRunCell(local, entry) {
    if (entry.id === local.run?.id) return badge('Shown', 'muted');
    const id = entry.id === local.runs[0].id ? null : entry.id;
    return h('button', { type: 'button', disabled: state.busy, onclick: () => showLocalRun(id) }, 'Show');
  }

  function failureReferences(failure) {
    if (!failure.refs.length && !failure.bugs.length) return null;
    return h('p', null, when(failure.refs.length, 'Refs: ' + failure.refs.join(', ') + ' '), failure.bugs.length ? ['Bugs: ', tickets(failure.bugs)] : null);
  }

  /** `Known failure: suppressed since … until … (reason).` for a test its spec suppresses. */
  function knownFailureNote(suppressed) {
    if (!suppressed) return null;
    return h('p', { class: 'muted' }, `Known failure: suppressed since ${suppressed.since}${when(suppressed.until, ' until ' + suppressed.until)}${when(suppressed.reason, ' (' + suppressed.reason + ')')}.`);
  }

  function deleteLocalRuns(ids) {
    if (ids.length === 0) return null;
    if (!window.confirm(`Delete ${ids.length} saved local run(s) with their reports and screenshots?`)) return null;
    if (ids.includes(state.localRunId)) state.localRunId = null;
    state.selectedLocalRuns.clear();
    return post('Deleting saved runs', '/api/local-runs/remove', { ids });
  }

  // -------------------------------------------------------------------------
  // Shared parts
  // -------------------------------------------------------------------------

  function scopeSelect() {
    const envs = state.model.ci.envs;
    if (envs.length < 2) return null;
    return select(state.scope, [['all', 'All environments'], ...envs.map((env) => [env, envLabel(env)])], (value) => ((state.scope = value), render()), 'Environment');
  }

  /**
   * Inline form for a ticket (or bug ids), a reason and, optionally, a required expiry in days.
   * @param {{ ticketLabel: string, ticketPlaceholder: string, ticketRequired: boolean, submitLabel: string, reasonPlaceholder: string, withDays: boolean, onSubmit: Function }} options
   */
  function ticketForm({ ticketLabel, ticketPlaceholder, ticketRequired, submitLabel, reasonPlaceholder, withDays, onSubmit }) {
    const ticket = h('input', { type: 'text', required: ticketRequired, maxlength: '200', placeholder: ticketPlaceholder, 'data-key': `form:${submitLabel}:ticket` });
    const reason = h('input', { type: 'text', maxlength: '500', placeholder: reasonPlaceholder });
    const days = withDays ? h('input', { type: 'number', min: '1', max: '365', value: '30', required: true }) : null;
    return h(
      'form',
      {
        class: 'action-form',
        onsubmit: (event) => {
          event.preventDefault();
          onSubmit({ ticket: ticket.value, reason: reason.value, days: days ? days.value : undefined });
        },
      },
      h('label', { class: 'field' }, h('span', null, ticketLabel), ticket),
      h('label', { class: 'field grow' }, h('span', null, 'Reason (optional)'), reason),
      days ? h('label', { class: 'field' }, h('span', null, 'Expires in days (1–365)'), days) : null,
      h('button', { type: 'submit', class: 'primary', disabled: state.busy }, submitLabel),
    );
  }

  function kpi(label, value, sub, tone, onClick) {
    return h(
      onClick ? 'button' : 'div',
      { class: `kpi ${when(tone, 'kpi-' + tone)}`, onclick: onClick, type: onClick ? 'button' : null },
      h('span', { class: 'kpi-label' }, label),
      h('strong', null, value),
      sub ? h('span', { class: 'kpi-sub' }, sub) : null,
    );
  }

  function goTo(tab) {
    location.hash = tab;
  }

  /** Disagreements between the bug log and the specs; `npm run check:references` fails CI on the same list. */
  function referenceProblemsSection() {
    const problems = state.model.referenceProblems || [];
    if (problems.length === 0) return null;
    return h(
      'section',
      { class: 'panel panel-alert', 'aria-labelledby': 'reference-problems' },
      h('h2', { id: 'reference-problems' }, `Bug reference problems (${problems.length})`),
      h('p', { class: 'muted' }, 'The bug log and the specs disagree. npm run check:references fails on these in CI; they are shown here in case that check was skipped.'),
      h(
        'ul',
        null,
        problems.map((problem) => h('li', null, problem.message)),
      ),
    );
  }

  // -------------------------------------------------------------------------
  // Overview
  // -------------------------------------------------------------------------

  /** Environments side by side; a row selects that environment for the whole dashboard. */
  function environmentsSection() {
    const rows = state.model.ci.environments;
    if (rows.length === 0) return null;
    const pctText = (value) => (value === null || Number.isNaN(value) ? '—' : `${value.toFixed(2)}%`);
    const envBadges = (row) => {
      const badges = [row.isDefault && badge('Default', 'muted'), row.cleanest && badge('Cleanest', 'good')].filter(Boolean);
      return badges.length ? h('div', null, badges) : null;
    };
    const lastRunCell = (lastRun) => {
      if (!lastRun) return '—';
      const outcome = lastRun.failed ? lastRun.failed + ' failed spec(s)' : 'passed';
      return [fmtDate(lastRun.timestamp), h('div', { class: 'muted' }, `${lastRun.branch} · ${outcome}`)];
    };
    const comparison = table(
      ['Environment', 'Runs', `Pass rate, ${state.model.ci.mainBranch}`, 'Pass rate, all', 'Flaky result rate', 'Failing tests', 'Need action', 'Passed on retry', 'Latest run'],
      rows.map((row) =>
        h(
          'tr',
          {
            class: `${rows.length > 1 ? 'clickable' : ''} ${state.scope === row.env ? 'open' : ''}`,
            onclick: rows.length > 1 ? () => ((state.scope = state.scope === row.env ? 'all' : row.env), render()) : null,
          },
          h('td', null, h('strong', null, row.env), envBadges(row)),
          h('td', { class: 'num' }, row.runs, h('div', { class: 'muted' }, `${row.mainRuns} on ${state.model.ci.mainBranch}`)),
          h('td', { class: 'num' }, pctText(row.passRateMain)),
          h('td', { class: 'num' }, pctText(row.passRateAll)),
          h('td', { class: 'num' }, pctText(row.flakyResultRate)),
          h('td', { class: 'num' }, row.failingTests),
          h('td', { class: 'num' }, row.actionable ? h('span', { class: 'ko' }, row.actionable) : 0),
          h('td', { class: 'num' }, row.passedOnRetry),
          h('td', { class: 'nowrap' }, lastRunCell(row.lastRun)),
        ),
      ),
      'No CI runs recorded yet.',
    );
    const { defaultEnv, defaultEnvMissing } = state.model.ci;
    const leads = when(
      defaultEnv && !defaultEnvMissing,
      `The dashboard leads with the default environment, ${defaultEnv}: the work plan and the verdicts on local failures use its results, since other environments may be unstable while the product is developed. `,
    );
    const intro =
      rows.length > 1
        ? `Each environment on its own. ${leads}The cleanest has the highest pass rate over at least 3 runs. A test failing in only one environment points at that environment, its data or its configuration. Click a row to filter the dashboard to it.`
        : `Only ${rows[0].env} has CI runs so far. Run the workflow with another target environment to compare them here.`;
    return section('Environments', intro, comparison);
  }

  const inScope = (ciRun) => state.scope === 'all' || String(ciRun.env).toLowerCase() === state.scope;

  /** Pass rates, flakiness, tests that need action, and suppressions, for the selected environment. */
  function healthCards(model, current) {
    const stats = current.stats.main || current.stats.all;
    const actionable = current.tests.filter((test) => test.actionable).length;
    const review = current.suppressions.filter((rule) => !SUPPRESSION_OK.has(rule.status)).length;
    const { all } = current.stats;
    return [
      kpi(
        current.stats.main ? `Pass rate, ${model.ci.mainBranch}` : 'Pass rate',
        stats ? `${stats.averagePassRate}%` : '—',
        `spec files passing per run, ${current.stats.main ? current.mainRuns : current.totalRuns} runs`,
        stats && Number(stats.averagePassRate) < 95 ? 'bad' : 'good',
      ),
      kpi('Pass rate, all branches', `${all.averagePassRate}%`, `${current.totalRuns} runs${when(current.excludedRuns, ', ' + current.excludedRuns + ' excluded')}`),
      kpi('Flaky rate (excl. suppressed)', `${stats.flakyResultRate}%`, `incl. suppressed: ${stats.flakyResultRateAll}%`, Number(stats.flakyResultRate) > 0 ? 'warn' : 'good'),
      kpi('Need action', actionable, 'regressions or >25% fail rate (fix or skip)', actionable ? 'bad' : 'good', () => ((state.flaky.status = 'actionable'), goTo('flaky'))),
      kpi('Total suppressions', current.suppressions.length, `${current.suppressions.length - review} active, ${review} to review`, review ? 'warn' : 'good', () => goTo('flaky')),
    ];
  }

  /** The latest CI run of the selected environment: its failures, and those never seen on the main branch. */
  function latestRunCards(model) {
    const lastRun = model.ci.runs.find(inScope);
    if (!lastRun) return [kpi('Latest CI run', '—', 'no CI history', 'good', () => goTo('runs')), kpi('New failures, latest CI run', '—', 'no CI history', 'good', () => goTo('runs'))];
    const outage = when(lastRun.outage, '; probable outage');
    return [
      kpi('Latest CI run', `${lastRun.stats.failed || 0} failed`, `${fmtDate(lastRun.timestamp)} · ${lastRun.branch}`, lastRun.stats.failed ? 'bad' : 'good', () => goTo('runs')),
      kpi('New failures, latest CI run', lastRun.newFailures, `never failed on ${model.ci.mainBranch} before${outage}`, lastRun.newFailures ? 'bad' : 'good', () => {
        state.expanded.add(`run:${lastRun.runId}`);
        goTo('runs');
      }),
    ];
  }

  function slowerSpecsSub(current) {
    if (current.durations.some((entry) => entry.median !== null)) return 'latest run vs the median before it';
    return current.durations.length ? 'needs a second CI run with spec durations' : 'CI runs record spec durations from this release on';
  }

  /** Retries (only when some run recorded one, since retries are off) and spec durations. */
  function timingCards(current) {
    const passedOnRetry = current.retried.filter((test) => test.passedOnRetry > 0).length;
    const slower = current.durations.filter((entry) => entry.slower).length;
    const compared = current.durations.some((entry) => entry.median !== null);
    const retryTone = passedOnRetry ? 'warn' : null;
    return [
      current.retried.length ? kpi('Passed only on a retry', passedOnRetry, `tests, in ${current.retriesRecorded} runs that record retries`, retryTone, () => goTo('flaky')) : null,
      kpi('Slower specs', compared ? slower : 'Not yet', slowerSpecsSub(current), slower ? 'warn' : null, () => goTo('runs')),
    ];
  }

  function localCardLabel(local) {
    if (local.ciRun) return 'This CI run';
    return state.localRunId ? 'Local run shown' : 'Latest local run';
  }

  /** The local run shown, path coverage, and open bugs. */
  function workCards(model) {
    const { local } = model;
    const lowestCoverage = model.coverage.length ? Math.min(...model.coverage.map((result) => result.summary.coveragePercent)) : null;
    const loggedOpen = model.bugs.filter((bug) => /^(open|in progress|reopened|new)$/i.test(bug.status || '')).length;
    const trackerOpen = (model.trackerBugs || []).length;
    const localTone = local.available && local.coverage.failed ? 'bad' : null;
    const localCard = local.available
      ? kpi(localCardLabel(local), `${local.coverage.failed} failed`, `${local.coverage.passed}/${local.coverage.checks} passed`, localTone, () => goTo('local'))
      : kpi(localCardLabel(local), '—', 'no local reports', null, () => goTo('local'));
    const coverageTone = lowestCoverage !== null && lowestCoverage < 80 ? 'warn' : 'good';
    const coverageCard = kpi('Path coverage', lowestCoverage === null ? '—' : `${lowestCoverage}%`, 'lowest of the test types', coverageTone, () => goTo('coverage'));
    return [localCard, coverageCard, kpi('Open bugs', trackerOpen + loggedOpen, `${trackerOpen} tracker tickets, ${loggedOpen} in the bug log`, null, () => goTo('bugs'))];
  }

  const ciRunFailCount = (ciRun) => Math.max(Number(ciRun.stats?.failed || 0), (ciRun.failures || []).length);

  function runKind(ciRun) {
    if (ciRun.suppression) return 'excluded';
    return ciRunFailCount(ciRun) > 0 ? 'fail' : 'pass';
  }

  /** One square per CI run of the selected environment, oldest on the left. */
  function runStrip(runsShown) {
    return h(
      'div',
      { class: 'run-strip' },
      runsShown.map((ciRun) => {
        const excluded = when(ciRun.suppression, ', excluded from statistics');
        const text = `${fmtDate(ciRun.timestamp)} · ${ciRun.branch} · ${ciRun.commit}: ${ciRun.stats.passed ?? '?'} passed, ${ciRun.stats.failed ?? '?'} failed${excluded}`;
        return h('button', {
          type: 'button',
          class: `run-cell run-${runKind(ciRun)}`,
          title: text,
          'aria-label': `CI run ${text}`,
          onclick: () => {
            state.expanded.add(`run:${ciRun.runId}`);
            goTo('runs');
          },
        });
      }),
    );
  }

  /** The most urgent plan items, or spec files when the plan is grouped by file. */
  function nextUpSection(model) {
    const byFile = planGroupBy() === 'file';
    const top = byFile ? model.planByFile.slice(0, 5) : model.plan.slice(0, 6);
    const total = byFile ? model.planByFile.length : model.plan.length;
    const unit = byFile ? 'files' : 'items';
    return section(
      'Next up',
      byFile ? 'The spec files that need the most urgent work.' : 'The most urgent items from the work plan.',
      byFile ? planFileTable(top) : planTable(top),
      total > top.length ? h('button', { type: 'button', class: 'link-button', onclick: () => goTo('plan') }, `See all ${total} ${unit} in Planning`) : null,
    );
  }

  function renderOverview() {
    const model = state.model;
    const current = scope();
    const cards = h('div', { class: 'kpis' }, healthCards(model, current), latestRunCards(model), timingCards(current), workCards(model));
    const runsShown = model.ci.runs.filter(inScope).slice(0, 60).toReversed();
    const noRuns = h('p', { class: 'empty' }, model.ledger.error ? model.ledger.error.message : 'No CI runs recorded yet.');
    return [
      referenceProblemsSection(),
      h('div', { class: 'toolbar' }, scopeSelect()),
      cards,
      environmentsSection(),
      section('CI history', `Each square is a CI run, oldest on the left: green passed, red had failures, grey is excluded from statistics. ${runsShown.length} of ${model.ci.runs.length} runs.`, runsShown.length ? runStrip(runsShown) : noRuns),
      nextUpSection(model),
    ];
  }

  // -------------------------------------------------------------------------
  // Flaky tests
  // -------------------------------------------------------------------------

  function testMatches(test) {
    const filter = state.flaky;
    if (filter.cls !== 'all' && test.classification !== filter.cls) return false;
    if (filter.status === 'open' && test.suppressedBy) return false;
    if (filter.status === 'actionable' && !test.actionable) return false;
    if (filter.status === 'suppressed' && !test.suppressedBy) return false;
    const text = filter.text.trim().toLowerCase();
    return !text || [test.it, test.file, ...test.context, ...test.errors].some((value) => String(value).toLowerCase().includes(text));
  }

  function testBadges(test) {
    return [
      test.actionable && badge('Needs action', 'bad'),
      test.overCap && badge('Over 25% — fix or skip', 'bad'),
      test.isNew && badge('New', 'warn'),
      test.passedOnRetry && badge(`Passed on retry ×${test.passedOnRetry}`, 'warn'),
      test.envOnly && badge(`Only in ${test.envOnly}`, 'warn'),
      test.streak >= 2 && badge(`${test.streak} in a row`, 'bad'),
      test.suppressedBy && badge(`Suppressed ${test.suppressedBy.ticket}`, 'muted'),
    ];
  }

  /** The row's checkbox on the live page; a suppressed test, or one over the 25% cap, cannot be picked to suppress. */
  function testSelectCell(test) {
    if (!canEdit()) return null;
    const pickable = !test.suppressedBy && !test.overCap;
    return h('td', { class: 'select' }, pickable ? checkbox(state.selectedTests.has(test.key), (on) => toggle(state.selectedTests, test.key, on), `Select ${test.it}`, `select:${test.key}`) : null);
  }

  /** The expanded detail of a failing test: where it is, its suppression, and its distinct errors. */
  function testDetailRow(test) {
    const by = test.suppressedBy;
    const suppression = by && h('p', null, h('strong', null, 'Suppressed: '), tickets(by.ticket.split(', ')), when(by.reason, ' — ' + by.reason) + when(by.expiresAt, ' (expires ' + by.expiresAt + ')'));
    const byEnv = test.byEnv?.length > 1 && h('p', null, h('strong', null, 'By environment: '), test.byEnv.map((entry) => `${entry.env} ${entry.count}/${entry.runs}`).join(' · '));
    return h(
      'tr',
      { class: 'detail' },
      h(
        'td',
        { colspan: canEdit() ? '7' : '6' },
        h('p', null, h('strong', null, 'File: '), test.file),
        h('p', null, h('strong', null, 'Context: '), test.context.join(' › ')),
        byEnv,
        suppression,
        test.passedOnRetry ? h('p', null, h('strong', null, 'Also passed only on a retry: '), `${test.passedOnRetry} run(s)`) : null,
        h('p', null, h('strong', null, `Distinct errors (${test.errors.length}):`)),
        test.errors.map((error) => h('pre', { class: 'error' }, error)),
      ),
    );
  }

  function testRow(test, total) {
    const { open, rowProps, button } = expandable(`test:${test.key}`);
    const where = h('div', { class: 'muted' }, test.lastBranch, ' · ', test.lastEnv || '—', ' · ', link(test.lastCommitUrl, test.lastCommit || '—'), ' · ', link(test.lastBuildUrl, test.lastBuild ? 'build' : '—'));
    const row = h(
      'tr',
      rowProps,
      testSelectCell(test),
      h('td', null, button(h('span', { class: 'title' }, test.it)), h('div', { class: 'muted' }, `${fileName(test.file)} › ${test.context.join(' › ')}`)),
      h('td', null, badge(CLASS_LABELS[test.classification], test.classification)),
      h('td', { class: 'num' }, pct(test.rate), h('div', { class: 'muted' }, `${test.count}/${total}`)),
      h('td', null, timeline(test.timeline)),
      h('td', null, fmtDay(test.lastFailed), where),
      h('td', null, testBadges(test)),
    );
    return open ? [row, testDetailRow(test)] : [row];
  }

  const suppressionKey = (rule) => `${rule.file}::${rule.context}::${rule.it}`;

  function suppressionRows(current) {
    return current.suppressions.map((rule) => {
      const id = suppressionKey(rule);
      return h(
        'tr',
        null,
        canEdit()
          ? h(
              'td',
              { class: 'select' },
              checkbox(state.selectedSuppressions.has(id), (on) => toggle(state.selectedSuppressions, id, on), `Select suppression ${rule.it}`, `select:suppression:${id}`),
            )
          : null,
        h('td', null, h('div', { class: 'title' }, rule.it), h('div', { class: 'muted' }, rule.file)),
        h('td', null, tickets(rule.bugs || [rule.ticket]), rule.reason ? h('div', { class: 'muted' }, rule.reason) : null),
        h('td', { class: 'nowrap' }, rule.suppressedAt || '—'),
        h('td', { class: 'nowrap' }, rule.expiresAt || 'missing'),
        h('td', { class: 'nowrap' }, fmtDay(rule.lastFailed)),
        h('td', null, badge(SUPPRESSION_LABELS[rule.status] || rule.status, SUPPRESSION_TONES[rule.status])),
      );
    });
  }

  function suppressionActions(current) {
    if (!canEdit() || state.selectedSuppressions.size === 0) return null;
    const entries = current.suppressions.filter((rule) => state.selectedSuppressions.has(suppressionKey(rule))).map((rule) => ({ file: rule.file, context: rule.context, it: rule.it }));
    const days = h('input', { type: 'number', min: '1', max: '365', value: '30', 'aria-label': 'Days from today' });
    return h(
      'div',
      { class: 'action-bar' },
      h('span', null, `${entries.length} selected`),
      h('button', { type: 'button', class: 'danger', disabled: state.busy, onclick: () => post('Removing suppressions', '/api/suppressions/remove', { entries }) }, 'Remove'),
      h('span', { class: 'muted' }, 'or set expiry to'),
      days,
      h('span', { class: 'muted' }, 'days from today'),
      h('button', { type: 'button', disabled: state.busy, onclick: () => post('Extending suppressions', '/api/suppressions/extend', { entries, days: days.value }) }, 'Extend'),
    );
  }

  function excludedRunRows() {
    return state.model.ci.excludedRuns.map((rule) =>
      h(
        'tr',
        null,
        h('td', null, rule.commit),
        h('td', null, rule.runDate || '—', h('div', { class: 'muted' }, [rule.branch, rule.env].filter(Boolean).join(' · '))),
        h('td', null, link(rule.buildUrl, rule.buildId || '—')),
        h('td', null, ticket(rule.ticket), h('div', { class: 'muted' }, rule.reason)),
        h('td', null, rule.excludedAt || '—'),
        canEdit() ? h('td', null, h('button', { type: 'button', disabled: state.busy, onclick: () => post('Restoring run', '/api/excluded-runs/remove', { commits: [rule.commit] }) }, 'Restore')) : null,
      ),
    );
  }

  function retriedRows(current) {
    return current.retried.map((test) =>
      h(
        'tr',
        null,
        h('td', null, h('div', { class: 'title' }, test.it), h('div', { class: 'muted' }, `${fileName(test.file)} › ${test.context.join(' › ')}`)),
        h('td', { class: 'num' }, test.passedOnRetry),
        h('td', { class: 'num' }, test.failedAllAttempts),
        h('td', { class: 'num' }, test.maxAttempts),
        h('td', null, timeline(test.timeline)),
        h('td', { class: 'nowrap' }, fmtDay(test.lastSeen), h('div', { class: 'muted' }, test.lastBranch)),
        h('td', null, test.suppressed ? badge('Suppressed', 'muted') : null),
      ),
    );
  }

  function errorGroupRows(current) {
    return current.errorGroups.map((group) => {
      const { open, rowProps, button } = expandable(`group:${group.signature}`);
      const row = h(
        'tr',
        rowProps,
        h('td', null, button(h('code', { class: 'signature' }, group.signature))),
        h('td', { class: 'num' }, group.failures),
        h('td', { class: 'num' }, group.tests),
        h('td', { class: 'num' }, group.specs),
        h('td', { class: 'num' }, group.runs),
        h('td', { class: 'nowrap' }, fmtDay(group.lastSeen), group.suppressed === group.failures ? h('div', null, badge('all suppressed', 'muted')) : null),
      );
      if (!open) return [row];
      return [
        row,
        h(
          'tr',
          { class: 'detail' },
          h(
            'td',
            { colspan: '6' },
            h('p', null, h('strong', null, `Tests (${group.tests}${when(group.tests > group.titles.length, ', first ' + group.titles.length)}):`)),
            h(
              'ul',
              null,
              group.titles.map((title) => h('li', null, title)),
            ),
            h('p', null, h('strong', null, 'Latest error:')),
            h('pre', { class: 'error' }, group.sample || 'No error message recorded.'),
          ),
        ),
      ];
    });
  }

  function renderFlaky() {
    const current = scope();
    const tests = current.tests.filter(testMatches);
    const selected = [...state.selectedTests].filter((key) => current.tests.some((test) => test.key === key && !test.suppressedBy && !test.overCap));
    const toolbar = h(
      'div',
      { class: 'toolbar' },
      h(
        'label',
        { class: 'field grow' },
        h('span', null, 'Search'),
        h('input', { type: 'search', value: state.flaky.text, placeholder: 'Title, file, context or error', oninput: (event) => ((state.flaky.text = event.target.value), renderKeepingFocus(event.target)) }),
      ),
      select(
        state.flaky.status,
        [
          ['open', 'Not suppressed'],
          ['actionable', 'Needs action'],
          ['suppressed', 'Suppressed'],
          ['all', 'All'],
        ],
        (value) => ((state.flaky.status = value), render()),
        'Status',
      ),
      select(
        state.flaky.cls,
        [
          ['all', 'All classes'],
          ['flaky', 'Flaky (10–79%)'],
          ['consistent', 'Consistent (≥80%)'],
          ['rare', 'Rare (<10%)'],
        ],
        (value) => ((state.flaky.cls = value), render()),
        'Class',
      ),
      scopeSelect(),
    );
    const actions =
      canEdit() && selected.length
        ? h(
            'div',
            { class: 'action-bar' },
            h('span', null, `${selected.length} selected — suppress them in their specs, under the bug that makes them fail:`),
            ticketForm({
              ticketLabel: 'Bugs',
              ticketPlaceholder: "Ticket URL or BUG-CART-001 (empty: the test's own req bugs)",
              ticketRequired: false,
              submitLabel: 'Suppress',
              reasonPlaceholder: 'Empty: the bug description says it',
              withDays: true,
              onSubmit: (form) => post('Suppressing', '/api/suppressions', { keys: selected, bugs: form.ticket, reason: form.reason, days: form.days, env: state.scope }),
            }),
          )
        : null;
    const headers = [canEdit() ? hiddenLabel('Select') : null, 'Test', 'Class', 'Fail rate', `Last ${TIMELINE_RUNS} runs`, 'Last failed', 'Status'].filter((header) => header !== null);
    return [
      toolbar,
      section(
        `Failing tests (${tests.length} of ${current.tests.length})`,
        `Every test that failed in the ${current.totalRuns} analysed CI runs. The ledger keeps the first failure of each spec file per run. Click a row for its errors.${canEdit() ? ' Select rows to suppress them; a test failing in more than 25% of these runs cannot be suppressed.' : ''}`,
        actions,
        table(
          headers,
          tests.flatMap((test) => testRow(test, current.totalRuns)),
          'No failing tests match the filters.',
        ),
      ),
      // Retries are off; the section appears only if some run recorded a retry, for example after they are switched on.
      current.retried.length
        ? section(
            `Passed only on a retry (${current.retried.length})`,
            `Tests that needed more than one attempt in the ${current.retriesRecorded} analysed runs that record retries. A pass on a retry is the clearest flaky signal; it never shows as a failure above.`,
            table(['Test', 'Passed on retry', 'Failed every attempt', 'Most attempts', `Last ${TIMELINE_RUNS} runs`, 'Last seen', 'Status'], retriedRows(current), 'No test needed a retry.'),
          )
        : null,
      section(
        `Error groups (${current.errorGroups.length})`,
        'Every recorded failure grouped by its error, with numbers, ids and URLs masked. One error across many tests or spec files usually means a shared cause: an environment outage, test data, or a common component. Click a group for its tests.',
        table(['Error', 'Failures', 'Tests', 'Spec files', 'Runs', 'Last seen'], errorGroupRows(current), 'No failures recorded.'),
      ),
      section(
        `Test suppressions (${current.suppressions.length})`,
        `A suppression keeps a known, triaged failure out of the flaky rate (excl. suppressed) until it fails again after its end date, which is required. It is written in the test's spec as req({ suppressed }), next to the bug it points at, so review and commit the spec after a change. A test failing in more than 25% of runs cannot be suppressed and stays in Need action: fix it or skip it. Expired, lapsed, over-cap and undated ones need a decision.`,
        suppressionActions(current),
        table(
          [canEdit() ? hiddenLabel('Select') : null, 'Test', 'Bugs and reason', 'Added', 'Expires', 'Last failed', 'Status'].filter((header) => header !== null),
          suppressionRows(current),
          'No test suppressions.',
        ),
      ),
      section(
        `Excluded runs (${state.model.ci.excludedRuns.length})`,
        `Whole CI runs left out of every statistic, for example during an environment outage.${canEdit() ? ' Exclude runs from the CI runs tab.' : ''}`,
        table(
          ['Commit', 'Run', 'Build', 'Ticket and reason', 'Added', canEdit() ? hiddenLabel('Actions') : null].filter((header) => header !== null),
          excludedRunRows(),
          'No runs are excluded.',
        ),
      ),
    ];
  }

  // -------------------------------------------------------------------------
  // CI runs
  // -------------------------------------------------------------------------

  function runMatches(ciRun) {
    const filter = state.runs;
    if (filter.env !== 'all' && String(ciRun.env).toLowerCase() !== filter.env) return false;
    if (filter.branch === 'main' && !ciRun.isMain) return false;
    if (filter.branch !== 'all' && filter.branch !== 'main' && ciRun.branch !== filter.branch) return false;
    return !filter.failedOnly || ciRunFailCount(ciRun) > 0;
  }

  function runResultBadge(ciRun) {
    const failed = ciRunFailCount(ciRun);
    const retried = ciRun.retried.filter((entry) => entry.state === 'passed').length;
    const extra = [ciRun.newFailures ? badge(`${ciRun.newFailures} new`, 'bad') : null, ciRun.outage ? badge('Probable outage', 'warn') : null, retried ? badge(`${retried} passed on retry`, 'warn') : null];
    if (failed === 0) return [badge('Passed', 'good'), extra];
    if (ciRun.failures.length === 0) return [badge(`${failed} failed`, 'bad'), extra];
    const suppressed = ciRun.failures.filter((failure) => failure.suppressed).length;
    if (suppressed === ciRun.failures.length) return [badge(`${ciRun.failures.length} failed spec(s), all suppressed`, 'muted'), extra];
    return [badge(`${failed} failed spec(s)${when(suppressed, ', ' + suppressed + ' suppressed')}`, 'bad'), extra];
  }

  function runSelectCell(ciRun) {
    if (!canEdit()) return null;
    return h('td', { class: 'select' }, ciRun.suppression ? null : checkbox(state.selectedRuns.has(ciRun.commit), (on) => toggle(state.selectedRuns, ciRun.commit, on), `Select run ${ciRun.runId}`, `select:run:${ciRun.runId}`));
  }

  function outageNotice(ciRun) {
    if (!ciRun.outage) return null;
    const hint = when(canEdit() && !ciRun.suppression, ' If it was an outage, select the run and exclude it.');
    return h('p', { class: 'notice notice-warn' }, `${ciRun.outage.specs} of ${ciRun.outage.failedSpecs} failed spec files share one error, which usually means an environment problem rather than separate failures: ${ciRun.outage.signature}.${hint}`);
  }

  /** Whether the run's failures are new to the main branch, and the last clean main run before it. */
  function noveltyNote(ciRun, mainBranch) {
    if (!ciRun.failures.length) return null;
    const novelty = ciRun.newFailures ? `${ciRun.newFailures} of ${ciRun.failures.length} failure(s) are new: the test never failed on ${mainBranch} before this run.` : `Every failure here had failed on ${mainBranch} before.`;
    const baseline = ciRun.baseline ? ` Last ${mainBranch} run with no failures before it: ${fmtDate(ciRun.baseline.timestamp)} (${ciRun.baseline.commit}).` : ` No earlier ${mainBranch} run without failures.`;
    return h('p', { class: 'muted' }, novelty, baseline);
  }

  function retriedList(ciRun) {
    if (!ciRun.retried.length) return null;
    const outcome = (entry) => (entry.state === 'passed' ? 'passed on a retry' : 'failed every attempt');
    return h(
      'details',
      null,
      h('summary', null, `Needed a retry (${ciRun.retried.length})`),
      h(
        'ul',
        null,
        ciRun.retried.map((entry) => h('li', null, `${entry.it} — ${fileName(entry.file)}: ${entry.attempts} attempts, ${outcome(entry)}`)),
      ),
    );
  }

  function runFailures(ciRun) {
    if (!ciRun.failures.length) return h('p', { class: 'muted' }, 'No failures recorded in this run.');
    return ciRun.failures.map((failure) =>
      h(
        'div',
        { class: 'failure' },
        h('div', { class: 'title' }, failure.it, failure.isNew ? badge('new', 'bad') : null, failure.suppressed ? badge('suppressed', 'muted') : null),
        h('div', { class: 'muted' }, `${failure.file} › ${failure.context.join(' › ')} · ${fmtDuration(failure.duration)}`),
        h('pre', { class: 'error' }, failure.error || 'No error message recorded.'),
        failure.screenshotsOf ? h('div', { class: 'shots' }, localScreenshots(failure.screenshotsOf).map(screenshot)) : null,
      ),
    );
  }

  function runDetailRow(ciRun) {
    const excluded = ciRun.suppression ? h('p', null, 'Excluded from statistics: ', ticket(ciRun.suppression.ticket), ` — ${ciRun.suppression.reason}`) : null;
    const context = [outageNotice(ciRun), noveltyNote(ciRun, state.model.ci.mainBranch), retriedList(ciRun)];
    return h('tr', { class: 'detail' }, h('td', { colspan: canEdit() ? '9' : '8' }, excluded, context, runFailures(ciRun)));
  }

  function runRows(ciRun) {
    const { open, rowProps, button } = expandable(`run:${ciRun.runId}`, { class: ciRun.suppression ? 'excluded' : '' });
    const stats = ciRun.stats;
    const row = h(
      'tr',
      rowProps,
      runSelectCell(ciRun),
      h('td', null, button(fmtDate(ciRun.timestamp)), ciRun.current ? h('div', null, badge('This build', 'muted')) : null),
      h('td', null, ciRun.branch || state.model.ci.mainBranch),
      h('td', null, link(ciRun.commitUrl, ciRun.commit || '—')),
      h('td', null, ciRun.env || '—'),
      h('td', null, link(ciRun.buildUrl, ciRun.buildId || '—')),
      h('td', { class: 'num' }, h('span', { class: 'ok' }, stats.passed ?? '?'), ' / ', h('span', { class: stats.failed ? 'ko' : '' }, stats.failed ?? '?'), ' / ', stats.pending ?? 0),
      h('td', { class: 'num' }, fmtDuration(stats.duration)),
      h('td', null, ciRun.suppression ? badge(`Excluded ${ciRun.suppression.ticket}`, 'muted') : runResultBadge(ciRun)),
    );
    return open ? [row, runDetailRow(ciRun)] : [row];
  }

  /** Bars of the recent durations of one spec, scaled to its slowest. */
  function durationBars(values) {
    const max = Math.max(...values, 1);
    return h(
      'span',
      { class: 'spark', title: values.map(fmtDuration).join(' → ') },
      values.map((value) => h('i', { style: `height:${Math.max(8, Math.round((value / max) * 100))}%` })),
    );
  }

  /** The latest duration against the median before it: `+40%`, `-5%`, or a dash with no median. */
  function durationChange(entry) {
    if (!entry.median) return '—';
    const sign = entry.latest >= entry.median ? '+' : '';
    return `${sign}${Math.round(((entry.latest - entry.median) / entry.median) * 100)}%`;
  }

  function durationRows(durations) {
    return durations.map((entry) =>
      h(
        'tr',
        null,
        h('td', null, entry.file),
        h('td', { class: 'num' }, fmtDuration(entry.latest)),
        h('td', { class: 'num' }, entry.median === null ? '—' : fmtDuration(entry.median)),
        h('td', { class: 'num' }, durationChange(entry)),
        h('td', null, durationBars(entry.recent)),
        h('td', null, entry.slower ? badge('Slower', 'warn') : null),
      ),
    );
  }

  function renderRuns() {
    const model = state.model;
    const runs = model.ci.runs.filter(runMatches);
    const toolbar = h(
      'div',
      { class: 'toolbar' },
      select(state.runs.env, [['all', 'All environments'], ...model.ci.envs.map((env) => [env, env])], (value) => ((state.runs.env = value), render()), 'Environment'),
      select(
        state.runs.branch,
        [['all', 'All branches'], ['main', `${model.ci.mainBranch} only`], ...model.ci.branches.filter((branch) => branch !== model.ci.mainBranch).map((branch) => [branch, branch])],
        (value) => ((state.runs.branch = value), render()),
        'Branch',
      ),
      h(
        'label',
        { class: 'field inline' },
        checkbox(state.runs.failedOnly, (on) => ((state.runs.failedOnly = on), render()), 'Only runs with failures'),
        h('span', null, 'Only runs with failures'),
      ),
    );
    const selected = [...state.selectedRuns];
    const actions =
      canEdit() && selected.length
        ? h(
            'div',
            { class: 'action-bar' },
            h('span', null, `${selected.length} commit(s) selected — exclude their runs from every statistic:`),
            ticketForm({
              ticketLabel: 'Ticket',
              ticketPlaceholder: 'OPS-42',
              ticketRequired: true,
              submitLabel: 'Exclude',
              reasonPlaceholder: 'CI environment outage — run not representative',
              withDays: false,
              onSubmit: (form) => post('Excluding runs', '/api/excluded-runs', { commits: selected, ticket: form.ticket, reason: form.reason }),
            }),
          )
        : null;
    return [
      toolbar,
      section(
        `CI runs (${runs.length} of ${model.ci.runs.length})`,
        `Newest first, from origin/${model.project.resultsBranch}. Passed / failed / pending tests. Click a run for its failures.${canEdit() ? ' Select runs to exclude an outage from the statistics.' : ''}`,
        model.ledger.error ? h('p', { class: 'notice notice-warn' }, model.ledger.error.message) : null,
        actions,
        table(
          [canEdit() ? hiddenLabel('Select') : null, 'Started', 'Branch', 'Commit', 'Env', 'Build', 'Tests ✓ / ✗ / –', 'Duration', 'Result'].filter((header) => header !== null),
          runs.flatMap(runRows),
          'No runs match the filters.',
        ),
      ),
      section(
        'Spec durations',
        `Each spec file's duration in the latest run that recorded it, against the median of the runs before it. Slower means at least half as slow again and 5 s more.${state.scope === 'all' && model.ci.envs.length > 1 ? ' Pick an environment on the Overview tab to compare like with like.' : ''}`,
        table(['Spec', 'Latest', 'Median before', 'Change', 'Recent runs', 'Trend'], durationRows(scope().durations), 'No CI run has recorded spec durations yet. CI runs record them from this release on; a comparison needs two of them.'),
      ),
    ];
  }

  // -------------------------------------------------------------------------
  // Latest local run
  // -------------------------------------------------------------------------

  /** What the CI history says about a test that failed locally. */
  function ciVerdict(failure, totalRuns) {
    const ci = failure.ci;
    const where = state.model.ci.primaryScope === 'all' ? 'CI runs' : `CI runs on ${state.model.ci.primaryScope}`;
    if (!ci) return [badge('Not seen failing in CI', 'warn'), h('span', { class: 'muted' }, ` No failure in the last ${totalRuns} ${where}: look at your change or your local environment first.`)];
    if (ci.suppressedBy) return [badge(`Known: ${ci.suppressedBy.ticket}`, 'muted'), h('span', { class: 'muted' }, ` ${ci.suppressedBy.reason}`)];
    const text = ` Failed in ${ci.count}/${totalRuns} ${where}, last ${fmtDay(ci.lastFailed)}.`;
    return [badge(`${CLASS_LABELS[ci.classification]} in CI`, ci.classification === 'consistent' ? 'bad' : 'warn'), h('span', { class: 'muted' }, text), timeline(ci.timeline)];
  }

  /** Which run the tab shows, and the saved runs to pick from or delete (live mode). */
  function localRunPicker(local) {
    if (!canEdit() || local.ciRun || local.runs.length === 0) return null;
    const shown = local.run?.id || '';
    return h(
      'div',
      { class: 'toolbar' },
      select(
        state.localRunId || '',
        local.runs.map((entry, index) => [index === 0 ? '' : entry.id, `${index === 0 ? 'Newest: ' : ''}${runLabel(entry)}`]),
        (value) => showLocalRun(value || null),
        `Saved run (${local.runs.length})`,
      ),
      shown ? h('button', { type: 'button', class: 'danger', disabled: state.busy, onclick: () => deleteLocalRuns([shown]) }, 'Delete this run') : null,
    );
  }

  /** Every saved run, with checkboxes to delete several at once. */
  function savedRunsSection(local) {
    if (!canEdit() || local.ciRun || local.runs.length === 0) return null;
    const selected = [...state.selectedLocalRuns].filter((id) => local.runs.some((entry) => entry.id === id));
    const older = local.runs.slice(1).map((entry) => entry.id);
    return section(
      `Saved local runs (${local.runs.length})`,
      `Each local test run is saved when it ends; the oldest beyond the localRunsKept setting are deleted automatically. Saved runs are not committed. From a terminal: npm run local-runs.`,
      h(
        'div',
        { class: 'action-bar' },
        h('span', null, selected.length ? `${selected.length} selected` : 'Select runs to delete them, or:'),
        selected.length ? h('button', { type: 'button', class: 'danger', disabled: state.busy, onclick: () => deleteLocalRuns(selected) }, 'Delete selected') : null,
        older.length ? h('button', { type: 'button', disabled: state.busy, onclick: () => deleteLocalRuns(older) }, `Keep only the newest (delete ${older.length})`) : null,
      ),
      table(
        [hiddenLabel('Select'), 'Started', 'Branch and commit', 'Environment', 'Result', hiddenLabel('Show')],
        local.runs.map((entry) =>
          h(
            'tr',
            { class: entry.id === local.run?.id ? 'open' : null },
            h(
              'td',
              { class: 'select' },
              checkbox(state.selectedLocalRuns.has(entry.id), (on) => toggle(state.selectedLocalRuns, entry.id, on), `Select run ${entry.id}`, `select:local:${entry.id}`),
            ),
            h('td', { class: 'nowrap' }, fmtDate(entry.startedAt)),
            h('td', null, `${entry.branch || '?'}@${entry.commit || '?'}`),
            h('td', null, entry.env || '—'),
            h('td', null, savedRunBadge(entry)),
            h('td', null, showRunCell(local, entry)),
          ),
        ),
        'No saved runs.',
      ),
    );
  }

  /** The details of the run shown: from its run.json when saved, else from the sign-off report. */
  function localMeta(local) {
    if (!local.run) return local.meta;
    return [
      { label: 'Started', value: fmtDate(local.run.startedAt) },
      { label: 'Finished', value: fmtDate(local.run.finishedAt) },
      { label: 'Branch', value: local.run.branch || '—' },
      { label: 'Commit', value: local.run.commit || '—' },
      { label: 'Environment', value: local.run.env || '—' },
      { label: 'Saved as', value: local.run.id },
    ];
  }

  function renderLocal() {
    const local = state.model.local;
    if (!local.available) {
      return [
        localRunPicker(local),
        section(
          'No local run found',
          null,
          h('p', null, 'Run the tests, then reload this page:'),
          h('pre', null, local.howTo.commands.join('\n')),
          h('p', { class: 'muted' }, `The dashboard reads ${local.howTo.source}. Each run is saved when it ends.`),
        ),
        savedRunsSection(local),
      ];
    }
    const totalRuns = primaryScope().totalRuns;
    const coverage = local.coverage;
    const ciRunNote = local.ciRun
      ? h('p', { class: 'notice notice-info' }, `This file was built by CI run ${local.ciRun.buildId}, so this tab shows that run's results and screenshots. Its failures on the CI runs tab show the same screenshots.`)
      : null;
    const notExecuted = local.specs.reduce((sum, spec) => sum + spec.counts.notExecuted, 0);
    return [
      ciRunNote,
      localRunPicker(local),
      h(
        'dl',
        { class: 'meta' },
        localMeta(local).map((item) => [h('dt', null, item.label), h('dd', null, item.value)]),
      ),
      h(
        'div',
        { class: 'kpis' },
        kpi('Checks', coverage.checks, `${coverage.specs} spec files, ${local.reportCount} report(s)`),
        kpi('Passed', coverage.passed, `${coverage.automationPct}%`, 'good'),
        kpi('Failed', coverage.failed, null, coverage.failed ? 'bad' : 'good'),
        kpi('Skipped', coverage.skipped),
        kpi('Not executed', notExecuted, notExecuted ? 'a hook or an earlier test failed' : null, notExecuted ? 'warn' : null),
      ),
      section(
        `Failures (${local.failures.length})`,
        'Each failure with its error, screenshots, and what the CI history says about the same test. Click a screenshot to enlarge it.',
        local.failures.length === 0
          ? h('p', { class: 'empty' }, 'No failures in this run.')
          : local.failures.map((failure) =>
              h(
                'article',
                { class: 'failure-card' },
                h('h3', null, failure.title),
                h('p', { class: 'muted' }, `${failure.file} › ${failure.path.join(' › ')} · ${failure.duration} · ${fmtDate(failure.timestamp)}`),
                h('p', { class: 'verdict' }, ciVerdict(failure, totalRuns)),
                failureReferences(failure),
                knownFailureNote(failure.suppressed),
                h('pre', { class: 'error' }, failure.message),
                failure.stack ? h('details', null, h('summary', null, 'Stack trace'), h('pre', null, failure.stack)) : null,
                failure.screenshots.length ? h('div', { class: 'shots' }, failure.screenshots.map(screenshot)) : h('p', { class: 'muted' }, 'No screenshot found for this failure.'),
              ),
            ),
      ),
      section(
        'Spec files',
        null,
        table(
          ['Spec', 'Priority', 'Result', 'Passed', 'Failed', 'Skipped', 'Not executed'],
          local.specs.map((spec) =>
            h(
              'tr',
              null,
              h('td', null, spec.file),
              h('td', null, badge(spec.priority, spec.priority.toLowerCase())),
              h('td', null, badge(STATUS_LABELS[spec.status], spec.status)),
              ...['passed', 'failed', 'skipped', 'notExecuted'].map((key) => h('td', { class: 'num' }, spec.counts[key])),
            ),
          ),
          'No spec files.',
        ),
      ),
      savedRunsSection(local),
    ];
  }

  // -------------------------------------------------------------------------
  // Coverage and plan
  // -------------------------------------------------------------------------

  function bar(percent) {
    const value = Math.max(0, Math.min(100, Number(percent) || 0));
    return h('span', { class: 'bar', title: `${value}%` }, h('i', { class: value < 80 ? 'bar-low' : 'bar-ok', style: `width:${value}%` }));
  }

  function planMarkdown(items) {
    const cell = (text) => String(text).replaceAll('|', '\\|');
    const added = (item) => (item.added ? `${item.added.date} (${item.added.id}, ${item.added.file}:${item.added.line})` : '');
    return [
      '| Priority | Kind | Item | Detail | Reference added |',
      '| --- | --- | --- | --- | --- |',
      ...items.map((item) => `| ${item.priority} | ${PLAN_LABELS[item.kind]} | ${cell([item.title, item.file].filter(Boolean).join(' — '))} | ${cell(item.detail)} | ${cell(added(item))} |`),
    ].join('\n');
  }

  function coverageCard(result) {
    const summary = result.summary;
    return section(
      `${result.name}: ${summary.coveragePercent}% of paths covered`,
      `${summary.covered}/${summary.totalExpected} expected paths have an active test. ${summary.activeTests}/${summary.totalTests} tests active, ${summary.skippedTests} skipped.`,
      table(
        ['Component', 'Paths', 'Path coverage', 'Tests active / total'],
        result.components.map((component) =>
          h(
            'tr',
            null,
            h('td', null, component.name, component.status === 'extra-only' ? badge('not in app structure', 'warn') : null),
            h('td', { class: 'num' }, `${component.covered}/${component.expected}`),
            h('td', null, bar(component.percent), ` ${component.percent}%`),
            h('td', { class: 'num' }, `${component.tests.active}/${component.tests.total}`),
          ),
        ),
        'No components.',
      ),
      result.missing.length
        ? h(
            'details',
            { open: true },
            h('summary', null, `Paths with no active test (${result.missing.length})`),
            h(
              'ul',
              null,
              result.missing.map((item) => h('li', null, h('code', null, item))),
            ),
          )
        : null,
      result.skippedOnly.length
        ? h(
            'details',
            null,
            h('summary', null, `Paths with only skipped tests (${result.skippedOnly.length})`),
            h(
              'ul',
              null,
              result.skippedOnly.map((item) => h('li', null, h('code', null, item))),
            ),
          )
        : null,
      result.extra.length
        ? h(
            'details',
            null,
            h('summary', null, `Tested paths missing from the app structure (${result.extra.length})`),
            h(
              'ul',
              null,
              result.extra.map((item) => h('li', null, h('code', null, item))),
            ),
          )
        : null,
      result.inconsistencies.length
        ? h(
            'details',
            null,
            h('summary', null, `Structure mismatches (${result.inconsistencies.length})`),
            h(
              'ul',
              null,
              result.inconsistencies.map((item) => h('li', null, h('code', null, item.path), ` ${item.issue}`)),
            ),
          )
        : null,
    );
  }

  function setPlanGroupBy(value) {
    state.planGroupBy = value;
    localStorage.setItem(PLAN_GROUP_KEY, value);
    render();
  }

  /** Copy the plan shown, grouped or not, as a Markdown table. */
  async function copyPlan(rows, count) {
    try {
      await navigator.clipboard.writeText(planMarkdown(rows));
      state.notice = { kind: 'success', text: `Copied ${count} plan item(s) as a Markdown table.` };
    } catch {
      state.notice = { kind: 'error', text: 'The browser refused clipboard access.' };
    }
    render();
  }

  function renderPlan() {
    const model = state.model;
    const byFile = planGroupBy() === 'file';
    const kinds = [...new Set(model.plan.map((item) => item.kind))];
    const items = model.plan.filter((item) => state.planKind === 'all' || item.kind === state.planKind);
    const groups = model.planByFile.map((group) => (state.planKind === 'all' ? group : { ...group, items: group.items.filter((item) => item.kind === state.planKind) })).filter((group) => group.items.length);
    // Grouped by file, each item is copied under its group's file, so a bug shared by several files is listed under each.
    const withGroupFile = (group) => group.items.map((item) => ({ ...item, file: group.file || group.label }));
    const copyRows = byFile ? groups.flatMap(withGroupFile) : items;
    const copy = h('button', { type: 'button', onclick: () => copyPlan(copyRows, items.length) }, 'Copy as Markdown');
    return [
      section(
        byFile ? `Work plan by spec file (${groups.length} files, ${items.length} items)` : `Work plan (${items.length})`,
        byFile
          ? 'Every item grouped under the spec file it touches, so work on one file is planned together and refactoring candidates stand out. A file takes the highest priority of its items; files of one priority are ordered by their oldest bug reference. Open a file for its items.'
          : 'Derived from the CI history, suppressions, coverage gaps, skipped checks and the bug log. Ordered by priority, then kind, then the date the bug reference was first added to the code, oldest first. An open bug a spec references takes the highest req() priority of those blocks; otherwise its severity sets it.',
        state.model.references.error ? h('p', { class: 'notice notice-warn' }, state.model.references.error) : null,
        h(
          'div',
          { class: 'toolbar' },
          select(
            planGroupBy(),
            [
              ['file', 'By spec file'],
              ['item', 'By item'],
            ],
            setPlanGroupBy,
            'Group',
          ),
          select(state.planKind, [['all', 'All kinds'], ...kinds.map((kind) => [kind, PLAN_LABELS[kind] || kind])], (value) => ((state.planKind = value), render()), 'Kind'),
          copy,
        ),
        byFile ? planFileTable(groups) : planTable(items),
      ),
    ];
  }

  function renderCoverage() {
    return state.model.coverage.length ? state.model.coverage.map(coverageCard) : section('Coverage', 'No app structure was found in eslint-plugin-custom-rules/app-structure/, so there is nothing to compare the specs with.');
  }

  function renderBugs() {
    const model = state.model;
    const tracker = model.trackerBugs || [];
    return [
      referenceProblemsSection(),
      section(
        `Tracker tickets (${tracker.length})`,
        'Bugs referenced by their tracker URL in req({ bugs }), the main way to link a bug. Their status is not read from the tracker, so a ticket counts as open while a spec references it: remove the URL from the spec when the ticket is closed, and the test asserts the correct behaviour again.',
        table(
          ['Ticket', 'Priority', 'Spec files', 'Checks', 'Reference added'],
          tracker.map((entry) =>
            h(
              'tr',
              null,
              h('td', null, h('div', { class: 'title' }, ticket(entry.url)), h('div', { class: 'muted' }, entry.url)),
              h('td', null, badge(entry.priority, entry.priority.toLowerCase())),
              h(
                'td',
                null,
                entry.files.map((file) => h('div', { title: file }, fileName(file))),
              ),
              h('td', { class: 'nowrap' }, String(entry.checks), entry.skipped ? badge(`${entry.skipped} skipped`, 'muted') : null, entry.suppressed ? badge(`${entry.suppressed} suppressed`, 'warn') : null),
              h('td', { class: 'nowrap' }, entry.added ? fmtDay(entry.added.date) : '—'),
            ),
          ),
          "No spec references a tracker ticket yet. Write bugs: ['https://your-tracker/browse/PROJ-123'] in the req of the test the bug affects.",
        ),
      ),
      section(
        `Bug log (${model.bugs.length})`,
        'bug-log/bug-log.json: bugs found while writing tests that have no tracker ticket yet, referenced by their BUG id. Once a ticket exists, put its URL in the spec instead and delete the entry; delete an entry too once the bug is fixed.',
        table(
          ['Bug', 'Severity', 'Status', 'Module', 'Referenced by a spec'],
          model.bugs.map((bug) =>
            h(
              'tr',
              null,
              h('td', null, h('div', { class: 'title' }, ticket(bug.id)), h('div', { class: 'muted' }, bug.description)),
              h('td', null, bug.severity),
              h('td', null, bug.status),
              h('td', null, [bug.module, bug.submodule].filter(Boolean).join(' / ')),
              h('td', null, bug.referenced ? badge('Yes', 'good') : badge('No', 'bad')),
            ),
          ),
          'The bug log is empty.',
        ),
      ),
    ];
  }

  // -------------------------------------------------------------------------
  // Auto-refresh of local results (live mode)
  // -------------------------------------------------------------------------

  let localVersion = null;
  let pendingVersion = null;

  function setAutoRefresh(on) {
    state.autoRefresh = on;
    localStorage.setItem(AUTO_REFRESH_KEY, on ? 'on' : 'off');
    render();
  }

  /**
   * Reload the model once the local results stop changing: a new fingerprint must be seen on two polls in a row, so a
   * run that is still writing reports is not read half-way.
   */
  async function pollLocalResults() {
    if (!state.autoRefresh || !canEdit() || state.busy || document.hidden) return;
    try {
      const { version } = await api('/api/local-version');
      if (localVersion === null) localVersion = version;
      if (version === localVersion) {
        pendingVersion = null;
        return;
      }
      if (version !== pendingVersion) {
        pendingVersion = version;
        return;
      }
      localVersion = version;
      pendingVersion = null;
      state.model = await api(modelPath());
      state.localModel = state.model;
      state.multiModel = null;
      state.notice = { kind: 'success', text: `Local results changed: reloaded at ${new Date().toLocaleTimeString()}.` };
      render();
    } catch {
      // The server stopped or restarted; the next poll tries again.
    }
  }

  // -------------------------------------------------------------------------
  // Frame & Project switcher
  // -------------------------------------------------------------------------

  const VIEWS = { overview: renderOverview, flaky: renderFlaky, runs: renderRuns, local: renderLocal, plan: renderPlan, coverage: renderCoverage, bugs: renderBugs };
  let multiRenderer = null;

  function projectModelFor(id) {
    if (state.localProjectId && id === state.localProjectId && state.localModel) return state.localModel;
    return state.multiModel?.projectModels?.[id] || null;
  }

  function projectOptionLabel(project) {
    if (LIVE && project.id === state.localProjectId) return `${project.name} (local)`;
    if (state.multiModel && !projectModelFor(project.id)) return `${project.name} (unavailable)`;
    return project.name;
  }

  function activateProject(id) {
    if (id === 'all') {
      state.activeProject = 'all';
      const multiTabs = globalThis.DashboardMultiView?.TABS || [];
      if (!multiTabs.some(([tabId]) => tabId === state.tab)) state.tab = 'overview';
      state.notice = null;
      render();
      return;
    }
    const target = projectModelFor(id);
    if (!target) {
      const entry = state.projects.find((p) => p.id === id);
      state.notice = { kind: 'warn', text: `Model for ${entry ? entry.name : id} is not available yet.` };
      render();
      return;
    }
    state.model = target;
    state.activeProject = id;
    state.scope = target.ci.primaryScope;
    state.selectedTests.clear();
    state.selectedSuppressions.clear();
    state.selectedRuns.clear();
    state.expanded.clear();
    if (!VIEWS[state.tab]) state.tab = 'overview';
    state.notice = null;
    render();
  }

  async function switchProject(id) {
    if (id === state.activeProject) return;
    const needsMulti = id === 'all' || (id !== state.localProjectId && !projectModelFor(id));
    if (needsMulti && !state.multiModel && LIVE) {
      await run('Loading multi-project models', async () => {
        state.multiModel = await api('/api/multi');
        activateProject(id);
      });
      return;
    }
    activateProject(id);
  }

  function getMultiRenderer() {
    if (!multiRenderer && globalThis.DashboardMultiView) {
      multiRenderer = globalThis.DashboardMultiView.createRenderer({
        h,
        badge,
        link,
        render: () => render(),
        openProject: (id) => switchProject(id),
      });
    }
    return multiRenderer;
  }

  function projectSelect() {
    if (state.projects.length === 0 || !globalThis.DashboardMultiView) return null;
    const options = [['all', 'All projects'], ...state.projects.map((p) => [p.id, projectOptionLabel(p)])];
    const current = state.activeProject || (state.multiModel ? 'all' : state.localProjectId || 'all');
    return h(
      'label',
      { class: 'field inline' },
      h('span', null, 'Project'),
      h(
        'select',
        {
          'data-key': 'project-select',
          disabled: state.busy,
          onchange: (event) => switchProject(event.target.value),
        },
        options.map(([value, text]) => h('option', { value, selected: value === current ? '' : null }, text)),
      ),
    );
  }

  function tabCount(tab) {
    if (isMultiView()) return globalThis.DashboardMultiView.tabCount(state.multiModel, tab);
    const model = state.model;
    if (tab === 'flaky') return primaryScope().tests.filter((test) => test.actionable).length;
    if (tab === 'local') return model.local.failures.length;
    if (tab === 'plan') return planGroupBy() === 'file' ? model.planByFile.length : model.plan.length;
    if (tab === 'coverage') return model.coverage.reduce((total, result) => total + result.missing.length, 0);
    if (tab === 'bugs') return (model.referenceProblems || []).length;
    return 0;
  }

  /** System, light or dark. The page head applies the stored choice before the first paint (page.js). */
  function setTheme(choice) {
    localStorage.setItem(THEME_KEY, choice);
    window.dashboardTheme?.apply(choice);
    render();
  }

  function themeSelect() {
    return select(
      localStorage.getItem(THEME_KEY) || 'system',
      [
        ['system', 'System'],
        ['light', 'Light'],
        ['dark', 'Dark'],
      ],
      setTheme,
      'Theme',
      'inline',
    );
  }

  function topbarActions() {
    const picker = projectSelect();
    if (isMultiView()) {
      return [picker, themeSelect(), LIVE ? h('button', { type: 'button', class: 'primary', disabled: state.busy, onclick: refresh }, 'Refresh all projects') : badge('Read-only snapshot', 'muted')].filter(Boolean);
    }
    if (canEdit()) {
      return [
        picker,
        themeSelect(),
        h(
          'label',
          { class: 'field inline', title: 'Reload the Local runs tab when a local test run writes new results' },
          checkbox(state.autoRefresh, setAutoRefresh, 'Auto-refresh local results', 'auto-refresh'),
          h('span', null, 'Auto-refresh local results'),
        ),
        h('button', { type: 'button', class: 'primary', disabled: state.busy, onclick: refresh }, 'Refresh from origin'),
      ].filter(Boolean);
    }
    return [picker, themeSelect(), badge(LIVE ? 'Read-only (remote project)' : 'Read-only snapshot', 'muted')].filter(Boolean);
  }

  function frameNotices() {
    const notices = [];
    if (state.notice) notices.push(h('p', { class: `notice notice-${state.notice.kind}` }, state.notice.text));
    if (isMultiView()) {
      const msg = LIVE
        ? 'Consolidated view is read-only. Switch to the local project to suppress tests, exclude runs, or inspect local runs.'
        : 'Consolidated read-only snapshot. Run npm run dashboard in a checkout to suppress tests or inspect local runs.';
      notices.push(h('p', { class: 'notice notice-info' }, msg));
    } else if (!canEdit()) {
      const msg = LIVE
        ? 'Viewing a sibling project snapshot (read-only). Switch to the local project or run npm run dashboard in that repository to edit suppressions.'
        : 'Read-only snapshot. To suppress tests or exclude runs, run npm run dashboard in a checkout of the repository.';
      notices.push(h('p', { class: 'notice notice-info' }, msg));
    }
    return notices;
  }

  function renderFrame() {
    if (isMultiView()) {
      const multi = state.multiModel;
      const available = multi.projects.filter((p) => p.available).length;
      document.getElementById('project-line').textContent = `All projects · ${available}/${multi.projects.length} loaded · generated ${fmtDate(multi.generatedAt)} UTC`;
    } else {
      const model = state.model;
      document.getElementById('project-line').textContent = `${model.project.name} · ${model.project.branch}@${model.project.commit} · ${model.ledger.runs} CI runs · generated ${fmtDate(model.generatedAt)} UTC`;
    }
    document.getElementById('topbar-actions').replaceChildren(...topbarActions());
    const activeTabs = isMultiView() ? globalThis.DashboardMultiView.TABS : TABS;
    document.getElementById('tabs').replaceChildren(
      ...activeTabs.map(([id, label]) => {
        const count = tabCount(id);
        return h(
          'a',
          { href: `#${id}`, class: state.tab === id ? 'active' : null, 'aria-current': state.tab === id ? 'page' : null, 'data-key': `tab:${id}` },
          !isMultiView() && id === 'local' ? localLabel() : label,
          count ? h('span', { class: 'count' }, count, hiddenLabel(' to look at')) : null,
        );
      }),
    );
    document.getElementById('notice').replaceChildren(...frameNotices());
  }

  function restoreFocus(focusKey, selStart, selEnd) {
    if (!focusKey) return;
    const target = [...document.querySelectorAll('[data-key]')].find((element) => element.dataset.key === focusKey);
    if (!target) return;
    target.focus();
    if (selStart === null || typeof target.setSelectionRange !== 'function') return;
    try {
      target.setSelectionRange(selStart, selEnd ?? selStart);
    } catch {
      // Non-text inputs do not support setSelectionRange.
    }
  }

  render = () => {
    if (!state.model && !isMultiView()) return;
    // Every render rebuilds the page; put the keyboard focus and text caret back on the control that had it.
    const active = document.activeElement;
    const focusKey = active?.dataset?.key;
    const selStart = typeof active?.selectionStart === 'number' ? active.selectionStart : null;
    const selEnd = typeof active?.selectionEnd === 'number' ? active.selectionEnd : null;
    renderFrame();
    const content = isMultiView() ? getMultiRenderer()(state.tab, state.multiModel) : VIEWS[state.tab]();
    document.getElementById('view').replaceChildren(...[content].flat(Infinity).filter(Boolean));
    restoreFocus(focusKey, selStart, selEnd);
  };

  function readTab() {
    const tab = location.hash.slice(1);
    if (isMultiView()) {
      const multiTabs = globalThis.DashboardMultiView?.TABS || [];
      state.tab = multiTabs.some(([id]) => id === tab) ? tab : 'overview';
      return;
    }
    state.tab = VIEWS[tab] ? tab : 'overview';
  }

  window.addEventListener('hashchange', () => {
    readTab();
    if (!state.busy) state.notice = null;
    render();
  });

  async function start() {
    try {
      if (LIVE) {
        const [model, projectsInfo] = await Promise.all([api('/api/model'), api('/api/projects').catch(() => ({ localProjectId: null, projects: [] }))]);
        state.model = model;
        state.localModel = model;
        state.projects = projectsInfo.projects || [];
        state.localProjectId = projectsInfo.localProjectId || null;
        state.activeProject = state.localProjectId;
      } else {
        const payload = JSON.parse(document.getElementById('dashboard-data').textContent);
        if (payload?.kind === 'multi') {
          state.multiModel = payload;
          state.projects = (payload.projects || []).map((p) => ({ id: p.id, name: p.name, repo: p.repo, available: p.available }));
          state.activeProject = 'all';
          readTab();
          render();
          return;
        }
        state.model = payload;
      }
      readTab();
      state.scope = state.model.ci.primaryScope;
      if (state.model.ledger.error) state.notice = { kind: 'warn', text: state.model.ledger.error.message };
      else if (state.model.ci.defaultEnvMissing) {
        state.notice = { kind: 'warn', text: `The default environment ${state.model.ci.defaultEnv} has no CI runs, so the dashboard shows all environments. Set defaultEnv in scripts/dashboard/config.json.` };
      }
      render();
      if (LIVE) {
        // The fingerprint of the results this model was built from, so a run that ends before the first poll counts.
        localVersion = (await api('/api/local-version').catch(() => ({ version: null }))).version;
        setInterval(pollLocalResults, LOCAL_POLL_MS);
      }
    } catch (error) {
      document.getElementById('view').replaceChildren(h('p', { class: 'notice notice-error' }, `Could not load the dashboard: ${error.message}`));
    }
  }

  start();
})();
