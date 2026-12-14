#!/usr/bin/env node
/**
 * Interactive Flaky Suppressions Manager
 *
 * Presents current failures from the flaky-test ledger and lets you
 * interactively suppress or unsuppress them via arrow-key navigation.
 *
 * A test suppression is written into the test's spec as `req({ suppressed })`,
 * next to the bug it points at; review the spec diff and commit it. Whole CI
 * runs excluded from the statistics are written to excluded-runs.json.
 *
 * Usage:
 *   node scripts/manage-flaky-suppressions.js
 *   node scripts/manage-flaky-suppressions.js --add          (show unsuppressed failures to suppress)
 *   node scripts/manage-flaky-suppressions.js --remove       (show current suppressions to remove)
 *   node scripts/manage-flaky-suppressions.js --exclude-runs  (select compromised runs to exclude)
 *   node scripts/manage-flaky-suppressions.js --restore-runs  (remove existing excluded runs)
 *   node scripts/manage-flaky-suppressions.js --review       (review all — add/remove/expire)
 *   add --env <env> to any mode to measure fail rates over that environment's runs only
 *
 * A suppression is time-boxed (an expiry in days is required), and a test failing in more than 25% of the analysed
 * runs cannot be suppressed: fix it, or skip it with its bug.
 *
 * Non-interactive, for scripts and agents: `--json <command>` takes everything as flags, prints one JSON object
 * to stdout, and exits 1 on an error ({ "ok": false, "error": "…" }). It runs the dashboard's actions, so it accepts
 * and refuses exactly what the dashboard does. A test is named by its key, as `list` prints it:
 * `<spec file>::<context, joined by " > ">::<title>`. Repeat --key and --commit for several.
 *
 *   npm run report:flaky:manage -- --json list [--env dev] [--limit 50] [--no-fetch]
 *   npm run report:flaky:manage -- --json suppress --key <key> --bugs <URL or BUG-id, comma-separated> --days 30 [--reason …] [--env dev]
 *   npm run report:flaky:manage -- --json unsuppress --key <key>
 *   npm run report:flaky:manage -- --json extend --key <key> --days 30
 *   npm run report:flaky:manage -- --json exclude-runs --commit <sha> --ticket <ticket> [--reason …]
 *   npm run report:flaky:manage -- --json restore-runs --commit <sha>
 *
 * In consoles that don't support cursor/clear ANSI sequences (e.g. some IDE
 * "Run" windows), falls back automatically to a plain numbered prompt.
 * Set NO_INTERACTIVE_UI=1 to force this fallback manually.
 *
 * No external dependencies — uses Node.js built-in readline and TTY APIs.
 */

const path = require('path');
const readline = require('readline');

const { aggregateFailures, loadSuppressions, partitionBySuppressions, classify, isOverSuppressionCap } = require('./analyze-flaky-tests');
const { readLedger } = require('./ledger-lib');
const { loadExcludedRunsFile, saveExcludedRunsFile, todayIso, expiryFromDays, withoutIndices, parseBugIds, suppressTests, unsuppressTests, addExcludedRuns: appendRunSuppressions, withLiveFailure } = require('./flaky-suppressions-lib');

// --- ANSI helpers ---
const ESC = '\x1b[';
const HIDE_CURSOR = `${ESC}?25l`;
const SHOW_CURSOR = `${ESC}?25h`;
const BOLD = `${ESC}1m`;
const DIM = `${ESC}2m`;
const RESET = `${ESC}0m`;
const RED = `${ESC}31m`;
const GREEN = `${ESC}32m`;
const YELLOW = `${ESC}33m`;
const CYAN = `${ESC}36m`;
// 2J clears the visible viewport; 3J additionally purges scrollback (xterm
// extension). Without 3J, content that has already scrolled out of view
// (e.g. a banner printed before the list, or an earlier oversized frame)
// stays in history and resurfaces as "duplicated" text above the freshly
// cleared viewport.
const CLEAR_SCREEN = `${ESC}2J${ESC}3J${ESC}H`;

