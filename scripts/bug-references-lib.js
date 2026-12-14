/**
 * Bug references between the bug log and the specs, checked both ways:
 *
 * - every bug in bug-log/bug-log.json is referenced by a spec's `req({ bugs })`: a bug no test points at is obsolete,
 *   so link it or delete the entry;
 * - every bug a spec references is in the bug log, and still open: a fixed bug must leave the spec, which then asserts
 *   the correct behaviour;
 * - every suppression (`req({ suppressed })`) names a bug and has an end date (`until`).
 *
 * `npm run check:references` runs these checks in CI (scripts/check-references.js), and the dashboard shows the same
 * problems, so they stay visible even when the check is skipped.
 *
 * A bug is referenced in one of two ways. A tracker ticket, the main way, is its full URL:
 * `req({ bugs: ['https://jira.example.com/browse/PROJ-123'] })`. A bug found while writing tests that has no ticket yet is
 * logged in bug-log/bug-log.json and referenced by its id, BUG-CONTEXT-NNN. Ticket statuses are not read from the
 * tracker, so a ticket counts as open while a spec references it: remove the reference when the ticket is closed.
 */

const BUG_ID = /^BUG-[A-Z0-9]+-\d{3}$/;
const TRACKER_URL = /^https?:\/\/\S+$/;

/**
 * A short name for a tracker ticket URL: the issue key (PROJ-123) when the URL has one, owner/repo#12 for GitHub and
 * GitLab issues and pull requests, #991 for a numeric id (Bugzilla `?id=991`, Azure `/edit/991`), otherwise the last
 * part of the path.
 */
function trackerLabel(url) {
  const text = String(url);
  let parsed;
  try {
    parsed = new URL(text);
  } catch {
    return text;
  }
  const key = /(?:^|[/=])([A-Z][A-Z0-9_]+-\d+)(?:$|[/?#&])/.exec(`${parsed.pathname}${parsed.search}`);
  if (key) return key[1];
  const issue = /^\/([^/]+\/[^/]+?)(?:\/-)?\/(?:issues|pull|merge_requests)\/(\d+)/.exec(parsed.pathname);
  if (issue) return `${issue[1]}#${issue[2]}`;
  const queryId = /^\d+$/.test(parsed.searchParams.get('id') || '') ? parsed.searchParams.get('id') : null;
  const last = parsed.pathname.split('/').filter(Boolean).pop() || '';
  if (queryId) return `#${queryId}`;
  return /^\d+$/.test(last) ? `#${last}` : last || parsed.host;
}

/**
 * Tracker tickets the specs reference, each with the checks that reference it, in order of first appearance.
 * @param {Array<{ file: string, title: string, skipped?: boolean, req: object }>} checks
 * @returns {Array<{ url: string, label: string, checks: Array<object> }>}
 */
function trackerTickets(checks) {
  const tickets = new Map();
  for (const check of checks) {
    for (const value of check.req?.bugs || []) {
      if (!TRACKER_URL.test(value)) continue;
      const ticket = tickets.get(value) || { url: value, label: trackerLabel(value), checks: [] };
      ticket.checks.push(check);
      tickets.set(value, ticket);
    }
  }
  return [...tickets.values()];
}
// Bug-log statuses that mean the bug still needs a test pointing at it.
const OPEN_BUG = /^(open|in progress|reopened|new)$/i;

/** Bug-log ids (BUG-CONTEXT-NNN) the checks reference, each with the checks that reference it. */
function bugLogReferences(checks) {
  const referencing = new Map();
  for (const check of checks) {
    for (const id of (check.req?.bugs || []).filter((value) => BUG_ID.test(value))) referencing.set(id, [...(referencing.get(id) || []), check]);
  }
  return referencing;
}

/** Bug-log entries no spec references: link them, or delete them. */
function unreferencedProblems(bugs, referencing) {
  return bugs
    .filter((bug) => !referencing.has(bug.id))
    .map((bug) => ({
      kind: 'unreferenced',
      id: bug.id,
      message: OPEN_BUG.test(bug.status || '')
        ? `${bug.id} is in the bug log, but no spec references it. Add it to the req({ bugs }) of the test it affects, or delete the entry if the bug is gone.`
        : `${bug.id} is ${bug.status || 'not open'} and no spec references it. Delete the entry: git history keeps it.`,
    }));
}

/** References to ids the bug log does not have, or has as no longer open. */
function referenceStatusProblems(referencing, logged) {
  const problems = [];
  for (const [id, refs] of referencing) {
    const bug = logged.get(id);
    const more = refs.length > 1 ? ' and ' + (refs.length - 1) + ' more' : '';
    const where = `${refs[0].file} (${refs[0].title}${more})`;
    const at = { id, file: refs[0].file, title: refs[0].title };
    if (!bug) problems.push({ kind: 'missing', ...at, message: `${id} is referenced in ${where}, but the bug log has no such entry. Log it in bug-log/bug-log.json or fix the id.` });
    else if (!OPEN_BUG.test(bug.status || '')) problems.push({ kind: 'closed', ...at, message: `${id} is ${bug.status}, but ${where} still references it. Remove it from req({ bugs }) and assert the correct behaviour.` });
  }
  return problems;
}

/** One ticket written as two URLs (http and https, a trailing slash, another host alias) splits its references. */
function trackerUrlProblems(checks) {
  const byLabel = Map.groupBy(trackerTickets(checks), (ticket) => ticket.label);
  return [...byLabel]
    .filter(([, tickets]) => tickets.length > 1)
    .map(([label, tickets]) => ({
      kind: 'tracker',
      id: label,
      file: tickets[1].checks[0].file,
      title: tickets[1].checks[0].title,
      message: `${label} is referenced through ${tickets.length} different URLs (${tickets.map((ticket) => ticket.url).join(', ')}). Use one URL per ticket.`,
    }));
}

/** Suppressions that name no bug, or have no end date: a suppression is time-boxed and points at its bug. */
function suppressionProblems(suppressions) {
  return suppressions.flatMap((rule) => [
    ...((rule.bugs || []).length ? [] : [{ kind: 'suppression', file: rule.file, title: rule.it, message: `The suppression of "${rule.it}" in ${rule.file} names no bug. Add the bug to the same req({ bugs }).` }]),
    ...(rule.expiresAt ? [] : [{ kind: 'suppression', file: rule.file, title: rule.it, message: `The suppression of "${rule.it}" in ${rule.file} has no end date, so it masks nothing. Add until: 'YYYY-MM-DD' to req.suppressed.` }]),
  ]);
}

/**
 * @param {{ bugs: Array<object>, checks: Array<{ file: string, title: string, req: object }>, suppressions?: Array<object> }} sources
 *   `checks` are static checks with their effective req (enclosing blocks merged); `suppressions` come from
 *   suppressionsFromSpecs().
 * @returns {Array<{ kind: string, id?: string, file?: string, title?: string, message: string }>} Sorted by kind, then id.
 */
function referenceProblems({ bugs, checks, suppressions = [] }) {
  const referencing = bugLogReferences(checks);
  const logged = new Map(bugs.map((bug) => [bug.id, bug]));
  const problems = [...unreferencedProblems(bugs, referencing), ...referenceStatusProblems(referencing, logged), ...trackerUrlProblems(checks), ...suppressionProblems(suppressions)];
  const order = ['unreferenced', 'missing', 'closed', 'tracker', 'suppression'];
  return problems.toSorted((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || (a.id || '').localeCompare(b.id || ''));
}

module.exports = { referenceProblems, trackerTickets, trackerLabel, BUG_ID, TRACKER_URL, OPEN_BUG };
