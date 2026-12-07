# MCP server

The framework ships an [MCP](https://modelcontextprotocol.io) server, so an agent such as Claude Code can run the whole
framework through tools instead of shell commands: run tests and read their failures, triage flaky tests, read the
plan and coverage, keep the bug log, edit l10n and colours keys, run the checks, and write the reports.

The tools reuse the code the dashboard and the npm scripts run, so the agent sees the same numbers you see in the
dashboard and the sign-off report. Every change is written to the workspace and never committed: review it with
`git diff` like any other change.

## Start it

`.mcp.json` registers the server as `test-framework`. Claude Code finds it when it opens the project and asks once
whether to trust it. Other clients start it with:

```bash
npm run mcp      # node mcp/server.js, speaking MCP over stdio
```

The setup CLI ships the server with the Test Reports module. An update keeps your own `.mcp.json` and adds the
`test-framework` entry when it is missing.

## Tools

| Area            | Tools                                                                                                                      |
| --------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Start here      | `get_overview`: project, default environment, CI health, newest local run, coverage, bugs, plan size                       |
| Run             | `run_tests`, `list_local_runs`, `get_local_run`, `delete_local_runs`                                                       |
| CI and flakes   | `refresh_ledger`, `list_flaky_tests`, `list_error_groups`, `list_ci_runs`, `list_suppressions`                             |
| Triage          | `suppress_tests`, `unsuppress_tests`, `extend_suppressions`, `exclude_runs`, `restore_runs`                                |
| Plan and bugs   | `get_plan`, `get_coverage`, `list_bugs`, `add_bug`, `update_bug`, `delete_bug`                                             |
| Localization    | `l10n_list`, `l10n_edit` (add, rename with code usages, remove), `colours_list`, `colours_edit`                            |
| Checks, reports | `run_checks` (lint, rules, scripts, validate, references, format), `generate_report` (signoff, coverage, flaky, dashboard) |

Read tools take an optional `env`; without it they report on `defaultEnv` from `scripts/dashboard/config.json`, as
the dashboard does. `run_tests` takes a spec file and `TARGET_ENV`; under Playwright it also takes a title filter
(`grep`) and a `project`. A run is saved as a local run, and the result lists its failures with their errors.

## What the tools refuse

- `suppress_tests` needs bugs: a tracker URL or a `BUG-…` id from the bug log, as `req({ bugs })` does.
- `add_bug` refuses an id already in the log; `update_bug` moves `status` forward only (Open → Resolved → Closed) and
  refuses unknown fields; `delete_bug` refuses a bug a spec still references.
- `l10n_edit` and `colours_edit` refuse a rename onto a key that exists. Pass `dryRun` to see a change first.
- A failing tool answers with an error message the agent can read; the server keeps running.

Writing specs stays a file edit: the skills in `.claude/skills/` guide it, and `run_checks` verifies it.

## Add a tool

Add an entry to `tools` in `mcp/tools.js`: a name, a description that says when to use the tool, a zod `input`
shape, and a `run(args, context)` that calls existing framework code through `context`. Test it in
`scripts/__tests__/mcp.test.js` with a fake context.