// --- Data loading ---

function loadLedger({ optional = false } = {}) {
  try {
    return readLedger({ allowEmpty: true });
  } catch (error) {
    if (optional) return [];
    console.error(error.message);
    process.exit(1);
  }
}

// --- Helpers ---

function truncate(str, maxLen) {
  return str.length > maxLen ? str.slice(0, maxLen - 1) + '…' : str;
}

/**
 * True only when stdin/stdout are attached to a real interactive terminal
 * that supports raw mode. IDE "Run" consoles and piped output often report
 * as non-TTY (or lack setRawMode) — in that case cursor movement/clear codes
 * are not honoured and simply get appended as-is, producing duplicated
 * frames. Fall back to a plain prompt in that case.
 *
 * Respects NO_INTERACTIVE_UI as a manual override for environments that
 * misreport their capabilities.
 */
function isInteractiveTTY() {
  if (process.env.NO_INTERACTIVE_UI === '1') return false;
  return Boolean(process.stdout.isTTY && process.stdin.isTTY && typeof process.stdin.setRawMode === 'function');
}

// --- Formatters ---

function formatFailure(data, totalRuns) {
  const rate = ((data.count / totalRuns) * 100).toFixed(1);
  const cap = isOverSuppressionCap(data, totalRuns) ? `  ${RED}over 25%: fix or skip${RESET}` : '';
  const file = path.basename(data.file);
  const lastFailed = data.lastFailed ? data.lastFailed.slice(0, 10) : 'N/A';
  const env = data.lastEnv || 'N/A';
  const branch = data.lastBranch || 'N/A';
  const commit = data.lastCommit || 'N/A';
  const build = data.lastBuild ? `, build ${data.lastBuild}` : '';
  return `${file}  ${DIM}${truncate(data.it, 60)}${RESET}  ${YELLOW}${rate}%${RESET} (${data.count}/${totalRuns})${cap}  ${DIM}last ${lastFailed} (${branch}, ${env}, ${commit}${build})${RESET}`;
}

function formatSuppression(entry) {
  const file = path.basename(entry.file);
  const build = entry.lastBuild ? `, build ${entry.lastBuild}` : '';
  const branch = entry.lastBranch ? `${entry.lastBranch}, ` : '';
  const lastFailed = entry.lastFailedAt ? `  ${DIM}last ${entry.lastFailedAt} (${branch}${entry.env || 'N/A'}, ${entry.lastCommit || 'N/A'}${build})${RESET}` : '';
  const expires = entry.expiresAt ? `  ${DIM}expires ${entry.expiresAt}${RESET}` : '';
  return `${file}  ${DIM}${truncate(entry.it, 50)}${RESET}  ${CYAN}${entry.ticket}${RESET}${lastFailed}${expires}`;
}

function formatRun(run, idx, totalRuns) {
  const num = totalRuns - idx;
  const date = (run.timestamp || '').slice(0, 10);
  const branch = truncate(run.branch || 'unknown', 30);
  const commit = run.commit || 'N/A';
  const env = run.env || 'N/A';
  const build = run.buildId ? `, build ${run.buildId}` : '';
  const passed = run.stats?.passed ?? '?';
  const failed = run.stats?.failed ?? '?';
  const total = run.stats?.total ?? '?';
  const failColour = failed > 0 ? RED : GREEN;
  return `${DIM}#${num}${RESET} ${date} ${CYAN}${branch}${RESET}@${DIM}${commit}${RESET} (${env}${build}) ${GREEN}${passed}✓${RESET} ${failColour}${failed}✗${RESET}/${total}`;
}

