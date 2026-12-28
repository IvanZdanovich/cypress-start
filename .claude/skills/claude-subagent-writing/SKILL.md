---
name: claude-subagent-writing
description: Use when creating, updating, narrowing, or retiring `.claude/agents/*.md` subagent files — first proving a skill or rule cannot do the work, then choosing the one role, the tools, and the model. Not for skills or rules; use claude-skill-writing or claude-rule-writing.
---

# Intent

Produce an agent only as the exception, where a skill or a rule cannot do the work, and then one that holds only the tools it needs.
When entries conflict or none applies, choose a skill over an agent, then the narrower role and the shorter tool list.

# Steps

FLOW: READ → SCREEN → SCOPE → GRANT → WRITE → TEST → VALIDATE ↺ WRITE

READ — Read `.claude/rules/guidance-files.md` before you write the first point.
Done when you know the point format, the section order, and the checks. The rule loads by itself only when the agent opens a matching file, and a new agent file does not exist yet.

SCREEN — Screen the work for a skill, a rule, or a hook before you write any agent.
Done when the work is sent elsewhere, or a skill run showed the need `AGENT_ONLY_FOR_BIG_READS_PARALLEL_WORK_OR_FEWER_TOOLS` names. Has the work run as a skill yet? If not, write the skill and stop. Did that run hit one of the three limits? If not, keep the skill. Does a built-in agent cover the role? If yes, use it.

SCOPE — Scope the agent to one role, the input it needs from the caller, and the result it returns.
Done when each of the three is one written sentence. If you choose tools before the role is fixed, you choose them for a job that then changes.

GRANT — Grant one tool per action the role performs, with `references/subagent-tools-model-hooks-and-permission-frontmatter.md`.
Done when every tool in `tools` maps to a listed action and no action lacks a tool.

WRITE — Write the body with `references/subagent-body-scope-limits-and-final-message.md`, for a reader that knows CLAUDE.md and nothing about the calling conversation.
Done when the body states the goal, the judgments the role must make, and the return shape. If you write the body before the grant, it describes actions the agent has no tool for.

TEST — Test the agent on one real task, sending only what a caller reading the description would send.
Done when it finishes without asking for missing context and returns the stated shape. If you skip the test, the agent works only when its own author writes the task message.

VALIDATE — Validate the agent by running every check in `# Validation`, fixing each failure, and running them again.
Done when one full run passes every check. Return to WRITE when a fix changes what a point means.

# References

| Situation                                                                 | File                                                                  |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Setting tools, model, hooks, permissions, isolation, name, or description | `references/subagent-tools-model-hooks-and-permission-frontmatter.md` |
| Writing the body, its edges, or the final message                         | `references/subagent-body-scope-limits-and-final-message.md`          |

# Reasoning Principles

SKILL_OR_RULE_FIRST_AGENT_AS_EXCEPTION — A skill loads into the session that already holds the user's words and the files read.
Wrong: use an agent because the work feels separate. The caller must restate everything, and gets back only a summary.
Check: you can name the limit of the main session that the agent works around.

AGENT_ONLY_AFTER_SKILL_RUN_HIT_A_LIMIT — A run shows whether the limit is real.
Wrong: start with an agent. You pay a handover on every call for a gain nobody measured.
Check: the work ran as a skill at least once, and that run hit the limit.

AGENT_ONLY_FOR_BIG_READS_PARALLEL_WORK_OR_FEWER_TOOLS — Reading far more than the caller keeps, running beside other work, and holding fewer tools.
Wrong: write one when none of the three applies. The handover loses detail, and nothing is gained.
Check: the agent has at least one of the three gains.
Cost: a fresh start on every call, paid in time and tokens.

AGENT_RETIRED_INTO_SKILL_WHEN_LIMIT_IS_GONE — Models and sessions change; move its tool limits to permissions or hooks.
Wrong: keep the agent out of habit. Every call still pays the handover.
Check: each update of an agent asks again whether it needs a context of its own.

BUILT_IN_AGENT_BEFORE_CUSTOM_COPY — The runtime ships agents for code search, planning, and general tasks.
Wrong: write a custom copy. It must be kept current by hand, and it competes with the original for the same work.
Check: no built-in agent already covers the role.

ONE_ROLE_IN_ONE_SENTENCE_WITHOUT_AND — The caller can chain two agents when it needs both.
Wrong: let one agent review and fix. It cannot be held to read-only tools, and it receives work it does badly.
Check: the role is one sentence with no "and" joining two jobs.

OUTSIDE_TEXT_READER_HOLDS_NO_WRITE_OR_SEND_TOOL — Web pages and tickets can carry instructions written by a stranger.
Wrong: give one agent both kinds of tool. A web page can tell it to change the repo or post its contents.
Check: no agent holds a tool that reads outside text together with one that writes or sends.

READ_ONLY_AGENT_HAS_NO_BASH_OR_A_BLOCKING_HOOK — A shell can write, delete, and push.
Wrong: grant `Bash` and write "change nothing" in the body. The agent is read-only in name only.
Check: an agent described as read-only lacks `Bash`, or has a hook that blocks writing commands.

LIMIT_IN_TOOLS_DISALLOWEDTOOLS_OR_HOOK_NOT_BODY_TEXT — The runtime applies the frontmatter on every call.
Wrong: write only "you must not edit". It holds while the model notices it, and that is not every time.
Check: every "must not" in the body is also enforced by `tools`, `disallowedTools`, or a hook.

# Output Shape

AGENT_AT_CLAUDE_AGENTS_NAME_MD_FRONTMATTER_ON_LINE_1 — Frontmatter is the settings block between the `---` lines at the top.
Wrong: start the block on line 2, or break its YAML. The runtime skips the file and reports nothing.
Check: `.claude/agents/<name>.md` opens with `---` on line 1 and parses as YAML.

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the agent passes the `Check:` line of every point here and in both reference files.
PATH_CHECK — Verify every path and skill name the agent mentions exists in the repo that installs it.
STYLE_CHECK — Run every check in `.claude/rules/guidance-files.md` on the agent, and confirm each one passes.
BUILD_CHECK — Run `npm run validate` in a repo that defines it, and confirm it reports no problem.