function formatExcludedRun(entry) {
  const added = entry.excludedAt ? `  ${DIM}added ${entry.excludedAt}${RESET}` : '';
  const build = entry.buildId ? `, build ${entry.buildId}` : '';
  const branch = entry.branch ? `${entry.branch}, ` : '';
  const runDate = entry.runDate ? `  ${DIM}run ${entry.runDate} (${branch}${entry.env || 'N/A'}${build})${RESET}` : '';
  return `${CYAN}${entry.commit}${RESET}  ${DIM}${entry.reason}${RESET}  ${YELLOW}${entry.ticket}${RESET}${runDate}${added}`;
}

// --- Interactive UI ---

/**
 * Prompt for a single line of text input.
 */
function prompt(question, defaultValue = '') {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const suffix = defaultValue ? ` ${DIM}(${defaultValue})${RESET}` : '';
  return new Promise((resolve) => {
    rl.question(`  ${question}${suffix}: `, (answer) => {
      rl.close();
      resolve(answer.trim() || defaultValue);
    });
  });
}

/**
 * Fallback selector for non-TTY consoles (e.g. IDE "Run" windows) that don't
 * honour cursor-control ANSI sequences. Prints the list once and prompts for
 * comma-separated indices instead of redrawing in place.
 */
async function selectFallback(items, renderItem, { title, hint, emptyMessage }) {
  if (items.length === 0) {
    console.log(`\n  ${DIM}${emptyMessage}${RESET}\n`);
    return [];
  }

  console.log(`\n  ${BOLD}${title}${RESET}  ${DIM}(${hint})${RESET}\n`);
  items.forEach((item, i) => {
    console.log(`  ${DIM}[${i + 1}]${RESET} ${renderItem(item, i)}`);
  });

  const answer = await prompt('Enter numbers to select (comma-separated), or blank for none', '');
  if (!answer) return [];

  return answer
    .split(',')
    .map((s) => parseInt(s.trim(), 10) - 1)
    .filter((i) => Number.isInteger(i) && i >= 0 && i < items.length);
}

/**
 * Interactive list selector using raw TTY input.
 * Fully clears the screen and redraws each frame from scratch — avoids
 * relative cursor-movement bugs from line wraps, terminal scrolling, or resizes.
 * Falls back to a plain numbered prompt when stdin/stdout aren't a real TTY,
 * since cursor-control ANSI sequences are not honoured there and simply get
 * appended as duplicated frames instead of redrawing in place.
 * Returns indices of selected items.
 */
function interactiveSelect(items, renderItem, { title, hint = 'select items that share a common reason and ticket', multi = true, emptyMessage = 'No items.' }) {
  if (!isInteractiveTTY()) {
    return selectFallback(items, renderItem, { title, hint, emptyMessage });
  }

  return new Promise((resolve) => {
    if (items.length === 0) {
      console.log(`\n  ${DIM}${emptyMessage}${RESET}\n`);
      resolve([]);
      return;
    }

    const selected = new Set();
    let cursor = 0;

    function getPageSize() {
      const rows = Number.isInteger(process.stdout.rows) ? process.stdout.rows : 24;
      return Math.max(1, Math.min(items.length, rows - 6));
    }

    function getScrollWindow(pageSize) {
      const half = Math.floor(pageSize / 2);
      let start = Math.max(0, cursor - half);
      let end = start + pageSize;
      if (end > items.length) {
        end = items.length;
        start = Math.max(0, end - pageSize);
      }
      return { start, end };
    }

    function render() {
      const pageSize = getPageSize();
      const { start, end } = getScrollWindow(pageSize);

      // Full clear + cursor-home avoids any dependency on tracking previous
      // line counts, which is fragile across wraps, scrolls, and resizes.
      process.stdout.write(CLEAR_SCREEN);

      const cols = Number.isInteger(process.stdout.columns) ? process.stdout.columns : 80;
      const maxLen = Math.max(10, cols - 2);

      const lines = [];
      const status = truncate(`${selected.size} selected of ${items.length} — ${hint}`, maxLen);
      lines.push(`  ${BOLD}${truncate(title, maxLen)}${RESET}`);
      lines.push(`  ${DIM}${truncate('↑↓ navigate · space toggle · enter confirm · q quit', maxLen)}${RESET}`);
      lines.push(`  ${DIM}${status}${RESET}`);
      lines.push('');

      for (let i = start; i < end; i++) {
        const isCursor = i === cursor;
        const isSelected = selected.has(i);
        const marker = isSelected ? `${GREEN}◉${RESET}` : `${DIM}○${RESET}`;
        const pointer = isCursor ? `${CYAN}▸${RESET}` : ' ';
        const content = renderItem(items[i], i);
        lines.push(`  ${pointer} ${marker} ${content}`);
      }

      if (items.length > pageSize) {
        lines.push(`  ${DIM}… ${items.length - pageSize} more (scroll)${RESET}`);
      }

      process.stdout.write(lines.join('\n') + '\n');
    }

    process.stdout.write(HIDE_CURSOR);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');

    render();

    // Assigned below once the handler is defined; kept here so cleanup() can
    // detach exactly the listener it installed without referencing it early.
    let keyHandler;

    function cleanup() {
      // Detach only the raw-input handler we installed so it can't consume
      // keystrokes during the readline prompts that follow, without touching
      // any other 'data' listeners on stdin.
      process.stdin.removeListener('data', keyHandler);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write(SHOW_CURSOR);
    }

    function onKey(key) {
      if (key === '\x03') {
        cleanup();
        process.exit(0);
      }
      if (key === 'q') {
        cleanup();
        resolve([]);
        return;
      }
      if (key === '\r' || key === '\n') {
        cleanup();
        resolve([...selected]);
        return;
      }

      if (key === ' ') {
        if (multi) {
          if (selected.has(cursor)) {
            selected.delete(cursor);
          } else {
            selected.add(cursor);
          }
        } else {
          selected.clear();
          selected.add(cursor);
        }
      } else if (key === '\x1b[A') {
        cursor = Math.max(0, cursor - 1);
      } else if (key === '\x1b[B') {
        cursor = Math.min(items.length - 1, cursor + 1);
      } else {
        return;
      }

      render();
    }

    keyHandler = onKey;
    process.stdin.on('data', keyHandler);
  });
}

// --- Commands ---

/** Days until a suppression expires: a whole number from 1 to 365, as the dashboard accepts. Throws otherwise. */
function parseExpiryDays(text) {
  const days = Number(String(text).trim());
  if (!Number.isInteger(days) || days < 1 || days > 365) throw new Error('Expiry must be a whole number of days from 1 to 365: a suppression is time-boxed.');
  return days;
}

/**
 * Prompt for the bug ids, reason and expiry shared by every selected suppression. The bug ids go into the tests'
 * req({ bugs }); a test that already names its bug needs none. The expiry is required.
 * @param {string} today ISO date used as the expiry base.
 * @returns {Promise<{bugs: string[], reason: string, expiresAt: string}>}
 */
async function promptSuppressionDetails(today) {
  for (;;) {
    try {
      const bugs = parseBugIds(await prompt("Tracker URL or bug id(s) the failure is caused by (empty = the test's own req bugs)", ''));
      const reason = await prompt('Reason (empty = the bug description says it)', '');
      const days = parseExpiryDays(await prompt('Expires in days (1–365)', '30'));
      return { bugs, reason, expiresAt: expiryFromDays(today, days) };
    } catch (error) {
      console.log(`  ${RED}✕${RESET} ${error.message}`);
    }
  }
}

async function addSuppressions(runs) {
  const { testSuppressions, runCommits } = loadSuppressions();

  // Exclude whole-run-suppressed runs (excludedRuns) before aggregating so
  // failures that exist only because of a compromised run are not offered as
  // suppression candidates. Mirrors analyze-flaky-tests.js, which drops these
  // runs from every metric.
  const activeRuns = runCommits.size > 0 ? runs.filter((r) => !runCommits.has(r.commit)) : runs;

  const totalRuns = activeRuns.length;
  const failMap = aggregateFailures(activeRuns);
  const { activeMap } = partitionBySuppressions(failMap, testSuppressions);

  const failures = [...activeMap.entries()].toSorted((a, b) => (b[1].lastFailed || '').localeCompare(a[1].lastFailed || '') || b[1].count - a[1].count).map(([key, data]) => ({ key, data }));

  console.log(`\n  ${BOLD}Add Suppressions${RESET} — select failures to suppress\n`);

  const picked = await interactiveSelect(failures, (item) => formatFailure(item.data, totalRuns), { title: 'Unsuppressed failures', hint: 'select tests that share a common reason and ticket', emptyMessage: 'No active failures to suppress.' });

  // The same cap the dashboard applies: a test failing in more than 25% of runs needs a fix or a skip.
  const overCap = picked.filter((idx) => isOverSuppressionCap(failures[idx].data, totalRuns));
  for (const idx of overCap) {
    const { data } = failures[idx];
    console.log(`  ${RED}✕${RESET} Not suppressed: ${data.it} failed in ${data.count}/${totalRuns} runs, over the 25% cap. Fix it, or skip it (.skip) with req({ bugs }).`);
  }
  const indices = picked.filter((idx) => !overCap.includes(idx));

  if (indices.length === 0) {
    console.log(`  ${DIM}No selections to suppress.${RESET}`);
    return;
  }

  const today = todayIso();
  const details = await promptSuppressionDetails(today);

  try {
    const changed = suppressTests(
      indices.map((idx) => failures[idx].data),
      { ...details, today },
    );
    console.log(`\n  ${GREEN}✓${RESET} Suppressed ${indices.length} test(s) in ${changed.join(', ')}. Review the diff and commit it.\n`);
  } catch (error) {
    console.log(`\n  ${RED}✕${RESET} Nothing changed: ${error.message}\n`);
  }
}

async function removeSuppressions(runs = []) {
  const { testSuppressions, runCommits } = loadSuppressions();
  const failMap = aggregateFailures(runs.filter((r) => !runCommits.has(r.commit)));

  if (testSuppressions.length === 0) {
    console.log(`\n  ${DIM}No suppressions to remove.${RESET}\n`);
    return;
  }

  console.log(`\n  ${BOLD}Remove Suppressions${RESET} — select entries to unsuppress\n`);

  const indices = await interactiveSelect(testSuppressions, (item) => formatSuppression(withLiveFailure(item, failMap)), { title: 'Current suppressions', hint: 'select suppressions to remove', emptyMessage: 'No suppressions defined.' });

  if (indices.length === 0) {
    console.log(`  ${DIM}No selections made.${RESET}`);
    return;
  }

  try {
    const changed = unsuppressTests(indices.map((idx) => testSuppressions[idx]));
    console.log(`\n  ${GREEN}✓${RESET} Removed ${indices.length} suppression(s) from ${changed.join(', ')}. The req bugs stay until the bug is fixed.\n`);
  } catch (error) {
    console.log(`\n  ${RED}✕${RESET} Nothing changed: ${error.message}\n`);
  }
}

async function addExcludedRuns(runs) {
  console.log(`\n  ${BOLD}Suppress Runs${RESET} — select compromised runs to exclude from all stats\n`);

  // Hide runs that are already whole-run-suppressed so they are not offered as
  // candidates again. Matched by commit SHA, same key used when excluding them
  // from stats.
  const { runCommits } = loadSuppressions();

  // Most recent first so the likely-bad runs appear at the top
  const displayed = runs.toReversed().filter((run) => !runCommits.has(run.commit));

  const indices = await interactiveSelect(displayed, (run, idx) => formatRun(run, idx, displayed.length), {
    title: 'Recent runs (newest first)',
    hint: 'select compromised runs to exclude from stats',
    emptyMessage: 'No unsuppressed runs in ledger.',
  });

  if (indices.length === 0) {
    console.log(`  ${DIM}No selections made.${RESET}`);
    return;
  }

  const ticket = await prompt('Ticket/Incident ID (e.g. OPS-42, A65-1234)');
  const reason = await prompt('Reason', 'CI environment outage — run not representative');
  const today = todayIso();

  const { fileData, added, skipped } = appendRunSuppressions(
    loadExcludedRunsFile(),
    indices.map((idx) => displayed[idx]),
    { ticket, reason, today },
  );
  for (const { reason: why } of skipped) console.log(`  ${YELLOW}⚠${RESET}  Skipped run: ${why}`);

  saveExcludedRunsFile(fileData);
  console.log(`\n  ${GREEN}✓${RESET} Added ${added.length} excluded run(s) to excluded-runs.json\n`);
}

async function removeRunSuppressions() {
  const fileData = loadExcludedRunsFile();

  if (!fileData.excludedRuns || fileData.excludedRuns.length === 0) {
    console.log(`\n  ${DIM}No excluded runs to remove.${RESET}\n`);
    return;
  }

  console.log(`\n  ${BOLD}Remove Run Suppressions${RESET} — select entries to restore\n`);

  const indices = await interactiveSelect(fileData.excludedRuns, (entry) => formatExcludedRun(entry), { title: 'Current excluded runs', hint: 'select excluded runs to remove', emptyMessage: 'No excluded runs defined.' });

  if (indices.length === 0) {
    console.log(`  ${DIM}No selections made.${RESET}`);
    return;
  }

  fileData.excludedRuns = withoutIndices(fileData.excludedRuns, indices);

  saveExcludedRunsFile(fileData);
  console.log(`\n  ${GREEN}✓${RESET} Removed ${indices.length} excluded run(s) from excluded-runs.json\n`);
}

async function reviewSuppressions(runs) {
  const today = todayIso();
  const expired = loadSuppressions().testSuppressions.filter((s) => s.expiresAt && s.expiresAt < today);

  if (expired.length > 0) {
    console.log(`\n  ${YELLOW}⚠${RESET}  ${expired.length} suppression(s) have expired:\n`);
    for (const s of expired) {
      console.log(`    ${RED}✕${RESET} ${path.basename(s.file)} — ${DIM}${s.it}${RESET}  ${RED}expired ${s.expiresAt}${RESET}`);
    }
    const action = await prompt('Remove expired? (y/n)', 'y');
    if (action.toLowerCase() === 'y') {
      try {
        unsuppressTests(expired);
        console.log(`  ${GREEN}✓${RESET} Removed ${expired.length} expired suppression(s) from the specs\n`);
      } catch (error) {
        console.log(`  ${RED}✕${RESET} Nothing changed: ${error.message}\n`);
      }
    }
  }

  // Show current status summary
  const { testSuppressions, runCommits } = loadSuppressions();
  // Exclude whole-run-suppressed runs so suppressed-run failures don't inflate
  // the active/flaky counts (consistent with addSuppressions and the analyzer).
  const activeRuns = runCommits.size > 0 ? runs.filter((r) => !runCommits.has(r.commit)) : runs;
  const totalRuns = activeRuns.length;
  const failMap = aggregateFailures(activeRuns);
  const { activeMap, suppressedMap } = partitionBySuppressions(failMap, testSuppressions);
  const flaky = [...activeMap.values()].filter((v) => classify(v.count, totalRuns) === 'flaky');

  console.log(`\n  ${BOLD}Status Summary${RESET}`);
  console.log(`  ─────────────────────────────────────`);
  console.log(`  Runs in ledger:         ${totalRuns}`);
  console.log(`  Suppressed runs:        ${runCommits.size}`);
  console.log(`  Active failures:        ${activeMap.size}`);
  console.log(`  Suppressed tests:       ${suppressedMap.size}`);
  console.log(`  Flaky (unsuppressed):   ${flaky.length}`);
  console.log('');

  const action = await prompt('Action: (a)dd test suppressions, (r)emove test suppressions, (A)dd excluded runs, (R)emove excluded runs, (q)uit', 'q');

  if (action === 'a') {
    await addSuppressions(runs);
  } else if (action === 'r') {
    await removeSuppressions(runs);
  } else if (action === 'A') {
    await addExcludedRuns(runs);
  } else if (action === 'R') {
    await removeRunSuppressions();
  }
}

// --- Non-interactive JSON mode ---

/** The values of every `--name value` pair (a flag may repeat), and the first one. */
const optionValues = (argv, name) => argv.flatMap((arg, index) => (arg === `--${name}` && index + 1 < argv.length ? [argv[index + 1]] : []));
const optionValue = (argv, name) => optionValues(argv, name)[0];

/** A test key, `<file>::<context>::<title>`, as the selection the dashboard actions take. */
function parseTestKey(key) {
  const first = key.indexOf('::');
  const last = key.lastIndexOf('::');
  if (first < 0 || last === first) throw new Error(`Not a test key: ${key}. Keys look like <spec file>::<context>::<title>; run "list" for them.`);
  return { file: key.slice(0, first), context: key.slice(first + 2, last), it: key.slice(last + 2) };
}

/** What `list` shows of a test: enough to decide and to name it in the next command. */
function compactTest(test) {
  return {
    key: test.key,
    failRate: test.rate,
    classification: test.classification,
    failingNow: test.failingNow,
    actionable: test.actionable,
    suppressedBy: test.suppressedBy || null,
    lastFailed: test.lastFailed,
    lastBranch: test.lastBranch,
    error: test.errors?.[0] || null,
  };
}

// Command → [dashboard action, the request body it takes from the flags, whether it needs the CI ledger].
const JSON_ACTIONS = {
  suppress: ['suppressTests', (argv) => ({ keys: optionValues(argv, 'key'), bugs: optionValue(argv, 'bugs'), reason: optionValue(argv, 'reason'), days: optionValue(argv, 'days'), env: optionValue(argv, 'env') }), true],
  unsuppress: ['unsuppressTests', (argv) => ({ entries: optionValues(argv, 'key').map(parseTestKey) }), false],
  extend: ['extendSuppressions', (argv) => ({ entries: optionValues(argv, 'key').map(parseTestKey), days: optionValue(argv, 'days') }), false],
  'exclude-runs': ['excludeRuns', (argv) => ({ commits: optionValues(argv, 'commit'), ticket: optionValue(argv, 'ticket'), reason: optionValue(argv, 'reason') }), true],
  'restore-runs': ['restoreRuns', (argv) => ({ commits: optionValues(argv, 'commit') }), false],
};

function defaultJsonDeps(argv) {
  const dashboard = require('./dashboard/model');
  const { actions } = require('./dashboard/actions');
  const { SPEC_EDITS, EXCLUDED_RUNS_PATH } = require('./flaky-suppressions-lib');
  const fetch = !argv.includes('--no-fetch');
  return {
    actions,
    specs: SPEC_EDITS,
    excludedRunsPath: EXCLUDED_RUNS_PATH,
    loadRuns: () => dashboard.loadRuns({ fetch }),
    buildModel: (ledger) => dashboard.buildDashboardModel(ledger),
    loadFile: loadExcludedRunsFile,
    saveFile: saveExcludedRunsFile,
    today: todayIso,
  };
}

/**
 * Runs one `--json` command and returns its result object; throws with a message for the caller to print.
 * @param {string[]} argv The arguments after the script name.
 */
function runJsonCommand(argv, deps = defaultJsonDeps(argv)) {
  const command = argv[argv.indexOf('--json') + 1];
  if (command === 'list') {
    const ledger = deps.loadRuns();
    if (ledger.ledgerError) throw new Error(ledger.ledgerError.message);
    const model = deps.buildModel(ledger);
    const env = optionValue(argv, 'env') || model.ci.primaryScope;
    const scope = model.ci.scopes[env];
    if (!scope) throw new Error(`No CI runs for env "${env}". Known: ${Object.keys(model.ci.scopes).join(', ')}.`);
    const limit = Number(optionValue(argv, 'limit')) || 50;
    return {
      ok: true,
      scope: env,
      tests: scope.tests.slice(0, limit).map(compactTest),
      suppressions: scope.suppressions,
      excludedRuns: model.ci.excludedRuns,
      runs: model.ci.runs.slice(0, limit).map((run) => ({ commit: run.commit, timestamp: run.timestamp, branch: run.branch, env: run.env, stats: run.stats, failures: run.failures.length, excluded: Boolean(run.suppression) })),
    };
  }
  const entry = JSON_ACTIONS[command];
  if (!entry) throw new Error(`Unknown command "${command || ''}". Commands: list, ${Object.keys(JSON_ACTIONS).join(', ')}.`);
  const [name, body, needsLedger] = entry;
  let runs = [];
  if (needsLedger) {
    const ledger = deps.loadRuns();
    if (ledger.ledgerError) throw new Error(ledger.ledgerError.message);
    runs = ledger.runs;
  }
  const result = deps.actions[name](deps.loadFile(deps.excludedRunsPath), body(argv), { runs, today: deps.today(), specs: deps.specs });
  if (result.fileData) deps.saveFile(result.fileData, deps.excludedRunsPath);
  const changed = result.fileData ? [path.relative(path.resolve(__dirname, '..'), deps.excludedRunsPath)] : result.changed || [];
  return { ok: true, message: result.message, changed };
}

// --- Main ---

/** Resolve the run mode from CLI flags (first match wins, defaults to 'add'). */
function resolveMode(argv) {
  if (argv.includes('--restore-runs')) return 'restore-runs';
  if (argv.includes('--exclude-runs')) return 'exclude-runs';
  if (argv.includes('--remove')) return 'remove';
  if (argv.includes('--review')) return 'review';
  return 'add';
}

async function main() {
  const argv = process.argv;
  if (argv.includes('--json')) {
    // stdout carries only the JSON answer: progress the libraries print goes to stderr.
    const print = (data) => process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
    console.log = console.error;
    try {
      print(runJsonCommand(argv.slice(2)));
    } catch (error) {
      print({ ok: false, error: error.message });
      process.exitCode = 1;
    }
    return;
  }
  const mode = resolveMode(argv);

  console.log(`  ${BOLD}Flaky Test Suppressions Manager${RESET}`);
  console.log(`  ${DIM}Mode: ${mode}${RESET}`);

  if (mode === 'remove') {
    // Ledger is optional here: it only refreshes the "last failed" info shown
    // per suppression, so removal still works offline.
    await removeSuppressions(loadLedger({ optional: true }));
    return;
  }

  if (mode === 'restore-runs') {
    await removeRunSuppressions();
    return;
  }

  console.log(`  ${DIM}Loading ledger from test-results branch...${RESET}`);
  const env = String(optionValue(argv, 'env') || '').toLowerCase();
  const loaded = loadLedger();
  const runs = env ? loaded.filter((run) => String(run.env || '').toLowerCase() === env) : loaded;
  const envNote = env ? ' for env ' + env : '';
  console.log(`  ${DIM}${runs.length} runs loaded${envNote}.${RESET}`);

  if (mode === 'add') {
    await addSuppressions(runs);
  } else if (mode === 'exclude-runs') {
    await addExcludedRuns(runs);
  } else {
    await reviewSuppressions(runs);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { runJsonCommand, parseTestKey, parseExpiryDays };
